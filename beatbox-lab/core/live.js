// Voice core: Gemini Live client for the browser (raw WebSocket, no SDK).
// The API key never reaches the phone: getToken() asks the app's own server for a short-lived token.
//
//   const s = new LiveSession({ name: 'partner', getToken, voice: 'Orus', system: '...', tools: [...] });
//   s.on('audio', b64 => player.push(b64)); s.on('inText', t => ...); s.on('outText', t => ...);
//   s.on('turnComplete', ...); s.on('interrupted', ...); s.on('toolCall', fc => s.toolResponse(fc.id, fc.name, {ok:true}));
//   await s.connect(); s.sendAudio(base64Pcm16k); s.sendText('...'); s.close();
//
// Checked against the official docs on 2026-11-27 (aistudio.google.com/docs/live-api): model gemini-3.8-live, v1beta,
// BidiGenerateContentConstrained?access_token=..., audio in = PCM16 16 kHz "audio/pcm;rate=16000", audio out = PCM16 24 kHz.
// Docs disagreed on a few field names, so setup() tries the full config first and steps down if the server refuses it.

const WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=';

export class LiveSession {
  constructor({ name = 'live', getToken, model = 'models/gemini-3.8-live', voice = 'Puck', system = '', tools = [], vad = {}, transcribeIn = true, transcribeOut = true, verbatim = true, temperature = 1.0, compress = null, log = () => {} }) {
    Object.assign(this, { name, getToken, model, voice, system, tools, vad, transcribeIn, transcribeOut, verbatim, temperature, compress, log });
    this.h = {}; this.ws = null; this.ready = false; this.closing = false; this.handle = null; this.level = 0; this.token = null;
    this.stats = { sentAudioMs: 0, gotAudioMs: 0, reconnects: 0, setupLevel: 0, closeReason: '', usage: { turns: 0, inAudio: 0, inText: 0, outAudio: 0, outText: 0, maxContext: 0 } };
  }
  on(ev, fn) { (this.h[ev] ||= []).push(fn); return this; }
  emit(ev, ...a) { (this.h[ev] || []).forEach(fn => { try { fn(...a); } catch (e) { console.error(e); } }); }

  setupMessage(level) {
    const transcription = (on) => !on ? undefined : (level === 0 && this.verbatim ? { mode: 'VERBATIM' } : {});
    const vad = { disabled: false, ...this.vad };
    const setup = {
      model: this.model,
      generationConfig: { responseModalities: ['AUDIO'], temperature: this.temperature, speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: this.voice } } } },
      systemInstruction: { parts: [{ text: this.system }] },
    };
    if (this.tools.length) setup.tools = [{ functionDeclarations: this.tools }];
    if (level <= 2) setup.realtimeInputConfig = { automaticActivityDetection: vad };
    if (this.transcribeIn) setup.inputAudioTranscription = transcription(true);
    if (this.transcribeOut) setup.outputAudioTranscription = {};
    // Cost: Google bills EVERY turn for the whole context so far, so a long session gets dearer each turn. compress =
    // { trigger, target } tokens: when the context passes trigger, the oldest turns drop until target is left (the system
    // prompt always stays). Without numbers the server only trims near the model's limit.
    if (level <= 1) setup.contextWindowCompression = { ...(this.compress?.trigger ? { triggerTokens: String(this.compress.trigger) } : {}), slidingWindow: this.compress?.target ? { targetTokens: String(this.compress.target) } : {} };
    setup.sessionResumption = this.handle ? { handle: this.handle } : {};
    return { setup };
  }

  async connect() {
    this.closing = false;
    for (this.level = 0; this.level <= 3; this.level++) {
      try { await this.open(this.level); this.stats.setupLevel = this.level; return this; }
      catch (e) {
        this.log(`${this.name}: setup level ${this.level} refused (${e.message})`);
        if (!/1007|1008|invalid|unknown|field|argument/i.test(e.message) || this.level === 3) throw e;
      }
    }
  }

  async open(level, { fresh = true } = {}) {
    if (fresh || !this.token) this.token = await this.getToken();
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(WS + encodeURIComponent(this.token));
      ws.binaryType = 'arraybuffer';
      let done = false;
      const fail = (msg) => { if (done) return; done = true; reject(new Error(msg)); };
      ws.onopen = () => ws.send(JSON.stringify(this.setupMessage(level)));
      ws.onerror = () => fail('connection error');
      ws.onclose = (ev) => {
        this.stats.closeReason = `${ev.code} ${ev.reason || ''}`.trim();
        if (!done) return fail(this.stats.closeReason || 'closed before setup');
        if (this.ws === ws) { this.ready = false; this.onDrop(ev); }
      };
      ws.onmessage = async (ev) => {
        let msg;
        try { msg = JSON.parse(typeof ev.data === 'string' ? ev.data : new TextDecoder().decode(ev.data)); } catch { return; }
        if (msg.setupComplete) { done = true; this.ws = ws; this.ready = true; this.emit('ready'); resolve(); return; }
        this.handle_(msg);
      };
    });
  }

  handle_(m) {
    const sc = m.serverContent;
    if (sc) {
      if (sc.interrupted) this.emit('interrupted');
      for (const p of sc.modelTurn?.parts || []) {
        if (p.inlineData?.data) { this.stats.gotAudioMs += p.inlineData.data.length * 0.75 / 48; this.emit('audio', p.inlineData.data); }
        if (p.text) this.emit('modelText', p.text);
      }
      if (sc.inputTranscription?.text) this.emit('inText', sc.inputTranscription.text, sc.inputTranscription);
      if (sc.outputTranscription?.text) this.emit('outText', sc.outputTranscription.text, sc.outputTranscription);
      if (sc.generationComplete) this.emit('generationComplete');
      if (sc.turnComplete) this.emit('turnComplete');
    }
    if (m.toolCall?.functionCalls) for (const fc of m.toolCall.functionCalls) this.emit('toolCall', fc);
    if (m.toolCallCancellation) this.emit('toolCancel', m.toolCallCancellation.ids || []);
    if (m.voiceActivity) this.emit('voice', m.voiceActivity.voiceActivityType || m.voiceActivity.type || m.voiceActivity);
    if (m.usageMetadata) { this.addUsage(m.usageMetadata); this.emit('usage', m.usageMetadata); }
    if (m.sessionResumptionUpdate) { if (m.sessionResumptionUpdate.resumable !== false && m.sessionResumptionUpdate.newHandle) this.handle = m.sessionResumptionUpdate.newHandle; }
    if (m.goAway) { this.log(`${this.name}: server says go away in ${m.goAway.timeLeft}`); this.reconnect(); }
  }

  async onDrop(ev) {
    if (this.closing) return;
    this.log(`${this.name}: connection dropped (${ev.code}); reconnecting`);
    this.reconnect();
  }

  async reconnect() {
    if (this.closing || this.reconnecting) return;
    this.reconnecting = true; this.stats.reconnects++;
    const old = this.ws; this.ready = false;
    try {
      // Resuming doesn't use up the token; if it was refused anyway, fetch a fresh one.
      try { await this.open(this.stats.setupLevel, { fresh: false }); } catch { await this.open(this.stats.setupLevel, { fresh: true }); }
      this.emit('resumed');
    } catch (e) { this.emit('error', e); }
    finally { this.reconnecting = false; try { if (old && old !== this.ws) old.close(); } catch {} }
  }

  send(obj) { if (this.ready && this.ws?.readyState === 1) { this.ws.send(JSON.stringify(obj)); return true; } return false; }
  // Token count per session (what Google bills): each usage message covers one model turn, prompt = the context it read.
  addUsage(u) {
    const U = this.stats.usage; U.turns++;
    const sum = (list, mod) => (list || []).filter(d => d.modality === mod).reduce((a, d) => a + (d.tokenCount || 0), 0);
    const pa = sum(u.promptTokensDetails, 'AUDIO'), ra = sum(u.responseTokensDetails, 'AUDIO');
    U.inAudio += pa; U.inText += Math.max(0, (u.promptTokenCount || 0) - pa);
    U.outAudio += ra; U.outText += Math.max(0, (u.responseTokenCount || 0) - ra) + (u.thoughtsTokenCount || 0);
    U.maxContext = Math.max(U.maxContext, u.promptTokenCount || 0);
  }
  sendAudio(b64, rate = 16000) { if (this.send({ realtimeInput: { audio: { data: b64, mimeType: `audio/pcm;rate=${rate}` } } })) this.stats.sentAudioMs += b64.length * 0.75 / 32; }
  endAudio() { this.send({ realtimeInput: { audioStreamEnd: true } }); }
  // A text turn in the ordered history. turnComplete=true makes the model answer (and interrupts what it was saying).
  sendText(text, turnComplete = true) { return this.send({ clientContent: { turns: [{ role: 'user', parts: [{ text }] }], turnComplete } }); }
  sendRealtimeText(text) { return this.send({ realtimeInput: { text } }); }
  toolResponse(id, name, response = { ok: true }) { return this.send({ toolResponse: { functionResponses: [{ id, name, response }] } }); }
  close() { this.closing = true; this.ready = false; try { this.ws?.close(1000); } catch {} }
}

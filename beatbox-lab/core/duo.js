// Voice core: the "duo" engine. You talk with a PARTNER voice (a prospect, an interviewer, a patient, a language tutor...)
// while a COACH voice waits in your corner. After each of your turns the app decides whether to pause. On a pause the
// partner goes quiet, the coach speaks (one fix + "say it again"), listens to your redo, then calls resume_call and the
// partner picks up again as if you'd said the better version. Nothing in here knows what the app is about.
//
//   const duo = new Duo({ getToken, partner: {voice, system, tools, vad}, coach: {voice, system}, hooks });
//   hooks.onUserTurn(turn, duo)   -> Promise<freeze spec | null>     (decide whether to pause; spec is yours, any shape)
//   hooks.coachBrief(spec, duo)   -> text the coach gets on a pause
//   hooks.resumeText(freeze, duo) -> text the partner gets when the call resumes
//   hooks.onPartnerTool(fc, duo)  -> handle the partner's own tools (e.g. end_call); return the response object
//   hooks.onEvent(e)              -> every change, for the UI: {type: 'state'|'level'|'line'|'live'|'freeze'|'resume'|'log'|'error', ...}
//   await duo.start({ opener: 'partner' | 'user', openerText });  duo.freeze(spec); duo.resume(); const record = await duo.end();
import { AudioIO, toBase64Pcm16 } from './audio.js';
import { Meter, analyzeText } from './meter.js';
import { LiveSession } from './live.js';

const RESUME_TOOL = {
  name: 'resume_call',
  description: 'Unpause the conversation and hand back to the other person. Call it when the user nailed the redo, after their second try, or when they say "back in", "let\'s go" or "resume".',
  parameters: { type: 'OBJECT', properties: { verdict: { type: 'STRING', description: 'better | same | worse | skipped' }, note: { type: 'STRING', description: 'what improved or what still needs work, under 12 words' } }, required: ['verdict'] },
};

export class Duo {
  constructor({ getToken, model, partner, coach, hooks = {}, meter = {}, testFile = null }) {
    this.getToken = getToken; this.model = model; this.cfg = { partner, coach }; this.hooks = hooks; this.testFile = testFile;
    this.io = new AudioIO();
    this.meter = new Meter(meter);
    this.state = 'idle';
    this.turns = [];           // {who: 'user'|'partner', text, t0, t1 (perf ms), stats?, facts?, cut?, latencyMs?}
    this.freezes = [];         // {spec, at, coachText, redoText, redoStats, verdict, note, resumedAt}
    this.userTurn = null; this.partnerTurn = null; this.freezeNow = null;
    this.sendBuf = []; this.sendLen = 0;
    this.clock = { perf: 0, meterT: 0 };
    this.lastPartnerEnd = 0; this.startedAt = 0; this.frozenMs = 0;
    this.log = (msg) => this.ev({ type: 'log', msg });
  }
  ev(e) { try { this.hooks.onEvent?.(e); } catch (err) { console.error(err); } }
  setState(s) { this.state = s; this.ev({ type: 'state', state: s }); }
  perfAt(meterT) { return this.clock.perf - (this.clock.meterT - meterT); }
  meterAt(perf) { return this.clock.meterT - (this.clock.perf - perf); }
  elapsed() { return this.startedAt ? (performance.now() - this.startedAt) / 1000 : 0; }

  async start({ opener = 'user', openerText = '' } = {}) {
    this.setState('connecting');
    const mk = (role, c, extraTools = []) => new LiveSession({
      name: role, getToken: this.getToken, model: this.model, voice: c.voice, system: c.system,
      tools: [...(c.tools || []), ...extraTools], vad: c.vad || {}, temperature: c.temperature ?? 1.0, compress: c.compress || null, log: this.log,
    });
    this.partner = mk('partner', this.cfg.partner);
    this.coach = this.cfg.coach ? mk('coach', this.cfg.coach, [RESUME_TOOL]) : null;
    this.pPlay = this.io.player('partner'); this.cPlay = this.io.player('coach');
    this.wire();
    // audio first (needs the tap), then both voices in parallel
    if (this.testFile) { this.io.onFrame = (f) => this.onFrame(f); this.fileDone = this.io.startFile(this.testFile); }
    else { await this.io.start(); this.io.onFrame = (f) => this.onFrame(f); }
    await Promise.all([this.partner.connect(), this.coach?.connect()]);
    this.startedAt = performance.now();
    this.setState('live');
    if (opener === 'partner') this.partner.sendText(openerText || '(The call connects. Answer it the way you naturally would.)');
    return this;
  }

  wire() {
    const P = this.partner, C = this.coach;
    P.on('audio', (b64) => {
      if (this.state !== 'live') return;                 // paused: drop anything the partner still says
      if (!this.partnerTurn) this.beginPartnerTurn();
      this.pPlay.push(b64);
    });
    P.on('outText', (t) => { if (this.partnerTurn) { this.partnerTurn.text += t; this.ev({ type: 'line', who: 'partner', text: this.partnerTurn.text, live: true }); } });
    P.on('inText', (t) => { if (this.userTurn) { this.userTurn.text += t; this.ev({ type: 'line', who: 'user', text: this.userTurn.text, live: true }); } else this.orphanText = (this.orphanText || '') + t; });
    P.on('interrupted', () => { this.pPlay.stop(); this.endPartnerTurn({ cut: true }); });
    P.on('turnComplete', () => { const wait = Math.max(0, this.pPlay.endsAtPerf() - performance.now()); setTimeout(() => this.endPartnerTurn({}), wait + 50); });
    P.on('toolCall', async (fc) => { const r = await this.hooks.onPartnerTool?.(fc, this); P.toolResponse(fc.id, fc.name, r || { ok: true }); });
    P.on('error', (e) => this.ev({ type: 'error', where: 'partner', message: e.message }));
    this.meter.on((e) => this.onMeter(e));
    if (!C) return;
    C.on('audio', (b64) => {
      if (this.state !== 'frozen') return;
      const f = this.freezeNow;
      if (f && f.redoText.trim()) { f.attempts.push({ text: f.redoText.trim(), mt0: f.redoMt0, mt1: this.meter.t }); f.redoText = ''; f.redoMt0 = 0; }
      this.cPlay.push(b64);
    });
    C.on('outText', (t) => { if (this.freezeNow) { this.freezeNow.coachText += t; this.ev({ type: 'coachLine', text: this.freezeNow.coachText }); } });
    C.on('inText', (t) => { if (this.freezeNow) { this.freezeNow.redoText += t; this.ev({ type: 'redoLine', text: this.freezeNow.redoText }); } });
    C.on('turnComplete', () => { if (this.freezeNow) { this.freezeNow.coachDoneAt = this.cPlay.endsAtPerf(); this.freezeNow.coachParts.push(this.freezeNow.coachText); } });
    C.on('toolCall', (fc) => {
      C.toolResponse(fc.id, fc.name, { ok: true });
      if (fc.name === 'resume_call') { const wait = Math.max(0, this.cPlay.endsAtPerf() - performance.now()); setTimeout(() => this.resume(fc.args || {}), wait + 150); }
    });
    C.on('error', (e) => this.ev({ type: 'error', where: 'coach', message: e.message }));
  }

  onFrame(f) {
    const botTalking = this.io.botTalking();
    this.meter.push(f, { botTalking });
    this.clock = { perf: performance.now(), meterT: this.meter.t };
    this.ev({ type: 'level', level: this.meter.level });
    this.sendBuf.push(f); this.sendLen += f.length;
    if (this.sendLen >= 1600) {                          // 100 ms per message
      const all = new Float32Array(this.sendLen); let o = 0; for (const b of this.sendBuf) { all.set(b, o); o += b.length; }
      this.sendBuf = []; this.sendLen = 0;
      this.sendGated(toBase64Pcm16(all));
    }
    // the partner chose not to answer (or VAD missed it): close the user's turn after a long silence
    if (this.userTurn && !this.meter.speaking && !this.partnerTurn && this.userTurn.lastSpeech && performance.now() - this.userTurn.lastSpeech > 4000) this.finishUserTurn();
  }

  // Cost gate (2026-12-01): Google bills silence as audio, and every second sent stays in the context that each later turn
  // is billed for again. So audio only flows while there's sound (a low bar, below the meter's speech bar) plus a tail long
  // enough for the voice's own end-of-turn detection (its silence setting + 0.9 s). Then silence stays
  // home. 0.5 s of pre-roll goes out first when sound starts again, so the first word is never clipped. Every 20 s of quiet
  // a 0.1 s blip keeps the sessions open.
  sendGated(b64) {
    const now = performance.now();
    const live = this.state === 'live', frozen = this.state === 'frozen';
    if (!live && !frozen) return;
    const voice = live ? this.partner : this.coach; if (!voice) return;
    if (this.meter.speaking || this.meter.level > 0.05) this.lastSound = now;
    const tail = ((live ? this.cfg.partner : this.cfg.coach)?.vad?.silenceDurationMs || 1000) + 900;
    const open = now - (this.lastSound || -1e9) < tail || this.gateState !== this.state;
    this.gatePre ||= [];
    if (open) {
      if (this.gateClosed) { for (const p of this.gatePre) { voice.sendAudio(p); this.ear?.sendAudio(p); } }
      this.gatePre = []; this.gateClosed = false; this.gateState = this.state;
      voice.sendAudio(b64); this.ear?.sendAudio(b64); this.lastSent = now;
      return;
    }
    if (!this.gateClosed) this.gateClosed = true;   // no audioStreamEnd: in the 2026-12-01 test neither voice heard the next turn after it
    this.gatePre.push(b64); if (this.gatePre.length > 5) this.gatePre.shift();
    this.gateSaved = (this.gateSaved || 0) + 100;
    if (now - (this.lastSent || 0) > 20000) { this.lastSent = now; const z = toBase64Pcm16(new Float32Array(1600)); voice.sendAudio(z); }
  }

  onMeter(e) {
    if (e.type === 'speechStart') {
      const perf = this.perfAt(e.t);
      if (this.state === 'live' && !this.userTurn && !this.io.botTalking()) {
        this.userTurn = { who: 'user', text: this.orphanText || '', t0: perf, mt0: e.t, latencyMs: this.lastPartnerEnd ? Math.round(perf - this.lastPartnerEnd) : null };
        this.orphanText = '';
      } else if (this.state === 'live' && !this.userTurn && this.io.botTalking()) {
        // talking over the partner: count it, the partner's VAD decides whether to stop
        this.userTurn = { who: 'user', text: '', t0: perf, mt0: e.t, overlap: true, latencyMs: 0 };
      } else if (this.state === 'frozen' && this.freezeNow && !this.freezeNow.redoMt0 && !this.cPlay.talking()) {
        this.freezeNow.redoMt0 = e.t;
      }
    }
    if (e.type === 'speechEnd' && this.userTurn) this.userTurn.lastSpeech = performance.now();
    if (e.type === 'phrase' && this.userTurn) this.ev({ type: 'live', stats: this.meter.summarize(this.userTurn.mt0), facts: analyzeText(this.userTurn.text) });
  }

  beginPartnerTurn() {
    this.partnerTurn = { who: 'partner', text: '', t0: performance.now() };
    if (this.userTurn && !this.userTurn.closing) { this.userTurn.closing = true; setTimeout(() => this.finishUserTurn(), 700); } // let the transcript settle
  }

  endPartnerTurn({ cut = false }) {
    const t = this.partnerTurn; if (!t) return;
    this.partnerTurn = null; t.t1 = performance.now(); t.cut = cut;
    this.lastPartnerEnd = t.t1;
    if (t.text.trim() || cut) { this.turns.push(t); this.ev({ type: 'line', who: 'partner', text: t.text, live: false, cut }); }
  }

  async finishUserTurn() {
    const t = this.userTurn; if (!t || t.done) return; t.done = true;
    this.userTurn = null;
    t.t1 = performance.now();
    t.stats = this.meter.summarize(t.mt0, this.meterAt(t.t1));
    const prev = [...this.turns].reverse().find(x => x.who === 'partner');
    t.facts = analyzeText(t.text, { prevOther: prev?.text || '' });
    if (!t.text.trim() && !t.stats.phrases) return;
    t.index = this.turns.length; this.turns.push(t);
    this.ev({ type: 'line', who: 'user', text: t.text, live: false, turn: t });
    if (this.state !== 'live' || !this.hooks.onUserTurn) return;
    try {
      const spec = await this.hooks.onUserTurn(t, this);
      if (spec && this.state === 'live') this.freeze(spec);
    } catch (e) { this.ev({ type: 'error', where: 'onUserTurn', message: e.message }); }
  }

  freeze(spec) {
    if (this.state !== 'live' || !this.coach) return false;
    this.setState('frozen');
    // No audioStreamEnd here (it was sent until 2026-12-01): after it the voice never heard the mic again, so the partner went
    // deaf after every pause ("You still there?") and the coach after her first pause. Audio just stops flowing to her.
    this.pPlay.stop(); this.endPartnerTurn({ cut: true });
    if (this.userTurn) this.finishUserTurnSilently();
    this.io.cue('freeze');
    const f = { spec, at: this.elapsed(), atPerf: performance.now(), coachText: '', coachParts: [], redoText: '', redoMt0: 0, attempts: [] };
    this.freezeNow = f; this.freezes.push(f);
    this.ev({ type: 'freeze', freeze: f });
    setTimeout(() => this.coach.sendText(this.hooks.coachBrief ? this.hooks.coachBrief(spec, this) : String(spec)), 350);
    return true;
  }
  finishUserTurnSilently() { const t = this.userTurn; this.userTurn = null; if (t && !t.done) { t.done = true; t.t1 = performance.now(); t.stats = this.meter.summarize(t.mt0); t.facts = analyzeText(t.text); if (t.text.trim()) this.turns.push(t); } }

  resume({ verdict = 'skipped', note = '' } = {}) {
    const f = this.freezeNow; if (this.state !== 'frozen' || !f) return;
    this.cPlay.stop();
    f.verdict = verdict; f.note = note; f.resumedAt = this.elapsed();
    let mt1 = Infinity;
    if (!f.redoText.trim() && f.attempts.length) { const last = f.attempts[f.attempts.length - 1]; f.redoText = last.text; f.redoMt0 = last.mt0; mt1 = last.mt1; }
    f.redoStats = f.redoMt0 ? this.meter.summarize(f.redoMt0, mt1) : null;
    f.redoFacts = analyzeText(f.redoText);
    this.frozenMs += performance.now() - f.atPerf;
    this.freezeNow = null;
    this.io.cue('resume');
    this.setState('live');
    this.ev({ type: 'resume', freeze: f });
    const text = this.hooks.resumeText ? this.hooks.resumeText(f, this) : '(Continue the conversation.)';
    if (f.redoText.trim()) this.turns.push({ who: 'user', text: f.redoText.trim(), t0: f.atPerf, t1: performance.now(), redo: true, stats: f.redoStats, facts: f.redoFacts });
    this.partner.sendText(text, true);
  }

  // The user asks for help mid-call ("coach!" button). The app's coachBrief sees spec.kind === 'help'.
  askCoach(extra = {}) { return this.freeze({ kind: 'help', ...extra }); }

  async end(reason = 'user') {
    if (this.state === 'ended') return this.record;
    if (this.state === 'frozen' && this.freezeNow) { this.freezeNow.verdict = this.freezeNow.verdict || 'ended'; this.freezeNow = null; }
    this.meter.flush();
    if (this.userTurn) await this.finishUserTurn();
    this.endPartnerTurn({});
    this.setState('ended');
    this.io.cue('end');
    this.partner?.close(); this.coach?.close();
    await this.io.stop();
    const live = this.turns.filter(t => !t.redo);
    const userSpeak = live.filter(t => t.who === 'user').reduce((s, t) => s + (t.stats?.speakSec || 0), 0);
    const partnerSpeak = live.filter(t => t.who === 'partner').reduce((s, t) => s + Math.max(0, ((t.t1 || 0) - t.t0) / 1000), 0);
    this.record = {
      reason, seconds: Math.round(this.elapsed()), frozenSeconds: Math.round(this.frozenMs / 1000),
      turns: this.turns.map(t => ({ index: t.index ?? null, who: t.who, text: (t.text || '').trim(), at: Math.round((t.t0 - this.startedAt) / 100) / 10, dur: Math.round(((t.t1 || t.t0) - t.t0) / 100) / 10, cut: !!t.cut, redo: !!t.redo, overlap: !!t.overlap, latencyMs: t.latencyMs ?? null, stats: t.stats || null, facts: t.facts || null })),
      freezes: this.freezes.map(f => ({ spec: f.spec, at: Math.round(f.at), coach: f.coachParts.join(' ').trim() || f.coachText.trim(), redo: f.redoText.trim(), attempts: f.attempts.map(a => a.text), redoStats: f.redoStats || null, redoFacts: f.redoFacts || null, verdict: f.verdict || '', note: f.note || '' })),
      talk: { userSec: +userSpeak.toFixed(1), partnerSec: +partnerSpeak.toFixed(1), userShare: userSpeak + partnerSpeak ? Math.round(100 * userSpeak / (userSpeak + partnerSpeak)) : 0 },
      overall: this.meter.summarize(0),
      baseHz: Math.round(this.meter.learnedBaseHz()),
      voice: { partner: this.partner?.stats, coach: this.coach?.stats, quietNotSentSec: Math.round((this.gateSaved || 0) / 1000) },
    };
    return this.record;
  }
}

// Voice core: audio in and out for the browser.
//   const io = new AudioIO(); await io.start();         // must be called from a tap (iPhone rule)
//   io.onFrame = (f32_16k) => {...}                       // every 20 ms of mic audio, 16 kHz mono
//   const voice = io.player('partner');  voice.push(base64Pcm24k); voice.stop();   // AI voices (24 kHz PCM from Gemini Live)
//   io.cue('freeze' | 'resume' | 'ring' | 'buzz' | 'end' | 'tick')                   // little UI sounds, made in code
//   await io.startFile(url)                               // test: play an audio file in as if it were the mic
// Every voice player reports when it is talking (io.botTalking()) so the meter can ignore echo from the speaker.

export function toBase64Pcm16(f32) {
  const b = new Uint8Array(f32.length * 2); const v = new DataView(b.buffer);
  for (let i = 0; i < f32.length; i++) { const s = Math.max(-1, Math.min(1, f32[i])); v.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  let bin = ''; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(bin);
}
export function fromBase64Pcm16(b64) {
  const bin = atob(b64); const n = bin.length >> 1; const out = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8); if (s >= 0x8000) s -= 0x10000; out[i] = s / 32768; }
  return out;
}

class Player {
  constructor(io, name, rate = 24000) { this.io = io; this.name = name; this.rate = rate; this.sources = new Set(); this.until = 0; this.gain = io.ctx.createGain(); this.gain.connect(io.ctx.destination); this.onIdle = null; this.endedAt = 0; }
  push(b64) {
    const ctx = this.io.ctx; const f = fromBase64Pcm16(b64); if (!f.length) return;
    const buf = ctx.createBuffer(1, f.length, this.rate); buf.copyToChannel(f, 0);
    const src = ctx.createBufferSource(); src.buffer = buf; src.connect(this.gain);
    const at = Math.max(ctx.currentTime + 0.04, this.until);
    src.start(at); this.until = at + buf.duration; this.sources.add(src);
    src.onended = () => { this.sources.delete(src); if (!this.sources.size) { this.endedAt = performance.now(); this.onIdle?.(); } };
  }
  talking() { return this.sources.size > 0 && this.until > this.io.ctx.currentTime; }
  // ms (performance.now clock) when the queued audio will finish
  endsAtPerf() { return performance.now() + Math.max(0, this.until - this.io.ctx.currentTime) * 1000; }
  stop() { for (const s of this.sources) { try { s.stop(); } catch {} } this.sources.clear(); this.until = 0; this.endedAt = performance.now(); }
  volume(v) { this.gain.gain.value = v; }
}

export class AudioIO {
  constructor({ workletUrl = new URL('./capture-worklet.js', import.meta.url).href } = {}) { this.workletUrl = workletUrl; this.players = {}; this.onFrame = null; this.ctx = null; this.stream = null; this.wake = null; }

  async start({ echoCancellation = true, noiseSuppression = true, autoGainControl = true } = {}) {
    this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state !== 'running') await this.ctx.resume();
    await this.ctx.audioWorklet.addModule(this.workletUrl);
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation, noiseSuppression, autoGainControl } });
    this.src = this.ctx.createMediaStreamSource(this.stream);
    this.node = new AudioWorkletNode(this.ctx, 'capture-16k');
    this.node.port.onmessage = (e) => this.onFrame?.(e.data);
    this.src.connect(this.node);
    // Worklets only run while connected to the output; send it through a silent gain.
    this.mute = this.ctx.createGain(); this.mute.gain.value = 0; this.node.connect(this.mute); this.mute.connect(this.ctx.destination);
    try { this.wake = await navigator.wakeLock?.request('screen'); } catch {}
    return this;
  }

  // Test mode: an audio file plays into the same pipeline (and out loud, so you can hear it).
  async startFile(url, { loud = true } = {}) {
    this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state !== 'running') await this.ctx.resume();
    await this.ctx.audioWorklet.addModule(this.workletUrl);
    const data = await (await fetch(url)).arrayBuffer();
    const buf = await this.ctx.decodeAudioData(data);
    this.src = this.ctx.createBufferSource(); this.src.buffer = buf;
    this.node = new AudioWorkletNode(this.ctx, 'capture-16k');
    this.node.port.onmessage = (e) => this.onFrame?.(e.data);
    this.src.connect(this.node);
    this.mute = this.ctx.createGain(); this.mute.gain.value = 0; this.node.connect(this.mute); this.mute.connect(this.ctx.destination);
    if (loud) this.src.connect(this.ctx.destination);
    this.src.start();
    return new Promise(r => { this.src.onended = r; });
  }

  player(name, rate = 24000) { return this.players[name] ||= new Player(this, name, rate); }
  botTalking() { return Object.values(this.players).some(p => p.talking()); }
  stopAll() { Object.values(this.players).forEach(p => p.stop()); }

  cue(kind) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const tone = (f, at, dur, type = 'sine', vol = 0.18) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(vol, t + at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
      o.connect(g); g.connect(c.destination); o.start(t + at); o.stop(t + at + dur + 0.05);
    };
    if (kind === 'freeze') { tone(880, 0, 0.18); tone(660, 0.16, 0.3); }
    else if (kind === 'resume') { tone(660, 0, 0.12); tone(990, 0.1, 0.22); }
    else if (kind === 'ring') { for (let k = 0; k < 2; k++) { tone(440, k * 0.5, 0.4, 'sine', 0.12); tone(480, k * 0.5, 0.4, 'sine', 0.12); } }
    else if (kind === 'buzz') tone(140, 0, 0.12, 'square', 0.06);
    else if (kind === 'end') { tone(480, 0, 0.15); tone(380, 0.15, 0.3); }
    else if (kind === 'tick') tone(1200, 0, 0.04, 'sine', 0.08);
  }

  async stop() {
    try { this.src?.disconnect(); this.node?.disconnect(); } catch {}
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null; this.stopAll();
    try { await this.wake?.release(); } catch {}
  }
}

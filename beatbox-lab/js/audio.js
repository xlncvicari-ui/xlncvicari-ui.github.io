// Beatbox Lab: mic in (full quality, no phone "voice" processing), playback out.
// Phones and browsers clean up voice calls with echo cancelling, noise suppression and auto gain. All three wreck
// beatbox: noise suppression eats hi-hats and hiss snares, auto gain flattens your dynamics. They're switched off here.
import { AudioIO } from '../core/audio.js';
import { render, FAMILY_SYNTH } from './synth-core.js';

// Which mic to use. The app sets micPref.id from the user's saved choice; '' = the system default.
export const micPref = { id: '' };

// Every input the browser can see. Names only show after the first mic permission, so call again after opening a mic.
export async function listMics() {
  try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput').map(d => ({ id: d.deviceId, label: d.label || 'Microphone', group: d.groupId })); }
  catch { return []; }
}
// Bluetooth headsets (AirPods included) switch to a phone-call mode when their mic is used: 16 kHz or less, heavy
// processing, and the earbud sound drops to call quality too. Hi-hats above 8 kHz are gone.
export const isHeadsetMic = (label = '', rate = 0) => /airpods|headset|hands-?free|bluetooth|buds|beats/i.test(label) || (rate > 0 && rate <= 24000);

export class Mic {
  constructor({ deviceId } = {}) { this.io = new AudioIO(); this.chunks = []; this.recording = false; this.analyser = null; this.deviceId = deviceId ?? micPref.id; }
  get ctx() { return this.io.ctx; }
  get sr() { return this.io.ctx?.sampleRate || 48000; }
  async open() {
    if (this.io.stream) return this;
    // Opened here (not with the core's start) so a chosen mic can be used. The core's 16 kHz capture isn't needed:
    // the coach gets its stream from the full-quality recorder below.
    const io = this.io;
    io.ctx = io.ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (io.ctx.state !== 'running') await io.ctx.resume();
    const base = { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    try { io.stream = await navigator.mediaDevices.getUserMedia({ audio: this.deviceId ? { ...base, deviceId: { exact: this.deviceId } } : base }); }
    catch (e) {
      if (!this.deviceId || !/Overconstrained|NotFound|NotReadable/i.test(e.name)) throw e;
      io.stream = await navigator.mediaDevices.getUserMedia({ audio: base }); this.fellBack = true;   // the chosen mic is gone: use the default
    }
    io.src = io.ctx.createMediaStreamSource(io.stream);
    try { io.wake = await navigator.wakeLock?.request('screen'); } catch {}
    await this.ctx.audioWorklet.addModule(new URL('./rec-worklet.js', import.meta.url).href);
    this.rec = new AudioWorkletNode(this.ctx, 'rec-full');
    this.rec.port.onmessage = (e) => { if (this.recording) { this.chunks.push(e.data); this.onChunk?.(e.data); } };
    this.io.src.connect(this.rec);
    const sink = this.ctx.createGain(); sink.gain.value = 0; this.rec.connect(sink); sink.connect(this.ctx.destination);
    this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 4096; this.analyser.smoothingTimeConstant = 0;
    this.io.src.connect(this.analyser);
    const tr = this.io.stream.getAudioTracks()[0]; this.settings = tr?.getSettings?.() || {};
    this.label = tr?.label || 'Microphone';
    this.headset = isHeadsetMic(this.label, this.settings.sampleRate || 0);
    return this;
  }
  start() { this.chunks = []; this.recording = true; this.t0 = performance.now(); this.rec.port.postMessage({ on: true }); }
  async stop() {
    this.rec.port.postMessage({ on: false });
    await new Promise(r => setTimeout(r, 160));
    this.recording = false;
    const n = this.chunks.reduce((s, c) => s + c.length, 0), x = new Float32Array(n); let o = 0;
    for (const c of this.chunks) { x.set(c, o); o += c.length; }
    this.chunks = []; return x;
  }
  elapsed() { return this.recording ? (performance.now() - this.t0) / 1000 : 0; }
  async close() { await this.io.stop(); this.io = new AudioIO(); this.analyser = null; }
}

// Clean 16 kHz stream for the AI coach. A proper low-pass (63-tap windowed sinc at 7.2 kHz) before decimating, so hi-hat
// and hiss energy above 8 kHz doesn't fold back down as noise (the plain 3-sample average did that). Works chunk by chunk.
export class Downsampler16k {
  constructor(srIn, taps = 63, cutoff = 7200) {
    this.r = srIn / 16000; this.pos = 0; this.hist = new Float32Array(taps);
    const fc = cutoff / srIn, m = taps - 1; this.h = Float32Array.from({ length: taps }, (_, i) => { const k = i - m / 2, s = k === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * k) / (Math.PI * k); return s * (0.42 - 0.5 * Math.cos(2 * Math.PI * i / m) + 0.08 * Math.cos(4 * Math.PI * i / m)); });
    const sum = this.h.reduce((a, b) => a + b, 0); for (let i = 0; i < taps; i++) this.h[i] /= sum;
  }
  push(x) {
    const H = this.h, T = H.length, buf = new Float32Array(this.hist.length + x.length); buf.set(this.hist); buf.set(x, this.hist.length);
    const filt = (i) => { let s = 0; for (let k = 0; k < T; k++) s += buf[i + k] * H[k]; return s; };   // output aligned to buf[i + T - 1]
    const avail = buf.length - T + 1, out = [];
    while (this.pos + 1 < avail) { const i = Math.floor(this.pos), f = this.pos - i; out.push(filt(i) * (1 - f) + filt(i + 1) * f); this.pos += this.r; }
    this.pos -= avail - 1; this.hist = buf.slice(buf.length - T);   // keep T samples so the next chunk starts at a valid index
    return Float32Array.from(out);
  }
}

// One shared output context for playback (separate from the mic so playback works without mic permission).
let outCtx = null;
export function out() { outCtx ||= new (window.AudioContext || window.webkitAudioContext)(); if (outCtx.state !== 'running') outCtx.resume(); return outCtx; }
let current = [];
export function stopAll() { current.forEach(s => { try { s.stop(); } catch {} }); current = []; }

export function playSamples(x, sr, { at = 0, gain = 1, onEnd } = {}) {
  const c = out(); const b = c.createBuffer(1, x.length, sr); b.copyToChannel(x instanceof Float32Array ? x : Float32Array.from(x), 0);
  const s = c.createBufferSource(); s.buffer = b; const g = c.createGain(); g.gain.value = gain; s.connect(g); g.connect(c.destination);
  s.start(c.currentTime + 0.02 + at); current.push(s); s.onended = () => { current = current.filter(z => z !== s); onEnd?.(); };
  return { src: s, startedAt: c.currentTime + 0.02 + at, dur: x.length / sr };
}
export const slice = (x, sr, t0, t1) => x.subarray(Math.max(0, Math.round(t0 * sr)), Math.min(x.length, Math.round(t1 * sr)));
export function playRange(x, sr, t0, t1, opts) { stopAll(); return playSamples(slice(x, sr, t0, t1), sr, opts); }

// A sketch of a library sound (made in code)
export function playSketch(sound, opts = {}) { const sr = out().sampleRate; const recipe = { ...(FAMILY_SYNTH[sound.family] || {}), ...(sound.synth || {}) }; return playSamples(render(recipe, sr, opts), sr); }

// Build a beat out of your own hits: each cell of a 16-step bar gets the "typical" hit of that sound, placed exactly on the grid.
//   cells: ['B', '.', 't', ...] or an array of class indexes; kitHits: { symbolOrIdx: Float32Array }
export function renderPattern(cellsBars, kitHits, sr, bpm, { swing = 0, loops = 1 } = {}) {
  const s16 = 60 / bpm / 4, steps = cellsBars.flat(), total = steps.length * loops;
  const tail = Math.max(0.6, ...Object.values(kitHits).map(h => h.length / sr));
  const x = new Float32Array(Math.ceil((total * s16 + tail) * sr));
  for (let k = 0; k < total; k++) {
    const cell = steps[k % steps.length]; if (cell === '.' || cell == null || (Array.isArray(cell) && !cell.length)) continue;
    const parts = Array.isArray(cell) ? cell : typeof cell === 'string' ? (kitHits[cell] ? [cell] : cell.match(/ts|Pf|b~|fx|[A-Za-z?]/g) || []) : [cell];
    const at = Math.round((k * s16 + (k % 2 ? swing * s16 : 0)) * sr);
    for (const p of parts) { const h = kitHits[p]; if (!h) continue; for (let i = 0; i < h.length && at + i < x.length; i++) x[at + i] += h[i]; }
  }
  let pk = 0; for (let i = 0; i < x.length; i++) pk = Math.max(pk, Math.abs(x[i])); if (pk > 0.98) for (let i = 0; i < x.length; i++) x[i] *= 0.98 / pk;
  return x;
}

// Click track (for count-ins and retries)
export function clicks(bpm, beats, sr, { accent = 4 } = {}) {
  const T = 60 / bpm, x = new Float32Array(Math.ceil((beats * T + 0.1) * sr));
  for (let b = 0; b < beats; b++) { const f = b % accent === 0 ? 1800 : 1200, a = Math.round(b * T * sr); for (let i = 0; i < sr * 0.03; i++) x[a + i] += Math.sin(2 * Math.PI * f * i / sr) * Math.exp(-i / (sr * 0.006)) * 0.5; }
  return x;
}

export function toWav(x, sr) {
  const n = x.length, b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, x[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return new Blob([b], { type: 'audio/wav' });
}
export function resample(x, from, to) {
  if (from === to) return x; const r = from / to, n = Math.floor(x.length / r), y = new Float32Array(n);
  const k = Math.max(1, Math.round(r)); // box pre-filter when going down
  for (let i = 0; i < n; i++) { const p = i * r, a = Math.floor(p); let s = 0; for (let j = 0; j < k; j++) s += x[a + j] || 0; y[i] = s / k; }
  return y;
}
export async function decodeFile(file) { const c = out(); const buf = await c.decodeAudioData(await file.arrayBuffer()); const ch = buf.getChannelData(0); if (buf.numberOfChannels > 1) { const r = buf.getChannelData(1), m = new Float32Array(ch.length); for (let i = 0; i < m.length; i++) m[i] = (ch[i] + r[i]) / 2; return { x: m, sr: buf.sampleRate }; } return { x: ch.slice(0), sr: buf.sampleRate }; }

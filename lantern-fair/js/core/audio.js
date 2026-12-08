// Every sound is made here with Web Audio (no sound files): soft wooden thunks, glass clinks, tin clanks, chimes for
// points, a gentle little fanfare for an ACE. Sounds come from where they happen (stereo by position).
// Kept quiet and rounded on purpose: this is a calm fair, nothing harsh.
import { V3, clamp } from './util.js';

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const midi = m => 440 * Math.pow(2, (m - 69) / 12);

export class Audio {
  constructor(game) {
    this.game = game; this.ctx = null; this.voices = 0; this.maxVoices = 18;
    this.vol = { sfx: 0.9, music: 0.55 };
    this.listener = new V3(); this.right = new V3(1, 0, 0);
    this.noiseBuf = null; this.scoreStep = 0;
  }
  // Must be called from a click / the Enter VR press (browsers only allow sound after a gesture).
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx; }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = 1;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
    this.master.connect(comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = this.vol.sfx; this.sfx.connect(this.master);
    this.musicBus = c.createGain(); this.musicBus.gain.value = this.vol.music; this.musicBus.connect(this.master);
    // a soft room/air reverb shared by everything
    this.verb = c.createConvolver(); this.verb.buffer = this._impulse(2.6, 2.2);
    this.verbIn = c.createGain(); this.verbIn.gain.value = 0.32;
    this.verbIn.connect(this.verb).connect(this.master);
    const n = c.sampleRate * 1.5, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = b;
    return c;
  }
  setVolume(kind, v) { this.vol[kind] = v; if (kind === 'sfx' && this.sfx) this.sfx.gain.value = v; if (kind === 'music' && this.musicBus) this.musicBus.gain.value = v; }
  _impulse(sec, decay) {
    const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  }
  setListener(pos, right) { this.listener.copy(pos); this.right.copy(right); }

  // A voice: output node for one sound, panned and attenuated by distance.
  _out(pos, gain = 1, wet = 1) {
    const c = this.ctx, g = c.createGain();
    let dist = 1, pan = 0;
    if (pos) {
      const d = new V3(pos.x, pos.y, pos.z).sub(this.listener);
      dist = Math.max(1, d.length());
      pan = clamp(d.normalize().dot(this.right), -1, 1) * 0.8;
    }
    g.gain.value = gain / Math.pow(dist, 0.9);
    const p = c.createStereoPanner(); p.pan.value = pan;
    g.connect(p); p.connect(this.sfx);
    const s = c.createGain(); s.gain.value = wet * 0.6; p.connect(s); s.connect(this.verbIn);
    this.voices++;
    setTimeout(() => { this.voices--; try { g.disconnect(); p.disconnect(); s.disconnect(); } catch { } }, 4000);
    return g;
  }
  _tone(out, f, t0, dur, { type = 'sine', vol = 0.3, attack = 0.004, f2 = null, curve = 'exp' } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    if (curve === 'exp') g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); else g.gain.linearRampToValueAtTime(0, t0 + dur);
    o.connect(g).connect(out); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  _bell(out, f, t0, dur, vol = 0.25, partials = [1, 2.76, 5.4]) {
    partials.forEach((m, i) => this._tone(out, f * m, t0, dur / (1 + i * 0.8), { vol: vol / (1 + i * 1.6) }));
  }
  _noise(out, t0, dur, { vol = 0.3, type = 'lowpass', f = 1200, f2 = null, q = 0.7, attack = 0.002 } = {}) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true;
    fl.type = type; fl.frequency.setValueAtTime(f, t0); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(fl).connect(g).connect(out); s.start(t0, Math.random()); s.stop(t0 + dur + 0.05);
  }

  play(name, { pos = null, strength = 0.6 } = {}) {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.voices > this.maxVoices) return;
    const t = c.currentTime + 0.005, k = clamp(strength, 0.05, 1), r = Math.random;
    const o = this._out(pos, 1);
    switch (name) {
      // contact sounds (picked by material)
      case 'wood': this._tone(o, 160 + r() * 40, t, 0.14, { vol: 0.35 * k, f2: 110 }); this._noise(o, t, 0.05, { vol: 0.18 * k, f: 900 }); break;
      case 'glass': this._bell(o, 2100 + r() * 500, t, 0.3, 0.12 * k, [1, 1.47, 2.13]); break;
      case 'tin': this._bell(o, 800 + r() * 200, t, 0.22, 0.14 * k, [1, 1.52, 2.63, 3.9]); this._noise(o, t, 0.06, { vol: 0.12 * k, type: 'bandpass', f: 3000 }); break;
      case 'metal': this._bell(o, 520 + r() * 80, t, 0.6, 0.12 * k, [1, 2.4, 3.9]); break;
      case 'cloth': case 'ground': this._noise(o, t, 0.09, { vol: 0.3 * k, f: 380 }); this._tone(o, 90, t, 0.1, { vol: 0.2 * k }); break;
      case 'ball': this._tone(o, 240 + r() * 40, t, 0.09, { vol: 0.28 * k, f2: 150 }); break;
      case 'rubber': this._tone(o, 300, t, 0.15, { vol: 0.25 * k, f2: 180 }); break;
      case 'pingpong': this._tone(o, 2300 + r() * 300, t, 0.04, { vol: 0.2 * k }); this._noise(o, t, 0.015, { vol: 0.1 * k, type: 'highpass', f: 3000 }); break;
      case 'plastic': this._tone(o, 1000 + r() * 200, t, 0.06, { vol: 0.2 * k }); break;
      case 'water': case 'drip': this._tone(o, 500, t, 0.08, { vol: 0.22 * k, f2: 1400 }); break;
      // game events
      case 'pick': this._tone(o, 1300, t, 0.05, { vol: 0.12, f2: 900 }); break;
      case 'whoosh': this._noise(o, t, 0.18 + 0.2 * k, { vol: 0.16 * k, type: 'bandpass', f: 500, f2: 1800, q: 1.2, attack: 0.04 }); break;
      case 'teleport': this._noise(o, t, 0.35, { vol: 0.1, type: 'bandpass', f: 1600, f2: 500, q: 0.8, attack: 0.05 }); break;
      case 'turn': this._noise(o, t, 0.12, { vol: 0.05, type: 'bandpass', f: 900, q: 0.8 }); break;
      case 'score': {
        const n = 1 + Math.round(k * 2), base = 72;
        for (let i = 0; i < n; i++) this._bell(o, midi(base + PENTA[(this.scoreStep + i) % 7]), t + i * 0.09, 0.9, 0.16);
        this.scoreStep = (this.scoreStep + 2) % 7; break;
      }
      case 'ace': {
        [0, 4, 7, 12, 16, 19].forEach((s, i) => this._bell(o, midi(72 + s), t + i * 0.08, 1.4, 0.15));
        [60, 64, 67, 72].forEach(m => this._tone(o, midi(m), t + 0.45, 1.8, { vol: 0.05, attack: 0.3, type: 'triangle', curve: 'lin' }));
        for (let i = 0; i < 10; i++) this._bell(o, midi(96 + PENTA[i % 7]), t + 0.5 + i * 0.06, 0.5, 0.04);
        break;
      }
      case 'nope': this._tone(o, 440, t, 0.12, { vol: 0.12, type: 'triangle' }); this._tone(o, 349, t + 0.12, 0.18, { vol: 0.12, type: 'triangle' }); break;
      case 'pop': this._noise(o, t, 0.07, { vol: 0.45 * k, type: 'highpass', f: 1500 }); this._tone(o, 140, t, 0.08, { vol: 0.3 * k, f2: 60 }); break;
      case 'splash': this._noise(o, t, 0.9, { vol: 0.4 * k, f: 3000, f2: 400, attack: 0.01 }); for (let i = 0; i < 5; i++) this._tone(o, 700 + r() * 900, t + 0.15 + r() * 0.5, 0.06, { vol: 0.08, f2: 1800 }); break;
      case 'bell': this._bell(o, 523, t, 2.8, 0.3, [0.5, 1, 1.19, 1.56, 2, 2.74]); break;
      case 'ding': this._bell(o, 1568, t, 0.8, 0.18); break;
      case 'boing': { const g = this.ctx.createOscillator(), l = this.ctx.createGain(); g.frequency.value = 18; l.gain.value = 40; g.connect(l); const osc = this.ctx.createOscillator(), og = this.ctx.createGain(); osc.frequency.setValueAtTime(180, t); osc.frequency.exponentialRampToValueAtTime(520, t + 0.35); l.connect(osc.frequency); og.gain.setValueAtTime(0.2 * k, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.4); osc.connect(og).connect(o); g.start(t); osc.start(t); g.stop(t + 0.45); osc.stop(t + 0.45); break; }
      case 'squeak': this._tone(o, 1600, t, 0.07, { vol: 0.12, f2: 2400 }); this._tone(o, 2300, t + 0.07, 0.07, { vol: 0.1, f2: 1500 }); break;
      case 'thunk': this._tone(o, 210, t, 0.1, { vol: 0.35 * k, f2: 120 }); this._noise(o, t, 0.02, { vol: 0.2 * k, type: 'highpass', f: 2000 }); break;
      case 'ribbit': for (let i = 0; i < 2; i++) { this._tone(o, 170, t + i * 0.14, 0.1, { vol: 0.2, type: 'sawtooth', f2: 130 }); } break;
      case 'creak': this._tone(o, 70, t, 0.35, { vol: 0.05, type: 'sawtooth', f2: 95 }); break;
      case 'whistle': this._tone(o, 600, t, 0.6, { vol: 0.12, f2: 1800, attack: 0.05 }); break;
      case 'cheer': for (let i = 0; i < 26; i++) this._noise(o, t + r() * 1.1, 0.03, { vol: 0.06 + r() * 0.05, type: 'bandpass', f: 1200 + r() * 1500, q: 2 }); this._bell(o, midi(79), t, 1, 0.08); break;
      case 'tick': this._tone(o, 3000, t, 0.02, { vol: 0.08 }); break;
      case 'buzzer': this._tone(o, 233, t, 0.35, { vol: 0.12, type: 'triangle' }); this._tone(o, 175, t + 0.3, 0.45, { vol: 0.12, type: 'triangle' }); break;
      case 'skip': this._tone(o, 900, t, 0.05, { vol: 0.2 * k, f2: 1700 }); this._noise(o, t, 0.06, { vol: 0.1 * k, type: 'highpass', f: 2500 }); break;
      case 'ticket': for (let i = 0; i < 8; i++) this._tone(o, 2200 + (i % 2) * 300, t + i * 0.035, 0.02, { vol: 0.06, type: 'square' }); break;
      case 'ui': this._tone(o, 880, t, 0.05, { vol: 0.08, type: 'triangle' }); break;
      case 'hover': this._tone(o, 1320, t, 0.025, { vol: 0.03 }); break;
      case 'buy': [0, 7, 12].forEach((s, i) => this._bell(o, midi(76 + s), t + i * 0.07, 0.9, 0.14)); break;
      default: break;
    }
  }
}

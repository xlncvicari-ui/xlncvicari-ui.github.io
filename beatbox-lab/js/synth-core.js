// Beatbox Lab: sound sketches rendered in plain JS (browser and Node). These are rough stand-ins so a sound in the
// library makes a noise before you've recorded your own version. They are labelled "sketch" in the app, never "the real sound".
//   render(recipe, sr) -> Float32Array        recipe = sounds.json "synth" block
//   Biquad, rng                                 used by tests to build fake beat recordings

export function rng(seed = 1) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// RBJ cookbook biquad
export class Biquad {
  constructor(type, f, q = 0.707, sr = 48000) { this.set(type, f, q, sr); this.x1 = this.x2 = this.y1 = this.y2 = 0; }
  set(type, f, q, sr) {
    f = Math.max(10, Math.min(f, sr * 0.49)); const w = 2 * Math.PI * f / sr, c = Math.cos(w), s = Math.sin(w), a = s / (2 * q);
    let b0, b1, b2, a0, a1, a2;
    if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
    else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
    else { b0 = a; b1 = 0; b2 = -a; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; } // band-pass, 0 dB peak
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
  }
  run(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}

const env = (t, attack, decay) => (t < attack ? t / attack : Math.exp(-(t - attack) / Math.max(1e-3, decay)));

export function render(recipe = {}, sr = 48000, { gain = 0.8, seed = 7, pitchMul = 1 } = {}) {
  const r = { type: 'noise', f0: 200, f1: 0, dur: 0.2, decay: 0.08, noise: 0.5, bp: 0, q: 1, rate: 0, ...recipe };
  const type = r.type, rnd = rng(seed);
  const f0 = (r.f0 || 200) * pitchMul, f1 = (r.f1 || r.f0 || 200) * pitchMul;
  const dur = Math.max(0.02, Math.min(4, r.dur || 0.2)), n = Math.round(dur * sr), out = new Float32Array(n);
  const noise = () => rnd() * 2 - 1;
  let ph = 0;
  const sweep = (t, T) => f0 * Math.pow(Math.max(1, f1) / Math.max(1, f0), Math.min(1, t / Math.max(1e-3, T)));
  const bp = new Biquad('bp', r.bp || 3000, Math.max(0.3, r.q || 1), sr);
  const hp = new Biquad('hp', type === 'hat' ? Math.max(5000, r.bp || 7000) : type === 'cymbal' ? 5000 : 1500, 0.7, sr);
  const lp = new Biquad('lp', Math.min(sr * 0.45, Math.max(300, f0 * 5)), 0.9, sr);
  const lp2 = new Biquad('lp', 2500, 0.7, sr);
  for (let i = 0; i < n; i++) {
    const t = i / sr; let y = 0;
    const fade = i > n - 64 ? (n - i) / 64 : 1;
    if (type === 'kick' || type === 'tom') {
      const f = sweep(t, type === 'kick' ? 0.05 : 0.12); ph += 2 * Math.PI * f / sr;
      y = Math.sin(ph) * env(t, 0.002, r.decay || 0.12);
      y += (r.noise || 0.1) * hp.run(noise()) * env(t, 0.0005, 0.004);
    } else if (type === 'snare') {
      ph += 2 * Math.PI * sweep(t, 0.03) / sr;
      const body = Math.sin(ph) * env(t, 0.001, 0.03);
      const hiss = bp.run(noise()) * 2.2 * env(t, 0.001, r.decay || 0.09);
      const mix = r.noise ?? 0.7; y = body * (1 - mix) + hiss * mix;
    } else if (type === 'hat' || type === 'cymbal') {
      y = hp.run(bp.run(noise()) * 1.5 + noise() * 0.5) * env(t, 0.0008, r.decay || (type === 'hat' ? 0.025 : 0.35));
    } else if (type === 'bass' || type === 'tone') {
      const vib = r.rate ? 1 + 0.012 * Math.sin(2 * Math.PI * r.rate * t) : 1;
      const f = (f0 + (f1 - f0) * Math.min(1, t / dur)) * vib; ph += 2 * Math.PI * f / sr;
      const saw = (ph / Math.PI) % 2 - 1;
      y = type === 'bass' ? lp.run(saw * 0.7 + Math.sin(ph) * 0.6) : Math.sin(ph) * 0.8 + Math.sin(ph * 2) * 0.15;
      y += (r.noise || 0) * bp.run(noise());
      y *= Math.min(1, t / 0.012) * (t > dur - (r.decay || 0.06) ? Math.max(0, (dur - t) / (r.decay || 0.06)) : 1);
    } else if (type === 'click') {
      ph += 2 * Math.PI * (r.bp || 2500) / sr;
      y = (Math.sin(ph) * 0.7 + bp.run(noise()) * 1.5) * env(t, 0.0002, r.decay || 0.004);
    } else if (type === 'roll') {
      const am = 0.5 + 0.5 * Math.sin(2 * Math.PI * (r.rate || 25) * t);
      ph += 2 * Math.PI * f0 / sr;
      const src = (r.noise ?? 0.5) * bp.run(noise()) * 2 + (1 - (r.noise ?? 0.5)) * lp.run(((ph / Math.PI) % 2 - 1));
      y = src * Math.pow(am, 2.5) * Math.min(1, t / 0.01) * (t > dur - 0.05 ? (dur - t) / 0.05 : 1);
    } else if (type === 'zap' || type === 'sweep') {
      const f = sweep(t, dur * 0.8); ph += 2 * Math.PI * f / sr;
      if (type === 'zap') y = Math.sin(ph) * env(t, 0.002, r.decay || dur * 0.5);
      else { bp.set('bp', f, Math.max(1, r.q || 4), sr); y = bp.run(noise()) * 2.5 * Math.min(1, t / 0.02) * Math.max(0, 1 - t / dur); }
    } else { // noise
      y = bp.run(noise()) * 2 * env(t, 0.003, r.decay || dur / 2);
      if (r.rate) y *= 0.5 + 0.5 * Math.sin(2 * Math.PI * r.rate * t);
    }
    out[i] = y * fade;
  }
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 0) { const k = gain / peak; for (let i = 0; i < n; i++) out[i] *= k; }
  void lp2;
  return out;
}

// Family defaults so any sound without a synth block still makes a sketch.
export const FAMILY_SYNTH = {
  kick: { type: 'kick', f0: 140, f1: 48, dur: 0.25, decay: 0.09, noise: 0.15 },
  snare: { type: 'snare', f0: 220, f1: 160, dur: 0.2, decay: 0.08, noise: 0.75, bp: 3200, q: 0.8 },
  hihat: { type: 'hat', dur: 0.06, decay: 0.02, bp: 8500, q: 1 },
  cymbal: { type: 'cymbal', dur: 0.6, decay: 0.3, bp: 7500, q: 0.7 },
  bass: { type: 'bass', f0: 55, f1: 55, dur: 0.8, decay: 0.1, rate: 5 },
  tom: { type: 'tom', f0: 220, f1: 110, dur: 0.3, decay: 0.14 },
  click: { type: 'click', dur: 0.03, decay: 0.004, bp: 2200, q: 3 },
  roll: { type: 'roll', f0: 90, dur: 0.8, rate: 28, noise: 0.4, bp: 900, q: 1 },
  effect: { type: 'sweep', f0: 300, f1: 4000, dur: 0.6, q: 6 },
  vocal: { type: 'tone', f0: 220, f1: 220, dur: 0.7, rate: 5 },
  scratch: { type: 'sweep', f0: 600, f1: 2400, dur: 0.25, q: 5 },
  breath: { type: 'noise', dur: 0.4, decay: 0.2, bp: 1500, q: 0.6 },
};

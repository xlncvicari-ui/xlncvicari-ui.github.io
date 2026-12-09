// Calm music that writes itself while you play, so hours at the fair never loop the same track.
// Each fair has a mood: slow tempo, soft instruments, lots of space, no drums pushing you along.
//   boardwalk  84 BPM, F major, ukulele-ish plucks on the off-beats, marimba tune, warm bass, a whisper of shaker
//   gothic     72 BPM waltz in D minor (dorian), music box tune, harp arpeggios, soft strings. Cosy, never spooky.
//   clouds     64 BPM, C lydian, kalimba and glassy keys over airy pads. Floaty.
//   mars       92 BPM, D dorian with a lazy swing: vibraphone over soft piano chords, a 1930s lounge.
//   titan      78 BPM waltz in G major: plucked mandolin-like tune over a harp, a Venetian evening.
//   europa     58 BPM, D yo (a five-note zen scale), koto-like plucks and a soft harp over a slow pad. Lots of rests.
// The tune is built from short motifs that repeat and vary in 4-bar phrases, with rests: it sounds composed, not random.
import { clamp } from '../core/util.js';

const midi = m => 440 * Math.pow(2, (m - 69) / 12);
const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], yo: [0, 2, 5, 7, 9], dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
};

export const MOODS = {
  boardwalk: { bpm: 84, beats: 4, root: 53, scale: 'major', swing: 0.12,
    progs: [[[0], [5], [3], [4]], [[0], [3], [5], [4]], [[3], [4], [2], [5]], [[0], [2], [3], [4]]],
    lead: 'marimba', leadOct: 2, comp: 'strum', pad: 0.035, bass: 0.16, shaker: 0.025, rest: 0.25 },
  gothic: { bpm: 72, beats: 3, root: 50, scale: 'dorian', swing: 0,
    progs: [[[0], [5], [2], [6]], [[0], [3], [6], [4]], [[3], [0], [6], [0]], [[5], [6], [0], [0]]],
    lead: 'musicbox', leadOct: 2, comp: 'harp', pad: 0.05, bass: 0.13, shaker: 0, rest: 0.3 },
  clouds: { bpm: 64, beats: 4, root: 48, scale: 'lydian', swing: 0,
    progs: [[[0], [1], [2], [5]], [[0], [4], [5], [1]], [[3], [1], [0], [0]], [[0], [5], [1], [4]]],
    lead: 'kalimba', leadOct: 2, comp: 'keys', pad: 0.06, bass: 0.1, shaker: 0, rest: 0.4 },
  mars: { bpm: 92, beats: 4, root: 50, scale: 'dorian', swing: 0.2,
    progs: [[[0], [3], [4], [0]], [[0], [5], [1], [4]], [[3], [4], [0], [5]], [[1], [4], [0], [0]]],
    lead: 'marimba', leadOct: 2, comp: 'keys', pad: 0.04, bass: 0.15, shaker: 0.02, rest: 0.3 },
  titan: { bpm: 78, beats: 3, root: 55, scale: 'major', swing: 0,
    progs: [[[0], [3], [4], [0]], [[0], [5], [3], [4]], [[5], [3], [4], [0]], [[0], [4], [5], [4]]],
    lead: 'koto', leadOct: 1, comp: 'harp', pad: 0.045, bass: 0.13, shaker: 0, rest: 0.3 },
  europa: { bpm: 58, beats: 4, root: 50, scale: 'yo', swing: 0,
    progs: [[[0], [3], [1], [4]], [[0], [2], [3], [0]], [[3], [1], [4], [0]], [[0], [4], [2], [3]]],
    lead: 'koto', leadOct: 1, comp: 'harp', pad: 0.055, bass: 0.09, shaker: 0, rest: 0.45 },
};

// rhythm cells per bar (in beats) for the tune; null = rest
const RHYTHMS4 = [[1, 1, 2], [1.5, 0.5, 2], [2, 1, 1], [1, 0.5, 0.5, 2], [3, 1], [0.5, 0.5, 1, 2], [1, 1, 1, 1]];
const RHYTHMS3 = [[1, 1, 1], [2, 1], [1.5, 0.5, 1], [3], [1, 2]];

export class Music {
  constructor(audio) {
    this.audio = audio; this.mood = null; this.timer = null;
    this.bar = 0; this.nextBarTime = 0; this.phrase = null; this.gain = null;
  }
  get ctx() { return this.audio.ctx; }

  start(moodId = 'boardwalk') {
    if (!this.ctx) return;
    if (this.mood?.id === moodId && this.timer) return;
    const old = this.gain;
    if (old) { old.gain.setTargetAtTime(0, this.ctx.currentTime, 0.8); setTimeout(() => { try { old.disconnect(); } catch { } }, 4000); }
    const m = MOODS[moodId] || MOODS.boardwalk;
    this.mood = { id: moodId, ...m };
    this.gain = this.ctx.createGain(); this.gain.gain.value = 0;
    this.gain.gain.setTargetAtTime(1, this.ctx.currentTime + 0.3, 1.2);
    this.gain.connect(this.audio.musicBus);
    this.send = this.ctx.createGain(); this.send.gain.value = 0.55; this.gain.connect(this.send); this.send.connect(this.audio.verbIn);
    this.bar = 0; this.nextBarTime = this.ctx.currentTime + 0.4;
    this.prog = this.mood.progs[0]; this.progN = 0; this.motifs = [this._motif(), this._motif()];
    clearInterval(this.timer);
    this.timer = setInterval(() => this._schedule(), 60);
  }
  stop() { clearInterval(this.timer); this.timer = null; if (this.gain) this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.5); }

  // --------------------------------------------------------------------- composition
  _deg(d, oct = 0) {   // scale degree (can run past 7) -> midi note
    const sc = SCALES[this.mood.scale], n = sc.length;
    const o = Math.floor(d / n), i = ((d % n) + n) % n;
    return this.mood.root + 12 * (o + oct) + sc[i];
  }
  _motif() {
    const R = this.mood.beats === 3 ? RHYTHMS3 : RHYTHMS4;
    const bars = [R[Math.floor(Math.random() * R.length)], R[Math.floor(Math.random() * R.length)]];
    let d = [0, 2, 4][Math.floor(Math.random() * 3)];
    const notes = bars.map(b => b.map(() => { d += [-2, -1, -1, 1, 1, 2, 0, 3][Math.floor(Math.random() * 8)]; d = clamp(d, -2, 9); return d; }));
    return { bars, notes };
  }
  _schedule() {
    const c = this.ctx; if (!c || !this.mood) return;
    while (this.nextBarTime < c.currentTime + 0.5) { this._bar(this.nextBarTime); this.nextBarTime += this.mood.beats * 60 / this.mood.bpm; this.bar++; }
  }
  _bar(t) {
    const m = this.mood, beat = 60 / m.bpm, b4 = this.bar % 4, b16 = this.bar % 16;
    if (b4 === 0) {   // new progression every 4 bars; new motif every 16
      this.prog = m.progs[Math.floor(Math.random() * m.progs.length)];
      if (b16 === 0) this.motifs = [this.motifs[1], this._motif()];
      this.phraseRest = Math.random() < m.rest;   // some phrases leave the tune out: room to breathe
    }
    const deg = this.prog[b4][0];
    const chord = [deg, deg + 2, deg + 4, deg + 6];
    // bass
    this._bass(midi(this._deg(deg, -1)), t, beat * m.beats * 0.95, m.bass);
    if (m.beats === 4 && Math.random() < 0.5) this._bass(midi(this._deg(deg + 4, -1)), t + beat * 2, beat * 1.8, m.bass * 0.7);
    // pad
    if (b4 === 0 || b4 === 2) this._pad(chord.slice(0, 3).map(d => midi(this._deg(d, 0))), t, beat * m.beats * 2, m.pad);
    // accompaniment
    if (m.comp === 'strum') for (const k of [1, 3]) { const s = k + (k % 2 ? m.swing : 0); chord.slice(0, 3).forEach((d, i) => this._pluck(midi(this._deg(d, 1)), t + s * beat + i * 0.018, 0.5, 0.05)); }
    else if (m.comp === 'harp') for (let k = 0; k < 6; k++) this._pluck(midi(this._deg(chord[[0, 1, 2, 3, 2, 1][k]], 1)), t + k * beat / 2, 1.2, 0.045);
    else if (m.comp === 'keys') { [0, 2].forEach(k => chord.forEach((d, i) => this._keys(midi(this._deg(d, 1)), t + k * beat + i * 0.03, 2.2, 0.03))); }
    if (m.shaker) for (let k = 0; k < m.beats * 2; k++) this._shaker(t + k * beat / 2 + (k % 2 ? m.swing * beat : 0), m.shaker * (k % 2 ? 0.6 : 1));
    // tune: motif A, A shifted to the chord, motif B, cadence
    if (!this.phraseRest) {
      const mo = this.motifs[b4 === 2 ? 1 : 0], cell = b4 % 2, rh = mo.bars[cell];
      let tt = t; const shift = b4 === 1 ? deg % 3 : 0;
      rh.forEach((len, i) => {
        let d = mo.notes[cell][i] + shift;
        if (b4 === 3 && i === rh.length - 1) d = deg + [0, 2, 4][Math.floor(Math.random() * 3)];  // land on the chord
        if (!(b4 === 3 && i === 0 && Math.random() < 0.3)) this._lead(midi(this._deg(d, m.leadOct)), tt + (i % 2 ? m.swing * beat : 0), len * beat);
        tt += len * beat;
      });
    } else if (Math.random() < 0.5) {
      // a few sparkles instead of a tune
      for (let k = 0; k < 3; k++) this._lead(midi(this._deg(chord[Math.floor(Math.random() * 3)] + 7, m.leadOct)), t + (k + Math.random()) * beat, beat, 0.5);
    }
  }

  // --------------------------------------------------------------------- instruments
  _env(t, a, d, peak) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(this.gain); return g; }
  _osc(type, f, t, end, out, detune = 0) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(out); o.start(t); o.stop(end); return o; }
  _lead(f, t, len, k = 1) {
    const inst = this.mood.lead;
    if (inst === 'marimba') { const g = this._env(t, 0.005, 0.7, 0.11 * k); this._osc('sine', f, t, t + 0.8, g); const g2 = this._env(t, 0.003, 0.12, 0.03 * k); this._osc('sine', f * 4, t, t + 0.2, g2); }
    else if (inst === 'musicbox') { const g = this._env(t, 0.003, 1.6, 0.08 * k); this._osc('sine', f * 2, t, t + 1.7, g, 4); const g2 = this._env(t, 0.002, 0.3, 0.025 * k); this._osc('sine', f * 2 * 5.4, t, t + 0.35, g2); }
    else if (inst === 'koto') { this._pluck(f, t, 1.6, 0.075 * k); const g = this._env(t, 0.003, 0.9, 0.03 * k); this._osc('sine', f * 2, t, t + 1, g); }
    else { const g = this._env(t, 0.004, 1.3, 0.1 * k); this._osc('sine', f, t, t + 1.4, g); const g2 = this._env(t, 0.002, 0.25, 0.03 * k); this._osc('sine', f * 5.4, t, t + 0.3, g2); }
  }
  _pluck(f, t, dur, vol) {
    const c = this.ctx, g = this._env(t, 0.004, dur, vol), fl = c.createBiquadFilter();
    fl.type = 'lowpass'; fl.frequency.setValueAtTime(3200, t); fl.frequency.exponentialRampToValueAtTime(500, t + dur * 0.6); fl.connect(g);
    this._osc('triangle', f, t, t + dur + 0.05, fl); this._osc('sawtooth', f, t, t + dur + 0.05, fl, 6);
  }
  _keys(f, t, dur, vol) { const g = this._env(t, 0.01, dur, vol); this._osc('sine', f, t, t + dur + 0.05, g); this._osc('sine', f * 2, t, t + dur * 0.5, this._env(t, 0.01, dur * 0.4, vol * 0.3)); }
  _pad(fs, t, dur, vol) {
    const c = this.ctx, g = c.createGain(), fl = c.createBiquadFilter();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    fl.type = 'lowpass'; fl.frequency.value = 900; fl.connect(g); g.connect(this.gain);
    for (const f of fs) { this._osc('triangle', f, t, t + dur + 0.1, fl, -7); this._osc('sawtooth', f, t, t + dur + 0.1, fl, 7); }
  }
  _bass(f, t, dur, vol) { const g = this._env(t, 0.02, dur, vol); this._osc('sine', f, t, t + dur + 0.05, g); this._osc('triangle', f, t, t + dur * 0.3, this._env(t, 0.01, dur * 0.25, vol * 0.25)); }
  _shaker(t, vol) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = this._env(t, 0.004, 0.05, vol);
    s.buffer = this.audio.noiseBuf; fl.type = 'highpass'; fl.frequency.value = 6500; s.connect(fl).connect(g); s.start(t, Math.random()); s.stop(t + 0.08);
  }
}

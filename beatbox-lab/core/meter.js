// Voice core: delivery meter. Pure JavaScript, no DOM, so a phone app and the Node tests use the same code.
// Generic: nothing here knows about sales. Apps add their own rules (see countRules).
//
// Meter: feed it 16 kHz mono samples (Float32, -1..1). It finds phrases (speech between pauses of 300 ms+) and, for each one,
// measures length, syllables (de Jong & Wempe style intensity peaks), pitch track (YIN), how the phrase ENDS (rising = upspeak,
// falling = certainty), whether the voice trails off, and whether it looks like a filled pause ("uhhh", "ummm").
// summarize(t0, t1) turns the phrases in a time window into turn stats (pace, pauses, pitch variety, endings, trail-offs).
//
// analyzeText(text, ctx): words, fillers, hedges, questions (open/closed), mirrors. markText(): marks fillers/hedges for display.

export const SR = 16000;
const HOP = 160;          // 10 ms
const WIN = 640;          // 40 ms pitch window (two periods of a 70 Hz voice)
const PHRASE_GAP_MS = 300;

export function yin(buf, sr = SR, fmin = 70, fmax = 400, thresh = 0.15) {
  const n = buf.length;
  const tauMin = Math.floor(sr / fmax);
  const tauMax = Math.min(Math.floor(sr / fmin), Math.floor(n / 2) - 2);
  const W = n - tauMax - 2;
  const d = new Float32Array(tauMax + 2);
  for (let tau = 1; tau <= tauMax + 1; tau++) {
    let s = 0;
    for (let i = 0; i < W; i++) { const x = buf[i] - buf[i + tau]; s += x * x; }
    d[tau] = s;
  }
  let run = 0; d[0] = 1;
  for (let tau = 1; tau <= tauMax; tau++) { run += d[tau]; d[tau] = run > 0 ? d[tau] * tau / run : 1; }
  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (d[t] < thresh) { while (t + 1 <= tauMax && d[t + 1] < d[t]) t++; tau = t; break; }
  }
  if (tau < 0) return { f0: 0, conf: 0 };
  const a = d[tau - 1] ?? d[tau], b = d[tau], c = d[tau + 1] ?? d[tau];
  const den = a - 2 * b + c;
  const shift = den ? Math.max(-1, Math.min(1, 0.5 * (a - c) / den)) : 0;
  return { f0: sr / (tau + shift), conf: 1 - b };
}

const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const sd = (a) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };
const st = (hz, ref) => 12 * Math.log2(hz / ref);
function slope(xs, ys) {
  const n = xs.length; if (n < 3) return 0;
  const mx = mean(xs), my = mean(ys); let num = 0, den = 0;
  for (let i = 0; i < n; i++) { num += (xs[i] - mx) * (ys[i] - my); den += (xs[i] - mx) ** 2; }
  return den ? num / den : 0;
}

export class Meter {
  constructor({ baseHz = 0, echoMarginDb = 8 } = {}) {
    this.baseHz = baseHz;            // speaker's normal pitch (from calibration); 0 = learn it
    this.echoMarginDb = echoMarginDb;
    this.ring = new Float32Array(WIN);
    this.pending = new Float32Array(0);
    this.t = 0;                      // ms of audio processed
    this.floor = -60;
    this.speaking = false; this.above = 0; this.below = 0;
    this.frames = []; this.pre = [];
    this.phrases = [];
    this.level = 0;                  // 0..1 for the UI ring
    this.pitchPool = [];             // voiced Hz seen, for learning baseHz
    this.listeners = new Set();
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(e) { for (const fn of this.listeners) fn(e); }

  push(samples, { botTalking = false } = {}) {
    let buf = samples;
    if (this.pending.length) { buf = new Float32Array(this.pending.length + samples.length); buf.set(this.pending); buf.set(samples, this.pending.length); }
    let i = 0;
    for (; i + HOP <= buf.length; i += HOP) this.hop(buf.subarray(i, i + HOP), botTalking);
    this.pending = buf.slice(i);
  }

  hop(h, botTalking) {
    this.ring.copyWithin(0, HOP); this.ring.set(h, WIN - HOP);
    let e = 0; for (let i = WIN - 2 * HOP; i < WIN; i++) e += this.ring[i] * this.ring[i];
    const db = 10 * Math.log10(e / (2 * HOP) + 1e-10);
    this.t += 10;
    if (!this.speaking) {
      if (db < this.floor) this.floor = 0.8 * this.floor + 0.2 * db; else this.floor += 0.003 * (db - this.floor);
      this.floor = Math.max(-90, Math.min(-30, this.floor));
    }
    const margin = botTalking ? this.echoMarginDb : 0;
    const on = this.floor + 14 + margin, off = this.floor + 9 + margin;
    let f0 = 0, conf = 0;
    if (db > this.floor + 8) ({ f0, conf } = yin(this.ring));
    const voiced = f0 > 0 && conf > 0.75 && db > this.floor + 10;
    const fr = { t: this.t, db, f0: voiced ? f0 : 0 };
    this.level = Math.max(0, Math.min(1, (db - this.floor - 6) / 36));
    if (voiced && this.pitchPool.length < 6000) this.pitchPool.push(f0);

    if (!this.speaking) {
      this.pre.push(fr); if (this.pre.length > 3) this.pre.shift();
      if (db > on) { if (++this.above >= 3) { this.speaking = true; this.below = 0; this.frames = [...this.pre]; this.emit({ type: 'speechStart', t: this.frames[0].t - 10 }); } }
      else this.above = 0;
    } else {
      this.frames.push(fr);
      if (db < off) this.below++; else this.below = 0;
      if (this.below * 10 >= PHRASE_GAP_MS) {
        const frames = this.frames.slice(0, this.frames.length - this.below);
        this.speaking = false; this.above = 0; this.below = 0; this.frames = []; this.pre = [];
        const p = this.finishPhrase(frames);
        if (p) { this.phrases.push(p); if (this.phrases.length > 3000) this.phrases.splice(0, 1000); this.emit({ type: 'phrase', phrase: p }); }
        this.emit({ type: 'speechEnd', t: this.t - PHRASE_GAP_MS });
      }
    }
  }

  // Close any phrase still open (call at the end of a take).
  flush() {
    if (!this.speaking) return null;
    const p = this.finishPhrase(this.frames.slice(0, this.frames.length - this.below));
    this.speaking = false; this.frames = []; this.below = 0; this.above = 0;
    if (p) { this.phrases.push(p); this.emit({ type: 'phrase', phrase: p }); }
    return p;
  }

  learnedBaseHz() { return this.baseHz || (this.pitchPool.length > 50 ? median(this.pitchPool) : 0); }

  finishPhrase(frames) {
    if (frames.length < 8) return null;                          // under 80 ms: a click, not speech
    const start = frames[0].t - 10, end = frames[frames.length - 1].t;
    const dur = (end - start) / 1000;
    const dbs = frames.map(f => f.db);
    const vf = frames.filter(f => f.f0 > 0);
    const voicedRatio = vf.length / frames.length;
    if (dur < 0.15 && voicedRatio < 0.4) return null;
    // syllables: peaks in smoothed intensity, 2 dB above the dips on both sides, voiced, not too quiet
    const sm = dbs.map((_, i) => mean(dbs.slice(Math.max(0, i - 1), i + 2)));
    const loud = pct(sm, 0.9);
    const peaks = [];
    for (let i = 1; i < sm.length - 1; i++) {
      if (!(sm[i] >= sm[i - 1] && sm[i] > sm[i + 1])) continue;
      if (sm[i] < loud - 18) continue;
      const near = frames.slice(Math.max(0, i - 3), i + 4).some(f => f.f0 > 0);
      if (!near) continue;
      peaks.push(i);
    }
    const syl = [];
    for (const i of peaks) {
      const prev = syl.length ? syl[syl.length - 1] : -1;
      if (prev >= 0 && i - prev < 6) { if (sm[i] > sm[prev]) syl[syl.length - 1] = i; continue; } // 70 ms minimum spacing
      const leftMin = Math.min(...sm.slice(prev >= 0 ? prev : 0, i + 1));
      if (prev >= 0 && sm[i] - leftMin < 1.2) { if (sm[i] > sm[prev]) syl[syl.length - 1] = i; continue; }
      syl.push(i);
    }
    // pitch in semitones vs the speaker's normal pitch, octave jumps dropped
    const ref = this.learnedBaseHz() || median(vf.map(f => f.f0)) || 120;
    let sts = vf.map(f => ({ t: f.t, s: st(f.f0, ref) }));
    const mid = median(sts.map(x => x.s));
    sts = sts.filter(x => Math.abs(x.s - mid) < 7);
    const pitchSd = sd(sts.map(x => x.s));
    // ending: last 400 ms of voiced pitch vs the body of the phrase
    let ending = 'flat', endDelta = 0;
    const tail = sts.filter(x => x.t > end - 400);
    const body = sts.filter(x => x.t <= end - 400);
    if (tail.length >= 5 && body.length >= 5) {
      const endSt = median(tail.slice(-5).map(x => x.s));
      endDelta = endSt - median(body.map(x => x.s));
      const sl = slope(tail.map(x => x.t / 1000), tail.map(x => x.s));
      if ((endDelta >= 2 && sl > 0) || endDelta > 3) ending = 'rise';
      else if (endDelta < -1.5) ending = 'fall';
    } else if (tail.length >= 6 && dur < 0.9) {
      const sl = slope(tail.map(x => x.t / 1000), tail.map(x => x.s));
      if (sl > 10) ending = 'rise'; else if (sl < -6) ending = 'fall';
    }
    // trailing off: the last 250 ms is much quieter than the loud part of the phrase
    const lastDb = mean(dbs.slice(-25));
    const trail = dur > 0.8 && pct(dbs, 0.75) - lastDb > 10;
    // filled pause ("uhhh"): one long steady voiced vowel, flat pitch, steady loudness
    const filled = dur >= 0.25 && dur <= 1.6 && syl.length <= 1 && voicedRatio >= 0.6 && pitchSd < 1.0 && sd(dbs.slice(2, -2)) < 3.5;
    return {
      start, end, dur: +dur.toFixed(3), syllables: syl.length, voicedRatio: +voicedRatio.toFixed(2),
      pitchSd: +pitchSd.toFixed(2), meanSt: +mean(sts.map(x => x.s)).toFixed(2), ending, endDelta: +endDelta.toFixed(2),
      trail, filled, loudDb: +pct(dbs, 0.75).toFixed(1), st: sts.map(x => +x.s.toFixed(1)),
    };
  }

  // Stats for everything said between t0 and t1 (ms on the meter clock).
  summarize(t0 = 0, t1 = Infinity) {
    const P = this.phrases.filter(p => p.start >= t0 - 50 && p.start < t1);
    return summarizePhrases(P);
  }
}

export function summarizePhrases(P) {
  if (!P.length) return { phrases: 0, speakSec: 0, spanSec: 0, syllables: 0, sylPerSec: 0, estWpm: 0, pauses: 0, deliberatePauses: 0, stalls: 0, longestPause: 0, pitchSd: 0, rises: 0, falls: 0, trails: 0, filledPauses: 0, firstT: 0, lastT: 0 };
  const speakSec = P.reduce((s, p) => s + p.dur, 0);
  const spanSec = (P[P.length - 1].end - P[0].start) / 1000;
  const gaps = [];
  for (let i = 1; i < P.length; i++) gaps.push((P[i].start - P[i - 1].end) / 1000);
  const syllables = P.reduce((s, p) => s + p.syllables, 0);
  const allSt = P.flatMap(p => p.st);
  const real = P.filter(p => !p.filled && p.dur >= 0.5);
  return {
    phrases: P.length,
    speakSec: +speakSec.toFixed(1),
    spanSec: +spanSec.toFixed(1),
    syllables,
    sylPerSec: +(syllables / Math.max(0.5, speakSec)).toFixed(2),
    // speech rate counts the pauses too (that's what a listener hears). The peak counter misses ~1 in 5 syllables, so
    // 1.2 detected peaks ≈ 1 word (checked on test clips at 100-160 wpm). Only a fallback: apps use transcript words when they have them.
    estWpm: Math.round(syllables / Math.max(1, spanSec) * 60 / 1.2),
    pauses: gaps.length,
    deliberatePauses: gaps.filter(g => g >= 0.6 && g <= 3).length,
    stalls: gaps.filter(g => g > 3).length,
    longestPause: +(gaps.length ? Math.max(...gaps) : 0).toFixed(1),
    pitchSd: +sd(allSt).toFixed(2),
    rises: real.filter(p => p.ending === 'rise').length,
    falls: real.filter(p => p.ending === 'fall').length,
    endings: real.filter(p => p.ending !== 'flat').length,
    trails: P.filter(p => p.trail).length,
    filledPauses: P.filter(p => p.filled).length,
    firstT: P[0].start, lastT: P[P.length - 1].end,
  };
}

// ---------------- text facts ----------------
const RX = (s) => new RegExp(s, 'gi');
const FILLERS = [
  ['um', RX("\\b(u+m+|u+h+m+|e+r+m+|h?mm+)\\b")],
  ['uh', RX("\\b(u+h+|e+r+|a+h+)\\b(?![-'])")],
  ['like', RX("(?:^|[,.;!?]\\s*|\\b(?:and|so|but|just|it's|its|was)\\s+)like(?=\\s*,|\\s+(?:um|uh|you know|i mean|so|literally|basically)\\b)|,\\s*like\\s*,")],
  ['you know', RX("\\byou know(?=\\s*[,.!?]|\\s+(?:like|um|uh|so|and|what i mean)\\b|\\s*$)")],
  ['I mean', RX("(?:^|[,.;!?]\\s*)i mean\\b")],
  ['basically', RX("\\bbasically\\b")],
  ['literally', RX("\\bliterally\\b")],
  ['so yeah', RX("\\bso,? yeah\\b")],
  ['and stuff', RX("\\b(?:and stuff|or whatever|and everything|stuff like that|and all that)\\b")],
  ['right?', RX(",\\s*right\\?")],
];
const HEDGES = [
  ['I think', RX("\\bi think\\b")], ['I guess', RX("\\bi guess\\b")], ['I feel like', RX("\\bi feel like\\b")],
  ['maybe', RX("\\bmaybe\\b")], ['probably', RX("\\bprobably\\b")], ['kind of', RX("\\b(?:kind of|kinda|sort of|sorta)\\b")],
  ['just', RX("\\bjust\\b")], ['hopefully', RX("\\bhopefully\\b")], ['try to', RX("\\b(?:try to|i'll try|trying to)\\b")],
  ['a little bit', RX("\\ba little bit\\b")], ['sorry', RX("\\bsorry\\b")], ['makes sense?', RX("\\b(?:does that make sense|if that makes sense|make sense\\?)")],
  ['honestly', RX("\\b(?:honestly|to be honest|to be fair)\\b")], ['not sure', RX("\\b(?:i'm not sure|not really sure|i could be wrong)\\b")],
  ['pretty much', RX("\\bpretty much\\b")], ['actually', RX("\\bactually\\b")],
];
const OPEN_Q = /^(what|how|why|tell me|walk me|talk me|help me understand|describe|where|when|who|which)\b/i;
const CLOSED_Q = /^(do|does|did|is|are|was|were|can|could|would|will|have|has|should|shall|isn't|aren't|don't|doesn't)\b/i;
const count = (rx, s) => (s.match(rx) || []).length;

export function analyzeText(text = '', { prevOther = '' } = {}) {
  const t = String(text).replace(/\s+/g, ' ').trim();
  const words = t ? t.split(' ').filter(w => /[a-z0-9$]/i.test(w)).length : 0;
  const fillers = []; let fillerCount = 0;
  for (const [name, rx] of FILLERS) { const n = count(rx, t); if (n) { fillers.push([name, n]); fillerCount += n; } }
  const hedges = []; let hedgeCount = 0;
  for (const [name, rx] of HEDGES) { let n = count(rx, t); if (name === 'just' && n < 2) n = 0; if (name === 'actually' && n < 2) n = 0; if (n) { hedges.push([name, n]); hedgeCount += n; } }
  const sentences = t.split(/(?<=[.!?])\s+/).filter(Boolean);
  let questions = 0, openQ = 0, closedQ = 0;
  for (const s of sentences) {
    const core = s.replace(/^(so|and|but|okay|ok|right|well|um|uh|like),?\s+/i, '');
    const isQ = /\?\s*$/.test(s) || ((OPEN_Q.test(core) || CLOSED_Q.test(core)) && !/[.!]\s*$/.test(s) && s === sentences[sentences.length - 1] && !/\?/.test(t));
    if (!isQ) continue;
    questions++;
    if (OPEN_Q.test(core)) openQ++; else closedQ++;
  }
  let mirror = false;   // a short reply that repeats the other person's last words ("...stopped working?")
  if (prevOther && words > 0 && words <= 7) {
    const tail = prevOther.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean).slice(-4);
    const mine = t.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean);
    const hits = tail.filter(w => w.length > 2 && mine.includes(w)).length;
    mirror = hits >= 2 || (hits >= 1 && tail.length <= 2);
  }
  return { words, fillers, fillerCount, hedges, hedgeCount, questions, openQ, closedQ, mirror };
}

// Apps add their own text rules on top: rules = { name: regex }. Returns { name: count }.
export function countRules(text = '', rules = {}) {
  const out = {};
  for (const [k, rx] of Object.entries(rules)) out[k] = (String(text).match(new RegExp(rx.source, rx.flags.includes('g') ? rx.flags : rx.flags + 'g')) || []).length;
  return out;
}

// Mark fillers and hedges inside a line for the transcript view: returns [{text, kind}] pieces (kind: '', 'filler', 'hedge').
export function markText(text = '') {
  const marks = [];
  for (const [, rx] of FILLERS) for (const m of text.matchAll(new RegExp(rx.source, 'gi'))) {
    const w = m[0].replace(/^[,.;!?\s]+|^(?:and|so|but|just|it's|its|was)\s+/i, '');
    const at = m.index + m[0].length - w.length - (m[0].match(/\s*$/)?.[0].length || 0);
    marks.push([Math.max(m.index, at), m.index + m[0].length, 'filler']);
  }
  for (const [name, rx] of HEDGES) { if (name === 'just' || name === 'actually') continue; for (const m of text.matchAll(new RegExp(rx.source, 'gi'))) marks.push([m.index, m.index + m[0].length, 'hedge']); }
  marks.sort((a, b) => a[0] - b[0]);
  const out = []; let at = 0;
  for (const [s, e, k] of marks) { if (s < at) continue; if (s > at) out.push({ text: text.slice(at, s), kind: '' }); out.push({ text: text.slice(s, e), kind: k }); at = e; }
  if (at < text.length) out.push({ text: text.slice(at), kind: '' });
  return out;
}

// Beatbox Lab: turn a recording into a coaching read.
//   analyze(x, sr, { kit, onProgress }) -> { spec, hits, classes, pulse, timing, consistency, flags, scores, bars, patterns, trends }
// Everything is measured against YOUR OWN normal (the median of each sound in this take, or your saved kit),
// so a flag means "this one is different from how you usually make it", never "different from some ideal".
import { spectrogram, detectHits, hitFeatures, featVec, chooseK, onsetEnvelope, estimateTempo, gridTempo, trackBeats, median, mad, mean, pct } from './dsp.js';
import { noteFor } from './coach-rules.js';

// Air/breath thresholds. Starting values from synthesized tests; calibrate on real takes (see CLAUDE.md).
export const STYLE = { tailGap: 0.3, tailAttackMs: 14, tailFlat: 0.2, tailDrop: 3, splitMin: 0.035, textureLen: 0.13, airRel: -22, airHigh: 0.3 };

export const SYMBOL = { kick: 'B', snare: 'K', hihat: 't', cymbal: 'ts', bass: 'b~', click: 'c', roll: 'r', tom: 'o', effect: 'fx', vocal: 'v', scratch: 's', breath: 'h' };

// A first guess at what a group of hits is, from how it sounds. The user confirms or renames it.
export function guessFamily(c) {
  const { centroid, dur, low, mid, high, air, hz, flat } = c;
  if (hz && dur > 0.18 && centroid < 900) return 'bass';
  if (low > 0.35 && dur < 0.3 && centroid < 700) return 'kick';
  if (dur < 0.035 && flat < 0.25 && mid + high > 0.6) return 'click';
  if (air + high > 0.55 && centroid > 4500) return dur > 0.16 ? 'cymbal' : 'hihat';
  if (hz && dur > 0.2) return 'vocal';
  if (centroid > 1200 && flat > 0.12) return 'snare';
  if (centroid < 1200 && dur < 0.25) return low > 0.2 ? 'kick' : 'tom';
  return dur > 0.25 ? 'effect' : 'snare';
}

const nearest = (v, list) => { let bi = -1, bd = Infinity; list.forEach((c, i) => { let s = 0; for (let k = 0; k < v.length; k++) s += (v[k] - c[k]) ** 2; if (s < bd) { bd = s; bi = i; } }); return { i: bi, d: Math.sqrt(bd) }; };

// One group of hits -> its "normal": medians of every feature, the most typical hit (medoid), and how spread out it is.
export function makeClass(hits, memIdx, kit = null) {
  const mem = memIdx.map(i => hits[i]);
  const med = (f) => median(mem.map(h => h[f]));
  const c = { n: mem.length, centroid: med('centroid'), dur: med('dur'), peakDb: med('peakDb'), low: med('low'), mid: med('mid'), high: med('high'), air: med('air'), flat: med('flat') };
  const pitched = mem.filter(h => h.hz).length / mem.length; c.hz = pitched > 0.6 ? median(mem.filter(h => h.hz).map(h => h.hz)) : 0;
  c.fp = mem[0].fp.map((_, b) => +median(mem.map(h => h.fp[b])).toFixed(1));
  c.vec = mem[0].vec.map((_, d) => median(mem.map(h => h.vec[d])));
  const dists = mem.map(h => Math.sqrt(h.vec.reduce((s, v, d) => s + (v - c.vec[d]) ** 2, 0)));
  c.radius = median(dists) || 1; c.spread = mad(dists);
  c.medoid = memIdx[dists.indexOf(Math.min(...dists))];
  if (kit) Object.assign(c, { id: kit.id, name: kit.name, family: kit.family, soundId: kit.soundId, confirmed: !kit.provisional, fromKit: true, kitEntry: kit, kitRadius: kit.radius });
  else { c.family = guessFamily(c); c.confirmed = false; }
  c.memIdx = memIdx.slice();
  return c;
}

export function analyze(x, sr, { kit = [], onProgress = () => {}, sensitivity = 1 } = {}) {
  onProgress(0.02, 'Reading the sound');
  const spec = spectrogram(x, sr, { onProgress: (p) => onProgress(0.02 + p * 0.5, 'Reading the sound') });
  onProgress(0.55, 'Finding every hit');
  const { hits: raw, gate } = detectHits(x, sr, spec, { sensitivity });
  let hits = raw.map((h, i) => ({ i, ...hitFeatures(x, sr, spec, h), strength: +h.strength.toFixed(2), next: h.next }));
  // Breath after a sound that the detector split off as its own "hit" (soft start, noisy, quieter, right after a sound)
  // belongs to that sound. Left alone it reads as a stray hi-hat and pulls the beat apart.
  const tails = [];
  { const kept = []; for (const h of hits) { const p = kept[kept.length - 1];
      if (p && h.t - p.t < STYLE.tailGap && h.attackMs >= STYLE.tailAttackMs && h.flat >= STYLE.tailFlat && h.peakDb <= p.peakDb - STYLE.tailDrop) {
        p.airTail = +(h.t + h.dur - p.t).toFixed(3); p.next = h.next; tails.push({ t: h.t, dur: h.dur, parentT: p.t }); continue; }
      kept.push(h); }
    hits = kept; hits.forEach((h, i) => { h.i = i; }); }
  // does this hit carry air after the attack? (its own tail, or a split-off breath)
  hits.forEach(h => { h.hasAir = !!h.airTail; });   // split-off breath; air inside a hit's own tail is judged per sound below
  if (hits.length < 4) return { spec, hits, classes: [], empty: true, duration: x.length / sr, gate };
  onProgress(0.7, 'Grouping your sounds');
  const V = hits.map(featVec); hits.forEach((h, i) => { h.vec = V[i]; });

  // 1) hits that match a saved kit sound take its name; 2) the rest are grouped fresh
  const kitV = kit.filter(k => k.vec?.length === V[0].length);
  const assigned = hits.map((_, i) => { if (!kitV.length) return -1; const n = nearest(V[i], kitV.map(k => k.vec)); return n.d < Math.max(1.8, (kitV[n.i].radius || 1.5) * 2.2) ? n.i : -1; });
  const freeIdx = hits.map((_, i) => i).filter(i => assigned[i] < 0);
  const groups = {};
  kitV.forEach((k, j) => { const mem = hits.map((_, i) => i).filter(i => assigned[i] === j); if (mem.length) groups['kit:' + k.id] = { kit: k, mem }; });
  if (freeIdx.length) {
    const r = chooseK(freeIdx.map(i => V[i]), 8);
    r.labels.forEach((l, n) => { (groups['new:' + l] ||= { mem: [] }).mem.push(freeIdx[n]); });
  }
  let classes = Object.entries(groups).map(([key, g]) => makeClass(hits, g.mem, g.kit));
  // a new group that sounds like the same kind of thing as a kit sound and sits near it is that kit sound played a bit differently
  for (const c of classes.filter(c => !c.kitRef && !c.confirmed && !c.name)) {
    let best = null, bd = Infinity;
    classes.forEach(k => { if (!k.fromKit || !k.confirmed || k.family !== c.family) return; const d = Math.sqrt(c.vec.reduce((s, v, i) => s + (v - k.vec[i]) ** 2, 0)); if (d < bd) { bd = d; best = k; } });
    if (best && bd < Math.max(3, (best.kitRadius || best.radius) * 4)) { best.absorb = (best.absorb || []).concat(c.memIdx); c.absorbed = true; }
  }
  classes = classes.filter(c => !c.absorbed).map(c => c.absorb ? makeClass(hits, [...c.memIdx, ...c.absorb], c.kitEntry) : c);
  // two unnamed groups of the same kind that sit close together are one sound with a bit of spread (merge them)
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < classes.length && !again; i++) for (let j = i + 1; j < classes.length && !again; j++) {
      const A = classes[i], B = classes[j];
      if (A.confirmed || B.confirmed || A.family !== B.family) continue;
      const r = (u, v) => Math.max(u, v) / Math.max(1e-9, Math.min(u, v));
      const d = Math.sqrt(A.vec.reduce((s, v, k) => s + (v - B.vec[k]) ** 2, 0));
      if (r(A.centroid, B.centroid) < 1.3 && r(A.dur, B.dur) < 1.4 && d < 1.6 * (A.radius + B.radius)) { classes.splice(j, 1); classes[i] = makeClass(hits, [...A.memIdx, ...B.memIdx]); again = true; }
    }
  }
  // order: by family weight then size; give unnamed groups a letter + guess
  const famOrder = ['kick', 'snare', 'hihat', 'bass', 'click', 'cymbal', 'tom', 'roll', 'vocal', 'effect', 'scratch', 'breath'];
  classes.sort((a, b) => famOrder.indexOf(a.family) - famOrder.indexOf(b.family) || b.n - a.n);
  let letter = 0;
  classes.forEach((c, ci) => {
    c.idx = ci; c.symbol = SYMBOL[c.family] || '?';
    if (!c.confirmed && !c.name) { let nm; do { nm = `Sound ${String.fromCharCode(65 + letter++)}`; } while (classes.some(o => o.name === nm)); c.id = 'new-' + ci; c.name = nm; }
    c.memIdx.forEach(i => { hits[i].cls = ci; });
  });

  onProgress(0.8, 'Finding your pulse');
  const env = onsetEnvelope(spec);
  // tempo: the hit grid first (robust to syncopation), loudness autocorrelation as the fallback
  const main = hits.filter((h, i) => Math.min(h.t - (hits[i - 1]?.t ?? -9), (hits[i + 1]?.t ?? 1e9) - h.t) >= 0.07);
  const gt = gridTempo(main.map(h => h.t), main.map(h => h.strength));
  const bpm0 = gt && gt.fit > 0.55 ? gt.bpm : estimateTempo(env, spec.fps);
  let beats = trackBeats(env, spec.fps, bpm0, { offset: spec.n / 2 / sr });
  // A fixed grid at the hit-grid tempo often fits short steady turns better than the tracker (which wobbles at the edges).
  // Keep whichever puts the hits closer to their 16ths.
  if (gt && gt.fit > 0.55) {
    const P = 60 / gt.bpm, d = P / 4, dur = x.length / sr;
    const grid16 = (b) => { const out = []; for (let i = 0; i + 1 < b.length; i++) for (let j = 0; j < 4; j++) out.push(b[i] + (b[i + 1] - b[i]) * j / 4); return out; };
    const fitOf = (b) => { const g = grid16(b); let k = 0; return median(main.map(h => { while (k + 1 < g.length && g[k + 1] <= h.t) k++; return Math.min(Math.abs(h.t - g[k]), Math.abs((g[k + 1] ?? 1e9) - h.t)); })); };
    // which 16th of the grid is the beat: the one with the most weight from kicks, basses and snares
    let bestJ = 0, bestW = -1;
    for (let j = 0; j < 4; j++) { const ph = gt.phase + j * d; let s = 0; for (const h of main) { const q = ((h.t - ph) / P) % 1, dq = Math.min(q < 0 ? q + 1 : q, 1 - (q < 0 ? q + 1 : q)); if (dq * P < d / 2) s += h.strength * (['kick', 'snare', 'bass'].includes(classes[h.cls]?.family) ? 2 : 1); } if (s > bestW) { bestW = s; bestJ = j; } }
    let b0 = gt.phase + bestJ * d; while (b0 - P > -P) b0 -= P;
    const fixed = []; for (let t = b0; t < dur + P; t += P) fixed.push(t);
    if (fitOf(fixed) < fitOf(beats) * 0.9) beats = fixed;
  }
  // bar line: try the 4 offsets, score kicks on 1 and 3, snares on 2 and 4
  const famOf = (h) => classes[h.cls]?.family;
  const beatIdx = (t) => { let lo = 0, hi = beats.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (beats[m] <= t) lo = m; else hi = m - 1; } return lo; };
  const place = (t) => {
    const i = beatIdx(t), b0 = beats[i], b1 = beats[i + 1] ?? b0 + (b0 - (beats[i - 1] ?? b0 - 0.6));
    const T = b1 - b0, fr = (t - b0) / T; let s = Math.round(fr * 4), bi = i;
    if (s === 4) { s = 0; bi = i + 1; }
    const grid = (beats[bi] ?? b0 + T) + (s / 4) * T;
    return { beat: bi, sixteenth: s, grid, dev: t - grid, T };
  };
  hits.forEach(h => Object.assign(h, place(h.t)));
  // The pulse is yours: a constant lean ahead of or behind the tracked beat is removed; what's left is wobble.
  { const lean = median(hits.filter(h => Math.abs(h.dev) < h.T / 8).map(h => h.dev)); if (isFinite(lean)) { beats = beats.map(b => b + lean); hits.forEach(h => Object.assign(h, place(h.t))); } }
  let bestOff = 0, bestS = -Infinity;
  for (let off = 0; off < 4; off++) {
    let s = 0; for (const h of hits) { if (h.sixteenth !== 0) continue; const pos = ((h.beat - off) % 4 + 4) % 4, f = famOf(h); if (f === 'kick' || f === 'bass') s += pos === 0 ? 2 : pos === 2 ? 1 : -0.5; if (f === 'snare') s += pos === 1 || pos === 3 ? 1.5 : -0.5; }
    if (s > bestS) { bestS = s; bestOff = off; }
  }
  hits.forEach(h => { const rel = h.beat - bestOff; h.bar = Math.floor(rel / 4); h.pos = ((rel % 4 + 4) % 4) * 4 + h.sixteenth; });
  const minBar = Math.min(...hits.map(h => h.bar)); hits.forEach(h => { h.bar -= minBar; });
  const period = median(beats.slice(1).map((b, i) => b - beats[i]));
  const bpm = 60 / period;

  // ---------- timing ----------
  // ornaments (rolls, flams, fast clicks under 70 ms apart) and off-grid notes (triplets) aren't scored for timing
  hits.forEach((h, i) => { const gap = Math.min(h.t - (hits[i - 1]?.t ?? -9), (hits[i + 1]?.t ?? 1e9) - h.t); h.ornament = gap < 0.07; h.offGrid = Math.abs(h.dev) > h.T / 8 * 0.9; });
  const timed = hits.filter(h => !h.ornament && !h.offGrid && classes[h.cls]?.family !== 'bass');
  const absDev = timed.map(h => Math.abs(h.dev * 1000));
  const timing = { medAbsMs: +median(absDev).toFixed(1), p90Ms: +pct(absDev, 0.9).toFixed(1), n: timed.length, offGrid: hits.filter(h => h.offGrid).length, byClass: [], byPos: [] };
  classes.forEach(c => { const m = timed.filter(h => h.cls === c.idx); if (m.length >= 4) timing.byClass.push({ cls: c.idx, meanMs: +mean(m.map(h => h.dev * 1000)).toFixed(1), medAbsMs: +median(m.map(h => Math.abs(h.dev * 1000))).toFixed(1), n: m.length }); });
  for (let p = 0; p < 16; p++) { const m = timed.filter(h => h.pos === p); if (m.length >= 4) timing.byPos.push({ pos: p, meanMs: +mean(m.map(h => h.dev * 1000)).toFixed(1), n: m.length }); }

  // tempo over time: 8-beat windows
  const tempoCurve = []; for (let i = 0; i + 8 < beats.length; i += 4) tempoCurve.push({ t: +beats[i].toFixed(2), bpm: +(60 * 8 / (beats[i + 8] - beats[i])).toFixed(1) });
  const tc = tempoCurve.map(p => p.bpm);
  const pulse = { bpm: +bpm.toFixed(1), beats: beats.map(b => +b.toFixed(4)), barOffset: bestOff, curve: tempoCurve, startBpm: +median(tc.slice(0, 3)).toFixed(1), endBpm: +median(tc.slice(-3)).toFixed(1), range: tc.length ? +(pct(tc, 0.95) - pct(tc, 0.05)).toFixed(1) : 0 };

  onProgress(0.9, 'Checking every sound against your normal');
  // ---------- style read: is the air on a sound deliberate? ----------
  // Deliberate style repeats: the same air on (nearly) every hit, or only on fixed spots in the bar. Air that comes and
  // goes at no fixed spot is the only kind worth "fixing", and even then the user decides (they can mark it as style).
  classes.forEach(c => {
    const mem0 = c.memIdx.map(i => hits[i]);
    // air inside a hit's own tail, judged within this sound: do its hits split into short tails and long breathy ones?
    if (mem0.length >= 4) {
      const L = mem0.map(h => h.airTail || h.tail?.len || 0), Hh = mem0.map(h => h.tail?.high || 0);
      let lo = Math.min(...L), hi = Math.max(...L);
      for (let it = 0; it < 12; it++) { const A = L.filter(v => Math.abs(v - lo) <= Math.abs(v - hi)), B = L.filter(v => Math.abs(v - lo) > Math.abs(v - hi)); if (!A.length || !B.length) break; lo = mean(A); hi = mean(B); }
      const isLong = L.map(v => Math.abs(v - hi) < Math.abs(v - lo));
      const spread = mad(L.map((v, i) => v - (isLong[i] ? hi : lo))) || 0.004;
      const nLong = isLong.filter(Boolean).length, longHigh = median(Hh.filter((_, i) => isLong[i]));
      const split = hi - lo >= STYLE.splitMin && hi - lo >= 3 * spread && nLong >= 2 && mem0.length - nLong >= 2 && longHigh >= STYLE.airHigh;
      // no split: the whole sound is airy only if every tail is long and breathy (a texture), otherwise it's just how the sound ends
      const allAiry = !split && median(L) >= STYLE.textureLen && median(Hh) >= STYLE.airHigh && median(mem0.map(h => h.tail?.rel ?? -60)) > STYLE.airRel;
      mem0.forEach((h, i) => { h.hasAir = h.hasAir || (split ? isLong[i] : allAiry); });
    }
    const mem = mem0; const n = mem.length, airN = mem.filter(h => h.hasAir).length, share = n ? airN / n : 0;
    const byPos = {}; mem.forEach(h => { const k = h.pos ?? -1; (byPos[k] ||= { n: 0, air: 0 }).n++; if (h.hasAir) byPos[k].air++; });
    const spots = Object.entries(byPos).filter(([k, v]) => k >= 0 && v.n >= 2);
    const airSpots = spots.filter(([, v]) => v.air / v.n >= 0.8).map(([k]) => +k), cleanSpots = spots.filter(([, v]) => v.air / v.n <= 0.2).map(([k]) => +k);
    const covered = spots.reduce((a, [, v]) => a + v.n, 0);
    let kind = 'none';
    if (n < 4 || share < 0.15) kind = 'none';
    else if (share >= 0.75) kind = 'texture';
    else if (airSpots.length && airSpots.length + cleanSpots.length === spots.length && covered >= n * 0.7) kind = 'accent';
    else kind = 'loose';
    c.style = { kind, share: +share.toFixed(2), airN, n, airSpots, tailLen: +(median(mem.filter(h => h.hasAir).map(h => h.airTail || h.tail?.len || 0)) || 0).toFixed(3) };
  });

  // ---------- consistency ----------
  const TOL = { centroid: 0.14, peakDb: 3, dur: 0.3, hz: 50 }; // ±14 % brightness, ±3 dB, ±30 % length, ±50 cents
  const consistency = [], flags = [];
  classes.forEach(c => {
    const mem = c.memIdx.map(i => hits[i]); if (mem.length < 4) return;
    // two normals when a sound is sometimes airy and sometimes clean: each hit is compared with its own kind,
    // so air never counts as "brighter" or "longer" (whether the air itself is placed well is the style read's job)
    const normOf = (group) => { const uncut = group.filter(h => !h.cut); return { centroid: median(group.map(h => h.centroid)), peakDb: median(group.map(h => h.peakDb)), dur: uncut.length >= 3 ? median(uncut.map(h => h.dur)) : median(group.map(h => h.dur)) }; };
    const airy = mem.filter(h => h.hasAir), clean = mem.filter(h => !h.hasAir), split = airy.length >= 3 && clean.length >= 3;
    const nAll = normOf(mem), nAir = split ? normOf(airy) : nAll, nClean = split ? normOf(clean) : nAll;
    const devs = mem.map(h => {
      const N = h.hasAir ? nAir : nClean;
      const d = { bright: Math.log2(h.centroid / N.centroid), level: h.peakDb - N.peakDb, length: h.cut ? 0 : Math.log2(h.dur / N.dur), cents: c.hz && h.hz ? 1200 * Math.log2(h.hz / c.hz) : 0 };
      d.out = [];
      if (Math.abs(d.bright) > Math.log2(1 + TOL.centroid)) d.out.push('bright');
      if (Math.abs(d.level) > TOL.peakDb) d.out.push('level');
      if (Math.abs(d.length) > Math.log2(1 + TOL.dur) && c.family !== 'click') d.out.push('length');
      if (c.hz && h.hz && Math.abs(d.cents) > TOL.hz) d.out.push('pitch');
      return d;
    });
    const inTol = devs.filter(d => !d.out.length).length / mem.length;
    const spreadPct = (Math.pow(2, mad(devs.map(d => d.bright))) - 1) * 100;
    const row = { cls: c.idx, n: mem.length, score: Math.round(inTol * 100), brightSpreadPct: +spreadPct.toFixed(1), levelSpreadDb: +mad(devs.map(d => d.level)).toFixed(1), lengthSpreadPct: +((Math.pow(2, mad(devs.map(d => d.length))) - 1) * 100).toFixed(1), pitchSpreadCents: c.hz ? Math.round(mad(devs.map(d => d.cents))) : null };
    // same sound, different spot in the bar (e.g. beat 4 snares duller than beat 2)
    const byPos = {}; mem.forEach((h, k) => { (byPos[h.pos] ||= []).push(devs[k]); });
    row.byPos = Object.entries(byPos).filter(([, a]) => a.length >= 3).map(([p, a]) => ({ pos: +p, n: a.length, level: +median(a.map(d => d.level)).toFixed(1), brightPct: +((Math.pow(2, median(a.map(d => d.bright))) - 1) * 100).toFixed(1) }));
    // fatigue: first quarter vs last quarter
    const q = Math.max(2, Math.floor(mem.length / 4));
    row.drift = { level: +(median(devs.slice(-q).map(d => d.level)) - median(devs.slice(0, q).map(d => d.level))).toFixed(1), brightPct: +((Math.pow(2, median(devs.slice(-q).map(d => d.bright)) - median(devs.slice(0, q).map(d => d.bright))) - 1) * 100).toFixed(1) };
    consistency.push(row);
    mem.forEach((h, k) => {
      const d = devs[k]; if (!d.out.length) return;
      const sev = Math.max(Math.abs(d.bright) / Math.log2(1 + TOL.centroid), Math.abs(d.level) / TOL.peakDb, d.out.includes('length') ? Math.abs(d.length) / Math.log2(1 + TOL.dur) : 0, c.hz && h.hz ? Math.abs(d.cents) / TOL.hz : 0);
      flags.push({ hit: h.i, cls: c.idx, t: h.t, bar: h.bar, pos: h.pos, sev: +sev.toFixed(2), out: d.out, brightPct: +((Math.pow(2, d.bright) - 1) * 100).toFixed(0), levelDb: +d.level.toFixed(1), lengthPct: +((Math.pow(2, d.length) - 1) * 100).toFixed(0), cents: Math.round(d.cents) });
    });
  });
  // timing flags
  timed.forEach(h => { const ms = h.dev * 1000; if (Math.abs(ms) > Math.max(25, timing.p90Ms)) flags.push({ hit: h.i, cls: h.cls, t: h.t, bar: h.bar, pos: h.pos, sev: +(Math.abs(ms) / 25).toFixed(2), out: ['timing'], ms: Math.round(ms) }); });
  flags.sort((a, b) => b.sev - a.sev);
  flags.forEach(f => { f.note = noteFor(f, classes[f.cls]); });

  // ---------- bars + patterns (in beatbox notation) ----------
  const nBars = Math.max(...hits.map(h => h.bar)) + 1, bars = [];
  for (let b = 0; b < nBars; b++) {
    const cells = Array(16).fill('.');
    hits.filter(h => h.bar === b && !h.offGrid).forEach(h => { const k = classes[h.cls]?.style?.kind, s = (classes[h.cls]?.symbol || '?') + (h.hasAir && (k === 'loose' || k === 'accent') ? '~' : ''); cells[h.pos] = cells[h.pos] === '.' ? s : cells[h.pos] + s; });
    const t0 = beats[b * 4 + bestOff + 0] ?? null;
    bars.push({ bar: b, t0, t1: beats[b * 4 + bestOff + 4] ?? null, cells, key: cells.join(' ') });
  }
  const counts = {}; bars.forEach(b => { if (b.cells.some(c => c !== '.')) counts[b.key] = (counts[b.key] || 0) + 1; });
  const patterns = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([key, n]) => ({ key, n, bars: bars.filter(b => b.key === key).map(b => b.bar) }));

  // ---------- scores (0-100, each with the number behind it) ----------
  const consW = consistency.reduce((s, r) => s + r.score * r.n, 0) / (consistency.reduce((s, r) => s + r.n, 0) || 1);
  const sepSil = (() => { const c2 = classes.filter(c => c.n >= 3); if (c2.length < 2) return 0.5; const ratios = []; c2.forEach(a => c2.forEach(b => { if (a === b) return; const d = Math.sqrt(a.vec.reduce((s, v, k) => s + (v - b.vec[k]) ** 2, 0)); ratios.push(d / (a.radius + b.radius)); })); return Math.min(...ratios); })();
  const mainDrop = (() => { const r = consistency.filter(r => ['kick', 'snare'].includes(classes[r.cls].family)); return r.length ? Math.min(...r.map(r => r.drift.level)) : 0; })();
  const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
  const scores = {
    timing: { score: clamp(100 - (timing.medAbsMs - 5) * 4), value: `${timing.medAbsMs} ms typical miss` },
    tempo: { score: clamp(100 - pulse.range * 9), value: `${pulse.startBpm} → ${pulse.endBpm} BPM` },
    consistency: { score: clamp(consW), value: `${clamp(consW)}% of hits match your normal` },
    separation: { score: clamp((sepSil - 0.6) * 70), value: `closest two sounds ${sepSil.toFixed(2)}× apart` },
    stamina: { score: clamp(100 + Math.min(0, mainDrop) * 15), value: `${mainDrop >= 0 ? '+' : ''}${mainDrop} dB kick/snare, end vs start` },
  };
  onProgress(1, 'Done');
  return { duration: x.length / sr, sr, gate, spec, hits, tails, classes, pulse, timing, consistency, flags, bars, patterns, scores, version: 2 };
}

// Re-run the parts that depend on names after the user renames or merges groups (fast: no spectrogram).
export function summarize(a) {
  const famCount = {}; a.classes.forEach(c => { famCount[c.family] = (famCount[c.family] || 0) + c.n; });
  return { bpm: a.pulse?.bpm, hits: a.hits.length, sounds: a.classes.length, flags: a.flags?.length || 0, scores: Object.fromEntries(Object.entries(a.scores || {}).map(([k, v]) => [k, v.score])), famCount };
}

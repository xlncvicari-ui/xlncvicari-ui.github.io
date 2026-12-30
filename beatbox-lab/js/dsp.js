// Beatbox Lab: signal processing. Pure JS, runs in the browser and in Node (tests).
//   spectrogram(x, sr)        96 log-spaced bands, 30 Hz - 16 kHz, ~5 ms hop; also level and onset strength
//   detectHits(x, sr, spec)   where each sound starts (sample-accurate), where it ends
//   hitFeatures(...)          brightness, level, length, attack, pitch, band balance, a 32-band fingerprint
//   yin(...)                  pitch (40 Hz - 2 kHz)
//   kmeans / chooseK          group hits into sounds
//   trackBeats(...)           the user's own pulse (tempo can drift), smoothed so single-hit wobble is measured, not absorbed

export const N_BANDS = 96, F_MIN = 30;

export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

const hannCache = {};
export function hann(n) { return hannCache[n] ||= Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1))); }

export function bandLayout(sr, n = 1024, count = N_BANDS, fmin = F_MIN, fmax = Math.min(16000, sr * 0.47)) {
  const edges = Array.from({ length: count + 1 }, (_, i) => fmin * Math.pow(fmax / fmin, i / count));
  const binHz = sr / n;
  return Array.from({ length: count }, (_, b) => {
    const lo = Math.max(1, Math.floor(edges[b] / binHz)), hi = Math.max(lo, Math.ceil(edges[b + 1] / binHz) - 1);
    return { lo, hi: Math.min(hi, n / 2 - 1), f: Math.sqrt(edges[b] * edges[b + 1]), flo: edges[b], fhi: edges[b + 1] };
  });
}

export function spectrogram(x, sr, { n = 1024, hop = Math.round(sr / 187.5), onProgress } = {}) {
  const layout = bandLayout(sr, n), nb = layout.length;
  const frames = Math.max(1, Math.floor((x.length - n) / hop) + 1);
  const data = new Float32Array(frames * nb), rmsDb = new Float32Array(frames), flux = new Float32Array(frames);
  const re = new Float64Array(n), im = new Float64Array(n), w = hann(n), pw = new Float64Array(n / 2);
  const norm = 4 / (n * n * 0.25);
  let prev = new Float32Array(nb).fill(-100);
  for (let f = 0; f < frames; f++) {
    const off = f * hop; let ss = 0;
    for (let i = 0; i < n; i++) { const v = x[off + i] || 0; re[i] = v * w[i]; im[i] = 0; }
    // level over the hop centred in the window (sharper in time than the full window)
    const c0 = off + ((n - hop) >> 1);
    for (let i = 0; i < hop; i++) { const v = x[c0 + i] || 0; ss += v * v; }
    rmsDb[f] = 10 * Math.log10(ss / hop + 1e-12);
    fft(re, im);
    for (let k = 0; k < n / 2; k++) pw[k] = (re[k] * re[k] + im[k] * im[k]) * norm;
    let fl = 0; const row = f * nb;
    for (let b = 0; b < nb; b++) {
      const L = layout[b]; let e = 0; for (let k = L.lo; k <= L.hi; k++) e += pw[k];
      const db = 10 * Math.log10(e + 1e-12); data[row + b] = db;
      const d = Math.max(db, -90) - Math.max(prev[b], -90); if (d > 0) fl += d;
    }
    flux[f] = fl / nb; prev = data.subarray(row, row + nb);
    if (onProgress && f % 4000 === 0) onProgress(f / frames);
  }
  // Onset strength, take two: each band's own noise floor (its 20th percentile over the take) plus 6 dB is the zero line,
  // so room hiss flickering in empty bands no longer counts. A quiet hat on a noisy mic now stands out.
  if (frames > 20) {
    const step = Math.max(1, Math.floor(frames / 3000)), floor = new Float32Array(nb);
    for (let b = 0; b < nb; b++) { const v = []; for (let f = 0; f < frames; f += step) v.push(data[f * nb + b]); floor[b] = pct(v, 0.2) + 6; }
    for (let f = 1; f < frames; f++) { let fl = 0; const r = f * nb, p = r - nb; for (let b = 0; b < nb; b++) { const d = Math.max(data[r + b], floor[b]) - Math.max(data[p + b], floor[b]); if (d > 0) fl += d; } flux[f] = fl / nb; }
    flux[0] = 0;
  }
  return { sr, n, hop, nb, frames, data, rmsDb, flux, layout, fps: sr / hop, centers: layout.map(l => l.f) };
}

export const median = (a) => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const mad = (a, m = median(a)) => median(a.map(v => Math.abs(v - m))) * 1.4826;
export const mean = (a) => a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN;
export const pct = (a, p) => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]; };

// ---------- hits ----------
export function detectHits(x, sr, spec, { minGapMs = 32, sensitivity = 1 } = {}) {
  const { flux, rmsDb, frames, fps, hop, n } = spec;
  const floor = pct(Array.from(rmsDb), 0.1), loud = pct(Array.from(rmsDb), 0.98);
  const gate = Math.max(floor + 9, loud - 45, -72);
  const sm = new Float32Array(frames);
  for (let f = 0; f < frames; f++) sm[f] = (flux[f - 1] || 0) * 0.25 + flux[f] * 0.5 + (flux[f + 1] || 0) * 0.25;
  // energy in three ranges per frame (low < 300 Hz, mid 300 Hz-2.5 kHz, high above), on the same dB scale as rmsDb
  const { data, nb, layout } = spec, G = [new Float32Array(frames), new Float32Array(frames), new Float32Array(frames)];
  const grp = layout.map(l => l.f < 300 ? 0 : l.f < 2500 ? 1 : 2);
  for (let f = 0; f < frames; f++) { const e = [0, 0, 0]; let all = 0; for (let b = 0; b < nb; b++) { const v = Math.pow(10, data[f * nb + b] / 10); e[grp[b]] += v; all += v; } for (let g = 0; g < 3; g++) G[g][f] = rmsDb[f] + 10 * Math.log10((e[g] + 1e-14) / (all + 1e-14)); }
  const W = Math.round(fps * 0.12), out = [];
  const globalMad = mad(Array.from(sm).filter((v, i) => rmsDb[i] > gate)) || 0.5;
  let last = -1e9;
  for (let f = 2; f < frames - 2; f++) {
    if (!(sm[f] >= sm[f - 1] && sm[f] > sm[f + 1] && sm[f] >= sm[f - 2] && sm[f] >= sm[f + 2])) continue;
    let lvl = -200; for (let k = 0; k < 6 && f + k < frames; k++) lvl = Math.max(lvl, rmsDb[f + k]);
    if (lvl < gate) continue;
    const loc = []; for (let k = Math.max(0, f - W); k < Math.min(frames, f + W); k++) loc.push(sm[k]);
    const thr = median(loc) + Math.max(1.2, 1.6 * globalMad) / sensitivity;
    if (sm[f] < thr) continue;
    // a new onset must also rise in level unless it's a big spectral change. The rise is checked per range (low / mid /
    // high), because a hi-hat right after a kick adds lots of top end while the kick's tail keeps the overall level flat.
    let before = -200; for (let k = 1; k <= 3; k++) before = Math.max(before, rmsDb[f - k] ?? -200);
    let rise = lvl - before;
    for (let g = 0; g < 3; g++) { let a = -200, b = -200; for (let k = 1; k <= 3; k++) b = Math.max(b, G[g][f - k] ?? -200); for (let k = 0; k < 6 && f + k < frames; k++) a = Math.max(a, G[g][f + k]); if (a > gate + 6) rise = Math.max(rise, a - b); }
    if (rise < 2.5 && sm[f] < thr * 1.8) continue;
    // a sound cutting off into silence (a noise gate, an edit) splatters across the spectrum but is not a hit
    { let after = 0; for (let k = 2; k <= 5 && f + k < frames; k++) after = Math.min(after, rmsDb[f + k] - before); if (after < -20) continue; }
    const t = (f * hop + n / 2) / sr;
    if ((t - last) * 1000 < minGapMs) { if (out.length && sm[f] > out[out.length - 1].strength) { out[out.length - 1] = { frame: f, t, strength: sm[f], lvl }; last = t; } continue; }
    out.push({ frame: f, t, strength: sm[f], lvl }); last = t;
  }
  // sample-accurate start: where a 0.5 ms envelope crosses halfway from the quiet before to the first peak
  const e = Math.round(sr / 2000);
  for (const h of out) {
    const c = Math.round(h.t * sr), a = Math.max(0, c - Math.round(sr * 0.025)), b = Math.min(x.length, c + Math.round(sr * 0.03));
    const envs = []; for (let i = a; i < b; i += e) { let m = 0; for (let k = 0; k < e; k++) m = Math.max(m, Math.abs(x[i + k] || 0)); envs.push(m); }
    let pk = 0, pki = 0; envs.forEach((v, i) => { if (v > pk) { pk = v; pki = i; } });
    let lo = Infinity; for (let i = 0; i <= pki; i++) lo = Math.min(lo, envs[i]);
    const half = lo + (pk - lo) * 0.35; let s = pki; while (s > 0 && envs[s - 1] > half) s--;
    h.start = (a + s * e) / sr; h.peakT = (a + pki * e) / sr; h.peakAmp = pk;
  }
  for (let i = 0; i < out.length; i++) out[i].next = i + 1 < out.length ? out[i + 1].start : x.length / sr;
  return { hits: out, gate, floor };
}

// ---------- pitch ----------
export function yin(buf, sr, fmin = 40, fmax = 1000, thresh = 0.15) {
  const tmax = Math.min(Math.floor(sr / fmin), Math.floor(buf.length / 2)), tmin = Math.max(2, Math.floor(sr / fmax));
  const W = buf.length - tmax; if (W < 32) return { hz: 0, conf: 0 };
  const d = new Float32Array(tmax + 1);
  for (let tau = 1; tau <= tmax; tau++) { let s = 0; for (let i = 0; i < W; i++) { const v = buf[i] - buf[i + tau]; s += v * v; } d[tau] = s; }
  let run = 0; const cm = new Float32Array(tmax + 1); cm[0] = 1;
  for (let tau = 1; tau <= tmax; tau++) { run += d[tau]; cm[tau] = run ? d[tau] * tau / run : 1; }
  let tau = -1;
  for (let t = tmin; t <= tmax; t++) if (cm[t] < thresh) { while (t + 1 <= tmax && cm[t + 1] < cm[t]) t++; tau = t; break; }
  if (tau < 0) { let best = tmin; for (let t = tmin; t <= tmax; t++) if (cm[t] < cm[best]) best = t; if (cm[best] > 0.35) return { hz: 0, conf: 0 }; tau = best; }
  const a = cm[tau - 1] ?? cm[tau], b = cm[tau], c = cm[tau + 1] ?? cm[tau];
  const shift = (a + c - 2 * b) ? 0.5 * (a - c) / (a + c - 2 * b) : 0;
  return { hz: sr / (tau + shift), conf: Math.max(0, 1 - b) };
}

// decimate by an integer factor with a short box filter (enough for pitch under 1 kHz)
export function decimate(x, k) { const out = new Float32Array(Math.floor(x.length / k)); for (let i = 0; i < out.length; i++) { let s = 0; for (let j = 0; j < k; j++) s += x[i * k + j]; out[i] = s / k; } return out; }

export const NOTE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export function noteOf(hz) { if (!hz) return null; const m = 69 + 12 * Math.log2(hz / 440), r = Math.round(m); return { name: NOTE[(r % 12 + 12) % 12] + (Math.floor(r / 12) - 1), cents: Math.round((m - r) * 100), midi: m }; }

// pitch contour over a span: [{t, hz, conf}]
export function pitchTrack(x, sr, t0, t1, { stepMs = 10, fmin = 40, fmax = 1000 } = {}) {
  const k = sr >= 44100 ? 4 : sr >= 22050 ? 2 : 1, sr2 = sr / k, win = Math.round(sr2 * 0.05), out = [];
  for (let t = t0; t < t1 - 0.05; t += stepMs / 1000) {
    const a = Math.round(t * sr), seg = decimate(x.subarray(a, a + win * k), k);
    const p = yin(seg, sr2, fmin, Math.min(fmax, sr2 / 3));
    out.push({ t, hz: p.conf > 0.75 ? p.hz : 0, conf: p.conf });
  }
  return out;
}

// ---------- per-hit features ----------
export const FP_BANDS = 32;
export function hitFeatures(x, sr, spec, h) {
  const { fps, nb, data, rmsDb, layout } = spec;
  const f0 = Math.max(0, Math.round((h.start * sr - spec.n / 2) / spec.hop));
  const fMax = Math.min(spec.frames - 1, Math.round((h.next * sr - spec.n / 2) / spec.hop) - 1, f0 + Math.round(fps * 0.7));
  let pk = -200, pkf = f0; for (let f = f0; f <= Math.max(f0, Math.min(fMax, f0 + Math.round(fps * 0.08))); f++) if (rmsDb[f] > pk) { pk = rmsDb[f]; pkf = f; }
  let end = pkf; while (end < fMax && rmsDb[end + 1] > pk - 24) end++;
  const dur = Math.max(0.01, Math.min(h.next - h.start, (end - f0 + 1) / fps));
  // fingerprint: band energies over the first 70 ms, energy-weighted
  let pkNew = NaN, pkNewF = -1;
  // Only the NEW energy counts: a hi-hat over a ringing bass must read as a hi-hat, so the spectrum just before the
  // hit is taken away from the hit's own frames.
  const fpEnd = Math.min(end, f0 + Math.round(fps * 0.07)), acc = new Float64Array(nb), before = new Float64Array(nb); let wsum = 0;
  // the earlier sound's tail keeps decaying: estimate its per-band decay from two clean frames and extrapolate it
  const fa = Math.max(0, f0 - 6), fb = Math.max(0, f0 - 3), decay = new Float64Array(nb).fill(1);
  if (f0 >= 6) for (let b = 0; b < nb; b++) { const ea = Math.pow(10, data[fa * nb + b] / 10), eb = Math.pow(10, data[fb * nb + b] / 10); before[b] = eb; decay[b] = Math.min(1, eb / (ea || 1e-14)) ** (1 / (fb - fa)); }
  const tailAt = (b) => beforeMax[b];
  const beforeMax = new Float64Array(nb); for (let f = Math.max(0, f0 - 5); f < Math.max(0, f0 - 2); f++) for (let b = 0; b < nb; b++) beforeMax[b] = Math.max(beforeMax[b], Math.pow(10, data[f * nb + b] / 10));
  for (let f = f0; f <= Math.max(f0, fpEnd); f++) { const w = Math.pow(10, rmsDb[f] / 10); wsum += w; for (let b = 0; b < nb; b++) { const e = Math.pow(10, data[f * nb + b] / 10); acc[b] += Math.max(e * 1e-5, e - tailAt(b, f)) * w; } }
  // level of the new sound alone at its peak (a hat on top of a kick tail shouldn't get the tail's level)
  { let bestNew = -1, bestAll = 1; for (let f = f0; f <= Math.min(spec.frames - 1, f0 + Math.round(fps * 0.06)); f++) { let all = 0, nw = 0; for (let b = 0; b < nb; b++) { const e = Math.pow(10, data[f * nb + b] / 10); all += e; nw += Math.max(0, e - tailAt(b, f)); } if (nw > bestNew) { bestNew = nw; bestAll = all; pkNewF = f; pkNew = 10 * Math.log10(Math.max(nw, all * 1e-4)) - 12; } } }
  if (isFinite(pkNew)) pk = pkNew;
  const lin = Array.from(acc, v => v / (wsum || 1));
  let tot = 0, cen = 0; lin.forEach((v, b) => { tot += v; cen += v * Math.log2(layout[b].f); });
  const centroid = Math.pow(2, cen / (tot || 1));
  const band = (lo, hi) => lin.reduce((s, v, b) => s + (layout[b].f >= lo && layout[b].f < hi ? v : 0), 0) / (tot || 1);
  const g = nb / FP_BANDS, fp = [];
  for (let i = 0; i < FP_BANDS; i++) { let s = 0; for (let b = Math.floor(i * g); b < Math.floor((i + 1) * g); b++) s += lin[b]; fp.push(10 * Math.log10(s + 1e-14)); }
  const fpMax = Math.max(...fp); const shape = fp.map(v => Math.max(-40, v - fpMax));
  const geo = Math.exp(mean(lin.map(v => Math.log(v + 1e-14)))), flat = geo / (tot / nb || 1);
  // pitch: middle of the body for long sounds, just after the attack for short ones
  let hz = 0, conf = 0, contour = null;
  if (dur > 0.03) {
    const k = sr >= 44100 ? 4 : sr >= 22050 ? 2 : 1, sr2 = sr / k, win = Math.round(sr2 * 0.045);
    const tA = h.start + Math.min(0.015, dur * 0.25) + (dur > 0.15 ? dur * 0.25 : 0), a = Math.round(tA * sr);
    const p = yin(decimate(x.subarray(a, a + win * k), k), sr2, 40, Math.min(1000, sr2 / 3)); hz = p.hz; conf = p.conf;
    if (dur > 0.18) contour = pitchTrack(x, sr, h.start + 0.01, h.start + dur, { stepMs: 15 }).map(p => +p.hz.toFixed(1));
  }
  // the air tail: breath or hiss after the attack (a style choice for some, sloppiness for others; the app only measures it)
  //   len = how long the tail stays within 24 dB of the peak, flat = how noise-like it is (0 tone .. 1 noise),
  //   high = share of tail energy above 2.5 kHz, rel = tail level vs the peak (dB)
  const tail = (() => {
    const tA = f0 + Math.round(fps * 0.035), tB = Math.min(fMax, end);
    if (tB - tA < Math.round(fps * 0.02)) return { len: 0, flat: 0, high: 0, rel: -60 };
    const acc2 = new Float64Array(nb); let lv = 0;
    for (let f = tA; f <= tB; f++) { lv += rmsDb[f]; for (let b = 0; b < nb; b++) acc2[b] += Math.pow(10, data[f * nb + b] / 10); }
    const n2 = tB - tA + 1, tot2 = acc2.reduce((a, b) => a + b, 0) || 1e-14, geo2 = Math.exp(mean(Array.from(acc2, v => Math.log(v / n2 + 1e-14))));
    const hi2 = acc2.reduce((a, v, b) => a + (layout[b].f >= 2500 ? v : 0), 0) / tot2;
    return { len: +((tB - tA) / fps).toFixed(3), flat: +Math.min(1, geo2 / (tot2 / n2 / nb)).toFixed(3), high: +hi2.toFixed(3), rel: +(lv / n2 - rmsDb[pkf]).toFixed(1) };
  })();
  // loudness envelope (8 points over the sound) for overlays and "tail" checks
  const envPts = []; for (let i = 0; i < 8; i++) { const f = Math.min(spec.frames - 1, f0 + Math.round(i / 7 * Math.max(1, end - f0))); envPts.push(+(rmsDb[f] - pk).toFixed(1)); }
  return {
    t: +h.start.toFixed(4), dur: +dur.toFixed(4), cut: dur >= h.next - h.start - 0.012, peakDb: +pk.toFixed(1), attackMs: +(((pkNewF >= 0 ? pkNewF : pkf) - f0) / fps * 1000).toFixed(1), tail,
    centroid: Math.round(centroid), low: +band(0, 180).toFixed(3), mid: +band(180, 1500).toFixed(3), high: +band(1500, 6000).toFixed(3), air: +band(6000, 20000).toFixed(3),
    flat: +flat.toFixed(3), hz: conf > 0.78 ? +hz.toFixed(1) : 0, pitchConf: +conf.toFixed(2), contour, fp: shape.map(v => +v.toFixed(1)), env: envPts,
  };
}

// ---------- grouping ----------
export function featVec(h) {
  const fp = h.fp, m = mean(fp);
  return [...fp.map(v => (v - m) / 12), Math.log2(h.centroid / 1000) * 1.2, Math.log2(h.dur / 0.08) * (h.cut ? 0.3 : 0.7), (h.hz ? 1 : 0) * 0.6, h.flat * 2];
}
const dist2 = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return s; };

export function kmeans(V, k, seed = 3, iters = 40) {
  let s = seed; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const C = [V[Math.floor(rnd() * V.length)].slice()];
  while (C.length < k) { const d = V.map(v => Math.min(...C.map(c => dist2(v, c)))); let r = rnd() * d.reduce((a, b) => a + b, 0), i = 0; for (; i < d.length - 1 && (r -= d[i]) > 0; i++); C.push(V[i].slice()); }
  let lab = new Array(V.length).fill(0);
  for (let it = 0; it < iters; it++) {
    let moved = false;
    lab = V.map((v, i) => { let best = 0, bd = Infinity; C.forEach((c, j) => { const d = dist2(v, c); if (d < bd) { bd = d; best = j; } }); if (best !== lab[i]) moved = true; return best; });
    for (let j = 0; j < k; j++) { const mem = V.filter((_, i) => lab[i] === j); if (!mem.length) continue; C[j] = mem[0].map((_, d) => mean(mem.map(m => m[d]))); }
    if (!moved && it > 0) break;
  }
  return { labels: lab, centers: C };
}

export function silhouette(V, labels) {
  const ks = [...new Set(labels)]; if (ks.length < 2) return 0;
  const step = Math.max(1, Math.floor(V.length / 300)); let tot = 0, n = 0;
  for (let i = 0; i < V.length; i += step) {
    const by = {}; for (let j = 0; j < V.length; j += step) { if (j === i) continue; (by[labels[j]] ||= []).push(Math.sqrt(dist2(V[i], V[j]))); }
    const a = mean(by[labels[i]] || [0]); let b = Infinity; for (const k of ks) if (k !== labels[i] && by[k]) b = Math.min(b, mean(by[k]));
    if (!isFinite(b)) continue; tot += (b - a) / Math.max(a, b, 1e-9); n++;
  }
  return n ? tot / n : 0;
}

export function chooseK(V, kmax = 8) {
  if (V.length < 6) return { k: 1, labels: V.map(() => 0), centers: [V[0] || []], sil: 0 };
  let best = null;
  for (let k = 2; k <= Math.min(kmax, Math.floor(V.length / 3)); k++) {
    let run = null; for (const seed of [3, 11, 29]) { const r = kmeans(V, k, seed); r.sil = silhouette(V, r.labels); if (!run || r.sil > run.sil) run = r; }
    // tiny groups (1-2 hits) are usually stray noises, not a sound in the kit
    const sizes = Array.from({ length: k }, (_, j) => run.labels.filter(l => l === j).length);
    const score = run.sil - 0.02 * k - 0.08 * sizes.filter(s => s < 3).length;
    if (!best || score > best.score) best = { ...run, k, score };
  }
  return best;
}

// ---------- pulse ----------
export function onsetEnvelope(spec) { const e = Float32Array.from(spec.flux); const m = mean(Array.from(e)); for (let i = 0; i < e.length; i++) e[i] = Math.max(0, e[i] - m); return e; }

export function estimateTempo(env, fps, { lo = 60, hi = 200, center = 95 } = {}) {
  const res = []; const n = env.length;
  for (let bpm = lo; bpm <= hi; bpm += 0.5) {
    const lag = fps * 60 / bpm, L = Math.floor(lag), fr = lag - L; let s = 0;
    for (let i = 0; i + L + 1 < n; i++) s += env[i] * (env[i + L] * (1 - fr) + env[i + L + 1] * fr);
    const w = Math.exp(-0.5 * Math.pow(Math.log2(bpm / center) / 0.9, 2));
    res.push({ bpm, s: s * w });
  }
  res.sort((a, b) => b.s - a.s);
  return res[0]?.bpm || center;
}

// Tempo from the hits themselves: the slowest 16th-note grid that every hit lands on. Syncopated beatbox patterns fool
// tempo-from-loudness (an 88 BPM pattern with 3-step groups reads as ~120); a grid that fits every hit does not.
//   times: hit starts (s), weights: hit strengths. Returns { bpm, phase (s, a 16th-grid point), fit (0-1) }
export function gridTempo(times, weights, { lo = 62, hi = 180, center = 95 } = {}) {
  if (times.length < 8) return null;
  const w = weights.map(v => Math.sqrt(Math.max(1e-3, v))), W = w.reduce((a, b) => a + b, 0);
  const vs = (bpm) => { const d = 60 / bpm / 4; let c = 0, s = 0; for (let i = 0; i < times.length; i++) { const th = 2 * Math.PI * times[i] / d; c += w[i] * Math.cos(th); s += w[i] * Math.sin(th); } return { fit: Math.hypot(c, s) / W, ang: Math.atan2(s, c), d }; };
  let best = null;
  for (let bpm = lo; bpm <= hi; bpm += 0.1) { const r = vs(bpm), prior = Math.exp(-0.5 * (Math.log2(bpm / center) / 1.2) ** 2), sc = r.fit * (0.85 + 0.15 * prior); if (!best || sc > best.sc) best = { bpm, sc, ...r }; }
  // a finer grid fits whatever a coarser one fits: if half the tempo (or 2/3, 3/4) explains the hits almost as well, it's the real one
  for (const k of [0.5, 2 / 3, 0.75]) { const b2 = best.bpm * k; if (b2 < lo) continue; let loc = null; for (let b = b2 * 0.985; b <= b2 * 1.015; b += 0.05) { const r = vs(b); if (!loc || r.fit > loc.fit) loc = { bpm: b, ...r }; } if (loc.fit >= best.fit * 0.93) best = { ...loc, sc: loc.fit }; }
  // fine-tune
  let fine = best; for (let b = best.bpm - 0.3; b <= best.bpm + 0.3; b += 0.01) { const r = vs(b); if (r.fit > fine.fit) fine = { bpm: b, ...r }; }
  const phase = ((fine.ang / (2 * Math.PI)) * fine.d + fine.d) % fine.d;
  return { bpm: fine.bpm, phase, fit: fine.fit };
}

// Ellis-style dynamic-programming beat tracker, then a local straight-line fit so the grid follows slow drift only.
export function trackBeats(env, fps, bpm, { tight = 100, offset = 0 } = {}) {
  const P = fps * 60 / bpm, n = env.length, score = new Float32Array(n), back = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    let best = -Infinity, bi = -1;
    for (let j = i - Math.round(2 * P); j <= i - Math.round(P / 2); j++) {
      if (j < 0) continue; const r = Math.log((i - j) / P), v = score[j] - tight * r * r;
      if (v > best) { best = v; bi = j; }
    }
    score[i] = env[i] + (bi >= 0 ? Math.max(0, best) : 0); back[i] = bi >= 0 && best > 0 ? bi : -1;
  }
  let i = 0; for (let k = Math.max(0, n - Math.round(P)); k < n; k++) if (score[k] > score[i]) i = k;
  const beats = []; while (i >= 0) { beats.push(i / fps + offset); i = back[i]; } beats.reverse();
  // extend to the edges at the local period
  if (beats.length > 2) { const p0 = beats[1] - beats[0]; while (beats[0] - p0 > 0) beats.unshift(beats[0] - p0); const p1 = beats.at(-1) - beats.at(-2); while (beats.at(-1) + p1 < n / fps) beats.push(beats.at(-1) + p1); }
  return smoothBeats(beats, 4);
}

export function smoothBeats(b, half = 4) {
  if (b.length < 5) return b.slice();
  return b.map((_, i) => {
    const a = Math.max(0, i - half), z = Math.min(b.length - 1, i + half); const xs = [], ys = [];
    for (let k = a; k <= z; k++) { xs.push(k); ys.push(b[k]); }
    const mx = mean(xs), my = mean(ys); let num = 0, den = 0; xs.forEach((x, k) => { num += (x - mx) * (ys[k] - my); den += (x - mx) ** 2; });
    return my + (den ? num / den : 0) * (i - mx);
  });
}

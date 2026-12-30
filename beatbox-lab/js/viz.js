// Beatbox Lab: drawing. Log-frequency spectrograms (live and full take), pitch on top, hit markers, overlays.
import { yin, decimate, noteOf } from './dsp.js';

export const CLASS_COLORS = ['#E69F00', '#56B4E9', '#3ddc97', '#F0E442', '#5b8cff', '#ff6b3d', '#CC79A7', '#b8c0cc', '#9be15d', '#ff9ecd'];
const STOPS = [[0, 0, 0, 0], [0.18, 30, 12, 60], [0.42, 120, 28, 109], [0.62, 214, 64, 76], [0.82, 251, 158, 58], [1, 252, 253, 191]];
const LUT = (() => { const l = new Uint8ClampedArray(256 * 3); for (let i = 0; i < 256; i++) { const v = i / 255; let k = 0; while (k < STOPS.length - 2 && v > STOPS[k + 1][0]) k++; const [a, ...ca] = STOPS[k], [b, ...cb] = STOPS[k + 1], f = (v - a) / (b - a); for (let c = 0; c < 3; c++) l[i * 3 + c] = ca[c] + (cb[c] - ca[c]) * f; } return l; })();

export const FMIN = 30, FMAX = 16000;
// fixed frequency labels over a scrolling canvas (HTML, so they don't scroll away)
export function freqOverlay(el) { el.innerHTML = [[50, '50'], [100, '100'], [250, '250'], [500, '500'], [1000, '1k'], [2500, '2.5k'], [5000, '5k'], [10000, '10k']].map(([f, s]) => `<span style="top:${(fToY(f, 1) * 100).toFixed(2)}%">${s}</span>`).join(''); }
export const fToY = (f, h) => h * (1 - Math.log(f / FMIN) / Math.log(FMAX / FMIN));
export const yToF = (y, h) => FMIN * Math.pow(FMAX / FMIN, 1 - y / h);

function fit(canvas) {
  const r = canvas.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(10, Math.round(r.width * d)), h = Math.max(10, Math.round(r.height * d));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  return { w, h, d };
}
function freqLabels(g, w, h, d, side = 'left') {
  g.font = `${10 * d}px ui-monospace, monospace`; g.fillStyle = 'rgba(255,255,255,.45)'; g.textAlign = side === 'left' ? 'left' : 'right';
  for (const [f, s] of [[50, '50'], [100, '100'], [250, '250'], [500, '500'], [1000, '1k'], [2500, '2.5k'], [5000, '5k'], [10000, '10k']]) {
    const y = fToY(f, h); g.fillRect(side === 'left' ? 0 : w - 4 * d, y, 4 * d, 1); g.fillText(s, side === 'left' ? 6 * d : w - 6 * d, y + 3.5 * d);
  }
}

// ---------- live ----------
export class LiveView {
  constructor(canvas, analyser, { onPitch } = {}) {
    this.c = canvas; this.an = analyser; this.onPitch = onPitch; this.on = false;
    this.freq = new Float32Array(analyser.frequencyBinCount); this.time = new Float32Array(analyser.fftSize);
    this.sr = analyser.context.sampleRate; this.px = 2; this.pitchHist = [];
  }
  start() { this.on = true; const tick = () => { if (!this.on) return; this.draw(); this.raf = requestAnimationFrame(tick); }; tick(); }
  stop() { this.on = false; cancelAnimationFrame(this.raf); }
  draw() {
    const { w, h, d } = fit(this.c), g = this.c.getContext('2d');
    const now = performance.now(), dt = this.lastT ? now - this.lastT : 16; this.lastT = now;
    const col = Math.max(1, Math.min(60 * d, Math.round(dt / 1000 * 110 * d)));   // time-based: same speed on slow phones
    g.drawImage(this.c, col, 0, w - col, h, 0, 0, w - col, h);   // scroll left
    this.an.getFloatFrequencyData(this.freq); this.an.getFloatTimeDomainData(this.time);
    const img = g.createImageData(col, h), N = this.freq.length, binHz = this.sr / (N * 2);
    let level = 0; for (let i = 0; i < this.time.length; i++) level = Math.max(level, Math.abs(this.time[i]));
    for (let y = 0; y < h; y++) {
      const f = yToF(y, h), k = Math.min(N - 1, Math.max(1, Math.round(f / binHz))), k2 = Math.min(N - 1, Math.round(yToF(y + 1, h) / binHz));
      let db = -200; for (let j = Math.min(k, k2); j <= Math.max(k, k2); j++) db = Math.max(db, this.freq[j]);
      const v = Math.max(0, Math.min(255, Math.round((db + 100) / 75 * 255)));
      for (let x = 0; x < col; x++) { const o = (y * col + x) * 4; img.data[o] = LUT[v * 3]; img.data[o + 1] = LUT[v * 3 + 1]; img.data[o + 2] = LUT[v * 3 + 2]; img.data[o + 3] = 255; }
    }
    g.putImageData(img, w - col, 0);
    // pitch (YIN on a decimated copy of the last ~85 ms)
    const k = this.sr >= 44100 ? 4 : 2, x = decimate(this.time, k), p = level > 0.01 ? yin(x, this.sr / k, 40, 1000) : { hz: 0, conf: 0 };
    const hz = p.conf > 0.82 ? p.hz : 0;
    if (hz) { g.fillStyle = '#7CF9FF'; g.fillRect(w - col, fToY(hz, h) - d, col, 2.5 * d); }
    g.fillStyle = 'rgba(0,0,0,.0)';
    this.onPitch?.({ hz, note: noteOf(hz), level });
  }
  clear() { const { w, h } = fit(this.c), g = this.c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); }
}

// ---------- full take ----------
// view = { t0, t1 }; a = analysis (needs a.spec with data); opts = { playhead, selected, showGrid, pitch }
export function drawTake(canvas, a, view, opts = {}) {
  const { w, h, d } = fit(canvas), g = canvas.getContext('2d'), S = a.spec;
  const specH = Math.round(h * 0.82), laneY = specH + 4 * d, laneH = h - laneY;
  g.fillStyle = '#050506'; g.fillRect(0, 0, w, h);
  const span = view.t1 - view.t0, img = g.createImageData(w, specH);
  const maxDb = opts.maxDb ?? (a._maxDb ||= (() => { let m = -200; for (let i = 0; i < S.data.length; i += 7) m = Math.max(m, S.data[i]); return m; })());
  const rowBand = new Int16Array(specH); for (let y = 0; y < specH; y++) { const f = yToF(y, specH); let b = 0; while (b < S.nb - 1 && S.centers[b + 1] <= f) b++; rowBand[y] = b; }
  for (let x = 0; x < w; x++) {
    const t = view.t0 + (x / w) * span, f = Math.round((t * S.sr - S.n / 2) / S.hop);
    if (f < 0 || f >= S.frames) continue;
    const fEnd = Math.min(S.frames - 1, Math.round(((view.t0 + ((x + 1) / w) * span) * S.sr - S.n / 2) / S.hop));
    for (let y = 0; y < specH; y++) {
      let db = -200; for (let ff = f; ff <= Math.max(f, fEnd); ff++) db = Math.max(db, S.data[ff * S.nb + rowBand[y]]);
      const v = Math.round(255 * Math.pow(Math.max(0, Math.min(1, (db - maxDb + 62) / 62)), 1.6)), o = (y * w + x) * 4;
      img.data[o] = LUT[v * 3]; img.data[o + 1] = LUT[v * 3 + 1]; img.data[o + 2] = LUT[v * 3 + 2]; img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const X = (t) => (t - view.t0) / span * w;
  // beat grid (bar lines brighter)
  if (opts.showGrid !== false && a.pulse) {
    a.pulse.beats.forEach((b, i) => { if (b < view.t0 || b > view.t1) return; const bar = ((i - a.pulse.barOffset) % 4 + 4) % 4 === 0; g.fillStyle = bar ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.1)'; g.fillRect(X(b), 0, bar ? d : 0.6 * d, specH); });
  }
  // pitch of pitched hits
  g.fillStyle = '#7CF9FF';
  for (const hh of a.hits) { if (hh.t + hh.dur < view.t0 || hh.t > view.t1) continue; if (hh.contour) hh.contour.forEach((hz, k) => { if (hz) g.fillRect(X(hh.t + 0.01 + k * 0.015), fToY(hz, specH) - d, Math.max(d, 0.015 / span * w), 2 * d); }); else if (hh.hz) g.fillRect(X(hh.t), fToY(hh.hz, specH) - d, Math.max(2 * d, hh.dur / span * w), 2 * d); }
  // lane of hits: a colored tick + letter per hit, flagged ones ringed
  g.fillStyle = '#0c0d10'; g.fillRect(0, laneY - 2 * d, w, laneH + 2 * d);
  const flagged = new Set((a.flags || []).slice(0, 60).map(f => f.hit));
  g.font = `${9 * d}px ui-monospace, monospace`; g.textAlign = 'center';
  for (const hh of a.hits) {
    if (hh.t < view.t0 || hh.t > view.t1) continue; const x = X(hh.t), c = CLASS_COLORS[hh.cls % CLASS_COLORS.length];
    g.fillStyle = c; g.fillRect(x - 0.75 * d, laneY, 1.5 * d, laneH * 0.45);
    if (span < 12) { g.fillText(a.classes[hh.cls]?.symbol || '?', x, laneY + laneH * 0.9); }
    if (flagged.has(hh.i)) { g.strokeStyle = '#ff4d6d'; g.lineWidth = 1.5 * d; g.beginPath(); g.arc(x, laneY + laneH * 0.22, 4.5 * d, 0, 7); g.stroke(); }
    if (opts.selected === hh.i) { g.strokeStyle = '#fff'; g.lineWidth = d; g.strokeRect(x - 1, 0, Math.max(2, hh.dur / span * w), specH); }
  }
  if (opts.range) { g.fillStyle = 'rgba(198,255,61,.12)'; g.fillRect(X(opts.range[0]), 0, X(opts.range[1]) - X(opts.range[0]), specH); }
  if (opts.playhead != null && opts.playhead >= view.t0 && opts.playhead <= view.t1) { g.fillStyle = '#c6ff3d'; g.fillRect(X(opts.playhead), 0, 1.5 * d, h); }
  freqLabels(g, w, specH, d);
  // time labels
  g.fillStyle = 'rgba(255,255,255,.5)'; g.textAlign = 'left'; g.font = `${10 * d}px ui-monospace, monospace`;
  const step = span > 120 ? 30 : span > 40 ? 10 : span > 12 ? 2 : span > 4 ? 1 : 0.25;
  for (let t = Math.ceil(view.t0 / step) * step; t < view.t1; t += step) if (X(t) > 40 * d) g.fillText(t >= 60 ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : `${+t.toFixed(2)}s`, X(t) + 3 * d, 12 * d);
  return { X, w, h, specH };
}

// ---------- overlays ----------
// curves: [{ fp: [32 dB values], color, label, dash, band: [lo[], hi[]] }]   (fingerprint = shape of the sound's spectrum)
export function drawSpectra(canvas, curves, centers32) {
  const { w, h, d } = fit(canvas), g = canvas.getContext('2d');
  g.fillStyle = '#08090b'; g.fillRect(0, 0, w, h);
  const pad = 26 * d, X = (f) => pad + (Math.log(f / FMIN) / Math.log(FMAX / FMIN)) * (w - pad - 8 * d), Y = (db) => 8 * d + (-db / 42) * (h - 26 * d);
  g.strokeStyle = 'rgba(255,255,255,.07)'; g.fillStyle = 'rgba(255,255,255,.4)'; g.font = `${9.5 * d}px ui-monospace, monospace`; g.textAlign = 'center';
  for (const [f, s] of [[50, '50'], [100, '100'], [250, '250'], [500, '500'], [1000, '1k'], [2500, '2.5k'], [5000, '5k'], [10000, '10k']]) { g.beginPath(); g.moveTo(X(f), 8 * d); g.lineTo(X(f), h - 18 * d); g.stroke(); g.fillText(s, X(f), h - 6 * d); }
  g.textAlign = 'right'; for (const db of [0, -10, -20, -30, -40]) { g.fillText(db, pad - 4 * d, Y(db) + 3 * d); }
  for (const c of curves) {
    if (c.band) { g.fillStyle = c.color + '33'; g.beginPath(); c.band[1].forEach((v, i) => { const x = X(centers32[i]), y = Y(v); i ? g.lineTo(x, y) : g.moveTo(x, y); }); for (let i = c.band[0].length - 1; i >= 0; i--) g.lineTo(X(centers32[i]), Y(c.band[0][i])); g.closePath(); g.fill(); }
    g.strokeStyle = c.color; g.lineWidth = (c.width || 2) * d; g.setLineDash(c.dash ? [5 * d, 4 * d] : []);
    g.beginPath(); c.fp.forEach((v, i) => { const x = X(centers32[i]), y = Y(Math.max(-42, v)); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); g.setLineDash([]);
  }
}
export function drawEnvelopes(canvas, curves) {
  const { w, h, d } = fit(canvas), g = canvas.getContext('2d');
  g.fillStyle = '#08090b'; g.fillRect(0, 0, w, h);
  const X = (i) => 8 * d + i / 7 * (w - 16 * d), Y = (db) => 6 * d + (-db / 30) * (h - 12 * d);
  for (const c of curves) { g.strokeStyle = c.color; g.lineWidth = (c.width || 2) * d; g.setLineDash(c.dash ? [5 * d, 4 * d] : []); g.beginPath(); c.env.forEach((v, i) => { const x = X(i), y = Y(Math.max(-30, v)); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
  g.setLineDash([]);
}
// tiny fingerprint for chips
export function sparkFp(canvas, fp, color) {
  const { w, h } = fit(canvas), g = canvas.getContext('2d'); g.clearRect(0, 0, w, h);
  g.fillStyle = color; fp.forEach((v, i) => { const bh = Math.max(1, (1 + v / 40) * h); g.fillRect(i * w / fp.length, h - bh, w / fp.length - 1, bh); });
}
// timing chart: mean ms per 16th position
export function drawTiming(canvas, byPos) {
  const { w, h, d } = fit(canvas), g = canvas.getContext('2d'); g.fillStyle = '#08090b'; g.fillRect(0, 0, w, h);
  const mid = h / 2, cw = w / 16, lim = 30;
  g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, mid, w, d);
  for (let p = 0; p < 16; p++) { if (p % 4 === 0) { g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(p * cw, 0, d, h); } }
  byPos.forEach(r => { const v = Math.max(-lim, Math.min(lim, r.meanMs)), bh = v / lim * (mid - 10 * d); g.fillStyle = Math.abs(r.meanMs) >= 15 ? '#ff6b3d' : Math.abs(r.meanMs) >= 8 ? '#F0E442' : '#3ddc97'; g.fillRect(r.pos * cw + cw * 0.2, mid, cw * 0.6, bh); });
  g.fillStyle = 'rgba(255,255,255,.45)'; g.font = `${9 * d}px ui-monospace, monospace`; g.textAlign = 'left'; g.fillText('late', 3 * d, h - 4 * d); g.fillText('early', 3 * d, 11 * d);
  g.textAlign = 'center'; for (let b = 0; b < 4; b++) g.fillText(b + 1, b * 4 * cw + cw / 2, mid - 3 * d);
}
export function drawTempo(canvas, curve, bpm) {
  const { w, h, d } = fit(canvas), g = canvas.getContext('2d'); g.fillStyle = '#08090b'; g.fillRect(0, 0, w, h);
  if (curve.length < 2) return; const v = curve.map(p => p.bpm), lo = Math.min(...v, bpm - 3), hi = Math.max(...v, bpm + 3), t1 = curve.at(-1).t || 1;
  const X = (t) => t / t1 * w, Y = (b) => h - 6 * d - (b - lo) / (hi - lo) * (h - 12 * d);
  g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, Y(bpm), w, d);
  g.strokeStyle = '#c6ff3d'; g.lineWidth = 2 * d; g.beginPath(); curve.forEach((p, i) => i ? g.lineTo(X(p.t), Y(p.bpm)) : g.moveTo(X(p.t), Y(p.bpm))); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.5)'; g.font = `${9 * d}px ui-monospace, monospace`; g.fillText(`${hi.toFixed(0)}`, 3 * d, 10 * d); g.fillText(`${lo.toFixed(0)}`, 3 * d, h - 3 * d);
}

// Titan scenery kit for the canal and Arsenale booths (round six, 2026-12-11): duckpond, gondola, regatta, fountain,
// boatpush, crossbow, trebuchet, hatchet, joust, fireworks, bottleship. (titandeco.js is a sibling kit used by other
// Titan booths; this one is separate so neither breaks the other.)
// Columns, arches, gates, palazzi, mooring poles, candle lanterns, masks, velvet swags, a lake with glints, a humped
// bridge, a moored gondola, gilt trim, Saturn. Not a booth (the booth list never names it). Everything is static
// decoration through the booth's `kit` (merged into the booth's one mesh) and NEVER has a collider, so it can't change
// how anything flies or lands. Colours come from the theme palette only: terracotta, ochre and rose are mixed from it.
import { THREE } from '../core/util.js';

export const C = c => new THREE.Color(c);
const fr = x => x - Math.floor(x);
const hash = i => fr(Math.sin(i * 12.9898 + 4.1) * 43758.5453);
// a repeated piece's colour, a little lighter or darker each time (nothing looks stamped)
export const tint = (c, i, amt = 0.08) => C(c).multiplyScalar(1 - amt + 2 * amt * hash(i));

// the extra Venetian colours, mixed from the palette
export function tones(p) {
  return {
    terracotta: C(p.red).lerp(C(p.sand ?? p.floor), 0.42),
    ochre: C(p.yellow).lerp(C(p.wood), 0.3),
    rose: C(p.pink).lerp(C(p.cream), 0.35),
    plaster: C(p.wall),
    stone: C(p.stone ?? p.metal),
    istria: C(p.cream).lerp(C(p.white), 0.5),        // the white Istrian stone of the trims
    velvet: C(p.cloth1),
    iron: C(p.dark),
    lake: C(p.accent).lerp(C(p.dark), 0.62),
  };
}

const NG = { ground: false };

// ---- a column: plinth, base mouldings, a slightly tapered shaft with a gilt band, a capital and abacus
export function column(k, p, x, z, h, { r = 0.07, y0 = 0, color = null, cap = null, seed = 0, band = true } = {}) {
  const T = tones(p), col = color ?? T.istria, gold = cap ?? p.gold;
  k.box(r * 3, 0.1, r * 3, [x, y0 + 0.05, z], T.stone, {});
  k.cyl(r * 1.3, r * 1.45, 0.06, [x, y0 + 0.13, z], tint(col, seed + 1), { seg: 14 });
  k.cyl(r * 1.12, r * 1.2, 0.04, [x, y0 + 0.18, z], tint(col, seed + 2), { seg: 14 });
  const sh = h - 0.34;
  k.cyl(r * 0.86, r, sh, [x, y0 + 0.2 + sh / 2, z], tint(col, seed + 3, 0.05), { seg: 14 });
  if (band) k.cyl(r * 0.99, r * 0.99, 0.025, [x, y0 + 0.2 + sh * 0.33, z], gold, { seg: 14 });
  k.cyl(r * 1.25, r * 0.9, 0.08, [x, y0 + h - 0.1, z], gold, { seg: 14 });
  k.box(r * 2.8, 0.06, r * 2.8, [x, y0 + h - 0.03, z], tint(col, seed + 4), {});
}

// ---- a round arch of alternating stone blocks (voussoirs) with a gilt keystone, in the XY plane at z
export function arch(k, p, cx, cy, z, R, { t = 0.09, d = 0.14, n = 13, a = null, b = null, key = null, inner = true } = {}) {
  const T = tones(p), ca = a ?? T.istria, cb = b ?? T.terracotta;
  for (let i = 0; i < n; i++) {
    const ang = Math.PI * (i + 0.5) / n, mid = i === (n - 1) / 2;
    const L = Math.PI * R / n * 1.02, w = mid ? t * 1.45 : t;
    k.box(L, w, mid ? d * 1.1 : d, [cx + Math.cos(ang) * (R + w / 2), cy + Math.sin(ang) * (R + w / 2), z], mid ? (key ?? p.gold) : tint(i % 2 ? cb : ca, i + cx * 7), { rot: [0, 0, ang - Math.PI / 2], ground: false });
  }
  if (inner) k.torus(R, 0.012, [cx, cy, z + d / 2], p.gold, { arc: Math.PI, seg: 20, tseg: 4, ground: false });
}

// ---- a Venetian carnival mask: a white or gilt half face with eye holes, gilt rims, a brow ridge and three plumes
export function mask(k, p, pos, s = 1, { color = null, trim = null, plumes = true } = {}) {
  const [x, y, z] = pos, c = color ?? p.white, g = trim ?? p.gold;
  k.sphere(0.09 * s, [x, y, z], c, { scale: [1.05, 0.62, 0.38], seg: 14, ...NG });
  for (const e of [-1, 1]) {
    k.sphere(0.024 * s, [x + e * 0.04 * s, y + 0.006 * s, z + 0.03 * s], p.dark, { scale: [1.4, 0.8, 0.5], seg: 8, ...NG });
    k.torus(0.028 * s, 0.005 * s, [x + e * 0.04 * s, y + 0.008 * s, z + 0.026 * s], g, { scale: [1.3, 0.85, 1], seg: 12, tseg: 3, ...NG });
  }
  k.cone(0.012 * s, 0.04 * s, [x, y - 0.02 * s, z + 0.035 * s], c, { rot: [Math.PI / 2 + 0.4, 0, 0], seg: 6, ...NG });
  k.torus(0.085 * s, 0.006 * s, [x, y + 0.012 * s, z + 0.008 * s], g, { arc: Math.PI, scale: [1.1, 0.55, 1], seg: 14, tseg: 3, ...NG });
  if (plumes) for (const [dx, a, h, col] of [[-0.05, 0.45, 0.16, p.cloth1], [0, 0.05, 0.2, p.gold], [0.05, -0.4, 0.15, p.cloth1]])
    k.cone(0.016 * s, h * s, [x + dx * s + Math.sin(-a) * h * s * 0.4, y + 0.06 * s + h * s * 0.45, z - 0.01 * s], col, { rot: [0, 0, a], seg: 6, ...NG });
}

// ---- a candle lantern: iron cap and base, four gilt corner bars round a warm glowing pane, a ring to hang it by
export function lantern(k, p, pos, s = 1, { hang = 0 } = {}) {
  const [x, y, z] = pos, T = tones(p);
  if (hang > 0) k.cyl(0.004, 0.004, hang, [x, y + 0.13 * s + hang / 2, z], T.iron, { seg: 4, ...NG });
  k.torus(0.018 * s, 0.004 * s, [x, y + 0.125 * s, z], T.iron, { seg: 10, tseg: 3, ...NG });
  k.cone(0.06 * s, 0.07 * s, [x, y + 0.08 * s, z], T.iron, { seg: 4, rot: [0, Math.PI / 4, 0], ...NG });
  k.box(0.06 * s, 0.09 * s, 0.06 * s, [x, y, z], p.bulb, { glow: true, ...NG });
  k.cyl(0.006 * s, 0.006 * s, 0.03 * s, [x, y - 0.01 * s, z], p.bulb2, { glow: true, seg: 6, ...NG });
  for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) k.box(0.008 * s, 0.1 * s, 0.008 * s, [x + a * 0.032 * s, y, z + b * 0.032 * s], p.gold, NG);
  k.box(0.08 * s, 0.015 * s, 0.08 * s, [x, y - 0.052 * s, z], T.iron, NG);
  k.cone(0.012 * s, 0.03 * s, [x, y - 0.074 * s, z], p.gold, { rot: [Math.PI, 0, 0], seg: 6, ...NG });
}
// a lantern on a curled iron bracket out of a post or wall (out along +x by dir)
export function bracketLantern(k, p, x, y, z, dir = 1, s = 1) {
  const T = tones(p);
  k.box(0.16 * s, 0.012, 0.012, [x + dir * 0.08 * s, y + 0.2 * s, z], T.iron, NG);
  k.torus(0.04 * s, 0.006, [x + dir * 0.06 * s, y + 0.16 * s, z], T.iron, { seg: 10, tseg: 3, arc: Math.PI * 1.5, rot: [0, dir > 0 ? 0 : Math.PI, 0], ...NG });
  lantern(k, p, [x + dir * 0.15 * s, y + 0.04 * s, z], s, { hang: 0.03 * s });
}

// ---- a striped mooring pole (briccola) with a gilt ball cap
export function pole(k, p, x, z, h, { c1 = null, c2 = null, y0 = 0, r = 0.04, n = 7, seed = 0 } = {}) {
  const a = c1 ?? p.white, b = c2 ?? p.cloth1, bh = h / n;
  for (let i = 0; i < n; i++) k.cyl(r, r * 1.04, bh * 1.002, [x, y0 + bh * (i + 0.5), z], tint(i % 2 ? b : a, seed + i, 0.04), { seg: 10 });
  k.cyl(r * 1.25, r * 1.25, 0.02, [x, y0 + h, z], p.gold, { seg: 10, ...NG });
  k.sphere(r * 1.2, [x, y0 + h + r * 1.2, z], p.gold, { seg: 10, ...NG });
}

// ---- a velvet swag hanging between two x's at height y (an arc of cloth with gold tassels at its ends)
export function swag(k, p, x0, x1, y, z, { sag = null, color = null, thick = 0.035 } = {}) {
  const w = (x1 - x0) / 2, cx = (x0 + x1) / 2, sg = sag ?? w * 0.35;
  k.torus(w, thick, [cx, y, z], color ?? p.cloth1, { rot: [0, 0, Math.PI], arc: Math.PI, scale: [1, sg / w, 0.6], seg: 16, tseg: 6, ...NG });
  for (const x of [x0, x1]) { k.sphere(0.022, [x, y - 0.01, z], p.gold, { seg: 8, ...NG }); k.cone(0.02, 0.07, [x, y - 0.06, z], p.gold, { seg: 6, rot: [Math.PI, 0, 0], ...NG }); }
}

// ---- gilt trim along a front edge: gold rails with diamonds and curls on a velvet band (faces +z)
export function giltTrim(k, p, x0, x1, y, z, { band = true, step = 0.24, h = 0.09 } = {}) {
  const w = x1 - x0, cx = (x0 + x1) / 2;
  if (band) k.box(w, h, 0.012, [cx, y, z], p.cloth1, NG);
  k.box(w, 0.012, 0.018, [cx, y + h / 2, z + 0.004], p.gold, NG);
  k.box(w, 0.012, 0.018, [cx, y - h / 2, z + 0.004], p.gold, NG);
  const n = Math.max(1, Math.round(w / step));
  for (let i = 0; i < n; i++) {
    const x = x0 + w * (i + 0.5) / n;
    k.box(h * 0.42, h * 0.42, 0.01, [x, y, z + 0.008], p.gold, { rot: [0, 0, Math.PI / 4], ...NG });
    for (const s of [-1, 1]) k.torus(h * 0.18, 0.004, [x + s * w / n * 0.3, y, z + 0.008], p.gold, { seg: 10, tseg: 3, arc: Math.PI * 1.4, rot: [0, 0, s > 0 ? 0.3 : Math.PI * 1.3], ...NG });
  }
}

// ---- a Saturn medallion: gold disc on velvet, a glowing planet in the middle, a tilted ring (the fair's emblem)
export function saturn(k, p, pos, r = 0.16, { glow = true } = {}) {
  const [x, y, z] = pos;
  k.cyl(r, r, 0.03, [x, y, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 22, ...NG });
  k.cyl(r * 0.82, r * 0.82, 0.034, [x, y, z + 0.002], p.cloth1, { rot: [Math.PI / 2, 0, 0], seg: 22, ...NG });
  k.sphere(r * 0.38, [x, y, z + 0.02], glow ? p.bulb2 : p.cream, { seg: 12, glow, ...NG });
  k.torus(r * 0.66, r * 0.05, [x, y, z + 0.025], p.gold, { rot: [0.25, 0, -0.35], scale: [1, 0.34, 1], seg: 22, tseg: 3, ...NG });
}

// ---- a gate over the booth: two columns, an arch / three small arches / a pediment, a crest (mask or Saturn),
// finials, velvet swags and bracket lanterns.
export function gate(k, p, { w = 2.4, z = -1.0, h = 2.3, style = 'arch', crest = 'mask', r = 0.07, seed = 0, lanterns = true, swags = true } = {}) {
  const T = tones(p), hw = w / 2;
  for (const s of [-1, 1]) {
    column(k, p, s * hw, z, h, { r, seed: seed + s * 5 });
    k.box(r * 2.6, 0.2, r * 2.6, [s * hw, h + 0.14, z], tint(T.terracotta, seed + s), {});
    k.sphere(r * 0.9, [s * hw, h + 0.32, z], p.gold, { seg: 12, ...NG });
    k.cone(r * 0.5, r * 2.2, [s * hw, h + 0.32 + r * 1.6, z], p.gold, { seg: 8, ...NG });
    if (lanterns) bracketLantern(k, p, s * (hw - r * 1.2), h - 0.75, z + r * 1.6, -s, 1.1);
  }
  // entablature: architrave, a velvet frieze with gilt studs, a cornice
  k.box(w + r * 2.4, 0.08, r * 2.6, [0, h + 0.06, z], T.istria, {});
  k.box(w + r * 2.2, 0.12, r * 2.2, [0, h + 0.16, z], T.velvet, {});
  for (let i = 0; i < Math.round(w / 0.2); i++) k.sphere(0.014, [-hw + 0.1 + i * 0.2, h + 0.16, z + r * 1.12], p.gold, { seg: 6, ...NG });
  k.box(w + r * 3.2, 0.05, r * 3.2, [0, h + 0.245, z], T.istria, {});
  if (style === 'arch') {
    arch(k, p, 0, h - hw * 0.62 - 0.02, z, hw * 0.62, { t: 0.08, d: r * 1.6, n: 11 });
    for (const s of [-1, 1]) k.box(hw * 0.38, 0.08, r * 1.6, [s * (hw - hw * 0.19), h - hw * 0.62 - 0.06, z], T.istria, {});
  } else if (style === 'loggia') {
    const n = 3, sp = w / n, ar = sp * 0.38;
    for (let i = 0; i < n; i++) arch(k, p, -hw + sp * (i + 0.5), h - ar - 0.03, z, ar, { t: 0.05, d: r * 1.2, n: 7, inner: false });
    for (let i = 1; i < n; i++) k.cyl(0.025, 0.03, 0.42, [-hw + sp * i, h - ar - 0.24, z], T.istria, { seg: 10, ...NG });
  } else {
    // pediment: two sloping cornices over a velvet tympanum
    const ph = 0.42;
    for (const s of [-1, 1]) k.box(Math.hypot(hw + r, ph) + 0.06, 0.06, r * 3, [s * (hw + r) / 2, h + 0.28 + ph / 2, z], T.istria, { rot: [0, 0, -s * Math.atan2(ph, hw + r)], ground: false });
    for (let i = 0; i < 5; i++) { const f = (i + 0.5) / 5, ww = (hw + r) * 2 * (1 - f) * 0.92; k.box(ww, ph / 5, 0.04, [0, h + 0.28 + ph * (i + 0.5) / 5 - 0.02, z - 0.02], tint(T.velvet, i, 0.04), NG); }
  }
  const crestY = h + (style === 'pediment' ? 0.5 : 0.42);
  if (crest === 'mask') mask(k, p, [0, crestY, z + r * 1.4], 1.3);
  else if (crest === 'saturn') saturn(k, p, [0, crestY, z + r * 1.3], 0.17);
  if (swags) {
    const sy = h - 0.02, n = style === 'loggia' ? 3 : 2;
    for (let i = 0; i < n; i++) swag(k, p, -hw + w * i / n + 0.03, -hw + w * (i + 1) / n - 0.03, sy, z + r * 1.4, { sag: 0.12 });
  }
}

// ---- a row of palazzi along x at z (their fronts face +z): plaster in terracotta, ochre and rose, Istrian string
// courses, arched windows (some lit, the dark ones with green shutters), balconies, banners, a cornice, terracotta
// roofs and Venetian funnel chimneys. Scenery: put it behind the back wall or beyond the water.
export function palazzi(k, p, { x0 = -1.6, x1 = 1.6, z = -4, y0 = 0, h = [1.6, 2.6], seed = 1, depth = 0.35, lit = 0.35, windows = 3 } = {}) {
  const T = tones(p), walls = [T.terracotta, T.ochre, T.rose, T.plaster, T.terracotta.clone().lerp(T.ochre, 0.5)];
  let x = x0, i = 0;
  while (x < x1 - 0.2) {
    const r = hash(seed * 31 + i * 7.3), bw = Math.min(x1 - x, 0.55 + r * 0.45), bh = h[0] + (h[1] - h[0]) * hash(seed * 17 + i * 3.1);
    const cx = x + bw / 2, zz = z - hash(seed + i * 5.7) * 0.12, wc = tint(walls[(i + seed) % walls.length], seed + i, 0.05);
    k.box(bw, bh, depth, [cx, y0 + bh / 2, zz - depth / 2], wc, { shade: 0.12 });
    k.box(bw + 0.01, 0.22, depth + 0.02, [cx, y0 + 0.11, zz - depth / 2], T.stone, { shade: 0.1 });
    const floors = Math.max(1, Math.floor((bh - 0.35) / 0.55)), nw = bw > 0.8 ? windows : Math.max(1, windows - 1);
    for (let f = 0; f < floors; f++) {
      const fy = y0 + 0.36 + f * 0.55;
      k.box(bw + 0.02, 0.025, 0.03, [cx, fy - 0.03, zz + 0.012], T.istria, NG);
      for (let j = 0; j < nw; j++) {
        const wx = x + bw * (j + 0.5) / nw, on = hash(seed * 13 + i * 11 + f * 5 + j) < lit, ww = Math.min(0.12, bw / nw * 0.45);
        const wcol = on ? p.bulb : p.dark;
        k.box(ww, 0.2, 0.01, [wx, fy + 0.15, zz + 0.006], wcol, { glow: on, ...NG });
        k.cyl(ww / 2, ww / 2, 0.01, [wx, fy + 0.25, zz + 0.006], wcol, { rot: [Math.PI / 2, 0, 0], seg: 10, glow: on, ...NG });
        k.torus(ww / 2 + 0.012, 0.01, [wx, fy + 0.25, zz + 0.012], T.istria, { arc: Math.PI, seg: 8, tseg: 3, ...NG });
        k.box(ww + 0.04, 0.018, 0.035, [wx, fy + 0.04, zz + 0.016], T.istria, NG);
        if (!on && f > 0) for (const s of [-1, 1]) k.box(ww * 0.55, 0.22, 0.008, [wx + s * ww * 0.8, fy + 0.16, zz + 0.01], tint(p.green, i + j, 0.06).multiplyScalar(0.75), NG);
      }
      if (f === 1 && i % 2 === 0) {
        const bwid = Math.min(0.5, bw * 0.6);
        k.box(bwid, 0.025, 0.12, [cx, fy + 0.03, zz + 0.06], T.istria, NG);
        for (let b = 0; b < 7; b++) k.cyl(0.006, 0.008, 0.1, [cx - bwid / 2 + 0.02 + b * (bwid - 0.04) / 6, fy + 0.09, zz + 0.11], T.istria, { seg: 5, ...NG });
        k.box(bwid, 0.015, 0.02, [cx, fy + 0.145, zz + 0.11], T.istria, NG);
      }
    }
    if (hash(seed * 3 + i) > 0.6 && bh > 1.6) { k.box(0.14, 0.45, 0.008, [cx, y0 + bh - 0.45, zz + 0.012], p.cloth1, NG); k.box(0.16, 0.02, 0.02, [cx, y0 + bh - 0.22, zz + 0.015], p.gold, NG); }
    k.box(bw + 0.06, 0.05, depth + 0.08, [cx, y0 + bh + 0.025, zz - depth / 2 + 0.02], T.istria, {});
    k.box(bw + 0.04, 0.12, depth * 0.7, [cx, y0 + bh + 0.1, zz - depth / 2], tint(T.terracotta, seed + i * 3, 0.08).multiplyScalar(0.82), { rot: [0.35, 0, 0] });
    if (hash(seed * 5 + i * 2) > 0.45) {
      const chx = cx + (hash(i + seed) - 0.5) * bw * 0.6;
      k.box(0.07, 0.22, 0.07, [chx, y0 + bh + 0.2, zz - depth * 0.6], wc, {});
      k.cyl(0.075, 0.035, 0.1, [chx, y0 + bh + 0.36, zz - depth * 0.6], T.terracotta, { seg: 8 });
    }
    x += bw + 0.015; i++;
  }
}

// ---- a strip of dark lake with a stone quay edge (front at z1) and lantern reflections glinting on it
export function lake(k, p, { x0 = -1.6, x1 = 1.6, z0 = -5, z1 = -4, y = 0.04, seed = 1, edge = true, glints = 6 } = {}) {
  const T = tones(p), w = x1 - x0, d = z1 - z0;
  k.box(w, 0.02, d, [(x0 + x1) / 2, y, (z0 + z1) / 2], T.lake, { ground: false, shade: 0 });
  for (let i = 0; i < glints; i++) {
    const gx = x0 + 0.1 + (w - 0.2) * hash(seed * 7 + i), gz = z0 + d * (0.15 + 0.7 * hash(seed * 3 + i * 1.7));
    k.box(0.06 + hash(i + seed) * 0.12, 0.003, 0.012, [gx, y + 0.012, gz], C(p.bulb).multiplyScalar(0.55), { glow: true, ...NG });
    k.box(0.04, 0.003, 0.01, [gx + 0.05, y + 0.012, gz + 0.03], C(p.bulb2).multiplyScalar(0.4), { glow: true, ...NG });
  }
  if (edge) {
    k.box(w, 0.06, 0.08, [(x0 + x1) / 2, y + 0.01, z1 + 0.04], T.istria, { shade: 0.1 });
    for (let i = 0; i < Math.round(w / 0.3); i++) k.box(0.012, 0.062, 0.082, [x0 + 0.15 + i * 0.3, y + 0.011, z1 + 0.04], T.stone, NG);
  }
}

// ---- a humped stone bridge along x at z: an arched deck of stone blocks, terracotta parapets, an arch underneath
export function bridge(k, p, { cx = 0, z = -4.6, span = 1.6, rise = 0.32, y0 = 0.04, d = 0.36 } = {}) {
  const T = tones(p), n = 14, hw = span / 2;
  const yAt = x => y0 + rise * (1 - (x / hw) ** 2) + 0.12;
  for (let i = 0; i < n; i++) {
    const xa = -hw + span * i / n, xb = -hw + span * (i + 1) / n, xm = (xa + xb) / 2, ya = yAt(xa), yb = yAt(xb);
    const L = Math.hypot(xb - xa, yb - ya) + 0.01, a = Math.atan2(yb - ya, xb - xa);
    k.box(L, 0.07, d, [cx + xm, (ya + yb) / 2, z], tint(T.istria, i, 0.05), { rot: [0, 0, a], ground: false });
    for (const s of [-1, 1]) k.box(L, 0.16, 0.035, [cx + xm, (ya + yb) / 2 + 0.11, z + s * (d / 2 - 0.02)], tint(T.terracotta, i + s, 0.06), { rot: [0, 0, a], ground: false });
    k.box(L, 0.025, 0.06, [cx + xm, (ya + yb) / 2 + 0.2, z + d / 2 - 0.02], T.istria, { rot: [0, 0, a], ground: false });
  }
  k.torus(hw * 0.62, 0.05, [cx, y0 + 0.02, z + d / 2], T.istria, { arc: Math.PI, seg: 18, tseg: 4, scale: [1, rise * 1.1 / (hw * 0.62), 1], ...NG });
  for (const s of [-1, 1]) k.box(hw * 0.5, rise * 0.7, d * 0.92, [cx + s * hw * 0.78, y0 + rise * 0.3, z], tint(T.terracotta, s + 9, 0.05), {});
}

// ---- a moored gondola (scenery): a long black hull, upswept ends, the silver ferro at the bow, a velvet seat and a
// bow lantern. Lies along x (bow toward +x when dir = 1).
export function gondola(k, p, { x = 0, y = 0.06, z = -4.5, len = 1.3, dir = 1 } = {}) {
  const T = tones(p), hl = len / 2;
  const P = (dx, dy) => [x + dx * dir, y + dy, z];
  k.sphere(hl, P(0, 0.04), T.iron, { scale: [1, 0.11 / hl, 0.15 / hl], seg: 18, ...NG });
  k.box(len * 0.7, 0.012, 0.2, P(0, 0.1), C(p.dark).lerp(C(p.gold), 0.25), NG);
  k.cone(0.04, 0.24, P(hl * 0.96, 0.14), T.iron, { rot: [0, 0, -dir * 0.9], seg: 6, ...NG });
  k.cone(0.04, 0.2, P(-hl * 0.95, 0.13), T.iron, { rot: [0, 0, dir * 0.9], seg: 6, ...NG });
  k.box(0.02, 0.18, 0.012, P(hl * 1.06, 0.28), p.white, { rot: [0, 0, -dir * 0.15], ...NG });
  for (let i = 0; i < 6; i++) k.box(0.05, 0.012, 0.01, P(hl * 1.06 - 0.03, 0.22 + i * 0.022), p.white, NG);
  k.box(0.22, 0.07, 0.16, P(-0.05, 0.13), p.cloth1, NG);
  k.box(0.24, 0.015, 0.18, P(-0.05, 0.17), p.gold, NG);
  k.cyl(0.006, 0.006, 0.18, P(hl * 0.7, 0.2), T.iron, { seg: 4, ...NG });
  lantern(k, p, P(hl * 0.7, 0.32), 0.55);
}

// ---- Saturn and its rings low over the far shore (a flattened disc facing +z with banded clouds)
export function saturnSky(k, p, pos, r = 0.5) {
  const [x, y, z] = pos;
  k.sphere(r, [x, y, z], C(p.cream).lerp(C(p.yellow), 0.35), { scale: [1, 1, 0.2], seg: 18, ...NG });
  for (let i = 0; i < 3; i++) k.box(r * 1.7 * Math.sqrt(1 - ((i - 1) * 0.45) ** 2), r * 0.1, 0.01, [x, y + (i - 1) * r * 0.42, z + r * 0.2], tint(p.sand ?? p.cream, i, 0.1).multiplyScalar(0.88), NG);
  k.torus(r * 1.55, r * 0.06, [x, y, z + 0.01], C(p.cream).lerp(C(p.gold), 0.4), { rot: [1.25, 0, 0.18], seg: 30, tseg: 3, glow: true, ...NG });
  k.torus(r * 1.8, r * 0.04, [x, y, z + 0.01], C(p.cream).multiplyScalar(0.8), { rot: [1.25, 0, 0.18], seg: 30, tseg: 3, glow: true, ...NG });
}

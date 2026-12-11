// TITAN DECOR (round six, 2026-12-11): shared static scenery for the Titan booths, so each one can close its view with a
// little Venetian world. Not a booth (not in SECTIONS). Everything here is drawn through the booth's kit (merged into the
// booth's one static mesh), never collides, and only uses the theme palette.
//   gate()      a Renaissance gate over the play space: plinths, fluted columns with gilt capitals, an entablature with
//               dentils, a segmental arch of alternating terracotta and Istrian-stone voussoirs, a masked keystone,
//               finials, hanging Murano lanterns and a velvet swag.
//   palazzo()   a palazzo facade for the back of a booth: banded terracotta, a ground-floor arcade with lamplit recesses,
//               a piano nobile of pointed windows behind a gilt balustrade, a cornice with dentils and Venetian merlons.
//   bricole()   striped gondola mooring poles with gilt caps.   lantern()   a Murano glass lantern.   mask()   a carnival mask.
//   swag()      velvet hung between two points, gold tassels.  counterTrim()   gilt scrolls and a velvet band on a counter.
import { THREE } from '../core/util.js';

export const C = c => new THREE.Color(c);
// a repeatable tint for the i-th copy of something (0.92..1.04 by default), so nothing looks stamped
export const tint = (c, i, amt = 0.12) => C(c).multiplyScalar(1 - amt * 0.66 + amt * (((Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1 + 1) % 1));
export const terracotta = p => C(p.red).lerp(C(p.sand ?? p.cream), 0.5);
export const stone = p => C(p.wall ?? p.cream);

// A column at (x, z): base h0..h. r = shaft radius.
export function column(k, p, x, z, y0, h, r = 0.07, i = 0) {
  const st = stone(p);
  k.box(r * 3, 0.16, r * 3, [x, y0 + 0.08, z], tint(st, i + 3, 0.08), {});
  k.box(r * 3.3, 0.03, r * 3.3, [x, y0 + 0.175, z], p.gold, {});
  k.torus(r * 1.2, r * 0.25, [x, y0 + 0.21, z], tint(st, i, 0.06), { rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 5 });
  const sh = h - 0.42;
  k.cyl(r * 0.88, r, sh, [x, y0 + 0.23 + sh / 2, z], tint(st, i + 1, 0.06), { seg: 16 });
  // fluting: thin darker strips round the shaft
  for (let j = 0; j < 8; j++) {
    const a = j / 8 * Math.PI * 2 + 0.2;
    k.box(0.006, sh * 0.86, 0.006, [x + Math.cos(a) * r * 0.95, y0 + 0.23 + sh / 2, z + Math.sin(a) * r * 0.95], C(st).multiplyScalar(0.8), { ground: false });
  }
  k.cyl(r * 1.02, r * 1.02, 0.025, [x, y0 + 0.23 + sh * 0.33, z], p.gold, { seg: 16 });
  // capital: a gilt collar, a bell, volutes, the abacus
  const cy = y0 + 0.23 + sh;
  k.cyl(r * 1.05, r * 1.05, 0.03, [x, cy + 0.015, z], p.gold, { seg: 16 });
  k.cyl(r * 1.5, r * 0.95, 0.12, [x, cy + 0.09, z], tint(st, i + 2, 0.06), { seg: 16 });
  for (const s of [-1, 1]) k.torus(0.03, 0.011, [x + s * r * 1.35, cy + 0.12, z + r * 0.9], p.gold, { seg: 10, tseg: 4, ground: false });
  k.box(r * 3.2, 0.05, r * 3.2, [x, cy + 0.175, z], tint(st, i + 4, 0.06), {});
  return cy + 0.2;
}

// A Murano glass lantern hanging at pos (its top), s = scale. glass: the glow colour.
export function lantern(k, p, pos, s = 1, glass = null) {
  const [x, y, z] = pos;
  k.cyl(0.003, 0.003, 0.08 * s, [x, y - 0.04 * s, z], p.gold, { seg: 4, ground: false });
  k.cone(0.045 * s, 0.05 * s, [x, y - 0.1 * s, z], p.gold, { seg: 8, ground: false });
  k.sphere(0.04 * s, [x, y - 0.155 * s, z], glass ?? p.bulb, { seg: 10, glow: true, scale: [1, 1.25, 1] });
  for (let j = 0; j < 4; j++) { const a = j * Math.PI / 2 + 0.4; k.box(0.004, 0.11 * s, 0.004, [x + Math.cos(a) * 0.041 * s, y - 0.155 * s, z + Math.sin(a) * 0.041 * s], p.gold, { ground: false }); }
  k.cone(0.02 * s, 0.04 * s, [x, y - 0.225 * s, z], p.gold, { seg: 8, rot: [Math.PI, 0, 0], ground: false });
}

// A carnival mask facing +z at pos, s = half width.
export function mask(k, p, pos, s = 0.1, face = null, plume = null) {
  const [x, y, z] = pos;
  k.sphere(s, [x, y, z], face ?? p.white, { seg: 14, scale: [1, 0.62, 0.42], ground: false, shade: 0.05 });
  for (const e of [-1, 1]) {
    k.sphere(s * 0.24, [x + e * s * 0.42, y + s * 0.06, z + s * 0.34], p.dark, { seg: 8, scale: [1.3, 0.7, 0.4], ground: false });
    k.torus(s * 0.3, s * 0.045, [x + e * s * 0.42, y + s * 0.08, z + s * 0.37], p.gold, { seg: 12, tseg: 4, ground: false, scale: [1.25, 0.8, 1] });
    k.box(s * 0.5, s * 0.06, s * 0.05, [x + e * s * 0.62, y - s * 0.3, z + s * 0.28], p.gold, { rot: [0, 0, e * 0.5], ground: false });
  }
  k.cone(s * 0.1, s * 0.3, [x, y - s * 0.12, z + s * 0.4], face ?? p.white, { seg: 6, rot: [Math.PI / 2 + 0.3, 0, 0], ground: false });
  for (const [a, l] of [[-0.45, 0.9], [0, 1.15], [0.45, 0.9]]) k.cone(s * 0.12, s * l, [x + Math.sin(a) * s * 0.55 + s * 0.6, y + s * 0.4 + Math.cos(a) * s * l * 0.4, z - s * 0.05], plume ?? p.cloth1, { seg: 6, rot: [0, 0, -a - 0.3], ground: false });
  k.sphere(s * 0.1, [x + s * 0.6, y + s * 0.42, z + s * 0.1], p.gold, { seg: 8, ground: false });
}

// Velvet hung between a and b (sag below the line), with gilt tassels at both ends.
export function swag(k, p, a, b, sag = 0.18, color = null, n = 10) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t]); }
  for (let i = 0; i < n; i++) {
    const [x0, y0, z0] = pts[i], [x1, y1, z1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0);
    k.box(L * 1.04, 0.07, 0.025, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], color ?? p.cloth1, { rot: [0, 0, Math.atan2(y1 - y0, x1 - x0)], ground: false, shade: 0.05 });
    k.box(L * 1.04, 0.012, 0.03, [(x0 + x1) / 2, (y0 + y1) / 2 - 0.035, (z0 + z1) / 2], p.gold, { rot: [0, 0, Math.atan2(y1 - y0, x1 - x0)], ground: false });
  }
  for (const q of [a, b]) { k.sphere(0.022, [q[0], q[1] - 0.03, q[2] + 0.01], p.gold, { seg: 8, ground: false }); k.cone(0.022, 0.1, [q[0], q[1] - 0.1, q[2] + 0.01], p.gold, { seg: 8, ground: false }); }
}

// A gate over the booth: columns at x = ±w/2, depth z, capitals at about h; a segmental arch above.
// o: { w, z, h = 2.3, r = 0.07, mask = true, lanterns = true, swag = true, half = 0.7 (the arch's half angle) }
export function gate(k, p, o) {
  const w = o.w, z = o.z, h = o.h ?? 2.3, r = o.r ?? 0.07, hw = w / 2, tc = terracotta(p), st = stone(p);
  let top = h;
  for (const s of [-1, 1]) top = column(k, p, s * hw, z, 0, h, r, s > 0 ? 7 : 2);
  // entablature: architrave, frieze (velvet), cornice with dentils
  const ew = w + r * 3.4;
  k.box(ew, 0.07, r * 2.6, [0, top + 0.035, z], st, {});
  k.box(ew - 0.06, 0.09, r * 2.3, [0, top + 0.115, z], tc, {});
  k.box(ew - 0.1, 0.02, 0.01, [0, top + 0.115, z + r * 1.16], p.gold, { ground: false });
  k.box(ew + 0.06, 0.05, r * 3.0, [0, top + 0.185, z], st, {});
  const nd = Math.round(ew / 0.08);
  for (let i = 0; i < nd; i++) k.box(0.035, 0.035, 0.03, [-ew / 2 + 0.04 + i * (ew - 0.08) / (nd - 1), top + 0.145, z + r * 1.25], C(st).multiplyScalar(0.9), { ground: false });
  // the arch: alternating voussoirs, a gilt intrados
  const a = o.half ?? 0.7, R = hw / Math.sin(a), cy = top + 0.21 - R * Math.cos(a), nv = 13;
  for (let i = 0; i < nv; i++) {
    const t = -a + (2 * a) * (i + 0.5) / nv, x = Math.sin(t) * R, y = cy + Math.cos(t) * R, key = i === (nv >> 1);
    k.box((2 * a * R / nv) * 0.94, key ? 0.24 : 0.17, r * 2.2, [x, y + 0.08, z], key ? st : (i % 2 ? tint(st, i, 0.06) : tint(tc, i, 0.1)), { rot: [0, 0, -t], ground: false });
  }
  k.torus(R - 0.005, 0.012, [0, cy, z + r * 1.1], p.gold, { rot: [0, 0, Math.PI / 2 - a], arc: 2 * a, seg: 24, tseg: 4, ground: false });
  k.torus(R + 0.17, 0.012, [0, cy, z + r * 1.1], p.gold, { rot: [0, 0, Math.PI / 2 - a], arc: 2 * a, seg: 24, tseg: 4, ground: false });
  const keyY = cy + R + 0.1;
  if (o.mask !== false) mask(k, p, [0, keyY + 0.02, z + r * 1.25], 0.085);
  // finials on the column tops
  for (const s of [-1, 1]) {
    const x = s * (hw + 0.02);
    k.box(r * 2.4, 0.1, r * 2.4, [x, top + 0.26, z], tint(st, s + 5, 0.06), {});
    k.sphere(0.05, [x, top + 0.36, z], p.gold, { seg: 12, ground: false });
    k.cone(0.025, 0.12, [x, top + 0.45, z], p.gold, { seg: 8, ground: false });
    if (o.lanterns !== false) {
      k.box(0.2, 0.015, 0.015, [s * (hw - 0.1), top - 0.15, z + r * 1.4], p.gold, { ground: false });
      k.torus(0.04, 0.006, [s * (hw - 0.2), top - 0.12, z + r * 1.4], p.gold, { seg: 10, tseg: 4, ground: false });
      lantern(k, p, [s * (hw - 0.2), top - 0.16, z + r * 1.4], 1, s > 0 ? p.bulb : p.bulb2);
    }
  }
  if (o.swag !== false) swag(k, p, [-hw + r * 1.5, top - 0.02, z + r * 1.3], [hw - r * 1.5, top - 0.02, z + r * 1.3], o.sag ?? 0.16, p.cloth1, 12);
  return { top, keyY };
}

// A palazzo front facing +z: centred at x, front face at z, w wide, h tall, from y0 up.
// o: { arches = 3, windows = arches, y0 = 0, deep = 0.12, seed = 0, campanile: false | 'left' | 'right' }
export function palazzo(k, p, o) {
  const x0 = o.x ?? 0, z = o.z, w = o.w, h = o.h, y0 = o.y0 ?? 0, dp = o.deep ?? 0.12, sd = o.seed ?? 0;
  const tc = terracotta(p), st = stone(p), dark = C(p.dark).lerp(C(p.trim), 0.3);
  // banded wall: rows of blocks, each a little different
  const rows = Math.max(4, Math.round(h / 0.45)), rh = h / rows;
  for (let j = 0; j < rows; j++) {
    const n = Math.max(3, Math.round(w / 0.55)) + (j % 2), bw = w / n;
    for (let i = 0; i < n; i++) k.box(bw * 0.995, rh * 0.98, dp, [x0 - w / 2 + bw * (i + 0.5), y0 + rh * (j + 0.5), z - dp / 2], tint(j === 1 ? st : tc, sd + i * 7 + j * 3, 0.14), { shade: 0.06 });
  }
  // string courses
  for (const f of [0.42, 0.78]) k.box(w + 0.06, 0.04, 0.05, [x0, y0 + h * f, z + 0.02], st, { ground: false });
  // ground arcade: recesses with round heads, stone frames, a lamp in each
  const na = o.arches ?? 3, ah = h * 0.3, aw = Math.min(0.5, w / na * 0.55);
  for (let i = 0; i < na; i++) {
    const x = x0 - w / 2 + w * (i + 0.5) / na;
    k.box(aw, ah - aw / 2, 0.02, [x, y0 + (ah - aw / 2) / 2 + 0.02, z + 0.005], dark, { ground: false, shade: 0.02 });
    k.cyl(aw / 2, aw / 2, 0.02, [x, y0 + ah - aw / 2 + 0.02, z + 0.005], dark, { rot: [Math.PI / 2, 0, 0], seg: 16, ground: false, shade: 0.02 });
    k.torus(aw / 2 + 0.02, 0.022, [x, y0 + ah - aw / 2 + 0.02, z + 0.02], st, { arc: Math.PI, seg: 14, tseg: 4, ground: false });
    for (const s of [-1, 1]) k.box(0.045, ah - aw / 2, 0.03, [x + s * (aw / 2 + 0.02), y0 + (ah - aw / 2) / 2 + 0.02, z + 0.02], st, { ground: false });
    lantern(k, p, [x, y0 + ah - 0.06, z + 0.06], 0.8, i % 2 ? p.bulb2 : p.bulb);
  }
  // piano nobile: pointed windows behind a gilt balustrade
  const nw = o.windows ?? na, wy = y0 + h * 0.52, wh = h * 0.2, ww = Math.min(0.26, w / nw * 0.35);
  for (let i = 0; i < nw; i++) {
    const x = x0 - w / 2 + w * (i + 0.5) / nw;
    k.box(ww, wh, 0.02, [x, wy + wh / 2, z + 0.005], dark, { ground: false, shade: 0.02 });
    k.box(ww * 0.71, ww * 0.71, 0.02, [x, wy + wh, z + 0.005], dark, { rot: [0, 0, Math.PI / 4], ground: false, shade: 0.02 });
    k.box(ww * 0.6, wh * 0.7, 0.012, [x, wy + wh * 0.42, z + 0.012], i % 2 ? p.bulb2 : p.bulb, { glow: true });
    k.box(0.012, wh * 0.8, 0.02, [x, wy + wh * 0.45, z + 0.018], st, { ground: false });
    for (const s of [-1, 1]) k.box(0.03, wh + 0.08, 0.03, [x + s * (ww / 2 + 0.018), wy + wh / 2 + 0.02, z + 0.02], st, { ground: false });
    k.sphere(0.03, [x, wy + wh + ww * 0.55, z + 0.02], p.gold, { seg: 8, ground: false });
  }
  // balcony: a slab and a row of little balusters with a gilt rail
  k.box(w * 0.8, 0.035, 0.16, [x0, wy - 0.02, z + 0.08], st, { ground: false });
  const nb = Math.round(w * 0.8 / 0.07);
  for (let i = 0; i <= nb; i++) k.lathe([[0.001, 0], [0.012, 0.005], [0.008, 0.03], [0.016, 0.06], [0.008, 0.09], [0.012, 0.1], [0.001, 0.105]], [x0 - w * 0.4 + i * w * 0.8 / nb, wy, z + 0.14], st, { seg: 6, ground: false });
  k.box(w * 0.8 + 0.03, 0.02, 0.035, [x0, wy + 0.115, z + 0.14], p.gold, { ground: false });
  // cornice, dentils, merlons
  k.box(w + 0.1, 0.06, dp + 0.12, [x0, y0 + h + 0.03, z - dp / 2 + 0.05], st, { ground: false });
  const nd = Math.round(w / 0.09);
  for (let i = 0; i < nd; i++) k.box(0.04, 0.035, 0.03, [x0 - w / 2 + 0.045 + i * (w - 0.09) / (nd - 1), y0 + h - 0.02, z + 0.02], C(st).multiplyScalar(0.9), { ground: false });
  const nm = Math.max(4, Math.round(w / 0.32));
  for (let i = 0; i < nm; i++) {
    const x = x0 - w / 2 + w * (i + 0.5) / nm;
    k.box(0.12, 0.08, 0.08, [x, y0 + h + 0.1, z - dp / 2 + 0.02], tint(st, i + sd, 0.06), { ground: false });
    k.box(0.07, 0.06, 0.06, [x, y0 + h + 0.17, z - dp / 2 + 0.02], tint(st, i + sd + 2, 0.06), { ground: false });
    k.cone(0.03, 0.08, [x, y0 + h + 0.24, z - dp / 2 + 0.02], st, { seg: 4, ground: false });
  }
  if (o.campanile) {
    const cx = x0 + (o.campanile === 'left' ? -1 : 1) * (w / 2 - 0.22), cz = z - dp - 0.25, ch = h + 1.1;
    k.box(0.4, ch, 0.4, [cx, y0 + ch / 2, cz], tc, { shade: 0.08 });
    for (let j = 1; j < 6; j++) k.box(0.42, 0.025, 0.42, [cx, y0 + ch * j / 6, cz], st, { ground: false });
    k.box(0.46, 0.4, 0.46, [cx, y0 + ch + 0.2, cz], st, {});
    for (const s of [-1, 1]) k.box(0.1, 0.26, 0.47, [cx + s * 0.08, y0 + ch + 0.2, cz], dark, { ground: false });
    k.cone(0.3, 0.5, [cx, y0 + ch + 0.65, cz], tc, { seg: 4, rot: [0, Math.PI / 4, 0], ground: false });
    k.sphere(0.04, [cx, y0 + ch + 0.93, cz], p.gold, { seg: 8, ground: false });
    k.box(0.02, 0.12, 0.02, [cx, y0 + ch + 1.02, cz], p.gold, { ground: false });
  }
}

// Gondola mooring poles: striped, with gilt caps. at = [[x, z], ...], h tall.
export function bricole(k, p, at, h = 1.9, colors = null) {
  const [c1, c2] = colors ?? [p.cloth1, p.white];
  at.forEach(([x, z], i) => {
    const hh = h * (0.92 + 0.12 * (((i * 0.37) % 1)));
    k.cyl(0.035, 0.04, hh, [x, hh / 2, z], c2, { seg: 10 });
    for (let j = 0; j < 5; j++) k.cyl(0.037 - j * 0.0003, 0.037, hh * 0.09, [x, hh * (0.22 + j * 0.16), z], c1, { seg: 10, rot: [0, 0, 0.0], ground: false });
    k.sphere(0.05, [x, hh + 0.03, z], p.gold, { seg: 10, ground: false });
    k.cone(0.02, 0.07, [x, hh + 0.1, z], p.gold, { seg: 8, ground: false });
  });
}

// Gilt scrolls and a velvet band along a counter front (z of the face, from x0 to x1, at height y).
export function counterTrim(k, p, x0, x1, z, y = 0.82, n = null) {
  const w = x1 - x0, m = n ?? Math.max(4, Math.round(w / 0.32));
  k.box(w, 0.05, 0.012, [(x0 + x1) / 2, y + 0.07, z + 0.006], p.trim, { ground: false });
  k.box(w, 0.012, 0.016, [(x0 + x1) / 2, y + 0.1, z + 0.008], p.gold, { ground: false });
  for (let i = 0; i < m; i++) {
    const x = x0 + w * (i + 0.5) / m;
    for (const s of [-1, 1]) k.torus(0.05, 0.007, [x + s * 0.05, y, z + 0.012], p.gold, { arc: Math.PI, rot: [0, 0, s > 0 ? 0 : 0], seg: 10, tseg: 4, ground: false });
    k.sphere(0.014, [x, y + 0.005, z + 0.015], p.gold, { seg: 8, ground: false });
  }
}

// A small ringed-Saturn medallion facing +z (a glowing disc in a gilt ring, a tilted ring through it).
export function saturn(k, p, pos, s = 0.12) {
  const [x, y, z] = pos;
  k.cyl(s * 1.15, s * 1.15, 0.03, [x, y, z - 0.01], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
  k.cyl(s * 0.95, s * 0.95, 0.032, [x, y, z], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
  k.sphere(s * 0.45, [x, y, z + 0.02], p.bulb, { seg: 12, glow: true });
  k.torus(s * 0.75, s * 0.05, [x, y, z + 0.02], p.gold, { rot: [1.2, 0, 0.35], seg: 24, tseg: 4, ground: false });
}

// ---- Saturn Gardens: cypresses, urns, hedges, topiary, a pergola
export function cypress(k, p, x, z, h = 1.8, i = 0) {
  const g = tint(C(p.green).multiplyScalar(0.62), i, 0.16);
  k.cyl(0.03, 0.04, 0.25, [x, 0.125, z], p.wood, { seg: 6 });
  k.lathe([[0.001, 0], [0.16, 0.12], [0.2, 0.35], [0.18, 0.6], [0.12, 0.82], [0.05, 0.96], [0.001, 1]].map(([r, y]) => [r * h / 1.8, y * h]), [x, 0.18, z], g, { seg: 8 });
}
export function urn(k, p, x, y, z, s = 1, flowers = null, i = 0) {
  const st = stone(p);
  k.box(0.2 * s, 0.1 * s, 0.2 * s, [x, y + 0.05 * s, z], tint(st, i, 0.08), {});
  k.lathe([[0.04, 0], [0.05, 0.03], [0.035, 0.07], [0.09, 0.12], [0.12, 0.2], [0.11, 0.27], [0.13, 0.3], [0.001, 0.3]].map(([r, yy]) => [r * s, yy * s]), [x, y + 0.1 * s, z], tint(terracotta(p), i + 1, 0.1), { seg: 12 });
  k.torus(0.125 * s, 0.008 * s, [x, y + 0.36 * s, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 4, ground: false });
  k.sphere(0.12 * s, [x, y + 0.42 * s, z], C(p.green).multiplyScalar(0.8), { seg: 8, scale: [1, 0.6, 1] });
  const fl = flowers ?? [p.pink, p.cream, p.yellow];
  for (let j = 0; j < 6; j++) { const a = j * 1.05 + i; k.sphere(0.025 * s, [x + Math.cos(a) * 0.08 * s, y + 0.47 * s + (j % 2) * 0.02 * s, z + Math.sin(a) * 0.08 * s], fl[j % fl.length], { seg: 6, ground: false }); }
}
export function hedge(k, p, x0, x1, z, h = 0.7, d = 0.3, i = 0) {
  const n = Math.max(1, Math.round((x1 - x0) / 0.6));
  for (let j = 0; j < n; j++) k.box((x1 - x0) / n * 1.01, h * (0.97 + 0.06 * ((j * 0.37 + i) % 1)), d, [x0 + (x1 - x0) * (j + 0.5) / n, h / 2, z], tint(C(p.green).multiplyScalar(0.72), j + i, 0.14), { shade: 0.15 });
}
export function topiary(k, p, x, z, i = 0) {
  urn(k, p, x, 0, z, 1, [p.green], i);
  k.cyl(0.012, 0.012, 0.35, [x, 0.6, z], p.wood, { seg: 5 });
  k.sphere(0.17, [x, 0.85, z], tint(C(p.green).multiplyScalar(0.75), i, 0.12), { seg: 12 });
  k.sphere(0.1, [x, 1.1, z], tint(C(p.green).multiplyScalar(0.75), i + 1, 0.12), { seg: 10 });
}
// A pergola frame over the booth: slim columns at x = ±w/2 (front at z, back at z - d), beams, trellis, vines, wisteria.
export function pergola(k, p, o) {
  const w = o.w, z = o.z, d = o.d ?? 0.6, h = o.h ?? 2.3, hw = w / 2, st = stone(p), vine = C(p.green).multiplyScalar(0.7);
  for (const s of [-1, 1]) for (const zz of [z, z - d]) column(k, p, s * hw, zz, 0, h, 0.05, (s + 2) * 3 + (zz === z ? 0 : 1));
  const top = h + 0.03;
  for (const zz of [z, z - d]) { k.box(w + 0.3, 0.08, 0.08, [0, top + 0.04, zz], tint(st, zz * 9, 0.06), {}); k.box(w + 0.2, 0.012, 0.09, [0, top - 0.002, zz], p.gold, { ground: false }); }
  const nr = Math.max(5, Math.round(w / 0.3));
  for (let i = 0; i <= nr; i++) { const x = -hw - 0.1 + (w + 0.2) * i / nr; k.box(0.05, 0.06, d + 0.35, [x, top + 0.11, z - d / 2], tint(p.wood, i, 0.1), {}); }
  // vines along the front beam and down the columns, with wisteria clusters
  for (let i = 0; i < Math.round(w / 0.12); i++) { const x = -hw + w * (i + 0.5) / Math.round(w / 0.12); k.sphere(0.05 + 0.02 * ((i * 0.61) % 1), [x, top + 0.14 + 0.03 * Math.sin(i * 2.1), z + 0.02], tint(vine, i, 0.18), { seg: 6, ground: false }); }
  for (let i = 0; i < Math.round(w / 0.25); i++) {
    const x = -hw + 0.1 + (w - 0.2) * (i + 0.5) / Math.round(w / 0.25), l = 0.16 + 0.1 * ((i * 0.43) % 1);
    k.cone(0.035, l, [x, top - l / 2 - 0.02, z + 0.03], i % 3 ? (o.bloom ?? p.purple) : p.pink, { seg: 6, rot: [Math.PI, 0, 0], ground: false });
  }
  for (const s of [-1, 1]) for (let j = 0; j < 7; j++) k.sphere(0.04, [s * hw + Math.sin(j * 1.7) * 0.06, 0.4 + j * (h - 0.4) / 7, z + 0.05], tint(vine, j + s, 0.18), { seg: 6, ground: false });
  return top + 0.14;
}

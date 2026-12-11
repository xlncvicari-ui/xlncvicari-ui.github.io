// TITAN DECO: Venetian set pieces shared by the Titan booths (round six, the detail pass that brings every booth up to
// Meteor Blaster's level). Not a booth: helpers only. Everything here is static scenery built through the booth's kit, so
// it merges into the booth's one mesh (no extra draw calls) and adds NO colliders: it can never change how an item flies.
// Pieces: a row of palazzi with a campanile (the diorama that closes the view), a column-and-arch gate with a gilt mask
// keystone and a little ringed-Saturn crest, candle lanterns in gilt cages, carnival masks, striped mooring poles, a
// strip of dark lagoon with lamplight on it, velvet swags and rosettes for a counter front.
// Coordinates are booth-local (the player faces -z); facades face +z, toward the player.
import { THREE } from '../core/util.js';

const C = c => new THREE.Color(c);
// tint variation between repeated pieces (deterministic, so every build looks the same)
export const tint = (c, i, amt = 0.12) => C(c).multiplyScalar(1 - amt / 2 + amt * ((i * 0.618 + 0.21) % 1));
export const mix = (a, b, t) => C(a).lerp(C(b), t);
const NG = { ground: false };
const rotY = (o, [dx, dy, dz], ry) => { const c = Math.cos(ry), s = Math.sin(ry); return [o[0] + dx * c + dz * s, o[1] + dy, o[2] - dx * s + dz * c]; };

// the stucco colours of a Venetian street: terracotta, ochre, rose, cream, burnt orange
export const stucco = p => [mix(p.red, p.cream, 0.42), mix(p.yellow, p.cream, 0.28), mix(p.pink, p.cream, 0.3), mix(p.wall, p.yellow, 0.22), mix(p.red, p.yellow, 0.48)];
export const terracotta = p => mix(p.red, p.deck, 0.45);

// ---- a candle lantern in a gilt cage (s = scale; base at pos). hang: a chain going up this far.
export function lantern(k, p, pos, s = 1, hang = 0) {
  const [x, y, z] = pos;
  k.cyl(0.04 * s, 0.032 * s, 0.018 * s, [x, y + 0.009 * s, z], p.gold, { seg: 8, ...NG });
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.007 * s, 0.11 * s, 0.007 * s, [x + a * 0.03 * s, y + 0.072 * s, z + b * 0.03 * s], p.gold, NG);
  k.box(0.054 * s, 0.096 * s, 0.054 * s, [x, y + 0.07 * s, z], p.bulb, { glow: true, ...NG });          // the lit glass
  k.cone(0.012 * s, 0.03 * s, [x, y + 0.07 * s, z], p.bulb2, { glow: true, seg: 6, ...NG });          // the flame
  k.cone(0.058 * s, 0.05 * s, [x, y + 0.15 * s, z], p.trim, { seg: 4, rot: [0, Math.PI / 4, 0], ...NG });
  k.sphere(0.012 * s, [x, y + 0.18 * s, z], p.gold, { seg: 6, ...NG });
  if (hang > 0) k.cyl(0.004, 0.004, hang, [x, y + 0.18 * s + hang / 2, z], p.dark, { seg: 4, ...NG });
}

// ---- a carnival half-mask facing +z (turned by ry round y), with a gold brow and a plume
export function mask(k, p, pos, s = 1, col = p.white, { ry = 0, plume = true, trim = p.gold } = {}) {
  const at = d => rotY(pos, d.map(v => v * s), ry);
  k.sphere(0.1 * s, at([0, 0, 0]), col, { scale: [1.25, 0.62, 0.42], seg: 16, rot: [0, ry, 0], ...NG });
  for (const e of [-1, 1]) {
    k.sphere(0.026 * s, at([e * 0.046, 0.006, 0.03]), p.dark, { scale: [1.5, 0.8, 0.6], seg: 8, rot: [0, ry, e * 0.25], ...NG });
    k.torus(0.03 * s, 0.005 * s, at([e * 0.046, 0.006, 0.034]), trim, { scale: [1.35, 0.85, 1], seg: 12, tseg: 3, rot: [0, ry, 0], ...NG });
  }
  k.torus(0.11 * s, 0.007 * s, at([0, 0.004, 0.018]), trim, { arc: Math.PI, scale: [1.12, 0.52, 1], seg: 16, tseg: 3, rot: [0, ry, 0], ...NG });
  k.cone(0.016 * s, 0.05 * s, at([0, -0.02, 0.045]), col, { seg: 6, rot: [Math.PI - 0.5, ry, 0], ...NG });
  if (plume) [[p.cloth1, -0.35, 0.3], [p.cream, -0.6, 0.26], [trim, -0.85, 0.2]].forEach(([c, a, L], i) =>
    k.cone(0.022 * s, L * s, at([0.08 + i * 0.02, 0.05 + L * 0.4, -0.01 - i * 0.005]), c, { seg: 5, rot: [0, ry, a], ...NG }));
}

// ---- a striped mooring pole (palo) with a gilt knob; base at pos
export function pole(k, p, pos, h = 1.6, cols = [p.cloth1, p.white], r = 0.04) {
  const [x, y, z] = pos, n = Math.max(3, Math.round(h / 0.22));
  for (let i = 0; i < n; i++) k.cyl(r * 0.96, r, h / n + 0.001, [x, y + h / n * (i + 0.5), z], cols[i % cols.length], { seg: 10, ...NG });
  k.cyl(r * 1.25, r * 1.25, 0.03, [x, y + h * 0.62, z], p.gold, { seg: 10, ...NG });
  k.sphere(r * 1.35, [x, y + h + r, z], p.gold, { seg: 10, ...NG });
}

// ---- a column on a plinth with a gilt capital (base at y, shaft up to y + h)
export function column(k, p, x, y, z, h, r = 0.07, shaft = null) {
  const st = p.cream, sh = shaft ?? mix(p.wall, p.cream, 0.5);
  k.box(r * 2.7, 0.14, r * 2.7, [x, y + 0.07, z], mix(p.stone ?? p.metal, p.cream, 0.4), {});
  k.torus(r * 1.1, r * 0.22, [x, y + 0.17, z], st, { rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 5 });
  k.cyl(r * 0.86, r, h - 0.36, [x, y + 0.18 + (h - 0.36) / 2, z], sh, { seg: 14 });
  k.torus(r * 0.92, 0.008, [x, y + 0.18 + (h - 0.36) * 0.33, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 3, ...NG });
  const cy = y + h - 0.18;
  k.torus(r * 0.92, r * 0.16, [x, cy, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 4, ...NG });
  k.cyl(r * 1.35, r * 0.9, 0.1, [x, cy + 0.06, z], st, { seg: 14, ...NG });
  for (const s of [-1, 1]) k.torus(0.026, 0.008, [x + s * r * 1.05, cy + 0.06, z + r * 0.8], p.gold, { seg: 12, tseg: 3, ...NG });   // volutes
  k.box(r * 2.7, 0.07, r * 2.7, [x, y + h - 0.035, z], st, NG);
}

// ---- the gate over a booth: two columns, a shallow arch with a gilt edge and a mask keystone, a cornice, a ringed-
// Saturn crest between two urns, hanging lanterns and velvet drapes tied back on the columns. w: column spacing.
export function archGate(k, p, { w, z, y0 = 0.1, h = 2.0, r = 0.07, rise = 0.32, lanterns = true, drapes = true, crest = true, keyMask = true } = {}) {
  const hw = w / 2, tc = terracotta(p);
  for (const s of [-1, 1]) column(k, p, s * hw, y0, z, h, r);
  const sy = h + y0;                                                    // the spring line
  // the arch: a flattened half torus (terracotta), its gilt inner edge, voussoir joints
  k.torus(hw, 0.055, [0, sy, z], tc, { arc: Math.PI, scale: [1, rise / hw, 1], seg: 28, tseg: 6, ...NG });
  k.torus(hw - 0.05, 0.012, [0, sy, z + 0.03], p.gold, { arc: Math.PI, scale: [1, (rise - 0.04) / (hw - 0.05), 1], seg: 28, tseg: 3, ...NG });
  for (let i = 1; i < 9; i++) {
    const a = Math.PI * i / 9, x = Math.cos(a) * hw, y = sy + Math.sin(a) * rise;
    k.box(0.012, 0.11, 0.115, [x, y, z], p.cream, { rot: [0, 0, Math.atan2(Math.cos(a) * rise, Math.sin(a) * hw)], ...NG });
  }
  // cornice on top
  const ty = sy + rise + 0.1;
  k.box(w + r * 3.2, 0.07, r * 2.6, [0, ty, z], p.cream, NG);
  k.box(w + r * 2.6, 0.04, 0.02, [0, ty - 0.06, z + r * 1.2], p.trim, NG);
  k.box(w + r * 3.4, 0.018, r * 2.8, [0, ty + 0.05, z], p.gold, NG);
  // gilt brackets from the arch up to the cornice, and an urn over each column
  for (const s of [-1, 1]) {
    for (const f of [0.45, 0.8]) { const ya = sy + rise * Math.sqrt(1 - f * f); k.box(0.022, ty - ya, 0.035, [s * hw * f, (ty + ya) / 2, z], p.gold, NG); }
    // an urn finial over each column
    k.lathe([[0.0, 0], [0.05, 0.01], [0.03, 0.05], [0.07, 0.12], [0.04, 0.2], [0.02, 0.22], [0.0, 0.25]], [s * hw, ty + 0.06, z], p.gold, { seg: 12, ...NG });
  }
  if (keyMask) {
    k.box(0.12, 0.16, 0.13, [0, sy + rise + 0.0, z], p.cream, NG);
    mask(k, p, [0, sy + rise, z + 0.08], 0.75, p.white, { plume: false });
  }
  if (crest) {
    // a little ringed Saturn in gilt on a velvet plinth: the world's emblem
    const cy = ty + 0.28;
    k.box(0.26, 0.08, 0.1, [0, ty + 0.09, z], p.trim, NG);
    k.sphere(0.11, [0, cy, z], p.gold, { seg: 18, ...NG });
    k.torus(0.18, 0.012, [0, cy, z], p.bulb2, { rot: [Math.PI / 2 - 0.35, 0, 0.25], seg: 32, tseg: 3, glow: true, ...NG });
    k.torus(0.155, 0.006, [0, cy, z], p.gold, { rot: [Math.PI / 2 - 0.35, 0, 0.25], seg: 32, tseg: 3, ...NG });
    for (const s of [-1, 1]) k.cone(0.02, 0.1, [s * 0.11, ty + 0.18, z], p.gold, { seg: 6, rot: [0, 0, s * 0.3], ...NG });
  }
  if (lanterns) for (const s of [-1, 1]) {
    const x = s * hw * 0.8, top = sy + 0.6 * rise;
    lantern(k, p, [x, top - 0.42, z], 1.0, 0.42 - 0.18);
  }
  if (drapes) for (const s of [-1, 1]) {
    // a velvet curtain from under the cornice down the column, gathered with a gold tie and tassel, and a swag at the top
    const x = s * (hw - r * 0.2), zf = z + r * 1.4, yb = y0 + h * 0.3, y1 = ty - 0.06;
    k.box(0.09, y1 - yb, 0.02, [x, (yb + y1) / 2, zf], p.cloth1, NG);
    k.cone(0.07, 0.3, [x, yb - 0.12, zf], p.cloth1, { seg: 4, scale: [1, 1, 0.25], ...NG });
    k.torus(0.05, 0.012, [x, yb, zf], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 12, tseg: 3, ...NG });
    k.cone(0.03, 0.12, [x, yb - 0.09, zf + 0.03], p.gold, { seg: 6, ...NG });
    k.torus(0.22, 0.03, [x - s * 0.22, y1, zf], p.cloth1, { arc: Math.PI, rot: [0, 0, Math.PI], scale: [1, 0.55, 1], seg: 14, tseg: 4, ...NG });

  }
}

// ---- one palazzo facade between x0 and x1, front face at z (body goes back from there), i = seed
function palazzo(k, p, x0, x1, z, h, i, { lit = 0.3, balcony = true, chimney = true, altana = false, minY = 0 } = {}) {
  const W = x1 - x0, xc = (x0 + x1) / 2, col = tint(stucco(p)[i % 5], i, 0.1), stone = mix(p.cream, p.wall, 0.4), D = 0.14;
  k.box(W, h, D, [xc, h / 2, z - D / 2], col, { shade: 0.12 });
  k.box(W + 0.02, 0.34, D + 0.03, [xc, 0.17, z - D / 2 + 0.015], stone, { shade: 0.1 });         // Istrian stone base
  k.box(W + 0.06, 0.07, D + 0.1, [xc, h + 0.035, z - D / 2 + 0.03], stone, {});                   // cornice
  k.box(W + 0.02, 0.05, D * 0.7, [xc, h + 0.09, z - D / 2], terracotta(p), {});                  // roof tiles' edge
  const floors = Math.max(1, Math.floor((h - 0.55) / 0.72)), n = Math.max(1, Math.floor(W / 0.3));
  for (let f = 0; f < floors; f++) {
    const fy = 0.55 + f * 0.72, wh = f === 1 ? 0.36 : 0.28;
    if (fy + wh < minY) continue;                                                                 // hidden behind something
    if (f > 0) k.box(W, 0.03, 0.025, [xc, fy - 0.12, z + 0.012], stone, NG);                     // string course
    for (let j = 0; j < n; j++) {
      const wx = x0 + W * (j + 0.5) / n, sd = (i * 7 + f * 3 + j * 5) % 10, on = sd < lit * 10, ww = 0.11;
      k.box(ww + 0.04, wh + 0.04, 0.012, [wx, fy + wh / 2, z + 0.004], stone, NG);                 // frame
      k.cyl(ww / 2 + 0.02, ww / 2 + 0.02, 0.012, [wx, fy + wh, z + 0.004], stone, { rot: [Math.PI / 2, 0, 0], seg: 8, ...NG });
      k.cone(0.02, 0.06, [wx, fy + wh + ww / 2 + 0.035, z + 0.004], stone, { seg: 4, ...NG });   // the ogee point
      k.box(ww, wh, 0.012, [wx, fy + wh / 2, z + 0.009], on ? p.bulb : p.dark, { glow: on, ...NG });
      k.cyl(ww / 2, ww / 2, 0.012, [wx, fy + wh, z + 0.009], on ? p.bulb2 : p.dark, { rot: [Math.PI / 2, 0, 0], seg: 8, glow: on, ...NG });
      k.box(ww + 0.06, 0.018, 0.04, [wx, fy - 0.01, z + 0.02], stone, NG);                        // sill
      if (!on && (sd & 1)) for (const s of [-1, 1]) k.box(ww / 2 + 0.01, wh, 0.01, [wx + s * (ww / 2 + 0.035), fy + wh / 2, z + 0.008], p.green, NG);   // shutters
    }
    if (f === 1 && balcony && W > 0.6) {
      const bw = Math.min(W - 0.2, 0.75);
      k.box(bw, 0.03, 0.14, [xc, fy - 0.03, z + 0.07], stone, NG);
      k.box(bw, 0.02, 0.02, [xc, fy + 0.17, z + 0.13], stone, NG);
      for (let b = 0; b <= 8; b++) k.cyl(0.008, 0.012, 0.17, [xc - bw / 2 + bw * b / 8, fy + 0.07, z + 0.13], stone, { seg: 5, ...NG });
      k.box(bw * 0.8, 0.22, 0.006, [xc, fy + 0.03, z + 0.142], (i & 1) ? p.cloth1 : p.purple, NG);  // a hung carpet
    }
  }
  if (chimney) {
    const cx = x0 + W * (0.25 + (i % 3) * 0.25);
    k.lathe([[0.035, 0], [0.035, 0.22], [0.08, 0.34], [0.085, 0.4], [0.0, 0.41]], [cx, h + 0.08, z - 0.08], terracotta(p), { seg: 10, ...NG });
  }
  if (altana) {
    // a wooden roof terrace on stilts
    for (const s of [-1, 1]) for (const dz of [0, -0.1]) k.box(0.02, 0.3, 0.02, [xc + s * W * 0.3, h + 0.24, z - 0.03 + dz], p.wood, NG);
    k.box(W * 0.64, 0.02, 0.14, [xc, h + 0.38, z - 0.08], p.wood, NG);
    k.box(W * 0.64, 0.02, 0.01, [xc, h + 0.52, z - 0.01], p.wood, NG);
    for (let b = 0; b <= 6; b++) k.box(0.01, 0.14, 0.01, [xc - W * 0.32 + W * 0.64 * b / 6, h + 0.45, z - 0.01], p.wood, NG);
  }
}

// ---- a campanile: brick shaft, white stone belfry with arches, a pyramid roof and a gold angel-ball
export function campanile(k, p, x, z, h = 3.6, s = 0.34) {
  const brick = mix(p.red, p.deck, 0.3), stone = mix(p.cream, p.wall, 0.3), b = h - 0.9;
  k.box(s, b, s, [x, b / 2, z], brick, { shade: 0.15 });
  for (const yy of [b * 0.35, b * 0.7]) k.box(s + 0.02, 0.03, s + 0.02, [x, yy, z], stone, NG);
  for (const dx of [-1, 0, 1]) k.box(0.025, b - 0.4, 0.01, [x + dx * s * 0.3, b / 2 + 0.1, z + s / 2 + 0.004], mix(brick, p.dark, 0.15), NG);   // pilaster strips
  k.box(s + 0.04, 0.05, s + 0.04, [x, b + 0.025, z], stone, NG);
  k.box(s, 0.42, s, [x, b + 0.26, z], stone, NG);
  for (const dx of [-1, 1]) k.box(0.07, 0.26, 0.012, [x + dx * s * 0.2, b + 0.25, z + s / 2 + 0.002], p.dark, NG);
  k.sphere(0.04, [x, b + 0.22, z + s / 2 - 0.02], p.gold, { seg: 8, ...NG });                     // the bell
  k.box(s + 0.06, 0.05, s + 0.06, [x, b + 0.5, z], stone, NG);
  k.cone(s * 0.74, 0.5, [x, b + 0.78, z], mix(p.green, p.teal, 0.4), { seg: 4, rot: [0, Math.PI / 4, 0], ...NG });
  k.sphere(0.04, [x, b + 1.06, z], p.gold, { seg: 10, ...NG });
  k.cyl(0.006, 0.006, 0.12, [x, b + 1.14, z], p.gold, { seg: 4, ...NG });
}

// ---- a street of palazzi across x0..x1, fronts at z, heights between hMin and hMax; tower: x of a campanile or null
export function palazzi(k, p, { x0, x1, z, hMin = 2.2, hMax = 3.0, seed = 0, tower = null, lit = 0.3, minY = 0 } = {}) {
  let x = x0, i = seed;
  while (x < x1 - 0.2) {
    const W = Math.min(x1 - x, 0.75 + ((i * 0.37) % 1) * 0.45), wEnd = x1 - (x + W) < 0.35 ? x1 - x : W;
    const h = hMin + (hMax - hMin) * ((i * 0.53 + 0.3) % 1);
    palazzo(k, p, x, x + wEnd, z - ((i % 2) * 0.05), h, i, { lit, minY, balcony: minY < 1.2, altana: i % 4 === 2, chimney: i % 3 !== 1 });
    x += wEnd; i++;
  }
  if (tower != null) campanile(k, p, tower, z - 0.32, hMax + 1.0);
}

// ---- a strip of dark lagoon along x0..x1 between z0 (near) and z1 (far), with lamplight ripples and a stone edge
export function lagoon(k, p, game, { x0, x1, z0, z1, y = 0.105 } = {}) {
  const water = game.theme?.water ?? p.dark, W = x1 - x0, xc = (x0 + x1) / 2, d = z0 - z1;
  k.box(W, 0.01, d, [xc, y, (z0 + z1) / 2], water, { shade: 0, ...NG });
  k.box(W, 0.03, 0.08, [xc, y + 0.01, z0 + 0.04], mix(p.cream, p.wall, 0.4), NG);
  for (let i = 0; i < Math.round(W * 4); i++) {
    const xx = x0 + 0.1 + ((i * 0.618) % 1) * (W - 0.2), zz = z1 + 0.05 + ((i * 0.377) % 1) * (d - 0.1);
    k.box(0.1 + (i % 3) * 0.05, 0.003, 0.01, [xx, y + 0.007, zz], i % 3 ? p.bulb2 : p.teal, { glow: i % 3 !== 0, shade: 0, ...NG });
  }
}

// ---- velvet swags and gilt rosettes along a counter front (from x = -w/2 to w/2, at height y, front face z)
export function counterSwags(k, p, { w, y = 0.86, z = -0.428, n = null } = {}) {
  const N = n ?? Math.max(3, Math.round(w / 0.42)), step = w / N;
  for (let i = 0; i <= N; i++) {
    const x = -w / 2 + i * step;
    k.sphere(0.026, [x, y + 0.01, z + 0.006], p.gold, { scale: [1, 1, 0.5], seg: 10, ...NG });
    k.cone(0.014, 0.06, [x, y - 0.05, z + 0.006], p.gold, { seg: 6, rot: [Math.PI, 0, 0], ...NG });
    if (i < N) k.torus(step / 2, 0.016, [x + step / 2, y + 0.01, z], tint(p.cloth1, i, 0.1), { arc: Math.PI, rot: [0, 0, Math.PI], scale: [1, 0.32, 1], seg: 14, tseg: 4, ...NG });
  }
}

// a gilt sparkle where points land: the booths' small hit flourish (does nothing in the headless sim)
export const gild = (booth, pos, k = 0.5) => { if (pos) booth.game.fx?.burst?.('sparkle', pos, '#ffd27a', k); };

// ---- the usual dressing for a booth in a standard stall: palazzi (and a campanile) behind the back wall, the gate over
// the targets, velvet swags on the counter. Anything a booth wants different it passes in.
export function stall(booth, { gate = true, gateZ = -1.3, gateH = 1.95, gateIn = 0.14, swags = true, back = true, tower = 1,
  hMin = 2.4, hMax = 3.3, seed = 0, lit = 0.3, backZ = null } = {}) {
  const k = booth.kit, p = booth.pal, o = booth.shell || booth.info.shell || {}, W = o.w || 3, D = o.d || 5, hw = W / 2;
  if (back) palazzi(k, p, { x0: -hw, x1: hw, z: backZ ?? -D - 0.2, hMin, hMax, seed, lit, tower: tower ? tower * (hw - 0.25) : null });
  if (gate) archGate(k, p, { w: W - 2 * gateIn, z: gateZ, h: gateH, rise: Math.min(0.42, W * 0.1) });
  if (swags && o.counter !== false) counterSwags(k, p, { w: W - 0.3 });
}

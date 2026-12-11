// Mars Art Deco scenery pieces for booth dioramas (round six detail pass). Not a booth: helpers that add static,
// merged, collider-free parts through a booth's kit, in the Mars palette: layered canyon strata, mesas and spires,
// dunes, chrome pylons with stepped tops, gold sunburst fans, chevron trim, stepped towers with teal glass.
// Every function takes the booth's kit and palette and only calls kit shape methods without `collide`, so nothing
// here can touch the game's physics. Tint variation comes from a small seeded hash, so repeated pieces never look stamped.
import { THREE } from '../core/util.js';

const C = c => new THREE.Color(c);
const hash = (a, b = 0) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
export const tint = (c, i, amt = 0.1) => C(c).multiplyScalar(1 - amt / 2 + amt * hash(i, 3.1));
const NC = { ground: true };

// A canyon wall: columns of stacked strata, stepped like a mesa, along x from x0 to x1 at depth z (its front face).
// h: base height, var: how much column heights vary.
export function canyonWall(k, p, { x0 = -2, x1 = 2, z = -5, h = 2.4, depth = 0.4, cols = 0, var: hv = 0.45, seed = 1 } = {}) {
  const sand = p.sand ?? p.floor, stone = p.stone ?? p.wood;
  const strata = [stone, p.red, sand, p.deck ?? stone, stone];
  const n = cols || Math.max(4, Math.round((x1 - x0) / 0.42)), cw = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + cw * (i + 0.5), hh = h + Math.sin(i * 1.7 + seed) * hv + ((i + seed) % 3) * 0.16;
    for (let j = 0; j < 5; j++) {
      const off = (j % 2) * 0.05 + hash(i, j + seed) * 0.04;
      k.box(cw * 1.04, hh / 5, depth + (j % 2) * 0.08, [x, hh / 10 + j * hh / 5, z - depth / 2 - off], tint(strata[(i + j + seed) % 5], i * 7 + j, 0.14), { shade: 0.08 });
    }
    if (hash(i, seed) > 0.55) k.box(cw * 0.7, 0.14, depth * 0.7, [x + (hash(i, 9) - 0.5) * 0.1, hh + 0.07, z - depth / 2 - 0.03], tint(sand, i, 0.1), { shade: 0.05 });
  }
}

// A rock spire with banded strata and a flat cap.
export function spire(k, p, [x, z], h = 2.4, r = 0.22, seed = 1) {
  const sand = p.sand ?? p.floor, stone = p.stone ?? p.wood;
  k.cyl(r * 0.78, r, h, [x, h / 2, z], tint(stone, seed, 0.12), { seg: 6 });
  for (const f of [0.32, 0.6]) k.cyl(r * (0.95 - f * 0.25), r * (0.98 - f * 0.25), 0.1, [x, h * f, z], tint(p.red, seed + f * 10, 0.1), { seg: 6 });
  k.cyl(r * 0.6, r * 0.8, 0.22, [x, h + 0.11, z], tint(sand, seed + 5, 0.1), { seg: 6 });
}

// Low dunes on the floor: [[x, z, r], ...]
export function dunes(k, p, list, y = 0.04) {
  const sand = p.sand ?? p.floor;
  list.forEach(([x, z, r], i) => k.sphere(r, [x, y, z], tint(sand, i + 11, 0.08), { scale: [1.5, 0.3, 1], seg: 12, shade: 0.1 }));
}

// A little stepped Deco tower (skyline piece) with teal glass slit windows that glow.
export function stepTower(k, p, [x, z], h = 1.6, w = 0.36, seed = 1) {
  const tiers = 3;
  let y = 0;
  for (let t = 0; t < tiers; t++) {
    const th = h * [0.55, 0.28, 0.17][t], tw = w * (1 - t * 0.24);
    k.box(tw, th, tw, [x, y + th / 2, z], tint(t % 2 ? p.cream : p.wall, seed + t, 0.06), { shade: 0.12 });
    k.box(tw + 0.02, 0.025, tw + 0.02, [x, y + th, z], p.gold, {});
    if (t < 2) for (const s of [-0.25, 0, 0.25]) k.box(0.025, th * 0.6, 0.01, [x + s * tw, y + th * 0.5, z + tw / 2 + 0.004], p.teal, { glow: t === 0 && s === 0, ground: false });
    y += th;
  }
  k.cyl(0.004, 0.012, 0.3, [x, y + 0.15, z], p.metal, { seg: 5 });
  k.sphere(0.02, [x, y + 0.31, z], p.bulb2, { glow: true, seg: 6 });
}

// A chrome pylon with gold bands and a stepped top (ground at y0).
export function pylon(k, p, [x, z], h = 2.3, w = 0.14, y0 = 0) {
  k.box(w, h, w, [x, y0 + h / 2, z], p.white, { shade: 0.1 });
  for (let j = 0; j < 4; j++) k.box(w + 0.012, 0.03, w + 0.012, [x, y0 + h * (0.2 + j * 0.2), z], p.gold, {});
  for (let j = 0; j < 3; j++) k.box(w + 0.06 - j * 0.05, 0.08, w + 0.06 - j * 0.05, [x, y0 + h + 0.04 + j * 0.08, z], j % 2 ? p.gold : p.trim, {});
  k.box(w + 0.1, 0.06, w + 0.1, [x, y0 + 0.03, z], p.trim, {});
  // a teal glass fin on the face toward the player
  k.box(w * 0.3, h * 0.5, 0.012, [x, y0 + h * 0.55, z + w / 2 + 0.007], p.teal, { glow: true, ground: false });
}

// A gold sunburst fan (half disc of rays) centred at (x, y, z), radius r, facing +z.
export function sunburst(k, p, [x, y, z], r = 0.6, rays = 15, hub = true) {
  for (let i = 0; i < rays; i++) {
    const a = Math.PI * (i + 0.5) / rays, len = r * (i % 2 ? 0.78 : 1);
    k.box(0.035 * r / 0.6, len, 0.02, [x + Math.cos(a) * (0.16 * r / 0.6 + len / 2), y + Math.sin(a) * (0.16 * r / 0.6 + len / 2), z], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  if (hub) {
    k.cyl(0.17 * r / 0.6, 0.17 * r / 0.6, 0.04, [x, y, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
    k.cyl(0.11 * r / 0.6, 0.11 * r / 0.6, 0.05, [x, y, z + 0.005], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false, glow: true });
  }
}

// The whole gate: two pylons at ±hx, a crossbeam at height h and a sunburst on top.
export function gate(k, p, { hx = 1.8, z = -1.2, h = 2.3, r = 0.55, y0 = 0, beam = true } = {}) {
  for (const s of [-1, 1]) pylon(k, p, [s * hx, z], h, 0.14, y0);
  if (beam) {
    k.box(2 * hx, 0.07, 0.1, [0, y0 + h + 0.06, z], p.trim, {});
    k.box(2 * hx, 0.025, 0.11, [0, y0 + h + 0.02, z], p.gold, {});
    for (let i = 1; i < Math.round(hx * 4); i++) { const x = -hx + i * (2 * hx) / Math.round(hx * 4); k.sphere(0.018, [x, y0 + h - 0.01, z + 0.05], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 }); }
  }
  sunburst(k, p, [0, y0 + h + 0.1, z], r);
}

// Gold chevrons along a front face (pairs of slanted bars), centred, n of them across width w.
export function chevrons(k, p, { w = 3, y = 0.8, z = -0.445, n = 0, color } = {}) {
  const m = n || Math.max(3, Math.round(w / 0.5));
  for (let i = 0; i < m; i++) for (const s of [-1, 1]) k.box(0.13, 0.025, 0.01, [-w / 2 + (i + 0.5) * w / m + s * 0.045, y, z], color ?? p.gold, { rot: [0, 0, s * 0.6], ground: false });
}

// A Deco floor plate: dark terrazzo with gold inlay lines and a fan at one end. Visual only, a hair above y0.
export function floorPlate(k, p, { w = 2, d = 2, x = 0, z = 0, y0 = 0 } = {}) {
  k.box(w, 0.012, d, [x, y0 + 0.006, z], tint(p.dark, 2, 0.05), { ground: false, shade: 0 });
  k.box(w - 0.12, 0.004, 0.02, [x, y0 + 0.014, z - d / 2 + 0.06], p.gold, { ground: false });
  k.box(w - 0.12, 0.004, 0.02, [x, y0 + 0.014, z + d / 2 - 0.06], p.gold, { ground: false });
  for (const s of [-1, 1]) k.box(0.02, 0.004, d - 0.12, [x + s * (w / 2 - 0.06), y0 + 0.014, z], p.gold, { ground: false });
}

// A wall sconce: a little gold fan with a glowing frosted shade.
export function sconce(k, p, [x, y, z], face = 1) {
  k.box(0.08, 0.16, 0.03, [x, y, z], p.gold, { ground: false });
  k.cyl(0.035, 0.05, 0.1, [x, y + 0.05, z + face * 0.04], p.bulb2, { glow: true, seg: 10, ground: false });
}

// A small Mars moon on a brass stem (background ornament).
export function moonStem(k, p, [x, y, z], r = 0.12) {
  k.sphere(r, [x, y, z], p.cream, { seg: 14, ground: false, shade: 0.1 });
  k.sphere(r * 0.3, [x + r * 0.5, y + r * 0.3, z + r * 0.75], p.metal, { seg: 8, ground: false, scale: [1, 1, 0.4] });
  k.cyl(0.01, 0.014, y - r, [x, (y - r) / 2, z], p.gold, { seg: 6 });
  k.cyl(0.08, 0.1, 0.05, [x, 0.025, z], p.trim, { seg: 10 });
}

// Europa scenery kit (round six, 2026-12-11): the pieces Europa's booths build their little worlds from. Not a booth
// (index.js never loads it by id). Everything here is static, drawn through the booth's kit (merged into one mesh), and
// never adds a collider: it is looked at, never played on.
// The language: torii-like gates of pale timber with dark caps, paper and stone lanterns, raked sand, ice crystals and
// ice cliffs, bamboo, snowy pines, steaming pools, a tea pavilion. Calm: few big shapes, soft tints, a little glow.
import { THREE } from '../core/util.js';

export const C = c => new THREE.Color(c);
export const tint = (c, f) => C(c).multiplyScalar(f);
// a small seeded random (same scenery every build)
export const rand = seed => { let s = (seed >>> 0) || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

// ---- a torii-like gate: two timber posts on stone feet, a tie beam, a top beam whose ends sweep up, a plaque in the
// middle, a straw rope with paper streamers and two paper lanterns hanging from the tie beam.
// o: { x, z, w (between posts), h (top of the posts), post (radius), lanterns, rope, plaque, glowPlaque }
export function torii(k, p, o) {
  const { x = 0, z, w, h = 2.4, post = 0.06, lanterns = true, rope = true, plaque = true } = o;
  const wood = p.wood, dark = p.dark, hw = w / 2;
  for (const s of [-1, 1]) {
    const px = x + s * hw;
    k.cyl(post * 1.7, post * 2, 0.14, [px, 0.07, z], tint(p.stone, 0.95 + s * 0.03), { seg: 8 });
    k.cyl(post * 1.35, post * 1.45, 0.06, [px, 0.17, z], dark, { seg: 10 });
    k.cyl(post * 0.9, post, h - 0.2, [px, 0.2 + (h - 0.2) / 2, z], tint(wood, 0.97 + s * 0.02), { seg: 10, shade: 0.12 });
    for (const y of [0.55, h - 0.62]) k.cyl(post * 1.06, post * 1.06, 0.035, [px, y, z], p.trim, { seg: 10 });
  }
  // nuki (tie beam), poking out past the posts with wedges
  const ny = h - 0.42;
  k.box(w + 0.34, 0.085, 0.07, [x, ny, z], tint(wood, 0.92), { shade: 0.1, ground: false });
  for (const s of [-1, 1]) k.box(0.05, 0.1, 0.09, [x + s * (hw + post + 0.03), ny, z], dark, { ground: false });
  // shimaki + kasagi: the top beam in segments that sweep up at the ends
  const n = 9, L = w + 0.62;
  for (let i = 0; i < n; i++) {
    const t0 = i / n - 0.5, t1 = (i + 1) / n - 0.5, y0 = h + 0.02 + t0 * t0 * 0.34, y1 = h + 0.02 + t1 * t1 * 0.34, x0 = x + t0 * L, x1 = x + t1 * L;
    const len = Math.hypot(x1 - x0, y1 - y0) * 1.02, a = Math.atan2(y1 - y0, x1 - x0), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    k.box(len, 0.07, 0.1, [mx, my, z], tint(wood, 0.9), { rot: [0, 0, a], ground: false, shade: 0 });
    k.box(len, 0.06, 0.14, [mx, my + 0.065, z], dark, { rot: [0, 0, a], ground: false, shade: 0 });
  }
  if (plaque) {
    k.box(0.06, ny - 0.04 - (h - 0.02), 0.05, [x, (ny + h) / 2, z], tint(wood, 0.9), { ground: false });
    k.box(0.26, 0.3, 0.035, [x, (ny + h) / 2 + 0.01, z + 0.01], dark, { ground: false });
    k.box(0.21, 0.25, 0.04, [x, (ny + h) / 2 + 0.01, z + 0.012], p.cream, { ground: false });
    k.sphere(0.028, [x, (ny + h) / 2 + 0.01, z + 0.035], p.gold, { seg: 8, ground: false, scale: [1, 1, 0.4] });
  }
  if (rope) {
    // a sagging straw rope just under the tie beam, with zigzag paper streamers
    const ry = ny - 0.09, segs = 10;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs, y0 = ry - Math.sin(t0 * Math.PI) * 0.12, y1 = ry - Math.sin(t1 * Math.PI) * 0.12;
      const x0 = x - hw + post + t0 * (w - 2 * post), x1 = x - hw + post + t1 * (w - 2 * post);
      k.cyl(0.018, 0.018, Math.hypot(x1 - x0, y1 - y0) * 1.05, [(x0 + x1) / 2, (y0 + y1) / 2, z + 0.02], tint(p.cream, 0.88), { rot: [0, 0, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2], seg: 6, ground: false });
    }
    for (const t of [0.25, 0.5, 0.75]) {
      const sx = x - hw + post + t * (w - 2 * post), sy = ry - Math.sin(t * Math.PI) * 0.12 - 0.03;
      for (let j = 0; j < 3; j++) k.box(0.035, 0.045, 0.004, [sx + (j % 2 ? 0.012 : -0.012), sy - j * 0.042, z + 0.03], p.white, { rot: [0, 0, j % 2 ? 0.35 : -0.35], ground: false, shade: 0 });
    }
  }
  if (lanterns) for (const s of [-1, 1]) {
    const lx = x + s * (hw - 0.28);
    k.cyl(0.004, 0.004, 0.16, [lx, ny - 0.12, z + 0.03], dark, { seg: 4, ground: false });
    paperLantern(k, p, lx, ny - 0.33, z + 0.03, 0.85);
  }
}

// ---- a round paper lantern (glowing body, dark caps, ribs)
export function paperLantern(k, p, x, y, z, s = 1, color = null) {
  k.sphere(0.085 * s, [x, y, z], color ?? p.bulb2, { glow: true, seg: 12, scale: [1, 1.25, 1] });
  for (const dy of [-1, 1]) k.cyl(0.05 * s, 0.05 * s, 0.025 * s, [x, y + dy * 0.105 * s, z], p.dark, { seg: 10, ground: false });
  k.torus(0.087 * s, 0.003, [x, y, z], tint(p.bulb, 0.85), { rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 3, ground: false });
}

// ---- a stone lantern (toro): foot, pillar, platform, a glowing fire box, a wide roof, a jewel on top
export function stoneLantern(k, p, x, z, s = 1, y0 = 0.1) {
  const st = p.stone, t = 0.94 + ((x * 3.7 + z * 1.3) % 0.1 + 0.1) % 0.1;
  let y = y0;
  k.cyl(0.13 * s, 0.15 * s, 0.07 * s, [x, y + 0.035 * s, z], tint(st, t), { seg: 6 }); y += 0.07 * s;
  k.cyl(0.05 * s, 0.06 * s, 0.32 * s, [x, y + 0.16 * s, z], tint(st, t * 1.03), { seg: 8 }); y += 0.32 * s;
  k.cyl(0.12 * s, 0.09 * s, 0.06 * s, [x, y + 0.03 * s, z], tint(st, t * 0.97), { seg: 6 }); y += 0.06 * s;
  k.box(0.13 * s, 0.12 * s, 0.13 * s, [x, y + 0.06 * s, z], p.bulb, { glow: true });
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.025 * s, 0.13 * s, 0.025 * s, [x + a * 0.07 * s, y + 0.065 * s, z + b * 0.07 * s], tint(st, t), {});
  y += 0.13 * s;
  k.cone(0.2 * s, 0.13 * s, [x, y + 0.065 * s, z], tint(st, t * 0.92), { seg: 6 });
  k.cyl(0.21 * s, 0.2 * s, 0.02 * s, [x, y + 0.005 * s, z], tint(st, t * 0.88), { seg: 6 });
  k.sphere(0.035 * s, [x, y + 0.15 * s, z], tint(st, t), { seg: 8, scale: [1, 1.3, 1] });
}

// ---- bamboo: n stalks with darker node rings and a few flat leaves at the tops
export function bamboo(k, p, x, z, n = 4, h = 1.8, seed = 1) {
  const r = rand(seed), g = p.green;
  for (let i = 0; i < n; i++) {
    const bx = x + (r() - 0.5) * 0.22, bz = z + (r() - 0.5) * 0.22, hh = h * (0.75 + r() * 0.4), rr = 0.016 + r() * 0.008, tt = 0.88 + r() * 0.16;
    k.cyl(rr * 0.85, rr, hh, [bx, 0.1 + hh / 2, bz], tint(g, tt), { seg: 6, shade: 0.12 });
    for (let y = 0.35; y < hh - 0.1; y += 0.32 + r() * 0.08) k.cyl(rr * 1.18, rr * 1.18, 0.014, [bx, 0.1 + y, bz], tint(g, tt * 0.78), { seg: 6, ground: false });
    for (let j = 0; j < 3; j++) {
      const a = r() * Math.PI * 2, ly = 0.1 + hh * (0.72 + j * 0.1);
      k.cone(0.018, 0.2, [bx + Math.cos(a) * 0.08, ly, bz + Math.sin(a) * 0.08], tint(g, tt * 1.05), { seg: 3, rot: [0, -a, -Math.PI / 2 - 0.35], scale: [1, 1, 0.25], ground: false, shade: 0 });
    }
  }
}

// ---- an ice crystal cluster: hexagonal prisms with pointed tips, leaning out from a common foot
export function iceCrystal(k, p, x, y, z, h = 0.6, seed = 1, glowOne = false) {
  const r = rand(seed), cols = [p.ice, p.glass, p.snow, p.ice];
  const n = 3 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const hh = h * (i === 0 ? 1 : 0.45 + r() * 0.45), rr = hh * (0.11 + r() * 0.04), a = r() * Math.PI * 2, lean = i === 0 ? 0.06 : 0.25 + r() * 0.35;
    const rot = [lean * Math.sin(a), 0, -lean * Math.cos(a)], d = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...rot));
    const dx = d.x, dy = d.y, dz = d.z;
    const c = tint(cols[i % cols.length], 0.95 + r() * 0.08), gl = glowOne && i === 0;
    k.cyl(rr, rr * 1.05, hh, [x + dx * hh / 2, y + dy * hh / 2, z + dz * hh / 2], c, { seg: 6, rot, ground: false, shade: 0.05, glow: gl });
    k.cone(rr, rr * 2.2, [x + dx * (hh + rr * 1.1), y + dy * (hh + rr * 1.1), z + dz * (hh + rr * 1.1)], tint(c, 1.04), { seg: 6, rot, ground: false, shade: 0, glow: gl });
  }
}

// ---- a snowy pine, shaped like a garden pine: a leaning trunk and flat cloud pads with snow on top
export function pine(k, p, x, z, h = 1.6, seed = 1) {
  const r = rand(seed), lean = (r() - 0.5) * 0.3;
  k.cyl(0.035, 0.06, h * 0.75, [x + Math.sin(lean) * h * 0.37, 0.1 + h * 0.37, z], tint(p.wood, 0.62), { seg: 6, rot: [0, 0, -lean] });
  const pads = 3 + Math.floor(r() * 2);
  for (let i = 0; i < pads; i++) {
    const t = 0.45 + i / pads * 0.55, px = x + Math.sin(lean) * h * t + (i % 2 ? 1 : -1) * (0.12 + r() * 0.12), py = 0.1 + h * t, pz = z + (r() - 0.5) * 0.2, s = 0.26 - i * 0.035 + r() * 0.04;
    k.sphere(s, [px, py, pz], tint(p.green, 0.55 + r() * 0.1), { seg: 9, scale: [1.3, 0.38, 1.1], shade: 0.1 });
    k.sphere(s * 0.85, [px, py + s * 0.16, pz], p.snow, { seg: 9, scale: [1.3, 0.2, 1.1], shade: 0, ground: false });
  }
}

// ---- raked sand: a bed with parallel ridges, and rocks with rings raked round them
// rocks: [[x, z, r], ...]
export function rakedSand(k, p, cx, cz, w, d, rocks = [], y = 0.1) {
  const sand = p.sand;
  k.box(w, 0.03, d, [cx, y + 0.015, cz], sand, { shade: 0, ground: false });
  for (let zz = cz - d / 2 + 0.06; zz < cz + d / 2 - 0.03; zz += 0.07) {
    // ridges stop at the rocks' rings
    let segs = [[cx - w / 2 + 0.03, cx + w / 2 - 0.03]];
    for (const [rx, rz, rr] of rocks) {
      const R = rr * 2.1; if (Math.abs(zz - rz) >= R) continue;
      const hw = Math.sqrt(R * R - (zz - rz) ** 2), out = [];
      for (const [a, b] of segs) { if (rx - hw > a) out.push([a, Math.min(b, rx - hw)]); if (rx + hw < b) out.push([Math.max(a, rx + hw), b]); }
      segs = out;
    }
    for (const [a, b] of segs) if (b - a > 0.05) k.box(b - a, 0.008, 0.014, [(a + b) / 2, y + 0.033, zz], tint(sand, 0.9), { ground: false, shade: 0 });
  }
  for (const [rx, rz, rr] of rocks) {
    for (const m of [1.4, 1.75, 2.1]) k.torus(rr * m, 0.006, [rx, y + 0.032, rz], tint(sand, 0.9), { rot: [Math.PI / 2, 0, 0], seg: 28, tseg: 3, ground: false });
    k.sphere(rr, [rx, y + rr * 0.35, rz], tint(p.stone, 0.85 + ((rx * 9) % 0.1 + 0.1) % 0.1), { seg: 10, scale: [1.2, 0.75, 1], shade: 0.15 });
    k.sphere(rr * 0.5, [rx - rr * 0.2, y + rr * 0.8, rz + rr * 0.1], tint(p.green, 0.6), { seg: 8, scale: [1.2, 0.3, 1], ground: false });   // moss
  }
}

// ---- a steaming pool: a ring of stones round warm blue water, steam puffs rising
export function steamPool(k, p, x, z, r = 0.4, seed = 1) {
  const q = rand(seed), n = Math.max(8, Math.round(r * 22));
  k.cyl(r, r, 0.03, [x, 0.13, z], C(p.teal).lerp(C(p.glass), 0.45), { seg: 24, shade: 0, ground: false });
  k.cyl(r * 0.6, r * 0.6, 0.032, [x, 0.131, z], C(p.teal).lerp(C(p.white), 0.55), { seg: 20, shade: 0, ground: false });
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + q() * 0.2, s = 0.06 + q() * 0.04;
    k.sphere(s, [x + Math.cos(a) * (r + 0.02), 0.13, z + Math.sin(a) * (r + 0.02)], tint(p.stone, 0.82 + q() * 0.2), { seg: 7, scale: [1.2, 0.7, 1], shade: 0.1 });
  }
  for (let i = 0; i < 5; i++) {
    const a = q() * 6.28, d = q() * r * 0.6, y = 0.3 + i * 0.16;
    k.sphere(0.07 + i * 0.02, [x + Math.cos(a) * d, y, z + Math.sin(a) * d], tint(p.snow, 0.98), { seg: 8, scale: [1.3, 0.7, 1.3], shade: 0, ground: false });
  }
}

// ---- a small tea pavilion: a raised floor, four posts, paper walls lit from inside, a sweeping two-tier roof
export function pavilion(k, p, x, z, s = 1, yaw = 0) {
  const R = (lx, lz) => [x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
  const W = 0.9 * s, D = 0.7 * s, H = 0.75 * s;
  const at = (lx, y, lz) => { const [a, b] = R(lx, lz); return [a, y, b]; };
  k.box(W + 0.12, 0.12 * s, D + 0.12, at(0, 0.16 * s, 0), tint(p.stone, 0.95), { rot: [0, yaw, 0] });
  k.box(W, 0.04 * s, D, at(0, 0.24 * s, 0), p.wood, { rot: [0, yaw, 0] });
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.cyl(0.025 * s, 0.025 * s, H, at(a * W / 2, 0.26 * s + H / 2, b * D / 2), tint(p.wood, 0.85), { seg: 6 });
  // paper walls on three sides (glowing softly), lattice bars over them
  k.box(W - 0.04, H * 0.8, 0.012, at(0, 0.26 * s + H * 0.45, -D / 2 + 0.01), p.bulb2, { glow: true, rot: [0, yaw, 0] });
  for (const sd of [-1, 1]) k.box(0.012, H * 0.8, D - 0.04, at(sd * (W / 2 - 0.01), 0.26 * s + H * 0.45, 0), p.bulb2, { glow: true, rot: [0, yaw, 0] });
  for (let i = 1; i < 4; i++) k.box(0.012, H * 0.8, 0.016, at(-W / 2 + W * i / 4, 0.26 * s + H * 0.45, -D / 2 + 0.02), p.dark, { rot: [0, yaw, 0] });
  k.box(W - 0.04, 0.012, 0.016, at(0, 0.26 * s + H * 0.55, -D / 2 + 0.02), p.dark, { rot: [0, yaw, 0] });
  // roof: two tiers of sloped planes, eaves curling up, a ridge
  const ry = 0.26 * s + H;
  for (const [tier, sc] of [[0, 1], [1, 0.62]]) {
    const y = ry + tier * 0.22 * s, rw = (W + 0.4 * s) * sc, rd = (D + 0.4 * s) * sc;
    for (const sd of [-1, 1]) k.box(rw, 0.03 * s, rd * 0.56, at(0, y + 0.07 * s, sd * rd * 0.24), tint(p.dark, 1.15 - tier * 0.1), { rot: [sd * 0.42, yaw, 0], ground: false, shade: 0.05 });
    for (const sd of [-1, 1]) k.box(0.05 * s, 0.05 * s, 0.05 * s, at(sd * rw / 2, y + 0.02 * s, rd * 0.48), p.gold, { ground: false });
  }
  k.box((W + 0.4 * s) * 0.66, 0.04 * s, 0.05 * s, at(0, ry + 0.38 * s, 0), p.dark, { rot: [0, yaw, 0], ground: false });
  paperLantern(k, p, ...at(W / 2 + 0.02, ry - 0.12 * s, D / 2 + 0.02), 0.6 * s);
}

// ---- ice cliffs closing the view: stepped columns of ice in banded tints, snow on every top, crystals at the foot.
// o: { x0, x1, z (front face), h (average height), seed, depth }
export function iceCliffs(k, p, o) {
  const { x0, x1, z, h = 2.2, seed = 1, depth = 0.5 } = o, r = rand(seed);
  const bands = [p.ice, p.glass, p.snow, C(p.ice).lerp(C(p.teal), 0.25), p.glass];
  const n = Math.max(4, Math.round((x1 - x0) / 0.38)), cw = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const cx = x0 + cw * (i + 0.5), hh = h * (0.7 + 0.4 * Math.abs(Math.sin(i * 1.9 + seed)) + r() * 0.15), dz = (i % 2) * 0.08 + r() * 0.06;
    const layers = 4;
    for (let j = 0; j < layers; j++) k.box(cw * (1.02 - j * 0.04), hh / layers, depth - j * 0.04, [cx, 0.05 + hh / layers * (j + 0.5), z - depth / 2 - dz], tint(bands[(i + j) % bands.length], 0.92 + 0.08 * ((i + j) % 2)), { shade: 0.06 });
    k.box(cw * 0.92, 0.06, depth * 0.8, [cx, 0.08 + hh, z - depth / 2 - dz], p.snow, { shade: 0, ground: false });
    if (i % 2 === 0) k.cone(cw * 0.4, 0.25 + r() * 0.25, [cx + (r() - 0.5) * cw * 0.3, 0.08 + hh + 0.15, z - depth / 2 - dz], tint(p.ice, 1.02), { seg: 6, ground: false, shade: 0 });
  }
}

// ---- a rope of small beads (a calm trim line) from a to b
export function beadLine(k, p, a, b, n, colors) {
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    k.sphere(0.012, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], colors[i % colors.length], { seg: 6, ground: false, shade: 0 });
  }
}

// ---- a wind chime: a small roof, five tubes, a paper tail
export function chime(k, p, x, y, z) {
  k.cone(0.06, 0.04, [x, y, z], p.dark, { seg: 6, ground: false });
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; k.cyl(0.004, 0.004, 0.08 + (i % 3) * 0.025, [x + Math.cos(a) * 0.035, y - 0.07 - (i % 3) * 0.012, z + Math.sin(a) * 0.035], p.metal, { seg: 4, ground: false }); }
  k.box(0.035, 0.09, 0.003, [x, y - 0.2, z], p.cream, { ground: false, shade: 0 });
}

// ---- the stand-in for a booth's back: a low stone wall with a timber cap, bamboo or pines behind, ice cliffs far back.
// o: { x0, x1, z, seed, wall: true, cliffs: true, h }
export function backdrop(k, p, o) {
  const { x0, x1, z, seed = 1, wall = true, cliffs = true, h = 2.2 } = o, r = rand(seed);
  if (wall) {
    // a low wall of dressed stones with a timber cap
    const n = Math.round((x1 - x0) / 0.3), sw = (x1 - x0) / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) k.box(sw * 0.96, 0.17, 0.2, [x0 + sw * (i + 0.5 + (j ? 0.25 : 0) % 1), 0.1 + 0.085 + j * 0.175, z], tint(p.stone, 0.88 + r() * 0.16), { shade: 0.12 });
    k.box(x1 - x0 + 0.06, 0.04, 0.26, [(x0 + x1) / 2, 0.47, z], p.wood, { shade: 0.05 });
    k.box(x1 - x0 + 0.1, 0.035, 0.3, [(x0 + x1) / 2, 0.505, z], p.dark, { shade: 0, ground: false });
  }
  if (cliffs) iceCliffs(k, p, { x0: x0 - 0.1, x1: x1 + 0.1, z: z - 0.9, h, seed });
}

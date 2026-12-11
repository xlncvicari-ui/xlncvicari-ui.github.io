// Europa's zen look for booths (round six detail pass, 2026-12-11): a torii-like timber gate with hanging paper lanterns,
// a raked-sand garden with mossy rocks, bamboo groves, a bamboo fence with a round paper window painted like Jupiter,
// stone lanterns, ice-crystal clusters, stepping stones and a wave-and-rope trim for table fronts.
// Static scenery only: everything goes through the booth's kit (merged, one draw call) and nothing here has a collider,
// so no booth's play changes. Used by the Europa booths that call it; each picks its own pieces and places them.
import { THREE, rng } from '../core/util.js';

const C = c => new THREE.Color(c);
const hex = (c, f) => C(c).multiplyScalar(f).getHex();

export class ZenDecor {
  constructor(booth, seed = 1) {
    this.k = booth.kit; this.p = booth.pal; this.r = rng(seed);
    const p = this.p;
    this.sand = p.sand ?? p.cream; this.stone = p.stone ?? p.metal; this.ice = p.ice ?? p.glass; this.snow = p.snow ?? p.white;
    this.timber = C(p.red).lerp(C(p.wood), 0.42).getHex();          // a soft vermilion, not a loud red
    this.straw = C(p.cream).lerp(C(p.yellow), 0.35).getHex();
    this.cane = C(p.green).lerp(C(p.yellow), 0.25).getHex();
  }
  tint(c, a = 0.08) { return C(c).multiplyScalar(1 - a + this.r() * a * 2); }

  // a paper lantern: glowing body with ribs, dark caps, a short tassel
  paperLantern(x, y, z, s = 1, col = null) {
    const k = this.k, p = this.p, r = 0.085 * s;
    k.sphere(r, [x, y, z], col ?? p.bulb2, { glow: true, seg: 12, scale: [1, 1.3, 1], ground: false });
    for (const a of [-0.75, -0.35, 0.05, 0.45]) k.torus(r * Math.cos(a) * 1.03, 0.0025 * s, [x, y + Math.sin(a) * r * 1.3, z], hex(p.wood, 0.7), { rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 3, ground: false, shade: 0 });
    for (const sy of [-1, 1]) k.cyl(r * 0.5, r * 0.55, 0.02 * s, [x, y + sy * r * 1.25, z], p.dark, { seg: 10, ground: false });
    k.cyl(0.002, 0.002, 0.05 * s, [x, y - r * 1.25 - 0.03 * s, z], p.dark, { seg: 3, ground: false });
    k.cone(0.012 * s, 0.05 * s, [x, y - r * 1.25 - 0.07 * s, z], p.accent, { seg: 6, rot: [Math.PI, 0, 0], ground: false });
  }

  // the gate over the booth: posts on dark stone feet, the tie beam, the upswept top beam, a glowing name plaque,
  // a straw rope with paper zigzags, and two paper lanterns hanging from the tie beam
  gate({ z, x = 1.1, h = 2.35, lanterns = true, rope = true }) {
    const k = this.k, p = this.p, t = this.timber, dk = p.dark;
    for (const s of [-1, 1]) {
      k.cyl(0.06, 0.072, h, [s * x, h / 2, z], this.tint(t, 0.04), { seg: 12 });
      k.cyl(0.085, 0.095, 0.2, [s * x, 0.1, z], dk, { seg: 12 });
      k.cyl(0.09, 0.09, 0.025, [s * x, 0.21, z], hex(dk, 1.4), { seg: 12 });
      k.box(0.14, 0.14, 0.14, [s * x, 0.035, z], this.stone, { rot: [0, Math.PI / 4, 0] });
      k.torus(0.066, 0.008, [s * x, h - 0.62, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 3 });   // a brass band
    }
    const ny = h - 0.42, W = 2 * x;
    k.box(W + 0.34, 0.075, 0.065, [0, ny, z], t, {});
    for (const s of [-1, 1]) k.box(0.04, 0.085, 0.08, [s * (x + 0.08), ny, z], hex(t, 0.8), {});   // wedges through the posts
    k.box(W + 0.42, 0.085, 0.1, [0, h - 0.02, z], t, {});                                         // shimaki
    k.box(W + 0.2, 0.065, 0.16, [0, h + 0.055, z], dk, {});                                        // kasagi, centre
    for (const s of [-1, 1]) {
      const a = 0.17, L = 0.42;
      k.box(L, 0.065, 0.16, [s * (W / 2 + 0.1 + Math.cos(a) * L / 2), h + 0.055 + Math.sin(a) * L / 2, z], dk, { rot: [0, 0, s * a] });
      k.box(L, 0.02, 0.17, [s * (W / 2 + 0.1 + Math.cos(a) * L / 2), h + 0.095 + Math.sin(a) * L / 2, z], hex(dk, 1.5), { rot: [0, 0, s * a] });
    }
    k.box(W + 0.2, 0.02, 0.17, [0, h + 0.095, z], hex(dk, 1.5), {});
    // the plaque between the beams
    k.box(0.07, 0.34, 0.05, [0, (ny + h) / 2, z], t, {});
    k.box(0.24, 0.3, 0.035, [0, (ny + h) / 2, z + 0.035], dk, {});
    k.box(0.18, 0.24, 0.01, [0, (ny + h) / 2, z + 0.054], p.bulb2, { glow: true, ground: false });
    k.box(0.26, 0.02, 0.04, [0, (ny + h) / 2 + 0.16, z + 0.035], p.gold, {});
    k.box(0.26, 0.02, 0.04, [0, (ny + h) / 2 - 0.16, z + 0.035], p.gold, {});
    if (rope) {
      // a straw rope that sags under the tie beam, paper zigzags hanging from it
      const n = 14, y0 = ny - 0.06, sag = 0.09, x0 = -x + 0.08;
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const u = i / n, px = x0 + u * (2 * x - 0.16), py = y0 - Math.sin(u * Math.PI) * sag;
        if (prev) {
          const dx = px - prev[0], dy = py - prev[1];
          k.cyl(0.016, 0.016, Math.hypot(dx, dy) + 0.01, [(px + prev[0]) / 2, (py + prev[1]) / 2, z + 0.02], this.tint(this.straw), { seg: 6, rot: [0, 0, Math.atan2(dy, dx) - Math.PI / 2], ground: false });
        }
        prev = [px, py];
      }
      for (const u of [0.22, 0.5, 0.78]) {
        const px = x0 + u * (2 * x - 0.16), py = y0 - Math.sin(u * Math.PI) * sag - 0.02;
        for (let j = 0; j < 4; j++) k.box(0.045, 0.05, 0.004, [px + (j % 2 ? 0.012 : -0.012), py - 0.03 - j * 0.045, z + 0.022], p.white, { rot: [0, 0, (j % 2 ? 1 : -1) * 0.35], ground: false, shade: 0 });
      }
    }
    if (lanterns) for (const s of [-1, 1]) {
      const lx = s * x * 0.62;
      k.cyl(0.003, 0.003, 0.2, [lx, ny - 0.14, z], p.dark, { seg: 3, ground: false });
      this.paperLantern(lx, ny - 0.36, z, 1.05);
    }
  }

  // raked sand: a low bed with parallel rake lines, mossy rocks with rake rings round them
  garden({ x0, x1, z0, z1, rocks = [] }) {
    const k = this.k, p = this.p, w = x1 - x0, d = z0 - z1, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    k.box(w, 0.03, d, [cx, 0.115, cz], this.sand, { ground: false, shade: 0 });
    k.box(w + 0.04, 0.05, 0.05, [cx, 0.13, z0], hex(this.stone, 1.05), {});
    for (let z = z0 - 0.06; z > z1 + 0.03; z -= 0.055) k.box(w - 0.06, 0.006, 0.012, [cx, 0.133, z], hex(this.sand, 0.88), { ground: false, shade: 0 });
    for (const [x, z, r] of rocks) this.rock(x, z, r, true);
  }
  rock(x, z, r, rings = false) {
    const k = this.k, p = this.p;
    k.sphere(r, [x, 0.12 + r * 0.3, z], this.tint(this.stone, 0.1), { seg: 12, scale: [1.25, 0.8 + this.r() * 0.25, 1] });
    k.sphere(r * 0.6, [x + r * 0.35, 0.12 + r * 0.2, z + r * 0.2], this.tint(hex(this.stone, 0.9), 0.08), { seg: 9, scale: [1.2, 0.7, 1] });
    k.sphere(r * 0.7, [x - r * 0.1, 0.12 + r * 0.95, z], C(p.green).lerp(C(this.stone), 0.35), { seg: 10, scale: [1.3, 0.28, 1.1], ground: false });
    if (rings) for (const f of [1.55, 1.85, 2.15]) k.torus(r * f, 0.006, [x, 0.134, z], hex(this.sand, 0.86), { rot: [Math.PI / 2, 0, 0], seg: 28, tseg: 3, ground: false, shade: 0 });
  }

  // a clump of bamboo: stalks with nodes and leaf sprays at the top, each a little different
  bamboo(x, z, { n = 5, h = 2.6, spread = 0.16 } = {}) {
    const k = this.k, p = this.p;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + this.r(), d = spread * (0.3 + 0.7 * this.r()), bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
      const hh = h * (0.75 + 0.3 * this.r()), r = 0.017 + this.r() * 0.008, lean = (this.r() - 0.5) * 0.08, col = this.tint(this.cane, 0.1);
      k.cyl(r * 0.85, r, hh, [bx + Math.sin(lean) * hh / 2, hh / 2, bz], col, { seg: 6, rot: [0, 0, -lean] });
      for (let y = 0.28 + this.r() * 0.1; y < hh - 0.1; y += 0.3 + this.r() * 0.06) k.cyl(r * 1.2, r * 1.2, 0.014, [bx + Math.sin(lean) * y, y, bz], hex(this.cane, 0.82), { seg: 6, rot: [0, 0, -lean] });
      const tx = bx + Math.sin(lean) * hh, ty = hh;
      for (let j = 0; j < 5; j++) {
        const b = j * 1.3 + this.r(), L = 0.16 + this.r() * 0.08;
        k.box(L, 0.004, 0.03, [tx + Math.cos(b) * L * 0.45, ty - 0.04 - j * 0.07, bz + Math.sin(b) * L * 0.45], this.tint(C(p.green).lerp(C(p.dark), 0.1), 0.12), { rot: [0, -b, -0.35 - this.r() * 0.3], ground: false });
      }
    }
  }

  // a bamboo fence across the back, its slats tied to two rails, with a round paper window painted like Jupiter
  fence({ z, x0, x1, h = 1.15, moon = true, mx = 0, my = null, mr = 0.34, snowTop = false }) {
    const k = this.k, p = this.p, cx = (x0 + x1) / 2, w = x1 - x0;
    for (let x = x0 + 0.03; x < x1; x += 0.05) {
      const hh = h * (0.97 + this.r() * 0.05);
      k.cyl(0.021, 0.022, hh, [x, 0.11 + hh / 2, z], this.tint(this.cane, 0.12), { seg: 6 });
    }
    for (const y of [0.35, h - 0.15]) {
      k.cyl(0.024, 0.024, w + 0.06, [cx, 0.11 + y, z + 0.035], hex(this.cane, 0.85), { seg: 6, rot: [0, 0, Math.PI / 2] });
      for (let x = x0 + 0.2; x < x1 - 0.1; x += 0.4) k.box(0.03, 0.05, 0.06, [x, 0.11 + y, z + 0.035], p.dark, { ground: false });
    }
    for (const x of [x0, x1]) k.cyl(0.035, 0.04, h + 0.2, [x, 0.11 + (h + 0.2) / 2, z + 0.01], p.wood, { seg: 8 });
    if (snowTop) for (let x = x0 + 0.12; x < x1 - 0.05; x += 0.22) k.sphere(0.09 + this.r() * 0.03, [x, 0.13 + h, z], this.snow, { seg: 8, scale: [1.5, 0.45, 0.8], ground: false, shade: 0 });
    if (!moon) return;
    const Y = my ?? 0.11 + h * 0.55;
    k.torus(mr, 0.03, [mx, Y, z + 0.06], p.wood, { seg: 32, tseg: 6 });
    k.cyl(mr, mr, 0.01, [mx, Y, z + 0.05], C(p.bulb2).lerp(C(p.cream), 0.4), { rot: [Math.PI / 2, 0, 0], seg: 32, glow: true, ground: false });
    // Jupiter's belts and its red spot, softly painted on the paper
    for (const [f, hh, c] of [[0.42, 0.11, 0.35], [0.12, 0.08, 0.22], [-0.2, 0.12, 0.4], [-0.55, 0.07, 0.25]]) {
      const yy = f * mr, cw = 2 * Math.sqrt(Math.max(0, mr * mr - yy * yy)) * 0.96;
      k.box(cw, hh * mr, 0.004, [mx, Y + yy, z + 0.057], C(p.bulb2).lerp(C(p.accent), c), { glow: true, ground: false });
    }
    k.sphere(mr * 0.13, [mx + mr * 0.3, Y - 0.2 * mr, z + 0.06], C(p.accent).lerp(C(p.red), 0.4), { glow: true, seg: 10, scale: [1.5, 0.8, 0.2], ground: false });
  }

  // a stone lantern: hex foot, post, a platform, a firebox with glowing windows, an upswept roof and a jewel on top
  toro(x, z, s = 1, snowCap = false) {
    const k = this.k, p = this.p, st = this.stone, Y = y => 0.11 + y * s;
    k.cyl(0.13 * s, 0.15 * s, 0.06 * s, [x, Y(0.03), z], st, { seg: 6 });
    k.cyl(0.09 * s, 0.11 * s, 0.05 * s, [x, Y(0.085), z], hex(st, 1.05), { seg: 6 });
    k.cyl(0.045 * s, 0.055 * s, 0.42 * s, [x, Y(0.32), z], st, { seg: 8 });
    for (const y of [0.2, 0.42]) k.cyl(0.058 * s, 0.058 * s, 0.015 * s, [x, Y(y), z], hex(st, 0.85), { seg: 8 });
    k.cyl(0.13 * s, 0.1 * s, 0.06 * s, [x, Y(0.56), z], st, { seg: 6 });
    k.box(0.12 * s, 0.13 * s, 0.12 * s, [x, Y(0.655), z], p.bulb, { glow: true });
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.03 * s, 0.14 * s, 0.03 * s, [x + dx * 0.065 * s, Y(0.655), z + dz * 0.065 * s], st, {});
    k.cone(0.19 * s, 0.11 * s, [x, Y(0.775), z], hex(st, 0.95), { seg: 6 });
    k.cyl(0.19 * s, 0.19 * s, 0.02 * s, [x, Y(0.725), z], hex(st, 0.88), { seg: 6 });
    k.sphere(0.035 * s, [x, Y(0.86), z], st, { seg: 8, scale: [1, 1.2, 1] });
    k.cone(0.015 * s, 0.04 * s, [x, Y(0.905), z], st, { seg: 6 });
    if (snowCap) k.sphere(0.15 * s, [x, Y(0.8), z], this.snow, { seg: 10, scale: [1, 0.28, 1], ground: false, shade: 0 });
  }

  // a cluster of ice crystals: hex prisms with pointed tips, leaning out; the smallest glows softly
  crystals(x, z, s = 1) {
    const k = this.k, p = this.p;
    const n = 4 + Math.floor(this.r() * 2);
    for (let i = 0; i < n; i++) {
      const a = i * 2.1 + this.r(), lean = i ? 0.25 + this.r() * 0.35 : 0.05, h = (i ? 0.18 + this.r() * 0.2 : 0.42) * s, r = (i ? 0.025 : 0.04) * s;
      const ox = Math.cos(a) * 0.05 * s * (i ? 1 : 0), oz = Math.sin(a) * 0.05 * s * (i ? 1 : 0);
      const rot = [Math.sin(a) * lean, 0, -Math.cos(a) * lean];
      const up = new THREE.Vector3(0, 1, 0).applyEuler(new THREE.Euler(...rot));
      const col = i === n - 1 ? C(this.ice).lerp(C(p.teal), 0.35) : this.tint(this.ice, 0.05);
      const glow = i === n - 1;
      k.cyl(r, r, h, [x + ox + up.x * h / 2, 0.11 + up.y * h / 2, z + oz + up.z * h / 2], col, { seg: 6, rot, glow });
      k.cone(r, r * 2.2, [x + ox + up.x * (h + r * 1.1), 0.11 + up.y * (h + r * 1.1), z + oz + up.z * (h + r * 1.1)], col, { seg: 6, rot, glow });
    }
  }

  stepStones(list) { for (const [x, z, r] of list) this.k.cyl(r, r * 1.08, 0.03, [x, 0.125, z], this.tint(this.stone, 0.1), { seg: 10, scale: [1, 1, 0.8 + this.r() * 0.3] }); }

  // a front trim: a straw rope with paper zigzags over a row of wave arcs (seigaiha)
  trim({ y, z, x0, x1, waves = true, rope = true, apron = true }) {
    const k = this.k, p = this.p, w = x1 - x0, cx = (x0 + x1) / 2;
    if (apron) k.box(w, 0.11, 0.015, [cx, y - 0.06, z - 0.01], hex(p.wood, 0.78), {});   // a skirt board the waves sit on
    if (waves) {
      const n = Math.max(4, Math.round(w / 0.1)), dx = w / n;
      for (let i = 0; i < n; i++) for (const [rr, c] of [[0.045, p.trim], [0.028, p.cloth1]]) k.torus(rr * dx / 0.1, 0.005, [x0 + dx * (i + 0.5), y - 0.08, z], c, { arc: Math.PI, seg: 10, tseg: 3, ground: false, shade: 0 });
    }
    if (rope) {
      k.cyl(0.012, 0.012, w, [cx, y, z + 0.004], this.straw, { seg: 6, rot: [0, 0, Math.PI / 2], ground: false });
      for (let x = x0 + 0.15; x < x1 - 0.1; x += Math.max(0.3, w / 5)) for (let j = 0; j < 3; j++) k.box(0.03, 0.035, 0.003, [x + (j % 2 ? 0.008 : -0.008), y - 0.03 - j * 0.03, z + 0.012], p.white, { rot: [0, 0, (j % 2 ? 1 : -1) * 0.35], ground: false, shade: 0 });
    }
  }

  // the usual back for a small zen booth: gate, raked garden with rocks, a fence with the Jupiter window, bamboo in the
  // back corners, a stone lantern and crystals. Every piece can be moved or switched off per booth.
  zenBack({ w = 2.4, d = 2.2, gate = {}, rocks = [[-0.55, -1.72, 0.13], [0.42, -1.62, 0.09]], groves = [[-1.0, -1.95], [1.0, -1.95]],
    toro = [0.78, -1.75, 1.0], crystals = [[-0.82, -1.42, 1], [0.55, -1.98, 0.8]], moon = {}, gardenZ0 = -1.38 } = {}) {
    const hw = w / 2 - 0.05, back = -d + 0.08;
    if (gate) this.gate({ z: -1.25, x: hw - 0.12, h: 2.35, ...gate });
    this.garden({ x0: -hw, x1: hw, z0: gardenZ0, z1: back + 0.06, rocks });
    if (moon) this.fence({ z: back, x0: -hw, x1: hw, h: 1.2, my: 0.92, mr: 0.36, ...moon });
    for (const [x, z, n, h] of groves) this.bamboo(x, z, { n: n ?? 5, h: h ?? 2.7 });
    if (toro) this.toro(toro[0], toro[1], toro[2], toro[3]);
    for (const [x, z, s] of crystals) this.crystals(x, z, s);
  }

  // a little hanging bell (fu-rin) on a short bracket
  windBell(x, y, z) {
    const k = this.k, p = this.p;
    k.cyl(0.003, 0.003, 0.08, [x, y + 0.04, z], p.dark, { seg: 3, ground: false });
    k.lathe([[0.001, 0.05], [0.02, 0.045], [0.03, 0.015], [0.032, 0]], [x, y - 0.05, z], C(p.glass).lerp(C(p.teal), 0.3), { seg: 12, ground: false });
    k.box(0.025, 0.07, 0.002, [x, y - 0.1, z], p.cream, { ground: false, shade: 0 });
  }
}

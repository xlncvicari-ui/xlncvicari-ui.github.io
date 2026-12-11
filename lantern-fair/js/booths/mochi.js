// MOCHI POUND: a wooden mortar (an usu) on a straw mat in the snow, a ball of warm rice dough inside, and a big wooden
// mallet (a kine) standing in front of you. Across the mortar kneels Momo, a round little snow-spirit in a teal
// headband: between your strikes it dips its mitten hands into the mortar and turns the dough, then pulls them clear.
// Pick up the mallet (one hand, or slide your other hand onto the handle for a steadier two-handed swing) and Momo
// counts you in with four soft claps; then strike the dough on every beat of the song, just as its hands come away.
// Real-life trick (mochitsuki): the pounder and the turner share one rhythm. You don't watch the hands, you keep the beat:
// lift on the off-beat, let the mallet fall on the beat, and the hands are always clear. Swing from the shoulders and
// let the mallet's weight do it; the turner trusts you to never come down early.
// Here: a strike is the mallet's flat face coming down onto the dough (at least 1 m/s) inside the mortar. It is matched
// to the nearest beat: within 0.08 s is ON THE BEAT, up to 0.17 s early or late still counts as close. Further off
// than that the dough just thumps (no marks), and if Momo's hands are in the mortar right then, it flinches back (no
// harm done, a startled hop) and the song stops short there. The lantern over the mortar glows on every beat.
// Every turn of a layout plays the same song, so a family compares fairly and a practised player can learn it.
// Points: each beat is worth (99 / beats) x 1 / (1 + (error / 0.045 s)^2): dead on is full marks, 45 ms off is half,
// a missed beat nothing. The total is capped at 99.
// ACE: the whole song with every strike on the beat (no misses, no flinch).
// Layouts: Steady (one even tempo), Quickening (it speeds up through the song), Swing (long-short pairs; Momo turns the
// dough only in the long gaps and claps in the short ones).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

// ------------------------------------------------------------------ Europa detail (round six)
// The zen ice-resort pieces this booth's scene is built from: a torii-like timber gate (stone feet, a tie beam, a
// curved top beam with upturned ends, a sagging straw rope with paper zigzags, paper lanterns, a plaque that glows
// when you score), raked sand, a cliff of ice in tinted strata with a snow cap, bamboo, stone lanterns, ice crystals,
// a steaming pool and mossy stones. All static (merged into the booth's one mesh) and none of it collides.
const zH = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
function zen(k, p) {
  const C = c => new THREE.Color(c), T = (c, i, a = 0.07) => C(c).multiplyScalar(1 - a + 2 * a * zH(i)).getHex();
  const stone = p.stone ?? p.metal, sand = p.sand ?? p.cream, snow = p.snow ?? p.white, ice = p.ice ?? p.glass;
  const timber = C(p.wood).multiplyScalar(0.7).getHex(), straw = C(sand).multiplyScalar(0.86).getHex();
  let n = 1;
  const Z = {
    T, stone, sand, snow, ice, timber,
    // the gate; returns the plaque's glowing face (one mesh: Z.glow() fades it, Z.flash() lights it)
    gate({ x = 1.1, z, h = 2.3, lamps = true, rope = true }) {
      for (const s of [-1, 1]) {
        k.cyl(0.05, 0.062, h, [s * x, h / 2, z], T(timber, n++), { seg: 12 });
        k.cyl(0.085, 0.1, 0.14, [s * x, 0.07, z], T(stone, n++), { seg: 12 });
        k.cyl(0.067, 0.067, 0.07, [s * x, 0.175, z], p.dark, { seg: 12 });
        k.cyl(0.058, 0.058, 0.025, [s * x, h - 0.5, z], p.dark, { seg: 12, ground: false });
        k.box(0.035, 0.05, 0.13, [s * (x + 0.11), h - 0.42, z], p.dark, { ground: false });
      }
      k.box(2 * x + 0.36, 0.07, 0.06, [0, h - 0.42, z], timber, { ground: false });
      k.box(0.06, 0.36, 0.05, [0, h - 0.2, z - 0.01], timber, { ground: false });
      k.box(0.25, 0.31, 0.03, [0, h - 0.2, z + 0.028], p.dark, { ground: false });
      k.box(2 * x + 0.44, 0.07, 0.11, [0, h + 0.02, z], T(timber, n++), { ground: false });
      k.box(2 * x + 0.16, 0.075, 0.15, [0, h + 0.1, z], p.dark, { ground: false });
      for (const s of [-1, 1]) {
        k.box(0.36, 0.075, 0.15, [s * (x + 0.24), h + 0.125, z], p.dark, { rot: [0, 0, s * 0.17], ground: false });
        k.box(0.04, 0.1, 0.16, [s * (x + 0.42), h + 0.165, z], p.cream, { rot: [0, 0, s * 0.17], ground: false });
      }
      if (rope) {
        const y0 = h - 0.56, N = 8, xa = -x + 0.07, xb = x - 0.07, sag = 0.08;
        const at = u => [xa + (xb - xa) * u, y0 - sag * 4 * u * (1 - u)];
        for (let i = 0; i < N; i++) {
          const [x0, ya] = at(i / N), [x1, yb] = at((i + 1) / N);
          k.cyl(0.02, 0.02, Math.hypot(x1 - x0, yb - ya) + 0.01, [(x0 + x1) / 2, (ya + yb) / 2, z + 0.01], straw, { rot: [0, 0, Math.PI / 2 + Math.atan2(yb - ya, x1 - x0)], seg: 7, ground: false });
        }
        for (const u of [0.22, 0.5, 0.78]) {
          const [sx, sy] = at(u);
          for (let j = 0; j < 3; j++) k.box(0.05, 0.06, 0.004, [sx + (j % 2 ? 0.018 : -0.006), sy - 0.06 - j * 0.055, z + 0.03], p.white, { ground: false });
        }
      }
      if (lamps) for (const s of [-1, 1]) {
        const lx = s * (x + 0.3), ly = h - 0.1;
        k.cyl(0.003, 0.003, 0.2, [lx, h + 0.03, z], p.dark, { seg: 4, ground: false });
        k.cyl(0.07, 0.07, 0.19, [lx, ly - 0.1, z], p.bulb2, { seg: 12, glow: true, ground: false });
        for (const dy of [0, -0.2]) k.cyl(0.052, 0.052, 0.022, [lx, ly + dy, z], p.dark, { seg: 12, ground: false });
        for (const dy of [-0.05, -0.1, -0.15]) k.torus(0.071, 0.003, [lx, ly + dy, z], C(p.bulb2).multiplyScalar(0.8).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 3, ground: false });
        k.cone(0.012, 0.06, [lx, ly - 0.26, z], p.trim, { seg: 6, ground: false });
      }
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.25), new THREE.MeshBasicMaterial({ color: p.bulb2 }));
      m.position.set(0, h - 0.2, z + 0.045);
      k.root.add(m);
      Z.plaque = m; Z.lit = 0;
      Z.glow(0);
      return m;
    },
    glow(dt) {
      if (!Z.plaque) return;
      Z.lit = Math.max(0, Z.lit - dt * 0.8); if (!Z.lit) Z.gold = false;
      const base = C(p.bulb2).multiplyScalar(0.55);
      Z.plaque.material.color.copy(base).lerp(C(Z.gold ? p.gold : p.bulb2).multiplyScalar(1.1), Math.min(1, Z.lit));
    },
    flash(ace = false) { Z.lit = ace ? 2.5 : 1; if (ace) Z.gold = true; },
    // raked sand: a bed with long lines, or rings round a point
    rake(x0, x1, z0, z1, { y = 0.112, step = 0.13, rings = null } = {}) {
      k.box(x1 - x0, 0.02, z0 - z1, [(x0 + x1) / 2, y, (z0 + z1) / 2], sand, { ground: false, shade: 0.06 });
      const line = C(sand).multiplyScalar(0.88).getHex();
      if (rings) for (let i = 0; i < rings.n; i++) k.torus(rings.r + i * 0.09, 0.005, [rings.x, y + 0.012, rings.z], line, { rot: [Math.PI / 2, 0, 0], seg: 36, tseg: 3, ground: false });
      else for (let zz = z0 - step / 2; zz > z1; zz -= step) k.box(x1 - x0 - 0.04, 0.005, 0.012, [(x0 + x1) / 2, y + 0.012, zz], line, { ground: false });
    },
    // a cliff of ice: columns in strata (ice, snow, glass, teal tints), stepped in depth, capped with snow
    cliff(x0, x1, zb, { h = 1.3, d = 0.36, w = 0.3, y = 0 } = {}) {
      const cols = [ice, snow, p.glass, C(ice).lerp(C(p.teal), 0.25).getHex(), ice];
      const nc = Math.max(2, Math.round((x1 - x0) / w)), cw = (x1 - x0) / nc;
      for (let i = 0; i < nc; i++) {
        const x = x0 + cw * (i + 0.5), hh = h * (0.72 + 0.28 * zH(i * 3.1 + x0)) + (i % 3) * 0.06, nb = 4;
        for (let j = 0; j < nb; j++) {
          const dz = (j % 2) * 0.05 + zH(i + j * 7) * 0.04;
          k.box(cw * 1.02, hh / nb, d + dz, [x, y + hh / nb * (j + 0.5), zb - dz / 2], T(cols[(i + j) % 5], i * 5 + j, 0.05), { shade: 0.06 });
        }
        k.box(cw * 1.08, 0.06, d + 0.08, [x, y + hh + 0.02, zb], snow, { shade: 0.04, rot: [0, 0, (zH(i * 9) - 0.5) * 0.12] });
        if (i % 2) k.cone(0.03 + zH(i) * 0.02, 0.18 + zH(i * 2) * 0.12, [x + (zH(i * 4) - 0.5) * cw * 0.6, y + hh * 0.55, zb + d / 2 + 0.03], ice, { seg: 5, rot: [Math.PI, 0, 0] });
      }
    },
    // a clump of bamboo: stalks with nodes and leaf sprays
    bamboo(x, z, { n = 5, h = 2.3, r = 0.2 } = {}) {
      for (let i = 0; i < n; i++) {
        const a = i * 2.4 + x, rr = r * Math.sqrt((i + 0.5) / n), bx = x + Math.cos(a) * rr, bz = z + Math.sin(a) * rr, hh = h * (0.75 + 0.25 * zH(i + x * 9)), g = T(p.green, i + 31, 0.12);
        k.cyl(0.022, 0.026, hh, [bx, hh / 2, bz], g, { seg: 7 });
        for (let y = 0.35; y < hh - 0.1; y += 0.38) k.cyl(0.027, 0.027, 0.018, [bx, y, bz], C(g).multiplyScalar(0.8).getHex(), { seg: 7 });
        for (let j = 0; j < 3; j++) {
          const la = a + j * 2.1, ly = hh * (0.62 + j * 0.13);
          k.cone(0.045, 0.26, [bx + Math.cos(la) * 0.11, ly, bz + Math.sin(la) * 0.11], T(p.green, i * 3 + j, 0.15), { seg: 4, rot: [Math.sin(la) * 1.2, 0, -Math.cos(la) * 1.2], scale: [1, 1, 0.25], ground: false });
        }
      }
    },
    // a stone lantern (toro): foot, post, firebox with a glowing window, a curved roof, a jewel on top
    lantern(x, z, s = 1, y0 = 0.1) {
      const st = T(stone, n++);
      k.cyl(0.12 * s, 0.14 * s, 0.07 * s, [x, y0 + 0.035 * s, z], st, { seg: 6 });
      k.cyl(0.045 * s, 0.055 * s, 0.38 * s, [x, y0 + 0.26 * s, z], st, { seg: 8 });
      k.cyl(0.1 * s, 0.08 * s, 0.05 * s, [x, y0 + 0.47 * s, z], st, { seg: 6 });
      k.box(0.14 * s, 0.14 * s, 0.14 * s, [x, y0 + 0.565 * s, z], st);
      k.box(0.08 * s, 0.08 * s, 0.145 * s, [x, y0 + 0.57 * s, z], p.bulb, { glow: true });
      k.box(0.145 * s, 0.08 * s, 0.08 * s, [x, y0 + 0.57 * s, z], p.bulb, { glow: true });
      k.cone(0.17 * s, 0.11 * s, [x, y0 + 0.69 * s, z], st, { seg: 6 });
      k.cone(0.12 * s, 0.05 * s, [x, y0 + 0.66 * s, z], snow, { seg: 6, ground: false });
      k.sphere(0.028 * s, [x, y0 + 0.76 * s, z], st, { seg: 8 });
    },
    // a cluster of ice crystals; the middle one glows softly
    crystal(x, z, s = 1, { y = 0, glow = true } = {}) {
      for (let i = 0; i < 4; i++) {
        const a = i * 1.9 + x * 3, l = s * (i ? 0.16 + zH(i + z) * 0.1 : 0.3), tilt = i ? 0.35 : 0.05;
        const g = new THREE.OctahedronGeometry(1, 0);
        k.add(g, [x + Math.cos(a) * s * 0.06 * (i ? 1 : 0), y + l * 0.45, z + Math.sin(a) * s * 0.06 * (i ? 1 : 0)], i ? T(ice, i + 50, 0.06) : C(ice).lerp(C(p.teal), 0.3).getHex(),
          { scale: [0.045 * s, l * 0.5, 0.045 * s], rot: [Math.sin(a) * tilt, 0, -Math.cos(a) * tilt], glow: glow && !i, ground: false });
      }
    },
    // a little steaming hot pool with a stone rim and three rising wisps
    pool(x, z, r = 0.3) {
      k.cyl(r, r, 0.02, [x, 0.12, z], C(p.teal).lerp(C(ice), 0.4).getHex(), { seg: 24, ground: false, shade: 0 });
      for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2 + 0.3; k.sphere(0.055 + zH(i + x) * 0.025, [x + Math.cos(a) * (r + 0.03), 0.13, z + Math.sin(a) * (r + 0.03)], T(stone, i + 70, 0.1), { seg: 7, scale: [1.3, 0.65, 1.1] }); }
      for (let i = 0; i < 3; i++) k.sphere(0.06 - i * 0.012, [x + (i - 1) * 0.05, 0.25 + i * 0.13, z - i * 0.02], snow, { seg: 7, scale: [1.6, 0.5, 1], ground: false, shade: 0 });
    },
    // a mossy boulder
    rock(x, z, s = 0.12) {
      k.sphere(s, [x, 0.1 + s * 0.35, z], T(stone, n++, 0.1), { seg: 9, scale: [1.35, 0.65, 1.1] });
      k.sphere(s * 0.7, [x - s * 0.2, 0.1 + s * 0.72, z + s * 0.1], T(p.green, n++, 0.1), { seg: 8, scale: [1.2, 0.28, 1], ground: false });
    },
  };
  return Z;
}

const STAND = 0.35;
const MZ = -0.52, USU_R = 0.27, USU_H = 0.56, BOWL_R = 0.19;   // mortar centre z, outer radius, rim height, bowl radius
const DOUGH_Y = 0.6;                                           // the dough's top
const HEAD_D = 0.76, HEAD_R = 0.075, HL = 0.24;                // mallet: head centre from the grip, head radius, head length
const SOFT = 0.045, ON = 0.08, CLOSE = 0.17, MIN_V = 1.0;       // points falloff, timing windows (s), slowest strike (m/s)
const IN_F = 0.3, MOVE_F = 0.08;                               // Momo's hands are in the mortar from 30% to 70% of a turning gap
const LAYOUTS = [
  { name: 'Steady', gaps: Array(15).fill(0.95) },
  { name: 'Quickening', gaps: [...Array(19).keys()].map(i => 1.05 - 0.45 * i / 18) },
  { name: 'Swing', gaps: [...Array(17).keys()].map(i => i % 2 ? 0.55 : 1.1), turnLong: true },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted pounders: timing spread (s), steady lean early/late (s), chance to miss a beat, chance of a wild early swing
const BOT = { sd: [0.085, 0.043, 0.036], bias: [0.03, 0.015, 0.006], skip: [0.08, 0.004, 0], wild: [0.03, 0.002, 0] };
const rx = a => new Q().setFromAxisAngle(new V3(1, 0, 0), a);

export default class MochiPound extends Booth {
  static info = {
    id: 'mochi', name: 'Mochi Pound', icon: 'mallet',
    how: 'Strike the dough on the beat, when Momo\'s hands are clear. Never early!', ace: 'The whole song, every strike on the beat',
    items: 1, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const snow = p.snow ?? p.white, stone = p.stone ?? p.metal, sand = p.sand ?? p.cream;
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();

    // the song: four count-in claps, then the beats; which gaps Momo turns the dough in
    const g0 = L.gaps[0];
    this.claps = [0, 1, 2, 3].map(i => 0.7 + i * g0);
    this.beats = [0.7 + 4 * g0];
    for (const g of L.gaps) this.beats.push(this.beats[this.beats.length - 1] + g);
    this.turns = L.gaps.map((g, i) => !L.turnLong || g >= 0.8);
    this.end = this.beats[this.beats.length - 1] + 0.7;

    // ---- the ground: packed snow, a straw mat, a few stones and a little snowy pine
    k.cyl(1.2, 1.24, 0.04, [0, 0.02, MZ + 0.1], snow, { seg: 36 });
    k.box(1.05, 0.015, 0.9, [0, 0.045, MZ - 0.1], sand, { ground: false });
    for (let i = 0; i < 9; i++) k.box(1.05, 0.004, 0.012, [0, 0.054, MZ - 0.5 + i * 0.1], new THREE.Color(sand).multiplyScalar(0.88).getHex(), { ground: false });
    for (const [x, z, s] of [[0.8, -0.95, 0.08], [-0.85, -0.7, 0.06], [0.95, 0.1, 0.05]]) k.sphere(s, [x, 0.04 + s * 0.3, z], stone, { seg: 10, scale: [1.3, 0.6, 1.1] });
    for (const [y, r] of [[0.35, 0.28], [0.65, 0.22], [0.92, 0.15]]) {
      k.cone(r, 0.34, [-0.92, y, -1.05], p.green, { seg: 10 });
      k.cone(r * 0.8, 0.08, [-0.92, y + 0.14, -1.05], snow, { seg: 10 });
    }
    k.cyl(0.04, 0.05, 0.2, [-0.92, 0.12, -1.05], p.wood, { seg: 8 });

    // ---- the mortar: a short barrel of pale wood with two dark hoops and a bowl
    k.lathe([[USU_R - 0.03, 0.05], [USU_R, 0.1], [USU_R - 0.02, USU_H * 0.55], [USU_R, USU_H - 0.03], [USU_R - 0.01, USU_H], [BOWL_R + 0.01, USU_H], [BOWL_R - 0.03, DOUGH_Y - 0.08], [0, DOUGH_Y - 0.1]], [0, 0, MZ], p.wood, { seg: 32, collide: true, mat: 'wood' });
    for (const y of [0.16, USU_H - 0.08]) k.torus(USU_R - 0.005, 0.011, [0, y, MZ], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 32, tseg: 5 });
    // a water bucket by Momo
    k.cyl(0.09, 0.075, 0.16, [0.42, 0.13, MZ - 0.38], p.wood, { seg: 14 });
    k.cyl(0.08, 0.08, 0.005, [0.42, 0.205, MZ - 0.38], p.ice ?? p.glass, { seg: 14, ground: false });
    k.torus(0.088, 0.006, [0.42, 0.18, MZ - 0.38], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 16 });

    // ---- the beat lantern over the mortar on a bamboo arm, and two lantern posts
    k.cyl(0.02, 0.025, 1.75, [0.62, 0.875, MZ - 0.25], p.wood, { seg: 8 });
    k.cyl(0.012, 0.012, 0.62, [0.31, 1.73, MZ - 0.25], p.wood, { rot: [0, 0, Math.PI / 2], seg: 6 });
    k.cyl(0.003, 0.003, 0.12, [0.02, 1.67, MZ - 0.25], p.dark, { seg: 4 });
    this.lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(p.bulb).multiplyScalar(0.55) });
    this.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 10).scale(1, 1.2, 1), this.lampMat);
    this.lamp.position.set(0.02, 1.52, MZ - 0.25);
    this.root.add(this.lamp);
    k.cyl(0.05, 0.05, 0.02, [0.02, 1.63, MZ - 0.25], p.dark, { seg: 10 });
    k.cyl(0.05, 0.05, 0.02, [0.02, 1.41, MZ - 0.25], p.dark, { seg: 10 });
    for (const [x, z] of [[-0.95, -0.2], [0.95, -0.75]]) {
      k.cyl(0.018, 0.022, 1.4, [x, 0.7, z], p.wood, { seg: 8 });
      k.sphere(0.08, [x, 1.46, z], p.bulb2, { seg: 12, scale: [1, 1.25, 1], glow: true });
    }

    // ---- the dough: a soft white mound that squashes when struck and turns with Momo's hands
    this.dough = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1), this.game.material(p.white, 'matte'));
    this.dough.position.set(0, DOUGH_Y - 0.085, MZ);
    this.root.add(this.dough);

    // ---- Momo: a round snow-spirit (our own design) kneeling across the mortar, mitten hands that move
    const M = this.momo = new THREE.Group();
    const vm = this.game.material(0, 'vertex');
    const S = (r, w = 14) => new THREE.SphereGeometry(r, w, Math.max(6, w * 0.6 | 0));
    const body = new THREE.Mesh(merged([
      { geom: S(0.2, 20), color: snow, scale: [1, 0.9, 0.95], pos: [0, 0.18, 0] },
      { geom: S(0.15, 18), color: snow, pos: [0, 0.48, 0] },
      { geom: new THREE.TorusGeometry(0.148, 0.018, 6, 24), color: p.teal, pos: [0, 0.55, 0], rot: [Math.PI / 2 - 0.12, 0, 0] },
      { geom: S(0.022, 8), color: p.teal, pos: [0.08, 0.57, -0.13] },
      { geom: S(0.019, 8), color: p.dark, pos: [-0.05, 0.5, 0.135] },
      { geom: S(0.019, 8), color: p.dark, pos: [0.05, 0.5, 0.135] },
      { geom: S(0.02, 8), color: p.pink, pos: [-0.09, 0.45, 0.12] },
      { geom: S(0.02, 8), color: p.pink, pos: [0.09, 0.45, 0.12] },
      { geom: new THREE.TorusGeometry(0.022, 0.005, 4, 10, Math.PI), color: p.dark, pos: [0, 0.445, 0.142], rot: [0, 0, Math.PI] },
      { geom: new THREE.CylinderGeometry(0.17, 0.2, 0.16, 18, 1, true), color: p.cloth1, pos: [0, 0.16, 0.01] },
    ]), vm);
    M.add(body);
    this.momoBody = body;
    this.mitts = [-1, 1].map(s => { const m = new THREE.Mesh(merged([{ geom: S(0.045, 12), color: p.cloth1, scale: [1, 0.8, 1.15] }, { geom: S(0.02, 8), color: p.cloth1, pos: [s * 0.04, 0.01, 0.01] }]), vm); M.add(m); return m; });
    M.position.set(0, 0.04, MZ - USU_R - 0.24);
    this.root.add(M);

    // ---- the mallet's tray spot sits right in the middle in front of you (the base's tray)
    this.onStep(dt => this._step(dt));
    this.t = 0; this.rt = -1;
    this._pose(0);
    this._decor();
  }

  // ---- round six: a dark timber gate framing Momo, raked sand, an ice cliff and bamboo behind, a stone lantern, a hot
  // pool, a cushion for Momo and a tray of finished mochi beside the mortar (all static, nothing collides)
  _decor() {
    const k = this.kit, p = this.pal, Z = this.zen = zen(k, p), snow = Z.snow;
    Z.gate({ x: 1.08, z: -1.42, h: 2.25 });
    Z.rake(-1.15, 1.15, -1.5, -2.05, { step: 0.11 });
    Z.cliff(-1.2, 1.2, -2.25, { h: 1.35 });
    Z.bamboo(-0.82, -1.78, { n: 5, h: 2.2 });
    Z.lantern(0.8, -1.7, 1.1);
    Z.pool(0.22, -1.82, 0.22);
    Z.crystal(-0.32, -1.92, 1.1); Z.crystal(1.0, -1.98, 0.8, { glow: false });
    Z.rock(-0.5, -1.62, 0.1);
    // Momo's cushion, and a straw rope coiled round the mortar's foot
    k.box(0.5, 0.045, 0.42, [0, 0.11, MZ - USU_R - 0.24], Z.T(p.cloth1, 3, 0.04), { ground: false });
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.sphere(0.018, [s * 0.24, 0.135, MZ - USU_R - 0.24 + t * 0.2], p.cream, { seg: 6, ground: false });
    k.torus(USU_R + 0.012, 0.014, [0, 0.115, MZ], Z.T(Z.sand, 5, 0), { rot: [Math.PI / 2, 0, 0], seg: 32, tseg: 6, ground: false });
    // a lacquered tray of finished mochi on a low stand at the left of the mortar, one dusted pink
    const tx = -0.62, tz = -0.48;
    for (const s of [-1, 1]) k.box(0.04, 0.3, 0.2, [tx + s * 0.13, 0.19, tz], Z.timber);
    k.box(0.34, 0.03, 0.26, [tx, 0.355, tz], p.dark);
    k.box(0.3, 0.012, 0.22, [tx, 0.375, tz], new THREE.Color(p.red).lerp(new THREE.Color(p.dark), 0.4).getHex(), { ground: false });
    for (let i = 0; i < 6; i++) k.sphere(0.034, [tx - 0.09 + (i % 3) * 0.09, 0.392, tz - 0.05 + (i >> 1 & 1) * 0.1 - (i >= 4 ? 0.05 : 0)], i === 4 ? p.pink : Z.T(snow, i + 9, 0.03), { seg: 10, scale: [1, 0.55, 1], ground: false });
    this.onStep(dt => Z.glow(dt));
  }
  award(points, label, pos) { super.award(points, label, pos); this.zen?.flash(); }
  makeAce(pos) { const was = this.ace; super.makeAce(pos); if (!was) this.zen?.flash(true); }

  // ------------------------------------------------------------------ the mallet (a tool, one or two hands)
  makeItem() {
    const p = this.pal, hl = HEAD_D + 0.1;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.017, 0.02, hl, 10), color: p.wood, pos: [0, 0, 0.08 - hl / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.022, 0.022, 0.12, 10), color: p.cloth2, pos: [0, 0, 0.02], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(HEAD_R, HEAD_R, HL, 20), color: new THREE.Color(p.wood).multiplyScalar(1.08).getHex(), pos: [0, 0, -HEAD_D] },
      { geom: new THREE.TorusGeometry(HEAD_R, 0.007, 5, 20), color: p.dark, pos: [0, HL / 2 - 0.025, -HEAD_D], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(HEAD_R, 0.007, 5, 20), color: p.dark, pos: [0, -HL / 2 + 0.025, -HEAD_D], rot: [Math.PI / 2, 0, 0] },
      // end grain on both faces of the head, a rope wrap where the handle meets it, and a red cord on the butt
      ...[-1, 1].map(s => ({ geom: new THREE.CylinderGeometry(HEAD_R * 0.9, HEAD_R * 0.9, 0.004, 20), color: new THREE.Color(p.wood).multiplyScalar(1.18).getHex(), pos: [0, s * HL / 2, -HEAD_D] })),
      ...[-1, 1].map(s => ({ geom: new THREE.TorusGeometry(HEAD_R * 0.55, 0.003, 4, 18), color: new THREE.Color(p.wood).multiplyScalar(0.8).getHex(), pos: [0, s * (HL / 2 + 0.002), -HEAD_D], rot: [Math.PI / 2, 0, 0] })),
      ...[0, 1, 2, 3].map(i => ({ geom: new THREE.TorusGeometry(0.02, 0.005, 4, 12), color: p.cream, pos: [0, 0, -HEAD_D + HEAD_R + 0.02 + i * 0.011] })),
      { geom: new THREE.TorusGeometry(0.023, 0.004, 4, 12), color: p.dark, pos: [0, 0, 0.083] },
      { geom: new THREE.CylinderGeometry(0.004, 0.004, 0.07, 5), color: p.red, pos: [0, -0.035, 0.09] },
      { geom: new THREE.ConeGeometry(0.012, 0.035, 8), color: p.red, pos: [0, -0.075, 0.09] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, STAND - 0.1], [
      { type: 'capsule', r: 0.02, hh: hl / 2, pos: new V3(0, 0, 0.08 - hl / 2), quat: rx(Math.PI / 2) },
      { type: 'cyl', r: HEAD_R, hh: HL / 2, pos: new V3(0, 0, -HEAD_D) },
    ], { mat: 'wood', mass: 1.2 });
    const tool = this.tool = this.item(t, { kind: 'mallet', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.1 });
    // two hands: with a second hand on the handle the mallet points from your back hand through your front hand
    const own = tool._target.bind(tool);
    tool._target = (hand, outP, outQ) => {
      own(hand, outP, outQ);
      const h2 = this.second;
      if (!h2 || hand !== tool.hand) return;
      const dir = h2.pos.clone().sub(hand.pos), len = dir.length();
      if (len < 0.08) return;
      dir.divideScalar(len);
      outQ.premultiply(new Q().setFromUnitVectors(new V3(0, 0, -1).applyQuaternion(outQ), dir));
      outP.copy(hand.pos).addScaledVector(dir, -(tool.holdOffset?.z || 0));
    };
    return tool;
  }
  restQuat() { return this.kit.quatWorld([Math.PI / 2, 0, 0]); }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.05; return v; }
  // the mallet stays in the hand that took it; a second hand on the handle steadies it (it isn't passed across)
  grabbable(it, h) { if (it === this.tool && it.state === 'held') return false; return super.grabbable(it, h); }
  _hands(now) {
    const t = this.tool;
    if (t.state === 'rest') t.holdOffset.set(0, 0, 0);
    super._hands(now);
    if (t.state !== 'held') {
      // the first hand let go while the second still holds: the mallet stays in the second hand
      if (t.state === 'flying' && this.second && (this.second.grip > 0.35 || this.second.trigger > 0.35)) {
        const h = this.second; this.second = null;
        t.holdOffset.set(0, 0, this.secondAt || 0);
        t.grab(h, this.secondBtn);
      } else this.second = null;
      return;
    }
    if (this.second && this.second.up(this.secondBtn)) this.second = null;
    if (this.second || this.state !== 'play') return;
    for (const h of this.game.input.hands) {
      if (h === t.hand || h.held || !h.connected) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn) continue;
      const q = t.to.q, o = t.to.p, fwd = new V3(0, 0, -1).applyQuaternion(q), hp = h.holdPoint();
      const along = hp.clone().sub(o).dot(fwd), off = hp.clone().sub(o).addScaledVector(fwd, -along).length();
      if (along > 0.1 && along < 0.6 && off < 0.12) { this.second = h; this.secondBtn = btn; this.secondAt = along; h.pulse(0.25, 20); }
    }
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.rt = -1; this.ended = false; this.second = null;
    this.hit = this.beats.map(() => null);            // per beat: the timing error of its strike
    this.raw = 0; this.awarded = 0; this.onBeat = 0; this.offBeat = 0; this.flinch = -1; this.armed = true;
    this.squash = 0; this.lastClap = -1; this.lastBeat = -1; this.glow = 0;
    this.detail = '';
  }

  // Momo's hands: how far in (0 out, 1 over the dough) at song time t
  handsIn(t) {
    for (let i = 0; i < this.L.gaps.length; i++) {
      const a = this.beats[i], b = this.beats[i + 1], g = b - a;
      if (t < a || t > b) continue;
      if (!this.turns[i]) return 0;
      const s = (t - a) / g;
      if (s < IN_F - MOVE_F || s > 1 - IN_F + MOVE_F) return 0;
      if (s < IN_F) return (s - IN_F + MOVE_F) / MOVE_F;
      if (s > 1 - IN_F) return (1 - IN_F + MOVE_F - s) / MOVE_F;
      return 1;
    }
    return 0;
  }
  dangerous(t) { return this.handsIn(t) >= 0.999; }

  // the mallet's flat face (booth-local), for this physics step, from the hand's path
  _face(out = new V3()) {
    const it = this.tool;
    const a = clamp(1 - (this.game.phys.acc - 1 / 120) / Math.max(1e-3, it.fdt), 0, 1);
    const p = new V3().lerpVectors(it.from.p, it.to.p, a), q = new Q().slerpQuaternions(it.from.q, it.to.q, a);
    return out.set(0, -HL / 2, -HEAD_D).applyQuaternion(q).add(p).applyMatrix4(this.inv);
  }

  // ------------------------------------------------------------------ physics rate: the song clock and strikes
  _step(dt) {
    this.t += dt;
    const playing = this.state === 'play' && this.rt >= 0 && !this.ended;
    if (playing) this.rt += dt;
    const held = this.tool.state === 'held';
    const f = held ? this._face() : null, prev = this.prevFace;
    this.prevFace = f;
    if (!playing || !f || !prev) return;
    const inBowl = Math.hypot(f.x, f.z - MZ) < BOWL_R - 0.02;
    if (f.y > DOUGH_Y + 0.05) this.armed = true;
    if (this.armed && inBowl && prev.y > DOUGH_Y && f.y <= DOUGH_Y) {
      const vy = (prev.y - f.y) / dt;
      if (vy >= MIN_V) { this.armed = false; this._strike(this.rt - (DOUGH_Y - f.y) / vy, vy); }
    }
    // a beat nobody struck
    for (let i = 0; i < this.beats.length; i++) if (this.hit[i] === null && this.rt > this.beats[i] + CLOSE) this.hit[i] = 'miss';
    if (this.rt >= this.end) this._finish();
  }

  _strike(t, v) {
    const at = this.kit.toWorld([0, DOUGH_Y + 0.05, MZ]);
    this.squash = 1;
    this.tool.hand?.pulse(clamp(v / 4, 0.4, 0.9), 50);
    this.second?.pulse(clamp(v / 4, 0.3, 0.8), 50);
    // the nearest beat still waiting
    let best = -1, be = Infinity;
    for (let i = 0; i < this.beats.length; i++) if (this.hit[i] === null && Math.abs(t - this.beats[i]) < Math.abs(be)) { be = t - this.beats[i]; best = i; }
    if (best >= 0 && Math.abs(be) <= CLOSE) {
      this.hit[best] = be;
      const e = Math.abs(be), s = 1 / (1 + (e / SOFT) ** 2);
      if (e <= ON) this.onBeat++;
      this.raw += s;
      this.log.push({ ev: 'strike', beat: best, err: +be.toFixed(3), t: this.turnTime });
      this.game.audio?.play('thunk', { pos: at, strength: clamp(v / 3, 0.5, 1) });
      if (e <= ON) this.game.audio?.play('ding', { pos: at, strength: 0.35 });
      const total = Math.min(99, Math.round(99 * this.raw / this.beats.length));
      if (total > this.awarded) { this.award(total - this.awarded, e <= ON ? 'on the beat!' : be < 0 ? 'early' : 'late', at); this.awarded = total; }
      this.game.fx?.burst?.('dust', at, this.pal.white, 0.4);
    } else if (this.dangerous(t)) {
      this._flinch(at);
    } else {
      this.offBeat++;
      this.log.push({ ev: 'off', err: +be.toFixed(3), t: this.turnTime });
      this.game.audio?.play('thunk', { pos: at, strength: 0.3 });
    }
    this.detail = `${this.onBeat} of ${this.beats.length} on the beat`;
  }

  _flinch(at) {
    this.flinch = this.t; this.ended = true;
    this.log.push({ ev: 'flinch', t: this.turnTime });
    this.game.audio?.play('squeak', { pos: at, strength: 0.7 });
    this.game.fx?.say?.('Whoa! Momo\'s hands were in. Let\'s stop there.', this.kit.toWorld([0, 1.35, MZ - 0.3]));
    this.tool.hand?.pulse(0.7, 120);
    this.detail = `${this.onBeat} on the beat, stopped short`;
    this.later(1.4, () => this.clear());
  }

  _finish() {
    if (this.ended) return;
    this.ended = true;
    const all = this.hit.every(e => typeof e === 'number' && Math.abs(e) <= ON);
    const at = this.kit.toWorld([0, 1.35, MZ]);
    if (all) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.detail = 'The whole song on the beat!'; }
    else this.game.fx?.say?.(`${this.onBeat} of ${this.beats.length} on the beat!`, at);
    this.game.audio?.play(all ? 'cheer' : 'bell', { pos: at, strength: 0.6 });
    this.later(0.9, () => this.clear());
  }

  // ------------------------------------------------------------------ per frame: start, claps, drawing Momo
  tick(dt) {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.15) this.toTray(tool);
    if (this.state === 'play' && this.rt < 0 && tool.state === 'held') {
      this.rt = 0;
      this.game.fx?.say?.('Ready? Yoi... sho!', this.kit.toWorld([0, 1.3, MZ - 0.3]));
    }
    if (this.state === 'play' && this.rt >= 0 && !this.ended) {
      while (this.lastClap + 1 < 4 && this.claps[this.lastClap + 1] <= this.rt) { this.lastClap++; this.game.audio?.play('tick', { pos: this.kit.toWorld([0, 1.0, MZ - 0.3]), strength: 0.5 }); this.glow = 0.6; }
      while (this.lastBeat + 1 < this.beats.length && this.beats[this.lastBeat + 1] <= this.rt) { this.lastBeat++; this.glow = 1; }
    }
    this._pose(dt);
  }
  idleTick(dt) { this._pose(dt); }

  _pose(dt) {
    const t = this.rt >= 0 && this.state === 'play' ? this.rt : -1;
    this.glow = Math.max(0, this.glow - dt * 3.2);
    this.lampMat.color.set(this.pal.bulb).multiplyScalar(0.5 + 0.5 * this.glow);
    if (this.squash > 0) this.squash = Math.max(0, this.squash - dt * 4);
    this.dough.scale.set(1 + 0.18 * this.squash, 1 - 0.4 * this.squash, 1 + 0.18 * this.squash);
    const inn = t >= 0 ? this.handsIn(t) : 0;
    if (inn > 0.9) this.dough.rotation.y += dt * 2.2;
    const scared = this.flinch >= 0 ? clamp(1 - (this.t - this.flinch) / 1.6, 0, 1) : 0;
    const bob = Math.sin(this.t * 1.7) * 0.01;
    this.momoBody.position.set(0, bob, -0.08 * scared);
    this.momoBody.rotation.x = -0.35 * scared;
    // between beats in a short gap (Swing) Momo claps instead; in the count-in too
    let clap = 0;
    if (t >= 0 && t < this.beats[0]) clap = Math.max(0, 1 - Math.min(...this.claps.map(c => Math.abs(t - c))) / 0.12);
    this.mitts.forEach((m, i) => {
      const s = i ? 1 : -1;
      const out = new V3(s * (0.2 - 0.12 * clap), 0.42 + 0.06 * clap, 0.12);
      const inp = new V3(s * 0.06 + 0.03 * Math.sin(this.t * 6 + i), DOUGH_Y - 0.04 - 0.04, USU_R + 0.24);
      const up = new V3(s * 0.18, 0.75, -0.02);
      m.position.copy(out).lerp(inp, inn).lerp(up, scared);
    });
  }

  afterThrow(item) { if (item === this.tool) this.toTray(item); }
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.second = null;
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return [this.kit.toWorld([0, DOUGH_Y, MZ])]; }

  // ------------------------------------------------------------------ a scripted player
  // Takes the mallet, holds it out over the mortar, and for every beat lifts it on the off-beat and lets it fall so the
  // face lands on the beat, with a skill-sized timing spread; a child now and then misses a beat or swings early.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right';
    const g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const bias = P.bias * (rnd() < 0.5 ? -1 : 1);
    const phi0 = -0.25, W = 3.6;                    // handle pitch at impact (rad), swing speed (rad/s): face ~2.7 m/s
    const faceAt = th => new V3(0, -HL / 2, -HEAD_D).applyQuaternion(rx(th));
    const hand = new V3(0, DOUGH_Y + 0.004, MZ).sub(faceAt(phi0));   // the hand stays here; the mallet pivots round it
    await d.grab(side, this.tool, this.kit.toWorld([0.05, 1.1, STAND - 0.1]));
    const raiseFor = i => 0.95 * clamp((i < this.L.gaps.length ? this.L.gaps[i] : 1) / 1.0, 0.5, 1);
    let th = phi0 + 0.9;
    await d.move(side, this.kit.toWorld(hand), 0.4, this.rootQ.clone().multiply(rx(th)));
    // a plan: when each swing starts (song time), skipping some
    const plan = this.beats.map((b, i) => {
      if (rnd() < P.skip) return null;
      let e = bias + P.sd * g();
      if (rnd() < P.wild) e = -(i < this.L.gaps.length ? this.L.gaps[Math.max(0, i - 1)] : 0.9) * (0.35 + 0.25 * rnd());   // came down far too early
      return b + e - 0.028;   // (a swing starts on a frame: this lines its average up with the beat)
    });
    let k = 0, phase = 'wait', lift = 0;
    await d.custom(side, (h, t, dt) => {
      if (!alive()) return true;
      const rt = this.rt;
      while (k < plan.length && plan[k] === null) k++;
      const raise = raiseFor(k);
      if (phase === 'wait') {
        th = Math.min(phi0 + raise, th + 2.6 * dt);
        if (k < plan.length && rt >= 0 && rt >= plan[k] - (th - phi0) / W) phase = 'fall';
      } else if (phase === 'fall') {
        th -= W * dt;
        if (th <= phi0 - 0.07) { phase = 'up'; lift = 0; k++; }
      } else { lift += dt; th = Math.min(phi0 + raise, th + 2.6 * dt); if (lift > 0.12) phase = 'wait'; }
      h.pos.copy(this.kit.toWorld(hand)); h.quat.copy(this.rootQ).multiply(rx(th));
      h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return k >= plan.length && phase === 'wait' && rt > this.end;
    });
  }
}

// SKY LANTERNS: four paper sky lanterns sit on a low bench, and behind them a little stone brazier holds a steady flame.
// Pick a lantern up (it hangs above your hand by its wire ring) and hold it over the flame: it fills with warm air, glows
// brighter and brighter and starts to tug upward in your hand (a soft pulse that quickens). Then carry it where you like
// and let go gently: it rises and drifts away on the evening breeze. Steer it through the floating rings high above by
// WHERE you let it go (under and upwind of a ring) and WHEN (on the swaying breeze).
// Real-life trick (sky lanterns at festivals): be patient. Hold it until it pulls on its own, then simply open your
// hands. Let go too early and it sags back down; push it up or toss it and it tips, spills its warm air and falls.
// Here: heat builds over 3 s in the flame's column of warm air and drains slowly away from it (10 s in your hand,
// 24 s in flight). A lantern rises at 1.1 x heat - 0.33 m/s, so anything under about 30% heat sinks. Let go with
// your hand moving faster than 1 m/s and it tips. The breeze is calm near the ground and grows above head height; it
// is the same for every player on a layout (it starts with your turn). A lantern counts through a flat ring when its
// middle rises through the ring's opening; one lantern can pass more than one ring.
// Points: blue ring 14, teal ring 18 (16 on Swaying Breeze), high ring 22 (99 at most). ACE: a lantern through the small GOLD ring.
// Letting go of a lantern with no warm air in it at all (under 15%) just puts it back on the bench (no lantern used).
// Layouts: Still Evening (a steady breeze straight away from you), Swaying Breeze (the breeze swings slowly left and
// right: let go at the right moment), Two Winds (a low breeze blows right and a high one blows left).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { Kit, merged } from '../core/kit.js';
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

const STAND = 0.3, N = 4;
const FLAME = { z: -0.3, y: 1.0 };                         // tray-local: the brazier's flame (the tray sits at the player's fit)
const FILL_T = 3.0, COOL_HELD = 10, COOL_FLY = 24;         // seconds to fill, seconds for warm air to drain away
const LIFT = 1.1, SINK = 0.33, TIP_V = 1.0, EMPTY = 0.15;  // rise per heat (m/s), sinking, toss speed that tips it, "cold"
const LR = 0.09, LIFE = 12;                                // lantern radius, longest flight (s); it fades into the sky 0.7 m over the top ring
const HOLD = new V3(0, 0.17, -0.03);                       // the lantern's middle in the grip frame (it hangs above your hand)

// a ring: the spot you'd let a lantern go from (booth-local x, z at 1.5 m high), the ring's height, radius, points (0 = gold) and
// the breeze's moment (s into the turn) it is set for. The ring's middle is where such a lantern (86% warm) rises through.
const ring = (x, z, y, r, pts, t0 = 0) => ({ from: new V3(x, 1.5, z), y, r, pts, t0 });
const LAYOUTS = [
  { name: 'Still Evening', wind: 'steady', rings: [ring(-0.42, -0.22, 2.45, 0.3, 14), ring(0.44, -0.32, 2.95, 0.28, 18), ring(-0.08, -0.4, 3.5, 0.25, 22), ring(0.3, -0.18, 4.05, 0.1, 0)] },
  { name: 'Swaying Breeze', wind: 'sway', rings: [ring(0.0, -0.22, 2.4, 0.34, 14, 0), ring(-0.25, -0.3, 3.0, 0.24, 16, 2), ring(0.25, -0.3, 3.1, 0.24, 16, 6), ring(0.0, -0.3, 3.85, 0.11, 0, 4)] },
  { name: 'Two Winds', wind: 'shear', rings: [ring(0.05, -0.2, 2.35, 0.3, 14), ring(0.35, -0.32, 2.95, 0.28, 18), ring(-0.25, -0.38, 3.55, 0.25, 22), ring(-0.02, -0.2, 4.15, 0.1, 0)] },
];

// The breeze (booth-local m/s) at wind time t and height y: calm near the ground, full above about 2.5 m.
function windAt(L, t, y, out = new V3()) {
  const k = clamp((y - 1.3) / 1.2, 0, 1);
  if (L.wind === 'sway') out.set(0.3 * Math.sin(2 * Math.PI * t / 8), 0, -0.26);
  else if (L.wind === 'shear') { const s = clamp((y - 2.6) / 0.5 + 0.5, 0, 1); out.set(0.26 * (1 - s) - 0.3 * s, 0, -0.22); }
  else out.set(0.05 * Math.sin(0.4 * t), 0, -0.3);
  return out.multiplyScalar(k);
}
// One step of a lantern in the air (booth-local): f = { heat, tipped }, p and v change in place.
function flyStep(L, f, p, v, dt, t) {
  const tgt = new V3();
  if (f.tipped) tgt.set(v.x * 0.5, -1.1, v.z * 0.5);
  else {
    f.heat = Math.max(0, f.heat - dt / COOL_FLY);
    windAt(L, t, p.y, tgt);
    tgt.y = LIFT * f.heat - SINK;
  }
  v.lerp(tgt, 1 - Math.exp(-dt / (f.tipped ? 0.35 : 0.8)));
  p.addScaledVector(v, dt);
}
// where a lantern let go from r.from, 86% warm, at the breeze's moment r.t0, rises through the ring's height
function ringCentre(L, r) {
  const f = { heat: 0.86, tipped: false }, p = r.from.clone(), v = new V3();
  for (let t = 0; t < 14 && p.y < r.y; t += 1 / 120) flyStep(L, f, p, v, 1 / 120, r.t0 + t);
  return new V3(p.x, r.y, p.z);
}
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: where they let go (m error), heat they wait for (and its spread), hand speed at release (m/s),
// how well they read a changing breeze (0..1), going for the gold ring (share of lanterns)
const BOT = { pos: [0.22, 0.15, 0.09], heat: [0.62, 0.9, 1.0], heatSd: [0.22, 0.08, 0.01], toss: [0.75, 0.38, 0.12], read: [0, 0.6, 1], gold: [0.1, 0.45, 0.75] };

export default class SkyLanterns extends Booth {
  static info = {
    id: 'skylanterns', name: 'Sky Lanterns', icon: 'lantern',
    how: 'Hold a lantern over the flame until it tugs upward, then let go gently. Float it through the rings!', ace: 'A lantern through the gold ring',
    items: N, shell: { w: 3.4, d: 3.2, walls: false, back: false, counter: false }, wrap: 1.2, settleMax: 20, throwZ: -50,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rings = L.rings.map(r => ({ ...r, c: ringCentre(L, r) }));
    this.ceil = Math.max(...this.rings.map(r => r.y)) + 0.7;
    const sand = p.sand ?? p.cream, stone = p.stone ?? p.metal;
    this.rootQ = this.kit.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    // raked sand in long lines, a few stones, two tall bamboo poles with paper streamers that show the breeze
    k.box(3.2, 0.02, 2.9, [0, 0.11, -0.9], sand, { ground: false });
    for (let i = 0; i < 9; i++) k.box(3.1, 0.006, 0.012, [0, 0.123, -2.2 + i * 0.16], new THREE.Color(sand).multiplyScalar(0.9).getHex(), { ground: false });
    for (const [x, z, s] of [[1.2, -2.0, 0.12], [1.35, -1.8, 0.07], [-1.25, -2.1, 0.1], [-1.1, 0.2, 0.06]]) k.sphere(s, [x, 0.12 + s * 0.35, z], stone, { seg: 12, scale: [1.3, 0.6, 1.1] });
    this.streamers = [];
    for (const s of [-1, 1]) {
      const x = s * 1.35, z = -0.4;
      k.cyl(0.022, 0.028, 3.0, [x, 1.5, z], p.wood, { seg: 8 });
      for (const y of [0.6, 1.2, 1.8, 2.4]) k.cyl(0.027, 0.027, 0.018, [x, y, z], new THREE.Color(p.wood).multiplyScalar(0.82).getHex(), { seg: 8 });
      k.sphere(0.085, [x, 3.08, z], p.bulb, { seg: 12, scale: [1, 1.2, 1], glow: true });
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.004).translate(0.25, 0, 0), this.game.material(s < 0 ? p.cloth1 : p.accent, 'matte'));
      m.position.set(x, 2.85, z); this.root.add(m); this.streamers.push(m);
    }
    // the rings: flat hoops of light on thin threads from above
    for (const r of this.rings) {
      const gold = !r.pts, col = gold ? p.gold : r.pts === 14 ? p.blue : r.pts <= 18 ? p.teal : p.purple;
      k.torus(r.r, gold ? 0.018 : 0.024, r.c.toArray(), col, { rot: [Math.PI / 2, 0, 0], seg: 40, tseg: 6, glow: gold });
      if (gold) k.torus(r.r + 0.04, 0.006, r.c.toArray(), p.bulb2, { rot: [Math.PI / 2, 0, 0], seg: 40, tseg: 4, glow: true });
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.sphere(0.014, [r.c.x + Math.cos(a) * r.r, r.c.y, r.c.z + Math.sin(a) * r.r], i % 2 ? p.bulb : p.bulb2, { seg: 6, glow: true }); }
      k.cyl(0.003, 0.003, 1.2, [r.c.x, r.c.y + 0.6, r.c.z], p.dark, { seg: 4, ground: false });
    }
    // the lanterns' own glowing paper (a material each, so each can glow on its own)
    this.lanterns = [];
    this.wt = 0;
    this.onStep(dt => this._step(dt));
    this._decor();
  }

  // ---- round six: low behind the garden (well under where the lanterns float), a timber gate frames an ice cliff, bamboo,
  // stone lanterns, a hot pool and crystals; a rack of spare lanterns waits on the left. All static, nothing collides.
  _decor() {
    const k = this.kit, p = this.pal, Z = this.zen = zen(k, p);
    Z.gate({ x: 1.5, z: -2.45, h: 2.15 });
    Z.rake(-1.6, 1.6, -2.4, -2.95, { step: 0.11 });
    Z.cliff(-1.7, 1.7, -3.1, { h: 1.05, d: 0.32 });
    Z.bamboo(-1.35, -2.75, { n: 5, h: 2.1 });
    Z.bamboo(1.4, -2.7, { n: 4, h: 1.9, r: 0.15 });
    Z.lantern(-0.75, -2.7, 1.05); Z.lantern(0.85, -2.72, 0.9);
    Z.pool(0.05, -2.72, 0.26);
    Z.crystal(-0.35, -2.85, 1.0); Z.crystal(0.5, -2.9, 0.75, { glow: false });
    Z.rock(1.2, -1.45, 0.1); Z.rock(-1.3, -1.2, 0.08);
    // a rack of spare paper lanterns (unlit) on a low bamboo frame, left of the garden
    const rx = -1.1, rz = -1.05;
    for (const s of [-1, 1]) k.cyl(0.015, 0.018, 0.75, [rx + s * 0.22, 0.47, rz], Z.timber, { seg: 6 });
    k.cyl(0.013, 0.013, 0.5, [rx, 0.82, rz], Z.timber, { rot: [0, 0, Math.PI / 2], seg: 6 });
    for (let i = 0; i < 3; i++) {
      const x = rx - 0.13 + i * 0.13;
      k.cyl(0.002, 0.002, 0.08, [x, 0.78, rz], p.dark, { seg: 3, ground: false });
      k.lathe([[0.03, -0.06], [0.045, -0.02], [0.048, 0.02], [0.02, 0.06], [0, 0.065]], [x, 0.67, rz], [p.cream, p.pink, p.bulb2][i], { seg: 12, ground: false });
    }
    this.onStep(dt => Z.glow(dt));
  }
  award(points, label, pos) { super.award(points, label, pos); this.zen?.flash(); }
  makeAce(pos) { const was = this.ace; super.makeAce(pos); if (!was) this.zen?.flash(true); }

  // the bench (lanterns sit on it) and the stone brazier behind it, both at the player's fit
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal, stone = p.stone ?? p.metal;
    k.box(0.72, 0.04, 0.2, [0, 0.7, 0], p.wood);
    for (const s of [-1, 1]) k.box(0.05, 0.68, 0.16, [s * 0.32, 0.34, 0], new THREE.Color(p.wood).multiplyScalar(0.85).getHex());
    k.cyl(0.07, 0.11, FLAME.y - 0.12, [0, (FLAME.y - 0.12) / 2, FLAME.z], stone, { seg: 10 });
    k.lathe([[0.05, FLAME.y - 0.14], [0.13, FLAME.y - 0.06], [0.15, FLAME.y - 0.02]], [0, 0, FLAME.z], p.dark, { seg: 16 });
    k.cone(0.045, 0.13, [0, FLAME.y + 0.02, FLAME.z], p.accent, { seg: 10, glow: true });
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; k.sphere(0.018, [Math.cos(a) * 0.07, FLAME.y - 0.06, FLAME.z + Math.sin(a) * 0.07], i % 2 ? p.red : p.accent, { seg: 6, glow: true, ground: false }); }
    for (const y of [0.2, FLAME.y - 0.3]) k.cyl(0.095 - y * 0.02, 0.1 - y * 0.02, 0.025, [0, y, FLAME.z], new THREE.Color(stone).multiplyScalar(0.8).getHex(), { seg: 10 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; k.box(0.05, 0.06, 0.05, [Math.cos(a) * 0.1, 0.03, FLAME.z + Math.sin(a) * 0.1], stone, { rot: [0, -a, 0] }); }
    for (const s of [-1, 1]) k.box(0.05, 0.03, 0.22, [s * 0.36, 0.735, 0], p.dark);
    k.cone(0.026, 0.09, [0, FLAME.y + 0.03, FLAME.z], p.yellow, { seg: 8, glow: true });
    for (const y of [0.25, 0.42]) k.torus(0.13 + y * 0.12, 0.003, [0, FLAME.y + y, FLAME.z], p.bulb2, { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 3, glow: true });
    k.commit();
    return g;
  }
  slotPos(i) { return this.tray.localToWorld(new V3(-0.27 + i * 0.18, 0.72 + 0.135, 0)); }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }
  flameAt() { return this.tray.localToWorld(new V3(0, FLAME.y, FLAME.z)); }

  makeItem(i) {
    const p = this.pal, tint = [p.cream, p.pink, p.bulb2, p.white][i % 4];
    const bag = new THREE.LatheGeometry([[0.062, -0.12], [0.08, -0.06], [0.09, 0.03], [0.078, 0.1], [0.03, 0.128], [0, 0.13]].map(([r, y]) => new THREE.Vector2(r, y)), 16);
    const mat = new THREE.MeshPhongMaterial({ color: tint, emissive: new THREE.Color(p.bulb), emissiveIntensity: 0.05, shininess: 20, side: THREE.DoubleSide });
    const t = this.kit.thing(bag, mat, [0, 1, 0], { type: 'ball', r: LR }, { mat: 'cloth', mass: 0.03, ccd: true, linDamp: 0.2, angDamp: 0.6 });
    const trim = new THREE.Mesh(merged([
      { geom: new THREE.TorusGeometry(0.062, 0.004, 4, 16), color: p.dark, pos: [0, -0.12, 0], rot: [Math.PI / 2, 0, 0] },
      ...[[-0.06, 0.081], [0.03, 0.091], [0.1, 0.079]].map(([y, r]) => ({ geom: new THREE.TorusGeometry(r, 0.0018, 3, 18), color: new THREE.Color(tint).multiplyScalar(0.7).getHex(), pos: [0, y, 0], rot: [Math.PI / 2, 0, 0] })),
      ...[0, 1].map(j => ({ geom: new THREE.BoxGeometry(0.12, 0.002, 0.002), color: p.dark, pos: [0, -0.12, 0], rot: [0, j * Math.PI / 2, 0] })),
    ]), this.game.material(0, 'vertex'));
    const fuel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 8).translate(0, -0.12, 0), this.game.material(p.accent, 'glow'));
    t.mesh.add(trim, fuel);
    const it = this.item(t, { kind: 'lantern', holdOffset: HOLD.clone(), holdRot: [0, 0, 0], radius: LR, dropSpeed: 99 });
    it.mat = mat; it.fl = null; it.heat = 0;
    this.lanterns.push(it);
    return it;
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.wt = 0; this.total = 0; this.passes = 0; this.lastSay = -9;
    for (const it of this.lanterns) { it.fl = null; it.heat = 0; it.obj.visible = true; it.mat.emissiveIntensity = 0.05; it.settleTime = 0.35; it.body.setGravityScale(1, true); }
    this.detail = '';
  }
  toTray(it) {
    if (it.fl) it.fl = null;
    it.heat = 0; it.obj.visible = true; it.mat.emissiveIntensity = 0.05; it.settleTime = 0.35; it.body.setGravityScale(1, true);
    super.toTray(it);
  }

  // ------------------------------------------------------------------ letting go
  onThrow(it) {
    if (this.state !== 'play') return;
    const pos = it.releasePos.clone(), v = it.releaseVel.clone(), speed = v.length();
    if (it.heat < EMPTY) {                        // nothing in it: back on the bench, no lantern used
      this.toTray(it);
      if (this.turnTime - this.lastSay > 2) { this.lastSay = this.turnTime; this.game.fx?.say?.('Warm it over the flame first', pos); }
      return;
    }
    const tipped = speed > TIP_V;
    it.fl = { heat: tipped ? 0 : Math.min(1, it.heat), tipped, age: 0, done: false, p: this.kit.toLocal(pos), v: v.applyQuaternion(this.invQ).multiplyScalar(0.5), passed: new Set() };
    it.settleTime = 99;
    const q = tipped ? this.kit.quatWorld([0.9, 0, 0.5]) : this.kit.quatWorld([0, 0, 0]);
    this.launch(it, pos, it.releaseVel.clone().multiplyScalar(0.5), q, new V3(0, 0.4, 0));
    it.body.setGravityScale(0, true);
    this.log.push({ ev: 'let go', heat: +it.heat.toFixed(2), speed: +speed.toFixed(2), at: it.fl.p.toArray().map(x => +x.toFixed(2)), t: +this.turnTime.toFixed(2) });
    if (tipped) { this.game.audio?.play('nope', { pos }); this.game.fx?.say?.('Too hard! It tipped over.', pos.clone().add(new V3(0, 0.2, 0))); }
    else if (it.heat < 0.45) this.game.fx?.say?.('Not warm enough yet...', pos.clone().add(new V3(0, 0.2, 0)));
    else this.game.audio?.play('whoosh', { pos, strength: 0.15 });
  }

  // ------------------------------------------------------------------ physics rate: warming, flying, the rings
  _step(dt) {
    this.wt += dt;
    const flame = this.flameAt();
    for (const it of this.lanterns) {
      if (it.state === 'held') {
        const c = it.position, dx = Math.hypot(c.x - flame.x, c.z - flame.z), dy = c.y - flame.y;
        if (dx < 0.13 && dy > 0.05 && dy < 0.5) it.heat = Math.min(1, it.heat + dt / FILL_T);
        else it.heat = Math.max(0, it.heat - dt / COOL_HELD);
        continue;
      }
      const f = it.fl;
      if (!f || f.done || it.state === 'rest') continue;
      const prevY = f.p.y;
      flyStep(this.L, f, f.p, f.v, dt, this.wt);
      f.age += dt;
      // rings: rising through the opening
      if (!f.tipped && this.state === 'play') for (const r of this.rings) {
        if (f.passed.has(r) || prevY >= r.c.y || f.p.y < r.c.y) continue;
        if (Math.hypot(f.p.x - r.c.x, f.p.z - r.c.z) < r.r - LR * 0.4) { f.passed.add(r); this._through(it, r); }
      }
      // where the body really is (it can land on the bench or the sand); lead it with the flight's velocity
      const b = it.body, t = b.translation(), real = this.kit.toLocal(new V3(t.x, t.y, t.z));
      const landed = f.p.y < 0.25 || (f.v.y < 0 && f.age > 0.3 && real.y > f.p.y + 0.05);
      if (landed || f.p.y > this.ceil || (f.age > 2 && f.v.y < 0 && f.p.y > this.ceil - 1.2) || f.age > LIFE) { this._end(it, landed); continue; }
      if (real.distanceTo(f.p) > 0.15) { f.p.copy(real); f.v.multiplyScalar(0.3); }
      const vw = f.v.clone().add(f.p.clone().sub(real).multiplyScalar(4)).applyQuaternion(this.rootQ);
      b.setLinvel({ x: vw.x, y: vw.y, z: vw.z }, true);
    }
  }
  _end(it, landed) {
    const f = it.fl; f.done = true;
    it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); it.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    if (landed) { it.body.setGravityScale(1, true); it.mat.emissiveIntensity = 0.05; } else it.obj.visible = false;
    it.settleTime = 0.2;
    this.log.push({ ev: landed ? 'landed' : 'gone', rings: f.passed.size, t: +this.turnTime.toFixed(2) });
  }
  _through(it, r) {
    const at = this.kit.toWorld(r.c);
    this.passes++;
    this.game.audio?.play('ding', { pos: at, strength: 0.6 });
    this.game.fx?.burst?.('sparkle', at, r.pts ? this.pal.bulb2 : this.pal.gold, 0.7);
    this.log.push({ ev: 'ring', pts: r.pts, t: +this.turnTime.toFixed(2) });
    if (!r.pts) {
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.makeAce(at);
      this.detail = 'Through the gold ring!';
      this.later(2.0, () => this.clear());
      return;
    }
    const add = Math.min(r.pts, 99 - this.total);
    if (add > 0) { this.total += add; this.award(add, 'ring!', at.clone().add(new V3(0, 0.25, 0))); }
    this.detail = `${this.passes} ring${this.passes === 1 ? '' : 's'}`;
  }

  afterThrow() {
    if (!this.ace) this.detail = `${this.passes} ring${this.passes === 1 ? '' : 's'} with ${this.used} lantern${this.used === 1 ? '' : 's'}`;
  }

  // ------------------------------------------------------------------ per frame: glow, tug, streamers
  tick(dt) {
    for (const it of this.lanterns) {
      const heat = it.fl ? (it.fl.done ? 0 : it.fl.tipped ? 0 : it.fl.heat) : it.heat;
      it.mat.emissiveIntensity = 0.05 + 0.95 * heat;
      if (it.state === 'held' && it.hand) {
        it._tug = (it._tug || 0) + dt;
        if (it.heat > 0.3 && it._tug > 0.55 - 0.4 * it.heat) { it._tug = 0; it.hand.pulse(0.06 + 0.25 * it.heat, 18); }
        if (it.heat >= 1 && !it._full) { it._full = true; this.game.audio?.play('ding', { pos: it.position, strength: 0.3 }); }
        if (it.heat < 0.9) it._full = false;
      }
    }
    this._draw();
  }
  idleTick() { this._draw(); }
  // held lanterns lift a little in your hand as they fill (drawn only: the hand still holds the ring)
  afterPhysics() {
    super.afterPhysics();
    for (const it of this.lanterns) if (it.state === 'held') it.obj.position.y += 0.025 * it.heat + 0.004 * Math.sin(this.wt * 9) * it.heat;
  }
  _draw() {
    const t = this.wt;
    for (const [i, m] of this.streamers.entries()) {
      const w = windAt(this.L, t, 2.85), yaw = Math.atan2(-w.z, w.x);
      m.rotation.y = yaw + 0.1 * Math.sin(t * 5 + i); m.rotation.z = -0.25 + 0.08 * Math.sin(t * 7 + i * 2);
    }
  }

  aimTargets() { return this.rings.map(r => this.kit.toWorld(r.c)); }

  // ------------------------------------------------------------------ a scripted player
  // For each lantern: picks a ring, holds the lantern over the flame until it is as warm as it can wait for, works out
  // where to let go by floating a pretend lantern on the breeze it reads (from a spot in reach), carries it there, holds
  // still and opens its hand. Skill sets patience, where it really lets go, how still its hand is, and the breeze reading.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = bySkill(skill, BOT[key]);
    P.read = clamp(P.read, 0, 1); P.gold = clamp(P.gold, 0, 1);
    const hq = this.rootQ.clone();
    const handFor = c => this.kit.toWorld(c).sub(HOLD.clone().applyQuaternion(hq));
    const reach = c => { c.x = clamp(c.x, -0.6, 0.6); c.y = clamp(c.y, 1.15 + (this.fitY || 0), 1.85); c.z = clamp(c.z, -0.45, 0.05); return c; };
    // fly a pretend lantern let go at rel (local) with this heat at wind time t0: where does it cross ring r's height?
    const cross = (rel, heat, t0, r, L) => {
      const f = { heat, tipped: false }, p = rel.clone(), v = new V3();
      for (let t = 0; t < 12; t += 1 / 60) {
        const y0 = p.y; flyStep(L, f, p, v, 1 / 60, t0 + t);
        if (y0 < r.c.y && p.y >= r.c.y) return new V3(p.x - r.c.x, 0, p.z - r.c.z);
        if (p.y < 0.2) return null;
      }
      return null;
    };
    let n = 0;
    while (alive() && this.used < N) {
      const it = this.lanterns.find(l => l.state === 'rest');
      if (!it) { await d.wait(side, 0.2); continue; }
      const rings = this.rings, gold = rings.find(r => !r.pts), plain = rings.filter(r => r.pts);
      const r = rnd() < P.gold ? gold : plain[skill > 0.5 ? (n + 1) % plain.length : Math.floor(rnd() * plain.length)];
      n++;
      await d.grab(side, it, handFor(new V3(0.15, 1.3 + (this.fitY || 0), STAND - 0.25)));
      const L = P.read >= 1 ? this.L : { ...this.L, wind: this.L.wind === 'sway' && P.read < 0.5 ? 'steady' : this.L.wind };
      const plan0 = t0 => {
        const rel = reach(r.from.clone());
        let off = null;
        for (let k = 0; k < 8; k++) { off = cross(rel, 0.86, t0, r, L); if (!off) break; rel.x -= off.x; rel.z -= off.z; reach(rel); }
        off = cross(rel, 0.86, t0, r, L);
        return { rel, err: off ? Math.hypot(off.x, off.z) : 9 };
      };
      // warm it over the flame
      const fl = this.kit.toLocal(this.flameAt());
      await d.move(side, handFor(new V3(fl.x, fl.y + 0.22, fl.z)), 0.5, hq);
      const want = clamp(P.heat + P.heatSd * g(), 0.3, 1);
      for (let t = 0; t < 6 && it.heat < want && alive(); t += 0.1) await d.wait(side, 0.1);
      if (!alive()) break;
      // a practised player on a swaying breeze waits over the flame for the right moment
      if (this.L.wind === 'sway' && P.read > 0.5) {
        let bw = 0, be = 9;
        for (let w = 0; w < 8 && be > 0.04; w += 0.25) { const c = plan0(this.wt + w + 1.4); if (c.err < be - 0.01) { be = c.err; bw = w; } }
        bw = Math.max(0, bw + g() * (1 - P.read) * 3);   // a less practised eye picks the moment roughly
        if (bw > 0) await d.wait(side, bw);
      }
      // where to let it go: start under the ring, move by the miss, a few times (a practised player also picks the moment)
      const plan = (t0, heat, from) => {
        const rel = reach(from.clone());
        let off = null;
        for (let k = 0; k < 8; k++) { off = cross(rel, heat, t0, r, L); if (!off) break; rel.x -= off.x; rel.z -= off.z; reach(rel); }
        return rel;
      };
      const err = new V3(P.pos * g(), P.pos * 0.5 * g(), P.pos * g());
      let at = reach(plan(this.wt + 1.4, it.heat - 0.07, r.from).add(err));
      await d.move(side, handFor(at), 0.9, hq);
      // a last look before letting go: how warm it still is, how the breeze is now (a small correction)
      at = reach(plan(this.wt + 0.45, it.heat - 0.03, at.clone().sub(err)).add(err));
      await d.move(side, handFor(at), 0.25, hq);
      await d.wait(side, 0.15);
      // open the hand (a less practised player is still moving it)
      const sp = Math.abs(P.toss * (0.8 + 0.6 * g())), dir = new V3(g(), 0.6 + Math.abs(g()), g()).normalize().applyQuaternion(hq);
      await d.custom(side, (h, t, dt) => { h.pos.addScaledVector(dir, sp * dt); h.aimPos.copy(h.pos); if (t > 0.12) { h.grip = 0; h.trigger = 0; return true; } return false; });
      await d.move(side, this.kit.toWorld([0.3, 1.0, STAND]), 0.4);
      // watch it go before the next one
      await d.wait(side, 0.6);
    }
  }
}

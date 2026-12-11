// SUCTION-CUP ARCHERY: a toy bow and three suction-cup arrows at painted round targets.
// Hold the bow in one hand (grip). With the other hand take an arrow from the quiver, bring its end to the string (it
// clicks on), pull back and let go. The further you pull, the faster it flies: the string shows how far you have drawn.
// Real-life trick: archers aim with the bow hand and keep the drawing hand still at the same spot by the cheek every time,
// so every arrow gets the same power. Short draws drop low, so you aim a little higher.
// Flight: the fletching turns the arrow to face where it flies, with a little drag. The suction cup sticks only when it
// meets the smooth target face square enough and fast enough; anything else bounces off.
// Points per arrow (Straw Target): X 30, gold 25, red 18, blue 12, black 7, white 3. ACE: an arrow in the tiny X.
// Layouts: 0 Straw Target (one target on an easel), 1 Rail Rider (the target rides slowly to and fro on an overhead
// rail: lead it), 2 Near and Far (a big near target for safe points, a far one higher up that pays more and holds the X).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { GROUP_HELD } from '../core/phys.js';
import { Booth, botNoise } from './base.js';
import { velForSpeed, assist } from '../core/throw.js';

// rings: outer radius, points, label, colour key (an 'X!' ring is the ACE)
const MAIN = [[0.027, 30, 'X!', 'yellow'], [0.07, 25, 'gold', 'gold'], [0.14, 18, 'red', 'red'], [0.21, 12, 'blue', 'blue'], [0.28, 7, 'black', 'dark'], [0.35, 3, 'white', 'white']];
const RIDER = [[0.028, 30, 'X!', 'yellow'], [0.075, 25, 'gold', 'gold'], [0.15, 18, 'red', 'red'], [0.225, 12, 'blue', 'blue'], [0.3, 7, 'black', 'dark'], [0.36, 3, 'white', 'white']];
const NEAR = [[0.065, 22, 'gold', 'gold'], [0.13, 16, 'red', 'red'], [0.195, 11, 'blue', 'blue'], [0.26, 7, 'black', 'dark'], [0.32, 4, 'white', 'white']];
const FAR = [[0.033, 30, 'X!', 'yellow'], [0.08, 30, 'gold', 'gold'], [0.16, 22, 'red', 'red'], [0.24, 15, 'blue', 'blue'], [0.32, 9, 'black', 'dark'], [0.4, 5, 'white', 'white']];
const LAYOUTS = [
  { name: 'Straw Target', d: 5, targets: [{ x: 0, y: 1.35, z: -4.4, rings: MAIN }] },
  { name: 'Rail Rider', d: 5, targets: [{ x: 0, y: 1.35, z: -4.3, rings: RIDER, slide: { A: 0.7, P: 9 } }] },
  { name: 'Near and Far', d: 6.6, targets: [{ x: -0.62, y: 1.2, z: -3.0, rings: NEAR, near: true }, { x: 0.48, y: 1.55, z: -5.9, rings: FAR }] },
];
const NOCK0 = new V3(0, 0.035, 0.09), REST = new V3(0, 0.035, -0.03), BRACE = 0.12;   // bow-local string and arrow rest
const TIP_TOP = new V3(0, 0.42, 0.075), TIP_BOT = new V3(0, -0.42, 0.075);
const MAX_DRAW = 0.5, MIN_DRAW = 0.07, V_MIN = 4, V_MAX = 15;   // draw (m past brace) -> arrow speed (m/s)
const ARROW_L = 0.71, NOCK_R = 0.11;                            // tip distance from the nock; how close the nock must come
const speedFor = draw => V_MIN + (V_MAX - V_MIN) * clamp(draw / MAX_DRAW, 0, 1);
const drawFor = speed => clamp((speed - V_MIN) / (V_MAX - V_MIN), 0, 1) * MAX_DRAW;
// The controller's pointing ray relative to its grip (2026-12-09 precision pass). On a headset people point with the ray;
// the grip pose runs along the handle (tilted), so the bow faces where the controller points. The tests and the desktop
// have no separate ray (identity), so the bots and the PC controls behave as before.
const aimRel = (game, h, out = new Q()) => game.input.mode === 'xr' && h?.connected ? out.copy(h.quat).invert().multiply(h.aimQuat).normalize() : out.identity();
const lookQ = (dir, up = new V3(0, 1, 0)) => {
  const z = dir.clone().normalize().negate();
  let x = new V3().crossVectors(up, z); if (x.lengthSq() < 1e-8) x = new V3(1, 0, 0); x.normalize();
  const y = new V3().crossVectors(z, x);
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
};

// ------------------------------------------------------------------ boardwalk dressing (round six detail pass)
// Static only, merged by the kit, never a collider: a carved marquee gate, rope and brass on the counter, a seaside
// diorama behind the targets. Copied per booth on purpose (one file per booth); each booth composes its own scene.
const fr = x => x - Math.floor(x);
const tint = (c, i, a = 0.07) => new THREE.Color(c).multiplyScalar(1 - a + 2 * a * fr(Math.sin(i * 12.9898 + 4.1) * 43758.5453));
// a carved, painted post: a plinth, brass bands, a turned capital and a gold finial
function carvedPost(k, p, x, z, h, i = 0) {
  k.box(0.2, 0.14, 0.2, [x, 0.07, z], tint(p.trim, i));
  k.box(0.16, 0.04, 0.16, [x, 0.16, z], p.gold);
  k.cyl(0.048, 0.06, h - 0.32, [x, 0.18 + (h - 0.32) / 2, z], tint(p.post, i), { seg: 10 });
  for (let j = 0; j < 4; j++) k.cyl(0.066, 0.066, 0.028, [x, 0.42 + j * (h - 0.75) / 3, z], j % 2 ? p.cloth1 : p.gold, { seg: 12 });
  k.lathe([[0.05, 0], [0.085, 0.04], [0.068, 0.08], [0.1, 0.12], [0.1, 0.15], [0.03, 0.17]], [x, h - 0.15, z], tint(p.trim, i + 3), { seg: 12 });
  k.sphere(0.045, [x, h + 0.06, z], p.gold, { seg: 10 });
  k.cone(0.016, 0.08, [x, h + 0.13, z], p.gold, { seg: 6 });
}
// a marquee gate: two carved posts, an arched sign board lined with bulbs, a striped valance and a brass star crest
function marqueeGate(k, p, { w, z, h = 2.35, rise = 0.24, seed = 0, valance = true }) {
  const hw = w / 2, n = 14, arc = x => h + rise * (1 - (x / hw) ** 2);
  for (const s of [-1, 1]) carvedPost(k, p, s * hw, z, h, seed + (s > 0 ? 1 : 0));
  for (let i = 0; i < n; i++) {
    const x0 = -hw + w * i / n, x1 = -hw + w * (i + 1) / n, y0 = arc(x0), y1 = arc(x1);
    const len = Math.hypot(x1 - x0, y1 - y0) * 1.02, a = Math.atan2(y1 - y0, x1 - x0), xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
    const nx = -Math.sin(a), ny = Math.cos(a);
    k.box(len, 0.15, 0.05, [xm, ym, z], tint(p.wall, i + seed), { rot: [0, 0, a], ground: false });
    k.box(len, 0.028, 0.065, [xm + nx * 0.085, ym + ny * 0.085, z], p.cloth1, { rot: [0, 0, a], ground: false });
    k.box(len, 0.028, 0.065, [xm - nx * 0.085, ym - ny * 0.085, z], p.trim, { rot: [0, 0, a], ground: false });
    k.sphere(0.022, [xm, ym, z + 0.035], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    if (valance) {
      k.box(len * 0.99, 0.15, 0.012, [xm - nx * 0.17, ym - ny * 0.17, z + 0.012], i % 2 ? p.cloth1 : p.cloth2, { rot: [0, 0, a], ground: false });
      k.cyl(len / 2, len / 2, 0.012, [xm - nx * 0.245, ym - ny * 0.245, z + 0.012], i % 2 ? p.cloth1 : p.cloth2, { rot: [Math.PI / 2, 0, 0], seg: 10, ground: false });
    }
  }
  // the crest: a brass medallion with a painted ring and a star of rays, a warm bulb in the middle
  const cy = arc(0) + 0.16;
  k.cyl(0.17, 0.17, 0.035, [0, cy, z + 0.01], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false });
  k.cyl(0.13, 0.13, 0.04, [0, cy, z + 0.012], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false });
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, l = i % 2 ? 0.07 : 0.11; k.box(0.022, l, 0.012, [Math.sin(a) * l / 2, cy + Math.cos(a) * l / 2, z + 0.036], i % 2 ? p.cream : p.gold, { rot: [0, 0, -a], ground: false }); }
  k.sphere(0.03, [0, cy, z + 0.04], p.bulb2, { glow: true, seg: 8 });
  return cy;
}
// rope and brass along the counter: a rope rail on the front edge, brass corners, gold diamonds, marquee bulbs below
function counterTrim(k, p, W, seed = 0) {
  k.cyl(0.014, 0.014, W - 0.1, [0, 0.905, -0.435], tint(p.sand ?? p.cream, seed), { rot: [0, 0, Math.PI / 2], seg: 6 });
  for (let i = 0; i < Math.floor((W - 0.1) / 0.08); i++) k.box(0.006, 0.03, 0.03, [-(W - 0.1) / 2 + 0.04 + i * 0.08, 0.905, -0.435], tint(p.wood, i), { rot: [0.6, 0, 0], ground: false });
  for (const s of [-1, 1]) { k.box(0.07, 0.075, 0.07, [s * (W / 2 - 0.01), 0.96, -0.44], p.gold); k.sphere(0.022, [s * (W / 2 - 0.01), 1.015, -0.44], p.gold, { seg: 8 }); }
  const sw = (W - 0.3) / 6;
  for (let i = 1; i < 6; i++) k.box(0.07, 0.07, 0.012, [-(W - 0.3) / 2 + sw * i, 0.45, -0.442], p.gold, { rot: [0, 0, Math.PI / 4] });
  for (let i = 0; i <= Math.round((W - 0.3) / 0.32); i++) k.sphere(0.016, [-(W - 0.3) / 2 + i * (W - 0.3) / Math.round((W - 0.3) / 0.32), 0.78, -0.438], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 5 });
}
// a flat painted cloud of overlapping puffs
function cloud(k, p, x, y, z, s = 1, seed = 0) {
  for (let i = 0; i < 4; i++) k.sphere((0.22 - Math.abs(i - 1.5) * 0.05) * s, [x + (i - 1.5) * 0.2 * s, y + (i % 2) * 0.05 * s, z], tint(p.white, i + seed, 0.03), { scale: [1, 0.72, 0.35], seg: 10, ground: false, shade: 0 });
}
// any hit: a little sparkle where it happened (on top of the base's popup, chime and buzz)
function hitSpark(booth, pos, color) { if (pos) booth.game.fx?.burst?.('sparkle', pos, color ?? booth.pal.bulb2, 0.6); }

export default class Archery extends Booth {
  static info = {
    id: 'archery', name: 'Suction-Cup Archery', icon: 'bow',
    how: 'Put an arrow on the string, pull back, let go.', ace: 'An arrow in the tiny X at the center',
    items: 3,                       // arrows; the bow is an extra item made in build() (a tool), the turn ends after the third arrow
    shell: { w: 3, d: 5 },
    settleMax: 5,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  constructor(game, slot) {
    super(game, slot);
    // Near and Far needs a longer booth
    const d = LAYOUTS[this.variant]?.d;
    if (d && d !== this.info.shell.d) this.info = { ...this.info, shell: { ...this.info.shell, d } };
  }

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.tg = L.targets.map(t => ({ ...t, R: t.rings[t.rings.length - 1][0], t0: 0, cur: new V3(t.x, t.y, t.z) }));
    for (const t of this.tg) {
      if (t.slide) this.buildSlider(t); else this.buildTarget(t);
    }
    // a soft backstop curtain behind it all (catches what misses), and the hay bales
    const back = Math.min(...this.tg.map(t => t.z)) - 0.55;
    k.box(2.7, 2.3, 0.05, [0, 1.15, back], p.cloth2, { collide: true, mat: 'cloth' });
    k.stripes(2.6, 0.7, 0.01, 9, [0, 1.85, back + 0.03], [p.cloth1, p.cloth2]);
    for (const s of [-1, 1]) k.box(0.08, 2.45, 0.08, [s * 1.38, 1.22, back], p.post, { collide: true, mat: 'wood' });
    const bale = (x, y, z, ry) => {
      k.box(0.62, 0.36, 0.4, [x, y + 0.18, z], p.yellow, { rot: [0, ry, 0], collide: true, mat: 'cloth' });
      for (const o of [-0.17, 0.17]) k.box(0.025, 0.37, 0.41, [x + Math.cos(ry) * o, y + 0.18, z - Math.sin(ry) * o], p.wood, { rot: [0, ry, 0], collide: false });
    };
    const bz = back + 0.35;
    bale(-0.95, 0.1, bz, 0.12); bale(-0.95, 0.46, bz - 0.02, -0.08); bale(0.98, 0.1, bz + 0.05, -0.15);
    // strings of flags across the booth
    for (const z of [-1.7, -3.1]) {
      k.cyl(0.005, 0.005, 2.9, [0, 2.25, z], p.cream, { rot: [0, 0, Math.PI / 2], seg: 4 });
      for (let i = -6; i <= 6; i++) k.cone(0.045, 0.1, [i * 0.22, 2.19, z], [p.red, p.yellow, p.blue, p.green][(i + 6) % 4], { rot: [Math.PI, 0, 0], seg: 3 });
    }

    // a stand for the bow on the other side of the player (moved for each player's line and hand in setup())
    this.stand = new THREE.Group();
    const sk = new Kit(this.game, this.stand, this);
    sk.cyl(0.025, 0.03, 0.62, [0, 0.31, 0], p.post, { seg: 8 });
    sk.box(0.16, 0.03, 0.08, [0, 0.63, 0], p.wood);
    for (const s of [-1, 1]) sk.box(0.025, 0.07, 0.06, [s * 0.065, 0.67, 0], p.trim);
    sk.commit();
    this.root.add(this.stand);
    this.stand.position.copy(this.standLocal());

    this.arrows = [];
    this.nocked = null; this.nockHand = null; this.lastDraw = 0;
    // the bow is item 0 (the base makes the arrows after build(), so they follow it in this.items)
    this.items.push(this.makeBow());
    this.bow.index = 0;
    this.onStep(dt => this.flight(dt));
    this.dress();
  }

  // ---- the look (static, no colliders): a marquee gate, the curtain's brass, and past the back an archers' meadow on the
  // dunes: two striped pavilions with pennants, a tall flag pole, a quiver stand, clouds over the sea
  dress() {
    const k = this.kit, p = this.pal, D = this.info.shell.d;
    const back = Math.min(...this.tg.map(t => t.z)) - 0.55;
    marqueeGate(k, p, { w: 2.62, z: -1.3, seed: 11 });
    counterTrim(k, p, 3.0, 11);
    for (let i = 0; i < 9; i++) k.torus(0.018, 0.006, [-1.2 + i * 0.3, 2.22, back + 0.03], p.gold, { seg: 10, tseg: 4 });
    for (const s of [-1, 1]) {
      k.box(0.13, 0.04, 0.13, [s * 1.38, 2.46, back], p.gold);
      k.sphere(0.05, [s * 1.38, 2.53, back], p.gold, { seg: 10 });
      k.cone(0.018, 0.1, [s * 1.38, 2.62, back], p.gold, { seg: 6 });
      for (let j = 0; j < 3; j++) k.cyl(0.055, 0.055, 0.025, [s * 1.38, 0.55 + j * 0.6, back], j % 2 ? p.cloth1 : p.gold, { seg: 8 });
    }
    // the bales get twine knots and loose straw
    for (let i = 0; i < 10; i++) k.box(0.12, 0.006, 0.006, [-1.25 + (i % 5) * 0.1 + (i > 4 ? 2.05 : 0), 0.13, back + 0.6 + (i % 3) * 0.05], tint(p.yellow, i, 0.12), { rot: [0, i * 0.7, 0.1], ground: false });
    // a quiver stand by the right bale: a cream quiver with spare arrows (decoration)
    k.cyl(0.05, 0.04, 0.36, [1.15, 0.65, back + 0.55], p.cloth1, { seg: 10, rot: [0.15, 0, 0.1] });
    k.cyl(0.054, 0.054, 0.03, [1.15, 0.8, back + 0.57], p.gold, { seg: 10, rot: [0.15, 0, 0.1] });
    for (let i = 0; i < 4; i++) { k.cyl(0.004, 0.004, 0.3, [1.13 + (i % 2) * 0.03, 0.95, back + 0.55 + (i >> 1) * 0.03], p.white, { seg: 4, rot: [0.15, 0, 0.1] }); k.box(0.002, 0.03, 0.06, [1.11 + (i % 2) * 0.03 - 0.01, 1.08, back + 0.57 + (i >> 1) * 0.03], [p.yellow, p.blue, p.green, p.red][i], { rot: [0.15, 0, 0.1] }); }
    // the meadow past the back: two pavilions, a flag pole, dunes, clouds
    const pav = (x, z, r, h, c1, seed) => {
      const nP = 14;
      for (let i = 0; i < nP; i++) { const a = (i + 0.5) / nP * Math.PI * 2; k.box(2 * Math.PI * r / nP * 1.03, h, 0.012, [x + Math.cos(a) * r, h / 2 + 0.02, z + Math.sin(a) * r], i % 2 ? c1 : p.cloth2, { rot: [0, Math.PI / 2 - a, 0], shade: 0.12 }); }
      k.cone(r * 1.22, r * 1.3, [x, h + r * 0.65, z], tint(c1, seed), { seg: 14 });
      for (let i = 0; i < nP; i++) { const a = (i + 0.5) / nP * Math.PI * 2; k.sphere(0.07, [x + Math.cos(a) * r * 1.15, h - 0.02, z + Math.sin(a) * r * 1.15], i % 2 ? p.cloth2 : c1, { seg: 6, scale: [1, 0.7, 0.4], ground: false }); }
      k.cyl(0.015, 0.015, 0.5, [x, h + r * 1.3 + 0.25, z], p.post, { seg: 6 });
      k.sphere(0.03, [x, h + r * 1.3 + 0.5, z], p.gold, { seg: 8 });
      k.cone(0.07, 0.26, [x + 0.13, h + r * 1.3 + 0.43, z], tint(p.yellow, seed), { rot: [0, 0, -Math.PI / 2], seg: 3, scale: [1, 1, 0.15], ground: false });
      k.sphere(0.035, [x, h * 0.55, z + r + 0.02], p.bulb2, { glow: true, seg: 8 });
    };
    pav(-1.0, -D - 0.8, 0.5, 1.9, p.cloth1, 1);
    pav(1.05, -D - 1.0, 0.42, 1.7, p.blue, 4);
    k.cyl(0.025, 0.035, 3.6, [0.05, 1.8, -D - 0.55], p.post, { seg: 8 });
    k.sphere(0.045, [0.05, 3.63, -D - 0.55], p.gold, { seg: 8 });
    k.box(0.5, 0.3, 0.012, [0.32, 3.38, -D - 0.55], p.cloth1, { ground: false });
    k.box(0.5, 0.1, 0.014, [0.32, 3.38, -D - 0.55], p.cloth2, { ground: false });
    for (const [x, z, r] of [[-0.3, -D - 0.9, 0.6], [0.6, -D - 1.3, 0.55], [-1.6, -D - 1.2, 0.45]]) k.sphere(r, [x, 0.3, z], tint(p.sand, x * 9), { scale: [1.6, 0.6, 0.9], seg: 14, shade: 0.1 });
    for (let i = 0; i < 10; i++) k.cone(0.03, 0.3 + (i % 3) * 0.06, [-1.4 + i * 0.3, 0.75, -D - 0.45 - (i % 2) * 0.2], tint(p.green, i, 0.15), { seg: 4, rot: [0, 0, ((i % 5) - 2) * 0.12] });
    cloud(k, p, -0.2, 3.3, -D - 1.6, 1.2, 3);
    cloud(k, p, 1.5, 2.95, -D - 1.5, 0.75, 8);
  }

  award(points, label, pos) { super.award(points, label, pos); hitSpark(this, pos); }

  // the painted face, ring by ring: parts for merged() (centred on the face, facing +z)
  faceParts(rings, z0 = 0) {
    const p = this.pal, out = [], n = rings.length;
    for (let i = n - 1; i >= 0; i--) {
      const [r, , , ck] = rings[i];
      out.push({ geom: new THREE.CylinderGeometry(r, r, 0.02, 40), color: p[ck], rot: [Math.PI / 2, 0, 0], pos: [0, 0, z0 - 0.01 + (n - 1 - i) * 0.0015] });
    }
    for (const [r] of rings.slice(1)) out.push({ geom: new THREE.TorusGeometry(r, 0.0025, 4, 48), color: p.dark, pos: [0, 0, z0 + 0.011] });
    if (rings[0][2] === 'X!') for (const a of [Math.PI / 4, -Math.PI / 4]) out.push({ geom: new THREE.BoxGeometry(0.03, 0.005, 0.003), color: p.dark, rot: [0, 0, a], pos: [0, 0, z0 + 0.012] });
    return out;
  }

  // a target on an easel (static): the straw boss, the painted face, legs, flags and a lamp
  buildTarget(t) {
    const k = this.kit, p = this.pal, R = t.R, s2 = R / 0.35;
    k.box(0.86 * s2, 0.86 * s2, 0.2, [t.x, t.y, t.z - 0.12], p.cream, { collide: true, mat: 'cloth' });
    for (const sy of [-1, 1]) k.box(0.9 * s2, 0.04, 0.22, [t.x, t.y + sy * 0.25 * s2, t.z - 0.12], p.yellow, { collide: false });
    const g = merged(this.faceParts(t.rings));
    g.translate(t.x, t.y, t.z);
    k.parts.push(g);
    k.colCyl(R, 0.02, [t.x, t.y, t.z - 0.01], [Math.PI / 2, 0, 0], 'plastic');
    const legH = t.y + 0.15;
    for (const s of [-1, 1]) k.box(0.05, legH, 0.05, [t.x + s * 0.32 * s2, legH / 2, t.z - 0.2], p.post, { rot: [0.18, 0, s * 0.08], collide: true, mat: 'wood' });
    k.box(0.05, legH * 0.87, 0.05, [t.x, legH * 0.43, t.z - 0.55], p.post, { rot: [-0.35, 0, 0], collide: false });
    for (const s of [-1, 1]) {
      k.cyl(0.006, 0.006, 0.3, [t.x + s * 0.43 * s2, t.y + 0.56 * s2, t.z - 0.12], p.post, { seg: 6 });
      k.cone(0.06, 0.12, [t.x + s * 0.43 * s2 + s * 0.05, t.y + 0.56 * s2 + 0.1, t.z - 0.12], s > 0 ? p.cloth1 : p.accent, { rot: [0, 0, -s * Math.PI / 2], seg: 3 });
    }
    k.sphere(0.035, [t.x, t.y + 0.52 * s2, t.z - 0.05], p.bulb, { glow: true, seg: 8 });
  }

  // a target that rides an overhead rail (Rail Rider): a trolley, two straps and the target, moved every physics step
  buildSlider(t) {
    const k = this.kit, p = this.pal, railY = 2.35;
    k.box(2.7, 0.07, 0.1, [0, railY, t.z - 0.1], p.trim, { collide: false });
    for (const s of [-1, 1]) {
      k.box(0.09, railY + 0.05, 0.09, [s * 1.36, (railY + 0.05) / 2, t.z - 0.1], p.post, { collide: true, mat: 'wood' });
      k.sphere(0.045, [s * 1.36, railY + 0.1, t.z - 0.1], p.bulb, { glow: true, seg: 8 });
      k.box(0.05, 0.25, 0.14, [s * 1.18, railY - 0.1, t.z - 0.1], p.wood, { collide: false });   // end stops
    }
    const hang = railY - t.y;
    const parts = [
      { geom: new THREE.BoxGeometry(0.86, 0.86, 0.2), color: p.cream, pos: [0, 0, -0.12] },
      { geom: new THREE.BoxGeometry(0.9, 0.04, 0.22), color: p.yellow, pos: [0, 0.25, -0.12] },
      { geom: new THREE.BoxGeometry(0.9, 0.04, 0.22), color: p.yellow, pos: [0, -0.25, -0.12] },
      { geom: new THREE.BoxGeometry(0.3, 0.1, 0.16), color: p.wood, pos: [0, hang - 0.06, -0.1] },
      { geom: new THREE.SphereGeometry(0.035, 8, 6), color: p.dark, pos: [-0.09, hang, -0.1] },
      { geom: new THREE.SphereGeometry(0.035, 8, 6), color: p.dark, pos: [0.09, hang, -0.1] },
      ...this.faceParts(t.rings),
    ];
    for (const s of [-1, 1]) parts.push({ geom: new THREE.BoxGeometry(0.03, hang - 0.45, 0.02), color: p.cloth1, pos: [s * 0.3, 0.43 + (hang - 0.45) / 2 - 0.02, -0.12] });
    const shapes = [{ type: 'box', hx: 0.43, hy: 0.43, hz: 0.1, pos: new V3(0, 0, -0.12) }, { type: 'cyl', r: t.R, hh: 0.01, pos: new V3(0, 0, -0.01), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }];
    t.thing = k.thing(merged(parts), this.game.material(0, 'vertex'), [t.x, t.y, t.z], shapes, { kind: 'kinematic', mat: 'cloth' });
  }

  // where target t is (booth-local face centre) at physics time `time`
  centerAt(t, time) {
    if (!t.slide) return new V3(t.x, t.y, t.z);
    return new V3(t.x + t.slide.A * Math.sin(2 * Math.PI * (time - t.t0) / t.slide.P), t.y, t.z);
  }

  makeItem(i) { return this.makeArrow(i); }

  makeBow() {
    const p = this.pal;
    const limb = s => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new V3(0, s * 0.09, -0.005), new V3(0, s * 0.3, -0.085), TIP_TOP.clone().setY(s * TIP_TOP.y)), 10, 0.011, 6);
    const geo = merged([
      { geom: new THREE.BoxGeometry(0.03, 0.2, 0.04), color: p.wood },
      { geom: new THREE.CylinderGeometry(0.019, 0.019, 0.09, 10), color: p.cloth1, pos: [0, -0.025, 0.004] },
      { geom: new THREE.BoxGeometry(0.02, 0.012, 0.05), color: p.dark, pos: [0, 0.03, -0.015] },
      { geom: limb(1), color: p.trim }, { geom: limb(-1), color: p.trim },
      { geom: new THREE.SphereGeometry(0.014, 8, 6), color: p.gold, pos: TIP_TOP.toArray() },
      { geom: new THREE.SphereGeometry(0.014, 8, 6), color: p.gold, pos: TIP_BOT.toArray() },
      // looks only: a leather wrap on the grip, brass bands where the limbs meet the riser, horn tips, an arrow shelf
      ...[-0.06, -0.04, -0.02, 0.0].map(y => ({ geom: new THREE.TorusGeometry(0.0195, 0.0032, 4, 14), color: p.dark, pos: [0, y, 0.004], rot: [Math.PI / 2, 0, 0] })),
      ...[1, -1].map(s => ({ geom: new THREE.CylinderGeometry(0.02, 0.02, 0.014, 10), color: p.gold, pos: [0, s * 0.095, -0.004] })),
      ...[1, -1].map(s => ({ geom: new THREE.ConeGeometry(0.01, 0.04, 8), color: p.cream, pos: [0, s * (TIP_TOP.y + 0.022), TIP_TOP.z], rot: [s > 0 ? 0 : Math.PI, 0, 0] })),
      { geom: new THREE.BoxGeometry(0.034, 0.006, 0.03), color: p.gold, pos: [0, 0.024, -0.03] },
      { geom: new THREE.SphereGeometry(0.008, 8, 6), color: p.cloth1, pos: [0.016, 0.06, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], [{ type: 'ball', r: 0.012, pos: new V3(0, -0.1, 0.01) }], { mat: 'wood', mass: 0.5, kind: 'dynamic' });
    const bow = this.item(t, { kind: 'bow', tool: true, holdOffset: new V3(0, -0.005, -0.035), holdRot: [0, 0, 0], radius: 0.2 });
    // the string: two thin pieces from the limb tips to the nocking point, redrawn every frame
    const sg = new THREE.CylinderGeometry(0.0022, 0.0022, 1, 5); sg.translate(0, 0.5, 0);
    const sm = this.game.material(p.cream, 'matte');
    this.string = [new THREE.Mesh(sg, sm), new THREE.Mesh(sg, sm)];
    for (const s of this.string) t.mesh.add(s);
    this.bow = bow;
    this.drawString(null);
    return bow;
  }

  makeArrow(i) {
    const p = this.pal, fl = [p.yellow, p.blue, p.green][i % 3];
    // origin at the nock (the end you hold); the suction cup points down -Z
    const parts = [
      { geom: new THREE.CylinderGeometry(0.0045, 0.0045, 0.66, 8), color: p.white, pos: [0, 0, -0.35], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.02, 0.006, 0.026, 14), color: p.red, pos: [0, 0, -ARROW_L + 0.013], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.006, 0.006, 0.014, 8), color: p.dark, pos: [0, 0, -0.008], rot: [Math.PI / 2, 0, 0] },
      // looks only: painted cresting bands by the fletching and a gold ferrule behind the cup
      ...[-0.13, -0.145, -0.16].map((z, j) => ({ geom: new THREE.CylinderGeometry(0.0049, 0.0049, j === 1 ? 0.01 : 0.004, 8), color: j === 1 ? fl : p.dark, pos: [0, 0, z], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.CylinderGeometry(0.0065, 0.0055, 0.02, 8), color: p.gold, pos: [0, 0, -ARROW_L + 0.035], rot: [Math.PI / 2, 0, 0] },
    ];
    for (let k = 0; k < 3; k++) parts.push({ geom: new THREE.BoxGeometry(0.0014, 0.022, 0.07), color: k ? fl : p.white, pos: [Math.sin(k * 2.094) * 0.012, Math.cos(k * 2.094) * 0.012, -0.07], rot: [0, 0, -k * 2.094] });
    const shapes = [{ type: 'capsule', r: 0.014, hh: 0.33, pos: new V3(0, 0, -0.35), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }];
    const t = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), [0, 1, 0], shapes, { mat: 'plastic', mass: 0.03, ccd: true, linDamp: 0, angDamp: 0.5 });
    const a = this.item(t, { kind: 'arrow', holdOffset: new V3(0, -0.01, -0.03), holdRot: [0, 0, 0], radius: 0.06 });
    a.stuck = null;
    this.arrows.push(a);
    return a;
  }

  // the quiver on the dominant side (the base's tray spot), the bow on its stand on the other side
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal;
    k.cyl(0.022, 0.028, 0.5, [0, 0.25, 0], p.post, { seg: 8 });
    k.cyl(0.075, 0.06, 0.55, [0, 0.74, 0], p.cloth1, { seg: 14 });
    k.cyl(0.08, 0.08, 0.03, [0, 1.0, 0], p.trim, { seg: 14 });
    k.cyl(0.078, 0.078, 0.03, [0, 0.55, 0], p.trim, { seg: 14 });
    k.commit();
    return g;
  }
  slotPos(i, n) {
    if (i === 0) {
      const sp = this.standLocal();
      return this.kit.toWorld([sp.x, sp.y + 0.82, sp.z]);   // standLocal() carries the player's height fit
    }
    const a = (i - 1) / 3 * Math.PI * 2 + 0.5;
    return this.tray.localToWorld(new V3(Math.cos(a) * 0.03, 1.12 + (i - 1) * 0.015, Math.sin(a) * 0.03));
  }
  restQuat(it) {
    if (it?.kind === 'bow') return this.kit.quatWorld([0, 0, 0]);
    return this.kit.quatWorld([-Math.PI / 2 + 0.08, 0, 0]);   // standing in the quiver, nock up
  }
  // the bow stand: on the bow-hand side, raised or lowered with the player's height (fitY) so the bow is at an easy reach
  standLocal() { const s = this.side || 1; return new V3(-s * 0.45, this.fitY || 0, this.line - 0.12); }

  setup() {
    this.items.forEach((it, i) => { it.index = i; });   // the bow is items[0]: keep each index equal to its place
    const sp = this.standLocal();
    // the stand stays on the ground and grows or shrinks (its cradle at 0.70 m tracks the fit), the bow 12 cm above it
    this.stand.position.set(sp.x, 0, sp.z); this.stand.scale.y = (0.7 + sp.y) / 0.7; this.stand.updateMatrixWorld(true);
    this.bow.rest(this.slotPos(0, 4), this.restQuat(this.bow));
    for (const a of this.arrows) a.stuck = null;
    for (const t of this.tg) t.t0 = this.game.phys.time;    // every player meets the rail at the same moment
    this.nocked = null; this.nockHand = null; this.lastDraw = 0;
    this.hits = [];
    this.drawString(null);
  }

  // ------------------------------------------------------------------ bow, nock, draw, release (per frame)
  // Before the base works out where held things go this frame: the bow turns with the controller's pointing ray. Set once
  // per frame, so the drawn bow, its string, the nocked arrow and the shot all use the very same pose.
  _hands(now) { this._aimBow(); super._hands(now); this._aimBow(); }
  _aimBow() { const b = this.bow; if (b?.hand) aimRel(this.game, b.hand, b.holdQuat); }
  bowPose() {
    const b = this.bow;
    if (b.state === 'held') return { p: b.to.p.clone(), q: b.to.q.clone() };
    return { p: b.position.clone(), q: b.quaternion.clone() };
  }
  nockWorld(h) { return new V3(0, -0.01, -0.03).applyQuaternion(h.quat).add(h.pos); }

  tick() {
    const bow = this.bow;
    // let go of the bow: the arrow comes off the string (the base puts the bow back on its stand once it lands)
    if (bow.state !== 'held' && this.nocked) this.unnock();
    const bp = this.bowPose();
    const restW = REST.clone().applyQuaternion(bp.q).add(bp.p);
    if (this.nocked) {
      const a = this.nocked, h = this.nockHand;
      if (bow.state !== 'held' || !h?.connected || a.state !== 'nocked') { this.unnock(); this.drawString(null); return; }
      const nk = this.nockWorld(h);
      const along = restW.clone().sub(nk), dist = along.length();
      const f = dist > 1e-4 ? along.divideScalar(dist) : new V3(0, 0, -1).applyQuaternion(bp.q);
      const draw = clamp(dist - BRACE, 0, MAX_DRAW);
      // let go of what you drew with, or (holding with the grip) squeeze the index trigger like a release aid on a compound bow
      if (h.up(h.holdBtn) || (h.holdBtn === 'grip' && h.down('trigger'))) { this.loose(a, h, nk, f, draw); this.drawString(null); return; }
      // the arrow lies from your hand through the arrow rest
      const q = lookQ(f, new V3(0, 1, 0).applyQuaternion(bp.q));
      a.body.setTranslation({ x: nk.x, y: nk.y, z: nk.z }, true);
      a.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
      a.obj.position.copy(nk); a.obj.quaternion.copy(q);
      // feel the draw: a click every 5 cm, a creak near full
      const step = Math.floor(draw / 0.05);
      if (step > Math.floor(this.lastDraw / 0.05)) {
        h.pulse(0.12 + 0.5 * draw / MAX_DRAW, 14);
        if (draw > MAX_DRAW * 0.85 && this.lastDraw <= MAX_DRAW * 0.85) this.game.audio?.play('creak', { pos: restW, strength: 0.4 });
      }
      this.lastDraw = draw;
      this.drawString(nk);
      return;
    }
    // an arrow held in the other hand comes to the string: it clicks on
    if (bow.state === 'held') {
      const s0 = NOCK0.clone().applyQuaternion(bp.q).add(bp.p);
      for (const a of this.arrows) {
        if (a.state !== 'held' || !a.hand || a.hand === bow.hand) continue;
        if (this.nockWorld(a.hand).distanceTo(s0) < NOCK_R) {
          a.state = 'nocked'; this.nocked = a; this.nockHand = a.hand; this.lastDraw = 0;
          a.hand.pulse(0.4, 25);
          this.game.audio?.play('tick', { pos: s0 });
          break;
        }
      }
    }
    this.drawString(null);
  }
  idleTick() { this.drawString(null); }

  unnock() {
    const a = this.nocked;
    this.nocked = null; this.nockHand = null; this.lastDraw = 0;
    if (a && a.state === 'nocked') {
      if (a.hand?.held === a) { a.state = 'held'; a.from.p.copy(a.position); a.to.p.copy(a.position); }
      else this.toTray(a);
    }
  }

  // let the string go
  loose(a, h, nk, f, draw) {
    this.nocked = null; this.nockHand = null; this.lastDraw = 0;
    if (draw < MIN_DRAW) {
      // barely drawn: the arrow just slips off and goes back to the quiver
      h.held = null; h.holdBtn = null; a.hand = null;
      this.toTray(a);
      return;
    }
    let v = f.clone().multiplyScalar(speedFor(draw));
    const lvl = this.player?.settings?.assist || 'off';
    if (lvl !== 'off') v = assist(nk.clone().addScaledVector(f, ARROW_L), v, this.aimTargets(), lvl);
    const q = lookQ(v, new V3(0, 1, 0));
    this.launch(a, nk, v, q, f.clone().multiplyScalar(8));
    this.game.audio?.play('whoosh', { pos: nk, strength: clamp(v.length() / V_MAX, 0.3, 1) });
    h.pulse(0.6, 40);
    if (this.bow.hand) this.bow.hand.pulse(0.5, 60);
  }

  // the string: from each limb tip to the nocking point (bow-local)
  drawString(nockW) {
    const bp = this.bowPose();
    let n = NOCK0.clone();
    if (nockW) {
      n = nockW.clone().sub(bp.p).applyQuaternion(bp.q.clone().invert());
      if (n.z < NOCK0.z) n.z = NOCK0.z;
    }
    [TIP_TOP, TIP_BOT].forEach((tp, i) => {
      const m = this.string[i], d = n.clone().sub(tp), L = d.length();
      m.position.copy(tp);
      m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.divideScalar(L || 1));
      m.scale.set(1, L, 1);
    });
  }

  // ------------------------------------------------------------------ targets and arrows in flight (120 Hz)
  flight(dt) {
    const now = this.game.phys.time + dt;
    for (const t of this.tg) {
      t.cur.copy(this.centerAt(t, now));
      if (t.thing) { const w = this.kit.toWorld(t.cur); t.thing.body.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z }); }
    }
    for (const a of this.arrows) {
      if (a.state !== 'flying' || a.stuck) continue;
      const b = a.body, lv = b.linvel();
      const v = new V3(lv.x, lv.y, lv.z), V = v.length();
      if (!Number.isFinite(V)) continue;
      const r = b.rotation(), q = new Q(r.x, r.y, r.z, r.w);
      let f = new V3(0, 0, -1).applyQuaternion(q);
      if (V > 0.8) {
        // fletching turns the arrow into the airflow
        const vd = v.clone().divideScalar(V), ang = f.angleTo(vd);
        if (ang > 1e-4) {
          const turn = Math.min(1, (1.8 * V * dt) / ang);
          q.premultiply(new Q().slerp(new Q().setFromUnitVectors(f, vd), turn)).normalize();
          b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
          f = new V3(0, 0, -1).applyQuaternion(q);
          const w = b.angvel(), roll = w.x * f.x + w.y * f.y + w.z * f.z;
          b.setAngvel({ x: f.x * roll, y: f.y * roll, z: f.z * roll }, true);
        }
        v.multiplyScalar(1 - 0.004 * V * dt);
        b.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
      }
      const c = b.translation();
      const tip0 = new V3(c.x, c.y, c.z).addScaledVector(f, ARROW_L), tip1 = tip0.clone().addScaledVector(v, dt);
      const l0 = this.kit.toLocal(tip0), l1 = this.kit.toLocal(tip1);
      for (const t of this.tg) {
        const fz = t.z + 0.012;
        if (l0.z < t.z - 0.01 || l1.z > t.z + 0.025 || l0.z - l1.z < 1e-5) continue;
        const s = (l0.z - fz) / (l0.z - l1.z), at = l0.clone().lerp(l1, s);
        const rr = Math.hypot(at.x - t.cur.x, at.y - t.cur.y);
        if (rr > t.R) continue;
        const square = -this.kit.toLocal(tip0.clone().add(f)).sub(l0).z;
        if (V < 2.5 || square < 0.55) break;        // glancing or weak: the cup won't grip, it bounces
        // it sticks: cup flat on the face (and rides along if the target moves)
        const atW = this.kit.toWorld(at), pos = atW.clone().addScaledVector(f, -ARROW_L);
        b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
        b.setBodyType(2, true);
        b.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
        a.stuck = { t, off: pos.clone().sub(this.kit.toWorld(t.cur)) };
        a._groups(GROUP_HELD);   // a stuck one no longer bumps later throws (kinder than real life)
        this.game.audio?.play('thunk', { pos: atW, strength: clamp(V / 12, 0.3, 1) });
        this.scoreHit(a, t, rr, atW);
        break;
      }
    }
  }
  // arrows stuck in a moving target ride with it (their bodies stay put and touch nothing: only the picture moves)
  afterPhysics() {
    super.afterPhysics();
    for (const a of this.arrows) {
      if (!a.stuck?.t.slide || a.state === 'rest' || a.state === 'held' || a.state === 'nocked') continue;
      a.obj.position.copy(this.kit.toWorld(a.stuck.t.cur)).add(a.stuck.off);
    }
  }

  scoreHit(a, t, rr, atW) {
    const ring = t.rings.findIndex(([r]) => rr <= r);
    if (ring < 0) return;
    const [, pts, label] = t.rings[ring];
    this.hits.push(label);
    const pop = atW.clone().add(new V3(0, 0.22, 0.1));
    this.award(pts, label, pop);
    if (label === 'X!') { this.makeAce(pop); this.game.fx?.burst?.('confetti', atW, this.pal.gold); }
    else if (ring <= 1) this.game.fx?.burst?.('sparkle', atW, this.pal.gold);
  }

  afterThrow(item) {
    if (item.kind !== 'arrow') return;
    if (!item.stuck) this.hits.push('miss');
    this.detail = this.hits.join(', ');
    if (this.ace) this.clear();
    else if (this.used >= this.info.items && !this.arrows.some(a => a.state === 'flying' || a.state === 'nocked')) this.clear();
  }

  aimTargets() { return this.tg.map(t => this.kit.toWorld(this.centerAt(t, this.game.phys.time + 0.35))); }

  // ------------------------------------------------------------------ a scripted archer, both hands through the driver
  // Picks up the bow, takes an arrow, nocks it on the string, then points the bow while drawing back to an anchor, holds
  // and lets go. Aim error and draw length vary with skill; small children draw less (so they must aim higher). At a
  // moving target they aim where it will be when the arrow arrives (a little early or late by skill). At Near and Far,
  // small children shoot the near target and everyone else the far one (it holds the X).
  async bot(d, skill, rnd) {
    const sx = this.side || 1;
    const drawSide = sx === -1 ? 'left' : 'right', bowSide = drawSide === 'left' ? 'right' : 'left';
    const dh = d.hand(drawSide);
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    const bowAt = this.kit.toWorld([-sx * 0.05, 1.45, this.line - 0.52]);
    await d.grab(bowSide, this.bow, bowAt);
    const toHand = n => n.clone().sub(new V3(0, -0.01, -0.03).applyQuaternion(dh.quat));
    while (this.state === 'play' && this.used < this.info.items) {
      const arrow = this.arrows.find(a => a.state === 'rest');
      if (!arrow) { await d.wait(drawSide, 0.2); continue; }
      // take an arrow and click it onto the string where the bow is pointing now
      await d.grab(drawSide, arrow, this.kit.toWorld([sx * 0.25, 1.25, this.line - 0.1]));
      const bp = this.bowPose(), rest0 = REST.clone().applyQuaternion(bp.q).add(bp.p), f0 = new V3(0, 0, -1).applyQuaternion(bp.q);
      await d.move(drawSide, toHand(rest0.clone().addScaledVector(f0, -(BRACE + 0.03))), 0.45);
      if (!this.nocked) { await d.set(drawSide, 'grip', 0); await d.wait(drawSide, 0.8); continue; }
      // the shot: which target, how far to draw, when it will fly
      const t = this.tg.length > 1 ? (skill < 0.4 ? this.tg.find(x => x.near) : this.tg.find(x => !x.near)) : this.tg[0];
      const plan = MAX_DRAW * clamp(0.7 + 0.22 * skill, 0, 0.95);
      const drawDur = 0.75 + rnd() * 0.3, hold = 0.25 + rnd() * 0.35;
      const release = this.game.phys.time + Math.max(drawDur, 0.3) + hold + 2 / 72;
      const flightT = this.flightTime(bowAt, t, plan) + (t.slide ? g() * (0.02 + (1 - skill) * 0.12) : 0);
      const target = this.kit.toWorld(this.centerAt(t, release + flightT));
      const bowQ = this.bowAim(bowAt, target, plan, t.z);
      const v = botNoise(this.solve(bowAt, bowQ, target, plan, t.z), skill, rnd);
      const draw = drawFor(v.length()), dir = v.clone().normalize();
      const q = lookQ(dir);
      const restW = this.restFor(bowAt, q);
      // point the bow while drawing back, hold, let go
      d.move(bowSide, bowAt, 0.3, q);
      await d.move(drawSide, toHand(restW.clone().addScaledVector(dir, -(BRACE + draw))), drawDur);
      await d.wait(drawSide, hold);
      await d.set(drawSide, 'grip', 0);
      await d.wait(drawSide, 0.15);
      await d.move(drawSide, this.kit.toWorld([sx * 0.25, 1.15, this.line]), 0.25);
      await this.botWaitSettled(d);
    }
    await d.set(bowSide, 'grip', 0);
  }
  // the bow hand's orientation for an aim (one refinement step is plenty)
  bowAim(bowAt, target, draw, tz) {
    let q = lookQ(target.clone().sub(bowAt));
    for (let k = 0; k < 2; k++) q = lookQ(this.solve(bowAt, q, target, draw, tz));
    return q;
  }
  restFor(handPos, q) { return this.bow.holdOffset.clone().add(REST).applyQuaternion(q).add(handPos); }
  flightTime(bowAt, t, draw) {
    const target = this.kit.toWorld([t.x, t.y, t.z]), q = lookQ(target.clone().sub(bowAt));
    const restW = this.restFor(bowAt, q), v = this.solve(bowAt, q, target, draw, t.z);
    return this.predict(restW.clone().addScaledVector(v.clone().normalize(), -(BRACE + draw)), v, t.z)?.t ?? 0.35;
  }
  // the launch velocity that puts the cup on the target for this draw: aim at a point, fly the arrow in your head, move the
  // aim point by the miss, repeat (what a person does over a few practice shots)
  solve(handPos, q, target, draw, tz) {
    const restW = this.restFor(handPos, q), S = speedFor(draw);
    const aim = target.clone();
    let dir = target.clone().sub(restW).normalize(), v = dir.clone().multiplyScalar(S);
    for (let k = 0; k < 4; k++) {
      const tip = restW.clone().addScaledVector(dir, ARROW_L - BRACE - draw);
      v = velForSpeed(tip, aim, S) || dir.clone().multiplyScalar(S);
      dir = v.clone().normalize();
      const hit = this.predict(restW.clone().addScaledVector(dir, -(BRACE + draw)), v, tz);
      if (!hit) break;
      aim.add(target.clone().sub(hit.tip));
    }
    return v;
  }
  // the same flight as flight(): gravity, drag, the arrow turning into the airflow. Where (and when) the cup meets the face.
  predict(nk, v0, tz) {
    const p = nk.clone(), v = v0.clone(), f = v0.clone().normalize(), dt = 1 / 120;
    for (let i = 0; i < 240; i++) {
      const V = v.length(), vd = v.clone().divideScalar(V), ang = f.angleTo(vd);
      if (ang > 1e-4) f.applyQuaternion(new Q().slerp(new Q().setFromUnitVectors(f, vd), Math.min(1, 1.8 * V * dt / ang))).normalize();
      v.multiplyScalar(1 - 0.004 * V * dt);
      v.y -= 9.81 * dt;
      p.addScaledVector(v, dt);
      const tip = p.clone().addScaledVector(f, ARROW_L);
      if (this.kit.toLocal(tip).z <= tz + 0.012) return { tip, t: (i + 1) * dt };
    }
    return null;
  }
}

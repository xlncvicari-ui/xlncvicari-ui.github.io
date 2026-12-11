// JUGGLE JAM: soft juggling beanbags on a little stand in front of you. Pick one up and the 40 s clock starts: toss and
// catch, hand to hand, and keep them going. Every catch counts; a catch while another ball is still up in the air counts
// more, and the more balls up at once, the more it counts. A dropped ball rolls back to its cup after a moment.
// Real-life trick (juggling): look at the top of the arc, not at your hands. Throw each ball to the same height, to
// about eye level, and toss the second ball when the first one peaks. Catch low and soft and the next throw comes easy.
// Here: squeeze the grip (or the trigger) to catch as a ball comes down by your hand; let go while swinging up to toss.
// A catch counts when the ball was really tossed (up at least 10 cm, or off the bounce pad) and caught before it
// landed. Points per catch: 1, plus 1 for every other ball that was up in the air at the same time during its flight
// (2 with two balls going, 3 with three), plus 1 for a bounce off the pad; every 10 in a row without a drop adds 3. The
// first catches count the most: score = 99 x (1 - e^(-points / K)), K set per layout so a great run is about 95.
// ACE: a long unbroken run of juggling catches (each with another ball up at the same time), no drops: 28 in a row
// with two balls, 36 with three, 36 on the bounce pad. It ends the turn with an ACE.
// Layouts: Two Balls, Three Balls, Bounce Pad (two balls and a springy little drum between your hands: toss a ball down
// onto it and it springs up to the other hand; each bounce catch is worth one more).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth, botNoise } from './base.js';

const STAND = 0.35;
const ROUND = 40;
const R_BALL = 0.038, M_BALL = 0.12;
const HAND_Z = STAND - 0.33, CATCH_Y = 1.0;         // where a juggler's hands work
const TABLE = { y: 0.74, z: STAND - 0.62 };          // the little stand with the ball cups
const DROP_Y = 0.6;                                  // a ball below this is on the ground: the run is broken
const MIN_RISE = 0.1, MIN_AIR = 0.25;                // a real toss: up at least this far, in the air at least this long
const PAD = { y: 0.79, r: 0.11, v: 3.0, keep: 0.85 }; // bounce pad: top, radius, the speed it springs a ball up, sideways speed kept
const LAYOUTS = [
  { name: 'Two Balls', balls: 2, K: 78, ace: 28 },
  { name: 'Three Balls', balls: 3, K: 100, ace: 36 },
  { name: 'Bounce Pad', balls: 2, K: 130, ace: 36, pad: true },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted jugglers: reaction (s), hand speed (m/s), catch position error (m), squeeze timing error (s), pause before a
// fresh toss (s), toss height (m)
const BOT = { react: [0.28, 0.17, 0.1], speed: [1.0, 1.7, 2.6], aim: [0.075, 0.064, 0.046], squeeze: [0.06, 0.045, 0.031], dwell: [0.4, 0.16, 0.08], high: [0.32, 0.4, 0.45] };

export default class JuggleJam extends Booth {
  static info = {
    id: 'juggle', name: 'Juggle Jam', icon: 'juggle',
    how: 'Toss and catch! Catches count more while another ball is in the air.', ace: 'A long run of juggling catches, no drops',
    items: 1, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    throwZ: -50,                    // nothing here is thrown over a counter: tosses never use up a throw
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();

    // ---- a round stage mat where you stand, the little stand with the cups, a ring of poles with pennants
    k.cyl(0.55, 0.55, 0.012, [0, 0.066, STAND], p.cloth1, { seg: 28, ground: false });
    k.cyl(0.45, 0.45, 0.014, [0, 0.067, STAND], p.cloth2, { seg: 28, ground: false });
    this.cups = this._cupSpots();
    const tw = Math.max(0.36, (this.cups.length - 1) * 0.2 + 0.2);
    k.cyl(0.03, 0.04, TABLE.y - 0.06, [0, (TABLE.y - 0.06) / 2 + 0.06, TABLE.z], p.post, { seg: 8, collide: true, mat: 'wood' });
    k.box(tw, 0.04, 0.2, [0, TABLE.y - 0.02, TABLE.z], p.wood, { collide: true, mat: 'felt' });
    k.stripes(tw, 0.1, 0.01, 6, [0, TABLE.y - 0.09, TABLE.z + 0.1], [p.cloth1, p.cloth2]);
    for (const c of this.cups) {
      k.cyl(0.032, 0.026, 0.035, [c.x, TABLE.y + 0.017, c.z], p.trim, { seg: 14 });
      k.torus(0.03, 0.006, [c.x, TABLE.y + 0.035, c.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 16 });
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 2.3, x = Math.sin(a) * 1.05, z = STAND - 0.3 - Math.cos(a) * 1.05;
      k.cyl(0.025, 0.03, 2.1, [x, 1.05, z], i % 2 ? p.cloth1 : p.post, { seg: 8, collide: true, mat: 'wood' });
      k.sphere(0.045, [x, 2.13, z], p.gold, { seg: 10 });
      if (i < 6) {
        const a2 = ((i + 1) / 6 - 0.5) * 2.3, x2 = Math.sin(a2) * 1.05, z2 = STAND - 0.3 - Math.cos(a2) * 1.05;
        for (let j = 0; j < 4; j++) {
          const t = (j + 0.5) / 4, x3 = x + (x2 - x) * t, z3 = z + (z2 - z) * t, y3 = 2.05 - Math.sin(t * Math.PI) * 0.12;
          k.cone(0.035, 0.08, [x3, y3 - 0.04, z3], [p.red, p.yellow, p.blue, p.green][(i + j) % 4], { rot: [Math.PI, 0, 0], seg: 3 });
        }
      }
    }
    // three painted juggling clubs crossed over the back, for the look
    for (const [x, rz, c] of [[-0.18, 0.5, p.red], [0, 0, p.yellow], [0.18, -0.5, p.blue]]) {
      k.cyl(0.012, 0.03, 0.32, [x * 0.8, 1.7, STAND - 1.3], c, { rot: [0, 0, rz], seg: 8 });
      k.sphere(0.02, [x * 0.8 - Math.sin(rz) * 0.17, 1.7 + Math.cos(rz) * 0.17, STAND - 1.3], p.white, { seg: 8 });
    }
    k.cyl(0.04, 0.05, 1.55, [0, 0.78, STAND - 1.32], p.post, { seg: 8 });

    // ---- the bounce pad (Bounce Pad layout): a springy little drum on a post between your hands
    if (L.pad) {
      k.cyl(0.025, 0.035, PAD.y - 0.06, [0, (PAD.y - 0.06) / 2 + 0.05, HAND_Z], p.post, { seg: 8 });
      k.cyl(PAD.r * 0.9, PAD.r * 0.7, 0.08, [0, PAD.y - 0.05, HAND_Z], p.cloth1, { seg: 18 });
      k.torus(PAD.r, 0.012, [0, PAD.y, HAND_Z], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 24 });
      k.colCyl(PAD.r, 0.04, [0, PAD.y - 0.02, HAND_Z], null, 'rubber');
      this.padTop = new THREE.Mesh(new THREE.CylinderGeometry(PAD.r * 0.95, PAD.r * 0.95, 0.01, 22), this.game.material(p.accent, 'matte'));
      this.padTop.position.set(0, PAD.y - 0.004, HAND_Z);
      this.root.add(this.padTop);
      this.padK = 0;
    }

    // ---- ten streak lanterns on a string over the stage: one lights per catch in a row (a new colour every ten)
    this.lamps = [];
    for (let i = 0; i < 10; i++) {
      const t = i / 9, x = -0.55 + 1.1 * t, y = 1.92 - Math.sin(t * Math.PI) * 0.14;
      this.lamps.push(new V3(x, y, STAND - 0.95));
      k.cyl(0.003, 0.003, 0.08, [x, y + 0.07, STAND - 0.95], p.dark, { seg: 4 });
      k.cone(0.03, 0.025, [x, y + 0.05, STAND - 0.95], p.cloth2, { seg: 8 });
    }
    k.box(1.2, 0.006, 0.006, [0, 2.0, STAND - 0.95], p.dark, { ground: false });
    this.lampMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.034, 10, 8).scale(1, 1.2, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), 10);
    this.lampMesh.frustumCulled = false;
    this.lamps.forEach((v, i) => this.lampMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(v.x, v.y, v.z)));
    this.root.add(this.lampMesh);
    this.lampCols = [p.dark, p.bulb, p.accent, p.pink, p.gold].map(c => new THREE.Color(c));
    // the clock: a candle bar on the front of the stand
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(tw - 0.04, 0.022, 0.02), this.barMat);
    this.bar.position.set(0, TABLE.y - 0.16, TABLE.z + 0.11);
    this.root.add(this.bar);

    // ---- the balls (the base makes one more after build: they all go in this.items, numbered in setup)
    for (let i = 0; i < L.balls - 1; i++) this.items.push(this._ball(i));
    this.onStep(dt => this._step(dt));
    this.buildWagon();
  }

  // ---- round six (looks only, no colliders): a painted performer's wagon behind the stage (striped canvas top, carved
  // and gilded trim, spoked wheels, a curtained window glowing), props round it (a unicycle, hoops, a trunk of clubs, a
  // hat on a stool), a marquee header with bulbs across the back poles, brass bands on the pole ring
  buildWagon() {
    const k = this.kit, p = this.pal, C = c => new THREE.Color(c), tint = (c, i) => C(c).multiplyScalar(0.9 + (Math.abs(Math.round(i * 37)) % 10) / 70);
    const wz = STAND - 2.15, ww = 2.1, wd = 0.9, wy = 0.5, wh = 1.05;
    // the wagon box: painted boards, gold beading, a curtained window and a little door, a striped barrel top
    k.box(ww + 0.1, 0.08, wd + 0.1, [0, wy, wz], p.trim);
    for (let i = 0; i < 12; i++) k.box(ww / 12 * 0.98, wh, 0.05, [-ww / 2 + ww / 12 * (i + 0.5), wy + 0.04 + wh / 2, wz + wd / 2], tint(p.red, i), { shade: 0.12 });
    for (const s of [-1, 1]) k.box(0.05, wh, wd, [s * ww / 2, wy + 0.04 + wh / 2, wz], tint(p.red, s + 5));
    k.box(ww, wh, 0.05, [0, wy + 0.04 + wh / 2, wz - wd / 2], C(p.red).multiplyScalar(0.85));
    for (const y of [wy + 0.08, wy + wh]) k.box(ww + 0.06, 0.04, 0.04, [0, y, wz + wd / 2 + 0.03], p.gold);
    for (const x of [-ww / 2, ww / 2]) k.box(0.05, wh, 0.05, [x, wy + 0.04 + wh / 2, wz + wd / 2 + 0.03], p.gold);
    for (let i = 0; i < 5; i++) { const x = -0.8 + i * 0.4; if (Math.abs(x) < 0.1) continue; k.torus(0.1, 0.012, [x, wy + 0.32, wz + wd / 2 + 0.03], p.gold, { seg: 14, tseg: 3, arc: Math.PI, ground: false }); k.sphere(0.02, [x, wy + 0.32, wz + wd / 2 + 0.035], p.cream, { seg: 6, ground: false }); }
    k.box(0.5, 0.36, 0.02, [-0.5, wy + 0.72, wz + wd / 2 + 0.03], p.bulb2, { glow: true });
    for (const s of [-1, 1]) k.box(0.13, 0.38, 0.025, [-0.5 + s * 0.2, wy + 0.72, wz + wd / 2 + 0.045], p.purple, { rot: [0, 0, s * 0.12] });
    k.box(0.56, 0.05, 0.05, [-0.5, wy + 0.92, wz + wd / 2 + 0.05], p.gold);
    k.box(0.4, 0.75, 0.02, [0.5, wy + 0.45, wz + wd / 2 + 0.03], C(p.trim).multiplyScalar(0.8));
    k.torus(0.2, 0.025, [0.5, wy + 0.82, wz + wd / 2 + 0.035], p.gold, { arc: Math.PI, seg: 14, tseg: 4 });
    k.sphere(0.018, [0.64, wy + 0.45, wz + wd / 2 + 0.05], p.gold, { seg: 6 });
    for (let i = 0; i < 3; i++) k.box(0.5, 0.06, 0.14, [0.5, wy - 0.06 - i * 0.12, wz + wd / 2 + 0.1 + i * 0.12], tint(p.wood, i));
    const ry = wy + 0.04 + wh;
    for (let i = 0; i < 12; i++) k.add(new THREE.CylinderGeometry(wd / 2 + 0.08, wd / 2 + 0.08, ww + 0.16, 2, 1, true, i * Math.PI / 12, Math.PI / 12), [0, ry, wz], i % 2 ? p.cloth1 : p.cloth2, { rot: [0, 0, Math.PI / 2], ground: false });
    for (const s of [-1, 1]) k.cyl(wd / 2 + 0.08, wd / 2 + 0.08, 0.03, [s * (ww / 2 + 0.08), ry, wz], p.trim, { rot: [0, 0, Math.PI / 2], seg: 16 });
    k.cyl(0.025, 0.025, 0.3, [0, ry + wd / 2 + 0.2, wz], p.trim, { seg: 6 });
    k.cone(0.12, 0.2, [0.13, ry + wd / 2 + 0.3, wz], p.yellow, { seg: 3, rot: [0, 0, -Math.PI / 2], scale: [1, 1, 0.12] });
    // spoked wheels
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (ww / 2 + 0.06), z = wz + sz * (wd / 2 - 0.15), r = sz > 0 ? 0.34 : 0.4;
      k.torus(r, 0.03, [x, r, z], p.gold, { rot: [0, Math.PI / 2, 0], seg: 24, tseg: 5 });
      for (let j = 0; j < 8; j++) k.box(0.02, 2 * r, 0.02, [x, r, z], p.trim, { rot: [j * Math.PI / 8, 0, 0] });
      k.cyl(0.06, 0.06, 0.08, [x, r, z], p.gold, { rot: [0, 0, Math.PI / 2], seg: 10 });
    }
    k.box(0.06, 0.06, 0.9, [-0.2, 0.12, wz + wd / 2 + 0.55], p.wood, { rot: [0.2, 0.25, 0] });
    // props: a unicycle leaning on the wagon, a stack of hoops, a trunk of clubs, a top hat on a stool
    const ux = 1.3, uz = wz + 0.75;
    k.torus(0.22, 0.03, [ux, 0.25, uz], p.dark, { rot: [0, 0.4, 0.15], seg: 20, tseg: 5 });
    k.cyl(0.015, 0.015, 0.75, [ux - 0.02, 0.6, uz - 0.01], p.metal, { rot: [0, 0, 0.15], seg: 6 });
    k.box(0.08, 0.04, 0.2, [ux - 0.08, 0.98, uz - 0.02], p.red, { rot: [0, 0.4, 0.15] });
    for (let i = 0; i < 4; i++) k.torus(0.2 - i * 0.015, 0.014, [-1.35, 0.11 + i * 0.03, wz + 0.8], [p.red, p.yellow, p.blue, p.green][i], { rot: [Math.PI / 2 + 0.06 * (i - 1.5), 0, 0], seg: 22, tseg: 4 });
    k.box(0.5, 0.3, 0.32, [-1.0, 0.25, wz + 0.95], p.blue);
    k.box(0.52, 0.03, 0.34, [-1.0, 0.36, wz + 0.95], p.gold);
    for (const s of [-1, 1]) k.box(0.03, 0.31, 0.33, [-1.0 + s * 0.18, 0.25, wz + 0.95], p.gold);
    for (let i = 0; i < 3; i++) { const x = -1.12 + i * 0.12, c = [p.red, p.yellow, p.white][i]; k.cyl(0.014, 0.034, 0.3, [x, 0.52, wz + 0.95], c, { rot: [0.25 * (i - 1), 0, 0.15 * (i - 1)], seg: 8 }); }
    k.cyl(0.15, 0.15, 0.03, [1.0, 0.45, wz + 1.0], p.wood, { seg: 14 });
    for (let j = 0; j < 3; j++) { const a = j * 2.1; k.cyl(0.015, 0.015, 0.45, [1.0 + Math.cos(a) * 0.1, 0.22, wz + 1.0 + Math.sin(a) * 0.1], p.wood, { seg: 5 }); }
    k.cyl(0.13, 0.13, 0.012, [1.0, 0.47, wz + 1.0], p.dark, { seg: 16 });
    k.cyl(0.075, 0.08, 0.16, [1.0, 0.56, wz + 1.0], p.dark, { seg: 14 });
    k.cyl(0.081, 0.081, 0.03, [1.0, 0.5, wz + 1.0], p.red, { seg: 14 });
    // ---- the marquee header across the back poles: a scalloped board with bulbs and three crossed clubs on a medallion
    const hz = STAND - 0.3 - 1.05 * Math.cos(0) - 0.04, hy = 2.32;
    k.box(1.3, 0.28, 0.05, [0, hy, hz], p.trim);
    for (let i = 0; i < 7; i++) k.cyl(0.095, 0.095, 0.05, [-0.57 + i * 0.19, hy + 0.14, hz], i % 2 ? p.cloth1 : p.cloth2, { rot: [Math.PI / 2, 0, 0], seg: 14, ground: false });
    for (const y of [-0.14, 0.14]) k.box(1.34, 0.025, 0.06, [0, hy + y, hz + 0.005], p.gold);
    for (let i = 0; i < 11; i++) k.sphere(0.017, [-0.6 + i * 0.12, hy - 0.08, hz + 0.035], i % 3 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    k.cyl(0.11, 0.11, 0.03, [0, hy + 0.04, hz + 0.03], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false });
    for (const [rz, c] of [[0.6, p.red], [0, p.yellow], [-0.6, p.blue]]) k.cyl(0.008, 0.02, 0.17, [0, hy + 0.04, hz + 0.05], c, { rot: [0, 0, rz], seg: 6, ground: false });
    // brass bands on the pole ring
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 2.3, x = Math.sin(a) * 1.05, z = STAND - 0.3 - Math.cos(a) * 1.05;
      for (const y of [0.3, 1.0, 1.7]) k.cyl(0.038, 0.038, 0.03, [x, y, z], p.gold, { seg: 8 });
      k.cyl(0.05, 0.06, 0.08, [x, 0.04, z], p.trim, { seg: 8 });
    }
  }
  _cupSpots() {
    const n = this.L.balls, out = [];
    for (let i = 0; i < n; i++) out.push({ x: (i - (n - 1) / 2) * 0.2, z: TABLE.z });
    return out;
  }
  _ball(i) {
    const p = this.pal, c = [p.red, p.blue, p.yellow][i % 3], c2 = [p.yellow, p.white, p.purple][i % 3];
    const S = (a0, a1) => new THREE.SphereGeometry(R_BALL, 16, 6, 0, Math.PI * 2, a0, a1 - a0);
    const geo = merged([
      { geom: S(0, Math.PI * 0.42), color: c }, { geom: S(Math.PI * 0.42, Math.PI * 0.58), color: c2 }, { geom: S(Math.PI * 0.58, Math.PI), color: c },
      // round six: stitched seams round the band, a little sewn star on top and a button underneath
      ...[0.42, 0.58].map(f => ({ geom: new THREE.TorusGeometry(R_BALL * Math.sin(Math.PI * f) * 1.01, 0.0014, 3, 22), color: p.cream, pos: [0, R_BALL * Math.cos(Math.PI * f), 0], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.CircleGeometry(0.011, 5), color: p.gold, pos: [0, R_BALL + 0.0005, 0], rot: [-Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.007, 0.007, 0.003, 8), color: p.cream, pos: [0, -R_BALL, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], { type: 'ball', r: R_BALL }, { mat: 'cloth', mass: M_BALL, ccd: true, linDamp: 0.02, angDamp: 3 });
    return this.item(t, { kind: 'ball', radius: R_BALL, holdOffset: new V3(0, -0.012, -0.05), dropSpeed: 0.6 });
  }
  makeItem(i) { return this._ball(this.L.balls - 1); }
  _buildTray() { return new THREE.Group(); }
  slotPos(i) { const c = this.cups[i % this.cups.length]; return this.kit.toWorld([c.x, TABLE.y + 0.035 + R_BALL * 0.8, c.z]); }

  setup() {
    this.items.forEach((it, i) => { it.index = i; it.fl = null; });
    this.items.forEach(it => this.toTray(it));
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false;
    this.raw = 0; this.awarded = 0; this.catches = 0; this.streak = 0; this.jStreak = 0; this.best = 0; this.drops = 0; this.bounces = 0; this.multi = [0, 0, 0, 0];
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    this.detail = '';
    this._draw();
  }
  get rt() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }

  // ------------------------------------------------------------------ flights: a toss starts one, a catch or a landing ends it
  onThrow(it) {
    const y = this.kit.toLocal(it.position).y;
    it.fl = { t: this.turnTime, y0: y, peak: y, others: 0, bounced: false, land: false };
  }
  airborne(it) { return it.state === 'flying' && it.fl && !it.fl.land; }
  // catches: a ball that was flying is now in a hand
  _hands(now) {
    const before = this.items.map(it => it.state);
    super._hands(now);
    this.items.forEach((it, i) => { if (before[i] === 'flying' && it.state === 'held') this._caught(it); });
  }
  _caught(it) {
    const fl = it.fl; it.fl = null;
    if (!fl || fl.land || this.state !== 'play' || this.ended) return;
    const air = this.turnTime - fl.t;
    if (air < MIN_AIR || (fl.peak - fl.y0 < MIN_RISE && !fl.bounced)) return;    // just let go and grabbed again: not a catch
    const pts = 1 + Math.min(2, fl.others) + (fl.bounced ? 1 : 0);
    this.catches++; this.streak++; this.best = Math.max(this.best, this.streak);
    this.multi[1 + Math.min(2, fl.others)]++;
    if (fl.bounced) this.bounces++;
    this.jStreak = fl.others > 0 ? this.jStreak + 1 : 0;
    this.raw += pts;
    const wp = it.position.clone();
    it.hand?.pulse(0.35 + 0.15 * pts, 30);
    this.game.audio?.play('pop', { pos: wp, strength: 0.15 + 0.1 * pts });
    this.game.fx?.popup?.(String(this.streak), wp.clone().add(new V3(0, 0.12, 0)), this.player, { color: pts >= 3 ? '#ffd54f' : pts === 2 ? '#ffe9b0' : '#ffffff', size: 0.1, life: 0.5, rise: 0.1, quiet: true });
    if (this.streak % 10 === 0) { this.raw += 3; this.game.audio?.play('ding', { pos: wp, strength: 0.6 }); }
    this.log.push({ ev: 'catch', pts, others: fl.others, bounced: fl.bounced, streak: this.streak, t: +this.rt.toFixed(2) });
    if (this.jStreak >= this.L.ace) { this._ace(wp); return; }
    if (this.streak % 5 === 0) this._flush(this.streak % 10 === 0 ? `${this.streak} in a row!` : '');
    this._detail();
  }
  _drop(it) {
    if (!it.fl || it.fl.land) return;
    it.fl.land = true;
    if (this.state !== 'play' || this.ended || this.rt < 0) return;
    this.drops++;
    if (this.streak >= 3) this._flush('');
    this.streak = 0; this.jStreak = 0;
    this.log.push({ ev: 'drop', t: +this.rt.toFixed(2) });
    this._detail();
  }
  // a ball that came to rest on your side goes back to its cup (the base does this); here it also breaks the run
  _backToTray(it) { this._drop(it); it.fl = null; super._backToTray(it); }
  score() { return Math.min(99, Math.round(99 * (1 - Math.exp(-this.raw / this.L.K)))); }
  _flush(label) {
    const total = this.score();
    if (total > this.awarded) { this.award(total - this.awarded, label, this.kit.toWorld([0, 1.62, STAND - 0.9])); this.awarded = total; }
  }
  _detail() { this.detail = `${this.catches} catches, best run ${this.best}${this.multi[3] ? `, ${this.multi[3]} with three up` : ''}${this.bounces ? `, ${this.bounces} off the pad` : ''}`; }
  _ace(wp) {
    this.ended = true;
    this._flush('');
    this.makeAce(wp);
    this.game.fx?.burst?.('confetti', this.kit.toWorld([0, 1.5, STAND - 0.5]), this.pal.gold);
    this._detail(); this.detail = `${this.L.ace} in a row! ` + this.detail;
    this.later(1.5, () => this.clear());
  }
  _end() {
    this.ended = true;
    this._flush('');
    this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.2, STAND - 0.6]) });
    this._detail();
    this.later(0.7, () => { this.game.fx?.say?.(`${this.catches} catches!`, this.kit.toWorld([0, 1.55, STAND - 0.9])); this.clear(); });
  }

  // ------------------------------------------------------------------ physics rate: flight records and the bounce pad
  _step(dt) {
    if (this.state !== 'play') return;
    const up = this.items.filter(it => this.airborne(it));
    for (const it of up) {
      const b = it.body, t = b.translation(), lv = b.linvel();
      const p = new V3(t.x, t.y, t.z).applyMatrix4(this.inv), v = new V3(lv.x, lv.y, lv.z).applyQuaternion(this.invQ);
      const fl = it.fl;
      fl.peak = Math.max(fl.peak, p.y);
      fl.others = Math.max(fl.others, up.filter(o => o !== it && this.kit.toLocal(o.position).y > DROP_Y + 0.15).length);
      if (p.y < DROP_Y) { this._drop(it); continue; }
      // the pad springs a ball up once a toss (a second landing on it is just a soft bounce)
      if (this.L.pad && !fl.bounced && v.y < -1.0 && Math.hypot(p.x, p.z - HAND_Z) < PAD.r + R_BALL * 0.3 && p.y - R_BALL + v.y * dt <= PAD.y + 0.004 && p.y > PAD.y - 0.02) {
        fl.bounced = true; this.padK = 1;
        const out = new V3(v.x * PAD.keep, PAD.v, v.z * PAD.keep).applyQuaternion(this.rootQ);
        b.setLinvel({ x: out.x, y: out.y, z: out.z }, true);
        this.game.audio?.play('boing', { pos: it.position, strength: 0.5 });
      }
    }
  }

  // ------------------------------------------------------------------ per frame: the clock and drawing
  tick(dt) {
    if (this.state === 'play') {
      if (this.t0 < 0 && this.items.some(it => it.state === 'held')) {
        this.t0 = this.turnTime;
        this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.3, STAND - 0.6]) });
        this.game.fx?.say?.('Juggle!', this.kit.toWorld([0, 1.6, STAND - 0.9]));
      }
      const rt = this.rt;
      if (rt >= 0) {
        this.bar.scale.x = Math.max(0.001, 1 - rt / ROUND);
        if (rt > ROUND - 5) this.barMat.color.set(Math.floor(rt * 4) % 2 ? this.pal.red : this.pal.bulb);
        if (rt >= ROUND && !this.ended) this._end();
      }
    }
    this._draw(dt);
  }
  idleTick(dt) { this._draw(dt); }
  _draw(dt = 0) {
    const s = this.streak || 0, lit = s % 10, tens = Math.floor(s / 10);
    for (let i = 0; i < 10; i++) this.lampMesh.setColorAt(i, i < lit ? this.lampCols[1 + Math.min(3, tens)] : tens ? this.lampCols[Math.min(3, tens)].clone().multiplyScalar(0.55) : this.lampCols[0]);
    if (this.lampMesh.instanceColor) this.lampMesh.instanceColor.needsUpdate = true;
    if (this.padTop) { this.padK = Math.max(0, this.padK - dt * 6); this.padTop.position.y = PAD.y - 0.004 - 0.02 * this.padK; }
  }

  finish() { for (const it of this.items) if (it.state === 'flying' || it.state === 'done') this.toTray(it); super.finish(); }
  aimTargets() { return []; }      // no aim helper on tosses

  // ------------------------------------------------------------------ a scripted juggler, both hands
  // Each hand: catch the ball coming down on its side (track where it will come down, squeeze as it arrives); with a ball,
  // toss it to the other hand when the ball coming to this hand peaks (the juggler's rule), or start a fresh round of
  // tosses when nothing is up. A small child keeps one ball and tosses it back and forth; a casual player juggles two;
  // a practised one uses every ball. On the Bounce Pad every toss goes down onto the pad and springs to the other hand.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), L = this.L;
    const P = {}; for (const key in BOT) P[key] = bySkill(skill, BOT[key]);
    const day = 0.65 + 0.7 * rnd(); P.aim *= day; P.squeeze *= day;       // some turns go better than others
    const want = skill < 0.45 ? 1 : skill < 0.8 ? Math.min(2, L.balls) : L.balls;
    const qHand = this.rootQ.clone().multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), 0.5));   // aim ray points up, away from the cups
    // catch on the outside, throw from the inside; each hand's tosses fly in their own plane (a hand's width apart), so
    // a ball going up never meets the one coming down
    const home = { left: new V3(-0.24, CATCH_Y, HAND_Z), right: new V3(0.24, CATCH_Y, HAND_Z) };
    const throwAt = { left: new V3(-0.11, CATCH_Y - 0.03, HAND_Z + (L.pad ? 0 : 0.05)), right: new V3(0.11, CATCH_Y - 0.03, HAND_Z - (L.pad ? 0 : 0.05)) };
    const other = s => s === 'left' ? 'right' : 'left';
    const st = { left: { hp: home.left.clone(), toss: null, track: null, miss: new Set(), squeezeAt: 0 }, right: { hp: home.right.clone(), toss: null, track: null, miss: new Set(), squeezeAt: 0 } };
    let lastToss = other(this.side === -1 ? 'left' : 'right'), quietSince = 0;
    const holdOff = side => d.hand(side).holdOffset.clone().applyQuaternion(qHand);
    const toW = v => this.kit.toWorld(v);
    const local = v => this.kit.toLocal(v);
    // where and when a flying ball comes down through height y (one pad bounce allowed)
    const predict = (it, y) => {
      const p = local(it.position), lv = it.body.linvel(), v = new V3(lv.x, lv.y, lv.z).applyQuaternion(this.invQ), dt = 1 / 120;
      let bounced = !!it.fl?.bounced, first = null;
      for (let t = 0; t < 2.5; t += dt) {
        v.y -= 9.81 * dt; p.addScaledVector(v, dt);
        if (L.pad && !bounced && v.y < -1 && Math.hypot(p.x, p.z - HAND_Z) < PAD.r && p.y - R_BALL <= PAD.y) { bounced = true; v.set(v.x * PAD.keep, PAD.v, v.z * PAD.keep); continue; }
        if (v.y < 0 && p.y <= y) {
          if (bounced || !L.pad) return { t, p: p.clone() };
          first ||= { t, p: p.clone() };          // on the pad layout: wait for the catch after the bounce, if there is one
        }
        if (p.y < DROP_Y) break;
      }
      return first;
    };
    const sideOf = pr => pr.p.x < 0 ? 'left' : 'right';
    // a toss from hand position `from` to the other hand (or down onto the pad so it springs there)
    const plan = (side, from) => {
      const to = home[other(side)].clone().setZ(from.z);
      let v;
      if (L.pad) {
        const after = Math.abs(to.x) / (PAD.v / 9.81 + Math.sqrt(Math.max(0, PAD.v * PAD.v - 2 * 9.81 * (CATCH_Y - PAD.y - R_BALL))) / 9.81) / PAD.keep;
        const t1 = Math.abs(from.x) / after;
        v = new V3(-from.x / t1, (PAD.y + R_BALL - from.y + 0.5 * 9.81 * t1 * t1) / t1, (HAND_Z - from.z) / t1);
      } else {
        const vy = Math.sqrt(2 * 9.81 * P.high), tf = (vy + Math.sqrt(vy * vy + 2 * 9.81 * Math.max(0, from.y - to.y))) / 9.81;
        v = new V3((to.x - from.x) / tf, vy, (to.z - from.z) / tf);
      }
      return v;
    };
    const DUR = 0.1, LATE = 0.012, FOLLOW = 0.04;
    const startToss = (side, s) => {
      const p0 = s.hp.clone();
      let v = plan(side, p0);
      for (let k = 0; k < 2; k++) v = plan(side, p0.clone().addScaledVector(v, DUR / 2 + LATE));
      v = botNoise(v, skill, rnd);
      s.toss = { p0, v, t: 0, released: false };
      lastToss = side; quietSince = this.turnTime + 0.5;
    };
    const tossMotion = (h, s, dt) => {
      const T = s.toss; T.t += dt;
      const a = Math.PI / 2 / DUR;
      let u;
      if (T.t <= DUR) u = T.t / 2 - Math.sin(2 * a * T.t) / (4 * a);
      else { const w = Math.min(T.t - DUR, FOLLOW), b = Math.PI / 2 / FOLLOW; u = DUR / 2 + (w / 2 + Math.sin(2 * b * w) / (4 * b)); }
      s.hp.copy(T.p0).addScaledVector(T.v, u);
      if (!T.released && T.t >= DUR + LATE) { T.released = true; h.grip = 0; h.trigger = 0; }
      if (T.t >= DUR + FOLLOW) s.toss = null;
    };
    const ctl = side => (h, t, dt) => {
      if (!alive()) { h.grip = 0; return true; }
      const s = st[side], now = this.turnTime;
      const held = h.held && this.items.includes(h.held) ? h.held : null;
      const airborneN = this.items.filter(it => this.airborne(it)).length;
      if (airborneN || st.left.toss || st.right.toss) quietSince = Math.max(quietSince, now);
      if (s.toss) tossMotion(h, s, dt);
      else {
        // balls coming down on this side
        const up = this.items.filter(it => this.airborne(it) && !s.miss.has(it.fl));
        const mine = [];
        for (const it of up) { const pr = predict(it, CATCH_Y); if (pr && sideOf(pr) === side) mine.push({ it, pr }); }
        mine.sort((a, b) => a.pr.t - b.pr.t);
        const inc = mine[0] || null;
        let goal = null, speed = P.speed;
        if (held) {
          h.grip = 1;
          const lead = 0.4;
          const ready = s.hp.distanceTo(throwAt[side]) < 0.03;
          if (ready && inc && inc.pr.t < lead && want > 1) startToss(side, s);
          else if (ready && !inc && airborneN === 0 && lastToss !== side && now - quietSince > P.dwell && (want > 1 || !d.hand(other(side)).held)) startToss(side, s);
          else if (ready && !inc && airborneN === 0 && want === 1 && lastToss === side && now - quietSince > P.dwell * 2.5) startToss(side, s);
          goal = throwAt[side];
        } else if (inc) {
          // track the ball: go to where it will come down (late by a reaction time, off by an aim error), squeeze as it arrives
          const fl = inc.it.fl;
          if (!s.track || s.track.fl !== fl) s.track = { fl, start: Math.min(now, fl.t), err: new V3(P.aim * g(), P.aim * g() * 0.5, P.aim * g()), sq: P.squeeze * g(), squeezed: -1, at: 0 };
          const tr = s.track;
          if (now - tr.start > P.react) goal = inc.pr.p.clone().add(tr.err);
          if (local(inc.it.position).y > CATCH_Y) tr.at = now + inc.pr.t;        // when it will pass catch height
          if (tr.squeezed < 0 && tr.at && now >= tr.at - tr.sq) { h.grip = 1; tr.squeezed = now; }   // early or late by the timing error
        } else {
          // nothing coming: fetch a ball if this juggler wants more going, else wait at home
          const inHands = this.items.filter(it => it.state === 'held').length, air = this.items.filter(it => this.airborne(it)).length;
          const rest = this.items.filter(it => it.state === 'rest').sort((a, b) => Math.abs(local(a.position).x - home[side].x) - Math.abs(local(b.position).x - home[side].x))[0];
          if (rest && inHands + air < want && (want > 1 || side === (this.side === -1 ? 'left' : 'right'))) {
            const at = local(rest.position);
            goal = at.clone().add(new V3(0, 0.005, 0));
            if (s.hp.distanceTo(goal) < 0.03) { h.grip = 1; }
            else h.grip = 0;
          } else goal = home[side];
        }
        // a squeeze that caught nothing: let go again and forget that ball
        if (!held && h.grip && s.track?.squeezed >= 0 && now - s.track.squeezed > 0.06) { h.grip = 0; s.miss.add(s.track.fl); s.track = null; }
        if (!held && h.grip && !s.track && goal && s.hp.distanceTo(goal) >= 0.03) h.grip = 0;
        if (goal) {
          goal = goal.clone(); goal.x = clamp(goal.x, -0.55, 0.55); goal.y = clamp(goal.y, TABLE.y + 0.03, 1.6); goal.z = clamp(goal.z, STAND - 0.75, STAND - 0.1);
          const dv = goal.sub(s.hp), step = speed * dt;
          if (dv.length() <= step) s.hp.add(dv); else s.hp.addScaledVector(dv.normalize(), step);
        }
      }
      h.quat.copy(qHand);
      h.pos.copy(toW(s.hp)).sub(holdOff(side));
      h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return false;
    };
    for (const side of ['left', 'right']) { d.hand(side).quat.copy(qHand); d.hand(side).pos.copy(toW(st[side].hp)).sub(holdOff(side)); }
    await Promise.all([d.custom('left', ctl('left')), d.custom('right', ctl('right'))]);
  }
}

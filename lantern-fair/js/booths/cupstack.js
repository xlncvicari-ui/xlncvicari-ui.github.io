// CUP STACK: ten bright plastic cups in two nested stacks on a little table, and a glowing outline of a shape in the
// middle (the footprint painted on the table, ghost cups showing the whole shape). Pick cups up (grip or trigger), set
// them down mouth-down to build the shape as fast as you can. The clock starts with the first cup you pick up.
// Real-life trick (speed stacking): build from the bottom up and set each cup down, don't drop it: a cup let go from
// high bounces and knocks its neighbours. Use both hands, one per side, and keep the bottom row tight and straight.
// Here: real stacking physics (light cups with grippy rims); a cup stays upright in your hand, so you only place it.
// Letting go a little inside another cup sets it on top instead (hands pass through things, cups shouldn't). A spot
// counts when a cup sits there, upright and still. A knocked-over stack can be rebuilt; a cup that falls off the table
// goes back to its stack.
// Points: finish in t seconds: 99 x (ACE time / t) ^ 2, never less than 46 (a finished shape beats any unfinished
// one); not finished in 38 s: 4.5 a spot filled.
// ACE: finish under the layout's ACE time (Pyramid 12 s, Pyramid and Tower 9.3 s, Bridge 14.2 s).
// Layouts: Pyramid (4-3-2-1), Pyramid and Tower (a 3-2-1 pyramid and a tower of four), Bridge (two piers of three, a
// plank across them, then a little pyramid of three and one on the plank).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.35;
const TY = 0.8, TZ = STAND - 0.6, TW = 1.04, TD = 0.42;     // table top, centre z, width, depth
const BZ = TZ - 0.03;                                      // where the shape is built (z)
const RB = 0.042, RT = 0.03, H = 0.1, S = 2 * RB + 0.004;  // cup rim radius, base radius, height, spacing in a row
const NEST = 0.016;                                        // nested cups sit this much higher than the one below
const PL = { w: 0.4, h: 0.02, d: 0.1 };                    // the bridge plank
const LIMIT = 38, CURVE = 2;
const ROW = (n, y, x0 = 0) => Array.from({ length: n }, (_, i) => [x0 + (i - (n - 1) / 2) * S, y]);
const LV = r => TY + H / 2 + r * H;                        // centre height of a cup on level r
const LAYOUTS = [
  { name: 'Pyramid', ace: 12.0, slots: [...ROW(4, LV(0)), ...ROW(3, LV(1)), ...ROW(2, LV(2)), ...ROW(1, LV(3))].map(([x, y]) => ({ x, y, kind: 'cup' })) },
  { name: 'Pyramid and Tower', ace: 9.3, slots: [...ROW(3, LV(0), -0.13), ...ROW(2, LV(1), -0.13), ...ROW(1, LV(2), -0.13),
    ...[0, 1, 2, 3].map(r => [0.19, LV(r)])].map(([x, y]) => ({ x, y, kind: 'cup' })) },
  { name: 'Bridge', ace: 14.2, plank: true, slots: [
    ...[0, 1, 2].map(r => ({ x: -0.14, y: LV(r), kind: 'cup' })), ...[0, 1, 2].map(r => ({ x: 0.14, y: LV(r), kind: 'cup' })),
    { x: 0, y: TY + 3 * H + PL.h / 2, kind: 'plank' },
    ...ROW(3, TY + 3 * H + PL.h + H / 2).map(([x, y]) => ({ x, y, kind: 'cup' })), { x: 0, y: TY + 3 * H + PL.h + 1.5 * H, kind: 'cup' }] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted stackers: hand speed (m/s), placing error (m), how high above its spot it lets go (m), pause to look (s)
const BOT = { speed: [0.8, 0.8, 1.0], err: [0.016, 0.009, 0.005], gap: [0.022, 0.012, 0.005], think: [0.42, 0.27, 0.2] };

export default class CupStack extends Booth {
  static info = {
    id: 'cupstack', name: 'Cup Stack', icon: 'cups',
    how: 'Build the glowing shape with the cups, as fast as you can!', ace: 'Finish under the ACE time',
    items: 1, shell: { w: 2.4, d: 2.0, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    throwZ: -50,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.slots = L.slots.map((s, i) => ({ ...s, i, z: BZ, needs: [] }));
    // which spots hold each spot up (it can't be filled before them)
    for (const s of this.slots) for (const o of this.slots) {
      if (o === s) continue;
      const top = o.kind === 'cup' ? o.y + H / 2 : o.y + PL.h / 2, bot = s.kind === 'cup' ? s.y - H / 2 : s.y - PL.h / 2;
      const reach = (o.kind === 'plank' ? PL.w / 2 : RT) + (s.kind === 'plank' ? PL.w / 2 : RB);
      if (Math.abs(top - bot) < 0.004 && Math.abs(o.x - s.x) < reach) s.needs.push(o.i);
    }

    // ---- the table: a round-cornered top with a cloth skirt, a painted footprint of the shape's bottom row
    k.box(TW, 0.04, TD, [0, TY - 0.02, TZ], p.wood, { collide: true, mat: 'felt' });
    k.box(TW + 0.04, 0.02, TD + 0.04, [0, TY - 0.05, TZ], p.trim, {});
    k.stripes(TW, 0.22, 0.01, 8, [0, TY - 0.17, TZ + TD / 2 + 0.005], [p.cloth1, p.cloth2]);
    for (const s of [-1, 1]) k.box(0.05, TY - 0.06, 0.05, [s * (TW / 2 - 0.06), (TY - 0.06) / 2, TZ], p.post, { collide: true, mat: 'wood' });
    for (const s of this.slots) if (s.y < TY + H) {
      k.torus(RB, 0.004, [s.x, TY + 0.002, s.z], p.bulb, { rot: [Math.PI / 2, 0, 0], seg: 24, glow: true, ground: false });
      k.cyl(RB - 0.004, RB - 0.004, 0.002, [s.x, TY + 0.001, s.z], p.cream, { seg: 20, ground: false });
    }
    // little mats where the two stacks wait
    for (const sx of [-1, 1]) k.cyl(0.06, 0.06, 0.004, [sx * 0.42, TY + 0.002, BZ], p.cloth1, { seg: 20, ground: false });
    if (L.plank) k.box(PL.w + 0.04, 0.004, PL.d + 0.04, [0, TY + 0.002, TZ + 0.15], p.cloth2, { ground: false });
    // a low picket rail round the back, a lantern arch over the table
    for (let i = 0; i <= 8; i++) { const x = -1.1 + i * 0.275; k.box(0.035, 0.45, 0.035, [x, 0.225, STAND - 1.35], p.post, {}); }
    k.box(2.25, 0.04, 0.04, [0, 0.43, STAND - 1.35], p.trim, { collide: true, mat: 'wood' });
    for (const sx of [-1, 1]) k.cyl(0.03, 0.035, 2.0, [sx * 0.72, 1.0, TZ - 0.15], p.post, { seg: 8, collide: true, mat: 'wood' });
    k.torus(0.72, 0.025, [0, 2.0, TZ - 0.15], p.trim, { arc: Math.PI, seg: 20 });
    for (let i = 1; i < 8; i++) { const a = i / 8 * Math.PI; k.sphere(0.035, [Math.cos(a) * 0.72, 2.0 + Math.sin(a) * 0.72 - 0.07, TZ - 0.15], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 8 }); }

    // ---- ghost cups: the whole shape, faint, each spot lights when it is filled
    const ghost = new THREE.CylinderGeometry(RT, RB, H, 18, 1, true);
    this.ghost = new THREE.InstancedMesh(ghost, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }), this.slots.length);
    this.ghost.frustumCulled = false;
    this.slots.forEach((s, i) => {
      const m = new THREE.Matrix4();
      if (s.kind === 'plank') m.compose(new V3(s.x, s.y, s.z), new Q(), new V3(PL.w / (2 * RB), PL.h / H, PL.d / (2 * RB)));
      else m.makeTranslation(s.x, s.y, s.z);
      this.ghost.setMatrixAt(i, m);
    });
    this.root.add(this.ghost);
    this.ghostCols = { empty: new THREE.Color(p.bulb2), next: new THREE.Color(p.gold), full: new THREE.Color(p.green) };
    // the clock: a candle bar on the front of the table
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(TW - 0.1, 0.022, 0.02), this.barMat);
    this.bar.position.set(0, TY - 0.05, TZ + TD / 2 + 0.03);
    this.root.add(this.bar);

    // ---- the pieces: the base makes one more after build, so build makes all but the last
    this.cups = [];
    const n = 10 + (L.plank ? 1 : 0);
    for (let i = 0; i < n - 1; i++) this.items.push(this._piece(i));
    this.buildShack();
  }

  // ---- round six (looks only, no colliders): a seaside lemonade shack past the picket rail (board walls, a striped
  // awning with a scalloped edge, a counter of jars and a cup pyramid, a big lemon sign, crates of lemons, a sun
  // umbrella), the lantern arch dressed with brass bands and rope wraps; brass on the table
  buildShack() {
    const k = this.kit, p = this.pal, C = c => new THREE.Color(c), tint = (c, i) => C(c).multiplyScalar(0.9 + (Math.abs(Math.round(i * 37)) % 10) / 70);
    const sz = STAND - 2.25, sw = 1.9, sh = 1.15;
    // the shack: a sand patch, board walls, a counter with a skirt, a back shelf of jars
    k.box(3.4, 0.02, 2.0, [0, 0.07, sz + 0.3], p.sand, { ground: false, shade: 0 });
    for (let i = 0; i < 11; i++) k.box(sw / 11 * 0.97, 2.0, 0.05, [-sw / 2 + sw / 11 * (i + 0.5), 1.0, sz - 0.35], tint(p.teal, i), { shade: 0.15 });
    for (const s of [-1, 1]) k.box(0.08, 2.1, 0.08, [s * sw / 2, 1.05, sz + 0.2], p.trim);
    k.box(sw, 0.06, 0.5, [0, sh, sz + 0.15], p.wood);
    k.box(sw + 0.04, 0.03, 0.54, [0, sh + 0.04, sz + 0.15], p.trim);
    for (let i = 0; i < 9; i++) k.box(sw / 9 * 0.95, sh - 0.1, 0.03, [-sw / 2 + sw / 9 * (i + 0.5), (sh - 0.1) / 2 + 0.05, sz + 0.4], i % 2 ? p.trim : C(p.trim).multiplyScalar(0.72), {});
    k.box(sw, 0.03, 0.2, [0, 1.5, sz - 0.25], p.wood);
    for (let i = 0; i < 7; i++) {
      const x = -0.75 + i * 0.25, c = [p.yellow, p.pink, p.accent][i % 3];
      k.cyl(0.07, 0.07, 0.2, [x, 1.62, sz - 0.25], p.glass, { seg: 12 });
      k.cyl(0.062, 0.062, 0.14, [x, 1.6, sz - 0.25], c, { seg: 12 });
      k.cyl(0.074, 0.074, 0.03, [x, 1.735, sz - 0.25], p.gold, { seg: 12 });
    }
    // a lemonade dispenser and a pyramid of paper cups on the counter
    k.cyl(0.15, 0.15, 0.36, [-0.55, sh + 0.24, sz + 0.12], p.glass, { seg: 16 });
    k.cyl(0.14, 0.14, 0.26, [-0.55, sh + 0.2, sz + 0.12], p.yellow, { seg: 16 });
    k.cyl(0.16, 0.16, 0.03, [-0.55, sh + 0.43, sz + 0.12], p.gold, { seg: 16 });
    for (let i = 0; i < 4; i++) k.sphere(0.035, [-0.62 + (i % 2) * 0.12, sh + 0.14 + i * 0.05, sz + 0.2 - (i >> 1) * 0.08], p.yellow, { seg: 8, scale: [1.2, 1, 1] });
    k.box(0.04, 0.03, 0.06, [-0.55, sh + 0.08, sz + 0.29], p.metal);
    const cr = 0.035, ch = 0.08;
    [[4, 0], [3, 1], [2, 2], [1, 3]].forEach(([n, r]) => { for (let i = 0; i < n; i++) k.cyl(cr * 0.75, cr, ch, [0.4 + (i - (n - 1) / 2) * 0.075, sh + 0.06 + ch / 2 + r * ch, sz + 0.15], [p.red, p.blue, p.yellow, p.green][(i + r) % 4], { seg: 10 }); });
    // the awning: striped and sloped, with a scalloped edge and bulbs under it
    const ay = 2.05, n = 10;
    for (let i = 0; i < n; i++) {
      const x = -sw / 2 - 0.1 + (sw + 0.2) / n * (i + 0.5), c = i % 2 ? p.yellow : p.cloth2;
      k.box((sw + 0.2) / n * 1.004, 0.025, 0.8, [x, ay, sz + 0.2], c, { rot: [0.32, 0, 0], ground: false });
      k.cyl((sw + 0.2) / n / 2, (sw + 0.2) / n / 2, 0.02, [x, ay - 0.15, sz + 0.59], c, { rot: [Math.PI / 2, 0, 0], seg: 10, ground: false });
    }
    for (let i = 0; i <= 9; i++) k.sphere(0.02, [-sw / 2 + i * sw / 9, ay - 0.24, sz + 0.55], i % 3 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    // the big lemon sign on the roof: a lemon with a leaf in a gold ring
    const ly = 2.55;
    k.cyl(0.36, 0.36, 0.05, [0, ly, sz + 0.05], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 24 });
    k.torus(0.36, 0.025, [0, ly, sz + 0.05], p.gold, { seg: 24, tseg: 4 });
    k.sphere(0.24, [0, ly, sz + 0.1], p.yellow, { seg: 16, scale: [1.3, 0.95, 0.35] });
    for (const s of [-1, 1]) k.sphere(0.05, [s * 0.31, ly, sz + 0.1], p.yellow, { seg: 8, scale: [1, 0.8, 0.5] });
    k.sphere(0.1, [0.12, ly + 0.2, sz + 0.12], p.green, { seg: 8, scale: [1.4, 0.5, 0.3], rot: [0, 0, 0.5] });
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; k.sphere(0.018, [Math.cos(a) * 0.36, ly + Math.sin(a) * 0.36, sz + 0.09], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 }); }
    for (const s of [-1, 1]) k.box(0.04, 0.5, 0.04, [s * 0.25, 2.2, sz + 0.0], p.trim);
    // crates of lemons, a sun umbrella with a little table
    for (const [x, y, r] of [[-1.25, 0, 0.2], [-1.3, 0.3, -0.1], [1.25, 0, -0.25]]) {
      k.box(0.36, 0.28, 0.3, [x, 0.21 + y, sz + 0.5], tint(p.wood, x * 10 + y), { rot: [0, r, 0] });
      for (let j = 0; j < 6; j++) k.sphere(0.035, [x - 0.1 + (j % 3) * 0.1, 0.36 + y, sz + 0.45 + (j >> 1 & 1) * 0.09], p.yellow, { seg: 7, scale: [1.2, 1, 1] });
    }
    const ux = 1.2, uz = sz + 1.0;
    k.cyl(0.015, 0.015, 1.9, [ux, 0.95, uz], p.white, { seg: 6 });
    for (let i = 0; i < 10; i++) k.add(new THREE.ConeGeometry(0.6, 0.26, 2, 1, true, i * Math.PI / 5, Math.PI / 5), [ux, 1.95, uz], i % 2 ? p.cloth1 : p.cloth2, { ground: false });
    k.sphere(0.03, [ux, 2.12, uz], p.gold, { seg: 6 });
    k.cyl(0.25, 0.25, 0.025, [ux, 0.6, uz], p.white, { seg: 16 });
    k.cyl(0.03, 0.04, 0.55, [ux, 0.32, uz], p.trim, { seg: 6 });
    // ---- the lantern arch dressed: brass bands and rope wraps on its posts
    for (const sx of [-1, 1]) {
      for (const y of [0.3, 0.9, 1.5]) k.cyl(0.045, 0.045, 0.03, [sx * 0.72, y, TZ - 0.15], p.gold, { seg: 8 });
      for (let j = 0; j < 6; j++) k.torus(0.038, 0.007, [sx * 0.72, 1.12 + j * 0.02, TZ - 0.15], p.cream, { rot: [Math.PI / 2, 0, 0], seg: 10, tseg: 3 });
      k.cyl(0.07, 0.08, 0.06, [sx * 0.72, 0.03, TZ - 0.15], p.trim, { seg: 8 });
      k.cone(0.05, 0.14, [sx * 0.72, 2.07, TZ - 0.15], p.cloth1, { seg: 8 });
    }
    // ---- brass corners on the table
    for (const sx of [-1, 1]) for (const sz2 of [-1, 1]) k.box(0.05, 0.03, 0.05, [sx * (TW / 2), TY - 0.02, TZ + sz2 * (TD / 2)], p.gold, { ground: false });
  }
  makeItem() { return this._piece(10 + (this.L.plank ? 1 : 0) - 1); }
  _piece(i) {
    const p = this.pal;
    if (i === 10) {
      const t = this.kit.thing(merged([{ geom: new THREE.BoxGeometry(PL.w, PL.h, PL.d), color: p.wood }, { geom: new THREE.BoxGeometry(PL.w + 0.002, 0.004, 0.02), color: p.cloth1, pos: [0, PL.h / 2, 0] }]),
        this.game.material(0, 'vertex'), [0, 1, 0], { type: 'box', hx: PL.w / 2, hy: PL.h / 2, hz: PL.d / 2, friction: 0.8, restitution: 0.05 }, { mat: 'wood', mass: 0.15, ccd: true, angDamp: 0.4, linDamp: 0.1 });
      const it = this.item(t, { kind: 'plank', holdOffset: new V3(0, -0.04, -0.05), radius: 0.12, dropSpeed: 5 });
      it.piece = 'plank';
      return it;
    }
    const c = [p.red, p.blue, p.yellow, p.green, p.purple][i % 5];
    const prof = [[RB, -H / 2], [RB + 0.003, -H / 2 + 0.006], [RT + 0.001, H / 2 - 0.002], [RT * 0.8, H / 2], [0, H / 2]].map(([r, y]) => new THREE.Vector2(r, y));
    const geo = merged([
      { geom: new THREE.LatheGeometry(prof, 20), color: c },
      { geom: new THREE.CylinderGeometry(RB * 0.82, RB * 0.86, 0.014, 20, 1, true), color: p.white, pos: [0, -H / 2 + 0.03, 0] },
      // round six: a rolled rim bead, two thin ribs up the side, a gold star on the base
      { geom: new THREE.TorusGeometry(RB + 0.002, 0.0028, 4, 22), color: c, pos: [0, -H / 2 + 0.002, 0], rot: [Math.PI / 2, 0, 0] },
      ...[0.35, 0.7].map(f => ({ geom: new THREE.TorusGeometry(RB + (RT - RB) * f + 0.0012, 0.0012, 3, 22), color: p.white, pos: [0, -H / 2 + H * f, 0], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.CircleGeometry(0.012, 5), color: p.gold, pos: [0, H / 2 + 0.0006, 0], rot: [-Math.PI / 2, 0, 0] },
    ]);
    // a plain cylinder collider (a smooth flat rim sits still; a many-sided hull rocks on its corners)
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], { type: 'cyl', r: RB - 0.002, hh: H / 2, friction: 0.8, restitution: 0.05 },
      { mat: 'plastic', mass: 0.05, ccd: true, angDamp: 1.0, linDamp: 0.2 });
    const it = this.item(t, { kind: 'cup', holdOffset: new V3(0, -0.06, -0.04), radius: RB, dropSpeed: 5 });
    it.piece = 'cup';
    this.cups.push(it);
    return it;
  }
  _buildTray() { return new THREE.Group(); }
  // waiting places: two nested stacks of five (the plank lies in front)
  slotPos(i) {
    if (i === 10) return this.kit.toWorld([0, TY + PL.h / 2 + 0.004, TZ + 0.15]);
    const side = i < 5 ? -1 : 1, k = i % 5;
    return this.kit.toWorld([side * 0.42, TY + H / 2 + 0.002 + k * NEST, BZ]);
  }
  restQuat() { return this.rootQ.clone(); }

  setup() {
    this.items.forEach((it, i) => { it.index = i; });
    this.items.forEach(it => this.toTray(it));
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.full = 0; this.fullSince = -1; this.filled = this.slots.map(() => null); this.fallen = new Map();
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    this.detail = '';
    this._draw();
  }
  get rt() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }

  // ------------------------------------------------------------------ hands: a piece stays upright and square in your hand
  _hands(now) {
    super._hands(now);
    for (const h of this.game.input.hands) {
      const it = h.held;
      if (!it || it.booth !== this || it.state !== 'held') continue;
      it.holdQuat.copy(h.quat).invert().multiply(this.rootQ);
      it._target(h, it.to.p, it.to.q);
    }
  }
  // let go: set it down gently (no spin, a soft drop), and never inside another piece or the table
  onThrow(it) {
    const b = it.body, lv = b.linvel();
    let v = new V3(lv.x, lv.y, lv.z);
    if (v.length() < 1.5) v.multiplyScalar(0.3);
    b.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    b.setRotation(this.rootQ, true);
    const p = this.kit.toLocal(it.position), half = it.piece === 'plank' ? PL.h / 2 : H / 2;
    let floor = Math.abs(p.x) < TW / 2 && Math.abs(p.z - TZ) < TD / 2 ? TY : -Infinity;
    for (const o of this.items) {
      if (o === it || o.state === 'held' || o.state === 'fetch' || o.state === 'rest') continue;
      const q = this.kit.toLocal(o.position);
      const top = q.y + (o.piece === 'plank' ? PL.h / 2 : H / 2);
      const over = o.piece === 'plank' || it.piece === 'plank'
        ? Math.abs(q.x - p.x) < (o.piece === 'plank' ? PL.w / 2 : RT) + (it.piece === 'plank' ? PL.w / 2 : RB) && Math.abs(q.z - p.z) < 0.06
        : Math.hypot(q.x - p.x, q.z - p.z) < RB + RT;
      if (over && q.y < p.y + half && top > floor) floor = top;
    }
    if (p.y - half < floor + 0.002) { p.y = floor + half + 0.003; const w = this.kit.toWorld(p); b.setTranslation({ x: w.x, y: w.y, z: w.z }, true); }
  }
  // a piece that settles on the table stays where you put it; anything else goes back to its stack
  _backToTray(it) {
    const p = this.kit.toLocal(it.position);
    if (p.y > TY - 0.02 && Math.abs(p.x) < TW / 2 + 0.02 && Math.abs(p.z - TZ) < TD / 2 + 0.02) return;
    super._backToTray(it);
  }

  // ------------------------------------------------------------------ per frame: spots, the clock, the end
  _isIn(it, s) {
    if (it.piece !== s.kind || it.state === 'held' || it.state === 'fetch' || it.state === 'rest') return false;
    const p = this.kit.toLocal(it.position);
    if (Math.abs(p.y - s.y) > 0.025 || it.tilt() > 14 || it.speed() > 0.2) return false;
    if (s.kind === 'plank') {
      const ax = new V3(1, 0, 0).applyQuaternion(it.quaternion).applyQuaternion(this.rootQ.clone().invert());
      return Math.abs(p.x - s.x) < 0.05 && Math.abs(p.z - s.z) < 0.04 && Math.abs(ax.x) > 0.94;
    }
    return Math.hypot(p.x - s.x, p.z - s.z) < 0.03;
  }
  tick(dt) {
    if (this.state !== 'play') { this._draw(); return; }
    if (this.t0 < 0 && this.items.some(it => it.state === 'held' || it.state === 'fetch')) {
      this.t0 = this.turnTime;
      this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.2, TZ]) });
      this.game.fx?.say?.('Go!', this.kit.toWorld([0, 1.55, TZ - 0.2]));
    }
    // a piece lying off the table (on the deck) goes back to its stack after a moment
    for (const it of this.items) {
      if (it.state !== 'done') continue;
      const p = this.kit.toLocal(it.position);
      if (p.y < TY - 0.08 && it.speed() < 0.1) { const t = (this.fallen.get(it) || 0) + dt; this.fallen.set(it, t); if (t > 0.6) { this.fallen.delete(it); this.toTray(it); } }
    }
    // which spots are filled (each piece fills one spot)
    const used = new Set();
    let n = 0;
    this.slots.forEach((s, i) => {
      const it = this.items.find(o => !used.has(o) && this._isIn(o, s));
      this.filled[i] = it || null;
      if (it) { used.add(it); n++; }
    });
    if (n > this.full && this.rt >= 0) this.game.audio?.play('pop', { pos: this.kit.toWorld([0, TY + 0.2, BZ]), strength: 0.2 });
    this.full = n;
    const rt = this.rt;
    if (rt >= 0 && !this.ended) {
      this.bar.scale.x = Math.max(0.001, 1 - rt / LIMIT);
      if (rt > LIMIT - 5) this.barMat.color.set(Math.floor(rt * 4) % 2 ? this.pal.red : this.pal.bulb);
      if (n === this.slots.length) { if (this.fullSince < 0) this.fullSince = rt; if (rt - this.fullSince > 0.3) this._done(this.fullSince); }
      else this.fullSince = -1;
      if (!this.ended && rt >= LIMIT) this._timeUp();
    }
    this._draw();
  }
  idleTick() { this._draw(); }
  _done(t) {
    this.ended = true;
    const at = this.kit.toWorld([0, TY + 0.6, BZ]);
    this.game.audio?.play('bell', { pos: at });
    this.game.fx?.burst?.('confetti', at, this.pal.gold);
    for (const h of this.game.input.hands) if (h.held?.booth === this) h.pulse(0.6, 80);
    this.log.push({ ev: 'built', t: +t.toFixed(2) });
    if (t <= this.L.ace) { this.makeAce(at); this.detail = `Built in ${t.toFixed(1)} s!`; }
    else { this.award(clamp(Math.round(99 * (this.L.ace / t) ** CURVE), 46, 99), `${t.toFixed(1)} s`, at); this.detail = `Built in ${t.toFixed(1)} s`; }
    this.later(1.2, () => this.clear());
  }
  _timeUp() {
    this.ended = true;
    const n = this.full;
    this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.2, TZ]) });
    if (n) this.award(Math.round(4.5 * n), `${n} of ${this.slots.length}`, this.kit.toWorld([0, TY + 0.6, BZ]));
    this.detail = `${n} of ${this.slots.length} spots in ${LIMIT} s`;
    this.later(1.0, () => this.clear());
  }
  _draw() {
    const filled = this.filled || [];
    this.slots.forEach((s, i) => {
      const c = filled[i] ? this.ghostCols.full : s.needs.every(j => filled[j]) ? this.ghostCols.next : this.ghostCols.empty;
      this.ghost.setColorAt(i, c);
    });
    this.ghost.instanceColor.needsUpdate = true;
  }
  finish() { super.finish(); }
  aimTargets() { return []; }

  // ------------------------------------------------------------------ a scripted stacker
  // Picks the lowest open spot whose supports are done, takes the nearest free cup (from its own side's stack, or a cup
  // that missed its spot), carries it over, lowers it and lets go a little above the spot with an error by skill. A
  // practised player uses both hands at once, one per side; others use one hand. Knocked cups are picked up again.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const day = 0.65 + 0.7 * rnd(); P.speed *= day; P.think /= day;          // some turns go better than others
    const sides = skill >= 0.5 ? ['left', 'right'] : [this.side === -1 ? 'left' : 'right'];
    const qHand = this.rootQ.clone().multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), -0.5));
    const reserved = new Set(), busy = new Set();
    const hp = side => this.kit.toLocal(d.hand(side).holdPoint());
    const go = async (side, local, extra = 0) => {
      const h = d.hand(side), off = h.holdOffset.clone().applyQuaternion(qHand);
      const to = this.kit.toWorld(local).sub(off), dist = to.distanceTo(h.pos);
      await d.move(side, to, Math.max(0.12, dist / P.speed + extra), qHand);
    };
    const freePiece = (kind, side) => {
      const inSlot = new Set(this.filled.filter(Boolean));
      return this.items.filter(it => it.piece === kind && !inSlot.has(it) && !busy.has(it) && it.state !== 'held' && it.state !== 'fetch' && it.state !== 'flying')
        .map(it => ({ it, p: this.kit.toLocal(it.position) }))
        .filter(o => o.p.y > TY - 0.02)
        .sort((a, b) => (Math.sign(a.p.x) === (side === 'left' ? -1 : 1) ? 0 : 0.5) + a.p.y * -2 + Math.abs(a.p.x) * 0.1 - ((Math.sign(b.p.x) === (side === 'left' ? -1 : 1) ? 0 : 0.5) + b.p.y * -2 + Math.abs(b.p.x) * 0.1))[0];
    };
    const nextSlot = side => {
      const open = this.slots.filter(s => !this.filled[s.i] && !reserved.has(s.i) && s.needs.every(j => this.filled[j]));
      open.sort((a, b) => (a.y - b.y) * 10 + (Math.sign(a.x) === (side === 'left' ? -1 : 1) ? 0 : 0.3) - (Math.sign(b.x) === (side === 'left' ? -1 : 1) ? 0 : 0.3));
      return open[0];
    };
    const loop = async side => {
      const h = d.hand(side);
      await go(side, [side === 'left' ? -0.2 : 0.2, TY + 0.25, BZ + 0.1]);
      while (alive()) {
        const s = nextSlot(side);
        const pc = s && freePiece(s.kind, side);
        if (!s || !pc) { await d.wait(side, 0.15); continue; }
        reserved.add(s.i); busy.add(pc.it);
        await d.wait(side, P.think * (0.6 + 0.8 * rnd()));
        // reach the piece from above, take it, lift it
        const at = this.kit.toLocal(pc.it.position);
        await go(side, [at.x, at.y + 0.12, at.z]);
        await go(side, [at.x, at.y + 0.002, at.z], 0.05);
        await d.set(side, 'grip', 1);
        await d.wait(side, 0.05);
        if (h.held !== pc.it && !h.held) { reserved.delete(s.i); busy.delete(pc.it); await d.set(side, 'grip', 0); continue; }
        const it = h.held; busy.add(it);
        const up = Math.max(at.y, s.y) + (s.kind === 'cup' ? H : PL.h) + 0.06;
        await go(side, [at.x, up, at.z]);
        // over the spot, down, let go
        const ex = P.err * g(), ez = P.err * g();
        await go(side, [s.x + ex, up, s.z + ez]);
        await go(side, [s.x + ex, s.y + 0.004 + P.gap * rnd(), s.z + ez], 0.08);
        await d.wait(side, 0.04);
        await d.set(side, 'grip', 0);
        await d.wait(side, 0.05);
        const back = hp(side); back.y += 0.1;
        await go(side, back.toArray());
        // give it a moment to settle before calling that spot done (or free again)
        const wait = async () => { for (let k = 0; k < 8 && alive(); k++) { if (this.filled[s.i]) break; await d.wait(side, 0.05); } };
        await wait();
        reserved.delete(s.i); busy.delete(it); busy.delete(pc.it);
      }
      await d.set(side, 'grip', 0);
    };
    await Promise.all(sides.map(loop));
  }
}

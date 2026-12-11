// TIN CAN ALLEY: tin cans stacked in pyramids on a shelf. Knock them OFF the shelf with three balls.
// Real-life trick: the shelf is deeper than it looks, so a can that only tips over (or is nudged backward) stays on the
// shelf and doesn't count, and the bottom row is heavier than the rest. A soft or high hit only topples the top.
// Here both are shown openly: the shelf runs on behind the pyramid, and the heavy bottom cans wear a dark base band.
// Hit the bottom row hard and square in the middle so the cans fly off, then mop up the stragglers.
// Points: 7 a can that leaves the shelf (10 in Can and Post). ACE: clear the shelf, every can off with your three balls.
// (Tested over 100 scripted turns per skill: "all ten within two balls" came out at about 1% for casual adults and 13%
// for practised players, too rare; the clean sweep with three balls lands at about 2% / 11% / 62%.)
// Layouts: 0 Classic Ten (4-3-2-1 on one shelf), 1 Sliding Shelf (the same pyramid on a shelf that glides slowly side
// to side on a rail: lead it), 2 Can and Post (a 3-2-1 on a shelf on the left, one lone can high on a gold post).
import { THREE, V3 } from '../core/util.js';
import { merged } from '../core/kit.js';
import { velForSpeed, velForTime } from '../core/throw.js';
import { Booth, botNoise } from './base.js';
import { boardwalkGate, counterTrim, seaside } from './boardwalk-look.js';

const CAN_R = 0.045, CAN_H = 0.13, GAP = 0.003;
const MASS_BOTTOM = 0.14, MASS = 0.1;                  // kg
const BALL_M = 0.12;

// shelves: x, y (top), z (the cans' centre line), w, front / back (shelf edges in front of / behind that line), rows
const LAYOUTS = [
  { per: 7, shelves: [{ x: 0, y: 1.02, z: -3.0, w: 0.76, front: 0.1, back: 0.12, rows: [4, 3, 2, 1] }] },
  { per: 7, shelves: [{ x: 0, y: 1.02, z: -3.0, w: 0.76, front: 0.13, back: 0.2, rows: [4, 3, 2, 1] }], slide: { amp: 0.24, period: 7 }, mass: 1.3 },
  { per: 10, shelves: [{ x: -0.36, y: 0.95, z: -2.9, w: 0.6, front: 0.08, back: 0.08, rows: [3, 2, 1] },
    { x: 0.42, y: 1.3, z: -3.15, w: 0.16, front: 0.07, back: 0.07, rows: [1] }], mass: 0.75 },
];

export default class TinCans extends Booth {
  static info = {
    id: 'cans', name: 'Tin Can Alley', icon: 'can',
    how: 'Knock every can OFF the shelf. Hit the bottom row hard.', ace: 'Clear the shelf: every can off',
    items: 3, shell: { w: 2.8, d: 4.2 }, settleMax: 6,
    variants: 3, variantNames: ['Classic Ten', 'Sliding Shelf', 'Can and Post'],
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.shelves = L.shelves.map(s => ({ ...s, dx: 0 }));
    this.clk = 0;
    for (const S of this.shelves) {
      if (L.slide) this._slidingShelf(S); else if (S.w < 0.3) this._post(S); else this._shelf(S);
    }

    // a catch net behind (see-through: the fair is open to the sky), a bulb string and a round can emblem on top
    const bz = -3.62, top = 1.88;
    this._net(1.7, 1.75, [0, 0.98, bz]);
    k.stripes(1.6, 0.2, 0.012, 9, [0, 1.74, bz + 0.03], [p.cloth1, p.cloth2]);
    for (let i = 0; i <= 8; i++) k.sphere(0.02, [-0.8 + i * 0.2, top + 0.05, bz + 0.03], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    k.cyl(0.2, 0.2, 0.03, [0, 2.12, bz + 0.02], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 24 });
    k.cyl(0.17, 0.17, 0.034, [0, 2.12, bz + 0.02], p.cloth1, { rot: [Math.PI / 2, 0, 0], seg: 24 });
    k.box(0.13, 0.18, 0.04, [0, 2.12, bz + 0.03], p.metal, {});
    k.box(0.135, 0.07, 0.045, [0, 2.12, bz + 0.03], p.white, {});
    k.box(0.14, 0.02, 0.048, [0, 2.21, bz + 0.03], p.metal, {});
    k.box(0.14, 0.02, 0.048, [0, 2.03, bz + 0.03], p.metal, {});
    // a low sawdust tray on the floor behind the shelf (cans and balls land soft and stay)
    k.box(1.7, 0.04, 0.8, [0, 0.12, -3.2], p.cream, { collide: true, mat: 'felt', shade: 0.05 });
    for (const s of [-1, 1]) k.box(0.04, 0.1, 0.8, [s * 0.87, 0.15, -3.2], p.wood, { collide: true, mat: 'wood' });

    // the cans: tin body, a colored label, rims
    const mat = this.game.material(0, 'vertex');
    const labels = [p.red, p.blue, p.green, p.yellow];
    const canGeo = (lc, heavy) => merged([
      { geom: new THREE.CylinderGeometry(CAN_R * 0.97, CAN_R * 0.97, CAN_H - 0.006, 18), color: p.metal },
      { geom: new THREE.CylinderGeometry(CAN_R * 1.005, CAN_R * 1.005, CAN_H * 0.56, 18, 1, true), color: lc, pos: [0, 0.006, 0] },
      { geom: new THREE.CylinderGeometry(CAN_R * 1.01, CAN_R * 1.01, 0.01, 18, 1, true), color: p.white, pos: [0, CAN_H * 0.14, 0] },
      { geom: new THREE.CylinderGeometry(CAN_R * 1.01, CAN_R * 1.01, 0.012, 18, 1, true), color: heavy ? p.dark : p.metal, pos: [0, -CAN_H * 0.36, 0] },
      { geom: new THREE.TorusGeometry(CAN_R * 0.97, 0.003, 4, 18), color: p.metal, pos: [0, CAN_H / 2 - 0.003, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(CAN_R * 0.97, 0.003, 4, 18), color: p.metal, pos: [0, -CAN_H / 2 + 0.003, 0], rot: [Math.PI / 2, 0, 0] },
      // round six: a sunk lid with a pull ring, tin ribs above and below the label, painted medallions on the label
      { geom: new THREE.CylinderGeometry(CAN_R * 0.82, CAN_R * 0.82, 0.002, 16), color: p.white, pos: [0, CAN_H / 2 - 0.004, 0] },
      { geom: new THREE.TorusGeometry(0.008, 0.0018, 3, 10), color: p.gold, pos: [0.012, CAN_H / 2 - 0.002, 0], rot: [Math.PI / 2, 0, 0] },
      ...[0.31, 0.36, -0.25].map(y => ({ geom: new THREE.TorusGeometry(CAN_R * 0.975, 0.0015, 3, 18), color: p.white, pos: [0, CAN_H * y, 0], rot: [Math.PI / 2, 0, 0] })),
      ...[0, Math.PI].map(a => ({ geom: new THREE.CylinderGeometry(0.012, 0.012, 0.003, 5), color: heavy ? p.gold : p.cream, pos: [Math.sin(a) * CAN_R * 1.01, 0.006, Math.cos(a) * CAN_R * 1.01], rot: [Math.PI / 2, a, 0] })),
    ]);
    const geos = labels.map(lc => canGeo(lc, false)), heavyGeos = labels.map(lc => canGeo(lc, true));
    const br = 0.004;
    const shape = { type: 'roundcyl', hh: CAN_H / 2 - br, r: CAN_R - br, br };
    this.cans = [];
    let n = 0;
    for (const S of this.shelves) S.rows.forEach((count, row) => {
      for (let i = 0; i < count; i++) {
        const x = S.x + (i - (count - 1) / 2) * (2 * CAN_R + GAP);
        const y = S.y + CAN_H / 2 + row * (CAN_H + 0.0008) + 0.0004;
        const c = this.kit.thing((row === 0 ? heavyGeos : geos)[(n + row) % geos.length], mat, [x, y, S.z], shape, { mat: 'tin', mass: (row === 0 ? MASS_BOTTOM : MASS) * (L.mass || 1), linDamp: 0.1, angDamp: 0.25 });
        c.row = row; c.shelf = S;
        this.cans.push(c);
        n++;
      }
    });
    this.targets.push(...this.cans);
    this.dress();

    // a soft floor: anything that drops onto the sawdust or the deck slows right down; and the sliding shelf
    this.onStep(dt => {
      if (L.slide) { this.clk += dt; this._slide(); }
      if (this.state !== 'play' && this.state !== 'wrap') return;
      for (const it of this.items) if (it.state === 'flying' && !it._soft && it.position.y < this.root.position.y + 0.3) this._soften(it.body, it);
      for (const c of this.cans) if (!c._soft && c.position.y < this.root.position.y + 0.3) this._soften(c.body, c);
    });
  }

  // Round six (2026-12-11): the look. A carved gate and a fishing-shack seaside diorama behind the back wall
  // (boardwalk-look.js), rope and life rings on the catch net, crates, a pail of spare cans and a rope coil on the deck
  // beside the sawdust tray. Visual only: no colliders.
  dress() {
    const k = this.kit, p = this.pal, bz = -3.62, C = c => new THREE.Color(c);
    boardwalkGate(this, { gull: -1 });
    counterTrim(this);
    seaside(this, { kind: 'shack', sun: -1, boats: 1 });
    k.cyl(0.011, 0.011, 1.8, [0, 0.98 + 1.75 / 2 + 0.14, bz + 0.035], p.wood, { rot: [0, 0, Math.PI / 2], seg: 6, ground: false });
    for (const s of [-1, 1]) {
      k.sphere(0.045, [s * 0.85, 0.98 + 1.75 / 2 + 0.15, bz], p.gold, { seg: 10, ground: false });
      for (let q = 0; q < 4; q++) k.torus(0.07, 0.018, [s * 0.5, 2.12, bz + 0.03], q % 2 ? p.white : p.red, { arc: Math.PI / 2, rot: [0, 0, q * Math.PI / 2 + Math.PI / 4], seg: 6, tseg: 6, ground: false });
    }
    for (const [x, z, w, h, c] of [[-1.15, -3.45, 0.3, 0.28, p.wood], [-1.12, -3.12, 0.22, 0.2, p.yellow], [1.15, -3.5, 0.28, 0.26, p.wood]]) {
      k.box(w, h, w, [x, 0.1 + h / 2, z], C(c).multiplyScalar(0.92 + (Math.abs(x * z * 7) % 1) * 0.08), { shade: 0.15 });
      for (const t of [-1, 1]) k.box(w + 0.01, 0.025, w + 0.01, [x, 0.1 + h / 2 + t * h * 0.3, z], p.trim, { ground: false });
    }
    k.cyl(0.11, 0.09, 0.18, [1.12, 0.19, -3.1], p.metal, { seg: 14 });
    for (let i = 0; i < 5; i++) k.cyl(0.03, 0.03, 0.03, [1.08 + (i % 3) * 0.04, 0.29, -3.12 + (i % 2) * 0.05], [p.red, p.blue, p.green, p.yellow][i % 4], { seg: 8, ground: false });
    for (let i = 0; i < 3; i++) k.torus(0.1 - i * 0.025, 0.014, [-1.15, 0.13 + i * 0.025, -2.8], p.wood, { rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 4 });
  }
  award(points, label, pos) { super.award(points, label, pos); if (pos) this.game.fx?.burst?.('confetti', pos, null, 0.5); }

  // a fixed shelf: a thick plank on two trestles, a painted front edge and a striped skirt
  _shelf(S) {
    const k = this.kit, p = this.pal;
    const sz = S.z - (S.back - S.front) / 2, sd = S.front + S.back;
    k.box(S.w, 0.05, sd, [S.x, S.y - 0.025, sz], p.wood, { collide: true, mat: 'wood' });
    k.box(S.w + 0.02, 0.035, 0.02, [S.x, S.y - 0.03, S.z + S.front + 0.01], p.trim, { collide: false });
    for (const s of [-1, 1]) {
      k.box(0.05, S.y - 0.15, 0.05, [S.x + s * (S.w / 2 - 0.08), (S.y - 0.05) / 2 + 0.05, sz], p.post, { collide: true, mat: 'wood' });
      k.box(0.05, 0.05, sd + 0.1, [S.x + s * (S.w / 2 - 0.08), 0.13, sz], p.post, { collide: false });
    }
    k.stripes(S.w, Math.min(0.5, S.y - 0.5), 0.012, 6, [S.x, S.y - 0.05 - Math.min(0.5, S.y - 0.5) / 2, S.z + S.front + 0.004], [p.cloth1, p.cloth2]);
  }
  // a lone can's post: a round top on a striped pole
  _post(S) {
    const k = this.kit, p = this.pal;
    k.cyl(S.w / 2, S.w / 2, 0.04, [S.x, S.y - 0.02, S.z], p.gold, { collide: true, mat: 'wood', seg: 18 });
    k.cyl(0.03, 0.04, S.y - 0.14, [S.x, (S.y - 0.04) / 2 + 0.05, S.z], p.post, { collide: true, mat: 'wood', seg: 10 });
    for (let i = 0; i < 4; i++) k.cyl(0.033, 0.033, 0.06, [S.x, 0.35 + i * 0.22, S.z], i % 2 ? p.cloth2 : p.cloth1, { seg: 10 });
  }
  // a shelf that glides on a rail: the plank (with its skirt) is a kinematic body the cans ride on
  _slidingShelf(S) {
    const k = this.kit, p = this.pal;
    const sd = S.front + S.back, zc = -(S.back - S.front) / 2;
    const geo = merged([
      { geom: new THREE.BoxGeometry(S.w, 0.05, sd), color: p.wood, pos: [0, -0.025, zc] },
      { geom: new THREE.BoxGeometry(S.w + 0.02, 0.035, 0.02), color: p.trim, pos: [0, -0.03, S.front + 0.01] },
      ...[0, 1, 2, 3, 4, 5].map(i => ({ geom: new THREE.BoxGeometry(S.w / 6, 0.3, 0.012), color: i % 2 ? p.cloth2 : p.cloth1, pos: [-S.w / 2 + S.w / 6 * (i + 0.5), -0.2, S.front + 0.004] })),
      ...[-1, 1].map(s => ({ geom: new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10), color: p.metal, pos: [s * (S.w / 2 - 0.08), -0.065, zc], rot: [0, 0, Math.PI / 2] })),
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.02, 0.035, sd), color: p.trim, pos: [s * (S.w / 2 - 0.01), 0.0175, zc] })),
    ]);
    // end stops at both ends, so a can lying on the moving shelf can't just roll off by itself
    const shapes = [{ type: 'box', hx: S.w / 2, hy: 0.025, hz: sd / 2, pos: new V3(0, -0.025, zc) },
      ...[-1, 1].map(s => ({ type: 'box', hx: 0.01, hy: 0.0175, hz: sd / 2, pos: new V3(s * (S.w / 2 - 0.01), 0.0175, zc) }))];
    S.body = k.thing(geo, this.game.material(0, 'vertex'), [S.x, S.y, S.z], shapes, { kind: 'kinematic', mat: 'wood' });
    // the rail it rides on, between two posts
    const span = S.w + 2 * this.L.slide.amp + 0.3;
    k.box(span, 0.04, 0.06, [S.x, S.y - 0.1, S.z + zc], p.metal, { collide: true, mat: 'metal' });
    for (const s of [-1, 1]) k.box(0.06, S.y - 0.08, 0.06, [S.x + s * span / 2, (S.y - 0.08) / 2, S.z + zc], p.post, { collide: true, mat: 'wood' });
    this._slide(true);
  }
  _slideX(t) { const s = this.L.slide; return s ? s.amp * Math.sin(2 * Math.PI * t / s.period) : 0; }
  _slideV(t) { const s = this.L.slide; return s ? s.amp * 2 * Math.PI / s.period * Math.cos(2 * Math.PI * t / s.period) : 0; }
  _slide(teleport = false) {
    const S = this.shelves[0];
    S.dx = this._slideX(this.clk);
    const p = this.kit.toWorld([S.x + S.dx, S.y, S.z]);
    if (teleport) { S.body.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true); S.body.obj.position.copy(p); }
    else S.body.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
  }

  // a see-through catch net in a frame (one soft collider), facing the player
  _net(w, h, [x, y, z]) {
    const k = this.kit, p = this.pal;
    for (const s of [-1, 1]) k.box(0.06, h + 0.1, 0.06, [x + s * w / 2, y + 0.05, z], p.trim, {});
    k.box(w + 0.1, 0.06, 0.06, [x, y + h / 2 + 0.1, z], p.trim, {});
    for (let i = 1; i < 12; i++) k.box(0.006, h, 0.006, [x - w / 2 + w * i / 12, y, z], p.cloth2, {});
    for (let j = 0; j < 11; j++) k.box(w, 0.006, 0.006, [x, y - h / 2 + h * (j + 0.5) / 11, z], p.cloth2, {});
    k.colBox(w, h, 0.05, [x, y, z], null, 'cloth');
  }

  _soften(body, o) { body.setLinearDamping(3); body.setAngularDamping(3); o._soft = true; }

  makeItem() { return this.ball(0.037, BALL_M, this.pal.ball, { mat: 'ball' }); }

  setup() {
    this.offCount = 0;
    if (this.L.slide) { this.clk = 0; this._slide(true); }
    for (const c of this.cans) { c.body.setLinearDamping(0.1); c.body.setAngularDamping(0.25); c._soft = false; if (this.L.slide) c.body.wakeUp(); }
  }
  onThrow(it) { it.body.setLinearDamping(0.05); it.body.setAngularDamping(0.3); it._soft = false; }

  // off the shelf = its centre has dropped below the shelf top, or it is past the shelf's edges
  isOff(c) {
    const l = this.kit.toLocal(c.position), S = c.shelf;
    if (l.y < S.y - 0.01) return true;
    return Math.abs(l.x - S.x - S.dx) > S.w / 2 + 0.01 || l.z > S.z + S.front + 0.01 || l.z < S.z - S.back - 0.01;
  }
  // only cans still on a shelf keep the judge waiting (a can riding the sliding shelf isn't "moving")
  busy() {
    const sv = this._slideV(this.clk);
    return this.cans.some(c => {
      if (this.isOff(c)) return false;
      if (!this.L.slide) return c.moving();
      const v = c.body.linvel();
      return Math.hypot(v.x - sv, v.y, v.z) > 0.06 || c.spinRate() > 0.4;
    });
  }

  // a can that rolls off after its throw was judged still counts (and may finish the shelf)
  tick() {
    if (this.state !== 'play' || this.cleared || !this.used || this.pending.length || this.flying.length) return;
    if (this.cans.filter(c => this.isOff(c)).length > this.offCount && !this.busy()) this.afterThrow(null, this.used);
  }

  afterThrow(item, n) {
    const off = this.cans.filter(c => this.isOff(c)).length, at = this.kit.toWorld([0, 1.65, this.shelves[0].z]);
    const newly = off - this.offCount;
    this.offCount = off;
    if (newly > 0) this.award(this.L.per * newly, newly > 1 ? `${newly} cans` : 'can', at);
    else if (n < this.info.items) this.game.fx?.say?.(['Aim low!', 'So close!', 'Hit the bottom row!'][n % 3], this.kit.toWorld([0, 1.5, -2.4]));
    if (off === this.cans.length) {
      this.makeAce(at);
      this.game.fx?.burst?.('confetti', at);
      this.clear();
    }
    this.detail = `${off} of ${this.cans.length} cans`;
  }

  aimTargets() {
    const up = this.cans.filter(c => !this.isOff(c));
    if (!up.length) { const S = this.shelves[0]; return [this.kit.toWorld([S.x + S.dx, S.y + 0.06, S.z])]; }
    return [this._aimPoint(up)];
  }
  // the base of the biggest group still on the fullest shelf (what a player would aim at); dx: where its shelf will be
  _aimPoint(up, dxAhead = null) {
    const byShelf = this.shelves.map(S => up.filter(c => c.shelf === S));
    const cans = byShelf.reduce((a, b) => b.length > a.length ? b : a, []);
    const S = cans[0].shelf, shift = dxAhead == null ? 0 : dxAhead - S.dx;
    const ls = cans.map(c => this.kit.toLocal(c.position));
    const near = a => ls.filter(b => Math.abs(b.x - a.x) < 0.09);
    let best = ls[0];
    for (const l of ls) { const n = near(l).length, nb = near(best).length; if (n > nb || (n === nb && l.y < best.y)) best = l; }
    const group = near(best);
    const low = Math.min(...group.map(l => l.y));
    const bottom = group.filter(l => l.y < low + 0.05);
    const x = bottom.reduce((s, l) => s + l.x, 0) / bottom.length, z = bottom.reduce((s, l) => s + l.z, 0) / bottom.length;
    return this.kit.toWorld([x + shift, Math.max(S.y + 0.045, low), z]);
  }

  // Like the base botThrow, but the aim is worked out after the grab, for the moment of release (to lead a sliding shelf)
  async _botThrowAt(d, plan, skill, rnd) {
    const side = this.side === -1 ? 'left' : 'right', h = d.hand(side);
    const it = this.items.find(i => i.state === 'rest');
    if (!it) return;
    await d.grab(side, it, this.kit.toWorld([0.18 * (this.side || 1), 1.35, this.line - 0.15]));
    const late = 0.012, lead = 0.33;
    const { target, speed } = plan(lead, h.holdPoint());
    if (!target) return;
    let p = h.holdPoint().clone(), v = null;
    for (let k = 0; k < 2; k++) { v = velForSpeed(p, target, speed) || velForTime(p, target, 0.6); p = h.holdPoint().clone().addScaledVector(v, late); }
    await d.throwVel(side, botNoise(v, skill, rnd), { late });
    await d.move(side, this.kit.toWorld([0.25 * (this.side || 1), 1.0, this.line]), 0.2);
  }

  async bot(d, skill, rnd) {
    const speed = 9 + skill * 4;
    while (this.state === 'play' && this.left > 0) {
      const up = this.cans.filter(c => !this.isOff(c));
      if (!up.length) break;
      if (!this.L.slide) await this.botThrow(d, this._aimPoint(up), { speed, skill, rnd });
      else await this._botThrowAt(d, (lead, from) => {
        const live = this.cans.filter(c => !this.isOff(c));
        if (!live.length) return {};
        const now = this._aimPoint(live), tf = Math.hypot(now.x - from.x, now.z - from.z) / speed;
        return { target: this._aimPoint(live, this._slideX(this.clk + lead + tf)), speed };
      }, skill, rnd);
      await this.botWaitSettled(d);
    }
  }
}

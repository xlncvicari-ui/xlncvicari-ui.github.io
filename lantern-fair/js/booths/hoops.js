// HOOP SHOT: a backboard and a rim at the back of the booth, a small rubber ball, five shots.
// Real-life trick: the carnival rim is smaller than it looks and squeezed a little oval (narrow front to back), and the
// ball is pumped up hard, so a flat shot clips the front of the rim and rattles out. What works is a high, soft arc that
// drops in. Here it is out in the open: the rim is visibly oval and the ball is lively. The rim itself is kinder than a
// carnival one (about three balls wide, a real one is barely 1.6) so families still sink baskets.
// Points: 18 a basket, +2 for a swish (nothing but net), 5 for a shot that hits the rim and stays out.
// One of the five balls is the gold MONEY BALL.
// ACE: swish the money ball. (Tested over 200 scripted turns: "five for five" came out at 1-2% for casual adults, under
// the 5% the fair wants; a money-ball swish lands at about 6% / 20% / 55% for a child, a casual adult and a practised
// player, and every turn ends on a big shot everyone watches.)
// Layouts: 0 Free Throw (one hoop), 1 Sliding Hoop (the hoop glides slowly side to side on an overhead rail: lead it),
// 2 Twin Rims (a low near hoop worth 15 and a high far gold hoop worth 20; the money ball must swish the gold one).
import { THREE, V3, Q } from '../core/util.js';
import { merged } from '../core/kit.js';
import { velForTime } from '../core/throw.js';
import { Booth, botNoise } from './base.js';
import { boardwalkGate, counterTrim, seaside } from './boardwalk-look.js';

const BOARD_W = 0.9, BOARD_H = 0.6;
const TUBE = 0.009, BALL_R = 0.068;
const SWISH = 2, RIM = 5;

// rims: x, boardZ (front of the backboard), y (rim height), r (inner radius across), pts a basket, gold (the money hoop)
const LAYOUTS = [
  { rims: [{ x: 0, boardZ: -2.8, y: 2.0, r: 0.21, pts: 18, gold: true }] },
  { rims: [{ x: 0, boardZ: -2.8, y: 2.0, r: 0.21, pts: 18, gold: true }], slide: { amp: 0.32, period: 8 } },
  { rims: [{ x: -0.42, boardZ: -2.3, y: 1.75, r: 0.2, pts: 15 }, { x: 0.42, boardZ: -3.2, y: 2.25, r: 0.21, pts: 20, gold: true }] },
];

export default class HoopShot extends Booth {
  // oval: front-to-back size as a share of the radius; boardE: backboard bounce; ballE: ball bounce
  static tune = { oval: 0.92, boardE: 0.3, ballE: 0.6 };
  static info = {
    id: 'hoops', name: 'Hoop Shot', icon: 'hoop',
    how: 'Arc it high and soft. Swish the gold money ball!', ace: 'Swish the gold money ball',
    items: 5, shell: { w: 2.8, d: 4.4, h: 3.0 }, settleMax: 5, wrap: 1.0,
    variants: 3, variantNames: ['Free Throw', 'Sliding Hoop', 'Twin Rims'],
  };

  build() {
    const k = this.kit, p = this.pal, T = this.constructor.tune, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.clk = 0;
    this.rims = L.rims.map(c => {
      const ax = c.r + TUBE, az = c.r * T.oval + TUBE;          // rim centre-line semi-axes
      return { ...c, ax, az, z: c.boardZ + 0.015 + 0.06 + az, dx: 0 };
    });
    for (const R of this.rims) {
      if (L.slide) this._movingHoop(R);
      else this._staticHoop(R);
    }
    const zb = Math.min(...this.rims.map(r => r.boardZ));
    // side nets and a back net so missed balls drop down (see-through: the fair is open to the sky), and a soft mat
    for (const s of [-1, 1]) this._net(1.6, 2.2, [s * 0.98, 1.2, zb + 0.45], 'x');
    this._net(1.9, 2.5, [0, 1.35, zb - 0.6], 'z');
    k.stripes(1.8, 0.2, 0.01, 9, [0, 2.7, zb - 0.57], [p.cloth1, p.cloth2]);
    for (let i = 0; i <= 8; i++) k.sphere(0.02, [-0.8 + i * 0.2, 2.84, zb - 0.56], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    k.box(1.9, 0.04, 1.9, [0, 0.12, zb + 0.6], p.green, { collide: true, mat: 'felt', shade: 0.05 });
    k.torus(0.5, 0.012, [0, 0.145, zb + 1.0], p.white, { rot: [Math.PI / 2, 0, 0], arc: Math.PI, seg: 18 });
    this.dress(zb);

    this.onStep(dt => {
      const playing = this.state === 'play' || this.state === 'wrap';
      if (L.slide) { this.clk += dt; this._slide(); }
      if (playing) for (const it of this.items) if (it.state === 'flying') this._watch(it);
    });
  }

  // Round six (2026-12-11): the look. A carved gate and a beach-hut diorama behind the back wall (boardwalk-look.js),
  // padded and brass-banded hoop posts, court lines on the mat, a gold-edged header on the back net with a little
  // painted scoreboard. Visual only: no colliders.
  dress(zb) {
    const k = this.kit, p = this.pal;
    boardwalkGate(this, { gull: 1 });
    counterTrim(this);
    seaside(this, { kind: 'huts', sun: 1, boats: 1 });
    if (!this.L.slide) for (const R of this.rims) {
      const X = R.x, BZ = R.boardZ, boardY = R.y + 0.2;
      for (let i = 0; i < 4; i++) k.box(0.13, 0.14, 0.13, [X, 0.3 + i * 0.16, BZ - 0.35], i % 2 ? p.blue : p.white, { shade: 0.05 });
      for (const y of [1.0, boardY - 0.3]) k.box(0.12, 0.03, 0.12, [X, y, BZ - 0.35], p.gold, { ground: false });
      for (const [dx, dz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) k.cyl(0.015, 0.015, 0.02, [X + dx, 0.17, BZ - 0.35 + dz], p.gold, { seg: 6 });
      k.box(0.24, 0.035, 0.01, [X, boardY + 0.3 - 0.04, BZ + 0.018], R.gold ? p.gold : p.cloth1, { ground: false });
    }
    // court lines on the mat: a key and a baseline
    const mz = zb + 0.6;
    for (const s of [-1, 1]) k.box(0.02, 0.004, 0.7, [s * 0.32, 0.142, mz + 0.4], p.white, { ground: false });
    k.box(0.66, 0.004, 0.02, [0, 0.142, mz + 0.75], p.white, { ground: false });
    k.box(1.86, 0.004, 0.02, [0, 0.142, mz - 0.9], p.white, { ground: false });
    // the back net's header: gold edges and a little painted scoreboard (HOME / GUEST lamps)
    const hz = zb - 0.57;
    for (const t of [-1, 1]) k.box(1.84, 0.025, 0.04, [0, 2.7 + t * 0.115, hz], p.gold, { ground: false });
    k.box(0.5, 0.24, 0.05, [0, 2.97, hz], p.dark, { ground: false });
    k.box(0.54, 0.02, 0.055, [0, 3.1, hz], p.gold, { ground: false });
    for (const t of [-1, 1]) { k.box(0.16, 0.1, 0.01, [t * 0.12, 2.95, hz + 0.03], p.accent, { glow: true, ground: false }); k.box(0.16, 0.025, 0.01, [t * 0.12, 3.04, hz + 0.03], p.cream, { ground: false }); }
  }
  award(points, label, pos) { super.award(points, label, pos); if (pos) this.game.fx?.burst?.('confetti', pos, null, 0.45); }

  // ---------------------------------------------------------------- hoops
  _staticHoop(R) {
    const k = this.kit, p = this.pal, T = this.constructor.tune, X = R.x, BZ = R.boardZ, boardY = R.y + 0.2;
    k.box(BOARD_W, BOARD_H, 0.03, [X, boardY, BZ], p.white, {});
    this.game.phys.fixed({ type: 'box', hx: BOARD_W / 2, hy: BOARD_H / 2, hz: 0.015, restitution: T.boardE, friction: 0.5 },
      this.kit.toWorld([X, boardY, BZ]), this.kit.quatWorld([0, 0, 0]), { mat: 'board', owner: this });
    for (const [w, h, x, y] of [[BOARD_W + 0.04, 0.03, 0, BOARD_H / 2], [BOARD_W + 0.04, 0.03, 0, -BOARD_H / 2], [0.03, BOARD_H, BOARD_W / 2, 0], [0.03, BOARD_H, -BOARD_W / 2, 0]])
      k.box(w, h, 0.04, [X + x, boardY + y, BZ + 0.002], R.gold && this.rims.length > 1 ? p.gold : p.trim, {});
    for (const [w, h, x, y] of [[0.32, 0.02, 0, 0.1], [0.32, 0.02, 0, -0.1], [0.02, 0.22, 0.15, 0], [0.02, 0.22, -0.15, 0]])
      k.box(w, h, 0.034, [X + x, R.y + 0.12 + y, BZ + 0.004], p.accent, {});
    k.box(0.1, boardY + 0.1, 0.1, [X, (boardY + 0.1) / 2, BZ - 0.35], p.post, { collide: true, mat: 'metal' });
    this._beam(new V3(X, boardY - 0.15, BZ - 0.32), new V3(X, boardY - 0.05, BZ - 0.03), 0.025, p.metal);
    this._beam(new V3(X, boardY + 0.25, BZ - 0.32), new V3(X, boardY + 0.2, BZ - 0.03), 0.025, p.metal);
    k.box(0.5, 0.06, 0.5, [X, 0.13, BZ - 0.35], p.metal, {});
    // the rim: an oval ring of real colliders, a bracket to the board and a net
    const n = 24, pts = [];
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; pts.push(new V3(X + Math.cos(a) * R.ax, R.y, R.z + Math.sin(a) * R.az)); }
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[i + 1], mid = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b);
      const q = new Q().setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize());
      k.cyl(TUBE, TUBE, len + 0.004, mid, R.gold && this.rims.length > 1 ? p.gold : p.red, { rot: q, seg: 6 });
      this.game.phys.fixed({ type: 'capsule', hh: len / 2, r: TUBE, restitution: 0.55, friction: 0.5 }, this.kit.toWorld(mid), this.kit.quatWorld(q), { mat: 'metal', owner: this });
    }
    k.box(0.06, 0.015, 0.07, [X, R.y - 0.005, BZ + 0.05], p.red, {});
    for (const [a, b] of this._netLines(R)) this._beam(a.add(new V3(X, R.y, R.z)), b.add(new V3(X, R.y, R.z)), 0.003, p.white);
    k.torus(1, 0.004, [X, R.y - 0.36, R.z], p.white, { rot: [Math.PI / 2, 0, 0], scale: [R.ax * 0.62, R.az * 0.62, 1], seg: 20 });
  }
  // the net's strings, relative to the rim centre
  _netLines(R) {
    const out = [], nb = 12, drop = 0.36, bot = 0.62;
    for (let i = 0; i < nb; i++) {
      const a = i / nb * Math.PI * 2, a2 = (i + 0.5) / nb * Math.PI * 2, a3 = a + Math.PI * 2 / nb;
      const top = new V3(Math.cos(a) * R.ax, -0.01, Math.sin(a) * R.az), top2 = new V3(Math.cos(a3) * R.ax, -0.01, Math.sin(a3) * R.az);
      const mid = new V3(Math.cos(a2) * R.ax * 0.8, -drop * 0.5, Math.sin(a2) * R.az * 0.8);
      const low = new V3(Math.cos(a) * R.ax * bot, -drop, Math.sin(a) * R.az * bot);
      out.push([top, mid.clone()], [mid.clone(), low], [top2, mid.clone()]);
    }
    return out;
  }
  // a hoop that slides along an overhead rail: board, rim and net are one kinematic body (origin at the rim centre)
  _movingHoop(R) {
    const k = this.kit, p = this.pal, T = this.constructor.tune, boardY = R.y + 0.2, bz = R.boardZ - R.z;
    const parts = [], cyl = (r, len, a, b, color) => {
      const q = new Q().setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize());
      parts.push({ geom: new THREE.CylinderGeometry(r, r, len, 6), color, pos: a.clone().add(b).multiplyScalar(0.5).toArray(), rot: new THREE.Euler().setFromQuaternion(q, 'YXZ').toArray().slice(0, 3) });
    };
    const box = (w, h, d, pos, color) => parts.push({ geom: new THREE.BoxGeometry(w, h, d), color, pos });
    box(BOARD_W, BOARD_H, 0.03, [0, 0.2, bz], p.white);
    for (const [w, h, x, y] of [[BOARD_W + 0.04, 0.03, 0, BOARD_H / 2], [BOARD_W + 0.04, 0.03, 0, -BOARD_H / 2], [0.03, BOARD_H, BOARD_W / 2, 0], [0.03, BOARD_H, -BOARD_W / 2, 0]])
      box(w, h, 0.04, [x, 0.2 + y, bz + 0.002], p.trim);
    for (const [w, h, x, y] of [[0.32, 0.02, 0, 0.1], [0.32, 0.02, 0, -0.1], [0.02, 0.22, 0.15, 0], [0.02, 0.22, -0.15, 0]])
      box(w, h, 0.034, [x, 0.12 + y, bz + 0.004], p.accent);
    for (const s of [-1, 1]) box(0.03, 2.62 - boardY - BOARD_H / 2, 0.03, [s * 0.3, (2.62 + boardY + BOARD_H / 2) / 2 - R.y, bz - 0.02], p.metal);
    box(0.06, 0.015, 0.07, [0, -0.005, bz + 0.05], p.red);
    const shapes = [{ type: 'box', hx: BOARD_W / 2, hy: BOARD_H / 2, hz: 0.015, pos: new V3(0, 0.2, bz), restitution: T.boardE, friction: 0.5, mat: 'board' }];
    const n = 24, pts = [];
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; pts.push(new V3(Math.cos(a) * R.ax, 0, Math.sin(a) * R.az)); }
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[i + 1], len = a.distanceTo(b);
      cyl(TUBE, len + 0.004, a, b, p.red);
      shapes.push({ type: 'capsule', hh: len / 2, r: TUBE, pos: a.clone().add(b).multiplyScalar(0.5), quat: new Q().setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize()), restitution: 0.55, friction: 0.5, mat: 'metal' });
    }
    for (const [a, b] of this._netLines(R)) cyl(0.003, a.distanceTo(b), a, b, p.white);
    this.hoop = k.thing(merged(parts), this.game.material(0, 'vertex'), [R.x, R.y, R.z], shapes, { kind: 'kinematic', mat: 'metal' });
    // the overhead rail it hangs from, on two posts
    for (const s of [-1, 1]) k.box(0.08, 2.75, 0.08, [s * 0.92, 1.375, R.boardZ - 0.05], p.post, { collide: true, mat: 'wood' });
    k.box(1.92, 0.07, 0.09, [0, 2.66, R.boardZ - 0.05], p.trim, {});
    this._slide(true);
  }
  _slideX(t) { const s = this.L.slide; return s ? s.amp * Math.sin(2 * Math.PI * t / s.period) : 0; }
  _slide(teleport = false) {
    const R = this.rims[0];
    R.dx = this._slideX(this.clk);
    const p = this.kit.toWorld([R.x + R.dx, R.y, R.z]), q = this.kit.quatWorld([0, 0, 0]);
    if (teleport) { this.hoop.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true); this.hoop.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); this.hoop.obj.position.copy(p); }
    else this.hoop.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
  }

  _beam(a, b, r, color) {
    const d = b.clone().sub(a), len = d.length();
    const q = new Q().setFromUnitVectors(new V3(0, 1, 0), d.normalize());
    this.kit.cyl(r, r, len, a.clone().add(b).multiplyScalar(0.5), color, { rot: q, seg: 5, collide: false });
  }
  // a see-through catch net in a frame (one soft collider). axis: the net's normal
  _net(w, h, [x, y, z], axis) {
    const k = this.kit, p = this.pal, along = axis === 'z';
    const box = (a, b, c, pos, col) => k.box(along ? a : c, b, along ? c : a, pos, col, {});
    for (const s of [-1, 1]) box(0.05, h, 0.05, along ? [x + s * w / 2, y, z] : [x, y, z + s * w / 2], p.post);
    box(w + 0.05, 0.05, 0.05, [x, y + h / 2, z], p.trim);
    for (let i = 1; i < 10; i++) box(0.006, h, 0.006, along ? [x - w / 2 + w * i / 10, y, z] : [x, y, z - w / 2 + w * i / 10], p.cloth2);
    for (let j = 0; j < 10; j++) box(w, 0.006, 0.006, [x, y - h / 2 + h * (j + 0.5) / 10, z], p.cloth2);
    k.colBox(along ? w : 0.04, h, along ? 0.04 : w, [x, y, z], null, 'cloth');
  }

  makeItem(i) {
    const money = i === this.info.items - 1;
    const it = this.ball(BALL_R, 0.2, money ? this.pal.gold : this.pal.accent, { mat: 'rubber' });
    it.money = money;
    // round six: a real ball's black seams (two crossing great circles and two curved side seams), same size and collider
    it.obj.geometry = merged([
      { geom: new THREE.SphereGeometry(BALL_R, 18, 12), color: money ? this.pal.gold : this.pal.accent },
      ...[[0, 0, 0], [0, Math.PI / 2, 0], [Math.PI / 2, 0, 0]].map(rot => ({ geom: new THREE.TorusGeometry(BALL_R * 1.004, BALL_R * 0.035, 4, 32), color: money ? this.pal.white : this.pal.dark, rot })),
    ]);
    it.obj.material = this.game.material(0, 'vertex');
    for (const c of it.body.userData.cols) c.setRestitution(this.constructor.tune.ballE);
    return it;
  }

  setup() { this.made = 0; this.swishes = 0; if (this.L.slide) { this.clk = 0; this._slide(true); } }
  onThrow(it) {
    it.body.setLinearDamping(0.05); it.body.setAngularDamping(0.3);
    it._rimT = false; it._boardT = false; it._basket = null; it._netted = null; it._soft = false;
    it._hs = this.rims.map(() => ({ ly: null, through: false }));
  }

  // the ball centre relative to a rim's centre (where it is now)
  _rimLocal(R, pos) { const l = this.kit.toLocal(pos); return new V3(l.x - R.x - R.dx, l.y - R.y, l.z - R.z); }
  _inOval(R, l, k = 1) { return (l.x / (R.ax - TUBE)) ** 2 + (l.z / (R.az - TUBE)) ** 2 < k * k; }

  _watch(it) {
    if (!it._hs) return;
    this.rims.forEach((R, i) => {
      const l = this._rimLocal(R, it.position), s = it._hs[i];
      // touching the rim: distance to the oval's centre line (near enough for an oval this round)
      const phi = Math.atan2(l.z / R.az, l.x / R.ax);
      const dRim = Math.hypot(Math.hypot(l.x, l.z) - Math.hypot(Math.cos(phi) * R.ax, Math.sin(phi) * R.az), l.y);
      if (dRim < BALL_R + TUBE + 0.006) it._rimT = true;
      if (l.z < R.boardZ + 0.015 - R.z + BALL_R + 0.008 && Math.abs(l.y - 0.2) < BOARD_H / 2 + BALL_R && Math.abs(l.x) < BOARD_W / 2 + BALL_R) it._boardT = true;
      // through the hoop: the centre crosses the rim plane going down inside the oval, then drops into the net
      if (s.ly != null && s.ly > 0 && l.y <= 0) s.through = this._inOval(R, l, 1.0) && it.body.linvel().y < 0;
      if (s.through && l.y > 0.02) s.through = false;                     // rattled back up and out
      if (s.through && l.y < -0.22 && this._inOval(R, l, 1.25) && !it._basket) it._basket = R;
      s.ly = l.y;
      // net drag: a ball in the net slows like it does in real string
      const inNet = l.y < 0 && l.y > -0.4 && this._inOval(R, l, 1.05);
      if (inNet && !it._netted) { it._netted = R; it.body.setLinearDamping(6); this.game.audio?.play('whoosh', { pos: it.position, strength: 0.3 }); }
      if (it._netted === R && !inNet && l.y < -0.4) { it._netted = null; it.body.setLinearDamping(0.05); }
    });
    if (!it._soft && it.position.y < this.root.position.y + 0.35) { it._soft = true; it.body.setLinearDamping(3); it.body.setAngularDamping(3); }
  }

  afterThrow(item, n) {
    const R = item?._basket || this.rims.find(r => r.gold);
    const at = this.kit.toWorld([R.x + R.dx, R.y + 0.5, R.z]);
    if (item?._basket) {
      this.made++;
      const swish = !item._rimT && !item._boardT;
      if (swish) this.swishes++;
      this.award(R.pts + (swish ? SWISH : 0), swish ? (item.money && R.gold ? 'MONEY BALL!' : 'swish!') : 'basket!', at);
      if (item.money && swish && R.gold) { this.makeAce(at); this.game.fx?.burst?.('confetti', at); }
      else if (item.money) this.game.fx?.say?.(R.gold ? 'Money ball! Off the rim, so close to an ACE' : 'Money ball! The gold hoop is the ACE', at);
    } else {
      if (item?._rimT) this.award(RIM, 'off the rim', at);
      else this.game.fx?.say?.(['Higher arc!', 'Softer!', 'Nearly!'][n % 3], at);
    }
    this.detail = `${this.made} of ${this.info.items}` + (this.swishes ? `, ${this.swishes} swish${this.swishes > 1 ? 'es' : ''}` : '');
  }

  aimTargets() { return this.rims.map(R => this.kit.toWorld([R.x + R.dx, R.y + 0.02, R.z])); }

  // Like the base botThrow, but the aim is worked out after the grab, for the moment of release (to lead a moving hoop)
  async _botThrowAt(d, plan, skill, rnd) {
    const side = this.side === -1 ? 'left' : 'right', h = d.hand(side);
    const it = this.items.find(i => i.state === 'rest');
    if (!it) return;
    await d.grab(side, it, this.kit.toWorld([0.18 * (this.side || 1), 1.35, this.line - 0.15]));
    const late = 0.012, lead = 0.33;
    const { target, time } = plan(lead);
    let p = h.holdPoint().clone(), v = null;
    for (let k = 0; k < 2; k++) { v = velForTime(p, target, time); p = h.holdPoint().clone().addScaledVector(v, late); }
    await d.throwVel(side, botNoise(v, skill, rnd), { late });
    await d.move(side, this.kit.toWorld([0.25 * (this.side || 1), 1.0, this.line]), 0.2);
  }

  async bot(d, skill, rnd) {
    const time = 0.85 + 0.1 * skill;
    while (this.state === 'play' && this.left > 0) {
      // with two hoops: children take the near one, practised players the gold one, the money ball goes for gold
      const next = this.items.find(i => i.state === 'rest');
      const R = this.rims.length === 1 ? this.rims[0] : (next?.money && skill > 0.4) || rnd() < skill ? this.rims.find(r => r.gold) : this.rims.find(r => !r.gold);
      await this._botThrowAt(d, lead => ({ target: this.kit.toWorld([R.x + this._slideX(this.clk + lead + time) * (this.L.slide ? 1 : 0), R.y + 0.01, R.z + 0.01]), time }), skill, rnd);
      await this.botWaitSettled(d);
    }
  }
}

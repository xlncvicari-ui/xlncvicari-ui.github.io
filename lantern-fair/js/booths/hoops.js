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
import { V3, Q } from '../core/util.js';
import { Booth } from './base.js';

const BOARD_W = 0.9, BOARD_H = 0.6;
const TUBE = 0.009, BALL_R = 0.068;
const PER_BASKET = 18, SWISH = 2, RIM = 5;

export default class HoopShot extends Booth {
  // rimR: inner radius across (m); oval: front-to-back size as a share of rimR; rimY: height; boardE: backboard bounce
  static tune = { rimR: 0.21, oval: 0.92, rimY: 2.0, boardE: 0.3, ballE: 0.6, boardZ: -2.8 };
  static info = {
    id: 'hoops', name: 'Hoop Shot', icon: 'hoop',
    how: 'Arc it high and soft. Swish the gold money ball!', ace: 'Swish the gold money ball',
    items: 5, shell: { w: 2.8, d: 4.4, h: 3.0 }, settleMax: 5, wrap: 1.0,
  };

  build() {
    const k = this.kit, p = this.pal, T = this.constructor.tune, BOARD_Z = T.boardZ;
    this.boardZ = BOARD_Z;
    const ax = T.rimR + TUBE, az = (T.rimR) * T.oval + TUBE;          // rim centre-line semi-axes
    this.rim = { ax, az, y: T.rimY, z: BOARD_Z + 0.015 + 0.06 + az };
    const R = this.rim;
    const boardY = R.y + 0.2;

    // the backboard: white board, trim frame, a painted shooter's square, a sturdy post and brace behind it
    k.box(BOARD_W, BOARD_H, 0.03, [0, boardY, BOARD_Z], p.white, {});
    const board = this.game.phys.fixed({ type: 'box', hx: BOARD_W / 2, hy: BOARD_H / 2, hz: 0.015, restitution: T.boardE, friction: 0.5 },
      this.kit.toWorld([0, boardY, BOARD_Z]), this.kit.quatWorld([0, 0, 0]), { mat: 'board', owner: this });
    void board;
    for (const [w, h, x, y] of [[BOARD_W + 0.04, 0.03, 0, BOARD_H / 2], [BOARD_W + 0.04, 0.03, 0, -BOARD_H / 2], [0.03, BOARD_H, BOARD_W / 2, 0], [0.03, BOARD_H, -BOARD_W / 2, 0]])
      k.box(w, h, 0.04, [x, boardY + y, BOARD_Z + 0.002], p.trim, {});
    for (const [w, h, x, y] of [[0.32, 0.02, 0, 0.1], [0.32, 0.02, 0, -0.1], [0.02, 0.22, 0.15, 0], [0.02, 0.22, -0.15, 0]])
      k.box(w, h, 0.034, [x, R.y + 0.12 + y, BOARD_Z + 0.004], p.accent, {});
    k.box(0.1, boardY + 0.1, 0.1, [0, (boardY + 0.1) / 2, BOARD_Z - 0.35], p.post, { collide: true, mat: 'metal' });
    this._beam(new V3(0, boardY - 0.15, BOARD_Z - 0.32), new V3(0, boardY - 0.05, BOARD_Z - 0.03), 0.025, p.metal);
    this._beam(new V3(0, boardY + 0.25, BOARD_Z - 0.32), new V3(0, boardY + 0.2, BOARD_Z - 0.03), 0.025, p.metal);
    k.box(0.5, 0.06, 0.5, [0, 0.13, BOARD_Z - 0.35], p.metal, {});

    // the rim: an oval ring of real colliders, a bracket to the board and a net
    const n = 24, pts = [];
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; pts.push(new V3(Math.cos(a) * ax, R.y, R.z + Math.sin(a) * az)); }
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[i + 1], mid = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b);
      const q = new Q().setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize());
      k.cyl(TUBE, TUBE, len + 0.004, mid, p.red, { rot: q, seg: 6 });
      this.game.phys.fixed({ type: 'capsule', hh: len / 2, r: TUBE, restitution: 0.55, friction: 0.5 }, this.kit.toWorld(mid), this.kit.quatWorld(q), { mat: 'metal', owner: this });
    }
    k.box(0.06, 0.015, 0.07, [0, R.y - 0.005, BOARD_Z + 0.05], p.red, {});
    // net: strings from the rim down to a narrower bottom ring
    const nb = 12, drop = 0.36, bot = 0.62;
    for (let i = 0; i < nb; i++) {
      const a = i / nb * Math.PI * 2, a2 = (i + 0.5) / nb * Math.PI * 2;
      const top = new V3(Math.cos(a) * ax, R.y - 0.01, R.z + Math.sin(a) * az);
      const mid = new V3(Math.cos(a2) * ax * 0.8, R.y - drop * 0.5, R.z + Math.sin(a2) * az * 0.8);
      const low = new V3(Math.cos(a) * ax * bot, R.y - drop, R.z + Math.sin(a) * az * bot);
      this._beam(top, mid, 0.003, p.white); this._beam(mid, low, 0.003, p.white);
      const top2 = new V3(Math.cos(a + Math.PI * 2 / nb) * ax, R.y - 0.01, R.z + Math.sin(a + Math.PI * 2 / nb) * az);
      this._beam(top2, mid, 0.003, p.white);
    }
    k.torus(1, 0.004, [0, R.y - drop, R.z], p.white, { rot: [Math.PI / 2, 0, 0], scale: [ax * bot, az * bot, 1], seg: 20 });

    // side nets and a back curtain so missed balls drop down, and a soft mat on the floor
    for (const s of [-1, 1]) {
      k.box(0.02, 2.2, 1.6, [s * 0.95, 1.2, BOARD_Z + 0.45], p.cloth2, { collide: true, mat: 'cloth' });
      k.box(0.04, 0.05, 1.6, [s * 0.95, 2.32, BOARD_Z + 0.45], p.trim, {});
      k.box(0.04, 2.3, 0.04, [s * 0.95, 1.15, BOARD_Z + 1.25], p.trim, {});
    }
    k.box(1.9, 2.6, 0.04, [0, 1.3, BOARD_Z - 0.6], p.cloth1, { collide: true, mat: 'cloth' });
    k.stripes(1.8, 0.3, 0.01, 9, [0, 2.4, BOARD_Z - 0.57], [p.cloth1, p.cloth2]);
    for (let i = 0; i <= 8; i++) k.sphere(0.02, [-0.8 + i * 0.2, 2.6, BOARD_Z - 0.56], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    k.box(1.9, 0.04, 1.8, [0, 0.12, BOARD_Z + 0.5], p.green, { collide: true, mat: 'felt', shade: 0.05 });
    // a painted free-throw arc on the floor of the booth (just decoration, the throw line is yours)
    k.torus(0.5, 0.012, [0, 0.145, BOARD_Z + 0.9], p.white, { rot: [Math.PI / 2, 0, 0], arc: Math.PI, seg: 18 });

    // the net slows a ball that drops through, the mat stops one that falls
    this.onStep(() => {
      if (this.state !== 'play' && this.state !== 'wrap') return;
      for (const it of this.items) if (it.state === 'flying') this._watch(it);
    });
  }

  _beam(a, b, r, color) {
    const d = b.clone().sub(a), len = d.length();
    const q = new Q().setFromUnitVectors(new V3(0, 1, 0), d.normalize());
    this.kit.cyl(r, r, len, a.clone().add(b).multiplyScalar(0.5), color, { rot: q, seg: 5, collide: false });
  }

  makeItem(i) {
    const money = i === this.info.items - 1;
    const it = this.ball(BALL_R, 0.2, money ? this.pal.gold : this.pal.accent, { mat: 'rubber' });
    it.money = money;
    for (const c of it.body.userData.cols) c.setRestitution(this.constructor.tune.ballE);
    return it;
  }

  setup() { this.made = 0; this.swishes = 0; }
  onThrow(it) {
    it.body.setLinearDamping(0.05); it.body.setAngularDamping(0.3);
    it._rimT = false; it._boardT = false; it._through = false; it._basket = false; it._netted = false; it._soft = false;
    it._ly = null;
  }

  // the ball centre relative to the rim centre
  _rimLocal(pos) { const l = this.kit.toLocal(pos); return new V3(l.x, l.y - this.rim.y, l.z - this.rim.z); }
  _inOval(l, k = 1) { return (l.x / (this.rim.ax - TUBE)) ** 2 + (l.z / (this.rim.az - TUBE)) ** 2 < k * k; }

  _watch(it) {
    const R = this.rim, l = this._rimLocal(it.position);
    // touching the rim: distance to the oval's centre line (near enough for an oval this round)
    const phi = Math.atan2(l.z / R.az, l.x / R.ax);
    const cx = Math.cos(phi) * R.ax, cz = Math.sin(phi) * R.az;
    const dRim = Math.hypot(Math.hypot(l.x, l.z) - Math.hypot(cx, cz), l.y);
    if (dRim < BALL_R + TUBE + 0.006) it._rimT = true;
    if (l.z < this.boardZ + 0.015 - R.z + BALL_R + 0.008 && Math.abs(l.y - 0.2) < BOARD_H / 2 + BALL_R && Math.abs(l.x) < BOARD_W / 2 + BALL_R) it._boardT = true;
    // through the hoop: the centre crosses the rim plane going down inside the oval, then drops into the net
    if (it._ly != null && it._ly > 0 && l.y <= 0) it._through = this._inOval(l, 1.0) && it.body.linvel().y < 0;
    if (it._through && l.y > 0.02) it._through = false;                     // rattled back up and out
    if (it._through && l.y < -0.22 && this._inOval(l, 1.25)) it._basket = true;
    it._ly = l.y;
    // net drag: a ball in the net slows like it does in real string
    const inNet = l.y < 0 && l.y > -0.4 && this._inOval(l, 1.05);
    if (inNet && !it._netted) { it._netted = true; it.body.setLinearDamping(6); this.game.audio?.play('whoosh', { pos: it.position, strength: 0.3 }); }
    if (!inNet && it._netted && l.y < -0.4) { it._netted = false; it.body.setLinearDamping(0.05); }
    if (!it._soft && it.position.y < this.root.position.y + 0.35) { it._soft = true; it.body.setLinearDamping(3); it.body.setAngularDamping(3); }
  }

  afterThrow(item, n) {
    const at = this.kit.toWorld([0, this.rim.y + 0.5, this.rim.z]);
    if (item?._basket) {
      this.made++;
      const swish = !item._rimT && !item._boardT;
      if (swish) this.swishes++;
      this.award(PER_BASKET + (swish ? SWISH : 0), swish ? (item.money ? 'MONEY BALL!' : 'swish!') : 'basket!', at);
      if (item.money && swish) { this.makeAce(at); this.game.fx?.burst?.('confetti', at); }
      else if (item.money) this.game.fx?.say?.('Money ball! Off the rim, so close to an ACE', at);
    } else {
      if (item?._rimT) this.award(RIM, 'off the rim', at);
      else this.game.fx?.say?.(['Higher arc!', 'Softer!', 'Nearly!'][n % 3], at);
    }
    this.detail = `${this.made} of ${this.info.items}` + (this.swishes ? `, ${this.swishes} swish${this.swishes > 1 ? 'es' : ''}` : '');
  }

  aimTargets() { return [this.kit.toWorld([0, this.rim.y + 0.02, this.rim.z])]; }

  async bot(d, skill, rnd) {
    const target = this.kit.toWorld([0, this.rim.y + 0.01, this.rim.z + 0.01]);
    while (this.state === 'play' && this.left > 0) {
      await this.botThrow(d, target, { time: 0.85 + 0.1 * skill, skill, rnd });
      await this.botWaitSettled(d);
    }
  }
}

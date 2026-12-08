// BUSHEL BASKET: a wooden bushel basket tipped toward you on an A-frame stand. Toss four balls in and make them stay.
// Real-life trick: the basket is tilted and its bottom is springy, so a ball thrown straight in bounces right back out.
// The way to beat it is a soft lob that lands on the BACK wall of the basket (the upper, far side), rolls down and dies.
// Here it's all shown openly: the basket leans toward you, the bottom is a bouncy board, the slatted wicker walls soak up
// a ball, and every ball that stays in makes the next one easier (it soaks up the bounce, like the real demo trick).
// Points: 24 a ball that stays in. ACE: all four balls in the basket.
import { RAPIER, V3, Q } from '../core/util.js';
import { Booth } from './base.js';

const RB = 0.16, RT = 0.23, DEP = 0.3, WALL = 0.02;    // bottom radius, top radius, depth, slat thickness (m)
const OPEN = [0, 1.0, -2.55];                           // centre of the basket's mouth (booth-local)
const STAVES = 20, BALL_R = 0.045;
const PER_BALL = 24;

export default class BushelBasket extends Booth {
  static info = {
    id: 'bucket', name: 'Bushel Basket', icon: 'basket',
    how: 'Lob softly onto the back wall. Balls that stay in score.', ace: 'All four balls stay in',
    items: 4, shell: { w: 2.8, d: 4.0 }, settleMax: 6,
  };

  // tilt: how far the basket leans toward you (degrees); bottomE / wallE: bounce of the springy bottom and the wicker walls
  // wicker: share of its speed a ball keeps when it lands on the inside of a wall
  static tune = { tilt: 35, bottomE: 0.82, wallE: 0.12, wallF: 0.9, ballE: null, wicker: 0.58 };

  build() {
    const k = this.kit, p = this.pal, T = this.constructor.tune;
    this.qT = new Q().setFromAxisAngle(new V3(1, 0, 0), T.tilt * Math.PI / 180);
    this.qTi = this.qT.clone().invert();
    this.axis = new V3(0, 1, 0).applyQuaternion(this.qT);
    this.B = new V3(...OPEN).addScaledVector(this.axis, -DEP);          // centre of the basket's bottom (booth-local)

    // basket-local -> booth-local
    const P = (x, y, z) => new V3(x, y, z).applyQuaternion(this.qT).add(this.B);
    const Qb = q => this.qT.clone().multiply(q);
    // a fixed collider with its own bounce; rule 'dead' always uses the lower bounce and the higher grip of the pair
    // (wicker swallows a ball), 'spring' always uses the higher bounce (the springy bottom board)
    const CR = RAPIER.CoefficientCombineRule;
    const fix = (shape, pos, q, mat, e, f, rule) => {
      shape.restitution = e; if (f != null) shape.friction = f;
      const c = this.game.phys.fixed(shape, this.kit.toWorld(pos), this.kit.quatWorld(q), { mat, owner: this });
      if (rule === 'dead') { c.setRestitutionCombineRule(CR.Min); c.setFrictionCombineRule(CR.Max); }
      if (rule === 'spring') c.setRestitutionCombineRule(CR.Max);
      return c;
    };

    // the springy bottom board
    k.cyl(RB + 0.012, RB + 0.012, 0.024, P(0, -0.012, 0), p.deck, { rot: this.qT, seg: 24 });
    fix({ type: 'cyl', r: RB + 0.012, hh: 0.012 }, P(0, -0.012, 0), this.qT, 'board', T.bottomE, 0.5, 'spring');
    k.cyl(0.05, 0.05, 0.01, P(0, 0.002, 0), p.cloth1, { rot: this.qT, seg: 12 });

    // slatted walls: each slat is a thin board along the slant, two tones like woven wood
    const slant = Math.atan2(RT - RB, DEP), L = Math.hypot(DEP, RT - RB) + 0.012, rm = (RB + RT) / 2;
    const sw = 2 * Math.PI * rm / STAVES * 1.12;
    for (let i = 0; i < STAVES; i++) {
      const a = (i + 0.5) / STAVES * Math.PI * 2;
      const r = rm + WALL / 2 * Math.cos(slant), y = DEP / 2 - WALL / 2 * Math.sin(slant);
      const q = new Q().setFromAxisAngle(new V3(0, 1, 0), -a).multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), -slant));
      const pos = P(Math.cos(a) * r, y, Math.sin(a) * r);
      k.box(WALL, L, sw, pos, i % 2 ? p.wood : p.cream, { rot: Qb(q), shade: 0.1 });
      fix({ type: 'box', hx: WALL / 2, hy: L / 2, hz: sw / 2 }, pos, Qb(q), 'cloth', T.wallE, T.wallF, 'dead');
    }
    // hoops round the outside and a thick rim (the rim is a real ring of colliders, so balls can rattle on it)
    for (const [h, col, tube] of [[0.04, p.trim, 0.008], [0.16, p.trim, 0.008], [DEP - 0.004, p.cloth1, 0.016]]) {
      const r = RB + (RT - RB) * h / DEP + WALL * 0.8;
      k.torus(r, tube, P(0, h, 0), col, { rot: Qb(new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2)), seg: 32 });
    }
    const rimR = RT + WALL * 0.6, nr = 18, seg = 2 * Math.PI * rimR / nr;
    for (let i = 0; i < nr; i++) {
      const a = (i + 0.5) / nr * Math.PI * 2;
      const q = new Q().setFromAxisAngle(new V3(0, 1, 0), -a).multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2));
      fix({ type: 'capsule', hh: seg / 2, r: 0.016 }, P(Math.cos(a) * rimR, DEP - 0.004, Math.sin(a) * rimR), Qb(q), 'wood', 0.3, 0.6);
    }

    // the A-frame stand: a centre post, two splayed legs, a back brace and a mounting block
    const under = P(0, -0.03, 0);
    k.box(0.1, 0.08, 0.1, under, p.post, { rot: this.qT });
    for (const s of [-1, 1]) {
      const foot = new V3(s * 0.36, 0.1, under.z + 0.12), top = new V3(s * 0.04, under.y - 0.02, under.z);
      this._beam(foot, top, 0.045, p.post);
    }
    this._beam(new V3(0, 0.1, under.z - 0.45), new V3(0, under.y - 0.02, under.z - 0.02), 0.045, p.post);
    this._beam(new V3(-0.25, 0.4, under.z + 0.08), new V3(0.25, 0.4, under.z + 0.08), 0.03, p.trim);
    k.box(0.08, under.y - 0.1, 0.08, [0, (under.y + 0.1) / 2, under.z], p.post, { collide: true, mat: 'wood' });

    // a soft backdrop and a striped skirt so missed balls drop and stay
    k.box(1.8, 1.6, 0.05, [0, 1.0, -3.4], p.cloth2, { collide: true, mat: 'cloth' });
    k.stripes(1.7, 0.25, 0.012, 9, [0, 1.65, -3.37], [p.cloth1, p.cloth2]);
    k.box(1.9, 0.06, 0.08, [0, 1.82, -3.4], p.trim, {});
    for (let i = 0; i <= 8; i++) k.sphere(0.02, [-0.8 + i * 0.2, 1.87, -3.37], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    // a painted target arrow on the backdrop pointing at the back wall: "aim here"
    k.box(0.36, 0.05, 0.015, [0, 1.42, -3.36], p.gold, {});
    k.cone(0.06, 0.1, [0, 1.34, -3.36], p.gold, { rot: [Math.PI, 0, 0] });
    // straw on the floor around the stand (balls that bounce out stop here)
    k.box(1.7, 0.03, 1.5, [0, 0.115, -2.6], p.yellow, { collide: true, mat: 'felt', shade: 0.05 });

    this.onStep(() => {
      if (this.state !== 'play' && this.state !== 'wrap') return;
      const wick = this.constructor.tune.wicker;
      for (const it of this.items) {
        if (it.state !== 'flying') continue;
        const l = this.basketLocal(it.position);
        // the slatted wicker gives: a ball that lands on the inside of the wall loses most of its speed (along the wall
        // too, which a rigid wall can't do), so a lob onto the back wall dribbles down instead of rebounding
        const rho = Math.hypot(l.x, l.z), rw = RB + (RT - RB) * Math.max(0, l.y) / DEP;
        const touch = l.y > 0.0 && l.y < DEP - 0.02 && rho > rw - BALL_R - 0.006 && rho < rw + 0.02;
        if (touch && !it._wick) {
          const v = it.body.linvel(), w = it.body.angvel();
          it.body.setLinvel({ x: v.x * wick, y: v.y * wick, z: v.z * wick }, true);
          it.body.setAngvel({ x: w.x * 0.3, y: w.y * 0.3, z: w.z * 0.3 }, true);
        }
        it._wick = touch || (it._wick && rho > rw - BALL_R - 0.016);
        // wicker and straw soak up a ball's spin once it is deep in the basket or down on the floor
        if (!it._soft && (this.inside(l, -0.06) || it.position.y < this.root.position.y + 0.25)) {
          it.body.setAngularDamping(3); it.body.setLinearDamping(it.position.y < this.root.position.y + 0.25 ? 3 : 0.6); it._soft = true;
        }
      }
    });
  }

  // a round beam between two booth-local points
  _beam(a, b, r, color) {
    const d = b.clone().sub(a), len = d.length();
    const q = new Q().setFromUnitVectors(new V3(0, 1, 0), d.normalize());
    this.kit.cyl(r, r, len, a.clone().add(b).multiplyScalar(0.5), color, { rot: q, seg: 8, collide: false });
  }

  makeItem() {
    const it = this.ball(BALL_R, 0.17, this.pal.ball, { mat: 'ball' });
    const e = this.constructor.tune.ballE;
    if (e != null) for (const c of it.body.userData.cols) c.setRestitution(e);
    return it;
  }

  setup() { this.inCount = 0; }
  onThrow(it) { it.body.setLinearDamping(0.05); it.body.setAngularDamping(0.3); it._soft = false; it._wick = false; }

  basketLocal(worldPos) { return this.kit.toLocal(worldPos).sub(this.B).applyQuaternion(this.qTi); }
  // inside the basket's cone (margin > 0 is more forgiving, < 0 only counts deep inside)
  inside(l, margin = 0.01) {
    if (l.y < -0.02 || l.y > DEP + margin) return false;
    return Math.hypot(l.x, l.z) < RB + (RT - RB) * Math.max(0, l.y) / DEP + margin;
  }
  ballsIn() { return this.items.filter(it => (it.state === 'flying' || it.state === 'done') && it.throwN && this.inside(this.basketLocal(it.position))); }

  afterThrow(item, n) {
    const inNow = this.ballsIn().length;
    const at = this.kit.toWorld([OPEN[0], OPEN[1] + 0.45, OPEN[2]]);
    if (inNow > this.inCount) this.award(PER_BALL * (inNow - this.inCount), 'it stayed!', at);
    else this.game.fx?.say?.(['Boing! Softer!', 'Lob it on the back wall!', 'Nearly!'][n % 3], at);
    this.inCount = Math.max(this.inCount, inNow);
    if (n === this.info.items && inNow === this.info.items) { this.makeAce(at); this.game.fx?.burst?.('confetti', at); }
    this.detail = `${this.inCount} of ${this.info.items} in`;
  }

  // the back wall of the basket, a little above halfway up
  backWall(up = 0.65, deep = 0.85) {
    const r = (RB + (RT - RB) * up - BALL_R) * deep;       // deep 1: the ball touches the wall
    return this.kit.toWorld(new V3(0, DEP * up, -r * deep).applyQuaternion(this.qT).add(this.B));
  }
  aimTargets() { return [this.backWall()]; }

  async bot(d, skill, rnd) {
    while (this.state === 'play' && this.left > 0) {
      // most people follow the painted arrow and toss onto the back wall; first-timers often aim at the middle instead
      const back = rnd() < 0.5 + 0.5 * skill;
      const plan = back ? { target: this.backWall(0.5, 1), time: 0.55 } : { target: this.backWall(0.2, 0.2), time: 0.6 };
      await this.botThrow(d, plan.target, { time: plan.time, skill, rnd });
      await this.botWaitSettled(d);
    }
  }
}

// BUSHEL BASKET: a wooden bushel basket tipped toward you on an A-frame stand. Toss four balls in and make them stay.
// Real-life trick: the basket is tilted and its bottom is springy, so a ball thrown straight in bounces right back out.
// The way to beat it is a soft lob that lands on the BACK wall of the basket (the upper, far side), rolls down and dies.
// Here it's all shown openly: the basket leans toward you, the bottom is a bouncy board, the slatted wicker walls soak up
// a ball, and every ball that stays in makes the next one easier (it soaks up the bounce, like the real demo trick).
// Points: 24 a ball that stays in (near / far baskets 20 / 28 in Two Baskets). ACE: all four balls stay in.
// Layouts: 0 Bushel (one basket), 1 Two Baskets (a near one leaning less and a far one leaning more: pick your basket),
// 2 Over the Hedge (the basket sits lower and farther back behind a low hedge: loft it over, then onto the back wall).
import { RAPIER, V3, Q } from '../core/util.js';
import { Booth } from './base.js';
import { boardwalkGate, counterTrim, seaside } from './boardwalk-look.js';

const RB = 0.16, RT = 0.27, DEP = 0.3, WALL = 0.02;    // bottom radius, top radius, depth, slat thickness (m)
const STAVES = 20, BALL_R = 0.045;

// baskets: open (centre of the mouth, booth-local), tilt (degrees toward you), pts a ball; hedge: a low blocker
const LAYOUTS = [
  { baskets: [{ open: [0, 1.0, -2.55], tilt: 35, pts: 24 }] },
  { baskets: [{ open: [-0.42, 0.95, -2.3], tilt: 30, pts: 20 }, { open: [0.42, 1.05, -2.95], tilt: 40, pts: 28 }] },
  { baskets: [{ open: [0, 0.88, -2.7], tilt: 30, pts: 24 }], hedge: { z: -1.7, h: 1.05, w: 1.5 }, time: 0.6, up: 0.6 },
];

export default class BushelBasket extends Booth {
  static info = {
    id: 'bucket', name: 'Bushel Basket', icon: 'basket',
    how: 'Lob softly onto the back wall. Balls that stay in score.', ace: 'All four balls stay in',
    items: 4, shell: { w: 2.8, d: 4.0 }, settleMax: 6,
    variants: 3, variantNames: ['Bushel', 'Two Baskets', 'Over the Hedge'],
  };

  // bottomE / wallE: bounce of the springy bottom and the wicker walls; wicker: share of its speed a ball keeps when it
  // lands on the inside of a wall
  static tune = { bottomE: 0.82, wallE: 0.12, wallF: 0.9, ballE: null, wicker: 0.58 };

  build() {
    const k = this.kit, p = this.pal, T = this.constructor.tune, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.baskets = L.baskets.map(b => this._basket(b, T));

    // a catch net behind (see-through: the fair is open to the sky) with a bulb string
    const bz = Math.min(...L.baskets.map(b => b.open[2])) - 0.85;
    this._net(1.8, 1.6, [0, 1.0, bz]);
    k.stripes(1.7, 0.2, 0.012, 9, [0, 1.72, bz + 0.03], [p.cloth1, p.cloth2]);
    for (let i = 0; i <= 8; i++) k.sphere(0.02, [-0.8 + i * 0.2, 1.92, bz + 0.03], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    // a painted arrow over each basket pointing at its back wall: "aim here"
    for (const b of L.baskets) {
      k.box(0.3, 0.04, 0.015, [b.open[0], 1.5, bz + 0.04], p.gold, {});
      k.cone(0.05, 0.09, [b.open[0], 1.43, bz + 0.04], p.gold, { rot: [Math.PI, 0, 0] });
    }
    // straw on the floor around the stands (balls that bounce out stop here)
    k.box(1.7, 0.03, 1.8, [0, 0.115, -2.55], p.yellow, { collide: true, mat: 'felt', shade: 0.05 });
    // the hedge: a low clipped box hedge in a wooden planter, round bushes on top
    if (L.hedge) {
      const H = L.hedge;
      k.box(H.w, 0.25, 0.3, [0, 0.225, H.z], p.wood, { collide: true, mat: 'wood' });
      k.box(H.w - 0.04, H.h - 0.35, 0.26, [0, 0.35 + (H.h - 0.35) / 2, H.z], p.green, { collide: true, mat: 'cloth' });
      for (let i = 0; i < 7; i++) k.sphere(0.1, [-H.w / 2 + 0.12 + i * (H.w - 0.24) / 6, H.h - 0.02, H.z], p.green, { seg: 10, scale: [1.2, 0.8, 1.2] });
      for (let i = 0; i < 6; i++) k.sphere(0.025, [-H.w / 2 + 0.25 + i * (H.w - 0.5) / 5, H.h + 0.04, H.z + 0.1], [p.pink, p.yellow, p.white][i % 3], { seg: 6 });
    }

    this.dress(bz);
    this.onStep(() => {
      if (this.state !== 'play' && this.state !== 'wrap') return;
      const wick = this.constructor.tune.wicker;
      for (const it of this.items) {
        if (it.state !== 'flying') continue;
        let deep = false;
        for (const bk of this.baskets) {
          const l = this.basketLocal(bk, it.position);
          // the slatted wicker gives: a ball that lands on the inside of the wall loses most of its speed (along the wall
          // too, which a rigid wall can't do), so a lob onto the back wall dribbles down instead of rebounding
          const rho = Math.hypot(l.x, l.z), rw = RB + (RT - RB) * Math.max(0, l.y) / DEP;
          const touch = l.y > 0.0 && l.y < DEP - 0.02 && rho > rw - BALL_R - 0.006 && rho < rw + 0.02;
          const was = it._wick === bk;
          if (touch && !was) {
            const v = it.body.linvel(), w = it.body.angvel();
            it.body.setLinvel({ x: v.x * wick, y: v.y * wick, z: v.z * wick }, true);
            it.body.setAngvel({ x: w.x * 0.3, y: w.y * 0.3, z: w.z * 0.3 }, true);
          }
          if (touch || (was && rho > rw - BALL_R - 0.016)) it._wick = bk; else if (was) it._wick = null;
          if (this.inside(l, -0.06)) deep = true;
        }
        // wicker and straw soak up a ball's spin once it is deep in a basket or down on the floor
        if (!it._soft && (deep || it.position.y < this.root.position.y + 0.25)) {
          it.body.setAngularDamping(3); it.body.setLinearDamping(it.position.y < this.root.position.y + 0.25 ? 3 : 0.6); it._soft = true;
        }
      }
    });
  }

  // one basket on its A-frame: colliders and painted parts. Returns its frame (bottom centre B, tilt qT).
  _basket(cfg, T) {
    const k = this.kit, p = this.pal;
    const qT = new Q().setFromAxisAngle(new V3(1, 0, 0), cfg.tilt * Math.PI / 180);
    const axis = new V3(0, 1, 0).applyQuaternion(qT);
    const B = new V3(...cfg.open).addScaledVector(axis, -DEP);          // centre of the basket's bottom (booth-local)
    const bk = { ...cfg, qT, qTi: qT.clone().invert(), B };
    const P = (x, y, z) => new V3(x, y, z).applyQuaternion(qT).add(B);
    const Qb = q => qT.clone().multiply(q);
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
    k.cyl(RB + 0.012, RB + 0.012, 0.024, P(0, -0.012, 0), p.deck, { rot: qT, seg: 24 });
    fix({ type: 'cyl', r: RB + 0.012, hh: 0.012 }, P(0, -0.012, 0), qT, 'board', T.bottomE, 0.5, 'spring');
    k.cyl(0.05, 0.05, 0.01, P(0, 0.002, 0), p.cloth1, { rot: qT, seg: 12 });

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
    for (const [h, col, tube] of [[0.04, p.trim, 0.008], [0.16, p.trim, 0.008], [DEP - 0.004, cfg.pts > 24 ? p.gold : p.cloth1, 0.016]]) {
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
    const under = P(0, -0.03, 0), x = under.x;
    k.box(0.1, 0.08, 0.1, under, p.post, { rot: qT });
    for (const s of [-1, 1]) this._beam(new V3(x + s * 0.36, 0.1, under.z + 0.12), new V3(x + s * 0.04, under.y - 0.02, under.z), 0.045, p.post);
    this._beam(new V3(x, 0.1, under.z - 0.45), new V3(x, under.y - 0.02, under.z - 0.02), 0.045, p.post);
    this._beam(new V3(x - 0.25, 0.4, under.z + 0.08), new V3(x + 0.25, 0.4, under.z + 0.08), 0.03, p.trim);
    k.box(0.08, under.y - 0.1, 0.08, [x, (under.y + 0.1) / 2, under.z], p.post, { collide: true, mat: 'wood' });
    return bk;
  }

  // Round six (2026-12-11): the look. A carved gate and a sandcastle beach diorama behind the back wall
  // (boardwalk-look.js); every bushel basket gets woven bands, rope handles and a painted points medallion on its stand;
  // a header with bulbs over the catch net; a few sacks and a pitchfork on the straw at the sides. Visual only.
  dress(bz) {
    const k = this.kit, p = this.pal;
    boardwalkGate(this, { gull: -1 });
    counterTrim(this);
    seaside(this, { kind: 'castle', sun: -1, boats: 1 });
    for (const bk of this.baskets) {
      const P = (x, y, z) => new V3(x, y, z).applyQuaternion(bk.qT).add(bk.B);
      const flat = bk.qT.clone().multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2));
      for (const h of [0.08, 0.12, 0.2, 0.24]) k.torus(RB + (RT - RB) * h / DEP + WALL * 0.75, 0.004, P(0, h, 0), p.cream, { rot: flat, seg: 28, tseg: 3 });
      for (const s of [-1, 1]) k.torus(0.04, 0.008, P(s * (RT + 0.02), DEP - 0.06, 0), p.wood, { rot: bk.qT.clone().multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), Math.PI / 2)), seg: 10, tseg: 4, arc: Math.PI });
      const m = P(0, -0.03, 0); m.z += 0.12; m.y = 0.42;
      k.cyl(0.075, 0.075, 0.02, [m.x, m.y, m.z], bk.pts > 24 ? p.gold : p.cream, { rot: [Math.PI / 2, 0, 0], seg: 18 });
      k.torus(0.075, 0.008, [m.x, m.y, m.z + 0.01], p.trim, { seg: 18, tseg: 4 });
      for (let i = 0; i < Math.round(bk.pts / 8); i++) k.sphere(0.012, [m.x + (i - (Math.round(bk.pts / 8) - 1) / 2) * 0.03, m.y, m.z + 0.014], p.red, { seg: 6 });
    }
    const hy = 1.0 + 0.8 + 0.25;
    k.box(1.6, 0.2, 0.04, [0, hy, bz], p.trim, { ground: false });
    for (const t of [-1, 1]) k.box(1.66, 0.028, 0.05, [0, hy + t * 0.11, bz], p.gold, { ground: false });
    for (let i = 0; i < 9; i++) k.sphere(0.02, [-0.72 + i * 0.18, hy, bz + 0.03], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    for (const [x, z] of [[-1.15, -3.0], [1.18, -2.2]]) { k.sphere(0.14, [x, 0.22, z], p.cream, { seg: 10, scale: [0.9, 1.15, 0.8] }); k.cyl(0.04, 0.06, 0.06, [x, 0.38, z], p.wood, { seg: 8 }); }
    k.box(0.03, 0.9, 0.03, [1.2, 0.55, -3.1], p.wood, { rot: [0.25, 0, 0.12] });
  }
  award(points, label, pos) { super.award(points, label, pos); if (pos) this.game.fx?.burst?.('confetti', pos, null, 0.45); }

  // a round beam between two booth-local points
  _beam(a, b, r, color) {
    const d = b.clone().sub(a), len = d.length();
    const q = new Q().setFromUnitVectors(new V3(0, 1, 0), d.normalize());
    this.kit.cyl(r, r, len, a.clone().add(b).multiplyScalar(0.5), color, { rot: q, seg: 8, collide: false });
  }
  // a see-through catch net in a frame (one soft collider), facing the player
  _net(w, h, [x, y, z]) {
    const k = this.kit, p = this.pal;
    for (const s of [-1, 1]) k.box(0.06, h + 0.1, 0.06, [x + s * w / 2, y + 0.05, z], p.trim, {});
    k.box(w + 0.1, 0.06, 0.06, [x, y + h / 2 + 0.1, z], p.trim, {});
    for (let i = 1; i < 12; i++) k.box(0.006, h, 0.006, [x - w / 2 + w * i / 12, y, z], p.cloth2, {});
    for (let j = 0; j < 10; j++) k.box(w, 0.006, 0.006, [x, y - h / 2 + h * (j + 0.5) / 10, z], p.cloth2, {});
    k.colBox(w, h, 0.05, [x, y, z], null, 'cloth');
  }

  makeItem() {
    const it = this.ball(BALL_R, 0.17, this.pal.ball, { mat: 'ball' });
    const e = this.constructor.tune.ballE;
    if (e != null) for (const c of it.body.userData.cols) c.setRestitution(e);
    return it;
  }

  setup() { this.inCount = 0; this.inPts = 0; }
  onThrow(it) { it.body.setLinearDamping(0.05); it.body.setAngularDamping(0.3); it._soft = false; it._wick = null; }

  basketLocal(bk, worldPos) { return this.kit.toLocal(worldPos).sub(bk.B).applyQuaternion(bk.qTi); }
  // inside the basket's cone (margin > 0 is more forgiving, < 0 only counts deep inside)
  inside(l, margin = 0.01) {
    if (l.y < -0.02 || l.y > DEP + margin) return false;
    return Math.hypot(l.x, l.z) < RB + (RT - RB) * Math.max(0, l.y) / DEP + margin;
  }
  basketOf(it) { return this.baskets.find(bk => this.inside(this.basketLocal(bk, it.position))) || null; }
  ballsIn() { return this.items.filter(it => (it.state === 'flying' || it.state === 'done') && it.counted && this.basketOf(it)); }

  afterThrow(item, n) {
    const inside = this.ballsIn(), inNow = inside.length;
    const pts = inside.reduce((s, it) => s + this.basketOf(it).pts, 0);
    const bk = (item && this.basketOf(item)) || this.baskets[this.baskets.length - 1];
    const at = this.kit.toWorld([bk.open[0], bk.open[1] + 0.45, bk.open[2]]);
    if (pts > this.inPts) this.award(pts - this.inPts, 'it stayed!', at);
    else this.game.fx?.say?.(['Boing! Softer!', 'Lob it on the back wall!', 'Nearly!'][n % 3], at);
    this.inPts = Math.max(this.inPts, pts);
    this.inCount = Math.max(this.inCount, inNow);
    if (n === this.info.items && inNow === this.info.items) { this.makeAce(at); this.game.fx?.burst?.('confetti', at); }
    this.detail = `${this.inCount} of ${this.info.items} in`;
  }

  // the back wall of a basket, a little above halfway up
  backWall(bk, up = 0.65, deep = 0.85) {
    const r = (RB + (RT - RB) * up - BALL_R) * deep;       // deep 1: the ball touches the wall
    return this.kit.toWorld(new V3(0, DEP * up, -r * deep).applyQuaternion(bk.qT).add(bk.B));
  }
  aimTargets() { return this.baskets.map(bk => this.backWall(bk)); }

  async bot(d, skill, rnd) {
    const t0 = this.L.time || 0.55;
    while (this.state === 'play' && this.left > 0) {
      // with two baskets the better players go for the far one; most people follow the painted arrow and toss onto
      // the back wall, first-timers often aim at the middle instead
      const bk = this.baskets.length === 1 ? this.baskets[0] : this.baskets[rnd() < skill ? 1 : 0];
      const back = rnd() < 0.5 + 0.5 * skill;
      const plan = back ? { target: this.backWall(bk, this.L.up || 0.5, 1), time: t0 } : { target: this.backWall(bk, 0.2, 0.2), time: t0 + 0.05 };
      await this.botThrow(d, plan.target, { time: plan.time, skill, rnd });
      await this.botWaitSettled(d);
    }
  }
}

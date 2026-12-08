// FISHBOWL TOSS: a tiered table packed with little glass bowls of colored water. Toss ping-pong balls; a ball that ends
// up floating in a bowl scores. Rows farther back sit higher and are worth more; the back row's middle bowl is gold.
// Real-life trick: a ping-pong ball is light and bouncy, so a hard throw skips off the glass rims from bowl to bowl and
// out, and the prize bowl's mouth is the narrowest on the table. A soft, high toss that drops straight into a mouth stays
// (the water kills the bounce). Here the bowls are real glass colliders with a rounded lip, the balls float a little on
// the air like real ones, and the trick is in plain sight: the gold bowl's mouth is about 1.6 balls wide (the others
// nearly 3). Its gold lip is soft, so a near miss drops into a neighbour instead of skipping off the table.
// Low boards round the back and sides send long and wide skips back over the bowls.
// Points a ball: 7, 11, 16, 23, 33 from the front row back (gold dots under each row count them). ACE: the gold bowl.
import { THREE, V3, Q, RAPIER } from '../core/util.js';
import { Kit } from '../core/kit.js';
import { Booth } from './base.js';

const ROWS = 5, COLS = 5;
const BALL_R = 0.02;
const ROW_PTS = [7, 11, 16, 23, 33];

export default class FishbowlToss extends Booth {
  // br: bowl radius at its widest, mr / mrGold: mouth radius (the gold bowl's mouth is narrower), gx: spacing in a row,
  // gz: row spacing (rows are offset half a bowl, packed like real fishbowl tables), drag: the ball's air drag (1/s)
  static tune = { br: 0.065, mr: 0.058, mrGold: 0.032, h: 0.12, gx: 0.135, gz: 0.117, step: 0.04, z0: -1.5, y0: 0.82, drag: 0.25, ballE: 0.6, botT: 0.75, goldLipE: 0.25 };
  static info = {
    id: 'fishbowl', name: 'Fishbowl Toss', icon: 'fishbowl',
    how: 'Toss soft and high. Back rows score more. Gold bowl = ACE!', ace: 'A ball in the gold bowl',
    items: 5, shell: { w: 2.8, d: 4.0 }, settleMax: 5,
  };

  build() {
    const k = this.kit, p = this.pal, T = this.constructor.tune;
    this.T = T;
    const W = (COLS + 0.5) * T.gx + 0.08;
    this.bowls = [];
    const CR = RAPIER.CoefficientCombineRule;
    const fix = (shape, pos, q, mat, e, f, rule) => {
      if (e != null) shape.restitution = e; if (f != null) shape.friction = f;
      const c = this.game.phys.fixed(shape, this.kit.toWorld(pos), this.kit.quatWorld(q || [0, 0, 0]), { mat, owner: this });
      if (rule === 'min') { c.setRestitutionCombineRule(CR.Min); c.setFrictionCombineRule(CR.Max); }
      return c;
    };
    // glass gets its own see-through merged mesh (one draw call for every bowl)
    this.glassGroup = new THREE.Group(); this.root.add(this.glassGroup);
    const gk = new Kit(this.game, this.glassGroup, this);
    const waterY = T.h * 0.5, inner = T.br - 0.006;
    const prof = mr => [[T.br * 0.55, 0], [T.br * 0.85, 0.01], [T.br, T.h * 0.42], [Math.max(T.br * 0.95, mr + 0.006), T.h * 0.72], [mr + 0.004, T.h * 0.95], [mr + 0.008, T.h]];
    const waters = [p.blue, p.teal, p.purple, p.pink, p.green];

    for (let r = 0; r < ROWS; r++) {
      const z = T.z0 - r * T.gz, y = T.y0 + r * T.step;
      // the tier: felt top, a painted riser with dots that tell the row's points
      k.box(W, y, T.gz + 0.002, [0, y / 2, z], r % 2 ? p.cloth1 : p.cloth2, { collide: true, mat: 'felt' });
      for (let d = 0; d <= r; d++) k.sphere(0.012, [(d - r / 2) * 0.04, y - 0.03, z + T.gz / 2 + 0.002], p.gold, { seg: 6 });
      for (let c = 0; c < COLS; c++) {
        const x = (c - (COLS - 1) / 2 + (r % 2 ? 0.25 : -0.25)) * T.gx;
        const gold = r === ROWS - 1 && c === (COLS - 1) / 2, mr = gold ? T.mrGold : T.mr;
        // glass: a lathe, a lip, and the colored water and a little toy fish inside
        gk.lathe(prof(mr), [x, y, z], p.glass, { seg: 16 });
        gk.torus(mr + 0.008, 0.005, [x, y + T.h, z], p.glass, { rot: [Math.PI / 2, 0, 0], seg: 16 });
        k.cyl(inner * 0.97, T.br * 0.55, waterY, [x, y + waterY / 2 + 0.002, z], gold ? p.gold : waters[(r * 2 + c) % waters.length], { seg: 14 });
        if (gold) k.torus(mr + 0.012, 0.007, [x, y + T.h + 0.002, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 16 });
        if ((r + c) % 3 === 0) {
          k.sphere(0.014, [x + 0.01, y + waterY + 0.004, z], p.accent, { seg: 8, scale: [1.5, 0.8, 0.8] });
          k.cone(0.01, 0.014, [x - 0.016, y + waterY + 0.004, z], p.accent, { rot: [0, 0, Math.PI / 2], seg: 6 });
        }
        // colliders: the glass below the water, the water surface (kills the bounce), slanted glass walls up to a round lip
        fix({ type: 'cyl', r: T.br, hh: (waterY - 0.004) / 2 }, [x, y + (waterY - 0.004) / 2, z], null, 'glass');
        fix({ type: 'cyl', r: inner, hh: 0.002 }, [x, y + waterY - 0.002, z], null, 'water', 0, 1, 'min');
        const nst = 12, y1 = waterY, y2 = T.h, r1 = T.br, r2 = mr + 0.004;
        const slant = Math.atan2(r2 - r1, y2 - y1), L = Math.hypot(y2 - y1, r2 - r1);
        for (let i = 0; i < nst; i++) {
          const a = (i + 0.5) / nst * Math.PI * 2, rm = (r1 + r2) / 2 + 0.002;
          const q = new Q().setFromAxisAngle(new V3(0, 1, 0), -a).multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), -slant));
          fix({ type: 'box', hx: 0.002, hy: L / 2, hz: Math.PI * 2 * T.br / nst * 0.55 }, [x + Math.cos(a) * rm, y + (y1 + y2) / 2, z + Math.sin(a) * rm], q, 'glass', 0.4, 0.3);
        }
        const nl = 12, lr = mr + 0.008, seg = 2 * Math.PI * lr / nl;
        for (let i = 0; i < nl; i++) {
          const a = (i + 0.5) / nl * Math.PI * 2;
          const q = new Q().setFromAxisAngle(new V3(0, 1, 0), -a).multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2));
          fix({ type: 'capsule', hh: seg / 2, r: 0.005 }, [x + Math.cos(a) * lr, y + T.h, z + Math.sin(a) * lr], q, 'glass', gold ? T.goldLipE : 0.5, 0.3, gold ? 'min' : null);
        }
        this.bowls.push({ x, y, z, r, c, gold, mr, pts: ROW_PTS[r] });
      }
    }
    gk.commit(this.game.material(p.glass, 'glass'));

    // front skirt, a low front rail, a backdrop with a painted wave and bulbs, a little star over the gold bowl
    const zf = T.z0 + T.gz / 2;
    k.box(W + 0.06, 0.05, 0.02, [0, T.y0 + 0.025, zf + 0.01], p.trim, { collide: true, mat: 'wood' });
    k.stripes(W, 0.5, 0.012, 7, [0, T.y0 - 0.3, zf + 0.004], [p.cloth1, p.cloth2]);
    const bz = T.z0 - ROWS * T.gz - 0.35;
    k.box(1.8, 1.5, 0.05, [0, 1.1, bz], p.cloth2, { collide: true, mat: 'cloth' });
    for (let i = 0; i < 9; i++) k.sphere(0.09, [-0.8 + i * 0.2, 1.5 + (i % 2) * 0.05, bz + 0.03], p.blue, { seg: 10, scale: [1, 0.5, 0.3] });
    k.box(1.9, 0.06, 0.08, [0, 1.87, bz], p.trim, {});
    for (let i = 0; i <= 8; i++) k.sphere(0.02, [-0.8 + i * 0.2, 1.92, bz + 0.03], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    const g = this.bowls.find(b => b.gold);
    k.sphere(0.03, [g.x, g.y + T.h + 0.28, g.z], p.gold, { glow: true, seg: 8 });
    k.cyl(0.004, 0.004, 0.2, [g.x, g.y + T.h + 0.17, g.z], p.gold, { seg: 4 });
    // low painted boards round the back and sides of the table: a ball that skips long or wide comes back over the bowls
    const zb = T.z0 - (ROWS - 1) * T.gz - T.gz / 2, yt = T.y0 + (ROWS - 1) * T.step, depth = ROWS * T.gz, zc = T.z0 + T.gz / 2 - depth / 2;
    const wallH = 0.3;
    k.box(W + 0.06, yt + wallH, 0.03, [0, (yt + wallH) / 2, zb - 0.015], p.wood, { collide: true, mat: 'wood' });
    k.box(W + 0.08, 0.03, 0.05, [0, yt + wallH, zb - 0.015], p.trim, {});
    for (const s of [-1, 1]) {
      const h0 = T.y0 + wallH * 0.6;
      k.box(0.03, h0, depth, [s * (W / 2 + 0.015), h0 / 2, zc], p.wood, { collide: true, mat: 'wood' });
      k.box(0.05, 0.03, depth, [s * (W / 2 + 0.015), h0, zc], p.trim, {});
    }
    k.box(2.0, 0.03, 2.4, [0, 0.115, -2.4], p.cream, { collide: true, mat: 'felt', shade: 0.05 });

    this.onStep(() => {
      if (this.state !== 'play' && this.state !== 'wrap') return;
      for (const it of this.items) {
        if (it.state !== 'flying' || it._still) continue;
        // floating in a bowl or lying on the floor: it soon stops
        if (this.bowlOf(it) || it.position.y < this.root.position.y + 0.3) { it._still = true; it.body.setLinearDamping(4); it.body.setAngularDamping(4); }
      }
    });
  }

  makeItem() {
    const T = this.constructor.tune;
    const it = this.ball(BALL_R, 0.0027, this.pal.white, { mat: 'pingpong', linDamp: T.drag, angDamp: 0.6, look: 'matte' });
    for (const c of it.body.userData.cols) c.setRestitution(T.ballE);
    return it;
  }

  setup() { this.caught = []; }
  onThrow(it) { it.body.setLinearDamping(this.T.drag); it.body.setAngularDamping(0.6); it._still = false; }

  // the bowl a ball is floating in, if any
  bowlOf(it) {
    const l = this.kit.toLocal(it.position), T = this.T;
    for (const b of this.bowls) {
      const dy = l.y - b.y;
      if (dy > T.h * 0.3 && dy < T.h - 0.005 && Math.hypot(l.x - b.x, l.z - b.z) < T.br - 0.008) return b;
    }
    return null;
  }

  afterThrow(item, n) {
    const b = item && this.bowlOf(item);
    if (b) {
      this.caught.push(b);
      const at = this.kit.toWorld([b.x, b.y + 0.35, b.z]);
      this.award(b.pts, b.gold ? 'GOLD BOWL!' : 'splash!', at);
      this.game.fx?.burst?.('splash', this.kit.toWorld([b.x, b.y + this.T.h, b.z]), b.gold ? this.pal.gold : this.pal.blue);
      this.game.audio?.play('splash', { pos: at, strength: 0.4 });
      if (b.gold) { this.makeAce(at); this.clear(); }
    } else {
      this.game.fx?.say?.(['Plink! Softer!', 'Off the rim!', 'So close!'][n % 3], this.kit.toWorld([0, 1.3, this.T.z0 - 0.3]));
    }
    this.detail = `${this.caught.length} in a bowl` + (this.caught.length ? ` (best row ${Math.max(...this.caught.map(c => c.r)) + 1})` : '');
  }

  aimTargets() { return this.bowls.map(b => this.kit.toWorld([b.x, b.y + this.T.h + 0.01, b.z])); }

  // A person learns that a ping-pong ball floats on the air: aim as if the throw had no drag, but a little farther.
  // This finds the release velocity that does land on `at` with this ball's real drag, and returns the drag-free
  // target that velocity would aim at, so the shared throw helper can do the rest.
  _dragAim(at, T) {
    const c = this.T.drag, g = 9.81;
    const p0 = this.kit.toWorld([0.18 * (this.side || 1), 1.34, this.line - 0.195]);
    const f = c * T / (1 - Math.exp(-c * T));
    const vx = (at.x - p0.x) / T * f, vz = (at.z - p0.z) / T * f;
    const vy = (at.y - p0.y + g * T / c) * c / (1 - Math.exp(-c * T)) - g / c;
    return new V3(p0.x + vx * T, p0.y + vy * T - g * T * T / 2, p0.z + vz * T);
  }

  async bot(d, skill, rnd) {
    const gold = this.bowls.find(b => b.gold);
    while (this.state === 'play' && this.left > 0) {
      // the better you are, the more often you go for the gold bowl; otherwise pick a bowl, more often in the back rows
      let b;
      if (rnd() < skill) b = gold;
      else {
        const row = Math.min(ROWS - 1, Math.floor(rnd() * ROWS * (0.6 + 0.6 * skill)));
        b = this.bowls.filter(x => x.r === row)[Math.floor(rnd() * COLS)];
      }
      const T = this.T.botT;
      const at = this.kit.toWorld([b.x, b.y + this.T.h * 0.5, b.z]);      // the water in the middle of the bowl
      await this.botThrow(d, this._dragAim(at, T), { time: T, skill, rnd });
      await this.botWaitSettled(d);
    }
  }
}

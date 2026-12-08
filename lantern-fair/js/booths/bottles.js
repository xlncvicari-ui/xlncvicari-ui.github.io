// MILK BOTTLE STACK: three heavy bottles in a pyramid on a little stand. Knock them all off.
// Real-life trick: the bottles are heavy and the bottom two sit tight, so a soft throw at the top one leaves the base standing.
// Here: hit the base of the pyramid hard. Bottles must leave the stand to count.
// Points: 25 a bottle; all three down with 2 balls +15, with 3 balls +5. ACE: all three with the first ball.
import { THREE, V3 } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND_Z = -3.3, STAND_Y = 0.92, BOT_R = 0.045, BOT_H = 0.24;

export default class MilkBottles extends Booth {
  static info = {
    id: 'bottles', name: 'Milk Bottle Stack', icon: 'bottle',
    how: 'Knock all three bottles off the stand.', ace: 'All three with your first ball',
    items: 3, shell: { w: 2.8, d: 4.6 },
  };

  build() {
    const k = this.kit, p = this.pal;
    // the stand: a round top on a post, with a skirt
    k.cyl(0.03, 0.05, STAND_Y - 0.1, [0, (STAND_Y - 0.1) / 2 + 0.1, STAND_Z], p.post, { collide: true, mat: 'wood', seg: 10 });
    k.cyl(0.19, 0.19, 0.04, [0, STAND_Y - 0.02, STAND_Z], p.wood, { collide: true, mat: 'wood', seg: 20 });
    k.cyl(0.2, 0.2, 0.06, [0, STAND_Y - 0.07, STAND_Z], p.cloth1, { collide: false, seg: 20, open: true });
    // a soft backdrop and a bumper rail so balls don't fly off into the fair
    k.box(1.6, 1.2, 0.05, [0, 1.25, -4.2], p.cloth2, { collide: true, mat: 'cloth' });
    k.box(1.6, 0.06, 0.05, [0, 1.86, -4.2], p.trim, { collide: false });

    const geo = merged([
      { geom: new THREE.LatheGeometry([[0.0, 0], [BOT_R, 0], [BOT_R, 0.01], [BOT_R * 0.98, 0.17], [0.036, 0.205], [0.034, BOT_H - 0.004], [0.0, BOT_H]].map(([r, y]) => new THREE.Vector2(r, y)), 18), color: p.white },
      { geom: new THREE.CylinderGeometry(BOT_R * 1.01, BOT_R * 1.01, 0.035, 18, 1, true), color: p.red, pos: [0, 0.11, 0] },
      { geom: new THREE.CylinderGeometry(BOT_R * 1.01, BOT_R * 1.01, 0.012, 18, 1, true), color: p.blue, pos: [0, 0.075, 0] },
      { geom: new THREE.CylinderGeometry(0.0345, 0.0345, 0.012, 14, 1, true), color: p.red, pos: [0, BOT_H - 0.012, 0] },
    ]);
    const mat = this.game.material(0, 'vertex');
    const shapes = [
      { type: 'cyl', r: BOT_R, hh: 0.1, pos: new V3(0, 0.1, 0) },
      { type: 'cyl', r: 0.034, hh: 0.02, pos: new V3(0, 0.22, 0) },
    ];
    this.bottles = [[-BOT_R - 0.001, 0], [BOT_R + 0.001, 0], [0, BOT_H + 0.001]].map(([x, y]) =>
      this.kit.thing(geo, mat, [x, STAND_Y + y, STAND_Z], shapes, { mat: 'metal', mass: 1.6, angDamp: 0.1 }));
    this.targets.push(...this.bottles);
  }

  makeItem() { return this.ball(0.042, 0.16, this.pal.ball); }

  setup() { this.offCount = 0; }

  // off the stand = below its top, or outside its rim
  isOff(b) {
    const l = this.kit.toLocal(b.position);
    return l.y < STAND_Y - 0.06 || Math.hypot(l.x, l.z - STAND_Z) > 0.22;
  }

  afterThrow(item, n) {
    const off = this.bottles.filter(b => this.isOff(b)).length;
    const newly = off - this.offCount;
    this.offCount = off;
    if (newly > 0) this.award(25 * newly, newly > 1 ? `${newly} bottles` : 'bottle', this.kit.toWorld([0, 1.5, STAND_Z]));
    if (off === 3) {
      if (n === 1) this.makeAce(this.kit.toWorld([0, 1.6, STAND_Z]));
      else this.award(n === 2 ? 15 : 5, 'all down!');
      this.clear();
    }
    this.detail = `${off} of 3 bottles`;
  }

  aimTargets() { return [this.kit.toWorld([0, STAND_Y + 0.13, STAND_Z])]; }

  async bot(d, skill, rnd) {
    while (this.state === 'play' && this.left > 0) {
      // aim at the base of whatever is still standing
      const up = this.bottles.filter(b => !this.isOff(b));
      if (!up.length) break;
      const c = up.reduce((s, b) => s.add(b.position), new V3()).multiplyScalar(1 / up.length);
      c.y = Math.min(...up.map(b => b.position.y)) + 0.1;
      await this.botThrow(d, c, { speed: 9 + skill * 2, skill, rnd });
      await this.botWaitSettled(d);
    }
  }
}

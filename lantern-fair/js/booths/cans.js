// TIN CAN ALLEY: ten tin cans stacked 4-3-2-1 on a shelf. Knock them OFF the shelf with three balls.
// Real-life trick: the shelf is deeper than it looks, so a can that only tips over (or is nudged backward) stays on the
// shelf and doesn't count, and the bottom row is heavier than the rest. A soft or high hit only topples the top.
// Here both are shown openly: the shelf runs on behind the pyramid, and the heavy bottom cans wear a dark base band.
// Hit the bottom row hard and square in the middle so the cans fly off, then mop up the stragglers.
// Points: 7 a can that leaves the shelf. ACE: clear the shelf, all ten cans off with your three balls.
// (Tested over 100 scripted turns per skill: "all ten within two balls" came out at about 1% for casual adults and 13%
// for practised players, too rare; the clean sweep with three balls lands at about 2% / 11% / 62%.)
import { THREE } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const CAN_R = 0.045, CAN_H = 0.13, GAP = 0.003;
const SHELF_Y = 1.02, SHELF_Z = -3.0, SHELF_W = 0.76;
const SHELF_FRONT = 0.1, SHELF_BACK = 0.12;            // shelf edges in front of / behind the cans' centre line
const ROWS = [4, 3, 2, 1];
const MASS_BOTTOM = 0.14, MASS = 0.1;                  // kg
const PER_CAN = 7, BALL_M = 0.12;

export default class TinCans extends Booth {
  static info = {
    id: 'cans', name: 'Tin Can Alley', icon: 'can',
    how: 'Knock every can OFF the shelf. Hit the bottom row hard.', ace: 'Clear the shelf: all ten cans off',
    items: 3, shell: { w: 2.8, d: 4.2 }, settleMax: 6,
  };

  build() {
    const k = this.kit, p = this.pal;
    const sz = SHELF_Z - (SHELF_BACK - SHELF_FRONT) / 2, sd = SHELF_FRONT + SHELF_BACK;
    // the shelf: a thick plank on two trestles, a painted front edge and a striped skirt
    k.box(SHELF_W, 0.05, sd, [0, SHELF_Y - 0.025, sz], p.wood, { collide: true, mat: 'wood' });
    k.box(SHELF_W + 0.02, 0.035, 0.02, [0, SHELF_Y - 0.03, SHELF_Z + SHELF_FRONT + 0.01], p.trim, { collide: false });
    for (const s of [-1, 1]) {
      k.box(0.05, SHELF_Y - 0.15, 0.05, [s * (SHELF_W / 2 - 0.08), (SHELF_Y - 0.05) / 2 + 0.05, sz], p.post, { collide: true, mat: 'wood' });
      k.box(0.05, 0.05, sd + 0.1, [s * (SHELF_W / 2 - 0.08), 0.13, sz], p.post, { collide: false });
    }
    k.stripes(SHELF_W, 0.5, 0.012, 6, [0, SHELF_Y - 0.3, SHELF_Z + SHELF_FRONT + 0.004], [p.cloth1, p.cloth2]);
    k.box(SHELF_W, 0.04, 0.014, [0, SHELF_Y - 0.56, SHELF_Z + SHELF_FRONT + 0.004], p.trim, { collide: false });

    // a soft backdrop that catches balls and cans, with a frame, a bulb string and a round can emblem on top
    const bz = -3.62;
    k.box(1.7, 1.75, 0.05, [0, 0.98, bz], p.cloth2, { collide: true, mat: 'cloth' });
    k.stripes(1.6, 0.22, 0.012, 9, [0, 1.72, bz + 0.03], [p.cloth1, p.cloth2]);
    k.box(1.8, 0.06, 0.08, [0, 1.88, bz], p.trim, { collide: false });
    for (const s of [-1, 1]) k.box(0.06, 1.85, 0.08, [s * 0.88, 0.95, bz], p.trim, { collide: false });
    for (let i = 0; i <= 8; i++) k.sphere(0.02, [-0.8 + i * 0.2, 1.93, bz + 0.03], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    // emblem: a big painted can on a gold disc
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
    ]);
    const geos = labels.map(lc => canGeo(lc, false)), heavyGeos = labels.map(lc => canGeo(lc, true));
    const br = 0.004;
    const shape = { type: 'roundcyl', hh: CAN_H / 2 - br, r: CAN_R - br, br };
    this.cans = [];
    let n = 0;
    ROWS.forEach((count, row) => {
      for (let i = 0; i < count; i++) {
        const x = (i - (count - 1) / 2) * (2 * CAN_R + GAP);
        const y = SHELF_Y + CAN_H / 2 + row * (CAN_H + 0.0008) + 0.0004;
        const c = this.kit.thing((row === 0 ? heavyGeos : geos)[(n + row) % geos.length], mat, [x, y, SHELF_Z], shape, { mat: 'tin', mass: row === 0 ? MASS_BOTTOM : MASS, linDamp: 0.1, angDamp: 0.25 });
        c.row = row;
        this.cans.push(c);
        n++;
      }
    });
    this.targets.push(...this.cans);

    // a soft floor: anything that drops onto the sawdust or the deck slows right down
    this.onStep(() => {
      if (this.state !== 'play' && this.state !== 'wrap') return;
      for (const it of this.items) if (it.state === 'flying' && !it._soft && it.position.y < this.root.position.y + 0.3) this._soften(it.body, it);
      for (const c of this.cans) if (!c._soft && c.position.y < this.root.position.y + 0.3) this._soften(c.body, c);
    });
  }

  _soften(body, o) { body.setLinearDamping(3); body.setAngularDamping(3); o._soft = true; }

  makeItem() { return this.ball(0.037, BALL_M, this.pal.ball, { mat: 'ball' }); }

  setup() {
    this.offCount = 0;
    for (const c of this.cans) { c.body.setLinearDamping(0.1); c.body.setAngularDamping(0.25); c._soft = false; }
  }
  onThrow(it) { it.body.setLinearDamping(0.05); it.body.setAngularDamping(0.3); it._soft = false; }

  // off the shelf = its centre has dropped below the shelf top, or it is past the shelf's edges
  isOff(c) {
    const l = this.kit.toLocal(c.position);
    if (l.y < SHELF_Y - 0.01) return true;
    return Math.abs(l.x) > SHELF_W / 2 + 0.01 || l.z > SHELF_Z + SHELF_FRONT + 0.01 || l.z < SHELF_Z - SHELF_BACK - 0.01;
  }
  // only cans still on the shelf keep the judge waiting
  busy() { return this.cans.some(c => !this.isOff(c) && c.moving()); }

  // a can that rolls off after its throw was judged still counts (and may finish the shelf)
  tick() {
    if (this.state !== 'play' || this.cleared || !this.used || this.pending.length || this.flying.length) return;
    if (this.cans.filter(c => this.isOff(c)).length > this.offCount && !this.busy()) this.afterThrow(null, this.used);
  }

  afterThrow(item, n) {
    const off = this.cans.filter(c => this.isOff(c)).length;
    const newly = off - this.offCount;
    this.offCount = off;
    if (newly > 0) this.award(PER_CAN * newly, newly > 1 ? `${newly} cans` : 'can', this.kit.toWorld([0, 1.65, SHELF_Z]));
    else if (n < this.info.items) this.game.fx?.say?.(['Aim low!', 'So close!', 'Hit the bottom row!'][n % 3], this.kit.toWorld([0, 1.5, -2.4]));
    if (off === this.cans.length) {
      this.makeAce(this.kit.toWorld([0, 1.7, SHELF_Z]));
      this.game.fx?.burst?.('confetti', this.kit.toWorld([0, 1.4, SHELF_Z]));
      this.clear();
    }
    this.detail = `${off} of ${this.cans.length} cans`;
  }

  aimTargets() {
    const up = this.cans.filter(c => !this.isOff(c));
    if (!up.length) return [this.kit.toWorld([0, SHELF_Y + 0.06, SHELF_Z])];
    return [this._aimPoint(up)];
  }
  // the base of the biggest group still on the shelf (what a player would aim at)
  _aimPoint(up) {
    const ls = up.map(c => this.kit.toLocal(c.position));
    const near = a => ls.filter(b => Math.abs(b.x - a.x) < 0.09);
    let best = ls[0];
    for (const l of ls) { const n = near(l).length, nb = near(best).length; if (n > nb || (n === nb && l.y < best.y)) best = l; }
    const group = near(best);
    const low = Math.min(...group.map(l => l.y));
    const bottom = group.filter(l => l.y < low + 0.05);
    const x = bottom.reduce((s, l) => s + l.x, 0) / bottom.length, z = bottom.reduce((s, l) => s + l.z, 0) / bottom.length;
    return this.kit.toWorld([x, Math.max(SHELF_Y + 0.045, low), z]);
  }

  async bot(d, skill, rnd) {
    while (this.state === 'play' && this.left > 0) {
      const up = this.cans.filter(c => !this.isOff(c));
      if (!up.length) break;
      await this.botThrow(d, this._aimPoint(up), { speed: 9 + skill * 4, skill, rnd });
      await this.botWaitSettled(d);
    }
  }
}


// RING TOSS: a tiered table of glass bottles. Land a ring over a bottle neck.
// Real-life trick: the ring is only a little wider than the neck, so it must come down flat and nearly straight.
// Here the ring is a bit kinder than a real one (inside 8.6 cm, neck lip 3.8 cm), and it is built from real collision
// pieces, so it catches, rattles and spins down a neck like the real thing.
// Points: 25 a ringer. ACE: a ringer on the gold bottle in the middle.
import { THREE, V3 } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const R = 0.06, TUBE = 0.007;                     // ring centre radius, tube radius (inside 10.6 cm: kinder than a real one)
const NECK = 0.016, LIP = 0.019, BODY = 0.034;    // bottle radii
const ROWS = 5, COLS = 6, GAP = 0.085;            // a packed sea of bottles: a ring that lands on the tops can still slide down a neck
const TABLE_Z = -2.55, TABLE_Y = 0.78;

export default class RingToss extends Booth {
  static info = {
    id: 'rings', name: 'Ring Toss', icon: 'ring',
    how: 'Land a ring over a bottle neck. Toss it flat and soft.', ace: 'Ring the gold bottle',
    items: 5, shell: { w: 2.8, d: 4.0 },
  };

  build() {
    const k = this.kit, p = this.pal;
    this.necks = [];
    // three-step table, back rows higher
    for (let r = 0; r < ROWS; r++) {
      const z = TABLE_Z - r * GAP, y = TABLE_Y + r * 0.06;
      k.box(COLS * GAP + 0.12, y, GAP + 0.002, [0, y / 2, z], r % 2 ? p.cloth1 : p.cloth2, { collide: true, mat: 'felt' });
      for (let c = 0; c < COLS; c++) {
        const x = (c - (COLS - 1) / 2) * GAP;
        const gold = r === 2 && c === 3;
        const col = gold ? p.gold : [p.glass, p.green, p.blue, p.glass][(r + c) % 4];
        // a bottle: body, shoulder, neck, lip (static: real ring-toss bottles don't fall)
        k.lathe([[0, 0], [BODY, 0], [BODY, 0.15], [0.028, 0.18], [NECK, 0.21], [NECK, 0.27], [LIP, 0.275], [LIP, 0.285], [0.012, 0.29], [0, 0.29]], [x, y, z], col, { seg: 14 });
        k.colCyl(BODY, 0.15, [x, y + 0.075, z], null, 'glass');
        k.colCyl(0.024, 0.04, [x, y + 0.18, z], null, 'glass');
        k.colCyl(NECK, 0.07, [x, y + 0.24, z], null, 'glass');
        k.colCyl(LIP, 0.012, [x, y + 0.282, z], null, 'glass');
        this.necks.push({ x, y, z, gold, top: y + 0.29 });
      }
    }
    // a little star over the gold bottle
    const g = this.necks.find(n => n.gold);
    k.sphere(0.03, [g.x, g.top + 0.25, g.z], p.gold, { glow: true, seg: 8 });
    k.box(COLS * GAP + 0.8, 1.4, 0.05, [0, 1.2, -3.4], p.cloth2, { collide: true, mat: 'cloth' });
  }

  makeItem(i) {
    const cols = [this.pal.red, this.pal.yellow, this.pal.blue, this.pal.green, this.pal.pink];
    return this.ring(R, TUBE, 0.035, cols[i % cols.length], { mat: 'rope', holdOffset: new V3(0, -0.01, -0.075), holdRot: [0, 0, 0] });
  }

  setup() { this.ringers = new Set(); }

  // which neck (if any) this ring sits around
  ringerOf(item) {
    const l = this.kit.toLocal(item.position);
    for (const n of this.necks) {
      const off = Math.hypot(l.x - n.x, l.z - n.z);
      if (off < R - TUBE - NECK * 0.9 && l.y > n.y + 0.14 && l.y < n.top + 0.01) return n;
    }
    return null;
  }

  afterThrow(item, n) {
    const neck = this.ringerOf(item);
    if (neck) {
      this.ringers.add(item);
      const at = this.kit.toWorld([neck.x, neck.top + 0.15, neck.z]);
      if (neck.gold) { this.makeAce(at); this.clear(); }
      else this.award(25, 'ringer!', at);
    } else {
      this.game.fx?.say?.(['So close!', 'Nearly!', 'Ooh, off the lip!'][n % 3], this.kit.toWorld([0, 1.4, -2.2]));
    }
    this.detail = `${this.ringers.size} ringer${this.ringers.size === 1 ? '' : 's'}`;
  }

  restQuat() { return this.kit.quatWorld([0, 0, 0]); }
  aimTargets() { return this.necks.map(n => this.kit.toWorld([n.x, n.top + 0.02, n.z])); }

  async bot(d, skill, rnd) {
    const gold = this.necks.find(n => n.gold);
    while (this.state === 'play' && this.left > 0) {
      // good players go for the gold; others pick a close bottle
      const n = skill > 0.8 || rnd() < 0.3 ? gold : this.necks[Math.floor(rnd() * this.necks.length)];
      await this.botThrow(d, this.kit.toWorld([n.x, n.top + 0.01, n.z]), { time: 0.75, skill, rnd });
      await this.botWaitSettled(d);
    }
  }
}

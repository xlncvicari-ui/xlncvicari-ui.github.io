// RING TOSS: glass bottles packed on a table. Land a ring over a bottle neck.
// Real-life trick: the ring is only a little wider than the neck, so it must come down flat and nearly straight.
// Here the ring is a bit kinder than a real one (inside 10.6 cm, neck lip 3.8 cm), and it is built from real collision
// pieces, so it catches, rattles and spins down a neck like the real thing.
// Points: 32 a ringer (40 on the Grand Stairs; on the Cake Stand 28, and 38 on the top two tiers). ACE: a ringer on the gold bottle.
// Layouts: 0 Bottle Sea (a packed 5 x 6 table, gold in the middle), 1 Cake Stand (a round four-tier stand of 65 bottles,
// the gold one at the front of the third tier), 2 Grand Stairs (five tall steps of seven, gold near the right end of the middle step).
import { V3, Q } from '../core/util.js';
import { Booth } from './base.js';
import { boardwalkGate, counterTrim, seaside } from './boardwalk-look.js';

const R = 0.06, TUBE = 0.007;                     // ring centre radius, tube radius (inside 10.6 cm: kinder than a real one)
const NECK = 0.016, LIP = 0.019, BODY = 0.034;    // bottle radii
const GAP = 0.085;                                // a packed sea of bottles: a ring that lands on the tops can still slide down a neck

// The controller's pointing ray relative to its grip (2026-12-09 precision pass). The ring is held flat in the frame of
// where the controller points (the grip pose runs along the tilted handle, which held it tipped up), so pointing the
// controller level gives a level ring. The tests and the desktop have no separate ray (identity): unchanged there.
const aimRel = (game, h, out = new Q()) => game.input.mode === 'xr' && h?.connected ? out.copy(h.quat).invert().multiply(h.aimQuat).normalize() : out.identity();

const LAYOUTS = [
  { kind: 'grid', rows: 5, cols: 6, z0: -2.55, y0: 0.78, rise: 0.06, gold: [2, 3], pts: 32 },
  { kind: 'cake', cz: -2.75, y0: 0.72, pts: [28, 38] },
  { kind: 'grid', rows: 5, cols: 7, z0: -2.5, y0: 0.74, rise: 0.06, gold: [2, 5], pts: 40 },
];

export default class RingToss extends Booth {
  static info = {
    id: 'rings', name: 'Ring Toss', icon: 'ring',
    how: 'Land a ring over a bottle neck. Toss it flat and soft.', ace: 'Ring the gold bottle',
    items: 5, shell: { w: 2.8, d: 4.0 },
    variants: 3, variantNames: ['Bottle Sea', 'Cake Stand', 'Grand Stairs'],
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.necks = [];
    if (L.kind === 'cake') this._cake(L); else this._grid(L);
    // a little star over the gold bottle
    const g = this.necks.find(n => n.gold);
    k.sphere(0.03, [g.x, g.top + 0.25, g.z], p.gold, { glow: true, seg: 8 });
    // a see-through catch net behind (the fair is open to the sky)
    const bz = Math.min(...this.necks.map(n => n.z)) - 0.45;
    this._net(1.4, 1.4, [0, 1.2, bz]);
    this.dress(bz);
  }

  // Round six (2026-12-11): the look. A carved gate and a harbour diorama behind the back wall (boardwalk-look.js), gold
  // tassel fringe on the table fronts, a glowing gold ring round the gold bottle's foot with a bow on its body, and a
  // painted header with bulbs over the catch net. Visual only: no colliders.
  dress(bz) {
    const k = this.kit, p = this.pal, L = this.L;
    boardwalkGate(this, { gull: 1 });
    counterTrim(this);
    seaside(this, { kind: 'harbor', sun: 1, boats: 2 });
    const g = this.necks.find(n => n.gold);
    k.torus(0.042, 0.005, [g.x, g.y + 0.004, g.z], p.bulb2, { rot: [Math.PI / 2, 0, 0], seg: 18, tseg: 4, glow: true });
    for (const t of [-1, 1]) k.sphere(0.014, [g.x + t * 0.016, g.y + 0.1, g.z + 0.034], p.red, { seg: 6, scale: [1.2, 0.7, 0.35] });
    k.sphere(0.007, [g.x, g.y + 0.1, g.z + 0.036], p.red, { seg: 6 });
    if (L.kind === 'grid') {
      const w = L.cols * GAP + 0.12, z = L.z0 + GAP / 2 + 0.004, y = L.y0;
      k.box(w + 0.01, 0.02, 0.008, [0, y - 0.01, z], p.gold, { ground: false });
      const n = Math.round(w / 0.05);
      for (let i = 0; i <= n; i++) k.cone(0.008, 0.045, [-w / 2 + w * i / n, y - 0.045, z], i % 2 ? p.gold : p.trim, { rot: [Math.PI, 0, 0], seg: 4, ground: false });
    } else {
      for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; k.cone(0.008, 0.04, [Math.cos(a) * 0.415, L.y0 - 0.04, L.cz + Math.sin(a) * 0.415], i % 2 ? p.gold : p.trim, { rot: [Math.PI, 0, 0], seg: 4, ground: false }); }
    }
    const hy = 1.2 + 0.7 + 0.25;
    k.box(1.3, 0.2, 0.04, [0, hy, bz], p.trim, { ground: false });
    for (const t of [-1, 1]) k.box(1.36, 0.028, 0.05, [0, hy + t * 0.11, bz], p.gold, { ground: false });
    for (let i = 0; i < 8; i++) k.sphere(0.02, [-0.56 + i * 0.16, hy, bz + 0.03], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
  }
  award(points, label, pos) { super.award(points, label, pos); if (pos) this.game.fx?.burst?.('confetti', pos, null, 0.45); }

  // a bottle: body, shoulder, neck, lip (static: real ring-toss bottles don't fall)
  _bottle(x, y, z, gold, i, pts) {
    const p = this.pal, k = this.kit;
    const col = gold ? p.gold : [p.glass, p.green, p.blue, p.glass][i % 4];
    k.lathe([[0, 0], [BODY, 0], [BODY, 0.15], [0.028, 0.18], [NECK, 0.21], [NECK, 0.27], [LIP, 0.275], [LIP, 0.285], [0.012, 0.29], [0, 0.29]], [x, y, z], col, { seg: 14 });
    k.colCyl(BODY, 0.15, [x, y + 0.075, z], null, 'glass');
    k.colCyl(0.024, 0.04, [x, y + 0.18, z], null, 'glass');
    k.colCyl(NECK, 0.07, [x, y + 0.24, z], null, 'glass');
    k.colCyl(LIP, 0.012, [x, y + 0.282, z], null, 'glass');
    this.necks.push({ x, y, z, gold, top: y + 0.29, pts });
  }

  // a stepped table, back rows higher
  _grid(L) {
    const k = this.kit, p = this.pal;
    for (let r = 0; r < L.rows; r++) {
      const z = L.z0 - r * GAP, y = L.y0 + r * L.rise;
      k.box(L.cols * GAP + 0.12, y, GAP + 0.002, [0, y / 2, z], r % 2 ? p.cloth1 : p.cloth2, { collide: true, mat: 'felt' });
      for (let c = 0; c < L.cols; c++) {
        const x = (c - (L.cols - 1) / 2) * GAP;
        this._bottle(x, y, z, r === L.gold[0] && c === L.gold[1], r + c, L.pts);
      }
    }
  }

  // a round three-tier stand: an outer ring of bottles, an inner ring higher up, the gold bottle alone on top
  _cake(L) {
    const k = this.kit, p = this.pal, cz = L.cz, y0 = L.y0;
    const tiers = [[0.41, y0, p.cloth2], [0.315, y0 + 0.05, p.cloth1], [0.225, y0 + 0.1, p.cloth2], [0.135, y0 + 0.15, p.gold]];
    for (const [r, y, col] of tiers) {
      k.cyl(r, r, y, [0, y / 2, cz], col, { collide: true, mat: 'felt', seg: 32 });
      k.torus(r, 0.01, [0, y, cz], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 32 });
    }
    let i = 0;
    // the gold bottle stands at the front of the third tier, facing you
    const ring = (n, rr, y, pts, gold = -1) => { for (let j = 0; j < n; j++) { const a = Math.PI / 2 + j / n * Math.PI * 2; this._bottle(Math.cos(a) * rr, y, cz + Math.sin(a) * rr, j === gold, i++, pts); } };
    ring(26, 0.36, y0, L.pts[0]);
    ring(19, 0.27, y0 + 0.05, L.pts[0]);
    ring(13, 0.18, y0 + 0.1, L.pts[1], 0);
    ring(6, 0.09, y0 + 0.15, L.pts[1]);
    this._bottle(0, y0 + 0.15, cz, false, i++, L.pts[1]);
  }

  // a see-through catch net in a frame (one soft collider), facing the player
  _net(w, h, [x, y, z]) {
    const k = this.kit, p = this.pal;
    for (const s of [-1, 1]) k.box(0.06, h + 0.1, 0.06, [x + s * w / 2, y + 0.05, z], p.trim, {});
    k.box(w + 0.1, 0.06, 0.06, [x, y + h / 2 + 0.1, z], p.trim, {});
    for (let i = 1; i < 10; i++) k.box(0.006, h, 0.006, [x - w / 2 + w * i / 10, y, z], p.cloth2, {});
    for (let j = 0; j < 9; j++) k.box(w, 0.006, 0.006, [x, y - h / 2 + h * (j + 0.5) / 9, z], p.cloth2, {});
    k.colBox(w, h, 0.05, [x, y, z], null, 'cloth');
  }

  makeItem(i) {
    const cols = [this.pal.red, this.pal.yellow, this.pal.blue, this.pal.green, this.pal.pink];
    return this.ring(R, TUBE, 0.035, cols[i % cols.length], { mat: 'rope', holdOffset: new V3(0, -0.01, -0.075), holdRot: [0, 0, 0] });
  }

  setup() { this.ringers = new Set(); }
  // set before and after the base reads the hands, so a release and a fresh pick-up both use this frame's pose
  _hands(now) { this._aimRings(); super._hands(now); this._aimRings(); }
  _aimRings() { for (const r of this.items) if (r.hand && (r.state === 'held' || r.state === 'fetch')) aimRel(this.game, r.hand, r.holdQuat); }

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
      else this.award(neck.pts, 'ringer!', at);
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
      // good players go for the gold; the rest try it about half the time (children less) and otherwise pick a bottle
      const n = skill > 0.8 || rnd() < 0.5 * skill / 0.6 ? gold : this.necks[Math.floor(rnd() * this.necks.length)];
      await this.botThrow(d, this.kit.toWorld([n.x, n.top + 0.01, n.z]), { time: 0.75, skill, rnd });
      await this.botWaitSettled(d);
    }
  }
}

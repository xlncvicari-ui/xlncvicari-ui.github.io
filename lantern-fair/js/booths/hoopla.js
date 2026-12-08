// PEG HOOPLA: toss rope rings onto wooden pegs standing up from a slanted board. Every peg shows its value by its
// colour and its size: thin green 18s at the front, blue 28s, fat red 40s at the back, and one gold post at the very back.
// Real-life trick: the ring is only a little wider than the peg's base, so it has to come down nearly flat and soft
// around it, and the board slants toward you so a ring that lands beside a peg slides away instead of resting there.
// The catch you can see: the fatter (dearer) pegs look easier to hit but leave the least room inside the ring.
// Points: the peg's value for each ringer (18 / 28 / 40). ACE: a ringer on the gold peg.
import { THREE, RAPIER, V3, Q } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth, botNoise } from './base.js';

const R = 0.112, TUBE = 0.011;                          // ring: centre radius, rope radius (inside 20 cm, a fete hoopla ring)
const SLANT = 16 * Math.PI / 180;                       // the board leans toward you
const BZ0 = -1.3, BY0 = 0.82, BLEN = 1.5;               // front edge of the board (top surface) and its length
const BW = 1.46;
const ES = new V3(0, Math.sin(SLANT), -Math.cos(SLANT)); // up the board
const EN = new V3(0, Math.cos(SLANT), Math.sin(SLANT));  // board normal
const boardPt = (x, s, n = 0) => new V3(x, BY0, BZ0).addScaledVector(ES, s).addScaledVector(EN, n);
// pegs: [x, s (up the board), value]. Spacing keeps any two pegs further apart than a ring is wide.
const ROWS = [
  { s: 0.17, xs: [-0.54, -0.27, 0, 0.27, 0.54], tier: 'green', value: 18, r: 0.012, h: 0.15 },
  { s: 0.43, xs: [-0.405, -0.135, 0.135, 0.405], tier: 'blue', value: 28, r: 0.02, h: 0.16 },
  { s: 0.69, xs: [-0.54, -0.27, 0, 0.27, 0.54], tier: 'blue', value: 28, r: 0.02, h: 0.16 },
  { s: 0.95, xs: [-0.405, -0.135, 0.135, 0.405], tier: 'red', value: 40, r: 0.03, h: 0.17 },
];
// the gold peg: a fat post with a flat cap. A ring has to drop dead flat and centred over the cap (under 2 cm to spare);
// one that lands on the cap stays perched or slides off sideways.
const GOLD = { s: 1.22, x: 0, tier: 'gold', value: 'gold', r: 0.045, h: 0.2, cap: 0.083 };

export default class PegHoopla extends Booth {
  static info = {
    id: 'hoopla', name: 'Peg Hoopla', icon: 'hoopla',
    how: 'Toss a ring over a peg. Bigger pegs pay more but leave less room.', ace: 'Ring the gold peg',
    items: 5, shell: { w: 2.6, d: 3.4 },
  };

  build() {
    const k = this.kit, p = this.pal;
    // ---- the slanted board on a stand, a felt trough at its foot for rings that slide off
    const mid = boardPt(0, BLEN / 2, -0.02);
    k.box(BW, 0.04, BLEN, [mid.x, mid.y, mid.z], p.cloth1, { rot: [SLANT, 0, 0] });
    const col = k.colBox(BW, 0.04, BLEN, mid, [SLANT, 0, 0], 'wood');
    col.setFriction(0.15);                               // varnished: a ring that misses slides down
    // polka dots and a cream border on the board
    for (let i = 0; i < 26; i++) {
      const x = -0.55 + (i * 0.37) % 1.1, s = 0.08 + ((i * 0.53) % 1.0) * 1.3;
      if (Math.min(...this.pegList().map(g => Math.hypot(g.x - x, g.s - s))) < 0.11) continue;
      const c = boardPt(x, s, 0.001); k.cyl(0.022, 0.022, 0.002, [c.x, c.y, c.z], p.cloth2, { rot: [SLANT, 0, 0], seg: 10 });
    }
    for (const sx of [-1, 1]) { const c = boardPt(sx * (BW / 2 - 0.02), BLEN / 2, 0.012); k.box(0.04, 0.025, BLEN, [c.x, c.y, c.z], p.cream, { rot: [SLANT, 0, 0], collide: true, mat: 'wood' }); }
    { const c = boardPt(0, BLEN - 0.02, 0.03); k.box(BW, 0.08, 0.04, [c.x, c.y, c.z], p.cream, { rot: [SLANT, 0, 0], collide: true, mat: 'wood' }); }
    const back = boardPt(0, BLEN);
    k.box(BW, back.y - 0.02, 0.06, [0, (back.y - 0.02) / 2, back.z + 0.03], p.trim);
    k.box(BW, BY0 - 0.1, 0.06, [0, (BY0 - 0.1) / 2, BZ0 + 0.0], p.trim);
    // the trough at the foot
    k.box(BW + 0.04, 0.03, 0.22, [0, BY0 - 0.12, BZ0 + 0.12], p.dark, { collide: true, mat: 'felt' });
    k.box(BW + 0.04, 0.12, 0.03, [0, BY0 - 0.07, BZ0 + 0.235], p.trim, { collide: true, mat: 'wood' });
    // ---- the pegs: a painted base collar, the dowel, a ball on top, all in the value's colour
    const colour = { green: p.green, blue: p.blue, red: p.red, gold: p.gold };
    this.pegs = [];
    for (const g of this.pegList()) {
      const b = boardPt(g.x, g.s);
      const c = colour[g.tier];
      k.cyl(g.r + 0.025, g.r + 0.03, 0.012, [b.x, b.y + 0.004, b.z], c, { seg: 18 });
      k.cyl(g.r, g.r, g.h, [b.x, b.y + g.h / 2, b.z], g.cap ? p.gold : p.cream, { collide: true, mat: 'wood', seg: 16 });
      for (const f of [0.35, 0.7]) k.cyl(g.r + 0.001, g.r + 0.001, 0.012, [b.x, b.y + g.h * f, b.z], c, { seg: 16 });
      let top;
      if (g.cap) {
        k.cyl(g.cap, g.cap, 0.022, [b.x, b.y + g.h + 0.011, b.z], p.gold, { collide: true, mat: 'wood', seg: 24 });
        k.sphere(0.03, [b.x, b.y + g.h + 0.03, b.z], p.yellow, { seg: 12 });
        top = b.y + g.h + 0.06;
      } else {
        k.sphere(g.r * 1.3, [b.x, b.y + g.h + g.r * 0.6, b.z], c, { collide: true, mat: 'wood', seg: 12 });
        top = b.y + g.h + g.r * 1.9;
      }
      this.pegs.push({ ...g, base: b, top });
    }
    // a glowing star over the gold peg
    const gp = this.pegs.find(g => g.value === 'gold');
    k.sphere(0.035, [gp.base.x, gp.top + 0.2, gp.base.z], p.gold, { glow: true, seg: 10 });
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      k.cone(0.018, 0.06, [gp.base.x + Math.sin(a) * 0.05, gp.top + 0.2 + Math.cos(a) * 0.05, gp.base.z], p.gold, { glow: true, rot: [0, 0, -a], seg: 6 });
    }
    // ---- a prize shelf on the back wall: plush moons and stars (just for looks)
    const sz = -3.4 + 0.25;
    k.box(2.2, 0.04, 0.22, [0, 1.75, sz], p.wood);
    const plush = [p.pink, p.yellow, p.teal, p.purple, p.blue, p.pink];
    plush.forEach((c, i) => {
      const x = -0.9 + i * 0.36;
      k.sphere(0.09, [x, 1.86, sz], c, { seg: 12 });
      k.sphere(0.035, [x - 0.055, 1.94, sz + 0.03], c, { seg: 8 });
      k.sphere(0.035, [x + 0.055, 1.94, sz + 0.03], c, { seg: 8 });
      k.sphere(0.012, [x - 0.03, 1.88, sz + 0.085], p.dark, { seg: 6 });
      k.sphere(0.012, [x + 0.03, 1.88, sz + 0.085], p.dark, { seg: 6 });
    });
    // little pennants along the top of the back wall
    for (let i = 0; i < 9; i++) k.cone(0.06, 0.14, [-1.0 + i * 0.25, 2.2, -3.32], i % 2 ? p.cloth1 : p.yellow, { rot: [Math.PI, 0, 0], seg: 3 });
  }

  pegList() { return [...ROWS.flatMap(({ xs, ...row }) => xs.map(x => ({ x, ...row }))), GOLD]; }

  makeItem(i) {
    const cols = [this.pal.red, this.pal.yellow, this.pal.blue, this.pal.green, this.pal.pink];
    const it = this.ring(R, TUBE, 0.05, cols[i % cols.length], { mat: 'rope', segments: 14, holdOffset: new V3(0, -0.01, -0.09), holdRot: [0, 0, 0] });
    // a rope ring: dull bounce, and it slides on the varnished board
    for (const c of it.body.userData.cols) { c.setFriction(0.3); c.setRestitution(0.15); c.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min); }
    return it;
  }

  setup() { this.ringers = new Map(); }

  // which peg (if any) this ring is round: the peg's axis passes through the ring's hole, below the peg's top
  ringerOf(item) {
    const c = this.kit.toLocal(item.position);
    const q = this.kit.quatWorld([0, 0, 0]).invert().multiply(item.quaternion.clone());
    const n = new V3(0, 1, 0).applyQuaternion(q);
    if (Math.abs(n.y) < 0.4) return null;                // standing on edge: not round anything
    for (const g of this.pegs) {
      // where the vertical axis of the peg meets the ring's plane
      const t = (c.clone().sub(g.base)).dot(n) / n.y;
      const hit = g.base.clone(); hit.y += t;
      if (hit.y < g.base.y - 0.01 || hit.y > g.top) continue;
      const d = hit.sub(c);
      d.addScaledVector(n, -d.dot(n));
      if (d.length() < R - TUBE - g.r * 0.5 && (!g.cap || c.y < g.base.y + g.h)) return g;   // round the gold post, not perched on its cap
    }
    return null;
  }

  afterThrow(item, n) {
    // count everything on a peg now (a ring can knock another one on, or off)
    const thrown = this.items.filter(i => i.state === 'done');
    const now = new Map();
    for (const it of thrown) { const g = this.ringerOf(it); if (g) now.set(it, g); }
    const at = g => this.kit.toWorld([g.base.x, g.top + 0.15, g.base.z]);
    const gold = [...now.values()].find(g => g.value === 'gold');
    let total = 0;
    for (const g of now.values()) if (g.value !== 'gold') total += g.value;
    const mine = now.get(item);
    if (gold) { this.makeAce(at(gold)); this.game.fx?.say?.('The gold peg!', at(gold)); this.clear(); }
    const gain = total - this.points;
    if (gain > 0) this.award(gain, mine ? `${mine.tier} peg!` : 'knocked on!', mine ? at(mine) : null);
    else if (gain < 0) this.points += gain;
    if (!mine && !gold) this.game.fx?.say?.(['So close!', 'Nearly!', 'Off the top!'][n % 3], this.kit.toWorld([0, 1.4, -1.9]));
    this.ringers = now;
    this.detail = `${now.size} ringer${now.size === 1 ? '' : 's'}`;
  }

  restQuat() { return this.kit.quatWorld([0, 0, 0]); }
  aimTargets() { return this.pegs.map(g => this.kit.toWorld([g.base.x, g.top + 0.01, g.base.z])); }

  // Toss it flat and soft. Kids pick any peg; better players go for the dear pegs and the gold.
  async bot(d, skill, rnd) {
    const gold = this.pegs.find(g => g.value === 'gold');
    while (this.state === 'play' && this.left > 0) {
      let g;
      const r = rnd();
      const pick = list => list[Math.floor(rnd() * list.length)];
      if (skill > 0.8) g = r < 0.6 ? gold : pick(this.pegs.filter(p => p.tier === 'red'));
      else if (skill > 0.45) g = r < 0.35 ? gold : pick(this.pegs.filter(p => p.tier !== 'gold'));
      else g = pick(this.pegs.filter(p => p.tier !== 'gold'));
      await this.botThrow(d, this.kit.toWorld([g.base.x, g.top + 0.01, g.base.z]), { time: PegHoopla.FLIGHT, skill, rnd });
      await this.botWaitSettled(d);
    }
  }
}
PegHoopla.FLIGHT = 0.75;

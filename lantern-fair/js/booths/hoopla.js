// PEG HOOPLA: toss rope rings onto wooden pegs. Every peg shows its value by its colour and its size: thin green 18s,
// blue 28s, fat red 40s, and one gold post.
// Real-life trick: the ring is only a little wider than the peg's base, so it has to come down nearly flat and soft
// around it, and the board slants toward you so a ring that lands beside a peg slides away instead of resting there.
// The catch you can see: the fatter (dearer) pegs look easier to hit but leave the least room inside the ring.
// Points: the peg's value for each ringer (18 / 28 / 40 on the Peg Garden; a little more on the harder layouts).
// ACE: a ringer on the gold peg.
// Layouts (a new one each round, like the holes of a course):
//   0 Peg Garden:     a slanted board of pegs, gold at the back.
//   1 Turntable:      a slow lazy-susan of pegs (one turn every 35 s), the gold post in the middle. A ring that lands
//                     rides round with it; lead the pegs a little, they move while the ring flies.
//   2 Stepped Shelves: pegs on three rising shelves like a fairground prize stand, the gold post on a pedestal at the
//                     top. Each step is a different height, so each needs a different arc.
import { THREE, RAPIER, V3, Q } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth, botNoise } from './base.js';
import { boardwalkGate, counterTrim, seaside } from './boardwalk-look.js';

const R = 0.112, TUBE = 0.011;                          // ring: centre radius, rope radius (inside 20 cm, a fete hoopla ring)
const PEG = {                                           // the peg kinds: radius, height, value
  green: { r: 0.012, h: 0.15, value: 18 },
  blue: { r: 0.02, h: 0.16, value: 28 },
  red: { r: 0.03, h: 0.17, value: 40 },
  gold: { r: 0.045, h: 0.2, value: 'gold', cap: 0.083 },  // a fat post with a flat cap: a ring must drop dead flat and centred
};
// Peg Garden: the slanted board
const SLANT = 16 * Math.PI / 180;                       // the board leans toward you
const BZ0 = -1.3, BY0 = 0.82, BLEN = 1.5, BW = 1.46;     // front edge of the board (top surface), length, width
const ES = new V3(0, Math.sin(SLANT), -Math.cos(SLANT)); // up the board
const EN = new V3(0, Math.cos(SLANT), Math.sin(SLANT));  // board normal
const boardPt = (x, s, n = 0) => new V3(x, BY0, BZ0).addScaledVector(ES, s).addScaledVector(EN, n);
const GARDEN = [
  { s: 0.17, xs: [-0.54, -0.27, 0, 0.27, 0.54], tier: 'green' },
  { s: 0.43, xs: [-0.405, -0.135, 0.135, 0.405], tier: 'blue' },
  { s: 0.69, xs: [-0.54, -0.27, 0, 0.27, 0.54], tier: 'blue' },
  { s: 0.95, xs: [-0.405, -0.135, 0.135, 0.405], tier: 'red' },
  { s: 1.22, xs: [0], tier: 'gold' },
];
// Turntable: centre, top height, radius, speed (rad/s); pegs at [radius, angle] on it
const TT = { z: -2.15, y: 0.86, r: 0.56, w: 2 * Math.PI / 35 };
const TT_PEGS = [
  ...[0, 1, 2, 3, 4, 5].map(i => ({ rr: 0.4, a: i * Math.PI / 3, tier: i % 2 ? 'blue' : 'green' })),
  ...[0, 1, 2].map(i => ({ rr: 0.18, a: Math.PI / 6 + i * 2 * Math.PI / 3, tier: 'red' })),
  { rr: 0, a: 0, tier: 'gold', cap: 0.087 },
];
// Stepped Shelves: each shelf's front edge (z), top height (y), depth; slight lean toward you so a miss slides off
const SHELF_LEAN = 8 * Math.PI / 180;
const SHELVES = [
  { z: -1.38, y: 0.8, d: 0.34, xs: [-0.54, -0.27, 0, 0.27, 0.54], tier: 'green' },
  { z: -1.78, y: 0.98, d: 0.34, xs: [-0.405, -0.135, 0.135, 0.405], tier: 'blue' },
  { z: -2.18, y: 1.16, d: 0.34, xs: [-0.27, 0, 0.27], tier: 'red' },
];
const PEDESTAL = { z: -2.62, y: 1.3 };

// values: what each peg colour pays in that layout (the turntable and the shelves are a little harder to reach)
const LAYOUTS = [
  { name: 'Peg Garden', values: { green: 18, blue: 28, red: 40 } },
  { name: 'Turntable', values: { green: 22, blue: 32, red: 48 } },
  { name: 'Stepped Shelves', values: { green: 22, blue: 32, red: 44 }, goldCap: 0.085 },
];

export default class PegHoopla extends Booth {
  static info = {
    id: 'hoopla', name: 'Peg Hoopla', icon: 'hoopla',
    how: 'Toss a ring over a peg. Bigger pegs pay more but leave less room.', ace: 'Ring the gold peg',
    items: 5, shell: { w: 2.6, d: 3.4 },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal;
    this.pegs = [];
    if (this.variant === 1) this.buildTurntable();
    else if (this.variant === 2) this.buildShelves();
    else this.buildGarden();
    // a glowing star over the gold peg
    const gp = this.pegs.find(g => g.value === 'gold');
    const sy = gp.top + 0.2;
    k.sphere(0.035, [gp.base.x, sy, gp.base.z], p.gold, { glow: true, seg: 10 });
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      k.cone(0.018, 0.06, [gp.base.x + Math.sin(a) * 0.05, sy + Math.cos(a) * 0.05, gp.base.z], p.gold, { glow: true, rot: [0, 0, -a], seg: 6 });
    }
    // ---- a free-standing prize stand at the back: plush moons and stars on a shelf (just for looks)
    const sz = -3.4 + 0.25;
    for (const s of [-1, 1]) k.box(0.06, 2.2, 0.06, [s * 1.12, 1.1, sz - 0.08], p.post);
    k.box(2.3, 0.9, 0.03, [0, 1.85, sz - 0.1], p.cloth2);
    k.box(2.3, 0.06, 0.05, [0, 2.32, sz - 0.08], p.trim);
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
    for (let i = 0; i < 9; i++) k.cone(0.06, 0.14, [-1.0 + i * 0.25, 2.22, sz - 0.06], i % 2 ? p.cloth1 : p.yellow, { rot: [Math.PI, 0, 0], seg: 3 });
    this.dress(sz);
  }

  // Round six (2026-12-11): the look. A carved gate and a carousel diorama behind the back wall (boardwalk-look.js),
  // a bulb marquee and brass finials on the prize stand, star and moon plush on its ends, a bow on every plush, and a
  // brass ring at the foot of every peg. Visual only: no colliders.
  dress(sz) {
    const k = this.kit, p = this.pal;
    boardwalkGate(this, { gull: 1 });
    counterTrim(this);
    seaside(this, { kind: 'carousel', sun: 1, boats: 1 });
    for (let i = 0; i < 13; i++) k.sphere(0.02, [-1.08 + i * 0.18, 2.37, sz - 0.05], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    for (const s of [-1, 1]) {
      k.sphere(0.05, [s * 1.12, 2.25, sz - 0.08], p.gold, { seg: 10, ground: false });
      k.cone(0.02, 0.09, [s * 1.12, 2.33, sz - 0.08], p.gold, { seg: 8, ground: false });
    }
    for (let i = 0; i < 6; i++) { const x = -0.9 + i * 0.36; k.sphere(0.016, [x - 0.02, 1.8, sz + 0.08], i % 2 ? p.red : p.blue, { seg: 6, scale: [1.2, 0.7, 0.5] }); k.sphere(0.016, [x + 0.02, 1.8, sz + 0.08], i % 2 ? p.red : p.blue, { seg: 6, scale: [1.2, 0.7, 0.5] }); }
    // a moon at the left end, a star at the right
    k.torus(0.08, 0.035, [-1.0, 1.96, sz + 0.02], p.yellow, { arc: Math.PI * 1.2, rot: [0, 0, 1.2], seg: 14, tseg: 8, ground: false });
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; k.cone(0.035, 0.08, [1.0 + Math.sin(a) * 0.05, 1.92 + Math.cos(a) * 0.05, sz + 0.02], p.yellow, { rot: [0, 0, -a], seg: 4, ground: false }); }
    for (const g of this.pegs) if (!g.local && g.base.y > 0.2) k.torus(g.r + 0.032, 0.004, [g.base.x, g.base.y + 0.012, g.base.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, tseg: 3 });
  }

  value(tier) { return tier === 'gold' ? 'gold' : (LAYOUTS[this.variant] || LAYOUTS[0]).values[tier]; }
  colour(tier) { const p = this.pal; return { green: p.green, blue: p.blue, red: p.red, gold: p.gold }[tier]; }

  // A static peg standing upright on a surface at b: a painted collar, the dowel with two bands, a knob (or the gold cap).
  peg(b, tier, cap = PEG[tier].cap) {
    const k = this.kit, p = this.pal, g = PEG[tier], c = this.colour(tier);
    k.cyl(g.r + 0.025, g.r + 0.03, 0.012, [b.x, b.y + 0.004, b.z], c, { seg: 18 });
    k.cyl(g.r, g.r, g.h, [b.x, b.y + g.h / 2, b.z], cap ? p.gold : p.cream, { collide: true, mat: 'wood', seg: 16 });
    for (const f of [0.35, 0.7]) k.cyl(g.r + 0.001, g.r + 0.001, 0.012, [b.x, b.y + g.h * f, b.z], c, { seg: 16 });
    let top;
    if (cap) {
      k.cyl(cap, cap, 0.022, [b.x, b.y + g.h + 0.011, b.z], p.gold, { collide: true, mat: 'wood', seg: 24 });
      k.sphere(0.03, [b.x, b.y + g.h + 0.03, b.z], p.yellow, { seg: 12 });
      top = b.y + g.h + 0.06;
    } else {
      k.sphere(g.r * 1.3, [b.x, b.y + g.h + g.r * 0.6, b.z], c, { collide: true, mat: 'wood', seg: 12 });
      top = b.y + g.h + g.r * 1.9;
    }
    this.pegs.push({ tier, value: this.value(tier), r: g.r, h: g.h, cap, base: b.clone(), top, x: b.x });
  }

  // ---- 0: the slanted board (a felt trough at its foot for rings that slide off)
  buildGarden() {
    const k = this.kit, p = this.pal;
    const mid = boardPt(0, BLEN / 2, -0.02);
    k.box(BW, 0.04, BLEN, [mid.x, mid.y, mid.z], p.cloth1, { rot: [SLANT, 0, 0] });
    const col = k.colBox(BW, 0.04, BLEN, mid, [SLANT, 0, 0], 'wood');
    col.setFriction(0.15);                               // varnished: a ring that misses slides down
    const spots = GARDEN.flatMap(row => row.xs.map(x => ({ x, s: row.s, tier: row.tier })));
    // polka dots and a cream border on the board
    for (let i = 0; i < 26; i++) {
      const x = -0.55 + (i * 0.37) % 1.1, s = 0.08 + ((i * 0.53) % 1.0) * 1.3;
      if (Math.min(...spots.map(g => Math.hypot(g.x - x, g.s - s))) < 0.11) continue;
      const c = boardPt(x, s, 0.001); k.cyl(0.022, 0.022, 0.002, [c.x, c.y, c.z], p.cloth2, { rot: [SLANT, 0, 0], seg: 10 });
    }
    for (const sx of [-1, 1]) { const c = boardPt(sx * (BW / 2 - 0.02), BLEN / 2, 0.012); k.box(0.04, 0.025, BLEN, [c.x, c.y, c.z], p.cream, { rot: [SLANT, 0, 0], collide: true, mat: 'wood' }); }
    { const c = boardPt(0, BLEN - 0.02, 0.03); k.box(BW, 0.08, 0.04, [c.x, c.y, c.z], p.cream, { rot: [SLANT, 0, 0], collide: true, mat: 'wood' }); }
    const back = boardPt(0, BLEN);
    k.box(BW, back.y - 0.02, 0.06, [0, (back.y - 0.02) / 2, back.z + 0.03], p.trim);
    k.box(BW, BY0 - 0.1, 0.06, [0, (BY0 - 0.1) / 2, BZ0 + 0.0], p.trim);
    this.trough(BZ0, BY0);
    for (const sp of spots) this.peg(boardPt(sp.x, sp.s), sp.tier);
  }

  // the felt trough in front of the stand that catches rings sliding off
  trough(z, y) {
    const k = this.kit, p = this.pal;
    k.box(BW + 0.04, 0.03, 0.22, [0, y - 0.12, z + 0.12], p.dark, { collide: true, mat: 'felt' });
    k.box(BW + 0.04, 0.12, 0.03, [0, y - 0.07, z + 0.235], p.trim, { collide: true, mat: 'wood' });
  }

  // ---- 1: the turntable: one moving piece (disc, pegs, gold post), turned before every physics step
  buildTurntable() {
    const k = this.kit, p = this.pal;
    const parts = [], shapes = [];
    // the disc: painted in wedges, a gold rim
    for (let i = 0; i < 12; i++) {
      const g = new THREE.CylinderGeometry(TT.r, TT.r, 0.04, 4, 1, false, i * Math.PI / 6, Math.PI / 6);
      parts.push({ geom: g, color: i % 2 ? p.cloth1 : p.cloth2, pos: [0, -0.02, 0] });
    }
    parts.push({ geom: new THREE.TorusGeometry(TT.r, 0.012, 6, 48), color: p.gold, rot: [Math.PI / 2, 0, 0] });
    shapes.push({ type: 'cyl', r: TT.r, hh: 0.02, pos: new V3(0, -0.02, 0), friction: 0.5 });
    for (const pg of TT_PEGS) {
      const g = PEG[pg.tier], c = this.colour(pg.tier), cap = pg.cap;
      const lx = Math.cos(pg.a) * pg.rr, lz = Math.sin(pg.a) * pg.rr;
      parts.push({ geom: new THREE.CylinderGeometry(g.r + 0.025, g.r + 0.03, 0.012, 18), color: c, pos: [lx, 0.004, lz] });
      parts.push({ geom: new THREE.CylinderGeometry(g.r, g.r, g.h, 16), color: cap ? p.gold : p.cream, pos: [lx, g.h / 2, lz] });
      for (const f of [0.35, 0.7]) parts.push({ geom: new THREE.CylinderGeometry(g.r + 0.001, g.r + 0.001, 0.012, 16), color: c, pos: [lx, g.h * f, lz] });
      shapes.push({ type: 'cyl', r: g.r, hh: g.h / 2, pos: new V3(lx, g.h / 2, lz) });
      let top;
      if (cap) {
        parts.push({ geom: new THREE.CylinderGeometry(cap, cap, 0.022, 24), color: p.gold, pos: [lx, g.h + 0.011, lz] });
        parts.push({ geom: new THREE.SphereGeometry(0.03, 12, 8), color: p.yellow, pos: [lx, g.h + 0.03, lz] });
        shapes.push({ type: 'cyl', r: cap, hh: 0.011, pos: new V3(lx, g.h + 0.011, lz) });
        top = g.h + 0.06;
      } else {
        parts.push({ geom: new THREE.SphereGeometry(g.r * 1.3, 12, 8), color: c, pos: [lx, g.h + g.r * 0.6, lz] });
        shapes.push({ type: 'ball', r: g.r * 1.3, pos: new V3(lx, g.h + g.r * 0.6, lz) });
        top = g.h + g.r * 1.9;
      }
      this.pegs.push({ tier: pg.tier, value: this.value(pg.tier), r: g.r, h: g.h, cap, local: new V3(lx, 0, lz), base: new V3(lx, TT.y, TT.z + lz), top: TT.y + top });
    }
    this.table = k.thing(merged(parts), this.game.material(0, 'vertex'), [0, TT.y, TT.z], shapes, { kind: 'kinematic', mat: 'wood' });
    this.spin(this.game.phys.time);
    this.onStep((dt, t) => this.spin(t + dt));
    // the stand under it: a pedestal and a skirt, a felt trough round the front
    k.cyl(0.08, 0.14, TT.y - 0.1, [0, (TT.y - 0.1) / 2 + 0.06, TT.z], p.trim, { seg: 16 });
    k.cyl(0.3, 0.34, 0.06, [0, 0.09, TT.z], p.wood, { seg: 24 });
    this.trough(-1.45, 0.82);
  }
  // turn the table to the angle for physics time t, and keep the pegs' positions up to date
  spin(t) {
    const a = TT.w * t, q = this.kit.quatWorld([0, -a, 0]);
    this.table.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    const rq = new Q().setFromAxisAngle(new V3(0, 1, 0), -a);
    for (const g of this.pegs) if (g.local) { const l = g.local.clone().applyQuaternion(rq); g.base.set(l.x, TT.y, TT.z + l.z); g.x = g.base.x; }
  }
  // where a turntable peg will be `dt` seconds from now (booth-local)
  pegAt(g, dt) {
    if (!g.local) return g.base.clone();
    const l = g.local.clone().applyAxisAngle(new V3(0, 1, 0), -TT.w * (this.game.phys.time + dt));
    return new V3(l.x, TT.y, TT.z + l.z);
  }

  // ---- 2: three rising shelves and a pedestal at the top
  buildShelves() {
    const k = this.kit, p = this.pal;
    const lean = [SHELF_LEAN, 0, 0];
    SHELVES.forEach((sh, i) => {
      const c = new V3(0, sh.y - 0.02, sh.z - sh.d / 2);
      k.box(BW, 0.04, sh.d, [c.x, c.y, c.z], i % 2 ? p.cloth2 : p.cloth1, { rot: lean });
      const col = k.colBox(BW, 0.04, sh.d, c, lean, 'wood');
      col.setFriction(0.15);
      // the riser under the front of each shelf, and a gold edge
      k.box(BW, sh.y - 0.04, 0.03, [0, (sh.y - 0.04) / 2, sh.z + 0.0], p.trim, { collide: true, mat: 'wood' });
      k.box(BW + 0.02, 0.014, 0.02, [0, sh.y - 0.005, sh.z + 0.01], p.gold);
      for (const x of sh.xs) this.peg(new V3(x, sh.y + (sh.d / 2) * Math.tan(SHELF_LEAN) * 0, sh.z - sh.d / 2), sh.tier);
    });
    // the pedestal at the top back
    const pd = PEDESTAL;
    k.cyl(0.13, 0.15, pd.y - 0.04, [0, (pd.y - 0.04) / 2 + 0.06, pd.z], p.trim, { collide: true, mat: 'wood', seg: 20 });
    k.cyl(0.16, 0.16, 0.04, [0, pd.y - 0.02, pd.z], p.gold, { collide: true, mat: 'wood', seg: 24 });
    this.peg(new V3(0, pd.y, pd.z), 'gold', LAYOUTS[2].goldCap);
    for (const s of [-1, 1]) k.box(0.05, 1.4, 0.05, [s * (BW / 2 + 0.03), 0.7, -2.0], p.post);
    this.trough(-1.38, 0.8);
  }

  makeItem(i) {
    const cols = [this.pal.red, this.pal.yellow, this.pal.blue, this.pal.green, this.pal.pink];
    const it = this.ring(R, TUBE, 0.05, cols[i % cols.length], { mat: 'rope', segments: 14, holdOffset: new V3(0, -0.01, -0.09), holdRot: [0, 0, 0] });
    // a rope ring: dull bounce, and it slides on the varnished board
    for (const c of it.body.userData.cols) { c.setFriction(0.3); c.setRestitution(0.15); c.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min); }
    return it;
  }

  setup() { this.ringers = new Map(); }
  tick() { }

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
    const thrown = this.items.filter(i => i.state === 'done' && i.counted);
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

  // Toss it flat and soft. Kids pick any peg; better players go for the dear pegs and the gold. On the turntable they
  // lead the peg by where it will be when the ring comes down (kids barely do).
  async bot(d, skill, rnd) {
    const gold = this.pegs.find(g => g.value === 'gold');
    while (this.state === 'play' && this.left > 0) {
      let g;
      const r = rnd();
      const pick = list => list[Math.floor(rnd() * list.length)];
      if (skill > 0.8) g = r < 0.6 ? gold : pick(this.pegs.filter(p => p.tier === 'red'));
      else if (skill > 0.45) g = r < 0.35 ? gold : pick(this.pegs.filter(p => p.tier !== 'gold'));
      else g = pick(this.pegs.filter(p => p.tier !== 'gold'));
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const side = this.side === -1 ? 'left' : 'right';
      // the throw leaves about 1.2 s from now (reach, pick up, wind up) and flies FLIGHT s
      const lead = (1.2 + PegHoopla.FLIGHT) * Math.min(1, skill * 1.05);
      const aim = this.pegAt(g, lead);
      await this.botThrow(d, this.kit.toWorld([aim.x, g.top + 0.01, aim.z]), { time: PegHoopla.FLIGHT, skill, rnd, side });
      await this.botWaitSettled(d);
    }
  }
}
PegHoopla.FLIGHT = 0.75;

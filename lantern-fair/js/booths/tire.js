// TIRE SWING TOSS: an old tire hangs from a wooden swing frame on ropes. Throw balls through the hole.
// Real-life trick: a swinging tire is fastest in the middle of its swing and slows to a stop at each end, so the easy
// moment is when it is about to turn round; aim where it will be, not where it is.
// The tire is a real moving body (driven like a pendulum), so a ball that clips the rubber bounces off or rattles through.
// Points: 22 a ball through the hole, 25 when it goes through without touching the rubber (a swish).
// ACE: all four balls through.
// Layouts: 0 Gentle Swing (one tire swaying side to side), 1 Two Tires (two tires, each on its own rhythm: pick your
// moment and your tire), 2 Turning Tire (one tire on a single rope slowly turning round: the hole is only open when it
// faces you).
import { THREE, V3, Q } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth, botNoise } from './base.js';
import { velForTime } from '../core/throw.js';

const PIVOT_Y = 2.62, BASE_Z = -3.1;
const TR = 0.261, TUBE = 0.076;                             // tire: centre-line radius, rubber thickness (hole 18.5 cm)
const BALL_R = 0.038;
const ROPE_TOP = 0.24;                                     // two ropes meet the bar this far either side of the pivot
const period = rope => 2 * Math.PI * Math.sqrt((rope + 0.03) / 9.81);   // a pendulum's own period
// each tire: pivot x, rope length, swing amplitude (rad), phase (0..1 of a period), turn (rad/s about the rope; 0 = none)
const LAYOUTS = [
  { name: 'Gentle Swing', tires: [{ x: 0, rope: 1.38, swing: 0.16, phase: 0 }] },
  { name: 'Two Tires', dz: -0.15, tires: [{ x: -0.5, rope: 1.38, swing: 0.13, phase: 0 }, { x: 0.5, rope: 1.12, swing: 0.13, phase: 0.5 }] },
  { name: 'Turning Tire', tires: [{ x: 0, rope: 1.3, swing: 0, phase: 0, turn: 2 * Math.PI / 8, single: true, tr: 0.2585 }] },
];

// ------------------------------------------------------------------ boardwalk dressing (round six detail pass)
// Static only, merged by the kit, never a collider: a carved marquee gate, rope and brass on the counter, a seaside
// diorama behind the targets. Copied per booth on purpose (one file per booth); each booth composes its own scene.
const fr = x => x - Math.floor(x);
const tint = (c, i, a = 0.07) => new THREE.Color(c).multiplyScalar(1 - a + 2 * a * fr(Math.sin(i * 12.9898 + 4.1) * 43758.5453));
// a carved, painted post: a plinth, brass bands, a turned capital and a gold finial
function carvedPost(k, p, x, z, h, i = 0) {
  k.box(0.2, 0.14, 0.2, [x, 0.07, z], tint(p.trim, i));
  k.box(0.16, 0.04, 0.16, [x, 0.16, z], p.gold);
  k.cyl(0.048, 0.06, h - 0.32, [x, 0.18 + (h - 0.32) / 2, z], tint(p.post, i), { seg: 10 });
  for (let j = 0; j < 4; j++) k.cyl(0.066, 0.066, 0.028, [x, 0.42 + j * (h - 0.75) / 3, z], j % 2 ? p.cloth1 : p.gold, { seg: 12 });
  k.lathe([[0.05, 0], [0.085, 0.04], [0.068, 0.08], [0.1, 0.12], [0.1, 0.15], [0.03, 0.17]], [x, h - 0.15, z], tint(p.trim, i + 3), { seg: 12 });
  k.sphere(0.045, [x, h + 0.06, z], p.gold, { seg: 10 });
  k.cone(0.016, 0.08, [x, h + 0.13, z], p.gold, { seg: 6 });
}
// a marquee gate: two carved posts, an arched sign board lined with bulbs, a striped valance and a brass star crest
function marqueeGate(k, p, { w, z, h = 2.35, rise = 0.24, seed = 0, valance = true }) {
  const hw = w / 2, n = 14, arc = x => h + rise * (1 - (x / hw) ** 2);
  for (const s of [-1, 1]) carvedPost(k, p, s * hw, z, h, seed + (s > 0 ? 1 : 0));
  for (let i = 0; i < n; i++) {
    const x0 = -hw + w * i / n, x1 = -hw + w * (i + 1) / n, y0 = arc(x0), y1 = arc(x1);
    const len = Math.hypot(x1 - x0, y1 - y0) * 1.02, a = Math.atan2(y1 - y0, x1 - x0), xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
    const nx = -Math.sin(a), ny = Math.cos(a);
    k.box(len, 0.15, 0.05, [xm, ym, z], tint(p.wall, i + seed), { rot: [0, 0, a], ground: false });
    k.box(len, 0.028, 0.065, [xm + nx * 0.085, ym + ny * 0.085, z], p.cloth1, { rot: [0, 0, a], ground: false });
    k.box(len, 0.028, 0.065, [xm - nx * 0.085, ym - ny * 0.085, z], p.trim, { rot: [0, 0, a], ground: false });
    k.sphere(0.022, [xm, ym, z + 0.035], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    if (valance) {
      k.box(len * 0.99, 0.15, 0.012, [xm - nx * 0.17, ym - ny * 0.17, z + 0.012], i % 2 ? p.cloth1 : p.cloth2, { rot: [0, 0, a], ground: false });
      k.cyl(len / 2, len / 2, 0.012, [xm - nx * 0.245, ym - ny * 0.245, z + 0.012], i % 2 ? p.cloth1 : p.cloth2, { rot: [Math.PI / 2, 0, 0], seg: 10, ground: false });
    }
  }
  // the crest: a brass medallion with a painted ring and a star of rays, a warm bulb in the middle
  const cy = arc(0) + 0.16;
  k.cyl(0.17, 0.17, 0.035, [0, cy, z + 0.01], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false });
  k.cyl(0.13, 0.13, 0.04, [0, cy, z + 0.012], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false });
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, l = i % 2 ? 0.07 : 0.11; k.box(0.022, l, 0.012, [Math.sin(a) * l / 2, cy + Math.cos(a) * l / 2, z + 0.036], i % 2 ? p.cream : p.gold, { rot: [0, 0, -a], ground: false }); }
  k.sphere(0.03, [0, cy, z + 0.04], p.bulb2, { glow: true, seg: 8 });
  return cy;
}
// rope and brass along the counter: a rope rail on the front edge, brass corners, gold diamonds, marquee bulbs below
function counterTrim(k, p, W, seed = 0) {
  k.cyl(0.014, 0.014, W - 0.1, [0, 0.905, -0.435], tint(p.sand ?? p.cream, seed), { rot: [0, 0, Math.PI / 2], seg: 6 });
  for (let i = 0; i < Math.floor((W - 0.1) / 0.08); i++) k.box(0.006, 0.03, 0.03, [-(W - 0.1) / 2 + 0.04 + i * 0.08, 0.905, -0.435], tint(p.wood, i), { rot: [0.6, 0, 0], ground: false });
  for (const s of [-1, 1]) { k.box(0.07, 0.075, 0.07, [s * (W / 2 - 0.01), 0.96, -0.44], p.gold); k.sphere(0.022, [s * (W / 2 - 0.01), 1.015, -0.44], p.gold, { seg: 8 }); }
  const sw = (W - 0.3) / 6;
  for (let i = 1; i < 6; i++) k.box(0.07, 0.07, 0.012, [-(W - 0.3) / 2 + sw * i, 0.45, -0.442], p.gold, { rot: [0, 0, Math.PI / 4] });
  for (let i = 0; i <= Math.round((W - 0.3) / 0.32); i++) k.sphere(0.016, [-(W - 0.3) / 2 + i * (W - 0.3) / Math.round((W - 0.3) / 0.32), 0.78, -0.438], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 5 });
}
// a lighthouse: banded tower, gallery, glowing lamp, red cap
function lighthouse(k, p, x, z, h = 2.6, s = 1) {
  k.cyl(0.26 * s, 0.3 * s, 0.14, [x, 0.07, z], p.stone ?? p.metal, { seg: 12 });
  const bands = 5;
  for (let i = 0; i < bands; i++) { const r0 = (0.22 - i * 0.022) * s, r1 = (0.22 - (i + 1) * 0.022) * s, bh = (h - 0.6) / bands; k.cyl(r1, r0, bh, [x, 0.14 + bh * (i + 0.5), z], i % 2 ? p.cloth1 : p.white, { seg: 14 }); }
  const top = 0.14 + h - 0.6;
  k.cyl(0.17 * s, 0.17 * s, 0.03, [x, top + 0.015, z], p.dark, { seg: 14 });
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; k.box(0.008, 0.09, 0.008, [x + Math.cos(a) * 0.16 * s, top + 0.07, z + Math.sin(a) * 0.16 * s], p.dark); }
  k.cyl(0.165 * s, 0.165 * s, 0.01, [x, top + 0.115, z], p.dark, { seg: 14 });
  k.cyl(0.09 * s, 0.09 * s, 0.22, [x, top + 0.14, z], p.bulb2, { glow: true, seg: 10 });
  k.cone(0.13 * s, 0.2, [x, top + 0.35, z], p.cloth1, { seg: 12 });
  k.sphere(0.025, [x, top + 0.47, z], p.gold, { seg: 6 });
}
// a palm: a leaning ringed trunk and drooping fronds
function palm(k, p, x, z, h = 2.4, lean = 0.2, seed = 0) {
  const segs = 7;
  for (let i = 0; i < segs; i++) { const t = (i + 0.5) / segs; k.cyl(0.05, 0.06, h / segs * 1.05, [x + Math.sin(t * 1.4) * lean * t * h * 0.5, t * h, z], tint(p.wood, i + seed, 0.1), { rot: [0, 0, -lean * t], seg: 7 }); }
  const tx = x + Math.sin(1.4) * lean * h * 0.5, ty = h;
  for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7 + seed; k.box(0.55, 0.012, 0.13, [tx + Math.cos(a) * 0.25, ty - 0.06, z + Math.sin(a) * 0.25], tint(p.green, i + seed, 0.12), { rot: [0, -a, -0.45], ground: false }); }
  for (let i = 0; i < 3; i++) k.sphere(0.04, [tx + Math.cos(i * 2.1) * 0.05, ty - 0.08, z + Math.sin(i * 2.1) * 0.05], p.wood, { seg: 6 });
}
// a flat painted cloud of overlapping puffs
function cloud(k, p, x, y, z, s = 1, seed = 0) {
  for (let i = 0; i < 4; i++) k.sphere((0.22 - Math.abs(i - 1.5) * 0.05) * s, [x + (i - 1.5) * 0.2 * s, y + (i % 2) * 0.05 * s, z], tint(p.white, i + seed, 0.03), { scale: [1, 0.72, 0.35], seg: 10, ground: false, shade: 0 });
}
// the sea, seen past the back of the booth: a painted water flat with wave lines, a sail boat, gulls
function seaFlat(k, p, w, z, seed = 0) {
  const water = new THREE.Color(p.blue).lerp(new THREE.Color(p.teal), 0.35);
  k.box(w, 0.7, 0.03, [0, 1.15, z], water, { ground: false, shade: 0 });
  k.box(w, 0.05, 0.035, [0, 1.52, z], new THREE.Color(water).lerp(new THREE.Color(p.white), 0.45), { ground: false, shade: 0 });
  for (let i = 0; i < 9; i++) k.box(0.3 + fr(i * 0.37 + seed) * 0.3, 0.012, 0.035, [-w / 2 + 0.3 + fr(i * 0.618 + seed * 0.3) * (w - 0.6), 1.1 + (i % 4) * 0.09, z + 0.005], new THREE.Color(water).lerp(new THREE.Color(p.white), 0.55), { ground: false, shade: 0 });
  const bx = (fr(seed * 0.71) - 0.5) * w * 0.6;
  k.box(0.32, 0.06, 0.04, [bx, 1.42, z + 0.03], p.white, { ground: false });
  k.cone(0.13, 0.36, [bx + 0.02, 1.63, z + 0.035], p.cream, { seg: 3, scale: [1, 1, 0.12], ground: false });
  k.cone(0.07, 0.2, [bx - 0.1, 1.55, z + 0.035], p.cloth1, { seg: 3, scale: [1, 1, 0.12], ground: false });
  for (let i = 0; i < 2; i++) for (const s of [-1, 1]) k.box(0.09, 0.012, 0.01, [bx + 0.6 + i * 0.35 + s * 0.04, 2.25 + i * 0.2 + 0.015, z + 0.1], p.dark, { rot: [0, 0, s * 0.35], ground: false });
}

export default class TireSwing extends Booth {
  static info = {
    id: 'tire', name: 'Tire Swing Toss', icon: 'tire',
    how: 'Throw through the swinging tire. Lead it.', ace: 'All four balls through the tire',
    items: 4, shell: { w: 3.0, d: 4.6 },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const PIVOT_Z = this.pz = BASE_Z + (L.dz || 0);   // some layouts hang the frame a little further back
    // the swing frame: two A-frames and a top bar
    for (const s of [-1, 1]) {
      for (const dz of [-0.35, 0.35]) k.box(0.08, 2.75, 0.08, [s * 1.12, 1.36, PIVOT_Z + dz], p.post, { rot: [dz > 0 ? -0.13 : 0.13, 0, 0], collide: true, mat: 'wood' });
      k.box(0.1, 0.06, 0.6, [s * 1.12, 0.9, PIVOT_Z], p.wood, { collide: false });
    }
    k.cyl(0.055, 0.055, 2.4, [0, PIVOT_Y + 0.05, PIVOT_Z], p.trim, { rot: [0, 0, Math.PI / 2], collide: true, mat: 'wood', seg: 12 });
    // a soft backstop curtain with a target painted on it, and a catch trough
    k.box(2.6, 2.0, 0.05, [0, 1.15, -4.3], p.cloth2, { collide: true, mat: 'cloth' });
    k.stripes(2.5, 0.5, 0.01, 9, [0, 2.0, -4.27], [p.cloth1, p.cloth2]);
    for (const s of [-1, 1]) k.box(0.08, 2.2, 0.08, [s * 1.34, 1.1, -4.3], p.post, { collide: true, mat: 'wood' });
    for (const t of L.tires) {
      k.cyl(0.42, 0.42, 0.01, [t.x, PIVOT_Y - t.rope, -4.27], p.blue, { rot: [Math.PI / 2, 0, 0], seg: 28 });
      k.cyl(0.26, 0.26, 0.012, [t.x, PIVOT_Y - t.rope, -4.265], p.yellow, { rot: [Math.PI / 2, 0, 0], seg: 24 });
    }
    // the catch trough: a low wooden box the balls drop into
    k.box(2.4, 0.03, 0.5, [0, 0.115, -4.05], p.dark, { collide: true, mat: 'cloth' });
    k.box(2.4, 0.2, 0.04, [0, 0.2, -3.8], p.wood, { collide: true, mat: 'wood' });
    for (const s of [-1, 1]) k.box(0.04, 0.2, 0.5, [s * 1.2, 0.2, -4.05], p.wood, { collide: true, mat: 'wood' });
    // grass tufts under the swing, a lamp on each frame
    for (let i = 0; i < 7; i++) k.cone(0.05, 0.14, [-0.9 + i * 0.3, 0.17, PIVOT_Z + 0.2 * ((i % 3) - 1)], p.green, { seg: 5 });
    for (const s of [-1, 1]) k.sphere(0.045, [s * 1.12, 2.78, PIVOT_Z], p.bulb, { glow: true, seg: 8 });

    // the tires: dark rubber with painted gold stripes round the tread and on both faces
    const rg = new THREE.CylinderGeometry(0.012, 0.012, 1, 6); rg.translate(0, 0.5, 0);
    const rm = this.game.material(p.cream, 'matte');
    this.tires = L.tires.map((spec, i) => {
      const t = { ...spec, P: period(spec.rope), t0: 0 };
      for (const s of t.single ? [0] : [-1, 1]) k.torus(0.06, 0.012, [t.x + s * ROPE_TOP, PIVOT_Y + 0.05, PIVOT_Z], p.metal, { rot: [0, Math.PI / 2, 0], seg: 12 });
      const R = t.tr = t.tr || TR;
      const face = s => { const g = new THREE.TorusGeometry(R, TUBE * 0.16, 6, 40); g.translate(0, 0, s * TUBE * 0.86); return g; };
      const band = new THREE.TorusGeometry(R, TUBE * 1.012, 6, 32); band.scale(1, 1, 0.35);
      const stripe = i ? p.accent : p.gold;
      // tread lugs round the outside and a pale sidewall ring on each face (looks only: the colliders are the capsules below)
      const lugs = [...Array(22)].map((_, j) => { const a = (j + 0.5) / 22 * Math.PI * 2, r = R + TUBE * 0.93; return { geom: new THREE.BoxGeometry(0.03, 0.022, TUBE * 1.5), color: tint(p.dark, j, 0.12), pos: [Math.cos(a) * r, Math.sin(a) * r, 0], rot: [0, 0, a] }; });
      const wall = s => { const g = new THREE.TorusGeometry(R + TUBE * 0.45, TUBE * 0.1, 4, 36); g.translate(0, 0, s * TUBE * 0.78); return g; };
      const geo = merged([{ geom: new THREE.TorusGeometry(R, TUBE, 12, 32), color: p.dark }, { geom: band, color: stripe }, { geom: face(1), color: stripe }, { geom: face(-1), color: stripe },
        { geom: wall(1), color: p.cream }, { geom: wall(-1), color: p.cream }, ...lugs]);
      const shapes = [], n = 16, seg = 2 * Math.PI * R / n;
      for (let j = 0; j < n; j++) {
        const a = (j + 0.5) / n * Math.PI * 2;
        shapes.push({ type: 'capsule', r: TUBE, hh: seg / 2, pos: new V3(Math.cos(a) * R, Math.sin(a) * R, 0), quat: new Q().setFromAxisAngle(new V3(0, 0, 1), a) });
      }
      t.thing = this.kit.thing(geo, this.game.material(0, 'vertex'), this.poseAt(t, 0).p.toArray(), shapes, { kind: 'kinematic', mat: 'rubber' });
      // ropes: thin pieces from the bar to the tire's top, redrawn every step
      t.ropes = (t.single ? [0] : [-1, 1]).map(() => { const m = new THREE.Mesh(rg, rm); this.game.scene.add(m); return m; });
      this.place(t, 0, true);
      this.drawRopes(t);
      return t;
    });

    this.balls = [];
    this.onStep((dt) => this.step(dt));
    this.dress();
  }

  // ---- the look (static, no colliders): a marquee gate, the swing frame's trim, the curtain's grommets, and past the
  // back a beach: dunes with sea oats, two palms, a lighthouse, the sea with a sail boat, clouds
  dress() {
    const k = this.kit, p = this.pal, pz = this.pz;
    marqueeGate(k, p, { w: 2.62, z: -1.35, seed: 3 });
    counterTrim(k, p, 3.0, 3);
    // swing frame: brass end caps, rope wraps on the legs, feet, a crest on the bar
    for (const s of [-1, 1]) {
      k.cyl(0.065, 0.065, 0.05, [s * 1.2, PIVOT_Y + 0.05, pz], p.gold, { rot: [0, 0, Math.PI / 2], seg: 12 });
      k.sphere(0.04, [s * 1.25, PIVOT_Y + 0.05, pz], p.gold, { seg: 8 });
      for (const dz of [-1, 1]) { k.box(0.13, 0.05, 0.13, [s * 1.12, 0.14, pz + dz * 0.52], p.trim); k.cyl(0.056, 0.056, 0.1, [s * 1.12, 1.75, pz + dz * 0.22], tint(p.sand, s + dz), { rot: [dz * -0.13, 0, 0], seg: 8 }); }
      k.cyl(0.03, 0.04, 0.12, [s * 1.12, 2.9, pz], p.dark, { seg: 8 });
    }
    k.cyl(0.07, 0.07, 0.025, [0, PIVOT_Y + 0.2, pz + 0.04], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18 });
    k.cyl(0.05, 0.05, 0.03, [0, PIVOT_Y + 0.2, pz + 0.045], p.cloth1, { rot: [Math.PI / 2, 0, 0], seg: 18 });
    k.box(0.02, 0.08, 0.04, [0, PIVOT_Y + 0.13, pz], p.trim);
    // the curtain: brass grommets and rope ties
    for (let i = 0; i < 9; i++) k.torus(0.018, 0.006, [-1.2 + i * 0.3, 2.1, -4.27], p.gold, { seg: 10, tseg: 4 });
    for (const s of [-1, 1]) { k.cyl(0.012, 0.012, 0.16, [s * 1.26, 1.9, -4.28], tint(p.sand, s), { rot: [0, 0, Math.PI / 2], seg: 5 }); k.sphere(0.03, [s * 1.34, 2.24, -4.3], p.gold, { seg: 8 }); }
    // the beach past the back
    seaFlat(k, p, 3.8, -6.0, 2);
    for (const [x, z, r] of [[-1.1, -5.0, 0.55], [0.2, -5.15, 0.7], [1.25, -4.95, 0.45], [-0.4, -5.45, 0.5]]) k.sphere(r, [x, 0.78, z], tint(p.sand, x * 7), { scale: [1.5, 0.62, 0.8], seg: 14, shade: 0.1 });
    for (let i = 0; i < 12; i++) { const x = -1.5 + i * 0.27, z = -4.9 - (i % 3) * 0.15; k.cone(0.03, 0.28 + (i % 4) * 0.05, [x, 1.13, z], tint(p.green, i, 0.15), { seg: 4, rot: [0, 0, ((i % 5) - 2) * 0.12] }); }
    palm(k, p, -1.45, -5.05, 2.7, 0.35, 1);
    palm(k, p, -0.85, -5.5, 2.2, -0.25, 4);
    lighthouse(k, p, 1.3, -5.4, 3.1);
    cloud(k, p, -0.4, 3.05, -6.1, 1.1, 1);
    cloud(k, p, 1.0, 2.8, -6.1, 0.8, 5);
  }

  // where tire t is at swing time s (booth-local centre, a quaternion in the booth's frame)
  poseAt(t, s) {
    const a = t.swing * Math.sin(2 * Math.PI * (s / t.P + t.phase));
    const p = new V3(t.x + Math.sin(a) * t.rope, PIVOT_Y - Math.cos(a) * t.rope, this.pz);
    const q = new Q().setFromAxisAngle(new V3(0, 0, 1), a);
    if (t.turn) q.premultiply(new Q().setFromAxisAngle(new V3(0, 1, 0), t.turn * s));
    return { p, a, q };
  }
  holeWorld(t, s) { return this.kit.toWorld(this.poseAt(t, s).p); }
  swingTime(t) { return this.game.phys.time - t.t0; }

  place(t, s, teleport = false) {
    const { p, a, q } = this.poseAt(t, s);
    const w = this.kit.toWorld(p), qw = this.kit.quatWorld([0, 0, 0]).multiply(q);
    const b = t.thing.body;
    if (teleport) { b.setTranslation({ x: w.x, y: w.y, z: w.z }, true); b.setRotation({ x: qw.x, y: qw.y, z: qw.z, w: qw.w }, true); t.thing.obj.position.copy(w); t.thing.obj.quaternion.copy(qw); }
    else { b.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z }); b.setNextKinematicRotation({ x: qw.x, y: qw.y, z: qw.z, w: qw.w }); }
    t.pose = { p, a, q, w, qw };
  }

  makeItem(i) {
    const cols = [this.pal.red, this.pal.blue, this.pal.yellow, this.pal.green];
    const it = this.ball(BALL_R, 0.15, cols[i % 4]);
    it.through = false; it.touched = false;
    this.balls.push(it);
    return it;
  }

  setup() {
    // every player gets the same swing: it starts from the middle
    for (const t of this.tires) { t.t0 = this.game.phys.time; this.place(t, 0, true); }
    this.passes = 0; this.clean = 0; this.marks = [];
    for (const b of this.balls) { b.through = false; b.touched = false; }
  }

  // ------------------------------------------------------------------ the swing and the hole (120 Hz)
  step(dt) {
    for (const t of this.tires) {
      const prev = t.pose;
      this.place(t, this.swingTime(t) + dt);
      if (this._near !== false) this.drawRopes(t);   // here, not in tick(): the tires swing even while nobody is playing
      // a ball through the hole: its path crosses the tire's plane inside the hole (in the tire's own frame, either way)
      const inv = t.pose.qw.clone().invert(), invPrev = prev.qw.clone().invert();
      for (const it of this.balls) {
        if (it.state !== 'flying') continue;
        if (t === this.tires[0]) this.grass(it, dt);
        if (it.through) continue;
        const pt = it.body.translation(), lv = it.body.linvel();
        const p0 = new V3(pt.x, pt.y, pt.z), p1 = p0.clone().add(new V3(lv.x, lv.y, lv.z).multiplyScalar(dt));
        const a = p0.clone().sub(prev.w).applyQuaternion(invPrev), b = p1.clone().sub(t.pose.w).applyQuaternion(inv);
        // brushing the rubber?
        if (Math.hypot(Math.hypot(b.x, b.y) - t.tr, b.z) < TUBE + BALL_R + 0.004) it.touched = true;
        if (a.z * b.z > 0 || a.z === b.z) continue;
        const f = a.z / (a.z - b.z), x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
        if (Math.hypot(x, y) > t.tr - TUBE || Math.abs(a.z - b.z) > 0.3) continue;
        it.through = true;
        this.passes++;
        const clean = !it.touched;
        if (clean) this.clean++;
        const at = t.pose.w.clone().add(new V3(0, t.tr + 0.3, 0));
        this.award(clean ? 25 : 22, clean ? 'swish!' : 'through!', at);
        this.game.audio?.play(clean ? 'bell' : 'ding', { pos: t.pose.w });
        this.game.fx?.burst?.('sparkle', t.pose.w, this.pal.gold);
        if (this.passes === this.info.items) this.makeAce(at.clone().add(new V3(0, 0.2, 0)));
      }
    }
  }

  // balls that reach the ground stop quickly (grass under the swing, cloth in the trough)
  grass(it, dt) {
    if (this.kit.toLocal(it.position).y > 0.1 + BALL_R + 0.12) return;
    const k = Math.max(0, 1 - 4 * dt), v = it.body.linvel(), w = it.body.angvel();
    it.body.setLinvel({ x: v.x * k, y: v.y, z: v.z * k }, true);
    it.body.setAngvel({ x: w.x * k, y: w.y * k, z: w.z * k }, true);
  }

  // ropes follow the tire
  drawRopes(t) {
    const { p, q } = t.pose;
    t.ropes.forEach((m, i) => {
      const s = t.single ? 0 : (i ? 1 : -1);
      const top = this.kit.toWorld([t.x + s * ROPE_TOP, PIVOT_Y + 0.05, this.pz]);
      const att = this.kit.toWorld(new V3(s * 0.12, t.tr + TUBE * 0.6, 0).applyQuaternion(q).add(p));
      const d = top.clone().sub(att), L = d.length();
      m.position.copy(att); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.divideScalar(L)); m.scale.set(1, L, 1);
    });
  }

  afterThrow(it) {
    this.marks.push(it.through ? (it.touched ? 'in' : 'swish') : 'miss');
    this.detail = `${this.passes} of 4 through` + (this.clean ? ` (${this.clean} swish)` : '');
    if (!it.through) this.game.fx?.say?.(['Nearly!', 'Lead it a little', 'Off the rubber!'][this.marks.length % 3], this.kit.toWorld([0, 1.9, this.pz]));
  }

  // where the holes will be about half a second from now (a ball takes about that long to get there)
  aimTargets() { return this.tires.map(t => this.holeWorld(t, this.swingTime(t) + 0.5)); }

  // A scripted thrower: waits for a good moment, then leads the tire so the ball arrives where the hole will be.
  // Swinging tires: better players wait for one to slow at the end of its swing (with two, whichever comes first).
  // The turning tire: everyone waits until it will face them. Otherwise small children throw whenever. Timing and aim errors shrink with skill.
  async bot(d, skill, rnd) {
    const sx = this.side || 1, side = sx === -1 ? 'left' : 'right', h = d.hand(side);
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    const FLIGHT = 0.55, DUR = 0.3, LATE = 0.012;
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const ready = this.kit.toWorld([0.18 * sx, 1.4, this.line - 0.12]);
      await d.grab(side, it, ready);
      const lead = DUR + LATE + 1 / 72;
      let t = this.tires[Math.floor(rnd() * this.tires.length)], wait = 0.15 + rnd() * 0.2;
      if (skill > 0.45 || this.tires.some(tt => tt.turn)) {   // a turning tire shows everyone when to throw
        // the next good moment for each tire; take the soonest
        let best = null;
        for (const tt of this.tires) {
          const now = this.swingTime(tt) + lead + FLIGHT;
          let w;
          if (tt.turn) { const half = Math.PI / tt.turn; w = ((half - (now % half)) % half + half) % half; }   // faces us every half turn
          else { const hp = tt.P / 2, at = (((now / tt.P + tt.phase) * tt.P) % hp + hp) % hp; w = ((tt.P / 4 - at) % hp + hp) % hp; }
          if (!best || w < best.w) best = { t: tt, w };
        }
        t = best.t; wait = best.w;
      }
      if (wait > 0.02) await d.wait(side, wait);
      const err = g() * (0.02 + (1 - skill) * 0.1);          // timing error (s)
      const target = this.holeWorld(t, this.swingTime(t) + lead + FLIGHT + err);
      const p = h.holdPoint().clone();
      const v = botNoise(velForTime(p, target, FLIGHT), skill, rnd);
      await d.throwVel(side, v, { late: LATE, dur: DUR });
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.0, this.line]), 0.2);
      await this.botWaitSettled(d);
    }
  }
}

// HORSESHOES: pitch four iron shoes underhand at a stake in a sand pit.
// Real-life trick: open end first. A shoe that arrives with its open end facing the stake can wrap round it; one that
// arrives toe first just knocks against it. That's why pitchers use a flip or a turn so the shoe opens toward the stake as
// it comes down, and why the real stake leans 3 inches toward you (12 degrees here): it catches the heels of a low shoe.
// Hold the shoe by its toe, heels pointing at the stake, and toss it flat and soft: the sand stops it dead where it lands.
// Sizes: the shoe is 4/5 of a real one (14 cm wide, 7 cm opening), the stake is a real 1 inch iron, and the long pitch is
// 6.5 m from the middle line (the real 40 ft and 30 ft pitches, scaled about 0.6 to fit a booth).
// Points, in the spirit of the real rules: a RINGER (the stake inside the shoe, past a straightedge across its heels);
// a LEANER (resting against the stake) 25; CLOSE (within a shoe length, the real 6 inch rule stretched for VR) 22;
// NEAR (inside the painted ring, 45 cm) 14; anywhere in the sand 7. Four shoes a turn (two real innings).
// Layouts (a new one each round, like the holes of a course):
//   0 Long Pitch:  one stake, far away. ACE: a ringer.
//   1 Two Stakes:  a plain stake close by (a ringer there is worth 35) and a gilded stake further back. ACE: a ringer
//                  on the gold stake.
//   2 Stubby Peg:  a short pitch at a low stake: no tall shaft to catch the heels, the shoe has to land round it.
//                  ACE: a ringer.
import { THREE, RAPIER, V3, Q } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth, botNoise } from './base.js';
import { velForTime } from '../core/throw.js';

const G0 = 0.1;                                  // floor top (lane shell)
const STAKE_LEAN = 12 * Math.PI / 180, SAND_Y = G0 + 0.03;
const RC = 0.057, TUBE = 0.011, ARC = 145.5 * Math.PI / 180;   // shoe centreline radius, bar radius, half the arc
const SEGS = 10, SHOE_MASS = 0.8;
const PTS = { leaner: 25, close: 22, near: 14, sand: 7 };
const CLOSE = 0.16, NEAR = 0.45;                 // a shoe's length; the painted outer ring
// each stake stands in its own pit: x, z of the stake; pit size; stake height and radius; gold = a ringer here is the ACE.
// near: the shorter pitches pay a little less for close shoes (the leaner, close, near and sand points times this)
const LAYOUTS = [
  { name: 'Long Pitch', stakes: [{ x: 0, z: -5.9, pw: 0.95, pl: 1.7, h: 0.3, r: 0.0127, gold: true }] },
  { name: 'Two Stakes', near: 0.9, stakes: [
    { x: -0.34, z: -3.9, pw: 0.78, pl: 1.3, h: 0.3, r: 0.0127, ringer: 35 },
    { x: 0.34, z: -5.6, pw: 0.78, pl: 1.4, h: 0.3, r: 0.0127, gold: true }] },
  { name: 'Stubby Peg', near: 0.82, stakes: [{ x: 0, z: -3.7, pw: 0.95, pl: 1.5, h: 0.14, r: 0.0127, gold: true }] },
];

// a point on the shoe's centreline at angle a (0 = the toe, toward +z; the open heels face -z)
const shoePt = a => new V3(RC * Math.sin(a), 0, RC * Math.cos(a));
const STAKE_DIR = new V3(0, Math.cos(STAKE_LEAN), Math.sin(STAKE_LEAN));   // leaning its top toward the pitcher (+z)

export default class Horseshoes extends Booth {
  static info = {
    id: 'horseshoes', name: 'Horseshoes', icon: 'horseshoe',
    how: 'Toss the shoe underhand, open end first, round the stake.', ace: 'A ringer (on the gold stake)',
    items: 4, shell: { lane: true, w: 1.8, d: 7.6, counter: false },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
    settleMax: 6, wrap: 1.0,
  };

  get layout() { return LAYOUTS[this.variant] || LAYOUTS[0]; }

  build() {
    const k = this.kit, p = this.pal;
    this.stakes = this.layout.stakes.map(st => {
      const base = new V3(st.x, SAND_Y, st.z), top = base.clone().addScaledVector(STAKE_DIR, st.h);
      return { ...st, base, top };
    });
    let back = 0;
    for (const st of this.stakes) {
      const { x, z, pw, pl } = st;
      back = Math.min(back, z - pl / 2);
      // ---- the pit: a wooden frame round a bed of sand (dead: a shoe stops where it lands)
      for (const s of [-1, 1]) k.box(0.06, 0.08, pl + 0.12, [x + s * (pw / 2 + 0.03), G0 + 0.04, z], p.wood, { collide: true, mat: 'wood' });
      for (const s of [-1, 1]) k.box(pw + 0.12, 0.08, 0.06, [x, G0 + 0.04, z + s * (pl / 2 + 0.03)], p.wood, { collide: true, mat: 'wood' });
      k.box(pw, 0.03, pl, [x, G0 + 0.015, z], p.cream);
      const sand = k.colBox(pw, 0.1, pl, [x, SAND_Y - 0.05, z], null, 'ground');
      sand.setRestitution(0); sand.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min);
      sand.setFriction(0.75); sand.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Max);
      // raked lines in the sand, and painted rings round the stake (the "near" and "close" zones)
      for (let i = -3; i <= 3; i++) if (i) k.box(0.006, 0.002, pl - 0.1, [x + i * pw / 8, SAND_Y + 0.0005, z], p.wood);
      const nr = Math.min(NEAR, pw / 2 - 0.02);
      k.cyl(nr, nr, 0.002, [x, SAND_Y + 0.0008, z], p.yellow, { seg: 40 });
      k.cyl(CLOSE, CLOSE, 0.002, [x, SAND_Y + 0.0012, z], p.cream, { seg: 32 });
      k.torus(nr, 0.006, [x, SAND_Y + 0.002, z], p.white, { rot: [Math.PI / 2, 0, 0], seg: 40 });
      k.torus(CLOSE, 0.005, [x, SAND_Y + 0.002, z], p.white, { rot: [Math.PI / 2, 0, 0], seg: 32 });
      // ---- the stake: iron, leaning toward you, with a painted band (the gold stake is gilded)
      const metal = st.gold && this.stakes.length > 1 ? p.gold : p.metal;
      const sm = st.base.clone().lerp(st.top, 0.5).addScaledVector(STAKE_DIR, -0.04);
      k.cyl(st.r, st.r, st.h + 0.08, [sm.x, sm.y, sm.z], metal, { rot: [STAKE_LEAN, 0, 0], collide: true, mat: 'metal', seg: 12 });
      const band = st.base.clone().addScaledVector(STAKE_DIR, st.h * 0.85);
      k.cyl(st.r + 0.001, st.r + 0.001, Math.min(0.025, st.h * 0.2), [band.x, band.y, band.z], st.gold ? p.red : p.blue, { rot: [STAKE_LEAN, 0, 0], seg: 12 });
      k.sphere(st.r, [st.top.x, st.top.y, st.top.z], metal, { seg: 10 });
      if (st.gold && this.stakes.length > 1) k.sphere(0.03, [st.top.x, st.top.y + 0.18, st.top.z], p.gold, { glow: true, seg: 8 });
    }
    // ---- the backstop behind the pits, painted like a barn board, with a horseshoe hung for luck
    const bz = back - 0.35, bw = 1.55;
    k.box(bw, 0.55, 0.05, [0, G0 + 0.275, bz], p.cloth1, { collide: true, mat: 'wood' });
    k.stripes(bw - 0.1, 0.45, 0.012, 7, [0, G0 + 0.3, bz + 0.03], [p.cloth1, p.cloth2]);
    k.box(bw + 0.06, 0.05, 0.08, [0, G0 + 0.575, bz], p.trim);
    for (const s of [-1, 1]) k.box(0.08, 0.7, 0.08, [s * (bw / 2 + 0.04), G0 + 0.35, bz], p.post);
    k.torus(0.07, 0.014, [0, G0 + 0.8, bz], p.gold, { arc: Math.PI * 1.45, rot: [0, 0, Math.PI * 0.775], seg: 16 });
    for (let i = 0; i < 5; i++) k.sphere(0.02, [-(bw / 2) + i * bw / 4, G0 + 0.62, bz + 0.05], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    // low side boards from the first pit to the backstop so a wild shoe stays near
    const front = Math.max(...this.stakes.map(st => st.z + st.pl / 2)) + 0.3;
    for (const s of [-1, 1]) k.box(0.05, 0.25, front - bz, [s * 0.83, G0 + 0.125, (front + bz) / 2], p.trim, { collide: true, mat: 'wood' });
    // a foul-line board in front of you
    k.box(1.0, 0.025, 0.06, [0, 0.07, -0.42], p.red);
    this.buildRanch(bz, front);
  }

  // ---- round six (looks only, no colliders): a seaside ranch behind the backstop, a carved ranch gate over the pitch,
  // rope rails along the lane, and a lucky gold shoe on the gate
  buildRanch(bz, front) {
    const k = this.kit, p = this.pal, C = c => new THREE.Color(c), tint = (c, i) => C(c).multiplyScalar(0.9 + (Math.abs(Math.round(i * 37)) % 10) / 70);
    const z0 = bz - 0.45;
    // dunes with beach grass, then a strip of sea and a far breakwater
    for (const [x, z, r] of [[-1.0, z0 - 0.3, 0.45], [1.0, z0 - 0.2, 0.42], [-0.4, z0 - 1.5, 0.6], [0.6, z0 - 1.3, 0.55], [-0.95, z0 - 1.6, 0.4]])
      k.sphere(r, [x, G0 - 0.02, z], tint(p.sand, x * 10), { scale: [1.5, 0.3, 1], seg: 14, shade: 0.08 });
    for (let i = 0; i < 26; i++) {
      const x = -1.4 + (i * 0.73) % 2.8, z = z0 - 0.2 - ((i * 0.41) % 1.6), h = 0.18 + (i % 4) * 0.05;
      if (Math.abs(x) < 0.95 && z > z0 - 0.9) continue;
      k.cone(0.012, h, [x, G0 + 0.12 + h / 2, z], tint(p.green, i), { rot: [((i % 3) - 1) * 0.25, 0, ((i % 5) - 2) * 0.12], seg: 4 });
    }
    k.box(2.9, 0.02, 1.6, [0, G0 - 0.04, z0 - 2.9], p.blue, { ground: false, shade: 0 });
    for (let i = 0; i < 5; i++) k.box(0.3 + (i % 3) * 0.08, 0.012, 0.03, [-1.15 + i * 0.58, G0 - 0.02, z0 - 2.4 - (i % 3) * 0.35], p.white, { ground: false });
    for (let i = 0; i < 6; i++) k.sphere(0.14 + (i % 3) * 0.04, [-1.3 + i * 0.52, G0 + 0.02, z0 - 3.6], tint(p.stone, i), { scale: [1.3, 0.7, 1], seg: 8 });
    // the barn: board-and-batten front, white trim, X-braced doors, a hay loft with a lantern, a gable roof
    const bw = 2.1, bh = 1.45, bzz = z0 - 0.15;
    for (let i = 0; i < 12; i++) k.box(bw / 12 * 0.98, bh, 0.06, [-bw / 2 + bw / 12 * (i + 0.5), G0 + bh / 2, bzz], tint(p.red, i), { shade: 0.15 });
    for (let i = 1; i < 12; i++) k.box(0.02, bh, 0.02, [-bw / 2 + bw / 12 * i, G0 + bh / 2, bzz + 0.04], C(p.red).multiplyScalar(0.75));
    for (const s of [-1, 1]) k.box(0.07, bh + 0.04, 0.05, [s * bw / 2, G0 + bh / 2, bzz + 0.04], p.white);
    k.box(bw + 0.1, 0.07, 0.06, [0, G0 + bh, bzz + 0.04], p.white);
    for (const s of [-1, 1]) {
      const dx = s * 0.33;
      k.box(0.62, 0.05, 0.03, [dx, G0 + 1.1, bzz + 0.05], p.white);
      k.box(0.05, 1.1, 0.03, [s * 0.64, G0 + 0.55, bzz + 0.05], p.white);
      k.box(0.05, 1.15, 0.025, [dx, G0 + 0.55, bzz + 0.06], p.white, { rot: [0, 0, s * 0.52] });
    }
    // gable in stepped boards, two shingled roof planes, a loft door with a glowing lantern, a horseshoe weathervane
    for (let j = 0; j < 5; j++) { const w = (bw - 0.1) * (1 - j / 5); k.box(w, 0.12, 0.05, [0, G0 + bh + 0.06 + j * 0.12, bzz], tint(p.red, j + 3)); }
    for (const s of [-1, 1]) for (let j = 0; j < 4; j++)
      k.box(1.24, 0.03, 0.12, [s * 0.52, G0 + bh + 0.32, bzz - 0.06 - j * 0.11], tint(p.dark, j + (s > 0 ? 4 : 0)), { rot: [0, 0, -s * 0.52], ground: false });
    k.box(0.36, 0.3, 0.03, [0, G0 + bh + 0.2, bzz + 0.03], C(p.dark).multiplyScalar(0.8));
    k.box(0.4, 0.04, 0.035, [0, G0 + bh + 0.04, bzz + 0.045], p.white);
    k.cyl(0.035, 0.04, 0.08, [0, G0 + bh + 0.2, bzz + 0.08], p.bulb, { glow: true, seg: 8 });
    k.cone(0.045, 0.04, [0, G0 + bh + 0.26, bzz + 0.08], p.dark, { seg: 8 });
    const top = G0 + bh + 0.62;
    k.cyl(0.008, 0.008, 0.36, [0, top + 0.18, bzz - 0.2], p.dark, { seg: 5 });
    k.torus(0.045, 0.009, [0, top + 0.36, bzz - 0.2], p.gold, { arc: Math.PI * 1.45, rot: [0, 0, Math.PI * 0.775], seg: 12 });
    k.box(0.22, 0.012, 0.012, [0, top + 0.27, bzz - 0.2], p.dark);
    k.cone(0.02, 0.05, [0.12, top + 0.27, bzz - 0.2], p.dark, { rot: [0, 0, -Math.PI / 2], seg: 4 });
    // hay bales with twine, a wagon wheel
    for (const [x, y, z, r] of [[-1.35, 0, z0 + 0.05, 0.1], [-1.05, 0, z0 + 0.12, -0.15], [-1.22, 0.3, z0 + 0.08, 0.05], [1.35, 0, z0 + 0.1, 0.2]]) {
      k.box(0.42, 0.3, 0.3, [x, G0 + 0.15 + y, z], tint(p.yellow, x * 10 + y * 7), { rot: [0, r, 0] });
      for (const s of [-1, 1]) k.box(0.012, 0.31, 0.31, [x + s * 0.11 * Math.cos(r), G0 + 0.15 + y, z - s * 0.11 * Math.sin(r)], p.wood, { rot: [0, r, 0] });
    }
    const wx = 1.1, wz = z0 + 0.3, wy = G0 + 0.36;
    k.torus(0.33, 0.025, [wx, wy, wz], p.wood, { rot: [0, 0.35, 0.12], seg: 24, tseg: 6 });
    for (let i = 0; i < 6; i++) k.box(0.62, 0.018, 0.018, [wx, wy, wz], p.wood, { rot: [0, 0.35, i * Math.PI / 6] });
    k.cyl(0.05, 0.05, 0.08, [wx, wy, wz], p.metal, { rot: [Math.PI / 2, 0, 0.35], seg: 10 });
    // ---- the ranch gate over the pitch: carved posts with brass bands, a rope-wrapped beam, a striped sign with bulbs
    const gz = Math.min(-1.7, front + 0.2), gh = 2.45, gx = 1.02;
    for (const s of [-1, 1]) {
      k.cyl(0.07, 0.085, gh, [s * gx, gh / 2, gz], tint(p.wood, s + 3), { seg: 8 });
      for (const y of [0.35, 1.2, 2.0]) k.cyl(0.09, 0.09, 0.035, [s * gx, y, gz], p.gold, { seg: 8 });
      k.cyl(0.1, 0.1, 0.06, [s * gx, gh + 0.03, gz], p.trim, { seg: 8 });
      k.sphere(0.075, [s * gx, gh + 0.12, gz], p.cloth1, { seg: 10 });
      k.sphere(0.022, [s * gx, gh + 0.21, gz], p.gold, { seg: 6 });
      k.box(0.05, 0.42, 0.05, [s * (gx - 0.15), gh - 0.32, gz], p.wood, { rot: [0, 0, s * 0.78] });
    }
    k.box(2 * gx + 0.36, 0.12, 0.12, [0, gh - 0.1, gz], p.wood);
    for (const s of [-1, 1]) k.box(0.06, 0.14, 0.13, [s * (gx + 0.18), gh - 0.1, gz], p.trim);
    for (let i = 0; i < 22; i++) k.torus(0.07, 0.009, [-gx + 0.1 + i * (2 * gx - 0.2) / 21, gh - 0.1, gz], C(p.cream).multiplyScalar(0.88 + (i % 2) * 0.06), { rot: [0, Math.PI / 2, 0.3], seg: 10, tseg: 4, ground: false });
    const sy = gh - 0.42;
    for (const s of [-1, 1]) k.box(0.01, 0.2, 0.01, [s * 0.5, gh - 0.24, gz + 0.02], p.dark);
    k.box(1.14, 0.3, 0.04, [0, sy, gz + 0.02], p.trim);
    k.stripes(1.04, 0.22, 0.012, 9, [0, sy, gz + 0.045], [p.cloth2, p.cloth1]);
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.sphere(0.016, [-0.52 + i * 0.13, sy + s * 0.15, gz + 0.05], i % 3 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    // the lucky shoe on top of the beam, heels up, with nail holes
    k.torus(0.1, 0.022, [0, gh + 0.2, gz], p.gold, { arc: Math.PI * 1.45, rot: [0, 0, Math.PI * 0.775], seg: 20, tseg: 6 });
    for (let i = 0; i < 6; i++) { const a = Math.PI * 0.875 + (i + 0.5) * Math.PI * 1.25 / 6; k.sphere(0.008, [Math.cos(a) * 0.1, gh + 0.2 + Math.sin(a) * 0.1, gz + 0.02], p.dark, { seg: 4, ground: false }); }
    // ---- rope rails along the lane: brass-capped posts outside the side boards, rope swags between
    const z1 = front - 0.2, z2 = bz + 0.2, n = Math.max(3, Math.round((z1 - z2) / 1.1)), L = (z1 - z2) / n;
    for (const s of [-1, 1]) for (let i = 0; i <= n; i++) {
      const z = z1 - L * i;
      k.cyl(0.025, 0.03, 0.5, [s * 0.97, G0 + 0.25, z], tint(p.post, i), { seg: 6 });
      k.sphere(0.034, [s * 0.97, G0 + 0.52, z], p.gold, { seg: 8 });
      if (i < n) k.torus(L / 2, 0.009, [s * 0.97, G0 + 0.5, z - L / 2], p.cream, { rot: [0, Math.PI / 2, Math.PI], arc: Math.PI, seg: 12, tseg: 4, scale: [1, 0.2, 1], ground: false });
    }
  }

  makeItem(i) {
    const p = this.pal;
    // the shoe: a bar bent round 288 degrees, with little calks on the heels and toe
    const pts = [];
    for (let j = 0; j <= 24; j++) pts.push(shoePt(-ARC + 2 * ARC * j / 24));
    const curve = new THREE.CatmullRomCurve3(pts);
    const col = [p.metal, p.gold, p.metal][i % 3];
    const geo = merged([
      { geom: new THREE.TubeGeometry(curve, 30, TUBE, 7, false), color: col },
      { geom: new THREE.SphereGeometry(TUBE * 1.15, 8, 6), color: col, pos: shoePt(-ARC).toArray() },
      { geom: new THREE.SphereGeometry(TUBE * 1.15, 8, 6), color: col, pos: shoePt(ARC).toArray() },
      { geom: new THREE.BoxGeometry(0.02, 0.006, 0.008), color: p.dark, pos: [0, -TUBE * 0.9, RC] },
      // round six: heel calks, a fullered groove with nail holes on top, a brass maker's stamp at the toe
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.012, 0.007, 0.012), color: p.dark, pos: shoePt(s * ARC * 0.97).add(new V3(0, -TUBE * 0.9, 0)).toArray() })),
      ...[-1, 1].map(s => ({ geom: new THREE.TorusGeometry(RC, TUBE * 0.28, 3, 14, ARC * 0.75), color: p.dark, pos: [0, TUBE * 0.82, 0], rot: [-Math.PI / 2, 0, (s > 0 ? ARC * 0.2 : -ARC * 0.95) - Math.PI / 2] })),
      ...[-0.75, -0.55, -0.35, 0.35, 0.55, 0.75].map(f => ({ geom: new THREE.BoxGeometry(0.004, 0.004, 0.004), color: p.white, pos: shoePt(f * ARC).add(new V3(0, TUBE * 0.95, 0)).toArray() })),
      { geom: new THREE.BoxGeometry(0.016, 0.003, 0.006), color: p.gold, pos: [0, TUBE * 0.95, RC] },
    ]);
    // colliders: capsules along the bend (like the ring), so it really wraps a stake
    const shapes = [];
    for (let j = 0; j < SEGS; j++) {
      const a0 = -ARC + 2 * ARC * j / SEGS, a1 = -ARC + 2 * ARC * (j + 1) / SEGS;
      const p0 = shoePt(a0), p1 = shoePt(a1), mid = p0.clone().add(p1).multiplyScalar(0.5);
      const axis = p1.clone().sub(p0);
      const q = new Q().setFromUnitVectors(new V3(0, 1, 0), axis.clone().normalize());
      shapes.push({ type: 'capsule', r: TUBE, hh: axis.length() / 2, pos: mid, quat: q, restitution: 0.25, friction: 0.4 });
    }
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], shapes, { mat: 'metal', mass: SHOE_MASS, ccd: true, linDamp: 0.02, angDamp: 0.25 });
    // held by the toe, flat, heels pointing ahead
    return this.item(t, { kind: 'shoe', radius: RC + TUBE, holdOffset: new V3(0, -0.02, -0.075), dropSpeed: 0.8 });
  }

  setup() { this.aces = 0; this.ringers = 0; this.detail = ''; }

  // the stake's axis meets the shoe's plane: where, in the shoe's own frame (and how far up the stake)
  stakeInShoe(it, st) {
    const c = this.kit.toLocal(it.position);
    const qs = this.kit.quatWorld([0, 0, 0]).invert().multiply(it.quaternion.clone());   // shoe in booth frame
    const n = new V3(0, 1, 0).applyQuaternion(qs);
    const den = STAKE_DIR.dot(n);
    if (Math.abs(den) < 0.2) return null;
    const t = c.clone().sub(st.base).dot(n) / den;
    const hit = st.base.clone().addScaledVector(STAKE_DIR, t);
    const local = hit.sub(c).applyQuaternion(qs.clone().invert());
    return { x: local.x, z: local.z, up: t };
  }
  // shortest distance from the stake (as a line from its base to its top) to the shoe's bar
  stakeGap(it, st) {
    const q = it.quaternion, c = it.position;
    let best = Infinity;
    const a = this.kit.toWorld(st.base), b = this.kit.toWorld(st.top), ab = b.clone().sub(a);
    for (let j = 0; j <= 16; j++) {
      const pt = shoePt(-ARC + 2 * ARC * j / 16).applyQuaternion(q).add(c);
      const t = Math.max(0, Math.min(1, pt.clone().sub(a).dot(ab) / ab.lengthSq()));
      best = Math.min(best, pt.distanceTo(a.clone().addScaledVector(ab, t)));
    }
    return best - TUBE - st.r;
  }
  // horizontal distance from the stake (at sand level) to the nearest part of the shoe
  flatGap(it, st) {
    const q = it.quaternion, c = it.position, s = this.kit.toWorld(st.base);
    let best = Infinity;
    for (let j = 0; j <= 16; j++) {
      const pt = shoePt(-ARC + 2 * ARC * j / 16).applyQuaternion(q).add(c);
      best = Math.min(best, Math.hypot(pt.x - s.x, pt.z - s.z));
    }
    return best;
  }
  // what a resting shoe has scored against one stake: { kind, pts, ace }
  judgeAt(it, st) {
    const tilt = it.tilt();
    const s = this.stakeInShoe(it, st);
    if (s && s.up > -0.02 && s.up < st.h + 0.01 && (tilt < 40 || tilt > 140)) {
      // a ringer: inside the bend, and past a straightedge laid across both heels
      const heel = shoePt(ARC).z - TUBE;          // the straightedge line, at the heels' outer ends
      const zIn = tilt > 90 ? -s.z : s.z;         // a shoe lying upside down is still a ringer
      if (Math.hypot(s.x, zIn) < RC - TUBE - st.r * 0.6 && zIn > heel + st.r) return { kind: 'ringer', pts: st.gold ? 0 : st.ringer, ace: !!st.gold };
    }
    const l = this.kit.toLocal(it.position), m = this.layout.near || 1, pt = k => Math.round(PTS[k] * m);
    if (this.stakeGap(it, st) < 0.006 && l.y > SAND_Y + TUBE + 0.012) return { kind: 'leaner', pts: pt('leaner') };
    const gap = this.flatGap(it, st);
    if (gap < CLOSE) return { kind: 'close', pts: pt('close') };
    if (gap < Math.min(NEAR, st.pw / 2) && l.y < SAND_Y + 0.08) return { kind: 'near', pts: pt('near') };
    if (Math.abs(l.x - st.x) < st.pw / 2 && Math.abs(l.z - st.z) < st.pl / 2 && l.y < SAND_Y + 0.08) return { kind: 'sand', pts: pt('sand') };
    return null;
  }
  // the best it did against any stake
  judge(it) {
    let best = null;
    for (const st of this.stakes) {
      const j = this.judgeAt(it, st);
      if (j && (!best || j.ace || (!best.ace && j.pts > best.pts))) best = { ...j, st };
    }
    return best;
  }

  afterThrow(item, n) {
    // shoes can knock each other in or out, so look at all of them (like counting up an inning)
    const thrown = this.items.filter(i => i.state === 'done' && i.counted);
    const results = thrown.map(i => this.judge(i));
    const total = results.reduce((t, r) => t + (r ? r.pts : 0), 0);
    const aces = results.filter(r => r?.ace).length, ringers = results.filter(r => r?.kind === 'ringer').length;
    const mine = this.judge(item);
    const st = mine?.st || this.stakes[this.stakes.length - 1];
    const at = this.kit.toWorld(st.top.clone().add(new V3(0, 0.3, 0)));
    const gain = total - this.points;
    const label = { ringer: 'RINGER!', leaner: 'leaner!', close: 'close one!', near: 'in the ring', sand: 'in the pit' }[mine?.kind] || '';
    if (gain > 0) this.award(gain, ringers > this.ringers && mine?.kind !== 'ringer' ? 'knocked on for a ringer!' : label, at);
    else if (gain < 0) { this.points += gain; this.game.fx?.say?.('Knocked away!', at); }
    else if (!mine?.ace) this.game.fx?.say?.(['Wide!', 'Just past!', 'Nearly!'][n % 3], at);
    if (mine?.kind === 'ringer') { this.game.audio?.play('bell', { pos: at }); this.game.fx?.burst?.('sparkle', at, this.pal.gold); }
    this.ringers = ringers;
    this.detail = `${ringers} ringer${ringers === 1 ? '' : 's'}`;
    if (aces >= 1) { this.makeAce(at); this.clear(); }
  }

  aimTargets() { return this.stakes.map(st => this.kit.toWorld(st.base.clone().add(new V3(0, 0.06, 0)))); }

  // An underhand pitch: hand low and forward, a pendulum swing, let go about waist high, the shoe flat with its open
  // end leading. Aimed to come down just past the stake, so the heels slide round it. With two stakes, kids go for the
  // near one, good pitchers for the gold.
  async bot(d, skill, rnd) {
    const side = this.side === -1 ? 'left' : 'right';
    const gold = this.stakes.find(s => s.gold), plain = this.stakes.find(s => !s.gold);
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const goGold = !plain || rnd() < (skill > 0.45 ? 0.75 : 0.15);
      const st = goGold ? gold : plain;
      const past = st.h < 0.2 ? Horseshoes.AIM_PAST * 0.7 : Horseshoes.AIM_PAST;   // a low stake catches less: land closer
      const target = this.kit.toWorld(st.base.clone().add(new V3(0, Horseshoes.AIM_Y, -past)));
      const ready = this.kit.toWorld([0.12 * (this.side || 1), 0.95, this.line - 0.3]);
      await d.grab(side, it, ready);
      const h = d.hand(side), late = 0.012;
      const flight = Horseshoes.FLIGHT * Math.sqrt(Math.abs(st.z - this.line) / 6.5);
      let p = h.holdPoint().clone(), v = null;
      for (let k = 0; k < 2; k++) { v = velForTime(p, target, flight); p = h.holdPoint().clone().addScaledVector(v, late); }
      await d.throwVel(side, botNoise(v, skill, rnd), { dur: 0.34, late });
      await d.move(side, this.kit.toWorld([0.25 * (this.side || 1), 1.0, this.line]), 0.2);
      await this.botWaitSettled(d);
    }
  }
}
Horseshoes.FLIGHT = 1.0;     // a soft lob over the long pitch (s); shorter pitches take a little less
Horseshoes.AIM_Y = 0.05;     // aim the shoe's middle this high over the sand...
Horseshoes.AIM_PAST = 0.08;  // ...and this far past the stake

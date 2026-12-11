// HOOK-A-DUCK: rubber ducks float round a little stream on a table in front of you, each with a ring on its head.
// Pick up the short fishing rod; the hook dangles on its line. Lower the hook into a duck's ring and lift the duck out.
// 45 s, starting when you pick up the rod. Every duck shows its value: white with one dot 5, blue with two dots 7,
// pink with three dots 10. The golden duck with a crown comes out of the duck house once, about 12 s in, swims one lap
// and goes home again. It is shy: draw the hook past its ring and miss the opening, and it dives and swims home.
// Real-life trick: a dangling hook swings every time you move, so the winners move slowly, wait for the hook to hang
// still just above the ring, let the duck float into it, and lift gently (a jerk shakes the duck off).
// Here: the hook is a real pendulum on a rope (simulated at 120 Hz). Like a real loop, a ring can't be hooked from
// above: dangle the hook beside the ring at its height and draw it through the opening, then lift. A duck lifted 6 cm
// clear of the water is caught. Lift faster than 0.9 m/s before
// that and the duck slips back. Caught ducks swim back in through the duck house a few seconds later.
// Points: the duck's value; the total is capped at 99. Nothing random: all values are painted on the ducks.
// Layouts: LAZY RIVER (a steady oval); REED BENDS (an S-bend on the near side and reed clumps hiding the middle of both
// ends, so a duck is only in reach in stretches); RISING RIVER (the current speeds up through the round, from a lazy
// drift to more than twice as fast).
// ACE: catch the golden duck (the smallest ring, one lap, one try).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import * as TD from './titan-canal-deco.js';

const STAND = 0.3;                                    // you stand here on every line: the stream has to be in reach
const SX = 0.4, RC = 0.2, ZC = -0.45;                 // stream: half-length of the straights, end radius, centre z
const TABLE_Y = 0.82, WATER_Y = 0.79, CH = 0.075;     // trough rim, water surface, half-width of the channel
const ROD_L = 0.62, LINE = 0.3, DAMP = 0.9;           // rod length, line length, air damping on the hook (1/s)
const RING_C = new V3(0.03, 0.118, 0);                // ring centre in the duck's frame (beak along +x, hole facing z)
const RING = { R: 0.0195, tube: 0.0035 }, GOLD_RING = { R: 0.0115, tube: 0.0028 };
const LIFT = 0.06, SLIP_V = 0.9, BACK = 6;            // lift to catch, hook speed that shakes a duck off, respawn delay
const ROUND = 45;
const HOUSE = 0.17;                                   // the duck house covers |x| < this on the far straight
const DUCKS = [[5, 'white'], [7, 'blue'], [5, 'white'], [10, 'pink'], [5, 'white'], [7, 'blue'], [5, 'white'], [0, 'gold']];
const NORMAL = DUCKS.length - 1;                      // the plain ducks float evenly spaced; the golden one between two
const GOLD_OUT = 12;                                  // round time (s) the golden duck leaves the duck house (give or take 2 s)

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const rx = a => new Q().setFromAxisAngle(new V3(1, 0, 0), a);
const ry = a => new Q().setFromAxisAngle(new V3(0, 1, 0), a);
// scripted players: aim error per try (m), tip speed (m/s), how still the hook must hang before threading (m),
// threading speed (m/s), how much they hold the tip against a swinging hook to calm it (0..1), how far ahead of a
// moving ring they aim (s; the hook arrives ~0.1 s behind where the hand points), how fast they lift (m/s),
// and the shake of a rod held out at arm's length, at its tip (m)
const BOT = { aim: [0.011, 0.0095, 0.0035], speed: [0.55, 0.32, 0.42], still: [0.03, 0.022, 0.008], thread: [0.3, 0.18, 0.17], calm: [0, 0.1, 0.7], lead: [0, 0.03, 0.1], lift: [0.55, 0.55, 0.4], liftSd: [0.2, 0.1, 0.05], shake: [0.009, 0.006, 0.003] };

// Layouts: speed of the stream at the start and end of the round (m/s), an S-bend on the near side (m), reed clumps
// over the middle of both bends (ducks hidden there can't be hooked).
const LAYOUTS = [
  { name: 'Lazy River', speed: [0.095, 0.095] },
  { name: 'Reed Bends', speed: [0.095, 0.095], wiggle: 0.085, reeds: true },
  { name: 'Rising River', speed: [0.065, 0.15] },
];

// The stream's path: the oval (with the S-bend on Reed Bends) sampled every ~4 mm with distances along it, so ducks are
// placed by how far they have floated. Distances start at the near side's left end and go right (toward the duck house
// on the far side, then back round).
function makePath(L) {
  const a = 2 * SX, b = a + Math.PI * RC, c = b + 2 * SX, L0 = c + Math.PI * RC, N = 900, pts = [];
  for (let i = 0; i < N; i++) {
    const s = i / N * L0;
    let x, z;
    if (s < a) { x = -SX + s; z = ZC + RC; if (L.wiggle) { const u = s / a; z += L.wiggle * Math.sin(2 * Math.PI * u) * Math.sin(Math.PI * u); } }
    else if (s < b) { const f = (s - a) / RC; x = SX + RC * Math.sin(f); z = ZC + RC * Math.cos(f); }
    else if (s < c) { x = SX - (s - b); z = ZC - RC; }
    else { const f = (s - c) / RC; x = -SX - RC * Math.sin(f); z = ZC - RC * Math.cos(f); }
    pts.push(new V3(x, WATER_Y, z));
  }
  const cum = [0];
  for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + pts[i % N].distanceTo(pts[i - 1]));
  const len = cum[N], extra = len - L0;          // the S-bend only lengthens the near side
  const houseIn = b + extra + SX - HOUSE, houseOut = houseIn + 2 * HOUSE;
  const reeds = L.reeds ? [[a + extra + 0.28 * Math.PI * RC, a + extra + 0.72 * Math.PI * RC], [c + extra + 0.28 * Math.PI * RC, c + extra + 0.72 * Math.PI * RC]] : [];
  const wrap = s => ((s % len) + len) % len;
  const at = (s, out = new V3()) => {
    s = wrap(s);
    let lo = 0, hi = N;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
    const A = pts[lo], B = pts[(lo + 1) % N], f = (s - cum[lo]) / Math.max(1e-9, cum[lo + 1] - cum[lo]);
    out.lerpVectors(A, B, f);
    return { p: out, yaw: Math.atan2(-(B.z - A.z), B.x - A.x) };
  };
  const inHouse = s => { s = wrap(s); return s > houseIn && s < houseOut; };
  const inReeds = s => { s = wrap(s); return reeds.some(([r0, r1]) => s > r0 && s < r1); };
  return { len, at, pts, houseIn, houseOut, nearLen: a + extra, reeds, inHouse, hidden: s => inHouse(s) || inReeds(s), wrap };
}

export default class HookADuck extends Booth {
  static info = {
    id: 'duckpond', name: 'Hook-a-Duck', icon: 'duck',
    how: 'Hook a duck by the ring on its head and lift it out. Dots show its value. 45 seconds!', ace: 'Catch the golden duck',
    items: 1, shell: { w: 2.3, d: 1.9, counter: false }, wrap: 1.2,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal;
    this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.P = makePath(this.L);
    this.gap = this.P.len / NORMAL;
    this.dist = 0; this.curSpeed = this.L.speed[0];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();

    // ---- the table and the trough: an oval channel of water round a grassy island, with a rounded wooden rim
    const tw = 2 * (SX + RC + CH + 0.1), td = 2 * (RC + CH + 0.1), base = WATER_Y - 0.03;
    k.box(tw, base, td, [0, base / 2, ZC], p.trim, { collide: true, mat: 'wood' });
    for (let i = 0; i < 6; i++) k.box(tw / 6 * 0.88, base * 0.6, 0.012, [-tw / 2 + tw / 6 * (i + 0.5), base * 0.45, ZC + td / 2 + 0.006], i % 2 ? p.cloth2 : p.cloth1, {});
    const stadium = (r, y, h, color, opts = {}) => {
      k.box(2 * SX, h, 2 * r, [0, y, ZC], color, opts);
      for (const s of [-1, 1]) k.cyl(r, r, h, [s * SX, y, ZC], color, { seg: 32, ...opts });
    };
    stadium(RC + CH + 0.1, base - 0.005, 0.01, p.wood, { ground: false });                 // the table top round the rim
    let islandR = RC - CH;
    if (!this.L.wiggle) {
      stadium(RC + CH, WATER_Y - 0.015, 0.03, p.blue, { ground: false, shade: 0 });        // the water
      const rimR = RC + CH + 0.022, rimY = TABLE_Y - 0.012;
      for (const s of [-1, 1]) {
        k.box(2 * SX, 0.035, 0.044, [0, rimY, ZC + s * rimR], p.wood, { ground: false });
        k.torus(rimR, 0.022, [s * SX, rimY, ZC], p.wood, { rot: [Math.PI / 2, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2], arc: Math.PI, seg: 16, tseg: 6, ground: false });
      }
    } else {
      // a winding channel: water and rims laid along the path in short pieces, on a grassy table top
      stadium(RC + CH + 0.08, base + 0.004, 0.012, p.green, { ground: false });
      const P = this.P, n = 150;
      for (let i = 0; i < n; i++) {
        const s0 = i / n * P.len, s1 = (i + 1) / n * P.len, A = P.at(s0).p.clone(), B = P.at(s1).p.clone();
        const m = A.clone().add(B).multiplyScalar(0.5), dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) + 0.012, yaw = Math.atan2(dx, dz);
        k.box(2 * CH, 0.03, l, [m.x, WATER_Y - 0.015, m.z], p.blue, { rot: [0, yaw, 0], ground: false, shade: 0 });
        for (const sd of [-1, 1]) k.box(0.036, 0.034, l, [m.x + Math.cos(yaw) * sd * (CH + 0.018), TABLE_Y - 0.012, m.z - Math.sin(yaw) * sd * (CH + 0.018)], p.wood, { rot: [0, yaw, 0], ground: false });
      }
      islandR = 0.05;
    }
    stadium(islandR, (TABLE_Y + base) / 2, TABLE_Y - base, p.green, { ground: false });   // the island
    // reed clumps hiding the middle of both ends (Reed Bends)
    for (const [r0, r1] of this.P.reeds) for (let i = 0; i < 16; i++) {
      const s = r0 + (r1 - r0) * (i + 0.5) / 16, { p: c, yaw } = this.P.at(s), sd = i % 2 ? 1 : -1, o = CH * (0.55 + 0.45 * ((i * 7) % 5) / 4);
      const x = c.x + Math.sin(yaw) * sd * o, z = c.z + Math.cos(yaw) * sd * o, h = 0.26 + ((i * 5) % 7) * 0.025;
      for (let j = 0; j < 3; j++) k.cyl(0.006, 0.008, h - j * 0.04, [x + (j - 1) * 0.012, WATER_Y + (h - j * 0.04) / 2, z + (j % 2) * 0.012], p.green, { seg: 4 });
      k.cyl(0.014, 0.014, 0.07, [x, WATER_Y + h - 0.02, z], p.wood, { seg: 6 });
    }
    // little ripples on the water; on Rising River, white chevrons where it runs fast
    for (const s of [0.15, 0.55, 1.35, 2.2, 2.75]) {
      const { p: c } = this.P.at(s * this.P.len / 3.06);
      k.torus(0.025, 0.003, [c.x + 0.01, WATER_Y + 0.001, c.z + 0.01], p.white, { rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 3, ground: false });
    }
    if (this.L.speed[1] > this.L.speed[0]) for (let i = 0; i < 8; i++) {
      const { p: c, yaw } = this.P.at(this.P.len * (i + 0.3) / 8);
      for (const sd of [-1, 1]) k.box(0.05, 0.004, 0.008, [c.x + Math.sin(yaw) * sd * 0.02, WATER_Y + 0.002, c.z + Math.cos(yaw) * sd * 0.02], p.white, { rot: [0, Math.atan2(Math.cos(yaw), -Math.sin(yaw)) + sd * 0.6, 0], ground: false });
    }
    // the island: reeds, a little lantern post, flowers
    k.cyl(0.012, 0.016, 0.34, [0, TABLE_Y + 0.17, ZC], p.post, { seg: 8 });
    k.sphere(0.045, [0, TABLE_Y + 0.37, ZC], p.bulb, { glow: true, seg: 10 });
    k.cone(0.06, 0.05, [0, TABLE_Y + 0.43, ZC], p.cloth1, { seg: 10 });
    for (const [x, c] of [[-0.3, p.pink], [-0.18, p.yellow], [0.2, p.purple], [0.32, p.pink]]) {
      k.cyl(0.004, 0.004, 0.08, [x, TABLE_Y + 0.04, ZC + 0.02], p.green, { seg: 4 });
      k.sphere(0.016, [x, TABLE_Y + 0.085, ZC + 0.02], c, { seg: 8 });
    }
    // the duck house over the far straight
    const hz = ZC - RC;
    for (const s of [-1, 1]) k.box(0.025, 0.16, CH * 2 + 0.04, [s * (HOUSE + 0.012), TABLE_Y + 0.07, hz], p.wall, {});
    k.box(2 * HOUSE + 0.08, 0.02, CH * 2 + 0.08, [0, TABLE_Y + 0.16, hz], p.cloth1, { rot: [0.12, 0, 0] });
    k.box(2 * HOUSE + 0.08, 0.02, CH * 2 + 0.08, [0, TABLE_Y + 0.16, hz - 0.02], p.cloth1, { rot: [-0.12, 0, 0] });
    k.box(0.08, 0.05, 0.01, [0, TABLE_Y + 0.12, hz + CH + 0.025], p.cream, {});
    // a catch basket at your left
    k.cyl(0.12, 0.09, 0.16, [-0.55, 0.88, STAND - 0.2], p.wood, { seg: 14, open: true, collide: true, mat: 'wood' });
    k.cyl(0.012, 0.012, 0.88, [-0.55, 0.44, STAND - 0.2], p.post, { seg: 8 });
    k.torus(0.12, 0.012, [-0.55, 0.96, STAND - 0.2], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 18 });
    this.basket = new V3(-0.55, 0.95, STAND - 0.2);
    // the backdrop: bunting on a string between two posts (it stands on its own in the open)
    for (const s of [-1, 1]) k.cyl(0.025, 0.03, 2.1, [s * 1.05, 1.05, -1.85], p.post, { seg: 8 });
    k.cyl(0.004, 0.004, 2.1, [0, 2.02, -1.85], p.dark, { rot: [0, 0, Math.PI / 2], seg: 4 });
    for (let i = 0; i < 9; i++) k.cone(0.06, 0.12, [-0.9 + i * 0.225, 1.95, -1.85], [p.red, p.yellow, p.blue][i % 3], { rot: [Math.PI, 0, 0], seg: 3 });
    this._decor();

    // ---- the ducks (kinematic: they float the loop at a steady speed)
    const mat = this.game.material(0, 'vertex');
    const geos = {};
    this.ducks = DUCKS.map(([value, kind], i) => {
      geos[kind] ||= this._duckGeo(kind);
      const s0 = kind === 'gold' ? this.P.houseIn + HOUSE : i * this.gap;
      const thing = k.thing(geos[kind], mat, this.P.at(s0).p.toArray(), { type: 'ball', r: 0.045, pos: new V3(0, 0.03, 0) }, { kind: 'kinematic' });
      return { thing, i, value, kind, gold: kind === 'gold', s0, state: 'float', back: 0, ring: kind === 'gold' ? GOLD_RING : RING };
    });
    this.goldDuck = this.ducks.find(d => d.gold);
    this._goldHome();

    // ---- the line and the hook (simulated, drawn as a thin cylinder and a small hook)
    this.lineMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 1, 4, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: p.dark }));
    this.hookMesh = new THREE.Mesh(merged([
      { geom: new THREE.TorusGeometry(0.009, 0.0016, 4, 12, Math.PI * 1.25), color: p.metal, rot: [0, Math.PI / 2, Math.PI * 0.62], pos: [0, -0.009, 0] },
      { geom: new THREE.CylinderGeometry(0.0016, 0.0016, 0.02, 4), color: p.metal, pos: [0, 0.008, 0] },
      { geom: new THREE.SphereGeometry(0.006, 8, 6), color: p.red, pos: [0, 0.02, 0] },
    ]), mat);
    this.game.scene.add(this.lineMesh, this.hookMesh);
    this.H = null; this.Hp = null;

    this.t = 0;
    this.onStep(dt => this._step(dt));
  }

  // ---- round six: a Venetian canal-side stall. A loggia gate with a Saturn crest over the stream, palazzi behind the
  // back net, mooring poles with lanterns at the table's ends, gilt trim on the table, a dressed-up duck house.
  // All static, no colliders.
  _decor() {
    const k = this.kit, p = this.pal, T = TD.tones(p);
    const tw = 2 * (SX + RC + CH + 0.1), td = 2 * (RC + CH + 0.1), base = WATER_Y - 0.03, front = ZC + td / 2;
    TD.gate(k, p, { w: 2.0, z: -1.32, h: 2.25, style: 'loggia', crest: 'saturn', r: 0.06, seed: 3 });
    TD.palazzi(k, p, { x0: -1.75, x1: 1.75, z: -2.02, h: [2.1, 3.1], seed: 4, lit: 0.4 });
    TD.saturnSky(k, p, [-0.9, 3.9, -2.6], 0.32);
    // the table: a gilt band under the rim, stone corner blocks with gold knobs and round feet
    TD.giltTrim(k, p, -tw / 2 + 0.06, tw / 2 - 0.06, base - 0.07, front + 0.004, { step: 0.26, h: 0.08 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (tw / 2 - 0.01), z = ZC + sz * (td / 2 - 0.01);
      k.box(0.07, base, 0.07, [x, base / 2, z], TD.tint(T.istria, sx * 3 + sz), {});
      k.sphere(0.03, [x, base + 0.01, z], p.gold, { seg: 10, ground: false });
      k.sphere(0.05, [x, 0.03, z], T.stone, { seg: 10, scale: [1, 0.6, 1] });
    }
    // mooring poles with a lantern on each, just outside the table's ends
    for (const sx of [-1, 1]) {
      TD.pole(k, p, sx * (tw / 2 + 0.14), ZC - 0.12, 1.45, { seed: sx + 5, c2: sx > 0 ? p.cloth1 : p.blue });
      TD.lantern(k, p, [sx * (tw / 2 + 0.14), 1.64, ZC - 0.12], 0.9);
    }
    // the duck house: columns, an arched gilt doorway with a little mask over it, a gilt ridge and a flag
    const hz = ZC - RC, hy = TABLE_Y;
    k.box(2 * HOUSE + 0.1, 0.012, 0.02, [0, hy + 0.205, hz - 0.01], p.gold, { ground: false });
    k.cone(0.012, 0.05, [0, hy + 0.235, hz - 0.01], p.gold, { seg: 6, ground: false });
    for (const s of [-1, 1]) {
      k.cyl(0.011, 0.013, 0.15, [s * (HOUSE + 0.012), hy + 0.075, hz + CH + 0.035], T.istria, { seg: 8, ground: false });
      k.sphere(0.014, [s * (HOUSE + 0.012), hy + 0.155, hz + CH + 0.035], p.gold, { seg: 8, ground: false });
    }
    k.torus(0.07, 0.008, [0, hy + 0.06, hz + CH + 0.036], p.gold, { arc: Math.PI, seg: 14, tseg: 3, ground: false });
    TD.mask(k, p, [0, hy + 0.14, hz + CH + 0.05], 0.3, { plumes: false });
    k.cyl(0.003, 0.003, 0.14, [HOUSE * 0.6, hy + 0.27, hz], p.dark, { seg: 4, ground: false });
    k.box(0.06, 0.035, 0.003, [HOUSE * 0.6 + 0.032, hy + 0.32, hz], p.cloth1, { ground: false });
    // lily pads and a petal floating on the water
    for (const [s, c] of [[0.42, p.green], [1.1, p.green], [1.9, p.pink], [2.5, p.green]]) {
      const { p: q } = this.P.at(s * this.P.len / 3.06);
      const off = ((s * 7) % 1 - 0.5) * CH * 1.2;
      k.cyl(0.022, 0.022, 0.004, [q.x + off, WATER_Y + 0.003, q.z - off * 0.5], c, { seg: 10, ground: false, shade: 0 });
    }
  }

  _duckGeo(kind) {
    const p = this.pal;
    const body = { white: p.white, blue: p.blue, pink: p.pink, gold: p.gold }[kind];
    const dots = { white: 1, blue: 2, pink: 3, gold: 0 }[kind];
    const ring = kind === 'gold' ? GOLD_RING : RING;
    const S = (r, w = 12) => new THREE.SphereGeometry(r, w, Math.max(6, w * 0.6 | 0));
    const parts = [
      { geom: S(0.045, 16), color: body, pos: [0, 0.022, 0], scale: [1.25, 0.8, 1.0] },
      { geom: new THREE.ConeGeometry(0.022, 0.04, 8), color: body, pos: [-0.058, 0.045, 0], rot: [0, 0, 0.9] },
      { geom: S(0.028, 14), color: body, pos: [0.035, 0.07, 0] },
      { geom: S(0.014, 8), color: p.accent, pos: [0.064, 0.064, 0], scale: [1.3, 0.45, 1] },
      { geom: S(0.0052, 6), color: p.dark, pos: [0.052, 0.079, 0.018] },
      { geom: S(0.0052, 6), color: p.dark, pos: [0.052, 0.079, -0.018] },
      { geom: new THREE.TorusGeometry(ring.R, ring.tube, 6, 18), color: kind === 'gold' ? p.gold : p.cream, pos: [RING_C.x, RING_C.y, RING_C.z] },
    ];
    for (let d = 0; d < dots; d++) for (const s of [-1, 1]) parts.push({ geom: S(0.0075, 6), color: p.dark, pos: [-0.018 + d * 0.018, 0.028, s * 0.043] });
    if (kind === 'gold') {
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; parts.push({ geom: new THREE.ConeGeometry(0.006, 0.016, 4), color: p.gold, pos: [0.012 + Math.cos(a) * 0.014, 0.1, Math.sin(a) * 0.014] }); }
      parts.push({ geom: S(0.006, 6), color: p.bulb2, pos: [0.012, 0.1, 0], glow: true });
    }
    return merged(parts);
  }

  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.016, 0.018, 0.16, 10), color: p.cream, pos: [0, 0, 0.0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.0035, 0.009, ROD_L - 0.08, 8), color: p.wood, pos: [0, 0, -(ROD_L + 0.08) / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.02, 0.02, 0.018, 12), color: p.red, pos: [0, -0.03, 0.02], rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.CylinderGeometry(0.004, 0.004, 0.03, 6), color: p.metal, pos: [0, -0.016, 0.02] },
      { geom: new THREE.SphereGeometry(0.005, 6, 6), color: p.gold, pos: [0, 0, -ROD_L] },
      // round six (visual only): cork rings on the grip, gilt ferrules and butt cap, a reel handle, line guides, a tassel
      ...[-0.06, -0.03, 0, 0.03, 0.06].map((z, i) => ({ geom: new THREE.CylinderGeometry(0.0172, 0.0172, 0.004, 10), color: i % 2 ? p.wood : (p.sand ?? p.cream), pos: [0, 0, z], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.CylinderGeometry(0.019, 0.017, 0.012, 12), color: p.gold, pos: [0, 0, -0.085], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.019, 10, 8), color: p.gold, pos: [0, 0, 0.085], scale: [1, 1, 0.6] },
      { geom: new THREE.CylinderGeometry(0.009, 0.009, 0.01, 10), color: p.gold, pos: [0, 0, -0.3], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.004, 0.022, 0.004), color: p.gold, pos: [0.012, -0.03, 0.02] },
      { geom: new THREE.SphereGeometry(0.005, 6, 6), color: p.cream, pos: [0.012, -0.042, 0.02] },
      ...[-0.2, -0.38, -0.52].map(z => ({ geom: new THREE.TorusGeometry(0.006, 0.0012, 4, 8), color: p.gold, pos: [0, -0.008, z] })),
      { geom: new THREE.ConeGeometry(0.008, 0.03, 6), color: p.cloth1, pos: [0, -0.03, 0.095] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, STAND - 0.1], [
      { type: 'capsule', r: 0.018, hh: 0.08, quat: rx(Math.PI / 2) },
      { type: 'capsule', r: 0.008, hh: (ROD_L - 0.08) / 2, pos: new V3(0, 0, -(ROD_L + 0.08) / 2), quat: rx(Math.PI / 2) },
    ], { mat: 'wood', mass: 0.2 });
    this.tool = this.item(t, { kind: 'rod', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.1 });
    return this.tool;
  }
  restQuat() { return this.kit.quatWorld([Math.PI / 2, 0, 0]); }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.08; return v; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.caught = 0; this.total = 0; this.hooked = null; this.ended = false; this.lastSlip = -9;
    this.goldCaught = false; this.counts = { white: 0, blue: 0, pink: 0, gold: 0 };
    for (const d of this.ducks) { d.state = 'float'; d.thing.mesh.visible = true; }
    this._goldHome();
    this.H = null;
    this.detail = '';
  }
  get roundTime() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }
  // the golden duck waits in the duck house
  _goldHome() {
    const g = this.goldDuck;
    g.state = 'home'; g.thing.mesh.visible = false; this.goldDist = null; this.goldArm = false;
    const { p, q } = this.duckPose(g, this.P.houseIn + HOUSE);
    g.thing.body.setTranslation(this._w(p), true); g.thing.body.setRotation(this.rootQ.clone().multiply(q), true);
  }
  // a duck's place along the stream right now
  sOf(d) { return d.gold ? this.P.houseOut + (this.dist - (this.goldDist ?? this.dist)) : this.dist + d.s0; }

  // ------------------------------------------------------------------ geometry helpers (booth-local)
  _w(v) { return v.clone().applyMatrix4(this.root.matrixWorld); }
  duckPose(d, s = this.sOf(d)) {
    const { p, yaw } = this.P.at(s);
    p.y += 0.004 * Math.sin(this.t * 2.1 + d.i * 1.7);
    return { p, q: ry(yaw), yaw };
  }
  ringLocal(d, pose = this.duckPose(d)) { return RING_C.clone().applyQuaternion(pose.q).add(pose.p); }
  tipLocal(out = new V3()) {
    const b = this.tool.body, t = b.translation(), r = b.rotation();
    return out.set(0, 0, -ROD_L).applyQuaternion(new Q(r.x, r.y, r.z, r.w)).add(new V3(t.x, t.y, t.z)).applyMatrix4(this.inv);
  }
  // The rod tip for the pendulum while held: the hand's path between this frame's and last frame's pose, timed by the
  // physics clock (the held body itself moves in uneven per-step jumps, which would make the hook jitter).
  tipSmooth(out = new V3()) {
    const it = this.tool;
    if (it.state !== 'held') return this.tipLocal(out);
    const a = clamp(1 - (this.game.phys.acc - 1 / 120) / Math.max(1e-3, it.fdt), 0, 1);
    const p = new V3().lerpVectors(it.from.p, it.to.p, a), q = new Q().slerpQuaternions(it.from.q, it.to.q, a);
    return out.set(0, 0, -ROD_L).applyQuaternion(q).add(p).applyMatrix4(this.inv);
  }

  // ------------------------------------------------------------------ physics rate: ducks, the hook pendulum, hooking
  _step(dt) {
    this.t += dt;
    // the current: steady, or rising through the round on Rising River
    const rr = this.state === 'play' && this.t0 >= 0 ? clamp(this.roundTime / ROUND, 0, 1) : 0;
    this.curSpeed = this.L.speed[0] + (this.L.speed[1] - this.L.speed[0]) * rr;
    this.dist += this.curSpeed * dt;
    const rt = this.state === 'play' ? this.roundTime : -1;
    // the hook: Verlet point on a rope from the rod tip, with air damping and the water's drag
    const T = this.tipSmooth();
    if (!this.H) { this.H = T.clone().add(new V3(0, -LINE, 0)); this.Hp = this.H.clone(); }
    const H = this.H, vel = H.clone().sub(this.Hp);
    this.Hp.copy(H);
    const wet = H.y < WATER_Y + 0.01;
    vel.multiplyScalar(1 - (wet ? 12 : DAMP) * dt);
    H.add(vel).add(new V3(0, -9.81 * dt * dt, 0));
    const toH = H.clone().sub(T), len = toH.length();
    if (len > LINE) H.copy(T).addScaledVector(toH, LINE / len);
    if (H.y < TABLE_Y - 0.06) H.y = TABLE_Y - 0.06;
    const hv = H.clone().sub(this.Hp).multiplyScalar(1 / dt);
    this.hookV = hv;

    // ducks (the golden one comes out once, swims a lap and goes home)
    const gd = this.goldDuck;
    // it comes out on the first gap between two plain ducks that passes the house door about GOLD_OUT s in
    const phase = this.P.wrap(this.dist + this.ducks[0].s0 + this.gap / 2 - this.P.houseOut) % this.gap;
    const passed = this.lastPhase != null && phase < this.lastPhase;
    this.lastPhase = phase;
    if (gd.state === 'home' && this.goldArm && rt >= 0 && rt < ROUND && ((rt >= GOLD_OUT - 2.5 && passed) || rt >= GOLD_OUT + 3)) {
      this.goldArm = false; this.goldDist = this.dist - phase;
      gd.state = 'float'; gd.thing.mesh.visible = true;
      const at = this._w(this.P.at(this.P.houseOut).p.add(new V3(0, 0.2, 0)));
      this.game.audio?.play('ding', { pos: at }); this.game.fx?.say?.('The golden duck is out!', at);
    } else if (gd.state === 'float' && this.goldDist != null && this.sOf(gd) - this.P.houseOut > this.P.len - 2 * HOUSE) this._goldHome();
    for (const d of this.ducks) {
      const b = d.thing.body;
      if (d.state === 'float') {
        const { p, q } = this.duckPose(d);
        b.wakeUp(); b.setNextKinematicTranslation(this._w(p)); b.setNextKinematicRotation(this.rootQ.clone().multiply(q));
      } else if (d.state === 'hooked') {
        // hang from the hook: ring top inside the hook's bend, tipped a little by the swing
        const tilt = clamp(-hv.x * 0.25, -0.5, 0.5), q = ry(d.yaw).multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), tilt));
        const p = H.clone().sub(RING_C.clone().add(new V3(0, d.ring.R * 0.75, 0)).applyQuaternion(q));
        b.wakeUp(); b.setNextKinematicTranslation(this._w(p)); b.setNextKinematicRotation(this.rootQ.clone().multiply(q));
        d.lifted = p.y - WATER_Y;
      } else if (d.state === 'fly') {
        d.ft += dt;
        const k = clamp(d.ft / 0.6, 0, 1), p = new V3().lerpVectors(d.from, this.basket, k); p.y += Math.sin(k * Math.PI) * 0.2;
        b.wakeUp(); b.setNextKinematicTranslation(this._w(p));
        if (k >= 1) { d.state = 'away'; d.thing.mesh.visible = false; }
      } else if (d.state === 'away' && !d.gold && this.t > d.back && this.P.hidden(this.sOf(d))) {
        d.state = 'float'; d.thing.mesh.visible = true;
        const { p, q } = this.duckPose(d);
        b.setTranslation(this._w(p), true); b.setRotation(this.rootQ.clone().multiply(q), true);
      }
    }

    // hooking and lifting (only while the round runs and the rod is held)
    if (rt < 0 || rt >= ROUND || this.tool.state !== 'held') {
      if (this.hooked && this.tool.state !== 'held') this._slip(this.hooked, 'Dropped it!');
      return;
    }
    if (this.hooked) {
      const d = this.hooked;
      if (hv.length() > SLIP_V && d.lifted < LIFT) { this._slip(d, 'Gently!'); return; }
      if (d.lifted >= LIFT) this._caught(d);
      return;
    }
    // threading: the hook point passes through the plane of a ring inside its opening
    for (const d of this.ducks) {
      if (d.state !== 'float' || this.P.hidden(this.sOf(d))) { d.prevRel = null; continue; }
      const pose = this.duckPose(d);
      const rel = H.clone().sub(this.ringLocal(d, pose)).applyQuaternion(pose.q.clone().invert());
      const prev = d.prevRel;
      d.prevRel = rel;
      if (!prev || rel.length() > 0.08 || Math.sign(prev.z) === Math.sign(rel.z)) continue;
      const k = prev.z / (prev.z - rel.z), x = prev.x + (rel.x - prev.x) * k, y = prev.y + (rel.y - prev.y) * k;
      const miss = Math.hypot(x, y) >= d.ring.R - d.ring.tube - 0.0012;
      if (miss && d.gold && Math.hypot(x, y) < 0.045) { this._spook(d); continue; }
      if (!miss) {
        const duckV = new V3(Math.cos(pose.yaw), 0, -Math.sin(pose.yaw)).multiplyScalar(this.curSpeed);
        if (hv.clone().sub(duckV).length() > 1.2) continue;      // whipped straight through: it doesn't catch
        d.state = 'hooked'; d.yaw = pose.yaw; d.lifted = 0; d.prevRel = null;
        this.hooked = d;
        this.game.audio?.play('tick', { pos: this._w(H), strength: 0.6 });
        this.tool.hand?.pulse(0.45, 35);
        this.log.push({ ev: 'hook', duck: d.kind, t: this.turnTime });
        return;
      }
    }
  }

  // the golden duck is shy: a near miss sends it diving back to the duck house
  _spook(d) {
    const at = this._w(this.ringLocal(d).add(new V3(0, 0.1, 0)));
    this.game.audio?.play('splash', { pos: at, strength: 0.5 });
    this.game.fx?.burst?.('splash', at, this.pal.white);
    this.game.fx?.say?.('The golden duck got shy and swam home!', at);
    this.log.push({ ev: 'spook', t: this.turnTime });
    d.prevRel = null;
    this._goldHome();
  }

  _slip(d, msg) {
    d.state = 'float';
    this.hooked = null;
    const now = this.game.phys.time;
    if (now - this.lastSlip > 1) { this.lastSlip = now; this.game.fx?.say?.(msg, this._w(this.H.clone().add(new V3(0, 0.15, 0)))); }
    this.game.audio?.play('splash', { pos: this._w(this.H), strength: 0.3 });
    this.log.push({ ev: 'slip', duck: d.kind, t: this.turnTime });
  }

  _caught(d) {
    this.hooked = null;
    d.state = 'fly'; d.ft = 0; d.from = this.duckPose(d).p; d.back = this.t + BACK;
    const b = d.thing.body, t = b.translation(); d.from = this._local(new V3(t.x, t.y, t.z));
    this.caught++; this.counts[d.kind]++;
    const at = this._w(this.H.clone().add(new V3(0, 0.12, 0)));
    this.game.audio?.play('squeak', { pos: at, strength: 0.8 });
    this.game.fx?.burst?.('sparkle', at, d.gold ? this.pal.gold : this.pal.bulb);
    this.tool.hand?.pulse(0.7, 70);
    this.log.push({ ev: 'catch', duck: d.kind, t: this.turnTime });
    if (d.gold) {
      this.goldCaught = true;
      this.makeAce(at);
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.detail = `Caught the golden duck! (${this.caught} duck${this.caught === 1 ? '' : 's'})`;
      this.later(1.5, () => this.clear());
      return;
    }
    const add = Math.min(d.value, 99 - this.total);
    if (add > 0) { this.total += add; this.award(add, `${d.kind} duck`, at); }
    this.detail = `${this.caught} duck${this.caught === 1 ? '' : 's'} caught`;
  }
  _local(v) { return v.applyMatrix4(this.inv); }

  // ------------------------------------------------------------------ per frame: the round clock, the line drawing
  tick(dt) {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.15) this.toTray(tool);
    if (this.state === 'play') {
      if (this.t0 < 0 && tool.state === 'held') {
        this.t0 = this.turnTime;
        this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.1, ZC]) });
        this.game.fx?.say?.('Go fishing!', this.kit.toWorld([0, 1.2, ZC]));
        this.goldArm = true; this.lastPhase = null;
      }
      const rt = this.roundTime;
      if (rt >= ROUND - 5 && rt < ROUND && Math.floor(rt) !== this._lastTick) { this._lastTick = Math.floor(rt); this.game.audio?.play('tick', { pos: this.kit.toWorld([0, 1.1, ZC]) }); }
      if (rt >= ROUND && !this.ended) {
        this.ended = true;
        this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.1, ZC]) });
        this.later(0.8, () => this.clear());
      }
    }
    this.drawLine();
  }
  idleTick() { this.drawLine(); }
  drawLine() {
    if (!this.H) return;
    const T = this._w(this.tipLocal()), H = this._w(this.H);
    const d = H.clone().sub(T), L = Math.max(1e-4, d.length());
    this.lineMesh.position.copy(T);
    this.lineMesh.quaternion.setFromUnitVectors(new V3(0, -1, 0), d.multiplyScalar(1 / L));
    this.lineMesh.scale.set(1, L, 1);
    this.hookMesh.position.copy(H);
    this.hookMesh.quaternion.copy(this.lineMesh.quaternion);
  }

  afterThrow(item) { if (item === this.tool) this.toTray(item); }
  finish() {
    const t = this.tool;
    if (this.hooked) this._slip(this.hooked, '');
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return this.ducks.filter(d => d.state === 'float').map(d => this._w(this.ringLocal(d))); }

  // ------------------------------------------------------------------ a scripted player
  // Holds the rod out over the stream, picks a duck, steers the rod tip so the hook hangs just above where the ring
  // will be, waits for the hook to settle, dips into the ring and lifts. Aim, patience and lift speed come from skill.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd);
    const P = { aim: bySkill(skill, BOT.aim), speed: bySkill(skill, BOT.speed), still: bySkill(skill, BOT.still), thread: bySkill(skill, BOT.thread), lift: bySkill(skill, BOT.lift), liftSd: bySkill(skill, BOT.liftSd), shake: bySkill(skill, BOT.shake), calm: clamp(bySkill(skill, BOT.calm), 0, 1), lead: Math.max(0, bySkill(skill, BOT.lead)) };
    let liftV = P.lift;
    // hand shake: a few slow sine waves per axis with random phases (physiological tremor plus drift)
    const waves = [0, 1, 2].map(() => [0, 1, 2].map(() => ({ f: 0.8 + rnd() * 3, ph: rnd() * 6.3, a: 0.4 + rnd() * 0.6 })));
    const shake = t => new V3(...waves.map(ax => ax.reduce((s, w) => s + w.a * Math.sin(w.f * 6.283 * t + w.ph), 0) * P.shake / 1.3));
    const pitch = 0.42, shoulder = new V3(0.15, 1.3, STAND);
    const handFor = tip => {
      const yaw = Math.atan2(-(tip.x - shoulder.x), -(tip.z - shoulder.z));
      const q = ry(yaw).multiply(rx(pitch));
      return { p: tip.clone().sub(new V3(0, 0, -ROD_L).applyQuaternion(q)), q };
    };
    const tip0 = new V3(0.05, WATER_Y + 0.12 + LINE + 0.08, ZC + RC);
    let h0 = handFor(tip0);
    await d.grab('right', this.tool, this.kit.toWorld([0.2, 1.15, STAND - 0.1]));
    await d.move('right', this.kit.toWorld(h0.p), 0.6, this.rootQ.clone().multiply(h0.q));
    const tip = tip0.clone();
    let target = null, err = null, phase = 'choose', phaseT = 0, side = 1, lastRing = null, lastT = null;
    const newErr = () => new V3(P.aim * g(), P.aim * 0.8 * g(), 0);      // along the duck, up/down
    const zAx = dk => { const y = this.duckPose(dk).yaw; return new V3(Math.sin(y), 0, Math.cos(y)); };
    const onStraight = dk => { const sl = this.P.wrap(this.sOf(dk)); return sl > 0.06 && sl < this.P.nearLen - 0.1; };
    const score = dk => {
      const r = this.ringLocal(dk);
      if (r.z < ZC - 0.02 && Math.abs(r.x) < SX) return -1;            // far side: wait for it to come round
      if (dk.gold && skill > 0.8 && !onStraight(dk)) return -1;        // one try at the golden duck: wait for the straight
      const dist = Math.hypot(r.x - tip.x, r.z - tip.z);
      return (dk.gold ? (skill > 0.8 ? 4 : skill > 0.5 ? 1.6 : 0.6) : dk.value / 10) - dist * (2.5 - skill);
    };
    await d.custom('right', (h, t, dt) => {
      if (!alive()) return true;
      if (this.roundTime >= ROUND) return true;
      phaseT += dt;
      const H = this.H;
      if (phase === 'choose') {
        const cands = this.ducks.filter(x => x.state === 'float' && !this.P.hidden(this.sOf(x))).map(x => [x, score(x)]).filter(([, s]) => s > -0.5).sort((a, b) => b[1] - a[1]);
        if (cands.length) { target = cands[0][0]; err = newErr(); side = 1; phase = 'track'; phaseT = 0; }
      }
      let want = null;
      if (this.hooked && phase !== 'lift') { target = this.hooked; phase = 'lift'; phaseT = 0; liftV = Math.max(0.15, P.lift + P.liftSd * g()); }   // got one: lift it
      if (phase === 'lift') {
        want = tip.clone().add(new V3(0, liftV * dt, 0));
        if (!this.hooked) { phase = 'choose'; target = null; }
      } else if (target && phase !== 'choose') {
        const r = this.ringLocal(target);
        if (target.state !== 'float' || (r.z < ZC - 0.05 && Math.abs(r.x) < SX + 0.05)) { phase = 'choose'; target = null; }
        else {
          if (lastRing && lastT === target) tip.add(r.clone().sub(lastRing));     // follow the duck's drift, then steer on top
          lastRing = r.clone(); lastT = target;
          const lead = this.ringLocal(target, this.duckPose(target, this.sOf(target) + this.curSpeed * P.lead));
          const z = zAx(target), ring = lead.add(new V3(err.x * z.z, err.y, -err.x * z.x));
          const front = ring.clone().addScaledVector(z, side * 0.045), back = ring.clone().addScaledVector(z, -side * 0.05);
          const hang = tip.clone().add(new V3(0, -LINE, 0)), swing = H.distanceTo(hang);
          if (phase === 'track') {               // hover above a spot beside the ring
            want = front.clone().add(new V3(0, 0.05 + LINE, 0));
            if (Math.hypot(H.x - front.x, H.z - front.z) < 0.015 + P.aim && phaseT > 0.3) { phase = 'lower'; phaseT = 0; }
            if (phaseT > 6) { phase = 'choose'; target = null; }
          } else if (phase === 'lower') {        // down to the ring's height, wait for the hook to hang still
            want = front.clone().add(new V3(0, LINE, 0));
            const care = target.gold ? (skill > 0.8 ? 0.85 : skill > 0.5 ? 0.82 : 1) : 1;     // one try at the golden duck: take care
            if (Math.abs(H.y - ring.y) < 0.008 && swing < P.still * care && phaseT > 0.25 * (2 - care)) { phase = 'thread'; phaseT = 0; }
            if (phaseT > 5) { phase = 'retreat'; phaseT = 0; }
          } else if (phase === 'thread') {       // draw it through the opening
            want = back.clone().add(new V3(0, LINE, 0));
            const through = H.clone().sub(r).dot(z) * side;
            if (through < -0.03 || phaseT > 1.4) { phase = 'retreat'; phaseT = 0; }
          } else if (phase === 'retreat') {      // missed: up a little, try again from this side
            want = (phaseT < 0.2 ? H.clone() : back.clone()).add(new V3(0, 0.06 + LINE, 0));
            if (phaseT > 0.4) { side = -side; err = newErr(); phase = 'track'; phaseT = 0; }
          }
        }
      }
      if (want) {
        const lim = phase === 'lift' ? liftV : phase === 'thread' ? P.thread * (target?.gold ? (skill > 0.8 ? 0.88 : 0.95) : 1) : P.speed;
        const dv = want.sub(tip), L = dv.length(), step = lim * dt;
        if (phase === 'lift') tip.add(dv);
        else if (L > step) tip.addScaledVector(dv, step / L * Math.min(1, 0.35 + L / 0.08));
        else tip.add(dv);
      }
      // calm the swing: hold the tip a little against the hook's sideways motion (what skilled anglers do by feel)
      const calm = this.hookV && phase !== 'lift' ? new V3(this.hookV.x, 0, this.hookV.z).multiplyScalar(-0.07 * P.calm) : new V3();
      const hp = handFor(tip.clone().add(shake(t)).add(calm));
      h.pos.copy(this.kit.toWorld(hp.p)); h.quat.copy(this.rootQ).multiply(hp.q);
      h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return false;
    });
  }
}

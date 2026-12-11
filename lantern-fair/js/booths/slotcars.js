// ROCKET RAILS: slot-car racing on an Art Deco table at waist height. A black lacquer track with chrome rails and a slot
// down the middle; your car is a little rocket that rides the slot. Pick up the throttle (a pistol grip with a plunger):
// the index trigger is the throttle, and how far you squeeze it is how hard the motor pulls. Let go and the car coasts
// and brakes. A see-through gold ghost car rides the slot at the gold pace. Five laps after "3, 2, 1, GO" (four on Hairpins).
// Real-life trick (every slot racer learns it): a slot car is fastest when it is just under the grip it has. Take a curve
// too fast and the tail swings out and the car flies off the slot; a marshal (here: a little magnet) puts it back after a
// moment, from a standstill, and that costs far more than braking would have. So the winners brake BEFORE the curve,
// carry the most speed the curve allows (the controller buzzes when the tail starts to slide), and floor it out of it.
// Here: the car is a point on the track's centre line. Motor: a = 5.2 x throttle - 2 x speed (top speed 2.6 m/s, letting go
// brakes in proportion to speed); hills slow it with Mars gravity (3.71). It flies off when speed^2 x curvature passes the
// grip (3.2 m/s^2, more on a banked curve), tangentially, with a hop and a tumble in low gravity, back on after 1.3 s.
// Points: from your race time (from a standing start) against the track record (perfect laps, the fastest the grip
// allows): the record pays 99, the layout's slow pace (1.7 to 1.75 times the record) pays 0, in between on a straight line.
// A race not finished in 40 s is scored on the pace it had.
// ACE: any one lap faster than the gold ghost's lap (7 to 8.5% slower than the record: a clean lap near the grip).
// Layouts: GRAND OVAL (a long rounded oval with a kink on the back straight), FIGURE EIGHT (one pass crosses on a bridge:
// it slows you climbing and speeds you down), CANYON HAIRPINS (two tight hairpins and a fast banked sweep at the back).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import * as Deco from './mars-deco.js';
import { Booth } from './base.js';

const STAND = 0.45, TOP = 0.9, TY = TOP + 0.02;          // where everyone stands; table top; track surface
const ACC = 5.2, K = 2.0, LIMIT = 3.2, GM = 3.71;       // motor, drag/brake, grip (m/s^2), Mars gravity on hills
const RACE_MAX = 40, COUNT = 1.8, OFF_T = 1.3; // longest race (s), countdown, time off the slot
const ROAD = 0.12, DS = 0.01;                           // road width, sample spacing (m)
const SLIP_RATE = 5, SLIP_MAX = 0.1;                     // how fast the tail slides out over the grip, and how far before it flies off
const START = 0.3;                                       // what a standing start costs a perfect race (s)
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);

// the three tracks as closed loops of points (booth-local x, z, and y above the track base); bank(x, z): grip factor
function oval() {
  const P = [];
  for (let i = 0; i < 40; i++) {
    const t = (i / 40 + 0.25) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    const x = 0.8 * Math.sign(c) * Math.abs(c) ** 0.5, z0 = 0.52 * Math.sign(s) * Math.abs(s) ** 0.5;
    P.push([x, -1.02 + z0 - (s > 0 ? 0.0 : -0.13 * Math.exp(-(((x + 0.15) / 0.22) ** 2))), 0]);
  }
  return P;
}
function eight() {
  const P = [];
  for (let i = 0; i < 48; i++) {
    const t = Math.PI + 0.6 + i / 48 * Math.PI * 2, w = Math.atan2(Math.sin(t), Math.cos(t));
    P.push([0.82 * Math.sin(t), -1.0 + 0.6 * Math.sin(t) * Math.cos(t), 0.11 * Math.exp(-((w / 0.55) ** 2))]);
  }
  return P;
}
const hairpins = () => [[-0.55, -0.4], [0.55, -0.4], [0.82, -0.55], [0.7, -0.78], [0.1, -0.8], [-0.3, -0.88], [-0.3, -1.08], [0.1, -1.16],
  [0.55, -1.16], [0.85, -1.36], [0.62, -1.64], [-0.55, -1.64], [-0.85, -1.38], [-0.85, -0.68]].map(([x, z]) => [x, z, 0]);
const LAYOUTS = [
  { name: 'Grand Oval', pts: oval, laps: 5, gold: 1.065, slow: 1.75 },
  { name: 'Figure Eight', pts: eight, laps: 5, gold: 1.063, slow: 1.7 },
  { name: 'Canyon Hairpins', pts: hairpins, laps: 4, gold: 1.08, slow: 1.75, bank: (x, z) => (x > 0.3 && z < -1.22 ? 1.7 : 1) },
];

export default class RocketRails extends Booth {
  static info = {
    id: 'slotcars', name: 'Rocket Rails', icon: 'car',
    how: 'Pick up the throttle. Squeeze the trigger to go; ease off before the curves or you fly off!',
    ace: 'A lap faster than the gold ghost',
    items: 1, shell: { w: 2.6, d: 2.4, walls: false, back: false, counter: false }, wrap: 1.2, throwZ: -50,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    // ---- the track: a closed spline, resampled every centimetre, with curvature, slope and grip at each sample
    const curve = new THREE.CatmullRomCurve3(L.pts().map(([x, z, y]) => new V3(x, TY + y, z)), true, 'centripetal');
    const len = curve.getLength(), n = this.N = Math.round(len / DS);
    this.len = len; this.ds = len / n;
    const P = this.P = curve.getSpacedPoints(n).slice(0, n);
    const ang = P.map((q, i) => { const r = P[(i + 1) % n]; return Math.atan2(r.z - q.z, r.x - q.x); });
    const m = 3, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    this.kap = P.map((_, i) => -wrap(ang[(i + m) % n] - ang[(i - m + n) % n]) / (2 * m * this.ds));   // + = turning left
    this.slope = P.map((q, i) => (P[(i + 1) % n].y - P[(i - 1 + n) % n].y) / (2 * this.ds));
    this.bank = P.map(q => L.bank ? L.bank(q.x, q.z) : 1);
    this.tan = P.map((q, i) => P[(i + 1) % n].clone().sub(P[(i - 1 + n) % n]).normalize());
    this._plan();
    this._buildTrack();
    this._buildTable();
    this._decor();
    // ---- the cars and the lap board (moving meshes, children of the booth)
    const car = this._carGeo();
    this.car = new THREE.Mesh(car, this.game.material(0, 'vertex')); this.root.add(this.car);
    this.ghost = new THREE.Mesh(car, this.game.material(p.gold, 'glass')); this.root.add(this.ghost);
    this.lampOff = this.game.material(p.cream, 'matte'); this.lampOn = this.game.material(p.accent, 'glow'); this.lampGold = this.game.material(p.gold, 'glow');
    this.lamps = [];
    for (let i = 0; i <= L.laps; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(i === L.laps ? 0.04 : 0.03, 12, 8), this.lampOff);
      s.position.set((i - L.laps / 2) * 0.12, 1.32, -1.94); this.root.add(s); this.lamps.push(s);
    }
    this.reset();
  }

  // The fastest way round (the gold ghost drives a little slower than this): the grip's speed in each curve, braking
  // before it (letting go slows the car by K per metre) and the motor's pull out of it, run round the loop three times.
  _plan() {
    const n = this.N, ds = this.ds, v = this.kap.map((c, i) => Math.min(ACC / K, Math.sqrt(LIMIT * this.bank[i] / Math.max(1e-4, Math.abs(c)))));
    this.vlim = v.slice();
    for (let r = 0; r < 3; r++) {
      for (let j = 2 * n; j > 0; j--) { const i = j % n, nx = (i + 1) % n; v[i] = Math.min(v[i], v[nx] + (K + GM * this.slope[i] / Math.max(0.3, v[nx])) * ds); }
      for (let j = 0; j < 2 * n; j++) { const i = j % n, nx = (i + 1) % n; const a = ACC - K * v[i] - GM * this.slope[i]; v[nx] = Math.min(v[nx], Math.sqrt(Math.max(0.01, v[i] * v[i] + 2 * a * ds))); }
    }
    this.vplan = v;
    this.cumT = [0];
    for (let i = 0; i < n; i++) this.cumT.push(this.cumT[i] + ds / Math.max(0.05, v[i]));
    this.opt = this.cumT[n];
    this.gold = this.opt * this.L.gold;
  }

  // ---- static parts: the lacquer road with chrome rails, a slot, kerbs on the curves, supports under the bridge
  _ribbon(o0, o1, h, colorAt, sides = false) {
    const n = this.N, pos = [], col = [], c = new THREE.Color();
    const at = (i, o, dy = 0) => { const t = this.tan[i], q = this.P[i]; return [q.x - t.z * o, q.y + h + dy + this._tilt(i, o), q.z + t.x * o]; };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, quad = (a, b, cc, d) => { pos.push(...a, ...b, ...cc, ...a, ...cc, ...d); for (let r = 0; r < 6; r++) col.push(c.r, c.g, c.b); };
      c.set(colorAt(i));
      quad(at(i, o0), at(i, o1), at(j, o1), at(j, o0));
      if (sides) { c.multiplyScalar(0.7); quad(at(i, o1), at(i, o1, -0.02), at(j, o1, -0.02), at(j, o1)); quad(at(j, o0), at(j, o0, -0.02), at(i, o0, -0.02), at(i, o0)); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const nr = g.attributes.normal; for (let i = 0; i < nr.count; i++) if (nr.getY(i) < 0) nr.setXYZ(i, -nr.getX(i), -nr.getY(i), -nr.getZ(i));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.kit.parts.push(g);
  }
  _tilt(i, o) { return this.bank[i] > 1 ? -Math.sign(this.kap[i]) * o * 0.33 : 0; }   // a banked curve leans in
  _buildTrack() {
    const p = this.pal, road = new THREE.Color(p.dark).lerp(new THREE.Color(p.trim), 0.25).getHex();
    const curvy = i => Math.abs(this.kap[i]) > 1.6;
    this._ribbon(-ROAD / 2, ROAD / 2, 0, i => this.bank[i] > 1 ? new THREE.Color(road).lerp(new THREE.Color(p.trim), 0.5).getHex() : road, true);
    this._ribbon(-0.004, 0.004, 0.001, () => 0x111014);
    for (const s of [-1, 1]) {
      this._ribbon(s * (ROAD / 2 - 0.004), s * (ROAD / 2 + 0.006), 0.006, () => p.metal);
      this._ribbon(s * (ROAD / 2 + 0.006), s * (ROAD / 2 + 0.03), 0.001, i => curvy(i) ? (Math.floor(i / 4) % 2 ? p.red : p.cream) : p.cream);
    }
    this._ribbon(-0.03, -0.012, 0.0015, i => i < 6 ? p.gold : road);       // the gold start line (left lane half)
    this._ribbon(0.012, 0.03, 0.0015, i => i < 6 ? p.gold : road);
    // supports wherever the road is up off the table (the bridge)
    for (let i = 0; i < this.N; i += 12) {
      const q = this.P[i], hgt = q.y - TY;
      if (hgt > 0.03) this.kit.cyl(0.012, 0.016, hgt, [q.x, TY + hgt / 2 - 0.01, q.z], p.gold, { seg: 8 });
    }
  }
  _buildTable() {
    const k = this.kit, p = this.pal;
    k.box(2.1, 0.06, 1.75, [0, TOP - 0.03, -1.02], p.cloth2, { collide: true, mat: 'wood' });
    k.box(2.16, 0.03, 1.81, [0, TOP - 0.075, -1.02], p.gold, {});
    k.box(1.9, TOP - 0.1, 1.5, [0, (TOP - 0.1) / 2, -1.02], p.trim, {});
    // Art Deco chevrons on the apron facing you, and stepped feet
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box(0.09, 0.02, 0.008, [-0.8 + i * 0.2 + s * 0.03, 0.55, -0.265], p.gold, { rot: [0, 0, s * 0.7] });
    for (const sx of [-1, 1]) for (const sz of [-0.32, -1.72]) k.box(0.18, 0.1, 0.18, [sx * 0.88, 0.05, sz], p.cream, {});
    // the lap board: a stepped sunburst pylon behind the table with a lamp per lap and a gold lamp for the ghost
    k.box(0.9, 0.3, 0.06, [0, 1.3, -1.98], p.trim, {});
    k.box(0.96, 0.03, 0.08, [0, 1.46, -1.98], p.gold, {});
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.3; k.box(0.02, 0.24, 0.01, [Math.sin(a) * 0.2, 1.58 + Math.cos(a) * 0.1, -1.99], i % 2 ? p.gold : p.cream, { rot: [0, 0, -a] }); }
    k.cyl(0.03, 0.04, 1.15, [0, 0.575, -1.98], p.post, { seg: 10 });
    // a chrome rocket gantry over the start line
    const q = this.P[0], t = this.tan[0], nx = -t.z, nz = t.x;
    for (const s of [-1, 1]) k.cyl(0.008, 0.008, 0.2, [q.x + nx * s * 0.1, q.y + 0.1, q.z + nz * s * 0.1], p.metal, { seg: 6 });
    k.box(0.22, 0.02, 0.02, [q.x, q.y + 0.2, q.z], p.gold, { rot: [0, -Math.atan2(nz, nx), 0] });
  }
  // ---- round six (all visual, no colliders): lamps and gold caps on the table's corners, a stage plate where you stand,
  // a garage gate with a sunburst behind the lap board, stepped towers with teal glass, the red canyon and a moon behind
  _decor() {
    const k = this.kit, p = this.pal;
    for (const sx of [-1, 1]) for (const z of [-0.15, -1.89]) { k.box(0.08, 0.04, 0.08, [sx * 1.06, TOP - 0.04, z], p.gold, {}); k.sphere(0.018, [sx * 1.06, TOP + 0.002, z], p.bulb2, { glow: true, seg: 6 }); }
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) k.box(0.006, TOP - 0.25, 0.05, [sx * 0.951, (TOP - 0.1) / 2, -0.45 - i * 0.38], i % 2 ? p.gold : p.teal, { ground: false });
    for (const sx of [-1, 1]) for (const sz of [-0.32, -1.72]) k.box(0.13, 0.04, 0.13, [sx * 0.88, 0.12, sz], p.gold, {});
    Deco.floorPlate(k, p, { w: 1.3, d: 0.8, z: STAND, y0: 0.06 });
    Deco.gate(k, p, { hx: 1.15, z: -2.25, h: 2.15, r: 0.48 });
    for (const s of [-1, 1]) Deco.sconce(k, p, [s * 1.15, 1.35, -2.17]);
    for (const [x, z, h, sd] of [[-1.45, -2.65, 1.9, 1], [1.5, -2.7, 1.6, 2], [-0.55, -2.85, 1.35, 3], [0.6, -2.9, 1.5, 4]]) Deco.stepTower(k, p, [x, z], h, 0.32, sd);
    Deco.canyonWall(k, p, { x0: -1.8, x1: 1.8, z: -3.05, h: 2.7, seed: 13 });
    Deco.moonStem(k, p, [0.95, 2.6, -2.95], 0.12);
  }
  _carGeo() {
    const p = this.pal;
    return merged([
      { geom: new THREE.CylinderGeometry(0.016, 0.018, 0.075, 12), color: p.red, pos: [0, 0.02, 0.005], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.ConeGeometry(0.016, 0.035, 12), color: p.cream, pos: [0, 0.02, -0.05], rot: [-Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.06, 0.004, 0.02), color: p.gold, pos: [0, 0.008, 0.03] },
      { geom: new THREE.BoxGeometry(0.004, 0.03, 0.022), color: p.gold, pos: [0, 0.035, 0.035] },
      { geom: new THREE.SphereGeometry(0.009, 8, 6), color: p.glass, pos: [0, 0.033, -0.015] },
      { geom: new THREE.CylinderGeometry(0.008, 0.012, 0.012, 10), color: p.dark, pos: [0, 0.02, 0.046], rot: [Math.PI / 2, 0, 0] },
      // round six: side fins, a gold band, a glowing exhaust
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.004, 0.016, 0.022), color: p.gold, pos: [s * 0.019, 0.016, 0.03], rot: [0, 0, s * 0.5] })),
      { geom: new THREE.CylinderGeometry(0.0172, 0.0172, 0.006, 12), color: p.gold, pos: [0, 0.02, -0.025], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.006, 0.006, 0.003, 10), color: p.accent, glow: true, pos: [0, 0.02, 0.053], rot: [Math.PI / 2, 0, 0] },
    ]);
  }

  // ---- the throttle: a pistol grip with a plunger trigger (the tool)
  makeItem() {
    const p = this.pal;
    const t = this.kit.thing(merged([
      { geom: new THREE.BoxGeometry(0.032, 0.11, 0.04), color: p.trim, pos: [0, -0.04, 0.02], rot: [-0.25, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.024, 0.024, 0.1, 14), color: p.cream, pos: [0, 0.03, -0.01], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.024, 0.004, 6, 16), color: p.gold, pos: [0, 0.03, -0.06] },
      { geom: new THREE.TorusGeometry(0.024, 0.004, 6, 16), color: p.gold, pos: [0, 0.03, 0.04] },
      // round six: a gold trigger guard, a cap with a teal lamp, chevrons on the barrel, grip ribs and a gold butt plate
      { geom: new THREE.TorusGeometry(0.022, 0.0035, 4, 14, Math.PI), color: p.gold, pos: [0, -0.003, -0.03], rot: [0, Math.PI / 2, Math.PI] },
      { geom: new THREE.CylinderGeometry(0.02, 0.024, 0.01, 14), color: p.gold, pos: [0, 0.03, 0.045], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.008, 8, 6), color: p.accent, glow: true, pos: [0, 0.03, 0.051] },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.03, 0.004, 0.004), color: p.red, pos: [s * 0.0095, 0.0545, -0.01], rot: [0, s * 0.6, 0] })),
      ...[0, 1, 2].map(i => ({ geom: new THREE.BoxGeometry(0.034, 0.006, 0.042), color: p.dark, pos: [0, -0.02 - i * 0.025, 0.02 + i * 0.006], rot: [-0.25, 0, 0] })),
      { geom: new THREE.BoxGeometry(0.036, 0.01, 0.046), color: p.gold, pos: [0, -0.096, 0.034], rot: [-0.25, 0, 0] },
    ]), this.game.material(0, 'vertex'), [0, 1.2, 0.3], [{ type: 'box', hx: 0.025, hy: 0.06, hz: 0.06 }], { mat: 'plastic', mass: 0.2 });
    this.plunger = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 8), this.game.material(p.red, 'gloss'));
    this.plunger.rotation.x = Math.PI / 2; t.mesh.add(this.plunger);
    this.ctrl = this.item(t, { kind: 'throttle', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.08 });
    return this.ctrl;
  }
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }

  // ---- the race
  reset() {
    this.phase = 'wait'; this.clock = 0; this.raceT = 0; this.dist = 0; this.v = 0; this.off = null;
    this.lapStart = 0; this.laps = 0; this.best = Infinity; this.offs = 0; this.thr = 0; this.buzzT = 0; this.wag = 0; this.slip = 0;
    for (const l of this.lamps) l.material = this.lampOff;
    this._poseCar(this.car, 0, 0); this._poseCar(this.ghost, 0, 0);
  }
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.reset(); this.detail = '';
  }
  sAt(d) { return ((d % this.len) + this.len) % this.len; }
  idx(s) { return Math.min(this.N - 1, Math.floor(this.sAt(s) / this.ds)); }
  _poseCar(mesh, s, wag) {
    const i = this.idx(s), q = this.P[i], t = this.tan[i];
    mesh.position.set(q.x, q.y + 0.004, q.z);
    const z = t.clone().negate(), x = new V3().crossVectors(new V3(0, 1, 0), z).normalize(), y = new V3().crossVectors(z, x);
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)).multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), wag));
  }
  ghostS(t) {
    const lt = (t % this.gold) * this.opt / this.gold, lo = this._bs(lt);
    return lo * this.ds;
  }
  _bs(t) { let a = 0, b = this.N; while (b - a > 1) { const m = (a + b) >> 1; if (this.cumT[m] <= t) a = m; else b = m; } return a; }

  tick(dt) {
    const c = this.ctrl, h = c.state === 'held' ? c.hand : null;
    if (h && h.holdBtn === 'trigger') h.holdBtn = 'grip';     // picked up with the trigger: the grip holds it, the trigger drives
    this.thr = h ? clamp(h.trigger, 0, 1) : 0;
    this.plunger.position.set(0, 0.012, -0.045 + this.thr * 0.02);
    if (this.phase === 'wait' && h && this.state === 'play') { this.phase = 'count'; this.clock = 0; this.game.audio?.play('tick', { pos: this.kit.toWorld([0, 1.2, -1]) }); }
    if (this.phase === 'count') {
      const was = Math.floor(this.clock / (COUNT / 3)); this.clock += dt;
      if (this.clock >= COUNT) { this.phase = 'race'; this.raceT = 0; this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.2, -1]) }); this.game.fx?.say?.('GO!', this.kit.toWorld([0, 1.4, -1.2])); }
      else if (Math.floor(this.clock / (COUNT / 3)) !== was) { this.game.audio?.play('tick', { pos: this.kit.toWorld([0, 1.2, -1]) }); this.game.fx?.say?.(String(3 - Math.floor(this.clock / (COUNT / 3))), this.kit.toWorld([0, 1.4, -1.2])); }
      return;
    }
    if (this.phase !== 'race') return;
    this.raceT += dt;
    this._poseCar(this.ghost, this.ghostS(this.raceT), 0);
    if (this.off) { this._offStep(dt); }
    else {
      const sub = 4, h4 = dt / sub;
      for (let k = 0; k < sub && !this.off; k++) {
        const i = this.idx(this.dist);
        this.v = Math.max(0, this.v + (ACC * this.thr - K * this.v - GM * this.slope[i]) * h4);
        this.dist += this.v * h4;
        const lat = this.v * this.v * Math.abs(this.kap[i]), lim = LIMIT * this.bank[i];
        // over the grip the tail slides out (a buzz, the car wags); slide too long or too far over and it flies off
        this.slip = Math.max(0, this.slip + (lat > lim ? (lat / lim - 1) * SLIP_RATE + 0.5 : -2) * h4);
        this.wag += (-Math.sign(this.kap[i]) * Math.min(0.6, this.slip * 3 + Math.max(0, lat / lim - 0.85) * 0.8) - this.wag) * Math.min(1, h4 * 20);
        if (this.slip > SLIP_MAX) this._deslot(i);
      }
      if (!this.off) this._poseCar(this.car, this.dist, this.wag);
      // the motor's hum in your hand, and a buzz while the tail slides
      this.buzzT -= dt;
      if (h && this.buzzT <= 0) { this.buzzT = 0.12; h.pulse(0.04 + 0.12 * this.v / (ACC / K) + Math.abs(this.wag) * 0.5, 18); }
    }
    // laps
    while (this.dist >= (this.laps + 1) * this.len && this.laps < this.L.laps) this._lap();
    if (this.phase === 'race' && this.raceT >= RACE_MAX) this._end(false);
  }
  _deslot(i) {
    const t = this.tan[i], v = this.v;
    this.off = { t: 0, p: this.P[i].clone(), vel: new V3(t.x * v, 0, t.z * v), vy: 0.25 + 0.25 * v, y: 0, spin: 8 * Math.sign(-this.kap[i]), s: this.dist, ang: 0 };
    this.offs++; this.v = 0; this.slip = 0;
    this.game.audio?.play('squeak', { pos: this.kit.toWorld(this.P[i]) });
    this.ctrl.hand?.pulse(0.9, 120);
    this.log.push({ ev: 'deslot', t: +this.raceT.toFixed(2) });
  }
  _offStep(dt) {
    const o = this.off; o.t += dt;
    if (o.t < OFF_T - 0.35) {
      // a low-gravity hop and a slide across the table, tumbling
      o.vy -= GM * dt; o.y = Math.max(0, o.y + o.vy * dt);
      if (o.y <= 0) { o.vy = 0; const sp = Math.hypot(o.vel.x, o.vel.z), k = Math.max(0, sp - 3 * dt) / (sp || 1); o.vel.multiplyScalar(k); }
      o.p.addScaledVector(o.vel, dt); o.p.x = clamp(o.p.x, -0.98, 0.98); o.p.z = clamp(o.p.z, -1.84, -0.2);
      o.ang += o.spin * dt * Math.max(0.2, Math.hypot(o.vel.x, o.vel.z));
      this.car.position.set(o.p.x, Math.max(o.p.y, TY) + o.y + 0.004, o.p.z);
      this.car.rotation.set(o.ang * 0.4, o.ang, 0);
    } else {
      // the marshal magnet lifts it back onto the slot where it left
      const k = clamp((o.t - (OFF_T - 0.35)) / 0.35, 0, 1), i = this.idx(o.s), q = this.P[i];
      this.car.position.lerp(new V3(q.x, q.y + 0.004 + 0.03 * (1 - k), q.z), Math.min(1, k + 0.2));
      if (k >= 1) { this.off = null; this.wag = 0; this._poseCar(this.car, this.dist, 0); }
    }
  }
  _lap() {
    this.laps++;
    const lt = this.raceT - this.lapStart; this.lapStart = this.raceT;
    this.best = Math.min(this.best, lt);
    this.lamps[this.laps - 1].material = this.lampOn;
    const at = this.kit.toWorld([0, 1.5, -1.6]);
    this.game.audio?.play('ding', { pos: at, strength: 0.5 });
    this.log.push({ ev: 'lap', n: this.laps, t: +lt.toFixed(2) });
    if (lt < this.gold && !this.ace) {
      this.lamps[this.L.laps].material = this.lampGold;
      this.game.fx?.say?.(`Lap ${this.laps}: ${lt.toFixed(2)} s. You beat the gold ghost!`, at);
      this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.detail = `lap ${lt.toFixed(2)} s, under gold ${this.gold.toFixed(2)} s`;
      this.phase = 'over'; this.later(1.2, () => this.clear());
      return;
    }
    this.game.fx?.say?.(`Lap ${this.laps}: ${lt.toFixed(2)} s (gold ${this.gold.toFixed(2)})`, at);
    if (this.laps >= this.L.laps) this._end(true);
  }
  _end(done) {
    if (this.phase === 'over') return;
    this.phase = 'over';
    const T = done ? this.raceT : this.raceT * this.L.laps * this.len / Math.max(0.2, this.dist), r = T / (this.L.laps * this.opt + START);
    const pts = Math.round(99 * clamp((this.L.slow - r) / (this.L.slow - 1), 0, 1));
    const at = this.kit.toWorld([0, 1.5, -1.4]);
    this.detail = `${this.laps} laps, ${done ? T.toFixed(1) + ' s' : 'out of time'}, best ${isFinite(this.best) ? this.best.toFixed(2) : '-'} s, ${this.offs} off`;
    if (pts > 0) this.award(pts, done ? 'race time' : 'pace', at);
    this.game.audio?.play(done ? 'cheer' : 'buzzer', { pos: at, strength: 0.5 });
    this.later(0.8, () => this.clear());
  }
  finish() { this.phase = 'over'; super.finish(); }
  idleTick() { if (this.phase === 'wait') { this._poseCar(this.car, 0, 0); this._poseCar(this.ghost, 0, 0); } }

  // ---- a scripted racer: holds the throttle, follows a speed plan with a reaction lag, aims a little under the limit
  // (kids go over it now and then), with a wobbly finger that steadies with skill
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && this.phase !== 'over';
    const g = gaussOf(rnd), side = this.side === -1 ? 'left' : 'right';
    // margin: how close to the grip they drive on the first lap and the last (everyone gets bolder as they learn the track);
    // wob: a wobbly finger; push: how a racer's pace varies lap to lap; form: and turn to turn
    const P = { margin: bySkill(skill, [0.68, 0.72, 0.92]), margin1: bySkill(skill, [0.76, 0.935, 0.955]), lag: bySkill(skill, [0.18, 0.07, 0.04]),
      look: bySkill(skill, [0.12, 0.1, 0.05]), wob: bySkill(skill, [0.1, 0.04, 0.02]), gain: bySkill(skill, [3, 7, 12]), push: bySkill(skill, [0.05, 0.05, 0.02]), form: bySkill(skill, [0.03, 0.05, 0.01]) };
    let lapM = 1, lapN = -1;
    const form = 1 + g() * P.form;                                     // a good day or a bad one
    await d.grab(side, this.ctrl, this.kit.toWorld([0.12 * (this.side || 1), 1.05, STAND - 0.2]));
    let n = 0, held = 0;
    await d.custom(side, (h, t, dt) => {
      if (!alive()) { h.trigger = 0; return true; }
      if (this.phase !== 'race') { h.trigger = 0; return false; }
      n += (g() * P.wob - n) * Math.min(1, dt * 6);
      let vp = Infinity;
      for (let a = this.idx(this.dist), k = 0, m = Math.ceil(this.v * P.look / this.ds); k <= m; k++) vp = Math.min(vp, this.vplan[(a + k) % this.N]);
      if (this.laps !== lapN) { lapN = this.laps; lapM = form * (1 + g() * P.push); }     // some laps go better than others
      const want = vp * (P.margin + (P.margin1 - P.margin) * Math.min(1, this.laps / (this.L.laps - 1))) * lapM;
      let thr = K * want / ACC + P.gain * (want - this.v) + n;
      if (this.off) thr = 0;
      held += (clamp(thr, 0, 1) - held) * Math.min(1, dt / P.lag);
      h.trigger = held;
      return false;
    });
    await d.set(side, 'trigger', 0);
    await d.set(side, 'grip', 0);
  }
}

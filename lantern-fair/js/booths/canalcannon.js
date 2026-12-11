// CANAL CANNONS: a brass water cannon on a swivel, mounted on a stone balustrade above a little Venetian canal.
// Take its two spade handles (squeeze the grip; one hand or both) and steer: it follows your hands like a fire
// monitor (lift the handles and the nozzle dips, push them left and it swings right). Hold the trigger on a handle hand
// and it sprays a real arcing stream. Painted wooden targets float past: little gondolas with a masked passenger and
// a gondolier, wooden ducks, and lily lanterns. Keep the water on one until it is soaked: it spins round and sinks.
// 40 seconds from GO (the clock starts when you first take the handles); the water never runs out.
// Real-life trick (a water race at a fair): the stream takes a moment to land, so you lead a moving target (aim where
// it will be, not where it is), and you watch where the splashes land and walk the stream onto it instead of sweeping
// around. Steady beats fast: a stream held on one target soaks it, a stream waved about soaks nothing.
// Here: about 70 droplets a second at 7.2 m/s, each flying a real arc (gravity, no tricks); a droplet that lands inside
// a target counts toward soaking it (duck 26, lily lantern 20, gondola 40). Water that hits the canal or the stone
// bridge splashes harmlessly.
// Points: every soaked target pays its value (ducks 4, gondolas 8, the far quick lanterns 6) on a gentle curve: the
// score is 99 x (share of the points that float by / the layout's full share) ^ 0.75, so the first soaks count most and
// soaking everything makes 99 (Bridge Arches: about four fifths of it). Turns are capped at 99.
// ACE: soak the GOLDEN GONDOLA. It passes once, about 20 s in, far out and quick, and needs a long, steady stream: it
// dries off fast whenever the water leaves it (172 droplets on Grand Canal, 210 on Two Canals, 50 through the arches).
// Layouts: GRAND CANAL (one wide canal, three lanes: slow ducks near, gondolas in the middle going the other way,
// quick lanterns far); TWO CANALS (a near canal and a far one flowing opposite ways, a quay between them);
// BRIDGE ARCHES (a stone bridge spans the canal: gondolas behind it show only in its three arches, so you spray
// through an arch as one glides past, or lob over the top).
// Everyone stands on the same spot (the handles have to be in reach); the throw lines don't change this booth.
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { Booth } from './base.js';
import { palazzi, archGate, lantern, mask, counterSwags, mix, tint, gild } from './titan-deco.js';

const STAND = 0.28;                                       // everyone stands here (the cannon's handles decide it)
const PIVOT = new V3(0, 1.08, -0.62);                     // the swivel (booth-local)
const MUZ = 0.5;                                          // nozzle tip, from the swivel
const TILLER = 0.5, BETA = 0.32, GRIP_W = 0.14;           // handle bar distance behind the swivel, its angle up, grip spacing
const HANDLE = new V3(0, TILLER * Math.sin(BETA), TILLER * Math.cos(BETA));   // centre of the handle bar (barrel frame)
const YAW_MAX = 0.55, PITCH_MIN = -0.55, PITCH_MAX = 0.5; // aim limits (rad)
const LIFT_MIN = -0.08, LIFT_MAX = 0.1;                   // the handle bar rises or drops this much to fit the player (m)
const GRAB_R = 0.12;                                      // how close a hand must be to a grip to take it
const V_WATER = 7.2, RATE = 70, SPREAD = 0.012;           // m/s, droplets per second, cone half-width (rad)
const POOL = 130, DROP_R = 0.009;
const WATER_Y = 0.16;                                     // the canal's surface
const ROUND = 40, COUNT = 1.5;                            // seconds of play, ready-set-go
const XS = 2.45, XV = 2.0;                                // targets start/end this far out; they count inside XV
const DRY = 40, DRY_GAP = 0.2;                          // the golden gondola dries (droplets a second) after this long without water
const CURVE = 0.75;                                       // score = 99 x (share of the points on show / the layout's full share) ^ CURVE
// target kinds: soak needed (droplets), raw points, hit ellipsoid (half sizes) and its centre height above the water
const KIND = {
  duck: { need: 26, pts: 4, e: [0.12, 0.1, 0.09], cy: 0.08 },
  lantern: { need: 20, pts: 6, e: [0.11, 0.14, 0.11], cy: 0.11 },
  gondola: { need: 40, pts: 8, e: [0.42, 0.13, 0.12], cy: 0.12, fig: [0.1, 0.2, 0.1, 0.33] },
  gold: { need: 90, pts: 0, e: [0.3, 0.1, 0.09], cy: 0.1, fig: [0.08, 0.16, 0.08, 0.28] },
};
// lanes: z, direction (+1 floats right), speed (m/s), kind, a new one every `every` s starting at `from` (s from GO);
// gold: the golden gondola's lane and the moment it sets off. canals: [near z, far z] water strips; quays between.
// bridge: a stone bridge (front face z, thickness, deck top, arches: centre x, half width, spring height).
const LAYOUTS = [
  { name: 'Grand Canal', full: 1.0, canals: [[-1.55, -5.45]],
    lanes: [{ z: -2.25, dir: 1, v: 0.36, kind: 'duck', every: 2.8, from: -3 },
      { z: -3.45, dir: -1, v: 0.5, kind: 'gondola', every: 4.6, from: -2 },
      { z: -4.6, dir: 1, v: 0.78, kind: 'lantern', every: 2.5, from: 0 }],
    gold: { z: -5.1, dir: -1, v: 1.15, at: 19, need: 172 } },
  { name: 'Two Canals', full: 1.05, canals: [[-1.5, -2.85], [-3.65, -5.45]],
    lanes: [{ z: -2.05, dir: 1, v: 0.5, kind: 'duck', every: 2.4, from: -3 },
      { z: -2.45, dir: 1, v: 0.75, kind: 'lantern', every: 3.0, from: -1 },
      { z: -4.25, dir: -1, v: 0.85, kind: 'gondola', every: 3.0, from: -1 }],
    gold: { z: -4.95, dir: -1, v: 1.0, at: 20, need: 210 } },
  { name: 'Bridge Arches', full: 0.78, canals: [[-1.55, -5.45]],
    bridge: { z: -3.3, t: 0.5, top: 1.22, arches: [-1.3, 0, 1.3], hw: 0.38, spring: 0.62 },
    lanes: [{ z: -2.15, dir: 1, v: 0.38, kind: 'duck', every: 2.6, from: -3 },
      { z: -2.75, dir: -1, v: 0.5, kind: 'lantern', every: 3.6, from: -1.5 },
      { z: -4.5, dir: 1, v: 0.55, kind: 'gondola', every: 4.0, from: -1 }],
    gold: { z: -4.95, dir: -1, v: 0.7, at: 19, need: 50 } },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0);
const aimQ = (yaw, pitch) => new Q().setFromAxisAngle(AY, -yaw).multiply(new Q().setFromAxisAngle(AX, pitch));
const dirOf = (yaw, pitch) => new V3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
// scripted players: first aim error (rad), hand shake (rad), how fast they walk the stream onto the target by watching
// the splashes (1/s), pause before a new target (s), how fast they swing the cannon (rad/s), how much they lead (0..1)
const BOT = { bias: [0.11, 0.05, 0.035], shake: [0.03, 0.013, 0.0075], fix: [0.7, 1.7, 2.3], react: [0.7, 0.42, 0.25], slew: [1.1, 1.9, 2.8], lead: [0, 0.6, 1] };

export default class CanalCannons extends Booth {
  static info = {
    id: 'canalcannon', name: 'Canal Cannons', icon: 'water',
    how: 'Take the handles, steer, hold the trigger: soak the boats before they float away!', ace: 'Soak the golden gondola',
    items: 1, shell: { w: 4.4, d: 6, walls: false, counter: false, floor: false }, wrap: 1.4, settleMax: 3,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.buildGrounds();
    this.buildCannon();
    this.buildTargets();
    this.dress();
    // the water: a pool of droplets drawn as one instanced mesh
    this.drops = Array.from({ length: POOL }, () => ({ p: new V3(), v: new V3(), on: false }));
    this.dropMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(DROP_R, 6, 4), new THREE.MeshLambertMaterial({ color: this.pal.glass }), POOL);
    this.dropMesh.frustumCulled = false;
    this.root.add(this.dropMesh);
    this.next = 0; this.emit = 0; this.shot = 0;
    this.yaw = this.tYaw = 0; this.pitch = this.tPitch = 0.05;
    this.holds = [];
    this.onStep(dt => this.step(dt));
    this.poseCannon(); this.drawTargets(); this.drawDrops();
  }

  // ------------------------------------------------------------------ the stone balustrade, quays, canals, bridge
  buildGrounds() {
    const k = this.kit, p = this.pal, L = this.L, stone = p.stone ?? p.metal, W = 4.4, hw = W / 2;
    // where you stand: a paved landing
    k.box(W + 0.6, 0.06, 2.0, [0, 0.03, 0.55], p.cream, { collide: true, mat: 'stone' });
    for (let i = 0; i < 9; i++) k.box(0.012, 0.004, 2.0, [-W / 2 - 0.3 + (i + 0.5) * (W + 0.6) / 9, 0.062, 0.55], stone, { ground: false });
    // the balustrade: plinth, balusters, a capping rail (it is the counter)
    k.box(W, 0.18, 0.34, [0, 0.09, -0.62], stone, { collide: true, mat: 'stone' });
    k.box(W + 0.04, 0.08, 0.38, [0, 0.91, -0.62], p.cream, { collide: true, mat: 'stone' });
    k.colBox(W, 0.75, 0.3, [0, 0.55, -0.62], null, 'stone');
    const nb = 15;
    for (let i = 0; i < nb; i++) {
      const x = -hw + 0.15 + i * (W - 0.3) / (nb - 1);
      if (Math.abs(x) < 0.2) continue;   // the cannon's pedestal stands in the middle
      k.lathe([[0.045, 0], [0.06, 0.05], [0.04, 0.16], [0.075, 0.38], [0.04, 0.6], [0.06, 0.66], [0.05, 0.69]], [x, 0.18, -0.62], p.cream, { seg: 10 });
    }
    for (const s of [-1, 1]) k.box(0.3, 0.95, 0.38, [s * (hw - 0.15), 0.475, -0.62], p.cream, {});
    // canals: dark water with ripple lines, stone quays between and around them
    const zs = [-0.8, ...L.canals.flat(), -6.0];
    for (let i = 0; i < zs.length - 1; i += 2) {
      const z0 = zs[i], z1 = zs[i + 1];
      if (z0 - z1 > 0.01) k.box(W, 0.32, z0 - z1, [0, 0.16, (z0 + z1) / 2], stone, { collide: true, mat: 'stone' });
      if (z0 - z1 > 0.01) k.box(W, 0.02, 0.06, [0, 0.33, z1 + 0.03], p.cream, {});
      if (i > 0 && z0 - z1 > 0.01) k.box(W, 0.02, 0.06, [0, 0.33, z0 - 0.03], p.cream, {});
    }
    for (const [c0, c1] of L.canals) {
      const d = c0 - c1, zc = (c0 + c1) / 2;
      k.box(W, 0.012, d, [0, WATER_Y, zc], p.accent, { shade: 0, ground: false });
      k.box(W, 0.1, d, [0, 0.05, zc], p.dark, { collide: true, mat: 'water' });
      const n = Math.max(3, Math.round(d / 0.32));
      for (let i = 0; i < n; i++) for (let j = 0; j < 6; j++) k.box(0.34, 0.004, 0.018, [-hw + 0.35 + j * 0.72 + (i % 2) * 0.33, WATER_Y + 0.008, c0 - d * (i + 0.5) / n], p.teal, { shade: 0, ground: false });
      // where the canal leaves the booth: a dark stone arch at each side
      for (const s of [-1, 1]) {
        const x = s * (hw + 0.06);
        k.box(0.2, 1.1, d + 0.3, [x, 0.55 + 0.32, zc], stone, {});
        k.box(0.21, 0.9, d - 0.2, [x - s * 0.01, 0.6, zc], p.dark, {});
        k.box(0.24, 0.08, d + 0.36, [x, 1.46, zc], p.cream, {});
      }
    }
    // mooring poles with striped tops along the quays (Venetian "pali")
    for (const [x, z] of [[-1.9, -1.5], [1.9, -1.5], [-1.95, -5.5], [1.95, -5.5]]) {
      k.cyl(0.04, 0.045, 1.6, [x, 0.8, z], p.white, { seg: 8 });
      for (let i = 0; i < 3; i++) k.cyl(0.046, 0.046, 0.12, [x, 1.05 + i * 0.24, z], p.cloth1, { seg: 8 });
      k.sphere(0.05, [x, 1.63, z], p.gold, { seg: 8 });
    }
    // the far side: a palazzo front with arched windows and striped banners (the shell's back wall stands behind it)
    const bz = -5.85;
    k.box(W, 2.1, 0.12, [0, 1.37, bz], p.wall, {});
    k.box(W + 0.1, 0.1, 0.18, [0, 2.45, bz + 0.02], p.cream, {});
    for (let i = 0; i < 5; i++) {
      const x = -1.68 + i * 0.84;
      k.box(0.36, 0.62, 0.02, [x, 1.25, bz + 0.065], p.dark, {});
      k.cyl(0.18, 0.18, 0.02, [x, 1.56, bz + 0.065], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 14 });
      k.box(0.46, 0.05, 0.08, [x, 0.92, bz + 0.08], p.cream, {});
      k.sphere(0.035, [x, 1.1, bz + 0.09], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 8 });
    }
    for (const s of [-1, 1]) for (let j = 0; j < 4; j++) k.box(0.16, 0.5, 0.01, [s * (1.25 + j * 0.0), 2.05 - j * 0.0, bz + 0.08 + j * 0.002], j % 2 ? p.cloth2 : p.cloth1, { ground: false });
    // a string of lanterns across the canal
    for (const z of [-2.0, -4.0]) {
      const n = 12;
      for (let i = 0; i <= n; i++) { const t = i / n, x = -hw + W * t, y = 2.55 - Math.sin(t * Math.PI) * 0.35; k.cyl(0.035, 0.035, 0.07, [x, y, z], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 8 }); }
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, x0 = -hw + W * t0, x1 = -hw + W * t1, y0 = 2.59 - Math.sin(t0 * Math.PI) * 0.35, y1 = 2.59 - Math.sin(t1 * Math.PI) * 0.35;
        k.box(Math.hypot(x1 - x0, y1 - y0), 0.006, 0.006, [(x0 + x1) / 2, (y0 + y1) / 2, z], p.dark, { rot: [0, 0, Math.atan2(y1 - y0, x1 - x0)], ground: false });
      }
    }
    for (const s of [-1, 1]) for (const z of [-2.0, -4.0]) k.cyl(0.035, 0.04, 2.7, [s * (hw - 0.05), 1.35, z], p.post, { seg: 8 });
    if (L.bridge) this.buildBridge(L.bridge);
  }

  // round six: a taller street of palazzi and a campanile over the old facade, which gets string courses, shutters,
  // flower boxes, a balcony and chimneys; a gate of columns and an arch over the near quay; velvet swags on the
  // balustrade; lanterns on the quay corners
  dress() {
    const k = this.kit, p = this.pal, W = 4.4, hw = W / 2, bz = -5.85;
    palazzi(k, p, { x0: -hw, x1: hw, z: bz - 0.08, hMin: 2.9, hMax: 3.7, seed: 33, tower: -1.75, lit: 0.35, minY: 2.5 });
    k.box(W, 0.03, 0.03, [0, 0.82, bz + 0.07], p.cream, { ground: false });
    k.box(W, 0.03, 0.03, [0, 1.92, bz + 0.07], p.cream, { ground: false });
    for (let i = 0; i < 5; i++) {
      const x = -1.68 + i * 0.84;
      for (const s of [-1, 1]) k.box(0.17, 0.6, 0.012, [x + s * 0.27, 1.25, bz + 0.07], i % 2 ? p.green : mix(p.green, p.teal, 0.4), { ground: false });
      k.box(0.4, 0.07, 0.1, [x, 0.97, bz + 0.12], p.wood, { ground: false });
      for (let j = 0; j < 4; j++) k.sphere(0.035, [x - 0.15 + j * 0.1, 1.02, bz + 0.13], j % 2 ? p.red : p.pink, { seg: 6, ground: false });
      // the upper floor's small windows
      for (const dx of [-0.18, 0.18]) { k.box(0.1, 0.2, 0.012, [x + dx, 2.15, bz + 0.07], (i + (dx > 0)) % 3 ? p.dark : p.bulb, { glow: !((i + (dx > 0)) % 3), ground: false }); k.cyl(0.05, 0.05, 0.012, [x + dx, 2.25, bz + 0.07], (i + (dx > 0)) % 3 ? p.dark : p.bulb2, { rot: [Math.PI / 2, 0, 0], seg: 10, glow: !((i + (dx > 0)) % 3), ground: false }); }
    }
    k.box(1.3, 0.04, 0.2, [0, 1.62, bz + 0.12], p.cream, { ground: false });
    for (let j = 0; j <= 10; j++) k.cyl(0.01, 0.014, 0.2, [-0.62 + j * 0.124, 1.74, bz + 0.2], p.cream, { seg: 5, ground: false });
    k.box(1.3, 0.025, 0.025, [0, 1.85, bz + 0.2], p.cream, { ground: false });
    mask(k, p, [0, 2.3, bz + 0.1], 1.2, p.white, { plume: true });
    archGate(k, p, { w: 4.2, z: -1.15, y0: 0.32, h: 1.95, rise: 0.42, drapes: true });
    counterSwags(k, p, { w: W - 0.7, y: 0.84, z: -0.425, n: 8 });
    for (const s of [-1, 1]) for (const z of [-0.95, -5.6]) lantern(k, p, [s * 1.55, 0.33, z], 1.3);
  }
  award(points, label, pos) { super.award(points, label, pos); gild(this, pos, 0.6); }

  buildBridge(B) {
    const k = this.kit, p = this.pal, stone = p.stone ?? p.metal, W = 4.4, zc = B.z - B.t / 2;
    // the bridge face is built in strips: solid piers between the arches, the arch tops, the deck and parapet
    const edges = [-W / 2, ...B.arches.flatMap(x => [x - B.hw, x + B.hw]), W / 2];
    for (let i = 0; i < edges.length - 1; i += 2) {
      const a = edges[i], b = edges[i + 1];
      if (b - a > 0.01) k.box(b - a, B.top - WATER_Y, B.t, [(a + b) / 2, (B.top + WATER_Y) / 2, zc], p.cream, { collide: true, mat: 'stone' });
    }
    for (const x of B.arches) {
      // above the spring line the arch closes in steps (a round arch drawn as slices)
      const n = 7, y0 = WATER_Y + B.spring;
      for (let j = 0; j < n; j++) {
        const u0 = j / n, u1 = (j + 1) / n, w0 = B.hw * Math.sqrt(1 - u0 * u0), w1 = B.hw * Math.sqrt(1 - u1 * u1);
        const ya = y0 + B.hw * u0, yb = y0 + B.hw * u1, w = (w0 + w1) / 2;
        for (const s of [-1, 1]) k.box(B.hw - w, yb - ya + 0.002, B.t, [x + s * (w + (B.hw - w) / 2), (ya + yb) / 2, zc], p.cream, {});
      }
      k.box(2 * B.hw, B.top - (y0 + B.hw), B.t, [x, (B.top + y0 + B.hw) / 2, zc], p.cream, {});
      k.torus(B.hw + 0.03, 0.03, [x, y0, B.z + 0.01], stone, { arc: Math.PI, seg: 16, tseg: 5 });
      k.box(0.07, 0.12, 0.03, [x, y0 + B.hw + 0.06, B.z + 0.015], p.gold, {});
    }
    // deck rim and a parapet of little balusters
    k.box(W, 0.06, B.t + 0.06, [0, B.top + 0.03, zc], stone, {});
    k.box(W, 0.06, 0.1, [0, B.top + 0.26, B.z - 0.05], p.cream, { collide: true, mat: 'stone' });
    for (let i = 0; i < 22; i++) k.cyl(0.022, 0.03, 0.2, [-W / 2 + 0.1 + i * (W - 0.2) / 21, B.top + 0.13, B.z - 0.05], p.cream, { seg: 6 });
    // what the water must clear: everything outside the arch openings, up to the parapet
    this.bridge = B;
  }
  // a droplet crossing the bridge's face at (x, y): through an arch, over the top, or blocked
  bridgeOpen(x, y) {
    const B = this.bridge;
    if (y > B.top + 0.32) return true;
    for (const ax of B.arches) {
      const dx = Math.abs(x - ax);
      if (dx >= B.hw - DROP_R) continue;
      const top = WATER_Y + B.spring + Math.sqrt(Math.max(0, (B.hw - DROP_R) ** 2 - dx * dx));
      if (y < top && y > WATER_Y) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ the cannon: pedestal (static), yoke and barrel (moving)
  buildCannon() {
    const k = this.kit, p = this.pal, P0 = PIVOT;
    k.cyl(0.15, 0.17, 0.06, [P0.x, 0.98, P0.z], p.cream, { seg: 18, collide: true, mat: 'stone' });
    k.cyl(0.08, 0.1, 0.06, [P0.x, 1.03, P0.z], p.gold, { seg: 18, collide: true, mat: 'metal' });
    this.yokeG = new THREE.Group(); this.yokeG.position.copy(P0); this.root.add(this.yokeG);
    this.yokeG.add(new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.085, 0.085, 0.025, 20), color: p.gold, pos: [0, -0.04, 0] },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.02, 0.09, 0.08), color: p.gold, pos: [s * 0.075, 0.0, 0] })),
      ...[-1, 1].map(s => ({ geom: new THREE.CylinderGeometry(0.022, 0.022, 0.02, 12), color: p.dark, pos: [s * 0.088, 0.02, 0], rot: [0, 0, Math.PI / 2] })),
    ]), this.game.material(0, 'vertex')));
    this.barrelG = new THREE.Group(); this.yokeG.add(this.barrelG);
    this.H = HANDLE.clone(); this.beta = BETA; this.lift = 0;
    this.barrelMesh = new THREE.Mesh(this.barrelGeo(this.H), this.game.material(0, 'vertex'));
    this.barrelG.add(this.barrelMesh);
    // a hose down the balustrade into the canal
    k.cyl(0.025, 0.025, 0.9, [0.12, 0.55, -0.8], p.dark, { seg: 8 });
  }
  // a brass monitor: a fat body, a tapering nozzle with rings, a flared lip shaped like a lily, the handle arms and bar
  // (the handle bar's centre at H in the barrel's frame; rebuilt when the handles are lifted for a new player)
  barrelGeo(H) {
    const p = this.pal;
    const lathe = new THREE.LatheGeometry([[0.001, -0.12], [0.05, -0.12], [0.065, -0.08], [0.07, 0.04], [0.055, 0.1], [0.035, 0.36], [0.03, 0.44], [0.04, 0.47], [0.048, MUZ], [0.016, MUZ], [0.016, MUZ - 0.01]].map(([r, y]) => new THREE.Vector2(r, y)), 20);
    lathe.rotateX(-Math.PI / 2);
    const armA = new V3(0, 0.03, 0.08), parts = [
      { geom: lathe, color: p.gold },
      ...[0.05, 0.2, 0.33].map(z => ({ geom: new THREE.TorusGeometry(z < 0.1 ? 0.068 : 0.04, 0.006, 5, 20), color: p.cloth1, pos: [0, 0, -z] })),
      { geom: new THREE.SphereGeometry(0.03, 12, 8), color: p.gold, pos: [0, 0, 0.13] },
      { geom: new THREE.CylinderGeometry(0.018, 0.018, 0.19, 10), color: p.dark, rot: [0, 0, Math.PI / 2] },
      ...[0, 1, 2, 3, 4].map(i => ({ geom: new THREE.ConeGeometry(0.018, 0.05, 4), color: p.gold, pos: [Math.cos(i * 1.257) * 0.045, Math.sin(i * 1.257) * 0.045, -MUZ + 0.01], rot: [-Math.PI / 2, 0, 0] })),
    ];
    for (const s of [-1, 1]) {
      const b = new V3(s * GRIP_W, H.y, H.z - 0.02), a = new V3(s * 0.05, armA.y, armA.z), d = b.clone().sub(a), mid = a.clone().add(b).multiplyScalar(0.5);
      const e = new THREE.Euler().setFromQuaternion(new Q().setFromUnitVectors(AY, d.clone().normalize()), 'YXZ');
      parts.push({ geom: new THREE.CylinderGeometry(0.012, 0.012, d.length(), 8), color: p.gold, pos: mid.toArray(), rot: [e.x, e.y, e.z] });
      // the spade grip: a wooden handle with a gold cap
      parts.push({ geom: new THREE.CylinderGeometry(0.019, 0.019, 0.11, 12), color: p.cloth1, pos: [s * GRIP_W, H.y, H.z + 0.01], rot: [Math.PI / 2, 0, 0] });
      parts.push({ geom: new THREE.SphereGeometry(0.024, 10, 8), color: p.gold, pos: [s * GRIP_W, H.y, H.z + 0.07] });
    }
    parts.push({ geom: new THREE.CylinderGeometry(0.011, 0.011, 2 * GRIP_W, 8), color: p.gold, pos: [0, H.y, H.z - 0.04], rot: [0, 0, Math.PI / 2] });
    return merged(parts);
  }
  // Fit the handles to the player: a little higher for a tall adult, a little lower for a small one. Only the handle bar
  // moves (the nozzle and the canal stay put, so the shots are the same for everyone).
  fitHandles() {
    const lift = clamp(this.fitY || 0, LIFT_MIN, LIFT_MAX);
    if (Math.abs(lift - this.lift) < 0.005) return;
    this.lift = lift;
    this.H = HANDLE.clone().add(new V3(0, lift, 0));
    this.beta = Math.atan2(this.H.y, this.H.z);
    const old = this.barrelMesh.geometry;
    this.barrelMesh.geometry = this.barrelGeo(this.H);
    old.dispose();
  }

  // ------------------------------------------------------------------ the floating targets (instanced per kind)
  buildTargets() {
    const L = this.L, p = this.pal;
    this.tg = [];
    for (const ln of L.lanes) {
      for (let ts = ln.from; ts < ROUND; ts += ln.every) {
        const t = { kind: ln.kind, z: ln.z, dir: ln.dir, v: ln.v, ts, ...KIND[ln.kind] };
        // only targets that are in view for a while before time runs out count toward the total
        t.inView = ts + (XS - XV) / ln.v;
        if (ts + (XS + XV) / ln.v > 0.8) this.tg.push(t);
      }
    }
    const G = L.gold;
    this.gold = { kind: 'gold', z: G.z, dir: G.dir, v: G.v, ts: G.at, gold: true, ...KIND.gold, need: G.need, inView: G.at };
    this.tg.push(this.gold);
    this.total = this.tg.filter(t => !t.gold && t.inView < ROUND - 1.2).reduce((s, t) => s + t.pts, 0);
    this.full = this.L.full * Math.max(1, this.total);
    const geo = { duck: this.duckGeo(), lantern: this.lanternGeo(), gondola: this.gondolaGeo(false), gold: this.gondolaGeo(true) };
    this.inst = {};
    const by = {};
    for (const t of this.tg) (by[t.kind] ||= []).push(t);
    for (const kind in by) {
      const m = new THREE.InstancedMesh(geo[kind], this.game.material(0, 'vertex'), by[kind].length);
      m.frustumCulled = false; this.root.add(m); this.inst[kind] = m;
      by[kind].forEach((t, i) => { t.im = m; t.idx = i; });
    }
    for (const t of this.tg) { t.cur = new V3(); t.soak = 0; t.done = -1; t.wob = 0; t.vis = false; }
  }
  // models face +x (the way they float); origin on the water line
  duckGeo() {
    const p = this.pal, S = (r, w = 12) => new THREE.SphereGeometry(r, w, Math.max(6, w * 0.6 | 0));
    return merged([
      { geom: S(0.1, 16), color: p.yellow, pos: [0, 0.06, 0], scale: [1.3, 0.75, 0.95] },
      { geom: S(0.05, 12), color: p.yellow, pos: [-0.12, 0.1, 0], scale: [1.4, 1, 0.6] },
      { geom: S(0.058, 12), color: p.yellow, pos: [0.08, 0.15, 0] },
      { geom: new THREE.ConeGeometry(0.025, 0.06, 8), color: p.red, pos: [0.15, 0.145, 0], rot: [0, 0, -Math.PI / 2] },
      ...[-1, 1].map(s => ({ geom: S(0.012, 6), color: p.dark, pos: [0.115, 0.175, s * 0.035] })),
      ...[-1, 1].map(s => ({ geom: S(0.045, 10), color: p.cloth1, pos: [-0.01, 0.075, s * 0.075], scale: [1.3, 0.6, 0.35] })),
      { geom: new THREE.CylinderGeometry(0.12, 0.12, 0.018, 16), color: p.wood, pos: [0, 0.009, 0] },
    ]);
  }
  lanternGeo() {
    const p = this.pal, parts = [
      { geom: new THREE.CylinderGeometry(0.13, 0.13, 0.016, 18, 1, false, 0.3, Math.PI * 2 - 0.6), color: p.green, pos: [0, 0.008, 0] },
      { geom: new THREE.CylinderGeometry(0.045, 0.055, 0.12, 12), color: p.bulb2, pos: [0, 0.12, 0], glow: true },
      { geom: new THREE.CylinderGeometry(0.058, 0.058, 0.014, 12), color: p.cloth1, pos: [0, 0.186, 0] },
      { geom: new THREE.CylinderGeometry(0.058, 0.058, 0.014, 12), color: p.cloth1, pos: [0, 0.056, 0] },
      { geom: new THREE.TorusGeometry(0.012, 0.003, 4, 10), color: p.gold, pos: [0, 0.205, 0] },
    ];
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; parts.push({ geom: new THREE.ConeGeometry(0.03, 0.08, 4), color: p.pink, pos: [Math.cos(a) * 0.06, 0.04, Math.sin(a) * 0.06], rot: [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6] }); }
    return merged(parts);
  }
  // a little gondola: black hull with an upswept prow and its comb, a red seat, a masked passenger in a cloak and
  // tricorn hat, a gondolier with an oar at the stern. The golden one is all gold and a bit smaller.
  gondolaGeo(gold) {
    const p = this.pal, s = gold ? 0.82 : 1, hull = gold ? p.gold : p.dark, S = (r, w = 10) => new THREE.SphereGeometry(r, w, Math.max(6, w * 0.6 | 0));
    const parts = [
      { geom: new THREE.CylinderGeometry(0.1, 0.06, 0.8, 10), color: hull, pos: [0, 0.07, 0], rot: [0, 0, Math.PI / 2], scale: [1, 1, 1.05] },
      { geom: new THREE.BoxGeometry(0.66, 0.025, 0.17), color: gold ? p.yellow : p.wood, pos: [0, 0.14, 0] },
      { geom: new THREE.CylinderGeometry(0.02, 0.05, 0.22, 8), color: hull, pos: [0.44, 0.15, 0], rot: [0, 0, -0.9] },
      { geom: new THREE.BoxGeometry(0.03, 0.12, 0.012), color: gold ? p.white : p.metal, pos: [0.53, 0.25, 0], rot: [0, 0, -0.25] },
      ...[0, 1, 2].map(i => ({ geom: new THREE.BoxGeometry(0.035, 0.008, 0.01), color: gold ? p.white : p.metal, pos: [0.555, 0.2 + i * 0.03, 0] })),
      { geom: new THREE.CylinderGeometry(0.02, 0.05, 0.2, 8), color: hull, pos: [-0.43, 0.14, 0], rot: [0, 0, 0.9] },
      { geom: new THREE.BoxGeometry(0.16, 0.06, 0.16), color: gold ? p.cloth2 : p.cloth1, pos: [0.05, 0.18, 0] },
      // the masked passenger
      { geom: new THREE.ConeGeometry(0.075, 0.24, 10), color: gold ? p.yellow : p.purple, pos: [0.05, 0.3, 0] },
      { geom: S(0.05), color: gold ? p.gold : p.white, pos: [0.05, 0.44, 0] },
      { geom: S(0.022, 8), color: gold ? p.white : p.gold, pos: [0.095, 0.45, 0], scale: [0.5, 1, 2.2] },
      { geom: new THREE.CylinderGeometry(0.075, 0.08, 0.02, 3), color: p.dark, pos: [0.05, 0.49, 0] },
      { geom: new THREE.ConeGeometry(0.03, 0.06, 6), color: p.dark, pos: [0.05, 0.52, 0] },
      { geom: S(0.012, 6), color: p.red, pos: [0.05, 0.56, 0] },
      // the gondolier at the stern
      { geom: new THREE.CylinderGeometry(0.03, 0.04, 0.2, 8), color: p.white, pos: [-0.3, 0.25, 0] },
      ...[0, 1, 2].map(i => ({ geom: new THREE.CylinderGeometry(0.041, 0.041, 0.02, 8), color: p.red, pos: [-0.3, 0.19 + i * 0.05, 0] })),
      { geom: S(0.035, 8), color: p.cream, pos: [-0.3, 0.38, 0] },
      { geom: new THREE.CylinderGeometry(0.055, 0.055, 0.012, 12), color: gold ? p.gold : p.cream, pos: [-0.3, 0.41, 0] },
      { geom: new THREE.CylinderGeometry(0.006, 0.006, 0.55, 5), color: p.wood, pos: [-0.36, 0.2, 0.07], rot: [0.5, 0, 0.3] },
    ];
    const g = merged(parts);
    if (s !== 1) g.scale(s, s, s);
    return g;
  }

  // ------------------------------------------------------------------ the dummy item (the base wants one; it stays out of sight)
  makeItem() {
    const t = this.kit.thing(new THREE.BoxGeometry(0.02, 0.02, 0.02), this.pal.dark, [0, 0.5, -0.62], { type: 'box', hx: 0.01, hy: 0.01, hz: 0.01 }, { mass: 0.01 });
    t.mesh.visible = false;
    return this.item(t, { kind: 'none', radius: 0.01 });
  }
  _buildTray() { return new THREE.Group(); }
  slotPos() { return this.kit.toWorld([0, 0.5, -0.62]); }
  grabbable() { return false; }
  pointedItem() { return null; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.fitHandles();
    this.go = -1; this.ended = false; this.beats = 0; this.holds = []; this.holdKey = ''; this.off = { y: 0, p: 0 };
    this.yaw = this.tYaw = 0; this.pitch = this.tPitch = 0.05;
    for (const d of this.drops) d.on = false;
    for (const t of this.tg) { t.soak = 0; t.wetT = -9; t.done = -1; t.wob = 0; t.vis = false; t.cur.set(0, -5, t.z); }
    this.soaked = []; this.splashT = 0; this.hitFx = 0; this.lastHit = 0; this.raw = 0; this.shown = 0;
    this.detail = '';
    this.poseCannon(); this.drawTargets(); this.drawDrops();
  }
  // seconds since GO (physics clock), negative before
  clock(t = this.game.phys.time) { return this.go < 0 ? -9 : t - this.go; }
  running() { const s = this.clock(); return this.state === 'play' && s >= 0 && s < ROUND && !this.ended; }

  // ------------------------------------------------------------------ aiming
  barrel(yaw = this.yaw, pitch = this.pitch) { const d = dirOf(yaw, pitch); return { dir: d, muzzle: PIVOT.clone().addScaledVector(d, MUZ) }; }
  gripAt(s, yaw = this.yaw, pitch = this.pitch) { return this.H.clone().add(new V3(s * GRIP_W, 0, 0)).applyQuaternion(aimQ(yaw, pitch)).add(PIVOT); }
  // the angles that put the handle bar's centre at c (booth-local), before the grab offset and the limits
  anglesRaw(c) {
    const w = c.clone().sub(PIVOT).normalize();
    return { yaw: Math.atan2(-w.x, w.z), pitch: this.beta - Math.asin(clamp(w.y, -1, 1)) };
  }
  poseCannon() { this.yokeG.rotation.set(0, -this.yaw, 0); this.barrelG.rotation.set(this.pitch, 0, 0); }

  // ------------------------------------------------------------------ per frame: hands on the handles, the clock, drawing
  tick(dt) {
    const hands = this.game.input.hands, play = this.state === 'play';
    for (const h of hands) {
      if (!h.connected || h.held || !play) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || this.holds.some(x => x.hand === h)) continue;
      const hp = this.kit.toLocal(h.holdPoint());
      for (const s of [-1, 1]) {
        if (this.holds.some(x => x.s === s)) continue;
        if (hp.distanceTo(this.gripAt(s)) < GRAB_R) {
          this.holds.push({ hand: h, btn, s });
          h.pulse(0.35, 25); this.game.audio?.play('pick', { pos: this.kit.toWorld(this.gripAt(s)) });
          if (this.go < 0) { this.go = this.game.phys.time + COUNT; this.log.push({ ev: 'start', t: this.turnTime }); }
          break;
        }
      }
    }
    this.holds = this.holds.filter(x => !(x.hand.up(x.btn) || !x.hand.connected || x.hand.held || !play));
    if (this.holds.length) {
      // every hand on the bar pulls the bar's centre to where it holds; the cannon follows the average
      const q = aimQ(this.yaw, this.pitch), c = new V3();
      for (const x of this.holds) c.add(this.kit.toLocal(x.hand.holdPoint()).sub(new V3(x.s * GRIP_W, 0, 0).applyQuaternion(q)));
      const a = this.anglesRaw(c.divideScalar(this.holds.length));
      // whenever a hand takes or lets go, the cannon keeps the angle it has (no jump when a hand is a little off its
      // grip); from then on it turns exactly as much as the hands turn the bar
      const key = this.holds.map(x => x.s).join();
      if (key !== this.holdKey) { this.holdKey = key; this.off = { y: a.yaw - this.yaw, p: a.pitch - this.pitch }; }
      this.tYaw = clamp(a.yaw - this.off.y, -YAW_MAX, YAW_MAX); this.tPitch = clamp(a.pitch - this.off.p, PITCH_MIN, PITCH_MAX);
    } else this.holdKey = '';
    const k = 1 - Math.exp(-dt * 16), py = this.yaw, pp = this.pitch;
    this.yaw += (this.tYaw - this.yaw) * k; this.pitch += (this.tPitch - this.pitch) * k;
    if (this.holds.length && Math.abs(this.yaw - py) + Math.abs(this.pitch - pp) > 0.004 && Math.floor(this.turnTime * 12) !== this._tk) { this._tk = Math.floor(this.turnTime * 12); for (const x of this.holds) x.hand.pulse(0.05, 8); }
    this.poseCannon();
    // the countdown and the clock
    if (play && this.go > 0) {
      const s = this.clock();
      if (s < 0) {
        const beat = Math.ceil(-s / (COUNT / 3));
        if (beat !== this.beats && beat > 0) { this.beats = beat; this.game.audio?.play('tick', { pos: this.kit.toWorld([0, 1.6, -1]) }); this.game.fx?.say?.(['Set...', 'Ready...', 'Ready...'][beat - 1] || 'Ready...', this.kit.toWorld([0, 1.75, -1.6])); }
      } else if (this.beats > 0) {
        this.beats = 0; this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.6, -1]) }); this.game.fx?.say?.('GO!', this.kit.toWorld([0, 1.75, -1.6]));
      }
      const left = Math.ceil(ROUND - s);
      if (s > 0 && left <= 5 && left > 0 && left !== this._last) { this._last = left; this.game.audio?.play('tick', { pos: this.kit.toWorld([0, 1.6, -1]), strength: 0.4 }); }
      if (s >= ROUND && !this.ended) this.endRound();
    }
  }
  // the water and the boats are drawn once a frame after physics has moved them, so the stream leaves the nozzle you see
  afterPhysics() { super.afterPhysics(); this.drawTargets(); this.drawDrops(); }
  spraying() {
    if (!this.running()) return false;
    for (const x of this.holds) { const other = x.btn === 'grip' ? 'trigger' : 'grip'; if (x.hand[other] > 0.5) return x.hand; }
    return false;
  }

  // ------------------------------------------------------------------ 120 Hz: the water and the targets
  step(dt) {
    const now = this.game.phys.time, s = this.clock(now + dt);
    // targets float along
    for (const t of this.tg) {
      if (this.go < 0 || s < t.ts) { t.vis = false; continue; }
      const x = -t.dir * XS + t.dir * t.v * (s - t.ts);
      t.vis = Math.abs(x) < XS && t.done < 0 ? true : t.done >= 0 && now - t.done < 1.6;
      t.cur.set(x, WATER_Y, t.z);
      if (t.wob > 0) t.wob = Math.max(0, t.wob - dt * 3);
      // the golden gondola dries off fast: only a steady stream soaks it
      if (t.gold && t.done < 0 && t.soak > 0 && now - (t.wetT ?? -9) > DRY_GAP) t.soak = Math.max(0, t.soak - DRY * dt);
    }
    // new droplets
    const hand = this.spraying();
    if (hand) {
      this.emit += RATE * dt;
      const { dir, muzzle } = this.barrel();
      const side = new V3().crossVectors(dir, AY).normalize(), up = new V3().crossVectors(side, dir).normalize();
      while (this.emit >= 1) {
        this.emit -= 1;
        const k = this.shot++, r = SPREAD * Math.sqrt((k % 37 + 0.5) / 37), ang = k * 2.39996;
        const d = dir.clone().addScaledVector(side, Math.cos(ang) * r).addScaledVector(up, Math.sin(ang) * r).normalize();
        const drop = this.drops[this.next++ % POOL];
        drop.on = true; drop.p.copy(muzzle); drop.v.copy(d).multiplyScalar(V_WATER * (1 + 0.012 * Math.sin(k * 1.7)));
      }
      if (Math.floor(now * 10) !== this._buzz) { this._buzz = Math.floor(now * 10); for (const x of this.holds) x.hand.pulse(0.1, 25); }
    } else this.emit = 0;
    // flying droplets
    const live = this.tg.filter(t => t.vis && t.done < 0 && Math.abs(t.cur.x) < XV);
    const B = this.bridge;
    for (const d of this.drops) {
      if (!d.on) continue;
      const pz = d.p.z, py = d.p.y, px = d.p.x;
      d.v.y -= 9.81 * dt;
      d.p.addScaledVector(d.v, dt);
      if (B && pz > B.z && d.p.z <= B.z) {
        const f = (pz - B.z) / (pz - d.p.z), x = px + (d.p.x - px) * f, y = py + (d.p.y - py) * f;
        if (!this.bridgeOpen(x, y)) { d.on = false; this.splash(new V3(x, y, B.z + 0.02), 0.1); continue; }
      }
      let hit = null;
      for (const t of live) {
        const lx = (d.p.x - t.cur.x) / t.e[0], ly = (d.p.y - t.cur.y - t.cy) / t.e[1], lz = (d.p.z - t.cur.z) / t.e[2];
        if (lx * lx + ly * ly + lz * lz <= 1) { hit = t; break; }
        if (t.fig) { const fx = (d.p.x - t.cur.x) / t.fig[0], fy = (d.p.y - t.cur.y - t.fig[3]) / t.fig[1], fz = (d.p.z - t.cur.z) / t.fig[2]; if (fx * fx + fy * fy + fz * fz <= 1) { hit = t; break; } }
      }
      if (hit) { d.on = false; this.wet(hit, d.p); continue; }
      if (d.p.y < WATER_Y + 0.005) { d.on = false; if (d.p.z < -1.2) this.splash(d.p, 0.06); continue; }
      if (d.p.z < -5.8 || Math.abs(d.p.x) > 2.3) d.on = false;
    }
  }
  splash(p, k) {
    const now = this.game.phys.time;
    if (now - this.splashT < 0.12) return;
    this.splashT = now;
    const w = this.kit.toWorld(p);
    this.game.fx?.burst?.('splash', w, this.pal.white, k * 4);
    this.game.audio?.play('drip', { pos: w, strength: 0.15 });
  }
  wet(t, p) {
    t.soak++; t.wob = 1; t.wetT = this.lastHit = this.game.phys.time;
    const now = this.game.phys.time;
    if (now - this.hitFx > 0.1) {
      this.hitFx = now;
      const w = this.kit.toWorld(p);
      this.game.fx?.burst?.('splash', w, this.pal.white, 0.5);
      this.game.audio?.play('drip', { pos: w, strength: 0.35 });
      for (const x of this.holds) x.hand.pulse(0.22, 18);
    }
    if (t.soak >= t.need) this.soakIt(t);
  }
  soakIt(t) {
    t.done = this.game.phys.time;
    const at = this.kit.toWorld(t.cur.clone().add(new V3(0, 0.55, 0)));
    this.game.audio?.play('splash', { pos: at, strength: 0.9 });
    this.game.audio?.play({ duck: 'squeak', lantern: 'ding', gondola: 'bell', gold: 'cheer' }[t.kind], { pos: at, strength: 0.7 });
    this.game.fx?.burst?.('splash', at, this.pal.white, 1.2);
    this.soaked.push(t.kind);
    this.log.push({ ev: 'soak', kind: t.kind, t: this.turnTime });
    if (t.gold) {
      this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.later(1.6, () => this.endRound(true));
    } else {
      // a gentle curve: the first targets count the most, so a young player's few soaks still add up
      this.raw += t.pts;
      const sc = Math.round(99 * Math.min(1, this.raw / this.full) ** CURVE), add = Math.max(1, sc - this.shown);
      this.shown += add;
      this.award(add, { duck: 'duck', lantern: 'lantern', gondola: 'gondola' }[t.kind], at);
    }
    this.summary();
  }
  summary() {
    const n = k => this.soaked.filter(x => x === k).length;
    this.detail = `Soaked ${this.soaked.length - n('gold')}: ${n('gondola')} gondolas, ${n('lantern')} lanterns, ${n('duck')} ducks${n('gold') ? ' + GOLD' : ''}`;
  }
  endRound(ace = false) {
    if (this.ended) return;
    this.ended = true;
    if (!ace) this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.6, -1]) });
    this.summary();
    if (!this.soaked.length) this.detail = 'Nothing soaked this time';
    this.later(1.0, () => this.clear());
  }

  // ------------------------------------------------------------------ drawing
  drawTargets() {
    const m = new THREE.Matrix4(), q = new Q(), e = new THREE.Euler(), pos = new V3(), sc = new V3(), col = new THREE.Color(), wetC = new THREE.Color(0x56606c);
    const now = this.game.phys.time;
    for (const t of this.tg) {
      if (!t.vis) { t.im.setMatrixAt(t.idx, m.makeScale(0, 0, 0)); continue; }
      let yaw = t.dir < 0 ? Math.PI : 0, sink = 0, roll = 0;
      const bob = 0.012 * Math.sin(now * 2.1 + t.ts * 1.7);
      if (t.done >= 0) {
        const u = now - t.done, a = clamp(u / 0.9, 0, 1);
        yaw += 2 * Math.PI * a * a * (3 - 2 * a);
        sink = clamp((u - 0.8) / 0.7, 0, 1) * 0.4;
      }
      if (t.wob > 0) roll = Math.sin(now * 30) * 0.12 * t.wob;
      pos.set(t.cur.x, WATER_Y + bob - sink, t.z);
      q.setFromEuler(e.set(roll * 0.6, yaw, roll, 'YXZ'));
      sc.setScalar(1);
      t.im.setMatrixAt(t.idx, m.compose(pos, q, sc));
      const f = t.done >= 0 ? 1 : clamp(t.soak / t.need, 0, 1);
      t.im.setColorAt(t.idx, col.setRGB(1, 1, 1).lerp(wetC, f * 0.55));
    }
    for (const k in this.inst) { this.inst[k].instanceMatrix.needsUpdate = true; if (this.inst[k].instanceColor) this.inst[k].instanceColor.needsUpdate = true; }
  }
  drawDrops() {
    const m = new THREE.Matrix4(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < POOL; i++) { const d = this.drops[i]; this.dropMesh.setMatrixAt(i, d.on ? m.makeTranslation(d.p.x, d.p.y, d.p.z) : hide); }
    this.dropMesh.instanceMatrix.needsUpdate = true;
  }

  finish() { this.holds = []; super.finish(); }
  aimTargets() { return this.tg.filter(t => t.vis && t.done < 0).map(t => this.kit.toWorld(t.cur.clone().add(new V3(0, t.cy, 0)))); }

  // ------------------------------------------------------------------ a scripted player, hands through the driver
  // Takes the handle on its side (practised players take both, which steadies the stream), waits for GO, then picks a
  // target (the golden gondola whenever it is in view, otherwise the one nearest its aim, practised players preferring
  // the ones worth more), swings the cannon onto where it will be when the water arrives, and holds the trigger while
  // it is on. Its first aim at each new target is off by a little (by skill) and it walks the stream on by watching the
  // splashes; its hands shake a little. Behind the bridge it waits for a gondola to reach an arch.
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd), sx = this.side === -1 ? -1 : 1;
    const side = sx < 0 ? 'left' : 'right', oside = sx < 0 ? 'right' : 'left';
    const P = { bias: bySkill(skill, BOT.bias), shake: bySkill(skill, BOT.shake), fix: bySkill(skill, BOT.fix), react: bySkill(skill, BOT.react), slew: bySkill(skill, BOT.slew), lead: clamp(bySkill(skill, BOT.lead), 0, 1), both: skill >= 0.55 };
    const h = d.hand(side), oh = d.hand(oside);
    const handTo = (hh, l) => this.kit.toWorld(l).sub(hh.holdOffset.clone().applyQuaternion(hh.quat));
    await d.move(side, handTo(h, this.gripAt(sx)), 0.45);
    await d.set(side, 'grip', 1);
    if (P.both) { await d.move(oside, handTo(oh, this.gripAt(-sx)), 0.4); await d.set(oside, 'grip', 1); }
    await d.wait(side, 0.05);
    if (!this.holds.length) { await d.set(side, 'grip', 0); return; }
    const waves = [0, 1].map(() => [0, 1, 2].map(() => ({ f: 0.5 + rnd() * 3, ph: rnd() * 6.3, a: 0.4 + rnd() * 0.6 })));
    const shake = t => waves.map(ax => ax.reduce((s, w) => s + w.a * Math.sin(w.f * 6.283 * t + w.ph), 0) * P.shake / 1.3);
    let tgt = null, offY = 0, offP = 0, lag = 0, wait = 0, onT = 0, cy = this.yaw, cp = this.pitch;
    await d.custom(side, (hh, t, dt) => {
      if (!alive() || this.ended) { hh.trigger = 0; oh.trigger = 0; return true; }
      const now = this.game.phys.time, s = this.clock(now);
      if (s < -0.2) { this.place(hh, oh, cy, cp, sx, P.both); return false; }
      const goldUp = this.gold.done < 0 && tgt !== this.gold && this.reachable(this.gold, s) && Math.abs(-this.gold.dir * XS + this.gold.dir * this.gold.v * (s - this.gold.ts)) < XV + 0.3;
      if (!tgt || tgt.done >= 0 || !this.reachable(tgt, s) || goldUp) {
        tgt = this.botPick(skill, rnd, s, cy, cp);
        offY = P.bias * g(); offP = P.bias * g() * 0.8; lag = 1 - P.lead; wait = P.react * (0.7 + 0.6 * rnd()); onT = 0;
      }
      let want = null, fire = false;
      if (tgt) {
        const sol = this.botSolve(tgt, s, 1 - lag);
        if (sol) { want = sol; fire = sol.open; } else tgt = null;
      }
      if (wait > 0) { wait -= dt; fire = false; }
      const [sy, sp] = shake(t);
      if (want) {
        const wy = want.yaw + offY + sy, wp = want.pitch + offP + sp, step = P.slew * dt;
        cy += clamp(wy - cy, -step, step); cp += clamp(wp - cp, -step, step);
        const close = Math.abs(wy - cy) + Math.abs(wp - cp) < 0.06;
        fire = fire && close;
        // watching where the splashes land, they walk the stream onto the target
        if (fire) { onT += dt; if (onT > want.tf + 0.1) { const k = Math.exp(-P.fix * dt); offY *= k; offP *= k; lag *= Math.exp(-P.fix * 0.5 * dt); } }
      }
      cy = clamp(cy, -YAW_MAX, YAW_MAX); cp = clamp(cp, PITCH_MIN, PITCH_MAX);
      this.place(hh, oh, cy, cp, sx, P.both);
      hh.trigger = fire && s >= 0 ? 1 : 0;
      return false;
    });
    d.hand(side).trigger = 0; oh.trigger = 0;
    await d.set(side, 'grip', 0);
    if (P.both) await d.set(oside, 'grip', 0);
  }
  // put the bot's hand(s) on the grips for these angles
  place(hh, oh, yaw, pitch, sx, both) {
    const at = (hand, s) => this.kit.toWorld(this.gripAt(s, yaw, pitch)).sub(hand.holdOffset.clone().applyQuaternion(hand.quat));
    hh.pos.copy(at(hh, sx)); hh.aimPos.copy(hh.pos);
    if (both) { oh.pos.copy(at(oh, -sx)); oh.aimPos.copy(oh.pos); }
  }
  // still worth going for: floating in view long enough for the water to get there
  reachable(t, s) {
    if (t.done >= 0 || s < t.ts) return false;
    const x = -t.dir * XS + t.dir * t.v * (s - t.ts + 0.6);
    return t.dir * x < XV - 0.1 && t.dir * x > -XS;
  }
  botPick(skill, rnd, s, cy, cp) {
    const list = this.tg.filter(t => this.reachable(t, s) && Math.abs(-t.dir * XS + t.dir * t.v * (s - t.ts)) < XV + 0.3);
    if (!list.length) return null;
    const gold = list.find(t => t.gold);
    if (gold) return gold;
    let best = null, bc = Infinity;
    for (const t of list) {
      const sol = this.botSolve(t, s, 1);
      if (!sol) continue;
      // behind the bridge: only worth it when it will be in an arch soon
      if (this.bridge && t.z < this.bridge.z && !sol.soon) continue;
      const cost = Math.abs(sol.yaw - cy) + Math.abs(sol.pitch - cp) - (skill > 0.5 ? 0.04 * t.pts : 0) + rnd() * 0.15;
      if (cost < bc) { bc = cost; best = t; }
    }
    return best;
  }
  // the angles that land water on target t now (leading it by `lead` of the water's flight time); `open` when the path
  // is clear (always, except behind the bridge, where the target must be in an arch when the water gets there)
  botSolve(t, s, lead) {
    let tf = 0.4, sol = null, aimX = 0;
    for (let k = 0; k < 3; k++) {
      aimX = -t.dir * XS + t.dir * t.v * (s - t.ts + tf * lead);
      sol = this.solveAt(new V3(aimX, WATER_Y + t.cy + 0.02, t.z));
      if (!sol) return null;
      tf = sol.tf;
    }
    sol.open = true; sol.soon = true;
    if (this.bridge && t.z < this.bridge.z) {
      const B = this.bridge, xNow = -t.dir * XS + t.dir * t.v * (s - t.ts + tf);
      const inArch = x => B.arches.some(a => Math.abs(x - a) < B.hw - 0.12);
      sol.open = inArch(xNow);
      // the next arch it will reach within 2 s: pre-aim there
      if (!sol.open) {
        sol.soon = false;
        for (let u = 0; u < 2; u += 0.05) {
          const x = xNow + t.dir * t.v * u;
          if (inArch(x)) { const pre = this.solveAt(new V3(x, WATER_Y + t.cy + 0.02, t.z)); if (pre) { pre.open = false; pre.soon = true; return pre; } break; }
        }
      }
    }
    return sol;
  }
  // yaw and pitch that put the stream's middle on point T (booth-local), and the water's flight time
  solveAt(T) {
    const yaw = Math.atan2(T.x - PIVOT.x, -(T.z - PIVOT.z));
    let pitch = 0;
    for (let k = 0; k < 6; k++) {
      const m = PIVOT.clone().addScaledVector(dirOf(yaw, pitch), MUZ);
      const dx = Math.hypot(T.x - m.x, T.z - m.z), dy = T.y - m.y, v2 = V_WATER * V_WATER;
      const disc = v2 * v2 - 9.81 * (9.81 * dx * dx + 2 * dy * v2);
      if (disc < 0) return null;
      pitch = Math.atan2(v2 - Math.sqrt(disc), 9.81 * dx);
    }
    if (pitch < PITCH_MIN - 0.02 || pitch > PITCH_MAX + 0.02 || Math.abs(yaw) > YAW_MAX + 0.02) return null;
    const m = PIVOT.clone().addScaledVector(dirOf(yaw, pitch), MUZ);
    return { yaw, pitch, tf: Math.hypot(T.x - m.x, T.z - m.z) / (V_WATER * Math.cos(pitch)) };
  }
}

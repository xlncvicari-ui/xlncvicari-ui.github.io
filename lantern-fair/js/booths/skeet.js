// LANTERN SKEET: skeet shooting with paper lanterns. Pick up the little fair rifle (grip) and call "Pull!" with A / X
// on the gun hand: a paper lantern pops out of a trap house on one side, arcs up across the sky in front of you, then
// opens and drifts slowly down. Pull the trigger: the rifle fires a burst of five soft foam pellets in a small cross,
// so a near miss can still clip it. Hit a lantern and it bursts into sparkles with a soft pop. Don't call, and the next
// lantern comes by itself a moment after the last one is gone (so a small kid only has to point and squeeze).
// Two shells per call (shown on the side of the rifle; the Doubles Field gets three for most pairs). Steady the rifle
// with your other hand on the fore-end (grip it) and it aims along the line between your hands, like a real one.
// Real-life trick: swing through. Start behind the lantern, move the barrel along its path, pass it, and squeeze while
// the barrel keeps moving: the pellets need a moment to get there, so you lead it. Shoot early on the rise, while it's
// still near, or late as it floats down slowly; the top of the arc is where it moves sideways fastest.
// Here: pellets leave at 30 m/s with drag and gravity, the rifle is zeroed at 4.8 m (it shoots a hair above the barrel
// line so the pellets land on it out there), and hits are judged along each pellet's path every physics step.
// Points: 7 per lantern, twelve lanterns a turn (84 at most). ACE: break the small GOLD lantern (one per turn, in the
// doubles at the end, on the quick line).
// Layouts: LEFT AND RIGHT (singles from a trap house on each side, then two doubles); HIGH HOUSE (a tall tower floats
// high slow lanterns across, a low house throws quick rising ones; then doubles); DOUBLES FIELD (six pairs: two from
// one house a moment apart, crossing pairs, and the gold in the last).
// Bots (tests/sim.mjs): practised and casual shooters call Pull, young kids wait for the auto launch; aim, lead and
// reaction errors grow for less practised shooters.
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { Booth } from './base.js';
import { assist } from '../core/throw.js';

const V_SHOT = 30, DRAG = 0.012, G = 9.81;               // pellet muzzle speed (m/s), air drag (1/m), gravity
const PR = 0.008, PELLETS = 5, SPREAD = 0.019;          // pellet radius, pellets per shot, cross pattern half-angle (rad)
const ZERO_D = 4.8;                                     // the rifle is zeroed here (m)
const POOL = 40, LIFE = 0.9;                            // pellets alive at once, how long a pellet flies (s)
// Held like a real pistol: the barrel points exactly along the controller's pointing ray (the line Quest draws from the
// front of the controller, the way people point). The grip pose is tipped up along the handle, so a fixed pitch from it
// (the old -0.3 rad) never quite matched. Off the headset (tests, desktop) the grip is the pointing ray.
const aimRel = (game, h, out = new Q()) => game.input.mode === 'xr' && h?.connected ? out.copy(h.quat).invert().multiply(h.aimQuat).normalize() : out.identity();
const MUZZLE = new V3(0, 0.05, -0.43);                  // in the rifle's own frame (barrel along -z)
const FORE = new V3(0, 0.025, -0.24);                   // the fore-end, where a steadying hand goes
const FORE_R = 0.12;
const R_LAN = 0.08, R_GOLD = 0.045;                     // paper lantern radius; the gold one is small
const LG = 9.81, LK = 0.05, VT = 0.9, FALL_K = 3.5, DRIFT_K = 1.4, END_Y = 0.95;   // lantern flight: up like a disc, down like a parachute
const PULL_DELAY = 0.35, AUTO_FIRST = 1.8, AUTO_GAP = 1.0, CYCLE = 0.16;
const PTS = 7;
const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0), AZ = new V3(0, 0, 1);
const lookQ = (dir, up = AY) => {
  const z = dir.clone().normalize().negate();
  let x = new V3().crossVectors(up, z); if (x.lengthSq() < 1e-8) x = new V3(1, 0, 0); x.normalize();
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V3().crossVectors(z, x), z));
};
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// the zero: how far the shot is tipped up from the barrel so it crosses the barrel line at ZERO_D
const ZERO = (() => { let p = 0, v = V_SHOT, y = 0, vy = 0, x = 0; const dt = 1 / 240; while (x < ZERO_D) { const k = Math.max(0, 1 - DRAG * v * dt); v *= k; vy = vy * k - G * dt; x += v * dt; y += vy * dt; p++; } return Math.atan2(-y, ZERO_D); })();

// Layouts. houses: where lanterns come out (x, y, z; face: which way the window looks, 1 = +x). launches: what one call
// sends: shells, and the lanterns (house, launch velocity, delay after the call, gold).
const LAYOUTS = [
  { name: 'Left and Right', houses: { L: { x: -1.85, y: 1.25, z: -4.4, face: 1 }, R: { x: 1.85, y: 1.25, z: -4.4, face: -1 } },
    launches: [
      [2, ['L', [3.6, 5.2, 0.3]]], [2, ['R', [-3.6, 5.2, 0.3]]], [2, ['L', [3.0, 5.8, -0.3]]], [2, ['R', [-3.1, 5.7, -0.2]]],
      [2, ['L', [4.0, 4.6, 0.5]]], [2, ['R', [-4.0, 4.8, 0.4]]], [2, ['L', [3.3, 6.0, 0.0]]], [2, ['R', [-3.4, 5.9, 0.1]]],
      [2, ['L', [3.4, 5.4, 0.2]], ['R', [-3.4, 5.4, 0.2]]],
      [2, ['L', [3.6, 5.6, -0.1]], ['R', [-4.3, 4.6, 0.3], 0.15, true]],
    ] },
  { name: 'High House', houses: { H: { x: -1.95, y: 2.75, z: -4.9, face: 1, tall: true }, L: { x: 1.85, y: 1.0, z: -3.7, face: -1 } },
    launches: [
      [2, ['H', [2.4, 1.4, 0.35]]], [2, ['L', [-4.2, 5.6, -0.3]]], [2, ['H', [2.8, 1.0, 0.2]]], [2, ['L', [-3.8, 6.0, -0.5]]],
      [2, ['H', [2.2, 1.8, 0.5]]], [2, ['L', [-4.5, 5.3, -0.2]]], [2, ['H', [2.6, 1.3, 0.1]]], [2, ['L', [-4.0, 5.8, -0.4]]],
      [2, ['H', [2.5, 1.5, 0.3]], ['L', [-4.1, 5.7, -0.3]]],
      [2, ['H', [2.7, 1.2, 0.2]], ['L', [-4.1, 5.3, -0.2], 0.25, true]],
    ] },
  { name: 'Doubles Field', houses: { L: { x: -1.85, y: 1.25, z: -4.5, face: 1 }, R: { x: 1.85, y: 1.25, z: -4.5, face: -1 } },
    launches: [
      [3, ['L', [3.6, 5.2, 0.3]], ['L', [2.8, 6.0, -0.2], 0.45]],
      [3, ['R', [-3.6, 5.2, 0.3]], ['R', [-2.9, 5.9, -0.1], 0.45]],
      [2, ['L', [3.4, 5.5, 0.2]], ['R', [-3.4, 5.5, 0.2]]],
      [3, ['R', [-3.8, 5.0, 0.4]], ['L', [3.1, 5.8, -0.2], 0.55]],
      [3, ['L', [4.0, 4.8, 0.3]], ['L', [3.2, 5.7, 0.0], 0.4]],
      [2, ['R', [-3.5, 5.5, 0.1]], ['L', [4.3, 4.6, 0.3], 0.2, true]],
    ] },
];

// a lantern's whole flight, sampled at 120 Hz (booth-local)
function flight(h, v0) {
  const p = new V3(h.x + h.face * 0.2, h.y + 0.05, h.z), v = new V3(...v0), dt = 1 / 120, pts = [];
  for (let t = 0; t < 5; t += dt) {
    pts.push(p.x, p.y, p.z);
    if (v.y > 0) { const s = v.length(); v.multiplyScalar(Math.max(0, 1 - LK * s * dt)); v.y -= LG * dt; }
    else { v.y += (-VT - v.y) * (1 - Math.exp(-FALL_K * dt)); const k = Math.exp(-DRIFT_K * dt); v.x *= k; v.z *= k; }
    p.addScaledVector(v, dt);
    if ((p.y < END_Y && v.y < 0) || Math.abs(p.x) > 2.45) break;
  }
  return new Float32Array(pts);
}

export default class LanternSkeet extends Booth {
  static info = {
    id: 'skeet', name: 'Lantern Skeet', icon: 'target',
    how: 'Pick up the rifle, press A to call Pull!, swing through and squeeze.', ace: 'Break the little gold lantern',
    items: 12, shell: { w: 4.4, d: 6, h: 2.6 }, wrap: 1.0,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  // ------------------------------------------------------------------ build
  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    // a strip of meadow for the field, a few painted hay bales, the trap houses
    k.box(4.2, 0.02, 4.9, [0, 0.11, -3.4], p.green, { shade: 0.05 });
    for (const [x, z] of [[-1.2, -5.4], [0.9, -5.5], [-0.1, -5.6]]) { k.cyl(0.22, 0.22, 0.34, [x, 0.29, z], p.yellow, { rot: [0, 0, Math.PI / 2], seg: 12 }); k.torus(0.22, 0.012, [x - 0.1, 0.29, z], p.wood, { rot: [0, Math.PI / 2, 0], seg: 16 }); k.torus(0.22, 0.012, [x + 0.1, 0.29, z], p.wood, { rot: [0, Math.PI / 2, 0], seg: 16 }); }
    for (const id in L.houses) this.buildHouse(L.houses[id]);
    // the lanterns of a turn, one table of positions each
    this.lan = [];
    L.launches.forEach(([shells, ...ls], li) => ls.forEach(([hid, v, delay = 0, gold = false]) => {
      this.lan.push({ li, gold: !!gold, r: gold ? R_GOLD : R_LAN, path: flight(L.houses[hid], v), delay, house: hid, t0: null, hit: false, done: false, c: new V3(), on: false });
    }));
    this.launches = L.launches.map(([shells], li) => ({ shells, lan: this.lan.filter(l => l.li === li) }));
    this.makeLanterns();
    // pellets: flown by the booth (no physics bodies), drawn as one instanced mesh
    this.pel = Array.from({ length: POOL }, () => ({ on: false, p: new V3(), v: new V3(), age: 0 }));
    this.pelMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(PR, 8, 6), this.game.material(p.accent, 'matte'), POOL);
    this.pelMesh.frustumCulled = false;
    this.root.add(this.pelMesh);
    this.items.push(this.makeGun());
    this.gun.index = 0;
    this.shells = 0; this.cycleT = 0; this.kick = 0; this.heldT = 0; this.support = null;
    this.onStep(dt => this.step(dt));
    this.step(0);
  }
  // a little striped trap house with a dark window toward the field (the tall one stands on stilts with a ladder)
  buildHouse(h) {
    const k = this.kit, p = this.pal, f = h.face, base = h.tall ? h.y - 0.35 : 0.12;
    const bx = h.x - f * 0.12, top = h.y + 0.3;
    if (h.tall) {
      for (const dx of [-0.2, 0.2]) for (const dz of [-0.2, 0.2]) k.cyl(0.03, 0.035, base, [bx + dx, base / 2, h.z + dz], p.post, { seg: 6 });
      k.box(0.5, 0.05, 0.5, [bx, base, h.z], p.wood, {});
      for (let i = 0; i < 7; i++) k.box(0.3, 0.025, 0.03, [bx, 0.3 + i * (base - 0.3) / 6, h.z + 0.27], p.wood, {});
      for (const dx of [-0.14, 0.14]) k.box(0.025, base, 0.025, [bx + dx, base / 2, h.z + 0.27], p.wood, {});
    }
    k.box(0.5, top - base, 0.5, [bx, (top + base) / 2, h.z], p.cloth1, {});
    for (let i = 0; i < 4; i++) k.box(0.505, (top - base) / 8, 0.505, [bx, base + (top - base) * (i * 2 + 1.5) / 8, h.z], p.cloth2, {});
    k.cone(0.42, 0.28, [bx, top + 0.14, h.z], p.trim, { seg: 4, rot: [0, Math.PI / 4, 0] });
    k.sphere(0.04, [bx, top + 0.3, h.z], p.gold, {});
    // the window the lanterns fly out of, with a lit frame
    k.box(0.02, 0.24, 0.3, [bx + f * 0.255, h.y + 0.05, h.z], p.dark, {});
    k.box(0.03, 0.03, 0.36, [bx + f * 0.26, h.y + 0.19, h.z], p.trim, {});
    k.box(0.03, 0.03, 0.36, [bx + f * 0.26, h.y - 0.09, h.z], p.trim, {});
    for (let i = 0; i < 5; i++) k.sphere(0.016, [bx + f * 0.27, h.y + 0.23, h.z - 0.16 + i * 0.08], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
  }

  // ------------------------------------------------------------------ the lanterns (paper, a gold cap and base, a tassel)
  makeLanterns() {
    const p = this.pal, mk = (r, paper, band) => {
      const s = r / 0.11, prof = [[0.03, -0.095], [0.075, -0.082], [0.1, -0.045], [0.11, 0], [0.1, 0.045], [0.075, 0.082], [0.03, 0.095]].map(([a, b]) => new THREE.Vector2(a * s, b * s));
      const parts = [{ geom: new THREE.LatheGeometry(prof, 14), color: paper }];
      for (const y of [-0.05, 0, 0.05]) parts.push({ geom: new THREE.TorusGeometry(Math.sqrt(Math.max(0, 0.0121 - y * y * 1.4)) * s + 0.002, 0.003 * s, 4, 18), color: band, pos: [0, y * s, 0], rot: [Math.PI / 2, 0, 0] });
      parts.push({ geom: new THREE.CylinderGeometry(0.034 * s, 0.034 * s, 0.022 * s, 12), color: p.gold, pos: [0, 0.1 * s, 0] });
      parts.push({ geom: new THREE.CylinderGeometry(0.034 * s, 0.034 * s, 0.022 * s, 12), color: p.gold, pos: [0, -0.1 * s, 0] });
      parts.push({ geom: new THREE.ConeGeometry(0.014 * s, 0.07 * s, 6), color: band, pos: [0, -0.15 * s, 0], rot: [Math.PI, 0, 0] });
      parts.push({ geom: new THREE.SphereGeometry(0.05 * s, 8, 6), color: p.bulb, pos: [0, 0, 0], glow: true });
      return merged(parts);
    };
    // every lantern has a red slot; the gold one also has a gold slot 
    const gold = this.lan.filter(l => l.gold);
    this.lanMesh = new THREE.InstancedMesh(mk(R_LAN, p.red, p.yellow), this.game.material(0, 'vertex'), this.lan.length);
    this.goldMesh = new THREE.InstancedMesh(mk(R_GOLD, p.gold, p.white), this.game.material(0, 'vertex'), Math.max(1, gold.length));
    this.lan.forEach((l, i) => { l.idx = i; });
    gold.forEach((l, i) => { l.idxG = i; });
    for (const m of [this.lanMesh, this.goldMesh]) { m.frustumCulled = false; this.root.add(m); }
  }

  // ------------------------------------------------------------------ the rifle
  makeGun() {
    const p = this.pal;
    const parts = [
      { geom: new THREE.BoxGeometry(0.03, 0.09, 0.04), color: p.wood, pos: [0, -0.03, 0.012], rot: [-0.3, 0, 0] },              // pistol grip
      { geom: new THREE.BoxGeometry(0.036, 0.06, 0.2), color: p.wood, pos: [0, -0.005, 0.15], rot: [0.18, 0, 0] },              // stock
      { geom: new THREE.BoxGeometry(0.04, 0.075, 0.025), color: p.dark, pos: [0, -0.022, 0.255], rot: [0.18, 0, 0] },           // butt plate
      { geom: new THREE.BoxGeometry(0.04, 0.05, 0.14), color: p.metal, pos: [0, 0.035, -0.02] },                                  // receiver
      { geom: new THREE.CylinderGeometry(0.013, 0.013, 0.34, 12), color: p.red, pos: [0, 0.05, -0.26], rot: [Math.PI / 2, 0, 0] }, // barrel
      { geom: new THREE.CylinderGeometry(0.016, 0.016, 0.02, 12), color: p.gold, pos: [0, 0.05, -0.42], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.034, 0.03, 0.16), color: p.wood, pos: [0, 0.022, -0.24] },                                 // fore-end
      { geom: new THREE.SphereGeometry(0.006, 6, 4), color: p.gold, pos: [0, 0.066, -0.415] },                                    // front bead
      { geom: new THREE.TorusGeometry(0.02, 0.004, 4, 12, Math.PI), color: p.metal, pos: [0, -0.003, -0.03], rot: [0, Math.PI / 2, Math.PI] },
      { geom: new THREE.BoxGeometry(0.008, 0.024, 0.01), color: p.dark, pos: [0, 0.0, -0.032], rot: [0.3, 0, 0] },
      { geom: new THREE.BoxGeometry(0.044, 0.012, 0.03), color: p.gold, pos: [0, 0.064, 0.03] },                                  // call button (A / X)
    ];
    const t = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), [0.4, 1.2, 0.5], [
      { type: 'box', hx: 0.018, hy: 0.045, hz: 0.02, pos: new V3(0, -0.03, 0.012) },
      { type: 'box', hx: 0.02, hy: 0.03, hz: 0.12, pos: new V3(0, 0.035, 0.05) },
    ], { mat: 'wood', mass: 0.6 });
    const gun = this.item(t, { kind: 'rifle', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.12 });
    // two foam shells on the side show what's loaded
    this.shellMeshes = [0, 1, 2].map(i => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.035, 8).rotateX(Math.PI / 2), this.game.material(p.accent, 'gloss'));
      m.position.set(0.024, 0.04, -0.06 + i * 0.026 - 0.026); t.mesh.add(m); return m;
    });
    this.gun = gun;
    return gun;
  }
  // the rifle rests on a forked stand at your side
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal;
    k.cyl(0.025, 0.03, 0.95, [0, 0.475, 0], p.post, { seg: 8 });
    k.box(0.1, 0.03, 0.5, [0, 0.96, -0.06], p.wood);
    for (const z of [-0.22, 0.1]) for (const s of [-1, 1]) k.box(0.012, 0.06, 0.02, [s * 0.025, 1.0, z], p.trim);
    k.commit();
    return g;
  }
  slotPos() { return this.tray.localToWorld(new V3(0, 1.03, 0)); }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }
  pointedItem(h) {
    const g = this.gun;
    if (g.state !== 'rest') return null;
    const to = g.position.clone().sub(h.aimPos), along = to.dot(h.aimDir);
    if (along < 0 || along > 4) return null;
    return to.addScaledVector(h.aimDir, -along).length() < 0.15 ? g : null;
  }

  // The base makes info.items throwables in init(); this booth's only item is the rifle (made in build()), and
  // info.items is the number of lanterns, so the sign counts down the lanterns left. (-1: the base's "|| 3" default
  // would turn a 0 into three balls.)
  init() {
    this.info = { ...this.constructor.info, items: -1 };
    super.init();
    this.info = this.constructor.info;
    return this;
  }

  setup() {
    this.gun.index = 0;
    this.gun.rest(this.slotPos(), this.restQuat());
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = this.game.phys.time;
    this.cur = 0; this.phase = 'wait'; this.started = false; this.autoAt = Infinity; this.minPull = 0; this.launchAt = null;
    this.shells = 0; this.cycleT = 0; this.kick = 0; this.heldT = 0; this.support = null; this.endAt = null;
    this.hits = 0; this.shots = 0; this.detail = '';
    for (const l of this.lan) { l.t0 = null; l.hit = false; l.done = false; l.on = false; }
    for (const q of this.pel) q.on = false;
    this.step(0);
  }
  galleryTime() { return this.game.phys.time - (this.t0 || 0); }
  busy() { return this.phase === 'called' || this.lan.some(l => l.on) || this.pel.some(q => q.on); }

  // ------------------------------------------------------------------ where a lantern is (booth-local) at gallery time s
  pose(l, s, out = new V3()) {
    if (l.t0 == null || s < l.t0) return null;
    const P = l.path, n = P.length / 3, f = (s - l.t0) * 120;
    if (f >= n - 1) return null;
    const i = Math.floor(f), u = f - i;
    return out.set(P[i * 3] + (P[i * 3 + 3] - P[i * 3]) * u, P[i * 3 + 1] + (P[i * 3 + 4] - P[i * 3 + 1]) * u, P[i * 3 + 2] + (P[i * 3 + 5] - P[i * 3 + 2]) * u);
  }
  // time left in a lantern's flight
  lanLeft(l, s) { return l.t0 == null ? 0 : l.t0 + (l.path.length / 3 - 1) / 120 - s; }

  // ------------------------------------------------------------------ 120 Hz: lanterns fly, pellets fly and hit
  step(dt) {
    const s = this.galleryTime() + dt;
    const m = new THREE.Matrix4(), q = new Q(), e = new THREE.Euler(), one = new V3(1, 1, 1), zero = new V3(0, 0, 0);
    for (const l of this.lan) {
      if (l.t0 != null && !l.done && s >= l.t0) {
        const at = this.pose(l, s, l.c);
        if (!at) { l.done = true; l.on = false; this.lanLanded(l); }
        else l.on = true;
      }
      const gold = this.isGold(l);
      if (l.on && !l.hit) {
        const a = s - l.t0;
        q.setFromEuler(e.set(Math.sin(a * 2.6 + l.idx) * 0.18, a * (gold ? 3.2 : 1.7), Math.cos(a * 2.1) * 0.14));
        m.compose(l.c, q, one);
      } else m.compose(l.c, q.identity(), zero);
      this.lanMesh.setMatrixAt(l.idx, gold ? m.clone().scale(zero) : m);
      if (l.gold) this.goldMesh.setMatrixAt(l.idxG, gold ? m : m.clone().scale(zero));
    }
    this.lanMesh.instanceMatrix.needsUpdate = true; this.goldMesh.instanceMatrix.needsUpdate = true;
    // pellets
    const p0 = new V3(), seg = new V3(), tmp = new V3();
    for (let i = 0; i < POOL; i++) {
      const pe = this.pel[i];
      if (pe.on && dt > 0) {
        p0.copy(pe.p);
        const V = pe.v.length(), k = Math.max(0, 1 - DRAG * V * dt);
        pe.v.multiplyScalar(k); pe.v.y -= G * dt;
        pe.p.addScaledVector(pe.v, dt); pe.age += dt;
        seg.subVectors(pe.p, p0);
        const L2 = seg.lengthSq();
        for (const l of this.lan) {
          if (!l.on || l.hit) continue;
          const u = L2 > 0 ? clamp(tmp.subVectors(l.c, p0).dot(seg) / L2, 0, 1) : 0;
          if (tmp.copy(p0).addScaledVector(seg, u).distanceTo(l.c) <= (this.isGold(l) ? R_GOLD : R_LAN) + PR) { this.burst(l); pe.on = false; break; }
        }
        if (pe.age > LIFE || pe.p.y < 0.1 || pe.p.z < -6.4 || Math.abs(pe.p.x) > 2.6) pe.on = false;
      }
      this.pelMesh.setMatrixAt(i, m.compose(pe.p, q.identity(), pe.on ? one : zero));
    }
    this.pelMesh.instanceMatrix.needsUpdate = true;
  }
  isGold(l) { return l.gold; }
  burst(l) {
    const gold = this.isGold(l);
    l.hit = true; l.on = false; l.done = true;
    const at = this.kit.toWorld(l.c);
    this.hits++;
    this.game.audio?.play('pop', { pos: at, strength: 0.8 });
    this.game.fx?.burst?.('sparkle', at, gold ? this.pal.gold : this.pal.bulb, gold ? 2 : 1);
    this.game.fx?.burst?.('confetti', at, gold ? this.pal.gold : this.pal.red, 0.5);
    for (const h of this.game.input.hands) if (h.held === this.gun) h.pulse(0.35, 35);
    this.award(PTS, gold ? 'GOLD' : '', at.clone().add(new V3(0, 0.25, 0)));
    if (gold) { this.makeAce(at.clone().add(new V3(0, 0.45, 0))); this.game.fx?.burst?.('confetti', at, this.pal.gold, 1.5); }
    this.log.push({ ev: 'hit', li: l.li, gold, t: this.turnTime });
    this.detail = `${this.hits} of ${this.lan.length} lanterns${this.ace ? ' + GOLD' : ''}`;
  }
  lanLanded(l) {
    this.game.fx?.burst?.('dust', this.kit.toWorld(l.c), this.pal.cream, 0.3);
    this.log.push({ ev: 'lost', li: l.li, gold: this.isGold(l), t: this.turnTime });
  }

  // every frame, before the hands are read and again after a fresh pick-up: the barrel follows the pointing ray
  _hands(now) { this._aimHold(); super._hands(now); this._aimHold(); }
  _aimHold() { const g = this.gun; if (g?.hand && (g.state === 'held' || g.state === 'fetch')) aimRel(this.game, g.hand, g.holdQuat); }
  // ------------------------------------------------------------------ per frame: calling, firing, the rhythm
  tick(dt) {
    const g = this.gun, h = g.hand, gt = this.galleryTime();
    if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 7);
    if (this.cycleT > 0) this.cycleT -= dt;
    if (g.state === 'held' && h) {
      if (h.holdBtn === 'trigger') h.holdBtn = 'grip';
      this.heldT += dt;
      if (!this.started && this.state === 'play') { this.started = true; this.autoAt = gt + AUTO_FIRST; this.minPull = gt + 0.25; }
      if (this.state === 'play' && this.heldT > 0.12 && h.down('trigger')) this.fire(h);
      if (this.state === 'play' && h.down('a')) this.call(gt);
      this.steady(h);
    } else { this.heldT = 0; this.support = null; }
    if (this.state === 'play') {
      if (this.phase === 'wait' && this.started && gt >= this.autoAt) this.call(gt, true);
      if (this.phase === 'called' && gt >= this.launchAt - 1e-6) this.launch(gt);
      if (this.phase === 'fly' && this.launches[this.cur].lan.every(l => l.done)) {
        this.shells = 0;
        this.cur++;
        if (this.cur >= this.launches.length) {
          this.phase = 'end'; this.endAt = gt;
        }
        else { this.phase = 'wait'; this.autoAt = gt + AUTO_GAP; this.minPull = gt + 0.3; }
      }
      if (this.phase === 'end' && !this.pel.some(q => q.on)) { this.detail = `${this.hits} of ${this.lan.length} lanterns${this.ace ? ' + GOLD' : ''}`; this.clear(); }
    }
    this._show();
  }
  idleTick(dt) { if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 7); this._show(); }
  // "Pull!": the next lantern(s) come out a beat later
  call(gt, auto = false) {
    if (this.phase !== 'wait' || (!auto && gt < this.minPull)) return;
    this.phase = 'called'; this.launchAt = gt + (auto ? 0.05 : PULL_DELAY);
    const at = this.gun.position.clone().add(new V3(0, 0.3, 0));
    if (!auto) { this.game.fx?.say?.('Pull!', at); this.game.audio?.play('whistle', { pos: at, strength: 0.4 }); this.gun.hand?.pulse(0.2, 20); }
    this.log.push({ ev: 'call', auto, t: this.turnTime });
  }
  launch(gt) {
    const L = this.launches[this.cur];
    for (const l of L.lan) l.t0 = this.launchAt + l.delay;
    this.shells = L.shells; this.cycleT = 0;
    this.used += L.lan.length; this.signUpdate();
    this.phase = 'fly';
    const houses = new Set(L.lan.map(l => l.house));
    for (const id of houses) { const hh = this.L.houses[id]; const at = this.kit.toWorld([hh.x, hh.y, hh.z]); this.game.audio?.play('thunk', { pos: at, strength: 0.9 }); this.game.audio?.play('whoosh', { pos: at, strength: 0.5 }); }
    if (this.gun.hand) this.gun.hand.pulse(0.25, 25);   // the shells click in
    this.game.audio?.play('tick', { pos: this.gun.position, strength: 0.5 });
  }
  // a steadying hand on the fore-end: the rifle aims along the line between your hands
  steady(h) {
    const o = this.game.input.hands.find(x => x !== h);
    const q = this.gun.to.q, fore = FORE.clone().applyQuaternion(q).add(this.gun.to.p);
    if (!this.support && o && o.connected && !o.held && o.down('grip') && o.holdPoint().distanceTo(fore) < FORE_R) {
      this.support = o; o.pulse(0.3, 20); this.game.audio?.play('pick', { pos: fore });
    }
    if (this.support && (this.support.up('grip') || !this.support.connected || this.support.held)) this.support = null;
  }
  // the rifle's barrel orientation (world): from the gun hand, or along both hands while steadied
  barrelQ() {
    const g = this.gun, q = g.to.q.clone();
    if (!this.support) return q;
    const back = g.to.p, front = this.support.holdPoint();
    const want = front.clone().sub(back);
    if (want.length() < 0.12) return q;
    // the line between the hands is the fore-end line (its height under the barrel is small): keep the gun hand's roll
    const up = AY.clone().applyQuaternion(q);
    return lookQ(want.normalize(), up);
  }
  fire(h) {
    if (this.cycleT > 0) return;
    const q = this.barrelQ(), dir = new V3(0, 0, -1).applyQuaternion(q);
    const muz = MUZZLE.clone().applyQuaternion(q).add(this.gun.to.p);
    if (this.shells <= 0) { this.game.audio?.play('tick', { pos: muz, strength: 0.25 }); h.pulse(0.08, 10); return; }
    this.shells--; this.shots++; this.cycleT = CYCLE;
    const right = AX.clone().applyQuaternion(q), up = AY.clone().applyQuaternion(q);
    let v = dir.clone().applyAxisAngle(right, ZERO).multiplyScalar(V_SHOT);
    const lvl = this.player?.settings?.assist || 'off';
    if (lvl !== 'off') v = assist(muz, v, this.aimTargets(), lvl);
    const pl = this.kit.toLocal(muz), base = v.clone().applyQuaternion(this.invQ);
    const rl = right.clone().applyQuaternion(this.invQ), ul = up.clone().applyQuaternion(this.invQ);
    const offs = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let i = 0; i < PELLETS; i++) {
      const pe = this.pel.find(x => !x.on); if (!pe) break;
      const [a, b] = offs[i];
      pe.v.copy(base).applyAxisAngle(ul, a * SPREAD).applyAxisAngle(rl, b * SPREAD);
      pe.p.copy(pl); pe.age = 0; pe.on = true;
    }
    this.kick = 1;
    this.game.audio?.play('pop', { pos: muz, strength: 1 });
    this.game.audio?.play('skip', { pos: muz, strength: 0.3 });
    this.game.fx?.burst?.('dust', muz, this.pal.white, 0.4);
    h.pulse(0.8, 60); this.support?.pulse(0.45, 40);
    this.log.push({ ev: 'shot', t: this.turnTime });
  }
  afterPhysics() {
    super.afterPhysics();
    const g = this.gun;
    if (g.state === 'held') {
      if (this.support) g.obj.quaternion.copy(this.barrelQ());
      if (this.kick > 0) {
        const k = this.kick * this.kick;
        g.obj.quaternion.multiply(new Q().setFromAxisAngle(AX, 0.16 * k));
        g.obj.position.add(AZ.clone().applyQuaternion(g.obj.quaternion).multiplyScalar(0.03 * k));
      }
    }
  }
  _show() { this.shellMeshes.forEach((m, i) => { m.visible = this.state === 'play' && i < this.shells; }); }

  finish() {
    const g = this.gun;
    if (g.hand) { g.hand.held = null; g.hand.holdBtn = null; }
    this.toTray(g); this.support = null;
    for (const l of this.lan) l.on = false;
    for (const q of this.pel) q.on = false;
    this.step(0);
    super.finish();
  }
  toTray(it) { it.rest(this.slotPos(), this.restQuat()); }
  // where the aim helper and the bots look: each flying lantern a little ahead, where it will be when a pellet gets there
  aimTargets() {
    const s = this.galleryTime(), out = [];
    for (const l of this.lan) if (l.on && !l.hit) { const p = this.pose(l, s + 0.17) || l.c; out.push(this.kit.toWorld(p)); }
    return out;
  }

  // ------------------------------------------------------------------ a scripted shooter, through the hand driver
  // Picks up the rifle, calls Pull (practised and casual) or waits for the auto launch (kids), picks the lantern that
  // will be in a good spot first, swings with it (leading it by the pellets' flight time, with errors by skill) and
  // squeezes. A miss with a shell left gets a second try.
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd), sx = this.side || 1;
    const gs = sx === -1 ? 'left' : 'right';
    const P = {
      aim: bySkill(skill, [0.032, 0.018, 0.0105]), lead: bySkill(skill, [0.09, 0.05, 0.028]), react: bySkill(skill, [0.75, 0.45, 0.28]),
      hold: bySkill(skill, [0.5, 0.36, 0.26]), shake: bySkill(skill, [0.008, 0.004, 0.0015]), call: skill >= 0.45,
    };
    const handAt = this.kit.toWorld([sx * 0.12, 1.4, this.line - 0.3]);
    const holdInv = new Q();                               // the barrel is the pointing ray (see aimRel)
    await d.grab(gs, this.gun, handAt);
    while (alive() && this.phase !== 'end') {
      if (this.phase === 'wait') {
        if (P.call && this.galleryTime() >= this.minPull + 0.15 + rnd() * 0.4) { await d.set(gs, 'a', 1); await d.wait(gs, 0.05); await d.set(gs, 'a', 0); }
        await d.wait(gs, 0.05); continue;
      }
      if (this.phase === 'called') { await d.wait(gs, 0.03); continue; }
      if (this.shells <= 0) { await d.wait(gs, 0.05); continue; }
      const plan = this.pickShot(P, handAt);
      if (!plan) { await d.wait(gs, 0.05); continue; }
      const eYaw = g() * P.aim, ePitch = g() * P.aim, eL = g() * P.lead, ph = [rnd() * 6.3, rnd() * 6.3];
      let fired = false;
      await d.custom(gs, (h, t) => {
        if (!alive() || plan.l.done) return true;
        const sNow = this.galleryTime(), fireAt = Math.max(plan.fire, sNow);
        const aim = this.solveAim(handAt, plan.l, fireAt, eL);
        if (aim) {
          const dir = aim.clone().applyAxisAngle(AY, eYaw + P.shake * Math.sin(5.1 * t + ph[0]));
          const right = new V3().crossVectors(dir, AY).normalize();
          dir.applyAxisAngle(right, ePitch + P.shake * Math.sin(4.3 * t + ph[1]));
          h.quat.copy(lookQ(dir)).multiply(holdInv);
        }
        h.pos.copy(handAt); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        if (aim && t >= P.hold * 0.5 && sNow >= plan.fire - 1 / 120) { h.trigger = 1; fired = true; return true; }
        return t > P.hold + 3;
      });
      await d.wait(gs, 2 / 72);
      await d.set(gs, 'trigger', 0);
      if (!fired) continue;
      // watch the pellets land before the next shot
      let w = 0; while (alive() && this.pel.some(q => q.on) && w < 0.5) { await d.wait(gs, 1 / 72); w += 1 / 72; }
      await d.wait(gs, 0.05 + rnd() * 0.08);
    }
    let w = 0; while (alive() && w < 3) { await d.wait(gs, 0.1); w += 0.1; }
    await d.set(gs, 'grip', 0);
  }
  // the next lantern to swing on and the moment to squeeze (gallery time): the first one that will be well placed
  pickShot(P, handAt) {
    const s0 = this.galleryTime() + P.hold, opts = [];
    for (const l of this.lan) {
      if (l.hit || l.done || l.li !== this.cur || l.t0 == null) continue;
      const earliest = Math.max(s0, l.t0 + P.react);
      for (let s = earliest; s < earliest + 3; s += 1 / 60) {
        const at = this.pose(l, s + 0.18);
        if (!at) break;
        if (at.y > 1.25 && Math.abs(at.x) < 1.9 && this.lanLeft(l, s) > 0.3) { opts.push({ l, fire: s }); break; }
      }
    }
    if (!opts.length) return null;
    opts.sort((a, b) => a.fire - b.fire);
    return opts[0];
  }
  // the barrel direction (world) from a hand at handAt that puts the centre pellet on lantern l, squeezed at sFire;
  // eL: the shooter's lead error (s)
  solveAim(handAt, l, sFire, eL = 0) {
    let tf = 0.17, dir = null, aim = null;
    for (let k = 0; k < 4; k++) {
      const pl = this.pose(l, sFire + tf + eL) || this.pose(l, sFire);
      if (!pl) return dir;
      const target = this.kit.toWorld(pl);
      if (!aim) { aim = target.clone(); dir = target.clone().sub(handAt).normalize(); }
      const q = lookQ(dir), muz = MUZZLE.clone().applyQuaternion(q).add(handAt);
      const v = dir.clone().applyAxisAngle(AX.clone().applyQuaternion(q), ZERO).multiplyScalar(V_SHOT);
      const hit = this.predict(muz, v, target);
      if (!hit) break;
      tf = hit.t;
      aim.add(target.clone().sub(hit.p));
      dir = aim.clone().sub(muz).normalize();
    }
    return dir;
  }
  // a pellet's flight as step() flies it: where it passes the target (the plane square to its path)
  predict(p0, v0, target) {
    const p = p0.clone(), v = v0.clone(), dt = 1 / 120, n = v0.clone().normalize();
    let s0 = target.clone().sub(p).dot(n);
    for (let i = 0; i < 120; i++) {
      v.multiplyScalar(Math.max(0, 1 - DRAG * v.length() * dt)); v.y -= G * dt;
      const q = p.clone().addScaledVector(v, dt), s1 = target.clone().sub(q).dot(n);
      if (s0 >= 0 && s1 < 0) return { p: p.clone().lerp(q, s0 / (s0 - s1)), t: (i + 1) * dt };
      p.copy(q); s0 = s1;
    }
    return null;
  }
}

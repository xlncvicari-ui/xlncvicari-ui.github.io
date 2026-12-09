// METEOR BLASTER: an Art Deco ray pistol (chrome and gold, a glowing coil round its body) and a red canyon where glowing
// toy meteors tumble slowly across at different distances and heights. Pick up the pistol (that starts the 40 s round)
// and pull the trigger: ZAP, a short bright bolt streaks out. A meteor you hit cracks into two smaller ones that drift
// apart; the smallest burst into sparkles.
// The pistol heats up. Every shot warms the coil (teal, then gold, then red) and it cools on its own. Fire too fast and
// it overheats: it vents steam for a moment and won't fire. So the skill is rhythm: a steady zap... zap... zap beats a
// panicked burst. After each shot the coil recharges with a rising whine and a click (about a quarter of a second).
// Real-life trick (any shooting gallery): pick one target, settle, squeeze; lead a mover a touch; and keep a rhythm
// instead of spraying. Here the bolt is fast (30 m/s) but not instant, so a far meteor needs a small lead.
// Here: the bolt is a real projectile, judged along its path every physics step (120 Hz), so it never skips through a
// rock. The meteor field is a fixed, seeded pattern per layout, the same for everyone, so a family compares fairly.
// Points: a big rock 1, a middle one 2, a little one 4 (Big Rock: 1/1/2/4 over four sizes), so the small quick ones
// pay most. The total is scaled to 99 x (raw / par)^0.8 (each layout has its own par, about 1.15 x a practised
// shooter's haul), so the first hits count a little more; a turn is capped at 99.
// ACE: hit the golden comet. It streaks across the canyon once (a twinkle and a chime warn you a second before; the
// canyon goes quiet just before it on Meteor Shower). It is quick and small: lead it, and have the coil cool and ready.
// Layouts: METEOR SHOWER (meteors cross both ways in four depth lanes); BIG ROCK (one huge slow rock drifts round the
// canyon and splits into 2, 4, then 8 pieces that bounce off the canyon walls; a new huge rock rolls in when the field
// is clear, or on a fixed beat); TWIN MOONS (two little moons on brass stems; meteors circle them on tilted orbits, pass
// behind them (a moon stops your bolt) and in the end fall into their moon).
// Mars: nothing here falls, so the low gravity doesn't matter; the comet's path is straight.
import { THREE, V3, Q, clamp, rng } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { Booth } from './base.js';
import { assist } from '../core/throw.js';

const ROUND = 40;
const V_BOLT = 30, RANGE = 9, BOLT_L = 0.3, BOLTS = 8;   // bolt speed (m/s), how far it flies, drawn length, pool
const RECHARGE = 0.26;                                   // coil recharge after a shot (s)
const HEAT_SHOT = 0.3, COOL = 0.34, VENT = 1.5, VENT_TO = 0.35;   // heat per shot, cooling per second, vent time, heat after
// Held like a real pistol: the barrel points exactly along the controller's pointing ray (the line Quest draws from the
// front of the controller, the way people point). The grip pose is tipped up along the handle, so a fixed pitch from it
// (the old -0.3 rad) never quite matched. Off the headset (tests, desktop) the grip is the pointing ray.
const aimRel = (game, h, out = new Q()) => game.input.mode === 'xr' && h?.connected ? out.copy(h.quat).invert().multiply(h.aimQuat).normalize() : out.identity();
const MUZZLE = new V3(0, 0.04, -0.25);                   // in the pistol's own frame (barrel along -z)
const HIT_PAD = 0.018;                                   // a toy gallery: a bolt this close to a rock's skin still counts
const CURVE = 0.8;                                       // points = 99 x (raw / par) ^ CURVE: the first hits count a bit more
const CAP = 64;                                          // most meteor pieces alive at once
const XOUT = 2.05, Y0 = 0.9, Y1 = 2.4;                   // the canyon's open window (booth-local)
const BACK = -5.25;                                      // the canyon wall: bolts stop here

// Layouts. sizes: radius per level; pts: points per level (the last level bursts); par: raw points that make 99.
// comet: when it streaks (s), from, to, how long it takes (s), its radius.
const LAYOUTS = [
  { name: 'Meteor Shower', mode: 'line', sizes: [0.15, 0.1, 0.066], pts: [1, 2, 4], par: 123,
    lanes: [-2.4, -3.15, -3.9, -4.6], speed: [0.34, 0.56], gap: [2.0, 1.25], big: 0.7,
    comet: { t: 25, from: [-2.0, 2.3, -4.3], to: [2.0, 1.75, -4.3], T: 1.5, r: 0.055 } },
  { name: 'Big Rock', mode: 'box', sizes: [0.34, 0.21, 0.135, 0.085], pts: [1, 1, 2, 4], par: 156,
    rocks: [{ t: 0.3, x: -1.45, y: 1.7, vx: 0.24, vy: 0.07 }, { t: 14, x: 1.45, y: 1.85, vx: -0.26, vy: -0.08 }, { t: 27, x: -1.45, y: 1.5, vx: 0.28, vy: 0.09 }],
    z: -3.5, bx: 1.72,
    comet: { t: 22.5, from: [2.0, 2.3, -4.6], to: [-2.0, 1.85, -4.6], T: 1.3, r: 0.055 } },
  { name: 'Twin Moons', mode: 'orbit', sizes: [0.13, 0.088, 0.058], pts: [1, 2, 4], par: 130,
    moons: [{ x: -0.78, y: 1.55, z: -3.6, r: 0.15 }, { x: 0.78, y: 1.6, z: -3.9, r: 0.17 }],
    radii: [0.46, 0.6, 0.74], w: [0.55, 0.8], gap: [2.3, 1.6], life: 13, tilt: 0.42,
    comet: { t: 26, from: [-2.0, 2.25, -4.75], to: [2.0, 2.15, -4.75], T: 1.2, r: 0.052 } },
];

const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0), AZ = new V3(0, 0, 1);
const lookQ = (dir, up = AY) => {
  const z = dir.clone().normalize().negate();
  let x = new V3().crossVectors(up, z); if (x.lengthSq() < 1e-8) x = new V3(1, 0, 0); x.normalize();
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V3().crossVectors(z, x), z));
};
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);

// The fixed pattern of arrivals for a layout (seeded: the same every turn).
function plan(L, seed) {
  const r = rng(seed), out = [];
  if (L.mode === 'line') {
    let t = 0.4, side = 1, last = -1;
    while (t < ROUND - 2.5) {
      if (t > L.comet.t - 3.2 && t < L.comet.t + 1.0) { t += 0.2; continue; }
      let lane = Math.floor(r() * L.lanes.length); if (lane === last) lane = (lane + 1) % L.lanes.length; last = lane;
      const k = t / ROUND;
      out.push({ t, z: L.lanes[lane], y: 1.1 + r() * 1.0, dir: side, speed: L.speed[0] + r() * (L.speed[1] - L.speed[0]),
        lvl: r() < L.big ? 0 : 1, bobA: 0.04 + r() * 0.07, bobW: 0.5 + r() * 0.6, ph: r() * 6.28 });
      if (r() < 0.8) side = -side;
      t += (L.gap[0] + (L.gap[1] - L.gap[0]) * k) * (0.8 + 0.4 * r());
    }
  } else if (L.mode === 'box') {
    for (const R of L.rocks) out.push({ ...R, lvl: 0 });
  } else {
    let t = 0.4, moon = 0;
    while (t < ROUND - 2.5) {
      const k = t / ROUND;
      out.push({ t, moon, R: L.radii[Math.floor(r() * L.radii.length)], w: (L.w[0] + r() * (L.w[1] - L.w[0])) * (r() < 0.5 ? -1 : 1), a: r() * 6.28, lvl: r() < 0.75 ? 0 : 1 });
      moon = 1 - moon;
      t += (L.gap[0] + (L.gap[1] - L.gap[0]) * k) * (0.8 + 0.4 * r());
    }
  }
  return out;
}

export default class MeteorBlaster extends Booth {
  static info = {
    id: 'meteor', name: 'Meteor Blaster', icon: 'star',
    how: 'Pick up the ray pistol and zap the meteors. Keep a rhythm or it overheats! 40 seconds.', ace: 'Zap the golden comet',
    tip: 'Pull the trigger to zap. Big meteors crack into small ones. Fire too fast and the pistol has to vent steam.',
    items: 1, shell: { w: 4.2, d: 5.6 }, wrap: 1.3, settleMax: 3,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  // ------------------------------------------------------------------ build
  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.plan = plan(L, 20261209 + this.variant * 131);
    this.buildCanyon();
    if (L.moons) this.buildMoons();
    this.buildTimer();
    // the meteors: one instanced rock mesh and one soft glow round each
    this.rockMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(p.red).multiplyScalar(0.22) });
    this.rocks = new THREE.InstancedMesh(rockGeo(p), this.rockMat, CAP);
    this.haloMat = new THREE.MeshBasicMaterial({ color: p.bulb, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending });
    this.halos = new THREE.InstancedMesh(new THREE.SphereGeometry(1.32, 12, 8), this.haloMat, CAP);
    for (const m of [this.rocks, this.halos]) { m.frustumCulled = false; m.count = 0; this.root.add(m); }
    const c = new THREE.Color();
    for (let i = 0; i < CAP; i++) this.rocks.setColorAt(i, c.set(0xffffff));
    this.pieces = [...Array(CAP)].map(() => ({ on: false, p: new V3(), v: new V3(), sp: new V3(), q: new Q(), axis: new V3(0, 1, 0), id: 0 }));
    this.pid = 0;
    // the comet: a gold head with a tail (drawn along its path)
    this.comet = new THREE.Mesh(merged([
      { geom: new THREE.SphereGeometry(1, 14, 10), color: p.gold, glow: true },
      { geom: new THREE.SphereGeometry(0.7, 10, 8), color: p.bulb2, glow: true, pos: [0, 0, -0.25] },
      { geom: new THREE.ConeGeometry(0.85, 6, 12, 1, true), color: p.yellow, glow: true, pos: [0, 0, 3.1], rot: [-Math.PI / 2, 0, 0] },
      { geom: new THREE.ConeGeometry(0.45, 4, 10, 1, true), color: p.bulb2, glow: true, pos: [0, 0, 2.2], rot: [-Math.PI / 2, 0, 0] },
    ]), new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.comet.visible = false; this.root.add(this.comet);
    // the bolts: short bright streaks
    this.boltMat = new THREE.MeshBasicMaterial({ color: p.accent });
    this.boltMesh = new THREE.InstancedMesh(merged([
      { geom: new THREE.CylinderGeometry(0.011, 0.011, BOLT_L, 6), color: p.bulb2, glow: true },
      { geom: new THREE.CylinderGeometry(0.02, 0.004, BOLT_L * 0.9, 6), color: 0xffffff, glow: true, pos: [0, -0.02, 0] },
    ]), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95 }), BOLTS);
    this.boltMesh.frustumCulled = false; this.boltMesh.count = 0; this.root.add(this.boltMesh);
    this.bolts = [...Array(BOLTS)].map(() => ({ on: false, p: new V3(), v: new V3(), d: 0 }));
    this.onStep(dt => this.step(dt));
    this.resetField();
  }

  // ---- a red canyon with layered walls, rock pillars the meteors come out from behind, dunes, and an Art Deco sunburst gate
  buildCanyon() {
    const k = this.kit, p = this.pal, C = c => new THREE.Color(c);
    const sand = p.sand ?? p.floor, stone = p.stone ?? p.wood;
    k.box(4.1, 0.03, 4.75, [0, 0.115, -2.85], sand, { ground: false, shade: 0 });
    for (const [x, z, r] of [[-1.2, -4.6, 0.6], [0.4, -4.9, 0.75], [1.5, -4.5, 0.55], [-0.4, -3.6, 0.4], [1.0, -2.6, 0.35], [-1.5, -2.2, 0.4]])
      k.sphere(r, [x, 0.08, z], C(sand).multiplyScalar(0.95 + (x * 7 % 1) * 0.05), { scale: [1.5, 0.32, 1], seg: 14, shade: 0.1 });
    // the canyon wall at the back: layered strata, stepped like a mesa
    const strata = [stone, p.red, sand, p.deck ?? stone, stone];
    for (let i = 0; i < 11; i++) {
      const x = -2.05 + i * 0.41, h = 2.6 + Math.sin(i * 1.7) * 0.45 + (i % 3) * 0.18;
      for (let j = 0; j < 5; j++) k.box(0.43, h / 5, 0.4 + (j % 2) * 0.08, [x, h / 10 + j * h / 5, BACK - 0.2 - (j % 2) * 0.04], C(strata[(i + j) % 5]).multiplyScalar(0.92 + 0.08 * ((i + j) % 2)), { shade: 0.08 });
    }
    // rock pillars at the sides (meteors roll out from behind them)
    for (const s of [-1, 1]) for (const [z, h, r] of [[-2.3, 2.5, 0.2], [-3.1, 2.7, 0.22], [-3.9, 2.6, 0.24], [-4.7, 2.9, 0.26]]) {
      k.cyl(r * 0.8, r, h, [s * 1.98, h / 2 + 0.1, z], stone, { seg: 6 });
      k.cyl(r * 0.85, r * 0.85, 0.12, [s * 1.98, h * 0.55, z], p.red, { seg: 6 });
      k.cyl(r * 0.6, r * 0.8, 0.25, [s * 1.98, h + 0.2, z], sand, { seg: 6 });
    }
    // the sunburst gate over the gallery: chrome pylons with stepped tops and a gold fan of rays
    const gz = -1.15;
    for (const s of [-1, 1]) {
      k.box(0.14, 2.3, 0.14, [s * 1.85, 1.15 + 0.1, gz], p.white, { shade: 0.1 });
      for (let j = 0; j < 3; j++) k.box(0.2 - j * 0.05, 0.08, 0.2 - j * 0.05, [s * 1.85, 2.44 + j * 0.08, gz], j % 2 ? p.gold : p.trim);
      for (let j = 0; j < 4; j++) k.box(0.15, 0.03, 0.15, [s * 1.85, 0.5 + j * 0.45, gz], p.gold);
    }
    k.box(3.84, 0.07, 0.1, [0, 2.4, gz], p.trim);
    k.box(3.84, 0.025, 0.11, [0, 2.36, gz], p.gold);
    const cy = 2.44;
    for (let i = 0; i < 15; i++) {
      const a = Math.PI * (i + 0.5) / 15, len = i % 2 ? 0.48 : 0.62;
      k.box(0.035, len, 0.02, [Math.cos(a) * (0.16 + len / 2), cy + Math.sin(a) * (0.16 + len / 2), gz], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
    }
    k.cyl(0.17, 0.17, 0.04, [0, cy, gz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
    k.cyl(0.11, 0.11, 0.05, [0, cy, gz + 0.005], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false, glow: true });
    // chevrons along the counter front
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) k.box(0.13, 0.025, 0.01, [-1.5 + i * 0.5 + s * 0.045, 0.8, -0.445], p.gold, { rot: [0, 0, s * 0.6] });
  }

  // ---- Twin Moons: two little moons on brass stems, with craters
  buildMoons() {
    const k = this.kit, p = this.pal;
    for (const M of this.L.moons) {
      k.sphere(M.r, [M.x, M.y, M.z], p.cream, { seg: 18, ground: false, shade: 0.1 });
      for (const [a, b, s] of [[0.5, 0.4, 0.3], [-0.6, 0.1, 0.25], [0.1, -0.5, 0.22], [-0.2, 0.55, 0.18]]) {
        const n = new V3(a, b, 0.75).normalize();
        k.sphere(M.r * s, [M.x + n.x * M.r * 0.93, M.y + n.y * M.r * 0.93, M.z + n.z * M.r * 0.93], p.metal, { seg: 8, ground: false, scale: [1, 1, 0.4] });
      }
      k.torus(M.r + 0.05, 0.008, [M.x, M.y, M.z], p.gold, { rot: [Math.PI / 2 - this.L.tilt, 0, 0], seg: 32, tseg: 4, ground: false });
      k.cyl(0.012, 0.016, M.y - M.r - 0.1, [M.x, (M.y - M.r + 0.1) / 2, M.z], p.gold, { seg: 8 });
      k.cyl(0.1, 0.13, 0.06, [M.x, 0.15, M.z], p.trim, { seg: 12 });
    }
  }

  // ---- the round clock: a glowing tube in a chrome case on the counter
  buildTimer() {
    const k = this.kit, p = this.pal;
    k.box(1.5, 0.05, 0.06, [0, 0.975, -0.8], p.white, { ground: false });
    for (const s of [-1, 1]) k.box(0.06, 0.08, 0.08, [s * 0.77, 0.99, -0.8], p.gold, { ground: false });
    this.barMat = new THREE.MeshBasicMaterial({ color: p.accent });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.026, 0.03), this.barMat);
    this.bar.position.set(0, 1.008, -0.8);
    this.root.add(this.bar);
  }

  // ------------------------------------------------------------------ the ray pistol
  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.BoxGeometry(0.03, 0.1, 0.04), color: p.trim, pos: [0, -0.035, 0.016], rot: [-0.28, 0, 0] },
      { geom: new THREE.BoxGeometry(0.034, 0.012, 0.044), color: p.gold, pos: [0, -0.085, 0.03], rot: [-0.28, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.024, 0.026, 0.13, 16), color: p.white, pos: [0, 0.04, -0.02], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.027, 14, 10), color: p.gold, pos: [0, 0.04, 0.045], scale: [1, 1, 0.8] },
      { geom: new THREE.CylinderGeometry(0.011, 0.013, 0.12, 12), color: p.white, pos: [0, 0.04, -0.14], rot: [Math.PI / 2, 0, 0] },
      ...[0.105, 0.135, 0.165].map((z, i) => ({ geom: new THREE.CylinderGeometry(0.032 - i * 0.006, 0.032 - i * 0.006, 0.006, 16), color: p.gold, pos: [0, 0.04, -z], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.ConeGeometry(0.022, 0.045, 14, 1, true), color: p.gold, pos: [0, 0.04, -0.22], rot: [-Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.009, 8, 6), color: p.bulb2, pos: [0, 0.04, -0.243], glow: true },
      { geom: new THREE.BoxGeometry(0.004, 0.035, 0.09), color: p.gold, pos: [0, 0.075, -0.01], rot: [0.25, 0, 0] },
      { geom: new THREE.BoxGeometry(0.004, 0.018, 0.05), color: p.trim, pos: [0, 0.066, 0.03], rot: [-0.2, 0, 0] },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.006, 0.014, 0.05), color: p.dark, pos: [s * 0.025, 0.04, -0.02] })),
      { geom: new THREE.TorusGeometry(0.02, 0.004, 4, 12, Math.PI), color: p.gold, pos: [0, -0.003, -0.03], rot: [0, Math.PI / 2, Math.PI] },
      { geom: new THREE.BoxGeometry(0.008, 0.026, 0.01), color: p.dark, pos: [0, 0.0, -0.032], rot: [0.3, 0, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, 0.5], [
      { type: 'box', hx: 0.017, hy: 0.05, hz: 0.022, pos: new V3(0, -0.035, 0.016) },
      { type: 'box', hx: 0.026, hy: 0.026, hz: 0.12, pos: new V3(0, 0.04, -0.09) },
    ], { mat: 'metal', mass: 0.4 });
    const gun = this.item(t, { kind: 'raygun', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.1 });
    // the coil: glowing rings round the body; their colour is the heat gauge
    this.coilMat = new THREE.MeshBasicMaterial({ color: this.pal.accent });
    const rings = [];
    for (let i = 0; i < 5; i++) { const g = new THREE.TorusGeometry(0.0275, 0.0042, 5, 18); g.translate(0, 0.04, -0.065 + i * 0.019); rings.push(g); }
    this.coil = new THREE.Mesh(merged(rings.map(geom => ({ geom, color: 0xffffff, glow: true }))), this.coilMat);
    t.mesh.add(this.coil);
    this.gun = gun;
    return gun;
  }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.04; return v; }
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }

  // ------------------------------------------------------------------ a turn
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.gun.rest(this.slotPos(0, 1), this.restQuat());
    this.resetField();
    this.started = false; this.ended = false; this.clock = 0; this.next = 0;
    this.heat = 0; this.vent = 0; this.recharge = 0; this.kick = 0; this.heldT = 0; this.steamT = 0;
    this.raw = 0; this.awarded = 0; this.hits = 0; this.shots = 0; this.vents = 0; this.lastSpawn = -9;
    this.cometState = 'wait'; this.detail = '';
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.accent);
  }
  resetField() {
    for (const pc of this.pieces) pc.on = false;
    for (const b of this.bolts) b.on = false;
    this.cometState = 'wait'; this.comet.visible = false;
    this.cometP = new V3(...this.L.comet.from);
    this.draw();
  }
  busy() { return false; }

  // ------------------------------------------------------------------ meteors
  spawn(def, lvl, p, v, extra = {}) {
    const pc = this.pieces.find(x => !x.on);
    if (!pc) return null;
    pc.on = true; pc.id = ++this.pid; pc.lvl = lvl; pc.r = this.L.sizes[lvl]; pc.born = this.clock; pc.grow = 0;
    pc.p.copy(p); pc.v.copy(v); pc.sp.set(0, 0, 0); pc.sink = -1;
    pc.axis.set(Math.sin(pc.id * 2.3), Math.cos(pc.id * 1.7), Math.sin(pc.id * 0.9) * 0.5).normalize();
    pc.spin = (0.6 + (pc.id % 5) * 0.18) * (pc.id % 2 ? 1 : -1) * (1 + lvl * 0.35);
    pc.q.setFromAxisAngle(pc.axis, pc.id * 1.3);
    pc.bob = extra.bob || null; pc.orbit = extra.orbit || null;
    return pc;
  }
  spawnPlanned(d) {
    const L = this.L;
    if (L.mode === 'line') {
      const x = -d.dir * XOUT;
      this.spawn(d, d.lvl, new V3(x, d.y, d.z), new V3(d.dir * d.speed, 0, 0), { bob: { a: d.bobA, w: d.bobW, ph: d.ph } });
    } else if (L.mode === 'box') {
      this.spawn(d, 0, new V3(d.x, d.y, L.z), new V3(d.vx, d.vy, 0));
    } else {
      const M = L.moons[d.moon];
      const pc = this.spawn(d, d.lvl, new V3(), new V3(), { orbit: { m: d.moon, R: d.R, R1: d.R, a: d.a, w: d.w } });
      if (pc) { pc.life = L.life; this.orbitPos(pc, M); }
    }
    this.lastSpawn = this.clock;
  }
  orbitPos(pc, M = this.L.moons[pc.orbit.m], out = pc.p) {
    const o = pc.orbit, T = this.L.tilt;
    return out.set(M.x + Math.cos(o.a) * o.R, M.y + Math.sin(o.a) * o.R * Math.cos(T), M.z - Math.sin(o.a) * o.R * Math.sin(T));
  }
  // a hit rock cracks into two smaller ones that drift apart (the smallest burst)
  crack(pc, at) {
    const L = this.L, n = pc.lvl + 1;
    pc.on = false;
    if (n >= L.sizes.length) return;
    for (const s of [-1, 1]) {
      if (L.mode === 'line') {
        const c = this.spawn(null, n, pc.p.clone().add(new V3(0, s * L.sizes[n] * 0.6, 0)), new V3(pc.v.x * 1.18, 0, 0), { bob: pc.bob ? { ...pc.bob, ph: pc.bob.ph + s } : null });
        if (c) c.sp.set(0, s * 0.34, s * 0.05);
      } else if (L.mode === 'box') {
        const v = pc.v.clone().applyAxisAngle(AZ, s * 0.6).multiplyScalar(1.22);
        if (v.length() > 0.62) v.setLength(0.62);
        if (Math.abs(v.x) < 0.08) v.x = 0.08 * (v.x < 0 ? -1 : 1);
        this.spawn(null, n, pc.p.clone().addScaledVector(v.clone().normalize(), L.sizes[n] * 0.7), v);
      } else {
        const o = pc.orbit, c = this.spawn(null, n, pc.p, new V3(), { orbit: { m: o.m, R: o.R, R1: clamp(o.R + s * 0.13, 0.32, 0.85), a: o.a + s * 0.08, w: o.w * 1.22 } });
        if (c) c.life = Math.max(3.5, pc.life - (this.clock - pc.born) + 2.5);
      }
    }
  }
  movePieces(dt) {
    const L = this.L;
    for (const pc of this.pieces) {
      if (!pc.on) continue;
      pc.grow = Math.min(1, pc.grow + dt / 0.35);
      pc.q.premultiply(new Q().setFromAxisAngle(pc.axis, pc.spin * dt));
      if (L.mode === 'line') {
        const age = this.clock - pc.born;
        const vy = pc.bob ? pc.bob.a * pc.bob.w * Math.cos(pc.bob.w * age + pc.bob.ph) : 0;
        pc.p.x += (pc.v.x + pc.sp.x) * dt; pc.p.y += (vy + pc.sp.y) * dt; pc.p.z += pc.sp.z * dt;
        pc.sp.multiplyScalar(Math.exp(-dt / 0.9));
        if (pc.p.y < Y0 + pc.r && pc.sp.y < 0) pc.sp.y = -pc.sp.y;
        if (pc.p.y > Y1 - pc.r && pc.sp.y > 0) pc.sp.y = -pc.sp.y;
        pc.p.y = clamp(pc.p.y, Y0 + pc.r * 0.5, Y1 - pc.r * 0.5);
        if (Math.abs(pc.p.x) > XOUT + 0.05 && pc.p.x * pc.v.x > 0) pc.on = false;
      } else if (L.mode === 'box') {
        pc.p.addScaledVector(pc.v, dt);
        if (Math.abs(pc.p.x) > L.bx - pc.r && pc.p.x * pc.v.x > 0) { pc.v.x = -pc.v.x; this.bump(pc); }
        if (pc.p.y < Y0 + 0.05 + pc.r && pc.v.y < 0) { pc.v.y = -pc.v.y; this.bump(pc); }
        if (pc.p.y > Y1 - pc.r && pc.v.y > 0) { pc.v.y = -pc.v.y; this.bump(pc); }
      } else {
        const o = pc.orbit, M = L.moons[o.m];
        if (pc.sink >= 0) {
          pc.sink += dt / 0.7;
          pc.p.lerp(new V3(M.x, M.y, M.z), Math.min(1, dt * 5));
          if (pc.sink >= 1) { pc.on = false; this.game.fx?.burst?.('dust', this.kit.toWorld([M.x, M.y, M.z]), this.pal.cream, 0.3); }
          continue;
        }
        o.a += o.w * dt; o.R += (o.R1 - o.R) * Math.min(1, dt * 2.5);
        this.orbitPos(pc, M);
        if (this.clock - pc.born > pc.life) pc.sink = 0;
      }
    }
  }
  bump(pc) { if (pc.lvl === 0 && this.game.audio) this.game.audio.play('thunk', { pos: this.kit.toWorld(pc.p), strength: 0.15 }); }
  // where a piece will be `ahead` seconds from now (what a shooter judges by eye)
  future(pc, ahead, out = new V3()) {
    if (this.L.mode === 'orbit') {
      if (pc.sink >= 0) return out.copy(pc.p);
      const o = pc.orbit, a0 = o.a; o.a += o.w * ahead; this.orbitPos(pc, undefined, out); o.a = a0; return out;
    }
    const age = this.clock - pc.born;
    const vy = pc.bob ? pc.bob.a * pc.bob.w * Math.cos(pc.bob.w * age + pc.bob.ph) : 0;
    return out.copy(pc.p).add(new V3(pc.v.x + pc.sp.x, (this.L.mode === 'box' ? pc.v.y : vy) + pc.sp.y, pc.sp.z).multiplyScalar(ahead));
  }
  targetable(pc) { return pc.on && pc.grow > 0.6 && (pc.sink == null || pc.sink < 0) && Math.abs(pc.p.x) < XOUT - 0.08; }

  // ------------------------------------------------------------------ 120 Hz: the clock, arrivals, motion, bolts
  step(dt) {
    const run = this.started && !this.ended && this.state === 'play';
    if (run) this.clock += dt;
    const s = this.clock, L = this.L;
    if (run) {
      while (this.next < this.plan.length && this.plan[this.next].t <= s) this.spawnPlanned(this.plan[this.next++]);
      // Big Rock: a cleared canyon brings the next huge rock in early
      if (L.mode === 'box' && this.next < this.plan.length && !this.pieces.some(x => x.on) && s - this.lastSpawn > 1.5) {
        const d = this.plan[this.next++]; this.spawnPlanned(d);
        this.game.audio?.play('creak', { pos: this.kit.toWorld([d.x, d.y, L.z]), strength: 0.5 });
      }
      this.moveComet(s);
    }
    this.movePieces(run ? dt : 0);
    // bolts: judge the path from here to where this step takes them
    for (const b of this.bolts) {
      if (!b.on) continue;
      const p0 = b.p, p1 = p0.clone().addScaledVector(b.v, dt), seg = p1.clone().sub(p0), len2 = seg.lengthSq();
      let best = null;
      const test = (c, r, what) => {
        const f = clamp(c.clone().sub(p0).dot(seg) / len2, 0, 1), d = p0.clone().addScaledVector(seg, f).distanceTo(c);
        if (d <= r && (!best || f < best.f)) best = { f, what, at: p0.clone().addScaledVector(seg, f) };
      };
      for (const pc of this.pieces) if (this.targetable(pc)) test(pc.p, pc.r + HIT_PAD, pc);
      if (this.cometState === 'fly') test(this.cometP, L.comet.r + 0.008, 'comet');
      if (L.moons) for (const M of L.moons) test(new V3(M.x, M.y, M.z), M.r, 'moon');
      if (best) { b.on = false; this.hit(best.what, best.at); continue; }
      b.p.copy(p1); b.d += Math.sqrt(len2);
      if (b.d > RANGE || p1.z < BACK || p1.y < 0.12 || Math.abs(p1.x) > 2.1) {
        b.on = false;
        if (p1.z < BACK + 0.1) this.game.fx?.burst?.('dust', this.kit.toWorld(p1), this.pal.sand ?? this.pal.cream, 0.25);
      }
    }
  }
  moveComet(s) {
    const C = this.L.comet;
    if (this.cometState === 'wait' && s >= C.t - 1.0) {
      this.cometState = 'warn';
      this.game.audio?.play('ding', { pos: this.kit.toWorld(C.from) });
      this.game.fx?.burst?.('sparkle', this.kit.toWorld(C.from), this.pal.gold, 0.7);
    }
    if (this.cometState === 'warn' && s >= C.t) { this.cometState = 'fly'; this.game.audio?.play('whistle', { pos: this.kit.toWorld(C.from), strength: 0.5 }); }
    if (this.cometState === 'fly') {
      const u = (s - C.t) / C.T;
      this.cometP.lerpVectors(new V3(...C.from), new V3(...C.to), u);
      if (u >= 1) {
        this.cometState = 'gone';
        this.game.fx?.say?.('The comet got away!', this.kit.toWorld([0, 2.0, -2.5]));
      }
    }
  }
  cometFuture(ahead, out = new V3()) {
    const C = this.L.comet, s = Math.max(this.clock + ahead, C.t);
    return out.lerpVectors(new V3(...C.from), new V3(...C.to), (s - C.t) / C.T);
  }

  hit(what, atL) {
    const at = this.kit.toWorld(atL), p = this.pal;
    if (what === 'moon') {
      this.game.audio?.play('metal', { pos: at, strength: 0.35 });
      this.game.fx?.burst?.('dust', at, p.cream, 0.3);
      return;
    }
    this.hits++;
    for (const h of this.game.input.hands) if (h.held === this.gun) h.pulse(0.35, 30);
    if (what === 'comet') {
      this.cometState = 'hit';
      this.log.push({ ev: 'comet', t: this.turnTime });
      this.game.fx?.burst?.('confetti', at, p.gold);
      this.game.fx?.burst?.('sparkle', at, p.gold, 2);
      this.makeAce(this.kit.toWorld(atL.clone().add(new V3(0, 0.3, 0))));
      this.detail = `golden comet + ${this.hits - 1} meteors`;
      this.ended = true;
      this.later(1.6, () => this.clear());
      return;
    }
    const pc = what, small = pc.lvl + 1 >= this.L.sizes.length;
    this.raw += this.L.pts[pc.lvl];
    const total = Math.min(99, Math.round(99 * Math.pow(this.raw / this.L.par, CURVE)));
    if (total > this.awarded) { this.award(total - this.awarded, '', this.kit.toWorld(pc.p.clone().add(new V3(0, pc.r + 0.12, 0)))); this.awarded = total; }
    if (small) {
      this.game.fx?.burst?.('sparkle', at, p.bulb2, 1.2);
      this.game.audio?.play('ding', { pos: at, strength: 0.4 });
    } else {
      this.game.fx?.burst?.('pop', at, p.red, 0.7);
      this.game.fx?.burst?.('dust', at, p.sand ?? p.cream, 0.4);
      this.game.audio?.play('thunk', { pos: at, strength: 0.6 });
      this.game.audio?.play('glass', { pos: at, strength: 0.4 });
    }
    this.crack(pc, atL);
  }

  // every frame, before the hands are read and again after a fresh pick-up: the barrel follows the pointing ray
  _hands(now) { this._aimHold(); super._hands(now); this._aimHold(); }
  _aimHold() { const g = this.gun; if (g?.hand && (g.state === 'held' || g.state === 'fetch')) aimRel(this.game, g.hand, g.holdQuat); }
  // ------------------------------------------------------------------ per frame: holding, firing, heat, the clock
  tick(dt) {
    const g = this.gun, h = g.hand, play = this.state === 'play';
    if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 7);
    if (g.state === 'held' && h) {
      if (h.holdBtn === 'trigger') h.holdBtn = 'grip';   // picked up with the trigger: it stays put, the trigger fires
      this.heldT += dt;
      if (play && !this.started) {
        this.started = true;
        this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.4, -1.5]) });
        this.game.fx?.say?.('Go!', this.kit.toWorld([0, 1.6, -1.6]));
      }
      if (play && !this.ended && this.heldT > 0.12 && h.down('trigger')) this.fire(h);
    } else this.heldT = 0;
    // the coil: cools, recharges, vents
    if (this.vent > 0) {
      this.vent -= dt; this.steamT -= dt;
      if (this.steamT <= 0) { this.steamT = 0.16; this.puff(); }
      if (this.vent <= 0) { this.vent = 0; this.heat = VENT_TO; this.game.audio?.play('tick', { pos: g.position, strength: 0.5 }); g.hand?.pulse(0.2, 15); }
    } else this.heat = Math.max(0, this.heat - COOL * dt);
    if (this.recharge > 0) {
      this.recharge -= dt;
      if (this.recharge <= 0 && this.vent <= 0) { this.recharge = 0; this.synth('ready', g.position); }
    }
    if (play && this.started && !this.ended) {
      const rt = this.clock;
      this.bar.scale.x = Math.max(0.001, 1 - rt / ROUND);
      if (rt > ROUND - 5) {
        this.barMat.color.set(Math.floor(rt * 4) % 2 ? this.pal.red : this.pal.accent);
        if (Math.floor(rt) !== Math.floor(rt - dt)) this.game.audio?.play('tick');
      }
      if (rt >= ROUND) {
        this.ended = true;
        this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.2, -1.5]) });
        this.detail = `${this.hits} meteor${this.hits === 1 ? '' : 's'}, ${this.shots} zaps${this.vents ? `, ${this.vents} overheat${this.vents === 1 ? '' : 's'}` : ''}`;
        this.later(0.8, () => { this.game.fx?.say?.(`${this.hits} meteors zapped!`, this.kit.toWorld([0, 1.7, -2.2])); this.clear(); });
      }
    }
    this.show();
  }
  idleTick(dt) { if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 7); this.show(); }

  ready() { return this.vent <= 0 && this.recharge <= 0; }
  fire(h) {
    const g = this.gun, q = g.to.q.clone(), dir = new V3(0, 0, -1).applyQuaternion(q);
    const muz = MUZZLE.clone().applyQuaternion(q).add(g.to.p);
    if (!this.ready()) {
      this.game.audio?.play('tick', { pos: muz, strength: 0.2 }); h.pulse(0.06, 8);
      return;
    }
    const b = this.bolts.find(x => !x.on);
    if (!b) return;
    let v = dir.clone().multiplyScalar(V_BOLT);
    const lvl = this.player?.settings?.assist || 'off';
    if (lvl !== 'off') v = assist(muz, v, this.aimTargets(), lvl, 1e-4).setLength(V_BOLT);
    b.on = true; b.d = 0;
    b.p.copy(this.kit.toLocal(muz)); b.v.copy(v.applyQuaternion(this.invQ));
    this.shots++; this.kick = 1; this.recharge = RECHARGE;
    this.heat += HEAT_SHOT;
    this.log.push({ ev: 'zap', t: this.turnTime, heat: +this.heat.toFixed(2) });
    this.synth('zap', muz);
    this.game.fx?.burst?.('sparkle', muz, this.pal.accent, 0.35);
    h.pulse(0.7, 45);
    if (this.heat >= 1) {
      this.vent = VENT; this.vents++; this.steamT = 0;
      this.log.push({ ev: 'vent', t: this.turnTime });
      this.synth('steam', muz);
      this.game.fx?.say?.('Too hot! Venting...', muz.clone().add(new V3(0, 0.25, 0)));
      h.pulse(0.5, 160);
    } else this.later(0.03, () => this.synth('whine', this.gun.position));
  }
  puff() {
    const g = this.gun, q = g.obj.quaternion, fx = this.game.fx;
    for (const s of [-1, 1]) {
      const at = new V3(s * 0.03, 0.045, -0.02).applyQuaternion(q).add(g.obj.position);
      fx?.add?.({ pos: at, vel: new V3(s * 0.35, 0.25, 0).applyQuaternion(q).add(new V3(0, 0.3, 0)), life: 0.9, size: 0.06, color: '#ffffff', shape: 'dot', alpha: 0.5, drag: 1.5, wobble: 0.2 });
    }
    g.hand?.pulse(0.12, 20);
  }
  // little synth voices for the zap, the coil's whine, the ready click and the steam (silent in tests)
  synth(kind, pos) {
    const a = this.game.audio;
    if (!a) return;
    if (!(a._tone && a._noise && a._out && a.ctx?.state === 'running')) {
      if (kind === 'zap') a.play?.('skip', { pos, strength: 0.8 });
      else if (kind === 'steam') a.play?.('whoosh', { pos, strength: 0.8 });
      return;
    }
    if (a.voices > a.maxVoices) return;
    const o = a._out(pos, 1), t = a.ctx.currentTime + 0.005;
    if (kind === 'zap') {
      a._tone(o, 2100, t, 0.16, { type: 'square', vol: 0.06, f2: 240 });
      a._tone(o, 1050, t, 0.12, { type: 'sawtooth', vol: 0.05, f2: 160 });
      a._noise(o, t, 0.06, { vol: 0.1, type: 'highpass', f: 3500 });
    } else if (kind === 'whine') a._tone(o, 420, t, RECHARGE, { type: 'triangle', vol: 0.03, f2: 1700, curve: 'lin', attack: 0.02 });
    else if (kind === 'ready') a._tone(o, 2600, t, 0.04, { vol: 0.035 });
    else if (kind === 'steam') { a._noise(o, t, VENT * 0.9, { vol: 0.16, type: 'highpass', f: 3000, f2: 1400, attack: 0.03 }); a._tone(o, 1500, t, 0.25, { vol: 0.05, f2: 600 }); }
  }
  afterPhysics() {
    super.afterPhysics();
    this.draw();   // rocks and bolts where this frame's physics steps (and hit tests) left them, not a frame behind
    const g = this.gun;
    if (g.state === 'held' && this.kick > 0) {
      const k = this.kick * this.kick;
      g.obj.quaternion.multiply(new Q().setFromAxisAngle(AX, 0.18 * k));
      g.obj.position.add(AZ.clone().applyQuaternion(g.obj.quaternion).multiplyScalar(0.02 * k));
    }
  }
  // the coil's colour: teal when cool, gold, then red; dim while it recharges, white-grey while venting
  show() {
    const c = this.coilMat.color, p = this.pal;
    if (this.vent > 0) { c.set(p.white).multiplyScalar(0.55 + 0.25 * Math.sin(this.vent * 30)); return; }
    const hh = clamp(this.heat, 0, 1);
    c.set(p.accent).lerp(new THREE.Color(p.yellow), clamp(hh * 2, 0, 1)).lerp(new THREE.Color(p.red), clamp(hh * 2 - 1, 0, 1));
    if (this.recharge > 0) c.multiplyScalar(0.35 + 0.65 * (1 - this.recharge / RECHARGE));
  }
  draw() {
    const m = new THREE.Matrix4(), sc = new V3(), col = new THREE.Color(), tint = [0xffffff, 0xffe2c8, 0xfff2b0, 0xfff8e0];
    let n = 0;
    for (const pc of this.pieces) {
      if (!pc.on) continue;
      const k = pc.r * (0.25 + 0.75 * pc.grow) * (pc.sink >= 0 ? 1 - pc.sink : 1);
      m.compose(pc.p, pc.q, sc.set(k, k, k));
      this.rocks.setMatrixAt(n, m); this.halos.setMatrixAt(n, m);
      this.rocks.setColorAt(n, col.set(tint[Math.min(3, pc.lvl + (4 - this.L.sizes.length))]));
      n++;
    }
    // before the round, one big meteor tumbles slowly in the middle (to look at, not a target)
    if (!this.started || this.state !== 'play') {
      const t = this.game.phys.time;
      m.compose(new V3(0, 1.6 + Math.sin(t * 0.8) * 0.06, -3.2), new Q().setFromEuler(new THREE.Euler(t * 0.3, t * 0.5, 0)), sc.setScalar(this.L.sizes[0]));
      this.rocks.setMatrixAt(n, m); this.halos.setMatrixAt(n, m); this.rocks.setColorAt(n, col.set(0xffffff)); n++;
    }
    this.rocks.count = n; this.halos.count = n;
    this.rocks.instanceMatrix.needsUpdate = true; this.halos.instanceMatrix.needsUpdate = true;
    if (this.rocks.instanceColor) this.rocks.instanceColor.needsUpdate = true;
    // bolts
    let nb = 0;
    for (const b of this.bolts) {
      if (!b.on) continue;
      const d = b.v.clone().normalize();
      m.compose(b.p.clone().addScaledVector(d, -BOLT_L / 2), new Q().setFromUnitVectors(AY, d.negate()), sc.set(1, 1, 1));
      this.boltMesh.setMatrixAt(nb++, m);
    }
    this.boltMesh.count = nb; this.boltMesh.instanceMatrix.needsUpdate = true;
    // the comet (and its twinkle before it streaks)
    const C = this.L.comet, cs = this.cometState;
    this.comet.visible = this.state === 'play' && (cs === 'warn' || cs === 'fly');
    if (this.comet.visible) {
      const dir = new V3(...C.to).sub(new V3(...C.from)).normalize();
      this.comet.position.copy(cs === 'warn' ? new V3(...C.from) : this.cometP);
      this.comet.quaternion.setFromUnitVectors(AZ, dir.negate());
      const k = cs === 'warn' ? C.r * (0.4 + 0.35 * Math.abs(Math.sin(this.clock * 14))) : C.r;
      this.comet.scale.set(k, k, cs === 'warn' ? k * 0.15 : k);
    }
  }

  finish() {
    const g = this.gun;
    if (g.hand) { g.hand.held = null; g.hand.holdBtn = null; }
    this.toTray(g);
    for (const b of this.bolts) b.on = false;
    this.cometState = 'wait';
    super.finish();
  }
  aimTargets() {
    const out = this.pieces.filter(pc => this.targetable(pc)).map(pc => this.kit.toWorld(pc.p));
    if (this.cometState === 'fly') out.push(this.kit.toWorld(this.cometP));
    return out;
  }

  // ------------------------------------------------------------------ a scripted shooter, through the hand driver
  // Picks up the pistol, picks a meteor (or the comet when it comes), swings onto it and settles, leads it by the bolt's
  // flight time, squeezes. Aim error, lead error and settle time shrink with practice; practised shooters keep a rhythm
  // that never overheats and let the coil cool before the comet, young kids mostly just keep squeezing.
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), sx = this.side || 1;
    const gs = sx === -1 ? 'left' : 'right';
    const P = {
      aim: bySkill(skill, [0.04, 0.024, 0.0095]), lead: bySkill(skill, [0.55, 0.28, 0.1]), settle: bySkill(skill, [0.5, 0.36, 0.24]),
      shake: bySkill(skill, [0.007, 0.004, 0.0015]), care: bySkill(skill, [0.15, 0.6, 1.0]), comet: bySkill(skill, [0.3, 0.75, 1.0]),
      lapse: bySkill(skill, [0.22, 0.08, 0.02]),
    };
    const handAt = this.kit.toWorld([sx * 0.1, 1.38, this.line - 0.36]);
    const holdInv = new Q();                               // the barrel is the pointing ray (see aimRel)
    await d.grab(gs, this.gun, handAt);
    const seesComet = rnd() < P.comet;
    let cometTries = 0, last = null;
    while (alive()) {
      const C = this.L.comet, toComet = C.t - this.clock;
      // a careful shooter cools the coil and waits for the comet
      const cometSoon = seesComet && this.cometState !== 'gone' && this.cometState !== 'hit' && toComet < 1.6 && toComet > -C.T;
      if (!this.ready()) { await d.wait(gs, 1 / 72); continue; }
      const careful = rnd() < P.care;
      if (careful && this.heat + HEAT_SHOT >= (cometSoon ? 0.6 : 0.97)) { await d.wait(gs, 0.05); continue; }
      if (rnd() < P.lapse) { await d.wait(gs, 0.25 + rnd() * 0.4); continue; }
      let tgt = null;
      if (cometSoon && cometTries < 2 && (this.cometState === 'fly' || (this.cometState === 'warn' && toComet < 0.4))) tgt = 'comet';
      else if (cometSoon && careful && toComet > 0) { await d.wait(gs, 0.05); continue; }
      else tgt = this.pickRock(rnd, last);
      if (!tgt) { await d.wait(gs, 0.1); continue; }
      const id = tgt === 'comet' ? -1 : tgt.id;
      const eYaw = g() * P.aim, ePitch = g() * P.aim, eLead = 1 + g() * P.lead, ph = [rnd() * 6.3, rnd() * 6.3];
      const settle = (tgt === last ? 0.5 : 1) * P.settle * (0.75 + 0.5 * rnd());
      let fired = false;
      await d.custom(gs, (h, t) => {
        if (!alive()) return true;
        if (tgt !== 'comet' && (!tgt.on || tgt.id !== id || !this.targetable(tgt))) return true;
        if (tgt === 'comet' && this.cometState !== 'fly' && this.cometState !== 'warn') return true;
        const muzL = this.kit.toLocal(MUZZLE.clone().applyQuaternion(this.gun.to.q).add(handAt));
        let aimL = tgt === 'comet' ? this.cometFuture(0) : tgt.p.clone(), tf = 0;
        for (let k = 0; k < 3; k++) { tf = aimL.distanceTo(muzL) / V_BOLT; aimL = tgt === 'comet' ? this.cometFuture(tf * eLead) : this.future(tgt, tf * eLead); }
        const dir = aimL.clone().sub(muzL).normalize().applyQuaternion(this.rootQ);
        dir.applyAxisAngle(AY, eYaw + P.shake * Math.sin(5.1 * t + ph[0]));
        dir.applyAxisAngle(new V3().crossVectors(dir, AY).normalize(), ePitch + P.shake * Math.sin(4.3 * t + ph[1]));
        h.quat.copy(lookQ(dir)).multiply(holdInv);
        h.pos.copy(handAt); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        if (t >= settle && (tgt !== 'comet' || this.cometState === 'fly' || toComet - t < 0.05)) { h.trigger = 1; fired = true; return true; }
        return t > settle + 3;
      });
      await d.wait(gs, 2 / 72);
      await d.set(gs, 'trigger', 0);
      if (tgt === 'comet' && fired) cometTries++;
      last = tgt;
    }
    await d.set(gs, 'grip', 0);
  }
  pickRock(rnd, last) {
    const ok = this.pieces.filter(pc => this.targetable(pc) && Math.abs(this.future(pc, 0.6).x) < 1.7);
    if (!ok.length) return null;
    // keep on the same rock's pieces (they're right there), else the nearest to the middle, bigger ones a bit likelier
    ok.sort((a, b) => (Math.abs(a.p.x) + a.p.distanceTo(last?.p || a.p) * 0.3 - a.r) - (Math.abs(b.p.x) + b.p.distanceTo(last?.p || b.p) * 0.3 - b.r));
    const pool = ok.slice(0, Math.min(3, ok.length));
    return pool[Math.floor(rnd() * pool.length)];
  }
}

// A lumpy toy meteor (radius 1): terracotta rock with darker craters and glowing teal crystals.
function rockGeo(p) {
  const g = new THREE.IcosahedronGeometry(1, 2), pos = g.attributes.position, v = new V3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = Math.sin(v.x * 4.1 + 1.3) * Math.sin(v.y * 3.7 + 0.4) * Math.sin(v.z * 4.6 + 2.1);
    v.multiplyScalar(0.9 + 0.13 * n);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const parts = [{ geom: g, color: p.stone ?? p.wood }];
  for (const [x, y, z, s] of [[0.6, 0.5, 0.55, 0.28], [-0.7, 0.2, 0.6, 0.22], [0.1, -0.75, 0.6, 0.25], [-0.3, 0.6, -0.7, 0.24], [0.75, -0.3, -0.5, 0.2]]) {
    const n = new V3(x, y, z).normalize();
    parts.push({ geom: new THREE.SphereGeometry(s, 8, 6), color: p.red, pos: n.clone().multiplyScalar(0.86).toArray(), scale: [1, 1, 1] });
  }
  for (const [x, y, z] of [[0.2, 0.9, 0.3], [-0.85, -0.3, -0.2], [0.5, -0.2, 0.82], [-0.2, -0.5, -0.82]]) {
    const n = new V3(x, y, z).normalize();
    parts.push({ geom: new THREE.OctahedronGeometry(0.17), color: p.accent, glow: true, pos: n.clone().multiplyScalar(0.95).toArray() });
  }
  return merged(parts);
}

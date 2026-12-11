// ROCKET BALANCE: a chrome stick with a little flat launch pad on top, and a toy Art Deco rocket standing on the pad.
// Pick up the stick and keep the rocket upright for 30 seconds: it tips the way it leans, so you move your hand under
// it (lean left, slide left). Soft gusts from the two Deco fans nudge it (each fan glows for a second before it blows),
// and glowing rings drift past at nose height: steer the rocket under a ring so its nose threads it.
// Real-life trick (balancing a broom on your palm): watch the TOP of the rocket, not your hand, and make small early
// moves. To carry it sideways you first let it lean the way you want to go, then follow it; a sudden shove the other way
// throws it over. A long object is easier than a short one, and Mars's low gravity (3.71 m/s2) makes it slower still.
// Here: the rocket is a true inverted pendulum in two axes, theta'' = (g sin(theta) - a cos(theta)) / L - c theta' (+ gusts),
// where a is your pad's sideways acceleration (measured from the stick every physics step, lightly smoothed) and c is the
// toy's built-in gyro, a little damping so a person can do it. Past 35 degrees it topples off and is back on the pad
// 1.3 s later once you hold the stick still (that time doesn't count as balanced). Gusts and rings follow a fixed schedule per layout: nothing random.
// Points: up to 30 for the share of the 30 s the rocket stood, plus 69 x (rings threaded / all rings) ^ 1.5 (each ring is
// worth more than the one before).
// ACE: never toppled for the whole timer AND every ring threaded.
// Layouts: Calm Pad (six rings on a gentle zigzag, three soft gusts), Crosswind (gusts from both sides every few seconds,
// rings that ride the wind), Orbit (eight rings circling in front of you, follow them round).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import * as D from './mars-deco.js';

const STAND = 0.4;
const G = 3.71, LEFF = 0.45, DAMP = 4.0;           // Mars gravity, the rocket's pendulum length (m), gyro damping (1/s)
const PAD_H = 0.2, ROCKET_H = 0.42;                // pad above the grip; rocket height (nose above the pad)
const FALL = 35 * Math.PI / 180, BACK = 1.3;       // topple angle, time until it is back on the pad (s)
const ROUND = 30, RING_DY = 0.075;  // ring catch: vertical half height (m); each layout has its ring size
const BAL_PTS = 30, RING_PTS = 69, RING_POW = 1.5;   // later rings are worth more: 69 x (rings / all) ^ 1.5
const CLAMP = 1.5;                                  // the launch clamp lets go this long after you pick the stick up (s)
const WARN = 1.0;                                   // a fan glows this long before it blows
const SMOOTH = 0.035;                               // pad velocity smoothing (s)

// rings: [t0 (s into the round), dur, from [x, dy, z], to [x, dy, z]] relative to where your pad was when you started;
// orbit rings: [t0, dur, angle0, sweep] on a circle. gusts: [t, side (-1 left fan, 1 right), dur, strength (rad/s2)]
const LAYOUTS = [
  { name: 'Calm Pad', ringR: 0.064,
    rings: [[2.5, 5.0, [0.0, 0, -0.05], [0.08, 0, -0.1]], [6.5, 5.0, [0.26, 0.02, -0.05], [0.18, 0.02, -0.12]], [11, 5.0, [-0.24, -0.02, -0.1], [-0.16, 0, -0.02]],
      [15.5, 5.0, [0.05, 0.04, -0.22], [0.22, 0.04, -0.15]], [20.5, 4.8, [-0.2, 0, -0.18], [-0.26, -0.02, -0.04]], [25, 4.6, [0.18, 0, 0.0], [0.0, 0, -0.08]]],
    gusts: [[8.5, -1, 1.3, 0.8], [17.5, 1, 1.3, 0.9], [24, -1, 1.2, 0.9]] },
  { name: 'Crosswind', ringR: 0.07,
    rings: [[3, 4.6, [-0.22, 0, -0.1], [-0.1, 0, -0.1]], [7.5, 4.6, [0.1, 0.02, -0.16], [0.24, 0.02, -0.12]], [12, 4.6, [0.24, 0, -0.02], [0.08, 0, -0.06]],
      [16.5, 4.6, [-0.08, 0.03, -0.2], [-0.24, 0.03, -0.14]], [21, 4.5, [-0.18, 0, 0.0], [0.02, 0, -0.04]], [25.2, 4.4, [0.06, 0, -0.18], [0.24, -0.02, -0.08]]],
    gusts: [[5, 1, 1.1, 1.0], [9.5, -1, 1.1, 1.05], [13.5, 1, 1.2, 1.05], [18, -1, 1.1, 1.1], [22.5, 1, 1.1, 1.1], [26.5, -1, 1.0, 1.1]] },
  { name: 'Orbit', ringR: 0.08, orbit: { cx: 0, cz: -0.1, r: 0.2 },
    rings: [[2.5, 3.7, 1.6, 1.0], [5.6, 3.7, 2.8, 1.0], [8.7, 3.7, 4.0, 1.0], [11.8, 3.7, 5.2, 1.0], [14.9, 3.7, 0.1, 1.0], [18, 3.7, 1.3, 1.0],
      [21.1, 3.7, 2.5, 1.0], [24.2, 3.7, 3.7, 1.0]],
    gusts: [[7.2, -1, 1.2, 0.8], [16.5, 1, 1.2, 0.85], [25.5, -1, 1.1, 0.85]] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: reaction delay (s), tilt gain, damping gain, tilt they read wrong (rad), hand tremor (m),
// how hard they steer toward a ring and brake (1/s2, 1/s; the hand first dips the wrong way, as with a real
// broom), how quickly they notice a ring (s), how much they lean into a gust they see coming, the hardest they move the hand (m/s2)
const BOT = { delay: [0.15, 0.095, 0.06], kp: [16, 24, 28], kd: [4, 7, 7], read: [0.03, 0.02, 0.006], tremor: [0.009, 0.0045, 0.002],
  kx: [0.6, 1.6, 2.0], kv: [2.0, 3.0, 3.2], notice: [1.1, 0.45, 0.25], ff: [0, 0.6, 0.85], amax: [3.2, 4.5, 6] };

export default class RocketBalance extends Booth {
  static info = {
    id: 'gyro', name: 'Rocket Balance', icon: 'rocket',
    how: 'Keep the rocket upright on its pad: move your hand under the way it leans. Thread the rings with its nose!',
    ace: 'Balanced the whole 30 s and every ring threaded',
    tip: 'Watch the nose, not your hand. Small early moves; let it lean the way you want to go, then follow it.',
    items: 1, shell: false, wrap: 1.2, throwZ: -50,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    // ---- a round Deco stage under a glass-dome arch, chevrons on the floor, the two fans at the sides
    k.cyl(1.35, 1.4, 0.06, [0, 0.03, -0.2], p.floor, { collide: true, mat: 'wood', seg: 32, shade: 0.1 });
    k.cyl(0.45, 0.45, 0.012, [0, 0.066, STAND], p.cloth1, { seg: 28 });
    k.torus(0.45, 0.012, [0, 0.07, STAND], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 30 });
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.box(0.2, 0.008, 0.035, [s * 0.07, 0.068, -0.35 - i * 0.16], i % 2 ? p.teal : p.gold, { rot: [0, s * 0.7, 0] });
    for (const s of [-1, 1]) k.cyl(0.035, 0.045, 2.5, [s * 1.15, 1.25, -0.6], p.metal, { seg: 10 });
    k.torus(1.15, 0.03, [0, 2.5, -0.6], p.metal, { arc: Math.PI, seg: 26 });
    for (let i = 1; i < 12; i++) { const a = i / 12 * Math.PI; k.box(0.012, 0.5, 0.012, [Math.cos(a) * 0.82, 2.5 + Math.sin(a) * 0.82 - 0.3, -0.6], p.gold, { rot: [0, 0, a - Math.PI / 2] }); }
    k.cyl(0.3, 0.3, 0.03, [0, 2.75, -0.62], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 24 });
    k.cyl(0.2, 0.2, 0.034, [0, 2.75, -0.61], p.teal, { rot: [Math.PI / 2, 0, 0], seg: 24 });
    // a launch gantry behind: chrome lattice with a gold sunburst
    k.box(0.9, 0.05, 0.05, [0, 1.15, -1.2], p.metal, {});
    for (const x of [-0.45, 0.45]) k.box(0.05, 2.2, 0.05, [x, 1.1, -1.2], p.metal, {});
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.3; k.box(0.016, 0.42, 0.01, [Math.sin(a) * 0.3, 1.25 + Math.cos(a) * 0.3, -1.19], i % 2 ? p.gold : p.cream, { rot: [0, 0, -a] }); }
    // fans: a Deco grille drum each side at nose height; a glowing ring in front of each lights before it blows
    this.fanY = 1.7;
    this.fans = [-1, 1].map(s => {
      k.cyl(0.03, 0.04, this.fanY, [s * 0.95, this.fanY / 2, -0.15], p.metal, { seg: 8 });
      k.cyl(0.18, 0.18, 0.12, [s * 0.95, this.fanY, -0.15], p.trim, { rot: [0, 0, Math.PI / 2], seg: 22 });
      for (let i = 0; i < 5; i++) k.torus(0.05 + i * 0.03, 0.006, [s * (0.95 - 0.065), this.fanY, -0.15], p.gold, { rot: [0, Math.PI / 2, 0], seg: 20 });
      const m = new THREE.MeshBasicMaterial({ color: p.dark });
      const glow = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.014, 6, 26).rotateY(Math.PI / 2), m);
      glow.position.set(s * (0.95 - 0.07), this.fanY, -0.15);
      this.root.add(glow);
      return { s, mat: m };
    });
    this._decor();
    // ---- the rocket (drawn here, simulated by us) and the rings
    const parts = [
      { geom: new THREE.CylinderGeometry(0.034, 0.042, 0.26, 16), color: p.cream, pos: [0, 0.15, 0] },
      { geom: new THREE.ConeGeometry(0.034, 0.12, 16), color: p.red, pos: [0, 0.34, 0] },
      { geom: new THREE.SphereGeometry(0.012, 8, 6), color: p.gold, pos: [0, ROCKET_H - 0.01, 0] },
      { geom: new THREE.CylinderGeometry(0.043, 0.043, 0.02, 16), color: p.metal, pos: [0, 0.2, 0] },
      { geom: new THREE.CylinderGeometry(0.016, 0.016, 0.006, 12), color: p.teal, pos: [0, 0.23, 0.037], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.03, 0.022, 0.03, 12), color: p.metal, pos: [0, 0.012, 0] },
    ];
    for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; parts.push({ geom: new THREE.BoxGeometry(0.006, 0.09, 0.05), color: p.teal, pos: [Math.sin(a) * 0.05, 0.06, Math.cos(a) * 0.05], rot: [0, a, 0] }); }
    // round six: gold bands, a second porthole, chrome fin tips, chevrons up the body and a glowing nozzle
    for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; parts.push({ geom: new THREE.SphereGeometry(0.006, 6, 4), color: p.gold, pos: [Math.sin(a) * 0.072, 0.02, Math.cos(a) * 0.072] }); }
    for (const y of [0.07, 0.27]) parts.push({ geom: new THREE.CylinderGeometry(0.04 - (y - 0.07) * 0.03, 0.041 - (y - 0.07) * 0.03, 0.008, 16), color: p.gold, pos: [0, y, 0] });
    parts.push({ geom: new THREE.TorusGeometry(0.017, 0.003, 4, 14), color: p.gold, pos: [0, 0.23, 0.038] });
    parts.push({ geom: new THREE.CylinderGeometry(0.01, 0.01, 0.006, 10), color: p.teal, pos: [0, 0.15, 0.04], rot: [Math.PI / 2, 0, 0] });
    for (const s of [-1, 1]) parts.push({ geom: new THREE.BoxGeometry(0.03, 0.005, 0.004), color: p.red, pos: [s * 0.009, 0.11, 0.04], rot: [0, 0, s * 0.6] });
    parts.push({ geom: new THREE.CylinderGeometry(0.016, 0.02, 0.006, 12), color: p.accent, glow: true, pos: [0, -0.005, 0] });
    this.rocket = new THREE.Mesh(merged(parts), this.game.material(0, 'vertex'));
    this.root.add(this.rocket);
    this.ringMat = new THREE.MeshBasicMaterial({ color: p.bulb }); this.gotMat = new THREE.MeshBasicMaterial({ color: p.gold });
    this.rings = L.rings.map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(L.ringR, 0.008, 6, 28).rotateX(Math.PI / 2), this.ringMat); m.visible = false; this.root.add(m); return m; });
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.025, 0.025), this.barMat);
    this.bar.position.set(0, 1.05, -1.17); this.root.add(this.bar);
    this.th = [0, 0]; this.om = [0, 0]; this.mode = 'idle';
    this.onStep(dt => this._step(dt));
  }

  // ---- round six (all visual, no colliders): a gold rim and inlay on the stage, stepped plinths under the fans, a
  // launch-tower gate with a sunburst, stepped towers with teal glass, little moons, dunes and the red canyon behind
  _decor() {
    const k = this.kit, p = this.pal;
    k.torus(1.37, 0.014, [0, 0.06, -0.2], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 4, ground: false });
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; k.box(0.12, 0.004, 0.03, [Math.sin(a) * 1.25, 0.062, -0.2 + Math.cos(a) * 1.25], i % 2 ? p.gold : p.teal, { rot: [0, a, 0], ground: false }); }
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) k.box(0.26 - j * 0.07, 0.06, 0.26 - j * 0.07, [s * 0.95, 0.09 + j * 0.06, -0.15], j % 2 ? p.gold : p.trim, {});
      for (const y of [0.6, 1.1]) k.cyl(0.042, 0.042, 0.025, [s * 0.95, y, -0.15], p.gold, { seg: 8 });
      for (let j = 0; j < 3; j++) k.box(0.13 - j * 0.03, 0.05, 0.13 - j * 0.03, [s * 1.15, 0.085 + j * 0.05, -0.6], j % 2 ? p.gold : p.trim, {});
      k.sphere(0.035, [s * 1.15, 2.52, -0.6], p.bulb2, { glow: true, seg: 8 });
      D.sconce(k, p, [s * 0.45, 1.6, -1.17]);
    }
    D.gate(k, p, { hx: 1.45, z: -1.85, h: 2.4, r: 0.55 });
    for (const [x, z, h, sd] of [[-1.75, -1.35, 1.9, 1], [1.75, -1.45, 1.6, 2], [-0.95, -2.3, 1.3, 3], [0.95, -2.35, 1.5, 4], [-1.65, 0.35, 1.3, 5], [1.65, 0.45, 1.2, 6]]) D.stepTower(k, p, [x, z], h, 0.34, sd);
    D.moonStem(k, p, [-1.5, 2.45, -2.4], 0.14); D.moonStem(k, p, [1.4, 2.15, -2.5], 0.09);
    D.canyonWall(k, p, { x0: -1.9, x1: 1.9, z: -2.8, h: 2.7, seed: 4 });
    D.dunes(k, p, [[-1.3, -2.2, 0.45], [1.3, -2.0, 0.4], [0, -2.5, 0.5]]);
  }

  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.016, 0.018, 0.16, 12), color: p.dark, pos: [0, 0.0, 0] },
      { geom: new THREE.CylinderGeometry(0.009, 0.009, PAD_H - 0.08, 8), color: p.metal, pos: [0, 0.08 + (PAD_H - 0.08) / 2, 0] },
      { geom: new THREE.CylinderGeometry(0.05, 0.04, 0.012, 20), color: p.metal, pos: [0, PAD_H - 0.006, 0] },
      { geom: new THREE.TorusGeometry(0.05, 0.004, 5, 20), color: p.gold, pos: [0, PAD_H - 0.002, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.02, 10, 8), color: p.gold, pos: [0, -0.085, 0] },
      ...[-0.05, 0.0, 0.05].map(y => ({ geom: new THREE.CylinderGeometry(0.0185, 0.0185, 0.008, 12), color: p.gold, pos: [0, y, 0] })),
      { geom: new THREE.CylinderGeometry(0.0125, 0.016, 0.02, 10), color: p.gold, pos: [0, 0.09, 0] },
      ...[0, 1, 2, 3].map(i => ({ geom: new THREE.BoxGeometry(0.004, 0.004, 0.04), color: p.gold, pos: [Math.sin(i * Math.PI / 2) * 0.025, PAD_H - 0.002, Math.cos(i * Math.PI / 2) * 0.025], rot: [0, i * Math.PI / 2, 0] })),
      { geom: new THREE.CylinderGeometry(0.007, 0.007, 0.003, 10), color: p.accent, glow: true, pos: [0, PAD_H + 0.0005, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1.1, 0], [{ type: 'capsule', r: 0.018, hh: 0.08 }], { mat: 'metal', mass: 0.3 });
    this.stick = this.item(t, { kind: 'stick', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.08 });
    return this.stick;
  }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.04; return v; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.heldAt = -1; this.ended = false; this.up = 0; this.falls = 0; this.got = 0; this.done = this.L.rings.map(() => false);
    this.th = [0, 0]; this.om = [0, 0]; this.mode = 'idle'; this.vf = null; this.pp = null; this.af = [0, 0];
    this.origin = null; this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    for (const m of this.rings) { m.visible = false; m.material = this.ringMat; }
    this.detail = '';
  }
  get rt() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }

  // pad position (booth-local) from the stick's body (this physics step) or from its drawn pose
  padLocal(out = new V3(), drawn = false) {
    const b = this.stick.body;
    let pos, q;
    if (drawn) { pos = this.stick.obj.position; q = this.stick.obj.quaternion; }
    else { const t = b.translation(), r = b.rotation(); pos = new V3(t.x, t.y, t.z); q = new Q(r.x, r.y, r.z, r.w); }
    return out.set(0, PAD_H, 0).applyQuaternion(q).add(pos).applyMatrix4(this.inv);
  }
  noseDir(out = new V3()) { const sx = Math.sin(this.th[0]), sz = Math.sin(this.th[1]); return out.set(sx, Math.sqrt(Math.max(0.05, 1 - sx * sx - sz * sz)), sz).normalize(); }
  ringPos(i, t, out = new V3()) {
    const R = this.L.rings[i], o = this.origin, y0 = o.y + ROCKET_H;
    const u = clamp((t - R[0]) / R[1], 0, 1);
    if (this.L.orbit) { const O = this.L.orbit, a = R[2] + R[3] * u; return out.set(o.x + O.cx + Math.cos(a) * O.r, y0, o.z + O.cz - Math.sin(a) * O.r * 0.8); }
    return out.set(o.x + R[2][0] + (R[3][0] - R[2][0]) * u, y0 + R[2][1] + (R[3][1] - R[2][1]) * u, o.z + R[2][2] + (R[3][2] - R[2][2]) * u);
  }
  gust(t) {
    let a = 0;
    for (const [g0, s, d, str] of this.L.gusts) if (t > g0 && t < g0 + d) a += -s * str * Math.sin(Math.PI * (t - g0) / d) ** 2;
    return a;
  }

  // ------------------------------------------------------------------ physics rate: the pendulum
  _step(dt) {
    if (this.state !== 'play' || this.t0 < 0 || this.ended) return;
    const held = this.stick.state === 'held';
    const p = this.padLocal();
    if (!this.pp) { this.pp = p.clone(); this.vf = new V3(); this.vprev = new V3(); }
    const v = p.clone().sub(this.pp).multiplyScalar(1 / dt);
    this.pp.copy(p);
    const k = 1 - Math.exp(-dt / SMOOTH);
    this.vf.lerp(v, k);
    const a = this.vf.clone().sub(this.vprev).multiplyScalar(1 / dt);
    this.vprev.copy(this.vf);
    const t = this.rt;
    if (this.mode === 'up') {
      if (!held) { this._topple('dropped'); return; }
      this.up += dt;
      const ga = [this.gust(t), 0], acc = [a.x, a.z];
      for (let i = 0; i < 2; i++) {
        const th = this.th[i];
        const al = (G * Math.sin(th) - clamp(acc[i], -15, 15) * Math.cos(th)) / LEFF - DAMP * this.om[i] + ga[i];
        this.om[i] += al * dt; this.th[i] += this.om[i] * dt;
      }
      if (Math.hypot(this.th[0], this.th[1]) > FALL) this._topple('tipped');
      else this._rings(t, p);
    } else if (this.mode === 'fall') {
      this.fallT += dt;
      for (let i = 0; i < 2; i++) { this.om[i] += (G * Math.sin(this.th[i]) / LEFF) * dt; this.th[i] = clamp(this.th[i] + this.om[i] * dt, -1.5, 1.5); }
      if (this.fallT > BACK && held && this.vf.length() < 0.25) { this.mode = 'up'; this.th = [0, 0]; this.om = [0, 0]; this.game.audio?.play('pop', { pos: this.kit.toWorld(p) }); this.stick.hand?.pulse(0.3, 30); }
    }
  }
  _topple(why) {
    this.mode = 'fall'; this.fallT = 0; this.falls++;
    if (Math.hypot(this.th[0], this.th[1]) < 0.05) this.th[0] = 0.05;
    const at = this.kit.toWorld(this.padLocal(new V3(), true).add(new V3(0, 0.3, 0)));
    this.game.audio?.play('thunk', { pos: at, strength: 0.5 });
    this.game.fx?.burst?.('dust', at, this.pal.sand);
    this.stick.hand?.pulse(0.7, 90);
    if (this.falls === 1) this.game.fx?.say?.(why === 'dropped' ? 'Keep hold of the stick!' : 'Whoops! Watch the nose', at);
    this.log.push({ ev: 'fall', t: +this.rt.toFixed(2) });
  }
  _rings(t, p) {
    const nose = this.noseDir().multiplyScalar(ROCKET_H).add(p);
    this.L.rings.forEach((R, i) => {
      if (this.done[i] || t < R[0] || t > R[0] + R[1]) return;
      const c = this.ringPos(i, t);
      if (Math.hypot(nose.x - c.x, nose.z - c.z) < this.L.ringR && Math.abs(nose.y - c.y) < RING_DY) {
        this.done[i] = true; this.got++;
        const at = this.kit.toWorld(c);
        const n = this.L.rings.length, worth = k => Math.round(RING_PTS * (k / n) ** RING_POW);
        this.award(worth(this.got) - worth(this.got - 1), 'ring', at);
        this.game.audio?.play('ding', { pos: at, strength: 0.6 });
        this.game.fx?.burst?.('sparkle', at, this.pal.gold, 0.5);
        this.stick.hand?.pulse(0.5, 50);
        this.rings[i].material = this.gotMat;
        this.log.push({ ev: 'ring', i, t: +t.toFixed(2) });
      }
    });
  }

  // ------------------------------------------------------------------ per frame: start, clock, fans, drawing
  tick() {
    if (this.state !== 'play') return;
    if (this.t0 < 0) {
      // a little launch clamp holds the rocket upright until you've lifted the stick and are still for a moment
      if (this.stick.state !== 'held') { this.heldAt = -1; return; }
      if (this.heldAt < 0) { this.heldAt = this.turnTime; this.game.fx?.say?.('Ready...', this.kit.toWorld([0, 2.0, -0.3])); }
      if (this.turnTime - this.heldAt < CLAMP) return;
      this.t0 = this.turnTime; this.mode = 'up'; this.th = [0, 0]; this.om = [0, 0];
      this.origin = this.padLocal(new V3(), true);
      this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.5, 0]) });
      this.game.fx?.say?.('Balance!', this.kit.toWorld([0, 2.0, -0.3]));
    }
    if (this.ended) return;
    const rt = this.rt;
    this.bar.scale.x = Math.max(0.001, 1 - rt / ROUND);
    for (const f of this.fans) {
      const on = this.L.gusts.some(([g0, s, d]) => s === f.s && rt > g0 - WARN && rt < g0 + d);
      const blow = this.L.gusts.some(([g0, s, d]) => s === f.s && rt > g0 && rt < g0 + d);
      f.mat.color.set(blow ? this.pal.teal : on ? this.pal.accent : this.pal.dark);
      if (on && !f.warned) { f.warned = true; this.game.audio?.play('whistle', { pos: this.kit.toWorld([f.s * 0.9, this.fanY, -0.15]), strength: 0.3 }); }
      if (!on) f.warned = false;
    }
    if (rt >= ROUND) {
      this.ended = true;
      const f = clamp(this.up / ROUND, 0, 1), bal = Math.round(BAL_PTS * f);
      const n = this.L.rings.length;
      this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.5, -0.3]) });
      if (!this.falls && this.got === n) { this.makeAce(this.kit.toWorld([0, 2, -0.3])); this.detail = `Never fell, all ${n} rings!`; }
      else {
        if (bal > 0) this.award(bal, `${Math.round(f * 100)}% balanced`, this.kit.toWorld([0, 1.9, -0.3]));
        this.detail = `${this.got} of ${n} rings, ${this.falls ? this.falls + ' fall' + (this.falls > 1 ? 's' : '') : 'no falls'}`;
      }
      for (const f2 of this.fans) f2.mat.color.set(this.pal.dark);
      this.later(1.0, () => this.clear());
    }
  }
  afterPhysics() { super.afterPhysics(); this._draw(); }
  idleTick() { this._draw(); }
  _draw() {
    if (!this.stick) return;
    const p = this.padLocal(new V3(), true);
    const showUp = this.state !== 'play' || this.mode !== 'fall' || this.fallT < 0.6;
    this.rocket.visible = showUp;
    this.rocket.position.copy(p);
    this.rocket.quaternion.setFromUnitVectors(new V3(0, 1, 0), this.state === 'play' && this.t0 >= 0 ? this.noseDir() : new V3(0, 1, 0));
    const rt = this.rt;
    this.rings.forEach((m, i) => {
      const R = this.L.rings[i];
      m.visible = this.state === 'play' && this.origin && rt >= R[0] - 0.4 && rt <= R[0] + R[1] + (this.done[i] ? 0.3 : 0) && !this.ended;
      if (m.visible) { this.ringPos(i, Math.max(rt, R[0]), m.position); m.scale.setScalar(this.done[i] ? 1.3 : clamp((rt - R[0] + 0.4) / 0.4, 0.2, 1)); }
    });
  }
  busy() { return false; }
  aimTargets() { return []; }
  afterThrow(item) { this.toTray(item); }
  finish() { const s = this.stick; if (s.hand) { s.hand.held = null; s.hand.holdBtn = null; } this.toTray(s); super.finish(); }

  // ------------------------------------------------------------------ a scripted player
  // Picks up the stick, then every frame reads the rocket's lean (a moment late, a little wrong), and moves the hand with
  // the acceleration that brings the lean back to the lean it wants (a PD loop); to travel to a ring it wants a small
  // lean toward it. Hands tremble a little; kids react later and read the lean worse.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd);
    const S = {}; for (const k in BOT) S[k] = Math.max(0, bySkill(skill, BOT[k]));
    S.delay *= 0.8 + 0.4 * rnd();
    const spread = clamp((1 - skill) * 2.2, 0.3, 1.4), focus = 1 - spread * 0.35 + spread * rnd() ** 2;          // some turns they chase the rings sharper than others
    S.kx = Math.min(2.1, S.kx * Math.sqrt(focus)); S.notice /= focus; S.ff = Math.min(1, S.ff * focus);
    await d.grab(side, this.stick, this.kit.toWorld([0, 1.15, STAND - 0.38]));
    const hist = [], ph = [0, 1, 2, 3].map(() => ({ f: 1 + rnd() * 4, p: rnd() * 6.3 }));
    const trem = (t, i) => Math.sin(ph[i].f * 6.283 * t + ph[i].p) * 0.6 + Math.sin(ph[(i + 1) % 4].f * 9.7 * t + ph[i].p) * 0.4;
    let pos = null, vel = new V3(), bias = [g() * S.read, g() * S.read], biasT = 0;
    await d.custom(side, (h, t, dt) => {
      if (!alive()) return true;
      if (!pos) pos = h.pos.clone();
      hist.push({ t, th: [...this.th], om: [...this.om], up: this.mode === 'up' });
      while (hist.length > 2 && hist[1].t <= t - S.delay) hist.shift();
      const o = hist[0];
      if (t - biasT > 0.7) { biasT = t; bias = [g() * S.read, g() * S.read]; }
      const local = this.kit.toLocal(pos).add(new V3(0, PAD_H, 0)), rt = this.rt;
      // where to go: the ring that is up now (once noticed), else home
      let goal = this.origin ? this.origin.clone() : local.clone();
      if (rt >= 0) {
        const i = this.L.rings.findIndex((R, j) => !this.done[j] && rt > R[0] + S.notice && rt < R[0] + R[1]);
        if (i >= 0) { goal = this.ringPos(i, Math.min(rt + 0.6, this.L.rings[i][0] + this.L.rings[i][1])); goal.y -= ROCKET_H; }
      }
      const vl = vel.clone().applyQuaternion(this.invQ), acc = [0, 0];
      const err = [goal.x - local.x, goal.z - local.z], vv = [vl.x, vl.z];
      for (let i = 0; i < 2; i++) {
        const th = o.up ? o.th[i] + bias[i] : 0, om = o.up ? o.om[i] : 0;
        // a fan they see glowing: lean the rocket a little into the wind before it blows, so it doesn't push them away
        const into = i === 0 && rt >= 0 ? -S.ff * LEFF * this.gust(rt + 0.35) / G : 0;
        acc[i] = !o.up ? -4 * vv[i] + 2 * err[i] : clamp(G * th + LEFF * (S.kp * (th - into) + S.kd * om) - S.kx * clamp(err[i], -0.3, 0.3) + S.kv * vv[i] , -S.amax, S.amax);
      }
      const ay = clamp(3 * (goal.y - local.y) - 2.5 * vl.y, -1.5, 1.5);
      vel.add(new V3(acc[0], ay, acc[1]).applyQuaternion(this.rootQ).multiplyScalar(dt));
      pos.addScaledVector(vel, dt);
      h.pos.copy(pos).add(new V3(trem(t, 0), trem(t, 1) * 0.5, trem(t, 2)).multiplyScalar(S.tremor));
      h.quat.copy(this.rootQ); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return false;
    });
  }
}

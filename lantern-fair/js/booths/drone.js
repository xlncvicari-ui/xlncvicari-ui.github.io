// DRONE PILOT: a toy remote on the stand, a little Art Deco quad-drone on a launch pad, and a course of ring gates hung
// down the canyon in front of you. Pick up the remote and the 45 s run starts. Fly the drone through the gates in order
// (the next one glows teal; the last one is gold). You never move: the drone does.
// Controls (both work, together too): tilt the remote like a real one (nose down = forward, nose up = back, roll = slide
// sideways; measured from how you held it when you picked it up) or push the thumbstick of the hand holding it. Squeeze
// the index trigger to climb (a light squeeze hovers); let go and it sinks gently. Mars air is thin and gravity low,
// so the drone drifts: it takes about half a second to pick up or lose speed.
// Real-life trick (flying any small drone): slow down before a gate and line up square to it, then go through straight;
// a drone flown flat out overshoots and clips the ring. Fly smooth curves, look ahead to the next gate.
// Clipping a ring bounces the drone off with a buzz (no crash; it costs time). While you hold the remote your
// thumbstick flies the drone, not you (the walking and turning sticks are paused until you put it down).
// Points: 45 for the gates (shared out evenly, each one in order), and a time bonus when you finish: 44 just over the gold par
// falling to 0 at one and a half times the par. Turns cap at 99. ACE: every gate, finished under the gold par time.
// Layouts: 0 Canyon Slalom (left, right, down the canyon and back round), 1 Tower Climb (gates spiral up round a chrome
// Deco spire), 2 Swinging Gate (the middle gate swings slowly on a long arm: time it).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import * as Deco from './mars-deco.js';
import { Booth } from './base.js';

const STAND = 0.45, PAD = new V3(0, 0.92, -0.85), LIMIT = 45;
const VMAX = 1.5, VTAU = 0.45, SINK = -0.32, CLIMB = 0.95;   // m/s, response time (s), vertical speeds
const DR = 0.1, RING = 0.36, TUBE = 0.025;                    // drone radius; gate ring centre radius and tube
const TILT_DEAD = 0.07, TILT_FULL = 0.42;                      // remote tilt (rad) for no / full speed
const BOUND = { x: 1.75, z0: -0.45, z1: -5.35, y0: 0.32, y1: 2.65 };
const GATE_PTS = 45, BONUS = 44, SLOW = 1.5;                 // gate points, the time bonus, where it runs out (x par)
const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0), AZ = new V3(0, 0, 1);
const D2R = Math.PI / 180;
const G = (x, y, z, n = [0, 0, 1], more = {}) => ({ c: new V3(x, y, z), n: new V3(...n).normalize(), ...more });
const tower = (cx, cz, r, i) => { const a = (-40 - i * 64) * D2R; return G(cx + r * Math.sin(a), 0.8 + i * 0.3, cz + r * Math.cos(a), [Math.cos(a), 0, -Math.sin(a)]); };
const LAYOUTS = [
  { name: 'Canyon Slalom', gold: 14.75, gates: [G(-0.6, 1.25, -1.75), G(0.7, 1.6, -2.65), G(-0.6, 1.05, -3.55), G(0.65, 1.9, -4.45), G(-0.7, 1.5, -4.75, [1, 0, 0]), G(-1.2, 1.0, -3.0)] },
  { name: 'Tower Climb', gold: 10.8, tower: { x: 0, z: -3.1, r: 0.22 }, gates: [0, 1, 2, 3, 4, 5].map(i => tower(0, -3.1, 0.95, i)) },
  { name: 'Swinging Gate', gold: 8.8, gates: [G(0, 1.2, -1.8), G(-0.9, 1.6, -2.9), G(0.3, 1.4, -3.75, [0, 0, 1], { swing: { pivot: new V3(0.3, 2.6, -3.75), A: 0.3, P: 5.5 } }), G(1.05, 1.2, -4.6), G(-0.5, 1.75, -4.85, [1, 0, 0])] },
];

export default class DronePilot extends Booth {
  static info = {
    id: 'drone', name: 'Drone Pilot', icon: 'drone',
    how: 'Pick up the remote. Tilt it (or push its stick) to fly, trigger to climb. Fly the gates in order!',
    ace: 'Every gate, under the gold par time',
    items: 1, shell: { w: 3.8, d: 5.8, h: 2.8, walls: false, back: false, counter: false }, wrap: 1.2,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.gates = L.gates.map((g, i) => ({ ...g, c: g.c.clone(), cur: g.c.clone(), i, last: i === L.gates.length - 1 }));
    // the canyon floor: red sand with a gold chevron border, low mesas down both sides and a big one at the back
    k.box(3.7, 0.03, 4.9, [0, 0.115, -2.95], p.sand, { shade: 0.05 });
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) k.box(0.16, 0.006, 0.03, [-1.4 + i * 0.4 + s * 0.055, 0.133, -0.55], p.gold, { rot: [0, s * 0.6, 0] });
    for (const [x, z, w, h] of [[-2.1, -1.6, 0.6, 0.7], [2.1, -2.2, 0.7, 0.95], [-2.15, -3.6, 0.8, 1.2], [2.2, -4.4, 0.7, 0.8], [-1.2, -5.85, 1.3, 1.5], [1.0, -5.9, 1.5, 1.05]]) {
      k.box(w, h, w * 0.9, [x, h / 2, z], p.stone, { shade: 0.2 });
      k.box(w * 0.8, h * 0.35, w * 0.7, [x, h + h * 0.175, z], p.deck, {});
      k.box(w * 0.82, 0.02, w * 0.72, [x, h * 0.6, z + 0.002], p.sand, {});
    }
    // the launch pad: a stepped teal plinth with a gold ring and an H of cream tiles
    k.cyl(0.24, 0.28, 0.12, [PAD.x, 0.06, PAD.z], p.trim, { seg: 20 });
    k.cyl(0.05, 0.07, PAD.y - 0.16, [PAD.x, (PAD.y - 0.16) / 2 + 0.1, PAD.z], p.post, { seg: 12 });
    k.cyl(0.2, 0.17, 0.06, [PAD.x, PAD.y - 0.03, PAD.z], p.trim, { seg: 24 });
    k.torus(0.19, 0.008, [PAD.x, PAD.y + 0.002, PAD.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 28 });
    for (const [w, d, x] of [[0.025, 0.16, -0.05], [0.025, 0.16, 0.05], [0.1, 0.025, 0]]) k.box(w, 0.004, d, [PAD.x + x, PAD.y + 0.002, PAD.z], p.cream, {});
    // the gates: chrome rings on poles (or arms off the spire); the swinging one is its own mesh
    for (const g of this.gates) {
      g.q = new Q().setFromUnitVectors(AZ, g.n);
      if (g.swing) { this._swinger(g); continue; }
      k.torus(RING, TUBE, g.c, g.last ? p.gold : p.metal, { rot: g.q, seg: 32, tseg: 8, ground: false });
      k.torus(RING + TUBE * 1.8, 0.006, g.c, p.cream, { rot: g.q, seg: 32, tseg: 4, ground: false });
      if (L.tower) {
        const d = new V3(L.tower.x - g.c.x, 0, L.tower.z - g.c.z), len = d.length() - L.tower.r, mid = g.c.clone().addScaledVector(d.normalize(), (len + RING) / 2);
        k.box(0.03, 0.03, len - RING, mid, p.gold, { rot: [0, Math.atan2(d.x, d.z), 0], ground: false });
      } else {
        const y0 = g.c.y - RING - TUBE;
        k.cyl(0.02, 0.025, y0, [g.c.x, y0 / 2 + 0.1, g.c.z], p.metal, { seg: 8 });
        k.cyl(0.09, 0.11, 0.05, [g.c.x, 0.15, g.c.z], p.trim, { seg: 14 });
      }
      // a numbered pip of bulbs above it (1..n)
      for (let j = 0; j <= g.i; j++) k.sphere(0.022, [g.c.x + (j - g.i / 2) * 0.06, g.c.y + RING + 0.09, g.c.z], g.last ? p.gold : p.bulb2, { glow: true, seg: 6, ground: false });
    }
    if (L.tower) {
      // a chrome Art Deco spire: stepped base, fluted shaft, a sunburst crown
      const T = L.tower;
      for (const [r, h, y, c] of [[0.5, 0.2, 0.1, p.trim], [0.38, 0.2, 0.3, p.cream], [0.28, 0.2, 0.5, p.trim]]) k.cyl(r, r * 1.08, h, [T.x, y, T.z], c, { seg: 20 });
      k.cyl(T.r * 0.85, T.r, 2.2, [T.x, 1.7, T.z], p.metal, { seg: 16 });
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.box(0.02, 2.1, 0.02, [T.x + Math.cos(a) * T.r * 0.95, 1.7, T.z + Math.sin(a) * T.r * 0.95], p.gold, {}); }
      k.cone(0.16, 0.5, [T.x, 3.05, T.z], p.gold, { seg: 12 });
      k.sphere(0.07, [T.x, 3.3, T.z], p.bulb, { glow: true, seg: 10 });
    }
    // the clock: a teal bar on a gold frame left of the pad, burning down through the run
    k.box(0.62, 0.05, 0.05, [0, 0.55, -0.42], p.gold, {});
    for (const s of [-1, 1]) k.box(0.04, 0.5, 0.04, [s * 0.3, 0.3, -0.42], p.post, {});
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.03), this.game.material(p.accent, 'glow'));
    this.bar.position.set(0, 0.6, -0.42); this.root.add(this.bar);
    // the glow round the next gate
    this.halo = new THREE.Mesh(new THREE.TorusGeometry(RING + 0.05, 0.012, 6, 40), this.game.material(p.accent, 'glow'));
    this.goldHalo = this.game.material(p.gold, 'glow'); this.tealHalo = this.halo.material;
    this.root.add(this.halo);
    this._drone();
    this._decor();
    this.onStep(dt => this.fly(dt));
  }
  // ---- round six (all visual, no colliders, all outside the drone's flying box): a tall Deco gate over the front of the
  // course with its beam above the ceiling, lamps along the edges of the floor, stepped towers beside the course, the canyon
  // and spires closing the far end, two moons
  _decor() {
    const k = this.kit, p = this.pal;
    Deco.gate(k, p, { hx: 1.88, z: -0.4, h: 2.85, r: 0.6 });
    for (const s of [-1, 1]) Deco.sconce(k, p, [s * 1.88, 1.6, -0.32]);
    Deco.floorPlate(k, p, { w: 1.2, d: 0.8, z: 0.35, y0: 0.06 });
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const z = -1.2 - i * 1.0; k.cyl(0.016, 0.02, 0.1, [s * 1.82, 0.18, z], p.gold, { seg: 8 }); k.sphere(0.018, [s * 1.82, 0.245, z], i === 4 ? p.gold : p.bulb, { glow: true, seg: 6 }); }
    for (let i = 0; i < 6; i++) k.box(3.6, 0.004, 0.015, [0, 0.131, -1.1 - i * 0.8], Deco.tint(p.stone, i, 0.12), { ground: false, shade: 0 });
    for (const [x, z, h, sd] of [[-2.3, -2.7, 2.4, 1], [2.3, -3.3, 2.1, 2], [-2.25, -4.9, 1.9, 3], [2.3, -1.2, 1.7, 4]]) Deco.stepTower(k, p, [x, z], h, 0.3, sd);
    Deco.canyonWall(k, p, { x0: -2.1, x1: 2.1, z: -6.35, h: 3.2, seed: 11 });
    for (const [x, sd] of [[-1.45, 1], [1.5, 2]]) Deco.spire(k, p, [x, -6.95], 3.6 + sd * 0.25, 0.26, sd);
    Deco.moonStem(k, p, [-0.5, 3.6, -6.7], 0.17); Deco.moonStem(k, p, [0.7, 3.25, -6.75], 0.11);
  }
  _swinger(g) {
    const p = this.pal, S = g.swing, len = S.pivot.y - g.c.y;
    const geo = merged([
      { geom: new THREE.TorusGeometry(RING, TUBE, 8, 32), color: g.last ? p.gold : p.metal, pos: [0, -len, 0] },
      { geom: new THREE.TorusGeometry(RING + TUBE * 1.8, 0.006, 4, 32), color: p.cream, pos: [0, -len, 0] },
      { geom: new THREE.BoxGeometry(0.03, len - RING, 0.03), color: p.gold, pos: [0, -(len - RING) / 2, 0] },
      { geom: new THREE.SphereGeometry(0.05, 10, 8), color: p.trim },
    ]);
    g.mesh = new THREE.Mesh(geo, this.game.material(0, 'vertex'));
    g.mesh.position.copy(S.pivot); this.root.add(g.mesh);
    // the gantry it hangs from
    const k = this.kit;
    k.box(1.9, 0.08, 0.08, [S.pivot.x, S.pivot.y + 0.05, S.pivot.z], p.trim, {});
    for (const s of [-1, 1]) k.cyl(0.03, 0.04, S.pivot.y + 0.05, [S.pivot.x + s * 0.95, (S.pivot.y + 0.05) / 2, S.pivot.z], p.metal, { seg: 8 });
  }
  _drone() {
    const p = this.pal, parts = [
      { geom: new THREE.BoxGeometry(0.1, 0.035, 0.12), color: p.cream },
      { geom: new THREE.BoxGeometry(0.104, 0.01, 0.124), color: p.gold, pos: [0, 0.006, 0] },
      { geom: new THREE.SphereGeometry(0.018, 10, 8), color: p.accent, pos: [0, 0.0, -0.062], glow: true },
      // round six: a teal glass canopy, a little gold fan on the nose, chrome skids
      { geom: new THREE.SphereGeometry(0.035, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), color: p.glass, pos: [0, 0.011, 0.005], scale: [1, 0.7, 1.2] },
      ...[0, 1, 2, 3, 4].map(i => ({ geom: new THREE.BoxGeometry(0.004, 0.02, 0.003), color: p.gold, pos: [Math.sin((i - 2) * 0.45) * 0.014, 0.012 + Math.cos((i - 2) * 0.45) * 0.014, -0.061], rot: [0, 0, -(i - 2) * 0.45] })),
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.006, 0.006, 0.12), color: p.white, pos: [s * 0.04, -0.03, 0] })),
      ...[-1, 1].flatMap(s => [-1, 1].map(z => ({ geom: new THREE.BoxGeometry(0.004, 0.014, 0.004), color: p.white, pos: [s * 0.04, -0.022, z * 0.04] }))),
    ];
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      parts.push({ geom: new THREE.BoxGeometry(0.11, 0.012, 0.016), color: p.trim, pos: [sx * 0.05, 0, sz * 0.05], rot: [0, sx * sz * Math.PI / 4, 0] });
      parts.push({ geom: new THREE.TorusGeometry(0.042, 0.005, 4, 18), color: p.gold, pos: [sx * 0.09, 0.012, sz * 0.09], rot: [Math.PI / 2, 0, 0] });
      parts.push({ geom: new THREE.SphereGeometry(0.008, 6, 4), color: sz < 0 ? p.bulb2 : p.red, pos: [sx * 0.09, -0.02, sz * 0.09], glow: true });
    }
    this.droneMesh = new THREE.Mesh(merged(parts), this.game.material(0, 'vertex'));
    this.root.add(this.droneMesh);
    this.props = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.003, 0.01), this.game.material(p.dark, 'matte'));
      m.position.set(sx * 0.09, 0.016, sz * 0.09); this.droneMesh.add(m); return m;
    });
    this.dp = new V3(); this.dv = new V3();
  }

  makeItem() {
    const p = this.pal, geo = merged([
      { geom: new THREE.BoxGeometry(0.15, 0.035, 0.09), color: p.trim },
      { geom: new THREE.BoxGeometry(0.152, 0.008, 0.092), color: p.gold, pos: [0, 0.019, 0] },
      ...[-0.04, 0.04].map(x => ({ geom: new THREE.CylinderGeometry(0.008, 0.008, 0.025, 8), color: p.dark, pos: [x, 0.033, 0.005] })),
      ...[-0.04, 0.04].map(x => ({ geom: new THREE.SphereGeometry(0.013, 8, 6), color: p.cream, pos: [x, 0.048, 0.005] })),
      { geom: new THREE.CylinderGeometry(0.003, 0.003, 0.12, 5), color: p.metal, pos: [0.06, 0.07, -0.035] },
      { geom: new THREE.SphereGeometry(0.008, 6, 4), color: p.red, pos: [0.06, 0.13, -0.035], glow: true },
      // round six: a glowing teal screen between the sticks, chevrons, gold stick collars, chrome grips
      { geom: new THREE.BoxGeometry(0.035, 0.002, 0.03), color: p.accent, pos: [0, 0.0235, 0.012], glow: true },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.02, 0.0025, 0.004), color: p.gold, pos: [s * 0.006, 0.0235, -0.012], rot: [0, s * 0.6, 0] })),
      ...[-0.04, 0.04].map(x => ({ geom: new THREE.TorusGeometry(0.012, 0.0025, 4, 12), color: p.gold, pos: [x, 0.024, 0.005], rot: [Math.PI / 2, 0, 0] })),
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.02, 0.03, 0.07), color: p.white, pos: [s * 0.072, -0.012, 0.012] })),
      { geom: new THREE.CylinderGeometry(0.006, 0.006, 0.01, 6), color: p.gold, pos: [0.06, 0.013, -0.035] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1.1, STAND - 0.4], [{ type: 'box', hx: 0.075, hy: 0.018, hz: 0.045 }], { mat: 'plastic', mass: 0.25 });
    this.remote = this.item(t, { kind: 'remote', tool: true, holdOffset: new V3(0, 0.01, -0.06), holdRot: [0.5, 0, 0], radius: 0.08 });
    return this.remote;
  }

  setup() {
    this.tok = (this.tok || 0) + 1;
    this.runT = 0; this.started = false; this.ended = false; this.next = 0; this.passT = []; this.bumps = 0; this.ref = null;
    this.dp.copy(PAD).add(new V3(0, 0.03, 0)); this.dv.set(0, 0, 0); this.tilt = new V3();
    for (const g of this.gates) this.gatePos(g, 0);
    this.detail = '';
    this.draw(0);
  }

  // where gate g's centre is at run time t (the swinging one swings on its arm; everyone sees the same swing)
  gatePos(g, t) { const out = this.posAt(g, t, g.cur); if (g.swing) g.ang = this.swingAng(g, t); return out; }
  swingAng(g, t) { return g.swing.A * Math.sin(2 * Math.PI * t / g.swing.P); }
  posAt(g, t, out = new V3()) {
    if (!g.swing) return out.copy(g.c);
    const S = g.swing, a = this.swingAng(g, t), len = S.pivot.y - g.c.y;
    return out.set(S.pivot.x + Math.sin(a) * len, S.pivot.y - Math.cos(a) * len, S.pivot.z);
  }

  // the pilot's inputs: thumbstick plus the remote's tilt from where it was picked up; trigger to climb
  input() {
    const r = this.remote, h = r.state === 'held' ? r.hand : null, out = { x: 0, z: 0, up: null };
    if (!h || this.ended) return out;
    const inv = this.kit.quatWorld([0, 0, 0]).invert(), q = inv.multiply(h.quat);
    const f = new V3(0, 0, -1).applyQuaternion(q), rr = new V3(1, 0, 0).applyQuaternion(q);
    const pitch = Math.asin(clamp(f.y, -1, 1)), roll = Math.asin(clamp(rr.y, -1, 1));
    if (!this.ref) this.ref = { pitch, roll };
    const tl = a => Math.sign(a) * clamp((Math.abs(a) - TILT_DEAD) / (TILT_FULL - TILT_DEAD), 0, 1);
    out.z = clamp(-h.stick.y - tl(pitch - this.ref.pitch), -1, 1);
    out.x = clamp(h.stick.x - tl(roll - this.ref.roll), -1, 1);
    out.up = clamp(h.trigger, 0, 1);
    return out;
  }

  // ------------------------------------------------------------------ 120 Hz: the drone's flight, gates, bumps
  fly(dt) {
    if (this.state !== 'play' && this.state !== 'wrap') return;
    if (!this.started) return;
    if (!this.ended) this.runT += dt;
    const inp = this.input(), v = this.dv, p = this.dp, p0 = p.clone();
    const vy = inp.up == null ? 0 : SINK + (CLIMB - SINK) * inp.up;
    const want = new V3(inp.x * VMAX, this.ended ? 0 : vy, -inp.z * VMAX), k = 1 - Math.exp(-dt / VTAU);
    this.tilt.set(want.z - v.z, 0, -(want.x - v.x)).multiplyScalar(0.35);
    v.lerp(want, k);
    p.addScaledVector(v, dt);
    // the course's edges, the floor and the pad
    const onPad = Math.hypot(p.x - PAD.x, p.z - PAD.z) < 0.22, floor = onPad ? PAD.y + 0.03 : BOUND.y0;
    if (p.y < floor) { p.y = floor; v.y = Math.max(0, v.y); }
    if (p.y > BOUND.y1) { p.y = BOUND.y1; v.y = Math.min(0, v.y); }
    if (Math.abs(p.x) > BOUND.x) { p.x = Math.sign(p.x) * BOUND.x; v.x *= -0.3; }
    if (p.z > BOUND.z0) { p.z = BOUND.z0; v.z *= -0.3; }
    if (p.z < BOUND.z1) { p.z = BOUND.z1; v.z *= -0.3; }
    const T = this.L.tower;
    if (T) { const d = new V3(p.x - T.x, 0, p.z - T.z), r = d.length(); if (r < T.r + DR + 0.04 && p.y < 2.8) { d.divideScalar(r || 1); p.addScaledVector(d, T.r + DR + 0.04 - r); const vn = v.dot(d); if (vn < 0) v.addScaledVector(d, -1.4 * vn); this.bump(p); } }
    for (const g of this.gates) {
      const c = this.gatePos(g, this.runT), q = p.clone().sub(c), along = q.dot(g.n), w = q.addScaledVector(g.n, -along), rad = w.length();
      // the ring's tube: bounce off it
      const cl = c.clone().addScaledVector(w, RING / (rad || 1)), d = p.clone().sub(cl), dist = d.length();
      if (dist < DR + TUBE) { d.divideScalar(dist || 1); p.addScaledVector(d, DR + TUBE - dist); const vn = v.dot(d); if (vn < 0) v.addScaledVector(d, -1.5 * vn); this.bump(p); }
      // through the next gate (either way through)
      if (g.i === this.next && !this.ended) {
        const a0 = p0.clone().sub(c).dot(g.n), a1 = p.clone().sub(c).dot(g.n);
        if (a0 * a1 <= 0 && a0 !== a1) {
          const at = p0.clone().lerp(p, a0 / (a0 - a1)).sub(c);
          if (at.addScaledVector(g.n, -at.dot(g.n)).length() < RING) this.pass(g);
        }
      }
    }
    if (!this.ended && this.runT >= LIMIT) this.end(false);
  }
  bump(p) {
    if (this.runT - (this.lastBump ?? -9) < 0.3) return;
    this.lastBump = this.runT; this.bumps++;
    const w = this.kit.toWorld(p);
    this.game.audio?.play('boing', { pos: w, strength: 0.4 });
    this.remote.hand?.pulse(0.7, 60);
    this.log.push({ ev: 'bump', t: +this.runT.toFixed(2) });
  }
  pass(g) {
    this.next++; this.passT.push(this.runT);
    const w = this.kit.toWorld(g.cur), per = GATE_PTS / this.gates.length;
    const pts = Math.round(per * this.next) - Math.round(per * (this.next - 1));
    this.award(pts, g.last ? 'finish!' : `gate ${this.next}`, w.clone().add(new V3(0, RING + 0.2, 0)));
    this.game.audio?.play(g.last ? 'bell' : 'ding', { pos: w, strength: 0.6 });
    this.game.fx?.burst?.('sparkle', w, g.last ? this.pal.gold : this.pal.accent);
    this.remote.hand?.pulse(0.5, 50);
    this.detail = `${this.next} of ${this.gates.length} gates`;
    if (this.next >= this.gates.length) this.end(true);
  }
  end(done) {
    this.ended = true;
    const T = this.runT, gold = this.L.gold, at = this.kit.toWorld([0, 2.0, -2.5]);
    if (done) {
      const bonus = Math.round(BONUS * clamp((SLOW * gold - T) / ((SLOW - 1) * gold), 0, 1));
      if (T <= gold) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); }
      else if (bonus > 0) this.award(bonus, `${T.toFixed(1)} s`, at);
      this.game.audio?.play('cheer', { pos: at });
      this.detail = `all ${this.gates.length} gates in ${T.toFixed(1)} s (gold par ${gold} s)`;
    } else {
      this.game.audio?.play('buzzer', { pos: at });
      this.game.fx?.say?.(`Time! ${this.next} of ${this.gates.length} gates`, at);
    }
    this.later(1.0, () => this.clear());
  }

  // ------------------------------------------------------------------ per frame: start, sticks, drawing
  tick(dt) {
    const r = this.remote, held = r.state === 'held' && !!r.hand;
    // picked up with the trigger: it stays in the hand, so the trigger is free to climb (squeeze the grip to put it down)
    if (held && r.hand.holdBtn === 'trigger') r.hand.holdBtn = 'grip';
    if (held && !this.started && this.state === 'play') { this.started = true; this.game.audio?.play('whoosh', { pos: this.kit.toWorld(PAD), strength: 0.4 }); }
    if (!held) this.ref = null;
    this._lock(held && this.state === 'play' && !this.ended);
    this.draw(dt);
  }
  // while you fly, the thumbstick is the drone's: the walking / turning / teleport sticks wait
  _lock(on) {
    const rig = this.game.rig;
    if (!rig) return;
    if (on && !rig.locked) { rig.locked = true; this._locked = true; }
    else if (!on && this._locked) { rig.locked = false; this._locked = false; }
  }
  finish() { this._lock(false); super.finish(); }
  idleTick() { this._lock(false); }   // a round that quits mid-turn sets the booth idle without finish()
  dispose() { this._lock(false); super.dispose(); }
  draw(dt) {
    const m = this.droneMesh;
    m.position.copy(this.dp);
    m.rotation.set(this.tilt?.x || 0, 0, this.tilt?.z || 0);
    const spin = this.started && !this.ended ? 60 : this.ended ? 20 : 0;
    this.props.forEach((pr, i) => { pr.rotation.y += (i % 2 ? 1 : -1) * spin * dt; });
    for (const g of this.gates) if (g.mesh) g.mesh.rotation.set(0, 0, g.ang || 0);
    const g = this.gates[this.next];
    this.halo.visible = !!g && !this.ended;
    if (g) { this.halo.position.copy(g.cur); this.halo.quaternion.copy(g.q); this.halo.material = g.last ? this.goldHalo : this.tealHalo; }
    const left = clamp(1 - this.runT / LIMIT, 0, 1);
    this.bar.scale.x = Math.max(0.001, left); this.bar.position.x = -0.28 * (1 - left);
  }
  aimTargets() { const g = this.gates[this.next] || this.gates[0]; return [this.kit.toWorld(g.cur)]; }

  // ------------------------------------------------------------------ a scripted pilot (thumbstick and trigger)
  // Picks up the remote and flies with the stick: to a point just in front of the next gate, square to it, then through.
  // It sees the drone a moment late (reaction lag), its thumb wobbles, it lines up a little off centre and flies slower
  // when less practised, so kids clip rings, miss lines and run out of time; practised pilots fly clean and quick.
  async bot(d, skill, rnd) {
    const tok = this.tok, sx = this.side || 1, side = sx === -1 ? 'left' : 'right';
    const gs = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    // a run has its own form: a casual pilot sometimes flies a clean one, sometimes a scrappy one
    const B = DronePilot.BOT, s = clamp(skill + gs() * B.form * 6 * skill * skill * (1 - skill), 0, 1);
    const lag = B.lag[0] + (1 - s) * B.lag[1], jit = B.jit[0] + (1 - s) * B.jit[1], spd = (B.spd[0] + s * B.spd[1]) * (1 + (B.vary[0] + (1 - s) * B.vary[1]) * gs()), err = B.err[0] + (1 - s) * B.err[1];
    const ph = [0, 1, 2, 3].map(() => rnd() * 6.3), fr = [0, 1, 2, 3].map(() => 0.6 + rnd() * 1.2);
    await d.grab(side, this.remote, this.kit.toWorld([0.15 * sx, 1.1, STAND - 0.25]));
    if (tok !== this.tok) return;
    const hist = [];
    let aimG = -1, off = new V3(), bumps = 0, pause = 0;
    const newOff = g => { const a = new V3().crossVectors(g.n, AY).normalize(); off.copy(a.multiplyScalar(gs() * err)).add(new V3(0, gs() * err * 0.8, 0)); };
    await d.custom(side, (h, t) => {
      if (tok !== this.tok || this.ended || this.state !== 'play') { h.stick.x = 0; h.stick.y = 0; h.trigger = 0; return true; }
      hist.push({ t, p: this.dp.clone() });
      while (hist.length > 2 && hist[1].t <= t - lag) hist.shift();
      const seen = hist[0].p, g = this.gates[this.next];
      if (!g) return false;
      if (aimG !== this.next && aimG >= 0) pause = t + (1 - s) * (1 - s) * B.pause * (0.6 + 0.8 * rnd());   // find the next gate
      if (aimG !== this.next || bumps !== this.bumps) { aimG = this.next; bumps = this.bumps; newOff(g); }
      // which side of the gate we are on, then: line up in front of it, or go through
      const c = this.posAt(g, this.runT + 0.3).add(off);
      const rel = seen.clone().sub(c), al = rel.dot(g.n), sgn = al >= 0 ? 1 : -1, lat = rel.clone().addScaledVector(g.n, -al).length();
      const lined = Math.abs(al) < 0.5 && lat < B.line + (1 - s) * 0.2;
      const tgt = lined ? c.clone().addScaledVector(g.n, -sgn * 0.45) : c.clone().addScaledVector(g.n, sgn * 0.42);
      const dv = tgt.sub(seen), dist = dv.length();
      const want = t < pause ? new V3() : dv.multiplyScalar(Math.min(VMAX * spd, dist * B.gain) / (dist || 1));
      const wob = i => Math.sin(fr[i] * 2 * Math.PI * t + ph[i]) * jit;
      h.stick.x = clamp(want.x / VMAX + wob(0), -1, 1);
      h.stick.y = clamp(want.z / VMAX + wob(1), -1, 1);
      h.trigger = clamp((want.y - SINK) / (CLIMB - SINK) + wob(2) * 0.6, 0, 1);
      return t > LIMIT + 5;
    });
    await d.set(side, 'grip', 0);
  }
}
// the scripted pilots: reaction lag (s), stick wobble, top speed (share of full), line-up error (m), steering gain, how
// square they need to be before going through (m), run-to-run speed spread, pause to find the next gate (s, kids), how much a run's form varies
DronePilot.BOT = { lag: [0.08, 0.35], jit: [0.03, 0.45], spd: [0.35, 0.65], err: [0.02, 0.22], gain: 2.2, line: 0.16, vary: [0.05, 0.1], pause: 2.5, form: 0.3 };

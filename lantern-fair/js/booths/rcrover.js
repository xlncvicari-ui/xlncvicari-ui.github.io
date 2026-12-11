// RC ROVER JUMP: a sand table with a model Mars canyon on it: a start pad, a jump ramp, and landing mesas of different
// heights beyond it. Pick up the chrome remote: the thumbstick of the hand holding it drives the little rover (push
// forward to go, more push = more speed, left and right to steer). Drive it at the ramp and fly. Land on a mesa and it
// lights up. After every jump a little crane lifts the rover back to its pad. Four jumps (50 s).
// Real-life trick (RC cars, BMX, ski jumps): the jump is decided before the lip. Line up straight, pick your speed early
// and hold it steady up the ramp: a wobble on the ramp throws it sideways, and too much speed overshoots.
// Here: the rover is a toy model with a little motor: its speed follows the stick (top speed 2.6 m/s) and it holds that
// speed up the ramp. Off the lip it flies a real arc in Mars gravity (0.38 g), so a few tenths of a m/s are the
// difference between two mesas. It lands only on a mesa it comes down on top of; hitting a mesa's side stops it dead.
// Points: each mesa pays its number once (15, 22, 30). ACE: land on the gold mesa.
// Layouts: DUNE RUN (one ramp, mesas in a line beyond it, the gold one last and highest), OFF-LINE PAD (the pad sits off
// to one side: swing round onto a ramp that points across the table), TWIN RAMPS (a gentle ramp and a steep kicker: the
// gold mesa is only reachable off the kicker).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.4, ROUND = 50, RUNS = 4, GR = 3.71;
const T = 0.82, TX = 0.8, TZ0 = -0.42, TZ1 = -2.3;           // table top, half width, near and far edges (local)
const VMAX = 2.6, ACC = 5, BRAKE = 6, STEER = 2.6;
const RAMP = (x, z, yaw, L, W, H) => ({ x, z, yaw, L, W, H });
const MESA = (x, z, yaw, D, W, H, pts, gold = false) => ({ x, z, yaw, D, W, H, pts, gold });
const fwdOf = yaw => ({ x: Math.sin(yaw), z: -Math.cos(yaw) });

// a mesa on a ramp's line, s metres on from the ramp's foot (D deep along the line, W wide, H high)
const ON = (L, ri, s, D, W, H, pts, gold = false) => { const r = L.ramps[ri], f = fwdOf(r.yaw); return { ...MESA(r.x + f.x * s, r.z + f.z * s, r.yaw, D, W, H, pts, gold), ri }; };
const LAY = (name, pad, ramps, ms) => { const L = { name, pad, ramps }; L.mesas = ms.map(m => ON(L, ...m)); return L; };
const LAYOUTS = [
  LAY('Dune Run', [0, -0.6, 0], [RAMP(0, -0.92, 0, 0.24, 0.24, 0.11)],
    [[0, 0.55, 0.11, 0.36, 0.05, 15], [0, 0.8, 0.11, 0.36, 0.09, 22], [0, 1.03, 0.11, 0.36, 0.13, 30], [0, 1.22, 0.045, 0.2, 0.17, 0, true]]),
  LAY('Off-Line Pad', [0.42, -0.6, 0], [RAMP(0.15, -1.05, -0.45, 0.24, 0.24, 0.11)],
    [[0, 0.5, 0.11, 0.34, 0.05, 15], [0, 0.72, 0.11, 0.34, 0.09, 22], [0, 0.93, 0.11, 0.34, 0.13, 30], [0, 1.12, 0.03, 0.2, 0.17, 0, true]]),
  LAY('Twin Ramps', [0, -0.5, 0], [RAMP(-0.3, -1.18, 0.12, 0.26, 0.22, 0.08), RAMP(0.28, -1.18, -0.1, 0.18, 0.2, 0.12)],
    [[0, 0.55, 0.11, 0.3, 0.05, 15], [0, 0.82, 0.11, 0.3, 0.09, 22], [1, 0.55, 0.11, 0.3, 0.1, 30], [1, 0.95, 0.045, 0.2, 0.22, 0, true]]),
];
// which ramp each mesa is reached from
const rampFor = (L, m) => L.ramps[m.ri || 0];
// scripted players by skill: speed choice error (m/s), how steady they hold the stick, line-up error (m), thinking (s)
const BOT = { vErr: [0.3, 0.11, 0.05], wobble: [0.12, 0.035, 0.02], line: [0.05, 0.025, 0.012], think: [1.2, 0.7, 0.4] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

export default class RCRoverJump extends Booth {
  static info = {
    id: 'rcrover', name: 'RC Rover Jump', icon: 'rover',
    how: 'Hold the remote: its thumbstick drives the rover. Hit the ramp at the right speed and land on a mesa!', ace: 'Land on the gold mesa',
    items: 1, shell: { w: 2.4, d: 2.6, walls: false, back: false, counter: false }, wrap: 1.2,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    // the sand table on chrome legs, a brass rim
    k.box(TX * 2, 0.06, TZ0 - TZ1, [0, T - 0.03, (TZ0 + TZ1) / 2], p.sand ?? p.floor, { collide: true, mat: 'ground' });
    for (const s of [-1, 1]) { k.box(0.03, 0.05, TZ0 - TZ1, [s * TX, T + 0.01, (TZ0 + TZ1) / 2], p.gold, {}); for (const z of [TZ0 + 0.05, TZ1 - 0.05]) k.cyl(0.03, 0.04, T - 0.06, [s * (TX - 0.06), (T - 0.06) / 2, z], p.metal, { seg: 8 }); }
    for (const z of [TZ0, TZ1]) k.box(TX * 2, 0.05, 0.03, [0, T + 0.01, z], p.gold, {});
    // ripples in the sand
    for (let i = 0; i < 9; i++) k.box(TX * 1.9, 0.004, 0.012, [0, T + 0.001, TZ1 + 0.15 + i * 0.2], p.stone ?? p.wood, { ground: false });
    deco(k, p, 0, 0.1, -2.55, 1.9, 1.3);
    this.buildYard();
    const [px, pz] = L.pad;
    k.cyl(0.1, 0.1, 0.012, [px, T + 0.006, pz], p.trim, { seg: 20, ground: false });
    k.torus(0.1, 0.006, [px, T + 0.013, pz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20 });
    // ramps (a wedge) and mesas (stepped deco blocks, numbers by height; the gold one gold)
    for (const r of L.ramps) {
      const a = Math.atan2(r.H, r.L), len = Math.hypot(r.H, r.L), f = fwdOf(r.yaw);
      k.box(r.W, 0.012, len, [r.x + f.x * r.L / 2, T + r.H / 2, r.z + f.z * r.L / 2], p.wood, { rot: [a, -r.yaw, 0], ground: false });
      k.box(r.W, r.H, 0.012, [r.x + f.x * r.L, T + r.H / 2, r.z + f.z * r.L], p.trim, { rot: [0, -r.yaw, 0], ground: false });
      for (const s of [-1, 1]) k.box(0.008, r.H * 0.6, r.L * 0.9, [r.x + f.x * r.L * 0.55 + Math.cos(r.yaw) * s * r.W / 2, T + r.H * 0.3, r.z + f.z * r.L * 0.55 + Math.sin(r.yaw) * s * r.W / 2], p.trim, { rot: [0, -r.yaw, 0], ground: false });
    }
    for (const m of L.mesas) {
      k.box(m.W, m.H, m.D, [m.x, T + m.H / 2, m.z], m.gold ? p.gold : p.stone ?? p.red, { rot: [0, -m.yaw, 0], ground: false });
      k.box(m.W + 0.02, 0.012, m.D + 0.02, [m.x, T + m.H - 0.006, m.z], m.gold ? p.gold : p.cream, { rot: [0, -m.yaw, 0], ground: false });
      m.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), new THREE.MeshBasicMaterial({ color: p.dark }));
      m.lamp.position.set(m.x, T + m.H + 0.02, m.z); this.root.add(m.lamp);
      if (!m.gold) for (let i = 0; i < Math.round(m.pts / 7.5); i++) k.sphere(0.008, [m.x - 0.04 + i * 0.027, T + m.H * 0.5, m.z + m.D / 2 + 0.006], p.white, { ground: false });
    }
    // the rover
    const mat = this.game.material(0, 'vertex');
    const rov = merged([
      { geom: new THREE.BoxGeometry(0.07, 0.03, 0.11), color: p.red, pos: [0, 0.03, 0] },
      { geom: new THREE.BoxGeometry(0.05, 0.022, 0.05), color: p.cream, pos: [0, 0.055, 0.01] },
      { geom: new THREE.BoxGeometry(0.075, 0.006, 0.02), color: p.gold, pos: [0, 0.047, -0.045] },
      { geom: new THREE.CylinderGeometry(0.002, 0.002, 0.08, 4), color: p.metal, pos: [0.025, 0.09, 0.04] },
      { geom: new THREE.SphereGeometry(0.006, 6, 4), color: p.accent, pos: [0.025, 0.13, 0.04] },
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => ({ geom: new THREE.CylinderGeometry(0.018, 0.018, 0.016, 12), color: p.dark, pos: [sx * 0.043, 0.018, sz * 0.035], rot: [0, 0, Math.PI / 2] })),
      // gold hubs, chrome fenders, a teal windscreen, twin headlamps, a little dish on the deck
      ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => ({ geom: new THREE.CylinderGeometry(0.007, 0.007, 0.018, 8), color: p.gold, pos: [sx * 0.044, 0.018, sz * 0.035], rot: [0, 0, Math.PI / 2] })),
      ...[-1, 1].map(sx => ({ geom: new THREE.BoxGeometry(0.02, 0.005, 0.11), color: p.white, pos: [sx * 0.043, 0.038, 0] })),
      { geom: new THREE.BoxGeometry(0.046, 0.016, 0.004), color: p.accent, pos: [0, 0.058, -0.016], rot: [-0.4, 0, 0], glow: true },
      ...[-1, 1].map(sx => ({ geom: new THREE.SphereGeometry(0.006, 6, 4), color: p.bulb, pos: [sx * 0.022, 0.032, -0.056], glow: true })),
      { geom: new THREE.LatheGeometry([[0.002, 0], [0.012, 0.004], [0.018, 0.01]].map(([r, y]) => new THREE.Vector2(r, y)), 10), color: p.white, pos: [-0.02, 0.068, 0.035], rot: [-0.5, 0, 0] },
      ...[-1, 1].map(sx => ({ geom: new THREE.BoxGeometry(0.004, 0.012, 0.03), color: p.gold, pos: [sx * 0.026, 0.055, 0.01] })),
    ]);
    this.rover = new THREE.Mesh(rov, mat); this.root.add(this.rover);
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.01), this.barMat); this.bar.position.set(0, T + 0.03, TZ0 + 0.02); this.root.add(this.bar);
    this.onStep(dt => this._sim(dt));
  }

  // ---- the yard round the sand table: the red canyon behind, the deco gate, a model canyon along the table's far edge,
  // chevrons on the table's apron, gold feet, and a spare rover in a little garage
  buildYard() {
    const k = this.kit, p = this.pal;
    canyon(k, p, { w: 2.4, z: -2.75, h: 2.0, seed: 6 });
    gate(k, p, { w: 2.4, z: -0.75, fan: 0.3 });
    k.box(TX * 2, 0.1, 0.02, [0, T - 0.1, TZ0 + 0.0], p.trim, {});
    chevrons(k, p, -TX + 0.1, TX - 0.1, T - 0.1, TZ0 + 0.012, 0.07);
    for (const s of [-1, 1]) for (const z of [TZ0 + 0.05, TZ1 - 0.05]) { k.cyl(0.05, 0.06, 0.04, [s * (TX - 0.06), 0.12, z], p.gold, { seg: 10 }); k.torus(0.034, 0.006, [s * (TX - 0.06), T * 0.55, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 12, tseg: 4 }); }
    // the model canyon: low strata on a shelf just past the far rim (off the table, so the rover never meets it)
    k.box(TX * 2 + 0.06, 0.04, 0.16, [0, T - 0.02, TZ1 - 0.1], p.trim, {});
    const bands = [p.stone ?? p.red, p.red, p.sand ?? p.floor, p.deck ?? p.wood];
    for (let i = 0; i < 12; i++) {
      const x = -TX + (i + 0.5) * (TX * 2 / 12), hh = 0.12 + 0.16 * rnd01(i, 6) + 0.1 * Math.abs(x) / TX;
      for (let j = 0; j < 3; j++) k.box(TX * 2 / 12 * 1.02, hh / 3, 0.12 - (j % 2) * 0.015, [x, T + hh / 3 * (j + 0.5), TZ1 - 0.1], tint(bands[(i + j) % 4], i * 3 + j, 6), { ground: false, shade: 0.05 });
    }
    // a spare rover up on blocks in a little stepped garage (right), a drum of fuel and a tyre (left)
    const gx = 1.0, gz = -1.5;
    k.box(0.3, 0.26, 0.3, [gx, 0.23, gz], p.wall, {});
    k.box(0.34, 0.04, 0.34, [gx, 0.38, gz], p.trim, {});
    k.box(0.22, 0.04, 0.22, [gx, 0.42, gz], p.gold, {});
    k.box(0.2, 0.16, 0.01, [gx - 0.151, 0.2, gz], p.dark, { rot: [0, Math.PI / 2, 0], ground: false });
    k.box(0.14, 0.05, 0.2, [gx - 0.02, 0.5, gz], p.red, {});
    k.box(0.1, 0.035, 0.1, [gx - 0.02, 0.54, gz], p.cream, {});
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.cyl(0.035, 0.035, 0.03, [gx - 0.02 + s * 0.085, 0.47, gz + t * 0.07], p.dark, { rot: [0, 0, Math.PI / 2], seg: 12 });
    k.cyl(0.09, 0.09, 0.26, [-1.0, 0.23, -1.55], p.red, { seg: 14 });
    for (const y of [0.15, 0.31]) k.torus(0.09, 0.008, [-1.0, y, -1.55], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 4 });
    k.torus(0.09, 0.035, [-1.0, 0.13, -1.2], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 18, tseg: 8 });
  }

  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.BoxGeometry(0.12, 0.03, 0.08), color: p.metal },
      { geom: new THREE.BoxGeometry(0.11, 0.008, 0.07), color: p.trim, pos: [0, 0.018, 0] },
      { geom: new THREE.CylinderGeometry(0.006, 0.006, 0.025, 6), color: p.dark, pos: [0.03, 0.03, 0] },
      { geom: new THREE.CylinderGeometry(0.0025, 0.0025, 0.14, 5), color: p.metal, pos: [0.05, 0.08, -0.03], rot: [-0.3, 0, 0] },
      { geom: new THREE.SphereGeometry(0.008, 6, 4), color: p.red, pos: [0.05, 0.15, -0.05] },
      // rounded chrome grips, a gold band with chevrons, a little teal screen, a gold sunburst badge
      ...[-1, 1].map(s => ({ geom: new THREE.CylinderGeometry(0.02, 0.02, 0.08, 12), color: p.white, pos: [s * 0.06, -0.002, 0], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.BoxGeometry(0.122, 0.006, 0.01), color: p.gold, pos: [0, 0.006, 0.037] },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.016, 0.003, 0.004), color: p.gold, pos: [s * 0.005, 0.0235, 0.03], rot: [0, s * 0.6, 0] })),
      { geom: new THREE.BoxGeometry(0.036, 0.003, 0.022), color: p.accent, pos: [0, 0.0235, -0.022], glow: true },
      { geom: new THREE.CylinderGeometry(0.01, 0.01, 0.003, 12), color: p.gold, pos: [0, 0.0235, 0.012] },
      ...[0, 1, 2, 3, 4].map(i => { const a = Math.PI * (0.1 + 0.2 * i); return { geom: new THREE.BoxGeometry(0.002, 0.003, 0.008), color: p.gold, pos: [Math.cos(a) * 0.014, 0.0235, 0.012 - Math.sin(a) * 0.014], rot: [0, a - Math.PI / 2, 0] }; }),
      { geom: new THREE.TorusGeometry(0.006, 0.0015, 4, 8), color: p.gold, pos: [0.05, 0.03, -0.012], rot: [-0.3, 0, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.3, 1.2, STAND - 0.1], [{ type: 'box', hx: 0.06, hy: 0.016, hz: 0.04 }], { mat: 'metal', mass: 0.25 });
    // the thumbstick on the remote leans the way your real stick does (on the left grip pad)
    this.knob = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.004, 0.004, 0.02, 6), color: p.dark, pos: [0, 0.01, 0] },
      { geom: new THREE.CylinderGeometry(0.011, 0.011, 0.007, 12), color: p.red, pos: [0, 0.021, 0] },
    ]), this.game.material(0, 'vertex'));
    this.knob.position.set(-0.03, 0.022, 0); t.mesh.add(this.knob);
    this.remote = this.item(t, { kind: 'remote', tool: true, holdOffset: new V3(0, 0, -0.02), radius: 0.08 });
    return this.remote;
  }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.02; return v; }
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.runs = 0; this.scored = new Set();
    for (const m of this.L.mesas) m.lamp.material.color.set(this.pal.dark);
    this._toPad(); this.bar.scale.x = 1; this.detail = '';
  }
  _toPad() {
    const [x, z, yaw] = this.L.pad;
    this.r = { x, z, yaw, v: 0, y: T, vy: 0, vh: 0, air: false, airT: 0, phase: 'drive', wait: 0, ramp: null, landed: null };
    this._show();
  }

  // ------------------------------------------------------------------ the table's shape
  ground(x, z) {
    let h = 0;
    for (const r of this.L.ramps) {
      const f = fwdOf(r.yaw), dx = x - r.x, dz = z - r.z, s = dx * f.x + dz * f.z, w = dx * Math.cos(r.yaw) + dz * Math.sin(r.yaw);
      if (s >= 0 && s <= r.L && Math.abs(w) <= r.W / 2) h = Math.max(h, r.H * s / r.L);
    }
    for (const m of this.L.mesas) if (this.onMesa(m, x, z)) h = Math.max(h, m.H);
    return T + h;
  }
  onMesa(m, x, z) {
    const f = fwdOf(m.yaw), dx = x - m.x, dz = z - m.z;
    return Math.abs(dx * f.x + dz * f.z) <= m.D / 2 && Math.abs(dx * Math.cos(m.yaw) + dz * Math.sin(m.yaw)) <= m.W / 2;
  }
  onRamp(x, z) { return this.L.ramps.find(r => { const f = fwdOf(r.yaw), dx = x - r.x, dz = z - r.z, s = dx * f.x + dz * f.z; return s >= 0 && s <= r.L && Math.abs(dx * Math.cos(r.yaw) + dz * Math.sin(r.yaw)) <= r.W / 2; }) || null; }

  // ------------------------------------------------------------------ the rover (120 Hz)
  stick() {
    const h = this.remote.hand;
    if (this.remote.state !== 'held' || !h) return { x: 0, y: 0 };
    return { x: clamp(h.stick.x, -1, 1), y: clamp(-h.stick.y, -1, 1) };   // stick forward reads negative on a Quest
  }
  _sim(dt) {
    const R = this.r;
    if (!R || this.state !== 'play' || this.ended) return;
    if (R.phase === 'wait') { R.wait -= dt; if (R.wait <= 0) this._nextRun(); return; }
    const s = this.stick();
    if (!R.air) {
      const want = s.y * VMAX, a = Math.abs(want) > Math.abs(R.v) && Math.sign(want || 1) === Math.sign(R.v || want || 1) ? ACC : BRAKE;
      R.v += clamp(want - R.v, -a * dt, a * dt);
      R.yaw += s.x * STEER * clamp(Math.abs(R.v) / 0.3, 0, 1) * Math.sign(R.v) * dt;
      const f = fwdOf(R.yaw), nx = R.x + f.x * R.v * dt, nz = R.z + f.z * R.v * dt;
      const g0 = this.ground(R.x, R.z), g1 = this.ground(nx, nz), ramp = this.onRamp(R.x, R.z);
      if (g1 > g0 + 0.02) { R.v = 0; R.stuck = (R.stuck || 0) + dt; if (R.stuck > 1.5) { this.game.fx?.say?.('Stuck!', this.kit.toWorld([R.x, T + 0.2, R.z])); this._endRun(false); return; } }   // ran into a mesa's side
      else if (ramp && g1 < g0 - 0.005 && Math.abs(R.v) > 0.25) {   // off the lip: fly
        const th = Math.atan2(ramp.H, ramp.L), dirS = Math.cos(R.yaw - ramp.yaw);
        R.air = true; R.airT = 0; R.vh = R.v * Math.cos(th); R.vy = R.v * Math.sin(th) * Math.max(0, dirS); R.x = nx; R.z = nz; R.y = g0;
        this.game.audio?.play('whoosh', { pos: this.kit.toWorld([R.x, R.y, R.z]), strength: 0.5 });
        this.remote.hand?.pulse(0.4, 30);
        this.log.push({ ev: 'jump', v: +R.v.toFixed(2), t: this.turnTime });
      } else { R.x = nx; R.z = nz; R.y = g1; if (Math.abs(R.v) > 0.05) R.stuck = 0; }
    } else {
      R.airT += dt;
      const f = fwdOf(R.yaw), nx = R.x + f.x * R.vh * dt, nz = R.z + f.z * R.vh * dt, ny = R.y + R.vy * dt;
      R.vy -= GR * dt;
      const g1 = this.ground(nx, nz);
      if (ny <= g1) {
        if (R.y >= g1 - 0.012) { R.x = nx; R.z = nz; R.y = g1; this._land(); }
        else { R.vh = 0; R.y = ny; }   // hit a mesa's side in the air: drop straight down beside it
      } else { R.x = nx; R.z = nz; R.y = ny; }
    }
    if (Math.abs(R.x) > TX || R.z > TZ0 || R.z < TZ1) { this.log.push({ ev: 'off', t: this.turnTime }); this.game.fx?.say?.('Off the table!', this.kit.toWorld([R.x, T + 0.2, R.z])); this._endRun(R.airT > 0.15); }
  }
  _land() {
    const R = this.r;
    R.air = false; R.v = R.vh * 0.6;
    const m = this.L.mesas.find(m => this.onMesa(m, R.x, R.z) && Math.abs(R.y - (T + m.H)) < 0.005);
    const at = this.kit.toWorld([R.x, R.y + 0.15, R.z]);
    this.game.audio?.play('thunk', { pos: at, strength: 0.4 });
    this.game.fx?.burst?.('dust', at, this.pal.sand ?? this.pal.cream, 0.3);
    this.remote.hand?.pulse(0.5, 40);
    this.log.push({ ev: 'land', mesa: m ? (m.gold ? 'gold' : m.pts) : null, t: this.turnTime });
    if (m && !this.scored.has(m)) {
      this.scored.add(m); m.lamp.material.color.set(m.gold ? this.pal.gold : this.pal.bulb);
      if (m.gold) { this.makeAce(at); this.detail = 'On the gold mesa!'; R.v = 0; this.ended = true; this.later(1.4, () => this.clear()); return; }
      this.award(m.pts, 'landed!', at);
      this.game.fx?.burst?.('sparkle', at, this.pal.bulb, 0.6);
    } else if (!m) this.game.fx?.say?.('Missed!', at);
    R.v = 0;
    this._endRun(true);
  }
  _endRun(jumped) {
    const R = this.r;
    if (jumped) this.runs++;
    R.phase = 'wait'; R.wait = 1.0; R.air = false; R.v = 0;
    this.detail = `${this.scored.size} mesa${this.scored.size === 1 ? '' : 's'}, jump ${Math.min(this.runs, RUNS)} of ${RUNS}`;
  }
  _nextRun() {
    if (this.runs >= RUNS) { this._end(); return; }
    this._toPad();
  }
  _end() { if (this.ended) return; this.ended = true; this.later(0.6, () => this.clear()); }

  tick() {
    if (this.state === 'play') {
      if (this.t0 < 0 && this.remote.state === 'held') { this.t0 = this.turnTime; this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, T + 0.2, -1]) }); }
      if (this.t0 >= 0 && !this.ended) { const rt = this.turnTime - this.t0; this.bar.scale.x = Math.max(0.001, 1 - rt / ROUND); if (rt >= ROUND) this._end(); }
    }
    this._show();
  }
  idleTick() { this._show(); }
  _show() {
    const R = this.r; if (!R) return;
    this.rover.position.set(R.x, R.phase === 'wait' ? R.y + 0.02 : R.y, R.z);
    const ramp = !R.air && this.onRamp(R.x, R.z), pitch = R.air ? Math.atan2(R.vy, Math.max(0.05, R.vh)) * 0.7 : ramp ? Math.atan2(ramp.H, ramp.L) * Math.cos(R.yaw - ramp.yaw) : 0;
    this.rover.quaternion.setFromEuler(new THREE.Euler(pitch, -R.yaw, 0, 'YXZ'));
    if (this.knob) { const st = this.stick(); this.knob.rotation.set(-st.y * 0.35, 0, -st.x * 0.35); }
  }
  busy() { return false; }
  // the middle of the band of ramp speeds whose arc comes down on mesa m (worked out by flying the rover's own arc)
  speedFor(m) {
    if (m._v) return m._v;
    const rp = rampFor(this.L, m), th = Math.atan2(rp.H, rp.L), f = fwdOf(rp.yaw), hit = [];
    for (let v = 0.3; v <= VMAX; v += 0.01) {
      let x = rp.x + f.x * (rp.L + 0.001), z = rp.z + f.z * (rp.L + 0.001), y = T + rp.H, vh = v * Math.cos(th), vy = v * Math.sin(th);
      for (let i = 0; i < 600; i++) {
        const dt = 1 / 120, nx = x + f.x * vh * dt, nz = z + f.z * vh * dt, ny = y + vy * dt; vy -= GR * dt;
        const g1 = this.ground(nx, nz);
        if (ny <= g1) { if (y >= g1 - 0.012) { if (this.onMesa(m, nx, nz) && Math.abs(g1 - T - m.H) < 0.005) hit.push(v); break; } vh = 0; y = ny; } else { x = nx; z = nz; y = ny; }
      }
    }
    return (m._v = hit.length ? (hit[0] + hit[hit.length - 1]) / 2 : VMAX * 0.9);
  }
  afterThrow(item) { if (item === this.remote) this.toTray(item); }
  aimTargets() { return []; }

  // ------------------------------------------------------------------ a scripted player
  // Holds the remote and drives with its stick: steers along the ramp's line (a pursuit point a little ahead), picks
  // the speed the arc needs for the mesa they want (with an error by skill) and holds it steady up the ramp.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    await d.grab(side, this.remote, this.kit.toWorld([0.12, 1.05, STAND - 0.25]));
    const order = () => {
      const left = this.L.mesas.filter(m => !this.scored.has(m)), byPts = left.filter(m => !m.gold).sort((a, b) => a.pts - b.pts), gold = left.find(m => m.gold);
      if (skill >= 0.8) return (this.runs === 0 || !byPts.length) && gold ? gold : byPts[byPts.length - 1] || gold;
      if (skill >= 0.45) return this.runs === RUNS - 1 && gold ? gold : byPts[0] || gold;
      return byPts[0] || gold;
    };
    while (alive() && this.runs < RUNS) {
      while (alive() && this.r.phase === 'wait') await d.wait(side, 0.05);
      if (!alive()) break;
      const runNo = this.runs, m = order(), rp = rampFor(this.L, m), th = Math.atan2(rp.H, rp.L), f = fwdOf(rp.yaw);
      // the speed whose arc comes down on the mesa's middle (from the lip)
      const vNeed = this.speedFor(m);   // a player who has watched a few jumps knows the speed for each mesa
      const vSet = clamp(vNeed + P.vErr * g(), 0.3, VMAX), off = P.line * g();
      const waves = { f: 0.5 + rnd() * 2, ph: rnd() * 6 };
      await d.wait(side, P.think * (0.7 + 0.6 * rnd()));
      await d.custom(side, (h, t) => {
        if (!alive() || this.runs !== runNo || this.r.phase === 'wait') { h.stick.x = 0; h.stick.y = 0; return true; }
        const R = this.r;
        // pursue a point on the ramp's centre line, a little ahead of the rover's projection on it
        const w = (R.x - rp.x) * Math.cos(rp.yaw) + (R.z - rp.z) * Math.sin(rp.yaw), s = (R.x - rp.x) * f.x + (R.z - rp.z) * f.z;
        // follow the ramp's centre line: head along it, turned in toward it by how far off to the side the rover is
        const want = rp.yaw - clamp(Math.atan(5 * (w - off)), -0.9, 0.9), err = wrapA(want - R.yaw);
        h.stick.x = R.air ? 0 : clamp(err * 3, -1, 1);
        const slow = s < -0.05 ? clamp(1.1 - Math.abs(wrapA(rp.yaw - R.yaw)) * 3 - Math.abs(w - off) * 6, 0.3, 1) : 1;   // line up slowly, then go
        h.stick.y = -clamp(vSet / VMAX * (s < -0.3 ? Math.min(slow, 0.55) : 1) + P.wobble * Math.sin(waves.f * 6.28 * t + waves.ph), 0, 1);
        return false;
      });
      h0(d.hand(side));
    }
    function h0(h) { h.stick.x = 0; h.stick.y = 0; }
  }
}

// ------------------------------------------------------------------ Rover Yard scenery (round six detail pass)
// Static, merged into the booth's one mesh, no colliders: nothing here touches play.
const fr = x => x - Math.floor(x);
const rnd01 = (i, s) => fr(Math.sin(i * 12.9898 + s * 78.233) * 43758.5453);
const tint = (c, i, s, a = 0.07) => new THREE.Color(c).multiplyScalar(1 - a + 2 * a * rnd01(i, s));

// An Art Deco workshop front: a stepped panel, chrome side pylons with teal glass, gold bands and a sunburst
function deco(k, p, x, y, z, w, h) {
  k.box(w, h, 0.06, [x, y + h / 2, z], p.trim, {});
  k.box(w - 0.1, h - 0.1, 0.02, [x, y + h / 2, z + 0.035], p.wall, { ground: false });
  k.box(w - 0.1, 0.02, 0.025, [x, y + h - 0.09, z + 0.045], p.gold, { ground: false });
  k.box(w * 0.72, 0.14, 0.06, [x, y + h + 0.07, z], p.trim, {});
  k.box(w * 0.46, 0.14, 0.06, [x, y + h + 0.21, z], p.trim, {});
  k.box(w * 0.72 + 0.02, 0.018, 0.07, [x, y + h + 0.14, z], p.gold, { ground: false });
  const cy = y + h + 0.28;
  for (let i = 0; i < 11; i++) { const a = Math.PI * (0.06 + 0.88 * i / 10); k.box(0.022, i % 2 ? 0.24 : 0.3, 0.015, [x + Math.cos(a) * (i % 2 ? 0.21 : 0.24), cy + Math.sin(a) * (i % 2 ? 0.21 : 0.24), z + 0.04], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
  k.cyl(0.1, 0.1, 0.03, [x, cy, z + 0.05], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false });
  k.cyl(0.06, 0.06, 0.035, [x, cy, z + 0.055], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false, glow: true });
  // side pylons: chrome shafts with stepped caps and a strip of teal glass
  for (const s of [-1, 1]) {
    const px = x + s * (w / 2 + 0.06);
    k.box(0.12, h + 0.25, 0.12, [px, y + (h + 0.25) / 2, z], p.white, { shade: 0.1 });
    for (let j = 0; j < 3; j++) k.box(0.15 - j * 0.04, 0.06, 0.15 - j * 0.04, [px, y + h + 0.28 + j * 0.06, z], j % 2 ? p.gold : p.trim, {});
    k.box(0.03, h * 0.6, 0.01, [px, y + h * 0.45, z + 0.062], p.accent, { glow: true, ground: false });
    for (let j = 0; j < 3; j++) k.box(0.13, 0.02, 0.13, [px, y + 0.25 + j * h * 0.35, z], p.gold, {});
  }
  // chevrons along the foot
  for (let i = 0; i < Math.floor(w / 0.24); i++) for (const s of [-1, 1]) k.box(0.1, 0.02, 0.01, [x - w / 2 + 0.12 + i * 0.24 + s * 0.035, y + 0.12, z + 0.05], p.gold, { rot: [0, 0, s * 0.6], ground: false });
}

// The red canyon that closes the view: layered strata stepped like a mesa (a taller, darker row behind), rock pillars at
// the sides, dunes and loose rocks on the floor. w: width, z: front face of the wall, h: height in the middle.
function canyon(k, p, { w, z, h = 2.2, seed = 1, pillars = true, floor = true }) {
  const sand = p.sand ?? p.floor, stone = p.stone ?? p.wood, bands = [stone, p.red, sand, p.deck ?? stone, stone];
  const n = Math.max(5, Math.round(w / 0.36)), cw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + cw * (i + 0.5), edge = Math.abs(x) / (w / 2), hh = h * (0.8 + 0.25 * edge + 0.14 * rnd01(i, seed));
    for (let j = 0; j < 5; j++) {
      const bh = hh / 5, dz = (j % 2) * 0.05 + rnd01(i * 7 + j, seed) * 0.04;
      k.box(cw * 1.02, bh * 1.01, 0.38 + dz, [x, bh * (j + 0.5), z - 0.19 + dz / 2], tint(bands[(i + j + seed) % 5], i * 5 + j, seed), { shade: 0.08 });
    }
    if (i % 2 === seed % 2) k.box(cw * 0.78, 0.07, 0.3, [x, hh + 0.035, z - 0.2], tint(sand, i, seed + 3), { shade: 0.05 });
  }
  const n2 = Math.ceil(n / 2), cw2 = w / n2;
  for (let i = 0; i < n2; i++) {
    const x = -w / 2 + cw2 * (i + 0.5), hh = h * (1.15 + 0.2 * rnd01(i + 40, seed));
    for (let j = 0; j < 4; j++) k.box(cw2 * 1.01, hh / 4 * 1.01, 0.34, [x, hh / 4 * (j + 0.5), z - 0.57], tint(bands[(i + j + 2) % 5], i * 3 + j + 90, seed).multiplyScalar(0.86), { shade: 0.06 });
  }
  if (pillars) for (const s of [-1, 1]) for (const [dz, ph, r] of [[0.32, 1.7, 0.15], [0.78, 1.35, 0.12]]) {
    const px = s * (w / 2 - 0.16), pz = z + dz, hgt = ph * (0.92 + 0.16 * rnd01(dz * 10 + s, seed));
    k.cyl(r * 0.78, r, hgt, [px, hgt / 2, pz], tint(stone, dz * 9 + s, seed), { seg: 6 });
    k.cyl(r * 0.84, r * 0.84, 0.1, [px, hgt * 0.55, pz], p.red, { seg: 6 });
    k.cyl(r * 0.84, r * 0.86, 0.06, [px, hgt * 0.3, pz], tint(p.deck ?? stone, dz + s, seed), { seg: 6 });
    k.cyl(r * 0.55, r * 0.78, 0.2, [px, hgt + 0.1, pz], sand, { seg: 6 });
  }
  if (floor) {
    for (const s of [-1, 1]) {
      k.sphere(0.5, [s * (w / 2 - 0.35), 0.08, z + 0.3], tint(sand, s + 5, seed), { scale: [1.5, 0.3, 0.9], seg: 14, shade: 0.1 });
      for (let i = 0; i < 4; i++) {
        const r = 0.035 + 0.04 * rnd01(i + s * 11, seed);
        k.add(new THREE.DodecahedronGeometry(r, 0), [s * (w / 2 - 0.12 - 0.25 * rnd01(i + 20 + s, seed)), 0.1 + r * 0.5, z + 0.5 + 0.5 * rnd01(i + 30 + s, seed)], tint(stone, i + s * 3, seed, 0.12), { rot: [i, i * 2.1, 0] });
      }
    }
  }
}

// A chrome Art Deco gate over the booth: stepped pylons with gold bands, teal glass and lamp globes, a lintel with
// chevrons and a gold sunburst fan. lintel: false leaves the sky open (only the pylons stand).
function gate(k, p, { w, z, h = 2.3, fan = 0.46, lintel = true }) {
  const x0 = w / 2 - 0.12;
  for (const s of [-1, 1]) {
    const x = s * x0;
    k.box(0.2, 0.14, 0.2, [x, 0.17, z], p.trim, {});
    k.box(0.13, h - 0.24, 0.13, [x, 0.24 + (h - 0.24) / 2, z], p.white, { shade: 0.12 });
    for (let j = 0; j < 4; j++) k.box(0.15, 0.024, 0.15, [x, 0.6 + j * (h - 0.8) / 3, z], p.gold, {});
    k.box(0.024, h * 0.5, 0.006, [x, h * 0.55, z + 0.068], p.accent, { glow: true, ground: false });
    for (let j = 0; j < 3; j++) k.box(0.2 - j * 0.05, 0.07, 0.2 - j * 0.05, [x, h + 0.035 + j * 0.07, z], j % 2 ? p.gold : p.trim, {});
    k.cyl(0.012, 0.012, 0.08, [x, h + 0.25, z], p.gold, { seg: 6 });
    k.sphere(0.045, [x, h + 0.32, z], p.bulb, { glow: true, seg: 10 });
  }
  if (!lintel) return;
  k.box(2 * x0, 0.08, 0.1, [0, h, z], p.trim, {});
  k.box(2 * x0, 0.022, 0.11, [0, h - 0.045, z], p.gold, { ground: false });
  for (let i = 0; i < Math.floor(2 * x0 / 0.22) - 2; i++) for (const s of [-1, 1]) k.box(0.07, 0.014, 0.008, [-x0 + 0.33 + i * 0.22 + s * 0.024, h, z + 0.054], p.gold, { rot: [0, 0, s * 0.6], ground: false });
  const cy = h + 0.05;
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * (i + 0.5) / 13, len = i % 2 ? fan * 0.72 : fan;
    k.box(0.03, len, 0.018, [Math.cos(a) * (0.14 + len / 2), cy + Math.sin(a) * (0.14 + len / 2), z], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.15, 0.15, 0.035, [0, cy, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
  k.cyl(0.095, 0.095, 0.045, [0, cy, z + 0.004], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false, glow: true });
}

// a row of gold chevrons along x (on the front face of a stand, desk or rim)
function chevrons(k, p, x0, x1, y, z, size = 0.1, col = p.gold) {
  const n = Math.max(1, Math.floor((x1 - x0) / (size * 2.4)));
  for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / n; for (const s of [-1, 1]) k.box(size, size * 0.2, 0.008, [x + s * size * 0.34, y, z], col, { rot: [0, 0, s * 0.6], ground: false }); }
}

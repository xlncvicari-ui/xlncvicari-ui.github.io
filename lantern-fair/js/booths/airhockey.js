// HOVER HOCKEY: an Art Deco air hockey table under the Crystal Dome, against a calm chrome robot at the far end.
// Take your striker by its knob (grip or trigger) and slide it about your half of the table: it stays flat on the air
// cushion and follows your hand left/right and toward/away. Knock the puck into the robot's goal; keep it out of yours.
// First to 5 goals, or 40 seconds (the clock starts when you take the striker).
// Real-life trick: don't chase the puck. Stay home in front of your goal, let it come to you, and hit it through its
// middle with a short firm push at an angle the robot has to move for; a bank off the side rail beats a robot that only
// tracks the puck. A puck that is merely touched dribbles back to the robot.
// Here: the puck and both strikers are a deterministic 2D simulation in the table's plane, run in 8 substeps of every
// 120 Hz physics step (rails, posts and bumpers are segments and circles, so nothing tunnels). Strikers are heavy:
// the puck bounces off them with their own speed added. The robot plays the same fixed policy every turn (no chance):
// it guards its goal line tracking the puck at a speed limit, and strikes when the puck sits slow in its half.
// Points: 13 a goal you score, plus up to 30 for defence at the end (30 at 0 against, none at 5 against).
// ACE: a 5-0 shutout.
// Layouts: Classic Rink (a plain rectangle), Bumper Rink (two chrome bumpers on the centre line to bank off),
// Deco Hexagon (the corners are cut at 45 degrees, so a rail shot comes back at a new angle; the robot is a touch quicker).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import * as D from './mars-deco.js';

const STAND = 0.4;
const TY = 0.86;                                   // table surface height
const HW = 0.3, ZN = 0.06, ZF = -1.04, ZC = (ZN + ZF) / 2;   // half width, your goal line, the robot's goal line, centre
const PR = 0.034, SR = 0.046;                      // puck and striker radius
const CARRY = 0.7, SUB = 8, E_WALL = 0.88, E_STRIKER = 0.7, AIR = 0.22, VMAX = 2.6;
const ROUND = 40, WIN = 5, GOAL_PTS = 13, DEF_PTS = 30;
const LAYOUTS = [
  { name: 'Classic Rink', goal: 0.13, robot: { speed: 0.76, strike: 0.82, guard: 0.105, follow: 0.65, delay: 0.18 } },
  { name: 'Bumper Rink', goal: 0.13, bumpers: [[-0.2, ZC - 0.14], [0.2, ZC - 0.14]], robot: { speed: 0.54, strike: 0.75, guard: 0.1, follow: 0.6, delay: 0.22 } },
  { name: 'Deco Hexagon', goal: 0.13, cut: 0.11, robot: { speed: 0.95, strike: 0.9, guard: 0.115, follow: 0.7, delay: 0.17 } },
];
// scripted players: reaction delay (s), hand speed (m/s), strike speed (m/s), aim error (m at the goal), guard depth
const BOT = { delay: [0.32, 0.15, 0.11], speed: [0.95, 1.6, 1.8], strike: [0.8, 1.15, 1.3], aim: [0.12, 0.048, 0.04], lapse: [0.25, 0.07, 0.04] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };

export default class HoverHockey extends Booth {
  static info = {
    id: 'airhockey', name: 'Hover Hockey', icon: 'puck',
    how: 'Take your striker and knock the puck into the robot\'s goal. First to 5!', ace: 'Win 5-0',
    tip: 'Stay in front of your goal and hit the puck through its middle.',
    items: 1, shell: false, wrap: 1.4, throwZ: -50,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.root.updateMatrixWorld(true);
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    // ---- the rink: rails as segments (x, z), inward normals; the goal gaps are left open in the end rails
    const c = L.cut || 0, g = L.goal;
    const ring = [[-HW, ZN - c], [-HW, ZF + c], [-HW + c, ZF], [HW - c, ZF], [HW, ZF + c], [HW, ZN - c], [HW - c, ZN], [-HW + c, ZN]];
    this.walls = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      if (Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6) continue;
      const end = Math.abs(a[1] - b[1]) < 1e-6 && (Math.abs(a[1] - ZN) < 1e-6 || Math.abs(a[1] - ZF) < 1e-6);
      if (end) {   // split round the goal mouth
        const s = Math.sign(b[0] - a[0]);
        this.walls.push([a[0], a[1], -s * g, b[1]], [s * g, a[1], b[0], b[1]]);
      } else this.walls.push([a[0], a[1], b[0], b[1]]);
    }
    for (const w of this.walls) { const dx = w[2] - w[0], dz = w[3] - w[1], l = Math.hypot(dx, dz); w.n = [-dz / l, dx / l]; const mx = (w[0] + w[2]) / 2, mz = (w[1] + w[3]) / 2; if (w.n[0] * (0 - mx) + w.n[1] * (ZC - mz) < 0) w.n = [-w.n[0], -w.n[1]]; }
    this.planes = [];   // the rink's outline for keeping strikers in (convex)
    for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 1e-6) continue; let n = [-dz / l, dx / l]; if (n[0] * (0 - a[0]) + n[1] * (ZC - a[1]) < 0) n = [-n[0], -n[1]]; this.planes.push({ a, n }); }
    this.bumpers = (L.bumpers || []).map(([x, z]) => ({ x, z, r: 0.04 }));

    // ---- the table: a Deco cabinet on stepped feet, chrome rails, a teal air deck with gold lines
    const W = 2 * HW, D = ZN - ZF;
    k.box(W + 0.16, TY - 0.12, D + 0.2, [0, (TY - 0.12) / 2, ZC], p.dark, { collide: true, mat: 'wood' });
    for (let i = 0; i < 5; i++) k.box(0.05, TY - 0.3, 0.012, [-0.24 + i * 0.12, (TY - 0.12) / 2, ZN + 0.106], i % 2 ? p.gold : p.teal, { ground: false });
    for (const sz of [-1, 1]) k.box(W + 0.3, 0.08, 0.12, [0, 0.04, ZC + sz * (D / 2 - 0.05)], p.metal, {});
    k.box(W + 0.12, 0.1, D + 0.16, [0, TY - 0.07, ZC], p.metal, { collide: true, mat: 'metal' });
    k.box(W, 0.02, D, [0, TY - 0.01, ZC], p.teal, { ground: false });
    k.box(W, 0.003, 0.012, [0, TY + 0.001, ZC], p.gold, { ground: false });
    k.torus(0.12, 0.004, [0, TY + 0.002, ZC], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 32 });
    for (const z of [ZN, ZF]) k.torus(g + 0.05, 0.004, [0, TY + 0.002, z], p.cream, { rot: [Math.PI / 2, 0, 0], arc: Math.PI, seg: 20, ...(z === ZN ? { rot: [-Math.PI / 2, 0, 0] } : {}) });
    for (const w of this.walls) {
      const len = Math.hypot(w[2] - w[0], w[3] - w[1]);
      k.box(len + 0.02, 0.035, 0.022, [(w[0] + w[2]) / 2 - w.n[0] * 0.011, TY + 0.0175, (w[1] + w[3]) / 2 - w.n[1] * 0.011], p.metal, { rot: [0, -Math.atan2(w[3] - w[1], w[2] - w[0]), 0], ground: false });
    }
    for (const B of this.bumpers) { k.cyl(B.r, B.r, 0.04, [B.x, TY + 0.02, B.z], p.metal, { seg: 18, ground: false }); k.torus(B.r, 0.006, [B.x, TY + 0.04, B.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false }); }
    // goal mouths: dark slots
    for (const z of [ZN, ZF]) k.box(2 * g, 0.04, 0.03, [0, TY - 0.005, z + (z === ZN ? 0.015 : -0.015)], p.dark, { ground: false });
    // ---- the robot: a chrome Deco figure behind the far end, a sunburst crest over its head
    const rz = ZF - 0.32;
    k.lathe([[0.2, 0], [0.18, 0.1], [0.12, 0.35], [0.16, 0.7], [0.2, 0.9], [0.14, 1.05], [0, 1.08]], [0, 0, rz], p.metal, { seg: 16, collide: true, mat: 'metal' });
    k.sphere(0.12, [0, 1.22, rz], p.metal, { seg: 16 });
    k.box(0.16, 0.03, 0.02, [0, 1.23, rz + 0.11], p.teal, { glow: true });
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.32; k.box(0.016, 0.16, 0.01, [Math.sin(a) * 0.2, 1.24 + Math.cos(a) * 0.2, rz - 0.04], i % 2 ? p.gold : p.cream, { rot: [0, 0, -a] }); }
    for (let i = 0; i < 4; i++) k.box(0.3 - i * 0.05, 0.02, 0.01, [0, 0.55 + i * 0.07, rz + 0.15 - i * 0.004], p.gold, {});
    // ---- the clock and the score lamps on a gold arch over the robot
    for (const s of [-1, 1]) k.cyl(0.02, 0.02, 1.7, [s * 0.5, 0.85, rz - 0.1], p.metal, { seg: 8 });
    k.torus(0.5, 0.02, [0, 1.7, rz - 0.1], p.gold, { arc: Math.PI, seg: 24 });
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.02, 0.02), this.barMat);
    this.bar.position.set(0, 1.62, rz - 0.09); this.root.add(this.bar);
    this.lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.028, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 10);
    for (let i = 0; i < 10; i++) { const side = i < 5 ? -1 : 1, j = i % 5; this.lamps.setMatrixAt(i, new THREE.Matrix4().makeTranslation(side * (0.14 + j * 0.075), 1.5, rz - 0.08)); }
    this.lamps.frustumCulled = false; this.root.add(this.lamps);
    this._decor(rz);

    // ---- moving parts (drawn by us): puck, two strikers, the robot's arm
    const mat = this.game.material(0, 'vertex');
    this.puckM = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(PR, PR, 0.012, 24), color: p.red },
      { geom: new THREE.TorusGeometry(PR * 0.6, 0.003, 4, 20), color: p.cream, pos: [0, 0.006, 0], rot: [Math.PI / 2, 0, 0] },
    ]), mat);
    const striker = (col, gl) => merged([
      { geom: new THREE.CylinderGeometry(SR, SR, 0.02, 24), color: col },
      { geom: new THREE.TorusGeometry(SR - 0.002, 0.004, 5, 24), color: p.white, pos: [0, 0.01, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(SR * 0.62, 0.003, 4, 20), color: gl, glow: true, pos: [0, 0.0105, 0], rot: [Math.PI / 2, 0, 0] },
      ...[0, 1, 2, 3, 4, 5].map(i => ({ geom: new THREE.BoxGeometry(0.004, 0.003, SR * 0.4), color: p.dark, pos: [Math.sin(i * Math.PI / 3) * SR * 0.8, 0.0105, Math.cos(i * Math.PI / 3) * SR * 0.8], rot: [0, i * Math.PI / 3, 0] })),
      { geom: new THREE.CylinderGeometry(0.018, 0.022, 0.05, 14), color: col, pos: [0, 0.035, 0] },
      ...[0.022, 0.04].map(y => ({ geom: new THREE.CylinderGeometry(0.0205, 0.0215, 0.005, 14), color: p.white, pos: [0, y, 0] })),
      { geom: new THREE.SphereGeometry(0.026, 14, 10), color: p.cream, pos: [0, 0.065, 0] },
      { geom: new THREE.CylinderGeometry(0.008, 0.008, 0.004, 10), color: gl, glow: true, pos: [0, 0.09, 0] },
    ]);
    this.youM = new THREE.Mesh(striker(p.gold, p.accent), mat);
    this.botM = new THREE.Mesh(striker(p.metal, p.red), mat);
    this.armM = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 1, 10).translate(0, 0.5, 0), this.game.material(p.metal, 'metal'));
    this.shoulder = new V3(0, 1.0, rz + 0.12);
    this.root.add(this.puckM, this.youM, this.botM, this.armM);
    this.grip = [null, null]; this.t0 = -1; this.ended = false; this.gf = 0; this.ga = 0; this.lastHit = 0;   // idle before the first turn
    this.onStep(dt => this._step(dt));
    this._reset();
  }

  // ---- round six: the Crystal Dome alcove round the table (all visual, no colliders): a Deco floor, chevrons and gold
  // and teal fluting on the cabinet, lit corner caps, a gate with a sunburst behind the robot, a chrome dome rib over it,
  // stepped towers with teal glass and the red canyon closing the view
  _decor(rz) {
    const k = this.kit, p = this.pal, W = 2 * HW, Dp = ZN - ZF;
    D.floorPlate(k, p, { w: 2.1, d: 3.0, z: -0.75 });
    D.chevrons(k, p, { w: W + 0.1, y: 0.74, z: ZN + 0.108, n: 4 });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) k.box(0.012, TY - 0.32, 0.05, [s * (HW + 0.081), (TY - 0.12) / 2, ZF + 0.12 + i * (Dp - 0.04) / 3], i % 2 ? p.gold : p.teal, { ground: false });
      for (const z of [ZN + 0.08, ZF - 0.08]) { k.box(0.06, 0.03, 0.06, [s * (HW + 0.06), TY - 0.005, z], p.gold, { ground: false }); k.sphere(0.012, [s * (HW + 0.06), TY + 0.025, z], p.bulb2, { glow: true, seg: 6 }); }
      k.box(0.08, 0.05, 0.08, [s * (W / 2 + 0.05), 0.105, ZN + 0.06], p.gold, {});
      D.sconce(k, p, [s * 1.05, 1.35, rz - 0.37]);
    }
    D.gate(k, p, { hx: 1.05, z: rz - 0.45, h: 2.25, r: 0.5 });
    k.torus(1.05, 0.016, [0, 1.4, rz - 0.52], p.metal, { arc: Math.PI, seg: 32, tseg: 4, ground: false });
    k.torus(0.98, 0.007, [0, 1.4, rz - 0.5], p.gold, { arc: Math.PI, seg: 32, tseg: 4, ground: false });
    for (const [x, z, h, sd] of [[-1.5, rz - 0.95, 1.9, 2], [1.5, rz - 1.05, 1.6, 3], [-0.75, rz - 1.25, 1.25, 4], [0.85, rz - 1.3, 1.4, 5]]) D.stepTower(k, p, [x, z], h, 0.34, sd);
    D.canyonWall(k, p, { x0: -1.8, x1: 1.8, z: rz - 1.5, h: 2.5, seed: 2 });
    D.dunes(k, p, [[-1.2, rz - 0.85, 0.45], [1.25, rz - 0.6, 0.4], [0.15, rz - 1.15, 0.5]]);
    for (let i = 0; i < 6; i++) k.box(0.05, 0.04, 0.02, [-0.15 + i * 0.06, 0.08, rz + 0.2], i % 2 ? p.teal : p.glass, { glow: i % 2 === 0, ground: false });
  }

  // the invisible handle: your striker's knob (taking it starts the turn)
  makeItem() {
    const t = this.kit.thing(new THREE.SphereGeometry(0.01, 4, 3), 0xffffff, [0, TY + 0.06, ZN - 0.12], { type: 'ball', r: 0.01 }, { mass: 0.05 });
    t.mesh.visible = false;
    return this.item(t, { kind: 'handle', tool: true, radius: 0.04 });
  }
  _buildTray() { return new THREE.Group(); }
  slotPos() { return this.kit.toWorld([this.you ? this.you.x : 0, TY + 0.065, this.you ? this.you.z : ZN - 0.12]); }

  _reset() {
    this.puck = { x: 0, z: ZC + 0.18, vx: 0, vz: 0 };
    this.you = { x: 0, z: ZN - 0.12, vx: 0, vz: 0 };
    this.robo = { x: 0, z: ZF + 0.1, vx: 0, vz: 0 };
    this.want = { fx: 0, fz: ZN - 0.12, tx: 0, tz: ZN - 0.12 }; this.f0 = 0; this.facc = 0; this.fdt = 1 / 72;
    this.pause = 0; this.stall = 0; this.rmode = 'guard'; this.rT = 0; this.rn = 0; this.rhist = [];
    this._draw();
  }
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.gf = 0; this.ga = 0; this.grip = [null, null]; this.lastHit = 0;
    this._reset();
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    this.detail = '';
  }
  get rt() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }
  get live() { return this.state === 'play' && this.t0 >= 0 && !this.ended; }

  // ------------------------------------------------------------------ hands: take the striker's knob
  _hands() {
    for (const h of this.game.input.hands) {
      const g = this.grip[h.index];
      if (g) { if (!h.connected || h.up(g) || this.state !== 'play') this.grip[h.index] = null; continue; }
      if (this.state !== 'play' || !h.connected) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || (btn === 'trigger' && this.game.ui?.wants?.(h))) continue;
      if (h.holdPoint().distanceTo(this.kit.toWorld([this.you.x, TY + 0.065, this.you.z])) > 0.13) continue;
      this.grip = [null, null]; this.grip[h.index] = btn;
      h.pulse(0.3, 25);
      this.game.audio?.play('pick', { pos: h.holdPoint() });
      if (this.t0 < 0) { this.t0 = this.turnTime; this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.2, ZC]) }); this.game.fx?.say?.('Go!', this.kit.toWorld([0, 1.25, ZC])); }
    }
  }
  holder() { return this.game.input.hands.find(h => this.grip[h.index]); }

  tick(dt) {
    // where your hand wants the striker this frame (the physics steps slide between last frame's and this one's)
    const h = this.holder();
    this.want.fx = this.want.tx; this.want.fz = this.want.tz;
    if (h) { const l = this.kit.toLocal(h.holdPoint()); const c = this._clampYou(l.x, l.z); this.want.tx = c[0]; this.want.tz = c[1]; }
    else { this.want.tx = this.you.x; this.want.tz = this.you.z; }
    this.f0 = this.game.phys.time; this.facc = this.game.phys.acc; this.fdt = Math.max(dt, 1e-3);
    if (!this.live) return;
    const rt = this.rt;
    this.bar.scale.x = Math.max(0.001, 1 - rt / ROUND);
    if (rt > ROUND - 5) this.barMat.color.set(Math.floor(rt * 2) % 2 ? this.pal.gold : this.pal.bulb);
    if (rt >= ROUND || this.gf >= WIN || this.ga >= WIN) this._end();
  }
  _end() {
    this.ended = true;
    this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.2, ZC]) });
    const at = this.kit.toWorld([0, 1.35, ZC]);
    if (this.gf >= WIN && this.ga === 0) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); }
    else { const d = Math.round(DEF_PTS * (1 - this.ga / WIN)); if (d > 0) this.award(d, 'defence', at); }
    this.detail = `${this.gf} - ${this.ga}` + (this.gf > this.ga ? ', you win!' : this.gf === this.ga ? ', a draw' : '');
    this.later(1.0, () => this.clear());
  }
  _clampYou(x, z) {
    x = clamp(x, -HW + SR, HW - SR); z = clamp(z, ZC + SR, ZN - SR);
    return this._inside(x, z);
  }
  _inside(x, z) {
    for (const P of this.planes) { const d = (x - P.a[0]) * P.n[0] + (z - P.a[1]) * P.n[1]; if (d < SR) { x += P.n[0] * (SR - d); z += P.n[1] * (SR - d); } }
    for (const B of this.bumpers) { const dx = x - B.x, dz = z - B.z, d = Math.hypot(dx, dz), m = B.r + SR; if (d < m && d > 1e-6) { x = B.x + dx / d * m; z = B.z + dz / d * m; } }
    return [x, z];
  }

  // ------------------------------------------------------------------ the robot's fixed policy (one physics step)
  _robot(dt) {
    const R = this.robo, RB = this.L.robot, home = ZF + 0.1;
    // the robot sees the puck a fixed moment late (the same every turn)
    const hist = this.rhist; hist.push({ ...this.puck }); if (hist.length > Math.round(RB.delay * 120)) hist.shift();
    const P = hist[0];
    let tx = 0, tz = home, sp = RB.speed;
    const inMine = P.z < ZC, slow = Math.hypot(P.vx, P.vz) < 0.5;
    if (this.rmode === 'strike') {
      this.rT += dt;
      tx = P.x + this.ux * 0.2; tz = P.z + this.uz * 0.2; sp = RB.strike;
      if (this.rT > 0.35 || !inMine) { this.rmode = 'guard'; }
    } else if (inMine && (slow || P.vz > 0.1)) {
      // line up behind the puck toward your goal, then strike
      const ax = [0.06, -0.06, 0.02][this.rn % 3], az = ZN, dx = ax - P.x, dz = az - P.z, l = Math.hypot(dx, dz) || 1;
      this.ux = dx / l; this.uz = dz / l;
      tx = P.x - this.ux * (PR + SR + 0.02); tz = P.z - this.uz * (PR + SR + 0.02);
      if (R.z > P.z - 0.01) tx = P.x + (R.x > P.x ? 1 : -1) * (PR + SR + 0.03);   // on the wrong side: go round it
      if (Math.hypot(R.x - tx, R.z - tz) < 0.025) { this.rmode = 'strike'; this.rT = 0; this.rn++; }
    } else {
      // guard: follow the puck's x (it doesn't predict where a shot will go: an angled shot or a bank beats it)
      tx = clamp(P.x * RB.follow, -RB.guard, RB.guard); tz = home;
    }
    tz = Math.min(tz, ZC - SR);
    const dx = tx - R.x, dz = tz - R.z, d = Math.hypot(dx, dz), m = Math.min(d, sp * dt);
    let nx = R.x + (d > 1e-6 ? dx / d * m : 0), nz = R.z + (d > 1e-6 ? dz / d * m : 0);
    nz = clamp(nz, ZF + SR, ZC - SR); [nx, nz] = this._inside(nx, nz);
    R.vx = (nx - R.x) / dt; R.vz = (nz - R.z) / dt; R.x = nx; R.z = nz;
  }

  // ------------------------------------------------------------------ physics (120 Hz, SUB substeps)
  _step(dt) {
    const Y = this.you, t = this.game.phys.time;
    if (this.holder()) {
      const a = clamp((t + dt - this.f0 - this.facc) / this.fdt, 0, 1);
      const wx = this.want.fx + (this.want.tx - this.want.fx) * a, wz = this.want.fz + (this.want.tz - this.want.fz) * a;
      const dx = wx - Y.x, dz = wz - Y.z, d = Math.hypot(dx, dz), m = Math.min(d, 4 * dt);
      let [nx, nz] = this._clampYou(Y.x + (d > 1e-6 ? dx / d * m : 0), Y.z + (d > 1e-6 ? dz / d * m : 0));
      Y.vx = (nx - Y.x) / dt; Y.vz = (nz - Y.z) / dt; Y.x = nx; Y.z = nz;
    } else { Y.vx = Y.vz = 0; }
    if (!this.live) { this._draw(); return; }
    this._robot(dt);
    if (this.pause > 0) { this.pause -= dt; this._draw(); return; }
    const P = this.puck, h = dt / SUB, damp = Math.exp(-AIR * h);
    for (let s = 0; s < SUB; s++) {
      P.x += P.vx * h; P.z += P.vz * h; P.vx *= damp; P.vz *= damp;
      for (const w of this.walls) this._seg(P, w);
      for (const B of this.bumpers) this._circle(P, B.x, B.z, B.r, 0, 0, E_WALL, 'bumper');
      this._circle(P, Y.x, Y.z, SR, Y.vx, Y.vz, E_STRIKER, 'you');
      this._circle(P, this.robo.x, this.robo.z, SR, this.robo.vx, this.robo.vz, E_STRIKER, 'robot');
      const v = Math.hypot(P.vx, P.vz); if (v > VMAX) { P.vx *= VMAX / v; P.vz *= VMAX / v; }
      if (P.z > ZN + PR * 0.5) { this._goal(false); break; }
      if (P.z < ZF - PR * 0.5) { this._goal(true); break; }
    }
    // a puck that sits still (out of everyone's reach) gets a puff of air back to the middle
    if (Math.hypot(P.vx, P.vz) < 0.04) { this.stall += dt; if (this.stall > 3) { this.stall = 0; P.vx = -P.x * 0.6; P.vz = (ZC - P.z) * 0.6; this.game.audio?.play('whoosh', { pos: this.kit.toWorld([P.x, TY, P.z]), strength: 0.3 }); } } else this.stall = 0;
    this._draw();
  }
  _seg(P, w) {
    const ax = w[0], az = w[1], bx = w[2] - ax, bz = w[3] - az, L2 = bx * bx + bz * bz;
    const u = clamp(((P.x - ax) * bx + (P.z - az) * bz) / L2, 0, 1), cx = ax + bx * u, cz = az + bz * u;
    let nx = P.x - cx, nz = P.z - cz, d = Math.hypot(nx, nz);
    if (d >= PR) return;
    if (d < 1e-6) { nx = w.n[0]; nz = w.n[1]; d = 0; } else { nx /= d; nz /= d; }
    if (nx * w.n[0] + nz * w.n[1] < 0 && u > 0 && u < 1) { nx = w.n[0]; nz = w.n[1]; d = -d; }   // came through: push back in
    P.x += nx * (PR - d); P.z += nz * (PR - d);
    const vn = P.vx * nx + P.vz * nz;
    if (vn < 0) { P.vx -= (1 + E_WALL) * vn * nx; P.vz -= (1 + E_WALL) * vn * nz; if (vn < -0.4) this.game.audio?.play('metal', { pos: this.kit.toWorld([P.x, TY, P.z]), strength: clamp(-vn / 3, 0.1, 0.6) }); }
  }
  _circle(P, x, z, r, vx, vz, e, who) {
    let nx = P.x - x, nz = P.z - z, d = Math.hypot(nx, nz), m = PR + r;
    if (d >= m) return;
    if (d < 1e-6) { nx = 0; nz = who === 'robot' ? 1 : -1; d = 0; } else { nx /= d; nz /= d; }
    P.x = x + nx * m; P.z = z + nz * m;
    const vn = (P.vx - vx) * nx + (P.vz - vz) * nz;
    if (vn >= 0) return;
    this.touch = who;
    P.vx -= (1 + e) * vn * nx; P.vz -= (1 + e) * vn * nz;
    // a mallet stays on the puck for a moment: a swinging striker carries it partly the way it swings
    const sv = Math.hypot(vx, vz);
    if (who !== 'bumper' && sv > 0.25) {
      const w = CARRY * clamp(sv / 1.2, 0, 1), sp = Math.hypot(P.vx, P.vz), ox = P.vx / sp, oz = P.vz / sp;
      let bx = ox * (1 - w) + vx / sv * w, bz = oz * (1 - w) + vz / sv * w; const bl = Math.hypot(bx, bz) || 1;
      P.vx = bx / bl * sp; P.vz = bz / bl * sp;
    }
    const now = this.game.phys.time;
    if (now - this.lastHit > 0.08) {
      this.lastHit = now;
      const at = this.kit.toWorld([P.x, TY + 0.01, P.z]), s = clamp(-vn / 2.5, 0.2, 1);
      this.game.audio?.play(who === 'bumper' ? 'boing' : 'plastic', { pos: at, strength: s });
      if (who === 'you') { const h = this.holder(); h?.pulse(0.3 + 0.5 * s, 30); }
    }
  }
  _goal(forYou) {
    const P = this.puck, at = this.kit.toWorld([0, TY + 0.25, forYou ? ZF : ZN]);
    if (forYou) { this.gf++; this.award(GOAL_PTS, `goal! ${this.gf}-${this.ga}`, at); this.game.fx?.burst?.('sparkle', at, this.pal.gold); }
    else { this.ga++; this.game.audio?.play('nope', { pos: at }); this.game.fx?.say?.(`Robot scores ${this.gf}-${this.ga}`, at); }
    for (const h of this.game.input.hands) if (this.grip[h.index]) h.pulse(forYou ? 0.8 : 0.4, forYou ? 120 : 60);
    this.log.push({ ev: 'goal', you: forYou, t: +this.rt.toFixed(2), by: this.touch });
    this.detail = `${this.gf} - ${this.ga}`;
    // the side that conceded gets the puck, resting in its half
    P.x = 0; P.z = forYou ? ZC - 0.2 : ZC + 0.18; P.vx = P.vz = 0;
    this.robo.x = 0; this.robo.z = ZF + 0.1; this.rmode = 'guard';
    this.pause = 0.8;
  }
  _draw() {
    const P = this.puck;
    this.puckM.position.set(P.x, TY + 0.006, P.z);
    this.youM.position.set(this.you.x, TY + 0.01, this.you.z);
    this.botM.position.set(this.robo.x, TY + 0.01, this.robo.z);
    const tip = new V3(this.robo.x, TY + 0.08, this.robo.z), dir = tip.clone().sub(this.shoulder), l = dir.length();
    this.armM.position.copy(this.shoulder); this.armM.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir.normalize()); this.armM.scale.set(1, l, 1);
    const on = new THREE.Color(this.pal.gold), off = new THREE.Color(this.pal.dark), rob = new THREE.Color(this.pal.teal);
    for (let i = 0; i < 10; i++) this.lamps.setColorAt(i, i < 5 ? (i < (this.ga || 0) ? rob : off) : ((i - 5) < (this.gf || 0) ? on : off));
    if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
  }
  idleTick() { this.tick?.(0.0139); }
  busy() { return false; }
  aimTargets() { return [this.kit.toWorld([0, TY, ZF])]; }
  finish() { this.grip = [null, null]; super.finish(); }

  // ------------------------------------------------------------------ a scripted player
  // Takes the striker and watches the puck (a moment late, by skill). When the puck comes, it reads where the puck will
  // be as it reaches a line in front of the goal, works out which way to meet it so it rebounds toward a goal corner
  // away from the robot, and swings the striker through that spot at the right moment (timing and aim error by skill).
  // A puck sitting slow in your half: get behind it and push it through toward the corner. Otherwise wait at home.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd);
    const S = {}; for (const k in BOT) S[k] = Math.max(0, bySkill(skill, BOT[k]));
    const h = d.hand(side), q = this.rootQ.clone();
    const handAt = (x, z) => this.kit.toWorld([x, TY + 0.065, z]).sub(h.holdOffset.clone().applyQuaternion(q));
    await d.move(side, handAt(this.you.x, this.you.z), 0.5, q);
    await d.set(side, 'grip', 1);
    const hist = [], W = HW - PR;
    const fold = x => { const w = 2 * W; x = ((x + W) % (2 * w) + 2 * w) % (2 * w); return x > w ? 2 * w - x - W : x - W; };
    const foldV = (x, vx) => { const w = 2 * W, k = Math.floor((x + W) / w); return (k % 2 ? -1 : 1) * vx; };
    // which way to swing (u) so a puck arriving with velocity v leaves toward direction dir
    const solveU = (vx, vz, dx, dz, vs) => {
      let a = Math.atan2(dx, dz);
      const want = a;
      for (let i = 0; i < 6; i++) {
        const ux = Math.sin(a), uz = Math.cos(a), vn = (vx - vs * ux) * ux + (vz - vs * uz) * uz;
        const ox = vx - (1 + E_STRIKER) * vn * ux, oz = vz - (1 + E_STRIKER) * vn * uz;
        let err = want - Math.atan2(ox, oz); err = Math.atan2(Math.sin(err), Math.cos(err));
        a += err * 0.8;
      }
      return [Math.sin(a), Math.cos(a)];
    };
    let mode = 'home', plan = null, errT = 0, strikeT = 0, lapse = 0, aimX = 0, cur = { x: this.you.x, z: this.you.z };
    const pickAim = () => clamp((this.robo.x > 0 ? -1 : 1) * this.L.goal * 0.55 + S.aim * g(), -0.2, 0.2);
    await d.custom(side, (hh, t, dt) => {
      if (!alive()) return true;
      const P = this.puck;
      hist.push({ t, x: P.x, z: P.z, vx: P.vx, vz: P.vz });
      while (hist.length > 2 && hist[1].t <= t - S.delay) hist.shift();
      const o = hist[0], age = t - o.t;
      const now = { x: fold(o.x + o.vx * age), z: o.z + o.vz * age, vx: foldV(o.x + o.vx * age, o.vx), vz: o.vz };
      const mine = now.z > ZC, slow = Math.hypot(o.vx, o.vz) < 0.45;
      let tx = clamp(now.x * 0.4, -0.1, 0.1), tz = ZN - 0.1, sp = S.speed;
      if (lapse > 0) { lapse -= dt; tx = cur.x; tz = cur.z; }
      else if (plan && !(plan.t > plan.swing + 0.04 && now.vz > 0.3)) {
        // the swing: along u through the meeting point
        plan.t -= dt; sp = plan.vs; tx = cur.x + plan.ux * 0.3; tz = cur.z + plan.uz * 0.3;
        if (plan.t < -0.2) { plan = null; if (rnd() < S.lapse) lapse = 0.3 + rnd() * 0.4; }
      } else if (now.z > cur.z - 0.02 && now.vz > -0.2 && now.z > ZC) {
        // the puck got past the striker: go round it (never push it from behind) and get back in front of the goal
        mode = 'home'; plan = null;
        if (Math.abs(cur.x - now.x) < PR + SR + 0.02) { tx = now.x + (cur.x >= now.x ? 1 : -1) * (PR + SR + 0.04); tz = cur.z; }
        else { tx = now.x * 0.7; tz = Math.min(ZN - SR, now.z + 0.12); }
      } else if (mode === 'strike') {
        strikeT += dt; sp = S.strike;
        const dx = aimX - now.x, dz = ZF - now.z, l = Math.hypot(dx, dz);
        tx = now.x + dx / l * 0.2; tz = now.z + dz / l * 0.2;
        if (strikeT > 0.3 || !mine) { mode = 'home'; if (rnd() < S.lapse) lapse = 0.3 + rnd() * 0.4; }
      } else if (now.vz > 0.3) {
        // it's coming: work out (again every moment, like a person watching it) where and which way to meet it
        const zc = ZN - 0.3, arg = 1 - AIR * (zc - now.z) / now.vz, tc = arg > 0.05 ? -Math.log(arg) / AIR : 9;
        if (tc > 0.1 && tc < 3) {
          const k = (1 - Math.exp(-AIR * tc)) / AIR, ek = Math.exp(-AIR * tc);   // the air cushion slows it a little
          const px = fold(now.x + now.vx * k), pvx = foldV(now.x + now.vx * k, now.vx) * ek;
          if (!plan) { aimX = pickAim(); errT = 0.06 * (1 - skill) * g(); }
          const dx = aimX - px, dz = ZF - zc, vs = S.strike * 0.8, dl = Math.hypot(dx, dz), ux = dx / dl, uz = dz / dl;
          const back = 0.08, cx = px - ux * (PR + SR), cz = zc - uz * (PR + SR);
          plan = { t: tc + errT - 0.012, swing: back / vs, vs, ux, uz, sx: cx - ux * back, sz: cz - uz * back };
          tx = plan.sx; tz = plan.sz;
        } else plan = null;
      } else if (mine && (slow || now.vz < -0.05)) {
        if (mode !== 'line') { aimX = pickAim(); mode = 'line'; }
        const dx = aimX - now.x, dz = ZF - now.z, l = Math.hypot(dx, dz);
        tx = now.x - dx / l * (PR + SR + 0.02); tz = now.z - dz / l * (PR + SR + 0.02);
        if (cur.z < now.z + 0.01) tx = now.x + (cur.x > now.x ? 1 : -1) * (PR + SR + 0.03);
        if (Math.hypot(cur.x - tx, cur.z - tz) < 0.03) { mode = 'strike'; strikeT = 0; }
      } else mode = 'home';
      const c = this._clampYou(tx, tz), dx = c[0] - cur.x, dz = c[1] - cur.z, dd = Math.hypot(dx, dz), m = Math.min(dd, sp * dt);
      if (dd > 1e-6) { cur.x += dx / dd * m; cur.z += dz / dd * m; }
      hh.pos.copy(handAt(cur.x, cur.z)); hh.quat.copy(q); hh.aimPos.copy(hh.pos); hh.aimQuat.copy(hh.quat);
      return false;
    });
    await d.set(side, 'grip', 0);
  }
}

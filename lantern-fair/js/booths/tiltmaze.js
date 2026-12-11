// TILT MAZE: a wooden labyrinth box on a gimbal stand in front of you, a steel marble waiting at START. Take a side
// handle (grip or trigger) and tilt the board with your hand to roll the marble along the painted path to the GOAL cup,
// past the holes. Lift or lower the handle to tip the board left and right, turn your wrist (knuckles up or down) to tip
// it toward you or away. One hand is enough; both hands is steadier. 45 seconds, starting when you take a handle.
// A marble that drops into a hole falls into the tray under the board and comes back to START (that costs time).
// Real-life trick (the old wooden labyrinth game): tilt as little as you can. Small, early tilts and a gentle tilt back
// to brake before every corner; a marble that is already rolling fast can't be stopped in time. Let it come to rest
// against a wall before a hard part, then ease it off.
// Here: the board follows your hand smoothly (clamped to 14 degrees). The maze is simulated in the board's own frame:
// its walls stay put and gravity tilts instead (Rapier left a marble stuck on a rotating kinematic floor, and a fixed
// wall can't be tunnelled through), so the steel marble (CCD on) rolls for real against thin wooden walls with their
// own colliders. A hole catches the marble once its centre is over the hole (corner holes on the Spiral only once it is
// pressed right into the corner).
// Points: every checkpoint (the glowing rings on the path) reached for the first time adds its share of 36; the GOAL
// adds 16, plus up to 47 for speed (all of it at the ACE time, none at the layout's par time).
// ACE: reach the goal without dropping into any hole, under the layout's ACE time (Garden Path 13.4 s, Spiral 17.5 s,
// Swinging Gate 14.6 s).
// Layouts: Garden Path (a four-lane switchback with holes to weave between), Spiral (a square spiral into the middle,
// holes in five corners that catch an overshoot), Swinging Gate (three lanes and a slalom between holes, with a
// gate across the middle lane and another across the far lane that swing open and shut on a steady beat, half a beat
// apart: arrive as one opens and roll straight through).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { groups, G } from '../core/phys.js';
import { Booth } from './base.js';

const STAND = 0.35;
const PY = 1.0, BZ = STAND - 0.62;                 // pivot (top of the board's floor), board centre z
const HS = 0.3, IN = 0.28;                         // board half size (outside of the rim), inside half size
const FT = 0.02, RIM_H = 0.036, WALL_T = 0.012, WALL_H = 0.026;
const HX = 0.36;                                   // where the handles are (x), the lever for left/right tilt
const R = 0.0135, MASS = 0.06;                     // the steel marble
const HOLE = 0.02, CATCH = 0.0165, GOAL_R = 0.024; // hole radius, how close its centre must come to drop in
const CP_R = 0.055;                                // a checkpoint counts when the marble passes this close
const MAXT = 14 * Math.PI / 180, FOLLOW = 12, MAXW = 1.4;   // tilt limit, how fast the board follows the hand (1/s, rad/s)
const ROUND = 45, CP_TOTAL = 36, GOAL_PTS = 16, TIME_PTS = 47;
const TRAY_Y = PY - 0.19;                          // top of the catch tray's floor
const BACK = 1.0;                                  // a dropped marble is back at START this long after it fell
const GATE = { cycle: 4.0, closed: 1.7, swing: 0.5, open: 1.3, len: 0.172 };
const LIFT_MAX = 0.1;                              // the board rises up to this much on its post for a tall player (m)

const P = (x, z, cp = false) => ({ x, z, cp });
// walls: [x0, z0, x1, z1] (board-local, x right, z toward you); holes: [x, z]; path: the painted line from START to
// GOAL (cp = a checkpoint ring there); the scripted players follow it too.
const LAYOUTS = [
  { name: 'Garden Path', ace: 13.4, par: 34,
    walls: [[-IN, 0.14, 0.15, 0.14], [-0.15, 0, IN, 0], [-IN, -0.14, 0.15, -0.14]],
    holes: [[-0.07, 0.25], [0.08, 0.175], [0.255, 0.255], [0.085, 0.118], [-0.07, 0.03], [-0.255, 0.115],
      [-0.06, -0.035], [0.08, -0.105], [0.255, -0.025], [0.06, -0.25], [-0.08, -0.175], [-0.15, -0.168]],
    path: [P(-0.22, 0.213), P(-0.07, 0.195), P(0.08, 0.226, true), P(0.2, 0.213), P(0.215, 0.07, true), P(0.07, 0.045), P(-0.07, 0.095, true),
      P(-0.2, 0.07), P(-0.215, -0.07, true), P(-0.06, -0.095), P(0.08, -0.045, true), P(0.2, -0.07), P(0.215, -0.213, true), P(0.06, -0.19),
      P(-0.08, -0.235, true), P(-0.215, -0.213)] },
  { name: 'Spiral', ace: 17.5, par: 40,
    walls: [[-IN, 0.187, 0.187, 0.187], [0.187, 0.187, 0.187, -0.187], [0.187, -0.187, -0.187, -0.187], [-0.187, -0.187, -0.187, 0.093],
      [-0.187, 0.093, 0.093, 0.093], [0.093, 0.093, 0.093, -0.093], [0.093, -0.093, -0.093, -0.093], [-0.093, -0.093, -0.093, 0]],
    catch: 0.01, holes: [[0.258, 0.258], [0.258, -0.258], [-0.258, -0.258], [0.165, 0.165], [0.165, -0.165]],
    path: [P(-0.235, 0.2335), P(0.2335, 0.2335, true), P(0.2335, -0.2335, true), P(-0.2335, -0.2335, true), P(-0.2335, 0.14, true),
      P(0.14, 0.14, true), P(0.14, -0.14, true), P(-0.14, -0.14, true), P(-0.14, 0.0465, true), P(0.0, 0.0465), P(0.025, -0.03)] },
  // gates: hinge (x, z), the shut bar points along +z (base 0) or -z (base PI), and swings open a quarter turn (sign);
  // phase: where in the beat it starts (s)
  { name: 'Swinging Gate', ace: 14.6, par: 30,
    gates: [{ x: 0.04, z: -0.087, base: 0, sign: -1, phase: 0 }, { x: -0.02, z: -0.099, base: Math.PI, sign: -1, phase: 2.0 }],
    walls: [[-IN, 0.093, 0.15, 0.093], [-0.15, -0.093, IN, -0.093]],
    holes: [[-0.1, 0.1865], [0.06, 0.1865], [0.14, 0], [-0.09, 0], [-0.12, -0.1865], [0.1, -0.1865]],
    path: [P(-0.215, 0.1865), P(-0.1, 0.232), P(0.06, 0.141, true), P(0.215, 0.1865), P(0.215, 0.0, true), P(0.14, -0.045), P(-0.09, 0.045, true),
      P(-0.215, 0), P(-0.215, -0.1865, true), P(-0.12, -0.232), P(0.1, -0.141, true), P(0.215, -0.1865)] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: reaction delay (s), top speed they aim for (m/s), speed into a corner (m/s), how hard they brake
// (m/s2), velocity gain (1/s), the most tilt they use (deg), wrist shake (deg), hand shake (m), path error (m)
const BOT = { delay: [0.3, 0.2, 0.1], vmax: [0.2, 0.22, 0.31], vturn: [0.07, 0.06, 0.07], brake: [0.9, 0.7, 0.6], gain: [2.2, 3.0, 4.0],
  tilt: [7, 7, 8], lat: [1.5, 2, 2.5], wrist: [1.6, 0.9, 0.6], shake: [0.004, 0.002, 0.0016], err: [0.018, 0.012, 0.004], antic: [-0.25, 0.0, 0.3], stop: [0.1, 0.085, 0.055] };

const posOf = b => { const t = b.translation(); return new V3(t.x, t.y, t.z); };
const ry = a => new Q().setFromAxisAngle(new V3(0, 1, 0), a);
const rx = a => new Q().setFromAxisAngle(new V3(1, 0, 0), a);
const rz = a => new Q().setFromAxisAngle(new V3(0, 0, 1), a);

export default class TiltMaze extends Booth {
  static info = {
    id: 'tiltmaze', name: 'Tilt Maze', icon: 'maze',
    how: 'Hold a handle and tilt the board: roll the marble to the GOAL, past the holes!', ace: 'Reach the goal with no drops, under the ACE time',
    tip: 'Take a handle. Lift or lower it to tip left and right; turn your wrist to tip it toward you or away.',
    items: 2, shell: { w: 2.4, d: 2.0, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    throwZ: -50,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();
    this.pivot = this.kit.toWorld([0, PY, BZ]);
    this.cps = L.path.filter(q => q.cp);
    this.start = L.path[0]; this.goal = L.path[L.path.length - 1];
    this.pitch = 0; this.roll = 0; this.tPitch = 0; this.tRoll = 0;
    this.bq = this.rootQ.clone(); this.grips = [null, null];
    this.gateA = 0; this.clock = 0;

    // ---- the stand: a round mat, a turned pedestal, the catch tray, the gimbal knuckle under the board
    k.cyl(0.62, 0.64, 0.02, [0, 0.07, BZ + 0.1], p.cloth2, { seg: 30, ground: false });
    k.cyl(0.52, 0.52, 0.022, [0, 0.071, BZ + 0.1], p.cloth1, { seg: 30, ground: false });
    k.lathe([[0.2, 0], [0.19, 0.04], [0.07, 0.07], [0.05, 0.2], [0.045, TRAY_Y - 0.25], [0.07, TRAY_Y - 0.08], [0.09, TRAY_Y - 0.02]], [0, 0.06, BZ], p.post, { seg: 18, collide: true, mat: 'wood' });
    const tw = 2 * (HS + 0.04), wh = 0.035, dk = new THREE.Color(p.wood).multiplyScalar(0.72);
    k.box(tw, 0.016, tw, [0, TRAY_Y - 0.008, BZ], dk, { collide: true, mat: 'felt' });
    k.box(tw - 0.03, 0.002, tw - 0.03, [0, TRAY_Y + 0.001, BZ], p.cloth1, { ground: false });
    for (const s of [-1, 1]) {
      k.box(tw, wh, 0.016, [0, TRAY_Y + wh / 2, BZ + s * (tw / 2 - 0.008)], p.wood, { collide: true, mat: 'wood' });
      k.box(0.016, wh, tw, [s * (tw / 2 - 0.008), TRAY_Y + wh / 2, BZ], p.wood, { collide: true, mat: 'wood' });
    }
    k.cyl(0.012, 0.016, PY - FT - TRAY_Y - 0.03, [0, (PY - FT + TRAY_Y) / 2 - 0.01, BZ], p.metal, { seg: 10 });
    k.sphere(0.028, [0, PY - FT - 0.026, BZ], p.metal, { seg: 12 });
    // the telescoping top of the post: shows when the board is raised for a tall player
    this.lift = 0;
    this.riser = new THREE.Group(); this.riser.position.set(0, PY - FT - 0.026, BZ); this.riser.visible = false; this.root.add(this.riser);
    this.riserRod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 1, 10).translate(0, 0.5, 0), this.game.material(p.metal, 'metal'));
    this.riserKnob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 8), this.game.material(p.metal, 'metal'));
    this.riser.add(this.riserRod, this.riserKnob);
    // a low rail of posts behind, a lantern arch over the stand (an open-air booth)
    for (let i = 0; i <= 8; i++) { const x = -1.1 + i * 0.275; k.box(0.035, 0.45, 0.035, [x, 0.225, STAND - 1.5], p.post, {}); }
    k.box(2.25, 0.04, 0.04, [0, 0.43, STAND - 1.5], p.trim, { collide: true, mat: 'wood' });
    for (const sx of [-1, 1]) k.cyl(0.03, 0.035, 2.05, [sx * 0.8, 1.025, BZ - 0.25], p.post, { seg: 8, collide: true, mat: 'wood' });
    k.torus(0.8, 0.025, [0, 2.05, BZ - 0.25], p.trim, { arc: Math.PI, seg: 22 });
    for (let i = 1; i < 9; i++) { const a = i / 9 * Math.PI; k.sphere(0.035, [Math.cos(a) * 0.8, 2.05 + Math.sin(a) * 0.8 - 0.07, BZ - 0.25], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 8 }); }
    // the clock: a candle bar along the front of the tray
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(tw - 0.08, 0.016, 0.012), this.barMat);
    this.bar.position.set(0, TRAY_Y + 0.018, BZ + tw / 2 + 0.008);
    this.root.add(this.bar);
    this.deco(tw);

    // ---- the board: one kinematic body (floor, rim, maze walls), drawn as one mesh
    const parts = [], shapes = [], wood = p.wood, wallC = p.trim, rimC = new THREE.Color(p.wood).multiplyScalar(0.8);
    const box = (w, h, d, x, y, z, color, col = true, rot = null) => {
      parts.push({ geom: new THREE.BoxGeometry(w, h, d), color, pos: [x, y, z], rot: rot || undefined });
      if (col) shapes.push({ type: 'box', hx: w / 2, hy: h / 2, hz: d / 2, pos: new V3(x, y, z) });
    };
    box(2 * HS, FT, 2 * HS, 0, -FT / 2, 0, wood);
    for (const s of [-1, 1]) {
      box(2 * HS, RIM_H, HS - IN, 0, RIM_H / 2, s * (HS + IN) / 2, rimC);
      box(HS - IN, RIM_H, 2 * IN, s * (HS + IN) / 2, RIM_H / 2, 0, rimC);
    }
    for (const [x0, z0, x1, z1] of L.walls) {
      const horiz = Math.abs(z1 - z0) < 1e-6, len = horiz ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (horiz) box(len + WALL_T, WALL_H, WALL_T, cx, WALL_H / 2, cz, wallC); else box(WALL_T, WALL_H, len + WALL_T, cx, WALL_H / 2, cz, wallC);
    }
    // the painted path (dashes), START (a green disc), the holes (dark, with a ring), the GOAL cup with a little flag
    const path = L.path;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.floor(len / 0.034));
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n;
        parts.push({ geom: new THREE.BoxGeometry(0.006, 0.0012, 0.016), color: p.cream, pos: [a.x + (b.x - a.x) * t, 0.0006, a.z + (b.z - a.z) * t], rot: [0, Math.atan2(b.x - a.x, b.z - a.z), 0] });
      }
    }
    parts.push({ geom: new THREE.CylinderGeometry(0.03, 0.03, 0.0014, 20), color: p.green, pos: [this.start.x, 0.0007, this.start.z] });
    for (const [x, z] of L.holes) {
      parts.push({ geom: new THREE.CylinderGeometry(HOLE, HOLE, 0.0016, 18), color: p.dark, pos: [x, 0.0008, z] });
      parts.push({ geom: new THREE.TorusGeometry(HOLE + 0.002, 0.0025, 4, 18), color: p.cloth1, pos: [x, 0.001, z], rot: [Math.PI / 2, 0, 0] });
      parts.push({ geom: new THREE.CylinderGeometry(HOLE, HOLE, 0.03, 12, 1, true), color: p.dark, pos: [x, -0.02, z] });
    }
    const gx = this.goal.x, gz = this.goal.z;
    parts.push({ geom: new THREE.CylinderGeometry(GOAL_R, GOAL_R, 0.0016, 20), color: p.dark, pos: [gx, 0.0008, gz] });
    parts.push({ geom: new THREE.TorusGeometry(GOAL_R + 0.003, 0.004, 5, 22), color: p.gold, pos: [gx, 0.0015, gz], rot: [Math.PI / 2, 0, 0] });
    parts.push({ geom: new THREE.CylinderGeometry(GOAL_R, GOAL_R * 0.7, 0.04, 14, 1, true), color: p.gold, pos: [gx, -0.03, gz] });
    const fx = gx, fz = gz;
    parts.push({ geom: new THREE.CylinderGeometry(0.0018, 0.0018, 0.07, 5), color: p.dark, pos: [fx + GOAL_R + 0.006, 0.035, fz] });
    parts.push({ geom: new THREE.ConeGeometry(0.012, 0.03, 3), color: p.red, pos: [fx + GOAL_R + 0.021, 0.06, fz], rot: [0, 0, -Math.PI / 2] });
    // the handles: a wrapped grip bar each side on two short arms
    for (const s of [-1, 1]) {
      parts.push({ geom: new THREE.CylinderGeometry(0.016, 0.016, 0.15, 12), color: p.cloth1, pos: [s * HX, 0.01, 0], rot: [Math.PI / 2, 0, 0] });
      for (const e of [-1, 1]) {
        parts.push({ geom: new THREE.SphereGeometry(0.02, 10, 8), color: p.trim, pos: [s * HX, 0.01, e * 0.078] });
        parts.push({ geom: new THREE.BoxGeometry(HX - HS + 0.01, 0.014, 0.018), color: p.post, pos: [s * (HS + HX) / 2, 0.01, e * 0.06] });
      }
    }
    // round six: gold corner caps on the rim and a gold chevron inlay on each side of it (drawn only: the colliders above)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ geom: new THREE.BoxGeometry(0.02, RIM_H + 0.008, 0.02), color: p.gold, pos: [sx * (HS - 0.01), (RIM_H + 0.008) / 2, sz * (HS - 0.01)] });
    for (const sz of [-1, 1]) for (let i = 0; i < 4; i++) for (const s of [-1, 1]) parts.push({ geom: new THREE.BoxGeometry(0.03, 0.003, 0.006), color: p.gold, pos: [-0.18 + i * 0.12 + s * 0.011, RIM_H + 0.0015, sz * (HS + IN) / 2], rot: [0, s * sz * 0.6, 0] });
    const board = merged(parts);
    this.board = k.thing(board, this.game.material(0, 'vertex'), [0, PY, BZ], shapes, { kind: 'fixed', mat: 'wood' });
    this.game.phys.unlink(this.board.body);
    // the checkpoint rings ride on the board (one instanced mesh, lit as you reach them)
    this.cpMesh = new THREE.InstancedMesh(new THREE.TorusGeometry(0.02, 0.0035, 5, 20).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }), this.cps.length);
    this.cpMesh.frustumCulled = false;
    this.cps.forEach((c, i) => this.cpMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(c.x, 0.002, c.z)));
    this.board.mesh.add(this.cpMesh);
    this.cpCols = { dim: new THREE.Color(p.cream).lerp(new THREE.Color(p.dark), 0.35), next: new THREE.Color(p.bulb), got: new THREE.Color(p.gold) };

    // ---- the gate (Swinging Gate): a bar on a hinge post, kinematic, swinging on a steady beat
    this.gates = (L.gates || []).map(G0 => {
      const gg = merged([
        { geom: new THREE.BoxGeometry(0.01, WALL_H + 0.004, GATE.len), color: p.accent, pos: [0, (WALL_H + 0.004) / 2, GATE.len / 2] },
        { geom: new THREE.BoxGeometry(0.0105, 0.005, GATE.len * 0.9), color: p.gold, pos: [0, WALL_H * 0.6, GATE.len / 2] },
        { geom: new THREE.CylinderGeometry(0.009, 0.009, WALL_H + 0.012, 10), color: p.dark, pos: [0, (WALL_H + 0.012) / 2, 0] },
      ]);
      const t = k.thing(gg, this.game.material(0, 'vertex'), [G0.x, PY, BZ + G0.z], [{ type: 'box', hx: 0.005, hy: WALL_H / 2 + 0.002, hz: GATE.len / 2, pos: new V3(0, WALL_H / 2, GATE.len / 2) }], { kind: 'kinematic', mat: 'wood' });
      this.game.phys.unlink(t.body);
      return { ...G0, t, a: G0.base };
    });

    // ---- the marble
    const mc = new THREE.Color(p.metal).lerp(new THREE.Color(0xffffff), 0.45).getHex();
    this.marble = k.thing(new THREE.SphereGeometry(R, 18, 12), mc, [this.start.x, PY + R, BZ + this.start.z], { type: 'ball', r: R }, { mat: 'metal', mass: MASS, ccd: true, linDamp: 0.1, angDamp: 0.4, look: 'metal' });
    this.game.phys.unlink(this.marble.body);
    this.mstate = 'board';   // board | drop | goal
    // the base resets targets each turn and sends them to anyone watching online: these three reset to this booth's own pose
    for (const t of [this.board, ...this.gates.map(g => g.t), this.marble]) { t.reset = () => this._place(); t.moving = () => false; this.targets.push(t); }

    this.onStep(dt => this._step(dt));
    this._place();
  }

  // ---- round six (Mars): a little canyon and a Deco tower behind the rail, the lantern arch dressed in chrome and gold
  // with a sunburst at its crown, gold bands on the pedestal, a chevron ring on the mat (none of it near the board)
  deco(tw) {
    const k = this.kit, p = this.pal, az = BZ - 0.25;
    decoCanyon(k, p, { x0: -1.7, x1: 1.7, z: STAND - 1.85, h: 2.5, seed: 23 + this.variant, towers: [[-1.0, 3.4], [1.15, 3.0]] });
    // the rail: gold caps on its posts and chevrons along its bar
    for (let i = 0; i <= 8; i++) { const x = -1.1 + i * 0.275; k.box(0.05, 0.03, 0.05, [x, 0.465, STAND - 1.5], i % 2 ? p.gold : p.trim, {}); }
    decoChevrons(k, p, -1.0, 1.0, 0.3, STAND - 1.48, 0.4);
    // the arch posts: a stepped plinth, gold bands and a teal lamp at the shoulder; a sunburst on the crown
    for (const sx of [-1, 1]) {
      const x = sx * 0.8;
      for (let j = 0; j < 3; j++) k.box(0.16 - j * 0.04, 0.06, 0.16 - j * 0.04, [x, 0.03 + j * 0.06, az], j % 2 ? p.gold : p.trim, {});
      for (let j = 0; j < 4; j++) k.cyl(0.042, 0.042, 0.02, [x, 0.55 + j * 0.42, az], j % 2 ? p.trim : p.gold, { seg: 10 });
      k.cyl(0.028, 0.028, 0.06, [x, 2.07, az], p.accent, { seg: 8, glow: true });
    }
    const cy = 2.05 + 0.8;
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (i + 0.5) / 11, l = (i % 2 ? 0.2 : 0.3) * decoJit(i, 0.06);
      k.box(0.022, l, 0.012, [Math.cos(a) * (0.08 + l / 2), cy + Math.sin(a) * (0.08 + l / 2), az], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
    }
    k.cyl(0.09, 0.09, 0.03, [0, cy, az + 0.005], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false });
    k.cyl(0.055, 0.055, 0.035, [0, cy, az + 0.01], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false, glow: true });
    // the pedestal: gold bands, a chrome collar under the tray
    for (const y of [0.13, 0.32, TRAY_Y - 0.2]) k.torus(0.058, 0.007, [0, 0.06 + y, BZ], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 4 });
    // the mat: a ring of gold chevrons pointing in at the stand
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, r = 0.57;
      for (const s of [-1, 1]) k.box(0.07, 0.003, 0.014, [Math.cos(a) * r + Math.cos(a + s * 1.2) * 0.022, 0.084, BZ + 0.1 + Math.sin(a) * r + Math.sin(a + s * 1.2) * 0.022], p.gold, { rot: [0, -(a + s * 0.6), 0], ground: false });
    }
  }

  // The two "items" are just the handles' grab points (invisible): they let you walk up and start a turn by taking a
  // handle, like picking up a ball. Nothing is ever thrown here.
  makeItem(i) {
    const t = this.kit.thing(new THREE.SphereGeometry(0.01, 4, 3), 0xffffff, [0, PY, BZ], { type: 'ball', r: 0.01 }, { mass: 0.05 });
    t.mesh.visible = false;
    return this.item(t, { kind: 'handle', tool: true, radius: 0.04 });
  }
  _buildTray() { return new THREE.Group(); }
  slotPos(i) { return this.kit.toWorld([i === 0 ? -HX : HX, PY + this.liftFor() + 0.01, BZ]); }
  // Fit to the player: a tall adult gets the board (and its handles) raised a little on its post. Never lowered: the
  // catch tray sits under it, and looking down onto the maze is what lets you read it.
  liftFor() { return clamp(this.fitY || 0, 0, LIFT_MAX); }

  // ------------------------------------------------------------------ board pose
  boardQuatLocal(pitch = this.pitch, roll = this.roll) { return rz(roll).multiply(rx(pitch)); }
  // The maze is simulated in the board's own frame: its colliders stay level and gravity tilts instead (a marble on a
  // rotating kinematic floor stuck in Rapier once it had come to rest, and this also can't tunnel through a moving wall).
  // What you see is that level frame turned by the board's tilt about the pivot.
  //   toBoard: a physics (level frame) point -> board coordinates. fromBoard: board coordinates -> where it is seen.
  toBoard(p, out = new V3()) { return out.copy(p).sub(this.pivot).applyQuaternion(this.invQ); }
  fromBoard(x, y, z, out = new V3()) { return out.set(x, y, z).applyQuaternion(this.bq).add(this.pivot); }
  physAt(x, y, z, out = new V3()) { return out.set(x, y, z).applyQuaternion(this.rootQ).add(this.pivot); }
  seen(p, out = new V3()) { return this.fromBoard(...this.toBoard(p).toArray(), out); }
  _setBoard(teleport = false) {
    this.bq.copy(this.rootQ).multiply(this.boardQuatLocal());
    this.tiltQ = this.bq.clone().multiply(this.invQ);          // level frame -> seen
    for (const g of this.gates) {
      const gp = this.physAt(g.x, 0, g.z), gq = this.rootQ.clone().multiply(ry(g.a)), b = g.t.body;
      if (teleport) { b.setTranslation(gp, true); b.setRotation(gq, true); }
      else { b.setNextKinematicTranslation(gp); b.setNextKinematicRotation(gq); }
    }
    this._poses();
  }
  // draw the board, gate and marble where they are seen
  _poses() {
    this.board.mesh.position.copy(this.pivot); this.board.mesh.quaternion.copy(this.bq);
    for (const g of this.gates) { g.t.mesh.position.copy(this.fromBoard(g.x, 0, g.z)); g.t.mesh.quaternion.copy(this.bq).multiply(ry(g.a)); }
    const b = this.marble.body, t = b.translation(), r = b.rotation(), mp = this.marble.mesh;
    mp.position.set(t.x, t.y, t.z); mp.quaternion.set(r.x, r.y, r.z, r.w);
    if (this.mstate !== 'fall') { this.seen(mp.position, mp.position); mp.quaternion.premultiply(this.tiltQ); }
  }
  afterPhysics() { super.afterPhysics(); this._poses(); }
  // level board, gate shut, the marble at START
  _place() {
    const lift = this.liftFor();
    if (Math.abs(lift - this.lift) > 0.002) {
      this.lift = lift;
      this.pivot = this.kit.toWorld([0, PY + lift, BZ]);
      this.board.body.setTranslation(this.pivot, true);
      this.riser.visible = lift > 0.005;
      this.riserRod.scale.y = Math.max(0.001, lift); this.riserKnob.position.y = lift;
    }
    this.pitch = this.roll = this.tPitch = this.tRoll = 0;
    for (const g of this.gates) g.a = g.base;
    this._setBoard(true);
    this._marbleToStart();
  }
  _marbleToStart() {
    const m = this.marble.body, p = this.physAt(this.start.x, R + 0.0005, this.start.z);
    if (m.bodyType() !== 0) m.setBodyType(0, true);
    m.setGravityScale(0, true);
    m.setTranslation(p, true); m.setLinvel({ x: 0, y: 0, z: 0 }, true); m.setAngvel({ x: 0, y: 0, z: 0 }, true);
    for (const c of m.userData.cols) c.setCollisionGroups(groups(G.PROP, G.STATIC | G.PROP | G.ITEM | G.TOOL));
    this.marble.mesh.visible = true;
    this.mstate = 'board';
    this._poses();
  }
  // how open a gate is on the beat at round time t: 0 shut across the lane, 1 open along the lane
  gateOpenAt(g, t) {
    if (t < 0) return 0;
    const c = (t + g.phase) % GATE.cycle, s = GATE.swing, ease = u => u * u * (3 - 2 * u);
    if (c < GATE.closed) return 0;
    if (c < GATE.closed + s) return ease((c - GATE.closed) / s);
    if (c < GATE.closed + s + GATE.open) return 1;
    return 1 - ease((c - GATE.closed - s - GATE.open) / s);
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.next = 0; this.falls = 0; this.got = 0; this.gotPts = 0;
    this.grips = [null, null]; this.base = null; this.lastBump = 0; this.rumble = 0;
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    this._place();
    this.detail = '';
    this._draw();
  }
  get rt() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }

  // ------------------------------------------------------------------ hands: take a handle, tilt
  _hands() {
    const hands = this.game.input.hands;
    for (const h of hands) {
      const g = this.grips[h.index];
      if (g) { if (!h.connected || h.up(g.btn) || this.state !== 'play') this._letGo(h); continue; }
      if (this.state !== 'play' || !h.connected || h.held) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || (btn === 'trigger' && this.game.ui?.wants?.(h))) continue;
      const hp = h.holdPoint();
      let best = 0, bd = 0.14;
      for (const s of [-1, 1]) { const d = hp.distanceTo(this.fromBoard(s * HX, 0.01, 0)); if (d < bd) { bd = d; best = s; } }
      if (!best) continue;
      this.grips[h.index] = { btn, side: best };
      this._rebase();
      h.pulse(0.3, 25);
      this.game.audio?.play('pick', { pos: hp });
      if (this.t0 < 0) {
        this.t0 = this.turnTime; this.clock = 0;
        this.game.audio?.play('whistle', { pos: this.pivot });
        this.game.fx?.say?.('Go!', this.fromBoard(0, 0.25, -0.1));
      }
    }
  }
  _letGo(h) { this.grips[h.index] = null; this._rebase(); }
  // whenever a hand takes or lets go, the tilt carries on from where it is (no jump)
  _rebase() {
    const hands = this.game.input.hands;
    this.base = { pitch: this.tPitch, roll: this.tRoll, hands: hands.map(h => this.grips[h.index] ? { y: h.pos.y, q: h.quat.clone() } : null) };
  }
  // what the hands ask for: left/right from the handle heights, toward/away from the wrists' turn about the board's x axis
  _wanted() {
    const hands = this.game.input.hands, B = this.base;
    const held = hands.filter(h => this.grips[h.index] && B?.hands[h.index]);
    if (!held.length) return null;
    let pitch = 0;
    for (const h of held) {
      const q0 = B.hands[h.index].q, dq = this.invQ.clone().multiply(h.quat).multiply(q0.clone().invert()).multiply(this.rootQ);
      if (dq.w < 0) { dq.x = -dq.x; dq.y = -dq.y; dq.z = -dq.z; dq.w = -dq.w; }
      pitch += 2 * Math.atan2(dq.x, dq.w);
    }
    pitch = B.pitch + pitch / held.length;
    let roll = B.roll;
    const dy = h => h.pos.y - B.hands[h.index].y;
    if (held.length === 2) {
      const r = held.find(h => this.grips[h.index].side > 0), l = held.find(h => this.grips[h.index].side < 0);
      roll += r && l ? Math.atan2(dy(r) - dy(l), 2 * HX) : Math.atan2(held.reduce((s, h) => s + this.grips[h.index].side * dy(h), 0), 2 * HX);
    } else roll += this.grips[held[0].index].side * Math.asin(clamp(dy(held[0]) / HX, -1, 1));
    return { pitch: clamp(pitch, -MAXT, MAXT), roll: clamp(roll, -MAXT, MAXT) };
  }

  // ------------------------------------------------------------------ physics rate: the board follows, the marble
  _step(dt) {
    const playing = this.state === 'play' && !this.ended;
    const w = playing ? this._wanted() : null;
    if (w) { this.tPitch = w.pitch; this.tRoll = w.roll; }
    else { const k = Math.exp(-dt * (playing ? 0.8 : 3)); this.tPitch *= k; this.tRoll *= k; }   // let go: it eases back level
    const f = 1 - Math.exp(-dt * FOLLOW), lim = MAXW * dt;
    this.pitch += clamp((this.tPitch - this.pitch) * f, -lim, lim);
    this.roll += clamp((this.tRoll - this.roll) * f, -lim, lim);
    if (this.rt >= 0 && playing) this.clock = this.rt;
    for (const g of this.gates) g.a = g.base + g.sign * Math.PI / 2 * this.gateOpenAt(g, this.state === 'play' && this.t0 >= 0 ? this.clock : -1);
    this._setBoard(false);

    const m = this.marble, b = m.body, bp = posOf(b);
    if (this.mstate === 'board' || this.mstate === 'sink') {
      // gravity as the tilted board feels it
      const g = new V3(0, -9.81, 0).applyQuaternion(this.boardQuatLocal().invert()).applyQuaternion(this.rootQ), v = b.linvel();
      if (this.mstate === 'board' && b.isSleeping() && Math.hypot(g.x, g.z) < 0.05) { /* resting level */ }
      else { b.wakeUp(); b.setLinvel({ x: v.x + g.x * dt, y: v.y + g.y * dt, z: v.z + g.z * dt }, true); }
    }
    if (this.mstate === 'board') {
      const lp = this.toBoard(bp);
      // over a hole: it drops through (the board lets it go) toward the hole's middle
      if (playing && this.t0 >= 0) {
        for (const [x, z] of this.L.holes) if (Math.hypot(lp.x - x, lp.z - z) < (this.L.catch || CATCH) && lp.y < R + 0.01) { this._drop(x, z); return; }
        if (Math.hypot(lp.x - this.goal.x, lp.z - this.goal.z) < GOAL_R - 0.006 && lp.y < R + 0.01) { this._goal(); return; }
        this._checkpoints(lp);
        this._feel(dt, lp);
      }
      if (Math.abs(lp.x) > HS + 0.03 || Math.abs(lp.z) > HS + 0.03 || lp.y < -0.04 || lp.y > 0.12) { this._drop(null, null); this._fallOut(); }   // jumped out
    } else if (this.mstate === 'sink' || this.mstate === 'goal') {
      // down the hole (or into the goal cup), in the board's frame: pulled to the middle of the hole as it sinks
      this.dropT += dt;
      const lp = this.toBoard(bp), v = b.linvel(), at = this.dropAt;
      const deep = this.mstate === 'goal' ? -0.02 : -0.06;
      const w = this.physAt(at.x, Math.max(deep, lp.y - 0.02), at.z);
      b.setLinvel({ x: (w.x - bp.x) * 16, y: this.mstate === 'goal' ? (w.y - bp.y) * 12 : Math.min(v.y, -0.3), z: (w.z - bp.z) * 16 }, true);
      if (this.mstate === 'sink' && lp.y < -0.04) this._fallOut();
    } else if (this.mstate === 'fall') {
      this.dropT += dt;
      if (this.dropT > BACK) {
        const at = this.fromBoard(this.start.x, 0.04, this.start.z);
        this._marbleToStart();
        if (this.state === 'play') { this.game.audio?.play('pop', { pos: at, strength: 0.4 }); this.game.fx?.burst?.('sparkle', at, this.pal.bulb, 0.5); }
      }
    }
  }
  // sounds and a buzz in the hands as the marble knocks the walls and rolls
  _feel(dt, lp) {
    const v = this.marble.body.linvel(), vel = new V3(v.x, v.y, v.z).applyQuaternion(this.tiltQ);
    const prev = this.prevV || vel.clone(), dv = vel.clone().sub(prev).length();
    this.prevV = vel;
    const t = this.game.phys.time;
    if (dv > 0.12 && t - this.lastBump > 0.06) {
      this.lastBump = t;
      const s = clamp(dv / 0.8, 0.15, 1);
      this.game.audio?.play('wood', { pos: this.marble.mesh.position, strength: s * 0.6 });
      for (const h of this.game.input.hands) if (this.grips[h.index]) h.pulse(0.15 + 0.4 * s, 20);
    }
    this.rumble += dt;
    if (this.rumble > 0.1) {
      this.rumble = 0;
      const sp = Math.hypot(vel.x, vel.z);
      if (sp > 0.04) for (const h of this.game.input.hands) if (this.grips[h.index]) h.pulse(Math.min(0.12, sp * 0.25), 12);
    }
  }
  _checkpoints(lp) {
    const c = this.cps[this.next];
    if (!c || Math.hypot(lp.x - c.x, lp.z - c.z) > CP_R) return;
    this.next++;
    if (this.next <= this.got) return;     // already counted before a drop
    this.got = this.next;
    const want = Math.round(CP_TOTAL * this.got / this.cps.length), add = want - this.gotPts;
    this.gotPts = want;
    const at = this.fromBoard(c.x, 0.08, c.z);
    this.award(add, '', at);
    this.game.audio?.play('ding', { pos: at, strength: 0.5 });
    this.game.fx?.burst?.('sparkle', at, this.pal.gold, 0.4);
    for (const h of this.game.input.hands) if (this.grips[h.index]) h.pulse(0.4, 40);
    this.log.push({ ev: 'checkpoint', n: this.got, t: +this.rt.toFixed(2) });
    this.detail = `${this.got} of ${this.cps.length} checkpoints`;
    this._draw();
  }
  _drop(x, z) {
    const m = this.marble, b = m.body;
    const lp = this.toBoard(posOf(b));
    this.mstate = 'sink'; this.dropT = 0; this.dropAt = x == null ? { x: lp.x, z: lp.z } : { x, z };
    for (const c of b.userData.cols) c.setCollisionGroups(groups(G.PROP, G.STATIC));   // the board lets it through
    if (this.state !== 'play') return;
    this.falls++; this.next = 0; this.prevV = null;
    const at = m.mesh.position.clone();
    this.game.audio?.play('drip', { pos: at, strength: 0.6 });
    this.later(0.25, () => this.game.audio?.play('thunk', { pos: this.kit.toWorld([0, TRAY_Y, BZ]), strength: 0.5 }));
    for (const h of this.game.input.hands) if (this.grips[h.index]) h.pulse(0.6, 90);
    this.log.push({ ev: 'fall', t: +this.rt.toFixed(2), at: x == null ? 'out' : x + ',' + z });
    if (this.falls === 1 || this.falls % 3 === 0) this.game.fx?.say?.(this.falls === 1 ? 'Oops! Back to START' : 'Gently does it!', this.fromBoard(0, 0.22, 0));
    this._draw();
  }
  // under the board: from here it falls for real (world gravity) into the tray
  _fallOut() {
    const b = this.marble.body, p = this.seen(posOf(b)), v = b.linvel(), vel = new V3(v.x, v.y, v.z).applyQuaternion(this.tiltQ);
    b.setTranslation(p, true); b.setLinvel(vel, true); b.setGravityScale(1, true);
    this.mstate = 'fall'; this.dropT = 0;
    this._poses();
  }
  _goal() {
    const m = this.marble, b = m.body;
    this.mstate = 'goal'; this.dropT = 0; this.dropAt = { x: this.goal.x, z: this.goal.z };
    for (const c of b.userData.cols) c.setCollisionGroups(groups(G.PROP, 0));
    this.ended = true;
    const t = this.rt, at = this.fromBoard(this.goal.x, 0.1, this.goal.z);
    this.game.audio?.play('bell', { pos: at });
    this.game.fx?.burst?.('confetti', at, this.pal.gold);
    for (const h of this.game.input.hands) h.pulse(0.8, 150);
    this.log.push({ ev: 'goal', t: +t.toFixed(2), falls: this.falls });
    if (this.got < this.cps.length) { this.got = this.cps.length; const add = CP_TOTAL - this.gotPts; this.gotPts = CP_TOTAL; if (add > 0) this.points += add; }
    this.next = this.cps.length;
    if (!this.falls && t <= this.L.ace) { this.makeAce(at); this.detail = `Goal in ${t.toFixed(1)} s, no drops!`; }
    else {
      const bonus = Math.round(TIME_PTS * clamp((this.L.par - t) / (this.L.par - this.L.ace), 0, 1));
      this.award(GOAL_PTS + bonus, `goal ${t.toFixed(1)} s`, at);
      this.detail = `Goal in ${t.toFixed(1)} s` + (this.falls ? `, ${this.falls} drop${this.falls > 1 ? 's' : ''}` : '');
    }
    this._draw();
    this.later(1.3, () => this.clear());
  }

  // ------------------------------------------------------------------ per frame: the clock, the rings
  tick() {
    if (this.state === 'play' && this.t0 >= 0 && !this.ended) {
      const rt = this.rt;
      this.bar.scale.x = Math.max(0.001, 1 - rt / ROUND);
      if (rt > ROUND - 5) { this.barMat.color.set(Math.floor(rt * 4) % 2 ? this.pal.red : this.pal.bulb); if (Math.floor(rt) !== this._lastTick) { this._lastTick = Math.floor(rt); this.game.audio?.play('tick', { pos: this.pivot }); } }
      if (rt >= ROUND) {
        this.ended = true;
        this.game.audio?.play('buzzer', { pos: this.pivot });
        this.detail = `${this.got} of ${this.cps.length} checkpoints` + (this.falls ? `, ${this.falls} drop${this.falls > 1 ? 's' : ''}` : '');
        this.later(1.0, () => this.clear());
      }
    }
    this._draw();
  }
  idleTick() { this._draw(); }
  _draw() {
    const t = this.game.phys.time;
    this.cps.forEach((c, i) => {
      const col = i < this.got ? this.cpCols.got : i === this.next && this.state === 'play' ? this.cpCols.dim.clone().lerp(this.cpCols.next, 0.5 + 0.5 * Math.sin(t * 6)) : this.cpCols.dim;
      this.cpMesh.setColorAt(i, col);
    });
    if (this.cpMesh.instanceColor) this.cpMesh.instanceColor.needsUpdate = true;
  }
  busy() { return false; }
  aimTargets() { return []; }
  finish() {
    for (const h of this.game.input.hands) this.grips[h.index] = null;
    super.finish();
  }

  // ------------------------------------------------------------------ a scripted player
  // Takes the handle(s), then every frame looks at the marble (a moment late, by skill), picks the next point on the
  // painted line, works out how fast it wants the marble to roll there (slower into corners), and tilts the board for
  // the push it needs: lifting/lowering the handle for left/right, turning the wrist for toward/away. Hands shake a
  // little. Practised players use both hands and wait for the gate.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd);
    const S = {}; for (const key in BOT) S[key] = Math.max(0, bySkill(skill, BOT[key]));
    const day = 0.75 + 0.6 * rnd(), focus = 0.55 + 0.9 * rnd();          // some turns they're bolder, some steadier, than others
    S.vmax *= day; S.wrist *= focus; S.shake *= focus; S.delay *= focus;
    const two = skill >= 0.5, main = this.side === -1 ? 'left' : 'right';
    const sides = two ? ['left', 'right'] : [main];
    const grip = s => this.fromBoard((s === 'left' ? -1 : 1) * HX, 0.01, 0);
    const handAt = (s, h) => grip(s).sub(h.holdOffset.clone().applyQuaternion(this.rootQ));
    await Promise.all(sides.map(s => d.move(s, handAt(s, d.hand(s)), 0.5, this.rootQ.clone())));
    for (const s of sides) await d.set(s, 'grip', 1);
    await d.wait(main, 0.1);
    const hands = sides.map(s => d.hand(s));
    const h0 = hands.map(h => ({ p: h.pos.clone(), q: h.quat.clone() }));
    const roll0 = this.tRoll, pitch0 = this.tPitch;
    let path;
    const newPath = () => { path = this.L.path.map(q => ({ x: q.x + g() * S.err * 0.5, z: q.z + g() * S.err * 0.5 })); path[0] = { x: this.start.x, z: this.start.z }; };
    newPath();
    const hist = [];
    let k = 0, falls = this.falls;
    const waves = [0, 1, 2, 3].map(() => ({ f: 0.6 + rnd() * 3.5, ph: rnd() * 6.3 }));
    const shake = (t, i) => Math.sin(waves[i].f * 6.283 * t + waves[i].ph) * 0.7 + Math.sin(waves[(i + 1) % 4].f * 9.1 * t + waves[i].ph * 2) * 0.3;
    const amax = 5 / 7 * 9.81 * Math.sin(S.tilt * Math.PI / 180);
    // which gate (if any) each stretch of the path runs through
    const gateOn = this.L.path.map((q, i) => i < this.L.path.length - 1 ? this.gates.find(g => (q.x - g.x) * (this.L.path[i + 1].x - g.x) < 0 && Math.abs(q.z - (g.z + Math.cos(g.base) * GATE.len / 2)) < 0.09) : null);
    await d.custom(main, (h, t, dt) => {
      if (!alive()) return true;
      // what they see (a moment ago): the marble on the board
      const lp = this.toBoard(posOf(this.marble.body)), v = this.marble.body.linvel();
      const lv = new V3(v.x, v.y, v.z).applyQuaternion(this.invQ);
      hist.push({ t, x: lp.x, z: lp.z, vx: lv.x, vz: lv.z, on: this.mstate === 'board' });
      while (hist.length > 2 && hist[1].t <= t - S.delay) hist.shift();
      const o = hist[0];
      // after a drop: start again, a little more carefully
      if (this.falls !== falls) { falls = this.falls; k = 0; S.vmax = Math.max(0.08, S.vmax * 0.85); S.vturn *= 0.9; newPath(); }
      let ax = 0, az = 0;
      if (o.on && this.mstate === 'board') {
        // the segment they're on: move on once the marble is close to its end
        while (k < path.length - 2) {
          const B = path[k + 1], A = path[k], ux = B.x - A.x, uz = B.z - A.z, L2 = ux * ux + uz * uz;
          const s = ((o.x - A.x) * ux + (o.z - A.z) * uz) / L2;
          if (Math.hypot(o.x - B.x, o.z - B.z) < 0.03 || s > 1.02) k++; else break;
        }
        const A = path[k], B = path[k + 1], len = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / len, uz = (B.z - A.z) / len;
        const s = (o.x - A.x) * ux + (o.z - A.z) * uz, ex = o.x - (A.x + ux * s), ez = o.z - (A.z + uz * s);
        const last = k === path.length - 2, dEnd = Math.max(0, len - s);
        let sp = Math.min(S.vmax, Math.sqrt(2 * S.brake * dEnd) + (last ? 0.03 : S.vturn));
        // the gate: wait short of it unless it will stay open long enough to roll through
        const gt = gateOn[k];
        if (gt) {
          // everyone waits short of a shut gate; a practised player waits closer and sets off just before it opens
          const now = this.clock, open = a => this.gateOpenAt(gt, a) > 0.85, dirx = Math.sign(B.x - A.x), dd = (gt.x - o.x) * dirx;
          const look = S.antic, stop = S.stop;
          const goNow = open(now + look) && open(now + look + 0.12 / Math.max(0.08, S.vmax));
          if (!goNow && dd > 0.02) sp = Math.min(sp, Math.sqrt(2 * S.brake * Math.max(0, dd - stop)));
        }
        const lat = Math.min(0.06, Math.hypot(ex, ez) * S.lat);
        const el = Math.hypot(ex, ez) || 1;
        let vdx = ux * sp - ex / el * lat, vdz = uz * sp - ez / el * lat;
        if (s > len) {     // rolled past the point (into the goal's corner): come back to it
          const bx = B.x - o.x, bz = B.z - o.z, bl = Math.hypot(bx, bz) || 1, v0 = Math.min(S.vturn, bl * 2);
          vdx = bx / bl * v0; vdz = bz / bl * v0;
        }
        ax = S.gain * (vdx - o.vx); az = S.gain * (vdz - o.vz);
        const a = Math.hypot(ax, az); if (a > amax) { ax *= amax / a; az *= amax / a; }
      }
      // the tilt that gives that push (a = 5/7 g sin), then the hands for that tilt
      const roll = Math.asin(clamp(-ax * 7 / (5 * 9.81), -0.99, 0.99)), pitch = Math.asin(clamp(az * 7 / (5 * 9.81 * Math.cos(roll)), -0.99, 0.99));
      const dRoll = roll - roll0, dPitch = pitch - pitch0 + shake(t, 0) * S.wrist * Math.PI / 180;
      hands.forEach((hh, i) => {
        const side = sides[i] === 'left' ? -1 : 1;
        const dy = two ? side * HX * Math.tan(dRoll) : side * HX * Math.sin(dRoll);
        hh.pos.copy(h0[i].p).add(new V3(shake(t, 1 + i) * S.shake, dy + shake(t, 2 + i) * S.shake, 0));
        hh.quat.copy(this.rootQ).multiply(rx(dPitch)).multiply(this.invQ).multiply(h0[i].q);
        hh.aimPos.copy(hh.pos); hh.aimQuat.copy(hh.quat);
      });
      return false;
    });
    for (const s of sides) await d.set(s, 'grip', 0);
  }
}

// ---------------------------------------------------------------- Mars Art Deco dressing (round six)
// Static parts only, through the kit (merged into the booth's one mesh), and never a collider: nothing here can touch a
// ball, a bolt or a hand. Repeated pieces get a small tint and size wobble so nothing looks stamped.
const decoJit = (i, a = 0.08) => 1 - a / 2 + a * (((Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1 + 1) % 1);
const decoTint = (c, i, a = 0.08) => new THREE.Color(c).multiplyScalar(decoJit(i, a));
// a chrome pylon: a plinth, a fluted shaft with gold bands, a stepped cap and a teal glass lamp on a gold finial
function decoPylon(k, p, x, z, h, w = 0.14) {
  k.box(w + 0.08, 0.14, w + 0.08, [x, 0.07, z], p.trim, {});
  k.box(w + 0.04, 0.05, w + 0.04, [x, 0.165, z], p.gold, {});
  k.box(w, h - 0.19, w, [x, 0.19 + (h - 0.19) / 2, z], p.white, { shade: 0.1 });
  for (const s of [-1, 1]) k.box(0.012, h - 0.5, 0.008, [x + s * w * 0.22, 0.2 + (h - 0.3) / 2, z + w / 2 + 0.002], p.teal, {});
  for (let j = 0; j < 3; j++) k.box(w + 0.014, 0.024, w + 0.014, [x, 0.55 + j * (h - 0.75) / 2.4, z], p.gold, {});
  for (let j = 0; j < 3; j++) k.box(w + 0.07 - j * 0.045, 0.07, w + 0.07 - j * 0.045, [x, h + 0.035 + j * 0.07, z], j % 2 ? p.gold : p.trim, {});
  k.cyl(0.01, 0.018, 0.14, [x, h + 0.28, z], p.gold, { seg: 6 });
  k.cyl(0.032, 0.026, 0.07, [x, h + 0.38, z], p.accent, { seg: 8, glow: true });
  k.cone(0.03, 0.05, [x, h + 0.44, z], p.gold, { seg: 8 });
}
// the gate over a booth: two pylons, a lintel with chevrons, a gold sunburst fan with a teal glass eye
function decoGate(k, p, { w, z, h = 2.3, rays = 15, lintel = true, fan = 0.62 }) {
  for (const s of [-1, 1]) decoPylon(k, p, s * w / 2, z, h);
  if (!lintel) return;
  k.box(w, 0.08, 0.1, [0, h + 0.1, z], p.trim, {});
  k.box(w, 0.025, 0.11, [0, h + 0.05, z], p.gold, {});
  const n = Math.max(3, Math.floor(w / 0.32));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) if (Math.abs(-w / 2 + (i + 0.5) * w / n) > 0.3) k.box(0.09, 0.016, 0.01, [-w / 2 + (i + 0.5) * w / n + s * 0.03, h + 0.1, z + 0.056], p.gold, { rot: [0, 0, s * 0.6], ground: false });
  const cy = h + 0.15;
  for (let i = 0; i < rays; i++) {
    const a = Math.PI * (i + 0.5) / rays, len = (i % 2 ? 0.76 : 1) * fan * decoJit(i, 0.06);
    k.box(0.034, len, 0.02, [Math.cos(a) * (0.16 + len / 2), cy + Math.sin(a) * (0.16 + len / 2), z], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.17, 0.17, 0.04, [0, cy, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
  k.cyl(0.11, 0.11, 0.05, [0, cy, z + 0.005], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false, glow: true });
  k.torus(0.135, 0.008, [0, cy, z + 0.03], p.white, { seg: 24, tseg: 4, ground: false });
}
// the canyon behind a booth (from x0 to x1, its face at z, going back): stepped strata mesas in two rows with tinted
// bands, hoodoo pillars at the ends, dunes at the foot, and optional Deco towers with teal glass (towers: [[x, h], ...])
function decoCanyon(k, p, { x0, x1, z, h = 2.8, seed = 1, towers = [], dunes = true }) {
  const sand = p.sand ?? p.floor, stone = p.stone ?? p.wood, strata = [stone, p.red, sand, p.deck ?? stone, stone];
  const n = Math.max(3, Math.round((x1 - x0) / 0.42)), cw = (x1 - x0) / n;
  for (let row = 0; row < 2; row++) for (let i = 0; i < n + row; i++) {
    const x = x0 + cw * (i + 0.5 - row * 0.5), hh = (h + row * 0.75) * (0.86 + 0.14 * Math.sin(i * 1.7 + seed * 2.3 + row)) + ((i + seed) % 3) * 0.12;
    const d = 0.4 + (i % 2) * 0.08, zz = z - d / 2 - row * 0.62 - (i % 2) * 0.05;
    for (let j = 0; j < 5; j++) {
      const bh = hh / 5 * (j === 4 ? 0.8 : 1), y = j * hh / 5 + bh / 2, inset = j * 0.012 + (j === 4 ? 0.04 : 0);
      k.box(cw * 1.04 - inset, bh, d - inset, [x, y, zz], decoTint(strata[(i + j + seed + row) % 5], i * 7 + j + row * 31).multiplyScalar(row ? 0.88 : 1), { shade: 0.06 });
    }
  }
  for (const [x, s] of [[x0 - 0.12, -1], [x1 + 0.12, 1]]) for (const [dz, hh, r] of [[0.1, h * 0.95, 0.2], [-0.5, h * 1.12, 0.25]]) {
    k.cyl(r * 0.78, r, hh, [x + s * 0.05, hh / 2, z + dz], stone, { seg: 6 });
    k.cyl(r * 0.84, r * 0.84, 0.12, [x + s * 0.05, hh * 0.56, z + dz], p.red, { seg: 6 });
    k.cyl(r * 0.6, r * 0.8, 0.22, [x + s * 0.05, hh + 0.11, z + dz], sand, { seg: 6 });
  }
  if (dunes) for (let i = 0; i < 4; i++) {
    const x = x0 + (x1 - x0) * (i + 0.5) / 4 + Math.sin(i * 2.1 + seed) * 0.2, r = 0.35 + 0.12 * ((i + seed) % 3);
    k.sphere(r, [x, 0.02, z + 0.22], decoTint(sand, i + seed * 5, 0.1), { scale: [1.6, 0.3, 0.7], seg: 12, shade: 0.1 });
  }
  for (const [tx, th] of towers) decoTower(k, p, tx, z - 0.75, th);
}
// a stepped Art Deco tower: three setbacks in cream and white with gold bands, glowing teal window strips and a spire
function decoTower(k, p, x, z, h) {
  const tiers = [[0.62, h * 0.5], [0.46, h * 0.3], [0.3, h * 0.2]];
  let y = 0;
  tiers.forEach(([w, th], i) => {
    k.box(w, th, w * 0.8, [x, y + th / 2, z], i % 2 ? p.white : p.cream, { shade: 0.12 });
    k.box(w + 0.03, 0.04, w * 0.8 + 0.03, [x, y + th, z], p.gold, {});
    for (let j = -1; j <= 1; j++) k.box(0.035, th * 0.66, 0.01, [x + j * w * 0.26, y + th * 0.5, z + w * 0.4 + 0.004], p.accent, { glow: i === 0 || j === 0, ground: false });
    y += th;
  });
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (i + 0.5) / 7, len = i % 2 ? 0.14 : 0.2;
    k.box(0.02, len, 0.012, [x + Math.cos(a) * (0.06 + len / 2), y - 0.2 + Math.sin(a) * (0.06 + len / 2), z + 0.13], p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.006, 0.03, 0.5, [x, y + 0.25, z], p.gold, { seg: 6 });
  k.sphere(0.035, [x, y + 0.52, z], p.bulb2, { glow: true, seg: 8 });
}
// chevrons in a row (a counter front, a plinth): pairs of gold slats meeting in a V
function decoChevrons(k, p, x0, x1, y, z, step = 0.5, col) {
  const n = Math.max(1, Math.round((x1 - x0) / step));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) k.box(0.13, 0.025, 0.01, [x0 + (i + 0.5) * (x1 - x0) / n + s * 0.045, y, z], col ?? p.gold, { rot: [0, 0, s * 0.6], ground: false });
}

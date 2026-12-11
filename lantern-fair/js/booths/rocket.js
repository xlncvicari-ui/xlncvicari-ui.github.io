// PUMP ROCKET: a chrome Art Deco launch stand at the head of a red canyon lane, numbered landing pads down the canyon floor.
// Take a toy rocket from the rack and slide it over the launch tube (it clicks on). Take the tilt handle at the back and
// aim: push the handle down and the nose comes up, move it sideways and the nose swings the other way. Then work the
// hand pump beside the stand, up and down: every push down squeezes air into the tank and the gauge needle climbs
// (a full stroke is a fifth of the dial; a half stroke half that). Pull the brass release lever toward you (or squeeze
// the trigger on the hand holding the tilt handle): WHOOSH, the rocket flies a long lazy Mars arc and lands on its fins.
// Real-life trick (stomp and pump rockets): the air in the tank is the distance. Twice the pressure, about twice as far;
// the angle barely matters near 45 degrees, so pick one angle and learn the dial: count your strokes, then top up with a
// short one. Pump past the red and the safety valve hisses and lets air out.
// Here: launch speed = 7 m/s x the square root of the pressure (the gauge, 0 to 1), Mars gravity (the rocket gets a lift
// of 0.62 of its weight every physics step, so 3.73 m/s^2), no drag; the fins keep the nose along the path. Where the
// rocket first touches down decides its score (it stands up on its fins there).
// Points per rocket: the pad's value (12 to 28, more the farther), +5 in a pad's red bullseye; the sand 0. Three rockets.
// ACE: land a rocket on the small gold disc in the middle of the far pad.
// Layouts: 0 Launch Field (five pads on the canyon floor); 1 Mesa Tops (the pads sit on red mesas of different heights,
// a short rocket hits the mesa's side); 2 Rover Run (the gold pad rides a little rover that trundles slowly side to side
// across the far end: time your launch so they meet).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { GROUP_HELD } from '../core/phys.js';
import * as D from './mars-deco.js';
import { Booth } from './base.js';

const G = 9.81, LIFT = 0.62, GL = G * (1 - LIFT);
const STAND = 0.55;                                     // everyone stands here (the stand has to be in reach)
const PIVOT = new V3(0, 1.0, -0.15);                    // the launch tube's hinge (booth-local)
const TIP = 0.35, VMAX = 7.0;                           // tube length in front of the hinge; launch speed at a full gauge
const HALF = 0.13, RR = 0.032;                          // the rocket: half length, body radius
const TILLER = 0.26, BETA = 0.25;                       // the tilt handle: distance behind the hinge, angle above the tube
const YAW_MAX = 0.3, PITCH_MIN = 0.22, PITCH_MAX = 1.25;
const PUMP = { x: 0.24, z: 0.03, top: 1.1, stroke: 0.28, per: 0.2 };   // a full stroke adds 0.2 to the gauge
const LEVER = new V3(-0.22, 0.97, 0.02), YANK = 0.07;
const GRAB = 0.11, LOAD_R = 0.12;
const SAND = 0.14, BULL = 5;
const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0), FWD = new V3(0, 0, -1);
const aimQ = (yaw, pitch) => new Q().setFromAxisAngle(AY, -yaw).multiply(new Q().setFromAxisAngle(AX, pitch));
const dirOf = (yaw, pitch) => new V3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);

// pads: x, z, r (radius), h (mesa height above the sand, 0 = on the sand), pts; gold: radius of the gold ACE disc in the middle of
// the far pad; rover: the far pad rides side to side
const LAYOUTS = [
  { name: 'Launch Field', pads: [
    { x: -0.8, z: -3.3, r: 0.66, pts: 12 }, { x: 0.8, z: -4.8, r: 0.56, pts: 16 },
    { x: -0.55, z: -6.3, r: 0.5, pts: 20 }, { x: 0.7, z: -7.8, r: 0.45, pts: 24 },
    { x: 0, z: -9.3, r: 0.6, pts: 28, gold: 0.14 }] },
  { name: 'Mesa Tops', pads: [
    { x: -0.85, z: -3.6, r: 0.6, h: 0.45, pts: 14 }, { x: 0.85, z: -5.2, r: 0.52, h: 0.9, pts: 18 },
    { x: -0.6, z: -7.0, r: 0.46, h: 1.3, pts: 22 }, { x: 0.45, z: -8.9, r: 0.58, h: 1.7, pts: 28, gold: 0.19 }] },
  { name: 'Rover Run', pads: [
    { x: -0.8, z: -3.4, r: 0.66, pts: 14 }, { x: 0.8, z: -5.0, r: 0.56, pts: 18 }, { x: -0.6, z: -6.6, r: 0.5, pts: 22 },
    { x: 0, z: -8.9, r: 0.6, pts: 28, gold: 0.2, rover: { A: 1.0, P: 6 } }] },
];

export default class PumpRocket extends Booth {
  static info = {
    id: 'rocket', name: 'Pump Rocket', icon: 'rocket',
    how: 'Rocket on the tube, tilt the handle, pump the gauge up, pull the lever. Land on the pads!',
    ace: 'Land a rocket on the gold disc of the far pad',
    items: 3, shell: { lane: true, w: 4, d: 11, counter: false }, settleMax: 9, wrap: 1.1, throwZ: -30, tray: 'side',
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]);
    this.pads = L.pads.map(d => ({ ...d, h: d.h || 0, top: SAND + (d.h || 0) + 0.02, cx: d.x }));
    this.yaw = 0; this.pitch = 0.75; this.tYaw = 0; this.tPitch = 0.75; this.pressure = 0; this.pumpY = PUMP.top; this.lev = 0;
    this.loaded = null; this.tilt = null; this.pump = null; this.lever = null; this.fireHand = null; this.clk = 0;
    // the canyon floor, its walls, the catch net at the far end (invisible walls keep rockets in the lane)
    k.box(3.9, 0.04, 10.4, [0, SAND - 0.02, -5.6], p.sand, { collide: true, mat: 'ground', shade: 0.05 });
    for (const s of [-1, 1]) {
      k.colBox(0.1, 4, 11, [s * 2.0, 2, -5.5], null, 'cloth');
      for (let i = 0; i < 6; i++) k.box(0.5 + (i % 2) * 0.3, 0.9 + (i % 3) * 0.5, 1.9, [s * (2.3 + (i % 2) * 0.2), 0.45 + (i % 3) * 0.25, -1.6 - i * 1.8], i % 2 ? p.stone : p.cloth1, { shade: 0.3 });
    }
    k.colBox(4, 4, 0.1, [0, 2, -10.9], null, 'cloth');
    k.box(3.6, 0.12, 0.12, [0, 2.6, -10.85], p.gold, {});
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.3; k.box(0.06, 1.1, 0.02, [Math.sin(a) * 0.7, 2.6 + Math.cos(a) * 0.6, -10.88], i % 2 ? p.gold : p.teal, { rot: [0, 0, -a] }); }
    for (const s of [-1, 1]) k.box(0.18, 2.6, 0.18, [s * 1.8, 1.3, -10.85], p.cream, {});
    for (const P of this.pads) this._pad(P);
    this._stand();
    this._decor();
    this.onStep(dt => this.step(dt));
    this.pose();
  }

  // a round Deco landing pad: a cream disc, a teal ring, a red bullseye (gold for the ACE pad), studs that show its rank
  _pad(P) {
    const k = this.kit, p = this.pal;
    if (P.h) k.cyl(P.r + 0.08, P.r + 0.3, P.h, [P.x, SAND + P.h / 2, P.z], p.stone, { collide: true, mat: 'stone', seg: 20 });
    const parts = [
      { geom: new THREE.CylinderGeometry(P.r, P.r, 0.04, 28), color: p.cream, pos: [0, -0.02, 0] },
      { geom: new THREE.TorusGeometry(P.r * 0.72, 0.014, 5, 28), color: p.teal, pos: [0, 0.002, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(P.gold || P.r * 0.4, P.gold || P.r * 0.4, 0.006, 24), color: P.gold ? p.gold : p.red, pos: [0, 0.003, 0] },
      { geom: new THREE.TorusGeometry(P.r, 0.012, 5, 28), color: p.dark, pos: [0, 0, 0], rot: [Math.PI / 2, 0, 0] },
    ];
    const n = Math.round(P.pts / 4);
    for (let i = 0; i < n; i++) { const a = Math.PI / 2 + (i - (n - 1) / 2) * 0.32; parts.push({ geom: new THREE.SphereGeometry(0.022, 8, 6), color: p.gold, pos: [Math.cos(a) * P.r * 0.86, 0.006, Math.sin(a) * P.r * 0.86] }); }
    if (P.gold) for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; parts.push({ geom: new THREE.SphereGeometry(0.014, 8, 6), color: p.bulb2, glow: true, pos: [Math.cos(a) * (P.gold + 0.02), 0.008, Math.sin(a) * (P.gold + 0.02)] }); }
    const shape = [{ type: 'cyl', r: P.r, hh: 0.02, pos: new V3(0, -0.02, 0) }];
    if (P.rover) {
      parts.push({ geom: new THREE.BoxGeometry(0.62, 0.12, 0.5), color: p.trim, pos: [0, -0.1, 0] });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ geom: new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12), color: p.dark, pos: [sx * 0.26, -0.11, sz * 0.27], rot: [Math.PI / 2, 0, 0] });
      parts.push({ geom: new THREE.BoxGeometry(0.03, 0.03, 0.03), color: p.bulb, glow: true, pos: [0, -0.04, 0.26] });
      P.thing = k.thing(merged(parts), this.game.material(0, 'vertex'), [P.x, P.top, P.z], shape, { kind: 'kinematic', mat: 'metal' });
      // the rail it runs on
      k.box(2 * P.rover.A + 0.8, 0.03, 0.08, [0, SAND + 0.015, P.z + 0.2], p.metal, {});
      k.box(2 * P.rover.A + 0.8, 0.03, 0.08, [0, SAND + 0.015, P.z - 0.2], p.metal, {});
    } else {
      const g = merged(parts); g.translate(P.x, P.top, P.z); this.kit.parts.push(g);
      k.colCyl(P.r, 0.04, [P.x, P.top - 0.02, P.z], null, 'wood');
    }
  }

  // the launch stand (pedestal, the swivelling tube with its tilt handle), the pump with its gauge, the release lever
  _stand() {
    const k = this.kit, p = this.pal, P0 = PIVOT;
    k.cyl(0.2, 0.26, 0.08, [P0.x, 0.04, P0.z], p.trim, { seg: 20, collide: true, mat: 'metal' });
    k.cyl(0.05, 0.07, P0.y - 0.16, [P0.x, (P0.y - 0.16) / 2 + 0.06, P0.z], p.metal, { seg: 12, collide: true, mat: 'metal' });
    for (let i = 0; i < 3; i++) k.torus(0.075 - i * 0.008, 0.008, [P0.x, 0.3 + i * 0.22, P0.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 16 });
    k.cyl(0.11, 0.11, 0.03, [P0.x, P0.y - 0.1, P0.z], p.gold, { seg: 20 });
    // the pump: a teal cylinder with a gold band, the gauge on its front
    k.cyl(0.045, 0.05, PUMP.top - 0.32, [PUMP.x, (PUMP.top - 0.32) / 2, PUMP.z], p.teal, { seg: 14, collide: true, mat: 'metal' });
    k.cyl(0.11, 0.13, 0.04, [PUMP.x, 0.02, PUMP.z], p.trim, { seg: 16 });
    k.box(0.32, 0.03, 0.06, [PUMP.x / 2, 0.06, PUMP.z - 0.06], p.dark, {});   // the hose to the stand
    const gp = new V3(PUMP.x, 0.68, PUMP.z + 0.06), gq = [-0.45, 0, 0];
    this.gaugeAt = gp;
    k.cyl(0.075, 0.075, 0.02, gp, p.gold, { rot: [Math.PI / 2 - 0.45, 0, 0], seg: 24 });
    k.cyl(0.064, 0.064, 0.022, gp, p.cream, { rot: [Math.PI / 2 - 0.45, 0, 0], seg: 24 });
    void gq;
    // ticks round the dial: 0 at lower left to full at lower right (270 degrees); the last stretch is red
    this.gaugeQ = new Q().setFromEuler(new THREE.Euler(-0.45, 0, 0));
    for (let i = 0; i <= 10; i++) {
      const a = this.needleAngle(i / 10), d = new V3(-Math.sin(a) * 0.052, Math.cos(a) * 0.052, 0.012).applyQuaternion(this.gaugeQ).add(gp);
      k.box(0.006, i % 5 ? 0.012 : 0.02, 0.004, d, i === 10 ? p.red : p.dark, { rot: new Q().copy(this.gaugeQ).multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), a)) });
    }
    const red = new V3(-Math.sin(this.needleAngle(1.03)) * 0.05, Math.cos(this.needleAngle(1.03)) * 0.05, 0.013).applyQuaternion(this.gaugeQ).add(gp);
    k.sphere(0.01, red, p.red, { seg: 6 });
    // moving parts: the tube group (yaw, then pitch), the pump rod, the needle, the lever
    const vm = this.game.material(0, 'vertex');
    this.yawG = new THREE.Group(); this.yawG.position.copy(P0); this.root.add(this.yawG);
    this.yawG.add(new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.09, 0.09, 0.03, 18), color: p.trim, pos: [0, -0.08, 0] },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.02, 0.1, 0.08), color: p.metal, pos: [s * 0.06, -0.04, 0] })),
    ]), vm));
    this.tubeG = new THREE.Group(); this.yawG.add(this.tubeG);
    const H = new V3(0, TILLER * Math.sin(BETA), TILLER * Math.cos(BETA));
    this.tubeG.add(new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.02, 0.02, TIP + 0.08, 12), color: p.metal, pos: [0, 0, -(TIP - 0.08) / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.035, 0.035, 0.06, 14), color: p.gold, pos: [0, 0, 0], rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.CylinderGeometry(0.012, 0.012, TILLER, 8), color: p.metal, pos: H.clone().multiplyScalar(0.5).toArray(), rot: [Math.PI / 2 - BETA, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.022, 0.022, 0.13, 12), color: p.cloth1, pos: H.toArray(), rot: [0, 0, Math.PI / 2] },
      ...[-1, 1].map(s => ({ geom: new THREE.SphereGeometry(0.024, 10, 8), color: p.gold, pos: [s * 0.07, H.y, H.z] })),
    ]), vm));
    this.rodM = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.012, 0.012, PUMP.stroke + 0.06, 8), color: p.metal, pos: [0, -(PUMP.stroke + 0.06) / 2, 0] },
      { geom: new THREE.CylinderGeometry(0.02, 0.02, 0.2, 12), color: p.cloth1, rot: [0, 0, Math.PI / 2] },
      ...[-1, 1].map(s => ({ geom: new THREE.SphereGeometry(0.023, 10, 8), color: p.gold, pos: [s * 0.1, 0, 0] })),
    ]), vm);
    this.root.add(this.rodM);
    this.needle = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.05, 0.004).translate(0, 0.022, 0), this.game.material(p.red, 'matte'));
    this.needleG = new THREE.Group(); this.needleG.position.copy(gp.clone().add(new V3(0, 0, 0.014).applyQuaternion(this.gaugeQ))); this.needleG.quaternion.copy(this.gaugeQ);
    this.needleG.add(this.needle); this.root.add(this.needleG);
    k.box(0.05, 0.05, 0.05, [LEVER.x, LEVER.y - 0.2, LEVER.z - 0.06], p.trim, {});
    k.cyl(0.012, 0.012, Math.hypot(LEVER.x, 0.12), [LEVER.x / 2, LEVER.y - 0.22, (LEVER.z - 0.06 + P0.z) / 2], p.metal, { rot: [0, 0, Math.PI / 2], seg: 6 });
    this.leverG = new THREE.Group(); this.leverG.position.set(LEVER.x, LEVER.y - 0.2, LEVER.z - 0.06); this.root.add(this.leverG);
    this.leverG.add(new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.01, 0.01, 0.21, 8), color: p.gold, pos: [0, 0.105, 0.03], rot: [-0.28, 0, 0] },
      { geom: new THREE.SphereGeometry(0.026, 12, 8), color: p.red, pos: [0, 0.2, 0.06] },
    ]), vm));
  }
  // ---- round six (all visual, no colliders): a launch gate with a sunburst over the stand, chevrons and a glowing ring on
  // the pedestal, gold bands on the pump, distance posts along the lane edges, layered strata walls and stepped towers
  // outside the lane's invisible walls, and the canyon closing the far end
  _decor() {
    const k = this.kit, p = this.pal, P0 = PIVOT;
    D.gate(k, p, { hx: 1.9, z: -0.05, h: 2.45, r: 0.6 });
    for (const s of [-1, 1]) D.sconce(k, p, [s * 1.9, 1.5, 0.03]);
    D.floorPlate(k, p, { w: 1.4, d: 0.9, z: 0.3, y0: 0.06 });
    k.torus(0.235, 0.008, [P0.x, 0.085, P0.z], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 28, tseg: 4, glow: true, ground: false });
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; for (const s of [-1, 1]) k.box(0.05, 0.012, 0.004, [P0.x + Math.sin(a) * 0.245 + Math.cos(a) * s * 0.016, 0.045, P0.z + Math.cos(a) * 0.245 - Math.sin(a) * s * 0.016], p.gold, { rot: [0, a, s * 0.6], ground: false }); }
    for (const y of [0.25, 0.5]) k.cyl(0.054, 0.054, 0.02, [PUMP.x, y, PUMP.z], p.gold, { seg: 14 });
    k.sphere(0.014, [PUMP.x, PUMP.top - 0.3, PUMP.z], p.bulb2, { glow: true, seg: 6 });
    // distance posts: a little chrome post with a gold cap and a glowing lamp every 2 m down both edges
    for (let z = -2, i = 0; z > -10.5; z -= 2, i++) for (const s of [-1, 1]) {
      k.cyl(0.02, 0.026, 0.26, [s * 1.88, SAND + 0.13, z], p.white, { seg: 8 });
      k.cyl(0.03, 0.03, 0.02, [s * 1.88, SAND + 0.27, z], p.gold, { seg: 8 });
      k.sphere(0.018, [s * 1.88, SAND + 0.3, z], i === 4 ? p.gold : p.bulb, { glow: true, seg: 6 });
      for (const t of [-1, 1]) k.box(0.1, 0.004, 0.018, [s * 1.88 + t * 0.03 * -s, SAND + 0.002, z + 0.08], p.gold, { rot: [0, t * 0.7, 0], ground: false });
    }
    // strata walls outside the lane, banded and stepped, with stepped towers peeking over them
    const sand = p.sand, stone = p.stone, strata = [stone, p.red, sand, p.deck, stone];
    for (const s of [-1, 1]) for (let i = 0; i < 14; i++) {
      const z = -1.5 - i * 0.68, h = 1.6 + Math.sin(i * 1.3 + s) * 0.45 + (i % 3) * 0.15;
      for (let j = 0; j < 4; j++) k.box(0.32 - j * 0.04, h / 4, 0.7, [s * (2.18 + j * 0.02), h / 8 + j * h / 4, z], D.tint(strata[(i + j + (s > 0 ? 2 : 0)) % 5], i * 5 + j + (s > 0 ? 50 : 0), 0.14), { shade: 0.08 });
    }
    for (const [x, z, h, sd] of [[-2.35, -4.0, 2.6, 1], [2.35, -6.2, 2.3, 2], [-2.35, -8.6, 2.1, 3], [2.35, -2.6, 2.0, 4]]) D.stepTower(k, p, [x, z], h, 0.3, sd);
    D.canyonWall(k, p, { x0: -2.4, x1: 2.4, z: -11.0, h: 3.3, seed: 7 });
    for (const [x, sd] of [[-1.3, 1], [1.35, 2]]) D.spire(k, p, [x, -11.6], 3.6 + sd * 0.3, 0.28, sd);
    D.moonStem(k, p, [-0.9, 3.7, -11.3], 0.18); D.moonStem(k, p, [1.0, 3.3, -11.4], 0.12);
  }
  needleAngle(f) { return 2.36 - clamp(f, 0, 1.05) * 4.71; }   // 0 at lower left, full at lower right

  // the rack of rockets beside the stand: three standing on their fins
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal;
    k.cyl(0.03, 0.035, 0.86, [0, 0.43, 0], p.post, { seg: 8 });
    k.box(0.28, 0.03, 0.1, [0, 0.875, 0], p.trim);
    k.box(0.3, 0.012, 0.11, [0, 0.895, 0], p.gold);
    k.commit();
    return g;
  }
  slotPos(i, n) { return this.tray.localToWorld(new V3((i - (n - 1) / 2) * 0.09, 0.905 + HALF, 0)); }
  restQuat() { return this.kit.quatWorld([Math.PI / 2, 0, 0]); }

  makeItem(i) {
    const p = this.pal, band = [p.red, p.teal, p.blue][i % 3];
    const parts = [
      { geom: new THREE.CylinderGeometry(RR, RR, HALF * 1.3, 14), color: p.cream, pos: [0, 0, 0.02], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.ConeGeometry(RR, HALF * 0.72, 14), color: band, pos: [0, 0, -HALF + 0.045], rot: [-Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(RR * 1.04, RR * 1.04, 0.02, 14), color: p.gold, pos: [0, 0, -0.04], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.011, 0.011, 0.006, 10), color: p.glass, pos: [0, RR, -0.01] },
    ];
    for (let f = 0; f < 3; f++) { const a = f / 3 * Math.PI * 2; parts.push({ geom: new THREE.BoxGeometry(0.004, 0.05, 0.07), color: band, pos: [Math.sin(a) * (RR + 0.02), Math.cos(a) * (RR + 0.02), HALF - 0.04], rot: [0, 0, -a] }); }
    // round six: chrome fin tips, a gold nose tip, a porthole ring, chevrons on the body and a nozzle
    for (let f = 0; f < 3; f++) { const a = f / 3 * Math.PI * 2; parts.push({ geom: new THREE.BoxGeometry(0.006, 0.008, 0.074), color: p.white, pos: [Math.sin(a) * (RR + 0.044), Math.cos(a) * (RR + 0.044), HALF - 0.04], rot: [0, 0, -a] }); }
    parts.push({ geom: new THREE.SphereGeometry(0.008, 8, 6), color: p.gold, pos: [0, 0, -HALF - 0.012] });
    parts.push({ geom: new THREE.TorusGeometry(0.012, 0.0025, 4, 14), color: p.gold, pos: [0, RR + 0.001, -0.01], rot: [Math.PI / 2, 0, 0] });
    for (const s of [-1, 1]) parts.push({ geom: new THREE.BoxGeometry(0.026, 0.004, 0.004), color: band, pos: [s * 0.008, RR + 0.001, 0.045], rot: [0, s * 0.6, 0] });
    parts.push({ geom: new THREE.CylinderGeometry(RR * 0.6, RR * 0.85, 0.024, 12), color: p.metal, pos: [0, 0, HALF - 0.003], rot: [Math.PI / 2, 0, 0] });
    parts.push({ geom: new THREE.CylinderGeometry(RR * 0.5, RR * 0.5, 0.004, 12), color: p.accent, glow: true, pos: [0, 0, HALF + 0.01], rot: [Math.PI / 2, 0, 0] });
    const t = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), [0, 1, 0],
      [{ type: 'capsule', r: RR, hh: HALF - RR, quat: new Q().setFromAxisAngle(AX, Math.PI / 2) }], { mat: 'plastic', mass: 0.07, ccd: true, linDamp: 0.05, angDamp: 0.5 });
    return this.item(t, { kind: 'rocket', radius: 0.05, holdOffset: new V3(0, -0.01, -0.07), holdRot: [0, 0, 0], settleTime: 0.3 });
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.loaded = null; this.tilt = null; this.pump = null; this.lever = null; this.fireHand = null;
    this.yaw = this.tYaw = 0; this.pitch = this.tPitch = 0.75; this.pressure = 0; this.pumpY = PUMP.top; this.lev = 0;
    this.clk = 0; this.results = []; this.detail = '';
    for (const it of this.items) { it.flight = false; it.landed = null; it.ride = null; }
    this.placeRover(true);
    this.pose();
  }

  // ------------------------------------------------------------------ geometry of the stand
  barrel(yaw = this.yaw, pitch = this.pitch) { const d = dirOf(yaw, pitch); return { dir: d, tip: PIVOT.clone().addScaledVector(d, TIP) }; }
  handleAt(yaw = this.yaw, pitch = this.pitch) { return new V3(0, TILLER * Math.sin(BETA), TILLER * Math.cos(BETA)).applyQuaternion(aimQ(yaw, pitch)).add(PIVOT); }
  anglesRaw(l) { const w = l.clone().sub(PIVOT).normalize(); return { yaw: Math.atan2(-w.x, w.z), pitch: BETA - Math.asin(clamp(w.y, -1, 1)) }; }
  pumpTop() { return new V3(PUMP.x, this.pumpY, PUMP.z); }
  leverKnob() { return new V3(LEVER.x, LEVER.y, LEVER.z + this.lev); }
  roverX(t = this.clk) { const P = this.pads.find(q => q.rover); return P ? P.x + P.rover.A * Math.sin(2 * Math.PI * t / P.rover.P) : 0; }
  placeRover(teleport = false) {
    const P = this.pads.find(q => q.rover); if (!P) return;
    P.cx = this.roverX();
    const w = this.kit.toWorld([P.cx, P.top, P.z]), b = P.thing.body;
    if (teleport) { b.setTranslation({ x: w.x, y: w.y, z: w.z }, true); P.thing.obj.position.copy(w); } else b.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z });
  }
  pose() {
    this.yawG.rotation.set(0, -this.yaw, 0);
    this.tubeG.rotation.set(this.pitch, 0, 0);
    this.rodM.position.copy(this.pumpTop());
    this.needle.rotation.set(0, 0, this.needleAngle(this.pressure));
    this.leverG.rotation.set(clamp(this.lev / 0.2, 0, 1) * 0.6, 0, 0);
  }

  // ------------------------------------------------------------------ 120 Hz: the rover, Mars gravity, fins, touchdown
  step(dt) {
    this.clk += dt;
    this.placeRover();
    for (const it of this.items) {
      if (it.ride && it.landed) { const w = this.kit.toWorld([it.ride.cx + it.rideOff, it.ride.top + HALF, it.ride.z]); it.body.setTranslation({ x: w.x, y: w.y, z: w.z }, true); }
      if (!it.flight || it.landed || it.state !== 'flying') continue;
      const b = it.body;
      b.applyImpulse({ x: 0, y: b.mass() * G * LIFT * dt, z: 0 }, true);
      const v = b.linvel(), vel = new V3(v.x, v.y, v.z);
      if (vel.lengthSq() > 0.04) {   // the fins keep the nose along the path
        const q = new Q().setFromUnitVectors(FWD, vel.clone().normalize());
        b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
      const l = this.kit.toLocal(it.position), vl = vel.applyQuaternion(this.rootQ.clone().invert()), nose = HALF * Math.abs(vl.clone().normalize().y);
      for (const P of this.pads) if (Math.hypot(l.x - P.cx, l.z - P.z) < P.r && l.y - nose < P.top + 0.03 && l.y > P.top - 0.1) { this.land(it, P, l); break; }
      if (!it.landed && l.y - nose < SAND + 0.02) this.land(it, null, l);
    }
  }
  // touchdown: it stands up on its fins where it touched
  land(it, P, l) {
    it.landed = P ? { pad: P, d: Math.hypot(l.x - P.cx, l.z - P.z) } : { pad: null };
    const y = (P ? P.top : SAND) + HALF;
    if (P?.rover) { it.ride = P; it.rideOff = l.x - P.cx; }
    const w = this.kit.toWorld([l.x, y, l.z]), q = this.rootQ.clone().multiply(new Q().setFromAxisAngle(AX, Math.PI / 2));
    it.body.setBodyType(1, true);
    it.body.setTranslation({ x: w.x, y: w.y, z: w.z }, true); it.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    it.obj.position.copy(w); it.obj.quaternion.copy(q);
    this.game.audio?.play(P ? 'thunk' : 'skip', { pos: w, strength: 0.5 });
    this.game.fx?.burst?.('dust', w.clone().setY(w.y - HALF), this.pal.sand, P ? 0.5 : 0.8);
    for (const h of this.game.input.hands) h.pulse(P ? 0.4 : 0.15, 40);
  }

  // ------------------------------------------------------------------ per frame: loading, tilting, pumping, the lever
  tick(dt) {
    const play = this.state === 'play', hands = this.game.input.hands;
    const { tip, dir } = this.barrel(), tipW = this.kit.toWorld(tip);
    // a rocket brought to the tube's tip slides on and clicks
    if (play && !this.loaded) for (const it of this.items) {
      if (!(it.state === 'held' || (it.state === 'flying' && !it.counted && !it.flight))) continue;
      if (it.position.distanceTo(tipW) > LOAD_R) continue;
      if (it.hand) { it.hand.pulse(0.5, 40); it.hand.held = null; it.hand.holdBtn = null; it.hand = null; }
      it.state = 'loaded'; it.body.setBodyType(2, true); it._groups(GROUP_HELD);
      this.loaded = it;
      this.game.audio?.play('tick', { pos: tipW, strength: 0.7 });
      break;
    }
    // a rocket thrown by hand doesn't count: back to the rack
    for (const it of this.items) if (it.state === 'flying' && !it.counted && !it.flight && this.kit.toLocal(it.position).z < -1.4) {
      this.toTray(it); this.game.audio?.play('nope'); this.game.fx?.say?.('Rockets go on the launch tube!', this.kit.toWorld([0, 1.6, -1.2]));
    }
    // empty hands squeezing next to the tilt handle, the pump handle or the lever take hold of them
    const handleW = this.kit.toWorld(this.handleAt()), pumpW = this.kit.toWorld(this.pumpTop()), leverW = this.kit.toWorld(this.leverKnob());
    for (const h of hands) {
      if (!h.connected || h.held || !play) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || [this.tilt, this.pump, this.lever].some(g => g?.hand === h)) continue;
      const hp = h.holdPoint();
      if (!this.tilt && hp.distanceTo(handleW) < GRAB) { const a = this.anglesRaw(this.kit.toLocal(hp)); this.tilt = { hand: h, btn, dy: a.yaw - this.yaw, dp: a.pitch - this.pitch }; h.pulse(0.3, 20); }
      else if (!this.pump && hp.distanceTo(pumpW) < GRAB) { this.pump = { hand: h, btn, dy: this.kit.toLocal(hp).y - this.pumpY }; h.pulse(0.3, 20); }
      else if (!this.lever && hp.distanceTo(leverW) < GRAB) { this.lever = { hand: h, btn, from: this.kit.toLocal(hp), fired: false }; h.pulse(0.3, 20); }
    }
    if (this.tilt) {
      const h = this.tilt.hand;
      if (h.up(this.tilt.btn) || !h.connected || h.held || !play) this.tilt = null;
      else {
        const a = this.anglesRaw(this.kit.toLocal(h.holdPoint()));
        this.tYaw = clamp(a.yaw - this.tilt.dy, -YAW_MAX, YAW_MAX); this.tPitch = clamp(a.pitch - this.tilt.dp, PITCH_MIN, PITCH_MAX);
        if (h.down(this.tilt.btn === 'grip' ? 'trigger' : 'grip')) this.fireHand = h;
      }
    }
    if (this.pump) {
      const h = this.pump.hand;
      if (h.up(this.pump.btn) || !h.connected || h.held || !play) this.pump = null;
      else {
        const y = clamp(this.kit.toLocal(h.holdPoint()).y - this.pump.dy, PUMP.top - PUMP.stroke, PUMP.top);
        if (y < this.pumpY) {
          const before = this.pressure;
          this.pressure += (this.pumpY - y) / PUMP.stroke * PUMP.per;
          if (Math.floor(before * 40) !== Math.floor(this.pressure * 40)) h.pulse(0.12 + this.pressure * 0.2, 10);
          if (this.pressure > 1.0) {   // the safety valve
            this.pressure = 0.9; h.pulse(0.6, 80);
            this.game.audio?.play('whistle', { pos: pumpW, strength: 0.5 });
            this.game.fx?.say?.('Psssh! The safety valve let some out', this.kit.toWorld([PUMP.x, 1.4, PUMP.z]));
          }
        }
        this.pumpY = y;
      }
    } else this.pumpY = Math.min(PUMP.top, this.pumpY + dt * 0.8);   // the spring brings the handle back up
    if (this.lever) {
      const h = this.lever.hand;
      if (h.up(this.lever.btn) || !h.connected || !play) this.lever = null;
      else {
        const l = this.kit.toLocal(h.holdPoint()), pull = clamp(Math.max(l.z - this.lever.from.z, this.lever.from.y - l.y), 0, 0.2);
        this.lev = pull;
        if (!this.lever.fired && pull > YANK) { this.lever.fired = true; this.fireHand = h; }
      }
    }
    if (!this.lever) this.lev = Math.max(0, this.lev - dt * 0.6);
    const k = 1 - Math.exp(-dt * 14);
    this.yaw += (this.tYaw - this.yaw) * k; this.pitch += (this.tPitch - this.pitch) * k;
    this.pose();
    if (this.fireHand) { const fh = this.fireHand; this.fireHand = null; if (play) this.fire(fh); }
    if (this.loaded) {   // the rocket sits on the tube
      const { tip: t2, dir: d2 } = this.barrel(), w = this.kit.toWorld(t2.clone().addScaledVector(d2, -0.05));
      const q = this.rootQ.clone().multiply(new Q().setFromUnitVectors(FWD, d2));
      this.loaded.body.setTranslation({ x: w.x, y: w.y, z: w.z }, true); this.loaded.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
      this.loaded.obj.position.copy(w); this.loaded.obj.quaternion.copy(q);
    }
  }
  idleTick() { this.pose(); }

  fire(h) {
    const { tip, dir } = this.barrel();
    if (!this.loaded || this.pressure < 0.04) {
      this.game.audio?.play('tick', { pos: this.kit.toWorld(tip), strength: 0.3 }); h.pulse(0.1, 15);
      if (this.turnTime - (this._hint || -9) > 2) { this._hint = this.turnTime; this.game.fx?.say?.(this.loaded ? 'Pump some air in first' : 'Put a rocket on the tube first', this.kit.toWorld([0, 1.5, -0.3])); }
      return;
    }
    const it = this.loaded; this.loaded = null;
    const V = VMAX * Math.sqrt(clamp(this.pressure, 0, 1)), dW = dir.clone().applyQuaternion(this.rootQ);
    const pos = this.kit.toWorld(tip.clone().addScaledVector(dir, HALF + 0.03)), q = this.rootQ.clone().multiply(new Q().setFromUnitVectors(FWD, dir));
    it.flight = true; it.landed = null; it.ride = null;
    this.launch(it, pos, dW.multiplyScalar(V), q);
    it.body.setLinearDamping(0); it.body.setAngularDamping(0.5);
    this.log.push({ ev: 'fire', p: +this.pressure.toFixed(3), yaw: +this.yaw.toFixed(3), pitch: +this.pitch.toFixed(3), t: this.turnTime });
    this.pressure = 0;
    this.game.audio?.play('whoosh', { pos, strength: 0.9 }); this.game.audio?.play('pop', { pos, strength: 0.6 });
    this.game.fx?.burst?.('dust', this.kit.toWorld(tip), this.pal.white, 0.8);
    this.game.fx?.add?.('trail', it);
    h.pulse(0.9, 90);
  }

  // ------------------------------------------------------------------ judging
  afterThrow(it) {
    if (it.kind !== 'rocket') return;
    const L = it.landed, at = it.position.clone().add(new V3(0, 0.45, 0));
    if (L?.pad) {
      const P = L.pad, gold = P.gold && L.d < P.gold, bull = !P.gold && L.d < P.r * 0.4, pts = P.pts + (bull ? BULL : 0);
      this.results.push(gold ? 'GOLD' : String(pts));
      if (gold) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.clear(); }
      else this.award(pts, bull ? 'bullseye!' : P.gold ? 'far pad!' : 'on the pad', at);
    } else {
      this.results.push('0');
      this.game.fx?.say?.(['Count your pumps', 'More air is more distance', 'Nearly! Adjust the gauge'][this.used % 3], at);
    }
    this.detail = 'pads ' + this.results.join(', ');
  }
  busy() { return false; }
  aimTargets() { return this.pads.map(P => this.kit.toWorld([P.cx, P.top, P.z])); }
  finish() { this.tilt = null; this.pump = null; this.lever = null; if (this.loaded) { this.toTray(this.loaded); this.loaded = null; } super.finish(); }
  grabbable(it, h) { return it.state === 'loaded' ? false : super.grabbable(it, h); }
  pointedItem(h) {
    if ([this.tilt, this.pump, this.lever].some(g => g?.hand === h)) return null;
    const hp = h.holdPoint();
    if (hp.distanceTo(this.kit.toWorld(this.handleAt())) < 0.2 || hp.distanceTo(this.kit.toWorld(this.pumpTop())) < 0.2 || hp.distanceTo(this.kit.toWorld(this.leverKnob())) < 0.2) return null;
    return super.pointedItem(h);
  }

  // ------------------------------------------------------------------ a scripted player
  // Puts a rocket on the tube, sets the angle with the handle, pumps to the gauge reading it thinks the pad needs (full
  // strokes, then a short one to top up), pulls the lever. Errors in the reading and the angle shrink with skill; after
  // each rocket a player corrects part of what the last one showed them. Kids go for the near pads, good players for gold.
  async bot(d0, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    // a bot from a finished turn must not queue moves into the next one
    const d = { hand: s => d0.hand(s) };
    for (const k of ['move', 'set', 'wait', 'grab']) d[k] = (...a) => alive() ? d0[k](...a) : Promise.resolve();
    const g = gaussOf(rnd), side = this.side === -1 ? 'left' : 'right', h = d.hand(side);
    const S = { yaw: bySkill(skill, [0.06, 0.03, 0.012]), pitch: bySkill(skill, [0.1, 0.06, 0.03]), press: bySkill(skill, [0.065, 0.04, 0.024]), time: bySkill(skill, [0.7, 0.35, 0.15]), learn: bySkill(skill, [0.85, 0.65, 0.5]) };
    const handTo = l => this.kit.toWorld(l).sub(h.holdOffset.clone().applyQuaternion(h.quat));
    while (alive() && this.used < this.info.items) {
      if (!this.loaded) {
        const it = this.items.find(i => i.state === 'rest');
        if (!it) { await d.wait(side, 0.2); continue; }
        await d.grab(side, it, null);
        const { tip, dir } = this.barrel();
        await d.move(side, handTo(tip.clone().addScaledVector(dir, 0.03)), 0.45);
        await d.set(side, 'grip', 0);
        if (!this.loaded) { await d.wait(side, 0.3); continue; }
      }
      const P = this.botPad(skill, rnd), lk = S.learn ** this.used;
      const tx = P.rover ? P.x + P.rover.A : P.x, pitch0 = skill > 0.5 ? 0.78 : 0.55 + rnd() * 0.5;
      const sol = this.solve(new V3(tx, P.top, P.z), pitch0);
      if (!sol) break;
      const yaw = clamp(sol.yaw + g() * S.yaw * (0.4 + 0.6 * lk), -YAW_MAX, YAW_MAX), pitch = clamp(pitch0 + g() * S.pitch, PITCH_MIN, PITCH_MAX);
      // the handle
      await d.move(side, handTo(this.handleAt()), 0.35);
      await d.set(side, 'grip', 1); await d.wait(side, 0.05);
      if (!alive()) return;
      await d.move(side, handTo(this.handleAt(yaw, pitch)), 0.5);
      await d.wait(side, 0.25);
      await d.set(side, 'grip', 0);
      // the pump: aim the gauge at what the pad needs at the angle the stand really has
      const need = this.solve(new V3(tx, P.top, P.z), this.tPitch, this.tYaw);
      const P1 = need ? need.P : sol.P, want = clamp(P1 + g() * S.press * (0.4 + P1) * (0.35 + 0.65 * lk), 0.03, 0.97);
      await d.move(side, handTo(this.pumpTop()), 0.35);
      await d.set(side, 'grip', 1); await d.wait(side, 0.05);
      let n = 0;
      while (alive() && this.pump && this.pressure < want - 0.002 && n++ < 10) {
        const depth = Math.min(PUMP.stroke, (want - this.pressure) / PUMP.per * PUMP.stroke), top = h.pos.clone();
        await d.move(side, top.clone().add(new V3(0, -depth, 0)), 0.2 + depth);
        await d.move(side, top, 0.15 + depth * 0.5);
      }
      await d.set(side, 'grip', 0);
      // the lever (on Rover Run: wait so the rover is at the end of its run when the rocket comes down)
      await d.move(side, handTo(this.leverKnob()), 0.35);
      await d.set(side, 'grip', 1); await d.wait(side, 0.05);
      if (P.rover && need) {
        const per = P.rover.P, arrive = this.clk + 0.12 + need.T;
        const want = per / 4 + g() * S.time, ph = ((arrive % per) + per) % per;
        const w = ((want - ph) % per + per) % per;
        if (w > 0.02) await d.wait(side, w);
      }
      if (!alive()) return;
      await d.move(side, h.pos.clone().add(new V3(0, -0.03, 0.12)), 0.15);
      await d.set(side, 'grip', 0);
      await d.move(side, this.kit.toWorld([0.3 * (this.side || 1), 1.1, STAND - 0.05]), 0.3);
      let t = 0; while (alive() && this.items.some(i => i.state === 'flying') && t < 9) { await d.wait(side, 0.1); t += 0.1; }
    }
  }
  botPad(skill, rnd) {
    const ps = this.pads, gold = ps.find(p => p.gold), rest = ps.filter(p => !p.gold), r = rnd();
    if (skill > 0.8) return r < 0.85 ? gold : rest[rest.length - 1];
    if (skill > 0.45) return r < 0.6 ? gold : rest[Math.floor(rnd() * rest.length)];
    return r < 0.08 ? gold : rest[Math.floor(rnd() * Math.min(2, rest.length))];
  }
  // the gauge reading (and flight time) that lands on T (booth-local) at this pitch
  solve(T, pitch, yaw = null) {
    const yw = yaw ?? Math.atan2(T.x - PIVOT.x, -(T.z - PIVOT.z));
    const p0 = PIVOT.clone().addScaledVector(dirOf(yw, pitch), TIP + HALF + 0.03);
    const D = Math.hypot(T.x - p0.x, T.z - p0.z), dy = T.y + HALF * 0.7 - p0.y, c = Math.cos(pitch);
    const den = 2 * c * c * (D * Math.tan(pitch) - dy);
    if (den <= 0) return null;
    const V = Math.sqrt(GL * D * D / den);
    return { yaw: yw, P: (V / VMAX) ** 2, T: D / (V * c) };
  }
}

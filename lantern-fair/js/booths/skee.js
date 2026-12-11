// SKEE ROLL: roll balls up a sloped lane. A curved hump at the top (the ball-hop) launches them onto a tilted target of
// concentric ring channels, 10 / 20 / 30 / 40 / 50 from the outside in, with two small 100 pockets in the top corners.
// Real-life trick: the hop turns lane speed into height, so the game is speed, not aim. The same straight roll lands
// higher up the target the harder it goes. A soft, steady roll up the middle drops into the 50; rolled hard tight along
// a side rail, the ball hops into a corner 100 (how good players farm the 100s). Too soft and it never clears the hop and
// rolls back (a gutter ball, 0); too hard and it flies past the rings and drops into the 10.
// The ball drops into the ring channel where it first lands, like the real holes. Balls come back on the rack beside you.
// Points: the machine adds up a classic Skee score over 9 balls. Fair points per ball are the ring / 5 - 1 (the 10 that
// every hop gets is worth 1, a 50 is +9, a corner 100 is +19).
// ACE: a 450 game (nine 50s, or better), the machine's top ticket tier.
// Layouts (a new one each round, like the holes of a course):
//   0 Classic Alley: rings in the middle, a 100 cup in each top corner.
//   1 Side Rings:    the rings sit right of centre, one 100 cup (top left), and a rubber mushroom post stands up the
//                    middle of the lane: roll your line past it.
//   2 Sliding Rings: the ring target drifts slowly from side to side (the 100 cups stay put). Watch it, and roll for
//                    where it will be when the ball lands, about a second later.
import { THREE, RAPIER, V3, Q } from '../core/util.js';
import { merged } from '../core/kit.js';
import { GROUP_HELD, GROUP_STATIC, MATERIALS } from '../core/phys.js';
import { Booth, botNoise } from './base.js';
import { boardwalkGate, seaside } from './boardwalk-look.js';

const D2R = Math.PI / 180;
const R = 0.041, BALLS = 9;                        // a real Skee-Ball (3.25 in); balls per game
const LW = 0.58, HW = LW / 2;                      // lane width inside the rails
const Z0 = 0.0, Y0 = 0.72;                         // front of the lane (surface)
const APRON = 0.6;                                 // flat landing apron at the front
const TH = 6 * D2R, LANE_L = 1.6;                  // the sloped lane
const KR = 0.18, KA = 52 * D2R;                    // the hop: curve radius and launch angle
const BETA = 24 * D2R, SB = 0.76;                  // target board tilt and length
const SC = 0.38;                                   // ring centre, up the board from its lower edge
const RINGS = [0.05, 0.10, 0.15, 0.20];            // channel walls: 50 | 40 | 30 | 20 | (the 10 outside)
const VALUES = [50, 40, 30, 20];
const POCKET = { s: 0.655, x: 0.215, r: 0.052, in: 0.04 };   // the two 100 cups (a ball must land within 4 cm of the middle)
const RIDGE_H = 0.02, RIDGE_T = 0.012;             // ring walls
const ACE_SCORE = 450;
const FAIR = v => v ? v / 5 - 1 : 0;               // fair points per ball: 10 -> 1, 20 -> 3, 30 -> 5, 40 -> 7, 50 -> 9, 100 -> 19
// ringU: where the rings sit across the board; cups: which top corners have a 100 cup; post: a rubber mushroom on the
// lane (x, z, radius); slide: the rings drift side to side (amplitude m, period s)
const LAYOUTS = [
  { name: 'Classic Alley', ringU: 0, cups: [-1, 1] },
  { name: 'Side Rings', ringU: 0.08, cups: [-1], post: { x: -0.05, z: -1.2, r: 0.035 } },
  { name: 'Sliding Rings', ringU: 0, cups: [-1, 1], slide: { amp: 0.07, period: 6 } },
];

// geometry (booth-local, y up, the player looks down -Z). The lane is a side profile of straight runs and curves.
const nrm = a => new V3(0, Math.cos(a), Math.sin(a));       // surface normal of a slope rising toward -Z at angle a
const dir = a => new V3(0, Math.sin(a), -Math.cos(a));      // uphill direction of that slope
const PTS = [];                                             // the lane surface from the front edge to the lip
const run = (p, a, len, n = 1) => { for (let i = 1; i <= n; i++) PTS.push(p.clone().addScaledVector(dir(a), len * i / n)); return PTS[PTS.length - 1].clone(); };
const bend = (p, a0, a1, r, n) => {
  const c = p.clone().addScaledVector(nrm(a0), r);
  for (let i = 1; i <= n; i++) PTS.push(c.clone().addScaledVector(nrm(a0 + (a1 - a0) * i / n), -r));
  return PTS[PTS.length - 1].clone();
};
const LANE0 = new V3(0, Y0, Z0);
PTS.push(LANE0.clone());
const SLOPE0 = bend(run(LANE0, 0, APRON, 2), 0, TH, 0.9, 8);
const LANE1 = run(SLOPE0, TH, LANE_L, 4);
const HOP0 = PTS.length - 1;
const LIP = bend(LANE1, TH, KA, KR, 20);
const B0 = new V3(0, LIP.y - 0.04, LIP.z - 0.12);           // lower edge of the target board
const ES = dir(BETA), EN = nrm(BETA);
const TOP = B0.clone().addScaledVector(ES, SB);
const TROUGH_Y = B0.y - 0.11;
const CAGE_Y = TOP.y + 0.36;
const boardPt = (u, s, n = 0) => new V3(u, 0, 0).add(B0).addScaledVector(ES, s).addScaledVector(EN, n);
const boardQ = (yaw = 0) => new Q().setFromAxisAngle(new V3(1, 0, 0), BETA).multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), yaw));
const RACK = i => new V3(-HW - 0.15, Y0 - 0.02 + R, -0.14 - i * (2 * R + 0.01));
const gauss = rnd => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const laneY = z => z > SLOPE0.z ? Y0 : z > LANE1.z ? SLOPE0.y + (SLOPE0.z - z) * Math.tan(TH) : LANE1.y;

export default class SkeeRoll extends Booth {
  static info = {
    id: 'skee', name: 'Skee Roll', icon: 'skee',
    how: 'Roll it up the lane: the hump hops it into the rings. Speed decides the ring.', ace: 'A 450 game: nine 50s, or 100s to make up for a miss',
    items: BALLS, shell: { w: 1.9, d: 4.0, counter: false },
    lines: { junior: 0.2, regular: 0.45, pro: 0.7 },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
    settleMax: 6, wrap: 1.0,
  };

  get layout() { return LAYOUTS[this.variant] || LAYOUTS[0]; }
  // where the middle of the rings is across the board right now (it moves on Sliding Rings)
  ringU(t = this.game.phys.time) {
    const L = this.layout;
    return L.ringU + (L.slide ? L.slide.amp * Math.sin(2 * Math.PI * t / L.slide.period) : 0);
  }

  build() {
    const k = this.kit, p = this.pal;
    const side = [p.cloth1, p.trim];
    // ---- the cabinet: a flat apron, a smooth bend, the sloped lane and the curved hop
    this.slab(PTS.slice(0, HOP0 + 1), p.wood);
    this.slab(PTS.slice(HOP0), p.cream);
    this.smoothSurface(PTS, -HW - 0.03, HW + 0.03, 'board', 0.12);
    // the side walls: one continuous smooth wall per side, lane front to backboard (the rails and cage are drawn over it)
    const wall = [...PTS.map(q => [q.z, q.y - 0.04, q.y + 0.12]), [LIP.z - 0.005, TROUGH_Y - 0.03, CAGE_Y], [TOP.z - 0.07, TROUGH_Y - 0.03, CAGE_Y]];
    for (const s of [-1, 1]) this.smoothWall(wall, s * HW, s, 'wood');
    k.box(LW, 0.016, 0.022, [0, LIP.y - 0.006, LIP.z + 0.006], p.gold, { rot: [KA, 0, 0] });
    { const sm = SLOPE0.clone().lerp(LANE1, 0.5).addScaledVector(nrm(TH), 0.001);
      for (const x of [-0.18, 0, 0.18]) k.box(0.012, 0.002, LANE_L * 0.85, [x, sm.y, sm.z], x ? p.cream : p.accent, { rot: [TH, 0, 0] }); }
    // the base under the lane, skirt boards in the booth stripes
    for (let i = 0; i < 8; i++) {
      const z0 = Z0 + (LANE1.z - Z0) * i / 8, z1 = Z0 + (LANE1.z - Z0) * (i + 1) / 8, h = laneY((z0 + z1) / 2) - 0.07;
      k.box(LW + 0.1, h, Math.abs(z1 - z0) + 0.002, [0, h / 2, (z0 + z1) / 2], side[i % 2], { collide: false });
    }
    { const h = TROUGH_Y - 0.02; k.box(LW + 0.1, h, Math.abs(TOP.z - LANE1.z), [0, h / 2, (TOP.z + LANE1.z) / 2], side[0], { collide: false }); }
    k.box(LW + 0.12, 0.05, 0.05, [0, Y0 - 0.035, Z0 + 0.025], p.trim, { collide: true, mat: 'wood' });
    // lane rails: a wooden rail each side with a brass cap, along the apron and up the slope
    for (const s of [-1, 1]) {
      const x = s * (HW + 0.025);
      const az = (Z0 + SLOPE0.z) / 2, al = Math.abs(SLOPE0.z - Z0) + 0.05;
      k.box(0.05, 0.13, al, [x, Y0 + 0.035, az], p.wood);
      k.box(0.056, 0.012, al, [x, Y0 + 0.105, az], p.gold);
      const rm = SLOPE0.clone().lerp(LANE1, 0.5).addScaledVector(nrm(TH), 0.035);
      k.box(0.05, 0.13, LANE_L + 0.03, [x, rm.y, rm.z], p.wood, { rot: [TH, 0, 0] });
      const cm = rm.clone().addScaledVector(nrm(TH), 0.07);
      k.box(0.056, 0.012, LANE_L + 0.03, [x, cm.y, cm.z], p.gold, { rot: [TH, 0, 0] });
    }
    // ---- the "10" trough between the hop and the target
    const tz0 = LIP.z, tz1 = B0.z;
    k.box(LW, LIP.y - 0.03 - TROUGH_Y, 0.03, [0, (LIP.y - 0.03 + TROUGH_Y) / 2, LIP.z - 0.016], p.trim, { collide: true, mat: 'wood' });
    k.box(LW, 0.03, Math.abs(tz1 - tz0) + 0.05, [0, TROUGH_Y - 0.015, (tz0 + tz1) / 2], p.dark, { collide: true, mat: 'felt' });
    k.box(LW, B0.y - TROUGH_Y, 0.03, [0, (B0.y + TROUGH_Y) / 2 - 0.012, B0.z - 0.012], p.trim, { collide: true, mat: 'wood' });
    // ---- the target board: dark ring channels with bright rims, the 10 zone painted round them
    const bc = boardPt(0, SB / 2, -0.015);
    k.box(LW, 0.03, SB, [bc.x, bc.y, bc.z], p.cream, { rot: [BETA, 0, 0], collide: true, mat: 'felt' });
    const L = this.layout, u0 = L.ringU, rim = [p.gold, p.red, p.blue, p.green];
    { const r10 = Math.min(0.27, HW - Math.abs(u0) - 0.005), c = boardPt(u0, SC, 0.001); k.cyl(r10, r10, 0.002, [c.x, c.y, c.z], p.cloth1, { rot: [BETA, 0, 0], seg: 40 }); }
    if (L.slide) {
      // Sliding Rings: the channels and rims are one moving piece that drifts across the painted 10 zone. It has no
      // colliders: a ball is judged where it first comes down on the board, so the rims never need to push it.
      const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
      const parts = [{ geom: new THREE.CylinderGeometry(RINGS[3], RINGS[3], 0.002, 40), color: p.dark, pos: [0, 0.0018, 0] },
        { geom: new THREE.CylinderGeometry(RINGS[0] - 0.01, RINGS[0] - 0.01, 0.002, 24), color: p.dark, pos: [0, 0.0026, 0] }];
      RINGS.forEach((rr, i) => parts.push({ geom: lathe([[rr + RIDGE_T / 2, 0], [rr + RIDGE_T / 2, RIDGE_H], [rr - RIDGE_T / 2, RIDGE_H], [rr - RIDGE_T / 2, 0.002]], 40), color: rim[i] }));
      this.slider = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), boardPt(this.ringU(0), SC, 0), [], { kind: 'kinematic', rot: [BETA, 0, 0] });
      // little guide rails above and below show the way it travels
      for (const ds of [-0.235, 0.235]) { const c = boardPt(0, SC + ds, 0.004); k.box(2 * L.slide.amp + 0.1, 0.004, 0.008, [c.x, c.y, c.z], p.gold, { rot: [BETA, 0, 0] }); }
    } else {
      { const c = boardPt(u0, SC, 0.0018); k.cyl(RINGS[3], RINGS[3], 0.002, [c.x, c.y, c.z], p.dark, { rot: [BETA, 0, 0], seg: 40 }); }
      for (let i = 0; i < RINGS.length; i++) {
        const rr = RINGS[i], c = boardPt(u0, SC, 0);
        k.lathe([[rr + RIDGE_T / 2, 0], [rr + RIDGE_T / 2, RIDGE_H], [rr - RIDGE_T / 2, RIDGE_H], [rr - RIDGE_T / 2, 0.002]], [c.x, c.y, c.z], rim[i], { rot: [BETA, 0, 0], seg: 40 });
        this.ridge(c, rr);
      }
      { const c = boardPt(u0, SC, 0.0025); k.cyl(RINGS[0] - 0.01, RINGS[0] - 0.01, 0.002, [c.x, c.y, c.z], p.dark, { rot: [BETA, 0, 0], seg: 24 }); }
    }
    // Side Rings: a rubber mushroom post up the middle of the lane
    if (L.post) {
      const { x, z, r } = L.post, y = laneY(z);
      k.cyl(r, r, 0.07, [x, y + 0.035, z], p.cream, { collide: true, mat: 'rubber', seg: 14 });
      k.sphere(r * 1.7, [x, y + 0.07, z], p.red, { seg: 14, scale: [1, 0.6, 1] });
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; k.sphere(0.008, [x + Math.cos(a) * r, y + 0.087, z + Math.sin(a) * r], p.white, { seg: 6 }); }
    }
    // the 100 pockets: little gold-rimmed cups with a star over each
    for (const s of L.cups) {
      const c = boardPt(s * POCKET.x, POCKET.s, 0);
      const d = boardPt(s * POCKET.x, POCKET.s, 0.0025);
      k.cyl(POCKET.r, POCKET.r, 0.002, [d.x, d.y, d.z], p.dark, { rot: [BETA, 0, 0], seg: 20 });
      k.lathe([[POCKET.r + RIDGE_T, 0], [POCKET.r + RIDGE_T, RIDGE_H], [POCKET.r, RIDGE_H], [POCKET.r, 0.002]], [c.x, c.y, c.z], p.gold, { rot: [BETA, 0, 0], seg: 24 });
      this.ridge(c, POCKET.r + RIDGE_T / 2);
      const star = boardPt(s * POCKET.x, POCKET.s + 0.085, 0.03);
      k.sphere(0.02, [star.x, star.y, star.z], p.gold, { glow: true, seg: 8 });
    }
    // ---- the cage round the target: side walls, a padded backboard, a wire roof
    const cz0 = LIP.z + 0.08, cz1 = TOP.z - 0.03;
    for (const s of [-1, 1]) {
      k.box(0.03, CAGE_Y - TROUGH_Y, Math.abs(cz1 - cz0), [s * (HW + 0.015), (CAGE_Y + TROUGH_Y) / 2, (cz0 + cz1) / 2], p.trim);
      k.box(0.036, 0.03, Math.abs(cz1 - cz0) + 0.02, [s * (HW + 0.015), CAGE_Y, (cz0 + cz1) / 2], p.gold);
      k.box(0.03, CAGE_Y - LANE1.y + 0.05, 0.14, [s * (HW + 0.015), (CAGE_Y + LANE1.y) / 2 - 0.02, cz0 + 0.06], p.trim);
    }
    k.box(LW + 0.06, CAGE_Y - TROUGH_Y + 0.12, 0.04, [0, (CAGE_Y + TROUGH_Y) / 2 + 0.06, TOP.z - 0.04], p.cloth2, { collide: true, mat: 'cloth' });
    k.colBox(LW, 0.02, Math.abs(cz1 - cz0), [0, CAGE_Y, (cz0 + cz1) / 2], null, 'metal');
    for (let i = 0; i < 6; i++) k.box(LW, 0.008, 0.008, [0, CAGE_Y, cz0 + (cz1 - cz0) * i / 5], p.metal);
    k.box(0.008, 0.008, Math.abs(cz1 - cz0), [0, CAGE_Y, (cz0 + cz1) / 2], p.metal);
    // the marquee over the target, with bulbs and the ring colours in a row
    k.box(LW + 0.16, 0.28, 0.05, [0, CAGE_Y + 0.2, TOP.z - 0.03], p.trim);
    k.box(LW + 0.1, 0.2, 0.012, [0, CAGE_Y + 0.2, TOP.z + 0.0], p.cloth2);
    for (let i = 0; i < 7; i++) k.sphere(0.016, [-0.27 + i * 0.09, CAGE_Y + 0.36, TOP.z - 0.02], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    [p.cloth1, p.green, p.blue, p.red, p.gold].forEach((c, i) => k.sphere(0.012 + i * 0.004, [-0.2 + i * 0.1, CAGE_Y + 0.2, TOP.z + 0.015], c, { glow: true, seg: 8 }));
    // ---- the ball return beside the lane: used balls line up here
    const r0 = RACK(0), r1 = RACK(BALLS - 1), rl = Math.abs(r1.z - r0.z) + 0.12;
    k.box(0.11, 0.03, rl, [r0.x, Y0 - 0.035, (r0.z + r1.z) / 2], p.trim);
    for (const s of [-1, 1]) k.box(0.012, 0.05, rl, [r0.x + s * 0.055, Y0 - 0.005, (r0.z + r1.z) / 2], p.gold);
    k.cyl(0.02, 0.025, Y0 - 0.05, [r0.x, (Y0 - 0.05) / 2, (r0.z + r1.z) / 2], p.post, { seg: 8 });
    this.dress();
  }

  // Round six (2026-12-11): the look. A carved gate and a Ferris wheel diorama behind the back wall
  // (boardwalk-look.js), a gold sunburst crest on the cabinet's marquee, bulbs down the cage's front posts, a painted
  // front panel with the five ring colours and brass corners on the cabinet. Visual only: no colliders.
  dress() {
    const k = this.kit, p = this.pal;
    boardwalkGate(this, { gull: -1 });
    seaside(this, { kind: 'wheel', sun: -1, boats: 1 });
    const my = CAGE_Y + 0.34, mz = TOP.z - 0.035;
    for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9, len = i % 2 ? 0.1 : 0.15; k.box(0.022, len, 0.015, [Math.cos(a) * (0.06 + len / 2), my + Math.sin(a) * (0.06 + len / 2), mz], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    k.cyl(0.06, 0.06, 0.02, [0, my, mz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 16, ground: false });
    k.cyl(0.035, 0.035, 0.024, [0, my, mz + 0.002], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 14, glow: true, ground: false });
    const cz0 = LIP.z + 0.08;
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.sphere(0.012, [s * (HW + 0.033), LANE1.y + 0.12 + i * (CAGE_Y - LANE1.y - 0.1) / 4, cz0 + 0.13], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 5 });
    // the front panel under the apron: a dark plaque with the ring colours, brass corners
    k.box(LW + 0.06, 0.34, 0.012, [0, 0.4, Z0 + 0.006], p.trim, { ground: false });
    k.box(LW - 0.04, 0.24, 0.012, [0, 0.4, Z0 + 0.012], p.dark, { ground: false });
    [p.cloth1, p.green, p.blue, p.red, p.gold].forEach((c, i) => k.cyl(0.025, 0.025, 0.01, [-0.2 + i * 0.1, 0.4, Z0 + 0.02], c, { rot: [Math.PI / 2, 0, 0], seg: 12, ground: false }));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.box(0.04, 0.04, 0.016, [sx * (LW / 2 + 0.01), 0.4 + sy * 0.15, Z0 + 0.012], p.gold, { ground: false });
  }
  award(points, label, pos) { super.award(points, label, pos); if (pos) this.game.fx?.burst?.('sparkle', pos, null, 0.4); }

  // A ring wall on the target board: a circle of short boards (colliders only; drawn by a lathe).
  ridge(c, rr) {
    const n = Math.ceil(2 * Math.PI * rr / 0.022);
    for (let j = 0; j < n; j++) {
      const a = (j + 0.5) / n * Math.PI * 2;
      const w = c.clone().add(new V3(Math.cos(a) * rr, 0, 0)).addScaledVector(ES, Math.sin(a) * rr).addScaledVector(EN, RIDGE_H / 2);
      this.kit.colBox(RIDGE_T, RIDGE_H, 2 * Math.PI * rr / n * 1.15, w, boardQ(a), 'wood');
    }
  }
  // The lane body seen from the side: the profile extruded across the lane (drawing only).
  slab(pts, color) {
    const sh = new THREE.Shape();
    sh.moveTo(-pts[0].z, pts[0].y);
    for (const q of pts.slice(1)) sh.lineTo(-q.z, q.y);
    const base = Math.min(...pts.map(q => q.y)) - 0.06;
    sh.lineTo(-pts[pts.length - 1].z, base); sh.lineTo(-pts[0].z, base);
    const g = new THREE.ExtrudeGeometry(sh, { depth: LW, bevelEnabled: false, steps: 1 });
    this.kit.add(g, [-HW, 0, 0], color, { rot: [0, Math.PI / 2, 0] });
  }
  // A smooth surface collider through the side profile: one trimesh with Rapier's internal-edge fix. The shared kit
  // makes trimeshes without that flag, and a rolling ball kicks up off every joint between boxes; this keeps it glassy.
  smoothSurface(pts, x0, x1, mat = 'board', friction = null) {
    const verts = [], idx = [];
    for (const q of pts) for (const x of [x0, x1]) verts.push(new V3(x, q.y, q.z));
    for (let i = 0; i < pts.length - 1; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    return this.meshCollider(verts, idx, mat, friction);
  }
  // a wall in the plane x = x through rows [z, yBottom, yTop], facing the lane (side -1 left, +1 right)
  smoothWall(rows, x, side, mat) {
    const verts = [], idx = [];
    for (const [z, y0, y1] of rows) verts.push(new V3(x, y0, z), new V3(x, y1, z));
    for (let i = 0; i < rows.length - 1; i++) { const a = 2 * i; if (side > 0) idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); else idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    return this.meshCollider(verts, idx, mat);
  }
  meshCollider(local, idx, mat, friction = null) {
    this.root.updateMatrixWorld(true);
    const m = this.root.matrixWorld, verts = [];
    for (const q of local) { const v = q.clone().applyMatrix4(m); verts.push(v.x, v.y, v.z); }
    const M = MATERIALS[mat], ph = this.game.phys;
    const desc = RAPIER.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(idx), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES)
      .setFriction(friction ?? M.friction).setRestitution(M.restitution).setCollisionGroups(GROUP_STATIC)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(2);
    if (friction != null) desc.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);   // a waxed lane: slick under any ball
    const col = ph.world.createCollider(desc);
    ph.info.set(col.handle, { mat: M, matName: mat, owner: this, tag: null, collider: col });
    return col;
  }

  makeItem(i) {
    const it = this.ball(R, 0.3, i % 3 === 2 ? this.pal.red : this.pal.ball, { look: 'gloss', angDamp: 0.02, linDamp: 0.02 });
    // a dead-ish ball: it barely bounces off anything (Min rule), so it rides the hop and drops where it lands
    for (const c of it.body.userData.cols) { c.setRestitution(0.12); c.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min); }
    return it;
  }

  // A skee ball leaves the fingers already rolling (a controller can't feel that), so it gets the topspin of a real roll.
  onThrow(it) {
    const v = it.body.linvel(), up = new V3(0, 1, 0), vel = new V3(v.x, v.y, v.z);
    const w = new V3().crossVectors(up, vel.addScaledVector(up, -vel.dot(up))).multiplyScalar(1 / R);
    it.body.setAngvel({ x: w.x, y: w.y, z: w.z }, true);
  }

  setup() {
    this.native = 0; this.parked = 0; this.byRing = {};
    for (const it of this.items) { it.skee = undefined; it.slow = 0; it.sink = null; }
    this.detail = 'Skee score 0';
  }

  // where a ball is in the target's own frame: u across, s up the board, n above it
  boardCoords(item) {
    const l = this.kit.toLocal(item.position).sub(B0);
    return { u: l.x, s: l.dot(ES), n: l.dot(EN), l: l.add(B0) };
  }
  localVel(it) {
    const v = it.body.linvel(), q = this.kit.quatWorld([0, 0, 0]).invert();
    return new V3(v.x, v.y, v.z).applyQuaternion(q);
  }
  ringValue(u, s) {
    for (const c of this.layout.cups) if (Math.hypot(u - c * POCKET.x, s - POCKET.s) < POCKET.in) return 100;
    const rho = Math.hypot(u - this.ringU(), s - SC);
    for (let i = 0; i < RINGS.length; i++) if (rho < RINGS[i]) return VALUES[i];
    return 10;
  }

  // Sliding Rings: move the ring piece (also while nobody is playing, so you can watch it before your turn)
  slide() {
    if (!this.slider) return;
    const p = this.kit.toWorld(boardPt(this.ringU(), SC, 0));
    this.slider.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
  }
  idleTick() { this.slide(); }

  tick(dt) {
    this.slide();
    if (this.state !== 'play' && this.state !== 'wrap') return;
    for (const it of this.items) {
      if (it.sink) { this.sinkStep(it, dt); continue; }
      if (it.state !== 'flying' || it.skee !== undefined || !it.counted) continue;
      const { u, s, n, l } = this.boardCoords(it);
      const v = this.localVel(it);
      let val = null;
      // it drops into whatever channel it first lands in (touching the board itself, not a rim)
      if (Math.abs(u) < HW && s > 0 && s < SB && n < R + (Math.hypot(u - this.ringU(), s - SC) < RINGS[3] + 0.01 || Math.abs(u) > POCKET.x - POCKET.r - 0.01 ? RIDGE_H + 0.004 : 0.006)) val = this.ringValue(u, s);
      // perched on a rim and stopped: it falls into the channel under it
      it.slow = Math.hypot(v.x, v.y, v.z) < 0.2 ? (it.slow || 0) + dt : 0;
      if (val === null && it.slow > 0.3 && Math.abs(u) < HW && s > 0 && s < SB && n < R + RIDGE_H + 0.01) val = this.ringValue(u, s);
      // in the trough between the hop and the board: the 10
      if (val === null && l.y < B0.y - 0.015 && l.z < LIP.z + 0.01 && l.z > B0.z - 0.03 && Math.abs(l.x) < HW + 0.01) val = 10;
      // didn't clear the hop and rolled back to the front: a gutter ball
      if (val === null && l.z > SLOPE0.z && v.z > 0.05 && l.y < Y0 + 0.1) val = 0;
      if (val === null && it.slow > 0.6 && l.z > LIP.z + 0.02) val = 0;
      if (l.y < 0.3 || Math.abs(l.x) > 1.2 || l.z > 1.5 || l.z < TOP.z - 0.5) val = 0;
      if (val !== null) this.score(it, val);
    }
  }

  score(it, val) {
    it.skee = val;
    const at = this.kit.toLocal(it.position);
    const pos = this.kit.toWorld([at.x, at.y + 0.18, at.z]);
    // the ball sinks into its hole, then comes back on the rack beside you
    it.body.setBodyType(2, true);
    it._groups(GROUP_HELD);
    it.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    it.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    const inTrough = at.z < LIP.z + 0.01 && at.z > B0.z - 0.03 && at.y < B0.y;
    const down = val === 0 || inTrough ? new V3(0, -1, 0) : EN.clone().negate();
    it.sink = { t: 0, from: at.clone(), down, slot: this.parked++ };
    if (!val) {
      this.game.audio?.play('nope', { pos });
      this.game.fx?.say?.(['Roll it a bit harder!', 'It needs more speed to hop!', 'So close, more speed!'][it.sink.slot % 3], pos);
      this.updateDetail();
      return;
    }
    this.game.audio?.play(val >= 50 ? 'ding' : 'thunk', { pos, strength: 0.4 + val / 200 });
    this.native += val;
    this.byRing[val] = (this.byRing[val] || 0) + 1;
    const gain = FAIR(val);
    const label = val === 100 ? 'corner 100!' : val === 50 ? 'the 50!' : `${val} ring`;
    if (gain > 0) this.award(gain, label, pos); else this.game.fx?.popup?.(label, pos, this.player);
    if (val === 100) this.game.fx?.burst?.('confetti', pos, this.pal.gold);
    if (this.native >= ACE_SCORE && !this.ace) this.makeAce(this.kit.toWorld([0, CAGE_Y + 0.3, TOP.z + 0.2]));
    this.updateDetail();
  }

  // drop out of sight into the hole (0.15 s), then appear on the ball return
  sinkStep(it, dt) {
    const sk = it.sink;
    sk.t += dt;
    if (sk.t < 0.15) {
      const p = this.kit.toWorld(sk.from.clone().addScaledVector(sk.down, sk.t / 0.15 * R * 2.2));
      it.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
      return;
    }
    const p = this.kit.toWorld(RACK(sk.slot));
    it.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
    it.obj.position.copy(p);
    it.sink = null;
  }

  updateDetail() {
    const left = this.items.filter(i => i.state === 'rest' || i.state === 'held' || i.state === 'fetch').length;
    this.detail = `Skee score ${this.native}${!left && this.native >= ACE_SCORE ? ' (top tier!)' : ''}`;
  }

  // a ball that came to rest somewhere unexpected still gets judged
  afterThrow(item) {
    if (item.skee === undefined) {
      const { u, s, n } = this.boardCoords(item);
      this.score(item, Math.abs(u) < HW && s > 0 && s < SB && n < R + RIDGE_H + 0.02 ? this.ringValue(u, s) : 0);
    }
    this.updateDetail();
  }

  aimTargets() { return [this.kit.toWorld(boardPt(this.ringU(), SC, R))]; }

  // A person bowls it underhand: hand low in front, swing back, roll it forward onto the apron. Most aim up the middle
  // of the rings for the 50; good players sometimes run one hard up a rail for a corner 100.
  async bot(d, skill, rnd) {
    const side = this.side === -1 ? 'left' : 'right', cups = this.layout.cups;
    while (this.state === 'play' && this.left > 0) {
      // kids mostly roll for the rings; casual players try the rails a lot; good players pick their moments
      const railP = skill < 0.4 ? 0.1 : skill < 0.8 ? 0.4 : 0.2;
      const rail = rnd() < railP ? cups[Math.floor(rnd() * cups.length)] : 0;
      await this.botRoll(d, side, rail, skill, rnd);
      // watch it go: the next ball comes out once this one has dropped in
      let t = 0;
      while (this.state === 'play' && this.items.some(i => i.state === 'flying' && i.skee === undefined) && t < 4) { await d.wait(side, 0.1); t += 0.1; }
    }
  }
  async botRoll(d, side, rail, skill, rnd) {
    const it = this.items.find(i => i.state === 'rest');
    if (!it) return;
    let x = rail ? rail * (HW - R - 0.003) : this.layout.ringU;
    await d.grab(side, it, this.kit.toWorld([x, 0.86, this.line - 0.32]));
    if (!rail && this.layout.slide) {
      // the rings are moving: step the hand across to where they'll be when the ball lands (about 1.6 s from now).
      // How well someone leads a moving target is the skill here: a kid rolls at where it is now.
      const now = this.game.phys.time, ahead = this.ringU(now + 1.6) - this.ringU(now);
      x = this.ringU(now) + ahead * Math.min(1, skill * 1.05);
      await d.move(side, this.kit.toWorld([x, 0.86, this.line - 0.32]), 0.15);
    }
    const speed = rail ? SkeeRoll.V100 : SkeeRoll.V50;
    // Speed is the hard part of an underhand roll: people misjudge distance more than direction in VR, and the headset
    // tracks a low swing less well. So everyone, even a good player, gets a little extra speed wobble (3.5%).
    const v = this.kit.toWorld([0, -0.25, -speed]).sub(this.kit.toWorld([0, 0, 0])).multiplyScalar(1 + gauss(rnd) * 0.035);
    await d.throwVel(side, botNoise(v, skill, rnd), { dur: 0.32, late: 0.012 });
    await d.move(side, this.kit.toWorld([0.25 * (this.side || 1), 1.0, this.line]), 0.2);
  }
}
SkeeRoll.V50 = 3.42;     // release speeds (m/s) a good player uses (tuned with tests/sim.mjs)
SkeeRoll.V100 = 4.9;

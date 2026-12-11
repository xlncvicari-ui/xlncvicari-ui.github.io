// PUTTING GREEN: a long, softly shaped practice green with three cups and a painted lag ring. Take the putter from its
// rack and roll four putts from the spot at your feet, one target each, shown by a little lantern: a short cup, a lag
// to the ring, a cup with a break, and last the long putt to the gold cup.
// Real-life trick: on a green the pace decides the line. A ball dies the most where it is slowest, so the slope bends it
// most near the hole: aim above the hole on a side slope and let it fall in. A putt that would roll about 30-40 cm past
// the hole is the right pace: firmer lips out, softer never gets there. A ball that crosses the cup drops only if it
// falls about its own radius before it reaches the far rim (golfball.js has the physics).
// The putter is two-faced (legal in mini golf, and fair for left- and right-handers): either face strikes.
// Points (a putt each): the short cup 16 holed (7 inside 45 cm, 3 inside 90 cm); the lag ring 20 in the middle disc,
// 12 in the ring, 6 near it; the breaking cup 26 holed (11, 5); the long gold putt 22 / 12 / 6 for close (45/90/140 cm).
// ACE: hole the long gold putt.
// Layouts: Gentle Slope (one even tilt: a steady break), The Ridge (a ridge runs across the green: putts climb and
// fall over it), Crown and Hollow (a crown in the middle sends putts away; the gold cup sits in a shallow saucer
// at the back).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { Booth } from './base.js';
import { Green, Ball, BALL_R, CUP_R, SMASH, planPutt, headTouch, surfaceGeometry, clubQuat } from '../game/golfball.js';
import { ballMaterial } from '../game/skins.js';

const STAND = 0.75;                       // where you stand (every line): the ball spot is in front of your feet
const SPOT = [0, 0.2];                    // where each putt starts
const G0 = 0.1;                           // the green's lowest level (the deck under it is 0..0.1)
const HW = 1.05, Z_NEAR = 0.5, Z_FAR = -6.6;
const L0 = 0.8;                           // the putter, grip to head (scaled to your height each turn)
const HN = 0.018, HU = 0.055, HS = 0.016; // head half sizes: face to face, toe to heel, sole to top
const V_MIN = 0.1;                        // slower than this off the face is a touch, not a putt
const SPEC = {
  cup: [16, 7, 3], ring: [20, 12, 6], brk: [26, 11, 5], gold: [100, 22, 12, 6],
};
const LAYOUTS = [
  { name: 'Gentle Slope', terms: [{ plane: [0.011, 0], at: [-HW, 0] }, { plane: [0, -0.007], at: [0, Z_NEAR] }, { bump: [-0.05, -5.7], r: 0.65, h: 0.03 }],
    putts: [{ k: 'cup', x: 0.32, z: -1.45 }, { k: 'ring', x: -0.42, z: -3.6 }, { k: 'brk', x: 0.55, z: -3.0 }, { k: 'gold', x: -0.55, z: -6.05 }] },
  { name: 'The Ridge', terms: [{ ridge: [-HW - 0.2, -2.1, HW + 0.2, -2.9], w: 0.75, h: 0.05 }, { plane: [-0.009, 0], at: [HW, 0] }],
    putts: [{ k: 'cup', x: -0.4, z: -1.3 }, { k: 'ring', x: 0.45, z: -4.1 }, { k: 'brk', x: 0.6, z: -1.75 }, { k: 'gold', x: -0.4, z: -5.6 }] },
  { name: 'Crown and Hollow', terms: [{ bump: [-0.35, -2.2], r: 0.6, h: 0.035 }, { bump: [0.45, -6.1], r: 0.45, h: -0.006 }, { plane: [0, -0.004], at: [0, Z_NEAR] }, { plane: [-0.005, 0], at: [HW, 0] }],
    putts: [{ k: 'cup', x: 0.5, z: -1.5 }, { k: 'ring', x: -0.55, z: -3.5 }, { k: 'brk', x: 0.5, z: -3.3 }, { k: 'gold', x: 0.45, z: -6.1 }] },
];
// scripted players by skill (0.25 / 0.6 / 0.95): pace error (fraction), line error (rad), how much of the break they read
const BOT = { pace: [0.12, 0.06, 0.035], line: [0.03, 0.014, 0.008], read: [0.5, 0.85, 0.97] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };

export default class PuttingGreen extends Booth {
  static info = {
    id: 'putting', name: 'Putting Green', icon: 'golf',
    how: 'Take the putter. Four putts, one target each: read the slope, judge the pace.', ace: 'Hole the long gold putt',
    items: 1, shell: { w: 2.8, d: 7.3, walls: false, back: false, roof: false, counter: false, floor: false },
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name), wrap: 1.2,
    tray: 'side',                     // the rack stands beside you: the middle is where the ball sits
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.qW = this.kit.quatWorld([0, 0, 0]); this.qL = this.qW.clone().invert();
    this.root.updateMatrixWorld(true); this.inv = this.root.matrixWorld.clone().invert();
    const area = [[-HW, Z_NEAR], [HW, Z_NEAR], [HW, Z_FAR], [-HW, Z_FAR]];
    const cups = L.putts.filter(q => q.k !== 'ring').map(q => ({ x: q.x, z: q.z, k: q.k }));
    this.green = new Green({ base: G0, terms: L.terms, area, cups, bounce: 0.55 });
    const lo = this._lowest(area);
    this.green.base = G0 + 0.012 - lo;       // the lowest point of the shaping sits just above the deck
    // ---- the deck, the green, its wooden edge
    k.box(2 * HW + 0.5, 0.1, Z_NEAR - Z_FAR + 1.0, [0, 0.05, (Z_NEAR + Z_FAR) / 2 + 0.25], p.deck, { collide: true, mat: 'wood', shade: 0.05 });
    k.colBox(2 * HW, 0.06, Z_NEAR - Z_FAR, [0, G0 + 0.02, (Z_NEAR + Z_FAR) / 2], null, 'felt');
    const gc = new THREE.Color(p.green).lerp(new THREE.Color(0x3f8f4a), 0.35), gc2 = gc.clone().multiplyScalar(0.93);
    k.parts.push(surfaceGeometry(this.green, area, { cell: 0.2, color: (x, z) => (Math.floor((Z_NEAR - z) / 0.6) % 2 ? gc2 : gc).getHex() }));
    const railH = 0.075;
    for (const s of [-1, 1]) {
      k.box(0.07, railH + 0.06, Z_NEAR - Z_FAR + 0.14, [s * (HW + 0.035), G0 + railH / 2 - 0.01, (Z_NEAR + Z_FAR) / 2], p.wood, { shade: 0.1 });
      k.box(0.09, 0.015, Z_NEAR - Z_FAR + 0.16, [s * (HW + 0.035), G0 + railH + 0.02, (Z_NEAR + Z_FAR) / 2], p.trim);
    }
    k.box(2 * HW + 0.14, railH + 0.06, 0.07, [0, G0 + railH / 2 - 0.01, Z_FAR - 0.035], p.wood, { shade: 0.1 });
    k.box(2 * HW + 0.16, 0.015, 0.09, [0, G0 + railH + 0.02, Z_FAR - 0.035], p.trim);
    k.box(2 * HW + 0.14, 0.04, 0.05, [0, G0 + 0.0, Z_NEAR + 0.025], p.trim);
    // the spot: a little cream disc
    k.cyl(0.05, 0.05, 0.004, [SPOT[0], this.green.y(...SPOT) + 0.002, SPOT[1]], p.cream, { seg: 16, ground: false });
    // ---- cups: a dark hole with a pale liner rim (gold for the gold cup), and the lag ring
    this.marks = [];
    for (const q of L.putts) {
      const y = this.green.y(q.x, q.z);
      if (q.k === 'ring') {
        k.torus(0.45, 0.008, [q.x, y + 0.003, q.z], p.white, { rot: [Math.PI / 2, 0, 0], seg: 40, tseg: 4, ground: false });
        k.cyl(0.15, 0.15, 0.004, [q.x, y + 0.002, q.z], p.cream, { seg: 24, ground: false });
      } else {
        k.cyl(CUP_R, CUP_R, 0.004, [q.x, y + 0.0015, q.z], 0x1d2420, { seg: 20, ground: false });
        k.torus(CUP_R + 0.004, 0.004, [q.x, y + 0.002, q.z], q.k === 'gold' ? p.gold : p.white, { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 4, ground: false });
      }
    }
    // lamp posts at the far corners, a low hedge of flowers outside the rails
    for (const s of [-1, 1]) {
      const x = s * (HW + 0.3), z = Z_FAR + 0.2;
      k.cyl(0.035, 0.04, 1.9, [x, 0.95, z], p.post, { seg: 8 });
      k.cyl(0.08, 0.09, 0.2, [x, 1.95, z], p.bulb, { glow: true, seg: 10 });
      k.cone(0.12, 0.12, [x, 2.11, z], p.cloth1, { seg: 10 });
      for (let i = 0; i < 9; i++) k.sphere(0.04, [s * (HW + 0.15), 0.16, -0.2 - i * 0.72], [p.pink, p.yellow, p.white][i % 3], { seg: 6 });
    }
    // ---- the target lantern (a small paper lantern that floats over this putt's target) and the ball
    const mat = this.game.material(0, 'vertex');
    this.lantern = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.055, 0.055, 0.12, 12), color: p.bulb, glow: true },
      { geom: new THREE.CylinderGeometry(0.035, 0.055, 0.02, 12), color: p.cloth1, pos: [0, 0.07, 0] },
      { geom: new THREE.CylinderGeometry(0.055, 0.035, 0.02, 12), color: p.cloth1, pos: [0, -0.07, 0] },
      { geom: new THREE.CylinderGeometry(0.003, 0.003, 0.3, 4), color: p.dark, pos: [0, 0.23, 0] },
    ]), mat);
    this.root.add(this.lantern);
    this.ballMat0 = this.game.material(p.ball || 0xffffff, 'gloss');
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 16, 12), this.ballMat0);
    this.root.add(this.ballMesh);
    this.ball = new Ball(this.green).place(...SPOT);
    this.prevHead = null; this.phase = 'ready'; this.i = 0;
    this._drawBall();
    this.onStep((dt, t) => this._step(dt, t));
    this.buildClubhouse();
  }

  // ---- round six (looks only, no colliders): a seaside clubhouse past the green (a porch with columns, striped
  // awnings, lit windows, a flag on the roof), a sand bunker with a rake, palms, the sea; a white bulb arch over the
  // green with a pennant sign; brass studs on the rails and little tee-marker balls
  buildClubhouse() {
    const k = this.kit, p = this.pal, C = c => new THREE.Color(c), tint = (c, i) => C(c).multiplyScalar(0.9 + (Math.abs(Math.round(i * 37)) % 10) / 70);
    const z0 = Z_FAR - 0.45;
    k.box(4.0, 0.03, 3.4, [0, 0.085, z0 - 1.5], C(p.green).multiplyScalar(0.86), { shade: 0.04 });
    // a sand bunker with a lip and a rake, off to the left
    k.sphere(0.6, [-1.2, 0.05, z0 - 0.4], p.sand, { scale: [1.4, 0.1, 0.9], seg: 18, shade: 0 });
    k.torus(0.6, 0.04, [-1.2, 0.1, z0 - 0.4], C(p.green).multiplyScalar(0.8), { rot: [Math.PI / 2, 0, 0], scale: [1.4, 0.9, 1], seg: 28, tseg: 4 });
    for (let i = -3; i <= 3; i++) k.box(1.2 - Math.abs(i) * 0.12, 0.004, 0.008, [-1.2, 0.112, z0 - 0.4 + i * 0.09], C(p.sand).multiplyScalar(0.9), { ground: false });
    k.box(0.02, 0.02, 0.9, [-0.85, 0.13, z0 - 0.15], p.wood, { rot: [0.05, 0.6, 0] });
    k.box(0.3, 0.03, 0.03, [-1.1, 0.14, z0 + 0.2], p.dark, { rot: [0, 0.6, 0] });
    // the clubhouse: a raised porch, white columns, a blue-trimmed facade with glowing windows, striped awnings, a roof
    const cz = z0 - 1.6, cw = 3.0, ch = 1.5, py = 0.3;
    k.box(cw + 0.4, py, 1.0, [0, py / 2, cz + 0.3], p.deck);
    for (let i = 0; i < 3; i++) k.box(0.9, 0.08, 0.18, [0, py - 0.04 - i * 0.09, cz + 0.85 + i * 0.16], tint(p.wood, i));
    k.box(cw, ch, 0.12, [0, py + ch / 2, cz - 0.15], p.white, { shade: 0.12 });
    for (let i = 0; i < 6; i++) k.box(cw, 0.015, 0.01, [0, py + 0.15 + i * 0.24, cz - 0.085], C(p.white).multiplyScalar(0.9));
    for (const x of [-1.05, -0.35, 0.35, 1.05]) {
      const door = Math.abs(x) < 0.5 && x < 0;
      k.box(0.42, door ? 0.9 : 0.55, 0.02, [x, py + (door ? 0.45 : 0.75), cz - 0.08], door ? C(p.trim).multiplyScalar(0.8) : p.bulb2, { glow: !door });
      k.box(0.5, 0.05, 0.04, [x, py + (door ? 0.93 : 1.06), cz - 0.07], p.trim);
      if (!door) { k.box(0.02, 0.55, 0.03, [x, py + 0.75, cz - 0.06], p.trim); k.box(0.42, 0.02, 0.03, [x, py + 0.75, cz - 0.06], p.trim); }
      for (let j = 0; j < 4; j++) k.box(0.13, 0.015, 0.2, [x - 0.18 + j * 0.12, py + 1.2, cz + 0.02], j % 2 ? p.cloth1 : p.cloth2, { rot: [0.5, 0, 0], ground: false });
    }
    for (let i = 0; i < 6; i++) { const x = -cw / 2 + 0.1 + i * (cw - 0.2) / 5; k.lathe([[0.06, 0], [0.05, 0.06], [0.04, 0.1], [0.038, ch - 0.1], [0.055, ch - 0.04], [0.06, ch]], [x, py, cz + 0.72], p.white, { seg: 10 }); }
    k.box(cw + 0.2, 0.1, 1.15, [0, py + ch + 0.05, cz + 0.25], p.trim);
    k.box(cw + 0.24, 0.03, 1.19, [0, py + ch + 0.11, cz + 0.25], p.gold);
    for (let j = 0; j < 4; j++) k.box(cw + 0.1 - j * 0.5, 0.14, 0.9 - j * 0.15, [0, py + ch + 0.19 + j * 0.13, cz - 0.1], tint(p.dark, j), {});
    k.box(0.5, 0.4, 0.4, [0, py + ch + 0.75, cz - 0.1], p.white);
    k.cone(0.4, 0.3, [0, py + ch + 1.1, cz - 0.1], p.red, { seg: 4, rot: [0, Math.PI / 4, 0] });
    k.cyl(0.012, 0.012, 0.7, [0, py + ch + 1.55, cz - 0.1], p.white, { seg: 6 });
    k.cone(0.12, 0.26, [0.13, py + ch + 1.78, cz - 0.1], p.red, { seg: 3, rot: [0, 0, -Math.PI / 2], scale: [1, 1, 0.12] });
    k.sphere(0.05, [-0.05, py + 0.75, cz + 0.6], p.bulb, { glow: true, seg: 8 });
    // palms either side of the clubhouse, the sea behind
    for (const s of [-1, 1]) {
      let x = s * 1.85, y = 0.1, lean = s * 0.12;
      for (let i = 0; i < 10; i++) { k.cyl(0.065 - i * 0.003, 0.075 - i * 0.003, 0.23, [x, y + 0.115, cz + 0.2], tint(p.wood, i + s), { rot: [0, 0, lean], seg: 7 }); x -= Math.sin(lean) * 0.21; y += Math.cos(lean) * 0.21; lean += s * 0.02; }
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + s; k.box(0.12, 0.012, 0.7, [x + Math.sin(a) * 0.3, y - 0.06, cz + 0.2 + Math.cos(a) * 0.3], tint(p.green, i), { rot: [0.45, a, 0], ground: false }); }
    }
    k.box(4.0, 0.02, 2.5, [0, 0.03, cz - 2.4], p.blue, { ground: false, shade: 0 });
    for (let i = 0; i < 6; i++) k.box(0.3 + (i % 3) * 0.12, 0.012, 0.03, [-1.7 + i * 0.68, 0.05, cz - 1.6 - (i % 3) * 0.6], p.white, { ground: false });
    // ---- a white bulb arch over the green, with a pennant sign: a flag in a cup
    const az = -1.7, ax = HW + 0.32, ah = 2.0;
    for (const s of [-1, 1]) {
      k.cyl(0.04, 0.05, ah, [s * ax, ah / 2, az], p.white, { seg: 10 });
      k.cyl(0.08, 0.09, 0.1, [s * ax, 0.05, az], p.trim, { seg: 10 });
      for (const y of [0.5, 1.2]) k.cyl(0.055, 0.055, 0.03, [s * ax, y, az], p.gold, { seg: 10 });
    }
    k.torus(ax, 0.035, [0, ah, az], p.white, { arc: Math.PI, seg: 28, tseg: 6 });
    k.torus(ax, 0.012, [0, ah, az + 0.035], p.trim, { arc: Math.PI, seg: 28, tseg: 4 });
    for (let i = 0; i <= 14; i++) { const a = Math.PI * i / 14; k.sphere(0.018, [Math.cos(a) * ax, ah + Math.sin(a) * ax, az + 0.05], i % 3 ? p.bulb : p.bulb2, { glow: true, seg: 6 }); }
    const sy = ah + ax * 0.5;
    k.cyl(0.28, 0.28, 0.04, [0, sy, az], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 24, ground: false });
    k.torus(0.28, 0.02, [0, sy, az], p.gold, { seg: 24, tseg: 4, ground: false });
    k.cyl(0.2, 0.2, 0.045, [0, sy, az + 0.003], p.green, { rot: [Math.PI / 2, 0, 0], seg: 24, ground: false });
    k.cyl(0.035, 0.035, 0.05, [0, sy - 0.12, az + 0.004], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 12, ground: false });
    k.box(0.012, 0.26, 0.012, [0, sy, az + 0.03], p.white);
    k.box(0.12, 0.07, 0.012, [0.065, sy + 0.09, az + 0.03], p.red);
    // ---- brass studs along the rail caps, and little tee-marker balls by the ball spot
    for (const s of [-1, 1]) for (let i = 0; i < 18; i++) k.sphere(0.007, [s * (HW + 0.035), G0 + 0.075 + 0.03, Z_NEAR - (i + 0.5) * (Z_NEAR - Z_FAR) / 18], p.gold, { seg: 4, ground: false });
    for (const s of [-1, 1]) { const y = this.green.y(s * 0.3, SPOT[1]); k.sphere(0.03, [s * 0.3, y + 0.03, SPOT[1]], s < 0 ? p.red : p.blue, { seg: 10, ground: false }); k.cyl(0.004, 0.004, 0.03, [s * 0.3, y + 0.008, SPOT[1]], p.white, { seg: 4 }); }
  }
  _lowest(area) {
    let lo = Infinity;
    for (let x = area[0][0]; x <= area[1][0] + 1e-6; x += 0.1) for (let z = Z_FAR; z <= Z_NEAR + 1e-6; z += 0.1) lo = Math.min(lo, this.green.h(x, z));
    return lo;
  }

  // ---- the putter rack (it replaces the round tray): a post with a cradle, beside where you stand
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal;
    k.cyl(0.02, 0.025, 1.0, [0, 0.5, 0], p.post, { seg: 8 });
    k.cyl(0.12, 0.14, 0.03, [0, 0.015, 0], p.trim, { seg: 14 });
    k.box(0.14, 0.03, 0.05, [0, 1.0, -0.03], p.wood);
    k.sphere(0.03, [0, 1.04, 0], p.gold, { seg: 8 });
    k.commit();
    return g;
  }
  slotPos() { return this.tray.localToWorld(new V3(0, 1.02, -0.07)); }
  restQuat() { return this.kit.quatWorld([-Math.PI / 2, 0, 0]); }   // hanging, head down

  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.016, 0.014, 0.26, 10), color: p.dark, pos: [0, 0, -0.08], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.006, 0.006, L0 - 0.2, 8), color: p.metal, pos: [0, 0, -0.2 - (L0 - 0.2) / 2 + 0.01], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(2 * HN, 2 * HU, 2 * HS), color: p.metal, pos: [0, 0, -L0] },
      { geom: new THREE.BoxGeometry(2 * HN + 0.002, 2 * HU - 0.02, 0.008), color: p.gold, pos: [0, 0, -L0] },
      { geom: new THREE.SphereGeometry(0.017, 8, 6), color: p.cloth1, pos: [0, 0, 0.05] },
      // round six: a wrapped leather grip, a brass ferrule, a hosel bend, a sight line and brass toe weights on the head
      ...[0, 1, 2, 3, 4, 5].map(j => ({ geom: new THREE.TorusGeometry(0.0158 - j * 0.0002, 0.0018, 3, 12), color: p.cream, pos: [0, 0, 0.03 - j * 0.038] })),
      { geom: new THREE.CylinderGeometry(0.009, 0.007, 0.03, 10), color: p.gold, pos: [0, 0, -0.225], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.0075, 0.009, 0.035, 8), color: p.metal, pos: [0, 0, -L0 + HS + 0.016], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(2 * HN + 0.001, 0.003, 0.003), color: p.white, pos: [0, HU * 0.35, -L0 + HS] },
      ...[-1, 1].map(s => ({ geom: new THREE.CylinderGeometry(0.007, 0.007, 2 * HN + 0.003, 10), color: p.gold, pos: [0, s * (HU - 0.009), -L0], rot: [0, 0, Math.PI / 2] })),
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.48, 1.0, STAND], [
      { type: 'capsule', r: 0.012, hh: (L0 - 0.1) / 2, pos: new V3(0, 0, -(L0 - 0.1) / 2) },
      { type: 'box', hx: HN, hy: HU, hz: HS, pos: new V3(0, 0, -L0) },
    ], { mat: 'metal', mass: 0.5 });
    this.putter = this.item(t, { kind: 'putter', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.12 });
    return this.putter;
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.i = 0; this.res = []; this.detail = ''; this.pts = 0;
    this.len = clamp(0.5 * (this.eye || 1.6) - 0.02, 0.5, 0.95);      // the putter fits the player
    this.putter.obj.scale.set(1, 1, this.len / L0);
    const m = ballMaterial(this.player?.look?.ball);
    this.ballMesh.material = m || this.ballMat0;
    this._ready();
  }
  get target() { return this.L.putts[Math.min(this.i, this.L.putts.length - 1)]; }
  _ready() {
    this.ball.place(...SPOT); this.phase = 'ready'; this.prevHead = null; this.spin = new Q();
    const q = this.target;
    this.lantern.position.set(q.x, this.green.y(q.x, q.z) + 0.55, q.z);
    this._drawBall();
  }

  // ------------------------------------------------------------------ 120 Hz: the putter and the ball
  headPose() {
    const b = this.putter.body, t = b.translation(), r = b.rotation();
    const q = this.qL.clone().multiply(new Q(r.x, r.y, r.z, r.w));
    const pos = new V3(t.x, t.y, t.z).applyMatrix4(this.inv);
    return { h: new V3(0, 0, -this.len).applyQuaternion(q).add(pos), n: new V3(1, 0, 0).applyQuaternion(q), u: new V3(0, 1, 0).applyQuaternion(q), s: new V3(0, 0, 1).applyQuaternion(q) };
  }
  _step(dt, t) {
    if (this.state !== 'play') { this.prevHead = null; return; }
    if (this.putter.state === 'held' && this.phase === 'ready') {
      const hp = this.headPose();
      if (this.prevHead) {
        const hit = headTouch(this.ball.pos(), BALL_R, this.prevHead, hp.h, hp.n, hp.u, hp.s, HN, HU, HS * (this.len / L0));
        if (hit) this._strike(hp, hp.h.clone().sub(this.prevHead).divideScalar(dt), hit);
      }
      this.prevHead = hp.h;
    } else this.prevHead = null;
    if (this.phase === 'rolling') {
      for (const e of this.ball.step(dt, t)) {
        const at = this.kit.toWorld(this.ball.pos());
        if (e.ev === 'wall') this.game.audio?.play('thunk', { pos: at, strength: clamp(e.v / 2, 0.15, 0.6) });
        else if (e.ev === 'lip') this.game.audio?.play('tick', { pos: at, strength: 0.5 });
        else if (e.ev === 'cup') this.game.audio?.play('drip', { pos: at, strength: 0.8 });
      }
      this.rollT += dt;
      if (this.rollT > 14 && this.ball.state === 'roll') { this.ball.vx = this.ball.vz = 0; this.ball.state = 'rest'; }
      if (this.ball.state !== 'roll') { this.phase = 'scored'; this._score(); }
    }
    this._drawBall(dt);
  }
  _strike(hp, vel, hit) {
    const side = Math.sign(hit.dn) || 1;
    const n = hp.n.clone().multiplyScalar(side); n.y = 0;
    if (n.lengthSq() < 0.25) return;           // the face is lying flat: a scoop, not a putt
    n.normalize();
    const vn = vel.x * n.x + vel.z * n.z;
    if (vn < V_MIN / SMASH) return;
    const path = new V3(vel.x, 0, vel.z).normalize();
    const dir = n.clone().multiplyScalar(0.85).addScaledVector(path, 0.15).normalize();
    const off = Math.max(0, Math.abs(hit.du) - 0.025);           // out on the toe or heel: less pace, a little twist
    const sp = Math.min(6, SMASH * vn * (1 - clamp(off * 6, 0, 0.4)));
    dir.applyAxisAngle(new V3(0, 1, 0), -Math.sign(hit.du) * off * 2);
    this.ball.hit(dir.x * sp, dir.z * sp);
    this.phase = 'rolling'; this.rollT = 0;
    this.log.push({ ev: 'putt', n: this.i + 1, v: +sp.toFixed(2), t: this.turnTime });
    this.game.audio?.play('tick', { pos: this.kit.toWorld(this.ball.pos()), strength: clamp(sp / 3, 0.25, 0.9) });
    this.putter.hand?.pulse(clamp(0.2 + sp / 6, 0.25, 0.7), 35);
  }
  _drawBall(dt = 0) {
    const b = this.ball, m = this.ballMesh;
    if (b.state === 'cup') m.position.set(b.x, this.green.y(b.x, b.z) - 0.03, b.z);
    else m.position.set(b.x, b.y, b.z);
    const s = b.speed;
    if (dt && s > 1e-4) { const ax = new V3(-b.vz, 0, b.vx).normalize(); m.quaternion.premultiply(new Q().setFromAxisAngle(ax, -s * dt / BALL_R)); }
    this.lantern.position.y = this.green.y(this.target.x, this.target.z) + 0.55 + Math.sin(this.game.phys.time * 1.4) * 0.02;
  }
  busy() { return this.phase === 'rolling'; }

  // ------------------------------------------------------------------ scoring
  _score() {
    const q = this.target, b = this.ball, sp = SPEC[q.k];
    const at = this.kit.toWorld([q.x, this.green.y(q.x, q.z) + 0.4, q.z]);
    const d = Math.hypot(b.x - q.x, b.z - q.z);
    let pts = 0, label = '', mark = '';
    if (q.k === 'ring') {
      if (d < 0.15) { pts = sp[0]; label = 'Bullseye!'; } else if (d < 0.45) { pts = sp[1]; label = 'In the ring'; } else if (d < 0.9) { pts = sp[2]; label = 'Close'; }
      mark = `${Math.round(d * 100)} cm`;
    } else if (b.state === 'cup' && b.cup.x === q.x && b.cup.z === q.z) {
      if (q.k === 'gold') { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.detail = 'Holed the long gold putt!'; this.clear(); this.res.push('gold!'); return; }
      pts = sp[0]; label = 'In the cup!'; mark = 'in';
    } else if (b.state === 'cup') { pts = 3; label = 'Wrong cup!'; mark = 'other cup'; }
    else {
      const o = q.k === 'gold' ? 1 : 0;
      if (d < 0.45) { pts = sp[1 + o]; label = 'Tap-in range'; } else if (d < 0.9) { pts = sp[2 + o]; label = 'Close'; } else if (o && d < 1.4) { pts = sp[3]; label = 'Not bad'; }
      mark = `${Math.round(d * 100)} cm`;
    }
    this.res.push(mark);
    this.detail = this.res.join(', ');
    if (pts) this.award(pts, label, at); else this.game.fx?.say?.(d > 1.2 ? (b.z < q.z ? 'Too firm!' : 'Too soft!') : 'Nearly!', at);
    this.i++;
    if (this.i >= this.L.putts.length) this.later(0.6, () => this.clear());
    else this.later(1.0, () => { if (this.state === 'play') this._ready(); });
  }

  aimTargets() { const q = this.target; return [this.kit.toWorld([q.x, this.green.y(q.x, q.z), q.z])]; }

  // ------------------------------------------------------------------ a scripted player
  // Takes the putter, and for each putt reads the green (a kid reads little of the break, a practised player nearly
  // all of it), picks a line and pace that would drop it (or stop in the ring), then strokes: back, and through the
  // ball with the face square to the line, the head speeding up into the ball.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd);
    const pace = bySkill(skill, BOT.pace), line = bySkill(skill, BOT.line), read = clamp(bySkill(skill, BOT.read), 0, 1);
    await d.grab(side, this.putter, this.kit.toWorld([0.25, 1.05, STAND - 0.1]));
    while (alive() && this.i < this.L.putts.length) {
      while (alive() && this.phase !== 'ready') await d.wait(side, 0.1);
      if (!alive()) break;
      await d.wait(side, 0.2 + rnd() * 0.3);
      const q = this.target, aim = q.k === 'ring' ? { x: q.x, z: q.z } : { x: q.x, z: q.z, cup: this.green.cups.find(c => c.x === q.x && c.z === q.z) };
      const plan = planPutt(this.green, this.ball.x, this.ball.z, aim, { slopeK: read, firm: 0.35 });
      const a = plan.heading + g() * line, sp = Math.max(0.2, plan.speed * (1 + g() * pace));
      await this.botStroke(d, side, a, sp);
      if (!alive()) break;
      await d.wait(side, 0.3);
    }
  }
  // Swing the head along heading a (booth-local, atan2(x, z)) so it meets the ball at head speed sp / SMASH.
  async botStroke(d, side, a, sp) {
    const dir = new V3(Math.sin(a), 0, Math.cos(a)), vh = sp / SMASH;
    const bp = this.ball.pos(), contact = bp.clone().addScaledVector(dir, -(BALL_R + HN + 0.001)); contact.y += 0.003;
    const dur = clamp(0.25 + vh * 0.25, 0.25, 0.6), back = vh * dur / 2, follow = 0.22;
    const q = this.qW.clone().multiply(clubQuat(dir, new V3(0, -1, 0)));
    const hand = h => this.kit.toWorld(h.clone().add(new V3(0, this.len, 0)));
    const start = contact.clone().addScaledVector(dir, -back);
    await d.move(side, hand(start.clone().add(new V3(0, 0.12, 0))), 0.45, q);
    await d.move(side, hand(start), 0.25, q);
    await d.wait(side, 0.15);
    const aa = Math.PI / 2 / dur, bb = Math.PI / 2 / follow;
    await d.custom(side, (h, t) => {
      let s;
      if (t <= dur) s = vh * (t / 2 - Math.sin(2 * aa * t) / (4 * aa));
      else { const u = Math.min(t - dur, follow); s = vh * (dur / 2 + u / 2 + Math.sin(2 * bb * u) / (4 * bb)); }
      h.pos.copy(hand(start.clone().addScaledVector(dir, s))); h.quat.copy(q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return t >= dur + follow;
    });
    await d.move(side, hand(contact.clone().addScaledVector(dir, back * 0.5 + 0.1).add(new V3(0, 0.2, 0))), 0.3, q);
  }
}

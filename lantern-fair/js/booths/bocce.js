// BOCCE GREEN: a little lawn court with low wooden boards. The small gold ball (the jack) sits out on the grass.
// Roll or toss four big balls underhand to finish as close to the jack as you can.
// Real-life trick: let the ball go low and smooth, close to the grass, and judge the weight (the speed), not the aim:
// the grass slows a rolling ball steadily, so it is all about how hard. A ball dropped from high thuds and loses pace
// where it lands. Balls can knock each other and the jack (bump the jack toward your other balls), and you can play
// off the side boards like the real game.
// Points (counted again after every ball, by the gap between ball and jack): within 10 cm 22, 25 cm 16, 45 cm 10,
// 90 cm 5. ACE: KISS THE JACK, a ball that comes to rest touching it.
// Layouts: Open Green (the jack out in the middle), The Hump (a gentle mound in the way bends and slows your roll:
// read the slope), Hay Gate (the jack waits behind two hay bales: roll it through the gap).
import { THREE, RAPIER, V3, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { THROW } from '../core/throw.js';
import { Booth, botNoise } from './base.js';

const G = 0.14;                                  // top of the turf (the deck is 0.10)
const CW = 1.6, HCW = CW / 2;                    // court width inside the boards
const Z0 = 0.15, ZB = -5.3;                      // near edge of the turf, inside face of the end board
const BOARD_H = 0.12;
const RB = 0.054, MB = 0.9;                      // a bocce ball (real 107 mm, 920 g)
const RJ = 0.022, MJ = 0.1;                      // the jack
const ROLL = 0.62;                               // how fast the grass slows a rolling ball (m/s^2)
const ROLL_J = 1.0;                               // ...and the little jack, which sits down in the grass a little more
const LAND = 0.07;                               // pace lost on landing, per m/s of drop speed (a thud on the turf)
const GRAV = 9.81;
const BANDS = [[0.1, 22, 'right there!'], [0.25, 16, 'close!'], [0.45, 10, 'in the circle'], [0.9, 5, 'on the green']];
const _p = new V3();
const KISS = 0.016;                              // a ball this close to the jack is touching it (the ACE)

const LAYOUTS = [
  { name: 'Open Green', jack: [0, -3.85] },
  { name: 'The Hump', jack: [0.28, -4.1], hump: { x: 0.08, z: -2.2, h: 0.055, R: 5.0 } },
  { name: 'Hay Gate', jack: [0, -3.55], gate: { z: -2.85, gap: 0.34, d: 0.32, h: 0.2 } },
];

export default class BocceGreen extends Booth {
  static info = {
    id: 'bocce', name: 'Bocce Green', icon: 'bocce',
    how: 'Roll the big balls underhand. Finish closest to the little jack.', ace: 'Kiss the jack: a ball that stops touching it',
    items: 4, shell: { lane: true, w: 2.2, d: 5.9, counter: false },
    lines: { junior: 0.35, regular: 0.6, pro: 0.85 },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
    settleMax: 9, wrap: 1.1,
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.qW = this.kit.quatWorld([0, 0, 0]); this.qL = this.qW.clone().invert();   // booth turn, for velocities
    const len = Z0 - ZB, mid = (Z0 + ZB) / 2;
    // ---- the turf: one smooth collider, painted in mown stripes
    const turf = k.colBox(CW, 0.04, len, [0, G - 0.02, mid], null, 'ground');
    turf.setRestitution(0); turf.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min);
    const gc = new THREE.Color(p.green);
    for (let i = 0; i < 10; i++) k.box(CW, 0.04, len / 10 * 1.001, [0, G - 0.02, Z0 - len / 10 * (i + 0.5)], gc.clone().multiplyScalar(i % 2 ? 0.9 : 1.0), { shade: 0.04 });
    // ---- low boards round three sides (play off them), with a painted cap and little lamps
    for (const s of [-1, 1]) {
      k.box(0.06, BOARD_H + 0.04, len + 0.12, [s * (HCW + 0.03), G + BOARD_H / 2 - 0.02, mid - 0.03], p.wood, { collide: true, mat: 'board' });
      k.box(0.07, 0.015, len + 0.12, [s * (HCW + 0.03), G + BOARD_H + 0.006, mid - 0.03], p.trim);
    }
    k.box(CW + 0.18, BOARD_H + 0.06, 0.08, [0, G + BOARD_H / 2 - 0.01, ZB - 0.04], p.wood, { collide: true, mat: 'board' });
    k.box(CW + 0.2, 0.015, 0.09, [0, G + BOARD_H + 0.025, ZB - 0.04], p.trim);
    k.stripes(CW, 0.08, 0.01, 8, [0, G + 0.06, ZB + 0.006], [p.cloth1, p.cloth2]);
    // a toe board at the near edge and a chalk foul line
    k.box(CW + 0.18, 0.05, 0.05, [0, 0.125, Z0 + 0.025], p.trim);
    k.box(CW - 0.1, 0.002, 0.025, [0, G + 0.001, -0.25], p.white);
    // corner lanterns on posts, strings of bulbs from post to post
    const posts = [[-1, Z0 + 0.1], [1, Z0 + 0.1], [-1, ZB - 0.15], [1, ZB - 0.15]];
    for (const [s, z] of posts) {
      const x = s * (HCW + 0.22);
      k.cyl(0.035, 0.04, 1.9, [x, 0.95, z], p.post, { seg: 8 });
      k.box(0.13, 0.17, 0.13, [x, 1.95, z], p.trim);
      k.sphere(0.055, [x, 1.95, z], p.bulb, { glow: true, seg: 10 });
      k.cone(0.11, 0.11, [x, 2.09, z], p.cloth1, { seg: 4 });
    }
    for (const s of [-1, 1]) {
      const x = s * (HCW + 0.22), n = 14;
      for (let i = 1; i < n; i++) {
        const t = i / n, z = (Z0 + 0.1) + (ZB - 0.15 - Z0 - 0.1) * t, y = 1.85 - Math.sin(t * Math.PI) * 0.25;
        k.sphere(0.018, [x, y, z], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
      }
    }
    // flower boxes along the outside of the boards
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const z = -0.6 - i * 1.35, x = s * (HCW + 0.17);
      k.box(0.14, 0.12, 0.5, [x, 0.16, z], p.wood);
      for (let j = 0; j < 4; j++) k.sphere(0.035, [x + (j % 2 ? 0.02 : -0.02), 0.25, z - 0.18 + j * 0.12], [p.pink, p.yellow, p.white, p.purple][(i + j) % 4], { seg: 6 });
    }
    // ---- layout pieces
    if (L.hump) {
      const hp = L.hump, cy = G - (hp.R - hp.h), th = Math.acos((hp.R - hp.h) / hp.R);
      this.hc = new V3(hp.x, cy, hp.z);
      this.hrim = Math.sqrt(hp.R * hp.R - (hp.R - hp.h) ** 2);
      const cap = new THREE.SphereGeometry(hp.R, 72, 10, 0, Math.PI * 2, 0, th);
      k.add(cap, [hp.x, cy, hp.z], gc.clone().multiplyScalar(1.06), { shade: 0.0, ground: false });
      const mound = k.colBall(hp.R, [hp.x, cy, hp.z], 'ground');
      mound.setRestitution(0); mound.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min);
      // a ring of little daisies round the foot of the mound, so you can see its size
      for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; k.sphere(0.012, [hp.x + Math.cos(a) * this.hrim, G + 0.01, hp.z + Math.sin(a) * this.hrim], i % 2 ? p.white : p.yellow, { seg: 5 }); }
    }
    if (L.gate) {
      const gt = L.gate;
      // two bales each side, wall to wall, leaving one gap in the middle
      const w = HCW - gt.gap / 2;
      for (const s of [-1, 1]) {
        const x = s * (gt.gap / 2 + w / 2);
        k.colBox(w, gt.h, gt.d, [x, G + gt.h / 2, gt.z], null, 'cloth');
        for (const j of [0, 1]) {
          const bx = s * (gt.gap / 2 + w / 4 + j * w / 2);
          k.box(w / 2 - 0.01, gt.h, gt.d, [bx, G + gt.h / 2, gt.z], p.yellow);
          for (const o of [-0.08, 0.08]) k.box(0.018, gt.h + 0.004, gt.d + 0.004, [bx + o, G + gt.h / 2, gt.z], p.wood);
          k.box(w / 2 - 0.02, 0.025, gt.d * 0.6, [bx, G + gt.h + 0.01, gt.z], p.cream);
        }
      }
      // a little arch of bulbs over the gap
      for (let i = 0; i <= 6; i++) { const a = Math.PI * i / 6; k.sphere(0.016, [Math.cos(a) * (gt.gap / 2 + 0.05), G + gt.h + 0.05 + Math.sin(a) * 0.18, gt.z], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 }); }
      for (const s of [-1, 1]) k.cyl(0.008, 0.008, 0.08, [s * (gt.gap / 2 + 0.05), G + gt.h + 0.04, gt.z], p.post, { seg: 5 });
    }
    // ---- the jack: a little gold ball, a target the base resets each turn
    const [jx, jz] = L.jack;
    const jgeo = merged([
      { geom: new THREE.SphereGeometry(RJ, 18, 12), color: p.gold },
      { geom: new THREE.TorusGeometry(RJ * 1.002, 0.003, 4, 18), color: p.white, rot: [Math.PI / 2, 0, 0] },
    ]);
    this.jack = this.kit.thing(jgeo, this.game.material(0, 'vertex'), [jx, this.surf(jx, jz).y + RJ + 0.0005, jz], { type: 'ball', r: RJ }, { mat: 'wood', mass: MJ, ccd: true, linDamp: 0, angDamp: 0 });
    this._ballMat(this.jack.body);
    // the base puts a reset target to sleep; a body that sleeps before its first step has no contacts yet and would sink
    // through the turf when something wakes it. So wake it at once and let it settle (and fall asleep) on the grass.
    const reset0 = this.jack.reset.bind(this.jack);
    this.jack.reset = () => { reset0(); this.jack.body.wakeUp(); };
    this.targets.push(this.jack);
    // two soft rings that follow the jack (25 cm and 50 cm), so you can judge how close you are
    const rg = new THREE.RingGeometry(0.245, 0.255, 40), rg2 = new THREE.RingGeometry(0.495, 0.505, 56);
    rg.rotateX(-Math.PI / 2); rg2.rotateX(-Math.PI / 2);
    const rm = this.game.material(p.white, 'glow');
    this.rings = [new THREE.Mesh(rg, rm), new THREE.Mesh(rg2, rm)];
    this.dyn = this.dyn || [];
    for (const r of this.rings) { this.game.scene.add(r); this.dyn.push(r); }
    this.balls = [];
    this.onStep(dt => this.grass(dt));
    this.placeRings();
    this.buildGarden();
  }

  // ---- round six (looks only, no colliders): a seaside garden past the end board (picket fence, a vine pergola with a
  // striped bench, potted lemon trees, a tiered fountain, the sea), a flowering trellis arch over the court, brass on the boards
  buildGarden() {
    const k = this.kit, p = this.pal, C = c => new THREE.Color(c), tint = (c, i) => C(c).multiplyScalar(0.9 + (Math.abs(Math.round(i * 37)) % 10) / 70);
    const fz = ZB - 0.45, len = Z0 - ZB;
    // garden lawn and a gravel path, then a white picket fence with a gate gap in the middle
    k.box(3.2, 0.03, 2.6, [0, 0.115, fz - 1.1], C(p.green).multiplyScalar(0.92), { shade: 0.05 });
    k.box(0.7, 0.012, 2.4, [0, 0.135, fz - 1.1], p.cream, { shade: 0 });
    for (let i = 0; i < 9; i++) k.cyl(0.08 + (i % 3) * 0.02, 0.09 + (i % 3) * 0.02, 0.012, [(i % 2 ? 0.17 : -0.17) + ((i * 0.13) % 0.1), 0.145, fz - 0.2 - i * 0.26], tint(p.stone, i), { seg: 9 });
    for (let i = 0; i < 30; i++) {
      const x = -1.5 + i * 3.0 / 29; if (Math.abs(x) < 0.38) continue;
      k.box(0.06, 0.5 + (i % 2) * 0.04, 0.02, [x, 0.36, fz], tint(p.white, i));
      k.cone(0.042, 0.06, [x, 0.64 + (i % 2) * 0.02, fz], tint(p.white, i), { seg: 4, rot: [0, Math.PI / 4, 0] });
    }
    for (const y of [0.25, 0.48]) for (const s of [-1, 1]) k.box(1.1, 0.04, 0.025, [s * 0.95, y, fz - 0.02], p.white);
    for (const s of [-1, 1]) { k.box(0.09, 0.75, 0.09, [s * 0.4, 0.47, fz], p.trim); k.sphere(0.055, [s * 0.4, 0.88, fz], p.gold, { seg: 10 }); }
    // the pergola: four posts, cross beams with notched ends, rafters, vines with flowers, a lantern hanging under it
    const pz = fz - 1.25, pw = 2.0, pd = 1.1, ph = 2.05;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      k.box(0.1, ph, 0.1, [sx * pw / 2, ph / 2 + 0.1, pz + sz * pd / 2], p.white);
      k.box(0.14, 0.12, 0.14, [sx * pw / 2, 0.16, pz + sz * pd / 2], p.trim);
    }
    for (const sz of [-1, 1]) k.box(pw + 0.4, 0.12, 0.06, [0, ph + 0.12, pz + sz * pd / 2], p.white);
    for (let i = 0; i < 9; i++) k.box(0.05, 0.08, pd + 0.4, [-pw / 2 - 0.1 + i * (pw + 0.2) / 8, ph + 0.22, pz], tint(p.white, i));
    for (let i = 0; i < 36; i++) {
      const x = -pw / 2 + ((i * 0.618) % 1) * pw, z = pz + (((i * 0.37) % 1) - 0.5) * pd;
      k.sphere(0.07 + (i % 3) * 0.02, [x, ph + 0.28, z], tint(p.green, i), { seg: 6, scale: [1.3, 0.6, 1.3] });
      if (i % 3 === 0) k.sphere(0.025, [x + 0.04, ph + 0.31, z], i % 2 ? p.purple : p.pink, { seg: 5 });
    }
    for (const sx of [-1, 1]) for (let j = 0; j < 7; j++) k.sphere(0.05, [sx * pw / 2 + Math.sin(j * 1.7) * 0.05, 0.4 + j * 0.27, pz + pd / 2 + 0.05], tint(p.green, j + sx), { seg: 6 });
    k.cyl(0.006, 0.006, 0.3, [0, ph - 0.05, pz], p.dark, { seg: 4 });
    k.cyl(0.06, 0.06, 0.14, [0, ph - 0.27, pz], p.bulb, { glow: true, seg: 8 });
    k.cone(0.08, 0.07, [0, ph - 0.16, pz], p.dark, { seg: 8 });
    // a bench with a striped cushion under the pergola
    k.box(1.2, 0.05, 0.4, [0, 0.52, pz - 0.25], p.wood);
    k.stripes(1.16, 0.05, 0.36, 8, [0, 0.57, pz - 0.25], [p.cloth1, p.cloth2]);
    k.box(1.2, 0.36, 0.05, [0, 0.8, pz - 0.44], p.wood, { rot: [-0.12, 0, 0] });
    for (const s of [-1, 1]) k.box(0.05, 0.42, 0.36, [s * 0.58, 0.32, pz - 0.25], p.trim);
    // potted lemon trees either side of the fence gate
    for (const s of [-1, 1]) {
      const x = s * 0.75, z = fz - 0.35;
      k.lathe([[0.13, 0], [0.16, 0.28], [0.18, 0.3]], [x, 0.1, z], p.accent, { seg: 12 });
      k.cyl(0.02, 0.025, 0.55, [x, 0.65, z], p.wood, { seg: 6 });
      k.sphere(0.24, [x, 1.05, z], tint(p.green, s + 2), { seg: 10 });
      for (let j = 0; j < 7; j++) { const a = j * 2.3; k.sphere(0.03, [x + Math.cos(a) * 0.2, 1.0 + Math.sin(j) * 0.14, z + Math.sin(a) * 0.2], p.yellow, { seg: 6 }); }
    }
    // a tiered fountain off to one side, its pools glowing softly
    const fx = 1.3, fzz = fz - 0.75;
    k.lathe([[0.42, 0], [0.44, 0.18], [0.4, 0.2]], [fx, 0.1, fzz], p.cream, { seg: 20 });
    k.cyl(0.39, 0.39, 0.02, [fx, 0.27, fzz], p.glass, { seg: 20, glow: true });
    k.lathe([[0.06, 0], [0.05, 0.4], [0.24, 0.48], [0.22, 0.52]], [fx, 0.28, fzz], p.cream, { seg: 16 });
    k.cyl(0.2, 0.2, 0.015, [fx, 0.79, fzz], p.glass, { seg: 16, glow: true });
    k.lathe([[0.03, 0], [0.025, 0.25], [0.1, 0.3], [0.02, 0.38]], [fx, 0.8, fzz], p.cream, { seg: 12 });
    k.sphere(0.03, [fx, 1.2, fzz], p.gold, { seg: 8 });
    // the sea beyond, with a far lighthouse
    k.box(3.2, 0.02, 2.5, [0, 0.03, fz - 3.6], p.blue, { ground: false, shade: 0 });
    for (let i = 0; i < 5; i++) k.box(0.3 + (i % 3) * 0.1, 0.012, 0.03, [-1.25 + i * 0.62, 0.05, fz - 2.8 - (i % 3) * 0.6], p.white, { ground: false });
    k.lathe([[0.16, 0], [0.11, 1.1]], [-1.2, 0.05, fz - 4.0], p.white, { seg: 10 });
    for (let j = 0; j < 3; j++) k.cyl(0.155 - j * 0.017, 0.16 - j * 0.017, 0.12, [-1.2, 0.25 + j * 0.34, fz - 4.0], p.red, { seg: 10 });
    k.cyl(0.08, 0.08, 0.12, [-1.2, 1.22, fz - 4.0], p.bulb, { glow: true, seg: 8 });
    k.cone(0.12, 0.12, [-1.2, 1.34, fz - 4.0], p.red, { seg: 10 });
    // ---- a flowering trellis arch over the court
    const az = -1.65, ax = HCW + 0.32, ah = 2.0;
    for (const s of [-1, 1]) {
      for (const dz of [-0.12, 0.12]) k.box(0.05, ah, 0.05, [s * ax, ah / 2 + 0.1, az + dz], p.white);
      for (let j = 0; j < 7; j++) k.box(0.03, 0.02, 0.28, [s * ax, 0.35 + j * 0.25, az], p.white);
      for (let j = 0; j < 9; j++) k.sphere(0.045, [s * ax + Math.sin(j * 2.1) * 0.04, 0.3 + j * 0.2, az + Math.cos(j * 1.3) * 0.1], tint(p.green, j), { seg: 6 });
    }
    for (const dz of [-0.12, 0.12]) k.torus(ax, 0.025, [0, ah + 0.1, az + dz], p.white, { arc: Math.PI, seg: 28, tseg: 5 });
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI * i / 14, x = Math.cos(a) * ax, y = ah + 0.1 + Math.sin(a) * ax;
      k.box(0.03, 0.03, 0.28, [x, y, az], p.white, { rot: [0, 0, a] });
      k.sphere(0.05, [x * 1.02, y + 0.03, az + ((i % 2) - 0.5) * 0.12], tint(p.green, i), { seg: 6 });
      k.sphere(0.03, [x * 1.04, y + 0.05, az + 0.15], [p.pink, p.white, p.yellow, p.purple][i % 4], { seg: 6 });
      if (i % 2 === 0) k.sphere(0.018, [x * 0.97, y - 0.04, az + 0.16], i % 4 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    }
    k.box(0.6, 0.18, 0.04, [0, ah + 0.1 + ax + 0.05, az + 0.15], p.trim);
    k.box(0.64, 0.025, 0.05, [0, ah + 0.1 + ax - 0.05, az + 0.15], p.gold);
    k.box(0.64, 0.025, 0.05, [0, ah + 0.1 + ax + 0.15, az + 0.15], p.gold);
    for (let i = 0; i < 5; i++) k.sphere(0.03, [-0.2 + i * 0.1, ah + 0.1 + ax + 0.05, az + 0.18], i === 2 ? p.gold : p.red, { seg: 8, ground: false });
    // ---- brass on the boards: studs along the caps, a gold cap on each corner
    for (const s of [-1, 1]) for (let i = 0; i < 16; i++) k.sphere(0.007, [s * (HCW + 0.03), G + BOARD_H + 0.016, Z0 - (i + 0.5) * len / 16], p.gold, { seg: 4, ground: false });
    for (const z of [Z0 + 0.02, ZB - 0.04]) for (const s of [-1, 1]) k.box(0.09, 0.03, 0.09, [s * (HCW + 0.03), G + BOARD_H + 0.02, z], p.gold);
  }

  // the turf's height and normal at booth-local (x, z): flat, or the mound
  surf(x, z) {
    const hp = this.L?.hump;
    if (hp) {
      const dx = x - hp.x, dz = z - hp.z, d2 = dx * dx + dz * dz;
      if (d2 < this.hrim * this.hrim) {
        const y = this.hc.y + Math.sqrt(hp.R * hp.R - d2);
        return { y, n: new V3(dx, y - this.hc.y, dz).divideScalar(hp.R) };
      }
    }
    return { y: G, n: new V3(0, 1, 0) };
  }
  _ballMat(body) {
    for (const c of body.userData.cols) { c.setRestitution(0.62); c.setFriction(0); c.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min); }   // frictionless: grass() rolls it
  }

  makeItem(i) {
    const p = this.pal, col = [p.red, p.blue, p.red, p.blue][i % 4], band = i < 2 ? p.white : p.yellow;
    const geo = merged([
      { geom: new THREE.SphereGeometry(RB, 22, 16), color: col },
      { geom: new THREE.TorusGeometry(RB * 1.001, 0.004, 4, 26), color: band, rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(RB * 1.001, 0.004, 4, 26), color: band, rot: [0, 0, 0] },
      // round six: thin engraved rings either side of a band, and a brass medallion at each pole
      ...[-1, 1].map(s => ({ geom: new THREE.TorusGeometry(RB * Math.cos(0.32), 0.0018, 3, 24), color: p.dark, pos: [0, s * RB * Math.sin(0.32), 0], rot: [Math.PI / 2, 0, 0] })),
      ...[-1, 1].map(s => ({ geom: new THREE.CylinderGeometry(0.011, 0.011, 0.004, 12), color: p.gold, pos: [s * RB * 0.985, 0, 0], rot: [0, 0, Math.PI / 2] })),
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], { type: 'ball', r: RB }, { mat: 'wood', mass: MB, ccd: true, linDamp: 0, angDamp: 0 });
    this._ballMat(t.body);
    const it = this.item(t, { kind: 'bocce', radius: RB, holdOffset: new V3(0, -0.045, -0.06), dropSpeed: 0.7 });
    this.balls.push(it);
    return it;
  }

  setup() {
    this.pts = 0; this.marks = []; this.detail = '';
    for (const b of this.balls) b.air = true;
    this.jack.air = false;
    this.placeRings();
  }

  // ------------------------------------------------------------------ the grass (120 Hz)
  // A ball on the turf rolls without slipping and the grass slows it at a steady rate; one that lands from the air
  // loses some pace in the thud and doesn't bounce.
  grass(dt) {
    const list = [...this.balls.filter(b => b.state === 'flying' || b.state === 'done'), this.jack];
    for (const b of list) {
      const body = b.body;
      if (body.bodyType() !== 0 || body.isSleeping()) continue;
      const R = b === this.jack ? RJ : RB;
      const bt = body.translation(), l = this.kit.toLocal(_p.set(bt.x, bt.y, bt.z)), s = this.surf(l.x, l.z);
      const lv = body.linvel(), v = new V3(lv.x, lv.y, lv.z).applyQuaternion(this.qL);
      const gap = (l.y - s.y) * s.n.y - R;
      const vn = v.dot(s.n);
      if (gap > 0.008 || vn > 0.6 || Math.abs(l.x) > HCW || l.z > Z0 || l.z < ZB) { b.air = true; b.fall = vn; continue; }
      // only the part along the grass is ours; the push into or out of the turf stays with the contact solver
      const vt = v.clone().addScaledVector(s.n, -vn);
      // the thud: judged by how fast it was falling just before it touched (the contact may already have stopped it)
      if (b.air) { const imp = Math.min(vn, b.fall ?? vn); if (imp < -0.3) vt.multiplyScalar(Math.max(0.4, 1 - LAND * -imp)); }
      b.air = false; b.fall = 0;
      const sp = vt.length(), roll = b === this.jack ? ROLL_J : ROLL;
      if (sp > 1e-6) vt.multiplyScalar(Math.max(0, sp - roll * dt) / sp);
      const w = new V3().crossVectors(s.n, vt).divideScalar(R);
      const vw = vt.addScaledVector(s.n, vn).applyQuaternion(this.qW), ww = w.applyQuaternion(this.qW);
      body.setLinvel({ x: vw.x, y: vw.y, z: vw.z }, true);
      body.setAngvel({ x: ww.x, y: ww.y, z: ww.z }, true);
    }
    if (!this.jack.body.isSleeping()) this.placeRings();
  }
  placeRings() {
    if (!this.rings) return;
    const l = this.kit.toLocal(this.jack.position);
    const w = this.kit.toWorld([l.x, G + 0.004, l.z]);
    for (const r of this.rings) { r.position.copy(w); r.quaternion.copy(this.kit.quatWorld([0, 0, 0])); }
  }

  onThrow(it) {
    it.air = true;
    this._assist(it);
  }
  // The aim helper for a rolled ball: mostly fixes the weight (speed) toward stopping at the jack, nudges the line a bit.
  _assist(it) {
    const lvl = this.player?.settings?.assist || 'off';
    const [share, reach, maxDs] = THROW.ASSIST[lvl] || THROW.ASSIST.off;
    if (!share) return;
    const lv = it.body.linvel(), p0 = this.kit.toLocal(it.position.clone());
    const v0 = new V3(lv.x, lv.y, lv.z).applyQuaternion(this.qL);
    if (v0.length() < 0.6 || v0.z > -0.2) return;
    const jl = this.kit.toLocal(this.jack.position.clone());
    const dir = new V3(v0.x, 0, v0.z).normalize(), to = new V3(jl.x - p0.x, 0, jl.z - p0.z);
    const off = to.clone().addScaledVector(dir, -to.dot(dir)).length();
    if (off > reach * 0.6) return;
    const kk = share * (1 - off / (reach * 0.6));
    // the speed that stops this line level with the jack (a few bisection steps on the same roll model)
    const want = to.dot(dir) - RB - RJ, along = q => new V3(q.x - p0.x, 0, q.z - p0.z).dot(dir);
    let lo = 0.5, hi = 2;
    for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (along(this.predict(p0, v0.clone().multiplyScalar(m)).p) > want) hi = m; else lo = m; }
    const f = clamp(1 + ((lo + hi) / 2 - 1) * kk, 1 - maxDs, 1 + maxDs);
    const w = v0.multiplyScalar(f).applyQuaternion(this.qW);
    it.body.setLinvel({ x: w.x, y: w.y, z: w.z }, true);
  }

  busy() { return this.jack.moving() || this.balls.some(b => (b.state === 'done' || b.state === 'flying') && b.body.bodyType() === 0 && !b.body.isSleeping() && b.speed() > 0.03); }

  // ------------------------------------------------------------------ scoring
  gapTo(b) { return b.position.distanceTo(this.jack.position) - RB - RJ; }
  inPlay(b) { const l = this.kit.toLocal(b.position); return Math.abs(l.x) < HCW + 0.01 && l.z < Z0 && l.z > ZB - 0.01 && l.y > G - 0.02; }
  value(b) {
    if (!this.inPlay(b)) return null;
    const g = this.gapTo(b);
    for (const [d, pts, label] of BANDS) if (g <= d) return [pts, label, g];
    return [0, '', g];
  }

  afterThrow(item, n) {
    const thrown = this.balls.filter(b => b.counted && b.state === 'done');
    let total = 0;
    for (const b of thrown) { const v = this.value(b); if (v) total += v[0]; }
    const gain = total - this.pts, mine = this.value(item);
    const jl = this.kit.toLocal(this.jack.position);
    const at = this.kit.toWorld([jl.x, G + 0.55, jl.z]);
    if (gain > 0) this.award(gain, mine && mine[0] && mine[0] >= gain ? mine[1] : 'nice knock!', at);
    else if (gain < 0) { this.points += gain; this.game.fx?.say?.('The jack moved!', at); }
    else this.game.fx?.say?.(['Too far!', 'A bit short!', 'Nearly!'][n % 3], at);
    this.pts = total;
    this.marks.push(mine ? `${Math.round(mine[2] * 100)} cm` : 'out');
    this.detail = this.marks.join(', ');
    if (thrown.some(b => this.inPlay(b) && this.gapTo(b) <= KISS)) {
      this.makeAce(at);
      this.game.fx?.burst?.('confetti', this.jack.position, this.pal.gold);
      this.detail = 'Kissed the jack!';
      this.clear();
    }
  }

  aimTargets() { return [this.jack.position.clone()]; }

  // ------------------------------------------------------------------ the roll, in your head
  // The same model as grass(): through the air, a thud on landing, then rolling with the grass slowing it and the
  // mound pushing it. Stops at the first thing in the way (a bale, a board, a ball, the jack). Booth-local.
  predict(p0, v0, others = []) {
    const p = p0.clone(), v = v0.clone(), dt = 1 / 120, gt = new V3();
    let air = true, hit = null;
    for (let i = 0; i < 1500; i++) {
      if (air) {
        const vPrev = v.y;
        v.y -= GRAV * dt; p.addScaledVector(v, dt);
        const s = this.surf(p.x, p.z);
        if (p.y - RB <= s.y && p.z < Z0) {
          p.y = s.y + RB;
          const imp = Math.min(v.dot(s.n), vPrev * s.n.y);
          v.addScaledVector(s.n, -v.dot(s.n)); air = false;
          if (imp < -0.3) v.multiplyScalar(Math.max(0.4, 1 - LAND * -imp));
        }
        if (p.y < 0) break;
      } else {
        const s = this.surf(p.x, p.z);
        gt.set(0, -GRAV, 0).addScaledVector(s.n, GRAV * s.n.y);
        v.addScaledVector(gt, dt);
        v.addScaledVector(s.n, -v.dot(s.n));
        const sp = v.length();
        if (sp <= ROLL * dt) break;
        v.multiplyScalar((sp - ROLL * dt) / sp);
        p.addScaledVector(v, dt);
        const s2 = this.surf(p.x, p.z);
        p.y = s2.y + RB * s2.n.y;
        v.addScaledVector(s2.n, -v.dot(s2.n));
      }
      if (Math.abs(p.x) > HCW - RB || p.z < ZB + RB) { hit = 'board'; break; }
      const gt2 = this.L.gate;
      if (gt2 && Math.abs(p.z - gt2.z) < gt2.d / 2 + RB && Math.abs(p.x) > gt2.gap / 2 - RB && p.y < G + gt2.h + RB) { hit = 'bale'; break; }   // (the bales run wall to wall)
      for (const o of others) if (Math.hypot(p.x - o.x, p.z - o.z) < o.r + RB) { hit = o.what || 'ball'; break; }
      if (hit) break;
    }
    return { p, hit };
  }

  // ------------------------------------------------------------------ a scripted player
  // Picks a line to the jack (around its own balls, through the gate, over the mound), works out the weight like a
  // person who has watched a few rolls, then swings the hand low and lets the ball go just above the grass.
  async bot(d, skill, rnd) {
    const sx = this.side || 1, side = sx === -1 ? 'left' : 'right';
    const q = this.kit.quatWorld([0, 0, 0]);
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      await d.grab(side, it, this.kit.toWorld([0.2 * sx, 0.9, this.line - 0.1]));
      const P = this.botPlan(skill, rnd);
      const off = it.holdOffset.clone().applyQuaternion(q);
      const rel = this.kit.toWorld(P.p0).sub(off);
      const v = P.v.clone().applyQuaternion(this.qW);
      const DUR = 0.36, vn = botNoise(v.multiplyScalar(BocceGreen.HAND), skill, rnd);
      const wind = rel.clone().addScaledVector(vn, -DUR / 2);
      await d.move(side, wind.clone().add(new V3(0, 0.15, 0.05)), 0.35, q);
      await d.move(side, wind, 0.2, q);
      await swingFrom(d, side, vn, DUR);
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.0, this.line]), 0.3);
      let t = 0;
      while (this.state === 'play' && t < 14 && (this.items.some(i => i.state === 'flying') || this.pending.length || this.busy())) { await d.wait(side, 0.1); t += 0.1; }
    }
  }
  // the release point (booth-local) for a hand starting at x0: the ball a little above the grass, just behind the line
  releaseAt(x0) { return new V3(x0, G + 0.26, Math.min(Z0 - 0.02, this.line - 0.45)); }
  // Stop a little short of a kiss (better short than long: a ball past the jack is wasted), from the release spot and
  // line that ends nearest; if the jack has been knocked somewhere awkward, roll for the nearest open grass by it.
  botPlan(skill, rnd) {
    const jl = this.kit.toLocal(this.jack.position.clone());
    const others = this.balls.filter(b => b.counted && b.state === 'done' && this.inPlay(b)).map(b => { const l = this.kit.toLocal(b.position.clone()); return { x: l.x, z: l.z, r: RB }; });
    const short = 0.012 + (1 - skill) * 0.03;
    const aims = [[jl.x, jl.z, true], [jl.x * 0.5, jl.z, false], [jl.x, jl.z + 0.2, false]];
    const sx = this.side || 1, xs = [0.12 * sx, 0, -0.12 * sx, 0.25, -0.25];
    let best = null;
    for (const x0 of xs) for (const [ax, az, atJack] of aims) {
      if (this.L.hump && !atJack) continue;
      const p0 = this.releaseAt(x0);
      const r = this.L.hump ? this.planHump(p0, jl, others, short) : this.planStraight(p0, ax, az, atJack, jl, others, short);
      if (r && (!best || r.score < best.score)) best = r;
    }
    return best || { p0: this.releaseAt(0), v: new V3(0, 0, -2.2) };
  }
  // a straight roll at (ax, az): the weight that stops it there (or a hair short of the jack), scored by where it ends
  planStraight(p0, ax, az, atJack, jl, others, short) {
    const dir = new V3(ax - p0.x, 0, az - p0.z), dist = dir.length(); dir.divideScalar(dist);
    const want = dist - (atJack ? RB + RJ + short : 0);
    const v = this.weight(p0, dir, want);
    const r = this.predict(p0, v, [...others, { x: jl.x, z: jl.z, r: RJ - 0.004, what: 'jack' }]);
    const gap = Math.hypot(r.p.x - jl.x, r.p.z - jl.z) - RB - RJ;
    return { p0, v, score: Math.abs(gap - short) + (r.hit && r.hit !== 'jack' ? 0.25 : 0) };
  }
  weight(p0, dir, want) {
    let lo = 0.6, hi = 3.4;
    for (let i = 0; i < 22; i++) {
      const m = (lo + hi) / 2, r = this.predict(p0, dir.clone().multiplyScalar(m));
      if (new V3(r.p.x - p0.x, 0, r.p.z - p0.z).dot(dir) > want) hi = m; else lo = m;
    }
    return dir.clone().multiplyScalar((lo + hi) / 2);
  }
  // over or round the mound: for each heading, the weight that stops level with the jack, then the heading that ends
  // nearest the kiss point
  planHump(p0, jl, others, short) {
    const base = Math.atan2(jl.x - p0.x, -(jl.z - p0.z));
    const kissAt = (r) => Math.hypot(r.p.x - jl.x, r.p.z - jl.z) - RB - RJ;
    let best = null;
    for (let a = base - 0.14; a <= base + 0.14; a += 0.007) {
      const dir = new V3(Math.sin(a), 0, -Math.cos(a));
      let lo = 0.6, hi = 3.4, r = null;
      for (let i = 0; i < 18; i++) {
        const m = (lo + hi) / 2; r = this.predict(p0, dir.clone().multiplyScalar(m));
        // past the jack's level (measured along the line to the jack) = too strong
        const toJ = new V3(jl.x - p0.x, 0, jl.z - p0.z), L2 = toJ.length();
        if (new V3(r.p.x - p0.x, 0, r.p.z - p0.z).dot(toJ) / L2 > L2 - RB - RJ - short) hi = m; else lo = m;
      }
      const v = dir.clone().multiplyScalar((lo + hi) / 2);
      r = this.predict(p0, v, others);
      const miss = Math.abs(kissAt(r) - short) + (r.hit ? 1 : 0);
      if (!best || miss < best.score) best = { p0, v, score: miss };
    }
    return best;
  }
}

// An underhand roll from where the hand is now: the speed rises and falls like a real arm swing, peaking at v after
// dur/2 of travel; the hand lets go just after the peak, then follows through.
function swingFrom(d, side, v, dur = 0.36, late = 0.012, follow = 0.16) {
  let p0 = null, released = false;
  const a = Math.PI / 2 / dur, b = Math.PI / 2 / follow;
  return d.custom(side, (h, t) => {
    if (!p0) p0 = h.pos.clone();
    let s;
    if (t <= dur) s = t / 2 - Math.sin(2 * a * t) / (4 * a);
    else { const u = Math.min(t - dur, follow); s = dur / 2 + u / 2 + Math.sin(2 * b * u) / (4 * b); }
    h.pos.copy(p0).addScaledVector(v, s);
    h.aimPos.copy(h.pos);
    if (!released && t >= dur + late) { released = true; h.grip = 0; h.trigger = 0; }
    return t >= dur + follow;
  });
}
BocceGreen.HAND = 0.992;     // hand speed per planned ball speed (the throw reads a smooth swing about 0.8% fast)

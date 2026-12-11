// DISC BASKETS: a little disc golf green. Three chain baskets stand at three distances; you have three flying discs.
// Throw a disc flat and smooth into the chains: chains catch a disc that hits them near the middle and drop it into the
// basket below; one that clips the edge of the chains can slip through.
// Real-life trick: release the disc flat and level and let it fly. A spinning disc keeps its tilt (that is what the spin
// is for), it glides on the air it pushes down, and as it slows it fades: a right-hander's backhand drifts left at the
// end, so good players aim a touch right of the basket. A disc tilted up climbs and stalls; tilted down it dives.
// Flight model (every physics step): lift from speed and the angle the air meets the disc, drag that grows with that
// angle, the disc's tilt held steady by its spin, and a slow fade (the tilt rolls toward the fade side) as it slows.
// Points: each basket pays once, near 16, middle 28, far 38 (round the tree 22, 30, 40); a disc in a basket you already scored 6; a disc that hit the
// chains but spat out 10; a disc on the grass within a metre of a basket you still need 6.
// ACE: a disc in all three baskets (three discs, three baskets).
// Layouts: In a Row (near, middle, far, a little left and right), Round the Tree (a tree stands in the line to the
// middle basket: step to the side and let the fade bring it in; the leaves catch a lob), Turntable (the middle basket rides a slowly turning platform: lead it).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth, botNoise } from './base.js';

const G0 = 0.1;                                   // grass (the lane deck)
const DR = 0.1, DH = 0.022, DM = 0.17;            // disc radius, thickness, mass
const AIR = { k: 0.5 * 1.2 * Math.PI * DR * DR / DM, CL0: 0.15, CLa: 1.4, CD0: 0.08, CDa: 2.72, a0: -0.07 };
const FADE = { base: 0.12, slow: 0.9, v: 8 };     // fade roll rate (rad/s): base + slow * how far below v the disc is
const YB = 0.7, TR = 0.24, TD = 0.11;             // basket tray rim height, radius, depth
const CH0 = 0.78, CH1 = 1.24, RC = 0.22;           // the chains: bottom, top, radius
const POLE_R = 0.022, BAND_Y = 1.27;
const CATCH = 0.15;                              // a disc whose middle gets this close to the pole is caught
const CHAIN_DRAG = 190;                          // how hard the chains grab (per second, times how deep in the cage)
const PTS = [16, 28, 38], AGAIN = 6, CHAINS = 10, CLOSE = 6;
const UP = new V3(0, 1, 0);

const LAYOUTS = [
  { name: 'In a Row', baskets: [[-0.4, -3.0], [0.45, -4.8], [-0.2, -6.7]] },
  { name: 'Round the Tree', baskets: [[-0.5, -2.8], [0.2, -4.4], [-0.45, -6.3]], tree: { x: 0.08, z: -3.35, r: 0.12 }, pts: [22, 30, 40] },
  { name: 'Turntable', baskets: [[-0.45, -3.0], [0, -4.8], [0.45, -6.7]], spin: { r: 0.6, period: 30 } },
];

export default class DiscBaskets extends Booth {
  static info = {
    id: 'discs', name: 'Disc Baskets', icon: 'disc',
    how: 'Throw the disc flat into the chains. One disc for each basket.', ace: 'A disc in all three baskets',
    items: 3, shell: { lane: true, w: 3.0, d: 7.8, counter: false },
    settleMax: 7, wrap: 1.0,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.qW = k.quatWorld([0, 0, 0]); this.qL = this.qW.clone().invert();
    // ---- a green with a mown tee pad, a soft low net far behind
    const gc = new THREE.Color(p.green);
    k.box(2.9, 0.004, 7.2, [0, G0 + 0.002, -4.0], gc, { shade: 0.03 });
    for (let i = 0; i < 7; i++) k.box(2.9, 0.004, 0.5, [0, G0 + 0.003, -0.9 - i * 1.0], gc.clone().multiplyScalar(0.92), { shade: 0.02 });
    k.box(1.1, 0.01, 0.8, [0, 0.065, 0.35], p.cream);
    const nz = -7.6;
    k.colBox(2.9, 1.6, 0.04, [0, 0.9, nz], null, 'cloth');
    for (let i = 0; i <= 19; i++) k.box(0.008, 1.1, 0.008, [-1.43 + i * 0.15, 0.65, nz], p.cream, { ground: false });
    for (let i = 0; i <= 6; i++) k.box(2.9, 0.008, 0.008, [0, 0.12 + i * 0.18, nz], p.cream, { ground: false });
    for (const s of [-1, 1]) { k.cyl(0.035, 0.04, 1.3, [s * 1.45, 0.65, nz], p.post, { seg: 8 }); k.sphere(0.05, [s * 1.45, 1.36, nz], p.bulb, { glow: true, seg: 8 }); }
    // tee sign posts with lamps
    for (const s of [-1, 1]) { k.cyl(0.03, 0.035, 1.2, [s * 0.7, 0.6, -0.3], p.post, { seg: 8 }); k.sphere(0.045, [s * 0.7, 1.24, -0.3], p.bulb, { glow: true, seg: 8 }); }
    // ---- layout pieces
    if (L.tree) this.buildTree(L.tree);
    if (L.spin) {
      const [cx, cz] = L.baskets[1], sp = L.spin;
      this.spinC = new V3(cx, 0, cz);
      k.cyl(sp.r + 0.12, sp.r + 0.14, 0.08, [cx, G0 + 0.04, cz], p.wood, { collide: true, mat: 'wood', seg: 32 });
      k.cyl(0.06, 0.06, 0.02, [cx, G0 + 0.09, cz], p.gold, { seg: 12 });
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.sphere(0.015, [cx + Math.cos(a) * (sp.r + 0.1), G0 + 0.09, cz + Math.sin(a) * (sp.r + 0.1)], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 5 }); }
    }
    // ---- the baskets
    this.baskets = L.baskets.map(([x, z], i) => this.makeBasket(x, z, i, !!(L.spin && i === 1)));
    this.discs = [];
    this.onStep((dt, t) => this.step(dt, t));
    this.buildHeadland(nz);
  }

  // ---- round six (looks only, no colliders): a pine headland past the net (rock bluff in strata, pines, a boardwalk
  // path with a bench, a flagpole, the sea), a timber tee arch with a carved sign and bulbs, rope-and-post edging
  buildHeadland(nz) {
    const k = this.kit, p = this.pal, C = c => new THREE.Color(c), tint = (c, i) => C(c).multiplyScalar(0.9 + (Math.abs(Math.round(i * 37)) % 10) / 70);
    const z0 = nz - 0.35;
    // rough meadow and the rock bluff: stacked slabs in stone and sand bands, stepping up toward the sides
    k.box(3.8, 0.03, 2.6, [0, 0.115, z0 - 1.2], C(p.green).multiplyScalar(0.85), { shade: 0.05 });
    for (let i = 0; i < 10; i++) {
      const x = -1.8 + i * 0.4, h = 0.5 + Math.abs(x) * 0.42 + Math.sin(i * 2.3) * 0.12;
      for (let j = 0; j < 4; j++) k.box(0.42 + (j % 2) * 0.04, h / 4, 0.5 - j * 0.06, [x + ((j % 2) - 0.5) * 0.03, 0.1 + h / 8 + j * h / 4, z0 - 2.3 + j * 0.03], tint([p.stone, p.sand, p.stone, p.cream][j], i + j), { shade: 0.08 });
      k.sphere(0.2 + (i % 3) * 0.05, [x, 0.1 + h, z0 - 2.3], tint(p.green, i), { seg: 7, scale: [1.3, 0.45, 1.1] });
    }
    // pines: stacked cones in two greens, trunks, on the bluff and the meadow
    for (const [x, z, s] of [[-1.5, z0 - 2.0, 1.1], [-1.0, z0 - 2.5, 0.9], [1.4, z0 - 2.1, 1.2], [1.65, z0 - 2.6, 0.8], [-1.6, z0 - 0.6, 0.75], [1.55, z0 - 0.7, 0.7], [0.7, z0 - 2.6, 0.8]]) {
      const y0 = 0.1 + (Math.abs(z0 - 2.0 - z) < 0.8 ? 0.5 + Math.abs(x) * 0.42 : 0);
      k.cyl(0.05 * s, 0.07 * s, 0.4 * s, [x, y0 + 0.2 * s, z], p.wood, { seg: 6 });
      for (let j = 0; j < 3; j++) k.cone((0.42 - j * 0.1) * s, (0.55 - j * 0.08) * s, [x, y0 + (0.5 + j * 0.3) * s, z], tint(j % 2 ? p.green : p.teal, x * 3 + j), { seg: 8 });
    }
    // a boardwalk path across the meadow with a rope rail, a bench and a flagpole
    for (let i = 0; i < 14; i++) k.box(0.12, 0.03, 0.55, [-1.65 + i * 0.25, 0.15, z0 - 0.95], tint(p.deck, i), { rot: [0, (i % 3 - 1) * 0.03, 0] });
    for (let i = 0; i < 6; i++) { const x = -1.65 + i * 0.66; k.cyl(0.025, 0.03, 0.5, [x, 0.4, z0 - 1.25], p.post, { seg: 6 }); k.sphere(0.03, [x, 0.66, z0 - 1.25], p.gold, { seg: 6 }); if (i < 5) k.torus(0.33, 0.008, [x + 0.33, 0.64, z0 - 1.25], p.cream, { arc: Math.PI, rot: [0, 0, Math.PI], scale: [1, 0.2, 1], seg: 12, tseg: 3, ground: false }); }
    k.box(0.9, 0.05, 0.3, [0.8, 0.45, z0 - 0.55], p.wood);
    k.box(0.9, 0.25, 0.04, [0.8, 0.66, z0 - 0.7], p.wood, { rot: [-0.15, 0, 0] });
    for (const s of [-1, 1]) k.box(0.05, 0.38, 0.3, [0.8 + s * 0.42, 0.29, z0 - 0.55], p.trim);
    k.cyl(0.02, 0.025, 2.6, [-0.9, 1.4, z0 - 0.5], p.white, { seg: 8 });
    k.sphere(0.04, [-0.9, 2.72, z0 - 0.5], p.gold, { seg: 8 });
    k.box(0.4, 0.22, 0.01, [-0.69, 2.5, z0 - 0.5], p.cloth1);
    k.box(0.4, 0.07, 0.012, [-0.69, 2.5, z0 - 0.5], p.cloth2);
    // the sea past the bluff, whitecaps
    k.box(3.8, 0.02, 2.5, [0, 0.03, z0 - 4.0], p.blue, { ground: false, shade: 0 });
    for (let i = 0; i < 6; i++) k.box(0.3 + (i % 3) * 0.12, 0.012, 0.03, [-1.6 + i * 0.64, 0.05, z0 - 3.2 - (i % 3) * 0.6], p.white, { ground: false });
    // ---- the tee arch: squared timber posts with brass bands, a carved crossbeam, a sign with three coloured discs, bulbs
    const az = -1.7, ax = 1.38, ah = 2.5;
    for (const s of [-1, 1]) {
      k.box(0.12, ah, 0.12, [s * ax, ah / 2, az], tint(p.wood, s + 5));
      k.box(0.18, 0.12, 0.18, [s * ax, 0.06, az], p.trim);
      for (const y of [0.4, 1.3, 2.1]) k.box(0.135, 0.035, 0.135, [s * ax, y, az], p.gold);
      k.box(0.06, 0.5, 0.06, [s * (ax - 0.18), ah - 0.3, az], p.wood, { rot: [0, 0, s * 0.78] });
      k.cone(0.1, 0.2, [s * ax, ah + 0.2, az], p.cloth1, { seg: 4, rot: [0, Math.PI / 4, 0] });
      k.sphere(0.025, [s * ax, ah + 0.32, az], p.gold, { seg: 6 });
    }
    k.box(2 * ax + 0.4, 0.16, 0.14, [0, ah, az], p.wood);
    for (const s of [-1, 1]) k.box(0.04, 0.16, 0.15, [s * (ax + 0.2), ah, az], p.trim);
    for (let i = 0; i < 14; i++) k.sphere(0.017, [-ax + 0.1 + i * (2 * ax - 0.2) / 13, ah - 0.1, az + 0.06], i % 3 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    const sy = ah + 0.3;
    k.box(1.0, 0.36, 0.05, [0, sy, az], p.trim);
    k.box(1.06, 0.03, 0.06, [0, sy + 0.18, az], p.gold);
    k.box(1.06, 0.03, 0.06, [0, sy - 0.18, az], p.gold);
    [p.blue, p.red, p.gold].forEach((c, i) => { k.cyl(0.11, 0.11, 0.02, [(i - 1) * 0.3, sy, az + 0.03], c, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false }); k.torus(0.07, 0.006, [(i - 1) * 0.3, sy, az + 0.045], p.white, { seg: 16, tseg: 3, ground: false }); });
    // ---- rope edging along the green, posts with brass caps
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
      const z = -1.6 - i * 0.95;
      k.cyl(0.022, 0.026, 0.35, [s * 1.38, 0.27, z], tint(p.post, i), { seg: 6 });
      k.sphere(0.03, [s * 1.38, 0.46, z], p.gold, { seg: 6 });
      if (i < 6) k.torus(0.475, 0.007, [s * 1.38, 0.45, z - 0.475], p.cream, { rot: [0, Math.PI / 2, Math.PI], arc: Math.PI, scale: [1, 0.18, 1], seg: 12, tseg: 3, ground: false });
    }
  }

  buildTree(t) {
    const k = this.kit, p = this.pal;
    k.cyl(t.r * 0.85, t.r, 1.6, [t.x, G0 + 0.8, t.z], p.wood, { collide: true, mat: 'wood', seg: 12 });
    for (const [dx, dy, dz, r] of [[0, 2.15, 0, 0.6], [0.35, 1.95, 0.15, 0.42], [-0.38, 1.98, -0.1, 0.45], [0.05, 2.5, -0.05, 0.4], [-0.1, 1.85, 0.35, 0.35]]) k.sphere(r, [t.x + dx, G0 + dy, t.z + dz], p.green, { seg: 12 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.sphere(0.02, [t.x + Math.cos(a) * 0.55, G0 + 1.75, t.z + Math.sin(a) * 0.55], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 5 }); }
    for (const [dx, dz, r] of [[0.15, 0.1, 0.06], [-0.12, 0.13, 0.05], [0.05, -0.16, 0.05]]) k.sphere(r, [t.x + dx, G0 + 0.02, t.z + dz], p.wood, { seg: 6, scale: [1.6, 0.6, 1] });
    this.tree = t;
  }

  // A chain basket built as one body (fixed, or kinematic on the turntable): pole, tray, rim, top band; chains are drawn
  // and act through step() (they slow a disc and drop it).
  makeBasket(x, z, i, moving) {
    const p = this.pal, parts = [], shapes = [];
    const col = [p.blue, p.red, p.gold][i];
    const seg = (a, b, r, color) => {
      const d = b.clone().sub(a), L = d.length();
      const g = new THREE.CylinderGeometry(r, r, L, 5);
      g.applyQuaternion(new Q().setFromUnitVectors(UP, d.clone().normalize()));
      g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      parts.push({ geom: g, color });
    };
    parts.push({ geom: new THREE.CylinderGeometry(POLE_R, POLE_R * 1.2, BAND_Y + 0.08 - G0, 10), color: p.metal, pos: [0, (BAND_Y + 0.08 + G0) / 2, 0] });
    shapes.push({ type: 'cyl', r: POLE_R, hh: (BAND_Y + 0.08 - G0) / 2, pos: new V3(0, (BAND_Y + 0.08 + G0) / 2, 0) });
    // the tray: a flat bottom and a rim of bars
    parts.push({ geom: new THREE.CylinderGeometry(TR, TR * 0.92, 0.02, 24), color: p.metal, pos: [0, YB - TD, 0] });
    shapes.push({ type: 'cyl', r: TR, hh: 0.01, pos: new V3(0, YB - TD, 0) });
    parts.push({ geom: new THREE.TorusGeometry(TR, 0.012, 6, 28), color: col, pos: [0, YB, 0], rot: [Math.PI / 2, 0, 0] });
    for (let j = 0; j < 14; j++) {
      const a = j / 14 * Math.PI * 2, c = new V3(Math.cos(a) * TR, YB - TD / 2, Math.sin(a) * TR);
      seg(c.clone().setY(YB - TD), c.clone().setY(YB), 0.006, p.metal);
      shapes.push({ type: 'box', hx: 0.006, hy: TD / 2, hz: TR * Math.PI / 14, pos: c, quat: new Q().setFromAxisAngle(UP, -a) });
    }
    // the top band (a ring you can clang off) and the chains hanging from it to the pole
    parts.push({ geom: new THREE.TorusGeometry(TR, 0.016, 6, 28), color: col, pos: [0, BAND_Y, 0], rot: [Math.PI / 2, 0, 0] });
    parts.push({ geom: new THREE.CylinderGeometry(0.035, 0.035, 0.06, 10), color: p.gold, pos: [0, BAND_Y + 0.08, 0] });
    for (let j = 0; j < 16; j++) {
      const a = j / 16 * Math.PI * 2;
      const tq = new Q().setFromAxisAngle(UP, -a);
      shapes.push({ type: 'capsule', r: 0.016, hh: TR * Math.PI / 16, pos: new V3(Math.cos(a) * TR, BAND_Y, Math.sin(a) * TR), quat: tq.clone().multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2)) });
      seg(new V3(Math.cos(a) * (RC - 0.01), CH1, Math.sin(a) * (RC - 0.01)), new V3(Math.cos(a + 0.4) * 0.05, CH0, Math.sin(a + 0.4) * 0.05), 0.004, p.metal);
      if (j % 2) seg(new V3(Math.cos(a) * 0.12, CH1 - 0.02, Math.sin(a) * 0.12), new V3(Math.cos(a) * 0.08, CH0 + 0.04, Math.sin(a) * 0.08), 0.004, p.metal);
    }
    parts.push({ geom: new THREE.SphereGeometry(0.03, 8, 6), color: p.bulb, pos: [0, BAND_Y + 0.13, 0], glow: true });
    // a numbered flag: 1, 2 or 3 stripes
    parts.push({ geom: new THREE.BoxGeometry(0.16, 0.1, 0.004), color: col, pos: [0.1, BAND_Y + 0.2, 0] });
    for (let n = 0; n <= i; n++) parts.push({ geom: new THREE.BoxGeometry(0.012, 0.07, 0.006), color: p.white, pos: [0.05 + n * 0.035, BAND_Y + 0.2, 0] });
    parts.push({ geom: new THREE.CylinderGeometry(0.006, 0.006, 0.2, 5), color: p.post, pos: [0.02, BAND_Y + 0.17, 0] });
    if (moving) {   // the turning platform's top, drawn with the basket so it turns with it
      const sp = this.L.spin;
      parts.push({ geom: new THREE.CylinderGeometry(sp.r + 0.1, sp.r + 0.1, 0.012, 32), color: p.cloth1, pos: [-sp.r, G0 + 0.086, 0] });
      for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2; parts.push({ geom: new THREE.BoxGeometry(sp.r + 0.08, 0.014, 0.03), color: p.cream, pos: [-sp.r + Math.cos(a) * (sp.r + 0.08) / 2, G0 + 0.09, Math.sin(a) * (sp.r + 0.08) / 2], rot: [0, -a, 0] }); }
    }
    const t = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), [x, 0, z], shapes, { kind: moving ? 'kinematic' : 'fixed', mat: 'metal' });
    t.i = i; t.moving = () => false; t.home0 = new V3(x, 0, z); t.spinning = moving;
    return t;
  }
  // how fast a basket's pole is moving (world)
  basketVel(b, s) {
    if (!b.spinning) return new V3();
    const sp = this.L.spin, w = 2 * Math.PI / sp.period, a = s * w;
    return new V3(-Math.sin(a) * sp.r * w, 0, -Math.cos(a) * sp.r * w).applyQuaternion(this.qW);
  }
  // where a basket's pole stands (booth-local), and its turn
  basketAt(b, s = this.game.phys.time - (this.t0 || 0)) {
    if (!b.spinning) return { p: b.home0.clone(), a: 0 };
    const sp = this.L.spin, a = s * Math.PI * 2 / sp.period;
    return { p: this.spinC.clone().add(new V3(Math.cos(a) * sp.r, 0, -Math.sin(a) * sp.r)), a };
  }
  placeBasket(b, s, teleport = false) {
    const { p, a } = this.basketAt(b, s);
    const w = this.kit.toWorld(p), q = this.qW.clone().multiply(new Q().setFromAxisAngle(UP, a));
    if (teleport) { b.body.setTranslation({ x: w.x, y: w.y, z: w.z }, true); b.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); b.obj.position.copy(w); b.obj.quaternion.copy(q); }
    else { b.body.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z }); b.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w }); }
  }

  makeItem(i) {
    const p = this.pal, col = [p.blue, p.red, p.gold][i % 3];
    const prof = [[0, -DH / 2], [DR * 0.9, -DH / 2], [DR, -DH * 0.1], [DR * 0.97, DH * 0.35], [DR * 0.8, DH / 2], [0, DH / 2]];
    const geo = merged([
      { geom: new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 28), color: col },
      { geom: new THREE.RingGeometry(DR * 0.45, DR * 0.55, 24), color: p.white, pos: [0, DH / 2 + 0.0008, 0], rot: [-Math.PI / 2, 0, 0] },
      { geom: new THREE.CircleGeometry(DR * 0.18, 5), color: p.white, pos: [0, DH / 2 + 0.0008, 0], rot: [-Math.PI / 2, 0, 0] },
      // round six: a gold flight ring, a dark rim band, and a little gold star on the hot stamp
      { geom: new THREE.RingGeometry(DR * 0.7, DR * 0.74, 28), color: p.gold, pos: [0, DH / 2 + 0.0006, 0], rot: [-Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(DR * 0.99, 0.0022, 3, 28), color: p.dark, pos: [0, 0, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CircleGeometry(DR * 0.09, 5), color: p.gold, pos: [0, DH / 2 + 0.0012, 0], rot: [-Math.PI / 2, 0, Math.PI / 5] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], { type: 'cyl', r: DR, hh: DH / 2 }, { mat: 'plastic', mass: DM, ccd: true, linDamp: 0, angDamp: 0.3 });
    const it = this.item(t, { kind: 'disc', radius: DR, holdOffset: new V3(0, -0.02, -0.1), holdRot: [0, 0, 0], dropSpeed: 1.0 });
    it.fly = null;
    this.discs.push(it);
    return it;
  }
  slotPos(i, n) { return this.tray.localToWorld(new V3(0, 1.0 + i * 0.03, 0)); }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }

  setup() {
    this.t0 = this.game.phys.time;
    for (const b of this.baskets) if (b.spinning) this.placeBasket(b, 0, true);
    for (const d of this.discs) { d.fly = null; d.chained = null; d.soft = false; d.seated = null; d.sit = 0; }
    this.scored = [false, false, false]; this.marks = []; this.detail = '';
  }

  // Released: start the flight. The disc keeps the tilt it left your hand with; the spin's direction (from the wrist, or
  // a right-hander's backhand if the wrist didn't turn) decides which way it fades.
  onThrow(it) {
    const q = it.body.rotation(), n = UP.clone().applyQuaternion(new Q(q.x, q.y, q.z, q.w));
    const w = it.body.angvel(), spin = w.x * n.x + w.y * n.y + w.z * n.z;
    const dir = Math.abs(spin) > 4 ? -Math.sign(spin) : (this.side === -1 ? -1 : 1);   // +1: clockwise from above, fades left
    it.fly = { n, dir, ang: 0, exp: null };
    it.chained = null; it.soft = false; it.touched = false;
    it.body.setLinearDamping(0); it.body.setAngularDamping(0.3);
  }

  // ------------------------------------------------------------------ flight, chains, grass (120 Hz)
  step(dt) {
    const s = this.game.phys.time - (this.t0 || 0) + dt;
    for (const b of this.baskets) if (b.spinning) this.placeBasket(b, s);
    for (const d of this.discs) if (d.seated) this.carry(d, s);
    for (const d of this.discs) {
      if (d.seated) continue;
      if (d.state !== 'flying' && d.state !== 'done') continue;
      if (d.body.bodyType() !== 0) continue;
      const bt = d.body.translation(), lv = d.body.linvel();
      const pw = new V3(bt.x, bt.y, bt.z), v = new V3(lv.x, lv.y, lv.z);
      if (!Number.isFinite(pw.x + v.x)) continue;
      const l = this.kit.toLocal(pw.clone());
      // the chains: a disc inside the chain cage is slowed hard (more near the middle) and pulled to the pole
      for (const b of this.baskets) {
        const c = this.basketAt(b, s).p;
        const r = Math.hypot(l.x - c.x, l.z - c.z);
        if (l.y < CH0 + 0.06 || l.y > CH1 - 0.08 || r > RC + DR * 0.4) continue;
        // the outer chains only brush it (a little slower, it can slip through); inside CATCH they wrap it up
        const caught = r < CATCH || d.chained === b;
        const depth = caught ? clamp(1 - r / (RC + DR * 0.4), 0.3, 1) : 0.04;
        if (!d.chained) { d.chained = b; this.game.audio?.play('bell', { pos: pw, strength: clamp(v.length() / 8, 0.3, 1) }); }
        if (caught) d.fly = null;
        // sideways the chains stop it dead and pull it in to the pole (moving with the basket); it slides down them
        const k = Math.exp(-CHAIN_DRAG * depth * dt);
        const cw = this.kit.toWorld(c.clone().setY(l.y)), vb = this.basketVel(b, s);
        const vh = new V3(v.x, 0, v.z).sub(vb).multiplyScalar(k).add(vb).addScaledVector(cw.sub(pw).setY(0), 8 * depth * dt);
        v.set(vh.x, v.y * Math.exp(-2 * depth * dt), vh.z);
        d.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
      }
      // come to rest in the turning basket: it rides along with it (and the throw is judged)
      const spinB = this.baskets.find(bb => bb.spinning);
      if (spinB && d.state === 'flying' && d.counted && this.inBasket(d) === spinB) {
        const bp = this.basketAt(spinB, s), w = 2 * Math.PI / this.L.spin.period;
        const rel = l.clone().sub(this.spinC), vb = new V3(rel.z * w, 0, -rel.x * w).applyQuaternion(this.qW);
        if (v.clone().sub(vb).length() < 0.12) d.sit += dt; else d.sit = 0;
        if (d.sit > 0.3) { this.seat(d, spinB, bp, l); continue; }
      }
      if (this.tree && d.fly) {
        const t = this.tree;
        if (Math.hypot(l.x - t.x, l.y - (G0 + 2.1), l.z - t.z) < 0.62) { d.fly = null; v.multiplyScalar(0.3); d.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true); this.game.audio?.play('pop', { pos: pw, strength: 0.3 }); }
      }
      if (d.fly) this.air(d, v, dt);
      else if (l.y < G0 + 0.05 && !this.inBasket(d)) {
        // on the grass: it slides and wobbles to a stop
        const kk = Math.max(0, 1 - 3 * dt), w = d.body.angvel();
        d.body.setLinvel({ x: v.x * kk, y: v.y, z: v.z * kk }, true);
        d.body.setAngvel({ x: w.x * kk, y: w.y * kk, z: w.z * kk }, true);
      }
    }
  }
  seat(d, b, bp, l) {
    d.seated = b;
    const inv = new Q().setFromAxisAngle(UP, -bp.a), r = d.body.rotation();
    d.seatP = l.clone().sub(bp.p).applyQuaternion(inv);
    d.seatQ = new Q().setFromAxisAngle(UP, -bp.a).multiply(this.qL.clone().multiply(new Q(r.x, r.y, r.z, r.w)));
    d.body.setBodyType(2, true);
    d.state = 'done';
    this.log.push({ ev: 'settled', n: d.throwN, t: this.turnTime });
    this.pending.push({ it: d, n: d.throwN, t: this.turnTime });
  }
  carry(d, s) {
    const bp = this.basketAt(d.seated, s), qb = new Q().setFromAxisAngle(UP, bp.a);
    const w = this.kit.toWorld(d.seatP.clone().applyQuaternion(qb).add(bp.p)), q = this.qW.clone().multiply(qb).multiply(d.seatQ);
    d.body.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z }); d.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
  }
  // one step of the disc's air: lift, drag, fade; its tilt held by the spin; touching anything ends the flight
  air(d, v, dt) {
    const f = d.fly;
    if (f.exp && v.distanceTo(f.exp) > 0.5) { d.fly = null; return; }   // it hit something: plain physics from here
    const V = v.length();
    if (V < 1.0) { d.fly = null; return; }
    const acc = DiscBaskets.airAccel(v, f.n);
    v.addScaledVector(acc, dt);
    // the fade: the tilt rolls about the flight line, faster as the disc slows
    const rate = FADE.base + FADE.slow * Math.max(0, 1 - V / FADE.v);
    f.n.applyAxisAngle(v.clone().normalize(), -f.dir * rate * dt).normalize();
    f.ang += f.dir * 22 * dt;
    const q = new Q().setFromUnitVectors(UP, f.n).multiply(new Q().setFromAxisAngle(UP, -f.ang));
    d.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    d.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    d.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
    f.exp = v.clone().add(new V3(0, -9.81 * dt, 0));
  }
  static airAccel(v, n) {
    const V = v.length(), vd = v.clone().divideScalar(V);
    const alpha = Math.asin(clamp(-vd.dot(n), -1, 1));
    const cl = AIR.CL0 + AIR.CLa * alpha, cd = AIR.CD0 + AIR.CDa * (alpha - AIR.a0) ** 2;
    const ld = n.clone().addScaledVector(vd, -n.dot(vd));
    if (ld.lengthSq() > 1e-9) ld.normalize();
    const qd = AIR.k * V * V;
    return ld.multiplyScalar(cl * qd).addScaledVector(vd, -cd * qd);
  }

  // still moving = in the air or sliding; a disc lying on the turntable that the basket's pole nudges along doesn't count
  busy() {
    return this.discs.some(d => {
      if ((d.state !== 'done' && d.state !== 'flying') || d.body.bodyType() !== 0 || d.body.isSleeping() || d.speed() < 0.05) return false;
      if (this.spinC) { const l = this.kit.toLocal(d.position.clone()); if (l.y < 0.4 && Math.hypot(l.x - this.spinC.x, l.z - this.spinC.z) < this.L.spin.r + 0.2 && d.speed() < 0.3) return false; }
      return true;
    });
  }

  // ------------------------------------------------------------------ scoring
  inBasket(d) {
    const l = this.kit.toLocal(d.position.clone());
    for (const b of this.baskets) {
      const c = this.basketAt(b).p;
      if (Math.hypot(l.x - c.x, l.z - c.z) < TR + 0.01 && l.y > YB - TD - 0.02 && l.y < YB + 0.06) return b;
    }
    return null;
  }
  afterThrow(d, n) {
    if (d.kind !== 'disc') return;
    const b = this.inBasket(d);
    const l = this.kit.toLocal(d.position.clone());
    const at = b ? this.kit.toWorld(this.basketAt(b).p.setY(BAND_Y + 0.45)) : this.kit.toWorld([l.x, 0.9, l.z]);
    if (b && !this.scored[b.i]) {
      this.scored[b.i] = true;
      this.award((this.L.pts || PTS)[b.i], ['near basket!', 'middle basket!', 'far basket!'][b.i], at);
      this.game.fx?.burst?.('sparkle', at, this.pal.gold);
      this.marks.push(['near', 'middle', 'far'][b.i]);
    } else if (b) { this.award(AGAIN, 'in again', at); this.marks.push('again'); }
    else if (d.chained) { this.award(CHAINS, 'chains!', at); this.marks.push('chains'); }
    else {
      const near = this.baskets.some(bb => !this.scored[bb.i] && Math.hypot(l.x - this.basketAt(bb).p.x, l.z - this.basketAt(bb).p.z) < 1.0);
      if (near && l.y < G0 + 0.1) { this.award(CLOSE, 'close', at); this.marks.push('close'); }
      else { this.game.fx?.say?.(['Wide!', 'It faded away!', 'So close!'][n % 3], at); this.marks.push('miss'); }
    }
    this.detail = this.marks.join(', ');
    if (this.scored.every(x => x)) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.detail = 'All three baskets!'; this.clear(); }
  }

  aimTargets() { return this.baskets.filter(b => !this.scored?.[b.i]).map(b => this.kit.toWorld(this.basketAt(b).p.setY((CH0 + CH1) / 2))); }

  // ------------------------------------------------------------------ the flight, in your head (booth-local)
  // The same air as air(): returns the path's closest pass to a point (the middle of the chains) and whether it clipped
  // the tree on the way.
  fly(p0, v0, n0, dir, target, tOff = 0, avoid = []) {
    const p = p0.clone(), v = v0.clone(), n = n0.clone(), dt = 1 / 120;
    let best = 9, bestAt = null, hitTree = false;
    for (let i = 0; i < 400; i++) {
      const V = v.length();
      if (V > 1) {
        v.addScaledVector(DiscBaskets.airAccel(v, n), dt);
        n.applyAxisAngle(v.clone().normalize(), -dir * (FADE.base + FADE.slow * Math.max(0, 1 - V / FADE.v)) * dt).normalize();
      }
      v.y -= 9.81 * dt; p.addScaledVector(v, dt);
      const tg = typeof target === 'function' ? target(tOff + (i + 1) * dt) : target;
      const dd = Math.hypot(p.x - tg.x, (p.y - tg.y) * 1.6, p.z - tg.z);
      // coming in over the band or under the rim of the basket it is aimed at counts as a hit
      const rh = Math.hypot(p.x - tg.x, p.z - tg.z);
      if (rh < TR + DR + 0.03 && rh > 0.12 && (p.y > BAND_Y - 0.06 || p.y < YB + 0.02)) hitTree = true;
      if (dd < best) { best = dd; bestAt = p.clone(); }
      if (this.tree && ((Math.hypot(p.x - this.tree.x, p.z - this.tree.z) < this.tree.r + DR + 0.03 && p.y < G0 + 1.7) || Math.hypot(p.x - this.tree.x, p.y - G0 - 2.1, p.z - this.tree.z) < 0.68)) hitTree = true;
      for (const ob of avoid) {
        const c = this.basketAt(ob, this.game.phys.time - (this.t0 || 0) + tOff + (i + 1) * dt).p;
        if (Math.hypot(p.x - c.x, p.z - c.z) < TR + DR + 0.04 && p.y > YB - 0.15 && p.y < BAND_Y + 0.2) hitTree = true;
      }
      if (p.y < G0 || p.z < tg.z - 0.6) break;
    }
    return { miss: best, at: bestAt, hitTree };
  }

  // ------------------------------------------------------------------ a scripted player
  // Picks the nearest basket still to get, plans a flat throw (a touch of tilt to curve round the tree), and throws it:
  // hand back, a smooth push forward, let go with the disc level. Aim, speed and tilt errors grow for less practised players.
  async bot(d, skill, rnd) {
    const sx = this.side || 1, side = sx === -1 ? 'left' : 'right', h = d.hand(side);
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    while (this.state === 'play' && this.left > 0) {
      const it = this.discs.find(x => x.state === 'rest');
      if (!it) break;
      const b = this.baskets.find(bb => !this.scored[bb.i]) || this.baskets[0];
      const ready = this.kit.toWorld([0.1 * sx, 1.15, this.line - 0.35]);
      await d.grab(side, it, ready);
      // the turning basket in the way of another one? wait for it to swing clear (as a person would)
      const spinB = this.baskets.find(bb => bb.spinning);
      for (let k = 0; spinB && spinB !== b && k < 16; k++) {
        const s0 = this.game.phys.time - this.t0 + 0.95, c = this.basketAt(spinB, s0).p, e = this.basketAt(b).p, o = new V3(0, 0, this.line - 0.45);
        const dir = e.clone().sub(o).setY(0).normalize(), rel = c.clone().sub(o).setY(0);
        if (Math.abs(rel.x * dir.z - rel.z * dir.x) > 0.45) break;
        await d.wait(side, 0.5);
      }
      const tOff = 0.55;   // time from planning to letting go
      let plan = null, p0L = null;
      for (const x0 of this.tree && b.i === 1 ? [0.05 * sx, 0.3, 0.4, -0.3] : [0.05 * sx]) {
        const p = new V3(x0, 1.15, this.line - 0.45), pl = this.planThrow(p, b, tOff);
        if (!plan || pl.score < plan.score) { plan = pl; p0L = p; }
      }
      // the disc's tilt: the planned bank plus a wobble of the wrist
      const tilt = g() * (0.03 + (1 - skill) * 0.12), nose = g() * (0.02 + (1 - skill) * 0.08);
      const dirL = new V3(plan.v.x, 0, plan.v.z).normalize();
      const nL = UP.clone().applyAxisAngle(dirL, plan.bank + tilt).applyAxisAngle(new V3(-dirL.z, 0, dirL.x), nose);
      const qL = new Q().setFromUnitVectors(UP, nL).multiply(new Q().setFromUnitVectors(new V3(0, 0, -1), new V3(dirL.x, 0, dirL.z)));
      const qH = this.qW.clone().multiply(qL);
      const holdW = it.holdOffset.clone().applyQuaternion(qH);
      const rel = this.kit.toWorld(p0L).sub(holdW);
      const vW = plan.v.clone().applyQuaternion(this.qW).multiplyScalar(DiscBaskets.HAND);
      const DUR = 0.3, vn = botNoise(vW, skill, rnd);
      await d.move(side, rel.clone().addScaledVector(vn, -DUR / 2), 0.22, qH);
      await pushFrom(d, side, vn, DUR);
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.0, this.line]), 0.25);
      let t = 0;
      while (this.state === 'play' && t < 10 && (this.items.some(i => i.state === 'flying') || this.pending.length || this.busy())) { await d.wait(side, 0.1); t += 0.1; }
    }
  }
  // search speed, climb and aim (and, round the tree, a bank) for the throw whose path runs through the middle of the
  // chains of basket b
  planThrow(p0, b, tOff) {
    const mid = (CH0 + CH1) / 2 + 0.02;
    const target = b.spinning ? (s => this.basketAt(b, this.game.phys.time - this.t0 + s).p.setY(mid)) : this.basketAt(b).p.setY(mid);
    const tg0 = typeof target === 'function' ? target(tOff + 0.6) : target;
    const dir = this.side === -1 ? -1 : 1;
    const base = Math.atan2(tg0.x - p0.x, -(tg0.z - p0.z));
    const avoid = this.baskets.filter(o => o !== b && (o.spinning || this.basketAt(o).p.z > this.basketAt(b).p.z));
    const banks = this.tree && b.i === 1 ? [-0.3, -0.15, 0, 0.15, 0.3] : [0];
    let best = null;
    for (const bank of banks) for (let V = 5; V <= 12.01; V += 1) for (let el = -0.05; el <= 0.26; el += 0.05) for (let yaw = base - 0.4; yaw <= base + 0.4; yaw += 0.04) {
      const v = new V3(Math.sin(yaw) * Math.cos(el), Math.sin(el), -Math.cos(yaw) * Math.cos(el)).multiplyScalar(V);
      const n = UP.clone().applyAxisAngle(new V3(Math.sin(yaw), 0, -Math.cos(yaw)), bank);
      const r = this.fly(p0, v, n, dir, target, tOff, avoid);
      const score = r.miss + (r.hitTree ? 1 : 0) + V * 0.004;
      if (!best || score < best.score) best = { score, v, bank, V, el, yaw };
    }
    // refine around the best
    for (const [sV, se, sy] of [[0.4, 0.02, 0.016], [0.15, 0.008, 0.006], [0.05, 0.003, 0.002]]) {
      const c = best;
      for (let dV = -2; dV <= 2; dV++) for (let de = -2; de <= 2; de++) for (let dy = -2; dy <= 2; dy++) {
        const V = c.V + dV * sV, el = c.el + de * se, yaw = c.yaw + dy * sy;
        const v = new V3(Math.sin(yaw) * Math.cos(el), Math.sin(el), -Math.cos(yaw) * Math.cos(el)).multiplyScalar(V);
        const n = UP.clone().applyAxisAngle(new V3(Math.sin(yaw), 0, -Math.cos(yaw)), c.bank);
        const r = this.fly(p0, v, n, dir, target, tOff, avoid);
        const score = r.miss + (r.hitTree ? 1 : 0) + V * 0.004;
        if (score < best.score) best = { score, v, bank: c.bank, V, el, yaw };
      }
    }
    return best;
  }
}
DiscBaskets.HAND = 0.992;   // hand speed per planned disc speed (the throw reads a smooth push about 0.8% fast)

// A smooth push from where the hand is now, peaking at v after dur/2 of travel, letting go just after the peak.
function pushFrom(d, side, v, dur = 0.3, late = 0.012, follow = 0.14) {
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

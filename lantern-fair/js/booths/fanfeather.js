// FAN BREEZE: a round paper fan on a bamboo handle, and a white snow-owl feather floating in the still air in front of
// you. Paper rings hang from a bamboo beam on threads. Wave the fan to blow the feather through the rings in order,
// the last one gold. Three feathers.
// Real-life trick (keeping a feather up with a fan, an old parlour game): push the air with the flat of the fan and bring
// it back edge-on, so the back stroke doesn't suck the feather back toward you. Small, steady strokes from just behind
// the feather beat big wild ones; a feather has almost no weight, so it overshoots if you blast it.
// Here: the fan pushes the air the way its face moves: air in front of the moving face (up to about 1.2 m out, widening
// like a cone, weaker with distance) is given the face's speed along its normal, so a faster stroke blows harder and a
// fan moved edge-on blows nothing. The feather (its own little physics step at 120 Hz) drifts down slowly (about 18 cm a
// second) and is carried by the air with a lot of drag. A feather that sinks to the snow, drifts out of the garden or
// takes longer than 12 s is done. Rings count only in order and only passed through their face.
// Points: each ring passed in order pays its points (the rings show 1 to 4 dots: 7, 7, 8, 8; on the Rising Arc 5, 6, 6,
// 7); the total of the three feathers is capped at 99.
// ACE: through the gold ring at the end (after all the others, with one feather).
// Layouts: Ring Line (four rings leading away from you, then the gold one), Rising Arc (rings climbing round the far
// side of a lantern post, each smaller than the last: blow it up and round), Swaying Ring (the third ring sways slowly
// on its thread).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

// ------------------------------------------------------------------ Europa detail (round six)
// The zen ice-resort pieces this booth's scene is built from: a torii-like timber gate (stone feet, a tie beam, a
// curved top beam with upturned ends, a sagging straw rope with paper zigzags, paper lanterns, a plaque that glows
// when you score), raked sand, a cliff of ice in tinted strata with a snow cap, bamboo, stone lanterns, ice crystals,
// a steaming pool and mossy stones. All static (merged into the booth's one mesh) and none of it collides.
const zH = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
function zen(k, p) {
  const C = c => new THREE.Color(c), T = (c, i, a = 0.07) => C(c).multiplyScalar(1 - a + 2 * a * zH(i)).getHex();
  const stone = p.stone ?? p.metal, sand = p.sand ?? p.cream, snow = p.snow ?? p.white, ice = p.ice ?? p.glass;
  const timber = C(p.wood).multiplyScalar(0.7).getHex(), straw = C(sand).multiplyScalar(0.86).getHex();
  let n = 1;
  const Z = {
    T, stone, sand, snow, ice, timber,
    // the gate; returns the plaque's glowing face (one mesh: Z.glow() fades it, Z.flash() lights it)
    gate({ x = 1.1, z, h = 2.3, lamps = true, rope = true }) {
      for (const s of [-1, 1]) {
        k.cyl(0.05, 0.062, h, [s * x, h / 2, z], T(timber, n++), { seg: 12 });
        k.cyl(0.085, 0.1, 0.14, [s * x, 0.07, z], T(stone, n++), { seg: 12 });
        k.cyl(0.067, 0.067, 0.07, [s * x, 0.175, z], p.dark, { seg: 12 });
        k.cyl(0.058, 0.058, 0.025, [s * x, h - 0.5, z], p.dark, { seg: 12, ground: false });
        k.box(0.035, 0.05, 0.13, [s * (x + 0.11), h - 0.42, z], p.dark, { ground: false });
      }
      k.box(2 * x + 0.36, 0.07, 0.06, [0, h - 0.42, z], timber, { ground: false });
      k.box(0.06, 0.36, 0.05, [0, h - 0.2, z - 0.01], timber, { ground: false });
      k.box(0.25, 0.31, 0.03, [0, h - 0.2, z + 0.028], p.dark, { ground: false });
      k.box(2 * x + 0.44, 0.07, 0.11, [0, h + 0.02, z], T(timber, n++), { ground: false });
      k.box(2 * x + 0.16, 0.075, 0.15, [0, h + 0.1, z], p.dark, { ground: false });
      for (const s of [-1, 1]) {
        k.box(0.36, 0.075, 0.15, [s * (x + 0.24), h + 0.125, z], p.dark, { rot: [0, 0, s * 0.17], ground: false });
        k.box(0.04, 0.1, 0.16, [s * (x + 0.42), h + 0.165, z], p.cream, { rot: [0, 0, s * 0.17], ground: false });
      }
      if (rope) {
        const y0 = h - 0.56, N = 8, xa = -x + 0.07, xb = x - 0.07, sag = 0.08;
        const at = u => [xa + (xb - xa) * u, y0 - sag * 4 * u * (1 - u)];
        for (let i = 0; i < N; i++) {
          const [x0, ya] = at(i / N), [x1, yb] = at((i + 1) / N);
          k.cyl(0.02, 0.02, Math.hypot(x1 - x0, yb - ya) + 0.01, [(x0 + x1) / 2, (ya + yb) / 2, z + 0.01], straw, { rot: [0, 0, Math.PI / 2 + Math.atan2(yb - ya, x1 - x0)], seg: 7, ground: false });
        }
        for (const u of [0.22, 0.5, 0.78]) {
          const [sx, sy] = at(u);
          for (let j = 0; j < 3; j++) k.box(0.05, 0.06, 0.004, [sx + (j % 2 ? 0.018 : -0.006), sy - 0.06 - j * 0.055, z + 0.03], p.white, { ground: false });
        }
      }
      if (lamps) for (const s of [-1, 1]) {
        const lx = s * (x + 0.3), ly = h - 0.1;
        k.cyl(0.003, 0.003, 0.2, [lx, h + 0.03, z], p.dark, { seg: 4, ground: false });
        k.cyl(0.07, 0.07, 0.19, [lx, ly - 0.1, z], p.bulb2, { seg: 12, glow: true, ground: false });
        for (const dy of [0, -0.2]) k.cyl(0.052, 0.052, 0.022, [lx, ly + dy, z], p.dark, { seg: 12, ground: false });
        for (const dy of [-0.05, -0.1, -0.15]) k.torus(0.071, 0.003, [lx, ly + dy, z], C(p.bulb2).multiplyScalar(0.8).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 3, ground: false });
        k.cone(0.012, 0.06, [lx, ly - 0.26, z], p.trim, { seg: 6, ground: false });
      }
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.25), new THREE.MeshBasicMaterial({ color: p.bulb2 }));
      m.position.set(0, h - 0.2, z + 0.045);
      k.root.add(m);
      Z.plaque = m; Z.lit = 0;
      Z.glow(0);
      return m;
    },
    glow(dt) {
      if (!Z.plaque) return;
      Z.lit = Math.max(0, Z.lit - dt * 0.8); if (!Z.lit) Z.gold = false;
      const base = C(p.bulb2).multiplyScalar(0.55);
      Z.plaque.material.color.copy(base).lerp(C(Z.gold ? p.gold : p.bulb2).multiplyScalar(1.1), Math.min(1, Z.lit));
    },
    flash(ace = false) { Z.lit = ace ? 2.5 : 1; if (ace) Z.gold = true; },
    // raked sand: a bed with long lines, or rings round a point
    rake(x0, x1, z0, z1, { y = 0.112, step = 0.13, rings = null } = {}) {
      k.box(x1 - x0, 0.02, z0 - z1, [(x0 + x1) / 2, y, (z0 + z1) / 2], sand, { ground: false, shade: 0.06 });
      const line = C(sand).multiplyScalar(0.88).getHex();
      if (rings) for (let i = 0; i < rings.n; i++) k.torus(rings.r + i * 0.09, 0.005, [rings.x, y + 0.012, rings.z], line, { rot: [Math.PI / 2, 0, 0], seg: 36, tseg: 3, ground: false });
      else for (let zz = z0 - step / 2; zz > z1; zz -= step) k.box(x1 - x0 - 0.04, 0.005, 0.012, [(x0 + x1) / 2, y + 0.012, zz], line, { ground: false });
    },
    // a cliff of ice: columns in strata (ice, snow, glass, teal tints), stepped in depth, capped with snow
    cliff(x0, x1, zb, { h = 1.3, d = 0.36, w = 0.3, y = 0 } = {}) {
      const cols = [ice, snow, p.glass, C(ice).lerp(C(p.teal), 0.25).getHex(), ice];
      const nc = Math.max(2, Math.round((x1 - x0) / w)), cw = (x1 - x0) / nc;
      for (let i = 0; i < nc; i++) {
        const x = x0 + cw * (i + 0.5), hh = h * (0.72 + 0.28 * zH(i * 3.1 + x0)) + (i % 3) * 0.06, nb = 4;
        for (let j = 0; j < nb; j++) {
          const dz = (j % 2) * 0.05 + zH(i + j * 7) * 0.04;
          k.box(cw * 1.02, hh / nb, d + dz, [x, y + hh / nb * (j + 0.5), zb - dz / 2], T(cols[(i + j) % 5], i * 5 + j, 0.05), { shade: 0.06 });
        }
        k.box(cw * 1.08, 0.06, d + 0.08, [x, y + hh + 0.02, zb], snow, { shade: 0.04, rot: [0, 0, (zH(i * 9) - 0.5) * 0.12] });
        if (i % 2) k.cone(0.03 + zH(i) * 0.02, 0.18 + zH(i * 2) * 0.12, [x + (zH(i * 4) - 0.5) * cw * 0.6, y + hh * 0.55, zb + d / 2 + 0.03], ice, { seg: 5, rot: [Math.PI, 0, 0] });
      }
    },
    // a clump of bamboo: stalks with nodes and leaf sprays
    bamboo(x, z, { n = 5, h = 2.3, r = 0.2 } = {}) {
      for (let i = 0; i < n; i++) {
        const a = i * 2.4 + x, rr = r * Math.sqrt((i + 0.5) / n), bx = x + Math.cos(a) * rr, bz = z + Math.sin(a) * rr, hh = h * (0.75 + 0.25 * zH(i + x * 9)), g = T(p.green, i + 31, 0.12);
        k.cyl(0.022, 0.026, hh, [bx, hh / 2, bz], g, { seg: 7 });
        for (let y = 0.35; y < hh - 0.1; y += 0.38) k.cyl(0.027, 0.027, 0.018, [bx, y, bz], C(g).multiplyScalar(0.8).getHex(), { seg: 7 });
        for (let j = 0; j < 3; j++) {
          const la = a + j * 2.1, ly = hh * (0.62 + j * 0.13);
          k.cone(0.045, 0.26, [bx + Math.cos(la) * 0.11, ly, bz + Math.sin(la) * 0.11], T(p.green, i * 3 + j, 0.15), { seg: 4, rot: [Math.sin(la) * 1.2, 0, -Math.cos(la) * 1.2], scale: [1, 1, 0.25], ground: false });
        }
      }
    },
    // a stone lantern (toro): foot, post, firebox with a glowing window, a curved roof, a jewel on top
    lantern(x, z, s = 1, y0 = 0.1) {
      const st = T(stone, n++);
      k.cyl(0.12 * s, 0.14 * s, 0.07 * s, [x, y0 + 0.035 * s, z], st, { seg: 6 });
      k.cyl(0.045 * s, 0.055 * s, 0.38 * s, [x, y0 + 0.26 * s, z], st, { seg: 8 });
      k.cyl(0.1 * s, 0.08 * s, 0.05 * s, [x, y0 + 0.47 * s, z], st, { seg: 6 });
      k.box(0.14 * s, 0.14 * s, 0.14 * s, [x, y0 + 0.565 * s, z], st);
      k.box(0.08 * s, 0.08 * s, 0.145 * s, [x, y0 + 0.57 * s, z], p.bulb, { glow: true });
      k.box(0.145 * s, 0.08 * s, 0.08 * s, [x, y0 + 0.57 * s, z], p.bulb, { glow: true });
      k.cone(0.17 * s, 0.11 * s, [x, y0 + 0.69 * s, z], st, { seg: 6 });
      k.cone(0.12 * s, 0.05 * s, [x, y0 + 0.66 * s, z], snow, { seg: 6, ground: false });
      k.sphere(0.028 * s, [x, y0 + 0.76 * s, z], st, { seg: 8 });
    },
    // a cluster of ice crystals; the middle one glows softly
    crystal(x, z, s = 1, { y = 0, glow = true } = {}) {
      for (let i = 0; i < 4; i++) {
        const a = i * 1.9 + x * 3, l = s * (i ? 0.16 + zH(i + z) * 0.1 : 0.3), tilt = i ? 0.35 : 0.05;
        const g = new THREE.OctahedronGeometry(1, 0);
        k.add(g, [x + Math.cos(a) * s * 0.06 * (i ? 1 : 0), y + l * 0.45, z + Math.sin(a) * s * 0.06 * (i ? 1 : 0)], i ? T(ice, i + 50, 0.06) : C(ice).lerp(C(p.teal), 0.3).getHex(),
          { scale: [0.045 * s, l * 0.5, 0.045 * s], rot: [Math.sin(a) * tilt, 0, -Math.cos(a) * tilt], glow: glow && !i, ground: false });
      }
    },
    // a little steaming hot pool with a stone rim and three rising wisps
    pool(x, z, r = 0.3) {
      k.cyl(r, r, 0.02, [x, 0.12, z], C(p.teal).lerp(C(ice), 0.4).getHex(), { seg: 24, ground: false, shade: 0 });
      for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2 + 0.3; k.sphere(0.055 + zH(i + x) * 0.025, [x + Math.cos(a) * (r + 0.03), 0.13, z + Math.sin(a) * (r + 0.03)], T(stone, i + 70, 0.1), { seg: 7, scale: [1.3, 0.65, 1.1] }); }
      for (let i = 0; i < 3; i++) k.sphere(0.06 - i * 0.012, [x + (i - 1) * 0.05, 0.25 + i * 0.13, z - i * 0.02], snow, { seg: 7, scale: [1.6, 0.5, 1], ground: false, shade: 0 });
    },
    // a mossy boulder
    rock(x, z, s = 0.12) {
      k.sphere(s, [x, 0.1 + s * 0.35, z], T(stone, n++, 0.1), { seg: 9, scale: [1.35, 0.65, 1.1] });
      k.sphere(s * 0.7, [x - s * 0.2, 0.1 + s * 0.72, z + s * 0.1], T(p.green, n++, 0.1), { seg: 8, scale: [1.2, 0.28, 1], ground: false });
    },
  };
  return Z;
}

const STAND = 0.35;
const FAN_R = 0.13, FAN_Y = 0.19;                       // fan paper radius, its centre above the grip (tool frame)
const REACH = 1.2, CONE0 = 0.16, CONE_K = 0.3;          // how far the air goes, the cone's start radius and widening
const BLOW = 2.0, DRAG = 1.8, FALL = 0.32;              // air gain, the feather's drag (1/s), its weight (m/s^2): sinks ~18 cm/s
const RUNS = 3, RUN_T = 12, START = new V3(0, 1.25, 0.14);
const PTS = [7, 7, 8, 8];
// rings: centre, the way through (normal), radius; sway: amplitude (m), period (s)
const ring = (x, y, z, nx, ny, nz, r = 0.115, sway = null) => ({ c: new V3(x, y, z), n: new V3(nx, ny, nz).normalize(), r, sway });
const LAYOUTS = [
  { name: 'Ring Line', rings: [ring(0.05, 1.28, -0.02, 0, 0, -1), ring(-0.14, 1.32, -0.17, 0, 0, -1), ring(0.12, 1.36, -0.32, 0, 0, -1), ring(-0.08, 1.4, -0.47, 0, 0, -1), ring(0.05, 1.44, -0.62, 0, 0, -1, 0.08)] },
  { name: 'Rising Arc', post: [0, -0.1], pts: [5, 6, 6, 7], rings: [0, 1, 2, 3, 4].map(i => { const a = (i - 2) * 0.58, R = 0.3; return ring(R * Math.sin(a), 1.26 + 0.11 * i, -0.1 - R * Math.cos(a), Math.cos(a), 0.5, Math.sin(a), [0.11, 0.09, 0.07, 0.065, 0.038][i]); }) },
  { name: 'Swaying Ring', rings: [ring(-0.05, 1.28, -0.02, 0, 0, -1), ring(0.12, 1.32, -0.17, 0, 0, -1), ring(0, 1.36, -0.33, 0, 0, -1, 0.115, { amp: 0.2, T: 5 }), ring(-0.1, 1.42, -0.48, 0, 0, -1), ring(0.05, 1.52, -0.63, 0, 0, -1, 0.083)] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted fanners: stroke strength error (fraction), aim error (rad), how far behind the feather they hold the fan (m),
// stroke rhythm (s a cycle), how much they lead the swaying ring (0..1), going too hard (x)
const BOT = { str: [0.35, 0.14, 0.11], ang: [0.4, 0.15, 0.13], gap: [0.3, 0.25, 0.23], cycle: [0.75, 0.55, 0.45], lead: [0, 0.6, 1], hard: [1.3, 1.1, 1.0] };

export default class FanBreeze extends Booth {
  static info = {
    id: 'fanfeather', name: 'Fan Breeze', icon: 'fan',
    how: 'Wave the fan to blow the feather through the rings in order. Push with the flat, come back edge-on.', ace: 'Through the gold ring at the end',
    items: 1, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.3,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const snow = p.snow ?? p.white, stone = p.stone ?? p.metal, sand = p.sand ?? p.cream;
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();
    this.rings = L.rings.map((R, i) => ({ ...R, c0: R.c.clone(), c: R.c.clone(), i, gold: i === L.rings.length - 1 }));

    // ---- a raked-sand garden, two bamboo uprights and a beam the rings hang from, stones, lanterns
    k.cyl(1.2, 1.24, 0.04, [0, 0.02, -0.4], snow, { seg: 36 });
    k.box(1.6, 0.03, 1.5, [0, 0.05, -0.55], sand, { ground: false });
    for (let i = 0; i < 9; i++) k.box(1.6, 0.004, 0.01, [0, 0.067, -1.25 + i * 0.16], new THREE.Color(sand).multiplyScalar(0.9).getHex(), { ground: false });
    for (const [x, z, s] of [[0.6, -1.2, 0.1], [-0.65, -1.05, 0.08], [0.75, 0.2, 0.06]]) k.sphere(s, [x, 0.06 + s * 0.3, z], stone, { seg: 10, scale: [1.3, 0.6, 1.1] });
    const beamY = Math.max(...this.rings.map(R => R.c.y)) + 0.45, zs = this.rings.map(R => R.c.z), z0 = Math.max(...zs) + 0.15, z1 = Math.min(...zs) - 0.15;
    for (const x of [-0.75, 0.75]) for (const z of [z0, z1]) k.cyl(0.025, 0.03, beamY, [x, beamY / 2, z], p.wood, { seg: 8 });
    for (const z of [z0, z1]) k.cyl(0.02, 0.02, 1.55, [0, beamY, z], p.wood, { rot: [0, 0, Math.PI / 2], seg: 8 });
    k.cyl(0.02, 0.02, z0 - z1, [0, beamY + 0.03, (z0 + z1) / 2], p.wood, { rot: [Math.PI / 2, 0, 0], seg: 8 });
    if (L.post) { k.cyl(0.03, 0.04, 1.4, [L.post[0], 0.7, L.post[1]], p.wood, { seg: 8 }); k.sphere(0.09, [L.post[0], 1.48, L.post[1]], p.bulb, { seg: 12, scale: [1, 1.25, 1], glow: true }); }
    for (const [x, z] of [[-0.95, 0.1], [0.95, -1.1]]) { k.cyl(0.018, 0.022, 1.3, [x, 0.65, z], p.wood, { seg: 8 }); k.sphere(0.075, [x, 1.36, z], p.bulb2, { seg: 12, scale: [1, 1.25, 1], glow: true }); }
    // the feather's little stand: a bamboo cup where the feather waits
    k.cyl(0.012, 0.015, START.y - 0.12, [START.x - 0.25, (START.y - 0.12) / 2, START.z], p.wood, { seg: 6 });
    k.cyl(0.03, 0.022, 0.05, [START.x - 0.25, START.y - 0.1, START.z], p.wood, { seg: 10 });
    this.beamY = beamY;

    // ---- the rings: paper hoops with dots for their points, a thread up to the beam (moving meshes: one can sway)
    for (const R of this.rings) {
      const col = R.gold ? p.gold : p.cloth2;
      const parts = [{ geom: new THREE.TorusGeometry(R.r, 0.011, 6, 30), color: col }, { geom: new THREE.TorusGeometry(R.r + 0.012, 0.004, 4, 30), color: R.gold ? p.yellow : p.cloth1 }];
      if (!R.gold) for (let j = 0; j <= R.i; j++) parts.push({ geom: new THREE.SphereGeometry(0.01, 6, 4), color: p.trim, pos: [(j - R.i / 2) * 0.03, -R.r - 0.025, 0] });
      R.m = new THREE.Mesh(merged(parts), this.game.material(0, 'vertex'));
      R.thread = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 1, 4).translate(0, 0.5, 0), this.game.material(p.cream, 'matte'));
      this.root.add(R.m); this.root.add(R.thread);
    }
    // ---- the feather
    const fg = merged([
      { geom: new THREE.SphereGeometry(0.045, 10, 6), color: p.white, scale: [0.45, 0.06, 1] },
      { geom: new THREE.SphereGeometry(0.03, 8, 6), color: p.cream, pos: [0, 0.002, 0.02], scale: [0.4, 0.05, 1] },
      { geom: new THREE.CylinderGeometry(0.002, 0.003, 0.11, 4), color: p.cream, pos: [0, 0.003, -0.005], rot: [Math.PI / 2, 0, 0] },
    ]);
    this.feather = new THREE.Mesh(fg, this.game.material(0, 'vertex'));
    this.root.add(this.feather);
    this.f = { p: START.clone(), v: new V3(), state: 'wait', t: 0, next: 0, spin: 0 };
    this.fanPrev = null; this.fanV = new V3();
    this.t = 0;
    this._place(0);
    this.onStep(dt => this._step(dt));
    this._decor();
  }

  // ---- round six: a timber gate behind the rings, raked sand, an ice cliff with bamboo and a stone lantern, a hot pool,
  // crystals, and a little snow-owl perched on the far post (where the feathers come from). All static, nothing collides.
  _decor() {
    const k = this.kit, p = this.pal, Z = this.zen = zen(k, p);
    Z.gate({ x: 1.06, z: -1.35, h: 2.3 });
    Z.rake(-1.15, 1.15, -1.42, -2.05, { step: 0.11 });
    Z.cliff(-1.2, 1.2, -2.25, { h: 1.25 });
    Z.bamboo(0.85, -1.75, { n: 6, h: 2.3 });
    Z.bamboo(-1.0, -1.55, { n: 3, h: 1.8, r: 0.12 });
    Z.lantern(-0.62, -1.75, 1.0);
    Z.pool(0.15, -1.82, 0.24);
    Z.crystal(-0.2, -2.0, 1.0); Z.crystal(0.55, -1.98, 0.75, { glow: false });
    Z.rock(-0.95, -1.95, 0.09);
    // the snow-owl on the far lantern post: a round body, a face disc, two amber eyes, ear tufts
    const ox = 0.95, oy = 1.46, oz = -1.1;
    k.cyl(0.05, 0.05, 0.02, [ox, oy - 0.02, oz], Z.timber, { seg: 10, ground: false });
    k.sphere(0.075, [ox, oy + 0.07, oz], Z.snow, { seg: 12, scale: [1, 1.15, 0.95], ground: false });
    k.sphere(0.055, [ox, oy + 0.15, oz + 0.02], Z.snow, { seg: 12, ground: false });
    k.cyl(0.042, 0.042, 0.01, [ox, oy + 0.15, oz + 0.068], p.cream, { rot: [Math.PI / 2, 0, 0], seg: 14, ground: false });
    for (const s of [-1, 1]) {
      k.sphere(0.012, [ox + s * 0.02, oy + 0.158, oz + 0.075], p.yellow, { seg: 8, ground: false });
      k.sphere(0.006, [ox + s * 0.02, oy + 0.158, oz + 0.085], p.dark, { seg: 6, ground: false });
      k.cone(0.014, 0.04, [ox + s * 0.035, oy + 0.205, oz + 0.02], Z.snow, { seg: 5, rot: [0, 0, -s * 0.35], ground: false });
      k.sphere(0.035, [ox + s * 0.06, oy + 0.06, oz - 0.005], Z.T(p.cream, s + 4, 0.04), { seg: 8, scale: [0.4, 1.1, 0.9], ground: false });
    }
    k.cone(0.008, 0.02, [ox, oy + 0.135, oz + 0.075], p.gold, { seg: 5, rot: [Math.PI, 0, 0], ground: false });
    this.onStep(dt => Z.glow(dt));
  }
  award(points, label, pos) { super.award(points, label, pos); this.zen?.flash(); }
  makeAce(pos) { const was = this.ace; super.makeAce(pos); if (!was) this.zen?.flash(true); }

  // ------------------------------------------------------------------ the fan (a tool)
  makeItem() {
    const p = this.pal, ribs = [];
    for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.4; ribs.push({ geom: new THREE.CylinderGeometry(0.0018, 0.0018, FAN_R * 0.95, 3), color: p.wood, pos: [Math.sin(a) * FAN_R * 0.47, FAN_Y - 0.06 + Math.cos(a) * FAN_R * 0.47, 0.003], rot: [0, 0, -a] }); }
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.011, 0.013, 0.17, 8), color: p.wood, pos: [0, 0.01, 0] },
      { geom: new THREE.CylinderGeometry(FAN_R, FAN_R, 0.004, 30), color: p.cloth2, pos: [0, FAN_Y, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(FAN_R, 0.004, 4, 30), color: p.trim, pos: [0, FAN_Y, 0] },
      { geom: new THREE.CircleGeometry(0.045, 20), color: p.cloth1, pos: [0.03, FAN_Y + 0.03, -0.0025], rot: [0, Math.PI, 0] },
      ...ribs,
      // Jupiter painted on the paper (both faces), a little moon, a binding at the neck and a tassel on the end
      ...[1, -1].flatMap(f => [
        { geom: new THREE.CircleGeometry(0.052, 22), color: p.accent, pos: [-0.015, FAN_Y + 0.012, f * 0.0026], rot: [0, f > 0 ? 0 : Math.PI, 0] },
        ...[[0.02, 0.09, p.cream], [-0.005, 0.1, p.cream], [-0.028, 0.085, p.red]].map(([y, w, c]) => ({ geom: new THREE.PlaneGeometry(w, 0.009), color: c, pos: [-0.015, FAN_Y + 0.012 + y, f * 0.0029], rot: [0, f > 0 ? 0 : Math.PI, 0] })),
        { geom: new THREE.CircleGeometry(0.011, 12), color: p.white, pos: [0.06, FAN_Y + 0.07, f * 0.0026], rot: [0, f > 0 ? 0 : Math.PI, 0] },
      ]),
      { geom: new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10), color: p.trim, pos: [0, FAN_Y - FAN_R - 0.005, 0] },
      { geom: new THREE.TorusGeometry(0.012, 0.0025, 4, 10), color: p.gold, pos: [0, -0.078, 0], rot: [0, Math.PI / 2, 0] },
      { geom: new THREE.CylinderGeometry(0.003, 0.003, 0.05, 4), color: p.trim, pos: [0, -0.11, 0] },
      { geom: new THREE.ConeGeometry(0.01, 0.04, 8), color: p.trim, pos: [0, -0.15, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.3, 1.2, STAND - 0.2], [{ type: 'capsule', r: 0.013, hh: 0.085, pos: new V3(0, 0.01, 0) }], { mat: 'wood', mass: 0.08 });
    return this.tool = this.item(t, { kind: 'fan', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.1 });
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.run = 0; this.awarded = 0; this.raw = 0; this.best = 0; this.passedAll = 0; this.ended = false; this.t = 0;
    this._newFeather(0.6);
    this.detail = '';
  }
  _newFeather(wait) {
    const f = this.f;
    f.p.copy(START); f.v.set(0, 0, 0); f.state = 'wait'; f.t = 0; f.next = 0; f.wait = wait;
  }

  // the fan's paper: centre and facing (booth-local), for this physics step
  _fan() {
    const it = this.tool;
    const a = clamp(1 - (this.game.phys.acc - 1 / 120) / Math.max(1e-3, it.fdt), 0, 1);
    const p = new V3().lerpVectors(it.from.p, it.to.p, a), q = new Q().slerpQuaternions(it.from.q, it.to.q, a).premultiply(this.invQ);
    p.applyMatrix4(this.inv);
    return { c: new V3(0, FAN_Y, 0).applyQuaternion(q).add(p), n: new V3(0, 0, -1).applyQuaternion(q) };
  }
  _ringC(R, t) { if (!R.sway) return R.c0; return R.c0.clone().add(new V3(R.sway.amp * Math.sin(t * 2 * Math.PI / R.sway.T), 0, 0)); }

  // ------------------------------------------------------------------ physics rate: the air, the feather, the rings
  _step(dt) {
    this.t += dt;
    for (const R of this.rings) R.c = this._ringC(R, this.t);
    const f = this.f, held = this.tool.state === 'held';
    let air = new V3();
    if (held) {
      const F = this._fan();
      if (this.fanPrev) this.fanV.lerp(F.c.clone().sub(this.fanPrev).multiplyScalar(1 / dt), clamp(dt / 0.03, 0, 1));
      this.fanPrev = F.c.clone();
      const push = this.fanV.dot(F.n), dir = F.n.clone().multiplyScalar(Math.sign(push) || 1);
      const rel = f.p.clone().sub(F.c), along = rel.dot(dir), lat = rel.clone().addScaledVector(dir, -along).length();
      const w = CONE0 + CONE_K * Math.max(0, along);
      if (along > -0.01 && along < REACH && lat < w) {
        const k = (1 - along / REACH) * (1 - (lat / w) ** 2);
        air.addScaledVector(dir, Math.abs(push) * BLOW * k);
      }
    } else { this.fanPrev = null; this.fanV.set(0, 0, 0); }
    const playing = this.state === 'play' && !this.ended;
    if (f.state === 'wait') {
      // it hangs still at its stand until you pick up the fan, then floats free after a moment
      f.p.copy(START).add(new V3(0, 0.01 * Math.sin(this.t * 1.5), 0)); f.v.set(0, 0, 0);
      if (playing && held) { f.wait -= dt; if (f.wait <= 0 || air.lengthSq() > 0.01) { f.state = 'fly'; f.t = 0; } }
      return;
    }
    if (f.state !== 'fly') { if (f.state === 'gone') { f.t += dt; if (f.t > 1.0 && playing) this._newFeather(0.8); } return; }
    f.t += dt;
    f.v.add(new V3(0, -FALL * dt, 0)).add(air.clone().sub(f.v).multiplyScalar(clamp(DRAG * dt, 0, 1)));
    const prev = f.p.clone();
    f.p.addScaledVector(f.v, dt);
    // rings, in order, through their face
    for (const R of this.rings) {
      const a = prev.clone().sub(R.c).dot(R.n), b = f.p.clone().sub(R.c).dot(R.n);
      if (!(a < 0 && b >= 0)) continue;
      const x = prev.clone().lerp(f.p, a / (a - b)), off = x.sub(R.c).length();
      if (off > R.r - 0.008) continue;
      if (R.i === f.next) this._through(R);
    }
    if (f.p.y < 0.45 || f.p.y > 2.5 || Math.abs(f.p.x) > 1.3 || f.p.z < -1.7 || f.p.z > 1.0 || f.t > RUN_T) this._done(f.p.y < 0.45 ? 'snow' : f.t > RUN_T ? 'time' : 'away');
  }

  _through(R) {
    const f = this.f, at = this.kit.toWorld(R.c.clone().add(new V3(0, R.r + 0.08, 0)));
    f.next++;
    this.log.push({ ev: 'ring', i: R.i, run: this.run, t: +this.turnTime.toFixed(2) });
    this.game.audio?.play(R.gold ? 'bell' : 'ding', { pos: at, strength: R.gold ? 0.8 : 0.45 });
    this.tool.hand?.pulse(0.35, 30);
    if (this.state !== 'play' || this.ended) return;
    if (R.gold) {
      this.makeAce(at);
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.detail = 'Through the gold ring!';
      f.state = 'done'; this.ended = true;
      this.later(1.5, () => this.clear());
      return;
    }
    this.raw += (this.L.pts || PTS)[R.i];
    const total = Math.min(99, Math.round(this.raw));
    if (total > this.awarded) { this.award(total - this.awarded, `ring ${R.i + 1}`, at); this.awarded = total; }
    this.game.fx?.burst?.('sparkle', at, this.pal.cloth1, 0.5);
  }
  _done(why) {
    const f = this.f;
    this.log.push({ ev: 'feather', why, rings: f.next, run: this.run, t: +this.turnTime.toFixed(2) });
    this.best = Math.max(this.best, f.next);
    f.state = 'gone'; f.t = 0;
    this.run++;
    this.detail = `best feather: ${this.best} ring${this.best === 1 ? '' : 's'}`;
    if (this.state === 'play' && !this.ended) {
      this.game.audio?.play('whoosh', { pos: this.kit.toWorld(f.p), strength: 0.2 });
      if (this.run >= RUNS) { this.ended = true; this.later(0.8, () => this.clear()); }
      else this.game.fx?.say?.(`Feather ${this.run + 1} of ${RUNS}`, this.kit.toWorld([START.x, START.y + 0.25, START.z]));
    }
  }

  // ------------------------------------------------------------------ per frame
  tick(dt) {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.15) this.toTray(tool);
    if (this.state === 'play' && this.turnTime > 80 && !this.ended) { this.ended = true; this.later(0.3, () => this.clear()); }
    this._place(dt);
  }
  idleTick(dt) { this._place(dt); }
  _place(dt) {
    const f = this.f;
    for (const R of this.rings) {
      const c = this._ringC(R, this.t);
      R.m.position.copy(c);
      R.m.quaternion.setFromUnitVectors(new V3(0, 0, 1), R.n);
      const top = c.clone().add(new V3(0, R.r, 0)), len = this.beamY - top.y;
      R.thread.position.copy(top); R.thread.scale.set(1, len, 1);
      R.thread.quaternion.setFromUnitVectors(new V3(0, 1, 0), new V3(R.sway ? (R.c0.x - c.x) * 0 : 0, len, 0).normalize());
    }
    // the feather: hidden while it's gone, tilting with its drift and turning slowly
    this.feather.visible = f.state !== 'gone';
    f.spin += (dt || 0) * (0.6 + f.v.length() * 3);
    this.feather.position.copy(f.p);
    this.feather.rotation.set(clamp(-f.v.z * 1.5, -0.6, 0.6) + 0.2 * Math.sin(f.spin * 0.7), f.spin, clamp(f.v.x * 1.5, -0.6, 0.6));
  }

  afterThrow(item) { if (item === this.tool) this.toTray(item); }
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return [this.kit.toWorld(this.f.p)]; }

  // ------------------------------------------------------------------ a scripted player
  // Picks up the fan and, for each feather, works out which way it should be going (toward a point just past the next
  // ring, through its face), holds the fan a little behind it on the far side from there, strokes with the face along
  // that line (harder for a bigger change, with a skill-sized error), then brings the fan back edge-on.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', sg = this.side || 1;
    const G = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    P.lead = clamp(P.lead, 0, 1);
    const shoulder = new V3(0.18 * sg, 1.4 + (this.fitY || 0), STAND);
    await d.grab(side, this.tool, this.kit.toWorld([0.15 * sg, 1.15, STAND - 0.2]));
    const f = this.f;
    let fc = this._fan().c.clone(), fq = new Q(), phase = 'aim', pt = 0, dir = new V3(0, 0, -1), sv = 0, back = new V3(), strokeT = 0.16;
    const faceTo = (n, edge) => { const q = new Q().setFromUnitVectors(new V3(0, 0, -1), n); if (edge) q.multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), Math.PI / 2)); return q; };
    const goTo = (goal, v, dt) => { const dv = goal.clone().sub(fc), l = dv.length(), s = v * dt; if (l > s) fc.addScaledVector(dv, s / l); else fc.copy(goal); return l; };
    await d.custom(side, (h, t, dt) => {
      if (!alive()) return true;
      pt += dt;
      if (f.state === 'fly') {
        const R = this.rings[Math.min(f.next, this.rings.length - 1)];
        let c = R.c;
        if (R.sway) c = this._ringC(R, this.t + P.lead * Math.min(1.5, c.distanceTo(f.p) / 0.3));
        // where it should head: a point a little behind the ring's face (so it comes through square), then through
        // (on the wrong side of it: back round the rim first)
        const pre = c.clone().addScaledVector(R.n, -0.12), rel = f.p.clone().sub(c), side = rel.dot(R.n);
        let aimAt;
        if (side > -0.03) { const lat = rel.clone().addScaledVector(R.n, -side); if (lat.lengthSq() < 1e-6) lat.set(0, 1, 0); aimAt = c.clone().addScaledVector(R.n, -0.15).addScaledVector(lat.normalize(), side > 0.01 ? R.r + 0.1 : 0); }
        else aimAt = f.p.distanceTo(pre) > 0.07 && side < -0.12 ? pre : c.clone().addScaledVector(R.n, 0.15);
        const want = aimAt.clone().sub(f.p); const dl = want.length();
        want.setLength(clamp(dl * 1.0, 0.12, 0.3)).add(new V3(0, FALL / DRAG, 0));   // (a little extra up for the fall)
        // the air it needs: the speed we want plus a bit more to correct the speed it has (the feather takes on the air's speed)
        const A = want.clone().add(want.clone().sub(f.v).multiplyScalar(0.6));
        if (phase === 'aim') {
          dir.copy(A).normalize();
          const a = P.ang * G(); dir.applyAxisAngle(new V3(0, 1, 0), a).applyAxisAngle(new V3(1, 0, 0).applyAxisAngle(new V3(0, 1, 0), a), P.ang * 0.6 * G()).normalize();
          const behind = f.p.clone().addScaledVector(dir, -P.gap);
          // keep the fan within reach of the shoulder
          const off = behind.clone().sub(shoulder); if (off.length() > REACH * 0.75) behind.copy(shoulder).addScaledVector(off.normalize(), REACH * 0.75);
          // move into place edge-on to the way it moves (so the move itself doesn't blow), round the feather, then turn
          // the face to it
          let via = behind;
          const seg = behind.clone().sub(fc), sl = seg.length();
          if (sl > 0.05) {
            const u = clamp(f.p.clone().sub(fc).dot(seg) / (sl * sl), 0, 1), near = fc.clone().addScaledVector(seg, u);
            if (near.distanceTo(f.p) < 0.14) { const side = near.clone().sub(f.p); if (side.lengthSq() < 1e-6) side.set(0, -1, 0); via = f.p.clone().add(side.setLength(0.2)); }
            fq.slerp(faceTo(via.clone().sub(fc).normalize(), true), clamp(dt * 16, 0, 1));
          }
          goTo(via, 1.2, dt);
          if (fc.distanceTo(behind) < 0.02 || pt > 0.6) { phase = 'turn'; pt = 0; }
        } else if (phase === 'turn') {
          fq.slerp(faceTo(dir, false), clamp(dt * 25, 0, 1));
          if (pt > 0.09) {
            phase = 'stroke'; pt = 0;
            const far = Math.max(0, f.p.clone().sub(fc).dot(dir));
            sv = clamp(A.length() / (BLOW * Math.max(0.3, 1 - far / REACH) * 0.4) * P.hard * (1 + P.str * G()), 0.2, 2.4);
          }
        } else if (phase === 'stroke') {
          fc.addScaledVector(dir, sv * Math.sin(Math.PI * pt / strokeT) * Math.PI / 2 * dt);
          if (pt >= strokeT) { phase = 'back'; pt = 0; back.copy(dir); }
        } else if (phase === 'back') {
          fq.slerp(faceTo(back, true), clamp(dt * 20, 0, 1));
          if (pt > 0.08) fc.addScaledVector(back, -0.6 * dt);
          if (pt > Math.max(0.15, P.cycle - strokeT)) { phase = 'aim'; pt = 0; }
        }
      } else { goTo(START.clone().add(new V3(0.05 * sg, -0.05, 0.25)), 0.8, dt); fq.slerp(faceTo(new V3(0, 0, -1), true), clamp(dt * 8, 0, 1)); phase = 'aim'; pt = 0; }
      // the hand holds the fan's handle below its paper
      const hp = fc.clone().sub(new V3(0, FAN_Y, 0).applyQuaternion(fq));
      h.pos.copy(this.kit.toWorld(hp)); h.quat.copy(this.rootQ).multiply(fq);
      h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return false;
    });
  }
}

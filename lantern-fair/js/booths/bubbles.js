// BUBBLE GARDEN: a big bubble wand and a tub of soap on a stand at your side, and a garden of hoops hanging on wires
// downwind. Dip the wand in the soap (a shimmer, a slurp), lift it out and sweep it slowly through the air: a bubble
// grows out of the hoop for as long as you keep it moving gently. Stop, and the bubble lets go and floats away on the
// breeze, sinking a little and wobbling. Float it through the hanging hoops. Six dips a turn, one bubble each.
// Real-life trick (giant bubbles): move the wand slowly and smoothly, never jerk it; a fast sweep tears the film. Then
// let the wind do the work: you don't throw a bubble, you choose where to let it go. Read the ribbons for the breeze,
// release upwind of the hoop and a little above it (bubbles sink), and pick your size: a big bubble drifts slowly and
// keeps its line, a small one is quick and twitchy but fits through a hoop more easily.
// Here: like a real film, only air that passes through the hoop blows a bubble, so it is the wand's speed through the
// hoop's face that counts (wave it sideways, face on; carry it edge-on and nothing grows). Between 0.2 and 1.5 m/s
// through the face the bubble grows (faster sweeps grow it faster); past 1.5 m/s the film pops (that dip is used up).
// Slow the wand below 0.12 m/s and a bubble of at least 6 cm lets go (at 20 cm it lets go by itself). A film left
// waiting on the wand for 7 s dries and bursts. Free bubbles ride the breeze, sink 3 to 6 cm a second, wobble, and pop
// when they touch anything solid (a hoop's rim, a post, the ground, the wand once they've floated clear of it, the
// nets), when they drift past the last hoop, or after 15 s. A bubble counts through a hoop when its middle crosses inside
// the hoop without touching the rim, so a big bubble needs a more central line. One bubble can pass several hoops.
// Points: near hoop 15, middle 18, far 22 (99 at most). ACE: one bubble through the little gold hoop at the back.
// Layouts: Gentle Breeze (a steady breeze straight down the garden), Swirl (the breeze swings slowly left and right:
// watch the ribbons and let go at the right moment), High Hoops (the hoops hang high; a warm lantern on the lawn sends
// up a column of warm air that lifts a bubble passing over it).
import { THREE, V3, Q, clamp, RAPIER } from '../core/util.js';
import { merged } from '../core/kit.js';
import { G, groups } from '../core/phys.js';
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

const STAND = 0.3;
const WD = 0.36, WR = 0.1;                       // wand: hoop centre from the grip, hoop radius
const TUB = { x: 0.48, z: -0.32, y: 0.9, r: 0.19 };   // soap tub on its stand: centre, soap surface, inner radius
const R0 = 0.025, MIN_R = 0.06, MAX_R = 0.2;     // film bulge, smallest bubble that lets go, biggest
const GROW = 0.16, GROW_MIN = 0.2, POP_V = 1.5, STOP_V = 0.12;   // radius grown per metre swept, speeds (m/s)
const LIFE = 15, DIPS = 6;
const QUERY = groups(G.ITEM, G.STATIC | G.PROP | G.ITEM | G.TOOL);
const W = 3.6, D = 6, H = 2.8;

// hoops: booth-local centre, radius, points (0 = the gold hoop)
const hp = (x, y, z, r, pts) => ({ c: new V3(x, y, z), r, pts });
const LAYOUTS = [
  { name: 'Gentle Breeze', wind: 'steady', hoops: [hp(-0.45, 1.35, -1.9, 0.27, 15), hp(0.42, 1.55, -2.7, 0.25, 18), hp(-0.12, 1.75, -3.6, 0.24, 22), hp(0.34, 1.3, -4.7, 0.15, 0)] },
  { name: 'Swirl', wind: 'swirl', hoops: [hp(0.0, 1.4, -1.8, 0.32, 15), hp(-0.56, 1.5, -3.0, 0.3, 18), hp(0.62, 1.62, -3.25, 0.27, 22), hp(-0.05, 1.3, -4.6, 0.235, 0)] },
  { name: 'High Hoops', wind: 'steady', lift: { x: 0, z: -1.4, r: 0.7, v: 0.55 }, hoops: [hp(-0.55, 1.75, -2.2, 0.34, 15), hp(0.6, 1.9, -3.0, 0.29, 18), hp(-0.52, 2.08, -3.9, 0.25, 22), hp(0.05, 2.25, -4.9, 0.155, 0)] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const ry = a => new Q().setFromAxisAngle(new V3(0, 1, 0), a);
// scripted players: where they let go (m, error), how well they read the breeze (0 = ignores it .. 1), sweep speed and its
// spread (m/s), bubble size they aim for (m) and its spread (share), going for the gold hoop (bubbles tried), reaction (s)
const BOT = { pos: [0.12, 0.085, 0.055], read: [0.4, 0.8, 1], sweep: [0.9, 0.75, 0.6], sweepSd: [0.3, 0.18, 0.06], size: [0.1, 0.1, 0.1], sizeSd: [0.35, 0.2, 0.06], gold: [0.12, 1.2, 1.6], react: [0.5, 0.3, 0.15] };

// The breeze (booth-local m/s) at wind-time t.
function windAt(L, t, out = new V3()) {
  if (L.wind === 'seen') return windAt(L.real, t, out).multiplyScalar(L.k).addScaledVector(L.seen, 1 - L.k);   // (a scripted player's guess: partly the breeze as it blows right now)
  if (L.wind === 'swirl') { const a = 0.22 * Math.sin(2 * Math.PI * t / 18); return out.set(0.42 * Math.sin(a), 0, -0.42 * Math.cos(a)); }
  return out.set(0.03 * Math.sin(0.31 * t), 0, -(0.42 + 0.05 * Math.sin(0.53 * t)));
}
// One step of a free bubble (booth-local): relax toward the breeze, sink, wobble, the warm lantern's lift.
function bubbleStep(L, b, dt, t) {
  const s = clamp((b.r - MIN_R) / (MAX_R - MIN_R), 0, 1);
  const w = windAt(L, t).multiplyScalar(1.15 - 0.4 * s);
  w.y = -(0.03 + 0.03 * (1 - s));
  w.x += 0.035 * Math.sin(2.3 * b.age + b.ph); w.y += 0.03 * Math.sin(1.7 * b.age + 2 * b.ph);
  if (L.lift) { const d = Math.hypot(b.p.x - L.lift.x, b.p.z - L.lift.z); if (d < L.lift.r) w.y += L.lift.v * (1 - (d / L.lift.r) ** 4); }
  const k = 1 - Math.exp(-dt / (0.6 + 0.7 * s));
  b.v.lerp(w, k);
  b.p.addScaledVector(b.v, dt);
  b.age += dt;
}

// A soap-film material: clear in the middle, rainbow toward the edge (thin-film colours), bright highlights.
function filmMaterial() {
  const m = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0xffffff, shininess: 120, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      { float f = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
        vec3 rb = 0.5 + 0.5 * cos(6.2832 * (f * 1.7 + vec3(0.0, 0.33, 0.67)));
        gl_FragColor.rgb = gl_FragColor.rgb * 0.7 + rb * (0.25 + 0.6 * f);
        gl_FragColor.a = clamp(0.08 + 0.75 * f * f + gl_FragColor.a * 0.3, 0.0, 0.9); }`);
  };
  m.customProgramCacheKey = () => 'soapfilm';
  return m;
}

export default class BubbleGarden extends Booth {
  static info = {
    id: 'bubbles', name: 'Bubble Garden', icon: 'bubble',
    how: 'Dip the wand, sweep it slowly to grow a bubble, stop to let it go. Float bubbles through the hoops!', ace: 'A bubble through the gold hoop',
    items: 1, shell: { w: W, d: D, h: H, counter: false }, wrap: 1.2,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();
    this.hoops = L.hoops;
    this.lastZ = Math.min(...L.hoops.map(h => h.c.z));      // past the last hoop a bubble has nothing left to do: it drifts off and pops

    // ---- the lawn: grass down the garden, flowers along the fences, stepping stones
    k.box(W - 0.1, 0.02, D - 0.5, [0, 0.11, -(D + 0.5) / 2], p.green, { ground: false });
    for (let i = 0; i < 14; i++) {
      const s = i % 2 ? 1 : -1, z = -0.8 - i * 0.37, x = s * (W / 2 - 0.2 - (i % 3) * 0.06);
      k.cyl(0.005, 0.005, 0.2, [x, 0.22, z], p.green, { seg: 4 });
      k.sphere(0.035, [x, 0.33, z], [p.pink, p.yellow, p.purple, p.white][i % 4], { seg: 8 });
    }
    for (let i = 0; i < 5; i++) k.cyl(0.16, 0.17, 0.03, [(i % 2 ? 0.12 : -0.12), 0.125, -1.0 - i * 0.85], p.cream, { seg: 14, ground: false });

    // ---- the soap tub on its stand
    k.cyl(0.03, 0.04, TUB.y - 0.12, [TUB.x, (TUB.y - 0.12) / 2, TUB.z], p.post, { seg: 8, collide: true, mat: 'wood' });
    k.cyl(0.16, 0.2, 0.04, [TUB.x, 0.02, TUB.z], p.post, { seg: 14 });
    k.lathe([[TUB.r - 0.02, TUB.y - 0.17], [TUB.r + 0.01, TUB.y - 0.16], [TUB.r + 0.025, TUB.y + 0.04], [TUB.r + 0.01, TUB.y + 0.05]], [TUB.x, 0, TUB.z], p.cloth1, { seg: 24 });
    k.torus(TUB.r + 0.018, 0.01, [TUB.x, TUB.y + 0.045, TUB.z], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 28, tseg: 5 });
    k.cyl(TUB.r, TUB.r, 0.012, [TUB.x, TUB.y - 0.006, TUB.z], new THREE.Color(p.white).lerp(new THREE.Color(p.purple), 0.12).getHex(), { seg: 24, ground: false, glow: true });
    for (let i = 0; i < 4; i++) { const a = i * 1.7; k.sphere(0.02 + i * 0.006, [TUB.x + Math.cos(a) * 0.09, TUB.y + 0.01, TUB.z + Math.sin(a) * 0.09], p.white, { seg: 8, scale: [1, 0.5, 1], ground: false }); }
    k.colCyl(TUB.r + 0.02, 0.02, [TUB.x, TUB.y - 0.16, TUB.z], null, 'plastic');
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; k.colBox(2 * Math.PI * (TUB.r + 0.02) / 12 * 1.1, 0.2, 0.02, [TUB.x + Math.sin(a) * (TUB.r + 0.02), TUB.y - 0.06, TUB.z + Math.cos(a) * (TUB.r + 0.02)], [0, a, 0], 'plastic'); }

    // ---- the hoops on their wires (solid rims: a bubble that touches one pops)
    for (const h of this.hoops) {
      const gold = !h.pts, col = gold ? p.gold : [p.cloth1, p.accent, p.purple][this.hoops.indexOf(h) % 3];
      k.torus(h.r, gold ? 0.016 : 0.02, h.c.toArray(), col, { collide: true, mat: 'wood', seg: 36, tseg: 6, ground: false });
      if (gold) k.torus(h.r + 0.03, 0.006, h.c.toArray(), p.bulb2, { seg: 36, tseg: 4, glow: true });
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.sphere(0.012, [h.c.x + Math.cos(a) * h.r, h.c.y + Math.sin(a) * h.r, h.c.z + 0.02], i % 2 ? p.bulb : p.bulb2, { seg: 6, glow: true }); }
      const top = h.c.y + h.r, wy = H + 0.15;
      k.cyl(0.003, 0.003, wy - top, [h.c.x, (wy + top) / 2, h.c.z], p.dark, { seg: 4, ground: false });
      k.box(W, 0.008, 0.008, [0, wy, h.c.z], p.dark, { ground: false });
      // a little flag with the hoop's points: dots (1 to 3) or a star for gold
      const n = gold ? 0 : this.hoops.indexOf(h) + 1;
      for (let i = 0; i < n; i++) k.sphere(0.022, [h.c.x + (i - (n - 1) / 2) * 0.06, top + 0.08, h.c.z], p.white, { seg: 8, glow: true });
      if (gold) k.sphere(0.04, [h.c.x, top + 0.09, h.c.z], p.gold, { seg: 10, glow: true });
    }
    for (const s of [-1, 1]) for (const z of [-1.5, -3.0, -4.5]) k.cyl(0.035, 0.04, H + 0.2, [s * (W / 2 - 0.05), (H + 0.2) / 2, z], p.post, { seg: 8, collide: true, mat: 'wood' });
    // the warm lantern (High Hoops): a glowing bowl on a low stand, rings of shimmer above it
    if (L.lift) {
      const { x, z } = L.lift;
      k.cyl(0.05, 0.08, 0.32, [x, 0.27, z], p.metal, { seg: 10, collide: true, mat: 'metal' });
      k.lathe([[0.05, 0.42], [0.17, 0.5], [0.2, 0.58]], [x, 0, z], p.metal, { seg: 16, collide: true });
      k.sphere(0.13, [x, 0.56, z], p.bulb, { seg: 12, scale: [1, 0.45, 1], glow: true });
      for (const [y, r] of [[1.0, 0.22], [1.45, 0.3], [1.9, 0.38]]) k.torus(r, 0.004, [x, y, z], p.bulb2, { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 3, glow: true });
    }
    // ---- ribbons on two tall poles show the breeze (moving parts)
    this.ribbons = [];
    for (const s of [-1, 1]) {
      const x = s * 1.0, z = -0.9;
      k.cyl(0.02, 0.025, 2.35, [x, 1.175, z], p.post, { seg: 8 });
      k.sphere(0.03, [x, 2.37, z], p.gold, { seg: 8 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.06, 0.004).translate(0.2, 0, 0), this.game.material(s < 0 ? p.cloth1 : p.accent, 'matte'));
      m.position.set(x, 2.3, z);
      this.root.add(m); this.ribbons.push(m);
    }

    // ---- bubbles: one mesh per dip
    this.film = filmMaterial();
    const sg = new THREE.SphereGeometry(1, 22, 14);
    this.bubbles = [];
    for (let i = 0; i < DIPS; i++) {
      const mesh = new THREE.Mesh(sg, this.film);
      mesh.visible = false; mesh.renderOrder = 5;
      this.root.add(mesh);
      this.bubbles.push({ i, mesh, state: 'idle', p: new V3(), v: new V3(), r: R0, age: 0, ph: i * 1.9, passed: new Set(), prev: new V3() });
    }
    this.wt = 0; this.cur = null; this.dipsLeft = DIPS; this.hv = new V3(); this.dir = new V3(1, 0, 0); this.prevC = null;
    this.ball = new RAPIER.Ball(0.1);
    this.onStep(dt => this._step(dt));
    this._decor();
  }

  // ---- round six: at the far end of the garden, past the gold hoop, a timber gate frames a little ice cove: an ice cliff
  // in front of the backboard, bamboo in both corners, stone lanterns, a hot pool on raked sand, crystals; stepping stones
  // and a soap-bubble lantern by the fence. All static, nothing collides (the gate stands behind every hoop).
  _decor() {
    const k = this.kit, p = this.pal, Z = this.zen = zen(k, p);
    Z.gate({ x: 1.45, z: -5.38, h: 2.45, rope: false });
    Z.rake(-1.7, 1.7, -5.45, -5.9, { step: 0.1 });
    Z.cliff(-1.75, 1.75, -5.82, { h: 1.25, d: 0.28 });
    Z.bamboo(-1.45, -5.0, { n: 6, h: 2.5 });
    Z.bamboo(1.5, -4.85, { n: 5, h: 2.3 });
    Z.lantern(-1.05, -5.58, 1.1); Z.lantern(1.1, -5.6, 1.0);
    Z.pool(0.0, -5.62, 0.26);
    Z.crystal(-0.6, -5.66, 1.0); Z.crystal(0.62, -5.7, 0.8, { glow: false });
    Z.rock(-1.55, -3.6, 0.1); Z.rock(1.58, -2.4, 0.09);
    // little snow drifts along the fences, tinted
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1; k.sphere(0.16, [s * (W / 2 - 0.12), 0.11, -1.2 - i * 0.55], Z.T(Z.snow, i, 0.03), { seg: 10, scale: [1, 0.3, 2.2], ground: false, shade: 0.05 }); }
    // a bubble lantern by the right fence: a paper globe with soap-film rings painted on it
    const lx = W / 2 - 0.3, lz = -0.45;
    k.cyl(0.015, 0.02, 1.15, [lx, 0.575, lz], Z.timber, { seg: 7 });
    k.sphere(0.085, [lx, 1.22, lz], p.bulb2, { seg: 14, glow: true });
    for (const [y, r] of [[1.22, 0.087], [1.18, 0.08], [1.26, 0.08]]) k.torus(r, 0.003, [lx, y, lz], [p.pink, p.purple, p.cloth1][Math.round((y - 1.18) * 25)], { rot: [Math.PI / 2, 0, 0], seg: 20, tseg: 3, ground: false });
    k.cyl(0.035, 0.035, 0.02, [lx, 1.31, lz], p.dark, { seg: 10, ground: false });
    this.onStep(dt => Z.glow(dt));
  }
  award(points, label, pos) { super.award(points, label, pos); this.zen?.flash(); }
  makeAce(pos) { const was = this.ace; super.makeAce(pos); if (!was) this.zen?.flash(true); }

  // ------------------------------------------------------------------ the wand (a tool)
  makeItem() {
    const p = this.pal, hl = WD - WR;
    const parts = [
      { geom: new THREE.CylinderGeometry(0.012, 0.016, hl + 0.1, 8), color: p.cloth2, pos: [0, 0, 0.06 - (hl + 0.1) / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.019, 0.019, 0.11, 10), color: p.cloth1, pos: [0, 0, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.022, 10, 8), color: p.yellow, pos: [0, 0, 0.065] },
      { geom: new THREE.TorusGeometry(WR, 0.008, 8, 32), color: p.accent, pos: [0, 0, -WD], rot: [0, Math.PI / 2, 0] },
    ];
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; parts.push({ geom: new THREE.SphereGeometry(0.0095, 6, 5), color: i % 2 ? p.pink : p.yellow, pos: [0, Math.cos(a) * WR, -WD + Math.sin(a) * WR] }); }
    // a cord wrap on the grip, a glass bead and a collar where the stem meets the hoop, two ribbons from the end
    for (let i = 0; i < 5; i++) parts.push({ geom: new THREE.TorusGeometry(0.0195, 0.003, 4, 12), color: p.cream, pos: [0, 0, -0.04 + i * 0.02] });
    parts.push({ geom: new THREE.SphereGeometry(0.017, 10, 8), color: p.glass, pos: [0, 0, -0.2] });
    parts.push({ geom: new THREE.CylinderGeometry(0.014, 0.018, 0.025, 10), color: p.trim, pos: [0, 0, -WD + WR + 0.01], rot: [Math.PI / 2, 0, 0] });
    for (const s of [-1, 1]) parts.push({ geom: new THREE.BoxGeometry(0.012, 0.11, 0.002), color: s < 0 ? p.pink : p.cloth1, pos: [s * 0.008, -0.05, 0.085], rot: [0.25, 0, s * 0.2] });
    const geo = merged(parts);
    const shapes = [{ type: 'capsule', r: 0.015, hh: (hl + 0.06) / 2, pos: new V3(0, 0, 0.03 - (hl + 0.06) / 2), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }];
    const n = 10, seg = 2 * Math.PI * WR / n;
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * Math.PI * 2;
      shapes.push({ type: 'capsule', r: 0.009, hh: seg / 2, pos: new V3(0, Math.cos(a) * WR, -WD + Math.sin(a) * WR), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), -a) });
    }
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, STAND - 0.1], shapes, { mat: 'plastic', mass: 0.15 });
    // the soap film across the hoop (shows while the wand is loaded)
    this.filmDisc = new THREE.Mesh(new THREE.CircleGeometry(WR * 0.97, 24).rotateY(Math.PI / 2), filmMaterial());
    this.filmDisc.position.set(0, 0, -WD); this.filmDisc.visible = false;
    t.mesh.add(this.filmDisc);
    this.tool = this.item(t, { kind: 'wand', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.1 });
    return this.tool;
  }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.12; return v; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.cur = null; this.dipsLeft = DIPS; this.total = 0; this.passes = 0; this.pops = 0; this.ended = false; this.started = false; this.lastSay = -9;
    for (const b of this.bubbles) { b.state = 'idle'; b.mesh.visible = false; b.passed.clear(); }
    this.filmDisc.visible = false;
    this.prevC = null; this.hv.set(0, 0, 0);
    this.detail = '';
  }

  // ------------------------------------------------------------------ helpers (booth-local)
  _w(v) { return v.clone().applyMatrix4(this.root.matrixWorld); }
  _l(v) { return v.clone().applyMatrix4(this.inv); }
  hoopC() {
    const b = this.tool.body, t = b.translation(), r = b.rotation(), q = this.invQ.clone().multiply(new Q(r.x, r.y, r.z, r.w));
    this.hn = new V3(1, 0, 0).applyQuaternion(q);       // the hoop's face: air has to pass through it to blow a bubble
    return this._l(new V3(t.x, t.y, t.z)).add(new V3(0, 0, -WD).applyQuaternion(q));
  }
  inSoap(c) { return Math.hypot(c.x - TUB.x, c.z - TUB.z) < TUB.r && c.y < TUB.y - 0.015 && c.y > TUB.y - 0.2; }
  // does a bubble at p (local) of radius r touch anything solid?
  _touches(p, r, skipWand) {
    if (p.y < r + 0.12) return true;
    this.ball.radius = r * 0.96;
    const w = this._w(p);
    const hit = this.game.phys.world.intersectionWithShape({ x: w.x, y: w.y, z: w.z }, { x: 0, y: 0, z: 0, w: 1 }, this.ball, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, QUERY, undefined, skipWand ? this.tool.body : undefined);
    return !!hit;
  }
  // does it touch the wand? (a bubble only lets go of the wand once it has floated clear of it)
  _onWand(p, r) {
    this.ball.radius = r * 0.96;
    const w = this._w(p), wand = this.tool.body;
    return !!this.game.phys.world.intersectionWithShape({ x: w.x, y: w.y, z: w.z }, { x: 0, y: 0, z: 0, w: 1 }, this.ball, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, QUERY, undefined, undefined, c => c.parent() === wand);
  }

  // ------------------------------------------------------------------ physics rate
  _step(dt) {
    this.wt += dt;
    const held = this.tool.state === 'held';
    const playing = this.state === 'play' && !this.ended;
    let c = null;
    if (held) {
      c = this.hoopC();
      if (this.prevC) this.hv.lerp(c.clone().sub(this.prevC).multiplyScalar(1 / dt), clamp(dt / 0.05, 0, 1));
      this.prevC = c.clone();
    } else { this.prevC = null; this.hv.set(0, 0, 0); }
    const s = this.hv.length(), sn = held ? this.hv.dot(this.hn) : 0;   // speed, and speed through the hoop's face

    // the bubble on the wand
    if (this.cur) {
      const b = this.cur;
      if (!held) this._pop(b, 'dropped');
      else if (this.inSoap(c)) { b.r = R0; b.p.copy(c); }
      else if (Math.abs(sn) > POP_V) this._pop(b, 'Too fast! Sweep slowly.');
      else {
        b.dry = Math.abs(sn) > GROW_MIN ? 0 : (b.dry || 0) + dt;     // a film left waiting too long dries and bursts
        if (Math.abs(sn) > GROW_MIN) { b.r = Math.min(MAX_R, b.r + GROW * Math.abs(sn) * dt); this.dir.lerp(this.hn.clone().multiplyScalar(Math.sign(sn)), clamp(dt / 0.08, 0, 1)).normalize(); }
        b.p.copy(c).addScaledVector(this.dir, -b.r * 0.85);
        if (b.dry > 7) this._pop(b, 'The film dried and burst.');
        else if (b.r > 0.045 && this._touches(b.p, b.r, true)) this._pop(b, 'Pop!');
        else if (b.r >= MAX_R || (s < STOP_V && b.r >= MIN_R)) this._release(b);
        else if (Math.floor(b.r * 40) !== b.tickR) { b.tickR = Math.floor(b.r * 40); this.tool.hand?.pulse(0.08, 12); }
      }
    } else if (held && playing && this.dipsLeft > 0 && this.inSoap(c)) this._dip(c);

    // free bubbles
    for (const b of this.bubbles) {
      if (b.state !== 'fly') continue;
      b.prev.copy(b.p);
      bubbleStep(this.L, b, dt, this.wt);
      if (!Number.isFinite(b.p.x + b.p.y + b.p.z)) { this._pop(b, ''); continue; }
      if (!b.clear && (b.age > 2.5 || !this._onWand(b.p, b.r))) b.clear = true;
      if (this._touches(b.p, b.r, !b.clear)) { this._pop(b, ''); continue; }
      if (Math.abs(b.p.x) > W / 2 + 0.3 || b.p.z < this.lastZ - 0.4 || b.p.z > 1.5 || b.p.y > H + 1 || b.age > LIFE) { this._pop(b, ''); continue; }
      for (const h of this.hoops) {
        if (b.passed.has(h)) continue;
        const s0 = b.prev.z - h.c.z, s1 = b.p.z - h.c.z;
        if (s0 * s1 > 0 || s0 === s1) continue;
        const f = s0 / (s0 - s1), x = b.prev.x + (b.p.x - b.prev.x) * f, y = b.prev.y + (b.p.y - b.prev.y) * f;
        if (Math.hypot(x - h.c.x, y - h.c.y) < h.r) { b.passed.add(h); this._through(b, h); if (this.ace) break; }
      }
    }
  }

  _dip(c) {
    const b = this.bubbles[DIPS - this.dipsLeft];
    this.dipsLeft--;
    if (!this.started) { this.started = true; this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.3, -1.0]), strength: 0.4 }); }
    b.state = 'grow'; b.r = R0; b.age = 0; b.dry = 0; b.p.copy(c); this.dir.copy(this.hn); b.v.set(0, 0, 0); b.passed.clear(); b.tickR = 0;
    this.cur = b;
    const at = this._w(c);
    this.game.audio?.play('drip', { pos: at, strength: 0.7 });
    this.game.fx?.burst?.('sparkle', at, this.pal.white, 0.35);
    this.tool.hand?.pulse(0.35, 40);
    this.log.push({ ev: 'dip', n: DIPS - this.dipsLeft, t: +(this.turnTime || 0).toFixed(2) });
    this.detail = this._detail();
  }
  _release(b) {
    b.state = 'fly'; b.age = 0; b.clear = false;
    b.p.addScaledVector(this.dir, -0.2 * b.r - 0.015);      // it pinches off the film and floats free of the hoop
    b.v.copy(this.hv).multiplyScalar(0.45);
    this.cur = null;
    this.game.audio?.play('whoosh', { pos: this._w(b.p), strength: 0.15 });
    this.tool.hand?.pulse(0.2, 25);
    this.log.push({ ev: 'release', r: +b.r.toFixed(3), at: b.p.toArray().map(x => +x.toFixed(2)), t: +(this.turnTime || 0).toFixed(2) });
  }
  _pop(b, msg) {
    const at = this._w(b.p);
    b.state = 'done'; b.mesh.visible = false;
    if (this.cur === b) this.cur = null;
    this.pops++;
    this.game.audio?.play('pop', { pos: at, strength: clamp(b.r * 4, 0.2, 0.8) });
    this.game.fx?.burst?.('pop', at, this.pal.white, clamp(b.r * 3, 0.2, 0.7));
    if (msg && msg !== 'dropped') { this.tool.hand?.pulse(0.4, 40); if (this.wt - this.lastSay > 1.2) { this.lastSay = this.wt; this.game.fx?.say?.(msg, at.clone().add(new V3(0, 0.2, 0))); } }
    this.log.push({ ev: 'pop', why: msg || 'touch', age: +b.age.toFixed(2), at: b.p.toArray().map(x => +x.toFixed(2)), t: +(this.turnTime || 0).toFixed(2) });
  }
  _through(b, h) {
    const at = this._w(h.c);
    this.passes++;
    this.log.push({ ev: 'hoop', pts: h.pts, r: +b.r.toFixed(3), t: +(this.turnTime || 0).toFixed(2) });
    this.game.fx?.burst?.('sparkle', at, h.pts ? this.pal.bulb2 : this.pal.gold, 0.7);
    this.game.audio?.play('ding', { pos: at, strength: 0.6 });
    if (!h.pts) {
      if (this.state !== 'play' || this.ended) return;
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.makeAce(at);
      this.detail = 'Through the gold hoop!';
      this.ended = true;
      this.later(1.8, () => this.clear());
      return;
    }
    const add = Math.min(h.pts, 99 - this.total);
    if (add > 0 && this.state === 'play') { this.total += add; this.award(add, 'hoop!', at.clone().add(new V3(0, h.r + 0.1, 0))); }
    this.detail = this._detail();
  }
  _detail() { return `${this.passes} hoop${this.passes === 1 ? '' : 's'} with ${DIPS - this.dipsLeft} bubble${DIPS - this.dipsLeft === 1 ? '' : 's'}`; }

  // ------------------------------------------------------------------ per frame
  tick(dt) {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.15) this.toTray(tool);
    if (this.state === 'play' && !this.ended && this.dipsLeft === 0 && !this.cur && !this.bubbles.some(b => b.state === 'fly' || b.state === 'grow')) {
      this.ended = true;
      this.detail = this._detail();
      this.later(0.4, () => this.clear());
    }
    this._draw();
  }
  idleTick() { this._draw(); }
  _draw() {
    const t = this.wt;
    for (const b of this.bubbles) {
      const on = b.state === 'grow' || b.state === 'fly';
      b.mesh.visible = on && b.r > 0.03;
      if (!b.mesh.visible) continue;
      const wob = 0.04 * Math.sin(t * 7 + b.ph);
      b.mesh.position.copy(b.p);
      b.mesh.scale.set(b.r * (1 + wob), b.r * (1 - wob), b.r * (1 + wob * 0.5));
      b.mesh.rotation.y = t * 0.6 + b.ph;
    }
    this.filmDisc.visible = !!this.cur;
    // the ribbons point downwind and flutter
    const w = windAt(this.L, t), yaw = Math.atan2(-w.z, w.x);
    for (const [i, r] of this.ribbons.entries()) { r.rotation.y = yaw + 0.12 * Math.sin(t * 6 + i); r.rotation.z = -0.15 + 0.08 * Math.sin(t * 9 + i * 2); }
  }

  afterThrow(item) { if (item === this.tool) this.toTray(item); }
  finish() {
    const t = this.tool;
    if (this.cur) this._pop(this.cur, '');
    for (const b of this.bubbles) if (b.state === 'fly') this._pop(b, '');
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return this.hoops.map(h => this._w(h.c)); }

  // ------------------------------------------------------------------ a scripted player
  // For each dip: picks a hoop, works out where to let go by floating a pretend bubble on the breeze it reads (a
  // practised player reads it well), dips, sweeps sideways at a gentle speed for as long as the size it wants takes,
  // slows to a stop at that spot, and lets the bubble go. Skill sets how well it reads the wind, where it really lets go,
  // how steady the sweep is and how bold it is with the gold hoop.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', sgn = this.side || 1;
    const g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = bySkill(skill, BOT[key]);
    P.read = clamp(P.read, 0, 1);
    const sh = new V3(0.15 * sgn, 1.35, STAND);
    let roll = 0;
    const handFor = c => { const q = ry(Math.atan2(-(c.x - sh.x), -(c.z - sh.z))).multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), roll)); return { p: c.clone().sub(new V3(0, 0, -WD).applyQuaternion(q)), q }; };
    const pose = hh => { const hp_ = handFor(hoop); hh.pos.copy(this.kit.toWorld(hp_.p)); hh.quat.copy(this.rootQ).multiply(hp_.q); hh.aimPos.copy(hh.pos); hh.aimQuat.copy(hh.quat); };
    const reach = c => { c.x = clamp(c.x, -0.75, 0.75); c.y = clamp(c.y, 0.95, 2.05); c.z = clamp(c.z, -0.55, 0.05); return c; };
    await d.grab(side, this.tool, this.kit.toWorld([0.2 * sgn, 1.15, STAND - 0.05]));
    const hoop = this.hoopC();
    let goldTries = P.gold;
    // float a pretend bubble from p (released at wind time t0); where does it cross the hoop's plane?
    const fly = (L, p, r, t0, h) => {
      const b = { p: p.clone(), v: new V3(), r, age: 0, ph: 0 }, dt = 1 / 60;
      for (let t = 0; t < 14; t += dt) {
        const z0 = b.p.z;
        bubbleStep(L, b, dt, t0 + t);
        if ((z0 - h.c.z) * (b.p.z - h.c.z) <= 0) return new V3(b.p.x - h.c.x, b.p.y - h.c.y, 0);
      }
      return null;
    };
    const moveTo = async (goal, speed) => {
      await d.custom(side, (hh, t, dt) => {
        const dv = goal.clone().sub(hoop), Ln = dv.length(), step = speed * dt;
        if (Ln > step) hoop.addScaledVector(dv, step / Ln); else hoop.copy(goal);
        pose(hh);
        return Ln <= step || !alive();
      });
    };
    // turn the wand on its handle (the hoop's face flat: carrying it sideways then blows no bubble)
    const rollTo = async (to, dur = 0.25) => {
      const from = roll;
      await d.custom(side, (hh, t) => { roll = from + (to - from) * Math.min(1, t / dur); pose(hh); return t >= dur || !alive(); });
    };
    while (alive() && this.dipsLeft > 0) {
      // ---- pick a hoop
      const gold = this.hoops.find(h => !h.pts);
      let h;
      if (goldTries >= 1 || (goldTries > 0 && rnd() < goldTries)) { h = gold; goldTries -= 1; }
      else { const rest = this.hoops.filter(x => x.pts); h = skill > 0.5 ? rest[(DIPS - this.dipsLeft) % rest.length] : rest[rnd() < 0.55 ? 0 : Math.floor(rnd() * rest.length)]; }
      // ---- dip
      await moveTo(new V3(TUB.x, TUB.y + 0.12, TUB.z), 1.1);
      await moveTo(new V3(TUB.x, TUB.y - 0.07, TUB.z), 0.7);
      await d.wait(side, 0.1 + P.react);
      await moveTo(new V3(TUB.x, TUB.y + 0.14, TUB.z), 0.6);
      if (!alive()) break;
      // ---- plan the release
      const r = clamp(P.size * (1 + P.sizeSd * g()), MIN_R + 0.01, MAX_R - 0.03) * (h.pts ? 1 : 0.9);
      const vs = Math.max(0.25, P.sweep + P.sweepSd * g());
      // how far to sweep for that size: only the speed through the hoop's face blows, and the face turns with the arm
      const face = (a, b) => { let e = 0; for (let k = 0; k <= 4; k++) { const p = a.clone().lerp(b, k / 4), yaw = Math.atan2(-(p.x - sh.x), -(p.z - sh.z)); e += Math.abs(Math.cos(yaw)) / 5; } return Math.max(0.3, e); };
      // read the breeze: a practised player sees how it will be; a less practised one sees roughly how it is now
      const Lread = P.read > 0.95 ? this.L : { ...this.L, wind: 'seen', real: this.L, k: P.read, seen: windAt(this.L, this.wt) };
      const aimErr = new V3(P.pos * g(), P.pos * g(), P.pos * 0.5 * g());
      const plan = (tEst, from) => {
        const rel = from ? from.clone() : reach(new V3(h.c.x, h.c.y + 0.15, -0.25));
        for (let it = 0; it < 7; it++) {
          const off = fly(Lread, rel, r, tEst, h);
          if (!off) break;
          rel.x -= off.x; rel.y -= off.y; reach(rel);
        }
        rel.add(aimErr); reach(rel);
        const dir = new V3(rel.x >= 0 ? 1 : -1, 0, 0);
        const end = rel.clone().addScaledVector(dir, r * 0.85);
        let Lsweep = (r - R0) / GROW;
        for (let k = 0; k < 3; k++) Lsweep = Math.max(0.1, (r - R0) / GROW / face(end.clone().addScaledVector(dir, -Lsweep), end) + 0.02);
        const start = end.clone().addScaledVector(dir, -Lsweep);
        reach(start); reach(end);
        return { rel, dir, start, end };
      };
      let pl = plan(this.wt + 1.6 + 0.4 / vs + 0.35);
      // carry it to the start without blowing: up and down with the face upright, sideways with it flat
      await moveTo(new V3(hoop.x, pl.start.y, hoop.z), 1.1);
      await rollTo(Math.PI / 2, 0.18);
      await moveTo(pl.start, 1.1);
      // a last look at the breeze before the sweep
      pl = plan(this.wt + 0.25 + pl.start.distanceTo(pl.end) / vs + 0.35, pl.rel.clone().sub(aimErr));
      await moveTo(new V3(pl.start.x, hoop.y, pl.start.z), 0.6);
      await rollTo(0, 0.2);
      await moveTo(pl.start, 0.6);
      if (!alive()) break;
      const { rel, dir, start, end } = pl;
      // ---- sweep, slow down, stop: the bubble lets go
      const total = start.distanceTo(end), sd = end.clone().sub(start).normalize(), brake = 0.07;
      let s = 0, v = 0, held = 0;
      await d.custom(side, (hh, t, dt) => {
        if (!alive()) return true;
        if (s < total - brake) v = Math.min(vs, v + vs * dt / 0.08);
        else v = Math.max(0, vs * (total - s) / brake);
        s = Math.min(total, s + Math.max(v, 0.01) * dt);
        hoop.copy(start).addScaledVector(sd, s);
        if (s >= total) held += dt;
        pose(hh);
        return (s >= total && (!this.cur || held > 0.8)) || !this.cur && s > 0.05;
      });
      // ease the wand away (down and back) so it doesn't touch the bubble
      await moveTo(hoop.clone().addScaledVector(dir, 0.12), 0.45);
      await moveTo(hoop.clone().add(new V3(0, -0.15, 0.1)), 0.6);
      // still a film on the wand (it never grew big enough to let go): wave it again
      for (let k = 0; k < 4 && this.cur && alive(); k++) {
        const a = hoop.clone(), b = reach(a.clone().addScaledVector(dir, k % 2 ? 0.35 : -0.35));
        await moveTo(b, 0.6); await d.wait(side, 0.5);
      }
      await d.wait(side, 0.2);
    }
  }
}

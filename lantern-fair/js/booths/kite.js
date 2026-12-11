// AURORA KITE: a two-line stunt kite, flown from a pair of wooden handles. Pick up both handles (one per line: the
// handle on your left flies the left line) and the round starts (13 to 21 s by layout): the kite lifts off its little stand on the sand
// and climbs into the sky in front of you. Pull your left hand back and it turns left; pull the right hand back and it
// turns right; pull both back and it climbs; let both forward and it sinks. Fly it through the glowing rings of
// aurora light in order, before the time runs out.
// Real-life trick (dual-line kites): small, calm movements. A kite answers the DIFFERENCE between your hands, so a few
// centimetres steer it; big sweeps send it whirling. It also has the most pull in the middle of the sky in front of you
// and the least out at the edges and overhead, where it slows and floats.
// Here: the kite is a point on a 6.5 m sphere (its lines). Your hands' distance back from "arms out in front" (z,
// 0 to 30 cm) is each line's pull. The difference turns its nose (up to 3.2 rad/s), the average drives it along its nose
// (up to 0.62 rad/s across the sky; slack lines and it slows and sinks). It eases into a change in about 0.2 s.
// Power falls off toward the edges of the sky (left, right and overhead). It never crashes: low down it skims the sand.
// Points: 12 for each of the first three rings, 7 for each after, in order (the next one glows). ACE: every ring before the time is up.
// Layouts: Figure Eight (loops across the middle of the sky), Sky Ladder (a zigzag up to the top of the sky and back
// down), Wide Arc (round the edges of the sky, where the kite has the least power).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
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
const A0 = new V3(0, 1.1, 0.0), RL = 6.5;                     // where the lines meet (booth-local), line length (m)
const NEUTRAL = STAND - 0.45, PULL = 0.3;                       // hand z with no pull, how far back is a full pull (m)
const V0 = 0.62, TURN = 3.2, SAG = 0.16, TAU = 0.2;           // speed along its nose (rad/s), turn rate at a full difference, sink on slack lines, ease (s)
const A_MAX = 1.15, E_MIN = 0.1, E_MAX = 1.3;                  // the edges of the sky the kite can fly in (rad)
const PTS = n => n <= 3 ? 12 : 7;                             // points for the nth ring (the first three are worth more)
const deg = Math.PI / 180;
const RS = 0.45;                                                  // ring size (share of the radius written in the layouts)
const rg = (a, e, r = 6.3) => ({ a: a * deg, e: e * deg, r: r * RS * deg });
const LAYOUTS = [
  { name: 'Figure Eight', round: 14.6, rings: [rg(0, 24, 11), rg(-20, 38), rg(-38, 26), rg(-22, 14), rg(0, 30), rg(20, 44), rg(38, 30), rg(22, 16), rg(0, 40)] },
  { name: 'Sky Ladder', round: 21, rings: [rg(-20, 18, 11), rg(20, 28), rg(-18, 38), rg(16, 48), rg(-12, 58), rg(10, 68), rg(-26, 54), rg(26, 40), rg(0, 24)] },
  { name: 'Wide Arc', round: 12.7, rings: [rg(-24, 20, 11), rg(-46, 32, 7), rg(-48, 46, 7), rg(-30, 60, 7), rg(0, 68, 7), rg(30, 60, 7), rg(48, 46, 7), rg(46, 32, 7), rg(30, 20, 7)] },
];

// the kite's place in the sky (booth-local) for angles a (right of you) and e (up)
const skyAt = (a, e, out = new V3()) => out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).multiplyScalar(RL).add(A0);
const power = (a, e) => clamp(1 - 0.55 * (Math.abs(a) / A_MAX) ** 2 - 0.45 * Math.max(0, (e - 0.6) / (E_MAX - 0.6)) ** 2, 0.25, 1);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: how sluggish their hands are (s), how hard they turn toward the ring (gain), how much they steady a turn
// (damp), the pull they fly with and how much they ease it in a turn, hand wobble (share of a pull), how far
// ahead they look to the ring after next (0..1), how often they lose sight of the kite for a moment (per s)
const BOT = { lag: [0.5, 0.24, 0.17], gain: [1.6, 2.8, 3.4], damp: [0, 0.2, 0.3], pull: [0.55, 0.5, 0.5], ease: [0, 0.28, 0.35], wob: [0.32, 0.16, 0.13], ahead: [0, 0.3, 0.6], lapse: [0.16, 0.05, 0.0] };

export default class AuroraKite extends Booth {
  static info = {
    id: 'kite', name: 'Aurora Kite', icon: 'kite',
    how: 'Hold a handle in each hand. Pull one back to turn, both back to climb. Fly through the rings in order!', ace: 'Every ring before time runs out',
    items: 2, shell: { w: 4.4, d: 3.0, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const sand = p.sand ?? p.cream, stone = p.stone ?? p.metal;
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    // raked sand in arcs round where you stand, a few stones, the kite's launch stand out in front
    k.box(4.2, 0.02, 2.8, [0, 0.11, -0.9], sand, { ground: false });
    for (let i = 0; i < 6; i++) k.torus(0.8 + i * 0.28, 0.005, [0, 0.122, 0.2], new THREE.Color(sand).multiplyScalar(0.9).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 3, arc: Math.PI, ground: false });
    for (const [x, z, s] of [[1.7, -1.9, 0.13], [1.85, -1.7, 0.08], [-1.8, -2.0, 0.11], [-1.6, 0.3, 0.07]]) k.sphere(s, [x, 0.12 + s * 0.35, z], stone, { seg: 12, scale: [1.3, 0.6, 1.1] });
    const st = skyAt(0, E_MIN);
    k.cyl(0.02, 0.025, st.y - 0.1, [st.x, (st.y - 0.1) / 2 + 0.1, st.z + 0.25], p.wood, { seg: 8 });
    // faint curtains of aurora far behind, so the rings read as made of it
    const au = [p.teal, p.green, p.purple];
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.32; k.box(1.6, 3.2 + (i % 3) * 0.6, 0.02, [Math.sin(a) * 14, 7.5 + (i % 2) * 0.8, -Math.cos(a) * 14], au[i % 3], { rot: [0, -a, 0.06 * (i % 3 - 1)], glow: true, ground: false }); }
    // the rings: one mesh each (the next one glows, the ones you've done fade)
    this.ringMat = { dim: new THREE.MeshBasicMaterial({ color: new THREE.Color(p.teal).multiplyScalar(0.55), transparent: true, opacity: 0.55 }), next: new THREE.MeshBasicMaterial({ color: p.green }),
      done: new THREE.MeshBasicMaterial({ color: p.cream, transparent: true, opacity: 0.18 }), gold: new THREE.MeshBasicMaterial({ color: p.gold }) };
    this.rings = L.rings.map((r, i) => {
      const c = skyAt(r.a, r.e), R = Math.tan(r.r) * RL;
      const m = new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 6, 32), this.ringMat.dim);
      m.position.copy(c); this.root.add(m); m.lookAt(this.kit.toWorld(A0));
      return { ...r, c, m, i };
    });
    // the kite: a soft delta with a spar, nose along its own +y, face along +z
    const sail = new THREE.BufferGeometry();
    sail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.42, 0, -0.42, -0.18, 0, 0, -0.06, 0, 0, 0.42, 0, 0, -0.06, 0, 0.42, -0.18, 0], 3));
    sail.computeVertexNormals();
    const geo = merged([
      { geom: sail, color: p.cloth1 },
      { geom: new THREE.CylinderGeometry(0.012, 0.012, 0.5, 5), color: p.dark, pos: [0, 0.17, 0.01] },
      { geom: new THREE.CylinderGeometry(0.01, 0.01, 0.8, 5), color: p.dark, pos: [0, -0.1, 0.01], rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.SphereGeometry(0.03, 8, 6), color: p.accent, pos: [0, 0.42, 0.01] },
      ...[0.004, -0.004].flatMap(z => [[p.teal, 0.62], [p.purple, 0.36]].map(([c, s]) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.42 * s, 0, -0.42 * s, -0.18 * s, 0, 0, -0.06 * s, 0, 0, 0.42 * s, 0, 0, -0.06 * s, 0, 0.42 * s, -0.18 * s, 0].map((v, j) => j % 3 === 1 ? v + (1 - s) * 0.08 : v), 3));
        g.computeVertexNormals();
        return { geom: g, color: c, pos: [0, 0, z * (s < 0.5 ? 2 : 1)] };
      })),
      { geom: new THREE.BoxGeometry(0.006, 0.3, 0.06), color: p.cream, pos: [0, 0.05, 0.035] },
      { geom: new THREE.CylinderGeometry(0.0015, 0.0015, 0.26, 3), color: p.dark, pos: [0, 0.12, 0.07], rot: [0.5, 0, 0] },
      { geom: new THREE.ConeGeometry(0.025, 0.05, 6), color: p.accent, pos: [0, -0.09, 0.01], rot: [0, 0, Math.PI] },
    ]);
    const km = this.game.material(0, 'vertex').clone(); km.side = THREE.DoubleSide;
    this.kiteMesh = new THREE.Mesh(geo, km);
    this.root.add(this.kiteMesh);
    // the tail and the two lines: thin lines redrawn every frame
    this.tail = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 3), 3)), new THREE.LineBasicMaterial({ color: p.accent }));
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)), new THREE.LineBasicMaterial({ color: p.cream }));
    for (const o of [this.tail, this.lines]) { o.frustumCulled = false; this.root.add(o); }
    this.trail = [];
    this.handles = [];
    this._resetKite();
    this._decor();
  }

  // ---- round six: everything stays low so the whole sky is clear for the kite: a timber gate over the way in (behind
  // you as you fly), an ice ridge with crystals along the far edge of the sand, bamboo and stone lanterns out at the
  // sides, a hot pool, a tripod and a paper lantern at the kite stand. All static, nothing collides.
  _decor() {
    const k = this.kit, p = this.pal, Z = this.zen = zen(k, p);
    Z.gate({ x: 1.9, z: 0.95, h: 2.4 });
    Z.rake(-2.1, 2.1, -2.32, -2.95, { step: 0.12 });
    Z.cliff(-2.2, 2.2, -3.15, { h: 0.6, d: 0.3, w: 0.36 });
    Z.bamboo(-2.0, -1.0, { n: 6, h: 2.4 }); Z.bamboo(2.05, -0.8, { n: 5, h: 2.2 });
    Z.lantern(-1.95, 0.05, 1.05, 0.06); Z.lantern(1.95, 0.1, 1.05, 0.06);
    Z.pool(-1.2, -2.55, 0.26);
    for (const [x, s, g] of [[-0.5, 0.9, true], [0.6, 0.75, false], [1.5, 1.0, true], [-1.7, 0.7, false]]) Z.crystal(x, -2.75, s, { glow: g });
    // the launch stand: a little tripod, a cradle for the kite's spine, a paper lantern
    const st = skyAt(0, E_MIN), sz = st.z + 0.25;
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; k.cyl(0.01, 0.014, 0.5, [st.x + Math.cos(a) * 0.12, 0.34, sz + Math.sin(a) * 0.12], Z.timber, { seg: 5, rot: [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25] }); }
    k.torus(0.05, 0.008, [st.x, st.y - 0.08, sz], p.dark, { arc: Math.PI, rot: [0, 0, Math.PI], seg: 12, tseg: 4, ground: false });
    k.cyl(0.05, 0.05, 0.12, [st.x + 0.18, 0.72, sz], p.bulb2, { seg: 10, glow: true, ground: false });
    k.cyl(0.009, 0.012, 0.66, [st.x + 0.18, 0.33, sz], Z.timber, { seg: 5 });
    k.cyl(0.035, 0.035, 0.015, [st.x + 0.18, 0.79, sz], p.dark, { seg: 10, ground: false });
    this.onStep(dt => Z.glow(dt));
  }
  award(points, label, pos) { super.award(points, label, pos); this.zen?.flash(); }
  makeAce(pos) { const was = this.ace; super.makeAce(pos); if (!was) this.zen?.flash(true); }

  // ------------------------------------------------------------------ the handles (tools)
  makeItem(i) {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.018, 0.018, 0.13, 10), color: p.wood },
      { geom: new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10), color: i ? p.accent : p.cloth1, pos: [0, 0.07, 0] },
      { geom: new THREE.CylinderGeometry(0.022, 0.022, 0.02, 10), color: i ? p.accent : p.cloth1, pos: [0, -0.07, 0] },
      { geom: new THREE.TorusGeometry(0.014, 0.004, 4, 10), color: p.metal, pos: [0, 0.088, 0] },
      ...[-0.04, -0.025, -0.01, 0.005, 0.02, 0.035].map(y => ({ geom: new THREE.TorusGeometry(0.0185, 0.0025, 3, 12), color: p.cream, pos: [0, y, 0], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.CylinderGeometry(0.026, 0.026, 0.012, 12), color: new THREE.Color(p.cream).multiplyScalar(0.9).getHex(), pos: [0, 0.055, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], { type: 'capsule', r: 0.02, hh: 0.06 }, { mat: 'wood', mass: 0.15 });
    const it = this.item(t, { kind: 'handle', tool: true, holdOffset: new V3(0, -0.005, -0.03), holdRot: [0, 0, 0], radius: 0.06 });
    this.handles.push(it);
    return it;
  }
  slotPos(i) { return this.tray.localToWorld(new V3(i ? 0.09 : -0.09, 1.1, 0)); }
  // where a handle's line is tied (world)
  tieAt(it) { return new V3(0, 0.09, 0).applyQuaternion(it.quaternion).add(it.position); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.rt = -1; this.ended = false; this.next = 0; this.lastSay = -9; this.pulls = [0, 0];
    for (const r of this.rings) r.m.material = this.ringMat.dim;
    this._resetKite();
    this._showNext();
    this.detail = '';
  }
  _resetKite() { this.ka = 0; this.ke = E_MIN; this.va = 0; this.ve = 0; this.psi = 0; this.w = 0; this.sp = 0; this.trail.length = 0; this._draw(); }
  _showNext() {
    for (const r of this.rings) r.m.material = r.i < this.next ? this.ringMat.done : r.i === this.next ? (r.i === this.rings.length - 1 ? this.ringMat.gold : this.ringMat.next) : this.ringMat.dim;
  }

  // each line's pull from the handles you hold: the one further left is the left line
  _pulls() {
    const held = this.handles.filter(h => h.state === 'held' && h.hand).map(h => ({ h, p: this.kit.toLocal(h.hand.holdPoint()) }));
    let L = 0, R = 0;
    const pull = q => clamp((q.z - NEUTRAL) / PULL, -0.35, 1);
    if (held.length === 2) { held.sort((a, b) => a.p.x - b.p.x); L = pull(held[0].p); R = pull(held[1].p); }
    else if (held.length === 1) { if (held[0].p.x < 0) L = pull(held[0].p); else R = pull(held[0].p); }
    return { L, R, n: held.length, held };
  }

  // ------------------------------------------------------------------ per frame: the kite, the rings, the clock
  tick(dt) {
    const play = this.state === 'play';
    const { L, R, n, held } = this._pulls();
    this.pulls = [L, R];
    if (play && this.rt < 0 && n > 0) {
      this.rt = 0;
      this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.6, -1]) });
      this.game.fx?.say?.('Fly through the glowing ring!', this.kit.toWorld([0, 1.9, -1.5]));
    }
    const flying = play && this.rt >= 0 && !this.ended;
    if (flying) {
      this.rt += dt;
      const pw = power(this.ka, this.ke);
      // the difference between the lines turns it, the pull drives it along its nose; slack lines and it sinks
      const mean = n ? (L + R) / 2 : -0.35;
      const k = 1 - Math.exp(-dt / TAU);
      this.w += ((n ? -TURN * (L - R) : 0) - this.w) * k;
      this.sp += (V0 * pw * clamp(0.2 + mean, 0.1, 1.2) - this.sp) * k;
      this.psi += this.w * dt;
      this.va = this.sp * Math.sin(this.psi); this.ve = this.sp * Math.cos(this.psi) - SAG * clamp(-mean * 3, 0, 1);
      this.ka = clamp(this.ka + this.va * dt / Math.max(0.3, Math.cos(this.ke)), -A_MAX, A_MAX);
      this.ke += this.ve * dt;
      if (this.ke < E_MIN) { this.ke = E_MIN; this.ve = Math.max(0, this.ve); }
      if (this.ke > E_MAX) { this.ke = E_MAX; this.ve = Math.min(0, this.ve); }
      // line tension in your hands: stronger the more the kite pulls
      if (Math.floor(this.rt * 6) !== this._tk) { this._tk = Math.floor(this.rt * 6); for (const x of held) x.h.hand.pulse(0.04 + 0.12 * pw * clamp((L + R) / 2 + 0.3, 0, 1), 10); }
      // the next ring
      const r = this.rings[this.next];
      if (r && Math.hypot((this.ka - r.a) * Math.cos(this.ke), this.ke - r.e) < r.r) this._ring(r);
      const left = Math.ceil(this.L.round - this.rt);
      if (left <= 5 && left > 0 && left !== this._last) { this._last = left; this.game.audio?.play('tick', { pos: this.kit.toWorld([0, 1.4, -0.6]), strength: 0.4 }); }
      if (this.rt >= this.L.round) this._end();
    } else if (!play || this.rt < 0) { this.ve = 0; this.va = 0; this.sp = 0; this.w = 0; }
    this._draw();
  }
  idleTick() { this._draw(); }
  _ring(r) {
    const at = this.kit.toWorld(r.c);
    this.next++;
    this.game.audio?.play('ding', { pos: at, strength: 0.7 });
    this.game.fx?.burst?.('sparkle', at, r.i === this.rings.length - 1 ? this.pal.gold : this.pal.green, 0.9);
    for (const h of this.handles) h.hand?.pulse(0.4, 40);
    this.log.push({ ev: 'ring', n: this.next, t: +this.rt.toFixed(2) });
    if (this.next >= this.rings.length) {
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.makeAce(at);
      this.detail = `Every ring in ${this.rt.toFixed(1)} s!`;
      this.ended = true;
      this.later(1.6, () => this.clear());
    } else {
      this.award(PTS(this.next), 'ring!', at.clone().add(new V3(0, 0.8, 0)));
      this.detail = `${this.next} of ${this.rings.length} rings`;
    }
    this._showNext();
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.4, -0.6]) });
    this.detail = `${this.next} of ${this.rings.length} rings`;
    this.later(0.8, () => this.clear());
  }

  _draw() {
    const kp = skyAt(this.ka, this.ke);
    // the kite faces you, its nose leaning the way it flies (straight up when still)
    const toA = A0.clone().sub(kp).normalize(), mv = new V3(this.va, this.ve + 0.05, 0);
    const east = new V3(Math.cos(this.ka), 0, Math.sin(this.ka)), north = new V3().crossVectors(toA, east).normalize().negate();
    const nose = east.clone().multiplyScalar(mv.x).addScaledVector(north, mv.y).normalize();
    const x = new V3().crossVectors(nose, toA).normalize();
    this.kiteMesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, nose, toA));
    this.kiteMesh.position.copy(kp);
    // the tail streams behind it
    this.trail.unshift(kp.clone().addScaledVector(nose, -0.12));
    if (this.trail.length > 14) this.trail.length = 14;
    const tp = this.tail.geometry.attributes.position;
    for (let i = 0; i < 14; i++) { const q = this.trail[Math.min(i, this.trail.length - 1)].clone().add(new V3(0, -0.05 * i, 0)); tp.setXYZ(i, q.x, q.y, q.z); }
    tp.needsUpdate = true;
    // the two lines: from the kite's wingtips to the handles (or to the stand when a handle rests)
    const lp = this.lines.geometry.attributes.position;
    const hs = [...this.handles].sort((a, b) => this.kit.toLocal(a.position).x - this.kit.toLocal(b.position).x);
    hs.forEach((h, i) => {
      const wing = kp.clone().addScaledVector(x, (i ? 1 : -1) * 0.38).addScaledVector(nose, -0.15), tie = this.kit.toLocal(this.tieAt(h));
      lp.setXYZ(i * 2, wing.x, wing.y, wing.z); lp.setXYZ(i * 2 + 1, tie.x, tie.y, tie.z);
    });
    lp.needsUpdate = true;
  }

  afterThrow(item) { if (item.tool) this.toTray(item); }
  aimTargets() { return this.rings.map(r => this.kit.toWorld(r.c)); }

  // ------------------------------------------------------------------ a scripted flyer
  // Takes both handles, then every frame looks at where the kite is going against where the next ring is, and works out
  // how much to turn and climb, then sets the two pulls with its hands. Skill: how sluggish the hands are, how firmly it
  // steers, how much the hands wobble, whether it lines up for the ring after, and moments it loses the kite.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = bySkill(skill, BOT[key]);
    P.gain *= 1 + 0.2 * g(); P.pull += 0.08 * g(); P.lag *= Math.exp(0.35 * g()); P.wob *= Math.exp(0.3 * g());   // some turns go better than others P.ahead = clamp(P.ahead, 0, 1); P.lapse = Math.max(0, P.lapse); P.wob = Math.max(0.02, P.wob);
    const y = 1.15 + (this.fitY || 0), hq = this.rootQ.clone();
    await d.grab('left', this.handles[0], this.kit.toWorld([-0.2, y, NEUTRAL]));
    await d.grab('right', this.handles[1], this.kit.toWorld([0.2, y, NEUTRAL]));
    let cs = 0, cp = 0.4, wa = 0, wb = 0, lapseT = 0;
    const left = d.hand('left');
    await d.custom('right', (h, t, dt) => {
      if (!alive()) return true;
      const r = this.rings[this.next];
      if (!r) return true;
      // aim a little toward the ring after next as it closes in (a smoother line)
      const r2 = this.rings[this.next + 1] || r, dist = Math.hypot((r.a - this.ka) * Math.cos(this.ke), r.e - this.ke);
      const mix = P.ahead * clamp(1 - dist / 0.25, 0, 1) * 0.35;
      const ta = r.a + (r2.a - r.a) * mix, te = r.e + (r2.e - r.e) * mix;
      const da = (ta - this.ka) * Math.cos(this.ke), de = te - this.ke;
      // turn the nose toward it (firmly, but not past it), and ease off the pull for a tight turn
      let dpsi = Math.atan2(da, de) - this.psi; dpsi = Math.atan2(Math.sin(dpsi), Math.cos(dpsi));
      let s = clamp(-P.gain * dpsi / TURN + P.damp * this.w / TURN, -1, 1);
      // a ring close by and behind the nose: slow right down to turn inside it (or it circles round the ring for ever)
      const tight = clamp((1.2 - dist / 0.12) * 0.5, 0, 1) * clamp(Math.abs(dpsi) - 0.9, 0, 1);
      let pp = clamp(P.pull - P.ease * Math.min(1, Math.abs(dpsi)) - 0.6 * tight, -0.2, 1);
      if (lapseT > 0) { lapseT -= dt; s = cs; pp = cp; }
      else if (rnd() < P.lapse * dt) lapseT = 0.4 + rnd() * 0.6;
      const k = 1 - Math.exp(-dt / P.lag);
      cs += (s - cs) * k; cp += (pp - cp) * k;
      // a hand's own wobble (slow, smooth)
      wa += (g() * P.wob - wa) * Math.min(1, dt * 3); wb += (g() * P.wob - wb) * Math.min(1, dt * 3);
      const pl = clamp(cp + cs / 2 + wa * 0.5, -0.35, 1), pr = clamp(cp - cs / 2 + wb * 0.5, -0.35, 1);
      const put = (hh, x, pull) => { hh.pos.copy(this.kit.toWorld([x, y, NEUTRAL + pull * PULL])).sub(hh.holdOffset.clone().applyQuaternion(hq)); hh.quat.copy(hq); hh.aimPos.copy(hh.pos); hh.aimQuat.copy(hq); };
      put(left, -0.2, pl); put(h, 0.2, pr);
      return false;
    });
  }
}

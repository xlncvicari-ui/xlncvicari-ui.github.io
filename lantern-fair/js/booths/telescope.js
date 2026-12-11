// STAR GAZER: a brass telescope on a stone mount in front of you, with a handle either side of its eyepiece end. Take
// the handles (grip, one hand or both) and swing it like a tiller: lower the handles and it looks higher, move them left
// and it looks right. A round lens at its eyepiece end, between the handles, shows a magnified patch of the sky
// (about 6 degrees across, with a ring in the middle). The sign names the next thing to find; find it and hold it in
// the middle ring for half a second: Jupiter's other big moons (Io, Ganymede, Callisto: you're standing on the fourth),
// a comet and a ringed planet, in order, before the time runs out (22 s from when you first take a handle).
// Real-life trick (stargazing): first sight along the tube to point roughly at the right spot (the targets are faint
// dots you can see in the real sky), then look in the lens and make small, slow moves; big swings at high
// magnification lose everything. A practised observer also checks the direction before swinging off.
// Here: the telescope turns exactly with your hands, eased over about 0.08 s (no drift, no jumps when you take or let go
// of a handle). The lens view is faked cheaply: no second camera. The few targets and a fixed field of about a thousand
// faint stars are placed inside the lens by their angle from where the telescope points (1.8 cm per degree), and
// whatever falls outside the lens is hidden: a handful of small meshes and one points mesh, only drawn while you play.
// Points: 10 for each target found. All five found: plus up to 30 for the time left (more the closer to par). ACE: all five in order under the
// layout's par time (shown on the sign).
// Layouts: Moon Tour (the three moons in a row, then the comet and the ringed planet), Comet Night (the comet drifts
// slowly across the sky: catch it where it is), Low Horizon (everything low down and spread wide).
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

const STAND = 0.3, ROUND = 22, SKY = 40;
const PIVOT_Y = 1.3, PIVOT_Z = -0.62, BACK = 0.45, GRIP_W = 0.14, GRAB_R = 0.13;
const FOV = 3 * Math.PI / 180, LENS_R = 0.095, SCALE = LENS_R / FOV, CENTER = 0.55 * Math.PI / 180, HOLD = 0.5;
const YAW_MAX = 1.25, P_MIN = 0.03, P_MAX = 1.3, PTS = 10, BONUS = 30;
const deg = Math.PI / 180;
const tgt = (name, kind, az, el, drift = 0) => ({ name, kind, az: az * deg, el: el * deg, drift: drift * deg });
const LAYOUTS = [
  { name: 'Moon Tour', par: 11.4, targets: [tgt('Io', 'io', -24, 24), tgt('Ganymede', 'gan', -10, 29), tgt('Callisto', 'cal', 7, 34), tgt('the comet', 'comet', 30, 48), tgt('the ringed planet', 'saturn', 46, 22)] },
  { name: 'Comet Night', par: 12.7, targets: [tgt('the ringed planet', 'saturn', -34, 30), tgt('the comet', 'comet', -6, 52, 0.45), tgt('Callisto', 'cal', 22, 40), tgt('Io', 'io', 36, 26), tgt('Ganymede', 'gan', 12, 16)] },
  { name: 'Low Horizon', par: 12.8, targets: [tgt('Ganymede', 'gan', -52, 10), tgt('Io', 'io', -30, 7), tgt('the comet', 'comet', 0, 14), tgt('Callisto', 'cal', 34, 9), tgt('the ringed planet', 'saturn', 58, 12)] },
];
const dirOf = (yaw, pitch, out = new V3()) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
const lookQ = d => { const z = d.clone().negate(), x = new V3().crossVectors(new V3(0, 1, 0), z).normalize(); return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V3().crossVectors(z, x), z)); };
const hash = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted observers: rough pointing error (rad), how long to read the sign (s), swing speed (rad/s), how quickly it
// closes on the target in the lens (per s), hand tremor (rad)
const BOT = { rough: [0.085, 0.042, 0.032], read: [2.2, 0.75, 0.5], swing: [0.5, 0.85, 1.05], gain: [1.5, 2.8, 4.0], trem: [0.006, 0.003, 0.0012] };

export default class StarGazer extends Booth {
  static info = {
    id: 'telescope', name: 'Star Gazer', icon: 'telescope',
    how: 'Swing the telescope by its handles. Find each named thing in the sky and hold it in the lens ring.', ace: 'All five in order under par',
    items: 0, shell: { w: 3.0, d: 2.4, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const sand = p.sand ?? p.cream, stone = p.stone ?? p.metal;
    // raked sand, a low stone mount
    k.box(2.9, 0.02, 2.3, [0, 0.11, -0.6], sand, { ground: false });
    for (let i = 0; i < 5; i++) k.torus(0.5 + i * 0.22, 0.005, [0, 0.122, PIVOT_Z], new THREE.Color(sand).multiplyScalar(0.9).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 3, ground: false });
    k.cyl(0.14, 0.22, 0.5, [0, 0.36, PIVOT_Z], stone, { seg: 12, collide: true, mat: 'wood' });
    k.cyl(0.05, 0.06, PIVOT_Y - 0.66, [0, 0.61 + (PIVOT_Y - 0.66) / 2, PIVOT_Z], p.dark, { seg: 10 });
    // the sky targets as faint dots you can see with your own eyes
    this.tg = L.targets.map((t, i) => {
      const col = { io: p.yellow, gan: p.cream, cal: p.stone ?? p.metal, comet: p.teal, saturn: p.gold }[t.kind];
      const m = new THREE.Mesh(new THREE.SphereGeometry(t.kind === 'saturn' ? 0.24 : 0.17, 10, 8), new THREE.MeshBasicMaterial({ color: col }));
      this.root.add(m);
      return { ...t, i, col, m, az0: t.az };
    });
    // the telescope: a yoke that turns left and right, and the tube that tips up and down in it
    this.yoke = new THREE.Group(); this.root.add(this.yoke);
    const yk = new Kit(this.game, this.yoke, this);
    yk.box(0.3, 0.04, 0.08, [0, -0.08, 0], p.dark); for (const s of [-1, 1]) yk.box(0.03, 0.12, 0.06, [s * 0.13, -0.03, 0], p.dark);
    for (const s of [-1, 1]) yk.cyl(0.022, 0.022, 0.014, [s * 0.15, 0, 0], p.cream, { rot: [0, 0, Math.PI / 2], seg: 12 });
    yk.commit();
    this.tube = new THREE.Group(); this.yoke.add(this.tube);
    const tk = new Kit(this.game, this.tube, this);
    tk.cyl(0.055, 0.045, 1.2, [0, 0, -0.15], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18 });
    tk.cyl(0.065, 0.065, 0.08, [0, 0, -0.72], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18 });
    for (const z of [-0.4, 0.1]) tk.torus(0.058, 0.008, [0, 0, z], p.dark, { seg: 18, tseg: 4 });
    tk.cyl(0.012, 0.012, 0.28, [0, 0, 0], p.dark, { rot: [0, 0, Math.PI / 2], seg: 8 });
    // the eyepiece end: a ring that holds the lens, and a handle either side of it
    tk.torus(LENS_R + 0.01, 0.012, [0, 0, BACK + 0.03], p.gold, { seg: 32, tseg: 6 });
    tk.box(0.04, 0.04, BACK - 0.05, [0, -0.07, BACK / 2], p.dark);
    for (const s of [-1, 1]) {
      tk.box(GRIP_W - 0.02, 0.02, 0.02, [s * (GRIP_W / 2 + 0.01), 0, BACK], p.dark);
      tk.cyl(0.02, 0.02, 0.11, [s * GRIP_W, 0, BACK], p.wood, { seg: 10 });
      for (const dy of [-0.045, 0.045]) tk.cyl(0.023, 0.023, 0.01, [s * GRIP_W, dy, BACK], p.dark, { seg: 10 });
    }
    // the telescope's own detail: a dew shield, the objective glass, a finder scope on two brackets, a focus knob, a
    // counterweight under the yoke
    tk.cyl(0.07, 0.07, 0.012, [0, 0, -0.68], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 18 });
    tk.cyl(0.058, 0.058, 0.006, [0, 0, -0.762], p.glass, { rot: [Math.PI / 2, 0, 0], seg: 18, glow: true });
    tk.cyl(0.014, 0.014, 0.24, [0, 0.085, -0.12], p.cream, { rot: [Math.PI / 2, 0, 0], seg: 10 });
    tk.cyl(0.017, 0.017, 0.02, [0, 0.085, -0.245], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 10 });
    for (const z of [-0.2, -0.04]) tk.box(0.01, 0.035, 0.012, [0, 0.062, z], p.dark);
    tk.cyl(0.016, 0.016, 0.03, [0.058, -0.02, 0.2], p.dark, { rot: [0, 0, Math.PI / 2], seg: 10 });
    for (const z of [-0.55, -0.3, -0.05, 0.2]) tk.torus(0.051 + z * -0.006, 0.003, [0, 0, z], p.cream, { seg: 18, tseg: 3 });
    tk.commit();
    // the lens: a dark disc, a centre ring, and what it shows
    this.lens = new THREE.Group(); this.lens.position.set(0, 0, BACK + 0.031); this.tube.add(this.lens);
    this.lens.add(new THREE.Mesh(new THREE.CircleGeometry(LENS_R, 32), new THREE.MeshBasicMaterial({ color: 0x0a1020 })));
    const ring = new THREE.Mesh(new THREE.RingGeometry(SCALE * CENTER - 0.0015, SCALE * CENTER, 24), new THREE.MeshBasicMaterial({ color: p.bulb2, transparent: true, opacity: 0.6 }));
    ring.position.z = 0.003; this.lens.add(ring);
    this.ringMat = ring.material;
    this.view = this.tg.map(t => {
      const g = new THREE.Group(), r = t.kind === 'saturn' ? 0.009 : 0.007;
      g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshBasicMaterial({ color: t.col })));
      if (t.kind === 'saturn') { const rr = new THREE.Mesh(new THREE.RingGeometry(r * 1.4, r * 2.1, 24), new THREE.MeshBasicMaterial({ color: p.cream, side: THREE.DoubleSide })); rr.rotation.x = 1.1; g.add(rr); }
      if (t.kind === 'comet') { const tail = new THREE.Mesh(new THREE.ConeGeometry(r * 0.9, r * 7, 10), new THREE.MeshBasicMaterial({ color: p.teal, transparent: true, opacity: 0.5 })); tail.rotation.z = -0.8; tail.position.set(r * 2.4, r * 2.4, 0); g.add(tail); }
      g.position.z = 0.004; g.visible = false; this.lens.add(g);
      return g;
    });
    // a fixed field of faint stars (the same every time), shown only inside the lens
    this.stars = [];
    for (let i = 0; i < 1100; i++) this.stars.push(dirOf((hash(i) - 0.5) * 2.8, 0.02 + hash(i + 5000) * 1.3));
    this.starPts = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3), 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 0.0035 }));
    this.starPts.frustumCulled = false; this.starPts.position.z = 0.002; this.lens.add(this.starPts);
    this.yaw = this.tYaw = 0; this.pitch = this.tPitch = 0.35;
    this.holds = []; this.holdKey = ''; this.off = { y: 0, p: 0 };
    this._decor();
  }

  // ---- round six: an open sky, so the scene stays low in front (below your eye, nothing between you and any target):
  // a timber gate over the way in, an ice ridge, stone lanterns, crystals and a hot pool along the far edge, bamboo
  // behind you at the sides, and a stone star-chart table whose constellations glow. All static, nothing collides.
  _decor() {
    const k = this.kit, p = this.pal, Z = this.zen = zen(k, p);
    Z.gate({ x: 1.42, z: 1.0, h: 2.4 });
    Z.rake(-1.45, 1.45, -1.78, -2.2, { step: 0.1 });
    Z.cliff(-1.5, 1.5, -2.35, { h: 0.55, d: 0.26, w: 0.33 });
    Z.bamboo(-1.38, 0.55, { n: 5, h: 2.3 }); Z.bamboo(1.4, 0.6, { n: 5, h: 2.2 });
    Z.lantern(-1.05, -1.95, 0.9); Z.lantern(1.1, -1.95, 0.9);
    Z.pool(0.35, -2.0, 0.2);
    Z.crystal(-0.35, -2.05, 0.8); Z.crystal(0.75, -2.08, 0.6, { glow: false });
    // the star chart: a stone table at your left, its top painted with the night's targets as glowing dots
    const tx = -1.0, tz = -0.35;
    k.cyl(0.07, 0.1, 0.6, [tx, 0.42, tz], Z.T(Z.stone, 3), { seg: 8 });
    k.cyl(0.26, 0.24, 0.05, [tx, 0.745, tz], Z.T(Z.stone, 4), { seg: 20 });
    k.cyl(0.235, 0.235, 0.008, [tx, 0.772, tz], p.dark, { seg: 20, ground: false });
    k.torus(0.235, 0.006, [tx, 0.776, tz], p.cream, { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 3, ground: false });
    for (let i = 0; i < 18; i++) { const a = zH(i) * Math.PI * 2, r = 0.2 * Math.sqrt(zH(i + 40)); k.sphere(0.005, [tx + Math.cos(a) * r, 0.778, tz + Math.sin(a) * r], p.white, { seg: 4, glow: true, ground: false }); }
    for (const t of this.tg) { const r = 0.2 * (1 - t.el / (Math.PI / 2)), x = tx + Math.sin(t.az0) * r, z = tz - Math.cos(t.az0) * r; k.sphere(t.kind === 'saturn' ? 0.012 : 0.009, [x, 0.78, z], t.col, { seg: 6, glow: true, ground: false }); }
    // the mount: carved bands and a cap of snow on the plinth
    for (const y of [0.18, 0.5]) k.torus(0.224 - 0.16 * (y - 0.11), 0.012, [0, y, PIVOT_Z], Z.T(Z.stone, 7, 0.0), { rot: [Math.PI / 2, 0, 0], seg: 18, tseg: 4 });
    k.cyl(0.15, 0.15, 0.025, [0, 0.62, PIVOT_Z], Z.snow, { seg: 12, ground: false });
    this.onStep(dt => Z.glow(dt));
  }
  award(points, label, pos) { super.award(points, label, pos); this.zen?.flash(); }
  makeAce(pos) { const was = this.ace; super.makeAce(pos); if (!was) this.zen?.flash(true); }
  _buildTray() { return new THREE.Group(); }
  busy() { return !this.cleared; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.rt = -1; this.ended = false; this.next = 0; this.onT = 0; this.found = []; this.holds = []; this.holdKey = '';
    this.yaw = this.tYaw = 0; this.pitch = this.tPitch = 0.35;
    this.pivot = new V3(0, PIVOT_Y + (this.fitY || 0), PIVOT_Z);
    this.yoke.position.copy(this.pivot);
    for (const t of this.tg) { t.az = t.az0; t.m.material.color.set(t.col); }
    this.detail = '';
    this._pose(); this._sky();
  }
  dir(yaw = this.yaw, pitch = this.pitch) { return dirOf(yaw, pitch); }
  tDir(t) { return dirOf(t.az, t.el); }
  // where handle s (-1 left, 1 right) is now (booth-local)
  gripAt(s) { return new V3(s * GRIP_W, 0, BACK).applyQuaternion(lookQ(this.dir())).add(this.pivot); }
  _pose() { this.yoke.rotation.set(0, -this.yaw, 0); this.tube.rotation.set(this.pitch, 0, 0); }
  // the angles that put the handles' middle at c (booth-local)
  anglesFor(c) { const w = this.pivot.clone().sub(c).normalize(); return { yaw: Math.atan2(w.x, -w.z), pitch: Math.asin(clamp(w.y, -1, 1)) }; }

  // ------------------------------------------------------------------ per frame: hands, the hunt, the lens
  tick(dt) {
    const play = this.state === 'play';
    for (const h of this.game.input.hands) {
      if (!h.connected || h.held || !play || this.ended) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || this.holds.some(x => x.hand === h)) continue;
      const hp = this.kit.toLocal(h.holdPoint());
      for (const s of [-1, 1]) {
        if (this.holds.some(x => x.s === s) || hp.distanceTo(this.gripAt(s)) > GRAB_R) continue;
        this.holds.push({ hand: h, btn, s });
        h.pulse(0.3, 25); this.game.audio?.play('pick', { pos: this.kit.toWorld(this.gripAt(s)) });
        if (this.rt < 0) { this.rt = 0; this._ask(); }
        break;
      }
    }
    this.holds = this.holds.filter(x => !(x.hand.up(x.btn) || !x.hand.connected || x.hand.held || !play));
    if (this.holds.length) {
      const q = lookQ(this.dir()), c = new V3();
      for (const x of this.holds) c.add(this.kit.toLocal(x.hand.holdPoint()).sub(new V3(x.s * GRIP_W, 0, 0).applyQuaternion(q)));
      const a = this.anglesFor(c.divideScalar(this.holds.length));
      const key = this.holds.map(x => x.s).join();
      if (key !== this.holdKey) { this.holdKey = key; this.off = { y: a.yaw - this.yaw, p: a.pitch - this.pitch }; }
      this.tYaw = clamp(a.yaw - this.off.y, -YAW_MAX, YAW_MAX); this.tPitch = clamp(a.pitch - this.off.p, P_MIN, P_MAX);
    } else this.holdKey = '';
    const k = 1 - Math.exp(-dt / 0.08);
    this.yaw += (this.tYaw - this.yaw) * k; this.pitch += (this.tPitch - this.pitch) * k;
    this._pose();
    if (play && this.rt >= 0 && !this.ended) {
      this.rt += dt;
      for (const t of this.tg) if (t.drift) t.az = t.az0 + t.drift * this.rt;
      const t = this.tg[this.next], off = this.offset(t);
      if (Math.hypot(off.u, off.v) < CENTER) {
        this.onT += dt;
        if (Math.floor(this.onT * 8) !== this._tk) { this._tk = Math.floor(this.onT * 8); for (const x of this.holds) x.hand.pulse(0.1, 12); }
        if (this.onT >= HOLD) this._found(t);
      } else this.onT = Math.max(0, this.onT - dt * 2);
      const left = Math.ceil(ROUND - this.rt);
      if (left <= 5 && left > 0 && left !== this._last) { this._last = left; this.game.audio?.play('tick', { pos: this.kit.toWorld(this.pivot), strength: 0.4 }); }
      if (this.rt >= ROUND) this._end();
    }
    this._sky(); this._lens();
  }
  idleTick() { this._lens(); }
  // a target's angle from where the telescope points: u to the right, v up (rad)
  offset(t, d = this.dir()) {
    const q = lookQ(d), x = new V3(1, 0, 0).applyQuaternion(q), y = new V3(0, 1, 0).applyQuaternion(q), td = this.tDir(t), f = td.dot(d);
    return { u: Math.atan2(td.dot(x), f), v: Math.atan2(td.dot(y), f), f };
  }
  _ask() {
    const t = this.tg[this.next];
    this.game.fx?.say?.(`Find ${t.name}`, this.kit.toWorld(this.pivot.clone().add(new V3(0, 0.45, 0))));
    this.game.audio?.play('bell', { pos: this.kit.toWorld(this.pivot), strength: 0.3 });
  }
  _found(t) {
    this.found.push(+this.rt.toFixed(1)); this.next++; this.onT = 0;
    const at = this.kit.toWorld(this.pivot.clone().add(new V3(0, 0.4, 0.2)));
    t.m.material.color.set(this.pal.bulb2);
    for (const x of this.holds) x.hand.pulse(0.5, 50);
    this.game.audio?.play('ding', { pos: at, strength: 0.6 });
    this.log.push({ ev: 'found', n: this.next, t: +this.rt.toFixed(2) });
    if (this.next >= this.tg.length) {
      if (this.rt <= this.L.par) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.detail = `All five in ${this.rt.toFixed(1)} s!`; }
      else {
        this.award(PTS, t.name, at);
        const bonus = Math.round(BONUS * clamp((ROUND - this.rt) / (ROUND - this.L.par), 0, 1) ** 2);
        if (bonus > 0) this.award(bonus, 'time', at.clone().add(new V3(0, 0.15, 0)));
        this.detail = `All five in ${this.rt.toFixed(1)} s`;
      }
      this.ended = true; this.later(1.4, () => this.clear());
      return;
    }
    this.award(PTS, t.name, at);
    this.detail = `${this.next} of ${this.tg.length} found`;
    this._ask();
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    this.game.audio?.play('buzzer', { pos: this.kit.toWorld(this.pivot) });
    this.detail = `${this.next} of ${this.tg.length} found`;
    this.later(0.8, () => this.clear());
  }
  _sky() { for (const t of this.tg) t.m.position.copy(this.tDir(t).multiplyScalar(SKY).add(this.pivot)); }
  // the lens: whatever sky lies within its 3 degrees, placed by angle
  _lens() {
    const on = this.state === 'play' || this.state === 'wrap';
    this.lens.children.forEach((c, i) => { if (i > 1) c.visible = on && c.visible; });
    if (!on) { this.starPts.visible = false; for (const v of this.view) v.visible = false; return; }
    const d = this.dir(), q = lookQ(d), x = new V3(1, 0, 0).applyQuaternion(q), y = new V3(0, 1, 0).applyQuaternion(q), lim = Math.cos(FOV * 1.5);
    this.tg.forEach((t, i) => {
      const o = this.offset(t, d), r = Math.hypot(o.u, o.v), v = this.view[i];
      v.visible = o.f > 0 && r < FOV * 0.97;
      if (v.visible) v.position.set(o.u * SCALE, o.v * SCALE, 0.004);
    });
    const pos = this.starPts.geometry.attributes.position; let n = 0;
    for (const s of this.stars) {
      const f = s.dot(d); if (f < lim) continue;
      const u = Math.atan2(s.dot(x), f), v = Math.atan2(s.dot(y), f);
      if (Math.hypot(u, v) > FOV * 0.97) continue;
      pos.setXYZ(n++, u * SCALE, v * SCALE, 0); if (n >= 60) break;
    }
    pos.needsUpdate = true; this.starPts.geometry.setDrawRange(0, n); this.starPts.visible = n > 0;
    this.ringMat.color.set(this.onT > 0 ? this.pal.gold : this.pal.bulb2);
  }
  aimTargets() { return this.tg.map(t => this.kit.toWorld(t.m.position)); }

  // ------------------------------------------------------------------ a scripted observer
  // Takes both handles. For each target: reads the sign, swings roughly toward it by eye (with an error by skill), then
  // looks in the lens: if the target isn't in view it searches in a widening spiral round where it looked; once it is,
  // it makes small corrections (with a lag and a hand tremor by skill) until it holds in the ring.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = Math.max(0.0005, bySkill(skill, BOT[key]));
    P.read *= Math.exp(0.3 * g()); P.swing *= Math.exp(0.2 * g()); P.rough *= Math.exp(0.3 * g());   // some turns go better than others
    const hq = this.kit.quatWorld([0, 0, 0]), L = d.hand('left');
    for (const [side, s] of [['left', -1], ['right', 1]]) {
      const h = d.hand(side);
      await d.move(side, this.kit.toWorld(this.gripAt(s)).sub(h.holdOffset.clone().applyQuaternion(hq)), 0.6, hq);
      await d.set(side, 'grip', 1); await d.wait(side, 0.05);
    }
    // the hands for a telescope direction (through the grab offsets)
    let cy = this.yaw, cp = this.pitch, ty = 0, tp = 0, n = -1, phase = '', pt = 0, sa = 0, tremY = 0, tremP = 0;
    const place = () => {
      const mid = this.pivot.clone().sub(dirOf(cy + this.off.y, cp + this.off.p).multiplyScalar(BACK));
      const qq = lookQ(dirOf(cy, cp));
      for (const [h, s] of [[L, -1], [d.hand('right'), 1]]) { const p = mid.clone().add(new V3(s * GRIP_W, 0, 0).applyQuaternion(qq)); h.pos.copy(this.kit.toWorld(p)).sub(h.holdOffset.clone().applyQuaternion(hq)); h.quat.copy(hq); h.aimPos.copy(h.pos); h.aimQuat.copy(hq); }
    };
    await d.custom('right', (h, t, dt) => {
      if (!alive()) return true;
      if (this.rt < 0) return false;
      if (n !== this.next) { n = this.next; phase = 'read'; pt = 0; }
      const tg = this.tg[n]; if (!tg) return true;
      pt += dt;
      tremY += (g() * P.trem - tremY) * Math.min(1, dt * 6); tremP += (g() * P.trem - tremP) * Math.min(1, dt * 6);
      if (phase === 'read' && pt > P.read) { phase = 'swing'; pt = 0; ty = tg.az + P.rough * g(); tp = clamp(tg.el + P.rough * g(), P_MIN, P_MAX); }
      else if (phase === 'swing') {
        const dy = ty - cy, dp = tp - cp, L2 = Math.hypot(dy, dp), st = P.swing * dt;
        if (L2 > st) { cy += dy * st / L2; cp += dp * st / L2; } else { cy = ty; cp = tp; phase = 'look'; pt = 0; sa = 0; }
      } else if (phase === 'look') {
        const o = this.offset(tg);
        if (Math.hypot(o.u, o.v) < FOV * 0.9 && o.f > 0) {
          // in the lens: small moves toward the middle (it sees the target where the lens shows it)
          const kk = Math.min(1, P.gain * dt);
          cy += o.u * kk; cp = clamp(cp + o.v * kk, P_MIN, P_MAX);
        } else {
          // not in view: a slow widening spiral round where it looked
          sa += dt * 2.2; const rr = 0.012 * sa;
          cy = ty + Math.cos(sa) * rr; cp = clamp(tp + Math.sin(sa) * rr, P_MIN, P_MAX);
          if (rr > 0.3) { phase = 'swing'; ty = tg.az + P.rough * 0.5 * g(); tp = clamp(tg.el + P.rough * 0.5 * g(), P_MIN, P_MAX); }
        }
      }
      const sy = cy, sp = cp; cy += tremY; cp += tremP; place(); cy = sy; cp = sp;
      return false;
    });
  }
}

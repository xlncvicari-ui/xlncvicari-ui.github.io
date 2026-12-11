// BREATH ORB: a soft glowing orb rests in a stone bowl in front of you. Bring both hands to it, one either side, as if
// holding a ball of light: it rises between your hands and begins to breathe, slowly growing (breathe in) and
// shrinking (breathe out) to a calm rhythm, with pauses on some layouts. Follow its surface with your hands, moving
// them apart and together as it breathes. The closer your hands stay to its surface, the warmer it glows.
// Real-life trick (paced breathing, as in tai chi and meditation apps): a long, slow out-breath calms you, and the
// way to follow a rhythm is to feel it coming, not to chase it. Move with the orb as it starts to change, smoothly,
// not in jerks after it.
// Here: the orb's radius goes from 9 to 21 cm and back on a smooth (eased) curve. Every frame the game measures how far
// your hands' half-spacing is from the orb's radius, and that both hands are round the orb (their midpoint within
// 12 cm of its middle; the orb drifts gently to follow your hands). Within 6 mm is a perfect match, and the match
// falls to nothing at 4 cm off. Your score is the average match over the whole session (about 30 s, starting when both
// hands first rest on the orb). Nothing to throw, nothing random.
// Points: a 25% match or less is 0 and a 95% match is 99, in a straight line between. ACE: a 95% match or better.
// Layouts (our own names): Ocean Breath (in 4 s, out 6 s, three times), Square Breath (in 4, hold 4, out 4, hold 4,
// twice), Moon Breath (in 5, hold 3, out 7, twice).
import { THREE, V3, clamp } from '../core/util.js';
import { Kit } from '../core/kit.js';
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

const R_MIN = 0.09, R_MAX = 0.21, PERFECT = 0.006, TOL = 0.04, MID = 0.12, ORB_Y = 1.2;
const LO = 0.25, HI = 0.95;                                    // match share for 0 points and for the ACE (99 just under it)
// phases: [kind, seconds] with kind 'in' | 'out' | 'hold'
const LAYOUTS = [
  { name: 'Ocean Breath', phases: [['in', 4], ['out', 6]], cycles: 3 },
  { name: 'Square Breath', phases: [['in', 4], ['hold', 4], ['out', 4], ['hold', 4]], cycles: 2 },
  { name: 'Moon Breath', phases: [['in', 5], ['hold', 3], ['out', 7]], cycles: 2 },
];
const SAY = { in: 'Breathe in...', out: 'And out...', hold: 'Hold...' };
const ease = k => 0.5 - 0.5 * Math.cos(Math.PI * clamp(k, 0, 1));
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: how late they follow (s), how far off their sense of the size is (share), hand wobble (m), how
// often their attention drifts (per s) and how far (m)
const BOT = { lag: [0.8, 0.46, 0.2], scale: [0.2, 0.085, 0.045], wob: [0.015, 0.008, 0.004], drift: [0.12, 0.035, 0.006], driftM: [0.04, 0.025, 0.012] };

export default class BreathOrb extends Booth {
  static info = {
    id: 'breathorb', name: 'Breath Orb', icon: 'orb',
    how: 'Hold the orb between your hands and follow it as it breathes in and out.', ace: 'A 95% match or better',
    items: 0, shell: { w: 2.4, d: 2.0, walls: false, back: false, counter: false }, wrap: 1.6,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const sand = p.sand ?? p.cream, stone = p.stone ?? p.metal;
    this.cycleT = L.phases.reduce((s, x) => s + x[1], 0);
    this.total = this.cycleT * L.cycles;
    // raked sand in rings round the bowl, three stones, low lanterns that light one by one as the breaths go by
    k.box(2.3, 0.02, 1.9, [0, 0.11, -0.4], sand, { ground: false });
    for (let i = 0; i < 6; i++) k.torus(0.45 + i * 0.13, 0.005, [0, 0.122, 0.2], new THREE.Color(sand).multiplyScalar(0.9).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 3, ground: false });
    for (const [x, z, s] of [[0.85, -0.9, 0.12], [0.98, -0.75, 0.07], [-0.9, -0.85, 0.1]]) k.sphere(s, [x, 0.12 + s * 0.35, z], stone, { seg: 12, scale: [1.3, 0.6, 1.1] });
    this.beads = [];
    const n = L.cycles;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.32, z = -0.95;
      k.cyl(0.06, 0.07, 0.3, [x, 0.27, z], stone, { seg: 8 });
      k.cyl(0.075, 0.06, 0.03, [x, 0.43, z], stone, { seg: 8 });
      for (let j = 0; j < 4; j++) { const a = j / 4 * Math.PI * 2 + Math.PI / 4; k.box(0.012, 0.15, 0.012, [x + Math.cos(a) * 0.078, 0.5, z + Math.sin(a) * 0.078], stone); }
      k.cone(0.125, 0.08, [x, 0.615, z], new THREE.Color(stone).multiplyScalar(0.9 + 0.08 * i).getHex(), { seg: 4, rot: [0, Math.PI / 4, 0] });
      k.cone(0.075, 0.035, [x, 0.6, z], p.snow ?? p.white, { seg: 4, rot: [0, Math.PI / 4, 0], ground: false });
      k.sphere(0.018, [x, 0.66, z], stone, { seg: 6 });
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ color: p.dark }));
      m.position.set(x, 0.48, z); this.root.add(m); this.beads.push(m);
    }
    // the orb, a warm core inside it, and two soft glows where your hands meet it
    this.orbMat = new THREE.MeshPhongMaterial({ color: p.bulb2, emissive: new THREE.Color(p.teal), emissiveIntensity: 0.4, transparent: true, opacity: 0.55, shininess: 80, depthWrite: false });
    this.orb = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), this.orbMat);
    this.core = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 10), new THREE.MeshBasicMaterial({ color: p.bulb }));
    this.orb.add(this.core); this.orb.renderOrder = 3;
    this.touch = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: p.bulb2, transparent: true, opacity: 0.5, depthWrite: false })); m.visible = false; this.root.add(m); return m; });
    this.root.add(this.orb);
    this.home = new V3(0, ORB_Y, -0.4);
    this.c = this.home.clone(); this.r = R_MIN;
    this._decor();
  }

  // ---- round six: a quiet corner: a timber gate behind the breath lanterns, raked sand, an ice cliff, bamboo, a stone
  // lantern, a steaming pool and crystals, a meditation cushion on either side. All static, nothing collides.
  _decor() {
    const k = this.kit, p = this.pal, Z = this.zen = zen(k, p);
    Z.gate({ x: 1.05, z: -1.28, h: 2.25 });
    Z.rake(-1.15, 1.15, -1.36, -1.95, { step: 0.1 });
    Z.cliff(-1.2, 1.2, -2.12, { h: 1.15, d: 0.3 });
    Z.bamboo(-0.85, -1.66, { n: 5, h: 2.2 }); Z.bamboo(0.95, -1.75, { n: 3, h: 1.8, r: 0.12 });
    Z.lantern(0.62, -1.68, 1.05);
    Z.pool(-0.18, -1.7, 0.22);
    Z.crystal(0.22, -1.9, 1.0); Z.crystal(-0.55, -1.92, 0.7, { glow: false });
    for (const s of [-1, 1]) {
      const x = s * 0.8, z = -0.25;
      k.cyl(0.17, 0.19, 0.07, [x, 0.155, z], new THREE.Color(p.purple).lerp(new THREE.Color(p.cream), 0.45).getHex(), { seg: 16 });
      k.torus(0.18, 0.012, [x, 0.17, z], p.cream, { rot: [Math.PI / 2, 0, 0], seg: 20, tseg: 4, ground: false });
      k.sphere(0.022, [x, 0.195, z], p.cream, { seg: 6, ground: false });
    }
    this.onStep(dt => Z.glow(dt));
  }
  award(points, label, pos) { super.award(points, label, pos); this.zen?.flash(); }
  makeAce(pos) { const was = this.ace; super.makeAce(pos); if (!was) this.zen?.flash(true); }
  // the stone bowl the orb rests in (it stands where the tray would: in the middle, at the player's height fit)
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal, stone = p.stone ?? p.metal;
    k.cyl(0.08, 0.12, 0.82, [0, 0.41, 0], stone, { seg: 10 });
    k.lathe([[0.04, 0.82], [0.13, 0.88], [0.16, 0.94]], [0, 0, 0], new THREE.Color(stone).multiplyScalar(0.85).getHex(), { seg: 20 });
    k.torus(0.16, 0.01, [0, 0.94, 0], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 4 });
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; k.sphere(0.05, [Math.cos(a) * 0.15, 0.88, Math.sin(a) * 0.15], new THREE.Color(i % 2 ? p.pink : p.cream).lerp(new THREE.Color(stone), 0.45).getHex(), { seg: 8, scale: [0.55, 0.9, 0.25], rot: [0, -a + Math.PI / 2, 0], ground: false }); }
    k.torus(0.1, 0.008, [0, 0.62, 0], new THREE.Color(stone).multiplyScalar(0.8).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 18, tseg: 4 });
    k.cyl(0.2, 0.22, 0.04, [0, 0.075, 0], new THREE.Color(p.green).lerp(new THREE.Color(stone), 0.5).getHex(), { seg: 18 });
    k.commit();
    return g;
  }
  busy() { return !this.cleared; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t = -1; this.sum = 0; this.n = 0; this.ended = false; this.phaseI = -1; this.lastPulse = 0; this.acc = 0;
    this.home.copy(this.kit.toLocal(this.tray.localToWorld(new V3(0, 0, 0)))).setY(ORB_Y + (this.fitY || 0));
    this.rest = this.home.clone().setY(0.94 + (this.fitY || 0) + R_MIN * 0.8);
    this.c.copy(this.rest); this.r = R_MIN;
    for (const b of this.beads) b.material.color.set(this.pal.dark);
    this.detail = '';
    this._draw();
  }
  // the orb's radius at session time t (s)
  radiusAt(t) {
    const L = this.L;
    if (t < 0) return R_MIN;
    let s = t % this.cycleT, r = R_MIN;
    for (const [kind, d] of L.phases) {
      if (s <= d) { if (kind === 'in') return R_MIN + (R_MAX - R_MIN) * ease(s / d); if (kind === 'out') return R_MAX - (R_MAX - R_MIN) * ease(s / d); return r; }
      s -= d; r = kind === 'in' ? R_MAX : kind === 'out' ? R_MIN : r;
    }
    return r;
  }
  phaseAt(t) { let s = ((t % this.cycleT) + this.cycleT) % this.cycleT, i = 0; for (const [, d] of this.L.phases) { if (s < d) return i; s -= d; i++; } return 0; }

  // ------------------------------------------------------------------ per frame
  tick(dt) {
    const hands = this.game.input.hands.filter(h => h.connected);
    const hp = hands.map(h => this.kit.toLocal(h.holdPoint()));
    const play = this.state === 'play' && !this.ended;
    // start: both hands resting on the orb
    if (play && this.t < 0 && hp.length === 2) {
      const on = hp.every(q => Math.abs(q.distanceTo(this.c) - this.r) < 0.07);
      if (on) { this.t = 0; this.game.audio?.play('bell', { pos: this.kit.toWorld(this.c), strength: 0.4 }); for (const h of hands) h.pulse(0.3, 40); }
    }
    if (play && this.t >= 0) {
      this.t += dt;
      this.r = this.radiusAt(this.t);
      // the orb lifts to its place, then drifts gently to stay between your hands
      const mid = hp.length === 2 ? hp[0].clone().add(hp[1]).multiplyScalar(0.5) : this.home;
      const want = this.home.clone().add(mid.clone().sub(this.home).clampLength(0, 0.15));
      this.c.lerp(want, 1 - Math.exp(-dt / 0.9));
      // how well the hands match it
      let acc = 0;
      if (hp.length === 2) {
        const half = hp[0].distanceTo(hp[1]) / 2, off = mid.distanceTo(this.c);
        acc = clamp(1 - Math.max(0, Math.abs(half - this.r) - PERFECT) / (TOL - PERFECT), 0, 1) * (off < MID ? 1 : clamp(1 - (off - MID) / 0.06, 0, 1));
      }
      this.acc += (acc - this.acc) * (1 - Math.exp(-dt / 0.3));
      this.sum += acc * dt; this.n += dt;
      // a soft pulse in both hands while you're with it, and at every change of breath
      const ph = this.phaseAt(this.t);
      if (ph !== this.phaseI) { this.phaseI = ph; const kind = this.L.phases[ph][0]; this.game.fx?.say?.(SAY[kind], this.kit.toWorld(this.c.clone().add(new V3(0, 0.34, 0)))); for (const h of hands) h.pulse(0.25, 30); this.game.audio?.play('tick', { pos: this.kit.toWorld(this.c), strength: 0.2 }); }
      if (acc > 0.8 && this.t - this.lastPulse > 1) { this.lastPulse = this.t; for (const h of hands) h.pulse(0.08, 20); }
      const done = Math.floor(this.t / this.cycleT);
      this.beads.forEach((b, i) => b.material.color.set(i < done ? this.pal.bulb : this.pal.dark));
      this.detail = `${Math.round(100 * this.sum / Math.max(1e-6, this.n))}% match`;
      if (this.t >= this.total) this._end();
    } else if (this.t < 0) { this.c.lerp(this.rest, 1 - Math.exp(-dt / 0.4)); this.r = R_MIN; }
    this._draw(hp);
  }
  idleTick() { this._draw(); }
  _end() {
    this.ended = true;
    const m = this.sum / Math.max(1e-6, this.n), at = this.kit.toWorld(this.c.clone().add(new V3(0, 0.3, 0)));
    this.log.push({ ev: 'match', m: +m.toFixed(3) });
    this.detail = `${Math.round(m * 100)}% match`;
    if (m >= HI) { this.makeAce(at); this.game.fx?.burst?.('sparkle', at, this.pal.gold); }
    else { const pts = Math.round(99 * clamp((m - LO) / (HI - LO), 0, 1)); if (pts > 0) this.award(pts, `${Math.round(m * 100)}% match`, at); }
    this.game.audio?.play('bell', { pos: at, strength: 0.6 });
    this.later(0.6, () => this.clear());
  }
  _draw(hp = null) {
    this.orb.position.copy(this.c); this.orb.scale.setScalar(this.r);
    const warm = this.t >= 0 ? this.acc : 0;
    this.orbMat.emissive.set(this.pal.teal).lerp(new THREE.Color(this.pal.bulb), warm);
    this.orbMat.emissiveIntensity = 0.35 + 0.5 * warm;
    this.touch.forEach((m, i) => {
      const q = hp?.[i];
      if (!q || this.t < 0 || this.ended) { m.visible = false; return; }
      const d = q.clone().sub(this.c), dist = d.length(), near = clamp(1 - Math.abs(dist - this.r) / 0.06, 0, 1);
      m.visible = near > 0.05; m.position.copy(this.c).addScaledVector(d.normalize(), this.r); m.scale.setScalar(0.012 + 0.03 * near);
    });
  }
  finish() { this.touch.forEach(m => { m.visible = false; }); super.finish(); }

  // ------------------------------------------------------------------ a scripted player
  // Brings both hands to the orb, then holds them either side of it, following its size a little late (or, practised,
  // right with it), with a sense of the size that is a little off, a small wobble, and moments its attention drifts.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = bySkill(skill, BOT[key]);
    for (const key in P) P[key] = Math.max(0, P[key]);
    P.lag *= Math.exp(0.6 * g()); P.wob *= Math.exp(0.35 * g());   // some sessions go better than others
    const sc = 1 + P.scale * g(), hq = this.kit.quatWorld([0, 0, 0]);
    const L = d.hand('left'), R = d.hand('right');
    const put = (h, local) => { h.pos.copy(this.kit.toWorld(local)).sub(h.holdOffset.clone().applyQuaternion(hq)); h.quat.copy(hq); h.aimPos.copy(h.pos); h.aimQuat.copy(hq); };
    // reach in and rest the hands on the orb
    const c0 = this.c.clone();
    await Promise.all([d.move('left', this.kit.toWorld(c0.clone().add(new V3(-R_MIN - 0.01, 0, 0))).sub(L.holdOffset.clone().applyQuaternion(hq)), 0.8, hq),
      d.move('right', this.kit.toWorld(c0.clone().add(new V3(R_MIN + 0.01, 0, 0))).sub(R.holdOffset.clone().applyQuaternion(hq)), 0.8, hq)]);
    let half = R_MIN + 0.01, wa = 0, wb = 0, drift = 0, driftT = 0, ctr = this.c.clone();
    await d.custom('right', (h, t, dt) => {
      if (!alive()) return true;
      const tt = this.t < 0 ? -1 : this.t;
      const want = this.radiusAt(tt < 0 ? -1 : tt + 0.02) * sc;
      half += (want - half) * (1 - Math.exp(-dt / Math.max(0.03, P.lag)));
      wa += (g() * P.wob - wa) * Math.min(1, dt * 4); wb += (g() * P.wob - wb) * Math.min(1, dt * 4);
      if (driftT > 0) driftT -= dt; else if (rnd() < P.drift * dt) { driftT = 0.6 + rnd(); drift = P.driftM * (rnd() < 0.5 ? -1 : 1); }
      const dr = driftT > 0 ? drift : 0;
      ctr.lerp(this.c, 1 - Math.exp(-dt / 0.25));
      put(L, ctr.clone().add(new V3(-(half + dr + wa), 0, 0)));
      put(h, ctr.clone().add(new V3(half + dr + wb, 0, 0)));
      return false;
    });
  }
}

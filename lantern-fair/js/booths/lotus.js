// LOTUS LANTERNS: a gentle stream runs left to right in front of you in a stone channel, widening at the far right into
// a row of little inlets. Some inlets are lit by a lantern (each shows its points); the ones between are dark. Pick up a
// floating lotus lantern (a paper lotus with a candle inside) and SET it down on the water (lower it gently and let
// go just above the surface); the current carries it away. Where you set it across the stream, and on two layouts
// when, decides which inlet it drifts into.
// Real-life trick (floating lantern festivals): set it down, don't drop it. Lower it until it touches the water and
// open your hand; a lantern dropped from a height or let go with a swing tips over and its candle goes out. And
// watch the water: a stream keeps its lanes, so a lantern set a hand's width nearer the bank arrives far nearer that
// bank once the channel widens.
// Here: the water follows lanes that never cross (the lane you set it in is the lane it arrives in, spread out about
// 2.8 times as the channel widens; a lotus lags a little behind the water's turns), slower near the banks. Let go
// within 18 cm of the water and slower than 0.8 m/s and it floats on with its candle lit; otherwise it tips and goes out (it still drifts, but scores nothing). Lotuses don't
// bump each other. Nothing random: the water is the same on every turn of a layout (a whirl's rhythm starts with your
// turn).
// Points: each lit inlet shows its points (8 to 20); dark inlets score nothing (99 at most). ACE: a lotus into the
// small gold inlet.
// Layouts: One Current (a steady stream), Round the Rock (a rock in the middle splits the water; the gold inlet sits
// right behind it), Slow Whirl (a whirlpool in the middle that slowly grows and fades, pushing lotuses sideways more
// or less depending on when they pass).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { GROUP_HELD } from '../core/phys.js';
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

const STAND = 0.2, N = 4, WY = 0.7, LR = 0.06, U = 0.2;
const X0 = -1.5, XA = 0.3, XB = 1.15, X_END = 1.25;        // channel start, where it starts and stops widening, the inlets
const Z0 = -0.5, H0 = 0.22, Z1 = -0.85, H1 = 0.62;        // lane middle and half-width before and after widening
const SET_H = 0.18, SET_V = 0.8;                          // let go within this height of the water and slower than this
// inlets across the end, from the near bank (s = -1) to the far bank (s = 1): [from, to, points (0 = gold, -1 = dark)]
const LAYOUTS = [
  { name: 'One Current', mouths: [[-1, -0.72, 14], [-0.68, -0.4, 10], [-0.37, -0.31, 0], [-0.28, -0.02, -1], [0.02, 0.3, 20], [0.34, 0.58, -1], [0.62, 1, 16]] },
  { name: 'Round the Rock', rock: { x: 0.5, r: 0.07 }, mouths: [[-1, -0.5, 8], [-0.46, -0.3, 14], [-0.26, 0.29, -1], [0.325, 0.36, 0], [0.39, 0.47, 10], [0.5, 0.68, 18], [0.71, 1, 10]] },
  { name: 'Slow Whirl', whirl: { x: 0.55, g: 0.1, P: 10 }, mouths: [[-1, -0.64, 14], [-0.6, -0.36, -1], [-0.32, -0.08, 20], [-0.04, 0.22, 10], [0.255, 0.305, 0], [0.34, 0.62, 18], [0.66, 1, -1]] },
];
const sm = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const zc = x => Z0 + (Z1 - Z0) * sm((x - XA) / (XB - XA));
const hw = x => H0 + (H1 - H0) * sm((x - XA) / (XB - XA));
// The water as a stream function (its lanes are the lines where psi stays the same, so lanes never cross and nothing
// piles up): the widening channel, plus flow round a rock, plus a whirl whose strength rises and falls with time.
function psi(L, x, z, t) {
  let v = U * H0 * (z - zc(x)) / hw(x);
  if (L.rock) { const rx = x - L.rock.x, rz = z - zc(L.rock.x), Ul = U * H0 / hw(L.rock.x); v -= Ul * L.rock.r * L.rock.r * rz / Math.max(rx * rx + rz * rz, 1e-4); }
  if (L.whirl) {
    const W = L.whirl, rx = x - W.x, rz = z - zc(W.x), G = W.g * (0.15 + 0.85 * (0.5 - 0.5 * Math.cos(2 * Math.PI * t / W.P)));
    v -= G / (4 * Math.PI) * Math.log(rx * rx + rz * rz + 0.012) * Math.exp(-(rx * rx + rz * rz) / 0.06);
  }
  return v;
}
// the water's velocity (booth-local m/s, x along the stream, z across) at x, z, time t
function flow(L, x, z, t, out = { x: 0, z: 0 }) {
  const e = 2e-3;
  out.x = (psi(L, x, z + e, t) - psi(L, x, z - e, t)) / (2 * e);
  out.z = -(psi(L, x + e, z, t) - psi(L, x - e, z, t)) / (2 * e);
  return out;
}
// One step of a floating lotus (booth-local x, z and its velocity), keeping it off the banks and the rock.
function floatStep(L, f, dt, t) {
  const w = flow(L, f.x, f.z, t), k = 1 - Math.exp(-dt / 0.25);
  f.vx += (w.x - f.vx) * k; f.vz += (w.z - f.vz) * k;
  f.x += f.vx * dt; f.z += f.vz * dt;
  const c = zc(f.x), h = hw(f.x) - LR * 0.8;
  if (f.z < c - h) { f.z = c - h; f.vz = Math.max(0, f.vz); }
  if (f.z > c + h) { f.z = c + h; f.vz = Math.min(0, f.vz); }
  if (L.rock) {
    const rx = f.x - L.rock.x, rz = f.z - zc(L.rock.x), r = Math.hypot(rx, rz), R = L.rock.r * 0.9;
    if (r < R) { const nx = rx / (r || 1), nz = (rz || 1e-3) / (r || 1); f.x = L.rock.x + nx * R; f.z = zc(L.rock.x) + nz * R; const vn = f.vx * nx + f.vz * nz; if (vn < 0) { f.vx -= vn * nx; f.vz -= vn * nz; } }
  }
}
// which inlet a lotus reaching the end at z goes into (one that hits a post is nudged into the nearest plain inlet: the
// gold one only takes a lotus that arrives right in its mouth)
const laneAt = z => clamp((z - zc(X_END)) / hw(X_END), -1, 1);
const mouthAt = (L, z) => { const s = laneAt(z); let best = null, bd = 9; for (const m of L.mouths) { const d = s < m[0] ? m[0] - s : s > m[1] ? s - m[1] : 0; if (d === 0) return m; if (m[2] !== 0 && d < bd) { bd = d; best = m; } } return best; };
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: where they set it (m error across the stream), how well they read the water (0 = guess .. 1), how
// high and fast they let go (m, m/s), timing error on the whirl (s), going for the gold inlet (share of lotuses)
const BOT = { pos: [0.06, 0.03, 0.018], read: [0, 0.7, 1], high: [0.12, 0.05, 0.03], fast: [0.45, 0.2, 0.06], time: [2.5, 1.0, 0.3], gold: [0, 0.15, 0.6] };

export default class LotusLanterns extends Booth {
  static info = {
    id: 'lotus', name: 'Lotus Lanterns', icon: 'lotus',
    how: 'Set a lotus lantern gently on the water. The current carries it: guide it into a lit inlet.', ace: 'A lotus into the gold inlet',
    items: N, shell: { w: 3.4, d: 2.4, walls: false, back: false, counter: false }, wrap: 1.2, settleMax: 40, throwZ: -3, tray: 'side',
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const sand = p.sand ?? p.cream, stone = p.stone ?? p.metal;
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    k.box(3.3, 0.02, 2.3, [0, 0.11, -0.75], sand, { ground: false });
    // the channel: stone kerbs along both banks, a stone bed, the water as one sheet
    const xs = []; for (let x = X0; x <= X_END + 0.001; x += 0.1) xs.push(x);
    const kerb = new THREE.Color(stone).multiplyScalar(0.9).getHex();
    for (let i = 0; i < xs.length - 1; i++) for (const sgn of [-1, 1]) {
      const a = new V3(xs[i], 0, zc(xs[i]) + sgn * (hw(xs[i]) + 0.04)), b = new V3(xs[i + 1], 0, zc(xs[i + 1]) + sgn * (hw(xs[i + 1]) + 0.04));
      const m = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b) + 0.01, ang = Math.atan2(-(b.z - a.z), b.x - a.x);
      k.box(len, WY + 0.06, 0.08, [m.x, (WY + 0.06) / 2, m.z], i % 2 ? stone : kerb, { rot: [0, ang, 0], collide: true, mat: 'wood' });
    }
    const shape = new THREE.Shape();
    xs.forEach((x, i) => (i ? shape.lineTo(x, -(zc(x) - hw(x))) : shape.moveTo(x, -(zc(x) - hw(x)))));
    [...xs].reverse().forEach(x => shape.lineTo(x, -(zc(x) + hw(x))));
    const bed = new THREE.ShapeGeometry(shape); bed.rotateX(-Math.PI / 2);
    k.add(bed.clone().translate(0, WY - 0.12, 0), [0, 0, 0], new THREE.Color(p.teal).lerp(new THREE.Color(p.dark), 0.5).getHex(), { ground: false });
    this.water = new THREE.Mesh(bed.clone().translate(0, WY, 0), new THREE.MeshPhongMaterial({ color: new THREE.Color(p.ice ?? p.glass).lerp(new THREE.Color(p.teal), 0.3), transparent: true, opacity: 0.45, shininess: 110, specular: 0xffffff, depthWrite: false }));
    this.water.renderOrder = 2; this.root.add(this.water);
    k.colBox(X_END - X0, 0.1, 1.6, [(X0 + X_END) / 2, WY - 0.17, Z1], null, 'water');
    // white flecks along a few lanes show the current
    for (const s of [-0.7, -0.35, 0, 0.35, 0.7]) for (let x = -1.2; x < X_END; x += 0.32) { const z = zc(x) + s * hw(x); k.box(0.06, 0.003, 0.008, [x, WY + 0.004, z], p.snow ?? p.white, { glow: true, ground: false }); }
    // the source: a little stone spout at the left
    k.box(0.2, 0.5, hw(X0) * 2 + 0.2, [X0 - 0.1, WY + 0.1, zc(X0)], stone, { collide: true });
    // the inlets: posts between them, a lantern over every lit one (gold for the gold one), dark water behind
    const c = zc(X_END), h = hw(X_END);
    const edges = new Set(); for (const m of L.mouths) { edges.add(m[0]); edges.add(m[1]); }
    for (const e of edges) if (Math.abs(e) < 0.999) k.cyl(0.02, 0.025, 0.24, [X_END + 0.02, WY + 0.06, c + e * h], p.wood, { seg: 8 });
    for (const m of L.mouths) {
      const zm = c + (m[0] + m[1]) / 2 * h, wz = (m[1] - m[0]) * h;
      k.box(0.35, 0.02, wz, [X_END + 0.2, WY - 0.02, zm], m[2] === -1 ? p.dark : new THREE.Color(p.teal).lerp(new THREE.Color(p.dark), 0.3).getHex(), { ground: false });
      if (m[2] === -1) continue;
      const gold = m[2] === 0, x = X_END + 0.3;
      k.cyl(0.012, 0.012, 0.75, [x, WY + 0.3, zm], p.wood, { seg: 6 });
      k.sphere(gold ? 0.07 : 0.055, [x, WY + 0.72, zm], gold ? p.gold : p.bulb, { seg: 10, scale: [1, 1.2, 1], glow: true });
      for (let i = 0; i < (gold ? 0 : Math.round(m[2] / 6)); i++) k.sphere(0.012, [x - 0.02, WY + 0.52 - i * 0.04, zm], p.bulb2, { seg: 6, glow: true });
    }
    k.box(0.06, 0.06, h * 2 + 0.1, [X_END + 0.38, WY + 0.03, c], stone, { collide: true });
    if (L.rock) k.sphere(L.rock.r, [L.rock.x, WY + 0.02, zc(L.rock.x)], stone, { seg: 14, scale: [1, 0.8, 1], collide: true });
    if (L.whirl) for (let i = 0; i < 3; i++) k.torus(0.08 + i * 0.07, 0.004, [L.whirl.x, WY + 0.003, zc(L.whirl.x)], p.snow ?? p.white, { rot: [Math.PI / 2, 0, 0], seg: 32, tseg: 3, glow: true, ground: false });
    this.lotuses = [];
    this.wt = 0;
    this.onStep(dt => this._step(dt));
    this._decor();
  }

  // ---- round six: past the far bank a timber gate frames a little shrine cove: raked sand, an ice cliff in strata, bamboo,
  // stone lanterns, a hot pool and crystals; the stream's source gets a bamboo spout and a stone basin, and lily pads
  // float at the still edges. All static, nothing collides (nothing new touches the water a lotus floats on).
  _decor() {
    const k = this.kit, p = this.pal, Z = this.zen = zen(k, p);
    Z.gate({ x: 1.5, z: -1.75, h: 2.3 });
    Z.rake(-1.65, 1.65, -1.82, -2.3, { step: 0.1 });
    Z.cliff(-1.7, 1.7, -2.5, { h: 1.3, d: 0.3 });
    Z.bamboo(-1.35, -2.05, { n: 6, h: 2.4 }); Z.bamboo(1.45, -2.1, { n: 4, h: 2.0, r: 0.14 });
    Z.lantern(-0.65, -2.05, 1.1); Z.lantern(0.75, -2.08, 0.95);
    Z.pool(0.05, -2.08, 0.22);
    Z.crystal(-0.25, -2.25, 1.0); Z.crystal(0.38, -2.25, 0.75, { glow: false }); Z.crystal(1.15, -2.2, 0.7);
    // the source: a bamboo pipe pouring into the channel over a stone basin
    const sx = X0 - 0.1, sz = zc(X0);
    k.cyl(0.03, 0.03, 0.5, [sx + 0.1, WY + 0.42, sz], p.green, { rot: [0, 0, Math.PI / 2 - 0.3], seg: 8 });
    k.cyl(0.032, 0.032, 0.015, [sx + 0.28, WY + 0.37, sz], new THREE.Color(p.green).multiplyScalar(0.8).getHex(), { rot: [0, 0, Math.PI / 2 - 0.3], seg: 8 });
    k.cyl(0.035, 0.04, WY + 0.6, [sx - 0.12, (WY + 0.6) / 2 + 0.05, sz], Z.timber, { seg: 8 });
    k.box(0.012, 0.22, 0.03, [sx + 0.36, WY + 0.22, sz], Z.ice, { glow: true, ground: false });
    // lily pads at the still edges of the wide pool (flat, at the water line, never in a lane's middle)
    for (const [x, s, r] of [[0.75, -0.9, 0.06], [0.95, 0.92, 0.07], [0.55, 0.88, 0.05]]) {
      const z = zc(x) + s * (hw(x) - 0.02);
      k.cyl(r, r, 0.006, [x, WY + 0.004, z], Z.T(p.green, x * 10, 0.08), { seg: 14, ground: false });
    }
    this.onStep(dt => Z.glow(dt));
  }
  award(points, label, pos) { super.award(points, label, pos); this.zen?.flash(); }
  makeAce(pos) { const was = this.ace; super.makeAce(pos); if (!was) this.zen?.flash(true); }

  makeItem(i) {
    const p = this.pal, petal = [p.pink, p.white, p.pink, p.cream][i % 4];
    const parts = [{ geom: new THREE.CylinderGeometry(0.05, 0.035, 0.025, 14), color: p.green, pos: [0, -0.01, 0] }];
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; parts.push({ geom: new THREE.ConeGeometry(0.022, 0.06, 6), color: petal, pos: [Math.cos(a) * 0.035, 0.025, Math.sin(a) * 0.035], rot: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5] }); }
    // an inner ring of paler petals standing up round the candle, and a lily pad under it all
    for (let k = 0; k < 6; k++) { const a = (k + 0.5) / 6 * Math.PI * 2; parts.push({ geom: new THREE.ConeGeometry(0.016, 0.05, 5), color: p.cream, pos: [Math.cos(a) * 0.019, 0.032, Math.sin(a) * 0.019], rot: [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25] }); }
    parts.push({ geom: new THREE.CylinderGeometry(0.066, 0.066, 0.004, 18), color: new THREE.Color(p.green).multiplyScalar(0.82).getHex(), pos: [0, -0.024, 0] });
    const t = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), [0, 1, 0], { type: 'ball', r: LR }, { mat: 'cloth', mass: 0.05, ccd: true });
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), this.game.material(p.bulb, 'glow'));
    flame.position.y = 0.035; t.mesh.add(flame);
    const it = this.item(t, { kind: 'lotus', holdOffset: new V3(0, -0.05, -0.05), holdRot: [0, 0, 0], radius: LR, dropSpeed: 99 });
    it.flame = flame; it.fl = null;
    this.lotuses.push(it);
    return it;
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.wt = 0; this.total = 0; this.inlets = [];
    for (const it of this.lotuses) this._clean(it);
    this.detail = '';
  }
  _clean(it) { it.fl = null; it.flame.visible = true; it.settleTime = 0.35; it.body.setGravityScale(1, true); }
  toTray(it) { this._clean(it); super.toTray(it); }

  // ------------------------------------------------------------------ setting it down
  onThrow(it) {
    if (this.state !== 'play') return;
    const l = this.kit.toLocal(it.releasePos), v = it.releaseVel.clone().applyQuaternion(this.rootQ.clone().invert());
    const over = l.x > X0 + 0.1 && l.x < X_END - 0.05 && Math.abs(l.z - zc(l.x)) < hw(l.x);
    if (!over) return;                                        // not over the water: an ordinary drop (it comes back to the tray)
    const set = l.y - WY < SET_H && v.length() < SET_V;
    it.fl = { x: l.x, z: l.z, y: l.y, vx: v.x * 0.4, vz: v.z * 0.4, vy: set ? 0 : v.y, out: !set, falling: l.y > WY + 0.005, done: false, age: 0, end: -1 };
    it.settleTime = 99;
    this.launch(it, it.releasePos.clone(), new V3(), this.kit.quatWorld([0, 0, 0]));
    it.body.setGravityScale(0, true); it._groups(GROUP_HELD);
    this.log.push({ ev: set ? 'set' : 'tipped', x: +l.x.toFixed(3), z: +l.z.toFixed(3), h: +(l.y - WY).toFixed(3), v: +v.length().toFixed(2), t: +this.turnTime.toFixed(2) });
    if (!set) { it.flame.visible = false; this.game.audio?.play('nope', { pos: it.releasePos }); this.game.fx?.say?.('Too high or too fast: the candle went out', it.releasePos.clone().add(new V3(0, 0.25, 0))); }
  }

  // ------------------------------------------------------------------ physics rate: the lotuses on the water
  _step(dt) {
    this.wt += dt;
    for (const it of this.lotuses) {
      const f = it.fl;
      if (!f || f.done || it.state === 'rest' || it.state === 'held') continue;
      f.age += dt;
      if (f.falling) {
        f.vy -= 9.81 * dt; f.y += f.vy * dt; f.x += f.vx * dt; f.z += f.vz * dt;
        if (f.y <= WY) { f.y = WY; f.falling = false; this.game.audio?.play('splash', { pos: this.kit.toWorld([f.x, WY, f.z]), strength: f.out ? 0.6 : 0.15 }); }
      } else if (f.end < 0) {
        floatStep(this.L, f, dt, this.wt);
        if (f.x >= X_END) this._inlet(it, f);
        else if (f.age > 30) this._stop(it);
      } else {
        f.end += dt; f.x += 0.12 * dt;
        if (f.end > 0.8) this._stop(it);
      }
      const bob = f.falling ? 0 : 0.004 * Math.sin(this.wt * 2.2 + it.index);
      const want = this.kit.toWorld([f.x, f.y + bob, f.z]), b = it.body, t = b.translation();
      const v = want.sub(new V3(t.x, t.y, t.z)).multiplyScalar(1 / dt);
      b.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
      b.setAngvel({ x: 0, y: 0.25, z: 0 }, true);
    }
  }
  _inlet(it, f) {
    f.end = 0;
    const m = mouthAt(this.L, f.z), at = this.kit.toWorld([X_END + 0.3, WY + 0.5, zc(X_END) + (m[0] + m[1]) / 2 * hw(X_END)]);
    this.log.push({ ev: 'inlet', s: +laneAt(f.z).toFixed(3), pts: m[2], out: f.out, t: +this.turnTime.toFixed(2) });
    if (f.out || m[2] === -1 || this.state !== 'play') { this.inlets.push('dark'); return; }
    this.game.audio?.play('ding', { pos: at, strength: 0.5 });
    this.game.fx?.burst?.('sparkle', at, m[2] ? this.pal.bulb2 : this.pal.gold, 0.6);
    if (m[2] === 0) {
      this.inlets.push('gold');
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.makeAce(at); this.detail = 'Into the gold inlet!';
      this.later(1.6, () => this.clear());
      return;
    }
    this.inlets.push(m[2]);
    const add = Math.min(m[2], 99 - this.total);
    if (add > 0) { this.total += add; this.award(add, 'inlet', at); }
  }
  _stop(it) {
    it.fl.done = true; it.settleTime = 0.2;
    it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); it.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
  afterThrow() {
    if (!this.ace) this.detail = this.inlets.length ? this.inlets.join(', ') : 'none in yet';
    if (!this.ace && this.used >= N && this.lotuses.every(l => !l.fl || l.fl.done)) this.clear();
  }
  aimTargets() { return this.L.mouths.filter(m => m[2] >= 0).map(m => this.kit.toWorld([X_END, WY, zc(X_END) + (m[0] + m[1]) / 2 * hw(X_END)])); }

  // ------------------------------------------------------------------ a scripted player
  // For each lotus: picks an inlet, works out where across the stream (and, on the whirl, when) to set it by floating a
  // pretend lotus down the water it reads, carries it there, lowers it and opens its hand. Skill sets how well it reads
  // the water, where it really sets it, how gently it lets go, and the timing.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd), hq = this.rootQ.clone();
    const P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    P.read = clamp(P.read, 0, 1); P.gold = clamp(P.gold, 0, 1);
    const end = (x0, z0, t0, Lr) => { const f = { x: x0, z: z0, vx: 0, vz: 0 }; for (let t = 0; t < 30 && f.x < X_END; t += 1 / 120) floatStep(Lr, f, 1 / 120, t0 + t); return laneAt(f.z); };
    const handFor = (it, c) => this.kit.toWorld(c).sub(it.holdOffset.clone().applyQuaternion(hq));
    let n = 0;
    while (alive() && this.used < N) {
      const it = this.lotuses.find(l => l.state === 'rest');
      if (!it) { await d.wait(side, 0.2); continue; }
      const lit = this.L.mouths.filter(m => m[2] > 0), gold = this.L.mouths.find(m => m[2] === 0);
      const m = rnd() < P.gold ? gold : skill > 0.5 ? lit.reduce((a, b) => (b[2] > a[2] ? b : a)) : lit[Math.floor(rnd() * lit.length)];
      const want = (m[0] + m[1]) / 2;
      n++;
      await d.grab(side, it, handFor(it, new V3(0.1, WY + 0.35, -0.2)));
      // read the water: scan across the stream (and the moment, on the whirl) for the lane that arrives in the inlet
      const x0 = -0.15 + 0.1 * ((n % 3) - 1), Lr = P.read > 0.5 ? this.L : { ...this.L, rock: null, whirl: null };
      let best = { z: zc(x0), e: 9, w: 0 };
      const waits = this.L.whirl && P.read > 0.5 ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [0];
      for (const w of waits) {
        const t0 = this.wt + w + 1.2;
        let lo = zc(x0) - hw(x0) + 0.05, hi = zc(x0) + hw(x0) - 0.05, prev = null;
        for (let k = 0; k <= 24; k++) {
          const z = lo + (hi - lo) * k / 24, e = end(x0, z, t0, Lr) - want;
          if (Math.abs(e) < best.e) best = { z, e: Math.abs(e), w };
          if (prev && Math.sign(prev.e) !== Math.sign(e)) {           // refine between the two lanes that bracket it
            let a = prev.z, b = z, ea = prev.e;
            for (let j = 0; j < 8; j++) { const mz = (a + b) / 2, em = end(x0, mz, t0, Lr) - want; if (Math.abs(em) < best.e) best = { z: mz, e: Math.abs(em), w }; if (Math.sign(em) === Math.sign(ea)) { a = mz; ea = em; } else b = mz; }
          }
          prev = { z, e };
        }
        if (best.e < 0.01) break;
      }
      const z = best.z + P.pos * g(), x = x0 + P.pos * 0.5 * g();
      await d.move(side, handFor(it, new V3(x, WY + 0.15, z)), 0.8, hq);
      const wait = Math.max(0, best.w + (this.L.whirl ? P.time * g() : 0));
      if (wait > 0) await d.wait(side, wait);
      const hgt = Math.max(0.01, P.high * (1 + 0.6 * g())), sp = Math.abs(P.fast * (1 + 0.5 * g()));
      await d.move(side, handFor(it, new V3(x, WY + hgt + 0.02, z)), 0.35, hq);
      const dir = new V3(g(), -Math.abs(g()), g()).normalize().applyQuaternion(hq);
      await d.custom(side, (h, t, dt) => { h.pos.addScaledVector(dir, sp * dt); h.aimPos.copy(h.pos); if (t > 0.1) { h.grip = 0; h.trigger = 0; return true; } return false; });
      await d.move(side, this.kit.toWorld([0.25, 1.0, STAND]), 0.4);
    }
    // wait for the last ones to drift in
    for (let t = 0; t < 30 && alive(); t += 0.2) await d.wait(side, 0.2);
  }
}

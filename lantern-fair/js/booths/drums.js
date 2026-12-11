// LANTERN DRUMS: a little row of hand drums in front of you, in the open air. Tap any drum to start: four soft clicks
// count you in, then glowing rings float down onto the drums in time with a calm beat (80 to 88 beats a minute). Hit a
// drum with your hand (the controller itself, no stick) just as its ring lands. About 40 seconds of music.
// Real-life trick (hand drumming): let the beat carry you. Keep your hands low and loose just over the drums and drop
// onto the skin from a few centimetres, instead of lifting high and chasing each ring; you will land on time.
// Here: the same pattern every turn of a layout, so a family compares fairly and a practised player can learn it.
// A hit counts when your hand comes down through the drum skin (at least about half a metre a second) inside its rim.
// Timing: PERFECT within 0.045 s of the ring landing, GOOD within 0.16 s; hitting a drum earlier or later than that while
// a ring is coming uses that ring up (so drumming non-stop doesn't pay). Hitting a drum with no ring near costs nothing.
// Points: a perfect is worth 1, a good 0.3, scaled so a run of all perfects is 99.
// ACE: a full run, every ring hit (perfect or good) with no misses.
// Layouts: Three Drums (a row of three, steady rhythms), Lantern Arc (four drums in an arc round you, runs across them),
// Crossover (four drums, each ring painted for a hand: blue rings for your left hand, orange for your right, and some
// make your arms cross. A ring hit with the other hand only counts as good).
import { THREE, V3, Q, clamp } from '../core/util.js';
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
const PERFECT = 0.045, GOOD = 0.16, TAKE = 0.3;     // timing windows (s); a hit within TAKE uses the ring up
const FALL = 0.55, APPROACH = 1.7;                  // a ring appears this high over its drum, this long before it lands
const HIT_V = 0.5;                                  // the hand must come down at least this fast (m/s)
const COUNT_IN = 4, END_PAUSE = 1.0;
const PTS = { perfect: 1, good: 0.3 };

// drums: [x, z, head height, radius, voice]; voices: 0 low, 1 mid, 2 high, 3 small high
// pattern: one string per bar, eight eighth-note slots; a slot is '.' or one or more drums ('0', '13' for two at once),
// and in Crossover each drum is followed by the hand that plays it (L or R).
const LAYOUTS = [
  { name: 'Three Drums', bpm: 84, drums: [[-0.3, STAND - 0.5, 0.86, 0.14, 0], [0, STAND - 0.56, 0.9, 0.14, 1], [0.3, STAND - 0.5, 0.86, 0.14, 2]],
    bars: ['0 . . . 2 . . .', '0 . . . 2 . 1 .', '0 . 1 . 2 . 1 .', '0 . 0 . 2 . . .', '0 . 1 . 2 . 2 .', '1 . 0 . 1 . 2 1',
      '0 . 1 1 2 . . .', '2 . 1 . 0 . 0 .', '0 . 2 . 0 . 2 .', '1 . 1 . 0 2 . 1', '0 . 1 . 2 . 1 .', '0 1 2 . 02 . . .'] },
  { name: 'Lantern Arc', bpm: 88, drums: arc(4, 0.52, 1.0, [0.82, 0.92, 0.92, 0.82], [0.125, 0.12, 0.12, 0.125], [0, 1, 2, 3]),
    bars: ['0 . . . 3 . 2 .', '1 . . 2 . . 1 .', '0 . 1 . 2 . 3 .', '3 . 2 . 1 . 0 .', '0 . . 1 . . 2 .', '3 . . 2 . . 1 .',
      '0 1 2 3 . . . .', '3 2 1 0 . . . .', '0 . 3 . 0 . 3 .', '1 . 2 . 1 2 . .', '0 1 2 3 3 2 1 0', '03 . . . 12 . . .'] },
  { name: 'Crossover', bpm: 80, drums: [[-0.47, STAND - 0.3, 1.0, 0.11, 3], [-0.17, STAND - 0.52, 0.84, 0.145, 0], [0.17, STAND - 0.52, 0.84, 0.145, 1], [0.47, STAND - 0.3, 1.0, 0.11, 2]],
    bars: ['1L . 1L . 2R . . .', '1L . 2R . 1L . 2R .', '0L . 1L . 3R . 2R .', '1L . 2R . 3R . . .', '2L . 2L . 1R . . .', '2L . 1R . 2L . 1R .',
      '1L . 2R . 3L . 2R .', '0R . . . 1L2R . . .', '1L . 3L . 2R . 0R .', '2L1R . . . 1L2R . . .', '0L . 1L . 2R . 3R .', '1L2R . . . 0L3R . . .'],
    hands: true },
];
function arc(n, R, spread, ys, rs, voices) {
  const out = [];
  for (let i = 0; i < n; i++) { const a = (i / (n - 1) - 0.5) * 2 * spread; out.push([Math.sin(a) * R, STAND - Math.cos(a) * R, ys[i], rs[i], voices[i]]); }
  return out;
}
// bars -> notes [{ b: beat, d: drum, h: 'L'|'R'|null }]
function parse(L) {
  const notes = [];
  L.bars.forEach((bar, bi) => bar.split(/\s+/).forEach((tok, si) => {
    if (tok === '.') return;
    for (const m of tok.matchAll(/(\d)([LR]?)/g)) notes.push({ b: bi * 4 + si * 0.5, d: +m[1], h: m[2] || null });
  }));
  return notes;
}

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: timing error (s), chance to miss a ring altogether, aim error (m), chance to use the other hand on a crossing ring
const BOT = { timing: [0.16, 0.075, 0.038], lapse: [0.08, 0.006, 0.012], aim: [0.06, 0.035, 0.018], cross: [0.45, 0.15, 0.03] };

export default class LanternDrums extends Booth {
  static info = {
    tip: 'Tap a drum to start. Hit each drum with your hand as its glowing ring arrives.',
    id: 'drums', name: 'Lantern Drums', icon: 'drum',
    how: 'Tap a drum to start. Hit each drum with your hand as its glowing ring lands.', ace: 'A full run: every ring hit, no misses',
    items: 1, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  // You play with your bare hands: no items, no tray. (The base makes info.items items; this booth throws its one away.)
  init() {
    super.init();
    for (const it of this.items) it.dispose?.();
    this.items.length = 0;
    return this;
  }
  makeItem() { return { rest() { }, dispose() { } }; }
  _buildTray() { return new THREE.Group(); }

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.invQ = this.kit.quatWorld([0, 0, 0]).invert();
    this.spb = 60 / L.bpm;
    this.notes = parse(L).map((n, i) => ({ ...n, i, t: n.b * this.spb }));
    this.songEnd = (L.bars.length * 4) * this.spb;
    this.drums = L.drums.map(([x, z, y, r, voice], i) => ({ i, x, z, y, r, voice }));

    // ---- open air: a round rug of grass and a low fence of posts and rope behind the drums
    k.cyl(0.95, 1.0, 0.025, [0, 0.112, STAND - 0.45], p.green, { seg: 30, ground: false });
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8 - 0.5) * 2.4, x = Math.sin(a) * 1.05, z = STAND - 0.45 - Math.cos(a) * 1.05;
      k.cyl(0.025, 0.03, 0.5, [x, 0.25, z], p.post, { seg: 6, collide: true, mat: 'wood' });
      k.sphere(0.04, [x, 0.53, z], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 8 });
      if (i < 8) {
        const a2 = ((i + 1) / 8 - 0.5) * 2.4, x2 = Math.sin(a2) * 1.05, z2 = STAND - 0.45 - Math.cos(a2) * 1.05;
        const mid = [(x + x2) / 2, 0.44, (z + z2) / 2], len = Math.hypot(x2 - x, z2 - z);
        k.box(len, 0.012, 0.012, mid, p.cloth1, { rot: [0, -Math.atan2(z2 - z, x2 - x), 0], ground: false });
      }
    }
    // ---- the drums: a waisted wooden shell, painted bands, a rope-tied rim, a cream skin, three short legs
    for (const d of this.drums) this._drum(d);
    // ---- a tall lantern post behind, its lantern pulses with the beat (a moving part)
    k.cyl(0.03, 0.04, 1.9, [0, 0.95, STAND - 1.1], p.post, { seg: 8, collide: true, mat: 'wood' });
    k.box(0.5, 0.03, 0.03, [0, 1.85, STAND - 1.1], p.post, {});
    this.beatMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.beatLamp = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), this.beatMat);
    this.beatLamp.position.set(0, 1.7, STAND - 1.1);
    this.beatLamp.scale.set(1, 1.15, 1);
    this.root.add(this.beatLamp);
    for (const s of [-1, 1]) { k.cone(0.09, 0.07, [s * 0.2, 1.8, STAND - 1.1], p.cloth1, { seg: 10 }); k.sphere(0.05, [s * 0.2, 1.72, STAND - 1.1], p.bulb2, { glow: true, seg: 10 }); }
    k.cone(0.1, 0.08, [0, 1.81, STAND - 1.1], p.cloth2, { seg: 12 });
    // the song bar: a candle along a low beam that burns down through the song
    k.box(0.8, 0.04, 0.05, [0, 0.4, STAND - 1.02], p.trim, {});
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.025, 0.025), this.barMat);
    this.bar.position.set(0, 0.435, STAND - 1.02);
    this.root.add(this.bar);

    // ---- moving parts: one flash disc per drum (lights the skin on a hit), the falling rings (one instanced mesh)
    this.flash = this.drums.map(d => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(d.r * 0.96, 28).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.position.set(d.x, d.y + 0.004, d.z);
      this.root.add(m);
      return { m, k: 0 };
    });
    this.ringGeo = new THREE.TorusGeometry(1, 0.075, 6, 32).rotateX(Math.PI / 2);
    this.rings = new THREE.InstancedMesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), 16);
    this.rings.frustumCulled = false;
    this.root.add(this.rings);
    this.cols = {
      any: new THREE.Color(p.gold).lerp(new THREE.Color(p.bulb2), 0.3), L: new THREE.Color(p.blue).lerp(new THREE.Color(0xffffff), 0.25),
      R: new THREE.Color(p.accent).lerp(new THREE.Color(p.yellow), 0.2), dim: new THREE.Color(p.dark).lerp(new THREE.Color(p.cream), 0.35),
      perfect: new THREE.Color(p.gold), good: new THREE.Color(0xffffff),
    };
    // Crossover: a glowing band on each hand in its colour
    if (L.hands) this.bands = ['L', 'R'].map(s => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 20), new THREE.MeshBasicMaterial({ color: this.cols[s] }));
      m.visible = false; this.root.add(m); return m;
    });
    this.prev = [null, null];
    this._decor();
  }

  // ---- round six: a timber gate behind the fence, raked sand, an ice cliff, bamboo, stone lanterns, a hot pool and
  // crystals; a big festival drum on its cradle in front of the cliff. All static, nothing collides.
  _decor() {
    const k = this.kit, p = this.pal, Z = this.zen = zen(k, p);
    Z.gate({ x: 1.1, z: -1.38, h: 2.3 });
    Z.rake(-1.15, 1.15, -1.45, -2.05, { step: 0.11 });
    Z.cliff(-1.2, 1.2, -2.25, { h: 1.2 });
    Z.bamboo(-0.88, -1.72, { n: 5, h: 2.2 });
    Z.lantern(1.0, -1.98, 1.0);
    Z.pool(-0.25, -1.8, 0.22);
    Z.crystal(0.3, -1.95, 1.0); Z.crystal(-0.6, -1.98, 0.7, { glow: false });
    Z.rock(0.12, -1.6, 0.09);
    // the big festival drum: a barrel on its side in a timber cradle, tacks round both skins, a tasselled cord
    const bx = 0.6, by = 0.62, bz = -1.74, br = 0.26;
    k.cyl(br, br, 0.34, [bx, by, bz], new THREE.Color(p.red).lerp(new THREE.Color(p.wood), 0.45).getHex(), { rot: [0, 0, Math.PI / 2], seg: 20 });
    for (const s of [-1, 1]) {
      k.cyl(br * 0.97, br * 0.97, 0.01, [bx + s * 0.175, by, bz], p.cream, { rot: [0, 0, Math.PI / 2], seg: 20, ground: false });
      for (let j = 0; j < 14; j++) { const a = j / 14 * Math.PI * 2; k.sphere(0.009, [bx + s * 0.16, by + Math.cos(a) * br, bz + Math.sin(a) * br], p.metal, { seg: 5, ground: false }); }
      k.box(0.05, 0.5, 0.06, [bx + s * 0.22, by - 0.32, bz], Z.timber, { rot: [0, 0, -s * 0.12] });
    }
    k.cyl(0.07, 0.07, 0.012, [bx + 0.181, by, bz], p.gold, { rot: [0, 0, Math.PI / 2], seg: 16, ground: false });
    k.box(0.6, 0.05, 0.08, [bx, by - 0.56, bz], Z.timber);
    k.cone(0.02, 0.09, [bx + 0.1, by - br - 0.07, bz + 0.05], p.trim, { seg: 6, ground: false });
    this.onStep(dt => Z.glow(dt));
  }
  award(points, label, pos) { super.award(points, label, pos); this.zen?.flash(); }
  makeAce(pos) { const was = this.ace; super.makeAce(pos); if (!was) this.zen?.flash(true); }

  _drum(d) {
    const k = this.kit, p = this.pal, y = d.y, r = d.r, H = y - 0.18;
    const prof = [[r * 0.62, 0], [r * 0.7, H * 0.25], [r * 0.6, H * 0.55], [r * 0.78, H * 0.82], [r * 0.98, H * 0.96], [r, H]];
    k.lathe(prof.map(([rr, yy]) => [rr, yy]), [d.x, 0.18, d.z], p.wood, { seg: 20, collide: true, mat: 'wood' });
    k.cyl(r * 1.01, r * 1.01, 0.05, [d.x, y - 0.04, d.z], [p.red, p.cloth1, p.teal, p.purple][d.voice % 4], { seg: 22 });
    k.cyl(r * 0.79, r * 0.79, 0.03, [d.x, 0.18 + H * 0.82 - 0.03, d.z], p.cloth2, { seg: 20 });
    k.cyl(r, r, 0.012, [d.x, y - 0.006, d.z], p.cream, { seg: 26 });
    k.torus(r, 0.012, [d.x, y, d.z], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 28 });
    // a painted ring on the skin, brass tacks round the band, and a cord tassel on the side away from you
    k.torus(r * 0.55, 0.004, [d.x, y + 0.0005, d.z], new THREE.Color(p.cream).multiplyScalar(0.82).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 3, ground: false });
    for (let j = 0; j < 12; j++) { const a = j / 12 * Math.PI * 2; k.sphere(0.006, [d.x + Math.cos(a) * r * 1.02, y - 0.022, d.z + Math.sin(a) * r * 1.02], p.metal, { seg: 5, ground: false }); }
    k.cyl(0.003, 0.003, 0.08, [d.x, y - 0.1, d.z - r * 0.99], p.trim, { seg: 4, ground: false });
    k.cone(0.012, 0.04, [d.x, y - 0.155, d.z - r * 0.99], [p.red, p.cloth1, p.teal, p.purple][d.voice % 4], { seg: 6, ground: false });
    // rope zigzag down the shell
    for (let j = 0; j < 8; j++) {
      const a = j / 8 * Math.PI * 2, x0 = d.x + Math.cos(a) * r * 0.98, z0 = d.z + Math.sin(a) * r * 0.98;
      k.box(0.008, 0.16, 0.008, [x0, y - 0.13, z0], p.cream, { rot: [0, -a, 0.35], ground: false });
    }
    for (let j = 0; j < 3; j++) {
      const a = j / 3 * Math.PI * 2 + 0.5;
      k.cyl(0.012, 0.016, 0.2, [d.x + Math.cos(a) * r * 0.62, 0.1, d.z + Math.sin(a) * r * 0.62], p.post, { seg: 6 });
    }
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.started = -1; this.songT0 = -1; this.ended = false; this.nextBeat = 0;
    this.raw = 0; this.awarded = 0; this.nPerfect = 0; this.nGood = 0; this.nMiss = 0; this.phrase = 0; this.phraseMiss = 0; this.phraseGood = 0;
    for (const n of this.notes) { n.res = null; n.at = 0; }
    for (const f of this.flash) { f.k = 0; f.m.material.opacity = 0; }
    this.prev = [null, null];
    for (const d of this.drums) { d.armed0 = true; d.armed1 = true; }
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    this.detail = '';
    this._draw();
  }
  // song clock (s): negative during the count-in, -Infinity before you start
  get song() { return this.songT0 < 0 ? -Infinity : this.turnTime - this.songT0; }

  // ------------------------------------------------------------------ per frame: hands through the drum skins
  tick(dt) {
    const hands = this.game.input.hands;
    for (let hi = 0; hi < 2; hi++) {
      const h = hands[hi];
      if (!h.connected) { this.prev[hi] = null; continue; }
      const cur = h.holdPoint().applyMatrix4(this.inv), prev = this.prev[hi];
      this.prev[hi] = cur;
      if (!prev || this.state !== 'play') continue;
      for (const d of this.drums) {
        const above0 = prev.y - d.y, above1 = cur.y - d.y;
        if (above1 > 0.03 && Math.hypot(cur.x - d.x, cur.z - d.z) < d.r + 0.08) d['armed' + hi] = true;
        if (!(above0 > 0 && above1 <= 0)) continue;
        const f = above0 / (above0 - above1), x = prev.x + (cur.x - prev.x) * f, z = prev.z + (cur.z - prev.z) * f;
        if (Math.hypot(x - d.x, z - d.z) > d.r + 0.02) continue;
        const vy = (prev.y - cur.y) / dt;
        if (vy < HIT_V || d['armed' + hi] === false) continue;
        d['armed' + hi] = false;
        this._hit(d, hi ? 'R' : 'L', h, this.turnTime - (1 - f) * dt, vy);
      }
    }
    if (this.state === 'play') this._clock();
    this._draw(dt);
  }
  idleTick(dt) { this._draw(dt); }

  _hit(d, hand, h, when, vy) {
    const strength = clamp(vy / 3, 0.25, 1);
    this._sound(d, strength);
    this.flash[d.i].k = Math.max(this.flash[d.i].k, 0.35); this.flash[d.i].m.material.color.set(0xffffff);
    h.pulse(0.25 + 0.4 * strength, 25);
    if (this.started < 0) {
      // the first tap starts the count-in
      this.started = this.turnTime;
      this.songT0 = when + COUNT_IN * this.spb;
      this.nextBeat = -COUNT_IN;
      this.game.fx?.say?.('Ready...', this.kit.toWorld([0, 1.5, STAND - 0.9]));
      this.log.push({ ev: 'start', t: +this.turnTime.toFixed(2) });
      return;
    }
    if (this.songT0 < 0 || this.ended) return;
    const st = when - this.songT0;
    let best = null, bd = TAKE;
    for (const n of this.notes) if (!n.res && n.d === d.i && Math.abs(n.t - st) < bd) { bd = Math.abs(n.t - st); best = n; }
    if (!best) return;          // nothing coming: a free beat on the drum
    let res = bd <= PERFECT ? 'perfect' : bd <= GOOD ? 'good' : 'miss';
    if (res === 'perfect' && best.h && best.h !== hand) res = 'good';   // Crossover: the other hand only counts as good
    this._judge(best, res, st - best.t);
  }

  _judge(n, res, off = 0) {
    n.res = res; n.at = this.turnTime;
    const d = this.drums[n.d], wp = this.kit.toWorld([d.x, d.y + 0.12, d.z]);
    if (res === 'perfect') { this.nPerfect++; this.raw += PTS.perfect; }
    else if (res === 'good') { this.nGood++; this.raw += PTS.good; this.phraseGood++; }
    else { this.nMiss++; this.phraseMiss++; }
    const f = this.flash[d.i];
    if (res !== 'miss') {
      f.k = 1; f.m.material.color.copy(this.cols[res]);
      this.game.fx?.popup?.(res === 'perfect' ? 'perfect!' : 'good', wp, this.player, { color: res === 'perfect' ? '#ffd54f' : '#ffffff', size: 0.11, life: 0.55, rise: 0.12, quiet: true });
      if (res === 'perfect') this.game.fx?.burst?.('sparkle', wp, this.pal.gold, 0.35);
    }
    this.log.push({ ev: 'note', i: n.i, res, off: +off.toFixed(3), t: +this.turnTime.toFixed(2) });
  }

  // the song: count-in clicks, beat clicks, rings that pass unhit, points every two bars, the end
  _clock() {
    if (this.songT0 < 0) return;
    const s = this.song;
    // the beat (scheduled a little ahead so it sounds exactly on time)
    while (this.nextBeat * this.spb <= s + 0.06 && this.nextBeat <= this.songEnd / this.spb) {
      const b = this.nextBeat++;
      this._click(b, b * this.spb - s);
    }
    for (const n of this.notes) if (!n.res && s > n.t + TAKE) this._judge(n, 'miss');
    // two-bar phrases: points so far (only the score chime, between phrases)
    const ph = Math.floor((s - TAKE - 0.05) / (8 * this.spb));
    if (ph > this.phrase && s > 0) {
      this.phrase = ph;
      const total = Math.min(99, Math.round(99 * this.raw / this.notes.length));
      if (total > this.awarded) this.award(total - this.awarded, this.phraseMiss ? '' : this.phraseGood ? 'nice!' : 'perfect!', this.kit.toWorld([0, 1.45, STAND - 0.9]));
      this.awarded = Math.max(this.awarded, total);
      this.phraseMiss = 0; this.phraseGood = 0;
    }
    this.bar.scale.x = Math.max(0.001, 1 - clamp(s, 0, this.songEnd) / this.songEnd);
    if (s > this.songEnd + END_PAUSE && !this.ended) this._end();
  }

  _end() {
    this.ended = true;
    const total = Math.min(99, Math.round(99 * this.raw / this.notes.length));
    if (total > this.awarded) this.award(total - this.awarded, '', this.kit.toWorld([0, 1.45, STAND - 0.9]));
    this.awarded = Math.max(this.awarded, total);
    this.detail = `${this.nPerfect} perfect, ${this.nGood} good, ${this.nMiss} missed of ${this.notes.length}`;
    if (!this.nMiss) {
      this.makeAce(this.kit.toWorld([0, 1.5, STAND - 0.8]));
      this.game.fx?.burst?.('confetti', this.kit.toWorld([0, 1.3, STAND - 0.6]), this.pal.gold);
      this.detail = 'Full run! ' + this.detail;
    } else this.game.fx?.say?.(`${this.notes.length - this.nMiss} of ${this.notes.length} rings!`, this.kit.toWorld([0, 1.5, STAND - 0.9]));
    this.later(0.8, () => this.clear());
  }

  // ------------------------------------------------------------------ sound (made here with Web Audio; silent in tests)
  _bus(pos, gain) {
    const a = this.game.audio, c = a?.ctx;
    if (!c || c.state !== 'running') return null;
    const g = c.createGain(), pan = c.createStereoPanner();
    let dist = 1, pn = 0;
    if (pos && a.listener) { const dv = pos.clone().sub(a.listener); dist = Math.max(1, dv.length()); pn = clamp(dv.normalize().dot(a.right || new V3(1, 0, 0)), -1, 1) * 0.7; }
    g.gain.value = gain / dist; pan.pan.value = pn;
    g.connect(pan).connect(a.sfx || c.destination);
    if (a.verbIn) { const w = c.createGain(); w.gain.value = 0.25; pan.connect(w).connect(a.verbIn); setTimeout(() => { try { w.disconnect(); } catch { } }, 3000); }
    setTimeout(() => { try { g.disconnect(); pan.disconnect(); } catch { } }, 3000);
    return { c, out: g };
  }
  _sound(d, k) {
    const b = this._bus(this.kit.toWorld([d.x, d.y, d.z]), 0.9);
    if (!b) return;
    const { c, out } = b, t = c.currentTime + 0.003;
    const [f0, f1, dur, slap] = [[105, 62, 0.42, 0.25], [170, 115, 0.3, 0.4], [260, 190, 0.22, 0.6], [380, 300, 0.16, 0.75]][d.voice];
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55 * k, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
    // the slap of the hand on the skin: a short band of noise
    const a = this.game.audio;
    if (a.noiseBuf) {
      const s = c.createBufferSource(), fl = c.createBiquadFilter(), ng = c.createGain();
      s.buffer = a.noiseBuf; fl.type = 'bandpass'; fl.frequency.value = 900 + 1800 * slap; fl.Q.value = 0.9;
      ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.22 * k * slap + 0.04, t + 0.002); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      s.connect(fl).connect(ng).connect(out); s.start(t, Math.random()); s.stop(t + 0.1);
    }
  }
  // a soft wooden click on every beat (a brighter one on the first of each bar, the count-in brighter still)
  _click(beat, ahead) {
    const lamp = this.beatLamp.position;
    const b = this._bus(this.kit.toWorld([lamp.x, lamp.y, lamp.z]), beat < 0 ? 0.5 : 0.22);
    if (!b) return;
    const { c, out } = b, t = c.currentTime + Math.max(0.002, ahead), first = ((beat % 4) + 4) % 4 === 0;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(first ? 1320 : 990, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(first ? 0.3 : 0.18, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.08);
  }

  // ------------------------------------------------------------------ drawing
  _draw(dt = 0) {
    const s = this.song, m = new THREE.Matrix4(), q = new Q(), sc = new V3(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
    let n = 0;
    if (Number.isFinite(s)) {
      for (const note of this.notes) {
        if (n >= 16) break;
        const ahead = note.t - s;
        if (ahead > APPROACH || (note.res && this.turnTime - note.at > 0.12) || ahead < -TAKE) continue;
        const d = this.drums[note.d], k = clamp(1 - ahead / APPROACH, 0, 1);
        const y = d.y + 0.012 + FALL * Math.max(0, ahead) / APPROACH;
        const r = d.r * (1 + 0.35 * (1 - k)) * (note.res && note.res !== 'miss' ? 1.25 : 1);
        m.compose(new V3(d.x, y, d.z), q, sc.set(r, r * (0.6 + 0.4 * k), r));
        this.rings.setMatrixAt(n, m);
        const col = note.res === 'miss' || ahead < -GOOD ? this.cols.dim : this.cols[note.h || 'any'];
        this.rings.setColorAt(n, col);
        n++;
      }
    }
    for (let i = n; i < 16; i++) this.rings.setMatrixAt(i, hide);
    this.rings.count = 16;
    this.rings.instanceMatrix.needsUpdate = true;
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
    for (const f of this.flash) { f.k = Math.max(0, f.k - dt * 3.2); f.m.material.opacity = 0.75 * f.k; f.m.visible = f.k > 0.01; }
    // the lantern pulses on the beat (and gently before you start)
    const t = this.turnTime || 0, ph = Number.isFinite(s) ? ((s / this.spb) % 1 + 1) % 1 : (t / this.spb) % 1;
    const pulse = Number.isFinite(s) && s < this.songEnd + 0.2 ? Math.exp(-ph * 5) : 0.25 + 0.25 * Math.exp(-ph * 3);
    this.beatLamp.scale.setScalar(0.85 + 0.3 * pulse).y *= 1.15;
    this.beatMat.color.set(this.pal.bulb).lerp(new THREE.Color(0xffffff), 0.6 * pulse);
    if (Number.isFinite(s) && s > this.songEnd - 5 && s < this.songEnd) this.barMat.color.set(Math.floor(s * 4) % 2 ? this.pal.red : this.pal.bulb);
    if (this.bands) {
      const show = this.state === 'play' || this.state === 'wrap';
      this.game.input.hands.forEach((h, i) => {
        const b = this.bands[i]; b.visible = show && h.connected;
        if (b.visible) { b.position.copy(h.pos).applyMatrix4(this.inv); b.quaternion.copy(this.invQ).multiply(h.quat).multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2)); }
      });
    }
  }
  finish() { if (this.bands) for (const b of this.bands) b.visible = false; super.finish(); }
  aimTargets() { return this.drums.map(d => this.kit.toWorld([d.x, d.y, d.z])); }

  // ------------------------------------------------------------------ a scripted drummer, both hands
  // Taps the middle drum to start, then each hand plays its rings: hovers a few centimetres over the next drum and drops
  // through the skin when the ring lands, with a timing and aim error by skill. Left drums to the left hand, right drums
  // to the right; in Crossover the hand the ring asks for (sometimes the wrong one, by skill).
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const HOV = 0.1, V = 1.7;
    const qHand = this.kit.quatWorld([-0.6, 0, 0]);
    const off = { left: d.hand('left').holdOffset.clone().applyQuaternion(qHand), right: d.hand('right').holdOffset.clone().applyQuaternion(qHand) };
    const place = (side, local) => this.kit.toWorld(local).sub(off[side]);   // hand pose whose hold point is at `local`
    // who plays what
    const plan = { left: [], right: [] }, free = { left: -9, right: -9 };
    for (const n of this.notes) {
      const dr = this.drums[n.d];
      let side = n.h ? (n.h === 'L' ? 'left' : 'right') : dr.x < -0.05 ? 'left' : dr.x > 0.05 ? 'right' : (free.left <= free.right ? 'left' : 'right');
      if (n.h && rnd() < P.cross && ((side === 'left') !== (dr.x < 0))) side = side === 'left' ? 'right' : 'left';
      // a chord: the two notes go to two hands
      const same = plan[side].find(x => Math.abs(x.n.t - n.t) < 0.01);
      if (same) side = side === 'left' ? 'right' : 'left';
      free[side] = n.t;
      if (rnd() < P.lapse) continue;
      plan[side].push({ n, at: n.t + P.timing * g(), x: dr.x + P.aim * g(), z: dr.z + P.aim * g(), y: dr.y });
    }
    plan.left.sort((a, b) => a.at - b.at); plan.right.sort((a, b) => a.at - b.at);
    // start: the right hand taps the middle of the drums
    const mid = this.drums[Math.floor(this.drums.length / 2)];
    const startY = mid.y;
    await d.move('left', place('left', [-0.25, startY + 0.2, STAND - 0.3]), 0.4, qHand);
    await d.move('right', place('right', [mid.x, startY + HOV, mid.z]), 0.5, qHand);
    await d.path('right', [place('right', [mid.x, startY + HOV, mid.z]), place('right', [mid.x, startY - 0.04, mid.z]), place('right', [mid.x, startY + HOV, mid.z])], 0.25);
    const play = (side) => {
      const list = plan[side];
      let k = 0, rest = side === 'left' ? new V3(-0.2, mid.y + HOV, STAND - 0.4) : new V3(0.2, mid.y + HOV, STAND - 0.4);
      return d.custom(side, (h) => {
        if (!alive()) return true;
        const s = this.song;
        if (!Number.isFinite(s)) { h.pos.copy(place(side, rest.toArray())); return false; }
        while (k < list.length && s > list[k].at + 0.12) { rest = new V3(list[k].x, list[k].y + HOV, list[k].z); k++; }
        if (k >= list.length) { h.pos.copy(place(side, rest.toArray())); h.aimPos.copy(h.pos); return s > this.songEnd + 0.5; }
        const nx = list[k], strike = HOV / V;
        const hov = new V3(nx.x, nx.y + HOV, nx.z);
        let p;
        if (s < nx.at - strike - 0.04) {
          // glide over to the next drum (arrive a moment before the strike)
          const prevAt = k ? list[k - 1].at + 0.12 : nx.at - 1.2, span = Math.max(0.05, nx.at - strike - 0.04 - prevAt);
          const u = clamp((s - prevAt) / span, 0, 1), e = u * u * (3 - 2 * u);
          p = rest.clone().lerp(hov, e);
        } else if (s <= nx.at + 0.03) p = hov.clone().setY(nx.y + HOV - V * Math.max(0, s - (nx.at - strike)));      // drop through the skin
        else p = hov.clone().setY(nx.y - 0.051 + 1.4 * (s - nx.at - 0.03));                                // bounce back up
        h.pos.copy(place(side, p.toArray())); h.quat.copy(qHand); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        return false;
      });
    };
    await Promise.all([play('left'), play('right')]);
  }
}

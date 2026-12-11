// BALLOON DARTS: balloons on a board. Throw darts and pop as many as you can.
// Real-life trick: carnival balloons are often soft and the darts blunt, so a dart can bounce off. Here every balloon is
// firm and every dart is sharp (a fair version): what you hit pops. The skill is picking the small balloons, which are worth more.
// Flight: a dart turns to face where it is flying (its flights act like a weathervane), with a little air drag, and its
// tip sticks in the board or the backdrop where it lands. A balloon pops when the tip's path passes through it.
// Points: big balloon 10, medium 18, small 28, the little gold balloon 30. ACE: pop the gold balloon with your first dart.
// Layouts: 0 Classic Board (a packed board, gold in the middle), 1 Balloon Wheel (a round board turning slowly, the gold
// balloon rides the rim: lead it), 2 Sweetheart (a heart of balloons, the gold one at its tip).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { GROUP_HELD } from '../core/phys.js';
import { Booth, botNoise } from './base.js';
import { velForTime } from '../core/throw.js';

const BOARD_Z = -2.6, BOARD_T = 0.06, FACE_Z = BOARD_Z + BOARD_T / 2;   // the board's front face
const BACK_Z = -3.08, BACK_W = 2.6, BACK_Y0 = 0.5, BACK_Y1 = 2.3;   // the cloth backdrop catches misses
const TIP = 0.078;                                 // tip distance in front of the dart's origin (local -Z)
const STICK_MIN = 2.0;                             // m/s: slower than this and the dart just drops
const SIZES = { B: [0.098, 10], M: [0.084, 18], S: [0.068, 28], G: [0.042, 30] };
// The controller's pointing ray relative to its grip (2026-12-09 precision pass). A dart is held pointing where the
// controller points (the grip pose runs along the handle, tilted up), so it leaves the hand nose-first along your aim.
// The tests and the desktop have no separate ray (identity), so the bots and the PC controls behave as before.
const aimRel = (game, h, out = new Q()) => game.input.mode === 'xr' && h?.connected ? out.copy(h.quat).invert().multiply(h.aimQuat).normalize() : out.identity();
const FLIGHT = 0.38;                               // how long a scripted dart takes to the board (s)
// Classic Board, top row first (G = the gold balloon in the middle)
const ROWS = ['BSMBMSB', 'MBSSBM', 'SMBGBMS', 'MBSSBM', 'BSMBMSB'];
const LAYOUTS = [
  { name: 'Classic Board', board: 'rect', y: 1.38, w: 1.5, h: 0.97 },
  { name: 'Balloon Wheel', board: 'wheel', y: 1.42, R: 0.7, spin: 2 * Math.PI / 18 },   // one turn in 18 s
  { name: 'Sweetheart', board: 'rect', y: 1.45, w: 1.5, h: 1.3, heart: { sx: 0.58, sy: 0.52, oy: -0.06 } },
];

// ------------------------------------------------------------------ boardwalk dressing (round six detail pass)
// Static only, merged by the kit, never a collider: a carved marquee gate, rope and brass on the counter, a seaside
// diorama behind the targets. Copied per booth on purpose (one file per booth); each booth composes its own scene.
const fr = x => x - Math.floor(x);
const tint = (c, i, a = 0.07) => new THREE.Color(c).multiplyScalar(1 - a + 2 * a * fr(Math.sin(i * 12.9898 + 4.1) * 43758.5453));
// a carved, painted post: a plinth, brass bands, a turned capital and a gold finial
function carvedPost(k, p, x, z, h, i = 0) {
  k.box(0.2, 0.14, 0.2, [x, 0.07, z], tint(p.trim, i));
  k.box(0.16, 0.04, 0.16, [x, 0.16, z], p.gold);
  k.cyl(0.048, 0.06, h - 0.32, [x, 0.18 + (h - 0.32) / 2, z], tint(p.post, i), { seg: 10 });
  for (let j = 0; j < 4; j++) k.cyl(0.066, 0.066, 0.028, [x, 0.42 + j * (h - 0.75) / 3, z], j % 2 ? p.cloth1 : p.gold, { seg: 12 });
  k.lathe([[0.05, 0], [0.085, 0.04], [0.068, 0.08], [0.1, 0.12], [0.1, 0.15], [0.03, 0.17]], [x, h - 0.15, z], tint(p.trim, i + 3), { seg: 12 });
  k.sphere(0.045, [x, h + 0.06, z], p.gold, { seg: 10 });
  k.cone(0.016, 0.08, [x, h + 0.13, z], p.gold, { seg: 6 });
}
// a marquee gate: two carved posts, an arched sign board lined with bulbs, a striped valance and a brass star crest
function marqueeGate(k, p, { w, z, h = 2.35, rise = 0.24, seed = 0, valance = true }) {
  const hw = w / 2, n = 14, arc = x => h + rise * (1 - (x / hw) ** 2);
  for (const s of [-1, 1]) carvedPost(k, p, s * hw, z, h, seed + (s > 0 ? 1 : 0));
  for (let i = 0; i < n; i++) {
    const x0 = -hw + w * i / n, x1 = -hw + w * (i + 1) / n, y0 = arc(x0), y1 = arc(x1);
    const len = Math.hypot(x1 - x0, y1 - y0) * 1.02, a = Math.atan2(y1 - y0, x1 - x0), xm = (x0 + x1) / 2, ym = (y0 + y1) / 2;
    const nx = -Math.sin(a), ny = Math.cos(a);
    k.box(len, 0.15, 0.05, [xm, ym, z], tint(p.wall, i + seed), { rot: [0, 0, a], ground: false });
    k.box(len, 0.028, 0.065, [xm + nx * 0.085, ym + ny * 0.085, z], p.cloth1, { rot: [0, 0, a], ground: false });
    k.box(len, 0.028, 0.065, [xm - nx * 0.085, ym - ny * 0.085, z], p.trim, { rot: [0, 0, a], ground: false });
    k.sphere(0.022, [xm, ym, z + 0.035], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    if (valance) {
      k.box(len * 0.99, 0.15, 0.012, [xm - nx * 0.17, ym - ny * 0.17, z + 0.012], i % 2 ? p.cloth1 : p.cloth2, { rot: [0, 0, a], ground: false });
      k.cyl(len / 2, len / 2, 0.012, [xm - nx * 0.245, ym - ny * 0.245, z + 0.012], i % 2 ? p.cloth1 : p.cloth2, { rot: [Math.PI / 2, 0, 0], seg: 10, ground: false });
    }
  }
  // the crest: a brass medallion with a painted ring and a star of rays, a warm bulb in the middle
  const cy = arc(0) + 0.16;
  k.cyl(0.17, 0.17, 0.035, [0, cy, z + 0.01], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false });
  k.cyl(0.13, 0.13, 0.04, [0, cy, z + 0.012], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false });
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, l = i % 2 ? 0.07 : 0.11; k.box(0.022, l, 0.012, [Math.sin(a) * l / 2, cy + Math.cos(a) * l / 2, z + 0.036], i % 2 ? p.cream : p.gold, { rot: [0, 0, -a], ground: false }); }
  k.sphere(0.03, [0, cy, z + 0.04], p.bulb2, { glow: true, seg: 8 });
  return cy;
}
// rope and brass along the counter: a rope rail on the front edge, brass corners, gold diamonds, marquee bulbs below
function counterTrim(k, p, W, seed = 0) {
  k.cyl(0.014, 0.014, W - 0.1, [0, 0.905, -0.435], tint(p.sand ?? p.cream, seed), { rot: [0, 0, Math.PI / 2], seg: 6 });
  for (let i = 0; i < Math.floor((W - 0.1) / 0.08); i++) k.box(0.006, 0.03, 0.03, [-(W - 0.1) / 2 + 0.04 + i * 0.08, 0.905, -0.435], tint(p.wood, i), { rot: [0.6, 0, 0], ground: false });
  for (const s of [-1, 1]) { k.box(0.07, 0.075, 0.07, [s * (W / 2 - 0.01), 0.96, -0.44], p.gold); k.sphere(0.022, [s * (W / 2 - 0.01), 1.015, -0.44], p.gold, { seg: 8 }); }
  const sw = (W - 0.3) / 6;
  for (let i = 1; i < 6; i++) k.box(0.07, 0.07, 0.012, [-(W - 0.3) / 2 + sw * i, 0.45, -0.442], p.gold, { rot: [0, 0, Math.PI / 4] });
  for (let i = 0; i <= Math.round((W - 0.3) / 0.32); i++) k.sphere(0.016, [-(W - 0.3) / 2 + i * (W - 0.3) / Math.round((W - 0.3) / 0.32), 0.78, -0.438], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 5 });
}
// a lighthouse: banded tower, gallery, glowing lamp, red cap
function lighthouse(k, p, x, z, h = 2.6, s = 1) {
  k.cyl(0.26 * s, 0.3 * s, 0.14, [x, 0.07, z], p.stone ?? p.metal, { seg: 12 });
  const bands = 5;
  for (let i = 0; i < bands; i++) { const r0 = (0.22 - i * 0.022) * s, r1 = (0.22 - (i + 1) * 0.022) * s, bh = (h - 0.6) / bands; k.cyl(r1, r0, bh, [x, 0.14 + bh * (i + 0.5), z], i % 2 ? p.cloth1 : p.white, { seg: 14 }); }
  const top = 0.14 + h - 0.6;
  k.cyl(0.17 * s, 0.17 * s, 0.03, [x, top + 0.015, z], p.dark, { seg: 14 });
  for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; k.box(0.008, 0.09, 0.008, [x + Math.cos(a) * 0.16 * s, top + 0.07, z + Math.sin(a) * 0.16 * s], p.dark); }
  k.cyl(0.165 * s, 0.165 * s, 0.01, [x, top + 0.115, z], p.dark, { seg: 14 });
  k.cyl(0.09 * s, 0.09 * s, 0.22, [x, top + 0.14, z], p.bulb2, { glow: true, seg: 10 });
  k.cone(0.13 * s, 0.2, [x, top + 0.35, z], p.cloth1, { seg: 12 });
  k.sphere(0.025, [x, top + 0.47, z], p.gold, { seg: 6 });
}
// a flat painted cloud of overlapping puffs
function cloud(k, p, x, y, z, s = 1, seed = 0) {
  for (let i = 0; i < 4; i++) k.sphere((0.22 - Math.abs(i - 1.5) * 0.05) * s, [x + (i - 1.5) * 0.2 * s, y + (i % 2) * 0.05 * s, z], tint(p.white, i + seed, 0.03), { scale: [1, 0.72, 0.35], seg: 10, ground: false, shade: 0 });
}

export default class BalloonDarts extends Booth {
  static info = {
    id: 'balloons', name: 'Balloon Darts', icon: 'balloon',
    how: 'Pop balloons. The small ones score more.', ace: 'Pop the gold balloon with your first dart',
    items: 4, shell: { w: 2.8, d: 3.2 },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    // the backdrop: a striped cloth wall that catches darts
    k.box(BACK_W + 0.1, BACK_Y1 - BACK_Y0 + 0.1, 0.05, [0, (BACK_Y0 + BACK_Y1) / 2, BACK_Z - 0.03], p.cloth2, { collide: true, mat: 'cloth' });
    k.stripes(BACK_W, BACK_Y1 - BACK_Y0, 0.01, 9, [0, (BACK_Y0 + BACK_Y1) / 2, BACK_Z + 0.002], [p.cloth1, p.cloth2]);
    for (const s of [-1, 1]) k.box(0.08, BACK_Y1 + 0.1, 0.08, [s * (BACK_W / 2 + 0.06), (BACK_Y1 + 0.1) / 2, BACK_Z - 0.03], p.post, { collide: true, mat: 'wood' });
    if (L.board === 'wheel') this.buildWheel(); else this.buildRect();

    // balloons: one instanced mesh, a color per balloon
    const warm = [p.red, p.pink, p.purple, p.accent], cols = L.heart ? warm : [p.red, p.blue, p.green, p.pink, p.purple, p.teal, p.accent];   // no yellow: the gold one must stand out
    this.balloons = this.layoutBalloons().map((b, i) => {
      const [r, pts] = SIZES[b.kind];
      const gold = b.kind === 'G';
      return { ...b, r, pts, gold, color: gold ? p.gold : cols[(i * 5 + (i >> 2)) % cols.length], local: new V3(), center: new V3(), popped: false, phase: i * 1.37 };
    });
    this.ang = 0; this.t0 = 0; this.place(0);
    if (!this.spinning) for (const b of this.balloons) k.sphere(0.012, [b.local.x, b.local.y - b.r * 0.25, FACE_Z + 0.006], p.dark, { collide: false, seg: 6 });
    const g = this.balloons.find(b => b.gold);
    // the gold balloon: a glowing ring round it and a star above, so it reads from across the fair
    if (!this.spinning) {
      k.torus(g.r + 0.022, 0.006, [g.local.x, g.local.y, FACE_Z + 0.006], p.gold, { glow: true, seg: 24 });
      k.sphere(0.022, [g.local.x, g.local.y + g.r + 0.05, FACE_Z + 0.02], p.gold, { glow: true, seg: 8 });
    }

    // balloon shape: a soft teardrop with a knot, knot toward the board
    const prof = [[0, -1], [0.34, -0.93], [0.68, -0.68], [0.9, -0.3], [0.98, 0.08], [0.92, 0.46], [0.68, 0.8], [0.34, 0.96], [0, 1]];
    const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 16);
    const knot = new THREE.ConeGeometry(0.16, 0.22, 8); knot.translate(0, -1.08, 0);
    const bg = merged([{ geom: geo, color: 0xffffff }, { geom: knot, color: 0xdddddd }]);
    bg.rotateX(Math.PI / 2 - 0.25);
    this.balloonMesh = new THREE.InstancedMesh(bg, new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x666666 }), this.balloons.length);
    this.balloonMesh.frustumCulled = false;
    this.balloons.forEach((b, i) => this.balloonMesh.setColorAt(i, new THREE.Color(b.color)));
    this.root.add(this.balloonMesh);
    this._m = new THREE.Matrix4(); this._q = new Q(); this._s = new V3(); this._n = 0;
    this.drawBalloons(0);

    this.darts = [];
    this.onStep((dt) => this.flight(dt));
    this.dress();
  }

  // ---- the look (static, no colliders): a marquee gate, a scalloped pelmet and bulbs over the backdrop, a dart rack, and
  // over the top of the backdrop the sky beyond the pier: two striped hot-air balloons, a lighthouse, clouds and gulls
  dress() {
    const k = this.kit, p = this.pal;
    marqueeGate(k, p, { w: 2.44, z: -1.3, h: 2.4, seed: 7 });
    counterTrim(k, p, 2.8, 7);
    // the backdrop's crown: a scalloped canvas pelmet, a bulb row, carved finials on its posts
    const n = 10;
    for (let i = 0; i < n; i++) {
      const x = -BACK_W / 2 + BACK_W * (i + 0.5) / n, c = i % 2 ? p.cloth1 : p.cloth2;
      k.box(BACK_W / n * 1.01, 0.14, 0.02, [x, BACK_Y1 + 0.1, BACK_Z + 0.01], c, { ground: false });
      k.cyl(BACK_W / n / 2, BACK_W / n / 2, 0.02, [x, BACK_Y1 + 0.03, BACK_Z + 0.01], c, { rot: [Math.PI / 2, 0, 0], seg: 10, ground: false });
      k.sphere(0.02, [x, BACK_Y1 + 0.2, BACK_Z + 0.025], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    }
    k.box(BACK_W + 0.2, 0.04, 0.05, [0, BACK_Y1 + 0.18, BACK_Z], p.trim);
    for (const s of [-1, 1]) {
      const x = s * (BACK_W / 2 + 0.06);
      k.box(0.12, 0.05, 0.12, [x, BACK_Y1 + 0.17, BACK_Z - 0.03], p.gold);
      k.sphere(0.05, [x, BACK_Y1 + 0.25, BACK_Z - 0.03], p.gold, { seg: 10 });
      k.cone(0.02, 0.1, [x, BACK_Y1 + 0.33, BACK_Z - 0.03], p.gold, { seg: 6 });
      for (let j = 0; j < 3; j++) k.cyl(0.05, 0.05, 0.025, [x, 0.6 + j * 0.6, BACK_Z - 0.03], j % 2 ? p.cloth1 : p.gold, { seg: 10 });
    }
    // a little dart rack painted on the board's side: three spare darts on pegs (decoration)
    for (let i = 0; i < 3; i++) {
      const x = 1.2, y = 1.15 + i * 0.12, z = BACK_Z + 0.04;
      k.cyl(0.006, 0.006, 0.08, [x, y, z], p.metal, { rot: [0, 0, Math.PI / 2], seg: 6 });
      k.box(0.03, 0.03, 0.002, [x + 0.05, y, z], [p.red, p.blue, p.green][i], { rot: [0, 0, Math.PI / 4] });
    }
    // the sky past the pier: hot-air balloons, a lighthouse, clouds, gulls
    const hot = (x, y, z, r, cols, seed) => {
      const prof = [[0.05, -1.0], [0.42, -0.72], [0.8, -0.3], [0.98, 0.12], [0.9, 0.5], [0.62, 0.82], [0.25, 0.98], [0, 1.0]];
      for (let i = 0; i < prof.length - 1; i++) k.lathe([prof[i], prof[i + 1]].map(([a, b]) => [a * r, b * r]), [x, y, z], tint(cols[i % cols.length], i + seed, 0.05), { seg: 16, ground: false, shade: 0 });
      k.cyl(r * 0.08, r * 0.06, r * 0.08, [x, y - r * 1.02, z], p.dark, { seg: 8, ground: false });
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(0.005, r * 0.42, 0.005, [x + dx * r * 0.1, y - r * 1.22, z + dz * r * 0.1], p.dark, { rot: [dz * 0.2, 0, -dx * 0.2], ground: false });
      k.box(r * 0.26, r * 0.2, r * 0.26, [x, y - r * 1.5, z], p.wood, { ground: false });
      k.box(r * 0.28, r * 0.04, r * 0.28, [x, y - r * 1.4, z], p.trim, { ground: false });
      k.sphere(r * 0.06, [x, y - r * 1.06, z], p.bulb2, { glow: true, seg: 6 });
    };
    hot(-0.95, 3.15, -4.1, 0.36, [p.cloth1, p.cloth2, p.yellow, p.cloth2], 1);
    hot(1.05, 2.95, -4.5, 0.24, [p.blue, p.cloth2, p.teal, p.cloth2], 5);
    lighthouse(k, p, 1.45, -3.75, 3.1, 0.9);
    cloud(k, p, 0.1, 3.35, -4.6, 1.2, 2);
    cloud(k, p, -1.6, 2.75, -4.4, 0.7, 6);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.box(0.08, 0.011, 0.01, [0.3 + i * 0.28 + s * 0.035, 2.8 + (i % 2) * 0.15 + 0.012, -3.9], p.dark, { rot: [0, 0, s * 0.35], ground: false });
  }

  // a rectangular cork board on two legs with a painted frame (Classic, Sweetheart)
  buildRect() {
    const k = this.kit, p = this.pal, L = this.L, fr = 0.05;
    this.spinning = false;
    k.box(L.w, L.h, BOARD_T, [0, L.y, BOARD_Z], p.wood, { collide: true, mat: 'board' });
    k.box(L.w - 0.04, L.h - 0.04, 0.004, [0, L.y, FACE_Z + 0.001], p.cream, { collide: false });
    for (const s of [-1, 1]) {
      k.box(fr, L.h + fr * 2, BOARD_T + 0.03, [s * (L.w / 2 + fr / 2), L.y, BOARD_Z], p.trim, { collide: true, mat: 'wood' });
      k.box(L.w + fr * 2, fr, BOARD_T + 0.03, [0, L.y + s * (L.h / 2 + fr / 2), BOARD_Z], p.trim, { collide: true, mat: 'wood' });
      k.box(0.07, L.y - L.h / 2, 0.07, [s * (L.w / 2 - 0.15), (L.y - L.h / 2) / 2, BOARD_Z - 0.02], p.post, { collide: true, mat: 'wood' });
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.sphere(0.028, [sx * (L.w / 2 + fr / 2), L.y + sy * (L.h / 2 + fr / 2), FACE_Z + 0.02], sy > 0 ? p.bulb : p.bulb2, { glow: true, seg: 8 });
    // Sweetheart: the heart's outline painted on the cork
    if (L.heart) for (let i = 0; i < 64; i++) {
      const a = i / 64 * Math.PI * 2, r = this.heartEdge(a);
      k.sphere(0.011, [Math.cos(a) * r * L.heart.sx, L.y + L.heart.oy + Math.sin(a) * r * L.heart.sy, FACE_Z + 0.004], p.pink, { seg: 5 });
    }
  }

  // a round board turning slowly on an axle (Balloon Wheel); the balloons ride it round
  buildWheel() {
    const k = this.kit, p = this.pal, L = this.L;
    this.spinning = true;
    k.box(0.1, L.y, 0.1, [0, L.y / 2, BOARD_Z - 0.12], p.post, { collide: true, mat: 'wood' });
    for (const s of [-1, 1]) k.box(0.08, 0.7, 0.08, [s * 0.22, 0.35, BOARD_Z - 0.12], p.post, { rot: [0, 0, -s * 0.35], collide: false });
    k.cyl(0.05, 0.05, 0.14, [0, L.y, BOARD_Z - 0.06], p.metal, { rot: [Math.PI / 2, 0, 0], seg: 12 });
    k.colCyl(L.R, BOARD_T, [0, L.y, BOARD_Z], [Math.PI / 2, 0, 0], 'board');
    // the turning wheel itself: a painted disc (drawn by the booth, turned every step)
    const disc = r => new THREE.CylinderGeometry(r, r, BOARD_T, 48);
    const ring = (r0, r1, z, c) => { const g = new THREE.RingGeometry(r0, r1, 48); return { geom: g, color: c, pos: [0, 0, z] }; };
    const parts = [
      { geom: disc(L.R), color: p.wood, rot: [Math.PI / 2, 0, 0] },
      ring(0, L.R - 0.04, BOARD_T / 2 + 0.002, p.cream),
      ring(0.27, 0.29, BOARD_T / 2 + 0.004, p.cloth1), ring(0.465, 0.485, BOARD_T / 2 + 0.004, p.cloth1),
      { geom: new THREE.TorusGeometry(L.R, 0.025, 8, 48), color: p.trim },
      { geom: new THREE.CylinderGeometry(0.06, 0.06, 0.03, 16), color: p.gold, rot: [Math.PI / 2, 0, 0], pos: [0, 0, BOARD_T / 2 + 0.015] },
    ];
    const g = this.layoutBalloons().find(b => b.kind === 'G');
    parts.push({ geom: new THREE.TorusGeometry(SIZES.G[0] + 0.022, 0.007, 6, 24), color: p.gold, pos: [g.off.x, g.off.y, BOARD_T / 2 + 0.006] });
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; parts.push({ geom: new THREE.SphereGeometry(0.022, 8, 6), color: i % 2 ? p.bulb : p.bulb2, pos: [Math.cos(a) * (L.R - 0.015), Math.sin(a) * (L.R - 0.015), BOARD_T / 2 + 0.02] }); }
    this.wheel = new THREE.Mesh(merged(parts), this.game.material(0, 'vertex'));
    this.wheel.position.set(0, L.y, BOARD_Z);
    this.root.add(this.wheel);
  }

  // balloon list for this layout: kind + offset (x, y) from the board's centre, in the board's plane
  layoutBalloons() {
    const L = this.L, out = [];
    if (L.board === 'wheel') {
      const rings = [[0.18, 6, 'S'], [0.37, 11, 'M'], [0.57, 17, 'B']];
      for (const [r, n, kind] of rings) for (let i = 0; i < n; i++) {
        const a = (i + (n % 2 ? 0.25 : 0.5)) / n * Math.PI * 2;
        out.push({ kind: kind === 'B' && i === 0 ? 'G' : kind, off: new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r) });
      }
      return out;
    }
    if (L.heart) {
      const H = L.heart, DX = 0.19, DY = 0.165, tip = new THREE.Vector2(0, H.oy - H.sy + 0.075);
      out.push({ kind: 'G', off: tip });
      for (let row = 0; row < 9; row++) {
        const y = H.oy + H.sy * 1.25 - 0.06 - row * DY, n = 8, shift = row % 2 ? DX / 2 : 0;
        for (let c = -n; c <= n; c++) {
          const x = c * DX + shift;
          if (!this.heartIn(x / (H.sx * 0.9), (y - H.oy) / (H.sy * 0.9))) continue;
          const o = new THREE.Vector2(x, y);
          if (o.distanceTo(tip) < 0.17) continue;
          out.push({ kind: ['B', 'M', 'S'][(row + Math.abs(c)) % 3], off: o });
        }
      }
      return out;
    }
    ROWS.forEach((row, ri) => {
      const n = row.length, y = (ROWS.length - 1) / 2 * 0.175 - ri * 0.175;
      for (let c = 0; c < n; c++) out.push({ kind: row[c], off: new THREE.Vector2((c - (n - 1) / 2) * 0.2, y) });
    });
    return out;
  }
  // inside the heart (the curve (x^2 + y^2 - 1)^3 = x^2 y^3, about 2.3 wide, from y = -1 to 1.25)
  heartIn(x, y) { const a = x * x + y * y - 1; return a * a * a - x * x * y * y * y <= 0; }
  heartEdge(ang) { let lo = 0, hi = 1.6; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (this.heartIn(Math.cos(ang) * m, Math.sin(ang) * m)) lo = m; else hi = m; } return lo; }

  // where every balloon is now (the wheel turns); local and world centres
  spinAt(time) { return this.spinning ? this.L.spin * (time - this.t0) : 0; }
  offAt(b, ang) { const c = Math.cos(ang), s = Math.sin(ang); return new V3(b.off.x * c - b.off.y * s, this.L.y + b.off.x * s + b.off.y * c, FACE_Z + b.r * 0.95); }
  place(ang) {
    this.ang = ang;
    for (const b of this.balloons) { b.local.copy(this.offAt(b, ang)); this.kit.toWorld(b.local, b.center); }
  }
  centerAt(b, time) { return this.kit.toWorld(this.offAt(b, this.spinAt(time))); }

  makeItem(i) {
    const p = this.pal, fl = [p.red, p.blue, p.yellow, p.green][i % 4];
    const cone = (r, h) => new THREE.ConeGeometry(r, h, 10);
    const cyl = (r0, r1, h, s = 10) => new THREE.CylinderGeometry(r0, r1, h, s);
    const geo = merged([
      { geom: cone(0.0032, 0.024), color: p.metal, pos: [0, 0, -0.066], rot: [-Math.PI / 2, 0, 0] },
      { geom: cyl(0.0068, 0.006, 0.06), color: p.metal, pos: [0, 0, -0.026], rot: [Math.PI / 2, 0, 0] },
      { geom: cyl(0.0045, 0.0068, 0.012), color: p.dark, pos: [0, 0, 0.01], rot: [Math.PI / 2, 0, 0] },
      { geom: cyl(0.0026, 0.0026, 0.05), color: p.dark, pos: [0, 0, 0.038], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.044, 0.0016, 0.042), color: fl, pos: [0, 0, 0.058] },
      { geom: new THREE.BoxGeometry(0.0016, 0.044, 0.042), color: fl, pos: [0, 0, 0.058] },
      // brass grip rings on the barrel, a gold collar, a cream stripe on each flight (looks only)
      ...[-0.044, -0.034, -0.024, -0.014].map(z => ({ geom: new THREE.TorusGeometry(0.0068, 0.0011, 4, 12), color: p.gold, pos: [0, 0, z] })),
      { geom: cyl(0.0072, 0.0072, 0.004), color: p.gold, pos: [0, 0, 0.003], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.0446, 0.0019, 0.008), color: p.cream, pos: [0, 0, 0.066] },
      { geom: new THREE.BoxGeometry(0.0019, 0.0446, 0.008), color: p.cream, pos: [0, 0, 0.066] },
    ]);
    const shapes = [{ type: 'capsule', r: 0.008, hh: 0.055, pos: new V3(0, 0, 0.002), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }];
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], shapes, { mat: 'metal', mass: 0.025, ccd: true, linDamp: 0, angDamp: 0.5 });
    const it = this.item(t, { kind: 'dart', holdOffset: new V3(0, -0.012, -0.06), holdRot: [0, 0, 0], radius: 0.02 });
    it.stuck = false; it.onWheel = null;
    this.darts.push(it);
    return it;
  }

  // darts stand tip-down in a little pot on the tray
  slotPos(i, n) {
    const a = (i / Math.max(1, n)) * Math.PI * 2 + 0.4;
    return this.tray.localToWorld(new V3(Math.cos(a) * 0.045, 1.08, Math.sin(a) * 0.045));
  }
  restQuat() { return this.kit.quatWorld([-Math.PI / 2 + 0.12, 0, 0]); }
  _buildTray() {
    const g = super._buildTray(), k = new Kit(this.game, g, this);
    k.cyl(0.07, 0.055, 0.09, [0, 1.015, 0], this.pal.cloth1, { seg: 14 });
    k.cyl(0.074, 0.074, 0.015, [0, 1.06, 0], this.pal.trim, { seg: 14 });
    k.commit();
    return g;
  }

  setup() {
    for (const b of this.balloons) b.popped = false;
    for (const d of this.darts) { d.stuck = false; d.onWheel = null; }
    this.pops = 0; this.goldBy = 0;
    // every player meets the wheel at the same turn
    this.t0 = this.game.phys.time;
    this.place(0);
    this.drawBalloons(this.game.time || 0);
  }

  // ------------------------------------------------------------------ flight, sticking, popping (120 Hz)
  flight(dt) {
    if (this.spinning) this.spinStep(dt);
    for (const d of this.darts) {
      if (d.state !== 'flying' || d.stuck) continue;
      const b = d.body, lv = b.linvel();
      const v = new V3(lv.x, lv.y, lv.z), V = v.length();
      if (!Number.isFinite(V)) continue;
      const r = b.rotation(), q = new Q(r.x, r.y, r.z, r.w);
      let f = new V3(0, 0, -1).applyQuaternion(q);
      if (V > 0.6) {
        // weathervane: the flights swing the nose into the airflow, faster the faster it flies
        const vd = v.clone().divideScalar(V);
        const ang = f.angleTo(vd);
        if (ang > 1e-4) {
          const turn = Math.min(1, (2.6 * V * dt) / ang);
          q.premultiply(new Q().slerp(new Q().setFromUnitVectors(f, vd), turn)).normalize();
          b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
          f = new V3(0, 0, -1).applyQuaternion(q);
          const w = b.angvel(), roll = w.x * f.x + w.y * f.y + w.z * f.z;
          b.setAngvel({ x: f.x * roll, y: f.y * roll, z: f.z * roll }, true);
        }
        // a little air drag
        v.multiplyScalar(1 - 0.006 * V * dt);
        b.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
      }
      const c = b.translation();
      const tip0 = new V3(c.x, c.y, c.z).addScaledVector(f, TIP);
      const tip1 = tip0.clone().addScaledVector(v, dt);
      // stick in the board or the backdrop?
      const l0 = this.kit.toLocal(tip0), l1 = this.kit.toLocal(tip1);
      let hit = null;
      for (const pl of this.planes()) {
        if (l0.z < pl.z - 0.002 || l1.z > pl.z + 0.012 || l0.z - l1.z < 1e-5) continue;
        const s = (l0.z - pl.z) / (l0.z - l1.z);
        const at = l0.clone().lerp(l1, s);
        if (!pl.inside(at)) continue;
        hit = { s, at, wheel: pl.wheel };
        break;
      }
      this.popAlong(d, tip0, hit ? tip0.clone().lerp(tip1, hit.s) : tip1);
      if (!hit) continue;
      const nose = -this.kit.toLocal(tip0.clone().add(f)).sub(l0).z;   // how straight it meets the board (1 = square on)
      if (V < STICK_MIN || nose < 0.35) continue;                        // too slow or too sideways: bounces off
      const atW = this.kit.toWorld(hit.at);
      const pos = atW.addScaledVector(f, 0.016 - TIP);
      b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      b.setBodyType(2, true);
      b.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
      d.stuck = true;
      d._groups(GROUP_HELD);   // a stuck one no longer bumps later throws (kinder than real life)
      if (hit.wheel) {
        // it rides the wheel round from now on: remember where it sits in the wheel's own frame
        const wq = this.kit.quatWorld([0, 0, this.ang]), inv = wq.clone().invert(), cw = this.kit.toWorld([0, this.L.y, BOARD_Z]);
        d.onWheel = { p: pos.clone().sub(cw).applyQuaternion(inv), q: inv.multiply(q) };
      }
      this.game.audio?.play('thunk', { pos: atW, strength: clamp(V / 10, 0.3, 1) });
    }
  }
  // the surfaces a dart can stick in: the board (a rectangle or the wheel's disc) and the backdrop
  planes() {
    if (!this._planes) {
      const L = this.L;
      const board = L.board === 'wheel'
        ? { z: FACE_Z, wheel: true, inside: at => Math.hypot(at.x, at.y - L.y) < L.R }
        : { z: FACE_Z, inside: at => Math.abs(at.x) < L.w / 2 && Math.abs(at.y - L.y) < L.h / 2 };
      this._planes = [board, { z: BACK_Z, inside: at => Math.abs(at.x) < BACK_W / 2 && at.y > BACK_Y0 && at.y < BACK_Y1 }];
    }
    return this._planes;
  }
  // the wheel turns: the balloons (and their picture) go round with it
  spinStep(dt) {
    this.place(this.spinAt(this.game.phys.time + dt));
    // the picture only needs redrawing when someone is near (every other step is plenty)
    if (this._near !== false && (this._n++ & 1) === 0) { this.wheel.rotation.z = this.ang; this.drawBalloons(this.game.time || 0); }
  }
  // darts stuck in the wheel ride round with it (their bodies stay put and touch nothing: only the picture moves)
  afterPhysics() {
    super.afterPhysics();
    if (!this.spinning) return;
    const wq = this.kit.quatWorld([0, 0, this.ang]), cw = this.kit.toWorld([0, this.L.y, BOARD_Z]);
    for (const d of this.darts) {
      if (!d.stuck || !d.onWheel || d.state === 'rest' || d.state === 'held') continue;
      d.obj.position.copy(d.onWheel.p).applyQuaternion(wq).add(cw);
      d.obj.quaternion.copy(wq).multiply(d.onWheel.q);
    }
  }

  // pop every balloon the tip passes through between a and b
  popAlong(dart, a, b) {
    const ab = b.clone().sub(a), L2 = ab.lengthSq();
    const popped = [];
    for (const bl of this.balloons) {
      if (bl.popped) continue;
      const t = L2 > 1e-12 ? clamp(bl.center.clone().sub(a).dot(ab) / L2, 0, 1) : 0;
      if (a.clone().addScaledVector(ab, t).distanceToSquared(bl.center) <= bl.r * bl.r) popped.push(bl);
    }
    if (!popped.length) return;
    for (const bl of popped) {
      bl.popped = true;
      this.pops++;
      this.game.fx?.burst?.('pop', bl.center, bl.color);
      this.game.audio?.play('pop', { pos: bl.center });
      if (bl.gold) {
        this.goldBy = dart.throwN || this.used + 1;
        if (this.goldBy === 1) { this.makeAce(bl.center.clone().add(new V3(0, 0.3, 0))); this.clear(); }
      }
      this.award(bl.pts, bl.gold ? 'gold balloon!' : popped.length > 1 ? 'double pop!' : 'pop!', bl.center.clone().add(new V3(0, bl.r + 0.08, 0)));
    }
    this.drawBalloons(this.game.time || 0);
  }

  drawBalloons(t) {
    const m = this._m, s = this._s, wz = this.spinning ? this.ang : 0;
    this.balloons.forEach((b, i) => {
      if (b.popped) s.set(0, 0, 0); else s.setScalar(b.r);
      // a slow, small sway: balloons tied to a board breathe a little (and the gold one glints on the wheel)
      const sw = Math.sin(t * 0.9 + b.phase) * 0.05;
      this._q.setFromAxisAngle(new V3(0, 0, 1), sw + wz);
      if (b.gold && this.spinning && !b.popped) s.setScalar(b.r * (1 + 0.08 * Math.sin(t * 5)));
      m.compose(b.local, this._q, s);
      this.balloonMesh.setMatrixAt(i, m);
    });
    this.balloonMesh.instanceMatrix.needsUpdate = true;
    if (this.balloonMesh.instanceColor) this.balloonMesh.instanceColor.needsUpdate = true;
  }

  // each dart points along its hand's pointing ray: set when the base reads the hands (before a release, and again for
  // one just picked up), so the drawn dart, its physics pose and its release all use the same pose this frame
  _hands(now) { this._aimDarts(); super._hands(now); this._aimDarts(); }
  _aimDarts() { for (const d of this.darts || []) if (d.hand && (d.state === 'held' || d.state === 'fetch')) aimRel(this.game, d.hand, d.holdQuat); }
  tick() { if (!this.spinning) this.drawBalloons(this.game.time || 0); }
  idleTick() { if (!this.spinning) this.drawBalloons(this.game.time || 0); }

  afterThrow() {
    const live = this.balloons.filter(b => !b.popped).length;
    this.detail = `${this.pops} popped` + (this.goldBy ? ', gold!' : '');
    if (!live) this.clear();
  }

  offMid(b) { return b.off.length(); }

  aimTargets() { return this.balloons.filter(b => !b.popped).map(b => this.centerAt(b, this.game.phys.time + 0.4)); }

  // A scripted player: overhand from beside the head. First dart at the gold (the ACE); after that a small child goes for
  // big balloons near the middle, everyone else weighs the points against how likely they are to hit it.
  // On the wheel they aim where the balloon will be when the dart gets there (a little late or early by skill).
  async bot(d, skill, rnd) {
    const sx = this.side || 1, side = sx === -1 ? 'left' : 'right', h = d.hand(side);
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const ready = this.kit.toWorld([0.16 * sx, 1.52, this.line - 0.08]);
      await d.grab(side, it, ready);
      const live = this.balloons.filter(b => !b.popped);
      if (!live.length) break;
      const gold = live.find(b => b.gold);
      let pick;
      if (gold && this.used === 0) pick = gold;                       // everyone tries for the ACE first
      else if (skill < 0.4) {
        const big = live.filter(b => b.kind !== 'S' && b.kind !== 'G').sort((a, b) => this.offMid(a) - this.offMid(b));
        pick = (big.length ? big : live)[Math.floor(rnd() * Math.min(big.length || live.length, 6))];
      } else {
        const sig = 0.03 + (1 - skill) * 0.18;
        const ev = b => b.pts * (1 - Math.exp(-(b.r * b.r) / (2 * sig * sig))) - this.offMid(b) * 4;
        const best = live.slice().sort((a, b) => ev(b) - ev(a));
        pick = best[Math.floor(rnd() * Math.min(best.length, skill > 0.8 ? 2 : 5))];
      }
      const late = 0.012, lead = 0.3 + late + 1 / 72 + FLIGHT + (this.spinning ? g() * (0.02 + (1 - skill) * 0.1) : 0);
      const target = this.centerAt(pick, this.game.phys.time + lead).add(new V3(0, 0.006, 0));
      let p = h.holdPoint().clone(), v = null;
      for (let k = 0; k < 2; k++) { v = velForTime(p, target, FLIGHT); p = h.holdPoint().clone().addScaledVector(v, late); }
      await d.throwVel(side, botNoise(v, skill, rnd), { late });
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.0, this.line]), 0.2);
      await this.botWaitSettled(d);
    }
  }
}

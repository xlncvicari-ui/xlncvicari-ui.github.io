// LONG DRIVE: a tee mat, a driver and a range painted like a little landscape at 1:20 (every metre of lane is 20 m of
// range, yardage posts every 50 yards). Swing and the ball flies the real drive's path, shrunk 20 times, out over
// fairways, flags, a lake or bunkers. Three drives; carry into the flag zones.
// Real-life trick: distance comes from club-head speed AND a centred strike (a ball off the toe loses a lot), and the
// face decides where it starts: at impact the face angle sets about 80% of the start line, the swing path the rest,
// and the gap between face and path curves it (a face open to the path slices away). Launch comes from the loft you
// deliver plus a slightly upward blow; a ball struck low on the face (topped) skids along the ground.
// Physics (real scale): ball speed = 1.45 x head speed into the face x centredness; carry ~ 3.25 m per m/s of ball
// speed at a good launch (12-15 degrees), less when it launches too low or too high; the curve grows with face minus path.
// The club is two-faced (fair for left- and right-handers): either face strikes.
// Points (per drive, three drives): on the fairway 1 per 9 m of carry, in the rough half that, a bunker a third, the
// lake or out of bounds nothing; plus a flag zone's bonus (white +6, blue +8, red +10). ACE: carry into the gold zone.
// Layouts: Open Range, Lakeside (a lake on the left: the gold zone waits just past it), Twin Fairways (a short safe
// fairway on the left, a long one on the right behind bunkers).
import { THREE, V3, Q, clamp, makeCanvas, FONT, hex } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { Booth } from './base.js';
import { BALL_R, headTouch, clubQuat } from '../game/golfball.js';
import { ballMaterial } from '../game/skins.js';

const S = 20;                              // range metres per lane metre
const STAND = 0.75, TEE_Z = 0.12, MAT_Y = 0.075, TEE_H = 0.035;
const BALL_Y = MAT_Y + TEE_H + BALL_R;
const DECK = 0.1, LANE_W = 3.6, LANE_D = 12.2, HALF = 1.7;    // the painted range inside the rails
const CL0 = 1.1;                           // the driver, grip to head (scaled to the player)
const HN = 0.034, HU = 0.056, HS = 0.027;  // head half sizes: back to face, toe to heel, sole to crown
const V_MIN = 3.0;                         // slower than this into the face: a touch, not a swing
const LOFT = 10.5, SMASH = 1.45, CARRY_K = 3.25, DRIVES = 3;
const YD = 1.0936;
const LAYOUTS = [
  { name: 'Open Range', fair: [[0, 50, 240, 44]], flags: [[-6, 95, 12, 6, 'white'], [7, 128, 12, 8, 'blue'], [-5, 150, 11, 10, 'red']], gold: [3, 176, 7] },
  { name: 'Lakeside', fair: [[2, 50, 240, 40]], water: [[-22, 100, 146, 24]], flags: [[10, 100, 12, 6, 'white'], [14, 130, 12, 8, 'blue'], [9, 152, 11, 10, 'red']], gold: [-12, 172, 6.5] },
  { name: 'Twin Fairways', fair: [[-17, 50, 175, 24], [15, 110, 240, 24]], sand: [[1, 150, 9], [-2, 185, 8], [3, 120, 7]], flags: [[-17, 115, 12, 8, 'white'], [14, 128, 12, 8, 'blue'], [13, 152, 11, 10, 'red']], gold: [16, 178, 7] },
];
// scripted players by skill (0.25 / 0.6 / 0.95): top head speed (m/s), its spread, face and path error (rad),
// strike height and toe/heel error (m)
const BOT = { v: [23, 34, 42.5], vSd: [3, 3.2, 1.6], face: [0.07, 0.035, 0.016], path: [0.06, 0.03, 0.013], high: [0.011, 0.0065, 0.0035], toe: [0.02, 0.012, 0.006] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const lz = d => TEE_Z - d / S;            // a range distance (m) -> lane z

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
// the sea, seen past the back of the booth: a painted water flat with wave lines, a sail boat, gulls
function seaFlat(k, p, w, z, seed = 0) {
  const water = new THREE.Color(p.blue).lerp(new THREE.Color(p.teal), 0.35);
  k.box(w, 0.7, 0.03, [0, 1.15, z], water, { ground: false, shade: 0 });
  k.box(w, 0.05, 0.035, [0, 1.52, z], new THREE.Color(water).lerp(new THREE.Color(p.white), 0.45), { ground: false, shade: 0 });
  for (let i = 0; i < 9; i++) k.box(0.3 + fr(i * 0.37 + seed) * 0.3, 0.012, 0.035, [-w / 2 + 0.3 + fr(i * 0.618 + seed * 0.3) * (w - 0.6), 1.1 + (i % 4) * 0.09, z + 0.005], new THREE.Color(water).lerp(new THREE.Color(p.white), 0.55), { ground: false, shade: 0 });
  const bx = (fr(seed * 0.71) - 0.5) * w * 0.6;
  k.box(0.32, 0.06, 0.04, [bx, 1.42, z + 0.03], p.white, { ground: false });
  k.cone(0.13, 0.36, [bx + 0.02, 1.63, z + 0.035], p.cream, { seg: 3, scale: [1, 1, 0.12], ground: false });
  k.cone(0.07, 0.2, [bx - 0.1, 1.55, z + 0.035], p.cloth1, { seg: 3, scale: [1, 1, 0.12], ground: false });
  for (let i = 0; i < 2; i++) for (const s of [-1, 1]) k.box(0.09, 0.012, 0.01, [bx + 0.6 + i * 0.35 + s * 0.04, 2.25 + i * 0.2 + 0.015, z + 0.1], p.dark, { rot: [0, 0, s * 0.35], ground: false });
}
// any hit: a little sparkle where it happened (on top of the base's popup, chime and buzz)
function hitSpark(booth, pos, color) { if (pos) booth.game.fx?.burst?.('sparkle', pos, color ?? booth.pal.bulb2, 0.6); }

export default class LongDrive extends Booth {
  static info = {
    id: 'longdrive', name: 'Long Drive', icon: 'golf',
    how: 'Take the driver and swing through the ball: fast, centred, face square.', ace: 'Carry into the gold flag zone',
    items: 1, shell: { lane: true, w: LANE_W, d: LANE_D, counter: false },
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name), wrap: 1.3, tray: 'side',
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.qW = this.kit.quatWorld([0, 0, 0]); this.qL = this.qW.clone().invert();
    this.root.updateMatrixWorld(true); this.inv = this.root.matrixWorld.clone().invert();
    const y0 = DECK + 0.002, far = lz(240);
    // ---- the painted range: rough, fairways, lake, bunkers, flag zones, a back net
    const rough = new THREE.Color(p.green).lerp(new THREE.Color(0x4a7a40), 0.5), fw = new THREE.Color(p.green).lerp(new THREE.Color(0x7acb6a), 0.35);
    k.box(2 * HALF, 0.004, TEE_Z - 0.6 - far, [0, y0, (TEE_Z - 0.6 + far) / 2], rough, { ground: false, shade: 0 });
    for (const [cx, d0, d1, w] of L.fair) {
      const n = Math.round((d1 - d0) / 25);
      for (let i = 0; i < n; i++) { const a = d0 + (d1 - d0) * i / n, b = d0 + (d1 - d0) * (i + 1) / n; k.box(w / S, 0.004, (b - a) / S * 1.002, [cx / S, y0 + 0.002, lz((a + b) / 2)], fw.clone().multiplyScalar(i % 2 ? 0.93 : 1), { ground: false, shade: 0 }); }
    }
    for (const [cx, d0, d1, w] of L.water || []) {
      k.box(w / S, 0.004, (d1 - d0) / S, [cx / S, y0 + 0.004, lz((d0 + d1) / 2)], this.game.theme.water || 0x4f9fc4, { ground: false, shade: 0 });
      k.box(w / S + 0.04, 0.003, (d1 - d0) / S + 0.04, [cx / S, y0 + 0.003, lz((d0 + d1) / 2)], p.sand || 0xf0d9a8, { ground: false, shade: 0 });
    }
    for (const [cx, d, r] of L.sand || []) k.cyl(r / S, r / S, 0.004, [cx / S, y0 + 0.004, lz(d)], p.sand || 0xf0d9a8, { seg: 18, ground: false, shade: 0 });
    const fc = { white: p.white, blue: p.blue, red: p.red, gold: p.gold };
    const flag = (x, d, r, color, gold) => {
      const X = x / S, Z = lz(d);
      k.torus(r / S, gold ? 0.014 : 0.01, [X, y0 + 0.008, Z], color, { rot: [Math.PI / 2, 0, 0], seg: 32, tseg: 4, ground: false, glow: gold });
      k.cyl(0.006, 0.006, gold ? 0.62 : 0.48, [X, y0 + (gold ? 0.31 : 0.24), Z], p.white, { seg: 5 });
      k.box(0.004, 0.1, 0.14, [X, y0 + (gold ? 0.56 : 0.42), Z + 0.07], color, { ground: false, glow: gold });
    };
    for (const [x, d, r, , c] of L.flags) flag(x, d, r, fc[c], false);
    flag(L.gold[0], L.gold[1], L.gold[2], p.gold, true);
    // yardage posts every 50 yards down both rails (1 to 4 rings: 50, 100, 150, 200; the tall one is 250)
    for (let yd = 50; yd <= 250; yd += 50) for (const s of [-1, 1]) {
      const Z = lz(yd / YD), X = s * (HALF + 0.02), h = yd === 250 ? 0.6 : 0.35;
      k.cyl(0.018, 0.02, h, [X, DECK + h / 2, Z], p.white, { seg: 8 });
      for (let i = 0; i < Math.min(4, yd / 50); i++) k.cyl(0.024, 0.024, 0.02, [X, DECK + h - 0.04 - i * 0.05, Z], p.red, { seg: 8 });
    }
    // the back net (a ball carried past 240 m is over the back), posts and a few lantern trees down the sides
    const zb = far - 0.15;
    for (const s of [-1, 0, 1]) k.cyl(0.03, 0.035, 1.4, [s * HALF, DECK + 0.7, zb], p.post, { seg: 8 });
    for (let i = 1; i < 5; i++) k.box(2 * HALF, 0.006, 0.006, [0, DECK + i * 0.28, zb], p.metal, { ground: false });
    for (let i = 0; i <= 12; i++) k.box(0.006, 1.4, 0.006, [-HALF + i * 2 * HALF / 12, DECK + 0.7, zb], p.metal, { ground: false });
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      const z = -1.6 - i * 1.8 - (s > 0 ? 0.9 : 0), x = s * (HALF + 0.35);
      k.cyl(0.03, 0.04, 0.9, [x, 0.45, z], 0x8a6a4a, { seg: 6 });
      k.sphere(0.28, [x, 1.05, z], i % 2 ? 0x6aa85a : 0x8fc46a, { seg: 8 });
      if (i % 2 === 0) k.sphere(0.05, [x, 0.78, z + 0.12], p.bulb, { glow: true, seg: 8 });
    }
    // ---- the tee mat with its tee, and a soft mat where you stand
    k.box(1.3, 0.016, 1.2, [0, MAT_Y - 0.008, 0.2], new THREE.Color(p.green).lerp(new THREE.Color(0x2f6a3a), 0.4), { shade: 0 });
    k.box(1.32, 0.01, 1.22, [0, MAT_Y - 0.014, 0.2], p.trim, { shade: 0 });
    k.cyl(0.004, 0.0025, TEE_H, [0, MAT_Y + TEE_H / 2, TEE_Z], p.cloth1, { seg: 6 });
    k.cyl(0.009, 0.004, 0.006, [0, MAT_Y + TEE_H - 0.002, TEE_Z], p.cloth1, { seg: 8 });
    this._yards();
    // ---- the ball (not a physics body: the drive is worked out and drawn at 1:20) and its landing mark
    this.ballMat0 = this.game.material(p.ball || 0xffffff, 'gloss');
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 14, 10), this.ballMat0);
    this.root.add(this.ballMesh);
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.065, 20).rotateX(-Math.PI / 2), this.game.material(p.white, 'glow'));
    this.mark.visible = false; this.root.add(this.mark);
    this.prevHead = null; this.phase = 'ready';
    this._tee();
    this.onStep((dt, t) => this._step(dt, t));
    this.dress();
  }

  // ---- the look (static, no colliders, nothing on the painted range): a marquee gate over the tee, a golf bag and a
  // bucket of range balls beside it, brass on the rails, and past the back net the links by the sea: rolling dunes, a
  // striped-roof clubhouse with a flag, a lighthouse, the sea with a sail boat, clouds
  dress() {
    const k = this.kit, p = this.pal, far = lz(240) - 0.15;
    marqueeGate(k, p, { w: 3.4, z: -1.0, h: 2.45, rise: 0.25, seed: 29 });
    for (const s of [-1, 1]) for (let i = 0; i < 12; i++) k.cyl(0.03, 0.03, 0.03, [s * LANE_W / 2, 0.265, -0.5 - i * 0.95], p.gold, { seg: 8 });
    // the golf bag (spare woods with knitted covers) and a bucket of balls, out by the left rail
    const bx = -1.45, bz = -0.35;
    k.cyl(0.11, 0.1, 0.8, [bx, 0.5, bz], p.cloth1, { rot: [0.12, 0, 0.08], seg: 14 });
    for (const y of [0.15, 0.82]) k.cyl(0.115, 0.115, 0.05, [bx + y * 0.08 - 0.01, y + 0.06, bz - y * 0.12 + 0.01], p.cream, { rot: [0.12, 0, 0.08], seg: 14 });
    k.box(0.04, 0.5, 0.03, [bx + 0.1, 0.5, bz + 0.05], p.dark, { rot: [0.12, 0, 0.08] });
    for (let i = 0; i < 3; i++) { const x = bx + 0.03 + (i - 1) * 0.05, z = bz - 0.1 + (i % 2) * 0.04; k.cyl(0.006, 0.006, 0.3, [x, 1.05, z], p.metal, { seg: 5, rot: [0.12, 0, 0.08] }); k.sphere(0.045, [x + 0.02, 1.22, z - 0.03], [p.yellow, p.blue, p.red][i], { seg: 10, scale: [1, 1.3, 1] }); k.sphere(0.02, [x + 0.02, 1.3, z - 0.03], p.white, { seg: 6 }); }
    k.cyl(0.13, 0.1, 0.18, [-1.3, 0.19, 0.25], p.metal, { seg: 14 });
    for (let i = 0; i < 9; i++) k.sphere(0.022, [-1.3 + Math.cos(i * 2.4) * 0.07 * (i % 3 ? 1 : 0.3), 0.29 + (i % 2) * 0.01, 0.25 + Math.sin(i * 2.4) * 0.07 * (i % 3 ? 1 : 0.3)], p.white, { seg: 6 });
    // the links past the back net
    for (const [x, z, r] of [[-1.4, far - 0.8, 0.9], [0.2, far - 1.2, 1.1], [1.6, far - 0.7, 0.8]]) k.sphere(r, [x, 0.1, z], tint(p.sand, x * 3), { scale: [1.3, 0.45, 0.7], seg: 14, shade: 0.1 });
    for (let i = 0; i < 14; i++) k.cone(0.03, 0.3 + (i % 4) * 0.05, [-1.8 + i * 0.27, 0.42, far - 0.55 - (i % 3) * 0.15], tint(p.green, i, 0.15), { seg: 4, rot: [0, 0, ((i % 5) - 2) * 0.12] });
    const cx = -0.9, cz = far - 2.0;
    k.box(1.8, 1.4, 1.0, [cx, 0.7, cz], tint(p.wall, 6), { shade: 0.15 });
    for (let i = 0; i < 3; i++) k.box(0.32, 0.36, 0.02, [cx - 0.55 + i * 0.55, 0.85, cz + 0.51], p.glass);
    for (let i = 0; i < 3; i++) k.sphere(0.03, [cx - 0.55 + i * 0.55, 1.15, cz + 0.53], p.bulb2, { glow: true, seg: 8 });
    for (let i = 0; i < 9; i++) k.box(2.0 / 9 * 1.01, 0.03, 1.3, [cx - 1.0 + 2.0 / 9 * (i + 0.5), 1.5, cz], i % 2 ? p.cloth1 : p.cloth2, { ground: false });
    k.cone(1.1, 0.5, [cx, 1.78, cz], p.trim, { seg: 4, rot: [0, Math.PI / 4, 0] });
    k.cyl(0.02, 0.02, 1.2, [cx, 2.4, cz], p.post, { seg: 6 });
    k.box(0.4, 0.26, 0.012, [cx + 0.21, 2.85, cz], p.cloth1, { ground: false });
    k.sphere(0.035, [cx, 3.02, cz], p.gold, { seg: 8 });
    lighthouse(k, p, 1.3, far - 2.2, 3.4);
    seaFlat(k, p, 5.0, far - 3.0, 11);
    cloud(k, p, 0.3, 3.4, far - 3.2, 1.3, 2);
    cloud(k, p, -1.8, 3.0, far - 3.1, 0.8, 7);
  }

  award(points, label, pos) { super.award(points, label, pos); hitSpark(this, pos, this.pal.gold); }
  // yardage numbers painted along the left rail (browser only)
  _yards() {
    const c = makeCanvas(1024, 64); if (!c) return;
    const g = c.getContext('2d'), len = TEE_Z - lz(250 / YD) + 0.3;
    g.clearRect(0, 0, 1024, 64); g.fillStyle = hex(this.pal.white); g.font = `700 44px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let yd = 50; yd <= 250; yd += 50) g.fillText(String(yd), (TEE_Z - lz(yd / YD)) / len * 1024, 34);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, len / 16), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
      m.rotation.set(-Math.PI / 2, 0, Math.PI / 2);   // flat, the numbers running away from the tee
      m.position.set(s * (HALF - 0.12), DECK + 0.006, TEE_Z - len / 2);
      this.root.add(m);
    }
  }

  // ---- the driver rack (it replaces the round tray)
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal;
    k.cyl(0.02, 0.025, 1.25, [0, 0.625, 0], p.post, { seg: 8 });
    k.cyl(0.12, 0.14, 0.03, [0, 0.015, 0], p.trim, { seg: 14 });
    k.box(0.14, 0.03, 0.05, [0, 1.25, -0.03], p.wood);
    k.sphere(0.03, [0, 1.29, 0], p.gold, { seg: 8 });
    k.commit();
    return g;
  }
  slotPos() { return this.tray.localToWorld(new V3(0, 1.27, -0.07)); }
  restQuat() { return this.kit.quatWorld([-Math.PI / 2, 0, 0]); }

  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.017, 0.015, 0.27, 10), color: p.dark, pos: [0, 0, -0.08], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.0075, 0.005, CL0 - 0.22, 8), color: p.metal, pos: [0, 0, -0.21 - (CL0 - 0.22) / 2 + 0.01], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(1, 16, 10), color: p.cloth1, pos: [0, 0, -CL0], scale: [HN, HU, HS] },
      { geom: new THREE.BoxGeometry(0.004, 2 * HU * 0.8, 2 * HS * 0.75), color: p.gold, pos: [HN * 0.86, 0, -CL0] },
      { geom: new THREE.BoxGeometry(0.004, 2 * HU * 0.8, 2 * HS * 0.75), color: p.gold, pos: [-HN * 0.86, 0, -CL0] },
      { geom: new THREE.SphereGeometry(0.018, 8, 6), color: p.cloth1, pos: [0, 0, 0.055] },
      // looks only: a wrap on the grip, a gold ferrule at the hosel, score lines on both faces, a crown stripe
      ...[-0.17, -0.12, -0.07, -0.02].map(z => ({ geom: new THREE.TorusGeometry(0.0165, 0.0022, 4, 12), color: p.cream, pos: [0, 0, z], rot: [0, 0, 0.4] })),
      { geom: new THREE.CylinderGeometry(0.0085, 0.0085, 0.025, 8), color: p.gold, pos: [0, 0, -CL0 + HS + 0.012], rot: [Math.PI / 2, 0, 0] },
      ...[-1, 1].flatMap(s => [-0.012, -0.004, 0.004, 0.012].map(z => ({ geom: new THREE.BoxGeometry(0.002, 2 * HU * 0.6, 0.0016), color: p.dark, pos: [s * (HN * 0.86 + 0.0025), 0, -CL0 + z] }))),
      { geom: new THREE.BoxGeometry(0.006, 2 * HU * 0.7, 0.002), color: p.white, pos: [0, 0, -CL0 + HS * 0.98] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.42, 1.27, STAND], [
      { type: 'capsule', r: 0.012, hh: (CL0 - 0.1) / 2, pos: new V3(0, 0, -(CL0 - 0.1) / 2) },
      { type: 'box', hx: HN, hy: HU, hz: HS, pos: new V3(0, 0, -CL0) },
    ], { mat: 'metal', mass: 0.4 });
    this.club = this.item(t, { kind: 'driver', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.12 });
    return this.club;
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.n = 0; this.marks = []; this.detail = '';
    this.len = clamp(0.7 * (this.eye || 1.6), 0.75, 1.15);
    this.club.obj.scale.set(1, 1, this.len / CL0);
    this.ballMesh.material = ballMaterial(this.player?.look?.ball) || this.ballMat0;
    this._tee();
  }
  _tee() { this.phase = 'ready'; this.flight = null; this.prevHead = null; this.ballMesh.position.set(0, BALL_Y, TEE_Z); this.mark.visible = false; }

  // ------------------------------------------------------------------ 120 Hz: the club, and the drive in the air
  headPose() {
    const b = this.club.body, t = b.translation(), r = b.rotation();
    const q = this.qL.clone().multiply(new Q(r.x, r.y, r.z, r.w));
    const pos = new V3(t.x, t.y, t.z).applyMatrix4(this.inv);
    return { h: new V3(0, 0, -this.len).applyQuaternion(q).add(pos), n: new V3(1, 0, 0).applyQuaternion(q), u: new V3(0, 1, 0).applyQuaternion(q), s: new V3(0, 0, 1).applyQuaternion(q) };
  }
  _step(dt) {
    if (this.state !== 'play') { this.prevHead = null; return; }
    if (this.club.state === 'held' && this.phase === 'ready') {
      const hp = this.headPose();
      if (this.prevHead) {
        const hit = headTouch(new V3(0, BALL_Y, TEE_Z), BALL_R, this.prevHead, hp.h, hp.n, hp.u, hp.s, HN, HU, HS * this.len / CL0);
        if (hit) this._strike(hp, hp.h.clone().sub(this.prevHead).divideScalar(dt), hit);
      }
      this.prevHead = hp.h;
    } else this.prevHead = null;
    const f = this.flight;
    if (f) {
      f.t += dt;
      const u = Math.min(1, f.t / f.T);
      let x, y, z;
      if (f.t < f.T) {
        // up fast, apex a little past halfway, a steeper fall: the shape of a real drive
        const w = Math.pow(u, 0.82);
        x = (f.side * u + f.curve * u * u) / S; z = TEE_Z - f.carry * u / S; y = BALL_Y + (f.apex / S) * Math.sin(Math.PI * w) + (DECK + BALL_R - BALL_Y) * u * u;
      } else {
        if (!f.landed) { f.landed = true; this._landed(f); }
        const r = Math.min(1, (f.t - f.T) / f.R), e = 1 - (1 - r) * (1 - r);
        x = (f.side + f.curve + f.rx * e) / S; z = TEE_Z - (f.carry + f.roll * e) / S; y = DECK + BALL_R + 0.03 * Math.abs(Math.sin(r * Math.PI * 2)) * (1 - r);
        if (r >= 1) { this.flight = null; this._done(f); }
      }
      this.ballMesh.position.set(x, y, z);
    }
  }
  _strike(hp, vel, hit) {
    const side = Math.sign(hit.dn) || 1, n = hp.n.clone().multiplyScalar(side);
    const vn = vel.dot(n);
    if (vn < V_MIN) return;
    // face and path (horizontal angles from the target line, + to the right), loft and attack (vertical)
    const face = Math.atan2(n.x, -n.z), hv = Math.hypot(vel.x, vel.z), path = Math.atan2(vel.x, -vel.z);
    const attack = Math.atan2(vel.y, hv) * 180 / Math.PI, dynLoft = LOFT + Math.asin(clamp(n.y, -1, 1)) * 180 / Math.PI;
    const toe = Math.max(0, Math.abs(hit.du) - 0.012), eff = clamp(1 - 5.5 * toe, 0.55, 1);
    let launch = 0.85 * dynLoft + 0.25 * attack - hit.ds * 250, smash = SMASH * eff;
    if (hit.ds < -0.014) { const tf = clamp((-hit.ds - 0.014) / 0.02, 0, 1); launch = launch + (1.5 - launch) * tf; smash *= 1 - 0.45 * tf; }   // topped
    launch = clamp(launch, 0.5, 40);
    const vb = Math.min(85, smash * vn), fl = clamp(1 - ((launch - 13.5) / 21) ** 2, 0.12, 1);
    const carry = CARRY_K * vb * fl * (launch < 4 ? 0.55 : 1);
    const start = 0.8 * face + 0.2 * path, curve = clamp(face - path, -0.35, 0.35) * 0.9 * carry;
    const roll = carry * clamp((22 - launch) / 80, 0.03, 0.4);
    const f = { t: 0, T: 0.75 + carry / 260, R: 0.5, carry, side: carry * Math.sin(start), curve, apex: carry * Math.tan(launch * Math.PI / 180) * 0.42, roll, rx: (Math.sin(start) + 2 * curve / Math.max(1, carry)) * roll, vb, launch };
    this.flight = f; this.phase = 'flying'; this.n++;
    this.log.push({ ev: 'drive', n: this.n, head: +vn.toFixed(1), ball: +vb.toFixed(1), launch: +launch.toFixed(1), carry: Math.round(carry), lat: Math.round(f.side + f.curve), t: this.turnTime });
    const at = this.kit.toWorld([0, BALL_Y, TEE_Z]);
    this.game.audio?.play('thunk', { pos: at, strength: clamp(vb / 60, 0.3, 1) });
    this.game.audio?.play('whoosh', { pos: at, strength: clamp(vb / 60, 0.2, 1) });
    this.club.hand?.pulse(clamp(0.4 + vb / 120, 0.4, 1), 60);
  }
  _landed(f) {
    const p = new V3((f.side + f.curve) / S, DECK + 0.004, TEE_Z - f.carry / S);
    this.mark.position.copy(p); this.mark.visible = true;
    this.game.fx?.burst?.('dust', this.kit.toWorld(p), this.pal.cream);
    this.game.audio?.play('thunk', { pos: this.kit.toWorld(p), strength: 0.25 });
  }
  busy() { return this.phase === 'flying'; }

  // ------------------------------------------------------------------ scoring a drive (by where it carried)
  where(x, d) {
    const L = this.L, inRect = ([cx, d0, d1, w]) => d >= d0 && d <= d1 && Math.abs(x - cx) <= w / 2;
    if (d > 240 || Math.abs(x) > HALF * S) return 'out';
    if ((L.water || []).some(inRect)) return 'water';
    if ((L.sand || []).some(([cx, dd, r]) => Math.hypot(x - cx, d - dd) < r)) return 'sand';
    if (L.fair.some(inRect)) return 'fairway';
    return 'rough';
  }
  _done(f) {
    this.phase = 'scored';
    const L = this.L, x = f.side + f.curve, d = f.carry, w = this.where(x, d);
    const at = this.kit.toWorld([x / S, 0.9, TEE_Z - d / S]);
    const yd = Math.round(d * YD);
    if (w !== 'out' && w !== 'water' && Math.hypot(x - L.gold[0], d - L.gold[1]) < L.gold[2]) {
      this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.detail = `Gold zone! ${yd} yd`; this.marks.push(`${yd} gold`);
      this.clear(); return;
    }
    let pts = { fairway: d / 9, rough: d / 18, sand: d / 27 }[w] || 0;
    let label = { fairway: 'Fairway', rough: 'Rough', sand: 'Bunker', water: 'Splash!', out: 'Out of bounds' }[w];
    if (w !== 'out' && w !== 'water') for (const [fx, fd, r, bonus, c] of L.flags) if (Math.hypot(x - fx, d - fd) < r) { pts += bonus; label = `${c[0].toUpperCase() + c.slice(1)} flag!`; }
    pts = Math.round(pts);
    this.marks.push(w === 'water' || w === 'out' ? label.replace('!', '') : `${yd} yd`);
    this.detail = this.marks.join(', ');
    if (pts > 0) this.award(pts, `${yd} yd ${label}`, at); else this.game.fx?.say?.(label, at);
    if (this.n >= DRIVES) this.later(0.5, () => this.clear());
    else this.later(0.9, () => { if (this.state === 'play') this._tee(); });
  }
  aimTargets() { return [this.kit.toWorld([this.L.gold[0] / S, DECK, lz(this.L.gold[1])])]; }

  // ------------------------------------------------------------------ a scripted player
  // Takes the driver and swings it like a pendulum round the shoulders in a plane aimed down the target line: a slow
  // backswing, then the downswing speeding up into the ball (bottom of the arc just behind it, so the blow rises a
  // little). Errors by skill: head speed, face and path angle, strike height and toe/heel. It aims at the gold zone if
  // it can reach it (swinging easier if it would fly past), else at the middle of the longest fairway it can reach.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd);
    const vMax = bySkill(skill, BOT.v), vSd = bySkill(skill, BOT.vSd);
    await d.grab(side, this.club, this.kit.toWorld([0.3, 1.2, STAND]));
    while (alive() && this.n < DRIVES) {
      while (alive() && this.phase !== 'ready') await d.wait(side, 0.1);
      if (!alive()) break;
      await d.wait(side, 0.3 + rnd() * 0.4);
      const L = this.L, reach = CARRY_K * SMASH * vMax * 0.98;
      let aimX, aimD;
      if (reach > L.gold[1] - 25) { aimX = L.gold[0]; aimD = L.gold[1]; }
      else { const f = L.fair.filter(r => r[1] < reach).sort((a, b) => b[2] - a[2])[0] || L.fair[0]; aimX = f[0]; aimD = Math.min(reach, f[2] - 10); }
      const v = clamp(aimD / (CARRY_K * SMASH * 0.98) + g() * vSd, 8, vMax + vSd);
      const psi = Math.atan2(aimX, aimD);
      await this.botSwing(d, side, v, psi + g() * bySkill(skill, BOT.path), g() * bySkill(skill, BOT.face), g() * bySkill(skill, BOT.high), g() * bySkill(skill, BOT.toe));
      if (!alive()) break;
    }
  }
  // One swing in a vertical plane aimed at heading psi: head speed v at the ball, face turned by `face` from square,
  // the head `high` above the ball's middle and `toe` along the face.
  async botSwing(d, side, v, psi, face, high, toe) {
    const Rh = 0.55, R = Rh + this.len, up = new V3(0, 1, 0), t = new V3(Math.sin(psi), 0, -Math.cos(psi));
    const ball = new V3(0, BALL_Y, TEE_Z), behind = 0.04;
    const thB = -Math.asin(behind / R);
    const P = ball.clone().addScaledVector(t, -behind).addScaledVector(up, R * Math.cos(thB) + high);
    const radial = th => up.clone().multiplyScalar(-Math.cos(th)).addScaledVector(t, -Math.sin(th));
    const tang = th => up.clone().multiplyScalar(-Math.sin(th)).addScaledVector(t, Math.cos(th));
    const side3 = new V3().crossVectors(up, t);
    P.addScaledVector(side3, -toe);
    const pose = th => {
      const rad = radial(th), fn = tang(th).applyAxisAngle(rad, -face);
      return { p: this.kit.toWorld(P.clone().addScaledVector(rad, Rh)), q: this.qW.clone().multiply(clubQuat(fn, rad)) };
    };
    const thA = Math.asin(Math.min(0.9, 0.12 / R)), thTop = 2.2;
    let s = pose(thA);
    await d.move(side, s.p.clone().add(new V3(0, 0.15, 0)), 0.5, s.q);
    await d.move(side, s.p, 0.25, s.q);
    await d.wait(side, 0.25);
    // backswing: slow and smooth
    await d.custom(side, (h, tt) => { const k = Math.min(1, tt / 0.75), e = k * k * (3 - 2 * k); const ps = pose(thA + (thTop - thA) * e); h.pos.copy(ps.p); h.quat.copy(ps.q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat); return tt >= 0.85; });
    // downswing: speed builds to v at the ball, then the follow-through
    const w = v / R, dur = 2 * (thTop - thB) / w, aa = Math.PI / 2 / dur, fol = 0.3, bb = Math.PI / 2 / fol;
    await d.custom(side, (h, tt) => {
      let th;
      if (tt <= dur) th = thTop - w * (tt / 2 - Math.sin(2 * aa * tt) / (4 * aa));
      else { const u = Math.min(tt - dur, fol); th = thB - w * (u / 2 + Math.sin(2 * bb * u) / (4 * bb)); }
      const ps = pose(th); h.pos.copy(ps.p); h.quat.copy(ps.q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return tt >= dur + fol;
    });
    await d.move(side, this.kit.toWorld([0.3, 1.25, STAND]), 0.5);
  }
}

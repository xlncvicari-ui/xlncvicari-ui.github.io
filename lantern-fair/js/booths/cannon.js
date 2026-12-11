// CANNON CASTLE: a little bronze cannon on a swivel mount in front of you, a toy wooden castle across a moat.
// Take a cannonball from the bucket and bring it to the muzzle: it rolls in (clunk). Grab the tiller handle at the back
// and steer: the cannon follows your hand like a real tiller (push the handle down and the muzzle goes up; move it left
// and the muzzle swings right). Then pull the trigger while you hold the tiller, or yank the lanyard with your other
// hand: BOOM, a soft friendly pop, a puff of smoke, and the cannon kicks back on its slide.
// The cannon always fires at the same speed, so aiming is all about the angle, like a real gun crew laying a cannon.
// Real-life trick: watch where the first ball lands and correct from there (a gunner "brackets": one long, one short,
// then split the difference); you don't move the tiller much, a few centimetres is a lot at the castle. And a shot that
// comes down steeply hits the top of a tower; a flat one hits its base.
// Points: every castle piece knocked off its place (moved over 10 cm or tipped over 40 degrees) pays its points
// (tower drums 9, roofs 5, wall blocks 4, merlons 2), a whole tower down pays a bonus (+6); on the Pirate Ship every
// crate or barrel knocked pays 8 and one that goes overboard 4 more. The crown or chest on a later ball pays 10.
// Turns are capped at 99.
// ACE: the first ball knocks the gold crown right off the keep (the keep is solid stone, so only a ball on its top
// does it; a nudge that leaves the crown on top doesn't count). On the Pirate Ship: the first ball knocks the gold
// treasure chest off the captain's high deck.
// Layouts: KEEP AND TOWERS (a castle on an island across a moat: two towers, walls, the keep in the middle);
// PIRATE SHIP (a toy ship bobbing gently on the water, crates and barrels on deck, the chest alone on the high stern);
// BEHIND THE WALL (a tall wall in front of the castle: only the tower roofs and the keep's top show, so you lob over it).
// Everyone stands on the same spot (the cannon has to be in reach); the throw lines don't change this booth.
// Four balls. A ball thrown by hand doesn't count: it comes back to the bucket.
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit, Thing } from '../core/kit.js';
import { GROUP_HELD, Phys } from '../core/phys.js';
import { Booth } from './base.js';
import { velForSpeed, assist } from '../core/throw.js';

const STAND = 0.45;                                      // everyone stands here (the cannon's reach decides it, not the line)
const PIVOT = new V3(0, 1.02, 0.02);                     // the trunnions (booth-local)
const MUZ = 0.33, BORE = 0.047, BALL_R = 0.042, BALL_M = 0.5;
const V_BALL = 9.2;                                      // every shot leaves at this speed (m/s)
const TILLER = 0.24, BETA = 0.45;                        // handle distance from the pivot, its angle up from the barrel axis
const HANDLE = new V3(0, TILLER * Math.sin(BETA), TILLER * Math.cos(BETA));   // in the barrel's frame (barrel along -z)
const LIFT_MIN = -0.05, LIFT_MAX = 0.12;                 // the tiller handle rises or drops this much to fit the player (m)
const YAW_MAX = 0.2, PITCH_MIN = 0.04, PITCH_MAX = 1.0;  // aim limits (rad)
const GRAB_TILLER = 0.12, LOAD_R = 0.1, YANK = 0.13;     // grab reach, how close the ball must come to the muzzle, lanyard pull
const MOVED = 0.1, TIPPED = 40;                          // a piece is knocked off its place (m, degrees)
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0);
const aimQ = (yaw, pitch) => new Q().setFromAxisAngle(AY, -yaw).multiply(new Q().setFromAxisAngle(AX, pitch));
const dirOf = (yaw, pitch) => new V3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));

// pieces: kind box (w,h,d) | drum (r,h) | roof (r,h) | crown | chest; at: centre (structure frame); m: mass (kg);
// pts: points when knocked; tower: which tower it belongs to (all of a tower down pays `towerBonus`)
function castle({ z, top, keepH, towerX, towerZ, drums, walls, drumPts = 7, roofPts = 5, crown = 1 }) {
  const P = [], dh = 0.2;
  for (const [ti, s] of [[0, -1], [1, 1]]) {
    for (let i = 0; i < drums; i++) P.push({ kind: 'drum', r: 0.12, h: dh, at: [s * towerX, top + dh * (i + 0.5) + 0.0006 * i, towerZ], m: 0.3, pts: drumPts, tower: ti, color: ['cream', 'wood', 'cream', 'wood'][i] });
    P.push({ kind: 'roof', r: 0.155, h: 0.22, at: [s * towerX, top + dh * drums + 0.11 + 0.003, towerZ], m: 0.08, pts: roofPts, tower: ti });
  }
  if (walls) for (const s of [-1, 1]) {
    const x = s * (towerX / 2 + 0.02), wz = towerZ + 0.06;
    P.push({ kind: 'box', w: 0.32, h: 0.2, d: 0.14, at: [x, top + 0.1, wz], m: 0.32, pts: 4, color: 'cloth1' });
    P.push({ kind: 'box', w: 0.32, h: 0.15, d: 0.14, at: [x, top + 0.2 + 0.075 + 0.001, wz], m: 0.25, pts: 4, color: 'cream' });
    for (const mx of [-0.1, 0.1]) P.push({ kind: 'box', w: 0.08, h: 0.08, d: 0.1, at: [x + mx, top + 0.35 + 0.04 + 0.002, wz], m: 0.05, pts: 2, color: 'blue' });
  }
  P.push({ kind: 'crown', s: crown, at: [0, top + keepH + 0.04 + 0.035 * crown, z], m: 0.1 * crown * crown, gold: true });
  return P;
}
const LAYOUTS = [
  { name: 'Keep and Towers', island: { z0: -5.9, z1: -8.1, w: 2.5, top: 0.45 }, moat: [-3.9, -5.9],
    keep: { z: -7.1, w: 0.42, h: 0.78 }, towerBonus: 6,
    pieces: castle({ z: -7.1, top: 0.45, keepH: 0.78, towerX: 0.8, towerZ: -6.9, drums: 3, walls: true, drumPts: 9 }) },
  { name: 'Pirate Ship', ship: { z: -6.7, y: 0.1, heave: 0.025, roll: 0.03, pitch: 0.012, period: 3.4 }, moat: [-3.7, -9.8], water: 0.2,
    pieces: [
      ...[-0.105, 0.105].map(z => ({ kind: 'box', w: 0.2, h: 0.2, d: 0.2, at: [-0.68, 0.52 + 0.0005, z], m: 0.25, pts: 8, color: 'wood' })),
      { kind: 'box', w: 0.2, h: 0.2, d: 0.2, at: [-0.68, 0.72 + 0.002, 0], m: 0.2, pts: 8, color: 'cloth1' },
      ...[-0.09, 0.09].map(z => ({ kind: 'drum', r: 0.08, h: 0.2, at: [0.25, 0.52 + 0.0005, z], m: 0.22, pts: 8, color: 'wood' })),
      { kind: 'box', w: 0.2, h: 0.16, d: 0.2, at: [0.25, 0.7 + 0.002, 0], m: 0.18, pts: 8, color: 'blue' },
      { kind: 'box', w: 0.18, h: 0.18, d: 0.18, at: [-0.34, 0.51 + 0.0005, 0.12], m: 0.22, pts: 8, color: 'cream' },
      { kind: 'box', w: 0.16, h: 0.16, d: 0.16, at: [-0.34, 0.69 + 0.002, 0.12], m: 0.18, pts: 8, color: 'wood' },
      ...[-0.12, 0.12].map(z => ({ kind: 'drum', r: 0.065, h: 0.16, at: [-0.98, 0.42 + 0.08 + 0.0005, z], m: 0.15, pts: 8, color: 'cloth1' })),
      { kind: 'chest', w: 0.16, h: 0.11, d: 0.11, at: [0.86, 0.68 + 0.055 + 0.0005, 0], m: 0.4, gold: true },
    ], overboard: 4 },
  { name: 'Behind the Wall', island: { z0: -6.1, z1: -8.4, w: 2.5, top: 0.5 }, moat: [-3.9, -5.4], wall: { z: -5.75, top: 1.15, w: 2.7 },
    keep: { z: -7.4, w: 0.42, h: 1.15 }, towerBonus: 6,
    pieces: castle({ z: -7.4, top: 0.5, keepH: 1.15, towerX: 0.72, towerZ: -7.05, drums: 4, walls: false, drumPts: 9, crown: 1.3 }) },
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
// a palm: a leaning ringed trunk and drooping fronds
function palm(k, p, x, z, h = 2.4, lean = 0.2, seed = 0) {
  const segs = 7;
  for (let i = 0; i < segs; i++) { const t = (i + 0.5) / segs; k.cyl(0.05, 0.06, h / segs * 1.05, [x + Math.sin(t * 1.4) * lean * t * h * 0.5, t * h, z], tint(p.wood, i + seed, 0.1), { rot: [0, 0, -lean * t], seg: 7 }); }
  const tx = x + Math.sin(1.4) * lean * h * 0.5, ty = h;
  for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7 + seed; k.box(0.55, 0.012, 0.13, [tx + Math.cos(a) * 0.25, ty - 0.06, z + Math.sin(a) * 0.25], tint(p.green, i + seed, 0.12), { rot: [0, -a, -0.45], ground: false }); }
  for (let i = 0; i < 3; i++) k.sphere(0.04, [tx + Math.cos(i * 2.1) * 0.05, ty - 0.08, z + Math.sin(i * 2.1) * 0.05], p.wood, { seg: 6 });
}
// a flat painted cloud of overlapping puffs
function cloud(k, p, x, y, z, s = 1, seed = 0) {
  for (let i = 0; i < 4; i++) k.sphere((0.22 - Math.abs(i - 1.5) * 0.05) * s, [x + (i - 1.5) * 0.2 * s, y + (i % 2) * 0.05 * s, z], tint(p.white, i + seed, 0.03), { scale: [1, 0.72, 0.35], seg: 10, ground: false, shade: 0 });
}
// any hit: a little sparkle where it happened (on top of the base's popup, chime and buzz)
function hitSpark(booth, pos, color) { if (pos) booth.game.fx?.burst?.('sparkle', pos, color ?? booth.pal.bulb2, 0.6); }

export default class CannonCastle extends Booth {
  static info = {
    tray: 'side',   // the cannon stands in the middle, so the ball bucket stays beside you
    id: 'cannon', name: 'Cannon Castle', icon: 'cannon',
    how: 'Drop a ball in the muzzle, steer with the handle, pull the trigger: BOOM!', ace: 'Knock the gold crown off with your first ball',
    items: 4, shell: { lane: true, w: 4, d: 10.5 }, settleMax: 6, wrap: 1.2, throwZ: -30,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.buildCannon();
    this.buildGrounds();
    this.buildPieces();
    this.yaw = 0; this.pitch = 0.3; this.tYaw = 0; this.tPitch = 0.3; this.recoil = 0;
    this.loadedBall = null; this.tiller = null; this.yank = null;
    this.onStep(dt => this.step(dt));
    this.poseCannon();
    this.dress();
  }

  // ---- the look (static, no colliders): a marquee gate, a gunner's corner by the cannon (shot pyramid, powder keg, a
  // rammer in a rack), brass on the lane rails, and past the net a harbour fort on a rocky headland: a crenellated
  // sea wall with a flag tower, a lighthouse on the rocks, palms and clouds
  dress() {
    const k = this.kit, p = this.pal, D = 10.5;
    marqueeGate(k, p, { w: 3.7, z: -1.7, h: 2.45, rise: 0.3, seed: 19 });
    for (const s of [-1, 1]) for (let i = 0; i < 11; i++) k.cyl(0.03, 0.03, 0.03, [s * 2.0, 0.265, -0.6 - i * 0.9], p.gold, { seg: 8 });
    // the gunner's corner, out to the side beyond the lanyard (decoration)
    const gx = -1.25, gz = -0.6;
    k.box(0.5, 0.06, 0.5, [gx, 0.13, gz], p.trim);
    for (const [x, y, z] of [[-0.09, 0, -0.09], [0.09, 0, -0.09], [-0.09, 0, 0.09], [0.09, 0, 0.09], [0, 0.13, 0]]) k.sphere(BALL_R * 1.6, [gx + x, 0.22 + y, gz + z], p.dark, { seg: 10 });
    k.cyl(0.13, 0.13, 0.3, [gx + 0.45, 0.25, gz + 0.1], tint(p.wood, 2, 0.1), { seg: 14 });
    for (const y of [0.14, 0.36]) k.cyl(0.135, 0.135, 0.025, [gx + 0.45, y, gz + 0.1], p.metal, { seg: 14 });
    k.cyl(0.12, 0.12, 0.01, [gx + 0.45, 0.405, gz + 0.1], p.dark, { seg: 14 });
    k.box(0.08, 0.1, 0.01, [gx + 0.45, 0.25, gz + 0.232], p.cloth1);
    k.box(0.06, 0.9, 0.06, [gx - 0.35, 0.45, gz - 0.2], p.wood);
    k.cyl(0.008, 0.008, 1.15, [gx - 0.3, 0.75, gz - 0.2], p.wood, { rot: [0, 0, 0.12], seg: 6 });
    k.cyl(0.035, 0.035, 0.12, [gx - 0.23, 1.32, gz - 0.2], p.cream, { rot: [0, 0, 0.12], seg: 10 });
    // a flag pole by the gate
    k.cyl(0.025, 0.035, 3.3, [1.95, 1.65, -1.7], p.post, { seg: 8 });
    k.sphere(0.045, [1.95, 3.33, -1.7], p.gold, { seg: 8 });
    k.box(0.55, 0.34, 0.012, [1.65, 3.08, -1.7], p.cloth1, { ground: false });
    k.box(0.55, 0.1, 0.014, [1.65, 3.08, -1.7], p.cloth2, { ground: false });
    // the harbour fort past the net
    const fz = -D - 0.9;
    for (let i = 0; i < 9; i++) k.box(0.52, 1.6 + (i % 2) * 0.04, 0.5, [-2.1 + i * 0.52, 0.8, fz], tint(p.stone, i, 0.08), { shade: 0.12 });
    for (let i = 0; i < 9; i++) if (i % 2 === 0) k.box(0.4, 0.3, 0.5, [-2.1 + i * 0.52, 1.75, fz], tint(p.stone, i + 3, 0.08));
    for (let i = 0; i < 5; i++) k.box(4.7, 0.012, 0.51, [0, 0.3 + i * 0.3, fz], tint(p.stone, i, 0.05).multiplyScalar(0.85), { ground: false });
    k.box(0.5, 0.5, 0.02, [0.3, 0.25, fz + 0.26], p.wood);
    k.cyl(0.25, 0.25, 0.02, [0.3, 0.5, fz + 0.26], p.wood, { rot: [Math.PI / 2, 0, 0], seg: 14 });
    // the flag tower
    const tx = -1.1;
    k.cyl(0.42, 0.46, 2.7, [tx, 1.35, fz - 0.3], tint(p.stone, 9, 0.05), { seg: 14 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.box(0.18, 0.22, 0.12, [tx + Math.cos(a) * 0.4, 2.8, fz - 0.3 + Math.sin(a) * 0.4], tint(p.stone, i, 0.07), { rot: [0, -a, 0] }); }
    k.box(0.12, 0.22, 0.02, [tx, 1.9, fz + 0.13], p.dark);
    k.sphere(0.03, [tx, 2.1, fz + 0.15], p.bulb2, { glow: true, seg: 8 });
    k.cyl(0.018, 0.018, 1.0, [tx, 3.2, fz - 0.3], p.post, { seg: 6 });
    k.box(0.5, 0.3, 0.012, [tx + 0.27, 3.5, fz - 0.3], p.cloth1, { ground: false });
    k.sphere(0.04, [tx, 3.72, fz - 0.3], p.gold, { seg: 8 });
    // rocks, a lighthouse, palms
    for (let i = 0; i < 9; i++) k.sphere(0.25 + (i % 3) * 0.1, [-2.3 + i * 0.6, 0.1, fz + 0.45 + (i % 2) * 0.15], tint(p.stone, i + 5, 0.1), { seg: 8, scale: [1.3, 0.7, 1] });
    lighthouse(k, p, 1.6, fz - 0.6, 3.6);
    palm(k, p, 0.6, fz - 0.6, 2.8, 0.3, 2);
    palm(k, p, -2.0, fz - 0.4, 2.5, -0.3, 6);
    cloud(k, p, 0.2, 3.6, fz - 1.5, 1.4, 1);
    cloud(k, p, -1.9, 3.2, fz - 1.4, 0.9, 4);
  }

  award(points, label, pos) { super.award(points, label, pos); hitSpark(this, pos, this.pal.gold); }

  // ------------------------------------------------------------------ the cannon (moving parts drawn as two meshes)
  buildCannon() {
    const k = this.kit, p = this.pal, P0 = PIVOT;
    // the pedestal: a stout post on a base with a brass swivel ring
    k.cyl(0.16, 0.2, 0.08, [P0.x, 0.1, P0.z], p.trim, { seg: 18, collide: true, mat: 'wood' });
    k.cyl(0.05, 0.065, P0.y - 0.27, [P0.x, (P0.y - 0.27) / 2 + 0.12, P0.z], p.wood, { seg: 12, collide: true, mat: 'wood' });
    k.cyl(0.1, 0.1, 0.03, [P0.x, P0.y - 0.135, P0.z], p.gold, { seg: 20, collide: true, mat: 'metal' });
    // the yoke turns left/right; the barrel tips up/down inside it
    this.yokeG = new THREE.Group(); this.yokeG.position.copy(P0); this.root.add(this.yokeG);
    this.yokeMesh = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.095, 0.095, 0.03, 20), color: p.trim, pos: [0, -0.11, 0] },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.025, 0.13, 0.12), color: p.wood, pos: [s * 0.09, -0.05, 0] })),
      ...[-1, 1].map(s => ({ geom: new THREE.CylinderGeometry(0.026, 0.026, 0.03, 12), color: p.dark, pos: [s * 0.105, 0, 0], rot: [0, 0, Math.PI / 2] })),
    ]), this.game.material(0, 'vertex'));
    this.yokeG.add(this.yokeMesh);
    this.barrelG = new THREE.Group(); this.yokeG.add(this.barrelG);
    const lathe = new THREE.LatheGeometry([[0.001, -0.1], [0.04, -0.1], [0.058, -0.085], [0.07, -0.06], [0.07, 0.0], [0.064, 0.025], [0.06, 0.26], [0.067, 0.28], [0.069, 0.315], [0.06, MUZ], [BORE, MUZ], [BORE, MUZ - 0.012]].map(([r, y]) => new THREE.Vector2(r, y)), 22);
    lathe.rotateX(-Math.PI / 2);
    this.lathe = lathe;
    this.H = HANDLE.clone(); this.beta = BETA; this.lift = 0;
    this.barrelMesh = new THREE.Mesh(this.barrelGeo(this.H), this.game.material(0, 'vertex'));
    this.barrelG.add(this.barrelMesh);
    // the lanyard: a cord from the yoke to a wooden toggle that hangs on the side away from the ball bucket
    this.cordMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1, 5).translate(0, 0.5, 0), this.game.material(p.cream, 'matte'));
    this.toggleMesh = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.016, 0.016, 0.075, 10), color: p.red, rot: [0, 0, Math.PI / 2] },
      ...[-1, 1].map(s => ({ geom: new THREE.SphereGeometry(0.018, 8, 6), color: p.gold, pos: [s * 0.04, 0, 0] })),
    ]), this.game.material(0, 'vertex'));
    this.root.add(this.cordMesh); this.root.add(this.toggleMesh);
  }
  // the barrel with its tiller (handle at H in the barrel's frame): rebuilt when the handle is lifted for a new player
  barrelGeo(H) {
    const p = this.pal, armA = new V3(0, 0.035, 0.06), armB = H.clone().add(new V3(0, -0.01, -0.02)), arm = armB.clone().sub(armA);
    return merged([
      { geom: this.lathe.clone(), color: p.gold },
      { geom: new THREE.CircleGeometry(BORE, 16), color: p.dark, pos: [0, 0, -MUZ + 0.011], rot: [0, Math.PI, 0] },
      ...[-0.03, 0.12, 0.27].map(z => ({ geom: new THREE.TorusGeometry(0.067, 0.006, 5, 22), color: p.dark, pos: [0, 0, -z - 0.005] })),
      { geom: new THREE.SphereGeometry(0.026, 12, 8), color: p.gold, pos: [0, 0, 0.125] },
      { geom: new THREE.CylinderGeometry(0.02, 0.02, 0.2, 10), color: p.dark, rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.CylinderGeometry(0.012, 0.012, 0.012, 8), color: p.dark, pos: [0, 0.07, 0.02] },
      { geom: new THREE.CylinderGeometry(0.013, 0.015, arm.length(), 8), color: p.wood, pos: armA.clone().add(armB).multiplyScalar(0.5).toArray(), rot: [Math.atan2(arm.z, arm.y), 0, 0] },
      { geom: new THREE.CylinderGeometry(0.022, 0.022, 0.12, 12), color: p.cloth1, pos: H.toArray(), rot: [0, 0, Math.PI / 2] },
      ...[-1, 1].map(s => ({ geom: new THREE.SphereGeometry(0.025, 10, 8), color: p.gold, pos: [s * 0.065, H.y, H.z] })),
    ]);
  }
  // Fit the tiller to the player: a tall adult gets the handle a little higher, a small one a little lower. Only the
  // handle moves (the cannon, its muzzle and the castle stay put, so every player gets the same shots).
  fitHandle() {
    const lift = clamp(this.fitY || 0, LIFT_MIN, LIFT_MAX);
    if (Math.abs(lift - this.lift) < 0.005) return;
    this.lift = lift;
    this.H = HANDLE.clone().add(new V3(0, lift, 0));
    this.beta = Math.atan2(this.H.y, this.H.z);
    const old = this.barrelMesh.geometry;
    this.barrelMesh.geometry = this.barrelGeo(this.H);
    old.dispose();
  }

  // ------------------------------------------------------------------ the water, the island, the keep, the wall, the ship
  buildGrounds() {
    const k = this.kit, p = this.pal, L = this.L;
    // invisible catch walls down the lane and a net at the far end (balls never leave the booth)
    for (const s of [-1, 1]) k.colBox(0.1, 3, 10.2, [s * 2.0, 1.5, -5.3], null, 'cloth');
    k.colBox(4, 3.2, 0.1, [0, 1.6, -10.4], null, 'cloth');
    for (let i = 0; i <= 14; i++) k.box(0.008, 2.6, 0.008, [-1.95 + i * 3.9 / 14, 1.4, -10.35], p.cream, { ground: false, shade: 0 });
    for (let j = 0; j <= 8; j++) k.box(3.9, 0.008, 0.008, [0, 0.15 + j * 2.5 / 8, -10.35], p.cream, { ground: false, shade: 0 });
    for (const s of [-1, 1]) k.cyl(0.035, 0.04, 2.8, [s * 1.98, 1.4, -10.35], p.post, { seg: 8 });
    // the water (a moat, or the open sea for the ship), with a lip of stones
    const [w0, w1] = L.moat, wy = L.water || 0.16;
    k.box(3.9, 0.012, w0 - w1, [0, wy, (w0 + w1) / 2], p.blue, { shade: 0, ground: false });
    for (let i = 0; i < 9; i++) k.box(3.9, 0.004, 0.03, [0, wy + 0.008, w0 - (w0 - w1) * (i + 0.5) / 9], p.teal, { shade: 0, ground: false });
    for (let i = 0; i < 16; i++) k.sphere(0.07 + (i % 3) * 0.015, [-1.9 + i * 0.253, 0.12, w0 + 0.05], i % 2 ? p.cream : p.wood, { seg: 8, scale: [1.3, 0.6, 1] });
    this.waterY = wy;
    if (L.island) {
      const I = L.island, zc = (I.z0 + I.z1) / 2, d = I.z0 - I.z1;
      k.box(I.w, I.top - 0.1, d, [0, (I.top + 0.1) / 2, zc], p.green, { collide: true, mat: 'ground' });
      k.box(I.w + 0.08, 0.06, d + 0.08, [0, 0.13, zc], p.wood, {});
      for (let i = 0; i < 10; i++) k.sphere(0.05 + (i % 3) * 0.02, [-I.w / 2 + 0.1 + i * (I.w - 0.2) / 9, I.top + 0.01, I.z0 - 0.08], p.green, { seg: 8, scale: [1.4, 0.7, 1] });
    }
    if (L.keep) {
      const K = L.keep, top = L.island.top, y1 = top + K.h;
      k.box(K.w, K.h, K.w, [0, top + K.h / 2, K.z], p.white, { collide: true, mat: 'stone' });
      for (let i = 1; i < 5; i++) k.box(K.w + 0.006, 0.008, K.w + 0.006, [0, top + K.h * i / 5, K.z], p.cream, {});
      k.box(0.1, 0.16, 0.01, [0, top + K.h * 0.62, K.z + K.w / 2 + 0.004], p.dark, {});
      k.box(0.13, 0.2, 0.01, [0, top + 0.1, K.z + K.w / 2 + 0.004], p.wood, {});
      for (const sx of [-1, 1]) k.box(0.1, 0.1, 0.1, [sx * (K.w / 2 - 0.05), y1 + 0.05, K.z - K.w / 2 + 0.05], p.white, { collide: true, mat: 'stone' });
      k.cyl(0.075, 0.075, 0.04, [0, y1 + 0.02, K.z], p.red, { seg: 16, collide: true, mat: 'cloth' });
      this.keepTop = y1 + 0.04;
    }
    if (L.wall) {
      const W = L.wall;
      k.box(W.w, W.top - 0.1, 0.3, [0, (W.top + 0.1) / 2, W.z], p.white, { collide: true, mat: 'stone' });
      for (let i = 0; i < 6; i++) k.box(W.w + 0.006, 0.008, 0.306, [0, 0.1 + (W.top - 0.1) * (i + 1) / 7, W.z], p.cream, {});
      const n = 9;
      for (let i = 0; i < n; i++) if (i % 2 === 0) k.box(W.w / n, 0.12, 0.3, [-W.w / 2 + W.w / n * (i + 0.5), W.top + 0.06, W.z], p.white, { collide: true, mat: 'stone' });
      k.box(0.36, 0.5, 0.02, [0, 0.35, W.z + 0.155], p.wood, {});
      for (const s of [-1, 1]) k.box(0.05, 1.0, 0.05, [s * (W.w / 2 + 0.05), W.top + 0.4, W.z], p.post, {});
      k.stripes(0.36, 0.22, 0.006, 6, [0, W.top + 0.72, W.z + 0.03], [p.cloth1, p.cloth2]);
    }
    if (L.ship) this.buildShip(L.ship);
  }

  buildShip(S) {
    const p = this.pal;
    // ship frame: x along the ship (bow at -x), y up from the waterline-ish bottom, z across
    const parts = [
      { geom: new THREE.BoxGeometry(2.1, 0.42, 0.62), color: p.wood, pos: [0, 0.21, 0] },
      { geom: new THREE.BoxGeometry(2.12, 0.06, 0.64), color: p.trim, pos: [0, 0.39, 0] },
      { geom: new THREE.BoxGeometry(2.12, 0.05, 0.64), color: p.dark, pos: [0, 0.08, 0] },
      { geom: new THREE.ConeGeometry(0.31, 0.45, 4, 1), color: p.wood, pos: [-1.27, 0.21, 0], rot: [0, Math.PI / 4, Math.PI / 2], scale: [1, 1, 1] },
      { geom: new THREE.BoxGeometry(0.43, 0.26, 0.62), color: p.cloth1, pos: [0.835, 0.55, 0] },
      { geom: new THREE.BoxGeometry(0.45, 0.03, 0.64), color: p.gold, pos: [0.835, 0.68, 0] },
      { geom: new THREE.CylinderGeometry(0.035, 0.04, 1.45, 10), color: p.wood, pos: [-0.1, 0.42 + 0.72, 0] },
      { geom: new THREE.BoxGeometry(0.62, 0.012, 0.012), color: p.wood, pos: [-0.1, 1.42, 0.0] },
      { geom: new THREE.BoxGeometry(0.6, 0.5, 0.01), color: p.cloth2, pos: [-0.1, 1.12, 0.012] },
      ...[0, 1, 2].map(i => ({ geom: new THREE.BoxGeometry(0.6, 0.06, 0.012), color: p.cloth1, pos: [-0.1, 0.94 + i * 0.16, 0.014] })),
      { geom: new THREE.BoxGeometry(0.2, 0.1, 0.006), color: p.dark, pos: [-0.04, 1.86, 0], rot: [0, 0, 0] },
      ...[-0.6, -0.2, 0.2, 0.6].map(x => ({ geom: new THREE.CircleGeometry(0.035, 12), color: p.dark, pos: [x, 0.25, 0.312] })),
    ];
    const shapes = [
      { type: 'box', hx: 1.05, hy: 0.21, hz: 0.31, pos: new V3(0, 0.21, 0) },
      { type: 'box', hx: 0.215, hy: 0.13, hz: 0.31, pos: new V3(0.835, 0.55, 0) },
      { type: 'box', hx: 0.21, hy: 0.21, hz: 0.12, pos: new V3(-1.2, 0.21, 0) },
      { type: 'cyl', r: 0.04, hh: 0.72, pos: new V3(-0.1, 1.14, 0) },
      { type: 'box', hx: 0.3, hy: 0.25, hz: 0.01, pos: new V3(-0.1, 1.12, 0.012), mat: 'cloth' },
      // low rails along the deck edges so things on deck don't simply slide off as it rocks
      { type: 'box', hx: 0.65, hy: 0.025, hz: 0.01, pos: new V3(-0.2, 0.445, 0.305) },
      { type: 'box', hx: 0.65, hy: 0.025, hz: 0.01, pos: new V3(-0.2, 0.445, -0.305) },
    ];
    parts.push(...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(1.3, 0.05, 0.02), color: p.gold, pos: [-0.2, 0.445, s * 0.305] })));
    this.ship = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), [0, S.y, S.z], shapes, { kind: 'kinematic', mat: 'wood' });
    this.shipQ = new Q(); this.shipP = new V3(0, S.y, S.z);
  }
  // the ship's pose (booth-local) at physics time t
  shipPose(t, outP = new V3(), outQ = new Q()) {
    const S = this.L.ship, w = 2 * Math.PI / S.period;
    outP.set(0, S.y + S.heave * Math.sin(w * t), S.z);
    outQ.setFromEuler(new THREE.Euler(S.roll * Math.sin(w * t + 1.1), 0, S.pitch * Math.sin(w * 0.73 * t + 0.4)));
    return { p: outP, q: outQ };
  }

  // ------------------------------------------------------------------ castle pieces: physics bodies drawn as a few instanced meshes
  buildPieces() {
    const p = this.pal, L = this.L;
    const vmat = this.game.material(0, 'vertex');
    const unit = {
      box: merged([{ geom: new THREE.BoxGeometry(1, 1, 1), color: 0xffffff }]),
      drum: merged([{ geom: new THREE.CylinderGeometry(1, 1, 1, 16), color: 0xffffff }, { geom: new THREE.TorusGeometry(1.0, 0.04, 4, 16), color: 0xcfc6b8, pos: [0, 0.3, 0], rot: [Math.PI / 2, 0, 0] }, { geom: new THREE.TorusGeometry(1.0, 0.04, 4, 16), color: 0xcfc6b8, pos: [0, -0.3, 0], rot: [Math.PI / 2, 0, 0] }]),
    };
    this.pieces = [];
    const counts = {};
    for (const d of L.pieces) counts[d.kind] = (counts[d.kind] || 0) + 1;
    this.inst = {};
    for (const kind of ['box', 'drum']) if (counts[kind]) {
      const m = new THREE.InstancedMesh(unit[kind], vmat, counts[kind]); m.frustumCulled = false; this.root.add(m); this.inst[kind] = m; m.n = 0;
    }
    if (counts.roof) {
      const r = 0.155, h = 0.22;
      const g = merged([
        { geom: new THREE.ConeGeometry(r, h, 12), color: p.red },
        { geom: new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.025, 12, 1, true), color: p.gold, pos: [0, -h / 2 + 0.012, 0] },
        { geom: new THREE.CylinderGeometry(0.005, 0.005, 0.2, 5), color: p.dark, pos: [0, h / 2 + 0.08, 0] },
        { geom: new THREE.BoxGeometry(0.1, 0.06, 0.004), color: p.yellow, pos: [0.05, h / 2 + 0.15, 0] },
      ]);
      const m = new THREE.InstancedMesh(g, vmat, counts.roof); m.frustumCulled = false; this.root.add(m); this.inst.roof = m; m.n = 0;
    }
    for (const d of L.pieces) {
      let shapes, mesh = null, scale = new V3(1, 1, 1), geo = null;
      if (d.kind === 'box') { shapes = [{ type: 'box', hx: d.w / 2 - 0.002, hy: d.h / 2, hz: d.d / 2 - 0.002 }]; scale.set(d.w, d.h, d.d); }
      else if (d.kind === 'drum') { shapes = [{ type: 'cyl', r: d.r - 0.002, hh: d.h / 2 }]; scale.set(d.r, d.h, d.r); }
      else if (d.kind === 'roof') { const pts = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; pts.push(Math.cos(a) * d.r, -d.h / 2, Math.sin(a) * d.r); } pts.push(0, d.h / 2, 0); shapes = [{ type: 'hull', points: new Float32Array(pts) }]; }
      else if (d.kind === 'crown') {
        const parts = [{ geom: new THREE.CylinderGeometry(0.052, 0.048, 0.04, 16, 1, true), color: p.gold }, { geom: new THREE.CircleGeometry(0.048, 14), color: p.red, pos: [0, -0.018, 0], rot: [-Math.PI / 2, 0, 0] }];
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; parts.push({ geom: new THREE.ConeGeometry(0.014, 0.045, 5), color: p.gold, pos: [Math.cos(a) * 0.046, 0.04, Math.sin(a) * 0.046] }); parts.push({ geom: new THREE.SphereGeometry(0.009, 6, 5), color: i % 2 ? p.red : p.blue, pos: [Math.cos(a) * 0.052, 0, Math.sin(a) * 0.052] }); }
        const s = d.s || 1;
        geo = merged(parts).scale(s, s, s); shapes = [{ type: 'cyl', r: 0.05 * s, hh: 0.035 * s, pos: new V3(0, 0.005 * s, 0) }];
      } else if (d.kind === 'chest') {
        geo = merged([
          { geom: new THREE.BoxGeometry(d.w, d.h * 0.62, d.d), color: p.wood, pos: [0, -d.h * 0.19, 0] },
          { geom: new THREE.CylinderGeometry(d.d / 2, d.d / 2, d.w, 12, 1, false, 0, Math.PI), color: p.gold, pos: [0, d.h * 0.12, 0], rot: [0, 0, Math.PI / 2], scale: [1, 1, 0.75] },
          ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.02, d.h * 0.66, d.d + 0.006), color: p.gold, pos: [s * d.w * 0.32, -d.h * 0.17, 0] })),
          { geom: new THREE.BoxGeometry(0.03, 0.035, 0.008), color: p.yellow, pos: [0, -d.h * 0.02, d.d / 2 + 0.004] },
        ]);
        shapes = [{ type: 'box', hx: d.w / 2, hy: d.h / 2, hz: d.d / 2 }];
      }
      const home = this.homeWorld(d);
      let t;
      if (geo) {
        // the crown and the chest are ordinary moving things with their own mesh
        t = this.kit.thing(geo, vmat, [0, 0, 0], shapes, { mat: 'wood', mass: d.m, ccd: true, linDamp: 0.05, angDamp: 0.2 });
        Phys.place(t.body, home.p, home.q);
      } else {
        // blocks: a body with an invisible stand-in object; drawn by the instanced meshes
        const body = this.game.phys.body(home.p, home.q, shapes, { mat: 'wood', owner: this, mass: d.m, linDamp: 0.05, angDamp: 0.2 });
        const obj = new THREE.Object3D();
        this.game.phys.link(body, obj);
        t = new Thing(this.game, obj, body, this);
      }
      t.obj.position.copy(home.p); t.obj.quaternion.copy(home.q);
      Object.assign(t, { def: d, scale, home: { p: home.p.clone(), q: home.q.clone() } });
      if (this.inst[d.kind]) {
        const m = this.inst[d.kind]; t.im = m; t.idx = m.n++;
        if (d.kind !== 'roof') m.setColorAt(t.idx, new THREE.Color(p[d.color] ?? p.wood));
      }
      if (d.gold) this.gold = t;
      this.pieces.push(t);
    }
    this.targets.push(...this.pieces);
    this.drawPieces();
  }
  // a piece's home pose (world): on the island, or on the ship as it is now
  homeWorld(d, t = this.game.phys.time) {
    const l = new V3(...d.at);
    let q = this.rootQ.clone();
    if (this.L.ship) {
      const S = this.shipPose(t);
      l.applyQuaternion(S.q).add(S.p);
      q = q.multiply(S.q);
    }
    return { p: this.kit.toWorld(l), q };
  }
  drawPieces() {
    const m = new THREE.Matrix4(), w = new THREE.Matrix4();
    for (const t of this.pieces) {
      if (!t.im) continue;
      w.compose(t.obj.position, t.obj.quaternion, t.scale);
      t.im.setMatrixAt(t.idx, m.multiplyMatrices(this.inv, w));
    }
    for (const k in this.inst) this.inst[k].instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------ the bucket of balls
  makeItem(i) { return this.ball(BALL_R, BALL_M, this.pal.dark, { mat: 'metal', linDamp: 0, angDamp: 0.4, look: 'metal' }); }
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal;
    k.cyl(0.03, 0.035, 0.8, [0, 0.4, 0], p.post, { seg: 8 });
    k.lathe([[0, 0], [0.11, 0], [0.13, 0.16], [0.125, 0.165], [0.105, 0.01], [0, 0.01]], [0, 0.8, 0], p.wood, { seg: 18 });
    for (const y of [0.83, 0.93]) k.torus(0.12 + (y - 0.8) * 0.12, 0.008, [0, y, 0], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 20 });
    k.commit();
    return g;
  }
  slotPos(i, n) {
    const a = i / n * Math.PI * 2 + 0.4;
    return this.tray.localToWorld(new V3(Math.cos(a) * 0.055, 0.86 + BALL_R + (i % 2) * 0.03, Math.sin(a) * 0.055));
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.fitHandle();
    this.loadedBall = null; this.tiller = null; this.yank = null; this.recoil = 0; this.fireHand = null;
    this.yaw = this.tYaw = 0; this.pitch = this.tPitch = 0.3;
    this.downBefore = new Set(); this.overBefore = new Set(); this.towersDown = new Set();
    this.goldAtShot2 = false; this.hits = []; this.lastShot = -9; this.carry = !!this.L.ship;
    for (const b of this.items) { b._soft = false; b._wet = false; b.body.setLinearDamping(0); b.body.setAngularDamping(0.4); }
    for (const t of this.pieces) { t._soft = false; t._wet = false; t.body.setLinearDamping(0.05); t.body.setAngularDamping(0.2); }
    if (this.L.ship) this.placeShip(this.game.phys.time, true);
    this.poseCannon();
    this.drawPieces();
    this.detail = '';
  }

  // ------------------------------------------------------------------ aiming
  // the cannon's barrel pose (booth-local): where the muzzle is and where it points
  barrel(yaw = this.yaw, pitch = this.pitch) {
    const d = dirOf(yaw, pitch);
    return { dir: d, muzzle: PIVOT.clone().addScaledVector(d, MUZ - this.recoil * 0.06), q: aimQ(yaw, pitch) };
  }
  handleAt(yaw = this.yaw, pitch = this.pitch) { return this.H.clone().applyQuaternion(aimQ(yaw, pitch)).add(PIVOT); }
  toggleRest() { const s = -(this.side || 1); return PIVOT.clone().add(new V3(s * 0.13, -0.2 + Math.max(0, this.lift || 0), 0.05).applyAxisAngle(AY, -this.yaw)); }
  // from a hand position (booth-local) on the tiller to the angles it sets (raw: before the grab offset and the limits)
  anglesRaw(handL) {
    const w = handL.clone().sub(PIVOT).normalize();
    return { yaw: Math.atan2(-w.x, w.z), pitch: this.beta - Math.asin(clamp(w.y, -1, 1)) };
  }
  anglesFor(handL) { const a = this.anglesRaw(handL); return { yaw: clamp(a.yaw, -YAW_MAX, YAW_MAX), pitch: clamp(a.pitch, PITCH_MIN, PITCH_MAX) }; }
  poseCannon() {
    this.yokeG.rotation.set(0, -this.yaw, 0);
    this.barrelG.rotation.set(this.pitch, 0, 0);
    this.barrelG.position.set(0, 0, this.recoil * 0.06);
    // the lanyard: from the yoke's side to the toggle (or to the hand pulling it)
    const a = PIVOT.clone().add(new V3(-(this.side || 1) * 0.1, -0.04, 0.02).applyAxisAngle(AY, -this.yaw));
    let tgl = this.toggleRest();
    if (this.yank) tgl = this.kit.toLocal(this.yank.hand.holdPoint());
    const d = tgl.clone().sub(a), L = d.length();
    this.cordMesh.position.copy(a); this.cordMesh.quaternion.setFromUnitVectors(AY, d.clone().divideScalar(L || 1)); this.cordMesh.scale.set(1, L, 1);
    this.toggleMesh.position.copy(tgl); this.toggleMesh.rotation.set(0, -this.yaw, 0);
  }

  // ------------------------------------------------------------------ 120 Hz: the ship, softening things that land, carrying cargo
  step(dt) {
    if (this.L.ship) this.placeShip(this.game.phys.time + dt);
    if (this.state !== 'play' && this.state !== 'wrap') return;
    const y0 = this.root.position.y;
    for (const o of [...this.items.filter(i => i.state === 'flying'), ...this.pieces]) {
      const py = o.position.y - y0, pl = this.kit.toLocal(o.position);
      // into the water: a splash, and it sinks slowly
      if (!o._wet && pl.z < this.L.moat[0] && pl.z > this.L.moat[1] && py < this.waterY + 0.03 && !this.onIsland(pl) && !this.onShip(o)) {
        o._wet = true; o._soft = true; o.body.setLinearDamping(4); o.body.setAngularDamping(4);
        this.game.fx?.burst?.('splash', o.position.clone().setY(y0 + this.waterY + 0.02), null, o.kind === 'ball' ? 0.8 : 0.4);
        this.game.audio?.play('splash', { pos: o.position, strength: o.kind === 'ball' ? 0.6 : 0.3 });
      }
      // a ball rolling on the grass or the deck slows right down, and so does a piece that has fallen
      if (!o._soft && o.kind === 'ball' && py < 0.35 && pl.z < -1.2) { o._soft = true; o.body.setLinearDamping(2.2); o.body.setAngularDamping(2.2); }
      if (!o._soft && o.def && !this.carry && this.localOf(o).y < o.def.at[1] - 0.15) { o._soft = true; o.body.setLinearDamping(1.2); o.body.setAngularDamping(1.5); }
    }
    // the ship's cargo stays put on the rocking deck until a ball comes near
    if (this.carry) {
      const c = this.kit.toWorld([0, 0.6, this.L.ship.z]);
      for (const it of this.items) if (it.state === 'flying' && it.position.distanceTo(c) < 1.7) this.carry = false;
      if (this.carry) {
        const t1 = this.game.phys.time + dt, S = this.shipPose(t1), S0 = this.shipPose(this.game.phys.time);
        for (const t of this.pieces) {
          const l = new V3(...t.def.at), w1 = this.kit.toWorld(l.clone().applyQuaternion(S.q).add(S.p)), w0 = this.kit.toWorld(l.clone().applyQuaternion(S0.q).add(S0.p));
          const q = this.rootQ.clone().multiply(S.q), v = w1.clone().sub(w0).divideScalar(dt);
          t.body.setTranslation({ x: w0.x, y: w0.y, z: w0.z }, true);
          t.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
          t.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
          t.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        }
      }
    }
  }
  placeShip(t, teleport = false) {
    const S = this.shipPose(t), w = this.kit.toWorld(S.p), q = this.rootQ.clone().multiply(S.q), b = this.ship.body;
    b.wakeUp();
    if (teleport) { b.setTranslation({ x: w.x, y: w.y, z: w.z }, true); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); }
    else { b.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z }); b.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w }); }
  }
  onIsland(pl) { const I = this.L.island; return I && pl.z < I.z0 && pl.z > I.z1 && Math.abs(pl.x) < I.w / 2; }
  onShip(o) { if (!this.L.ship) return false; const l = this.shipLocal(o.position); return Math.abs(l.x) < 1.3 && Math.abs(l.z) < 0.34 && l.y > 0.05; }
  shipLocal(world) { const S = this.shipPose(this.game.phys.time); return this.kit.toLocal(world).sub(S.p).applyQuaternion(S.q.clone().invert()); }

  // ------------------------------------------------------------------ per frame: loading, the tiller, the lanyard, firing
  tick(dt) {
    if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 3.2);
    const hands = this.game.input.hands, play = this.state === 'play';
    const { muzzle, dir } = this.barrel(), mouthW = this.kit.toWorld(muzzle.clone().addScaledVector(dir, 0.02));
    // a ball brought to (or dropped into) the muzzle rolls in
    if (play && !this.loadedBall) for (const b of this.items) {
      if (!(b.state === 'held' || (b.state === 'flying' && !b.counted))) continue;
      if (b.position.distanceTo(mouthW) > LOAD_R) continue;
      if (b.hand) { b.hand.pulse(0.5, 40); b.hand.held = null; b.hand.holdBtn = null; b.hand = null; }
      b.state = 'loaded'; b.body.setBodyType(1, true); b._groups(GROUP_HELD);
      this.loadedBall = b; this.loadT = 0;
      this.game.audio?.play('thunk', { pos: mouthW, strength: 0.6 });
      this.later(0.22, () => this.game.audio?.play('wood', { pos: mouthW, strength: 0.4 }));
      this.log.push({ ev: 'load', t: this.turnTime });
      break;
    }
    // a ball thrown by hand past the counter doesn't count: it comes back to the bucket
    for (const b of this.items) if (b.state === 'flying' && !b.counted && this.kit.toLocal(b.position).z < -1.6) {
      this.toTray(b); this.game.audio?.play('nope'); this.game.fx?.say?.('Cannonballs go in the cannon!', this.kit.toWorld([0, 1.6, -1.2]));
    }
    // grabbing the tiller or the lanyard (an empty hand squeezing next to it)
    const handleW = this.kit.toWorld(this.handleAt()), toggleW = this.kit.toWorld(this.toggleRest());
    for (const h of hands) {
      if (!h.connected || h.held || !play) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || this.tiller?.hand === h || this.yank?.hand === h) continue;
      const hp = h.holdPoint();
      if (!this.tiller && hp.distanceTo(handleW) < GRAB_TILLER) {
        // the cannon keeps the angle it has when you take the handle (no jump when your hand is a little off the grip);
        // from then on it turns by exactly as much as your hand turns the tiller
        const a = this.anglesRaw(this.kit.toLocal(hp));
        this.tiller = { hand: h, btn, dy: a.yaw - this.yaw, dp: a.pitch - this.pitch };
        h.pulse(0.35, 25); this.game.audio?.play('pick', { pos: handleW });
      }
      else if (!this.yank && hp.distanceTo(toggleW) < 0.1) { this.yank = { hand: h, btn, from: hp.clone(), fired: false }; h.pulse(0.3, 20); }
    }
    if (this.tiller) {
      const h = this.tiller.hand;
      if (h.up(this.tiller.btn) || !h.connected || h.held || !play) this.tiller = null;
      else {
        const a = this.anglesRaw(this.kit.toLocal(h.holdPoint()));
        this.tYaw = clamp(a.yaw - this.tiller.dy, -YAW_MAX, YAW_MAX); this.tPitch = clamp(a.pitch - this.tiller.dp, PITCH_MIN, PITCH_MAX);
        // the other button on the tiller hand fires
        if (h.down(this.tiller.btn === 'grip' ? 'trigger' : 'grip')) this.fireHand = h;
      }
    }
    if (this.yank) {
      const h = this.yank.hand;
      if (h.up(this.yank.btn) || !h.connected || !play) this.yank = null;
      else if (!this.yank.fired && h.holdPoint().distanceTo(toggleW) > YANK) { this.yank.fired = true; this.fireHand = h; }
    }
    // the cannon follows the hand smoothly (heavy, well-greased)
    const k = 1 - Math.exp(-dt * 14);
    const prevY = this.yaw, prevP = this.pitch;
    this.yaw += (this.tYaw - this.yaw) * k; this.pitch += (this.tPitch - this.pitch) * k;
    if (this.tiller && Math.abs(this.yaw - prevY) + Math.abs(this.pitch - prevP) > 0.004 && Math.floor(this.turnTime * 12) !== this._tickT) { this._tickT = Math.floor(this.turnTime * 12); this.tiller.hand.pulse(0.06, 8); }
    this.poseCannon();
    // fire after this frame's aim is set, so the ball leaves along exactly the barrel you see
    if (this.fireHand) { const fh = this.fireHand; this.fireHand = null; if (play) this.fire(fh); }
    // the loaded ball rolls down the bore to the breech
    if (this.loadedBall) {
      this.loadT = Math.min(1, (this.loadT || 0) + dt / 0.25);
      const { muzzle: m2, dir: d2 } = this.barrel(), seat = PIVOT.clone().addScaledVector(d2, 0.02);
      const pl = m2.clone().lerp(seat, this.loadT * this.loadT), w = this.kit.toWorld(pl);
      this.loadedBall.body.setTranslation({ x: w.x, y: w.y, z: w.z }, true); this.loadedBall.obj.position.copy(w);
    }
  }
  idleTick(dt) { if (this.recoil > 0) this.recoil = Math.max(0, this.recoil - dt * 3.2); this.poseCannon(); }
  afterPhysics() { super.afterPhysics(); this.drawPieces(); }

  fire(h) {
    const { muzzle, dir } = this.barrel();
    const mw = this.kit.toWorld(muzzle);
    if (!this.loadedBall || this.loadT < 0.6) {
      this.game.audio?.play('tick', { pos: mw, strength: 0.3 }); h.pulse(0.1, 15);
      if (!this.loadedBall && this.turnTime - (this._hint || -9) > 2) { this._hint = this.turnTime; this.game.fx?.say?.('Load a ball first: bring it to the muzzle', this.kit.toWorld(muzzle.clone().add(new V3(0, 0.3, 0)))); }
      return;
    }
    const b = this.loadedBall; this.loadedBall = null;
    const dW = dir.clone().applyQuaternion(this.rootQ);
    let v = dW.clone().multiplyScalar(V_BALL);
    const lvl = this.player?.settings?.assist || 'off';
    if (lvl !== 'off') v = assist(mw, v, this.aimTargets(), lvl);
    this.launch(b, mw.clone().addScaledVector(dW, BALL_R + 0.01), v);
    b._soft = false; b._wet = false; b.body.setLinearDamping(0); b.body.setAngularDamping(0.4);
    this.recoil = 1; this.lastShot = this.turnTime;
    if (this.used === 2) this.goldAtShot2 = !!this.gold && this.goldOff();   // the crown fell to ball 1, judged late
    this.game.audio?.play('pop', { pos: mw, strength: 1 });
    this.game.audio?.play('thunk', { pos: mw, strength: 0.7 });
    this.game.fx?.burst?.('dust', mw, this.pal.white, 1.4);
    this.game.fx?.burst?.('sparkle', this.kit.toWorld(PIVOT.clone().add(new V3(0, 0.08, 0))), this.pal.gold, 0.3);
    h.pulse(0.95, 110);
    if (this.tiller && this.tiller.hand !== h) this.tiller.hand.pulse(0.9, 110);
  }

  // ------------------------------------------------------------------ judging
  // knocked = moved off its place or tipped over (measured on the ship's deck for the ship)
  localOf(t) { return this.L.ship ? this.shipLocal(t.position) : this.kit.toLocal(t.position); }
  tilt(t) {
    let q = t.quaternion.clone();
    if (this.L.ship) q = this.rootQ.clone().multiply(this.shipPose(this.game.phys.time).q).invert().multiply(q);
    else q = this.invQ.clone().multiply(q);
    return new V3(0, 1, 0).applyQuaternion(q).angleTo(AY) * 180 / Math.PI;
  }
  isDown(t) { const l = this.localOf(t); return l.distanceTo(new V3(...t.def.at)) > MOVED || this.tilt(t) > TIPPED; }
  // the gold piece counts only when it comes right off: the crown off the keep's top, the chest off the captain's deck
  goldOff() {
    const l = this.localOf(this.gold);
    if (this.L.ship) return l.y < 0.62 || this.isOver(this.gold);
    const K = this.L.keep;
    return l.y < this.keepTop - 0.04 || Math.abs(l.x) > K.w / 2 + 0.02 || Math.abs(l.z - K.z) > K.w / 2 + 0.02;
  }
  isOver(t) { const l = this.localOf(t); return Math.abs(l.x) > 1.12 || Math.abs(l.z) > 0.36 || l.y < 0.3; }
  busy() {
    if (this.turnTime - this.lastShot > 5.5) return false;      // something rocking on the deck for ages doesn't hold the turn
    if (!this.L.ship) return this.pieces.some(t => t.moving());
    if (this.carry) return false;
    return this.pieces.some(t => !t.body.isSleeping() && (t.speed() > 0.15 || t.spinRate() > 1.0));   // riding the gentle swell is slower than this
  }

  afterThrow(item, n) {
    if (item.kind !== 'ball') return;
    let pts = 0, knocked = 0, over = 0;
    const at = this.kit.toWorld([0, 1.6, this.L.ship ? this.L.ship.z : (this.L.keep?.z ?? -7) + 0.4]);
    for (const t of this.pieces) {
      if (t === this.gold) continue;
      if (!this.downBefore.has(t) && this.isDown(t)) { this.downBefore.add(t); pts += t.def.pts; knocked++; }
      if (this.L.overboard && !this.overBefore.has(t) && this.isOver(t)) { this.overBefore.add(t); pts += this.L.overboard; over++; }
    }
    if (this.L.towerBonus) for (const ti of [0, 1]) {
      const tw = this.pieces.filter(t => t.def.tower === ti);
      if (tw.length && !this.towersDown.has(ti) && tw.every(t => this.downBefore.has(t))) { this.towersDown.add(ti); pts += this.L.towerBonus; this.game.fx?.say?.('A whole tower!', at); }
    }
    let goldNow = false;
    if (this.gold && !this.downBefore.has(this.gold) && this.goldOff()) { this.downBefore.add(this.gold); goldNow = true; }
    if (goldNow) {
      const gp = this.gold.position.clone().add(new V3(0, 0.3, 0));
      if (n === 1 && (this.used === 1 || this.goldAtShot2)) { this.makeAce(gp); this.game.fx?.burst?.('confetti', gp, this.pal.gold); this.game.audio?.play('cheer', { pos: gp }); }
      else { pts += 10; this.hits.push(this.L.ship ? 'chest' : 'crown'); }
    }
    if (pts > 0) this.award(pts, over ? `${knocked} knocked, ${over} overboard!` : knocked ? `${knocked} knocked` : this.L.ship ? 'treasure!' : 'the crown!', at);
    else if (!this.ace) this.game.fx?.say?.(['Splash! Try a little higher.', 'Close! Nudge the handle.', 'Watch where it lands, then correct.'][n % 3], this.kit.toWorld([0, 1.5, -2.5]));
    const all = this.pieces.filter(t => t !== this.gold).length;
    this.detail = `${this.downBefore.size - (this.downBefore.has(this.gold) ? 1 : 0)} of ${all} pieces${this.downBefore.has(this.gold) ? (this.L.ship ? ', chest' : ', crown') : ''}`;
    if (this.ace || this.downBefore.size === this.pieces.length) this.clear();
  }
  aimTargets() {
    const up = this.pieces.filter(t => !this.downBefore?.has(t));
    return (up.length ? up : this.pieces).map(t => t.position.clone());
  }
  finish() { this.tiller = null; this.yank = null; if (this.loadedBall) { this.toTray(this.loadedBall); this.loadedBall = null; } super.finish(); }
  // a loaded ball is in the cannon, not in your hand (and the tiller hand can't pick things up by pointing)
  grabbable(it, h) { return it.state === 'loaded' ? false : super.grabbable(it, h); }
  pointedItem(h) {
    const hp = h.holdPoint();
    if (this.tiller?.hand === h || this.yank?.hand === h) return null;
    if (hp.distanceTo(this.kit.toWorld(this.handleAt())) < 0.2 || hp.distanceTo(this.kit.toWorld(this.toggleRest())) < 0.15) return null;
    return super.pointedItem(h);
  }

  // ------------------------------------------------------------------ a scripted gunner, one hand through the driver
  // Takes a ball from the bucket, brings it to the muzzle (it rolls in), takes the tiller, moves it to the angle that
  // lands on what it is aiming at, lets the cannon settle, pulls the trigger, lets go and watches. Aim errors (left/right
  // and up/down) shrink with skill. The first ball goes at the crown (or the chest); later ones at the standing piece
  // that pays most, low on it.
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd), side = this.side === -1 ? 'left' : 'right', h = d.hand(side);
    // the first ball's elevation is mostly a guess; each later ball is corrected from where the last one landed
    // (pitch error x `learn` per ball). Left/right is easy to see, so that error is small from the start.
    const P = { yaw: bySkill(skill, [0.04, 0.02, 0.008]), pitch: bySkill(skill, [0.09, 0.045, 0.02]), learn: bySkill(skill, [0.8, 0.62, 0.45]), settle: bySkill(skill, [0.6, 0.45, 0.4]) };
    const handTo = l => this.kit.toWorld(l).sub(h.holdOffset.clone().applyQuaternion(h.quat));
    while (alive() && this.used < this.info.items) {
      if (!this.loadedBall) {
        const ball = this.items.find(b => b.state === 'rest');
        if (!ball) { await d.wait(side, 0.2); continue; }
        await d.grab(side, ball, null);
        const { muzzle, dir } = this.barrel();
        await d.move(side, handTo(muzzle.clone().addScaledVector(dir, 0.05).add(new V3(0, 0.03, 0))), 0.45);
        await d.wait(side, 0.1);
        await d.set(side, 'grip', 0);
        if (!this.loadedBall) { await d.wait(side, 0.3); continue; }
        await d.wait(side, 0.25);
      }
      // the target and the angles for it, with this shot's error
      const tgt = this.botTarget(skill, rnd);
      const sol = this.solve(tgt.p, tgt.high) || this.solve(tgt.p, !tgt.high);
      if (!sol) { await d.wait(side, 0.2); continue; }
      const lk = P.learn ** this.used;
      const yaw = clamp(sol.yaw + g() * P.yaw * (0.5 + 0.5 * lk), -YAW_MAX, YAW_MAX), pitch = clamp(sol.pitch + g() * P.pitch * lk, PITCH_MIN, PITCH_MAX);
      await d.move(side, handTo(this.handleAt()), 0.35);
      await d.set(side, 'grip', 1);
      await d.wait(side, 0.05);
      if (!this.tiller) { await d.set(side, 'grip', 0); continue; }
      await d.move(side, handTo(this.handleAt(yaw, pitch)), 0.55);
      await d.wait(side, P.settle);
      await d.set(side, 'trigger', 1);
      await d.wait(side, 0.06);
      await d.set(side, 'trigger', 0);
      await d.set(side, 'grip', 0);
      await d.move(side, this.kit.toWorld([0.3 * (this.side || 1), 1.15, STAND - 0.05]), 0.3);
      await this.botWaitSettled(d, 7);
    }
  }
  // what to aim at (booth-local point) and whether to lob it
  botTarget(skill, rnd) {
    const L = this.L, first = this.used === 0;
    if (first && this.gold && !this.downBefore.has(this.gold)) {
      const l = this.localOf(this.gold).add(new V3(0, 0.0, 0));
      return { p: this.L.ship ? this.kit.toLocal(this.gold.position) : l, high: !!L.wall };
    }
    const up = this.pieces.filter(t => t !== this.gold && !this.downBefore.has(t) && !this.isDown(t));
    if (!up.length) return { p: this.kit.toLocal(this.gold?.position || this.pieces[0].position), high: !!L.wall };
    // group by tower/stack (x position), pick the group worth most, aim at its lower-middle
    const groups = new Map();
    for (const t of up) { const key = Math.round(t.def.at[0] * 4); (groups.get(key) || groups.set(key, []).get(key)).push(t); }
    const list = [...groups.values()].map(gp => ({ gp, pts: gp.reduce((s, t) => s + t.def.pts, 0) })).sort((a, b) => b.pts - a.pts);
    // practised players go for the group worth most and hit it at the base (the whole tower drops); others pick any
    // standing group and aim at its middle
    const pick = list[skill > 0.75 || (skill > 0.5 && rnd() < 0.5) ? 0 : Math.floor(rnd() * list.length)].gp;
    const ls = pick.map(t => this.kit.toLocal(t.position)), ys = ls.map(l => l.y).sort((a, b) => a - b);
    const c = ls.reduce((s, l) => s.add(l), new V3()).multiplyScalar(1 / ls.length);
    const y = L.wall ? ys[ys.length - 1] - 0.05 : ys[0] + (ys[ys.length - 1] - ys[0]) * (skill > 0.75 && !L.ship ? 0.04 : 0.35);
    return { p: new V3(c.x, y, c.z), high: !!L.wall };
  }
  // yaw and pitch that land a shot on point T (booth-local), low arc or a lob
  solve(T, high = false) {
    const yaw = Math.atan2(T.x - PIVOT.x, -(T.z - PIVOT.z));
    let pitch = 0.3;
    for (let k = 0; k < 6; k++) {
      const m = PIVOT.clone().addScaledVector(dirOf(yaw, pitch), MUZ + BALL_R + 0.01);
      const v = velForSpeed(m, T, V_BALL, high);
      if (!v) return null;
      pitch = Math.asin(clamp(v.y / V_BALL, -1, 1));
    }
    if (pitch < PITCH_MIN - 0.02 || pitch > PITCH_MAX + 0.02 || Math.abs(yaw) > YAW_MAX + 0.02) return null;
    return { yaw, pitch };
  }
}

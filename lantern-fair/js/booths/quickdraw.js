// QUICKDRAW: a wild-west toy six-shooter waits in a holster at your hip. "Ready..." and then the bell: CLANG. Five tin
// cut-outs (cacti, bottles, stars, horseshoes, cowboy boots) flip up together. Draw (grab the gun out of the holster),
// shoot them all before they flip back down. Three rounds, each one quicker. The gun fires tiny rubber pellets that
// really fly (judged along their path, so a fast pellet never skips through a tin).
// Six shots in the cylinder for five tins, so one miss is free. Out of shots? Reload with a quick flick of the wrist
// (roll the gun hard, like spinning the cylinder), or press A / X on the gun hand, or just wait: it clicks full again
// by itself 1.5 s after the last shot. Every round starts with a full cylinder.
// Between rounds, put the gun back in its holster (let go of it near the holster, or anywhere: it finds its way back).
// Drawing before the bell costs that round's quick-draw bonus.
// Real-life trick: don't rush the first shot. Draw, bring the gun up into your line of sight, then squeeze; go along
// the row in one smooth sweep instead of jumping around, and keep both eyes open. Speed comes from not missing.
// Points: 4 a tin (15 tins), a QUICK DRAW bonus each round for a fast first hit (6 within 0.9 s of the bell, one less
// per 0.1 s after), and +5 for a CLEAN round (all five, no misses). 99 at most.
// ACE: win the SHOWDOWN. After the three rounds, holster once more: at the bell a small gold star badge pops up for
// 1.6 s and you get ONE shot. Hit it: ACE. (A "15 for 15, no misses" ACE was tried first: a 15-shot streak is all or
// nothing, so practised players aced nearly always or casual ones never; one hard shot sits in the ACE bands.)
// Layouts: SALOON ROW (one row on a rail in front of the saloon); TWO LEVELS (a high rail and a low
// fence; each round flips a different five of the eight); MOVING WAGON (the tins ride a wagon rolling slowly across,
// a different way each round; the badge rides it too).
// Bots (tests/sim.mjs): practised shooters flick to reload and re-holster neatly, casual ones press A, young kids wait
// for the auto reload and just let go of the gun.
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { Booth } from './base.js';
import { assist } from '../core/throw.js';

const V_SHOT = 26, DRAG = 0.01, G = 9.81, PR = 0.006;     // rubber pellet: speed (m/s), drag (1/m), radius
const ZERO_D = 3.5;                                      // the barrel is zeroed here (m)
const POOL = 10, LIFE = 0.7;
// Held like a real pistol: the barrel points exactly along the controller's pointing ray (the line Quest draws from the
// front of the controller, the way people point). The grip pose is tipped up along the handle, so a fixed pitch from it
// (the old -0.3 rad) never quite matched. Off the headset (tests, desktop) the grip is the pointing ray.
const aimRel = (game, h, out = new Q()) => game.input.mode === 'xr' && h?.connected ? out.copy(h.quat).invert().multiply(h.aimQuat).normalize() : out.identity();
const MUZZLE = new V3(0, 0.045, -0.19);                  // in the gun's own frame (barrel along -z)
const SHOTS = 6, AUTO_RELOAD = 1.5, RELOAD_T = 0.3, FLICK = 11;   // cylinder, auto reload (s), reload time, flick roll (rad/s)
const ROUNDS = 3, HOLSTER_WAIT = 3.5, HOLSTER_R = 0.3, BETWEEN = 0.9;
const READY = [1.5, 2.0, 1.3, 1.8];                      // "Ready..." to the bell, the same for everyone (the last: the showdown)
const BADGE_R = 0.05, SHOW_W = 1.6;                      // the showdown's gold badge: hit radius, how long it stays up (s)
const PTS = 4, CLEAN = 5;
const DRAW_FAST = 0.9, DRAW_STEP = 0.1, DRAW_MAX = 6;  // quick-draw bonus: 6 for a first hit within 0.9 s of the bell, 1 less per 0.1 s after
const UP_RATE = 9, DOWN_HIT = 7, DOWN_LATE = 4;          // flip speeds (1/s)
const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0), AZ = new V3(0, 0, 1);
const lookQ = (dir, up = AY) => {
  const z = dir.clone().normalize().negate();
  let x = new V3().crossVectors(up, z); if (x.lengthSq() < 1e-8) x = new V3(1, 0, 0); x.normalize();
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V3().crossVectors(z, x), z));
};
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const ZERO = (() => { let v = V_SHOT, y = 0, vy = 0, x = 0; const dt = 1 / 240; while (x < ZERO_D) { const k = Math.max(0, 1 - DRAG * v * dt); v *= k; vy = vy * k - G * dt; x += v * dt; y += vy * dt; } return Math.atan2(-y, ZERO_D); })();
const KINDS = ['cactus', 'bottle', 'star', 'shoe', 'boot'];

// Layouts. slots: where tins stand (x, y = centre, z); rounds: which slots flip up each round; win: how long they stay
// up each round (s); r: a tin's hit radius; badge: where the showdown's gold badge pops up. wagon: the cart's run (centre
// z, speed per round and the showdown, start offset).
const LAYOUTS = [
  { name: 'Saloon Row', r: 0.12, win: [5.8, 4.4, 3.5], badge: { y: 1.78, z: -3.7 },
    slots: [-0.92, -0.46, 0, 0.46, 0.92].map(x => ({ x, y: 1.3, z: -2.8 })), rounds: [[0, 1, 2, 3, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4]] },
  { name: 'Two Levels', r: 0.12, win: [6.6, 5.2, 4.0], badge: { y: 1.52, z: -3.75 },
    slots: [...[-0.78, -0.26, 0.26, 0.78].map(x => ({ x, y: 1.95, z: -3.6 })), ...[-0.78, -0.26, 0.26, 0.78].map(x => ({ x, y: 1.08, z: -2.7 }))],
    rounds: [[0, 2, 4, 5, 7], [1, 3, 4, 6, 7], [0, 1, 3, 5, 6]] },
  { name: 'Moving Wagon', r: 0.12, win: [6.0, 4.6, 3.7], badge: { y: 1.74, z: -3.3 },
    slots: [-0.6, -0.3, 0, 0.3, 0.6].map(x => ({ x, y: 1.32, z: -3.2, wagon: true })), rounds: [[0, 1, 2, 3, 4], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4]],
    wagon: { z: -3.2, v: [0.22, 0.28, 0.34, 0.3], dir: [1, -1, 1, -1], x0: 0.55 } },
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
// a flat painted cloud of overlapping puffs
function cloud(k, p, x, y, z, s = 1, seed = 0) {
  for (let i = 0; i < 4; i++) k.sphere((0.22 - Math.abs(i - 1.5) * 0.05) * s, [x + (i - 1.5) * 0.2 * s, y + (i % 2) * 0.05 * s, z], tint(p.white, i + seed, 0.03), { scale: [1, 0.72, 0.35], seg: 10, ground: false, shade: 0 });
}
// any hit: a little sparkle where it happened (on top of the base's popup, chime and buzz)
function hitSpark(booth, pos, color) { if (pos) booth.game.fx?.burst?.('sparkle', pos, color ?? booth.pal.bulb2, 0.6); }

export default class Quickdraw extends Booth {
  static info = {
    id: 'quickdraw', name: 'Quickdraw', icon: 'target',
    how: 'Wait for the bell, draw, shoot the tins before they flip back. Then the showdown.', ace: 'Win the showdown: one shot at the gold badge',
    items: 15, shell: { w: 3.6, d: 5 }, wrap: 1.0,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  // ------------------------------------------------------------------ build
  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    // a strip of desert sand, a painted saloon front behind it all, cacti and a bell on a post
    k.box(3.4, 0.02, 4.4, [0, 0.11, -2.7], p.sand ?? p.cream, { shade: 0.05 });
    this.buildSaloon();
    for (const [x, z, h] of [[-1.45, -4.2, 0.9], [1.4, -4.4, 1.1], [1.5, -2.2, 0.6]]) this.cactus(x, z, h);
    this.bellAt = new V3(-1.35, 2.15, -2.6);
    k.cyl(0.035, 0.04, 2.3, [-1.35, 1.15, -2.6], p.post, { seg: 8 });
    k.box(0.36, 0.04, 0.05, [-1.22, 2.3, -2.6], p.post, {});
    this.bell = new THREE.Mesh(merged([
      { geom: new THREE.LatheGeometry([[0.01, 0.08], [0.05, 0.07], [0.07, 0.02], [0.085, -0.05], [0.1, -0.07]].map(([a, b]) => new THREE.Vector2(a, b)), 16), color: p.gold },
      { geom: new THREE.SphereGeometry(0.02, 8, 6), color: p.metal, pos: [0, -0.07, 0] },
      { geom: new THREE.CylinderGeometry(0.006, 0.006, 0.08, 6), color: p.metal, pos: [0, 0.12, 0] },
    ]), this.game.material(0, 'vertex'));
    this.bell.position.set(-1.12, 2.18, -2.6); this.root.add(this.bell);
    // the tins
    this.tg = L.slots.map((s, i) => ({ ...s, i, r: L.r, kind: KINDS[i % KINDS.length], k: 0, want: 0, up: false, hit: false, wob: 0, c: new V3(s.x, s.y, s.z) }));
    const bi = this.tg.length;
    this.tg.push({ x: 0, y: L.badge.y, z: L.badge.z, wagon: !!L.wagon, i: bi, r: BADGE_R, kind: 'badge', badge: true, k: 0, want: 0, up: false, hit: false, wob: 0, c: new V3(0, L.badge.y, L.badge.z) });
    this.sets = [...L.rounds, [bi]]; this.wins = [...L.win, SHOW_W];
    if (L.wagon) this.buildWagon(L.wagon); else this.buildRails();
    this.makeTins();
    // pellets: flown by the booth, drawn as one instanced mesh
    this.pel = Array.from({ length: POOL }, () => ({ on: false, p: new V3(), v: new V3(), age: 0, round: 0 }));
    this.pelMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(PR, 8, 6), this.game.material(p.red, 'gloss'), POOL);
    this.pelMesh.frustumCulled = false;
    this.root.add(this.pelMesh);
    this.items.push(this.makeGun());
    this.gun.index = 0;
    this.onStep(dt => this.step(dt));
    this.shots = SHOTS; this.reloadT = 0; this.kick = 0; this.heldT = 0; this.bellSwing = 0; this.spinCyl = 0;
    this.phase = 'idle'; this.round = 0;
    this.step(0);
    this.dress();
  }

  // ---- the look (static, no colliders): a marquee gate, a porch on the saloon (posts, a striped roof, a hitching rail,
  // barrels, a sheriff's star on the sign), two more painted false fronts either side, and behind the town a frontier
  // skyline: a water tower, a windmill and layered mesa flats in sand and red
  dress() {
    const k = this.kit, p = this.pal, z = -4.7, sand = p.sand ?? p.cream;
    marqueeGate(k, p, { w: 3.2, z: -1.3, h: 2.4, rise: 0.26, seed: 31 });
    counterTrim(k, p, 3.6, 31);
    // the porch
    for (const x of [-1.55, -0.45, 0.45, 1.55]) { k.cyl(0.035, 0.04, 2.2, [x, 1.2, z + 0.45], tint(p.wood, x * 4, 0.08), { seg: 8 }); k.box(0.1, 0.06, 0.1, [x, 0.13, z + 0.45], p.trim); }
    for (let i = 0; i < 8; i++) k.box(3.3 / 8 * 1.01, 0.03, 0.55, [-1.65 + 3.3 / 8 * (i + 0.5), 2.33, z + 0.25], i % 2 ? p.cloth1 : p.cloth2, { rot: [0.22, 0, 0], ground: false });
    for (let i = 0; i < 16; i++) k.cyl(0.055, 0.055, 0.012, [-1.65 + 3.3 / 16 * (i + 0.5), 2.27, z + 0.53], (i >> 1) % 2 ? p.cloth1 : p.cloth2, { rot: [Math.PI / 2, 0, 0], seg: 10, ground: false });
    for (let i = 0; i < 12; i++) k.sphere(0.017, [-1.6 + i * 0.29, 2.2, z + 0.54], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    k.box(1.0, 0.04, 0.04, [-1.0, 0.75, z + 0.65], p.wood); for (const x of [-1.45, -0.55]) k.box(0.05, 0.62, 0.05, [x, 0.43, z + 0.65], p.wood);
    for (const [x, zz] of [[0.95, z + 0.55], [1.2, z + 0.62]]) { k.cyl(0.13, 0.13, 0.36, [x, 0.3, zz], tint(p.wood, x * 9, 0.1), { seg: 12 }); for (const y of [0.17, 0.43]) k.cyl(0.135, 0.135, 0.025, [x, y, zz], p.metal, { seg: 12 }); }
    // the sheriff's star on the sign
    k.cyl(0.14, 0.14, 0.02, [0, 2.75, z + 0.07], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20 });
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; k.box(0.05, 0.13, 0.012, [Math.sin(a) * 0.13, 2.75 + Math.cos(a) * 0.13, z + 0.08], p.gold, { rot: [0, 0, -a] }); k.sphere(0.016, [Math.sin(a) * 0.2, 2.75 + Math.cos(a) * 0.2, z + 0.085], p.yellow, { seg: 6 }); }
    k.cyl(0.07, 0.07, 0.024, [0, 2.75, z + 0.08], p.red, { rot: [Math.PI / 2, 0, 0], seg: 16 });
    // two more false fronts, set back a little and stepped
    for (const s of [-1, 1]) {
      const x = s * 1.95, fz = z - 0.35, h = s > 0 ? 2.7 : 2.4;
      k.box(0.8, h, 0.05, [x, h / 2 + 0.1, fz], tint(s > 0 ? p.cloth1 : p.teal, s, 0.05).lerp(new THREE.Color(p.wood), 0.45));
      for (let j = 0; j < 3; j++) k.box(0.8 - j * 0.2, 0.12, 0.06, [x, h + 0.16 + j * 0.12, fz], j % 2 ? p.cream : p.trim);
      k.box(0.26, 0.4, 0.02, [x - s * 0.14, 1.65, fz + 0.03], p.dark); k.box(0.3, 0.03, 0.03, [x - s * 0.14, 1.86, fz + 0.04], p.white);
      k.box(0.24, 0.7, 0.02, [x + s * 0.17, 0.45, fz + 0.03], p.dark);
      k.sphere(0.025, [x, h + 0.5, fz + 0.03], p.bulb2, { glow: true, seg: 8 });
    }
    // the skyline behind the town: a water tower, a windmill, mesa flats
    const tx = -1.2, tz = z - 0.9;
    for (const dx of [-0.25, 0.25]) for (const dz of [-0.2, 0.2]) k.box(0.05, 3.0, 0.05, [tx + dx, 1.5, tz + dz], p.wood);
    k.cyl(0.42, 0.42, 0.75, [tx, 3.4, tz], tint(p.wood, 3, 0.1), { seg: 16 });
    for (const y of [3.1, 3.4, 3.7]) k.cyl(0.425, 0.425, 0.03, [tx, y, tz], p.metal, { seg: 16 });
    k.cone(0.48, 0.32, [tx, 3.94, tz], p.trim, { seg: 16 });
    const wx = 1.25, wz = z - 0.8;
    k.cyl(0.03, 0.06, 3.6, [wx, 1.8, wz], p.metal, { seg: 6 });
    k.cyl(0.05, 0.05, 0.12, [wx, 3.6, wz + 0.04], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 8 });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.box(0.06, 0.34, 0.01, [wx + Math.sin(a) * 0.22, 3.6 + Math.cos(a) * 0.22, wz + 0.1], tint(p.cream, i, 0.06), { rot: [0, 0, -a], ground: false }); }
    k.box(0.4, 0.14, 0.01, [wx + 0.3, 3.6, wz - 0.1], p.cloth1, { ground: false });
    const strata = [sand, p.red, p.accent, sand, p.red];
    for (let i = 0; i < 9; i++) {
      const x = -2.2 + i * 0.55, h = 3.4 + Math.sin(i * 1.9) * 0.35 + (i % 3) * 0.18 - (Math.abs(x) < 1.2 ? 0.3 : 0);
      for (let j = 0; j < 4; j++) k.box(0.58, h / 4, 0.3, [x, h / 8 + j * h / 4, z - 1.6 - (i % 2) * 0.15], tint(strata[(i + j) % 5], i + j, 0.05).lerp(new THREE.Color(sand), 0.3), { shade: 0.08 });
    }
    cloud(k, p, 0.2, 4.2, z - 1.9, 1.1, 3);
  }

  award(points, label, pos) { super.award(points, label, pos); if (label) hitSpark(this, pos, this.pal.gold); }
  cactus(x, z, h) {
    const k = this.kit, c = this.pal.green;
    k.cyl(0.07, 0.08, h, [x, 0.12 + h / 2, z], c, { seg: 10 }); k.sphere(0.07, [x, 0.12 + h, z], c, { seg: 10 });
    for (const s of [-1, 1]) {
      const ay = 0.12 + h * (s < 0 ? 0.45 : 0.6), ah = h * 0.35;
      k.cyl(0.045, 0.045, 0.16, [x + s * 0.1, ay, z], c, { rot: [0, 0, Math.PI / 2], seg: 8 });
      k.cyl(0.045, 0.045, ah, [x + s * 0.18, ay + ah / 2, z], c, { seg: 8 }); k.sphere(0.045, [x + s * 0.18, ay + ah, z], c, { seg: 8 });
    }
  }
  // a flat painted saloon front with swinging doors, a porch roof and a sign board (all original)
  buildSaloon() {
    const k = this.kit, p = this.pal, z = -4.7;
    k.box(3.3, 2.5, 0.06, [0, 1.25 + 0.1, z], p.wood, { collide: true, mat: 'wood' });
    for (let i = 0; i < 11; i++) k.box(0.012, 2.5, 0.065, [-1.5 + i * 0.3, 1.35, z + 0.002], p.dark, {});
    k.box(1.9, 0.5, 0.05, [0, 2.75, z + 0.03], p.trim, {});
    k.box(1.7, 0.36, 0.055, [0, 2.75, z + 0.035], p.cream, {});
    for (const s of [-1, 1]) {
      k.box(0.55, 0.6, 0.05, [s * 1.05, 1.75, z + 0.04], p.dark, {});
      k.box(0.6, 0.04, 0.06, [s * 1.05, 2.07, z + 0.05], p.white, {}); k.box(0.6, 0.04, 0.06, [s * 1.05, 1.43, z + 0.05], p.white, {});
      k.box(0.24, 0.5, 0.03, [s * 0.15, 0.95, z + 0.06], p.red, {});
      for (let i = 0; i < 3; i++) k.box(0.2, 0.025, 0.035, [s * 0.15, 0.8 + i * 0.15, z + 0.07], p.yellow, {});
    }
    k.box(0.6, 1.1, 0.03, [0, 0.85, z + 0.035], p.dark, {});
    // a row of bulbs on the board
    for (let i = 0; i < 9; i++) k.sphere(0.02, [-0.8 + i * 0.2, 3.04, z + 0.06], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
  }
  // rails the tins stand on (hinges along a painted plank)
  buildRails() {
    const k = this.kit, p = this.pal, by = {};
    for (const t of this.tg) (by[`${t.y}|${t.z}`] ||= []).push(t);
    for (const key in by) {
      const row = by[key], y = row[0].y - row[0].r - 0.09, z = row[0].z, x0 = Math.min(...row.map(t => t.x)) - 0.35, x1 = Math.max(...row.map(t => t.x)) + 0.35;
      k.box(x1 - x0, 0.06, 0.14, [(x0 + x1) / 2, y - 0.03, z], p.trim, { collide: true, mat: 'wood' });
      k.box(x1 - x0, 0.018, 0.145, [(x0 + x1) / 2, y + 0.005, z], p.gold, {});
      for (const x of [x0 + 0.06, x1 - 0.06]) k.cyl(0.03, 0.035, y, [x, y / 2, z], p.post, { seg: 8 });
      for (const t of row) k.cyl(0.012, 0.012, 0.1, [t.x, y + 0.02, z + 0.02], p.metal, { rot: [0, 0, Math.PI / 2], seg: 6 });
      // a front board that shows when a tin is down (and hides the hinges)
      k.box(x1 - x0, 0.1, 0.02, [(x0 + x1) / 2, y - 0.02, z + 0.08], p.cloth1, {});
    }
  }
  // a little wagon on two rails; the tins ride its sideboard
  buildWagon(W) {
    const k = this.kit, p = this.pal;
    for (const dz of [-0.2, 0.2]) k.box(3.2, 0.03, 0.04, [0, 0.135, W.z + dz], p.metal, {});
    const parts = [
      { geom: new THREE.BoxGeometry(1.6, 0.26, 0.42), color: p.red, pos: [0, 0.56, 0] },
      { geom: new THREE.BoxGeometry(1.64, 0.05, 0.46), color: p.trim, pos: [0, 0.71, 0] },
      { geom: new THREE.BoxGeometry(1.64, 0.04, 0.46), color: p.trim, pos: [0, 0.43, 0] },
      { geom: new THREE.BoxGeometry(1.5, 0.06, 0.1), color: p.wood, pos: [0, this.tg[0].y - this.L.r - 0.12, 0.06] },
      { geom: new THREE.BoxGeometry(1.5, 0.018, 0.105), color: p.gold, pos: [0, this.tg[0].y - this.L.r - 0.085, 0.06] },
    ];
    for (const s of [-1, 1]) parts.push({ geom: new THREE.BoxGeometry(0.04, this.tg[0].y - this.L.r - 0.72, 0.04), color: p.wood, pos: [s * 0.72, (this.tg[0].y - this.L.r - 0.15 + 0.71) / 2, 0.06] });
    for (const sx of [-0.55, 0.55]) for (const sz of [-0.23, 0.23]) {
      parts.push({ geom: new THREE.TorusGeometry(0.15, 0.02, 6, 18), color: p.wood, pos: [sx, 0.31, sz] });
      for (let i = 0; i < 4; i++) parts.push({ geom: new THREE.BoxGeometry(0.012, 0.28, 0.012), color: p.wood, pos: [sx, 0.31, sz], rot: [0, 0, i * Math.PI / 4] });
      parts.push({ geom: new THREE.CylinderGeometry(0.03, 0.03, 0.03, 8), color: p.metal, pos: [sx, 0.31, sz], rot: [Math.PI / 2, 0, 0] });
    }
    for (const t of this.tg) parts.push({ geom: new THREE.CylinderGeometry(0.012, 0.012, 0.1, 6), color: p.metal, pos: [t.x, t.y - t.r - 0.07, t.z - W.z + 0.03], rot: [0, 0, Math.PI / 2] });
    const b = this.tg.find(t => t.badge), bz = b.z - W.z, top = b.y - b.r - 0.09;
    parts.push({ geom: new THREE.BoxGeometry(0.05, top - 0.71, 0.05), color: p.wood, pos: [0, (top + 0.71) / 2, bz] });
    parts.push({ geom: new THREE.BoxGeometry(0.16, 0.04, 0.08), color: p.trim, pos: [0, top - 0.02, bz] });
    this.wagon = new THREE.Mesh(merged(parts), this.game.material(0, 'vertex'));
    this.wagon.position.set(0, 0, W.z);
    this.root.add(this.wagon);
    this.wagonX = 0;
  }

  // ------------------------------------------------------------------ tin pictures (flat, facing +z, hinge at the bottom)
  makeTins() {
    this.inst = {};
    const byKind = {};
    for (const t of this.tg) (byKind[t.kind] ||= []).push(t);
    for (const kind in byKind) {
      const list = byKind[kind], m = new THREE.InstancedMesh(this.tinGeo(kind, list[0].r), this.game.material(0, 'vertex'), list.length);
      m.frustumCulled = false;
      list.forEach((t, i) => { t.mesh = m; t.idx = i; });
      this.root.add(m); this.inst[kind] = m;
    }
  }
  tinGeo(kind, r) {
    const p = this.pal, parts = [];
    const ext = (sh, z = 0, d = 0.008) => { const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, z - d / 2); return g; };
    const circ = (rr, x = 0, y = 0) => { const s = new THREE.Shape(); s.absarc(x, y, rr, 0, Math.PI * 2, false); return s; };
    const poly = pts => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x * r, y * r) : s.moveTo(x * r, y * r)); s.closePath(); return s; };
    const rect = (x, y, w, h) => poly([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]]);
    const add = (geom, color) => parts.push({ geom, color });
    const bull = rr => { add(ext(circ(rr), 0.008, 0.004), p.white); add(ext(circ(rr * 0.6), 0.011, 0.004), p.red); add(ext(circ(rr * 0.2), 0.014, 0.004), p.white); };
    if (kind === 'cactus') {
      add(ext(rect(0, -0.1, 0.5, 2.0)), p.green); add(ext(circ(0.25 * r, 0, 0.9 * r)), p.green);
      add(ext(rect(-0.45, 0.05, 0.42, 0.26)), p.green); add(ext(rect(-0.6, 0.35, 0.26, 0.6)), p.green); add(ext(circ(0.13 * r, -0.6 * r, 0.65 * r)), p.green);
      add(ext(rect(0.45, -0.25, 0.42, 0.26)), p.green); add(ext(rect(0.6, 0.0, 0.26, 0.5)), p.green); add(ext(circ(0.13 * r, 0.6 * r, 0.25 * r)), p.green);
      add(ext(circ(0.12 * r, 0, 1.12 * r), 0.006, 0.004), p.pink);
      bull(0.34 * r);
    } else if (kind === 'bottle') {
      add(ext(poly([[-0.42, -1.05], [0.42, -1.05], [0.42, 0.2], [0.16, 0.55], [0.16, 1.05], [-0.16, 1.05], [-0.16, 0.55], [-0.42, 0.2]])), p.teal);
      add(ext(rect(0, 1.02, 0.4, 0.12), 0.006, 0.004), p.cream);
      add(ext(rect(0, -0.35, 0.84, 0.55), 0.006, 0.004), p.cream);
      bull(0.3 * r);
    } else if (kind === 'star') {
      const pts = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 0.5 : 1.15; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
      add(ext(poly(pts)), p.yellow);
      for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + i * Math.PI * 2 / 5; add(ext(circ(0.08 * r, Math.cos(a) * 1.15 * r, Math.sin(a) * 1.15 * r), 0.004, 0.006), p.gold); }
      bull(0.34 * r);
    } else if (kind === 'shoe') {
      const s = new THREE.Shape();
      s.absarc(0, 0.05 * r, 0.95 * r, -Math.PI * 0.25, Math.PI * 1.25, false);
      s.lineTo(-0.35 * r, -0.95 * r); s.lineTo(-0.35 * r, -0.4 * r);
      s.absarc(0, 0.05 * r, 0.58 * r, Math.PI * 1.25, -Math.PI * 0.25, true);
      s.lineTo(0.35 * r, -0.95 * r); s.lineTo(0.67 * r, -0.62 * r);
      add(ext(s), p.metal);
      for (let i = 0; i < 6; i++) { const a = -0.15 * Math.PI + i * Math.PI * 1.3 / 5; add(ext(circ(0.06 * r, Math.cos(a) * 0.77 * r, 0.05 * r + Math.sin(a) * 0.77 * r), 0.006, 0.004), p.dark); }
      add(ext(circ(0.42 * r, 0, 0.05 * r), -0.002, 0.004), p.cream);
      bull(0.3 * r);
    } else if (kind === 'badge') {   // a gold star badge with ball points
      const pts = []; for (let i = 0; i < 12; i++) { const a = Math.PI / 2 + i * Math.PI / 6, rr = i % 2 ? 0.62 : 1.2; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
      add(ext(poly(pts)), p.gold);
      for (let i = 0; i < 6; i++) { const a = Math.PI / 2 + i * Math.PI / 3; add(ext(circ(0.14 * r, Math.cos(a) * 1.2 * r, Math.sin(a) * 1.2 * r), 0.002, 0.01), p.yellow); }
      add(ext(circ(0.55 * r), 0.006, 0.004), p.yellow);
      add(ext(circ(0.3 * r), 0.009, 0.004), p.red);
    } else {   // boot
      add(ext(poly([[-0.5, 1.05], [0.25, 1.05], [0.3, -0.35], [1.05, -0.55], [1.05, -0.95], [-0.55, -0.95], [-0.5, -0.3]])), p.accent);
      add(ext(poly([[-0.55, 0.9], [0.3, 0.9], [0.3, 1.05], [-0.55, 1.05]]), 0.006, 0.004), p.gold);
      add(ext(poly([[-0.55, -0.95], [-0.25, -0.95], [-0.25, -1.08], [-0.55, -1.08]]), 0.004, 0.004), p.dark);
      add(ext(circ(0.12 * r, -0.05 * r, 0.45 * r), 0.006, 0.004), p.yellow);
      bull(0.3 * r);
    }
    // the stem down to the hinge, and a painted back
    parts.push({ geom: new THREE.BoxGeometry(0.02, 0.1, 0.008), color: p.dark, pos: [0, -r - 0.04, -0.004] });
    add(ext(circ(r * 0.95), -0.006, 0.003), p.dark);
    return merged(parts);
  }

  // ------------------------------------------------------------------ the six-shooter (toy: bright paint, a big hammer)
  makeGun() {
    const p = this.pal;
    const parts = [
      { geom: new THREE.BoxGeometry(0.03, 0.095, 0.036), color: p.wood, pos: [0, -0.03, 0.02], rot: [-0.38, 0, 0] },              // grip
      { geom: new THREE.SphereGeometry(0.019, 10, 8), color: p.wood, pos: [0, -0.075, 0.04], scale: [0.8, 0.6, 1] },
      { geom: new THREE.BoxGeometry(0.026, 0.05, 0.08), color: p.metal, pos: [0, 0.032, -0.005] },                                  // frame
      { geom: new THREE.CylinderGeometry(0.009, 0.009, 0.13, 10), color: p.metal, pos: [0, 0.045, -0.115], rot: [Math.PI / 2, 0, 0] }, // barrel
      { geom: new THREE.CylinderGeometry(0.004, 0.004, 0.11, 6), color: p.metal, pos: [0, 0.03, -0.1], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.011, 0.011, 0.012, 10), color: p.gold, pos: [0, 0.045, -0.18], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.004, 0.012, 0.01), color: p.gold, pos: [0, 0.058, -0.175] },                                 // front sight
      { geom: new THREE.TorusGeometry(0.018, 0.004, 4, 12, Math.PI), color: p.gold, pos: [0, -0.002, -0.015], rot: [0, Math.PI / 2, Math.PI] },
      { geom: new THREE.BoxGeometry(0.006, 0.022, 0.008), color: p.dark, pos: [0, 0.0, -0.016], rot: [0.3, 0, 0] },
      { geom: new THREE.BoxGeometry(0.03, 0.006, 0.02), color: p.gold, pos: [0.018, 0.058, 0.02] },                                  // thumb lever (A / X)
      // looks only: cream grip panels with gold screws, gold bands on the barrel, an ejector rod under it, a gold frame plate
      ...[-1, 1].map(sd => ({ geom: new THREE.BoxGeometry(0.004, 0.08, 0.028), color: p.cream, pos: [sd * 0.0165, -0.03, 0.02], rot: [-0.38, 0, 0] })),
      ...[-1, 1].map(sd => ({ geom: new THREE.SphereGeometry(0.0035, 6, 4), color: p.gold, pos: [sd * 0.019, -0.028, 0.02] })),
      ...[-0.07, -0.13].map(z => ({ geom: new THREE.CylinderGeometry(0.0105, 0.0105, 0.006, 10), color: p.gold, pos: [0, 0.045, z], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.CylinderGeometry(0.005, 0.005, 0.06, 6), color: p.metal, pos: [0, 0.026, -0.085], rot: [Math.PI / 2, 0, 0] },
      ...[-1, 1].map(sd => ({ geom: new THREE.BoxGeometry(0.002, 0.03, 0.05), color: p.gold, pos: [sd * 0.0135, 0.02, 0.005] })),
    ];
    const t = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), [0.4, 1.2, 0.5], [
      { type: 'box', hx: 0.016, hy: 0.048, hz: 0.02, pos: new V3(0, -0.03, 0.02) },
      { type: 'box', hx: 0.014, hy: 0.025, hz: 0.07, pos: new V3(0, 0.035, -0.06) },
    ], { mat: 'metal', mass: 0.4 });
    const gun = this.item(t, { kind: 'sixshooter', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.1 });
    // the cylinder turns a sixth for every shot and spins on a reload; the caps show the shots left; the hammer cocks
    const cylGeo = merged([
      { geom: new THREE.CylinderGeometry(0.02, 0.02, 0.042, 12), color: p.red, rot: [Math.PI / 2, 0, 0] },
      ...[0, 1, 2, 3, 4, 5].map(i => ({ geom: new THREE.BoxGeometry(0.004, 0.006, 0.043), color: p.dark, pos: [Math.cos(i * Math.PI / 3 + Math.PI / 6) * 0.02, Math.sin(i * Math.PI / 3 + Math.PI / 6) * 0.02, 0] })),
    ]);
    this.cyl = new THREE.Mesh(cylGeo, this.game.material(0, 'vertex'));
    this.cyl.position.set(0, 0.033, -0.03);
    this.caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 8).rotateX(Math.PI / 2), this.game.material(p.gold, 'gloss'), SHOTS);
    const m = new THREE.Matrix4();
    for (let i = 0; i < SHOTS; i++) { const a = i * Math.PI / 3; this.caps.setMatrixAt(i, m.makeTranslation(Math.cos(a) * 0.012, Math.sin(a) * 0.012, -0.022)); }
    this.caps.frustumCulled = false;
    this.cyl.add(this.caps);
    this.hammer = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.012).translate(0, 0.011, 0), this.game.material(p.metal, 'gloss'));
    this.hammer.position.set(0, 0.05, 0.03);
    t.mesh.add(this.cyl); t.mesh.add(this.hammer);
    this.gun = gun;
    return gun;
  }
  // the holster: a leather pouch on a post at your hip, open at the top
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal;
    k.cyl(0.025, 0.03, 0.86, [0, 0.43, 0], p.post, { seg: 8 });
    k.box(0.12, 0.03, 0.1, [0, 0.86, 0], p.wood);
    k.lathe([[0.022, 0], [0.034, 0.08], [0.042, 0.16], [0.05, 0.2]], [0, 0.86, 0.0], p.accent, { seg: 12, scale: [0.85, 1, 1.25] });
    k.box(0.1, 0.03, 0.02, [0, 1.0, 0.06], p.dark, {});
    k.sphere(0.008, [0, 1.0, 0.072], p.gold, {});
    k.commit();
    return g;
  }
  slotPos() { return this.tray.localToWorld(new V3(0, 1.1, 0.025)); }
  restQuat() { return this.kit.quatWorld([-Math.PI / 2, Math.PI, 0]); }
  toTray(it) { it.rest(this.slotPos(), this.restQuat()); }
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }
  pointedItem(h) {
    const g = this.gun;
    if (g.state !== 'rest') return null;
    const to = g.position.clone().sub(h.aimPos), along = to.dot(h.aimDir);
    if (along < 0 || along > 4) return null;
    return to.addScaledVector(h.aimDir, -along).length() < 0.15 ? g : null;
  }
  // let go of the gun near the holster and it drops straight in (anywhere else, the base sends it back after a moment)
  releaseItem(it, h, now) {
    if (it === this.gun && it.position.distanceTo(this.slotPos()) < HOLSTER_R) {
      h.held = null; h.holdBtn = null;
      this.toTray(it);
      this.game.audio?.play('thunk', { pos: it.position, strength: 0.5 });
      h.pulse(0.3, 25);
      this.log.push({ ev: 'holster', t: this.turnTime });
      return;
    }
    super.releaseItem(it, h, now);
  }
  // info.items is the number of tins (the sign counts them down); the gun is the only item (see skeet.js for the -1)
  init() {
    this.info = { ...this.constructor.info, items: -1 };
    super.init();
    this.info = this.constructor.info;
    return this;
  }

  setup() {
    this.gun.index = 0;
    this.toTray(this.gun);
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = this.game.phys.time;
    this.round = 0; this.phase = 'holster'; this.phaseAt = 0; this.bellT = 0; this.early = false; this.saidHolster = false; this.pendingClean = null; this.badgeHit = false;
    this.shots = SHOTS; this.reloadT = 0; this.lastShot = -9; this.kick = 0; this.heldT = 0; this.bellSwing = 0; this.spinCyl = 0;
    this.hitsAll = 0; this.misses = 0; this.rHits = 0; this.rMiss = 0; this.firstHit = null; this.detail = '';
    for (const t of this.tg) { t.k = 0; t.want = 0; t.up = false; t.hit = false; t.wob = 0; }
    for (const q of this.pel) q.on = false;
    if (this.L.wagon) { this.wagonX = this.wagonStart(0); this.wagonFrom = this.wagonX; }
    this.step(0);
  }
  galleryTime() { return this.game.phys.time - (this.t0 || 0); }
  busy() { return this.state === 'play' && this.phase !== 'done' || this.pel.some(q => q.on); }
  wagonStart(r) { const W = this.L.wagon; return -W.dir[r] * W.x0; }

  // ------------------------------------------------------------------ 120 Hz: tins flip, the wagon rolls, pellets fly
  step(dt) {
    const s = this.galleryTime() + dt;
    // the wagon: rolls during a round; rolls back to the next start while you holster and wait
    if (this.L.wagon && this.state !== 'idle') {
      const W = this.L.wagon, r = Math.min(this.round, ROUNDS);
      if (this.phase === 'up') this.wagonX = this.wagonStart(r) + W.dir[r] * W.v[r] * (s - this.bellT);
      else if (this.phase === 'holster' || this.phase === 'ready') { const tgt = this.wagonStart(r); this.wagonX += (tgt - this.wagonX) * Math.min(1, dt * 2.5); }
      this.wagon.position.x = this.wagonX;
    }
    const m = new THREE.Matrix4(), qx = new Q(), qz = new Q(), pl = new V3(), hv = new V3(), one = new V3(1, 1, 1);
    for (const t of this.tg) {
      t.c.set(t.x + (t.wagon ? this.wagonX : 0), t.y, t.z);
      const rate = t.want > t.k ? UP_RATE : t.hit ? DOWN_HIT : DOWN_LATE;
      t.k = t.want > t.k ? Math.min(t.want, t.k + rate * dt) : Math.max(t.want, t.k - rate * dt);
      if (t.wob > 0) t.wob = Math.max(0, t.wob - dt * 1.6);
      const ang = (1 - t.k) * Math.PI / 2;
      qx.setFromAxisAngle(AX, -ang);
      qz.setFromAxisAngle(AZ, Math.sin(t.wob * 30) * t.wob * 0.5);
      hv.set(0, -t.r - 0.07, 0);
      pl.copy(hv).negate().applyQuaternion(qx).add(hv).add(t.c);
      t.mesh.setMatrixAt(t.idx, m.compose(pl, qx.multiply(qz), one));
    }
    for (const k in this.inst) this.inst[k].instanceMatrix.needsUpdate = true;
    // pellets: drag and gravity; a hit is where the pellet's path crosses an upright tin's face
    const p0 = new V3(), x = new V3();
    for (let i = 0; i < POOL; i++) {
      const pe = this.pel[i];
      if (pe.on && dt > 0) {
        p0.copy(pe.p);
        const k = Math.max(0, 1 - DRAG * pe.v.length() * dt);
        pe.v.multiplyScalar(k); pe.v.y -= G * dt;
        pe.p.addScaledVector(pe.v, dt); pe.age += dt;
        let best = null;
        for (const t of this.tg) {
          if (t.hit || t.k < 0.8) continue;
          const s0 = p0.z - t.c.z, s1 = pe.p.z - t.c.z;
          if (!(s0 >= 0 && s1 < 0)) continue;
          const f = s0 / (s0 - s1); x.copy(p0).lerp(pe.p, f);
          if (x.distanceTo(t.c) <= t.r + PR && (!best || f < best.f)) best = { t, f, at: x.clone() };
        }
        if (best) { this.knock(best.t, pe, best.at); continue; }
        if (pe.age > LIFE || pe.p.y < 0.12 || pe.p.z < -4.65 || Math.abs(pe.p.x) > 1.8) { pe.on = false; this.missed(pe); }
      }
    }
    for (let i = 0; i < POOL; i++) this.pelMesh.setMatrixAt(i, m.compose(this.pel[i].p, qx.identity(), this.pel[i].on ? one : new V3()));
    this.pelMesh.instanceMatrix.needsUpdate = true;
  }
  knock(t, pe, xl) {
    pe.on = false;
    t.hit = true; t.want = 0; t.wob = 1;
    const at = this.kit.toWorld(xl), pop = this.kit.toWorld(t.c.clone().add(new V3(0, t.r + 0.2, 0.05)));
    this.game.audio?.play('tin', { pos: at, strength: 1 });
    this.game.audio?.play('ding', { pos: at, strength: 0.4 });
    this.game.fx?.burst?.('sparkle', at, this.pal.gold, 0.6);
    for (const h of this.game.input.hands) if (h.held === this.gun) h.pulse(0.35, 30);
    if (t.badge && pe.round === ROUNDS && this.phase === 'up') {
      this.badgeHit = true;
      this.game.fx?.burst?.('confetti', at, this.pal.gold, 1.5);
      this.makeAce(pop.clone().add(new V3(0, 0.2, 0)));
    } else if (pe.round === this.round && this.phase === 'up') {
      this.hitsAll++; this.rHits++;
      if (this.firstHit == null) this.firstHit = this.galleryTime() - this.bellT;
      this.award(PTS, '', pop);
    }
    this.log.push({ ev: 'hit', round: pe.round, t: this.turnTime });
  }
  missed(pe) {
    this.misses++;
    if (pe.round === this.round) this.rMiss++;
    this.game.fx?.burst?.('dust', this.kit.toWorld(pe.p), this.pal.cream, 0.25);
    this.log.push({ ev: 'miss', round: pe.round, t: this.turnTime });
  }

  // every frame, before the hands are read and again after a fresh pick-up: the barrel follows the pointing ray
  _hands(now) { this._aimHold(); super._hands(now); this._aimHold(); }
  _aimHold() { const g = this.gun; if (g?.hand && (g.state === 'held' || g.state === 'fetch')) aimRel(this.game, g.hand, g.holdQuat); }
  // ------------------------------------------------------------------ per frame: the rounds, firing, reloading
  tick(dt) {
    const g = this.gun, h = g.hand, gt = this.galleryTime();
    if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 8);
    if (this.bellSwing > 0) this.bellSwing = Math.max(0, this.bellSwing - dt * 0.8);
    if (g.state === 'held' && h) {
      if (h.holdBtn === 'trigger') h.holdBtn = 'grip';
      this.heldT += dt;
      if (this.state === 'play') {
        if (this.heldT > 0.08 && h.down('trigger')) this.fire(h);
        if (h.down('a')) this.reload('thumb');
        // a hard roll of the wrist spins the cylinder home
        if (this.shots < SHOTS && this.reloadT <= 0 && gt - this.lastShot > 0.12) {
          const w = h.tracker.spin(), bd = new V3(0, 0, -1).applyQuaternion(g.to.q);
          if (Math.abs(w.dot(bd)) > FLICK) this.reload('flick');
        }
      }
    } else this.heldT = 0;
    if (this.reloadT > 0) { this.reloadT -= dt; this.spinCyl += dt * 30; if (this.reloadT <= 0) { this.shots = SHOTS; this.game.audio?.play('tick', { pos: g.position, strength: 0.7 }); g.hand?.pulse(0.4, 25); } }
    if (this.state === 'play') {
      if (this.shots === 0 && this.reloadT <= 0 && gt - this.lastShot >= AUTO_RELOAD && this.round < ROUNDS) this.reload('auto');
      this.rounds(gt);
    }
    this._show(dt);
  }
  rounds(gt) {
    const r = this.round, inHolster = this.gun.state === 'rest';
    if (this.phase === 'holster') {
      if (inHolster || gt - this.phaseAt > HOLSTER_WAIT) {
        this.phase = 'ready'; this.phaseAt = gt; this.bellAtT = gt + READY[r]; this.early = !inHolster;
        if (r === ROUNDS) { this.shots = 1; this.reloadT = 0; }      // the showdown: one shot
        else if (this.shots < SHOTS && this.reloadT <= 0) this.reload('auto');
        this.game.fx?.say?.(r === 0 ? 'Ready... wait for the bell' : r === ROUNDS ? 'SHOWDOWN! One shot at the gold badge. Ready...' : `Round ${r + 1}. Ready...`, this.kit.toWorld([0, 2.1, -2.6]));
        this.game.audio?.play('tick', { pos: this.kit.toWorld([0, 1.5, -2.5]), strength: 0.5 });
      } else if (gt - this.phaseAt > 0.6 && !this.saidHolster) {
        this.saidHolster = true;
        this.game.fx?.say?.('Holster your six-shooter', this.slotPos().clone().add(new V3(0, 0.35, 0)));
      }
    } else if (this.phase === 'ready') {
      if (!inHolster && !this.early) {
        this.early = true;
        this.game.fx?.say?.('Wait for the bell! (no quick-draw bonus)', this.kit.toWorld([0, 2.1, -2.6]));
        this.game.audio?.play('nope');
      }
      if (gt >= this.bellAtT) {
        this.phase = 'up'; this.bellT = gt; this.rHits = 0; this.rMiss = 0; this.firstHit = null;
        for (const i of this.sets[r]) { const t = this.tg[i]; t.hit = false; t.want = 1; t.up = true; }
        if (r < ROUNDS) { this.used += this.sets[r].length; this.signUpdate(); }
        this.bellSwing = 1;
        this.game.audio?.play('bell', { pos: this.kit.toWorld(this.bellAt), strength: 1 });
        this.game.audio?.play('creak', { pos: this.kit.toWorld([0, 1.3, -3.3]), strength: 0.4 });
        this.game.fx?.say?.('DRAW!', this.kit.toWorld([0, 2.2, -2.6]));
        for (const h of this.game.input.hands) h.pulse(0.25, 40);
        this.log.push({ ev: 'bell', round: r, early: this.early, t: this.turnTime });
      }
    } else if (this.phase === 'up') {
      const set = this.sets[r].map(i => this.tg[i]), all = set.every(t => t.hit);
      const spent = r === ROUNDS && this.shots <= 0 && !this.pel.some(q => q.on);   // the showdown's one shot has landed
      if (all || spent || gt - this.bellT >= this.wins[r]) this.endRound(gt, set);
    } else if (this.phase === 'between' || this.phase === 'endwait') {
      // once the round's pellets have all landed: the CLEAN bonus (all five, no misses)
      if (this.pendingClean && !this.pel.some(q => q.on && q.round === this.pendingClean.r)) {
        if (this.pendingClean.ok && this.rMiss === 0) this.award(CLEAN, 'CLEAN', this.kit.toWorld([0.4, 1.95, -2.8]));
        this.pendingClean = null;
      }
      if (!this.pendingClean && gt - this.phaseAt >= BETWEEN && !this.pel.some(q => q.on)) {
        if (this.phase === 'endwait') this.phase = 'end';
        else { this.round++; this.phase = 'holster'; this.phaseAt = gt; this.saidHolster = false; }
      }
    } else if (this.phase === 'end') {
      if (!this.pel.some(q => q.on) && this.tg.every(t => t.k <= 0.01)) {
        this.phase = 'done';
        this.detail = `${this.hitsAll} of 15 tins${this.badgeHit ? ' + the gold badge' : ''}`;
        this.clear();
      }
    }
  }
  endRound(gt, set) {
    const r = this.round, top = this.kit.toWorld([0, 1.95, -2.8]);
    let late = 0;
    for (const t of set) { if (!t.hit) late++; t.want = 0; t.up = false; }
    if (r === ROUNDS) {
      if (!this.badgeHit) { this.game.audio?.play('nope', { pos: top }); this.game.fx?.say?.('The badge got away', top.clone().add(new V3(0, 0.25, 0))); }
      this.log.push({ ev: 'showdown', hit: !!this.badgeHit, t: this.turnTime });
      this.phase = 'endwait'; this.phaseAt = gt; this.pendingClean = null;
      return;
    }
    if (late) { this.game.audio?.play('nope', { pos: top }); this.game.fx?.say?.(`${late} got away`, top.clone().add(new V3(0, 0.25, 0))); }
    // the quick draw: a fast first hit, if the gun was in the holster at the bell
    if (!this.early && this.firstHit != null) {
      const b = clamp(DRAW_MAX - Math.ceil(Math.max(0, this.firstHit - DRAW_FAST) / DRAW_STEP - 1e-6), 0, DRAW_MAX);
      if (b > 0) this.award(b, 'QUICK DRAW', top.clone().add(new V3(-0.4, 0, 0)));
    }
    // the misses from this round are only known once its pellets have landed: rounds() waits for them
    this.pendingClean = { r, ok: this.rHits === set.length };
    this.log.push({ ev: 'round', round: r, hits: this.rHits, late, first: this.firstHit, t: this.turnTime });
    this.phase = 'between'; this.phaseAt = gt;
    this.detail = `${this.hitsAll} of ${(r + 1) * 5} tins`;
  }
  _show(dt = 0) {
    this.caps.count = clamp(this.reloadT > 0 ? SHOTS : this.shots, 0, SHOTS);
    this.cyl.rotation.z = this.spinCyl;
    this.hammer.rotation.x = this.shots > 0 && this.reloadT <= 0 ? 0.6 : 0.1;
    this.bell.rotation.z = Math.sin(this.bellSwing * 22) * this.bellSwing * 0.45;
    void dt;
  }
  idleTick(dt) { if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 8); if (this.bellSwing > 0) this.bellSwing = Math.max(0, this.bellSwing - dt * 0.8); this._show(dt); }
  reload(how) {
    if (this.shots >= SHOTS || this.reloadT > 0 || this.state !== 'play' || this.round >= ROUNDS) return;
    this.reloadT = RELOAD_T;
    const at = this.gun.position;
    this.game.audio?.play('creak', { pos: at, strength: 0.3 });
    for (let i = 0; i < 3; i++) this.later(0.05 + i * 0.07, () => this.game.audio?.play('tick', { pos: at, strength: 0.4 }));
    this.gun.hand?.pulse(how === 'auto' ? 0.15 : 0.4, 30);
    this.log.push({ ev: 'load', how, t: this.turnTime });
  }
  fire(h) {
    const g = this.gun, q = g.to.q.clone(), dir = new V3(0, 0, -1).applyQuaternion(q);
    const muz = MUZZLE.clone().applyQuaternion(q).add(g.to.p);
    if (this.shots <= 0 || this.reloadT > 0) { this.game.audio?.play('tick', { pos: muz, strength: 0.3 }); h.pulse(0.08, 10); return; }
    this.shots--; this.lastShot = this.galleryTime(); this.spinCyl += Math.PI / 3;
    let v = dir.clone().applyAxisAngle(AX.clone().applyQuaternion(q), ZERO).multiplyScalar(V_SHOT);
    const lvl = this.player?.settings?.assist || 'off';
    if (lvl !== 'off') v = assist(muz, v, this.aimTargets(), lvl);
    const pe = this.pel.find(x => !x.on);
    if (pe) { pe.p.copy(this.kit.toLocal(muz)); pe.v.copy(v).applyQuaternion(this.invQ); pe.age = 0; pe.on = true; pe.round = this.phase === 'up' ? this.round : -1; }
    this.kick = 1;
    this.game.audio?.play('pop', { pos: muz, strength: 1 });
    this.game.audio?.play('tick', { pos: muz, strength: 0.6 });
    this.game.fx?.burst?.('dust', muz, this.pal.white, 0.35);
    h.pulse(0.9, 50);
    this.log.push({ ev: 'shot', t: this.turnTime });
  }
  afterPhysics() {
    super.afterPhysics();
    const g = this.gun;
    if (g.state === 'held' && this.kick > 0) {
      const k = this.kick * this.kick;
      g.obj.quaternion.multiply(new Q().setFromAxisAngle(AX, 0.3 * k));
      g.obj.position.add(AZ.clone().applyQuaternion(g.obj.quaternion).multiplyScalar(0.02 * k));
    }
  }
  finish() {
    const g = this.gun;
    if (g.hand) { g.hand.held = null; g.hand.holdBtn = null; }
    this.toTray(g);
    for (const t of this.tg) { t.want = 0; t.k = 0; }
    for (const q of this.pel) q.on = false;
    this.phase = 'idle';
    this.step(0);
    super.finish();
  }
  aimTargets() { return this.tg.filter(t => t.up && !t.hit).map(t => this.kit.toWorld(t.c)); }

  // ------------------------------------------------------------------ a scripted gunslinger, through the hand driver
  // Waits for the bell with the hand near the holster, reacts, draws, sweeps the row left to right (leading the wagon),
  // reloads when empty (practised: a wrist flick; casual: the A lever; kids: wait), holsters between rounds (kids just
  // let go). Reaction, draw, settle time and aim error grow for less practised players.
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd), sx = this.side || 1;
    const gs = sx === -1 ? 'left' : 'right';
    const P = {
      aim: bySkill(skill, [0.034, 0.02, 0.0115]), lead: bySkill(skill, [0.12, 0.06, 0.025]), react: bySkill(skill, [0.5, 0.33, 0.22]),
      reach: bySkill(skill, [0.32, 0.24, 0.18]), raise: bySkill(skill, [0.4, 0.3, 0.22]), hold: bySkill(skill, [0.55, 0.38, 0.26]),
      shake: bySkill(skill, [0.006, 0.0035, 0.0012]), reload: skill >= 0.75 ? 'flick' : skill >= 0.45 ? 'thumb' : 'auto', holster: skill >= 0.45,
    };
    const handAt = this.kit.toWorld([sx * 0.1, 1.4, this.line - 0.35]);
    const holdInv = new Q();                               // the barrel is the pointing ray (see aimRel)
    const gh = d.hand(gs);
    const nearHolster = () => this.slotPos().clone().add(new V3(0, 0.12, 0.05));
    await d.move(gs, nearHolster(), 0.4);
    while (alive() && this.phase !== 'end' && this.phase !== 'endwait' && this.phase !== 'done') {
      // between rounds: put it back
      if (this.gun.state === 'held' && (this.phase === 'between' || this.phase === 'holster')) {
        if (P.holster) {
          await d.move(gs, this.slotPos().clone().add(new V3(0, 0.05, 0)), 0.35);
          await d.set(gs, 'grip', 0); await d.set(gs, 'trigger', 0);
          await d.move(gs, nearHolster(), 0.2);
        } else { await d.set(gs, 'grip', 0); await d.set(gs, 'trigger', 0); await d.move(gs, nearHolster(), 0.5); }
        continue;
      }
      if (this.phase !== 'up') { await d.wait(gs, 1 / 72); continue; }
      // the bell rang: react, draw, raise
      if (this.gun.state !== 'held') {
        await d.wait(gs, Math.max(0.12, P.react + g() * 0.06));
        if (this.gun.state === 'rest') {
          await d.move(gs, this.gun.position.clone(), Math.max(0.1, P.reach + g() * 0.03));
          await d.set(gs, 'grip', 1);
          await d.wait(gs, 1 / 72);
        }
        await d.move(gs, handAt, Math.max(0.12, P.raise + g() * 0.03));
        continue;
      }
      if (this.shots <= 0 || this.reloadT > 0) {
        if (this.reloadT <= 0 && P.reload === 'thumb') { await d.set(gs, 'a', 1); await d.wait(gs, 0.05); await d.set(gs, 'a', 0); }
        else if (this.reloadT <= 0 && P.reload === 'flick') {
          const q0 = gh.quat.clone(), ax = new V3(0, 0, -1).applyQuaternion(this.gun.to.q);
          await d.custom(gs, (h, t) => { h.quat.copy(q0).premultiply(new Q().setFromAxisAngle(ax, 1.4 * Math.sin(Math.PI * Math.min(1, t / 0.22)))); h.aimQuat.copy(h.quat); return t >= 0.22; });
        }
        let w = 0; while (alive() && (this.shots <= 0 || this.reloadT > 0) && w < 2.5) { await d.wait(gs, 1 / 72); w += 1 / 72; }
        continue;
      }
      // the next tin: the leftmost one still up (a smooth sweep)
      const up = this.tg.filter(t => t.up && !t.hit && t.k > 0.5 && !this.pel.some(q => q.on && q.aim === t));
      if (!up.length) { await d.wait(gs, 1 / 72); continue; }
      up.sort((a, b) => sx * (a.c.x - b.c.x));
      const tin = up[0];
      const eYaw = g() * P.aim, ePitch = g() * P.aim, eT = g() * P.lead, ph = [rnd() * 6.3, rnd() * 6.3];
      const hold = Math.max(0.1, P.hold + g() * 0.05);
      let fired = false;
      await d.custom(gs, (h, t) => {
        if (!alive() || this.phase !== 'up' || tin.hit || !tin.up) return true;
        const dir = this.solveAim(handAt, tin, eT);
        if (dir) {
          dir.applyAxisAngle(AY, eYaw + P.shake * Math.sin(5.1 * t + ph[0]));
          dir.applyAxisAngle(new V3().crossVectors(dir, AY).normalize(), ePitch + P.shake * Math.sin(4.3 * t + ph[1]));
          h.quat.copy(lookQ(dir)).multiply(holdInv);
        }
        h.pos.copy(handAt); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        if (dir && t >= hold) { h.trigger = 1; fired = true; return true; }
        return false;
      });
      await d.wait(gs, 2 / 72);
      await d.set(gs, 'trigger', 0);
      if (fired) { const pe = this.pel.filter(q => q.on).pop(); if (pe) pe.aim = tin; }
    }
    let w = 0; while (alive() && w < 3) { await d.wait(gs, 0.1); w += 0.1; }
    await d.set(gs, 'grip', 0);
  }
  // the barrel direction (world) from a hand at handAt that puts the pellet on tin t (leading the wagon by the flight time)
  solveAim(handAt, t, eT = 0) {
    let tf = 0.14, aim = null, dir = null;
    for (let k = 0; k < 4; k++) {
      const c = t.c.clone();
      if (t.wagon && this.phase === 'up') { const W = this.L.wagon, r = this.round; c.x += W.dir[r] * W.v[r] * (tf + eT + 2 / 72); }
      const target = this.kit.toWorld(c);
      if (!aim) { aim = target.clone(); dir = target.clone().sub(handAt).normalize(); }
      const q = lookQ(dir), muz = MUZZLE.clone().applyQuaternion(q).add(handAt);
      const v = dir.clone().applyAxisAngle(AX.clone().applyQuaternion(q), ZERO).multiplyScalar(V_SHOT);
      const hit = this.predict(muz, v, target);
      if (!hit) break;
      tf = hit.t;
      aim.add(target.clone().sub(hit.p));
      dir = aim.clone().sub(muz).normalize();
    }
    return dir;
  }
  predict(p0, v0, target) {
    const nW = new V3(0, 0, 1).applyQuaternion(this.rootQ);
    const p = p0.clone(), v = v0.clone(), dt = 1 / 120;
    let s0 = p.clone().sub(target).dot(nW);
    for (let i = 0; i < 120; i++) {
      v.multiplyScalar(Math.max(0, 1 - DRAG * v.length() * dt)); v.y -= G * dt;
      const q = p.clone().addScaledVector(v, dt), s1 = q.clone().sub(target).dot(nW);
      if (s0 >= 0 && s1 < 0) return { p: p.clone().lerp(q, s0 / (s0 - s1)), t: (i + s0 / (s0 - s1)) * dt };
      p.copy(q); s0 = s1;
    }
    return null;
  }
}

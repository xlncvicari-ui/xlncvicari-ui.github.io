// PAPER PLANE RINGS: fold-and-fly. Three hoops hang over a long tent at falling heights, with a landing mat at the end.
// Throw a paper plane gently and straight so it glides through the hoops and lands on the mat.
// Real-life trick: a paper plane wants a soft, level push. Throw it hard and it swoops up, runs out of speed and stalls;
// throw it nose-up and it does the same; too soft and it sinks early.
// Flight: lift grows with speed squared, drag grows with lift, and the plane turns its nose into the airflow (harder the
// faster it flies) with a little nose-up trim, while its wings settle level. So a gentle level throw glides; a fast one
// climbs, slows, stalls at the top and dives; a banked one curves until it levels out.
// Points: near hoop 5, middle hoop 8, far hoop 11, landing on the mat 3, on its bullseye 6 instead.
// ACE: a perfect run, all three planes through all three hoops (nine hoops).
// Layouts: 0 Three Hoops (a gentle glide line), 1 Swoop (the near hoop hangs high: throw up a little and the plane swoops
// up through it and dives through the others), 2 Bobbing Hoop (the middle hoop rides slowly up and down on its pulley).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth, botNoise } from './base.js';

// hoops: booth-local centre (Swoop: y comes from a reference throw's path), radius, points, colour key
const H = (z, y, r, pts, col, label, more = {}) => ({ c: new V3(0, y, z), r, ry: r, pts, col, label, ...more });   // ry: a tall oval hoop
const LAYOUTS = [
  { name: 'Three Hoops', hoops: [H(-1.5, 1.42, 0.32, 5, 'gold', 'hoop!'), H(-2.8, 1.05, 0.28, 8, 'red', 'hoop two!'), H(-4.0, 0.62, 0.178, 11, 'blue', 'far hoop!')] },
  { name: 'Swoop', ref: { V: 5.0, pitch: 0.17 }, hoops: [H(-1.45, 0, 0.33, 5, 'gold', 'high hoop!'), H(-2.6, 0, 0.3, 8, 'red', 'hoop two!'), H(-3.95, 0, 0.215, 11, 'blue', 'far hoop!')] },
  { name: 'Bobbing Hoop', hoops: [H(-1.5, 1.42, 0.38, 5, 'gold', 'hoop!'), H(-2.8, 1.05, 0.33, 8, 'red', 'bobbing hoop!', { bob: { A: 0.22, P: 4.0 } }), H(-4.0, 0.62, 0.183, 11, 'blue', 'far hoop!')] },
];
const TUBE = 0.022;
const MAT = { z0: -4.75, z1: -6.25, w: 1.3, eye: new V3(0, 0, -5.45), eyeR: 0.32 };
const FLOOR_Y = 0.1, BEAM_Y = 2.45, LINES_REG = 0.6;
// the paper plane's air: a = k * C * V^2 (k = 0.5 * rho * area / mass for a 6 g plane with a 0.012 m^2 wing)
const AIR = { k: 1.44, CLa: 3.2, aStall: 0.28, CLmax: 0.9, CD0: 0.045, K: 0.25, CDa: 1.0, trim: 0.13, vane: 0.35, vaneMax: 14, level: 1.6 };
const UP = new V3(0, 1, 0), FWD = new V3(0, 0, -1);

function liftCoef(a) {
  const s = Math.sign(a), x = Math.abs(a);
  if (x <= AIR.aStall) return AIR.CLa * a;
  return s * Math.max(0.3 * Math.abs(Math.sin(2 * x)), AIR.CLmax * (1 - (x - AIR.aStall) * 2.2));   // stalled: lift collapses
}
// One step of the paper plane's air: turns q (the plane's attitude) and changes v (gravity is added by the caller).
function airStep(v, q, dt) {
  const V = v.length();
  if (!(V > 0.05) || !Number.isFinite(V)) return;
  const vd = v.clone().divideScalar(V);
  let n = FWD.clone().applyQuaternion(q), u = UP.clone().applyQuaternion(q);
  // nose into the airflow with a little nose-up trim (in the plane's own pitch plane), faster at speed
  const up = u.clone().addScaledVector(vd, -u.dot(vd));
  if (up.lengthSq() > 1e-8) up.normalize(); else up.copy(UP);
  const target = vd.clone().multiplyScalar(Math.cos(AIR.trim)).addScaledVector(up, Math.sin(AIR.trim)).normalize();
  const ang = n.angleTo(target), rate = Math.min(AIR.vaneMax, AIR.vane * V * V);
  if (ang > 1e-5) q.premultiply(new Q().slerp(new Q().setFromUnitVectors(n, target), Math.min(1, rate * dt / ang)));
  // wings settle level (the folded wings' dihedral)
  n = FWD.clone().applyQuaternion(q); u = UP.clone().applyQuaternion(q);
  const lvl = UP.clone().addScaledVector(n, -UP.dot(n));
  if (lvl.lengthSq() > 1e-6) {
    lvl.normalize();
    const phi = Math.atan2(new V3().crossVectors(u, lvl).dot(n), clamp(u.dot(lvl), -1, 1));
    const step = clamp(phi, -AIR.level * Math.min(1, V / 4) * dt, AIR.level * Math.min(1, V / 4) * dt);
    q.premultiply(new Q().setFromAxisAngle(n, step));
  }
  q.normalize();
  // lift and drag
  n = FWD.clone().applyQuaternion(q); u = UP.clone().applyQuaternion(q);
  const alpha = Math.atan2(-v.dot(u), v.dot(n));
  const cl = liftCoef(alpha), cd = AIR.CD0 + AIR.K * cl * cl + AIR.CDa * Math.sin(alpha) ** 2;
  const ld = u.clone().addScaledVector(vd, -u.dot(vd));
  if (ld.lengthSq() > 1e-8) ld.normalize();
  const qd = AIR.k * V * V * dt;
  v.addScaledVector(ld, cl * qd).addScaledVector(vd, -cd * qd);
  return alpha;
}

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
// any hit: a little sparkle where it happened (on top of the base's popup, chime and buzz)
function hitSpark(booth, pos, color) { if (pos) booth.game.fx?.burst?.('sparkle', pos, color ?? booth.pal.bulb2, 0.6); }

export default class PaperPlanes extends Booth {
  static info = {
    id: 'planes', name: 'Paper Plane Rings', icon: 'plane',
    how: 'Throw gently and level, through the hoops.', ace: 'All three planes through all three hoops',
    items: 3, shell: { w: 3.2, d: 7.4, h: 2.7 },
    settleMax: 6,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal;
    // a beam across the tent for each hoop; the hoop hangs on two cords
    const L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.hoops = L.hoops.map(h => ({ ...h, c: h.c.clone(), cur: h.c.clone(), t0: 0 }));
    if (L.ref) this.hoopsOnPath(L.ref);
    for (const h of this.hoops) h.w = k.toWorld(h.c);
    for (const h of this.hoops) {
      const z = h.c.z;
      k.box(3.15, 0.08, 0.08, [0, BEAM_Y, z], p.post, { collide: false });
      for (const s of [-1, 1]) k.box(0.07, BEAM_Y, 0.07, [s * 1.58, BEAM_Y / 2, z], p.post, { collide: false });   // posts hold the beam up
      if (h.bob) { this.buildBobber(h); continue; }
      const sy = (h.ry + TUBE) / (h.r + TUBE);
      k.torus(h.r + TUBE, TUBE, [h.c.x, h.c.y, z], p[h.col], { collide: true, mat: 'rope', seg: 32, tseg: 8, scale: [1, sy, 1] });
      k.torus(h.r + TUBE * 2.2, 0.006, [h.c.x, h.c.y, z + 0.002], p.cream, { glow: true, seg: 32, tseg: 4, scale: [1, (h.ry + TUBE * 2.2) / (h.r + TUBE * 2.2), 1] });
      for (const s of [-1, 1]) {
        const x = h.c.x + s * (h.r + TUBE) * 0.7, y0 = h.c.y + (h.ry + TUBE) * 0.7;
        k.cyl(0.006, 0.006, BEAM_Y - y0, [x, (BEAM_Y + y0) / 2, z], p.cream, { seg: 5 });
      }
      // bunting along the beam
      for (let i = -5; i <= 5; i++) k.cone(0.05, 0.11, [i * 0.28, BEAM_Y - 0.1, z], i % 2 ? p.cloth1 : p.yellow, { rot: [Math.PI, 0, 0], seg: 3 });
    }
    // the landing mat with a bullseye
    const mz = (MAT.z0 + MAT.z1) / 2, ml = MAT.z0 - MAT.z1;
    k.box(MAT.w, 0.02, ml, [0, FLOOR_Y + 0.01, mz], p.green, { collide: true, mat: 'felt' });
    k.box(MAT.w - 0.08, 0.004, ml - 0.08, [0, FLOOR_Y + 0.021, mz], p.teal, { collide: false });
    k.cyl(MAT.eyeR, MAT.eyeR, 0.006, [MAT.eye.x, FLOOR_Y + 0.023, MAT.eye.z], p.white, { seg: 32 });
    k.cyl(MAT.eyeR * 0.62, MAT.eyeR * 0.62, 0.006, [MAT.eye.x, FLOOR_Y + 0.025, MAT.eye.z], p.red, { seg: 32 });
    k.cyl(MAT.eyeR * 0.25, MAT.eyeR * 0.25, 0.006, [MAT.eye.x, FLOOR_Y + 0.027, MAT.eye.z], p.gold, { seg: 24 });
    // a sky-blue backdrop with painted clouds and two lanterns at the far end (catches what overshoots)
    k.box(3.0, 2.6, 0.06, [0, 1.3, -7.36], p.cloth2, { collide: true, mat: 'cloth' });
    k.box(2.9, 1.7, 0.01, [0, 1.6, -7.32], p.blue, { collide: false });
    for (const s of [-1, 1]) k.box(0.08, 2.7, 0.08, [s * 1.52, 1.35, -7.36], p.post, { collide: true, mat: 'wood' });
    for (const [x, y, r] of [[-0.9, 1.9, 0.22], [-0.65, 1.95, 0.16], [0.7, 1.6, 0.2], [0.95, 1.55, 0.15], [0.1, 2.1, 0.18]]) k.sphere(r, [x, y, -7.3], p.white, { seg: 10, scale: [1.4, 0.7, 0.2] });
    for (const s of [-1, 1]) k.sphere(0.07, [s * 1.2, 2.2, -7.3], p.bulb, { glow: true, seg: 8 });

    this.planes = [];
    this.onStep(dt => this.flight(dt));
    this.dress();
  }

  // ---- the look (static, no colliders): a marquee gate, the hoop beams as carved arches with bulbs, the mat's rope
  // border, and the far end as a little beach airfield: a painted biplane flying over the sea, a hangar, a windsock,
  // a lighthouse and clouds rising past the backdrop
  dress() {
    const k = this.kit, p = this.pal;
    marqueeGate(k, p, { w: 2.9, z: -1.0, h: 2.38, rise: 0.2, seed: 13 });
    counterTrim(k, p, 3.2, 13);
    for (const [j, h] of this.hoops.entries()) {
      const z = h.c.z;
      for (const s of [-1, 1]) {
        k.box(0.12, 0.05, 0.12, [s * 1.58, BEAM_Y + 0.065, z], p.gold);
        k.sphere(0.04, [s * 1.58, BEAM_Y + 0.13, z], p.gold, { seg: 8 });
        for (let i = 0; i < 3; i++) k.cyl(0.05, 0.05, 0.025, [s * 1.58, 0.45 + i * 0.6, z], i % 2 ? p.cloth1 : p.gold, { seg: 8 });
        k.box(0.07, 0.07, 0.07, [s * 1.58, 0.035, z], p.trim);
      }
      for (let i = 0; i < 9; i++) k.sphere(0.018, [-1.4 + i * 0.35, BEAM_Y + 0.05, z + 0.045], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
      // a numbered plaque on the beam: 1, 2 or 3 brass studs
      k.box(0.26, 0.12, 0.02, [0, BEAM_Y + 0.11, z + 0.03], tint(p.wall, j));
      for (let i = 0; i <= j; i++) k.sphere(0.018, [(i - j / 2) * 0.06, BEAM_Y + 0.11, z + 0.045], p.gold, { seg: 8 });
    }
    // the mat: a rope border and brass corner pegs
    const mz = (MAT.z0 + MAT.z1) / 2, ml = MAT.z0 - MAT.z1;
    for (const s of [-1, 1]) {
      k.cyl(0.012, 0.012, ml, [s * MAT.w / 2, FLOOR_Y + 0.03, mz], tint(p.sand, s), { rot: [Math.PI / 2, 0, 0], seg: 5 });
      k.cyl(0.012, 0.012, MAT.w, [0, FLOOR_Y + 0.03, s > 0 ? MAT.z0 : MAT.z1], tint(p.sand, s + 2), { rot: [0, 0, Math.PI / 2], seg: 5 });
      for (const z of [MAT.z0, MAT.z1]) k.cyl(0.022, 0.022, 0.05, [s * MAT.w / 2, FLOOR_Y + 0.03, z], p.gold, { seg: 8 });
    }
    // the backdrop: a painted biplane crossing the sky, a sun, a sea line along its foot, a framed top with bulbs
    const bz = -7.31;
    k.box(2.9, 0.4, 0.012, [0, 0.95, bz], new THREE.Color(p.blue).lerp(new THREE.Color(p.teal), 0.5), { ground: false, shade: 0 });
    for (let i = 0; i < 7; i++) k.box(0.28, 0.014, 0.014, [-1.2 + i * 0.4 + (i % 2) * 0.1, 0.9 + (i % 3) * 0.1, bz + 0.005], p.white, { ground: false, shade: 0 });
    k.cyl(0.2, 0.2, 0.012, [0.95, 2.05, bz], p.yellow, { rot: [Math.PI / 2, 0, 0], seg: 24, ground: false, shade: 0 });
    const bp = (x, y, sc) => {
      k.box(0.42 * sc, 0.07 * sc, 0.02, [x, y, bz + 0.01], p.cloth1, { ground: false });
      for (const dy of [-0.07, 0.07]) k.box(0.1 * sc, 0.016 * sc, 0.02, [x + 0.02 * sc, y + dy * sc, bz + 0.012], p.cream, { ground: false, scale: [1, 1, 1] });
      k.box(0.03 * sc, 0.4 * sc, 0.022, [x + 0.04 * sc, y, bz + 0.013], p.cream, { ground: false });
      k.box(0.024 * sc, 0.12 * sc, 0.022, [x - 0.2 * sc, y + 0.05 * sc, bz + 0.013], p.cloth1, { ground: false });
      k.box(0.01 * sc, 0.16 * sc, 0.024, [x + 0.22 * sc, y, bz + 0.014], p.dark, { ground: false });
      k.sphere(0.02 * sc, [x - 0.02 * sc, y + 0.05 * sc, bz + 0.015], p.dark, { seg: 6, ground: false });
      for (let i = 0; i < 4; i++) k.box(0.05 * sc, 0.008, 0.012, [x - 0.3 * sc - i * 0.09 * sc, y - 0.01 + (i % 2) * 0.012, bz + 0.008], p.white, { ground: false });
    };
    bp(-0.35, 1.75, 1.3);
    k.box(3.0, 0.06, 0.1, [0, 2.63, -7.36], p.trim);
    for (let i = 0; i < 11; i++) k.sphere(0.02, [-1.4 + i * 0.28, 2.67, -7.3], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    for (const s of [-1, 1]) { k.sphere(0.05, [s * 1.52, 2.75, -7.36], p.gold, { seg: 8 }); k.cone(0.018, 0.1, [s * 1.52, 2.84, -7.36], p.gold, { seg: 6 }); }
    // past the backdrop: a hangar roof, a windsock, a lighthouse, clouds
    const hz = -8.2;
    for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; k.box(0.27, 0.05, 1.5, [-0.4 + Math.cos(a) * 0.75, 2.4 + Math.sin(a) * 0.75, hz], tint(i % 2 ? p.cloth1 : p.cloth2, i), { rot: [0, 0, a + Math.PI / 2], ground: false }); }
    k.box(1.5, 2.4, 1.4, [-0.4, 1.2, hz], tint(p.wall, 3), { shade: 0.2 });
    k.cyl(0.02, 0.03, 3.4, [1.25, 1.7, -7.9], p.post, { seg: 6 });
    k.cyl(0.07, 0.035, 0.42, [1.47, 3.3, -7.9], p.accent, { rot: [0, 0, Math.PI / 2 + 0.25], seg: 10, open: true });
    k.cyl(0.05, 0.05, 0.06, [1.33, 3.32, -7.9], p.white, { rot: [0, 0, Math.PI / 2 + 0.25], seg: 10 });
    lighthouse(k, p, -1.45, -8.0, 3.3, 0.9);
    cloud(k, p, 0.4, 3.35, -8.6, 1.3, 2);
    cloud(k, p, -1.0, 3.05, -8.7, 0.8, 7);
  }

  // Swoop: hang each hoop where a good throw's path crosses it (the reference throw from the regular line)
  hoopsOnPath(ref) {
    const p = new V3(0.1, 1.45, LINES_REG - 0.15), v = new V3(0, Math.sin(ref.pitch), -Math.cos(ref.pitch)).multiplyScalar(ref.V);
    const q = this.lookQ(v), dt = 1 / 120;
    let lp = p.clone();
    for (let i = 0; i < 900; i++) {
      airStep(v, q, dt); v.y -= 9.81 * dt; p.addScaledVector(v, dt);
      for (const h of this.hoops) if ((lp.z - h.c.z) * (p.z - h.c.z) <= 0 && lp.z !== p.z) { h.c.y = lp.y + (p.y - lp.y) * (lp.z - h.c.z) / (lp.z - p.z); h.cur.copy(h.c); }
      lp.copy(p);
      if (p.y < FLOOR_Y + 0.05) break;
    }
  }
  // the bobbing hoop: a ring that rides up and down on its cords (a moving body, so a plane can still clip its rim)
  buildBobber(h) {
    const p = this.pal, R = h.r + TUBE, n = 16, seg = 2 * Math.PI * R / n, shapes = [];
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * Math.PI * 2;
      shapes.push({ type: 'capsule', r: TUBE, hh: seg / 2, pos: new V3(Math.cos(a) * R, Math.sin(a) * R, 0), quat: new Q().setFromAxisAngle(new V3(0, 0, 1), a) });
    }
    const geo = merged([{ geom: new THREE.TorusGeometry(R, TUBE, 8, 32), color: p[h.col] }, { geom: new THREE.TorusGeometry(h.r + TUBE * 2.2, 0.006, 4, 32), color: p.cream, pos: [0, 0, 0.002] }]);
    h.thing = this.kit.thing(geo, this.game.material(0, 'vertex'), h.c.toArray(), shapes, { kind: 'kinematic', mat: 'rope' });
    // a pulley box on the beam and two cords down to the ring (drawn every step)
    this.kit.box(0.34, 0.12, 0.12, [h.c.x, BEAM_Y - 0.06, h.c.z], p.wood, { collide: false });
    const cg = new THREE.CylinderGeometry(0.006, 0.006, 1, 5); cg.translate(0, 0.5, 0);
    h.cords = [-1, 1].map(() => { const m = new THREE.Mesh(cg, this.game.material(p.cream, 'matte')); this.game.scene.add(m); return m; });
    this.drawCords(h);
  }
  bobY(h, time) { return h.bob ? h.c.y + h.bob.A * Math.sin(2 * Math.PI * (time - h.t0) / h.bob.P) : h.c.y; }
  drawCords(h) {
    h.cords.forEach((m, i) => {
      const s = i ? 1 : -1, R = h.r + TUBE;
      const a = this.kit.toWorld([h.cur.x + s * R * 0.7, h.cur.y + R * 0.7, h.cur.z]), b = this.kit.toWorld([h.cur.x + s * 0.12, BEAM_Y - 0.12, h.cur.z]);
      const d = b.clone().sub(a), L = d.length();
      m.position.copy(a); m.quaternion.setFromUnitVectors(UP, d.divideScalar(L)); m.scale.set(1, L, 1);
    });
  }

  makeItem(i) {
    const p = this.pal, stripe = [p.red, p.blue, p.yellow][i % 3];
    const tri = (a, b, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3)); g.computeVertexNormals(); return g; };
    // a folded dart plane: two wings, a keel, a coloured stripe near each wing tip (nose at -Z)
    const N = [0, 0, -0.11], T = 0.09;
    const geo = merged([
      { geom: tri(N, [-0.065, 0.012, T], [0, 0, T]), color: p.white },
      { geom: tri(N, [0, 0, T], [0.065, 0.012, T]), color: p.white },
      { geom: tri(N, [0, 0, T], [0, -0.028, T - 0.01]), color: p.cream },
      { geom: tri([-0.04, 0.008, 0.035], [-0.065, 0.012, T], [-0.03, 0.0065, T]), color: stripe },
      { geom: tri([0.04, 0.008, 0.035], [0.03, 0.0065, T], [0.065, 0.012, T]), color: stripe },
      // looks only: the centre fold, a gold star sticker on each wing, a stripe along the keel
      { geom: new THREE.BoxGeometry(0.0016, 0.0016, 0.19), color: p.cream, pos: [0, 0.0012, -0.012] },
      ...[-1, 1].map(s => ({ geom: new THREE.SphereGeometry(0.0055, 6, 4), color: p.gold, pos: [s * 0.03, 0.0072, 0.045], scale: [1, 0.25, 1] })),
      { geom: tri([0, -0.006, 0.02], [0, -0.004, T - 0.004], [0, -0.022, T - 0.012]), color: stripe },
    ]);
    // the body is a little narrower than the wings: a paper wingtip brushing a rope just bends
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], [{ type: 'box', hx: 0.035, hy: 0.01, hz: 0.095 }], { mat: 'cloth', mass: 0.006, ccd: true, linDamp: 0, angDamp: 3 });
    const it = this.item(t, { kind: 'plane', holdOffset: new V3(0, -0.02, -0.07), holdRot: [0, 0, 0], radius: 0.08, dropSpeed: 0.8 });
    it.passed = new Set(); it.landed = false;
    this.planes.push(it);
    return it;
  }

  // the planes wait side by side on the tray, noses forward
  slotPos(i, n) { return this.tray.localToWorld(new V3((i - (n - 1) / 2) * 0.075, 1.02 + i * 0.012, 0.01)); }
  restQuat() { return this.kit.quatWorld([0.05, 0, 0]); }

  setup() {
    for (const pl of this.planes) { pl.passed = new Set(); pl.landed = false; }
    this.flights = []; this.perfect = 0;
    for (const h of this.hoops) h.t0 = this.game.phys.time;   // every player meets the bobbing hoop at the same height
  }

  // ------------------------------------------------------------------ flight (120 Hz)
  flight(dt) {
    for (const h of this.hoops) if (h.bob) {
      h.cur.y = this.bobY(h, this.game.phys.time + dt);
      const w = this.kit.toWorld(h.cur); h.thing.body.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z });
      if (this._near !== false) this.drawCords(h);
    }
    for (const pl of this.planes) {
      if (pl.state !== 'flying') continue;
      const b = pl.body, t = b.translation(), lv = b.linvel();
      const p0 = new V3(t.x, t.y, t.z), v = new V3(lv.x, lv.y, lv.z);
      if (!Number.isFinite(p0.x + v.x)) continue;
      const loc = this.kit.toLocal(p0);
      if (!pl.landed && loc.y < FLOOR_Y + 0.05) pl.landed = true;     // on the floor: it just slides now
      if (pl.landed) continue;
      const r = b.rotation(), q = new Q(r.x, r.y, r.z, r.w);
      airStep(v, q, dt);
      b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
      b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      b.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
      // through a hoop? (its path crossing the hoop's disc)
      const p1 = p0.clone().addScaledVector(v, dt), l1 = this.kit.toLocal(p1);
      this.hoops.forEach((h, i) => {
        if (pl.passed.has(i)) return;
        const d0 = loc.z - h.c.z, d1 = l1.z - h.c.z;
        if (d0 * d1 > 0 || d0 === d1) return;
        const at = loc.clone().lerp(l1, d0 / (d0 - d1));
        if (Math.hypot((at.x - h.cur.x) / h.r, (at.y - h.cur.y) / h.ry) > 1) return;
        pl.passed.add(i);
        const w = this.kit.toWorld(h.cur);
        this.award(h.pts, h.label, w.clone().add(new V3(0, h.ry + 0.15, 0)));
        this.game.audio?.play('ding', { pos: w });
        this.game.fx?.burst?.('sparkle', w, this.pal[h.col]);
        if (pl.passed.size === this.hoops.length) {
          this.perfect++;
          if (this.perfect === this.info.items && pl.throwN === this.info.items) this.makeAce(w.clone().add(new V3(0, 0.5, 0)));
          else this.game.fx?.say?.('All three hoops!', w.clone().add(new V3(0, 0.45, 0)));
        }
      });
    }
  }

  afterThrow(pl) {
    if (pl.kind !== 'plane') return;
    const l = this.kit.toLocal(pl.position);
    let landing = '';
    if (l.y < FLOOR_Y + 0.12 && Math.abs(l.x) < MAT.w / 2 && l.z < MAT.z0 && l.z > MAT.z1) {
      const eye = Math.hypot(l.x - MAT.eye.x, l.z - MAT.eye.z) < MAT.eyeR;
      landing = eye ? 'bullseye' : 'mat';
      this.award(eye ? 6 : 3, eye ? 'bullseye landing!' : 'on the mat', pl.position.clone().add(new V3(0, 0.4, 0)));
      hitSpark(this, pl.position, eye ? this.pal.gold : this.pal.cream);
    }
    this.flights.push(pl.passed.size + (landing ? ` + ${landing}` : ''));
    this.detail = 'hoops ' + this.flights.join(', ');
    if (this.ace) this.clear();
  }

  // The aim helper assumes a thrown ball, so it is given the point a ball would have to reach for a plane thrown at a
  // gentle glide to pass the first hoop. A good plane throw then gets almost no change; a poor one a small nudge.
  aimTargets() {
    const h = this.hoops[0], rel = this.kit.toWorld([0, 1.45, this.line - 0.1]);
    const t = rel.distanceTo(h.w) / (this.L.ref?.V || 4.4);
    return [h.w.clone().add(new V3(0, -(9.81 * t * t / 2) + 0.05, 0))];
  }

  // ------------------------------------------------------------------ a scripted player
  // Works out (like a person after a few practice throws) the throw that threads the hoops, then throws it with the
  // plane pointing along the throw. Aim, speed and how level the wings are vary with skill. With the bobbing hoop they
  // pick the best height to meet it at (the top or bottom of its ride, where it is slowest) and wait for that moment,
  // a little early or late by skill.
  async bot(d, skill, rnd) {
    const sx = this.side || 1, side = sx === -1 ? 'left' : 'right', h = d.hand(side);
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const ready = this.kit.toWorld([0.1 * sx, 1.45, this.line - 0.12]);
      await d.grab(side, it, ready);
      // point the plane down the tent first, then plan from where it really sits in the hand
      const guess = this.kit.toWorld([0, 1.2, this.hoops[1].c.z]).sub(ready);
      await d.move(side, ready, 0.2, this.lookQ(guess));
      const plan = this.bestPlan(h.holdPoint().clone());
      const v = botNoise(plan.v, skill, rnd);
      // the wrist: nose along the throw, wings a little off level for less practised throwers
      const roll = g() * (0.1 + (1 - skill) * 0.08), pitch = g() * (0.05 + (1 - skill) * 0.03);
      const q = this.lookQ(v).multiply(new Q().setFromEuler(new THREE.Euler(pitch, 0, roll)));
      await d.move(side, ready, 0.15, q);
      if (plan.bob) {
        // wait so the bobbing hoop is at the planned height when the plane gets there
        const hb = plan.bob.h, lead = 0.32 + 0.012 + 2 / 72 + plan.bob.t + g() * (0.02 + (1 - skill) * 0.1);
        const P = hb.bob.P, ph = ((this.game.phys.time + lead - hb.t0) % P + P) % P, want = plan.bob.phase * P;
        const wait = ((want - ph) % P + P) % P;
        if (wait > 0.02) await d.wait(side, wait);
      }
      await d.throwVel(side, v, { late: 0.012, dur: 0.32 });
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.0, this.line]), 0.2);
      await this.botWaitSettled(d);
    }
  }
  lookQ(dir) {
    const z = dir.clone().normalize().negate();
    let x = new V3().crossVectors(UP, z); if (x.lengthSq() < 1e-8) x = new V3(1, 0, 0); x.normalize();
    return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V3().crossVectors(z, x), z));
  }
  // fly a plane in your head (hoops at heights ys): the summed squared miss over the hoops
  predict(p0, v0, ys) { return this.fly(p0, v0, null, false, ys).miss.reduce((s, m) => s + m * m, 0); }
  // the in-game air model without the physics: each hoop's miss (1 = on the rim, >1 outside), when it gets there, where it lands
  fly(p0, v0, q0 = null, full = false, ys = null) {
    const p = p0.clone(), v = v0.clone(), q = q0 ? q0.clone() : this.lookQ(v0), dt = 1 / 120;
    const miss = this.hoops.map(() => 9), when = this.hoops.map(() => 0);
    let lp = this.kit.toLocal(p);
    for (let i = 0; i < 900; i++) {
      airStep(v, q, dt);
      v.y -= 9.81 * dt;
      p.addScaledVector(v, dt);
      const l = this.kit.toLocal(p);
      this.hoops.forEach((h, k) => {
        if ((lp.z - h.c.z) * (l.z - h.c.z) <= 0 && lp.z !== l.z) {
          const at = lp.clone().lerp(l, (lp.z - h.c.z) / (lp.z - l.z)), y = ys ? ys[k] : h.c.y;
          const m = Math.hypot((at.x - h.c.x) / h.r, (at.y - y) / h.ry);
          if (m < miss[k]) { miss[k] = m; when[k] = (i + 1) * dt; }
        }
      });
      lp = l;
      if (l.y < FLOOR_Y + 0.05 || (!full && l.z < this.hoops[this.hoops.length - 1].c.z - 0.2)) break;
    }
    return { miss: miss.map(m => Math.min(m, 3)), when, land: lp };
  }
  // the best plan: for fixed hoops one throw; with a bobbing hoop, the best of meeting it at the top, the bottom or in the middle
  bestPlan(p0) {
    const key = this.line + ':' + this.side;
    if (this._plan?.key === key) return this._plan.plan;
    const bi = this.hoops.findIndex(h => h.bob);
    let plan;
    if (bi < 0) plan = { v: this.planThrow(p0, null).v };
    else {
      const hb = this.hoops[bi];
      for (const [phase, dy] of [[0.25, hb.bob.A], [0.75, -hb.bob.A], [0, 0]]) {
        const ys = this.hoops.map(h => h.c.y); ys[bi] += dy;
        const r = this.planThrow(p0, ys);
        // the top or bottom of its ride (slow there) unless meeting it in the middle is the better line
        if (!plan || r.e < plan.e - 0.02) plan = { v: r.v, e: r.e, bob: { h: hb, phase, t: this.fly(p0, r.v, null, false, ys).when[bi] } };
      }
    }
    this._plan = { key, plan };
    return plan;
  }
  // the throw (speed and climb angle, aimed straight down the tent) that threads the hoops best
  planThrow(p0, ys) {
    const aimX = this.kit.toWorld([this.hoops[1].c.x, 0, this.hoops[1].c.z]);
    const yaw = Math.atan2(aimX.x - p0.x, -(aimX.z - p0.z));
    const mk = (V, pitch) => new V3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(V);
    let best = null;
    for (let V = 3.2; V <= 6.01; V += 0.2) for (let a = -0.15; a <= 0.451; a += 0.05) {
      const e = this.predict(p0, mk(V, a), ys);
      if (!best || e < best.e) best = { e, V, a };
    }
    for (const [sV, sa] of [[0.1, 0.025], [0.04, 0.01], [0.015, 0.004]]) for (let dV = -sV; dV <= sV * 1.01; dV += sV / 2) for (let da = -sa; da <= sa * 1.01; da += sa / 2) {
      const e = this.predict(p0, mk(best.V + dV, best.a + da), ys);
      if (e < best.e) best = { e, V: best.V + dV, a: best.a + da };
    }
    return { v: mk(best.V, best.a), e: best.e };
  }
}

// LASER MIRRORS: a brass laser on a swivel stands in front of you in an Art Deco hall of mirrors. Grab the handle at its
// back and steer (it turns like a tiller: move the handle left and the nose swings right), then pull the trigger: a
// pulse of ruby light shoots out and bounces off the mirrors, drawn as a bright line along its path for a moment. Gold
// sunburst targets light up and chime when the beam passes through them. Some stand in plain view; others hide behind
// painted screens and can only be reached off one mirror, or two. The dots on each target's crest say how many bounces
// it needs. Seven pulses.
// Real-life trick (a laser pointer and a mirror, or a pool table cushion): the angle in equals the angle out. Put the
// little aiming dot on the mirror first, then turn a hair at a time; far targets need tiny moves, because a small turn
// at the laser is a big miss after a long bounced path.
// Here: the light is instant, traced in the plane of the beam (all mirrors stand upright, the laser only turns left and
// right), mirrors silvered on both faces, screens and walls stop it, the targets let it through (one pulse can light two).
// The swing of the turning mirrors and everything else is a fixed rhythm, the same for everyone.
// Points: a target in plain view 10, one bounce 18, two bounces 26 (the pair behind the prism 7 each); lighting two or more with one pulse +8. A turn is
// capped at 99.
// ACE: light the hidden target that needs three bounces (in its little vault at the back). It is always 100.
// Layouts: MIRROR HALL (seven fixed mirrors, three screens); ROTATING MIRRORS (two mirrors swing slowly back and forth
// on a fixed rhythm: catch them at the right moment); PRISM ROOM (a glass prism splits the beam in two: one pulse
// through it can light a pair).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.55;                                     // everyone stands here: the laser's handle has to be in reach
const BY = 1.12;                                        // the beam's height (booth-local)
const PIV = new V3(0, BY, 0);                           // the swivel (booth-local)
const TILLER = 0.24, HANDLE_DY = -0.05;                 // the handle sits this far behind the swivel, a little lower
const NOSE = 0.3;                                       // the beam leaves this far in front of the swivel
const YAW_MAX = 1.25;                                   // how far it turns each way (rad)
const GRAB_R = 0.12;
const LIFT_MIN = -0.06, LIFT_MAX = 0.12;                // the handle rises or drops this much to fit the player (m)
const PULSES = 7, COOL = 0.7, SHOW = 0.85;              // pulses per turn, time between pulses, how long a beam shows (s)
const XW = 2.12, ZB = -6.05, ZF = 0.8;                  // the hall's walls (beam stops)
const PTS = { 0: 10, 1: 18, 2: 26 }, COMBO = 8;
const MW = 0.22;                                        // mirror half-width
const MAXLEG = 12;

// Layouts. mirrors: id, x, z, half-width; a mirror's angle comes from the chain it serves (it bisects the way in and the
// way out), so every target has a true path. chains: [from, mirror ids..., target id] where from is 'L' (the laser) or
// 'P+' / 'P-' (a branch out of the prism). screens: [x0, z0, x1, z1]. targets: id, x, z, r, bounces, ace.
// swing (a turning mirror): [amplitude rad, period s, phase s]. prism: x, z, r, split (rad each way).
const LAYOUTS = [
  { name: 'Mirror Hall',
    targets: [
      { id: 't1', x: -0.45, z: -2.4, r: 0.12, b: 0 }, { id: 't2', x: 0.55, z: -3.3, r: 0.12, b: 0 },
      { id: 't3', x: -1.5, z: -4.6, r: 0.11, b: 1 }, { id: 't4', x: 1.5, z: -4.8, r: 0.11, b: 1 },
      { id: 't5', x: 0.2, z: -5.3, r: 0.1, b: 2 }, { id: 'ace', x: -1.25, z: -5.68, r: 0.075, b: 3, ace: true },
    ],
    mirrors: [{ id: 'm1', x: -1.75, z: -1.9 }, { id: 'm2', x: 1.8, z: -2.2 }, { id: 'm3', x: 1.95, z: -3.9 }, { id: 'm4', x: -1.95, z: -4.0 },
      { id: 'a1', x: -1.95, z: -2.9 }, { id: 'a2', x: 1.95, z: -4.95 }, { id: 'a3', x: 1.15, z: -5.75 }],
    chains: [['L', 'm1', 't3'], ['L', 'm2', 't4'], ['L', 'm3', 'm4', 't5'], ['L', 'a1', 'a2', 'a3', 'ace']],
    screens: [[-1.35, -3.0, 0.25, -3.0], [0.85, -3.6, 1.45, -3.6], [-0.6, -4.6, 0.9, -4.6], [-1.65, -5.42, -0.85, -5.42], [-1.65, -5.42, -1.65, -6.05]] },
  { name: 'Rotating Mirrors',
    targets: [
      { id: 't1', x: 0.6, z: -2.3, r: 0.12, b: 0 }, { id: 't2', x: -0.7, z: -3.4, r: 0.12, b: 0 },
      { id: 't3', x: -1.55, z: -5.0, r: 0.11, b: 1 }, { id: 't4', x: 1.6, z: -4.5, r: 0.11, b: 1 },
      { id: 't5', x: -0.3, z: -5.55, r: 0.1, b: 2 }, { id: 'ace', x: 1.3, z: -5.72, r: 0.075, b: 3, ace: true },
    ],
    mirrors: [{ id: 'r1', x: -1.85, z: -2.2, swing: [0.3, 6, 0] }, { id: 'r2', x: 1.85, z: -2.9, swing: [0.3, 6, 3] },
      { id: 'm3', x: 1.95, z: -3.7 }, { id: 'm4', x: -1.95, z: -4.3 }, { id: 'a1', x: -1.95, z: -1.3 }, { id: 'a2', x: 1.95, z: -4.7 }, { id: 'a3', x: 0.35, z: -5.85 }],
    chains: [['L', 'r1', 't3'], ['L', 'r2', 't4'], ['L', 'm3', 'm4', 't5'], ['L', 'a1', 'a2', 'a3', 'ace']],
    screens: [[-1.3, -3.9, 0.3, -3.9], [0.95, -3.55, 1.5, -3.55], [-0.85, -5.0, 0.4, -5.0], [1.02, -5.4, 1.65, -5.4], [1.65, -5.4, 1.65, -6.05]] },
  { name: 'Prism Room', prism: { x: 0, z: -2.0, r: 0.05, split: 0.4 },
    targets: [
      { id: 't1', x: -0.95, z: -1.7, r: 0.12, b: 0 }, { id: 't2', x: 1.0, z: -2.6, r: 0.12, b: 0 },
      { id: 'p1', x: -1.012, z: -4.395, r: 0.08, b: 0, prism: true, pts: 7 }, { id: 'p2', x: 1.012, z: -4.395, r: 0.08, b: 0, prism: true, pts: 7 },
      { id: 't5', x: -1.8, z: -5.0, r: 0.1, b: 1 }, { id: 't6', x: 0.3, z: -5.6, r: 0.1, b: 2 },
      { id: 'ace', x: 1.4, z: -5.75, r: 0.07, b: 3, ace: true },
    ],
    mirrors: [{ id: 'm1', x: -1.95, z: -2.8 }, { id: 'm2', x: 1.95, z: -2.9 }, { id: 'm3', x: -1.95, z: -4.6 },
      { id: 'a1', x: -1.95, z: -1.4 }, { id: 'a2', x: 1.95, z: -4.3 }, { id: 'a3', x: 0.5, z: -5.85 }],
    chains: [['L', 'm1', 't5'], ['L', 'm2', 'm3', 't6'], ['L', 'a1', 'a2', 'a3', 'ace']],
    screens: [[-0.86, -3.9, -1.55, -3.9], [0.86, -3.9, 1.25, -3.9], [-0.3, -5.0, 0.9, -5.0], [1.02, -5.4, 1.7, -5.4], [1.02, -5.4, 1.02, -5.68], [1.7, -5.4, 1.7, -6.05]] },
];

const AY = new V3(0, 1, 0);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const dirOf = yaw => ({ x: Math.sin(yaw), z: -Math.cos(yaw) });
const norm = v => { const l = Math.hypot(v.x, v.z) || 1; return { x: v.x / l, z: v.z / l }; };
const rot = (v, a) => ({ x: v.x * Math.cos(a) - v.z * Math.sin(a), z: v.x * Math.sin(a) + v.z * Math.cos(a) });
// ray (o, d) against segment a-b: distance along the ray or null
function raySeg(o, d, a, b) {
  const ex = b.x - a.x, ez = b.z - a.z, den = d.x * ez - d.z * ex;
  if (Math.abs(den) < 1e-9) return null;
  const wx = a.x - o.x, wz = a.z - o.z;
  const t = (wx * ez - wz * ex) / den, u = (wx * d.z - wz * d.x) / den;
  return t > 1e-6 && u >= 0 && u <= 1 ? t : null;
}
// ray against a circle: [entry, exit] distances or null
function rayCircle(o, d, c, r) {
  const fx = o.x - c.x, fz = o.z - c.z, b = fx * d.x + fz * d.z, cc = fx * fx + fz * fz - r * r, disc = b * b - cc;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  return [-b - s, -b + s];
}

export default class LaserMirrors extends Booth {
  static info = {
    id: 'lasers', name: 'Laser Mirrors', icon: 'star',
    how: 'Grab the laser\'s handle to aim, pull the trigger to fire. Bounce the beam off the mirrors onto the gold suns!',
    ace: 'Light the hidden sun that needs three bounces',
    tip: 'Hold the handle and steer. The dots on a sun say how many bounces it needs.',
    items: PULSES, shell: { w: 4.4, d: 6.2, counter: false }, wrap: 1.3, settleMax: 3,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  // ------------------------------------------------------------------ build
  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.tg = L.targets.map((t, i) => ({ ...t, i, lit: false, glow: 0, spin: 0 }));
    this.mirrors = L.mirrors.map(m => ({ ...m, hw: m.hw || MW, base: 0 }));
    this.screens = L.screens.map(([x0, z0, x1, z1]) => ({ a: { x: x0, z: z0 }, b: { x: x1, z: z1 } }));
    this.orient();
    this.buildHall();
    this.buildLaser();
    this.buildTargets();
    this.buildMirrors();
    this.buildBeam();
    this.deco();
    this.yaw = this.tYaw = 0; this.tiller = null; this.cool = 0; this.beamT = 0;
    this.poseLaser();
  }

  // every mirror bisects the way in and the way out of its chain (so each target has a true path)
  orient() {
    const L = this.L, byId = id => this.mirrors.find(m => m.id === id) || this.tg.find(t => t.id === id);
    for (const ch of L.chains) {
      let prev = ch[0] === 'L' ? { x: PIV.x, z: PIV.z } : { x: L.prism.x, z: L.prism.z };
      for (let i = 1; i < ch.length - 1; i++) {
        const m = byId(ch[i]), next = byId(ch[i + 1]);
        const a = norm({ x: prev.x - m.x, z: prev.z - m.z }), b = norm({ x: next.x - m.x, z: next.z - m.z });
        const n = norm({ x: a.x + b.x, z: a.z + b.z });
        m.base = Math.atan2(n.x, n.z);      // the mirror's normal (yaw: 0 faces +z, toward you)
        prev = m;
      }
    }
  }
  mirrorAngle(m, s) { return m.swing ? m.base + m.swing[0] * Math.sin(2 * Math.PI * (s + m.swing[2]) / m.swing[1]) : m.base; }
  mirrorEnds(m, s) {
    const a = this.mirrorAngle(m, s), tx = Math.cos(a), tz = -Math.sin(a);   // along the glass (perpendicular to the normal)
    return { a: { x: m.x - tx * m.hw, z: m.z - tz * m.hw }, b: { x: m.x + tx * m.hw, z: m.z + tz * m.hw }, n: { x: Math.sin(a), z: Math.cos(a) } };
  }

  // ------------------------------------------------------------------ the light
  // Trace a pulse fired at `yaw` at rhythm time `s`: legs (2D points), the targets it passes through (with how many
  // bounces it had made), where it ended.
  trace(yaw, s = this.clock || 0) {
    const L = this.L, legs = [], hits = [], ends = this.mirrors.map(m => this.mirrorEnds(m, s));
    const d0 = dirOf(yaw);
    const queue = [{ o: { x: PIV.x + d0.x * NOSE, z: PIV.z + d0.z * NOSE }, d: d0, b: 0, prism: false, len: 0 }];
    let n = 0;
    while (queue.length && n < MAXLEG) {
      const r = queue.shift(); n++;
      let best = Infinity, what = null, idx = -1;
      ends.forEach((e, i) => { const t = raySeg(r.o, r.d, e.a, e.b); if (t != null && t < best) { best = t; what = 'mirror'; idx = i; } });
      for (const sc of this.screens) { const t = raySeg(r.o, r.d, sc.a, sc.b); if (t != null && t < best) { best = t; what = 'screen'; } }
      if (L.prism && !r.prism) { const c = rayCircle(r.o, r.d, L.prism, L.prism.r); if (c && c[0] > 1e-4 && c[0] < best) { best = c[0]; what = 'prism'; } }
      // the hall's walls
      for (const [t, w] of [[r.d.x > 0 ? (XW - r.o.x) / r.d.x : r.d.x < 0 ? (-XW - r.o.x) / r.d.x : Infinity, 'wall'], [r.d.z < 0 ? (ZB - r.o.z) / r.d.z : r.d.z > 0 ? (ZF - r.o.z) / r.d.z : Infinity, 'wall']])
        if (t > 1e-6 && t < best) { best = t; what = w; }
      const e = { x: r.o.x + r.d.x * best, z: r.o.z + r.d.z * best };
      for (const t of this.tg) { const c = rayCircle(r.o, r.d, t, t.r); if (c && c[1] > 0 && c[0] < best) hits.push({ t, b: r.b, at: Math.max(0, c[0]) + r.len }); }
      legs.push({ a: r.o, b: e, what, bounce: r.b });
      if (what === 'mirror') {
        const nn = ends[idx].n, dot = r.d.x * nn.x + r.d.z * nn.z;
        queue.push({ o: e, d: norm({ x: r.d.x - 2 * dot * nn.x, z: r.d.z - 2 * dot * nn.z }), b: r.b + 1, prism: r.prism, len: r.len + best });
      } else if (what === 'prism') {
        const P = L.prism;
        legs[legs.length - 1].b = { x: P.x, z: P.z };
        for (const sg of [1, -1]) queue.push({ o: { x: P.x, z: P.z }, d: rot(r.d, sg * P.split), b: r.b, prism: true, len: r.len + best, from: 'prism' });
      }
    }
    return { legs, hits, aimEnd: legs[0]?.b };
  }

  // ------------------------------------------------------------------ the hall
  buildHall() {
    const k = this.kit, p = this.pal, C = c => new THREE.Color(c);
    // a checkered marble floor in terracotta and cream, a teal border
    for (let i = 0; i < 10; i++) for (let j = 0; j < 14; j++)
      k.box(0.42, 0.02, 0.42, [-1.89 + i * 0.42, 0.11, -0.4 - j * 0.42], decoTint((i + j) % 2 ? p.cream : C(p.red).lerp(C(p.cream), 0.35), i * 14 + j, 0.07), { ground: false, shade: 0 });
    k.box(4.3, 0.012, 0.08, [0, 0.125, -0.25], p.trim, { ground: false });
    // the back wall: a stepped Art Deco facade with a gold sunburst and chevrons
    k.box(4.4, 2.6, 0.08, [0, 1.3, ZB - 0.07], p.wall, {});
    for (let j = 0; j < 3; j++) k.box(4.4 - j * 0.9, 0.12, 0.1, [0, 2.6 + j * 0.12, ZB - 0.07], j % 2 ? p.gold : p.trim);
    for (let i = 0; i < 13; i++) {
      const a = Math.PI * (i + 0.5) / 13, len = i % 2 ? 0.55 : 0.75;
      k.box(0.04, len, 0.02, [Math.cos(a) * (0.2 + len / 2), 1.65 + Math.sin(a) * (0.2 + len / 2), ZB - 0.02], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
    }
    k.cyl(0.2, 0.2, 0.03, [0, 1.65, ZB - 0.02], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box(0.18, 0.03, 0.012, [-1.9 + i * 0.475 + s * 0.06, 0.55, ZB - 0.02], p.gold, { rot: [0, 0, s * 0.6], ground: false });
    // chrome columns down both sides
    for (const s of [-1, 1]) for (let j = 0; j < 4; j++) {
      const z = -1.0 - j * 1.6;
      k.cyl(0.06, 0.07, 2.2, [s * 2.08, 1.2, z], p.white, { seg: 12 });
      k.box(0.18, 0.08, 0.18, [s * 2.08, 2.34, z], p.gold);
      k.box(0.18, 0.06, 0.18, [s * 2.08, 0.15, z], p.trim);
    }
    // the screens: folding Deco screens in teal with gold chevrons (they stop the beam; you can see over them)
    for (const sc of this.screens) {
      const dx = sc.b.x - sc.a.x, dz = sc.b.z - sc.a.z, len = Math.hypot(dx, dz), ang = Math.atan2(-dz, dx);
      const n = Math.max(1, Math.round(len / 0.36)), pw = len / n;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n, x = sc.a.x + dx * u, z = sc.a.z + dz * u;
        k.box(pw * 0.96, 1.3, 0.035, [x, 0.12 + 0.65, z], i % 2 ? p.trim : p.teal, { rot: [0, ang, 0] });
        for (let c = 0; c < 3; c++) for (const s of [-1, 1]) {
          const off = new V3(s * pw * 0.16, 0, 0.02).applyAxisAngle(AY, ang);
          k.box(pw * 0.36, 0.025, 0.01, [x + off.x, 0.55 + c * 0.32, z + off.z], p.gold, { rot: [0, ang, 0], ground: false });
        }
        k.box(pw * 0.98, 0.04, 0.05, [x, 1.44, z], p.gold, { rot: [0, ang, 0] });
      }
    }
    // the prism on a chrome plinth
    if (this.L.prism) {
      const P = this.L.prism;
      k.cyl(0.1, 0.13, BY - 0.25, [P.x, (BY - 0.25) / 2 + 0.1, P.z], p.white, { seg: 12 });
      k.cyl(0.14, 0.14, 0.04, [P.x, BY - 0.15, P.z], p.gold, { seg: 12 });
      this.prismMesh = new THREE.Mesh(new THREE.CylinderGeometry(P.r * 1.15, P.r * 1.15, 0.24, 3), this.game.material(p.glass, 'glass'));
      this.prismMesh.position.set(P.x, BY, P.z); this.root.add(this.prismMesh);
      k.cone(0.05, 0.08, [P.x, BY + 0.2, P.z], p.gold, { seg: 3 });
    }
  }

  // ---- round six: the canyon beyond the hall, a sunburst gate, sconces on the columns, a dressed pedestal
  deco() {
    const k = this.kit, p = this.pal;
    decoCanyon(k, p, { x0: -2.6, x1: 2.6, z: ZB - 0.35, h: 3.1, seed: 2 + this.variant, towers: [[-1.55, 4.1], [1.75, 3.6]] });
    decoGate(k, p, { w: 4.46, z: -1.35, h: 2.4, rays: 17 });
    // fan sconces on the chrome columns, facing into the hall (teal glass, gold rays)
    for (const s of [-1, 1]) for (let j = 0; j < 4; j++) {
      const z = -1.0 - j * 1.6, x = s * 2.0;
      k.box(0.03, 0.2, 0.1, [x, 1.85, z], p.trim, {});
      k.cyl(0.035, 0.05, 0.1, [x - s * 0.02, 1.98, z], p.accent, { seg: 8, glow: true });
      for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.32; k.box(0.012, 0.12, 0.008, [x - s * 0.03, 2.07 + Math.cos(a) * 0.06, z + Math.sin(a) * 0.06], p.gold, { rot: [a, 0, 0], ground: false }); }
      k.torus(0.075, 0.006, [s * 2.08, 1.6, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 3 });
    }
    // the pedestal: four stepped gold fins round the column and a glowing teal ring at its foot
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4, c = Math.cos(a), sn = Math.sin(a);
      for (let j = 0; j < 3; j++) k.box(0.014, 0.26 - j * 0.07, 0.05 - j * 0.008, [PIV.x + c * (0.1 + j * 0.018), 0.36 - j * 0.035, PIV.z + sn * (0.1 + j * 0.018)], j % 2 ? p.trim : p.gold, { rot: [0, -a, 0] });
    }
    k.torus(0.215, 0.01, [PIV.x, 0.225, PIV.z], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 28, tseg: 4, glow: true });
    // a chevron frieze along the top of the back wall's facade
    for (const s of [-1, 1]) decoChevrons(k, p, s > 0 ? 1.05 : -2.1, s > 0 ? 2.1 : -1.05, 2.45, ZB - 0.02, 0.35);
  }

  // ---- the laser: a stepped pedestal with a ring of pulse lamps; the brass laser turns on it
  buildLaser() {
    const k = this.kit, p = this.pal;
    k.cyl(0.2, 0.24, 0.1, [PIV.x, 0.17, PIV.z], p.trim, { seg: 8, collide: true, mat: 'wood' });
    k.cyl(0.08, 0.11, BY - 0.38, [PIV.x, (BY - 0.38) / 2 + 0.2, PIV.z], p.white, { seg: 8, collide: true, mat: 'metal' });
    for (let j = 0; j < 3; j++) k.cyl(0.16 - j * 0.03, 0.16 - j * 0.03, 0.035, [PIV.x, BY - 0.2 + j * 0.035, PIV.z], j % 2 ? p.gold : p.trim, { seg: 16 });
    this.turret = new THREE.Group(); this.turret.position.copy(PIV); this.root.add(this.turret);
    this.hdy = HANDLE_DY;
    this.turretMesh = new THREE.Mesh(this.turretGeo(this.hdy), this.game.material(0, 'vertex'));
    this.turret.add(this.turretMesh);
    // the pulse lamps: one per pulse left
    this.lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.016, 8, 6), new THREE.MeshBasicMaterial({ color: p.red }), PULSES);
    const m = new THREE.Matrix4();
    for (let i = 0; i < PULSES; i++) { const a = (i + 0.5) / PULSES * Math.PI * 2; this.lamps.setMatrixAt(i, m.makeTranslation(PIV.x + Math.sin(a) * 0.135, BY - 0.13, PIV.z + Math.cos(a) * 0.135)); }
    this.lamps.frustumCulled = false; this.root.add(this.lamps);
    // the aiming dot (where the beam would first land)
    this.dot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), new THREE.MeshBasicMaterial({ color: p.red, transparent: true, opacity: 0.85 }));
    this.dot.visible = false; this.root.add(this.dot);
  }
  // the brass laser with its handle hdy below the beam (rebuilt when the handle is lifted for a new player). The beam
  // leaves the red lens at the nose, on the barrel's own axis.
  turretGeo(hdy) {
    const p = this.pal, hz = TILLER, a0 = new V3(0, 0, 0.06), a1 = new V3(0, hdy + 0.01, hz + 0.03), arm = a1.clone().sub(a0);
    return merged([
      { geom: new THREE.CylinderGeometry(0.075, 0.075, 0.03, 18), color: p.gold, pos: [0, -0.1, 0] },
      { geom: new THREE.BoxGeometry(0.06, 0.08, 0.06), color: p.trim, pos: [0, -0.055, 0] },
      { geom: new THREE.CylinderGeometry(0.042, 0.05, 0.36, 18), color: p.gold, pos: [0, 0, -0.06], rot: [Math.PI / 2, 0, 0] },
      ...[-0.17, -0.11, -0.05, 0.01].map((z, i) => ({ geom: new THREE.CylinderGeometry(0.062 - i * 0.004, 0.062 - i * 0.004, 0.012, 18), color: i % 2 ? p.white : p.trim, pos: [0, 0, z], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.CylinderGeometry(0.03, 0.045, 0.06, 16), color: p.white, pos: [0, 0, -0.26], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.024, 12, 8), color: p.red, pos: [0, 0, -0.29], glow: true },
      { geom: new THREE.BoxGeometry(0.006, 0.05, 0.2), color: p.gold, pos: [0, 0.055, -0.06] },
      { geom: new THREE.CylinderGeometry(0.012, 0.012, arm.length(), 8), color: p.white, pos: a0.clone().add(a1).multiplyScalar(0.5).toArray(), rot: [Math.atan2(arm.z, arm.y), 0, 0] },
      { geom: new THREE.CylinderGeometry(0.022, 0.022, 0.12, 12), color: p.red, pos: [0, hdy, hz], rot: [0, 0, Math.PI / 2] },
      ...[-1, 1].map(s => ({ geom: new THREE.SphereGeometry(0.026, 10, 8), color: p.gold, pos: [s * 0.065, hdy, hz] })),
    ]);
  }
  // Fit the handle to the player: a little higher for a tall adult, a little lower for a small one. Only the handle moves
  // (the beam stays at the targets' height, so the shots are the same for everyone).
  fitHandle() {
    const hdy = HANDLE_DY + clamp(this.fitY || 0, LIFT_MIN, LIFT_MAX);
    if (Math.abs(hdy - this.hdy) < 0.005) return;
    this.hdy = hdy;
    const old = this.turretMesh.geometry;
    this.turretMesh.geometry = this.turretGeo(hdy);
    old.dispose();
  }

  // ---- the gold sunburst targets on posts, with a crest above that shows its bounces as dots (seen over the screens)
  buildTargets() {
    const k = this.kit, p = this.pal;
    for (const t of this.tg) {
      k.cyl(0.015, 0.02, BY - 0.16, [t.x, (BY - 0.16) / 2 + 0.1, t.z], p.white, { seg: 8 });
      k.cyl(0.08, 0.1, 0.04, [t.x, 0.14, t.z], p.trim, { seg: 10 });
      k.cyl(0.008, 0.008, 0.45, [t.x, BY + 0.32, t.z], p.gold, { seg: 6 });
      // crest: a little fan facing you with the bounce dots (a star for the ace)
      for (let i = 0; i < 7; i++) { const a = Math.PI * (i + 0.5) / 7; k.box(0.012, 0.09, 0.008, [t.x + Math.cos(a) * 0.07, BY + 0.55 + Math.sin(a) * 0.07, t.z], t.ace ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
      k.cyl(0.05, 0.05, 0.015, [t.x, BY + 0.55, t.z], t.ace ? p.gold : p.trim, { rot: [Math.PI / 2, 0, 0], seg: 14, ground: false });
      const dots = t.ace ? 3 : t.b;
      for (let j = 0; j < dots; j++) k.sphere(0.012, [t.x + (j - (dots - 1) / 2) * 0.03, BY + 0.56, t.z + 0.01], t.ace ? p.red : p.white, { glow: true, seg: 6, ground: false });
      if (t.prism) k.cone(0.02, 0.03, [t.x, BY + 0.6, t.z + 0.012], p.glass, { seg: 3, glow: true, ground: false });
    }
    // the suns themselves (they spin when lit) and their glow
    const sun = sunGeo(p, false), sunAce = sunGeo(p, true);
    this.suns = new THREE.InstancedMesh(sun, this.game.material(0, 'vertex'), this.tg.length);
    this.aceSun = new THREE.Mesh(sunAce, this.game.material(0, 'vertex'));
    this.haloMat = new THREE.MeshBasicMaterial({ color: p.bulb2, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
    this.halos = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), this.haloMat, this.tg.length);
    for (const m of [this.suns, this.halos]) { m.frustumCulled = false; this.root.add(m); }
    this.root.add(this.aceSun);
  }

  // ---- mirrors: silvered panes in stepped gold frames on chrome stands; the turning ones are their own meshes
  buildMirrors() {
    const p = this.pal;
    this.mirrorGeo = hw => merged([
      { geom: new THREE.BoxGeometry(hw * 2, 0.5, 0.02), color: p.ice ?? p.glass, glow: true },
      { geom: new THREE.BoxGeometry(hw * 2 + 0.05, 0.03, 0.035), color: p.gold, pos: [0, 0.26, 0] },
      { geom: new THREE.BoxGeometry(hw * 2 + 0.05, 0.03, 0.035), color: p.gold, pos: [0, -0.26, 0] },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.03, 0.55, 0.035), color: p.gold, pos: [s * (hw + 0.012), 0, 0] })),
      { geom: new THREE.BoxGeometry(hw * 1.2, 0.04, 0.03), color: p.trim, pos: [0, 0.3, 0] },
      { geom: new THREE.BoxGeometry(hw * 0.6, 0.04, 0.03), color: p.gold, pos: [0, 0.34, 0] },
      { geom: new THREE.BoxGeometry(hw * 1.6, 0.012, 0.024), color: p.white, pos: [0, 0.18, 0], glow: true },
    ]);
    this.mirrorMeshes = [];
    for (const m of this.mirrors) {
      const k = this.kit;
      k.cyl(0.018, 0.022, BY - 0.36, [m.x, (BY - 0.36) / 2 + 0.11, m.z], p.white, { seg: 8 });
      k.cyl(0.1, 0.12, 0.05, [m.x, 0.14, m.z], p.trim, { seg: 10 });
      const mesh = new THREE.Mesh(this.mirrorGeo(m.hw), this.game.material(0, 'vertex'));
      mesh.position.set(m.x, BY, m.z); mesh.rotation.y = m.base;
      this.root.add(mesh); m.mesh = mesh;
      if (m.swing) k.cyl(0.13, 0.13, 0.02, [m.x, 0.18, m.z], p.gold, { seg: 16 });   // a turntable under a turning mirror
    }
  }

  // ---- the beam: thin glowing rods along each leg (one instanced mesh) and a soft wide glow round them
  buildBeam() {
    const p = this.pal;
    this.beamMat = new THREE.MeshBasicMaterial({ color: p.red, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
    this.beamGlowMat = new THREE.MeshBasicMaterial({ color: p.pink, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
    const g = new THREE.CylinderGeometry(0.006, 0.006, 1, 6).translate(0, 0.5, 0), gg = new THREE.CylinderGeometry(0.02, 0.02, 1, 8).translate(0, 0.5, 0);
    this.beam = new THREE.InstancedMesh(g, this.beamMat, MAXLEG);
    this.beamGlow = new THREE.InstancedMesh(gg, this.beamGlowMat, MAXLEG);
    for (const m of [this.beam, this.beamGlow]) { m.frustumCulled = false; m.count = 0; this.root.add(m); }
  }

  // ------------------------------------------------------------------ items: the pulses (cells inside the pedestal)
  makeItem() {
    const t = this.kit.thing(new THREE.SphereGeometry(0.01, 4, 3), this.pal.red, [0, 0.4, 0], { type: 'ball', r: 0.01 }, { mass: 0.01 });
    t.mesh.visible = false;
    return this.item(t, { kind: 'pulse', radius: 0.01 });
  }
  _buildTray() { return new THREE.Group(); }
  slotPos(i) { return this.kit.toWorld([PIV.x, 0.45 + i * 0.001, PIV.z]); }
  grabbable() { return false; }
  pointedItem() { return null; }

  // ------------------------------------------------------------------ a turn
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.fitHandle();
    this.fireHand = null;
    this.yaw = this.tYaw = 0; this.tiller = null; this.cool = 0; this.beamT = 0; this.clock = 0;
    this.shots = []; this.detail = ''; this.lastTrace = null;
    for (const t of this.tg) { t.lit = false; t.glow = 0; t.spin = 0; }
    this.poseLaser(); this.drawTargets(0); this.drawBeam();
  }
  busy() { return this.beamT > 0; }

  handleAt(yaw = this.yaw) { const d = dirOf(yaw); return new V3(PIV.x - d.x * TILLER, BY + (this.hdy ?? HANDLE_DY), PIV.z - d.z * TILLER); }
  yawRaw(handL) { return Math.atan2(PIV.x - handL.x, -(PIV.z - handL.z)); }
  yawFor(handL) { return clamp(this.yawRaw(handL), -YAW_MAX, YAW_MAX); }
  poseLaser() {
    this.turret.rotation.set(0, -this.yaw, 0);
    for (const m of this.mirrors) if (m.swing) m.mesh.rotation.y = this.mirrorAngle(m, this.clock || 0);
    if (this.prismMesh) this.prismMesh.rotation.y = (this.clock || 0) * 0.4;
    this.lamps.count = this.state === 'play' || this.state === 'wrap' ? Math.max(0, PULSES - this.used) : PULSES;
  }

  // ------------------------------------------------------------------ per frame: the handle, firing, the beam
  tick(dt) {
    const play = this.state === 'play';
    this.clock += dt;
    if (this.cool > 0) this.cool -= dt;
    const hW = this.kit.toWorld(this.handleAt());
    for (const h of this.game.input.hands) {
      if (!h.connected || h.held || !play || this.tiller) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      // the laser keeps the angle it has when you take the handle (a hand a few cm off the grip would otherwise swing
      // it by a quarter turn at once); from then on it turns exactly as much as your hand turns the tiller
      if (btn && h.holdPoint().distanceTo(hW) < GRAB_R) { this.tiller = { hand: h, btn, off: this.yawRaw(this.kit.toLocal(h.holdPoint())) - this.yaw }; h.pulse(0.35, 25); this.game.audio?.play('pick', { pos: hW }); }
    }
    if (this.tiller) {
      const h = this.tiller.hand;
      if (h.up(this.tiller.btn) || !h.connected || !play) this.tiller = null;
      else {
        this.tYaw = clamp(this.yawRaw(this.kit.toLocal(h.holdPoint())) - this.tiller.off, -YAW_MAX, YAW_MAX);
        if (h.down(this.tiller.btn === 'grip' ? 'trigger' : 'grip')) this.fireHand = h;
      }
    }
    const k = 1 - Math.exp(-dt * 16), prev = this.yaw;
    this.yaw += (this.tYaw - this.yaw) * k;
    if (this.tiller && Math.abs(this.yaw - prev) > 0.003 && Math.floor(this.clock * 14) !== this._tk) { this._tk = Math.floor(this.clock * 14); this.tiller.hand.pulse(0.05, 6); }
    this.poseLaser();
    // fire after this frame's aim is set: the pulse leaves along exactly the barrel (and the dot) you see
    if (this.fireHand) { const fh = this.fireHand; this.fireHand = null; if (play) this.fire(fh); }
    // the aiming dot, while you hold the handle
    if (this.tiller && play) {
      const tr = this.trace(this.yaw), e = tr.legs[0].b;
      this.dot.position.set(e.x, BY, e.z); this.dot.visible = true;
    } else this.dot.visible = false;
    if (this.beamT > 0) { this.beamT = Math.max(0, this.beamT - dt); this.drawBeam(); }
    this.drawTargets(dt);
  }
  idleTick(dt) { this.clock = (this.clock || 0) + dt; this.poseLaser(); this.drawTargets(dt); if (this.beamT > 0) { this.beamT = Math.max(0, this.beamT - dt); this.drawBeam(); } }

  fire(h) {
    if (this.state !== 'play' || this.used >= PULSES) return;
    if (this.cool > 0) { this.game.audio?.play('tick', { pos: this.kit.toWorld(PIV), strength: 0.25 }); h.pulse(0.06, 8); return; }
    this.cool = COOL;
    const tr = this.trace(this.yaw, this.clock);
    this.used++;
    this.log.push({ ev: 'throw', n: this.used, t: this.turnTime, yaw: +this.yaw.toFixed(4) });
    this.signUpdate();
    this.lastTrace = tr; this.beamT = SHOW;
    this.drawBeam();
    const nose = this.kit.toWorld([PIV.x + Math.sin(this.yaw) * NOSE, BY, PIV.z - Math.cos(this.yaw) * NOSE]);
    this.synth('pew', nose);
    h.pulse(0.6, 50);
    // bounce sparkles and glassy pings, a little later the farther along the path
    let bn = 0;
    for (const leg of tr.legs) if (leg.what === 'mirror' || leg.what === 'prism') {
      const at = this.kit.toWorld([leg.b.x, BY, leg.b.z]), delay = 0.04 * ++bn;
      this.later(delay, () => { this.game.audio?.play('glass', { pos: at, strength: 0.35 }); this.game.fx?.burst?.('sparkle', at, this.pal.pink, 0.25); });
    }
    const end = tr.legs[tr.legs.length - 1].b;
    // what it lit
    const newly = [];
    for (const hit of tr.hits) if (!hit.t.lit && !newly.includes(hit.t)) newly.push(hit.t);
    const shot = { yaw: this.yaw, lit: newly.map(t => t.id) };
    this.shots.push(shot);
    newly.forEach((t, i) => this.later(0.06 + i * 0.12, () => this.light(t)));
    const regular = newly.filter(t => !t.ace);
    if (regular.length >= 2) this.later(0.2 + newly.length * 0.12, () => this.award(COMBO, 'double!', this.kit.toWorld([0, BY + 0.7, -2.5])));
    if (!newly.length) this.game.fx?.burst?.('dust', this.kit.toWorld([end.x, BY, end.z]), this.pal.red, 0.2);
  }
  light(t) {
    if (t.lit || this.state === 'done') return;
    t.lit = true; t.glow = 1; t.spin = 9;
    const at = this.kit.toWorld([t.x, BY, t.z]);
    this.game.audio?.play(t.ace ? 'bell' : 'ding', { pos: at, strength: 0.8 });
    this.game.fx?.burst?.('sparkle', at, this.pal.gold, t.ace ? 2 : 0.8);
    if (t.ace) {
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.makeAce(this.kit.toWorld([t.x, BY + 0.5, t.z]));
    } else this.award(t.pts ?? PTS[t.b] ?? 12, t.b ? `${t.b} bounce${t.b > 1 ? 's' : ''}` : '', this.kit.toWorld([t.x, BY + 0.35, t.z]));
    const lit = this.tg.filter(x => x.lit).length;
    this.detail = `${lit} of ${this.tg.length} suns${this.ace ? ' (the hidden one!)' : ''} with ${this.used} pulse${this.used === 1 ? '' : 's'}`;
    if (this.tg.every(x => x.lit)) this.later(0.4, () => this.clear());
  }
  afterThrow() { }
  finish() {
    this.tiller = null; this.dot.visible = false;
    if (!this.detail) this.detail = `${this.tg.filter(x => x.lit).length} of ${this.tg.length} suns`;
    super.finish();
  }

  synth(kind, pos) {
    const a = this.game.audio;
    if (!a) return;
    if (!(a._tone && a._noise && a._out && a.ctx?.state === 'running') || a.voices > a.maxVoices) { a.play?.('skip', { pos, strength: 0.6 }); return; }
    const o = a._out(pos, 1), t = a.ctx.currentTime + 0.005;
    if (kind === 'pew') {
      a._tone(o, 1700, t, 0.22, { type: 'sine', vol: 0.09, f2: 420 });
      a._tone(o, 2550, t, 0.12, { type: 'triangle', vol: 0.04, f2: 900 });
      a._noise(o, t, 0.04, { vol: 0.05, type: 'highpass', f: 4000 });
    }
  }

  // ------------------------------------------------------------------ drawing
  drawBeam() {
    const tr = this.lastTrace, m = new THREE.Matrix4(), q = new Q(), sc = new V3();
    if (!tr || this.beamT <= 0) { this.beam.count = 0; this.beamGlow.count = 0; return; }
    const f = clamp(this.beamT / SHOW, 0, 1);
    this.beamMat.opacity = Math.min(1, f * 1.6); this.beamGlowMat.opacity = 0.35 * f;
    let n = 0;
    for (const leg of tr.legs) {
      const a = new V3(leg.a.x, BY, leg.a.z), b = new V3(leg.b.x, BY, leg.b.z), d = b.clone().sub(a), len = d.length();
      if (len < 1e-4) continue;
      q.setFromUnitVectors(AY, d.divideScalar(len));
      m.compose(a, q, sc.set(1 + (1 - f), len, 1 + (1 - f)));
      this.beam.setMatrixAt(n, m); this.beamGlow.setMatrixAt(n, m); n++;
    }
    this.beam.count = n; this.beamGlow.count = n;
    this.beam.instanceMatrix.needsUpdate = true; this.beamGlow.instanceMatrix.needsUpdate = true;
  }
  drawTargets(dt) {
    const m = new THREE.Matrix4(), q = new Q(), sc = new V3(), now = this.clock || 0;
    let n = 0, nh = 0;
    for (const t of this.tg) {
      t.spin = Math.max(0, t.spin - dt * 6);
      t.rot = (t.rot || 0) + (0.4 + t.spin) * dt;
      if (t.lit) t.glow = Math.max(0.45, t.glow - dt * 0.8);
      q.setFromAxisAngle(AY, t.rot);
      const s = t.r / 0.1 * (1 + (t.lit ? 0.08 * Math.sin(now * 5 + t.i) : 0));
      m.compose(new V3(t.x, BY, t.z), q, sc.set(s, s, s));
      if (t.ace) { this.aceSun.position.set(t.x, BY, t.z); this.aceSun.quaternion.copy(q); this.aceSun.scale.setScalar(s); }
      else this.suns.setMatrixAt(n++, m);
      if (t.lit) { m.compose(new V3(t.x, BY, t.z), q, sc.setScalar(t.r * (1.3 + 0.5 * t.glow))); this.halos.setMatrixAt(nh++, m); }
    }
    this.suns.count = n; this.halos.count = nh;
    this.suns.instanceMatrix.needsUpdate = true; this.halos.instanceMatrix.needsUpdate = true;
  }
  aimTargets() { return this.tg.filter(t => !t.lit).map(t => this.kit.toWorld([t.x, BY, t.z])); }

  // ------------------------------------------------------------------ solving (the bots' eyes)
  // yaw windows that light target t when fired at rhythm time s: [{ lo, hi, b }] (b = fewest bounces on that window)
  windows(t, s, step = 0.0015) {
    const out = [];
    let cur = null;
    for (let y = -YAW_MAX; y <= YAW_MAX + 1e-9; y += step) {
      const h = this.trace(y, s).hits.find(x => x.t === t);
      if (h) { if (cur && cur.b === h.b) cur.hi = y; else { if (cur) out.push(cur); cur = { lo: y, hi: y, b: h.b }; } }
      else if (cur) { out.push(cur); cur = null; }
    }
    if (cur) out.push(cur);
    return out;
  }

  // ------------------------------------------------------------------ a scripted player, one hand through the driver
  // Takes the handle, picks a sun (plain-view ones first, then one bounce, two, the hidden one), works out a yaw that
  // lights it (the widest way in) at the moment it will fire, swings the handle there, settles and fires. Aim error
  // shrinks with skill and with each try at the same sun (it watched where the last beam went). Young kids mostly go
  // for the suns in plain view; practised players also try the hidden one.
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd), side = this.side === -1 ? 'left' : 'right', h = d.hand(side);
    const P = { yaw: bySkill(skill, [0.045, 0.018, 0.0055]), learn: bySkill(skill, [0.92, 0.66, 0.5]), settle: bySkill(skill, [0.5, 0.4, 0.3]),
      path: [1, bySkill(skill, [2.6, 2.0, 1.5]), bySkill(skill, [4.5, 3.0, 2.1]), bySkill(skill, [7, 5, 4])],
      want: [1, bySkill(skill, [0.55, 0.92, 1]), bySkill(skill, [0.2, 0.6, 1]), bySkill(skill, [0.06, 0.35, 1])] };
    const handTo = l => this.kit.toWorld(l).sub(h.holdOffset.clone().applyQuaternion(h.quat));
    // how hard a sun is to find: its bounces (the pair behind the prism counts as one: you have to think of the prism)
    const hard = t => t.ace ? 3 : t.prism ? Math.max(1, t.b) : Math.min(2, t.b);
    const want = new Map(this.tg.map(t => [t, rnd() < P.want[hard(t)]]));
    const tries = new Map();
    await d.move(side, handTo(this.handleAt()), 0.45);
    await d.set(side, 'grip', 1);
    await d.wait(side, 0.06);
    while (alive() && this.used < PULSES) {
      if (!this.tiller) { await d.set(side, 'grip', 0); await d.move(side, handTo(this.handleAt()), 0.3); await d.set(side, 'grip', 1); await d.wait(side, 0.06); if (!this.tiller) break; continue; }
      const left = this.tg.filter(t => !t.lit);
      if (!left.length) break;
      const order = t => hard(t) + (tries.get(t) || 0) * 0.7;
      let pick = left.filter(t => want.get(t)).sort((a, b) => order(a) - order(b))[0] || left.sort((a, b) => order(a) - order(b))[0];
      // when it will fire, and the widest way to the sun then (a turning mirror: wait for a good moment)
      const move = 0.45, base = this.clock + move + P.settle;
      let best = null;
      const span = this.L.mirrors.some(m => m.swing) ? 6 : 0;
      for (let s = base; s <= base + span + 1e-9; s += 0.25) {
        for (const w of this.windows(pick, s)) { const wd = w.hi - w.lo + 0.0015 - (s - base) * 0.002; if (!best || wd > best.wd) best = { wd, s, yaw: (w.lo + w.hi) / 2 }; }
        if (!span) break;
      }
      if (!best) { tries.set(pick, (tries.get(pick) || 0) + 3); want.set(pick, false); if (!left.some(t => t !== pick)) best = { s: base, yaw: (rnd() - 0.5) }; else continue; }
      const n = tries.get(pick) || 0; tries.set(pick, n + 1);
      // a path you can't see yet is found by trying: the more bounces, the bigger the first miss
      const yaw = clamp(best.yaw + g() * P.yaw * P.path[hard(pick)] * Math.pow(P.learn, n), -YAW_MAX, YAW_MAX);
      await d.move(side, handTo(this.handleAt(yaw)), move);
      let w = 0; while (alive() && (this.clock < best.s || this.cool > 0) && w < 8) { await d.wait(side, 1 / 72); w += 1 / 72; }
      await d.set(side, 'trigger', 1);
      await d.wait(side, 0.05);
      await d.set(side, 'trigger', 0);
      await d.wait(side, 0.35 + rnd() * 0.3);
    }
    await d.set(side, 'grip', 0);
    await d.move(side, this.kit.toWorld([0.3 * (this.side || 1), 1.0, STAND + 0.1]), 0.3);
  }
}

// A gold sunburst ball (radius 0.1): a sphere with rays all round, so it reads from any side.
function sunGeo(p, ace) {
  const parts = [{ geom: new THREE.SphereGeometry(0.06, 14, 10), color: ace ? p.yellow : p.gold }];
  const dirs = [];
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; dirs.push([Math.cos(a), 0, Math.sin(a)]); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.26; dirs.push([Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6], [Math.cos(a) * 0.6, -0.8, Math.sin(a) * 0.6]); }
  dirs.forEach(([x, y, z], i) => {
    const n = new V3(x, y, z).normalize(), q = new Q().setFromUnitVectors(AY, n);
    const g = new THREE.ConeGeometry(0.018, i % 2 ? 0.05 : 0.07, 5); g.translate(0, 0.07, 0);
    g.applyQuaternion(q);
    parts.push({ geom: g, color: i % 2 ? p.yellow : p.gold });
  });
  if (ace) parts.push({ geom: new THREE.SphereGeometry(0.03, 10, 8), color: p.red, glow: true, pos: [0, 0, 0.045] });
  return merged(parts);
}

// ---------------------------------------------------------------- Mars Art Deco dressing (round six)
// Static parts only, through the kit (merged into the booth's one mesh), and never a collider: nothing here can touch a
// ball, a bolt or a hand. Repeated pieces get a small tint and size wobble so nothing looks stamped.
const decoJit = (i, a = 0.08) => 1 - a / 2 + a * (((Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1 + 1) % 1);
const decoTint = (c, i, a = 0.08) => new THREE.Color(c).multiplyScalar(decoJit(i, a));
// a chrome pylon: a plinth, a fluted shaft with gold bands, a stepped cap and a teal glass lamp on a gold finial
function decoPylon(k, p, x, z, h, w = 0.14) {
  k.box(w + 0.08, 0.14, w + 0.08, [x, 0.07, z], p.trim, {});
  k.box(w + 0.04, 0.05, w + 0.04, [x, 0.165, z], p.gold, {});
  k.box(w, h - 0.19, w, [x, 0.19 + (h - 0.19) / 2, z], p.white, { shade: 0.1 });
  for (const s of [-1, 1]) k.box(0.012, h - 0.5, 0.008, [x + s * w * 0.22, 0.2 + (h - 0.3) / 2, z + w / 2 + 0.002], p.teal, {});
  for (let j = 0; j < 3; j++) k.box(w + 0.014, 0.024, w + 0.014, [x, 0.55 + j * (h - 0.75) / 2.4, z], p.gold, {});
  for (let j = 0; j < 3; j++) k.box(w + 0.07 - j * 0.045, 0.07, w + 0.07 - j * 0.045, [x, h + 0.035 + j * 0.07, z], j % 2 ? p.gold : p.trim, {});
  k.cyl(0.01, 0.018, 0.14, [x, h + 0.28, z], p.gold, { seg: 6 });
  k.cyl(0.032, 0.026, 0.07, [x, h + 0.38, z], p.accent, { seg: 8, glow: true });
  k.cone(0.03, 0.05, [x, h + 0.44, z], p.gold, { seg: 8 });
}
// the gate over a booth: two pylons, a lintel with chevrons, a gold sunburst fan with a teal glass eye
function decoGate(k, p, { w, z, h = 2.3, rays = 15, lintel = true, fan = 0.62 }) {
  for (const s of [-1, 1]) decoPylon(k, p, s * w / 2, z, h);
  if (!lintel) return;
  k.box(w, 0.08, 0.1, [0, h + 0.1, z], p.trim, {});
  k.box(w, 0.025, 0.11, [0, h + 0.05, z], p.gold, {});
  const n = Math.max(3, Math.floor(w / 0.32));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) if (Math.abs(-w / 2 + (i + 0.5) * w / n) > 0.3) k.box(0.09, 0.016, 0.01, [-w / 2 + (i + 0.5) * w / n + s * 0.03, h + 0.1, z + 0.056], p.gold, { rot: [0, 0, s * 0.6], ground: false });
  const cy = h + 0.15;
  for (let i = 0; i < rays; i++) {
    const a = Math.PI * (i + 0.5) / rays, len = (i % 2 ? 0.76 : 1) * fan * decoJit(i, 0.06);
    k.box(0.034, len, 0.02, [Math.cos(a) * (0.16 + len / 2), cy + Math.sin(a) * (0.16 + len / 2), z], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.17, 0.17, 0.04, [0, cy, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
  k.cyl(0.11, 0.11, 0.05, [0, cy, z + 0.005], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false, glow: true });
  k.torus(0.135, 0.008, [0, cy, z + 0.03], p.white, { seg: 24, tseg: 4, ground: false });
}
// the canyon behind a booth (from x0 to x1, its face at z, going back): stepped strata mesas in two rows with tinted
// bands, hoodoo pillars at the ends, dunes at the foot, and optional Deco towers with teal glass (towers: [[x, h], ...])
function decoCanyon(k, p, { x0, x1, z, h = 2.8, seed = 1, towers = [], dunes = true }) {
  const sand = p.sand ?? p.floor, stone = p.stone ?? p.wood, strata = [stone, p.red, sand, p.deck ?? stone, stone];
  const n = Math.max(3, Math.round((x1 - x0) / 0.42)), cw = (x1 - x0) / n;
  for (let row = 0; row < 2; row++) for (let i = 0; i < n + row; i++) {
    const x = x0 + cw * (i + 0.5 - row * 0.5), hh = (h + row * 0.75) * (0.86 + 0.14 * Math.sin(i * 1.7 + seed * 2.3 + row)) + ((i + seed) % 3) * 0.12;
    const d = 0.4 + (i % 2) * 0.08, zz = z - d / 2 - row * 0.62 - (i % 2) * 0.05;
    for (let j = 0; j < 5; j++) {
      const bh = hh / 5 * (j === 4 ? 0.8 : 1), y = j * hh / 5 + bh / 2, inset = j * 0.012 + (j === 4 ? 0.04 : 0);
      k.box(cw * 1.04 - inset, bh, d - inset, [x, y, zz], decoTint(strata[(i + j + seed + row) % 5], i * 7 + j + row * 31).multiplyScalar(row ? 0.88 : 1), { shade: 0.06 });
    }
  }
  for (const [x, s] of [[x0 - 0.12, -1], [x1 + 0.12, 1]]) for (const [dz, hh, r] of [[0.1, h * 0.95, 0.2], [-0.5, h * 1.12, 0.25]]) {
    k.cyl(r * 0.78, r, hh, [x + s * 0.05, hh / 2, z + dz], stone, { seg: 6 });
    k.cyl(r * 0.84, r * 0.84, 0.12, [x + s * 0.05, hh * 0.56, z + dz], p.red, { seg: 6 });
    k.cyl(r * 0.6, r * 0.8, 0.22, [x + s * 0.05, hh + 0.11, z + dz], sand, { seg: 6 });
  }
  if (dunes) for (let i = 0; i < 4; i++) {
    const x = x0 + (x1 - x0) * (i + 0.5) / 4 + Math.sin(i * 2.1 + seed) * 0.2, r = 0.35 + 0.12 * ((i + seed) % 3);
    k.sphere(r, [x, 0.02, z + 0.22], decoTint(sand, i + seed * 5, 0.1), { scale: [1.6, 0.3, 0.7], seg: 12, shade: 0.1 });
  }
  for (const [tx, th] of towers) decoTower(k, p, tx, z - 0.75, th);
}
// a stepped Art Deco tower: three setbacks in cream and white with gold bands, glowing teal window strips and a spire
function decoTower(k, p, x, z, h) {
  const tiers = [[0.62, h * 0.5], [0.46, h * 0.3], [0.3, h * 0.2]];
  let y = 0;
  tiers.forEach(([w, th], i) => {
    k.box(w, th, w * 0.8, [x, y + th / 2, z], i % 2 ? p.white : p.cream, { shade: 0.12 });
    k.box(w + 0.03, 0.04, w * 0.8 + 0.03, [x, y + th, z], p.gold, {});
    for (let j = -1; j <= 1; j++) k.box(0.035, th * 0.66, 0.01, [x + j * w * 0.26, y + th * 0.5, z + w * 0.4 + 0.004], p.accent, { glow: i === 0 || j === 0, ground: false });
    y += th;
  });
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (i + 0.5) / 7, len = i % 2 ? 0.14 : 0.2;
    k.box(0.02, len, 0.012, [x + Math.cos(a) * (0.06 + len / 2), y - 0.2 + Math.sin(a) * (0.06 + len / 2), z + 0.13], p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.006, 0.03, 0.5, [x, y + 0.25, z], p.gold, { seg: 6 });
  k.sphere(0.035, [x, y + 0.52, z], p.bulb2, { glow: true, seg: 8 });
}
// chevrons in a row (a counter front, a plinth): pairs of gold slats meeting in a V
function decoChevrons(k, p, x0, x1, y, z, step = 0.5, col) {
  const n = Math.max(1, Math.round((x1 - x0) / step));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) k.box(0.13, 0.025, 0.01, [x0 + (i + 0.5) * (x1 - x0) / n + s * 0.045, y, z], col ?? p.gold, { rot: [0, 0, s * 0.6], ground: false });
}

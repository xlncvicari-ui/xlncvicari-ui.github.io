// LANTERN BOATS: a long pool of still dark water below a stone quay, little paper boats each carrying a glowing
// lantern, and at the far end a row of numbered berths between striped mooring poles. Take a boat (it waits on the
// stand beside you), lean over the quay, set it on the water and shove it off with a smooth push of your hand. It
// glides away, slows, and if your push was right it drifts into a berth and stops there. One berth is gold.
// Real-life trick (launching a toy boat, or a lantern on a river): a boat on water slows evenly and keeps the line you
// gave it, so it is all about the push: the same smooth shove, aimed, then let go. And water moves: a gentle current
// crosses the pool (the drifting petals show it), so you aim upstream and let it carry the boat across. A boat that
// arrives too fast bangs off the back wall and bounces out of its berth; too soft and it stops short in open water.
// Here: a boat set down on the water keeps the speed of your hand and glides with a soft drag; the current carries it
// while it is in the stream; boats bump off the quay walls, the berth boards and each other (a boat already in a berth
// can be knocked out, or knock the next one in).
// Points per boat, where it comes to rest: in a berth, its value (10 / 17, the gold berth 24; pips on the wall show
// it; the stone ends of the far wall pay nothing); counted after every boat,
// so knocks count. Five boats, capped at 99. ACE: a boat coming to rest in the gold berth on its gold mooring ring.
// Layouts: LANTERN BASIN (one stream across the middle, the gold berth in the middle), TWO STREAMS (a near stream one
// way and a far one the other; the gold berth off to the left), GONDOLA ISLAND (a little island sits in the middle of
// the stream right in front of the gold berth: go round it and let the stream bring the boat back in behind it).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import * as TD from './titan-canal-deco.js';

const STAND = 0.3;
const WATER_Y = 0.72, QUAY_Y = 0.8;
const X0 = -0.85, X1 = 0.85, Z0 = -0.22, Z1 = -2.85;       // the pool (booth-local)
const BERTH_Z = -2.5;                                       // berth mouths
const GOLD_Z = (BERTH_Z + Z1) / 2, GOLD_R = 0.045;           // the gold mooring ring painted on the gold berth's water
const BR = 0.042;                                           // a boat's round footprint on the water
const K = 0.5, FRIC = 0.13;                                  // water drag (grows with speed squared, 1/m) and a little extra (m/s^2) so it stops
const WALL_E = 0.35, BACK_E = 0.5;                          // bounce off the side walls / the far wall
const LAYOUTS = [
  { name: 'Lantern Basin', streams: [{ z: [-1.0, -1.75], u: 0.17 }],
    berths: [[-0.85, -0.55, 0], [-0.55, -0.3, 10], [-0.3, -0.1, 17], [-0.1, 0.1, 24, 'gold'], [0.1, 0.3, 17], [0.3, 0.55, 10], [0.55, 0.85, 0]] },
  { name: 'Two Streams', streams: [{ z: [-0.8, -1.3], u: 0.17 }, { z: [-1.7, -2.2], u: -0.2 }],
    berths: [[-0.85, -0.65, 10], [-0.65, -0.45, 24, 'gold'], [-0.45, -0.25, 17], [-0.25, 0.05, 10], [0.05, 0.85, 0]] },
  { name: 'Gondola Island', streams: [{ z: [-0.85, -2.3], u: 0.2 }], island: { x: 0.03, z: -1.4, r: 0.15 },
    berths: [[-0.85, -0.55, 0], [-0.55, -0.3, 10], [-0.3, -0.1, 17], [-0.1, 0.1, 24, 'gold'], [0.1, 0.3, 17], [0.3, 0.55, 10], [0.55, 0.85, 0]] },
];
// merge berth pieces that share a value into the berths you see (the gold one stays its own)
function berthsOf(L) {
  const out = [];
  for (const [a, b, v, g] of L.berths) {
    const last = out[out.length - 1];
    if (last && !g && !last.gold && last.v === v) last.x1 = b; else out.push({ x0: a, x1: b, v, gold: !!g });
  }
  return out;
}

const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted boaters: push speed error (share), direction error (rad), where along the quay they set it down (m)
const BOT = { speed: [0.26, 0.09, 0.03], dir: [0.2, 0.075, 0.02], place: [0.08, 0.04, 0.012] };
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };

export default class LanternBoats extends Booth {
  static info = {
    id: 'boatpush', name: 'Lantern Boats', icon: 'boat',
    how: 'Set a boat on the water and push it off. Let the current carry it into a berth.', ace: 'A boat at rest on the gold berth\'s gold ring',
    tip: 'Hold a boat low over the water, push it forward and let go.',
    items: 5, shell: { w: 2.2, d: 3.2, walls: false, back: false, counter: false }, settleMax: 16, wrap: 1.0,
    throwZ: -0.3, tray: 'side',                  // the quay fills the middle; boats count once they're out on the water
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0], stone = p.stone ?? p.metal;
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.qInv = this.kit.quatWorld([0, 0, 0]).invert();
    this.berths = berthsOf(L);
    this.dividers = [...new Set(this.berths.slice(1).map(b => b.x0))];
    const W = X1 - X0, D = Z0 - Z1, mz = (Z0 + Z1) / 2;
    // ---- the quay you stand on and the pool: stone walls, dark water, a back wall with a palazzo front
    k.box(W + 0.5, QUAY_Y, 0.55, [0, QUAY_Y / 2, Z0 + 0.275], stone, { collide: true, mat: 'stone' });
    k.box(W + 0.55, 0.03, 0.6, [0, QUAY_Y + 0.015, Z0 + 0.28], p.cream, { collide: true, mat: 'stone', ground: false });
    for (const s of [-1, 1]) k.box(0.22, WATER_Y + 0.12, D, [s * (W / 2 + 0.11), (WATER_Y + 0.12) / 2, mz], stone, { collide: true, mat: 'stone' });
    k.box(W, WATER_Y - 0.05, D, [0, (WATER_Y - 0.05) / 2, mz], p.dark, { collide: true, mat: 'stone' });
    k.box(W, 0.01, D, [0, WATER_Y - 0.005, mz], p.blue, { shade: 0, ground: false });
    k.box(W + 0.44, 1.5, 0.2, [0, 0.75, Z1 - 0.1], p.wall, { collide: true, mat: 'stone' });
    for (let i = 0; i < 4; i++) k.box(0.22, 0.42, 0.02, [-0.6 + i * 0.4, 1.12, Z1 + 0.005], p.dark, { ground: false });
    k.box(W + 0.5, 0.08, 0.3, [0, 1.52, Z1 - 0.1], p.trim, {});
    // the streams: rows of drifting petals painted on the water show where the current runs and which way
    for (const S of L.streams) for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) {
      const x = X0 + 0.12 + i * (W - 0.24) / 8, z = S.z[0] + (S.z[1] - S.z[0]) * (0.3 + 0.4 * j);
      k.cone(0.02, 0.05, [x, WATER_Y + 0.003, z], p.pink, { rot: [0, 0, -Math.sign(S.u) * Math.PI / 2], seg: 3, ground: false, shade: 0 });
    }
    // the berths: boards between them, striped poles at the mouths, painted numbers (pips) on the back wall
    for (const x of this.dividers) {
      k.box(0.024, 0.07, BERTH_Z - Z1, [x, WATER_Y + 0.02, (BERTH_Z + Z1) / 2], p.wood, { ground: false });
      for (let j = 0; j < 5; j++) k.cyl(0.013, 0.013, 0.1, [x, WATER_Y - 0.05 + j * 0.1, BERTH_Z], j % 2 ? p.white : p.accent, { seg: 8 });
      k.sphere(0.03, [x, WATER_Y + 0.46, BERTH_Z], p.gold, { seg: 8 });
    }
    for (const B of this.berths) {
      const cx = (B.x0 + B.x1) / 2, n = B.gold ? 0 : B.v <= 10 ? 1 : B.v <= 17 ? 2 : 3;
      if (B.gold) { k.box(B.x1 - B.x0 - 0.02, 0.008, BERTH_Z - Z1, [cx, WATER_Y + 0.002, (BERTH_Z + Z1) / 2], p.cream, { ground: false, shade: 0 }); k.torus(GOLD_R, 0.008, [cx, WATER_Y + 0.008, GOLD_Z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 24, ground: false }); k.sphere(0.05, [cx, 1.0, Z1 + 0.04], p.bulb, { glow: true, seg: 10 }); }
      for (let j = 0; j < n; j++) k.sphere(0.025, [cx + (j - (n - 1) / 2) * 0.07, 0.95, Z1 + 0.02], p.cream, { seg: 8 });
    }
    if (L.island) {
      const I = L.island;
      k.cyl(I.r, I.r + 0.03, 0.14, [I.x, WATER_Y + 0.02, I.z], stone, { seg: 20 });
      k.cyl(I.r - 0.03, I.r - 0.02, 0.03, [I.x, WATER_Y + 0.1, I.z], p.green, { seg: 20, ground: false });
      k.cyl(0.014, 0.018, 0.45, [I.x, WATER_Y + 0.33, I.z], p.dark, { seg: 8 });
      k.sphere(0.05, [I.x, WATER_Y + 0.58, I.z], p.bulb, { glow: true, seg: 10 });
    }
    // lantern posts on the quay corners
    for (const s of [-1, 1]) {
      k.cyl(0.025, 0.03, 1.1, [s * 0.95, QUAY_Y + 0.55, Z0 + 0.05], p.dark, { seg: 8 });
      k.sphere(0.06, [s * 0.95, QUAY_Y + 1.12, Z0 + 0.05], p.bulb, { glow: true, seg: 10 });
    }
    this._decor();
    this.boats = [];
    this.onStep(dt => this._water(dt));
  }

  // ---- round six: a lantern basin off a Venetian rio. A gate with a mask over the quay, the back wall dressed as a
  // palazzo front (arched hoods over its windows, a gilt band, a balustrade), palazzi and Saturn beyond it, Istrian
  // coping on the side walls, mooring poles with lanterns at the far corners, light glinting on the water.
  // Static, no colliders.
  _decor() {
    const k = this.kit, p = this.pal, T = TD.tones(p), W = X1 - X0, D = Z0 - Z1, mz = (Z0 + Z1) / 2;
    TD.gate(k, p, { w: 2.36, z: Z0 - 0.2, h: 2.3, style: 'arch', crest: 'mask', r: 0.065, seed: 41 });
    TD.palazzi(k, p, { x0: -1.6, x1: 1.6, z: Z1 - 0.24, h: [2.0, 3.0], seed: 42, lit: 0.45 });
    TD.saturnSky(k, p, [0.9, 3.8, Z1 - 0.9], 0.38);
    // the back wall as a palazzo front
    for (let i = 0; i < 4; i++) {
      const x = -0.6 + i * 0.4;
      k.torus(0.11, 0.02, [x, 1.33, Z1 + 0.012], T.istria, { arc: Math.PI, seg: 12, tseg: 4, ground: false });
      k.cyl(0.11, 0.11, 0.008, [x, 1.33, Z1 + 0.006], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 12, ground: false });
      k.box(0.28, 0.025, 0.04, [x, 0.9, Z1 + 0.02], T.istria, { ground: false });
    }
    TD.giltTrim(k, p, -W / 2 - 0.2, W / 2 + 0.2, 1.47, Z1 + 0.005, { step: 0.25, h: 0.06 });
    for (let i = 0; i < 15; i++) k.cyl(0.012, 0.016, 0.16, [-W / 2 - 0.15 + i * (W + 0.3) / 14, 1.64, Z1 - 0.05], T.istria, { seg: 6, ground: false });
    k.box(W + 0.5, 0.03, 0.08, [0, 1.735, Z1 - 0.05], T.istria, { ground: false });
    // coping on the side walls, a dentil course under it
    for (const s of [-1, 1]) {
      k.box(0.26, 0.035, D, [s * (W / 2 + 0.11), WATER_Y + 0.137, mz], T.istria, { ground: false });
      for (let i = 0; i < 12; i++) k.box(0.02, 0.02, 0.05, [s * (W / 2 + 0.225), WATER_Y + 0.1, Z0 - 0.1 - i * (D - 0.2) / 11], T.istria, { ground: false });
      TD.pole(k, p, s * (W / 2 + 0.11), Z1 + 0.25, 1.45, { y0: WATER_Y + 0.12, seed: s + 40, c2: s > 0 ? p.cloth1 : p.blue, r: 0.035 });
      TD.lantern(k, p, [s * (W / 2 + 0.11), WATER_Y + 1.72, Z1 + 0.25], 0.8);
    }
    // lantern light on the water, kept clear of the berths
    for (let i = 0; i < 8; i++) {
      const x = X0 + 0.15 + ((i * 0.61) % 1) * (W - 0.3), z = Z0 - 0.3 - ((i * 0.37) % 1) * (Z0 - BERTH_Z - 0.6);
      k.box(0.06 + (i % 3) * 0.03, 0.002, 0.01, [x, WATER_Y + 0.002, z], TD.C(p.bulb).multiplyScalar(0.45), { glow: true, ground: false });
    }
    // the island (Gondola Island): a little shrine lantern and gilt railing
    if (this.L.island) {
      const I = this.L.island;
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; k.cyl(0.004, 0.004, 0.05, [I.x + Math.cos(a) * (I.r - 0.02), WATER_Y + 0.14, I.z + Math.sin(a) * (I.r - 0.02)], p.gold, { seg: 4, ground: false }); }
      k.torus(I.r - 0.02, 0.003, [I.x, WATER_Y + 0.165, I.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, tseg: 3, ground: false });
      k.cone(0.05, 0.05, [I.x, WATER_Y + 0.64, I.z], p.cloth1, { seg: 8, ground: false });
    }
  }

  makeItem(i) {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), color: p.cream, scale: [0.034, 0.03, 0.065] },
      { geom: new THREE.BoxGeometry(0.06, 0.004, 0.11), color: p.wall, pos: [0, 0.0, 0] },
      { geom: new THREE.ConeGeometry(0.008, 0.03, 4), color: p.cream, pos: [0, 0.012, 0.06], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.003, 0.003, 0.07, 5), color: p.wood, pos: [0, 0.035, 0] },
      { geom: new THREE.SphereGeometry(0.016, 10, 8), color: i === 4 ? p.gold : p.bulb, pos: [0, 0.075, 0], glow: true },
      { geom: new THREE.ConeGeometry(0.018, 0.014, 8), color: p.cloth1, pos: [0, 0.095, 0] },
      // round six (visual only): folded paper ridges, a gilt rim round the deck, a lantern cage and a little hanging ring
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.002, 0.024, 0.1), color: p.white, pos: [s * 0.031, 0.006, 0], rot: [0, 0, s * 0.25] })),
      { geom: new THREE.BoxGeometry(0.064, 0.003, 0.004), color: p.gold, pos: [0, 0.003, 0.055] },
      { geom: new THREE.BoxGeometry(0.064, 0.003, 0.004), color: p.gold, pos: [0, 0.003, -0.055] },
      ...[0, 1, 2, 3].map(j => ({ geom: new THREE.BoxGeometry(0.002, 0.03, 0.002), color: p.gold, pos: [Math.cos(j * 1.571 + 0.785) * 0.016, 0.075, Math.sin(j * 1.571 + 0.785) * 0.016] })),
      { geom: new THREE.TorusGeometry(0.006, 0.0015, 4, 8), color: p.gold, pos: [0, 0.108, 0] },
      { geom: new THREE.CylinderGeometry(0.012, 0.012, 0.004, 8), color: p.gold, pos: [0, 0.058, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], [{ type: 'box', hx: 0.032, hy: 0.018, hz: 0.06, pos: new V3(0, -0.005, 0) }], { mat: 'wood', mass: 0.08, ccd: true });
    const it = this.item(t, { kind: 'boat', holdOffset: new V3(0, -0.04, -0.06), holdRot: [0, 0, 0], radius: 0.06, dropSpeed: 0.25 });
    const base = Object.getPrototypeOf(it).settleCheck;
    // on the water a boat is done when it has drifted to a stop (or after a long while); in the air the usual way
    it.settleCheck = function (dt, now, floorY, maxT) {
      if (this.state === 'flying' && this.wet) {
        if (this.wet.still > 0.5 || now - this.thrownAt > maxT) { this.state = 'done'; return true; }
        return false;
      }
      return base.call(this, dt, now, floorY, maxT);
    };
    it.wet = null;
    this.boats.push(it);
    return it;
  }
  slotPos(i, n) { return this.tray.localToWorld(new V3((i - 2) * 0.05, 1.0 + (i % 2) * 0.012, (i % 2 - 0.5) * 0.06)); }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }
  onThrow(it) { it.wet = null; }

  setup() {
    this.scored = 0; this.best = new Map(); this.inBerth = 0;
    for (const b of this.boats) b.wet = null;
    this.detail = '';
  }

  // ------------------------------------------------------------------ the water (120 Hz)
  stream(x, z) {
    let u = 0;
    for (const S of this.L.streams) if (z < S.z[0] && z > S.z[1]) u += S.u * Math.min(1, (S.z[0] - z) / 0.12, (z - S.z[1]) / 0.12);
    // round the island the water parts and joins behind it
    const I = this.L.island;
    if (I) { const dx = x - I.x, dz = z - I.z, r = Math.hypot(dx, dz); if (r < I.r * 1.6) u *= clamp((r - I.r) / (I.r * 0.6), 0, 1); }
    return u;
  }
  // one step of a boat on the water: s = { p: V3, v: V3 } (booth-local), others = [{ p, v }] (other boats)
  stepBoat(s, dt, others = []) {
    // s.v is the boat's speed through the water: drag slows it; the stream carries the water (and the boat) along
    const u = this.stream(s.p.x, s.p.z), rs = Math.hypot(s.v.x, s.v.z);
    const f = rs > 1e-6 ? Math.max(0, rs - (K * rs * rs + FRIC) * dt) / rs : 0;
    s.v.x *= f; s.v.z *= f;
    s.p.x += (s.v.x + u) * dt; s.p.z += s.v.z * dt;
    // the quay, side walls, the far wall
    if (s.p.x < X0 + BR) { s.p.x = X0 + BR; if (s.v.x < 0) s.v.x *= -WALL_E; }
    if (s.p.x > X1 - BR) { s.p.x = X1 - BR; if (s.v.x > 0) s.v.x *= -WALL_E; }
    if (s.p.z > Z0 - BR) { s.p.z = Z0 - BR; if (s.v.z > 0) s.v.z *= -WALL_E; }
    let hit = 0;
    if (s.p.z < Z1 + BR * 1.4) { s.p.z = Z1 + BR * 1.4; if (s.v.z < 0) { hit = -s.v.z; s.v.z *= -BACK_E; } }
    // the berth boards (a line from the mouth to the back wall) and their mouth poles
    for (const x of this.dividers) {
      if (s.p.z < BERTH_Z + 0.02 && Math.abs(s.p.x - x) < BR + 0.012) { const sd = Math.sign(s.p.x - x) || 1; s.p.x = x + sd * (BR + 0.012); if ((s.v.x - 0) * sd < 0) s.v.x *= -WALL_E; }
      this._round(s, x, BERTH_Z, 0.012);
    }
    const I = this.L.island;
    if (I) this._round(s, I.x, I.z, I.r + 0.02);
    for (const o of others) {
      const dx = s.p.x - o.p.x, dz = s.p.z - o.p.z, d = Math.hypot(dx, dz);
      if (d > 2 * BR || d < 1e-6) continue;
      const nx = dx / d, nz = dz / d, pen = 2 * BR - d;
      s.p.x += nx * pen / 2; s.p.z += nz * pen / 2; o.p.x -= nx * pen / 2; o.p.z -= nz * pen / 2;
      const vn = (s.v.x - o.v.x) * nx + (s.v.z - o.v.z) * nz;
      if (vn < 0) { const j = -0.85 * vn; s.v.x += nx * j; s.v.z += nz * j; o.v.x -= nx * j; o.v.z -= nz * j; hit = Math.max(hit, -vn); }
    }
    return hit;
  }
  _round(s, cx, cz, r) {
    const dx = s.p.x - cx, dz = s.p.z - cz, d = Math.hypot(dx, dz), m = r + BR;
    if (d >= m || d < 1e-6) return;
    const nx = dx / d, nz = dz / d;
    s.p.x = cx + nx * m; s.p.z = cz + nz * m;
    const vn = s.v.x * nx + s.v.z * nz;
    if (vn < 0) { s.v.x -= (1 + WALL_E) * vn * nx; s.v.z -= (1 + WALL_E) * vn * nz; }
  }

  _water(dt) {
    for (const it of this.boats) {
      if (it.state === 'rest' || it.state === 'held' || it.state === 'fetch') { it.wet = null; continue; }
      if (it.wet || it.state !== 'flying') continue;
      // anything dropped or pushed onto the water in the pool is taken by it
      const t = it.body.translation(), l = new V3(t.x, t.y, t.z).applyMatrix4(this.inv);
      if (l.y < WATER_Y + 0.045 && l.x > X0 && l.x < X1 && l.z < Z0 && l.z > Z1) {
        const lv = it.body.linvel(), v = new V3(lv.x, lv.y, lv.z).applyQuaternion(this.qInv);
        const fall = clamp(1 - Math.max(0, -v.y - 1.6) * 0.25, 0.4, 1);         // dropped from high, it splashes and loses speed
        it.wet = { p: new V3(l.x, WATER_Y, l.z), v: new V3(v.x * fall, 0, v.z * fall), still: 0, yaw: Math.atan2(v.x, v.z) };
        it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); it.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        it.body.setBodyType(2, true);
        this.game.audio?.play('splash', { pos: it.position, strength: 0.2 });
      }
    }
    const wet = this.boats.filter(b => b.wet && (b.state === 'flying' || b.state === 'done'));
    for (let i = 0; i < wet.length; i++) {
      const b = wet[i], s = b.wet, before = s.p.clone();
      const hit = this.stepBoat(s, dt, wet.slice(i + 1).map(o => o.wet));
      if (hit > 0.12) { this.game.audio?.play('thunk', { pos: b.position, strength: clamp(hit * 2, 0.2, 0.6) }); }
      // it has come to rest once it stops moving through the water (a stream may still carry it slowly along)
      const moved = Math.min(before.distanceTo(s.p) / dt, Math.hypot(s.v.x, s.v.z));
      s.still = moved < 0.015 ? s.still + dt : 0;
      const sp = Math.hypot(s.v.x, s.v.z);
      if (sp > 0.03) { let d = Math.atan2(s.v.x, s.v.z) - s.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); s.yaw += d * Math.min(1, sp * dt / 0.05); }
      const w = this.kit.toWorld([s.p.x, WATER_Y + 0.012 + 0.003 * Math.sin(this.game.phys.time * 2 + i), s.p.z]), q = this.kit.quatWorld([0, s.yaw, 0]);
      b.body.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z }); b.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
  }

  // ------------------------------------------------------------------ scoring: counted again after every boat
  berthOf(p) {
    if (p.z > BERTH_Z - 0.03) return null;
    return this.berths.find(B => p.x > B.x0 && p.x < B.x1) || null;
  }
  afterThrow(it) {
    let total = 0, gold = null, inB = 0;
    for (const b of this.boats) {
      if (!b.wet || (b.state !== 'done' && b.state !== 'flying')) continue;
      const B = this.berthOf(b.wet.p);
      if (!B) continue;
      if (!B.v) continue;
      inB++; total += B.v;
      if (B.gold && b.wet.still > 0.3 && Math.hypot(b.wet.p.x - (B.x0 + B.x1) / 2, b.wet.p.z - GOLD_Z) < GOLD_R) gold = b;
    }
    const at = this.kit.toWorld([0, 1.3, BERTH_Z]);
    if (gold) { this.makeAce(this.kit.toWorld([gold.wet.p.x, 1.1, gold.wet.p.z])); this.game.fx?.burst?.('confetti', gold.position, this.pal.gold); this.detail = 'A boat in the gold berth!'; this.clear(); return; }
    total = Math.min(99, total);
    if (total > this.scored) this.award(total - this.scored, inB > this.inBerth ? 'in a berth!' : 'knocked in!', at);
    else if (total < this.scored) { this.points += total - this.scored; this.game.fx?.say?.('Knocked out!', at); this.signUpdate(); }
    else if (it?.wet && !this.berthOf(it.wet.p)) this.game.fx?.say?.(it.wet.p.z > BERTH_Z ? 'Stopped short' : 'Bounced out', this.kit.toWorld([it.wet.p.x, 1.0, it.wet.p.z]));
    this.scored = total; this.inBerth = inB;
    this.detail = `${inB} boat${inB === 1 ? '' : 's'} berthed`;
  }

  aimTargets() { const g = this.berths.find(B => B.gold); return [this.kit.toWorld([(g.x0 + g.x1) / 2, WATER_Y, BERTH_Z - 0.15])]; }

  // ------------------------------------------------------------------ a scripted boater
  // Knows the water the way a regular does: for the berth it wants it finds the push (where along the quay, which way,
  // how hard) that brings a boat to rest in its middle, then makes that push with a skill-sized error.
  solve(B) {
    this._sol ||= new Map();
    const key = B.x0 + ':' + B.x1;
    if (this._sol.has(key)) return this._sol.get(key);
    const want = { x: (B.x0 + B.x1) / 2, z: B.gold ? GOLD_Z : (BERTH_Z + Z1) / 2 + 0.02 };
    let best = null;
    for (let x0 = -0.4; x0 <= 0.401; x0 += 0.2) for (let a = -0.45; a <= 0.451; a += 0.03) for (let sp = 0.6; sp <= 2.2; sp += 0.05) {
      const s = { p: new V3(x0 + Math.sin(a) * sp * 0.125, WATER_Y, -0.34 - Math.cos(a) * sp * 0.125), v: new V3(Math.sin(a) * sp, 0, -Math.cos(a) * sp) };   // set down about 1/8 s after letting go
      for (let t = 0; t < 14; t += 1 / 30) { this.stepBoat(s, 1 / 30); if (Math.hypot(s.v.x, s.v.z) < 0.01) break; }
      const e = Math.hypot(s.p.x - want.x, (s.p.z - want.z) * 0.6) + Math.abs(x0) * 0.05;
      if (!best || e < best.e) best = { e, x0, a, sp };
    }
    this._sol.set(key, best);
    return best;
  }
  async bot(d, skill, rnd) {
    const side = this.side === -1 ? 'left' : 'right', h = d.hand(side), g = gaussOf(rnd), q = this.kit.quatWorld([0, 0, 0]);
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      // everyone goes for the gold ring; a grown-up who sees the gold berth already taken plays for a 20 beside it
      const G = this.berths.find(B => B.gold), taken = this.boats.some(b => b.wet && this.berthOf(b.wet.p) === G);
      const next = this.berths.filter(B => !B.gold && B.v).sort((a, b) => b.v - a.v || Math.abs((a.x0 + a.x1) / 2) - Math.abs((b.x0 + b.x1) / 2))[0];
      const S = this.solve(taken && skill > 0.4 && next ? next : G);
      const P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
      // where the hand lets go: over the water just past the quay edge, a little above it
      const rel = this.kit.toWorld([S.x0 + P.place * g(), WATER_Y + 0.12, -0.34]).sub(it.holdOffset.clone().applyQuaternion(q));
      await d.grab(side, it, this.kit.toWorld([0.1 * (this.side || 1), 1.05, 0.0]));
      await d.move(side, rel, 0.45, q);
      const a = S.a + P.dir * g(), sp = S.sp * (1 + P.speed * g());
      const v = this.kit.toWorld([Math.sin(a) * sp, 0, -Math.cos(a) * sp]).sub(this.kit.toWorld([0, 0, 0]));
      await d.throwVel(side, v, { dur: 0.32, late: 0.01, follow: 0.12 });
      await d.move(side, this.kit.toWorld([0.25 * (this.side || 1), 1.0, STAND]), 0.25);
      let t = 0;
      while (this.state === 'play' && (it.state === 'flying' || this.pending.length) && t < 18) { await d.wait('left', 0.1); t += 0.1; }
    }
  }
}

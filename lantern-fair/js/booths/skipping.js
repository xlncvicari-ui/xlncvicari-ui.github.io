// STONE SKIPPING: a long wooden water trough with buoys, like a calm little canal at the fair. Throw flat stones sidearm
// and count the skips.
// Real-life trick (Clanet, Hersen and Bocquet, Nature 2004): a stone skips when it meets the water fast, on a shallow path,
// with its leading edge tipped up a little (about 20 degrees is best), and it keeps skipping longer when it spins,
// because spin holds it steady. Thrown overhand, steep, slow or tipped nose-down, it just goes plop.
// Here: at each touch of the water the stone bounces if it is fast enough, its path is shallow enough and it is flat-ish
// with the front edge up; each bounce costs speed (more if the angles are off) and tips the front edge down a little
// (much less when it spins). Below a walking-pace speed, or nose-down, or on a steep path, it sinks.
// Points: 3 a skip, +2 for a stone that passes the red buoy, +4 for one past the gold buoy. ACE: 9 skips with one stone.
// Layouts: 0 Open Water, 1 Breakwater (a line of rocks across the water with one gap to skip through: +3 through it),
// 2 Floating Rings (three rings float on the water: +2 / +2 / +3 for a skip that touches down inside one).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { Booth, botNoise } from './base.js';
import { palazzi, archGate, lantern, pole, mask, mix, tint, gild } from './titan-deco.js';
import { velForSpeed } from '../core/throw.js';

const WATER_Y = 0.5, TANK_FLOOR = 0.12, TANK_X = 1.22, TANK_Z0 = -0.55, TANK_Z1 = -10.4;
const STONE_R = 0.036, STONE_H = 0.009;                  // radius, half-thickness
const V_MIN = 2.0;                                        // m/s along the water: slower and it sinks
const BETA_MAX = 34 * Math.PI / 180;                      // steepest path that still bounces
const A_BEST = 18 * Math.PI / 180, A_MIN = -6 * Math.PI / 180, A_MAX = 48 * Math.PI / 180, ROLL_MAX = 38 * Math.PI / 180;
const BUOYS = [{ z: -3.2, pts: 0, label: '' }, { z: -5.2, pts: 2, label: 'past the red buoy!' }, { z: -7.2, pts: 4, label: 'past the gold buoy!' }];
const ACE_SKIPS = 9, SKIP_PTS = 3;
const LAYOUTS = [
  { name: 'Open Water' },
  { name: 'Breakwater', wall: { z: -4.6, x0: -0.08, x1: 0.32, pts: 3 } },
  { name: 'Floating Rings', rings: [{ x: -0.05, z: -2.75, r: 0.36, pts: 2, col: 'red' }, { x: 0.12, z: -4.35, r: 0.32, pts: 2, col: 'gold' }, { x: 0.27, z: -5.95, r: 0.27, pts: 3, col: 'blue' }] },
];
const UPV = new V3(0, 1, 0);

export default class StoneSkipping extends Booth {
  static info = {
    id: 'skipping', name: 'Stone Skipping', icon: 'stone',
    how: 'Throw low from the side, front edge up a bit.', ace: `${ACE_SKIPS} skips with one stone`,
    items: 3,
    shell: { w: 3.2, d: 11, lane: true, counter: false },
    settleMax: 8,
    throwZ: -0.6,                   // the trough starts just past the counter line
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, len = TANK_Z0 - TANK_Z1, mz = (TANK_Z0 + TANK_Z1) / 2;
    // the trough: wooden sides and ends, a painted floor, water at waist height
    const wallH = WATER_Y + 0.08;
    for (const s of [-1, 1]) {
      k.box(0.08, wallH, len + 0.16, [s * (TANK_X + 0.04), wallH / 2, mz], p.wood, { collide: true, mat: 'wood' });
      k.box(0.14, 0.04, len + 0.2, [s * (TANK_X + 0.04), wallH + 0.02, mz], p.trim, { collide: true, mat: 'wood' });
    }
    // the near end sits just above the water, so a low throw clears it
    const nearH = WATER_Y + 0.025;
    k.box(TANK_X * 2 + 0.16, nearH, 0.08, [0, nearH / 2, TANK_Z0 + 0.04], p.wood, { collide: true, mat: 'wood' });
    k.box(TANK_X * 2 + 0.3, 0.025, 0.12, [0, nearH + 0.0125, TANK_Z0 + 0.04], p.trim, { collide: true, mat: 'wood' });
    k.box(TANK_X * 2 + 0.16, 1.2, 0.1, [0, 0.6, TANK_Z1 - 0.05], p.wood, { collide: true, mat: 'wood' });
    k.box(TANK_X * 2, 0.02, len, [0, TANK_FLOOR - 0.01, mz], p.dark, { collide: true, mat: 'ground', shade: 0 });
    // pebbles on the floor and reeds at the far end
    for (let i = 0; i < 26; i++) {
      const x = ((i * 0.618) % 1 - 0.5) * TANK_X * 1.8, z = TANK_Z0 - 0.4 - ((i * 0.377) % 1) * (len - 0.8);
      k.sphere(0.03 + (i % 3) * 0.012, [x, TANK_FLOOR + 0.005, z], i % 2 ? p.metal : p.cream, { seg: 6, scale: [1.3, 0.45, 1] });
    }
    for (let i = 0; i < 9; i++) {
      const x = -TANK_X + 0.15 + i * (TANK_X * 2 - 0.3) / 8;
      k.cyl(0.008, 0.012, 0.75 + (i % 3) * 0.15, [x, WATER_Y + 0.35, TANK_Z1 + 0.12], p.green, { seg: 5 });
      k.cyl(0.018, 0.018, 0.12, [x, WATER_Y + 0.72 + (i % 3) * 0.15, TANK_Z1 + 0.12], p.wood, { seg: 6 });
    }
    // buoys along the sides mark the distance (white, red, gold)
    const bcol = [p.white, p.red, p.gold];
    BUOYS.forEach((b, i) => {
      for (const s of [-1, 1]) {
        k.sphere(0.09, [s * (TANK_X - 0.14), WATER_Y + 0.02, b.z], bcol[i], { seg: 12, scale: [1, 0.8, 1] });
        k.cyl(0.012, 0.012, 0.3, [s * (TANK_X - 0.14), WATER_Y + 0.2, b.z], p.post, { seg: 5 });
        k.cone(0.07, 0.1, [s * (TANK_X - 0.14) + s * 0.04, WATER_Y + 0.31, b.z], bcol[i], { rot: [0, 0, -s * Math.PI / 2], seg: 3 });
      }
      // a rope line across the water at each buoy (just above it, no collision)
      k.cyl(0.006, 0.006, TANK_X * 2 - 0.28, [0, WATER_Y + 0.03, b.z], p.cream, { rot: [0, 0, Math.PI / 2], seg: 4 });
    });
    k.sphere(0.04, [0, 1.3, TANK_Z1 - 0.05], p.gold, { glow: true, seg: 8 });
    const L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    if (L.wall) {
      // the breakwater: a line of rocks across the water, one gap marked by two flags
      const W = L.wall;
      for (let x = -TANK_X + 0.08, i = 0; x < TANK_X; x += 0.19, i++) {
        if (x > W.x0 - 0.1 && x < W.x1 + 0.1) continue;
        const r = 0.12 + (i % 3) * 0.025;
        k.sphere(r, [x, WATER_Y + 0.06, W.z + ((i * 7) % 3 - 1) * 0.04], i % 2 ? p.metal : p.cream, { seg: 9, scale: [1, 1.15, 0.9], collide: true, mat: 'ground' });
      }
      for (const x of [W.x0 - 0.04, W.x1 + 0.04]) {
        k.cyl(0.015, 0.015, 0.55, [x, WATER_Y + 0.3, W.z], p.post, { seg: 6, collide: true, mat: 'wood' });
        k.cone(0.07, 0.11, [x + 0.05, WATER_Y + 0.52, W.z], p.gold, { rot: [0, 0, -Math.PI / 2], seg: 3 });
      }
    }
    // floating rings: flat on the water (painted, no collider: a stone skims over them)
    for (const r of L.rings || []) {
      k.torus(r.r, 0.025, [r.x, WATER_Y + 0.012, r.z], p[r.col], { rot: [Math.PI / 2, 0, 0], seg: 36, tseg: 6, shade: 0, ground: false });
      k.torus(r.r + 0.035, 0.006, [r.x, WATER_Y + 0.014, r.z], p.cream, { rot: [Math.PI / 2, 0, 0], seg: 36, tseg: 4, ground: false });
    }
    // the water itself: one see-through surface (drawn by the booth, not part of the merged wood)
    const wg = new THREE.PlaneGeometry(TANK_X * 2, len); wg.rotateX(-Math.PI / 2);
    // trough water from the palette (blue leaning teal), so it suits every fair (the Cloud Isles' own 'sea' is white cloud)
    this.waterColor = new THREE.Color(p.blue).lerp(new THREE.Color(p.teal), 0.35).getHex();
    this.water = new THREE.Mesh(wg, this.game.material(this.waterColor, 'glass'));
    this.water.position.set(0, WATER_Y, mz);
    this.root.add(this.water);
    // ripples: rings that spread from each skip
    const rg = new THREE.RingGeometry(0.85, 1, 28); rg.rotateX(-Math.PI / 2);
    this.ripples = new THREE.InstancedMesh(rg, this.game.material(p.white, 'glow'), 24);
    this.ripples.frustumCulled = false;
    this.root.add(this.ripples);
    this.rip = []; this._m = new THREE.Matrix4();
    this.drawRipples(0);

    this.stones = [];
    this.onStep(dt => this.water_(dt));
    this.dress();
  }

  // round six: the trough becomes a little rio. A stone bridge and a street of palazzi with a campanile close the far
  // end, striped mooring poles and candle lanterns line both quays, strings of lanterns cross overhead, the trough's
  // walls get a velvet band with gilt studs, and a column-and-arch gate stands over the throwing end
  dress() {
    const k = this.kit, p = this.pal, hw = 1.6, st = mix(p.cream, p.wall, 0.3), wallH = WATER_Y + 0.08;
    palazzi(k, p, { x0: -hw, x1: hw, z: -10.86, hMin: 2.6, hMax: 3.5, seed: 37, tower: 1.25, lit: 0.35 });
    // the bridge beyond the end wall: a stone arch, its deck and a parapet with balusters, a lantern at the crown
    const bz = -10.62;
    k.torus(1.35, 0.1, [0, 0.1, bz], st, { arc: Math.PI, scale: [1, 0.85, 1], seg: 32, tseg: 6, ground: false });
    for (let i = 0; i < 11; i++) { const a = Math.PI * (i + 0.5) / 11; k.box(0.03, 0.2, 0.2, [Math.cos(a) * 1.35, 0.1 + Math.sin(a) * 1.15, bz], mix(st, p.dark, 0.2), { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    for (const s of [-1, 1]) k.box(0.5, 1.2, 0.2, [s * 1.4, 0.6, bz], st, { ground: false });
    k.box(3.2, 0.08, 0.26, [0, 1.3, bz], st, { ground: false });
    k.box(3.2, 0.05, 0.1, [0, 1.62, bz + 0.06], st, { ground: false });
    for (let i = 0; i <= 18; i++) k.cyl(0.018, 0.026, 0.26, [-1.55 + i * 3.1 / 18, 1.47, bz + 0.06], st, { seg: 6, ground: false });
    lantern(k, p, [0, 1.65, bz + 0.06], 1.3);
    mask(k, p, [0, 1.12, bz + 0.12], 0.9, p.white, { plume: false });
    // quays: mooring poles and lanterns down both sides, strings of lanterns across
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const z = -2.2 - i * 2.4;
      pole(k, p, [s * 1.43, 0.1, z], 1.45 + ((i + (s > 0)) % 2) * 0.2, (i + (s > 0)) % 2 ? [p.cloth1, p.cream] : [p.teal, p.cream], 0.035);
      lantern(k, p, [s * 1.43, 0.1, z - 1.2], 1.4);
    }
    for (const z of [-3.4, -6.4, -9.2]) {
      const n = 10;
      for (let i = 0; i <= n; i++) { const t = i / n, x = -hw + 2 * hw * t, y = 2.35 - Math.sin(t * Math.PI) * 0.3; k.cyl(0.03, 0.03, 0.06, [x, y, z], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 8, ground: false }); }
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, x0 = -hw + 2 * hw * t0, x1 = -hw + 2 * hw * t1, y0 = 2.39 - Math.sin(t0 * Math.PI) * 0.3, y1 = 2.39 - Math.sin(t1 * Math.PI) * 0.3;
        k.box(Math.hypot(x1 - x0, y1 - y0), 0.006, 0.006, [(x0 + x1) / 2, (y0 + y1) / 2, z], p.dark, { rot: [0, 0, Math.atan2(y1 - y0, x1 - x0)], ground: false });
      }
      for (const s of [-1, 1]) k.cyl(0.03, 0.035, 2.35, [s * hw, 1.2, z], p.post, { seg: 8 });
    }
    // the trough's walls: a velvet band with gilt studs on the outside
    const len = TANK_Z0 - TANK_Z1, mz = (TANK_Z0 + TANK_Z1) / 2;
    for (const s of [-1, 1]) {
      k.box(0.008, 0.12, len, [s * (TANK_X + 0.085), wallH - 0.14, mz], p.cloth1, { ground: false });
      for (let i = 0; i < 20; i++) k.sphere(0.016, [s * (TANK_X + 0.09), wallH - 0.14, TANK_Z0 - 0.25 - i * (len - 0.5) / 19], p.gold, { seg: 6, scale: [0.5, 1, 1], ground: false });
    }
    archGate(k, p, { w: 2.9, z: -1.4, h: 2.0, rise: 0.36, drapes: true });
  }
  award(points, label, pos) { super.award(points, label, pos); gild(this, pos, 0.5); }

  makeItem(i) {
    const cols = [this.pal.metal, this.pal.cream, this.pal.wood];
    const g = new THREE.SphereGeometry(STONE_R, 16, 8); g.scale(1, (STONE_H * 1.25) / STONE_R, 0.9);
    const t = this.kit.thing(g, cols[i % 3], [0, 1, 0], [{ type: 'cyl', r: STONE_R * 0.92, hh: STONE_H }], { mat: 'ball', mass: 0.08, ccd: true, linDamp: 0, angDamp: 0.05, look: 'matte' });
    // held flat in the palm, on the hand's own up axis (so a wrist flick spins it without moving it)
    const it = this.item(t, { kind: 'stone', holdOffset: new V3(0, -0.025, 0), holdRot: [0, 0, 0], radius: 0.05 });
    it.skips = 0; it.sunk = false; it.far = 0;
    this.stones.push(it);
    return it;
  }
  slotPos(i, n) { const a = (i / n) * Math.PI * 2; return this.tray.localToWorld(new V3(Math.cos(a) * 0.075, 1.0 + i * 0.012, Math.sin(a) * 0.075)); }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }

  setup() {
    for (const s of this.stones) { s.skips = 0; s.sunk = false; s.far = 0; s.sinkTo = null; s.gap = false; s.rings = new Set(); }
    this.counts = [];
    this.rip.length = 0; this.drawRipples(0);
  }

  // ------------------------------------------------------------------ the water (120 Hz)
  water_(dt) {
    for (const s of this.stones) {
      if (s.state !== 'flying') continue;
      const b = s.body;
      if (s.sunk) { this.sinkStep(s, dt); continue; }
      const t = b.translation(), lv = b.linvel();
      const p = new V3(t.x, t.y, t.z), v = new V3(lv.x, lv.y, lv.z);
      if (!Number.isFinite(p.x + v.x)) continue;
      const l = this.kit.toLocal(p);
      if (Math.abs(l.x) > TANK_X || l.z > TANK_Z0 || l.z < TANK_Z1) continue;
      for (let k = 0; k < BUOYS.length; k++) if (l.z < BUOYS[k].z && s.far <= k) s.far = k + 1;
      if (this.L.wall && !s.gap && l.z < this.L.wall.z && l.x > this.L.wall.x0 && l.x < this.L.wall.x1 && l.y < WATER_Y + 0.4) s.gap = true;
      const r = b.rotation(), q = new Q(r.x, r.y, r.z, r.w);
      const n = UPV.clone().applyQuaternion(q);
      // a spinning stone holds its tilt (gyroscope); without spin it tumbles freely
      const w = b.angvel(), wv = new V3(w.x, w.y, w.z), spin = wv.dot(n);
      if (Math.abs(spin) > 4) b.setAngvel({ x: n.x * spin, y: n.y * spin, z: n.z * spin }, true);
      // under the surface some other way (off a wall): it sinks
      if (l.y < WATER_Y - 0.02) { this.sink(s, this.kit.toWorld(l.clone().setY(WATER_Y)), 0); continue; }
      // touching the water this step?
      if (v.y >= 0 || l.y + v.y * dt > WATER_Y + STONE_H) continue;
      this.touch(s, p, v, q, n, spin);
    }
  }

  touch(s, p, v, q, n0, spin) {
    const b = s.body, n = n0.y < 0 ? n0.clone().negate() : n0.clone();
    const vh = Math.hypot(v.x, v.z), beta = Math.atan2(-v.y, vh);
    const hd = vh > 1e-4 ? new V3(v.x / vh, 0, v.z / vh) : new V3(0, 0, -1);
    const side = new V3().crossVectors(hd, UPV).normalize();
    const attack = Math.asin(clamp(-n.dot(hd), -1, 1));          // + = leading edge up
    const roll = Math.asin(clamp(n.dot(side), -1, 1));
    const at = this.kit.toWorld(this.kit.toLocal(p).setY(WATER_Y));
    const need = V_MIN * (1 + 1.2 * ((attack - A_BEST) / 0.35) ** 2);   // the further from about 18 degrees, the faster it must be
    const ok = vh >= need && beta <= BETA_MAX && attack >= A_MIN && attack <= A_MAX && Math.abs(roll) <= ROLL_MAX;
    if (!ok) { this.sink(s, at, vh); return; }
    // a skip: the water pushes it up, the bounce costs speed (more when the angles are off)
    const deg = 180 / Math.PI;
    const keep = clamp(0.9 - 0.005 * Math.abs(attack - A_BEST) * deg - 0.003 * beta * deg - 0.002 * Math.abs(roll) * deg, 0.55, 0.9);
    const nvh = vh * keep;
    const nvy = 0.15 * -v.y + (0.04 + 0.12 * Math.max(0, Math.sin(attack))) * nvh;
    // the touch tips the front edge down a little; spin (a gyroscope) resists it
    const tip = (6 / (1 + (spin / 7) ** 2)) / deg;
    const nq = new Q().setFromAxisAngle(side, -tip).multiply(q);
    b.setRotation({ x: nq.x, y: nq.y, z: nq.z, w: nq.w }, true);
    const sp = spin * 0.9, nn = UPV.clone().applyQuaternion(nq);
    b.setAngvel({ x: nn.x * sp, y: nn.y * sp, z: nn.z * sp }, true);
    b.setLinvel({ x: hd.x * nvh, y: nvy, z: hd.z * nvh }, true);
    b.setTranslation({ x: p.x, y: at.y + STONE_H + 0.002, z: p.z }, true);
    s.skips++;
    const lt = this.kit.toLocal(at);
    (this.L.rings || []).forEach((r, i) => { if (!s.rings.has(i) && Math.hypot(lt.x - r.x, lt.z - r.z) < r.r) { s.rings.add(i); this.game.audio?.play('ding', { pos: at, strength: 0.5 }); this.game.fx?.burst?.('sparkle', at, this.pal[r.col]); } });
    this.ripple(at, 0.6 + 0.08 * vh);
    this.game.audio?.play('skip', { pos: at, strength: clamp(vh / 9, 0.25, 1) });
    if (s.skips >= 3) this.game.fx?.popup?.(`${s.skips}`, at.clone().add(new V3(0, 0.25, 0)), this.player);
    if (s.skips === ACE_SKIPS) this.game.fx?.burst?.('sparkle', at, this.pal.gold);
  }

  // plop: it slips under and settles on the floor of the trough
  sink(s, at, vh) {
    s.sunk = true;
    const b = s.body;
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    b.setBodyType(2, true);
    s.sinkTo = at.clone(); s.sinkTo.y = this.kit.toWorld([0, TANK_FLOOR + STONE_H, 0]).y;
    this.game.fx?.burst?.('splash', at, this.waterColor);
    this.game.audio?.play('splash', { pos: at, strength: 0.4 });
    this.ripple(at, 0.9);
  }
  sinkStep(s, dt) {
    const b = s.body, t = b.translation();
    const y = Math.max(s.sinkTo.y, t.y - 0.35 * dt);
    b.setNextKinematicTranslation({ x: t.x, y, z: t.z });
  }

  ripple(at, size) {
    this.rip.push({ p: this.kit.toLocal(at), t0: this.game.time || 0, size });
    if (this.rip.length > 24) this.rip.shift();
  }
  drawRipples(now) {
    const m = this._m;
    for (let i = 0; i < 24; i++) {
      const r = this.rip[i];
      let sc = 0;
      if (r) { const age = now - r.t0; sc = age < 1.6 ? (0.04 + age * 0.22) * r.size * (age > 1.3 ? (1.6 - age) / 0.3 : 1) : 0; }
      m.makeScale(sc || 1e-5, 1, sc || 1e-5).setPosition(r ? r.p.x : 0, WATER_Y + 0.004, r ? r.p.z : 0);
      this.ripples.setMatrixAt(i, m);
    }
    this.ripples.instanceMatrix.needsUpdate = true;
  }
  tick() { this.drawRipples(this.game.time || 0); }
  idleTick() { this.drawRipples(this.game.time || 0); }

  afterThrow(s) {
    if (s.kind !== 'stone') return;
    this.counts.push(s.skips);
    const at = s.position.clone().add(new V3(0, 0.4, 0));
    if (s.skips) this.award(s.skips * SKIP_PTS, `${s.skips} skip${s.skips === 1 ? '' : 's'}`, at);
    else this.game.fx?.say?.('Plop! Flatter and lower', at);
    for (let k = 1; k < BUOYS.length; k++) if (s.far > k && BUOYS[k].pts) this.award(BUOYS[k].pts, BUOYS[k].label, at.clone().add(new V3(0, 0.15 * k, 0)));
    if (s.gap) this.award(this.L.wall.pts, 'through the gap!', at.clone().add(new V3(0, 0.5, 0)));
    for (const i of s.rings) this.award(this.L.rings[i].pts, 'in the ring!', at.clone().add(new V3(0, 0.6 + 0.12 * i, 0)));
    if (s.skips >= ACE_SKIPS) { this.makeAce(at); this.clear(); }
    this.detail = `skips ${this.counts.join(', ')}`;
  }

  // where a good first touch lands on the water (the aim helper treats it like a ball throw)
  aimTargets() { return [this.kit.toWorld([0, WATER_Y, this.line - 3.2])]; }

  // ------------------------------------------------------------------ a scripted skipper
  // Sidearm from hip height, the stone tipped up at the front, a wrist flick for spin. Speed, path, tilt and spin all
  // get better with skill.
  async bot(d, skill, rnd) {
    const sx = this.side || 1, side = sx === -1 ? 'left' : 'right', h = d.hand(side);
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const ready = this.kit.toWorld([0.42 * sx, 0.98, this.line - 0.02]);
      await d.grab(side, it, ready);
      // aim down the middle of the trough, a shallow downward path
      const S = 5.8 + 3.4 * Math.min(1, skill / 0.6);          // grown-ups throw hard enough; the skill is in the angles
      const L = this.L, aimX = L.wall ? (L.wall.x0 + L.wall.x1) / 2 : L.rings ? L.rings[1].x : 0, aimZ = L.wall ? L.wall.z : L.rings ? L.rings[1].z : this.line - 3.2;
      const tgt = this.kit.toWorld([aimX, WATER_Y, aimZ]);
      const flat = tgt.clone().sub(h.holdPoint()); flat.y = 0; flat.normalize();
      const down = (4 + (1 - skill) * 8) * Math.PI / 180;
      let v0 = flat.clone().multiplyScalar(Math.cos(down) * S).setY(-Math.sin(down) * S);
      // from far back that path would land short of the trough: a person throws it a little longer, just past the near end
      const p0 = h.holdPoint().clone(), lp = this.kit.toLocal(p0), lv = this.kit.toLocal(p0.clone().add(v0)).sub(lp);
      const tw = (lv.y + Math.sqrt(lv.y * lv.y + 19.62 * Math.max(0, lp.y - WATER_Y))) / 9.81;
      if (lp.z + lv.z * tw > TANK_Z0 - 0.3) v0 = velForSpeed(p0, this.kit.toWorld([lp.x * 0.5, WATER_Y, TANK_Z0 - 0.35]), S) || v0;
      const v = botNoise(v0, skill, rnd);
      // the wrist: front edge up about 18 degrees, a little roll; noisier for beginners
      const attack = (17 + g() * (2 + (1 - skill) * 16)) * Math.PI / 180, roll = g() * (2 + (1 - skill) * 16) * Math.PI / 180;
      const yaw = Math.atan2(-flat.x, -flat.z);
      const q = new Q().setFromEuler(new THREE.Euler(attack, yaw, roll, 'YXZ'));
      await d.move(side, h.pos.clone(), 0.15, q);
      const n = UPV.clone().applyQuaternion(q), w = (4 + 16 * skill) * (0.8 + 0.4 * rnd());
      await d.throwVel(side, v, { late: 0.012, dur: 0.3, spin: n.multiplyScalar(w * sx) });
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.0, this.line]), 0.2, new Q());
      await this.botWaitSettled(d, 12);
    }
  }
}

// WISHING FOUNTAIN: a tiered Venetian fountain of cream stone across a little piazza: a wide low pool, a basin on a
// column above it, a small basin on top with a gilded spout, water spilling from tier to tier. Toss six coins into it.
// A coin flips as it flies, lands with a plip and a ring of ripples, slows in the water and sinks to the floor of the
// basin. Scallop shells lie on the basin floors; one gold shell sits in the top basin.
// Real-life trick (a coin toss at a fountain): a coin is light and flat, so a hard flat throw skids off a rim and a
// wild one hits the column; the coins that stay are tossed underhand on a soft, high arc that drops straight in. And
// a coin keeps sliding a little after it splashes, so you land it a touch short of the shell you want.
// Here: coins fly real arcs and bounce off the stone (rims, the column, the bowls' outsides, the wall); a coin that
// drops into the water is caught by it: it keeps a fifth of its sideways speed, which the water soaks up in a few cm,
// and sinks to the floor where it is counted.
// Points per coin, where it settles: low pool 5, middle basin 10, top basin 15; a coin on a scallop shell scores more
// (pool shell 9, middle shell 14). Six coins, capped at 99. ACE: a coin on the gold shell in the top basin.
// Layouts: THREE TIERS (the classic round fountain), TURNING CROWN (the top basin's water turns slowly and carries the
// gold shell round: lead it), WALL FOUNTAIN (three half basins stepped up a palazzo wall; overthrows bounce off the
// wall and drop into the basins below).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth, botNoise } from './base.js';
import { velForTime } from '../core/throw.js';
import * as TD from './titan-canal-deco.js';

const COIN_R = 0.016, COIN_H = 0.0022;
const KEEP = 0.2, SOAK = 7, SINK = 0.32;          // share of sideways speed kept at the splash, water drag (1/s), sink speed
const VAL = [4, 8, 14], SHELL_VAL = [7, 12];
// basins: x, z (centre), rim (top of the lip, y), r (inside radius), depth (rim to floor), half: a half basin against a wall
// shells: [tier, angle (rad, 0 = toward you), distance from the centre, radius], gold marks the ACE shell
const LAYOUTS = [
  { name: 'Three Tiers', c: [0, -2.35], basins: [{ rim: 0.34, r: 0.74, depth: 0.22 }, { rim: 0.98, r: 0.36, depth: 0.1 }, { rim: 1.44, r: 0.16, depth: 0.07 }],
    shells: [[0, -0.9, 0.52, 0.075], [0, 0.9, 0.52, 0.075], [0, Math.PI, 0.55, 0.075], [1, -0.7, 0.24, 0.06], [1, 0.7, 0.24, 0.06], [2, 0, 0.085, 0.045, 'gold']] },
  { name: 'Turning Crown', c: [0, -2.3], spin: 0.6, basins: [{ rim: 0.34, r: 0.74, depth: 0.22 }, { rim: 0.98, r: 0.36, depth: 0.1 }, { rim: 1.44, r: 0.17, depth: 0.07 }],
    shells: [[0, -0.9, 0.52, 0.075], [0, 0.9, 0.52, 0.075], [0, Math.PI, 0.55, 0.075], [1, -0.7, 0.24, 0.06], [1, 0.7, 0.24, 0.06], [2, 0, 0.1, 0.042, 'gold']] },
  { name: 'Wall Fountain', c: [0, -2.9], half: true, basins: [{ rim: 0.42, r: 0.66, depth: 0.24 }, { rim: 1.08, r: 0.34, depth: 0.1 }, { rim: 1.62, r: 0.25, depth: 0.08 }],
    shells: [[0, -0.6, 0.42, 0.075], [0, 0.6, 0.42, 0.075], [0, 0, 0.5, 0.075], [1, -0.5, 0.2, 0.06], [1, 0.5, 0.2, 0.06], [2, 0.3, 0.13, 0.045, 'gold']] },
];
const ROW = new V3(0, 1, 0);

export default class WishingFountain extends Booth {
  static info = {
    id: 'fountain', name: 'Wishing Fountain', icon: 'coin',
    how: 'Toss coins softly into the fountain. Higher basins and the shells pay more.', ace: 'A coin on the gold shell at the top',
    items: 6, shell: { w: 3.0, d: 3.6, walls: false, back: false }, settleMax: 6, wrap: 1.0,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0], stone = p.stone ?? p.metal;
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    const [cx, cz] = L.c;
    this.basins = L.basins.map((b, i) => ({ ...b, i, x: cx, z: cz + (L.half ? 0.0 : 0), floor: b.rim - b.depth, water: b.rim - 0.025, spin: i === 2 ? (L.spin || 0) : 0 }));
    const phi = L.half ? [-Math.PI / 2, Math.PI] : [0, Math.PI * 2];
    // a paved piazza under it all
    k.box(2.8, 0.02, 2.4, [0, 0.01, cz + 0.4], p.cream, { ground: false });
    for (let i = 0; i < 7; i++) k.box(0.01, 0.004, 2.4, [-1.2 + i * 0.4, 0.022, cz + 0.4], stone, { ground: false });
    // ---- the basins: a lathe bowl (with a real collider) and its water
    for (const B of this.basins) {
      const R = B.r, t = 0.035, D = B.depth + 0.02;
      const prof = B.i === 0
        ? [[0, 0], [R + t, 0], [R + t, B.rim - 0.03], [R + t + 0.02, B.rim - 0.02], [R + t + 0.02, B.rim], [R, B.rim], [R, B.floor], [0, B.floor]]
        : [[0.05, B.floor - D * 0.9], [R * 0.6, B.floor - D * 0.6], [R + t, B.rim - 0.04], [R + t + 0.015, B.rim], [R, B.rim], [R * 0.97, B.floor], [0, B.floor]];
      const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 36, phi[0], phi[1]);
      k.add(g, [B.x, 0, B.z], B.i === 2 ? p.cream : p.wall, { collide: 'trimesh', mat: 'stone' });
      k.torus(R + t * 0.5, 0.012, [B.x, B.rim, B.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 36, arc: L.half ? Math.PI : Math.PI * 2, ground: false });
      const wg = new THREE.CircleGeometry(R - 0.004, 36, L.half ? Math.PI : 0, L.half ? Math.PI : Math.PI * 2).rotateX(-Math.PI / 2);
      k.add(wg, [B.x, B.water, B.z], p.teal, { ground: false, shade: 0 });
    }
    // the column through the basins, the spout and the spilling water (no collider on the falls: coins pass them)
    const top = this.basins[2];
    if (!L.half) {
      k.cyl(0.07, 0.09, this.basins[1].floor - 0.1, [cx, (this.basins[1].floor - 0.1) / 2, cz], p.cream, { collide: true, mat: 'stone', seg: 14 });
      k.cyl(0.05, 0.06, top.floor - this.basins[1].floor, [cx, (top.floor + this.basins[1].floor) / 2, cz], p.cream, { collide: true, mat: 'stone', seg: 12 });
      k.cyl(0.018, 0.024, 0.14, [cx, top.water + 0.07, cz], p.gold, { collide: true, mat: 'metal', seg: 10 });
      k.sphere(0.03, [cx, top.water + 0.15, cz], p.gold, { seg: 10 });
      for (const B of this.basins.slice(1)) k.cyl(B.r + 0.03, B.r + 0.05, B.depth * 3, [cx, B.rim - B.depth * 1.5 - 0.02, cz], p.glass, { seg: 28, open: true, ground: false, shade: 0 });
    } else {
      // the palazzo wall: terracotta with a cream niche and three spouting masks (our own: a round sun face)
      const wz = cz - 0.03;
      k.box(2.6, 2.3, 0.12, [0, 1.15, wz - 0.06], p.wall, { collide: true, mat: 'stone' });
      k.box(1.5, 2.0, 0.02, [0, 1.15, wz + 0.01], p.cream, { ground: false });
      k.torus(0.75, 0.04, [0, 2.15, wz + 0.02], p.gold, { arc: Math.PI, seg: 20 });
      for (const B of this.basins) {
        k.sphere(0.07, [0, B.rim + 0.22, wz + 0.04], p.gold, { seg: 12, scale: [1, 1, 0.5] });
        k.box(0.004, 0.2, 0.03, [0, B.rim + 0.08, B.z - B.r * 0.15], p.glass, { ground: false, shade: 0 });
      }
      for (const s of [-1, 1]) k.box(0.18, 2.3, 0.18, [s * 1.1, 1.15, wz + 0.05], p.trim, {});
    }
    // a low stone kerb where you stand (the counter), two lantern posts
    for (const s of [-1, 1]) {
      k.cyl(0.03, 0.035, 1.8, [s * 1.25, 0.9, cz + 0.6], p.dark, { seg: 8 });
      k.sphere(0.07, [s * 1.25, 1.85, cz + 0.6], p.bulb, { glow: true, seg: 10 });
      k.cone(0.09, 0.08, [s * 1.25, 1.94, cz + 0.6], p.trim, { seg: 8 });
    }
    this._decor(cx, cz);
    // ---- the shells: painted scallops on the floors; the gold one rides the turning water on Turning Crown
    const shellGeo = (r, col) => merged([
      { geom: new THREE.CircleGeometry(r, 18, 0, Math.PI).rotateX(-Math.PI / 2), color: col, pos: [0, 0, -r * 0.3] },
      ...[0, 1, 2, 3, 4].map(j => ({ geom: new THREE.BoxGeometry(0.003, 0.003, r * 0.9), color: this.pal.cream, pos: [Math.sin((j - 2) * 0.55) * r * 0.45, 0.002, -r * 0.3 - Math.cos((j - 2) * 0.55) * r * 0.45], rot: [0, (j - 2) * 0.55, 0] })),
    ]);
    this.shells = L.shells.map(([tier, ang, dist, r, gold]) => {
      const B = this.basins[tier];
      const m = new THREE.Mesh(shellGeo(r, gold ? p.gold : p.pink), this.game.material(0, 'vertex'));
      this.root.add(m);
      const S = { tier, ang, dist, r, gold: !!gold, m, B };
      this._shellPose(S, 0);
      return S;
    });
    // ripples on the water (instanced rings)
    const rg = new THREE.RingGeometry(0.85, 1, 24); rg.rotateX(-Math.PI / 2);
    this.ripples = new THREE.InstancedMesh(rg, this.game.material(p.white, 'glow'), 12);
    this.ripples.frustumCulled = false;
    this.root.add(this.ripples);
    this.rip = []; this._m = new THREE.Matrix4();
    this.t = 0;
    this.onStep(dt => this._water(dt));
  }

  // ---- round six: a piazza in front of a palazzo front. An arched gate with a mask over the counter, palazzi behind the
  // fountain, gilt trim on the counter, carved masks on the pool's face, a Saturn ring round the spout, a ring of
  // Istrian paving round the pool, lemon trees in terracotta pots, lanterns. Static, no colliders.
  _decor(cx, cz) {
    const k = this.kit, p = this.pal, T = TD.tones(p), L = this.L, pool = this.basins[0];
    TD.gate(k, p, { w: 2.7, z: -0.98, h: 2.45, style: 'arch', crest: 'mask', r: 0.07, seed: 31 });
    TD.palazzi(k, p, { x0: -1.8, x1: 1.8, z: L.half ? -3.15 : -3.55, h: L.half ? [2.6, 3.4] : [2.0, 3.0], seed: 32, lit: 0.4 });
    TD.saturnSky(k, p, [-1.0, L.half ? 4.2 : 3.9, -4.2], 0.4);
    TD.giltTrim(k, p, -1.38, 1.38, 0.82, -0.443, { step: 0.3, h: 0.07 });
    // the piazza: a ring of Istrian stone round the pool and a starburst of lines out from it
    if (!L.half) {
      k.torus(pool.r + 0.25, 0.04, [cx, 0.022, cz], T.istria, { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.12], seg: 40, tseg: 4 });
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2;
        k.box(0.03, 0.006, 0.3, [cx + Math.sin(a) * (pool.r + 0.42), 0.023, cz + Math.cos(a) * (pool.r + 0.42)], TD.tint(T.istria, i), { rot: [0, a, 0], ground: false });
      }
      // carved masks on the pool's face, a Saturn ring round the gilt ball on the spout, gilt bands on the column
      for (const a of [-0.45, 0, 0.45]) TD.mask(k, p, [cx + Math.sin(a) * (pool.r + 0.06), 0.2, cz + Math.cos(a) * (pool.r + 0.06)], 0.55, { plumes: false, color: T.istria });
      const top = this.basins[2];
      k.torus(0.055, 0.006, [cx, top.water + 0.15, cz], p.gold, { rot: [Math.PI / 2 - 0.4, 0, 0.3], seg: 20, tseg: 3, ground: false });
      for (const y of [0.12, this.basins[1].floor - 0.18]) k.cyl(0.095, 0.095, 0.025, [cx, y, cz], p.gold, { seg: 14 });
    } else {
      for (const s of [-1, 1]) { k.box(0.24, 0.1, 0.24, [s * 1.1, 2.35, cz + 0.02], T.istria, {}); TD.lantern(k, p, [s * 1.1, 2.52, cz + 0.02], 1.1); }
      TD.mask(k, p, [0, 2.5, cz + 0.02], 1.4);
    }
    // lemon trees in terracotta pots at the piazza's corners
    for (const s of [-1, 1]) for (const z of [cz - 0.85, cz + 0.55]) {
      if (L.half && z < cz) continue;
      const x = s * 1.45;
      k.cyl(0.13, 0.1, 0.24, [x, 0.12, z], T.terracotta, { seg: 12 });
      k.torus(0.13, 0.015, [x, 0.24, z], T.terracotta, { rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 4 });
      k.cyl(0.015, 0.02, 0.35, [x, 0.42, z], p.wood, { seg: 6 });
      k.sphere(0.22, [x, 0.72, z], TD.tint(p.green, x + z, 0.08), { seg: 10, scale: [1, 0.9, 1] });
      for (let j = 0; j < 6; j++) { const a = j * 1.05 + s; k.sphere(0.025, [x + Math.cos(a) * 0.19, 0.68 + (j % 3) * 0.06, z + Math.sin(a) * 0.19], p.yellow, { seg: 6, ground: false }); }
    }
  }

  // where a shell is now (booth-local x, z) and its mesh pose
  _shellAt(S, t = this.t) { const a = S.ang + (S.B.spin || 0) * t; return [S.B.x + Math.sin(a) * S.dist, S.B.z + Math.cos(a) * S.dist, a]; }
  _shellPose(S, t) { const [x, z, a] = this._shellAt(S, t); S.m.position.set(x, S.B.floor + 0.003, z); S.m.rotation.set(0, a, 0); }

  makeItem(i) {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(COIN_R, COIN_R, COIN_H * 2, 18), color: p.gold },
      { geom: new THREE.TorusGeometry(COIN_R * 0.7, 0.0012, 4, 16).rotateX(Math.PI / 2), color: p.yellow, pos: [0, COIN_H, 0] },
      // round six (visual only): a milled edge, Saturn struck on one face, a lion's mask boss on the other
      { geom: new THREE.TorusGeometry(COIN_R, 0.0008, 3, 24).rotateX(Math.PI / 2), color: p.yellow, pos: [0, 0, 0] },
      { geom: new THREE.SphereGeometry(COIN_R * 0.3, 8, 5), color: p.yellow, pos: [0, COIN_H * 0.9, 0], scale: [1, 0.25, 1] },
      { geom: new THREE.TorusGeometry(COIN_R * 0.45, 0.0007, 3, 14).rotateX(Math.PI / 2 - 0.35), color: p.yellow, pos: [0, COIN_H * 1.05, 0] },
      { geom: new THREE.TorusGeometry(COIN_R * 0.7, 0.0012, 4, 16).rotateX(Math.PI / 2), color: p.yellow, pos: [0, -COIN_H, 0] },
      { geom: new THREE.SphereGeometry(COIN_R * 0.35, 8, 5), color: p.yellow, pos: [0, -COIN_H * 0.9, 0], scale: [1, 0.25, 1] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], [{ type: 'cyl', r: COIN_R, hh: COIN_H }], { mat: 'metal', mass: 0.008, ccd: true, linDamp: 0.02, angDamp: 0.02 });
    const it = this.item(t, { kind: 'coin', holdOffset: new V3(0, -0.015, -0.035), holdRot: [0, 0, 0], radius: 0.03 });
    const base = Object.getPrototypeOf(it).settleCheck;
    // a coin caught by the water is done when it lies on the basin floor; anything else settles the usual way
    it.settleCheck = function (dt, now, floorY, maxT) {
      if (this.state === 'flying' && this.cap) { if (this.cap.rest || now - this.thrownAt > maxT) { this.state = 'done'; return true; } return false; }
      return base.call(this, dt, now, floorY, maxT);
    };
    it.cap = null;
    return it;
  }
  slotPos(i, n) { const a = (i / n) * Math.PI * 2; return this.tray.localToWorld(new V3(Math.cos(a) * 0.085, 1.0 + (i % 2) * 0.01, Math.sin(a) * 0.085)); }
  onThrow(it) {
    it.cap = null; it.vMax = null;
    // a flipped coin: it spins end over end round the axis across its flight
    const v = it.releaseVel, ax = new V3().crossVectors(v, ROW);
    if (ax.lengthSq() > 1e-6) { ax.normalize().multiplyScalar(-22); const w = it.body.angvel(); it.body.setAngvel({ x: w.x * 0.3 + ax.x, y: w.y * 0.3 + ax.y, z: w.z * 0.3 + ax.z }, true); }
  }

  setup() {
    this.t = 0; this.scored = 0; this.counts = []; this.hit = { pool: 0, mid: 0, top: 0, shells: 0 };
    for (const it of this.items) it.cap = null;
    this.rip.length = 0;
    for (const S of this.shells) this._shellPose(S, 0);
  }

  // ------------------------------------------------------------------ the water (120 Hz)
  _water(dt) {
    this.t += dt;
    for (const S of this.shells) if (S.B.spin) this._shellPose(S, this.t);
    for (const it of this.items) {
      if (it.state !== 'flying' && !(it.state === 'done' && it.cap)) { if (it.state === 'rest' || it.state === 'held') it.cap = null; continue; }
      const b = it.body;
      if (it.cap) { this._sink(it, dt); continue; }
      const t = b.translation(), l = new V3(t.x, t.y, t.z).applyMatrix4(this.inv);
      if (!Number.isFinite(l.x)) continue;
      // a thin light coin can be flung by the solver off a stone edge: it never leaves a bounce faster than it came
      const lv = b.linvel();
      const sp = Math.hypot(lv.x, lv.y, lv.z), cap = (it.vMax ??= it.releaseVel.length() + 0.3);
      if (sp > cap) { const k = cap / sp; b.setLinvel({ x: lv.x * k, y: lv.y * k, z: lv.z * k }, true); }
      else it.vMax = Math.max(sp + 0.05, cap - 0.6 * dt);
      for (let i = this.basins.length - 1; i >= 0; i--) {
        const B = this.basins[i], dx = l.x - B.x, dz = l.z - B.z;
        if (Math.hypot(dx, dz) < B.r - COIN_R && l.y < B.water && l.y > B.floor - 0.02 && (!this.L.half || dz > -0.01)) { this._catch(it, B, l); break; }
      }
    }
  }
  _catch(it, B, l) {
    const b = it.body, lv = b.linvel(), v = new V3(lv.x, lv.y, lv.z).applyQuaternion(this.kit.quatWorld([0, 0, 0]).invert());
    it.cap = { B, p: l.clone().setY(Math.min(l.y, B.water)), v: new V3(v.x * KEEP, 0, v.z * KEEP), rest: false, flat: new Q().setFromEuler(new THREE.Euler(0, Math.atan2(v.x, v.z), 0)) };
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    b.setBodyType(2, true);
    const at = this.kit.toWorld([l.x, B.water, l.z]);
    this.game.audio?.play('splash', { pos: at, strength: 0.3 });
    this.game.fx?.burst?.('splash', at, this.pal.white, 0.5);
    this.rip.push({ x: l.x, y: B.water + 0.003, z: l.z, t0: this.t });
    if (this.rip.length > 12) this.rip.shift();
  }
  _sink(it, dt) {
    const c = it.cap, B = c.B, b = it.body;
    if (!c.rest) {
      c.v.multiplyScalar(Math.exp(-SOAK * dt));
      c.p.addScaledVector(c.v, dt);
      c.p.y = Math.max(B.floor + COIN_H, c.p.y - SINK * dt);
      // the bowl's wall keeps it in
      const dx = c.p.x - B.x, dz = c.p.z - B.z, rr = Math.hypot(dx, dz), lim = B.r - COIN_R - 0.01;
      if (rr > lim) { c.p.x = B.x + dx / rr * lim; c.p.z = B.z + dz / rr * lim; c.v.multiplyScalar(0.3); }
      if (this.L.half && dz < 0.01) c.p.z = B.z + 0.01;
      if (c.p.y <= B.floor + COIN_H + 1e-4 && c.v.length() < 0.01) {
        c.rest = true;
        c.ang = Math.atan2(c.p.x - B.x, c.p.z - B.z) - B.spin * this.t; c.rad = Math.hypot(c.p.x - B.x, c.p.z - B.z);
      }
    } else if (B.spin) {
      const a = c.ang + B.spin * this.t;
      c.p.x = B.x + Math.sin(a) * c.rad; c.p.z = B.z + Math.cos(a) * c.rad;
    }
    const w = this.kit.toWorld(c.p), q = this.kit.quatWorld([0, 0, 0]).multiply(c.flat);
    b.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z }); b.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
  }

  tick() { this._ripples(); }
  idleTick() { this._ripples(); }
  _ripples() {
    const m = this._m;
    for (let i = 0; i < 12; i++) {
      const r = this.rip[i]; let sc = 0;
      if (r) { const age = this.t - r.t0; sc = age < 1.4 ? (0.02 + age * 0.12) * (age > 1.1 ? (1.4 - age) / 0.3 : 1) : 0; }
      m.makeScale(sc || 1e-5, 1, sc || 1e-5).setPosition(r ? r.x : 0, r ? r.y : 0, r ? r.z : 0);
      this.ripples.setMatrixAt(i, m);
    }
    this.ripples.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------ scoring
  afterThrow(it) {
    const at = it.position.clone().add(new V3(0, 0.3, 0));
    let pts = 0, label = '';
    if (it.cap) {
      const B = it.cap.B, c = it.cap.p;
      pts = VAL[B.i]; label = ['in the pool', 'middle basin', 'top basin'][B.i];
      for (const S of this.shells) {
        if (S.B !== B) continue;
        const [sx, sz] = this._shellAt(S);
        if (Math.hypot(c.x - sx, c.z - sz) > S.r) continue;
        if (S.gold) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.detail = 'On the gold shell!'; this.clear(); return; }
        pts = SHELL_VAL[B.i]; label = 'on a shell!'; this.hit.shells++;
        this.game.fx?.burst?.('sparkle', it.position, this.pal.pink, 0.4);
      }
      this.hit[['pool', 'mid', 'top'][B.i]]++;
    } else { this.game.fx?.say?.('Plink! Softer and higher', at); }
    this.counts.push(pts);
    const add = Math.min(pts, 99 - this.scored);
    if (add > 0) { this.scored += add; this.award(add, label, at); }
    this.detail = `top ${this.hit.top}, middle ${this.hit.mid}, pool ${this.hit.pool}, shells ${this.hit.shells}`;
  }

  aimTargets() { const B = this.basins[2]; return [this.kit.toWorld([B.x, B.rim, B.z])]; }

  // ------------------------------------------------------------------ a scripted wisher
  // Underhand lobs. A child aims at the middle basin, a casual player at the top basin, a practised one at the gold
  // shell (leading it on the Turning Crown, landing a touch short for the slide).
  async bot(d, skill, rnd) {
    const T = 0.85 + 0.25 * skill;          // practised players lob higher, so the coin drops in steeply
    while (this.state === 'play' && this.left > 0) {
      const gold = this.shells.find(S => S.gold), top = this.basins[2], mid = this.basins[1];
      let tgt;
      if (skill > 0.75) {
        const [sx, sz] = this._shellAt(gold, this.t + T + 0.9);
        tgt = [sx, top.rim, sz + 0.02];
      } else if (skill > 0.4) tgt = [top.x, top.rim, top.z + (this.L.half ? 0.08 : 0)];
      else tgt = [mid.x, mid.rim, mid.z + (this.L.half ? 0.12 : 0.1)];
      await this.botThrow(d, this.kit.toWorld(tgt), { time: T, skill, rnd, ready: this.kit.toWorld([0.15 * (this.side || 1), 1.0, this.line - 0.1]) });
      await this.botWaitSettled(d);
    }
  }
}

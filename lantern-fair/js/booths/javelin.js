// STAR JAVELIN: a sand lane running down the canyon, with a target of painted rings raked into the sand far away and a
// gold hoop standing up on an Art Deco arch on the way. Take a javelin from the rack (hold it by the red cord grip in its
// middle), raise it over your shoulder, and throw it over-arm, point first. It flies a long, lazy Mars arc and sticks in
// the sand where its point comes down.
// Real-life trick (the javelin): a javelin turns its point into the wind like a weathervane, because its tail drags more
// than its point; thrown along its own line it flies clean and lands point first. Thrown hard it vanes quickly; a soft,
// floppy throw turns slowly and lands flat. And on Mars a gentle push goes a very long way (0.38 g): most people throw far
// too hard the first time. Aim the arc, not the target: a throw that rises through the gold hoop comes down steep.
// Here: every physics step the javelin gets the lift of Mars gravity (0.62 of its weight), turns its point toward the way
// it is flying (faster the faster it goes), and the moment its point reaches the sand it sticks (if it came in point
// first, within 55 degrees of its flight). A javelin that lands flat or tail first skids and doesn't stick.
// Points (three javelins): stuck in the bull 31, second ring 22, third 14, outer ring 7; a flat landing on the rings 3;
// through the gold hoop +2. ACE: one javelin through the gold hoop AND stuck in the bull.
// Layouts:
//   0 Open Range:    the hoop on its arch a third of the way down, the target straight on.
//   1 Over the Mesa: a flat-topped red mesa wall stands across the lane; the hoop sits on top of it and the target is
//                    beyond, out of a flat throw's reach (a javelin into the mesa stays there).
//   2 Drifting Hoop: the gold hoop hangs from a rail and drifts slowly side to side (the same every turn); the target is
//                    off to the right. Time the throw so the hoop is in the javelin's path when it gets there.
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import * as Deco from './mars-deco.js';
import { Booth, botNoise } from './base.js';

const G = 9.81, LIFT = 0.62, GL = G * (1 - LIFT);
const LEN = 1.2, HALF = LEN / 2, MASS = 0.3;
const SAND_Y = 0.16, DEPTH = 0.07;                 // top of the sand bed; how deep a point goes in
const VANE = 0.18, VANE_MAX = 9;                   // weathervaning rate = VANE * V^2 (rad/s), capped
const STICK_COS = Math.cos(55 * Math.PI / 180), STICK_V = 1.2;
const RINGS = [[0.11, 31, 'BULL!'], [0.5, 24, 'second ring'], [0.95, 17, 'third ring'], [1.45, 10, 'on the target']];
const FLAT = 3, HOOP_PTS = 2;
const W = 3.5, D = 11.5;
const POST = 0.62;                                   // the hoop's arch posts stand this far either side
const UP = new V3(0, 1, 0), FWD = new V3(0, 0, -1);
const LAYOUTS = [
  { name: 'Open Range', bull: [0, -8.3], hoop: { x: 0, z: -3.6, y: 2.45, r: 0.17 } },
  { name: 'Over the Mesa', bull: [0, -9.0], hoop: { x: 0, z: -5.0, y: 2.65, r: 0.17 }, mesa: { z: -5.0, d: 0.9, h: 1.8 } },
  { name: 'Drifting Hoop', bull: [0.35, -8.2], bullR: 0.13, hoop: { x: 0, z: -3.8, y: 2.5, r: 0.22, drift: { A: 0.7, P: 6.5 } } },
];
const lookQ = dir => {
  const z = dir.clone().normalize().negate();
  let x = new V3().crossVectors(UP, z); if (x.lengthSq() < 1e-8) x = new V3(1, 0, 0); x.normalize();
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V3().crossVectors(z, x), z));
};

export default class StarJavelin extends Booth {
  static info = {
    id: 'javelin', name: 'Star Javelin', icon: 'javelin',
    how: 'Throw over-arm, point first, and stick it in the rings. Mars: throw soft!',
    ace: 'Through the gold hoop and into the bull with one javelin',
    items: 3, shell: { lane: true, w: W, d: D }, settleMax: 8, wrap: 1.0,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.B = new V3(L.bull[0], SAND_Y, L.bull[1]);
    this.rings = RINGS.map((R, i) => i === 0 && L.bullR ? [L.bullR, R[1], R[2]] : R);   // a layout may paint a wider bull
    this.hoop = { ...L.hoop, cx: L.hoop.x, t0: 0 };
    this.tok = 0;
    // the sand bed down the lane, and the target raked into it
    const z0 = -1.3, z1 = -D + 0.2;
    k.box(W - 0.16, SAND_Y - 0.1, z0 - z1, [0, (SAND_Y + 0.1) / 2, (z0 + z1) / 2], p.sand, { collide: true, mat: 'felt', shade: 0.05 });
    const ringCol = [p.gold, p.cloth1, p.cream, p.teal];
    for (let i = this.rings.length - 1; i >= 0; i--) k.cyl(this.rings[i][0], this.rings[i][0], 0.004, [this.B.x, SAND_Y + 0.002 + (4 - i) * 0.0015, this.B.z], ringCol[i], { seg: 40, ground: false });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.box(0.05, 0.004, 0.16, [this.B.x + Math.cos(a) * 1.56, SAND_Y + 0.003, this.B.z + Math.sin(a) * 1.56], p.gold, { rot: [0, -a + Math.PI / 2, 0], ground: false }); }
    // throw line chevrons in the sand near you
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) k.box(0.16, 0.006, 0.03, [-1.2 + i * 0.4 + s * 0.055, SAND_Y + 0.003, z0 - 0.1], p.gold, { rot: [0, s * 0.6, 0], ground: false });
    if (L.mesa) this._mesa(L.mesa);
    this._hoop();
    // invisible catch walls (a Mars lob goes high) and a stepped Deco backstop with a sunburst
    for (const s of [-1, 1]) k.colBox(0.1, 5, D, [s * W / 2, 2.5, -D / 2], null, 'cloth');
    k.colBox(W, 5, 0.1, [0, 2.5, -D - 0.05], null, 'cloth');
    k.box(W, 0.9, 0.2, [0, 0.45, -D - 0.1], p.stone, { collide: true, mat: 'stone' });
    k.box(W * 0.7, 0.5, 0.2, [0, 1.15, -D - 0.1], p.cloth1, {});
    k.box(W * 0.4, 0.4, 0.2, [0, 1.6, -D - 0.1], p.stone, {});
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.3; k.box(0.04, 0.8, 0.02, [Math.sin(a) * 0.55, 1.8 + Math.cos(a) * 0.45, -D + 0.02], i % 2 ? p.gold : p.teal, { rot: [0, 0, -a], ground: false }); }
    k.sphere(0.12, [0, 1.85, -D + 0.03], p.gold, { glow: true, seg: 12 });
    this._decor();
    this.javs = [];
    this.onStep(dt => this.step(dt));
  }

  // ---- round six (all visual, no colliders): chrome pylons with little gold fans either side of the throwing end (no
  // beam: lobs go high), gold inlay lines down the sand edges, lamps along the lane, banded strata walls and stepped towers
  // outside the invisible walls, and the canyon with two spires and the moons behind the backstop
  _decor() {
    const k = this.kit, p = this.pal;
    for (const s of [-1, 1]) {
      Deco.pylon(k, p, [s * 1.62, -1.05], 2.3, 0.14);
      Deco.sunburst(k, p, [s * 1.62, 2.55, -1.05], 0.32, 11);
      Deco.sconce(k, p, [s * 1.62, 1.45, -0.97]);
      k.box(0.02, 0.004, D - 1.6, [s * (W / 2 - 0.12), SAND_Y + 0.003, -1.3 - (D - 1.6) / 2], p.gold, { ground: false });
      for (let i = 0; i < 5; i++) { const z = -2.5 - i * 1.9; k.cyl(0.018, 0.024, 0.24, [s * (W / 2 - 0.06), SAND_Y + 0.12, z], p.white, { seg: 8 }); k.sphere(0.02, [s * (W / 2 - 0.06), SAND_Y + 0.26, z], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 }); }
    }
    const strata = [p.stone, p.red, p.sand, p.deck, p.stone];
    for (const s of [-1, 1]) for (let i = 0; i < 15; i++) {
      const z = -1.6 - i * 0.68, h = 1.5 + Math.sin(i * 1.3 + s * 2) * 0.45 + (i % 3) * 0.15;
      for (let j = 0; j < 4; j++) k.box(0.34 - j * 0.04, h / 4, 0.7, [s * (W / 2 + 0.2 + j * 0.02), h / 8 + j * h / 4, z], Deco.tint(strata[(i + j + (s > 0 ? 1 : 3)) % 5], i * 5 + j + (s > 0 ? 70 : 20), 0.14), { shade: 0.08 });
    }
    for (const [x, z, h, sd] of [[-2.15, -3.2, 2.5, 1], [2.15, -5.6, 2.2, 2], [-2.15, -8.2, 2.0, 3], [2.15, -9.8, 2.4, 4]]) Deco.stepTower(k, p, [x, z], h, 0.3, sd);
    Deco.canyonWall(k, p, { x0: -2.2, x1: 2.2, z: -D - 0.25, h: 3.4, seed: 8 });
    for (const [x, sd] of [[-1.25, 1], [1.3, 2]]) Deco.spire(k, p, [x, -D - 0.9], 3.7 + sd * 0.3, 0.28, sd);
    Deco.moonStem(k, p, [-0.7, 3.9, -D - 0.6], 0.18); Deco.moonStem(k, p, [0.9, 3.5, -D - 0.7], 0.12);
  }

  // a flat-topped red mesa wall across the lane (Over the Mesa), banded like the canyon
  _mesa(M) {
    const k = this.kit, p = this.pal;
    k.box(W - 0.16, M.h, M.d, [0, M.h / 2, M.z], p.stone, { collide: true, mat: 'stone' });
    for (const [y, c] of [[0.5, p.sand], [1.1, p.cloth1], [1.6, p.sand]]) k.box(W - 0.15, 0.08, M.d + 0.01, [0, y, M.z], c, {});
    k.box(W - 0.1, 0.05, M.d + 0.06, [0, M.h + 0.025, M.z], p.gold, { collide: true, mat: 'stone' });
  }
  // the gold hoop on an Art Deco arch (fixed), or hung from a rail on a kinematic carriage (drifting)
  _hoop() {
    const k = this.kit, p = this.pal, H = this.hoop, R = H.r + 0.02;
    const baseY = this.L.mesa ? this.L.mesa.h + 0.05 : SAND_Y;
    if (!H.drift) {
      // (the ring itself has no collider: a javelin that clips it is glanced off by the flight code)
      k.torus(R, 0.02, [H.x, H.y, H.z], p.gold, { seg: 36 });
      k.torus(R + 0.05, 0.006, [H.x, H.y, H.z + 0.01], p.bulb2, { glow: true, seg: 36, tseg: 4 });
      for (const s of [-1, 1]) {
        k.cyl(0.03, 0.04, H.y + R + 0.1 - baseY, [H.x + s * POST, (H.y + R + 0.1 + baseY) / 2, H.z], p.trim, { seg: 10, collide: true, mat: 'metal' });
        k.cyl(0.07, 0.08, 0.08, [H.x + s * POST, baseY + 0.04, H.z], p.gold, { seg: 12 });
        k.box(POST - R - 0.02, 0.02, 0.02, [H.x + s * (POST + R) / 2, H.y, H.z], p.gold, {});
      }
      k.box(2 * POST + 0.1, 0.06, 0.06, [H.x, H.y + R + 0.12, H.z], p.trim, {});
      for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.32; k.box(0.02, 0.22, 0.01, [H.x + Math.sin(a) * 0.14, H.y + R + 0.15 + Math.cos(a) * 0.11, H.z], p.gold, { rot: [0, 0, -a] }); }
      return;
    }
    // a rail across the lane on two pylons, the hoop on a carriage below it
    const ry = H.y + R + 0.45;
    k.box(W - 0.2, 0.08, 0.08, [0, ry, H.z], p.trim, {});
    for (const s of [-1, 1]) { k.cyl(0.04, 0.05, ry, [s * (W / 2 - 0.15), ry / 2, H.z], p.post, { seg: 10 }); k.sphere(0.06, [s * (W / 2 - 0.15), ry + 0.08, H.z], p.bulb2, { glow: true, seg: 8 }); }
    const geo = merged([
      { geom: new THREE.TorusGeometry(R, 0.02, 8, 36), color: p.gold },
      { geom: new THREE.TorusGeometry(R + 0.05, 0.006, 4, 36), color: p.bulb2, pos: [0, 0, 0.01], glow: true },
      ...[-1, 1].map(s => ({ geom: new THREE.CylinderGeometry(0.006, 0.006, 0.45, 5), color: p.metal, pos: [s * 0.12, R + 0.22, 0], rot: [0, 0, -s * 0.2] })),
      { geom: new THREE.BoxGeometry(0.22, 0.08, 0.1), color: p.cloth1, pos: [0, ry - H.y - 0.06, 0] },
    ]);
    H.thing = k.thing(geo, this.game.material(0, 'vertex'), [H.x, H.y, H.z], [], { kind: 'kinematic', mat: 'metal' });
  }
  hoopX(t) { const H = this.hoop; return H.drift ? H.x + H.drift.A * Math.sin(2 * Math.PI * (t - H.t0) / H.drift.P) : H.x; }

  // the javelin rack: a low Deco plinth with a collar the javelins stand in, point up
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal;
    k.box(0.36, 0.06, 0.14, [0, 0.03, 0], p.trim);
    k.box(0.3, 0.5, 0.06, [0, 0.31, -0.05], p.cream);
    k.box(0.36, 0.035, 0.12, [0, 0.58, 0], p.gold);
    k.box(0.36, 0.035, 0.12, [0, 1.05, 0], p.trim);
    for (const s of [-1, 1]) k.cyl(0.015, 0.015, 1.05, [s * 0.17, 0.53, -0.05], p.gold, { seg: 6 });
    k.commit();
    return g;
  }
  slotPos(i, n) { return this.tray.localToWorld(new V3((i - (n - 1) / 2) * 0.1, 1.2, 0.0)); }
  restQuat() { return this.kit.quatWorld([Math.PI / 2, 0, 0]); }

  makeItem(i) {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.011, 0.011, LEN - 0.14, 10), color: p.cream, pos: [0, 0, 0.03], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.015, 0.015, 0.16, 10), color: p.cloth1, rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.ConeGeometry(0.016, 0.14, 10), color: p.metal, pos: [0, 0, -HALF + 0.07], rot: [-Math.PI / 2, 0, 0] },
      { geom: new THREE.ConeGeometry(0.014, 0.06, 8), color: [p.teal, p.gold, p.purple][i % 3], pos: [0, 0, HALF - 0.03], rot: [Math.PI / 2, 0, 0] },
      ...[0, 1, 2, 3].map(j => ({ geom: new THREE.BoxGeometry(0.002, 0.05, 0.09), color: p.gold, pos: [0, 0, HALF - 0.1], rot: [0, 0, j * Math.PI / 4] })),
      // round six: gold ferrules either side of the grip, cord wraps, a chrome collar behind the point, a glowing tail cap
      ...[-0.085, 0.085].map(z => ({ geom: new THREE.CylinderGeometry(0.0165, 0.0165, 0.012, 10), color: p.gold, pos: [0, 0, z], rot: [Math.PI / 2, 0, 0] })),
      ...[-0.05, -0.017, 0.017, 0.05].map(z => ({ geom: new THREE.TorusGeometry(0.0152, 0.0022, 4, 12), color: p.dark, pos: [0, 0, z] })),
      { geom: new THREE.CylinderGeometry(0.014, 0.012, 0.03, 10), color: p.white, pos: [0, 0, -HALF + 0.155], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.0125, 0.003, 4, 12), color: p.gold, pos: [0, 0, -HALF + 0.14] },
      ...[0.25, 0.32].map(z => ({ geom: new THREE.CylinderGeometry(0.0118, 0.0118, 0.006, 10), color: p.teal, pos: [0, 0, z], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.SphereGeometry(0.008, 8, 6), color: p.bulb2, glow: true, pos: [0, 0, HALF + 0.002] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], [{ type: 'box', hx: 0.014, hy: 0.014, hz: HALF }], { mat: 'wood', mass: MASS, ccd: true, linDamp: 0, angDamp: 0.5 });
    const it = this.item(t, { kind: 'javelin', holdOffset: new V3(0, -0.01, -0.03), radius: 0.05, dropSpeed: 1.0 });
    this.javs.push(it);
    return it;
  }

  setup() {
    this.tok++;
    this.hoop.t0 = this.game.phys.time;
    this.flights = []; this.bulls = 0;
    for (const j of this.javs) this._fresh(j);
    if (this.hoop.thing) this._placeHoop(this.game.phys.time, true);
  }
  _fresh(j) { j.stuck = null; j.down = false; j.hoopIn = false; j._pv = null; j.flat = false; j.knock = 0; j.body.setLinearDamping(0); j.body.setAngularDamping(0.5); }
  onThrow(it) { if (it.kind === 'javelin') this._fresh(it); }
  _placeHoop(t, teleport = false) {
    const H = this.hoop, w = this.kit.toWorld([this.hoopX(t), H.y, H.z]);
    if (teleport) { H.thing.body.setTranslation({ x: w.x, y: w.y, z: w.z }, true); H.thing.obj.position.copy(w); }
    else H.thing.body.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z });
  }
  groundY(x, z) {
    const M = this.L.mesa;
    if (M && Math.abs(z - M.z) < M.d / 2 && Math.abs(x) < W / 2) return M.h + 0.05;
    return z < -1.3 ? SAND_Y : 0.1;
  }

  // ---------------------------------------------------------------- flight (120 Hz)
  step(dt) {
    if (this.hoop.thing) this._placeHoop(this.game.phys.time + dt);
    for (const j of this.javs) {
      const b = j.body;
      if (j.state !== 'flying' || j.stuck || b.bodyType() !== 0) continue;
      b.applyImpulse({ x: 0, y: b.mass() * G * LIFT * dt, z: 0 }, true);   // Mars gravity
      if (j.down) continue;                                                // skidding: plain physics
      const lv = b.linvel(), v = new V3(lv.x, lv.y, lv.z), V = v.length();
      if (!Number.isFinite(V)) continue;
      // it clipped something (the hoop's rim, the arch): it wobbles off line for a moment before it vanes again; a hard
      // knock (bounced back, or dropped dead) leaves it tumbling
      if (j._pv && v.distanceTo(j._pv.clone().setY(j._pv.y - GL * dt)) > 0.4) {
        if (V < 2 || v.dot(j._pv) < 0.5 * j._pv.lengthSq()) { this._down(j); continue; }
        j.knock = 0.3; this.game.audio?.play('metal', { pos: j.position, strength: 0.3 });
      }
      j.knock = Math.max(0, (j.knock || 0) - dt);
      const r = b.rotation(), q = new Q(r.x, r.y, r.z, r.w);
      let n = FWD.clone().applyQuaternion(q);
      // weathervane: the point turns into the flight, faster the faster it flies
      if (V > 0.3 && !j.knock) {
        const vd = v.clone().divideScalar(V), ang = n.angleTo(vd), rate = Math.min(VANE_MAX, VANE * V * V);
        if (ang > 1e-5) { q.premultiply(new Q().slerp(new Q().setFromUnitVectors(n, vd), Math.min(1, rate * dt / ang))).normalize(); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); n = FWD.clone().applyQuaternion(q); }
      }
      const t = b.translation(), c0 = new V3(t.x, t.y, t.z), l0 = this.kit.toLocal(c0), l1 = this.kit.toLocal(c0.clone().addScaledVector(v, dt));
      // through the gold hoop? (the javelin's middle crossing the hoop's plane inside the ring)
      const H = this.hoop;
      if (!j.hoopIn && (l0.z - H.z) * (l1.z - H.z) <= 0 && l0.z !== l1.z) {
        const at = l0.clone().lerp(l1, (l0.z - H.z) / (l0.z - l1.z)), hx = this.hoopX(this.game.phys.time);
        const dr = Math.hypot(at.x - hx, at.y - H.y);
        // clipped the ring: it glances off outward and wobbles
        if (dr >= H.r && dr < H.r + 0.06) {
          const out = this.kit.quatWorld([0, 0, 0]), rad = new V3(at.x - hx, at.y - H.y, 0).normalize().applyQuaternion(out);
          v.addScaledVector(rad, 0.12 * V); b.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
          j.knock = 0.3; this.game.audio?.play('metal', { pos: c0, strength: 0.4 });
        }
        if (dr < H.r) {
          j.hoopIn = true;
          const w = this.kit.toWorld([hx, H.y + H.r + 0.2, H.z]);
          this.award(HOOP_PTS, 'gold hoop!', w);
          this.game.audio?.play('ding', { pos: w, strength: 0.6 });
          this.game.fx?.burst?.('sparkle', this.kit.toWorld([hx, H.y, H.z]), this.pal.gold);
        }
      }
      // the point reaching the ground: point first sticks, flat or tail first skids
      const tip0 = c0.clone().addScaledVector(n, HALF), tl0 = this.kit.toLocal(tip0), tl1 = this.kit.toLocal(tip0.clone().addScaledVector(v, dt));
      const gy = this.groundY(tl1.x, tl1.z);
      if (tl1.y < gy) {
        const cos = V > 0 ? n.dot(v) / V : 0;
        if (cos > STICK_COS && V > STICK_V) this._stick(j, tip0, tl0, tl1, gy, v, n, q, dt);
        else { j.flat = true; this._down(j); }
        continue;
      }
      j._pv = v;
    }
  }
  _down(j) { j.down = true; j.body.setLinearDamping(2.5); j.body.setAngularDamping(3); }
  _stick(j, tip0, tl0, tl1, gy, v, n, q, dt) {
    const f = clamp((tl0.y - gy) / Math.max(1e-6, tl0.y - tl1.y), 0, 1);
    const tipS = tip0.clone().addScaledVector(v, dt * f), c = tipS.clone().addScaledVector(n, DEPTH - HALF);
    const b = j.body;
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    b.setBodyType(1, true);
    b.setTranslation({ x: c.x, y: c.y, z: c.z }, true); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    j.obj.position.copy(c); j.obj.quaternion.copy(q);
    j.stuck = this.kit.toLocal(tipS);
    this.game.audio?.play('thunk', { pos: tipS, strength: clamp(v.length() / 8, 0.3, 1) });
    this.game.fx?.burst?.('dust', tipS, this.pal.sand, 0.7);
    for (const h of this.game.input.hands) h.pulse(0.3, 30);
  }

  // ---------------------------------------------------------------- scoring
  afterThrow(j) {
    if (j?.kind !== 'javelin') return;
    const l = j.stuck || this.kit.toLocal(j.position), dist = Math.hypot(l.x - this.B.x, l.z - this.B.z);
    const at = this.kit.toWorld([this.B.x, 0.9, this.B.z]);
    const ring = this.rings.findIndex(R => dist < R[0]);
    const onMesa = this.L.mesa && l.y > SAND_Y + 0.3;
    let note = 'missed';
    if (j.stuck && ring >= 0 && !onMesa) {
      this.award(this.rings[ring][1], this.rings[ring][2], at);
      note = ring === 0 ? 'bull' : `ring ${ring + 1}`;
      if (ring === 0) { this.bulls++; this.game.audio?.play('bell', { pos: at }); }
      if (ring === 0 && j.hoopIn) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.clear(); }
      else if (ring === 0) this.game.fx?.say?.('Bull! Now through the gold hoop too', at.clone().add(new V3(0, 0.4, 0)));
    } else if (!j.stuck && ring >= 0 && !onMesa) {
      this.award(FLAT, 'landed flat', at); note = 'flat';
      this.game.fx?.say?.('Point first: throw along its line', at.clone().add(new V3(0, 0.4, 0)));
    } else {
      this.game.audio?.play('nope', { pos: at });
      this.game.fx?.say?.(onMesa ? 'Stuck in the mesa! Arc it higher' : ['Softer: Mars carries it', 'Aim the arc, not the rings', 'Nearly!'][this.flights.length % 3], at.clone().add(new V3(0, 0.4, 0)));
      if (onMesa) note = 'mesa';
    }
    this.flights.push(note + (j.hoopIn ? ' (hoop)' : ''));
    this.detail = this.flights.join(', ');
  }
  aimTargets() { return [this.kit.toWorld([this.B.x, SAND_Y + 0.4, this.B.z])]; }

  // ---------------------------------------------------------------- a scripted thrower
  // The throw (world velocity) whose middle passes `through` (booth-local, or null: a plain 34 degree arc) and whose point
  // comes down on B. The point leads the middle by half a javelin along the flight, so the landing angle is iterated.
  plan(p0w, B, through) {
    const p0 = this.kit.toLocal(p0w);
    let th = 0.7, out = null;
    for (let k = 0; k < 4; k++) {
      const T = new V3(B.x, B.y, B.z), hd = new V3(T.x - p0.x, 0, T.z - p0.z).normalize();
      T.addScaledVector(hd, -HALF * Math.cos(th)); T.y += HALF * Math.sin(th);
      const Dh = Math.hypot(T.x - p0.x, T.z - p0.z), dy = T.y - p0.y;
      let a, b;
      if (through) {
        const sh = Math.hypot(through.x - p0.x, through.z - p0.z), yh = through.y - p0.y;
        const det = sh * Dh * Dh - Dh * sh * sh;
        b = (yh * Dh * Dh - dy * sh * sh) / det; a = (sh * dy - Dh * yh) / det;
      } else { b = Math.tan(0.6); a = (dy - b * Dh) / (Dh * Dh); }
      if (!(a < 0)) { b = Math.tan(0.6); a = (dy - b * Dh) / (Dh * Dh); }
      const vh = Math.sqrt(-GL / (2 * a));
      out = { v: new V3(hd.x * vh, b * vh, hd.z * vh), vh, sh: through ? Math.hypot(through.x - p0.x, through.z - p0.z) : 0 };
      th = Math.atan(-(b + 2 * a * Dh));
    }
    out.v.applyQuaternion(this.kit.quatWorld([0, 0, 0]));
    return out;
  }
  async bot(d, skill, rnd) {
    const tok = this.tok, sx = this.side || 1, side = sx === -1 ? 'left' : 'right', h = d.hand(side), H = this.hoop;
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    while (this.state === 'play' && this.left > 0 && tok === this.tok) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const ready = this.kit.toWorld([0.2 * sx, 1.65, this.line - 0.1]);
      await d.grab(side, it, ready);
      if (tok !== this.tok) return;
      // practised players thread the hoop every time; kids mostly just throw at the rings (over the mesa, everyone arcs high)
      const useHoop = this.L.mesa || rnd() < (skill < 0.4 ? 0.3 : 0.6 + 0.35 * skill);
      const p0 = this.kit.toLocal(h.holdPoint());
      const xh = p0.x + (this.B.x - p0.x) * (H.z - p0.z) / (this.B.z - p0.z);
      const through = useHoop ? new V3(xh, H.y, H.z) : null;
      let pl = this.plan(h.holdPoint(), this.B, through);
      await d.move(side, ready, 0.25, lookQ(pl.v));
      const late = 0.012;
      let p = h.holdPoint().clone();
      for (let k = 0; k < 2; k++) { pl = this.plan(p, this.B, through); p = h.holdPoint().clone().addScaledVector(pl.v, late); }
      // the drifting hoop: wait until it will be in the javelin's path when the javelin gets there
      if (H.drift && through) {
        const lead = 0.3 + late + 2 / 72 + pl.sh / pl.vh, now = this.game.phys.time;
        let best = 0, be = 9;
        for (let w = 0; w < H.drift.P; w += 0.02) { const e = Math.abs(this.hoopX(now + w + lead) - xh); if (e < be) { be = e; best = w; } }
        const wait = Math.max(0, best + g() * (0.03 + (1 - skill) * 0.2));
        if (wait > 0.02) await d.wait(side, wait);
      }
      await d.throwVel(side, botNoise(pl.v, skill, rnd), { late, dur: 0.3 });
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.0, this.line]), 0.2);
      await this.botWaitSettled(d, 10);
    }
  }
}

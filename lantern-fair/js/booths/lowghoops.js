// LOW-G HOOPS: basketball in Mars gravity (0.38 g). Four hoops stand at different heights and distances behind the counter,
// some far higher and farther than anyone could reach on Earth: a plain hoop, a high one, one on an Art Deco pedestal that
// rises and falls slowly, and the gold hoop on top of a stepped tower at the back. Six rubber balls; the last is gold.
// Real-life trick (the low-gravity one): on Mars a ball weighs about a third of what it does at home, so the same toss
// sails nearly three times as high and far and hangs in the air. Your arm wants to throw an Earth shot; what works is a
// soft, slow push and a lot of patience, letting the long lazy arc drop into the rim. Bounces off the rim and board go
// high too, so a near miss can rattle round and still fall in. (Gravity is the real thing in the physics: every ball gets
// a lift of 0.62 of its weight each physics step, so it flies a true Mars arc.)
// The rims are kinder than a real one (0.2 to 0.3 m inside, the gold one the smallest). Mars air is thin: no drag.
// Points per basket: the hoop's number (12 to 21), +2 for a swish (nothing but net), 6 for a shot that hits the rim and
// stays out. ACE: sink the gold ball in the gold tower hoop (Bank Shots: bank it off the glass into the gold hoop).
// Layouts:
//   0 Sky Hoops:  a spread from a low near hoop to the tower 4.2 m up at the back.
//   1 Long Range: every hoop is far back, a staircase of heights, the tower rim 5 m up: long, floating bombs.
//   2 Bank Shots: the boards are angled glass. A shot that touches the glass first and drops in is a BANK, worth +4, and
//                 the boards turned toward you from the sides make the bank the natural shot.
import { THREE, RAPIER, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { velForTime } from '../core/throw.js';
import { Booth, botNoise } from './base.js';

const G = 9.81, LIFT = 0.62, GL = G * (1 - LIFT);       // Mars: the world is 1 g, our balls get 0.62 g of lift
const BALL_R = 0.065, TUBE = 0.01;
const BOARD_W = 0.9, BOARD_H = 0.62, OVAL = 0.92;
const SWISH = 2, RIM = 6, BANK = 4;
const ENTRY = 1.4;                // the bots' arc: tan of the angle the ball comes down at
const AIMZ = 0.11;                // the bots aim this far in front of the rim centre (their release runs a few cm long)
const BANK_ARC = 0.7;             // a bank comes in flatter, so it rebounds forward off the glass into the rim
const BANKZ = 0.07;               // the bots' bank aim: the model's rebound runs a little short of Rapier's
const D2R = Math.PI / 180;

// hoops: c = rim centre (booth-local), yaw = which way the board faces (degrees, 0 = straight at you, + turns it to face
// your right), r = rim inner radius, pts a basket, kind: 'post' (chrome stand), 'ped' (rising pedestal), 'tower' (the
// gold tower), move = { amp, period } for the pedestal
const LAYOUTS = [
  { name: 'Sky Hoops', hoops: [
    { c: [-0.95, 2.0, -2.4], r: 0.32, pts: 17, kind: 'post' },
    { c: [0.95, 2.85, -3.2], r: 0.27, pts: 17, kind: 'post' },
    { c: [-0.5, 2.5, -4.1], r: 0.26, pts: 19, kind: 'ped', move: { amp: 0.45, period: 7 } },
    { c: [0.45, 4.2, -5.35], r: 0.215, pts: 21, kind: 'tower', gold: true },
  ] },
  { name: 'Long Range', hoops: [
    { c: [-1.3, 1.75, -4.3], r: 0.31, pts: 14, kind: 'post' },
    { c: [1.3, 2.8, -4.6], r: 0.28, pts: 19, kind: 'post' },
    { c: [-0.45, 3.2, -5.0], r: 0.27, pts: 21, kind: 'ped', move: { amp: 0.5, period: 8 } },
    { c: [0.55, 5.0, -5.5], r: 0.22, pts: 21, kind: 'tower', gold: true },
  ] },
  { name: 'Bank Shots', glass: true, hoops: [
    { c: [-1.25, 2.1, -2.7], yaw: 50, r: 0.30, pts: 13, kind: 'post' },
    { c: [1.25, 2.7, -3.5], yaw: -50, r: 0.27, pts: 15, kind: 'post' },
    { c: [-0.6, 2.6, -4.3], yaw: 22, r: 0.26, pts: 16, kind: 'ped', move: { amp: 0.4, period: 7 } },
    { c: [0.55, 3.8, -5.35], yaw: -18, r: 0.205, pts: 18, kind: 'tower', gold: true },
  ] },
];

export default class LowGHoops extends Booth {
  // boardE: bounce of the boards; ballE: bounce of the ball; glassE: the glass bank boards
  static tune = { boardE: 0.5, glassE: 0.6, ballE: 0.55, ballF: 0.8, rimE: 0.4 };
  static info = {
    id: 'lowghoops', name: 'Low-G Hoops', icon: 'hoop',
    how: 'Mars gravity: throw soft and let it float. Gold ball in the gold tower hoop is the ACE.',
    ace: 'Sink the gold ball in the gold tower hoop',
    items: 6, shell: { w: 4.2, d: 6.0, h: 3.2 }, settleMax: 8, wrap: 1.0,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  get layout() { return LAYOUTS[this.variant] || LAYOUTS[0]; }

  build() {
    const k = this.kit, p = this.pal, L = this.layout, S = this.info.shell;
    this.clk = 0; this.tok = 0;
    this.hoops = L.hoops.map(h => {
      const ax = h.r + TUBE, az = h.r * OVAL + TUBE;
      const q = new Q().setFromAxisAngle(new V3(0, 1, 0), (h.yaw || 0) * D2R);
      return { ...h, glass: !!L.glass, ax, az, bz: -(az + 0.075), c: new V3(...h.c), q, qi: q.clone().invert(), dy: 0 };
    });
    for (const H of this.hoops) {
      if (H.move) this._movingHoop(H); else this._staticHoop(H);
      this._stand(H);
    }
    // a red Martian sand pit under the hoops (balls die in it) with a gold chevron border
    const zf = -1.2, zb = -S.d + 0.15, zc = (zf + zb) / 2, dz = zf - zb;
    k.box(S.w - 0.3, 0.04, dz, [0, 0.12, zc], p.sand, { collide: true, mat: 'felt', shade: 0.05 });
    for (let i = 0; i < 9; i++) {
      const x = -1.6 + i * 0.4;
      for (const s of [-1, 1]) k.box(0.16, 0.006, 0.03, [x + s * 0.055, 0.143, zf - 0.08], p.gold, { rot: [0, s * 0.6, 0] });
    }
    // a "0.38 g" plaque on the counter's right post: a gold disc with three teal bars (a third of Earth's weight)
    k.cyl(0.13, 0.13, 0.02, [S.w / 2 - 0.25, 1.75, -0.5], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20 });
    for (let i = 0; i < 3; i++) k.box(0.025, 0.05 + i * 0.03, 0.01, [S.w / 2 - 0.29 + i * 0.04, 1.73 + i * 0.015, -0.488], p.teal, {});
    // tall invisible catch walls and a ceiling: a Mars lob goes far higher than the fence
    const H0 = S.h, Hc = 8, Lz = S.d - 0.45, zm = -(S.d + 0.45) / 2;
    for (const s of [-1, 1]) k.colBox(0.1, Hc - H0, Lz, [s * S.w / 2, (Hc + H0) / 2, zm], null, 'cloth');
    k.colBox(S.w, Hc - H0, 0.1, [0, (Hc + H0) / 2, -S.d], null, 'cloth');
    k.colBox(S.w, 0.1, Lz, [0, Hc, zm], null, 'cloth');
    this.deco();

    this.onStep(dt => {
      this.clk += dt;
      for (const H of this.hoops) if (H.move) this._slide(H);
      // Mars gravity for our own balls: lift of 0.62 of their weight while they are loose
      for (const it of this.items) {
        const b = it.body;
        if (b.bodyType() !== 0 || b.isSleeping()) continue;
        b.applyImpulse({ x: 0, y: b.mass() * G * LIFT * dt, z: 0 }, false);
      }
      if (this.state === 'play' || this.state === 'wrap') for (const it of this.items) if (it.state === 'flying') this._watch(it);
    });
  }

  // ---- round six: a tall canyon behind the court (the tower's lobs go high, so the view up there is dressed too), chrome
  // pylons down both sides outside the catch walls (no lintel: a Mars lob sails right over the front), counter chevrons
  deco() {
    const k = this.kit, p = this.pal, S = this.info.shell, hw = S.w / 2;
    decoCanyon(k, p, { x0: -2.8, x1: 2.8, z: -S.d - 0.4, h: 4.2, seed: 19 + this.variant, towers: [[-2.0, 5.2], [1.95, 4.6]] });
    for (const s of [-1, 1]) for (const [z, h] of [[-1.3, 2.9], [-3.4, 3.4], [-5.5, 3.9]]) decoPylon(k, p, s * (hw + 0.13), z, h * decoJit(z * 3 + s, 0.04));
    // gold quarter-sunbursts on the front pylons, fanning outward like wings (away from the court)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 2 * (i + 0.5) / 6, l = (i % 2 ? 0.3 : 0.42) * decoJit(i + s, 0.06);
        k.box(0.026, l, 0.014, [s * (hw + 0.13 + Math.cos(a) * (0.09 + l / 2)), 2.6 + Math.sin(a) * (0.09 + l / 2), -1.21], i % 2 ? p.yellow : p.gold, { rot: [0, 0, s * (a - Math.PI / 2)], ground: false });
      }
      k.cyl(0.07, 0.07, 0.02, [s * (hw + 0.13), 2.6, -1.215], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 14, glow: true, ground: false });
    }
    decoChevrons(k, p, -1.85, 1.85, 0.8, -0.445, 0.5);
    // a stepped score plinth with a teal glass lamp beside the gravity plaque
    for (let j = 0; j < 3; j++) k.box(0.2 - j * 0.05, 0.05, 0.05, [hw - 0.25, 1.9 + j * 0.05, -0.5], j % 2 ? p.gold : p.trim, {});
    k.sphere(0.035, [hw - 0.25, 2.07, -0.5], p.accent, { glow: true, seg: 8 });
  }

  // ---------------------------------------------------------------- hoops
  // the parts of a hoop in its own frame (origin at the rim centre, +z the way the board faces)
  _hoopParts(H, add, beam) {
    const p = this.pal, bz = H.bz, rimC = H.gold ? p.gold : p.red, frame = H.gold ? p.gold : p.metal;
    add('box', [BOARD_W, BOARD_H, 0.03], [0, 0.2, bz], H.glass ? p.glass : p.cream);
    for (const [w, h, x, y] of [[BOARD_W + 0.04, 0.035, 0, BOARD_H / 2], [BOARD_W + 0.04, 0.035, 0, -BOARD_H / 2], [0.035, BOARD_H, BOARD_W / 2, 0], [0.035, BOARD_H, -BOARD_W / 2, 0]])
      add('box', [w, h, 0.04], [x, 0.2 + y, bz + 0.002], frame);
    // an Art Deco sunburst over the rim: gold rays fanning up from the bracket, a teal half-disc at their root
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.33, len = i % 2 ? 0.2 : 0.27;
      add('box', [0.014, len, 0.006], [Math.sin(a) * (0.05 + len / 2), 0.03 + Math.cos(a) * (0.05 + len / 2), bz + 0.018], H.gold ? p.gold : (i % 2 ? p.gold : p.teal), new Q().setFromAxisAngle(new V3(0, 0, 1), -a));
    }
    add('cyl', [0.06, 0.006], [0, 0.03, bz + 0.018], p.teal, new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2));
    // the rim and its bracket
    const n = 24, pts = [];
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; pts.push(new V3(Math.cos(a) * H.ax, 0, Math.sin(a) * H.az)); }
    for (let i = 0; i < n; i++) beam(pts[i], pts[i + 1], TUBE, rimC, true);
    add('box', [0.07, 0.016, Math.abs(bz) - H.az + 0.02], [0, -0.006, (bz - H.az) / 2], rimC);
    for (const [a, b] of this._netLines(H)) beam(a, b, 0.003, p.white, false);
  }
  _netLines(H) {
    const out = [], nb = 12, drop = 0.36, bot = 0.62;
    for (let i = 0; i < nb; i++) {
      const a = i / nb * Math.PI * 2, a2 = (i + 0.5) / nb * Math.PI * 2, a3 = a + Math.PI * 2 / nb;
      const top = new V3(Math.cos(a) * H.ax, -0.01, Math.sin(a) * H.az), top2 = new V3(Math.cos(a3) * H.ax, -0.01, Math.sin(a3) * H.az);
      const mid = new V3(Math.cos(a2) * H.ax * 0.8, -drop * 0.5, Math.sin(a2) * H.az * 0.8);
      const low = new V3(Math.cos(a) * H.ax * bot, -drop, Math.sin(a) * H.az * bot);
      out.push([top, mid.clone()], [mid.clone(), low], [top2, mid.clone()]);
    }
    return out;
  }
  // colliders of a hoop in its own frame: the board and a ring of capsules
  _hoopShapes(H) {
    const T = this.constructor.tune, shapes = [];
    shapes.push({ type: 'box', hx: BOARD_W / 2, hy: BOARD_H / 2, hz: 0.015, pos: new V3(0, 0.2, H.bz), restitution: H.glass ? T.glassE : T.boardE, friction: 0.35, mat: H.glass ? 'glass' : 'board', board: true });
    const n = 24;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
      const a = new V3(Math.cos(a0) * H.ax, 0, Math.sin(a0) * H.az), b = new V3(Math.cos(a1) * H.ax, 0, Math.sin(a1) * H.az);
      shapes.push({ type: 'capsule', hh: a.distanceTo(b) / 2, r: TUBE, pos: a.clone().add(b).multiplyScalar(0.5), quat: new Q().setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize()), restitution: T.rimE, friction: 0.5, mat: 'metal' });
    }
    return shapes;
  }
  _staticHoop(H) {
    const k = this.kit, P = v => (v instanceof V3 ? v.clone() : new V3(...v)).applyQuaternion(H.q).add(H.c), Qr = q => H.q.clone().multiply(q || new Q());
    this._hoopParts(H, (type, dims, pos, color, q) => {
      if (type === 'box') k.box(dims[0], dims[1], dims[2], P(pos), color, { rot: Qr(q), ground: false });
      else k.cyl(dims[0], dims[0], dims[1], P(pos), color, { rot: Qr(q), seg: 16, ground: false });
    }, (a, b, r, color) => this._beam(P(a), P(b), r, color));
    for (const s of this._hoopShapes(H)) {
      const c = this.game.phys.fixed(s, this.kit.toWorld(P(s.pos)), this.kit.quatWorld(Qr(s.quat)), { mat: s.mat, owner: this });
      if (s.board) c.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min);
    }
  }
  // the pedestal hoop: board, rim, net and the chrome piston are one kinematic body that rises and falls
  _movingHoop(H) {
    const p = this.pal, parts = [];
    this._hoopParts(H, (type, dims, pos, color, q) => {
      const geom = type === 'box' ? new THREE.BoxGeometry(dims[0], dims[1], dims[2]) : new THREE.CylinderGeometry(dims[0], dims[0], dims[1], 16);
      parts.push({ geom, color, pos, rot: q || [0, 0, 0] });
    }, (a, b, r, color) => {
      const q = new Q().setFromUnitVectors(new V3(0, 1, 0), b.clone().sub(a).normalize());
      parts.push({ geom: new THREE.CylinderGeometry(r, r, a.distanceTo(b) + (r > 0.005 ? 0.004 : 0), 6), color, pos: a.clone().add(b).multiplyScalar(0.5).toArray(), rot: q });
    });
    // the piston under the board and two arms to it
    const pl = 2 * H.move.amp + 0.7, pz = H.bz - 0.1;
    parts.push({ geom: new THREE.CylinderGeometry(0.035, 0.035, pl, 12), color: p.metal, pos: [0, -0.1 - pl / 2, pz] });
    for (const y of [-0.06, 0.38]) parts.push({ geom: new THREE.BoxGeometry(0.04, 0.04, 0.1), color: p.metal, pos: [0, y, pz + 0.04] });
    parts.push({ geom: new THREE.CylinderGeometry(0.035, 0.035, 0.45, 12), color: p.metal, pos: [0, 0.16, pz] });
    const shapes = this._hoopShapes(H);
    H.thing = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), H.c.toArray(), shapes, { kind: 'kinematic', rot: [0, (H.yaw || 0) * D2R, 0], mat: 'metal' });
    for (const c of H.thing.body.userData.cols) if (c.restitution() === (H.glass ? this.constructor.tune.glassE : this.constructor.tune.boardE)) c.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min);
    this._slide(H, true);
  }
  _dy(H, t) { return H.move ? H.move.amp * Math.sin(2 * Math.PI * t / H.move.period) : 0; }
  _slide(H, teleport = false) {
    H.dy = this._dy(H, this.clk);
    const w = this.kit.toWorld([H.c.x, H.c.y + H.dy, H.c.z]);
    if (teleport) { H.thing.body.setTranslation({ x: w.x, y: w.y, z: w.z }, true); H.thing.obj.position.copy(w); }
    else H.thing.body.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z });
  }

  // what each hoop stands on
  _stand(H) {
    const k = this.kit, p = this.pal, back = new V3(0, 0, H.bz - 0.1).applyQuaternion(H.q).add(H.c);
    const yawR = [0, (H.yaw || 0) * D2R, 0];
    if (H.kind === 'post') {
      const top = H.c.y + 0.38;
      k.cyl(0.04, 0.05, top, [back.x, top / 2, back.z], p.metal, { collide: true, mat: 'metal', seg: 12 });
      k.cyl(0.18, 0.22, 0.12, [back.x, 0.06, back.z], p.trim, { seg: 16 });
      for (let i = 0; i < 3; i++) k.torus(0.05, 0.008, [back.x, 0.5 + i * 0.6, back.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 14 });
      for (const y of [-0.06, 0.38]) { const a = new V3(0, y, H.bz - 0.1).applyQuaternion(H.q).add(H.c), b = new V3(0, y, H.bz - 0.02).applyQuaternion(H.q).add(H.c); this._beam(a, b, 0.02, p.metal); }
    } else if (H.kind === 'ped') {
      // a fluted Art Deco column the piston slides into, with gold bands and a stepped cap
      const top = H.c.y - H.move.amp - 0.3, x = back.x, z = back.z;
      k.cyl(0.13, 0.15, top, [x, top / 2, z], p.cream, { collide: true, mat: 'wood', seg: 16 });
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.box(0.018, top - 0.25, 0.018, [x + Math.cos(a) * 0.14, top / 2, z + Math.sin(a) * 0.14], p.teal, { rot: [0, -a, 0] }); }
      for (const y of [0.1, top - 0.08]) k.cyl(0.17, 0.17, 0.06, [x, y, z], p.gold, { seg: 16 });
      k.cyl(0.11, 0.14, 0.06, [x, top + 0.03, z], p.trim, { seg: 16 });
      k.cyl(0.25, 0.28, 0.1, [x, 0.05, z], p.trim, { seg: 16 });
    } else {
      // the gold tower: a stepped ziggurat with gold chevrons, a glowing sunburst crown and bulbs up its edges
      const x = back.x - Math.sin(yawR[1]) * 0.15, z = back.z - Math.cos(yawR[1]) * 0.15, top = H.c.y + 0.55;
      const tiers = [[0.9, top * 0.42], [0.7, top * 0.32], [0.5, top * 0.26]];
      let y0 = 0;
      tiers.forEach(([w, h], i) => {
        k.box(w, h, w * 0.7, [x, y0 + h / 2, z - 0.05], i % 2 ? p.cream : p.trim, { rot: yawR, collide: true, mat: 'wood' });
        k.box(w + 0.04, 0.05, w * 0.7 + 0.04, [x, y0 + h, z - 0.05], p.gold, { rot: yawR });
        const fz = new V3(0, 0, w * 0.35 + 0.002).applyQuaternion(H.q);
        for (let j = 0; j < 3; j++) for (const s of [-1, 1]) {
          const cy = y0 + h * (0.3 + j * 0.22), off = new V3(s * w * 0.13, 0, 0).applyQuaternion(H.q);
          k.box(w * 0.3, 0.035, 0.01, [x + fz.x + off.x, cy, z - 0.05 + fz.z + off.z], p.gold, { rot: [0, yawR[1], s * 0.55] });
        }
        for (const s of [-1, 1]) for (let j = 0; j < 4; j++) {
          const e = new V3(s * w / 2, 0, w * 0.35).applyQuaternion(H.q);
          k.sphere(0.018, [x + e.x, y0 + h * (j + 0.5) / 4, z - 0.05 + e.z], j % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
        }
        y0 += h;
      });
      const crown = new V3(0, 0, -0.05).applyQuaternion(H.q);
      k.cyl(0.32, 0.32, 0.04, [x + crown.x, top + 0.25, z + crown.z], p.gold, { rot: [Math.PI / 2, yawR[1], 0], seg: 24, ground: false });
      for (let i = 0; i < 11; i++) {
        const a = (i - 5) * 0.28, r = 0.42;
        const d = new V3(Math.sin(a) * r, Math.cos(a) * r, 0).applyQuaternion(H.q);
        k.sphere(0.03, [x + crown.x + d.x, top + 0.25 + d.y * 0.9, z + crown.z + d.z], p.bulb2, { glow: true, seg: 8 });
      }
      k.sphere(0.1, [x + crown.x, top + 0.25, z + crown.z + 0.05], p.gold, { glow: true, seg: 12 });
    }
  }

  _beam(a, b, r, color) {
    const d = b.clone().sub(a), len = d.length();
    const q = new Q().setFromUnitVectors(new V3(0, 1, 0), d.normalize());
    this.kit.cyl(r, r, len + (r > 0.005 ? 0.004 : 0), a.clone().add(b).multiplyScalar(0.5), color, { rot: q, seg: r > 0.005 ? 6 : 4, collide: false, ground: false });
  }

  // ---------------------------------------------------------------- items and turns
  makeItem(i) {
    const T = this.constructor.tune, gold = i === this.info.items - 1;
    const it = this.ball(BALL_R, 0.2, gold ? this.pal.gold : this.pal.accent, { mat: 'rubber' });
    it.gold = gold;
    for (const c of it.body.userData.cols) { c.setRestitution(T.ballE); c.setFriction(T.ballF); }
    return it;
  }
  setup() {
    this.tok++;
    this.made = 0; this.swishes = 0; this.banks = 0;
    this.clk = 0;
    for (const H of this.hoops) if (H.move) this._slide(H, true);
  }
  onThrow(it) {
    it.body.setLinearDamping(0); it.body.setAngularDamping(0.3);   // the air on Mars is thin: no drag to speak of
    it._rimT = null; it._boardT = null; it._basket = null; it._netted = null; it._soft = false; it._bank = false;
    it._hs = this.hoops.map(() => ({ ly: null, through: false }));
    this.game.fx?.add?.('trail', it);
  }

  // the ball centre in a hoop's own frame
  _local(H, pos) { const l = this.kit.toLocal(pos); l.x -= H.c.x; l.y -= H.c.y + H.dy; l.z -= H.c.z; return l.applyQuaternion(H.qi); }
  _inOval(H, l, k = 1) { return (l.x / (H.ax - TUBE)) ** 2 + (l.z / (H.az - TUBE)) ** 2 < k * k; }

  _watch(it) {
    if (!it._hs) return;
    this.hoops.forEach((H, i) => {
      const l = this._local(H, it.position), s = it._hs[i];
      const phi = Math.atan2(l.z / H.az, l.x / H.ax);
      const dRim = Math.hypot(Math.hypot(l.x, l.z) - Math.hypot(Math.cos(phi) * H.ax, Math.sin(phi) * H.az), l.y);
      if (dRim < BALL_R + TUBE + 0.006 && it._rimT !== H) { it._rimT = H; this.game.audio?.play('boing', { pos: it.position, strength: 0.3 }); }
      if (l.z < H.bz + 0.015 + BALL_R + 0.01 && l.z > H.bz - 0.05 && Math.abs(l.y - 0.2) < BOARD_H / 2 + BALL_R && Math.abs(l.x) < BOARD_W / 2 + BALL_R) {
        if (!it._boardT) it._boardT = H;
        // a bank: the board is touched before the ball has dropped through any rim
        if (H.glass && !it._basket && !s.through) it._bankOn = H;
      }
      if (s.ly != null && s.ly > 0 && l.y <= 0) s.through = this._inOval(H, l, 1.0) && it.body.linvel().y < 0;
      if (s.through && l.y > 0.02) s.through = false;
      if (s.through && l.y < -0.22 && this._inOval(H, l, 1.25) && !it._basket) {
        it._basket = H; it._bank = it._bankOn === H;
        this.game.audio?.play('whoosh', { pos: it.position, strength: 0.5 });
        this.game.fx?.burst?.('sparkle', it.position.clone(), H.gold ? this.pal.gold : this.pal.teal);
      }
      s.ly = l.y;
      const inNet = l.y < 0 && l.y > -0.4 && this._inOval(H, l, 1.05);
      if (inNet && !it._netted) { it._netted = H; it.body.setLinearDamping(6); }
      if (it._netted === H && !inNet && l.y < -0.4) { it._netted = null; it.body.setLinearDamping(0); }
    });
    if (!it._soft && it.position.y < this.root.position.y + 0.4) { it._soft = true; it.body.setLinearDamping(5); it.body.setAngularDamping(5); }
  }

  afterThrow(item, n) {
    const H = item?._basket || this.hoops.find(h => h.gold);
    const at = this.kit.toWorld(new V3(0, 0.55, 0).applyQuaternion(H.q).add(H.c).add(new V3(0, H.dy, 0)));
    if (item?._basket) {
      this.made++;
      const swish = !item._rimT && !item._boardT, bank = this.layout.glass && item._bank;
      if (swish) this.swishes++;
      if (bank) this.banks++;
      const bonus = (swish ? SWISH : 0) + (bank ? BANK : 0);
      const ace = item.gold && H.gold && (!this.layout.glass || bank);
      this.award(H.pts + bonus, ace ? 'GOLD!' : bank ? 'bank shot!' : swish ? 'swish!' : 'basket!', at);
      for (const h of this.game.input.hands) h.pulse(0.5, 60);
      if (ace) { this.makeAce(at); this.game.fx?.burst?.('confetti', at); }
      else if (item.gold && H.gold) this.game.fx?.say?.('Gold hoop! Bank it off the glass for the ACE', at);
      else if (item.gold) this.game.fx?.say?.('The gold ball wants the gold tower hoop', at);
    } else if (item?._rimT) {
      this.award(RIM, 'off the rim', at);
    } else {
      this.game.fx?.say?.(['Softer: it floats!', 'Let the arc do it', 'Nearly!'][n % 3], at);
      this.game.audio?.play('skip', { pos: at, strength: 0.3 });
    }
    this.detail = `${this.made} of ${this.info.items}` + (this.banks ? `, ${this.banks} bank${this.banks > 1 ? 's' : ''}` : this.swishes ? `, ${this.swishes} swish${this.swishes > 1 ? 'es' : ''}` : '');
  }

  aimTargets() { return this.hoops.map(H => this.kit.toWorld([H.c.x, H.c.y + H.dy + 0.02, H.c.z])); }

  // ---------------------------------------------------------------- bots
  // Which hoop a scripted player goes for: kids mostly the easy ones, practised players the high-value ones; the gold
  // ball goes to the gold tower (a kid only sometimes tries).
  _pick(skill, rnd, gold) {
    const hs = this.hoops, tower = hs.find(h => h.gold);
    if (gold) return skill > 0.4 || rnd() < 0.35 ? tower : hs[0];
    const r = rnd();
    if (skill < 0.4) return r < 0.55 ? hs[0] : r < 0.85 ? hs[1] : hs[2];
    if (skill < 0.8) return r < 0.35 ? hs[0] : r < 0.7 ? hs[1] : r < 0.92 ? hs[2] : tower;
    return r < 0.15 ? hs[1] : r < 0.5 ? hs[2] : tower;
  }
  // where to aim and how long the flight takes: straight at the rim on a ~50 degree arc, or (bank) at the glass
  _plan(H, p0, tRel, bank) {
    const T = this.constructor.tune;
    if (bank) return this._bankPlan(H, p0, tRel);
    const D = Math.hypot(H.c.x - this.kit.toLocal(p0).x, H.c.z - this.kit.toLocal(p0).z), rise = H.c.y - this.kit.toLocal(p0).y;
    const time = Math.sqrt(2 * (rise + D * ENTRY) / GL);
    const dy = this._dy(H, tRel + time);
    // aim a touch past the centre: a soft ball that clips the back of the rim drops in more often than one short
    const aim = new V3(0, 0, AIMZ).applyQuaternion(H.q).add(H.c); aim.y += dy;
    return velForTime(p0, this.kit.toWorld(aim), time, GL);
  }
  // A bank: find the throw that hits the glass and drops through the rim, with a simple model of the flight and bounce.
  _bankPlan(H, p0, tRel) {
    const T = this.constructor.tune;
    const loc0 = this.kit.toLocal(p0);
    let u = 0, hb = 0.3;
    const aimAt = (u, hb) => {
      const a = new V3(u, hb, H.bz + 0.015 + BALL_R).applyQuaternion(H.q).add(H.c);
      const D = Math.hypot(a.x - loc0.x, a.z - loc0.z), rise = a.y - loc0.y;
      const time = Math.sqrt(2 * Math.max(0.05, rise + D * BANK_ARC) / GL);
      a.y += this._dy(H, tRel + time);
      return velForTime(p0, this.kit.toWorld(a), time, GL);
    };
    const miss = v => { const m = this._bankModel(H, p0, v, tRel); if (m) m.z += BANKZ; return m; };
    for (let k = 0; k < 8; k++) {
      const m = miss(aimAt(u, hb));
      if (!m) { hb -= 0.05; continue; }
      const e = 0.01, mu = miss(aimAt(u + e, hb)), mh = miss(aimAt(u, hb + e));
      if (!mu || !mh) break;
      const J = [[(mu.x - m.x) / e, (mh.x - m.x) / e], [(mu.z - m.z) / e, (mh.z - m.z) / e]];
      const det = J[0][0] * J[1][1] - J[0][1] * J[1][0];
      if (Math.abs(det) < 1e-6) break;
      const du = (J[1][1] * -m.x - J[0][1] * -m.z) / det, dh = (-J[1][0] * -m.x + J[0][0] * -m.z) / det;
      u = clamp(u + clamp(du, -0.15, 0.15), -BOARD_W / 2 + 0.1, BOARD_W / 2 - 0.1);
      hb = clamp(hb + clamp(dh, -0.15, 0.15), 0.1, 0.48);
      if (Math.hypot(m.x, m.z) < 0.004) break;
    }
    return aimAt(u, hb);
  }
  // Fly a throw (world p0, v) in the hoop's frame: gravity, a bounce off the board plane, then where it comes down
  // through the rim plane (hoop-local x, z), or null if it never does.
  _bankModel(H, p0, v, tRel) {
    const T = this.constructor.tune, e = Math.min(T.glassE, T.ballE), mu = 0.55, dt = 1 / 120;
    const qw = this.kit.quatWorld([0, 0, 0]).invert();
    const pw = this.kit.toLocal(p0), vw = v.clone().applyQuaternion(qw);
    const plane = H.bz + 0.015 + BALL_R;
    let bounced = false, t = 0;
    const p = pw.clone(), vel = vw.clone();
    for (let i = 0; i < 600; i++) {
      t += dt;
      vel.y -= GL * dt;
      p.addScaledVector(vel, dt);
      const dy = this._dy(H, tRel + t);
      const l = p.clone().sub(H.c); l.y -= dy; l.applyQuaternion(H.qi);
      const lv = vel.clone().applyQuaternion(H.qi);
      if (!bounced && l.z < plane && lv.z < 0 && Math.abs(l.x) < BOARD_W / 2 && Math.abs(l.y - 0.2) < BOARD_H / 2) {
        bounced = true;
        const vn = -lv.z;
        lv.z = vn * e;
        // friction during the impact slows the slide along the glass (at most to rolling: 5/7 of it)
        const vt = Math.hypot(lv.x, lv.y), cut = Math.min(mu * (1 + e) * vn, vt * 2 / 7);
        if (vt > 1e-6) { lv.x *= 1 - cut / vt; lv.y *= 1 - cut / vt; }
        vel.copy(lv.applyQuaternion(H.q));
        continue;
      }
      if (bounced && l.y < 0 && lv.y < 0) return { x: l.x, z: l.z };
      if (!bounced && l.y < -0.6 && lv.y < 0) return null;
    }
    return null;
  }

  async bot(d, skill, rnd) {
    const tok = this.tok, side = this.side === -1 ? 'left' : 'right', h = d.hand(side);
    while (this.state === 'play' && this.left > 0 && tok === this.tok) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const H = this._pick(skill, rnd, it.gold);
      // practised players bank on the glass boards; casual ones sometimes; kids shoot straight
      const bank = this.layout.glass && (it.gold ? skill > 0.4 || rnd() < 0.3 : rnd() < skill * 0.9);
      await d.grab(side, it, this.kit.toWorld([0.2 * (this.side || 1), 1.4, this.line - 0.15]));
      if (tok !== this.tok) return;
      const late = 0.012, lead = 0.33;
      let p = h.holdPoint().clone(), v = null;
      for (let k = 0; k < 2; k++) { v = this._plan(H, p, this.clk + lead, bank); p = h.holdPoint().clone().addScaledVector(v, late); }
      await d.throwVel(side, botNoise(v, skill, rnd), { late });
      await d.move(side, this.kit.toWorld([0.25 * (this.side || 1), 1.0, this.line]), 0.2);
      await this.botWaitSettled(d, 10);
    }
  }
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

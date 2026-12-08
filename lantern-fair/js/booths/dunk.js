// DUNK TANK: hit the round target on its arm and Captain Plunk, a cheerful wooden puppet in a striped bathing suit,
// drops off his seat into the tank with a splash. Then he climbs back up, dripping, for the next ball. Three balls.
// Real-life trick: the target's release only trips on a square, firm hit. A soft throw or a hit near the edge of the
// target just rattles it (the lever is stiff and an edge hit has less leverage). Here that's open: a hit near the middle
// needs less speed than one near the rim, and a soft one only goes clang.
// Points: 27 a dunk, 6 a hit that only rattles the target. ACE: a dunk off the gold bullseye in the middle.
// (Tested: with a target big enough for children to dunk him now and then, "three dunks in a row" came out at about 35%
// for casual adults and 70% for practised players, too common for a perfect turn; a target small enough to fix that left
// children almost never dunking him. The bullseye dunk lands at about 1% / 9% / 50% for a child, an adult and a pro.)
import { THREE, V3, Q } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Phys } from '../core/phys.js';
import { Booth } from './base.js';

const TX = 0.38, TZ = -3.75, TANK_R = 0.58, TANK_H = 1.0, FLOOR = 0.1;
const WATER_Y = FLOOR + TANK_H - 0.12;
const SEAT_Y = 1.72, HINGE_Z = TZ - 0.46, SEAT_L = 0.5;
const TARGET = [-0.62, 1.32, -3.3];
const BALL_R = 0.037;
const DUNK = 27, CLANG = 6;
const G = 9.81;

export default class DunkTank extends Booth {
  // tr: target radius, bull: bullseye radius, trip: hit speed (m/s, along the target's face) that trips a dead-centre hit;
  // edge: how much harder an edge hit has to be (0.35: a hit on the rim needs 1 / (1 - 0.35) = 1.5 times the speed)
  static tune = { tr: 0.21, bull: 0.025, trip: 4.5, edge: 0.35 };
  static info = {
    id: 'dunk', name: 'Dunk Tank', icon: 'splash',
    how: 'Hit the target square and hard. Bullseye = big splash!', ace: 'Dunk him off the gold bullseye',
    items: 3, shell: { w: 3.2, d: 4.8, h: 2.8 }, settleMax: 5, wrap: 1.2,
  };

  build() {
    const k = this.kit, p = this.pal, T = this.constructor.tune;
    this.T = T;

    // ---- the tank: a round tub of painted staves with iron hoops, water inside, a step at the back
    const st = 24;
    for (let i = 0; i < st; i++) {
      const a = (i + 0.5) / st * Math.PI * 2;
      k.box(0.05, TANK_H, 2 * Math.PI * TANK_R / st * 1.04, [TX + Math.cos(a) * TANK_R, FLOOR + TANK_H / 2, TZ + Math.sin(a) * TANK_R],
        i % 2 ? p.wood : p.cream, { rot: [0, -a, 0] });
    }
    for (const h of [0.15, 0.55, TANK_H - 0.06]) k.torus(TANK_R + 0.03, 0.014, [TX, FLOOR + h, TZ], p.metal, { rot: [Math.PI / 2, 0, 0], seg: 36 });
    k.torus(TANK_R, 0.03, [TX, FLOOR + TANK_H, TZ], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 36 });
    k.cyl(TANK_R - 0.02, TANK_R - 0.02, 0.02, [TX, WATER_Y, TZ], p.blue, { seg: 32 });
    k.torus(TANK_R * 0.6, 0.008, [TX, WATER_Y + 0.012, TZ], p.white, { rot: [Math.PI / 2, 0, 0], seg: 28 });
    k.torus(TANK_R * 0.3, 0.006, [TX + 0.1, WATER_Y + 0.012, TZ - 0.05], p.white, { rot: [Math.PI / 2, 0, 0], seg: 20 });
    k.colCyl(TANK_R + 0.03, TANK_H, [TX, FLOOR + TANK_H / 2, TZ], null, 'wood');
    // the frame: two posts behind, a beam with the seat hinge, a striped canopy and a little flag
    for (const s of [-1, 1]) k.box(0.08, 2.35, 0.08, [TX + s * 0.42, 1.18, HINGE_Z - 0.12], p.post, { collide: true, mat: 'wood' });
    k.box(0.96, 0.08, 0.1, [TX, SEAT_Y - 0.06, HINGE_Z - 0.06], p.post, { collide: false });
    k.box(0.96, 0.08, 0.08, [TX, 2.38, HINGE_Z - 0.12], p.post, { collide: false });
    k.stripes(1.0, 0.04, 0.7, 6, [TX, 2.44, HINGE_Z + 0.2], [p.cloth1, p.cloth2]);
    k.cyl(0.008, 0.008, 0.4, [TX + 0.45, 2.65, HINGE_Z - 0.12], p.metal, { seg: 5 });
    k.box(0.16, 0.1, 0.005, [TX + 0.53, 2.78, HINGE_Z - 0.12], p.accent, {});
    // the safety cage in front of the seat: thin bars you can see through, one solid collider
    const cz = TZ + TANK_R - 0.02, cw = 0.96, cy0 = FLOOR + TANK_H + 0.02, ch = 1.25;
    for (let i = 0; i <= 8; i++) k.cyl(0.005, 0.005, ch, [TX - cw / 2 + cw * i / 8, cy0 + ch / 2, cz], p.metal, { seg: 4 });
    for (let j = 0; j <= 5; j++) k.cyl(0.005, 0.005, cw, [TX, cy0 + ch * j / 5, cz], p.metal, { seg: 4, rot: [0, 0, Math.PI / 2] });
    for (const s of [-1, 1]) k.box(0.04, ch + 0.04, 0.04, [TX + s * cw / 2, cy0 + ch / 2, cz], p.trim, {});
    k.colBox(cw, ch, 0.03, [TX, cy0 + ch / 2, cz], null, 'metal');

    // ---- the target arm: a post at the side of the tank, an arm, the pivot the target hangs from, and a link to the seat
    const [tx, ty, tz] = TARGET;
    k.box(0.09, ty + 0.35, 0.09, [tx - 0.3, (ty + 0.35) / 2, tz - 0.12], p.post, { collide: true, mat: 'wood' });
    k.box(0.38, 0.06, 0.06, [tx - 0.12, ty + T.tr + 0.12, tz - 0.12], p.post, {});
    k.cyl(0.02, 0.02, 0.12, [tx, ty + T.tr + 0.12, tz - 0.06], p.metal, { rot: [Math.PI / 2, 0, 0], seg: 8 });
    this._beam(new V3(tx - 0.3, ty + 0.3, tz - 0.12), new V3(TX - TANK_R, SEAT_Y - 0.1, HINGE_Z + 0.1), 0.012, p.metal);
    k.box(0.6, 0.02, 0.6, [tx - 0.15, 0.115, tz - 0.12], p.metal, {});
    // a soft net behind the target that catches the balls, and a mat on the floor
    k.box(0.02, 2.0, 1.2, [-1.45, 1.1, -3.4], p.cloth2, { collide: true, mat: 'cloth' });
    k.box(1.3, 2.0, 0.03, [-0.85, 1.1, -3.95], p.cloth1, { collide: true, mat: 'cloth' });
    k.stripes(1.2, 0.25, 0.01, 6, [-0.85, 1.95, -3.93], [p.cloth1, p.cloth2]);
    k.box(2.9, 0.03, 2.2, [0, 0.115, -2.95], p.green, { collide: true, mat: 'felt', shade: 0.05 });
    for (let i = 0; i <= 5; i++) k.sphere(0.02, [-1.35 + i * 0.2, 2.14, -3.92], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });

    // ---- moving parts: the target, the seat, the captain (kinematic: we move them, nothing pushes them around)
    const mat = this.game.material(0, 'vertex');
    const rings = [];
    const bands = [[T.tr, p.red], [T.tr * 0.78, p.white], [T.tr * 0.56, p.red], [T.tr * 0.34, p.white], [T.bull, p.gold]];
    bands.forEach(([r, c], i) => rings.push({ geom: new THREE.CylinderGeometry(r, r, 0.03 + i * 0.002, 28), color: c, rot: [Math.PI / 2, 0, 0] }));
    rings.push({ geom: new THREE.TorusGeometry(T.tr, 0.008, 6, 28), color: p.trim, pos: [0, 0, 0.004] });
    rings.push({ geom: new THREE.BoxGeometry(0.02, 0.12, 0.02), color: p.metal, pos: [0, T.tr + 0.06, -0.02] });
    this.pivot = new V3(tx, ty + T.tr + 0.12, tz - 0.02);                        // the target swings about this (x axis)
    this.target = this.kit.thing(merged(rings), mat, TARGET, [{ type: 'cyl', r: T.tr, hh: 0.016, quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }],
      { kind: 'kinematic', mat: 'board' });
    this.seat = this.kit.thing(merged([
      { geom: new THREE.BoxGeometry(0.46, 0.05, SEAT_L), color: p.wood, pos: [0, 0, SEAT_L / 2] },
      { geom: new THREE.BoxGeometry(0.47, 0.012, 0.06), color: p.cloth1, pos: [0, 0.028, SEAT_L - 0.05] },
    ]), mat, [TX, SEAT_Y, HINGE_Z], [{ type: 'box', hx: 0.23, hy: 0.025, hz: SEAT_L / 2, pos: new V3(0, 0, SEAT_L / 2) }], { kind: 'kinematic', mat: 'wood' });
    this.captain = this.kit.thing(this._captainGeo(), mat, this._sitPos(), [{ type: 'capsule', r: 0.11, hh: 0.16, pos: new V3(0, 0.27, 0) }], { kind: 'kinematic', mat: 'wood' });
    this.movers = [this.target, this.seat, this.captain];

    this.anim = null;          // the dunk in progress: { t, ace }
    this.wob = null;           // a clang wobble: { t, amp }
    this._pose(0, 0, 0, 0);
    this.onStep(dt => this._step(dt));
  }

  _beam(a, b, r, color) {
    const d = b.clone().sub(a), len = d.length();
    const q = new Q().setFromUnitVectors(new V3(0, 1, 0), d.normalize());
    this.kit.cyl(r, r, len, a.clone().add(b).multiplyScalar(0.5), color, { rot: q, seg: 6, collide: false });
  }

  // Captain Plunk: a wooden puppet with a round head, red cheeks, a tiny sailor cap, a striped bathing suit, waving arms
  _captainGeo() {
    const p = this.pal, parts = [];
    const S = (r, color, pos, scale) => parts.push({ geom: new THREE.SphereGeometry(r, 14, 10), color, pos, scale });
    const C = (r1, r2, h, color, pos, rot) => parts.push({ geom: new THREE.CylinderGeometry(r1, r2, h, 12), color, pos, rot });
    // body: bathing suit in stripes
    for (let i = 0; i < 6; i++) C(0.105 - i * 0.004, 0.11 - i * 0.004, 0.05, i % 2 ? p.white : p.red, [0, 0.05 + i * 0.05, 0]);
    C(0.075, 0.09, 0.04, p.cream, [0, 0.34, 0]);
    // head, nose, cheeks, eyes, smile, cap with a pompom
    S(0.12, p.cream, [0, 0.47, 0]);
    S(0.022, p.wood, [0, 0.46, 0.12]);
    for (const s of [-1, 1]) { S(0.022, p.pink, [s * 0.065, 0.44, 0.095]); S(0.013, p.dark, [s * 0.042, 0.5, 0.105]); }
    parts.push({ geom: new THREE.TorusGeometry(0.035, 0.007, 6, 12, Math.PI), color: p.dark, pos: [0, 0.42, 0.108], rot: [0, 0, Math.PI] });
    parts.push({ geom: new THREE.SphereGeometry(0.115, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), color: p.white, pos: [0, 0.52, -0.005], scale: [1, 0.55, 1] });
    C(0.118, 0.118, 0.025, p.blue, [0, 0.525, -0.005]);
    S(0.028, p.red, [0, 0.6, -0.01]);
    // arms waving up, wooden hands; legs hanging over the seat's edge, wooden feet
    for (const s of [-1, 1]) {
      C(0.026, 0.026, 0.2, p.cream, [s * 0.15, 0.36, 0.02], [0, 0, s * 0.7]);
      S(0.035, p.wood, [s * 0.22, 0.44, 0.03]);
      C(0.03, 0.03, 0.2, p.cream, [s * 0.055, 0.03, 0.13], [Math.PI / 2 - 0.3, 0, 0]);
      C(0.03, 0.03, 0.18, p.cream, [s * 0.055, -0.07, 0.24], [0.15, 0, 0]);
      S(0.04, p.wood, [s * 0.055, -0.16, 0.27], [1, 0.7, 1.4]);
    }
    return merged(parts);
  }
  _sitPos() { return new V3(TX, SEAT_Y + 0.025, HINGE_Z + SEAT_L * 0.55); }

  // place the moving parts: target swing angle, seat drop angle, captain offset (local) and tilt
  _pose(swing, drop, cy, tilt, cz = 0) {
    const kq = this.kit.quatWorld([0, 0, 0]);
    // target hangs from the pivot: rotate its centre about the pivot's x axis
    const off = new V3(...TARGET).sub(this.pivot).applyAxisAngle(new V3(1, 0, 0), swing);
    const tp = this.kit.toWorld(this.pivot.clone().add(off)), tq = kq.clone().multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), swing));
    // seat swings down about its back edge
    const sp = this.kit.toWorld([TX, SEAT_Y, HINGE_Z]), sq = kq.clone().multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), drop));
    const cp = this.kit.toWorld(this._sitPos().add(new V3(0, cy, cz))), cq = kq.clone().multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), -tilt));
    for (const [th, p, q] of [[this.target, tp, tq], [this.seat, sp, sq], [this.captain, cp, cq]]) {
      th.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
      th.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
      if (!this._placed) { th.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true); th.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); th.obj.position.copy(p); th.obj.quaternion.copy(q); }
    }
  }

  makeItem() { return this.ball(BALL_R, 0.15, this.pal.ball, { mat: 'ball' }); }

  setup() {
    this.dunks = 0; this.clangs = 0; this.anim = null; this.wob = null;
    for (const it of this.items) it._hit = null;
    this._placed = false; this._pose(0, 0, 0, 0); this._placed = true;
  }
  onThrow(it) { it._hit = null; it._soft = false; it.body.setLinearDamping(0.05); it.body.setAngularDamping(0.3); }
  busy() { return !!this.anim || !!this.wob; }

  // per physics step: watch balls reach the target face, run the dunk and the wobble
  _step(dt) {
    if (this.state !== 'play' && this.state !== 'wrap' && !this.anim) return;
    const T = this.T, c = new V3(...TARGET);
    if (!this.rootQi) this.rootQi = this.kit.quatWorld([0, 0, 0]).invert();
    for (const it of this.items) {
      if (it.state !== 'flying') continue;
      if (!it._soft && it.position.y < this.root.position.y + 0.3) { it._soft = true; it.body.setLinearDamping(3); it.body.setAngularDamping(3); }
      if (it._hit) continue;
      const l = this.kit.toLocal(it.position), v = Phys.vel(it.body).applyQuaternion(this.rootQi);
      const front = l.z - c.z - 0.016 - BALL_R;                    // gap between the ball and the target face
      if (front < 0 || v.z >= 0 || front > -v.z * dt * 1.5 + 0.002) continue;
      const tHit = front / -v.z, hx = l.x + v.x * tHit - c.x, hy = l.y + v.y * tHit - c.y;
      const rho = Math.hypot(hx, hy);
      if (rho > T.tr + BALL_R * 0.4) continue;
      it._hit = { rho, speed: -v.z };
      this._hitTarget(it, rho, -v.z);
    }
    if (this.anim) this._dunkStep(dt);
    else if (this.wob) {
      this.wob.t += dt;
      const a = this.wob.amp * Math.exp(-this.wob.t * 5) * Math.sin(this.wob.t * 22);
      this._pose(a, 0, 0, 0);
      if (this.wob.t > 0.9) { this.wob = null; this._pose(0, 0, 0, 0); }
    }
  }

  _hitTarget(it, rho, speed) {
    const T = this.T;
    const need = T.trip / (1 - T.edge * Math.min(1, rho / T.tr));
    const at = this.kit.toWorld([TARGET[0], TARGET[1] + 0.35, TARGET[2]]);
    if (this.anim) { it._hit.late = true; this.game.fx?.say?.('Wait for him to climb back up!', at); return; }
    if (speed >= need && rho <= T.tr) {
      it._hit.dunk = true; it._hit.ace = rho <= T.bull;
      this.anim = { t: 0, ace: it._hit.ace, splashed: false }; this.wob = null;
      this.game.audio?.play('bell', { pos: at });
      for (const h of this.game.input.hands) h.pulse(0.6, 80);
    } else {
      it._hit.clang = true;
      this.wob = { t: 0, amp: Math.min(0.25, speed * 0.03) };
      this.game.audio?.play('thunk', { pos: at });
    }
  }

  // the dunk: target flies back, seat drops, the captain falls, splashes, bobs, then climbs back as the seat comes up
  _dunkStep(dt) {
    const a = this.anim; a.t += dt;
    const t = a.t;
    const swing = t < 0.12 ? 1.1 * t / 0.12 : 1.1 * Math.max(0, 1 - (t - 0.12) / 0.9) ** 2;
    const fallH = SEAT_Y + 0.025 - (WATER_Y - 0.28);           // how far he drops to sit half under water
    const tFall = Math.sqrt(2 * fallH / G) + 0.05;
    let drop = Math.min(1, t / 0.12) * 1.35, cy = 0, tilt = 0, cz = 0;
    if (t < tFall) { const u = Math.max(0, t - 0.05); cy = -0.5 * G * u * u; tilt = Math.min(0.5, t * 2.5); cz = -t * 0.12; }
    else {
      if (!a.splashed) {
        a.splashed = true;
        const sp = this.kit.toWorld([TX, WATER_Y + 0.05, TZ]);
        this.game.fx?.burst?.('splash', sp, this.pal.blue);
        this.game.audio?.play('splash', { pos: sp, strength: 1 });
        this.dunks++;
        const at = sp.clone().add(new V3(0, 0.6, 0));
        this.award(DUNK, a.ace ? 'BULLSEYE DUNK!' : 'dunk!', at);
        if (a.ace) { this.makeAce(at); this.game.fx?.burst?.('confetti', at); }
        this.game.fx?.say?.(a.ace ? 'BULLSEYE! Kersploosh!' : ['Brrr! Chilly!', 'Splash!', 'You got me!'][this.dunks % 3], sp.clone().add(new V3(0, 0.9, 0)));
      }
      const u = t - tFall;
      const bob = 0.04 * Math.exp(-u * 2.5) * Math.sin(u * 9);
      cy = -fallH + bob; tilt = 0.5 * Math.max(0, 1 - u * 0.8); cz = -tFall * 0.12;
      const climb = 1.4, back = 0.9;                           // he climbs out after 1.4 s, taking 0.9 s
      if (u > climb) {
        const k = Math.min(1, (u - climb) / back), e = k * k * (3 - 2 * k);
        cy = -fallH * (1 - e); cz *= 1 - e; tilt *= 1 - e;
        drop = 1.35 * (1 - Math.min(1, (u - climb) / (back * 0.6)));
        if (k >= 1) { this.anim = null; this._pose(0, 0, 0, 0); return; }
      }
    }
    this._pose(swing, drop, cy, tilt, cz);
  }

  afterThrow(item, n) {
    const h = item?._hit, at = this.kit.toWorld([TX, SEAT_Y + 0.8, TZ]);
    if (h?.dunk) {
      // scored at the splash
    } else if (h?.clang && !h.late) {
      this.clangs++;
      this.award(CLANG, 'clang!', this.kit.toWorld([TARGET[0], TARGET[1] + 0.4, TARGET[2]]));
      this.game.fx?.say?.(h.rho > this.T.tr * 0.6 ? 'Closer to the middle!' : 'Harder!', at);
    } else {
      this.game.fx?.say?.(['Missed me!', 'Ha! Dry as a biscuit!', 'Nearly!'][n % 3], at);
    }
    this.detail = `${this.dunks} dunk${this.dunks === 1 ? '' : 's'}`;
  }

  aimTargets() { return [this.kit.toWorld(TARGET)]; }

  async bot(d, skill, rnd) {
    while (this.state === 'play' && this.left > 0) {
      await this.botWaitSettled(d);
      await this.botThrow(d, this.kit.toWorld(TARGET), { speed: 8.5 + 3.5 * skill, skill, rnd });
      await this.botWaitSettled(d);
    }
  }
}

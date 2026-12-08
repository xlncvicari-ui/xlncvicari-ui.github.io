// PAPER PLANE RINGS: fold-and-fly. Three hoops hang over a long tent at falling heights, with a landing mat at the end.
// Throw a paper plane gently and straight so it glides through the hoops and lands on the mat.
// Real-life trick: a paper plane wants a soft, level push. Throw it hard and it swoops up, runs out of speed and stalls;
// throw it nose-up and it does the same; too soft and it sinks early.
// Flight: lift grows with speed squared, drag grows with lift, and the plane turns its nose into the airflow (harder the
// faster it flies) with a little nose-up trim, while its wings settle level. So a gentle level throw glides; a fast one
// climbs, slows, stalls at the top and dives; a banked one curves until it levels out.
// Points: near hoop 5, middle hoop 8, far hoop 11, landing on the mat 3, on its bullseye 6 instead.
// ACE: a perfect run, all three planes through all three hoops (nine hoops).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth, botNoise } from './base.js';

const HOOPS = [   // booth-local centre, radius, points, colour key
  { c: new V3(0, 1.42, -1.5), r: 0.32, pts: 5, col: 'gold', label: 'hoop!' },
  { c: new V3(0, 1.05, -2.8), r: 0.28, pts: 8, col: 'red', label: 'hoop two!' },
  { c: new V3(0, 0.62, -4.0), r: 0.195, pts: 11, col: 'blue', label: 'far hoop!' },
];
const TUBE = 0.022;
const MAT = { z0: -4.75, z1: -6.25, w: 1.3, eye: new V3(0, 0, -5.45), eyeR: 0.32 };
const FLOOR_Y = 0.1, BEAM_Y = 2.45;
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

export default class PaperPlanes extends Booth {
  static info = {
    id: 'planes', name: 'Paper Plane Rings', icon: 'plane',
    how: 'Throw gently and level, through the hoops.', ace: 'All three planes through all three hoops',
    items: 3, shell: { w: 3.2, d: 7.4, h: 2.7 },
    settleMax: 6,
  };

  build() {
    const k = this.kit, p = this.pal;
    // a beam across the tent for each hoop; the hoop hangs on two cords
    this.hoops = HOOPS.map(h => ({ ...h, c: h.c.clone(), w: k.toWorld(h.c) }));
    for (const h of this.hoops) {
      const z = h.c.z;
      k.box(3.15, 0.08, 0.08, [0, BEAM_Y, z], p.post, { collide: false });
      k.torus(h.r + TUBE, TUBE, [h.c.x, h.c.y, z], p[h.col], { collide: true, mat: 'rope', seg: 32, tseg: 8 });
      k.torus(h.r + TUBE * 2.2, 0.006, [h.c.x, h.c.y, z + 0.002], p.cream, { glow: true, seg: 32, tseg: 4 });
      for (const s of [-1, 1]) {
        const x = h.c.x + s * (h.r + TUBE) * 0.7, y0 = h.c.y + (h.r + TUBE) * 0.7;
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
    // a cloud-painted backdrop and two lanterns on the back wall
    for (const [x, y, r] of [[-0.9, 1.9, 0.22], [-0.65, 1.95, 0.16], [0.7, 1.6, 0.2], [0.95, 1.55, 0.15], [0.1, 2.1, 0.18]]) k.sphere(r, [x, y, -7.3], p.white, { seg: 10, scale: [1.4, 0.7, 0.2] });
    for (const s of [-1, 1]) k.sphere(0.07, [s * 1.2, 2.2, -7.3], p.bulb, { glow: true, seg: 8 });

    this.planes = [];
    this.onStep(dt => this.flight(dt));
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
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], [{ type: 'box', hx: 0.05, hy: 0.01, hz: 0.095 }], { mat: 'cloth', mass: 0.006, ccd: true, linDamp: 0, angDamp: 3 });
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
  }

  // ------------------------------------------------------------------ flight (120 Hz)
  flight(dt) {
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
        if (Math.hypot(at.x - h.c.x, at.y - h.c.y) > h.r) return;
        pl.passed.add(i);
        const w = this.kit.toWorld(h.c);
        this.award(h.pts, h.label, w.clone().add(new V3(0, h.r + 0.15, 0)));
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
    }
    this.flights.push(pl.passed.size + (landing ? ` + ${landing}` : ''));
    this.detail = 'hoops ' + this.flights.join(', ');
    if (this.ace) this.clear();
  }

  // The aim helper assumes a thrown ball, so it is given the point a ball would have to reach for a plane thrown at a
  // gentle glide to pass the first hoop. A good plane throw then gets almost no change; a poor one a small nudge.
  aimTargets() {
    const h = this.hoops[0], rel = this.kit.toWorld([0, 1.45, this.line - 0.1]);
    const t = rel.distanceTo(h.w) / 4.4;
    return [h.w.clone().add(new V3(0, -(9.81 * t * t / 2) + 0.05, 0))];
  }

  // ------------------------------------------------------------------ a scripted player
  // Works out (like a person after a few practice throws) the gentle throw that threads the hoops, then throws it with
  // the plane pointing along the throw. Aim, speed and how level the wings are vary with skill.
  async bot(d, skill, rnd) {
    const sx = this.side || 1, side = sx === -1 ? 'left' : 'right', h = d.hand(side);
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const ready = this.kit.toWorld([0.1 * sx, 1.45, this.line - 0.12]);
      await d.grab(side, it, ready);
      // point the plane down the tent first, then plan from where it really sits in the hand
      const guess = this.kit.toWorld([0, 1.2, this.hoops[1].c.z]).sub(ready);
      await d.move(side, ready, 0.2, this.lookQ(guess));
      const v0 = this.planThrow(h.holdPoint().clone());
      const v = botNoise(v0, skill, rnd);
      // the wrist: nose along the throw, wings a little off level for less practised throwers
      const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
      const roll = g() * (0.1 + (1 - skill) * 0.08), pitch = g() * (0.05 + (1 - skill) * 0.03);
      const q = this.lookQ(v).multiply(new Q().setFromEuler(new THREE.Euler(pitch, 0, roll)));
      await d.move(side, ready, 0.15, q);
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
  // fly a plane in your head: where does it cross each hoop's plane? Returns the summed squared miss (and the misses)
  predict(p0, v0) { return this.fly(p0, v0).miss.reduce((s, m) => s + m * m, 0); }
  // the in-game air model without the physics: each hoop's miss (1 = on the rim, >1 outside) and where it comes down
  fly(p0, v0, q0 = null, full = false) {
    const p = p0.clone(), v = v0.clone(), q = q0 ? q0.clone() : this.lookQ(v0), dt = 1 / 120;
    const miss = this.hoops.map(() => 9);
    let lp = this.kit.toLocal(p);
    for (let i = 0; i < 900; i++) {
      airStep(v, q, dt);
      v.y -= 9.81 * dt;
      p.addScaledVector(v, dt);
      const l = this.kit.toLocal(p);
      this.hoops.forEach((h, k) => {
        if ((lp.z - h.c.z) * (l.z - h.c.z) <= 0 && lp.z !== l.z) {
          const at = lp.clone().lerp(l, (lp.z - h.c.z) / (lp.z - l.z));
          miss[k] = Math.min(miss[k], Math.hypot(at.x - h.c.x, at.y - h.c.y) / h.r);
        }
      });
      lp = l;
      if (l.y < FLOOR_Y + 0.05 || (!full && l.z < this.hoops[this.hoops.length - 1].c.z - 0.2)) break;
    }
    return { miss: miss.map(m => Math.min(m, 3)), land: lp };
  }
  // the gentle throw that threads all three hoops best (speed and climb angle, aimed straight down the tent)
  planThrow(p0) {
    const key = this.line + ":" + this.side;
    if (this._plan && this._plan.key === key) return this._plan.v.clone();
    const aimX = this.kit.toWorld([this.hoops[1].c.x, 0, this.hoops[1].c.z]);
    const yaw = Math.atan2(aimX.x - p0.x, -(aimX.z - p0.z));
    const mk = (V, pitch) => new V3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(V);
    let best = null;
    for (let V = 3.2; V <= 6.01; V += 0.2) for (let a = -0.15; a <= 0.451; a += 0.05) {
      const e = this.predict(p0, mk(V, a));
      if (!best || e < best.e) best = { e, V, a };
    }
    for (const [sV, sa] of [[0.1, 0.025], [0.04, 0.01], [0.015, 0.004]]) for (let dV = -sV; dV <= sV * 1.01; dV += sV / 2) for (let da = -sa; da <= sa * 1.01; da += sa / 2) {
      const e = this.predict(p0, mk(best.V + dV, best.a + da));
      if (e < best.e) best = { e, V: best.V + dV, a: best.a + da };
    }
    const v = mk(best.V, best.a);
    this._plan = { key, v };
    return v.clone();
  }
}

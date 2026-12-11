// RICOCHET RANGE: an Art Deco ray pistol and a gallery of chrome deflector plates, stepped Deco pillars and sunburst
// targets. Pull the trigger: a glowing bolt flies out (slow enough to watch, 8 m/s) and bounces off any chrome plate it
// meets, angle in equals angle out, until it hits a target, a pillar or the walls. Some targets stand in plain view;
// others hide behind pillars where only a bank shot off a plate reaches them; the GOLD target sits in a nook that only a
// shot off two plates can find.
// On your first shot of a turn a faint dotted guide shows where the bolt will go, through its first bounce. After that
// you read the plates yourself.
// Real-life trick (bank shots in pool, or a squash wall): angle in equals angle out. Find the target's reflection in the
// plate (as if the plate were a mirror and the target stood behind it) and aim at that. For two plates, reflect twice.
// The plates are tilted on some layouts, so up and down matter too: this is a pistol in your hand, not a turret.
// Here: the bolt is an energy bolt, so it flies straight (Mars gravity doesn't pull it); its whole path is worked out
// when you fire (everything in the gallery stands still), then it flies it.
// Points: a target lit by a direct shot 12, after one bounce 20, after two or more 26 (each target counts once), +15 for
// lighting every plain and hidden target. Eight bolts. Capped at 99.
// ACE: light the hidden GOLD target with a two-bounce shot.
// Layouts: 0 Pillar Hall (plates on both side walls, targets behind three pillars); 1 High Banks (a chrome ceiling plate
// and a floor plate: bank over a balustrade and under a lintel); 2 Gold Vault (an angled pair of plates across the back
// corner of a vault).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const SHOTS = 8, ALL = 15, V_BOLT = 8, MAXB = 4, MAXL = 16, PTS = [12, 20, 26];
const ROOM = { x: 1.45, y0: 0.12, y1: 2.7, z0: -5.0, z1: 1.2 };
const MUZZLE = new V3(0, 0.04, -0.24);
const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0), AZ = new V3(0, 0, 1);
const aimRel = (game, h, out = new Q()) => game.input.mode === 'xr' && h?.connected ? out.copy(h.quat).invert().multiply(h.aimQuat).normalize() : out.identity();
const lookQ = dir => { const z = dir.clone().normalize().negate(); let x = new V3().crossVectors(AY, z); if (x.lengthSq() < 1e-8) x.set(1, 0, 0); x.normalize(); return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V3().crossVectors(z, x), z)); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const nrm = (x, y, z) => new V3(x, y, z).normalize();
// plates: centre, normal, half width (horizontal), half height. pillars: [w, h, d, x, y, z] boxes. targets: centre, radius.
const LAYOUTS = [
  { name: 'Pillar Hall',
    plates: [{ c: [-1.38, 1.5, -2.25], n: nrm(1, 0, 0), hw: 0.7, hh: 0.45 }, { c: [1.38, 1.45, -2.25], n: nrm(-1, 0, 0), hw: 0.55, hh: 0.45 },
      { c: [-0.1, 1.8, -4.85], n: nrm(0.32, 0, 0.947), hw: 0.7, hh: 0.4 }],
    pillars: [[0.36, 2.4, 0.3, -0.47, 1.2, -3.6], [0.36, 2.4, 0.3, 0.54, 1.2, -3.8], [0.5, 2.4, 0.12, 1.2, 1.2, -3.95]],
    targets: [[0, 1.75, -2.6, 0.1], [-0.8, 1.1, -2.5, 0.1], [0.85, 1.2, -2.6, 0.1], [-0.55, 1.4, -4.1, 0.11], [0.6, 1.5, -4.3, 0.11], [1.2, 1.92, -4.3, 0.09, 'gold']] },
  { name: 'High Banks',
    plates: [{ c: [0, 2.55, -2.9], bis: [[0.1, 1.42, 0], [0.45, 0.5, -4.75]], hw: 0.9, hh: 0.45, flat: true }, { c: [0, 0.2, -3.0], bis: [[0.1, 1.42, 0], [0.3, 2.25, -4.6]], hw: 0.9, hh: 0.45, flat: true },
      { c: [0.45, 0.5, -4.75], bis: [[0, 2.55, -2.9], [-0.9, 0.5, -4.75]], hw: 0.22, hh: 0.2 }],
    pillars: [[2.8, 0.75, 0.2, 0, 0.5, -3.6], [2.8, 0.6, 0.2, 0, 2.3, -3.75], [0.8, 0.06, 0.8, -1.0, 0.85, -4.6]],
    targets: [[-0.85, 1.5, -2.5, 0.1], [0.85, 1.6, -2.6, 0.1], [0, 1.2, -2.2, 0.1], [-0.3, 0.55, -4.4, 0.11], [0.3, 2.25, -4.6, 0.11], [-0.9, 0.5, -4.75, 0.07, 'gold']] },
  { name: 'Gold Vault',
    plates: [{ c: [1.38, 1.5, -2.8], bis: [[0.1, 1.42, 0], [0.9, 1.5, -4.85]], hw: 0.6, hh: 0.45 }, { c: [-1.38, 1.45, -3.0], n: nrm(1, 0, 0), hw: 0.5, hh: 0.45 },
      { c: [0.9, 1.5, -4.85], bis: [[1.38, 1.5, -2.8], [-0.9, 1.5, -4.5]], hw: 0.4, hh: 0.4 }],
    pillars: [[1.2, 2.4, 0.25, 0.35, 1.2, -3.7], [0.9, 2.4, 0.12, -0.95, 1.2, -3.9], [0.4, 2.4, 0.4, -0.75, 1.2, -2.6]],
    targets: [[0.0, 1.5, -2.2, 0.1], [0.6, 1.2, -3.0, 0.1], [-1.0, 1.45, -2.0, 0.1], [0.85, 1.8, -4.3, 0.11], [-1.05, 1.8, -3.4, 0.11], [-0.9, 1.5, -4.5, 0.09, 'gold']] },
];

export default class RicochetRange extends Booth {
  static info = {
    id: 'ricochet', name: 'Ricochet Range', icon: 'star',
    how: 'Bank your bolts off the chrome plates to reach the hidden targets. Eight bolts.', ace: 'Light the hidden gold target with a two-bounce shot',
    tip: 'Angle in equals angle out. Your first shot shows a guide line through the first bounce.',
    items: 1, shell: { w: 3.0, d: 5.2 }, wrap: 1.2, settleMax: 3,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.plates = L.plates.map(P => {
      const c = new V3(...P.c), n = P.bis ? new V3(...P.bis[0]).sub(c).normalize().add(new V3(...P.bis[1]).sub(c).normalize()).normalize() : P.n.clone();
      const u = P.flat ? AX.clone() : new V3().crossVectors(AY, n).normalize(), v = new V3().crossVectors(n, u).normalize();
      return { c, n, u, v, hw: P.hw, hh: P.hh };
    });
    this.boxes = L.pillars.map(([w, h, d, x, y, z]) => ({ min: new V3(x - w / 2, y - h / 2, z - d / 2), max: new V3(x + w / 2, y + h / 2, z + d / 2) }));
    this.targets = [];   // (the base's this.targets is for moving Things; ours are lit discs, kept in this.tg)
    this.tg = L.targets.map(([x, y, z, r, kind], i) => ({ i, p: new V3(x, y, z), r, gold: kind === 'gold', lit: false }));
    // the gallery: a sand floor, a cream back wall with a chrome band
    k.box(2.9, 0.02, 4.6, [0, 0.11, -2.75], p.sand ?? p.floor, { shade: 0 });
    k.box(2.9, 2.6, 0.08, [0, 1.3, ROOM.z0 - 0.04], p.cream, { collide: true, mat: 'board' });
    for (let i = 0; i < 3; i++) k.box(2.9, 0.03, 0.02, [0, 2.2 + i * 0.07, ROOM.z0 + 0.01], i % 2 ? p.gold : p.white, {});
    for (const [w, h, d, x, y, z] of L.pillars) {
      k.box(w, h, d, [x, y, z], p.wall, { collide: true, mat: 'board', shade: 0.12 });
      k.box(w + 0.06, 0.06, d + 0.06, [x, y + h / 2 + 0.03, z], p.trim, {});
      k.box(w + 0.02, 0.025, d + 0.02, [x, y + h / 2 - 0.12, z], p.gold, {});
      if (h > 1.5) for (const s of [-1, 1]) k.box(0.025, h * 0.7, 0.01, [x + s * w * 0.25, y, z + d / 2 + 0.006], p.teal, {});
    }
    for (const P of this.plates) {
      const q = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(P.u, P.v, P.n));
      k.box(P.hw * 2, P.hh * 2, 0.02, P.c, p.white, { rot: q, ground: false, shade: 0 });
      k.box(P.hw * 2 + 0.05, P.hh * 2 + 0.05, 0.012, P.c.clone().addScaledVector(P.n, -0.014), p.gold, { rot: q, ground: false });
      for (const s of [-1, 1]) k.box(0.03, P.hh * 1.6, 0.004, P.c.clone().addScaledVector(P.u, s * P.hw * 0.7).addScaledVector(P.n, 0.012), p.glass, { rot: q, ground: false });
    }
    // targets: sunburst discs on slim chrome stems; a lit glow in front of each (instanced)
    for (const t of this.tg) {
      const x = t.p.x, y = t.p.y, z = t.p.z;
      k.cyl(0.012, 0.018, y - 0.12, [x, (y + 0.12) / 2, z - 0.03], p.metal, { seg: 6 });
      k.cyl(t.r, t.r, 0.02, [x, y, z], t.gold ? p.gold : p.cream, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
      k.cyl(t.r * 0.62, t.r * 0.62, 0.024, [x, y, z], t.gold ? p.yellow : p.teal, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
      k.cyl(t.r * 0.25, t.r * 0.25, 0.028, [x, y, z], t.gold ? p.white : p.red, { rot: [Math.PI / 2, 0, 0], seg: 12, ground: false });
    }
    this.glows = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }), this.tg.length);
    this.glows.frustumCulled = false; this.root.add(this.glows);
    // the bolt (a glowing ball and a short trail) and the guide dots
    const bm = new THREE.MeshBasicMaterial({ color: p.accent });
    this.boltM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.028, 10, 8), bm, 6);
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.008, 6, 4), new THREE.MeshBasicMaterial({ color: p.bulb2, transparent: true, opacity: 0.5 }), 60);
    for (const m of [this.boltM, this.dots]) { m.frustumCulled = false; m.count = 0; this.root.add(m); }
    this.bolt = null;
  }

  // ------------------------------------------------------------------ the path of a bolt (booth-local)
  // From p along d: bounces off plates (either face), stops at pillars, targets and the gallery's walls.
  // Returns { pts, hit: target or null, bounces, len }.
  trace(p0, d0, maxB = MAXB, maxL = MAXL) {
    const pts = [p0.clone()], p = p0.clone(), d = d0.clone().normalize();
    let bounces = 0, len = 0, last = null;
    for (;;) {
      let best = { t: Infinity, kind: 'room' };
      for (const P of this.plates) {
        if (P === last) continue;
        const dn = d.dot(P.n); if (Math.abs(dn) < 1e-6) continue;
        const t = P.c.clone().sub(p).dot(P.n) / dn; if (t <= 1e-4 || t >= best.t) continue;
        const q = p.clone().addScaledVector(d, t).sub(P.c);
        if (Math.abs(q.dot(P.u)) <= P.hw && Math.abs(q.dot(P.v)) <= P.hh) best = { t, kind: 'plate', P };
      }
      for (const B of this.boxes) { const t = rayBox(p, d, B.min, B.max); if (t != null && t > 1e-4 && t < best.t) best = { t, kind: 'wall' }; }
      for (const T of this.tg) {
        const oc = T.p.clone().sub(p), along = oc.dot(d); if (along <= 0) continue;
        const d2 = oc.lengthSq() - along * along; if (d2 > T.r * T.r) continue;
        const t = along - Math.sqrt(T.r * T.r - d2); if (t > 1e-4 && t < best.t) best = { t, kind: 'target', T };
      }
      const tr = rayRoomExit(p, d); if (tr < best.t) best = { t: tr, kind: 'room' };
      const t = Math.min(best.t, maxL - len);
      p.addScaledVector(d, t); len += t; pts.push(p.clone());
      if (len >= maxL - 1e-6) return { pts, hit: null, bounces, len };
      if (best.kind === 'plate' && bounces < maxB) { d.reflect(best.P.n); bounces++; last = best.P; continue; }
      return { pts, hit: best.kind === 'target' ? best.T : null, bounces, len, end: best.kind };
    }
  }

  // ------------------------------------------------------------------ the pistol
  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.BoxGeometry(0.03, 0.1, 0.04), color: p.trim, pos: [0, -0.035, 0.016], rot: [-0.28, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.026, 0.03, 0.12, 16), color: p.white, pos: [0, 0.04, -0.02], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.03, 14, 10), color: p.teal, pos: [0, 0.04, 0.04] },
      { geom: new THREE.CylinderGeometry(0.01, 0.012, 0.12, 12), color: p.white, pos: [0, 0.04, -0.14], rot: [Math.PI / 2, 0, 0] },
      ...[0.1, 0.13].map(z => ({ geom: new THREE.TorusGeometry(0.03, 0.005, 5, 16), color: p.gold, pos: [0, 0.04, -z] })),
      { geom: new THREE.ConeGeometry(0.02, 0.04, 12, 1, true), color: p.gold, pos: [0, 0.04, -0.215], rot: [-Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.004, 0.03, 0.08), color: p.gold, pos: [0, 0.078, -0.02] },
      { geom: new THREE.TorusGeometry(0.02, 0.004, 4, 12, Math.PI), color: p.gold, pos: [0, -0.003, -0.03], rot: [0, Math.PI / 2, Math.PI] },
      { geom: new THREE.BoxGeometry(0.008, 0.026, 0.01), color: p.dark, pos: [0, 0.0, -0.032], rot: [0.3, 0, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, 0.5], [
      { type: 'box', hx: 0.017, hy: 0.05, hz: 0.022, pos: new V3(0, -0.035, 0.016) },
      { type: 'box', hx: 0.03, hy: 0.03, hz: 0.12, pos: new V3(0, 0.04, -0.08) },
    ], { mat: 'metal', mass: 0.4 });
    this.gun = this.item(t, { kind: 'raygun', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.1 });
    return this.gun;
  }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.04; return v; }
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }
  muzzle() { const g = this.gun; return { p: this.kit.toLocal(MUZZLE.clone().applyQuaternion(g.to.q).add(g.to.p)), d: new V3(0, 0, -1).applyQuaternion(g.to.q).applyQuaternion(this.invQ) }; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.shots = 0; this.bolt = null; this.heldT = 0; this.hits = 0; this.goldDone = false; this.kick = 0;
    for (const t of this.tg) t.lit = false;
    this.detail = '';
    this.show();
  }
  busy() { return false; }

  _hands(now) { this._aimHold(); super._hands(now); this._aimHold(); }
  _aimHold() { const g = this.gun; if (g?.hand && (g.state === 'held' || g.state === 'fetch')) aimRel(this.game, g.hand, g.holdQuat); }
  tick(dt) {
    const g = this.gun, h = g.hand, play = this.state === 'play' && !this.goldDone;
    if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 7);
    if (g.state === 'held' && h) {
      if (h.holdBtn === 'trigger') h.holdBtn = 'grip';
      this.heldT += dt;
      if (play && this.heldT > 0.12 && h.down('trigger')) this.fire(h);
    } else this.heldT = 0;
    if (this.bolt) {
      const b = this.bolt;
      b.s += V_BOLT * dt;
      if (b.s >= b.path.len) { this.bolt = null; this.arrive(b); }
    }
    if (this.state === 'play' && !this.bolt && !this.ending && (this.shots >= SHOTS || this.goldDone)) {
      this.ending = true; this.later(0.8, () => { this.ending = false; this.clear(); });
    }
    this.show();
  }
  idleTick(dt) { this.show(); }
  fire(h) {
    if (this.bolt || this.shots >= SHOTS) { this.game.audio?.play('tick', { pos: this.gun.position, strength: 0.2 }); return; }
    const m = this.muzzle(), path = this.trace(m.p, m.d);
    this.shots++; this.kick = 1;
    this.bolt = { path, s: 0, n: this.shots };
    this.log.push({ ev: 'zap', t: this.turnTime, b: path.bounces, hit: path.hit ? path.hit.i : -1 });
    this.synth('zap', this.kit.toWorld(m.p));
    h.pulse(0.6, 40);
    // a soft ping at each bounce, timed to the bolt
    let s = 0;
    for (let i = 1; i < path.pts.length - 1; i++) { s += path.pts[i].distanceTo(path.pts[i - 1]); const at = this.kit.toWorld(path.pts[i]); this.later(s / V_BOLT, () => { this.game.audio?.play('metal', { pos: at, strength: 0.35 }); this.game.fx?.burst?.('sparkle', at, this.pal.white, 0.3); }); }
  }
  arrive(b) {
    const T = b.path.hit, end = this.kit.toWorld(b.path.pts[b.path.pts.length - 1]);
    if (!T) { this.game.fx?.burst?.('dust', end, this.pal.cream, 0.25); this.summary(); return; }
    const at = this.kit.toWorld(T.p), up = at.clone().add(new V3(0, 0.25, 0));
    for (const h of this.game.input.hands) if (h.held === this.gun) h.pulse(0.45, 40);
    if (T.gold) {
      if (b.path.bounces >= 2) {
        T.lit = true; this.goldDone = true;
        this.game.fx?.burst?.('confetti', at, this.pal.gold);
        this.makeAce(up);
      } else this.game.fx?.say?.('The gold one needs two bounces!', up);
      this.summary(); return;
    }
    if (T.lit) { this.game.fx?.say?.('Already lit', up); this.summary(); return; }
    T.lit = true; this.hits++;
    const pts = PTS[Math.min(2, b.path.bounces)];
    this.award(pts, b.path.bounces ? `${b.path.bounces} bounce${b.path.bounces > 1 ? 's' : ''}!` : '', up);
    if (this.tg.every(t => t.gold || t.lit)) this.award(ALL, 'every target!', up.clone().add(new V3(0, 0.2, 0)));
    this.game.audio?.play('ding', { pos: at, strength: 0.5 });
    this.game.fx?.burst?.('sparkle', at, this.pal.accent, 0.7);
    this.summary();
  }
  summary() { this.detail = `${this.hits} target${this.hits === 1 ? '' : 's'} lit${this.goldDone ? ', GOLD!' : ''}, ${this.shots} bolt${this.shots === 1 ? '' : 's'}`; }
  synth(kind, pos) {
    const a = this.game.audio;
    if (!(a?._tone && a.ctx?.state === 'running')) { a?.play?.('skip', { pos, strength: 0.7 }); return; }
    if (a.voices > a.maxVoices) return;
    const o = a._out(pos, 1), t = a.ctx.currentTime + 0.005;
    a._tone(o, 1500, t, 0.18, { type: 'triangle', vol: 0.06, f2: 300 });
  }

  // where the bolt is, the lit targets, the guide line (first shot only)
  show() {
    const m = new THREE.Matrix4(), sc = new V3(), q = new Q();
    this.tg.forEach((t, i) => {
      const k = t.lit ? t.r * 1.05 : 0.0001;
      m.compose(t.p.clone().add(new V3(0, 0, 0.016)), q.identity(), sc.set(k, k, k));
      this.glows.setMatrixAt(i, m);
      this.glows.setColorAt(i, new THREE.Color(t.gold ? this.pal.gold : this.pal.bulb2));
    });
    this.glows.instanceMatrix.needsUpdate = true; if (this.glows.instanceColor) this.glows.instanceColor.needsUpdate = true;
    let nb = 0;
    if (this.bolt) for (let j = 0; j < 6; j++) {
      const at = pointAt(this.bolt.path.pts, this.bolt.s - j * 0.05);
      const k = 1 - j * 0.15;
      m.compose(at, q.identity(), sc.set(k, k, k)); this.boltM.setMatrixAt(nb++, m);
    }
    this.boltM.count = nb; this.boltM.instanceMatrix.needsUpdate = true;
    let nd = 0;
    const g = this.gun;
    if (this.state === 'play' && this.shots === 0 && !this.bolt && g.state === 'held') {
      const mz = this.muzzle(), path = this.trace(mz.p, mz.d, 1, 7);
      const pts = path.pts.slice(0, 3);
      let total = 0; for (let i = 1; i < pts.length; i++) total += pts[i].distanceTo(pts[i - 1]);
      for (let s = 0.15; s < total && nd < 60; s += 0.12) { m.compose(pointAt(pts, s), q.identity(), sc.set(1, 1, 1)); this.dots.setMatrixAt(nd++, m); }
    }
    this.dots.count = nd; this.dots.instanceMatrix.needsUpdate = true;
  }
  afterPhysics() {
    super.afterPhysics();
    const g = this.gun;
    if (g.state === 'held' && this.kick > 0) g.obj.quaternion.multiply(new Q().setFromAxisAngle(AX, 0.15 * this.kick * this.kick));
  }
  finish() {
    const g = this.gun;
    if (g.hand) { g.hand.held = null; g.hand.holdBtn = null; }
    this.toTray(g); this.bolt = null;
    super.finish();
  }
  aimTargets() { return this.tg.filter(t => !t.lit).map(t => this.kit.toWorld(t.p)); }

  // ------------------------------------------------------------------ a scripted shooter
  // Works out a shot for a target the way a player reasons it: straight at it, or at its reflection in one plate, or in
  // two. Practised players go for the gold and the banks; kids mostly take what they can see. Aim error by skill (a bank
  // shot's long path spreads it further, as it does for a person).
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.goldDone && this.shots < SHOTS;
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    const sx = this.side || 1, gs = sx === -1 ? 'left' : 'right';
    const P = { aim: bySkill(skill, [0.04, 0.02, 0.0105]), banks: bySkill(skill, [0.15, 0.7, 1]), gold: bySkill(skill, [0.15, 1.6, 2]), settle: bySkill(skill, [0.9, 0.7, 0.55]) };
    let goldTries = Math.floor(P.gold) + (rnd() < P.gold % 1 ? 1 : 0);
    const tries = new Map(), usesBanks = new Map();
    const handAt = this.kit.toWorld([sx * 0.1, 1.38, this.line - 0.36]);
    await d.grab(gs, this.gun, handAt);
    while (alive()) {
      const from = this.kit.toLocal(MUZZLE.clone().applyQuaternion(this.gun.to.q).add(handAt));
      const plans = this.plans(from);
      const goldP = plans.find(x => x.T.gold && x.b >= 2);
      let pick = null;
      if (goldP && goldTries > 0) { pick = goldP; goldTries--; }
      else {
        // each bank target: will they try it at all (decided once); a target already missed twice drops down the list
        const ok = plans.filter(x => !x.T.gold && !x.T.lit && (x.b === 0 || (usesBanks.has(x.T) ? usesBanks.get(x.T) : usesBanks.set(x.T, rnd() < P.banks).get(x.T))));
        const val = x => PTS[Math.min(2, x.b)] * skill - x.b * (1 - skill) * 6 - (tries.get(x.T) || 0) * 9;
        ok.sort((a, b) => val(b) - val(a));
        pick = ok[0] || plans.find(x => !x.T.lit) || null;
      }
      if (!pick) break;
      // the muzzle sits ahead of the hand, so it moves as the pistol turns: settle the aim from where it will be
      let dirL = pick.d.clone();
      for (let k = 0; k < 3; k++) {
        const fromK = this.kit.toLocal(MUZZLE.clone().applyQuaternion(lookQ(dirL.clone().applyQuaternion(this.rootQ))).add(handAt));
        const again = this.plans(fromK, pick.T).find(x => x.b === pick.b) || this.plans(fromK, pick.T)[0];
        if (!again) break;
        dirL = again.d.clone();
      }
      const dir = this.windowMid(this.kit.toLocal(MUZZLE.clone().applyQuaternion(lookQ(dirL.clone().applyQuaternion(this.rootQ))).add(handAt)), dirL, pick.T, skill);
      tries.set(pick.T, (tries.get(pick.T) || 0) + 1);
      const e = P.aim * (1 + pick.b * 0.25);
      dir.applyAxisAngle(AY, g() * e);
      dir.applyAxisAngle(new V3().crossVectors(dir, AY).normalize(), g() * e);
      const q = lookQ(dir.applyQuaternion(this.rootQ));
      await d.move(gs, handAt, 0.25, q);
      await d.wait(gs, P.settle * (0.8 + 0.4 * rnd()));
      await d.set(gs, 'trigger', 1); await d.wait(gs, 2 / 72); await d.set(gs, 'trigger', 0);
      let w = 0; while (this.bolt && w < 4) { await d.wait(gs, 0.05); w += 0.05; }
      await d.wait(gs, 0.2);
    }
    await d.set(gs, 'grip', 0);
  }
  // a practised player aims at the middle of the open window onto a target (not at the target's centre, which a pillar
  // edge may half hide); a beginner aims at the target itself
  windowMid(from, d, T, skill) {
    if (skill < 0.5) return d;
    const sum = new V3(); let n = 0;
    for (let a = -2; a <= 2; a += 0.25) for (let b = -2; b <= 2; b += 0.25) {
      const dd = d.clone().applyAxisAngle(AY, a * Math.PI / 180);
      dd.applyAxisAngle(new V3().crossVectors(dd, AY).normalize(), b * Math.PI / 180);
      if (this.trace(from, dd).hit === T) { sum.add(dd); n++; }
    }
    return n ? sum.normalize() : d;
  }
  // every way this booth's geometry offers to each target: direct, off one plate, off two (by the mirror-image trick),
  // checked with the real path. [{ T, d (booth-local direction), b (bounces) }]
  plans(from, only = null) {
    const out = [];
    const mirror = (pt, P) => pt.clone().sub(P.n.clone().multiplyScalar(2 * pt.clone().sub(P.c).dot(P.n)));
    for (const T of this.tg) {
      if (only && T !== only) continue;
      const tries = [[T.p, 0]];
      for (const A of this.plates) {
        tries.push([mirror(T.p, A), 1]);
        for (const B of this.plates) if (B !== A) tries.push([mirror(mirror(T.p, B), A), 2]);
      }
      for (const [img, b] of tries) {
        const d = img.clone().sub(from).normalize(), r = this.trace(from, d);
        if (r.hit === T && r.bounces === b) { out.push({ T, d, b }); break; }
      }
    }
    return out;
  }
}

// a ray from p along unit d: distance to an axis-aligned box (entering it), or null
function rayBox(p, d, min, max) {
  let t0 = -Infinity, t1 = Infinity;
  for (const a of ['x', 'y', 'z']) {
    if (Math.abs(d[a]) < 1e-9) { if (p[a] < min[a] || p[a] > max[a]) return null; continue; }
    let u = (min[a] - p[a]) / d[a], v = (max[a] - p[a]) / d[a];
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v);
    if (t0 > t1) return null;
  }
  return t0 > 0 ? t0 : null;
}
// how far until a ray from inside the gallery leaves it (walls, floor, ceiling)
function rayRoomExit(p, d) {
  let t = Infinity;
  if (d.x > 1e-9) t = Math.min(t, (ROOM.x - p.x) / d.x); else if (d.x < -1e-9) t = Math.min(t, (-ROOM.x - p.x) / d.x);
  if (d.y > 1e-9) t = Math.min(t, (ROOM.y1 - p.y) / d.y); else if (d.y < -1e-9) t = Math.min(t, (ROOM.y0 - p.y) / d.y);
  if (d.z > 1e-9) t = Math.min(t, (ROOM.z1 - p.z) / d.z); else if (d.z < -1e-9) t = Math.min(t, (ROOM.z0 - p.z) / d.z);
  return Math.max(0, t);
}
// the point a distance s along a polyline
function pointAt(pts, s) {
  if (s <= 0) return pts[0].clone();
  for (let i = 1; i < pts.length; i++) { const L = pts[i].distanceTo(pts[i - 1]); if (s <= L) return pts[i - 1].clone().lerp(pts[i], s / L); s -= L; }
  return pts[pts.length - 1].clone();
}

// TESLA TOWER: a chrome lightning wand and a little Art Deco Tesla coil right in front of you, a field of glass bulbs on
// stepped Deco posts behind it. Hold the wand's tip to the coil's crown and squeeze the trigger: a crackling arc jumps
// between them and the coil's rings light up one by one as the charge builds. Then lift the wand, point at a bulb and
// let go of the trigger: the bolt strikes the bulb nearest your aim and chains on, bulb to nearest bulb, until its
// charge runs out. Every bulb it touches lights up for good.
// The charge: six rings light up the coil, one about every third of a second. The sixth ring is just enough to run the
// whole field from the gold bulb; a moment later the rings turn red, and a moment after that the charge bursts and
// fizzles away (that discharge is gone). So let go between the sixth ring and the red: about a fifth of a second. Away from the coil the
// charge holds, but it leaks slowly, so aim without dawdling. Each jump costs charge by its length, and the chain always
// takes the nearest bulb it hasn't touched yet, so where you strike first decides the path. A full charge into the GOLD
// bulb runs through the whole field; strike the middle and the chain runs off one way and leaves the rest dark.
// Real-life trick (a Tesla coil, a plasma globe): the spark takes the shortest path to the next conductor. Read the
// field like a chain of stepping stones and start at the end of it.
// Points: every discharge pays 6 for each bulb in its chain, +3 for a chain through the whole field (three discharges a
// turn; a fizzle pays nothing). Bulbs stay lit, so you can see where you've been. Capped at 99.
// ACE: light every bulb with your first discharge (a fizzle counts as one). A whole field later still pays its bulbs.
// Layouts: 0 Bulb Row (eight bulbs in a gentle arc), 1 Skyline (bulbs on the tops of stepped Deco towers, near and far,
// high and low), 2 Twin Spires (two spires of bulbs; the long jump between them eats charge).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.3;                                   // every line stands here: the coil has to be in reach
const COIL = new V3(0, 1.02, STAND - 0.55);          // the coil's crown (booth-local)
const TIP = new V3(0, 0, -0.34);                     // the wand's tip, in its own frame
const CHARGE_R = 0.17, FULL = 2.2, LEAK = 0.03, NEED = 0.12;   // reach to charge, s from empty to the burst point, leak /s, least to fire
const RING0 = 0.155, RING = 0.153, WARN = 0.97, BURST = 1.02;   // ring i lights at RING0 + i * RING (the sixth at 0.92); red from WARN; past BURST it fizzles
const AIM_ANG = 3.5 * Math.PI / 180;                   // a bulb this close to your aim takes the first strike
const PER = 6, ALL = 3, SHOTS = 3;
const MARGIN = 1 / 0.92;                             // the sixth ring (0.92) is just enough for the gold bulb's whole chain
const AY = new V3(0, 1, 0);
const aimRel = (game, h, out = new Q()) => game.input.mode === 'xr' && h?.connected ? out.copy(h.quat).invert().multiply(h.aimQuat).normalize() : out.identity();
const lookQ = dir => { const z = dir.clone().normalize().negate(); let x = new V3().crossVectors(AY, z); if (x.lengthSq() < 1e-8) x.set(1, 0, 0); x.normalize(); return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V3().crossVectors(z, x), z)); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// bulbs: [x, y, z] (the globe's centre), the first one is gold
const LAYOUTS = [
  { name: 'Bulb Row', bulbs: [[-1.12, 1.5, -2.3], [-0.8, 1.56, -2.43], [-0.48, 1.6, -2.5], [-0.16, 1.62, -2.55], [0.15, 1.62, -2.55], [0.47, 1.6, -2.5], [0.79, 1.56, -2.43], [1.1, 1.5, -2.32]] },
  { name: 'Skyline', bulbs: [[-1.0, 1.3, -2.1], [-0.72, 1.7, -2.45], [-0.36, 1.45, -2.3], [-0.05, 1.95, -2.75], [0.3, 1.55, -2.45], [0.6, 2.05, -2.95], [0.95, 1.6, -2.55], [1.15, 2.2, -3.2]] },
  { name: 'Twin Spires', bulbs: [[-0.5, 1.25, -2.4], [-0.42, 1.6, -2.45], [-0.5, 1.95, -2.5], [-0.42, 2.3, -2.55], [0.5, 2.3, -2.95], [0.42, 1.95, -2.9], [0.5, 1.6, -2.85], [0.42, 1.25, -2.8]] },
];

export default class TeslaTower extends Booth {
  static info = {
    id: 'tesla', name: 'Tesla Tower', icon: 'star',
    how: 'Charge the wand at the coil (trigger), aim at a bulb, let go. Not past full!', ace: 'Light every bulb with your first discharge',
    tip: 'Hold the wand tip to the coil and squeeze. When all six rings glow, lift it, aim, and let go of the trigger.',
    items: 1, shell: { w: 3.0, d: 3.6, counter: false }, wrap: 1.2, tray: 'side',
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.bulbs = L.bulbs.map(([x, y, z], i) => ({ i, p: new V3(x, y, z), gold: i === 0, lit: false, flash: 0 }));
    // the gold bulb's chain sets what a full charge is worth
    const ch = this.chain(0, Infinity, 9);
    this.jmax = Math.max(...ch.jumps) + 0.06;
    this.emax = ch.len * MARGIN;
    // a stage of red sandstone with a gold inlay, the coil on a stepped plinth in front of you
    k.box(2.9, 0.02, 3.0, [0, 0.11, -1.75], p.sand ?? p.floor, { shade: 0 });
    for (let i = 0; i < 3; i++) k.box(0.5 - i * 0.12, 0.08, 0.5 - i * 0.12, [COIL.x, 0.16 + i * 0.08, COIL.z], i % 2 ? p.gold : p.trim, { collide: i === 0, mat: 'wood' });
    k.cyl(0.07, 0.09, COIL.y - 0.5, [COIL.x, (COIL.y + 0.3) / 2 - 0.08, COIL.z], p.white, { seg: 16, collide: true, mat: 'metal' });
    for (let i = 0; i < 14; i++) k.torus(0.078, 0.006, [COIL.x, 0.48 + i * 0.028, COIL.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, tseg: 4 });
    k.torus(0.1, 0.03, [COIL.x, COIL.y - 0.04, COIL.z], p.white, { rot: [Math.PI / 2, 0, 0], seg: 24 });
    k.sphere(0.045, [COIL.x, COIL.y, COIL.z], p.metal, { seg: 14 });
    // the charge meter: six rings up the coil, lit as it charges
    this.ringMats = [...Array(6)].map(() => new THREE.MeshBasicMaterial({ color: p.dark }));
    this.ringMats.forEach((m, i) => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.009, 6, 20), m); r.rotation.x = Math.PI / 2; r.position.set(COIL.x, 0.55 + i * 0.065, COIL.z); this.root.add(r); });
    // the bulbs: stepped Deco posts (static) and glass globes (one instanced mesh, lit or not)
    for (const b of this.bulbs) {
      const x = b.p.x, z = b.p.z, top = b.p.y - 0.09;
      k.box(0.22, 0.1, 0.22, [x, 0.16, z], p.trim, {});
      k.box(0.16, 0.06, 0.16, [x, 0.24, z], p.gold, {});
      k.cyl(0.022, 0.03, top - 0.27, [x, (top + 0.27) / 2, z], p.white, { seg: 8 });
      for (let j = 0; j < 3; j++) k.cyl(0.05 - j * 0.012, 0.05 - j * 0.012, 0.025, [x, top - 0.012 - j * 0.025, z], j % 2 ? p.gold : p.metal, { seg: 12 });
      if (b.gold) k.torus(0.075, 0.008, [x, top + 0.004, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, glow: true });
    }
    this.globes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.065, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }), this.bulbs.length);
    this.globes.frustumCulled = false; this.root.add(this.globes);
    const m = new THREE.Matrix4();
    this.bulbs.forEach((b, i) => { m.makeTranslation(b.p.x, b.p.y, b.p.z); this.globes.setMatrixAt(i, m); });
    this.cOff = new THREE.Color(p.glass).multiplyScalar(0.8); this.cOn = new THREE.Color(p.bulb2); this.cGold = new THREE.Color(p.gold);
    // lightning: thin glowing segments (the charging arc, and the bolt's chain for a moment after a discharge)
    this.zap = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: p.bulb2, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), 96);
    this.zap.frustumCulled = false; this.zap.count = 0; this.root.add(this.zap);
    this.bolt = null;
  }

  // The chain from bulb `start` with energy E: nearest untouched bulb each time, a jump no longer than the reach or the
  // energy left. Returns the bulbs in order, the jumps' lengths and the energy used.
  chain(start, E, jmax = this.jmax) {
    const seen = new Set([start]), order = [start], jumps = [];
    let cur = start, left = E, len = 0;
    for (;;) {
      let best = -1, bd = Infinity;
      for (const b of this.bulbs) if (!seen.has(b.i)) { const d = b.p.distanceTo(this.bulbs[cur].p); if (d < bd) { bd = d; best = b.i; } }
      if (best < 0 || bd > jmax || bd > left) break;
      seen.add(best); order.push(best); jumps.push(bd); left -= bd; len += bd; cur = best;
    }
    return { order, jumps, len };
  }

  // ------------------------------------------------------------------ the wand
  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.016, 0.018, 0.13, 12), color: p.trim, pos: [0, 0, 0.02], rot: [Math.PI / 2, 0, 0] },
      ...[0.075, -0.045].map(z => ({ geom: new THREE.CylinderGeometry(0.021, 0.021, 0.014, 12), color: p.gold, pos: [0, 0, z], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.CylinderGeometry(0.008, 0.012, 0.25, 10), color: p.white, pos: [0, 0, -0.17], rot: [Math.PI / 2, 0, 0] },
      ...[0.1, 0.16, 0.22].map((z, i) => ({ geom: new THREE.TorusGeometry(0.016 - i * 0.002, 0.003, 4, 12), color: p.gold, pos: [0, 0, -z] })),
      { geom: new THREE.SphereGeometry(0.02, 10, 8), color: p.metal, pos: [0, 0, -0.32] },
      { geom: new THREE.BoxGeometry(0.008, 0.03, 0.012), color: p.dark, pos: [0, -0.02, -0.025] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, 0.5], [{ type: 'capsule', r: 0.02, hh: 0.15, pos: new V3(0, 0, -0.12), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }], { mat: 'metal', mass: 0.3 });
    const w = this.item(t, { kind: 'wand', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.1 });
    this.tipMat = new THREE.MeshBasicMaterial({ color: p.bulb2, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    this.tipGlow = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), this.tipMat);
    this.tipGlow.position.copy(TIP); t.mesh.add(this.tipGlow);
    this.wand = w;
    return w;
  }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.04; return v; }
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }
  tipWorld() { return TIP.clone().applyQuaternion(this.wand.to.q).add(this.wand.to.p); }
  coilWorld() { return this.kit.toWorld(COIL); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.charge = 0; this.overT = 0; this.charging = false; this.lock = false; this.shots = 0; this.litN = 0; this.heldT = 0;
    this.bolt = null; this.done1 = false; this.best = 0; this.chains = []; this.ending = false;
    for (const b of this.bulbs) { b.lit = false; b.flash = 0; }
    this.detail = '';
    this.show(0);
  }
  busy() { return false; }

  // ------------------------------------------------------------------ per frame: charging, releasing, drawing
  _hands(now) { this._aimHold(); super._hands(now); this._aimHold(); }
  _aimHold() { const w = this.wand; if (w?.hand && (w.state === 'held' || w.state === 'fetch')) aimRel(this.game, w.hand, w.holdQuat); }
  tick(dt) {
    const w = this.wand, h = w.hand, play = this.state === 'play' && this.shots < SHOTS && !this.done1;
    if (w.state === 'held' && h) {
      if (h.holdBtn === 'trigger') h.holdBtn = 'grip';
      this.heldT += dt;
      const near = this.tipWorld().distanceTo(this.coilWorld()) < CHARGE_R;
      if (!h.triggerOn) this.lock = false;            // after a fizzle, let go of the trigger before charging again
      const squeeze = h.triggerOn && this.heldT > 0.15 && !this.lock;
      this.charging = play && squeeze && near;
      if (this.charging) {
        const c0 = this.charge;
        this.charge += dt / FULL;
        this.overT = this.charge >= WARN ? this.overT + dt : 0;
        if (this.charge > BURST) this.fizzle(h);
        else if (this.overT > 0) { if (Math.floor(this.overT * 30) !== Math.floor((this.overT - dt) * 30)) h.pulse(0.6, 15); }
        else if (Math.floor((this.charge - RING0) / RING) !== Math.floor((c0 - RING0) / RING) && this.charge >= RING0) { h.pulse(0.3, 20); this.game.audio?.play('tick', { pos: this.coilWorld(), strength: 0.4 }); }
        else if (Math.random() < dt * 20) h.pulse(0.08 + 0.15 * this.charge, 8);
      } else if (this.charge > 0) {
        if (!squeeze) { if (h.up('trigger') && play) this.discharge(h); else this.charge = 0; }
        else this.charge = Math.max(0, this.charge - LEAK * dt);
        this.overT = 0;
      }
    } else { this.heldT = 0; this.charging = false; this.charge = 0; this.overT = 0; }
    if (this.bolt) { this.bolt.t -= dt; if (this.bolt.t <= 0) this.bolt = null; }
    for (const b of this.bulbs) b.flash = Math.max(0, b.flash - dt * 2);
    if (this.state === 'play' && (this.shots >= SHOTS || this.done1) && !this.cleared && !this.ending) { this.ending = true; this.later(0.9, () => { this.ending = false; this.clear(); }); }
    this.show(dt);
  }
  idleTick(dt) { if (this.bolt) { this.bolt.t -= dt; if (this.bolt.t <= 0) this.bolt = null; } this.show(dt); }

  fizzle(h) {
    this.shots++; this.charge = 0; this.overT = 0; this.charging = false; this.lock = true;
    this.log.push({ ev: 'fizzle', t: this.turnTime });
    this.game.audio?.play('whoosh', { pos: this.coilWorld(), strength: 0.7 });
    this.game.audio?.play('nope', { pos: this.coilWorld() });
    this.game.fx?.burst?.('sparkle', this.coilWorld(), this.pal.red, 0.6);
    this.game.fx?.say?.('Overcharged! It fizzled.', this.coilWorld().add(new V3(0, 0.35, 0)));
    h.pulse(0.7, 120);
    this.summary();
  }
  // let go of the trigger away from the coil: the bolt strikes the bulb nearest your aim and chains on
  discharge(h) {
    const c = this.charge;
    this.charge = 0; this.overT = 0;
    if (c < NEED) return;
    this.shots++;
    const tip = this.tipWorld(), dir = new V3(0, 0, -1).applyQuaternion(this.wand.to.q);
    const tipL = this.kit.toLocal(tip), dirL = dir.clone().applyQuaternion(this.invQ);
    let first = -1, ba = AIM_ANG;
    for (const b of this.bulbs) { const a = b.p.clone().sub(tipL).angleTo(dirL); if (a < ba) { ba = a; first = b.i; } }
    this.log.push({ ev: 'zap', t: this.turnTime, charge: +c.toFixed(2), first });
    h.pulse(0.9, 90);
    this.game.audio?.play('thunk', { pos: tip, strength: 0.8 });
    if (first < 0) {
      this.bolt = { t: 0.35, pts: [tipL, tipL.clone().addScaledVector(dirL, 2.5)] };
      this.game.fx?.say?.('The bolt flew off into the sky', tip.clone().add(dir.clone().multiplyScalar(1.2)));
      this.summary();
      return;
    }
    const ch = this.chain(first, c * this.emax);
    this.bolt = { t: 0.55, pts: [tipL, ...ch.order.map(i => this.bulbs[i].p)] };
    ch.order.forEach((i, n) => {
      const b = this.bulbs[i];
      b.flash = 1; b.lit = true;
      this.later(n * 0.06, () => this.game.audio?.play('ding', { pos: this.kit.toWorld(b.p), strength: 0.4 }));
    });
    const len = ch.order.length;
    this.best = Math.max(this.best, len);
    this.chains.push(len);
    this.litN = this.bulbs.filter(b => b.lit).length;
    const mid = this.kit.toWorld(this.bulbs[ch.order[ch.order.length >> 1]].p).add(new V3(0, 0.3, 0));
    if (ch.order.length === this.bulbs.length && this.shots === 1) {
      this.done1 = true;
      this.game.fx?.burst?.('confetti', mid, this.pal.gold);
      this.makeAce(mid);
    } else {
      this.award(PER * len + (len === this.bulbs.length ? ALL : 0), len === this.bulbs.length ? 'the whole field!' : `chain of ${len}`, mid);
    }
    this.summary();
  }
  summary() { this.detail = this.chains.length ? `chains ${this.chains.join(', ')}` : 'no bulbs lit'; }

  show() {
    const p = this.pal, c = this.charge, over = this.overT > 0;
    this.ringMats.forEach((m, i) => m.color.set(over ? p.red : c >= RING0 + i * RING - 1e-6 ? (i < 5 ? p.accent : p.gold) : p.dark));
    this.tipMat.opacity = Math.min(0.9, c * 0.9);
    const col = new THREE.Color();
    this.bulbs.forEach((b, i) => {
      col.copy(b.lit ? (b.gold ? this.cGold : this.cOn) : this.cOff);
      if (b.flash > 0) col.lerp(new THREE.Color(0xffffff), b.flash * 0.6);
      this.globes.setColorAt(i, col);
    });
    if (this.globes.instanceColor) this.globes.instanceColor.needsUpdate = true;
    // lightning: the charging arc from the tip to the crown, or the bolt's path
    let n = 0;
    const m = new THREE.Matrix4(), t = this.game.phys.time;
    const seg = (a, b, w) => {
      if (n >= 96) return;
      const d = b.clone().sub(a), L = d.length();
      if (L < 1e-4) return;
      m.compose(a.clone().add(b).multiplyScalar(0.5), new Q().setFromUnitVectors(new V3(0, 0, 1), d.normalize()), new V3(w, w, L));
      this.zap.setMatrixAt(n++, m);
    };
    const jag = (a, b, k, w, seed) => {
      const pts = [a];
      const d = b.clone().sub(a), side = new V3().crossVectors(d, AY).normalize(), up = new V3().crossVectors(side, d).normalize();
      for (let j = 1; j < k; j++) {
        const f = j / k, amp = d.length() * 0.08;
        pts.push(a.clone().addScaledVector(d, f).addScaledVector(side, Math.sin(t * 37 + j * 2.1 + seed) * amp).addScaledVector(up, Math.sin(t * 29 + j * 1.3 + seed * 2) * amp));
      }
      pts.push(b);
      for (let j = 0; j < pts.length - 1; j++) seg(pts[j], pts[j + 1], w);
    };
    if (this.charging && this.wand.state === 'held') jag(this.kit.toLocal(this.tipWorld()), COIL.clone(), 5, 0.006, 1);
    if (this.bolt) for (let j = 0; j < this.bolt.pts.length - 1; j++) jag(this.bolt.pts[j], this.bolt.pts[j + 1], 4, 0.01, j * 3.7);
    this.zap.count = n; this.zap.instanceMatrix.needsUpdate = true;
  }
  finish() {
    const w = this.wand;
    if (w.hand) { w.hand.held = null; w.hand.holdBtn = null; }
    this.toTray(w); this.charge = 0; this.charging = false;
    super.finish();
  }
  aimTargets() { return this.bulbs.filter(b => !b.lit).map(b => this.kit.toWorld(b.p)); }

  // ------------------------------------------------------------------ a scripted player
  // Takes the wand, puts the tip on the crown and squeezes, watches the rings and pulls away when it judges the charge
  // full (practised players a moment after the last ring, kids whenever), aims at a bulb (practised: the gold one; kids:
  // any) with an aim error, and lets go.
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && this.shots < SHOTS && !this.done1;
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    const sx = this.side || 1, side = sx === -1 ? 'left' : 'right';
    const P = { aim: bySkill(skill, [0.16, 0.09, 0.04]), react: bySkill(skill, [-0.08, 0.1, 0.1]), reactSd: bySkill(skill, [0.3, 0.17, 0.08]),
      gold: bySkill(skill, [0.15, 0.7, 1]), early: bySkill(skill, [0.35, 0.1, 0.02]), settle: bySkill(skill, [1.0, 0.7, 0.45]) };
    const aimAt = this.kit.toWorld([sx * 0.1, 1.45, STAND - 0.3]);
    await d.grab(side, this.wand, aimAt);
    const h = d.hand(side);
    while (alive()) {
      // tip to the crown: the wand points down and forward onto it
      const dq = this.rootQ.clone().multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), -0.9));
      const tipOff = TIP.clone().applyQuaternion(dq);
      await d.move(side, this.coilWorld().sub(tipOff).add(new V3(0, 0.02, 0)), 0.45, dq);
      await d.set(side, 'trigger', 1);
      // when to pull away: after the last ring (plus a reaction), or (now and then) too early
      const early = rnd() < P.early, react = P.react + g() * P.reactSd;   // let go this long after the sixth ring (they feel the rhythm)
      const stopAt = early ? 0.3 + rnd() * 0.5 : RING0 + 5 * RING;
      let t = 0; const n0 = this.shots;
      while (alive() && t < 6 && this.shots === n0) {
        if (this.charge >= stopAt + (early ? 0 : react / FULL) || this.charge <= 0) break;
        await d.wait(side, 1 / 72); t += 1 / 72;
      }
      if (!alive() || this.charge <= 0 || this.shots !== n0) { await d.set(side, 'trigger', 0); await d.wait(side, 0.3); continue; }
      // lift the tip straight off the crown (a quick flick up and back)
      await d.custom(side, (hh, tt, dt) => { hh.pos.y += 1.6 * dt; hh.pos.z += 0.6 * dt; hh.aimPos.copy(hh.pos); return tt >= 0.12; });
      // aim: the gold bulb if it's worth it, else a dark bulb (kids: any bulb)
      const dark = this.bulbs.filter(b => !b.lit);
      let tgt = rnd() < P.gold ? this.bulbs[0] : (skill < 0.4 ? this.bulbs[Math.floor(rnd() * this.bulbs.length)] : (dark[Math.floor(rnd() * dark.length)] || this.bulbs[0]));
      if (skill >= 0.4 && this.bulbs[0].lit && dark.length) tgt = this.endOf(dark) || tgt;
      const err = new V3(g(), g(), 0).multiplyScalar(P.aim * tgt.p.distanceTo(new V3(0, 1.45, STAND)) / 2.8);
      const goal = this.kit.toWorld(tgt.p.clone().add(err));
      const tipNow = () => this.tipWorld();
      let q = lookQ(goal.clone().sub(aimAt));
      await d.move(side, aimAt, 0.35, q);
      await d.custom(side, (hh, tt) => { q = lookQ(goal.clone().sub(tipNow())); hh.quat.copy(q); hh.aimQuat.copy(q); return tt >= P.settle * (0.8 + 0.4 * rnd()); });
      await d.set(side, 'trigger', 0);
      await d.wait(side, 0.6);
      void h;
    }
    await d.set(side, 'grip', 0);
  }
  // a dark bulb at the end of a dark run (fewest dark neighbours within a jump): where a practised player starts again
  endOf(dark) {
    let best = null, bn = 99;
    for (const b of dark) { const n = dark.filter(o => o !== b && o.p.distanceTo(b.p) <= this.jmax).length; if (n < bn) { bn = n; best = b; } }
    return best;
  }
}

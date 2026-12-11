// PIZZA TWIRL: a ball of dough on a floured marble counter, a gold size ring painted round it. Make fists (or just hold
// your controllers flat) and slide them under the dough to pick it up; then toss it straight up with a twist of both
// wrists so it spins, and catch it on the backs of your fists. Each good spinning toss stretches it wider. A wobbly toss
// (fists tipped, or flung forward or sideways) or a wild spin tears it. Stretch it to the ring in seven or eight tosses.
// Real-life trick (pizzaioli in Naples): the spin does the stretching, not the height. Keep the fists level and close,
// throw straight up only a little higher than your head, and twist from the elbows so the disc stays flat; catch it on
// the backs of your hands, never on your fingertips.
// Here: the dough leaves your fists when they slow down faster than it falls (just like real tossing). Its spin is how
// fast your fists turned about the vertical at that moment. A caught toss stretches the dough by up to one step: full
// when the spin is in the layout's sweet spot (the whirl on the ring shows it), less as it gets slower or faster, and
// less for a catch off-centre or on one fist (on Two Fists). A toss that tips more than about 25 degrees, drifts
// sideways, or spins too fast tears the dough: that toss stretches nothing and the patched dough shrinks back a step.
// Dough that lands on the counter just stops there (the toss is used).
// Points: 99 x (how far you stretched it from the ball to the ring)^1.45: the last stretches count the most.
// ACE: the full size (the ring), with no tear.
// Layouts: Neapolitan (the classic), Two Fists (a bigger pizza; a catch on one fist only stretches half), Thin Crust
// (the biggest pizza, a faster sweet spot and a narrower one, and it tears more easily).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { Booth } from './base.js';
import { palazzi, lagoon, lantern, mask, mix, tint, terracotta, gild } from './titan-deco.js';

const STAND = 0.35, G = 9.81;
const REST = new V3(0, 0.93, STAND - 0.48);            // where the dough lies on the counter
const LAYOUTS = [
  { name: 'Neapolitan', r0: 0.075, goal: 0.17, tosses: 7, steps: 4.85, w0: 8, band: 3.5, wMax: 17, tear: 0.5, two: false },
  { name: 'Two Fists', r0: 0.075, goal: 0.2, tosses: 8, steps: 5.45, w0: 8.5, band: 3.5, wMax: 17, tear: 0.5, two: true },
  { name: 'Thin Crust', r0: 0.075, goal: 0.22, tosses: 8, steps: 5.2, w0: 11, band: 3, wMax: 18, tear: 0.42, two: false },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted pizzaioli: spin error (fraction of the sweet spot), fist tilt (rad), sideways drift (fraction of the up speed),
// catch place error (m), toss height (m), how often they catch on one fist
const BOT = { wErr: [0.26, 0.15, 0.085], tilt: [0.14, 0.1, 0.055], drift: [0.1, 0.07, 0.035], catchErr: [0.05, 0.04, 0.02], high: [0.3, 0.38, 0.42], one: [0.5, 0.15, 0.03] };

export default class PizzaTwirl extends Booth {
  static info = {
    id: 'pizza', name: 'Pizza Twirl', icon: 'pizza',
    how: 'Slide your fists under the dough, toss it up with a twist so it spins, catch it on your fists. Stretch it to the ring!', ace: 'The full size, no tear',
    items: 1, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.3,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  init() { super.init(); for (const it of this.items) it.dispose?.(); this.items.length = 0; return this; }
  makeItem() { return { rest() { }, dispose() { } }; }
  _buildTray() { return new THREE.Group(); }

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.invQ = this.kit.quatWorld([0, 0, 0]).invert();
    // the marble counter on terracotta legs, a dusting of flour, the size ring; a brick oven glowing behind
    const cz = REST.z - 0.05;
    k.box(0.8, 0.05, 0.6, [0, REST.y - 0.025, cz], p.white, { collide: true, mat: 'board' });
    k.box(0.82, 0.02, 0.62, [0, REST.y - 0.06, cz], p.gold, {});
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(0.03, 0.04, REST.y - 0.07, [sx * 0.35, (REST.y - 0.07) / 2, cz + sz * 0.25], p.deck, { seg: 8 });
    k.cyl(0.26, 0.26, 0.003, [REST.x, REST.y + 0.001, REST.z], p.cream, { seg: 28, ground: false });
    k.torus(L.goal, 0.007, [REST.x, REST.y + 0.004, REST.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 40 });
    const oz = STAND - 1.45;
    k.box(1.2, 0.9, 0.7, [0, 0.45, oz], p.red, { shade: 0.3 });
    k.sphere(0.6, [0, 0.9, oz], p.red, { seg: 18 });
    k.cyl(0.22, 0.24, 0.02, [0, 0.72, oz + 0.351], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 18 });
    k.sphere(0.16, [0, 0.72, oz + 0.25], p.bulb, { glow: true, seg: 12 });
    k.cyl(0.08, 0.1, 0.7, [0.25, 1.6, oz - 0.1], p.stone || p.metal, { seg: 10 });
    for (const s of [-1, 1]) { k.cyl(0.02, 0.02, 1.8, [s * 0.75, 0.9, oz + 0.4], p.post, { seg: 8 }); k.sphere(0.07, [s * 0.75, 1.85, oz + 0.4], p.bulb2, { glow: true, seg: 10 }); }
    // the dough (a soft flattened disc) and a whirl ring that flashes on a sweet-spot toss
    this.dough = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 12), this.game.material(0xf3e3c4, 'matte'));
    this.rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 6, 28).rotateX(Math.PI / 2), this.game.material(0xe6cfa2, 'matte'));
    this.dough.add(this.rim);
    this.root.add(this.dough);
    this.whirl = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 6, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: p.gold, transparent: true, opacity: 0 }));
    this.whirl.position.copy(REST).setY(REST.y + 0.006); this.root.add(this.whirl);
    this.prev = [null, null]; this.prevQ = [null, null];
    this.dress();
  }

  // round six: a pizzeria on a canal. The oven gets brick courses, a stone arch with voussoirs, a mosaic band and a
  // copper flue cap, a fire of logs inside; a peel and a wood pile beside it, a pergola beam with garlic and tomato
  // strings, the shop's sign with a gilt pie, flour, basil, tomatoes and oil at the back of the marble; palazzi behind
  dress() {
    const k = this.kit, p = this.pal, oz = STAND - 1.45, cz = REST.z - 0.05, brick = mix(p.red, p.deck, 0.25);
    palazzi(k, p, { x0: -1.25, x1: 1.25, z: -2.2, hMin: 2.3, hMax: 2.9, seed: 25, tower: -0.95 });
    lagoon(k, p, this.game, { x0: -1.2, x1: 1.2, z0: -1.8, z1: -2.2 });
    // brick courses on the oven's base and a stone plinth
    for (let r = 0; r < 6; r++) for (let i = 0; i < 5; i++) {
      const x = -0.5 + i * 0.25 + (r % 2) * 0.125;
      if (Math.abs(x) > 0.55) continue;
      k.box(0.23, 0.11, 0.012, [x, 0.08 + r * 0.13, oz + 0.355], tint(brick, r * 5 + i, 0.16), { ground: false });
    }
    k.box(1.26, 0.08, 0.76, [0, 0.14, oz], mix(p.cream, p.wall, 0.3), {});
    // the mouth: a stone arch of voussoirs, a keystone, the fire inside
    for (let i = 0; i <= 8; i++) { const a = Math.PI * i / 8; k.box(0.06, 0.08, 0.04, [Math.cos(a) * 0.27, 0.72 + Math.sin(a) * 0.27 - 0.0, oz + 0.37], i % 2 ? p.cream : mix(p.cream, p.wall, 0.4), { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    k.box(0.07, 0.11, 0.05, [0, 1.0, oz + 0.38], p.gold, { ground: false });
    for (const [x, r] of [[-0.06, 0.4], [0.06, -0.4], [0, 0]]) k.cyl(0.025, 0.025, 0.22, [x, 0.62, oz + 0.2], p.wood, { rot: [Math.PI / 2, r, 0], seg: 6, ground: false });
    for (const [x, h] of [[-0.06, 0.12], [0.03, 0.16], [0.09, 0.1]]) k.cone(0.03, h, [x, 0.66 + h / 2, oz + 0.22], x > 0 ? p.bulb2 : p.yellow, { glow: true, seg: 6, ground: false });
    // a mosaic band round the dome, a gilt finial, the flue's copper cap
    k.torus(0.6, 0.025, [0, 1.05, oz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 36, tseg: 4, ground: false });
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; k.box(0.06, 0.05, 0.015, [Math.cos(a) * 0.56, 1.13, oz + Math.sin(a) * 0.56], i % 2 ? p.teal : p.cream, { rot: [0, -a + Math.PI / 2, 0], ground: false }); }
    k.cyl(0.13, 0.1, 0.08, [0.25, 1.98, oz - 0.1], terracotta(p), { seg: 10, ground: false });
    k.cone(0.16, 0.12, [0.25, 2.08, oz - 0.1], p.metal, { seg: 10, ground: false });
    // the shop's sign over the oven: velvet board, gilt frame, a gold pie with slices
    k.box(0.7, 0.26, 0.03, [-0.1, 1.56, oz + 0.37], p.trim, { ground: false });
    k.box(0.74, 0.03, 0.035, [-0.1, 1.7, oz + 0.37], p.gold, { ground: false });
    k.box(0.74, 0.03, 0.035, [-0.1, 1.42, oz + 0.37], p.gold, { ground: false });
    k.cyl(0.09, 0.09, 0.012, [-0.1, 1.56, oz + 0.39], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false });
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.sphere(0.014, [-0.1 + Math.cos(a) * 0.05, 1.56 + Math.sin(a) * 0.05, oz + 0.4], p.red, { seg: 6, scale: [1, 1, 0.4], ground: false }); }
    for (const sd of [-1, 1]) k.cyl(0.005, 0.005, 0.05, [-0.1 + sd * 0.3, 1.725, oz + 0.38], p.dark, { seg: 4, ground: false });
    // a pergola beam between the lamp posts with garlic and tomato strings at its ends
    k.box(1.56, 0.05, 0.06, [0, 1.76, oz + 0.4], p.wood, { ground: false });
    for (const sd of [-1, 1]) for (let j = 0; j < 2; j++) {
      const x = sd * (0.62 - j * 0.12), n = 5;
      k.cyl(0.004, 0.004, 0.5, [x, 1.5, oz + 0.4], p.cream, { seg: 4, ground: false });
      for (let i = 0; i < n; i++) k.sphere(j ? 0.03 : 0.035, [x + (i % 2 - 0.5) * 0.03, 1.7 - i * 0.09, oz + 0.4], j ? p.red : p.cream, { seg: 8, scale: j ? [1, 0.9, 1] : [1, 1.15, 1], ground: false });
    }
    // the peel leaning on the oven and a pile of logs
    k.cyl(0.012, 0.012, 1.2, [0.68, 0.7, oz + 0.25], p.wood, { rot: [0, 0, 0.22], seg: 6, ground: false });
    k.cyl(0.14, 0.14, 0.008, [0.8, 0.2, oz + 0.25], tint(p.wood, 4), { rot: [0, 0, 0.22 + Math.PI / 2], seg: 16, ground: false, scale: [1, 1, 1] });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) k.cyl(0.04, 0.04, 0.4, [-0.82 + i * 0.085 + r * 0.042, 0.15 + r * 0.07, oz + 0.1], tint(p.wood, r * 4 + i, 0.2), { rot: [Math.PI / 2, 0, 0], seg: 7, ground: false });
    // at the back of the marble: a flour sack, a basil pot, tomatoes, a bottle of oil
    const bz = cz - 0.24, ty = REST.y;
    k.cyl(0.06, 0.075, 0.14, [-0.3, ty + 0.07, bz], p.cream, { seg: 10, ground: false });
    k.sphere(0.05, [-0.3, ty + 0.15, bz], p.white, { seg: 8, scale: [1, 0.5, 1], ground: false });
    k.cyl(0.05, 0.04, 0.07, [0.3, ty + 0.035, bz], terracotta(p), { seg: 10, ground: false });
    for (let i = 0; i < 6; i++) k.sphere(0.03, [0.3 + Math.cos(i) * 0.03, ty + 0.09 + (i % 2) * 0.02, bz + Math.sin(i) * 0.03], tint(p.green, i, 0.2), { seg: 6, scale: [1, 0.6, 1], ground: false });
    for (let i = 0; i < 3; i++) k.sphere(0.025, [0.16 + i * 0.045, ty + 0.025, bz + 0.02], p.red, { seg: 8, ground: false });
    k.cyl(0.022, 0.025, 0.12, [-0.18, ty + 0.06, bz], mix(p.green, p.yellow, 0.4), { seg: 8, ground: false });
    k.cyl(0.008, 0.01, 0.04, [-0.18, ty + 0.14, bz], mix(p.green, p.yellow, 0.4), { seg: 6, ground: false });
    // a scalloped velvet apron on the marble's front and gilt feet on the legs
    for (let i = 0; i < 6; i++) k.sphere(0.068, [-0.34 + i * 0.136, REST.y - 0.1, cz + 0.305], i % 2 ? p.cloth1 : p.cloth2, { seg: 10, scale: [1, 0.5, 0.15], ground: false });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.sphere(0.045, [sx * 0.35, 0.14, cz + sz * 0.25], p.gold, { seg: 8, scale: [1, 0.6, 1], ground: false });
    for (const sd of [-1, 1]) lantern(k, p, [sd * 1.05, 0.1, STAND - 0.6], 1.5);
    mask(k, p, [0.42, 1.25, oz + 0.36], 0.6, p.white, { plume: true });
  }
  award(points, label, pos) { super.award(points, label, pos); gild(this, pos, 0.5); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    const L = this.L;
    this.d = { mode: 'rest', r: L.r0, p: REST.clone().setY(REST.y + 0.02), v: new V3(), yaw: 0, w: 0, tilt: 0, toss: null, lastV: new V3(), flopT: 0, hands: [] };
    this.n = 0; this.ended = false; this.awarded = 0; this.torn = false; this.good = 0; this.whirlK = 0;
    this.prev = [null, null]; this.prevQ = [null, null]; this.yawRate = [0, 0];
    this.detail = '';
    this._draw(0);
  }
  thick() { return clamp(0.045 * (this.L.r0 / this.d.r) ** 1.4, 0.008, 0.045); }

  // ------------------------------------------------------------------ per frame: the dough
  tick(dt) {
    const hands = this.game.input.hands, D = this.d, L = this.L, play = this.state === 'play' && !this.ended;
    const hp = [], hv = [];
    for (let i = 0; i < 2; i++) {
      const h = hands[i];
      if (!h.connected) { hp.push(null); hv.push(new V3()); this.prev[i] = null; continue; }
      const p = h.holdPoint().applyMatrix4(this.inv), q = this.invQ.clone().multiply(h.quat);
      hv.push(this.prev[i] ? p.clone().sub(this.prev[i]).multiplyScalar(1 / Math.max(dt, 1e-3)) : new V3());
      if (this.prevQ[i]) {
        const dq = q.clone().multiply(this.prevQ[i].clone().invert()); if (dq.w < 0) { dq.x *= -1; dq.y *= -1; dq.z *= -1; dq.w *= -1; }
        const ang = 2 * Math.acos(clamp(dq.w, -1, 1)), s = Math.sqrt(Math.max(1e-12, 1 - dq.w * dq.w));
        const wy = ang > 1e-6 ? (dq.y / s) * ang / Math.max(dt, 1e-3) : 0;
        this.yawRate[i] += (wy - this.yawRate[i]) * clamp(dt / 0.04, 0, 1);
      }
      this.prev[i] = p; this.prevQ[i] = q; hp.push(p);
      h._tiltLocal = new V3(0, 1, 0).applyQuaternion(q).angleTo(new V3(0, 1, 0));
    }
    if (!play) { this._draw(dt); return; }
    const under = i => hp[i] && Math.hypot(hp[i].x - D.p.x, hp[i].z - D.p.z) < Math.max(0.07, D.r * 0.9);
    if (D.mode === 'rest') {
      const lift = [0, 1].filter(i => under(i) && hp[i].y > REST.y - 0.06 && hp[i].y < REST.y + 0.06);
      if (lift.length && [0, 1].some(i => lift.includes(i) && hv[i].y > 0.1)) { D.mode = 'carry'; D.lastV.set(0, 0, 0); hands[lift[0]].pulse(0.25, 25); }
    }
    if (D.mode === 'carry') {
      const sup = [0, 1].filter(i => under(i) && hp[i].y > D.p.y - this.thick() / 2 - 0.08 && hp[i].y < D.p.y + 0.1);   // fists moving up push it along
      if (!sup.length) { D.mode = 'air'; D.v.copy(D.lastV); D.toss = null; }
      else {
        const top = Math.max(...sup.map(i => hp[i].y)), vS = sup.reduce((a, i) => a.add(hv[i]), new V3()).multiplyScalar(1 / sup.length);
        // the fists slow down faster than the dough falls: it flies off them
        if (D.lastV.y > 1.0 && vS.y < D.lastV.y - G * dt - 0.15) this._launch(D.lastV.clone(), sup, hands);
        else {
          const cx = sup.reduce((a, i) => a + hp[i].x, 0) / sup.length, cz = sup.reduce((a, i) => a + hp[i].z, 0) / sup.length;
          D.p.set(D.p.x + (cx - D.p.x) * 0.5, top + this.thick() / 2 + 0.012, D.p.z + (cz - D.p.z) * 0.5);
          D.lastV.copy(vS);
          D.w += (sup.reduce((a, i) => a + this.yawRate[i], 0) / sup.length - D.w) * 0.5;
          D.hands = sup;
        }
      }
    }
    if (D.mode === 'air') {
      const vy0 = D.v.y;
      D.v.y -= G * dt; D.p.addScaledVector(D.v, dt);
      const bottom = D.p.y - this.thick() / 2;
      if (vy0 < 0) {
        // a catch: the dough comes down onto fists under it
        const sup = [0, 1].filter(i => under(i) && hp[i].y <= bottom + 0.02 && hp[i].y >= bottom - 0.06);
        if (sup.length) this._catch(sup, hp, hands);
        else if (bottom <= REST.y && Math.abs(D.p.z - REST.z) < 0.3 && Math.abs(D.p.x) < 0.4) this._flop('on the counter');
        else if (bottom <= 0.15) this._flop('on the floor');
      }
    }
    if (D.mode === 'flop' && (D.flopT += dt) > 0.8) { D.mode = 'rest'; D.p.copy(REST).setY(REST.y + this.thick() / 2); D.w = 0; D.tilt = 0; if (this.n >= L.tosses) this._end(); }
    D.yaw += D.w * dt;
    if (this.turnTime > 75 && !this.ended) this._end();          // a long turn ends with what you have
    this._draw(dt);
  }
  idleTick(dt) { this._draw(dt); }

  _launch(v, sup, hands) {
    const D = this.d, L = this.L;
    D.mode = 'air'; D.v.copy(v);
    const tilt = sup.reduce((a, i) => a + (hands[i]._tiltLocal || 0), 0) / sup.length;
    const drift = Math.hypot(v.x, v.z) / Math.max(0.5, v.y), w = Math.abs(D.w);
    if (v.y < 1.2) { D.toss = null; return; }                          // a little hop, not a toss
    this.n++;
    const wobble = tilt + 1.6 * drift;
    D.toss = { n: this.n, w, wobble, h: v.y * v.y / (2 * G), one: sup.length < 2 };
    D.tilt = clamp(wobble, 0, 0.6);
    this.log.push({ ev: 'toss', n: this.n, w: +w.toFixed(2), tilt: +tilt.toFixed(2), drift: +drift.toFixed(2), h: +D.toss.h.toFixed(2), t: +this.turnTime.toFixed(2) });
    for (const i of sup) hands[i].pulse(0.3, 30);
    if (wobble > L.tear || w > L.wMax) this._tear(wobble > L.tear ? 'It wobbled and tore!' : 'Too fast: it tore!');
  }
  _catch(sup, hp, hands) {
    const D = this.d, L = this.L, T = D.toss;
    D.mode = 'carry'; D.lastV.set(0, 0, 0); D.v.set(0, 0, 0); D.tilt = 0; D.toss = null;
    for (const i of sup) hands[i].pulse(0.35, 35);
    this.game.audio?.play('cloth', { pos: this.kit.toWorld(D.p.toArray()), strength: 0.5 });
    if (!T || this.ended) { if (!this.ended && this.n >= L.tosses) this._end(); return; }
    const cx = sup.reduce((a, i) => a + hp[i].x, 0) / sup.length, cz = sup.reduce((a, i) => a + hp[i].z, 0) / sup.length;
    const off = Math.hypot(cx - D.p.x, cz - D.p.z) / D.r;
    const qw = clamp(1 - Math.abs(T.w - L.w0) / L.band, 0, 1);
    const qc = clamp(1 - 0.6 * off, 0.4, 1) * (L.two && sup.length < 2 ? 0.5 : 1);
    const qh = clamp(T.h / 0.3, 0.4, 1);
    const step = (L.goal - L.r0) / L.steps, gain = step * qw * qc * qh;
    D.r = Math.min(L.goal, D.r + gain);
    if (qw > 0.8) { this.good++; this.whirlK = 1; }
    this.log.push({ ev: 'catch', n: T.n, qw: +qw.toFixed(2), qc: +qc.toFixed(2), r: +D.r.toFixed(3), t: +this.turnTime.toFixed(2) });
    this._flush(qw > 0.8 ? 'twirl!' : '');
    if (D.r >= L.goal - 1e-4) return this._end();
    if (this.n >= L.tosses) this._end();
  }
  _flop(where) {
    const D = this.d;
    D.mode = 'flop'; D.flopT = 0; D.v.set(0, 0, 0); D.lastV.set(0, 0, 0); D.toss = null;
    this.game.audio?.play('cloth', { pos: this.kit.toWorld(D.p.toArray()), strength: 0.7 });
    this.game.fx?.burst?.('dust', this.kit.toWorld(D.p.toArray()), this.pal.white);
    this.game.fx?.say?.(`Splat, ${where}!`, this.kit.toWorld([0, 1.6, REST.z - 0.2]));
    this.log.push({ ev: 'flop', n: this.n, t: +this.turnTime.toFixed(2) });
  }
  _tear(msg) {
    // it tears: this toss stretches nothing and the patched dough shrinks back a step; no ACE now, but you play on
    const D = this.d, L = this.L;
    this.torn = true; this.tears = (this.tears || 0) + 1; D.toss = null;
    D.r = Math.max(L.r0, D.r - (L.goal - L.r0) / L.steps);
    this.game.audio?.play('nope', { strength: 0.5 });
    this.game.fx?.say?.(msg, this.kit.toWorld([0, 1.7, REST.z - 0.2]));
    this.log.push({ ev: 'tear', n: this.n, t: +this.turnTime.toFixed(2) });
  }
  progress() { return clamp((this.d.r - this.L.r0) / (this.L.goal - this.L.r0), 0, 1); }
  _flush(label) {
    const s = Math.min(99, Math.round(99 * this.progress() ** 1.45));   // your best size so far counts; the last stretches count most
    if (s > this.awarded) { this.award(s - this.awarded, label, this.kit.toWorld([0, 1.75, REST.z - 0.2])); this.awarded = s; }
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    this._flush('');
    const cm = Math.round(this.d.r * 200);
    this.detail = `${cm} cm across${this.torn ? `, ${this.tears} tear${this.tears > 1 ? 's' : ''}` : ''}, ${this.good} sweet-spot twirls in ${this.n} tosses`;
    if (!this.torn && this.d.r >= this.L.goal - 1e-4) {
      this.makeAce(this.kit.toWorld([0, 1.7, REST.z]));
      this.game.fx?.burst?.('confetti', this.kit.toWorld([0, 1.5, REST.z]), this.pal.gold);
      this.detail = 'Full size! ' + this.detail;
    }
    this.later(1.0, () => this.clear());
  }

  _draw(dt) {
    const D = this.d; if (!D) return;
    const th = this.thick();
    this.dough.position.copy(D.p);
    this.dough.scale.set(D.r, th / 2, D.r);
    this.rim.scale.set(1, 1.3, 1);
    const t = this.turnTime || 0;
    this.dough.quaternion.setFromAxisAngle(new V3(Math.cos(t * 3), 0, Math.sin(t * 3)), D.mode === 'air' ? D.tilt * 0.6 : 0)
      .multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), D.yaw));
    this.whirlK = Math.max(0, this.whirlK - dt * 1.5);
    this.whirl.material.opacity = 0.8 * this.whirlK; this.whirl.visible = this.whirlK > 0.01;
    this.whirl.scale.setScalar(Math.max(0.05, D.r)); this.whirl.rotation.y = t * 4;
  }
  aimTargets() { return []; }

  // ------------------------------------------------------------------ a scripted pizzaiolo, both fists
  // Slides both fists under the dough and lifts it; then for each toss dips, drives up with both fists while twisting
  // them about the vertical at the sweet-spot rate (off by a spin error), stops sharply (the dough flies), and moves the
  // fists to where it will come down (off by a catch error). Fists tip and drift a little, more for a small child.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {}, L = this.L;
    for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const day = 0.6 + 0.8 * rnd(); P.wErr *= day; P.tilt *= day; P.drift *= day; P.catchErr *= day;   // some turns go much better than others
    const base = this.kit.quatWorld([0, 0, 0]);
    const st = { left: { p: new V3(-0.12, 0.85, REST.z + 0.25), yaw: 0, tilt: new V3() }, right: { p: new V3(0.12, 0.85, REST.z + 0.25), yaw: 0, tilt: new V3() } };
    let plan = null, phase = 'pick', t0 = 0, oneHand = false;
    const D = () => this.d;
    const sep = () => Math.min(0.05, D().r * 0.45);
    const go = (s, target, sp, dt) => { const dv = target.clone().sub(st[s].p), m = sp * dt; if (dv.length() <= m) st[s].p.copy(target); else st[s].p.addScaledVector(dv.normalize(), m); };
    const ctl = side => (h, t, dt) => {
      if (!alive()) return true;
      const s = st[side], sx = side === 'left' ? -1 : 1, dd = D();
      if (side === 'right') {                       // the right hand keeps the shared plan
        const now = this.turnTime;
        if (phase === 'pick' && dd.mode === 'carry') { phase = 'hold'; t0 = now; }
        if (phase === 'hold' && now - t0 > 0.5 && dd.mode === 'carry') {
          const vy = Math.sqrt(2 * G * P.high * (1 + 0.08 * g())), w = L.w0 * (1 + P.wErr * g()) * (rnd() < 0.5 ? 1 : -1);
          const tiltAx = new V3(g(), 0, g()).normalize().multiplyScalar(P.tilt * Math.abs(g()));
          plan = { vy, w, drift: new V3(P.drift * g(), 0, P.drift * g()).multiplyScalar(vy), tiltAx, t: 0, y0: dd.p.y };
          oneHand = rnd() < P.one;
          plan.c = new V3(dd.p.x, 0, dd.p.z);
          phase = 'dip'; t0 = now;
        }
        if (phase === 'dip' && now - t0 > 0.25) { phase = 'drive'; t0 = now; }
        if (phase === 'drive' && dd.mode === 'air') { phase = 'wait'; plan.err = new V3(P.catchErr * g(), 0, P.catchErr * g()); }
        if (phase === 'drive' && now - t0 > 0.5) phase = 'wait';
        if (phase === 'wait' && dd.mode === 'carry') { phase = 'hold'; t0 = now; }
        if (phase === 'wait' && (dd.mode === 'rest' || dd.mode === 'flop')) { phase = 'pick'; }
        if (phase === 'drive') plan.t = now - t0;
      }
      const centre = new V3(dd.p.x, 0, dd.p.z);
      const DUR = 0.13;
      if (phase === 'pick') {
        const tgt = new V3(REST.x + sx * sep(), REST.y - 0.01, REST.z);
        go(side, s.p.distanceTo(tgt) > 0.06 ? tgt : tgt.clone().setY(tgt.y + (t % 1 > 0.5 ? 0.05 : 0)), 0.8, dt);   // slide under, then lift
        s.yaw = 0; s.tilt.set(0, 0, 0);
      } else if (phase === 'hold') {
        go(side, new V3(centre.x + sx * sep(), 0.98, centre.z), 0.8, dt); s.yaw = 0; s.tilt.set(0, 0, 0);
      } else if (phase === 'dip') {
        go(side, new V3(plan.c.x + sx * sep(), 0.9, plan.c.z), 0.5, dt);
      } else if (phase === 'drive') {
        if (oneHand && side === 'left') go(side, new V3(-0.2, 0.85, REST.z + 0.2), 1.5, dt);
        else {
          const tt = Math.min(plan.t, DUR), a = Math.PI / 2 / DUR, u = tt / 2 - Math.sin(2 * a * tt) / (4 * a);
          const v = new V3(plan.drift.x, plan.vy, plan.drift.z);
          s.p.copy(new V3(plan.c.x + sx * sep(), 0.9, plan.c.z)).addScaledVector(v, u);
          if (plan.t > DUR) s.p.addScaledVector(v, 0.01);           // and stop
          s.yaw = plan.w * plan.t; s.tilt.copy(plan.tiltAx);
        }
      } else if (phase === 'wait') {
        // where it comes down through fist height
        const vy = dd.v.y, yy = dd.p.y - 1.0, tl = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * yy))) / G;
        const land = new V3(dd.p.x + dd.v.x * tl, 0, dd.p.z + dd.v.z * tl).add(plan?.err || new V3());
        go(side, new V3(land.x + sx * sep(), 0.985, land.z), 1.6, dt);
        s.yaw *= 0.9; s.tilt.multiplyScalar(0.9);
      }
      const q = base.clone();
      if (s.tilt.lengthSq() > 1e-8) q.multiply(new Q().setFromAxisAngle(s.tilt.clone().normalize(), s.tilt.length()));
      q.multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), s.yaw));
      h.quat.copy(q); h.pos.copy(this.kit.toWorld(s.p.toArray())).sub(h.holdOffset.clone().applyQuaternion(q)); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return false;
    };
    await Promise.all([d.custom('left', ctl('left')), d.custom('right', ctl('right'))]);
  }
}

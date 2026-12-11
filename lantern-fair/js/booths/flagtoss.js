// FLAG TOSS: a carnival flag-thrower's flag (a short lacquered pole, a brass weight at the foot, a velvet banner with a
// gold border at the top) waits upright on its stand. Take it by the pole and toss it straight up with a flick of the
// wrist so it turns end over end, then catch it by the pole as it comes down. Five tosses. Higher and more turns score
// more; a flag that hits the ground scores nothing for that toss.
// Real-life trick (Italian flag-throwers, sbandieratori): the turn comes from the wrist, the height from the legs and
// arm. Count the turns in the air and catch the pole low, by the weight, when the banner is back on top; a flag caught
// upside down has to be turned over before the next toss.
// Here: a toss is a release moving up at least 1.5 m/s. The flag flies in a true arc and keeps the turn your hand gave
// it (turning about its own pole doesn't count, only end over end). Catch it by squeezing with your hand on the pole.
// Points per toss: up to 8 for height (from 30 cm up to the layout's top mark), 5 per full turn (up to two), 2 for the
// catch; half if you catch it upside down (banner below the fist). Five tosses add up (99 at most).
// ACE: a high double turn caught clean: up to the top mark, two full turns, caught with the banner standing straight
// up (within about 25 degrees). It ends
// the turn at once.
// Layouts: Carnival Flag (the classic), Long Banner (a longer pole: easier to catch, the top mark is higher), Hand to
// Hand (toss from one hand and catch with the other, then back: a catch in the tossing hand scores half).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { palazzi, lagoon, lantern, mask, pole, mix, tint, gild } from './titan-deco.js';

const STAND = 0.35, G = 9.81;
const V_TOSS = 1.5, CATCH_R = 0.1, DROP_Y = 0.55, TOSSES = 5;
const LAYOUTS = [
  { name: 'Carnival Flag', bot: -0.25, top: 0.45, hTop: 1.4, aceH: 1.38 },
  { name: 'Long Banner', bot: -0.3, top: 0.7, hTop: 1.6, aceH: 1.6 },
  { name: 'Hand to Hand', bot: -0.25, top: 0.45, hTop: 1.3, aceH: 1.28, cross: true },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted flag-throwers: toss height they aim for (fraction of the top mark), speed and spin error (fraction),
// catch timing error (s), catch place error (m), how often they go for two turns
const BOT = { high: [0.45, 0.78, 1.02], vErr: [0.07, 0.04, 0.032], wErr: [0.09, 0.05, 0.05], tErr: [0.04, 0.03, 0.022], pErr: [0.04, 0.03, 0.02], two: [0, 0.35, 1], high2: [0.6, 0.93, 1.02] };

export default class FlagToss extends Booth {
  static info = {
    id: 'flagtoss', name: 'Flag Toss', icon: 'flag',
    how: 'Toss the flag up with a flick of the wrist so it turns, and catch it by the pole.', ace: 'A high double turn, caught clean',
    items: 1, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.2,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    throwZ: -50,                                         // nothing here goes over a counter: tosses never use up a throw
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    // a round stone pavement with a compass star, two tall striped masts with gold rings at the height marks
    k.cyl(1.0, 1.05, 0.04, [0, 0.12, STAND - 0.3], p.floor, { seg: 32, ground: false });
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.box(0.06, 0.006, 0.8, [Math.sin(a) * 0.4, 0.143, STAND - 0.3 + Math.cos(a) * 0.4], i % 2 ? p.cloth1 : p.gold, { rot: [0, a, 0], ground: false }); }
    const y0 = 1.0, marks = [y0 + L.hTop * 0.5, y0 + L.hTop];
    for (const s of [-1, 1]) {
      const x = s * 0.85, z = STAND - 0.75, H = y0 + L.hTop + 0.6;
      for (let i = 0; i < 8; i++) k.cyl(0.035, 0.035, H / 8, [x, H / 8 * (i + 0.5), z], i % 2 ? p.cloth1 : p.white, { seg: 10 });
      for (const [j, y] of marks.entries()) k.torus(0.08, 0.014, [x, y, z], j ? p.gold : p.metal, { rot: [Math.PI / 2, 0, 0], seg: 20 });
      k.cone(0.07, 0.25, [x, H + 0.12, z], p.gold, { seg: 10 });
      // a pennant on each mast
      k.box(0.3, 0.16, 0.01, [x - s * 0.17, H - 0.15, z], p.cloth1, { ground: false });
    }
    this.marksY = marks;
    this.dress();
    this.onStep(dt => this._step(dt));
  }

  // round six: the flag-throwers' piazza. Palazzi and a campanile behind a strip of lagoon, gonfalons hanging from the
  // masts, a carved well-head with its iron arch, two parade drums, mooring poles and lanterns, a mask on each mast
  dress() {
    const k = this.kit, p = this.pal, hw = 1.2, z = STAND - 0.75;
    palazzi(k, p, { x0: -hw - 0.05, x1: hw + 0.05, z: -2.2, hMin: 2.2, hMax: 2.9, seed: 9, tower: 0.95 });
    lagoon(k, p, this.game, { x0: -hw, x1: hw, z0: -1.8, z1: -2.2 });
    for (const s of [-1, 1]) {
      const x = s * 0.85, H = 1.0 + this.L.hTop + 0.6;
      // a gonfalon on a gilt crossbar, hung on the outer side of each mast
      k.box(0.36, 0.02, 0.02, [x + s * 0.2, H - 0.45, z], p.gold, { ground: false });
      k.box(0.3, 0.55, 0.008, [x + s * 0.2, H - 0.75, z], s > 0 ? p.purple : p.cloth1, { ground: false });
      for (let i = 0; i < 3; i++) k.cone(0.05, 0.12, [x + s * 0.2 + (i - 1) * 0.1, H - 1.08, z], s > 0 ? p.purple : p.cloth1, { rot: [Math.PI, 0, 0], seg: 4, scale: [1, 1, 0.1], ground: false });
      k.box(0.3, 0.04, 0.01, [x + s * 0.2, H - 0.62, z + 0.002], p.gold, { ground: false });
      mask(k, p, [x + s * 0.2, H - 0.82, z + 0.012], 0.7, p.white, { plume: false });
      lantern(k, p, [s * 1.05, 0.14, STAND - 1.3], 1.5);
      pole(k, p, [s * 1.12, 0.1, -1.95], 1.4 + (s > 0 ? 0.2 : 0), s > 0 ? [p.teal, p.cream] : [p.cloth1, p.cream]);
      // a parade drum on its side, rope lacing in zigzags
      const dx = s * 0.55, dz = STAND - 1.35;
      k.cyl(0.13, 0.13, 0.2, [dx, 0.27, dz], tint(p.cloth1, s + 3), { seg: 18 });
      for (const y of [0.17, 0.37]) k.cyl(0.14, 0.14, 0.025, [dx, y, dz], p.gold, { seg: 18 });
      k.cyl(0.125, 0.125, 0.004, [dx, 0.385, dz], p.cream, { seg: 18, ground: false });
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.box(0.006, 0.21, 0.006, [dx + Math.cos(a) * 0.132, 0.27, dz + Math.sin(a) * 0.132], p.cream, { rot: [0, -a, 0.45], ground: false }); }
      k.cyl(0.006, 0.006, 0.3, [dx + 0.05, 0.42, dz + 0.05], p.wood, { rot: [0.3, 0, 0.9], seg: 5, ground: false });
    }
    // the well-head (vera da pozzo): a carved drum on two steps, a gilt band, an iron arch with a pulley
    const wz = STAND - 1.7, st = mix(p.cream, p.wall, 0.3);
    k.cyl(0.42, 0.44, 0.06, [0, 0.13, wz], tint(p.stone, 1), { seg: 24 });
    k.cyl(0.3, 0.32, 0.45, [0, 0.38, wz], st, { seg: 20 });
    k.torus(0.31, 0.02, [0, 0.45, wz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 4, ground: false });
    k.torus(0.3, 0.035, [0, 0.61, wz], st, { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 5, ground: false });
    for (const s of [-1, 1]) k.box(0.025, 0.55, 0.025, [s * 0.26, 0.88, wz], p.dark, {});
    k.torus(0.26, 0.012, [0, 1.15, wz], p.dark, { arc: Math.PI, seg: 16, tseg: 4, ground: false });
    k.cyl(0.04, 0.04, 0.02, [0, 1.3, wz], p.gold, { rot: [0, 0, Math.PI / 2], seg: 12, ground: false });
    k.cyl(0.003, 0.003, 0.5, [0, 1.05, wz], p.cream, { seg: 4, ground: false });
    k.cyl(0.05, 0.04, 0.07, [0, 0.78, wz], p.wood, { seg: 10, ground: false });
    // the paving gets a ring of terracotta and gilt studs round the compass star
    k.torus(0.92, 0.012, [0, 0.143, STAND - 0.3], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 40, tseg: 3, ground: false });
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.cyl(0.025, 0.025, 0.006, [Math.sin(a) * 0.82, 0.143, STAND - 0.3 + Math.cos(a) * 0.82], i % 2 ? p.gold : p.cloth1, { seg: 8, ground: false }); }
  }
  award(points, label, pos) { super.award(points, label, pos); gild(this, pos, 0.6); }

  makeItem() {
    const p = this.pal, L = this.L, len = L.top - L.bot;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.014, 0.016, len, 10), color: p.wood, pos: [0, (L.top + L.bot) / 2, 0] },
      { geom: new THREE.SphereGeometry(0.035, 12, 8), color: p.gold, pos: [0, L.bot, 0] },
      { geom: new THREE.SphereGeometry(0.022, 10, 8), color: p.gold, pos: [0, L.top + 0.015, 0] },
      { geom: new THREE.BoxGeometry(0.34, 0.26, 0.006), color: p.cloth1, pos: [0.18, L.top - 0.14, 0] },
      { geom: new THREE.BoxGeometry(0.36, 0.03, 0.008), color: p.gold, pos: [0.18, L.top - 0.01, 0] },
      { geom: new THREE.BoxGeometry(0.36, 0.03, 0.008), color: p.gold, pos: [0.18, L.top - 0.27, 0] },
      // round six: a two-colour banner, a gilt sun on both faces, a gold fringe on the fly edge, a spear finial, a
      // spiral of gold bands up the pole
      { geom: new THREE.BoxGeometry(0.17, 0.24, 0.0075), color: p.cloth2, pos: [0.265, L.top - 0.14, 0] },
      ...[1, -1].flatMap(f => [
        { geom: new THREE.CircleGeometry(0.06, 16), color: p.gold, pos: [0.18, L.top - 0.14, f * 0.0052], rot: [0, f > 0 ? 0 : Math.PI, 0] },
        { geom: new THREE.CircleGeometry(0.042, 16), color: p.cream, pos: [0.18, L.top - 0.14, f * 0.0058], rot: [0, f > 0 ? 0 : Math.PI, 0] },
        ...[...Array(8)].map((_, i) => ({ geom: new THREE.ConeGeometry(0.012, 0.035, 3), color: p.gold, pos: [0.18 + Math.cos(i * Math.PI / 4) * 0.075, L.top - 0.14 + Math.sin(i * Math.PI / 4) * 0.075, f * 0.005], rot: [0, 0, i * Math.PI / 4 - Math.PI / 2], scale: [1, 1, 0.2] })),
      ]),
      ...[...Array(7)].map((_, i) => ({ geom: new THREE.ConeGeometry(0.008, 0.03, 4), color: p.gold, pos: [0.37, L.top - 0.03 - i * 0.037, 0], rot: [0, 0, Math.PI / 2] })),
      { geom: new THREE.ConeGeometry(0.014, 0.06, 6), color: p.gold, pos: [0, L.top + 0.06, 0] },
      ...[...Array(5)].map((_, i) => ({ geom: new THREE.TorusGeometry(0.016, 0.003, 4, 10), color: p.gold, pos: [0, L.bot + 0.12 + i * (len - 0.4) / 4, 0], rot: [Math.PI / 2, 0, 0] })),
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1.2, STAND - 0.3], [
      { type: 'capsule', r: 0.016, hh: len / 2, pos: new V3(0, (L.top + L.bot) / 2, 0) },
      { type: 'ball', r: 0.035, pos: new V3(0, L.bot, 0) },
      { type: 'box', hx: 0.17, hy: 0.13, hz: 0.006, pos: new V3(0.18, L.top - 0.14, 0) },
    ], { mat: 'wood', mass: 0.6, ccd: true, angDamp: 0.2 });
    // the hand holds the pole just above the weight; the flag's origin (where it turns about) is 12 cm above the fist
    this.flag = this.item(t, { kind: 'flag', holdOffset: new V3(0, 0.12, -0.03), holdRot: [0, 0, 0], radius: 0.06, dropSpeed: 0.6 });
    return this.flag;
  }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.24; return v; }    // standing on its foot on the stand

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.toss = null; this.n = 0; this.ended = false; this.raw = 0; this.awarded = 0; this.caught = 0; this.drops = 0; this.best = '';
    this.flag.settleTime = 0.35;
    this.nextHand = null;
    this.detail = '';
  }

  // ------------------------------------------------------------------ the toss: a true arc and a steady turn (kinematic)
  onThrow(it) {
    if (this.state !== 'play' || this.ended || it !== this.flag) return;
    const v = it.releaseVel.clone(), w = new V3().copy(it.body.angvel());
    if (v.y < V_TOSS) return;                                     // a drop or a fumble: it falls, comes back, no toss used
    const q0 = it.obj.quaternion.clone(), axis = new V3(0, 1, 0).applyQuaternion(q0);
    const wPerp = w.clone().addScaledVector(axis, -w.dot(axis)).length();
    this.n++;
    this.toss = { n: this.n, p0: it.releasePos.clone(), v0: v, w, q0, t: 0, wPerp, from: it._fromHand ?? null, peak: it.releasePos.y + v.y * v.y / (2 * G), y0: it.releasePos.y };
    it.body.setBodyType(2, true);                                  // we fly it ourselves
    it.settleTime = 30;
    this.log.push({ ev: 'toss', n: this.n, h: +(this.toss.peak - this.toss.y0).toFixed(2), turns: +(wPerp / (2 * Math.PI)).toFixed(2), t: +this.turnTime.toFixed(2) });
  }
  tossPose(T, t, outP = new V3(), outQ = new Q()) {
    outP.copy(T.p0).addScaledVector(T.v0, t); outP.y -= 0.5 * G * t * t;
    const wl = T.w.length();
    outQ.copy(T.q0);
    if (wl > 1e-6) outQ.premultiply(new Q().setFromAxisAngle(T.w.clone().multiplyScalar(1 / wl), wl * t));
    return { p: outP, q: outQ };
  }
  _step(dt) {
    const T = this.toss, it = this.flag;
    if (!T || it.state !== 'flying') return;
    T.t += dt;
    const { p, q } = this.tossPose(T, T.t);
    if (p.y < DROP_Y + this.root.position.y) return this._dropped();
    it.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
    it.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
  }
  _dropped() {
    const T = this.toss, it = this.flag;
    this.toss = null; this.drops++;
    // let it fall the rest of the way for real: the base brings it back once it lies still
    const t = T.t, v = T.v0.clone(); v.y -= G * t;
    it.body.setBodyType(0, true);
    it.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true); it.body.setAngvel({ x: T.w.x, y: T.w.y, z: T.w.z }, true);
    it.settleTime = 0.35;
    this.game.fx?.say?.('Dropped!', this.kit.toWorld([0, 1.6, STAND - 0.8]));
    this.log.push({ ev: 'dropped', n: T.n, t: +this.turnTime.toFixed(2) });
    this._afterToss();
  }
  // the pole as a segment (world), now
  pole() {
    const it = this.flag, q = it.obj.quaternion, p = it.obj.position, L = this.L;
    return [new V3(0, L.bot, 0).applyQuaternion(q).add(p), new V3(0, L.top, 0).applyQuaternion(q).add(p)];
  }
  poleDist(x) {
    const [a, b] = this.pole(), ab = b.clone().sub(a), t = clamp(x.clone().sub(a).dot(ab) / ab.lengthSq(), 0, 1);
    return a.addScaledVector(ab, t).distanceTo(x);
  }
  nearestItem(h) {
    if (this.toss && this.flag.state === 'flying') return this.poleDist(h.holdPoint()) < CATCH_R ? this.flag : null;
    return super.nearestItem(h);
  }

  // ------------------------------------------------------------------ catches and points
  tick() {
    const it = this.flag, T = this.toss;
    if (T && it.state === 'held') this._caught(T, it.hand);
    if (it.state === 'held') it._fromHand = it.hand?.side;
  }
  _caught(T, h) {
    this.toss = null; this.flag.settleTime = 0.35;
    const up = new V3(0, 1, 0).applyQuaternion(this.tossPose(T, T.t).q).y;     // where the banner pointed as you caught it
    const height = T.peak - T.y0, turns = T.wPerp * T.t / (2 * Math.PI), clean = up > 0.5;
    const L = this.L, other = !L.cross || (T.from && h?.side && T.from !== h.side);
    let pts = 8 * clamp((height - 0.3) / (L.hTop - 0.3), 0, 1) + 5 * Math.min(2, turns) + 2;
    if (!clean) pts *= 0.5;
    if (!other) pts *= 0.5;
    this.raw += pts; this.caught++;
    h?.pulse(0.5, 40);
    const wp = this.flag.position.clone();
    this.game.audio?.play(clean ? 'ding' : 'thunk', { pos: wp, strength: 0.5 });
    const label = `${turns >= 1.75 ? 'double' : turns >= 0.75 ? 'single' : 'no'} turn${clean ? '' : ', upside down'}`;
    this.log.push({ ev: 'catch', n: T.n, h: +height.toFixed(2), turns: +turns.toFixed(2), up: +up.toFixed(2), pts: +pts.toFixed(1), t: +this.turnTime.toFixed(2) });
    const total = Math.min(99, Math.round(this.raw));
    if (total > this.awarded) { this.award(total - this.awarded, label, wp.clone().add(new V3(0, 0.3, 0))); this.awarded = total; }
    if (height >= L.aceH && turns >= 1.75 && up > 0.9 && other) {
      this.ended = true;
      this.makeAce(wp);
      this.game.fx?.burst?.('confetti', wp, this.pal.gold);
      this.detail = `A high double turn, caught clean (toss ${T.n})`;
      this.later(1.0, () => this.clear());
      return;
    }
    this._afterToss();
  }
  _afterToss() {
    this.detail = `${this.caught} of ${this.n} caught`;
    if (this.n >= TOSSES && !this.ended) { this.ended = true; this.later(0.8, () => this.clear()); }
    else if (!this.ended) this.game.fx?.say?.(`Toss ${this.n + 1} of ${TOSSES}`, this.kit.toWorld([0, 1.75, STAND - 0.9]));
  }
  _backToTray(it) { if (this.toss) { this.toss = null; } it.settleTime = 0.35; super._backToTray(it); }
  finish() { if (this.flag.state === 'flying') this.toTray(this.flag); this.toss = null; super.finish(); }
  aimTargets() { return []; }

  // ------------------------------------------------------------------ a scripted flag-thrower
  // Holds the flag upright at the waist, dips, and drives it up with a flick of the wrist that turns it end over end:
  // the speed for the height it wants and the turn rate for one or two turns by the time it comes back to the hand.
  // Then the catching hand waits where the pole will come down and squeezes as it arrives (off by a little, by skill).
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {};
    for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const day = 0.8 + 0.4 * rnd(); P.vErr *= day; P.wErr *= day; P.tErr *= day;
    const L = this.L, toW = v => this.kit.toWorld(v);
    const sides = this.side === -1 ? ['left', 'right'] : ['right', 'left'];
    const q0 = this.rootQ.clone();
    let tosser = sides[0];
    while (alive() && this.n < TOSSES) {
      const catcher = L.cross ? (tosser === sides[0] ? sides[1] : sides[0]) : tosser;
      const sx = s => (s === 'left' ? -1 : 1);
      const h = d.hand(tosser);
      // pick it up (from the stand, or it is already in this hand)
      if (this.flag.state === 'rest') await d.grab(tosser, this.flag, toW([0.15 * sx(tosser), 0.95, STAND - 0.3]));
      else if (this.flag.state !== 'held') { await d.wait(tosser, 0.1); continue; }
      if (!alive()) break;
      await d.move(tosser, toW([0.15 * sx(tosser), 0.86, STAND - 0.3]), 0.3, q0);
      await d.wait(tosser, 0.15 + 0.3 * rnd());
      // the plan: height, turns, and where it should come down
      const two = rnd() < P.two, turns = two ? 2 : 1, height = L.hTop * (two ? P.high2 : P.high) * (1 + 0.06 * g());
      const relLocal = new V3(0.15 * sx(tosser), 0.86 + 0.12, STAND - 0.3);   // the flag's origin above the fist
      const catchLocal = new V3(0.15 * sx(catcher), relLocal.y + 0.02, STAND - 0.3);
      const vy = Math.sqrt(2 * G * height), tf = (vy + Math.sqrt(Math.max(0, vy * vy - 2 * G * (catchLocal.y - relLocal.y - 0.13)))) / G;
      const wAmt = 2 * Math.PI * turns / tf;
      const vT = new V3((catchLocal.x - relLocal.x) / tf, vy, 0).multiplyScalar(1 + P.vErr * g());
      const wv = new V3(-1, 0, 0).applyQuaternion(this.rootQ).multiplyScalar(wAmt * (1 + P.wErr * g()));
      const vW = vT.clone().applyQuaternion(this.rootQ);   // the release reads a touch under the peak hand speed
      // the toss: the hand drives up along a smooth speed curve while the wrist turns at the spin rate
      const DUR = 0.12, FOLLOW = 0.05, LATE = 0.012, a = Math.PI / 2 / DUR;
      let p0 = null, qs = null, rel = false;
      await d.custom(tosser, (hh, t) => {
        if (!alive()) return true;
        // the wrist is cocked back first, so the flag leaves the hand upright and turning
        if (!p0) { p0 = hh.pos.clone(); qs = hh.quat.clone().premultiply(new Q().setFromAxisAngle(wv.clone().normalize(), -wv.length() * (DUR + LATE))); }
        const tt = Math.min(t, DUR + FOLLOW), wl = wv.length();
        const q = qs.clone().premultiply(new Q().setFromAxisAngle(wv.clone().normalize(), wl * tt));
        // hand speed = what the flag needs minus what the turning wrist adds at the flag's origin
        const r = hh.holdOffset.clone().applyQuaternion(q), vHand = vW.clone().sub(new V3().crossVectors(wv, r));
        let u;
        if (t <= DUR) u = t / 2 - Math.sin(2 * a * t) / (4 * a);
        else { const w2 = Math.min(t - DUR, FOLLOW), b = Math.PI / 2 / FOLLOW; u = DUR / 2 + (w2 / 2 + Math.sin(2 * b * w2) / (4 * b)); }
        hh.pos.copy(p0).addScaledVector(vHand, u); hh.quat.copy(q); hh.aimPos.copy(hh.pos); hh.aimQuat.copy(hh.quat);
        if (!rel && t >= DUR + LATE) { rel = true; hh.grip = 0; hh.trigger = 0; }
        return t >= DUR + FOLLOW;
      });
      if (!alive()) break;
      const T = this.toss;
      if (!T) { await d.wait(tosser, 0.2); tosser = L.cross ? catcher : tosser; continue; }
      // the catch: find when the flag's origin comes back down through the catching height
      const ch = d.hand(catcher), yc = toW(catchLocal.toArray()).y;
      let tc = T.t + 0.05;
      for (let t = T.t; t < 3; t += 1 / 240) { const pp = this.tossPose(T, t).p; if (t > T.t && pp.y <= yc && (T.v0.y - G * t) < 0) { tc = t; break; } }
      const err = new V3(P.pErr * g(), P.pErr * g() * 0.5, P.pErr * g()), dt0 = P.tErr * g();
      let squeezed = false;
      await d.custom(catcher, (hh) => {
        if (!alive() || this.toss !== T) { if (!squeezed) hh.grip = 0; return true; }
        const pose = this.tossPose(T, tc), axis = new V3(0, 1, 0).applyQuaternion(pose.q);
        const target = pose.p.clone().addScaledVector(axis, -0.1).add(err);   // low on the pole
        const off = hh.holdOffset.clone().applyQuaternion(q0);
        const want = target.clone().sub(off), dv = want.sub(hh.pos), st = 2.2 / 72;
        if (dv.length() <= st) hh.pos.add(dv); else hh.pos.addScaledVector(dv.normalize(), st);
        hh.quat.copy(q0); hh.aimPos.copy(hh.pos); hh.aimQuat.copy(hh.quat);
        if (!squeezed && T.t >= tc + dt0) { squeezed = true; hh.grip = 1; }
        return squeezed && T.t > tc + dt0 + 0.05 && this.toss === T ? (hh.grip = 0, true) : false;
      });
      // let the flag settle back if it fell
      while (alive() && this.flag.state !== 'held' && this.flag.state !== 'rest') await d.wait(catcher, 0.1);
      if (this.flag.state === 'held') tosser = this.flag.hand?.side || catcher;
      else { d.hand(catcher).grip = 0; tosser = sides[0]; }
    }
  }
}

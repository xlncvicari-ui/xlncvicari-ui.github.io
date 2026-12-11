// DISH ALIGNER: a chrome radio dish on a tall Art Deco mast, and a brass console in front of you with two crank wheels:
// the LEFT crank swings the dish left and right (azimuth), the RIGHT crank tips it up and down (elevation). Take a crank
// knob (grip or trigger) and wind it round; clockwise turns the dish right / up. Somewhere in the sky a signal twinkles:
// the console beeps faster and both cranks hum stronger the closer the dish points to it, and the little round scope
// shows the signal as a dot once you're within 12 degrees. Hold the dish on it (within 1.2 degrees) for one second and
// it locks. Then the next signal lights up. Signals drift slowly across the sky. 45 seconds, from your first touch.
// Real-life trick (aiming a dish, focusing a telescope, tuning an old radio): swing big to get close, then slow right
// down; work one axis at a time and listen; and stop on the peak instead of winding past it.
// Here: one turn of a crank moves the dish 24 degrees, so a whole swing is a couple of turns and the last degree is a
// small nudge. The dish follows the crank directly (no lag); signals move on a fixed path, the same for everyone.
// Points: each lock pays 8, plus up to 25 more for how centred you held it over its last 0.6 s (full at 0.3 degrees,
// nothing at 1 degree, steeply between). ACE: every signal locked dead centre (all three at 0.45 degrees or better).
// Layouts: CLEAR SKY (three signals, barely drifting), DRIFTERS (three that drift across the sky: track them as you lock),
// GUSTY MAST (the mast sways in a steady breeze, a slow figure of eight: crank against it while you hold the lock).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.35, ROUND = 45;
const CY = 1.0, CZ = -0.15, CX = 0.17, CR = 0.085;          // crank centres (x = -CX azimuth, +CX elevation), knob radius
const RATIO = 24 / (2 * Math.PI);                             // degrees of dish per radian of crank
const LOCK = 1.0, CENTRE = 0.3, DEAD = 0.45, HOLD = 1.0, SCOPE = 12, SETTLE = 0.4;   // degrees, seconds (the lock is judged on its last 0.6 s)
const MAST = { x: 0, z: -2.4, h: 2.3 }, SKY = 22;
const LAYOUTS = [
  { name: 'Clear Sky', sig: [[-32, 42, 0.12, 0.05], [26, 24, -0.1, 0.08], [-8, 62, 0.15, -0.1]] },
  { name: 'Drifters', sig: [[-30, 36, 0.9, 0.35], [30, 28, -0.8, 0.5], [-14, 58, 0.7, -0.55]] },
  { name: 'Gusty Mast', sway: [2.2, 3.9, 1.6, 5.3], sig: [[-34, 40, 0.1, 0.05], [24, 26, -0.1, 0.06], [-6, 60, 0.12, -0.08]] },
];
// scripted players by skill: reaction delay (s), misreading of where the peak is (deg), gain (rad/s per deg), top crank
// speed (rad/s), hand tremble (rad)
const BOT = { delay: [0.32, 0.18, 0.1], bias: [1.3, 0.47, 0.28], gain: [0.55, 0.9, 1.3], wmax: [4.5, 7, 9], shake: [0.05, 0.025, 0.012], ahead: [0, 0.5, 1] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const D = Math.PI / 180;
const dirOf = (az, el) => new V3(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), -Math.cos(az * D) * Math.cos(el * D));
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

export default class DishAligner extends Booth {
  static info = {
    id: 'satellite', name: 'Dish Aligner', icon: 'dish',
    how: 'Wind the cranks to aim the dish: left crank left/right, right crank up/down. Follow the beeps, hold it on the signal!', ace: 'Every signal locked dead centre',
    items: 2, shell: { w: 2.6, d: 3.2, walls: false, back: false, counter: false }, wrap: 1.3, tray: 'side',
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]);
    // the console: a stepped brass desk with the two crank wheels and the scope between them
    k.box(0.62, CY - 0.12, 0.3, [0, (CY - 0.12) / 2, CZ - 0.2], p.trim, { collide: true });
    k.box(0.66, 0.05, 0.34, [0, CY - 0.1, CZ - 0.2], p.gold, { collide: true, mat: 'metal' });
    k.box(0.5, 0.26, 0.12, [0, CY + 0.06, CZ - 0.28], p.trim, {});
    for (const s of [-1, 1]) {
      k.cyl(0.03, 0.03, 0.1, [s * CX, CY, CZ - 0.07], p.metal, { rot: [Math.PI / 2, 0, 0], seg: 10 });
      k.box(0.07, 0.025, 0.01, [s * CX, CY + CR + 0.06, CZ - 0.1], s < 0 ? p.teal : p.accent, { ground: false });   // which crank: a colour tab
    }
    k.cyl(0.075, 0.075, 0.02, [0, CY + 0.08, CZ - 0.215], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 24, ground: false });
    k.torus(0.078, 0.008, [0, CY + 0.08, CZ - 0.205], p.gold, { seg: 24 });
    k.box(0.15, 0.003, 0.003, [0, CY + 0.08, CZ - 0.203], p.metal, { ground: false });
    k.box(0.003, 0.15, 0.003, [0, CY + 0.08, CZ - 0.203], p.metal, { ground: false });
    // the crank wheels (they turn)
    const mat = this.game.material(0, 'vertex');
    this.cranks = [-1, 1].map((s, i) => {
      const parts = [
        { geom: new THREE.TorusGeometry(CR, 0.008, 6, 28), color: p.gold },
        { geom: new THREE.CylinderGeometry(0.022, 0.022, 0.03, 12), color: p.metal, rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.CylinderGeometry(0.013, 0.013, 0.07, 10), color: i ? p.accent : p.teal, pos: [CR, 0, 0.04], rot: [Math.PI / 2, 0, 0] },
      ];
      for (let j = 0; j < 4; j++) parts.push({ geom: new THREE.BoxGeometry(CR, 0.008, 0.008), color: p.gold, pos: [Math.cos(j * Math.PI / 2) * CR / 2, Math.sin(j * Math.PI / 2) * CR / 2, 0], rot: [0, 0, j * Math.PI / 2] });
      const m = new THREE.Mesh(merged(parts), mat);
      m.position.set(s * CX, CY, CZ); this.root.add(m);
      return { s, mesh: m, ang: 0, c: new V3(s * CX, CY, CZ) };
    });
    // the scope's blip and the lock lamp
    this.blip = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: p.bulb }));
    this.root.add(this.blip);
    this.lampMat = new THREE.MeshBasicMaterial({ color: p.dark });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), this.lampMat); lamp.position.set(0, CY + 0.19, CZ - 0.22); this.root.add(lamp);
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.016, 0.01), this.barMat); this.bar.position.set(0, CY - 0.035, CZ - 0.03); this.root.add(this.bar);
    // the mast: a stepped deco tower, the dish on a yoke on top
    const M = MAST;
    k.box(0.7, 0.3, 0.7, [M.x, 0.15, M.z], p.trim, { collide: true });
    k.box(0.5, 0.3, 0.5, [M.x, 0.45, M.z], p.wall, {});
    k.cyl(0.08, 0.12, M.h - 0.6, [M.x, 0.6 + (M.h - 0.6) / 2, M.z], p.metal, { seg: 12 });
    for (let i = 0; i < 4; i++) k.box(0.03, M.h - 0.8, 0.03, [M.x + Math.cos(i * Math.PI / 2 + 0.785) * 0.2, 0.6 + (M.h - 0.8) / 2, M.z + Math.sin(i * Math.PI / 2 + 0.785) * 0.2], p.gold, { rot: [Math.sin(i * Math.PI / 2 + 0.785) * 0.08, 0, -Math.cos(i * Math.PI / 2 + 0.785) * 0.08] });
    deco(k, p, 0, 0.1, -3.1, 2.0, 1.4);
    this.yaw = new THREE.Group(); this.yaw.position.set(M.x, M.h, M.z); this.root.add(this.yaw);
    const yoke = merged([
      { geom: new THREE.CylinderGeometry(0.1, 0.1, 0.08, 16), color: p.metal },
      { geom: new THREE.BoxGeometry(0.06, 0.4, 0.06), color: p.trim, pos: [-0.34, 0.2, 0] },
      { geom: new THREE.BoxGeometry(0.06, 0.4, 0.06), color: p.trim, pos: [0.34, 0.2, 0] },
      { geom: new THREE.BoxGeometry(0.74, 0.05, 0.08), color: p.trim, pos: [0, 0.02, 0] },
    ]);
    this.yaw.add(new THREE.Mesh(yoke, mat));
    this.pitch = new THREE.Group(); this.pitch.position.set(0, 0.36, 0); this.yaw.add(this.pitch);
    const dish = merged([
      { geom: new THREE.LatheGeometry([[0.02, 0], [0.12, 0.012], [0.22, 0.045], [0.3, 0.1]].map(([r, y]) => new THREE.Vector2(r, y)), 28), color: p.white, rot: [-Math.PI / 2, 0, 0], pos: [0, 0, -0.02] },
      { geom: new THREE.TorusGeometry(0.3, 0.01, 6, 28), color: p.gold, pos: [0, 0, -0.12] },
      { geom: new THREE.CylinderGeometry(0.006, 0.006, 0.36, 6), color: p.metal, pos: [0, 0, -0.2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.03, 10, 8), color: p.accent, pos: [0, 0, -0.38] },
      { geom: new THREE.CylinderGeometry(0.06, 0.08, 0.12, 12), color: p.metal, pos: [0, 0, 0.06], rot: [Math.PI / 2, 0, 0] },
    ]);
    this.pitch.add(new THREE.Mesh(dish, mat));
    // the signals: soft stars in the sky; the one you're hunting glows
    this.stars = L.sig.map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: p.bulb2 })); this.root.add(m); return m; });
    this.onStep(() => this._show());
  }

  // invisible grab points at the two crank hubs: walking up and taking a crank starts a turn
  makeItem(i) {
    const t = this.kit.thing(new THREE.SphereGeometry(0.01, 4, 3), 0xffffff, [0, CY, CZ], { type: 'ball', r: 0.01 }, { mass: 0.05 });
    t.mesh.visible = false;
    return this.item(t, { kind: 'crank', tool: true, radius: 0.04 });
  }
  _buildTray() { return new THREE.Group(); }
  slotPos(i) { return this.kit.toWorld([(i ? 1 : -1) * CX + CR, CY, CZ + 0.04]); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.az = 0; this.el = 30; this.cur = 0; this.hold = 0; this.errSum = 0; this.errT = 0; this.locks = []; this.beepT = 0;
    this.grips = [null, null];
    for (const c of this.cranks) c.ang = 0;
    this.lampMat.color.set(this.pal.dark); this.bar.scale.x = 1; this.detail = '';
    this._show();
  }
  get rt() { return this.t0 < 0 ? 0 : this.turnTime - this.t0; }

  // ------------------------------------------------------------------ the sky
  sigAt(i, t = this.rt) { const s = this.L.sig[i]; return { az: s[0] + s[2] * t, el: clamp(s[1] + s[3] * t, 8, 78) }; }
  // where the dish points: the cranks, plus the mast's sway on Gusty Mast
  aim(t = this.rt) {
    const w = this.L.sway;
    return w ? { az: this.az + w[0] * Math.sin(2 * Math.PI * t / w[1]), el: this.el + w[2] * Math.sin(2 * Math.PI * t / w[3] + 1) } : { az: this.az, el: this.el };
  }
  err(t = this.rt) {
    if (this.cur >= this.L.sig.length) return 99;
    const a = this.aim(t), s = this.sigAt(this.cur, t);
    return dirOf(a.az, a.el).angleTo(dirOf(s.az, s.el)) / D;
  }
  _show() {
    if (this.cur == null) { this.cur = 0; this.az = 0; this.el = 30; this.t0 = -1; this.turnTime = 0; this.locks = []; }   // before the first turn
    const a = this.aim();
    this.yaw.rotation.y = -a.az * D; this.pitch.rotation.x = a.el * D;
    for (const c of this.cranks) c.mesh.rotation.z = c.ang;
    const M = new V3(MAST.x, MAST.h + 0.36, MAST.z);
    this.L.sig.forEach((_, i) => {
      const s = this.sigAt(i), m = this.stars[i];
      m.position.copy(M).addScaledVector(dirOf(s.az, s.el), SKY);
      m.visible = i >= this.cur || this.state === 'idle';
      m.scale.setScalar(i === this.cur ? 1.3 + 0.25 * Math.sin(this.game.phys.time * 5) : 0.6);
      m.material.color.set(i === this.cur ? this.pal.bulb : this.pal.metal);
    });
    // the scope: the signal as seen from the dish's aim (1 degree = 6 mm), within 12 degrees
    const sg = this.cur < this.L.sig.length ? this.sigAt(this.cur) : null, e = this.err();
    this.blip.visible = !!sg && e < SCOPE && !this.ended;
    if (sg) {
      const dx = wrapA((sg.az - a.az) * D) / D * Math.cos(a.el * D), dy = sg.el - a.el;
      this.blip.position.set(clamp(dx, -SCOPE, SCOPE) * 0.006, CY + 0.08 + clamp(dy, -SCOPE, SCOPE) * 0.006, CZ - 0.2);
    }
  }

  // ------------------------------------------------------------------ hands on the cranks
  _hands() {
    for (const h of this.game.input.hands) {
      const g = this.grips[h.index];
      if (g) { if (!h.connected || h.up(g.btn) || this.state !== 'play') this.grips[h.index] = null; continue; }
      if (this.state !== 'play' || !h.connected || h.held || this.ended) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || (btn === 'trigger' && this.game.ui?.wants?.(h))) continue;
      const hp = this.kit.toLocal(h.holdPoint());
      const ci = this.cranks.findIndex((c, i) => !this.grips.some(x => x?.c === i) && hp.distanceTo(this.knob(c)) < 0.1);
      if (ci < 0) continue;
      this.grips[h.index] = { btn, c: ci, last: this._angle(this.cranks[ci], hp) };
      h.pulse(0.3, 25); this.game.audio?.play('pick', { pos: h.holdPoint() });
      if (this.t0 < 0) { this.t0 = this.turnTime; this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, CY, CZ]) }); }
    }
  }
  knob(c) { return new V3(c.c.x + Math.cos(c.ang) * CR, c.c.y + Math.sin(c.ang) * CR, CZ + 0.04); }
  _angle(c, hp) { return Math.atan2(hp.y - c.c.y, hp.x - c.c.x); }

  tick(dt) {
    if (this.state !== 'play') return;
    for (const h of this.game.input.hands) {
      const g = this.grips[h.index];
      if (!g) continue;
      const c = this.cranks[g.c], hp = this.kit.toLocal(h.holdPoint());
      if (Math.hypot(hp.x - c.c.x, hp.y - c.c.y) < 0.02) continue;   // a hand right over the hub can't turn it
      const a = this._angle(c, hp), da = wrapA(a - g.last);
      g.last = a; c.ang += da;
      if (this.ended) continue;
      if (g.c === 0) this.az = clamp(this.az - da * RATIO, -80, 80);
      else this.el = clamp(this.el - da * RATIO, 5, 80);
      if (Math.floor(c.ang / 0.5) !== Math.floor((c.ang - da) / 0.5)) h.pulse(0.08, 8);   // the gear clicks
    }
    if (this.t0 < 0 || this.ended) return;
    const rt = this.rt;
    this.bar.scale.x = Math.max(0.001, 1 - rt / ROUND);
    if (rt >= ROUND) return this._end();
    const e = this.err();
    // the beeps quicken and the cranks hum as you close in
    this.beepT -= dt;
    if (e < 25 && this.beepT <= 0) {
      this.beepT = 0.07 + 0.9 * clamp(e / 20, 0, 1);
      this.game.audio?.play('tick', { pos: this.kit.toWorld([0, CY + 0.1, CZ - 0.2]), strength: 0.35 });
      for (const h of this.game.input.hands) if (this.grips[h.index]) h.pulse(clamp(0.6 - e / 25, 0.05, 0.6), 18);
    }
    if (e < LOCK) {
      this.hold += dt; if (this.hold > SETTLE) { this.errSum += e * dt; this.errT += dt; }
      this.lampMat.color.set(this.pal.gold);
      if (this.hold >= HOLD) this._lock();
    } else { this.hold = 0; this.errSum = 0; this.errT = 0; this.lampMat.color.set(e < SCOPE ? this.pal.teal : this.pal.dark); }
  }
  _lock() {
    const mean = this.errSum / Math.max(1e-3, this.errT), centred = mean <= DEAD;
    const pts = 8 + Math.round(25 * clamp((LOCK - mean) / (LOCK - CENTRE), 0, 1) ** 2);
    const at = this.stars[this.cur].position.clone();
    this.locks.push(+mean.toFixed(2));
    this.log.push({ ev: 'lock', mean: +mean.toFixed(2), t: this.turnTime });
    this.award(pts, centred ? 'dead centre!' : 'locked', this.kit.toWorld([0, CY + 0.4, CZ - 0.3]));
    this.game.audio?.play(centred ? 'bell' : 'ding', { pos: this.kit.toWorld([0, CY + 0.2, CZ]) });
    void at;
    for (const h of this.game.input.hands) if (this.grips[h.index]) h.pulse(0.7, 80);
    this.cur++; this.hold = 0; this.errSum = 0; this.errT = 0;
    this.detail = `${this.locks.length} of ${this.L.sig.length} signals locked`;
    if (this.cur >= this.L.sig.length) this._end();
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    const at = this.kit.toWorld([0, CY + 0.6, CZ - 0.3]);
    if (this.locks.length === this.L.sig.length && this.locks.every(m => m <= DEAD)) { this.makeAce(at); this.detail = 'Every signal dead centre!'; }
    else if (this.locks.length < this.L.sig.length) this.game.audio?.play('buzzer', { pos: at });
    this.later(1.0, () => this.clear());
  }
  busy() { return false; }
  aimTargets() { return []; }
  finish() { this.grips = [null, null]; super.finish(); }

  // ------------------------------------------------------------------ a scripted player
  // Takes both cranks and winds them like a person reading the scope and the beeps: a moment late, with their own idea
  // of exactly where the centre is (they re-read it if a lock won't come), cranking faster the further off they are,
  // with a little tremble in the hands.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key])); P.delay = Math.max(0.03, P.delay);
    const handAt = (h, p) => this.kit.toWorld(p).sub(h.holdOffset.clone().applyQuaternion(this.rootQ));
    const sides = ['left', 'right'], hands = sides.map(s => d.hand(s));
    await Promise.all(sides.map((s, i) => d.move(s, handAt(hands[i], this.knob(this.cranks[i])), 0.5, this.rootQ.clone())));
    for (const s of sides) await d.set(s, 'grip', 1);
    await d.wait('left', 0.1);
    const ang = this.cranks.map(c => c.ang), hist = [];
    let sigI = -1, bias = { az: 0, el: 0 }, since = 0;
    const waves = [0, 1, 2, 3].map(() => ({ f: 1 + rnd() * 4, ph: rnd() * 6.3 }));
    await d.custom('left', (h, t, dt) => {
      if (!alive()) return true;
      if (this.cur !== sigI) { sigI = this.cur; since = 0; bias = { az: P.bias * g(), el: P.bias * g() }; }
      since += dt;
      if (since > 3.5) { since = 0; bias = { az: P.bias * g(), el: P.bias * g() }; }   // no lock yet: look again
      const s = this.sigAt(this.cur), a = this.aim();
      hist.push({ t, ea: wrapA((s.az + bias.az - a.az) * D) / D, ee: s.el + bias.el - a.el });
      while (hist.length > 2 && hist[1].t <= t - P.delay) hist.shift();
      const o = hist[0], o1 = hist[1] || o, k = o1.t > o.t ? P.ahead * P.delay / (o1.t - o.t) : 0;   // practised players read the drift and lead it
      o.pa = o.ea + (o1.ea - o.ea) * k; o.pe = o.ee + (o1.ee - o.ee) * k;
      // dish right = crank clockwise (angle down): the crank speed asked for each axis
      // on Gusty Mast a practised player feels the sway's rhythm and cranks against it
      const w = this.L.sway, ts = this.rt + P.delay, ffa = w ? w[0] * 2 * Math.PI / w[1] * Math.cos(2 * Math.PI * ts / w[1]) / RATIO * P.ahead : 0, ffe = w ? w[2] * 2 * Math.PI / w[3] * Math.cos(2 * Math.PI * ts / w[3] + 1) / RATIO * P.ahead : 0;
      const wa = clamp(-P.gain * o.pa + ffa, -P.wmax, P.wmax), we = clamp(-P.gain * o.pe + ffe, -P.wmax, P.wmax);
      ang[0] += wa * dt; ang[1] += we * dt;
      hands.forEach((hh, i) => {
        const j = waves[i * 2], k2 = waves[i * 2 + 1];
        const a2 = ang[i] + P.shake * Math.sin(j.f * 6.283 * t + j.ph) + P.shake * 0.5 * Math.sin(k2.f * 9 * t + k2.ph);
        const c = this.cranks[i].c;
        hh.pos.copy(handAt(hh, new V3(c.x + Math.cos(a2) * CR, c.y + Math.sin(a2) * CR, CZ + 0.04)));
        hh.quat.copy(this.rootQ); hh.aimPos.copy(hh.pos); hh.aimQuat.copy(hh.quat);
      });
      return false;
    });
    for (const s of sides) await d.set(s, 'grip', 0);
  }
}

// An Art Deco backdrop: a stepped panel with a gold sunburst on top
function deco(k, p, x, y, z, w, h) {
  k.box(w, h, 0.06, [x, y + h / 2, z], p.trim, {});
  k.box(w - 0.1, h - 0.1, 0.02, [x, y + h / 2, z + 0.035], p.wall, { ground: false });
  k.box(w * 0.72, 0.14, 0.06, [x, y + h + 0.07, z], p.trim, {});
  k.box(w * 0.46, 0.14, 0.06, [x, y + h + 0.21, z], p.trim, {});
  const cy = y + h + 0.28;
  for (let i = 0; i < 11; i++) { const a = Math.PI * (0.06 + 0.88 * i / 10); k.box(0.022, 0.3, 0.015, [x + Math.cos(a) * 0.24, cy + Math.sin(a) * 0.24, z + 0.04], p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
  k.cyl(0.1, 0.1, 0.03, [x, cy, z + 0.05], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false });
}

// STAR GAZER: a brass telescope on a stone mount in front of you, with a handle either side of its eyepiece end. Take
// the handles (grip, one hand or both) and swing it like a tiller: lower the handles and it looks higher, move them left
// and it looks right. A round lens at its eyepiece end, between the handles, shows a magnified patch of the sky
// (about 6 degrees across, with a ring in the middle). The sign names the next thing to find; find it and hold it in
// the middle ring for half a second: Jupiter's other big moons (Io, Ganymede, Callisto: you're standing on the fourth),
// a comet and a ringed planet, in order, before the time runs out (22 s from when you first take a handle).
// Real-life trick (stargazing): first sight along the tube to point roughly at the right spot (the targets are faint
// dots you can see in the real sky), then look in the lens and make small, slow moves; big swings at high
// magnification lose everything. A practised observer also checks the direction before swinging off.
// Here: the telescope turns exactly with your hands, eased over about 0.08 s (no drift, no jumps when you take or let go
// of a handle). The lens view is faked cheaply: no second camera. The few targets and a fixed field of about a thousand
// faint stars are placed inside the lens by their angle from where the telescope points (1.8 cm per degree), and
// whatever falls outside the lens is hidden: a handful of small meshes and one points mesh, only drawn while you play.
// Points: 10 for each target found. All five found: plus up to 30 for the time left (more the closer to par). ACE: all five in order under the
// layout's par time (shown on the sign).
// Layouts: Moon Tour (the three moons in a row, then the comet and the ringed planet), Comet Night (the comet drifts
// slowly across the sky: catch it where it is), Low Horizon (everything low down and spread wide).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.3, ROUND = 22, SKY = 40;
const PIVOT_Y = 1.3, PIVOT_Z = -0.62, BACK = 0.45, GRIP_W = 0.14, GRAB_R = 0.13;
const FOV = 3 * Math.PI / 180, LENS_R = 0.095, SCALE = LENS_R / FOV, CENTER = 0.55 * Math.PI / 180, HOLD = 0.5;
const YAW_MAX = 1.25, P_MIN = 0.03, P_MAX = 1.3, PTS = 10, BONUS = 30;
const deg = Math.PI / 180;
const tgt = (name, kind, az, el, drift = 0) => ({ name, kind, az: az * deg, el: el * deg, drift: drift * deg });
const LAYOUTS = [
  { name: 'Moon Tour', par: 11.4, targets: [tgt('Io', 'io', -24, 24), tgt('Ganymede', 'gan', -10, 29), tgt('Callisto', 'cal', 7, 34), tgt('the comet', 'comet', 30, 48), tgt('the ringed planet', 'saturn', 46, 22)] },
  { name: 'Comet Night', par: 12.7, targets: [tgt('the ringed planet', 'saturn', -34, 30), tgt('the comet', 'comet', -6, 52, 0.45), tgt('Callisto', 'cal', 22, 40), tgt('Io', 'io', 36, 26), tgt('Ganymede', 'gan', 12, 16)] },
  { name: 'Low Horizon', par: 12.8, targets: [tgt('Ganymede', 'gan', -52, 10), tgt('Io', 'io', -30, 7), tgt('the comet', 'comet', 0, 14), tgt('Callisto', 'cal', 34, 9), tgt('the ringed planet', 'saturn', 58, 12)] },
];
const dirOf = (yaw, pitch, out = new V3()) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
const lookQ = d => { const z = d.clone().negate(), x = new V3().crossVectors(new V3(0, 1, 0), z).normalize(); return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V3().crossVectors(z, x), z)); };
const hash = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted observers: rough pointing error (rad), how long to read the sign (s), swing speed (rad/s), how quickly it
// closes on the target in the lens (per s), hand tremor (rad)
const BOT = { rough: [0.085, 0.042, 0.032], read: [2.2, 0.75, 0.5], swing: [0.5, 0.85, 1.05], gain: [1.5, 2.8, 4.0], trem: [0.006, 0.003, 0.0012] };

export default class StarGazer extends Booth {
  static info = {
    id: 'telescope', name: 'Star Gazer', icon: 'telescope',
    how: 'Swing the telescope by its handles. Find each named thing in the sky and hold it in the lens ring.', ace: 'All five in order under par',
    items: 0, shell: { w: 3.0, d: 2.4, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const sand = p.sand ?? p.cream, stone = p.stone ?? p.metal;
    // raked sand, a low stone mount
    k.box(2.9, 0.02, 2.3, [0, 0.11, -0.6], sand, { ground: false });
    for (let i = 0; i < 5; i++) k.torus(0.5 + i * 0.22, 0.005, [0, 0.122, PIVOT_Z], new THREE.Color(sand).multiplyScalar(0.9).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 3, ground: false });
    k.cyl(0.14, 0.22, 0.5, [0, 0.36, PIVOT_Z], stone, { seg: 12, collide: true, mat: 'wood' });
    k.cyl(0.05, 0.06, PIVOT_Y - 0.66, [0, 0.61 + (PIVOT_Y - 0.66) / 2, PIVOT_Z], p.dark, { seg: 10 });
    // the sky targets as faint dots you can see with your own eyes
    this.tg = L.targets.map((t, i) => {
      const col = { io: p.yellow, gan: p.cream, cal: p.stone ?? p.metal, comet: p.teal, saturn: p.gold }[t.kind];
      const m = new THREE.Mesh(new THREE.SphereGeometry(t.kind === 'saturn' ? 0.24 : 0.17, 10, 8), new THREE.MeshBasicMaterial({ color: col }));
      this.root.add(m);
      return { ...t, i, col, m, az0: t.az };
    });
    // the telescope: a yoke that turns left and right, and the tube that tips up and down in it
    this.yoke = new THREE.Group(); this.root.add(this.yoke);
    const yk = new Kit(this.game, this.yoke, this);
    yk.box(0.3, 0.04, 0.08, [0, -0.08, 0], p.dark); for (const s of [-1, 1]) yk.box(0.03, 0.12, 0.06, [s * 0.13, -0.03, 0], p.dark);
    yk.commit();
    this.tube = new THREE.Group(); this.yoke.add(this.tube);
    const tk = new Kit(this.game, this.tube, this);
    tk.cyl(0.055, 0.045, 1.2, [0, 0, -0.15], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18 });
    tk.cyl(0.065, 0.065, 0.08, [0, 0, -0.72], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18 });
    for (const z of [-0.4, 0.1]) tk.torus(0.058, 0.008, [0, 0, z], p.dark, { seg: 18, tseg: 4 });
    tk.cyl(0.012, 0.012, 0.28, [0, 0, 0], p.dark, { rot: [0, 0, Math.PI / 2], seg: 8 });
    // the eyepiece end: a ring that holds the lens, and a handle either side of it
    tk.torus(LENS_R + 0.01, 0.012, [0, 0, BACK + 0.03], p.gold, { seg: 32, tseg: 6 });
    tk.box(0.04, 0.04, BACK - 0.05, [0, -0.07, BACK / 2], p.dark);
    for (const s of [-1, 1]) {
      tk.box(GRIP_W - 0.02, 0.02, 0.02, [s * (GRIP_W / 2 + 0.01), 0, BACK], p.dark);
      tk.cyl(0.02, 0.02, 0.11, [s * GRIP_W, 0, BACK], p.wood, { seg: 10 });
    }
    tk.commit();
    // the lens: a dark disc, a centre ring, and what it shows
    this.lens = new THREE.Group(); this.lens.position.set(0, 0, BACK + 0.031); this.tube.add(this.lens);
    this.lens.add(new THREE.Mesh(new THREE.CircleGeometry(LENS_R, 32), new THREE.MeshBasicMaterial({ color: 0x0a1020 })));
    const ring = new THREE.Mesh(new THREE.RingGeometry(SCALE * CENTER - 0.0015, SCALE * CENTER, 24), new THREE.MeshBasicMaterial({ color: p.bulb2, transparent: true, opacity: 0.6 }));
    ring.position.z = 0.003; this.lens.add(ring);
    this.ringMat = ring.material;
    this.view = this.tg.map(t => {
      const g = new THREE.Group(), r = t.kind === 'saturn' ? 0.009 : 0.007;
      g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshBasicMaterial({ color: t.col })));
      if (t.kind === 'saturn') { const rr = new THREE.Mesh(new THREE.RingGeometry(r * 1.4, r * 2.1, 24), new THREE.MeshBasicMaterial({ color: p.cream, side: THREE.DoubleSide })); rr.rotation.x = 1.1; g.add(rr); }
      if (t.kind === 'comet') { const tail = new THREE.Mesh(new THREE.ConeGeometry(r * 0.9, r * 7, 10), new THREE.MeshBasicMaterial({ color: p.teal, transparent: true, opacity: 0.5 })); tail.rotation.z = -0.8; tail.position.set(r * 2.4, r * 2.4, 0); g.add(tail); }
      g.position.z = 0.004; g.visible = false; this.lens.add(g);
      return g;
    });
    // a fixed field of faint stars (the same every time), shown only inside the lens
    this.stars = [];
    for (let i = 0; i < 1100; i++) this.stars.push(dirOf((hash(i) - 0.5) * 2.8, 0.02 + hash(i + 5000) * 1.3));
    this.starPts = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3), 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 0.0035 }));
    this.starPts.frustumCulled = false; this.starPts.position.z = 0.002; this.lens.add(this.starPts);
    this.yaw = this.tYaw = 0; this.pitch = this.tPitch = 0.35;
    this.holds = []; this.holdKey = ''; this.off = { y: 0, p: 0 };
  }
  _buildTray() { return new THREE.Group(); }
  busy() { return !this.cleared; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.rt = -1; this.ended = false; this.next = 0; this.onT = 0; this.found = []; this.holds = []; this.holdKey = '';
    this.yaw = this.tYaw = 0; this.pitch = this.tPitch = 0.35;
    this.pivot = new V3(0, PIVOT_Y + (this.fitY || 0), PIVOT_Z);
    this.yoke.position.copy(this.pivot);
    for (const t of this.tg) { t.az = t.az0; t.m.material.color.set(t.col); }
    this.detail = '';
    this._pose(); this._sky();
  }
  dir(yaw = this.yaw, pitch = this.pitch) { return dirOf(yaw, pitch); }
  tDir(t) { return dirOf(t.az, t.el); }
  // where handle s (-1 left, 1 right) is now (booth-local)
  gripAt(s) { return new V3(s * GRIP_W, 0, BACK).applyQuaternion(lookQ(this.dir())).add(this.pivot); }
  _pose() { this.yoke.rotation.set(0, -this.yaw, 0); this.tube.rotation.set(this.pitch, 0, 0); }
  // the angles that put the handles' middle at c (booth-local)
  anglesFor(c) { const w = this.pivot.clone().sub(c).normalize(); return { yaw: Math.atan2(w.x, -w.z), pitch: Math.asin(clamp(w.y, -1, 1)) }; }

  // ------------------------------------------------------------------ per frame: hands, the hunt, the lens
  tick(dt) {
    const play = this.state === 'play';
    for (const h of this.game.input.hands) {
      if (!h.connected || h.held || !play || this.ended) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || this.holds.some(x => x.hand === h)) continue;
      const hp = this.kit.toLocal(h.holdPoint());
      for (const s of [-1, 1]) {
        if (this.holds.some(x => x.s === s) || hp.distanceTo(this.gripAt(s)) > GRAB_R) continue;
        this.holds.push({ hand: h, btn, s });
        h.pulse(0.3, 25); this.game.audio?.play('pick', { pos: this.kit.toWorld(this.gripAt(s)) });
        if (this.rt < 0) { this.rt = 0; this._ask(); }
        break;
      }
    }
    this.holds = this.holds.filter(x => !(x.hand.up(x.btn) || !x.hand.connected || x.hand.held || !play));
    if (this.holds.length) {
      const q = lookQ(this.dir()), c = new V3();
      for (const x of this.holds) c.add(this.kit.toLocal(x.hand.holdPoint()).sub(new V3(x.s * GRIP_W, 0, 0).applyQuaternion(q)));
      const a = this.anglesFor(c.divideScalar(this.holds.length));
      const key = this.holds.map(x => x.s).join();
      if (key !== this.holdKey) { this.holdKey = key; this.off = { y: a.yaw - this.yaw, p: a.pitch - this.pitch }; }
      this.tYaw = clamp(a.yaw - this.off.y, -YAW_MAX, YAW_MAX); this.tPitch = clamp(a.pitch - this.off.p, P_MIN, P_MAX);
    } else this.holdKey = '';
    const k = 1 - Math.exp(-dt / 0.08);
    this.yaw += (this.tYaw - this.yaw) * k; this.pitch += (this.tPitch - this.pitch) * k;
    this._pose();
    if (play && this.rt >= 0 && !this.ended) {
      this.rt += dt;
      for (const t of this.tg) if (t.drift) t.az = t.az0 + t.drift * this.rt;
      const t = this.tg[this.next], off = this.offset(t);
      if (Math.hypot(off.u, off.v) < CENTER) {
        this.onT += dt;
        if (Math.floor(this.onT * 8) !== this._tk) { this._tk = Math.floor(this.onT * 8); for (const x of this.holds) x.hand.pulse(0.1, 12); }
        if (this.onT >= HOLD) this._found(t);
      } else this.onT = Math.max(0, this.onT - dt * 2);
      const left = Math.ceil(ROUND - this.rt);
      if (left <= 5 && left > 0 && left !== this._last) { this._last = left; this.game.audio?.play('tick', { pos: this.kit.toWorld(this.pivot), strength: 0.4 }); }
      if (this.rt >= ROUND) this._end();
    }
    this._sky(); this._lens();
  }
  idleTick() { this._lens(); }
  // a target's angle from where the telescope points: u to the right, v up (rad)
  offset(t, d = this.dir()) {
    const q = lookQ(d), x = new V3(1, 0, 0).applyQuaternion(q), y = new V3(0, 1, 0).applyQuaternion(q), td = this.tDir(t), f = td.dot(d);
    return { u: Math.atan2(td.dot(x), f), v: Math.atan2(td.dot(y), f), f };
  }
  _ask() {
    const t = this.tg[this.next];
    this.game.fx?.say?.(`Find ${t.name}`, this.kit.toWorld(this.pivot.clone().add(new V3(0, 0.45, 0))));
    this.game.audio?.play('bell', { pos: this.kit.toWorld(this.pivot), strength: 0.3 });
  }
  _found(t) {
    this.found.push(+this.rt.toFixed(1)); this.next++; this.onT = 0;
    const at = this.kit.toWorld(this.pivot.clone().add(new V3(0, 0.4, 0.2)));
    t.m.material.color.set(this.pal.bulb2);
    for (const x of this.holds) x.hand.pulse(0.5, 50);
    this.game.audio?.play('ding', { pos: at, strength: 0.6 });
    this.log.push({ ev: 'found', n: this.next, t: +this.rt.toFixed(2) });
    if (this.next >= this.tg.length) {
      if (this.rt <= this.L.par) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.detail = `All five in ${this.rt.toFixed(1)} s!`; }
      else {
        this.award(PTS, t.name, at);
        const bonus = Math.round(BONUS * clamp((ROUND - this.rt) / (ROUND - this.L.par), 0, 1) ** 2);
        if (bonus > 0) this.award(bonus, 'time', at.clone().add(new V3(0, 0.15, 0)));
        this.detail = `All five in ${this.rt.toFixed(1)} s`;
      }
      this.ended = true; this.later(1.4, () => this.clear());
      return;
    }
    this.award(PTS, t.name, at);
    this.detail = `${this.next} of ${this.tg.length} found`;
    this._ask();
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    this.game.audio?.play('buzzer', { pos: this.kit.toWorld(this.pivot) });
    this.detail = `${this.next} of ${this.tg.length} found`;
    this.later(0.8, () => this.clear());
  }
  _sky() { for (const t of this.tg) t.m.position.copy(this.tDir(t).multiplyScalar(SKY).add(this.pivot)); }
  // the lens: whatever sky lies within its 3 degrees, placed by angle
  _lens() {
    const on = this.state === 'play' || this.state === 'wrap';
    this.lens.children.forEach((c, i) => { if (i > 1) c.visible = on && c.visible; });
    if (!on) { this.starPts.visible = false; for (const v of this.view) v.visible = false; return; }
    const d = this.dir(), q = lookQ(d), x = new V3(1, 0, 0).applyQuaternion(q), y = new V3(0, 1, 0).applyQuaternion(q), lim = Math.cos(FOV * 1.5);
    this.tg.forEach((t, i) => {
      const o = this.offset(t, d), r = Math.hypot(o.u, o.v), v = this.view[i];
      v.visible = o.f > 0 && r < FOV * 0.97;
      if (v.visible) v.position.set(o.u * SCALE, o.v * SCALE, 0.004);
    });
    const pos = this.starPts.geometry.attributes.position; let n = 0;
    for (const s of this.stars) {
      const f = s.dot(d); if (f < lim) continue;
      const u = Math.atan2(s.dot(x), f), v = Math.atan2(s.dot(y), f);
      if (Math.hypot(u, v) > FOV * 0.97) continue;
      pos.setXYZ(n++, u * SCALE, v * SCALE, 0); if (n >= 60) break;
    }
    pos.needsUpdate = true; this.starPts.geometry.setDrawRange(0, n); this.starPts.visible = n > 0;
    this.ringMat.color.set(this.onT > 0 ? this.pal.gold : this.pal.bulb2);
  }
  aimTargets() { return this.tg.map(t => this.kit.toWorld(t.m.position)); }

  // ------------------------------------------------------------------ a scripted observer
  // Takes both handles. For each target: reads the sign, swings roughly toward it by eye (with an error by skill), then
  // looks in the lens: if the target isn't in view it searches in a widening spiral round where it looked; once it is,
  // it makes small corrections (with a lag and a hand tremor by skill) until it holds in the ring.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = Math.max(0.0005, bySkill(skill, BOT[key]));
    P.read *= Math.exp(0.3 * g()); P.swing *= Math.exp(0.2 * g()); P.rough *= Math.exp(0.3 * g());   // some turns go better than others
    const hq = this.kit.quatWorld([0, 0, 0]), L = d.hand('left');
    for (const [side, s] of [['left', -1], ['right', 1]]) {
      const h = d.hand(side);
      await d.move(side, this.kit.toWorld(this.gripAt(s)).sub(h.holdOffset.clone().applyQuaternion(hq)), 0.6, hq);
      await d.set(side, 'grip', 1); await d.wait(side, 0.05);
    }
    // the hands for a telescope direction (through the grab offsets)
    let cy = this.yaw, cp = this.pitch, ty = 0, tp = 0, n = -1, phase = '', pt = 0, sa = 0, tremY = 0, tremP = 0;
    const place = () => {
      const mid = this.pivot.clone().sub(dirOf(cy + this.off.y, cp + this.off.p).multiplyScalar(BACK));
      const qq = lookQ(dirOf(cy, cp));
      for (const [h, s] of [[L, -1], [d.hand('right'), 1]]) { const p = mid.clone().add(new V3(s * GRIP_W, 0, 0).applyQuaternion(qq)); h.pos.copy(this.kit.toWorld(p)).sub(h.holdOffset.clone().applyQuaternion(hq)); h.quat.copy(hq); h.aimPos.copy(h.pos); h.aimQuat.copy(hq); }
    };
    await d.custom('right', (h, t, dt) => {
      if (!alive()) return true;
      if (this.rt < 0) return false;
      if (n !== this.next) { n = this.next; phase = 'read'; pt = 0; }
      const tg = this.tg[n]; if (!tg) return true;
      pt += dt;
      tremY += (g() * P.trem - tremY) * Math.min(1, dt * 6); tremP += (g() * P.trem - tremP) * Math.min(1, dt * 6);
      if (phase === 'read' && pt > P.read) { phase = 'swing'; pt = 0; ty = tg.az + P.rough * g(); tp = clamp(tg.el + P.rough * g(), P_MIN, P_MAX); }
      else if (phase === 'swing') {
        const dy = ty - cy, dp = tp - cp, L2 = Math.hypot(dy, dp), st = P.swing * dt;
        if (L2 > st) { cy += dy * st / L2; cp += dp * st / L2; } else { cy = ty; cp = tp; phase = 'look'; pt = 0; sa = 0; }
      } else if (phase === 'look') {
        const o = this.offset(tg);
        if (Math.hypot(o.u, o.v) < FOV * 0.9 && o.f > 0) {
          // in the lens: small moves toward the middle (it sees the target where the lens shows it)
          const kk = Math.min(1, P.gain * dt);
          cy += o.u * kk; cp = clamp(cp + o.v * kk, P_MIN, P_MAX);
        } else {
          // not in view: a slow widening spiral round where it looked
          sa += dt * 2.2; const rr = 0.012 * sa;
          cy = ty + Math.cos(sa) * rr; cp = clamp(tp + Math.sin(sa) * rr, P_MIN, P_MAX);
          if (rr > 0.3) { phase = 'swing'; ty = tg.az + P.rough * 0.5 * g(); tp = clamp(tg.el + P.rough * 0.5 * g(), P_MIN, P_MAX); }
        }
      }
      const sy = cy, sp = cp; cy += tremY; cp += tremP; place(); cy = sy; cp = sp;
      return false;
    });
  }
}

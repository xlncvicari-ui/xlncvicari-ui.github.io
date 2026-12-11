// THRILL RIDES: the shared part of the four motion booths (bullride, surfwave, rocketrodeo, rapids). Not a booth itself
// (no id, never in a round): each ride file extends ThrillRide and writes its own scenery, motion and scoring.
// These are the only games in the fair that move your view on purpose, so they are opt-in (the Motion games setting)
// and each carries a big warning sign. What every ride shares:
//  - THE RIDE FRAME. `this.ride` is a group (bull, board, rocket, gondola) that moves and tilts round a pivot. While you
//    ride, the player rig is moved with it, relative to where it stood when the ride began (rig = ride now x ride at
//    rest^-1 x rig then), so at rest it is exactly where it was. It goes back EXACTLY in finish(), dispose(), and
//    whenever the booth goes idle (the state setter), with rig.locked off.
//  - COMFORT. Every motion goes through a limiter: tilt at most 25 degrees a second (roll, pitch and spin), 0.5 m/s of
//    travel, eased acceleration (no instant jerks), tilt capped at 24 degrees and travel at 0.8 m. Nothing shakes the
//    view on top. Comfort edges (rig.extraEdges) close in while you ride. Every ride starts at rest and builds up.
//    Being thrown is always a fade (0.35 s to black, back to where you stood, fade in), never a fall of the view.
//    Letting go of everything ends the ride the same gentle way.
//  - BALANCE. Your head's spot in the ride's own frame against where it should be: over the saddle, leaning so your
//    head stays under the real sky (when the ride tips left you lean right; LEVER x the real "up" seen from the ride)
//    and a little into each lurch (INERTIA x the ride's acceleration). Keep your free arm up (above your shoulder)
//    and the margin is 20% wider. Out of the margin the balance meter drains (faster the further out); inside, it
//    slowly refills. Empty = thrown. A bubble level on the ride shows the dot (you) and the middle (where to be).
//  - In the headless tests there is no rig: the head is `this.simHead` (in the ride frame), moved by the scripted rider.
import { THREE, V3, Q, clamp, rng, HEADLESS, FONT, rrect } from '../core/util.js';
import { Kit, merged } from '../core/kit.js';
import { Panel, css, wrap } from '../core/ui.js';
import { Booth } from './base.js';

export const RIDE = { ROT_V: 25 * Math.PI / 180, ROT_A: 1.0, MOVE_V: 0.5, MOVE_A: 1.2, TILT: 24 * Math.PI / 180, TRAVEL: 0.8, FADE: 0.35, EDGES: 0.35, GRAB: 0.2, GRACE: 0.35 };
const CH = ['x', 'y', 'z', 'roll', 'pitch', 'yaw'], ROT = { roll: 1, pitch: 1, yaw: 1 };
const UP = new V3(0, 1, 0), _v = new V3(), _q = new Q(), _m = new THREE.Matrix4();
export const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
export const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// a smooth 0..1..0 bump over u in [0, 1] (eases in and out: no jerks)
export const bump = u => u <= 0 || u >= 1 ? 0 : 0.5 - 0.5 * Math.cos(u * Math.PI * 2);
export const ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const pose0 = () => ({ x: 0, y: 0, z: 0, roll: 0, pitch: 0, yaw: 0 });

export class ThrillRide extends Booth {
  // A subclass sets in build(): this.ROUND (s), this.LEVER, this.INERTIA, this.TOL (m), this.handles (ride-local V3s, or
  // null = squeeze any grip), this.gaugeAt ([x, y, z] ride-local), and calls makeRide(pivot) first and finishRide() last.
  // It writes: target(t, out) the pose the ride heads for at ride time t; rideTick(t, dt) (optional);
  // score() -> { pts, ace, detail, label }; botExtra(t, P, rnd) (optional: extra lean the scripted rider wants).

  // the base never ends a turn on its own while you ride; and a booth that goes idle mid-ride gives you back
  get state() { return this._st; }
  set state(v) { this._st = v; if (v === 'idle' && this.rider) this._restore(); }
  _buildTray() { return new THREE.Group(); }

  makeRide(pivot) {
    this.PIVOT = pivot;
    this.ride = new THREE.Group(); this.ride.rotation.order = 'YXZ';
    this.ride.position.set(...pivot); this.root.add(this.ride);
    // the ride's own parts merge into one mesh that moves (no halos: those are drawn where things stand still)
    this.rk = new Kit(Object.create(this.game, { glowSink: { value: null } }), this.ride, this);
    this.cur = pose0(); this.vel = pose0(); this.tgt = pose0(); this.acc = new V3(); this._pv = new V3();
  }
  finishRide() {
    this.rk.commit();
    this.buildGauge();
    this._apply();
  }

  // ------------------------------------------------------------------ the warning sign and the bubble level
  // A tall board on two posts (hazard chevrons along the top, the world's trim), its words painted on a panel.
  buildWarning(x, z, yaw = 0, colors = null) {
    const k = this.kit, p = this.pal, c = colors || [p.yellow, p.dark];
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; this.root.add(g);
    const wk = new Kit(this.game, g, this);
    for (const s of [-1, 1]) { wk.cyl(0.035, 0.045, 2.05, [s * 0.55, 1.02, -0.03], p.post, { seg: 8, collide: true, mat: 'wood' }); wk.sphere(0.05, [s * 0.55, 2.1, -0.03], p.gold, { seg: 10 }); }
    wk.box(1.26, 0.92, 0.05, [0, 1.5, -0.06], p.trim, {});
    for (let i = 0; i < 9; i++) wk.box(0.1, 0.09, 0.012, [-0.56 + i * 0.14, 1.9, -0.03], c[i % 2], { rot: [0, 0, 0.6] });
    wk.box(1.3, 0.04, 0.07, [0, 1.95, -0.05], p.gold, {});
    wk.commit();
    const W = 1.14, H = 0.78;
    const panel = new Panel(this.game.ui, W, H, x2 => {
      const cw = W * 400, ch = H * 400;
      x2.fillStyle = css(p.cream); rrect(x2, 6, 6, cw - 12, ch - 12, 26); x2.fill();
      x2.lineWidth = 10; x2.strokeStyle = css(c[0]); x2.stroke();
      x2.fillStyle = css(p.dark); x2.textAlign = 'center'; x2.textBaseline = 'middle';
      x2.font = `700 ${ch * 0.15}px ${FONT}`; x2.fillText('⚠ MOTION RIDE', cw / 2, ch * 0.18);
      x2.font = `600 ${ch * 0.088}px ${FONT}`; wrap(x2, "You'll be moved. Skip it if you feel queasy.", cw / 2, ch * 0.42, cw * 0.86, ch * 0.11);
      x2.font = `500 ${ch * 0.068}px ${FONT}`; x2.fillStyle = css(p.trim);
      wrap(x2, 'Let go of everything to stop at any time. Best sitting still and calm.', cw / 2, ch * 0.74, cw * 0.86, ch * 0.085);
    });
    panel.mesh.position.set(0, 1.47, -0.025); g.add(panel.mesh);
    this.warnPanel = panel;
  }
  // The bubble level in front of you on the ride: a rim, a cross, a soft green middle, the dot (you), and a meter ring.
  buildGauge() {
    const p = this.pal, at = this.gaugeAt || [0, 0.4, -0.45];
    const g = this.gauge = new THREE.Group(); g.position.set(...at); g.rotation.x = -0.85; this.ride.add(g);
    g.add(new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.1, 0.105, 0.025, 28), color: p.dark, rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.1, 0.009, 6, 28), color: p.gold, pos: [0, 0, 0.013] },
      { geom: new THREE.CylinderGeometry(0.045, 0.045, 0.004, 24), color: p.green, rot: [Math.PI / 2, 0, 0], pos: [0, 0, 0.014], glow: true },
      { geom: new THREE.BoxGeometry(0.17, 0.003, 0.003), color: p.cream, pos: [0, 0, 0.017] },
      { geom: new THREE.BoxGeometry(0.003, 0.17, 0.003), color: p.cream, pos: [0, 0, 0.017] },
    ]), this.game.material(0, 'vertex')));
    this.dotMat = new THREE.MeshBasicMaterial({ color: p.white });
    this.dot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 8), this.dotMat); this.dot.position.z = 0.025; g.add(this.dot);
    this.meterMat = new THREE.MeshBasicMaterial({ color: p.green });
    this.meter = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.014, 0.008).translate(0.1, 0, 0), this.meterMat); this.meter.position.set(-0.1, -0.135, 0.012); g.add(this.meter);
    const well = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.026, 0.006), this.game.material(p.dark, 'matte')); well.position.set(0, -0.135, 0.004); g.add(well);
    this.colOk = new THREE.Color(p.green); this.colMid = new THREE.Color(p.gold); this.colBad = new THREE.Color(p.red);
  }
  _drawGauge() {
    if (!this.dot) return;
    const T = this.tolNow || this.TOL || 0.1, e = this.errV || { x: 0, z: 0 }, s = 0.045 / T;
    let dx = e.x * s * (this.gaugeX ?? 1), dy = -e.z * s; const r = Math.hypot(dx, dy); if (r > 0.095) { dx *= 0.095 / r; dy *= 0.095 / r; }
    this.dot.position.x = dx; this.dot.position.y = dy;
    const k = clamp((this.err || 0) / T, 0, 2);
    this.dotMat.color.copy(k < 1 ? this.colOk : this.colMid).lerp(k < 1 ? this.colMid : this.colBad, k < 1 ? k * 0.6 : k - 1);
    const m = clamp(this.m ?? 1, 0, 1);
    this.meter.scale.x = Math.max(0.01, m);
    this.meterMat.color.copy(m > 0.5 ? this.colOk : this.colMid).lerp(m > 0.5 ? this.colOk : this.colBad, m > 0.5 ? 0 : 1 - m * 2);
  }

  // ------------------------------------------------------------------ a turn
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this._restore();
    this.phase = 'wait'; this.rt = 0; this.m = 1; this.clean = 0; this.red = false; this.err = 0; this.errV = { x: 0, z: 0 };
    this.held = new Set(); this.graceT = 0; this.why = ''; this.endT = 0; this.detail = '';
    this.pivot = new V3(this.PIVOT[0], this.PIVOT[1] + (this.fitY || 0) * 0.8, this.PIVOT[2]);
    Object.assign(this.cur, pose0()); Object.assign(this.vel, pose0()); Object.assign(this.tgt, pose0()); this.acc.set(0, 0, 0);
    this._apply();
    this.simHead = new V3(0, (this.eye || 1.6) - this.pivot.y, 0);
    this.h0 = this.simHead.clone(); this.lean = new V3(); this.needV = new V3(); this.needLog = [];
    this.setupRide?.();
    this._drawGauge();
  }
  busy() { return this.state === 'play' && !this.cleared; }
  handleWorld(i, out = new V3()) { return this.ride.localToWorld(out.copy(this.handles[i])); }
  headLocal(out = new V3()) {
    if (this.game.rig?.head) { this.ride.updateMatrixWorld(true); return this.ride.worldToLocal(this.game.rig.head(out)); }
    return out.copy(this.simHead);
  }

  tick(dt) {
    if (this.state !== 'play') return;
    if (this.phase === 'wait') { if (this._grabs()) this._start(); return; }
    if (this.phase !== 'ride') { this._apply(); return; }
    this._grabs();
    // holding on: a hand on a handle (any grip on the board rides) with a short grace to swap hands
    if (!this.held.size) { this.graceT += dt; if (this.graceT > RIDE.GRACE) return this._end('letgo'); } else this.graceT = 0;
    this.rt += dt;
    this.target(this.rt, this.tgt);
    this._limit(dt);
    this._apply();
    this._carry();
    this.rideTick?.(this.rt, dt);
    if (this.phase !== 'ride') return;
    this._balance(dt);
    this._drawGauge();
    if (this.game.rig) this.game.rig.extraEdges = RIDE.EDGES + 0.25 * clamp(this.rt / this.ROUND, 0, 1);
    if (this.rt >= this.ROUND) this._end('done');
  }
  idleTick() { if (this.rider && this.state === 'idle') this._restore(); }

  // which hands are on: a grip near a handle (or anywhere, for a board with no handles)
  _grabs() {
    for (const h of this.game.input.hands) {
      if (!h.connected) continue;
      if (this.held.has(h) && !h.gripOn) { this.held.delete(h); continue; }
      if (this.held.has(h) || !h.gripOn) continue;
      if (!this.handles) { if (h.down('grip') || this.phase === 'wait') this.held.add(h); continue; }
      const hp = this.ride.worldToLocal(h.holdPoint());
      if (this.handles.some(c => c.distanceTo(hp) < RIDE.GRAB)) { this.held.add(h); h.pulse(0.35, 30); }
    }
    return this.held.size > 0;
  }
  _start() {
    this.phase = 'ride'; this.rt = 0;
    this.h0 = this.headLocal(new V3());
    const rig = this.game.rig;
    if (rig?.group) {
      this.ride.updateMatrixWorld(true); rig.group.updateMatrixWorld(true);
      this.rider = { pos: rig.group.position.clone(), quat: rig.group.quaternion.clone(), scale: rig.group.scale.clone(), edges: rig.extraEdges || 0,
        rel: this.ride.matrixWorld.clone().invert().multiply(rig.group.matrixWorld) };
      rig.locked = true; rig.extraEdges = RIDE.EDGES;
    }
    this.game.audio?.play('whistle', { pos: this.ride.getWorldPosition(new V3()) });
    this.game.fx?.say?.(this.startLine || 'Hold on! Lean to keep the dot in the middle.', this.kit.toWorld([0, 2.1, -0.9]));
    this.log.push({ ev: 'start', t: +this.turnTime.toFixed(2) });
  }
  // the rig rides along: rig = ride now x (ride at the start)^-1 x rig at the start
  _carry() {
    const rig = this.game.rig, R = this.rider;
    if (!rig?.group || !R) return;
    _m.multiplyMatrices(this.ride.matrixWorld, R.rel);
    const parent = rig.group.parent;
    if (parent && parent !== this.game.scene) { parent.updateMatrixWorld(true); _m.premultiply(parent.matrixWorld.clone().invert()); }
    _m.decompose(rig.group.position, rig.group.quaternion, _v);
    rig.group.updateMatrixWorld(true);
  }
  _restore() {
    const rig = this.game.rig, R = this.rider;
    this.rider = null;
    if (!rig?.group || !R) return;
    rig.group.position.copy(R.pos); rig.group.quaternion.copy(R.quat); rig.group.scale.copy(R.scale);
    rig.group.updateMatrixWorld(true);
    rig.locked = false; rig.extraEdges = R.edges;
  }

  // ---- the comfort limiter: every channel eases toward its target, with capped speed and acceleration
  _limit(dt) {
    const c = this.cur, v = this.vel, t = this.tgt;
    this._pv.set(v.x, v.y, v.z);
    for (const k of CH) {
      const rot = ROT[k], vmax = rot ? RIDE.ROT_V : RIDE.MOVE_V, amax = rot ? RIDE.ROT_A : RIDE.MOVE_A;
      const want = clamp((t[k] - c[k]) * 3.2, -vmax, vmax);
      v[k] += clamp(want - v[k], -amax * dt, amax * dt);
      c[k] += v[k] * dt;
    }
    for (const k of ['roll', 'pitch']) if (Math.abs(c[k]) > RIDE.TILT) { c[k] = Math.sign(c[k]) * RIDE.TILT; v[k] = 0; }
    const d = Math.hypot(c.x, c.y, c.z);
    if (d > RIDE.TRAVEL) { const s = RIDE.TRAVEL / d; c.x *= s; c.y *= s; c.z *= s; }
    const a = _v.set(v.x, v.y, v.z).sub(this._pv).divideScalar(Math.max(dt, 1e-3));
    this.acc.lerp(a, Math.min(1, dt * 10));
  }
  _apply() {
    const c = this.cur, P = this.pivot || new V3(...this.PIVOT);
    this.ride.position.set(P.x + c.x, P.y + c.y, P.z + c.z);
    this.ride.rotation.set(c.pitch, c.yaw, c.roll, 'YXZ');
    this.ride.updateMatrixWorld(true);
  }
  // where your head should lean (ride frame, metres from where it started): the real "up" seen from the ride, and a
  // little into the ride's acceleration
  need(out = new V3()) {
    _q.copy(this.ride.quaternion).invert();
    const u = _v.copy(UP).applyQuaternion(_q);
    const ax = this.acc.clone().applyQuaternion(_q);
    out.set(this.LEVER * u.x + this.INERTIA * ax.x, 0, this.LEVER * u.z + this.INERTIA * ax.z);
    this.needExtra?.(out);
    return out;
  }
  armUp() {
    for (const h of this.game.input.hands) {
      if (!h.connected || this.held.has(h) || this.armBusy?.(h)) continue;
      if (this.ride.worldToLocal(h.holdPoint()).y > this.h0.y - 0.3) return true;
    }
    return false;
  }
  _balance(dt) {
    const hd = this.headLocal(new V3());
    this.lean.set(hd.x - this.h0.x, 0, hd.z - this.h0.z);
    this.need(this.needV);
    this.needLog.push(this.rt, this.needV.x, this.needV.z); if (this.needLog.length > 900) this.needLog.splice(0, 3);
    const ex = this.lean.x - this.needV.x, ez = this.lean.z - this.needV.z, err = this.errOf ? this.errOf(ex, ez) : Math.hypot(ex, ez);
    const tol = this.tolNow = this.TOL * (this.armUp() ? 1.2 : 1) * (this.tolScale?.() ?? 1);
    this.err = err; this.errV = { x: ex, z: ez };
    if (err > tol) {
      this.m -= (0.3 + 1.5 * Math.min(2, (err - tol) / tol)) * dt;
      if ((this.wob = (this.wob || 0) + dt) > 0.25) { this.wob = 0; for (const h of this.held) h.pulse(0.25, 25); }
    } else if (err < tol * 0.7) this.m = Math.min(1, this.m + 0.1 * dt);
    if (err < tol * 0.5) this.clean += dt;
    if (this.m < (this.RED ?? 0.35)) this.red = true;
    if (this.m <= 0) this._end('thrown');
  }
  // the past need (for the scripted rider's reaction time)
  needAt(t, out) {
    const L = this.needLog; out.set(0, 0, 0);
    for (let i = L.length - 3; i >= 0; i -= 3) if (L[i] <= t) return out.set(L[i + 1], 0, L[i + 2]);
    return out;
  }

  // ---- the end: done, thrown or let go. A fade, the ride back at rest, you back where you stood, fade in.
  _end(why) {
    if (this.phase === 'over') return;
    this.phase = 'over'; this.why = why; this.endT = this.rt;
    for (const k of CH) this.vel[k] = 0;
    const at = this.kit.toWorld([0, 2.0, -0.9]);
    if (why === 'done') this.game.audio?.play('bell', { pos: at });
    else { this.game.audio?.play('thunk', { pos: at, strength: 0.5 }); this.game.fx?.burst?.('dust', this.kit.toWorld([0.6, 0.15, this.PIVOT[2]]), this.pal.cream); }
    for (const h of this.game.input.hands) h.pulse(why === 'thrown' ? 0.6 : 0.3, 90);
    this.log.push({ ev: 'end', why, t: +this.rt.toFixed(2) });
    const back = () => { Object.assign(this.cur, pose0()); this._apply(); this._restore(); this.onRest?.(); };
    const rig = this.game.rig;
    if (rig?.fadeTo && !this.game.headless) rig.fadeTo(1, () => { back(); rig.fadeTo(0); }, RIDE.FADE);
    else back();
    const S = this.score();
    this.detail = S.detail;
    if (S.ace) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); }
    else if (S.pts > 0) this.later(0.5, () => this.award(Math.min(99, Math.round(S.pts)), S.label || '', at));
    this.game.fx?.say?.(why === 'thrown' ? (this.thrownLine || 'Thrown! Soft landing.') : why === 'letgo' ? 'Ride over: you let go.' : 'You rode it out!', this.kit.toWorld([0, 2.3, -1.1]));
    this.later(1.4, () => this.clear());
  }
  finish() { this._restore(); super.finish(); }
  dispose() { this._restore(); super.dispose(); }

  // ------------------------------------------------------------------ the scripted rider
  // Holds a handle (or a grip), leans its head toward the need it saw a reaction time ago (with a gain, wobble and the
  // odd lapse by skill), keeps the free arm up (or not), and rides until the end.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && this.phase !== 'over';
    const g = gaussOf(rnd), P = { skill };
    for (const key in this.BOT) P[key] = Math.max(0, bySkill(skill, this.BOT[key]));
    const side = this.side === -1 ? 'left' : 'right', other = side === 'left' ? 'right' : 'left';
    const handOff = s => d.hand(s).holdOffset.clone().applyQuaternion(d.hand(s).quat);
    const hi = this.handles ? (this.botHandle ?? 0) : -1;
    const at = () => hi >= 0 ? this.handleWorld(hi).sub(handOff(side)) : this.ride.localToWorld(new V3(0.2 * (this.side || 1), this.h0.y - 0.55, -0.2));
    await d.move(side, at(), 0.5);
    await d.set(side, 'grip', 1);
    const armUp = rnd() < P.arm, lean = new V3(), noise = new V3(), want = new V3(), nd = new V3();
    let lapse = 0, lapseV = new V3(), last = 0;
    const hold = d.custom(side, h => {
      if (!alive()) return true;
      if (!(this.phase === 'ride' && this.botHold?.(h, P, rnd))) { h.pos.copy(at()); h.quat.copy(this.ride.getWorldQuaternion(new Q())); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat); }
      h.grip = 1;
      if (this.phase !== 'ride') return false;
      const t = this.rt, dt = Math.max(1e-3, t - last); last = t;
      if (lapse > 0) lapse -= dt; else if (rnd() < P.lapse * dt) { lapse = 0.5 + rnd() * 0.7; lapseV.set(g(), 0, g()).setLength(0.08 + rnd() * P.drift); }
      noise.multiplyScalar(Math.exp(-dt / 0.6)).addScaledVector(new V3(g(), 0, g()), P.noise * Math.sqrt(2 * dt / 0.6));
      this.needAt(t - P.lag, nd);
      want.copy(nd).multiplyScalar(P.gain).add(noise);
      this.botExtra?.(t, P, want, rnd);
      if (lapse > 0) want.add(lapseV);
      lean.lerp(want, 1 - Math.exp(-dt / P.tau));
      this.simHead.set(this.h0.x + lean.x, this.h0.y, this.h0.z + lean.z);
      if (P.quit && t > P.quit) h.grip = 0;
      return false;
    });
    const free = d.custom(other, h => {
      if (!alive()) return true;
      if (this.botFree?.(h, P, rnd)) return false;
      const s = other === 'left' ? -1 : 1;
      h.pos.copy(this.ride.localToWorld(new V3(s * 0.35, armUp ? this.h0.y + 0.05 : this.h0.y - 0.75, -0.05)));
      h.aimPos.copy(h.pos); h.grip = 0;
      return false;
    });
    await Promise.all([hold, free]);
    await d.set(side, 'grip', 0);
  }
}

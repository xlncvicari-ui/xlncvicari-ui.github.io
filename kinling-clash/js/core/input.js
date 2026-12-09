// Hands. Three sources feed the same two Hand objects, so every booth works the same way with each:
//  - 'xr'      a real Quest: grip and aim poses from WebXR, buttons from the xr-standard gamepad
//  - 'driver'  scripted hands (the tests, the bots that show how a booth is played, the desktop "click to throw")
// Booths only ever read hand.pos / hand.quat / hand.aim* / buttons / edges, and call hand.pulse() for haptics.
import { THREE, V3, Q, clamp } from './util.js';
import { Tracker } from './throw.js';

const ON = 0.55, OFF = 0.35;   // trigger/grip thresholds with a gap, so a half squeeze doesn't flicker
const FWD = new V3(0, 0, -1);

export class Hand {
  constructor(i) {
    this.index = i;
    this.side = i === 0 ? 'left' : 'right';
    this.connected = false;
    this.pos = new V3(); this.quat = new Q();          // grip pose, world
    this.aimPos = new V3(); this.aimQuat = new Q(); this.aimDir = new V3(0, 0, -1);
    this.rtVel = null; this.rtAng = null;              // the headset's own velocity, world (when it reports one)
    this.trigger = 0; this.grip = 0;
    this.a = false; this.b = false; this.stickBtn = false;
    this.stick = { x: 0, y: 0 };
    this._prev = { trigger: false, grip: false, a: false, b: false, stickBtn: false };
    this.edges = {};                                   // e.g. edges.triggerDown, edges.gripUp, edges.aDown
    this.tracker = new Tracker();
    this.holdOffset = new V3(0, -0.01, -0.045);        // where a held object sits in the grip frame
    this.held = null;                                  // the Item in this hand
    this.holdBtn = null;                               // 'grip' or 'trigger': the one that picked it up
    this.pulses = 0;                                   // haptic count (tests read it)
    this.gamepad = null;
    this.visible = true;
  }
  get triggerOn() { return this._prev.trigger; }
  get gripOn() { return this._prev.grip; }
  down(name) { return !!this.edges[name + 'Down']; }
  up(name) { return !!this.edges[name + 'Up']; }
  holdPoint(out = new V3()) { return out.copy(this.holdOffset).applyQuaternion(this.quat).add(this.pos); }
  pulse(strength = 0.5, ms = 40) {
    this.pulses++;
    const act = this.gamepad?.hapticActuators?.[0];
    try { if (act?.pulse) act.pulse(clamp(strength, 0, 1), ms); else this.gamepad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength }); } catch { }
  }
  _edges() {
    const now = {
      trigger: this._prev.trigger ? this.trigger > OFF : this.trigger > ON,
      grip: this._prev.grip ? this.grip > OFF : this.grip > ON,
      a: this.a, b: this.b, stickBtn: this.stickBtn,
    };
    this.edges = {};
    for (const k in now) {
      if (now[k] && !this._prev[k]) this.edges[k + 'Down'] = true;
      if (!now[k] && this._prev[k]) this.edges[k + 'Up'] = true;
    }
    this._prev = now;
  }
}

export class Input {
  constructor() {
    this.hands = [new Hand(0), new Hand(1)];
    this.mode = 'driver';
    this.driver = new HandDriver(this);
    this.time = 0;
    this.xr = null;          // { renderer, rig, grips:[], rays:[], sources:[] }
    this.dominant = 1;       // right-handed by default (a player setting)
  }
  get left() { return this.hands[0]; }
  get right() { return this.hands[1]; }

  // Wire up WebXR controllers. rig: the Object3D the camera and controllers live in.
  attachXR(renderer, rig) {
    const x = { renderer, rig, grips: [], rays: [], src: [null, null] };
    for (let i = 0; i < 2; i++) {
      const grip = renderer.xr.getControllerGrip(i), ray = renderer.xr.getController(i);
      rig.add(grip); rig.add(ray);
      x.grips.push(grip); x.rays.push(ray);
      const set = e => { x.src[i] = e.data; };
      grip.addEventListener('connected', set); ray.addEventListener('connected', set);
      grip.addEventListener('disconnected', () => { x.src[i] = null; });
    }
    this.xr = x;
  }

  update(dt) {
    this.time += dt;
    if (this.mode === 'xr' && this.xr) this._readXR();
    else this.driver.update(dt);
    const p = new V3();
    for (const h of this.hands) {
      h._edges();
      h.aimDir.copy(FWD).applyQuaternion(h.aimQuat);
      let rt = null;
      if (h.rtVel) {
        // velocity of the held point = hand velocity + spin x lever arm
        rt = h.rtVel.clone();
        if (h.rtAng) rt.add(new V3().crossVectors(h.rtAng, h.holdPoint(p).sub(h.pos)));
      }
      h.tracker.push(this.time, h.holdPoint(p), h.quat, rt);
    }
  }

  _readXR() {
    const x = this.xr, rq = new Q(), m = new THREE.Matrix4();
    x.rig.updateMatrixWorld(true);
    x.rig.getWorldQuaternion(rq);
    for (const h of this.hands) h.connected = false;
    for (let i = 0; i < 2; i++) {
      const src = x.src[i];
      if (!src || !src.gamepad || (src.handedness !== 'left' && src.handedness !== 'right')) continue;
      const h = this.hands[src.handedness === 'left' ? 0 : 1];
      const grip = x.grips[i], ray = x.rays[i];
      h.connected = true;
      h.gamepad = src.gamepad;
      h.visible = grip.visible;
      grip.updateMatrixWorld(true); ray.updateMatrixWorld(true);
      grip.matrixWorld.decompose(h.pos, h.quat, new V3());
      ray.matrixWorld.decompose(h.aimPos, h.aimQuat, new V3());
      h.rtVel = grip.hasLinearVelocity ? grip.linearVelocity.clone().applyQuaternion(rq) : null;
      h.rtAng = grip.hasAngularVelocity ? grip.angularVelocity.clone().applyQuaternion(rq) : null;
      const b = src.gamepad.buttons, ax = src.gamepad.axes;
      h.trigger = b[0]?.value || 0;
      h.grip = b[1]?.value || 0;
      h.stickBtn = !!b[3]?.pressed;
      h.a = !!b[4]?.pressed;      // A on right, X on left
      h.b = !!b[5]?.pressed;      // B on right, Y on left
      h.stick.x = ax[2] || 0; h.stick.y = ax[3] || 0;
      void m;
    }
  }
}

// ------------------------------------------------------------------------------------------------ scripted hands
// Commands run one after another per hand and return promises, so a bot reads like a list of moves:
//   await d.grab('right', ball); await d.throwVel('right', v);
export class HandDriver {
  constructor(input) {
    this.input = input;
    this.q = { left: [], right: [] };
    this.cur = { left: null, right: null };
  }
  hand(side) { return this.input.hands[side === 'left' ? 0 : 1]; }
  get busy() { return !!(this.cur.left || this.cur.right || this.q.left.length || this.q.right.length); }
  clear() { for (const s of ['left', 'right']) { this.q[s].length = 0; this.cur[s]?.resolve(); this.cur[s] = null; } }

  _push(side, task) {
    return new Promise(resolve => { task.resolve = resolve; task.t = 0; this.q[side].push(task); });
  }
  update(dt) {
    for (const side of ['left', 'right']) {
      const h = this.hand(side);
      h.connected = true;
      if (!this.cur[side] && this.q[side].length) this.cur[side] = this.q[side].shift();
      const task = this.cur[side];
      if (!task) continue;
      task.t += dt;
      const done = task.step(h, task.t, dt);
      if (done) { this.cur[side] = null; task.resolve(); }
    }
  }

  // ---- commands
  pose(side, pos, quat) {
    const h = this.hand(side);
    h.pos.copy(pos); if (quat) h.quat.copy(quat);
    h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
  }
  set(side, btn, value) {
    return this._push(side, { step: h => { if (btn === 'trigger' || btn === 'grip') h[btn] = value ? 1 : 0; else h[btn] = !!value; return true; } });
  }
  wait(side, sec) { return this._push(side, { step: (h, t) => t >= sec }); }
  move(side, to, dur = 0.4, quat = null) {
    let from = null, q0 = null;
    return this._push(side, {
      step: (h, t) => {
        if (!from) { from = h.pos.clone(); q0 = h.quat.clone(); }
        const k = Math.min(1, t / dur), e = k * k * (3 - 2 * k);
        h.pos.lerpVectors(from, to, e);
        if (quat) h.quat.slerpQuaternions(q0, quat, e);
        h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        return k >= 1;
      }
    });
  }
  // Point the aim ray from `from` toward `target` (for menus, the teleport arc, the remote grab).
  aim(side, target, dur = 0.2) {
    return this._push(side, {
      step: (h, t) => {
        const m = new THREE.Matrix4().lookAt(h.pos, target, new V3(0, 1, 0));
        h.aimQuat.setFromRotationMatrix(m); h.aimPos.copy(h.pos);
        return t >= dur;
      }
    });
  }
  // Walk the hand so the held point arrives at the item, squeeze, lift.
  async grab(side, item, ready = null, btn = 'grip') {
    const h = this.hand(side);
    const target = item.position.clone().sub(h.holdOffset.clone().applyQuaternion(h.quat));
    await this.move(side, target, 0.35);
    await this.set(side, btn, 1);
    await this.wait(side, 0.08);
    if (ready) await this.move(side, ready, 0.35);
  }
  // A throw whose hand speed peaks at `v` (m/s, world) at the release point, with a bell-shaped speed curve like a real arm,
  // letting go `late` seconds after the peak. `at` is where the held point should be at the peak (default: here + the windup).
  throwVel(side, v, { dur = 0.3, late = 0.012, follow = 0.16, btn = null, spin = null } = {}) {
    const dir = v.clone(), V = v.length();
    if (V < 1e-6) return this.set(side, btn || 'grip', 0);
    let p0 = null, released = false, q0 = null;
    const a = Math.PI / 2 / dur;
    return this._push(side, {
      step: (h, t, dt) => {
        if (!p0) { p0 = h.pos.clone().addScaledVector(dir, -dur / 2); h.pos.copy(p0); q0 = h.quat.clone(); return false; }
        let s;   // distance travelled along dir divided by |v| ... we move by speed*dt
        if (t <= dur) s = (t / 2 - Math.sin(2 * a * t) / (4 * a));
        else { const u = Math.min(t - dur, follow), b = Math.PI / 2 / follow; s = dur / 2 + (u / 2 + Math.sin(2 * b * u) / (4 * b)); }
        h.pos.copy(p0).addScaledVector(dir, s);
        if (spin) h.quat.copy(q0).premultiply(new Q().setFromAxisAngle(spin.clone().normalize(), spin.length() * t));
        h.aimPos.copy(h.pos);
        if (!released && t >= dur + late) {
          released = true;
          const b2 = btn || h.holdBtn || 'grip';
          h[b2] = 0; if (!btn) { h.grip = 0; h.trigger = 0; }
        }
        return t >= dur + follow;
      }
    });
  }
  // Sweep the hand along a path (array of points), for swings: hits come from the hand's real speed.
  path(side, points, dur, quats = null) {
    const n = points.length - 1;
    return this._push(side, {
      step: (h, t) => {
        const k = Math.min(1, t / dur) * n, i = Math.min(n - 1, Math.floor(k)), f = k - i;
        h.pos.lerpVectors(points[i], points[i + 1], f);
        if (quats) h.quat.slerpQuaternions(quats[i], quats[i + 1], f);
        h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        return t >= dur;
      }
    });
  }
  // Any custom motion: fn(hand, t, dt) returns true when done.
  custom(side, fn) { return this._push(side, { step: fn }); }
}

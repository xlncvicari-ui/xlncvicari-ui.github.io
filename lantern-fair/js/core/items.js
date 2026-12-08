// Things you pick up: balls, rings, bean bags, darts, mallets, rods.
// Resting in the tray they float in place (kinematic). Held, they follow the hand every physics step (interpolated, so a
// held mallet has real speed when it hits a mole). Let go, they become normal physics objects with the throw velocity.
import { THREE, V3, Q, clamp } from './util.js';
import { Phys, GROUP_ITEM, GROUP_HELD, GROUP_TOOL } from './phys.js';
import { Thing } from './kit.js';
import { assist, THROW } from './throw.js';

const KIN = 2;   // RigidBodyType.KinematicPositionBased
const FIXED = 1; // resting in the tray: costs the physics nothing
const DYN = 0;

export class Item extends Thing {
  // opts: { kind:'ball', tool:false (a tool collides while held and is never "thrown"), gain:1, holdOffset:V3 (in grip frame),
  //         holdRot:[x,y,z] (item orientation in the grip frame), dropSpeed: 0.9, settleTime: 0.35 }
  constructor(game, thing, booth, opts = {}) {
    super(game, thing.obj, thing.body, booth);
    this.booth = booth;
    this.kind = opts.kind || 'ball';
    this.tool = !!opts.tool;
    this.gain = opts.gain ?? 1;
    this.holdOffset = opts.holdOffset || null;
    this.holdQuat = opts.holdRot ? new Q().setFromEuler(new THREE.Euler(...opts.holdRot)) : new Q();
    this.dropSpeed = opts.dropSpeed ?? 0.9;
    this.settleTime = opts.settleTime ?? 0.35;
    this.radius = opts.radius ?? 0.05;
    this.state = 'rest';            // rest | fetch | held | flying | done
    this.hand = null;
    this.restPose = { p: new V3(), q: new Q() };
    this.thrownAt = 0; this.still = 0; this.index = -1;
    this.from = { p: new V3(), q: new Q() }; this.to = { p: new V3(), q: new Q() }; this.t0 = 0; this.fdt = 1 / 72;
    this.releasePos = new V3(); this.releaseVel = new V3();
    this._pre = (dt, t) => this._step(dt, t);
    game.phys.preStep.add(this._pre);
    for (const c of this.body.userData.cols) c.setCollisionGroups(GROUP_ITEM);
  }

  // Put it in the tray (floating still at p, q). A fixed body while it waits: a fair full of trays costs no physics time.
  rest(p, q) {
    this.state = 'rest'; this.hand = null;
    this.restPose.p.copy(p); if (q) this.restPose.q.copy(q);
    this.body.setBodyType(FIXED, true);
    this._groups(GROUP_HELD);
    Phys.place(this.body, p, this.restPose.q);
    this.obj.position.copy(p); this.obj.quaternion.copy(this.restPose.q);
    this.from.p.copy(p); this.to.p.copy(p); this.from.q.copy(this.restPose.q); this.to.q.copy(this.restPose.q);
  }
  _groups(g) { for (const c of this.body.userData.cols) c.setCollisionGroups(g); }

  // where it should be for a hand pose
  _target(hand, outP, outQ) {
    const off = this.holdOffset || hand.holdOffset;
    outQ.copy(hand.quat).multiply(this.holdQuat);
    outP.copy(off).applyQuaternion(hand.quat).add(hand.pos);
  }

  grab(hand, btn) {
    this.state = 'held'; this.hand = hand;
    hand.held = this; hand.holdBtn = btn;
    if (this.holdOffset) hand.holdOffset.copy(this.holdOffset); else hand.holdOffset.set(0, -0.01, -0.045);
    this.body.setBodyType(KIN, true);
    this._groups(this.tool ? GROUP_TOOL : GROUP_HELD);
    this._target(hand, this.to.p, this.to.q);
    this.from.p.copy(Phys.pos(this.body)); this.from.q.copy(Phys.quat(this.body));
    hand.tracker.clear();
    hand.pulse(0.25, 20);
  }

  // Remote grab: fly to the hand over `dur` seconds, then hold.
  fetch(hand, btn, dur = 0.16) {
    this.state = 'fetch'; this.hand = hand; this.fetchT = 0; this.fetchDur = dur; this.fetchBtn = btn;
    hand.held = this; hand.holdBtn = btn;
    this.body.setBodyType(KIN, true);
    this.fetchFrom = Phys.pos(this.body);
  }

  // Called once per frame (before physics) with the frame's dt, the physics clock, and the physics time left over from
  // last frame (physics runs that far behind the hands, so the steps must be placed on the hand's path by it).
  frame(dt, physTime, acc = 0) {
    this.t0 = physTime; this.fdt = Math.max(dt, 1e-3); this.acc0 = acc;
    if (this.state === 'fetch') {
      this.fetchT += dt;
      const k = clamp(this.fetchT / this.fetchDur, 0, 1), e = k * k * (3 - 2 * k);
      const tp = new V3(), tq = new Q(); this._target(this.hand, tp, tq);
      this.from.p.copy(this.to.p.lengthSq() ? this.to.p : this.fetchFrom);
      this.to.p.lerpVectors(this.fetchFrom, tp, e); this.to.q.copy(tq); this.from.q.copy(tq);
      if (k >= 1) this.grab(this.hand, this.fetchBtn);
      return;
    }
    if (this.state === 'held') {
      this.from.p.copy(this.to.p); this.from.q.copy(this.to.q);
      this._target(this.hand, this.to.p, this.to.q);
    }
  }

  _step(dt, t) {
    if (this.state !== 'held' && this.state !== 'fetch') return;
    // this step ends (t + dt - t0) into the frame's physics; the hands moved from 'from' to 'to' over the frame,
    // starting acc0 behind, so the step's share of the hand path is (elapsed - acc0) / frame dt
    const a = clamp((t + dt - this.t0 - this.acc0) / this.fdt, 0, 1);
    this.body.wakeUp();   // a kinematic body that stood still can fall asleep and then ignore its next pose
    const p = new V3().lerpVectors(this.from.p, this.to.p, a), q = new Q().slerpQuaternions(this.from.q, this.to.q, a);
    this.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
    this.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
  }

  // Let go. Returns { thrown: bool, speed }.
  release(now, assistLevel = 'off', targets = null) {
    const hand = this.hand;
    hand.held = null; hand.holdBtn = null; this.hand = null;
    let v = hand.tracker.velocity(now).multiplyScalar(this.gain * THROW.GAIN);
    const w = hand.tracker.spin();
    const p = new V3(), q = new Q(); this._target(hand, p, q);
    const speed = v.length();
    if (!this.tool && speed >= this.dropSpeed && targets?.length) v = assist(p, v, targets, assistLevel);
    this.body.setBodyType(DYN, true);
    this._groups(GROUP_ITEM);
    this.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
    this.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    this.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
    this.body.setAngvel({ x: w.x, y: w.y, z: w.z }, true);
    this.body.enableCcd(true);
    this.releasePos.copy(p); this.releaseVel.copy(v);
    this.thrownAt = now; this.still = 0;
    this.state = 'flying';
    return { thrown: !this.tool && speed >= this.dropSpeed, speed };
  }

  // Flying -> settled once it has been still for settleTime, fallen away, or been out a long time.
  settleCheck(dt, now, floorY = -5, maxTime = 7) {
    if (this.state !== 'flying') return false;
    if (this.body.isSleeping() || (this.speed() < 0.08 && this.spinRate() < 0.8)) this.still += dt; else this.still = 0;
    if (this.still >= this.settleTime || this.position.y < floorY || now - this.thrownAt > maxTime) { this.state = 'done'; return true; }
    return false;
  }

  dispose() { this.game.phys.preStep.delete(this._pre); }
}

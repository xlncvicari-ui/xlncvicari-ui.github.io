// TIRE SWING TOSS: an old tire hangs from a wooden swing frame on two ropes and sways slowly from side to side.
// Throw balls through the hole.
// Real-life trick: the tire is fastest in the middle of its swing and slows to a stop at each end, so the easy moment is
// when it is about to turn round; aim where it will be, not where it is.
// The tire is a real moving body (driven like a pendulum), so a ball that clips the rubber bounces off or rattles through.
// Points: 22 a ball through the hole, 25 when it goes through without touching the rubber (a swish).
// ACE: all four balls through.
import { THREE, V3, Q } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth, botNoise } from './base.js';
import { velForTime } from '../core/throw.js';

const PIVOT = new V3(0, 2.62, -3.1), ROPE = 1.38;          // the tire's centre hangs ROPE below the pivot
const SWING = 0.16, PERIOD = 2 * Math.PI * Math.sqrt((ROPE + 0.03) / 9.81);   // amplitude (rad), a pendulum's own period
const TR = 0.261, TUBE = 0.076;                             // tire: centre-line radius, rubber thickness (hole 18.5 cm)
const HOLE = TR - TUBE;
const BALL_R = 0.038;
const ROPE_TOP = 0.24;                                     // the two ropes meet the bar this far either side of the pivot

export default class TireSwing extends Booth {
  static info = {
    id: 'tire', name: 'Tire Swing Toss', icon: 'tire',
    how: 'Throw through the swinging tire. Lead it.', ace: 'All four balls through the tire',
    items: 4, shell: { w: 3.0, d: 4.6 },
  };

  build() {
    const k = this.kit, p = this.pal;
    // the swing frame: two A-frames and a top bar
    for (const s of [-1, 1]) {
      for (const dz of [-0.35, 0.35]) k.box(0.08, 2.75, 0.08, [s * 1.12, 1.36, PIVOT.z + dz], p.post, { rot: [dz > 0 ? -0.13 : 0.13, 0, 0], collide: true, mat: 'wood' });
      k.box(0.1, 0.06, 0.6, [s * 1.12, 0.9, PIVOT.z], p.wood, { collide: false });
    }
    k.cyl(0.055, 0.055, 2.4, [0, PIVOT.y + 0.05, PIVOT.z], p.trim, { rot: [0, 0, Math.PI / 2], collide: true, mat: 'wood', seg: 12 });
    for (const s of [-1, 1]) k.torus(0.06, 0.012, [s * ROPE_TOP, PIVOT.y + 0.05, PIVOT.z], p.metal, { rot: [0, Math.PI / 2, 0], seg: 12 });
    // a soft backstop curtain with a target painted on it, and a catch trough
    k.box(2.6, 2.0, 0.05, [0, 1.15, -4.3], p.cloth2, { collide: true, mat: 'cloth' });
    k.stripes(2.5, 0.5, 0.01, 9, [0, 2.0, -4.27], [p.cloth1, p.cloth2]);
    k.cyl(0.42, 0.42, 0.01, [0, 1.25, -4.27], p.blue, { rot: [Math.PI / 2, 0, 0], seg: 28 });
    k.cyl(0.26, 0.26, 0.012, [0, 1.25, -4.265], p.yellow, { rot: [Math.PI / 2, 0, 0], seg: 24 });
    // the catch trough: a low wooden box the balls drop into
    k.box(2.4, 0.03, 0.5, [0, 0.115, -4.05], p.dark, { collide: true, mat: 'cloth' });
    k.box(2.4, 0.2, 0.04, [0, 0.2, -3.8], p.wood, { collide: true, mat: 'wood' });
    for (const s of [-1, 1]) k.box(0.04, 0.2, 0.5, [s * 1.2, 0.2, -4.05], p.wood, { collide: true, mat: 'wood' });
    // grass tufts under the swing, a lamp on each frame
    for (let i = 0; i < 7; i++) k.cone(0.05, 0.14, [-0.9 + i * 0.3, 0.17, PIVOT.z + 0.2 * ((i % 3) - 1)], p.green, { seg: 5 });
    for (const s of [-1, 1]) k.sphere(0.045, [s * 1.12, 2.78, PIVOT.z], p.bulb, { glow: true, seg: 8 });

    // the tire: dark rubber with painted gold stripes round its tread and on both faces
    const tor = new THREE.TorusGeometry(TR, TUBE, 12, 32);
    const band = new THREE.TorusGeometry(TR, TUBE * 1.012, 6, 32, Math.PI * 2); band.scale(1, 1, 0.35);
    const face = s => { const g = new THREE.TorusGeometry(TR, TUBE * 0.16, 6, 40); g.translate(0, 0, s * TUBE * 0.86); return g; };
    const geo = merged([{ geom: tor, color: p.dark }, { geom: band, color: p.gold }, { geom: face(1), color: p.gold }, { geom: face(-1), color: p.gold }]);
    const shapes = [];
    const n = 16, seg = 2 * Math.PI * TR / n;
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * Math.PI * 2;
      shapes.push({ type: 'capsule', r: TUBE, hh: seg / 2, pos: new V3(Math.cos(a) * TR, Math.sin(a) * TR, 0), quat: new Q().setFromAxisAngle(new V3(0, 0, 1), a) });
    }
    this.tire = this.kit.thing(geo, this.game.material(0, 'vertex'), this.restLocal(0).p.toArray(), shapes, { kind: 'kinematic', mat: 'rubber' });
    // ropes: two thin pieces from the bar to the tire's top, redrawn every frame
    const rg = new THREE.CylinderGeometry(0.012, 0.012, 1, 6); rg.translate(0, 0.5, 0);
    const rm = this.game.material(p.cream, 'matte');
    this.ropes = [new THREE.Mesh(rg, rm), new THREE.Mesh(rg, rm)];
    for (const r of this.ropes) this.game.scene.add(r);

    this.balls = [];
    this.t0 = 0;
    this.onStep((dt, t) => this.step(dt, t));
    this.place(0, true);
    this.drawRopes();
  }

  // the tire's pose (booth-local) at swing time s
  angle(s) { return SWING * Math.sin(2 * Math.PI * s / PERIOD); }
  restLocal(s) {
    const a = this.angle(s);
    return { p: new V3(PIVOT.x + Math.sin(a) * ROPE, PIVOT.y - Math.cos(a) * ROPE, PIVOT.z), a };
  }
  holeWorld(s) { return this.kit.toWorld(this.restLocal(s).p); }
  swingTime() { return this.game.phys.time - this.t0; }

  place(s, teleport = false) {
    const { p, a } = this.restLocal(s);
    const w = this.kit.toWorld(p), q = this.kit.quatWorld([0, 0, a]);
    const b = this.tire.body;
    if (teleport) { b.setTranslation({ x: w.x, y: w.y, z: w.z }, true); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); this.tire.obj.position.copy(w); this.tire.obj.quaternion.copy(q); }
    else { b.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z }); b.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w }); }
    this.pose = { p, a, w, q };
  }

  makeItem(i) {
    const cols = [this.pal.red, this.pal.blue, this.pal.yellow, this.pal.green];
    const it = this.ball(BALL_R, 0.15, cols[i % 4]);
    it.through = false; it.touched = false;
    this.balls.push(it);
    return it;
  }

  setup() {
    // every player gets the same swing: it starts from the middle, moving right
    this.t0 = this.game.phys.time;
    this.place(0, true);
    this.passes = 0; this.clean = 0; this.marks = [];
    for (const b of this.balls) { b.through = false; b.touched = false; }
  }

  // ------------------------------------------------------------------ the swing and the hole (120 Hz)
  step(dt) {
    const s = this.swingTime() + dt;
    const prev = this.pose;
    this.place(s);
    this.drawRopes();      // here, not in tick(): the tire swings even while nobody is playing
    // a ball through the hole: its path crosses the tire's plane inside the hole (in the tire's own frame)
    const inv = new Q().copy(this.pose.q).invert(), invPrev = new Q().copy(prev.q).invert();
    for (const it of this.balls) {
      if (it.state !== 'flying') continue;
      this.grass(it, dt);
      if (it.through) continue;
      const t = it.body.translation(), lv = it.body.linvel();
      const p0 = new V3(t.x, t.y, t.z), p1 = p0.clone().add(new V3(lv.x, lv.y, lv.z).multiplyScalar(dt));
      const a = p0.clone().sub(prev.w).applyQuaternion(invPrev), b = p1.clone().sub(this.pose.w).applyQuaternion(inv);
      // brushing the rubber?
      const ring = Math.hypot(Math.hypot(b.x, b.y) - TR, b.z);
      if (ring < TUBE + BALL_R + 0.004) it.touched = true;
      if (!(a.z > 0 && b.z <= 0)) continue;
      const f = a.z / (a.z - b.z), x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
      if (Math.hypot(x, y) > HOLE) continue;
      it.through = true;
      this.passes++;
      const clean = !it.touched;
      if (clean) this.clean++;
      const at = this.pose.w.clone().add(new V3(0, TR + 0.3, 0));
      this.award(clean ? 25 : 22, clean ? 'swish!' : 'through!', at);
      this.game.audio?.play(clean ? 'bell' : 'ding', { pos: this.pose.w });
      this.game.fx?.burst?.('sparkle', this.pose.w, this.pal.gold);
      if (this.passes === this.info.items) this.makeAce(at.clone().add(new V3(0, 0.2, 0)));
    }
  }

  // balls that reach the ground stop quickly (grass under the swing, cloth in the trough)
  grass(it, dt) {
    if (this.kit.toLocal(it.position).y > 0.1 + BALL_R + 0.12) return;
    const k = Math.max(0, 1 - 4 * dt), v = it.body.linvel(), w = it.body.angvel();
    it.body.setLinvel({ x: v.x * k, y: v.y, z: v.z * k }, true);
    it.body.setAngvel({ x: w.x * k, y: w.y * k, z: w.z * k }, true);
  }

  // ropes follow the tire
  drawRopes() {
    const { p, a } = this.pose || this.restLocal(0);
    const q = new Q().setFromAxisAngle(new V3(0, 0, 1), a);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      const top = this.kit.toWorld([s * ROPE_TOP, PIVOT.y + 0.05, PIVOT.z]);
      const att = this.kit.toWorld(new V3(s * 0.12, TR + TUBE * 0.6, 0).applyQuaternion(q).add(p));
      const d = top.clone().sub(att), L = d.length(), m = this.ropes[i];
      m.position.copy(att); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.divideScalar(L)); m.scale.set(1, L, 1);
    }
  }

  afterThrow(it) {
    this.marks.push(it.through ? (it.touched ? 'in' : 'swish') : 'miss');
    this.detail = `${this.passes} of 4 through` + (this.clean ? ` (${this.clean} swish)` : '');
    if (!it.through) this.game.fx?.say?.(['Nearly!', 'Lead it a little', 'Off the rubber!'][this.marks.length % 3], this.kit.toWorld([0, 1.9, PIVOT.z]));
  }

  // where the hole will be about half a second from now (a ball takes about that long to get there)
  aimTargets() { return [this.holeWorld(this.swingTime() + 0.5)]; }

  // A scripted thrower: waits for a good moment (better players wait for the tire to slow at the end of its swing),
  // then leads it, so the ball arrives where the hole will be. Timing and aim errors shrink with skill.
  async bot(d, skill, rnd) {
    const sx = this.side || 1, side = sx === -1 ? 'left' : 'right', h = d.hand(side);
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    const FLIGHT = 0.55, DUR = 0.3, LATE = 0.012;
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const ready = this.kit.toWorld([0.18 * sx, 1.4, this.line - 0.12]);
      await d.grab(side, it, ready);
      // pick when to let go: the ball should reach the tire as it turns at one end (skilled) or whenever (beginners)
      const lead = DUR + LATE + 1 / 72;
      let wait = 0.15 + rnd() * 0.2;
      if (skill > 0.45) {
        const now = this.swingTime() + lead + FLIGHT;
        const quarter = PERIOD / 4, ph = ((now % (PERIOD / 2)) + PERIOD / 2) % (PERIOD / 2);
        wait = (quarter - ph + PERIOD / 2) % (PERIOD / 2);
      }
      if (wait > 0.02) await d.wait(side, wait);
      const err = g() * (0.02 + (1 - skill) * 0.1);          // timing error (s)
      const arrive = this.swingTime() + lead + FLIGHT + err;
      const target = this.holeWorld(arrive);
      const p = h.holdPoint().clone();
      const v = botNoise(velForTime(p, target, FLIGHT), skill, rnd);
      await d.throwVel(side, v, { late: LATE, dur: DUR });
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.0, this.line]), 0.2);
      await this.botWaitSettled(d);
    }
  }
}

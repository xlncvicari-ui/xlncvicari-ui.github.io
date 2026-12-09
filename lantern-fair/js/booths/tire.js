// TIRE SWING TOSS: an old tire hangs from a wooden swing frame on ropes. Throw balls through the hole.
// Real-life trick: a swinging tire is fastest in the middle of its swing and slows to a stop at each end, so the easy
// moment is when it is about to turn round; aim where it will be, not where it is.
// The tire is a real moving body (driven like a pendulum), so a ball that clips the rubber bounces off or rattles through.
// Points: 22 a ball through the hole, 25 when it goes through without touching the rubber (a swish).
// ACE: all four balls through.
// Layouts: 0 Gentle Swing (one tire swaying side to side), 1 Two Tires (two tires, each on its own rhythm: pick your
// moment and your tire), 2 Turning Tire (one tire on a single rope slowly turning round: the hole is only open when it
// faces you).
import { THREE, V3, Q } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth, botNoise } from './base.js';
import { velForTime } from '../core/throw.js';

const PIVOT_Y = 2.62, BASE_Z = -3.1;
const TR = 0.261, TUBE = 0.076;                             // tire: centre-line radius, rubber thickness (hole 18.5 cm)
const BALL_R = 0.038;
const ROPE_TOP = 0.24;                                     // two ropes meet the bar this far either side of the pivot
const period = rope => 2 * Math.PI * Math.sqrt((rope + 0.03) / 9.81);   // a pendulum's own period
// each tire: pivot x, rope length, swing amplitude (rad), phase (0..1 of a period), turn (rad/s about the rope; 0 = none)
const LAYOUTS = [
  { name: 'Gentle Swing', tires: [{ x: 0, rope: 1.38, swing: 0.16, phase: 0 }] },
  { name: 'Two Tires', dz: -0.15, tires: [{ x: -0.5, rope: 1.38, swing: 0.13, phase: 0 }, { x: 0.5, rope: 1.12, swing: 0.13, phase: 0.5 }] },
  { name: 'Turning Tire', tires: [{ x: 0, rope: 1.3, swing: 0, phase: 0, turn: 2 * Math.PI / 8, single: true, tr: 0.2585 }] },
];

export default class TireSwing extends Booth {
  static info = {
    id: 'tire', name: 'Tire Swing Toss', icon: 'tire',
    how: 'Throw through the swinging tire. Lead it.', ace: 'All four balls through the tire',
    items: 4, shell: { w: 3.0, d: 4.6 },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const PIVOT_Z = this.pz = BASE_Z + (L.dz || 0);   // some layouts hang the frame a little further back
    // the swing frame: two A-frames and a top bar
    for (const s of [-1, 1]) {
      for (const dz of [-0.35, 0.35]) k.box(0.08, 2.75, 0.08, [s * 1.12, 1.36, PIVOT_Z + dz], p.post, { rot: [dz > 0 ? -0.13 : 0.13, 0, 0], collide: true, mat: 'wood' });
      k.box(0.1, 0.06, 0.6, [s * 1.12, 0.9, PIVOT_Z], p.wood, { collide: false });
    }
    k.cyl(0.055, 0.055, 2.4, [0, PIVOT_Y + 0.05, PIVOT_Z], p.trim, { rot: [0, 0, Math.PI / 2], collide: true, mat: 'wood', seg: 12 });
    // a soft backstop curtain with a target painted on it, and a catch trough
    k.box(2.6, 2.0, 0.05, [0, 1.15, -4.3], p.cloth2, { collide: true, mat: 'cloth' });
    k.stripes(2.5, 0.5, 0.01, 9, [0, 2.0, -4.27], [p.cloth1, p.cloth2]);
    for (const s of [-1, 1]) k.box(0.08, 2.2, 0.08, [s * 1.34, 1.1, -4.3], p.post, { collide: true, mat: 'wood' });
    for (const t of L.tires) {
      k.cyl(0.42, 0.42, 0.01, [t.x, PIVOT_Y - t.rope, -4.27], p.blue, { rot: [Math.PI / 2, 0, 0], seg: 28 });
      k.cyl(0.26, 0.26, 0.012, [t.x, PIVOT_Y - t.rope, -4.265], p.yellow, { rot: [Math.PI / 2, 0, 0], seg: 24 });
    }
    // the catch trough: a low wooden box the balls drop into
    k.box(2.4, 0.03, 0.5, [0, 0.115, -4.05], p.dark, { collide: true, mat: 'cloth' });
    k.box(2.4, 0.2, 0.04, [0, 0.2, -3.8], p.wood, { collide: true, mat: 'wood' });
    for (const s of [-1, 1]) k.box(0.04, 0.2, 0.5, [s * 1.2, 0.2, -4.05], p.wood, { collide: true, mat: 'wood' });
    // grass tufts under the swing, a lamp on each frame
    for (let i = 0; i < 7; i++) k.cone(0.05, 0.14, [-0.9 + i * 0.3, 0.17, PIVOT_Z + 0.2 * ((i % 3) - 1)], p.green, { seg: 5 });
    for (const s of [-1, 1]) k.sphere(0.045, [s * 1.12, 2.78, PIVOT_Z], p.bulb, { glow: true, seg: 8 });

    // the tires: dark rubber with painted gold stripes round the tread and on both faces
    const rg = new THREE.CylinderGeometry(0.012, 0.012, 1, 6); rg.translate(0, 0.5, 0);
    const rm = this.game.material(p.cream, 'matte');
    this.tires = L.tires.map((spec, i) => {
      const t = { ...spec, P: period(spec.rope), t0: 0 };
      for (const s of t.single ? [0] : [-1, 1]) k.torus(0.06, 0.012, [t.x + s * ROPE_TOP, PIVOT_Y + 0.05, PIVOT_Z], p.metal, { rot: [0, Math.PI / 2, 0], seg: 12 });
      const R = t.tr = t.tr || TR;
      const face = s => { const g = new THREE.TorusGeometry(R, TUBE * 0.16, 6, 40); g.translate(0, 0, s * TUBE * 0.86); return g; };
      const band = new THREE.TorusGeometry(R, TUBE * 1.012, 6, 32); band.scale(1, 1, 0.35);
      const stripe = i ? p.accent : p.gold;
      const geo = merged([{ geom: new THREE.TorusGeometry(R, TUBE, 12, 32), color: p.dark }, { geom: band, color: stripe }, { geom: face(1), color: stripe }, { geom: face(-1), color: stripe }]);
      const shapes = [], n = 16, seg = 2 * Math.PI * R / n;
      for (let j = 0; j < n; j++) {
        const a = (j + 0.5) / n * Math.PI * 2;
        shapes.push({ type: 'capsule', r: TUBE, hh: seg / 2, pos: new V3(Math.cos(a) * R, Math.sin(a) * R, 0), quat: new Q().setFromAxisAngle(new V3(0, 0, 1), a) });
      }
      t.thing = this.kit.thing(geo, this.game.material(0, 'vertex'), this.poseAt(t, 0).p.toArray(), shapes, { kind: 'kinematic', mat: 'rubber' });
      // ropes: thin pieces from the bar to the tire's top, redrawn every step
      t.ropes = (t.single ? [0] : [-1, 1]).map(() => { const m = new THREE.Mesh(rg, rm); this.game.scene.add(m); return m; });
      this.place(t, 0, true);
      this.drawRopes(t);
      return t;
    });

    this.balls = [];
    this.onStep((dt) => this.step(dt));
  }

  // where tire t is at swing time s (booth-local centre, a quaternion in the booth's frame)
  poseAt(t, s) {
    const a = t.swing * Math.sin(2 * Math.PI * (s / t.P + t.phase));
    const p = new V3(t.x + Math.sin(a) * t.rope, PIVOT_Y - Math.cos(a) * t.rope, this.pz);
    const q = new Q().setFromAxisAngle(new V3(0, 0, 1), a);
    if (t.turn) q.premultiply(new Q().setFromAxisAngle(new V3(0, 1, 0), t.turn * s));
    return { p, a, q };
  }
  holeWorld(t, s) { return this.kit.toWorld(this.poseAt(t, s).p); }
  swingTime(t) { return this.game.phys.time - t.t0; }

  place(t, s, teleport = false) {
    const { p, a, q } = this.poseAt(t, s);
    const w = this.kit.toWorld(p), qw = this.kit.quatWorld([0, 0, 0]).multiply(q);
    const b = t.thing.body;
    if (teleport) { b.setTranslation({ x: w.x, y: w.y, z: w.z }, true); b.setRotation({ x: qw.x, y: qw.y, z: qw.z, w: qw.w }, true); t.thing.obj.position.copy(w); t.thing.obj.quaternion.copy(qw); }
    else { b.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z }); b.setNextKinematicRotation({ x: qw.x, y: qw.y, z: qw.z, w: qw.w }); }
    t.pose = { p, a, q, w, qw };
  }

  makeItem(i) {
    const cols = [this.pal.red, this.pal.blue, this.pal.yellow, this.pal.green];
    const it = this.ball(BALL_R, 0.15, cols[i % 4]);
    it.through = false; it.touched = false;
    this.balls.push(it);
    return it;
  }

  setup() {
    // every player gets the same swing: it starts from the middle
    for (const t of this.tires) { t.t0 = this.game.phys.time; this.place(t, 0, true); }
    this.passes = 0; this.clean = 0; this.marks = [];
    for (const b of this.balls) { b.through = false; b.touched = false; }
  }

  // ------------------------------------------------------------------ the swing and the hole (120 Hz)
  step(dt) {
    for (const t of this.tires) {
      const prev = t.pose;
      this.place(t, this.swingTime(t) + dt);
      if (this._near !== false) this.drawRopes(t);   // here, not in tick(): the tires swing even while nobody is playing
      // a ball through the hole: its path crosses the tire's plane inside the hole (in the tire's own frame, either way)
      const inv = t.pose.qw.clone().invert(), invPrev = prev.qw.clone().invert();
      for (const it of this.balls) {
        if (it.state !== 'flying') continue;
        if (t === this.tires[0]) this.grass(it, dt);
        if (it.through) continue;
        const pt = it.body.translation(), lv = it.body.linvel();
        const p0 = new V3(pt.x, pt.y, pt.z), p1 = p0.clone().add(new V3(lv.x, lv.y, lv.z).multiplyScalar(dt));
        const a = p0.clone().sub(prev.w).applyQuaternion(invPrev), b = p1.clone().sub(t.pose.w).applyQuaternion(inv);
        // brushing the rubber?
        if (Math.hypot(Math.hypot(b.x, b.y) - t.tr, b.z) < TUBE + BALL_R + 0.004) it.touched = true;
        if (a.z * b.z > 0 || a.z === b.z) continue;
        const f = a.z / (a.z - b.z), x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
        if (Math.hypot(x, y) > t.tr - TUBE || Math.abs(a.z - b.z) > 0.3) continue;
        it.through = true;
        this.passes++;
        const clean = !it.touched;
        if (clean) this.clean++;
        const at = t.pose.w.clone().add(new V3(0, t.tr + 0.3, 0));
        this.award(clean ? 25 : 22, clean ? 'swish!' : 'through!', at);
        this.game.audio?.play(clean ? 'bell' : 'ding', { pos: t.pose.w });
        this.game.fx?.burst?.('sparkle', t.pose.w, this.pal.gold);
        if (this.passes === this.info.items) this.makeAce(at.clone().add(new V3(0, 0.2, 0)));
      }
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
  drawRopes(t) {
    const { p, q } = t.pose;
    t.ropes.forEach((m, i) => {
      const s = t.single ? 0 : (i ? 1 : -1);
      const top = this.kit.toWorld([t.x + s * ROPE_TOP, PIVOT_Y + 0.05, this.pz]);
      const att = this.kit.toWorld(new V3(s * 0.12, t.tr + TUBE * 0.6, 0).applyQuaternion(q).add(p));
      const d = top.clone().sub(att), L = d.length();
      m.position.copy(att); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.divideScalar(L)); m.scale.set(1, L, 1);
    });
  }

  afterThrow(it) {
    this.marks.push(it.through ? (it.touched ? 'in' : 'swish') : 'miss');
    this.detail = `${this.passes} of 4 through` + (this.clean ? ` (${this.clean} swish)` : '');
    if (!it.through) this.game.fx?.say?.(['Nearly!', 'Lead it a little', 'Off the rubber!'][this.marks.length % 3], this.kit.toWorld([0, 1.9, this.pz]));
  }

  // where the holes will be about half a second from now (a ball takes about that long to get there)
  aimTargets() { return this.tires.map(t => this.holeWorld(t, this.swingTime(t) + 0.5)); }

  // A scripted thrower: waits for a good moment, then leads the tire so the ball arrives where the hole will be.
  // Swinging tires: better players wait for one to slow at the end of its swing (with two, whichever comes first).
  // The turning tire: everyone waits until it will face them. Otherwise small children throw whenever. Timing and aim errors shrink with skill.
  async bot(d, skill, rnd) {
    const sx = this.side || 1, side = sx === -1 ? 'left' : 'right', h = d.hand(side);
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    const FLIGHT = 0.55, DUR = 0.3, LATE = 0.012;
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const ready = this.kit.toWorld([0.18 * sx, 1.4, this.line - 0.12]);
      await d.grab(side, it, ready);
      const lead = DUR + LATE + 1 / 72;
      let t = this.tires[Math.floor(rnd() * this.tires.length)], wait = 0.15 + rnd() * 0.2;
      if (skill > 0.45 || this.tires.some(tt => tt.turn)) {   // a turning tire shows everyone when to throw
        // the next good moment for each tire; take the soonest
        let best = null;
        for (const tt of this.tires) {
          const now = this.swingTime(tt) + lead + FLIGHT;
          let w;
          if (tt.turn) { const half = Math.PI / tt.turn; w = ((half - (now % half)) % half + half) % half; }   // faces us every half turn
          else { const hp = tt.P / 2, at = (((now / tt.P + tt.phase) * tt.P) % hp + hp) % hp; w = ((tt.P / 4 - at) % hp + hp) % hp; }
          if (!best || w < best.w) best = { t: tt, w };
        }
        t = best.t; wait = best.w;
      }
      if (wait > 0.02) await d.wait(side, wait);
      const err = g() * (0.02 + (1 - skill) * 0.1);          // timing error (s)
      const target = this.holeWorld(t, this.swingTime(t) + lead + FLIGHT + err);
      const p = h.holdPoint().clone();
      const v = botNoise(velForTime(p, target, FLIGHT), skill, rnd);
      await d.throwVel(side, v, { late: LATE, dur: DUR });
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.0, this.line]), 0.2);
      await this.botWaitSettled(d);
    }
  }
}

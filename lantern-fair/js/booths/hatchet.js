// HATCHET TOSS: three small throwing hatchets on the counter and an end-grain wooden round (a thick slice of log, its
// rings painted round a gold bullseye) out in the shipwrights' yard. Throw a hatchet overhand: it turns over as it flies,
// and it sticks only if it arrives blade first. A handle or the back of the head just thunks off and drops.
// Real-life trick (axe throwing): the hatchet turns at a steady rate, so how far it flies decides how much it has
// turned when it lands. Throwers fix the spin and move their feet until it lands blade first. Here you can't step, so
// you change the spin instead: a stiffer wrist (less snap) for a near round, more wrist for a far one, and the same
// smooth arm speed every time. The hatchet must be released with the handle upright and the edge facing the round.
// Here: the hatchet is a real spinning body; at the moment its edge reaches the face of the round, the edge must point
// within 50 degrees of straight in for it to bite. Hits are judged along the edge's path every physics step.
// Points (3 hatchets): stuck in the gold bull 33, the inner ring 25, the middle ring 16, the outer ring 8; a hatchet
// that doesn't stick scores nothing. On Three Rounds a second hatchet in a round you've already scored in pays half.
// ACE: a bullseye that sticks.
// Layouts: WOODSHED (one big round, chest high); THREE ROUNDS (near, middle and far rounds at different heights, each
// needs its own spin); SWINGING ROUND (the round hangs from a beam on chains and swings slowly side to side: lead it).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { GROUP_HELD } from '../core/phys.js';
import { Booth } from './base.js';
import { velForTime } from '../core/throw.js';

const HEAD_Z = -0.3, EDGE = new V3(0, -0.075, HEAD_Z);     // the head's place on the handle, the middle of the edge (hatchet frame)
const BITE = Math.cos(50 * Math.PI / 180);                 // how square the edge must meet the face
const RINGS = [[0.032, 33, 'BULLSEYE'], [0.1, 25, 'inner ring'], [0.17, 16, 'middle ring']];
const OUTER_PTS = 8;
const DEPTH = 0.32;                                        // a round's thickness
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);

const LAYOUTS = [
  { name: 'Woodshed', rounds: [{ x: 0, y: 1.3, z: -3.4, r: 0.27 }] },
  { name: 'Three Rounds', half: true, rounds: [{ x: -0.62, y: 1.05, z: -2.7, r: 0.22 }, { x: 0, y: 1.45, z: -3.9, r: 0.24 }, { x: 0.62, y: 1.2, z: -3.3, r: 0.22 }] },
  { name: 'Swinging Round', rounds: [{ x: 0, y: 1.28, z: -3.4, r: 0.27, swing: { A: 0.42, T: 6.5, pivot: 2.35 } }] },
];

export default class HatchetToss extends Booth {
  static info = {
    id: 'hatchet', name: 'Hatchet Toss', icon: 'axe',
    how: 'Throw overhand, edge toward the round. It must land blade first to stick.', ace: 'A bullseye that sticks',
    items: 3, shell: { w: 3.0, d: 4.7 }, settleMax: 4, wrap: 1.0,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    // a stack of timber and a plank wall behind (it catches misses)
    k.box(2.6, 2.0, 0.08, [0, 1.0, -4.45], p.wood, { collide: true, mat: 'wood' });
    for (let i = 0; i < 6; i++) k.box(2.6, 0.01, 0.085, [0, 0.2 + i * 0.33, -4.44], p.deck, {});
    for (let i = 0; i < 4; i++) k.cyl(0.09, 0.09, 0.9, [-1.05 + (i % 2) * 0.19, 0.1 + Math.floor(i / 2) * 0.17, -3.9], p.wood, { rot: [Math.PI / 2, 0, 0], seg: 10 });
    k.box(3.0, 0.04, 3.4, [0, 0.02, -2.75], p.sand ?? p.floor, { collide: true, mat: 'ground' });
    this.rounds = L.rounds.map((R, i) => {
      const face = this.faceGeo(R);
      if (!R.swing) {
        k.add(face, [R.x, R.y, R.z], 0xffffff, {});
        k.colCyl(R.r, DEPTH, [R.x, R.y, R.z - DEPTH / 2], [Math.PI / 2, 0, 0], 'wood');
        // a trestle under it
        for (const s of [-1, 1]) k.box(0.06, R.y - R.r + 0.05, 0.06, [R.x + s * R.r * 0.6, (R.y - R.r + 0.05) / 2, R.z - DEPTH / 2], p.post, { rot: [0, 0, s * 0.12] });
        return { ...R, i, faceZ: R.z };
      }
      // the swinging round: chains from a beam, a moving body
      k.box(1.8, 0.1, 0.1, [0, R.swing.pivot, R.z - DEPTH / 2], p.wood, {});
      for (const s of [-1, 1]) k.box(0.1, R.swing.pivot, 0.1, [s * 0.95, R.swing.pivot / 2, R.z - DEPTH / 2], p.wood, { collide: true, mat: 'wood' });
      const geo = merged([{ geom: face, color: 0xffffff },
        ...[-1, 1].map(s => ({ geom: new THREE.CylinderGeometry(0.006, 0.006, R.swing.pivot - R.y - R.r * 0.7, 5), color: p.metal, pos: [s * R.r * 0.6, (R.swing.pivot - R.y + R.r * 0.7) / 2 + 0.0, -DEPTH / 2] }))]);
      const t = k.thing(geo, this.game.material(0, 'vertex'), [R.x, R.y, R.z], [{ type: 'cyl', r: R.r, hh: DEPTH / 2, pos: new V3(0, 0, -DEPTH / 2), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }], { kind: 'kinematic', mat: 'wood' });
      return { ...R, i, faceZ: R.z, thing: t };
    });
    this.onStep(dt => this.step(dt));
  }
  // the end grain: a disc of pale wood, painted rings, a bark rim and the length of log behind it (pre-coloured)
  faceGeo(R) {
    const p = this.pal, parts = [
      { geom: new THREE.CylinderGeometry(R.r, R.r, DEPTH, 28), color: p.wood, pos: [0, 0, -DEPTH / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(R.r - 0.012, R.r - 0.012, 0.006, 28), color: p.cream, pos: [0, 0, 0.001], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CircleGeometry(RINGS[0][0], 20), color: p.gold, pos: [0, 0, 0.0055] },
    ];
    for (const [r] of RINGS.slice(1)) if (r < R.r) parts.push({ geom: new THREE.RingGeometry(r - 0.006, r, 32), color: p.cloth1, pos: [0, 0, 0.0055] });
    parts.push({ geom: new THREE.RingGeometry(RINGS[0][0], RINGS[0][0] + 0.005, 24), color: p.dark, pos: [0, 0, 0.0056] });
    return merged(parts);
  }
  // a round's centre now (booth-local): the swinging one moves on its chains
  roundAt(R, t = this.game.phys.time - (this.t0 ?? 0)) {
    if (!R.swing) return new V3(R.x, R.y, R.z);
    const S = R.swing, a = S.A * Math.sin(2 * Math.PI * t / S.T) / (S.pivot - R.y);
    return new V3(R.x + Math.sin(a) * (S.pivot - R.y), S.pivot - Math.cos(a) * (S.pivot - R.y), R.z);
  }

  makeItem(i) {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.013, 0.016, 0.36, 10), color: p.wood, pos: [0, 0, -0.13], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.017, 0.017, 0.08, 10), color: [p.cloth1, p.accent, p.teal][i % 3], pos: [0, 0, 0.0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.022, 0.06, 0.05), color: p.dark, pos: [0, 0.0, HEAD_Z] },
      { geom: new THREE.BoxGeometry(0.012, 0.05, 0.07), color: p.metal, pos: [0, -0.05, HEAD_Z] },
      { geom: new THREE.BoxGeometry(0.004, 0.012, 0.074), color: p.white, pos: [0, -0.074, HEAD_Z] },
    ]);
    const shapes = [
      { type: 'capsule', r: 0.016, hh: 0.17, pos: new V3(0, 0, -0.13), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) },
      { type: 'box', hx: 0.011, hy: 0.045, hz: 0.03, pos: new V3(0, -0.03, HEAD_Z) },
    ];
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], shapes, { mat: 'wood', mass: 0.5, ccd: true, linDamp: 0.02, angDamp: 0 });
    const it = this.item(t, { kind: 'hatchet', holdOffset: new V3(0, 0, 0), radius: 0.1 });
    it.stuck = null;
    return it;
  }
  // the hatchets lie on the tray, handles toward you
  slotPos(i, n) { return this.tray.localToWorld(new V3((i - (n - 1) / 2) * 0.07, 1.0, 0.05)); }
  restQuat() { return this.kit.quatWorld([0, 0, Math.PI / 2]); }
  onThrow(it) { it.stuck = null; it.body.setAngularDamping(0); }

  setup() {
    this.t0 = this.game.phys.time;
    this.scored = new Set();
    this.sticks = 0;
    for (const it of this.items) it.stuck = null;
    this.moveRounds(0);
    this.detail = '';
  }

  // ------------------------------------------------------------------ 120 Hz: the swinging round, the bite
  moveRounds(dt) {
    for (const R of this.rounds) if (R.thing) {
      const w = this.kit.toWorld(this.roundAt(R, this.game.phys.time + dt - this.t0)), b = R.thing.body;
      b.wakeUp();
      if (dt) b.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z }); else { b.setTranslation({ x: w.x, y: w.y, z: w.z }, true); R.thing.obj.position.copy(w); }
    }
  }
  step(dt) {
    this.moveRounds(dt);
    for (const it of this.items) {
      if (it.state !== 'flying' || it.stuck) continue;
      const b = it.body, t = b.translation(), r = b.rotation(), q = new Q(r.x, r.y, r.z, r.w), lv = b.linvel(), av = b.angvel(), com = b.worldCom();
      const E = EDGE.clone().applyQuaternion(q).add(new V3(t.x, t.y, t.z));
      const vE = new V3(lv.x, lv.y, lv.z).add(new V3(av.x, av.y, av.z).cross(E.clone().sub(new V3(com.x, com.y, com.z))));
      const E1 = E.clone().addScaledVector(vE, dt);
      const l0 = this.kit.toLocal(E), l1 = this.kit.toLocal(E1);
      for (const R of this.rounds) {
        const c = this.roundAt(R, this.game.phys.time - this.t0);
        if (!(l0.z > c.z && l1.z <= c.z)) continue;
        const X = l0.clone().lerp(l1, (l0.z - c.z) / (l0.z - l1.z)), rad = Math.hypot(X.x - c.x, X.y - c.y);
        if (rad > R.r) continue;
        const edge = new V3(0, -1, 0).applyQuaternion(q).applyQuaternion(this.invQ);
        if (-edge.z < BITE) { this.log.push({ ev: 'bounce', edge: +(-edge.z).toFixed(2), t: this.turnTime }); break; }
        // it bites: freeze it where it went in, a little way into the wood
        const sink = new V3(0, 0, -0.025).applyQuaternion(this.rootQ);
        b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
        b.setBodyType(2, true);
        const pos = new V3(t.x, t.y, t.z).add(this.kit.toWorld(X).sub(E)).add(sink);
        b.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
        it._groups(GROUP_HELD);
        it.stuck = { R, rad, off: this.kit.toLocal(pos).sub(c), q: q.clone() };
        const wp = this.kit.toWorld(X);
        this.game.audio?.play('thunk', { pos: wp, strength: 1 });
        this.game.fx?.burst?.('dust', wp, this.pal.cream, 0.4);
        for (const h of this.game.input.hands) h.pulse(0.3, 40);
        this.log.push({ ev: 'stick', rad: +rad.toFixed(3), dx: +(X.x - c.x).toFixed(3), dy: +(X.y - c.y).toFixed(3), edge: +(-edge.z).toFixed(2), t: this.turnTime });
        break;
      }
    }
  }
  // hatchets stuck in the swinging round ride it (their bodies stay put and touch nothing; only the picture moves)
  afterPhysics() {
    super.afterPhysics();
    for (const it of this.items) if (it.stuck?.R.swing && it.state !== 'rest' && it.state !== 'held') {
      it.obj.position.copy(this.kit.toWorld(this.roundAt(it.stuck.R, this.game.phys.time - this.t0).add(it.stuck.off)));
      it.obj.quaternion.copy(it.stuck.q);
    }
  }
  idleTick() { this.t0 ??= 0; }

  afterThrow(item) {
    const s = item.stuck, at = item.position.clone().add(new V3(0, 0.3, 0));
    if (!s) { this.game.fx?.say?.(['Handle first! A little more wrist.', 'Spun too far: less wrist.', 'Edge first sticks.'][this.used % 3], at); return; }
    this.sticks++;
    const ring = RINGS.find(([r]) => s.rad <= r);
    if (ring && ring[1] === RINGS[0][1]) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); }
    let pts = ring ? ring[1] : OUTER_PTS;
    if (this.L.half && this.scored.has(s.R.i)) pts = Math.ceil(pts / 2);
    this.scored.add(s.R.i);
    this.award(pts, ring ? ring[2] : 'outer ring', at);
    this.detail = `${this.sticks} stuck`;
  }
  aimTargets() { return this.rounds.map(R => this.kit.toWorld(this.roundAt(R, this.game.phys.time - (this.t0 ?? 0) + 0.5))); }

  // ------------------------------------------------------------------ a scripted thrower
  // Holds the hatchet overhead, handle up and edge forward, and throws it at the round it picks with a flight time
  // that suits the distance; the wrist adds the spin that turns it once over that flight. Errors in aim, arm speed and
  // wrist snap shrink with skill. On Three Rounds it takes each round in turn; on the swing it leads the round.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const g = gaussOf(rnd), sx = this.side || 1, side = sx === -1 ? 'left' : 'right', h = d.hand(side);
    const P = { ang: bySkill(skill, [0.045, 0.019, 0.0112]), spd: bySkill(skill, [0.06, 0.026, 0.013]), spin: bySkill(skill, [0.17, 0.07, 0.035]) };
    const up = this.rootQ.clone().multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2));   // pointing up: the edge faces the round
    const axis = new V3(-1, 0, 0).applyQuaternion(this.rootQ);
    let n = 0;
    while (this.state === 'play' && this.items.some(i => i.state === 'rest') && this.used < this.info.items) {
      const it = this.items.find(i => i.state === 'rest');
      await d.grab(side, it, this.kit.toWorld([0.16 * sx, 1.62, this.line - 0.05]));
      const R = this.rounds[this.rounds.length > 1 ? [1, 2, 0][n % 3] : 0]; n++;
      const dist = this.line - R.z, T = 0.28 + dist * 0.055;
      const dur = 0.3, late = 0.012, tRel = dur + late;
      const tHit = this.game.phys.time - this.t0 + tRel + T;
      const aim = this.kit.toWorld(this.roundAt(R, tHit).add(new V3(0, -0.05 + HEAD_Z * 0.97, -EDGE.y)));   // the hand aims so the EDGE (upright, ahead of the grip) meets the middle
      let p = h.holdPoint().clone(), v = null;
      for (let k = 0; k < 2; k++) { v = velForTime(p, aim, T); p = h.holdPoint().clone().addScaledVector(v, late); }
      // aim error: direction (left/right, up/down) and arm speed
      const right = new V3().crossVectors(v, new V3(0, 1, 0)).normalize();
      v.applyAxisAngle(new V3(0, 1, 0), g() * P.ang).applyAxisAngle(right, g() * P.ang * 0.8).multiplyScalar(1 + g() * P.spd);
      // the wrist: once over in the time it takes the edge to reach the face
      const w = 2 * Math.PI / (T - 0.03) * (1 + g() * P.spin);
      // start rotated back so that at the release the hatchet is upright, edge forward
      const q0 = new Q().setFromAxisAngle(axis, -w * tRel).multiply(up);
      await d.move(side, h.pos.clone(), 0.12, q0);
      await d.throwVel(side, v, { dur, late, spin: axis.clone().multiplyScalar(w) });
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.0, this.line]), 0.25, this.rootQ);
      await this.botWaitSettled(d);
    }
  }
}

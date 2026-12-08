// HORSESHOES: pitch three iron shoes underhand at a stake in a sand pit.
// Real-life trick: open end first. A shoe that arrives with its open end facing the stake can wrap round it; one that
// arrives toe first just knocks against it. That's why pitchers use a flip or a turn so the shoe opens toward the stake as
// it comes down, and why the real stake leans 3 inches toward you (12 degrees here): it catches the heels of a low shoe.
// Hold the shoe by its toe, heels pointing at the stake, and toss it flat and soft: the sand stops it dead where it lands.
// Sizes: the shoe is 4/5 of a real one (14 cm wide, 7 cm opening), the stake is a real 1 inch iron, and the pitch is
// 6.5 m from the middle line (the real 40 ft and 30 ft pitches, scaled about 0.6 to fit a booth).
// Points, in the spirit of the real rules: a RINGER (the stake inside the shoe, past a straightedge across its heels)
// 30; a LEANER (resting against the stake) 25; CLOSE (within a shoe length, the real 6 inch rule stretched for VR) 22;
// NEAR (inside the painted ring, 45 cm) 14; anywhere in the sand 7. Four shoes a turn (two real innings).
// ACE: a ringer. Like a hole in one: rare for most, and good pitchers get one about every other turn.
import { THREE, RAPIER, V3, Q } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth, botNoise } from './base.js';
import { velForTime } from '../core/throw.js';

const G0 = 0.1;                                  // floor top (lane shell)
const STAKE_Z = -5.9, STAKE_R = 0.0127, STAKE_H = 0.3, STAKE_LEAN = 12 * Math.PI / 180;
const PIT_W = 0.95, PIT_L = 1.7, SAND_Y = G0 + 0.03;
const RC = 0.057, TUBE = 0.011, ARC = 144 * Math.PI / 180;   // shoe centreline radius, bar radius, half the arc
const SEGS = 10, SHOE_MASS = 0.8;
const PTS = { ringer: 30, leaner: 25, close: 22, near: 14, sand: 7 };
const CLOSE = 0.16, NEAR = 0.45;                 // a shoe's length; the painted outer ring
const ACE_RINGERS = 1;

// the stake: base on the sand, leaning its top toward the pitcher (+z)
const STAKE_BASE = new V3(0, SAND_Y, STAKE_Z);
const STAKE_DIR = new V3(0, Math.cos(STAKE_LEAN), Math.sin(STAKE_LEAN));
const STAKE_TOP = STAKE_BASE.clone().addScaledVector(STAKE_DIR, STAKE_H);

// a point on the shoe's centreline at angle a (0 = the toe, toward +z; the open heels face -z)
const shoePt = a => new V3(RC * Math.sin(a), 0, RC * Math.cos(a));

export default class Horseshoes extends Booth {
  static info = {
    id: 'horseshoes', name: 'Horseshoes', icon: 'horseshoe',
    how: 'Toss the shoe underhand, open end first, round the stake.', ace: 'A ringer',
    items: 4, shell: { lane: true, w: 1.8, d: 7.6, counter: false },
    settleMax: 6, wrap: 1.0,
  };

  build() {
    const k = this.kit, p = this.pal;
    // ---- the pit: a wooden frame round a bed of sand (dead: a shoe stops where it lands)
    const fz = STAKE_Z;
    for (const s of [-1, 1]) k.box(0.06, 0.08, PIT_L + 0.12, [s * (PIT_W / 2 + 0.03), G0 + 0.04, fz], p.wood, { collide: true, mat: 'wood' });
    for (const s of [-1, 1]) k.box(PIT_W + 0.12, 0.08, 0.06, [0, G0 + 0.04, fz + s * (PIT_L / 2 + 0.03)], p.wood, { collide: true, mat: 'wood' });
    k.box(PIT_W, 0.03, PIT_L, [0, G0 + 0.015, fz], p.cream);
    const sand = k.colBox(PIT_W, 0.1, PIT_L, [0, SAND_Y - 0.05, fz], null, 'ground');
    sand.setRestitution(0); sand.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min);
    sand.setFriction(0.75); sand.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Max);
    // raked lines in the sand, and a lighter ring a shoe's length round the stake (the "close" zone)
    for (let i = -3; i <= 3; i++) if (i) k.box(0.006, 0.002, PIT_L - 0.1, [i * PIT_W / 8, SAND_Y + 0.0005, fz], p.wood);
    k.cyl(NEAR, NEAR, 0.002, [0, SAND_Y + 0.0008, fz], p.yellow, { seg: 40 });
    k.cyl(CLOSE, CLOSE, 0.002, [0, SAND_Y + 0.0012, fz], p.cream, { seg: 32 });
    k.torus(NEAR, 0.006, [0, SAND_Y + 0.002, fz], p.white, { rot: [Math.PI / 2, 0, 0], seg: 40 });
    k.torus(CLOSE, 0.005, [0, SAND_Y + 0.002, fz], p.white, { rot: [Math.PI / 2, 0, 0], seg: 32 });
    // ---- the stake: 1 inch iron, leaning toward you, with a painted band
    const sm = STAKE_BASE.clone().lerp(STAKE_TOP, 0.5).addScaledVector(STAKE_DIR, -0.04);
    k.cyl(STAKE_R, STAKE_R, STAKE_H + 0.08, [sm.x, sm.y, sm.z], p.metal, { rot: [STAKE_LEAN, 0, 0], collide: true, mat: 'metal', seg: 12 });
    const band = STAKE_BASE.clone().addScaledVector(STAKE_DIR, STAKE_H - 0.03);
    k.cyl(STAKE_R + 0.001, STAKE_R + 0.001, 0.025, [band.x, band.y, band.z], p.red, { rot: [STAKE_LEAN, 0, 0], seg: 12 });
    k.sphere(STAKE_R, [STAKE_TOP.x, STAKE_TOP.y, STAKE_TOP.z], p.metal, { seg: 10 });
    // ---- the backstop behind the pit, painted like a barn board, with a horseshoe hung for luck
    const bz = fz - PIT_L / 2 - 0.35;
    k.box(PIT_W + 0.6, 0.55, 0.05, [0, G0 + 0.275, bz], p.cloth1, { collide: true, mat: 'wood' });
    k.stripes(PIT_W + 0.5, 0.45, 0.012, 7, [0, G0 + 0.3, bz + 0.03], [p.cloth1, p.cloth2]);
    k.box(PIT_W + 0.66, 0.05, 0.08, [0, G0 + 0.575, bz], p.trim);
    for (const s of [-1, 1]) k.box(0.08, 0.7, 0.08, [s * (PIT_W / 2 + 0.34), G0 + 0.35, bz], p.post);
    k.torus(0.07, 0.014, [0, G0 + 0.8, bz], p.gold, { arc: Math.PI * 1.45, rot: [0, 0, Math.PI * 0.775], seg: 16 });
    for (let i = 0; i < 5; i++) k.sphere(0.02, [-(PIT_W / 2 + 0.3) + i * (PIT_W + 0.6) / 4, G0 + 0.62, bz + 0.05], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    // low side boards along the pit so a wild shoe stays near
    for (const s of [-1, 1]) k.box(0.05, 0.25, PIT_L + 0.6, [s * (PIT_W / 2 + 0.36), G0 + 0.125, fz - 0.15], p.trim, { collide: true, mat: 'wood' });
    // a foul-line board in front of you
    k.box(1.0, 0.025, 0.06, [0, 0.07, -0.42], p.red);
  }

  makeItem(i) {
    const p = this.pal;
    // the shoe: a bar bent round 260 degrees, with little calks on the heels and toe
    const pts = [];
    for (let j = 0; j <= 24; j++) pts.push(shoePt(-ARC + 2 * ARC * j / 24));
    const curve = new THREE.CatmullRomCurve3(pts);
    const col = [p.metal, p.gold, p.metal][i % 3];
    const geo = merged([
      { geom: new THREE.TubeGeometry(curve, 30, TUBE, 7, false), color: col },
      { geom: new THREE.SphereGeometry(TUBE * 1.15, 8, 6), color: col, pos: shoePt(-ARC).toArray() },
      { geom: new THREE.SphereGeometry(TUBE * 1.15, 8, 6), color: col, pos: shoePt(ARC).toArray() },
      { geom: new THREE.BoxGeometry(0.02, 0.006, 0.008), color: p.dark, pos: [0, -TUBE * 0.9, RC] },
    ]);
    // colliders: capsules along the bend (like the ring), so it really wraps a stake
    const shapes = [];
    for (let j = 0; j < SEGS; j++) {
      const a0 = -ARC + 2 * ARC * j / SEGS, a1 = -ARC + 2 * ARC * (j + 1) / SEGS;
      const p0 = shoePt(a0), p1 = shoePt(a1), mid = p0.clone().add(p1).multiplyScalar(0.5);
      const axis = p1.clone().sub(p0);
      const q = new Q().setFromUnitVectors(new V3(0, 1, 0), axis.clone().normalize());
      shapes.push({ type: 'capsule', r: TUBE, hh: axis.length() / 2, pos: mid, quat: q, restitution: 0.25, friction: 0.4 });
    }
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], shapes, { mat: 'metal', mass: SHOE_MASS, ccd: true, linDamp: 0.02, angDamp: 0.25 });
    // held by the toe, flat, heels pointing ahead
    return this.item(t, { kind: 'shoe', radius: RC + TUBE, holdOffset: new V3(0, -0.02, -0.075), dropSpeed: 0.8 });
  }

  setup() { this.ringers = 0; this.detail = ''; }

  // the stake's axis meets the shoe's plane: where, in the shoe's own frame (and how far up the stake)
  stakeInShoe(it) {
    const c = this.kit.toLocal(it.position);
    const qInv = this.kit.quatWorld([0, 0, 0]).invert().multiply(it.quaternion.clone());   // shoe in booth frame
    const n = new V3(0, 1, 0).applyQuaternion(qInv);
    const den = STAKE_DIR.dot(n);
    if (Math.abs(den) < 0.2) return null;
    const t = c.clone().sub(STAKE_BASE).dot(n) / den;
    const hit = STAKE_BASE.clone().addScaledVector(STAKE_DIR, t);
    const local = hit.sub(c).applyQuaternion(qInv.clone().invert());
    return { x: local.x, z: local.z, up: t };
  }
  // shortest distance from the stake (as a line from its base to its top) to the shoe's bar
  stakeGap(it) {
    const q = it.quaternion, c = it.position;
    let best = Infinity;
    const a = this.kit.toWorld(STAKE_BASE), b = this.kit.toWorld(STAKE_TOP), ab = b.clone().sub(a);
    for (let j = 0; j <= 16; j++) {
      const pt = shoePt(-ARC + 2 * ARC * j / 16).applyQuaternion(q).add(c);
      const t = Math.max(0, Math.min(1, pt.clone().sub(a).dot(ab) / ab.lengthSq()));
      best = Math.min(best, pt.distanceTo(a.clone().addScaledVector(ab, t)));
    }
    return best - TUBE - STAKE_R;
  }
  // horizontal distance from the stake (at sand level) to the nearest part of the shoe
  flatGap(it) {
    const q = it.quaternion, c = it.position, s = this.kit.toWorld(STAKE_BASE);
    let best = Infinity;
    for (let j = 0; j <= 16; j++) {
      const pt = shoePt(-ARC + 2 * ARC * j / 16).applyQuaternion(q).add(c);
      best = Math.min(best, Math.hypot(pt.x - s.x, pt.z - s.z));
    }
    return best;
  }
  judge(it) {
    const tilt = it.tilt();
    const s = this.stakeInShoe(it);
    if (s && s.up > -0.02 && s.up < STAKE_H + 0.01 && (tilt < 40 || tilt > 140)) {
      // a ringer: inside the bend, and past a straightedge laid across both heels
      const heel = shoePt(ARC).z - TUBE;          // the straightedge line, at the heels' outer ends
      const zIn = tilt > 90 ? -s.z : s.z;         // a shoe lying upside down is still a ringer
      if (Math.hypot(s.x, zIn) < RC - TUBE - STAKE_R * 0.6 && zIn > heel + STAKE_R) return 'ringer';
    }
    const l = this.kit.toLocal(it.position);
    if (this.stakeGap(it) < 0.006 && l.y > SAND_Y + TUBE + 0.012) return 'leaner';
    const gap = this.flatGap(it);
    if (gap < CLOSE) return 'close';
    if (gap < NEAR && l.y < SAND_Y + 0.08) return 'near';
    if (Math.abs(l.x) < PIT_W / 2 && Math.abs(l.z - STAKE_Z) < PIT_L / 2 && l.y < SAND_Y + 0.08) return 'sand';
    return null;
  }

  afterThrow(item, n) {
    // shoes can knock each other in or out, so look at all of them (like counting up an inning)
    const thrown = this.items.filter(i => i.state === 'done');
    const kinds = thrown.map(i => this.judge(i));
    const total = kinds.reduce((t, k) => t + (k ? PTS[k] : 0), 0);
    const ringers = kinds.filter(k => k === 'ringer').length;
    const mine = this.judge(item);
    const at = this.kit.toWorld(STAKE_TOP.clone().add(new V3(0, 0.3, 0)));
    const gain = total - this.points;
    const label = { ringer: 'RINGER!', leaner: 'leaner!', close: 'close one!', near: 'in the ring', sand: 'in the pit' }[mine] || '';
    if (gain > 0) this.award(gain, ringers > this.ringers && mine !== 'ringer' ? 'knocked on for a ringer!' : label, at);
    else if (gain < 0) { this.points += gain; this.game.fx?.say?.('Knocked away!', at); }
    else this.game.fx?.say?.(['Wide!', 'Just past!', 'Nearly!'][n % 3], at);
    if (mine === 'ringer') { this.game.audio?.play('bell', { pos: at }); this.game.fx?.burst?.('sparkle', at, this.pal.gold); }
    this.ringers = ringers;
    this.detail = `${ringers} ringer${ringers === 1 ? '' : 's'}`;
    if (ringers >= ACE_RINGERS) { this.makeAce(at); this.clear(); }
  }

  aimTargets() { return [this.kit.toWorld(STAKE_BASE.clone().add(new V3(0, 0.06, 0)))]; }

  // An underhand pitch: hand low and forward, a pendulum swing, let go about waist high, the shoe flat with its open
  // end leading. Aimed to come down just past the stake, so the heels slide round it.
  async bot(d, skill, rnd) {
    const side = this.side === -1 ? 'left' : 'right';
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const target = this.kit.toWorld(STAKE_BASE.clone().add(new V3(0, Horseshoes.AIM_Y, -Horseshoes.AIM_PAST)));
      const ready = this.kit.toWorld([0.12 * (this.side || 1), 0.95, this.line - 0.3]);
      await d.grab(side, it, ready);
      const h = d.hand(side), late = 0.012;
      let p = h.holdPoint().clone(), v = null;
      for (let k = 0; k < 2; k++) { v = velForTime(p, target, Horseshoes.FLIGHT); p = h.holdPoint().clone().addScaledVector(v, late); }
      await d.throwVel(side, botNoise(v, skill, rnd), { dur: 0.34, late });
      await d.move(side, this.kit.toWorld([0.25 * (this.side || 1), 1.0, this.line]), 0.2);
      await this.botWaitSettled(d);
    }
  }
}
Horseshoes.FLIGHT = 1.0;     // a soft lob (s)
Horseshoes.AIM_Y = 0.05;     // aim the shoe's middle this high over the sand...
Horseshoes.AIM_PAST = 0.08;  // ...and this far past the stake

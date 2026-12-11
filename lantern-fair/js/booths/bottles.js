// MILK BOTTLE STACK: heavy bottles in a pyramid on a little stand. Knock them all off.
// Real-life trick: the bottles are heavy and the bottom two sit tight, so a soft throw at the top one leaves the base standing.
// Here: hit the base of the pyramid hard. Bottles must leave the stand to count.
// Points: 22 a bottle; all three down with 2 balls +15, with 3 balls +5. ACE: all three with the first ball.
// Layouts: 0 Classic Stack, 1 Lazy Susan (the stand turns slowly, so the pyramid shows you its side half the time: time
// your throw for when the two bottom bottles face you), 2 Twin Stacks (two pyramids, the right one higher and farther:
// 15 a bottle, all six +3, ACE: the whole gold-rimmed high stack knocked off with one ball).
import { THREE, V3, Q } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { boardwalkGate, counterTrim, seaside } from './boardwalk-look.js';

const BOT_R = 0.045, BOT_H = 0.24;

// stands: x, y (top), z, r (top radius); spin: the turntable's speed (rad/s)
const LAYOUTS = [
  { stands: [{ x: 0, y: 0.92, z: -3.3, r: 0.19 }], per: 22 },
  { stands: [{ x: 0, y: 0.92, z: -3.3, r: 0.2 }], per: 22, spin: 0.55 },
  { stands: [{ x: -0.36, y: 0.92, z: -3.2, r: 0.19 }, { x: 0.36, y: 1.05, z: -3.5, r: 0.19, gold: true }], per: 15, mass: 0.8 },
];

export default class MilkBottles extends Booth {
  // mass: one bottle (kg); ball: the ball's mass; speed: the scripted players' throw speed at skill 0 and 1
  static tune = { mass: 1.3, ball: 0.15, speed: [8, 12.5] };
  static info = {
    id: 'bottles', name: 'Milk Bottle Stack', icon: 'bottle',
    how: 'Knock all three bottles off the stand.', ace: 'All three with your first ball',
    items: 3, shell: { w: 2.8, d: 4.6 },
    variants: 3, variantNames: ['Classic Stack', 'Lazy Susan', 'Twin Stacks'],
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0], T = this.constructor.tune;
    this.T = T;
    this.stands = L.stands.map(s => ({ ...s }));
    this.ang = 0;
    for (const S of this.stands) {
      // the stand: a round top on a post, with a skirt (on the Lazy Susan the top is a turning plate)
      k.cyl(0.03, 0.05, S.y - 0.1, [S.x, (S.y - 0.1) / 2 + 0.1, S.z], p.post, { collide: true, mat: 'wood', seg: 10 });
      k.cyl(S.r + 0.01, S.r + 0.01, 0.06, [S.x, S.y - 0.07, S.z], S.gold ? p.gold : p.cloth1, { collide: false, seg: 20, open: true });
      if (!L.spin) k.cyl(S.r, S.r, 0.04, [S.x, S.y - 0.02, S.z], p.wood, { collide: true, mat: 'wood', seg: 20 });
      else {
        const plate = merged([
          { geom: new THREE.CylinderGeometry(S.r, S.r, 0.04, 24), color: p.wood, pos: [0, -0.02, 0] },
          ...[0, 1, 2, 3].map(i => ({ geom: new THREE.BoxGeometry(0.02, 0.003, S.r * 1.9), color: i % 2 ? p.cloth1 : p.gold, pos: [0, 0.0015, 0], rot: [0, i * Math.PI / 4, 0] })),
          { geom: new THREE.TorusGeometry(S.r, 0.008, 6, 24), color: p.trim, pos: [0, -0.002, 0], rot: [Math.PI / 2, 0, 0] },
        ]);
        S.plate = k.thing(plate, this.game.material(0, 'vertex'), [S.x, S.y, S.z], [{ type: 'cyl', r: S.r, hh: 0.02, pos: new V3(0, -0.02, 0) }], { kind: 'kinematic', mat: 'wood' });
        k.cyl(0.06, 0.08, 0.05, [S.x, S.y - 0.13, S.z], p.metal, { seg: 12 });
      }
    }
    // a see-through catch net and a soft bumper rail so balls don't fly off into the fair
    this._net(1.8, 1.3, [0, 1.25, -4.2]);

    const geo = merged([
      { geom: new THREE.LatheGeometry([[0.0, 0], [BOT_R, 0], [BOT_R, 0.01], [BOT_R * 0.98, 0.17], [0.036, 0.205], [0.034, BOT_H - 0.004], [0.0, BOT_H]].map(([r, y]) => new THREE.Vector2(r, y)), 18), color: p.white },
      { geom: new THREE.CylinderGeometry(BOT_R * 1.01, BOT_R * 1.01, 0.035, 18, 1, true), color: p.red, pos: [0, 0.11, 0] },
      { geom: new THREE.CylinderGeometry(BOT_R * 1.01, BOT_R * 1.01, 0.012, 18, 1, true), color: p.blue, pos: [0, 0.075, 0] },
      { geom: new THREE.CylinderGeometry(0.0345, 0.0345, 0.012, 14, 1, true), color: p.red, pos: [0, BOT_H - 0.012, 0] },
      // round six: a foil cap, a pouring lip, an embossed shoulder ring, a gold pin-stripe and a few painted spots
      { geom: new THREE.CylinderGeometry(0.0335, 0.035, 0.006, 16), color: p.gold, pos: [0, BOT_H - 0.003, 0] },
      { geom: new THREE.TorusGeometry(0.0352, 0.003, 4, 16), color: p.white, pos: [0, BOT_H - 0.02, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.041, 0.0025, 4, 18), color: p.cream, pos: [0, 0.165, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(BOT_R * 1.005, 0.002, 3, 18), color: p.gold, pos: [0, 0.13, 0], rot: [Math.PI / 2, 0, 0] },
      ...[[0.4, 0.05], [-0.5, 0.09], [2.6, 0.06]].map(([a, y]) => ({ geom: new THREE.SphereGeometry(0.009, 6, 4), color: p.dark, pos: [Math.sin(a) * BOT_R, y, Math.cos(a) * BOT_R], scale: [1, 0.8, 0.35], rot: [0, a, 0] })),
    ]);
    const mat = this.game.material(0, 'vertex');
    const shapes = [
      { type: 'roundcyl', r: BOT_R - 0.004, hh: 0.1 - 0.004, br: 0.004, pos: new V3(0, 0.1, 0) },
      { type: 'roundcyl', r: 0.03, hh: 0.016, br: 0.004, pos: new V3(0, 0.22, 0) },
    ];
    this.bottles = [];
    for (const S of this.stands) for (const [x, y] of [[-BOT_R - 0.001, 0], [BOT_R + 0.001, 0], [0, BOT_H + 0.001]]) {
      const b = this.kit.thing(geo, mat, [S.x + x, S.y + y, S.z], shapes, { mat: 'metal', mass: T.mass * (L.mass || 1), angDamp: 0.1 });
      b.stand = S; b.off = new V3(x, y, 0);
      this.bottles.push(b);
    }
    this.targets.push(...this.bottles);
    this.dress();

    this.onStep(dt => {
      this._hold(dt);
      if (this.state !== 'play' && this.state !== 'wrap') return;
      // the floor round the stand is sawdust: whatever lands there stops
      for (const o of [...this.items.filter(i => i.state === 'flying'), ...this.bottles]) if (!o._soft && o.position.y < this.root.position.y + 0.3) { o._soft = true; o.body.setLinearDamping(3); o.body.setAngularDamping(3); }
    });
  }

  // Round six (2026-12-11): the look. A carved gate and a seaside diorama behind the back wall (boardwalk-look.js), a
  // turned foot and brass bands on each stand, a painted header with bulbs over the catch net. Visual only: no colliders.
  dress() {
    const k = this.kit, p = this.pal;
    boardwalkGate(this, { gull: 1 });
    counterTrim(this);
    seaside(this, { kind: 'lighthouse', sun: 1, boats: 2 });
    for (const S of this.stands) {
      k.cyl(0.13, 0.15, 0.05, [S.x, 0.125, S.z], p.trim, { seg: 14 });
      k.torus(0.135, 0.01, [S.x, 0.15, S.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, tseg: 4 });
      for (const y of [0.35, 0.6]) k.cyl(0.048, 0.048, 0.025, [S.x, y, S.z], p.gold, { seg: 10 });
      k.torus(S.r + 0.012, 0.006, [S.x, S.y - 0.1, S.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 4 });
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.sphere(0.012, [S.x + Math.cos(a) * (S.r + 0.02), S.y - 0.07, S.z + Math.sin(a) * (S.r + 0.02)], S.gold ? p.bulb2 : p.cream, { seg: 5, glow: !!S.gold }); }
    }
    // the catch net's painted header: a board with gold edges and a row of bulbs
    const hy = 1.25 + 1.3 / 2 + 0.24, z = -4.2;
    k.box(1.5, 0.22, 0.04, [0, hy, z], p.trim, { ground: false });
    for (const t of [-1, 1]) k.box(1.56, 0.03, 0.05, [0, hy + t * 0.12, z], p.gold, { ground: false });
    for (let i = 0; i < 9; i++) k.sphere(0.02, [-0.68 + i * 0.17, hy, z + 0.03], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
  }
  award(points, label, pos) { super.award(points, label, pos); if (pos) this.game.fx?.burst?.('confetti', pos, null, 0.5); }

  // a see-through catch net in a frame (one soft collider), facing the player
  _net(w, h, [x, y, z]) {
    const k = this.kit, p = this.pal;
    for (const s of [-1, 1]) k.box(0.06, h + 0.1, 0.06, [x + s * w / 2, y + 0.05, z], p.trim, {});
    k.box(w + 0.1, 0.06, 0.06, [x, y + h / 2 + 0.1, z], p.trim, {});
    for (let i = 1; i < 12; i++) k.box(0.006, h, 0.006, [x - w / 2 + w * i / 12, y, z], p.cloth2, {});
    for (let j = 0; j < 9; j++) k.box(w, 0.006, 0.006, [x, y - h / 2 + h * (j + 0.5) / 9, z], p.cloth2, {});
    k.colBox(w, h, 0.05, [x, y, z], null, 'cloth');
  }

  // The bottles stand set tight (held exactly in place) until a ball comes close to their stand; then they're free.
  // (Three round bottles balanced in a pyramid drift apart in a physics engine if they're left awake, which a real stack
  // set by a carny doesn't do.) On the Lazy Susan the plate turns and the held bottles turn with it.
  _hold(dt) {
    const w = this.L.spin || 0;
    this.ang += w * dt;
    const up = new V3(0, 1, 0), wv = new V3(0, w, 0).applyQuaternion(this.kit.quatWorld([0, 0, 0]));
    for (const S of this.stands) {
      const p = this.kit.toWorld([S.x, S.y, S.z]);
      if (S.plate) {
        const q = this.kit.quatWorld([0, this.ang, 0]);
        S.plate.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
        S.plate.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
      }
      if (!S.carry) continue;
      if (this.state === 'play' || this.state === 'wrap') {
        const c = p.clone().add(new V3(0, 0.25, 0));
        for (const it of this.items) if (it.state === 'flying' && it.position.distanceTo(c) < 0.4) S.carry = false;
      }
      if (!S.carry) continue;
      for (const b of this.bottles) if (b.stand === S) this._place(b, S, p, up, wv, w, dt);
    }
  }
  _place(b, S, p, up, wv, w, dt) {
    {
      const off = b.off.clone().applyAxisAngle(up, this.ang + w * dt);
      const bp = this.kit.toWorld([S.x + off.x, S.y + off.y + 0.0005, S.z + off.z]), bq = this.kit.quatWorld([0, this.ang + w * dt, 0]);
      b.body.setTranslation({ x: bp.x, y: bp.y, z: bp.z }, true);
      b.body.setRotation({ x: bq.x, y: bq.y, z: bq.z, w: bq.w }, true);
      const v = new V3().crossVectors(wv, bp.clone().sub(p));
      b.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
      b.body.setAngvel({ x: wv.x, y: wv.y, z: wv.z }, true);
    }
  }
  // the pyramid's turn away from facing you, folded to 0..90 degrees (it looks the same after half a turn)
  _faceAngle(t = 0) { const a = ((this.ang + (this.L.spin || 0) * t) % Math.PI + Math.PI) % Math.PI; return Math.min(a, Math.PI - a) * 180 / Math.PI; }

  makeItem() { return this.ball(0.042, this.T.ball, this.pal.ball); }
  onThrow(it) { it._soft = false; it.body.setLinearDamping(0.05); it.body.setAngularDamping(0.3); }

  setup() {
    this.offCount = 0;
    for (const b of this.bottles) if (b._soft) { b._soft = false; b.body.setLinearDamping(0.02); b.body.setAngularDamping(0.1); b.body.sleep(); }
    this.ang = 0;
    for (const S of this.stands) { S.carry = true; S.offBefore = 0; }
  }

  // off the stand = below its top, or outside its rim
  isOff(b) {
    const l = this.kit.toLocal(b.position), S = b.stand;
    return l.y < S.y - 0.06 || Math.hypot(l.x - S.x, l.z - S.z) > S.r + 0.03;
  }
  // on the Lazy Susan a bottle riding the plate isn't "moving"
  busy() {
    const last = this.log.filter(l => l.ev === 'throw').pop();
    if (last && this.turnTime - last.t > 6) return false;      // a bottle rocking on the plate for ages doesn't hold the turn
    if (!this.L.spin) return this.bottles.some(t => !t.stand.carry && !this.isOff(t) && t.moving());
    if (this.stands[0].carry) return false;
    const S = this.stands[0], c = this.kit.toWorld([S.x, S.y, S.z]), wv = new V3(0, this.L.spin, 0);
    return this.bottles.some(b => {
      if (b.body.isSleeping() || this.isOff(b)) return false;
      const v = b.body.linvel(), ride = new V3().crossVectors(wv, b.position.clone().sub(c));
      return Math.hypot(v.x - ride.x, v.y - ride.y, v.z - ride.z) > 0.06;
    });
  }

  afterThrow(item, n) {
    const all = this.bottles.length, off = this.bottles.filter(b => this.isOff(b)).length;
    const newly = off - this.offCount, at = this.kit.toWorld([0, 1.5, this.stands[0].z]);
    this.offCount = off;
    // Twin Stacks: the whole gold stack knocked off by one ball (it was full before this throw) is the ACE
    for (const S of this.stands) {
      const o = this.bottles.filter(b => b.stand === S && this.isOff(b)).length;
      if (S.gold && (S.offBefore || 0) === 0 && o === 3) this.makeAce(this.kit.toWorld([S.x, S.y + 0.6, S.z]));
      S.offBefore = o;
    }
    if (newly > 0) this.award(this.L.per * newly, newly > 1 ? `${newly} bottles` : 'bottle', at);
    if (off === all) {
      if (all === 3) {
        if (n === 1) this.makeAce(at);
        else this.award(n === 2 ? 15 : 5, 'all down!');
      } else this.award(3, 'all down!');
      this.clear();
    }
    this.detail = `${off} of ${all} bottles`;
  }

  // A bottle that was still rocking when the last throw was judged can topple later. Once every bottle is off and nothing
  // is in the air, score it then and end the turn (before, the turn waited for a throw at an empty stand; 2026-12-09).
  tick() {
    if (this.state !== 'play' || this.cleared || this.pending.length || this.items.some(i => i.state === 'flying')) return;
    if (this.offCount < this.bottles.length && this.bottles.every(b => this.isOff(b)) && !this.busy()) this.afterThrow(null, this.used);
  }

  aimTargets() { return this.stands.map(S => this.kit.toWorld([S.x, S.y + 0.13, S.z])); }

  async bot(d, skill, rnd) {
    const [s0, s1] = this.T.speed;
    while (this.state === 'play' && this.left > 0) {
      // aim at the base of whatever is still standing on the fullest stand
      const up = this.bottles.filter(b => !this.isOff(b));
      if (!up.length) break;
      const S = this.stands.map(S => [S, up.filter(b => b.stand === S).length]).sort((a, b) => b[1] - a[1])[0][0];
      // on the Lazy Susan, wait until the two bottom bottles will face you (a practised player waits for a square view)
      if (this.L.spin && this.stands[0].carry) {
        const ok = 12 + (1 - skill) * 78;
        for (let t = 0; t < 12 && this._faceAngle(1.5) > ok; t += 0.05) await d.wait('left', 0.05);
      }
      const mine = up.filter(b => b.stand === S);
      const c = mine.reduce((s, b) => s.add(b.position), new V3()).multiplyScalar(1 / mine.length);
      c.y = Math.min(...mine.map(b => b.position.y)) + 0.1;
      await this.botThrow(d, c, { speed: s0 + skill * (s1 - s0), skill, rnd });
      await this.botWaitSettled(d);
    }
  }
}

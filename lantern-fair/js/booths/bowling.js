// PIN ALLEY: a short raised bowling lane (a fairground tabletop alley) with ten half-size pins. Two balls make a frame.
// Real-life trick: the pocket. A ball that hits the head pin full on leaves a split; one that slips in just beside it,
// between the 1 and 3 pins (1 and 2 for a left hand), sets off the chain that takes all ten. Aim a hair off centre.
// The pins are real physics bodies (a hull body, a neck and a head) that topple, spin and knock each other over.
// Like a real pinsetter, the pins knocked down by the first ball are cleared away; the ones still standing stay put.
// Points: 5 a pin, +25 for a spare (all pins with two balls). ACE: a strike (all pins with the first ball).
// Layouts (a new one each round, like the holes of a course):
//   0 Ten Pin:          the classic triangle.
//   1 Nine-Pin Diamond: nine pins in a diamond, as in the old nine-pin game: deeper, so the pocket ball has to carry
//                       through five rows (5.5 a pin, +30 for a spare).
//   2 Leaning Lane:     the lane leans a little to the left (gold arrows show it), so the ball drifts as it rolls.
//                       Read the lane: start it further right and let it fall into the pocket, like a bowler reading oil.
import { THREE, RAPIER, V3, Q } from '../core/util.js';
import { merged } from '../core/kit.js';
import { GROUP_HELD, GROUP_PROP } from '../core/phys.js';
import { Booth, botNoise } from './base.js';
import { boardwalkGate, seaside } from './boardwalk-look.js';

const LY = 0.5;                                   // lane surface height (a raised tabletop alley)
const LW = 0.54, HW = LW / 2;                     // lane width (half a real lane)
const GW = 0.12, GD = 0.045;                      // gutter width and depth (a ball fits in it)
const HEAD_Z = -6.2;                              // head pin (lane starts at z = 0, the foul line)
const SP = 0.1524, ROW = SP * Math.sin(Math.PI / 3);  // pin spacing (half of 12 in)
const PIT_Y = LY - 0.16;
const BR = 0.054, BALL_MASS = 1.4;                // ball: half a real 8.5 in ball
const PIN_MASS = 0.35;
const SPARE = 25;
const OUT = HW + GW;                              // inner face of the side boards / kickbacks

// a real pin's outline at half size (radius, height)
const PIN = [[0.0, 0], [0.0129, 0], [0.0178, 0.0095], [0.0248, 0.0286], [0.0303, 0.0572], [0.0284, 0.075], [0.0229, 0.0953],
  [0.0150, 0.115], [0.0114, 0.127], [0.0128, 0.145], [0.0162, 0.1715], [0.0125, 0.184], [0.0, 0.1905]];
const TEN = [], DIAMOND = [];                      // pin spots: the triangle 1 to 10, the nine-pin diamond
for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) TEN.push([(i - r / 2) * SP, -r * ROW]);
for (let r = 0; r < 5; r++) { const n = r < 3 ? r + 1 : 5 - r; for (let i = 0; i < n; i++) DIAMOND.push([(i - (n - 1) / 2) * SP * 1.1, -r * ROW * 1.1]); }   // a touch wider
const LAYOUTS = [
  { name: 'Ten Pin', head: HEAD_Z, spots: TEN, rows: 4, perPin: 5, tilt: 0 },
  { name: 'Nine-Pin Diamond', head: -5.7, spots: DIAMOND, rows: 5.5, perPin: 5.5, spare: 30, tilt: 0 },
  { name: 'Leaning Lane', head: HEAD_Z, spots: TEN, rows: 4, perPin: 5, tilt: 1.1 * Math.PI / 180 },
];

export default class PinAlley extends Booth {
  static info = {
    id: 'bowling', name: 'Pin Alley', icon: 'bowling',
    how: 'Roll the ball down the alley. Two balls to knock down all ten.', ace: 'A strike: all ten with your first ball',
    items: 2, shell: { lane: true, w: 1.5, d: 7.8, counter: false },
    lines: { junior: 0.25, regular: 0.5, pro: 0.8 },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
    settleMax: 8, wrap: 1.2,
  };

  get layout() { return LAYOUTS[this.variant] || LAYOUTS[0]; }
  // a point on the (possibly leaning) lane: the lane is turned by the tilt about its centre line at surface height
  tp(x, y, z) { const t = this.layout.tilt, c = Math.cos(t), s = Math.sin(t); return [x * c - (y - LY) * s, LY + x * s + (y - LY) * c, z]; }

  build() {
    const k = this.kit, p = this.pal, L = this.layout, tilt = [0, 0, L.tilt];
    const HEAD_Z = this.headZ = L.head;
    const DECK_END = this.deckEnd = HEAD_Z - (L.rows - 1) * ROW - 0.16;
    const PIT_Z = DECK_END - 0.42;
    const len = -DECK_END;
    // ---- the alley bed: legs and a skirt, then the lane itself
    for (const z of [-0.3, -2.2, -4.1, -6.0, DECK_END - 0.3]) for (const s of [-1, 1]) k.box(0.06, LY - 0.08, 0.06, [s * (OUT + 0.02), (LY - 0.08) / 2, z], p.post);
    k.box(2 * OUT + 0.1, 0.1, len - 0.02, [0, LY - 0.11, DECK_END / 2], p.trim);
    k.stripes(2 * OUT + 0.1, 0.05, 0.012, 12, [0, LY - 0.11, 0.006], [p.cloth1, p.cloth2]);
    // the lane: one collider (so the ball never catches on a joint), boards painted on top
    k.colBox(LW, 0.06, len, this.tp(0, LY - 0.03, DECK_END / 2), tilt, 'board');
    for (let i = 0; i < 14; i++) k.box(LW / 14 * 1.001, 0.06, len, this.tp(-LW / 2 + LW / 14 * (i + 0.5), LY - 0.03, DECK_END / 2), i % 2 ? p.cream : p.wood, { rot: tilt });
    // the pin deck is a touch lighter, with a dark spot under each pin
    k.box(LW, 0.002, HEAD_Z - DECK_END + 0.12, this.tp(0, LY + 0.0008, (HEAD_Z + 0.12 + DECK_END) / 2), p.cream, { rot: tilt });
    for (const [x, z] of L.spots) k.cyl(0.012, 0.012, 0.002, this.tp(x, LY + 0.0012, HEAD_Z + z), p.dark, { seg: 10, rot: tilt });
    // foul line, approach dots, aiming arrows
    k.box(LW, 0.002, 0.012, this.tp(0, LY + 0.001, -0.02), p.red, { rot: tilt });
    for (let i = -3; i <= 3; i++) k.cyl(0.006, 0.006, 0.002, this.tp(i * LW / 8, LY + 0.001, -0.6), p.dark, { seg: 8, rot: tilt });
    for (let i = -3; i <= 3; i++) k.cyl(0.03, 0.03, 0.002, this.tp(i * LW / 8, LY + 0.001, -1.4 - Math.abs(i) * 0.08), i ? p.dark : p.red, { seg: 3, rot: [0, Math.PI, -L.tilt] });
    // on the leaning lane, gold arrows down the middle point downhill so you can read it
    if (L.tilt) for (const z of [-2.6, -3.6, -4.6]) k.cyl(0.026, 0.026, 0.002, this.tp(0, LY + 0.0012, z), p.gold, { seg: 3, rot: [0, -Math.PI / 2, -L.tilt] });
    // gutters: a dark channel each side, then the side boards with a brass cap
    for (const s of [-1, 1]) {
      k.box(GW + 0.004, 0.02, len, this.tp(s * (HW + GW / 2), LY - GD - 0.01, DECK_END / 2), p.dark, { collide: true, mat: 'metal', rot: tilt });
      k.box(0.04, GD + 0.08, len + 0.02, this.tp(s * (OUT + 0.02), LY - GD + 0.02, DECK_END / 2), p.trim, { collide: true, mat: 'wood', rot: tilt });
      k.box(0.046, 0.012, len + 0.02, this.tp(s * (OUT + 0.02), LY + 0.066, DECK_END / 2), p.gold, { rot: tilt });
    }
    // ---- the pin end: kickback walls, the pit with a soft curtain, the hood with lights
    const kz0 = HEAD_Z + 0.35, kz1 = PIT_Z;
    for (const s of [-1, 1]) {
      k.box(0.06, 0.5, Math.abs(kz1 - kz0), [s * (OUT + 0.03), LY + 0.2, (kz0 + kz1) / 2], p.cloth1, { collide: true, mat: 'wood' });
      k.box(0.07, 0.03, Math.abs(kz1 - kz0) + 0.02, [s * (OUT + 0.03), LY + 0.46, (kz0 + kz1) / 2], p.gold);
    }
    k.box(2 * OUT, 0.04, Math.abs(PIT_Z - DECK_END) + 0.05, [0, PIT_Y - 0.02, (DECK_END + PIT_Z) / 2], p.dark, { collide: true, mat: 'cloth' });
    k.box(2 * OUT, LY - PIT_Y + 0.02, 0.03, [0, (LY + PIT_Y) / 2 - 0.015, DECK_END - 0.016], p.dark, { collide: false });
    k.box(2 * OUT + 0.12, 0.7, 0.05, [0, PIT_Y + 0.35, PIT_Z - 0.03], p.dark, { collide: true, mat: 'cloth' });
    k.stripes(2 * OUT, 0.5, 0.012, 6, [0, PIT_Y + 0.3, PIT_Z - 0.0], [p.cloth2, p.cloth1]);
    // the hood over the pins: an arch with a striped face and a row of bulbs, out of the way of flying pins
    const hz = HEAD_Z + 0.2, hy = LY + 0.5;
    for (const s of [-1, 1]) k.box(0.06, hy - LY + 0.1, 0.06, [s * (OUT + 0.03), (hy + LY) / 2 + 0.05, hz], p.post);
    k.box(2 * OUT + 0.18, 0.2, 0.08, [0, hy + 0.1, hz], p.trim);
    k.stripes(2 * OUT + 0.1, 0.14, 0.012, 8, [0, hy + 0.1, hz + 0.045], [p.cloth1, p.cloth2]);
    k.box(2 * OUT + 0.18, 0.04, Math.abs(PIT_Z - hz) + 0.1, [0, hy + 0.22, (hz + PIT_Z) / 2], p.trim);
    for (let i = 0; i <= 8; i++) k.sphere(0.02, [-(OUT + 0.06) + i * (2 * OUT + 0.12) / 8, hy - 0.02, hz + 0.05], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    k.sphere(0.05, [0, hy + 0.32, hz], p.gold, { glow: true, seg: 10 });
    // ---- the pins
    const pinGeo = this.pinGeometry();
    const mat = this.game.material(0, 'vertex');
    const body = new Float32Array(PIN.filter(([, y]) => y <= 0.115).flatMap(([r, y]) => {
      const out = [];
      for (let a = 0; a < 10; a++) out.push(Math.cos(a / 10 * Math.PI * 2) * r, y, Math.sin(a / 10 * Math.PI * 2) * r);
      return out;
    }));
    const shapes = [
      { type: 'hull', points: body, restitution: 0.45 },
      { type: 'capsule', r: 0.0118, hh: 0.025, pos: new V3(0, 0.14, 0), restitution: 0.45 },
      { type: 'ball', r: 0.0165, pos: new V3(0, 0.17, 0), restitution: 0.45 },
    ];
    this.pins = L.spots.map(([x, z], i) => {
      const t = this.kit.thing(pinGeo, mat, this.tp(x, LY + 0.0005, HEAD_Z + z), shapes, { mat: 'wood', mass: PIN_MASS, ccd: true, angDamp: 0.15, linDamp: 0.05, rot: tilt });
      for (const c of t.body.userData.cols) c.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max);
      t.index = i + 1;
      return t;
    });
    this.targets.push(...this.pins);
    this.dress(hz, hy, PIT_Z);
  }

  // Round six (2026-12-11): the look. A carved gate and a long-pier diorama past the pit (boardwalk-look.js), a gold
  // sunburst crest on the hood, bulbs along the kickbacks, brass feet on the alley legs and a ball rack by the foul line.
  // Visual only: no colliders.
  dress(hz, hy, PIT_Z) {
    const k = this.kit, p = this.pal;
    boardwalkGate(this, { gull: 1 });
    seaside(this, { kind: 'pier', sun: 1, boats: 1 });
    const cy = hy + 0.24;
    for (let i = 0; i < 11; i++) { const a = Math.PI * (i + 0.5) / 11, len = i % 2 ? 0.12 : 0.18; k.box(0.025, len, 0.015, [Math.cos(a) * (0.07 + len / 2), cy + Math.sin(a) * (0.07 + len / 2), hz + 0.02], i % 2 ? p.cloth1 : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; k.sphere(0.012, [Math.cos(a) * 0.28, cy + Math.sin(a) * 0.28, hz + 0.025], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 5 }); }
    const kz0 = this.headZ + 0.35;
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.sphere(0.014, [s * (OUT + 0.065), LY + 0.46, kz0 + (PIT_Z - kz0) * (i + 0.5) / 4], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 5 });
    for (const z of [-0.3, -2.2, -4.1, -6.0]) for (const s of [-1, 1]) k.box(0.09, 0.04, 0.09, [s * (OUT + 0.02), 0.12, z], p.gold, {});
    // a spare-ball rack beside the foul line (outside the lane), with two dummy balls
    const rx = -(OUT + 0.22);
    k.box(0.2, 0.04, 0.4, [rx, 0.62, -0.45], p.trim, {});
    for (const t of [-1, 1]) k.box(0.02, 0.04, 0.4, [rx + t * 0.09, 0.66, -0.45], p.gold, {});
    k.cyl(0.03, 0.04, 0.5, [rx, 0.35, -0.45], p.post, { seg: 8 });
    k.sphere(BR, [rx, 0.64 + BR, -0.36], p.green, { seg: 14 });
    k.sphere(BR, [rx, 0.64 + BR, -0.54], p.red, { seg: 14 });
  }
  award(points, label, pos) { super.award(points, label, pos); if (pos) this.game.fx?.burst?.('confetti', pos, null, 0.4); }

  // white pins with two red neck stripes
  pinGeometry() {
    const lathe = (pts, seg = 16) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    const p = this.pal;
    return merged([
      { geom: lathe(PIN), color: p.white },
      { geom: new THREE.CylinderGeometry(0.0146, 0.0156, 0.006, 16, 1, true), color: p.red, pos: [0, 0.117, 0] },
      { geom: new THREE.CylinderGeometry(0.0118, 0.0122, 0.004, 16, 1, true), color: p.red, pos: [0, 0.131, 0] },
      { geom: new THREE.SphereGeometry(0.004, 6, 4), color: p.gold, pos: [0, 0.124, 0.0153], scale: [1, 1, 0.4] },
    ]);
  }

  makeItem(i) {
    // a glossy ball with three finger holes
    const p = this.pal, col = i ? p.purple : p.blue;
    const geo = merged([
      { geom: new THREE.SphereGeometry(BR, 22, 16), color: col },
      { geom: new THREE.CircleGeometry(0.009, 10), color: p.dark, pos: [-0.012, 0.0, -BR + 0.0005], rot: [0, Math.PI, 0] },
      { geom: new THREE.CircleGeometry(0.009, 10), color: p.dark, pos: [0.012, 0.0, -BR + 0.0005], rot: [0, Math.PI, 0] },
      { geom: new THREE.CircleGeometry(0.01, 10), color: p.dark, pos: [0, -0.02, -BR + 0.004], rot: [0.4, Math.PI, 0] },
      // round six: a marbled swirl and gold rings round the finger holes
      ...[[0.3, 0.2, 0], [1.2, -0.5, 0.6], [2.4, 0.4, 1.4]].map(([a, b, c]) => ({ geom: new THREE.TorusGeometry(BR * 1.002, 0.0035, 3, 28, Math.PI * 0.8), color: i ? p.pink : p.teal, rot: [a, b, c] })),
      ...[[-0.012, 0.0, -BR + 0.001, 0.0095], [0.012, 0.0, -BR + 0.001, 0.0095], [0, -0.02, -BR + 0.0045, 0.0105]].map(([x, y, z, r]) => ({ geom: new THREE.TorusGeometry(r, 0.0016, 3, 12), color: p.gold, pos: [x, y, z], rot: [y ? 0.4 : 0, 0, 0] })),
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], { type: 'ball', r: BR, restitution: 0.05 }, { mat: 'ball', mass: BALL_MASS, ccd: true, linDamp: 0.02, angDamp: 0.02 });
    // a bowling ball doesn't bounce (Min rule) except off pins, which are lively (they use Max); and it skids on an oiled
    // lane (low friction, Min rule) so it keeps its pace, while the pins still grip the dry deck
    for (const c of t.body.userData.cols) {
      c.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min);
      c.setFriction(0.06); c.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
    }
    return this.item(t, { kind: 'ball', radius: BR, holdOffset: new V3(0, -0.03, -0.075), dropSpeed: 0.8 });
  }

  setup() {
    this.knocked = new Set();
    this.lift = [];
    for (const pin of this.pins) {
      pin.obj.visible = true;
      pin.swept = false;
      for (const c of pin.body.userData.cols) c.setCollisionGroups(GROUP_PROP);
    }
    this.detail = '';
  }

  // down = tipped well over, or knocked off the deck into a gutter or the pit
  isDown(pin) {
    if (pin.swept) return true;
    const l = this.kit.toLocal(pin.position);
    return pin.tilt() > 32 || l.y < LY - 0.02 || l.z < this.deckEnd || Math.abs(l.x) > HW + 0.01;
  }
  standing() { return this.pins.filter(p => !this.isDown(p)); }

  afterThrow(item, n) {
    const down = this.pins.filter(p => this.isDown(p) && !this.knocked.has(p));
    for (const p of down) this.knocked.add(p);
    const at = this.kit.toWorld([0, LY + 0.7, this.headZ + 0.3]);
    const all = this.knocked.size === this.pins.length;
    if (n === 1 && all) {
      this.makeAce(at);
      this.game.fx?.say?.('STRIKE!', at);
      this.game.audio?.play('cheer', { pos: at });
      this.detail = 'Strike!';
      this.clear();
      return;
    }
    if (down.length) this.award(this.layout.perPin * down.length, down.length === 1 ? '1 pin' : `${down.length} pins`, at);
    else this.game.fx?.say?.(n === 1 ? 'Gutter ball! One more go.' : 'So close!', at);
    if (n === 2 && all) { this.award(this.layout.spare || SPARE, 'spare!', this.kit.toWorld([0, LY + 0.9, this.headZ + 0.3])); this.game.audio?.play('bell', { pos: at }); }
    this.detail = all ? 'Spare!' : `${this.knocked.size} of ${this.pins.length} pins`;
    if (n === 1) this.sweep();
  }

  // the pinsetter: lift the fallen pins away, leave the standing ones where they are
  sweep() {
    for (const pin of this.pins) {
      if (pin.swept || !this.knocked.has(pin)) continue;
      pin.swept = true;
      pin.body.setBodyType(2, true);
      for (const c of pin.body.userData.cols) c.setCollisionGroups(GROUP_HELD);
      pin.body.setLinvel({ x: 0, y: 0, z: 0 }, true); pin.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      this.lift.push({ pin, t: 0, from: pin.position.clone() });
    }
    if (this.lift.length) this.game.audio?.play('creak', { pos: this.kit.toWorld([0, LY + 0.5, this.headZ]) });
  }

  tick(dt) {
    for (let i = this.lift.length - 1; i >= 0; i--) {
      const L = this.lift[i];
      L.t += dt;
      const k = Math.min(1, L.t / 0.6);
      const p = L.from.clone(); p.y += k * k * 0.6;
      L.pin.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
      if (k >= 1) {
        L.pin.obj.visible = false;
        const far = this.kit.toWorld([0, -0.5, this.headZ]);
        L.pin.body.setTranslation({ x: far.x, y: far.y, z: far.z }, true);
        this.lift.splice(i, 1);
      }
    }
  }
  busy() { return this.lift.length > 0 || this.pins.some(p => !p.swept && p.moving()); }

  // the pocket for a right hand (between the 1 and 3), the standing pins otherwise
  aimTargets() {
    const up = this.standing();
    if (up.length === this.pins.length || !up.length) return [this.kit.toWorld([0.035 * (this.side || 1), LY + BR, this.headZ])];
    return up.map(p => { const l = this.kit.toLocal(p.position); return this.kit.toWorld([l.x, LY + BR, l.z]); });
  }

  // A person rolls it from a low forward reach: a step-in swing, the ball set down onto the lane just past the line.
  async bot(d, skill, rnd) {
    const side = this.side === -1 ? 'left' : 'right';
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      // first ball: release from the right of centre at the pocket; second: at the middle of what's standing
      const up = this.standing();
      let tx = 0.035 * (this.side || 1), tz = this.headZ;
      if (up.length && up.length < this.pins.length) {
        const ls = up.map(p => this.kit.toLocal(p.position));
        tx = ls.reduce((s, l) => s + l.x, 0) / ls.length;
        tz = Math.max(...ls.map(l => l.z));
      }
      const rx = 0.1 * (this.side || 1);
      const ready = this.kit.toWorld([rx, 0.72, this.line - 0.32]);
      await d.grab(side, it, ready);
      // kids roll it gently; a good bowler rolls it briskly (and a slow ball deflects off the pins)
      const speed = PinAlley.SPEED + (skill - 0.6) * 1.4;
      // on the leaning lane, aim uphill by the drift you expect (about 4.2 / speed squared metres). Reading the lane is a
      // skill: a kid barely allows for it on the first ball, everyone allows more once they've seen the first one drift.
      if (this.layout.tilt) {
        const read = Math.min(1, skill * 0.95 + (this.used ? 0.35 : 0));
        tx += read * 4.2 / (speed * speed) * (this.layout.tilt / (1.1 * Math.PI / 180));
      }
      const from = new V3(rx, 0.7, this.line - 0.4), to = new V3(tx, 0.7, tz);
      const dirL = to.sub(from).normalize().multiplyScalar(speed);
      dirL.y = -0.4;
      const v = this.kit.toWorld(dirL).sub(this.kit.toWorld([0, 0, 0]));
      await d.throwVel(side, botNoise(v, skill, rnd), { dur: 0.34, late: 0.012 });
      await d.move(side, this.kit.toWorld([0.25 * (this.side || 1), 1.0, this.line]), 0.2);
      // watch it, then wait for the pinsetter to clear the fallen pins
      let t = 0;
      while (this.state === 'play' && t < 12 && (this.items.some(i => i.state === 'flying') || this.pending.length || this.lift.length || this.busy())) { await d.wait(side, 0.1); t += 0.1; }
    }
  }
}
PinAlley.SPEED = 4.6;    // a brisk roll (m/s)

// ROBOT BOXING: a padded, retro sparring robot in Art Deco chrome (a stepped torso with gold chevrons, a round head
// with a teal visor) stands on a plinth just out of reach, holding up round focus pads. Make a fist (squeeze the grip)
// and punch the pad that lights up. Its colour says which hand: TEAL for your left, GOLD for your right (the other hand
// still counts, for half). Speed counts: a crisp punch pays more than a push. Hit pads one after another without a
// miss and the combo grows.
// Now and then the robot winds up (its big padded glove glows and it hums) and slowly swings the glove at where your
// head is. Duck, or lean your head out of the way. Only your own head moves: nothing ever moves your view for you, and
// the glove stops short of your face. If it reaches where your head still is, you're tagged (a soft boop, no harm).
// The round starts when you punch the first pad (the big one in the middle) and lasts about half a minute; the same
// pattern of pads and swings every turn, so a family can compare.
// Real-life trick (pad work): keep your guard up between punches and punch from there, not from your hip; snap the fist
// out and back; and when the trainer swings, move your head first (slip or duck), then punch again.
// Points: a pad 1.5, up to +1.5 for speed (full at 4.5 m/s, a hard snap), times the combo (+8% per pad in a row, up to +40%); a wrong-hand
// pad half; tagged costs 3. Scaled so a perfect round would be 99.
// ACE: a perfect round: every pad hit, never tagged.
// Layouts: 0 Focus Mitts (four pads, three swings); 1 Six Pack (six pads, quick left-right pairs, four swings);
// 2 Drifting Pads (five pads that drift slowly in small circles, five swings).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.3;                                   // every line stands here: the pads have to be in reach
const RZ = STAND - 1.05;                             // the robot's middle (booth-local z)
const PAD_R = 0.085, MIN_SPEED = 1.1, FULL_SPEED = 4.5, BASE = 1.5, SPEEDPTS = 1.5;
const LIT = [1.5, 1.05];                             // how long a pad stays lit (start, end of round)
const WIND = 1.0, REACH = 0.55, HOLD = 0.2, BACK = 0.6, TAG_R = 0.2, SHORT = 0.16;   // a swing: wind-up, reach, hold, back (s); tagged within; stops short
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// pads: [x, y, z, hand] (hand 'L' teal, 'R' gold); the start pad is pad 0; seq: [time, pad] after the start; swings: times
const LAYOUTS = [
  { name: 'Focus Mitts', pads: [[0, 1.3, -0.25, 'R'], [-0.2, 1.42, -0.22, 'L'], [0.2, 1.42, -0.22, 'R'], [-0.18, 1.18, -0.2, 'L'], [0.18, 1.18, -0.2, 'R']],
    seq: [[1.0, 1], [2.3, 2], [3.6, 1], [4.8, 4], [6.0, 3], [7.2, 2], [10.6, 1], [11.6, 2], [12.8, 3], [13.8, 4], [17.2, 2], [18.2, 1], [19.2, 4], [20.2, 3], [21.4, 2], [24.6, 1], [25.5, 2], [26.4, 3], [27.3, 4]],
    swings: [8.2, 15.0, 22.6] },
  { name: 'Six Pack', pads: [[0, 1.3, -0.25, 'R'], [-0.2, 1.48, -0.22, 'L'], [0.2, 1.48, -0.22, 'R'], [-0.24, 1.28, -0.2, 'L'], [0.24, 1.28, -0.2, 'R'], [-0.14, 1.08, -0.18, 'L'], [0.14, 1.08, -0.18, 'R']],
    seq: [[1.0, 1], [1.8, 2], [3.0, 3], [3.8, 4], [5.0, 5], [5.8, 6], [9.2, 2], [10.0, 1], [11.0, 6], [11.8, 5], [13.0, 3], [13.8, 4], [17.4, 1], [18.2, 4], [19.2, 5], [20.0, 2], [21.0, 3], [21.8, 6], [25.0, 1], [25.7, 2], [26.6, 5], [27.3, 6]],
    swings: [7.4, 15.4, 23.2, 29.2] },
  { name: 'Drifting Pads', drift: 0.06, pads: [[0, 1.3, -0.25, 'R'], [-0.21, 1.45, -0.22, 'L'], [0.21, 1.45, -0.22, 'R'], [0, 1.15, -0.2, 'L'], [-0.25, 1.22, -0.18, 'L'], [0.25, 1.22, -0.18, 'R']],
    seq: [[1.0, 1], [2.2, 2], [3.4, 3], [4.6, 4], [5.8, 5], [8.8, 2], [9.9, 1], [11.0, 5], [12.1, 4], [15.2, 3], [16.3, 2], [17.4, 1], [20.4, 4], [21.4, 5], [22.4, 3], [25.6, 2], [26.6, 1], [27.6, 3]],
    swings: [7.2, 13.6, 18.8, 23.8, 29.0] },
];

export default class RobotBoxing extends Booth {
  static info = {
    tip: 'Make a fist (grip) and punch the lit pad: teal pads with your left hand, gold with your right. Duck when it swings!',
    id: 'robobox', name: 'Robot Boxing', icon: 'star',
    how: 'Fist up (grip) and punch the lit pad. Duck or lean when the robot swings!', ace: 'A perfect round: every pad, never tagged',
    items: 1, shell: { w: 2.4, d: 2.6, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  // You box with your bare hands: no items, no tray.
  init() { super.init(); for (const it of this.items) it.dispose?.(); this.items.length = 0; return this; }
  makeItem() { return { rest() { }, dispose() { } }; }
  _buildTray() { return new THREE.Group(); }

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.root.updateMatrixWorld(true);
    this.pads = L.pads.map(([x, y, z, hand], i) => ({ i, base: new V3(x, y, z), hand, lit: 0, flash: 0, ph: i * 1.7 }));   // about half a metre in front of you
    this.rawMax = this.maxRaw();
    // a padded mat and the robot's stepped plinth
    k.cyl(0.9, 0.95, 0.03, [0, 0.115, STAND - 0.45], p.teal, { seg: 32 });
    for (let i = 0; i < 3; i++) k.box(0.7 - i * 0.12, 0.08, 0.6 - i * 0.1, [0, 0.16 + i * 0.08, RZ - 0.05], i % 2 ? p.gold : p.trim, { collide: i === 0, mat: 'wood' });
    // the robot: legs, a stepped chrome torso with gold chevrons, shoulders, a round head with a teal visor
    for (const s of [-1, 1]) { k.cyl(0.055, 0.07, 0.5, [s * 0.12, 0.6, RZ], p.white, { seg: 12 }); k.box(0.13, 0.06, 0.2, [s * 0.12, 0.38, RZ + 0.03], p.trim, {}); }
    for (let j = 0; j < 4; j++) k.box(0.42 - j * 0.05, 0.14, 0.26 - j * 0.02, [0, 0.92 + j * 0.13, RZ], j % 2 ? p.cream : p.white, { shade: 0.1 });
    for (let j = 0; j < 3; j++) for (const s of [-1, 1]) k.box(0.13, 0.025, 0.01, [s * 0.045, 1.05 + j * 0.07, RZ + 0.136], p.gold, { rot: [0, 0, s * 0.6] });
    for (const s of [-1, 1]) k.sphere(0.075, [s * 0.25, 1.36, RZ], p.metal, { seg: 12 });
    k.cyl(0.04, 0.05, 0.08, [0, 1.46, RZ], p.trim, { seg: 10 });
    k.sphere(0.13, [0, 1.6, RZ], p.white, { seg: 16 });
    k.box(0.2, 0.05, 0.05, [0, 1.62, RZ + 0.1], p.teal, { glow: true });
    k.torus(0.13, 0.012, [0, 1.6, RZ], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 24 });
    for (const s of [-1, 1]) k.cyl(0.008, 0.008, 0.1, [s * 0.09, 1.76, RZ], p.metal, { seg: 5 }), k.sphere(0.018, [s * 0.09, 1.82, RZ], p.gold, { glow: true, seg: 6 });
    // pad arms: short chrome rods from the torso to each pad's stand (static), the pads themselves move (drift, glow)
    const torso = new V3(0, 1.25, RZ + 0.1);
    for (const P of this.pads) {
      const to = P.base.clone().add(new V3(0, 0, -0.05)), mid = torso.clone().lerp(to, 0.5), d = to.clone().sub(torso);
      k.cyl(0.014, 0.014, d.length(), mid, p.metal, { rot: new Q().setFromUnitVectors(new V3(0, 1, 0), d.normalize()), seg: 6 });
    }
    const padGeo = merged([
      { geom: new THREE.CylinderGeometry(PAD_R, PAD_R, 0.05, 20), color: 0xffffff, rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(PAD_R, 0.012, 6, 20), color: 0xd8d0c0, pos: [0, 0, 0.012] },
    ]);
    this.padMeshes = this.pads.map(P => { const m = new THREE.Mesh(padGeo, new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x000000 })); this.root.add(m); return m; });
    // the swinging glove: a big padded mitt on a telescoping arm from the robot's right shoulder
    this.glove = new THREE.Mesh(merged([
      { geom: new THREE.SphereGeometry(0.1, 14, 10), color: p.red },
      { geom: new THREE.CylinderGeometry(0.06, 0.07, 0.08, 12), color: p.cream, pos: [0, 0, 0.1], rot: [Math.PI / 2, 0, 0] },
    ]), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x000000 }));
    this.arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 8), this.game.material(p.metal, 'metal'));
    this.root.add(this.glove); this.root.add(this.arm);
    this.shoulder = new V3(0.25, 1.36, RZ);
    this.gloveRest = new V3(0.32, 1.2, RZ + 0.25);
    this.simHead = null;
    this.t = null;
  }
  maxRaw() { let raw = 0, c = 0; for (const s of this.L.seq) { raw += (BASE + SPEEDPTS) * (1 + 0.08 * Math.min(c, 5)); c++; } return raw; }
  // where a pad is now (booth-local): drifting pads circle slowly
  padPos(P, out = new V3(), t = this.t ?? 0) {
    out.copy(P.base); out.y += this.fitY || 0;
    if (this.L.drift && P.i > 0) { out.x += Math.cos(t * 0.9 + P.ph) * this.L.drift; out.y += Math.sin(t * 0.9 + P.ph) * this.L.drift; }
    return out;
  }
  // your head (booth-local): the headset in the game; in the tests, a head the scripted player moves itself
  head(out = new V3()) {
    if (this.game.rig?.head) return this.kit.toLocal(this.game.rig.head(), out);
    return out.copy(this.simHead || new V3(0, 1.6, STAND));
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t = null; this.next = 0; this.raw = 0; this.combo = 0; this.hitsN = 0; this.missN = 0; this.tags = 0; this.dodges = 0;
    this.prev = [null, null];
    for (const P of this.pads) { P.lit = 0; P.flash = 0; P.on = null; }
    this.pads[0].lit = 1; this.pads[0].on = { start: true };
    this.swings = this.L.swings.map(t => ({ t, state: 'wait' }));
    this.simHead = new V3(0, 1.6, STAND);
    this.detail = '';
    this.show();
  }
  busy() { return false; }

  // ------------------------------------------------------------------ per frame: punches, the pattern, the swings
  tick(dt) {
    if (this.state !== 'play') { this.show(); return; }
    if (this.t != null) this.t += dt;
    const t = this.t;
    // fists: a hand with the grip squeezed, moving fast, passing through a lit pad
    this.game.input.hands.forEach((h, hi) => {
      if (!h.connected) return;
      const now = this.kit.toLocal(h.pos), was = this.prev[hi];
      this.prev[hi] = now;
      if (!was || !h.gripOn) return;
      const v = now.clone().sub(was), speed = v.length() / Math.max(dt, 1e-3);
      if (speed < MIN_SPEED) return;
      for (const P of this.pads) {
        if (!P.on) continue;
        const c = this.padPos(P), seg = v.clone(), L2 = seg.lengthSq();
        const f = L2 > 1e-9 ? clamp(c.clone().sub(was).dot(seg) / L2, 0, 1) : 0;
        if (was.clone().addScaledVector(seg, f).distanceTo(c) > PAD_R + 0.03) continue;
        if (seg.z > -0.1 * seg.length()) continue;   // a punch goes forward into the pad, not back out of it
        this.punch(P, h, hi, speed);
      }
    });
    if (t != null) {
      const end = this.L.seq[this.L.seq.length - 1][0] + 2.5;
      // pads light on the pattern; one left unpunched goes dark and breaks the combo
      while (this.next < this.L.seq.length && this.L.seq[this.next][0] <= t) {
        const [st, i] = this.L.seq[this.next++], P = this.pads[i];
        P.on = { t: st, life: LIT[0] + (LIT[1] - LIT[0]) * clamp(st / end, 0, 1) }; P.lit = 1;
        this.game.audio?.play('tick', { pos: this.kit.toWorld(this.padPos(P)), strength: 0.35 });
      }
      for (const P of this.pads) if (P.on && !P.on.start && t > P.on.t + P.on.life) { P.on = null; P.lit = 0; this.missN++; this.combo = 0; }
      for (const S of this.swings) this.swing(S, t);
      this.points = Math.max(0, 99 * this.raw / this.rawMax);
      this.detail = `${this.hitsN} of ${this.L.seq.length} pads${this.tags ? `, tagged ${this.tags}x` : ''}${this.dodges ? `, ${this.dodges} dodge${this.dodges > 1 ? 's' : ''}` : ''}`;
      if (t > end && this.swings.every(S => S.state === 'done') && !this.cleared) {
        this.game.audio?.play('bell', { pos: this.kit.toWorld([0, 1.7, RZ]) });
        if (!this.missN && !this.tags) this.makeAce(this.kit.toWorld([0, 2.0, RZ]));
        this.clear();
      }
    }
    this.show();
  }
  idleTick() { this.show(); }

  punch(P, h, hi, speed) {
    const at = this.kit.toWorld(this.padPos(P));
    P.on = null; P.lit = 0; P.flash = 1;
    h.pulse(clamp(0.4 + speed / 8, 0.4, 1), 50);
    this.game.audio?.play('thunk', { pos: at, strength: clamp(speed / 4, 0.4, 1) });
    if (this.t == null) {   // the start pad: the bell, and the round begins
      this.t = 0; this.next = 0;
      this.game.audio?.play('bell', { pos: this.kit.toWorld([0, 1.7, RZ]) });
      this.game.fx?.say?.('Box!', this.kit.toWorld([0, 1.95, RZ]));
      return;
    }
    const right = (P.hand === 'L' ? 0 : 1) === hi;
    const pts = (BASE + SPEEDPTS * clamp((speed - MIN_SPEED) / (FULL_SPEED - MIN_SPEED), 0, 1)) * (1 + 0.08 * Math.min(this.combo, 5)) * (right ? 1 : 0.5);
    this.raw += pts; this.hitsN++; this.combo++;
    this.game.fx?.burst?.('sparkle', at, P.hand === 'L' ? this.pal.teal : this.pal.gold, 0.4);
    if (this.combo >= 4 && this.combo % 4 === 0) this.game.fx?.say?.(`${this.combo} in a row!`, at.clone().add(new V3(0, 0.25, 0)));
  }
  // a slow swing at your head: wind up, reach to where your head was (stopping short), hold, draw back
  swing(S, t) {
    if (S.state === 'wait' && t >= S.t) {
      S.state = 'wind'; S.aim = this.head();
      this.game.audio?.play('creak', { pos: this.kit.toWorld(this.shoulder), strength: 0.6 });
      this.game.audio?.play('whistle', { pos: this.kit.toWorld(this.shoulder), strength: 0.25 });
    }
    if (S.state === 'wind' && t >= S.t + WIND) S.state = 'reach';
    if (S.state === 'reach' && t >= S.t + WIND + REACH) {
      S.state = 'hold';
      const hd = this.head();
      if (hd.distanceTo(S.aim) < TAG_R) {
        this.tags++; this.raw -= 3; this.combo = 0;
        this.game.audio?.play('boing', { pos: this.kit.toWorld(S.aim), strength: 0.5 });
        this.game.fx?.say?.('Tagged! Duck next time', this.kit.toWorld(S.aim.clone().add(new V3(0, 0.3, -0.4))));
        for (const h of this.game.input.hands) h.pulse(0.5, 120);
      } else {
        this.dodges++;
        this.game.audio?.play('whoosh', { pos: this.kit.toWorld(S.aim), strength: 0.4 });
        this.game.fx?.say?.('Nice dodge!', this.kit.toWorld(S.aim.clone().add(new V3(0, 0.35, -0.5))));
      }
    }
    if (S.state === 'hold' && t >= S.t + WIND + REACH + HOLD) S.state = 'back';
    if (S.state === 'back' && t >= S.t + WIND + REACH + HOLD + BACK) S.state = 'done';
  }
  gloveAt(out = new V3()) {
    const t = this.t ?? 0;
    out.copy(this.gloveRest);
    for (const S of this.swings || []) {
      if (S.state === 'wait' || S.state === 'done') continue;
      const tip = S.aim.clone().add(this.shoulder.clone().sub(S.aim).setLength(SHORT));
      const u = S.state === 'wind' ? 0 : S.state === 'reach' ? (t - S.t - WIND) / REACH : S.state === 'hold' ? 1 : 1 - (t - S.t - WIND - REACH - HOLD) / BACK;
      const e = u * u * (3 - 2 * u);
      out.copy(this.gloveRest).lerp(tip, clamp(e, 0, 1));
      if (S.state === 'wind') out.y += Math.sin(t * 12) * 0.01;
      out.k = S.state === 'wind' ? 0.5 + 0.5 * Math.sin(t * 10) : S.state === 'reach' ? 1 : 0.3;
      return out;
    }
    out.k = 0;
    return out;
  }
  show() {
    const p = this.pal, pos = new V3();
    this.pads.forEach((P, i) => {
      const m = this.padMeshes[i];
      this.padPos(P, m.position);
      const c = P.hand === 'L' ? p.teal : p.gold;
      m.material.color.set(P.lit ? c : p.cream);
      m.material.emissive.set(P.lit ? c : 0x000000).multiplyScalar(P.lit ? 0.6 : 0);
      if (P.flash > 0) { m.material.emissive.set(0xffffff).multiplyScalar(P.flash * 0.6); P.flash = Math.max(0, P.flash - 0.08); }
      m.scale.setScalar(P.i === 0 && P.on?.start ? 1.35 : 1);
    });
    const g = this.gloveAt(pos);
    this.glove.position.copy(g);
    this.glove.lookAt(this.kit.toWorld(this.head()));
    this.glove.material.emissive.set(p.red).multiplyScalar(0.5 * (g.k || 0));
    const d = g.clone().sub(this.shoulder);
    this.arm.position.copy(this.shoulder).addScaledVector(d, 0.5);
    this.arm.scale.set(1, d.length(), 1);
    this.arm.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
  }
  aimTargets() { return this.pads.filter(P => P.on).map(P => this.kit.toWorld(this.padPos(P))); }

  // ------------------------------------------------------------------ a scripted boxer
  // Guard up; when a pad lights, after a reaction time, the matching hand (now and then the wrong one) snaps a fist
  // through it and comes back. When the robot winds up, after a reaction time, the head ducks (or doesn't: a kid
  // sometimes just watches) and comes back up after the swing.
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    const P = { react: bySkill(skill, [0.55, 0.36, 0.25]), sd: bySkill(skill, [0.2, 0.1, 0.05]), speed: bySkill(skill, [2.0, 2.8, 3.6]), aim: bySkill(skill, [0.05, 0.03, 0.015]),
      lapse: bySkill(skill, [0.15, 0.085, 0.02]), wrong: bySkill(skill, [0.2, 0.06, 0.005]), dodge: bySkill(skill, [0.55, 0.9, 0.97]), dreact: bySkill(skill, [0.5, 0.35, 0.25]) };
    const guard = s => this.kit.toWorld([s === 'left' ? -0.17 : 0.17, 1.3 + (this.fitY || 0), STAND - 0.12]);
    await d.move('left', guard('left'), 0.4); await d.move('right', guard('right'), 0.4);
    // jab the start pad
    const jab = async (side, P, speed, aimErr) => {
      const c = this.kit.toWorld(this.padPos(P, new V3(), (this.t ?? 0) + 0.15)).add(aimErr);
      const from = guard(side), through = c.clone().add(new V3(0, 0, -0.06)), dist = from.distanceTo(through);
      await d.set(side, 'grip', 1);
      await d.path(side, [from, through], dist / speed);
      await d.path(side, [through, from], 0.22);
      await d.set(side, 'grip', 0);
    };
    await jab('right', this.pads[0], P.speed, new V3());
    const seen = new Set(), busy = { left: false, right: false };
    const head = this.simHead;
    // punching loop (and dodging, checked every step)
    const dodged = new Set();
    while (alive()) {
      // a swing winding up: react, duck, wait it out, come back up
      const S = this.swings?.find(S => S.state === 'wind' && !dodged.has(S));
      if (S) {
        dodged.add(S);
        const r = Math.max(0.1, P.dreact + g() * 0.08);
        await d.wait('left', Math.max(0, S.t + r - this.t));
        if (rnd() < P.dodge) {
          const y0 = head.y;
          await d.custom('left', (h, tt) => { head.y = y0 - 0.32 * Math.min(1, tt / 0.3); return tt >= 0.3; });
          await d.custom('left', () => !alive() || S.state === 'back' || S.state === 'done');
          await d.custom('left', (h, tt) => { head.y = y0 - 0.32 * Math.max(0, 1 - tt / 0.3); return tt >= 0.3; });
        }
        continue;
      }
      const lit = this.pads.filter(Q2 => Q2.on && !Q2.on.start && !seen.has(Q2.on));
      if (!lit.length) { await d.wait('left', 1 / 72); continue; }
      const Pd = lit[0], on = Pd.on;
      seen.add(on);
      if (rnd() < P.lapse) continue;
      let side = Pd.hand === 'L' ? 'left' : 'right';
      if (rnd() < P.wrong) side = side === 'left' ? 'right' : 'left';
      const delay = Math.max(0.12, P.react + g() * P.sd) - (this.t - on.t);
      if (delay > 0) await d.wait(side, delay);
      if (!alive() || Pd.on !== on) continue;
      await jab(side, Pd, P.speed * (0.85 + 0.3 * rnd()), new V3(g(), g(), 0).multiplyScalar(P.aim));
    }
  }
}

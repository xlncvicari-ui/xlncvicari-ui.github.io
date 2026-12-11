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
    this.deco();
  }
  // ---- round six: a Deco gymnasium behind the robot (a stepped wall, a big round-timer dial, pennants), the canyon
  // beyond, ring posts and ropes behind and beside the robot, and more of the robot itself (all out of punching reach)
  deco() {
    const k = this.kit, p = this.pal;
    decoCanyon(k, p, { x0: -2.0, x1: 2.0, z: RZ - 2.3, h: 3.3, seed: 17 + this.variant, towers: [[-1.35, 4.3], [1.4, 3.8]] });
    // the gym wall: cream with stepped setbacks, teal glass windows, a gold sunburst dial (the bell clock) in the middle
    const wz = RZ - 1.35;
    k.box(2.6, 2.3, 0.12, [0, 1.15, wz], p.cream, { shade: 0.12 });
    for (let j = 0; j < 3; j++) k.box(2.0 - j * 0.6, 0.18, 0.14, [0, 2.39 + j * 0.18, wz], j % 2 ? p.white : p.cream, { shade: 0.1 }), k.box(2.02 - j * 0.6, 0.025, 0.15, [0, 2.48 + j * 0.18, wz], p.gold, {});
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
      const x = s * (0.75 + i * 0.32);
      k.box(0.2, 0.9, 0.01, [x, 1.45, wz + 0.065], p.accent, { glow: i === 0, ground: false });
      k.box(0.24, 0.03, 0.015, [x, 1.92, wz + 0.067], p.gold, { ground: false });
      for (let j = 0; j < 3; j++) k.box(0.22, 0.012, 0.012, [x, 1.15 + j * 0.3, wz + 0.068], p.white, { ground: false });
    }
    const dy = 2.05;
    k.cyl(0.3, 0.3, 0.03, [0, dy, wz + 0.07], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 28, ground: false });
    k.cyl(0.24, 0.24, 0.035, [0, dy, wz + 0.075], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 28, ground: false });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.box(0.014, i % 3 ? 0.03 : 0.06, 0.006, [Math.sin(a) * 0.2, dy + Math.cos(a) * 0.2, wz + 0.095], p.gold, { rot: [0, 0, -a], ground: false }); }
    k.box(0.012, 0.16, 0.006, [0.04, dy + 0.07, wz + 0.098], p.accent, { rot: [0, 0, -0.5], ground: false, glow: true });
    k.sphere(0.02, [0, dy, wz + 0.1], p.gold, { seg: 8 });
    for (let i = 0; i < 15; i++) { const a = Math.PI * (i + 0.5) / 15, l = (i % 2 ? 0.16 : 0.24) * decoJit(i, 0.08); k.box(0.022, l, 0.012, [Math.cos(a) * (0.32 + l / 2), dy + Math.sin(a) * (0.32 + l / 2), wz + 0.07], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    // pennants strung across the top of the wall
    for (let i = 0; i < 11; i++) { const x = -1.15 + i * 0.23; k.cone(0.06, 0.13, [x, 2.2 - Math.sin(i / 10 * Math.PI) * 0.08, wz + 0.1], [p.teal, p.gold, p.red][i % 3], { seg: 3, rot: [Math.PI, 0, 0], ground: false }); }
    // ring posts behind the robot and ropes running forward along the sides (they stop well short of you)
    for (const s of [-1, 1]) {
      const x = s * 1.0, z0 = RZ - 0.55, z1 = STAND - 0.55;
      k.cyl(0.04, 0.05, 1.3, [x, 0.75, z0], p.white, { seg: 10 });
      k.box(0.12, 0.1, 0.12, [x, 0.15, z0], p.trim, {});
      for (let j = 0; j < 3; j++) k.cyl(0.06 - j * 0.012, 0.06 - j * 0.012, 0.045, [x, 1.42 + j * 0.045, z0], j % 2 ? p.gold : p.trim, { seg: 10 });
      k.sphere(0.035, [x, 1.57, z0], p.accent, { glow: true, seg: 8 });
      k.cyl(0.035, 0.045, 1.2, [x, 0.7, z1], p.white, { seg: 10 });
      k.box(0.11, 0.1, 0.11, [x, 0.15, z1], p.trim, {});
      k.cyl(0.05, 0.05, 0.05, [x, 1.32, z1], p.gold, { seg: 10 });
      for (let j = 0; j < 3; j++) k.box(0.022, 0.022, z1 - z0, [x, 0.65 + j * 0.25, (z0 + z1) / 2], [p.red, p.cream, p.teal][j], {});
    }
    for (let j = 0; j < 3; j++) k.box(2.0, 0.022, 0.022, [0, 0.7 + j * 0.25, RZ - 0.55], [p.red, p.cream, p.teal][j], {});
    // the robot, dressed: a chest dial, a gold belt and buckle, stepped shoulder fins, ear discs, chrome feet
    k.cyl(0.06, 0.06, 0.012, [0, 1.25, RZ + 0.122], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18 });
    k.cyl(0.04, 0.04, 0.014, [0, 1.25, RZ + 0.125], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 18, glow: true });
    k.box(0.44, 0.05, 0.28, [0, 0.86, RZ], p.gold, {});
    k.box(0.09, 0.07, 0.02, [0, 0.86, RZ + 0.145], p.trim, {});
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) k.box(0.02, 0.1 - j * 0.025, 0.12 - j * 0.03, [s * (0.3 + j * 0.025), 1.4 + j * 0.03, RZ], j % 2 ? p.gold : p.white, {});
      k.cyl(0.045, 0.045, 0.03, [s * 0.135, 1.6, RZ], p.gold, { rot: [0, 0, Math.PI / 2], seg: 14 });
      k.cyl(0.025, 0.025, 0.034, [s * 0.135, 1.6, RZ], p.accent, { rot: [0, 0, Math.PI / 2], seg: 12, glow: true });
      k.box(0.15, 0.014, 0.23, [s * 0.12, 0.357, RZ + 0.04], p.gold, {});
    }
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

// ---------------------------------------------------------------- Mars Art Deco dressing (round six)
// Static parts only, through the kit (merged into the booth's one mesh), and never a collider: nothing here can touch a
// ball, a bolt or a hand. Repeated pieces get a small tint and size wobble so nothing looks stamped.
const decoJit = (i, a = 0.08) => 1 - a / 2 + a * (((Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1 + 1) % 1);
const decoTint = (c, i, a = 0.08) => new THREE.Color(c).multiplyScalar(decoJit(i, a));
// a chrome pylon: a plinth, a fluted shaft with gold bands, a stepped cap and a teal glass lamp on a gold finial
function decoPylon(k, p, x, z, h, w = 0.14) {
  k.box(w + 0.08, 0.14, w + 0.08, [x, 0.07, z], p.trim, {});
  k.box(w + 0.04, 0.05, w + 0.04, [x, 0.165, z], p.gold, {});
  k.box(w, h - 0.19, w, [x, 0.19 + (h - 0.19) / 2, z], p.white, { shade: 0.1 });
  for (const s of [-1, 1]) k.box(0.012, h - 0.5, 0.008, [x + s * w * 0.22, 0.2 + (h - 0.3) / 2, z + w / 2 + 0.002], p.teal, {});
  for (let j = 0; j < 3; j++) k.box(w + 0.014, 0.024, w + 0.014, [x, 0.55 + j * (h - 0.75) / 2.4, z], p.gold, {});
  for (let j = 0; j < 3; j++) k.box(w + 0.07 - j * 0.045, 0.07, w + 0.07 - j * 0.045, [x, h + 0.035 + j * 0.07, z], j % 2 ? p.gold : p.trim, {});
  k.cyl(0.01, 0.018, 0.14, [x, h + 0.28, z], p.gold, { seg: 6 });
  k.cyl(0.032, 0.026, 0.07, [x, h + 0.38, z], p.accent, { seg: 8, glow: true });
  k.cone(0.03, 0.05, [x, h + 0.44, z], p.gold, { seg: 8 });
}
// the gate over a booth: two pylons, a lintel with chevrons, a gold sunburst fan with a teal glass eye
function decoGate(k, p, { w, z, h = 2.3, rays = 15, lintel = true, fan = 0.62 }) {
  for (const s of [-1, 1]) decoPylon(k, p, s * w / 2, z, h);
  if (!lintel) return;
  k.box(w, 0.08, 0.1, [0, h + 0.1, z], p.trim, {});
  k.box(w, 0.025, 0.11, [0, h + 0.05, z], p.gold, {});
  const n = Math.max(3, Math.floor(w / 0.32));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) if (Math.abs(-w / 2 + (i + 0.5) * w / n) > 0.3) k.box(0.09, 0.016, 0.01, [-w / 2 + (i + 0.5) * w / n + s * 0.03, h + 0.1, z + 0.056], p.gold, { rot: [0, 0, s * 0.6], ground: false });
  const cy = h + 0.15;
  for (let i = 0; i < rays; i++) {
    const a = Math.PI * (i + 0.5) / rays, len = (i % 2 ? 0.76 : 1) * fan * decoJit(i, 0.06);
    k.box(0.034, len, 0.02, [Math.cos(a) * (0.16 + len / 2), cy + Math.sin(a) * (0.16 + len / 2), z], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.17, 0.17, 0.04, [0, cy, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
  k.cyl(0.11, 0.11, 0.05, [0, cy, z + 0.005], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false, glow: true });
  k.torus(0.135, 0.008, [0, cy, z + 0.03], p.white, { seg: 24, tseg: 4, ground: false });
}
// the canyon behind a booth (from x0 to x1, its face at z, going back): stepped strata mesas in two rows with tinted
// bands, hoodoo pillars at the ends, dunes at the foot, and optional Deco towers with teal glass (towers: [[x, h], ...])
function decoCanyon(k, p, { x0, x1, z, h = 2.8, seed = 1, towers = [], dunes = true }) {
  const sand = p.sand ?? p.floor, stone = p.stone ?? p.wood, strata = [stone, p.red, sand, p.deck ?? stone, stone];
  const n = Math.max(3, Math.round((x1 - x0) / 0.42)), cw = (x1 - x0) / n;
  for (let row = 0; row < 2; row++) for (let i = 0; i < n + row; i++) {
    const x = x0 + cw * (i + 0.5 - row * 0.5), hh = (h + row * 0.75) * (0.86 + 0.14 * Math.sin(i * 1.7 + seed * 2.3 + row)) + ((i + seed) % 3) * 0.12;
    const d = 0.4 + (i % 2) * 0.08, zz = z - d / 2 - row * 0.62 - (i % 2) * 0.05;
    for (let j = 0; j < 5; j++) {
      const bh = hh / 5 * (j === 4 ? 0.8 : 1), y = j * hh / 5 + bh / 2, inset = j * 0.012 + (j === 4 ? 0.04 : 0);
      k.box(cw * 1.04 - inset, bh, d - inset, [x, y, zz], decoTint(strata[(i + j + seed + row) % 5], i * 7 + j + row * 31).multiplyScalar(row ? 0.88 : 1), { shade: 0.06 });
    }
  }
  for (const [x, s] of [[x0 - 0.12, -1], [x1 + 0.12, 1]]) for (const [dz, hh, r] of [[0.1, h * 0.95, 0.2], [-0.5, h * 1.12, 0.25]]) {
    k.cyl(r * 0.78, r, hh, [x + s * 0.05, hh / 2, z + dz], stone, { seg: 6 });
    k.cyl(r * 0.84, r * 0.84, 0.12, [x + s * 0.05, hh * 0.56, z + dz], p.red, { seg: 6 });
    k.cyl(r * 0.6, r * 0.8, 0.22, [x + s * 0.05, hh + 0.11, z + dz], sand, { seg: 6 });
  }
  if (dunes) for (let i = 0; i < 4; i++) {
    const x = x0 + (x1 - x0) * (i + 0.5) / 4 + Math.sin(i * 2.1 + seed) * 0.2, r = 0.35 + 0.12 * ((i + seed) % 3);
    k.sphere(r, [x, 0.02, z + 0.22], decoTint(sand, i + seed * 5, 0.1), { scale: [1.6, 0.3, 0.7], seg: 12, shade: 0.1 });
  }
  for (const [tx, th] of towers) decoTower(k, p, tx, z - 0.75, th);
}
// a stepped Art Deco tower: three setbacks in cream and white with gold bands, glowing teal window strips and a spire
function decoTower(k, p, x, z, h) {
  const tiers = [[0.62, h * 0.5], [0.46, h * 0.3], [0.3, h * 0.2]];
  let y = 0;
  tiers.forEach(([w, th], i) => {
    k.box(w, th, w * 0.8, [x, y + th / 2, z], i % 2 ? p.white : p.cream, { shade: 0.12 });
    k.box(w + 0.03, 0.04, w * 0.8 + 0.03, [x, y + th, z], p.gold, {});
    for (let j = -1; j <= 1; j++) k.box(0.035, th * 0.66, 0.01, [x + j * w * 0.26, y + th * 0.5, z + w * 0.4 + 0.004], p.accent, { glow: i === 0 || j === 0, ground: false });
    y += th;
  });
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (i + 0.5) / 7, len = i % 2 ? 0.14 : 0.2;
    k.box(0.02, len, 0.012, [x + Math.cos(a) * (0.06 + len / 2), y - 0.2 + Math.sin(a) * (0.06 + len / 2), z + 0.13], p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.006, 0.03, 0.5, [x, y + 0.25, z], p.gold, { seg: 6 });
  k.sphere(0.035, [x, y + 0.52, z], p.bulb2, { glow: true, seg: 8 });
}
// chevrons in a row (a counter front, a plinth): pairs of gold slats meeting in a V
function decoChevrons(k, p, x0, x1, y, z, step = 0.5, col) {
  const n = Math.max(1, Math.round((x1 - x0) / step));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) k.box(0.13, 0.025, 0.01, [x0 + (i + 0.5) * (x1 - x0) / n + s * 0.045, y, z], col ?? p.gold, { rot: [0, 0, s * 0.6], ground: false });
}

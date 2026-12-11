// HANG TOUGH: a padded bar hangs on two ropes from a wooden frame, just above your head, over a soft foam pad. Reach up
// and take it with both hands (squeeze both grips): the clock starts. The bar sways (or turns, or bobs) gently, and your
// hands go with it. Beside each hand a little lantern lights up on a beat, showing a button: the trigger, or the face
// button (A on the right, X on the left). Press that button on that hand as its ring closes to tighten your grip.
// A miss, a wrong button, or a hand that drifts off the bar loosens that hand: its grip sleeve dims and the controller
// rattles. A hand whose grip runs out slips off; when both have slipped you drop onto the foam. 45 seconds.
// Real-life trick (dead hangs and monkey bars): keep the grip relaxed and steady instead of squeezing hard all the time,
// let your arms ride with the swing instead of fighting it, and reset your grip in rhythm, one hand at a time.
// Comfort: your view never moves. You stand the whole time; "dropping" is the bar swinging up out of reach, a soft thump
// on the pad and a short dim, nothing more.
// Here: the beats come in the same order every turn of a layout (a family compares fairly; a practised player learns
// it), alternating hands, quicker as the clock runs down. A press counts within 0.22 s of the ring closing.
// Each grip loses a little all the time (tired arms), more after every miss, and gets some back on every clean press.
// Points: 99 x (0.55 x seconds held / 45 + 0.45 x (clean presses / all the beats of the 45 s) ^ 1.25). ACE: hang the full 45 s
// with no misses.
// Layouts: STEADY SWAY (side to side), TURNING BAR (it turns slowly back and forth, so your hands go forward and back),
// BOBBING BAR (it rises and dips; the beat follows the bob).
import { THREE, V3, Q, clamp, rng } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.3;
const BAR_Z = STAND - 0.12, HOLD_X = 0.2, BAR_L = 0.7;
const GRAB_R = 0.16, SLIP_D = 0.17;                       // reach to take the bar; a hand further than this from its spot slips
const ROUND = 45, WIN = 0.15, NEAR = 0.45, SHOW = 1.3;    // hang time, press window, wrong-button window, how early a beat shows
const TIRE = 0.022, MISS = 0.4,  CLEAN = 0.08, OFF = 0.7; // grip lost a second, per miss, won per clean press, a second off the bar
const LAYOUTS = [
  { name: 'Steady Sway', gap: [1.7, 0.95], move: t => ({ x: 0.07 * Math.sin(t * 1.05), y: 0, z: 0.025 * Math.sin(t * 0.8), yaw: 0 }) },
  { name: 'Turning Bar', gap: [1.75, 1.0], move: t => ({ x: 0.02 * Math.sin(t * 0.9), y: 0, z: 0, yaw: 0.42 * Math.sin(t * 0.6) }) },
  { name: 'Bobbing Bar', gap: [1.6, 0.9], move: t => ({ x: 0.02 * Math.sin(t * 0.7), y: 0.065 * Math.sin(t * 1.25), z: 0, yaw: 0 }) },
];
// The beats: alternating hands mostly, sometimes the same hand twice; the button for each from a seeded draw (fixed per layout)
function schedule(L, seed) {
  const r = rng(seed), out = [];
  let t = 2.2, hand = 'L';
  while (t < ROUND - 0.4) {
    out.push({ t, hand, btn: r() < 0.5 ? 'trigger' : 'a' });
    const k = t / ROUND;
    t += L.gap[0] + (L.gap[1] - L.gap[0]) * k;
    hand = r() < 0.8 ? (hand === 'L' ? 'R' : 'L') : hand;
  }
  return out;
}

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted hangers: timing error (s), wrong button, missed beat, how far behind the swing the hands ride (s)
const BOT = { timing: [0.17, 0.085, 0.05], wrong: [0.14, 0.035, 0.004], lapse: [0.12, 0.025, 0.003], lag: [0.35, 0.2, 0.08] };

// ------------------------------------------------------------------ boardwalk dressing (round six detail pass)
// Static only, merged by the kit, never a collider: a carved marquee gate, rope and brass on the counter, a seaside
// diorama behind the targets. Copied per booth on purpose (one file per booth); each booth composes its own scene.
const fr = x => x - Math.floor(x);
const tint = (c, i, a = 0.07) => new THREE.Color(c).multiplyScalar(1 - a + 2 * a * fr(Math.sin(i * 12.9898 + 4.1) * 43758.5453));

export default class HangTough extends Booth {
  static info = {
    id: 'barhang', name: 'Hang Tough', icon: 'bar',
    how: 'Grab the bar with both grips. Press the button that lights up by each hand, on the beat.', ace: 'Hang all 45 s with no misses',
    tip: 'Reach up and squeeze both grips on the bar. Then press the lit button on each hand as its ring closes.',
    items: 0, shell: { w: 2.2, d: 1.6, walls: false, back: false, counter: false }, wrap: 1.6,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };
  _buildTray() { return new THREE.Group(); }

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.beats = schedule(L, 7100 + this.variant * 13);
    // ---- the frame: two tall posts, a beam, the foam pad under you
    const top = 2.7;
    for (const s of [-1, 1]) {
      k.box(0.1, top, 0.1, [s * 0.75, top / 2, BAR_Z], p.wood, { collide: true, mat: 'wood' });
      k.box(0.1, 0.06, 0.5, [s * 0.75, 0.03, BAR_Z], p.wood, {});
      for (let i = 0; i < 4; i++) k.box(0.11, 0.06, 0.11, [s * 0.75, 0.5 + i * 0.55, BAR_Z], i % 2 ? p.cloth1 : p.cloth2, {});
    }
    k.box(1.62, 0.12, 0.12, [0, top + 0.06, BAR_Z], p.trim, {});
    k.box(1.3, 0.08, 1.1, [0, 0.04, STAND - 0.05], p.blue, { ground: false });
    k.box(1.34, 0.02, 1.14, [0, 0.085, STAND - 0.05], p.cream, { ground: false });
    for (let i = 0; i < 5; i++) k.sphere(0.04, [-0.6 + i * 0.3, top + 0.15, BAR_Z], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 8 });
    // ---- the bar (moving): padded tube, two grip sleeves, end caps; ropes drawn each frame
    const vm = this.game.material(0, 'vertex');
    this.bar = new THREE.Group(); this.root.add(this.bar);
    this.bar.add(new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.03, 0.03, BAR_L, 14), color: p.cloth1, rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.SphereGeometry(0.035, 10, 8), color: p.trim, pos: [-BAR_L / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.035, 10, 8), color: p.trim, pos: [BAR_L / 2, 0, 0] },
      // cloth tape wound between the grips, brass collars where the ropes tie on, gold end studs
      ...[-0.1, -0.05, 0, 0.05, 0.1].map(x => ({ geom: new THREE.TorusGeometry(0.031, 0.004, 4, 14), color: p.cream, pos: [x, 0, 0], rot: [0, Math.PI / 2, 0.3] })),
      ...[-1, 1].map(s => ({ geom: new THREE.CylinderGeometry(0.036, 0.036, 0.025, 14), color: p.gold, pos: [s * (BAR_L / 2 - 0.05), 0, 0], rot: [0, 0, Math.PI / 2] })),
      ...[-1, 1].map(s => ({ geom: new THREE.SphereGeometry(0.014, 8, 6), color: p.gold, pos: [s * (BAR_L / 2 + 0.03), 0, 0] })),
    ]), vm));
    this.sleeves = [-1, 1].map(s => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.12, 14).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: p.green }));
      m.position.set(s * HOLD_X, 0, 0); this.bar.add(m); return m;
    });
    this.ropes = [-1, 1].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 6).translate(0, 0.5, 0), this.game.material(p.cream, 'matte')); this.root.add(m); return m; });
    this.top = top;
    // the beat lanterns beside each hand: a trigger tab below, a round button above; and the closing rings
    this.lamps = ['L', 'R'].map(side => {
      const s = side === 'L' ? -1 : 1, g = new THREE.Group();
      const trig = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.05, 0.02), new THREE.MeshBasicMaterial({ color: p.dark }));
      trig.position.set(0, -0.08, 0.02);
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.014, 16).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: p.dark }));
      face.position.set(0, 0.08, 0.02);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 24), new THREE.MeshBasicMaterial({ color: p.bulb }));
      g.add(trig, face, ring);
      g.position.set(s * (HOLD_X + 0.11), 0, 0);
      this.bar.add(g);
      return { side, g, trig, face, ring };
    });
    this.colOff = new THREE.Color(p.dark); this.colOn = new THREE.Color(p.bulb2); this.colGood = new THREE.Color(p.gold);
    this.colFull = new THREE.Color(p.green); this.colLow = new THREE.Color(p.red);
    this.dress();
  }

  // ---- the look (static, no colliders): the frame as a strongman's rig (carved caps, brass bands, a striped banner
  // board), a circus ring curb round the foam, and ahead of you a little big-top: a striped canvas front with a peaked
  // pediment, a star medallion, flag poles, a bulb marquee, and a strongman's corner (dumbbell on a drum, clubs, chalk)
  dress() {
    const k = this.kit, p = this.pal, top = this.top;
    for (const s of [-1, 1]) {
      const x = s * 0.75;
      k.box(0.16, 0.1, 0.16, [x, 0.05, BAR_Z], p.trim);
      k.box(0.14, 0.04, 0.14, [x, top + 0.14, BAR_Z], p.gold);
      k.sphere(0.05, [x, top + 0.21, BAR_Z], p.gold, { seg: 10 });
      k.cone(0.018, 0.09, [x, top + 0.29, BAR_Z], p.gold, { seg: 6 });
      for (let i = 0; i < 6; i++) k.torus(0.058, 0.007, [x, 2.2 + i * 0.03, BAR_Z], tint(p.sand, i), { rot: [Math.PI / 2, 0, 0], seg: 10, tseg: 4 });
    }
    k.box(1.0, 0.2, 0.03, [0, top + 0.26, BAR_Z], tint(p.wall, 2));
    k.stripes(0.92, 0.1, 0.01, 7, [0, top + 0.26, BAR_Z + 0.018], [p.cloth1, p.cloth2]);
    for (const s of [-1, 1]) k.box(0.03, 0.22, 0.04, [s * 0.5, top + 0.26, BAR_Z], p.gold);
    // the ring curb round the pad
    const cx = 0, cz = STAND - 0.05, R = 0.95, n = 24;
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; k.box(2 * Math.PI * R / n * 1.02, 0.1, 0.07, [cx + Math.cos(a) * R, 0.05, cz + Math.sin(a) * R], i % 2 ? p.cloth1 : p.cloth2, { rot: [0, Math.PI / 2 - a, 0] }); }
    k.torus(R, 0.012, [cx, 0.105, cz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 4 });
    // the big-top front ahead
    const fz = -1.4, fw = 2.0;
    k.stripes(fw, 1.9, 0.03, 10, [0, 0.95, fz], [p.cloth1, p.cloth2]);
    k.box(fw + 0.06, 0.07, 0.06, [0, 1.92, fz + 0.02], p.trim);
    for (let i = 0; i < 10; i++) { const x = -fw / 2 + fw * (i + 0.5) / 10; k.cyl(0.1, 0.1, 0.012, [x, 1.86, fz + 0.035], i % 2 ? p.cloth2 : p.cloth1, { rot: [Math.PI / 2, 0, 0], seg: 10, ground: false }); }
    k.cone(1.08, 0.75, [0, 2.32, fz], tint(p.cloth1, 4), { seg: 3, scale: [1, 1, 0.04], ground: false });
    k.cone(0.92, 0.62, [0, 2.29, fz + 0.012], tint(p.cloth2, 5), { seg: 3, scale: [1, 1, 0.04], ground: false });
    k.cyl(0.2, 0.2, 0.03, [0, 2.24, fz + 0.04], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false });
    k.cyl(0.15, 0.15, 0.034, [0, 2.24, fz + 0.042], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false });
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, l = i % 2 ? 0.08 : 0.13; k.box(0.024, l, 0.012, [Math.sin(a) * l / 2, 2.24 + Math.cos(a) * l / 2, fz + 0.062], i % 2 ? p.cream : p.gold, { rot: [0, 0, -a], ground: false }); }
    k.sphere(0.035, [0, 2.24, fz + 0.07], p.bulb2, { glow: true, seg: 8 });
    for (let i = 0; i <= 8; i++) { const t = i / 8, x = -0.98 + 0.98 * t, y = 1.96 + 0.67 * t; for (const s of [-1, 1]) k.sphere(0.018, [s * x, y, fz + 0.05], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 }); }
    k.sphere(0.04, [0, 2.7, fz], p.gold, { seg: 8 });
    for (const s of [-1, 1]) {
      const x = s * (fw / 2 + 0.08);
      k.cyl(0.03, 0.04, 3.0, [x, 1.5, fz], p.post, { seg: 8 });
      for (let i = 0; i < 3; i++) k.cyl(0.045, 0.045, 0.025, [x, 0.5 + i * 0.8, fz], i % 2 ? p.cloth1 : p.gold, { seg: 8 });
      k.sphere(0.045, [x, 3.03, fz], p.gold, { seg: 8 });
      k.cone(0.08, 0.32, [x + s * 0.17, 2.9, fz], tint(s > 0 ? p.yellow : p.blue, s), { rot: [0, 0, -s * Math.PI / 2], seg: 3, scale: [1, 1, 0.15], ground: false });
    }
    // the strongman's corner: a dumbbell on a painted drum, two clubs, a chalk bowl
    const dx = -0.62, dz = -0.95;
    k.cyl(0.2, 0.2, 0.42, [dx, 0.21, dz], p.cloth1, { seg: 16 });
    for (const y of [0.03, 0.39]) k.cyl(0.205, 0.205, 0.03, [dx, y, dz], p.gold, { seg: 16 });
    k.cyl(0.19, 0.19, 0.012, [dx, 0.425, dz], p.cream, { seg: 16 });
    k.cyl(0.015, 0.015, 0.34, [dx, 0.5, dz], p.metal, { rot: [0, 0.4, Math.PI / 2], seg: 8 });
    for (const s of [-1, 1]) k.sphere(0.075, [dx + Math.cos(0.4) * s * 0.17, 0.5, dz - Math.sin(0.4) * s * 0.17], p.dark, { seg: 12 });
    for (const s of [-1, 1]) {
      const x = 0.6 + s * 0.08;
      k.lathe([[0.0, 0], [0.04, 0.02], [0.05, 0.12], [0.03, 0.26], [0.018, 0.36], [0.026, 0.4], [0, 0.42]], [x, 0.0, -1.05], s > 0 ? p.cream : p.white, { seg: 10 });
      k.cyl(0.042, 0.042, 0.03, [x, 0.12, -1.05], s > 0 ? p.cloth1 : p.blue, { seg: 10 });
    }
    k.cyl(0.13, 0.09, 0.1, [0.62, 0.05, -0.72], p.wood, { seg: 12 });
    k.cyl(0.11, 0.11, 0.012, [0.62, 0.1, -0.72], p.white, { seg: 12 });
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.dropped = false; this.dropT = 0; this.held = 0;
    this.clean = 0; this.misses = 0; this.rattle = 0;
    this.barY = clamp((this.eye || 1.6) + 0.2, 1.3, 2.25);
    this.grip = { L: { h: null, m: 1, on: false, gone: false }, R: { h: null, m: 1, on: false, gone: false } };
    for (const b of this.beats) b.res = null;
    this.detail = '';
    this._pose(0);
  }
  busy() { return this.state === 'play' && !this.cleared; }
  get hangT() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }

  // the bar's pose at hang time t (booth-local)
  pose(t) {
    const m = this.L.move(Math.max(0, t)), grow = 1 + clamp(t, 0, ROUND) / ROUND * 0.4;
    return { p: new V3(m.x * grow, this.barY + m.y * grow, BAR_Z + m.z * grow), yaw: m.yaw * grow };
  }
  holdAt(side, t = this.hangT) {
    const P = this.pose(t), s = side === 'L' ? -1 : 1;
    return new V3(s * HOLD_X * Math.cos(P.yaw), 0, -s * HOLD_X * Math.sin(P.yaw)).add(P.p);
  }
  handOf(side) { return this.game.input.hands[side === 'L' ? 0 : 1]; }

  // ------------------------------------------------------------------ per frame
  tick(dt) {
    if (this.state !== 'play') { this._pose(this.hangT); return; }
    const t = this.hangT;
    // taking the bar: each controller takes the grip spot on its own side
    for (const side of ['L', 'R']) {
      const G = this.grip[side], h = this.handOf(side);
      if (!h.connected || G.gone || this.ended) continue;
      const local = h.holdPoint().applyMatrix4(this.inv), d = local.distanceTo(this.holdAt(side, Math.max(0, t)));
      if (!G.on && h.down('grip') && d < GRAB_R) { G.on = true; h.pulse(0.35, 30); }
      if (G.on && !h.gripOn) { G.on = false; if (t >= 0) this._slip(side, 'let go'); }
      G.d = d;
    }
    if (this.t0 < 0) {
      if (this.grip.L.on && this.grip.R.on) {
        this.t0 = this.turnTime;
        this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, this.barY, BAR_Z]) });
        this.game.fx?.say?.('Hang on!', this.kit.toWorld([0, this.barY + 0.35, BAR_Z - 0.3]));
      }
      this._pose(0);
      return;
    }
    if (!this.ended) {
      this.held = Math.min(ROUND, t);
      // tired arms, hands off their spot, hands off the bar
      for (const side of ['L', 'R']) {
        const G = this.grip[side];
        if (G.gone) continue;
        let loss = TIRE * (1 + t / 30);
        if (!G.on) loss = OFF;
        else if (G.d > SLIP_D) { loss += 0.5; if ((this.rattle += dt) > 0.15) { this.rattle = 0; this.handOf(side).pulse(0.3, 25); } }
        G.m -= loss * dt;
        if (G.m <= 0) this._slip(side, 'slipped');
      }
      this._presses(t);
      if (t >= ROUND) this._end(false);
    }
    this._pose(t);
  }
  idleTick() { this._pose(this.dropped ? this.hangT : 0); }

  _presses(t) {
    // beats that pass unanswered are misses
    for (const b of this.beats) if (!b.res && t > b.t + WIN) this._judge(b, 'miss');
    for (const side of ['L', 'R']) {
      const G = this.grip[side], h = this.handOf(side);
      if (G.gone) continue;
      const pressed = h.down('trigger') ? 'trigger' : h.down('a') ? 'a' : null;
      if (!pressed) continue;
      // the beat this press is for: the nearest open one on this hand
      let best = null, bd = Infinity;
      for (const b of this.beats) if (!b.res && b.hand === side && Math.abs(b.t - t) < bd) { bd = Math.abs(b.t - t); best = b; }
      if (!best || bd > NEAR) continue;                               // a press with no beat near does nothing
      this._judge(best, best.btn !== pressed ? 'wrong' : bd <= WIN ? 'clean' : 'miss');
    }
  }
  _judge(b, res) {
    b.res = res;
    const G = this.grip[b.hand], h = this.handOf(b.hand);
    if (G.gone) return;
    const at = this.kit.toWorld(this.holdAt(b.hand).add(new V3(0, 0.15, 0.05)));
    if (res === 'clean') {
      this.clean++; G.m = Math.min(1, G.m + CLEAN);
      this.game.audio?.play('tick', { pos: at, strength: 0.6 });
      this.game.fx?.burst?.('sparkle', at, this.pal.gold, 0.3);
      h.pulse(0.25, 20);
    } else {
      this.misses++; G.m -= MISS;
      this.game.audio?.play('squeak', { pos: at, strength: 0.4 });
      this.game.fx?.popup?.(res === 'wrong' ? 'other button!' : 'missed', at, this.player, { color: '#ffffff', size: 0.06, life: 0.5, rise: 0.08, quiet: true });
      h.pulse(0.6, 90); this.later(0.12, () => h.pulse(0.5, 60));    // the rattle
      if (G.m <= 0) this._slip(b.hand, 'slipped');
    }
    this.log.push({ ev: 'beat', res, t: +this.turnTime.toFixed(2) });
  }
  _slip(side, why) {
    const G = this.grip[side];
    if (G.gone || this.t0 < 0 || this.ended) return;
    G.gone = true; G.on = false; G.m = 0;
    this.handOf(side).pulse(0.7, 120);
    this.log.push({ ev: 'slip', side, why, t: +this.turnTime.toFixed(2) });
    if (this.grip.L.gone && this.grip.R.gone) this._end(true);
    else this.game.fx?.say?.('One hand!', this.kit.toWorld(this.holdAt(side).add(new V3(0, 0.25, 0))));
  }

  _end(drop) {
    this.ended = true; this.dropped = drop; this.dropT = this.hangT;
    const held = clamp(this.dropT, 0, ROUND), at = this.kit.toWorld([0, this.barY + 0.3, BAR_Z - 0.3]);
    if (drop) {
      // the bar swings up and away; a soft thump on the pad; a short dim (nothing moves your view)
      this.game.audio?.play('thunk', { pos: this.kit.toWorld([0, 0.1, STAND]), strength: 0.5 });
      this.game.fx?.burst?.('dust', this.kit.toWorld([0, 0.12, STAND]), this.pal.cream);
      if (this.game.rig?.fadeTo) this.game.rig.fadeTo(0.45, () => this.game.rig.fadeTo(0), 0.08);
    } else this.game.audio?.play('bell', { pos: at });
    const pts = Math.min(99, Math.round(99 * (0.55 * held / ROUND + 0.45 * (this.clean / this.beats.length) ** 1.25)));
    this.detail = `${drop ? 'held ' + held.toFixed(1) + ' s' : 'all 45 s'}, ${this.clean} of ${this.beats.length} beats clean`;
    if (!drop && this.misses === 0) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.detail = 'Hung on all 45 s, no misses! ' + this.detail; }
    else if (pts > 0) this.award(pts, drop ? '' : 'hung on!', at);
    this.later(1.1, () => this.clear());
  }

  // ------------------------------------------------------------------ drawing
  _pose(t) {
    const live = t >= 0 && !this.dropped ? t : this.dropped ? this.dropT : 0;
    const P = this.pose(live), away = this.dropped ? clamp((this.hangT - this.dropT) / 0.8, 0, 1) : 0;
    const e = away * away * (3 - 2 * away);
    this.bar.position.copy(P.p).add(new V3(0, 0.35 * e, -0.25 * e));
    this.bar.rotation.set(-0.5 * e, P.yaw, 0);
    this.bar.updateMatrix();
    for (const [i, s] of [[0, -1], [1, 1]]) {
      const a = new V3(s * (BAR_L / 2 - 0.04), 0, 0).applyMatrix4(this.bar.matrix), b = new V3(s * (BAR_L / 2 - 0.04) * 1.05, this.top, BAR_Z);
      const r = this.ropes[i], d = b.clone().sub(a);
      r.position.copy(a); r.scale.set(1, d.length(), 1); r.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
    }
    const T = t < 0 ? -9 : t;
    for (const [i, side] of [[0, 'L'], [1, 'R']]) {
      const G = this.grip?.[side];
      this.sleeves[i].material.color.copy(this.colLow).lerp(this.colFull, clamp(G?.m ?? 1, 0, 1));
      this.sleeves[i].visible = !G?.gone;
      const lamp = this.lamps[i];
      let next = null;
      if (!this.ended && G && !G.gone) for (const b of this.beats) if (b.hand === side && !b.res && b.t - T < SHOW && b.t - T > -WIN) { next = b; break; }
      lamp.trig.material.color.copy(next?.btn === 'trigger' ? this.colOn : this.colOff);
      lamp.face.material.color.copy(next?.btn === 'a' ? this.colOn : this.colOff);
      lamp.ring.visible = !!next;
      if (next) {
        const k = clamp((next.t - T) / SHOW, 0, 1), r = 0.03 + 0.09 * k;
        lamp.ring.position.copy(next.btn === 'a' ? lamp.face.position : lamp.trig.position);
        lamp.ring.scale.set(r, r, r);
        lamp.ring.material.color.copy(Math.abs(next.t - T) <= WIN ? this.colGood : this.colOn);
      }
    }
  }
  finish() { super.finish(); }
  aimTargets() { return [this.kit.toWorld(this.holdAt('L', 0)), this.kit.toWorld(this.holdAt('R', 0))]; }

  // ------------------------------------------------------------------ a scripted hanger
  // Reaches up and takes the bar with both hands, rides the swing a moment behind it, and presses each beat's button
  // with a timing error by skill (now and then the wrong button, or not at all).
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const q = this.kit.quatWorld([0, 0, 0]);
    const place = (side, local) => this.kit.toWorld(local).sub(d.hand(side === 'L' ? 'left' : 'right').holdOffset.clone().applyQuaternion(q));
    await Promise.all(['L', 'R'].map(s => d.move(s === 'L' ? 'left' : 'right', place(s, this.holdAt(s, 0)), 0.6, q)));
    await Promise.all(['left', 'right'].map(s => d.set(s, 'grip', 1)));
    const plan = new Map();
    for (const b of this.beats) {
      if (rnd() < P.lapse) continue;
      const wrong = rnd() < P.wrong;
      plan.set(b, { t: b.t + P.timing * g(), btn: wrong ? (b.btn === 'a' ? 'trigger' : 'a') : b.btn });
    }
    const run = side => d.custom(side === 'L' ? 'left' : 'right', h => {
      if (!alive()) return true;
      const t = this.hangT;
      h.pos.copy(place(side, this.holdAt(side, t < 0 ? 0 : Math.max(0, t - P.lag)))); h.quat.copy(q); h.aimPos.copy(h.pos); h.aimQuat.copy(q);
      h.grip = 1; h.trigger = 0; h.a = false;
      if (t >= 0) for (const [b, pl] of plan) if (b.hand === side && t >= pl.t && t < pl.t + 0.09) { if (pl.btn === 'a') h.a = true; else h.trigger = 1; }
      return false;
    });
    await Promise.all([run('L'), run('R')]);
  }
}

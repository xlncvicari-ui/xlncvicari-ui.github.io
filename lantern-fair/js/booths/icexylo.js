// ICICLE CHIMES: an ice xylophone on a low driftwood frame in front of you, bars of clear ice laid across two felt cords,
// big bars low on the left, small bars high on the right. Two light mallets with glass-bead heads rest on a little rack
// at its near edge, one for each hand. Pick one up and four soft ticks count you in; then glowing notes float in slowly
// from behind the xylophone, each gliding down onto its bar. Strike the bar just as its note lands and the melody
// plays: a short calm phrase of about a dozen notes (synthesised here, so every bar really sounds its own pitch).
// Real-life trick (playing a xylophone or any mallet bar): strike the middle of the bar and let the mallet bounce off.
// The ends of a bar, over the cords that hold it, sound dull and short, because that is where the bar barely vibrates.
// And keep both mallets low and close over the bars, alternating hands, instead of lifting high between notes.
// Here: a strike is the mallet head coming down through a bar's top (at least 0.4 m/s). Timing: within 0.08 s of the
// note landing is perfect, then less down to 0.45 at 0.3 s; later or earlier than 0.32 s does not play that note.
// Where: the middle half of the bar is full value, the ends down to 0.6.
// Points: the phrase is worth 99 shared out over its notes (timing x where on the bar). A strike on the wrong bar while a
// note is landing is a miss. ACE: the whole phrase with no misses (every note played, no wrong bars).
// Layouts: Ice Row (seven bars in a straight row), Crescent (nine bars on an arc round you: more reaching side to side),
// Two Rows (five low bars in front and five high bars raised behind them: the tune jumps between the rows).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { torii, bamboo, iceCrystal, pine, iceCliffs, stoneLantern, chime, tint, rand } from './europa-deco.js';

const STAND = 0.35;                                   // you stand here on every line (the bars must be in reach)
const BY = 0.8, BZ = STAND - 0.64, BT = 0.022;        // bar top height, row centre (z), bar thickness
const HEAD_D = 0.27, HR = 0.022;                      // mallet: grip to head centre, head radius
const COUNT = 4, LEAD = 2.4, FLY = 1.1, RISE = 0.32;  // count-in beats, how long a note floats in, how far back and high it starts
const WIN = 0.22, PERFECT = 0.05, SLOW = 0.2;         // timing window (s), perfect timing, timing at which value falls to 0.45
const STRIKE_V = 0.4;                                 // the head must be coming down at least this fast (m/s)
const SCALE = [55, 57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81];

const row = (n, pitch, x0, z, y, notes, len0, len1) => notes.map((m, i) => ({ x: x0 + i * pitch, z, y, yaw: 0, len: len0 + (len1 - len0) * i / Math.max(1, n - 1), w: 0.06, m }));
const arc = (notes, R, deg) => notes.map((m, i) => {
  const a = (i / (notes.length - 1) - 0.5) * deg * Math.PI / 180, len = 0.27 - 0.07 * i / (notes.length - 1);
  return { x: R * Math.sin(a), z: STAND - R * Math.cos(a), y: BY, yaw: -a, len, w: 0.058, m };
});
// bars: x, z (centre), y (top), yaw (0: the bar runs toward you), len, w, midi note. tune: [bar, beat]. beat: seconds.
const LAYOUTS = [
  { name: 'Ice Row', beat: 0.78, bars: row(7, 0.088, -0.264, BZ, BY, [60, 62, 64, 67, 69, 72, 74], 0.29, 0.2),
    tune: [[2, 0], [4, 1], [5, 2], [4, 3], [2, 4], [1, 5], [2, 6], [4, 7], [6, 8], [5, 9], [4, 10], [2, 11], [0, 12]] },
  { name: 'Crescent', beat: 0.74, bars: arc([57, 60, 62, 64, 67, 69, 72, 74, 76], 0.64, 104),
    tune: [[4, 0], [6, 1], [7, 2], [8, 3], [7, 4], [5, 5], [4, 6], [2, 7], [1, 8], [3, 9], [4, 10], [0, 11], [4, 12]] },
  { name: 'Two Rows', beat: 0.8, bars: [...row(5, 0.11, -0.22, BZ + 0.03, BY, [60, 62, 64, 67, 69], 0.24, 0.2), ...row(5, 0.11, -0.165, BZ - 0.21, BY + 0.06, [72, 74, 76, 79, 81], 0.19, 0.16)],
    tune: [[0, 0], [5, 1], [2, 2], [7, 3], [4, 4], [8, 5], [6, 6], [3, 7], [1, 8], [6, 9], [2, 10], [7, 11], [0, 12]] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const rx = a => new Q().setFromAxisAngle(new V3(1, 0, 0), a);
const midiF = m => 440 * Math.pow(2, (m - 69) / 12);
// scripted players: timing error (s), aim error across and along a bar (m), forgetting a note, hand speed (m/s)
const BOT = { time: [0.2, 0.12, 0.055], across: [0.02, 0.011, 0.006], along: [0.06, 0.04, 0.022], lapse: [0.22, 0.08, 0.05], speed: [1.3, 1.8, 2.4] };

export default class IcicleChimes extends Booth {
  static info = {
    id: 'icexylo', name: 'Icicle Chimes', icon: 'note',
    how: 'Pick up the mallets. Strike each bar just as its glowing note lands.', ace: 'The whole phrase with no misses',
    tip: 'Hit the middle of the bar and let the mallet bounce off. Keep both mallets low over the bars.',
    items: 2, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.2,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const ice = p.ice ?? p.glass, sand = p.sand ?? p.cream, stone = p.stone ?? p.metal;
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.root.updateMatrixWorld(true); this.inv = this.root.matrixWorld.clone().invert();
    // raked sand in rings, a few smooth stones, two paper lanterns on poles
    k.cyl(1.05, 1.08, 0.02, [0, 0.11, BZ], sand, { seg: 40, ground: false, shade: 0 });
    for (const r of [0.7, 0.82, 0.94]) k.torus(r, 0.005, [0, 0.122, BZ], new THREE.Color(sand).multiplyScalar(0.9).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 3, ground: false });
    for (const [x, z, r] of [[0.8, BZ - 0.6, 0.1], [-0.85, BZ - 0.45, 0.07], [0.6, BZ + 0.75, 0.05]]) k.sphere(r, [x, 0.12, z], stone, { scale: [1.2, 0.55, 1], seg: 12 });
    for (const x of [-0.78, 0.78]) {
      k.cyl(0.018, 0.022, 1.35, [x, 0.68, BZ - 0.3], p.wood, { seg: 8 });
      k.sphere(0.085, [x, 1.4, BZ - 0.3], p.bulb, { glow: true, seg: 12, scale: [1, 1.25, 1] });
      k.cyl(0.045, 0.045, 0.02, [x, 1.52, BZ - 0.3], p.dark, { seg: 10 });
    }
    // the frame: a driftwood cradle under every bar (two felt cords at the bar's nodes, 22% from each end)
    // ax: the bar's long axis (booth-local), pointing toward the player's end
    this.bars = L.bars.map((b, i) => ({ ...b, i, ax: new V3(Math.sin(b.yaw), 0, Math.cos(b.yaw)) }));
    for (const b of this.bars) {
      for (const s of [-1, 1]) {
        const n = new V3(b.x, 0, b.z).addScaledVector(b.ax, s * b.len * 0.28);
        k.box(b.w + 0.05, 0.012, 0.012, [n.x, b.y - BT - 0.004, n.z], p.cloth1, { rot: [0, b.yaw, 0], ground: false });
        k.box(b.w + 0.07, 0.03, 0.03, [n.x, b.y - BT - 0.025, n.z], p.wood, { rot: [0, b.yaw, 0] });
        k.cyl(0.012, 0.016, b.y - BT - 0.04, [n.x, (b.y - BT - 0.04) / 2, n.z], p.wood, { seg: 6 });
      }
      k.colBox(b.w, BT, b.len, [b.x, b.y - BT / 2, b.z], [0, b.yaw, 0], 'glass');
    }
    // a low stone shelf in front with the mallet rack
    k.box(0.36, 0.05, 0.1, [0, BY - 0.12, 0.03], stone, { collide: true, mat: 'stone' });
    k.cyl(0.02, 0.025, BY - 0.15, [0, (BY - 0.15) / 2, 0.03], stone, { seg: 8 });
    for (const x of [-0.07, 0.07]) k.box(0.035, 0.035, 0.035, [x, BY - 0.08, 0.06], p.trim, {});
    // the bars themselves: one mesh each, so a bar can glow when its note is coming and flash when struck
    this.barMeshes = this.bars.map(b => {
      const mat = new THREE.MeshPhongMaterial({ color: ice, emissive: new THREE.Color(p.cloth1), emissiveIntensity: 0.08, shininess: 110, specular: 0xffffff, transparent: true, opacity: 0.86 });
      const geo = merged([
        { geom: new THREE.BoxGeometry(b.w, BT, b.len), color: 0xffffff },
        { geom: new THREE.BoxGeometry(b.w * 0.55, 0.002, b.len * 0.5), color: new THREE.Color(p.white).getHex(), pos: [0, BT / 2 + 0.001, 0] },
      ]);
      const m = new THREE.Mesh(geo, mat);
      m.material.vertexColors = true;
      m.position.set(b.x, b.y - BT / 2, b.z); m.rotation.y = b.yaw;
      this.root.add(m);
      return m;
    });
    // the floating notes: one instanced mesh of soft glowing orbs
    this.orbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.024, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }), L.tune.length);
    this.orbs.frustumCulled = false; this.orbs.count = 0;
    const cols = [p.cloth1, p.pink, p.purple, p.teal, p.yellow];
    L.tune.forEach(([bi], i) => this.orbs.setColorAt(i, new THREE.Color(cols[bi % cols.length]).lerp(new THREE.Color(0xffffff), 0.35)));
    this.root.add(this.orbs);
    this.t0 = -1;
    this.decor();
    this.onStep(dt => this._step(dt));
  }

  // ---- round six: a frozen waterfall behind the chimes (looked at, never played on: nothing here has a collider)
  decor() {
    const k = this.kit, p = this.pal, r = rand(707);
    // a timber gate between you and the falls, wind chimes on its tie beam
    torii(k, p, { z: -1.2, w: 2.2, h: 2.15, post: 0.055 });
    for (const x of [-0.6, 0.6]) chime(k, p, x, 1.66, -1.2);
    // the falls: ice cliffs either side, a cascade of stepped ice down the middle, an overhang with icicles hanging off it
    iceCliffs(k, p, { x0: -1.3, x1: 1.3, z: -2.3, h: 2.4, seed: 29, depth: 0.55 });
    const fz = -2.05;
    for (let j = 0; j < 6; j++) {
      const y = 0.15 + j * 0.3, w = 0.7 - j * 0.03 + r() * 0.06;
      k.box(w, 0.32, 0.22 + (5 - j) * 0.04, [0.05 + (r() - 0.5) * 0.06, y + 0.16, fz + (5 - j) * 0.03], tint(j % 2 ? p.glass : p.ice, 0.97 + r() * 0.06), { shade: 0.04 });
      k.box(w * 0.5, 0.3, 0.02, [0.05, y + 0.16, fz + (5 - j) * 0.03 + 0.12 + (5 - j) * 0.02], p.snow, { ground: false, shade: 0 });
    }
    k.box(1.3, 0.12, 0.45, [0.05, 2.0, fz - 0.05], p.stone, { shade: 0.1, ground: false });
    k.box(1.34, 0.06, 0.48, [0.05, 2.08, fz - 0.05], p.snow, { shade: 0, ground: false });
    for (let i = 0; i < 13; i++) {
      const x = -0.55 + i * 0.1 + (r() - 0.5) * 0.03, len = 0.12 + r() * 0.3, gl = i % 4 === 1;
      k.cone(0.018 + r() * 0.01, len, [x, 1.94 - len / 2, fz + 0.16 + (r() - 0.5) * 0.04], gl ? p.glass : tint(p.ice, 1.02), { rot: [Math.PI, 0, 0], seg: 5, ground: false, shade: 0, glow: gl });
    }
    // a frozen pool at the foot of the falls, with a glow under its ice
    k.cyl(0.55, 0.58, 0.03, [0.05, 0.12, fz + 0.45], tint(p.ice, 1.0), { seg: 28, shade: 0, ground: false });
    k.cyl(0.32, 0.32, 0.032, [0.05, 0.121, fz + 0.45], new THREE.Color(p.teal).lerp(new THREE.Color(p.white), 0.55), { seg: 24, glow: true, ground: false });
    iceCrystal(k, p, -0.62, 0.12, fz + 0.5, 0.5, 61);
    iceCrystal(k, p, 0.72, 0.12, fz + 0.35, 0.62, 62, true);
    // the garden round it: pines, a stone lantern, bamboo
    pine(k, p, -1.1, -1.75, 1.7, 3);
    pine(k, p, 1.15, -1.85, 1.5, 7);
    stoneLantern(k, p, -0.95, -0.95, 0.95);
    bamboo(k, p, 1.02, -0.9, 3, 1.5, 5);
    // trim: a cord with tassels hanging off the mallet shelf
    for (const x of [-0.17, 0.17]) { k.cyl(0.004, 0.004, 0.07, [x, BY - 0.18, 0.08], p.cloth1, { seg: 4, ground: false }); k.cone(0.012, 0.04, [x, BY - 0.235, 0.08], p.cloth1, { seg: 6, ground: false }); }
  }

  // ------------------------------------------------------------------ the two mallets (tools)
  makeItem(i) {
    const p = this.pal, hl = HEAD_D + 0.05;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.008, 0.011, hl, 8), color: p.wood, pos: [0, 0, 0.05 - hl / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.015, 0.015, 0.09, 10), color: i ? p.cloth1 : p.trim, pos: [0, 0, 0.01], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(HR, 14, 10), color: p.white, pos: [0, 0, -HEAD_D] },
      { geom: new THREE.SphereGeometry(HR * 0.55, 10, 8), color: i ? p.cloth1 : p.teal, pos: [0, 0, -HEAD_D], glow: true },
      // round six: a bead collar under the head, a bound grip and an end knob
      { geom: new THREE.TorusGeometry(0.0115, 0.003, 4, 12), color: p.cream, pos: [0, 0, -HEAD_D + HR + 0.004] },
      { geom: new THREE.CylinderGeometry(0.01, 0.009, 0.014, 8), color: i ? p.cloth1 : p.trim, pos: [0, 0, -HEAD_D + HR + 0.014], rot: [Math.PI / 2, 0, 0] },
      ...[-0.02, 0.0, 0.02, 0.04].map(z => ({ geom: new THREE.TorusGeometry(0.0152, 0.0018, 4, 12), color: p.cream, pos: [0, 0, z] })),
      { geom: new THREE.SphereGeometry(0.017, 10, 6), color: p.wood, pos: [0, 0, 0.058], scale: [1, 1, 0.7] },
    ]);
    const mat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x888888 });
    const t = this.kit.thing(geo, mat, [i ? 0.07 : -0.07, 1.0, 0.05], [
      { type: 'capsule', r: 0.011, hh: hl / 2, pos: new V3(0, 0, 0.05 - hl / 2), quat: rx(Math.PI / 2) },
      { type: 'ball', r: HR, pos: new V3(0, 0, -HEAD_D) },
    ], { mat: 'wood', mass: 0.12 });
    const it = this.item(t, { kind: 'mallet', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.05 });
    it.prevHead = null; it.lastHit = -9;
    return it;
  }
  _buildTray() { return new THREE.Group(); }    // the mallets rest on their own rack at the front of the frame
  slotPos(i) { return this.kit.toWorld([i ? 0.07 : -0.07, BY - 0.04 + (this.fitY || 0) * 0.3, 0.06]); }
  restQuat() { return this.kit.quatWorld([-0.25, 0, 0]); }
  grabbable(it, h) { return it.state !== 'held' && super.grabbable(it, h); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    const L = this.L;
    this.t0 = -1; this.ended = false; this.ticks = 0;
    this.notes = L.tune.map(([bar, beat], i) => ({ i, bar, T: (COUNT + beat) * L.beat, state: 'wait', q: 0 }));
    this.raw = 0; this.awarded = 0; this.hits = 0; this.missed = 0; this.wrong = 0;
    for (const it of this.items) { it.prevHead = null; it.lastHit = -9; }
    for (const m of this.barMeshes) m.material.emissiveIntensity = 0.08;
    this.flash = this.bars.map(() => 0);
    this.orbs.count = 0;
    this.detail = '';
  }
  get rt() { return this.t0 < 0 ? -1 : this.game.phys.time - this.t0; }

  // ------------------------------------------------------------------ per frame: the clock, the count-in, the notes
  tick(dt) {
    for (const it of this.items) if (it.state === 'flying' && it.position.y < this.root.position.y + 0.15) this.toTray(it);
    if (this.state !== 'play') return this._draw(dt);
    if (this.t0 < 0) {
      if (!this.items.some(it => it.state === 'held')) return this._draw(dt);
      this.t0 = this.game.phys.time;
    }
    const rt = this.rt, L = this.L;
    if (this.ticks < COUNT && rt >= this.ticks * L.beat) { this.ticks++; this.game.audio?.play('tick', { pos: this.kit.toWorld([0, BY + 0.2, BZ]), strength: 0.35 }); }
    for (const n of this.notes) if (n.state === 'wait' && rt > n.T + WIN) this._miss(n);
    if (!this.ended && this.notes.every(n => n.state !== 'wait')) {
      this.ended = true;
      const at = this.kit.toWorld([0, BY + 0.45, BZ]);
      if (!this.missed && !this.wrong) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.game.fx?.say?.('The whole phrase!', at); }
      else this.game.fx?.say?.(`${this.hits} of ${this.notes.length} notes`, at);
      this.later(1.2, () => this.clear());
    }
    this._draw(dt);
  }
  idleTick(dt) { this._draw(dt); }
  _draw(dt) {
    const rt = this.rt, m4 = new THREE.Matrix4(), one = new V3(1, 1, 1), q = new Q();
    let n4 = 0;
    const glow = this.bars.map(() => 0);
    if (rt >= 0 && this.notes) for (const n of this.notes) {
      const u = (n.T - rt) / LEAD;
      if (n.state !== 'wait' || u > 1) continue;
      const b = this.bars[n.bar], k = Math.max(0, u);
      const pos = new V3(b.x, b.y + 0.03, b.z).addScaledVector(b.ax, -FLY * k);
      pos.y += RISE * Math.sin(k * Math.PI / 2) + 0.006 * Math.sin(rt * 3 + n.i);
      const s = 0.6 + 0.4 * (1 - k);
      m4.compose(pos, q, one.clone().multiplyScalar(s));
      this.orbs.setMatrixAt(n4, m4);
      this.orbs.setColorAt(n4, new THREE.Color([this.pal.cloth1, this.pal.pink, this.pal.purple, this.pal.teal, this.pal.yellow][n.bar % 5]).lerp(new THREE.Color(0xffffff), 0.35));
      n4++;
      glow[n.bar] = Math.max(glow[n.bar], clamp(1 - u * 1.6, 0, 1));
    }
    this.orbs.count = n4;
    this.orbs.instanceMatrix.needsUpdate = true;
    if (this.orbs.instanceColor) this.orbs.instanceColor.needsUpdate = true;
    this.barMeshes.forEach((m, i) => {
      this.flash[i] = Math.max(0, (this.flash?.[i] || 0) - (dt || 0) * 2.5);
      m.material.emissiveIntensity = 0.08 + 0.35 * glow[i] + 0.9 * this.flash[i];
    });
  }

  // ------------------------------------------------------------------ 120 Hz: mallet heads coming down through bar tops
  _head(it) {
    const b = it.body, t = b.translation(), r = b.rotation();
    return new V3(0, 0, -HEAD_D).applyQuaternion(new Q(r.x, r.y, r.z, r.w)).add(new V3(t.x, t.y, t.z)).applyMatrix4(this.inv);
  }
  _step(dt) {
    const now = this.game.phys.time;
    for (const it of this.items) {
      if (it.state !== 'held') { it.prevHead = null; continue; }
      const cur = this._head(it), prev = it.prevHead;
      it.prevHead = cur;
      if (!prev || now - it.lastHit < 0.12) continue;
      const vy = (cur.y - prev.y) / dt;
      if (vy > -STRIKE_V) continue;
      for (const b of this.bars) {
        const plane = b.y + HR;
        if (!(prev.y > plane && cur.y <= plane)) continue;
        const f = (prev.y - plane) / (prev.y - cur.y), x = prev.clone().lerp(cur, f);
        const d = new V3(x.x - b.x, 0, x.z - b.z), along = d.dot(b.ax), across = d.length() ** 2 - along * along;
        if (Math.abs(along) > b.len / 2 + HR * 0.3 || Math.sqrt(Math.max(0, across)) > b.w / 2 + HR * 0.5) continue;
        it.lastHit = now;
        this._strike(b, Math.abs(along) / (b.len / 2), -vy, it);
        break;
      }
    }
  }
  _strike(b, u, speed, it) {
    const rt = this.rt, at = this.kit.toWorld([b.x, b.y + 0.05, b.z]);
    const sweet = u <= 0.35 ? 1 : clamp(1 - (u - 0.35) / 0.65 * 0.5, 0.5, 1);
    this._chime(b.m, clamp(speed / 2, 0.25, 1) * (0.55 + 0.45 * sweet), at, sweet);
    it.hand?.pulse(0.25 + 0.3 * sweet, 25);
    this.flash[b.i] = sweet;
    if (this.state !== 'play' || rt < 0 || this.ended) return;
    // the note this bar is due to play, if it is landing now
    let best = null;
    for (const n of this.notes) if (n.state === 'wait' && Math.abs(rt - n.T) <= WIN && (!best || Math.abs(rt - n.T) < Math.abs(rt - best.T))) { if (n.bar === b.i) best = n; }
    if (best) {
      const e = Math.abs(rt - best.T), timing = e <= PERFECT ? 1 : clamp(1 - 0.65 * (e - PERFECT) / (SLOW - PERFECT), 0.35, 1);
      best.state = 'hit'; best.q = timing * sweet; this.hits++;
      this.raw += best.q;
      const total = Math.min(99, Math.round(99 * this.raw / this.notes.length));
      if (total > this.awarded) { this.award(total - this.awarded, timing === 1 && sweet === 1 ? 'sweet!' : '', at); this.awarded = total; }
      this.log.push({ ev: 'note', i: best.i, err: +(rt - best.T).toFixed(3), sweet: +sweet.toFixed(2), t: this.turnTime });
    } else if (this.notes.some(n => n.state === 'wait' && Math.abs(rt - n.T) <= WIN * 0.8)) {
      this.wrong++;
      this.game.fx?.say?.('Other bar!', at);
      this.log.push({ ev: 'wrong', bar: b.i, t: this.turnTime });
    }
    this._detail();
  }
  _miss(n) {
    n.state = 'miss'; this.missed++;
    this.log.push({ ev: 'miss', i: n.i, t: this.turnTime });
    const b = this.bars[n.bar];
    this.game.audio?.play('drip', { pos: this.kit.toWorld([b.x, b.y + 0.05, b.z]), strength: 0.25 });
    this._detail();
  }
  _detail() { this.detail = `${this.hits} of ${this.notes.length} notes${this.wrong ? `, ${this.wrong} wrong bar${this.wrong > 1 ? 's' : ''}` : ''}`; }

  // A struck ice bar: a soft sine with a quiet overtone (the bar's fourth-ish partial), a long calm ring in the middle,
  // a short dull knock at the ends. Made with the game's own audio context; silent when there is none (tests).
  _chime(midi, strength, pos, sweet = 1) {
    const a = this.game.audio, c = a?.ctx;
    if (!c || c.state !== 'running' || typeof a._out !== 'function') return;
    try {
      const out = a._out(pos, 1), t = c.currentTime + 0.005, f = midiF(midi), dur = 0.5 + 1.7 * sweet;
      const tone = (fr, vol, d) => {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(fr, t);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.05);
      };
      tone(f, 0.22 * strength, dur);
      tone(f * 3.98, 0.05 * strength * sweet, dur * 0.35);
      tone(f * 2, 0.04 * strength, dur * 0.6);
    } catch { }
  }

  afterThrow(item) { this.toTray(item); }
  finish() {
    for (const it of this.items) { if (it.hand) { it.hand.held = null; it.hand.holdBtn = null; } this.toTray(it); }
    super.finish();
  }
  aimTargets() { return this.bars.map(b => this.kit.toWorld([b.x, b.y, b.z])); }

  // ------------------------------------------------------------------ a scripted player
  // Picks up both mallets (left, then right). Each hand plays the notes on its side of the xylophone: it hovers its
  // head a little over the next bar, then chops down through it as the note lands. Timing, aim and forgetting by skill.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {}; for (const k in BOT) P[k] = bySkill(skill, BOT[k]);
    P.lapse = clamp(P.lapse, 0, 1);
    const pitch = -0.45, qL = rx(pitch), headOff = new V3(0, 0, -HEAD_D).applyQuaternion(qL);
    const handFor = H => this.kit.toWorld(H.clone().sub(headOff));
    const [ml, mr] = [...this.items].sort((a, b) => this.kit.toLocal(a.position.clone()).x - this.kit.toLocal(b.position.clone()).x);
    await d.grab('left', ml, this.kit.toWorld([-0.15, 1.0, STAND - 0.1]));
    await d.grab('right', mr, this.kit.toWorld([0.15, 1.0, STAND - 0.1]));
    // each note's plan: which hand, the moment it actually comes down, where on the bar (or forgotten)
    const plans = this.notes.map(n => {
      const b = this.bars[n.bar], across = new V3(b.ax.z, 0, -b.ax.x);
      const at = new V3(b.x, b.y, b.z).addScaledVector(b.ax, P.along * g()).addScaledVector(across, P.across * g());
      return { n, side: b.x < 0 ? 'left' : 'right', T: n.T + P.time * g(), at, top: b.y, skip: rnd() < P.lapse };
    });
    const run = side => {
      const mine = plans.filter(p => p.side === side && !p.skip);
      const home = new V3(side === 'left' ? -0.14 : 0.14, BY + 0.14, BZ + 0.02);
      const head = this._head(side === 'left' ? ml : mr);
      let k = 0;
      return d.custom(side, (h, t, dt) => {
        if (!alive()) return true;
        const rt = this.rt;
        while (k < mine.length && rt > mine[k].T + 0.06) k++;
        const nx = mine[k];
        const want = nx ? new V3(nx.at.x, nx.top + HR + 0.11, nx.at.z) : home;
        if (nx && rt >= 0 && rt >= nx.T - 0.12) want.y = nx.top + HR + Math.max(-0.03, (nx.T - rt) * 0.95);
        const dv = want.clone().sub(head), dxz = Math.hypot(dv.x, dv.z), step = P.speed * dt;
        if (dxz > step) { head.x += dv.x / dxz * step; head.z += dv.z / dxz * step; } else { head.x = want.x; head.z = want.z; }
        head.y += clamp(dv.y, -2.5 * dt, 2.5 * dt);
        if (nx && rt >= nx.T - 0.12) head.y = want.y;
        h.pos.copy(handFor(head)); h.quat.copy(this.rootQ).multiply(qL);
        h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        return false;
      });
    };
    let w = 0; while (this.rt < 0 && w < 3) { await d.wait('left', 0.05); w += 0.05; }
    await Promise.all([run('left'), run('right')]);
  }
}

// CARNIVAL ORGAN: a painted barrel organ on a little cart in front of you, with a brass crank on its front. Take the
// crank's handle (grip) and turn it clockwise in steady circles: the barrel inside turns with it and plays the song, at
// the speed you turn. One turn is one bar of the waltz. A dial on the organ shows your speed against the speed the song
// wants (the needle in the green), and a little brass metronome on top swings at the song's tempo. The paper score on
// top scrolls past: when a stop's mark reaches the line, pull that stop knob out (grab it with your other hand and draw
// it toward you) and a new voice joins in.
// Real-life trick (organ grinders): turn from the shoulder in a big round circle and feel the bar, not the beat. A tired
// wrist makes the music lurch; a steady arm keeps the barrel at an even speed even when the song slows down or speeds up.
// Here: your speed is measured over each half turn. It scores 1 when it is within 1.5% of what the song wants, falling to
// nothing at 11% off. The first turn is the intro and doesn't count. Turning backwards plays nothing.
// A stop counts when you pull it while its mark is on the line (from half a bar before to a bar after).
// Points: every half turn up to 1, every stop 2; scaled so a perfect song is 99. Nothing is random.
// ACE: perfect tempo through the whole song: every half turn within 11%, and every stop pulled on time.
// Layouts: Street Waltz (an even waltz, two stops), Tarantella (it keeps speeding up, three stops), Rubato (the song
// breathes: slows, holds back, rushes on, three stops).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { palazzi, lagoon, archGate, lantern, mask, mix, tint, gild } from './titan-deco.js';

const STAND = 0.35, FACE_Z = STAND - 0.56;
const C = new V3(0, 1.02, FACE_Z + 0.07), RC = 0.15, KNOB_OUT = 0.07;   // crank axle centre, arm length, handle sticks out
const GRAB = 0.11, STOP_PULL = 0.04, STOP_R = 0.07;
const PERF = 0.015, ZERO = 0.11, ACE_ERR = 0.11;
// a layout: tempo per bar (BPM of the waltz; one turn = one bar of 3 beats), stops at bars
const LAYOUTS = [
  { name: 'Street Waltz', bpm: [84, 84, 84, 84, 84, 84, 84, 84, 96, 96, 96, 96, 84, 84, 84, 84, 84], stops: [5, 12] },
  { name: 'Tarantella', bpm: [84, 84, 84, 90, 90, 96, 96, 102, 102, 108, 108, 114, 114, 120, 120, 126, 126], stops: [4, 9, 14] },
  { name: 'Rubato', bpm: [80, 80, 80, 76, 72, 68, 74, 82, 90, 96, 90, 84, 80, 76, 70, 66, 66], stops: [3, 8, 13] },
];
const SONG = [[0, 4, 7], [9, 7, 4], [5, 9, 12], [11, 7, 2], [4, 7, 12], [14, 12, 9], [7, 11, 14], [12, 7, 0]];   // melody, scale steps
const STOP_X = [-0.3, -0.3, -0.3], STOP_Y = [1.32, 1.2, 1.08];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted grinders: speed drift (fraction), how slowly it wanders (s), how long to notice a new tempo (s), stop timing
// error (bars), chance to forget a stop
const BOT = { drift: [0.2, 0.06, 0.046], tau: [1.0, 1.6, 2.4], react: [2.0, 0.7, 0.25], stop: [0.7, 0.3, 0.15], forget: [0.3, 0.06, 0.02] };

export default class CarnivalOrgan extends Booth {
  static info = {
    id: 'organ', name: 'Carnival Organ', icon: 'organ',
    how: 'Turn the crank in steady circles: keep the needle in the green. Pull each stop when its mark reaches the line.', ace: 'Perfect tempo through the whole song',
    items: 1, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.4, tray: 'side',
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  init() { super.init(); for (const it of this.items) it.dispose?.(); this.items.length = 0; return this; }
  makeItem() { return { rest() { }, dispose() { } }; }
  _buildTray() { return new THREE.Group(); }

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.bars = L.bpm.length;
    // the cart: a wooden cabinet with painted panels, gilded trim, two big wheels, a roof with a fringe
    const z0 = FACE_Z - 0.25;
    k.box(0.8, 0.62, 0.5, [0, 0.95, z0], p.cloth1, { collide: true, mat: 'wood' });
    k.box(0.84, 0.05, 0.54, [0, 0.62, z0], p.gold, {});
    k.box(0.84, 0.05, 0.54, [0, 1.28, z0], p.gold, {});
    k.box(0.7, 0.5, 0.012, [0, 0.95, FACE_Z + 0.003], p.cream, { ground: false });
    for (let i = 0; i < 7; i++) k.cyl(0.018, 0.018, 0.3 + 0.04 * Math.abs(3 - i), [-0.18 + i * 0.06, 1.47 + 0.02 * Math.abs(3 - i), z0 - 0.12], p.gold, { seg: 8 });   // pipes
    k.box(0.9, 0.03, 0.62, [0, 1.82, z0], p.trim, {});
    k.stripes(0.9, 0.08, 0.01, 9, [0, 1.77, z0 + 0.31], [p.cloth1, p.cloth2], {});
    for (const s of [-1, 1]) {
      k.torus(0.26, 0.025, [s * 0.43, 0.3, z0], p.wood, { rot: [0, Math.PI / 2, 0], seg: 24 });
      for (let j = 0; j < 6; j++) k.box(0.02, 0.5, 0.02, [s * 0.43, 0.3, z0], p.wood, { rot: [j * Math.PI / 6, 0, 0], ground: false });
      k.cyl(0.02, 0.02, 1.2, [s * 0.38, 1.25, z0 + 0.24], p.post, { seg: 8 });
    }
    k.cyl(0.05, 0.05, 0.9, [0, 0.3, z0], p.metal, { rot: [0, 0, Math.PI / 2], seg: 8 });
    // crank boss on the front
    k.cyl(0.05, 0.06, 0.05, [C.x, C.y, FACE_Z + 0.025], p.metal, { rot: [Math.PI / 2, 0, 0], seg: 14 });
    // the score: a paper roll across the top front, a red line where marks are read
    k.box(0.62, 0.16, 0.01, [0.06, 1.38, FACE_Z + 0.01], p.white, { ground: false });
    k.box(0.006, 0.17, 0.014, [-0.18, 1.38, FACE_Z + 0.012], p.red, { ground: false });
    // stop knobs' plate on the left
    k.box(0.1, 0.36, 0.02, [STOP_X[0], 1.2, FACE_Z + 0.01], p.gold, {});
    // the dial on the right: a cream face, a green zone, red ends
    k.cyl(0.11, 0.11, 0.015, [0.27, 1.12, FACE_Z + 0.01], p.cream, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false });
    k.torus(0.085, 0.012, [0.27, 1.12, FACE_Z + 0.02], p.green, { arc: 0.5, seg: 8, rot: [0, 0, Math.PI / 2 - 0.25] });
    for (const s of [-1, 1]) k.torus(0.085, 0.01, [0.27, 1.12, FACE_Z + 0.02], p.red, { arc: 0.5, seg: 8, rot: [0, 0, Math.PI / 2 + s * 0.85 - 0.25] });
    // moving parts: crank, dial needle, metronome, stop knobs, score marks
    const mat = this.game.material(0, 'vertex');
    this.crank = new THREE.Mesh(merged([
      { geom: new THREE.BoxGeometry(RC + 0.04, 0.03, 0.02), color: p.metal, pos: [RC / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.012, 0.012, KNOB_OUT, 8), color: p.metal, pos: [RC, 0, KNOB_OUT / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.022, 0.022, 0.09, 12), color: p.wood, pos: [RC, 0, KNOB_OUT + 0.03], rot: [Math.PI / 2, 0, 0] },
    ]), mat);
    this.crank.position.copy(C).setZ(FACE_Z + 0.05);
    this.root.add(this.crank);
    this.needle = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.09, 0.006).translate(0, 0.045, 0), this.game.material(p.dark, 'matte'));
    this.needle.position.set(0.27, 1.12, FACE_Z + 0.03); this.root.add(this.needle);
    this.metro = new THREE.Mesh(merged([
      { geom: new THREE.BoxGeometry(0.008, 0.22, 0.008), color: p.metal, pos: [0, 0.11, 0] },
      { geom: new THREE.BoxGeometry(0.035, 0.025, 0.02), color: p.gold, pos: [0, 0.16, 0] },
    ]), mat);
    this.metro.position.set(0.26, 1.85, z0 + 0.2); this.root.add(this.metro);
    k.cone(0.06, 0.2, [0.26, 1.93, z0 + 0.19], p.wood, { seg: 4 });
    this.stops = L.stops.map((bar, i) => {
      const m = new THREE.Mesh(merged([
        { geom: new THREE.CylinderGeometry(0.008, 0.008, 0.06, 8), color: p.metal, pos: [0, 0, 0.03], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.SphereGeometry(0.026, 12, 8), color: p.cream, pos: [0, 0, 0.065] },
      ]), mat);
      const home = new V3(STOP_X[i], STOP_Y[i], FACE_Z + 0.01);
      m.position.copy(home); this.root.add(m);
      const glow = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.006, 6, 18), new THREE.MeshBasicMaterial({ color: p.gold }));
      glow.position.copy(home).add(new V3(0, 0, 0.066)); glow.visible = false; this.root.add(glow);
      return { i, bar, home, m, glow, out: 0, ok: false, held: -1, z0: 0 };
    });
    // marks on the paper roll: one instanced mesh (bars as ticks, stops as gold dots)
    this.marks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.004), new THREE.MeshBasicMaterial({ color: 0xffffff }), 16);
    this.marks.frustumCulled = false; this.root.add(this.marks);
    this.dress();
  }

  // round six: the organ dressed for the carnival. A second rank of pipes with mouths and a gilt arch over them crowned
  // by a mask, painted side panels in gilt frames, a scalloped apron, tasselled fringe and finials on the roof, iron
  // tyres and gilt hubs on the wheels, lanterns on the posts; an arch, palazzi and a lagoon behind
  dress() {
    const k = this.kit, p = this.pal, z0 = FACE_Z - 0.25;
    palazzi(k, p, { x0: -1.25, x1: 1.25, z: -2.2, hMin: 2.2, hMax: 2.9, seed: 29, tower: 0.95 });
    lagoon(k, p, this.game, { x0: -1.2, x1: 1.2, z0: -1.8, z1: -2.2 });
    archGate(k, p, { w: 1.9, z: -1.5, h: 2.0, rise: 0.34, drapes: false });
    // pipe mouths on the first rank, a second rank of silver pipes either side, a gilt arch and a mask over them
    for (let i = 0; i < 7; i++) k.box(0.022, 0.03, 0.006, [-0.18 + i * 0.06, 1.53 + 0.02 * Math.abs(3 - i), z0 - 0.1], p.dark, { ground: false });
    for (const s of [-1, 1]) for (let j = 0; j < 2; j++) {
      const x = s * (0.24 + j * 0.055), h = 0.26 - j * 0.05;
      k.cyl(0.02, 0.02, h, [x, 1.31 + h / 2, z0 - 0.08], j ? p.white : p.metal, { seg: 8 });
      k.cone(0.02, 0.04, [x, 1.31 + 0.02, z0 - 0.08], p.gold, { rot: [Math.PI, 0, 0], seg: 8, ground: false });
      k.box(0.022, 0.03, 0.006, [x, 1.38 + h * 0.5, z0 - 0.058], p.dark, { ground: false });
    }
    k.torus(0.33, 0.018, [0, 1.42, z0 - 0.14], p.gold, { arc: Math.PI, seg: 22, tseg: 4, scale: [1, 0.95, 1], ground: false });
    mask(k, p, [0, 1.76, z0 - 0.12], 0.7, p.cloth1, { plume: true });
    // painted panels on the cabinet's sides, gilt frames, little gilt stars
    for (const s of [-1, 1]) {
      const x = s * 0.402;
      k.box(0.006, 0.42, 0.38, [x, 0.95, z0], mix(p.cloth2, p.cream, 0.3), { ground: false });
      for (const dz of [-0.2, 0.2]) k.box(0.01, 0.46, 0.02, [x + s * 0.002, 0.95, z0 + dz], p.gold, { ground: false });
      for (const y of [0.72, 1.18]) k.box(0.01, 0.02, 0.42, [x + s * 0.002, y, z0], p.gold, { ground: false });
      k.sphere(0.05, [x + s * 0.004, 0.95, z0], p.trim, { seg: 10, scale: [0.2, 1, 1], ground: false });
      k.torus(0.07, 0.008, [x + s * 0.006, 0.95, z0], p.gold, { rot: [0, Math.PI / 2, 0], seg: 16, tseg: 3, ground: false });
      // wheels: an iron tyre, a gilt hub cap
      k.torus(0.275, 0.012, [s * 0.44, 0.3, z0], p.dark, { rot: [0, Math.PI / 2, 0], seg: 28, tseg: 4, ground: false });
      k.cyl(0.05, 0.05, 0.04, [s * 0.46, 0.3, z0], p.gold, { rot: [0, 0, Math.PI / 2], seg: 12, ground: false });
      // roof finials, a lantern on each front post
      k.sphere(0.03, [s * 0.44, 1.86, z0 + 0.3], p.gold, { seg: 8, ground: false });
      k.cone(0.025, 0.08, [s * 0.44, 1.92, z0 - 0.3], p.gold, { seg: 6, ground: false });
      k.box(0.08, 0.015, 0.015, [s * 0.42, 1.62, z0 + 0.24], p.gold, { ground: false });
      lantern(k, p, [s * 0.46, 1.42, z0 + 0.24], 0.9, 0.18);
      lantern(k, p, [s * 1.0, 0.1, FACE_Z - 0.1], 1.5);
    }
    // tassels on the roof fringe and a scalloped velvet apron under the cabinet
    for (let i = 0; i < 10; i++) k.cone(0.012, 0.05, [-0.42 + i * 0.093, 1.71, z0 + 0.32], p.gold, { rot: [Math.PI, 0, 0], seg: 5, ground: false });
    for (let i = 0; i < 6; i++) k.sphere(0.07, [-0.33 + i * 0.132, 0.6, FACE_Z + 0.005], i % 2 ? p.cloth1 : p.trim, { seg: 10, scale: [1, 0.45, 0.12], ground: false });
    // a pennant on the roof and a tin cup for coins on a little stool
    k.cyl(0.005, 0.005, 0.35, [-0.35, 1.99, z0 - 0.2], p.gold, { seg: 4, ground: false });
    k.box(0.16, 0.09, 0.005, [-0.27, 2.1, z0 - 0.2], p.cloth1, { ground: false });
    k.cyl(0.13, 0.13, 0.03, [0.72, 0.45, FACE_Z - 0.2], p.wood, { seg: 14 });
    for (let i = 0; i < 3; i++) { const a = i * 2.09; k.cyl(0.012, 0.015, 0.35, [0.72 + Math.cos(a) * 0.09, 0.27, FACE_Z - 0.2 + Math.sin(a) * 0.09], p.wood, { seg: 5 }); }
    k.cyl(0.035, 0.03, 0.07, [0.72, 0.5, FACE_Z - 0.2], p.metal, { seg: 10, open: true, ground: false });
  }
  award(points, label, pos) { super.award(points, label, pos); gild(this, pos, 0.5); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.prog = 0; this.ang = 0; this.hand = -1; this.rate = 0; this.started = false; this.ended = false;
    this.chunkT0 = 0; this.chunk = 0; this.raw = 0; this.awarded = 0; this.worst = 0; this.nPerf = 0; this.nChunks = 0;
    this.lastBeat = 0; this.prevA = null; this.voices = 1;
    for (const s of this.stops) { s.out = 0; s.ok = false; s.held = -1; s.done = false; s.m.position.copy(s.home); s.glow.visible = false; }
    this.detail = '';
    this._draw(0);
  }
  target(prog = this.prog) { return this.L.bpm[clamp(Math.floor(prog), 0, this.bars - 1)] / 180; }   // turns a second
  knobPos(a = this.ang) { return new V3(C.x + Math.cos(a) * RC, C.y + Math.sin(a) * RC, FACE_Z + 0.05 + KNOB_OUT + 0.03); }

  // ------------------------------------------------------------------ per frame
  tick(dt) {
    const hands = this.game.input.hands, play = this.state === 'play' && !this.ended;
    const hp = hands.map(h => h.connected ? h.holdPoint().applyMatrix4(this.inv) : null);
    if (play) {
      // the crank: take it, let go of it
      if (this.hand >= 0 && (!hands[this.hand].connected || hands[this.hand].up('grip'))) { this.hand = -1; this.prevA = null; }
      if (this.hand < 0) for (let i = 0; i < 2; i++) if (hp[i] && hands[i].down('grip') && hp[i].distanceTo(this.knobPos()) < GRAB) { this.hand = i; this.prevA = null; hands[i].pulse(0.3, 25); this.game.audio?.play('pick'); break; }
      let dp = 0;
      if (this.hand >= 0) {
        const p = hp[this.hand], a = Math.atan2(p.y - C.y, p.x - C.x);
        if (this.prevA !== null) {
          let da = a - this.prevA; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
          this.ang += da;
          dp = Math.max(0, -da) / (2 * Math.PI);          // clockwise turns play; backwards does nothing
        }
        this.prevA = a;
      }
      if (dp > 0 && !this.started) { this.started = true; this.chunkT0 = this.turnTime; this.log.push({ ev: 'start', t: +this.turnTime.toFixed(2) }); }
      if (this.started) this._advance(dp, hands);
      // the stops: grab a knob, draw it toward you
      for (const s of this.stops) {
        if (s.done) continue;
        if (s.held >= 0 && hands[s.held].up('grip')) s.held = -1;
        if (s.held < 0) for (let i = 0; i < 2; i++) if (i !== this.hand && hp[i] && hands[i].down('grip') && hp[i].distanceTo(s.home.clone().add(new V3(0, 0, 0.065))) < STOP_R) { s.held = i; s.z0 = hp[i].z; }
        if (s.held >= 0) {
          s.out = clamp(hp[s.held].z - s.z0, 0, 0.06);
          if (s.out >= STOP_PULL) this._pull(s, hands[s.held]);
        }
      }
    }
    // the reading of your speed (the dial): smoothed over about a third of a second
    this._draw(dt);
  }
  idleTick(dt) { this._draw(dt); }

  _advance(dp, hands) {
    const before = this.prog;
    this.prog = Math.min(this.bars, this.prog + dp);
    const now = this.turnTime;
    this.rate += (dp / Math.max(1 / 120, this.game.input.time - (this._lt ?? this.game.input.time - 1 / 72)) - this.rate) * 0.12;
    this._lt = this.game.input.time;
    // beats: a note per beat, a tick in the hand
    while (this.lastBeat < Math.floor(this.prog * 3)) { this.lastBeat++; this._play(this.lastBeat); if (this.hand >= 0) hands[this.hand].pulse(this.lastBeat % 3 === 0 ? 0.3 : 0.15, 20); }
    // half turns: how even was the speed?
    const ch = Math.floor(this.prog * 2);
    while (this.chunk < ch) {
      const want = this.target(this.chunk / 2), took = now - this.chunkT0;
      if (this.chunk >= 2) {                                    // the first turn is the intro
        const got = 0.5 / Math.max(1e-3, took), err = Math.abs(got / want - 1);
        const q = clamp(1 - (err - PERF) / (ZERO - PERF), 0, 1);
        this.raw += q; this.nChunks++; if (err <= PERF) this.nPerf++;
        this.worst = Math.max(this.worst, err);
        this.log.push({ ev: 'half', n: this.chunk, err: +err.toFixed(3), t: +now.toFixed(2) });
      }
      this.chunk++; this.chunkT0 = now;
    }
    if (Math.floor(before) !== Math.floor(this.prog) && this.prog > 1) this._flush();
    if (this.prog >= this.bars) this._end();
  }
  _pull(s, h) {
    s.done = true; s.held = -1;
    const off = this.prog - s.bar;
    s.ok = off >= -0.5 && off <= 1;
    h.pulse(0.5, 40);
    this.game.audio?.play(s.ok ? 'ding' : 'thunk', { pos: this.kit.toWorld(s.home.toArray()), strength: 0.5 });
    if (s.ok) { this.raw += 2; this.voices++; this.game.fx?.popup?.('stop!', this.kit.toWorld([s.home.x, s.home.y + 0.1, s.home.z + 0.1]), this.player, { color: '#ffd54f', size: 0.08, life: 0.6, rise: 0.1, quiet: true }); }
    else this.game.fx?.say?.(off < 0 ? 'Too early!' : 'Too late!', this.kit.toWorld([s.home.x, s.home.y + 0.15, s.home.z + 0.1]));
    this.log.push({ ev: 'stop', i: s.i, off: +off.toFixed(2), ok: s.ok });
  }
  maxRaw() { return (this.bars * 2 - 2) + 2 * this.stops.length; }
  _flush() {
    const total = Math.min(99, Math.round(99 * this.raw / this.maxRaw()));
    if (total > this.awarded) { this.award(total - this.awarded, '', this.kit.toWorld([0, 2.0, FACE_Z - 0.1])); this.awarded = total; }
  }
  _end() {
    this.ended = true; this.hand = -1;
    this._flush();
    const stops = this.stops.filter(s => s.ok).length;
    this.detail = `${this.nPerf} of ${this.nChunks} half turns spot on, worst ${Math.round(this.worst * 100)}% off, ${stops} of ${this.stops.length} stops`;
    if (this.worst <= ACE_ERR && stops === this.stops.length) {
      this.makeAce(this.kit.toWorld([0, 1.9, FACE_Z]));
      this.game.fx?.burst?.('confetti', this.kit.toWorld([0, 1.7, FACE_Z + 0.2]), this.pal.gold);
      this.detail = 'Perfect tempo! ' + this.detail;
    } else this.game.fx?.say?.('Bravo, maestro!', this.kit.toWorld([0, 1.95, FACE_Z]));
    this.later(0.8, () => this.clear());
  }
  // a turn that never finishes the song: after 90 s the turn ends with what you have
  update(dt) { super.update(dt); if (this.state === 'play' && !this.ended && this.turnTime > 90) this._end(); }

  // ------------------------------------------------------------------ sound: the organ plays at the speed you turn
  _play(beat) {
    const a = this.game.audio, c = a?.ctx;
    if (!c || c.state !== 'running') return;
    const bar = Math.floor((beat - 1) / 3), step = (beat - 1) % 3, scale = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24];
    const semi = scale[SONG[bar % SONG.length][step] % scale.length] ?? 0, t = c.currentTime + 0.005;
    const g = c.createGain(); g.gain.value = 0.5; g.connect(a.sfx || c.destination);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; lp.connect(g);
    const voice = (f, vol, type, dur) => {
      const o = c.createOscillator(), e = c.createGain();
      o.type = type; o.frequency.value = f;
      e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(vol, t + 0.02); e.gain.setValueAtTime(vol, t + dur * 0.7); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(e).connect(lp); o.start(t); o.stop(t + dur + 0.05);
    };
    const f = 392 * Math.pow(2, semi / 12), dur = Math.min(0.6, 1 / Math.max(0.3, this.rate * 3));
    voice(f, 0.05, 'square', dur); voice(f * 1.003, 0.04, 'sawtooth', dur);
    if (this.voices > 1) voice(f * 2, 0.035, 'triangle', dur);
    if (this.voices > 2) voice(f * 1.5, 0.025, 'square', dur);
    if (this.voices > 3) voice(f / 2, 0.04, 'triangle', dur);
    if (step === 0) voice(98 * Math.pow(2, [0, 7, 5, 7][bar % 4] / 12), 0.08, 'triangle', dur * 2);
    setTimeout(() => { try { g.disconnect(); } catch { } }, 2000);
  }

  // ------------------------------------------------------------------ drawing
  _draw(dt) {
    this.crank.rotation.set(0, 0, this.ang);
    const want = this.target(), err = this.started && this.rate > 0.02 ? this.rate / want - 1 : -1;
    this.needle.rotation.z = -clamp(err, -0.45, 0.45) * 2.2;
    const tm = this.turnTime || 0;
    this.metro.rotation.z = Math.sin(tm * Math.PI * want * 3) * 0.35;
    for (const s of this.stops) {
      s.m.position.copy(s.home).add(new V3(0, 0, s.done && s.ok ? 0.05 : s.out));
      s.glow.visible = !s.done && this.state === 'play' && Math.abs(this.prog - s.bar) < 1.2 && Math.floor(tm * 3) % 2 === 0;
    }
    // the roll: ticks for the bars coming up, gold squares for stops; the read line is at x = -0.18
    const m4 = new THREE.Matrix4(), q = new Q(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
    let n = 0;
    const put = (x, w, h, col) => { if (n >= 16 || x < -0.24 || x > 0.36) return; m4.compose(new V3(x, 1.38, FACE_Z + 0.018), q, new V3(w, h, 1)); this.marks.setMatrixAt(n, m4); this.marks.setColorAt(n, col); n++; };
    const dark = new THREE.Color(this.pal.dark), gold = new THREE.Color(this.pal.gold);
    for (let b = Math.floor(this.prog); b <= Math.floor(this.prog) + 4 && b <= this.bars; b++) put(-0.18 + (b - this.prog) * 0.12, 0.004, 0.1, dark);
    for (const s of this.stops) if (!s.done) put(-0.18 + (s.bar - this.prog) * 0.12, 0.03, 0.03 + 0.012 * s.i, gold);
    for (let i = n; i < 16; i++) this.marks.setMatrixAt(i, hide);
    this.marks.instanceMatrix.needsUpdate = true; if (this.marks.instanceColor) this.marks.instanceColor.needsUpdate = true;
  }
  aimTargets() { return []; }

  // ------------------------------------------------------------------ a scripted organ grinder
  // The crank hand takes the handle and turns in a circle at the speed it believes the song wants: it hears a tempo
  // change a moment late (by skill) and its speed wanders a little (by skill). The other hand pulls each stop when its
  // mark comes to the line (early or late by skill; a small child sometimes forgets).
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {};
    for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const day = 0.65 + 0.7 * rnd(); P.drift *= day;
    const q = this.kit.quatWorld([0, 0, 0]);
    const toW = v => this.kit.toWorld(v.toArray());
    const R = this.side === -1 ? 'left' : 'right', Lh = R === 'left' ? 'right' : 'left';
    const off = side => d.hand(side).holdOffset.clone().applyQuaternion(q);
    const at = (side, p) => toW(p).sub(off(side));
    // take the handle
    await d.move(R, at(R, this.knobPos().add(new V3(0, 0, 0.12))), 0.4, q);
    await d.move(R, at(R, this.knobPos()), 0.25, q);
    await d.set(R, 'grip', 1);
    const crank = () => {
      let phase = this.ang, e = 0, belief = this.target(0), seen = 0, newAt = -1, last = 0;
      return d.custom(R, (h, t, dt) => {
        if (!alive()) { h.grip = 0; return true; }
        const want = this.target();
        if (want !== seen) { seen = want; newAt = t + P.react * (0.6 + 0.8 * rnd()); }
        if (newAt >= 0 && t >= newAt) { belief = seen; newAt = -1; }
        e += (-e / P.tau) * dt + P.drift * Math.sqrt(2 / P.tau) * Math.sqrt(dt) * g();
        const speed = Math.min(1, t / 0.6) * belief * (1 + e);       // ease into it from rest
        phase -= 2 * Math.PI * speed * dt;
        last = t;
        h.pos.copy(at(R, new V3(C.x + Math.cos(phase) * RC, C.y + Math.sin(phase) * RC, this.knobPos().z)));
        h.quat.copy(q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        return false;
      });
    };
    const stops = async () => {
      const rest = new V3(-0.25, 1.0, FACE_Z + 0.3);
      await d.move(Lh, at(Lh, rest), 0.4, q);
      for (const s of this.stops) {
        if (rnd() < P.forget) continue;
        const when = s.bar + P.stop * g();
        while (alive() && this.prog < when - 0.35) await d.wait(Lh, 0.05);
        if (!alive()) return;
        const kp = s.home.clone().add(new V3(0, 0, 0.065));
        await d.move(Lh, at(Lh, kp.clone().add(new V3(0, 0, 0.1))), 0.3, q);
        await d.move(Lh, at(Lh, kp), 0.2, q);
        await d.set(Lh, 'grip', 1);
        await d.move(Lh, at(Lh, kp.clone().add(new V3(0, 0, 0.06))), 0.25, q);
        await d.set(Lh, 'grip', 0);
        await d.move(Lh, at(Lh, rest), 0.3, q);
      }
    };
    await Promise.all([crank(), stops()]);
  }
}

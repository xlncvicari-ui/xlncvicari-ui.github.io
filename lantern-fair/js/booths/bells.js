// TEMPLE BELLS: a pale wooden frame on raked sand with five to seven bronze bells hanging from it on short ropes, each a
// note of a five-note (pentatonic) scale, big bells low, small bells high. The booth plays a short tune first: each bell
// glows and rings in turn. Then throw soft cloth balls to ring the bells in the same order. Eight balls.
// Real-life trick (a memory game and a throwing game at once): say the tune to yourself as it plays ("big, left, small,
// middle"), then throw at the bell's skirt (its lower half, the sound bow between the two teal bands and the rim): a
// bell struck on its crown or shoulder only knocks dully, like a real one, and that ball doesn't count.
// The bells are real pendulums (a ball-and-socket joint at the rope's top), so they swing when hit and ring louder for
// harder hits, and a swinging bell is a moving target for your next ball.
// Points: each right bell, in order, is worth 60 / (notes in the tune). Finish the tune for a bonus of 34, less 10 for every
// miss on the way (a ball that rings the wrong bell or no bell), never below 4. A wrong bell rings but doesn't count; the
// right one then glows softly for a moment as a reminder.
// ACE: the whole tune with no misses (one ball per note).
// Layouts: Short Tune (five big bells close by, a four-note tune), Wind Chimes (six bells on long ropes that sway gently in
// a breeze, the same breeze every turn; a four-note tune), Wide Frame (seven bells on two frames, spread wide and deep;
// a five-note tune).
import { THREE, V3, Q, clamp, RAPIER } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { torii, bamboo, iceCrystal, pine, iceCliffs, stoneLantern, pavilion, chime, tint } from './europa-deco.js';

const BALL_R = 0.045;
const BOW = -0.22;                                  // a bell sings only when struck below this (fraction of its height): the sound bow
const DEMO_GAP = 0.8, DEMO_START = 1.0;             // the tune is shown one bell every DEMO_GAP s, starting DEMO_START s in
const NOTE_PTS = 60, DONE_PTS = 34, MISS_COST = 10, DONE_MIN = 4;
// pentatonic notes (midi), low to high: the biggest bell gets the lowest
const SCALE = [57, 60, 62, 64, 67, 69, 72];
// bell outline (r / R, y / H), mouth to crown; H = 1.2 R
const PROFILE = [[1.0, -1.0], [0.97, -0.93], [0.86, -0.82], [0.75, -0.62], [0.69, -0.42], [0.65, -0.22], [0.56, -0.08], [0.36, -0.015], [0, 0]];
const rAt = yf => {   // outline radius (fraction of R) at height fraction yf (0 crown .. -1 mouth)
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const [r0, y0] = PROFILE[i], [r1, y1] = PROFILE[i + 1];
    if (yf >= y0 && yf <= y1) return r0 + (r1 - r0) * (yf - y0) / (y1 - y0);
  }
  return yf < -1 ? 1 : 0;
};

// frames: x-centred beams at depth z, height y, width w. bells: x, z (pivot), y (pivot), rope (pivot to crown), R (mouth radius)
// tune: bell indices in order. wind: sway force (N per kg) and frequency (Hz)
const LAYOUTS = [
  { name: 'Short Tune', frames: [{ z: -2.7, y: 2.25, w: 3.0 }],
    bells: [{ x: -1.0, z: -2.55, y: 2.2, rope: 0.6, R: 0.13 }, { x: -0.5, z: -2.85, y: 2.2, rope: 0.45, R: 0.12 }, { x: 0, z: -2.55, y: 2.2, rope: 0.72, R: 0.115 },
      { x: 0.5, z: -2.85, y: 2.2, rope: 0.5, R: 0.115 }, { x: 1.0, z: -2.55, y: 2.2, rope: 0.62, R: 0.095 }],
    tune: [2, 0, 3, 1] },
  { name: 'Wind Chimes', frames: [{ z: -2.8, y: 2.45, w: 3.3 }], wind: { f: 0.45, hz: 0.2 },
    bells: [{ x: -1.25, z: -2.8, y: 2.4, rope: 0.95, R: 0.145 }, { x: -0.75, z: -2.8, y: 2.4, rope: 0.7, R: 0.13 }, { x: -0.25, z: -2.8, y: 2.4, rope: 1.05, R: 0.14 },
      { x: 0.25, z: -2.8, y: 2.4, rope: 0.8, R: 0.125 }, { x: 0.75, z: -2.8, y: 2.4, rope: 0.95, R: 0.125 }, { x: 1.25, z: -2.8, y: 2.4, rope: 0.65, R: 0.115 }],
    tune: [1, 4, 0, 5] },
  { name: 'Wide Frame', frames: [{ z: -2.1, y: 2.3, w: 3.9 }, { z: -3.4, y: 2.6, w: 3.0 }],
    bells: [{ x: -1.5, z: -2.1, y: 2.25, rope: 0.7, R: 0.14 }, { x: -0.55, z: -2.1, y: 2.25, rope: 0.85, R: 0.125 }, { x: 0.55, z: -2.1, y: 2.25, rope: 0.6, R: 0.12 },
      { x: 1.5, z: -2.1, y: 2.25, rope: 0.8, R: 0.13 }, { x: -1.0, z: -3.4, y: 2.55, rope: 0.6, R: 0.165 }, { x: 0, z: -3.4, y: 2.55, rope: 0.8, R: 0.16 },
      { x: 1.0, z: -3.4, y: 2.55, rope: 0.55, R: 0.155 }],
    tune: [5, 0, 3, 6, 1] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: chance to forget the next bell (without a reminder glow), how much of a swinging bell's motion they lead
const BOT = { forget: [0.1, 0.06, 0.065], lead: [0, 0.6, 0.9] };

export default class TempleBells extends Booth {
  static info = {
    id: 'bells', name: 'Temple Bells', icon: 'bell',
    how: 'Watch the tune, then ring the bells in the same order.', ace: 'The whole tune with no misses',
    tip: 'Watch the bells light up in order, then throw a ball at each one in the same order.',
    items: 8, shell: { w: 4.2, d: 4.8 },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const C = c => new THREE.Color(c);
    this.tune = L.tune;
    // ---- raked sand under the bells, smooth stones with rake rings round them
    const sandZ0 = -0.75, sandZ1 = -4.6;
    k.box(4.0, 0.02, sandZ0 - sandZ1, [0, 0.11, (sandZ0 + sandZ1) / 2], p.sand ?? p.cream, { ground: false, shade: 0 });
    const rake = C(p.sand ?? p.cream).multiplyScalar(0.9);
    for (let z = sandZ0 - 0.12; z > sandZ1 + 0.05; z -= 0.09) k.box(3.9, 0.006, 0.018, [0, 0.122, z], rake, { ground: false, shade: 0 });
    for (const [x, z, r] of [[-1.55, -3.0, 0.17], [1.5, -4.0, 0.22], [1.2, -1.35, 0.12]]) {
      k.sphere(r, [x, 0.12, z], p.stone ?? p.metal, { scale: [1, 0.45, 0.85], seg: 14 });
      for (let j = 1; j <= 2; j++) k.torus(r + 0.07 * j, 0.008, [x, 0.124, z], rake, { rot: [Math.PI / 2, 0, 0], seg: 28, ground: false });
    }
    // ---- the frames: two posts, a top beam with upturned ends, a tie beam, teal bands
    for (const F of L.frames) this._frame(F);
    // cross-arms from the beam to bells hung in front of or behind it
    for (const b of L.bells) {
      const F = L.frames.reduce((a, f) => Math.abs(f.z - b.z) < Math.abs(a.z - b.z) ? f : a, L.frames[0]);
      const dz = b.z - F.z;
      if (Math.abs(dz) > 0.02) k.box(0.05, 0.05, Math.abs(dz) + 0.08, [b.x, F.y - 0.06, F.z + dz / 2], p.wood, {});
      k.box(0.07, 0.03, 0.07, [b.x, b.y + 0.02, b.z], p.trim, { ground: false });
    }
    // ---- paper lanterns on stands at the corners of the sand, and a catch net behind
    for (const [x, z] of [[-1.85, -1.0], [1.85, -1.0], [-1.85, -4.3], [1.85, -4.3]]) {
      k.cyl(0.02, 0.025, 1.1, [x, 0.55, z], p.post, { seg: 6 });
      k.cyl(0.09, 0.09, 0.2, [x, 1.2, z], p.cream, { glow: true, seg: 12 });
      k.cyl(0.095, 0.095, 0.02, [x, 1.31, z], p.trim, { seg: 12 });
      k.cyl(0.095, 0.095, 0.02, [x, 1.09, z], p.trim, { seg: 12 });
    }
    this._net(3.8, 2.0, [0, 1.3, -4.62]);

    // ---- the bells: dynamic bodies hung from a fixed point by a ball-and-socket joint at the top of the rope
    const notesBySize = L.bells.map((b, i) => [b.R, i]).sort((a, c) => c[0] - a[0]).map(([, i]) => i);
    const bronze = C(p.gold).lerp(C(p.wood), 0.35).multiplyScalar(0.85), dark = bronze.clone().multiplyScalar(0.45);
    const patina = C(p.teal).lerp(C(p.white), 0.15);
    this.bells = L.bells.map((s, i) => {
      const R = s.R * 1.1, H = 1.2 * R, rope = s.rope;
      const outer = PROFILE.map(([r, y]) => new THREE.Vector2(Math.max(0.0001, r * R), y * H));
      const inner = PROFILE.slice(0, -2).reverse().map(([r, y]) => new THREE.Vector2(r * R * 0.9, y * H - 0.012));
      const geo = merged([
        { geom: new THREE.LatheGeometry(outer, 22), color: bronze },
        { geom: new THREE.LatheGeometry(inner, 22), color: dark },
        { geom: new THREE.TorusGeometry(R * 0.985, 0.011, 6, 26), color: bronze.clone().multiplyScalar(1.15), pos: [0, -H + 0.004, 0], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.TorusGeometry(R * 0.78, 0.008, 6, 24), color: patina, pos: [0, -0.68 * H, 0], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.TorusGeometry(R * 0.67, 0.007, 6, 24), color: patina, pos: [0, -0.34 * H, 0], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.TorusGeometry(0.028, 0.008, 6, 14), color: dark, pos: [0, 0.02, 0] },
        { geom: new THREE.CylinderGeometry(0.008, 0.008, rope - 0.02, 6), color: p.cloth1, pos: [0, 0.02 + (rope - 0.02) / 2, 0] },
        { geom: new THREE.CylinderGeometry(0.006, 0.006, H * 0.62, 6), color: dark, pos: [0, -H * 0.31 - 0.03, 0] },
        { geom: new THREE.SphereGeometry(R * 0.2, 10, 8), color: dark, pos: [0, -H * 0.66, 0] },
        // a tassel under the mouth in the rope's colour
        { geom: new THREE.ConeGeometry(0.018, 0.07, 8), color: p.cloth1, pos: [0, -H * 0.66 - R * 0.2 - 0.03, 0], rot: [Math.PI, 0, 0] },
        // round six: two rows of cast knobs round the crown and a cast band between them
        ...[-0.11, -0.25].flatMap((yf, row) => [...Array(8)].map((_, j) => { const a = (j + row * 0.5) / 8 * Math.PI * 2, rr = rAt(yf) * R + 0.002; return { geom: new THREE.SphereGeometry(R * 0.075, 6, 4), color: bronze.clone().multiplyScalar(1.12), pos: [Math.cos(a) * rr, yf * H, Math.sin(a) * rr] }; })),
        { geom: new THREE.TorusGeometry(rAt(-0.18) * R + 0.002, 0.005, 4, 22), color: dark, pos: [0, -0.18 * H, 0], rot: [Math.PI / 2, 0, 0] },
      ]);
      const mat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 80, specular: 0x666655 });
      const pts = new Float32Array(PROFILE.length * 12 * 3);
      PROFILE.forEach(([r, y], j) => { for (let a = 0; a < 12; a++) { const t = a / 12 * Math.PI * 2, o = (j * 12 + a) * 3; pts[o] = Math.cos(t) * r * R; pts[o + 1] = y * H; pts[o + 2] = Math.sin(t) * r * R; } });
      const crown = [s.x, s.y - rope, s.z];
      const mass = 0.7 + 40 * R * R * R * 8;        // bigger bells are heavier (about 1 to 2 kg)
      const t = k.thing(geo, mat, crown, [{ type: 'hull', points: pts }], { mat: 'felt', mass, linDamp: 0.05, angDamp: 0.35, ccd: false });
      // the fixed hook the rope hangs from, and the joint
      const hook = this.game.phys.body(k.toWorld([s.x, s.y, s.z]), null, [{ type: 'ball', r: 0.005 }], { kind: 'fixed', owner: this, group: 0 });
      this.game.phys.world.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: 0, z: 0 }, { x: 0, y: rope, z: 0 }), hook, t.body, true);
      t.body.setEnabledRotations?.(true, true, true, true);
      return { i, spec: s, thing: t, R, H, rope, mat, mass, note: SCALE[notesBySize.indexOf(i)], glow: 0, hint: 0, phase: i * 1.7 };
    });
    this.targets.push(...this.bells.map(b => b.thing));

    // ---- the progress lanterns: one little lantern per note of the tune, under the front beam, lit as you ring them
    const F0 = L.frames[0], n = this.tune.length;
    this.lanterns = new THREE.InstancedMesh(merged([
      { geom: new THREE.CylinderGeometry(0.035, 0.035, 0.06, 10), color: 0xffffff },
      { geom: new THREE.CylinderGeometry(0.037, 0.037, 0.008, 10), color: 0xbbbbbb, pos: [0, 0.033, 0] },
      { geom: new THREE.CylinderGeometry(0.037, 0.037, 0.008, 10), color: 0xbbbbbb, pos: [0, -0.033, 0] },
    ]), new THREE.MeshBasicMaterial({ vertexColors: true }), n);
    for (let j = 0; j < n; j++) {
      const m = new THREE.Matrix4().makeTranslation((j - (n - 1) / 2) * 0.12, F0.y + 0.29, F0.z + 0.08);
      this.lanterns.setMatrixAt(j, m);
    }
    this.lanterns.frustumCulled = false;
    this.root.add(this.lanterns);
    this.col = { off: C(p.cream).multiplyScalar(0.45), on: C(p.bulb), next: C(p.cream).multiplyScalar(0.75), glow: C(p.bulb) };

    this.balls = [];
    this.decor();
    this.windT = 0;
    this.onStep(dt => this._step(dt));
  }

  // ---- round six: a temple courtyard round the bells (looked at, never played on: nothing here has a collider)
  decor() {
    const k = this.kit, p = this.pal, d = this.shell?.d || 4.8, C = c => new THREE.Color(c);
    // a timber gate you throw through, set back from the counter (its lowest beam is above the balls' usual arc)
    torii(k, p, { z: -1.3, w: 3.84, h: 2.55, post: 0.065, rope: false });
    for (const s of [-1, 1]) chime(k, p, s * 0.95, 2.06, -1.3);
    // behind the back board: a belfry with the great temple bell, a hall with lit paper walls, pines, ice cliffs
    const bx = -1.2, bz = -d - 0.75;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.cyl(0.04, 0.05, 2.0, [bx + a * 0.45, 1.1, bz + b * 0.4], tint(p.post, 0.95), { seg: 8 });
    k.box(1.0, 0.08, 0.1, [bx, 1.95, bz], p.wood, {});
    for (const sd of [-1, 1]) k.box(1.4, 0.04, 0.75, [bx, 2.28, bz + sd * 0.27], tint(p.dark, 1.15), { rot: [sd * 0.5, 0, 0], ground: false, shade: 0.05 });
    k.box(1.1, 0.05, 0.06, [bx, 2.46, bz], p.dark, { ground: false });
    const bronze = C(p.gold).lerp(C(p.wood), 0.35).multiplyScalar(0.85);
    k.lathe(PROFILE.map(([r, y]) => [Math.max(0.001, r * 0.32), 1.9 + y * 0.6]), [bx, 0, bz], bronze, { seg: 20, ground: false });
    k.torus(0.31, 0.012, [bx, 1.3, bz], bronze.clone().multiplyScalar(1.15), { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 4, ground: false });
    for (const yy of [1.58, 1.72]) k.torus(rAt((yy - 1.9) / 0.6) * 0.32 + 0.004, 0.007, [bx, yy, bz], C(p.teal).lerp(C(p.white), 0.15), { rot: [Math.PI / 2, 0, 0], seg: 22, tseg: 3, ground: false });
    // the striking log on ropes beside it
    k.cyl(0.05, 0.05, 0.6, [bx + 0.05, 1.55, bz + 0.42], tint(p.wood, 0.9), { rot: [0, 0, Math.PI / 2], seg: 8, ground: false });
    for (const s of [-1, 1]) k.cyl(0.005, 0.005, 0.38, [bx + 0.05 + s * 0.22, 1.76, bz + 0.42], p.cloth1, { seg: 4, ground: false });
    pavilion(k, p, 0.75, -d - 0.85, 1.45, 0);
    pine(k, p, 1.85, -d - 0.5, 2.2, 41);
    pine(k, p, -0.2, -d - 1.2, 2.0, 42);
    iceCliffs(k, p, { x0: -2.15, x1: 2.15, z: -d - 1.7, h: 2.9, seed: 71, depth: 0.6 });
    iceCrystal(k, p, -1.95, 0.1, -d - 0.4, 0.8, 111, true);
    bamboo(k, p, 0.0, -d - 0.45, 4, 2.1, 23);
    // stone lanterns along the sand's front edge, out to the sides
    for (const s of [-1, 1]) stoneLantern(k, p, s * 1.45, -0.95, 0.9);
    // trim: a cream rope with paper streamers along the counter front
    for (let i = 0; i < 9; i++) { const x = -1.8 + i * 0.45; k.box(0.03, 0.05, 0.004, [x, 0.84, -0.43], p.white, { rot: [0, 0, i % 2 ? 0.3 : -0.3], ground: false, shade: 0 }); }
    k.cyl(0.012, 0.012, 3.9, [0, 0.885, -0.428], tint(p.cream, 0.9), { rot: [0, 0, Math.PI / 2], seg: 6, ground: false });
  }

  _frame(F) {
    const k = this.kit, p = this.pal, hw = F.w / 2;
    for (const s of [-1, 1]) {
      k.cyl(0.07, 0.085, F.y + 0.1, [s * hw, (F.y + 0.1) / 2, F.z], p.post, { collide: true, mat: 'wood', seg: 12 });
      k.cyl(0.11, 0.12, 0.14, [s * hw, 0.07, F.z], p.stone ?? p.metal, { seg: 12 });
      k.box(0.18, 0.08, 0.18, [s * hw, 1.0, F.z], p.trim, {});
    }
    // top beam (with gently upturned ends), its teal cap, and the tie beam below
    k.box(F.w + 0.2, 0.1, 0.16, [0, F.y + 0.12, F.z], p.wood, { collide: true, mat: 'wood', ground: false });
    for (const s of [-1, 1]) k.box(0.4, 0.08, 0.16, [s * (hw + 0.22), F.y + 0.155, F.z], p.wood, { rot: [0, 0, s * 0.18], ground: false });
    k.box(F.w + 0.3, 0.04, 0.18, [0, F.y + 0.19, F.z], p.trim, { ground: false });
    k.box(F.w, 0.07, 0.11, [0, F.y - 0.06, F.z], p.wood, { collide: true, mat: 'wood', ground: false });
    k.box(0.12, 0.2, 0.06, [0, F.y + 0.03, F.z + 0.05], p.trim, { ground: false });
  }

  // a see-through catch net in a frame (one soft collider), facing the player
  _net(w, h, [x, y, z]) {
    const k = this.kit, p = this.pal;
    for (const s of [-1, 1]) k.box(0.06, h + 0.1, 0.06, [x + s * w / 2, y + 0.05, z], p.post, {});
    k.box(w + 0.1, 0.06, 0.06, [x, y + h / 2 + 0.1, z], p.trim, {});
    for (let i = 1; i < 14; i++) k.box(0.006, h, 0.006, [x - w / 2 + w * i / 14, y, z], p.cloth2, {});
    for (let j = 0; j < 9; j++) k.box(w, 0.006, 0.006, [x, y - h / 2 + h * (j + 0.5) / 9, z], p.cloth2, {});
    k.colBox(w, h, 0.05, [x, y, z], null, 'cloth');
  }

  makeItem(i) {
    const cols = [this.pal.accent, this.pal.cloth1, this.pal.teal, this.pal.pink];
    const it = this.ball(BALL_R, 0.1, cols[i % cols.length], { mat: 'cloth', look: 'matte', angDamp: 0.8 });
    it.rang = null;
    this.balls.push(it);
    return it;
  }
  onThrow(it) { it.rang = null; it.knock = false; it._soft = false; it.body.setLinearDamping(0.05); it.body.setAngularDamping(0.8); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.pos = 0; this.misses = 0; this.wrongs = 0; this.done = false;
    this.demoI = 0; this.demoAt = DEMO_START; this.demoOn = true;
    this.windT = 0;
    for (const b of this.balls) { b.rang = null; b.knock = false; }
    for (const b of this.bells) { b.glow = 0; b.hint = 0; }
    this.detail = '';
    this._lights();
  }
  // the breeze and the bells' swing never hold the turn up
  busy() { return false; }

  // ------------------------------------------------------------------ 120 Hz: the breeze, and balls meeting bells
  _step(dt) {
    const L = this.L;
    if (L.wind && (this.state === 'play' || this.state === 'wrap')) {
      this.windT += dt;
      // a slow breeze from the side, the same every turn: each bell gets its own gentle push
      const rq = this.kit.quatWorld([0, 0, 0]);
      for (const b of this.bells) {
        const f = L.wind.f * b.mass * (Math.sin(2 * Math.PI * L.wind.hz * this.windT + b.phase) + 0.35 * Math.sin(2 * Math.PI * L.wind.hz * 1.5 * this.windT + b.phase * 2));
        const v = new V3(f * dt, 0, f * dt * 0.25).applyQuaternion(rq);
        b.thing.body.applyImpulse({ x: v.x, y: v.y, z: v.z }, true);
      }
    }
    for (const it of this.balls) {
      if (it.state !== 'flying') continue;
      // the sand stops a dropped ball quickly
      if (!it._soft && this.kit.toLocal(it.position).y < 0.3) { it._soft = true; it.body.setLinearDamping(3); it.body.setAngularDamping(3); }
      if (it.rang) continue;
      const t = it.body.translation(), lv = it.body.linvel();
      const p0 = new V3(t.x, t.y, t.z), p1 = p0.clone().add(new V3(lv.x, lv.y, lv.z).multiplyScalar(dt));
      for (const b of this.bells) {
        const bt = b.thing.body.translation(), br = b.thing.body.rotation();
        const inv = new Q(br.x, br.y, br.z, br.w).invert(), c = new V3(bt.x, bt.y, bt.z);
        let hit = null;
        for (const pp of [p0, p1]) {
          const l = pp.clone().sub(c).applyQuaternion(inv), yf = l.y / b.H, m = BALL_R + 0.012;
          if (l.y > m || l.y < -b.H - m) continue;
          if (Math.hypot(l.x, l.z) <= rAt(clamp(yf, -1, 0)) * b.R + m) { hit = yf; break; }
        }
        if (hit == null) continue;
        const bv = b.thing.body.linvel(), rel = Math.hypot(lv.x - bv.x, lv.y - bv.y, lv.z - bv.z);
        it.rang = b;
        if (hit > BOW) {
          // the crown or shoulder: a dull knock, no song (and no note)
          it.knock = true; b.glow = Math.max(b.glow, 0.15);
          this.log.push({ ev: 'knock', bell: b.i, t: this.turnTime });
          this.game.audio?.play('thunk', { pos: b.thing.position, strength: 0.35 });
          this.game.fx?.say?.('Too high! Hit the skirt', b.thing.position.clone().add(new V3(0, 0.3, 0)));
          break;
        }
        this._ring(b, clamp(rel / 9, 0.2, 1));
        this._note(b, it);
        break;
      }
    }
  }

  // ------------------------------------------------------------------ sound: each bell its own note (silent in tests)
  _ring(b, k) {
    b.glow = Math.max(b.glow, 0.5 + 0.5 * k);
    const a = this.game.audio, pos = b.thing.position.clone();
    if (a?._bell && a._out && a.ctx?.state === 'running') {
      if (a.voices > a.maxVoices) return;
      const f = 440 * Math.pow(2, (b.note - 69) / 12), o = a._out(pos, 1), t = a.ctx.currentTime + 0.005;
      a._bell(o, f, t, 2.2 + 1.6 * k, 0.08 + 0.2 * k, [0.5, 1, 1.19, 1.56, 2, 2.74]);
    } else a?.play?.('bell', { pos, strength: k });
  }

  _note(b, it) {
    if (this.state !== 'play' || this.done) return;
    const at = b.thing.position.clone().add(new V3(0, 0.35, 0));
    const want = this.tune[this.pos];
    for (const h of this.game.input.hands) h.pulse(0.2 + 0.3 * b.glow, 30);
    if (b.i === want) {
      this.pos++;
      b.hint = 0;
      this.award(+(NOTE_PTS / this.tune.length).toFixed(1), this.pos === this.tune.length ? '' : 'note ' + this.pos, at);
      this.game.fx?.burst?.('sparkle', b.thing.position.clone().add(new V3(0, -b.H * 0.5, 0)), this.pal.gold, 0.6);
      if (this.pos === this.tune.length) this._complete(at);
    } else {
      this.misses++; this.wrongs++;
      this.log.push({ ev: 'wrong', bell: b.i, want, t: this.turnTime });
      this.game.fx?.say?.('That one is not next', at);
      this._remind();
    }
    this._lights();
    this.detail = `${this.pos} of ${this.tune.length} notes` + (this.misses ? `, ${this.misses} miss${this.misses > 1 ? 'es' : ''}` : '');
  }

  _complete(at) {
    this.done = true;
    if (!this.misses) {
      this.makeAce(at);
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.detail = 'The whole tune, no misses!';
    } else {
      this.award(Math.max(DONE_MIN, DONE_PTS - MISS_COST * this.misses), 'tune!', at);
      this.game.audio?.play('cheer', { pos: at });
    }
    // the bells play the tune back as a little reward, then the turn ends
    this.tune.forEach((bi, j) => this.later(0.7 + j * 0.32, () => this._ring(this.bells[bi], 0.55)));
    this.later(0.9 + this.tune.length * 0.32, () => this.clear());
  }

  // the next bell glows softly for a moment
  _remind() { const b = this.bells[this.tune[this.pos]]; if (b) b.hint = 1.6; }

  afterThrow(item) {
    if ((item.rang && !item.knock) || this.done) return;
    this.misses++;
    if (!item.rang) this.log.push({ ev: 'miss', want: this.tune[this.pos], t: this.turnTime });
    if (this.misses >= 2 && this.misses % 2 === 0) this._remind();
    this.game.fx?.say?.(['Nearly!', 'Throw at the bell\'s waist', 'So close!'][this.misses % 3], this.kit.toWorld([0, 1.6, -1.6]));
    this.detail = `${this.pos} of ${this.tune.length} notes, ${this.misses} miss${this.misses > 1 ? 'es' : ''}`;
  }

  // ------------------------------------------------------------------ per frame: the tune being shown, glows, lanterns
  tick(dt) {
    if (this.demoOn && this.state === 'play' && this.turnTime >= this.demoAt) {
      if (this.demoI === 0) this.game.fx?.say?.('Listen...', this.kit.toWorld([0, 2.0, this.L.frames[0].z + 0.3]));
      const b = this.bells[this.tune[this.demoI++]];
      this._ring(b, 0.6); b.glow = 1;
      // the bell gives a little swing as it rings
      const v = new V3(0, 0, -0.25).applyQuaternion(this.kit.quatWorld([0, 0, 0]));
      b.thing.body.applyImpulse({ x: v.x * b.mass, y: 0, z: v.z * b.mass }, true);
      this.demoAt += DEMO_GAP;
      if (this.demoI >= this.tune.length) {
        this.demoOn = false;
        this.later(0.9, () => { if (this.state === 'play' && !this.done) this.game.fx?.say?.('Your turn!', this.kit.toWorld([0, 2.0, this.L.frames[0].z + 0.3])); });
      }
    }
    this._glows(dt);
  }
  idleTick(dt) { this._glows(dt); }
  _glows(dt) {
    const t = this.game.phys.time;
    for (const b of this.bells) {
      b.glow = Math.max(0, b.glow - dt * 1.4);
      b.hint = Math.max(0, b.hint - dt);
      const g = Math.max(b.glow, b.hint > 0 ? 0.22 + 0.15 * Math.sin(t * 9) : 0);
      b.mat.emissive.copy(this.col.glow).multiplyScalar(0.75 * g);
    }
  }
  _lights() {
    const n = this.tune.length;
    for (let j = 0; j < n; j++) this.lanterns.setColorAt(j, j < this.pos ? this.col.on : j === this.pos && this.state === 'play' ? this.col.next : this.col.off);
    if (this.lanterns.instanceColor) this.lanterns.instanceColor.needsUpdate = true;
  }
  finish() { super.finish(); this._lights(); }

  // where to throw: the middle of each bell's skirt (the part that sings)
  // (ahead > 0: where it will be, treating the bell as a swinging pendulum)
  bellWaist(b, ahead = 0) {
    const t = b.thing.body.translation(), r = b.thing.body.rotation();
    if (!ahead) return new V3(0, -b.H * 0.66, 0).applyQuaternion(new Q(r.x, r.y, r.z, r.w)).add(new V3(t.x, t.y, t.z));
    const v = b.thing.body.linvel(), pivot = b.thing.home.p.clone().add(new V3(0, b.rope, 0));
    const w = Math.sqrt(9.81 / (b.rope + 0.6 * b.H)), c = Math.cos(w * ahead), s = Math.sin(w * ahead) / w;
    const px = (t.x - pivot.x) * c + v.x * s, pz = (t.z - pivot.z) * c + v.z * s;
    const dir = new V3(px, -Math.sqrt(Math.max(0.01, b.rope * b.rope - px * px - pz * pz)), pz).normalize();
    return pivot.addScaledVector(dir, b.rope + 0.66 * b.H);
  }
  aimTargets() { return this.bells.map(b => this.bellWaist(b)); }

  // A scripted player: watches the tune, then throws at each bell in order with aim noise by skill. Sometimes (children
  // more) forgets which bell is next and throws at a neighbour, unless the reminder glow is showing. Better players lead a
  // swinging bell.
  async bot(d, skill, rnd) {
    const turn = this.turnId, P = { forget: clamp(bySkill(skill, BOT.forget), 0, 1), lead: clamp(bySkill(skill, BOT.lead), 0, 1) };
    while (this.turnId === turn && this.state === 'play' && this.left > 0 && !this.done) {
      if (this.demoOn) { await d.wait('left', 0.1); continue; }
      let bi = this.tune[this.pos];
      if (bi == null) break;
      if (!(this.bells[bi].hint > 0) && rnd() < P.forget) bi = (bi + (rnd() < 0.5 ? 1 : this.bells.length - 1)) % this.bells.length;
      const b = this.bells[bi];
      const here = this.kit.toWorld([0.18 * (this.side || 1), 1.35, this.line - 0.15]);
      const dist = here.distanceTo(this.bellWaist(b));
      const flight = 0.2 + dist * 0.07;
      // the hand reaches the release point about 0.8 s after the bell is picked (grab, wind-up), then the ball flies
      // (aim at the front of the skirt, where the ball will touch it, not at the bell's middle)
      const aim = this.bellWaist(b, (flight + 0.8) * P.lead), toward = here.clone().sub(aim).setY(0).normalize();
      await this.botThrow(d, aim.addScaledVector(toward, 0.8 * b.R + BALL_R), { time: flight, skill, rnd });
      await this.botWaitSettled(d, 4);
    }
  }
}

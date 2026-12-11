// REGATTA ROW: a little rowing rig on a landing stage: two oar handles in front of you, the oars out through gilded
// oarlocks. Beyond it, three race lanes of dark lake water with a model racing boat in each; yours is the middle one.
// Take both handles (squeeze the grips) and the caller on the drum counts you in: three beats, then GO. Pull both
// handles back toward you together on every drum beat (the catch), then slide them forward again ready for the next.
// Every good stroke surges your boat down the lane against two rival crews. First to the gold buoys wins.
// Real-life trick (crew rowing): the boat goes fastest when everyone catches the water at exactly the same moment, on
// the call, with a full, long stroke; rushing the slide forward or snatching early just checks the boat. So you row
// with the drum, not faster than it: long and together beats quick and ragged.
// Here: a stroke counts from the moment both handles start back from the front (the catch). ON THE BEAT is within
// 0.14 s of the drum, NEARLY within 0.3 s. Its push is the timing (1 / 0.7 / 0.4) x how together your hands were x how
// long the pull was; one hand alone is half a stroke. The boat glides and slows between strokes. The rivals row the
// same race every time (no luck): one quick crew, one steady one.
// Points: 1st 55, 2nd 36, 3rd 20, plus up to 44 for timing: 44 x q x q, where q is the share of the race's beats rowed
// on the beat (nearly counts half, missed or off nothing), less a tenth for every stroke off the call or on a rest.
// ACE: win with every stroke on the beat (no missed beat, nothing off the call).
// Layouts: STEADY CALL (30 strokes a minute), RISING RATE (26 climbing to 36 a minute: the sprint finish), CALLS AND
// RESTS (three strokes and a glide: on every fourth beat the drum only ticks and you hold still at the front).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import * as TD from './titan-canal-deco.js';

const STAND = 0.3;
const HX = 0.17, CATCH_Z = STAND - 0.66, FINISH_Z = STAND - 0.2;   // handles: half spacing, front and back of the slide
const GRAB_R = 0.14, SLIP_R = 0.32;
const LANE_X = [-0.5, 0, 0.5], START_Z = -1.05, D = 3.3;           // lanes, start line, race length (m)
const ON = 0.13, NEAR = 0.28, PAIR = 0.4;                         // timing windows, how far apart two hands still pair (s)
const IMP = 0.205, DRAG = 0.6;                                   // boat speed per perfect stroke (m/s), glide loss (1/s)
const COUNT = 2, CAP = 34;
const LAYOUTS = [
  { name: 'Steady Call', rate: [30, 30], rivals: [22.1, 25.5] },
  { name: 'Rising Rate', rate: [26, 36], rivals: [21.9, 24.8] },
  { name: 'Calls and Rests', rate: [36, 36], rest: 4, rivals: [23.2, 26.3] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted rowers: timing error (s), gap between the hands (s), pull length (0..1), chance to miss a beat, chance to row on a rest
const BOT = { timing: [0.21, 0.095, 0.06], sync: [0.17, 0.07, 0.025], length: [0.58, 0.82, 0.95], lapse: [0.12, 0.03, 0.004], rest: [0.45, 0.12, 0.02] };

export default class RegattaRow extends Booth {
  static info = {
    id: 'regatta', name: 'Regatta Row', icon: 'boat',
    how: 'Take both handles. Pull back together on every drum beat to race your boat.', ace: 'Win with every stroke on the beat',
    tip: 'Squeeze both grips on the oar handles, then pull back together on each drum beat.',
    items: 0, shell: { w: 2.4, d: 5.2, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };
  _buildTray() { return new THREE.Group(); }     // no tray: you row with your hands

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0], stone = p.stone ?? p.metal;
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.beats = this._beats();
    // ---- the landing stage and the rig: a low bench frame with a slide rail under each handle
    k.box(1.6, 0.08, 1.0, [0, 0.04, STAND - 0.1], p.deck, { collide: true, mat: 'wood' });
    k.box(1.2, 0.5, 0.12, [0, 0.25, CATCH_Z - 0.18], p.wood, { collide: true, mat: 'wood' });
    for (const s of [-1, 1]) {
      k.box(0.03, 0.03, FINISH_Z - CATCH_Z + 0.1, [s * HX, 0.86, (CATCH_Z + FINISH_Z) / 2], p.metal, {});
      k.box(0.04, 0.84, 0.04, [s * HX, 0.42, CATCH_Z - 0.06], p.wood, {});
      // the oarlock: a gilded post on an outrigger
      k.box(0.42, 0.03, 0.04, [s * 0.38, 0.86, CATCH_Z + 0.08], p.metal, {});
      k.cyl(0.02, 0.025, 0.12, [s * 0.58, 0.92, CATCH_Z + 0.08], p.gold, { seg: 8 });
    }
    // ---- the lake: three lanes between rope lines of little floats, gold buoys at the finish
    const z0 = START_Z + 0.25, z1 = START_Z - D - 0.4, mz = (z0 + z1) / 2;
    k.box(1.7, 0.4, z0 - z1, [0, 0.2, mz], stone, { collide: true, mat: 'stone' });
    k.box(1.62, 0.01, z0 - z1 - 0.08, [0, 0.405, mz], p.blue, { shade: 0, ground: false });
    for (const x of [-0.25, 0.25]) for (let z = z0 - 0.15; z > z1 + 0.05; z -= 0.18) k.sphere(0.014, [x, 0.41, z], (Math.round((z0 - z) / 0.18) % 4) ? p.white : p.red, { seg: 6, ground: false });
    for (const x of [-0.75, -0.25, 0.25, 0.75]) {
      k.sphere(0.035, [x, 0.42, START_Z - D], p.gold, { seg: 10, ground: false });
      k.cyl(0.006, 0.006, 0.16, [x, 0.5, START_Z - D], p.gold, { seg: 5 });
    }
    k.box(1.5, 0.006, 0.012, [0, 0.43, START_Z - D], p.gold, { ground: false });
    k.box(1.5, 0.006, 0.012, [0, 0.43, START_Z], p.white, { ground: false });
    // striped mooring poles and a palazzo front across the far end
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const z = START_Z - 0.4 - i * 0.95;
      for (let j = 0; j < 5; j++) k.cyl(0.02, 0.02, 0.12, [s * 0.92, 0.46 + j * 0.12, z], j % 2 ? p.white : p.trim, { seg: 8 });
      k.sphere(0.03, [s * 0.92, 1.08, z], p.gold, { seg: 8 });
    }
    k.box(2.2, 1.4, 0.2, [0, 0.7, z1 - 0.25], p.wall, {});
    for (let i = 0; i < 5; i++) {
      k.box(0.2, 0.42, 0.02, [-0.8 + i * 0.4, 0.95, z1 - 0.14], p.dark, {});
      k.torus(0.1, 0.02, [-0.8 + i * 0.4, 1.16, z1 - 0.14], p.cream, { arc: Math.PI, seg: 10 });
    }
    k.box(2.3, 0.08, 0.3, [0, 1.44, z1 - 0.25], p.trim, {});
    this._decor(z0, z1);
    // ---- the caller's drum, on your left, with its lantern
    const dx = -0.72, dz = STAND - 0.75;
    k.cyl(0.14, 0.12, 0.3, [dx, 0.62, dz], p.cloth1, { seg: 16 });
    k.cyl(0.145, 0.145, 0.015, [dx, 0.78, dz], p.cream, { seg: 18 });
    k.torus(0.145, 0.012, [dx, 0.78, dz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18 });
    for (let j = 0; j < 3; j++) { const a = j * 2.1; k.cyl(0.012, 0.014, 0.48, [dx + Math.cos(a) * 0.1, 0.24, dz + Math.sin(a) * 0.1], p.wood, { seg: 6 }); }
    k.cyl(0.02, 0.025, 1.3, [dx - 0.2, 0.65, dz - 0.05], p.post, { seg: 8 });
    this.lampMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), this.lampMat);
    this.lamp.position.set(dx - 0.2, 1.36, dz - 0.05);
    this.root.add(this.lamp);
    this.beater = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.008, 0.008, 0.26, 6), color: p.wood, pos: [0, 0.13, 0] },
      { geom: new THREE.SphereGeometry(0.03, 10, 8), color: p.cream, pos: [0, 0.26, 0] },
    ]), this.game.material(0, 'vertex'));
    this.beater.position.set(dx + 0.12, 0.8, dz + 0.1);
    this.root.add(this.beater);
    // ---- moving parts: handles, oars, the three boats
    const vm = this.game.material(0, 'vertex');
    this.handles = [-1, 1].map(s => {
      const m = new THREE.Mesh(merged([
        { geom: new THREE.CylinderGeometry(0.02, 0.02, 0.13, 10), color: p.cloth1, rot: [0, 0, Math.PI / 2] },
        { geom: new THREE.SphereGeometry(0.024, 8, 6), color: p.gold, pos: [s * 0.07, 0, 0] },
        // round six: gilt ferrules and a leather wrap where your hand goes
        { geom: new THREE.CylinderGeometry(0.023, 0.023, 0.008, 10), color: p.gold, pos: [-s * 0.062, 0, 0], rot: [0, 0, Math.PI / 2] },
        { geom: new THREE.CylinderGeometry(0.0215, 0.0215, 0.006, 10), color: p.wood, pos: [-0.02, 0, 0], rot: [0, 0, Math.PI / 2] },
        { geom: new THREE.CylinderGeometry(0.0215, 0.0215, 0.006, 10), color: p.wood, pos: [0.02, 0, 0], rot: [0, 0, Math.PI / 2] },
      ]), vm);
      this.root.add(m);
      const oar = new THREE.Mesh(merged([
        { geom: new THREE.CylinderGeometry(0.012, 0.014, 1, 8), color: p.wood, pos: [0, 0.5, 0] },
        { geom: new THREE.BoxGeometry(0.06, 0.18, 0.012), color: p.gold, pos: [0, 0.95, 0] },
        // round six: a leather collar at the oarlock, a velvet stripe and a rounded tip on the blade
        { geom: new THREE.CylinderGeometry(0.018, 0.018, 0.06, 8), color: p.cream, pos: [0, 0.42, 0] },
        { geom: new THREE.BoxGeometry(0.062, 0.03, 0.014), color: p.cloth1, pos: [0, 0.92, 0] },
        { geom: new THREE.CylinderGeometry(0.03, 0.03, 0.012, 12), color: p.gold, pos: [0, 1.04, 0], rot: [Math.PI / 2, 0, 0] },
      ]), vm);
      this.root.add(oar);
      return { s, m, oar, z: CATCH_Z, hand: null };
    });
    this.boats = LANE_X.map((x, i) => {
      const mine = i === 1, col = mine ? p.gold : [p.blue, p.teal][i ? 1 : 0];
      const parts = [
        { geom: new THREE.SphereGeometry(1, 14, 8), color: p.dark, scale: [0.032, 0.02, 0.2] },
        { geom: new THREE.BoxGeometry(0.03, 0.006, 0.3), color: col, pos: [0, 0.014, 0] },
        // round six: a gilt prow, the cox at the stern in a velvet cap, a pennant on a little staff at the bow
        { geom: new THREE.ConeGeometry(0.008, 0.04, 6), color: p.gold, pos: [0, 0.02, -0.2], rot: [-Math.PI / 2, 0, 0] },
        { geom: new THREE.CylinderGeometry(0.008, 0.009, 0.028, 6), color: p.cloth1, pos: [0, 0.03, 0.16] },
        { geom: new THREE.SphereGeometry(0.008, 6, 5), color: p.cream, pos: [0, 0.05, 0.16] },
        { geom: new THREE.CylinderGeometry(0.0085, 0.0085, 0.005, 8), color: p.cloth1, pos: [0, 0.057, 0.16] },
        { geom: new THREE.CylinderGeometry(0.0015, 0.0015, 0.06, 4), color: p.gold, pos: [0, 0.04, -0.17] },
        { geom: new THREE.BoxGeometry(0.002, 0.016, 0.026), color: col, pos: [0, 0.062, -0.157] },
      ];
      for (let r = 0; r < 4; r++) {
        parts.push({ geom: new THREE.CylinderGeometry(0.007, 0.008, 0.03, 6), color: p.white, pos: [0, 0.03, -0.1 + r * 0.065] });
        parts.push({ geom: new THREE.SphereGeometry(0.008, 6, 5), color: col, pos: [0, 0.05, -0.1 + r * 0.065] });
        parts.push({ geom: new THREE.BoxGeometry(0.2, 0.004, 0.006), color: p.wood, pos: [0, 0.028, -0.1 + r * 0.065] });
      }
      const m = new THREE.Mesh(merged(parts), vm);
      m.position.set(x, 0.41, START_Z - 0.2);
      this.root.add(m);
      return { m, x, z: 0 };
    });
  }

  // ---- round six: a Venetian regatta course. A pediment gate with a mask frames the lake from the landing stage; a
  // gilt finish arch with Saturn stands past the gold buoys; palazzi and Saturn close the far end; lanterns on the
  // mooring poles, Istrian coping on the lake walls, lantern glints between the lanes, a dressed drum. Static, no colliders.
  _decor(z0, z1) {
    const k = this.kit, p = this.pal, T = TD.tones(p);
    TD.gate(k, p, { w: 2.1, z: -0.78, h: 2.25, style: 'pediment', crest: 'mask', r: 0.065, seed: 21 });
    TD.gate(k, p, { w: 1.9, z: START_Z - D - 0.28, h: 1.95, style: 'arch', crest: 'saturn', r: 0.055, seed: 22, lanterns: false });
    TD.palazzi(k, p, { x0: -1.75, x1: 1.75, z: z1 - 0.37, h: [1.9, 2.9], seed: 23, lit: 0.45 });
    TD.saturnSky(k, p, [0.8, 3.7, z1 - 1.2], 0.42);
    // Istrian coping and gilt trim along both lake walls and the near end
    const L = z0 - z1, mz = (z0 + z1) / 2;
    for (const s of [-1, 1]) {
      k.box(0.06, 0.03, L, [s * 0.86, 0.415, mz], T.istria, { ground: false });
      for (let i = 0; i < 9; i++) k.box(0.012, 0.32, 0.012, [s * 0.851, 0.2, z0 - 0.2 - i * L / 9], TD.tint(T.stone, i), {});
    }
    TD.giltTrim(k, p, -0.82, 0.82, 0.26, z0 + 0.004, { step: 0.27, h: 0.08 });
    // the rig's front panel: velvet with gilt, the bench gets a cushion
    TD.giltTrim(k, p, -0.58, 0.58, 0.38, CATCH_Z - 0.12 + 0.002, { step: 0.29, h: 0.1 });
    // lanterns on the mooring poles
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = START_Z - 0.4 - i * 0.95; if (i % 2 === 0) TD.lantern(k, p, [s * 0.92, 1.2, z], 0.75); }
    // lantern light glinting between the lanes
    for (let i = 0; i < 10; i++) {
      const x = [-0.62, -0.37, -0.13, 0.13, 0.37, 0.62][i % 6], z = z0 - 0.4 - ((i * 0.37) % 1) * (L - 0.7);
      k.box(0.07 + (i % 3) * 0.03, 0.002, 0.01, [x, 0.411, z], TD.C(p.bulb).multiplyScalar(0.5), { glow: true, ground: false });
    }
    // the caller's drum: gilt rims, zigzag ropes and a Saturn badge on the front
    const dx = -0.72, dz = STAND - 0.75;
    k.torus(0.123, 0.01, [dx, 0.475, dz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18 });
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, a2 = (i + 0.5) / 8 * Math.PI * 2;
      const x0 = dx + Math.cos(a) * 0.137, zz0 = dz + Math.sin(a) * 0.137, x1 = dx + Math.cos(a2) * 0.127, zz1 = dz + Math.sin(a2) * 0.127;
      k.box(0.004, 0.32, 0.004, [(x0 + x1) / 2, 0.625, (zz0 + zz1) / 2], p.cream, { rot: [0, -(a + a2) / 2, (i % 2 ? 0.3 : -0.3)], ground: false });
    }
    TD.saturn(k, p, [dx, 0.62, dz + 0.13], 0.06, { glow: false });
  }

  // the race's drum beats: [{ t (s after GO), rest }]
  _beats() {
    const L = this.L, out = [];
    let t = 0;
    for (let i = 0; t < CAP + 2; i++) {
      const f = clamp(t / 26, 0, 1), rate = L.rate[0] + (L.rate[1] - L.rate[0]) * f;
      out.push({ t, rest: !!(L.rest && i % L.rest === L.rest - 1) });
      t += 60 / rate;
    }
    return out;
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.go = -1; this.countAt = -1; this.ended = false; this.raceEnd = -1;
    this.pos = 0; this.vel = 0; this.nextBeat = 0; this.nextClick = -COUNT; this.place = 0;
    this.onBeat = 0; this.nearBeat = 0; this.offs = 0; this.missed = 0; this.restRows = 0; this.strokes = 0;
    this.hy = 0.98 + (this.fitY || 0);
    for (const b of this.beats) { b.res = null; }
    for (const h of this.handles) { h.z = CATCH_Z; h.hand = null; h.st = 'recover'; h.minU = 1; h.lowT = 0; h.done = null; }
    this.pend = [];
    this.flash = 0;
    this.detail = '';
    this._draw();
  }
  busy() { return this.state === 'play' && !this.cleared; }
  get race() { return this.go < 0 ? -Infinity : this.turnTime - this.go; }
  rivalAt(i, t) { const T = this.L.rivals[i]; return t <= 0 ? 0 : Math.min(D, D * (t / T) - 0.012 * Math.sin(t * 3.1 + i)); }

  // ------------------------------------------------------------------ per frame
  tick(dt) {
    const hands = this.game.input.hands;
    // take and hold the handles
    for (const H of this.handles) {
      const at = new V3(H.s * HX, this.hy, H.z);
      if (H.hand) {
        const hp = H.hand.holdPoint().applyMatrix4(this.inv);
        if (!H.hand.gripOn || hp.distanceTo(at) > SLIP_R) { H.hand = null; continue; }
        H.z = clamp(hp.z, CATCH_Z, FINISH_Z);
      } else if (this.state === 'play' && !this.ended) {
        for (const h of hands) if (h.connected && h.down('grip') && !this.handles.some(o => o.hand === h) && h.holdPoint().applyMatrix4(this.inv).distanceTo(at) < GRAB_R) { H.hand = h; H.st = 'recover'; H.minU = 1; h.pulse(0.3, 25); }
      }
    }
    if (this.state === 'play' && !this.ended) {
      if (this.countAt < 0 && this.handles.every(H => H.hand)) {
        this.countAt = this.turnTime; this.go = this.turnTime + COUNT * 60 / this.L.rate[0];
        this.game.fx?.say?.('Ready...', this.kit.toWorld([0, 1.4, START_Z]));
      }
      this._strokes();
      this._clock();
      this.vel *= Math.exp(-DRAG * dt);
      this.pos = Math.min(D, this.pos + this.vel * dt);
      const r = this.race;
      if (r > 0 && this.raceEnd < 0 && this.pos >= D) this._finish(r);
      else if (r > CAP && this.raceEnd < 0) this._finish(null);
    }
    this._draw(dt);
  }
  idleTick(dt) { this._draw(dt); }

  // each handle: back from the front is a drive; reaching the back ends it
  _strokes() {
    const t = this.turnTime, span = FINISH_Z - CATCH_Z;
    for (const H of this.handles) {
      const u = H.hand ? (H.z - CATCH_Z) / span : 0;
      if (H.st === 'recover') {
        // the catch is the last moment the handle wasn't moving back; a drive is a steady pull from there
        if (u <= (H.prevU ?? u) + 0.0015) { H.lowT = t; H.minU = u; }
        if (u > H.minU + 0.07) { H.st = 'drive'; H.catchT = H.lowT; H.startU = H.minU; H.maxU = u; }
      } else if (H.st === 'drive') {
        H.maxU = Math.max(H.maxU, u);
        // the drive ends at the back of the slide, or where the hand turns round (a short pull counts, weakly)
        if (u > 0.95 || (u < H.maxU - 0.04 && H.maxU - H.startU > 0.25)) { H.st = 'back'; H.done = { t: H.catchT, len: H.maxU - H.startU }; this.pend.push(H); }
        else if (u < H.maxU - 0.04) { H.st = 'recover'; H.minU = u; }
      } else if (H.st === 'back') {
        H.maxU = Math.max(H.maxU, u);
        if (u < H.maxU - 0.1) { H.st = 'recover'; H.minU = u; }
      }
      H.prevU = u;
    }
    // pair the two hands' drives into one stroke (or a lone hand's after a moment)
    if (this.pend.length === 2) {
      const [a, b] = this.pend;
      if (Math.abs(a.done.t - b.done.t) <= PAIR) { this._stroke([a.done, b.done]); this.pend = []; }
      else { this._stroke([a.done]); this.pend = [b]; }
    } else if (this.pend.length === 1 && t - this.pend[0].done.t > PAIR + 0.5) { this._stroke([this.pend[0].done]); this.pend = []; }
  }

  _stroke(ds) {
    if (this.go < 0 || this.raceEnd >= 0) return;
    const ct = ds.reduce((s, d) => s + d.t, 0) / ds.length - this.go;
    if (ct < -0.6) return;          // pulling during the count-in: just practice
    let best = null, bd = Infinity;
    for (const b of this.beats) { const e = Math.abs(b.t - ct); if (!b.res && e < bd) { bd = e; best = b; } }
    let res = 'off';
    if (best && bd <= NEAR) { res = best.rest ? 'rest' : bd <= ON ? 'on' : 'near'; best.res = res; }
    const timing = { on: 1, near: 0.7, off: 0.4, rest: 0.4 }[res];
    const sync = ds.length === 2 ? clamp(1 - Math.max(0, Math.abs(ds[0].t - ds[1].t) - 0.08) / 0.5, 0.5, 1) : 0.5;
    const len = clamp((Math.min(...ds.map(d => d.len)) - 0.1) / 0.62, 0.25, 1);
    this.vel += IMP * timing * sync * len;
    this.strokes++;
    if (res === 'on') this.onBeat++; else if (res === 'near') this.nearBeat++; else if (res === 'rest') this.restRows++; else this.offs++;
    const at = this.kit.toWorld([0, 1.25, STAND - 0.7]);
    const label = { on: 'on the beat!', near: 'nearly', off: 'off the call', rest: 'glide on the rest!' }[res];
    this.game.fx?.popup?.(label, at, this.player, { color: res === 'on' ? '#ffd54f' : '#ffffff', size: 0.07, life: 0.6, rise: 0.1, quiet: true });
    for (const H of this.handles) H.hand?.pulse(res === 'on' ? 0.5 : 0.25, 35);
    this.log.push({ ev: 'stroke', ct: +ct.toFixed(2), res, sync: +sync.toFixed(2), len: +len.toFixed(2), t: +this.turnTime.toFixed(2) });
  }

  // the drum: count-in ticks, a beat on every call, missed beats
  _clock() {
    if (this.go < 0) return;
    const r = this.race;
    while (this.nextClick < 0 && r >= this.nextClick * 60 / this.L.rate[0]) {
      this.nextClick++;
      this.game.audio?.play('tick', { pos: this.lamp.position.clone().applyMatrix4(this.root.matrixWorld), strength: 0.7 });
      this.flash = 0.6;
      if (this.nextClick === 0) this.game.fx?.say?.('Row!', this.kit.toWorld([0, 1.4, START_Z]));
    }
    while (this.nextBeat < this.beats.length && this.beats[this.nextBeat].t <= r && this.raceEnd < 0) {
      const b = this.beats[this.nextBeat++];
      this.game.audio?.play(b.rest ? 'tick' : 'thunk', { pos: this.lamp.position.clone().applyMatrix4(this.root.matrixWorld), strength: b.rest ? 0.3 : 0.9 });
      this.flash = b.rest ? 0.3 : 1;
    }
    for (const b of this.beats) if (!b.res && !b.rest && r > b.t + 1.4 && (this.raceEnd < 0 || b.t < this.raceEnd)) { b.res = 'miss'; this.missed++; }
  }

  _finish(time) {
    this.raceEnd = time ?? CAP;
    const r = this.raceEnd;
    const ahead = this.L.rivals.filter(T => T < r).length;
    this.place = time == null ? 3 : 1 + ahead;
    const due = this.beats.filter(b => !b.rest && b.t <= r + 0.05);
    const q = due.reduce((s, b) => s + (b.res === 'on' ? 1 : b.res === 'near' ? 0.5 : 0), 0) / Math.max(1, due.length);
    const pen = Math.max(0, 1 - 0.1 * (this.offs + this.restRows));
    const pts = Math.min(99, Math.round([55, 36, 20][this.place - 1] + 44 * q * q * pen));
    const at = this.kit.toWorld([0, 1.3, START_Z - D * 0.5]);
    const clean = this.place === 1 && due.every(b => b.res === 'on') && !this.offs && !this.restRows;
    this.detail = `${['1st', '2nd', '3rd'][this.place - 1]}${time != null ? ' in ' + time.toFixed(1) + ' s' : ''}, ${this.onBeat} of ${due.length} strokes on the beat`;
    this.game.audio?.play(this.place === 1 ? 'cheer' : 'bell', { pos: at });
    if (clean) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.detail = 'Won, every stroke on the beat! ' + this.detail; }
    else this.award(pts, ['first!', 'second', 'third'][this.place - 1], at);
    this.ended = true;
    this.later(1.2, () => this.clear());
  }

  // ------------------------------------------------------------------ drawing
  _draw(dt = 0) {
    for (const H of this.handles) {
      const hp = new V3(H.s * HX, this.hy ?? 0.98, H.z), lock = new V3(H.s * 0.58, 0.97, CATCH_Z + 0.08);
      H.m.position.copy(hp);
      const dir = lock.clone().sub(hp).normalize();
      H.oar.position.copy(hp);
      H.oar.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir);
      H.oar.scale.set(1, 1.15, 1);
    }
    const r = Number.isFinite(this.race) ? Math.max(0, this.race) : 0;
    const zs = [this.rivalAt(0, r), this.pos || 0, this.rivalAt(1, r)];
    this.boats.forEach((b, i) => { b.m.position.z = START_Z - 0.2 - zs[i]; b.m.position.y = 0.41 + 0.004 * Math.sin((this.turnTime || 0) * 2 + i); });
    this.flash = Math.max(0, (this.flash || 0) - dt * 3);
    this.lampMat.color.set(this.pal.bulb).lerp(new THREE.Color(0xffffff), this.flash * 0.7);
    this.lamp.scale.setScalar(1 + 0.35 * this.flash);
    this.beater.rotation.z = 0.9 - 0.9 * this.flash;
  }
  finish() { for (const H of this.handles) H.hand = null; super.finish(); }
  aimTargets() { return this.handles.map(H => this.kit.toWorld([H.s * HX, this.hy ?? 0.98, H.z])); }

  // ------------------------------------------------------------------ a scripted rower
  // Takes both handles, then for every drum beat drives both back (a timing error, a small gap between the hands, a
  // pull length by skill) and slides forward again; holds still on rests (mostly).
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), S = {}; for (const key in BOT) S[key] = clamp(bySkill(skill, BOT[key]), 0, 1);
    const q = this.kit.quatWorld([0, 0, 0]);
    const place = (side, z) => this.kit.toWorld([side === 'left' ? -HX : HX, this.hy, z]).sub(d.hand(side).holdOffset.clone().applyQuaternion(q));
    await Promise.all(['left', 'right'].map(s => d.move(s, place(s, CATCH_Z + 0.03), 0.5, q)));
    await Promise.all(['left', 'right'].map(s => d.set(s, 'grip', 1)));
    const DRIVE = 0.62, BACK = 0.7, span = FINISH_Z - CATCH_Z;
    const plan = this.beats.map(b => {
      const row = b.rest ? rnd() < S.rest : rnd() >= S.lapse;
      const len = clamp(S.length + 0.08 * g(), 0.4, 1), gap = S.sync * g(), e = S.timing * g();
      return { row, t: b.t + e, gap, len };
    });
    const run = side => d.custom(side, (h, t) => {
      if (!alive()) return true;
      const r = this.race;
      let u = 0.02;
      if (Number.isFinite(r)) for (const P of plan) {
        const t0 = P.t + (side === 'left' ? P.gap / 2 : -P.gap / 2);
        if (!P.row || r < t0 || r > t0 + DRIVE + BACK) continue;
        const a = r - t0;
        u = a < DRIVE ? 0.02 + P.len * (1 - Math.cos(Math.PI * a / DRIVE)) / 2 : 0.02 + P.len * (1 + Math.cos(Math.PI * (a - DRIVE) / BACK)) / 2;
      }
      h.pos.copy(place(side, CATCH_Z + u * span)); h.quat.copy(q); h.aimPos.copy(h.pos); h.aimQuat.copy(q);
      h.grip = 1;
      return false;
    });
    await Promise.all([run('left'), run('right')]);
  }
}

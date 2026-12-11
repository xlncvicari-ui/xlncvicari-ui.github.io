// CARNEVALE CROSSBOW: a little gilded carnival crossbow and suction-tipped bolts. Hold it by the grip (squeeze the grip
// button). Cock it: reach over with your other hand, take the string and pull it back until it clicks into the latch,
// and a bolt drops in from the magazine on top. One-handed: pump the grip (let go and squeeze again quickly) or press the
// thumb lever (A / X on the crossbow hand) and the little crank winds it. Do none of that and it winds itself after
// 1.8 s, so a small child can just keep pulling the trigger. Aim down the sight (a notch at the back, a bead at the
// front) and pull the trigger: THWACK, the bolt flies flat and fast and its suction cup sticks to what it hits.
// Targets: carnival masks on poles (our own design: a moth-winged half mask with a jewel on the brow and two plumes)
// that turn and sway, a brass bell that swings and rings, painted wheels that turn with medallions on their rims.
// Real-life trick: a crossbow's sight is set ("zeroed") for one distance, here about four metres; aim straight at the
// target, squeeze the trigger slowly instead of jerking it, and for a turning or passing target fire a moment early so
// it turns or sails into the bolt. A mask that has turned edge-on throws the bolt off.
// Here: the bolt leaves at 30 m/s and really flies (gravity and a little air drag); hits are judged along the bolt's
// path every physics step, so a fast bolt never skips through a thin mask. A bolt sticks only when it meets a face
// square enough; from behind or glancing it bounces off.
// Points (6 bolts): a mask 14 (again 4), the gold mask 14 (again 4), the bell 16 (again 5), a wheel's medallion 16,
// its hub 12, anywhere else on a wheel 5, the gondola's bow mask 16. Capped at 99.
// ACE: a bolt in an EYE of the golden mask (a hole about 4 cm across).
// Layouts: MASK WALL (four masks turning and swaying in front of a palazzo wall, the bell under an arch, the gold mask
// swaying high in the middle); SPINNING WHEELS (two wheels turning opposite ways, the bell above, the gold mask turning
// on a post between them: its eyes face you only half the time); GONDOLA PASS (a gondola sails slowly across the canal
// and back, the gondolier wearing the gold mask and a mask on the bow; masks turning on poles in front).
// Bots (tests/sim.mjs): practised shooters pull the string by hand, casual ones pump the grip or press the thumb lever,
// young kids wait for it to wind itself, so every way of cocking gets played.
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { GROUP_HELD, GROUP_ITEM } from '../core/phys.js';
import { Booth } from './base.js';
import { assist } from '../core/throw.js';
import * as TD from './titan-canal-deco.js';

const V_BOLT = 30, DRAG = 0.004, G = 9.81;                 // m/s, air drag (1/m), gravity
const BOLT_HL = 0.13, BOLT_R = 0.01, BOLT_M = 0.03;        // half length, shaft radius (collider), mass (kg)
// Held like a real pistol: the barrel points exactly along the controller's pointing ray (the line Quest draws from the
// front of the controller, the way people point). The grip pose is tipped up along the handle, so a fixed pitch from it
// (the old -0.3 rad) never quite matched. Off the headset (tests, desktop) the grip is the pointing ray.
const aimRel = (game, h, out = new Q()) => game.input.mode === 'xr' && h?.connected ? out.copy(h.quat).invert().multiply(h.aimQuat).normalize() : out.identity();
const BORE_Y = 0.064, SIGHT_Y = 0.1, MUZ_Z = -0.3;         // bolt axis and sight line heights, the front of the rail
const LOAD = new V3(0, BORE_Y, -0.16);                     // where a loaded bolt's middle sits (crossbow frame)
const TIP_X = 0.2, TIP_Z = -0.2, REST_Z = -0.2, LATCH_Z = -0.035;   // prod tips, the string at rest and on the latch
const PULL_R = 0.11, ZERO_D = 4.2;                         // grab distance for the string, the distance the sight is set for
const ZERO = Math.atan(((SIGHT_Y - BORE_Y) + G * ZERO_D * ZERO_D / (2 * V_BOLT * V_BOLT)) / ZERO_D);   // bore tipped up from the sight
const AUTO = 1.8, CRANK = 0.55, PUMP = 0.4;                // self-wind after a shot, thumb-crank time, a grip pump's window (s)
const EYE_R = 0.02;                                        // the gold mask's eye holes
const BOLTS = 6;
const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0), AZ = new V3(0, 0, 1);
const lookQ = (dir, up = AY) => {
  const z = dir.clone().normalize().negate();
  let x = new V3().crossVectors(up, z); if (x.lengthSq() < 1e-8) x = new V3(1, 0, 0); x.normalize();
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V3().crossVectors(z, x), z));
};
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const BORE_Q = new Q().setFromAxisAngle(AX, ZERO);         // sight frame -> bore direction

// Layouts. masks: x, y, z, scale, motion (spin: turns round its pole at w rad/s; sway: [amplitude rad, period s, phase]);
// bell: where it hangs; wheels: centre, radius, turn speed; gold: the golden mask; gondola: canal z, deck y, the run.
const LAYOUTS = [
  { name: 'Mask Wall', d: 5.0, wall: -4.55,
    masks: [{ x: -1.05, y: 1.22, z: -3.45, spin: 0.9 }, { x: -0.42, y: 1.62, z: -3.85, sway: [0.6, 3.4, 0] },
      { x: 0.42, y: 1.15, z: -3.55, spin: -1.1 }, { x: 1.05, y: 1.58, z: -3.85, sway: [0.7, 4.1, 1] }],
    bell: { x: 0, y: 1.08, z: -3.95 }, gold: { x: 0, y: 1.98, z: -4.25, s: 1.15, sway: [0.45, 4.6, 0.5] } },
  { name: 'Spinning Wheels', d: 5.0, wall: -4.55,
    wheels: [{ x: -0.76, y: 1.35, z: -3.95, R: 0.38, w: 0.7 }, { x: 0.76, y: 1.35, z: -3.95, R: 0.38, w: -0.95 }],
    bell: { x: 0, y: 2.12, z: -4.15 }, gold: { x: 0, y: 1.12, z: -4.2, s: 1.15, spin: 0.75 } },
  { name: 'Gondola Pass', d: 5.4, wall: -5.0,
    masks: [{ x: -0.85, y: 1.12, z: -2.9, spin: 1.0 }, { x: 0.0, y: 1.5, z: -3.15, spin: -0.8 }, { x: 0.85, y: 1.12, z: -2.9, spin: 1.2 }],
    bell: { x: 1.15, y: 1.85, z: -3.7 },
    gondola: { z: -4.35, y: 0.5, X: 2.1, run: 7.5, rest: 2.0, start: -1.2 }, gold: { s: 1.0, ride: 'gondolier' } },
];

export default class CarnevaleCrossbow extends Booth {
  static info = {
    id: 'crossbow', name: 'Carnevale Crossbow', icon: 'bow',
    how: 'Grip the crossbow, pull back the string (or pump the grip, or press A), aim down the sight, pull the trigger.', ace: 'A bolt in an eye of the golden mask',
    items: BOLTS, shell: { w: 3.4, d: 5.0 }, settleMax: 3, wrap: 1.0,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  constructor(game, slot) {
    super(game, slot);
    const d = LAYOUTS[this.variant]?.d;
    if (d && d !== this.info.shell.d) this.info = { ...this.info, shell: { ...this.info.shell, d } };
  }

  // ------------------------------------------------------------------ build
  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.tg = [];
    this.buildBackdrop();
    for (const m of L.masks || []) this.tg.push({ kind: 'mask', ...m, s: 1, pts: 14, again: 4 });
    if (L.bell) this.tg.push({ kind: 'bell', ...L.bell, pts: 16, again: 5, r: 0.085, swing: 0, swingV: 0 });
    for (const w of L.wheels || []) this.tg.push({ kind: 'wheel', ...w, a0: 0, pts: 5, again: 5 });
    if (L.gondola) this.buildGondola(L.gondola);
    this.tg.push(this.goldT = { kind: 'gold', gold: true, ...L.gold, pts: 14, again: 4 });
    for (const t of this.tg) { t.cur = { c: new V3(), q: new Q() }; t.taken = false; t.med = [false, false, false, false]; t.hub = false; }
    this.buildTargetMeshes();
    this.bolts = [];
    this.items.push(this.makeBow());
    this.bow.index = 0;
    this.loaded = false; this.strZ = REST_Z; this.pull = null; this.crank = -1; this.pump = null; this.kick = 0; this.heldT = 0; this.reloadAt = 0;
    this.onStep(dt => this.step(dt));
    this.step(0);
  }

  // a palazzo front with arches, striped poles and banners; the canal on Gondola Pass
  buildBackdrop() {
    const k = this.kit, p = this.pal, L = this.L, z = L.wall, stone = p.stone ?? p.metal;
    k.box(3.3, 2.5, 0.08, [0, 1.25, z], p.wall, { collide: true, mat: 'cloth' });
    for (let i = 0; i < 4; i++) {
      const x = -1.2 + i * 0.8;
      k.box(0.42, 0.9, 0.02, [x, 1.25, z + 0.05], p.dark, {});
      k.cyl(0.21, 0.21, 0.02, [x, 1.7, z + 0.05], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 16 });
      k.torus(0.235, 0.025, [x, 1.7, z + 0.06], p.cream, { arc: Math.PI, seg: 14, tseg: 4 });
      for (const s of [-1, 1]) k.box(0.05, 0.95, 0.04, [x + s * 0.235, 1.22, z + 0.06], p.cream, {});
    }
    k.box(3.3, 0.1, 0.14, [0, 2.2, z + 0.05], p.cream, {});
    k.stripes(3.2, 0.3, 0.012, 10, [0, 0.4, z + 0.05], [p.cloth1, p.cloth2]);
    for (const s of [-1, 1]) {
      const x = s * 1.5;
      k.cyl(0.035, 0.04, 2.6, [x, 1.3, z + 0.2], p.white, { seg: 8 });
      for (let i = 0; i < 4; i++) k.cyl(0.042, 0.042, 0.14, [x, 0.6 + i * 0.4, z + 0.2], p.cloth1, { seg: 8 });
      k.sphere(0.05, [x, 2.62, z + 0.2], p.gold, { seg: 8 });
      k.box(0.3, 0.55, 0.01, [x - s * 0.18, 2.15, z + 0.2], s > 0 ? p.cloth1 : p.purple, { ground: false });
      k.cone(0.15, 0.14, [x - s * 0.18, 1.81, z + 0.2], s > 0 ? p.cloth1 : p.purple, { rot: [0, 0, Math.PI], seg: 3, scale: [1, 1, 0.1], ground: false });
    }
    // lanterns strung across
    for (let i = 0; i <= 8; i++) { const t = i / 8, x = -1.6 + 3.2 * t, y = 2.45 - Math.sin(t * Math.PI) * 0.25; k.cyl(0.03, 0.03, 0.06, [x, y, -2.6], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 8 }); }
    if (L.gondola) {
      const C = L.gondola;
      k.box(3.3, C.y - 0.1, 0.9, [0, (C.y + 0.1) / 2, C.z], stone, { collide: true, mat: 'stone' });
      k.box(3.3, 0.012, 0.86, [0, C.y + 0.006, C.z], p.accent, { shade: 0, ground: false });
      for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) k.box(0.3, 0.004, 0.015, [-1.4 + j * 0.7 + (i % 2) * 0.3, C.y + 0.014, C.z - 0.35 + i * 0.22], p.teal, { shade: 0, ground: false });
      for (const s of [-1, 1]) { k.box(3.3, 0.05, 0.06, [0, C.y + 0.02, C.z + s * 0.47], p.cream, {}); }
    }
    // poles for the masks and stands for the wheels, the bell's little arch
    for (const m of L.masks || []) {
      k.cyl(0.018, 0.022, m.y - 0.12, [m.x, (m.y - 0.12) / 2, m.z - 0.02], p.gold, { seg: 8, collide: true, mat: 'metal' });
      k.cyl(0.07, 0.09, 0.05, [m.x, 0.125, m.z - 0.02], p.trim, { seg: 12 });
    }
    for (const w of L.wheels || []) {
      k.box(0.06, w.y, 0.06, [w.x, w.y / 2, w.z - 0.06], p.trim, { collide: true, mat: 'wood' });
      k.cyl(0.04, 0.04, 0.08, [w.x, w.y, w.z - 0.05], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 10 });
    }
    if (L.gold && !L.gold.ride) k.cyl(0.018, 0.022, L.gold.y - 0.14, [L.gold.x, (L.gold.y - 0.14) / 2, L.gold.z - 0.02], p.gold, { seg: 8 });
    if (L.bell) {
      const B = L.bell, top = B.y + 0.3;
      for (const s of [-1, 1]) k.box(0.05, top, 0.05, [B.x + s * 0.2, top / 2, B.z - 0.05], p.cream, {});
      k.torus(0.2, 0.03, [B.x, top, B.z - 0.05], p.cream, { arc: Math.PI, seg: 12, tseg: 4 });
      k.cyl(0.008, 0.008, 0.1, [B.x, top - 0.05, B.z], p.metal, { seg: 4 });
    }
    // a little curtain on the counter
    k.stripes(3.2, 0.12, 0.012, 12, [0, 0.9, -0.44], [p.gold, p.cloth1]);
    this.buildDecor();
  }

  // ---- round six: the gallery as a Venetian loggia. An arched gate with a mask over the counter, palazzi and Saturn
  // rising behind the wall, gilt capitals, rosettes and a balustrade on the wall, gilt trim on the counter, lanterns on
  // the poles. Static, no colliders. (No extra masks in the scenery: masks are the targets.)
  buildDecor() {
    const k = this.kit, p = this.pal, T = TD.tones(p), z = this.L.wall;
    TD.gate(k, p, { w: 3.1, z: -1.02, h: 2.4, style: 'arch', crest: 'saturn', r: 0.07, seed: 51 });
    TD.palazzi(k, p, { x0: -1.75, x1: 1.75, z: z - 0.08, h: [2.9, 3.7], seed: 52, lit: 0.45 });
    TD.saturnSky(k, p, [-0.7, 4.5, z - 0.8], 0.42);
    TD.giltTrim(k, p, -1.55, 1.55, 0.765, -0.442, { step: 0.31, h: 0.07 });
    // the wall: gilt capitals on its pilasters, rosettes between the arches, a balustrade on the cornice
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const x = -1.2 + i * 0.8 + s * 0.235;
      k.box(0.07, 0.04, 0.06, [x, 1.715, z + 0.07], p.gold, { ground: false });
      k.box(0.07, 0.05, 0.06, [x, 0.72, z + 0.07], T.istria, { ground: false });
    }
    for (const x of [-0.8, 0.8]) TD.saturn(k, p, [x, 1.98, z + 0.06], 0.07, { glow: false });   // none in the middle: the gold mask sways there
    for (let i = 0; i < 19; i++) k.cyl(0.014, 0.018, 0.17, [-1.6 + i * 3.2 / 18, 2.335, z + 0.05], T.istria, { seg: 6, ground: false });
    k.box(3.3, 0.035, 0.1, [0, 2.435, z + 0.05], T.istria, { ground: false });
    // lanterns on the two striped poles
    for (const s of [-1, 1]) TD.bracketLantern(k, p, s * 1.5, 1.1, z + 0.2, -s, 1.0);
  }

  buildGondola(C) {
    const p = this.pal, S = (r, w = 10) => new THREE.SphereGeometry(r, w, Math.max(6, w * 0.6 | 0));
    // the boat runs along x; the gondolier (wearing the gold mask) stands at the stern, a mask on a post at the bow
    const g = merged([
      { geom: new THREE.CylinderGeometry(0.17, 0.1, 1.5, 12), color: p.dark, pos: [0, 0.12, 0], rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.BoxGeometry(1.2, 0.04, 0.28), color: p.wood, pos: [0, 0.24, 0] },
      { geom: new THREE.CylinderGeometry(0.03, 0.08, 0.4, 8), color: p.dark, pos: [0.82, 0.3, 0], rot: [0, 0, -0.9] },
      { geom: new THREE.BoxGeometry(0.05, 0.2, 0.02), color: p.metal, pos: [0.98, 0.48, 0], rot: [0, 0, -0.25] },
      { geom: new THREE.CylinderGeometry(0.03, 0.08, 0.36, 8), color: p.dark, pos: [-0.8, 0.28, 0], rot: [0, 0, 0.9] },
      { geom: new THREE.BoxGeometry(0.3, 0.12, 0.26), color: p.cloth1, pos: [0.1, 0.32, 0] },
      // the gondolier: striped shirt, dark trousers, a boater hat, an oar
      { geom: new THREE.CylinderGeometry(0.06, 0.06, 0.38, 10), color: p.dark, pos: [-0.5, 0.45, 0] },
      { geom: new THREE.CylinderGeometry(0.075, 0.07, 0.3, 10), color: p.white, pos: [-0.5, 0.8, 0] },
      ...[0, 1, 2, 3].map(i => ({ geom: new THREE.CylinderGeometry(0.077, 0.077, 0.03, 10), color: p.red, pos: [-0.5, 0.69 + i * 0.07, 0] })),
      { geom: S(0.075), color: p.cream, pos: [-0.5, 1.03, 0] },
      { geom: new THREE.CylinderGeometry(0.11, 0.11, 0.015, 14), color: p.yellow, pos: [-0.5, 1.12, 0] },
      { geom: new THREE.CylinderGeometry(0.07, 0.075, 0.07, 14), color: p.yellow, pos: [-0.5, 1.15, 0] },
      { geom: new THREE.CylinderGeometry(0.012, 0.012, 1.3, 6), color: p.wood, pos: [-0.62, 0.55, 0.12], rot: [0.35, 0, 0.25] },
      { geom: new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), color: p.gold, pos: [0.6, 0.48, 0] },
    ]);
    this.gondolaMesh = new THREE.Mesh(g, this.game.material(0, 'vertex'));
    this.root.add(this.gondolaMesh);
    this.tg.push({ kind: 'mask', ride: 'bow', s: 1, pts: 14, again: 4 });
  }
  // where the gondola is (booth-local x) at gallery time s, and its heading (+1 / -1); out of view while resting
  gondolaAt(s) {
    const C = this.L.gondola, per = 2 * (C.run + C.rest), u = (((s - C.start) % per) + per) % per;
    if (u < C.run) return { x: -C.X + 2 * C.X * u / C.run, dir: 1 };
    if (u < C.run + C.rest) return { x: C.X + 0.5, dir: 1 };
    if (u < 2 * C.run + C.rest) return { x: C.X - 2 * C.X * (u - C.run - C.rest) / C.run, dir: -1 };
    return { x: -C.X - 0.5, dir: -1 };
  }

  // ------------------------------------------------------------------ target pictures
  maskGeo(s, gold) {
    const p = this.pal, parts = [];
    const ext = (sh, z = 0, d = 0.012) => { const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 14 }); g.translate(0, 0, z - d / 2); return g; };
    // the face: an oval with two upswept moth-wing points, eye holes cut through
    const face = new THREE.Shape();
    face.moveTo(-0.11, -0.02);
    face.bezierCurveTo(-0.13, 0.05, -0.17, 0.11, -0.2, 0.135);
    face.bezierCurveTo(-0.12, 0.12, -0.06, 0.09, 0, 0.085);
    face.bezierCurveTo(0.06, 0.09, 0.12, 0.12, 0.2, 0.135);
    face.bezierCurveTo(0.17, 0.11, 0.13, 0.05, 0.11, -0.02);
    face.bezierCurveTo(0.09, -0.075, 0.03, -0.09, 0, -0.07);
    face.bezierCurveTo(-0.03, -0.09, -0.09, -0.075, -0.11, -0.02);
    const er = gold ? EYE_R : 0.022;
    for (const sx of [-1, 1]) { const h = new THREE.Path(); h.absellipse(sx * 0.045, 0.012, er * 1.15, er, 0, Math.PI * 2, true, 0); face.holes.push(h); }
    add(ext(face), gold ? p.gold : p.white);
    function add(geom, color, pos, rot) { parts.push({ geom, color, pos, rot }); }
    // trim round the eyes, painted swirls, the jewel, the plumes, a dark backing behind the eye holes
    for (const sx of [-1, 1]) {
      add(new THREE.TorusGeometry(er * 1.12, 0.004, 4, 16), gold ? p.yellow : p.gold, [sx * 0.045, 0.012, 0.007]);
      add(new THREE.TorusGeometry(0.05, 0.0035, 4, 14, Math.PI * 0.8), gold ? p.white : p.cloth1, [sx * 0.11, 0.06, 0.007], [0, 0, sx > 0 ? 0.3 : 2.2]);
      add(new THREE.ConeGeometry(0.025, 0.2, 5), sx > 0 ? (gold ? p.white : p.cloth1) : (gold ? p.yellow : p.purple), [sx * 0.07, 0.17, -0.01], [0, 0, -sx * 0.35]);
    }
    if (!gold) add(new THREE.BoxGeometry(0.16, 0.05, 0.004), p.dark, [0, 0.012, -0.012]);
    add(new THREE.SphereGeometry(0.016, 10, 8), gold ? p.red : p.teal, [0, 0.06, 0.012]);
    add(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 5), p.gold, [0.1, -0.08, -0.004], [0, 0, 0.5]);
    const g = merged(parts);
    if (s !== 1) g.scale(s, s, s);
    return g;
  }
  buildTargetMeshes() {
    const p = this.pal, vmat = this.game.material(0, 'vertex');
    const masks = this.tg.filter(t => t.kind === 'mask');
    if (masks.length) {
      this.maskIM = new THREE.InstancedMesh(this.maskGeo(1, false), vmat, masks.length);
      this.maskIM.frustumCulled = false; this.root.add(this.maskIM);
      const cols = [p.white, p.cream, p.teal, p.pink, p.white];
      masks.forEach((t, i) => { t.im = this.maskIM; t.idx = i; this.maskIM.setColorAt(i, new THREE.Color(0xffffff).lerp(new THREE.Color(cols[i % cols.length]), 0.5)); });
    }
    const g = this.goldT;
    g.mesh = new THREE.Mesh(this.maskGeo(g.s || 1, true), vmat); this.root.add(g.mesh);
    const bell = this.tg.find(t => t.kind === 'bell');
    if (bell) {
      bell.mesh = new THREE.Mesh(merged([
        { geom: new THREE.LatheGeometry([[0.001, 0.0], [0.04, 0.0], [0.05, -0.03], [0.058, -0.1], [0.075, -0.16], [0.095, -0.2], [0.09, -0.205], [0.001, -0.2]].map(([r, y]) => new THREE.Vector2(r, y)), 18), color: p.gold },
        { geom: new THREE.TorusGeometry(0.012, 0.004, 5, 10), color: p.gold, pos: [0, 0.01, 0] },
        { geom: new THREE.SphereGeometry(0.02, 8, 6), color: p.dark, pos: [0, -0.2, 0] },
        { geom: new THREE.TorusGeometry(0.075, 0.005, 4, 18), color: p.cloth1, pos: [0, -0.15, 0], rot: [Math.PI / 2, 0, 0] },
      ]), vmat);
      this.root.add(bell.mesh);
    }
    for (const w of this.tg.filter(t => t.kind === 'wheel')) {
      const parts = [], n = 12;
      for (let i = 0; i < n; i++) {
        const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2;
        parts.push({ geom: new THREE.CylinderGeometry(w.R, w.R, 0.03, 4, 1, false, a0, a1 - a0), color: i % 2 ? p.cloth1 : p.cloth2, rot: [Math.PI / 2, 0, 0] });
      }
      parts.push({ geom: new THREE.TorusGeometry(w.R, 0.014, 5, 32), color: p.gold, pos: [0, 0, 0.012] });
      parts.push({ geom: new THREE.CylinderGeometry(0.07, 0.07, 0.04, 16), color: p.red, rot: [Math.PI / 2, 0, 0], pos: [0, 0, 0.012] });
      parts.push({ geom: new THREE.CylinderGeometry(0.03, 0.03, 0.045, 12), color: p.white, rot: [Math.PI / 2, 0, 0], pos: [0, 0, 0.014] });
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2, x = Math.cos(a) * w.R * 0.7, y = Math.sin(a) * w.R * 0.7;
        parts.push({ geom: new THREE.CylinderGeometry(0.06, 0.06, 0.036, 16), color: p.gold, rot: [Math.PI / 2, 0, 0], pos: [x, y, 0.014] });
        parts.push({ geom: new THREE.CylinderGeometry(0.035, 0.035, 0.04, 14), color: p.blue, rot: [Math.PI / 2, 0, 0], pos: [x, y, 0.016] });
      }
      w.mesh = new THREE.Mesh(merged(parts), vmat); this.root.add(w.mesh);
      // a dark cap over each medallion once it has been hit
      w.caps = [0, 1, 2, 3].map(i => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.01, 12).rotateX(Math.PI / 2), this.game.material(p.dark, 'matte'));
        const a = i * Math.PI / 2; m.position.set(Math.cos(a) * w.R * 0.7, Math.sin(a) * w.R * 0.7, 0.04); m.visible = false; w.mesh.add(m); return m;
      });
    }
  }

  // ------------------------------------------------------------------ the crossbow (crossbow frame: rail along -z)
  makeBow() {
    const p = this.pal;
    const limb = s => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new V3(s * 0.02, BORE_Y, -0.29), new V3(s * 0.12, BORE_Y, -0.3), new V3(s * TIP_X, BORE_Y, TIP_Z)), 10, 0.009, 6);
    const geo = merged([
      { geom: new THREE.BoxGeometry(0.03, 0.1, 0.04), color: p.wood, pos: [0, -0.035, 0.016], rot: [-0.28, 0, 0] },
      { geom: new THREE.BoxGeometry(0.04, 0.045, 0.44), color: p.wood, pos: [0, 0.035, -0.08] },
      { geom: new THREE.BoxGeometry(0.044, 0.008, 0.44), color: p.gold, pos: [0, 0.058, -0.08] },
      { geom: new THREE.BoxGeometry(0.036, 0.075, 0.14), color: p.wood, pos: [0, 0.01, 0.2] },
      { geom: new THREE.BoxGeometry(0.04, 0.012, 0.14), color: p.gold, pos: [0, 0.05, 0.2] },
      { geom: new THREE.BoxGeometry(0.046, 0.03, 0.03), color: p.gold, pos: [0, 0.035, -0.29] },
      { geom: limb(1), color: p.gold }, { geom: limb(-1), color: p.gold },
      ...[-1, 1].map(s => ({ geom: new THREE.SphereGeometry(0.012, 8, 6), color: p.gold, pos: [s * TIP_X, BORE_Y, TIP_Z] })),
      { geom: new THREE.CylinderGeometry(0.009, 0.009, 0.05, 8), color: p.gold, pos: [0, BORE_Y - 0.004, LATCH_Z], rot: [0, 0, Math.PI / 2] },
      // sights: a notch at the back, a bead on a post at the front
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.006, 0.04, 0.008), color: p.gold, pos: [s * 0.008, SIGHT_Y - 0.015, 0.04] })),
      { geom: new THREE.BoxGeometry(0.005, 0.04, 0.006), color: p.gold, pos: [0, SIGHT_Y - 0.02, -0.285] },
      { geom: new THREE.SphereGeometry(0.0055, 8, 6), color: p.red, pos: [0, SIGHT_Y, -0.285] },
      // the magazine on top (bolts drop from it), the trigger and guard, the crank on the side
      { geom: new THREE.BoxGeometry(0.03, 0.04, 0.1), color: p.cloth1, pos: [0.0, 0.1, -0.1] },
      { geom: new THREE.BoxGeometry(0.034, 0.006, 0.104), color: p.gold, pos: [0.0, 0.122, -0.1] },
      { geom: new THREE.TorusGeometry(0.02, 0.004, 4, 12, Math.PI), color: p.gold, pos: [0, -0.003, -0.03], rot: [0, Math.PI / 2, Math.PI] },
      { geom: new THREE.BoxGeometry(0.008, 0.026, 0.01), color: p.dark, pos: [0, 0.0, -0.032], rot: [0.3, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.018, 0.018, 0.01, 12), color: p.gold, pos: [0.026, 0.035, 0.02], rot: [0, 0, Math.PI / 2] },
      // round six (visual only): gilt scrolls on both sides of the stock, a velvet cheek pad, a gold butt plate, a Saturn
      // badge on the prod and studs along the rail
      ...[-1, 1].flatMap(s => [0.14, 0.2, 0.26].map((z, i) => ({ geom: new THREE.TorusGeometry(0.014, 0.0025, 4, 12, Math.PI * 1.5), color: p.gold, pos: [s * 0.0185, 0.01, z], rot: [0, s * Math.PI / 2, i * 1.3] }))),
      { geom: new THREE.BoxGeometry(0.042, 0.03, 0.08), color: p.cloth1, pos: [0, 0.058, 0.2] },
      { geom: new THREE.BoxGeometry(0.04, 0.08, 0.008), color: p.gold, pos: [0, 0.01, 0.272] },
      { geom: new THREE.CylinderGeometry(0.014, 0.014, 0.006, 12), color: p.gold, pos: [0, 0.035, -0.306], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.021, 0.0025, 3, 14), color: p.gold, pos: [0, 0.035, -0.308], rot: [0.3, 0, -0.35] },
      ...[0, 1, 2, 3].flatMap(i => [-1, 1].map(s => ({ geom: new THREE.SphereGeometry(0.004, 6, 4), color: p.gold, pos: [s * 0.0205, 0.045, -0.24 + i * 0.09] }))),
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, 0.5], [
      { type: 'box', hx: 0.018, hy: 0.05, hz: 0.022, pos: new V3(0, -0.035, 0.016) },
      { type: 'box', hx: 0.02, hy: 0.025, hz: 0.24, pos: new V3(0, 0.035, -0.04) },
    ], { mat: 'wood', mass: 0.6 });
    const bow = this.item(t, { kind: 'crossbow', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.12 });
    // the string (two pieces from the prod tips to its middle), the bolt sitting on the rail, the crank handle
    const sg = new THREE.CylinderGeometry(0.0022, 0.0022, 1, 5); sg.translate(0, 0.5, 0);
    const sm = this.game.material(p.cream, 'matte');
    this.string = [new THREE.Mesh(sg, sm), new THREE.Mesh(sg, sm)];
    for (const s of this.string) t.mesh.add(s);
    this.railBolt = new THREE.Mesh(this.boltGeo(), this.game.material(0, 'vertex'));
    this.railBolt.position.copy(LOAD); this.railBolt.quaternion.copy(BORE_Q); t.mesh.add(this.railBolt);   // lies along the bore it leaves on
    this.crankMesh = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.05, 0.008).translate(0, 0.022, 0), this.game.material(p.gold, 'metal'));
    this.crankMesh.position.set(0.033, 0.035, 0.02); t.mesh.add(this.crankMesh);
    // bolts left, standing in the magazine
    this.magIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.004, 0.004, 0.03, 5), this.game.material(p.red, 'gloss'), BOLTS);
    const m = new THREE.Matrix4();
    for (let i = 0; i < BOLTS; i++) this.magIM.setMatrixAt(i, m.makeTranslation(0, 0.135, -0.135 + i * 0.014));
    this.magIM.frustumCulled = false; t.mesh.add(this.magIM);
    this.bow = bow;
    return bow;
  }
  boltGeo() {
    const p = this.pal, L = BOLT_HL * 2;
    return merged([
      { geom: new THREE.CylinderGeometry(0.0045, 0.0045, L - 0.03, 8), color: p.white, rot: [Math.PI / 2, 0, 0], pos: [0, 0, 0.015] },
      { geom: new THREE.CylinderGeometry(0.016, 0.005, 0.02, 12), color: p.red, rot: [Math.PI / 2, 0, 0], pos: [0, 0, -BOLT_HL + 0.01] },
      ...[0, 1, 2].map(k => ({ geom: new THREE.BoxGeometry(0.0014, 0.016, 0.045), color: k ? p.gold : p.cloth1, pos: [Math.sin(k * 2.094) * 0.009, Math.cos(k * 2.094) * 0.009, BOLT_HL - 0.03], rot: [0, 0, -k * 2.094] })),
    ]);
  }
  makeItem() {
    // origin at the bolt's middle; the suction cup points down -z
    const t = this.kit.thing(this.boltGeo(), this.game.material(0, 'vertex'), [0, 1, 0], { type: 'capsule', r: BOLT_R, hh: BOLT_HL - BOLT_R, quat: new Q().setFromAxisAngle(AX, Math.PI / 2) }, { mat: 'plastic', mass: BOLT_M, ccd: true, linDamp: 0, angDamp: 0.5 });
    const b = this.item(t, { kind: 'bolt', radius: 0.02, settleTime: 0.25 });
    b.stuck = null;
    this.bolts.push(b);
    return b;
  }
  // the stand at your side: a post with a cradle for the crossbow (the bolts wait inside the post)
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal;
    k.cyl(0.025, 0.03, 0.92, [0, 0.46, 0], p.post, { seg: 8 });
    k.box(0.12, 0.03, 0.5, [0, 0.935, 0], p.trim);
    for (const z of [-0.16, 0.16]) k.box(0.1, 0.05, 0.03, [0, 0.965, z], p.gold);
    k.commit();
    return g;
  }
  slotPos(i) {
    if (i === 0) return this.tray.localToWorld(new V3(0, 1.05, 0));
    return this.tray.localToWorld(new V3(0, 0.45, 0));
  }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }
  grabbable(it, h) {
    if (it.kind === 'bolt') return false;
    if (it.state === 'held') return false;
    return super.grabbable(it, h);
  }
  pointedItem(h) {
    const g = this.bow;
    if (g.state !== 'rest') return null;
    const to = g.position.clone().sub(h.aimPos), along = to.dot(h.aimDir);
    if (along < 0 || along > 4) return null;
    return to.addScaledVector(h.aimDir, -along).length() < 0.15 ? g : null;
  }

  setup() {
    this.items.forEach((it, i) => { it.index = i; });
    this.bow.rest(this.slotPos(0), this.restQuat());
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = this.game.phys.time;
    this.loaded = false; this.strZ = REST_Z; this.pull = null; this.crank = -1; this.pump = null; this.kick = 0; this.heldT = 0;
    this.reloadAt = AUTO;                          // a fresh crossbow winds itself if nobody cocks it
    this.hits = []; this.detail = ''; this.lastShot = -9;
    for (const t of this.tg) { t.taken = false; t.med = [false, false, false, false]; t.hub = false; t.swing = 0; t.swingV = 0; t.whirl = 0; }
    for (const w of this.tg) if (w.caps) for (const c of w.caps) c.visible = false;
    for (const b of this.bolts) b.stuck = null;
    this.step(0);
  }
  galleryTime(t = this.game.phys.time) { return t - (this.t0 || 0); }

  // ------------------------------------------------------------------ where each target is (booth-local), at gallery time s
  pose(t, s, out = { c: new V3(), q: new Q() }) {
    if (t.kind === 'mask' || t.kind === 'gold') {
      let a = 0;
      if (t.spin) a = t.spin * s;
      else if (t.sway) a = t.sway[0] * Math.sin(2 * Math.PI * s / t.sway[1] + t.sway[2]);
      a += (t.whirl || 0);
      if (t.ride) {
        const C = this.L.gondola, gp = this.gondolaAt(s);
        const off = t.ride === 'bow' ? 0.6 * gp.dir : -0.5 * gp.dir;
        out.c.set(gp.x + off, C.y + (t.ride === 'bow' ? 0.78 : 1.03), C.z + (t.ride === 'bow' ? 0 : 0.085));
        out.q.setFromAxisAngle(AY, a);
      } else { out.c.set(t.x, t.y, t.z); out.q.setFromAxisAngle(AY, a); }
    } else if (t.kind === 'bell') {
      out.q.setFromAxisAngle(AX, t.swing || 0);
      out.c.set(0, -0.14, 0).applyQuaternion(out.q).add(new V3(t.x, t.y + 0.22, t.z));
    } else if (t.kind === 'wheel') {
      out.c.set(t.x, t.y, t.z); out.q.setFromAxisAngle(AZ, t.w * s);
    }
    return out;
  }
  // is a target showing its face to the player (only then can a bolt stick)
  facing(t, P) {
    const n = AZ.clone().applyQuaternion(P.q);
    if (n.z < 0.35) return false;
    if (t.ride) return Math.abs(P.c.x) < 1.35;
    return true;
  }

  // ------------------------------------------------------------------ 120 Hz: targets move, bolts fly and stick
  step(dt) {
    const s = this.galleryTime() + dt, m = new THREE.Matrix4(), one = new V3(1, 1, 1);
    for (const t of this.tg) {
      if (t.kind === 'bell') { t.swingV += (-26 * (t.swing || 0) - 1.2 * t.swingV) * dt; t.swing = (t.swing || 0) + t.swingV * dt; }
      if (t.whirl > 0) t.whirl = Math.max(0, t.whirl - dt * 7);           // a hit mask whirls round once
      this.pose(t, s, t.cur);
      if (t.im) t.im.setMatrixAt(t.idx, m.compose(t.cur.c, t.cur.q, t.ride && Math.abs(t.cur.c.x) > 1.75 ? new V3(0, 0, 0) : one));
      else if (t.mesh) {
        t.mesh.position.copy(t.cur.c); t.mesh.quaternion.copy(t.cur.q);
        if (t.kind === 'bell') { t.mesh.position.set(t.x, t.y + 0.22, t.z); }
        t.mesh.visible = !(t.ride && Math.abs(t.cur.c.x) > 1.75);
      }
    }
    if (this.maskIM) this.maskIM.instanceMatrix.needsUpdate = true;
    if (this.gondolaMesh) {
      const gp = this.gondolaAt(s), C = this.L.gondola;
      this.gondolaMesh.position.set(gp.x, C.y + 0.01 * Math.sin(s * 2), C.z);
      this.gondolaMesh.rotation.set(0, gp.dir > 0 ? 0 : Math.PI, 0.015 * Math.sin(s * 1.7));
      this.gondolaMesh.visible = Math.abs(gp.x) < 1.95;
    }
    // bolts in flight: face the way they fly, a little drag, then judge the tip's path through this step
    for (const b of this.bolts) {
      if (b.state !== 'flying' || b.stuck) continue;
      const body = b.body, lv = body.linvel(), v = new V3(lv.x, lv.y, lv.z), V = v.length();
      if (!Number.isFinite(V)) continue;
      if (V > 1.5) {
        v.multiplyScalar(Math.max(0, 1 - DRAG * V * dt));
        body.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
        if (!b.bounced) { const q = lookQ(v); body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
      }
      if (b.bounced) continue;
      const c = body.translation(), f = v.clone().normalize();
      const tipW0 = new V3(c.x, c.y, c.z).addScaledVector(f, BOLT_HL), tipW1 = tipW0.clone().addScaledVector(v, dt).add(new V3(0, -G * dt * dt, 0));
      const p0 = this.kit.toLocal(tipW0), p1 = this.kit.toLocal(tipW1), fl = f.clone().applyQuaternion(this.invQ);
      let best = null;
      for (const t of this.tg) {
        if (t.ride && Math.abs(t.cur.c.x) > 1.75) continue;
        const qi = t.cur.q.clone().invert();
        const l0 = p0.clone().sub(t.cur.c).applyQuaternion(qi), l1 = p1.clone().sub(t.cur.c).applyQuaternion(qi);
        const front = l0.z >= 0 && l1.z < 0, back = l0.z <= 0 && l1.z > 0;
        if (!front && !back) continue;
        const k = l0.z / (l0.z - l1.z), x = l0.x + (l1.x - l0.x) * k, y = l0.y + (l1.y - l0.y) * k;
        const part = this.partAt(t, x, y);
        if (!part) continue;
        if (!best || k < best.k) best = { t, k, x, y, part, front, at: p0.clone().lerp(p1, k) };
      }
      if (!best) continue;
      const nW = AZ.clone().applyQuaternion(best.t.cur.q).applyQuaternion(this.rootQ);
      const square = -f.dot(nW);
      if (!best.front || square < 0.45) this.bounce(b, v, nW, best);
      else this.stick(b, best);
    }
    this._show();
  }
  // what part of target t a point (x, y in its face's frame) is on
  partAt(t, x, y) {
    if (t.kind === 'mask' || t.kind === 'gold') {
      const s = t.s || 1, rx = 0.13 * s, ry = 0.09 * s, yy = y - 0.02 * s;
      if (t.gold) for (const sx of [-1, 1]) if (Math.hypot(x - sx * 0.045 * s, y - 0.012 * s) < EYE_R) return 'eye';
      if ((x / rx) ** 2 + (yy / ry) ** 2 <= 1) return 'face';
      return null;
    }
    if (t.kind === 'bell') return Math.hypot(x, y) < t.r ? 'bell' : null;
    if (t.kind === 'wheel') {
      const r = Math.hypot(x, y);
      if (r > t.R) return null;
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; if (Math.hypot(x - Math.cos(a) * t.R * 0.7, y - Math.sin(a) * t.R * 0.7) < 0.06) return 'med' + i; }
      if (r < 0.07) return 'hub';
      return 'wheel';
    }
    return null;
  }
  bounce(b, v, nW, hit) {
    const out = v.clone().addScaledVector(nW, -1.6 * v.dot(nW)).multiplyScalar(0.25);
    b.body.setLinvel({ x: out.x, y: out.y, z: out.z }, true);
    b.body.setAngvel({ x: 3, y: 9, z: 2 }, true);
    b.bounced = true;
    const at = this.kit.toWorld(hit.at);
    this.game.audio?.play('tick', { pos: at, strength: 0.6 });
    this.game.audio?.play('wood', { pos: at, strength: 0.4 });
    if (hit.t.kind === 'mask' || hit.t.kind === 'gold') hit.t.whirl = (hit.t.whirl || 0) + 0.4;
    this.game.fx?.say?.(hit.front ? 'Glanced off: it was turning away' : 'Bounced off the back!', at.clone().add(new V3(0, 0.25, 0)));
  }
  stick(b, hit) {
    const t = hit.t, body = b.body;
    const atL = hit.at, f = new V3(0, 0, -1).applyQuaternion(b.quaternion);
    const centreW = this.kit.toWorld(atL).addScaledVector(f, -BOLT_HL);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    body.setBodyType(2, true);
    body.setTranslation({ x: centreW.x, y: centreW.y, z: centreW.z }, true);
    b._groups(GROUP_HELD);
    const qi = t.cur.q.clone().invert(), cl = this.kit.toLocal(centreW);
    const bq = this.invQ.clone().multiply(b.quaternion.clone());
    b.stuck = { t, lp: cl.sub(t.cur.c).applyQuaternion(qi), lq: qi.clone().multiply(bq) };
    const at = this.kit.toWorld(atL), pop = at.clone().add(new V3(0, 0.28, 0.1));
    this.game.audio?.play('thunk', { pos: at, strength: 0.8 });
    for (const h of this.game.input.hands) if (h.held === this.bow) h.pulse(0.3, 30);
    this.score(t, hit.part, pop, at);
  }
  score(t, part, pop, at) {
    if (part === 'eye') {
      this.hits.push('EYE'); this.makeAce(pop);
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.game.audio?.play('cheer', { pos: at });
      t.whirl = 2 * Math.PI;
      return;
    }
    if (t.kind === 'mask' || t.kind === 'gold') {
      const first = !t.taken; t.taken = true; t.whirl = Math.PI * 2;
      this.hits.push(t.gold ? 'gold mask' : 'mask');
      this.award(first ? t.pts : t.again, t.gold ? (first ? 'gold mask' : 'again') : first ? 'mask' : 'again', pop);
      this.game.audio?.play('squeak', { pos: at, strength: 0.5 });
      this.game.fx?.burst?.('sparkle', at, t.gold ? this.pal.gold : this.pal.white, 0.6);
    } else if (t.kind === 'bell') {
      const first = !t.taken; t.taken = true; t.swingV += 5;
      this.hits.push('bell');
      this.award(first ? t.pts : t.again, 'ding!', pop);
      this.game.audio?.play('bell', { pos: at, strength: 1 });
    } else if (t.kind === 'wheel') {
      let pts = t.pts, label = 'wheel';
      if (part.startsWith('med')) { const i = +part[3]; if (!t.med[i]) { t.med[i] = true; pts = 16; label = 'medallion'; t.caps[i].visible = true; } }
      else if (part === 'hub' && !t.hub) { t.hub = true; pts = 12; label = 'hub'; }
      this.hits.push(label);
      this.award(pts, label, pop);
      this.game.audio?.play(label === 'wheel' ? 'tick' : 'ding', { pos: at, strength: 0.7 });
      if (label !== 'wheel') this.game.fx?.burst?.('sparkle', at, this.pal.gold, 0.6);
    }
  }
  // stuck bolts ride along with what they hit
  afterPhysics() {
    super.afterPhysics();
    for (const b of this.bolts) {
      if (!b.stuck || b.state === 'rest') continue;
      const t = b.stuck.t;
      b.obj.position.copy(this.kit.toWorld(b.stuck.lp.clone().applyQuaternion(t.cur.q).add(t.cur.c)));
      b.obj.quaternion.copy(this.rootQ).multiply(t.cur.q).multiply(b.stuck.lq);
      b.obj.visible = !(t.ride && Math.abs(t.cur.c.x) > 1.75);
    }
    const g = this.bow;
    if (g.state === 'held' && this.kick > 0) {
      const k = this.kick * this.kick;
      g.obj.quaternion.multiply(new Q().setFromAxisAngle(AX, 0.16 * k));
      g.obj.position.add(AZ.clone().applyQuaternion(g.obj.quaternion).multiplyScalar(0.03 * k));
    }
  }

  // ------------------------------------------------------------------ per frame: holding, cocking, firing
  // A grip let go of while holding the crossbow doesn't drop it at once: squeeze again within 0.4 s and that pump
  // winds the string. Hold off longer and it really drops (and goes back to its stand).
  releaseItem(it, h, now) {
    if (it === this.bow && this.state === 'play' && h.holdBtn === 'grip' && !this.pump) { this.pump = { h, t: this.turnTime }; return; }
    super.releaseItem(it, h, now);
  }
  // every frame, before the hands are read and again after a fresh pick-up: the barrel follows the pointing ray
  _hands(now) { this._aimHold(); super._hands(now); this._aimHold(); }
  _aimHold() { const g = this.bow; if (g?.hand && (g.state === 'held' || g.state === 'fetch')) aimRel(this.game, g.hand, g.holdQuat); }
  tick(dt) {
    const g = this.bow, h = g.hand;
    if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 6);
    if (this.pump) {
      const P = this.pump;
      if (g.hand !== P.h || g.state !== 'held') this.pump = null;
      else if (P.h.down('grip')) { this.pump = null; this.cock('pump'); }
      else if (this.turnTime - P.t > PUMP) { this.pump = null; super.releaseItem(g, P.h, this.game.input.time); }
    }
    if (g.state === 'held' && h) {
      if (h.holdBtn === 'trigger') h.holdBtn = 'grip';      // picked up with the trigger: it stays, the trigger fires
      this.heldT += dt;
      if (this.state === 'play' && this.heldT > 0.12 && h.down('trigger')) this.fire(h);
      if (this.state === 'play' && h.down('a') && !this.loaded && this.crank < 0 && !this.pull) { this.crank = 0; this.game.audio?.play('creak', { pos: g.position, strength: 0.3 }); }
    } else this.heldT = 0;
    // the thumb crank winds the string back over CRANK seconds, ticking like a ratchet
    if (this.crank >= 0) {
      const c0 = this.crank; this.crank += dt / CRANK;
      if (Math.floor(c0 * 6) !== Math.floor(this.crank * 6)) { this.game.audio?.play('tick', { pos: g.position, strength: 0.25 }); g.hand?.pulse(0.12, 10); }
      if (this.crank >= 1) { this.crank = -1; this.cock('thumb'); }
    }
    // pulling the string back with the other hand
    if (g.state === 'held' && h && this.state === 'play' && !this.loaded) {
      const q = g.to.q, back = AZ.clone().applyQuaternion(q);
      const strW = z => new V3(0, BORE_Y, z).applyQuaternion(q).add(g.to.p);
      if (!this.pull) {
        for (const o of this.game.input.hands) {
          if (o === h || o.held || !o.connected) continue;
          const btn = o.down('grip') ? 'grip' : o.down('trigger') ? 'trigger' : null;
          if (btn && o.holdPoint().distanceTo(strW(this.strZ)) < PULL_R) {
            this.pull = { hand: o, btn, start: o.holdPoint().sub(strW(REST_Z)).dot(back) - (this.strZ - REST_Z), z: this.strZ };
            o.pulse(0.3, 15); this.game.audio?.play('pick', { pos: strW(this.strZ) });
          }
        }
      }
      if (this.pull) {
        const o = this.pull.hand;
        const z = clamp(REST_Z + o.holdPoint().sub(strW(REST_Z)).dot(back) - this.pull.start, REST_Z, LATCH_Z);
        if (Math.floor((z - REST_Z) / 0.03) > Math.floor((this.pull.z - REST_Z) / 0.03)) { o.pulse(0.15 + 0.4 * (z - REST_Z) / (LATCH_Z - REST_Z), 12); h.pulse(0.08, 8); }
        this.pull.z = z;
        if (z >= LATCH_Z - 0.012) { const hand = o; this.pull = null; this.cock('pull', hand); }
        else if (o.up(this.pull.btn) || !o.connected) { this.pull = null; this.game.audio?.play('whoosh', { pos: g.position, strength: 0.2 }); }
      }
    } else this.pull = null;
    // nobody cocked it: it winds itself
    if (this.state === 'play' && !this.loaded && !this.pull && this.crank < 0 && this.turnTime >= this.reloadAt && this.boltsLeft() > 0) this.cock('auto');
    const want = this.pull ? this.pull.z : this.loaded ? LATCH_Z : this.crank >= 0 ? REST_Z + (LATCH_Z - REST_Z) * this.crank : REST_Z;
    this.strZ += (want - this.strZ) * Math.min(1, dt * (this.pull || this.crank >= 0 ? 60 : want > this.strZ ? 16 : 45));
    this._show();
  }
  idleTick(dt) { if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 6); this._show(); }
  boltsLeft() { return this.info.items - this.used - (this.loaded ? 1 : 0); }
  cock(how, hand = null) {
    if (this.loaded || this.boltsLeft() <= 0 || this.state !== 'play') return;
    this.loaded = true; this.crank = -1;
    const at = this.bow.position;
    this.game.audio?.play('tick', { pos: at, strength: 0.8 });
    this.later(0.08, () => this.game.audio?.play('wood', { pos: at, strength: 0.35 }));   // the bolt drops onto the rail
    if (this.bow.hand) this.bow.hand.pulse(how === 'auto' ? 0.15 : 0.4, 22);
    if (hand) hand.pulse(0.5, 25);
    this.log.push({ ev: 'load', how, t: this.turnTime });
  }
  // the bolt's launch point and direction from the crossbow's pose this frame
  muzzle(q = this.bow.to.q, p = this.bow.to.p) {
    const dir = new V3(0, 0, -1).applyQuaternion(BORE_Q).applyQuaternion(q);
    return { pos: LOAD.clone().applyQuaternion(q).add(p), dir };
  }
  fire(h) {
    const g = this.bow, { pos, dir } = this.muzzle();
    if (!this.loaded) { this.game.audio?.play('tick', { pos, strength: 0.25 }); h.pulse(0.08, 10); return; }
    const b = this.bolts.find(x => x.state === 'rest');
    if (!b) { this.loaded = false; return; }
    let v = dir.clone().multiplyScalar(V_BOLT);
    const lvl = this.player?.settings?.assist || 'off';
    if (lvl !== 'off') v = assist(pos, v, this.aimTargets(), lvl);
    b.stuck = null; b.bounced = false; b.obj.visible = true;
    this.launch(b, pos, v, lookQ(v), null);
    b._groups(GROUP_HELD);                 // clear of the crossbow for the first instant, then it can hit scenery
    this.later(0.03, () => { if (b.state === 'flying' && !b.stuck) b._groups(GROUP_ITEM); });
    this.loaded = false; this.reloadAt = this.turnTime + AUTO; this.kick = 1; this.strZ = REST_Z; this.lastShot = this.turnTime;
    this.game.audio?.play('thunk', { pos, strength: 0.7 });
    this.game.audio?.play('whoosh', { pos, strength: 0.8 });
    h.pulse(0.9, 60);
  }
  _show() {
    const sz = this.strZ;
    [-1, 1].forEach((s, i) => {
      const m = this.string[i], a = new V3(s * TIP_X, BORE_Y, TIP_Z), d = new V3(0, BORE_Y, sz).sub(a), L = d.length();
      m.position.copy(a); m.quaternion.setFromUnitVectors(AY, d.divideScalar(L || 1)); m.scale.set(1, L, 1);
    });
    this.railBolt.visible = !!this.loaded;
    this.crankMesh.rotation.x = this.crank >= 0 ? this.crank * Math.PI * 6 : 0;
    this.magIM.count = this.state === 'idle' ? BOLTS : clamp(this.boltsLeft(), 0, BOLTS);
  }

  afterThrow(item) {
    if (item.kind !== 'bolt') return;
    if (!item.stuck) this.hits.push('miss');
    const got = this.hits.filter(x => x !== 'miss').length;
    this.detail = `${got} hit${got === 1 ? '' : 's'} with ${this.used} bolt${this.used === 1 ? '' : 's'}${this.ace ? ': the golden eye!' : ''}`;
    const flying = this.bolts.some(b => b.state === 'flying');
    if (this.ace && !flying) this.clear();
    else if (this.used >= this.info.items && !flying) this.clear();
  }
  finish() {
    const g = this.bow;
    if (g.hand) { g.hand.held = null; g.hand.holdBtn = null; }
    this.toTray(g); this.pull = null; this.pump = null; this.crank = -1;
    super.finish();
  }
  aimTargets() {
    const out = [];
    for (const t of this.tg) if (this.facing(t, t.cur) && !(t.taken && t.kind !== 'wheel')) out.push(this.kit.toWorld(t.cur.c));
    return out;
  }

  // ------------------------------------------------------------------ a scripted shooter, both hands through the driver
  // Picks up the crossbow, cocks it (practised: pulls the string with the other hand; casual: pumps the grip or presses
  // the thumb lever; young kids wait for it to wind itself), picks a target that will face it when the bolt arrives
  // (the gold eye for its first tries, by skill; then fresh masks, the bell, medallions), tracks it, squeezes.
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd), sx = this.side || 1;
    const gs = sx === -1 ? 'left' : 'right', os = gs === 'left' ? 'right' : 'left';
    const P = {
      aim: bySkill(skill, [0.03, 0.0125, 0.0062]), lead: bySkill(skill, [0.12, 0.06, 0.02]), hold: bySkill(skill, [0.7, 0.55, 0.45]),
      shake: bySkill(skill, [0.005, 0.003, 0.0012]), eyes: skill < 0.4 ? 1 : skill < 0.75 ? 2 : 3,
      cock: skill >= 0.75 ? 'pull' : skill >= 0.45 ? (rnd() < 0.5 ? 'pump' : 'thumb') : 'auto',
    };
    const handAt = this.kit.toWorld([sx * 0.12, 1.38, this.line - 0.38]);
    const holdInv = new Q();                               // the barrel is the pointing ray (see aimRel)
    await d.grab(gs, this.bow, handAt);
    if (this.bow.state !== 'held') return;
    const oh = d.hand(os);
    let eyeTries = 0;
    while (alive() && this.used < this.info.items) {
      if (!this.loaded) {
        if (this.boltsLeft() <= 0) break;
        if (P.cock === 'pull') {
          const q = this.bow.to.q, p = this.bow.to.p, back = AZ.clone().applyQuaternion(q);
          const strW = new V3(0, BORE_Y, this.strZ).applyQuaternion(q).add(p);
          const toHand = w => w.clone().sub(oh.holdOffset.clone().applyQuaternion(oh.quat));
          await d.move(os, toHand(strW.clone().add(new V3(0, 0.0, 0))), 0.3);
          await d.set(os, 'grip', 1);
          await d.wait(os, 0.03);
          await d.move(os, toHand(strW.clone().addScaledVector(back, LATCH_Z - REST_Z + 0.02)), 0.3);
          await d.set(os, 'grip', 0);
          await d.move(os, this.kit.toWorld([-sx * 0.25, 1.05, this.line + 0.1]), 0.25);
        } else if (P.cock === 'pump') {
          await d.set(gs, 'grip', 0); await d.wait(gs, 0.1); await d.set(gs, 'grip', 1);
        } else if (P.cock === 'thumb') { await d.set(gs, 'a', 1); await d.wait(gs, 0.05); await d.set(gs, 'a', 0); }
        let w = 0; while (!this.loaded && alive() && w < 3) { await d.wait(gs, 0.05); w += 0.05; }
        if (!this.loaded) { if (this.bow.state !== 'held') break; continue; }
      }
      const goEye = eyeTries < P.eyes && !this.ace;
      const plan = this.pickShot(rnd, P, handAt, goEye);
      if (!plan) { await d.wait(gs, 0.15); continue; }

      const eYaw = g() * P.aim, ePitch = g() * P.aim, eT = g() * P.lead;
      const ph = [rnd() * 6.3, rnd() * 6.3];
      let fired = false;
      await d.custom(gs, (h, t) => {
        if (!alive()) return true;
        const sNow = this.galleryTime(), fireAt = Math.max(plan.fire, sNow);
        const aim = this.solveAim(handAt, plan, fireAt, eT);
        if (aim) {
          const dir = aim.clone().applyAxisAngle(AY, eYaw + P.shake * Math.sin(5.1 * t + ph[0]));
          dir.applyAxisAngle(new V3().crossVectors(dir, AY).normalize(), ePitch + P.shake * Math.sin(4.3 * t + ph[1]));
          // the crossbow's sight frame: the bore points along dir, so the sight is tipped down by ZERO
          const qi = lookQ(dir).multiply(BORE_Q.clone().invert());
          h.quat.copy(qi).multiply(holdInv);
        }
        h.pos.copy(handAt); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        if (t >= P.hold * 0.6 && sNow >= plan.fire - 1 / 120) { h.trigger = 1; fired = true; return true; }
        return t > P.hold + 1 + Math.max(0, plan.fire - this.galleryTime() + t);
      });
      await d.wait(gs, 2 / 72);
      await d.set(gs, 'trigger', 0);
      if (!fired) continue;
      if (plan.eye) eyeTries++;
      let w = 0; while (this.bolts.some(b => b.state === 'flying') && w < 2 && alive()) { await d.wait(gs, 0.05); w += 0.05; }
      await d.wait(gs, 0.1 + rnd() * 0.15);
    }
    let w = 0; while (this.bolts.some(b => b.state === 'flying') && w < 3) { await d.wait(gs, 0.1); w += 0.1; }
    await d.set(gs, 'grip', 0);
  }
  // the next shot: { t, point (in the target's face frame), fire (gallery time), eye }
  pickShot(rnd, P, handAt, goEye) {
    const s0 = this.galleryTime() + P.hold;
    const ok = (t, s) => { const tf = this.flightTime(handAt, t, s), a = this.pose(t, s + tf, { c: new V3(), q: new Q() }); return this.facing(t, a) && AZ.clone().applyQuaternion(a.q).z > 0.75 && (!t.ride || Math.abs(a.c.x) < 1.1); };
    const win = (t, span) => { for (let s = s0; s <= s0 + span; s += 0.05) if (ok(t, s)) return s; return null; };
    const gold = this.goldT;
    if (goEye) {
      const s = win(gold, 2.5);
      if (s != null) return { t: gold, lp: new V3((rnd() < 0.5 ? -1 : 1) * 0.045 * (gold.s || 1), 0.012 * (gold.s || 1), 0), fire: s, eye: true };
    }
    const opts = [];
    for (const t of this.tg) {
      let val = 0, lp = new V3();
      if (t.kind === 'wheel') {
        const i = t.med.findIndex(x => !x);
        if (i >= 0) { val = 16; lp.set(Math.cos(i * Math.PI / 2) * t.R * 0.7, Math.sin(i * Math.PI / 2) * t.R * 0.7, 0); }
        else if (!t.hub) val = 12; else val = 4;
      } else val = t.taken ? t.again : t.pts;
      if (t.kind === 'mask' || t.kind === 'gold') lp.set(0, 0.015 * (t.s || 1), 0);
      const s = win(t, 2.5);
      if (s != null) opts.push({ t, lp, fire: s, val });
    }
    if (!opts.length) return null;
    opts.sort((a, b) => (b.val - a.val) || (a.fire - b.fire));
    const top = opts.filter(o => o.val >= opts[0].val - 2);
    top.sort((a, b) => a.fire - b.fire);
    return top[Math.floor(rnd() * Math.min(2, top.length))];
  }
  flightTime(handAt, t, s) { return this.kit.toWorld(this.pose(t, s).c).distanceTo(handAt) / V_BOLT * 1.02; }
  // the bore direction from a hand at handAt that puts the bolt's tip on the planned point at the right moment
  solveAim(handAt, plan, sFire, eT = 0) {
    const t = plan.t, tmp = { c: new V3(), q: new Q() };
    let tf = this.flightTime(handAt, t, sFire), dir = null, aim = null;
    for (let k = 0; k < 4; k++) {
      this.pose(t, sFire + tf + eT, tmp);
      const target = this.kit.toWorld(plan.lp.clone().applyQuaternion(tmp.q).add(tmp.c));
      if (!aim) { aim = target.clone(); dir = target.clone().sub(handAt).normalize(); }
      const q = lookQ(dir).multiply(BORE_Q.clone().invert());
      const { pos } = this.muzzle(q, handAt);
      const hit = this.predict(pos.clone().addScaledVector(dir, BOLT_HL), dir.clone().multiplyScalar(V_BOLT), target);
      if (!hit) break;
      tf = hit.t;
      aim.add(target.clone().sub(hit.p));
      dir = aim.clone().sub(pos).normalize();
    }
    return dir;
  }
  // the bolt's tip as step() flies it: drag and gravity; where it crosses the target's plane (facing the player)
  predict(p0, v0, target) {
    const nW = AZ.clone().applyQuaternion(this.rootQ), p = p0.clone(), v = v0.clone(), dt = 1 / 120;
    let s0 = p.clone().sub(target).dot(nW);
    for (let i = 0; i < 120; i++) {
      v.multiplyScalar(Math.max(0, 1 - DRAG * v.length() * dt)); v.y -= G * dt;
      const q = p.clone().addScaledVector(v, dt), s1 = q.clone().sub(target).dot(nW);
      if (s0 >= 0 && s1 < 0) return { p: p.clone().lerp(q, s0 / (s0 - s1)), t: (i + s0 / (s0 - s1)) * dt };
      p.copy(q); s0 = s1;
    }
    return null;
  }
}

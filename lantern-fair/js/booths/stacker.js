// CRANE STACKER: an Art Deco tower crane on a round deck in front of you (a chrome mast with a gold sunburst cab, a
// stepped counterweight), five crates waiting on pallets, and a glowing tower outline on the deck. Two levers on the desk
// in front of you: the left one swings the arm (push it left or right, the hook goes that way), the right one works
// the hook (push it forward to lower, pull it back to lift). Lower the magnet onto a crate's middle and it latches;
// carry it over the outline and press the gold RELEASE button in the middle of the desk (or the other button on a
// lever hand: trigger if you hold with the grip, grip if you hold with the trigger). Stack all five. 70 seconds,
// starting when you take a lever.
// Real-life trick (crane drivers): a hanging load swings whenever the arm speeds up or slows down. Start and stop the
// swing gently, and before you let go, wait for the load to hang still right over the spot, then lower it until it
// almost touches and release. A crate let go while it swings lands off to the side; dropped from high it can bounce off.
// Here: the hook is a pendulum on its cable (Mars gravity, 3.71 m/s2, so it swings slow and wide) pushed by the arm's
// acceleration; the crates are real physics boxes under Mars gravity, carried by the magnet and let go with the hook's
// own speed. The magnet latches only when it comes down within 4 cm of a crate's middle.
// Points, at the end: each crate standing in the tower (over the outline, upright) 4 plus up to 15 for how true it sits
// over the outline (15 within 1 cm, none at 3 cm), +4 when all five stand.
// ACE: a perfect tower: all five standing, every crate within 2 cm of the outline.
// Layouts: Dockside (two stacks of crates left and right, the tower straight ahead), Long Reach (a row of crates swung
// out to one side, the tower far round on the other), Gusty Gantry (puffs of Martian wind swing the hook at set times:
// the fans glow just before they blow).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import * as D from './mars-deco.js';

const STAND = 0.35;
const MX = 0, MZ = -1.3, R = 0.66, TOPY = 2.05;                 // mast, arm radius (hook circle), arm height
const YD = 0.62, S = 0.12;                                       // deck top, crate size
const DESK_Z = -0.12, DESK_Y = 0.95;
const LEV = [{ x: -0.13, kind: 'swing' }, { x: 0.13, kind: 'hoist' }], KNOB_H = 0.17, LEV_T = 0.07;   // levers, full throw (m)
const BTN = [0, DESK_Y + 0.03, DESK_Z + 0.02];
const WMAX = 1.0, AMAX = 1.6, VH = 0.55, HOOK_MAX = 1.85, VT = 0.22, RMIN = 0.4, RMAX = 0.86;   // + trolley speed and reach       // arm speed (rad/s), its acceleration, hoist speed (m/s)
const G = 3.71, LIFT = 1 - G / 9.81, DAMP = 2.4, LATCH = 0.04;  // Mars, sway damping (1/s), magnet catch radius
const ROUND = 70, N = 5, ACE_OFF = 0.02;
const A = d => d * Math.PI / 180;
// crates: [angle (deg) round the mast, level in its stack]; tower: angle; gusts: [round time, push (m/s)]
const LAYOUTS = [
  { name: 'Dockside', crates: [[-62, 2], [-62, 1], [-62, 0], [62, 1], [62, 0]], tower: 0 },
  { name: 'Long Reach', crates: [[-20, 0], [-38, 0], [-56, 0], [-74, 0], [-92, 0]], tower: 58 },
  { name: 'Gusty Gantry', crates: [[45, 1], [45, 0], [72, 1], [72, 0], [99, 0]], tower: -25, gusts: [[9, 0.16], [21, -0.2], [33, 0.18], [45, -0.16]] },
];
const BOT = { depth: [1.6, 1.4, 1.2], aim: [0.017, 0.0082, 0.0045], calm: [0.03, 0.012, 0.005], gap: [0.06, 0.02, 0.008], gain: [2.2, 3.0, 4.0], think: [0.4, 0.2, 0.1] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const onCircle = (phi, r = R) => ({ x: MX + r * Math.sin(phi), z: MZ + r * Math.cos(phi) });

export default class CraneStacker extends Booth {
  static info = {
    id: 'stacker', name: 'Crane Stacker', icon: 'crane',
    how: 'Left lever swings the arm, right lever works the hook, gold button lets go. Stack five crates on the outline!', ace: 'A perfect tower of five',
    tip: 'Let the hook stop swinging before you lower and let go.',
    items: 2, shell: false, wrap: 1.2, throwZ: -50, tray: 'side',
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.root.updateMatrixWorld(true);
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.T = onCircle(A(L.tower));
    // ---- the round deck on a stepped plinth, gold chevrons round its rim, the tower outline (a glowing square)
    for (let i = 0; i < 3; i++) k.cyl(0.98 - i * 0.05, 1.0 - i * 0.05, YD / 3, [MX, YD / 6 + i * YD / 3, MZ], i % 2 ? p.gold : p.wall, { seg: 40 });
    k.colCyl(0.95, YD, [MX, YD / 2, MZ], null, 'wood');
    k.cyl(0.92, 0.92, 0.008, [MX, YD + 0.002, MZ], p.cloth1, { seg: 40, ground: false });
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, c = onCircle(a, 0.87); k.box(0.05, 0.004, 0.014, [c.x, YD + 0.008, c.z], p.gold, { rot: [0, a + (i % 2 ? 0.5 : -0.5), 0], ground: false }); }
    const ta = A(L.tower), h = S / 2 + 0.008;
    for (const [dx, dz, w, d] of [[0, h, 2 * h + 0.012, 0.012], [0, -h, 2 * h + 0.012, 0.012], [h, 0, 0.012, 2 * h], [-h, 0, 0.012, 2 * h]]) {
      const ox = dx * Math.cos(ta) + dz * Math.sin(ta), oz = -dx * Math.sin(ta) + dz * Math.cos(ta);
      k.box(w, 0.004, d, [this.T.x + ox, YD + 0.01, this.T.z + oz], p.bulb, { rot: [0, ta, 0], glow: true });
    }
    // pallets under the waiting crates
    this.pallets = [...new Set(L.crates.map(c => A(c[0])))];
    for (const deg of new Set(L.crates.map(c => c[0]))) { const c = onCircle(A(deg)); k.box(S + 0.05, 0.03, S + 0.05, [c.x, YD + 0.015, c.z], p.wood, { rot: [0, A(deg), 0], collide: true, mat: 'wood', ground: false }); }
    this.base = L.crates.map(([deg, lvl]) => ({ ...onCircle(A(deg)), y: YD + 0.03 + S / 2 + lvl * S, a: A(deg) }));
    // ---- the mast, the cab with its sunburst, the counterweight
    k.cyl(0.07, 0.09, TOPY - YD, [MX, (TOPY + YD) / 2, MZ], p.metal, { seg: 12, collide: true, mat: 'metal' });
    for (let i = 0; i < 6; i++) k.torus(0.075, 0.008, [MX, YD + 0.2 + i * 0.22, MZ], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 16 });
    // ---- the desk: a chrome console with two lever slots and the release button
    k.box(0.62, DESK_Y - 0.05, 0.3, [0, (DESK_Y - 0.05) / 2, DESK_Z], p.trim, { collide: true, mat: 'metal' });
    k.box(0.66, 0.05, 0.34, [0, DESK_Y - 0.025, DESK_Z], p.metal, { collide: true, mat: 'metal' });
    for (let i = 0; i < 5; i++) k.box(0.03, 0.5, 0.006, [-0.2 + i * 0.1, 0.45, DESK_Z + 0.152], i % 2 ? p.gold : p.cream, { ground: false });
    for (const l of LEV) { k.box(0.03, 0.006, 0.16, [l.x, DESK_Y + 0.002, DESK_Z], p.dark, { ground: false, rot: l.kind === 'swing' ? [0, Math.PI / 2, 0] : [0, 0, 0] }); }
    k.cyl(0.045, 0.05, 0.02, [BTN[0], DESK_Y + 0.01, BTN[2]], p.metal, { seg: 18, ground: false });
    const glow = (x, y, z, c) => k.sphere(0.018, [x, y, z], c, { glow: true, seg: 8 });
    glow(-0.27, DESK_Y + 0.03, DESK_Z + 0.1, p.teal); glow(0.27, DESK_Y + 0.03, DESK_Z + 0.1, p.teal);
    // the gusty layout's fans: two chrome drums on posts either side of the deck
    this.fans = [];
    if (L.gusts) for (const s of [-1, 1]) {
      k.cyl(0.025, 0.03, 1.2, [s * 1.15, 0.6, MZ + 0.2], p.metal, { seg: 8 });
      k.cyl(0.13, 0.13, 0.12, [s * 1.15, 1.25, MZ + 0.2], p.metal, { rot: [0, 0, Math.PI / 2], seg: 18 });
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.11, 18), new THREE.MeshBasicMaterial({ color: p.dark }));
      m.position.set(s * (1.15 - 0.062), 1.25, MZ + 0.2); m.rotation.y = -s * Math.PI / 2; this.root.add(m); this.fans.push(m);
    }
    this._decor();
    const sm = this.game.material(0, 'vertex');
    this.btnMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.022, 20), new THREE.MeshBasicMaterial({ color: p.gold }));
    this.btnMesh.position.set(...BTN); this.root.add(this.btnMesh);
    this.levers = LEV.map(l => {
      const g = new THREE.Group(); g.position.set(l.x, DESK_Y, DESK_Z);
      g.add(new THREE.Mesh(merged([
        { geom: new THREE.CylinderGeometry(0.008, 0.01, KNOB_H, 8), color: p.metal, pos: [0, KNOB_H / 2, 0] },
        { geom: new THREE.CylinderGeometry(0.018, 0.026, 0.03, 12), color: p.dark, pos: [0, 0.015, 0] },
        ...[0.05, 0.1].map(y => ({ geom: new THREE.CylinderGeometry(0.0115, 0.0115, 0.006, 10), color: p.gold, pos: [0, y, 0] })),
        { geom: new THREE.TorusGeometry(0.0245, 0.003, 4, 16), color: p.gold, pos: [0, KNOB_H, 0], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.SphereGeometry(0.024, 14, 10), color: l.kind === 'swing' ? p.teal : p.red, pos: [0, KNOB_H, 0] },
      ]), sm));
      this.root.add(g); return { ...l, g };
    });
    // ---- the arm (turns), the cable and the magnet hook
    this.arm = new THREE.Group(); this.arm.position.set(MX, TOPY, MZ); this.root.add(this.arm);
    this.arm.add(new THREE.Mesh(merged([
      { geom: new THREE.BoxGeometry(0.06, 0.06, RMAX + 0.1), color: p.cloth1, pos: [0, 0, (RMAX + 0.1) / 2 - 0.05] },
      { geom: new THREE.BoxGeometry(0.06, 0.06, 0.4), color: p.cloth1, pos: [0, 0, -0.2] },
      ...[0, 1, 2].map(i => ({ geom: new THREE.BoxGeometry(0.16 - i * 0.03, 0.06, 0.08), color: i % 2 ? p.gold : p.dark, pos: [0, -0.05 - i * 0.06, -0.38] })),
      { geom: new THREE.BoxGeometry(0.18, 0.16, 0.16), color: p.cream, pos: [0, 0.1, 0] },
      ...[0, 1, 2, 3, 4].map(i => ({ geom: new THREE.BoxGeometry(0.008, 0.07, 0.004), color: p.gold, pos: [Math.sin((i - 2) * 0.4) * 0.05, 0.12 + Math.cos((i - 2) * 0.4) * 0.05, 0.082], rot: [0, 0, -(i - 2) * 0.4] })),
      // round six: a lattice of gold struts along the jib, chrome rails, a teal glass cab window that glows, a stepped cab roof
      ...[...Array(7)].map((_, i) => ({ geom: new THREE.BoxGeometry(0.064, 0.006, 0.006), color: p.gold, pos: [0, 0.032, 0.1 + i * 0.11], rot: [0, 0.6 * (i % 2 ? 1 : -1), 0] })),
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.008, 0.008, RMAX + 0.5), color: p.white, pos: [s * 0.033, -0.026, (RMAX + 0.1) / 2 - 0.25] })),
      { geom: new THREE.BoxGeometry(0.12, 0.05, 0.004), color: p.teal, glow: true, pos: [0, 0.12, -0.081] },
      ...[0, 1].map(i => ({ geom: new THREE.BoxGeometry(0.2 - i * 0.06, 0.025, 0.18 - i * 0.06), color: i ? p.gold : p.trim, pos: [0, 0.19 + i * 0.025, 0] })),
      { geom: new THREE.SphereGeometry(0.014, 8, 6), color: p.red, glow: true, pos: [0, 0.24, 0] },
      { geom: new THREE.SphereGeometry(0.012, 8, 6), color: p.red, glow: true, pos: [0, 0.03, RMAX + 0.05] },
    ]), sm));
    this.trolley = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.035, 0.08), this.game.material(p.gold, 'metal'));
    this.trolley.position.set(0, -0.045, R); this.arm.add(this.trolley);
    this.cable = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 1, 5).translate(0, -0.5, 0), this.game.material(p.dark, 'matte'));
    this.hook = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.035, 0.035, 0.02, 18), color: p.metal, pos: [0, 0.01, 0] },
      { geom: new THREE.TorusGeometry(0.035, 0.005, 5, 18), color: p.gold, rot: [Math.PI / 2, 0, 0], pos: [0, 0.002, 0] },
      { geom: new THREE.SphereGeometry(0.012, 8, 6), color: p.gold, pos: [0, 0.03, 0] },
      { geom: new THREE.TorusGeometry(0.022, 0.003, 4, 16), color: p.accent, glow: true, rot: [Math.PI / 2, 0, 0], pos: [0, -0.001, 0] },
      ...[0, 1, 2, 3].map(i => ({ geom: new THREE.BoxGeometry(0.006, 0.014, 0.012), color: p.gold, pos: [Math.sin(i * Math.PI / 2) * 0.037, 0.012, Math.cos(i * Math.PI / 2) * 0.037], rot: [0, i * Math.PI / 2, 0] })),
    ]), sm);
    this.root.add(this.cable, this.hook);
    // ---- the crates: wooden boxes with teal bands (the last one gold-topped: the capstone)
    const box = top => merged([
      { geom: new THREE.BoxGeometry(S, S, S), color: p.wood },
      { geom: new THREE.BoxGeometry(S + 0.002, 0.018, S + 0.002), color: p.teal, pos: [0, S * 0.28, 0] },
      { geom: new THREE.BoxGeometry(S + 0.002, 0.018, S + 0.002), color: p.teal, pos: [0, -S * 0.28, 0] },
      { geom: new THREE.BoxGeometry(S * 0.5, 0.003, S * 0.5), color: top ? p.gold : p.metal, pos: [0, S / 2 + 0.001, 0] },
    ]);
    this.crates = this.base.map((b, i) => {
      const t = k.thing(box(i === N - 1), sm, [b.x, b.y, b.z], { type: 'box', hx: S / 2, hy: S / 2, hz: S / 2 }, { mass: 0.4, mat: 'wood', rot: [0, b.a, 0], linDamp: 0.05, angDamp: 0.3 });
      t.i = i; return t;
    });
    this.targets.push(...this.crates);
    this.onStep(dt => this._step(dt));
  }

  // the two invisible handles: the lever knobs
  // ---- round six (all visual, no colliders): chevrons and a gold edge on the desk, lamps on the deck rim, a cargo dock
  // gate with a sunburst behind the deck, warehouse towers with teal glass, stacked cargo, little moons, dunes and the canyon
  _decor() {
    const k = this.kit, p = this.pal;
    D.chevrons(k, p, { w: 0.56, y: 0.82, z: DESK_Z + 0.153, n: 3 });
    k.box(0.67, 0.012, 0.012, [0, DESK_Y - 0.004, DESK_Z + 0.171], p.gold, { ground: false });
    for (const s of [-1, 1]) { k.box(0.05, DESK_Y - 0.06, 0.05, [s * 0.32, (DESK_Y - 0.06) / 2, DESK_Z + 0.15], p.metal, {}); k.box(0.07, 0.03, 0.07, [s * 0.32, 0.015, DESK_Z + 0.15], p.gold, {}); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.26, c = onCircle(a, 1.0); k.sphere(0.016, [c.x, YD * 0.5, c.z], i % 3 ? p.bulb : p.bulb2, { glow: true, seg: 6 }); }
    k.torus(0.985, 0.01, [MX, YD - 0.005, MZ], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 4, ground: false });
    for (let j = 0; j < 3; j++) k.cyl(0.13 - j * 0.02, 0.15 - j * 0.02, 0.04, [MX, YD + 0.02 + j * 0.04, MZ], j % 2 ? p.gold : p.trim, { seg: 14 });
    k.sphere(0.03, [MX, TOPY + 0.32, MZ], p.red, { glow: true, seg: 8 });
    k.cyl(0.005, 0.005, 0.22, [MX, TOPY + 0.2, MZ], p.metal, { seg: 5 });
    D.gate(k, p, { hx: 1.5, z: MZ - 1.35, h: 2.5, r: 0.55 });
    for (const s of [-1, 1]) D.sconce(k, p, [s * 1.5, 1.5, MZ - 1.27]);
    for (const [x, z, h, sd] of [[-1.75, MZ - 0.75, 2.0, 1], [1.75, MZ - 0.85, 1.7, 2], [-1.0, MZ - 1.9, 1.4, 3], [1.0, MZ - 1.95, 1.5, 4]]) D.stepTower(k, p, [x, z], h, 0.36, sd);
    // spare cargo by the gate: crates in the booth's colours, slightly different sizes
    for (const [x, z, sz, c, i] of [[-1.55, MZ + 0.6, 0.2, p.wood, 1], [-1.7, MZ + 0.85, 0.16, p.teal, 2], [-1.55, MZ + 0.6, 0.14, p.wood, 3], [1.6, MZ + 0.55, 0.22, p.wood, 4], [1.75, MZ + 0.82, 0.15, p.red, 5]])
      k.box(sz, sz, sz, [x, sz / 2 + (i === 3 ? 0.2 : 0), z], D.tint(c, i, 0.12), { rot: [0, i * 0.4, 0] });
    D.moonStem(k, p, [-1.3, 2.75, MZ - 2.2], 0.14); D.moonStem(k, p, [1.5, 2.4, MZ - 2.3], 0.09);
    D.canyonWall(k, p, { x0: -1.9, x1: 1.9, z: MZ - 2.6, h: 2.8, seed: 5 });
    D.dunes(k, p, [[-1.4, MZ - 1.9, 0.45], [1.3, MZ - 1.7, 0.4], [0, MZ - 2.2, 0.5]]);
  }

  makeItem(i) {
    const t = this.kit.thing(new THREE.SphereGeometry(0.01, 4, 3), 0xffffff, [LEV[i].x, DESK_Y + KNOB_H, DESK_Z], { type: 'ball', r: 0.01 }, { mass: 0.05 });
    t.mesh.visible = false;
    return this.item(t, { kind: 'handle', tool: true, radius: 0.04 });
  }
  _buildTray() { return new THREE.Group(); }
  slotPos(i) { return this.kit.toWorld([LEV[i].x, DESK_Y + KNOB_H, DESK_Z]); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.grip = [null, null]; this.lev = { swing: 0, hoist: 0, trolley: 0 }; this.rad = R;
    this.phi = A(LAYOUTS[this.variant].tower) * 0.5; this.w = 0; this.hy = HOOK_MAX; this.sw = 0; this.sv = 0;
    this.carry = null; this.released = 0; this.lastRel = -9; this.gi = 0; this.clock = 0;
    for (const c of this.crates) { c.body.setGravityScale(1, true); c.reset(); }
    this.detail = '';
    this._draw();
  }
  get rt() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }
  get live() { return this.state === 'play' && this.t0 >= 0 && !this.ended; }

  // ------------------------------------------------------------------ hands: two lever knobs and the button
  _hands() {
    for (const h of this.game.input.hands) {
      const g = this.grip[h.index];
      if (g) {
        if (!h.connected || h.up(g.btn) || this.state !== 'play') { this.grip[h.index] = null; this.lev[g.kind] = 0; if (g.kind === 'swing') this.lev.trolley = 0; continue; }
        if (h.down(g.btn === 'grip' ? 'trigger' : 'grip')) this._release();
        continue;
      }
      if (this.state !== 'play' || !h.connected) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      const hp = this.kit.toLocal(h.holdPoint());
      const nearBtn = Math.hypot(hp.x - BTN[0], hp.z - BTN[2]) < 0.06 && hp.y < BTN[1] + 0.09;
      if (nearBtn && (btn || hp.y < BTN[1] + 0.012)) { if (!h._onBtn) this._release(); h._onBtn = true; continue; }
      h._onBtn = nearBtn && h._onBtn;
      if (!btn || (btn === 'trigger' && this.game.ui?.wants?.(h))) continue;
      const l = LEV.find(l => !this.grip.some(x => x?.kind === l.kind) && Math.hypot(hp.x - l.x, hp.y - DESK_Y - KNOB_H, hp.z - DESK_Z) < 0.1);
      if (!l) continue;
      this.grip[h.index] = { btn, kind: l.kind, x: hp.x, z: hp.z };
      h.pulse(0.3, 25);
      this.game.audio?.play('pick', { pos: h.holdPoint() });
      if (this.t0 < 0) { this.t0 = this.turnTime; this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.3, MZ]) }); this.game.fx?.say?.('Go!', this.kit.toWorld([0, 1.5, MZ + 0.4])); }
    }
    for (const h of this.game.input.hands) {
      const g = this.grip[h.index]; if (!g) continue;
      const l = this.kit.toLocal(h.holdPoint());
      if (g.kind === 'swing') { this.lev.swing = clamp((l.x - g.x) / LEV_T, -1, 1); this.lev.trolley = clamp((l.z - g.z) / LEV_T, -1, 1); }
      else this.lev.hoist = clamp((l.z - g.z) / LEV_T, -1, 1);
    }
  }
  _release() {
    this.btnMesh.position.y = BTN[1] - 0.008; this.later(0.2, () => { this.btnMesh.position.y = BTN[1]; });
    if (!this.carry || !this.live) return;
    const c = this.carry, b = c.body, v = this.hookVel || new V3();
    this.carry = null; this.released++; this.lastRel = this.turnTime;
    b.setBodyType(0, true); b.setLinvel({ x: v.x, y: v.y, z: v.z }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); b.wakeUp();
    this.game.audio?.play('tick', { pos: this.kit.toWorld(BTN) });
    for (const h of this.game.input.hands) if (this.grip[h.index]) h.pulse(0.35, 40);
    const lp = this.kit.toLocal(c.position);
    this.log.push({ ev: 'release', n: this.released, sway: +(this.sw * 100).toFixed(1), off: +(Math.hypot(lp.x - this.T.x, lp.z - this.T.z) * 100).toFixed(1), rad: +((Math.hypot(lp.x - MX, lp.z - MZ) - R) * 100).toFixed(1), t: +this.rt.toFixed(2) });
  }

  // ------------------------------------------------------------------ the crane (120 Hz)
  // the highest thing under a footprint centred at (x, z) (deck, pallets, crates not carried)
  _floor(x, z, rad = 0.07) {
    let y = YD;
    for (const a of this.pallets) { const c = onCircle(a); if (Math.hypot(x - c.x, z - c.z) < S * 0.55 + rad) y = Math.max(y, YD + 0.03); }
    for (const c of this.crates) if (c !== this.carry) { const p = this.kit.toLocal(c.position); if (Math.hypot(x - p.x, z - p.z) < rad + S * 0.45) y = Math.max(y, p.y + S / 2); }
    return y;
  }
  hookAt() { const c = onCircle(this.phi, this.rad ?? R), tx = Math.cos(this.phi), tz = -Math.sin(this.phi); return { x: c.x + tx * this.sw, z: c.z + tz * this.sw, y: this.hy }; }
  _step(dt) {
    if (this.state !== 'play') { this._draw(); return; }
    this.clock += dt;
    const live = this.live;
    // the arm: the swing lever sets the speed it wants, the arm eases toward it
    const want = live ? this.lev.swing * WMAX : 0, w0 = this.w;
    this.w += clamp(want - this.w, -AMAX * dt, AMAX * dt);
    this.phi = clamp(this.phi + this.w * dt, A(-120), A(120));
    if (live) this.rad = clamp(this.rad - this.lev.trolley * VT * dt, RMIN, RMAX);   // push the lever away: the trolley runs in toward the mast
    if (Math.abs(this.phi) >= A(120)) this.w = 0;
    const acc = (this.w - w0) / dt * this.rad;
    // the hook's swing: a pendulum on the cable, pushed by the arm's acceleration (and the fans)
    const len = Math.max(0.15, TOPY - this.hy);
    this.sv += (-(G / len) * this.sw - acc - DAMP * this.sv) * dt;
    if (this.L.gusts && live) {
      const gs = this.L.gusts[this.gi];
      if (gs && this.rt >= gs[0]) { this.sv += gs[1]; this.gi++; this.game.audio?.play('whoosh', { pos: this.kit.toWorld([0, 1.3, MZ]), strength: 0.5 }); }
      const next = this.L.gusts[this.gi], warm = next && this.rt > next[0] - 1;
      for (const f of this.fans) f.material.color.set(warm ? this.pal.bulb : this.pal.dark);
    }
    this.sw = clamp(this.sw + this.sv * dt, -0.25, 0.25);
    // the hoist, stopping on whatever is under the magnet (or under the crate it carries)
    const prev = this.hookAt();
    const hv = live ? -this.lev.hoist * VH : 0;
    let ny = clamp(this.hy + hv * dt, YD + 0.02, HOOK_MAX);
    const hk = this.hookAt(), fl = this._floor(hk.x, hk.z, this.carry ? 0.08 : 0.03) + (this.carry ? S + 0.004 : 0);
    if (ny <= fl + 0.001) { ny = Math.max(fl, Math.min(this.hy, ny)); this.sv *= Math.exp(-dt * 12); }
    this.hy = ny;
    // the magnet: comes down on a crate's top within LATCH of its middle and it latches
    if (live && !this.carry && hv < 0 && this.turnTime - this.lastRel > 0.6) {
      for (const c of this.crates) {
        const p = this.kit.toLocal(c.position), d = Math.hypot(p.x - hk.x, p.z - hk.z);
        if (d < LATCH && Math.abs(this.hy - (p.y + S / 2)) < 0.012 && c.tilt() < 12 && !this._inTower(c)) {
          this.carry = c; c.body.setBodyType(2, true); c.off = { x: p.x - hk.x, z: p.z - hk.z, q: c.quaternion.clone() };
          this.game.audio?.play('metal', { pos: c.position, strength: 0.4 });
          for (const h of this.game.input.hands) if (this.grip[h.index]) h.pulse(0.5, 50);
          break;
        }
      }
    }
    const now = this.hookAt();
    this.hookVel = this.kit.toWorld([now.x, now.y, now.z]).sub(this.kit.toWorld([prev.x, prev.y, prev.z])).multiplyScalar(1 / dt);
    if (this.carry) {
      const o = this.carry.off, wp = this.kit.toWorld([now.x + o.x, now.y - S / 2 - 0.004, now.z + o.z]);
      this.carry.body.setNextKinematicTranslation(wp);
      this.carry.body.setNextKinematicRotation(o.q);
    }
    // Mars gravity for the loose crates
    for (const c of this.crates) { const b = c.body; if (b.bodyType() === 0 && !b.isSleeping()) b.applyImpulse({ x: 0, y: b.mass() * 9.81 * LIFT * dt, z: 0 }, false); }
    this._draw();
  }
  _ang(c) { const p = this.kit.toLocal(c.position); return Math.atan2(p.x - MX, p.z - MZ); }
  _inTower(c) { const p = this.kit.toLocal(c.position); return Math.hypot(p.x - this.T.x, p.z - this.T.z) < S * 0.6 && p.y < YD + N * S + 0.05; }

  tick() {
    if (!this.live) return;
    const settled = this.released >= N && !this.carry && this.turnTime - this.lastRel > 1.2 && !this.crates.some(c => c.moving());
    if (this.rt >= ROUND || settled || (this.released >= N && this.turnTime - this.lastRel > 4)) this._end();
  }
  _end() {
    this.ended = true;
    if (this.carry) { const b = this.carry.body; this.carry = null; b.setBodyType(0, true); }
    this.game.audio?.play(this.released >= N ? 'bell' : 'buzzer', { pos: this.kit.toWorld([this.T.x, 1.3, this.T.z]) });
    // the tower: crates standing over the outline, upright, at a level of the stack
    const tower = this.crates.map(c => {
      const p = this.kit.toLocal(c.position), off = Math.hypot(p.x - this.T.x, p.z - this.T.z), lvl = Math.round((p.y - YD - S / 2) / S);
      return { c, p, off, lvl, ok: off < S * 0.6 && c.tilt() < 10 && Math.abs(p.y - (YD + S / 2 + lvl * S)) < 0.03 && lvl >= 0 };
    }).filter(t => t.ok).sort((a, b) => a.lvl - b.lvl);
    let pts = 0;
    tower.forEach((t, i) => {
      const add = 4 + Math.round(15 * clamp((0.03 - t.off) / 0.02, 0, 1));
      pts += add;
      this.later(0.25 * i, () => this.award(add, t.off < ACE_OFF ? 'true!' : '', this.kit.toWorld([t.p.x, t.p.y + 0.12, t.p.z])));
    });
    const all = tower.length === N && new Set(tower.map(t => t.lvl)).size === N;
    const perfect = all && tower.every(t => t.off < ACE_OFF);
    this.log.push({ ev: 'tower', n: tower.length, offs: tower.map(t => +(t.off * 100).toFixed(1)) });
    const at = this.kit.toWorld([this.T.x, YD + N * S + 0.3, this.T.z]);
    this.later(0.25 * tower.length + 0.1, () => {
      if (perfect) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); }
      else if (all) this.award(4, 'all five!', at);
      this.clear();
    });
    this.detail = `${tower.length} of ${N} in the tower` + (perfect ? ', perfect!' : '');
  }
  _draw() {
    const hk = this.hookAt ? this.hookAt() : { x: 0, z: MZ + R, y: HOOK_MAX };
    this.arm.rotation.y = this.phi || 0;
    if (this.trolley) this.trolley.position.z = this.rad ?? R;
    const tip = onCircle(this.phi || 0, this.rad ?? R), top = new V3(tip.x, TOPY - 0.05, tip.z), bot = new V3(hk.x, hk.y + 0.04, hk.z), dir = bot.clone().sub(top);
    this.cable.position.copy(top); this.cable.quaternion.setFromUnitVectors(new V3(0, -1, 0), dir.clone().normalize()); this.cable.scale.y = Math.max(0.01, dir.length());
    this.hook.position.set(hk.x, hk.y, hk.z);
    for (const l of this.levers) { const v = this.lev?.[l.kind] || 0; l.g.rotation.set(l.kind === 'hoist' ? v * 0.5 : (this.lev?.trolley || 0) * 0.5, 0, l.kind === 'swing' ? -v * 0.5 : 0); }
  }
  idleTick() { this._draw(); }
  busy() { return false; }
  aimTargets() { return []; }
  finish() { if (this.carry) { this.carry.body.setBodyType(0, true); this.carry = null; } this.grip = [null, null]; super.finish(); }

  // ------------------------------------------------------------------ a scripted player
  // Takes both levers (left hand the swing, right the hoist). For each crate: swing over it, lower until the magnet
  // latches, lift clear of the tower, swing over the outline (judged with a skill-sized error), wait for the swing to
  // die down (practised players wait longer), lower to just above the tower and press the trigger on the hoist hand.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.live;
    const g = gaussOf(rnd), q = this.rootQ.clone();
    const B = {}; for (const key in BOT) B[key] = Math.max(0, bySkill(skill, BOT[key]));
    const hl = d.hand('left'), hr = d.hand('right');
    const at = (h, l) => this.kit.toWorld(l).sub(h.holdOffset.clone().applyQuaternion(q));
    await Promise.all([d.move('left', at(hl, [LEV[0].x, DESK_Y + KNOB_H, DESK_Z]), 0.5, q), d.move('right', at(hr, [LEV[1].x, DESK_Y + KNOB_H, DESK_Z]), 0.5, q)]);
    await Promise.all([d.set('left', 'grip', 1), d.set('right', 'grip', 1)]);
    await d.wait('right', 0.1);
    const g0 = { l: this.kit.toLocal(hl.holdPoint()), r: this.kit.toLocal(hr.holdPoint()) };
    const setLev = (sw, ho, tr = 0) => {
      hl.pos.copy(at(hl, [g0.l.x + clamp(sw, -1, 1) * LEV_T, DESK_Y + KNOB_H, g0.l.z + clamp(tr, -1, 1) * LEV_T])); hl.quat.copy(q); hl.aimPos.copy(hl.pos); hl.aimQuat.copy(hl.quat);
      hr.pos.copy(at(hr, [g0.r.x, DESK_Y + KNOB_H, g0.r.z + clamp(ho, -1, 1) * LEV_T])); hr.quat.copy(q); hr.aimPos.copy(hr.pos); hr.aimQuat.copy(hr.quat);
    };
    // drive: swing toward phi*, hook toward y*; done(when) decides when the step is over
    const drive = (phiT, yT, rT, done) => d.custom('right', (h, t, dt) => {
      if (!alive()) return true;
      const e = phiT - this.phi, wantW = clamp(e * B.gain, -WMAX, WMAX);
      const sw = clamp((wantW - this.w) / (AMAX * 0.25) + wantW / WMAX, -1, 1);
      const ho = clamp(-(yT - this.hy) / (VH * 0.25), -1, 1);
      const er = rT - this.rad, tr = Math.abs(er) < 0.0015 ? 0 : clamp(-er / (VT * 0.3), -1, 1);
      setLev(Math.abs(e) * this.rad < 0.0015 && Math.abs(this.w) < 0.02 ? 0 : sw, Math.abs(yT - this.hy) < 0.003 ? 0 : ho, tr);
      return done(e, t);
    });
    // high enough that a carried crate clears every stack and the tower
    const safe = () => Math.max(YD + 0.03, ...this.crates.filter(c => c !== this.carry).map(c => this.kit.toLocal(c.position).y + S / 2)) + S + 0.07;
    // the next crate: one not in the tower with nothing on top of it, the nearest round from the hook
    const free = () => this.crates.filter(c => !this._inTower(c) && c !== this.carry && !this.crates.some(o => o !== c && o !== this.carry && Math.hypot(o.position.x - c.position.x, o.position.z - c.position.z) < S * 0.6 && o.position.y > c.position.y + S * 0.5));
    let tries = 0;
    while (alive() && this.released < N && tries < 12) {
      tries++;
      await d.wait('right', B.think);
      const cand = free().sort((a, b) => Math.abs(this._ang(a) - this.phi) - Math.abs(this._ang(b) - this.phi));
      if (!cand.length) break;
      const c = cand[0], ca = this._ang(c), ea = (B.aim * 0.7 * g()) / R, cp = this.kit.toLocal(c.position), cr = Math.hypot(cp.x - MX, cp.z - MZ) + B.aim * 0.7 * B.depth * g();
      // over it (high), let the hook hang still, then down until the magnet latches
      await drive(ca + ea, Math.max(this.hy, safe()), cr, (e, t) => (Math.abs(e) * R < 0.004 && Math.abs(cr - this.rad) < 0.004 && Math.abs(this.w) < 0.03) || t > 8);
      await drive(ca + ea, this.hy, cr, (e, t) => Math.abs(this.sw) < B.calm * 1.5 || t > 4);
      await drive(ca + ea, YD, cr, (e, t) => !!this.carry || (this.hy <= this._floor(this.hookAt().x, this.hookAt().z, 0.03) + 0.002 && t > 0.6) || t > 6);
      if (!this.carry) { await drive(this.phi, safe(), this.rad, (e, t) => t > 0.8); continue; }
      const k = this.carry;
      // up, across, settle, down, let go
      await drive(this.phi, safe(), this.rad, (e, t) => this.hy >= safe() - 0.01 || t > 4);
      // where the magnet must hang so the crate (hanging a little off the magnet) is over the outline, judged with an error
      const hx = this.T.x - k.off.x, hz = this.T.z - k.off.z, ta = Math.atan2(hx - MX, hz - MZ) + B.aim * g() / R, tr = Math.hypot(hx - MX, hz - MZ) + B.aim * B.depth * g();
      await drive(ta, safe(), tr, (e, t) => (Math.abs(e) * R < 0.004 && Math.abs(this.w) < 0.03 && Math.abs(tr - this.rad) < 0.003) || t > 9);
      const top = YD + this.released * S + S + B.gap;
      await drive(ta, top, tr, (e, t) => Math.abs(this.hy - top) < 0.004 || t > 4);
      await drive(ta, top, tr, (e, t) => (Math.abs(this.sw) < B.calm && Math.abs(this.sv) < B.calm * 2) || t > 6 || this.rt > ROUND - 1.5);
      hr.trigger = 1; await d.wait('right', 0.1); hr.trigger = 0;
    }
    setLev(0, 0);
    await Promise.all([d.set('left', 'grip', 0), d.set('right', 'grip', 0)]);
  }
}

// CLAW CRANE: an Art Deco claw machine under the Crystal Dome: a chrome cabinet with teal glass, gold chevrons and a
// sunburst marquee, a pit of glass prize capsules, and a chute in the front-left corner. Take the joystick's knob (grip
// or trigger) and tilt it: the claw glides the way you push. Press the big gold button with your other hand, or pull the
// other button on the knob hand (trigger if you hold with the grip, grip if you hold with the trigger), and the claw
// drops, closes, lifts and carries its catch home to the chute by itself. Three drops; each one also drops on its own
// after 15 s.
// Real-life trick: from the front you judge left and right well and depth badly. Line up left/right from where you
// stand, then lean and look in through the side glass to line up the depth. Centre the claw over the middle of a capsule:
// the prongs close round it only when the hub is right over its middle. Small capsules need a truer drop than big ones.
// Here, an honest claw (said on the sign: no weak-claw tricks): the grip is fixed and full strength every time. If the hub
// comes down within the capsule's catch radius (big 3.5 cm, small 2.3 cm, gold 1.4 cm) the claw holds it all the way to
// the chute; a little further off, the prongs brush it and nudge it 1.5 cm away; further still, the claw closes on air.
// Nothing random anywhere: the prizes sit in the same places every turn.
// Points: a big capsule in the chute 25, a small one 33. ACE: the gold capsule in the chute.
// Layouts: Capsule Pit (a loose pile, the gold one in the middle of the back), Turntable (the prizes ride a slowly
// turning Deco plate: lead your drop), Ziggurat (stepped tiers that rise to the back, the gold one on the top step).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.35;
const FY = 0.9, IW = 0.36, CZ = -0.47, ID = 0.27;          // pit floor, inside half width, cabinet centre z, inside half depth
const TOPY = 1.74, HOME_Y = 1.5;                            // glass top, the claw hub's travel height
const CHUTE = { x: -0.265, z: CZ + 0.175, hw: 0.085 };      // the prize chute (front left), half width
const KNOB = [-0.07, 1.1, -0.08], BTN = [0.11, 1.04, -0.08];   // the joystick knob and the drop button (booth-local)
const TILT = 0.055, DEAD = 0.007, VMAX = 0.22;              // hand travel for full tilt (m), dead zone, claw speed (m/s)
const VDOWN = 0.5, VUP = 0.5, VHOME = 0.32, CLOSE = 0.45;   // drop and lift speed, homeward speed, close / open time (s)
const TRIES = 3, AUTO = 15;
const KINDS = { big: { r: 0.055, tol: 0.035, pts: 25 }, small: { r: 0.04, tol: 0.023, pts: 33 }, gold: { r: 0.038, tol: 0.014, pts: 0 } };
const BRUSH = 0.02, NUDGE = 0.015;
const P = (x, z, kind = 'big', y = 0) => ({ x, z, kind, y });
const TT = (tr, ta, kind = 'big') => ({ x: 0, z: 0, kind, tr, ta, tt: true });   // a prize riding the turntable (radius, angle)
const LAYOUTS = [
  { name: 'Capsule Pit', prizes: [P(-0.02, -0.33), P(0.14, -0.31, 'small'), P(0.29, -0.34), P(-0.27, -0.55, 'small'), P(-0.1, -0.5),
    P(0.07, -0.6, 'gold'), P(0.22, -0.5, 'small'), P(-0.2, -0.68), P(0.27, -0.67)] },
  { name: 'Turntable', table: { x: 0.08, z: CZ - 0.04, r: 0.21, w: 0.42 }, prizes: [TT(0.13, 0), TT(0.13, 1.57, 'small'), TT(0.13, 3.14), TT(0.13, 4.71, 'gold'),
    P(-0.25, -0.62, 'small'), P(-0.27, -0.44), P(0.3, -0.27, 'small')] },
  { name: 'Ziggurat', tiers: [[-0.47, 0.035], [-0.6, 0.07]], prizes: [P(-0.04, -0.33), P(0.18, -0.31, 'small'), P(0.3, -0.42), P(-0.25, -0.53),
    P(0.0, -0.53, 'small'), P(0.22, -0.54), P(-0.14, -0.67, 'small'), P(0.08, -0.67), P(0.28, -0.66, 'gold')] },
];
const BOT = { aim: [0.027, 0.019, 0.0105], depth: [1.5, 1.55, 1.3], gain: [2.5, 3.5, 5], settle: [0.006, 0.004, 0.0025], lead: [0.6, 0.85, 1], think: [0.8, 0.5, 0.3] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };

export default class ClawCrane extends Booth {
  static info = {
    id: 'claw', name: 'Claw Crane', icon: 'claw',
    how: 'Tilt the joystick, press the gold button to drop. Honest claw: if it closes round a prize, it holds it!', ace: 'Win the gold capsule',
    tip: 'Line up left and right from the front, then lean and look through the side glass for depth.',
    items: 1, shell: false, wrap: 1.2, throwZ: -50, tray: 'side',
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.root.updateMatrixWorld(true);
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.tiers = L.tiers || [];
    const x0 = -IW, x1 = IW, z0 = CZ - ID, z1 = CZ + ID;
    // ---- the cabinet: a stepped chrome base, the pit, teal glass in chrome frames, a sunburst marquee
    k.box(2 * IW + 0.14, FY - 0.04, 2 * ID + 0.14, [0, (FY - 0.04) / 2, CZ], p.dark, { collide: true, mat: 'metal' });
    for (let i = 0; i < 3; i++) k.box(2 * IW + 0.2 - i * 0.03, 0.05, 2 * ID + 0.2 - i * 0.03, [0, 0.025 + i * 0.05, CZ], i % 2 ? p.gold : p.metal, {});
    for (let i = 0; i < 7; i++) { const x = -0.27 + i * 0.09; k.box(0.012, 0.45, 0.006, [x, 0.5, z1 + 0.072], i % 2 ? p.gold : p.teal, { rot: [0, 0, (i - 3) * 0.06], ground: false }); }
    k.box(2 * IW, 0.03, 2 * ID, [0, FY - 0.015, CZ], p.cloth1, { ground: false });
    for (const [z, h] of this.tiers) k.box(2 * IW, h, z - z0, [0, FY + h / 2, (z + z0) / 2], h > 0.05 ? p.gold : p.teal, { ground: false });
    for (let i = 0; i < 6; i++) k.box(0.05, 0.004, 0.012, [-0.3 + i * 0.12, FY + 0.002, z1 - 0.03], p.gold, { rot: [0, 0.6 * (i % 2 ? 1 : -1), 0], ground: false });
    // the chute: a chrome box with a gold lip, open into the pit, a door at the front
    const C = CHUTE;
    for (const [w, d, x, z] of [[2 * C.hw, 0.012, C.x, C.z - C.hw], [0.012, 2 * C.hw, C.x + C.hw, C.z]]) k.box(w, 0.12, d, [x, FY + 0.06, z], p.glass, { ground: false });
    k.box(2 * C.hw + 0.02, 0.012, 0.012, [C.x, FY + 0.12, C.z - C.hw], p.gold, { ground: false });
    k.box(0.012, 0.012, 2 * C.hw + 0.02, [C.x + C.hw, FY + 0.12, C.z], p.gold, { ground: false });
    k.box(2 * C.hw - 0.01, 2 * C.hw - 0.01, 0.01, [C.x, 0.55, z1 + 0.072], p.trim, { ground: false });
    k.box(2 * C.hw, 0.02, 0.012, [C.x, 0.55 + C.hw + 0.01, z1 + 0.074], p.gold, { ground: false });
    // glass walls and frame posts
    for (const s of [-1, 1]) {
      k.box(0.006, TOPY - FY, 2 * ID, [s * (IW + 0.006), (TOPY + FY) / 2, CZ], p.glass, { ground: false });
      k.colBox(0.02, TOPY - FY, 2 * ID, [s * (IW + 0.01), (TOPY + FY) / 2, CZ], null, 'glass');
      for (const z of [z0, z1]) k.box(0.03, TOPY - FY + 0.06, 0.03, [s * (IW + 0.015), (TOPY + FY) / 2, z], p.metal, { ground: false });
    }
    k.box(2 * IW, TOPY - FY, 0.006, [0, (TOPY + FY) / 2, z0 - 0.006], p.glass, { ground: false });
    k.box(2 * IW, 0.3, 0.006, [0, FY + 0.15, z1 + 0.006], p.glass, { ground: false });
    k.box(2 * IW + 0.08, 0.06, 2 * ID + 0.08, [0, TOPY + 0.03, CZ], p.metal, { ground: false });
    k.box(2 * IW + 0.08, 0.3, 0.05, [0, TOPY + 0.2, z1 + 0.02], p.dark, { ground: false });
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.3; k.box(0.014, 0.22, 0.008, [Math.sin(a) * 0.13, TOPY + 0.07 + Math.cos(a) * 0.13, z1 + 0.05], i % 2 ? p.gold : p.cream, { rot: [0, 0, -a], ground: false }); }
    k.cyl(0.07, 0.07, 0.01, [0, TOPY + 0.07, z1 + 0.05], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
    for (let i = 0; i < 12; i++) k.sphere(0.012, [-IW + 0.03 + i * (2 * IW - 0.06) / 11, TOPY + 0.36, z1 + 0.04], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    // the control panel: a sloped chrome desk with the joystick base and the drop button
    k.box(2 * IW + 0.14, 0.12, 0.2, [0, FY + 0.06, z1 + 0.13], p.metal, { rot: [0.25, 0, 0], collide: true, mat: 'metal' });
    k.box(0.2, 0.004, 0.12, [0, FY + 0.125, z1 + 0.13], p.dark, { rot: [0.25, 0, 0], ground: false });
    k.cyl(0.03, 0.035, 0.03, [KNOB[0], FY + 0.13, KNOB[2]], p.gold, { seg: 14, ground: false });
    k.cyl(0.042, 0.046, 0.025, [BTN[0], BTN[1] - 0.03, BTN[2]], p.metal, { seg: 18, ground: false });
    this.btnMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.022, 20), new THREE.MeshBasicMaterial({ color: p.gold }));
    this.btnMesh.position.set(...BTN); this.root.add(this.btnMesh);
    // the joystick: a chrome stick and a red knob, tilting about its base
    this.stick = new THREE.Group(); this.stick.position.set(KNOB[0], FY + 0.14, KNOB[2]); this.root.add(this.stick);
    const sm = this.game.material(0, 'vertex');
    this.stick.add(new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.008, 0.01, KNOB[1] - FY - 0.14, 10), color: p.metal, pos: [0, (KNOB[1] - FY - 0.14) / 2, 0] },
      { geom: new THREE.SphereGeometry(0.026, 16, 12), color: p.red, pos: [0, KNOB[1] - FY - 0.14, 0] },
    ]), sm));
    // ---- the gantry, the cable and the claw (drawn by us, no physics: the claw's grip is a fixed rule)
    this.gantry = new THREE.Mesh(merged([
      { geom: new THREE.BoxGeometry(2 * IW, 0.025, 0.025), color: p.metal },
      { geom: new THREE.BoxGeometry(0.07, 0.04, 0.06), color: p.gold, pos: [0, -0.02, 0] },
    ]), sm);
    this.cable = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 1, 5).translate(0, -0.5, 0), this.game.material(p.dark, 'matte'));
    this.hub = new THREE.Group();
    this.hub.add(new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.022, 0.03, 0.04, 14), color: p.metal, pos: [0, 0.02, 0] },
      { geom: new THREE.TorusGeometry(0.03, 0.004, 5, 16), color: p.gold, rot: [Math.PI / 2, 0, 0] },
    ]), sm));
    this.prongs = [0, 1, 2].map(i => {
      const g = new THREE.Group(); g.rotation.y = i * Math.PI * 2 / 3;
      const arm = new THREE.Group(); arm.position.set(0, 0, 0.024); g.add(arm);
      arm.add(new THREE.Mesh(merged([
        { geom: new THREE.BoxGeometry(0.01, 0.07, 0.006), color: p.metal, pos: [0, -0.035, 0] },
        { geom: new THREE.BoxGeometry(0.012, 0.008, 0.02), color: p.gold, pos: [0, -0.07, -0.008] },
      ]), sm));
      this.hub.add(g); return arm;
    });
    this.root.add(this.gantry, this.cable, this.hub);
    // ---- the turntable (Turntable layout)
    if (L.table) {
      const T = L.table;
      this.table = new THREE.Mesh(merged([
        { geom: new THREE.CylinderGeometry(T.r, T.r, 0.02, 32), color: p.teal },
        ...[0, 1, 2, 3, 4, 5].map(i => ({ geom: new THREE.BoxGeometry(0.012, 0.003, 2 * T.r * 0.9), color: p.gold, pos: [0, 0.011, 0], rot: [0, i * Math.PI / 6, 0] })),
      ]), sm);
      this.table.position.set(T.x, FY + 0.01, T.z); this.root.add(this.table);
    }
    // ---- the capsules: a coloured cup under a clear dome
    const cols = [p.red, p.blue, p.teal, p.purple, p.pink, p.green];
    this.prizes = L.prizes.map((q, i) => {
      const K = KINDS[q.kind], col = q.kind === 'gold' ? p.gold : cols[i % cols.length];
      const m = new THREE.Mesh(merged([
        { geom: new THREE.SphereGeometry(K.r, 18, 9, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), color: col },
        { geom: new THREE.SphereGeometry(K.r * 0.97, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2), color: q.kind === 'gold' ? p.bulb : p.glass },
        { geom: new THREE.TorusGeometry(K.r, 0.003, 4, 20), color: q.kind === 'gold' ? p.cream : p.gold, rot: [Math.PI / 2, 0, 0] },
      ]), sm);
      this.root.add(m);
      return { ...q, ...K, i, m };
    });
    this.onStep(dt => this._step(dt));
    this.deco();
  }
  // ---- round six: an alcove of the Crystal Dome behind the machine (a stepped niche, teal glass, a big sunburst), the
  // canyon beyond, pylons either side, a Deco rug, and more chrome on the cabinet itself (all outside the glass)
  deco() {
    const k = this.kit, p = this.pal, z0 = CZ - ID, z1 = CZ + ID, ox = IW + 0.07;
    decoCanyon(k, p, { x0: -1.9, x1: 1.9, z: -2.15, h: 3.0, seed: 29 + this.variant, towers: [[-1.2, 4.0], [1.3, 3.6]] });
    // the alcove: a cream wall with three setbacks, teal glass pilasters, a sunburst over the machine
    const wz = -1.45;
    k.box(2.3, 2.5, 0.12, [0, 1.25, wz], p.cream, { shade: 0.12 });
    for (let j = 0; j < 3; j++) { k.box(1.7 - j * 0.5, 0.18, 0.14, [0, 2.59 + j * 0.18, wz], j % 2 ? p.white : p.cream, { shade: 0.1 }); k.box(1.72 - j * 0.5, 0.025, 0.15, [0, 2.68 + j * 0.18, wz], p.gold, {}); }
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
      const x = s * (0.62 + i * 0.36);
      k.box(0.16, 1.9, 0.02, [x, 1.15, wz + 0.07], p.accent, { glow: i === 0, ground: false });
      for (let j = 0; j < 4; j++) k.box(0.18, 0.02, 0.025, [x, 0.4 + j * 0.5, wz + 0.075], p.gold, { ground: false });
    }
    for (let i = 0; i < 17; i++) {
      const a = Math.PI * (i + 0.5) / 17, l = (i % 2 ? 0.42 : 0.6) * decoJit(i, 0.06);
      k.box(0.03, l, 0.014, [Math.cos(a) * (0.2 + l / 2), 2.15 + Math.sin(a) * (0.2 + l / 2), wz + 0.07], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
    }
    k.cyl(0.2, 0.2, 0.03, [0, 2.15, wz + 0.08], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false });
    k.cyl(0.13, 0.13, 0.035, [0, 2.15, wz + 0.085], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false, glow: true });
    for (const s of [-1, 1]) decoPylon(k, p, s * 0.95, -0.85, 2.2);
    // the rug: a round mosaic under the machine, a gold ring and a teal band
    k.cyl(0.95, 0.95, 0.008, [0, 0.004, CZ + 0.15], p.trim, { seg: 40, ground: false });
    k.torus(0.88, 0.012, [0, 0.009, CZ + 0.15], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 4, ground: false });
    k.torus(0.74, 0.02, [0, 0.009, CZ + 0.15], p.teal, { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 4, ground: false });
    // the cabinet: gold chevrons down the sides, a kick plate, stepped finials on the four top corners
    for (const s of [-1, 1]) for (let j = 0; j < 4; j++) for (const t of [-1, 1]) k.box(0.006, 0.02, 0.14, [s * (ox + 0.003), 0.3 + j * 0.13, CZ + t * 0.05], p.gold, { rot: [t * 0.6, 0, 0], ground: false });
    for (const s of [-1, 1]) k.box(0.006, 0.5, 0.02, [s * (ox + 0.003), 0.5, CZ - 0.22], p.accent, { glow: true, ground: false }), k.box(0.006, 0.5, 0.02, [s * (ox + 0.003), 0.5, CZ + 0.22], p.accent, { glow: true, ground: false });
    k.box(2 * IW + 0.1, 0.04, 0.01, [0, 0.19, z1 + 0.074], p.gold, { ground: false });
    for (const sx of [-1, 1]) for (const z of [z0]) {
      for (let j = 0; j < 3; j++) k.box(0.06 - j * 0.015, 0.04, 0.06 - j * 0.015, [sx * (IW + 0.03), TOPY + 0.08 + j * 0.04, z], j % 2 ? p.gold : p.white, { ground: false });
      k.sphere(0.018, [sx * (IW + 0.03), TOPY + 0.2, z], p.gold, { seg: 8 });
      k.sphere(0.02, [sx * (IW + 0.02), TOPY + 0.375, z1 + 0.02], p.accent, { glow: true, seg: 8 });
    }
    // the marquee's crown: three setbacks and a spire with a teal glass tip
    for (let j = 0; j < 3; j++) k.box(0.56 - j * 0.16, 0.05, 0.06, [0, TOPY + 0.395 + j * 0.05, z1 + 0.02], j % 2 ? p.gold : p.trim, { ground: false });
    k.cyl(0.005, 0.014, 0.14, [0, TOPY + 0.59, z1 + 0.02], p.gold, { seg: 6 });
    k.sphere(0.022, [0, TOPY + 0.67, z1 + 0.02], p.accent, { glow: true, seg: 8 });
  }

  makeItem() {
    const t = this.kit.thing(new THREE.SphereGeometry(0.01, 4, 3), 0xffffff, KNOB, { type: 'ball', r: 0.01 }, { mass: 0.05 });
    t.mesh.visible = false;
    return this.item(t, { kind: 'handle', tool: true, radius: 0.04 });
  }
  _buildTray() { return new THREE.Group(); }
  slotPos() { return this.kit.toWorld(KNOB); }

  // where a prize stands now (booth-local), the turntable turning it round
  prizeAt(q, t = this.clock) {
    const T = this.L.table;
    if (q.off) return { x: q.ox, z: q.oz, y: q.oy };
    if (q.tt) {
      const a = q.ta + T.w * t;
      return { x: T.x + Math.cos(a) * q.tr, z: T.z - Math.sin(a) * q.tr, y: FY + 0.02 + q.r };
    }
    return { x: q.x + (q.dx || 0), z: q.z + (q.dz || 0), y: this._ground(q.x, q.z) + q.r };
  }
  _ground(x, z) { let y = FY; for (const [tz, h] of this.tiers) if (z < tz) y = Math.max(y, FY + h); return y; }
  _onTable(q) { return !!q.tt; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.clock = 0; this.try = 0; this.phase = 'wait'; this.pt = 0; this.won = []; this.grip = [null, null];
    this.claw = { x: CHUTE.x, z: CHUTE.z, y: HOME_Y, open: 1 }; this.carry = null; this.vel = [0, 0];
    for (const q of this.prizes) { q.off = false; q.dx = 0; q.dz = 0; q.m.visible = true; q.fall = null; }
    this.detail = '';
    this._draw();
  }

  // ------------------------------------------------------------------ hands: the knob and the button
  _hands() {
    for (const h of this.game.input.hands) {
      const g = this.grip[h.index];
      if (g) {
        if (!h.connected || h.up(g.btn) || this.state !== 'play') { this.grip[h.index] = null; continue; }
        const other = g.btn === 'grip' ? 'trigger' : 'grip';
        if (h.down(other)) this._press();
        continue;
      }
      if (this.state !== 'play' || !h.connected) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      const hp = this.kit.toLocal(h.holdPoint());
      const nearBtn = Math.hypot(hp.x - BTN[0], hp.z - BTN[2]) < 0.06 && hp.y < BTN[1] + 0.09;
      if (nearBtn && (btn || hp.y < BTN[1] + 0.012)) { if (!h._onBtn) this._press(); h._onBtn = true; continue; }
      h._onBtn = nearBtn && h._onBtn;
      if (!btn || (btn === 'trigger' && this.game.ui?.wants?.(h))) continue;
      if (Math.hypot(hp.x - KNOB[0], hp.y - KNOB[1], hp.z - KNOB[2]) > 0.12) continue;
      this.grip[h.index] = { btn, x: hp.x, z: hp.z };
      h.pulse(0.3, 25);
      this.game.audio?.play('pick', { pos: h.holdPoint() });
      if (this.phase === 'wait') this._nextTry();
    }
  }
  _press() {
    this.btnMesh.position.y = BTN[1] - 0.008; this.later(0.2, () => { this.btnMesh.position.y = BTN[1]; });
    if (this.phase !== 'move') return;
    this.phase = 'down'; this.pt = 0;
    this.game.audio?.play('tick', { pos: this.kit.toWorld(BTN) });
    for (const h of this.game.input.hands) if (this.grip[h.index]) h.pulse(0.4, 40);
  }
  _nextTry() {
    if (this.try >= TRIES) { this.phase = 'over'; this.later(0.3, () => this.clear()); return; }
    this.try++; this.phase = 'move'; this.pt = 0;
    this.game.audio?.play('ding', { pos: this.kit.toWorld([0, TOPY, CZ]), strength: 0.4 });
    this.game.fx?.say?.(`Drop ${this.try} of ${TRIES}`, this.kit.toWorld([0, TOPY + 0.5, CZ + ID]));
  }
  tilt() {
    const h = this.game.input.hands.find(h => this.grip[h.index]);
    if (!h) return [0, 0];
    const g = this.grip[h.index], l = this.kit.toLocal(h.holdPoint());
    let tx = l.x - g.x, tz = l.z - g.z; const m = Math.hypot(tx, tz);
    if (m > TILT) { tx *= TILT / m; tz *= TILT / m; }
    return [tx, tz];
  }

  // ------------------------------------------------------------------ the machine (120 Hz)
  _step(dt) {
    if (this.state !== 'play') { this._draw(); return; }
    this.clock += dt; this.pt += dt;
    const c = this.claw;
    const [tx, tz] = this.tilt(), m = Math.hypot(tx, tz);
    this.stick.rotation.set(tz / TILT * 0.35, 0, -tx / TILT * 0.35);
    if (this.phase === 'move') {
      const k = m > DEAD ? (m - DEAD) / (TILT - DEAD) * VMAX / m : 0;
      c.x = clamp(c.x + tx * k * dt, -IW + 0.035, IW - 0.035); c.z = clamp(c.z + tz * k * dt, CZ - ID + 0.035, CZ + ID - 0.035);
      if (this.pt > AUTO) this._press();
    } else if (this.phase === 'down') {
      const stop = this._stopY(c.x, c.z);
      c.y = Math.max(stop, c.y - VDOWN * dt);
      if (c.y <= stop + 1e-6) { this.phase = 'close'; this.pt = 0; this.game.audio?.play('metal', { pos: this.kit.toWorld([c.x, c.y, c.z]), strength: 0.3 }); }
    } else if (this.phase === 'close') {
      c.open = Math.max(0, 1 - this.pt / CLOSE);
      if (this.pt >= CLOSE) { this._grab(); this.phase = 'up'; this.pt = 0; }
    } else if (this.phase === 'up') {
      c.y = Math.min(HOME_Y, c.y + VUP * dt);
      if (c.y >= HOME_Y) { this.phase = 'home'; this.pt = 0; }
    } else if (this.phase === 'home') {
      const dx = CHUTE.x - c.x, dz = CHUTE.z - c.z, d = Math.hypot(dx, dz), s = Math.min(d, VHOME * dt);
      if (d > 1e-6) { c.x += dx / d * s; c.z += dz / d * s; }
      if (d < 1e-4) { this.phase = 'open'; this.pt = 0; }
    } else if (this.phase === 'open') {
      c.open = Math.min(1, this.pt / CLOSE);
      if (this.carry && this.pt > 0.15) { const q = this.carry; this.carry = null; q.fall = { y: q.oy, v: 0 }; }
      if (this.pt >= CLOSE + 0.3) this._nextTry();
    }
    if (this.carry) { const q = this.carry; q.ox = c.x; q.oz = c.z; q.oy = c.y - 0.075 - q.r * 0.4; }
    for (const q of this.prizes) if (q.fall) {
      q.fall.v += 3.71 * dt; q.oy -= q.fall.v * dt;
      if (q.oy < FY - 0.2) { q.fall = null; q.m.visible = false; this._won(q); }
    }
    this._draw();
  }
  // the claw comes down until its prongs sit round whatever is under the hub
  _stopY(x, z) {
    let y = this._ground(x, z) + 0.075;
    if (this.L.table) { const T = this.L.table; if (Math.hypot(x - T.x, z - T.z) < T.r) y = Math.max(y, FY + 0.02 + 0.075); }
    for (const q of this.prizes) {
      if (q.off) continue;
      const a = this.prizeAt(q), d = Math.hypot(x - a.x, z - a.z);
      if (d < q.r + 0.03) y = Math.max(y, a.y + q.r * (d < q.tol ? 0.55 : 1.0) + 0.045);
    }
    return y;
  }
  _grab() {
    const c = this.claw; let best = null, bd = 1;
    for (const q of this.prizes) {
      if (q.off) continue;
      const a = this.prizeAt(q), d = Math.hypot(c.x - a.x, c.z - a.z);
      if (d < bd) { bd = d; best = q; }
    }
    this.log.push({ ev: 'grab', off: best ? +(bd * 100).toFixed(1) : -1, kind: best?.kind, t: +this.turnTime.toFixed(2) });
    if (!best || bd > best.r + BRUSH) { this.game.audio?.play('nope', { pos: this.kit.toWorld([c.x, c.y, c.z]), strength: 0.3 }); return; }
    const a = this.prizeAt(best), at = this.kit.toWorld([a.x, a.y + 0.08, a.z]);
    if (bd <= best.tol) {
      best.off = true; best.ox = a.x; best.oz = a.z; best.oy = a.y; this.carry = best;
      this.game.audio?.play('pop', { pos: at, strength: 0.5 });
      for (const h of this.game.input.hands) if (this.grip[h.index]) h.pulse(0.6, 60);
      return;
    }
    // a brush: the prongs push it a little away from the hub (only on solid ground; on the turntable it rides on)
    if (!this._onTable(best)) {
      const dx = a.x - c.x, dz = a.z - c.z, l = Math.hypot(dx, dz) || 1;
      best.dx = clamp((best.dx || 0) + dx / l * NUDGE, -IW + best.r - best.x, IW - best.r - best.x);
      best.dz = clamp((best.dz || 0) + dz / l * NUDGE, CZ - ID + best.r - best.z, CZ + ID - best.r - best.z);
    }
    this.game.audio?.play('plastic', { pos: at, strength: 0.4 });
    this.game.fx?.say?.('So close! Centre it', at);
    for (const h of this.game.input.hands) if (this.grip[h.index]) h.pulse(0.25, 30);
  }
  _won(q) {
    const at = this.kit.toWorld([CHUTE.x, FY + 0.25, CHUTE.z]);
    this.won.push(q.kind);
    this.game.audio?.play('bell', { pos: at, strength: 0.6 });
    this.game.fx?.burst?.('confetti', at, q.kind === 'gold' ? this.pal.gold : this.pal.teal);
    if (q.kind === 'gold') { this.makeAce(at); }
    else this.award(q.pts, q.kind === 'small' ? 'small prize' : 'prize', at);
    this.detail = `${this.won.length} prize${this.won.length > 1 ? 's' : ''}${this.won.includes('gold') ? ', the gold capsule!' : ''}`;
  }
  _draw() {
    const c = this.claw || { x: CHUTE.x, z: CHUTE.z, y: HOME_Y, open: 1 };
    this.gantry.position.set(0, TOPY - 0.03, c.z);
    this.hub.position.set(c.x, c.y, c.z);
    this.cable.position.set(c.x, TOPY - 0.04, c.z); this.cable.scale.y = Math.max(0.01, TOPY - 0.04 - c.y - 0.04);
    for (const a of this.prongs) a.rotation.x = 0.12 + 0.5 * c.open;
    if (this.table) this.table.rotation.y = this.L.table.w * (this.clock || 0);
    for (const q of this.prizes) { if (!q.m.visible) continue; const a = this.prizeAt(q); q.m.position.set(a.x, a.y, a.z); }
  }
  idleTick() { this._draw(); }
  busy() { return false; }
  aimTargets() { return []; }
  finish() { this.grip = [null, null]; super.finish(); }

  // ------------------------------------------------------------------ a scripted player
  // Takes the knob, picks a prize (young kids the nearest big one; casual players bank a prize and try the gold on the
  // last drop; practised players go for gold first), and steers the claw over where they judge its middle to be: their
  // judgement is off by a skill-sized amount, more in depth than left/right. On the turntable they lead the drop by
  // the time the claw takes to come down. Then the button with the knob hand's other finger.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd), h = d.hand(side), q = this.rootQ.clone();
    const S = {}; for (const key in BOT) S[key] = Math.max(0, bySkill(skill, BOT[key]));
    const handAt = l => this.kit.toWorld(l).sub(h.holdOffset.clone().applyQuaternion(q));
    await d.move(side, handAt(KNOB), 0.5, q);
    await d.set(side, 'grip', 1);
    await d.wait(side, 0.1);
    const g0 = this.kit.toLocal(h.holdPoint());
    while (alive() && this.phase !== 'over') {
      while (alive() && this.phase !== 'move') await d.wait(side, 0.1);
      if (!alive()) break;
      await d.wait(side, S.think);
      const left = this.prizes.filter(p => !p.off), last = this.try === TRIES;
      const gold = left.find(p => p.kind === 'gold');
      const c = this.claw, dist = p => { const a = this.prizeAt(p); return Math.hypot(a.x - c.x, a.z - c.z); };
      let pick;
      if (gold && skill >= 0.45 && last) pick = gold;
      else {
        const pool = left.filter(p => p.kind !== 'gold' && (skill < 0.45 ? p.kind === 'big' : true));
        pick = (pool.length ? pool : left).sort((a, b) => (skill < 0.45 ? dist(a) - dist(b) : (skill < 0.8 ? a.pts - b.pts : b.pts - a.pts) || dist(a) - dist(b)))[0];
      }
      if (!pick) break;
      const ex = S.aim * g(), ez = S.aim * S.depth * g();
      const descent = (HOME_Y - this._stopY(this.prizeAt(pick).x, this.prizeAt(pick).z)) / VDOWN + CLOSE;
      let settled = 0;
      await d.custom(side, (hh, t, dt) => {
        if (!alive() || this.phase !== 'move') return true;
        const tl = this.clock + descent * S.lead, a = this.prizeAt(pick, tl), a2 = this.prizeAt(pick, tl + 0.05), ax = a.x + ex, az = a.z + ez;
        const vx = clamp((a2.x - a.x) / 0.05 + (ax - c.x) * S.gain, -VMAX, VMAX), vz = clamp((a2.z - a.z) / 0.05 + (az - c.z) * S.gain, -VMAX, VMAX);
        const sp = Math.hypot(vx, vz), m = sp > 0.002 ? DEAD + sp / VMAX * (TILT - DEAD) : 0;
        const tx = sp > 0.002 ? vx / sp * m : 0, tz = sp > 0.002 ? vz / sp * m : 0;
        hh.pos.copy(handAt([g0.x + tx, KNOB[1], g0.z + tz])); hh.quat.copy(q); hh.aimPos.copy(hh.pos); hh.aimQuat.copy(hh.quat);
        if (Math.hypot(ax - c.x, az - c.z) < S.settle) settled += dt; else settled = 0;
        if (settled > 0.15) { hh.trigger = 1; hh.pos.copy(handAt([g0.x, KNOB[1], g0.z])); return true; }
        return false;
      });
      await d.wait(side, 0.1);
      await d.set(side, 'trigger', 0);
    }
    await d.set(side, 'grip', 0);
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

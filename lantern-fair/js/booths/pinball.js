// DECO PINBALL: an Art Deco pinball table under the Crystal Dome, standing at chest height in front of you and sloping
// up and away. Pull the chrome plunger knob back toward you (grip or trigger) and let go to shoot the ball up the lane;
// the left hand's trigger or grip flips the left flipper, the right hand's the right one (the hand holding the plunger
// doesn't flip). Light the five letters A-S-T-R-A. Three balls, 40 seconds from the first launch.
// Real-life trick: don't slap at every ball. Good players let the ball come down onto the flipper and flip a moment
// LATE to send it across the table, EARLY to send it up the same side: where the ball sits on the flipper when it
// fires decides the angle. A flipper held up stops a ball (a cradle) so you can aim the next shot.
// Here: the ball, flippers, bumpers and targets are a deterministic 2D simulation in the table's plane (8 substeps of
// every 120 Hz physics step, so nothing tunnels), with the low gravity of Mars along a 35 degree slope (2.1 m/s2): a
// calm ball that hangs at the top. A one-way gate lets the plunged ball out of its lane. A ball that stops dead
// anywhere off the flippers gets a puff of air.
// Points: a letter 12, a pop bumper 1 (non-ACE turns cap at 99). ACE: light all five letters.
// Layouts: Skyline Lanes (five rollover lanes across the top, the letters light when the ball rolls down through them,
// three pop bumpers below), Sunburst (five small stand-up targets on an arc round a big sunburst bumper; they light in
// order, A first, and only the softly glowing next one counts), Chevron Drops (five narrow drop targets in a V across
// the middle that fall away only when hit firmly, above 1.2 m/s; two bumpers at the top, kicking slingshots).
import { THREE, V3, Q, clamp, makeCanvas, FONT, hex } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.42;
const ALPHA = 35 * Math.PI / 180, SA = Math.sin(ALPHA), CA = Math.cos(ALPHA);
const Y0 = 0.98, Z0 = 0.0;                                   // the table's bottom edge (booth-local)
const G = 3.71 * SA, BR = 0.016, SUB = 8, VMAX = 3.2;        // gravity along the table, ball radius
const HW = 0.28, LEN = 0.95, LANE = 0.22;                    // half width, length, the shooter lane's wall (u)
const PX = 0.115, PY = 0.13, FL = 0.08, FR = 0.011, REST = 0.49, UP = 0.49, W_UP = 20, W_DN = 12;   // flippers
const PULL = 0.07, VPLUNGE = 3.0;                            // plunger travel (m), launch speed at full pull
const ROUND = 40, BALLS = 3, LETTER = 12;
const WORD = 'ASTRA';
const E_WALL = 0.45, E_FLIP = 0.25;

const arc = (cx, cy, R, a0, a1, n = 6) => [...Array(n + 1).keys()].map(i => { const a = a0 + (a1 - a0) * i / n; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
const LAYOUTS = [
  { name: 'Skyline Lanes', kind: 'lane',
    letters: [-0.16, -0.08, 0, 0.08, 0.16].map(u => ({ u, v: 0.8 })),
    posts: [-0.2, -0.12, -0.04, 0.04, 0.12, 0.2].map(u => [u, 0.75, u, 0.86]),
    bumpers: [[-0.1, 0.56, 0.03], [0.1, 0.56, 0.03], [0, 0.44, 0.03]] },
  { name: 'Sunburst', kind: 'stand', order: true, firm: 0.4, half: 0.018,
    letters: [150, 120, 90, 60, 30].map(d => { const a = d * Math.PI / 180; return { u: 0.18 * Math.cos(a), v: 0.56 + 0.18 * Math.sin(a), t: a + Math.PI / 2 }; }),
    bumpers: [[0, 0.56, 0.05], [-0.15, 0.38, 0.024], [0.15, 0.38, 0.024]] },
  { name: 'Chevron Drops', kind: 'drop', sling: 0.45, firm: 1.2, half: 0.013,
    letters: [[-0.16, 0.47], [-0.08, 0.53], [0, 0.59], [0.08, 0.53], [0.16, 0.47]].map(([u, v]) => ({ u, v, t: 0 })),
    bumpers: [[-0.09, 0.79, 0.03], [0.09, 0.79, 0.03]] },
];
// scripted players: flip timing error (s), chance to miss a ball, how much they aim for unlit letters, plunger pull
const BOT = { sd: [0.07, 0.02, 0.006], lapse: [0.4, 0.1, 0.02], aim: [0, 0.6, 1], pull: [0.75, 0.9, 0.97] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const T = (u, v, h = 0) => [u, Y0 + v * SA + h * CA, Z0 - v * CA + h * SA];   // table (u, v, height) -> booth-local
const TROT = c => [ALPHA - Math.PI / 2, 0, c];

export default class DecoPinball extends Booth {
  static info = {
    id: 'pinball', name: 'Deco Pinball', icon: 'pinball',
    how: 'Pull the plunger back and let go. Left and right triggers flip. Light A-S-T-R-A!', ace: 'Light all five letters',
    tip: 'Let the ball come down onto the flipper: flip late to send it across, early to send it up the same side.',
    items: 1, shell: false, wrap: 1.4, throwZ: -50, tray: 'side',
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    // ---- colliders of the table (u, v): walls, corners, the lane and its one-way gate, guides, posts, bumpers, targets
    const segs = this.segs = [];
    const seg = (a, b, o = {}) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); segs.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], nx: -dy / l, ny: dx / l, rad: 0, e: E_WALL, kick: 0, ...o }); };
    const poly = (pts, o) => { for (let i = 0; i < pts.length - 1; i++) seg(pts[i], pts[i + 1], o); };
    poly([[-HW, 0], [-HW, LEN - 0.1], ...arc(-HW + 0.1, LEN - 0.1, 0.1, Math.PI, Math.PI / 2).slice(1), [HW - 0.1, LEN], ...arc(HW - 0.1, LEN - 0.1, 0.1, Math.PI / 2, 0).slice(1), [HW, 0]]);
    seg([LANE, 0], [LANE, 0.7]);
    seg([LANE, 0.032], [HW, 0.032]);                                           // the plunger's face
    seg([LANE, 0.7], [HW, 0.775], { one: true });                              // gate: out of the lane, never back in
    seg([-HW, 0.27], [-PX, PY], { kind: L.sling ? 'sling' : null, kick: L.sling || 0 });
    seg([PX, PY], [LANE, 0.27], { kind: L.sling ? 'sling' : null, kick: L.sling || 0 });
    for (const q of L.posts || []) seg([q[0], q[1]], [q[2], q[3]], { rad: 0.005 });
    this.bumpers = L.bumpers.map(([x, y, R], i) => ({ x, y, R, i }));
    this.targets = [];   // (the base's moving-target list stays empty: everything here is drawn by us)
    this.lets = L.letters.map((q, i) => {
      const o = { ...q, i };
      if (L.kind !== 'lane') { const c = Math.cos(q.t), s = Math.sin(q.t), h = L.half || 0.026; o.seg = { ax: q.u - c * h, ay: q.v - s * h, bx: q.u + c * h, by: q.v + s * h, rad: 0.006, e: 0.35, kick: 0, kind: 'letter', i }; }
      return o;
    });
    this.zero = { aL: -REST, aR: -REST };

    // ---- the cabinet: Deco legs, a dark body with gold chevrons, chrome rails, a backbox with a sunburst
    const bot = T(0, 0, -0.06), top = T(0, LEN, -0.06);
    k.box(0.68, 0.05, 1.0, [0, (bot[1] + top[1]) / 2, (bot[2] + top[2]) / 2], p.dark, { rot: [ALPHA, 0, 0] });
    for (const [z, y] of [[bot[2] - 0.06, bot[1] - 0.04], [top[2] + 0.06, top[1] - 0.04]]) for (const s of [-1, 1]) k.box(0.05, y, 0.05, [s * 0.3, y / 2, z], p.metal, { collide: true, mat: 'metal' });
    k.box(0.6, 0.38, 0.62, [0, bot[1] - 0.25, (bot[2] + top[2]) / 2 - 0.05], p.dark, { collide: true, mat: 'wood' });
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.box(0.12, 0.018, 0.012, [s * 0.05, bot[1] - 0.12 - i * 0.07, bot[2] - 0.03], p.gold, { rot: [0, 0, s * 0.6] });
    k.box(HW * 2 + 0.04, LEN + 0.04, 0.02, T(0, LEN / 2, -0.011), p.cream, { rot: TROT(0), ground: false });
    k.box(LANE * 2 - 0.02, 0.5, 0.003, T(-0.01, 0.48, 0.0005), p.teal, { rot: TROT(0), ground: false, shade: 0 });
    for (let i = 0; i < 3; i++) k.box(0.05, 0.012, 0.003, T(0, 0.2 + i * 0.035, 0.002), p.gold, { rot: TROT(0), ground: false });
    for (const s of segs) {
      const l = Math.hypot(s.bx - s.ax, s.by - s.ay), c = Math.atan2(s.by - s.ay, s.bx - s.ax);
      k.box(l + 0.006, Math.max(0.008, 2 * s.rad), 0.026, T((s.ax + s.bx) / 2, (s.ay + s.by) / 2, 0.013), s.one ? p.gold : s.kind === 'sling' ? p.red : p.metal, { rot: TROT(c), ground: false });
    }
    for (const B of this.bumpers) {
      k.cyl(B.R, B.R, 0.03, T(B.x, B.y, 0.015), B.R > 0.04 ? p.gold : p.red, { rot: [ALPHA, 0, 0], seg: 20, ground: false });
      k.cyl(B.R * 0.6, B.R * 0.6, 0.034, T(B.x, B.y, 0.017), p.cream, { rot: [ALPHA, 0, 0], seg: 16, ground: false });
    }
    if (L.kind === 'lane') for (const q of this.lets) k.box(0.05, 0.004, 0.002, T(q.u, q.v - 0.06, 0.001), p.gold, { rot: TROT(0), ground: false });
    // the backbox at the far end: a stepped Deco crown with a sunburst and the word plate
    const bb = T(0, LEN + 0.04, 0);
    k.box(0.66, 0.5, 0.1, [0, bb[1] + 0.27, bb[2] - 0.04], p.dark, {});
    for (let i = 0; i < 3; i++) k.box(0.5 - i * 0.14, 0.05, 0.11, [0, bb[1] + 0.545 + i * 0.05, bb[2] - 0.04], i % 2 ? p.gold : p.teal, {});
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.3; k.box(0.012, 0.16, 0.01, [Math.sin(a) * 0.12, bb[1] + 0.33 + Math.cos(a) * 0.12, bb[2] + 0.012], i % 2 ? p.gold : p.cream, { rot: [0, 0, -a] }); }
    k.cyl(0.07, 0.07, 0.012, [0, bb[1] + 0.33, bb[2] + 0.015], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20 });
    this._wordPlate(bb);
    // the plunger housing at the lane's foot
    const ph = T((LANE + HW) / 2, 0, 0.0);
    k.cyl(0.022, 0.022, 0.06, [ph[0], ph[1] - 0.012, ph[2] + 0.03], p.metal, { rot: [ALPHA - Math.PI / 2, 0, 0], seg: 14 });

    // ---- moving parts, drawn in the table's frame
    const tg = this.tg = new THREE.Group();
    tg.position.set(0, Y0, Z0); tg.rotation.x = ALPHA - Math.PI / 2;
    this.root.add(tg);
    const vtx = this.game.material(0, 'vertex');
    this.ballM = new THREE.Mesh(new THREE.SphereGeometry(BR, 16, 12), this.game.material(0xf4f0ea, 'metal'));
    const flip = merged([
      { geom: new THREE.CylinderGeometry(FR, FR * 0.75, FL, 12).rotateZ(-Math.PI / 2), color: p.cream, pos: [FL / 2, 0, 0.014] },
      { geom: new THREE.CylinderGeometry(FR * 1.05, FR * 1.05, 0.006, 12).rotateX(Math.PI / 2), color: p.red, pos: [0, 0, 0.026] },
    ]);
    this.flipM = [new THREE.Mesh(flip, vtx), new THREE.Mesh(flip, vtx)];
    this.flipM[1].scale.x = -1;
    this.plungerM = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.005, 0.005, 0.12, 8), color: p.metal, pos: [0, -0.04, 0.012] },
      { geom: new THREE.SphereGeometry(0.024, 14, 10), color: p.red, pos: [0, -0.1, 0.012] },
    ]), vtx);
    this.lampM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.004, 14).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }), 5);
    this.lampM.frustumCulled = false;
    this.tgtM = L.kind === 'lane' ? null : new THREE.InstancedMesh(new THREE.BoxGeometry(0.052, 0.012, 0.03), this.game.material(0, 'gloss'), 5);
    if (this.tgtM) this.tgtM.frustumCulled = false;
    tg.add(this.ballM, ...this.flipM, this.plungerM, this.lampM, ...(this.tgtM ? [this.tgtM] : []));
    this.lets.forEach((q, i) => this.lampM.setMatrixAt(i, new THREE.Matrix4().makeTranslation(q.u, q.v - (L.kind === 'lane' ? 0 : 0.045), 0.003)));
    this.onStep(dt => this._step(dt));
    this.deco(bot, top, bb);
    this.S = this._fresh();
    this.lit = [0, 0, 0, 0, 0]; this.pull = 0;
    this._draw();
  }

  // ---- round six: an alcove of the Crystal Dome behind the table, the canyon beyond, pylons, chrome side rails with gold
  // studs, a lockdown bar, gold feet, and a stepped crown with a spire on the backbox (nothing on the playfield)
  deco(bot, top, bb) {
    const k = this.kit, p = this.pal;
    decoCanyon(k, p, { x0: -1.8, x1: 1.8, z: -2.2, h: 3.0, seed: 31 + this.variant, towers: [[-1.15, 3.9], [1.2, 3.5]] });
    const wz = -1.45;
    k.box(2.1, 2.4, 0.12, [0, 1.2, wz], p.cream, { shade: 0.12 });
    for (let j = 0; j < 3; j++) { k.box(1.5 - j * 0.45, 0.17, 0.14, [0, 2.485 + j * 0.17, wz], j % 2 ? p.white : p.cream, { shade: 0.1 }); k.box(1.52 - j * 0.45, 0.025, 0.15, [0, 2.57 + j * 0.17, wz], p.gold, {}); }
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
      const x = s * (0.55 + i * 0.34);
      k.box(0.15, 1.8, 0.02, [x, 1.15, wz + 0.07], p.accent, { glow: i === 0, ground: false });
      for (let j = 0; j < 4; j++) k.box(0.17, 0.02, 0.025, [x, 0.4 + j * 0.48, wz + 0.075], p.gold, { ground: false });
    }
    for (let i = 0; i < 15; i++) {
      const a = Math.PI * (i + 0.5) / 15, l = (i % 2 ? 0.36 : 0.5) * decoJit(i, 0.06);
      k.box(0.028, l, 0.014, [Math.cos(a) * (0.2 + l / 2), 2.25 + Math.sin(a) * (0.2 + l / 2), wz + 0.07], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
    }
    k.cyl(0.18, 0.18, 0.03, [0, 2.25, wz + 0.08], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false });
    k.cyl(0.12, 0.12, 0.035, [0, 2.25, wz + 0.085], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false, glow: true });
    for (const s of [-1, 1]) decoPylon(k, p, s * 0.85, -0.55, 2.1);
    k.cyl(0.85, 0.85, 0.008, [0, 0.004, -0.35], p.trim, { seg: 40, ground: false });
    k.torus(0.78, 0.012, [0, 0.009, -0.35], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 4, ground: false });
    // chrome side rails along the playfield's edges with gold studs, and a lockdown bar (clear of the plunger)
    for (const s of [-1, 1]) {
      k.box(0.024, LEN + 0.04, 0.03, T(s * 0.33, LEN / 2, 0.008), p.white, { rot: TROT(0), ground: false });
      for (let i = 0; i < 6; i++) k.sphere(0.008, T(s * 0.33, 0.08 + i * 0.16, 0.026), p.gold, { seg: 6, ground: false });
    }
    k.box(0.5, 0.03, 0.035, T(-0.08, -0.025, 0.01), p.gold, { rot: TROT(0), ground: false });
    // gold feet and bands on the legs
    for (const [z, y] of [[bot[2] - 0.06, bot[1] - 0.04], [top[2] + 0.06, top[1] - 0.04]]) for (const s of [-1, 1]) {
      for (let j = 0; j < 2; j++) k.box(0.1 - j * 0.03, 0.03, 0.1 - j * 0.03, [s * 0.3, 0.015 + j * 0.03, z], j % 2 ? p.gold : p.trim, {});
      k.box(0.058, 0.02, 0.058, [s * 0.3, y * 0.6, z], p.gold, {});
    }
    // the backbox: stepped gold fins on its sides, a spire with a teal glass tip over the crown
    for (const s of [-1, 1]) for (let j = 0; j < 3; j++) k.box(0.02, 0.4 - j * 0.1, 0.07 - j * 0.015, [s * (0.34 + j * 0.02), bb[1] + 0.27, bb[2] - 0.04], j % 2 ? p.gold : p.trim, {});
    k.cyl(0.005, 0.016, 0.16, [0, bb[1] + 0.72, bb[2] - 0.04], p.gold, { seg: 6 });
    k.sphere(0.024, [0, bb[1] + 0.81, bb[2] - 0.04], p.accent, { glow: true, seg: 8 });
  }

  _wordPlate(bb) {
    const c = makeCanvas(512, 128); if (!c) return;
    const g = c.getContext('2d');
    g.fillStyle = hex(this.pal.dark); g.fillRect(0, 0, 512, 128);
    g.font = `600 96px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = hex(this.pal.gold);
    g.fillText(WORD.split('').join(' '), 256, 68);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.125), new THREE.MeshBasicMaterial({ map: tex }));
    m.position.set(0, bb[1] + 0.12, bb[2] + 0.012); this.root.add(m);
  }

  // the invisible handle: the plunger knob (taking it starts nothing; launching does)
  makeItem() {
    const t = this.kit.thing(new THREE.SphereGeometry(0.01, 4, 3), 0xffffff, this.knobLocal(), { type: 'ball', r: 0.01 }, { mass: 0.05 });
    t.mesh.visible = false;
    return this.item(t, { kind: 'handle', tool: true, radius: 0.04 });
  }
  _buildTray() { return new THREE.Group(); }
  knobLocal(pull = 0) { return T((LANE + HW) / 2, -0.1 - pull, 0.012); }
  slotPos() { return this.kit.toWorld(this.knobLocal()); }

  _fresh() { return { x: (LANE + HW) / 2, y: 0.032 + BR, vx: 0, vy: 0, aL: -REST, aR: -REST, wL: 0, wR: 0, upL: false, upR: false, drop: [0, 0, 0, 0, 0] }; }
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.S = this._fresh(); this.lit = [0, 0, 0, 0, 0]; this.balls = BALLS; this.t0 = -1; this.ended = false;
    this.grip = [null, null]; this.pull = 0; this.still = 0; this.wait = 0; this.lastEv = {};
    this.detail = '';
    this._draw();
  }
  get rt() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }
  get live() { return this.state === 'play' && !this.ended; }
  get ready() { const S = this.S; return this.wait <= 0 && S.x > LANE && S.y < 0.06 && Math.abs(S.vy) < 0.05; }

  // ------------------------------------------------------------------ hands: the plunger, the flippers
  _hands() {
    for (const h of this.game.input.hands) {
      const g = this.grip[h.index];
      if (g) {
        const kp = this.kit.toWorld(this.knobLocal()), dn = this.kit.quatWorld([0, 0, 0]);
        const pullDir = new V3(0, -SA, CA).applyQuaternion(dn);
        this.pull = clamp(h.holdPoint().sub(kp).dot(pullDir) - g.off, 0, PULL);
        if (!h.connected || h.up(g.btn) || !this.live) { this.grip[h.index] = null; this._launch(h); }
        continue;
      }
      if (!this.live || !h.connected) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || (btn === 'trigger' && this.game.ui?.wants?.(h))) continue;
      const kp = this.kit.toWorld(this.knobLocal());
      if (h.holdPoint().distanceTo(kp) > 0.12) continue;
      const pullDir = new V3(0, -SA, CA).applyQuaternion(this.kit.quatWorld([0, 0, 0]));
      this.grip[h.index] = { btn, off: Math.min(0, h.holdPoint().sub(kp).dot(pullDir)) };
      h.pulse(0.3, 25);
      this.game.audio?.play('pick', { pos: kp });
    }
  }
  _launch(h) {
    const pull = this.pull; this.pull = 0;
    const at = this.kit.toWorld(this.knobLocal());
    this.game.audio?.play('thunk', { pos: at, strength: clamp(pull / PULL, 0.2, 1) });
    if (!this.ready || pull < 0.01 || !this.live) return;
    this.S.vy = VPLUNGE * pull / PULL;
    h?.pulse(0.5, 40);
    if (this.t0 < 0) { this.t0 = this.turnTime; this.game.audio?.play('whistle', { pos: at }); }
    this.log.push({ ev: 'launch', pull: +(pull / PULL).toFixed(2), t: +this.turnTime.toFixed(2) });
  }
  flipping(side) { const h = this.game.input.hands[side]; return !!h.connected && !this.grip[side] && (h.trigger > 0.5 || h.grip > 0.5); }

  // ------------------------------------------------------------------ the 2D simulation (pure: the bot replays it)
  // one 120 Hz step of state S with flipper buttons upL/upR; ev(kind, i, speed) reports contacts
  sim(S, dt, ev) {
    for (const s of ['L', 'R']) {
      const want = S['up' + s] ? UP : -REST, a = S['a' + s], w = S['up' + s] ? W_UP : W_DN;
      const na = a + clamp(want - a, -w * dt, w * dt);
      S['w' + s] = (na - a) / dt; S['a' + s] = na;
    }
    const h = dt / SUB;
    for (let k = 0; k < SUB; k++) {
      S.vy -= G * h; S.x += S.vx * h; S.y += S.vy * h;
      for (const g of this.segs) this._seg(S, g, 0, 0, ev);
      for (const q of this.lets) {
        if (q.seg && !S.drop[q.i]) this._seg(S, q.seg, 0, 0, ev);
        else if (!q.seg && S.vy < 0 && Math.hypot(S.x - q.u, S.y - q.v) < 0.025) ev?.('letter', q.i, 1);
      }
      for (const B of this.bumpers) {
        const dx = S.x - B.x, dy = S.y - B.y, d = Math.hypot(dx, dy), m = B.R + BR;
        if (d >= m || d < 1e-9) continue;
        const nx = dx / d, ny = dy / d; S.x = B.x + nx * m; S.y = B.y + ny * m;
        const vn = S.vx * nx + S.vy * ny;
        if (vn < 0) { S.vx -= 1.6 * vn * nx; S.vy -= 1.6 * vn * ny; S.vx += nx * 0.55; S.vy += ny * 0.55; ev?.('bumper', B.i, -vn); }
      }
      for (const [s, sx] of [['L', -1], ['R', 1]]) {
        const a = S['a' + s], px = sx * PX, g = { ax: px, ay: PY, bx: px - sx * FL * Math.cos(a), by: PY + FL * Math.sin(a), rad: FR, e: E_FLIP, kick: 0, kind: 'flip' + s };
        this._seg(S, g, -sx * S['w' + s], px, ev, true);
      }
      const v = Math.hypot(S.vx, S.vy); if (v > VMAX) { S.vx *= VMAX / v; S.vy *= VMAX / v; }
    }
  }
  // ball against a segment (wall, post, target, or a flipper turning at angular speed w about (px, PY))
  _seg(S, g, w, px, ev, flip = false) {
    const bx = g.bx - g.ax, by = g.by - g.ay, L2 = bx * bx + by * by;
    const u = clamp(((S.x - g.ax) * bx + (S.y - g.ay) * by) / L2, 0, 1), cx = g.ax + bx * u, cy = g.ay + by * u;
    let nx = S.x - cx, ny = S.y - cy; const d = Math.hypot(nx, ny), m = BR + g.rad;
    if (d >= m || d < 1e-9) return;
    nx /= d; ny /= d;
    const sx = flip ? -w * (cy - PY) : 0, sy = flip ? w * (cx - px) : 0;
    const vn = (S.vx - sx) * nx + (S.vy - sy) * ny;
    if (g.one && (vn >= 0 || nx * g.nx + ny * g.ny < 0)) return;
    S.x = cx + nx * m; S.y = cy + ny * m;
    if (vn >= 0) return;
    S.vx -= (1 + g.e) * vn * nx; S.vy -= (1 + g.e) * vn * ny;
    if (g.kick && -vn > 0.25) { S.vx += nx * g.kick; S.vy += ny * g.kick; }
    if (ev && (g.kind || -vn > 0.4)) ev(g.kind || 'wall', g.i ?? 0, -vn);
  }

  // ------------------------------------------------------------------ the live table
  _step(dt) {
    const S = this.S;
    S.upL = this.live && this.flipping(0); S.upR = this.live && this.flipping(1);
    if (!this.live) { this._draw(); return; }
    if (this.wait > 0) { this.wait -= dt; if (this.wait <= 0) { Object.assign(S, { x: (LANE + HW) / 2, y: 0.032 + BR, vx: 0, vy: 0 }); this.game.audio?.play('pop', { pos: this.kit.toWorld(T(0.25, 0.05)) }); } this._draw(); return; }
    this.sim(S, dt, (kind, i, sp) => this._event(kind, i, sp));
    if (S.y < -0.03) this._drain();
    else if (Math.hypot(S.vx, S.vy) < 0.03 && !(S.x > LANE && S.y < 0.1) && !S.upL && !S.upR) {
      this.still += dt;
      if (this.still > 2) { this.still = 0; S.vy = 0.6; S.vx = -Math.sign(S.x) * 0.3; this.game.audio?.play('whoosh', { pos: this.kit.toWorld(T(S.x, S.y)), strength: 0.3 }); }
    } else this.still = 0;
    this._draw();
  }
  // does a hit on letter i at speed sp light it? (Sunburst: only the flashing next letter; Chevron: a firm hit)
  open(i, sp) { return !this.lit[i] && sp >= (this.L.firm || 0) && (!this.L.order || i === this.lit.indexOf(0)); }
  _event(kind, i, sp) {
    const now = this.game.phys.time, key = kind + i;
    if (now - (this.lastEv[key] || -1) < 0.1) return;
    this.lastEv[key] = now;
    const at = this.kit.toWorld(T(this.S.x, this.S.y, 0.06));
    const pulse = s => { for (const h of this.game.input.hands) if (!this.grip[h.index]) h.pulse(s, 25); };
    if (kind === 'letter') {
      if (!this.open(i, sp)) { this.game.audio?.play('tick', { pos: at }); return; }
      if (this.L.kind === 'drop') this.S.drop[i] = 1;
      this.lit[i] = 1;
      const n = this.lit.reduce((a, b) => a + b, 0);
      this.game.audio?.play('ding', { pos: at, strength: 0.8 });
      this.log.push({ ev: 'letter', i, t: +this.rt.toFixed(2) });
      this.detail = `${n} of 5 letters`;
      pulse(0.6);
      if (n === 5) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); this._end(); }
      else { this.award(LETTER, WORD[i], at); this.game.fx?.burst?.('sparkle', at, this.pal.gold, 0.5); }
    } else if (kind === 'bumper' || kind === 'sling') {
      if (kind === 'bumper') { this.award(1, '', at); this.game.fx?.burst?.('sparkle', at, this.pal.accent, 0.2); } this.game.audio?.play(kind === 'bumper' ? 'boing' : 'pop', { pos: at, strength: clamp(sp / 2, 0.3, 1) }); pulse(0.25);
    } else if (kind === 'flipL' || kind === 'flipR') {
      const h = this.game.input.hands[kind === 'flipL' ? 0 : 1]; h.pulse(clamp(0.2 + sp / 3, 0.2, 0.7), 20);
      this.game.audio?.play('plastic', { pos: at, strength: clamp(sp / 2, 0.2, 0.8) });
    } else if (sp > 0.5) this.game.audio?.play('metal', { pos: at, strength: clamp(sp / 3, 0.1, 0.5) });
  }
  _drain() {
    this.balls--;
    this.log.push({ ev: 'drain', t: +this.rt.toFixed(2) });
    this.game.audio?.play('nope', { pos: this.kit.toWorld(T(0, 0)) });
    if (this.balls <= 0) { this._end(); return; }
    this.game.fx?.say?.(`Ball ${BALLS - this.balls + 1} of ${BALLS}`, this.kit.toWorld(T(0, 0.5, 0.3)));
    Object.assign(this.S, { x: 0, y: -0.2, vx: 0, vy: 0 }); this.wait = 0.8;
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    this.game.audio?.play('buzzer', { pos: this.kit.toWorld(T(0, 0.5)) });
    const n = this.lit.reduce((a, b) => a + b, 0);
    if (!this.ace) this.detail = `${n} of 5 letters`;
    this.later(1.0, () => this.clear());
  }
  tick() {
    if (this.live && this.t0 >= 0 && this.rt >= ROUND) this._end();
  }
  _draw() {
    const S = this.S, p = this.pal;
    this.ballM.position.set(S.x, S.y, BR); this.ballM.visible = S.y > -0.1;
    this.flipM[0].position.set(-PX, PY, 0); this.flipM[0].rotation.z = S.aL;
    this.flipM[1].position.set(PX, PY, 0); this.flipM[1].rotation.z = -S.aR;
    this.plungerM.position.set((LANE + HW) / 2, -this.pull, 0);
    const on = new THREE.Color(p.gold), off = new THREE.Color(p.dark).lerp(new THREE.Color(p.cream), 0.25);
    const nx = this.L.order && this.lit ? this.lit.indexOf(0) : -1, glow = 0.45 + 0.25 * Math.sin(this.game.phys.time * 3);   // Sunburst: the next letter glows softly
    for (let i = 0; i < 5; i++) this.lampM.setColorAt(i, this.lit?.[i] ? on : i === nx ? off.clone().lerp(on, glow) : off);
    if (this.lampM.instanceColor) this.lampM.instanceColor.needsUpdate = true;
    if (this.tgtM) {
      this.lets.forEach((q, i) => {
        const m = new THREE.Matrix4().compose(new V3(q.u, q.v, 0.015), new Q().setFromAxisAngle(new V3(0, 0, 1), q.t), new V3(1, 1, S.drop[i] ? 0.01 : 1));
        this.tgtM.setMatrixAt(i, m); this.tgtM.setColorAt(i, this.lit?.[i] ? on : new THREE.Color(p.teal));
      });
      this.tgtM.instanceMatrix.needsUpdate = true; if (this.tgtM.instanceColor) this.tgtM.instanceColor.needsUpdate = true;
    }
  }
  idleTick() { this._draw(); }
  busy() { return false; }
  aimTargets() { return []; }
  finish() { this.grip = [null, null]; this.pull = 0; super.finish(); }

  // ------------------------------------------------------------------ a scripted player
  // Pulls the plunger (by skill, not always all the way), then watches the ball. When it comes down toward a flipper it
  // replays the table in its head for each moment it could flip (frame by frame) and picks the flip that sends the ball
  // into an unlit letter (practised players), or at least high and safe; then flips with a timing error by skill, or
  // now and then misses the ball altogether.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.live;
    const g = gaussOf(rnd), B = {}; for (const key in BOT) B[key] = bySkill(skill, BOT[key]);
    const side = 'right', H = [d.hand('left'), d.hand('right')], q = this.kit.quatWorld([0, 0, 0]);
    const restR = this.kit.toWorld([0.3, 1.05, STAND - 0.05]), restL = this.kit.toWorld([-0.3, 1.05, STAND - 0.05]);
    await d.move('left', restL, 0.3, q);
    while (alive()) {
      if (this.ready && !this.grip[1]) {
        H[0].trigger = 0; H[1].trigger = 0;
        const kp = this.kit.toWorld(this.knobLocal()).sub(H[1].holdOffset.clone().applyQuaternion(q));
        await d.move(side, kp, 0.4, q);
        await d.set(side, 'grip', 1);
        const pull = clamp(B.pull + 0.08 * g(), 0.45, 1) * PULL;
        await d.move(side, kp.clone().add(new V3(0, -SA, CA).applyQuaternion(q).multiplyScalar(pull)), 0.6);
        await d.wait(side, 0.2);
        await d.set(side, 'grip', 0);
        await d.move(side, restR, 0.3, q);
        continue;
      }
      let plan = null, cool = 0;
      await d.custom(side, (hh, t, dt) => {
        if (!alive() || this.ready) { H[0].trigger = H[1].trigger = 0; return true; }
        const S = this.S;
        cool -= dt;
        if (plan) {
          plan.t -= dt;
          H[plan.s].trigger = plan.t <= 0 && plan.t > -plan.hold ? 1 : 0;
          if (plan.t <= -plan.hold) { plan = null; cool = 0.15; }
          return false;
        }
        H[0].trigger = H[1].trigger = 0;
        if (cool > 0 || this.wait > 0 || S.y > 0.34 || S.vy > 0.3 || S.x > LANE) return false;
        const s = S.x < 0 ? 0 : 1;
        if (rnd() < B.lapse) { plan = { s, t: 0.6, hold: 0 }; return false; }   // misses this one
        const best = skill < 0.45 ? this._reflex(S, s) : this._plan(S, s, B.aim);
        plan = { s, t: Math.max(0, best.t + B.sd * g()), hold: best.hold };
        return false;
      });
    }
    H[0].trigger = H[1].trigger = 0;
  }
  // a young player just flips when the ball reaches the middle of the flipper
  _reflex(S0, s) {
    const S = { ...S0, drop: S0.drop.slice(), upL: false, upR: false }, sx = s ? 1 : -1, cx = sx * (PX - FL * 0.5), cy = PY - 0.01;
    for (let t = 0; t < 1.5; t += 1 / 120) {
      this.sim(S, 1 / 120, null);
      if (Math.hypot(S.x - cx, S.y - cy) < 0.04 || S.y < 0.02) return { t, hold: 0.2 };
    }
    return { t: 0.3, hold: 0.2 };
  }
  // replay the table: flip side s after t (frames ahead), hold it; score where the ball goes
  _plan(S0, s, aim) {
    let best = { t: 0, hold: 0.25, score: -1e9 };
    const dt = 1 / 120, frame = 1 / 72;
    for (let k = 0; k < 30; k++) {
      const tf = k * frame;
      for (const hold of [0.12, 0.3]) {
        const S = { ...S0, drop: S0.drop.slice() };
        let hit = -1, top = S.y, t = 0, lost = false, bumps = 0;
        const ev = (kind, i, sp) => { if (kind === 'letter' && hit < 0 && this.open(i, sp)) hit = t; if (kind === 'bumper') bumps++; };
        for (; t < tf + 1.4; t += dt) {
          const up = t >= tf && t < tf + hold;
          S.upL = s === 0 && up; S.upR = s === 1 && up;
          this.sim(S, dt, ev);
          if (t > tf) top = Math.max(top, S.y);
          if (S.y < -0.03) { lost = true; break; }
          if (hit >= 0) break;
        }
        const sc = (hit >= 0 ? 600 * aim - hit * 50 : 0) + (lost ? -800 + t * 100 : 0) + top * 100 + bumps * 3 - tf * 20;
        if (sc > best.score) best = { t: tf, hold, score: sc };
      }
    }
    return best;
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

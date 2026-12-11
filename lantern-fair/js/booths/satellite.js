// DISH ALIGNER: a chrome radio dish on a tall Art Deco mast, and a brass console in front of you with two crank wheels:
// the LEFT crank swings the dish left and right (azimuth), the RIGHT crank tips it up and down (elevation). Take a crank
// knob (grip or trigger) and wind it round; clockwise turns the dish right / up. Somewhere in the sky a signal twinkles:
// the console beeps faster and both cranks hum stronger the closer the dish points to it, and the little round scope
// shows the signal as a dot once you're within 12 degrees. Hold the dish on it (within 1.2 degrees) for one second and
// it locks. Then the next signal lights up. Signals drift slowly across the sky. 45 seconds, from your first touch.
// Real-life trick (aiming a dish, focusing a telescope, tuning an old radio): swing big to get close, then slow right
// down; work one axis at a time and listen; and stop on the peak instead of winding past it.
// Here: one turn of a crank moves the dish 24 degrees, so a whole swing is a couple of turns and the last degree is a
// small nudge. The dish follows the crank directly (no lag); signals move on a fixed path, the same for everyone.
// Points: each lock pays 8, plus up to 25 more for how centred you held it over its last 0.6 s (full at 0.3 degrees,
// nothing at 1 degree, steeply between). ACE: every signal locked dead centre (all three at 0.45 degrees or better).
// Layouts: CLEAR SKY (three signals, barely drifting), DRIFTERS (three that drift across the sky: track them as you lock),
// GUSTY MAST (the mast sways in a steady breeze, a slow figure of eight: crank against it while you hold the lock).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.35, ROUND = 45;
const CY = 1.0, CZ = -0.15, CX = 0.17, CR = 0.085;          // crank centres (x = -CX azimuth, +CX elevation), knob radius
const RATIO = 24 / (2 * Math.PI);                             // degrees of dish per radian of crank
const LOCK = 1.0, CENTRE = 0.3, DEAD = 0.45, HOLD = 1.0, SCOPE = 12, SETTLE = 0.4;   // degrees, seconds (the lock is judged on its last 0.6 s)
const MAST = { x: 0, z: -2.4, h: 2.3 }, SKY = 22;
const LAYOUTS = [
  { name: 'Clear Sky', sig: [[-32, 42, 0.12, 0.05], [26, 24, -0.1, 0.08], [-8, 62, 0.15, -0.1]] },
  { name: 'Drifters', sig: [[-30, 36, 0.9, 0.35], [30, 28, -0.8, 0.5], [-14, 58, 0.7, -0.55]] },
  { name: 'Gusty Mast', sway: [2.2, 3.9, 1.6, 5.3], sig: [[-34, 40, 0.1, 0.05], [24, 26, -0.1, 0.06], [-6, 60, 0.12, -0.08]] },
];
// scripted players by skill: reaction delay (s), misreading of where the peak is (deg), gain (rad/s per deg), top crank
// speed (rad/s), hand tremble (rad)
const BOT = { delay: [0.32, 0.18, 0.1], bias: [1.3, 0.47, 0.28], gain: [0.55, 0.9, 1.3], wmax: [4.5, 7, 9], shake: [0.05, 0.025, 0.012], ahead: [0, 0.5, 1] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const D = Math.PI / 180;
const dirOf = (az, el) => new V3(Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), -Math.cos(az * D) * Math.cos(el * D));
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

export default class DishAligner extends Booth {
  static info = {
    id: 'satellite', name: 'Dish Aligner', icon: 'dish',
    how: 'Wind the cranks to aim the dish: left crank left/right, right crank up/down. Follow the beeps, hold it on the signal!', ace: 'Every signal locked dead centre',
    items: 2, shell: { w: 2.6, d: 3.2, walls: false, back: false, counter: false }, wrap: 1.3, tray: 'side',
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]);
    // the console: a stepped brass desk with the two crank wheels and the scope between them
    k.box(0.62, CY - 0.12, 0.3, [0, (CY - 0.12) / 2, CZ - 0.2], p.trim, { collide: true });
    k.box(0.66, 0.05, 0.34, [0, CY - 0.1, CZ - 0.2], p.gold, { collide: true, mat: 'metal' });
    k.box(0.5, 0.26, 0.12, [0, CY + 0.06, CZ - 0.28], p.trim, {});
    for (const s of [-1, 1]) {
      k.cyl(0.03, 0.03, 0.1, [s * CX, CY, CZ - 0.07], p.metal, { rot: [Math.PI / 2, 0, 0], seg: 10 });
      k.box(0.07, 0.025, 0.01, [s * CX, CY + CR + 0.06, CZ - 0.1], s < 0 ? p.teal : p.accent, { ground: false });   // which crank: a colour tab
    }
    k.cyl(0.075, 0.075, 0.02, [0, CY + 0.08, CZ - 0.215], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 24, ground: false });
    k.torus(0.078, 0.008, [0, CY + 0.08, CZ - 0.205], p.gold, { seg: 24 });
    k.box(0.15, 0.003, 0.003, [0, CY + 0.08, CZ - 0.203], p.metal, { ground: false });
    k.box(0.003, 0.15, 0.003, [0, CY + 0.08, CZ - 0.203], p.metal, { ground: false });
    this.buildConsole();
    // the crank wheels (they turn)
    const mat = this.game.material(0, 'vertex');
    this.cranks = [-1, 1].map((s, i) => {
      const parts = [
        { geom: new THREE.TorusGeometry(CR, 0.008, 6, 28), color: p.gold },
        { geom: new THREE.CylinderGeometry(0.022, 0.022, 0.03, 12), color: p.metal, rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.CylinderGeometry(0.013, 0.013, 0.07, 10), color: i ? p.accent : p.teal, pos: [CR, 0, 0.04], rot: [Math.PI / 2, 0, 0] },
      ];
      for (let j = 0; j < 4; j++) parts.push({ geom: new THREE.BoxGeometry(CR, 0.008, 0.008), color: p.gold, pos: [Math.cos(j * Math.PI / 2) * CR / 2, Math.sin(j * Math.PI / 2) * CR / 2, 0], rot: [0, 0, j * Math.PI / 2] });
      const m = new THREE.Mesh(merged(parts), mat);
      m.position.set(s * CX, CY, CZ); this.root.add(m);
      return { s, mesh: m, ang: 0, c: new V3(s * CX, CY, CZ) };
    });
    // the scope's blip and the lock lamp
    this.blip = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshBasicMaterial({ color: p.bulb }));
    this.root.add(this.blip);
    this.lampMat = new THREE.MeshBasicMaterial({ color: p.dark });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), this.lampMat); lamp.position.set(0, CY + 0.19, CZ - 0.22); this.root.add(lamp);
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.016, 0.01), this.barMat); this.bar.position.set(0, CY - 0.035, CZ - 0.03); this.root.add(this.bar);
    // the mast: a stepped deco tower, the dish on a yoke on top
    const M = MAST;
    k.box(0.7, 0.3, 0.7, [M.x, 0.15, M.z], p.trim, { collide: true });
    k.box(0.5, 0.3, 0.5, [M.x, 0.45, M.z], p.wall, {});
    k.cyl(0.08, 0.12, M.h - 0.6, [M.x, 0.6 + (M.h - 0.6) / 2, M.z], p.metal, { seg: 12 });
    for (let i = 0; i < 4; i++) k.box(0.03, M.h - 0.8, 0.03, [M.x + Math.cos(i * Math.PI / 2 + 0.785) * 0.2, 0.6 + (M.h - 0.8) / 2, M.z + Math.sin(i * Math.PI / 2 + 0.785) * 0.2], p.gold, { rot: [Math.sin(i * Math.PI / 2 + 0.785) * 0.08, 0, -Math.cos(i * Math.PI / 2 + 0.785) * 0.08] });
    deco(k, p, 0, 0.1, -3.1, 2.0, 1.4);
    this.buildStation();
    this.yaw = new THREE.Group(); this.yaw.position.set(M.x, M.h, M.z); this.root.add(this.yaw);
    const yoke = merged([
      { geom: new THREE.CylinderGeometry(0.1, 0.1, 0.08, 16), color: p.metal },
      { geom: new THREE.BoxGeometry(0.06, 0.4, 0.06), color: p.trim, pos: [-0.34, 0.2, 0] },
      { geom: new THREE.BoxGeometry(0.06, 0.4, 0.06), color: p.trim, pos: [0.34, 0.2, 0] },
      { geom: new THREE.BoxGeometry(0.74, 0.05, 0.08), color: p.trim, pos: [0, 0.02, 0] },
    ]);
    this.yaw.add(new THREE.Mesh(yoke, mat));
    this.pitch = new THREE.Group(); this.pitch.position.set(0, 0.36, 0); this.yaw.add(this.pitch);
    const dish = merged([
      { geom: new THREE.LatheGeometry([[0.02, 0], [0.12, 0.012], [0.22, 0.045], [0.3, 0.1]].map(([r, y]) => new THREE.Vector2(r, y)), 28), color: p.white, rot: [-Math.PI / 2, 0, 0], pos: [0, 0, -0.02] },
      { geom: new THREE.TorusGeometry(0.3, 0.01, 6, 28), color: p.gold, pos: [0, 0, -0.12] },
      { geom: new THREE.CylinderGeometry(0.006, 0.006, 0.36, 6), color: p.metal, pos: [0, 0, -0.2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.03, 10, 8), color: p.accent, pos: [0, 0, -0.38] },
      { geom: new THREE.CylinderGeometry(0.06, 0.08, 0.12, 12), color: p.metal, pos: [0, 0, 0.06], rot: [Math.PI / 2, 0, 0] },
      // ribs on the back, three struts holding the feed, a gold boss, a gold collar on the feed
      ...[0, 1, 2, 3, 4, 5].map(i => { const a = i * Math.PI / 3, d = new V3(Math.cos(a), Math.sin(a), -0.48).normalize(); return { geom: new THREE.BoxGeometry(0.17, 0.012, 0.012), color: p.gold, pos: [Math.cos(a) * 0.17, Math.sin(a) * 0.17, -0.025], rot: new Q().setFromUnitVectors(new V3(1, 0, 0), d) }; }),
      ...[0, 1, 2].map(i => { const a = i * 2 * Math.PI / 3 + Math.PI / 2, r0 = 0.28, d = new V3(-Math.cos(a) * r0, -Math.sin(a) * r0, -0.26); return { geom: new THREE.CylinderGeometry(0.004, 0.004, d.length(), 5), color: p.metal, pos: [Math.cos(a) * r0 / 2, Math.sin(a) * r0 / 2, -0.24], rot: new Q().setFromUnitVectors(new V3(0, 1, 0), d.normalize()) }; }),
      { geom: new THREE.CylinderGeometry(0.05, 0.05, 0.02, 16), color: p.gold, pos: [0, 0, -0.02], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.02, 0.026, 0.05, 10), color: p.gold, pos: [0, 0, -0.36], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.3, 0.006, 4, 28), color: p.trim, pos: [0, 0, -0.1] },
    ]);
    this.pitch.add(new THREE.Mesh(dish, mat));
    // the signals: soft stars in the sky; the one you're hunting glows
    this.stars = L.sig.map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: p.bulb2 })); this.root.add(m); return m; });
    this.onStep(() => this._show());
  }

  // ---- the console dressed up: gold feet and chevrons, a speaker grille, little dials, a row of soft lamps
  buildConsole() {
    const k = this.kit, p = this.pal, z = CZ - 0.2, fz = z + 0.151;
    for (const s of [-1, 1]) k.box(0.08, 0.06, 0.34, [s * 0.29, 0.13, z], p.gold, {});
    chevrons(k, p, -0.27, 0.27, CY - 0.3, fz, 0.08);
    for (let i = 0; i < 5; i++) k.box(0.4, 0.008, 0.006, [0, CY - 0.5 + i * 0.03, fz], i % 2 ? p.gold : p.dark, { ground: false });
    k.box(0.5, 0.02, 0.008, [0, CY - 0.2, fz], p.gold, { ground: false });
    for (const s of [-1, 1]) {
      k.cyl(0.03, 0.03, 0.012, [s * 0.18, CY + 0.12, CZ - 0.215], p.cream, { rot: [Math.PI / 2, 0, 0], seg: 16, ground: false });
      k.torus(0.03, 0.004, [s * 0.18, CY + 0.12, CZ - 0.208], p.gold, { seg: 16, tseg: 4 });
      k.box(0.003, 0.024, 0.003, [s * 0.18 + s * 0.006, CY + 0.128, CZ - 0.206], p.red, { rot: [0, 0, -s * 0.5], ground: false });
    }
    for (let i = 0; i < 5; i++) k.sphere(0.008, [-0.12 + i * 0.06, CY + 0.17, CZ - 0.215], [p.teal, p.gold, p.accent, p.gold, p.teal][i], { glow: i % 2 === 0, seg: 6, ground: false });
    k.box(0.52, 0.025, 0.14, [0, CY + 0.2, CZ - 0.28], p.trim, {});
    k.box(0.36, 0.025, 0.12, [0, CY + 0.225, CZ - 0.28], p.gold, {});
  }
  // ---- the station: the canyon (low, so the sky stays open), deco pylons with lamps, a dressed-up mast, a radio hut,
  // a row of little dishes and a whip aerial
  buildStation() {
    const k = this.kit, p = this.pal, M = MAST;
    canyon(k, p, { w: 2.6, z: -3.25, h: 1.5, seed: 3 });
    gate(k, p, { w: 2.6, z: -0.95, h: 2.0, lintel: false });
    // the mast's base: gold bands, teal glass windows in the tiers, chevrons, a ladder up the column
    k.box(0.72, 0.02, 0.72, [M.x, 0.3, M.z], p.gold, {});
    k.box(0.52, 0.02, 0.52, [M.x, 0.6, M.z], p.gold, {});
    for (const s of [-1, 1]) { k.box(0.1, 0.18, 0.005, [M.x + s * 0.12, 0.45, M.z + 0.252], p.glass, { ground: false }); k.box(0.012, 0.18, 0.006, [M.x + s * 0.12, 0.45, M.z + 0.254], p.accent, { glow: true, ground: false }); }
    chevrons(k, p, M.x - 0.3, M.x + 0.3, 0.15, M.z + 0.352, 0.08);
    for (const s of [-1, 1]) k.box(0.008, M.h - 0.75, 0.008, [M.x + s * 0.05, 0.6 + (M.h - 0.75) / 2, M.z + 0.14], p.gold, {});
    for (let i = 0; i < 11; i++) k.box(0.1, 0.006, 0.006, [M.x, 0.75 + i * 0.13, M.z + 0.14], p.gold, {});
    for (const y of [1.0, 1.5, 2.0]) k.cyl(0.13, 0.13, 0.03, [M.x, y, M.z], p.gold, { seg: 12 });
    // the radio hut: a stepped deco box with a teal window, a gold door and a whip aerial with a soft lamp on top
    const hx = -0.74, hz = -2.6;
    k.box(0.5, 0.6, 0.42, [hx, 0.4, hz], p.wall, {});
    k.box(0.54, 0.06, 0.46, [hx, 0.73, hz], p.trim, {});
    k.box(0.36, 0.08, 0.32, [hx, 0.8, hz], p.trim, {});
    k.box(0.52, 0.1, 0.44, [hx, 0.15, hz], p.trim, {});
    k.box(0.2, 0.14, 0.01, [hx + 0.08, 0.5, hz + 0.212], p.glass, { ground: false });
    k.box(0.2, 0.01, 0.012, [hx + 0.08, 0.5, hz + 0.214], p.accent, { glow: true, ground: false });
    k.box(0.12, 0.3, 0.01, [hx - 0.13, 0.35, hz + 0.212], p.gold, { ground: false });
    k.cyl(0.006, 0.008, 1.1, [hx + 0.15, 1.39, hz - 0.1], p.metal, { seg: 5 });
    k.sphere(0.025, [hx + 0.15, 1.96, hz - 0.1], p.red, { glow: true, seg: 8 });
    // three little dishes on posts, all looking up the same way
    for (let i = 0; i < 3; i++) {
      const x = 0.5 + i * 0.2, z = -2.85 + (i % 2) * 0.22, y = 0.45 + i * 0.08;
      k.cyl(0.015, 0.02, y, [x, y / 2 + 0.05, z], p.metal, { seg: 6 });
      k.lathe([[0.01, 0], [0.06, 0.01], [0.11, 0.04]], [x, y + 0.04, z], p.white, { rot: [-0.7, 0.3, 0], seg: 16 });
      k.sphere(0.012, [x + 0.02, y + 0.14, z + 0.06], p.gold, { seg: 6 });
    }
  }

  // invisible grab points at the two crank hubs: walking up and taking a crank starts a turn
  makeItem(i) {
    const t = this.kit.thing(new THREE.SphereGeometry(0.01, 4, 3), 0xffffff, [0, CY, CZ], { type: 'ball', r: 0.01 }, { mass: 0.05 });
    t.mesh.visible = false;
    return this.item(t, { kind: 'crank', tool: true, radius: 0.04 });
  }
  _buildTray() { return new THREE.Group(); }
  slotPos(i) { return this.kit.toWorld([(i ? 1 : -1) * CX + CR, CY, CZ + 0.04]); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.az = 0; this.el = 30; this.cur = 0; this.hold = 0; this.errSum = 0; this.errT = 0; this.locks = []; this.beepT = 0;
    this.grips = [null, null];
    for (const c of this.cranks) c.ang = 0;
    this.lampMat.color.set(this.pal.dark); this.bar.scale.x = 1; this.detail = '';
    this._show();
  }
  get rt() { return this.t0 < 0 ? 0 : this.turnTime - this.t0; }

  // ------------------------------------------------------------------ the sky
  sigAt(i, t = this.rt) { const s = this.L.sig[i]; return { az: s[0] + s[2] * t, el: clamp(s[1] + s[3] * t, 8, 78) }; }
  // where the dish points: the cranks, plus the mast's sway on Gusty Mast
  aim(t = this.rt) {
    const w = this.L.sway;
    return w ? { az: this.az + w[0] * Math.sin(2 * Math.PI * t / w[1]), el: this.el + w[2] * Math.sin(2 * Math.PI * t / w[3] + 1) } : { az: this.az, el: this.el };
  }
  err(t = this.rt) {
    if (this.cur >= this.L.sig.length) return 99;
    const a = this.aim(t), s = this.sigAt(this.cur, t);
    return dirOf(a.az, a.el).angleTo(dirOf(s.az, s.el)) / D;
  }
  _show() {
    if (this.cur == null) { this.cur = 0; this.az = 0; this.el = 30; this.t0 = -1; this.turnTime = 0; this.locks = []; }   // before the first turn
    const a = this.aim();
    this.yaw.rotation.y = -a.az * D; this.pitch.rotation.x = a.el * D;
    for (const c of this.cranks) c.mesh.rotation.z = c.ang;
    const M = new V3(MAST.x, MAST.h + 0.36, MAST.z);
    this.L.sig.forEach((_, i) => {
      const s = this.sigAt(i), m = this.stars[i];
      m.position.copy(M).addScaledVector(dirOf(s.az, s.el), SKY);
      m.visible = i >= this.cur || this.state === 'idle';
      m.scale.setScalar(i === this.cur ? 1.3 + 0.25 * Math.sin(this.game.phys.time * 5) : 0.6);
      m.material.color.set(i === this.cur ? this.pal.bulb : this.pal.metal);
    });
    // the scope: the signal as seen from the dish's aim (1 degree = 6 mm), within 12 degrees
    const sg = this.cur < this.L.sig.length ? this.sigAt(this.cur) : null, e = this.err();
    this.blip.visible = !!sg && e < SCOPE && !this.ended;
    if (sg) {
      const dx = wrapA((sg.az - a.az) * D) / D * Math.cos(a.el * D), dy = sg.el - a.el;
      this.blip.position.set(clamp(dx, -SCOPE, SCOPE) * 0.006, CY + 0.08 + clamp(dy, -SCOPE, SCOPE) * 0.006, CZ - 0.2);
    }
  }

  // ------------------------------------------------------------------ hands on the cranks
  _hands() {
    for (const h of this.game.input.hands) {
      const g = this.grips[h.index];
      if (g) { if (!h.connected || h.up(g.btn) || this.state !== 'play') this.grips[h.index] = null; continue; }
      if (this.state !== 'play' || !h.connected || h.held || this.ended) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || (btn === 'trigger' && this.game.ui?.wants?.(h))) continue;
      const hp = this.kit.toLocal(h.holdPoint());
      const ci = this.cranks.findIndex((c, i) => !this.grips.some(x => x?.c === i) && hp.distanceTo(this.knob(c)) < 0.1);
      if (ci < 0) continue;
      this.grips[h.index] = { btn, c: ci, last: this._angle(this.cranks[ci], hp) };
      h.pulse(0.3, 25); this.game.audio?.play('pick', { pos: h.holdPoint() });
      if (this.t0 < 0) { this.t0 = this.turnTime; this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, CY, CZ]) }); }
    }
  }
  knob(c) { return new V3(c.c.x + Math.cos(c.ang) * CR, c.c.y + Math.sin(c.ang) * CR, CZ + 0.04); }
  _angle(c, hp) { return Math.atan2(hp.y - c.c.y, hp.x - c.c.x); }

  tick(dt) {
    if (this.state !== 'play') return;
    for (const h of this.game.input.hands) {
      const g = this.grips[h.index];
      if (!g) continue;
      const c = this.cranks[g.c], hp = this.kit.toLocal(h.holdPoint());
      if (Math.hypot(hp.x - c.c.x, hp.y - c.c.y) < 0.02) continue;   // a hand right over the hub can't turn it
      const a = this._angle(c, hp), da = wrapA(a - g.last);
      g.last = a; c.ang += da;
      if (this.ended) continue;
      if (g.c === 0) this.az = clamp(this.az - da * RATIO, -80, 80);
      else this.el = clamp(this.el - da * RATIO, 5, 80);
      if (Math.floor(c.ang / 0.5) !== Math.floor((c.ang - da) / 0.5)) h.pulse(0.08, 8);   // the gear clicks
    }
    if (this.t0 < 0 || this.ended) return;
    const rt = this.rt;
    this.bar.scale.x = Math.max(0.001, 1 - rt / ROUND);
    if (rt >= ROUND) return this._end();
    const e = this.err();
    // the beeps quicken and the cranks hum as you close in
    this.beepT -= dt;
    if (e < 25 && this.beepT <= 0) {
      this.beepT = 0.07 + 0.9 * clamp(e / 20, 0, 1);
      this.game.audio?.play('tick', { pos: this.kit.toWorld([0, CY + 0.1, CZ - 0.2]), strength: 0.35 });
      for (const h of this.game.input.hands) if (this.grips[h.index]) h.pulse(clamp(0.6 - e / 25, 0.05, 0.6), 18);
    }
    if (e < LOCK) {
      this.hold += dt; if (this.hold > SETTLE) { this.errSum += e * dt; this.errT += dt; }
      this.lampMat.color.set(this.pal.gold);
      if (this.hold >= HOLD) this._lock();
    } else { this.hold = 0; this.errSum = 0; this.errT = 0; this.lampMat.color.set(e < SCOPE ? this.pal.teal : this.pal.dark); }
  }
  _lock() {
    const mean = this.errSum / Math.max(1e-3, this.errT), centred = mean <= DEAD;
    const pts = 8 + Math.round(25 * clamp((LOCK - mean) / (LOCK - CENTRE), 0, 1) ** 2);
    const at = this.stars[this.cur].position.clone();
    this.locks.push(+mean.toFixed(2));
    this.log.push({ ev: 'lock', mean: +mean.toFixed(2), t: this.turnTime });
    this.award(pts, centred ? 'dead centre!' : 'locked', this.kit.toWorld([0, CY + 0.4, CZ - 0.3]));
    this.game.audio?.play(centred ? 'bell' : 'ding', { pos: this.kit.toWorld([0, CY + 0.2, CZ]) });
    this.game.fx?.burst?.('sparkle', this.kit.toWorld(at), centred ? this.pal.gold : this.pal.bulb, centred ? 2 : 1.2);
    this.game.fx?.burst?.('sparkle', this.kit.toWorld([MAST.x, MAST.h + 0.36, MAST.z]), this.pal.accent, 0.5);
    for (const h of this.game.input.hands) if (this.grips[h.index]) h.pulse(0.7, 80);
    this.cur++; this.hold = 0; this.errSum = 0; this.errT = 0;
    this.detail = `${this.locks.length} of ${this.L.sig.length} signals locked`;
    if (this.cur >= this.L.sig.length) this._end();
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    const at = this.kit.toWorld([0, CY + 0.6, CZ - 0.3]);
    if (this.locks.length === this.L.sig.length && this.locks.every(m => m <= DEAD)) { this.makeAce(at); this.detail = 'Every signal dead centre!'; }
    else if (this.locks.length < this.L.sig.length) this.game.audio?.play('buzzer', { pos: at });
    this.later(1.0, () => this.clear());
  }
  busy() { return false; }
  aimTargets() { return []; }
  finish() { this.grips = [null, null]; super.finish(); }

  // ------------------------------------------------------------------ a scripted player
  // Takes both cranks and winds them like a person reading the scope and the beeps: a moment late, with their own idea
  // of exactly where the centre is (they re-read it if a lock won't come), cranking faster the further off they are,
  // with a little tremble in the hands.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key])); P.delay = Math.max(0.03, P.delay);
    const handAt = (h, p) => this.kit.toWorld(p).sub(h.holdOffset.clone().applyQuaternion(this.rootQ));
    const sides = ['left', 'right'], hands = sides.map(s => d.hand(s));
    await Promise.all(sides.map((s, i) => d.move(s, handAt(hands[i], this.knob(this.cranks[i])), 0.5, this.rootQ.clone())));
    for (const s of sides) await d.set(s, 'grip', 1);
    await d.wait('left', 0.1);
    const ang = this.cranks.map(c => c.ang), hist = [];
    let sigI = -1, bias = { az: 0, el: 0 }, since = 0;
    const waves = [0, 1, 2, 3].map(() => ({ f: 1 + rnd() * 4, ph: rnd() * 6.3 }));
    await d.custom('left', (h, t, dt) => {
      if (!alive()) return true;
      if (this.cur !== sigI) { sigI = this.cur; since = 0; bias = { az: P.bias * g(), el: P.bias * g() }; }
      since += dt;
      if (since > 3.5) { since = 0; bias = { az: P.bias * g(), el: P.bias * g() }; }   // no lock yet: look again
      const s = this.sigAt(this.cur), a = this.aim();
      hist.push({ t, ea: wrapA((s.az + bias.az - a.az) * D) / D, ee: s.el + bias.el - a.el });
      while (hist.length > 2 && hist[1].t <= t - P.delay) hist.shift();
      const o = hist[0], o1 = hist[1] || o, k = o1.t > o.t ? P.ahead * P.delay / (o1.t - o.t) : 0;   // practised players read the drift and lead it
      o.pa = o.ea + (o1.ea - o.ea) * k; o.pe = o.ee + (o1.ee - o.ee) * k;
      // dish right = crank clockwise (angle down): the crank speed asked for each axis
      // on Gusty Mast a practised player feels the sway's rhythm and cranks against it
      const w = this.L.sway, ts = this.rt + P.delay, ffa = w ? w[0] * 2 * Math.PI / w[1] * Math.cos(2 * Math.PI * ts / w[1]) / RATIO * P.ahead : 0, ffe = w ? w[2] * 2 * Math.PI / w[3] * Math.cos(2 * Math.PI * ts / w[3] + 1) / RATIO * P.ahead : 0;
      const wa = clamp(-P.gain * o.pa + ffa, -P.wmax, P.wmax), we = clamp(-P.gain * o.pe + ffe, -P.wmax, P.wmax);
      ang[0] += wa * dt; ang[1] += we * dt;
      hands.forEach((hh, i) => {
        const j = waves[i * 2], k2 = waves[i * 2 + 1];
        const a2 = ang[i] + P.shake * Math.sin(j.f * 6.283 * t + j.ph) + P.shake * 0.5 * Math.sin(k2.f * 9 * t + k2.ph);
        const c = this.cranks[i].c;
        hh.pos.copy(handAt(hh, new V3(c.x + Math.cos(a2) * CR, c.y + Math.sin(a2) * CR, CZ + 0.04)));
        hh.quat.copy(this.rootQ); hh.aimPos.copy(hh.pos); hh.aimQuat.copy(hh.quat);
      });
      return false;
    });
    for (const s of sides) await d.set(s, 'grip', 0);
  }
}

// ------------------------------------------------------------------ Rover Yard scenery (round six detail pass)
// Static, merged into the booth's one mesh, no colliders: nothing here touches play.
const fr = x => x - Math.floor(x);
const rnd01 = (i, s) => fr(Math.sin(i * 12.9898 + s * 78.233) * 43758.5453);
const tint = (c, i, s, a = 0.07) => new THREE.Color(c).multiplyScalar(1 - a + 2 * a * rnd01(i, s));

// An Art Deco workshop front: a stepped panel, chrome side pylons with teal glass, gold bands and a sunburst
function deco(k, p, x, y, z, w, h) {
  k.box(w, h, 0.06, [x, y + h / 2, z], p.trim, {});
  k.box(w - 0.1, h - 0.1, 0.02, [x, y + h / 2, z + 0.035], p.wall, { ground: false });
  k.box(w - 0.1, 0.02, 0.025, [x, y + h - 0.09, z + 0.045], p.gold, { ground: false });
  k.box(w * 0.72, 0.14, 0.06, [x, y + h + 0.07, z], p.trim, {});
  k.box(w * 0.46, 0.14, 0.06, [x, y + h + 0.21, z], p.trim, {});
  k.box(w * 0.72 + 0.02, 0.018, 0.07, [x, y + h + 0.14, z], p.gold, { ground: false });
  const cy = y + h + 0.28;
  for (let i = 0; i < 11; i++) { const a = Math.PI * (0.06 + 0.88 * i / 10); k.box(0.022, i % 2 ? 0.24 : 0.3, 0.015, [x + Math.cos(a) * (i % 2 ? 0.21 : 0.24), cy + Math.sin(a) * (i % 2 ? 0.21 : 0.24), z + 0.04], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
  k.cyl(0.1, 0.1, 0.03, [x, cy, z + 0.05], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false });
  k.cyl(0.06, 0.06, 0.035, [x, cy, z + 0.055], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false, glow: true });
  // side pylons: chrome shafts with stepped caps and a strip of teal glass
  for (const s of [-1, 1]) {
    const px = x + s * (w / 2 + 0.06);
    k.box(0.12, h + 0.25, 0.12, [px, y + (h + 0.25) / 2, z], p.white, { shade: 0.1 });
    for (let j = 0; j < 3; j++) k.box(0.15 - j * 0.04, 0.06, 0.15 - j * 0.04, [px, y + h + 0.28 + j * 0.06, z], j % 2 ? p.gold : p.trim, {});
    k.box(0.03, h * 0.6, 0.01, [px, y + h * 0.45, z + 0.062], p.accent, { glow: true, ground: false });
    for (let j = 0; j < 3; j++) k.box(0.13, 0.02, 0.13, [px, y + 0.25 + j * h * 0.35, z], p.gold, {});
  }
  // chevrons along the foot
  for (let i = 0; i < Math.floor(w / 0.24); i++) for (const s of [-1, 1]) k.box(0.1, 0.02, 0.01, [x - w / 2 + 0.12 + i * 0.24 + s * 0.035, y + 0.12, z + 0.05], p.gold, { rot: [0, 0, s * 0.6], ground: false });
}

// The red canyon that closes the view: layered strata stepped like a mesa (a taller, darker row behind), rock pillars at
// the sides, dunes and loose rocks on the floor. w: width, z: front face of the wall, h: height in the middle.
function canyon(k, p, { w, z, h = 2.2, seed = 1, pillars = true, floor = true }) {
  const sand = p.sand ?? p.floor, stone = p.stone ?? p.wood, bands = [stone, p.red, sand, p.deck ?? stone, stone];
  const n = Math.max(5, Math.round(w / 0.36)), cw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + cw * (i + 0.5), edge = Math.abs(x) / (w / 2), hh = h * (0.8 + 0.25 * edge + 0.14 * rnd01(i, seed));
    for (let j = 0; j < 5; j++) {
      const bh = hh / 5, dz = (j % 2) * 0.05 + rnd01(i * 7 + j, seed) * 0.04;
      k.box(cw * 1.02, bh * 1.01, 0.38 + dz, [x, bh * (j + 0.5), z - 0.19 + dz / 2], tint(bands[(i + j + seed) % 5], i * 5 + j, seed), { shade: 0.08 });
    }
    if (i % 2 === seed % 2) k.box(cw * 0.78, 0.07, 0.3, [x, hh + 0.035, z - 0.2], tint(sand, i, seed + 3), { shade: 0.05 });
  }
  const n2 = Math.ceil(n / 2), cw2 = w / n2;
  for (let i = 0; i < n2; i++) {
    const x = -w / 2 + cw2 * (i + 0.5), hh = h * (1.15 + 0.2 * rnd01(i + 40, seed));
    for (let j = 0; j < 4; j++) k.box(cw2 * 1.01, hh / 4 * 1.01, 0.34, [x, hh / 4 * (j + 0.5), z - 0.57], tint(bands[(i + j + 2) % 5], i * 3 + j + 90, seed).multiplyScalar(0.86), { shade: 0.06 });
  }
  if (pillars) for (const s of [-1, 1]) for (const [dz, ph, r] of [[0.32, 1.7, 0.15], [0.78, 1.35, 0.12]]) {
    const px = s * (w / 2 - 0.16), pz = z + dz, hgt = ph * (0.92 + 0.16 * rnd01(dz * 10 + s, seed));
    k.cyl(r * 0.78, r, hgt, [px, hgt / 2, pz], tint(stone, dz * 9 + s, seed), { seg: 6 });
    k.cyl(r * 0.84, r * 0.84, 0.1, [px, hgt * 0.55, pz], p.red, { seg: 6 });
    k.cyl(r * 0.84, r * 0.86, 0.06, [px, hgt * 0.3, pz], tint(p.deck ?? stone, dz + s, seed), { seg: 6 });
    k.cyl(r * 0.55, r * 0.78, 0.2, [px, hgt + 0.1, pz], sand, { seg: 6 });
  }
  if (floor) {
    for (const s of [-1, 1]) {
      k.sphere(0.5, [s * (w / 2 - 0.35), 0.08, z + 0.3], tint(sand, s + 5, seed), { scale: [1.5, 0.3, 0.9], seg: 14, shade: 0.1 });
      for (let i = 0; i < 4; i++) {
        const r = 0.035 + 0.04 * rnd01(i + s * 11, seed);
        k.add(new THREE.DodecahedronGeometry(r, 0), [s * (w / 2 - 0.12 - 0.25 * rnd01(i + 20 + s, seed)), 0.1 + r * 0.5, z + 0.5 + 0.5 * rnd01(i + 30 + s, seed)], tint(stone, i + s * 3, seed, 0.12), { rot: [i, i * 2.1, 0] });
      }
    }
  }
}

// A chrome Art Deco gate over the booth: stepped pylons with gold bands, teal glass and lamp globes, a lintel with
// chevrons and a gold sunburst fan. lintel: false leaves the sky open (only the pylons stand).
function gate(k, p, { w, z, h = 2.3, fan = 0.46, lintel = true }) {
  const x0 = w / 2 - 0.12;
  for (const s of [-1, 1]) {
    const x = s * x0;
    k.box(0.2, 0.14, 0.2, [x, 0.17, z], p.trim, {});
    k.box(0.13, h - 0.24, 0.13, [x, 0.24 + (h - 0.24) / 2, z], p.white, { shade: 0.12 });
    for (let j = 0; j < 4; j++) k.box(0.15, 0.024, 0.15, [x, 0.6 + j * (h - 0.8) / 3, z], p.gold, {});
    k.box(0.024, h * 0.5, 0.006, [x, h * 0.55, z + 0.068], p.accent, { glow: true, ground: false });
    for (let j = 0; j < 3; j++) k.box(0.2 - j * 0.05, 0.07, 0.2 - j * 0.05, [x, h + 0.035 + j * 0.07, z], j % 2 ? p.gold : p.trim, {});
    k.cyl(0.012, 0.012, 0.08, [x, h + 0.25, z], p.gold, { seg: 6 });
    k.sphere(0.045, [x, h + 0.32, z], p.bulb, { glow: true, seg: 10 });
  }
  if (!lintel) return;
  k.box(2 * x0, 0.08, 0.1, [0, h, z], p.trim, {});
  k.box(2 * x0, 0.022, 0.11, [0, h - 0.045, z], p.gold, { ground: false });
  for (let i = 0; i < Math.floor(2 * x0 / 0.22) - 2; i++) for (const s of [-1, 1]) k.box(0.07, 0.014, 0.008, [-x0 + 0.33 + i * 0.22 + s * 0.024, h, z + 0.054], p.gold, { rot: [0, 0, s * 0.6], ground: false });
  const cy = h + 0.05;
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * (i + 0.5) / 13, len = i % 2 ? fan * 0.72 : fan;
    k.box(0.03, len, 0.018, [Math.cos(a) * (0.14 + len / 2), cy + Math.sin(a) * (0.14 + len / 2), z], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.15, 0.15, 0.035, [0, cy, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
  k.cyl(0.095, 0.095, 0.045, [0, cy, z + 0.004], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false, glow: true });
}

// a row of gold chevrons along x (on the front face of a stand, desk or rim)
function chevrons(k, p, x0, x1, y, z, size = 0.1, col = p.gold) {
  const n = Math.max(1, Math.floor((x1 - x0) / (size * 2.4)));
  for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / n; for (const s of [-1, 1]) k.box(size, size * 0.2, 0.008, [x + s * size * 0.34, y, z], col, { rot: [0, 0, s * 0.6], ground: false }); }
}

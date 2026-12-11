// GEYSER POP: a steaming hot pool with little ice geysers standing in it. Each geyser erupts on its own fixed rhythm, and
// above each one hangs a stack of paper-lantern rings. Lob a light float-ball into a geyser's bowl while it erupts and the
// jet carries it straight up through the rings: the higher it goes, the more it scores. Every turn starts the rhythm from
// the same moment, so everyone gets the same pattern.
// Real-life trick (it's how a ball dances on a fountain): the jet is weak when it starts, strongest in the middle of the
// eruption, and dies away at the end, and a ball that drops in off-centre rides the edge of the jet and loses lift. So the
// moment matters as much as the aim: watch the bowl bubble and hear it hiss (about a second of warning), throw into the
// bubbling so the ball arrives at the height of the blast, and drop it in the middle. Arrive too early or too late and the
// bubbling just spits the ball out into the pool, where it bobs and sinks out of play.
// Points per ball: the highest ring it reaches (each geyser's rings pay more the taller the geyser).
// ACE: the gold ring above the tallest geyser (only a ball dropped dead centre at the very peak of its blast gets there).
// Layouts: Three Springs (three geysers in a row, near and short to far and tall), Ring of Geysers (four round a little
// island, erupting one after another round the ring), Tide Geyser (one big geyser whose rhythm speeds up and slows down
// like a breath, with two small steady ones beside it).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { ZenDecor } from './zen-decor.js';
import { GROUP_HELD } from '../core/phys.js';
import { velForTime } from '../core/throw.js';
import { Booth, botNoise } from './base.js';

const GRAV = 9.81;
const WY = 0.36;                     // the pool's water surface
const PZ0 = -0.95, PZ1 = -4.75;      // the pool, near and far edges (booth-local z)
const PX = 1.62;                     // half its width
const BR = 0.045, BMASS = 0.05;      // a float-ball: radius, kg
const ERUPT = 1.7, WARN = 1.0;       // a blast lasts this long; the bowl bubbles this long before
const MOUTH_UP = 0.2;                // the bowl's rim stands this far above the water
const RING_AT = [0.38, 0.58, 0.76], GOLD_AT = 0.998;   // ring heights, as a share of the geyser's full blast
const RING_R = 0.17;
const CATCH = 0.3;                   // the spray at the foot of a blast catches a ball this far from the middle
const CORE = 0.16;                   // how far off the middle of the jet a ball can drop before it loses lift (m)

// x, z: the geyser; r: bowl radius; peak: how high a perfect ride goes (m); period, off: its rhythm (s); vals: the rings;
// gold: the ACE ring sits above this one; breath: this one's rhythm speeds up and slows down (cycle s, depth 0..1)
const LAYOUTS = [
  { name: 'Three Springs', geysers: [
    { x: -0.78, z: -2.0, r: 0.24, peak: 1.75, period: 3.8, off: 1.2, vals: [6, 10, 14] },
    { x: 0.18, z: -2.95, r: 0.22, peak: 2.15, period: 4.5, off: 2.6, vals: [7, 11, 16] },
    { x: 0.88, z: -3.95, r: 0.19, peak: 2.65, period: 5.0, off: 3.9, vals: [8, 13, 18], gold: true },
  ] },
  { name: 'Ring of Geysers', island: [0, -3.05, 0.42], geysers: [
    { x: 0, z: -2.05, r: 0.24, peak: 1.75, period: 5.0, off: 1.25, vals: [6, 10, 14] },
    { x: -0.98, z: -3.05, r: 0.22, peak: 2.15, period: 5.0, off: 2.5, vals: [7, 11, 16] },
    { x: 0, z: -4.05, r: 0.19, peak: 2.65, period: 5.0, off: 3.75, vals: [8, 13, 18], gold: true },
    { x: 0.98, z: -3.05, r: 0.22, peak: 2.15, period: 5.0, off: 5.0, vals: [7, 11, 16] },
  ] },
  { name: 'Tide Geyser', geysers: [
    { x: -1.0, z: -2.25, r: 0.24, peak: 1.75, period: 3.6, off: 1.1, vals: [6, 10, 14] },
    { x: 0.1, z: -3.45, r: 0.19, peak: 2.7, period: 4.8, off: 2.6, vals: [8, 13, 18], gold: true, breath: [17, 0.4] },
    { x: 1.0, z: -2.25, r: 0.24, peak: 1.75, period: 3.6, off: 2.9, vals: [6, 10, 14] },
  ] },
];

export default class GeyserPop extends Booth {
  static info = {
    id: 'geyser', name: 'Geyser Pop', icon: 'geyser',
    how: 'Lob the ball into a geyser just as it blasts.', ace: 'The gold ring over the tallest geyser',
    items: 5, shell: { w: 3.6, d: 5.3 },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
    settleMax: 9, wrap: 1.0,
  };

  get layout() { return LAYOUTS[this.variant] || LAYOUTS[0]; }

  // ------------------------------------------------------------------ the rhythm
  // phase of a geyser at clock time t: how many eruptions have started (fractional). A breathing geyser runs its clock
  // faster and slower round a slow cycle, the same way every turn.
  cycles(g, t) {
    if (!g.breath) return (t - g.off) / g.period;
    const [C, a] = g.breath, w = 2 * Math.PI / C;
    // integral of (1 + a sin(w t)) / period
    return ((t - g.off) + a * (1 - Math.cos(w * t)) / w) / g.period;
  }
  // { erupting, u (0..1 through the blast), warn (0..1 through the warning) } at clock t
  stage(g, t) {
    const c = this.cycles(g, t), f = c - Math.floor(c);
    const rate = g.breath ? (1 + g.breath[1] * Math.sin(2 * Math.PI * t / g.breath[0])) / g.period : 1 / g.period;
    const since = f / rate, until = (1 - f) / rate;    // seconds since this cycle began, and until the next
    if (c >= 0 && since < ERUPT) return { erupting: true, u: since / ERUPT, warn: 0, until };
    return { erupting: false, u: 0, warn: until < WARN ? 1 - until / WARN : 0, until };
  }
  // the next time (>= t) a blast of g starts
  nextStart(g, t) {
    let k = Math.ceil(this.cycles(g, t) + 1e-6);
    if (k < 0) k = 0;
    let lo = t, hi = t + g.period * 3;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (this.cycles(g, m) < k) lo = m; else hi = m; }
    return hi;
  }

  // ------------------------------------------------------------------ building
  build() {
    const k = this.kit, p = this.pal, L = this.layout;
    this.qW = this.kit.quatWorld([0, 0, 0]); this.qL = this.qW.clone().invert();
    this.clk = 0;
    const zc = (PZ0 + PZ1) / 2, len = PZ0 - PZ1;
    // ---- the pool: a stone rim round warm teal water, a sandy floor deep under it
    k.colBox(2 * PX, 0.1, len, [0, WY - 0.42, zc], null, 'stone');
    k.box(2 * PX, 0.02, len, [0, WY - 0.01, zc], p.teal, { shade: 0 });
    k.box(2 * PX - 0.1, 0.02, len - 0.1, [0, WY - 0.005, zc], p.cloth1, { shade: 0 });
    for (let i = 0; i < 14; i++) {
      // ripples and pale foam rings on the water
      const x = -PX + 0.25 + ((i * 0.43) % 1) * (2 * PX - 0.5), z = PZ1 + 0.3 + ((i * 0.71) % 1) * (len - 0.6);
      k.torus(0.08 + (i % 3) * 0.05, 0.004, [x, WY + 0.002, z], p.white, { rot: [Math.PI / 2, 0, 0], seg: 18, tseg: 3, ground: false, shade: 0 });
    }
    const rimH = WY + 0.1;
    for (const s of [-1, 1]) {
      k.box(0.16, rimH, len + 0.32, [s * (PX + 0.08), rimH / 2, zc], p.stone, { collide: true, mat: 'stone' });
      k.box(0.18, 0.03, len + 0.34, [s * (PX + 0.08), rimH + 0.015, zc], p.sand, {});
    }
    for (const z of [PZ0 + 0.08, PZ1 - 0.08]) {
      k.box(2 * PX + 0.32, rimH, 0.16, [0, rimH / 2, z], p.stone, { collide: true, mat: 'stone' });
      k.box(2 * PX + 0.34, 0.03, 0.18, [0, rimH + 0.015, z], p.sand, {});
    }
    // smooth river stones on the rim, a little bamboo, paper lanterns at the far corners
    for (let i = 0; i < 10; i++) {
      const s = i % 2 ? 1 : -1, z = PZ0 - 0.3 - (i >> 1) * 0.85;
      k.sphere(0.06 + (i % 3) * 0.015, [s * (PX + 0.1), rimH + 0.04, z], p.stone, { seg: 9, scale: [1.3, 0.55, 1] });
    }
    for (const s of [-1, 1]) {
      const x = s * (PX + 0.22), z = PZ1 + 0.05;
      k.cyl(0.018, 0.022, 1.7, [x, 0.85, z], p.post, { seg: 6 });
      k.cyl(0.075, 0.075, 0.22, [x, 1.82, z], p.bulb2, { glow: true, seg: 12 });
      k.cyl(0.05, 0.075, 0.035, [x, 1.95, z], p.dark, { seg: 12 });
      k.cyl(0.075, 0.055, 0.02, [x, 1.7, z], p.dark, { seg: 12 });
      for (let j = 0; j < 3; j++) k.cyl(0.013, 0.015, 1.2 + j * 0.25, [s * (PX + 0.35) + j * 0.04 * s, 0.6 + j * 0.12, PZ0 - 0.4 - j * 0.05], p.green, { seg: 5 });
    }
    if (L.island) {
      const [ix, iz, ir] = L.island;
      k.cyl(ir, ir + 0.08, WY + 0.06, [ix, (WY + 0.06) / 2, iz], p.stone, { collide: true, mat: 'stone', seg: 18 });
      k.cyl(ir * 0.9, ir, 0.04, [ix, WY + 0.08, iz], p.sand, { seg: 18 });
      // a small stone lantern on the island
      k.box(0.12, 0.2, 0.12, [ix, WY + 0.2, iz], p.stone, {});
      k.box(0.1, 0.08, 0.1, [ix, WY + 0.34, iz], p.bulb2, { glow: true });
      k.cone(0.12, 0.1, [ix, WY + 0.43, iz], p.stone, { seg: 4 });
    }
    // ---- round six: a timber gate standing on the side rims, a tall bamboo fence with the Jupiter window behind the far
    // rim, bamboo in its corners, a stone lantern and crystals, a straw rope along the counter
    const zd = new ZenDecor(this, 4701 + this.variant);
    zd.gate({ z: -0.9, x: 1.7, h: 2.45 });
    zd.trim({ y: 0.9, z: -0.44, x0: -1.65, x1: 1.65, apron: false });
    zd.fence({ z: -5.2, x0: -1.75, x1: 1.75, h: 2.0, my: 1.55, mr: 0.48 });
    for (const s of [-1, 1]) zd.bamboo(s * 1.56, -5.06, { n: 4, h: 2.9 });
    zd.toro(-1.0, -5.06, 0.8);
    zd.crystals(0.95, -5.06, 0.9);
    // ---- the geysers: an ice cone with a bowl on top, and the ring stack hanging over it from a bamboo pole
    this.geysers = L.geysers.map((g, i) => this.buildGeyser({ ...g, i }));
    // the flash that lights up the ring a ball reaches
    const fg = new THREE.TorusGeometry(RING_R, 0.03, 8, 28); fg.rotateX(Math.PI / 2);
    this.flash = new THREE.Mesh(fg, this.game.material(p.gold, 'glow'));
    this.flash.visible = false; this.flash.t = 0;
    this.root.add(this.flash);
    this.onStep(dt => this.step(dt));
  }

  buildGeyser(g) {
    const k = this.kit, p = this.pal;
    const m = WY + MOUTH_UP, bot = m - 0.06;
    g.m = m; g.H = WY + g.peak;
    // the cone: wide in the water, narrowing to the bowl; collider is the solid cone under the bowl plus a ring of rim stones
    k.cyl(g.r + 0.03, g.r + 0.2, bot - (WY - 0.42), [g.x, (bot + WY - 0.42) / 2, g.z], p.ice, { collide: true, mat: 'ice', seg: 18 });
    k.lathe([[g.r + 0.2, WY - 0.02], [g.r + 0.12, WY + 0.06], [g.r + 0.05, m - 0.02], [g.r + 0.03, m]], [g.x, 0, g.z], p.ice, { seg: 20 });
    k.cyl(g.r, g.r, 0.004, [g.x, bot + 0.002, g.z], p.teal, { seg: 20, shade: 0 });
    k.cyl(g.r * 0.45, g.r * 0.45, 0.004, [g.x, bot + 0.004, g.z], p.dark, { seg: 14, shade: 0 });
    const n = 18;
    for (let j = 0; j < n; j++) {
      const a = (j + 0.5) / n * Math.PI * 2, rr = g.r + 0.015;
      k.box(0.03, 0.07, 2 * Math.PI * rr / n * 1.1, [g.x + Math.cos(a) * rr, m - 0.035, g.z + Math.sin(a) * rr], p.snow, { rot: [0, -a, 0], collide: true, mat: 'ice' });
    }
    // the rings over it, hung from a bamboo pole standing in the pool beside it
    const side = g.x > 0.3 ? 1 : g.x < -0.3 ? -1 : (g.z < -3.5 ? 1 : -1);
    const px = g.x + side * (RING_R + 0.26), top = m + (g.H - m) * (g.gold ? GOLD_AT : RING_AT[2]) + 0.25;
    k.cyl(0.022, 0.026, top - (WY - 0.3), [px, (top + WY - 0.3) / 2, g.z], p.green, { seg: 6 });
    for (let j = 1; j < 6; j++) k.torus(0.026, 0.005, [px, WY + j * (top - WY) / 6, g.z], p.cream, { rot: [Math.PI / 2, 0, 0], seg: 10, tseg: 3 });
    const cols = [p.teal, p.accent, p.yellow];
    g.rings = RING_AT.map((f, j) => {
      const h = m + (g.H - m) * f;
      k.torus(RING_R, 0.016, [g.x, h, g.z], cols[j], { rot: [Math.PI / 2, 0, 0], seg: 28, tseg: 6 });
      k.box(0.26 - 0.02, 0.012, 0.012, [g.x + side * (RING_R + 0.13), h, g.z], p.wood, {});
      // a paper lantern bead on each ring
      k.sphere(0.03, [g.x - side * RING_R, h - 0.03, g.z], p.bulb2, { glow: true, seg: 8 });
      return { h, val: g.vals[j] };
    });
    if (g.gold) {
      const h = m + (g.H - m) * GOLD_AT;
      g.goldH = h;
      k.torus(RING_R * 0.85, 0.02, [g.x, h, g.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 28, tseg: 6, glow: true });
      k.box(0.26 + RING_R * 0.15 - 0.02, 0.012, 0.012, [g.x + side * (RING_R * 0.85 + 0.13 + RING_R * 0.075), h, g.z], p.gold, {});
      k.sphere(0.045, [g.x, h + 0.2, g.z], p.gold, { glow: true, seg: 10 });
    }
    // the jet: a column of water drawn to the height of the blast
    const jg = new THREE.CylinderGeometry(0.035, 0.075, 1, 12, 1, true); jg.translate(0, 0.5, 0);
    g.jet = new THREE.Mesh(jg, this.game.material(p.white, 'glass'));
    g.jet.position.set(g.x, bot, g.z); g.jet.scale.set(1, 0.001, 1); g.jet.visible = false;
    this.root.add(g.jet);
    g.lastWarn = -1; g.wasErupting = false;
    return g;
  }

  makeItem(i) {
    // a light beach float: two colours, half and half, with a white band
    const p = this.pal, c = [p.accent, p.yellow, p.teal, p.pink, p.blue][i % 5];
    const top = new THREE.SphereGeometry(BR, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    const bot = new THREE.SphereGeometry(BR, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    const geo = merged([
      { geom: top, color: c }, { geom: bot, color: p.white },
      { geom: new THREE.TorusGeometry(BR * 1.0, 0.004, 4, 18), color: p.white, rot: [Math.PI / 2, 0, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], { type: 'ball', r: BR }, { mat: 'plastic', mass: BMASS, ccd: true, linDamp: 0.05, angDamp: 0.4 });
    return this.item(t, { kind: 'ball', radius: BR });
  }

  setup() {
    this.clk = 0;
    for (const it of this.items) { it.ride = null; it.rode = false; it.wet = 0; it.scored = false; it.sunk = false; it.sink = null; it.note = ''; it.obj.visible = true; it.bubbleAt = -9; }
    this.marks = []; this.detail = '';
    for (const g of this.geysers) { g.lastWarn = -1; g.wasErupting = false; }
  }

  local(it) { return this.kit.toLocal(it.position); }
  lvel(it) { const v = it.body.linvel(); return new V3(v.x, v.y, v.z).applyQuaternion(this.qL); }
  setLvel(it, v) { const w = v.clone().applyQuaternion(this.qW); it.body.setLinvel({ x: w.x, y: w.y, z: w.z }, true); }

  // ------------------------------------------------------------------ the water and the jets (120 Hz)
  step(dt) {
    this.clk += dt;
    if (this.state === 'idle' || this.state === 'done') return;
    const t = this.clk;
    for (const it of this.items) {
      if (it.sink || (it.state !== 'flying' && it.state !== 'done') || it.body.bodyType() !== 0) continue;
      const l = this.local(it), v = this.lvel(it);
      if (it.ride) { this.riding(it, l, v, dt); continue; }
      // in a geyser's bowl?
      for (const g of this.geysers) {
        const dx = l.x - g.x, dz = l.z - g.z, r = Math.hypot(dx, dz);
        const st = this.stage(g, t);
        // a blast catches a ball anywhere in the spray at its foot (wider than the bowl); off the middle it lifts less
        if (st.erupting && !it.rode && r < CATCH && l.y < g.m + 0.1 && l.y > g.m - 0.12) { this.launch(it, g, st, r, l); break; }
        if (r > g.r || l.y > g.m + 0.14 || l.y < g.m - 0.12) continue;
        // not blasting (or already had its ride): the bubbling spits it out over the rim into the pool
        if (t - it.bubbleAt > 0.35 && l.y < g.m + 0.02) {
          it.bubbleAt = t;
          const out = r > 0.01 ? new V3(dx / r, 0, dz / r) : new V3(1, 0, 0);
          this.setLvel(it, out.multiplyScalar(1.1).add(new V3(0, 1.7, 0)));
          if (!it.note) it.note = st.until < WARN + 0.6 ? 'early' : 'late';
          this.game.audio?.play('pop', { pos: it.position, strength: 0.3 });
        }
        break;
      }
      // floating: the water holds it up (about half under), slows it, and a little current carries it back toward you
      if (l.y < WY + BR * 0.3) {
        const depth = clamp((WY + BR * 0.3 - l.y) / (2 * BR), 0, 1.5);
        v.y += (GRAV * 2.2 * depth - GRAV * 0) * dt - v.y * 4 * dt;
        v.x += (0 - v.x) * 2.5 * dt; v.z += (0.12 - v.z) * 2.5 * dt;
        this.setLvel(it, v);
        if (!it.wet) { it.wet = t; this.game.audio?.play('splash', { pos: it.position, strength: 0.3 }); }
        if (t - it.wet > 0.85) this.sinkBall(it);
      }
    }
  }

  // The jet catches a ball in the bowl: how high it will carry it depends on when in the blast it arrived (weak at the
  // start, strongest in the middle, dying at the end) and how near the middle of the bowl it dropped.
  launch(it, g, st, r, l) {
    const rho = Math.min(1.5, r / CORE), s = Math.sin(Math.PI * st.u);
    const apex = g.m + (g.H - g.m) * (0.3 + 0.7 * s * s) * (1 - 0.25 * rho * rho);
    it.ride = { g, apex, ymax: l.y, u: st.u, rho };
    it.rode = true;
    this.game.audio?.play('whoosh', { pos: it.position, strength: 0.8 });
    for (const h of this.game.input.hands) h.pulse(0.3, 40);
  }
  riding(it, l, v, dt) {
    const R = it.ride, g = R.g;
    R.ymax = Math.max(R.ymax, l.y);
    const erupting = this.stage(g, this.clk).erupting;
    if (R.done) {
      // coasting up after the jet let go: score it at the top
      if (v.y <= 0) this.scoreRide(it);
      return;
    }
    // pull it to the middle of the column (a fountain holds a ball in its core) and carry it up to the apex
    v.x += (-(l.x - g.x) * 60 - v.x * 14) * dt;
    v.z += (-(l.z - g.z) * 60 - v.z * 14) * dt;
    const want = Math.sqrt(2 * GRAV * Math.max(0, R.apex - l.y));
    v.y += (want - v.y) * Math.min(1, 22 * dt) + GRAV * dt;
    this.setLvel(it, v);
    if (l.y >= R.apex - 0.03 || !erupting) R.done = true;
  }
  scoreRide(it) {
    const R = it.ride, g = R.g;
    it.ride = null;
    if (it.scored) return;
    it.scored = true;
    let val = 0, label = '', h = 0;
    g.rings.forEach((r, j) => { if (R.ymax >= r.h) { val = r.val; h = r.h; label = ['low ring', 'middle ring', 'top ring!'][j]; } });
    const at = this.kit.toWorld([g.x, Math.max(R.ymax, g.m + 0.3), g.z]);
    if (g.gold && R.ymax >= g.goldH) {
      this.showFlash(g, g.goldH, 1.0);
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.makeAce(at);
      this.detail = 'The gold ring!';
      this.marks.push('GOLD');
      this.clear();
      return;
    }
    if (val) {
      this.award(val, label, at);
      this.showFlash(g, h, 0.85);
      this.game.audio?.play(val >= g.vals[2] ? 'bell' : 'ding', { pos: at, strength: 0.6 });
      this.game.fx?.burst?.('sparkle', at);
      this.marks.push(String(val));
    } else {
      it.note = R.u < 0.5 ? 'weak-early' : 'weak-late';
      this.game.fx?.say?.(R.rho > 0.7 ? 'Off the edge of the jet!' : R.u < 0.5 ? 'A touch later: catch the big blast!' : 'A touch sooner!', at);
      this.marks.push('low');
    }
    this.detail = this.marks.join(', ');
  }
  showFlash(g, h, s) {
    this.flash.position.set(g.x, h, g.z);
    this.flash.scale.setScalar(s);
    this.flash.visible = true; this.flash.t = 0.6;
  }

  sinkBall(it) {
    it.sunk = true;
    it.body.setBodyType(2, true);
    it._groups(GROUP_HELD);
    it.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    it.sink = { t: 0, from: this.local(it) };
  }

  // ------------------------------------------------------------------ per frame: jets, steam, warnings, sinking balls
  tick(dt) { this.frame(dt); }
  idleTick(dt) { this.frame(dt); }
  frame(dt) {
    const t = this.clk, fx = this.game.fx, p = this.pal;
    for (const g of this.geysers) {
      const st = this.stage(g, t);
      if (st.erupting) {
        const s = Math.sin(Math.PI * st.u), h = (g.H - g.m) * (0.3 + 0.7 * s * s) + 0.06;
        g.jet.visible = true; g.jet.scale.set(0.7 + 0.5 * s, h, 0.7 + 0.5 * s);
        if (!g.wasErupting) {
          this.game.audio?.play('whoosh', { pos: this.kit.toWorld([g.x, g.m + 0.3, g.z]), strength: 0.9 });
          fx?.burst?.('splash', this.kit.toWorld([g.x, g.m + 0.1, g.z]), p.white);
        }
        for (let i = 0; i < 2; i++) fx?.add?.({ pos: this.kit.toWorld([g.x + (Math.random() - 0.5) * 0.12, g.m + h * Math.random(), g.z + (Math.random() - 0.5) * 0.12]), vel: new V3((Math.random() - 0.5) * 0.4, 0.8 + Math.random(), (Math.random() - 0.5) * 0.4), life: 1.2, size: 0.09, color: '#ffffff', shape: 'dot', alpha: 0.4, drag: 1.2 });
      } else {
        // bubbling and a hiss that rises in the second before a blast
        const w = st.warn;
        g.jet.visible = w > 0.4; g.jet.scale.set(0.6, 0.02 + 0.08 * w * (0.6 + 0.4 * Math.sin(t * 40)), 0.6);
        if (w > 0) {
          const beat = Math.floor(w * 6);
          if (beat !== g.lastWarn) { g.lastWarn = beat; this.game.audio?.play(beat >= 4 ? 'whoosh' : 'drip', { pos: this.kit.toWorld([g.x, g.m, g.z]), strength: 0.15 + 0.35 * w }); }
          if (Math.random() < 0.3 + 0.6 * w) fx?.add?.({ pos: this.kit.toWorld([g.x + (Math.random() - 0.5) * g.r, g.m, g.z + (Math.random() - 0.5) * g.r]), vel: new V3(0, 0.3 + w * 0.6, 0), life: 0.6, size: 0.03, color: '#dff6ff', shape: 'dot', alpha: 0.7, drag: 2 });
        } else g.lastWarn = -1;
        if (Math.random() < 0.08) fx?.add?.({ pos: this.kit.toWorld([g.x, g.m + 0.05, g.z]), vel: new V3(0, 0.25, 0), life: 2, size: 0.1, color: '#ffffff', shape: 'dot', alpha: 0.25, drag: 0.5, wobble: 0.2 });
      }
      g.wasErupting = st.erupting;
    }
    // warm steam drifting off the pool
    if (Math.random() < 0.25) fx?.add?.({ pos: this.kit.toWorld([(Math.random() - 0.5) * 2 * PX, WY + 0.03, PZ1 + Math.random() * (PZ0 - PZ1)]), vel: new V3(0, 0.12, 0), life: 3, size: 0.16, color: '#f4fbff', shape: 'dot', alpha: 0.18, drag: 0.3, wobble: 0.15 });
    if (this.flash.visible) {
      this.flash.t -= dt;
      this.flash.rotation.y += dt * 6;
      if (this.flash.t <= 0) this.flash.visible = false;
    }
    for (const it of this.items) {
      const sk = it.sink;
      if (!sk || sk.t > 1) continue;
      sk.t += dt;
      const k = Math.min(1, sk.t / 0.4);
      const w = this.kit.toWorld([sk.from.x, sk.from.y - k * 0.12, sk.from.z]);
      it.body.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z });
      if (k >= 1) { it.obj.visible = false; sk.t = 2; this.game.audio?.play('drip', { pos: w, strength: 0.2 }); }
    }
  }

  busy() { return this.items.some(it => it.ride || (it.sink && it.sink.t <= 1)); }

  // a ball that came to rest without a ride (on the rim, on the deck, sunk in the pool)
  afterThrow(item, n) {
    if (item.ride) this.scoreRide(item);
    if (item.scored) return;
    item.scored = true;
    const at = this.kit.toWorld([0, WY + 0.8, (PZ0 + PZ1) / 2]);
    const msg = item.note === 'early' ? 'Too early! Throw as it bubbles.' : item.note === 'late' ? 'Too late! The blast was over.' : 'Into the bowl at the blast!';
    this.game.fx?.say?.(msg, at);
    this.marks.push(item.note === 'early' ? 'early' : item.note === 'late' ? 'late' : 'miss');
    this.detail = this.marks.join(', ');
  }

  aimTargets() { return this.geysers.map(g => this.kit.toWorld([g.x, g.m + 0.05, g.z])); }

  // ------------------------------------------------------------------ a scripted player
  // Picks a geyser (kids the near one, good players the tall gold one), holds the ball ready, watches the rhythm and
  // lobs it so it drops into the bowl at the height of the blast. Timing is the skill here, as much as aim.
  async bot(d, skill, rnd) {
    const sx = this.side || 1, side = sx === -1 ? 'left' : 'right';
    const run = this._botRun = {}, mine = () => this._botRun === run && this.state === 'play';
    const gauss = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    while (mine() && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const ready = this.kit.toWorld([0.2 * sx, 1.35, this.line - 0.15]);
      await d.grab(side, it, ready);
      if (!mine()) break;
      const g = this.botPick(skill, rnd);
      const target = this.kit.toWorld([g.x, g.m + 0.04, g.z]);
      const TF = GeyserPop.FLIGHT, lead = 0.3 + 0.012;
      // when to let go: the ball should arrive in the middle of a blast; skip a blast that comes too soon to make
      let start = this.nextStart(g, this.clk + 0.05);
      if (start + ERUPT / 2 - TF - lead < this.clk + 0.25) start = this.nextStart(g, start + 0.5);
      const sigma = 0.06 + (1 - skill) * 0.3;    // how well someone times a throw to a rhythm (s)
      const release = start + ERUPT / 2 - TF + gauss() * sigma;
      const wait = release - lead - this.clk;
      if (wait > 0) await d.wait(side, wait);
      if (!mine()) break;
      const h = d.hand(side);
      let pp = h.holdPoint().clone(), v = null;
      for (let k = 0; k < 2; k++) { v = velForTime(pp, target, TF); pp = h.holdPoint().clone().addScaledVector(v, 0.012); }
      await d.throwVel(side, botNoise(v, skill, rnd), { late: 0.012 });
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.0, this.line]), 0.2);
      let tt = 0;
      while (mine() && tt < 6 && (it.state === 'flying' || it.ride)) { await d.wait(side, 0.1); tt += 0.1; }
    }
  }
  botPick(skill, rnd) {
    const gs = this.geysers, tall = gs.find(g => g.gold) || gs[gs.length - 1];
    const near = gs.reduce((a, g) => (g.z > a.z ? g : a), gs[0]);
    if (skill > 0.85) return tall;
    if (skill < 0.4) return rnd() < 0.75 ? near : gs[Math.floor(rnd() * gs.length)];
    return rnd() < 0.5 ? tall : gs[Math.floor(rnd() * gs.length)];
  }
}
GeyserPop.FLIGHT = 0.8;   // the lob a scripted player uses (s in the air)

// BALLOON BURNER: a toy hot-air balloon waits at a little dock on one side of a dark lake diorama, and a slow breeze
// carries it across in front of you. Lantern rings hang on cords from a line above the lake, each at its own height.
// In front of you stands the burner valve: a brass handle on a post. Take it (grip) and pull the trigger: the burner
// roars and heats the air in the envelope. Hot air lifts, cool air sinks. Pulse it to steer the balloon up and down
// and float it through every ring. The clock (and the breeze) starts when you take the handle.
// Real-life trick (balloon pilots): a balloon answers late. The air takes a while to heat and a long while to cool, and
// a rising balloon keeps rising after you stop burning. Short burns early, then wait and watch: stop burning before you
// reach the height you want, and burn a little before you need to stop sinking. Chasing the balloon makes it bounce.
// Here: the envelope's heat (the gauge on the post) rises 0.5 a second while burning and cools 40% a second; it climbs
// (or sinks) at about 0.5 m/s per unit of heat above (or below) the hover mark, catching up in half a second. Nothing random: the breeze is the same every turn.
// A ring counts clean when the envelope's middle crosses it within 10 cm of the ring's middle; up to 28 cm it clips
// the rim (a bump, fewer points). The lake and the haze above stop it gently.
// Points: 80 shared out over the rings for clean passes (16 a ring with five; Up and Over 72), a clipped ring 6 with five. ACE: every ring clean.
// Layouts: Lantern Rings (five rings at changing heights), Up and Over (a palazzo stands in the lake: clear its roof
// through the high ring, then drop down fast for the next), Two Breezes (the low air drifts right, the high air drifts
// left: go out low, climb into the upper breeze to come home through the high rings).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { gate, palazzo, lantern, column, tint, stone as stoneOf, C } from './titandeco.js';

const STAND = 0.35;
const PZ = -2.4, WATER = 0.5, FLOOR_Y = WATER + 0.42, CEIL = 2.75;   // path plane, lake, lowest / highest envelope middle
const HX = 0, HY = 1.02, HZ = STAND - 0.42;                         // the burner handle
const HEAT = 0.5, COOL = 0.4, HOVER = 0.4, LIFT = 1.0, DRAG = 2.0, VMAX = 0.35;
const RING_R = 0.24, CLEAN = 0.1, CLIP = 0.28, RING_PTS = 80, CLIP_PTS = 30;   // shared out over the layout's rings
const LIMIT = 60, LINE_Y = 3.15;
const ry = a => new Q().setFromAxisAngle(new V3(0, 1, 0), a);

// rings: x, y. plan: what the scripted players aim for, in order ({x, y, dir}: reached once x passes x going dir)
const LAYOUTS = [
  { name: 'Lantern Rings', start: -2.1, end: 2.2, wind: () => 0.15,
    rings: [[-1.3, 1.35], [-0.55, 1.75], [0.2, 1.3], [0.95, 1.75], [1.7, 1.4]] },
  { name: 'Up and Over', start: -2.1, end: 2.2, wind: () => 0.15, ringPts: 72, roof: { x0: -0.36, x1: 0.36, y: 1.7 },
    rings: [[-1.5, 1.35], [-0.85, 1.85], [0, 2.25], [0.9, 1.74], [1.65, 1.3]],
    extra: [{ x: -0.5, y: 2.15, dir: 1 }] },
  { name: 'Two Breezes', start: -1.9, end: -2.15, wind: y => 0.18 * Math.tanh((1.62 - y) / 0.09), back: true,
    rings: [[-1.2, 1.38], [-0.35, 1.05], [0.5, 1.42], [0.2, 2.08], [-0.7, 1.85], [-1.5, 2.25]],
    extra: [{ x: 1.35, y: 2.0, dir: 1, climb: true }] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted pilots: how far ahead they think (s), reaction delay (s), height misjudged (m), shortest burn (s), dead band (m)
const BOT = { look: [0.6, 2.2, 3.4], delay: [0.6, 0.3, 0.18], err: [0.18, 0.078, 0.052], pulse: [0.7, 0.35, 0.12], band: [0.1, 0.05, 0.02], comp: [0, 0.75, 1], lead: [0, 0.6, 1.0], low: [0, 0.05, 0.06] };

export default class BalloonBurner extends Booth {
  static info = {
    id: 'balloonburner', name: 'Balloon Burner', icon: 'balloon',
    how: 'Hold the burner handle and pulse the trigger: hot air rises, cool air sinks. Float through every ring!',
    ace: 'Every ring clean',
    tip: 'The balloon answers late: stop burning before it reaches the ring, burn before it sinks too low.',
    items: 1, shell: { w: 5.6, d: 3.6, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    throwZ: -50,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    // the plan the scripted pilots follow: rings and helper points in travel order
    const pts = [...L.rings.map(([x, y], i) => ({ x, y, ring: i, dir: L.back && i >= 3 ? -1 : 1 })), ...(L.extra || [])];
    this.plan = L.back ? [...pts.filter(q => q.dir > 0).sort((a, b) => a.x - b.x), ...pts.filter(q => q.dir < 0).sort((a, b) => b.x - a.x)] : pts.sort((a, b) => a.x - b.x);

    // ---- the lake: a stone basin, dark water, a dock on the start side and a landing stage on the other
    const stone = new THREE.Color(p.stone || p.post), lw = 5.2, lz0 = -1.45, lz1 = -3.3, lzc = (lz0 + lz1) / 2, ld = lz0 - lz1;
    k.box(lw, 0.04, ld, [0, WATER - 0.02, lzc], p.dark, { ground: false });
    k.box(lw - 0.1, 0.004, ld - 0.1, [0, WATER + 0.002, lzc], new THREE.Color(p.accent).lerp(new THREE.Color(p.dark), 0.55), { ground: false });
    for (const s of [-1, 1]) {
      k.box(lw + 0.16, 0.56, 0.08, [0, 0.28, s > 0 ? lz0 + 0.04 : lz1 - 0.04], stone, { collide: true, mat: 'stone' });
      k.box(0.08, 0.56, ld + 0.16, [s * (lw / 2 + 0.04), 0.28, lzc], stone, { collide: true, mat: 'stone' });
    }
    k.box(lw + 0.26, 0.04, 0.14, [0, 0.58, lz0 + 0.04], p.cream, {});
    const sx = L.start < 0 ? -1 : 1;
    k.box(0.5, 0.06, 0.5, [sx * 2.1, FLOOR_Y - 0.33, PZ], p.wood, {});
    for (const e of [-1, 1]) k.cyl(0.03, 0.03, 0.5, [sx * 2.1 + e * 0.2, FLOOR_Y - 0.6, PZ + 0.2], p.wood, { seg: 8 });
    // striped mooring poles (bricole) round the lake, a few palazzo fronts behind it
    for (const [x, z] of [[-2.35, -1.7], [2.35, -1.7], [-2.3, -3.05], [2.3, -3.05], [-0.9, -3.1], [1.0, -3.1]]) {
      for (let j = 0; j < 4; j++) k.cyl(0.035, 0.035, 0.25, [x, WATER + 0.125 + j * 0.25, z], j % 2 ? p.cloth1 : p.cream, { seg: 8 });
      k.sphere(0.045, [x, WATER + 1.05, z], p.gold, { seg: 8 });
    }
    // (round six: the three palazzo fronts are built in decor())
    // the line the rings hang from, on two tall posts with lanterns
    for (const s of [-1, 1]) {
      k.cyl(0.04, 0.05, LINE_Y, [s * 2.55, LINE_Y / 2, PZ], p.post, { seg: 8, collide: true, mat: 'wood' });
      k.sphere(0.07, [s * 2.55, LINE_Y + 0.08, PZ], p.bulb, { glow: true, seg: 10 });
    }
    k.cyl(0.008, 0.008, 5.1, [0, LINE_Y, PZ], p.dark, { rot: [0, 0, Math.PI / 2], seg: 5 });
    // the palazzo in the lake (Up and Over): walls, a tiled roof, lit windows
    if (L.roof) {
      const R = L.roof, w = R.x1 - R.x0, h = R.y - WATER;
      k.box(w, h - 0.1, 0.5, [(R.x0 + R.x1) / 2, WATER + (h - 0.1) / 2, PZ], p.wall, { collide: true, mat: 'stone' });
      k.box(w + 0.06, 0.1, 0.56, [(R.x0 + R.x1) / 2, R.y - 0.05, PZ], p.red, {});
      for (let q = 0; q < 3; q++) k.box(0.1, 0.22, 0.02, [R.x0 + w * (q + 0.5) / 3, R.y - 0.45, PZ + 0.26], p.bulb2, { glow: true });
    }
    // ---- the burner post in front of you: a brass column, a heat gauge (glass tube), the valve handle
    k.lathe([[0.16, 0], [0.15, 0.04], [0.05, 0.08], [0.04, HY - 0.12], [0.07, HY - 0.06]], [HX, 0, HZ - 0.02], p.metal, { seg: 14, collide: true, mat: 'metal' });
    k.box(0.06, 0.32, 0.03, [HX, HY + 0.12, HZ - 0.09], p.trim, {});
    k.cyl(0.018, 0.018, 0.27, [HX, HY + 0.125, HZ - 0.07], p.glass, { seg: 10 });
    k.box(0.05, 0.006, 0.006, [HX, HY - 0.01 + 0.27 * HOVER, HZ - 0.05], p.cream, { glow: true });
    this.gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 8).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: p.gold }));
    this.gauge.position.set(HX, HY - 0.01, HZ - 0.07); this.root.add(this.gauge);
    this.handle = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.018, 0.018, 0.16, 12), color: p.cloth1, rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.SphereGeometry(0.024, 10, 8), color: p.gold, pos: [-0.085, 0, 0] },
      { geom: new THREE.SphereGeometry(0.024, 10, 8), color: p.gold, pos: [0.085, 0, 0] },
      { geom: new THREE.BoxGeometry(0.03, 0.06, 0.03), color: p.metal, pos: [0, -0.04, -0.02] },
      // round six: gilt grip rings and a trigger lever
      ...[-0.04, 0, 0.04].map(x => ({ geom: new THREE.TorusGeometry(0.019, 0.003, 4, 12), color: p.gold, pos: [x, 0, 0], rot: [0, Math.PI / 2, 0] })),
      { geom: new THREE.BoxGeometry(0.012, 0.035, 0.01), color: p.gold, pos: [0, -0.03, 0.02], rot: [0.4, 0, 0] },
    ]), this.game.material(0, 'vertex'));
    this.handle.position.set(HX, HY, HZ); this.root.add(this.handle);

    // ---- the rings: each its own mesh, so it can light up when passed
    this.rings = L.rings.map(([x, y], i) => {
      const gold = i === L.rings.length - 1;
      const m = new THREE.Mesh(new THREE.TorusGeometry(RING_R, 0.022, 8, 28), new THREE.MeshLambertMaterial({ color: gold ? p.gold : p.cream }));
      m.position.set(x, y, PZ); m.rotation.y = Math.PI / 2; this.root.add(m);
      k.cyl(0.004, 0.004, LINE_Y - y - RING_R, [x, (LINE_Y + y + RING_R) / 2, PZ], p.dark, { seg: 4 });
      return { x, y, i, m, gold, base: gold ? p.gold : p.cream };
    });

    // ---- the balloon: striped envelope, a gold band, cords, a wicker basket; and the burner flame
    const env = [];
    const gores = 8;
    for (let g = 0; g < gores; g++) {
      const prof = [[0.001, -0.2], [0.09, -0.15], [0.16, -0.04], [0.17, 0.06], [0.14, 0.15], [0.07, 0.2], [0.001, 0.215]].map(([r, y]) => new THREE.Vector2(r, y));
      env.push({ geom: new THREE.LatheGeometry(prof, 3, g * Math.PI * 2 / gores, Math.PI * 2 / gores), color: g % 2 ? p.cloth1 : p.cloth2 });
    }
    env.push({ geom: new THREE.TorusGeometry(0.165, 0.008, 5, 24), color: p.gold, pos: [0, 0.01, 0], rot: [Math.PI / 2, 0, 0] });
    for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) env.push({ geom: new THREE.CylinderGeometry(0.003, 0.003, 0.14, 4), color: p.dark, pos: [cx * 0.05, -0.25, cz * 0.05] });
    env.push({ geom: new THREE.BoxGeometry(0.09, 0.07, 0.09), color: p.wood, pos: [0, -0.33, 0] });
    env.push({ geom: new THREE.BoxGeometry(0.1, 0.012, 0.1), color: p.trim, pos: [0, -0.296, 0] });
    // round six: a gilt crown on top, tassels round the band, a woven basket with a gilt rim, a pennant, a burner ring
    env.push({ geom: new THREE.CylinderGeometry(0.035, 0.05, 0.03, 10), color: p.gold, pos: [0, 0.215, 0] });
    for (let i = 0; i < 6; i++) env.push({ geom: new THREE.ConeGeometry(0.009, 0.03, 5), color: p.gold, pos: [Math.cos(i * 1.047) * 0.04, 0.24, Math.sin(i * 1.047) * 0.04] });
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; env.push({ geom: new THREE.ConeGeometry(0.01, 0.035, 5), color: i % 2 ? p.gold : p.trim, pos: [Math.cos(a) * 0.168, -0.012, Math.sin(a) * 0.168], rot: [Math.PI, 0, 0] }); }
    for (const y of [-0.35, -0.325]) env.push({ geom: new THREE.BoxGeometry(0.094, 0.008, 0.094), color: new THREE.Color(p.wood).multiplyScalar(0.75), pos: [0, y, 0] });
    env.push({ geom: new THREE.TorusGeometry(0.045, 0.004, 4, 4), color: p.gold, pos: [0, -0.3, 0], rot: [Math.PI / 2, 0, Math.PI / 4] });
    env.push({ geom: new THREE.CylinderGeometry(0.025, 0.02, 0.02, 10), color: p.metal, pos: [0, -0.265, 0] });
    env.push({ geom: new THREE.BoxGeometry(0.002, 0.1, 0.002), color: p.gold, pos: [0.05, -0.27, 0.05] });
    env.push({ geom: new THREE.BoxGeometry(0.004, 0.025, 0.04), color: p.cloth1, pos: [0.05, -0.235, 0.07] });
    this.balloon = new THREE.Mesh(merged(env), this.game.material(0, 'vertex'));
    this.game.scene.add(this.balloon); (this.dyn ||= []).push(this.balloon);
    this.flame = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 8), new THREE.MeshBasicMaterial({ color: p.bulb }));
    this.flame.position.set(0, -0.24, 0); this.balloon.add(this.flame);
    this.holds = [false, false];
    this._place();
    this.decor();
  }

  // ---- round six: the lagoon diorama dressed up. Three real palazzo fronts behind the lake (a campanile on one), a
  // low balustrade on the basin's front kerb, gilt caps on the mooring poles, the ring line's posts with plinths,
  // gilt bands and lanterns, a wide Venetian gate high over the whole booth (clear of the balloon's sky), the palazzo
  // in the lake with a cornice and a balcony, and a dressed burner post.
  decor() {
    const k = this.kit, p = this.pal, L = this.L, st = stoneOf(p), lz0 = -1.45;
    palazzo(k, p, { x: -1.85, w: 1.3, z: -3.6, h: 2.5, arches: 2, windows: 3, seed: 3 });
    palazzo(k, p, { x: -0.35, w: 1.5, z: -3.65, h: 3.1, arches: 3, windows: 3, seed: 8 });
    palazzo(k, p, { x: 1.35, w: 1.55, z: -3.6, h: 2.7, arches: 3, windows: 3, seed: 14, campanile: 'right' });
    // the balustrade on the front kerb
    for (let i = 0; i <= 40; i++) k.lathe([[0.001, 0], [0.02, 0.01], [0.012, 0.06], [0.024, 0.13], [0.012, 0.19], [0.02, 0.21], [0.001, 0.22]], [-2.6 + i * 0.13, 0.6, lz0 + 0.04], tint(st, i, 0.06), { seg: 6 });
    k.box(5.48, 0.035, 0.1, [0, 0.835, lz0 + 0.04], st, {});
    k.box(5.4, 0.01, 0.01, [0, 0.81, lz0 + 0.095], p.gold, { ground: false });
    // gilt caps on the mooring poles
    for (const [x, z] of [[-2.35, -1.7], [2.35, -1.7], [-2.3, -3.05], [2.3, -3.05], [-0.9, -3.1], [1.0, -3.1]]) { k.cone(0.022, 0.08, [x, WATER + 1.13, z], p.gold, { seg: 8, ground: false }); k.torus(0.036, 0.006, [x, WATER + 0.98, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 10, tseg: 4, ground: false }); }
    // the ring line's posts
    for (const s of [-1, 1]) {
      k.box(0.18, 0.12, 0.18, [s * 2.55, WATER + 0.06 + 0.0, PZ], tint(st, s, 0.06), {});
      for (const y of [1.0, 1.8, 2.6]) k.torus(0.05, 0.009, [s * 2.55, y, PZ], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 12, tseg: 4 });
      k.cone(0.08, 0.06, [s * 2.55, LINE_Y + 0.17, PZ], p.gold, { seg: 10, ground: false });
      k.box(0.2, 0.012, 0.012, [s * 2.45, LINE_Y - 0.25, PZ], p.gold, { ground: false });
      lantern(k, p, [s * 2.37, LINE_Y - 0.25, PZ], 0.9, s > 0 ? p.bulb2 : p.bulb);
    }
    // the gate high over the booth (its beam sits above every sight line to the balloon)
    gate(k, p, { w: 5.36, z: -1.2, h: 2.45, r: 0.08, half: 0.42, sag: 0.08 });
    // the palazzo in the lake (Up and Over)
    if (L.roof) {
      const R = L.roof, w = R.x1 - R.x0, xc = (R.x0 + R.x1) / 2;
      k.box(w + 0.1, 0.04, 0.6, [xc, R.y - 0.12, PZ], st, { ground: false });
      for (let i = 0; i < 6; i++) k.box(0.1, 0.06, 0.03, [R.x0 + 0.06 + i * (w - 0.12) / 5, R.y + 0.03, PZ + 0.27], tint(p.red, i, 0.12), { ground: false });
      k.box(w * 0.7, 0.025, 0.08, [xc, R.y - 0.62, PZ + 0.29], st, { ground: false });
      k.box(w * 0.7, 0.008, 0.008, [xc, R.y - 0.56, PZ + 0.32], p.gold, { ground: false });
      for (const s of [-1, 1]) k.box(0.04, R.y - WATER - 0.15, 0.03, [xc + s * (w / 2 - 0.02), WATER + (R.y - WATER - 0.15) / 2, PZ + 0.26], st, { ground: false });
    }
    // the burner post: gilt bands, a little flame dish on top, a dial ring round the gauge
    for (const y of [0.08, 0.5, HY - 0.1]) k.torus(0.05 + (y < 0.1 ? 0.03 : 0), 0.008, [HX, y, HZ - 0.02], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 4 });
    k.box(0.075, 0.34, 0.012, [HX, HY + 0.12, HZ - 0.105], p.gold, { ground: false });
    k.lathe([[0.001, 0], [0.035, 0.01], [0.04, 0.03], [0.03, 0.035]], [HX, HY + 0.28, HZ - 0.09], p.gold, { seg: 12 });
    k.sphere(0.018, [HX, HY + 0.31, HZ - 0.09], p.bulb, { glow: true, seg: 8 });
  }

  // one invisible "item" at the handle: it lets the fair start a turn when you reach for it. Nothing is thrown here.
  makeItem() {
    const t = this.kit.thing(new THREE.SphereGeometry(0.01, 4, 3), 0xffffff, [HX, HY, HZ], { type: 'ball', r: 0.01 }, { mass: 0.05 });
    t.mesh.visible = false;
    return this.item(t, { kind: 'handle', tool: true, radius: 0.04 });
  }
  _buildTray() { return new THREE.Group(); }
  slotPos() { return this.kit.toWorld([HX, this.hy ?? HY, HZ]); }

  _place() {
    const L = this.L;
    this.bx = L.start; this.by = FLOOR_Y; this.vy = 0; this.heat = HOVER * 0.9; this.burn = false; this.sway = 0;
    this._draw();
  }
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.hy = HY + clamp(this.fitY || 0, -0.08, 0.1);
    this.handle.position.y = this.hy;
    this.t0 = -1; this.ended = false; this.holds = [false, false]; this.wet = false; this.done = new Map(); this.clean = 0; this.clips = 0;
    for (const r of this.rings) r.m.material.color.set(r.base);
    this.detail = '';
    this._place();
  }
  get rt() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }
  handlePos() { return this.kit.toWorld([HX, this.hy, HZ]); }

  // ------------------------------------------------------------------ hands: take the handle, pull the trigger to burn
  _hands() {
    const hp = this.handlePos();
    this.burn = false;
    for (const h of this.game.input.hands) {
      if (!h.connected) continue;
      const i = h.index, near = h.holdPoint().distanceTo(hp) < 0.16;
      if (this.holds[i] && (h.up('grip') || this.state !== 'play')) this.holds[i] = false;
      if (this.state !== 'play' || this.ended) continue;
      if (!this.holds[i] && near && h.down('grip')) { this.holds[i] = true; h.pulse(0.3, 25); this.game.audio?.play('pick', { pos: hp }); this._start(); }
      if ((this.holds[i] || near) && h.triggerOn) { this.burn = true; this._start(); }
    }
  }
  _start() {
    if (this.t0 >= 0) return;
    this.t0 = this.turnTime;
    this.game.audio?.play('whistle', { pos: this.handlePos() });
    this.game.fx?.say?.('Up she goes!', this.kit.toWorld([this.L.start, 1.7, PZ]));
  }

  // ------------------------------------------------------------------ the balloon
  // one small step of the flight (booth-local), shared by the game and the scripted pilots' look-ahead
  static fly(s, burn, wind, roof, dt) {
    s.heat = clamp(s.heat + (burn ? HEAT : 0) * dt - COOL * s.heat * dt, 0, 1);
    s.vy = clamp(s.vy + (LIFT * (s.heat - HOVER) - DRAG * s.vy) * dt, -VMAX, VMAX);
    s.y += s.vy * dt;
    let vx = wind(s.y);
    if (roof) {
      const top = roof.y + 0.33;
      if (s.x + 0.17 > roof.x0 && s.x - 0.17 < roof.x1) { if (s.y < top) { if (s.prevY >= top - 0.002) { s.y = top; s.vy = Math.max(0, s.vy); } } }
      else if (s.y < top && vx > 0 && s.x + 0.17 + vx * dt > roof.x0 && s.x < roof.x0) { vx = 0; s.bump = true; }
    }
    s.x += vx * dt; s.prevY = s.y;
    if (s.y < FLOOR_Y) { s.y = FLOOR_Y; s.vy = Math.max(0, s.vy); s.wet = true; }
    if (s.y > CEIL) { s.y = CEIL; s.vy = Math.min(0, s.vy); }
    return s;
  }
  tick(dt) {
    if (this.state === 'play' && this.t0 >= 0 && !this.ended) {
      const L = this.L, n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
      const s = { x: this.bx, y: this.by, vy: this.vy, heat: this.heat, prevY: this.by };
      for (let k = 0; k < n; k++) {
        const x0 = s.x, y0 = s.y;
        s.bump = false; s.wet = false;
        BalloonBurner.fly(s, this.burn, L.wind, L.roof, h);
        if (s.bump && !this.bumped) { this.bumped = true; this._feel(0.5, 'wood'); }
        if (!s.bump) this.bumped = false;
        if (s.wet && !this.wet) { this.wet = true; this._feel(0.4, 'splash'); this.game.fx?.burst?.('splash', this.kit.toWorld([s.x, WATER, PZ]), this.pal.glass, 0.4); }
        if (!s.wet && s.y > FLOOR_Y + 0.05) this.wet = false;
        for (const r of this.rings) {
          if (this.done.has(r.i) || (x0 - r.x) * (s.x - r.x) > 0 || x0 === s.x) continue;
          const dy = Math.abs((y0 + s.y) / 2 - r.y); this.lastDy = +((y0 + s.y) / 2 - r.y).toFixed(2);
          if (dy < CLEAN) this._ring(r, true);
          else if (dy < CLIP) { this._ring(r, false); s.vy += Math.sign(s.y - r.y || 1) * 0.12; }
        }
      }
      this.bx = s.x; this.by = s.y; this.vy = s.vy; this.heat = s.heat;
      if (this.burn) { this.burnT = (this.burnT || 0) + dt; if (this.burnT > 0.12) { this.burnT = 0; for (const hh of this.game.input.hands) if (this.holds[hh.index]) hh.pulse(0.18, 30); } }
      if (this.burn && !this.wasBurn) this.game.audio?.play('whoosh', { pos: this.balloon.position, strength: 0.5 });
      this.wasBurn = this.burn;
      const out = L.back ? (this.bx < L.end && this.rt > 3) || this.bx > 2.3 : this.bx > L.end;
      if (out || this.rt >= LIMIT) this._end();
    }
    this._draw();
  }
  _feel(s, sound) {
    this.game.audio?.play(sound, { pos: this.balloon.position, strength: s });
    for (const h of this.game.input.hands) if (this.holds[h.index]) h.pulse(s, 60);
  }
  _ring(r, clean) {
    this.done.set(r.i, clean);
    const at = this.kit.toWorld([r.x, r.y + 0.35, PZ]);
    if (clean) { this.clean++; r.m.material.color.set(this.pal.gold); this.award(Math.round((this.L.ringPts || RING_PTS) / this.rings.length), '', at); this.game.fx?.burst?.('sparkle', at, this.pal.gold, 0.5); this.game.audio?.play('ding', { pos: at }); }
    else { this.clips++; r.m.material.color.set(this.pal.bulb2); this.award(Math.round(CLIP_PTS / this.rings.length), 'clip', at); this._feel(0.45, 'wood'); }
    for (const h of this.game.input.hands) if (this.holds[h.index]) h.pulse(clean ? 0.5 : 0.7, clean ? 50 : 90);
    this.log.push({ ev: 'ring', i: r.i, clean, dy: this.lastDy, t: +this.rt.toFixed(2) });
    this.detail = `${this.clean} clean` + (this.clips ? `, ${this.clips} clipped` : '') + ` of ${this.rings.length}`;
  }
  _end() {
    this.ended = true; this.burn = false;
    const at = this.kit.toWorld([this.bx, this.by + 0.4, PZ]), n = this.rings.length;
    this.detail = `${this.clean} clean` + (this.clips ? `, ${this.clips} clipped` : '') + ` of ${n} rings`;
    if (this.clean === n) { this.makeAce(at); this.detail = `All ${n} rings clean!`; this.game.fx?.burst?.('confetti', at, this.pal.gold); }
    else this.game.audio?.play(this.clean + this.clips ? 'bell' : 'nope', { pos: at });
    this.log.push({ ev: 'end', clean: this.clean, clips: this.clips, t: +this.rt.toFixed(2) });
    this.later(1.2, () => this.clear());
  }
  _draw() {
    const t = this.game.phys.time;
    this.sway = 0.04 * Math.sin(t * 0.9) + clamp(this.vy * 0.15, -0.05, 0.05);
    this.balloon.position.copy(this.kit.toWorld([this.bx, this.by, PZ]));
    this.balloon.quaternion.copy(this.rootQ).multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), this.sway)).multiply(ry(t * 0.15));
    this.flame.visible = !!this.burn;
    if (this.burn) this.flame.scale.setScalar(0.85 + 0.3 * Math.abs(Math.sin(t * 23)));
    this.gauge.scale.y = Math.max(0.001, this.heat * 0.27);
    this.gauge.material.color.set(this.heat > HOVER ? this.pal.gold : this.pal.bulb2);
  }
  idleTick() { this._draw(); }
  busy() { return false; }
  aimTargets() { return []; }
  finish() { this.holds = [false, false]; this.burn = false; super.finish(); }

  // ------------------------------------------------------------------ a scripted pilot
  // Takes the handle, then every frame looks at the balloon (a moment late, by skill) and its heat gauge, picks the
  // next ring (or the point above the roof, or the climb into the upper breeze), and thinks ahead: "if I stop burning
  // now, how high will it get in the next few seconds?" Burn while that's short of the ring. Beginners think only a
  // second ahead (so they overshoot and bounce), misjudge heights more and hold the trigger longer.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), S = {};
    for (const key in BOT) S[key] = Math.max(0.0, bySkill(skill, BOT[key]));
    const focus = 0.7 + 0.6 * rnd(); S.err *= focus; S.delay *= focus;
    const side = this.side === -1 ? 'left' : 'right', h = d.hand(side);
    const q = this.rootQ.clone();
    await d.move(side, this.handlePos().sub(h.holdOffset.clone().applyQuaternion(q)), 0.5, q);
    await d.set(side, 'grip', 1);
    await d.wait(side, 0.3 + 0.4 * rnd());
    const errs = this.plan.map(() => g() * S.err);
    const hist = [];
    let k = 0, on = false, since = 0;
    await d.custom(side, (hh, t, dt) => {
      if (!alive()) { hh.trigger = 0; return true; }
      hist.push({ t, x: this.bx, y: this.by, vy: this.vy, heat: this.heat });
      while (hist.length > 2 && hist[1].t <= t - S.delay) hist.shift();
      const o = hist[0];
      while (k < this.plan.length && ((o.x - this.plan[k].x) * this.plan[k].dir > 0 || (this.plan[k].climb && o.y > this.plan[k].y - 0.12))) k++;
      // a practised pilot already flies for the next ring in the last moment before this one
      let j = Math.min(k, this.plan.length - 1);
      const cur = this.plan[j], vx = this.L.wind(o.y);
      if (j + 1 < this.plan.length && vx * cur.dir > 0 && (cur.x - o.x) / vx < S.lead && Math.abs(o.y - cur.y - errs[j]) < 0.06) j++;
      const wp = this.plan[j];
      const want = wp.y + errs[j] - S.low;   // they learn it tends to float a little high
      // the highest it will get over the next few seconds if I stop burning now
      const s = { x: o.x, y: o.y, vy: o.vy, heat: o.heat + g() * 0.02, prevY: o.y };
      if (on) for (let i = 0; i < 4; i++) BalloonBurner.fly(s, true, this.L.wind, null, S.delay * S.comp / 4);   // a practised pilot allows for the burn they haven't stopped yet
      // where it will be when it reaches the ring (or as far ahead as they think) if they stop burning now
      for (let i = 0; i < S.look * 20; i++) {
        const x0 = s.x;
        BalloonBurner.fly(s, false, this.L.wind, null, 0.05);
        if ((x0 - wp.x) * (s.x - wp.x) <= 0 && x0 !== s.x) break;
      }
      since += dt;
      const need = s.y < want - S.band;
      if (on && since >= S.pulse && !need) { on = false; since = 0; }
      else if (!on && need) { on = true; since = 0; }
      hh.trigger = on ? 1 : 0;
      return false;
    });
    await d.set(side, 'trigger', 0);
    await d.set(side, 'grip', 0);
  }
}

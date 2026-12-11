// HIGH STRIKER: a tall tower with a lantern puck on a track and a bell at the top. Grab the mallet and strike the pad
// on the lever in front of you; the puck flies up the track. Ring the bell and the big lantern on top lights up.
// Real-life trick: a real striker rewards a square, centred blow far more than raw strength (an off-centre hit loses
// most of its energy into the lever's frame), which is why small people with good aim can ring it.
// Here: the puck's height is (head speed x centredness x how straight down the blow is / the tower's ring speed)
// squared, like the energy a real puck gets. On the gold tower a dead-centre, straight-down hit at 7 m/s rings it;
// 2 cm off needs ~18% more speed, 4 cm off ~70% more.
// The swing stays small: the pad sits at waist height right in front, and the mallet reaches it from where you stand.
// Layouts: CLASSIC (one tower); SWINGING LEVER (the lever's pad end sweeps slowly side to side on a curved track: time
// your blow or lead it); TWIN BELLS (a short silver tower that is easier to ring but tops out at 60, and the tall gold one).
// Points: 3 swings, the best one counts: 99 x the height on the gold tower, 60 x the height on the silver one.
// ACE: ring the gold bell.
import { THREE, V3, Q, clamp, makeCanvas, FONT, hex, rrect } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.45;                                   // you stand here on every line: the pad has to be in reach
const PAD_Y = 0.74, PAD_Z = STAND - 0.72, PAD_R = 0.11;   // top of the striking pad, its z, cushion radius
const HEAD_D = 0.36, HEAD_R = 0.066, HEAD_L = 0.16;   // mallet head: distance from the grip, radius, barrel length
const LEVER_Y = 0.66, TOWER_Z = -1.02, TRACK_Y0 = 0.86, PUCK_DZ = 0.12;
const V_MIN = 1.4;      // slower is a tap, not a swing (no swing used)
const SWEET = 0.036;    // centredness falloff (m): 1 cm off keeps 96%, 3 cm 72%, 5 cm 50%
const SWINGS = 3;
// Layouts. Per tower: x of the tower, x of its pad, top of its track, ring speed (m/s, headset: tune here), points at the top.
// swing: the lever sweeps (amplitude rad, period s).
const LAYOUTS = [
  { name: 'Classic', arch: 0.78, board: 1.12, towers: [{ x: 0, padX: 0, top: 3.02, vfull: 6.95, max: 99, gold: true, labels: -1 }] },
  { name: 'Swinging Lever', arch: 0.78, board: 1.12, swing: { amp: 0.26, period: 3.8 }, towers: [{ x: 0, padX: 0, top: 3.02, vfull: 6.75, max: 99, gold: true, labels: -1 }] },
  { name: 'Twin Bells', arch: 1.02, board: 0.78, towers: [
    { x: -0.46, padX: -0.19, top: 2.22, vfull: 5.7, max: 60, gold: false, labels: -1 },
    { x: 0.46, padX: 0.19, top: 3.02, vfull: 6.8, max: 99, gold: true, labels: 1 }] },
];
// scripted players (see bot()): head speed, its spread, aim error per axis (m), how well they lead a moving pad,
// and on Twin Bells which tower they pick
const BOT = { v: [5.0, 6.35, 6.95], vSd: [0.9, 1.25, 0.5], aim: [0.035, 0.024, 0.012], lead: [0.35, 0.75, 1] };
const TIERS = [[0, 'Sprout'], [0.14, 'Ladybug'], [0.28, 'Bumblebee'], [0.42, 'Bunny'], [0.57, 'Fox'], [0.71, 'Bear'], [0.85, 'Moose']];

const aimK = d => 0.42 + 0.58 * Math.exp(-((d / SWEET) ** 2));
const dirK = c => clamp(0.5 + 0.5 * c / 0.75, 0.5, 1);      // c = how straight down (1) the blow is
const tierOf = f => TIERS.filter(t => f >= t[0]).pop()[1];
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const rx = a => new Q().setFromAxisAngle(new V3(1, 0, 0), a);
const ry = a => new Q().setFromAxisAngle(new V3(0, 1, 0), a);
// a bot number by skill: linear between anchors at skill 0.25 (young kid), 0.6 (casual adult), 0.95 (practised)
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);

export default class HighStriker extends Booth {
  static info = {
    id: 'striker', name: 'High Striker', icon: 'bell',
    how: 'Grab the mallet and hit the pad: fast AND dead centre sends the lantern up.', ace: 'Ring the gold bell',
    items: 1, shell: false, wrap: 1.2,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal;
    this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();

    // ---- a round stage, the player's mat, a low fence
    k.cyl(1.45, 1.5, 0.06, [0, 0.03, -0.55], p.floor, { collide: true, mat: 'wood', seg: 28, shade: 0.1 });
    k.cyl(0.42, 0.42, 0.012, [0, 0.066, STAND], p.cloth1, { seg: 24 });
    k.torus(0.42, 0.012, [0, 0.07, STAND], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 28 });
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.62 + i * 0.22);
      const x = Math.cos(a) * 1.42, z = -0.55 + Math.sin(a) * 1.42;
      k.cyl(0.025, 0.03, 0.5, [x, 0.3, z], p.post, { seg: 8 });
      k.sphere(0.035, [x, 0.57, z], i % 2 ? p.cloth1 : p.gold, { seg: 8 });
    }

    // ---- arch with the sign over the top, bulbs up the posts, the theme's finials
    const st = this.game.theme.style, ax = this.L.arch;
    for (const s of [-1, 1]) {
      k.cyl(0.05, 0.06, 4.75, [s * ax, 2.375, TOWER_Z], p.post, { collide: true, mat: 'wood', seg: 10 });
      if (st === 'gothic') { k.sphere(0.07, [s * ax, 4.82, TOWER_Z], p.metal, {}); k.cone(0.03, 0.18, [s * ax, 4.95, TOWER_Z], p.metal, {}); }
      else if (st === 'cloud') k.sphere(0.09, [s * ax, 4.82, TOWER_Z], p.gold, {});
      else k.cone(0.1, 0.26, [s * ax, 4.88, TOWER_Z], p.cloth1, { seg: 10 });
      for (let i = 0; i < 14; i++) k.sphere(0.02, [s * ax, 0.4 + i * 0.29, TOWER_Z + 0.06], i % 3 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    }
    k.box(2 * ax + 0.06, 0.08, 0.1, [0, 4.22, TOWER_Z], p.trim, {});
    k.box(1.5, 0.5, 0.05, [0, 4.5, TOWER_Z + 0.02], p.trim, { ground: false });
    this.signAt = { pos: [0, 4.5, TOWER_Z + 0.05], w: 1.4, h: 0.42 };
    const nb = Math.round(ax * 10);
    for (let i = 0; i <= nb; i++) k.sphere(0.022, [-ax + 0.03 + i * (2 * ax - 0.06) / nb, 4.17, TOWER_Z + 0.07], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });

    // ---- the towers, their levers, pucks, bells and lanterns
    this.towers = this.L.towers.map(t => this._tower(t));
    this.prevHead = null;
    this.onStep(dt => this._step(dt));
    this.buildMidway(ax);
  }

  // ---- round six (looks only, no colliders): a striped strongman tent behind the tower with pennant ropes from the
  // arch, crates and a prop barbell, a carved crown marquee over the sign, rope-wrapped and brass-banded arch posts,
  // a planked stage rim with brass studs
  buildMidway(ax) {
    const k = this.kit, p = this.pal, C = c => new THREE.Color(c), tint = (c, i) => C(c).multiplyScalar(0.9 + (Math.abs(Math.round(i * 37)) % 10) / 70);
    // the tent: a ring of striped wall panels, a peaked roof of striped gores, a scalloped valance, a flag on top
    const tz = -4.0, R = 1.7, wh = 1.5, n = 16, RR = R + 0.2, rh = 1.3;
    for (let i = 0; i < n; i++) {
      const t0 = Math.PI * 2 * i / n, dt = Math.PI * 2 / n, c = i % 2 ? p.cloth1 : p.cloth2;
      k.add(new THREE.CylinderGeometry(R, R, wh, 3, 1, true, t0, dt), [0, wh / 2, tz], c, {});
      k.add(new THREE.ConeGeometry(RR, rh, 3, 1, true, t0, dt), [0, wh + rh / 2, tz], c, { ground: false });
      const a = t0 + dt / 2, w = 2 * RR * Math.sin(dt / 2);
      k.cyl(w * 0.28, w * 0.28, 0.02, [Math.sin(a) * (RR + 0.01), wh + 0.02, tz + Math.cos(a) * (RR + 0.01)], i % 2 ? p.cloth2 : p.cloth1, { rot: [Math.PI / 2, a, 0], seg: 10, ground: false });
    }
    k.cyl(0.02, 0.02, 0.6, [0, wh + rh + 0.25, tz], p.trim, { seg: 6 });
    k.sphere(0.05, [0, wh + rh + 0.57, tz], p.gold, { seg: 8 });
    k.cone(0.16, 0.36, [0.18, wh + rh + 0.42, tz], p.red, { seg: 3, rot: [0, 0, -Math.PI / 2], scale: [1, 1, 0.12] });
    // the tent's open door with a glowing inside, and a brass-framed poster either side
    k.box(0.8, 1.2, 0.02, [0, 0.6, tz + R + 0.02], C(p.bulb).multiplyScalar(0.85), { glow: true });
    for (const s of [-1, 1]) { k.box(0.32, 1.3, 0.03, [s * 0.52, 0.65, tz + R + 0.04], p.cloth1, { rot: [0, s * 0.25, 0] }); k.cyl(0.03, 0.03, 1.5, [s * 0.42, 0.75, tz + R + 0.06], p.gold, { seg: 6 }); }
    for (const s of [-1, 1]) {
      const x = s * 1.3, z = tz + R * 0.8;
      k.box(0.5, 0.7, 0.04, [x, 0.75, z], p.trim, { rot: [0, s * -0.6, 0] });
      k.box(0.42, 0.6, 0.045, [x, 0.75, z], p.cream, { rot: [0, s * -0.6, 0] });
      k.sphere(0.08, [x, 0.85, z + 0.03], p.gold, { seg: 10, scale: [1, 1, 0.3] });
      k.box(0.25, 0.04, 0.05, [x, 0.6, z + 0.02], p.red, { rot: [0, s * -0.6, 0] });
    }
    // pennant ropes from the arch tops down to the tent
    for (const s of [-1, 1]) {
      const a = new V3(s * ax, 4.6, TOWER_Z), b = new V3(s * 0.35, wh + rh * 0.7, tz + 0.5), m = 9;
      for (let i = 0; i < m; i++) {
        const t = (i + 0.5) / m, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 0.25, z = a.z + (b.z - a.z) * t;
        k.cone(0.05, 0.12, [x, y - 0.07, z], [p.red, p.yellow, p.blue, p.cloth2][i % 4], { rot: [Math.PI, 0, 0], seg: 3, ground: false });
      }
      const d = b.clone().sub(a);
      k.cyl(0.004, 0.004, d.length(), [(a.x + b.x) / 2, (a.y + b.y) / 2 - 0.12, (a.z + b.z) / 2], p.cream, { seg: 3, rot: new Q().setFromUnitVectors(new V3(0, 1, 0), d.clone().normalize()) });
    }
    // crates, a prop barbell and a coil of rope by the tent
    for (const [x, y, z, r, c] of [[-1.55, 0, -2.0, 0.2, p.wood], [-1.3, 0, -1.75, -0.3, p.deck], [-1.45, 0.32, -1.9, 0.5, p.wood], [1.5, 0, -2.1, -0.1, p.deck]]) {
      k.box(0.32, 0.32, 0.32, [x, 0.16 + y, z], tint(c, x * 10 + y), { rot: [0, r, 0] });
      k.box(0.34, 0.04, 0.34, [x, 0.27 + y, z], C(c).multiplyScalar(0.75), { rot: [0, r, 0] });
    }
    k.cyl(0.015, 0.015, 0.9, [1.3, 0.14, -1.7], p.metal, { rot: [0, 0.3, Math.PI / 2], seg: 8 });
    for (const s of [-1, 1]) k.sphere(0.13, [1.3 + s * 0.43 * Math.cos(0.3), 0.14, -1.7 - s * 0.43 * Math.sin(0.3)], p.dark, { seg: 12 });
    k.torus(0.13, 0.03, [1.65, 0.13, -1.6], p.cream, { rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 5 });
    k.torus(0.1, 0.03, [1.65, 0.19, -1.6], p.cream, { rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 5 });
    // a crown marquee over the sign: a gilded scalloped crest, bulbs round its rim, a star on top
    for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; k.cyl(0.09, 0.09, 0.03, [Math.cos(a) * 0.62, 4.75 + Math.sin(a) * 0.32, TOWER_Z + 0.01], i % 2 ? p.gold : p.cloth1, { rot: [Math.PI / 2, 0, 0], seg: 12, ground: false }); }
    k.box(1.6, 0.05, 0.08, [0, 4.77, TOWER_Z + 0.02], p.gold);
    for (let i = 0; i <= 10; i++) { const a = Math.PI * i / 10; k.sphere(0.02, [Math.cos(a) * 0.72, 4.77 + Math.sin(a) * 0.4, TOWER_Z + 0.05], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 }); }
    k.cone(0.07, 0.14, [0, 5.25, TOWER_Z + 0.02], p.gold, { seg: 5 });
    k.sphere(0.04, [0, 5.17, TOWER_Z + 0.04], p.bulb2, { glow: true, seg: 8 });
    // the arch posts: brass bands, rope wraps, carved scroll brackets under the beam
    for (const s of [-1, 1]) {
      for (const y of [0.25, 1.6, 3.0]) k.cyl(0.07, 0.07, 0.04, [s * ax, y, TOWER_Z], p.gold, { seg: 10 });
      for (let j = 0; j < 8; j++) k.torus(0.058, 0.008, [s * ax, 2.2 + j * 0.022, TOWER_Z], p.cream, { rot: [Math.PI / 2, 0, 0], seg: 10, tseg: 3 });
      k.torus(0.12, 0.022, [s * (ax - 0.13), 4.06, TOWER_Z], p.trim, { arc: Math.PI * 0.75, rot: [0, 0, s > 0 ? Math.PI * 0.75 : -Math.PI * 0.5], seg: 12, tseg: 4 });
      k.cyl(0.11, 0.13, 0.12, [s * ax, 0.06, TOWER_Z], p.trim, { seg: 10 });
    }
    // the stage rim: planks round its edge, brass studs
    for (let i = 0; i < 28; i++) { const a = Math.PI * 2 * i / 28; k.sphere(0.012, [Math.cos(a) * 1.47, 0.062, -0.55 + Math.sin(a) * 1.47], p.gold, { seg: 4, ground: false }); }
    k.torus(1.475, 0.015, [0, 0.06, -0.55], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 4 });
  }

  // One tower: a post, a painted scale board with tier bands and labels, rails, a bell and a lantern, and its lever.
  _tower(cfg) {
    const k = this.kit, p = this.pal, X = cfg.x, Y1 = cfg.top, bellY = Y1 + 0.14, H = bellY + 0.55, bw = this.L.board;
    const T = { ...cfg, Y1, bellY, puckZ: TOWER_Z + PUCK_DZ, puckAnim: null, levT: -1, ringT: -1 };
    k.box(0.2, H, 0.14, [X, H / 2, TOWER_Z - 0.04], p.wall, { collide: true, mat: 'wood' });
    k.box(0.36, 0.18, 0.3, [X, 0.09, TOWER_Z], p.trim, { collide: true, mat: 'wood' });          // foot
    k.box(bw, Y1 - TRACK_Y0 + 0.16, 0.03, [X, (TRACK_Y0 + Y1) / 2, TOWER_Z + 0.04], p.trim, {});
    const bands = [p.green, p.teal, p.blue, p.purple, p.pink, p.accent, p.red];
    for (let i = 0; i < TIERS.length; i++) {
      const f0 = TIERS[i][0], f1 = i + 1 < TIERS.length ? TIERS[i + 1][0] : 1;
      const y0 = TRACK_Y0 + f0 * (Y1 - TRACK_Y0), y1 = TRACK_Y0 + f1 * (Y1 - TRACK_Y0);
      k.box(bw - 0.06, (y1 - y0) - 0.012, 0.012, [X, (y0 + y1) / 2, TOWER_Z + 0.058], bands[i], { ground: false });
      k.box(bw - 0.02, 0.012, 0.016, [X, y0, TOWER_Z + 0.062], p.cream, { ground: false });            // tier line
    }
    k.box(bw - 0.06, 0.1, 0.012, [X, Y1 + 0.05, TOWER_Z + 0.058], cfg.gold ? p.gold : p.metal, { ground: false });
    for (const s of [-1, 1]) k.cyl(0.009, 0.009, Y1 - TRACK_Y0 + 0.2, [X + s * 0.06, (TRACK_Y0 + Y1) / 2 + 0.05, T.puckZ], p.metal, { seg: 8 });
    const nbulb = Math.round((Y1 - TRACK_Y0) / 0.135);
    for (let i = 0; i <= nbulb; i++) for (const s of [-1, 1]) k.sphere(0.019, [X + s * (bw / 2), TRACK_Y0 + i * (Y1 - TRACK_Y0) / nbulb, TOWER_Z + 0.07], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    k.box(0.05, 0.05, 0.22, [X, bellY + 0.17, TOWER_Z + 0.07], p.metal, {});
    k.cone(0.15, 0.12, [X, H + 0.33, TOWER_Z - 0.04], p.cloth1, { seg: 12 });
    k.sphere(0.03, [X, H + 0.41, TOWER_Z - 0.04], cfg.gold ? p.gold : p.metal, { seg: 8 });
    k.cyl(0.11, 0.11, 0.02, [X, H + 0.02, TOWER_Z - 0.04], p.metal, { seg: 12 });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; k.cyl(0.008, 0.008, 0.26, [X + Math.cos(a) * 0.1, H + 0.15, TOWER_Z - 0.04 + Math.sin(a) * 0.1], p.metal, { seg: 6 }); }

    // the lever runs from the pad to the tower foot; it pivots a quarter of the way from the foot
    const foot = new V3(X, 0, TOWER_Z + 0.12), pad = new V3(cfg.padX, 0, PAD_Z);
    T.pivot = foot.clone().lerp(pad, 0.25);
    T.padD = pad.distanceTo(T.pivot); T.towD = -foot.distanceTo(T.pivot);
    T.yaw0 = Math.atan2(pad.x - T.pivot.x, pad.z - T.pivot.z);
    for (const s of [-1, 1]) {
      const o = new V3(s * 0.07, 0, 0).applyQuaternion(ry(T.yaw0));
      k.box(0.03, LEVER_Y, 0.05, [T.pivot.x + o.x, LEVER_Y / 2, T.pivot.z + o.z], p.metal, { rot: [0, T.yaw0, s * 0.12] });
    }
    k.cyl(0.02, 0.02, 0.18, [T.pivot.x, LEVER_Y, T.pivot.z], p.metal, { rot: [0, T.yaw0, Math.PI / 2], seg: 8 });
    if (this.L.swing) {
      // a curved track the swinging pad end rides on, held up by three posts
      const A = this.L.swing.amp + 0.08, R = T.padD, y = PAD_Y - 0.115;
      k.torus(R, 0.016, [T.pivot.x, y, T.pivot.z], p.metal, { rot: [Math.PI / 2, 0, Math.PI / 2 - A], arc: 2 * A, seg: 24, tseg: 6 });
      for (const a of [-A, 0, A]) k.cyl(0.02, 0.025, y, [T.pivot.x + Math.sin(a) * R, y / 2, T.pivot.z + Math.cos(a) * R], p.post, { seg: 8 });
    } else {
      k.cyl(0.05, 0.06, PAD_Y - 0.12, [cfg.padX, (PAD_Y - 0.12) / 2, PAD_Z], p.post, { seg: 10 });
      k.cyl(0.055, 0.055, 0.03, [cfg.padX, PAD_Y - 0.11, PAD_Z], p.dark, { seg: 12 });
    }
    const mat = this.game.material(0, 'vertex'), bl = T.padD - T.towD, yPad = PAD_Y - LEVER_Y - 0.0225;
    T.lever = k.thing(merged([
      { geom: new THREE.BoxGeometry(0.09, 0.05, bl), color: p.wood, pos: [0, 0, (T.padD + T.towD) / 2] },
      { geom: new THREE.CylinderGeometry(PAD_R, PAD_R * 1.04, 0.045, 28), color: cfg.gold ? p.red : p.blue, pos: [0, yPad, T.padD] },
      { geom: new THREE.CylinderGeometry(PAD_R * 0.72, PAD_R * 0.72, 0.047, 24), color: p.cream, pos: [0, yPad, T.padD] },
      { geom: new THREE.CylinderGeometry(PAD_R * 0.42, PAD_R * 0.42, 0.049, 20), color: cfg.gold ? p.red : p.blue, pos: [0, yPad, T.padD] },
      { geom: new THREE.CylinderGeometry(PAD_R * 0.16, PAD_R * 0.16, 0.051, 16), color: cfg.gold ? p.gold : p.white, pos: [0, yPad, T.padD] },
      { geom: new THREE.CylinderGeometry(0.06, 0.06, 0.04, 14), color: p.metal, pos: [0, 0.03, T.towD + 0.04] },
    ]), mat, [T.pivot.x, LEVER_Y, T.pivot.z], { type: 'box', hx: 0.05, hy: 0.03, hz: bl / 2, pos: new V3(0, 0, (T.padD + T.towD) / 2) }, { kind: 'kinematic', rot: [0, T.yaw0, 0] });
    T.puck = k.thing(merged([
      { geom: new THREE.CylinderGeometry(0.05, 0.05, 0.07, 16), color: p.bulb, glow: true },
      { geom: new THREE.CylinderGeometry(0.058, 0.058, 0.018, 16), color: p.gold, pos: [0, 0.044, 0] },
      { geom: new THREE.CylinderGeometry(0.058, 0.058, 0.018, 16), color: p.gold, pos: [0, -0.044, 0] },
      { geom: new THREE.ConeGeometry(0.045, 0.04, 12), color: p.red, pos: [0, 0.072, 0] },
      { geom: new THREE.BoxGeometry(0.1, 0.012, 0.012), color: p.metal, pos: [0, 0, -0.03] },
    ]), mat, [X, TRACK_Y0, T.puckZ], { type: 'cyl', r: 0.05, hh: 0.045 }, { kind: 'kinematic' });
    T.bell = k.thing(merged([
      { geom: new THREE.LatheGeometry([[0, 0], [0.04, -0.01], [0.075, -0.06], [0.1, -0.15], [0.115, -0.17], [0, -0.17]].map(([r, y]) => new THREE.Vector2(r, y)), 20), color: cfg.gold ? p.gold : p.metal },
      { geom: new THREE.SphereGeometry(0.025, 10, 8), color: p.metal, pos: [0, -0.17, 0] },
      { geom: new THREE.TorusGeometry(0.02, 0.006, 6, 12), color: p.metal, pos: [0, 0.01, 0] },
    ]), mat, [X, bellY + 0.15, T.puckZ], { type: 'ball', r: 0.09, pos: new V3(0, -0.1, 0) }, { kind: 'kinematic' });
    // the lantern on top glows brighter the higher your best swing went on this tower, and blazes on a ring
    T.lanternMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    const lan = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 12), T.lanternMat);
    lan.position.set(X, H + 0.15, TOWER_Z - 0.04);
    this.root.add(lan);
    this._glow(T, 0);
    this._labels(T, bw);
    return T;
  }

  // the tier names, painted on one canvas beside the track (browser only), ~9 cm letters so they read from the line
  _labels(T, bw) {
    const span = T.Y1 - TRACK_Y0 + 0.16, y0 = TRACK_Y0 - 0.08, w = bw / 2 - 0.12;
    const W = 512, H = Math.round(W * span / w);
    const c = makeCanvas(W, H);
    if (!c) return;
    const p = this.pal, g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const at = f => H - ((TRACK_Y0 + f * (T.Y1 - TRACK_Y0)) - y0) / span * H;
    for (let i = 0; i < TIERS.length; i++) {
      const f1 = i + 1 < TIERS.length ? TIERS[i + 1][0] : 1;
      const y = (at(TIERS[i][0]) + at(f1)) / 2, ph = Math.min(132, (at(TIERS[i][0]) - at(f1)) * 0.8);
      let px = Math.min(96, ph * 0.72); g.font = `600 ${px}px ${FONT}`;
      while (g.measureText(TIERS[i][1]).width > W - 70 && px > 30) { px -= 4; g.font = `600 ${px}px ${FONT}`; }
      g.fillStyle = hex(p.cream); rrect(g, 10, y - ph / 2, W - 20, ph, ph * 0.36); g.fill();
      g.fillStyle = hex(p.dark); g.fillText(TIERS[i][1], W / 2, y + 4);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, span), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    m.position.set(T.x + T.labels * (0.08 + w / 2), y0 + span / 2, TOWER_Z + 0.068);
    this.root.add(m);
  }

  makeItem() {
    const p = this.pal, hl = HEAD_D + 0.07;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.016, 0.019, hl, 10), color: p.wood, pos: [0, 0, 0.07 - hl / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.022, 0.022, 0.12, 10), color: p.cloth1, pos: [0, 0, 0.01], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.025, 10, 8), color: p.trim, pos: [0, 0, 0.075] },
      { geom: new THREE.CylinderGeometry(HEAD_R, HEAD_R, HEAD_L, 20), color: p.wood, pos: [0, 0, -HEAD_D] },
      { geom: new THREE.CylinderGeometry(HEAD_R * 1.04, HEAD_R * 1.04, 0.03, 20), color: p.red, pos: [0, HEAD_L / 2 - 0.015, -HEAD_D] },
      { geom: new THREE.CylinderGeometry(HEAD_R * 1.04, HEAD_R * 1.04, 0.03, 20), color: p.red, pos: [0, -HEAD_L / 2 + 0.015, -HEAD_D] },
      // round six: brass hoops on the head, leather faces with a brass boss, a wedge where the handle goes through,
      // a rope-wrapped throat and a brass collar
      ...[-1, 1].map(s => ({ geom: new THREE.TorusGeometry(HEAD_R * 1.03, 0.004, 4, 22), color: p.gold, pos: [0, s * (HEAD_L / 2 - 0.036), -HEAD_D], rot: [Math.PI / 2, 0, 0] })),
      ...[-1, 1].map(s => ({ geom: new THREE.CylinderGeometry(HEAD_R * 0.86, HEAD_R * 0.86, 0.006, 20), color: p.cream, pos: [0, s * (HEAD_L / 2 + 0.002), -HEAD_D] })),
      ...[-1, 1].map(s => ({ geom: new THREE.CylinderGeometry(0.014, 0.014, 0.006, 10), color: p.gold, pos: [0, s * (HEAD_L / 2 + 0.005), -HEAD_D] })),
      { geom: new THREE.BoxGeometry(0.008, 0.04, 0.012), color: p.dark, pos: [0, 0, -HEAD_D - HEAD_R - 0.001] },
      ...[0, 1, 2, 3, 4].map(j => ({ geom: new THREE.TorusGeometry(0.0175, 0.003, 3, 10), color: p.cream, pos: [0, 0, -HEAD_D + HEAD_R + 0.02 + j * 0.008] })),
      { geom: new THREE.CylinderGeometry(0.024, 0.024, 0.012, 12), color: p.gold, pos: [0, 0, -0.055], rot: [Math.PI / 2, 0, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, STAND - 0.1], [
      { type: 'capsule', r: 0.02, hh: hl / 2, pos: new V3(0, 0, 0.07 - hl / 2), quat: rx(Math.PI / 2) },
      { type: 'cyl', r: HEAD_R, hh: HEAD_L / 2, pos: new V3(0, 0, -HEAD_D) },
    ], { mat: 'wood', mass: 0.8 });
    this.tool = this.item(t, { kind: 'mallet', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.1 });
    return this.tool;
  }
  // the mallet stands on its handle above the tray, head up
  restQuat() { return this.kit.quatWorld([Math.PI / 2, 0, 0]); }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.08; return v; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.swings = 0; this.bestPts = 0; this.best = null; this.rang = false;
    this.prevHead = null; this.heldSince = -1; this.lastTap = -9;
    for (const T of this.towers) {
      T.puckAnim = null; T.levT = -1; T.ringT = -1; T.best = 0;
      this._glow(T, 0);
      this._place(T.puck, T.x, TRACK_Y0, T.puckZ, null, true);
      this._place(T.bell, T.x, T.bellY + 0.15, T.puckZ, rx(0), true);
    }
    this.detail = '';
  }

  // ------------------------------------------------------------------ the swinging lever
  // lever yaw at a physics time (the swing runs all the time, also between turns)
  leverYaw(T, t = this.game.phys.time) {
    const s = this.L.swing;
    return T.yaw0 + (s ? s.amp * Math.sin(2 * Math.PI * t / s.period) : 0);
  }
  // where the centre of a tower's pad top is (booth-local), now or at a physics time
  padAt(T, t = this.game.phys.time) {
    const y = this.leverYaw(T, t);
    return new V3(T.pivot.x + Math.sin(y) * T.padD, PAD_Y, T.pivot.z + Math.cos(y) * T.padD);
  }

  // ------------------------------------------------------------------ physics-rate logic
  _local(v) { return v.applyMatrix4(this.inv); }
  _place(thing, x, y, z, q = null, now = false) {
    const p = new V3(x, y, z).applyMatrix4(this.root.matrixWorld);
    const wq = this.rootQ.clone(); if (q) wq.multiply(q);
    if (now) { thing.body.setTranslation(p, true); thing.body.setRotation(wq, true); thing.obj.position.copy(p); thing.obj.quaternion.copy(wq); }
    else { thing.body.wakeUp(); thing.body.setNextKinematicTranslation(p); thing.body.setNextKinematicRotation(wq); }   // (a resting kinematic body falls asleep)
  }
  headLocal(out = new V3()) {
    const b = this.tool.body, t = b.translation(), r = b.rotation();
    return this._local(out.set(0, 0, -HEAD_D).applyQuaternion(new Q(r.x, r.y, r.z, r.w)).add(new V3(t.x, t.y, t.z)));
  }
  // head velocity (booth-local) from the hand's pose this frame and last frame
  headVel(out = new V3()) {
    const it = this.tool;
    const a = new V3(0, 0, -HEAD_D).applyQuaternion(it.to.q).add(it.to.p);
    const b = new V3(0, 0, -HEAD_D).applyQuaternion(it.from.q).add(it.from.p);
    return out.copy(a.sub(b)).multiplyScalar(1 / it.fdt).applyQuaternion(this.invQ);
  }
  canSwing() { return this.state === 'play' && !this.towers.some(T => T.puckAnim) && !this.rang && this.swings < SWINGS; }

  _step(dt) {
    const now = this.game.phys.time;
    // the mallet: look for the head coming down through a pad
    if (this.tool?.state === 'held') {
      if (this.heldSince < 0) this.heldSince = now;
      const cur = this.headLocal(), prev = this.prevHead, plane = PAD_Y + HEAD_R;
      if (prev && now - this.heldSince > 0.2 && prev.y > plane && cur.y <= plane && this.canSwing()) {
        const s = (prev.y - plane) / Math.max(1e-6, prev.y - cur.y);
        const hit = new V3().lerpVectors(prev, cur, s);
        for (const T of this.towers) {
          const c = this.padAt(T), off = Math.hypot(hit.x - c.x, hit.z - c.z);
          if (off < PAD_R + HEAD_R * 0.6) { this._strike(T, this.headVel(), off, hit); break; }
        }
      }
      this.prevHead = cur;
    } else { this.prevHead = null; this.heldSince = -1; }

    for (const T of this.towers) {
      // lever: sweeps on Swinging Lever, dips when struck
      let dip = 0;
      if (T.levT >= 0) {
        T.levT += dt;
        dip = T.levT < 0.05 ? T.levT / 0.05 : Math.exp(-(T.levT - 0.05) * 9) * Math.cos((T.levT - 0.05) * 30);
        if (T.levT > 0.8) T.levT = -1;
      }
      if (this.L.swing || T.levT >= 0 || dip !== T.lastDip) { this._place(T.lever, T.pivot.x, LEVER_Y, T.pivot.z, ry(this.leverYaw(T)).multiply(rx(0.07 * dip))); T.lastDip = dip; }
      // puck flight
      const pa = T.puckAnim;
      if (pa) {
        pa.t += dt;
        let y;
        if (pa.t < pa.up) { const u = pa.t / pa.up; y = TRACK_Y0 + pa.h * (1 - (1 - u) * (1 - u)); }
        else {
          if (!pa.peaked) { pa.peaked = true; this._peak(T, pa); }
          const u = Math.min(1, (pa.t - pa.up) / pa.down); y = TRACK_Y0 + pa.h * (1 - u * u);
          if (u >= 1 && !pa.landed) { pa.landed = true; this._landed(T); }
        }
        this._place(T.puck, T.x, y, T.puckZ);
      }
      // bell swing
      if (T.ringT >= 0) {
        T.ringT += dt;
        this._place(T.bell, T.x, T.bellY + 0.15, T.puckZ, rx(0.35 * Math.exp(-T.ringT * 1.6) * Math.sin(T.ringT * 13)));
        if (T.ringT > 4) { T.ringT = -1; this._place(T.bell, T.x, T.bellY + 0.15, T.puckZ, rx(0)); }
      }
    }
  }

  _strike(T, vel, off, at) {
    const v = vel.length(), now = this.game.phys.time, wp = this.kit.toWorld(at);
    if (v < V_MIN) {
      if (now - this.lastTap > 1.5) { this.lastTap = now; this.game.fx?.say?.('Give it a real swing!', this.kit.toWorld([at.x, 1.5, PAD_Z])); }
      this.game.audio?.play('thunk', { pos: wp, strength: 0.2 });
      return;
    }
    const down = clamp(-vel.y / v, 0, 1);
    const f = (v * aimK(off) * dirK(down) / T.vfull) ** 2;
    this.swings++;
    T.levT = 0;
    this.log.push({ ev: 'strike', tower: T.gold ? 'gold' : 'silver', v: +v.toFixed(2), off: +(off * 100).toFixed(1), down: +down.toFixed(2), f: +f.toFixed(3), t: this.turnTime });
    const rings = f >= 1, span = T.Y1 - TRACK_Y0;
    const h = rings ? span : Math.max(0.06, f) * span;
    const up = 0.3 + 0.6 * Math.sqrt(h / 2.16);
    T.puckAnim = { t: 0, h, up, down: rings ? up * 0.8 : up * 0.85, f: Math.min(f, 1), rings, peaked: false, landed: false };
    this.game.audio?.play('thunk', { pos: wp, strength: clamp(v / 8, 0.3, 1) });
    this.game.audio?.play('whoosh', { pos: this.kit.toWorld([T.x, TRACK_Y0 + 0.4, T.puckZ]), strength: clamp(f, 0.2, 1) });
    this.game.fx?.burst?.('dust', wp, this.pal.cream);
    this.tool.hand?.pulse(clamp(0.45 + v / 14, 0.5, 1), 70);
    if (off > SWEET * 1.3) this.later(0.25, () => this.game.fx?.say?.(off > PAD_R * 0.7 ? 'Off the edge! Aim for the middle dot' : 'Hit the middle dot for more', this.kit.toWorld([at.x + 0.3, 1.3, PAD_Z])));
  }

  _peak(T, pa) {
    const top = this.kit.toWorld([T.x, TRACK_Y0 + pa.h + 0.15, T.puckZ + 0.1]);
    if (pa.rings) {
      T.ringT = 0;
      this.game.audio?.play('bell', { pos: top, strength: T.gold ? 1 : 0.7 });
      this.game.fx?.burst?.('confetti', top, T.gold ? this.pal.gold : this.pal.white);
      this._glow(T, 1.4);
      if (T.gold) {
        this.rang = true;
        for (const h of this.game.input.hands) h.pulse(0.9, 200);
        this.makeAce(top);
        this.detail = `Rang the gold bell on swing ${this.swings}`;
        return;
      }
    }
    const pts = Math.max(1, Math.round(T.max * pa.f)), label = pa.rings ? 'Silver bell!' : `${tierOf(pa.f)}!`;
    if (pts > this.bestPts) {
      this.award(pts - this.bestPts, label, top);
      this.bestPts = pts; this.best = { T, f: pa.f };
    } else this.game.fx?.say?.(label, top);
    if (pa.f > T.best) { T.best = pa.f; if (!pa.rings) this._glow(T, T.best); }
    const b = this.best;
    this.detail = b ? `Best: ${b.f >= 1 ? 'the silver bell' : tierOf(b.f)}${this.towers.length > 1 ? (b.T.gold ? ' (gold tower)' : ' (silver tower)') : ''}` : '';
  }

  _landed(T) {
    T.puckAnim = null;
    this._place(T.puck, T.x, TRACK_Y0, T.puckZ);
    this.game.audio?.play('thunk', { pos: this.kit.toWorld([T.x, TRACK_Y0, T.puckZ]), strength: 0.3 });
    if (this.rang || this.swings >= SWINGS) this.clear();
    else this.game.fx?.say?.(`Swing ${this.swings + 1} of ${SWINGS}`, this.kit.toWorld([0, 1.6, PAD_Z - 0.2]));
  }

  _glow(T, f) {
    const c = new THREE.Color(this.pal.dark).lerp(new THREE.Color(this.pal.bulb), clamp(0.25 + 0.6 * f, 0, 1));
    if (f > 1) c.set(this.pal.bulb2);
    T.lanternMat.color.copy(c);
  }

  aimTargets() { return this.towers.map(T => this.kit.toWorld(this.padAt(T))); }

  // ------------------------------------------------------------------ a scripted player
  // Grabs the mallet, lifts it, and swings it down in an arc round the elbow, aiming for the middle dot. Head speed and
  // aim vary with skill (a young kid ~5 m/s and 3.5 cm off, a practised player ~7 m/s and 1.2 cm off). On the swinging
  // lever it aims where the pad will be when the head arrives (kids only partly). On Twin Bells kids take the silver
  // tower, casual players bank a silver swing first, practised players go for gold.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const side = this.side === -1 ? 'left' : 'right', sx = this.side === -1 ? -1 : 1;
    const g = gaussOf(rnd);
    const vMu = bySkill(skill, BOT.v), vSd = bySkill(skill, BOT.vSd), aimSd = bySkill(skill, BOT.aim), lead = clamp(bySkill(skill, BOT.lead), 0, 1);
    const ready = this.kit.toWorld([0.12 * sx, 1.25, STAND - 0.15]);
    await d.grab(side, this.tool, ready);
    await d.move(side, ready, 0.2, this.kit.quatWorld([0.9, 0, 0]));
    const silver = this.towers.find(T => !T.gold), gold = this.towers.find(T => T.gold);
    while (alive() && this.swings < SWINGS && !this.rang) {
      while (alive() && !this.canSwing()) await d.wait(side, 0.1);
      if (!alive()) break;
      await d.wait(side, 0.3 + rnd() * 0.5);
      let T = gold;
      if (silver) T = skill < 0.4 ? (rnd() < 0.8 ? silver : gold) : skill < 0.8 ? (this.swings === 0 ? silver : gold) : gold;
      const v = Math.max(1.8, vMu + vSd * g());
      await this.botSwing(d, side, T, v, aimSd * g(), aimSd * g(), skill, rnd, lead);
      if (!alive()) break;
      await d.move(side, ready, 0.45, this.kit.quatWorld([0.9, 0, 0]));
    }
  }

  // One swing: the head travels a circle round a pivot (the elbow) and passes the aim point at speed v, tipped 20° down.
  async botSwing(d, side, T, v, ex, ez, skill, rnd, lead) {
    const aHit = -0.35 - (1 - skill) * 0.25 * rnd();   // kids hit with the mallet tipped further down (a glancing blow)
    const Rf = 0.3, Rh = Rf + HEAD_D, D = 1.0;
    const dir = a => new V3(0, Math.sin(a), -Math.cos(a));
    const w = v / Rh, dur = Math.PI * D / w;
    // where to aim: the pad now, or (for a moving pad) where it will be when the head comes down, led by skill
    const tHit = this.game.phys.time + 0.5 + dur / 2;
    const now = this.padAt(T), then = this.padAt(T, tHit);
    const aim = now.clone().lerp(then, lead);
    const Tp = new V3(aim.x + ex, PAD_Y + HEAD_R, aim.z + ez);
    const E = Tp.clone().addScaledVector(dir(aHit), -Rh);
    const pose = a => ({ p: this.kit.toWorld(E.clone().addScaledVector(dir(a), Rf)), q: this.rootQ.clone().multiply(rx(a)) });
    const a0 = aHit + D;
    const s = pose(a0);
    await d.move(side, s.p, 0.5, s.q);
    await d.custom(side, (h, t) => {
      const k = Math.min(t, dur);
      const a = a0 - (w * dur / Math.PI) * (1 - Math.cos(Math.PI * k / dur));
      const ps = pose(a);
      h.pos.copy(ps.p); h.quat.copy(ps.q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return t >= dur + 0.04;
    });
  }
}

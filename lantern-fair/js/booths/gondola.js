// GONDOLA COURSE: a model Venetian canal at waist height, winding between little palazzi and under stone bridges, and
// a toy gondola waiting at the start pier. Pick up the little oar (that starts the clock), dip its blade in the water
// behind the gondola and push: the water you push shoves the boat away from the blade. Steer it round the bends and
// under the bridges to the gold dock at the end, and glide in gently.
// Real-life trick (punting a toy boat, or poling a real gondola): small, early strokes. The boat keeps gliding, so you
// push once, let it run, and correct before the bend instead of in it. A blade can't go under a bridge, so you line the
// boat up before it and let it coast through. And to slow down you put the blade in front and push back.
// Here: the boat is simulated on the water (it glides, its keel turns it to where it is going). A blade in the water,
// moving toward the boat within about 10 cm of it, pushes it along (the nearer and faster, the more). A hull that meets
// the canal wall faster than a slow walk is a BUMP (a knock and a splash); a gentle scrape isn't.
// Points: docked in t seconds with b bumps: 99 x (fast / t) ^ 1.5 (fast is a layout's quick time, a little under par),
// less 7 a bump, never below 20 (a finished
// course always beats an unfinished one). Not docked in 45 s: up to 40 for how far it got, less 3 a bump.
// ACE: dock under par with no bumps.
// Layouts: LAGOON BEND (one wide sweeping bend, one bridge), ZIGZAG RIO (two tight hairpins, a narrower canal, two
// bridges), TIDE CANAL (a current runs against you along the far stretch and pushes sideways at the crossing).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import * as TD from './titan-canal-deco.js';

const STAND = 0.3;                                   // everyone stands here: the whole canal has to be in reach of the oar
const TABLE_Y = 0.8, WATER_Y = 0.775;                // table top, water surface
const OAR_L = 0.5;                                   // grip to blade centre
const BOAT_L = 0.085, BOAT_B = 0.022;                // half-length, half-beam of the gondola
const RANGE = 0.1, PUSH = 11;                        // how far a blade's push reaches, how strongly it couples (1/s)
const K_FWD = 0.32, K_SIDE = 2.6;                    // water drag along and across the keel (1/s)
const BUMP_V = 0.1;                                  // a wall hit faster than this (m/s) is a bump
const DOCK_V = 0.16;                                 // glide into the dock slower than this
const ROUND = 45, BUMP_PTS = 7;
const LAYOUTS = [
  { name: 'Lagoon Bend', W: 0.1, fast: 9.3, par: 11.5,
    pts: [[-0.52, -0.1], [-0.2, -0.11], [0.18, -0.14], [0.44, -0.27], [0.44, -0.5], [0.18, -0.63], [-0.2, -0.64], [-0.5, -0.62]], bridges: [0.79] },
  { name: 'Zigzag Rio', W: 0.096, fast: 15, par: 17.5,
    pts: [[-0.52, -0.08], [0.32, -0.09], [0.47, -0.19], [0.34, -0.33], [-0.32, -0.36], [-0.47, -0.47], [-0.33, -0.6], [0.5, -0.64]], bridges: [0.5, 0.84] },
  { name: 'Tide Canal', W: 0.1, fast: 11.6, par: 12.0,
    pts: [[-0.52, -0.1], [0.12, -0.1], [0.44, -0.2], [0.47, -0.44], [0.3, -0.64], [-0.1, -0.66], [-0.36, -0.55], [-0.3, -0.38]], bridges: [0.55],
    current: [{ s: [0.55, 0.85], along: -0.05 }, { s: [0.3, 0.5], side: 0.045 }] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: cruise speed (m/s), aim error (rad), strength error, hand speed (m/s), pause between strokes (s), coast threshold
const BOT = { cruise: [0.25, 0.27, 0.32], aim: [0.75, 0.26, 0.08], power: [0.65, 0.26, 0.08], hand: [0.55, 1.0, 1.5], pause: [0.8, 0.3, 0.04], coast: [0.08, 0.06, 0.035] };

// The canal's middle line: a smooth curve through the layout's points, sampled every few millimetres.
function makePath(L) {
  const curve = new THREE.CatmullRomCurve3(L.pts.map(([x, z]) => new V3(x, WATER_Y, z)), false, 'centripetal');
  const N = 500, pts = curve.getSpacedPoints(N), len = curve.getLength();
  const tan = pts.map((p, i) => pts[Math.min(N, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).setY(0).normalize());
  const nor = tan.map(t => new V3(-t.z, 0, t.x));
  const ds = len / N;
  const at = s => { const i = clamp(Math.round(s / ds), 0, N); return { p: pts[i], t: tan[i], n: nor[i], i }; };
  // nearest sample to a point, searching near a hint (the boat never jumps)
  const near = (P, hint) => {
    let best = hint, bd = Infinity;
    for (let i = Math.max(0, hint - 40); i <= Math.min(N, hint + 40); i++) { const d = (P.x - pts[i].x) ** 2 + (P.z - pts[i].z) ** 2; if (d < bd) { bd = d; best = i; } }
    return best;
  };
  return { pts, tan, nor, len, ds, N, at, near };
}

export default class GondolaCourse extends Booth {
  static info = {
    id: 'gondola', name: 'Gondola Course', icon: 'boat',
    how: 'Dip the oar behind the gondola and push. Steer it under the bridges to the gold dock.', ace: 'Dock under par with no bumps',
    tip: 'Pick up the oar, dip the blade in the water behind the boat and push it along.',
    items: 1, shell: { w: 2.2, d: 1.9, counter: false }, wrap: 1.2, tray: 'side',   // the canal table fills the middle
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0], stone = p.stone ?? p.metal;
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.P = makePath(L);
    this.bridgeS = L.bridges.map(f => f * this.P.len);
    // ---- the table: a terracotta plinth with a cream top
    const TW = 1.36, TD = 0.86, TZ = -0.37;
    k.box(TW, TABLE_Y - 0.04, TD, [0, (TABLE_Y - 0.04) / 2, TZ], p.trim, { collide: true, mat: 'stone' });
    for (let i = 0; i < 6; i++) k.box(TW / 6 * 0.84, (TABLE_Y - 0.04) * 0.6, 0.012, [-TW / 2 + TW / 6 * (i + 0.5), 0.4, TZ + TD / 2 + 0.006], i % 2 ? p.cloth1 : p.gold, {});
    k.box(TW + 0.04, 0.03, TD + 0.04, [0, TABLE_Y - 0.025, TZ], p.cream, { collide: true, mat: 'stone', ground: false });
    // ---- the canal: water and stone banks laid along the path in short pieces
    const P = this.P, n = 140;
    for (let i = 0; i < n; i++) {
      const A = P.at(i / n * P.len).p, B = P.at((i + 1) / n * P.len).p;
      const m = A.clone().add(B).multiplyScalar(0.5), dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz) + 0.014, yaw = Math.atan2(dx, dz);
      k.box(2 * L.W, 0.01, l, [m.x, WATER_Y - 0.005, m.z], p.blue, { rot: [0, yaw, 0], ground: false, shade: 0 });
      for (const sd of [-1, 1]) k.box(0.026, 0.03, l, [m.x + Math.cos(yaw) * sd * (L.W + 0.013), TABLE_Y + 0.005, m.z - Math.sin(yaw) * sd * (L.W + 0.013)], stone, { rot: [0, yaw, 0], ground: false });
    }
    // closed start pier and the gold dock at the end
    const end = (s, gold) => {
      const { p: c, t } = P.at(s), yaw = Math.atan2(t.x, t.z);
      k.box(2 * L.W + 0.05, 0.04, 0.03, [c.x - t.x * 0.012 * (gold ? -1 : 1), TABLE_Y + 0.01, c.z - t.z * 0.012 * (gold ? -1 : 1)], gold ? p.gold : stone, { rot: [0, yaw, 0], ground: false });
      if (gold) for (const sd of [-1, 1]) {
        const x = c.x - t.x * 0.1 + t.z * sd * (L.W + 0.005), z = c.z - t.z * 0.1 - t.x * sd * (L.W + 0.005);
        k.cyl(0.008, 0.008, 0.12, [x, TABLE_Y + 0.06, z], p.gold, { seg: 8 });
        k.sphere(0.016, [x, TABLE_Y + 0.13, z], p.bulb, { glow: true, seg: 8 });
      }
    };
    end(0, false); end(P.len, true);
    // stone bridges: an arch over the water with a little deck and steps
    for (const s of this.bridgeS) {
      const { p: c, t } = P.at(s), yaw = Math.atan2(t.z, -t.x);
      k.torus(L.W + 0.01, 0.014, [c.x, WATER_Y + 0.01, c.z], p.cream, { rot: [0, yaw, 0], arc: Math.PI, seg: 14, tseg: 5, ground: false });
      k.box(0.06, 0.016, 2 * L.W + 0.1, [c.x, WATER_Y + L.W + 0.03, c.z], stone, { rot: [0, Math.atan2(t.x, t.z) + Math.PI / 2, 0], ground: false });
    }
    // striped mooring poles along the canal, little palazzi along the back
    for (let i = 0; i < 7; i++) {
      const s = (i + 0.5) / 7 * P.len, { p: c, n: nn } = P.at(s), sd = i % 2 ? 1 : -1;
      if (this.bridgeS.some(b => Math.abs(b - s) < 0.12)) continue;
      const x = c.x + nn.x * sd * (L.W + 0.03), z = c.z + nn.z * sd * (L.W + 0.03);
      for (let j = 0; j < 4; j++) k.cyl(0.006, 0.006, 0.025, [x, TABLE_Y + 0.0125 + j * 0.025, z], j % 2 ? p.white : p.blue, { seg: 6, ground: false });
      k.sphere(0.009, [x, TABLE_Y + 0.105, z], p.gold, { seg: 6, ground: false });
    }
    for (let i = 0; i < 5; i++) {
      const x = -0.56 + i * 0.28, h = 0.16 + (i % 3) * 0.05, z = TZ - TD / 2 + 0.05;
      k.box(0.2, h, 0.06, [x, TABLE_Y + h / 2, z], i % 2 ? p.wall : p.pink, { ground: false });
      k.box(0.22, 0.015, 0.075, [x, TABLE_Y + h + 0.008, z], p.trim, { ground: false });
      for (let w = 0; w < 3; w++) k.box(0.026, 0.04, 0.004, [x - 0.06 + w * 0.06, TABLE_Y + h * 0.62, z + 0.031], p.dark, { ground: false });
    }
    this._decor(TW, TD, TZ);
    // the timer: a candle bar on the front edge of the table
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.016, 0.016), this.barMat);
    this.bar.position.set(0, TABLE_Y + 0.02, TZ + TD / 2 + 0.03);
    this.root.add(this.bar);
    // ---- the gondola (drawn by the booth; it lives on the simulated water)
    this.boat = new THREE.Mesh(this._boatGeo(), this.game.material(0, 'vertex'));
    this.root.add(this.boat);
    this.wake = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: p.white, transparent: true, opacity: 0 }));
    this.root.add(this.wake);
    this.B = { p: new V3(), v: new V3(), h: new V3(1, 0, 0), i: 0 };
    this._place();
  }

  // ---- round six: the model canal sits in a Venetian loggia. An arched gate with a mask over the table, palazzi and a
  // campanile behind the back net, gilt trim and carved feet on the table, a model campanile and lamps on the table's
  // corners, lit windows and gilt cornices on the little palazzi. Static, no colliders.
  _decor(TW, TDp, TZ) {
    const k = this.kit, p = this.pal, T = TD.tones(p), front = TZ + TDp / 2 + 0.02;
    TD.gate(k, p, { w: 1.95, z: -1.25, h: 2.3, style: 'arch', crest: 'mask', r: 0.065, seed: 11 });
    TD.palazzi(k, p, { x0: -1.7, x1: 1.7, z: -2.02, h: [1.9, 2.9], seed: 12, lit: 0.45 });
    // a campanile rising behind the palazzi
    const cx = 0.75, cz = -2.55;
    k.box(0.36, 3.6, 0.36, [cx, 1.8, cz], T.terracotta, { shade: 0.1 });
    for (let i = 0; i < 4; i++) k.box(0.38, 0.03, 0.38, [cx, 0.9 + i * 0.75, cz], T.istria, {});
    k.box(0.4, 0.5, 0.4, [cx, 3.85, cz], T.istria, {});
    for (const dx of [-0.09, 0, 0.09]) k.box(0.06, 0.34, 0.01, [cx + dx, 3.85, cz + 0.205], p.bulb, { glow: true, ground: false });
    k.cone(0.24, 0.6, [cx, 4.4, cz], T.terracotta.clone().multiplyScalar(0.8), { seg: 4, rot: [0, Math.PI / 4, 0] });
    k.sphere(0.04, [cx, 4.74, cz], p.gold, { seg: 10, ground: false });
    // the table: gilt band, carved stone corners with gold finials
    TD.giltTrim(k, p, -TW / 2 + 0.05, TW / 2 - 0.05, TABLE_Y - 0.09, front - 0.012, { step: 0.22, h: 0.07 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = sx * (TW / 2 + 0.015), z = TZ + sz * (TDp / 2 + 0.015);
      k.box(0.06, TABLE_Y - 0.06, 0.06, [x, (TABLE_Y - 0.06) / 2, z], TD.tint(T.istria, sx * 2 + sz + 9), {});
      k.sphere(0.045, [x, 0.035, z], T.stone, { seg: 10, scale: [1, 0.6, 1] });
    }
    // little lamps on the back corners of the table, and a model campanile at the back right
    for (const sx of [-1, 1]) { k.cyl(0.005, 0.005, 0.2, [sx * (TW / 2 - 0.03), TABLE_Y + 0.1, TZ - TDp / 2 + 0.03], T.iron, { seg: 5, ground: false }); TD.lantern(k, p, [sx * (TW / 2 - 0.03), TABLE_Y + 0.23, TZ - TDp / 2 + 0.03], 0.45); }
    const mx = TW / 2 - 0.1, mz = TZ - TDp / 2 + 0.06;
    k.box(0.05, 0.34, 0.05, [mx, TABLE_Y + 0.17, mz], T.terracotta, { ground: false });
    k.box(0.058, 0.06, 0.058, [mx, TABLE_Y + 0.37, mz], T.istria, { ground: false });
    k.box(0.02, 0.04, 0.002, [mx, TABLE_Y + 0.37, mz + 0.03], p.bulb, { glow: true, ground: false });
    k.cone(0.036, 0.09, [mx, TABLE_Y + 0.445, mz], T.terracotta.clone().multiplyScalar(0.8), { seg: 4, rot: [0, Math.PI / 4, 0], ground: false });
    k.sphere(0.007, [mx, TABLE_Y + 0.495, mz], p.gold, { seg: 6, ground: false });
    // the little palazzi on the table get gilt cornices and lit arched windows on their upper floor
    for (let i = 0; i < 5; i++) {
      const x = -0.56 + i * 0.28, h = 0.16 + (i % 3) * 0.05, z = TZ - TDp / 2 + 0.05;
      for (let w = 0; w < 3; w++) k.box(0.022, 0.026, 0.004, [x - 0.06 + w * 0.06, TABLE_Y + h * 0.88, z + 0.031], (i + w) % 2 ? p.bulb : p.dark, { glow: (i + w) % 2 === 1, ground: false });
      k.box(0.21, 0.006, 0.07, [x, TABLE_Y + h + 0.018, z], p.gold, { ground: false });
      k.box(0.05, 0.05, 0.004, [x, TABLE_Y + 0.025, z + 0.031], p.dark, { ground: false });
    }
  }

  _boatGeo() {
    const p = this.pal, S = (r, w = 12) => new THREE.SphereGeometry(r, w, 8);
    return merged([
      { geom: S(1, 16), color: p.dark, pos: [0, 0.004, 0], scale: [BOAT_L, 0.014, BOAT_B] },
      { geom: new THREE.BoxGeometry(BOAT_L * 1.4, 0.004, BOAT_B * 1.3), color: p.wood, pos: [0, 0.016, 0] },
      { geom: new THREE.BoxGeometry(0.004, 0.028, 0.014), color: p.gold, pos: [BOAT_L * 0.95, 0.026, 0] },
      { geom: new THREE.BoxGeometry(0.012, 0.004, 0.016), color: p.gold, pos: [BOAT_L * 0.95, 0.04, 0] },
      { geom: S(0.008, 8), color: p.dark, pos: [-BOAT_L * 0.92, 0.022, 0] },
      { geom: new THREE.BoxGeometry(0.036, 0.022, 0.03), color: p.cloth1, pos: [-0.005, 0.03, 0] },
      { geom: new THREE.CylinderGeometry(0.006, 0.007, 0.03, 8), color: p.white, pos: [-0.055, 0.035, 0] },
      { geom: S(0.007, 8), color: p.cream, pos: [-0.055, 0.056, 0] },
      { geom: new THREE.CylinderGeometry(0.009, 0.009, 0.003, 10), color: p.dark, pos: [-0.055, 0.063, 0] },
      // round six: the ferro's six teeth, gilt rails along both gunwales, a sea horse on each side, the gondolier's stripes and oar
      ...[0, 1, 2, 3, 4, 5].map(i => ({ geom: new THREE.BoxGeometry(0.009, 0.0025, 0.004), color: p.white, pos: [BOAT_L * 0.95 - 0.006, 0.019 + i * 0.0038, 0] })),
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(BOAT_L * 1.5, 0.002, 0.002), color: p.gold, pos: [0, 0.019, s * BOAT_B * 0.68] })),
      ...[-1, 1].map(s => ({ geom: S(0.005, 6), color: p.gold, pos: [0.0, 0.03, s * 0.017] })),
      { geom: new THREE.CylinderGeometry(0.0062, 0.0068, 0.006, 8), color: p.cloth1, pos: [-0.055, 0.03, 0] },
      { geom: new THREE.CylinderGeometry(0.0012, 0.0012, 0.07, 4), color: p.wood, pos: [-0.06, 0.04, 0.012], rot: [0.5, 0, 0.3] },
      { geom: new THREE.BoxGeometry(0.004, 0.004, 0.012), color: p.wood, pos: [-0.07, 0.012, 0.03] },
    ]);
  }

  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.014, 0.016, 0.12, 10), color: p.cloth1, pos: [0, 0, 0.02], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.007, 0.009, OAR_L - 0.05, 8), color: p.wood, pos: [0, 0, -(OAR_L - 0.05) / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.036, 0.006, 0.09), color: p.gold, pos: [0, 0, -OAR_L + 0.01] },
      // round six (visual only): a gilt pommel and ferrule, two bands on the grip, a velvet ribbon, a carved blade edge
      { geom: new THREE.SphereGeometry(0.018, 10, 8), color: p.gold, pos: [0, 0, 0.085] },
      { geom: new THREE.CylinderGeometry(0.0165, 0.0165, 0.006, 10), color: p.gold, pos: [0, 0, 0.0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.0165, 0.0165, 0.006, 10), color: p.gold, pos: [0, 0, 0.05], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.011, 0.016, 0.02, 10), color: p.gold, pos: [0, 0, -0.045], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.003, 0.03, 0.012), color: p.cloth1, pos: [0.012, -0.012, -0.05], rot: [0.2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.0095, 0.0095, 0.008, 8), color: p.gold, pos: [0, 0, -OAR_L + 0.06], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.04, 0.007, 0.006), color: p.cloth1, pos: [0, 0, -OAR_L + 0.055] },
      { geom: new THREE.CylinderGeometry(0.018, 0.018, 0.0062, 12, 1, false, 0, Math.PI), color: p.gold, pos: [0, 0, -OAR_L - 0.035], rot: [0, Math.PI / 2, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.3, 1.1, STAND - 0.1], [
      { type: 'capsule', r: 0.012, hh: OAR_L / 2, pos: new V3(0, 0, -OAR_L / 2 + 0.04), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) },
    ], { mat: 'wood', mass: 0.2 });
    this.tool = this.item(t, { kind: 'oar', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.1 });
    return this.tool;
  }
  restQuat() { return this.kit.quatWorld([Math.PI / 2, 0, 0]); }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.06; return v; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.bumps = 0; this.lastBump = -9; this.ended = false; this.docked = false; this.best = 0; this.prevBlade = null;
    this.B.p.copy(this.P.at(0.12).p); this.B.v.set(0, 0, 0); this.B.h.copy(this.P.at(0.12).t); this.B.i = this.P.near(this.B.p, 0);
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    this.detail = '';
    this._place();
  }
  get roundTime() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }
  sOf() { return this.B.i * this.P.ds; }

  // where the oar's blade is (booth-local) this frame, or null when nobody holds it
  bladeLocal() {
    const it = this.tool;
    if (it.state !== 'held') return null;
    return new V3(0, 0, -OAR_L).applyQuaternion(it.to.q).add(it.to.p).applyMatrix4(this.inv);
  }

  // ------------------------------------------------------------------ per frame: the clock, the oar, the boat
  tick(dt) {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.15) this.toTray(tool);
    if (this.state !== 'play') return;
    if (this.t0 < 0 && tool.state === 'held') {
      this.t0 = this.turnTime;
      this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.1, -0.3]) });
      this.game.fx?.say?.('Off you go!', this.kit.toWorld([0, 1.2, -0.3]));
    }
    const rt = this.roundTime;
    if (rt >= 0 && !this.ended) {
      this.bar.scale.x = Math.max(0.001, 1 - rt / ROUND);
      if (rt > ROUND - 5) this.barMat.color.set(Math.floor(rt * 4) % 2 ? this.pal.red : this.pal.bulb);
      if (rt >= ROUND) this._end(false);
    }
    const blade = this.bladeLocal(), prev = this.prevBlade;
    this.prevBlade = blade;
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    for (let k = 0; k < n; k++) this._boat(dt / n, !this.ended && rt >= 0 && blade && prev ? prev.clone().lerp(blade, (k + 1) / n) : null, blade && prev ? blade.clone().sub(prev).multiplyScalar(1 / dt) : null);
    this._place();
  }
  idleTick() { this._place(); }

  // water velocity (booth-local) at path index i: the Tide Canal's currents
  _water(i) {
    const u = new V3(), f = i / this.P.N;
    for (const c of this.L.current || []) if (f > c.s[0] && f < c.s[1]) {
      if (c.along) u.addScaledVector(this.P.tan[i], c.along);
      if (c.side) u.addScaledVector(this.P.nor[i], c.side);
    }
    return u;
  }

  _boat(dt, blade, bv) {
    const B = this.B, P = this.P, L = this.L;
    // the oar: a blade in the water, moving toward the boat, pushes it away from the blade
    if (blade && bv && blade.y < WATER_Y + 0.004 && blade.y > WATER_Y - 0.1 && !this.bridgeS.some(s => Math.abs(this._sNear(blade) - s) < 0.05 && this._offNear(blade) < L.W + 0.02)) {
      const a = B.p.clone().addScaledVector(B.h, -BOAT_L), b = B.p.clone().addScaledVector(B.h, BOAT_L);
      const ab = b.clone().sub(a), u = clamp(blade.clone().sub(a).setY(0).dot(ab) / ab.lengthSq(), 0, 1);
      const hull = a.addScaledVector(ab, u).setY(0), r = hull.clone().sub(blade.clone().setY(0));
      const d = Math.max(0, r.length() - BOAT_B);
      if (d < RANGE) {
        const rh = r.lengthSq() > 1e-8 ? r.normalize() : B.h.clone();
        const rel = bv.clone().setY(0).sub(B.v), along = rel.dot(rh);
        if (along > 0) {
          const w = (1 - d / RANGE) ** 2;
          B.v.addScaledVector(rh, PUSH * w * dt * along).addScaledVector(rel.clone().addScaledVector(rh, -along), 0.3 * PUSH * w * dt);
          this._splashT = 0.3;
        }
      }
    }
    // the water: drag along and across the keel, relative to any current
    const uw = this._water(B.i), rel = B.v.clone().sub(uw);
    const nrm = new V3(-B.h.z, 0, B.h.x), vf = rel.dot(B.h), vs = rel.dot(nrm);
    B.v.copy(uw).addScaledVector(B.h, vf * Math.exp(-K_FWD * dt) - Math.sign(vf) * Math.min(Math.abs(vf), 0.004 * dt)).addScaledVector(nrm, vs * Math.exp(-K_SIDE * dt));
    B.p.addScaledVector(B.v, dt);
    // the keel turns the bow to where the boat is going (stern first if it is going backwards)
    const sp = B.v.length();
    if (sp > 0.005) {
      const dir = B.v.clone().multiplyScalar(1 / sp), want = dir.dot(B.h) >= -0.2 ? dir : dir.negate();
      const ang = Math.atan2(B.h.x * want.z - B.h.z * want.x, B.h.dot(want)), k = Math.min(1, sp * dt / 0.07);
      B.h.applyAxisAngle(new V3(0, -1, 0), ang * k).normalize();
    }
    // the banks: bow, middle and stern stay inside the canal
    B.i = P.near(B.p, B.i);
    for (const off of [BOAT_L * 0.9, 0, -BOAT_L * 0.9]) {
      const q = B.p.clone().addScaledVector(B.h, off), i = P.near(q, B.i), c = P.pts[i], nn = P.nor[i];
      const o = q.clone().sub(c).dot(nn), lim = L.W - (off ? 0.006 : BOAT_B);
      if (Math.abs(o) > lim) this._hitWall(nn.clone().multiplyScalar(-Math.sign(o)), Math.abs(o) - lim);
      // the closed ends: the start pier and the dock
      const s = i * P.ds, ends = [[0.005, P.tan[0]], [P.len - 0.005, P.tan[P.N].clone().negate()]];
      for (const [se, inward] of ends) {
        const pen = q.clone().sub(P.at(se).p).dot(inward);
        if ((se < 0.1 ? s < 0.15 : s > P.len - 0.15) && pen < 0) this._hitWall(inward.clone(), -pen, se > 0.1);
      }
    }
    this.best = Math.max(this.best, B.i * P.ds);
    // docked: the middle of the boat inside the dock, gliding slowly
    if (!this.ended && this.t0 >= 0 && B.i * P.ds > P.len - 0.17 && B.v.length() < DOCK_V) this._end(true);
  }
  _sNear(v) { return this.P.near(v, this.B.i) * this.P.ds; }
  _offNear(v) { const i = this.P.near(v, this.B.i); return Math.abs(v.clone().sub(this.P.pts[i]).dot(this.P.nor[i])); }

  _hitWall(inward, pen, dock = false) {
    const B = this.B, vn = B.v.dot(inward);
    B.p.addScaledVector(inward, pen);
    if (vn >= 0) return;
    B.v.addScaledVector(inward, -1.35 * vn);
    const now = this.turnTime;
    if (-vn > BUMP_V && this.t0 >= 0 && !this.ended && now - this.lastBump > 0.5) {
      this.lastBump = now; this.bumps++;
      const at = this.kit.toWorld([B.p.x, WATER_Y + 0.08, B.p.z]);
      this.game.audio?.play('thunk', { pos: at, strength: clamp(-vn * 3, 0.3, 0.8) });
      this.game.fx?.burst?.('splash', at, this.pal.white);
      this.game.fx?.say?.(dock ? 'Gently!' : 'Bump!', at);
      this.tool.hand?.pulse(0.5, 60);
      this.log.push({ ev: 'bump', v: +(-vn).toFixed(2), t: +now.toFixed(2) });
    }
  }

  _place() {
    const B = this.B;
    this.boat.position.set(B.p.x, WATER_Y, B.p.z);
    this.boat.rotation.set(0, Math.atan2(-B.h.z, B.h.x), 0);
    this._splashT = Math.max(0, (this._splashT || 0) - 1 / 72);
    this.wake.position.set(B.p.x, WATER_Y + 0.002, B.p.z);
    this.wake.scale.setScalar(0.04 + 0.12 * (0.3 - this._splashT));
    this.wake.material.opacity = this._splashT > 0 ? this._splashT * 1.6 : 0;
  }

  _end(docked) {
    this.ended = true;
    const rt = this.roundTime, L = this.L, at = this.kit.toWorld([this.B.p.x, TABLE_Y + 0.25, this.B.p.z]);
    let pts;
    if (docked) {
      this.docked = true;
      pts = Math.max(20, Math.round(99 * Math.min(1, L.fast / rt) ** 1.5 - BUMP_PTS * this.bumps));
      this.detail = `docked in ${rt.toFixed(1)} s, ${this.bumps} bump${this.bumps === 1 ? '' : 's'} (par ${L.par} s)`;
      this.game.audio?.play('bell', { pos: at });
      if (rt <= L.par && this.bumps === 0) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.detail = 'Under par, no bumps! ' + this.detail; }
    } else {
      pts = Math.max(0, Math.round(40 * clamp(this.best / this.P.len, 0, 1) - 3 * this.bumps));
      this.detail = `${Math.round(100 * this.best / this.P.len)}% of the course, ${this.bumps} bump${this.bumps === 1 ? '' : 's'}`;
      this.game.audio?.play('buzzer', { pos: at });
    }
    if (pts > 0 && !this.ace) this.award(Math.min(99, pts), docked ? 'docked!' : '', at);
    this.later(0.9, () => this.clear());
  }

  afterThrow(item) { if (item === this.tool) this.toTray(item); }
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return [this.kit.toWorld([this.B.p.x, WATER_Y, this.B.p.z])]; }

  // ------------------------------------------------------------------ a scripted gondolier
  // Holds the oar out over the canal, looks a little way down the course, works out how the boat's speed should change,
  // dips the blade just behind the boat on the far side from where it should go and pushes; then lifts and looks again.
  // Coasts under bridges. Aim, strength, patience and hand speed come from skill.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = this.P, B = this.B;
    const S = {}; for (const key in BOT) S[key] = Math.max(0, bySkill(skill, BOT[key]));
    const shoulder = new V3(0.12, 1.32, STAND);
    const pose = blade => {      // hand pose that puts the blade at `blade` (booth-local), the oar pointing from the shoulder
      const dir = blade.clone().sub(shoulder).normalize();
      const q = new Q().setFromUnitVectors(new V3(0, 0, -1), dir);
      return { p: this.kit.toWorld(blade.clone().addScaledVector(dir, -OAR_L)), q: this.kit.quatWorld([0, 0, 0]).multiply(q) };
    };
    await d.grab('right', this.tool, this.kit.toWorld([0.15, 1.15, STAND - 0.15]));
    let blade = B.p.clone().add(new V3(0, 0.08, 0.1)), phase = 'plan', T = 0, from = null, to = null, dur = 0, vel = null, wait = 0;
    const p0 = pose(blade);
    await d.move('right', p0.p, 0.4, p0.q);
    await d.custom('right', (h, t, dt) => {
      if (!alive()) return true;
      T += dt;
      if (phase === 'plan') {
        if (T < wait) { /* settle */ }
        else {
          const s = B.i * P.ds, sp = B.v.length();
          const nearEnd = s > P.len - 0.3;
          const look = Math.min(P.len - 0.06, s + 0.14 + 0.5 * sp);
          const tgt = P.at(look).p, tan = P.at(look).t;
          const bend = P.at(s).t.angleTo(P.at(Math.min(P.len, s + 0.25)).t), cruise = nearEnd ? 0.11 : S.cruise * (1 - 0.45 * clamp(bend / 2, 0, 1) * (0.4 + 0.6 * skill));
          const want = tgt.clone().sub(B.p).setY(0).normalize().multiplyScalar(0.6).addScaledVector(tan, 0.4).normalize().multiplyScalar(cruise);
          if (nearEnd) want.copy(P.at(P.len).p.clone().sub(B.p).setY(0).normalize().multiplyScalar(Math.min(cruise, 0.6 * (P.len - s) + 0.05)));
          const dv = want.sub(B.v), need = dv.length();
          const underBridge = sp > 0.07 && this.bridgeS.some(bs => Math.abs(bs - s) < 0.1);
          if (need < S.coast || underBridge) { wait = T + 0.12; return false; }
          const u = dv.normalize().applyAxisAngle(new V3(0, 1, 0), S.aim * g() * 0.5);
          const ext = Math.abs(B.h.dot(u)) * BOAT_L + Math.abs(new V3(-B.h.z, 0, B.h.x).dot(u)) * BOAT_B;
          const lead = B.v.clone().multiplyScalar(0.25);
          const start = B.p.clone().add(lead).addScaledVector(u, -(ext + 0.03)).setY(WATER_Y + 0.05);
          from = blade.clone(); to = start; dur = Math.max(0.12, from.distanceTo(to) / S.hand); phase = 'reach'; T = 0;
          vel = u.multiplyScalar(B.v.dot(u) + need * 1.5 * Math.max(0.3, 1 + S.power * g()));
        }
      } else if (phase === 'reach') {
        const k = clamp(T / dur, 0, 1), e = k * k * (3 - 2 * k);
        blade.lerpVectors(from, to, e);
        if (k >= 1) { phase = 'dip'; T = 0; from = blade.clone(); }
      } else if (phase === 'dip') {
        blade.y = from.y - (0.07) * clamp(T / 0.1, 0, 1);
        if (T >= 0.1) { phase = 'push'; T = 0; }
      } else if (phase === 'push') {
        blade.addScaledVector(vel, dt);
        if (T >= 0.28) { phase = 'lift'; T = 0; from = blade.clone(); }
      } else if (phase === 'lift') {
        blade.y = from.y + 0.07 * clamp(T / 0.1, 0, 1);
        if (T >= 0.1) { phase = 'plan'; T = 0; wait = S.pause * (0.6 + 0.8 * rnd()); }
      }
      const hp = pose(blade);
      h.pos.copy(hp.p); h.quat.copy(hp.q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return false;
    });
  }
}

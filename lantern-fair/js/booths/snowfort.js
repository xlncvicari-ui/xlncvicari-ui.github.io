// SNOWBALL FORT: a tub heaped with snow stands at your side. Push your hand into the snow and squeeze: a snowball packs
// in your hand (a crunch, about a third of a second). Snow-sprites (round snow creatures with ice-crystal crowns) pop up
// from behind three snow forts at different distances and duck again after about a second and a half. Make snowballs
// and throw them as fast as you like: 34 seconds, as many snowballs as you can make (at most six in the air at once).
// The clock starts with your first snowball.
// Real-life trick (a snowball fight): keep one packed snowball in your hand while you wait, so you only have to throw
// when a sprite shows; pack the next one on the way back from the throw. Lob a little for the far fort: a snowball is
// heavy and drops.
// Here: every turn of a layout plays the same pattern of pops (a fixed rhythm, so a family compares fairly and a
// practised player can learn it). A sprite counts only while it is out of cover. Snowballs burst on whatever they hit.
// Points: near fort 2, middle 3, far 4 (the sled rider 5); the total is scaled so a gentle curve makes 99 at seven in ten of all the points on show (the sled layout three in four), so the first hits count most. The near fort's sprites stay up a little longer.
// ACE: hit the golden ice-sprite. It pops up once (about 22 s in, the forts go quiet just before) and ducks fast.
// Layouts: Three Forts (near left, middle right, far centre), Moving Sled (two forts and a sled that glides across the
// ice four times with a sprite riding it: lead it), Igloo Windows (two igloos; sprites peek out of round windows).
import { THREE, V3, Q, clamp, rng } from '../core/util.js';
import { merged } from '../core/kit.js';
import { ZenDecor } from './zen-decor.js';
import { Booth, botNoise } from './base.js';
import { velForTime } from '../core/throw.js';

const ROUND = 34;
const BALL_R = 0.042, POOL = 7;
const SR = 0.14, SRG = 0.065;                        // a sprite's body radius; the golden one is smaller
const PACK = 0.3;                                  // seconds to pack a snowball
const RISE = 0.18, DUCK = 0.2, TUMBLE = 0.75;
const GOLD_T = 22;
const FULL = 0.7;                                  // hitting this share of all the sprites' points makes 99
const SLED_T = 3.6, SLED_X = 1.75;                 // a sled crossing: seconds, half-width of its run
// tub (the tray): where the snow is, tray-local
const TUB_Y = 0.98, TUB_R = 0.24;

// forts: x, z, wall width, wall top, points, spots (x offsets along the wall). igloos: centre x, z, radius, points,
// windows [azimuth, elevation] (radians; 0 faces you)
const LAYOUTS = [
  { name: 'Three Forts', forts: [{ x: -0.75, z: -2.0, w: 1.0, top: 0.62, pts: 2, spots: [-0.24, 0.24] },
    { x: 0.7, z: -2.9, w: 1.0, top: 0.78, pts: 3, spots: [-0.24, 0.24] }, { x: -0.15, z: -3.9, w: 1.1, top: 0.95, pts: 4, spots: [-0.27, 0.27] }],
    up: [1.75, 1.4], gap: [1.05, 0.72], goldUp: 1.12, goldSpots: [2, 3, 4, 5] },
  { name: 'Moving Sled', forts: [{ x: -0.8, z: -2.0, w: 1.0, top: 0.62, pts: 2, spots: [-0.24, 0.24] },
    { x: 0.55, z: -4.0, w: 1.3, top: 0.95, pts: 4, spots: [-0.36, 0, 0.36] }],
    sled: { z: -3.0, pts: 5, runs: [4.0, 12.5, 20.0, 28.0] }, full: 0.76,
    up: [1.8, 1.45], gap: [1.25, 0.85], goldUp: 1.45, goldSpots: [2, 3, 4] },
  { name: 'Igloo Windows', igloos: [{ x: -0.6, z: -2.5, y: 0.32, r: 0.7, pts: 2, win: [[-0.5, 0.55], [0.5, 0.52]] },
    { x: 0.5, z: -4.0, y: 0.32, r: 0.95, pts: 4, win: [[-0.6, 0.32], [0.05, 0.78], [0.6, 0.36]] }],
    up: [1.75, 1.4], gap: [1.05, 0.75], goldUp: 1.12, goldSpots: [2, 3, 4] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: reaction (s), its spread, chance to not notice a pop, how long their arm moves take (x), lead on the sled
const BOT = { react: [0.62, 0.45, 0.3], reactSd: [0.16, 0.12, 0.08], lapse: [0.12, 0.06, 0.02], pace: [1.35, 1.1, 0.9], lead: [0.3, 0.75, 1.0] };

// The same pops every turn: rising pace, never the same spot twice in a row, at most three up at once, and one golden
// sprite alone on a quiet field.
function choreography(L, spotPts, seed) {
  const nSpots = spotPts.length;
  const r = rng(seed), pops = [], free = new Array(nSpots).fill(0);
  let t = 1.0, last = -1, gold = false;
  while (t < ROUND - 1.4) {
    const k = t / ROUND, up = L.up[0] + (L.up[1] - L.up[0]) * k, gap = L.gap[0] + (L.gap[1] - L.gap[0]) * k;
    const live = pops.filter(p => p.t + p.up + 0.2 > t).length;
    if (!gold && t + up > GOLD_T - 0.6) {
      if (t < GOLD_T || live) { t += 0.05; continue; }
      const cand = L.goldSpots.filter(h => h !== last), spot = cand[Math.floor(r() * cand.length)];
      pops.push({ t, spot, up: L.goldUp, gold: true });
      free[spot] = t + L.goldUp + 0.4; last = spot; gold = true;
      t += 1.1;
      continue;
    }
    const open = [...Array(nSpots).keys()].filter(h => free[h] <= t && h !== last);
    if (!open.length || live >= 3) { t += 0.1; continue; }
    const spot = open[Math.floor(r() * open.length)];
    // the near fort is for the little ones: its sprites stay up a bit longer
    const u = up * (spotPts[spot] <= 2 ? 1.2 : 1);
    pops.push({ t, spot, up: u, gold: false });
    free[spot] = t + u + 0.4; last = spot;
    t += gap * (0.75 + 0.5 * r());
  }
  return pops;
}

export default class SnowballFort extends Booth {
  static info = {
    id: 'snowfort', name: 'Snowball Fort', icon: 'snowball',
    how: 'Push your hand in the snow and squeeze to make a snowball. Hit the snow-sprites! 34 seconds.',
    ace: 'Hit the golden ice-sprite',
    tip: 'Reach into the tub of snow and squeeze the grip: a snowball packs in your hand. Throw it at the sprites!',
    items: POOL, shell: { w: 4.2, d: 5.4 }, wrap: 1.2, settleMax: 3,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    const snow = p.snow ?? p.white, ice = p.ice ?? p.glass, C = c => new THREE.Color(c);

    // ---- the snowfield: a white floor, drifts along the sides and a big drift at the back that catches misses
    k.box(4.1, 0.03, 4.9, [0, 0.115, -2.9], snow, { ground: false, shade: 0 });
    k.colBox(4.1, 0.05, 4.9, [0, 0.105, -2.9], null, 'snow');
    for (const [x, z, r] of [[-1.85, -1.3, 0.35], [1.85, -1.6, 0.4], [-1.9, -3.4, 0.45], [1.9, -3.9, 0.4], [-1.7, -5.0, 0.55], [0.2, -5.15, 0.6], [1.6, -5.05, 0.5], [-0.9, -5.2, 0.45]])
      k.sphere(r, [x, 0.1, z], C(snow).multiplyScalar(0.97), { scale: [1.3, 0.55, 1], seg: 14, shade: 0.12 });
    k.colBox(4.1, 0.6, 0.4, [0, 0.3, -5.1], null, 'snow');
    // ice crystals poking out of the drifts, and paper lanterns on bamboo poles
    for (const [x, z, h] of [[-1.7, -1.5, 0.35], [1.75, -1.8, 0.3], [-1.75, -3.6, 0.42], [1.8, -4.1, 0.38], [-1.4, -5.0, 0.5], [1.3, -4.9, 0.44]]) {
      k.cone(0.06, h, [x, 0.1 + h / 2 + 0.12, z], ice, { glow: true, seg: 5 });
      k.cone(0.04, h * 0.6, [x + 0.08, 0.1 + h * 0.3 + 0.12, z + 0.05], ice, { glow: true, seg: 5, rot: [0, 0, -0.4] });
    }
    for (const [x, z] of [[-1.95, -0.9], [1.95, -0.9], [-1.95, -2.9], [1.95, -2.9]]) {
      k.cyl(0.018, 0.022, 1.5, [x, 0.75, z], p.green, { seg: 6 });
      for (let j = 1; j < 4; j++) k.cyl(0.024, 0.024, 0.02, [x, 0.38 * j, z], C(p.green).multiplyScalar(0.8), { seg: 6 });
      k.cyl(0.08, 0.08, 0.18, [x, 1.58, z], p.cream, { glow: true, seg: 12 });
      k.cyl(0.085, 0.085, 0.02, [x, 1.68, z], p.trim, { seg: 12 });
    }

    // ---- round six: a timber gate over the field, a tall snowy bamboo fence with the Jupiter window closing the back,
    // bamboo groves and a snow-capped stone lantern, a straw rope with paper zigzags along the counter
    const zd = new ZenDecor(this, 4601 + this.variant);
    zd.gate({ z: -1.15, x: 1.86, h: 2.4 });
    zd.trim({ y: 0.9, z: -0.44, x0: -1.95, x1: 1.95, apron: false });
    zd.fence({ z: -5.3, x0: -1.98, x1: 1.98, h: 2.0, my: 1.5, mr: 0.5, snowTop: true });
    for (const s of [-1, 1]) zd.bamboo(s * 1.78, -5.05, { n: 4, h: 2.9 });
    zd.toro(-1.45, -4.75, 1.0, true);
    zd.crystals(1.35, -4.75, 1.1);
    // ---- the sprites' hiding places: snow forts and igloos; each gives spots (down and up positions, booth-local)
    this.spots = [];
    for (const F of L.forts || []) this._fort(F);
    for (const I of L.igloos || []) this._igloo(I);
    if (L.sled) this._sledTrack(L.sled);

    // ---- the timer: an ice candle along the counter top that melts down through the round
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.025, 0.025), this.barMat);
    this.bar.position.set(0, 0.99, -0.52);
    this.root.add(this.bar);

    // ---- the sprites: one mesh per spot (plus the sled rider)
    const mat = this.game.material(0, 'vertex');
    this.geoNormal = this._spriteGeo(false);
    this.geoGold = this._spriteGeo(true);
    this.sprites = this.spots.map((s, i) => {
      const m = new THREE.Mesh(this.geoNormal, mat);
      m.visible = false; this.root.add(m);
      return { i, spot: s, mesh: m, state: 'down', e: 0, at: 0, pop: null, tumble: null };
    });
    if (L.sled) {
      const m = new THREE.Mesh(this.geoNormal, mat); m.visible = false; this.root.add(m);
      this.rider = { i: -1, spot: { pts: L.sled.pts, sled: true }, mesh: m, state: 'down', e: 0, at: 0, pop: null, tumble: null };
      this.sprites.push(this.rider);
    }
    this.pops = choreography(L, this.spots.map(s => s.pts), 20261208 + this.variant * 131);
    this.rawAll = this.pops.filter(q => !q.gold).reduce((s, q) => s + this.spots[q.spot].pts, 0) + (L.sled ? L.sled.runs.length * L.sled.pts : 0);

    this.balls = [];
    this.onStep(dt => this._step(dt));
  }

  // a snow fort: a wall of snow bricks with little ice pennants (one per point) and a crenellated top
  _fort(F) {
    const k = this.kit, p = this.pal, snow = p.snow ?? p.white, ice = p.ice ?? p.glass;
    const T = 0.32, rows = Math.max(2, Math.round((F.top - 0.12) / 0.17)), bh = (F.top - 0.12) / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? 0.125 : 0, n = Math.ceil(F.w / 0.25) + 1;
      for (let i = 0; i < n; i++) {
        const x0 = -F.w / 2 + i * 0.25 - off, x1 = Math.min(F.w / 2, x0 + 0.25), xa = Math.max(-F.w / 2, x0);
        if (x1 - xa < 0.03) continue;
        k.box(x1 - xa - 0.012, bh - 0.012, T, [F.x + (xa + x1) / 2, 0.12 + bh * (r + 0.5), F.z], (i + r) % 3 ? snow : new THREE.Color(snow).lerp(new THREE.Color(ice), 0.25), { shade: 0.08 });
      }
    }
    k.colBox(F.w, F.top - 0.1, T, [F.x, 0.1 + (F.top - 0.1) / 2, F.z], null, 'snow');
    // a soft snow cap with lumps between the spots, and drifts banked against the front
    k.box(F.w + 0.04, 0.04, T + 0.04, [F.x, F.top + 0.01, F.z], snow, { shade: 0 });
    for (const s of [-0.5, 0, 0.5]) if (!F.spots.some(x => Math.abs(x - s * F.w) < 0.15)) k.sphere(0.09, [F.x + s * F.w * 0.92, F.top + 0.02, F.z], snow, { scale: [1.2, 0.7, 1.1], seg: 10, shade: 0 });
    for (const s of [-1, 1]) k.sphere(0.22, [F.x + s * F.w * 0.42, 0.12, F.z + 0.2], snow, { scale: [1.4, 0.6, 0.8], seg: 12, shade: 0.08 });
    for (let j = 0; j < F.pts; j++) {
      const x = F.x - F.w / 2 + 0.06 + j * 0.07;
      k.cyl(0.006, 0.006, 0.26, [x, F.top + 0.13, F.z], p.post, { seg: 4 });
      k.box(0.06, 0.04, 0.006, [x + 0.032, F.top + 0.23, F.z], ice, { glow: true });
    }
    for (const sx of F.spots) this.spots.push({ kind: 'wall', pts: F.pts, down: new V3(F.x + sx, F.top - SR - 0.05, F.z - 0.06), up: new V3(F.x + sx, F.top + SR * 0.95, F.z - 0.06), top: F.top });
  }

  // an igloo: a snow dome of block courses, an entrance tunnel facing you, round windows the sprites peek out of
  _igloo(I) {
    const k = this.kit, p = this.pal, snow = p.snow ?? p.white, ice = p.ice ?? p.glass, R = I.r;
    const Y = I.y ?? 0.1;
    // the igloo sits on a packed snow terrace, so its windows are well above the counter
    k.cyl(R + 0.12, R + 0.32, Y - 0.08, [I.x, 0.1 + (Y - 0.08) / 2, I.z], snow, { collide: 'hull', mat: 'snow', seg: 24, shade: 0.1 });
    k.sphere(R, [I.x, Y, I.z], snow, { collide: true, mat: 'snow', seg: 24, shade: 0.12 });
    for (let j = 1; j < 5; j++) { const e = j * 0.3, rr = R * Math.cos(e) + 0.003; k.torus(rr, 0.006, [I.x, Y + R * Math.sin(e), I.z], new THREE.Color(ice).lerp(new THREE.Color(snow), 0.5), { rot: [Math.PI / 2, 0, 0], seg: 32, ground: false }); }
    // the entrance: a half tube toward you, dark inside
    const ez = I.z + R * 0.92;
    k.cyl(0.24, 0.24, 0.4, [I.x, Y, ez], snow, { rot: [Math.PI / 2, 0, 0], seg: 16, collide: false });
    k.cyl(0.17, 0.17, 0.41, [I.x, Y, ez + 0.003], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 14, collide: false, ground: false });
    k.colBox(0.48, 0.24, 0.4, [I.x, Y + 0.12, ez], null, 'snow');
    for (const [a, el] of I.win) {
      const n = new V3(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el));
      const c = new V3(I.x, Y, I.z), at = c.clone().addScaledVector(n, R + 0.004), rot = [-Math.asin(n.y), Math.atan2(n.x, n.z), 0];
      k.cyl(SR * 1.25, SR * 1.25, 0.012, at.toArray(), p.dark, { rot: [rot[0] + Math.PI / 2, rot[1], 0], seg: 18, ground: false });
      k.torus(SR * 1.3, 0.02, at.toArray(), ice, { rot, seg: 20, ground: false, glow: true });
      this.spots.push({ kind: 'window', pts: I.pts, down: c.clone().addScaledVector(n, R - SR - 0.06), up: c.clone().addScaledVector(n, R + SR * 0.55), n });
    }
  }

  // the sled run: a strip of glassy ice across the field, snow banks at both ends to hide in, the sled itself
  _sledTrack(S) {
    const k = this.kit, p = this.pal, snow = p.snow ?? p.white, ice = p.ice ?? p.glass;
    k.box(SLED_X * 2 + 0.6, 0.012, 0.5, [0, 0.132, S.z], ice, { ground: false, shade: 0 });
    for (const s of [-1, 1]) k.sphere(0.42, [s * (SLED_X + 0.2), 0.12, S.z], snow, { scale: [0.9, 1.05, 1.1], seg: 14, collide: true, mat: 'snow' });
    const geo = merged([
      { geom: new THREE.BoxGeometry(0.46, 0.05, 0.26), color: p.wood, pos: [0, 0.1, 0] },
      { geom: new THREE.BoxGeometry(0.42, 0.012, 0.22), color: p.accent, pos: [0, 0.13, 0] },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.56, 0.02, 0.025), color: p.metal, pos: [0.02, 0.025, s * 0.11] })),
      ...[-1, 1].map(s => ({ geom: new THREE.TorusGeometry(0.05, 0.012, 6, 10, Math.PI), color: p.metal, pos: [0.28, 0.075, s * 0.11], rot: [0, 0, -Math.PI / 2] })),
      ...[-0.15, 0.15].flatMap(x => [-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.025, 0.07, 0.02), color: p.wood, pos: [x, 0.06, s * 0.11] }))),
      { geom: new THREE.SphereGeometry(0.035, 8, 6), color: p.bulb, pos: [0.25, 0.16, 0], glow: true },
    ]);
    this.sled = new THREE.Mesh(geo, this.game.material(0, 'vertex'));
    this.sled.position.set(-SLED_X - 0.3, 0.12, S.z);
    this.root.add(this.sled);
  }

  _spriteGeo(gold) {
    const p = this.pal, S = (r, w = 12) => new THREE.SphereGeometry(r, w, Math.max(6, w * 0.6 | 0));
    const body = gold ? new THREE.Color(p.cream).lerp(new THREE.Color(p.gold), 0.55) : new THREE.Color(p.snow ?? p.white);
    const crown = gold ? p.gold : (p.ice ?? p.glass), blush = gold ? p.accent : p.pink;
    const parts = [
      { geom: S(0.1, 18), color: body, scale: [1.05, 0.96, 0.98] },
      { geom: S(0.055, 12), color: body.clone().multiplyScalar(1.03), pos: [0, -0.03, 0.055], scale: [1, 0.8, 0.6] },
      { geom: S(0.016, 8), color: p.dark, pos: [-0.032, 0.022, 0.088] },
      { geom: S(0.016, 8), color: p.dark, pos: [0.032, 0.022, 0.088] },
      { geom: S(0.006, 6), color: 0xffffff, pos: [-0.027, 0.03, 0.101] },
      { geom: S(0.006, 6), color: 0xffffff, pos: [0.037, 0.03, 0.101] },
      { geom: S(0.013, 8), color: blush, pos: [-0.058, -0.005, 0.072], scale: [1, 0.6, 0.6] },
      { geom: S(0.013, 8), color: blush, pos: [0.058, -0.005, 0.072], scale: [1, 0.6, 0.6] },
      { geom: S(0.009, 6), color: p.dark, pos: [0, -0.008, 0.097], scale: [1.4, 0.7, 0.6] },
      // stubby arms, waving
      { geom: S(0.028, 8), color: body, pos: [-0.1, -0.01, 0.02], scale: [1, 1.3, 1], rot: [0, 0, 0.5] },
      { geom: S(0.028, 8), color: body, pos: [0.1, -0.01, 0.02], scale: [1, 1.3, 1], rot: [0, 0, -0.5] },
      // the ice-crystal crown: a ring of spikes round a tall middle one
      { geom: new THREE.CylinderGeometry(0.045, 0.05, 0.016, 10), color: crown, pos: [0, 0.092, 0], glow: true },
      { geom: new THREE.OctahedronGeometry(0.03), color: crown, pos: [0, 0.135, 0], scale: [0.6, 1.6, 0.6], glow: true },
    ];
    for (let j = 0; j < 6; j++) { const a = j / 6 * Math.PI * 2; parts.push({ geom: new THREE.OctahedronGeometry(0.016), color: crown, pos: [Math.cos(a) * 0.04, 0.11, Math.sin(a) * 0.04], scale: [0.6, 1.5, 0.6], glow: true }); }
    return merged(parts);
  }

  // ------------------------------------------------------------------ the snow tub is the tray, snowballs live in it
  _buildTray() {
    const g = new THREE.Group(), k = new (this.kit.constructor)(this.game, g, this), p = this.pal, snow = p.snow ?? p.white;
    k.cyl(0.03, 0.035, 0.72, [0, 0.36, 0], p.post, { seg: 8 });
    k.cyl(0.24, 0.2, 0.24, [0, 0.84, 0], p.wood, { seg: 16 });
    for (const y of [0.76, 0.92]) k.torus(0.225 + (y - 0.76) * 0.2, 0.012, [0, y, 0], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 20 });
    k.sphere(0.235, [0, 0.94, 0], snow, { scale: [1, 0.42, 1], seg: 16, ground: false, shade: 0 });
    for (let j = 0; j < 5; j++) { const a = j * 1.3; k.sphere(0.05, [Math.cos(a) * 0.13, 1.01 + (j % 2) * 0.01, Math.sin(a) * 0.13], snow, { seg: 8, ground: false, shade: 0 }); }
    k.commit();
    return g;
  }
  tubCenter(out = new V3()) { return this.tray.localToWorld(out.set(0, TUB_Y, 0)); }
  inTub(h) {
    const l = this.tray.worldToLocal(h.holdPoint());
    return Math.hypot(l.x, l.z) < TUB_R && l.y > 0.78 && l.y < 1.16;
  }
  slotPos() { this.tray.updateMatrixWorld(true); return this.tray.localToWorld(new V3(0, 0.86, 0)); }
  grabbable(it, h) { return it.state === 'rest' ? false : super.grabbable(it, h); }
  pointedItem() { return null; }

  makeItem() {
    const it = this.ball(BALL_R, 0.13, this.pal.snow ?? this.pal.white, { mat: 'snow', look: 'matte', angDamp: 0.5 });
    it.packT = 0;
    this.balls.push(it);
    return it;
  }

  // reach into the snow and squeeze: a snowball packs in your hand
  _hands(now) {
    super._hands(now);
    if (this.state !== 'play') return;
    for (const h of this.game.input.hands) {
      if (!h.connected || h.held) continue;
      const squeeze = h.down('grip') || h.down('trigger') || ((h.gripOn || h.triggerOn) && this.turnTime - (h._snowAt ?? -9) > 0.35);
      if (!squeeze || !this.inTub(h)) continue;
      h._snowAt = this.turnTime;
      const it = this.items.find(i => i.state === 'rest');
      if (!it) { h.pulse(0.1, 15); continue; }
      it.grab(h, h.gripOn || h.down('grip') ? 'grip' : 'trigger');
      it.packT = 0; it.packed = false;
      it.obj.scale.setScalar(0.45);
      this._crunch(it.position, 0.5);
      h.pulse(0.3, 40);
      if (this.t0 < 0) this._start();
    }
  }
  _start() {
    this.t0 = this.turnTime;
    this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.3, -2.5]) });
    this.game.fx?.say?.('Go!', this.kit.toWorld([0, 1.5, -2.2]));
    this._unpeek();
  }
  // let go before it's packed and it crumbles back into the tub
  releaseItem(it, h, now) {
    if (it.tool || it.packed) return super.releaseItem(it, h, now);
    h.held = null; h.holdBtn = null; it.hand = null;
    this.game.fx?.burst?.('dust', it.position.clone(), this.pal.snow ?? this.pal.white, 0.3);
    this.toTray(it);
  }
  onThrow(it) { it._pv = null; it._age = 0; }
  _count(it) {
    super._count(it);
    this.thrown++; it.throwN = this.thrown;
    this._air();
  }
  // the sign's "left" is snowballs you can still have in the air
  _air() { this.used = this.items.filter(i => i.counted && i.state === 'flying').length; this.signUpdate(); }
  _backToTray(it) { const from = it.position.clone(); this.toTray(it); this.game.fx?.burst?.('dust', from, this.pal.snow ?? this.pal.white, 0.3); }
  afterThrow(it) { this.toTray(it); this._air(); }
  busy() { return false; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.next = 0; this.thrown = 0; this.hits = 0; this.raw = 0; this.awarded = 0; this.ended = false;
    this.sledI = 0; this.sledRun = null;
    for (const s of this.sprites) { s.state = 'down'; s.e = 0; s.pop = null; s.tumble = null; s.mesh.visible = false; s.mesh.geometry = this.geoNormal; }
    if (this.sled) this.sled.position.x = -SLED_X - 0.3;
    for (const it of this.balls) { it.packT = 0; it.packed = false; it.obj.scale.setScalar(1); }
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    this.detail = '';
  }
  get roundTime() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }

  // ------------------------------------------------------------------ per frame: packing, the clock, the pops
  tick(dt) {
    for (const it of this.balls) {
      it.obj.visible = it.state !== 'rest';
      if (it.state === 'held' && !it.packed) {
        it.packT += dt;
        it.obj.scale.setScalar(0.45 + 0.55 * clamp(it.packT / PACK, 0, 1));
        if (it.packT >= PACK) { it.packed = true; this._crunch(it.position, 1); it.hand?.pulse(0.45, 35); }
      } else if (it.state !== 'held') it.obj.scale.setScalar(1);
    }
    if (this.state !== 'play') { this._draw(dt); return; }
    if (this.t0 < 0) { this._peek(); this._draw(dt); return; }
    const rt = this.roundTime;
    this.bar.scale.x = Math.max(0.001, 1 - rt / ROUND);
    if (rt > ROUND - 5) {
      this.barMat.color.set(Math.floor(rt * 4) % 2 ? this.pal.red : this.pal.bulb);
      if (Math.floor(rt) !== Math.floor(rt - dt)) this.game.audio?.play('tick');
    }
    if (rt < ROUND) {
      while (this.next < this.pops.length && this.pops[this.next].t <= rt) {
        const pop = this.pops[this.next++], s = this.sprites[pop.spot];
        s.pop = pop; s.state = 'rise'; s.at = rt; s.tumble = null;
        s.mesh.geometry = pop.gold ? this.geoGold : this.geoNormal;
        if (pop.gold) this.game.audio?.play('ding', { pos: this.kit.toWorld(s.spot.up) });
      }
      for (const s of this.sprites) if (s.state === 'up' && s.pop && !s.spot.sled && rt >= s.pop.t + s.pop.up) { s.state = 'duck'; s.at = rt; }
      // the sled: glides across on its own clock
      const S = this.L.sled;
      if (S && this.sledI < S.runs.length && rt >= S.runs[this.sledI]) {
        this.sledRun = { t: S.runs[this.sledI], dir: this.sledI % 2 ? -1 : 1 };
        const r = this.rider; r.pop = { t: this.sledRun.t, up: SLED_T, gold: false, sled: true }; r.state = 'up'; r.e = 1; r.tumble = null; r.mesh.geometry = this.geoNormal;
        this.sledI++;
        this.game.audio?.play('whistle', { pos: this.kit.toWorld([-SLED_X * this.sledRun.dir, 0.4, S.z]), strength: 0.3 });
      }
    } else if (!this.ended) {
      this.ended = true;
      for (const s of this.sprites) if ((s.state === 'rise' || s.state === 'up') && !s.spot.sled) { s.state = 'duck'; s.at = rt; }
      this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.2, -1.5]) });
      this.later(0.7, () => {
        this.game.fx?.say?.(`${this.hits} sprites hit!`, this.kit.toWorld([0, 1.5, -2.2]));
        this.clear();
      });
    }
    this._draw(dt);
  }
  idleTick(dt) { for (const it of this.balls) it.obj.visible = it.state !== 'rest'; this._peek(); this._draw(dt); }
  // before the round one sprite peeks over its fort to say hello (not a target)
  _peek() { const s = this.sprites[0]; if (s.state === 'down' || s.state === 'peek') s.state = 'peek'; }
  _unpeek() { const s = this.sprites[0]; if (s.state === 'peek') { s.state = 'duck'; s.at = this.roundTime; s.pop = null; } }

  // where sprite s is (booth-local centre)
  _where(s, out = new V3()) {
    if (s.spot.sled) {
      const S = this.L.sled, run = this.sledRun;
      const u = run ? clamp((this.roundTime - run.t) / SLED_T, 0, 1) : 0;
      return out.set(run ? run.dir * (-SLED_X + 2 * SLED_X * u) : -SLED_X - 0.3, 0.12 + 0.15 + SR, S.z);
    }
    return out.lerpVectors(s.spot.down, s.spot.up, s.e);
  }
  _r(s) { return s.pop?.gold ? SRG : SR; }   // (sprite geometry is drawn at radius 0.1 and scaled)
  // out of cover enough to hit
  _open(s) {
    if (s.spot.sled) return s.state === 'up' && !!this.sledRun && this.roundTime - this.sledRun.t < SLED_T;
    return (s.state === 'rise' || s.state === 'up') && s.e > 0.45;
  }

  _draw(dt) {
    const rt = this.roundTime, now = this.game.phys.time;
    for (const s of this.sprites) {
      if (s.spot.sled) continue;
      if (s.state === 'rise') { s.e = Math.min(1, s.e + dt / RISE); if (s.e >= 1) s.state = 'up'; }
      else if (s.state === 'duck') { s.e = Math.max(0, s.e - dt / DUCK); if (s.e <= 0) { s.state = 'down'; s.pop = null; } }
      else if (s.state === 'peek') s.e = 0.42 + 0.06 * Math.sin(now * 2.4);
    }
    // the sled and its rider
    if (this.sled) {
      const run = this.sledRun, S = this.L.sled;
      let x = -SLED_X - 0.3;
      if (run) { const u = (rt - run.t) / SLED_T; x = run.dir * (-SLED_X + 2 * SLED_X * clamp(u, 0, 1)); if (u > 1.05 || rt < 0) { this.sledRun = null; if (this.rider.state === 'up') this.rider.state = 'down'; } }
      this.sled.position.set(x, 0.12, S.z);
      this.sled.rotation.y = run && run.dir < 0 ? Math.PI : 0;
      this.sled.visible = !!run;
    }
    for (const s of this.sprites) {
      const m = s.mesh;
      if (s.tumble) {
        // a hit sprite tumbles backward in a puff and is gone
        const k = (now - s.tumble.at) / TUMBLE;
        if (k >= 1) { s.tumble = null; s.state = 'down'; s.e = 0; s.pop = null; m.visible = false; continue; }
        m.position.copy(s.tumble.from).add(new V3(0, 0.35 * k - 0.9 * k * k, -0.45 * k));
        m.rotation.set(-k * 7, 0, k * 1.5);
        m.scale.setScalar((1 - 0.35 * k) * this._r(s) / 0.1);
        m.visible = true;
        continue;
      }
      const vis = s.spot.sled ? (s.state === 'up' && !!this.sledRun) : s.state !== 'down';
      m.visible = vis;
      if (!vis) continue;
      this._where(s, m.position);
      m.scale.setScalar(this._r(s) / 0.1);
      // face you, and wave a little while up
      const yaw = Math.atan2(-m.position.x, 0.6 - m.position.z);
      m.rotation.set(0, yaw, s.state === 'up' ? 0.12 * Math.sin(now * 7 + s.i) : 0);
      if (s.pop?.gold && s.state === 'up') m.rotation.y += 0.3 * Math.sin(now * 13);
    }
  }

  // ------------------------------------------------------------------ 120 Hz: snowballs hitting sprites, bursting on things
  _step(dt) {
    if (this.state !== 'play' && this.state !== 'wrap') return;
    const live = this.state === 'play' && this.t0 >= 0 && this.roundTime < ROUND;
    const g = new V3(0, -9.81 * dt, 0).applyQuaternion(new Q());
    for (const it of this.balls) {
      if (it.state !== 'flying') continue;
      const t = it.body.translation(), lv = it.body.linvel();
      const v = new V3(lv.x, lv.y, lv.z), p0 = new V3(t.x, t.y, t.z);
      it._age = (it._age || 0) + 1;
      if (live && it.counted) {
        const a = p0.clone().applyMatrix4(this.inv), b = p0.clone().addScaledVector(v, dt).applyMatrix4(this.inv), seg = b.clone().sub(a), L2 = Math.max(1e-9, seg.lengthSq());
        for (const s of this.sprites) {
          if (!this._open(s)) continue;
          const c = this._where(s), u = clamp(c.clone().sub(a).dot(seg) / L2, 0, 1);
          if (a.clone().addScaledVector(seg, u).distanceTo(c) > this._r(s) + BALL_R + 0.015) continue;
          this._hit(s, it, c);
          break;
        }
        if (it.state !== 'flying') continue;
      }
      // a sudden change of velocity (it hit something): the snowball bursts
      if (it._pv && it._age > 3 && v.clone().sub(it._pv).sub(g).length() > 1.6) { this._splat(it); continue; }
      it._pv = v;
    }
  }
  _splat(it) {
    const at = it.position.clone();
    this.game.fx?.burst?.('dust', at, this.pal.snow ?? this.pal.white, 0.35);
    this.toTray(it);
    this._air();
  }
  _hit(s, it, c) {
    const rt = this.roundTime, pop = s.pop, wp = this.kit.toWorld(c);
    s.tumble = { at: this.game.phys.time, from: c.clone() };
    s.state = 'hit';
    this.hits++;
    this.game.fx?.burst?.('dust', wp, this.pal.snow ?? this.pal.white, 0.8);
    this.game.fx?.burst?.('sparkle', wp, pop?.gold ? this.pal.gold : (this.pal.ice ?? this.pal.glass), 0.5);
    this.game.audio?.play('pop', { pos: wp, strength: 0.5 });
    this.game.audio?.play('squeak', { pos: wp });
    for (const h of this.game.input.hands) h.pulse(0.35, 30);
    this.log.push({ ev: 'hit', spot: s.i, gold: !!pop?.gold, react: +(rt - (pop?.t ?? rt)).toFixed(2), t: +this.turnTime.toFixed(2) });
    this.toTray(it);
    this._air();
    if (pop?.gold) {
      this.makeAce(wp);
      this.game.fx?.burst?.('confetti', wp, this.pal.gold);
    } else {
      this.raw += s.spot.pts;
      const total = Math.min(99, Math.round(99 * Math.pow(this.raw / (this.rawAll * (this.L.full || FULL)), 0.75)));
      if (total > this.awarded) { this.award(total - this.awarded, s.spot.sled ? 'sled!' : s.spot.pts >= 4 ? 'far!' : '', wp); this.awarded = total; }
    }
    this.detail = `${this.hits} sprites hit` + (this.ace ? ', golden sprite!' : '');
  }

  // a crunchy little packing sound, made here (silent in tests)
  _crunch(pos, k) {
    const a = this.game.audio;
    if (!(a?._noise && a._out && a.ctx?.state === 'running') || a.voices > a.maxVoices) return;
    const o = a._out(pos, 1), t = a.ctx.currentTime + 0.003;
    for (let i = 0; i < 4; i++) a._noise(o, t + i * 0.045 + Math.random() * 0.015, 0.04, { vol: (0.08 + 0.06 * k) * (1 - i * 0.15), type: 'bandpass', f: 1500 + 600 * i + Math.random() * 400, q: 1.4 });
  }

  finish() {
    this.used = this.thrown;
    for (const it of this.balls) { it.obj.scale.setScalar(1); }
    super.finish();
    for (const it of this.balls) it.obj.visible = false;
    for (const s of this.sprites) if (!s.tumble) { s.state = 'down'; s.e = 0; s.mesh.visible = false; }
  }

  aimTargets() {
    const open = this.sprites.filter(s => this._open(s));
    return (open.length ? open.map(s => this._where(s)) : this.spots.map(s => s.up)).map(p => this.kit.toWorld(p));
  }

  // ------------------------------------------------------------------ a scripted player
  // Packs a snowball, holds it ready, and when it notices a sprite (reaction time by skill) throws at where it will be
  // when the snowball arrives, with aim noise by skill. Goes straight back to the tub for the next one.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', h = d.hand(side), g = gaussOf(rnd), sx = this.side || 1;
    const P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    P.lapse = clamp(P.lapse, 0, 1); P.lead = clamp(P.lead, 0, 1);
    const ready = () => this.kit.toWorld([0.18 * sx, 1.38, this.line - 0.12]);
    const seen = new Map(), DUR = 0.24, LATE = 0.012;
    const noticed = s => {
      const key = s.pop; if (!key) return false;
      if (!seen.has(key)) seen.set(key, rnd() < P.lapse ? Infinity : this.roundTime + Math.max(0.12, P.react + P.reactSd * g()));
      return seen.get(key) <= this.roundTime;
    };
    while (alive()) {
      if (!h.held) {
        const at = this.tubCenter().sub(h.holdOffset.clone().applyQuaternion(h.quat));
        await d.move(side, at, 0.24 * P.pace);
        await d.set(side, 'grip', 1);
        await d.wait(side, PACK + 0.05);
        if (!h.held || !alive()) { await d.set(side, 'grip', 0); await d.wait(side, 0.15); continue; }
        await d.move(side, ready(), 0.24 * P.pace);
      }
      // wait for a sprite worth throwing at
      let pick = null, flight = 0.5;
      await d.custom(side, (hh, t) => {
        if (!alive()) return true;
        const rt = this.roundTime, open = this.sprites.filter(s => this._open(s) && noticed(s));
        let best = null;
        for (const s of open) {
          const c = this.kit.toWorld(this._where(s)), dist = c.distanceTo(hh.holdPoint());
          const fl = 0.18 + 0.07 * dist, left = s.spot.sled ? SLED_T - (rt - this.sledRun.t) : s.pop.t + s.pop.up - rt;
          // better players skip a sprite that will be gone before the snowball gets there
          if (left < (fl + DUR) * (0.4 + 0.6 * skill)) continue;
          // children throw at the nearest one they see; practised players go for the gold and the far forts
          const score = (s.pop?.gold ? 100 * skill : 0) + s.spot.pts * skill - dist * (1 - skill) * 3 - left * 0.5;
          if (!best || score > best.score) best = { s, score, fl };
        }
        if (best) { pick = best.s; flight = best.fl; return true; }
        return false;
      });
      if (!pick || !alive()) continue;
      // where it will be when the snowball arrives (the sled moves; better players lead it)
      const arrive = DUR + LATE + flight;
      let c = this._where(pick);
      if (pick.spot.sled && this.sledRun) { const u = (this.roundTime + arrive * P.lead - this.sledRun.t) / SLED_T; c = c.clone().setX(this.sledRun.dir * (-SLED_X + 2 * SLED_X * clamp(u, 0, 1.1))); }
      const target = this.kit.toWorld(c);
      let p = h.holdPoint().clone(), v = null;
      for (let k = 0; k < 2; k++) { v = velForTime(p, target, flight); p = h.holdPoint().clone().addScaledVector(v, LATE); }
      await d.throwVel(side, botNoise(v, skill, rnd), { dur: DUR, late: LATE, follow: 0.1 });
    }
  }
}

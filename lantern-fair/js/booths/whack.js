// WHACK-A-CRITTER: holes in a mossy board right in front of you. Round moss-gophers in tiny lantern hats pop up
// and duck again; bonk them with the soft mallet before they hide. The 30 s round starts when you pick up the mallet.
// Layouts: MEADOW (a 3x3 board); STUMP ARC (seven tree stumps in a curve round you: more reaching side to side, so they
// stay up a little longer); TWIN BURROWS (a 2x4 board where critters pop in pairs: bonk one, then swing to its twin).
// Real-life trick: the pace rises through the round and two or three pop up at once near the end, so the winners keep
// the mallet low and hovering over the middle instead of lifting it high between bonks.
// Here: every turn plays the same pattern of pops (a fixed choreography, so a family can compare scores fairly and a
// practised player can learn it). Nothing is random during a turn.
// Points: a bonk is worth 2, plus up to 1 more for a quick one (full bonus at 0.28 s from popping up, none at 0.75 s).
// The total is scaled so bonking every critter as fast as possible would be 99. Bonking an empty hole costs nothing.
// ACE: bonk the golden critter. It pops up once (about 18 s in, the board goes quiet just before) and ducks fast.
import { THREE, V3, Q, clamp, rng } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.35;                                  // you stand here on every line: the board has to be in reach
const BOARD_Y = 0.8, BOARD_Z = STAND - 0.62;         // board top, board centre (z)
const HOLE_R = 0.068, CR = 0.055;                    // hole radius, critter body radius
const DOWN_Y = BOARD_Y - 0.115, UP_Y = BOARD_Y + 0.05;   // critter centre hidden (hat below the board) / up
const RISE = 0.14, DUCK = 0.17;
const HEAD_D = 0.3, HEAD_R = 0.058, HEAD_L = 0.13;   // soft mallet: head distance from the grip, radius, barrel length
const ROUND = 30;
const QUICK = [0.28, 0.75];                          // reaction (s): full quick bonus at or under, none at or over
const BONK_PTS = 2;
const GOLD_T = 18;                                   // the golden critter pops about this far into the round
// Layouts: where the holes are, how long a critter stays up and the time to the next pop (start of round, end),
// pops in pairs, how long the golden one stays up, which holes it may use, which critter peeks between turns.
const ARC = (n, R, deg) => [...Array(n).keys()].map(i => { const a = (i / (n - 1) - 0.5) * deg * Math.PI / 180; return { x: R * Math.sin(a), z: STAND - R * Math.cos(a) }; });
const LAYOUTS = [
  { name: 'Meadow', board: 'grid', holes: [BOARD_Z + 0.16, BOARD_Z, BOARD_Z - 0.16].flatMap(z => [-0.21, 0, 0.21].map(x => ({ x, z }))),
    up: [1.15, 0.62], gap: [0.85, 0.42], goldUp: 0.48, goldHoles: [0, 2, 6, 8], peek: 4 },
  { name: 'Stump Arc', board: 'stumps', holes: ARC(7, 0.56, 110),
    up: [1.25, 0.7], gap: [0.85, 0.44], goldUp: 0.58, goldHoles: [0, 1, 5, 6], peek: 3 },
  { name: 'Twin Burrows', board: 'pairs', holes: [BOARD_Z + 0.1, BOARD_Z - 0.1].flatMap(z => [-0.3, -0.1, 0.1, 0.3].map(x => ({ x, z }))),
    up: [1.3, 0.8], gap: [1.45, 0.78], pairs: true, goldUp: 0.52, goldHoles: [0, 3, 4, 7], peek: 1 },
];

const rx = a => new Q().setFromAxisAngle(new V3(1, 0, 0), a);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: reaction (s), hand speed (m/s), aim error (m), strike speed (m/s), chance to not notice a pop
const BOT = { react: [0.62, 0.48, 0.34], reactSd: [0.15, 0.13, 0.09], speed: [1.2, 1.6, 2.1], aim: [0.03, 0.018, 0.007], strike: [1.8, 2.3, 2.8], lapse: [0.12, 0.05, 0.01] };

// The same pops every turn: rising pace, never the same hole twice in a row, at most three up at once (two pairs on
// Twin Burrows), and one golden critter alone on a quiet board (nothing else pops for a moment before it, so it is
// about reaction, not luck).
function choreography(L, seed) {
  const n = L.holes.length, r = rng(seed), pops = [], free = new Array(n).fill(0), maxLive = L.pairs ? 4 : 3;
  let t = 1.0, last = -1, gold = false;
  while (t < ROUND - 1.1) {
    const k = t / ROUND, up = L.up[0] + (L.up[1] - L.up[0]) * k, gap = L.gap[0] + (L.gap[1] - L.gap[0]) * k;
    const live = pops.filter(p => p.t + p.up + 0.15 > t).length;
    const open = [...Array(n).keys()].filter(h => free[h] <= t && h !== last);
    if (!gold && t + up > GOLD_T - 0.5) {
      if (t < GOLD_T || live) { t += 0.05; continue; }
      const cand = L.goldHoles.filter(h => h !== last), hole = cand[Math.floor(r() * cand.length)];
      pops.push({ t, hole, up: L.goldUp, gold: true });
      free[hole] = t + L.goldUp + 0.35; last = hole; gold = true;
      t += 0.9;
      continue;
    }
    const want = L.pairs ? 2 : 1;
    if (open.length < want || live + want > maxLive) { t += 0.1; continue; }
    for (let j = 0; j < want; j++) {
      const i = Math.floor(r() * open.length), hole = open.splice(i, 1)[0];
      pops.push({ t, hole, up, gold: false });
      free[hole] = t + up + 0.35; last = hole;
    }
    t += gap * (0.75 + 0.5 * r());
  }
  return pops;
}

export default class WhackACritter extends Booth {
  static info = {
    id: 'whack', name: 'Whack-a-Critter', icon: 'mallet',
    how: 'Pick up the mallet and bonk the critters before they duck. 30 seconds!', ace: 'Bonk the golden critter (it is quick!)',
    items: 1, shell: { w: 2.2, d: 1.9, counter: false }, wrap: 1.2,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal;
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();
    this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.pops = choreography(this.L, 20261206 + this.variant * 101);
    this.normal = this.pops.filter(p => !p.gold).length;
    this.rawAll = this.normal * (BONK_PTS + 1);
    this.holes = this.L.holes;
    const zs = this.holes.map(h => h.z), xs = this.holes.map(h => h.x);
    this.back = Math.min(...zs) - 0.1;

    const hole = (x, z) => {
      k.cyl(HOLE_R, HOLE_R, 0.006, [x, BOARD_Y + 0.003, z], p.dark, { seg: 20, ground: false });
      k.torus(HOLE_R + 0.008, 0.009, [x, BOARD_Y + 0.006, z], p.wood, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
    };
    const shroom = (x, y, z, c) => {
      k.cyl(0.008, 0.01, 0.035, [x, y + 0.017, z], p.cream, { seg: 6, ground: false });
      k.sphere(0.022, [x, y + 0.036, z], c, { seg: 8, ground: false, scale: [1, 0.6, 1] });
    };
    if (this.L.board === 'stumps') {
      // ---- seven mossy stumps in a curve round you, joined by a low log rail
      for (const h of this.holes) {
        k.cyl(0.098, 0.115, BOARD_Y - 0.02, [h.x, (BOARD_Y - 0.02) / 2, h.z], p.wood, { collide: true, mat: 'wood', seg: 14 });
        for (let i = 0; i < 5; i++) { const a = i * 1.26 + h.x * 9; k.box(0.012, BOARD_Y * 0.7, 0.03, [h.x + Math.cos(a) * 0.104, BOARD_Y * 0.38, h.z + Math.sin(a) * 0.104], p.trim, { rot: [0, -a, 0] }); }
        k.cyl(0.1, 0.1, 0.03, [h.x, BOARD_Y - 0.015, h.z], p.green, { collide: true, mat: 'felt', seg: 18, ground: false });
        hole(h.x, h.z);
      }
      for (let i = 0; i < this.holes.length - 1; i++) {
        const a = this.holes[i], b = this.holes[i + 1], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, len = Math.hypot(b.x - a.x, b.z - a.z);
        k.cyl(0.03, 0.03, len, [mx, 0.36, mz], p.wood, { rot: [Math.PI / 2, Math.atan2(b.x - a.x, b.z - a.z), 0], seg: 8 });
      }
      shroom(-0.12, 0.06, this.back + 0.02, p.red); shroom(0.16, 0.06, this.back + 0.05, p.yellow); shroom(0.03, 0.06, this.back - 0.05, p.pink);
    } else {
      // ---- the cabinet: a grassy top with the holes, a striped front, a wooden rim
      const W = Math.max(...xs) - Math.min(...xs) + 0.42, D = Math.max(...zs) - Math.min(...zs) + 0.44;
      k.box(W, BOARD_Y - 0.03, D, [0, (BOARD_Y - 0.03) / 2, BOARD_Z], p.wood, { collide: true, mat: 'wood' });
      k.box(W + 0.04, 0.03, D + 0.04, [0, BOARD_Y - 0.015, BOARD_Z], p.green, { collide: true, mat: 'felt', ground: false });
      for (let i = 0; i < 5; i++) k.box(W / 5 * 0.9, BOARD_Y * 0.62, 0.012, [-W / 2 + W / 5 * (i + 0.5), BOARD_Y * 0.42, BOARD_Z + D / 2 + 0.006], i % 2 ? p.cloth2 : p.cloth1, {});
      for (const [w, d, x, z] of [[W + 0.08, 0.04, 0, BOARD_Z + D / 2 + 0.02], [W + 0.08, 0.04, 0, BOARD_Z - D / 2 - 0.02], [0.04, D, -W / 2 - 0.02, BOARD_Z], [0.04, D, W / 2 + 0.02, BOARD_Z]])
        k.box(w, 0.05, d, [x, BOARD_Y + 0.01, z], p.trim, { collide: true, mat: 'wood', ground: false });
      for (const h of this.holes) hole(h.x, h.z);
      // twin burrows: a strip of darker moss joining each pair of burrows
      if (this.L.pairs) for (const x of [-0.2, 0.2]) k.box(0.05, 0.012, D - 0.12, [x, BOARD_Y + 0.006, BOARD_Z], p.teal, { ground: false });
      for (const [x, z, c] of [[-W / 2 + 0.06, BOARD_Z + D / 2 - 0.05, p.red], [W / 2 - 0.05, BOARD_Z - D / 2 + 0.06, p.yellow], [W / 2 - 0.06, BOARD_Z + D / 2 - 0.08, p.pink], [-W / 2 + 0.05, BOARD_Z - D / 2 + 0.05, p.purple]]) shroom(x, BOARD_Y, z, c);
    }
    // the backdrop: rolling hills on feet, and a string of lanterns between two posts (it stands on its own in the open)
    for (const [x, r, c] of [[-0.6, 0.55, p.green], [0.15, 0.7, p.teal], [0.75, 0.5, p.green]]) {
      k.cyl(r, r, 0.04, [x, 0.75, -1.8], c, { rot: [Math.PI / 2, 0, 0], seg: 24 });
      k.box(0.04, 0.3, 0.2, [x, 0.15, -1.75], p.wood, {});
    }
    for (const s of [-1, 1]) k.cyl(0.025, 0.03, 1.95, [s * 1.02, 0.975, -1.75], p.post, { seg: 8 });
    for (let i = 0; i < 7; i++) {
      const x = -0.9 + i * 0.3, y = 1.75 - Math.sin(i / 6 * Math.PI) * 0.18;
      k.sphere(0.04, [x, y, -1.75], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 8 });
      k.cone(0.045, 0.035, [x, y + 0.055, -1.75], p.cloth1, { seg: 8 });
      const x2 = i < 6 ? x + 0.3 : 1.02, y2 = i < 6 ? 1.75 - Math.sin((i + 1) / 6 * Math.PI) * 0.18 : 1.93;
      k.cyl(0.004, 0.004, Math.hypot(x2 - x, y2 - y), [(x + x2) / 2, (y + y2) / 2 + 0.07, -1.75], p.dark, { rot: [0, 0, Math.PI / 2 + Math.atan2(y2 - y, x2 - x)], seg: 4 });
    }
    k.cyl(0.004, 0.004, Math.hypot(0.12, 0.18), [-0.96, 1.91, -1.75], p.dark, { rot: [0, 0, Math.PI / 2 + Math.atan2(-0.18, 0.12)], seg: 4 });

    // ---- the timer: a candle bar along the back edge that burns down through the round
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.025, 0.025), this.barMat);
    this.bar.position.set(0, BOARD_Y + 0.05, this.back - 0.06);
    this.root.add(this.bar);

    // ---- the critters (kinematic: they only ever move up and down)
    const mat = this.game.material(0, 'vertex');
    this.geoNormal = this._critterGeo(false);
    this.geoGold = this._critterGeo(true);
    this.critters = this.holes.map((h, i) => {
      const t = k.thing(this.geoNormal, mat, [h.x, DOWN_Y, h.z], { type: 'ball', r: CR }, { kind: 'kinematic' });
      const q = this.rootQ.clone().multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), Math.atan2(-h.x, STAND - h.z) * (this.L.board === 'stumps' ? 1 : 0)));   // face you
      return { thing: t, i, x: h.x, z: h.z, q, y: DOWN_Y, pop: null, state: 'down', at: 0, squash: 0 };
    });

    this.prevHead = null;
    this.onStep(dt => this._step(dt));
    this.buildStage();
  }

  // ---- round six (looks only, no colliders): a painted-flat diorama past the back net (three rows of wooden hill
  // cutouts in tinted greens, the sea and a lighthouse, clouds on sticks, a sun, a picket fence, flowers), a carved
  // proscenium arch with a scalloped valance and bulbs, brass corners on the cabinet
  buildStage() {
    const k = this.kit, p = this.pal, C = c => new THREE.Color(c), tint = (c, i) => C(c).multiplyScalar(0.9 + (Math.abs(Math.round(i * 37)) % 10) / 70);
    const bz = -2.05;
    // the backing: a sky flat in two blues with a sun
    k.box(3.2, 2.2, 0.03, [0, 1.1, bz - 0.75], C(p.blue).lerp(C(p.white), 0.55), { ground: false, shade: 0 });
    k.box(3.2, 0.9, 0.035, [0, 1.75, bz - 0.74], C(p.blue).lerp(C(p.white), 0.3), { ground: false, shade: 0 });
    k.cyl(0.32, 0.32, 0.02, [0.85, 1.75, bz - 0.7], p.yellow, { rot: [Math.PI / 2, 0, 0], seg: 24, ground: false, glow: true });
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; k.box(0.05, 0.14, 0.012, [0.85 + Math.cos(a) * 0.42, 1.75 + Math.sin(a) * 0.42, bz - 0.7], p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    // the sea and a lighthouse in the far row
    k.box(3.2, 0.3, 0.03, [0, 1.02, bz - 0.68], p.blue, { ground: false, shade: 0 });
    for (let i = 0; i < 6; i++) k.box(0.22, 0.018, 0.035, [-1.3 + i * 0.5, 0.98 + (i % 2) * 0.1, bz - 0.66], p.white, { ground: false });
    k.lathe([[0.1, 0], [0.065, 0.75]], [-0.95, 0.9, bz - 0.62], p.white, { seg: 10 });
    for (let j = 0; j < 3; j++) k.cyl(0.098 - j * 0.012, 0.1 - j * 0.012, 0.08, [-0.95, 0.98 + j * 0.24, bz - 0.62], p.red, { seg: 10 });
    k.cyl(0.05, 0.05, 0.08, [-0.95, 1.69, bz - 0.62], p.bulb, { glow: true, seg: 8 });
    k.cone(0.08, 0.1, [-0.95, 1.78, bz - 0.62], p.red, { seg: 10 });
    // three rows of hill cutouts (overlapping discs on a base board), each on little feet
    const rows = [[bz - 0.5, 0.55, [p.teal, p.green], 0.45], [bz - 0.3, 0.42, [p.green, p.teal], 0.38], [bz - 0.1, 0.3, [p.green, p.yellow], 0.32]];
    rows.forEach(([z, y, cs, r], j) => {
      for (let i = 0; i < 6; i++) { const x = -1.45 + i * 0.58 + (j % 2) * 0.25, rr = r * (0.85 + ((i * 7 + j) % 4) * 0.08); k.cyl(rr, rr, 0.03, [x, y, z], tint(cs[i % 2], i + j * 3), { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false }); }
      k.box(3.2, y, 0.03, [0, y / 2, z], tint(cs[0], j), { ground: false });
      for (const s of [-1, 1]) k.box(0.04, 0.3, 0.2, [s * 1.2, 0.15, z + 0.05], p.wood);
    });
    // a picket fence and flowers on the front row
    for (let i = 0; i < 14; i++) { const x = -1.4 + i * 0.215; k.box(0.05, 0.28, 0.015, [x, 0.44, bz - 0.06], tint(p.white, i)); k.cone(0.035, 0.05, [x, 0.6, bz - 0.06], tint(p.white, i), { seg: 4, rot: [0, Math.PI / 4, 0] }); }
    k.box(3.0, 0.035, 0.02, [0, 0.5, bz - 0.04], p.white);
    for (let i = 0; i < 16; i++) { const x = -1.45 + i * 0.19 + (i % 2) * 0.05; k.cyl(0.004, 0.004, 0.16, [x, 0.4, bz - 0.13], p.green, { seg: 4 }); k.sphere(0.028, [x, 0.49, bz - 0.13], [p.pink, p.yellow, p.white, p.red][i % 4], { seg: 6, scale: [1, 0.6, 1] }); }
    // clouds on sticks
    for (const [x, y, z] of [[-0.35, 1.95, bz - 0.45], [0.35, 2.15, bz - 0.55], [1.25, 1.35, bz - 0.4]]) {
      k.cyl(0.006, 0.006, y, [x, y / 2, z], p.dark, { seg: 4 });
      for (const [dx, dy, r] of [[-0.12, 0, 0.09], [0, 0.04, 0.12], [0.13, 0, 0.08]]) k.cyl(r, r, 0.025, [x + dx, y + dy, z + 0.02], p.white, { rot: [Math.PI / 2, 0, 0], seg: 16, ground: false });
    }
    // ---- the proscenium: carved posts with brass bands, an arched top in trim, a scalloped valance, bulbs
    const az = -1.45, ax = 0.92, ah = 2.2;
    for (const s of [-1, 1]) {
      k.box(0.12, ah, 0.1, [s * ax, ah / 2, az], tint(p.wood, s + 9));
      k.box(0.16, 0.14, 0.14, [s * ax, 0.07, az], p.trim);
      for (const y of [0.55, 1.25, 1.85]) k.box(0.13, 0.035, 0.11, [s * ax, y, az], p.gold);
      k.sphere(0.07, [s * ax, ah + 0.07, az], p.cloth1, { seg: 10 });
      k.cone(0.03, 0.1, [s * ax, ah + 0.18, az], p.gold, { seg: 6 });
      for (let j = 0; j < 7; j++) k.sphere(0.017, [s * ax, 0.35 + j * 0.25, az + 0.06], j % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    }
    k.box(2 * ax + 0.16, 0.1, 0.1, [0, ah, az], p.trim);
    for (let i = 0; i < 9; i++) { const x = -ax + (i + 0.5) * 2 * ax / 9; k.box(2 * ax / 9 * 1.01, 0.2, 0.012, [x, ah - 0.15, az + 0.04], i % 2 ? p.cloth1 : p.cloth2, { ground: false }); k.cyl(ax / 9, ax / 9, 0.012, [x, ah - 0.25, az + 0.04], i % 2 ? p.cloth1 : p.cloth2, { rot: [Math.PI / 2, 0, 0], seg: 12, ground: false }); }
    for (let i = 0; i < 12; i++) k.sphere(0.016, [-ax + 0.08 + i * (2 * ax - 0.16) / 11, ah + 0.065, az + 0.05], i % 3 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    k.cyl(0.13, 0.13, 0.03, [0, ah + 0.16, az], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
    k.cyl(0.09, 0.09, 0.035, [0, ah + 0.16, az + 0.003], p.green, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
    k.sphere(0.035, [0, ah + 0.18, az + 0.025], p.bulb, { glow: true, seg: 8 });
    // brass on the cabinet (grid boards) or brass rings round the stumps
    if (this.L.board === 'stumps') for (const h of this.holes) k.torus(0.112, 0.006, [h.x, BOARD_Y * 0.25, h.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, tseg: 3 });
    else {
      const xs = this.holes.map(h => h.x), zs = this.holes.map(h => h.z);
      const W = Math.max(...xs) - Math.min(...xs) + 0.42, D = Math.max(...zs) - Math.min(...zs) + 0.44;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.06, 0.055, 0.06, [sx * (W / 2 + 0.02), BOARD_Y + 0.012, BOARD_Z + sz * (D / 2 + 0.02)], p.gold, { ground: false });
      for (let i = 0; i < 7; i++) k.sphere(0.008, [-W / 2 + (i + 0.5) * W / 7, BOARD_Y - 0.05, BOARD_Z + D / 2 + 0.014], p.gold, { seg: 4, ground: false });
    }
  }

  _critterGeo(gold) {
    const p = this.pal, body = gold ? p.gold : p.green, tuft = gold ? p.yellow : p.teal;
    const S = (r, w = 12) => new THREE.SphereGeometry(r, w, Math.max(6, w * 0.6 | 0));
    return merged([
      { geom: S(CR, 18), color: body, scale: [1, 1.06, 0.95] },
      { geom: S(0.02, 8), color: tuft, pos: [-0.022, 0.048, -0.01] },
      { geom: S(0.018, 8), color: tuft, pos: [0.02, 0.05, -0.016] },
      { geom: S(0.016, 8), color: tuft, pos: [0.0, 0.035, -0.042] },
      { geom: S(0.038, 12), color: p.cream, pos: [0, -0.014, 0.026], scale: [1, 1, 0.7] },
      { geom: S(0.015, 8), color: p.white, pos: [-0.021, 0.018, 0.044] },
      { geom: S(0.015, 8), color: p.white, pos: [0.021, 0.018, 0.044] },
      { geom: S(0.0085, 8), color: p.dark, pos: [-0.021, 0.019, 0.057] },
      { geom: S(0.0085, 8), color: p.dark, pos: [0.021, 0.019, 0.057] },
      { geom: S(0.009, 6), color: p.pink, pos: [-0.034, 0.0, 0.042] },
      { geom: S(0.009, 6), color: p.pink, pos: [0.034, 0.0, 0.042] },
      { geom: S(0.008, 6), color: p.pink, pos: [0, 0.004, 0.056] },
      { geom: S(0.016, 8), color: body, pos: [-0.037, 0.046, 0] },
      { geom: S(0.016, 8), color: body, pos: [0.037, 0.046, 0] },
      // the tiny lantern hat
      { geom: new THREE.CylinderGeometry(0.017, 0.017, 0.006, 12), color: p.dark, pos: [0.006, 0.058, 0] },
      { geom: new THREE.CylinderGeometry(0.012, 0.012, 0.022, 10), color: gold ? p.bulb2 : p.bulb, pos: [0.006, 0.072, 0], glow: true },
      { geom: new THREE.ConeGeometry(0.018, 0.016, 10), color: p.red, pos: [0.006, 0.091, 0] },
      { geom: new THREE.TorusGeometry(0.006, 0.0018, 4, 10), color: p.metal, pos: [0.006, 0.102, 0] },
    ]);
  }

  makeItem() {
    const p = this.pal, hl = HEAD_D + 0.06;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.015, 0.018, hl, 10), color: p.wood, pos: [0, 0, 0.06 - hl / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.021, 0.021, 0.11, 10), color: p.cloth2, pos: [0, 0, 0.0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.023, 10, 8), color: p.trim, pos: [0, 0, 0.065] },
      { geom: new THREE.CylinderGeometry(HEAD_R, HEAD_R, HEAD_L - 0.03, 18), color: p.red, pos: [0, 0, -HEAD_D] },
      { geom: new THREE.SphereGeometry(HEAD_R, 18, 10), color: p.cream, pos: [0, (HEAD_L - 0.03) / 2, -HEAD_D], scale: [1, 0.3, 1] },
      { geom: new THREE.SphereGeometry(HEAD_R, 18, 10), color: p.cream, pos: [0, -(HEAD_L - 0.03) / 2, -HEAD_D], scale: [1, 0.3, 1] },
      // round six: stitched seams round the soft head, a painted star either side, a brass collar and a wrist loop
      ...[-1, 1].map(s => ({ geom: new THREE.TorusGeometry(HEAD_R * 1.01, 0.0035, 4, 22), color: p.cream, pos: [0, s * (HEAD_L / 2 - 0.022), -HEAD_D], rot: [Math.PI / 2, 0, 0] })),
      ...[-1, 1].map(s => ({ geom: new THREE.CircleGeometry(0.022, 5), color: p.yellow, pos: [0, 0, -HEAD_D + s * (HEAD_R + 0.001)], rot: [0, s > 0 ? 0 : Math.PI, 0] })),
      { geom: new THREE.CylinderGeometry(0.02, 0.02, 0.012, 12), color: p.gold, pos: [0, 0, -0.06], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.03, 0.004, 4, 14), color: p.cloth1, pos: [0, -0.028, 0.08], rot: [0, Math.PI / 2, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, STAND - 0.1], [
      { type: 'capsule', r: 0.02, hh: hl / 2, pos: new V3(0, 0, 0.06 - hl / 2), quat: rx(Math.PI / 2) },
      { type: 'cyl', r: HEAD_R, hh: HEAD_L / 2, pos: new V3(0, 0, -HEAD_D) },
    ], { mat: 'rubber', mass: 0.35 });
    this.tool = this.item(t, { kind: 'mallet', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.1 });
    return this.tool;
  }
  restQuat() { return this.kit.quatWorld([Math.PI / 2, 0, 0]); }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.07; return v; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.next = 0; this.bonks = 0; this.misses = 0; this.raw = 0; this.awarded = 0;
    this.golds = 0; this.ended = false; this.lastSwing = -9; this.prevHead = null; this.heldSince = -1;
    for (const c of this.critters) { c.pop = null; c.state = 'down'; c.y = DOWN_Y; c.squash = 0; c.thing.mesh.geometry = this.geoNormal; this._put(c, true); }
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    this.detail = '';
  }
  get roundTime() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }

  // ------------------------------------------------------------------ per frame: the round clock and the pops
  tick(dt) {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.15) this.toTray(tool);
    if (this.state !== 'play') return;
    if (this.t0 < 0) {
      if (tool.state !== 'held') { this._peek(); return; }
      this.t0 = this.turnTime;
      this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.2, BOARD_Z]) });
      this.game.fx?.say?.('Go!', this.kit.toWorld([0, 1.25, BOARD_Z]));
      this._unpeek();
    }
    const rt = this.roundTime;
    this.bar.scale.x = Math.max(0.001, 1 - rt / ROUND);
    if (rt > ROUND - 5) this.barMat.color.set(Math.floor(rt * 4) % 2 ? this.pal.red : this.pal.bulb);
    if (rt < ROUND) {
      while (this.next < this.pops.length && this.pops[this.next].t <= rt) {
        const pop = this.pops[this.next++], c = this.critters[pop.hole];
        c.pop = pop; c.state = 'rise'; c.at = rt; c.squash = 0;
        c.thing.mesh.geometry = pop.gold ? this.geoGold : this.geoNormal;
        if (pop.gold) this.game.audio?.play('ding', { pos: this.kit.toWorld([c.x, BOARD_Y, c.z]) });
      }
      for (const c of this.critters) if (c.state === 'up' && rt >= c.pop.t + c.pop.up) { c.state = 'duck'; c.at = rt; }
    } else if (!this.ended) {
      this.ended = true;
      for (const c of this.critters) if (c.state === 'rise' || c.state === 'up') { c.state = 'duck'; c.at = rt; }
      this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.2, BOARD_Z]) });
      this.later(0.6, () => {
        this.game.fx?.say?.(`${this.bonks} of ${this.pops.length} bonked!`, this.kit.toWorld([0, 1.3, BOARD_Z]));
        this.clear();
      });
    }
  }
  // between turns and before the round: the middle critter peeks out to say hello (not bonkable)
  idleTick() { this._peek(); }
  _peek() { const c = this.critters[this.L.peek]; if (c.state === 'down' || c.state === 'peek') { c.state = 'peek'; } }
  _unpeek() { const c = this.critters[this.L.peek]; if (c.state === 'peek') { c.state = 'duck'; c.at = 0; c.pop = null; } }

  // ------------------------------------------------------------------ physics rate: critter motion, bonks and misses
  _put(c, now = false) {
    const p = new V3(c.x, c.y, c.z).applyMatrix4(this.root.matrixWorld);
    if (now) { c.thing.body.setTranslation(p, true); c.thing.obj.position.copy(p); c.thing.obj.quaternion.copy(c.q); c.thing.body.setRotation(c.q, true); }
    else { c.thing.body.wakeUp(); c.thing.body.setNextKinematicTranslation(p); }   // (a resting kinematic body falls asleep)
    const s = c.squash;
    c.thing.mesh.scale.set(1 + 0.25 * s, 1 - 0.45 * s, 1 + 0.25 * s);
  }
  headLocal(out = new V3()) {
    const b = this.tool.body, t = b.translation(), r = b.rotation();
    return out.set(0, 0, -HEAD_D).applyQuaternion(new Q(r.x, r.y, r.z, r.w)).add(new V3(t.x, t.y, t.z)).applyMatrix4(this.inv);
  }
  // head velocity (booth-local) from the hand's pose this frame and last (steadier than the held body's per-step motion)
  headVel(out = new V3()) {
    const it = this.tool;
    const a = new V3(0, 0, -HEAD_D).applyQuaternion(it.to.q).add(it.to.p);
    const b = new V3(0, 0, -HEAD_D).applyQuaternion(it.from.q).add(it.from.p);
    return out.copy(a.sub(b)).multiplyScalar(1 / it.fdt).applyQuaternion(this.invQ);
  }

  _step(dt) {
    const rt = this.state === 'play' ? this.roundTime : -1;
    const now = this.game.phys.time;
    // critters
    for (const c of this.critters) {
      let y = c.y;
      if (c.state === 'rise') { y = Math.min(UP_Y, y + (UP_Y - DOWN_Y) / RISE * dt); if (y >= UP_Y) c.state = 'up'; }
      else if (c.state === 'duck' || c.state === 'bonked') {
        if (c.state === 'bonked') c.squash = Math.max(0, c.squash - dt * 3);
        if (c.state === 'duck' || now - c.bonkAt > 0.18) { y = Math.max(DOWN_Y, y - (UP_Y - DOWN_Y) / DUCK * dt); if (y <= DOWN_Y) { c.state = 'down'; c.squash = 0; c.pop = null; } }
      } else if (c.state === 'peek') { y = DOWN_Y + (UP_Y - DOWN_Y) * (0.45 + 0.08 * Math.sin(now * 2.2)); }
      if (y !== c.y || c.squash > 0 || c.state === 'peek') { c.y = y; this._put(c); }
    }
    // the mallet
    if (this.tool.state !== 'held') { this.prevHead = null; this.heldSince = -1; return; }
    if (this.heldSince < 0) this.heldSince = now;
    const cur = this.headLocal(), prev = this.prevHead;
    this.prevHead = cur;
    if (!prev || rt < 0 || rt >= ROUND || now - this.heldSince < 0.15) return;
    const seg = cur.clone().sub(prev), L2 = Math.max(1e-9, seg.lengthSq());
    for (const c of this.critters) {
      if (!c.pop || (c.state !== 'rise' && c.state !== 'up' && c.state !== 'duck') || c.y < BOARD_Y - 0.01) continue;
      const C = new V3(c.x, c.y, c.z);
      const u = clamp(C.clone().sub(prev).dot(seg) / L2, 0, 1);
      const P = prev.clone().addScaledVector(seg, u);
      if (P.distanceTo(C) > HEAD_R + CR * 0.9) continue;
      const v = this.headVel(), toward = C.clone().sub(P).normalize().dot(v);
      if (v.length() < 0.9 || toward < 0.5) continue;
      this._bonk(c, rt, v.length());
      this.lastSwing = now;
      return;
    }
    // a swing into an empty part of the board
    const plane = BOARD_Y + HEAD_R;
    if (prev.y > plane && cur.y <= plane && now - this.lastSwing > 0.25) {
      const v = this.headVel();
      if (v.y < -1.0 && this.holes.some(h => Math.hypot(cur.x - h.x, cur.z - h.z) < 0.14)) {
        this.lastSwing = now;
        this.misses++;
        const wp = this.kit.toWorld([cur.x, BOARD_Y + 0.01, cur.z]);
        this.game.audio?.play('thunk', { pos: wp, strength: 0.4 });
        this.game.fx?.burst?.('dust', wp, this.pal.green);
        this.tool.hand?.pulse(0.3, 30);
      }
    }
  }

  _bonk(c, rt, speed) {
    const pop = c.pop, react = rt - pop.t;
    c.state = 'bonked'; c.bonkAt = this.game.phys.time; c.squash = 1;
    this.bonks++; if (pop.gold) this.golds++;
    const quick = clamp((QUICK[1] - react) / (QUICK[1] - QUICK[0]), 0, 1);
    const wp = this.kit.toWorld([c.x, c.y + 0.08, c.z]);
    this.log.push({ ev: 'bonk', hole: c.i, react: +react.toFixed(2), speed: +speed.toFixed(2), gold: pop.gold, t: this.turnTime });
    if (pop.gold) {
      this.makeAce(wp);
      this.game.fx?.burst?.('confetti', wp, this.pal.gold);
    } else {
      this.raw += BONK_PTS + quick;
      const total = Math.min(99, Math.round(99 * this.raw / this.rawAll));
      if (total > this.awarded) { this.award(total - this.awarded, quick > 0.6 ? 'quick!' : '', wp); this.awarded = total; }
    }
    this.game.audio?.play(pop.gold ? 'ding' : 'squeak', { pos: wp, strength: clamp(speed / 3, 0.4, 1) });
    this.game.audio?.play('boing', { pos: wp, strength: 0.4 });
    this.game.fx?.burst?.('sparkle', wp, pop.gold ? this.pal.gold : this.pal.bulb);
    this.tool.hand?.pulse(pop.gold ? 0.9 : 0.6, pop.gold ? 90 : 45);
    this.detail = `${this.bonks} of ${this.pops.length} bonked${this.golds ? ', golden critter!' : ''}`;
  }

  afterThrow(item) { if (item === this.tool) this.toTray(item); }
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return this.holes.map(h => this.kit.toWorld([h.x, BOARD_Y + 0.05, h.z])); }

  // ------------------------------------------------------------------ a scripted player
  // Picks up the mallet (that starts the round), hovers it over the board, and after a reaction time moves over the
  // oldest critter it has seen and chops down on it, aiming with a skill-sized error.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const side = this.side === -1 ? 'left' : 'right';
    const g = gaussOf(rnd);
    const P = { react: bySkill(skill, BOT.react), reactSd: bySkill(skill, BOT.reactSd), speed: bySkill(skill, BOT.speed), aim: bySkill(skill, BOT.aim), strike: bySkill(skill, BOT.strike), lapse: clamp(bySkill(skill, BOT.lapse), 0, 1) };
    const pitch = -0.75;                                    // mallet tipped down toward the board
    const qL = rx(pitch), headOff = new V3(0, 0, -HEAD_D).applyQuaternion(qL);
    const handFor = H => this.kit.toWorld(H.clone().sub(headOff));
    const hover = BOARD_Y + 0.17;
    await d.grab(side, this.tool, this.kit.toWorld([0.1, 1.15, STAND - 0.15]));
    const cx = this.holes.reduce((s, h) => s + h.x, 0) / this.holes.length, cz = this.holes.reduce((s, h) => s + h.z, 0) / this.holes.length;
    let head = new V3(cx, hover, cz + 0.05);
    await d.move(side, handFor(head), 0.35, this.rootQ.clone().multiply(qL));
    const seen = new Map();          // pop -> time the bot notices it (or Infinity when it lapses)
    let task = null, aim = null, phase = 'hover', strikeFrom = 0;
    await d.custom(side, (h, t, dt) => {
      if (!alive()) return true;
      const rt = this.roundTime;
      if (rt >= ROUND + 0.2) return true;
      for (const c of this.critters) if (c.pop && !seen.has(c.pop)) seen.set(c.pop, rnd() < P.lapse ? Infinity : c.pop.t + Math.max(0.15, P.react + P.reactSd * g()));
      const live = c => c.pop && (c.state === 'rise' || c.state === 'up');
      if (task && (!live(task) || task.pop !== aim.pop)) { task = null; if (phase === 'move') phase = 'hover'; }
      if (!task && phase !== 'strike') {
        const cand = this.critters.filter(c => live(c) && seen.get(c.pop) <= rt).sort((a, b) => a.pop.t - b.pop.t)[0];
        if (cand) { task = cand; aim = { pop: cand.pop, x: cand.x + P.aim * g(), z: cand.z + P.aim * g() }; phase = 'move'; }
      }
      const want = new V3();
      if (phase === 'move' && task) {
        want.set(aim.x, hover, aim.z);
        const step = P.speed * dt, dv = want.clone().sub(head);
        if (dv.length() <= step) { head.copy(want); phase = 'strike'; strikeFrom = head.y; }
        else head.addScaledVector(dv.normalize(), step);
      } else if (phase === 'strike') {
        head.y -= P.strike * dt;
        if (head.y <= BOARD_Y + 0.035) { phase = 'lift'; task = null; }
      } else if (phase === 'lift') {
        head.y += 1.6 * dt;
        if (head.y >= hover) { head.y = hover; phase = 'hover'; }
      } else {
        // drift back toward the middle while waiting
        want.set(cx, hover, cz + 0.02);
        const dv = want.clone().sub(head), step = P.speed * 0.3 * dt;
        if (dv.length() > step) head.addScaledVector(dv.normalize(), step);
      }
      h.pos.copy(handFor(head)); h.quat.copy(this.rootQ).multiply(qL);
      h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return false;
    });
  }
}

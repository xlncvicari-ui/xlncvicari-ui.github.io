// CLOCKWORK BIRDS: four little brass songbirds with wind-up keys in their tails, and brass perches standing out in a
// Saturn Gardens lawn. Pick a bird up (grip or trigger): it sits in your hand with its beak along your controller. With
// your other hand take the key at its tail and twist your wrist like a ratchet wrench: every quarter turn clicks (a tick
// and a buzz), twisting back just slips. More turns, longer flight (up to four turns). Point the beak where you want it
// to go, a little up or down, and open your hand: the bird whirrs off along the beak's line for as long as its spring
// runs, flapping, then spreads its wings and glides down. Land it on a perch. You don't throw it: how hard your hand
// moves doesn't matter, only the turns you wound and the way the beak points when you let go. Let go of a bird with no
// turns wound and it just hops back to the tray ("Wind the key first!").
// Real-life trick (wind-up toys, and paper planes too): count the clicks, every time. The spring gives the same flight
// for the same turns, so a good player learns "eight clicks reaches the far perch" and only fine-tunes the angle: a
// touch more nose-up lands it further. Change both at once and you never learn which one was wrong.
// Here: powered flight 1.5 m/s along the beak (pitch held between -20 and +34 degrees) for 0.16 s a click, then a glide
// of 1.25 m/s forward and 0.75 m/s down (a gentle bob while the wings beat). Nothing random: the same turns and the
// same aim always fly the same path. A bird lands on a perch when it comes down onto the pad's top within its rim; one
// that flies into a pad from the side, a post, the tree, the rail or the counter tumbles down.
// Points: a bird on a perch scores the perch's value (one stud 12, two 18, three 24). ACE: a bird on the gold perch.
// Layouts: Garden Perches (posts spread across a lawn at rising distances, gold at the back), Brass Tree (one brass tree
// with pads on its branches at different heights and the gold one on its crown: climb with turns and nose-up, then glide
// down onto it), Over the Canal (a stone balustrade first, then striped mooring poles out in a canal: clear the rail).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth, FOUL_REACH, GRAB_R } from './base.js';
import { column, palazzo, lantern, cypress, urn, counterTrim, saturn, tint, stone, C as Col } from './titandeco.js';

const W = 3.2, D = 5.0, FLOOR = 0.1;
const V = 1.5, CLICK = 0.16, MAXC = 16, GF = 1.25, GD = 0.75, BOB = 0.09, FLAP = 22;   // flight (m/s, s, clicks)
const PMIN = -0.35, PMAX = 0.6, CEIL = 2.55, FOOT = 0.03, BR = 0.015;               // pitch limits (rad), body
const HALF = Math.PI / 2, KEY_OFF = new V3(0, 0.01, 0.085), KEY_R = 0.075;
const OFF = new V3(0, -0.01, -0.045);   // where a held bird sits in the hand (the default hold point)
const P = (x, z, y, r, v, post = 0.018) => ({ x, z, y, r, v, post });
const LAYOUTS = [
  { name: 'Garden Perches', perches: [P(-0.75, -1.6, 1.0, 0.13, 12), P(0.7, -2.1, 1.2, 0.09, 18), P(-0.45, -2.9, 1.35, 0.085, 24), P(0.55, -3.5, 1.1, 0.085, 24), P(-0.05, -4.3, 1.5, 0.04, 0)] },
  { name: 'Brass Tree', tree: { x: 0, z: -3.0, h: 2.38, r: 0.07 },
    perches: [P(-0.5, -2.75, 0.95, 0.12, 12, 0), P(0.52, -3.1, 1.3, 0.085, 18, 0), P(-0.45, -3.2, 1.7, 0.08, 24, 0), P(0.4, -2.75, 2.05, 0.075, 24, 0), P(0, -3.0, 2.42, 0.035, 0, 0)] },
  { name: 'Over the Canal', canal: -1.65, rail: { z0: -1.58, z1: -1.42, y: 1.05 },
    perches: [P(-0.6, -2.3, 0.98, 0.13, 12, 0.045), P(0.55, -2.8, 1.15, 0.08, 18, 0.045), P(-0.2, -3.5, 1.0, 0.08, 24, 0.045), P(0.65, -4.0, 1.3, 0.075, 24, 0.045), P(-0.6, -4.4, 1.55, 0.04, 0, 0.045)] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = t => t * t * (3 - 2 * t);
// scripted players: aim error (rad), chance of winding one click off and two off, twist speed (s a stroke),
// how much they go for the big perches (greed), gold tries per turn, and the chance they take each one
const BOT = { yaw: [0.036, 0.022, 0.012], pitch: [0.036, 0.022, 0.016], miss1: [0.22, 0.12, 0.04], miss2: [0.06, 0.02, 0], stroke: [0.45, 0.34, 0.27],
  greed: [-0.8, 0.1, 2.5], goldN: [0.6, 1.2, 1], goldP: [0.15, 0.33, 1] };

export default class ClockBirds extends Booth {
  static info = {
    id: 'clockbirds', name: 'Clockwork Birds', icon: 'bird',
    how: 'Hold a bird, twist its key with your other hand (more turns, longer flight), aim the beak and let go: land on a perch!',
    ace: 'A bird on the gold perch',
    tip: 'Count the clicks as you wind: the same turns always fly the same distance.',
    items: 4, shell: { w: W, d: D }, settleMax: 15, wrap: 1.0,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.rootQ = this.kit.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.wind = [null, null]; this.plans = new Map();
    L.perches.forEach((pe, i) => { pe.i = i; });
    // what a flying bird can bump into (booth-local boxes [x0, x1, y0, y1, z0, z1] and upright cylinders)
    this.boxes = [[-W / 2, W / 2, 0, 0.95, -0.85, -0.45]];
    this.cyls = [];
    const lawn = new THREE.Color(p.green).multiplyScalar(0.72);
    k.box(W - 0.02, 0.004, (L.canal ? -L.canal : D) - 0.86, [0, FLOOR + 0.002, (-0.86 + (L.canal ?? -D)) / 2], lawn, { ground: false, shade: 0 });
    if (L.canal) {
      const water = this.game.theme.water ?? p.accent;
      k.box(W - 0.02, 0.02, D + L.canal, [0, FLOOR + 0.01, (L.canal - D) / 2], water, { ground: false, shade: 0 });
      // the balustrade: a stone rail on round balusters
      const R = L.rail, zc = (R.z0 + R.z1) / 2;
      this.boxes.push([-W / 2, W / 2, 0, R.y, R.z0, R.z1]);
      k.box(W - 0.06, 0.07, R.z1 - R.z0 + 0.02, [0, R.y - 0.035, zc], p.wall, { collide: true, mat: 'wood' });
      k.box(W - 0.06, 0.1, R.z1 - R.z0 + 0.04, [0, FLOOR + 0.05, zc], p.wall, { collide: true, mat: 'wood' });
      for (let x = -W / 2 + 0.12; x < W / 2 - 0.08; x += 0.16) k.lathe([[0.035, 0], [0.045, 0.12], [0.025, 0.35], [0.05, 0.62], [0.03, R.y - 0.2 - FLOOR]], [x, FLOOR + 0.1, zc], p.cream, { seg: 10 });
    } else {
      // flower beds and little clipped cones along the lawn's edges
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
        const z = -1.3 - i * 1.0;
        k.cone(0.12, 0.42, [s * (W / 2 - 0.22), FLOOR + 0.21, z], new THREE.Color(p.green).multiplyScalar(0.6), { seg: 10 });
        k.sphere(0.05, [s * (W / 2 - 0.4), FLOOR + 0.04, z - 0.45], i % 2 ? p.pink : p.cloth2, { seg: 8 });
      }
    }
    if (L.tree) {
      const T = L.tree;
      this.cyls.push({ x: T.x, z: T.z, r: T.r, h: T.h - 0.02 });
      k.lathe([[0.16, 0], [0.11, 0.08], [T.r, 0.3], [T.r * 0.8, T.h - FLOOR - 0.05], [0.03, T.h - FLOOR - 0.02]], [T.x, FLOOR, T.z], p.metal, { seg: 14, collide: true, mat: 'metal' });
      for (const pe of L.perches) {
        if (Math.hypot(pe.x - T.x, pe.z - T.z) < 0.05) continue;
        const a = new V3(T.x, pe.y - 0.28, T.z), b = new V3(pe.x, pe.y - 0.02, pe.z), dir = b.clone().sub(a), len = dir.length();
        k.cyl(0.012, 0.02, len, a.clone().add(b).multiplyScalar(0.5).toArray(), p.metal, { seg: 7, rot: new Q().setFromUnitVectors(new V3(0, 1, 0), dir.normalize()) });
        k.sphere(0.07, [pe.x * 0.55 + T.x * 0.45, pe.y - 0.12, pe.z * 0.55 + T.z * 0.45], new THREE.Color(p.teal).multiplyScalar(0.8), { seg: 8 });
      }
    }
    // the perches: a pad on a post (or a branch, or a striped mooring pole); studs show the value, gold for the ACE
    for (const pe of L.perches) {
      const gold = !pe.v, top = pe.y;
      if (pe.post) {
        const h = top - 0.02 - FLOOR;
        if (L.canal) { for (let j = 0; j < 6; j++) k.cyl(pe.post, pe.post, h / 6, [pe.x, FLOOR + h * (j + 0.5) / 6, pe.z], j % 2 ? p.cloth1 : p.cream, { seg: 10 }); }
        else k.cyl(pe.post, pe.post * 1.3, h, [pe.x, FLOOR + h / 2, pe.z], p.metal, { seg: 8 });
        k.colCyl(pe.post, h, [pe.x, FLOOR + h / 2, pe.z], null, 'metal');
        if (!L.canal) k.cyl(0.06, 0.07, 0.03, [pe.x, FLOOR + 0.015, pe.z], p.metal, { seg: 10 });
      }
      k.cyl(pe.r, pe.r * 0.8, 0.02, [pe.x, top - 0.01, pe.z], gold ? p.gold : p.cream, { seg: 18, collide: true, mat: 'wood' });
      k.torus(pe.r, 0.006, [pe.x, top, pe.z], gold ? p.gold : p.metal, { rot: [Math.PI / 2, 0, 0], seg: 20 });
      if (gold) k.sphere(0.018, [pe.x, top + 0.012, pe.z - pe.r * 0.5], p.bulb, { glow: true, seg: 8 });
      else for (let j = 0, n = pe.v / 6 - 1; j < n; j++) k.sphere(0.011, [pe.x + (j - (n - 1) / 2) * 0.03, top + 0.004, pe.z + pe.r * 0.65], p.cloth1, { seg: 6 });
    }
    // a brass birdcage arch over the tray (the birds' home)
    for (const sx of [-1, 1]) k.cyl(0.02, 0.025, 1.9, [sx * 1.2, 0.95, -0.95], p.post, { seg: 8 });
    k.torus(1.2, 0.02, [0, 1.9, -0.95], p.metal, { arc: Math.PI, seg: 24 });
    this.onStep(dt => { for (const it of this.items) if (it.fl && it.state === 'flying') this._fly(it, dt); });
    this.decor();
  }

  // ---- round six: an aviary garden. The birdcage arch stands on fluted columns with a gilt outer ring, little brass
  // songbirds perched along it, a flowering garland and a hanging cage lantern at its crown; the counter gets gilt
  // scrolls; the perches gilt collars and flower rings at their feet; the lawn low hedges and urns along its edges; and
  // behind the back wall a villa front with cypresses closes the garden.
  decor() {
    const k = this.kit, p = this.pal, L = this.L, st = stone(p), brass = Col(p.metal).lerp(Col(p.gold), 0.25);
    // the arch
    for (const sx of [-1, 1]) column(k, p, sx * 1.2, -0.95, 0, 1.9, 0.045, sx + 2);
    k.torus(1.27, 0.012, [0, 1.9, -0.95], p.gold, { arc: Math.PI, seg: 30, tseg: 4, ground: false });
    for (let i = 1; i < 20; i++) {
      const a = i / 20 * Math.PI, x = Math.cos(a) * 1.235, y = 1.9 + Math.sin(a) * 1.235;
      k.sphere(0.03 + 0.01 * ((i * 0.37) % 1), [x, y, -0.95], tint(Col(p.green).multiplyScalar(0.7), i, 0.16), { seg: 6, ground: false });
      if (i % 3 === 0) k.sphere(0.018, [x * 0.97, y - 0.03, -0.93], i % 2 ? p.pink : p.cream, { seg: 6, ground: false });
    }
    // brass songbirds sitting on the arch (static, so they never get confused with the real ones: no keys, darker)
    for (const a of [0.55, 2.6]) {
      const x = Math.cos(a) * 1.25, y = 1.9 + Math.sin(a) * 1.25 + 0.04, c = Col(p.metal).multiplyScalar(0.8);
      k.sphere(0.03, [x, y, -0.95], c, { seg: 10, scale: [1.4, 0.9, 1], ground: false });
      k.sphere(0.02, [x + (a < 1.5 ? 0.035 : -0.035), y + 0.02, -0.95], c, { seg: 8, ground: false });
      k.box(0.04, 0.004, 0.03, [x + (a < 1.5 ? -0.05 : 0.05), y + 0.01, -0.95], c, { rot: [0, 0, a < 1.5 ? 0.4 : -0.4], ground: false });
    }
    // the hanging cage lantern at the crown
    k.cyl(0.003, 0.003, 0.25, [0, 2.98, -0.95], p.gold, { seg: 4, ground: false });
    k.cyl(0.11, 0.11, 0.015, [0, 2.6, -0.95], p.gold, { seg: 16, ground: false });
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; k.box(0.004, 0.2, 0.004, [Math.cos(a) * 0.1, 2.7, -0.95 + Math.sin(a) * 0.1], p.gold, { ground: false }); }
    k.sphere(0.105, [0, 2.8, -0.95], p.gold, { seg: 14, scale: [1, 0.5, 1], ground: false });
    k.sphere(0.045, [0, 2.68, -0.95], p.bulb, { seg: 10, glow: true });
    k.sphere(0.02, [0, 2.87, -0.95], p.gold, { seg: 8, ground: false });
    // the counter's gilt scrolls
    counterTrim(k, p, -W / 2 + 0.1, W / 2 - 0.1, -0.45, 0.8);
    // the perches: a gilt collar under every pad, a ring of flowers at each post's foot
    for (const pe of L.perches) {
      k.torus(pe.r * 0.8 + 0.004, 0.005, [pe.x, pe.y - 0.022, pe.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, tseg: 4, ground: false });
      if (pe.post && !L.canal) for (let j = 0; j < 7; j++) { const a = j * 0.9; k.sphere(0.025, [pe.x + Math.cos(a) * 0.12, FLOOR + 0.02, pe.z + Math.sin(a) * 0.12], j % 3 ? Col(p.green).multiplyScalar(0.75) : (j % 2 ? p.pink : p.cream), { seg: 6, ground: false }); }
      if (pe.post && L.canal) k.sphere(0.03, [pe.x, FLOOR + 0.03, pe.z], p.gold, { seg: 8, scale: [1.6, 0.4, 1.6], ground: false });
    }
    // the lawn's edges: low hedges and urns (outside the birds' lines, under their flight)
    for (const s of [-1, 1]) {
      if (!L.canal) for (let j = 0; j < 7; j++) { const z0 = -0.9 - j * 0.56; if (z0 - 0.56 < -D + 0.05) break; k.box(0.14, 0.26 + 0.03 * ((j * 0.37) % 1), 0.55, [s * (W / 2 - 0.12), FLOOR + 0.13, z0 - 0.28], tint(Col(p.green).multiplyScalar(0.68), j + s, 0.14), { shade: 0.15 }); }
      for (const z of L.canal ? [-1.1] : [-1.1, -4.75]) urn(k, p, s * (W / 2 - 0.2), FLOOR, z, 0.75, null, s + (z < -2 ? 5 : 1));
    }
    // behind the back wall: a villa front with cypresses
    palazzo(k, p, { w: 3.0, z: -D - 0.12, h: 2.7, arches: 5, windows: 4, seed: 81 });
    saturn(k, p, [0, 2.45, -D - 0.08], 0.12);
    for (const s of [-1, 1]) { cypress(k, p, s * 1.35, -D - 0.45, 2.6, s + 3); cypress(k, p, s * 0.9, -D - 0.55, 2.2, s + 8); }
  }

  // ------------------------------------------------------------------ the birds
  makeItem(i) {
    const p = this.pal, brass = new THREE.Color(p.metal).lerp(new THREE.Color(p.gold), 0.25).getHex();
    const body = new THREE.SphereGeometry(0.03, 14, 10);
    const g = merged([
      { geom: body, color: brass, scale: [1, 0.9, 1.45] },
      { geom: new THREE.SphereGeometry(0.02, 12, 8), color: brass, pos: [0, 0.022, -0.036] },
      { geom: new THREE.ConeGeometry(0.0065, 0.024, 8), color: p.dark, pos: [0, 0.019, -0.062], rot: [-Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.004, 6, 4), color: p.dark, pos: [0.012, 0.027, -0.046] },
      { geom: new THREE.SphereGeometry(0.004, 6, 4), color: p.dark, pos: [-0.012, 0.027, -0.046] },
      { geom: new THREE.BoxGeometry(0.036, 0.004, 0.04), color: p.metal, pos: [0, 0.012, 0.052], rot: [0.35, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.003, 0.003, 0.028, 5), color: p.dark, pos: [0.01, -0.035, 0] },
      { geom: new THREE.CylinderGeometry(0.003, 0.003, 0.028, 5), color: p.dark, pos: [-0.01, -0.035, 0] },
      // round six: a gilt collar, a breast plate of scales, a crest, a fanned tail, gem eyes and little feet
      { geom: new THREE.TorusGeometry(0.019, 0.003, 4, 14), color: p.gold, pos: [0, 0.012, -0.026], rot: [Math.PI / 2 - 0.5, 0, 0] },
      ...[0, 1, 2].flatMap(r => [-1, 0, 1].map(c => ({ geom: new THREE.SphereGeometry(0.006, 6, 4), color: (r + c) % 2 ? p.gold : brass, pos: [c * 0.01, -0.006 - r * 0.009, -0.038 + r * 0.004], scale: [1, 0.7, 0.5] }))),
      ...[-0.25, 0, 0.25].map(a => ({ geom: new THREE.ConeGeometry(0.004, 0.022, 5), color: p.gold, pos: [Math.sin(a) * 0.01, 0.048, -0.03], rot: [0.5, 0, -a] })),
      ...[-0.45, -0.15, 0.15, 0.45].map(a => ({ geom: new THREE.BoxGeometry(0.01, 0.003, 0.05), color: a < 0 ? brass : p.gold, pos: [Math.sin(a) * 0.022, 0.018, 0.07], rot: [0.3, a, 0] })),
      ...[-1, 1].map(s => ({ geom: new THREE.SphereGeometry(0.0045, 6, 4), color: p.red, pos: [s * 0.0125, 0.027, -0.047] })),
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.008, 0.002, 0.014), color: p.dark, pos: [s * 0.01, -0.049, -0.004] })),
    ]);
    const t = this.kit.thing(g, this.game.material(0, 'vertex'), [0, 1, 0], { type: 'ball', r: 0.035 }, { mat: 'metal', mass: 0.12, ccd: true });
    const wc = [p.cloth1, p.accent, p.teal, p.purple][i % 4];
    // wings in two layers of feathers: the coloured covert and a brass flight-feather row with gilt tips (round six)
    const wings = new THREE.Mesh(merged([-1, 1].flatMap(s => [
      { geom: new THREE.BoxGeometry(0.062, 0.004, 0.034), color: wc, pos: [s * 0.043, 0.012, 0.004], rot: [0, 0, s * 0.32] },
      ...[0, 1, 2, 3].map(j => ({ geom: new THREE.BoxGeometry(0.014, 0.003, 0.03 + j * 0.006), color: j === 3 ? p.gold : brass, pos: [s * (0.022 + j * 0.016), 0.01 + j * 0.005 * 0.32 * 0, 0.018 + j * 0.003], rot: [0, s * -0.12 * j, s * 0.32] })),
    ])), this.game.material(0, 'vertex'));
    const key = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.0032, 0.0032, 0.036, 6), color: p.gold, rot: [Math.PI / 2, 0, 0], pos: [0, 0, -0.01] },
      ...[-1, 1].map(s => ({ geom: new THREE.TorusGeometry(0.009, 0.0028, 5, 12), color: p.gold, pos: [0, s * 0.011, 0.012], rot: [0, Math.PI / 2, 0] })),
    ]), this.game.material(0, 'vertex'));
    key.position.copy(KEY_OFF).setZ(KEY_OFF.z - 0.012);
    t.mesh.add(wings, key);
    const it = this.item(t, { kind: 'bird', radius: 0.04, dropSpeed: 99 });
    Object.assign(it, { wings, key, clicks: 0, wound: 0, fl: null });
    // the base settles a bird only once it has landed (it flies on its own path, not by physics)
    it.settleCheck = dt => {
      if (it.state !== 'flying') return false;
      const f = it.fl;
      if (!f || (f.phase === 'landed' && (f.lt += dt) > 0.3) || (f && f.t > 14)) { it.state = 'done'; return true; }
      return false;
    };
    return it;
  }
  slotPos(i) { return this.tray.localToWorld(new V3((i - 1.5) * 0.105, 1.06, 0)); }
  restQuat() { return this.rootQ.clone(); }
  toTray(it) { it.fl = null; it.clicks = 0; it.wound = 0; super.toTray(it); }
  _keyPos(it) { return KEY_OFF.clone().applyQuaternion(it.quaternion).add(it.position); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.wind = [null, null]; this.perched = 0;
    for (const it of this.items) { it.fl = null; it.clicks = 0; it.wound = 0; }
    this.detail = '';
  }

  // ------------------------------------------------------------------ hands: hold a bird, wind its key with the other hand
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }
  _hands(now) {
    const ui = this.game.ui, hands = this.game.input.hands;
    for (const h of hands) {
      if (!h.connected) continue;
      const w = this.wind[h.index];
      if (w) { if (h.up(w.btn) || w.it.state !== 'held' || this.state !== 'play') this.wind[h.index] = null; else this._twist(h, w); continue; }
      if (h.held) { if (h.held.booth === this && h.held.state === 'held' && h.up(h.holdBtn)) this.releaseItem(h.held, h, now); continue; }
      if (this.state !== 'play') continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || (btn === 'trigger' && ui?.wants?.(h))) continue;
      const o = hands[1 - h.index].held, bird = o?.booth === this && o.state === 'held' ? o : null;
      if (bird && this._keyPos(bird).distanceTo(h.holdPoint()) < KEY_R) {
        this.wind[h.index] = { it: bird, btn, ref: this._twistOf(h, bird) };
        h.pulse(0.3, 25);
        this.game.audio?.play('pick', { pos: this._keyPos(bird), strength: 0.4 });
        continue;
      }
      const it = this.nearestItem(h) || this.pointedItem(h);
      if (!it) continue;
      if (it.state !== 'rest' || it.position.distanceTo(h.holdPoint()) <= GRAB_R) it.grab(h, btn); else it.fetch(h, btn);
      this.game.audio?.play('pick', { pos: it.position });
    }
  }
  // how far the key hand is turned about the bird's tail-to-beak axis (clockwise as you look at the key from behind)
  _twistOf(h, bird) { const r = bird.quaternion.clone().invert().multiply(h.quat); return -2 * Math.atan2(r.z, r.w); }
  _twist(h, w) {
    const it = w.it, a = this._twistOf(h, it), d = wrap(a - w.ref);
    w.ref = a;
    if (d <= 0 || it.clicks >= MAXC) return;            // twisting back slips (a ratchet)
    it.wound = Math.min(MAXC * HALF, it.wound + d);
    const c = Math.min(MAXC, Math.floor(it.wound / HALF + 1e-6));
    if (c > it.clicks) {
      it.clicks = c;
      const at = this._keyPos(it);
      this.game.audio?.play(c >= MAXC ? 'creak' : 'tick', { pos: at, strength: 0.5 });
      h.pulse(c % 4 ? 0.3 : 0.55, c % 4 ? 15 : 30);
      it.hand?.pulse(0.15, 12);
      if (c >= MAXC) this.game.fx?.say?.('Fully wound!', at.clone().setY(at.y + 0.15));
    }
  }

  releaseItem(it, h, now) {
    if (it.kind !== 'bird' || this.state !== 'play') { it.fl = null; return super.releaseItem(it, h, now); }
    if (this.player && h?.side) this.player.handSeen = h.side;
    for (const hh of this.game.input.hands) if (this.wind[hh.index]?.it === it) this.wind[hh.index] = null;
    const p = new V3(), q = new Q(); it._target(h, p, q);
    if (!it.clicks || this.kit.toLocal(p).z < this.line - FOUL_REACH) {
      h.held = null; h.holdBtn = null; it.hand = null;
      const foul = !!it.clicks;
      if (foul) { this.fouls++; this.log.push({ ev: 'foul', t: this.turnTime }); }
      this.toTray(it);
      this.game.fx?.say?.(foul ? 'Step back behind your line!' : 'Wind the key first!', p);
      this.game.audio?.play('nope');
      return;
    }
    it.release(now, 'off', null);
    const dir = new V3(0, 0, -1).applyQuaternion(q).applyQuaternion(this.invQ);
    let hl = Math.hypot(dir.x, dir.z); const hx = hl > 0.05 ? dir.x / hl : 0, hz = hl > 0.05 ? dir.z / hl : -1;
    this.launch(it, p, new V3(), q);
    it.body.setBodyType(2, true);
    it.fl = this._flight(this.kit.toLocal(p), hx, hz, Math.asin(clamp(dir.y, -1, 1)), it.clicks, it.wound);
    this.game.audio?.play('creak', { pos: p, strength: 0.5 });
    h.pulse(0.25, 30);
  }
  _flight(p, hx, hz, pitch, clicks, wound = clicks * HALF) {
    return { p: p.clone(), hx, hz, pitch: clamp(pitch, PMIN, PMAX), power: clicks * CLICK, wound, t: 0, phase: 'power', lt: 0, perch: null, water: false };
  }

  // ------------------------------------------------------------------ flight (the same code flies the bird and plans the bots' shots)
  _adv(f, dt) {
    if (f.phase === 'landed') return null;
    const prev = f.p.clone();
    f.t += dt;
    let vx, vy, vz;
    if (f.phase === 'power') {
      const c = Math.cos(f.pitch);
      vx = f.hx * V * c; vz = f.hz * V * c; vy = V * Math.sin(f.pitch) + BOB * Math.cos(f.t * FLAP);
      if (f.t >= f.power) f.phase = 'glide';
    } else if (f.phase === 'glide') { vx = f.hx * GF; vz = f.hz * GF; vy = -GD; }
    else { vx = f.hx * 0.3; vz = f.hz * 0.3; vy = -1.6; }
    if (f.p.y > CEIL && vy > 0) vy = 0;
    f.p.x += vx * dt; f.p.y += vy * dt; f.p.z += vz * dt;
    return this._hit(f, prev);
  }
  _hit(f, prev) {
    const p = f.p, L = this.L;
    if (f.phase !== 'fall') {
      if (p.y < prev.y) for (const pe of L.perches) {
        const top = pe.y + FOOT;
        if (prev.y < top || p.y >= top) continue;
        const k = (prev.y - top) / (prev.y - p.y), cx = prev.x + (p.x - prev.x) * k, cz = prev.z + (p.z - prev.z) * k;
        if (Math.hypot(cx - pe.x, cz - pe.z) < pe.r + BR) { p.set(cx, top, cz); f.phase = 'landed'; f.perch = pe; return 'perch'; }
      }
      for (const pe of L.perches) {
        const d = Math.hypot(p.x - pe.x, p.z - pe.z);
        if ((d < pe.r + BR && p.y < pe.y + FOOT - 0.004 && p.y > pe.y - 0.05) || (pe.post && d < pe.post + BR && p.y < pe.y)) return this._bump(f, prev);
      }
      for (const b of this.boxes) if (p.x > b[0] - BR && p.x < b[1] + BR && p.y > b[2] - BR && p.y < b[3] + BR && p.z > b[4] - BR && p.z < b[5] + BR) return this._bump(f, prev);
      for (const c of this.cyls) if (Math.hypot(p.x - c.x, p.z - c.z) < c.r + BR && p.y < c.h) return this._bump(f, prev);
      if (Math.abs(p.x) > W / 2 - 0.06 || p.z < -D + 0.12) return this._bump(f, prev);
    }
    const water = L.canal != null && p.z < L.canal, gy = water ? FLOOR + 0.02 : p.z < -0.85 ? FLOOR : p.z < -0.45 ? 0.95 : 0.06;
    if (p.y <= gy + FOOT) { p.y = gy + FOOT; f.phase = 'landed'; f.water = water; return water ? 'water' : 'ground'; }
    return null;
  }
  _bump(f, prev) { f.p.copy(prev); f.phase = 'fall'; f.hx = -f.hx; f.hz = -f.hz; f.bumped = true; return 'bump'; }

  _fly(it, dt) {
    const f = it.fl, ev = this._adv(f, dt);
    const yaw = Math.atan2(-f.hx, -f.hz) + (f.bumped ? Math.PI : 0);
    const pitch = f.phase === 'power' ? f.pitch : f.phase === 'glide' ? -0.25 : f.phase === 'fall' ? f.t * 5 : 0;
    const wp = this.kit.toWorld(f.p), wq = this.rootQ.clone().multiply(new Q().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')));
    it.body.setNextKinematicTranslation({ x: wp.x, y: wp.y, z: wp.z });
    it.body.setNextKinematicRotation({ x: wq.x, y: wq.y, z: wq.z, w: wq.w });
    if (!ev) return;
    const a = this.game.audio;
    if (ev === 'perch') { a?.play(f.perch.v ? 'ding' : 'bell', { pos: wp }); this.game.fx?.burst?.('sparkle', wp, f.perch.v ? this.pal.bulb : this.pal.gold, 0.5); }
    else if (ev === 'water') { a?.play('splash', { pos: wp, strength: 0.4 }); this.game.fx?.burst?.('splash', wp, null, 0.4); }
    else if (ev === 'bump') a?.play('thunk', { pos: wp, strength: 0.5 });
    else a?.play('thunk', { pos: wp, strength: 0.3 });
    for (const h of this.game.input.hands) h.pulse(ev === 'perch' ? 0.5 : 0.2, ev === 'perch' ? 60 : 25);
  }
  tick() {
    const t = this.game.phys.time;
    for (const it of this.items) {
      const f = it.state === 'flying' ? it.fl : null;
      it.wings.scale.y = f?.phase === 'power' ? Math.sin(t * 40 + it.index) : f?.phase === 'glide' ? 1 : f?.phase === 'fall' ? 0.3 : 0.6;
      it.key.rotation.z = f ? (f.phase === 'power' ? -f.wound * (1 - f.t / Math.max(0.01, f.power)) : 0) : -it.wound;
    }
  }
  idleTick() { this.tick(); }
  busy() { return false; }

  afterThrow(it) {
    const f = it.fl;
    if (!f) return;
    const at = this.kit.toWorld([f.p.x, f.p.y + 0.15, f.p.z]);
    if (f.perch) {
      this.perched++;
      if (!f.perch.v) { this.award(24, 'gold perch', at); this.makeAce(at); }
      else this.award(f.perch.v, 'perched', at);
    } else this.game.fx?.say?.(f.water ? 'Splash!' : f.bumped ? 'Bonk!' : 'Missed the perch', at);
    this.detail = `${this.perched} of ${this.used} birds perched` + (this.ace ? ', gold!' : '');
  }
  aimTargets() { return this.L.perches.map(pe => this.kit.toWorld([pe.x, pe.y, pe.z])); }

  // ------------------------------------------------------------------ a scripted player
  // Where to aim (yaw, pitch) and how many clicks to wind for a perch, from a release point: fly every whole number of
  // clicks over a sweep of pitches with the real flight code and take the click count with the widest band of pitches
  // that lands (the most forgiving shot), aiming at the band's middle.
  _plan(pe, hand) {
    const key = pe.i + ':' + this.line;
    if (this.plans.has(key)) return this.plans.get(key);
    const at = (yaw, pitch) => this.kit.toLocal(hand.clone().add(OFF.clone().applyQuaternion(this._aimQ(yaw, pitch))));
    let best = null;
    for (let n = 1; n <= MAXC; n++) {
      let run = null, wide = null;
      for (let pitch = PMIN; pitch <= PMAX + 1e-6; pitch += 0.01) {
        let s = at(0, pitch), yaw = Math.atan2(-(pe.x - s.x), -(pe.z - s.z));
        s = at(yaw, pitch); yaw = Math.atan2(-(pe.x - s.x), -(pe.z - s.z));
        const f = this._flight(s, -Math.sin(yaw), -Math.cos(yaw), pitch, n);
        for (let i = 0; i < 1800 && f.phase !== 'landed'; i++) this._adv(f, 1 / 120);
        if (f.perch === pe) { if (!run) run = { a: pitch, b: pitch, yaw }; run.b = pitch; if (!wide || run.b - run.a > wide.b - wide.a) wide = { ...run }; }
        else run = null;
      }
      if (wide && (!best || wide.b - wide.a > best.w + 0.015)) best = { n, w: wide.b - wide.a, pitch: (wide.a + wide.b) / 2, yaw: wide.yaw };
    }
    this.plans.set(key, best);
    return best;
  }
  _aimQ(yaw, pitch) { return this.rootQ.clone().multiply(new Q().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))); }

  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd), S = {}; for (const k in BOT) S[k] = bySkill(skill, BOT[k]);
    const R = this.side === -1 ? 'left' : 'right', K = R === 'right' ? 'left' : 'right', sg = this.side || 1;
    const q0 = this.rootQ.clone(), ready = this.kit.toWorld([0.06 * sg, 1.3, this.line - 0.2]);
    const gold = this.L.perches.find(pe => !pe.v), rest = this.L.perches.filter(pe => pe.v);
    let goldTries = 0;
    const pick = () => {
      if (!this.ace && goldTries < Math.floor(S.goldN + rnd() * 0.999) && rnd() < S.goldP) { goldTries++; return gold; }
      const w = rest.map(pe => Math.exp(S.greed * (pe.v - 18) / 6)), sum = w.reduce((a, b) => a + b, 0);
      let u = rnd() * sum; for (let i = 0; i < rest.length; i++) { u -= w[i]; if (u <= 0) return rest[i]; }
      return rest[rest.length - 1];
    };
    while (alive() && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) { await d.wait(R, 0.1); continue; }
      await d.move(R, d.hand(R).pos.clone(), 0.05, q0);
      await d.grab(R, it, ready);
      const hb = d.hand(R);
      if (hb.held !== it) { await d.set(R, 'grip', 0); continue; }
      const tg = pick(), plan = this._plan(tg, ready) || this._plan(rest[0], ready);
      const u = rnd(), off = u < S.miss2 ? 2 : u < S.miss2 + S.miss1 ? 1 : 0;
      const want = clamp(plan.n + off * (rnd() < 0.5 ? -1 : 1), 1, MAXC);
      // the other hand takes the key and winds, a big wrist twist at a time
      const hk = d.hand(K);
      await d.move(K, this._keyPos(it).sub(hk.holdOffset.clone().applyQuaternion(q0)), 0.35, q0);
      await d.set(K, 'grip', 1);
      await d.wait(K, 0.03);
      for (let k = 0; k < 30 && alive() && it.state === 'held' && it.clicks < want && this.wind[hk.index]; k++) await this._stroke(d, K, it, Math.min(3.3, want * HALF - it.wound + 0.25), S.stroke);
      await d.set(K, 'grip', 0);
      await d.move(K, this.kit.toWorld([-0.3 * sg, 1.0, this.line + 0.1]), 0.25, q0);
      if (!alive()) break;
      // aim the beak and open the hand
      await d.move(R, ready, 0.3, this._aimQ(plan.yaw + g() * S.yaw, plan.pitch + g() * S.pitch));
      await d.wait(R, 0.08);
      await d.set(R, 'grip', 0);
      await d.wait(R, 0.05);
      await d.move(R, ready, 0.15, q0);
    }
    await d.set(R, 'grip', 0);
  }
  // one twist of the key hand about the key's axis (forward, then back: the back twist slips)
  async _stroke(d, side, it, A, dur) {
    const h = d.hand(side), p0 = h.pos.clone(), q0 = h.quat.clone(), c = this._keyPos(it);
    const ax = new V3(0, 0, -1).applyQuaternion(it.quaternion).normalize();
    await d.custom(side, (hh, t) => {
      const u = t < dur ? smooth(t / dur) : 1 - smooth(clamp((t - dur) / (dur * 0.5), 0, 1));
      const r = new Q().setFromAxisAngle(ax, A * u);
      hh.pos.copy(p0).sub(c).applyQuaternion(r).add(c); hh.quat.copy(r).multiply(q0);
      hh.aimPos.copy(hh.pos); hh.aimQuat.copy(hh.quat);
      return t >= dur * 1.5;
    });
  }
}

// RING SATURN: a big tabletop orrery standing in a round pool of dark Titan lake. A painted Saturn sits on a brass
// column with its own rings as a flat disc, and its moons ride round it on brass arms, each at its own height and speed
// (a fixed rhythm: every turn starts from the same marks). Each moon is a ball on a thin post standing on a little round
// deck at the end of its arm. Toss rope rings (6): drop one over a moon and down its post and it rides round with that
// moon; drop one over the star-topped spire on Saturn's north pole for the big score; or just land one flat on Saturn's
// rings (the gold lip holds it) for a few points.
// Real-life trick (ring toss on a moving target): a ring takes most of a second to fly, so you throw at where the moon
// WILL be, not where it is; and like hoopla, a big moon looks easy but leaves the least room inside the ring.
// The rings are real collision pieces (like Ring Toss) and the moons are real moving bodies, so a ring can clip a moon
// and bounce away, rattle down a post, or ride round on a deck.
// Points (Grand Orrery; the other layouts shift them a little): flat on Saturn's rings 20, round a moon's post 26 or 30
// (further in and faster pays more), round Saturn's spire 40. Six rings, capped at 99.
// ACE: a ring on the gold moon: the smallest and fastest, innermost, and it wears its own little gold ring (a halo) that
// your ring has to clear, so it must come down flat and dead centre while the moon is moving.
// Layouts: 0 Grand Orrery (Saturn and three moons), 1 Tilted Orrery (the whole machine leans, so the moons rise and fall
// as they go round), 2 Twin Planets (two pools: Saturn with two moons on the left, a small ice-blue planet with one moon
// and the gold moon, turning the other way, on the right).
import { THREE, RAPIER, V3, Q } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth, botNoise } from './base.js';
import { velForTime } from '../core/throw.js';
import { stall, lantern, pole, gild, tint } from './titan-deco.js';

const R = 0.125, TUBE = 0.011;              // ring: centre radius and rope radius (hole 23 cm across, a fete hoopla ring)
const DECK = 0.15, DECK_H = 0.016;          // the round deck at the end of each arm
const COLLAR = 0.065, COLLAR_H = 0.05;      // a cone at the foot of each post: a riding ring sits nearly centred
const POST = 0.01;                          // post radius
const STAR = 0.045;                         // the star on a planet's spire: a ring must pass over it
const ARM = 0.012;                          // arm and riser radius
const HALO = 0.072;                         // the gold moon wears its own little ring: a toss ring must clear it (hard)
const WATER_Y = 0.36;                       // top of the lake water in the basins
const CZ = -2.7;                            // centre of the orrery

// Moons: rr arm length, ah arm height, hp deck height (both in the orrery's own frame, above the hub), mr moon radius,
// postH post height, period (s per turn; minus turns the other way), ph starting angle (turns), value, colour, gold.
// Heights rise inward (outer arms lowest) and radii are 0.24 apart, so a ring riding one moon never meets another.
// Planets: y centre above the hub, r, disc (its flat rings, with a gold lip: a ring lying on them pays `flat`), spire, value.
const LAYOUTS = [
  { name: 'Grand Orrery', w: 3.6, basins: [[0, CZ, 1.43]], systems: [{
    hub: [0, 0.55, CZ], tilt: [0, 0, 0], planet: { kind: 'saturn', y: 0.5, r: 0.2, disc: 0.52, spire: 0.2, value: 40, flat: 20 },
    moons: [
      { rr: 1.2, ah: 0.08, hp: 0.36, mr: 0.06, postH: 0.15, period: 26, ph: 0.62, value: 26, col: 'cream' },
      { rr: 0.96, ah: 0.14, hp: 0.46, mr: 0.05, postH: 0.15, period: 16, ph: 0.15, value: 30, col: 'teal' },
      { rr: 0.72, ah: 0.2, hp: 0.62, mr: 0.034, postH: 0.15, period: 6, ph: 0.85, gold: true, col: 'gold' },
    ] }] },
  { name: 'Tilted Orrery', w: 3.6, basins: [[0, CZ, 1.42]], systems: [{
    hub: [0, 0.76, CZ], tilt: [0.09, 0, 0.16], planet: { kind: 'saturn', y: 0.46, r: 0.2, disc: 0.5, spire: 0.2, value: 32, flat: 24 },
    moons: [
      { rr: 1.18, ah: 0.06, hp: 0.33, mr: 0.058, postH: 0.15, period: 22, ph: 0.3, value: 24, col: 'cream' },
      { rr: 0.94, ah: 0.12, hp: 0.42, mr: 0.05, postH: 0.15, period: 15, ph: 0.75, value: 28, col: 'teal' },
      { rr: 0.7, ah: 0.18, hp: 0.58, mr: 0.034, postH: 0.15, period: 6, ph: 0.5, gold: true, halo: 0.08, col: 'gold' },
    ] }] },
  { name: 'Twin Planets', w: 4.3, basins: [[-1.0, CZ + 0.15, 1.07], [1.0, CZ - 0.2, 0.95]], systems: [
    { hub: [-1.0, 0.55, CZ + 0.15], tilt: [0, 0, 0], planet: { kind: 'saturn', y: 0.5, r: 0.17, disc: 0.44, spire: 0.2, value: 36, flat: 22 },
      moons: [
        { rr: 0.86, ah: 0.08, hp: 0.4, mr: 0.056, postH: 0.15, period: 20, ph: 0.55, value: 24, col: 'cream' },
        { rr: 0.62, ah: 0.14, hp: 0.55, mr: 0.046, postH: 0.15, period: 13, ph: 0.1, value: 28, col: 'pink' },
      ] },
    { hub: [1.0, 0.55, CZ - 0.2], tilt: [0, 0, 0], planet: { kind: 'ice', y: 0.48, r: 0.13, disc: 0.33, spire: 0.18, value: 30, flat: 20 },
      moons: [
        { rr: 0.72, ah: 0.08, hp: 0.47, mr: 0.054, postH: 0.15, period: -17, ph: 0.8, value: 26, col: 'teal' },
        { rr: 0.48, ah: 0.14, hp: 0.66, mr: 0.034, postH: 0.15, period: -5.5, ph: 0.3, gold: true, col: 'gold' },
      ] },
  ] },
];

const Y = new V3(0, 1, 0);
const eul = q => { const e = new THREE.Euler().setFromQuaternion(q, 'YXZ'); return [e.x, e.y, e.z]; };

export default class RingSaturn extends Booth {
  static info = {
    id: 'ringsaturn', name: 'Ring Saturn', icon: 'ring',
    how: 'Toss a ring over a moon as it swings round. Lead it!', ace: 'Ring the gold moon',
    items: 6, shell: { w: 4.3, d: 4.7 }, settleMax: 5,   // w: the widest layout (the fair spaces booths by this); narrower layouts shrink it
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  constructor(game, slot) {
    super(game, slot);
    // Twin Planets stands in two pools side by side and needs the full width; the single orreries are narrower
    const w = (LAYOUTS[this.variant] || LAYOUTS[0]).w;
    if (w !== this.info.shell.w) this.info = { ...this.info, shell: { ...this.info.shell, w } };
  }

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.moons = []; this.spires = []; this.spinners = [];
    this.t0 = this.game.phys.time;
    for (const [x, z, r] of L.basins) this.basin(x, z, r);
    for (const s of L.systems) this.system(s);
    this.decor();
    this.onStep((dt, t) => this.step(dt, t));
    this.turnMoons(this.game.phys.time, true);
  }

  // ------------------------------------------------------------------ scenery
  // the round pool of dark lake water the orrery stands in, with a stone rim
  basin(x, z, r) {
    const k = this.kit, p = this.pal, water = this.game.theme?.water ?? p.dark;
    k.cyl(r + 0.02, r + 0.04, WATER_Y - 0.1, [x, 0.1 + (WATER_Y - 0.1) / 2, z], p.stone, { seg: 40, open: true });
    k.cyl(r, r, 0.02, [x, WATER_Y - 0.01, z], water, { seg: 40 });
    k.colCyl(r + 0.02, WATER_Y - 0.1, [x, 0.1 + (WATER_Y - 0.1) / 2, z], null, 'water');
    k.torus(r + 0.04, 0.045, [x, WATER_Y + 0.03, z], p.stone, { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 6, collide: true, mat: 'stone' });
    k.torus(r + 0.04, 0.012, [x, WATER_Y + 0.075, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 4 });
    // ripples of light on the dark water
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39, rr = 0.3 + (i * 0.37 % 1) * (r - 0.4);
      k.box(0.18, 0.004, 0.012, [x + Math.cos(a) * rr, WATER_Y + 0.002, z + Math.sin(a) * rr], p.bulb2, { rot: [0, a, 0], glow: true });
    }
  }

  // one planet on its column and its moons
  system(S) {
    const k = this.kit, p = this.pal;
    const hub = new V3(...S.hub), tq = new Q().setFromEuler(new THREE.Euler(...S.tilt, 'YXZ'));
    const F = v => new V3(...v).applyQuaternion(tq).add(hub).toArray();   // orrery frame -> booth-local
    const rot = (extra = null) => eul(extra ? tq.clone().multiply(extra) : tq);
    const flat = new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2);
    const pl = S.planet, top = pl.y + pl.r;
    // the column from the lake floor up into the planet, brass collars where the arms turn, a gilded drum at the base
    const low = -(hub.y - 0.12) / Math.cos(Math.hypot(S.tilt[0], S.tilt[2]));
    const colLen = pl.y - low;
    k.cyl(0.04, 0.05, colLen, F([0, low + colLen / 2, 0]), p.metal, { rot: rot(), seg: 12, collide: true, mat: 'metal' });
    k.cyl(0.16, 0.2, 0.16, [hub.x, 0.2 + 0.08, hub.z], p.stone, { seg: 20, collide: true, mat: 'stone' });
    k.cyl(0.13, 0.15, 0.05, [hub.x, WATER_Y + 0.03, hub.z], p.gold, { seg: 20 });
    for (const m of S.moons) k.cyl(0.05, 0.05, 0.035, F([0, m.ah, 0]), p.gold, { rot: rot(), seg: 12 });
    // the planet: a banded ball that turns slowly (only a mesh: the ball's collider is round, so turning changes nothing)
    const bands = pl.kind === 'saturn' ? [p.cream, p.sand, p.gold, p.cream, p.sand, p.cream, p.gold, p.sand] : [p.teal, p.glass, p.blue, p.glass, p.teal, p.ice, p.teal];
    const parts = bands.map((c, i) => ({ geom: new THREE.SphereGeometry(pl.r, 28, 3, 0, Math.PI * 2, i / bands.length * Math.PI, Math.PI / bands.length), color: c }));
    // storm ovals so you can see it turn
    const spot = (lat, lon, s, c) => { const g = new THREE.SphereGeometry(pl.r * s, 10, 6); g.scale(1.6, 0.7, 0.5); const d = new V3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)); const q = new Q().setFromUnitVectors(new V3(0, 0, 1), d); return { geom: g, color: c, pos: d.multiplyScalar(pl.r * 0.93).toArray(), rot: eul(q) }; };
    parts.push(spot(-0.35, 0.4, 0.2, pl.kind === 'saturn' ? p.red : p.white), spot(0.3, 2.6, 0.14, pl.kind === 'saturn' ? p.white : p.blue), spot(-0.05, 4.4, 0.12, pl.kind === 'saturn' ? p.gold : p.white));
    const ball = new THREE.Mesh(merged(parts), this.game.material(0, 'vertex'));
    ball.position.set(...F([0, pl.y, 0])); ball.quaternion.copy(tq);
    this.root.add(ball);
    this.spinners.push({ mesh: ball, tq, w: pl.kind === 'saturn' ? 2 * Math.PI / 16 : -2 * Math.PI / 11 });
    k.colBall(pl.r, F([0, pl.y, 0]), 'wood');
    // its own rings: a thin flat disc with painted bands (static: a disc looks the same as it turns)
    k.cyl(pl.disc, pl.disc, 0.012, F([0, pl.y, 0]), pl.kind === 'saturn' ? p.sand : p.glass, { rot: rot(), seg: 40 });
    k.colCyl(pl.disc, 0.012, F([0, pl.y, 0]), rot(), 'felt');
    const rings = pl.kind === 'saturn' ? [[0.8, p.cream], [0.9, p.gold], [0.97, p.cream]] : [[0.85, p.white], [0.96, p.teal]];
    for (const [f, c] of rings) k.torus(pl.disc * f, 0.007, F([0, pl.y, 0]), c, { rot: rot(flat), seg: 40, tseg: 3, ground: false });
    k.torus(pl.disc, 0.018, F([0, pl.y + 0.016, 0]), p.gold, { rot: rot(flat), seg: 40, tseg: 5, collide: true, mat: 'felt' });
    // the spire on the north pole with a little star on top: ring it for the big score
    k.cyl(POST, POST, pl.spire, F([0, top + pl.spire / 2 - 0.01, 0]), p.gold, { rot: rot(), seg: 8, collide: true, mat: 'metal' });
    k.sphere(STAR, F([0, top + pl.spire, 0]), p.bulb2, { glow: true, collide: true, mat: 'metal', seg: 10 });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; k.cone(0.012, 0.05, F([Math.cos(a) * (STAR + 0.012), top + pl.spire, Math.sin(a) * (STAR + 0.012)]), p.gold, { rot: rot(new Q().setFromAxisAngle(new V3(Math.sin(a), 0, -Math.cos(a)), Math.PI / 2)), glow: true, seg: 5 }); }
    this.spires.push({ hub, tq, base: new V3(0, top - 0.015, 0), h: pl.spire, value: pl.value, kind: pl.kind, pl });
    // the moons
    for (const m of S.moons) this.moon(m, hub, tq);
  }

  // a moon on its arm: one kinematic body (arm, riser, deck, collar, post and moon) turned round the column
  moon(spec, hub, tq) {
    const p = this.pal, m = { ...spec, hub, tq };
    const col = p[spec.col] ?? p.cream, brass = p.metal;
    const { rr, ah, hp, mr, postH } = m, len = rr - 0.05, deckTop = hp + DECK_H / 2;
    const cyl = (r1, r2, h, n = 12) => new THREE.CylinderGeometry(r1, r2, h, n);
    const parts = [
      { geom: cyl(ARM, ARM, len, 8), color: brass, pos: [0.05 + len / 2, ah, 0], rot: [0, 0, Math.PI / 2] },
      { geom: cyl(ARM, ARM, hp - ah, 8), color: brass, pos: [rr, (ah + hp) / 2, 0] },
      { geom: cyl(DECK, DECK, DECK_H, 24), color: spec.gold ? p.gold : p.trim, pos: [rr, hp, 0] },
      { geom: new THREE.TorusGeometry(DECK, 0.006, 4, 24), color: spec.gold ? p.bulb2 : p.gold, pos: [rr, deckTop, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: cyl(POST + 0.002, COLLAR, COLLAR_H, 14), color: brass, pos: [rr, deckTop + COLLAR_H / 2, 0] },
      { geom: cyl(POST, POST, postH, 8), color: p.gold, pos: [rr, deckTop + postH / 2, 0] },
      { geom: new THREE.SphereGeometry(mr, 16, 10), color: col, pos: [rr, deckTop + postH + mr * 0.85, 0], glow: !!spec.gold },
      // a counterweight on the far side of the column, like a real orrery arm
      { geom: new THREE.SphereGeometry(0.035, 10, 6), color: brass, pos: [-0.1, ah, 0] },
      { geom: cyl(ARM * 0.8, ARM * 0.8, 0.1, 6), color: brass, pos: [-0.05, ah, 0], rot: [0, 0, Math.PI / 2] },
    ];
    // craters on the bigger moons
    if (!spec.gold) for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4, b = (i - 1) * 0.6; const d = new V3(Math.cos(b) * Math.cos(a), Math.sin(b), Math.cos(b) * Math.sin(a)); const g = new THREE.SphereGeometry(mr * 0.28, 6, 4); g.scale(1, 1, 0.35); parts.push({ geom: g, color: p.stone, pos: d.clone().multiplyScalar(mr * 0.93).add(new V3(rr, deckTop + postH + mr * 0.85, 0)).toArray(), rot: eul(new Q().setFromUnitVectors(new V3(0, 0, 1), d)) }); }
    else {
      const mc = [rr, deckTop + postH + mr * 0.85, 0];
      parts.push({ geom: new THREE.TorusGeometry((spec.halo || HALO), 0.006, 5, 28), color: p.bulb2, glow: true, pos: mc, rot: [Math.PI / 2, 0, 0] });
      parts.push({ geom: new THREE.CylinderGeometry((spec.halo || HALO), (spec.halo || HALO), 0.003, 28), color: p.gold, pos: mc });
    }
    if (spec.gold) for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; const g = new THREE.ConeGeometry(0.01, 0.03, 4); parts.push({ geom: g, color: p.bulb2, glow: true, pos: [rr + Math.cos(a) * (mr + 0.012), deckTop + postH + mr * 0.85 + Math.sin(a) * (mr + 0.012), 0], rot: [0, 0, a - Math.PI / 2] }); }
    const cone = cyl(POST + 0.002, COLLAR, COLLAR_H, 12); cone.translate(rr, deckTop + COLLAR_H / 2, 0);
    const shapes = [
      { type: 'box', hx: len / 2, hy: ARM, hz: ARM, pos: new V3(0.05 + len / 2, ah, 0) },
      { type: 'cyl', r: ARM, hh: (hp - ah) / 2, pos: new V3(rr, (ah + hp) / 2, 0) },
      { type: 'cyl', r: DECK, hh: DECK_H / 2, pos: new V3(rr, hp, 0), friction: 0.8, restitution: 0.05 },
      { type: 'hull', points: new Float32Array(cone.attributes.position.array) },
      { type: 'cyl', r: POST, hh: postH / 2, pos: new V3(rr, deckTop + postH / 2, 0) },
      { type: 'ball', r: mr, pos: new V3(rr, deckTop + postH + mr * 0.85, 0) },
    ];
    if (spec.gold) shapes.push({ type: 'cyl', r: (spec.halo || HALO) + 0.006, hh: 0.006, pos: new V3(rr, deckTop + postH + mr * 0.85, 0) });
    m.thing = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), hub.toArray(), shapes, { kind: 'kinematic', mat: 'metal', rot: eul(tq) });
    m.deckTop = deckTop; m.moonC = new V3(rr, deckTop + postH + mr * 0.85, 0);
    m.w = 2 * Math.PI / m.period;
    this.moons.push(m);
    return m;
  }

  // Venetian carnival touches: a gilded mask on the back, striped mooring poles, silk banners
  decor() {
    const k = this.kit, p = this.pal, D = this.info.shell.d, hw = this.info.shell.w / 2;
    const mz = -D + 0.09;
    k.sphere(0.4, [0, 1.85, mz], p.gold, { scale: [1, 0.42, 0.14], seg: 24 });
    for (const s of [-1, 1]) {
      k.sphere(0.09, [s * 0.17, 1.88, mz + 0.05], p.dark, { scale: [1.2, 0.55, 0.3], seg: 12 });
      k.sphere(0.12, [s * 0.17, 1.9, mz + 0.04], p.cloth1, { scale: [1.3, 0.7, 0.2], seg: 12 });
      for (let i = 0; i < 3; i++) k.cone(0.035, 0.42, [s * (0.28 + i * 0.07), 2.15 + i * 0.03, mz - 0.02], [p.cloth1, p.teal, p.purple][i], { rot: [0, 0, -s * (0.35 + i * 0.25)], seg: 6 });
      // mooring poles at the back corners of the pool: striped, with a gold knob
      const px = s * (hw - 0.18), pz = -D + 0.5;
      for (let i = 0; i < 7; i++) k.cyl(0.045, 0.045, 0.25, [px, 0.1 + 0.125 + i * 0.25, pz], i % 2 ? p.cream : p.cloth1, { seg: 10 });
      k.colCyl(0.045, 1.75, [px, 0.1 + 0.875, pz], null, 'wood');
      k.sphere(0.07, [px, 1.92, pz], p.gold, { seg: 10 });
      // a silk banner down each side
      k.box(0.02, 0.9, 0.36, [s * (hw - 0.06), 1.85, -1.6], s > 0 ? p.cloth1 : p.purple, { ground: false });
      k.box(0.024, 0.06, 0.4, [s * (hw - 0.06), 2.32, -1.6], p.gold, { ground: false });
      k.cone(0.18, 0.2, [s * (hw - 0.06), 1.31, -1.6], s > 0 ? p.cloth1 : p.purple, { rot: [Math.PI, 0, 0], seg: 4, scale: [0.12, 1, 1] });
    }
    k.sphere(0.035, [0, 1.85, mz + 0.06], p.bulb2, { glow: true, seg: 8 });
    // round six: palazzi and a campanile behind, the column-and-arch gate, velvet swags; the basins get a carved frieze
    // of gilt studs and a velvet band on their outer wall, and candle lanterns stand on the corners of each pool
    stall(this, { gateZ: -1.3, gateH: 1.95, seed: 3 });
    for (const [x, z, r] of this.L.basins) {
      k.cyl(r + 0.05, r + 0.06, 0.05, [x, 0.2, z], p.trim, { seg: 40, open: true, ground: false });
      for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; k.sphere(0.018, [x + Math.cos(a) * (r + 0.065), 0.2, z + Math.sin(a) * (r + 0.065)], i % 5 ? p.gold : p.bulb2, { seg: 6, glow: i % 5 === 0, ground: false }); }
      k.cyl(r + 0.07, r + 0.08, 0.04, [x, 0.12, z], tint(p.stone, 2), { seg: 40, ground: false });
    }
    for (const s of [-1, 1]) lantern(k, p, [s * (hw - 0.2), 0.1, -D + 0.95], 1.5);
    pole(k, p, [-hw + 0.45, 0.1, -D + 0.25], 1.5, [p.teal, p.cream]);
    pole(k, p, [hw - 0.45, 0.1, -D + 0.25], 1.3, [p.purple, p.cream]);
  }
  award(points, label, pos) { super.award(points, label, pos); gild(this, pos, 0.6); }

  // ------------------------------------------------------------------ motion (before every physics step)
  angle(m, t) { return 2 * Math.PI * m.ph + m.w * (t - this.t0); }
  moonQuat(m, t, out = new Q()) { return out.copy(this.rootQ).multiply(m.tq).multiply(new Q().setFromAxisAngle(Y, this.angle(m, t))); }
  turnMoons(t, teleport = false) {
    const q = new Q();
    for (const m of this.moons) {
      this.moonQuat(m, t, q);
      const b = m.thing.body;
      if (teleport) { b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); m.thing.obj.quaternion.copy(q); }
      else { b.wakeUp(); b.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w }); }
    }
    for (const s of this.spinners) s.mesh.quaternion.copy(s.tq).multiply(new Q().setFromAxisAngle(Y, s.w * t));
  }
  step(dt, t) {
    this.turnMoons(t + dt);
    // splashes in the lake
    for (const it of this.items) {
      if (it.state !== 'flying' || it.splashed) continue;
      if (it.position.y < this.root.position.y + WATER_Y + 0.03) {
        it.splashed = true;
        this.game.audio?.play('splash', { pos: it.position, strength: 0.4 });
        this.game.fx?.burst?.('splash', it.position.clone(), null, 0.5);
      }
    }
  }

  // where a moon's top is at physics time t (world)
  moonTop(m, t) {
    const c = m.moonC.clone(); c.y += m.mr;
    return c.applyQuaternion(this.moonQuat(m, t)).add(this.kit.toWorld(m.hub));
  }
  // a spot on a planet's flat rings, on the side facing you
  flatSpot(s) { return this.kit.toWorld(new V3(0, s.pl.y + 0.03, s.pl.disc - R + 0.01).applyQuaternion(s.tq).add(s.hub)); }
  spireTop(s) { return this.kit.toWorld(s.base.clone().add(new V3(0, s.h + 0.03, 0)).applyQuaternion(s.tq).add(s.hub)); }

  // ------------------------------------------------------------------ rings
  makeItem(i) {
    const cols = [this.pal.red, this.pal.yellow, this.pal.blue, this.pal.green, this.pal.pink, this.pal.purple];
    const it = this.ring(R, TUBE, 0.04, cols[i % cols.length], { mat: 'rope', segments: 14, holdOffset: new V3(0, -0.01, -0.08), holdRot: [0, 0, 0] });
    for (const c of it.body.userData.cols) { c.setFriction(0.6); c.setRestitution(0.1); c.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min); }
    // a ring riding a moon never stops moving: it counts as settled once it sits still on its deck (or round a spire)
    const base = it.settleCheck.bind(it);
    it.settleCheck = (dt, now, floorY, maxT) => {
      if (it.state !== 'flying') return false;
      if (it.counted && this.riding(it, dt)) { it.state = 'done'; return true; }
      return base(dt, now, floorY, maxT);
    };
    return it;
  }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }

  // still for 0.4 s in the frame of the moon whose deck it is on
  riding(it, dt) {
    let best = null, bd = 0.24;
    for (const m of this.moons) {
      const q = m.thing.obj.quaternion, inv = q.clone().invert();
      const l = it.position.clone().sub(m.thing.obj.position).applyQuaternion(inv);
      const d = Math.hypot(l.x - m.rr, l.z, (l.y - m.deckTop) * 2);
      if (d < bd) { bd = d; best = { m, l }; }
    }
    if (!best) { it.ride = null; return false; }
    const prev = it.ride;
    it.ride = { m: best.m, l: best.l, t: prev && prev.m === best.m && prev.l.distanceTo(best.l) < 0.004 * Math.max(1, dt * 72) ? prev.t + dt : 0 };
    return it.ride.t > 0.4;
  }

  // the post axis (world base point, direction) passes through the ring's hole, below the top: a ringer
  around(it, base, axis, h) {
    const n = Y.clone().applyQuaternion(it.quaternion), dn = axis.dot(n);
    if (Math.abs(dn) < 0.4) return false;
    const c = it.position, t = c.clone().sub(base).dot(n) / dn;
    if (t < -0.03 || t > h) return false;
    const d = base.clone().addScaledVector(axis, t).sub(c);
    d.addScaledVector(n, -d.dot(n));
    return d.length() < R - TUBE;
  }
  ringerOf(it) {
    for (const m of this.moons) {
      const q = m.thing.obj.quaternion, o = m.thing.obj.position;
      const axis = Y.clone().applyQuaternion(q);
      const base = new V3(m.rr, m.deckTop, 0).applyQuaternion(q).add(o);
      if (this.around(it, base, axis, m.postH)) return { kind: 'moon', m, value: m.value, gold: !!m.gold };
    }
    for (const s of this.spires) {
      const wq = this.rootQ.clone().multiply(s.tq), axis = Y.clone().applyQuaternion(wq);
      const base = this.kit.toWorld(s.base.clone().applyQuaternion(s.tq).add(s.hub));
      if (this.around(it, base, axis, s.h)) return { kind: 'spire', s, value: s.value };
    }
    // lying on a planet's flat rings (inside the gold lip)
    for (const s of this.spires) {
      const l = this.kit.toLocal(it.position.clone()).sub(s.hub).applyQuaternion(s.tq.clone().invert());
      const n = Y.clone().applyQuaternion(this.rootQ.clone().multiply(s.tq).invert().multiply(it.quaternion));
      const rad = Math.hypot(l.x, l.z), dy = l.y - s.pl.y;
      if (rad < s.pl.disc + 0.02 && rad > s.pl.r * 0.5 && dy > 0 && dy < 0.09 && Math.abs(n.y) > 0.7) return { kind: 'flat', s, value: s.pl.flat };
    }
    return null;
  }

  setup() {
    this.turnToken = (this.turnToken || 0) + 1;
    // every player sees the same rhythm: the moons start from their marks
    this.t0 = this.game.phys.time;
    this.turnMoons(this.game.phys.time, true);
    this.ringers = new Map();
    for (const it of this.items) { it.splashed = false; it.ride = null; }
  }

  tick(dt) {
    // a soft tick each time the gold moon swings past the front
    if (this.state !== 'play') return;
    for (const m of this.moons) if (m.gold) {
      const a = this.angle(m, this.game.phys.time), front = Math.sin(a) < 0;   // local +x turned by a sits at z = -sin(a): toward you
      const cross = Math.cos(a);
      if (m.lastCos !== undefined && Math.sign(cross) !== Math.sign(m.lastCos) && front) this.game.audio?.play('tick', { pos: this.moonTop(m, this.game.phys.time), strength: 0.25 });
      m.lastCos = cross;
    }
  }

  afterThrow(item, n) {
    const now = new Map();
    for (const it of this.items) if (it.state === 'done' && it.counted) { const r = this.ringerOf(it); if (r) now.set(it, r); }
    let total = 0, gold = null;
    for (const [it, r] of now) { if (r.gold) gold = it; else total += r.value; }
    const mine = now.get(item);
    const at = r => r.kind === 'moon' ? this.moonTop(r.m, this.game.phys.time).add(new V3(0, 0.15, 0)) : this.spireTop(r.s).add(new V3(0, r.kind === 'flat' ? -0.05 : 0.12, 0));
    if (gold) {
      const r = now.get(gold);
      this.game.fx?.say?.('The gold moon!', at(r));
      this.game.fx?.burst?.('confetti', at(r));
      this.makeAce(at(r)); this.clear();
    }
    const gain = total - this.points;
    if (gain > 0) {
      const label = mine ? (mine.kind === 'spire' ? (mine.s.kind === 'saturn' ? 'Saturn!' : 'planet!') : mine.kind === 'flat' ? 'on the rings' : 'moon!') : 'ringer!';
      this.award(gain, label, mine ? at(mine) : null);
      if (mine) {
        this.game.audio?.play(mine.kind === 'spire' ? 'bell' : mine.kind === 'flat' ? 'pop' : 'ding', { pos: at(mine) });
        this.game.fx?.burst?.('sparkle', at(mine));
      }
    } else if (gain < 0) this.points += gain;
    if (!mine && !gold) this.game.fx?.say?.(['So close!', 'Off the moon!', 'Lead it a little!'][n % 3], this.kit.toWorld([0, 1.6, CZ + 0.6]));
    this.ringers = now;
    this.detail = `${now.size} ringer${now.size === 1 ? '' : 's'}`;
  }

  aimTargets() {
    const t = this.game.phys.time;
    return [...this.moons.map(m => this.moonTop(m, t)), ...this.spires.map(s => this.spireTop(s))];
  }

  // ------------------------------------------------------------------ the scripted player
  // Pick a target, pick up a ring, hold it flat, toss it so it comes down where the target will be. Kids barely lead the
  // moons and mostly go for Saturn (its flat rings and the spire); good players go for the gold moon and the spire.
  async bot(d, skill, rnd) {
    const tok = this.turnToken;
    const gold = this.moons.find(m => m.gold);
    const others = this.moons.filter(m => !m.gold);
    const pick = list => list[Math.floor(rnd() * list.length)];
    while (this.state === 'play' && this.left > 0 && tok === this.turnToken) {
      const r = rnd();
      let tg;
      const flat = () => ({ flat: pick(this.spires) });
      if (skill > 0.8) tg = r < 0.3 ? gold : r < 0.65 ? pick(this.spires) : r < 0.9 ? pick(others) : flat();
      else if (skill > 0.45) tg = r < 0.25 ? gold : r < 0.5 ? pick(this.spires) : r < 0.6 ? pick(others) : flat();
      else tg = r < 0.05 ? gold : r < 0.3 ? pick(this.spires) : r < 0.6 ? pick(others) : flat();
      await this.botToss(d, tg, skill, rnd, tok);
      if (tok !== this.turnToken) return;
      await this.botWaitSettled(d);
    }
  }
  async botToss(d, tg, skill, rnd, tok) {
    const side = this.side === -1 ? 'left' : 'right', h = d.hand(side);
    const it = this.items.find(i => i.state === 'rest');
    if (!it) return;
    await d.grab(side, it, this.kit.toWorld([0.18 * (this.side || 1), 1.35, this.line - 0.15]));
    if (tok !== this.turnToken || it.state !== 'held') return;
    const FLIGHT = 0.78, late = 0.012, dur = 0.3;
    let target;
    if (tg.rr) {
      // lead the moon: a kid aims about where it is now, a good player where it will be; timing a bit off by skill
      const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
      const lead = (dur + late + FLIGHT + 1 / 72) * Math.min(1, 0.3 + skill) + g() * (0.05 + (1 - skill) * 0.3);
      target = this.moonTop(tg, this.game.phys.time + lead);
    } else if (tg.flat) target = this.flatSpot(tg.flat);
    else target = this.spireTop(tg);
    target.y += 0.005;
    let p = h.holdPoint().clone(), v = null;
    for (let k = 0; k < 2; k++) { v = velForTime(p, target, FLIGHT); p = h.holdPoint().clone().addScaledVector(v, late); }
    v = botNoise(v, skill, rnd);
    await d.throwVel(side, v, { late, dur });
    await d.move(side, this.kit.toWorld([0.25 * (this.side || 1), 1.0, this.line]), 0.2);
  }
}

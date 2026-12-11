// STONE STACK: a zen cairn on the beach. Seven smooth sea stones lie on a bed of raked sand beside a little plinth.
// Pick them up (grip or trigger) and stack them on the plinth as tall as you can. 50 seconds (an incense stick burns
// down), starting when you pick up the first stone. Tap the little bell with your hand when you're happy with your cairn.
// Real-life trick (stone balancing): biggest at the bottom, smallest on top; set each one down rather than dropping it
// (lower it until it touches, feel it settle, then open your hand), its middle over the middle of the one below. And
// no stone is truly flat: each one is a little wedge. Turn every stone so its thick side sits over the low side of the
// one below, and the cairn stays straight instead of leaning a little more with every stone.
// Here: real stacking physics. Each stone is a slight wedge (top and bottom faces 8-12 degrees apart, each its own
// way) with a small foot underneath that it rocks on, built from Rapier round cylinders (flat faces stack steadily; a
// many-sided convex hull jittered and crept). A stone stays level in your hand and turns with your wrist; letting go a
// little inside another stone sets it on top. A height counts when the cairn has stood still for 1.5 s (a soft chime);
// a fallen cairn can be rebuilt and the best one counts. Stones that fall off the sand go back to their places.
// Points: for the best cairn that stood: 1.5 a centimetre of height plus 0.8 x (stones in it) squared, at most 99.
// ACE: all seven stones standing in one cairn (it ends the turn with the bell).
// Layouts: River Stones (flat river stones on a driftwood round), Moon Pebbles (thicker, rounder pebbles on a stone
// plinth: a smaller foot, so they rock more), Tide Plinth (a slab floating in a tide pool that rocks slowly and
// steadily, 2.6 degrees each way every 6 s: centre every stone, or let go while the slab is level).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { mergeVertices } from '../../lib/addons/BufferGeometryUtils.js';
import { Booth } from './base.js';
import { torii, iceCrystal, pine, iceCliffs, stoneLantern, tint, rand } from './europa-deco.js';

const STAND = 0.35;
const SY = 0.78, TZ = STAND - 0.64, BW = 1.24, BD = 0.48;    // sand top, bed centre z, bed width, depth
const PZ = TZ - 0.03, PH = 0.06, PT = SY + PH;               // plinth centre z, height above the sand, its top
const ROUND = 50, STILL = 1.5;
const PER_CM = 1.5, PER_N2 = 0.8;       // points: 1.5 a centimetre plus 0.8 x stones squared
const TIDE = { amp: 2.6 * Math.PI / 180, period: 6 };
// stones (largest first): [radius, half-height] each. round: how much of a stone's height is its rounded rim (the rest
// is flat face: a bigger round rim leaves a smaller flat face to balance on). wedge: how far a stone's top face leans
// from its bottom face (degrees, smallest and largest; each stone leans its own way): stack them with the leans
// cancelling (turn a stone with your wrist) or the cairn leans more with every stone. lump: knobbly rims (drawn only)
const LAYOUTS = [
  { name: 'River Stones', plinth: 'wood', r: 0.105, round: 0.75, wedge: [8, 12], foot: [0.45, 0.0035], lump: 0.002,
    stones: [[0.082, 0.029], [0.074, 0.027], [0.067, 0.026], [0.06, 0.024], [0.053, 0.022], [0.046, 0.021], [0.04, 0.019]] },
  { name: 'Moon Pebbles', plinth: 'stone', r: 0.105, round: 0.95, wedge: [8, 12], foot: [0.3, 0.006], lump: 0.004,
    stones: [[0.084, 0.032], [0.075, 0.031], [0.068, 0.029], [0.061, 0.027], [0.054, 0.025], [0.048, 0.023], [0.042, 0.022]] },
  { name: 'Tide Plinth', plinth: 'tide', r: 0.11, round: 0.75, wedge: [8, 12], foot: [0.4, 0.0035], lump: 0.003,
    stones: [[0.082, 0.029], [0.074, 0.027], [0.067, 0.026], [0.06, 0.024], [0.053, 0.022], [0.046, 0.021], [0.04, 0.019]] },
];
// where the stones wait on the sand (x, z offset from the bed centre): bigger ones spread on both sides
const SPOTS = [[-0.26, 0.1], [0.27, -0.08], [-0.29, -0.11], [0.26, 0.11], [-0.44, 0.02], [0.44, 0.0], [-0.52, -0.14]];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted stackers: hand speed (m/s), placing error (m), how high above the stone below they let go (m), pause to look
// (s), how often they pick the stones out of order (0..1), how long they let the cairn settle before the next stone (s)
const BOT = { speed: [0.6, 0.75, 0.9], err: [0.025, 0.014, 0.0095], gap: [0.02, 0.01, 0.004], think: [0.5, 0.35, 0.25], order: [0.6, 0.25, 0.04], settle: [0.25, 0.5, 0.7],
  care: [0, 0.25, 0.75], turnErr: [1, 1.0, 0.6] };
const ry = a => new Q().setFromAxisAngle(new V3(0, 1, 0), a);
const rx = a => new Q().setFromAxisAngle(new V3(1, 0, 0), a);

// A sea stone: a flat round stone with a rounded rim, a little wedge-shaped. The collider is two Rapier round cylinders,
// the lower and upper half, tipped apart by the wedge angle (flat faces stack steadily, where a many-sided hull rocks
// and creeps); the drawing is one rounded profile bent the same way, a little knobbly on the rim.
// qLow / qUp: how each half is turned in the stone's own frame. lean: the top face's lean (x, z) when the bottom lies flat.
function stoneShape([R, H], L, seed, color) {
  const s0 = Math.sin(seed * 12.9898) * 43758.5453, rnd = k => { const v = Math.sin(s0 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  // profile, bottom to top: a small flat foot, the underside curving up to the rim, the rounded rim, the flat top
  const bh = H / 2 * L.round, r = R - bh, dl = L.foot[1], rho = R * L.foot[0], prof = [[0, -H], [rho, -H]];
  for (const t of [0.25, 0.5, 0.75, 1]) prof.push([rho + (r - rho) * t, -H + dl * t * t]);
  for (let i = 1; i <= 3; i++) { const a = -Math.PI / 2 + i / 3 * Math.PI / 2; prof.push([r + bh * Math.cos(a), -H + dl + bh + bh * Math.sin(a)]); }
  for (let i = 0; i <= 3; i++) { const a = i / 3 * Math.PI / 2; prof.push([r + bh * Math.cos(a), H - bh + bh * Math.sin(a)]); }
  prof.push([0, H]);
  const prof2 = prof;
  let g = new THREE.LatheGeometry(prof2.map(([x, y]) => new THREE.Vector2(x, y)), 20);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g);
  const tau = (L.wedge[0] + (L.wedge[1] - L.wedge[0]) * rnd(7)) * Math.PI / 180, dir = rnd(8) * Math.PI * 2, axis = new V3(Math.cos(dir), 0, Math.sin(dir));
  const qUp = new Q().setFromAxisAngle(axis, tau / 2), qLow = new Q().setFromAxisAngle(axis, -tau / 2);
  const pos = g.attributes.position, ph = [rnd(1) * 6.3, rnd(2) * 6.3], v = new V3();
  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    const phi = Math.atan2(v.z, v.x), side = Math.hypot(v.x, v.z) / R;   // knobbly on the rim only (the faces stay flat)
    const k = 1 + L.lump / R * side * side * (Math.sin(3 * phi + ph[0]) * 0.6 + Math.sin(5 * phi + ph[1]) * 0.4);
    v.x *= k; v.z *= k;
    v.applyQuaternion(v.y >= 0 ? qUp : qLow);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const col = new Float32Array(pos.count * 3), base = new THREE.Color(color), cc = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), n = Math.sin(pos.getX(i) * 210 + seed) * Math.sin(pos.getZ(i) * 190 - seed) * 0.5 + 0.5;
    cc.copy(base).multiplyScalar(0.84 + 0.2 * (y / H * 0.5 + 0.5) + 0.08 * (n - 0.5));
    col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // the collider: the foot, the lower half above it, the upper half (round cylinders: flat faces that stack steadily)
  const part = (q, y, half, rad, round) => { const b = Math.min(round, half * 0.95); return { type: 'roundcyl', hh: Math.max(0.0004, half - b), r: rad - b, br: b, pos: new V3(0, y, 0).applyQuaternion(q), quat: q }; };
  const fh = (dl + 0.004) / 2, ml = (H - dl) / 2;
  const shape = [part(qLow, -H + fh, fh, rho, 0.003), part(qLow, -ml, ml, R, bh), part(qUp, H / 2, H / 2, R, bh)];
  return { geo: g, pts: new Float32Array(pos.array), R, H, tau, qUp, qLow, flat: qLow.clone().invert(), lean: [-Math.sin(dir) * tau, Math.cos(dir) * tau], shape };
}

export default class StoneStack extends Booth {
  static info = {
    id: 'stonestack', name: 'Stone Stack', icon: 'stones',
    how: 'Stack the stones on the plinth as tall as you can. Ring the bell when you are done.', ace: 'All seven stones in one cairn',
    tip: 'Pick up a stone, set it down gently on the plinth. Biggest at the bottom!',
    items: 7, shell: { w: 2.4, d: 2.0, walls: false, back: false, counter: false }, wrap: 1.6,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    throwZ: -50,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();
    this.sand = p.sand ?? p.cream;
    this.tideA = 0;
    const dark = c => new THREE.Color(c).multiplyScalar(0.88);

    // ---- the sand bed: a low frame of pale wood, raked sand, rake rings round the plinth
    const fh = 0.06;
    k.box(BW, SY - 0.02, BD, [0, (SY - 0.02) / 2, TZ], p.wood, { collide: true, mat: 'wood' });
    k.box(BW - 0.04, 0.02, BD - 0.04, [0, SY - 0.01, TZ], this.sand, { collide: true, mat: 'snow', ground: false, shade: 0 });
    for (const s of [-1, 1]) {
      k.box(BW + 0.04, fh, 0.03, [0, SY + fh / 2 - 0.03, TZ + s * BD / 2], p.wood, { collide: true, mat: 'wood' });
      k.box(0.03, fh, BD, [s * BW / 2, SY + fh / 2 - 0.03, TZ], p.wood, { collide: true, mat: 'wood' });
    }
    for (const R of [0.15, 0.185, 0.22]) k.torus(R, 0.006, [0, SY + 0.001, PZ], dark(this.sand), { rot: [Math.PI / 2, 0, 0], seg: 40, tseg: 3, scale: [1, 1, 0.4], ground: false });
    for (let z = TZ - BD / 2 + 0.04; z < TZ + BD / 2 - 0.02; z += 0.032) for (const s of [-1, 1]) {
      const x0 = 0.25, x1 = BW / 2 - 0.03;
      k.box(x1 - x0, 0.004, 0.006, [s * (x0 + x1) / 2, SY + 0.001, z], dark(this.sand), { ground: false, shade: 0 });
    }
    // ---- the plinth
    if (L.plinth === 'wood') {
      k.cyl(L.r, L.r, PH, [0, SY + PH / 2, PZ], p.wood, { collide: true, mat: 'stone', seg: 26 });
      k.cyl(L.r + 0.012, L.r + 0.02, 0.016, [0, SY + 0.008, PZ], dark(p.wood), { seg: 26 });
      for (const r of [0.03, 0.055, 0.08]) k.torus(r, 0.0018, [0, PT + 0.0005, PZ], dark(p.wood), { rot: [Math.PI / 2, 0, 0], seg: 26, tseg: 3, ground: false });
    } else if (L.plinth === 'stone') {
      k.cyl(L.r, L.r, PH, [0, SY + PH / 2, PZ], p.stone ?? p.metal, { collide: true, mat: 'stone', seg: 9 });
      k.cyl(L.r + 0.01, L.r + 0.02, 0.02, [0, SY + 0.01, PZ], dark(p.stone ?? p.metal), { seg: 9 });
      k.cyl(L.r - 0.004, L.r - 0.004, 0.003, [0, PT + 0.0015, PZ], new THREE.Color(p.stone ?? p.metal).lerp(new THREE.Color(0xffffff), 0.2), { seg: 9, ground: false });
    } else {
      // a tide pool sunk in the sand, a slab floating on it (kinematic: it rocks on the tide), a pebble under it
      k.cyl(0.19, 0.19, 0.01, [0, SY + 0.002, PZ], p.teal, { seg: 30, ground: false });
      k.cyl(0.175, 0.175, 0.012, [0, SY + 0.004, PZ], p.glass, { seg: 30, ground: false, shade: 0 });
      k.torus(0.19, 0.012, [0, SY + 0.004, PZ], p.stone ?? p.metal, { rot: [Math.PI / 2, 0, 0], seg: 30, tseg: 4, ground: false });
      const slab = merged([
        { geom: new THREE.BoxGeometry(0.25, PH - 0.02, 0.21), color: p.stone ?? p.metal, pos: [0, -(PH - 0.02) / 2, 0] },
        { geom: new THREE.BoxGeometry(0.242, 0.003, 0.202), color: new THREE.Color(p.stone ?? p.metal).lerp(new THREE.Color(0xffffff), 0.22), pos: [0, 0.0005, 0] },
      ]);
      this.slab = k.thing(slab, this.game.material(0, 'vertex'), [0, PT, PZ], { type: 'box', hx: 0.125, hy: (PH - 0.02) / 2, hz: 0.105, pos: new V3(0, -(PH - 0.02) / 2, 0) }, { kind: 'kinematic', mat: 'stone' });
      this.slab.reset = () => this._tide(this.game.phys.time, true); this.slab.moving = () => false;
      this.targets.push(this.slab);
      k.sphere(0.03, [0, SY + 0.012, PZ], p.stone ?? p.metal, { seg: 10, ground: false });
    }
    // ---- a stone lantern at the back left, bamboo and paper lanterns at the back
    const sl = p.stone ?? p.metal;
    k.cyl(0.07, 0.09, 0.08, [-0.5, 0.04, TZ - 0.5], sl, { seg: 8 });
    k.cyl(0.03, 0.035, 0.45, [-0.5, 0.3, TZ - 0.5], sl, { seg: 8 });
    k.box(0.15, 0.1, 0.15, [-0.5, 0.57, TZ - 0.5], sl, {});
    k.box(0.08, 0.06, 0.16, [-0.5, 0.57, TZ - 0.5], p.bulb, { glow: true });
    k.cone(0.14, 0.09, [-0.5, 0.67, TZ - 0.5], sl, { seg: 4, rot: [0, Math.PI / 4, 0] });
    for (let i = 0; i < 7; i++) {
      const x = 0.25 + i * 0.09, h = 1.4 + ((i * 7) % 5) * 0.12;
      k.cyl(0.018, 0.02, h, [x, h / 2, TZ - 0.55 - (i % 2) * 0.06], p.green, { seg: 6 });
      for (let j = 1; j < 5; j++) k.cyl(0.021, 0.021, 0.012, [x, h * j / 5, TZ - 0.55 - (i % 2) * 0.06], dark(p.green), { seg: 6 });
    }
    for (const [x, c] of [[-0.25, p.cloth2], [0.05, p.cloth1]]) {
      k.cyl(0.012, 0.012, 1.7, [x, 0.85, TZ - 0.6], p.post, { seg: 6 });
      k.sphere(0.075, [x + 0.07, 1.55, TZ - 0.6], c, { glow: true, seg: 12, scale: [1, 1.25, 1] });
      k.box(0.08, 0.01, 0.01, [x + 0.035, 1.66, TZ - 0.6], p.dark, {});
    }
    // ---- the bell on a bamboo post at the right (tap it to finish), a moving mesh so it can swing
    this.bellAt = new V3(0.66, SY + 0.36, TZ + 0.05);
    k.cyl(0.022, 0.026, SY + 0.52, [0.72, (SY + 0.52) / 2, TZ + 0.05], p.green, { seg: 8, collide: true, mat: 'wood' });
    k.box(0.11, 0.022, 0.022, [0.68, SY + 0.5, TZ + 0.05], p.green, {});
    const bellG = merged([
      { geom: new THREE.LatheGeometry([[0, -0.07], [0.05, -0.07], [0.048, -0.06], [0.04, -0.02], [0.03, 0.02], [0.012, 0.035], [0, 0.036]].map(([r, y]) => new THREE.Vector2(r, y)), 18), color: p.gold },
      { geom: new THREE.TorusGeometry(0.048, 0.004, 4, 18), color: dark(p.gold), pos: [0, -0.064, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.003, 0.003, 0.11, 4), color: p.cloth1, pos: [0, 0.09, 0] },
      { geom: new THREE.BoxGeometry(0.012, 0.05, 0.004), color: p.cloth1, pos: [0, -0.1, 0] },
    ]);
    this.bell = new THREE.Mesh(bellG, this.game.material(0, 'vertex'));
    this.bellPivot = new THREE.Group(); this.bellPivot.position.set(this.bellAt.x, SY + 0.48, this.bellAt.z);
    this.bell.position.set(0, this.bellAt.y - (SY + 0.48), 0);
    this.bellPivot.add(this.bell); this.root.add(this.bellPivot);
    this.bellSwing = 0; this.bellV = 0;
    // ---- the incense stick (the clock): it burns down through the round, its tip glows
    k.cyl(0.035, 0.028, 0.035, [-0.55, SY + 0.017, TZ + 0.13], p.dark, { seg: 12 });
    this.incMat = new THREE.MeshLambertMaterial({ color: p.accent });
    this.incense = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 1, 5).translate(0, 0.5, 0), this.incMat);
    this.incense.position.set(-0.55, SY + 0.03, TZ + 0.13);
    this.tip = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff7a3a }));
    this.root.add(this.incense, this.tip);

    // ---- the stones (made in makeItem), the shapes first
    const cols = [p.stone ?? p.metal, p.sand ?? p.cream, p.ice ?? p.glass, new THREE.Color(p.stone ?? p.metal).lerp(new THREE.Color(0xffffff), 0.35), new THREE.Color(p.ice ?? p.glass).lerp(new THREE.Color(p.stone ?? p.metal), 0.45),
      new THREE.Color(p.sand ?? p.cream).lerp(new THREE.Color(p.stone ?? p.metal), 0.5), new THREE.Color(p.white).lerp(new THREE.Color(p.ice ?? p.glass), 0.4)];
    this.shapes = L.stones.map((d, i) => ({ d, i, ...stoneShape(d, L, i + 1 + this.variant * 7, cols[i]) }));
    this.stoneMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 55, specular: 0x3a3a3a });
    this.decor();
    this.onStep(dt => this._stepTide(dt));
  }

  // ---- round six: the shore behind the cairn (looked at, never played on: nothing here has a collider)
  decor() {
    const k = this.kit, p = this.pal, r = rand(5151), C = c => new THREE.Color(c);
    // the beach: raked sand down to the frozen sea, other people's cairns standing on it
    k.box(2.4, 0.03, 1.0, [0, 0.115, -1.45], p.sand, { ground: false, shade: 0 });
    for (let z = -1.0; z > -1.9; z -= 0.07) k.box(2.3, 0.006, 0.014, [0, 0.133, z], tint(p.sand, 0.9), { ground: false, shade: 0 });
    for (const [x, z, n, s] of [[-0.75, -1.35, 5, 1], [0.55, -1.6, 4, 0.8], [0.95, -1.2, 3, 0.65], [-0.2, -1.75, 3, 0.55]]) {
      let y = 0.13;
      for (let i = 0; i < n; i++) {
        const rr = (0.1 - i * 0.014) * s * (0.9 + r() * 0.2), hh = rr * (0.42 + r() * 0.12);
        k.sphere(rr, [x + (r() - 0.5) * 0.012, y + hh, z + (r() - 0.5) * 0.012], tint(i % 2 ? p.stone : C(p.stone).lerp(C(p.white), 0.3), 0.88 + r() * 0.18), { seg: 10, scale: [1.15, 0.45, 1], rot: [0, r() * 3, 0], ground: false, shade: 0.12 });
        y += hh * 1.75;
      }
    }
    // the frozen sea: pale ice to the edge of the view, cracks glowing softly in it
    k.box(2.6, 0.03, 1.2, [0, 0.105, -2.5], C(p.ice).lerp(C(p.teal), 0.18), { ground: false, shade: 0 });
    k.box(2.6, 0.02, 0.06, [0, 0.13, -1.93], p.snow, { ground: false, shade: 0 });
    for (const [x, z, l, a] of [[-0.5, -2.3, 0.6, 0.3], [0.35, -2.6, 0.8, -0.2], [-0.1, -2.85, 0.5, 0.9], [0.8, -2.25, 0.4, 1.3]]) k.box(l, 0.004, 0.01, [x, 0.122, z], p.cloth1, { rot: [0, a, 0], glow: true, ground: false });
    // a gate standing out on the ice, the way a shrine gate stands in the sea at high tide
    torii(k, p, { z: -2.45, w: 1.45, h: 1.75, post: 0.05, rope: false, lanterns: false });
    k.cyl(0.18, 0.18, 0.006, [-0.725, 0.124, -2.45], tint(p.ice, 0.85), { seg: 16, ground: false });
    k.cyl(0.18, 0.18, 0.006, [0.725, 0.124, -2.45], tint(p.ice, 0.85), { seg: 16, ground: false });
    // ice cliffs and pines at the sides frame the gate; crystals by the shore
    iceCliffs(k, p, { x0: -1.3, x1: -0.85, z: -2.1, h: 2.0, seed: 81, depth: 0.6 });
    iceCliffs(k, p, { x0: 0.9, x1: 1.3, z: -2.0, h: 1.8, seed: 82, depth: 0.6 });
    pine(k, p, -1.05, -1.3, 1.6, 51);
    iceCrystal(k, p, 1.05, 0.12, -1.65, 0.45, 121, true);
    stoneLantern(k, p, 1.05, -1.0, 0.75);
    // trim on the sand bed: dark caps on its corners, a teal cord along its front rail
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.05, 0.02, 0.05, [sx * BW / 2, SY + 0.04, TZ + sz * BD / 2], p.dark, { ground: false });
    k.box(BW - 0.06, 0.008, 0.034, [0, SY + 0.034, TZ + BD / 2], p.trim, { ground: false });
    k.cyl(0.03, 0.03, 0.003, [-0.55, SY + 0.036, TZ + 0.13], p.sand, { seg: 12, ground: false });
  }

  makeItem(i) {
    const S = this.shapes[i], vol = Math.PI * S.R * S.R * 2 * S.H * 0.85;
    const t = this.kit.thing(S.geo, this.stoneMat, [0, 1, 0], S.shape, { mat: 'stone', mass: clamp(vol * 1500, 0.08, 1.5), ccd: true, linDamp: 0.15, angDamp: 0.8 });
    const it = this.item(t, { kind: 'stone', holdOffset: new V3(0, -0.02, -0.055), radius: S.R, dropSpeed: 5 });
    it.S = S; it.spot = SPOTS[i]; it.restYaw = ((i * 1.7) % 3.1) - 1.5;
    return it;
  }
  _buildTray() { return new THREE.Group(); }
  slotPos(i) { return this.kit.toWorld([SPOTS[i][0], SY + this.shapes[i].H + 0.001, TZ + SPOTS[i][1]]); }
  // lying on its bottom face, turned by yaw
  flatQuat(S, yaw) { return this.rootQ.clone().multiply(ry(yaw)).multiply(S.flat); }
  restQuat(it) { return this.flatQuat(it.S, it.restYaw ?? 0); }
  // a stone's turn about the vertical, read off its pose (as if its bottom face lay flat)
  yawOf(it) { const q = it.quaternion.clone().premultiply(this.invQ).multiply(it.S.qLow); return 2 * Math.atan2(q.y, q.w); }

  setup() {
    this.items.forEach((it, i) => { it.index = i; });
    this.items.forEach(it => this.toTray(it));
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.best = { n: 0, h: 0, pts: 0 }; this.stillT = 0; this.cairn = []; this.height = 0;
    this.fallen = new Map(); this.yaw = new Map(); this.lastN = 0;
    this._tide(this.game.phys.time, true);
    this.detail = '';
    this._drawClock();
  }
  get rt() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }

  // ------------------------------------------------------------------ the tide plinth
  // the slab rocks all the time, on the physics clock (steady and predictable)
  tideAngle(t = this.game.phys.time) { return this.L.plinth === 'tide' ? TIDE.amp * Math.sin(2 * Math.PI * t / TIDE.period) : 0; }
  _tide(t, teleport = false) {
    if (!this.slab) return;
    this.tideA = this.tideAngle(t);
    const p = this.kit.toWorld([0, PT, PZ]), q = this.rootQ.clone().multiply(rx(this.tideA)), b = this.slab.body;
    if (b.bodyType() !== 2) b.setBodyType(2, true);
    if (teleport) { b.setTranslation(p, true); b.setRotation(q, true); }
    else { b.setNextKinematicTranslation(p); b.setNextKinematicRotation(q); }
  }
  _stepTide() { if (this.slab) this._tide(this.game.phys.time); }

  // ------------------------------------------------------------------ hands: a stone stays level, turning with your wrist
  _hands(now) {
    const before = this.items.map(it => it.state);
    super._hands(now);
    for (const h of this.game.input.hands) {
      const it = h.held;
      if (!it || it.booth !== this) continue;
      if (!this.yaw.has(it) || (before[it.index] !== 'held' && before[it.index] !== 'fetch')) {
        this.yaw.set(it, { stone: this.yawOf(it), hand: h.quat.clone() });
      }
      if (it.state !== 'held') continue;
      const Y = this.yaw.get(it), dq = h.quat.clone().multiply(Y.hand.clone().invert()).premultiply(this.invQ).multiply(this.rootQ);
      const twist = 2 * Math.atan2(dq.y, dq.w);
      it.holdQuat.copy(h.quat).invert().multiply(this.flatQuat(it.S, Y.stone + twist));
      it._target(h, it.to.p, it.to.q);
      if (this.t0 < 0 && this.state === 'play') {
        this.t0 = this.turnTime;
        this.game.fx?.say?.('Build your cairn', this.kit.toWorld([0, PT + 0.45, PZ]));
        this.game.audio?.play('ding', { pos: this.kit.toWorld([0, PT, PZ]), strength: 0.3 });
      }
    }
  }
  // let go: set it down gently (no spin, a soft drop), and never inside another stone, the plinth or the sand
  onThrow(it) {
    this.yaw.delete(it);
    const b = it.body, lv = b.linvel();
    const v = new V3(lv.x, lv.y, lv.z);
    if (v.length() < 1.5) v.multiplyScalar(0.3);
    b.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    const p = this.kit.toLocal(it.position), r = it.radius, bot = this._ext(it).lo;
    let floor = -Infinity;
    if (Math.abs(p.x) < BW / 2 - 0.02 && Math.abs(p.z - TZ) < BD / 2 - 0.02) floor = SY;
    if (Math.hypot(p.x, p.z - PZ) < this.L.r) floor = PT + Math.abs(Math.sin(this.tideA)) * 0.1;
    for (const o of this.items) {
      if (o === it || o.state === 'held' || o.state === 'fetch' || o.state === 'rest') continue;
      const e = this._ext(o);
      if (Math.hypot(e.c.x - p.x, e.c.z - p.z) > (r + o.radius) * 0.8 || e.c.y > p.y + 0.01) continue;
      const top = this._topNear(o, p, r * 0.8);
      if (top > floor) floor = top;
    }
    if (bot < floor + 0.002) { p.y += floor + 0.003 - bot; const w = this.kit.toWorld(p); b.setTranslation({ x: w.x, y: w.y, z: w.z }, true); }
  }
  // a stone that settles on the sand bed or the plinth stays where it is; anything else goes back to its place
  _backToTray(it) {
    const p = this.kit.toLocal(it.position);
    if (p.y > SY - 0.03 && Math.abs(p.x) < BW / 2 + 0.02 && Math.abs(p.z - TZ) < BD / 2 + 0.02) return;
    super._backToTray(it);
  }

  // ------------------------------------------------------------------ the cairn
  // booth-local extent of a stone: centre, lowest and highest point
  _ext(it) {
    const q = it.quaternion.clone().premultiply(this.invQ), c = this.kit.toLocal(it.position), P = it.S.pts, v = new V3();
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < P.length; i += 3) { v.set(P[i], P[i + 1], P[i + 2]).applyQuaternion(q); if (v.y < lo) lo = v.y; if (v.y > hi) hi = v.y; }
    return { c, lo: c.y + lo, hi: c.y + hi };
  }
  // the highest point of a stone within reach r (horizontally) of a booth-local point
  _topNear(it, p, r) {
    const q = it.quaternion.clone().premultiply(this.invQ), c = this.kit.toLocal(it.position), P = it.S.pts, v = new V3();
    let hi = -Infinity;
    for (let i = 0; i < P.length; i += 3) {
      v.set(P[i], P[i + 1], P[i + 2]).applyQuaternion(q).add(c);
      if (Math.hypot(v.x - p.x, v.z - p.z) < r && v.y > hi) hi = v.y;
    }
    return hi > -Infinity ? hi : this._ext(it).hi;
  }
  // which stones stand in the cairn: on the plinth, or resting on a stone that is
  _findCairn() {
    const loose = this.items.filter(it => it.state === 'flying' || it.state === 'done').map(it => ({ it, ...this._ext(it) }));
    const tilt = Math.abs(Math.sin(this.tideA)) * this.L.r;
    const on = loose.filter(s => Math.hypot(s.c.x, s.c.z - PZ) < this.L.r && s.lo > PT - 0.012 - tilt && s.lo < PT + 0.014 + tilt);
    const cairn = new Set(on), queue = [...on];
    while (queue.length) {
      const j = queue.shift();
      for (const s of loose) {
        if (cairn.has(s) || s.c.y < j.c.y) continue;
        if (s.lo > j.hi - 0.025 && s.lo < j.hi + 0.012 && Math.hypot(s.c.x - j.c.x, s.c.z - j.c.z) < (s.it.radius + j.it.radius) * 0.75) { cairn.add(s); queue.push(s); }
      }
    }
    return [...cairn];
  }
  // how the top of the cairn leans (x, z): the highest stone's top face (or the plinth)
  cairnLean() {
    const C = this.cairn;
    if (!C.length) return [0, Math.sin(this.tideA)];
    const t = C.reduce((a, b) => (a.hi > b.hi ? a : b)).it, n = new V3(0, 1, 0).applyQuaternion(t.S.qUp).applyQuaternion(t.quaternion).applyQuaternion(this.invQ);
    return [n.x, n.z];
  }
  // moving relative to the plinth (on the tide slab everything rocks together)
  _restless(it) {
    const v = it.body.linvel(), w = it.body.angvel();
    let vx = v.x, vy = v.y, vz = v.z, spin = Math.hypot(w.x, w.y, w.z);
    if (this.slab) {
      const om = (2 * Math.PI / TIDE.period) * TIDE.amp * Math.cos(2 * Math.PI * this.game.phys.time / TIDE.period);
      const ax = new V3(1, 0, 0).applyQuaternion(this.rootQ).multiplyScalar(om), rp = it.position.clone().sub(this.kit.toWorld([0, PT, PZ]));
      const pv = new V3().crossVectors(ax, rp);
      vx -= pv.x; vy -= pv.y; vz -= pv.z; spin = Math.max(0, spin - Math.abs(om));
    }
    return Math.hypot(vx, vy, vz) > 0.035 || spin > 0.5;
  }

  tick(dt) {
    this._bellTick(dt);
    if (this.state !== 'play') { this._drawClock(); return; }
    // a stone lying off the sand (on the deck) goes back to its place after a moment
    for (const it of this.items) {
      if (it.state !== 'done') continue;
      const p = this.kit.toLocal(it.position);
      if (p.y < SY - 0.06 && it.speed() < 0.1) { const t = (this.fallen.get(it) || 0) + dt; this.fallen.set(it, t); if (t > 0.6) { this.fallen.delete(it); this.toTray(it); } }
    }
    if (this.ended) return;
    const C = this._findCairn();
    this.cairn = C;
    const n = C.length, h = n ? Math.max(...C.map(s => s.hi)) - PT : 0;
    this.height = h;
    if (n && n < this.lastN && this.rt >= 0) this.game.audio?.play('thunk', { pos: this.kit.toWorld([0, PT + 0.1, PZ]), strength: 0.4 });
    this.lastN = n;
    if (n && !C.some(s => this._restless(s.it))) this.stillT += dt; else this.stillT = 0;
    if (n && this.stillT >= STILL && this.rt >= 0) this._stood(n, h, C);
    const rt = this.rt;
    if (rt >= 0) {
      if (rt >= ROUND - 10 && !this._warned) { this._warned = true; this.game.audio?.play('ding', { pos: this.bellAt, strength: 0.25 }); }
      if (rt >= ROUND) this._end('time');
    }
    this._drawClock();
  }
  // the cairn has stood still: a new best counts
  _stood(n, h, C) {
    const pts = Math.min(99, Math.round(PER_CM * h * 100 + PER_N2 * n * n));
    if (n === this.items.length) { this._ace(C, h); return; }
    if (pts <= this.best.pts) return;
    const add = pts - this.best.pts;
    this.best = { n, h, pts };
    const at = this.kit.toWorld([0, PT + h + 0.12, PZ]);
    this.award(add, `${Math.round(h * 100)} cm`, at);
    this.game.audio?.play('ding', { pos: at, strength: 0.45 });
    this.game.fx?.burst?.('sparkle', at, this.pal.bulb, 0.5);
    this.log.push({ ev: 'stood', n, h: +(h * 100).toFixed(1), t: +this.rt.toFixed(2) });
    this.detail = `${n} stone${n > 1 ? 's' : ''}, ${Math.round(h * 100)} cm`;
  }
  _ace(C, h) {
    this.ended = true;
    const at = this.kit.toWorld([0, PT + h + 0.15, PZ]);
    this.best = { n: C.length, h, pts: 99 };
    this.makeAce(at);
    this.game.audio?.play('bell', { pos: this.bellAt });
    this.game.fx?.burst?.('confetti', at, this.pal.gold);
    this.log.push({ ev: 'stood', n: C.length, h: +(h * 100).toFixed(1), t: +this.rt.toFixed(2) });
    this.detail = `All seven stones! ${Math.round(h * 100)} cm`;
    this._ring(0.8);
    this.later(2.0, () => this.clear());
  }
  _end(why) {
    if (this.ended) return;
    this.ended = true;
    this.log.push({ ev: 'end', why, t: +this.rt.toFixed(2) });
    if (why === 'time') this.game.audio?.play('bell', { pos: this.bellAt });
    if (!this.best.n) this.detail = 'No cairn stood';
    this.later(1.2, () => this.clear());
  }

  // ------------------------------------------------------------------ the bell: tap it to finish
  _bellTick(dt) {
    // it swings like a pendulum when struck
    this.bellV += (-18 * this.bellSwing - 1.2 * this.bellV) * dt;
    this.bellSwing += this.bellV * dt;
    this.bellPivot.rotation.x = this.bellSwing;
    if (this.state !== 'play' || this.ended || this.t0 < 0) return;
    const c = this.kit.toWorld(this.bellAt);
    for (const h of this.game.input.hands) {
      if (!h.connected) continue;
      const hp = h.pos, d = hp.distanceTo(c), vel = h.tracker.velocity(this.game.input.time);
      if (d < 0.085 && vel.length() > 0.35) {
        this._ring(clamp(vel.length() / 2, 0.3, 0.9));
        h.pulse(0.6, 80);
        this.log.push({ ev: 'bell', t: +this.rt.toFixed(2) });
        this._end('bell');
        return;
      }
    }
  }
  _ring(s) { this.bellV += 4 * s; this.game.audio?.play('bell', { pos: this.kit.toWorld(this.bellAt), strength: s }); }

  _drawClock() {
    const left = this.rt < 0 ? 1 : clamp(1 - this.rt / ROUND, 0, 1), L = 0.22 * left + 0.005;
    this.incense.scale.y = L;
    this.tip.position.set(-0.55, SY + 0.03 + L, TZ + 0.13);
    this.tip.visible = this.rt >= 0 && left > 0;
  }
  idleTick(dt) { this._bellTick(dt); this._drawClock(); }
  busy() { return false; }
  aimTargets() { return []; }

  // ------------------------------------------------------------------ a scripted stacker
  // Picks the next stone (biggest first; less practised players sometimes take them out of order), carries it over the
  // cairn, lowers it until it is just above the top stone (or the plinth), lets go with an error by skill, and lets the
  // cairn settle. A fallen cairn is built again from wherever the stones lie. Practised players wait for the tide slab to
  // be level before letting go. Rings the bell when every stone is up (or the time is nearly gone).
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const focus = 0.6 + 0.8 * rnd(); P.err *= focus; P.gap *= focus;           // some turns are steadier than others
    const side = this.side === -1 ? 'left' : 'right', h = d.hand(side);
    let turnTo = 0;
    const qHand = () => this.rootQ.clone().multiply(ry(turnTo)).multiply(rx(-0.6));
    const go = async (local, extra = 0) => {
      const q = qHand(), off = h.holdOffset.clone().applyQuaternion(q), to = this.kit.toWorld(local).sub(off), dist = to.distanceTo(h.pos);
      await d.move(side, to, Math.max(0.12, dist / P.speed + extra), q);
    };
    // the order they mean to stack: by size, with a few swaps for the less practised
    const order = this.items.map((it, i) => i);
    for (let i = 0; i < order.length - 1; i++) if (rnd() < P.order * 0.5) [order[i], order[i + 1]] = [order[i + 1], order[i]];
    await go([0.2, SY + 0.3, TZ + 0.2]);
    while (alive()) {
      if (this.rt > ROUND - 3) break;
      // the cairn fell and there isn't time to build past the best one again: call it a day
      if (this.best.n && this.cairn.length < this.best.n && ROUND - this.rt < 3.2 * (this.best.n + 1 - this.cairn.length)) break;
      const inC = new Set(this.cairn.map(s => s.it));
      const next = order.map(i => this.items[i]).find(it => !inC.has(it) && it.state !== 'held' && it.state !== 'fetch');
      if (!next) break;
      // wait for anything still tumbling
      for (let t = 0; t < 1.5 && alive() && this.items.some(it => it.state === 'flying'); t += 0.1) await d.wait(side, 0.1);
      await d.wait(side, P.think * (0.6 + 0.8 * rnd()));
      if (!alive()) break;
      const at = this.kit.toLocal(next.position);
      if (at.y < SY - 0.1) { await d.wait(side, 0.3); continue; }      // on the deck: it is on its way back
      turnTo = 0;
      await go([at.x, at.y + 0.12, at.z]);
      await go([at.x, at.y, at.z], 0.05);
      await d.set(side, 'grip', 1);
      await d.wait(side, 0.06);
      if (h.held !== next) { await d.set(side, 'grip', 0); await d.wait(side, 0.2); continue; }
      // over the cairn, then down onto it
      const C = this.cairn, top = C.length ? Math.max(...C.map(s => s.hi)) : PT;
      const topStone = C.length ? C.reduce((a, b) => (a.hi > b.hi ? a : b)) : null;
      const cx = topStone ? topStone.c.x * 0.5 : 0, cz = topStone ? (topStone.c.z + PZ) * 0.5 : PZ;   // aim between the top stone and the plinth's middle
      const S = next.S, lift = top + S.H + 0.07;
      // turn it (a wrist turn, at most about a quarter turn either way) so its lean works against the cairn's lean
      const lean = this.cairnLean(), want = Math.hypot(lean[0], lean[1]) > 0.012 ? Math.atan2(-lean[1], -lean[0]) : null;
      if (want != null && rnd() < P.care) {
        const y0 = this.yaw.get(next)?.stone ?? this.yawOf(next), w0 = Math.atan2(S.lean[1], S.lean[0]);
        // the stone's lean points along w0 turned by its yaw (a turn by psi about the vertical turns (x, z) by -psi)
        let d0 = (w0 - y0) - want; d0 = Math.atan2(Math.sin(d0), Math.cos(d0));
        turnTo = clamp(d0 + P.turnErr * g(), -1.6, 1.6);
      }
      await go([at.x, lift, at.z]);
      const ex = P.err * g(), ez = P.err * g();
      await go([cx + ex, lift, cz + ez]);
      await go([cx + ex, top + S.H + 0.012 + P.gap * rnd(), cz + ez], 0.1);
      await d.wait(side, 0.08);
      if (this.slab && skill >= 0.6) for (let t = 0; t < TIDE.period && Math.abs(this.tideA) > TIDE.amp * 0.35 && alive(); t += 0.05) await d.wait(side, 0.05);
      await d.set(side, 'grip', 0);
      await d.wait(side, 0.05);
      await go([cx, top + 0.12, cz + 0.12]);
      for (let t = 0; t < P.settle * 4 && alive() && !(this.stillT > P.settle); t += 0.1) await d.wait(side, 0.1);
    }
    // done: ring the bell once the cairn has stood (if the round is still on)
    for (let t = 0; t < 3 && alive() && this.stillT < STILL + 0.1; t += 0.1) await d.wait(side, 0.1);
    if (alive()) {
      const b = this.kit.toWorld(this.bellAt), from = b.clone().add(new V3(-0.15, 0.02, 0.12)), to = b.clone().add(new V3(0.12, -0.02, -0.05));
      await d.move(side, from, 0.5);
      await d.move(side, to, 0.25);
    }
    await d.set(side, 'grip', 0);
  }
}

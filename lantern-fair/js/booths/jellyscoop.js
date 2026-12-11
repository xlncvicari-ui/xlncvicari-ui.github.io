// JELLY SCOOP: a clear round pool of meltwater set into the ice, with a glowing hole in its floor. Little glowing jellies
// (soft bells with short trailing tentacles: teal, pink, lilac, and once a round a golden one) drift up out of the hole,
// pulse and wander about the pool, and after a while sink home again if nobody catches them. Pick up the scoop net and
// the 45 s round starts: scoop a jelly up, carry it over to the glass lantern jar and tip it in. The jar glows brighter
// with every jelly inside.
// Real-life trick (scooping anything soft out of water, from goldfish to leaves): come up from underneath. Slide the
// net in below the jelly, then lift straight up, slowly; water rushing through a fast net washes the catch out. Carry it
// level and calm, hold the net right over the jar and roll it over to tip it in.
// Here: the jellies are real physics bodies with a gentle swimming motion of their own (they hold a depth, wander,
// pulse up, and a layout's current carries them). The net's bag is real too (a floor and slanted sides), so a jelly sits
// in it and can be pushed away by its rim. Move a net with a jelly in it faster than 1 m/s (0.75 m/s for the golden one)
// and it slips out through the mesh. Tip the net past about 70 degrees and whatever is in it falls out.
// The jellies come up on the same timetable every turn of a layout (fair for a family, learnable for a practised player).
// Points: 10 for every jelly in the jar (99 at most). ACE: the golden jelly in the jar (it comes up once, about 17 s
// in, swims a little faster, and is more delicate to carry). It ends the turn.
// Layouts: Still Pool (one hole in the middle, calm water), Current (a slow current carries them round the pool),
// Two Holes (jellies come up from two holes at either side, by turns).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { ZenDecor } from './zen-decor.js';
import { G, groups } from '../core/phys.js';
import { Booth } from './base.js';

const STAND = 0.3;                                         // you stand here on every line (the pool must be in reach)
const PZ = -0.42, PR = 0.47;                               // pool centre z, inner radius
const FY = 0.36, WY = 0.8, RIM = 0.84;                     // pool floor, water surface, rim top
const JR = 0.034, JM = 0.04;                               // jelly bell radius (collider), mass
const HOOP_D = 0.4, HR = 0.115, BD = 0.095;                // net: hoop centre from the grip, hoop radius, bag depth
const JAR = { x: -0.68, z: 0.06, y: 0.8, r: 0.12, h: 0.22 };   // the lantern jar on its side table (base at y)
const ROUND = 45, EVERY = 2.3, LIFE = 11, SINK_T = 2.4;   // round, a jelly comes up every EVERY s and swims LIFE s
const GOLD = { t: 17, life: 9.5 };
const SLIP_V = 1.0, SLIP_GOLD = 0.75;                      // net speed (m/s) that washes a jelly out
const POUR_NY = 0.3, CRADLE_NY = 0.45;                     // net tipped this far (hoop up-axis y) pours; held level, it holds
const PTS = 10, NJ = 9;                                    // points per jelly, plain jelly bodies (plus the golden one)
const SLIPPED = groups(G.PROP, G.STATIC | G.PROP | G.ITEM);   // a slipping jelly passes through the net
const NORMAL = groups(G.PROP, G.STATIC | G.PROP | G.ITEM | G.TOOL);

const LAYOUTS = [
  { name: 'Still Pool', holes: [[0, PZ]], current: 0, wander: 1 },
  { name: 'Current', holes: [[0.17, PZ - 0.08]], current: 0.36, wander: 0.75 },
  { name: 'Two Holes', holes: [[-0.25, PZ + 0.03], [0.25, PZ - 0.05]], current: 0, wander: 1.1, goldLife: 7.5 },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const ry = a => new Q().setFromAxisAngle(new V3(0, 1, 0), a);
const rz = a => new Q().setFromAxisAngle(new V3(0, 0, 1), a);
// scripted players: reaction (s), net speed (m/s), scoop aim error (m), lift speed (m/s), carry speed and its spread (m/s),
// how carefully they carry the golden one (x carry speed), pour aim error (m), how well they allow for the tipping bag (0..1),
// going for the golden jelly (0..1)
const BOT = { react: [0.7, 0.6, 0.2], speed: [0.42, 0.52, 0.85], aim: [0.065, 0.052, 0.016], lift: [0.5, 0.45, 0.34], carry: [0.86, 0.8, 0.64],
  carrySd: [0.2, 0.16, 0.06], goldCare: [1, 0.88, 0.8], pour: [0.05, 0.038, 0.012], allow: [0, 0.5, 1], gold: [0.05, 0.65, 1] };

// A soft bell with a lighter heart and five short tentacles (vertex colors), drawn round its centre.
function jellyGeo(color, light) {
  const bell = new THREE.LatheGeometry([[0.0, 0.03], [0.016, 0.029], [0.028, 0.021], [0.035, 0.008], [0.036, -0.004], [0.031, -0.008], [0.026, -0.004]].map(([r, y]) => new THREE.Vector2(r, y)), 14);
  const parts = [
    { geom: bell, color },
    { geom: new THREE.SphereGeometry(0.016, 10, 6), color: light, pos: [0, 0.006, 0], glow: true },
    { geom: new THREE.CylinderGeometry(0.03, 0.03, 0.004, 14), color: light, pos: [0, -0.006, 0] },
  ];
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2, x = Math.cos(a) * 0.018, z = Math.sin(a) * 0.018, l = 0.035 + (i % 2) * 0.012;
    parts.push({ geom: new THREE.CylinderGeometry(0.0035, 0.0018, l, 5), color, pos: [x * 1.15, -0.008 - l / 2, z * 1.15], rot: [z * 6, 0, -x * 6] });
  }
  return merged(parts);
}

export default class JellyScoop extends Booth {
  static info = {
    id: 'jellyscoop', name: 'Jelly Scoop', icon: 'jelly',
    how: 'Scoop up a glowing jelly from below, carry it gently and tip it into the jar. 45 seconds!', ace: 'Get the golden jelly into the jar',
    items: 1, shell: { w: 2.6, d: 2.4, h: 2.6, walls: false, back: false, counter: false }, wrap: 1.3,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const ice = p.ice ?? p.glass, sand = p.sand ?? p.cream, stone = p.stone ?? p.metal, snow = p.snow ?? p.white;
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();

    // ---- the ground: a disc of clear ice, raked sand round it in rings, smooth stones
    k.cyl(1.25, 1.28, 0.03, [0, 0.115, -0.35], sand, { seg: 40, ground: false });
    for (const r of [0.78, 0.92, 1.06, 1.18]) k.torus(r, 0.006, [0, 0.13, -0.35], new THREE.Color(sand).multiplyScalar(0.9).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 3, ground: false });
    for (const [x, z, s] of [[0.95, -1.2, 0.09], [1.05, -1.05, 0.06], [-1.0, -1.25, 0.08], [0.75, 0.35, 0.07], [-0.3, -1.45, 0.05]])
      k.sphere(s, [x, 0.13 + s * 0.35, z], stone, { seg: 12, scale: [1.3, 0.6, 1.1] });

    // ---- the pool: a raised basin of ice, water inside, a glowing hole (or two) in its floor
    const out = PR + 0.09;
    k.lathe([[out + 0.02, 0.12], [out, 0.3], [out - 0.01, RIM - 0.04], [out - 0.025, RIM]], [0, 0, PZ], ice, { seg: 40 });
    k.cyl(out - 0.025, out - 0.025, 0.012, [0, RIM - 0.004, PZ], snow, { seg: 40, ground: false });   // the rim's top (under the water's edge)
    k.lathe([[PR, RIM + 0.002], [PR, FY]], [0, 0, PZ], new THREE.Color(ice).multiplyScalar(0.92).getHex(), { seg: 40, ground: false });   // inner wall (faces in)
    k.cyl(PR, PR, 0.02, [0, FY - 0.01, PZ], new THREE.Color(p.teal).lerp(new THREE.Color(p.dark), 0.45).getHex(), { seg: 40, ground: false });
    k.torus(PR + 0.012, 0.014, [0, RIM + 0.004, PZ], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 5, ground: false });
    for (const [hx, hz] of L.holes) {
      k.cyl(0.07, 0.07, 0.004, [hx, FY + 0.002, hz], p.dark, { seg: 20, ground: false });
      k.torus(0.075, 0.008, [hx, FY + 0.006, hz], p.teal, { rot: [Math.PI / 2, 0, 0], seg: 24, glow: true });
    }
    // pebbles on the pool floor
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.2 + (i % 3) * 0.08; k.sphere(0.022 + (i % 2) * 0.01, [Math.cos(a) * r, FY + 0.01, PZ + Math.sin(a) * r], i % 3 ? stone : p.white, { seg: 8, scale: [1.2, 0.5, 1], ground: false }); }
    // colliders: the floor and a ring of wall pieces, both made of ice
    k.colCyl(PR + 0.05, 0.1, [0, FY - 0.05, PZ], null, 'ice');
    for (let i = 0; i < 20; i++) {
      const a = (i + 0.5) / 20 * Math.PI * 2;
      k.colBox(2 * Math.PI * (PR + 0.04) / 20 * 1.08, RIM - FY + 0.02, 0.08, [Math.sin(a) * (PR + 0.04), (RIM + FY) / 2, PZ + Math.cos(a) * (PR + 0.04)], [0, a, 0], 'ice');
    }
    // the water: one clear sheet over the pool
    const wmat = new THREE.MeshPhongMaterial({ color: new THREE.Color(ice).lerp(new THREE.Color(p.teal), 0.25), transparent: true, opacity: 0.3, shininess: 120, specular: 0xffffff, depthWrite: false });
    this.water = new THREE.Mesh(new THREE.CircleGeometry(PR, 40).rotateX(-Math.PI / 2), wmat);
    this.water.position.set(0, WY, PZ); this.water.renderOrder = 2;
    this.root.add(this.water);

    // a current shows as white flecks on the water (Current)
    if (L.current) for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2, r = 0.18 + (i % 3) * 0.08;
      k.box(0.05, 0.003, 0.008, [Math.sin(a) * r, WY + 0.003, PZ + Math.cos(a) * r], snow, { rot: [0, a + Math.PI / 2, 0], ground: false, glow: true });
    }

    // ---- the jar's side table, the jar (glass, with a lantern cap ring and handle) and lanterns round the pool
    k.box(0.36, JAR.y - 0.03, 0.36, [JAR.x, (JAR.y - 0.03) / 2, JAR.z], p.wood, { collide: true, mat: 'wood' });
    k.box(0.4, 0.03, 0.4, [JAR.x, JAR.y - 0.015, JAR.z], p.trim, { collide: true, mat: 'wood' });
    k.cyl(JAR.r + 0.012, JAR.r + 0.012, 0.012, [JAR.x, JAR.y + 0.006, JAR.z], p.metal, { seg: 24 });
    k.torus(JAR.r + 0.01, 0.007, [JAR.x, JAR.y + JAR.h, JAR.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 28, tseg: 5 });
    k.torus(JAR.r * 0.8, 0.004, [JAR.x, JAR.y + JAR.h, JAR.z], p.metal, { arc: Math.PI, seg: 14, tseg: 3, rot: [0, Math.PI / 2, 0] });
    k.colCyl(JAR.r + 0.012, 0.012, [JAR.x, JAR.y + 0.006, JAR.z], null, 'glass');
    for (let i = 0; i < 14; i++) {
      const a = (i + 0.5) / 14 * Math.PI * 2;
      k.colBox(2 * Math.PI * (JAR.r + 0.006) / 14 * 1.1, JAR.h, 0.012, [JAR.x + Math.sin(a) * (JAR.r + 0.006), JAR.y + JAR.h / 2, JAR.z + Math.cos(a) * (JAR.r + 0.006)], [0, a, 0], 'glass');
    }
    this.jarMat = new THREE.MeshPhongMaterial({ color: p.glass, emissive: new THREE.Color(p.teal), emissiveIntensity: 0.05, transparent: true, opacity: 0.28, shininess: 120, specular: 0xffffff, depthWrite: false });
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(JAR.r + 0.008, JAR.r + 0.008, JAR.h, 24, 1, true).translate(0, JAR.h / 2, 0), this.jarMat);
    jar.position.set(JAR.x, JAR.y, JAR.z); jar.renderOrder = 3;
    this.root.add(jar);
    // paper lanterns on bamboo poles round the pool
    for (const [x, z, c] of [[0.85, -0.95, p.bulb], [-0.88, -0.9, p.bulb2], [0.9, 0.0, p.bulb2]]) {
      k.cyl(0.018, 0.022, 1.5, [x, 0.75, z], p.wood, { seg: 8 });
      for (const y of [0.45, 0.9, 1.3]) k.cyl(0.022, 0.022, 0.015, [x, y, z], new THREE.Color(p.wood).multiplyScalar(0.8).getHex(), { seg: 8 });
      new ZenDecor(this, 7).paperLantern(x, 1.56, z, 1.06, c);
    }
    // a little sign post with a jelly on it by the jar
    k.cyl(0.012, 0.012, 0.4, [JAR.x - 0.15, JAR.y + 0.2, JAR.z - 0.15], p.wood, { seg: 6 });
    k.sphere(0.045, [JAR.x - 0.15, JAR.y + 0.42, JAR.z - 0.15], p.pink, { seg: 10, scale: [1, 0.75, 1], glow: true });

    // ---- round six: the zen garden behind the pool (gate, raked sand, bamboo, the Jupiter window), trim on the jar table
    const zd = new ZenDecor(this, 4801 + this.variant);
    zd.zenBack({ w: 2.6, d: 2.4, gate: { z: -1.32, lanterns: false }, gardenZ0: -1.45, rocks: [[-0.55, -1.85, 0.13], [0.45, -1.75, 0.1]],
      groves: [[-1.1, -2.1], [1.1, -2.1]], toro: [0.8, -1.9, 1.0], crystals: [[-0.85, -1.6, 1], [0.5, -2.15, 0.8]] });
    zd.trim({ y: JAR.y - 0.04, z: JAR.z + 0.205, x0: JAR.x - 0.19, x1: JAR.x + 0.19 });
    zd.stepStones([[0.55, 0.35, 0.11], [0.95, 0.1, 0.09]]);
    // ---- the jellies: real bodies, a bell of glow each. Nine plain ones take turns; one golden.
    const cols = [p.teal, p.pink, p.purple], light = new THREE.Color(0xffffff);
    const mats = new Map();
    const matFor = c => { if (!mats.has(c)) mats.set(c, new THREE.MeshPhongMaterial({ vertexColors: true, emissive: new THREE.Color(c).multiplyScalar(0.45), shininess: 60, specular: 0x666666, transparent: true, opacity: 0.88 })); return mats.get(c); };
    this.jellies = [];
    for (let i = 0; i <= NJ; i++) {
      const gold = i === NJ, c = gold ? p.gold : cols[i % 3];
      const geo = jellyGeo(c, new THREE.Color(c).lerp(light, 0.6).getHex());
      if (gold) geo.scale(1.08, 1.08, 1.08);
      const t = k.thing(geo, matFor(c), [i * 0.08 - 0.4, -0.6, PZ], { type: 'ball', r: gold ? JR * 1.05 : JR }, { mat: 'cloth', mass: JM, ccd: true, linDamp: 0, angDamp: 1 });
      t.body.lockRotations(true, true);
      this.jellies.push({ thing: t, i, gold, color: c, state: 'home', clock: 0, life: 0, ph: i * 0.77, depth: 0.62, slipT: 0, airT: 0, still: 0 });
    }
    // jellies in the jar: one instanced mesh
    this.jarMesh = new THREE.InstancedMesh(jellyGeo(0xffffff, 0xffffff), new THREE.MeshBasicMaterial({ vertexColors: true }), 12);
    this.jarMesh.frustumCulled = false; this.jarMesh.count = 0;
    this.root.add(this.jarMesh);

    // the timetable: a jelly every EVERY seconds from the hole(s) by turns, and the golden one once
    this.sched = [];
    for (let n = 0, t = 0.8; t < ROUND - 5; t += EVERY, n++) this.sched.push({ t, hole: n % L.holes.length });
    this.sched.push({ t: GOLD.t, hole: L.holes.length > 1 ? 1 : 0, gold: true });
    this.sched.sort((a, b) => a.t - b.t);

    this.t = 0; this.rt = -1; this.ended = true;
    this._reset();
    this.onStep(dt => this._step(dt));
  }

  // ------------------------------------------------------------------ the net (a tool)
  makeItem() {
    const p = this.pal, hl = HOOP_D - HR + 0.02;
    const parts = [
      { geom: new THREE.CylinderGeometry(0.013, 0.016, hl + 0.12, 8), color: p.wood, pos: [0, 0, 0.06 - (hl + 0.12) / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.019, 0.019, 0.11, 10), color: p.trim, pos: [0, 0, 0.0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.02, 10, 8), color: p.cloth1, pos: [0, 0, 0.065] },
      { geom: new THREE.TorusGeometry(HR, 0.009, 8, 32), color: p.trim, pos: [0, 0, -HOOP_D], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(HR * 0.97, 18, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), color: p.white, pos: [0, 0, -HOOP_D], scale: [1, BD / HR, 1] },
      { geom: new THREE.TorusGeometry(HR * 0.62, 0.003, 4, 24), color: p.cloth1, pos: [0, -BD * 0.75, -HOOP_D], rot: [Math.PI / 2, 0, 0] },
      // round six: the bag's woven mesh (rings and ribs), a brass ferrule where the hoop meets the bamboo
      ...[0.3, 0.55].map(f => ({ geom: new THREE.TorusGeometry(HR * (0.97 - f * 0.3), 0.0018, 3, 24), color: p.cloth1, pos: [0, -BD * f, -HOOP_D], rot: [Math.PI / 2, 0, 0] })),
      ...[...Array(8)].map((_, j) => { const a = j / 8 * Math.PI * 2, rm = HR * 0.83; return { geom: new THREE.BoxGeometry(0.0025, BD * 0.95, 0.0025), color: p.cloth1, pos: [Math.sin(a) * rm, -BD * 0.48, -HOOP_D + Math.cos(a) * rm], rot: [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3] }; }),
      { geom: new THREE.CylinderGeometry(0.0175, 0.0175, 0.025, 10), color: p.gold, pos: [0, 0, -HOOP_D + HR + 0.012], rot: [Math.PI / 2, 0, 0] },
    ];
    for (let i = 0; i < 3; i++) parts.push({ geom: new THREE.CylinderGeometry(0.0145, 0.0145, 0.006, 8), color: p.cloth1, pos: [0, 0, -0.08 - i * 0.07], rot: [Math.PI / 2, 0, 0] });   // bamboo joints
    const geo = merged(parts);
    // the bag's colliders: a floor and slanted sides, open at the top
    const shapes = [
      { type: 'capsule', r: 0.016, hh: (hl + 0.08) / 2, pos: new V3(0, 0, 0.04 - (hl + 0.08) / 2), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) },
      { type: 'cyl', r: HR * 0.72, hh: 0.006, pos: new V3(0, -BD, -HOOP_D) },
    ];
    const n = 10, rb = HR * 0.72, slant = Math.hypot(HR - rb, BD), tilt = Math.atan2(HR - rb, BD);
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * Math.PI * 2, rm = (HR + rb) / 2;
      const q = new Q().setFromAxisAngle(new V3(0, 1, 0), a).multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), tilt));
      shapes.push({ type: 'box', hx: Math.PI * HR / n * 1.08, hy: slant / 2, hz: 0.004, pos: new V3(Math.sin(a) * rm, -BD / 2, -HOOP_D + Math.cos(a) * rm), quat: q });
    }
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, STAND - 0.1], shapes, { mat: 'cloth', mass: 0.3 });
    this.tool = this.item(t, { kind: 'net', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.1 });
    return this.tool;
  }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.07; return v; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.rt = -1; this.ended = false; this.si = 0; this.inJar = 0; this.awarded = 0; this.slips = 0; this.lastSay = -9;
    this.jarMesh.count = 0; this.jarMat.emissiveIntensity = 0.05;
    this.netV = new V3(); this.netPrev = null;
    this._reset();
    this.detail = '';
  }
  // everyone home, then three jellies swim about to say hello until the round starts
  _reset() {
    for (const j of this.jellies) this._home(j);
    for (let i = 0; i < 3; i++) {
      const j = this.jellies[i], a = i * 2.1;
      this._emerge(j, this.L.holes[0], Infinity, new V3(Math.cos(a) * 0.2, 0.64 + i * 0.04, PZ + Math.sin(a) * 0.2));
      j.state = 'swim';
    }
  }

  // ------------------------------------------------------------------ helpers (booth-local)
  _w(v) { return v.clone().applyMatrix4(this.root.matrixWorld); }
  _l(v) { return v.clone().applyMatrix4(this.inv); }
  _pos(j) { const t = j.thing.body.translation(); return this._l(new V3(t.x, t.y, t.z)); }
  _vel(j) { const v = j.thing.body.linvel(); return new V3(v.x, v.y, v.z).applyQuaternion(this.invQ); }
  _setVel(j, v) { const w = v.clone().applyQuaternion(this.rootQ); j.thing.body.setLinvel({ x: w.x, y: w.y, z: w.z }, true); }
  _groups(j, g) { for (const c of j.thing.body.userData.cols) c.setCollisionGroups(g); }
  // the net's hoop: centre, up axis, net rotation (booth-local)
  _net() {
    const b = this.tool.body, t = b.translation(), r = b.rotation(), q = this.invQ.clone().multiply(new Q(r.x, r.y, r.z, r.w));
    const c = this._l(new V3(t.x, t.y, t.z)).add(new V3(0, 0, -HOOP_D).applyQuaternion(q));
    return { c, q, n: new V3(0, 1, 0).applyQuaternion(q) };
  }
  // where a point sits in the net's own frame, from the hoop centre
  _inNet(p, net) {
    const rl = p.clone().sub(net.c).applyQuaternion(net.q.clone().invert());
    return Math.hypot(rl.x, rl.z) < HR - 0.008 && rl.y < 0.02 && rl.y > -BD - 0.025;
  }
  _inPool(p) { return Math.hypot(p.x, p.z - PZ) < PR - 0.004 && p.y < WY && p.y > FY - 0.06; }
  _inJar(p) { return Math.hypot(p.x - JAR.x, p.z - JAR.z) < JAR.r - 0.005 && p.y > JAR.y - 0.01 && p.y < JAR.y + JAR.h - 0.01; }

  _home(j) {
    const b = j.thing.body;
    j.state = 'home'; j.slipT = 0; j.airT = 0; j.still = 0; j.inNet = false; j.wet = true;
    this._groups(j, NORMAL);
    b.setBodyType(2, true);
    const park = this._w(new V3(-0.4 + j.i * 0.08, -0.6, PZ));
    b.setTranslation(park, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true);
    j.thing.mesh.visible = false;
  }
  _emerge(j, hole, life, at = null) {
    const b = j.thing.body, p = at || new V3(hole[0], FY + JR + 0.012, hole[1]);
    b.setBodyType(0, true);
    b.setGravityScale(0, true);
    b.setTranslation(this._w(p), true);
    b.setRotation(this.rootQ, true);
    this._setVel(j, new V3(0, 0.1, 0));
    b.wakeUp();
    j.state = 'rise'; j.clock = 0; j.life = life; j.hole = hole; j.slipT = 0; j.airT = 0; j.still = 0; j.wet = true; j.inNet = false;
    j.depth = 0.62 + ((j.i * 0.37 + (this.si || 0) * 0.23) % 1) * 0.12;
    j.thing.mesh.visible = true;
  }

  // ------------------------------------------------------------------ physics rate: swimming, the net, the jar
  _step(dt) {
    this.t += dt;
    const playing = this.state === 'play' && this.rt >= 0 && !this.ended;
    if (playing) {
      this.rt += dt;
      // the timetable (a late jelly waits for a free body)
      while (this.si < this.sched.length && this.sched[this.si].t <= this.rt) {
        const s = this.sched[this.si];
        const j = s.gold ? this.jellies[NJ] : this.jellies.slice(0, NJ).find(x => x.state === 'home');
        if (!j) break;
        if (j.state !== 'home') this._home(j);
        this._emerge(j, this.L.holes[s.hole], s.gold ? (this.L.goldLife || GOLD.life) : LIFE);
        if (s.gold) {
          const at = this._w(new V3(j.hole[0], WY + 0.25, j.hole[1]));
          this.game.audio?.play('bell', { pos: at, strength: 0.6 });
          this.game.fx?.say?.('A golden jelly!', at);
        }
        this.si++;
      }
      if (this.rt >= ROUND) this._end();
    }
    // the net
    const held = this.tool.state === 'held';
    const net = held ? this._net() : null;
    if (net) {
      if (this.netPrev) this.netV.lerp(net.c.clone().sub(this.netPrev).multiplyScalar(1 / dt), clamp(dt / 0.04, 0, 1));
      this.netPrev = net.c.clone();
      net.v = this.netV; net.speed = this.netV.length();
    } else { this.netPrev = null; this.netV?.set(0, 0, 0); }

    for (const j of this.jellies) {
      if (j.state === 'home') continue;
      j.clock += dt;
      const b = j.thing.body, p = this._pos(j);
      if (!Number.isFinite(p.x + p.y + p.z)) { this._home(j); continue; }
      if (j.slipT > 0) {
        j.slipT -= dt;
        if (j.slipT <= 0) { if (net && this._inNet(p, net)) j.slipT = 0.1; else this._groups(j, NORMAL); }
      }
      // in the jar?
      if (this._inJar(p) && (j.state !== 'swim' || !this._inPool(p))) { this._toJar(j, p); continue; }
      const inPool = this._inPool(p);
      const inNet = !!net && j.slipT <= 0 && this._inNet(p, net);
      j.inNet = inNet && net.n.y > CRADLE_NY;
      if (inNet && net.n.y <= POUR_NY) {                         // tipped over: out it falls
        j.slipT = 0.5; this._groups(j, SLIPPED); b.setGravityScale(1, true); j.inNet = false;
        continue;
      }
      if (j.inNet) {
        const lim = j.gold ? SLIP_GOLD : SLIP_V;
        if (playing && net.speed > lim) { this._slip(j, net); continue; }
        // held in the bag: it rides with the net
        b.setGravityScale(inPool ? 0 : 1, true);
        const v = this._vel(j), k = 1 - Math.exp(-dt / 0.07), tgt = net.v.clone();
        if (!inPool) tgt.y = Math.min(tgt.y, v.y);              // out of the water the bag's floor holds it up, not this
        v.lerp(tgt, k);
        this._setVel(j, v);
        j.airT = 0; j.still = 0;
        if (!j.wasNet) { j.wasNet = true; this.tool.hand?.pulse(0.3, 30); }
        continue;
      }
      j.wasNet = false;
      if (inPool) {
        if (!j.wet) { j.wet = true; const at = this._w(p); this.game.audio?.play('splash', { pos: at, strength: 0.25 }); this.game.fx?.burst?.('splash', at, this.pal.white, 0.3); }
        j.airT = 0; j.still = 0;
        b.setGravityScale(0, true);
        this._swim(j, p, dt);
        continue;
      }
      // out of the water and not in the net: it falls; resting anywhere but the pool or the jar, it goes home
      j.wet = false;
      b.setGravityScale(1, true);
      j.airT += dt;
      const sp = this._vel(j).length();
      j.still = sp < 0.05 ? j.still + dt : 0;
      if (j.still > 0.5 || j.airT > 3 || p.y < 0.25) this._lost(j, p);
    }
  }

  // the jelly's own gentle swimming: hold a depth, wander, pulse, a current, stay off the walls; sink home at the end
  _swim(j, p, dt) {
    const L = this.L, tau = j.clock, w = L.wander * (j.gold ? 1.5 : 1);
    if (j.state === 'rise' && p.y > j.depth - 0.03) j.state = 'swim';
    if (j.state === 'swim' && j.clock > j.life - SINK_T) j.state = 'sink';
    const tgt = new V3();
    const dx = p.x, dz = p.z - PZ, r = Math.hypot(dx, dz);
    if (j.state === 'sink') {
      const h = new V3(j.hole[0] - p.x, 0, j.hole[1] - p.z), hd = h.length();
      tgt.copy(h).multiplyScalar(hd > 1e-4 ? Math.min(0.13, hd * 1.6) / hd : 0);
      tgt.y = hd < 0.12 ? -0.13 : -0.03;
      if (hd < 0.06 && p.y < FY + JR + 0.05) { this._home(j); return; }
    } else {
      const ph = j.ph;
      tgt.set(
        w * (0.05 * Math.sin(0.55 * tau + ph) + 0.03 * Math.sin(1.37 * tau + 2 * ph)),
        0,
        w * (0.05 * Math.cos(0.47 * tau + 1.3 * ph) + 0.03 * Math.sin(1.11 * tau + 0.6 * ph)));
      if (L.current) tgt.add(new V3(dz, 0, -dx).multiplyScalar(L.current));
      if (r > 0.3) tgt.add(new V3(-dx, 0, -dz).multiplyScalar((r - 0.3) * 2.2 / Math.max(r, 1e-3)));
      if (j.state === 'rise') { tgt.multiplyScalar(0.3); tgt.y = 0.17; }
      else {
        const depth = j.depth + 0.03 * Math.sin(0.4 * tau + ph);
        tgt.y = clamp((depth - p.y) * 1.8, -0.12, 0.12);
        // a pulse: the bell squeezes and it rises a little
        const pp = ((tau + ph) % 1.35) / 1.35;
        if (pp < 0.22) tgt.y += 0.11 * Math.sin(pp / 0.22 * Math.PI);
      }
      if (p.y > WY - 0.05) tgt.y = Math.min(tgt.y, -0.08);
    }
    const v = this._vel(j), k = 1 - Math.exp(-dt / 0.45);
    v.lerp(tgt, k);
    this._setVel(j, v);
  }

  _slip(j, net) {
    j.slipT = 0.45; j.inNet = false; j.wasNet = false;
    this._groups(j, SLIPPED);
    this._setVel(j, net.v.clone().multiplyScalar(0.5).add(new V3(0, -0.25, 0)));
    j.thing.body.setGravityScale(1, true);
    this.slips++;
    const at = this._w(this._pos(j));
    this.game.audio?.play('drip', { pos: at, strength: 0.7 });
    this.tool.hand?.pulse(0.5, 60);
    if (this.t - this.lastSay > 1.2) { this.lastSay = this.t; this.game.fx?.say?.(j.gold ? 'Gently! The golden one is delicate.' : 'Too fast! It slipped out.', at.clone().add(new V3(0, 0.15, 0))); }
    this.log.push({ ev: 'slip', gold: j.gold, t: +(this.turnTime || 0).toFixed(2) });
  }
  _lost(j, p) {
    const at = this._w(p);
    this.game.fx?.burst?.('sparkle', at, j.color, 0.4);
    this.game.audio?.play('drip', { pos: at, strength: 0.3 });
    this.log.push({ ev: 'lost', gold: j.gold, t: +(this.turnTime || 0).toFixed(2) });
    this._home(j);
  }
  _toJar(j, p) {
    const at = this._w(new V3(JAR.x, JAR.y + JAR.h + 0.08, JAR.z));
    this._home(j);
    if (this.state !== 'play' || this.ended || this.rt < 0) return;
    const n = this.jarMesh.count;
    if (n < 12) { this.jarMesh.setColorAt(n, new THREE.Color(j.color).lerp(new THREE.Color(0xffffff), 0.15)); this.jarMesh.count = n + 1; if (this.jarMesh.instanceColor) this.jarMesh.instanceColor.needsUpdate = true; }
    this.game.audio?.play('ding', { pos: at, strength: j.gold ? 0.9 : 0.5 });
    this.game.fx?.burst?.('sparkle', at, j.color, j.gold ? 1 : 0.6);
    this.tool.hand?.pulse(0.6, 60);
    this.log.push({ ev: 'jar', gold: j.gold, t: +(this.turnTime || 0).toFixed(2) });
    if (j.gold) {
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.makeAce(at);
      this.detail = `The golden jelly! (${this.inJar} more in the jar)`;
      this.ended = true;
      this.later(1.6, () => this.clear());
      return;
    }
    this.inJar++;
    const total = Math.min(99, this.inJar * PTS);
    if (total > this.awarded) { this.award(total - this.awarded, 'jelly!', at); this.awarded = total; }
    this.jarMat.emissiveIntensity = Math.min(1.2, 0.05 + 0.13 * this.inJar);
    this.detail = `${this.inJar} jell${this.inJar === 1 ? 'y' : 'ies'} in the jar`;
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.1, PZ]) });
    this.detail = `${this.inJar} jell${this.inJar === 1 ? 'y' : 'ies'} in the jar`;
    this.later(0.8, () => { this.game.fx?.say?.(`${this.inJar} jellies!`, this.kit.toWorld([JAR.x, 1.4, JAR.z])); this.clear(); });
  }

  // ------------------------------------------------------------------ per frame: the round clock and drawing
  tick(dt) {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.15) this.toTray(tool);
    if (this.state === 'play' && this.rt < 0 && tool.state === 'held') {
      this.rt = 0;
      for (let i = 0; i < 3; i++) if (this.jellies[i].state !== 'home') this.jellies[i].life = this.jellies[i].clock + 5 + 2.5 * i;
      this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.1, PZ]) });
      this.game.fx?.say?.('Scoop the jellies!', this.kit.toWorld([0, 1.25, PZ]));
    }
    if (this.state === 'play' && this.rt >= ROUND - 5 && this.rt < ROUND && Math.floor(this.rt) !== this._lastTick) { this._lastTick = Math.floor(this.rt); this.game.audio?.play('tick', { pos: this.kit.toWorld([JAR.x, 1.0, JAR.z]) }); }
    this._draw();
  }
  idleTick() { this._draw(); }
  _draw() {
    const t = this.t;
    for (const j of this.jellies) {
      if (j.state === 'home') continue;
      const pp = ((j.clock + j.ph) % 1.35) / 1.35, sq = pp < 0.22 ? Math.sin(pp / 0.22 * Math.PI) : 0;
      let s = 1;
      if (j.state === 'rise') s = clamp(0.35 + j.clock / 0.6, 0.35, 1);
      if (j.state === 'sink') { const h = Math.hypot(j.hole[0] - j.thing.position.x, j.hole[1] - j.thing.position.z); s = clamp(0.4 + h * 4, 0.4, 1); }
      j.thing.mesh.scale.set(s * (1 + 0.1 * sq), s * (1 - 0.16 * sq), s * (1 + 0.1 * sq));
    }
    // jellies in the jar bob gently, stacked from the bottom
    const m = new THREE.Matrix4(), q = new Q(), sc = new V3(0.85, 0.85, 0.85);
    for (let i = 0; i < this.jarMesh.count; i++) {
      const a = i * 2.39996, r = i ? 0.055 : 0, y = JAR.y + 0.05 + Math.floor(i / 4) * 0.05 + 0.008 * Math.sin(t * 1.6 + i);
      q.setFromAxisAngle(new V3(0, 1, 0), a + t * 0.2);
      m.compose(new V3(JAR.x + Math.cos(a) * r, y, JAR.z + Math.sin(a) * r), q, sc);
      this.jarMesh.setMatrixAt(i, m);
    }
    this.jarMesh.instanceMatrix.needsUpdate = true;
  }

  afterThrow(item) { if (item === this.tool) this.toTray(item); }
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return this.jellies.filter(j => j.state === 'swim').map(j => j.thing.position.clone()); }

  // ------------------------------------------------------------------ a scripted player
  // Picks up the net (the round starts), picks a jelly, lowers the net into the water a little way off, slides it in
  // under the jelly and lifts straight up. With a jelly in the bag it carries it over the jar and rolls the net to tip it
  // in. Reaction, aim, steadiness and carrying speed come from skill.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', sgn = this.side || 1;
    const g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = bySkill(skill, BOT[key]);
    P.allow = clamp(P.allow, 0, 1); P.gold = clamp(P.gold, 0, 1);
    const sh = new V3(0.15 * sgn, 1.3, STAND);
    const handFor = (c, roll = 0) => {
      const yaw = Math.atan2(-(c.x - sh.x), -(c.z - sh.z)), q = ry(yaw).multiply(rz(roll));
      return { p: c.clone().sub(new V3(0, 0, -HOOP_D).applyQuaternion(q)), q, yaw };
    };
    await d.grab(side, this.tool, this.kit.toWorld([0.2 * sgn, 1.1, STAND - 0.05]));
    const hoop = this._net().c;
    const start = new V3(0.08 * sgn, WY + 0.14, PZ + 0.22);
    let phase = 'go', pt = 0, target = null, dir = null, err = null, roll = 0, carryV = P.carry, wait = P.react, lastIn = false;
    const pourOff = new V3();
    const pickTarget = () => {
      const cands = this.jellies.filter(j => (j.state === 'swim' || (j.state === 'rise' && j.thing.position.y > this.root.position.y + 0.56)) && !j.inNet)
        .map(j => { const p = this._pos(j); return [j, p]; })
        .filter(([, p]) => Math.hypot(p.x, p.z - PZ) < 0.4 && p.z > -0.86)
        .map(([j, p]) => [j, p, -Math.hypot(p.x - hoop.x, p.z - hoop.z) - (j.clock > j.life - SINK_T - 1 ? 0.3 : 0) + (j.gold ? 2 * P.gold : 0)])
        .sort((a, b) => b[2] - a[2]);
      return cands[0] || null;
    };
    await d.custom(side, (h, t, dt) => {
      if (!alive()) return true;
      pt += dt;
      let goal = null, lim = P.speed;
      if (phase === 'go') { goal = start; if (hoop.distanceTo(start) < 0.02) { phase = 'choose'; pt = 0; } }
      else if (phase === 'choose') {
        goal = new V3(hoop.x, Math.max(hoop.y, WY + 0.06), hoop.z);
        if (pt > wait) {
          const c = pickTarget();
          if (c) {
            const [j, p] = c;
            target = j; err = new V3(P.aim * g(), 0, P.aim * g());
            // come in from the side nearest the net, but never from outside the pool
            dir = new V3(hoop.x - p.x, 0, hoop.z - p.z); if (dir.length() < 0.05) dir.set(0, 0, 1); dir.normalize();
            const entry = p.clone().addScaledVector(dir, 0.17);
            if (Math.hypot(entry.x, entry.z - PZ) > PR - 0.13) dir.set(-p.x, 0, PZ - p.z).normalize();
            phase = 'above'; pt = 0;
          }
        }
      } else if (phase === 'above' || phase === 'down' || phase === 'slide') {
        const p = this._pos(target), v = this._vel(target);
        if (target.state === 'home' || target.state === 'sink' || !this._inPool(p)) { phase = 'choose'; pt = 0; wait = P.react * 0.5; }
        else {
          const depth = Math.max(FY + BD + 0.03, p.y - 0.11);
          const entry = p.clone().addScaledVector(dir, 0.17); entry.y = depth;
          if (phase === 'above') { goal = entry.clone(); goal.y = WY + 0.05; if (Math.hypot(hoop.x - goal.x, hoop.z - goal.z) < 0.03) { phase = 'down'; pt = 0; } }
          else if (phase === 'down') { goal = entry; lim = P.speed * 0.6; if (hoop.distanceTo(entry) < 0.02) { phase = 'slide'; pt = 0; } }
          else {
            goal = p.clone().addScaledVector(v, 0.3).add(err); goal.y = depth; lim = P.speed * 0.55;
            if (Math.hypot(hoop.x - goal.x, hoop.z - goal.z) < 0.015) { phase = 'lift'; pt = 0; }
          }
          if (pt > 4) { phase = 'choose'; pt = 0; wait = 0.2; }
        }
      } else if (phase === 'lift') {
        goal = hoop.clone(); goal.y = WY + 0.12; lim = P.lift;
        if (hoop.y >= WY + 0.11) {
          const caught = this.jellies.find(j => j.inNet);
          if (caught) {
            phase = 'carry'; pt = 0; target = caught;
            carryV = Math.max(0.2, (P.carry + P.carrySd * g()) * (caught.gold ? P.goldCare : 1));
            const yaw = handFor(new V3(JAR.x, JAR.y + JAR.h + 0.13, JAR.z)).yaw;
            pourOff.set(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(-0.065 * P.allow).add(new V3(P.pour * g(), 0, P.pour * g()));
          } else { phase = 'choose'; pt = 0; wait = P.react * 0.6; }
        }
      } else if (phase === 'carry') {
        const top = new V3(JAR.x, JAR.y + JAR.h + 0.13, JAR.z).add(pourOff);
        goal = hoop.y < top.y - 0.03 ? new V3(hoop.x, top.y, hoop.z) : top; lim = carryV;
        if (!this.jellies.some(j => j.inNet)) { phase = 'choose'; pt = 0; wait = P.react; }
        else if (hoop.distanceTo(top) < 0.015) { phase = 'pour'; pt = 0; }
      } else if (phase === 'pour') {
        goal = hoop.clone();
        roll = pt < 0.4 ? 1.95 * pt / 0.4 : pt < 0.75 ? 1.95 : Math.max(0, 1.95 * (1 - (pt - 0.75) / 0.3));
        if (pt > 1.1) { roll = 0; phase = 'go2'; pt = 0; }
      } else if (phase === 'go2') { goal = start; if (hoop.distanceTo(start) < 0.03 || pt > 1.5) { phase = 'choose'; pt = 0; wait = P.react; } }
      if (goal) {
        const dv = goal.clone().sub(hoop), L = dv.length(), step = lim * dt;
        if (L > step) hoop.addScaledVector(dv, step / L); else hoop.copy(goal);
      }
      hoop.y = Math.max(hoop.y, FY + BD + 0.02);
      const hp = handFor(hoop, roll);
      h.pos.copy(this.kit.toWorld(hp.p)); h.quat.copy(this.rootQ).multiply(hp.q);
      h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      void lastIn;
      return false;
    });
  }
}

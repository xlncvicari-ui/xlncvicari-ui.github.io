// BONSAI TRIM: a little pine in a shallow pot on a stand, with cloud-shaped pads of needles on curving branches. Here and
// there a glowing overgrown shoot sticks out of a pad, spoiling its shape. Pick up the trimming scissors (grip), put the
// blades round a shoot's stem and squeeze the trigger: snip. Trim every glowing shoot before the incense stick burns
// down, and cut nothing healthy.
// Real-life trick (bonsai pruning): cut the stem just outside the pad, never inside it. Find the shoot's base with your
// eyes first, bring the open blades in along the stem from outside, and make one clean snip. Poking the blades into the
// pad catches healthy needles, and snipping in a hurry clips the healthy tufts that sit beside the shoots.
// Here: a snip cuts what is right between the blades (a 1.6 cm reach round the cutting point). On a shoot's stem outside
// the pad: the shoot falls. Blades deep inside a pad, or on one of the small healthy tufts: you cut healthy growth.
// A snip at nothing just clicks. The layout's tree is the same every turn.
// A clean cut is in the lower half of the stem; a cut higher up leaves a stub (a tenth of a shoot's points).
// Points: the shoots you trim, out of 99; each healthy cut costs 20. ACE: every shoot trimmed clean (no stubs) and
// nothing healthy cut.
// Layouts: Windswept Pine (shoots on the front and sides of the pads), Crowded Pads (shoots each tucked beside a
// healthy tuft), Round the Back (some shoots grow out of the back of the tree: reach round behind it).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { ZenDecor } from './zen-decor.js';

const STAND = 0.35;
const TZ = STAND - 0.62, POT_Y = 0.9;        // the tree's centre z, the top of the pot
const CUT = new V3(0, 0, -0.125);            // the cutting point between the blades (scissor frame, grip at the origin)
const REACH = 0.016, TUFT_R = 0.021, FLAT = 0.55, ROUND = 40, HEALTHY = 20;
const CLEAN = 0.5, STUB = 0.1;               // a cut in the shoot's lower half is clean; higher leaves a stub (0.1 of a shoot)
// pads: [x, y, z, r] (squashed spheres). shoots: [pad, dx, dy, dz, length]. tufts: [pad, dx, dy, dz]
const PADS = [[-0.17, 1.06, 0.0, 0.095], [0.17, 1.13, 0.02, 0.09], [-0.07, 1.25, -0.03, 0.085], [0.09, 1.33, 0.0, 0.075], [0.0, 1.42, -0.01, 0.06]];
const LAYOUTS = [
  { name: 'Windswept Pine', pads: PADS,
    shoots: [[0, -1, 0.3, 0.4, 0.062], [0, 0.2, 0.8, 0.6, 0.058], [1, 1, 0.2, 0.3, 0.06], [1, 0.1, -0.2, 1, 0.056], [2, -0.6, 0.6, 0.5, 0.056], [3, 0.9, 0.5, 0.4, 0.056], [4, 0.2, 1, 0.3, 0.052]],
    tufts: [[0, -0.6, 0.6, 0.9], [1, 0.8, 0.5, 0.8], [2, 0.3, 0.6, 1], [3, 0.2, 0.9, 0.7], [0, -0.9, -0.3, 0.6]] },
  { name: 'Crowded Pads', pads: PADS,
    shoots: [[0, -0.9, 0.4, 0.5, 0.066], [0, 0.3, 0.6, 0.9, 0.062], [1, 0.9, 0.4, 0.5, 0.066], [1, -0.1, 0.3, 1, 0.062], [2, -0.8, 0.3, 0.6, 0.062], [2, 0.4, 0.8, 0.6, 0.06], [3, 0.6, 0.3, 0.9, 0.062]],
    tufts: [[0, -0.6, 0.6, 0.7], [0, 0.0, 0.4, 1], [1, 0.9, 0.1, 0.8], [1, 0.3, 0.5, 1], [2, -0.9, 0.0, 0.7], [2, 0.0, 0.9, 0.7], [3, 0.9, 0.5, 0.6], [4, 0.1, 0.9, 0.8]] },
  { name: 'Round the Back', pads: PADS,
    shoots: [[0, -0.8, 0.4, 0.6, 0.062], [1, 0.9, 0.3, 0.5, 0.062], [3, 0.3, 0.6, 0.9, 0.058], [0, -0.4, 0.4, -1, 0.066], [1, 0.4, 0.3, -1, 0.066], [2, -0.2, 0.5, -1, 0.062], [4, 0.1, 0.6, -0.9, 0.056]],
    tufts: [[0, -0.3, 0.7, -0.8], [1, 0.8, 0.4, -0.7], [2, 0.4, 0.5, -0.9], [0, -0.5, 0.6, 0.9], [3, 0.8, 0.5, 0.5]] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted trimmers: aim error at the cut (m), hand speed (m/s), a look before each snip (s), extra time to reach round
// behind the tree (s), chance to snip a healthy tuft by mistake (per shoot), how deep into the stem they aim (0 base, 1 tip)
const BOT = { aim: [0.017, 0.012, 0.0075], speed: [0.3, 0.45, 0.6], look: [1.2, 0.75, 0.4], round: [2.0, 1.0, 0.6], oops: [0.1, 0.04, 0.01], along: [0.45, 0.3, 0.27] };

export default class Bonsai extends Booth {
  static info = {
    id: 'bonsai', name: 'Bonsai Trim', icon: 'tree',
    how: 'Snip the glowing shoots with the scissors (squeeze the trigger). Cut nothing healthy.', ace: 'Every shoot trimmed, nothing healthy cut',
    tip: 'Cut the stem just outside the pad. Blades in the pad catch healthy needles.',
    items: 1, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    const sand = p.sand ?? p.cream, stone = p.stone ?? p.metal, dark = (c, f = 0.82) => new THREE.Color(c).multiplyScalar(f).getHex();
    const bark = new THREE.Color(p.wood).lerp(new THREE.Color(p.dark), 0.45).getHex(), needle = new THREE.Color(p.green).lerp(new THREE.Color(p.dark), 0.25).getHex();
    const zd = new ZenDecor(this, 4201 + this.variant);
    // ---- raked sand, a stand of pale wood, the shallow pot with moss
    k.cyl(1.1, 1.13, 0.03, [0, 0.115, TZ + 0.1], sand, { seg: 40, ground: false });
    for (const r of [0.75, 0.88, 1.0]) k.torus(r, 0.005, [0, 0.131, TZ + 0.1], dark(sand, 0.9), { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 3, ground: false });
    k.box(0.5, 0.05, 0.36, [0, 0.8, TZ], p.wood, { collide: true, mat: 'wood' });
    for (const [x, z] of [[-0.21, -0.14], [0.21, -0.14], [-0.21, 0.14], [0.21, 0.14]]) k.box(0.05, 0.66, 0.05, [x, 0.46, TZ + z], dark(p.wood), {});
    k.box(0.42, 0.075, 0.26, [0, POT_Y - 0.0375, TZ], p.trim, { collide: true, mat: 'stone' });
    k.box(0.44, 0.012, 0.28, [0, POT_Y - 0.006, TZ], dark(p.trim), {});
    k.box(0.39, 0.012, 0.23, [0, POT_Y + 0.004, TZ], new THREE.Color(p.green).lerp(new THREE.Color(sand), 0.35).getHex(), { ground: false });
    for (const [x, z, s] of [[0.13, 0.05, 0.03], [0.15, -0.06, 0.02], [-0.12, 0.07, 0.022]]) k.sphere(s, [x, POT_Y + 0.008, TZ + z], stone, { seg: 8, scale: [1.3, 0.6, 1] });
    // ---- the tree: a curving trunk, branches out to each pad, the pads (needles, a darker underside)
    const trunk = [[0, POT_Y, 0], [0.03, 1.02, 0.01], [-0.03, 1.13, -0.01], [0.02, 1.24, 0], [0.0, 1.38, -0.01]];
    for (let i = 0; i < trunk.length - 1; i++) this._limb(trunk[i], trunk[i + 1], 0.034 - i * 0.006, bark);
    const pads = this.pads = L.pads.map(([x, y, z, r]) => ({ c: new V3(x, y, TZ + z), r }));
    pads.forEach((pd, i) => {
      const from = trunk[Math.min(trunk.length - 1, Math.round(clamp((pd.c.y - POT_Y) / 0.13, 1, 4)))];
      this._limb(from, [pd.c.x * 0.75, pd.c.y - 0.02, pd.c.z - TZ], 0.013, bark);
      k.sphere(pd.r, pd.c.toArray(), needle, { seg: 16, scale: [1, FLAT, 1] });
      k.sphere(pd.r * 0.92, [pd.c.x, pd.c.y - pd.r * 0.12, pd.c.z], dark(needle, 0.7), { seg: 14, scale: [1, FLAT * 0.8, 1] });
      for (let j = 0; j < 5; j++) { const a = j * 1.26 + i; k.sphere(pd.r * 0.42, [pd.c.x + Math.cos(a) * pd.r * 0.62, pd.c.y + pd.r * FLAT * 0.45, pd.c.z + Math.sin(a) * pd.r * 0.62], new THREE.Color(needle).lerp(new THREE.Color(p.green), 0.4).getHex(), { seg: 8, scale: [1, 0.6, 1] }); }
    });
    // ---- a stone lantern and the incense holder (a stick that burns down through the round)
    zd.toro(-0.8, TZ - 0.1, 0.85);
    // ---- round six: the zen garden behind (gate, raked sand, bamboo, the Jupiter window), trim on the stand
    zd.zenBack({ rocks: [[-0.45, -1.7, 0.12], [0.5, -1.62, 0.1]] });
    zd.trim({ y: 0.77, z: TZ + 0.185, x0: -0.24, x1: 0.24, rope: false });
    zd.stepStones([[-0.55, 0.32, 0.12], [0.6, 0.25, 0.1], [0.98, 0.0, 0.09]]);
    k.cyl(0.05, 0.05, 0.03, [0.3, 0.84, TZ + 0.1], p.metal, { seg: 14 });
    this.stick = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 1, 5).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: p.accent }));
    this.stick.position.set(0.3, 0.855, TZ + 0.1); this.root.add(this.stick);
    this.ember = new THREE.Mesh(new THREE.SphereGeometry(0.004, 6, 4), new THREE.MeshBasicMaterial({ color: p.bulb }));
    this.root.add(this.ember);

    // ---- shoots (glowing, instanced) and healthy tufts (instanced): both can be cut and fall
    const surf = (pd, dx, dy, dz) => { const d = new V3(dx, dy, dz).normalize(), s = 1 / Math.hypot(d.x / pd.r, d.y / (pd.r * FLAT), d.z / pd.r); return { base: pd.c.clone().addScaledVector(d, s * 0.96), d }; };
    this.shoots = L.shoots.map(([pi, dx, dy, dz, len], i) => { const { base, d } = surf(pads[pi], dx, dy, dz); return { i, base, d, len, tip: base.clone().addScaledVector(d, len), cut: false, fall: -1 }; });
    this.tufts = L.tufts.map(([pi, dx, dy, dz], i) => { const { base, d } = surf(pads[pi], dx, dy, dz); return { i, c: base.clone().addScaledVector(d, 0.012), d, cut: false, fall: -1 }; });
    const shootGeo = merged([
      { geom: new THREE.CylinderGeometry(0.0025, 0.0035, 1, 5).translate(0, 0.5, 0), color: p.bulb2 },
      ...[0.55, 0.75, 0.95].map((y, j) => ({ geom: new THREE.SphereGeometry(0.11, 6, 4), color: p.yellow, pos: [(j - 1) * 0.06, y, (j % 2) * 0.05], scale: [0.6, 1, 0.6], glow: true })),
    ]);
    this.shootMesh = new THREE.InstancedMesh(shootGeo, new THREE.MeshBasicMaterial({ vertexColors: true }), this.shoots.length);
    this.tuftMesh = new THREE.InstancedMesh(merged([0, 1, 2].map(j => ({ geom: new THREE.SphereGeometry(0.012, 8, 6), color: new THREE.Color(p.green).lerp(new THREE.Color(p.white), 0.15).getHex(), pos: [Math.cos(j * 2.1) * 0.008, j * 0.003, Math.sin(j * 2.1) * 0.008] }))), this.game.material(0, 'vertex'), this.tufts.length);
    for (const m of [this.shootMesh, this.tuftMesh]) { m.frustumCulled = false; this.root.add(m); }
    this.t = 0;
    this._reset();
  }
  _limb(a, b, r, color) {
    const A = new V3(a[0], a[1], TZ + a[2]), B = new V3(b[0], b[1], TZ + b[2]), d = B.clone().sub(A), len = d.length();
    const q = new Q().setFromUnitVectors(new V3(0, 1, 0), d.normalize()), e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    this.kit.cyl(r * 0.8, r, len, A.clone().add(B).multiplyScalar(0.5).toArray(), color, { seg: 8, rot: [e.x, e.y, e.z] });
  }

  // ------------------------------------------------------------------ the scissors (a tool)
  makeItem() {
    const p = this.pal, steel = p.metal;
    const geo = merged([
      { geom: new THREE.TorusGeometry(0.022, 0.006, 6, 16), color: p.accent, pos: [-0.018, 0, 0.01], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.022, 0.006, 6, 16), color: p.accent, pos: [0.018, 0, 0.01], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.012, 0.008, 0.06), color: steel, pos: [-0.009, 0, -0.035], rot: [0, -0.25, 0] },
      { geom: new THREE.BoxGeometry(0.012, 0.008, 0.06), color: steel, pos: [0.009, 0, -0.035], rot: [0, 0.25, 0] },
      { geom: new THREE.CylinderGeometry(0.007, 0.007, 0.016, 10), color: p.gold, pos: [0, 0, -0.065] },
      // round six: shanks from the loops to the pivot, a domed brass rivet both sides, cord wraps on the loops
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.008, 0.007, 0.05), color: new THREE.Color(p.accent).multiplyScalar(0.8).getHex(), pos: [s * 0.01, 0, -0.03], rot: [0, s * 0.3, 0] })),
      ...[-1, 1].map(s => ({ geom: new THREE.SphereGeometry(0.0065, 10, 6), color: p.gold, pos: [0, s * 0.008, -0.065], scale: [1, 0.5, 1] })),
      ...[-1, 1].flatMap(s => [-0.6, 0, 0.6].map(u => { const a = u + (s < 0 ? Math.PI : 0); return { geom: new THREE.TorusGeometry(0.0068, 0.0018, 4, 8), color: p.cream, pos: [s * 0.018 + Math.cos(a) * 0.022, 0, 0.01 + Math.sin(a) * 0.022], rot: [0, -a, 0] }; })),
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 0.86, TZ + 0.2], [{ type: 'box', hx: 0.03, hy: 0.01, hz: 0.08, pos: new V3(0, 0, -0.05) }], { mat: 'metal', mass: 0.1 });
    // the blades: two meshes that open and close round the pivot
    const blade = new THREE.ConeGeometry(0.007, 0.095, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.0475).scale(1, 0.5, 1);
    this.blades = [-1, 1].map(s => { const m = new THREE.Mesh(blade, this.game.material(steel, 'metal')); m.position.set(0, s * 0.002, -0.065); t.mesh.add(m); return { m, s }; });
    this.tool = this.item(t, { kind: 'scissors', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.08 });
    return this.tool;
  }
  _buildTray() { return new THREE.Group(); }
  slotPos() { return this.kit.toWorld([0, 0.835, TZ + 0.15]); }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }

  // ------------------------------------------------------------------ a turn
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this._reset();
    this.detail = '';
  }
  _reset() {
    this.rt = -1; this.ended = false; this.healthy = 0; this.snips = 0; this.heldT = 0; this.close = 0; this.awarded = 0; this.lastSay = -9;
    for (const s of this.shoots) { s.cut = false; s.fall = -1; s.stub = false; }
    for (const s of this.tufts) { s.cut = false; s.fall = -1; }
    this._draw(0);
  }
  get trimmed() { return this.shoots.filter(s => s.cut).length; }
  get share() { return this.shoots.reduce((t, s) => t + (s.cut ? (s.stub ? STUB : 1) : 0), 0); }
  cutPoint() {
    const it = this.tool, p = new V3(), q = new Q();
    if (it.state === 'held' && it.hand) it._target(it.hand, p, q); else { p.copy(it.position); q.copy(it.quaternion); }
    return CUT.clone().applyQuaternion(q).add(p).applyMatrix4(this.inv);
  }
  _inPad(p) { return this.pads.some(pd => Math.hypot((p.x - pd.c.x) / pd.r, (p.y - pd.c.y) / (pd.r * FLAT), (p.z - pd.c.z) / pd.r) < 0.98); }

  tick(dt) {
    this.t += dt;
    const it = this.tool, h = it.hand, play = this.state === 'play' && !this.ended;
    if (it.state === 'held' && h) {
      if (h.holdBtn === 'trigger') h.holdBtn = 'grip';   // picked up with the trigger: it stays in your hand, the trigger snips
      this.heldT += dt;
      if (play && this.rt < 0) { this.rt = 0; this.game.audio?.play('bell', { pos: this.kit.toWorld([0.3, 1.0, TZ + 0.1]), strength: 0.3 }); }
      if (play && this.heldT > 0.15 && h.down('trigger')) this._snip(h);
    } else this.heldT = 0;
    if (play && this.rt >= 0) { this.rt += dt; if (this.rt >= ROUND) this._end(); }
    this._draw(dt);
  }
  idleTick(dt) { this.t += dt; this._draw(dt); }

  _snip(h) {
    this.snips++; this.close = 1;
    const c = this.cutPoint(), at = this.kit.toWorld(c);
    this.game.audio?.play('tick', { pos: at, strength: 0.6 });
    // the nearest thing between the blades: a shoot's stem (outside its pad), a healthy tuft, or the pad itself
    let best = null, bd = REACH;
    for (const s of this.shoots) {
      if (s.cut) continue;
      const u = clamp(c.clone().sub(s.base).dot(s.d), 0, s.len), d = s.base.clone().addScaledVector(s.d, u).distanceTo(c);
      if (d < bd) { bd = d; best = { kind: 'shoot', s, stub: u > s.len * CLEAN }; }
    }
    for (const t of this.tufts) { if (!t.cut) { const d = t.c.distanceTo(c); if (d < Math.min(bd, TUFT_R)) { bd = d; best = { kind: 'tuft', s: t }; } } }
    if (this._inPad(c)) best = { kind: 'pad' };
    if (!best) { h.pulse(0.1, 15); return; }
    if (best.kind === 'shoot') {
      best.s.cut = true; best.s.fall = 0; best.s.stub = best.stub;
      h.pulse(0.45, 35);
      if (best.stub && this.t - this.lastSay > 1.2) { this.lastSay = this.t; this.game.fx?.say?.('A stub is left: cut lower, by the pad', at.clone().add(new V3(0, 0.15, 0))); }
      this.game.fx?.burst?.('sparkle', at, this.pal.bulb2, 0.35);
      const total = Math.min(99, Math.round(99 * this.share / this.shoots.length));
      if (total > this.awarded) this.award(total - this.awarded, '', at.clone().add(new V3(0, 0.12, 0)));
      this.awarded = Math.max(this.awarded, total);
      this.log.push({ ev: 'shoot', t: +this.turnTime.toFixed(2) });
      if (this.trimmed === this.shoots.length) this._end();
    } else {
      if (best.kind === 'tuft') { best.s.cut = true; best.s.fall = 0; }
      this.healthy++;
      h.pulse(0.8, 90);
      this.game.audio?.play('nope', { pos: at, strength: 0.4 });
      this.game.fx?.burst?.('dust', at, this.pal.green, 0.4);
      if (this.t - this.lastSay > 1.2) { this.lastSay = this.t; this.game.fx?.say?.(best.kind === 'pad' ? 'Oops, into the pad! Cut just outside it' : 'Oops, that tuft was healthy', at.clone().add(new V3(0, 0.15, 0))); }
      this.log.push({ ev: 'healthy', kind: best.kind, t: +this.turnTime.toFixed(2) });
    }
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    const n = this.shoots.length, cut = this.trimmed, stubs = this.shoots.filter(s => s.cut && s.stub).length;
    const total = clamp(Math.round(99 * this.share / n) - HEALTHY * this.healthy, 0, 99);
    if (total < this.awarded) this.points += total - this.awarded;        // healthy cuts come off at the end
    this.detail = `${cut} of ${n} shoots${stubs ? ` (${stubs} with a stub)` : ''}${this.healthy ? `, ${this.healthy} healthy cut${this.healthy > 1 ? 's' : ''}` : ''}`;
    const at = this.kit.toWorld([0, 1.6, TZ]);
    if (cut === n && !stubs && !this.healthy) {
      this.makeAce(at);
      this.game.fx?.burst?.('sparkle', this.kit.toWorld([0, 1.25, TZ]), this.pal.gold);
      this.detail = 'A perfect trim! ' + this.detail;
    } else this.game.fx?.say?.(this.detail, at);
    this.later(1.0, () => this.clear());
  }

  _draw(dt) {
    const m = new THREE.Matrix4(), q = new Q(), Y = new V3(0, 1, 0), hide = new THREE.Matrix4().makeScale(0, 0, 0);
    const put = (mesh, i, s, pos, dir, scale) => {
      if (s.cut && s.fall < 0) { mesh.setMatrixAt(i, hide); return; }
      const p = pos.clone(), qq = q.setFromUnitVectors(Y, dir).clone();
      if (s.cut) {
        s.fall += dt;
        p.y -= 4.9 * s.fall * s.fall; qq.multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), s.fall * 4));
        if (s.fall > 0.7 || p.y < POT_Y - 0.05) { s.fall = -1; mesh.setMatrixAt(i, hide); return; }
      }
      m.compose(p, qq, scale); mesh.setMatrixAt(i, m);
    };
    const sway = 1 + 0.04 * Math.sin(this.t * 1.3);
    this.shoots.forEach((s, i) => put(this.shootMesh, i, s, s.base, s.d, new V3(s.len * sway, s.len, s.len * sway)));
    this.tufts.forEach((s, i) => put(this.tuftMesh, i, s, s.c, s.d, new V3(1, 1, 1)));
    this.shootMesh.instanceMatrix.needsUpdate = true; this.tuftMesh.instanceMatrix.needsUpdate = true;
    // the incense stick burns down
    const left = this.rt < 0 ? 1 : clamp(1 - this.rt / ROUND, 0, 1), L = 0.02 + 0.2 * left;
    this.stick.scale.set(1, L, 1);
    this.ember.position.set(0.3, 0.855 + L, TZ + 0.1);
    this.ember.material.color.set(left < 0.15 && Math.floor(this.t * 2) % 2 ? this.pal.red : this.pal.bulb);
    // the blades: snap shut on a snip, ease open again
    this.close = Math.max(0, this.close - dt * 5);
    for (const b of this.blades || []) b.m.rotation.y = b.s * 0.32 * (1 - this.close);
  }

  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return this.shoots.filter(s => !s.cut).map(s => this.kit.toWorld(s.base.clone().addScaledVector(s.d, s.len * 0.4))); }

  // ------------------------------------------------------------------ a scripted trimmer
  // Picks up the scissors, then shoot by shoot (nearest next): a look, the open blades brought in along the stem from
  // outside, one snip. A snip that didn't take gets a second, more careful try. Reaching round the back takes longer;
  // a young trimmer now and then snips a healthy tuft by mistake.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    await d.grab(side, this.tool, this.kit.toWorld([0.12 * (this.side || 1), 1.1, STAND - 0.2]));
    const poseFor = (pt, dir) => {           // blades pointing along dir, cutting point at pt (booth-local)
      const q = this.rootQ.clone().multiply(new Q().setFromUnitVectors(new V3(0, 0, -1), dir.clone().normalize()));
      return { pos: this.kit.toWorld(pt).sub(CUT.clone().applyQuaternion(q)), q };
    };
    const go = async (pt, dir, extra) => {
      const { pos, q } = poseFor(pt, dir), h = d.hand(side);
      const dist = h.pos.distanceTo(pos);
      await d.move(side, pos, Math.max(0.25, dist / P.speed) + extra, q);
      await d.wait(side, P.look * (0.6 + 0.8 * rnd()));
      await d.set(side, 'trigger', 1); await d.wait(side, 0.1); await d.set(side, 'trigger', 0); await d.wait(side, 0.1);
    };
    let at = this.cutPoint();
    while (alive()) {
      const left = this.shoots.filter(s => !s.cut);
      if (!left.length) break;
      left.sort((a, b) => a.base.distanceTo(at) - b.base.distanceTo(at));
      const s = left[0], back = s.d.z < -0.3;
      if (rnd() < P.oops) {
        const t = this.tufts.filter(x => !x.cut).sort((a, b) => a.c.distanceTo(s.base) - b.c.distanceTo(s.base))[0];
        if (t) await go(t.c.clone(), t.d.clone().negate(), 0);
        if (!alive()) return;
      }
      for (let tries = 0; tries < 3 && !s.cut && alive(); tries++) {
        const along = clamp(P.along + g() * 0.05, 0.05, 0.95), err = new V3(g(), g(), g()).multiplyScalar(P.aim * (tries ? 0.6 : 1));
        const pt = s.base.clone().addScaledVector(s.d, s.len * along).add(err);
        await go(pt, s.d.clone().negate().add(new V3(0, -0.4, back ? 0 : -0.6)), back && !tries ? P.round : 0);
      }
      at = s.base;
    }
  }
}

// TREBUCHET: a tabletop siege engine from the Arsenale's model shop, cocked and waiting on a workbench in front of you,
// and a little stone tower standing out on the lake with a gold flag on top. Three moves make a shot:
//  1. LOAD: take a stone from the tray and lay it in the sling's pouch at the end of the long arm (it settles in).
//  2. WEIGH: drop brass counterweights into the box that hangs from the short arm. Six weights on the shelf: two big
//     (4), two middle (2), two small (1), so any total from 0 to 14. More weight, more range. Lift one out to lose range.
//  3. FIRE: pull the release pin on the right of the frame (take its ring and yank). The box drops, the arm whips over,
//     the sling lets go and the stone sails out over the water. The engine winds itself back for the next stone.
// Real-life trick (what siege engineers did): range is set by the counterweight, never by aim, and you find it by
// ranging shots: note the total, watch where it lands, then add or take away a little. Write your total down in your
// head and change one weight at a time. On a moving target, fire on a count: the stone takes the same time every shot.
// Points (4 stones): a stone that hits the tower scores by where: the battlements 22, the middle 16, the foot 10; a
// stone that splashes within 70 cm of it 4. A stone through the flag counts as battlements, and with a later stone
// knocking the flag off pays 10 more. Capped at 99.
// ACE: knock the gold flag off the tower with your first stone (read the range buoys: they mark where totals of 4, 8
// and 12 come down on the water, with one, two and three white bands).
// Layouts: HARBOUR TOWER (a tower standing still on a rock); TOWER RAFT (the tower rides a raft that glides slowly
// across in front of you: fire so it arrives when the raft is dead ahead); TURNING ISLE (a little island turns slowly
// with two towers on it, the flag on the far one: fire when it comes round in front).
// Everyone stands on the same spot (the bench has to be in reach); the throw lines don't change this booth.
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { GROUP_HELD } from '../core/phys.js';
import { Booth } from './base.js';
import * as TD from './titan-canal-deco.js';

const STAND = 0.5, TOP = 0.82;                              // where you stand; the bench top
const PIV = new V3(0, 1.2, -0.1), LONG = 0.42, SHORT = 0.14;  // the arm's pivot and lengths
const COCK = -0.6435, FLING = 1.55, SWING = 0.38, WIND = 1.3;  // arm angles (rad, from +z toward +y), swing and rewind times
const REL = new V3(0, 1.62, -0.28);                         // where the sling lets the stone go
const PITCH = 0.785, V0 = 4.0, KV = 0.27;                   // launch angle; speed = V0 + KV * (weight units)
const UNITS = [4, 4, 2, 2, 1, 1], STONES = 4;
const STONE_R = 0.035, LOAD_R = 0.11, BOX_R = 0.16, YANK = 0.1;
const WATER = 0.12;
const AX = new V3(1, 0, 0);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const armDir = a => new V3(0, Math.sin(a), Math.cos(a));

// towers: base y, height, radius, and where they are (a function of time for the moving ones; booth-local)
const LAYOUTS = [
  { name: 'Harbour Tower', towers: [{ h: 0.82, r: 0.24, flag: true, at: () => new V3(0, 0.15, -4.75) }] },
  { name: 'Tower Raft', raft: true, towers: [{ h: 0.78, r: 0.24, flag: true, at: t => new V3(0.9 * Math.sin(2 * Math.PI * t / 9), 0.17, -4.6) }] },
  { name: 'Turning Isle', isle: { z: -5.0, R: 0.55, T: 8 }, towers: [
    { h: 0.7, r: 0.22, flag: false, ph: Math.PI }, { h: 0.86, r: 0.22, flag: true, ph: 0 }] },
];

export default class Trebuchet extends Booth {
  static info = {
    id: 'trebuchet', name: 'Trebuchet', icon: 'tower',
    how: 'Lay a stone in the sling, drop weights in the box (more weight, more range), pull the pin.', ace: 'Knock the gold flag off with your first stone',
    items: STONES + UNITS.length, shell: { lane: true, w: 4, d: 7.2 }, settleMax: 3.5, wrap: 1.2, throwZ: -30, tray: 'side',
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]);
    // the bench
    k.box(0.8, 0.05, 0.6, [0, TOP - 0.025, -0.02], p.wood, { collide: true, mat: 'wood' });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.06, TOP - 0.05, 0.06, [sx * 0.34, (TOP - 0.05) / 2, -0.02 + sz * 0.25], p.deck, { collide: true, mat: 'wood' });
    k.box(0.72, 0.03, 0.1, [0, TOP + 0.015, 0.2], p.trim, {});                         // the weights' shelf
    // the frame: two A-frames and an axle; the trough the sling lies in
    for (const s of [-1, 1]) {
      k.box(0.035, 0.5, 0.035, [s * 0.09, TOP + 0.21, PIV.z + 0.12], p.wood, { rot: [-0.45, 0, 0] });
      k.box(0.035, 0.5, 0.035, [s * 0.09, TOP + 0.21, PIV.z - 0.12], p.wood, { rot: [0.45, 0, 0] });
      k.box(0.035, 0.035, 0.5, [s * 0.09, TOP + 0.03, PIV.z], p.wood, {});
    }
    k.cyl(0.015, 0.015, 0.24, [PIV.x, PIV.y, PIV.z], p.metal, { rot: [0, 0, Math.PI / 2], seg: 8 });
    k.box(0.08, 0.02, 0.3, [0, TOP + 0.04, 0.12], p.deck, {});
    // the release pin's post on the right
    k.box(0.03, 0.18, 0.03, [0.17, TOP + 0.09, 0.0], p.wood, {});
    this.buildLake();
    this.buildDecor();
    // the moving parts: the arm (with the sling), the box, the pin ring
    const vm = this.game.material(0, 'vertex');
    this.arm = new THREE.Mesh(merged([
      { geom: new THREE.BoxGeometry(0.035, 0.035, LONG + SHORT), color: p.wood, pos: [0, 0, (LONG - SHORT) / 2] },
      { geom: new THREE.CylinderGeometry(0.022, 0.022, 0.05, 10), color: p.metal, rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.SphereGeometry(0.014, 8, 6), color: p.gold, pos: [0, 0, LONG] },
      // round six: iron straps and gilt bands on the arm
      ...[-0.1, 0.06, 0.2, 0.34].map((z, i) => ({ geom: new THREE.BoxGeometry(0.039, 0.039, 0.012), color: i % 2 ? p.gold : p.dark, pos: [0, 0, z] })),
    ]), vm);
    this.arm.position.copy(PIV); this.root.add(this.arm);
    this.pouch = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), this.game.material(p.cloth2, 'matte'));
    this.root.add(this.pouch);
    this.box = new THREE.Mesh(merged([
      { geom: new THREE.BoxGeometry(0.16, 0.12, 0.16), color: p.wood },
      { geom: new THREE.BoxGeometry(0.17, 0.02, 0.17), color: p.metal, pos: [0, 0.05, 0] },
      { geom: new THREE.CylinderGeometry(0.006, 0.006, 0.1, 5), color: p.dark, pos: [0, 0.11, 0] },
      // round six: iron corner straps and a gilt lion's-head boss on the front
      ...[-1, 1].flatMap(a => [-1, 1].map(b => ({ geom: new THREE.BoxGeometry(0.012, 0.124, 0.012), color: p.dark, pos: [a * 0.078, 0, b * 0.078] }))),
      { geom: new THREE.SphereGeometry(0.025, 10, 8), color: p.gold, pos: [0, -0.005, 0.082], scale: [1, 1, 0.45] },
      { geom: new THREE.TorusGeometry(0.028, 0.006, 4, 14), color: p.gold, pos: [0, -0.005, 0.082] },
    ]), vm);
    this.root.add(this.box);
    this.pin = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 6, 18), this.game.material(p.gold, 'metal'));
    this.root.add(this.pin);
    this.onStep(dt => this.step(dt));
  }

  buildLake() {
    const k = this.kit, p = this.pal, L = this.L;
    k.box(3.9, 0.02, 6.0, [0, WATER - 0.01, -4.0], p.accent, { shade: 0, collide: true, mat: 'water' });
    for (let i = 0; i < 8; i++) k.box(3.9, 0.004, 0.025, [0, WATER + 0.003, -1.3 - i * 0.7], p.teal, { shade: 0 });
    for (const s of [-1, 1]) k.colBox(0.1, 3, 7, [s * 2.0, 1.5, -3.8], null, 'cloth');
    k.colBox(4, 3, 0.1, [0, 1.5, -7.2], null, 'cloth');
    // a palazzo wall across the far shore
    k.box(4.0, 1.3, 0.2, [0, 0.65, -7.05], p.wall, {});
    for (let i = 0; i < 8; i++) k.box(0.2, 0.42, 0.02, [-1.6 + i * 0.46, 0.75, -6.94], p.trim, {});
    // the towers: stone drums with battlements (kinematic bodies on the moving layouts), the flag a mesh of its own
    this.towers = L.towers.map((T, i) => {
      const geo = merged([
        { geom: new THREE.CylinderGeometry(T.r, T.r * 1.08, T.h, 18), color: p.stone ?? p.cream, pos: [0, T.h / 2, 0] },
        ...[0.25, 0.5, 0.75].map(f => ({ geom: new THREE.TorusGeometry(T.r * 1.01, 0.006, 4, 18), color: p.cream, pos: [0, T.h * f, 0], rot: [Math.PI / 2, 0, 0] })),
        ...[...Array(8).keys()].map(j => ({ geom: new THREE.BoxGeometry(0.07, 0.08, 0.06), color: p.stone ?? p.cream, pos: [Math.cos(j * 0.785) * (T.r - 0.03), T.h + 0.04, Math.sin(j * 0.785) * (T.r - 0.03)], rot: [0, -j * 0.785, 0] })),
        { geom: new THREE.BoxGeometry(0.07, 0.12, 0.01), color: p.dark, pos: [0, T.h * 0.55, T.r + 0.002] },
        ...(L.raft || L.isle ? [] : [{ geom: new THREE.CylinderGeometry(T.r * 1.7, T.r * 2, 0.16, 14), color: p.stone ?? p.wood, pos: [0, -0.06, 0] }]),
        ...(L.raft ? [{ geom: new THREE.BoxGeometry(0.8, 0.07, 0.7), color: p.wood, pos: [0, -0.03, 0] }] : []),
      ]);
      const shapes = [{ type: 'cyl', r: T.r, hh: T.h / 2, pos: new V3(0, T.h / 2, 0) }];
      const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 0, -5], shapes, { kind: 'kinematic', mat: 'wood' });
      const flag = T.flag ? new THREE.Mesh(merged([
        { geom: new THREE.CylinderGeometry(0.006, 0.006, 0.34, 5), color: p.dark, pos: [0, 0.17, 0] },
        { geom: new THREE.BoxGeometry(0.15, 0.09, 0.006), color: p.gold, pos: [0.08, 0.28, 0] },
      ]), this.game.material(0, 'vertex')) : null;
      if (flag) this.root.add(flag);
      return { ...T, i, thing: t, flag };
    });
    // range buoys: where totals of 4, 8 and 12 come down on the water (one, two, three white bands)
    [4, 8, 12].forEach((u, j) => {
      const z = this.rangeAt(u, WATER).z, x = -1.15;
      k.cyl(0.07, 0.09, 0.2, [x, WATER + 0.1, z], p.red, { seg: 12 });
      for (let b = 0; b <= j; b++) k.cyl(0.075 - b * 0.004, 0.075 - b * 0.004, 0.025, [x, WATER + 0.05 + b * 0.05, z], p.white, { seg: 12 });
      k.sphere(0.04, [x, WATER + 0.24, z], p.bulb, { glow: true, seg: 8 });
    });
    if (L.isle) k.cyl(L.isle.R + 0.38, L.isle.R + 0.45, 0.14, [0, WATER, L.isle.z], p.green, {});
  }
  // ---- round six: the Arsenale. A pediment gate with a mask over the bench (high enough that every stone clears it),
  // the two stone lions of the Arsenale on plinths either side, a galley's ribs on a slipway and a wooden crane beyond
  // the lane, two brick gate towers and palazzi along the far shore, Saturn over it all, gilt trim on the bench.
  // Static, no colliders.
  buildDecor() {
    const k = this.kit, p = this.pal, T = TD.tones(p);
    TD.gate(k, p, { w: 2.7, z: -0.62, h: 2.5, style: 'pediment', crest: 'mask', r: 0.075, seed: 61 });
    TD.palazzi(k, p, { x0: -2.6, x1: 2.6, z: -7.22, h: [2.2, 3.4], seed: 62, lit: 0.4 });
    TD.saturnSky(k, p, [1.2, 4.6, -8.0], 0.6);
    // the bench: an apron with gilt trim, gold caps on the frame
    k.box(0.76, 0.08, 0.012, [0, TOP - 0.09, 0.272], p.cloth1, { ground: false });
    TD.giltTrim(k, p, -0.37, 0.37, TOP - 0.09, 0.276, { band: false, step: 0.185, h: 0.07 });
    for (const s of [-1, 1]) k.sphere(0.02, [s * 0.09, TOP + 0.44, PIV.z], p.gold, { seg: 8, ground: false });
    // the Arsenale's lions, seated on plinths
    for (const s of [-1, 1]) {
      const x = s * 1.12, z = -1.02, y = 0.55;
      k.box(0.36, y, 0.5, [x, y / 2, z], TD.tint(T.istria, s + 60), {});
      k.box(0.4, 0.05, 0.54, [x, y + 0.02, z], T.istria, {});
      k.box(0.4, 0.05, 0.54, [x, 0.03, z], T.stone, {});
      const c = TD.C(p.cream).lerp(TD.C(p.stone ?? p.metal), 0.25);
      k.sphere(0.15, [x, y + 0.17, z + 0.06], c, { seg: 12, scale: [0.85, 1, 1.25], ground: false });          // body
      k.sphere(0.12, [x, y + 0.31, z + 0.17], c, { seg: 12, scale: [1.1, 1.05, 0.8], ground: false });          // mane
      k.sphere(0.075, [x, y + 0.31, z + 0.24], c, { seg: 10, ground: false });                                  // face
      k.sphere(0.03, [x, y + 0.29, z + 0.31], c.clone().multiplyScalar(0.85), { seg: 8, ground: false });     // muzzle
      for (const e of [-1, 1]) { k.sphere(0.011, [x + e * 0.03, y + 0.33, z + 0.3], p.dark, { seg: 6, ground: false }); k.sphere(0.025, [x + e * 0.06, y + 0.39, z + 0.2], c, { seg: 6, ground: false }); }
      for (const e of [-1, 1]) k.cyl(0.03, 0.035, 0.18, [x + e * 0.06, y + 0.09, z + 0.21], c, { seg: 8, ground: false });   // front legs
      k.cyl(0.015, 0.02, 0.22, [x - s * 0.1, y + 0.08, z - 0.1], c, { rot: [0.4, 0, s * 0.8], seg: 6, ground: false });   // tail
      k.sphere(0.025, [x - s * 0.18, y + 0.02, z - 0.14], c, { seg: 6, ground: false });
    }
    // two brick gate towers on the far shore, beyond the lane's sides
    for (const s of [-1, 1]) {
      const x = s * 2.45, z = -6.7;
      k.box(0.7, 2.6, 0.7, [x, 1.3, z], T.terracotta, { shade: 0.12 });
      for (let i = 0; i < 3; i++) k.box(0.72, 0.03, 0.72, [x, 0.8 + i * 0.7, z], T.istria, {});
      for (let i = 0; i < 4; i++) for (const e of [-1, 1]) k.box(0.12, 0.16, 0.12, [x + (i - 1.5) * 0.18, 2.68, z + e * 0.29], T.terracotta, {});
      k.box(0.12, 0.3, 0.02, [x, 1.95, z + 0.36], p.bulb, { glow: true, ground: false });
      k.torus(0.06, 0.012, [x, 2.1, z + 0.36], T.istria, { arc: Math.PI, seg: 8, tseg: 3, ground: false });
      k.cyl(0.01, 0.01, 0.6, [x, 3.05, z], p.dark, { seg: 4 });
      k.box(0.24, 0.15, 0.006, [x + 0.12, 3.25, z], p.cloth1, { ground: false });
    }
    // a galley on the slipway (left, beyond the lane): keel, ribs, a stern post; and a wooden crane (right)
    const gx = -2.75;
    k.box(0.5, 0.12, 4.2, [gx, 0.06, -3.6], T.stone, {});
    k.box(0.06, 0.08, 3.6, [gx, 0.2, -3.6], p.wood, {});
    for (let i = 0; i < 11; i++) {
      const z = -1.85 - i * 0.34, f = Math.sin(Math.PI * (i + 0.5) / 11), R = 0.18 + 0.2 * f;
      k.torus(R, 0.018, [gx, 0.2 + R, z], TD.tint(p.wood, i, 0.08), { rot: [0, 0, Math.PI], arc: Math.PI, seg: 10, tseg: 4 });
    }
    k.cyl(0.03, 0.035, 0.8, [gx, 0.55, -5.6], p.wood, { rot: [0.5, 0, 0], seg: 6 });
    k.cyl(0.03, 0.035, 0.7, [gx, 0.5, -1.6], p.wood, { rot: [-0.5, 0, 0], seg: 6 });
    k.box(0.04, 0.04, 3.4, [gx - 0.36, 0.62, -3.6], p.wood, {});
    k.box(0.04, 0.04, 3.4, [gx + 0.36, 0.62, -3.6], p.wood, {});
    const cx = 2.7;
    k.box(0.14, 2.8, 0.14, [cx, 1.4, -3.2], p.wood, {});
    k.box(0.1, 0.1, 1.6, [cx, 2.7, -3.6], p.wood, { rot: [0.25, 0, 0] });
    k.cyl(0.006, 0.006, 1.6, [cx, 1.75, -4.35], p.dark, { seg: 4 });
    k.box(0.3, 0.2, 0.3, [cx, 0.9, -4.35], p.wood, {});
    for (const e of [-1, 1]) k.box(0.5, 0.06, 0.06, [cx, 0.3, -3.2 + e * 0.2], p.wood, { rot: [0, 0, e * 0.6] });
    // lanterns along the near shore
    for (const s of [-1, 1]) { TD.pole(k, p, s * 1.75, -1.4, 1.5, { seed: s + 66, c2: s > 0 ? p.cloth1 : p.blue }); TD.lantern(k, p, [s * 1.75, 1.67, -1.4], 0.85); }
  }

  // a tower's foot (booth-local) at show time t
  towerAt(T, t = this.clock()) {
    const I = this.L.isle;
    if (I) { const a = T.ph + 2 * Math.PI * t / I.T; return new V3(Math.sin(a) * I.R, WATER + 0.06, I.z + Math.cos(a) * I.R); }
    return T.at(t);
  }
  clock(dt = 0) { return this.game.phys.time + dt - (this.t0 ?? 0); }

  // ------------------------------------------------------------------ stones (on the side tray) and weights (on the shelf)
  makeItem(i) {
    const p = this.pal;
    if (i < STONES) { const it = this.ball(STONE_R, 0.12, p.stone ?? p.cream, { mat: 'wood', look: 'matte', noSkin: true }); it.stone = true; return it; }
    const u = UNITS[i - STONES], s = 0.035 + u * 0.007;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(s, s, s * 1.1, 14), color: p.metal },
      { geom: new THREE.CylinderGeometry(s * 0.35, s * 0.35, 0.02, 8), color: p.gold, pos: [0, s * 0.55 + 0.01, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], [{ type: 'cyl', r: s, hh: s * 0.55 }], { mat: 'metal', mass: 0.2 + u * 0.08 });
    const it = this.item(t, { kind: 'weight', radius: s, dropSpeed: 99 });
    it.units = u; it.size = s; it.boxed = false;
    return it;
  }
  slotPos(i, n) {
    if (i < STONES) return super.slotPos(i, STONES);
    const j = i - STONES, it = this.items[i], x = [-0.3, -0.21, -0.13, 0.13, 0.21, 0.3][j];
    return this.kit.toWorld([x, TOP + 0.03 + (it?.size ?? 0.05) * 0.55 + 0.002, 0.2]);
  }
  // the box's mouth (booth-local) for the arm at angle a
  boxAt(a = this.armA) { return PIV.clone().addScaledVector(armDir(a), -SHORT).add(new V3(0, -0.12, 0)); }
  pouchAt(a = this.armA) { return PIV.clone().addScaledVector(armDir(a), LONG).add(new V3(0, -0.035, 0)); }
  pinAt() { return new V3(0.17, TOP + 0.19, 0.0).add(this.pinPull ? new V3(0.06, 0, 0) : new V3()); }
  get units() { return this.items.filter(w => w.boxed).reduce((s, w) => s + w.units, 0); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = this.game.phys.time;
    this.armA = COCK; this.phase = 'ready'; this.phaseT = 0; this.loaded = null; this.pinHand = null; this.pinPull = false;
    this.shots = []; this.flagDown = false; this.lastShot = -9;
    for (const it of this.items) { it.boxed = false; it.hit = null; }
    for (const T of this.towers) { T.flagFall = 0; if (T.flag) T.flag.visible = true; }
    this.place(0);
    this.detail = '';
  }

  // ------------------------------------------------------------------ per physics step: the towers, the flight
  step(dt) {
    this.place(dt);
    if (this.state !== 'play' && this.state !== 'wrap') return;
    for (const b of this.items) {
      if (!b.stone || b.state !== 'flying' || !b.counted || b.hit) continue;
      const l = this.kit.toLocal(b.position), l0 = b._prevL || l;
      b._prevL = l.clone();
      for (const T of this.towers) {
        const f = this.towerAt(T), dh = Math.hypot(l.x - f.x, l.z - f.z), y = l.y - f.y;
        // the flag pole is thin: test the stone's whole path since the last step, not just where it is now
        if (T.flag && !this.flagDown) for (let k = 1; k <= 8; k++) {
          const s = l0.clone().lerp(l, k / 8), sy = s.y - f.y;
          if (Math.hypot(s.x - f.x, s.z - f.z) < 0.025 + STONE_R && sy > T.h && sy < T.h + 0.36) { this.knockFlag(T, b); break; }
        }
        if (dh < T.r + STONE_R && y > -0.05 && y < T.h + 0.09) {
          const z = y > T.h * 0.66 ? [22, 'battlements!'] : y > T.h * 0.33 ? [16, 'a hit!'] : [10, 'at the foot'];
          b.hit = { pts: z[0], label: z[1] };
          b.body.setLinearDamping(4); b.body.setAngularDamping(4);
          this.game.audio?.play('thunk', { pos: b.position, strength: 0.9 });
          this.game.fx?.burst?.('dust', b.position, this.pal.cream, 0.8);
        }
      }
      if (!b.hit && l.y < WATER + 0.03) {
        const near = Math.min(...this.towers.map(T => { const f = this.towerAt(T); return Math.hypot(l.x - f.x, l.z - f.z); }));
        b.hit = near < 0.7 ? { pts: 4, label: 'close!', splash: true } : { pts: 0, splash: true, near };
        b.body.setLinearDamping(5); b.body.setAngularDamping(5);
        this.game.fx?.burst?.('splash', b.position, null, 0.6);
        this.game.audio?.play('splash', { pos: b.position, strength: 0.5 });
      }
    }
  }
  knockFlag(T, b) {
    this.flagDown = true; T.flagFall = 0.001;
    b.hit = { pts: 22, label: 'over the battlements!' };   // a stone through the flag has cleared the battlements
    const at = this.kit.toWorld(this.towerAt(T).add(new V3(0, T.h + 0.3, 0)));
    this.game.audio?.play('bell', { pos: at, strength: 0.6 });
    if (b.throwN <= 1) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); }
    else this.award(10, 'the flag!', at);
  }
  place(dt) {
    const t = this.clock(dt);
    for (const T of this.towers) {
      const w = this.kit.toWorld(this.towerAt(T, t)), b = T.thing.body;
      b.wakeUp();
      if (dt) b.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z }); else { b.setTranslation({ x: w.x, y: w.y, z: w.z }, true); T.thing.obj.position.copy(w); }
      if (T.flag) {
        const f = this.towerAt(T, t).add(new V3(0, T.h + 0.08, 0));
        if (T.flagFall > 0) { T.flagFall += dt || 0; const k = T.flagFall; f.add(new V3(0.5 * k, 0.6 * k - 2.5 * k * k, -0.3 * k)); T.flag.rotation.z = -k * 4; if (f.y < WATER) T.flag.visible = false; }
        else T.flag.rotation.z = 0;
        T.flag.position.copy(f);
      }
    }
  }

  // ------------------------------------------------------------------ per frame: loading, weighing, the pin, the swing
  tick(dt) {
    const play = this.state === 'play';
    // the arm: swing over after the pin, then wind back
    if (this.phase === 'swing') {
      this.phaseT += dt;
      const k = clamp(this.phaseT / SWING, 0, 1);
      this.armA = COCK + (FLING + 0.5 - COCK) * k * k;
      if (this.loaded && this.armA >= FLING) this.fling();
      if (k >= 1) { this.phase = 'wind'; this.phaseT = 0; }
    } else if (this.phase === 'wind') {
      this.phaseT += dt;
      const k = clamp(this.phaseT / WIND, 0, 1);
      this.armA = FLING + 0.5 + (COCK - FLING - 0.5) * (k * k * (3 - 2 * k));
      if (k >= 1) { this.phase = 'ready'; this.pinPull = false; this.game.audio?.play('creak', { pos: this.kit.toWorld(PIV), strength: 0.4 }); }
    }
    // the box, the pouch, the pin and everything riding them
    this.arm.rotation.set(-this.armA, 0, 0);
    const bx = this.boxAt(), pc = this.pouchAt();
    this.box.position.copy(bx).add(new V3(0, -0.02, 0)); this.pouch.position.copy(pc);
    this.pin.position.copy(this.pinAt()); this.pin.rotation.set(0, Math.PI / 2, 0);
    let stack = 0;
    for (const w of this.items) if (w.boxed && w.state === 'rest') { w.rest(this.kit.toWorld(bx.clone().add(new V3((stack % 2 ? 0.035 : -0.035), -0.02 + Math.floor(stack / 2) * 0.05, 0))), this.rootQ); stack++; }
    if (this.loaded) { const w = this.kit.toWorld(pc.clone().add(new V3(0, 0.03, 0))); this.loaded.body.setTranslation({ x: w.x, y: w.y, z: w.z }, true); this.loaded.obj.position.copy(w); }
    if (!play) return;
    const pcW = this.kit.toWorld(pc), bxW = this.kit.toWorld(bx.clone().add(new V3(0, 0.1, 0)));
    for (const it of this.items) {
      const free = it.state === 'held' || (it.state === 'flying' && !it.counted);
      if (!free) continue;
      // a stone brought to the pouch settles into it
      if (it.stone && !this.loaded && this.phase === 'ready' && it.position.distanceTo(pcW) < LOAD_R) {
        if (it.hand) { it.hand.pulse(0.4, 30); it.hand.held = null; it.hand.holdBtn = null; it.hand = null; }
        it.state = 'loaded'; it.body.setBodyType(1, true); it._groups(GROUP_HELD); this.loaded = it;
        this.game.audio?.play('cloth', { pos: pcW, strength: 0.5 });
        this.log.push({ ev: 'load', t: this.turnTime });
      }
      // a weight let go over the box drops in
      if (!it.stone && it.state === 'flying' && this.phase === 'ready' && it.position.distanceTo(bxW) < BOX_R) {
        it.boxed = true; it.rest(it.position.clone(), this.rootQ);
        this.game.audio?.play('metal', { pos: bxW, strength: 0.5 });
        for (const h of this.game.input.hands) h.pulse(0.3, 30);
        this.log.push({ ev: 'weight', units: this.units, t: this.turnTime });
      }
      // a stone thrown by hand over the bench doesn't count: it comes back
      if (it.stone && it.state === 'flying' && this.kit.toLocal(it.position).z < -0.9) { this.toTray(it); this.game.audio?.play('nope'); this.game.fx?.say?.('Stones go in the sling!', this.kit.toWorld([0, 1.5, -0.8])); }
    }
    // the pin: take the ring and yank it outward (or away from the frame)
    const pinW = this.kit.toWorld(this.pinAt());
    for (const h of this.game.input.hands) {
      if (!h.connected) continue;
      if (this.pinHand === h) {
        if (h.up('grip') || h.up('trigger')) this.pinHand = null;
        else if (this.phase === 'ready' && h.holdPoint().distanceTo(pinW) > YANK) this.fire(h);
        continue;
      }
      if (!h.held && !this.pinHand && (h.down('grip') || h.down('trigger')) && h.holdPoint().distanceTo(pinW) < 0.08) { this.pinHand = h; h.pulse(0.3, 20); }
    }
  }
  // boxed weights: a grab lifts one out (it isn't in the box any more)
  grabbable(it, h) { return it.state === 'loaded' ? false : super.grabbable(it, h); }
  pointedItem(h) { return this.pinHand === h ? null : super.pointedItem(h); }
  _hands(now) {
    super._hands(now);
    for (const it of this.items) if (it.boxed && it.state !== 'rest') { it.boxed = false; this.log.push({ ev: 'weight', units: this.units, t: this.turnTime }); }
  }

  fire(h) {
    this.pinHand = null; this.pinPull = true;
    this.phase = 'swing'; this.phaseT = 0; this.shotUnits = this.units;
    h.pulse(0.9, 100);
    this.game.audio?.play('creak', { pos: this.kit.toWorld(PIV), strength: 0.8 });
    this.game.audio?.play('whoosh', { pos: this.kit.toWorld(PIV), strength: 0.7 });
    this.log.push({ ev: 'pin', units: this.units, loaded: !!this.loaded, t: this.turnTime });
  }
  fling() {
    const b = this.loaded; this.loaded = null;
    const v = this.vel(this.shotUnits);
    this.launch(b, this.kit.toWorld(REL), v.applyQuaternion(this.rootQ));
    b.hit = null; b._prevL = null; b.body.setLinearDamping(0); b.body.setAngularDamping(0.3);
    this.lastShot = this.turnTime;
    this.shots.push(this.shotUnits);
  }
  vel(units) { const s = V0 + KV * units; return new V3(0, Math.sin(PITCH) * s, -Math.cos(PITCH) * s); }
  // where a shot with these weights comes down to height y (booth-local z), and how long it takes
  rangeAt(units, y) {
    const v = this.vel(units), a = -4.905, bq = v.y, c = REL.y - y, t = (-bq - Math.sqrt(bq * bq - 4 * a * c)) / (2 * a);
    return { z: REL.z + v.z * t, t };
  }

  afterThrow(item, n) {
    if (!item.stone) return;
    const h = item.hit;
    if (h?.pts) this.award(h.pts, h.label, item.position.clone().add(new V3(0, 0.4, 0)));
    else this.game.fx?.say?.(h?.near ? (this.kit.toLocal(item.position).z < this.towerAt(this.towers[0]).z ? 'Long! Take a little weight out.' : 'Short! Add a little weight.') : 'Splash!', this.kit.toWorld([0, 1.6, -2.5]));
    this.detail = `${this.shots.length} stones, weights ${this.shots.join(', ')}` + (this.flagDown ? ', flag down' : '');
    if (n >= STONES || this.ace) this.clear();
  }
  busy() { return false; }
  finish() { if (this.loaded) { this.toTray(this.loaded); this.loaded = null; } this.pinHand = null; super.finish(); }
  idleTick(dt) { this.t0 ??= 0; this.place(0); }
  aimTargets() { return this.towers.map(T => this.kit.toWorld(this.towerAt(T).add(new V3(0, T.h * 0.6, 0)))); }

  // ------------------------------------------------------------------ a scripted engineer
  // Guesses the weight for the flag (a guess that is further off the younger the player), sets the box to it a weight
  // at a time, loads, and pulls the pin; on the moving layouts it waits so the stone will meet the tower dead ahead
  // (timing error by skill). After each stone it corrects from where it came down, the way ranging shots work.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd), sx = this.side || 1, side = sx === -1 ? 'left' : 'right', h = d.hand(side);
    const P = { guess: bySkill(skill, [4.0, 1.7, 0.95]), learn: bySkill(skill, [0.5, 0.45, 0.3]), redo: bySkill(skill, [1.15, 0.85, 0.45]), time: bySkill(skill, [0.2, 0.13, 0.06]) };
    const flagT = this.towers.find(T => T.flag);
    // the weight that brings a stone down on the flag (the bot knows its engine; its error is in the guess)
    const ideal = () => {
      const f = this.towerAt(flagT, 0); let best = 0, bd = 9;
      for (let u = 0; u <= 14; u++) {
        const v = this.vel(u);
        for (let t = 0; t < 2; t += 0.004) {
          const y = REL.y + v.y * t - 4.905 * t * t - f.y, dz = Math.abs(REL.z + v.z * t - f.z);
          if (y > flagT.h && y < flagT.h + 0.36 && dz < bd) { bd = dz; best = u; }
          if (y < 0) break;
        }
      }
      return best;
    };
    // after the first stone the flag is no longer the ACE: aim for the middle of the totals that hit the tower
    const middle = () => {
      const f = this.towerAt(flagT, 0), hits = [];
      for (let u = 0; u <= 14; u++) {
        const v = this.vel(u);
        for (let t = 0; t < 2; t += 0.004) {
          const y = REL.y + v.y * t - 4.905 * t * t - f.y, dz = Math.abs(REL.z + v.z * t - f.z);
          if (dz < flagT.r + STONE_R && y > -0.05 && y < flagT.h + 0.09) { hits.push(u); break; }
          if (y < -0.1) break;
        }
      }
      return hits.length ? Math.round(hits.reduce((a, b) => a + b, 0) / hits.length + 0.25) : ideal();
    };
    let err = g() * P.guess;
    const hold = (pos, dur = 0.3) => d.move(side, this.kit.toWorld(pos), dur);
    while (alive() && this.used < STONES && !this.ace) {
      const want = clamp(Math.round((this.used ? middle() : ideal()) + err), 0, 14);
      // set the box: take out what's not in the plan, put in what is (largest first)
      const plan = []; let left = want;
      for (const w of this.items.filter(w => !w.stone).sort((a, b) => b.units - a.units)) if (w.units <= left) { plan.push(w); left -= w.units; }
      for (const w of this.items.filter(w => !w.stone)) {
        if (!alive()) return;
        if (w.boxed && !plan.includes(w)) { await d.grab(side, w, null); await hold(new V3(-0.2 * sx, TOP + 0.15, 0.25), 0.3); await d.set(side, 'grip', 0); await d.wait(side, 0.3); }
        else if (!w.boxed && plan.includes(w) && w.state === 'rest') { await d.grab(side, w, null); await hold(this.boxAt().add(new V3(0, 0.14, 0)), 0.4); await d.set(side, 'grip', 0); await d.wait(side, 0.25); }
      }
      // load a stone
      const st = this.items.find(i => i.stone && i.state === 'rest');
      if (!st) break;
      while (alive() && this.phase !== 'ready') await d.wait(side, 0.1);
      await d.grab(side, st, null);
      await hold(this.pouchAt().add(new V3(0, 0.03, 0)), 0.4);
      await d.set(side, 'grip', 0);
      if (!this.loaded) { await d.wait(side, 0.3); continue; }
      // to the pin; on a moving target wait for the moment
      const pin = this.pinAt(), handTo = l => this.kit.toWorld(l).sub(h.holdOffset.clone().applyQuaternion(h.quat));
      await d.move(side, handTo(pin), 0.35);
      if (this.L.raft || this.L.isle) {
        const fly = this.rangeAt(this.units, flagT.h * 0.6).t + SWING * 0.9, step = 0.05;
        const ahead = t => { const f = this.towerAt(flagT, t); return Math.abs(f.x) + (this.L.isle && f.z < this.L.isle.z ? 1 : 0); };
        let best = 0;
        for (let k = 0; k < 16 / step; k++) { const t = this.clock() + k * step + fly; if (ahead(t) < 0.06) { best = k * step; break; } }
        await d.wait(side, Math.max(0, best + P.time * g()));
      }
      await d.set(side, 'grip', 1);
      await d.wait(side, 0.05);
      await d.move(side, handTo(pin.clone().add(new V3(0.15, 0, 0.02))), 0.15);
      await d.set(side, 'grip', 0);
      await d.move(side, this.kit.toWorld([0.3 * sx, 1.1, STAND - 0.05]), 0.3);
      for (let t = 0; t < 8 && alive() && (st.state === 'loaded' || st.state === 'flying'); t += 0.1) await d.wait(side, 0.1);
      // correct the weight from where it landed (a hit on the tower body tells you you're close, a splash how far off)
      err = err * P.learn + g() * P.redo;
    }
  }
}

// ICE FISHING: a round hole cut in a slab of clear ice, and under it, seen through the ice, glowing fish swimming slow
// loops in dark meltwater. Pick up the short jigging rod (the 40 s round starts) and hold its tip over the hole: the lure
// hangs in the water below. Jig it with small wrist flicks and the nearest fish swimming by turns and comes to look.
// Hold still while it nibbles (little ticks in the rod hand), then a real bite pulls (a strong buzz and the lure dips):
// lift the rod sharply inside the bite window to set the hook. Then take the reel's crank with your other hand and wind.
// Real-life trick (jigging through the ice): small, lively flicks draw a fish in; then stop and let it take the lure,
// because a fish that is still nosing it feels any movement and swims off. Strike on the bite, not the nibble. Reel at
// a steady pace: wind faster than the fish allows and the drag slips, giving line back (and a fish that pulls far enough
// gets away). Big fish allow less speed and need more turns.
// Here: the fish swim fixed loops (the same every turn of a layout, so it is all timing and touch, never luck). A fish
// is drawn when its loop brings it within 24 cm of the hole and you have flicked the lure twice in quick succession;
// the nearest one comes. Flicks of at least 2 cm count; a big jerk (over 7.5 cm) frightens the golden one off.
// Points: small fish 9, middle 15, big 24 (99 at most). ACE: land the golden lantern-fish (it is shy: small flicks
// only, a shorter bite window, the slowest reel). It ends the turn.
// Layouts: Still Pool (one hole, fish circling it), Twin Holes (two holes side by side: fish the one your fish swims
// past), Deep Water (a deeper lure, bigger fish that need more winding, the golden one passing rarely).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { torii, bamboo, iceCrystal, pine, iceCliffs, pavilion, paperLantern, tint } from './europa-deco.js';

const STAND = 0.3;
const ICE_Y = 0.74, HZ = -0.36, HOLE_R = 0.1;              // ice top, hole row (z), hole radius
const ROD_L = 0.55;                                         // grip to rod tip
const REEL = new V3(0, -0.05, -0.08), CRANK_R = 0.045, CRANK_GRAB = 0.13;
const ROUND = 40;
const RUN_T = 1.0, RUN_FREE = 0.25;   // a run: how long it lasts, winding it lets pass (turns/s); each kind says how much winding through it loses the fish
const DRAW_R = 0.24, FLICK_MIN = 0.02, SCARE_AMP = 0.075, NIBBLE_STILL = 0.03, SET_V = 0.8;
const KINDS = {
  small: { len: 0.07, pts: 14, runs: [], turns: 2.5, limit: 2.2, col: 'teal', speed: 0.2, win: 0.55 },
  mid: { len: 0.095, pts: 20, runs: [], turns: 3.5, limit: 1.8, col: 'pink', speed: 0.18, win: 0.5 },
  big: { len: 0.13, pts: 28, runs: [0.5], lose: 0.45, turns: 5, limit: 1.4, col: 'purple', speed: 0.15, win: 0.5 },
  gold: { len: 0.11, pts: 0, runs: [0.5], lose: 0.2, turns: 4.5, limit: 1.25, col: 'gold', speed: 0.14, win: 0.28 },
};
// fish: kind, loop centre (x, z from the hole row), radius x, radius z, period (s, sign = direction), phase (0..1), depth
// below the ice, nibbles before the bite
const LAYOUTS = [
  { name: 'Still Pool', holes: [0], depth: 0.2, turnsK: 1, goldWin: 0.32, fish: [
    ['small', 0.21, 0, 0.21, 0.19, 8, 0.12, 0.17, 1], ['small', -0.2, 0.08, 0.21, 0.18, -9, 0.4, 0.23, 2],
    ['small', 0.02, -0.2, 0.2, 0.19, 10, 0.75, 0.2, 1], ['mid', -0.24, -0.1, 0.26, 0.24, -11, 0.2, 0.27, 2],
    ['mid', 0.27, -0.1, 0.28, 0.22, 12, 0.85, 0.15, 3], ['big', 0.1, 0.2, 0.24, 0.2, 13, 0.5, 0.3, 2],
    ['gold', -0.32, 0.02, 0.33, 0.27, 14, 0.66, 0.24, 2]] },
  { name: 'Twin Holes', holes: [-0.21, 0.21], depth: 0.2, turnsK: 1, goldWin: 0.26, fish: [
    ['small', -0.21, 0.19, 0.17, 0.19, 8, 0.3, 0.2, 1], ['small', 0.21, -0.19, 0.19, 0.19, -8.5, 0.6, 0.18, 2],
    ['mid', 0, 0, 0.21, 0.16, 10, 0.1, 0.25, 2], ['mid', 0, 0.02, 0.22, 0.2, -12, 0.55, 0.16, 1],
    ['small', 0.42, 0.03, 0.21, 0.18, 9, 0.9, 0.22, 3], ['big', -0.45, -0.05, 0.25, 0.22, -13, 0.25, 0.28, 2],
    ['gold', 0.48, -0.02, 0.28, 0.25, 15, 0.15, 0.24, 2]] },
  { name: 'Deep Water', holes: [0], depth: 0.33, turnsK: 1.35, deep: true, goldWin: 0.33, fish: [
    ['small', 0.2, 0.03, 0.2, 0.2, -8, 0.2, 0.3, 1], ['mid', -0.22, 0, 0.22, 0.2, 10, 0.7, 0.36, 2],
    ['big', 0.25, -0.12, 0.27, 0.24, 12, 0.45, 0.38, 2], ['big', -0.2, 0.14, 0.22, 0.2, -13, 0.1, 0.33, 3],
    ['mid', 0, -0.22, 0.21, 0.2, 11, 0.3, 0.28, 1], ['gold', 0.33, 0.06, 0.33, 0.25, -17, 0.55, 0.36, 2]] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const rx = a => new Q().setFromAxisAngle(new V3(1, 0, 0), a);
const ry = a => new Q().setFromAxisAngle(new V3(0, 1, 0), a);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// scripted anglers: jig half-amplitude (m), notice a fish has come (s), early strike on a nibble, bite reaction (mean, sd),
// winding pace (x the fish's limit, mean and sd), how much they want the golden one, hand moves (m/s)
const BOT = { amp: [0.045, 0.03, 0.019], notice: [0.75, 0.4, 0.15], early: [0.3, 0.12, 0.03], react: [0.4, 0.26, 0.17], reactSd: [0.15, 0.08, 0.05],
  pace: [1.05, 0.95, 0.85], paceSd: [0.32, 0.17, 0.06], gold: [0, 1, 1], care: [1, 0.75, 1.04], move: [0.5, 0.7, 0.9] };

function fishGeo(k, pal) {
  const L = k.len, c = pal[k.col], light = new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.55).getHex();
  const parts = [
    { geom: new THREE.SphereGeometry(L * 0.5, 14, 8), color: c, scale: [0.42, 0.5, 1] },
    { geom: new THREE.ConeGeometry(L * 0.22, L * 0.32, 8), color: light, pos: [0, 0, L * 0.6], rot: [-Math.PI / 2, 0, 0], scale: [0.25, 1, 1] },
    { geom: new THREE.ConeGeometry(L * 0.1, L * 0.22, 6), color: light, pos: [0, L * 0.22, L * 0.05], rot: [0.5, 0, 0], scale: [0.3, 1, 1] },
    { geom: new THREE.SphereGeometry(L * 0.06, 6, 4), color: pal.dark, pos: [L * 0.16, L * 0.06, -L * 0.3] },
    { geom: new THREE.SphereGeometry(L * 0.06, 6, 4), color: pal.dark, pos: [-L * 0.16, L * 0.06, -L * 0.3] },
  ];
  if (k.col === 'gold') {   // the lantern: a glowing bead on a little stalk over its nose
    parts.push({ geom: new THREE.CylinderGeometry(0.003, 0.003, L * 0.4, 4), color: c, pos: [0, L * 0.32, -L * 0.42], rot: [-0.6, 0, 0] });
    parts.push({ geom: new THREE.SphereGeometry(L * 0.11, 8, 6), color: 0xfff4c8, pos: [0, L * 0.45, -L * 0.6], glow: true });
  }
  return merged(parts);
}

export default class IceFishing extends Booth {
  static info = {
    id: 'icefish', name: 'Ice Fishing', icon: 'fish',
    how: 'Jig with small flicks, wait for the bite, lift to hook, then wind the reel with your other hand.', ace: 'Land the golden lantern-fish',
    items: 1, shell: { w: 2.6, d: 2.4, h: 2.6, walls: false, back: false, counter: false }, wrap: 1.2,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const ice = p.ice ?? p.glass, sand = p.sand ?? p.cream, stone = p.stone ?? p.metal, snow = p.snow ?? p.white;
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.holes = L.holes.map(x => new V3(x, ICE_Y, HZ));
    const floorY = ICE_Y - (L.deep ? 0.56 : 0.44), W = L.holes.length > 1 ? 1.5 : 1.2, D = 0.76, z0 = HZ;
    this.floorY = floorY;
    // raked sand, stones, the tank's dark floor and its ice walls (the slab on top is see-through, drawn below)
    k.cyl(1.25, 1.28, 0.03, [0, 0.115, -0.3], sand, { seg: 40, ground: false });
    for (const r of [0.95, 1.08, 1.2]) k.torus(r, 0.006, [0, 0.13, -0.3], new THREE.Color(sand).multiplyScalar(0.9).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 3, ground: false });
    for (const [x, z, s] of [[0.95, -1.15, 0.09], [-1.0, -1.1, 0.08], [0.85, 0.3, 0.07], [-0.85, 0.35, 0.06]]) k.sphere(s, [x, 0.13 + s * 0.35, z], stone, { seg: 12, scale: [1.3, 0.6, 1.1] });
    k.box(W + 0.1, floorY - 0.1, D + 0.1, [0, (floorY + 0.1) / 2, z0], ice, { collide: true, mat: 'ice' });
    k.box(W, 0.02, D, [0, floorY + 0.01, z0], new THREE.Color(p.teal).lerp(new THREE.Color(p.dark), 0.6).getHex(), { ground: false });
    for (let i = 0; i < 12; i++) { const a = i * 2.4; k.sphere(0.02 + (i % 3) * 0.008, [Math.cos(a) * W * 0.4, floorY + 0.02, z0 + Math.sin(a) * D * 0.4], i % 2 ? stone : p.white, { seg: 8, scale: [1.2, 0.5, 1], ground: false }); }
    k.colBox(W + 0.1, ICE_Y - floorY, D + 0.1, [0, (ICE_Y + floorY) / 2, z0], null, 'ice');
    // a snowy lip round the slab, glowing rings round the holes
    for (const s of [-1, 1]) { k.box(W + 0.14, 0.04, 0.05, [0, ICE_Y + 0.005, z0 + s * (D / 2 + 0.02)], snow, { ground: false }); k.box(0.05, 0.04, D + 0.14, [s * (W / 2 + 0.02), ICE_Y + 0.005, z0], snow, { ground: false }); }
    for (const h of this.holes) k.torus(HOLE_R + 0.01, 0.008, [h.x, ICE_Y + 0.004, h.z], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 28, tseg: 4, glow: true });
    // the rod rest at the front, in the middle
    k.box(0.12, 0.05, 0.06, [0, ICE_Y + 0.12, 0.02], p.wood, {});
    k.cyl(0.015, 0.02, ICE_Y + 0.1, [0, (ICE_Y + 0.1) / 2, 0.02], p.post, { seg: 8 });
    // stone lanterns at the back corners, a basket for the catch
    for (const [x, z] of [[-0.85, -0.95], [0.85, -0.95]]) {
      k.cyl(0.08, 0.1, 0.5, [x, 0.25, z], stone, { seg: 8 });
      k.box(0.2, 0.16, 0.2, [x, 0.58, z], p.cream, { glow: true });
      k.cone(0.2, 0.12, [x, 0.72, z], stone, { seg: 4, rot: [0, Math.PI / 4, 0] });
    }
    k.cyl(0.13, 0.11, 0.16, [0.62, 0.21, 0.1], p.wood, { seg: 16 });
    k.torus(0.13, 0.01, [0.62, 0.29, 0.1], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 20 });
    // the clear slab with its holes (see-through: one mesh with its own material)
    const sh = new THREE.Shape(); sh.moveTo(-W / 2, -D / 2); sh.lineTo(W / 2, -D / 2); sh.lineTo(W / 2, D / 2); sh.lineTo(-W / 2, D / 2); sh.closePath();
    for (const h of this.holes) { const ph = new THREE.Path(); ph.absarc(h.x, 0, HOLE_R, 0, Math.PI * 2, true); sh.holes.push(ph); }
    const slab = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false, curveSegments: 24 }).rotateX(Math.PI / 2).translate(0, ICE_Y, z0);
    const iceMat = new THREE.MeshPhongMaterial({ color: ice, transparent: true, opacity: 0.32, shininess: 120, specular: 0xffffff, depthWrite: false });
    const slabM = new THREE.Mesh(slab, iceMat); slabM.renderOrder = 3; this.root.add(slabM);
    const walls = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, ICE_Y - floorY - 0.06, D + 0.12).translate(0, (ICE_Y + floorY) / 2 - 0.03, z0), iceMat);
    walls.renderOrder = 2; this.root.add(walls);
    // fish: one mesh each, glowing a little
    this.fish = L.fish.map(([kind, cx, cz, ax, az, per, ph, dep, nib], i) => {
      const K = KINDS[kind];
      const mat = new THREE.MeshPhongMaterial({ vertexColors: true, emissive: new THREE.Color(p[K.col]).multiplyScalar(kind === 'gold' ? 0.6 : 0.35), shininess: 60, specular: 0x555555 });
      const mesh = new THREE.Mesh(fishGeo(K, p), mat); this.root.add(mesh);
      return { i, kind, K, gold: kind === 'gold', cx, cz: HZ + cz, ax, az, per, ph, y: ICE_Y - dep, nib, mesh, pos: new V3(), state: 'path', cool: 0 };
    });
    // the lure and the line
    this.lure = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: p.accent }));
    this.lineM = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 1, 4).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: p.white }));
    this.root.add(this.lure, this.lineM);
    this.t = 0; this.rt = -1; this.ended = true;
    for (const f of this.fish) this._put(f, this._path(f, 0), 0);
    this.decor();
  }

  // ---- round six: a frozen shore behind the hole (looked at, never played on: nothing here has a collider)
  decor() {
    const k = this.kit, p = this.pal;
    // a timber gate behind the tank, a paper lantern under each end of its tie beam
    torii(k, p, { z: -1.3, w: 2.3, h: 2.2, post: 0.055 });
    // the shore: a fishing pavilion on the left, a drying rack with little carved fish on the right, snowy pines,
    // ice cliffs at the back and crystals pushing out of the snow
    pavilion(k, p, -0.62, -1.95, 0.95);
    for (const s of [0.42, 1.02]) k.cyl(0.02, 0.024, 1.05, [s, 0.62, -1.75], p.wood, { seg: 6 });
    k.box(0.7, 0.03, 0.03, [0.72, 1.12, -1.75], tint(p.wood, 0.85), {});
    for (let i = 0; i < 4; i++) {
      const x = 0.52 + i * 0.13, c = [p.teal, p.blue, p.cream, p.teal][i];
      k.cyl(0.002, 0.002, 0.08, [x, 1.065, -1.75], p.dark, { seg: 3, ground: false });
      k.sphere(0.03, [x, 0.98, -1.75], c, { seg: 8, scale: [0.5, 1.6, 0.8], ground: false });
      k.cone(0.022, 0.04, [x, 0.91, -1.75], c, { seg: 4, rot: [Math.PI, 0, 0], scale: [0.3, 1, 1], ground: false });
    }
    pine(k, p, -1.15, -2.3, 1.8, 6);
    pine(k, p, 1.2, -2.35, 1.6, 9);
    iceCliffs(k, p, { x0: -1.35, x1: 1.35, z: -2.6, h: 2.3, seed: 17, depth: 0.5 });
    iceCrystal(k, p, 0.15, 0.1, -2.15, 0.65, 51, true);
    iceCrystal(k, p, -0.15, 0.1, -1.55, 0.35, 52);
    bamboo(k, p, -1.1, -0.95, 3, 1.5, 4);
  }

  // ------------------------------------------------------------------ the rod (a tool) with its reel and crank
  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.016, 0.018, 0.15, 10), color: p.cream, pos: [0, 0, 0.03], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.004, 0.009, ROD_L - 0.04, 6), color: p.trim, pos: [0, 0, -0.04 - (ROD_L - 0.04) / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.007, 6, 4), color: p.accent, pos: [0, 0, -ROD_L], glow: true },
      { geom: new THREE.CylinderGeometry(0.03, 0.03, 0.03, 14), color: p.metal, pos: [REEL.x, REEL.y, REEL.z], rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.BoxGeometry(0.008, 0.035, 0.012), color: p.metal, pos: [0, -0.022, REEL.z] },
      ...[0.18, 0.31, 0.44].map(z => ({ geom: new THREE.TorusGeometry(0.008, 0.002, 4, 8), color: p.metal, pos: [0, -0.01, -z] })),
      // round six: cork rings on the grip, a butt cap, a ferrule, the reel's side plates and a spool of line
      ...[0.0, 0.045, 0.09].map(z => ({ geom: new THREE.CylinderGeometry(0.0175, 0.0175, 0.012, 10), color: p.wood, pos: [0, 0, z - 0.015], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.SphereGeometry(0.019, 10, 6), color: p.trim, pos: [0, 0, 0.105], scale: [1, 1, 0.6] },
      { geom: new THREE.CylinderGeometry(0.009, 0.011, 0.03, 8), color: p.metal, pos: [0, 0, -0.06], rot: [Math.PI / 2, 0, 0] },
      ...[-1, 1].map(sx => ({ geom: new THREE.CylinderGeometry(0.033, 0.033, 0.004, 16), color: p.trim, pos: [REEL.x + sx * 0.016, REEL.y, REEL.z], rot: [0, 0, Math.PI / 2] })),
      { geom: new THREE.CylinderGeometry(0.031, 0.031, 0.016, 14), color: p.white, pos: [REEL.x, REEL.y, REEL.z], rot: [0, 0, Math.PI / 2] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, ICE_Y + 0.17, 0.02], [
      { type: 'capsule', r: 0.018, hh: 0.08, pos: new V3(0, 0, 0.0), quat: rx(Math.PI / 2) },
    ], { mat: 'wood', mass: 0.2 });
    // the crank: an arm and a knob that turn about the reel's axle
    this.crank = new THREE.Group(); this.crank.position.copy(REEL);
    const arm = new THREE.Mesh(merged([
      { geom: new THREE.BoxGeometry(0.006, CRANK_R, 0.008), color: p.metal, pos: [-0.02, CRANK_R / 2, 0] },
      { geom: new THREE.CylinderGeometry(0.009, 0.009, 0.025, 8), color: p.wood, pos: [-0.034, CRANK_R, 0], rot: [0, 0, Math.PI / 2] },
    ]), this.game.material(0, 'vertex'));
    this.crank.add(arm);
    t.mesh.add(this.crank);
    this.rod = this.item(t, { kind: 'rod', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.08 });
    return this.rod;
  }
  slotPos() { return this.kit.toWorld([0, ICE_Y + 0.17, 0.02]); }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }   // the reel hand never takes the rod over

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.tray.visible = false;
    this.rt = -1; this.ended = false; this.caught = []; this.awarded = 0; this.lastSay = -9;
    this.jig = 0; this.lastFlick = -9; this.lastAmp = 0; this.ext = null; this.dir = 0; this.vy = 0; this.prevTip = null; this.liftCool = 0;
    this.active = null; this.crankOn = null; this.overHole = null;
    for (const f of this.fish) { f.state = 'path'; f.cool = 0; f.mesh.visible = true; f.mesh.scale.setScalar(1); }
    this.detail = '';
  }

  // ------------------------------------------------------------------ helpers (booth-local)
  _l(v) { return v.clone().applyMatrix4(this.inv); }
  _w(v) { return v.clone().applyMatrix4(this.root.matrixWorld); }
  _rodPose() { const it = this.rod; return { p: this._l(it.to.p), q: this.invQ.clone().multiply(it.to.q) }; }
  _tip() { const r = this._rodPose(); return new V3(0, 0, -ROD_L).applyQuaternion(r.q).add(r.p); }
  _reel() { const r = this._rodPose(); return { c: REEL.clone().applyQuaternion(r.q).add(r.p), q: r.q }; }
  _path(f, t) {
    const a = 2 * Math.PI * (t / f.per + f.ph);
    return new V3(f.cx + f.ax * Math.cos(a), f.y, f.cz + f.az * Math.sin(a));
  }
  _put(f, pos, dt, face = null) {
    const d = face || pos.clone().sub(f.pos);
    if (d.lengthSq() > 1e-8) f.mesh.quaternion.slerp(ry(Math.atan2(-d.x, -d.z)), clamp(dt * 8, 0, 1));
    f.pos.copy(pos); f.mesh.position.copy(pos);
  }
  _say(text, at, gap = 1.2) { if (this.t - this.lastSay > gap) { this.lastSay = this.t; this.game.fx?.say?.(text, this._w(at)); } }

  // ------------------------------------------------------------------ per frame
  tick(dt) {
    this.t += dt;
    const rod = this.rod, held = rod.state === 'held';
    if (rod.state === 'flying' && rod.position.y < this.root.position.y + 0.15) this.toTray(rod);
    if (this.state === 'play' && this.rt < 0 && held) {
      this.rt = 0;
      this.game.audio?.play('whistle', { pos: this._w(this.holes[0]) });
      this.game.fx?.say?.('Jig the lure!', this._w(this.holes[0].clone().add(new V3(0, 0.45, 0))));
    }
    const playing = this.state === 'play' && this.rt >= 0 && !this.ended;
    if (playing) {
      this.rt += dt;
      if (this.rt >= ROUND - 5 && Math.floor(this.rt) !== this._tickS) { this._tickS = Math.floor(this.rt); this.game.audio?.play('tick', { pos: this._w(this.holes[0]) }); }
      if (this.rt >= ROUND) this._end();
    }
    // the rod tip, the lure, the line
    let lure = null;
    if (held) {
      const tip = this._tip();
      if (this.prevTip) this.vy += ((tip.y - this.prevTip.y) / Math.max(dt, 1e-3) - this.vy) * 0.55;
      this.prevTip = tip;
      const hole = this.holes.reduce((a, b) => Math.hypot(b.x - tip.x, b.z - tip.z) < Math.hypot(a.x - tip.x, a.z - tip.z) ? b : a);
      this.overHole = Math.hypot(hole.x - tip.x, hole.z - tip.z) < HOLE_R + 0.06 && tip.y > ICE_Y ? hole : null;
      const low = this.floorY + 0.04, base = ICE_Y - this.L.depth;
      if (this.overHole) lure = new V3(hole.x, clamp(base + (tip.y - (ICE_Y + 0.15)) * 0.6, low, ICE_Y - 0.06), hole.z);
      else lure = new V3(tip.x, Math.max(ICE_Y + 0.012, tip.y - 0.25), tip.z);
      if (this.active?.state === 'hooked') lure.copy(this.active.pos).add(new V3(0, 0, 0));
      else if (this.active?.state === 'nibble' && this.active.dip > 0) lure.y -= 0.04 * this.active.dip;
      this._drawLine(tip, lure);
      if (playing) this._jig(tip, dt);
    } else { this.prevTip = null; this.vy = 0; this.overHole = null; }
    this.lure.visible = this.lineM.visible = !!lure;
    if (lure) this.lure.position.copy(lure);
    this.lureAt = lure;
    if (playing) this._crank(dt);
    this._fish(dt, playing);
  }
  idleTick(dt) { this.t += dt; this.lure.visible = this.lineM.visible = false; this._fish(dt, false); }

  _drawLine(a, b) {
    const d = b.clone().sub(a), L = d.length();
    this.lineM.position.copy(a);
    this.lineM.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.multiplyScalar(1 / Math.max(L, 1e-4)));
    this.lineM.scale.set(1, Math.max(L, 1e-3), 1);
  }

  // jigging: count flicks (turns of the tip's up-down motion), notice a strike (a sharp lift)
  _jig(tip, dt) {
    this.jig = Math.max(0, this.jig - dt * 0.7);
    this.liftCool -= dt;
    const y = tip.y, f = this.active;
    if (!this.ext) this.ext = { y, t: this.t };
    const d = this.vy > 0.04 ? 1 : this.vy < -0.04 ? -1 : 0;
    if (d && d !== this.dir) {
      const amp = Math.abs(y - this.ext.y), quick = this.t - this.ext.t < 0.7;
      if (this.dir && quick && amp >= FLICK_MIN) this._flick(amp);
      this.ext = { y, t: this.t }; this.dir = d;
    } else if (d === this.dir && ((d > 0 && y > this.ext.y) || (d < 0 && y < this.ext.y))) { /* still travelling */ }
    if (d === 0 && this.t - this.ext.t > 0.7) this.ext = { y, t: this.t };
    // a strike: the tip lifts fast
    if (this.vy > SET_V && this.liftCool <= 0) {
      this.liftCool = 0.35;
      if (f?.state === 'nibble') {
        if (f.nt < f.biteT) { this._flee(f, 'Too soon! It felt the hook.', 4); this.log.push({ ev: 'early', t: this.turnTime }); }
        else if (f.nt <= f.biteT + this._win(f)) this._hook(f);
      }
    }
    // the golden one keeps away from a big jerk
    void tip;
  }
  _flick(amp) {
    if (this.active?.state === 'hooked' || this.liftCool > -0.4) return;   // winding in, or just after a strike: not a jig
    this.lastAmp = amp; this.lastFlick = this.t;
    this.jig = Math.min(3, this.jig + 1);
    this.rod.hand?.pulse(0.08, 10);
    const f = this.active;
    if (f?.state === 'nibble' && f.nt > 0.3 && f.nt < f.biteT && amp > NIBBLE_STILL) { this._flee(f, 'Hold still while it nibbles!', 4); this.log.push({ ev: 'spook', t: this.turnTime }); return; }
    const g = this.fish.find(x => x.gold);
    if (g && amp > SCARE_AMP && (g.state === 'path' || g.state === 'drawn') && this.overHole && Math.hypot(g.pos.x - this.overHole.x, g.pos.z - this.overHole.z) < 0.4) {
      if (g === this.active) this.active = null;
      g.state = 'flee'; g.cool = this.rt + 8;
      this._say('The lantern-fish darted away! Gentler.', this.overHole.clone().add(new V3(0, 0.4, 0)));
      this.log.push({ ev: 'scare', t: this.turnTime });
    }
    // two quick flicks draw the nearest fish swimming by
    if (!this.active && this.jig >= 1.9 && this.overHole) {
      const h = this.overHole;
      const c = this.fish.filter(x => x.state === 'path' && x.cool <= this.rt).map(x => [x, Math.hypot(x.pos.x - h.x, x.pos.z - h.z)]).filter(([, d]) => d <= DRAW_R).sort((a, b) => a[1] - b[1])[0];
      if (c) { this.active = c[0]; c[0].state = 'drawn'; c[0].hole = h; this.log.push({ ev: 'draw', kind: c[0].kind, t: this.turnTime }); }
    }
  }
  _hook(f) {
    f.state = 'hooked'; f.prog = 0; f.running = 0; f.ri = 0; f.runSlip = 0; f.idle = 0; f.slipT = 0; f.sign = 0; f.from = f.pos.clone();
    this.rod.hand?.pulse(0.9, 120);
    this.game.audio?.play('splash', { pos: this._w(f.pos), strength: 0.5 });
    this._say(f.gold ? 'The lantern-fish! Wind it in gently.' : 'Hooked! Wind the reel.', f.hole.clone().add(new V3(0, 0.4, 0)), 0.2);
    this.log.push({ ev: 'hook', kind: f.kind, t: this.turnTime });
  }
  _win(f) { return f.gold && this.L.goldWin ? this.L.goldWin : f.K.win; }
  _flee(f, msg, cool) {
    f.state = 'flee'; f.cool = this.rt + cool;
    if (this.active === f) this.active = null;
    if (msg) this._say(msg, (f.hole || this.holes[0]).clone().add(new V3(0, 0.4, 0)), 0.3);
  }

  // the other hand on the crank: count turns in one direction, slip when winding faster than the fish allows
  _crank(dt) {
    const rod = this.rod;
    if (rod.state !== 'held') { this.crankOn = null; return; }
    const R = this._reel(), cw = this._w(R.c);
    if (!this.crankOn) {
      for (const h of this.game.input.hands) {
        if (h === rod.hand || h.held || !h.connected) continue;
        const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
        if (btn && h.holdPoint().distanceTo(cw) < CRANK_GRAB) { this.crankOn = { h, btn, a: null, rate: 0 }; h.pulse(0.25, 20); this.game.audio?.play('pick', { pos: cw }); }
      }
    }
    const C = this.crankOn;
    if (!C) return;
    if (C.h.up(C.btn) || !C.h.connected) { this.crankOn = null; return; }
    const rel = this._l(C.h.holdPoint()).sub(R.c).applyQuaternion(R.q.clone().invert());
    const a = Math.atan2(rel.y, -rel.z);
    this.crank.rotation.x = -a + Math.PI / 2;
    if (C.a === null) { C.a = a; return; }
    const da = wrap(a - C.a); C.a = a;
    C.rate += (Math.abs(da) / (2 * Math.PI) / Math.max(dt, 1e-3) - C.rate) * clamp(dt / 0.25, 0, 1);
    if (Math.floor(this.t * 8) !== C.tk && Math.abs(da) > 0.02) { C.tk = Math.floor(this.t * 8); C.h.pulse(0.06, 6); }
    const f = this.active;
    if (!f || f.state !== 'hooked') return;
    if (!f.sign) { f.acc = (f.acc || 0) + da; if (Math.abs(f.acc) > 0.5) f.sign = Math.sign(f.acc); return; }
    if (f.running > 0) {
      if (Math.abs(da) > RUN_FREE * 2 * Math.PI * dt) {
        const s = Math.abs(da) / (2 * Math.PI);
        f.prog -= s; f.runSlip += s;
        if (this.t - (f.creak || 0) > 0.2) { f.creak = this.t; this.game.audio?.play('creak', { pos: cw, strength: 0.8 }); }
        this.log.push({ ev: 'runslip', t: this.turnTime });
        if (f.runSlip > f.K.lose) { this._flee(f, f.gold ? 'The lantern-fish threw the hook and swam deep!' : 'It ran and threw the hook!', f.gold ? 999 : 6); this.log.push({ ev: 'lost', kind: f.kind, t: this.turnTime }); }
      }
      return;
    }
    const lim = f.K.limit;
    if (C.rate > lim) {
      f.prog -= (C.rate - lim) * dt * 0.9;
      rod.hand?.pulse(0.45, 20);
      if (this.t - (f.creak || 0) > 0.3) { f.creak = this.t; this.game.audio?.play('creak', { pos: cw, strength: 0.5 }); }
      if (f.slipT++ === 0) this._say('Easy! The drag is slipping.', f.hole.clone().add(new V3(0, 0.4, 0)), 0.5);
      this.log.push({ ev: 'slip', t: this.turnTime });
      if (f.prog < -0.6) { this._flee(f, f.gold ? 'The lantern-fish slipped the hook and swam deep!' : 'It got away!', f.gold ? 999 : 6); this.log.push({ ev: 'lost', kind: f.kind, t: this.turnTime }); }
      return;
    }
    const step = Math.max(0, da * f.sign) / (2 * Math.PI);
    if (step > 0) { f.prog += step; f.idle = 0; }
    if (f.prog >= f.K.turns * this.L.turnsK) this._land(f);
  }
  _land(f) {
    f.state = 'landing'; f.lt = 0; this.active = null;
    const at = this._w(f.hole.clone().add(new V3(0, 0.12, 0)));
    this.game.audio?.play('splash', { pos: at, strength: 0.7 });
    this.game.fx?.burst?.('splash', at, this.pal.white, 0.5);
    this.caught.push(f.kind);
    this.log.push({ ev: 'land', kind: f.kind, t: this.turnTime });
    if (f.gold) {
      this.makeAce(at);
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.ended = true;
      this.detail = `The golden lantern-fish! (${this.caught.length - 1} more)`;
      this.later(1.4, () => this.clear());
      return;
    }
    const total = Math.min(99, this.caught.reduce((s, k) => s + KINDS[k].pts, 0));
    if (total > this.awarded) { this.award(total - this.awarded, f.kind === 'big' ? 'big one!' : 'fish!', at); this.awarded = total; }
    this.detail = `${this.caught.length} fish landed`;
    if (this.fish.every(x => x.gold || x.state === 'landing' || x.state === 'caught') && !this.fish.some(x => x.gold && x.state === 'path' && false)) {
      if (!this.fish.some(x => x.gold && x.state !== 'caught' && x.state !== 'landing')) { this.ended = true; this.later(1.2, () => this.clear()); }
    }
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    if (this.active) this._flee(this.active, null, 99);
    this.game.audio?.play('buzzer', { pos: this._w(this.holes[0]) });
    this.detail = `${this.caught.length} fish landed`;
    this.later(0.8, () => { this.game.fx?.say?.(`${this.caught.length} fish!`, this._w(this.holes[0].clone().add(new V3(0, 0.5, 0)))); this.clear(); });
  }

  // the fish: loops, coming to the lure, nibbling, on the line, landed
  _fish(dt, playing) {
    const pt = playing || this.rt >= 0 ? Math.max(0, this.rt) : this.t;
    for (const f of this.fish) {
      if (f.state === 'caught') continue;
      const home = this._path(f, pt);
      if (f.state === 'path') { this._put(f, home, dt); continue; }
      if (f.state === 'flee') {
        const d = home.clone().sub(f.pos), L = d.length(), s = 0.35 * dt;
        this._put(f, L > s ? f.pos.clone().addScaledVector(d, s / L) : home, dt);
        if (L <= s) f.state = 'path';
        continue;
      }
      if (f.state === 'drawn') {
        if (!playing || !this.lureAt || !this.overHole || this.overHole !== f.hole) { this._flee(f, null, 2); continue; }
        const to = this.lureAt.clone().add(new V3(0, 0, 0.02)), d = to.clone().sub(f.pos), L = d.length(), s = f.K.speed * dt;
        this._put(f, L > s ? f.pos.clone().addScaledVector(d, s / L) : to, dt);
        if (L <= 0.03) { f.state = 'nibble'; f.nt = 0; f.biteT = 0.45 * (f.nib + 1) + 0.25 * ((f.i * 0.37) % 1); f.dip = 0; f.nibbled = 0; f.bit = false; }
        continue;
      }
      if (f.state === 'nibble') {
        if (!playing || !this.overHole || this.overHole !== f.hole) { this._flee(f, null, 2); continue; }
        f.nt += dt;
        const n = Math.floor(f.nt / 0.45);
        if (f.nt < f.biteT && n > f.nibbled && n <= f.nib) { f.nibbled = n; this.rod.hand?.pulse(0.18, 25); f.dip = 0.35; this.game.audio?.play('drip', { pos: this._w(f.pos), strength: 0.15 }); this.log.push({ ev: 'nibble', t: this.turnTime }); }
        if (f.nt >= f.biteT && !f.bit) { f.bit = true; f.dip = 1; this.rod.hand?.pulse(0.85, 140); this.game.audio?.play('drip', { pos: this._w(f.pos), strength: 0.6 }); this.log.push({ ev: 'bite', t: this.turnTime }); }
        f.dip = Math.max(0, f.dip - dt * 3);
        if (f.nt > f.biteT + this._win(f)) { f.bit = false; this._flee(f, 'It took the bait and swam off!', 4); continue; }
        if (f.nt < f.biteT) f.bit = false;
        const at = this.lureAt.clone().add(new V3(0.008 * Math.sin(f.nt * 9), 0, 0.03));
        this._put(f, at, dt, new V3(0, 0, -1));
        continue;
      }
      if (f.state === 'hooked') {
        f.idle += dt;
        // a run: the fish turns and pulls (a long buzz); stop winding until it tires
        const frac = f.prog / (f.K.turns * this.L.turnsK);
        if (f.running > 0) { f.running -= dt; f.idle = 0; this.rod.hand?.pulse(0.7, 30); if (f.running <= 0) this.log.push({ ev: 'runend', t: this.turnTime }); }
        else if (f.ri < f.K.runs.length && frac >= f.K.runs[f.ri]) { f.ri++; f.running = RUN_T; f.runSlip = 0; this.game.audio?.play('splash', { pos: this._w(f.pos), strength: 0.4 }); this._say('It\'s running! Stop winding.', f.hole.clone().add(new V3(0, 0.4, 0)), 0.5); this.log.push({ ev: 'run', t: this.turnTime }); }
        if (!playing || f.idle > 6) { this._flee(f, playing ? 'It shook off the hook.' : null, 6); continue; }
        const k = clamp(f.prog / (f.K.turns * this.L.turnsK), 0, 1);
        const p = f.from.clone().lerp(new V3(f.hole.x, ICE_Y - 0.06, f.hole.z), k);
        p.x += 0.03 * Math.sin(this.t * 6 + f.i) * (1 - k);
        this._put(f, p, dt, new V3(Math.sin(this.t * 6 + f.i), 0.2, -1));
        continue;
      }
      if (f.state === 'landing') {
        f.lt += dt;
        const p = new V3(f.hole.x + 0.18 * clamp(f.lt / 0.5, 0, 1), ICE_Y + 0.02 + 0.15 * Math.sin(Math.min(1, f.lt / 0.5) * Math.PI), f.hole.z + 0.05);
        this._put(f, p, dt, new V3(1, 0, 0));
        f.mesh.rotation.z = 0.4 * Math.sin(this.t * 14);
        if (f.lt > 1.1) f.mesh.scale.setScalar(Math.max(0.01, 1 - (f.lt - 1.1) / 0.4));
        if (f.lt > 1.5) { f.state = 'caught'; f.mesh.visible = false; }
      }
    }
  }

  afterThrow(item) { if (item === this.rod) this.toTray(item); }
  finish() {
    const r = this.rod;
    if (r.hand) { r.hand.held = null; r.hand.holdBtn = null; }
    this.toTray(r); this.crankOn = null;
    super.finish();
  }
  aimTargets() { return this.holes.map(h => this._w(h)); }

  // ------------------------------------------------------------------ a scripted angler
  // Picks up the rod and holds the tip over a hole. Practised anglers pick the fish worth most that will swim past soon
  // (the golden one if they are after it) and start jigging just as it comes by; a young kid just jigs away. Then: stop
  // and wait (young kids take a moment to notice), strike on what they feel (sometimes too early on a nibble), and wind
  // the crank with the other hand at their own pace.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), side = this.side === -1 ? 'left' : 'right', os = side === 'left' ? 'right' : 'left';
    const P = {}; for (const key in BOT) P[key] = bySkill(skill, BOT[key]);
    P.gold = clamp(P.gold, 0, 1); P.early = clamp(P.early, 0, 1);
    const wantGold = rnd() < P.gold;
    const pitch = -0.4, qR = this.rootQ.clone().multiply(rx(pitch)), tipOff = new V3(0, 0, -ROD_L).applyQuaternion(rx(pitch));
    const handFor = tip => this.kit.toWorld(tip.clone().sub(tipOff));
    const oh = d.hand(os);
    await d.grab(side, this.rod, this.kit.toWorld([0, 1.0, 0.05]));
    let hole = this.holes[0], tip = this._tip();
    let phase = 'go', pt = 0, target = null, wait = 0, jt = 0, react = 0, lifted = 0, nibSeen = 0, offPhase = 'away', crankA = 0, pace = 1, ot = 0, runSeen = false, runDelay = 0;
    const amp = Math.max(0.012, P.amp * (1 + 0.15 * g()));
    // which fish will be the nearest one swimming by a hole, and when (the one a jig would draw then)
    const drawable = (h, s) => {
      let best = null, bd = DRAW_R * 0.85;
      for (const x of this.fish) {
        if (x.state === 'caught' || x.state === 'landing' || x.state === 'hooked' || this.rt + s < x.cool) continue;
        const q = this._path(x, this.rt + s), dd = Math.hypot(q.x - h.x, q.z - h.z);
        if (dd < bd) { bd = dd; best = x; }
      }
      return best;
    };
    const pick = () => {
      if (skill < 0.4) return null;
      let best = null;
      for (const h of this.holes) {
        const seen = new Set();
        for (let s = 0.3; s <= 8; s += 0.1) {
          const x = drawable(h, s);
          if (!x || seen.has(x)) continue;
          seen.add(x);
          if (x.gold && !wantGold) continue;
          const v = (x.gold ? 70 : x.K.pts * (1 + 0.25 * g() * (1 - skill))) / (s + 2.5);
          if (!best || v > best.v) best = { f: x, h, s, v, at: this.rt + s };
        }
      }
      return best;
    };
    const nearestOk = (f, h) => [0.2, 0.45, 0.7, 0.95].every(s => drawable(h, s) === f);
    const base = () => new V3(hole.x, ICE_Y + 0.15, hole.z);
    await d.custom(side, (h, t, dt) => {
      if (!alive()) { oh.grip = 0; return true; }
      pt += dt;
      const f = this.active;
      let want = base();
      if (phase === 'go') { if (tip.distanceTo(want) < 0.01) { phase = 'choose'; pt = 0; } }
      else if (phase === 'choose') {
        target = pick();
        if (target) { hole = target.h; phase = 'wait'; } else phase = 'jig';
        pt = 0; jt = 0;
      } else if (phase === 'wait') {
        if (f) { phase = 'notice'; pt = 0; wait = P.notice; }
        else if (target.f.state !== 'path' && target.f.state !== 'flee') phase = 'choose';
        else if (nearestOk(target.f, hole) && tip.distanceTo(want) < 0.02) phase = 'jig';
        else if (this.rt > target.at + 1.5) phase = 'choose';
      } else if (phase === 'jig') {
        jt += dt;
        want.y += amp * Math.sin(2 * Math.PI * 2.1 * jt);
        if (f) { phase = 'notice'; pt = 0; wait = Math.max(0.05, P.notice * (1 + 0.3 * g())); }
        else if (target && jt > 2.5) phase = 'choose';
        else if (!target && jt > 4) { jt = 0; hole = this.holes[Math.floor(rnd() * this.holes.length)]; }
      } else if (phase === 'notice') {
        // still jigging until they notice the fish has come
        jt += dt;
        if (pt < wait) want.y += amp * Math.sin(2 * Math.PI * 2.1 * jt);
        else { phase = 'still'; pt = 0; nibSeen = 0; react = -1; }
        if (!f) phase = 'choose';
      } else if (phase === 'still') {
        if (!f) { phase = 'choose'; }
        else if (f.state === 'hooked') { phase = 'reel'; pt = 0; offPhase = 'reach'; ot = 0; pace = Math.max(0.3, (P.pace + P.paceSd * g()) * (f?.gold ? P.care : 1)); }
        else if (f.state === 'nibble') {
          if (f.nibbled > nibSeen) { nibSeen = f.nibbled; if (rnd() < P.early) { react = 0.12 + 0.1 * rnd(); } }
          if (f.bit && react < 0) react = Math.max(0.06, P.react + P.reactSd * g());
          if (react >= 0) { react -= dt; if (react <= 0) { phase = 'lift'; pt = 0; lifted = 0; } }
        }
      } else if (phase === 'lift') {
        lifted = Math.min(0.15, lifted + dt * 1.25);
        want.y += lifted;
        if (pt > 0.25) { phase = f?.state === 'hooked' ? 'reel' : 'choose'; pt = 0; offPhase = 'reach'; ot = 0; pace = Math.max(0.3, (P.pace + P.paceSd * g()) * (f?.gold ? P.care : 1)); }
      } else if (phase === 'reel') {
        want.y += 0.12;
        if (!f || f.state !== 'hooked') { phase = 'choose'; oh.grip = 0; offPhase = 'away'; }
      }
      // the rod hand moves toward where the tip should be
      const dv = want.clone().sub(tip), L = dv.length(), s = (phase === 'jig' || phase === 'notice' || phase === 'lift' ? 3 : phase === 'still' ? 0.25 : P.move) * dt;
      if (L > s) tip.addScaledVector(dv, s / L); else tip.copy(want);
      h.pos.copy(handFor(tip)); h.quat.copy(qR); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      // the other hand: reach for the crank, squeeze, wind
      const R = this._reel(), rq = R.q;
      const knob = a => this._w(R.c.clone().add(new V3(-0.03, CRANK_R * Math.sin(a), -CRANK_R * Math.cos(a)).applyQuaternion(rq)));
      const place = w => { oh.pos.copy(w.clone().sub(oh.holdOffset.clone().applyQuaternion(oh.quat))); oh.aimPos.copy(oh.pos); };
      if (offPhase === 'reach') {
        ot += dt;
        const w = knob(crankA), cur = oh.holdPoint(), dd = w.clone().sub(cur), LL = dd.length(), ss = 1.2 * dt;
        place(LL > ss ? cur.addScaledVector(dd, ss / LL) : w);
        if (LL <= ss) { oh.grip = 1; offPhase = 'wind'; ot = 0; }
      } else if (offPhase === 'wind') {
        ot += dt;
        // a run: stop winding a reaction time after the buzz starts, start again a moment after it ends
        const run = f?.running > 0;
        if (run !== runSeen) { runSeen = run; runDelay = Math.max(0.05, (run ? 1 : 0.7) * (P.react + P.reactSd * g())); }
        runDelay -= dt;
        const stopped = runDelay > 0 ? !run : run;
        if (ot > 0.1 && !stopped) crankA += 2 * Math.PI * pace * (f?.K.limit || 1.5) * dt;
        if (Math.floor(crankA / (2 * Math.PI)) !== this._botTurn) { this._botTurn = Math.floor(crankA / (2 * Math.PI)); pace = Math.max(0.3, (P.pace + P.paceSd * g()) * (f?.gold ? P.care : 1)); }
        place(knob(crankA));
        if (!f || f.state !== 'hooked') { oh.grip = 0; offPhase = 'away'; }
      } else if (offPhase === 'away') {
        oh.grip = 0;
        place(this.kit.toWorld([-0.25 * (this.side || 1), 0.95, STAND]));
      }
      return false;
    });
  }
}

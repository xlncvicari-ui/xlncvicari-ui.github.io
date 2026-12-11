// ICE PUCK SHOT: a long waist-high strip of clear ice runs from your hands to a little goal at the far end, framed in
// teal with a soft snow net. Pick up the short ice stick (grip); a puck waits on the glowing spot in front of you.
// Sweep or slap the blade through it and it glides off down the ice. The goal's four corners are lit: a low corner
// on each side and two top corners, one of them gold. An ice-block keeper glides across the mouth on a slow, fixed
// rhythm (the same every turn), so you pick your moment.
// Real-life trick (shooting in hockey): the puck goes where the blade is travelling when it meets it, so follow through
// toward the corner and keep the blade low and square for a flat shot; to lift it, scoop: the blade rises as it meets
// the puck. And shoot where the goalie is going away from, not where he is.
// Here: the puck leaves along the blade's path at 1.45 x its speed; the blade's upward speed lifts it (a chip). It is
// Europa: gravity is 1.3 m/s2, so a chipped puck floats up into the top corners on a slow, lovely arc. The puck slides
// on the ice with a little friction, bounces off the clear side boards, the keeper and the posts. Its glide is worked
// out here (not by the physics engine) so a shot is exactly repeatable: same swing, same puck path.
// Points (5 pucks): a low corner 16, a top corner 20, anywhere else in the goal 8, a save or a miss 0.
// ACE: the gold top corner. It ends the turn.
// Layouts: One Keeper (one block glides the whole mouth), Two Keepers (a block on each half, at their own slow paces),
// Bank Shot (no keeper; a stone lantern stands in the middle of the ice in front of the goal, so you play the puck
// off the side boards round it, like a billiards cushion).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { groups, G } from '../core/phys.js';
import { Booth } from './base.js';
import { torii, stoneLantern, bamboo, iceCrystal, pine, backdrop, steamPool, chime, beadLine, tint } from './europa-deco.js';

const STAND = 0.35;                                   // you stand here on every line (the puck spot has to be in reach)
const TY = 0.82, PR = 0.038, PH = 0.0125;             // ice top, puck radius, puck half height
const SZ = -0.45, GZ = -2.45;                          // the puck spot (z), the goal line
const GW = 0.62, GH = 0.24, GD = 0.22;                 // goal mouth width, height, net depth
const CW = 0.11, LOW = 0.085, TOP = 0.12, GOLDW = 0.06; // corner zone width (puck centre), low zone below / top zone above (centre height), gold patch
const GRAV = 1.315, DECEL = 0.18, GAIN = 1.45, LIFT = 1.1, VMAX = 7;
const SL = 0.5, PITCH = -0.9;                          // stick: grip to blade, how far it is tipped down when the blade is flat
const BLADE = new V3(0, 0, -SL), BLW = 0.13;
const KD = 0.1, KZ = GZ + 0.1;               // keeper block width, depth, centre z
const NOHIT = groups(G.ITEM, 0);
const PTS = { low: 16, top: 20, mid: 8 };

// keepers: amplitude, centre, period (s), phase. side: half width of the ice; block: a stone lantern (x, z, half w, half d);
// gold: which top corner is gold (-1 left, 1 right)
const LAYOUTS = [
  { name: 'One Keeper', side: 0.43, gold: -1, keepers: [{ x: 0, A: 0.21, P: 3.4, ph: 0, w: 0.2 }] },
  { name: 'Two Keepers', side: 0.43, gold: 1, keepers: [{ x: -0.12, A: 0.12, P: 2.6, ph: 0.6, w: 0.13 }, { x: 0.12, A: 0.12, P: 3.3, ph: 2.1, w: 0.13 }] },
  { name: 'Bank Shot', side: 0.55, gold: -1, keepers: [], block: { x: 0, z: -1.45, hw: 0.17, hd: 0.12 } },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const rx = a => new Q().setFromAxisAngle(new V3(1, 0, 0), a);
// scripted players: angle error (rad), speed error (fraction), lift error (m/s), blade speed (m/s), how often they go for
// a top corner, for the gold one, wait for the keeper to glide away, how far out toward the corner they dare aim
const BOT = { ang: [0.05, 0.025, 0.013], spd: [0.12, 0.05, 0.03], vy: [0.12, 0.05, 0.035], V: [2.6, 3.0, 3.4], top: [0.1, 0.5, 0.8], gold: [0.02, 0.24, 0.25], wait: [0.1, 0.7, 1], wide: [0.55, 0.9, 1] };

export default class IcePuckShot extends Booth {
  static info = {
    id: 'puckshot', name: 'Ice Puck Shot', icon: 'puck',
    how: 'Sweep the stick through the puck into the lit corners. Scoop to lift it.', ace: 'The gold top corner',
    tip: 'Follow through toward the corner. Shoot where the ice keeper is gliding away from.',
    items: 5, shell: { w: 2.6, d: 3.2, walls: false, back: false, counter: false }, settleMax: 9, wrap: 1.0,
    lines: { junior: STAND, regular: STAND, pro: STAND }, throwZ: -9,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const ice = p.ice ?? p.glass, snow = p.snow ?? p.white, stone = p.stone ?? p.metal, sand = p.sand ?? p.cream;
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    const z0 = -0.22, z1 = GZ - GD - 0.12, len = z0 - z1, zc = (z0 + z1) / 2, S = L.side;
    // raked sand round the rink, a few smooth stones
    k.box(2.5, 0.02, 3.3, [0, 0.11, -1.35], sand, { ground: false, shade: 0 });
    for (let z = -0.1; z > -3.0; z -= 0.1) for (const s of [-1, 1]) k.box(0.55, 0.005, 0.016, [s * (S + 0.45), 0.123, z], new THREE.Color(sand).multiplyScalar(0.9).getHex(), { ground: false, shade: 0 });
    for (const [x, z, r] of [[-1.0, -0.6, 0.12], [1.05, -2.3, 0.16], [-1.0, -2.9, 0.1]]) k.sphere(r, [x, 0.12, z], stone, { scale: [1, 0.5, 0.85], seg: 12 });
    // the ice table: snow-white legs, a thick slab of clear ice, a glowing start spot, faint lines frozen in it
    for (const x of [-S + 0.08, S - 0.08]) for (const z of [z0 - 0.15, zc, z1 + 0.15]) k.box(0.08, TY - 0.06, 0.08, [x, (TY - 0.06) / 2, z], snow, {});
    k.box(2 * S, 0.06, len, [0, TY - 0.03, zc], ice, { collide: true, mat: 'ice', ground: false });
    k.cyl(0.055, 0.055, 0.004, [0, TY + 0.002, SZ], p.bulb, { glow: true, seg: 20, ground: false });
    k.torus(0.07, 0.004, [0, TY + 0.003, SZ], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 24, ground: false });
    for (const z of [-1.2, -1.9]) k.box(2 * S - 0.06, 0.002, 0.012, [0, TY + 0.001, z], p.cloth1, { ground: false });
    // clear ice side boards with a teal cap rail, and a low back bank of snow behind the goal
    for (const s of [-1, 1]) {
      k.box(0.03, 0.12, len, [s * (S + 0.015), TY + 0.06, zc], ice, { collide: true, mat: 'ice', ground: false });
      k.box(0.04, 0.015, len, [s * (S + 0.015), TY + 0.125, zc], p.trim, { ground: false });
    }
    k.box(2 * S + 0.06, 0.16, 0.14, [0, TY + 0.08, z1 + 0.05], snow, { collide: true, mat: 'snow', ground: false });
    // the goal: teal posts and bar, a soft snow net (back and sides), lit corners
    for (const s of [-1, 1]) k.cyl(0.018, 0.018, GH + 0.018, [s * (GW / 2 + 0.018), TY + (GH + 0.018) / 2, GZ], p.trim, { seg: 10 });
    k.cyl(0.018, 0.018, GW + 0.072, [0, TY + GH + 0.018, GZ], p.trim, { rot: [0, 0, Math.PI / 2], seg: 10 });
    k.box(GW + 0.04, GH + 0.02, 0.01, [0, TY + GH / 2, GZ - GD], snow, {});
    for (const s of [-1, 1]) k.box(0.01, GH + 0.02, GD, [s * (GW / 2 + 0.02), TY + GH / 2, GZ - GD / 2], snow, {});
    k.box(GW + 0.04, 0.01, GD, [0, TY + GH + 0.02, GZ - GD / 2], snow, {});
    for (let i = 1; i < 6; i++) k.box(0.004, GH, 0.004, [-GW / 2 + GW * i / 6, TY + GH / 2, GZ - GD + 0.008], p.cloth1, { ground: false });
    const zoneX = GW / 2 - PR - CW / 2;
    for (const sx of [-1, 1]) for (const top of [false, true]) {
      const gold = top && sx === L.gold, y = top ? TY + GH - 0.045 : TY + 0.045, c = gold ? p.gold : top ? p.bulb2 : p.bulb;
      const w = gold ? 0.09 : CW + 0.04, hh = gold ? 0.09 : 0.08, x = gold ? sx * (GW / 2 - w / 2 - 0.006) : sx * (zoneX + 0.03), yy = gold ? TY + GH - hh / 2 - 0.006 : y, z = GZ - GD + 0.012;
      k.box(w, 0.012, 0.008, [x, yy + hh / 2, z], c, { glow: true, ground: false });
      k.box(w, 0.012, 0.008, [x, yy - hh / 2, z], c, { glow: true, ground: false });
      for (const e of [-1, 1]) k.box(0.012, hh, 0.008, [x + e * w / 2, yy, z], c, { glow: true, ground: false });
      if (gold) k.sphere(0.025, [x, TY + GH + 0.1, GZ], p.gold, { glow: true, seg: 10 });
    }
    // paper lanterns on poles at the four corners of the rink
    for (const [x, z] of [[-S - 0.35, -0.5], [S + 0.35, -0.5], [-S - 0.35, GZ], [S + 0.35, GZ]]) {
      k.cyl(0.018, 0.022, 1.45, [x, 0.72, z], p.wood, { seg: 8 });
      k.sphere(0.085, [x, 1.5, z], p.bulb, { glow: true, seg: 12, scale: [1, 1.25, 1] });
      k.cyl(0.05, 0.05, 0.02, [x, 1.62, z], p.dark, { seg: 10 });
    }
    // the stone lantern in the ice (Bank Shot)
    if (L.block) {
      const B = L.block;
      k.box(B.hw * 2, 0.16, B.hd * 2, [B.x, TY + 0.08, B.z], stone, { collide: true, mat: 'stone' });
      k.box(B.hw * 1.4, 0.18, B.hd * 1.4, [B.x, TY + 0.25, B.z], stone, {});
      k.box(B.hw * 0.9, 0.08, B.hd * 0.9, [B.x, TY + 0.38, B.z], p.bulb, { glow: true });
      k.cone(B.hw * 1.6, 0.14, [B.x, TY + 0.49, B.z], stone, { seg: 4, rot: [0, Math.PI / 4, 0] });
    }
    // the keepers: glassy ice blocks with a teal band (meshes; their glide is worked out with the puck's)
    const kmat = new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.85, shininess: 110, specular: 0xffffff });
    const kgeo = merged([
      { geom: new THREE.BoxGeometry(0.2, GH + 0.02, KD), color: ice, pos: [0, (GH + 0.02) / 2, 0] },
      { geom: new THREE.BoxGeometry(0.204, 0.025, KD + 0.004), color: p.trim, pos: [0, GH * 0.62, 0] },
      { geom: new THREE.BoxGeometry(0.03, 0.03, 0.01), color: p.dark, pos: [-0.04, GH * 0.8, KD / 2] },
      { geom: new THREE.BoxGeometry(0.03, 0.03, 0.01), color: p.dark, pos: [0.04, GH * 0.8, KD / 2] },
    ]);
    this.keepers = L.keepers.map(K => { const m = new THREE.Mesh(kgeo, kmat); m.scale.x = K.w / 0.2; this.root.add(m); return { ...K, mesh: m }; });

    this.t0 = 0; this.pucks = [];
    this.items.push(this._stick());
    this.tool.index = 0;
    this.onStep(dt => this._step(dt));
    this._keepers(0);
    this.decor();
  }

  // ---- round six: the scenery round the rink (looked at, never played on: nothing here has a collider)
  decor() {
    const k = this.kit, p = this.pal, S = this.L.side;
    // a timber gate stands over the goal, so you shoot into its frame
    torii(k, p, { z: GZ - 0.35, w: 2.3, h: 2.15, post: 0.055 });
    chime(k, p, 0, 1.62, GZ - 0.32);
    // behind: a low stone wall with a timber cap, ice cliffs, pines at the corners, ice crystals at the wall's foot
    backdrop(k, p, { x0: -1.3, x1: 1.3, z: -3.15, seed: 31, h: 2.1 });
    pine(k, p, -1.05, -3.45, 1.7, 2);
    pine(k, p, 1.1, -3.5, 1.5, 4);
    iceCrystal(k, p, -0.55, 0.1, -3.0, 0.55, 41, true);
    iceCrystal(k, p, 0.62, 0.1, -3.02, 0.42, 42);
    // beside the rink: a stone lantern, a little steaming pool, bamboo
    stoneLantern(k, p, -1.05, -1.75, 1.05);
    steamPool(k, p, 1.0, -1.55, 0.22, 5);
    bamboo(k, p, -1.15, -1.05, 4, 1.6, 8);
    bamboo(k, p, 1.18, -0.95, 3, 1.4, 12);
    // trim: a bead line along each cap rail, snow lumps on the corners of the table
    for (const s of [-1, 1]) beadLine(k, p, [s * (S + 0.015), TY + 0.142, -0.3], [s * (S + 0.015), TY + 0.142, GZ - GD], 18, [p.trim, p.cream]);
    for (const s of [-1, 1]) k.sphere(0.07, [s * (S + 0.02), TY + 0.13, GZ - GD - 0.08], p.snow, { seg: 8, scale: [1.2, 0.6, 1.1], ground: false, shade: 0 });
  }

  // ------------------------------------------------------------------ the stick (a tool) and the pucks
  _stick() {
    const p = this.pal, ice = p.ice ?? p.glass;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.014, 0.016, SL + 0.08, 10), color: p.wood, pos: [0, 0, 0.04 - (SL + 0.08) / 2 + 0.02], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.019, 0.019, 0.12, 10), color: p.trim, pos: [0, 0, 0.02], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.021, 10, 8), color: p.cloth1, pos: [0, 0, 0.085] },
      { geom: new THREE.BoxGeometry(BLW, 0.04, 0.014), color: ice, pos: [0.02, 0, -SL], rot: [-PITCH, 0, 0] },
      { geom: new THREE.BoxGeometry(BLW, 0.008, 0.016), color: p.trim, pos: [0.02, -0.016, -SL], rot: [-PITCH, 0, 0] },
      // round six: tape wraps up the shaft, a cream heel and a trim toe cap on the blade, a glassy edge line
      ...[-0.12, -0.16, -0.2].map(z => ({ geom: new THREE.CylinderGeometry(0.0165, 0.0165, 0.012, 10), color: p.cloth1, pos: [0, 0, z], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.CylinderGeometry(0.017, 0.017, 0.03, 10), color: p.dark, pos: [0, 0, -SL + 0.07], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.022, 10, 6), color: p.cream, pos: [-BLW / 2 + 0.02, 0, -SL], rot: [-PITCH, 0, 0], scale: [0.6, 1, 0.45] },
      { geom: new THREE.BoxGeometry(0.012, 0.044, 0.018), color: p.trim, pos: [0.02 + BLW / 2, 0, -SL], rot: [-PITCH, 0, 0] },
      { geom: new THREE.BoxGeometry(BLW * 0.8, 0.003, 0.0165), color: p.white, pos: [0.025, 0.012 * Math.cos(PITCH), -SL - 0.012 * Math.sin(PITCH)], rot: [-PITCH, 0, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1.2, STAND - 0.3], [
      { type: 'capsule', r: 0.016, hh: SL / 2, pos: new V3(0, 0, -SL / 2), quat: rx(Math.PI / 2) },
      { type: 'box', hx: BLW / 2, hy: 0.02, hz: 0.007, pos: BLADE.clone(), quat: rx(-PITCH) },
    ], { mat: 'wood', mass: 0.3 });
    this.tool = this.item(t, { kind: 'stick', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.1 });
    return this.tool;
  }
  makeItem(i) {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(PR, PR, PH * 2, 20), color: p.dark },
      { geom: new THREE.CylinderGeometry(PR * 0.6, PR * 0.6, PH * 2 + 0.002, 20), color: p.trim },
      { geom: new THREE.CylinderGeometry(PR * 0.3, PR * 0.3, PH * 2 + 0.004, 14), color: p.bulb, glow: true },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.3 + i * 0.1, TY + PH, SZ], { type: 'cyl', r: PR, hh: PH }, { mat: 'ice', mass: 0.16 });
    const it = this.item(t, { kind: 'puck', radius: PR });
    it.sim = { p: new V3(), v: new V3(), live: false };
    this.pucks.push(it);
    return it;
  }
  _buildTray() { return new THREE.Group(); }
  // the stick hangs on a little rack at the near edge of the ice; pucks wait in a stack by the spot
  slotPos(i) {
    if (i === 0) return this.kit.toWorld([0, TY + 0.2 + (this.fitY || 0) * 0.5, -0.12]);
    return this.kit.toWorld([0.27, TY + PH + (i - 1) * (PH * 2 + 0.002), SZ + 0.12]);
  }
  restQuat(it) { return it?.kind === 'stick' ? this.kit.quatWorld([Math.PI / 2 + 0.2, 0, 0]) : this.kit.quatWorld([0, 0, 0]); }
  grabbable(it, h) { return it.kind === 'stick' && it.state !== 'held' && super.grabbable(it, h); }
  pointedItem(h) { const it = super.pointedItem(h); return it === this.tool ? it : null; }

  setup() {
    this.items.forEach((it, i) => { it.index = i; });
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = this.game.phys.time;
    this.goals = []; this.heldT = 0; this.prevBlade = null;
    for (const pk of this.pucks) pk.sim.live = false;
    this.onSpot = null;
    this._next();
    this.detail = '';
  }
  get clock() { return this.game.phys.time - this.t0; }
  _next() {
    const pk = this.pucks.find(x => x.state === 'rest' && !x.counted && x !== this.onSpot && !x.sim.live);
    this.onSpot = pk || null;
    if (pk) pk.rest(this.kit.toWorld([0, TY + PH + 0.0005, SZ]), this.kit.quatWorld([0, 0, 0]));
  }

  // ------------------------------------------------------------------ keepers (booth-local x at keeper time s)
  keeperX(K, s) { return K.x + K.A * Math.sin(2 * Math.PI * s / K.P + K.ph); }
  _keepers(s) { for (const K of this.keepers) K.mesh.position.set(this.keeperX(K, s), TY, KZ); }

  // ------------------------------------------------------------------ the puck's glide (booth-local; shared with the bots' aim)
  // st = { p, v, done, goal, zone }. s = keeper time (null: ignore keepers). Returns an event name or null.
  _move(st, dt, s) {
    const L = this.L, p = st.p, v = st.v;
    const air = p.y > TY + PH + 1e-4 || v.y > 0;
    if (air) {
      v.y -= GRAV * dt;
    } else {
      const sp = Math.hypot(v.x, v.z);
      if (sp > 0) { const k = Math.max(0, sp - DECEL * dt) / sp; v.x *= k; v.z *= k; }
    }
    const pz = p.z;
    p.addScaledVector(v, dt);
    let ev = null;
    if (p.y < TY + PH) { p.y = TY + PH; if (v.y < -0.25) { v.y = -v.y * 0.2; ev = 'land'; } else v.y = 0; v.x *= 0.96; v.z *= 0.96; }
    // side boards
    const S = L.side - PR;
    if (Math.abs(p.x) > S && Math.sign(v.x) === Math.sign(p.x)) { p.x = Math.sign(p.x) * S; v.x *= -0.8; v.z *= 0.97; ev = 'board'; }
    // the stone lantern
    if (L.block) ev = this._boxHit(p, v, L.block.x, L.block.z, L.block.hw, L.block.hd, 0, 0.35) || ev;
    // keepers
    if (s != null) for (const K of this.keepers) if (p.y - TY < GH + 0.02 + PH) {
      const kx = this.keeperX(K, s), kv = 2 * Math.PI * K.A / K.P * Math.cos(2 * Math.PI * s / K.P + K.ph);
      if (this._boxHit(p, v, kx, KZ, K.w / 2, KD / 2, kv, 0.35)) { ev = 'save'; st.saved = true; }
    }
    // the goal line
    if (pz >= GZ && p.z < GZ && !st.goal) {
      const hy = p.y - TY, ax = Math.abs(p.x);
      if (ax <= GW / 2 - PR && hy <= GH - PR * 0.5) {
        st.goal = true;
        st.zone = ax >= GW / 2 - PR - CW ? (hy >= TOP ? (Math.sign(p.x) === L.gold && ax >= GW / 2 - PR - GOLDW && hy >= GH - PR * 0.5 - GOLDW ? 'gold' : 'top') : hy <= LOW ? 'low' : 'mid') : 'mid';
        st.gx = p.x; st.gy = hy;
        return 'goal';
      }
      if (ax < GW / 2 + PR + 0.02 && hy < GH + PR + 0.02) { p.z = GZ + 0.001; v.z = -v.z * 0.35; v.x *= 0.6; return 'post'; }
      st.done = true; v.set(0, 0, 0); return 'wide';
    }
    if (st.goal && p.z < GZ - GD + PR) { p.z = GZ - GD + PR; v.multiplyScalar(0); }
    if (st.goal) v.multiplyScalar(Math.max(0, 1 - 6 * dt));
    if (p.z > SZ + 0.15 && v.z > 0) { st.done = true; v.set(0, 0, 0); return 'back'; }
    if (!air && Math.hypot(v.x, v.z) < 0.05) { v.set(0, 0, 0); st.done = true; }
    return ev;
  }
  // circle (in x-z) against a box: push out, bounce off its moving face
  _boxHit(p, v, cx, cz, hw, hd, vx, e) {
    const qx = clamp(p.x, cx - hw, cx + hw), qz = clamp(p.z, cz - hd, cz + hd);
    const dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
    if (d >= PR) return null;
    const nx = d > 1e-6 ? dx / d : (Math.abs(p.x - cx) / hw > Math.abs(p.z - cz) / hd ? Math.sign(p.x - cx) : 0), nz = d > 1e-6 ? dz / d : (nx ? 0 : Math.sign(p.z - cz) || 1);
    p.x = qx + nx * PR; p.z = qz + nz * PR;
    const rvx = v.x - vx, vn = rvx * nx + v.z * nz;
    if (vn < 0) { v.x -= (1 + e) * vn * nx; v.z -= (1 + e) * vn * nz; }
    return 'hit';
  }

  // ------------------------------------------------------------------ 120 Hz: keepers, the stick meeting the puck, flying pucks
  _blade(q, pos) { return BLADE.clone().applyQuaternion(q).add(pos); }
  _step(dt) {
    const s = this.clock;
    this._keepers(s);
    // the stick's blade, booth-local, and its speed from this frame's hand motion
    const tl = this.tool;
    if (tl.state === 'held' && this.state === 'play') {
      this.heldT += dt;
      const bt = tl.body.translation(), br = tl.body.rotation();
      const cur = this.kit.toLocal(this._blade(new Q(br.x, br.y, br.z, br.w), new V3(bt.x, bt.y, bt.z)));
      const prev = this.prevBlade; this.prevBlade = cur;
      const pk = this.onSpot;
      if (prev && pk && pk.state === 'rest' && this.heldT > 0.15) {
        const c = new V3(0, TY + PH, SZ), seg = cur.clone().sub(prev), L2 = Math.max(1e-9, seg.lengthSq());
        const u = clamp(c.clone().sub(prev).dot(seg) / L2, 0, 1), P = prev.clone().addScaledVector(seg, u);
        if (Math.hypot(P.x - c.x, P.z - c.z) < PR + BLW / 2 && Math.abs(P.y - c.y) < 0.045) {
          const bv = this._bladeVel(), vh = Math.hypot(bv.x, bv.z);
          if (vh > 0.5 && (c.x - P.x) * bv.x + (c.z - P.z) * bv.z > -0.02) this._strike(pk, bv);
        }
      }
    } else { this.prevBlade = null; this.heldT = 0; }
    // pucks on the ice
    for (const pk of this.pucks) {
      const st = pk.sim;
      if (!st.live || pk.state !== 'flying') continue;
      const p0 = st.p.clone(), ev = this._move(st, dt, s);
      if (ev) this._event(pk, ev);
      const w0 = this.kit.toWorld(p0), w1 = this.kit.toWorld(st.p), v = w1.sub(w0).multiplyScalar(1 / dt);
      pk.body.setTranslation(w0, true); pk.body.setLinvel(v, true); pk.body.setAngvel({ x: 0, y: st.done ? 0 : 3, z: 0 }, true);
      if (st.done && v.lengthSq() < 1e-6) { st.live = false; pk.body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
    }
  }
  _bladeVel() {
    const it = this.tool;
    const a = this._blade(it.to.q, it.to.p), b = this._blade(it.from.q, it.from.p);
    return a.sub(b).multiplyScalar(1 / it.fdt).applyQuaternion(this.invQ);
  }
  _strike(pk, bv) {
    const vh = Math.hypot(bv.x, bv.z), sp = clamp(vh * GAIN, 0.5, VMAX), k = sp / vh;
    let vy = clamp(bv.y * LIFT, 0, 2.2); if (vy < 0.12) vy = 0;
    const v = new V3(bv.x * k, vy, bv.z * k), p = new V3(0, TY + PH, SZ);
    this.launch(pk, this.kit.toWorld(p), v.clone().applyQuaternion(this.rootQ));
    pk._groups(NOHIT); pk.body.setGravityScale(0, true);
    pk.sim.p.copy(p); pk.sim.v.copy(v); pk.sim.live = true; pk.sim.done = false; pk.sim.goal = false; pk.sim.saved = false; pk.sim.zone = null;
    this.onSpot = null;
    this.tool.hand?.pulse(clamp(0.3 + sp / 10, 0.3, 0.9), 40);
    this.game.audio?.play('thunk', { pos: this.kit.toWorld(p), strength: clamp(sp / 6, 0.3, 1) });
    this.log.push({ ev: 'strike', speed: +sp.toFixed(2), vy: +vy.toFixed(2), t: this.turnTime });
    if (this.used < this.info.items) this.later(0.6, () => this._next());
  }
  _event(pk, ev) {
    const st = pk.sim, at = this.kit.toWorld(st.p);
    if (ev === 'board') this.game.audio?.play('glass', { pos: at, strength: 0.5 });
    else if (ev === 'post') { this.game.audio?.play('metal', { pos: at, strength: 0.7 }); this.game.fx?.say?.('Off the post!', at.clone().add(new V3(0, 0.3, 0))); }
    else if (ev === 'save' && !st.saidSave) { st.saidSave = true; this.game.audio?.play('thunk', { pos: at, strength: 0.6 }); this.game.fx?.say?.('Saved!', at.clone().add(new V3(0, 0.35, 0))); }
    else if (ev === 'goal') {
      const z = st.zone, top = this.kit.toWorld([st.gx, TY + GH + 0.25, GZ]);
      this.goals.push(z);
      this.game.audio?.play('splash', { pos: at, strength: 0.3 });
      if (z === 'gold') { this.makeAce(top); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.later(1.2, () => this.clear()); }
      else { this.award(PTS[z], z === 'mid' ? 'goal' : z === 'top' ? 'top corner!' : 'corner!', top); this.game.fx?.burst?.('sparkle', at, this.pal.bulb, z === 'mid' ? 0.4 : 0.8); }
      for (const h of this.game.input.hands) if (h.held === this.tool) h.pulse(0.5, 60);
    }
    else if (ev === 'land') this.game.audio?.play('glass', { pos: at, strength: 0.25 });
  }

  afterThrow(item) {
    if (item.kind !== 'puck') { this.toTray(item); return; }
    item.sim.live = false;
    const c = n => this.goals.filter(z => z === n).length;
    this.detail = `${this.goals.length} goal${this.goals.length === 1 ? '' : 's'}: ${c('low') + c('top')} corner${c('low') + c('top') === 1 ? '' : 's'}${this.ace ? ' + GOLD' : ''}`;
    if (this.used >= this.info.items && !this.pucks.some(x => x.state === 'flying')) this.clear();
  }
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  tick() { const t = this.tool; if (t.state === 'flying' && t.position.y < this.root.position.y + 0.3) this.toTray(t); }
  idleTick() { this._keepers(this.clock); }
  aimTargets() { return [-1, 1].map(s => this.kit.toWorld([s * (GW / 2 - PR - CW / 2), TY + 0.05, GZ])); }

  // ------------------------------------------------------------------ a scripted player
  // Where a shot ends up: the puck's own glide from the spot, keepers left out (they are timed separately)
  _predict(v) {
    const st = { p: new V3(0, TY + PH, SZ), v: v.clone(), done: false, goal: false };
    for (let i = 0; i < 1200 && !st.done; i++) {
      const pz = st.p.z, ev = this._move(st, 1 / 120, null);
      if (ev === 'goal') return { x: st.gx, y: st.gy, t: (i + 1) / 120, zone: st.zone };
      if (pz >= GZ && st.p.z >= GZ && ev === 'post') return null;
    }
    return null;
  }
  // a shot at goal-line point (x, height above ice): scan the direction, then lift for the height
  _plan(x, hy, V) {
    let best = null;
    for (let a = -0.75; a <= 0.75; a += 0.004) {
      const r = this._predict(new V3(Math.sin(a) * V, 0, -Math.cos(a) * V));
      if (r && (!best || Math.abs(r.x - x) < best.err)) best = { a, err: Math.abs(r.x - x), t: r.t };
    }
    if (!best) return null;
    const v = new V3(Math.sin(best.a) * V, 0, -Math.cos(best.a) * V);
    if (hy > PH + 0.02) {
      let t = best.t;
      for (let k = 0; k < 3; k++) { v.y = (hy - PH + 0.5 * GRAV * t * t) / t; const r = this._predict(v); if (!r) break; t = r.t; }
    }
    const r = this._predict(v);
    return { v, t: r ? r.t : best.t };
  }
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ace;
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd);
    const P = {}; for (const k in BOT) P[k] = bySkill(skill, BOT[k]);
    const qL = rx(PITCH), qW = this.rootQ.clone().multiply(qL), bOff = BLADE.clone().applyQuaternion(qL);
    const handFor = B => this.kit.toWorld(B.clone().sub(bOff));
    await d.grab(side, this.tool, this.kit.toWorld([0.12, 1.15, STAND - 0.25]));
    await d.move(side, handFor(new V3(0, TY + 0.12, SZ + 0.25)), 0.35, qW);
    const zx = GW / 2 - PR - CW / 2;
    while (alive() && this.used < this.info.items) {
      let w = 0; while (alive() && !(this.onSpot && this.onSpot.state === 'rest') && w < 3) { await d.wait(side, 0.05); w += 0.05; }
      if (!alive() || !this.onSpot) break;
      // pick a corner: the gold one, another top corner, or a low corner
      const r = rnd(), gold = r < P.gold, top = gold || r < P.top;
      const sx = top && !gold ? -this.L.gold : rnd() < 0.5 ? -1 : 1;   // the plain top corner is the one across from the gold
      const gx = GW / 2 - PR - GOLDW / 2, gy = GH - PR * 0.5 - GOLDW / 2;
      const x = gold ? this.L.gold * gx : sx * (zx - 0.005) * clamp(P.wide, 0, 1), hy = gold ? gy : top ? (TOP + GH - PR * 0.5) / 2 : 0.0125;
      const V = P.V * (1 + 0.08 * g());
      const plan = this._plan(x, hy, V * GAIN);
      if (!plan) { await d.wait(side, 0.2); continue; }
      // the swing: the blade's velocity for that shot, with a skill-sized error
      const v = plan.v.clone();
      const ang = g() * P.ang; v.set(v.x * Math.cos(ang) - v.z * Math.sin(ang), v.y, v.x * Math.sin(ang) + v.z * Math.cos(ang));
      v.x *= 1 + g() * P.spd; v.z *= 1 + g() * P.spd; v.y = Math.max(0, v.y + g() * P.vy * (top ? 1 : 0.4));
      const bv = new V3(v.x / GAIN, v.y / LIFT, v.z / GAIN), bs = bv.length(), u = bv.clone().normalize();
      const back = bs * 0.06 + 0.08, c = new V3(0, TY + PH, SZ), start = c.clone().addScaledVector(u, -back);
      start.y = Math.max(start.y, TY - 0.04);
      await d.move(side, handFor(start.clone().add(new V3(0, 0.05, 0))), 0.3, qW);
      await d.move(side, handFor(start), 0.15, qW);
      // wait until the keeper(s) will be away from that corner when the puck gets there
      const tc = 0.12 + 0.08 / bs, clear = s0 => this.keepers.every(K => [-0.12, 0, 0.1].every(e => Math.abs(this.keeperX(K, s0 + tc + plan.t + e) - x) > K.w / 2 + PR + 0.015));
      if (this.keepers.length && rnd() < P.wait) { let t = 0; while (alive() && !clear(this.clock) && t < 6) { await d.wait(side, 1 / 72); t += 1 / 72; } }
      await d.custom(side, (h, t) => {
        if (!alive()) return true;
        const sNow = t < 0.12 ? bs * t * t / 0.24 : bs * 0.06 + bs * (t - 0.12);
        h.pos.copy(handFor(start.clone().addScaledVector(u, sNow))); h.quat.copy(qW);
        h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        return sNow > back + 0.18;
      });
      await d.move(side, handFor(new V3(0, TY + 0.14, SZ + 0.2)), 0.4, qW);
      let k = 0; while (alive() && this.pucks.some(x => x.state === 'flying') && k < 1.5) { await d.wait(side, 0.05); k += 0.05; }
    }
    let k = 0; while (this.state === 'play' && this.pucks.some(x => x.state === 'flying') && k < 9) { await d.wait(side, 0.1); k += 0.1; }
  }
}

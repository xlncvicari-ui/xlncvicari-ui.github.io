// PING ROBOT: table tennis under the Crystal Dome against a calm chrome robot. Pick up the paddle from its rest at the
// near edge of the table (picking it up starts the turn). The robot sends you 10 balls, one at a time, on the same easy
// rhythm; each bounces once on your side and rises to you. Return it onto the robot's side: a teal target zone lights up
// there for every ball, with a small gold bullseye in its middle, and the zone moves to a new spot each rally.
// Real-life trick: don't swing hard. A table tennis ball comes off a paddle with most of its own speed, so the face
// angle does the aiming and a short push along the line you want finishes it. Meet the ball as it rises, just after
// the bounce, with the face tipped slightly open; a big swing only sends it long.
// Here: Mars gravity (3.71 m/s2), so every ball floats slowly. The ball is our own simulation (4 substeps of every
// 120 Hz physics step): table bounces, the net, and the paddle face as a swept disc. The paddle's velocity (from its
// held pose each step) is added and the ball rebounds off the face with a restitution of 0.85, so the face angle and
// the push decide where it goes, nothing else. The robot's serves are a fixed list per layout: no chance anywhere.
// Points per ball: 3 for landing it on the robot's side, 7 inside the teal zone, 10 on the gold bullseye.
// ACE: the gold bullseye three balls in a row.
// Layouts: Calm Rally (gentle serves near the middle, zones round the middle of its side), Corner to Corner (serves
// alternate to your left and right, the zone waits in the far corner across from each serve), Deco Arch (a chrome arch
// stands over the net: anything higher than its beam bounces back, so every return must be low and flat).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import * as D from './mars-deco.js';

const STAND = 0.45;
const TY = 0.8, HW = 0.5, ZN = -0.1, ZF = -1.7, ZC = (ZN + ZF) / 2;   // table top, half width, near / far edge, net line
const NET_H = 0.1, R = 0.02, G = 3.71;                               // net height, ball radius, Mars gravity
const E_TABLE = 0.86, E_PAD = 0.85, BL = 0.17, BR = 0.082, TH = 0.008; // table / paddle bounce, blade centre up the handle, blade radius, half thickness
const SUB = 4, N = 10, PTS = { table: 3, zone: 7, gold: 10 };
const REST = [0, TY - 0.02, ZN + 0.09];                               // the paddle's rest (its handle end)
// serves: [x where it bounces on your side, horizontal speed]; zones: [x, z] on the robot's side
const LAYOUTS = [
  { name: 'Calm Rally', zr: 0.17, gr: 0.075, sy: 0.28, bz: -0.52,
    serves: [[0, 1.7], [0.08, 1.7], [-0.08, 1.7], [0.05, 1.8], [-0.05, 1.7], [0.1, 1.7], [-0.1, 1.8], [0, 1.7], [0.06, 1.7], [-0.06, 1.8]],
    zones: [[0, -1.3], [-0.2, -1.2], [0.2, -1.4], [0.1, -1.15], [-0.15, -1.45], [0.25, -1.25], [-0.25, -1.3], [0.05, -1.45], [-0.1, -1.2], [0.18, -1.35]] },
  { name: 'Corner to Corner', zr: 0.17, gr: 0.09, sy: 0.3, bz: -0.5,
    serves: [[-0.24, 1.9], [0.24, 1.9], [-0.22, 2.0], [0.22, 1.9], [-0.26, 1.9], [0.26, 2.0], [-0.2, 1.9], [0.2, 1.9], [-0.25, 2.0], [0.25, 1.9]],
    zones: [[0.24, -1.4], [-0.24, -1.4], [0.25, -1.32], [-0.22, -1.45], [0.22, -1.45], [-0.25, -1.36], [0.24, -1.36], [-0.24, -1.4], [0.25, -1.44], [-0.22, -1.32]] },
  { name: 'Deco Arch', zr: 0.17, gr: 0.08, sy: 0.16, bz: -0.48, arch: 0.3,
    serves: [[0, 2.1], [0.1, 2.1], [-0.1, 2.1], [0.06, 2.2], [-0.06, 2.1], [0.12, 2.1], [-0.12, 2.2], [0.03, 2.1], [-0.03, 2.1], [0.08, 2.2]],
    zones: [[0, -1.35], [0.22, -1.25], [-0.22, -1.4], [-0.12, -1.2], [0.15, -1.45], [-0.25, -1.3], [0.25, -1.35], [0, -1.2], [-0.1, -1.45], [0.12, -1.3]] },
];
// scripted players: reaction (s), timing error (s), aim error (relative speed, angle rad), chance of a lapse (no swing)
const BOT = { react: [0.35, 0.22, 0.15], timing: [0.05, 0.03, 0.015], sp: [0.09, 0.053, 0.035], ang: [0.08, 0.048, 0.032], lapse: [0.12, 0.03, 0.0] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const posOf = b => { const t = b.translation(); return new V3(t.x, t.y, t.z); };
const quatOf = b => { const r = b.rotation(); return new Q(r.x, r.y, r.z, r.w); };

export default class PingRobot extends Booth {
  static info = {
    id: 'pingpong', name: 'Ping Robot', icon: 'paddle',
    how: 'Pick up the paddle and return the robot\'s balls onto the lit zone. Gold bullseye pays most!',
    ace: 'The gold bullseye three balls in a row',
    tip: 'Meet the ball as it rises; tip the face and push gently, don\'t swing hard.',
    items: 1, shell: false, wrap: 1.2, throwZ: -50,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.root.updateMatrixWorld(true);
    this.rootQ = this.kit.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    // ---- floor: a round Deco mat with gold chevrons under you, a terrazzo floor under the table
    k.cyl(1.6, 1.62, 0.04, [0, 0.02, ZC], p.floor, { collide: true, mat: 'wood', seg: 32, shade: 0.08 });
    k.cyl(0.42, 0.42, 0.012, [0, 0.046, STAND], p.trim, { seg: 24 });
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) k.box(0.14, 0.004, 0.025, [s * 0.05, 0.054, STAND - 0.2 + i * 0.09], p.gold, { rot: [0, s * 0.7, 0], ground: false });
    // ---- the table: dark teal top with cream lines on stepped chrome legs
    const W = 2 * HW, D = ZN - ZF;
    k.box(W, 0.03, D, [0, TY - 0.015, ZC], p.trim, { collide: true, mat: 'wood', ground: false });
    for (const [w, d, x, z] of [[W, 0.012, 0, ZN - 0.006], [W, 0.012, 0, ZF + 0.006], [0.012, D, -HW + 0.006, ZC], [0.012, D, HW - 0.006, ZC], [0.006, D, 0, ZC]])
      k.box(w, 0.002, d, [x, TY + 0.001, z], p.cream, { ground: false });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      k.box(0.06, TY - 0.05, 0.06, [sx * (HW - 0.12), (TY - 0.05) / 2, ZC + sz * (D / 2 - 0.15)], p.metal, {});
      k.box(0.14, 0.05, 0.14, [sx * (HW - 0.12), 0.065, ZC + sz * (D / 2 - 0.15)], p.metal, {});
    }
    // the net: two chrome posts, a cream band with a gold top tape
    for (const s of [-1, 1]) k.cyl(0.012, 0.012, NET_H + 0.02, [s * (HW + 0.02), TY + NET_H / 2, ZC], p.metal, { seg: 8, ground: false });
    k.box(W + 0.04, NET_H - 0.012, 0.004, [0, TY + (NET_H - 0.012) / 2, ZC], p.cream, { ground: false });
    k.box(W + 0.04, 0.012, 0.008, [0, TY + NET_H - 0.006, ZC], p.gold, { ground: false });
    if (L.arch) {
      // the Deco arch: chrome pillars, a beam over the net, a gold sunburst on the beam
      const top = TY + L.arch;
      for (const s of [-1, 1]) { k.box(0.06, top + 0.05, 0.06, [s * (HW + 0.08), (top + 0.05) / 2, ZC], p.metal, {}); k.cone(0.05, 0.12, [s * (HW + 0.08), top + 0.12, ZC], p.gold, {}); }
      k.box(W + 0.22, 0.05, 0.05, [0, top + 0.025, ZC], p.metal, { ground: false });
      for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.3; k.box(0.012, 0.12, 0.008, [Math.sin(a) * 0.1, top + 0.05 + Math.cos(a) * 0.1, ZC + 0.03], i % 2 ? p.gold : p.cream, { rot: [0, 0, -a], ground: false }); }
    }
    // the paddle rest: a short chrome post with a cup at the near edge
    k.cyl(0.012, 0.016, TY - 0.06, [REST[0], (TY - 0.06) / 2, REST[2]], p.metal, { seg: 8 });
    k.cyl(0.03, 0.02, 0.04, [REST[0], TY - 0.04, REST[2]], p.gold, { seg: 12 });
    // ---- the robot: a chrome Deco figure behind the far end with a teal visor and a sunburst crest
    const rz = ZF - 0.4;
    k.lathe([[0.2, 0], [0.18, 0.1], [0.12, 0.4], [0.17, 0.8], [0.22, 1.0], [0.15, 1.15], [0, 1.18]], [0, 0, rz], p.metal, { seg: 16, collide: true, mat: 'metal' });
    k.sphere(0.13, [0, 1.33, rz], p.metal, { seg: 16 });
    k.box(0.18, 0.03, 0.02, [0, 1.34, rz + 0.12], p.teal, { glow: true });
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.32; k.box(0.016, 0.17, 0.01, [Math.sin(a) * 0.22, 1.35 + Math.cos(a) * 0.22, rz - 0.04], i % 2 ? p.gold : p.cream, { rot: [0, 0, -a] }); }
    for (let i = 0; i < 4; i++) k.box(0.32 - i * 0.05, 0.02, 0.01, [0, 0.6 + i * 0.07, rz + 0.17], p.gold, {});
    // its ball basket and the streak lamps on a gold arch behind it
    k.cyl(0.12, 0.09, 0.14, [-0.38, 0.95, rz + 0.05], p.gold, { seg: 14, open: true });
    k.cyl(0.02, 0.02, 0.88, [-0.38, 0.44, rz + 0.05], p.metal, { seg: 8 });
    for (const s of [-1, 1]) k.cyl(0.02, 0.02, 1.9, [s * 0.62, 0.95, rz - 0.2], p.metal, { seg: 8 });
    k.torus(0.62, 0.02, [0, 1.9, rz - 0.2], p.gold, { arc: Math.PI, seg: 24 });
    this.lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), N + 3);
    for (let i = 0; i < N; i++) this.lamps.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-0.45 + i * 0.1, 1.72, rz - 0.18));
    for (let i = 0; i < 3; i++) this.lamps.setMatrixAt(N + i, new THREE.Matrix4().makeTranslation(-0.12 + i * 0.12, 2.12, rz - 0.18));
    this.lamps.frustumCulled = false; this.root.add(this.lamps);
    this._decor(rz);
    // ---- moving parts drawn by us: the ball, the robot's paddle and arm, the zone and its bullseye
    const mat = this.game.material(0, 'vertex');
    this.ballM = new THREE.Mesh(new THREE.SphereGeometry(R, 16, 12), this.game.material(p.ball, 'gloss'));
    this.rpad = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(BR, BR, 0.012, 24), color: p.teal, rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.012, 0.014, 0.1, 8), color: p.metal, pos: [0, -BR - 0.04, 0] },
    ]), mat);
    this.armM = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 1, 10).translate(0, 0.5, 0), this.game.material(p.metal, 'metal'));
    this.shoulder = new V3(0.2, 1.05, rz + 0.1);
    this.zoneM = new THREE.Mesh(new THREE.CylinderGeometry(L.zr, L.zr, 0.002, 32), new THREE.MeshBasicMaterial({ color: p.accent, transparent: true, opacity: 0.55 }));
    this.goldM = new THREE.Mesh(new THREE.CylinderGeometry(L.gr, L.gr, 0.003, 24), new THREE.MeshBasicMaterial({ color: p.gold }));
    this.root.add(this.ballM, this.rpad, this.armM, this.zoneM, this.goldM);
    this.b = { p: new V3(), v: new V3() };
    this.setup();   // a resting state before the first turn (the fair steps every booth while it stands idle)
    this.onStep(dt => this._step(dt));
  }

  // ---- round six: the Crystal Dome court (all visual, no colliders): a gold rim and chevrons on the floor, chevron
  // skirts on the table, a gate with a sunburst and a chrome rib behind the robot, stepped towers with teal glass and the
  // red canyon closing the view, a pair of little moons
  _decor(rz) {
    const k = this.kit, p = this.pal, W = 2 * HW;
    k.torus(1.61, 0.012, [0, 0.042, ZC], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 4, ground: false });
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.box(0.1, 0.004, 0.03, [Math.sin(a) * 1.5, 0.043, ZC + Math.cos(a) * 1.5], i % 2 ? p.gold : p.teal, { rot: [0, a, 0], ground: false }); }
    for (const z of [ZN, ZF]) { k.box(W - 0.02, 0.05, 0.006, [0, TY - 0.055, z + (z === ZN ? -0.004 : 0.004)], p.dark, { ground: false }); D.chevrons(k, p, { w: W - 0.1, y: TY - 0.045, z: z + (z === ZN ? 0.003 : -0.003), n: 5 }); k.box(W, 0.012, 0.006, [0, TY - 0.034, z + (z === ZN ? 0.002 : -0.002)], p.gold, { ground: false }); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (HW - 0.12), z = ZC + sz * ((ZN - ZF) / 2 - 0.15); for (const y of [0.25, 0.45]) k.box(0.068, 0.02, 0.068, [x, y, z], p.gold, {}); k.sphere(0.012, [sx * (HW + 0.0), TY + 0.005, ZC + sz * ((ZN - ZF) / 2)], p.bulb2, { glow: true, seg: 6 }); }
    D.gate(k, p, { hx: 1.2, z: rz - 0.55, h: 2.5, r: 0.55 });
    k.torus(1.2, 0.016, [0, 1.6, rz - 0.62], p.metal, { arc: Math.PI, seg: 32, tseg: 4, ground: false });
    k.torus(1.12, 0.007, [0, 1.6, rz - 0.6], p.gold, { arc: Math.PI, seg: 32, tseg: 4, ground: false });
    for (const s of [-1, 1]) D.sconce(k, p, [s * 1.2, 1.4, rz - 0.47]);
    for (const [x, z, h, sd] of [[-1.65, rz - 0.75, 2.0, 1], [1.65, rz - 0.9, 1.7, 2], [-0.95, rz - 1.1, 1.3, 3], [1.0, rz - 1.2, 1.5, 4]]) D.stepTower(k, p, [x, z], h, 0.34, sd);
    D.moonStem(k, p, [-1.45, 2.3, rz - 1.0], 0.13); D.moonStem(k, p, [1.5, 2.05, rz - 1.15], 0.09);
    D.canyonWall(k, p, { x0: -1.85, x1: 1.85, z: rz - 1.45, h: 2.6, seed: 3 });
    D.dunes(k, p, [[-1.3, rz - 0.9, 0.45], [1.2, rz - 0.6, 0.4], [0.1, rz - 1.2, 0.5]]);
  }

  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.014, 0.016, 0.1, 10), color: p.wood, pos: [0, 0.05, 0] },
      ...[0.012, 0.088].map(y => ({ geom: new THREE.CylinderGeometry(0.0165, 0.0165, 0.006, 12), color: p.gold, pos: [0, y, 0] })),
      { geom: new THREE.CylinderGeometry(0.009, 0.012, 0.008, 10), color: p.gold, pos: [0, -0.003, 0] },
      ...[0.03, 0.045, 0.06].map(y => ({ geom: new THREE.BoxGeometry(0.03, 0.004, 0.004), color: p.dark, pos: [0, y, 0.0145] })),
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.05, 0.007, 0.002), color: p.gold, pos: [s * 0.017, BL - 0.045, 0.0075], rot: [0, 0, s * 0.6] })),
      { geom: new THREE.CylinderGeometry(0.008, 0.008, 0.002, 12), color: p.accent, glow: true, pos: [0, BL - 0.03, 0.0075], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(BR, BR, 0.006, 28), color: p.red, pos: [0, BL, 0.004], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(BR, BR, 0.006, 28), color: p.dark, pos: [0, BL, -0.004], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(BR, 0.003, 4, 28), color: p.gold, pos: [0, BL, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [REST[0], REST[1], REST[2]], [
      { type: 'capsule', r: 0.015, hh: 0.05, pos: new V3(0, 0.05, 0) },
      { type: 'cyl', r: BR, hh: 0.006, pos: new V3(0, BL, 0), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) },
    ], { mat: 'wood', mass: 0.12 });
    this.paddle = this.item(t, { kind: 'paddle', tool: true, holdOffset: new V3(0, 0, -0.02), radius: 0.06 });
    return this.paddle;
  }
  _buildTray() { return new THREE.Group(); }
  slotPos() { return this.kit.toWorld(REST); }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.n = 0; this.phase = 'wait'; this.next = -1; this.streak = 0; this.golds = 0; this.zones = 0; this.lands = 0;
    this.prev = null; this.hide = 0; this.res = [];
    this.b.p.set(0, -5, 0); this.b.v.set(0, 0, 0);
    this.rx = 0; this.swing = 0;
    this._zone(0);
    this.detail = '';
    this._draw();
  }

  // ------------------------------------------------------------------ the ball (booth-local), shared with the bot's forecast
  _fly(b, h, ev) {
    const z0 = b.p.z, y0 = b.p.y;
    b.v.y -= G * h; b.p.addScaledVector(b.v, h);
    if (b.p.y < TY + R && y0 >= TY + R - 0.004 && b.v.y < 0 && Math.abs(b.p.x) <= HW && b.p.z <= ZN && b.p.z >= ZF) {
      b.p.y = TY + R; b.v.y = -b.v.y * E_TABLE; b.v.x *= 0.97; b.v.z *= 0.97;
      ev?.('table');
    }
    if ((z0 - ZC) * (b.p.z - ZC) <= 0 && z0 !== b.p.z && Math.abs(b.p.x) < HW + 0.03) {
      const y = b.p.y, arch = this.L.arch;
      const hit = (y > TY - 0.02 && y < TY + NET_H + R) ? 'net' : (arch && y > TY + arch - R && y < TY + arch + 0.05 + R) ? 'arch' : null;
      if (hit) { b.p.z = ZC + Math.sign(z0 - ZC) * (R + 0.003); b.v.z *= hit === 'net' ? -0.2 : -0.4; b.v.x *= 0.5; ev?.(hit); }
    }
  }
  // where the robot serves from and the ball's velocity for serve i (a fixed list)
  _serveOf(i) {
    const L = this.L, [bx, sp] = L.serves[i % L.serves.length];
    const p0 = new V3(bx * 0.4 + (i % 2 ? 0.06 : -0.06), TY + L.sy, ZF - 0.08), B = new V3(bx, TY + R, L.bz);
    const dh = Math.hypot(B.x - p0.x, B.z - p0.z), T = dh / sp;
    const v = new V3((B.x - p0.x) / T, (B.y - p0.y + 0.5 * G * T * T) / T, (B.z - p0.z) / T);
    return { p0, v };
  }
  _zone(i) {
    const [x, z] = this.L.zones[i % this.L.zones.length];
    this.zx = x; this.zz = z;
    this.zoneM.position.set(x, TY + 0.002, z); this.goldM.position.set(x, TY + 0.003, z);
  }
  _serve() {
    const s = this._serveOf(this.n);
    this._zone(this.n);
    this.b.p.copy(s.p0); this.b.v.copy(s.v);
    this.phase = 'in'; this.hit = false; this.bt = 0; this.hide = 0; this.swing = 0.25;
    this.game.audio?.play('pingpong', { pos: this.kit.toWorld(s.p0), strength: 0.5 });
  }

  // ------------------------------------------------------------------ physics rate
  _step(dt) {
    const it = this.paddle, held = it.state === 'held' && this.state === 'play';
    if (held && this.t0 < 0) {
      this.t0 = this.turnTime; this.next = this.turnTime + 1.0;
      this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.2, ZC]) });
      this.game.fx?.say?.('Ready!', this.kit.toWorld([0, 1.3, ZC]));
    }
    // the paddle face (booth-local): centre and normal now, and where it was a step ago
    let cur = null;
    if (held) {
      const q = this.invQ.clone().multiply(quatOf(it.body));
      cur = { c: this.kit.toLocal(posOf(it.body)).add(new V3(0, BL, 0).applyQuaternion(q)), n: new V3(0, 0, 1).applyQuaternion(q) };
    }
    const prev = this.prev; this.prev = cur;
    if (this.state === 'play' && this.next > 0 && this.turnTime >= this.next && this.phase !== 'in' && this.phase !== 'out') { this.next = -1; this._serve(); }
    if (this.phase === 'wait') { this._draw(); return; }
    const b = this.b, h = dt / SUB;
    const vp = cur && prev ? cur.c.clone().sub(prev.c).multiplyScalar(1 / dt) : null;
    for (let s = 0; s < SUB; s++) {
      const before = b.p.clone();
      this._fly(b, h, e => this._event(e));
      if (vp && this.phase === 'in' && !this.hit) {
        const u0 = s / SUB, u1 = (s + 1) / SUB;
        const c0 = prev.c.clone().lerp(cur.c, u0), c1 = prev.c.clone().lerp(cur.c, u1), n1 = prev.n.clone().lerp(cur.n, u1).normalize(), n0 = prev.n.clone().lerp(cur.n, u0).normalize();
        const d0 = before.clone().sub(c0).dot(n0), d1 = b.p.clone().sub(c1).dot(n1);
        const off = b.p.clone().sub(c1), inPlane = off.clone().addScaledVector(n1, -d1).length();
        const side = Math.sign(d0) || 1;
        if (inPlane < BR + R * 0.4 && (Math.abs(d1) < R + TH || Math.sign(d1) !== side)) {
          const vn = b.v.clone().sub(vp).dot(n1);
          if (vn * side < 0) {
            b.v.addScaledVector(n1, -(1 + E_PAD) * vn);
            b.p.copy(c1).add(off.addScaledVector(n1, -d1)).addScaledVector(n1, side * (R + TH + 0.001));
            const v = b.v.length(); if (v > 8) b.v.multiplyScalar(8 / v);
            this._event('paddle', -vn * side);
          }
        }
      }
    }
    this.bt += dt;
    if (this.phase === 'in' && (b.p.z > STAND + 0.15 || b.p.y < TY - 0.35)) this._judge('miss');
    else if (this.phase === 'out' && (b.p.y < TY - 0.3 || this.bt > 3.5)) this._judge(b.p.z > ZC ? 'short' : 'out');
    if (this.phase === 'done') { this.hide += dt; if (this.hide > 1.0 || b.p.y < 0.1) this.phase = 'gone'; }
    this._draw();
  }
  _event(e, sp = 0) {
    const at = this.kit.toWorld(this.b.p);
    if (e === 'paddle') {
      this.hit = true; this.phase = 'out'; this.bt = 0;
      this.game.audio?.play('pingpong', { pos: at, strength: clamp(sp / 4, 0.3, 1) });
      this.paddle.hand?.pulse(clamp(0.3 + sp / 6, 0.3, 0.8), 30);
      this.log.push({ ev: 'hit', n: this.n + 1, t: +this.turnTime.toFixed(2) });
      return;
    }
    this.game.audio?.play(e === 'table' ? 'pingpong' : 'cloth', { pos: at, strength: 0.4 });
    if (this.phase !== 'out') return;
    if (e === 'net' || e === 'arch') this._judge(e);
    else if (e === 'table') this._judge(this.b.p.z < ZC ? 'land' : 'own');
  }
  _judge(how) {
    this.phase = 'done'; this.hide = 0; this.n++;
    const B = this.b.p, at = this.kit.toWorld([B.x, TY + 0.15, B.z]);
    let pts = 0, gold = false;
    if (how === 'land') {
      const d = Math.hypot(B.x - this.zx, B.z - this.zz);
      gold = d <= this.L.gr; pts = gold ? PTS.gold : d <= this.L.zr ? PTS.zone : PTS.table;
      this.lands++; if (pts >= PTS.zone) this.zones++; if (gold) this.golds++;
      this.award(pts, gold ? 'gold!' : pts === PTS.zone ? 'in the zone' : '', at);
      this.game.fx?.burst?.('sparkle', at, gold ? this.pal.gold : this.pal.accent, gold ? 0.8 : 0.4);
      if (gold) this.game.audio?.play('ding', { pos: at });
      for (const h of this.game.input.hands) if (this.paddle.hand === h) h.pulse(gold ? 0.7 : 0.3, gold ? 80 : 30);
    } else {
      this.game.audio?.play('nope', { pos: at, strength: 0.4 });
      const say = { miss: 'Missed it', net: 'Into the net', arch: 'Off the arch: keep it low!', own: 'Bounced on your side', short: 'Short', out: 'Long!' }[how];
      if (this.n <= 3 || how === 'arch') this.game.fx?.say?.(say, at);
    }
    this.streak = gold ? this.streak + 1 : 0;
    this.res.push(pts);
    this.log.push({ ev: 'ball', n: this.n, how, pts, gold });
    if (this.streak >= 3 && !this.ace) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); }
    this.detail = `${this.lands} of ${this.n} on the table, ${this.zones} in the zone, ${this.golds} gold`;
    if (this.n >= N || this.ace) { this.next = -1; this.later(1.0, () => this.clear()); }
    else this.next = this.turnTime + 1.1;
  }
  _draw() {
    const vis = this.phase !== 'wait' && this.phase !== 'gone';
    this.ballM.visible = vis; if (vis) this.ballM.position.copy(this.b.p);
    this.zoneM.visible = this.goldM.visible = this.state === 'play' && this.t0 >= 0 && this.n < N;
    // the robot's paddle waits where the next serve comes from, and swings through it
    const s = this._serveOf(Math.min(this.n, N - 1));
    this.rx += (s.p0.x - this.rx) * 0.06;
    if (this.swing > 0) this.swing = Math.max(0, this.swing - 1 / 120);
    const rp = new V3(this.rx, s.p0.y, ZF - 0.16 + this.swing * 0.3);
    this.rpad.position.copy(rp); this.rpad.rotation.set(-0.3, 0, 0);
    const dir = rp.clone().sub(this.shoulder), l = dir.length();
    this.armM.position.copy(this.shoulder); this.armM.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir.normalize()); this.armM.scale.set(1, l, 1);
    const off = new THREE.Color(this.pal.dark), cols = { 0: new THREE.Color(this.pal.red), 3: new THREE.Color(this.pal.cream), 7: new THREE.Color(this.pal.accent), 10: new THREE.Color(this.pal.gold) };
    for (let i = 0; i < N; i++) this.lamps.setColorAt(i, i < (this.res?.length || 0) ? cols[this.res[i]] : off);
    for (let i = 0; i < 3; i++) this.lamps.setColorAt(N + i, i < (this.streak || 0) ? cols[10] : off);
    if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
  }
  idleTick() { this._draw(); }
  busy() { return false; }
  afterThrow(item) { this.toTray(item); }
  aimTargets() { return [this.kit.toWorld([this.zx || 0, TY, this.zz || -1.3])]; }
  finish() { const t = this.paddle; if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; } this.toTray(t); this.phase = 'gone'; super.finish(); }

  // ------------------------------------------------------------------ a scripted player
  // Picks up the paddle, waits in front of the table and watches each serve (a moment late, by skill). It forecasts the
  // ball with the same flight model, picks the moment the ball rises over the near edge, works out the return that
  // lands on the bullseye (low enough for the arch), and from that the face angle and the push. It sets the face and
  // pushes the paddle through the ball along that line, with timing and aim error by skill.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd), h = d.hand(side);
    const S = {}; for (const k in BOT) S[k] = Math.max(0, bySkill(skill, BOT[k]));
    await d.grab(side, this.paddle, null);
    const handFor = (c, qL) => { const qW = this.rootQ.clone().multiply(qL); return { p: this.kit.toWorld(c).sub(new V3(0, BL, 0).applyQuaternion(qW)).sub(h.holdOffset.clone().applyQuaternion(qW)), q: qW }; };
    const readyQ = new Q(), ready = handFor(new V3(0.08 * (this.side || 1), TY + 0.2, ZN + 0.12), readyQ);
    await d.move(side, ready.p, 0.4, ready.q);
    let plan = null, seen = -1, cur = ready;
    await d.custom(side, (hh, t, dt) => {
      if (!alive()) return true;
      const now = this.turnTime;
      if (this.phase === 'in' && !this.hit && seen !== this.n && this.bt >= S.react) {
        seen = this.n; plan = rnd() < S.lapse ? null : this._plan(S, g, now);
      }
      let target = ready;
      if (plan) {
        const u = now - plan.tc;
        if (u > 0.15 || this.phase !== 'in') { if (u > 0.25) plan = null; target = cur; }
        else if (u > -plan.back) target = handFor(plan.pc.clone().addScaledVector(plan.n, plan.s * u), plan.q);
        else { const st = handFor(plan.pc.clone().addScaledVector(plan.n, -plan.s * plan.back), plan.q); const k = clamp(dt * 7, 0, 1); target = { p: hh.pos.clone().lerp(st.p, k), q: hh.quat.clone().slerp(st.q, k) }; }
      } else { const k = clamp(dt * 3, 0, 1); target = { p: hh.pos.clone().lerp(ready.p, k), q: hh.quat.clone().slerp(ready.q, k) }; }
      cur = target;
      hh.pos.copy(target.p); hh.quat.copy(target.q); hh.aimPos.copy(hh.pos); hh.aimQuat.copy(hh.quat);
      return false;
    });
  }
  // forecast the ball, choose where to meet it and how to push the paddle through it
  _plan(S, g, now) {
    const b = { p: this.b.p.clone(), v: this.b.v.clone() }, h = 1 / 240;
    let bounced = false, t = 0;
    while (t < 3) {
      const z0 = b.p.z;
      this._fly(b, h, e => { if (e === 'table') bounced = true; });
      t += h;
      if (bounced && z0 < ZN + 0.03 && b.p.z >= ZN + 0.03) break;
    }
    if (t >= 3) return null;
    const H = b.p.clone(), vin = b.v.clone();
    // the return: the smallest flight time (from 0.45 s up) that clears the net and stays under the arch
    const Lp = new V3(this.zx, TY + R, this.zz);
    let vout = null;
    for (let tf = 0.4; tf < 1.4; tf += 0.02) {
      const v = Lp.clone().sub(H).multiplyScalar(1 / tf); v.y += 0.5 * G * tf;
      const tn = (ZC - H.z) / v.z, yn = H.y + v.y * tn - 0.5 * G * tn * tn;
      const top = v.y > 0 ? H.y + v.y * v.y / (2 * G) : H.y;
      if (yn < TY + NET_H + R + 0.04) continue;
      if (this.L.arch && Math.max(yn, Math.min(top, H.y + v.y * tn)) > TY + this.L.arch - R - 0.03) continue;
      vout = v; break;
    }
    if (!vout) return null;
    // aim error: a little speed and direction
    vout.multiplyScalar(1 + g() * S.sp);
    const up = new V3(0, 1, 0), right = new V3().crossVectors(vout, up).normalize();
    vout.applyAxisAngle(up, g() * S.ang); vout.applyAxisAngle(right, g() * S.ang * 0.6);
    const dv = vout.clone().sub(vin), n = dv.clone().normalize();
    const s = dv.length() / (1 + E_PAD) + vin.dot(n);
    // the face: its normal points back at you (local Z = -n), the handle down
    const z = n.clone().negate(), y = new V3(0, 1, 0).addScaledVector(z, -z.y).normalize(), x = new V3().crossVectors(y, z);
    const q = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    return { tc: now + t + g() * S.timing, pc: H.clone().addScaledVector(n, -R - TH), n, s, q, back: 0.12 };
  }
}

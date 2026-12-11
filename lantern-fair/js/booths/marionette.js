// MARIONETTE: a little puppet theatre with a velvet curtain, and a wooden puppet (a masked harlequin of our own design)
// hanging on seven strings. Its wooden cross control and a separate leg bar hang on hooks right above the stage. Take
// the cross in one hand and the leg bar in the other. A card on the theatre's corner shows a pose: make the puppet
// strike it and hold it still for a moment. Tip the cross sideways and one hand-string pulls that arm up; tip its far
// end up and the back string lifts the hips into a bow; tip or lift the leg bar to raise a foot.
// Real-life trick (puppeteers): move the control a little and slowly. Every move you make is multiplied by the strings
// and the puppet's swing, so the masters keep the cross level and steady, tip it a few degrees at a time, and let the
// puppet settle before the next move.
// Here: the puppet is jointed (stiff body, arms, legs) and the strings are real strings: they only pull, never push.
// A pose counts when every part matches the card (each hand raised to shoulder height, not over the head, or
// hanging; each foot kicked up, its leg swung up 45 to 60 degrees, or down; bowed toward you 25 to 50 degrees or
// standing) for 0.8 seconds in a row. Each pose has a time limit.
// Points: a matched pose 3, plus up to 9 more the quicker you matched it; scaled so every pose at once is 99.
// ACE: every pose matched.
// Layouts: Piccolo Teatro (eight poses), Dance (eight poses, a little less time, more poses with two parts),
// Spotlight (a spotlight moves round the stage: the puppet must also stand in it, so walk the control over).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { palazzi, lagoon, lantern, mask, mix, tint, gild } from './titan-deco.js';

const STAND = 0.35, SZ = STAND - 0.62, FLOOR = 0.78;          // stage centre z, stage floor height
const LEG = 0.17, BODY = 0.16, ARM = 0.13, SH_W = 0.1, HIP_W = 0.07, NECK = 0.075;
const SH_Y = FLOOR + LEG + BODY;                               // shoulder height when standing
const CTRL_Y = SH_Y + 0.42, BAR_Y = SH_Y + 0.3, BAR_Z = SZ + 0.1;
const HOLD = 0.8, G = 9.81;
// pose: [left hand up, right hand up, left foot up, right foot up, bow]
const POSES = { waveR: [0, 1, 0, 0, 0], waveL: [1, 0, 0, 0, 0], bow: [0, 0, 0, 0, 1], stepR: [0, 0, 0, 1, 0], stepL: [0, 0, 1, 0, 0],
  marchL: [1, 0, 0, 1, 0], marchR: [0, 1, 1, 0, 0], stand: [0, 0, 0, 0, 0] };
const LAYOUTS = [
  { name: 'Piccolo Teatro', limit: 4.2, seq: ['waveR', 'stepL', 'bow', 'waveL', 'stepR', 'marchL', 'bow', 'stand'] },
  { name: 'Dance', limit: 4.3, seq: ['marchL', 'waveR', 'stepL', 'marchR', 'stepR', 'bow', 'marchL', 'waveL'] },
  { name: 'Spotlight', limit: 4.3, seq: ['waveL', 'stepR', 'bow', 'waveR', 'marchR', 'stepL', 'stand'], spots: [-0.12, 0.1, 0, -0.1, 0.12, -0.06, 0] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted puppeteers: reaction (s), how far off their first tip is (fraction), how quickly they move the control (s),
// hand tremor (rad), how long before they correct a part that isn't right (s), chance to misread the card
const BOT = { react: [1.5, 0.85, 0.5], mag: [0.38, 0.25, 0.16], move: [0.9, 0.55, 0.38], shake: [0.1, 0.05, 0.035], fix: [1.3, 1.0, 0.6], misread: [0.2, 0.07, 0.04] };

// the puppet's points and the control attachments (item-local)
const P_NAMES = ['LS', 'RS', 'LH', 'RH', 'HD', 'LA', 'RA', 'LF', 'RF'];
const CROSS = { head: new V3(0, 0, 0.1), back: new V3(0, 0, -0.12), LS: new V3(-0.025, 0, 0), RS: new V3(0.025, 0, 0), LA: new V3(-0.18, 0, 0), RA: new V3(0.18, 0, 0) };
const LBAR = { LF: new V3(-0.1, 0, 0), RF: new V3(0.1, 0, 0) };

export default class Marionette extends Booth {
  static info = {
    id: 'marionette', name: 'Marionette', icon: 'puppet',
    how: 'Take the cross and the leg bar. Tip them to make the puppet match the pose on the card, and hold it.', ace: 'Every pose matched',
    items: 2, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.3,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.invQ = this.kit.quatWorld([0, 0, 0]).invert();
    // the theatre: a painted box stage, gilded proscenium, velvet curtains, a backdrop of a canal at dusk
    const W = 0.9, D = 0.5;
    k.box(W, FLOOR, D, [0, FLOOR / 2, SZ - 0.05], p.trim, {});
    k.box(W + 0.04, 0.02, D + 0.04, [0, FLOOR - 0.01, SZ - 0.05], p.wood, {});
    for (const s of [-1, 1]) {
      k.box(0.08, 0.95, 0.08, [s * (W / 2 + 0.02), FLOOR + 0.47, SZ + 0.18], p.gold, {});
      k.box(0.12, 0.85, 0.03, [s * (W / 2 - 0.06), FLOOR + 0.45, SZ + 0.15], p.cloth1, {});
    }
    k.box(W + 0.12, 0.12, 0.08, [0, FLOOR + 0.98, SZ + 0.18], p.gold, {});
    k.box(W - 0.1, 0.08, 0.03, [0, FLOOR + 0.88, SZ + 0.15], p.cloth1, {});
    k.box(W, 0.9, 0.02, [0, FLOOR + 0.45, SZ - 0.3], p.blue, { ground: false });
    k.box(W, 0.25, 0.022, [0, FLOOR + 0.12, SZ - 0.29], p.teal, { ground: false });
    k.cyl(0.12, 0.12, 0.012, [0.22, FLOOR + 0.7, SZ - 0.285], p.bulb2, { rot: [Math.PI / 2, 0, 0], glow: true, seg: 18 });
    for (let i = 0; i < 4; i++) k.box(0.1, 0.18 + 0.06 * (i % 2), 0.025, [-0.33 + i * 0.13, FLOOR + 0.3, SZ - 0.27], [p.wall, p.cream, p.pink, p.wall][i], { ground: false });
    // the hooks the controls hang from, on a gilded rail above the stage
    k.box(0.6, 0.02, 0.02, [0, CTRL_Y + 0.08, SZ - 0.06], p.gold, { ground: false });
    for (const s of [-1, 1]) k.cyl(0.01, 0.01, CTRL_Y + 0.08 - FLOOR - 0.98, [s * 0.3, (CTRL_Y + 0.08 + FLOOR + 0.98) / 2, SZ - 0.06], p.gold, { seg: 6 });
    // the pose card: a gilded frame on the left of the proscenium; a figure drawn in seven bars
    const cx = -0.62, cy = FLOOR + 0.62, cz = SZ + 0.18;
    k.box(0.28, 0.36, 0.02, [cx, cy, cz], p.gold, {});
    k.box(0.24, 0.32, 0.022, [cx, cy, cz + 0.002], p.cream, { ground: false });
    k.cyl(0.015, 0.02, cy - 0.18, [cx, (cy - 0.18) / 2, cz - 0.02], p.post, { seg: 6 });
    this.card = { x: cx, y: cy, z: cz + 0.016 };
    this.fig = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: p.dark }), 7);
    this.fig.frustumCulled = false; this.root.add(this.fig);
    this.cardDone = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.012, 6, 24), new THREE.MeshBasicMaterial({ color: p.gold }));
    this.cardDone.position.set(cx, cy, cz + 0.02); this.cardDone.scale.set(0.95, 1.2, 1); this.cardDone.visible = false; this.root.add(this.cardDone);
    // the spotlight (Spotlight layout)
    if (L.spots) {
      this.spot = new THREE.Mesh(new THREE.CircleGeometry(0.07, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: p.bulb2, transparent: true, opacity: 0.6 }));
      this.spot.position.set(0, FLOOR + 0.003, SZ); this.root.add(this.spot);
    }
    // the puppet: torso, head, arms and legs are moving meshes; the strings are one line set
    const mat = this.game.material(0, 'vertex');
    this.mTorso = new THREE.Mesh(merged([
      { geom: new THREE.BoxGeometry(0.1, BODY, 0.05), color: p.cloth1 },
      { geom: new THREE.BoxGeometry(0.035, BODY * 0.98, 0.052), color: p.yellow, rot: [0, 0, 0.5] },
      { geom: new THREE.BoxGeometry(0.035, BODY * 0.98, 0.052), color: p.teal, rot: [0, 0, -0.5] },
      { geom: new THREE.TorusGeometry(0.035, 0.012, 6, 14), color: p.white, pos: [0, BODY / 2, 0], rot: [Math.PI / 2, 0, 0] },
    ]), mat);
    this.mHead = new THREE.Mesh(merged([
      { geom: new THREE.SphereGeometry(0.04, 12, 10), color: p.cream },
      { geom: new THREE.SphereGeometry(0.042, 12, 8, -Math.PI * 0.75, Math.PI * 0.5, Math.PI * 0.3, Math.PI * 0.25), color: p.dark },
      { geom: new THREE.ConeGeometry(0.045, 0.06, 3), color: p.red, pos: [-0.03, 0.045, 0], rot: [0, 0, 0.6] },
      { geom: new THREE.ConeGeometry(0.045, 0.06, 3), color: p.yellow, pos: [0.03, 0.045, 0], rot: [0, 0, -0.6] },
    ]), mat);
    const limb = (r, c) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.8, 1, 8).translate(0, -0.5, 0), this.game.material(c, 'matte')); this.root.add(m); return m; };
    this.mArms = [limb(0.012, p.cloth1), limb(0.012, p.yellow)];
    this.mLegs = [limb(0.016, p.teal), limb(0.016, p.cloth1)];
    this.root.add(this.mTorso, this.mHead);
    this.strGeo = new THREE.BufferGeometry(); this.strGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9 * 2 * 3), 3));
    this.strings = new THREE.LineSegments(this.strGeo, new THREE.LineBasicMaterial({ color: p.white, transparent: true, opacity: 0.7 }));
    this.strings.frustumCulled = false; this.root.add(this.strings);
    this._initPuppet();
    this.dress();
  }

  // ------------------------------------------------------------------ the controls
  makeItem(i) {
    const p = this.pal, mat = this.game.material(0, 'vertex');
    if (i === 0) {
      const geo = merged([
        { geom: new THREE.BoxGeometry(0.025, 0.02, 0.26), color: p.wood },
        { geom: new THREE.BoxGeometry(0.38, 0.02, 0.025), color: p.wood },
        { geom: new THREE.SphereGeometry(0.016, 8, 6), color: p.gold, pos: [0, 0.01, 0.13] },
        { geom: new THREE.SphereGeometry(0.016, 8, 6), color: p.gold, pos: [0, 0.01, -0.13] },
      ]);
      const t = this.kit.thing(geo, mat, [0, CTRL_Y, SZ], [{ type: 'box', hx: 0.19, hy: 0.012, hz: 0.015 }, { type: 'box', hx: 0.015, hy: 0.012, hz: 0.13 }], { mat: 'wood', mass: 0.25 });
      this.cross = this.item(t, { kind: 'cross', tool: true, holdOffset: new V3(0, -0.035, -0.03), holdRot: [0, 0, 0], radius: 0.12 });
      return this.cross;
    }
    const geo = merged([
      { geom: new THREE.BoxGeometry(0.24, 0.02, 0.025), color: p.wood },
      { geom: new THREE.SphereGeometry(0.014, 8, 6), color: p.gold, pos: [-0.12, 0, 0] },
      { geom: new THREE.SphereGeometry(0.014, 8, 6), color: p.gold, pos: [0.12, 0, 0] },
    ]);
    const t = this.kit.thing(geo, mat, [0, BAR_Y, BAR_Z], { type: 'box', hx: 0.12, hy: 0.012, hz: 0.014 }, { mat: 'wood', mass: 0.12 });
    this.bar = this.item(t, { kind: 'legbar', tool: true, holdOffset: new V3(0, -0.035, -0.02), holdRot: [0, 0, 0], radius: 0.1 });
    return this.bar;
  }
  _buildTray() { return new THREE.Group(); }
  // they hang on their hooks right where they work the puppet standing still
  slotPos(i) { return this.kit.toWorld(i === 0 ? [0, CTRL_Y, SZ] : [0, BAR_Y, BAR_Z]); }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }

  // where an attachment of a control is now (booth-local)
  attach(it, local) {
    const held = it.state === 'held' || it.state === 'fetch';
    const p = held ? it.to.p : it.obj.position, q = held ? it.to.q : it.obj.quaternion;
    return local.clone().applyQuaternion(q).add(p).applyMatrix4(this.inv);
  }

  // ------------------------------------------------------------------ the puppet (verlet: points, sticks, strings)
  // round six: the Piccolo Teatro dressed up. A gilt shell crest with a mask and torch urns over the proscenium, pleated
  // curtains with gold tie-backs, footlights in shell reflectors, a panelled stage front with a mask medallion, a painted
  // Saturn, stars and a gondola on the backdrop; a rack of spare puppets beside it; palazzi and a lagoon behind.
  dress() {
    const k = this.kit, p = this.pal, W = 0.9, fz = SZ + 0.2, top = FLOOR + 1.04;
    palazzi(k, p, { x0: -1.25, x1: 1.25, z: -2.2, hMin: 2.2, hMax: 2.9, seed: 13, tower: 0.95 });
    lagoon(k, p, this.game, { x0: -1.2, x1: 1.2, z0: -1.8, z1: -2.2 });
    // the crest: a half shell of gilt ribs on a velvet lunette, a mask in the middle, urns with candle flames
    k.add(new THREE.CircleGeometry(0.3, 24, 0, Math.PI), [0, top, SZ + 0.185], p.trim, { ground: false });
    k.box(0.64, 0.05, 0.1, [0, top - 0.02, SZ + 0.18], p.gold, { ground: false });
    for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; k.box(0.018, 0.26, 0.012, [Math.cos(a) * 0.15, top + Math.sin(a) * 0.15, SZ + 0.19], p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    k.torus(0.3, 0.014, [0, top, SZ + 0.19], p.gold, { arc: Math.PI, seg: 20, tseg: 3, ground: false });
    mask(k, p, [0, top + 0.06, SZ + 0.23], 0.85, p.white, { plume: true });
    for (const s of [-1, 1]) {
      const x = s * (W / 2 + 0.02);
      k.lathe([[0, 0], [0.05, 0.01], [0.03, 0.05], [0.06, 0.1], [0.035, 0.15], [0, 0.16]], [x, top - 0.02, SZ + 0.18], p.gold, { seg: 10, ground: false });
      k.cone(0.02, 0.06, [x, top + 0.18, SZ + 0.18], p.bulb2, { glow: true, seg: 6, ground: false });
      // pleats on the curtain and a gold rope tie-back with a tassel
      for (let j = 0; j < 3; j++) k.box(0.025, 0.84, 0.012, [s * (W / 2 - 0.1 + j * 0.035), FLOOR + 0.45, SZ + 0.168], tint(p.cloth1, j + (s > 0 ? 3 : 0), 0.2), { ground: false });
      k.torus(0.05, 0.008, [s * (W / 2 - 0.06), FLOOR + 0.32, SZ + 0.17], p.gold, { scale: [1, 0.5, 1], seg: 12, tseg: 3, ground: false });
      k.cone(0.015, 0.06, [s * (W / 2 - 0.02), FLOOR + 0.26, SZ + 0.175], p.gold, { seg: 6, ground: false });
      // pilaster bands on the gilt posts
      for (const y of [0.25, 0.6, 0.9]) k.box(0.095, 0.02, 0.095, [x, FLOOR + y, SZ + 0.18], p.trim, { ground: false });
      lantern(k, p, [s * 1.0, 0.1, SZ - 0.4], 1.6);
    }
    // footlights: little shells along the lip of the stage
    for (let i = 0; i < 7; i++) {
      const x = -0.33 + i * 0.11;
      k.sphere(0.022, [x, FLOOR + 0.012, fz - 0.015], p.gold, { scale: [1, 0.6, 0.6], seg: 8, ground: false });
      k.sphere(0.01, [x, FLOOR + 0.02, fz - 0.025], p.bulb2, { glow: true, seg: 6, ground: false });
    }
    // the stage front: two gilt-framed panels and a mask medallion
    for (const s of [-1, 1]) {
      k.box(0.34, 0.42, 0.01, [s * 0.21, 0.42, fz + 0.005], mix(p.trim, p.cloth1, 0.4), { ground: false });
      k.box(0.36, 0.02, 0.014, [s * 0.21, 0.64, fz + 0.006], p.gold, { ground: false });
      k.box(0.36, 0.02, 0.014, [s * 0.21, 0.2, fz + 0.006], p.gold, { ground: false });
      for (const e of [-1, 1]) k.box(0.02, 0.44, 0.014, [s * 0.21 + e * 0.17, 0.42, fz + 0.006], p.gold, { ground: false });
    }
    k.cyl(0.09, 0.09, 0.015, [0, 0.45, fz + 0.01], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false });
    mask(k, p, [0, 0.45, fz + 0.03], 0.6, p.cloth1, { plume: false });
    // the backdrop: Saturn with its ring round the painted moon, a scatter of stars, a gondola on the painted water
    const bz = SZ - 0.285;
    k.torus(0.2, 0.012, [0.22, FLOOR + 0.7, bz + 0.012], p.gold, { scale: [1, 0.28, 1], seg: 28, tseg: 3, ground: false });
    for (let i = 0; i < 9; i++) k.sphere(0.006, [-0.4 + ((i * 0.618) % 1) * 0.5, FLOOR + 0.55 + ((i * 0.377) % 1) * 0.3, bz + 0.012], p.bulb2, { glow: true, seg: 4, ground: false });
    k.box(0.3, 0.025, 0.006, [-0.1, FLOOR + 0.18, bz + 0.03], p.dark, { ground: false });
    k.cone(0.02, 0.09, [0.06, FLOOR + 0.22, bz + 0.03], p.dark, { rot: [0, 0, -0.5], seg: 4, scale: [1, 1, 0.2], ground: false });
    k.box(0.006, 0.12, 0.006, [-0.2, FLOOR + 0.25, bz + 0.03], p.dark, { rot: [0, 0, 0.3], ground: false });
    // a rack of spare puppets beside the theatre (static: they just hang there)
    const rx = 0.78, rz = SZ - 0.1;
    k.cyl(0.012, 0.016, 1.6, [rx, 0.9, rz], p.gold, { seg: 8 });
    k.cyl(0.12, 0.14, 0.04, [rx, 0.12, rz], p.trim, { seg: 14 });
    k.box(0.36, 0.018, 0.018, [rx, 1.68, rz], p.gold, { ground: false });
    [[-0.13, p.purple, p.gold], [0.13, p.teal, p.cream]].forEach(([dx, c1, c2], i) => {
      const x = rx + dx, y = 1.15;
      k.cyl(0.002, 0.002, 0.42, [x, y + 0.32, rz], p.white, { seg: 3, ground: false });
      k.box(0.08, 0.13, 0.04, [x, y, rz], c1, { ground: false });
      k.sphere(0.035, [x, y + 0.1, rz], p.cream, { seg: 10, ground: false });
      k.cone(0.035, 0.06, [x, y + 0.15, rz], c2, { seg: 6, ground: false });
      for (const e of [-1, 1]) { k.cyl(0.01, 0.009, 0.15, [x + e * 0.03, y - 0.14, rz], tint(c1, i + e + 2), { seg: 5, ground: false }); k.cyl(0.008, 0.007, 0.11, [x + e * 0.055, y - 0.01, rz], c2, { rot: [0, 0, e * 0.25], seg: 5, ground: false }); }
    });
  }
  award(points, label, pos) { super.award(points, label, pos); gild(this, pos, 0.6); }

  _initPuppet() {
    const x0 = 0, z0 = SZ;
    const P = {
      LS: [x0 - SH_W / 2, SH_Y, z0], RS: [x0 + SH_W / 2, SH_Y, z0], LH: [x0 - HIP_W / 2, SH_Y - BODY, z0], RH: [x0 + HIP_W / 2, SH_Y - BODY, z0],
      HD: [x0, SH_Y + NECK, z0], LA: [x0 - SH_W / 2 - 0.01, SH_Y - ARM, z0], RA: [x0 + SH_W / 2 + 0.01, SH_Y - ARM, z0],
      LF: [x0 - HIP_W / 2, FLOOR + 0.012, z0], RF: [x0 + HIP_W / 2, FLOOR + 0.012, z0],
    };
    this.pts = {}; for (const n of P_NAMES) { const v = new V3(...P[n]); this.pts[n] = { p: v, o: v.clone() }; }
    const d = (a, b) => this.pts[a].p.distanceTo(this.pts[b].p);
    this.sticks = [['LS', 'RS'], ['LH', 'RH'], ['LS', 'LH'], ['RS', 'RH'], ['LS', 'RH'], ['RS', 'LH'], ['HD', 'LS'], ['HD', 'RS'], ['LA', 'LS'], ['RA', 'RS'], ['LF', 'LH'], ['RF', 'RH']].map(([a, b]) => [a, b, d(a, b)]);
    this.home = Object.fromEntries(P_NAMES.map(n => [n, this.pts[n].p.clone()]));
    // string lengths from the controls on their hooks: the shoulders hang taut, the rest a little slack
    const cr = new V3(0, CTRL_Y, SZ), lb = new V3(0, BAR_Y, BAR_Z), hips = () => this.pts.LH.p.clone().add(this.pts.RH.p).multiplyScalar(0.5);
    this.strs = [
      { from: 'cross', at: CROSS.LS, to: 'LS', len: cr.clone().add(CROSS.LS).distanceTo(this.pts.LS.p) },
      { from: 'cross', at: CROSS.RS, to: 'RS', len: cr.clone().add(CROSS.RS).distanceTo(this.pts.RS.p) },
      { from: 'cross', at: CROSS.head, to: 'HD', len: cr.clone().add(CROSS.head).distanceTo(this.pts.HD.p) + 0.02 },
      { from: 'cross', at: CROSS.back, to: 'HIPS', len: cr.clone().add(CROSS.back).distanceTo(hips()) + 0.02 },
      { from: 'cross', at: CROSS.LA, to: 'LA', len: cr.clone().add(CROSS.LA).distanceTo(this.pts.LA.p) + 0.01 },
      { from: 'cross', at: CROSS.RA, to: 'RA', len: cr.clone().add(CROSS.RA).distanceTo(this.pts.RA.p) + 0.01 },
      { from: 'bar', at: LBAR.LF, to: 'LF', len: lb.clone().add(LBAR.LF).distanceTo(this.pts.LF.p) + 0.008 },
      { from: 'bar', at: LBAR.RF, to: 'RF', len: lb.clone().add(LBAR.RF).distanceTo(this.pts.RF.p) + 0.008 },
    ];
  }
  _resetPuppet() { for (const n of P_NAMES) { this.pts[n].p.copy(this.home[n]); this.pts[n].o.copy(this.home[n]); } }
  _sim(dt) {
    const pts = this.pts, n = 3, h = dt / n;
    const anchors = this.strs.map(s => this.attach(s.from === 'cross' ? this.cross : this.bar, s.at));
    for (let k = 0; k < n; k++) {
      for (const nm of P_NAMES) {
        const q = pts[nm], v = q.p.clone().sub(q.o).multiplyScalar(0.985);
        q.o.copy(q.p); q.p.add(v); q.p.y -= G * h * h;
      }
      for (let it = 0; it < 8; it++) {
        for (const [a, b, len] of this.sticks) {
          const A = pts[a].p, B = pts[b].p, dv = B.clone().sub(A), d = dv.length() || 1e-6, c = (d - len) / d * 0.5;
          A.addScaledVector(dv, c); B.addScaledVector(dv, -c);
        }
        this.strs.forEach((s, i) => {
          const a = anchors[i];
          if (s.to === 'HIPS') {
            const H = pts.LH.p.clone().add(pts.RH.p).multiplyScalar(0.5), dv = H.clone().sub(a), d = dv.length();
            if (d > s.len) { const corr = dv.multiplyScalar(-(d - s.len) / d); pts.LH.p.add(corr); pts.RH.p.add(corr); }
          } else {
            const P = pts[s.to].p, dv = P.clone().sub(a), d = dv.length();
            if (d > s.len) P.addScaledVector(dv, -(d - s.len) / d);
          }
        });
        for (const nm of P_NAMES) { const P = pts[nm].p; if (P.y < FLOOR + 0.012) { P.y = FLOOR + 0.012; const o = pts[nm].o; o.x += (P.x - o.x) * 0.3; o.z += (P.z - o.z) * 0.3; } }
      }
    }
    this.anchors = anchors;
  }
  // what the puppet is doing now: [left hand up, right hand up, left foot up, right foot up, bow]
  features() {
    const p = this.pts, shY = (p.LS.p.y + p.RS.p.y) / 2;
    const top = p.LS.p.clone().add(p.RS.p).multiplyScalar(0.5), hips = p.LH.p.clone().add(p.RH.p).multiplyScalar(0.5);
    const ax = top.clone().sub(hips).normalize();                 // a bow tips the shoulders toward you (+z)
    // each part: 0 down, 1 in the pose, 2 too far (an arm over the head, a kick too high, a bow to the floor)
    const band = (v, lo, hi) => v < lo ? 0 : v <= hi ? 1 : 2;
    const kick = (hip, foot) => 1 - (hip.y - foot.y) / LEG;      // 0 hanging straight, 1 leg level
    return [band(p.LA.p.y - shY, -0.04, 0.015), band(p.RA.p.y - shY, -0.04, 0.015),
      band(kick(p.LH.p, p.LF.p), 0.3, 0.48), band(kick(p.RH.p, p.RF.p), 0.3, 0.48), band(ax.z, 0.42, 0.78)];
  }

  // ------------------------------------------------------------------ the show
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this._resetPuppet();
    this.t0 = -1; this.k = -1; this.ended = false; this.raw = 0; this.awarded = 0; this.matched = 0; this.okT = 0;
    this.poseT0 = 0; this.cardDone.visible = false;
    this.detail = '';
    this._drawCard(null);
    this._draw();
  }
  get pose() { return this.k >= 0 && this.k < this.L.seq.length ? POSES[this.L.seq[this.k]] : null; }
  spotX() { return this.L.spots && this.k >= 0 ? this.L.spots[Math.min(this.k, this.L.spots.length - 1)] : null; }

  tick(dt) {
    this._sim(Math.min(dt, 1 / 30));
    const play = this.state === 'play' && !this.ended;
    if (play && this.t0 < 0 && (this.cross.state === 'held' || this.bar.state === 'held')) {
      this.t0 = this.turnTime; this.game.fx?.say?.('The show begins!', this.kit.toWorld([0, FLOOR + 1.15, SZ + 0.2]));
      this.later(0.8, () => this._next());
    }
    if (play && this.pose) {
      const f = this.features(), want = this.pose, sx = this.spotX();
      let ok = f.every((v, i) => v === want[i]);
      if (ok && sx !== null) { const hx = (this.pts.LH.p.x + this.pts.RH.p.x) / 2; ok = Math.abs(hx - sx) < 0.06; }
      this.okT = ok ? this.okT + dt : 0;
      const el = this.turnTime - this.poseT0;
      if (this.okT >= HOLD) this._match(el);
      else if (el > this.L.limit) this._miss();
    }
    this._draw();
  }
  idleTick(dt) { this._sim(Math.min(dt, 1 / 30)); this._draw(); }

  _next() {
    if (this.ended) return;
    this.k++; this.okT = 0; this.poseT0 = this.turnTime; this.cardDone.visible = false;
    if (this.k >= this.L.seq.length) return this._end();
    this._drawCard(this.pose);
    if (this.spot) this.spot.position.x = this.spotX();
    this.game.audio?.play('tick', { pos: this.kit.toWorld([this.card.x, this.card.y, this.card.z]), strength: 0.5 });
    this.log.push({ ev: 'pose', k: this.k, name: this.L.seq[this.k], t: +this.turnTime.toFixed(2) });
  }
  _match(el) {
    const pts = 3 + 9 * clamp(1 - (el - HOLD) / (this.L.limit - HOLD), 0, 1);
    this.raw += pts; this.matched++;
    const wp = this.kit.toWorld([0, SH_Y + 0.2, SZ + 0.1]);
    this.game.audio?.play('ding', { pos: wp, strength: 0.6 });
    this.game.fx?.popup?.('bravo!', wp, this.player, { color: '#ffd54f', size: 0.09, life: 0.6, rise: 0.1, quiet: true });
    for (const it of [this.cross, this.bar]) it.hand?.pulse(0.4, 40);
    this.log.push({ ev: 'match', k: this.k, el: +el.toFixed(2) });
    this._flush();
    this.cardDone.visible = true;
    const k = this.k; this.k = this.L.seq.length + 1;            // pause between poses
    this.later(0.9, () => { this.k = k; this._next(); });
  }
  _miss() {
    this.game.fx?.say?.('Next pose!', this.kit.toWorld([this.card.x, this.card.y + 0.3, this.card.z]));
    this.log.push({ ev: 'miss', k: this.k, f: this.features().join('') });
    const k = this.k; this.k = this.L.seq.length + 1;
    this.later(0.6, () => { this.k = k; this._next(); });
  }
  _flush() {
    const total = Math.min(99, Math.round(99 * this.raw / (12 * this.L.seq.length)));
    if (total > this.awarded) { this.award(total - this.awarded, '', this.kit.toWorld([0, FLOOR + 1.15, SZ + 0.2])); this.awarded = total; }
  }
  _end() {
    this.ended = true;
    this._flush(); this._drawCard(null);
    const n = this.L.seq.length;
    this.detail = `${this.matched} of ${n} poses`;
    if (this.matched === n) {
      this.makeAce(this.kit.toWorld([0, FLOOR + 1.1, SZ]));
      this.game.fx?.burst?.('confetti', this.kit.toWorld([0, FLOOR + 0.9, SZ + 0.2]), this.pal.gold);
      this.detail = 'Every pose! ' + this.detail;
    } else this.game.fx?.say?.('Applause!', this.kit.toWorld([0, FLOOR + 1.15, SZ + 0.2]));
    this.later(0.9, () => this.clear());
  }

  // ------------------------------------------------------------------ drawing
  _drawCard(pose) {
    const m = new THREE.Matrix4(), c = this.card, s = 0.55;
    const bar = (i, x0, y0, x1, y1, w) => {
      const dx = (x1 - x0) * s, dy = (y1 - y0) * s, len = Math.hypot(dx, dy);
      m.compose(new V3(c.x + (x0 + x1) / 2 * s, c.y + (y0 + y1) / 2 * s, c.z), new Q().setFromAxisAngle(new V3(0, 0, 1), Math.atan2(dy, dx)), new V3(len, w, 0.004));
      this.fig.setMatrixAt(i, m);
    };
    if (!pose) { for (let i = 0; i < 7; i++) this.fig.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); this.fig.instanceMatrix.needsUpdate = true; return; }
    const [la, ra, lf, rf, bow] = pose, lean = bow ? 0.6 : 0, tx = Math.sin(lean) * 0.16, ty = Math.cos(lean) * 0.16;
    const hip = [0, -0.06], sh = [hip[0] + tx, hip[1] + ty];
    bar(0, hip[0], hip[1], sh[0], sh[1], 0.05);
    bar(1, sh[0] + Math.sin(lean) * 0.05, sh[1] + 0.03, sh[0] + Math.sin(lean) * 0.08, sh[1] + 0.07, 0.05);    // head
    bar(2, sh[0] - 0.03, sh[1], sh[0] - 0.09, sh[1] + (la ? 0.1 : -0.11), 0.018);
    bar(3, sh[0] + 0.03, sh[1], sh[0] + 0.09, sh[1] + (ra ? 0.1 : -0.11), 0.018);
    bar(4, hip[0] - 0.02, hip[1], hip[0] - 0.04, hip[1] - (lf ? 0.08 : 0.16), 0.022);
    bar(5, hip[0] + 0.02, hip[1], hip[0] + 0.04, hip[1] - (rf ? 0.08 : 0.16), 0.022);
    bar(6, -0.1, -0.23, 0.1, -0.23, 0.008);                                                                     // the stage line
    this.fig.instanceMatrix.needsUpdate = true;
  }
  _draw() {
    const p = this.pts, top = p.LS.p.clone().add(p.RS.p).multiplyScalar(0.5), hips = p.LH.p.clone().add(p.RH.p).multiplyScalar(0.5);
    const up = top.clone().sub(hips).normalize(), right = p.RS.p.clone().sub(p.LS.p).normalize(), fwd = new V3().crossVectors(right, up).normalize();
    const m = new THREE.Matrix4().makeBasis(right, up, fwd);
    this.mTorso.position.copy(top).add(hips).multiplyScalar(0.5); this.mTorso.quaternion.setFromRotationMatrix(m);
    this.mHead.position.copy(p.HD.p); this.mHead.quaternion.copy(this.mTorso.quaternion);
    const seg = (mesh, a, b) => { mesh.position.copy(a); const d = b.clone().sub(a), l = d.length() || 1e-4; mesh.scale.set(1, l, 1); mesh.quaternion.setFromUnitVectors(new V3(0, -1, 0), d.multiplyScalar(1 / l)); };
    seg(this.mArms[0], p.LS.p, p.LA.p); seg(this.mArms[1], p.RS.p, p.RA.p);
    seg(this.mLegs[0], p.LH.p, p.LF.p); seg(this.mLegs[1], p.RH.p, p.RF.p);
    const pos = this.strGeo.attributes.position;
    (this.anchors || []).forEach((a, i) => {
      const s = this.strs[i], b = s.to === 'HIPS' ? hips : p[s.to].p;
      pos.setXYZ(i * 2, a.x, a.y, a.z); pos.setXYZ(i * 2 + 1, b.x, b.y, b.z);
    });
    pos.needsUpdate = true;
  }
  aimTargets() { return []; }

  // ------------------------------------------------------------------ a scripted puppeteer
  // One hand takes the cross, the other the leg bar. For each card it reacts, then tips the cross sideways for a hand,
  // its far end up for a bow, and tips the leg bar for a foot, by a first guess that is off by a little (by skill). It
  // watches the puppet: a part that is still wrong after a moment gets a bigger (or smaller) tip. On Spotlight it slides
  // the controls over the light. A small child's hands shake more and sometimes misread the card.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {};
    for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const day = 0.8 + 0.4 * rnd(); P.mag *= day; P.shake *= day;
    const R = this.side === -1 ? 'left' : 'right', Lh = R === 'left' ? 'right' : 'left';
    await Promise.all([d.grab(R, this.cross), d.grab(Lh, this.bar)]);
    const base = this.kit.quatWorld([0, 0, 0]);
    const pose0 = { cross: this.kit.toWorld([0, CTRL_Y, SZ]), bar: this.kit.toWorld([0, BAR_Y, BAR_Z]) };
    // target: roll of the cross (+ lifts its right end), pitch (+ lifts the far end), leg bar roll, shift in x
    const cur = { roll: 0, pitch: 0, legRoll: 0, x: 0 }, goal = { roll: 0, pitch: 0, legRoll: 0, x: 0 };
    let k = -2, plan = null, react = 0, fixAt = 0;
    const ctl = side => (h, t, dt) => {
      if (!alive()) return true;
      const now = this.turnTime;
      if (side === R) {
        if (this.k !== k && this.k >= 0 && this.k < this.L.seq.length) {
          k = this.k; react = now + P.react * (0.7 + 0.6 * rnd());
          let want = [...this.pose];
          if (rnd() < P.misread) { const i = Math.floor(rnd() * 5); want[i] = 1 - want[i]; }
          const e = () => 1 + P.mag * g();
          plan = { want, gain: [0.88 * e(), 0.8 * e(), 0.85 * e()], x: this.spotX() ?? 0 };
          fixAt = react + P.fix;
        }
        if (plan && now >= react) {
          const [la, ra, lf, rf, bow] = plan.want;
          goal.roll = (ra - la) * plan.gain[0]; goal.pitch = bow * plan.gain[1]; goal.legRoll = (rf - lf) * plan.gain[2]; goal.x = plan.x;
          // watch and correct
          if (now >= fixAt && this.k === k) {
            const f = this.features();
            if ((f[0] !== la) || (f[1] !== ra)) plan.gain[0] *= (la || ra) && !(f[0] || f[1]) ? 1.3 : 0.8;
            if (f[4] !== bow) plan.gain[1] *= bow && !f[4] ? 1.25 : 0.8;
            if ((f[2] !== lf) || (f[3] !== rf)) plan.gain[2] *= (lf || rf) && !(f[2] || f[3]) ? 1.25 : 0.8;
            fixAt = now + P.fix;
          }
        }
        const a = clamp(dt / P.move * 2, 0, 1);
        for (const key in cur) cur[key] += (goal[key] - cur[key]) * a;
      }
      const sh = P.shake * Math.sin(now * (side === R ? 7.3 : 6.1)), local = side === R ? pose0.cross : pose0.bar;
      const q = side === R
        ? base.clone().multiply(new Q().setFromEuler(new THREE.Euler(cur.pitch + sh * 0.5, 0, cur.roll + sh, 'YXZ')))
        : base.clone().multiply(new Q().setFromEuler(new THREE.Euler(sh * 0.3, 0, cur.legRoll + sh, 'YXZ')));
      const it = side === R ? this.cross : this.bar;
      const want = local.clone().add(new V3(cur.x, 0, 0).applyQuaternion(base)).sub(it.holdOffset.clone().applyQuaternion(q));
      h.pos.copy(want); h.quat.copy(q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return false;
    };
    await Promise.all([d.custom(R, ctl(R)), d.custom(Lh, ctl(Lh))]);
  }
}

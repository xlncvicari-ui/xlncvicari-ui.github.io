// BRASS RING: the old carousel game, turned round. A long gilded dispenser arm swings slowly back and forth across in
// front of you on the carousel's beat, and at its tip a sprung clip holds out one ring each time it passes. Reach out
// and pluck it as it goes by: one squeeze per pass, so time it (squeeze too early or too late and the clip snaps the
// ring back into the arm). Eight passes; seven rings are steel, one, the sixth, is brass. Every ring you catch you can
// toss at the Bocca di Leone, a carved stone lion's face across the yard with an open mouth: through the mouth it goes.
// Real-life trick (from the brass-ring carousels): don't chase the ring. Put your open hand where the ring will pass,
// still, at the ring's height, and close it as the ring reaches your fingers: the arm brings it to you. Riders who grab
// late snatch at air. Then a ring flies best thrown flat, like a frisbee, with a little spin.
// Points: a steel ring caught 5; a ring through the lion's mouth 7, on the carved wreath round it 2. Capped at 99.
// ACE: catch the brass ring (the brass ring's clip is tighter: your hand has to be right on it).
// Layouts: GRAND SWING (the arm swings at chest height); HIGH ARM (the rings ride higher and a little quicker: reach
// up); LION'S DEN (the rings ride low, and the lion's face is farther away and higher, its mouth smaller).
// Everyone stands on the same spot (the arm has to pass in reach); the throw lines don't change this booth.
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth, botNoise } from './base.js';
import { gate, palazzo, lantern, bricole, tint, terracotta, stone, C } from './titandeco.js';
import { velForSpeed } from '../core/throw.js';

const STAND = 0.5;
const PIVOT = new V3(-1.2, 0, -2.2), ARM_R = 2.5, CROSS = Math.acos(1.2 / 2.5);   // the arm's post, its reach, its angle when the tip is dead ahead
const PASSES = 8, BRASS = 5;                                 // the sixth pass carries the brass ring
const CATCH = 0.12, CATCH_BRASS = 0.04, FUMBLE = 0.26;       // how close your hand must be when you squeeze (m)
const RING_R = 0.05, MOUTH_Y = 0.12;
const PTS = { catch: 5, mouth: 7, wreath: 2 };
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);

// ringY: the ring's height; T: a whole swing there and back (s); A: swing half-angle (rad); lion: the face's centre,
// size and mouth radius
const LAYOUTS = [
  { name: 'Grand Swing', ringY: 1.28, T: 7, A: 0.34, lion: { y: 1.35, z: -3.1, mouth: 0.13 } },
  { name: 'High Arm', ringY: 1.55, T: 6.6, A: 0.34, lion: { y: 1.3, z: -3.0, mouth: 0.13 } },
  { name: "Lion's Den", ringY: 1.22, T: 7.2, A: 0.34, lion: { y: 1.55, z: -3.7, mouth: 0.115 } },
];

export default class BrassRing extends Booth {
  static info = {
    id: 'brassring', name: 'Brass Ring', icon: 'ring',
    how: 'Hold your hand still where the ring will pass and squeeze as it reaches you. Then toss it into the lion\'s mouth.', ace: 'Catch the brass ring',
    items: PASSES, shell: { w: 3.6, d: 4.2, counter: false, roof: false }, settleMax: 4, wrap: 1.0,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]);
    this.w = 2 * Math.PI / L.T;
    // the post with its little round canopy (the carousel the arm belongs to)
    k.cyl(0.09, 0.12, 2.2, [PIVOT.x, 1.1, PIVOT.z], p.post, { seg: 14, collide: true, mat: 'wood' });
    k.cyl(0.55, 0.6, 0.12, [PIVOT.x, 0.06, PIVOT.z], p.wood, { seg: 24, collide: true, mat: 'wood' });
    k.cone(0.5, 0.4, [PIVOT.x, 2.55, PIVOT.z], p.cloth1, { seg: 16 });
    k.cyl(0.5, 0.5, 0.12, [PIVOT.x, 2.3, PIVOT.z], p.cloth2, { seg: 16, open: true });
    for (let i = 0; i < 6; i++) k.sphere(0.035, [PIVOT.x + Math.cos(i) * 0.5, 2.24, PIVOT.z + Math.sin(i) * 0.5], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 8 });
    // the lion's face: a carved stone panel, a mane wreath, a dark open mouth (a real hole you throw through)
    const Lz = L.lion.z, Ly = L.lion.y, my = Ly - MOUTH_Y, mr = L.lion.mouth, W = 1.0;
    const side = (W / 2 - mr), hgt = 1.1;
    k.box(side, hgt, 0.1, [-(mr + side / 2), Ly, Lz - 0.05], p.stone ?? p.cream, { collide: true, mat: 'wood' });
    k.box(side, hgt, 0.1, [(mr + side / 2), Ly, Lz - 0.05], p.stone ?? p.cream, { collide: true, mat: 'wood' });
    k.box(2 * mr, (Ly + hgt / 2) - (my + mr), 0.1, [0, (Ly + hgt / 2 + my + mr) / 2, Lz - 0.05], p.stone ?? p.cream, { collide: true, mat: 'wood' });
    k.box(2 * mr, (my - mr) - (Ly - hgt / 2), 0.1, [0, (my - mr + Ly - hgt / 2) / 2, Lz - 0.05], p.stone ?? p.cream, { collide: true, mat: 'wood' });
    k.box(0.08, Ly - hgt / 2, 0.08, [0, (Ly - hgt / 2) / 2, Lz - 0.05], p.post, { collide: true, mat: 'wood' });
    k.torus(0.3, 0.05, [0, Ly - 0.03, Lz + 0.01], p.gold, { seg: 24 });
    k.torus(mr + 0.012, 0.012, [0, my, Lz + 0.012], p.dark, { seg: 20 });
    for (const s of [-1, 1]) { k.sphere(0.04, [s * 0.11, Ly + 0.12, Lz + 0.02], p.dark, { seg: 8 }); k.sphere(0.06, [s * 0.2, Ly + 0.26, Lz + 0.02], p.stone ?? p.cream, { seg: 8 }); }
    k.cone(0.045, 0.07, [0, Ly + 0.03, Lz + 0.03], p.cloth1, { seg: 6, rot: [Math.PI, 0, 0] });
    // behind the mouth a chute catches the rings
    k.box(0.5, 0.06, 0.4, [0, my - mr - 0.15, Lz - 0.3], p.wood, { collide: true, mat: 'wood' });
    k.colBox(1.0, 1.4, 0.06, [0, Ly, Lz - 0.55], null, 'cloth');
    k.colBox(3.6, 2.6, 0.1, [0, 1.3, Lz - 1.0], null, 'cloth');
    // the swinging arm: boom, tip post, the clip (one moving mesh, turned every frame)
    this.arm = new THREE.Mesh(merged([
      { geom: new THREE.BoxGeometry(ARM_R, 0.06, 0.06), color: p.gold, pos: [ARM_R / 2, 2.0 - 0.0, 0] },
      { geom: new THREE.CylinderGeometry(0.012, 0.012, 2.0 - L.ringY - RING_R - 0.05, 6), color: p.metal, pos: [ARM_R, (2.0 + L.ringY + RING_R + 0.05) / 2, 0] },
      { geom: new THREE.BoxGeometry(0.06, 0.04, 0.04), color: p.trim, pos: [ARM_R, L.ringY + RING_R + 0.04, 0] },
      { geom: new THREE.SphereGeometry(0.05, 10, 8), color: p.cloth1, pos: [ARM_R, 2.0, 0] },
      // round six: a gilded arm. Twisted bands along the boom, a scroll bracket under it, a lamp half way, a crown
      // finial at the tip and a brass claw holding the ring.
      ...Array.from({ length: 11 }, (_, i) => ({ geom: new THREE.TorusGeometry(0.036, 0.006, 4, 10), color: i % 2 ? p.trim : p.gold, pos: [0.25 + i * 0.21, 2.0, 0], rot: [0, Math.PI / 2, 0.5] })),
      { geom: new THREE.TorusGeometry(0.35, 0.012, 4, 16, Math.PI / 2), color: p.gold, pos: [0.12, 1.62, 0], rot: [0, 0, 0] },
      { geom: new THREE.SphereGeometry(0.03, 8, 6), color: p.gold, pos: [0.47, 1.62, 0] },
      { geom: new THREE.CylinderGeometry(0.003, 0.003, 0.12, 4), color: p.gold, pos: [ARM_R * 0.55, 1.91, 0] },
      { geom: new THREE.ConeGeometry(0.04, 0.05, 8), color: p.gold, pos: [ARM_R * 0.55, 1.83, 0] },
      { geom: new THREE.SphereGeometry(0.035, 10, 8), color: p.bulb, glow: true, pos: [ARM_R * 0.55, 1.78, 0], scale: [1, 1.3, 1] },
      { geom: new THREE.ConeGeometry(0.018, 0.035, 8), color: p.gold, pos: [ARM_R * 0.55, 1.72, 0], rot: [Math.PI, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.055, 0.045, 0.04, 10), color: p.gold, pos: [ARM_R, 2.07, 0] },
      ...[0, 1, 2, 3, 4].map(i => ({ geom: new THREE.ConeGeometry(0.014, 0.05, 6), color: p.gold, pos: [ARM_R + Math.cos(i * 1.257) * 0.045, 2.11, Math.sin(i * 1.257) * 0.045] })),
      { geom: new THREE.SphereGeometry(0.018, 8, 6), color: p.red, pos: [ARM_R, 2.12, 0] },
      ...[-1, 1].map(s => ({ geom: new THREE.TorusGeometry(0.03, 0.005, 4, 10, Math.PI), color: p.gold, pos: [ARM_R, L.ringY + RING_R + 0.02, s * 0.015], rot: [0, 0, Math.PI] })),
    ]), this.game.material(0, 'vertex'));
    this.arm.position.set(PIVOT.x, 0, PIVOT.z);
    this.root.add(this.arm);
    this.onStep(dt => this.step(dt));
    this.decor();
  }

  // ---- round six: the carousel and the Bocca di Leone. A carousel crown with a scalloped valance and mirrors, two
  // carved horses on the platform, a sculpted lion (mane, brows, cheeks, ears) in a moulded frame with a plaque, a gate
  // round it, a palazzo of the Arsenale behind and mooring poles at the sides.
  decor() {
    const k = this.kit, p = this.pal, L = this.L, st = stone(p), tc = terracotta(p);
    const X = PIVOT.x, Z = PIVOT.z;
    // the carousel: gilt bands on the post, a scalloped valance with mirrors, a crown and pennant
    for (const y of [0.4, 1.0, 1.6]) k.torus(0.1, 0.014, [X, y, Z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 4 });
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2;
      k.cyl(0.1, 0.1, 0.012, [X + Math.cos(a) * 0.5, 2.19, Z + Math.sin(a) * 0.5], i % 2 ? p.cloth1 : p.cloth2, { rot: [Math.PI / 2, -a + Math.PI / 2, 0], seg: 10, ground: false });
      if (i % 2 === 0) k.box(0.05, 0.07, 0.008, [X + Math.cos(a) * 0.505, 2.3, Z + Math.sin(a) * 0.505], C(p.glass).multiplyScalar(1.05), { rot: [0, -a + Math.PI / 2, 0], ground: false });
    }
    k.torus(0.5, 0.015, [X, 2.36, Z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 4, ground: false });
    k.torus(0.55, 0.02, [X, 0.12, Z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 28, tseg: 4 });
    k.sphere(0.06, [X, 2.78, Z], p.gold, { seg: 10, ground: false });
    k.cyl(0.006, 0.006, 0.3, [X, 2.95, Z], p.gold, { seg: 4, ground: false });
    k.box(0.16, 0.08, 0.004, [X + 0.08, 3.04, Z], p.cloth1, { ground: false });
    // two carved carousel horses on brass poles (they stand on the platform, well under the arm)
    for (const [a, c] of [[2.2, p.white], [4.0, p.cream]]) {
      const hx = X + Math.cos(a) * 0.36, hz = Z + Math.sin(a) * 0.36, yaw = -a;
      k.cyl(0.008, 0.008, 1.5, [hx, 0.87, hz], p.gold, { seg: 6 });
      k.box(0.07, 0.11, 0.24, [hx, 0.78, hz], c, { rot: [0, yaw, 0] });
      const fx = Math.cos(a + Math.PI / 2), fz = Math.sin(a + Math.PI / 2);
      k.box(0.05, 0.14, 0.06, [hx + fx * 0.12, 0.88, hz + fz * 0.12], c, { rot: [0.5, yaw, 0] });
      k.box(0.045, 0.05, 0.1, [hx + fx * 0.15, 0.96, hz + fz * 0.15], c, { rot: [0, yaw, 0] });
      k.box(0.075, 0.03, 0.12, [hx, 0.85, hz], p.cloth1, { rot: [0, yaw, 0] });
      for (const s of [-1, 1]) for (const e of [-1, 1]) k.box(0.02, 0.16, 0.02, [hx + fx * e * 0.08 + Math.cos(a) * s * 0.025, 0.66, hz + fz * e * 0.08 + Math.sin(a) * s * 0.025], c, { rot: [e * 0.4, yaw, 0] });
      k.box(0.02, 0.1, 0.03, [hx + fx * 0.11, 0.97, hz + fz * 0.11], p.gold, { rot: [0.3, yaw, 0] });
    }
    // the lion, sculpted: a mane of carved locks round the wreath, brows, cheeks, ears, a moulded frame, a plaque
    const Lz = L.lion.z, Ly = L.lion.y, my = Ly - MOUTH_Y, mr = L.lion.mouth;
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2, r = 0.36 + (i % 2) * 0.03;
      k.cone(0.05, 0.12, [Math.cos(a) * r, Ly - 0.03 + Math.sin(a) * r, Lz + 0.03], tint(st, i, 0.12), { rot: [0, 0, a - Math.PI / 2], seg: 6, ground: false });
    }
    for (const s of [-1, 1]) {
      k.box(0.12, 0.025, 0.03, [s * 0.11, Ly + 0.18, Lz + 0.03], C(st).multiplyScalar(0.85), { rot: [0, 0, s * 0.25], ground: false });
      k.sphere(0.07, [s * (mr + 0.06), my + 0.07, Lz + 0.02], tint(st, s + 3, 0.08), { seg: 10, scale: [1, 0.8, 0.5], ground: false });
      k.sphere(0.05, [s * 0.27, Ly + 0.3, Lz + 0.02], tint(st, s + 6, 0.08), { seg: 8, scale: [1, 1, 0.5], ground: false });
      k.box(0.06, 1.2, 0.05, [s * 0.53, Ly, Lz + 0.0], st, {});
      k.box(0.015, 1.16, 0.02, [s * 0.5, Ly, Lz + 0.02], p.gold, { ground: false });
    }
    for (const s of [-1, 1]) k.box(1.12, 0.06, 0.06, [0, Ly + s * 0.58, Lz + 0.0], st, {});
    k.box(1.0, 0.012, 0.02, [0, Ly + 0.545, Lz + 0.02], p.gold, { ground: false });
    for (let i = 0; i < 5; i++) k.cone(0.008, 0.025, [-0.06 + i * 0.03, my + mr + 0.005, Lz + 0.025], p.white, { rot: [Math.PI, 0, 0], seg: 5, ground: false });
    k.box(0.5, 0.1, 0.02, [0, Ly - 0.45, Lz + 0.01], C(p.dark).lerp(C(p.trim), 0.4), { ground: false });
    for (let i = 0; i < 6; i++) k.box(0.05, 0.035, 0.005, [-0.18 + i * 0.072, Ly - 0.45, Lz + 0.022], p.gold, { ground: false });
    // a gate round the lion, a palazzo behind it, mooring poles at the sides
    gate(k, p, { w: 1.8, z: Lz + 0.05, h: 2.05, r: 0.06, half: 0.8, mask: false, sag: 0.1 });
    palazzo(k, p, { w: 3.4, z: Lz - 1.05, h: 2.6, arches: 4, windows: 5, seed: 23, campanile: 'left' });
    bricole(k, p, [[1.55, -1.4], [1.62, -2.3], [1.52, -3.2]], 1.9);
    for (const [x, z] of [[1.55, -1.4], [1.52, -3.2]]) lantern(k, p, [x - 0.1, 1.85, z], 0.9);
  }

  makeItem(i) {
    const it = this.ring(RING_R, 0.008, 0.05, i === BRASS ? this.pal.gold : this.pal.metal, { mat: 'metal' });
    it.brass = i === BRASS;
    return it;
  }

  // the swing: angle at show time t; the tip and where the ring hangs
  phi(t) { return CROSS + this.L.A * Math.cos(this.w * t); }
  tipAt(t) { const f = this.phi(t); return new V3(PIVOT.x + Math.cos(f) * ARM_R, this.L.ringY, PIVOT.z + Math.sin(f) * ARM_R); }
  crossAt(k) { return (Math.PI / 2 + k * Math.PI) / this.w; }        // show time of pass k (the tip dead ahead)
  passOf(t) { return Math.floor(this.w * t / Math.PI); }              // which pass is on now (from end to end of the swing)
  get show() { return this.turnTime - 1.0; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.caught = 0; this.brassCaught = false; this.inMouth = 0; this.endAt = -1; this.lastPass = -1;
    for (const it of this.items) { it.onArm = false; it.wasCaught = false; it.fumbled = false; it.scoredToss = false; it.prevL = null; }
    this.placeArm(0);
    this.parkAll();
    this.detail = '';
  }
  parkAll() { for (const it of this.items) if (!it.wasCaught && it.state === 'rest') this.park(it); }
  park(it) { it.onArm = false; it.rest(this.kit.toWorld([PIVOT.x, 0.2, PIVOT.z]), this.rootQ); it.obj.visible = false; }

  placeArm(t) {
    const f = this.phi(t);
    this.arm.rotation.y = -f;
    const r = this.items[clamp(this.passOf(t), 0, PASSES - 1)];
    if (r?.onArm && r.state === 'rest') { r.obj.visible = true; r.rest(this.kit.toWorld(this.tipAt(t)), this.rootQ.clone().multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2))); }
  }

  tick(dt) {
    if (this.state !== 'play') return;
    const t = this.show;
    if (t < 0) { this.placeArm(0); return; }
    const k = this.passOf(t);
    if (k !== this.lastPass) {
      // the end of a swing: an uncaught ring drops into the arm, the next one is clipped on
      const prev = this.items[this.lastPass];
      if (prev && prev.onArm && prev.state === 'rest') { this.park(prev); this.game.audio?.play('tin', { pos: this.kit.toWorld(this.tipAt(t)), strength: 0.2 }); }
      this.lastPass = k;
      const it = this.items[k];
      if (k < PASSES && it) { it.onArm = true; it.fumbled = false; it.obj.visible = true; this.game.audio?.play('tick', { pos: this.kit.toWorld(this.tipAt(t)), strength: 0.4 }); }
    }
    this.placeArm(t);
    // the end: every pass gone by, nothing in a hand or in the air, and no caught ring left waiting (a little grace)
    if (k >= PASSES && !this.cleared) {
      const waiting = this.items.some(i => i.state === 'held' || i.state === 'fetch' || i.state === 'flying');
      const spare = this.items.some(i => i.wasCaught && i.state === 'rest' && !i.counted);
      if (!waiting && !spare) this.clear();
      else if (!waiting && spare) { if (this.endAt < 0) this.endAt = t; if (t - this.endAt > 6) this.clear(); }
    }
  }

  // catching: one squeeze per pass, and it has to be on the ring (a tighter clip on the brass one)
  grabbable(it, h) {
    if (it.state === 'rest' && !it.wasCaught) return it.onArm && !it.fumbled;
    return super.grabbable(it, h);
  }
  nearestItem(h) {
    const hp = h.holdPoint(), arm = this.items.find(i => i.onArm && i.state === 'rest' && !i.fumbled);
    if (arm) {
      const d = arm.position.distanceTo(hp);
      if (d <= (arm.brass ? CATCH_BRASS : CATCH)) return arm;
      if (d < FUMBLE && (h.down('grip') || h.down('trigger'))) {
        arm.fumbled = true; h.pulse(0.25, 30);
        this.game.audio?.play('metal', { pos: arm.position, strength: 0.3 });
        this.log.push({ ev: 'fumble', ring: arm.index, d: +d.toFixed(3), t: this.turnTime });
        return null;
      }
    }
    return super.nearestItem(h);
  }
  pointedItem(h) { return null; }                                    // no pulling rings off the arm from afar
  _hands(now) {
    super._hands(now);
    for (const it of this.items) if (it.onArm && (it.state === 'held' || it.state === 'fetch')) {
      it.onArm = false; it.wasCaught = true; this.caught++;
      const at = it.position.clone().add(new V3(0, 0.15, 0));
      it.hand?.pulse(it.brass ? 1 : 0.6, it.brass ? 140 : 60);
      this.log.push({ ev: 'catch', ring: it.index, brass: it.brass, t: this.turnTime });
      if (it.brass) { this.brassCaught = true; this.makeAce(at); this.clear(); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.game.audio?.play('bell', { pos: at }); }
      else { this.award(PTS.catch, 'caught!', at); this.game.fx?.burst?.('sparkle', at, this.pal.bulb2); }
    }
  }
  // rings that come to rest on your side go back to the tray, where you can still pick them up and toss them
  toTray(it) { super.toTray(it); it.obj.visible = true; }

  // a ring through the lion's mouth
  step() {
    if (this.state !== 'play' && this.state !== 'wrap') return;
    const L = this.L.lion, mz = L.z, my = L.y - MOUTH_Y;
    for (const it of this.items) {
      if (it.state !== 'flying' || it.scoredToss) { it.prevL = null; continue; }
      const l = this.kit.toLocal(it.position), a = it.prevL;
      it.prevL = l.clone();
      if (!a || !(a.z > mz && l.z <= mz)) continue;
      const X = a.clone().lerp(l, (a.z - mz) / (a.z - l.z)), r = Math.hypot(X.x, X.y - my);
      it.scoredToss = true;
      const at = this.kit.toWorld([0, L.y + 0.45, mz + 0.1]);
      if (r < L.mouth - 0.03) { this.inMouth++; this.award(PTS.mouth, 'in the mouth!', at); this.game.audio?.play('bell', { pos: at, strength: 0.4 }); this.game.fx?.burst?.('pop', this.kit.toWorld([0, my, mz + 0.05]), this.pal.gold); }
      else if (r < 0.36) this.award(PTS.wreath, 'on the wreath', at);
    }
  }

  afterThrow() { this.detail = `${this.caught} caught${this.brassCaught ? ' (the brass ring!)' : ''}, ${this.inMouth} in the mouth`; }
  aimTargets() { return [this.kit.toWorld([0, this.L.lion.y - MOUTH_Y, this.L.lion.z])]; }

  // ------------------------------------------------------------------ a scripted rider
  // For each pass: holds an open hand on the ring's path just before it arrives (position error by skill), squeezes
  // as it should reach the fingers (timing error by skill); a caught ring is then tossed flat at the lion's mouth.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd), sx = this.side || 1, side = sx === -1 ? 'left' : 'right', h = d.hand(side);
    const P = { pos: bySkill(skill, [0.05, 0.035, 0.022]), time: bySkill(skill, [0.15, 0.085, 0.046]), lapse: clamp(bySkill(skill, [0.12, 0.04, 0.0]), 0, 1), speed: bySkill(skill, [7.0, 7.6, 8.2]) };
    const handTo = l => this.kit.toWorld(l).sub(h.holdOffset.clone().applyQuaternion(h.quat));
    for (let k = 0; k < PASSES && alive(); k++) {
      const tc = this.crossAt(k);
      if (this.show > tc - 0.6) continue;
      const skip = rnd() < P.lapse;
      // wait for the ring, hand open on its path
      const dt = P.time * g(), at = this.tipAt(tc).add(new V3(P.pos * g(), P.pos * 0.8 * g(), P.pos * 0.6 * g()));
      while (alive() && this.show < tc - 0.9) await d.wait(side, 0.05);
      await d.move(side, handTo(at.clone().add(new V3(0, 0, 0.06))), 0.4);
      while (alive() && this.show < tc + dt - 0.06) await d.wait(side, 1 / 72);
      if (skip) continue;
      await d.move(side, handTo(at), 0.06);
      await d.set(side, 'grip', 1);
      await d.wait(side, 0.05);
      const it = this.items.find(i => i.hand === h && i.state === 'held');
      if (!it) { await d.set(side, 'grip', 0); continue; }
      // toss it at the mouth (unless it was the brass ring: that turn is already won)
      if (this.ace) { await d.set(side, 'grip', 0); return; }
      await d.move(side, this.kit.toWorld([0.15 * sx, 1.3, STAND - 0.15]), 0.3);
      const L = this.L.lion, target = this.kit.toWorld([0, L.y - MOUTH_Y, L.z]);
      let p = h.holdPoint().clone(), v = null;
      for (let j = 0; j < 2; j++) { v = velForSpeed(p, target, P.speed) || new V3(0, 3, -6); p = h.holdPoint().clone().addScaledVector(v, 0.012); }
      await d.throwVel(side, botNoise(v, skill, rnd), { late: 0.012 });
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.1, STAND]), 0.2);
    }
  }
}

// CRYSTAL MINING: a lump of red Mars rock sits on a brass stand at the dig, a crystal hidden inside. Pick up the little
// rock pick (that starts the 45 s clock): one crack at a time glows on the rock. Tap the glowing crack with the pick's
// point and a flake of rock pops off; the crystal grows out of the rock as the flakes come away.
// Real-life trick (rock hounds, gem cutters): let the stone split along its own cracks. A firm, controlled tap right on
// the crack does it; smashing it, or hitting the solid rock beside the crack, sends the shock into the crystal and chips it.
// Here: the pick's point is tracked every frame; a hit is the point crossing into the rock. How hard it is is the speed
// INTO the rock (a glancing scrape is soft). On the crack (within 4 cm of its glow) at the right strength (most cracks
// 1.4 to 2.8 m/s) = a clean flake. Too hard = the flake comes off but the crystal chips. A real blow off the crack chips it
// too. A soft tap does nothing.
// Points: a clean flake 7, a rough one (too hard) 4; free the whole crystal and it pays 40, less 16 for every chip.
// ACE: a flawless gem: all eight flakes clean, not one chip.
// Layouts: GEODE (one round rock in front of you), TURNTABLE (the rock turns slowly on a brass plate: the next crack
// is the one coming round to the front, so you time and lead your tap), SEAM WALL (a big boulder face; fine teal
// hairline cracks want a gentle tap, wide amber seams a firm one).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.35, ROUND = 45, N = 8;
const HEAD_D = 0.27, TIP = new V3(0, -0.075, -HEAD_D), DOWN = new V3(0, -1, 0);
const OFF_MAX = 0.04, TAP = 0.7;                       // on-crack radius (m); slower than TAP (m/s) is only a tap
const MID = [1.4, 2.8], SOFT = [0.9, 2.0], HARD = [2.3, 3.7];
const PTS = { clean: 7, rough: 4 }, GEM = 40, CHIP = 16;
const ring8 = (e0, e1) => [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ a: i * 45, e: i % 2 ? e1 : e0, w: MID }));
const LAYOUTS = [
  { name: 'Geode', c: [0, 1.02, -0.38], r: 0.2,
    cracks: [[0, 10], [-35, 25], [32, -5], [-22, -28], [40, 30], [-48, -2], [14, 42], [26, -36]].map(([a, e]) => ({ a, e, w: MID })) },
  { name: 'Turntable', c: [0, 1.0, -0.42], r: 0.22, spin: 0.3, off: 0.042, round: 54, cracks: ring8(12, -18) },
  { name: 'Seam Wall', c: [0, 1.1, -1.78], r: 1.3, face: true,
    cracks: [[0, 1.12, 'soft'], [-0.22, 0.92, 'hard'], [0.24, 1.3, 'soft'], [-0.28, 1.36, 'hard'], [0.2, 0.84, 'hard'], [-0.05, 1.46, 'soft'], [0.32, 1.06, 'hard'], [-0.3, 1.12, 'soft']]
      .map(([x, y, k]) => ({ x, y, w: k === 'soft' ? SOFT : HARD, kind: k })) },
];
// scripted players by skill (0.25 young kid, 0.6 casual adult, 0.95 practised): thinking time per crack (s), aim error
// (m), how far above the window's middle they swing (m/s), swing speed spread, how well they lead the turntable
const BOT = { react: [1.8, 0.95, 0.6], aim: [0.032, 0.02, 0.0155], over: [0.8, 0.18, 0.0], vSd: [0.85, 0.46, 0.39], lead: [0.6, 0.85, 1] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const rad = d => d * Math.PI / 180;

export default class CrystalMining extends Booth {
  static info = {
    id: 'mining', name: 'Crystal Mining', icon: 'gem',
    how: 'Tap the glowing crack with the pick: firm and right on it. Smash it and the crystal chips!', ace: 'A flawless gem: eight clean flakes, no chips',
    items: 1, shell: { w: 2.6, d: 2.4, walls: false, back: false, counter: false }, wrap: 1.3,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.C = new V3(...L.c); this.R = L.r;
    this.rootQ = k.quatWorld([0, 0, 0]);
    // the dig: a brass-edged stand, a deco backdrop with a sunburst, a crate of tools
    if (!L.face) {
      k.cyl(0.05, 0.08, this.C.y - this.R + 0.02, [this.C.x, (this.C.y - this.R + 0.02) / 2, this.C.z], p.metal, { collide: true, mat: 'metal', seg: 12 });
      k.cyl(this.R * 0.75, this.R * 0.85, 0.05, [this.C.x, this.C.y - this.R * 0.86, this.C.z], L.spin ? p.gold : p.trim, { collide: true, mat: 'metal', seg: 24 });
      // the stand dressed up: a stepped plinth, gold bands up the column, a ring of chevron lights under the plate
      const sx = this.C.x, sz = this.C.z, top = this.C.y - this.R * 0.86;
      k.cyl(0.2, 0.22, 0.06, [sx, 0.13, sz], p.trim, { seg: 20 });
      k.cyl(0.15, 0.17, 0.06, [sx, 0.19, sz], p.gold, { seg: 20 });
      k.cyl(0.11, 0.13, 0.05, [sx, 0.245, sz], p.white, { seg: 16 });
      for (const y of [0.4, 0.55, 0.7]) if (y < top - 0.06) k.torus(0.072 - y * 0.02, 0.008, [sx, y, sz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, tseg: 5 });
      k.torus(this.R * 0.8, 0.008, [sx, top - 0.03, sz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 28, tseg: 5 });
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.box(0.03, 0.014, 0.006, [sx + Math.sin(a) * this.R * 0.86, top - 0.005, sz + Math.cos(a) * this.R * 0.86], i % 2 ? p.gold : p.accent, { rot: [0, a, 0], ground: false, glow: i % 2 === 0 }); }
    } else {
      k.box(2.2, 0.5, 0.9, [0, 0.25, this.C.z + 0.2], p.stone, { collide: true, mat: 'stone' });
      for (let i = 0; i < 9; i++) k.box(0.25, 0.08, 0.02, [-1.0 + i * 0.25, 0.42 - (i % 2) * 0.16, this.C.z + 0.655], tint(p.red, i, 3), { ground: false });
      gate(k, p, { w: 2.24, z: -0.62, h: 2.4, fan: 0.42 });
    }
    deco(k, p, 0, 0.1, -2.1, 1.7, 1.5);
    this.buildDig();

    // the rock: its own group (it turns on the Turntable), a ball collider, lumps over the cracks, the crystal inside
    this.rockG = new THREE.Group(); this.rockG.position.copy(this.C); this.root.add(this.rockG);
    const rock = new THREE.SphereGeometry(this.R, L.face ? 40 : 22, L.face ? 24 : 14);
    const pos = rock.attributes.position;
    for (let i = 0; i < pos.count; i++) {   // a lumpy, deterministic surface
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), s = 1 + 0.035 * Math.sin(x * 31 + y * 17) * Math.cos(z * 23 - y * 11);
      pos.setXYZ(i, x * s, y * s, z * s);
    }
    rock.computeVertexNormals();
    this.rockG.add(new THREE.Mesh(rock, this.game.material(p.stone ?? p.red, 'matte')));
    k.colBall(this.R, [this.C.x, this.C.y, this.C.z], 'stone');
    const lumpGeo = new THREE.SphereGeometry(this.R > 0.5 ? 0.06 : 0.05, 12, 8).scale(1, 1, 0.42);
    const lumpMat = this.game.material(p.sand ?? p.wood, 'matte');
    this.cracks = L.cracks.map(c => {
      const dir = L.face ? new V3(c.x - this.C.x, c.y - this.C.y, 0).setZ(Math.sqrt(Math.max(0, this.R ** 2 - (c.x - this.C.x) ** 2 - (c.y - this.C.y) ** 2))).normalize()
        : new V3(Math.sin(rad(c.a)) * Math.cos(rad(c.e)), Math.sin(rad(c.e)), Math.cos(rad(c.a)) * Math.cos(rad(c.e)));
      const m = new THREE.Mesh(lumpGeo, lumpMat);
      m.position.copy(dir).multiplyScalar(this.R * 0.99);
      m.quaternion.setFromUnitVectors(new V3(0, 0, 1), dir);
      this.rockG.add(m);
      return { ...c, dir, mesh: m };
    });
    // the crystal: a cluster of six-sided points
    const parts = [];
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4, tilt = i ? 0.55 : 0, h = i ? 0.75 : 1.1, r = i ? 0.2 : 0.3;
      const rot = [Math.cos(a) * tilt, 0, Math.sin(a) * tilt];
      parts.push({ geom: new THREE.CylinderGeometry(r, r, h, 6), color: p.purple, pos: [Math.sin(a) * tilt * 0.5, h / 2 - 0.2, Math.cos(a) * tilt * 0.5], rot });
      parts.push({ geom: new THREE.ConeGeometry(r, 0.3, 6), color: p.pink, pos: [Math.sin(a) * (tilt * 0.5 + Math.sin(tilt) * (h + 0.15) * 0.5), Math.cos(tilt) * (h + 0.15) - 0.2, Math.cos(a) * (tilt * 0.5 + Math.sin(tilt) * (h + 0.15) * 0.5)], rot });
    }
    this.gemMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 110, specular: 0xffffff, emissive: new THREE.Color(p.purple).multiplyScalar(0.25) });
    this.gem = new THREE.Mesh(merged(parts), this.gemMat);
    this.gemR = Math.min(this.R, 0.24);
    this.rockG.add(this.gem);
    // the glowing crack: a ring and a slash
    this.markMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.mark = new THREE.Group();
    this.mark.add(new THREE.Mesh(new THREE.TorusGeometry(OFF_MAX * 0.9, 0.004, 6, 24), this.markMat));
    this.mark.add(new THREE.Mesh(new THREE.BoxGeometry(0.006, OFF_MAX * 1.6, 0.004).rotateZ(0.5), this.markMat));
    this.rockG.add(this.mark);
    // the clock: a glowing bar on the stand's front
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.025, 0.01), this.barMat);
    this.bar.position.set(0, 0.55, L.face ? -0.24 : this.C.z + 0.12); this.root.add(this.bar);
    k.box(0.64, 0.05, 0.015, [0, 0.55, (L.face ? -0.24 : this.C.z + 0.12) - 0.01], p.dark, {});
  }

  // ---- the dig: a red canyon behind, the deco gate, a tool crate, an ore cart on its rails, glowing crystal clusters
  buildDig() {
    const k = this.kit, p = this.pal, L = this.L;
    canyon(k, p, { w: 2.6, z: -2.35, h: 2.1, seed: 1 });
    if (!L.face) gate(k, p, { w: 2.6, z: -1.3 });
    // the tool crate (its collider as before), picks and a shovel leaning in it, gold corners
    k.box(0.5, 0.3, 0.3, [-0.95, 0.15, -0.2], p.wood, { collide: true });
    for (const s of [-1, 1]) k.box(0.51, 0.03, 0.31, [-0.95, 0.15 + s * 0.08, -0.2], tint(p.wood, s, 4).multiplyScalar(0.85), {});
    for (const s of [-1, 1]) k.box(0.03, 0.31, 0.31, [-0.95 + s * 0.235, 0.15, -0.2], p.gold, {});
    for (let i = 0; i < 3; i++) k.cyl(0.012, 0.012, 0.5, [-1.05 + i * 0.09, 0.45, -0.2], p.metal, { rot: [0, 0, 0.15 - i * 0.12], seg: 6 });
    for (let i = 0; i < 3; i++) k.box(0.08, 0.022, 0.026, [-1.05 + i * 0.09 - Math.sin(0.15 - i * 0.12) * 0.25, 0.7, -0.2], p.metal, { rot: [0, 0, 0.15 - i * 0.12] });
    k.box(0.5, 0.06, 0.3, [-0.95, 0.33, -0.2], p.trim, {});
    k.cyl(0.01, 0.01, 0.62, [-0.76, 0.52, -0.28], p.wood, { rot: [0.25, 0, -0.2], seg: 6 });
    k.box(0.09, 0.12, 0.015, [-0.7, 0.23, -0.36], p.metal, { rot: [0.25, 0, -0.2] });
    // the ore cart on a short run of rails, heaped with red rock and a few glowing crystals
    const cx = 0.86, cz = -1.0;
    for (const s of [-1, 1]) k.box(0.025, 0.02, 1.2, [cx + s * 0.13, 0.12, cz - 0.15], p.metal, {});
    for (let i = 0; i < 6; i++) k.box(0.36, 0.02, 0.05, [cx, 0.105, cz + 0.4 - i * 0.22], tint(p.wood, i, 2).multiplyScalar(0.8), {});
    k.box(0.36, 0.2, 0.44, [cx, 0.29, cz], p.trim, {});
    k.box(0.38, 0.03, 0.46, [cx, 0.4, cz], p.gold, {});
    for (const s of [-1, 1]) k.box(0.37, 0.02, 0.008, [cx, 0.25 + s * 0.05, cz + 0.222], p.gold, { ground: false });
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.cyl(0.055, 0.055, 0.03, [cx + s * 0.17, 0.185, cz + t * 0.14], p.dark, { rot: [0, 0, Math.PI / 2], seg: 12 });
    for (let i = 0; i < 6; i++) k.add(new THREE.DodecahedronGeometry(0.05 + 0.025 * rnd01(i, 7), 0), [cx - 0.1 + (i % 3) * 0.1, 0.42 + 0.02 * (i % 2), cz - 0.1 + (i / 3 | 0) * 0.18], tint(p.stone ?? p.red, i, 7, 0.12), { rot: [i, i * 1.7, 0] });
    for (let i = 0; i < 3; i++) k.cone(0.022, 0.1, [cx - 0.06 + i * 0.06, 0.49, cz + 0.04 - i * 0.05], i === 1 ? p.pink : p.purple, { rot: [0.3 - i * 0.3, 0, 0.2 - i * 0.2], seg: 6, glow: true });
    // crystal clusters at the foot of the canyon, one shard of each glowing
    for (const [x, z, s] of [[-0.95, -2.1, 1], [0.55, -2.15, 0.75]]) {
      k.add(new THREE.DodecahedronGeometry(0.12 * s, 0), [x, 0.12, z], p.stone ?? p.red, { scale: [1.3, 0.6, 1] });
      for (let i = 0; i < 5; i++) { const a = i * 1.26; k.cone(0.035 * s, (0.2 + 0.08 * (i % 2)) * s, [x + Math.sin(a) * 0.06 * s, 0.22 * s + 0.06, z + Math.cos(a) * 0.05 * s], i % 2 ? p.pink : p.purple, { rot: [Math.cos(a) * 0.45, 0, -Math.sin(a) * 0.45], seg: 6, glow: i === 0 }); }
    }
  }

  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.014, 0.017, 0.36, 10), color: p.wood, pos: [0, 0, -0.12], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.019, 0.019, 0.1, 10), color: p.cloth1, pos: [0, 0, 0.02], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.03, 0.05, 0.034), color: p.metal, pos: [0, 0, -HEAD_D] },
      { geom: new THREE.ConeGeometry(0.014, 0.06, 8), color: p.metal, pos: [0, -0.05, -HEAD_D], rot: [Math.PI, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.016, 0.016, 0.05, 10), color: p.gold, pos: [0, 0.045, -HEAD_D] },
      // gold straps round the head, a collar where it meets the shaft, leather wraps, a gold pommel, teal inlays
      { geom: new THREE.BoxGeometry(0.034, 0.008, 0.038), color: p.gold, pos: [0, 0.018, -HEAD_D] },
      { geom: new THREE.BoxGeometry(0.034, 0.008, 0.038), color: p.gold, pos: [0, -0.018, -HEAD_D] },
      { geom: new THREE.CylinderGeometry(0.019, 0.017, 0.022, 10), color: p.gold, pos: [0, 0, -HEAD_D + 0.03], rot: [Math.PI / 2, 0, 0] },
      ...[0.0, 0.028, 0.056].map(z => ({ geom: new THREE.TorusGeometry(0.0195, 0.0035, 4, 12), color: p.dark, pos: [0, 0, z - 0.01] })),
      { geom: new THREE.SphereGeometry(0.021, 10, 8), color: p.gold, pos: [0, 0, 0.075] },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.003, 0.026, 0.012), color: p.accent, pos: [s * 0.0155, 0, -HEAD_D], glow: true })),
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.3, 1.2, STAND - 0.1], [
      { type: 'capsule', r: 0.018, hh: 0.17, pos: new V3(0, 0, -0.11), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) },
      { type: 'box', hx: 0.017, hy: 0.06, hz: 0.018, pos: new V3(0, -0.01, -HEAD_D) },
    ], { mat: 'metal', mass: 0.35 });
    this.tool = this.item(t, { kind: 'pick', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.08 });
    return this.tool;
  }
  restQuat() { return this.kit.quatWorld([Math.PI / 2, 0, 0]); }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.1; return v; }
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.done = 0; this.chips = 0; this.clean = 0; this.prev = null; this.fly = [];
    for (const c of this.cracks) { c.done = false; c.mesh.visible = true; c.mesh.position.copy(c.dir).multiplyScalar(this.R * 0.99); c.mesh.scale.setScalar(1); }
    this.gemMat.color.set(0xffffff); this.gemMat.emissive.set(this.pal.purple).multiplyScalar(0.25);
    this.active = this._next(); this._grow(); this._mark();
    this.bar.scale.x = 1; this.detail = '';
  }

  // ------------------------------------------------------------------ the rock (turns on the Turntable)
  angAt(t = this.game.phys.time) { return (this.L.spin || 0) * t; }
  crackLocal(c, t = this.game.phys.time, r = this.R) { return c.dir.clone().applyAxisAngle(new V3(0, 1, 0), this.angAt(t)).multiplyScalar(r).add(this.C); }
  // the next crack: in order, or on the Turntable the one coming round to the front soonest
  _next() {
    const left = this.cracks.map((c, i) => [c, i]).filter(([c]) => !c.done);
    if (!left.length) return -1;
    if (!this.L.spin) return left[0][1];
    const wrap = a => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const ahead = ([c]) => { const d = c.dir.clone().applyAxisAngle(new V3(0, 1, 0), this.angAt()); return wrap(-Math.atan2(d.x, d.z) - 0.35); };
    return left.sort((a, b) => ahead(a) - ahead(b))[0][1];
  }
  _mark() {
    const c = this.cracks[this.active];
    this.mark.visible = !!c && !this.ended;
    if (!c) return;
    this.mark.position.copy(c.dir).multiplyScalar(this.R * 0.99 + 0.024);
    this.mark.quaternion.setFromUnitVectors(new V3(0, 0, 1), c.dir);
    this.mark.scale.setScalar(c.kind === 'hard' ? 1.35 : c.kind === 'soft' ? 0.8 : 1);
    this.markMat.color.set(c.kind === 'hard' ? this.pal.gold : c.kind === 'soft' ? this.pal.teal : this.pal.bulb);
  }
  _grow() { this.gem.scale.setScalar(this.gemR * (0.5 + 0.62 * this.done / N) / 0.9); }

  // ------------------------------------------------------------------ per frame: the clock, the pick's point
  tick(dt) {
    this.rockG.rotation.y = this.angAt();
    // Turntable: a crack that has gone past the front (missed) hands over to the next one coming round
    if (this.L.spin && this.state === 'play' && !this.ended && this.active >= 0) {
      const d = this.cracks[this.active].dir.clone().applyAxisAngle(new V3(0, 1, 0), this.angAt());
      if (Math.atan2(d.x, d.z) > 0.9) { const n = this._next(); if (n !== this.active) { this.active = n; this._mark(); } }
    }
    for (let i = this.fly.length - 1; i >= 0; i--) {
      const f = this.fly[i]; f.t += dt;
      f.v.y -= 3.71 * dt; f.m.position.addScaledVector(f.v, dt); f.m.scale.setScalar(Math.max(0.01, 1 - f.t / 0.8));
      if (f.t > 0.8) { f.m.visible = false; this.fly.splice(i, 1); }
    }
    if (this.state !== 'play') return;
    const it = this.tool;
    if (this.t0 < 0 && it.state === 'held') { this.t0 = this.turnTime; this.game.audio?.play('whistle', { pos: this.kit.toWorld(this.C) }); }
    if (this.t0 >= 0 && !this.ended) {
      const rt = this.turnTime - this.t0;
      this.bar.scale.x = Math.max(0.001, 1 - rt / (this.L.round || ROUND));
      if (rt >= (this.L.round || ROUND)) this._end();
    }
    if (it.state !== 'held' || this.ended || this.t0 < 0) { this.prev = null; return; }
    const tip = this.kit.toLocal(TIP.clone().applyQuaternion(it.to.q).add(it.to.p));
    const prev = this.prev; this.prev = tip;
    if (!prev) return;
    const d0 = prev.distanceTo(this.C) - this.R, d1 = tip.distanceTo(this.C) - this.R;
    if (!(d0 > 0 && d1 <= 0)) return;
    const s = d0 / (d0 - d1), hit = prev.clone().lerp(tip, s), n = hit.clone().sub(this.C).normalize();
    const vn = -tip.clone().sub(prev).multiplyScalar(1 / Math.max(dt, 1e-3)).dot(n);
    this._strike(hit, vn);
  }

  _strike(hit, vn) {
    const c = this.cracks[this.active], wp = this.kit.toWorld(hit), h = this.tool.hand;
    if (!c || vn < TAP) { this.game.audio?.play('tick', { pos: wp, strength: 0.3 }); h?.pulse(0.15, 15); return; }
    const off = hit.distanceTo(this.crackLocal(c)), [lo, hi] = c.w;
    this.log.push({ ev: 'hit', vn: +vn.toFixed(2), off: +(off * 100).toFixed(1), t: this.turnTime });
    this.game.audio?.play('thunk', { pos: wp, strength: clamp(vn / 4, 0.3, 1) });
    h?.pulse(clamp(0.3 + vn / 6, 0.3, 1), 45);
    if (off > (this.L.off || OFF_MAX)) {
      if (vn >= lo) this._chip(wp, 'Off the crack!');
      else this.game.fx?.say?.('Right on the glow!', wp);
      return;
    }
    if (vn < lo) { this.game.fx?.say?.('A bit firmer', wp); return; }
    const rough = vn > hi;
    c.done = true; this.done++;
    this.fly.push({ m: c.mesh, t: 0, v: c.dir.clone().multiplyScalar(0.7).add(new V3(0, 0.6, 0)) });
    this.game.fx?.burst?.('dust', wp, this.pal.sand ?? this.pal.cream, 0.6);
    if (rough) { this._chip(wp, 'Too hard!'); this.award(PTS.rough, 'flake', wp); }
    else { this.clean++; this.game.audio?.play('ding', { pos: wp, strength: 0.5 }); this.game.fx?.burst?.('sparkle', wp, this.pal.purple, 0.5); this.award(PTS.clean, 'clean flake', wp); }
    this._grow();
    this.active = this._next();
    this._mark();
    this.detail = `${this.done} of ${N} flakes, ${this.chips} chip${this.chips === 1 ? '' : 's'}`;
    if (this.active < 0) this._end();
  }
  _chip(wp, msg) {
    this.chips++;
    this.gemMat.color.set(0xffffff).lerp(new THREE.Color(0x8a8078), clamp(this.chips * 0.18, 0, 0.8));
    this.gemMat.emissive.set(this.pal.purple).multiplyScalar(Math.max(0.03, 0.25 - this.chips * 0.05));
    this.game.audio?.play('nope', { pos: wp, strength: 0.5 });
    this.game.fx?.say?.(msg + ' The crystal chipped', wp);
    this.tool.hand?.pulse(0.9, 90);
  }
  _end() {
    if (this.ended) return;
    this.ended = true; this.mark.visible = false;
    const at = this.kit.toWorld([this.C.x, this.C.y + this.R + 0.2, this.C.z]);
    if (this.done === N) {
      if (this.chips === 0 && this.clean === N) { this.game.fx?.burst?.('confetti', at, this.pal.gold); this.makeAce(at); this.detail = 'A flawless gem!'; }
      else { const b = Math.max(0, GEM - CHIP * this.chips); if (b) this.award(b, 'crystal free', at); this.detail = `Crystal free, ${this.chips} chip${this.chips === 1 ? '' : 's'}`; }
    } else { this.game.audio?.play('buzzer', { pos: at }); this.detail = `${this.done} of ${N} flakes`; }
    this.later(1.0, () => this.clear());
  }
  busy() { return false; }
  afterThrow(item) { if (item === this.tool) this.toTray(item); }
  aimTargets() { const c = this.cracks[this.active]; return c ? [this.kit.toWorld(this.crackLocal(c))] : []; }

  // ------------------------------------------------------------------ a scripted player
  // Takes the pick, looks at the glowing crack, lines the point up a hand's width out and taps straight in along the
  // rock's surface normal. Speed and aim wobble by skill; kids tend to smash. On the Turntable it waits for the crack to
  // come round and leads it.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = bySkill(skill, BOT[key]);
    const pose = (tipL, n) => { const q = this.rootQ.clone().multiply(new Q().setFromUnitVectors(DOWN, n.clone().negate())); return { p: this.kit.toWorld(tipL).sub(TIP.clone().applyQuaternion(q)), q }; };
    await d.grab(side, this.tool, this.kit.toWorld([0.15, 1.2, STAND - 0.15]));
    while (alive()) {
      const ci = this.active, c = this.cracks[ci];
      if (!c) break;
      await d.wait(side, P.react * (0.7 + 0.6 * rnd()));
      if (!alive()) break;
      const lead = clamp(P.lead, 0, 1);
      if (this.L.spin) {
        for (let k = 0; k < 400 && alive() && this.active === ci; k++) {
          const p = this.crackLocal(c, this.game.phys.time + 0.65).sub(this.C).normalize();
          if (Math.atan2(p.x, p.z) > -0.25 && p.z > 0.85) break;
          await d.wait(side, 0.05);
        }
      }
      if (!alive() || this.active !== ci) continue;
      const tHit = this.game.phys.time + 0.62, now = this.crackLocal(c), then = this.crackLocal(c, tHit);
      const aim = now.clone().lerp(then, lead), n = aim.clone().sub(this.C).normalize();
      const t1 = new V3(-n.z, 0, n.x).normalize(), t2 = new V3().crossVectors(n, t1);
      const err = t1.multiplyScalar(P.aim * g()).add(t2.multiplyScalar(P.aim * g()));
      const v = Math.max(0.5, (c.w[0] + c.w[1]) / 2 + P.over + P.vSd * g());
      const S = aim.clone().add(err).addScaledVector(n, 0.2), E = aim.clone().add(err).addScaledVector(n, -0.05);
      const s0 = pose(S, n);
      await d.move(side, s0.p, 0.45, s0.q);
      const L = S.distanceTo(E), dir = E.clone().sub(S).normalize();
      await d.custom(side, (h, t) => {
        const tip = S.clone().addScaledVector(dir, Math.min(L, v * t)), ps = pose(tip, n);
        h.pos.copy(ps.p); h.quat.copy(ps.q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        return v * t >= L;
      });
      await d.move(side, s0.p, 0.3, s0.q);
    }
  }
}

// ------------------------------------------------------------------ Rover Yard scenery (round six detail pass)
// Static, merged into the booth's one mesh, no colliders: nothing here touches play.
const fr = x => x - Math.floor(x);
const rnd01 = (i, s) => fr(Math.sin(i * 12.9898 + s * 78.233) * 43758.5453);
const tint = (c, i, s, a = 0.07) => new THREE.Color(c).multiplyScalar(1 - a + 2 * a * rnd01(i, s));

// An Art Deco workshop front: a stepped panel, chrome side pylons with teal glass, gold bands and a sunburst
function deco(k, p, x, y, z, w, h) {
  k.box(w, h, 0.06, [x, y + h / 2, z], p.trim, {});
  k.box(w - 0.1, h - 0.1, 0.02, [x, y + h / 2, z + 0.035], p.wall, { ground: false });
  k.box(w - 0.1, 0.02, 0.025, [x, y + h - 0.09, z + 0.045], p.gold, { ground: false });
  k.box(w * 0.72, 0.14, 0.06, [x, y + h + 0.07, z], p.trim, {});
  k.box(w * 0.46, 0.14, 0.06, [x, y + h + 0.21, z], p.trim, {});
  k.box(w * 0.72 + 0.02, 0.018, 0.07, [x, y + h + 0.14, z], p.gold, { ground: false });
  const cy = y + h + 0.28;
  for (let i = 0; i < 11; i++) { const a = Math.PI * (0.06 + 0.88 * i / 10); k.box(0.022, i % 2 ? 0.24 : 0.3, 0.015, [x + Math.cos(a) * (i % 2 ? 0.21 : 0.24), cy + Math.sin(a) * (i % 2 ? 0.21 : 0.24), z + 0.04], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
  k.cyl(0.1, 0.1, 0.03, [x, cy, z + 0.05], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false });
  k.cyl(0.06, 0.06, 0.035, [x, cy, z + 0.055], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false, glow: true });
  // side pylons: chrome shafts with stepped caps and a strip of teal glass
  for (const s of [-1, 1]) {
    const px = x + s * (w / 2 + 0.06);
    k.box(0.12, h + 0.25, 0.12, [px, y + (h + 0.25) / 2, z], p.white, { shade: 0.1 });
    for (let j = 0; j < 3; j++) k.box(0.15 - j * 0.04, 0.06, 0.15 - j * 0.04, [px, y + h + 0.28 + j * 0.06, z], j % 2 ? p.gold : p.trim, {});
    k.box(0.03, h * 0.6, 0.01, [px, y + h * 0.45, z + 0.062], p.accent, { glow: true, ground: false });
    for (let j = 0; j < 3; j++) k.box(0.13, 0.02, 0.13, [px, y + 0.25 + j * h * 0.35, z], p.gold, {});
  }
  // chevrons along the foot
  for (let i = 0; i < Math.floor(w / 0.24); i++) for (const s of [-1, 1]) k.box(0.1, 0.02, 0.01, [x - w / 2 + 0.12 + i * 0.24 + s * 0.035, y + 0.12, z + 0.05], p.gold, { rot: [0, 0, s * 0.6], ground: false });
}

// The red canyon that closes the view: layered strata stepped like a mesa (a taller, darker row behind), rock pillars at
// the sides, dunes and loose rocks on the floor. w: width, z: front face of the wall, h: height in the middle.
function canyon(k, p, { w, z, h = 2.2, seed = 1, pillars = true, floor = true }) {
  const sand = p.sand ?? p.floor, stone = p.stone ?? p.wood, bands = [stone, p.red, sand, p.deck ?? stone, stone];
  const n = Math.max(5, Math.round(w / 0.36)), cw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + cw * (i + 0.5), edge = Math.abs(x) / (w / 2), hh = h * (0.8 + 0.25 * edge + 0.14 * rnd01(i, seed));
    for (let j = 0; j < 5; j++) {
      const bh = hh / 5, dz = (j % 2) * 0.05 + rnd01(i * 7 + j, seed) * 0.04;
      k.box(cw * 1.02, bh * 1.01, 0.38 + dz, [x, bh * (j + 0.5), z - 0.19 + dz / 2], tint(bands[(i + j + seed) % 5], i * 5 + j, seed), { shade: 0.08 });
    }
    if (i % 2 === seed % 2) k.box(cw * 0.78, 0.07, 0.3, [x, hh + 0.035, z - 0.2], tint(sand, i, seed + 3), { shade: 0.05 });
  }
  const n2 = Math.ceil(n / 2), cw2 = w / n2;
  for (let i = 0; i < n2; i++) {
    const x = -w / 2 + cw2 * (i + 0.5), hh = h * (1.15 + 0.2 * rnd01(i + 40, seed));
    for (let j = 0; j < 4; j++) k.box(cw2 * 1.01, hh / 4 * 1.01, 0.34, [x, hh / 4 * (j + 0.5), z - 0.57], tint(bands[(i + j + 2) % 5], i * 3 + j + 90, seed).multiplyScalar(0.86), { shade: 0.06 });
  }
  if (pillars) for (const s of [-1, 1]) for (const [dz, ph, r] of [[0.32, 1.7, 0.15], [0.78, 1.35, 0.12]]) {
    const px = s * (w / 2 - 0.16), pz = z + dz, hgt = ph * (0.92 + 0.16 * rnd01(dz * 10 + s, seed));
    k.cyl(r * 0.78, r, hgt, [px, hgt / 2, pz], tint(stone, dz * 9 + s, seed), { seg: 6 });
    k.cyl(r * 0.84, r * 0.84, 0.1, [px, hgt * 0.55, pz], p.red, { seg: 6 });
    k.cyl(r * 0.84, r * 0.86, 0.06, [px, hgt * 0.3, pz], tint(p.deck ?? stone, dz + s, seed), { seg: 6 });
    k.cyl(r * 0.55, r * 0.78, 0.2, [px, hgt + 0.1, pz], sand, { seg: 6 });
  }
  if (floor) {
    for (const s of [-1, 1]) {
      k.sphere(0.5, [s * (w / 2 - 0.35), 0.08, z + 0.3], tint(sand, s + 5, seed), { scale: [1.5, 0.3, 0.9], seg: 14, shade: 0.1 });
      for (let i = 0; i < 4; i++) {
        const r = 0.035 + 0.04 * rnd01(i + s * 11, seed);
        k.add(new THREE.DodecahedronGeometry(r, 0), [s * (w / 2 - 0.12 - 0.25 * rnd01(i + 20 + s, seed)), 0.1 + r * 0.5, z + 0.5 + 0.5 * rnd01(i + 30 + s, seed)], tint(stone, i + s * 3, seed, 0.12), { rot: [i, i * 2.1, 0] });
      }
    }
  }
}

// A chrome Art Deco gate over the booth: stepped pylons with gold bands, teal glass and lamp globes, a lintel with
// chevrons and a gold sunburst fan. lintel: false leaves the sky open (only the pylons stand).
function gate(k, p, { w, z, h = 2.3, fan = 0.46, lintel = true }) {
  const x0 = w / 2 - 0.12;
  for (const s of [-1, 1]) {
    const x = s * x0;
    k.box(0.2, 0.14, 0.2, [x, 0.17, z], p.trim, {});
    k.box(0.13, h - 0.24, 0.13, [x, 0.24 + (h - 0.24) / 2, z], p.white, { shade: 0.12 });
    for (let j = 0; j < 4; j++) k.box(0.15, 0.024, 0.15, [x, 0.6 + j * (h - 0.8) / 3, z], p.gold, {});
    k.box(0.024, h * 0.5, 0.006, [x, h * 0.55, z + 0.068], p.accent, { glow: true, ground: false });
    for (let j = 0; j < 3; j++) k.box(0.2 - j * 0.05, 0.07, 0.2 - j * 0.05, [x, h + 0.035 + j * 0.07, z], j % 2 ? p.gold : p.trim, {});
    k.cyl(0.012, 0.012, 0.08, [x, h + 0.25, z], p.gold, { seg: 6 });
    k.sphere(0.045, [x, h + 0.32, z], p.bulb, { glow: true, seg: 10 });
  }
  if (!lintel) return;
  k.box(2 * x0, 0.08, 0.1, [0, h, z], p.trim, {});
  k.box(2 * x0, 0.022, 0.11, [0, h - 0.045, z], p.gold, { ground: false });
  for (let i = 0; i < Math.floor(2 * x0 / 0.22) - 2; i++) for (const s of [-1, 1]) k.box(0.07, 0.014, 0.008, [-x0 + 0.33 + i * 0.22 + s * 0.024, h, z + 0.054], p.gold, { rot: [0, 0, s * 0.6], ground: false });
  const cy = h + 0.05;
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * (i + 0.5) / 13, len = i % 2 ? fan * 0.72 : fan;
    k.box(0.03, len, 0.018, [Math.cos(a) * (0.14 + len / 2), cy + Math.sin(a) * (0.14 + len / 2), z], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.15, 0.15, 0.035, [0, cy, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
  k.cyl(0.095, 0.095, 0.045, [0, cy, z + 0.004], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false, glow: true });
}

// a row of gold chevrons along x (on the front face of a stand, desk or rim)
function chevrons(k, p, x0, x1, y, z, size = 0.1, col = p.gold) {
  const n = Math.max(1, Math.floor((x1 - x0) / (size * 2.4)));
  for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / n; for (const s of [-1, 1]) k.box(size, size * 0.2, 0.008, [x + s * size * 0.34, y, z], col, { rot: [0, 0, s * 0.6], ground: false }); }
}

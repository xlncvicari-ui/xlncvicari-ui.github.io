// SNOWFLAKE CATCH: a round paddle of dark felt on a short bamboo handle hangs on a stand in front of you. Pick it up and
// the 32 s round starts: big, slow snowflakes drift down out of the sky in front of you, four shapes of them (six-point
// stars, hexagon plates, three-arm flakes and little needle columns). A glowing sign shows which shape to catch, and
// halfway through it changes. Hold the paddle out flat under the right flakes and let them settle on the felt; let the
// others fall past. Once a round a gold six-point flake comes down.
// Real-life trick (catching snowflakes to look at them, on dark cloth, the way snow photographers do): be still. A
// paddle swung at a flake pushes air ahead of it and blows the flake away, so get under it early and let it land,
// or rise into it gently. Hold the felt flat: a flake on a tipped paddle slides off. And to let a flake pass, turn the
// paddle on its edge or move it aside instead of swatting.
// Here: the flakes fall at 0.24 m/s with a slow sway (and on Breeze, a steady drift), on a fixed timetable for each
// layout (the same every turn). A flake that meets the felt sticks if the paddle is tipped less than 35 degrees and
// moving slower than 1 m/s; faster, and the air you push throws it aside; more tipped, and it slides off.
// Points: the round's right flakes share 99; a wrong flake takes back 0.6 of a right one. ACE: catch the gold
// six-point flake with no wrong catches in the whole round.
// Layouts: Still Air (flakes fall straight down with a gentle sway), Breeze (a steady breeze drifts them across from
// your left: catch them where they will be), Flurry (more flakes, and the wrong ones come down close beside the right
// ones: slip under one without the other).
import { THREE, V3, Q, clamp, rng } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { torii, bamboo, iceCrystal, pine, iceCliffs, stoneLantern, chime, tint, rand } from './europa-deco.js';

const STAND = 0.35;
const CZ = STAND - 0.58, HY = 1.02;                    // catch area centre (z), the height flakes are timed to (hand height)
const Y0 = 2.1, VF = 0.24, LEAD = (Y0 - HY) / VF;      // flakes appear this high and fall this fast: 4.5 s to hand height
const PD = 0.24, PR = 0.095;                           // paddle: grip to felt centre, felt radius
const TILT_OK = 35, PUFF_V = 1.0;                      // a flake sticks below this tilt (deg) and paddle speed (m/s)
const ROUND = 32, WRONG = 0.6, MELT = 1.4;
const KINDS = ['star', 'plate', 'three', 'column'];
const NAMES = { star: 'six-point stars', plate: 'hexagon plates', three: 'three-arm flakes', column: 'needle columns' };

// phases: [start time, target kind]. n: right flakes per phase, decoys per phase; pair: decoys come down beside a right one
const LAYOUTS = [
  { name: 'Still Air', seed: 11, phases: [[0, 'star'], [17, 'plate']], n: 6, decoys: 5, wind: 0, sway: 0.05 },
  { name: 'Breeze', seed: 23, phases: [[0, 'three'], [17, 'star']], n: 6, decoys: 5, wind: 0.11, sway: 0.04 },
  { name: 'Flurry', seed: 37, phases: [[0, 'plate'], [17, 'column']], n: 7, decoys: 7, wind: 0, sway: 0.04, pair: true },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: paddle placing error (m), hand speed (m/s), misreading a flake, noticing a wrong one about to land,
// rising too fast into a flake (a swat)
const BOT = { err: [0.07, 0.05, 0.02], speed: [0.55, 0.75, 0.9], misread: [0.25, 0.1, 0.045], avoid: [0.1, 0.6, 0.85], swat: [0.3, 0.12, 0.03] };

// A flat flake lying in its XZ plane.
function flakeGeo(kind, color, s = 1) {
  const parts = [], arm = (len, w, a, off = 0) => parts.push({ geom: new THREE.BoxGeometry(w, 0.003, len), color, pos: [Math.sin(a) * (off + len / 2), 0, Math.cos(a) * (off + len / 2)], rot: [0, a, 0] });
  if (kind === 'star') {
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3; arm(0.055, 0.006, a);
      for (const b of [-0.6, 0.6]) parts.push({ geom: new THREE.BoxGeometry(0.004, 0.003, 0.018), color, pos: [Math.sin(a) * 0.033 + Math.sin(a + b) * 0.009, 0, Math.cos(a) * 0.033 + Math.cos(a + b) * 0.009], rot: [0, a + b, 0] });
    }
    parts.push({ geom: new THREE.CylinderGeometry(0.01, 0.01, 0.004, 6), color });
  } else if (kind === 'plate') {
    parts.push({ geom: new THREE.CylinderGeometry(0.042, 0.042, 0.003, 6), color });
    parts.push({ geom: new THREE.TorusGeometry(0.028, 0.003, 3, 6), color: 0xffffff, rot: [Math.PI / 2, 0, Math.PI / 6], pos: [0, 0.002, 0] });
  } else if (kind === 'three') {
    for (let i = 0; i < 3; i++) { const a = i * 2 * Math.PI / 3; arm(0.05, 0.012, a); arm(0.014, 0.022, a, 0.036); }
    parts.push({ geom: new THREE.CylinderGeometry(0.014, 0.014, 0.004, 3), color });
  } else {
    parts.push({ geom: new THREE.CylinderGeometry(0.011, 0.011, 0.075, 6), color, rot: [Math.PI / 2, 0, 0] });
    for (const z of [-0.04, 0.04]) parts.push({ geom: new THREE.CylinderGeometry(0.016, 0.016, 0.005, 6), color, pos: [0, 0, z], rot: [Math.PI / 2, 0, 0] });
  }
  const g = merged(parts); g.scale(s, s, s); return g;
}

export default class SnowflakeCatch extends Booth {
  static info = {
    id: 'snowflake', name: 'Snowflake Catch', icon: 'snow',
    how: 'Hold the felt paddle flat under the flakes the sign shows. Let the others fall.', ace: 'The gold flake, with no wrong catches',
    tip: 'Be still: get under a flake early and let it land. Turn the paddle on its edge to let a wrong one pass.',
    items: 1, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.0,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const sand = p.sand ?? p.cream, stone = p.stone ?? p.metal, snow = p.snow ?? p.white;
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.root.updateMatrixWorld(true); this.inv = this.root.matrixWorld.clone().invert();
    // snowy sand under the catch area, stones, two lanterns, a bamboo stand for the paddle
    k.cyl(1.0, 1.03, 0.02, [0, 0.11, CZ], sand, { seg: 40, ground: false, shade: 0 });
    k.cyl(0.62, 0.62, 0.006, [0, 0.124, CZ], snow, { seg: 40, ground: false, shade: 0 });
    for (const [x, z, r] of [[0.7, CZ - 0.6, 0.09], [-0.75, CZ - 0.4, 0.07]]) k.sphere(r, [x, 0.12, z], stone, { scale: [1.2, 0.55, 1], seg: 12 });
    for (const x of [-0.8, 0.8]) {
      k.cyl(0.018, 0.022, 1.3, [x, 0.65, CZ - 0.2], p.wood, { seg: 8 });
      k.sphere(0.08, [x, 1.35, CZ - 0.2], p.bulb, { glow: true, seg: 12, scale: [1, 1.25, 1] });
    }
    k.cyl(0.014, 0.018, 0.86, [0, 0.55, STAND - 0.27], p.wood, { seg: 8 });
    k.box(0.06, 0.02, 0.04, [0, 0.97, STAND - 0.27], p.trim, {});
    // the sign: a dark board high in front with the target shape glowing large on it
    const sz = CZ - 0.85;
    k.box(0.5, 0.36, 0.03, [0, 1.95, sz], p.dark, {});
    k.box(0.54, 0.03, 0.05, [0, 2.15, sz], p.trim, {});
    k.cyl(0.015, 0.015, 1.8, [-0.27, 0.95, sz], p.wood, { seg: 6 });
    k.cyl(0.015, 0.015, 1.8, [0.27, 0.95, sz], p.wood, { seg: 6 });
    this.signShapes = {};
    for (const kind of KINDS) {
      const m = new THREE.Mesh(flakeGeo(kind, 0xffffff, 2.6), new THREE.MeshBasicMaterial({ color: p.cloth1 }));
      m.position.set(0, 1.95, sz + 0.02); m.rotation.x = Math.PI / 2; m.visible = false;
      this.root.add(m); this.signShapes[kind] = m;
    }
    // the flakes: one instanced mesh per shape, plus the gold one
    const mat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95 });
    this.inst = {};
    for (const kind of KINDS) { this.inst[kind] = new THREE.InstancedMesh(flakeGeo(kind, 0xffffff), mat(0xeef8ff), 16); }
    this.inst.gold = new THREE.InstancedMesh(flakeGeo('star', 0xffffff, 1.15), mat(p.gold), 1);
    for (const m of Object.values(this.inst)) { m.frustumCulled = false; m.count = 0; this.root.add(m); }
    // the timetable: right flakes spread through each phase, wrong ones between (or beside) them, the gold one once
    const r = rng(L.seed), flakes = [];
    const spot = () => [(r() - 0.5) * 0.62, CZ + (r() - 0.5) * 0.36];
    L.phases.forEach(([t0, kind], pi) => {
      const t1 = pi + 1 < L.phases.length ? L.phases[pi + 1][0] : ROUND - 1.5, a = Math.max(t0, 0) + (pi ? 1.2 : LEAD + 0.3);
      const others = KINDS.filter(x => x !== kind);
      for (let i = 0; i < L.n; i++) {
        const tA = a + (t1 - 1.0 - a) * (i + 0.5) / L.n, [x, z] = spot();
        flakes.push({ tA, x, z, kind, right: true });
        if (i < L.decoys) {
          const dk = others[Math.floor(r() * others.length)];
          if (L.pair) { const ang = r() * Math.PI * 2; flakes.push({ tA: tA + (r() - 0.5) * 0.5, x: x + Math.cos(ang) * 0.17, z: z + Math.sin(ang) * 0.15, kind: dk }); }
          else { const [x2, z2] = spot(); flakes.push({ tA: tA + (t1 - 1 - a) / L.n * 0.5, x: x2, z: z2, kind: dk }); }
        }
      }
    });
    // the gold one flutters more and comes down with a wrong flake close beside it
    // (the sky is clear of other flakes for a moment round it, so it is about the gold one and its neighbour)
    const GT = 24.5;
    for (let i = flakes.length - 1; i >= 0; i--) if (Math.abs(flakes[i].tA - GT) < 1.3) flakes.splice(i, 1);
    flakes.push({ tA: GT, x: 0.1, z: CZ - 0.05, kind: 'star', gold: true, flutter: 1.7 });
    flakes.push({ tA: GT + 0.3, x: 0.1 - 0.1, z: CZ - 0.02, kind: KINDS.find(k => k !== this.targetAt(GT) && k !== 'star') });
    flakes.sort((a, b) => a.tA - b.tA);
    flakes.forEach((f, i) => { f.i = i; f.ph = r() * 6.28; f.spin = (r() - 0.5) * 0.8; f.right = !!f.gold || f.kind === this.targetAt(f.tA); });
    this.flakes = flakes;
    this.nRight = flakes.filter(f => f.right).length;
    this.t0 = -1;
    this.decor(sz);
    this.onStep(dt => this._step(dt));
  }

  // ---- round six: a snowy hillside garden (looked at, never played on: nothing here has a collider)
  decor(sz) {
    const k = this.kit, p = this.pal, r = rand(9090);
    // the sign hangs from the tie beam of a timber gate (no plaque or rope: the sign is the plaque)
    torii(k, p, { z: sz - 0.07, w: 2.1, h: 2.35, post: 0.055, plaque: false, rope: false });
    for (const s of [-1, 1]) k.cyl(0.004, 0.004, 0.12, [s * 0.2, 2.24 - 0.33, sz], p.dark, { seg: 4, ground: false });
    // the sign gets a snow cap and two glowing corner studs
    k.box(0.5, 0.025, 0.06, [0, 2.18, sz], p.snow, { ground: false, shade: 0 });
    for (const s of [-1, 1]) k.sphere(0.014, [s * 0.22, 1.79, sz + 0.02], p.bulb2, { glow: true, seg: 6, ground: false });
    // a great snowflake of ice standing on the hill behind, softly lit from inside
    const fx = 0, fy = 1.25, fz = -2.35;
    k.cyl(0.05, 0.07, 0.75, [fx, 0.45, fz], tint(p.stone, 0.95), { seg: 6 });
    k.cyl(0.11, 0.11, 0.05, [fx, fy, fz], p.glass, { rot: [Math.PI / 2, 0, 0], seg: 6, glow: true, ground: false });
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      k.box(0.05, 0.5, 0.03, [fx + sa * 0.3, fy + ca * 0.3, fz], tint(p.ice, 1.02), { rot: [0, 0, -a], ground: false, shade: 0 });
      for (const [d, l] of [[0.24, 0.16], [0.4, 0.11]]) for (const sd of [-1, 1]) {
        const b = a + sd * 0.8;
        k.box(0.026, l, 0.025, [fx + sa * d + Math.sin(b) * l / 2, fy + ca * d + Math.cos(b) * l / 2, fz], p.glass, { rot: [0, 0, -b], ground: false, shade: 0 });
      }
      k.cone(0.03, 0.06, [fx + sa * 0.57, fy + ca * 0.57, fz], p.glass, { rot: [0, 0, -a], seg: 6, ground: false, glow: i % 2 === 0 });
    }
    // snowdrifts on the hill, snow-laden pines, stone lanterns capped with snow, ice cliffs behind
    for (let i = 0; i < 7; i++) { const x = -1.15 + i * 0.38 + (r() - 0.5) * 0.1, z = -1.75 - r() * 0.6, s = 0.2 + r() * 0.12; k.sphere(s, [x, 0.1, z], tint(p.snow, 0.97 + r() * 0.03), { seg: 10, scale: [1.6, 0.45, 1.2], shade: 0.06 }); }
    pine(k, p, -0.95, -2.05, 1.9, 21);
    pine(k, p, 0.95, -2.15, 1.7, 22);
    pine(k, p, 0.55, -2.6, 1.4, 23);
    for (const s of [-1, 1]) { stoneLantern(k, p, s * 0.55, -1.7, 0.9); k.sphere(0.17, [s * 0.55, 0.1 + 0.69 * 0.9 + 0.02, -1.7], p.snow, { seg: 8, scale: [1, 0.25, 1], ground: false, shade: 0 }); }
    iceCliffs(k, p, { x0: -1.3, x1: 1.3, z: -2.75, h: 2.4, seed: 53, depth: 0.5 });
    iceCrystal(k, p, -0.45, 0.1, -2.55, 0.5, 91);
    bamboo(k, p, 1.08, -1.05, 3, 1.5, 17);
  }

  // ------------------------------------------------------------------ the paddle (a tool)
  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.012, 0.014, 0.2, 8), color: p.wood, pos: [0, 0, -0.04], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.016, 0.016, 0.09, 10), color: p.trim, pos: [0, 0, 0.01], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(PR, PR, 0.01, 32), color: p.dark, pos: [0, -0.002, -PD] },
      { geom: new THREE.TorusGeometry(PR, 0.006, 6, 32), color: p.cloth1, pos: [0, 0, -PD], rot: [Math.PI / 2, 0, 0] },
      // round six: bamboo nodes on the handle, a stitched ring and a little snowflake mark on the felt, a cord loop
      ...[-0.07, -0.12].map(z => ({ geom: new THREE.CylinderGeometry(0.0145, 0.0145, 0.006, 8), color: new THREE.Color(p.wood).multiplyScalar(0.8).getHex(), pos: [0, 0, z], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.TorusGeometry(PR * 0.82, 0.0015, 3, 32), color: p.cloth2, pos: [0, 0.0035, -PD], rot: [Math.PI / 2, 0, 0] },
      ...[0, 1, 2].map(i => ({ geom: new THREE.BoxGeometry(0.004, 0.001, 0.05), color: p.cloth1, pos: [0, 0.0036, -PD], rot: [0, i * Math.PI / 3, 0] })),
      { geom: new THREE.CylinderGeometry(0.0225, 0.0225, 0.012, 10), color: p.cloth1, pos: [0, 0, -0.14], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.014, 0.0025, 4, 10), color: p.cloth1, pos: [0, 0, 0.07] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, STAND - 0.27], [
      { type: 'capsule', r: 0.013, hh: 0.1, pos: new V3(0, 0, -0.04), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) },
      { type: 'cyl', r: PR, hh: 0.005, pos: new V3(0, -0.002, -PD) },
    ], { mat: 'felt', mass: 0.2 });
    this.tool = this.item(t, { kind: 'paddle', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.06 });
    return this.tool;
  }
  _buildTray() { return new THREE.Group(); }    // the paddle hangs on its own bamboo stand
  slotPos() { return this.kit.toWorld([0, 1.0 + (this.fitY || 0) * 0.3, STAND - 0.27]); }
  restQuat() { return this.kit.quatWorld([Math.PI / 2 - 0.15, 0, 0]); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.phase = -1;
    this.raw = 0; this.awarded = 0; this.right = 0; this.wrong = 0; this.gold = false; this.lastSay = -9;
    for (const f of this.flakes) { f.state = 'wait'; f.dx = 0; f.dz = 0; f.vx = 0; f.vy = 0; f.vz = 0; f.on = null; f.melt = 0; f.p = new V3(); f.started = false; }
    this.padPrev = null; this.padV = new V3();
    this._sign(this.L.phases[0][1]);
    this._draw();
    this.detail = '';
  }
  get rt() { return this.t0 < 0 ? -1 : this.game.phys.time - this.t0; }
  targetAt(t) { let k = this.L.phases[0][1]; for (const [s, kind] of this.L.phases) if (t >= s) k = kind; return k; }
  _sign(kind) { for (const k in this.signShapes) this.signShapes[k].visible = k === kind; }
  // where a free-falling flake is at round time t (booth-local)
  flakeAt(f, t, out = new V3()) {
    const L = this.L, u = t - f.tA;
    const sw = L.sway * (f.flutter || 1);
    return out.set(f.x + L.wind * u + sw * Math.sin(0.9 * t + f.ph) + f.dx, HY - VF * u, f.z + 0.7 * sw * Math.sin(0.7 * t + 2 * f.ph) + f.dz);
  }
  _pad() {
    const b = this.tool.body, t = b.translation(), r = b.rotation(), q = this.invQ.clone().multiply(new Q(r.x, r.y, r.z, r.w));
    return { c: new V3(0, 0, -PD).applyQuaternion(q).add(new V3(t.x, t.y, t.z).applyMatrix4(this.inv)), n: new V3(0, 1, 0).applyQuaternion(q), q };
  }

  // ------------------------------------------------------------------ 120 Hz: flakes fall, land, puff away, melt
  _step(dt) {
    if (!this.padV || !this.flakes) return;   // in a fair the step runs before the first turn's setup
    const rt = this.rt;
    const held = this.tool.state === 'held', pad = held ? this._pad() : null;
    if (pad) {
      if (this.padPrev) this.padV.lerp(pad.c.clone().sub(this.padPrev.c).multiplyScalar(1 / dt), clamp(dt / 0.05, 0, 1));
      pad.speed = this.padV.length();
    } else this.padV.set(0, 0, 0);
    if (rt < 0) { this.padPrev = pad; return; }
    for (const f of this.flakes) {
      if (f.state === 'gone' || f.state === 'wait' && rt < f.tA - LEAD) continue;
      if (f.state === 'wait') f.state = 'fall';
      if (f.state === 'on') {                               // resting on the felt: ride along, melt
        f.melt += dt;
        if (pad) f.p.copy(f.on.clone().applyQuaternion(pad.q).add(pad.c));
        if (f.melt > MELT || !pad) f.state = 'gone';
        continue;
      }
      if (f.state === 'puff') {                             // thrown aside or sliding off: falls and fades
        f.vy -= 1.2 * dt; f.vx *= 1 - 2 * dt; f.vz *= 1 - 2 * dt; f.vy = Math.max(f.vy, -0.6);
        f.p.x += f.vx * dt; f.p.y += f.vy * dt; f.p.z += f.vz * dt; f.melt += dt;
        if (f.p.y < 0.13 || f.melt > 2.5) f.state = 'gone';
        continue;
      }
      const prev = f.p.clone(), cur = this.flakeAt(f, rt);
      f.p.copy(cur);
      if (cur.y < 0.13) { f.state = 'gone'; continue; }
      if (!f.started) { f.started = true; continue; }
      if (!pad || !this.padPrev) continue;
      // did it meet the felt this step? (relative to the moving paddle)
      const s0 = prev.clone().sub(this.padPrev.c).dot(this.padPrev.n), s1 = cur.clone().sub(pad.c).dot(pad.n);
      if (!(s0 > 0 && s1 <= 0.004)) continue;
      const rel = cur.clone().sub(pad.c), radial = rel.clone().addScaledVector(pad.n, -rel.dot(pad.n)).length();
      if (radial > PR - 0.006 || Math.abs(s1) > 0.05) continue;
      this._meet(f, pad, rel);
    }
    this.padPrev = pad;
  }
  _meet(f, pad, rel) {
    const tilt = pad.n.angleTo(new V3(0, 1, 0)) * 180 / Math.PI, at = this.kit.toWorld(f.p), now = this.game.phys.time;
    if (pad.speed > PUFF_V || tilt > TILT_OK) {
      const away = rel.clone().addScaledVector(pad.n, -rel.dot(pad.n)); if (away.lengthSq() < 1e-6) away.set(1, 0, 0);
      away.normalize();
      const k = pad.speed > PUFF_V ? 0.5 + 0.4 * pad.speed : 0.35;
      f.state = 'puff'; f.melt = 0; f.vx = away.x * k + this.padV.x * 0.5; f.vz = away.z * k + this.padV.z * 0.5; f.vy = Math.max(0.1, this.padV.y * 0.6);
      if (now - this.lastSay > 1.5 && this.state === 'play' && !this.ended && (f.right || pad.speed > PUFF_V)) { this.lastSay = now; this.game.fx?.say?.(pad.speed > PUFF_V ? 'Too fast! The air blew it away.' : 'Hold it flat!', at.clone().add(new V3(0, 0.15, 0))); }
      this.log.push({ ev: 'puff', i: f.i, speed: +pad.speed.toFixed(2), tilt: +tilt.toFixed(0), t: this.turnTime });
      return;
    }
    f.state = 'on'; f.melt = 0;
    f.on = rel.clone().addScaledVector(pad.n, -rel.dot(pad.n) - 0.007).applyQuaternion(pad.q.clone().invert());
    if (this.state !== 'play' || this.ended) return;
    const right = !!f.gold || f.kind === this.targetAt(this.rt);
    const hand = this.tool.hand;
    if (right) {
      this.right++; this.raw += 1;
      if (f.gold) { this.gold = true; this.game.audio?.play('bell', { pos: at, strength: 0.6 }); this.game.fx?.burst?.('sparkle', at, this.pal.gold, 0.8); }
      else this.game.audio?.play('ding', { pos: at, strength: 0.35 });
      hand?.pulse(f.gold ? 0.6 : 0.3, f.gold ? 70 : 30);
      const total = Math.min(99, Math.round(99 * this.raw / this.nRight));
      if (total > this.awarded) { this.award(total - this.awarded, f.gold ? 'gold flake!' : '', at.clone().add(new V3(0, 0.12, 0))); this.awarded = total; }
    } else {
      this.wrong++; this.raw = Math.max(0, this.raw - WRONG);
      const total = Math.min(99, Math.round(99 * this.raw / this.nRight));
      this.points = total; this.awarded = total;
      this.game.audio?.play('nope', { pos: at, strength: 0.4 });
      hand?.pulse(0.25, 25); this.later(0.12, () => hand?.pulse(0.25, 25));
      this.game.fx?.say?.(`Not that one: ${NAMES[this.targetAt(this.rt)]}!`, at.clone().add(new V3(0, 0.15, 0)));
      this.signUpdate();
    }
    this.log.push({ ev: right ? 'catch' : 'wrong', i: f.i, kind: f.kind, gold: !!f.gold, t: this.turnTime });
    this.detail = `${this.right} caught${this.wrong ? `, ${this.wrong} wrong` : ''}${this.gold ? ', gold flake' : ''}`;
  }

  // ------------------------------------------------------------------ per frame: the round clock, the sign, drawing
  tick() {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.15) this.toTray(tool);
    if (this.state === 'play' && this.t0 < 0 && tool.state === 'held') { this.t0 = this.game.phys.time; this.game.audio?.play('bell', { pos: this.kit.toWorld([0, 1.95, CZ - 0.85]), strength: 0.4 }); }
    const rt = this.rt;
    if (this.state === 'play' && rt >= 0) {
      let ph = 0; this.L.phases.forEach(([s], i) => { if (rt >= s) ph = i; });
      if (ph !== this.phase) {
        this.phase = ph; const kind = this.L.phases[ph][1]; this._sign(kind);
        if (ph > 0) { this.game.audio?.play('bell', { pos: this.kit.toWorld([0, 1.95, CZ - 0.85]), strength: 0.5 }); this.game.fx?.say?.(`Now catch ${NAMES[kind]}`, this.kit.toWorld([0, 1.65, CZ - 0.8])); }
      }
      if (!this.ended && rt >= ROUND) {
        this.ended = true;
        const at = this.kit.toWorld([0, 1.6, CZ]);
        if (this.gold && !this.wrong) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); }
        else this.game.fx?.say?.(`${this.right} flakes caught`, at);
        this.later(0.8, () => this.clear());
      }
    }
    this._draw();
  }
  idleTick() { this._draw(); }
  _draw() {
    const n = {}, m4 = new THREE.Matrix4(), one = new V3(1, 1, 1), t = this.game.phys.time;
    for (const k in this.inst) n[k] = 0;
    if (this.state === 'play' && this.rt >= 0) for (const f of this.flakes) {
      if (f.state === 'wait' || f.state === 'gone') continue;
      const key = f.gold ? 'gold' : f.kind, m = this.inst[key];
      if (n[key] >= m.instanceMatrix.count) continue;
      const fade = f.state === 'on' ? 1 - clamp((f.melt - MELT + 0.5) / 0.5, 0, 1) : f.state === 'puff' ? 1 - clamp(f.melt / 2.5, 0, 1) : 1;
      const q = new Q().setFromEuler(new THREE.Euler(0.25 * Math.sin(t * 1.3 + f.ph), f.spin * t + f.ph, 0.25 * Math.sin(t * 1.1 + 2 * f.ph)));
      m.setMatrixAt(n[key]++, m4.compose(f.p, f.state === 'on' ? new Q() : q, one.clone().multiplyScalar(Math.max(0.05, fade))));
    }
    for (const k in this.inst) { this.inst[k].count = n[k]; this.inst[k].instanceMatrix.needsUpdate = true; }
  }

  afterThrow(item) { this.toTray(item); }
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return this.flakes.filter(f => f.state === 'fall').map(f => this.kit.toWorld(f.p)); }

  // ------------------------------------------------------------------ a scripted catcher
  // Picks up the paddle (the round starts) and holds it low and flat. For each flake it reads as right, it moves under
  // where the flake will be (skill-sized error) and rises gently into it as it reaches hand height. When a wrong flake
  // is about to land on the felt, a watchful player turns the paddle on its edge until it has passed.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right';
    const g = gaussOf(rnd), P = {}; for (const k in BOT) P[k] = bySkill(skill, BOT[k]);
    for (const k of ['misread', 'avoid', 'swat']) P[k] = clamp(P[k], 0, 1);
    // what this player thinks of each flake (fixed for the turn), and how it will go for it
    const plan = this.flakes.map(f => {
      const right = f.right;
      return { f, go: rnd() < P.misread ? !right : right, ex: P.err * g(), ez: P.err * g(), avoid: rnd() < P.avoid, swat: rnd() < P.swat };
    });
    const low = HY - 0.17;
    await d.grab(side, this.tool, this.kit.toWorld([0.05, low, CZ + 0.1]).add(new V3(0, 0, PD).applyQuaternion(this.rootQ)));
    const c = new V3(0, low, CZ + 0.05);
    let roll = 0;
    await d.custom(side, (h, t, dt) => {
      if (!alive()) return true;
      const rt = this.rt;
      if (rt < 0) return false;
      const next = plan.find(pl => pl.go && pl.f.state === 'fall' && pl.f.tA > rt - 0.15);
      const want = new V3(0, low, CZ + 0.05);
      let rise = 1.4;
      if (next) {
        const at = this.flakeAt(next.f, next.f.tA);
        want.set(at.x + next.ex, low, at.z + next.ez);
        const lead = next.f.tA - rt;
        if (lead < 0.3) { const sp = next.swat ? 1.5 : 0.6; want.y = HY - sp * lead; rise = next.swat ? 3 : 1.4; }
      }
      // a wrong flake about to land on the felt: turn the paddle on its edge (if this player notices it)
      const pad = this.tool.state === 'held' ? this._pad() : null;
      let edge = false;
      if (pad) for (const pl of plan) {
        if (pl.go || !pl.avoid || pl.f.state !== 'fall') continue;
        const fp = pl.f.p, dh = fp.y - pad.c.y, rr = Math.hypot(fp.x - pad.c.x, fp.z - pad.c.z);
        if (dh > -0.02 && dh < 0.14 && rr < PR + 0.05) edge = true;
      }
      roll += clamp((edge ? 1.1 : 0) - roll, -6 * dt, 6 * dt);
      const dv = want.clone().sub(c), dxz = Math.hypot(dv.x, dv.z), step = P.speed * dt;
      if (dxz > step) { c.x += dv.x / dxz * step; c.z += dv.z / dxz * step; } else { c.x = want.x; c.z = want.z; }
      c.y += clamp(dv.y, -rise * dt, rise * dt);
      const q = this.rootQ.clone().multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), roll));
      h.quat.copy(q);
      h.pos.copy(this.kit.toWorld(c)).sub(new V3(0, 0, -PD).applyQuaternion(q));
      h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return false;
    });
  }
}

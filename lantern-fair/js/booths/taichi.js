// TAI CHI FLOW: a soft lantern-spirit stands on a round stone in the raked sand, facing you like a teacher in a mirror.
// Two glowing spheres hang in front of your chest, one for each hand. Raise both hands into them and hold still: the
// guide breathes in, then begins a slow flowing form, and the spheres glide along the paths its hands take. Keep each
// hand inside its sphere for the whole form (about half a minute). No throwing, no buttons: just your hands.
// Real-life trick (tai chi, and any guided movement): move from the middle of the body, slow and even, and watch the
// guide's hands, not your own. Trying to catch up in jerks pulls you out of the path; a steady, slightly early hand stays in.
// Here: each sphere has a soft edge (a hand just outside gets part credit) and a faint trail of dots shows where it goes
// next. Every turn of a layout is the same form at the same pace, so a family compares fairly.
// Points: time inside (both hands) times flow (how evenly your hand moves with the sphere), out of 99, scored at the
// end of every breath cycle. ACE: the whole form with both hands inside their spheres 95% of the time or more.
// Layouts: Cloud Hands (hands circle across the chest in turn, one high while the other is low), Rolling Wave (both hands
// rise and push out, sink and draw back, and the wave drifts side to side), Open the Gate (hands part from the middle,
// open wide, sweep low and gather back in).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { bamboo, iceCrystal, pine, iceCliffs, steamPool, paperLantern, tint, rand } from './europa-deco.js';

const STAND = 0.35;
const R = 0.075, SOFT = 1.8;          // sphere radius; part credit out to SOFT * R
const LEAD = 2.0, START_HOLD = 0.8;   // breathe in before it moves; hands held in the start spheres this long
const GZ = STAND - 1.75;              // the guide stands here, facing you
const DOTS = 7;                       // trail dots per hand
const PATHS = {
  // u: phase in the cycle (0..1), k: cycle index. Returns [left, right] as [x, y above chest, depth in front of you].
  cloud: (u) => { const a = 2 * Math.PI * u, s = Math.sin(a), c = Math.cos(a);
    return [[-0.13 + 0.17 * s, 0.02 + 0.13 * c, 0.36 + 0.03 * c], [0.13 + 0.17 * s, 0.02 - 0.13 * c, 0.36 - 0.03 * c]]; },
  wave: (u, w) => { const a = 2 * Math.PI * u, drift = 0.1 * Math.sin(Math.PI * w), y = -0.02 + 0.135 * Math.sin(a), d = 0.35 - 0.125 * Math.cos(a);
    return [[-0.17 + drift, y, d], [0.17 + drift, y, d]]; },
  gate: (u) => { const a = 2 * Math.PI * u, x = 0.06 + 0.19 * (1 - Math.cos(a)), y = 0.03 + 0.1 * Math.sin(a), d = 0.38 - 0.06 * (1 - Math.cos(a)) / 2;
    return [[-x, y, d], [x, y, d]]; },
};
const LAYOUTS = [
  { name: 'Cloud Hands', path: 'cloud', cycle: 6.8, cycles: 4 },
  { name: 'Rolling Wave', path: 'wave', cycle: 5.9, cycles: 4 },
  { name: 'Open the Gate', path: 'gate', cycle: 6.8, cycles: 4 },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted movers: how far behind the guide they follow (s), a slow drift (m), a quicker tremor (m), a steady offset (m),
// how often they look away for a moment (per cycle) and how far they drift then (m)
const BOT = { lag: [0.6, 0.36, 0.24], drift: [0.05, 0.034, 0.024], tremor: [0.012, 0.006, 0.0025], bias: [0.045, 0.034, 0.024], lapse: [0.9, 0.35, 0.2], lapseD: [0.13, 0.1, 0.08] };

export default class TaiChi extends Booth {
  static info = {
    id: 'taichi', name: 'Tai Chi Flow', icon: 'lantern',
    how: 'Raise both hands into the glowing spheres, then follow the guide: keep each hand in its sphere.', ace: 'The whole form with both hands inside 95% of the time',
    tip: 'Move slow and even, and watch the guide. A steady hand stays in.',
    items: 1, shell: { w: 2.6, d: 2.6, walls: false, back: false, counter: false }, wrap: 1.6,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  // You play with bare hands: no items, no tray (the base makes one item; it is thrown away here).
  init() { super.init(); for (const it of this.items) it.dispose?.(); this.items.length = 0; return this; }
  makeItem() { return { rest() { }, dispose() { } }; }
  _buildTray() { return new THREE.Group(); }

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.path = PATHS[L.path];
    this.N = L.cycle * L.cycles;          // moving time at full pace
    this.D = this.N + 2;                  // with a gentle start and finish
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    const sand = p.sand ?? p.cream, stone = p.stone ?? p.metal, dark = c => new THREE.Color(c).multiplyScalar(0.9).getHex();

    // ---- the garden: a disc of raked sand, rings round the guide's stone, a woven mat where you stand
    k.cyl(1.3, 1.33, 0.03, [0, 0.115, STAND - 0.8], sand, { seg: 44, ground: false });
    for (const r of [0.42, 0.52, 0.62, 0.72]) k.torus(r, 0.005, [0, 0.131, GZ], dark(sand), { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 3, ground: false });
    k.box(0.9, 0.02, 0.7, [0, 0.135, STAND], p.cream, { ground: false });
    for (let i = 0; i < 6; i++) k.box(0.88, 0.004, 0.006, [0, 0.147, STAND - 0.3 + i * 0.12], p.wood, { ground: false, shade: 0 });
    k.cyl(0.34, 0.38, 0.12, [0, 0.17, GZ], stone, { seg: 20 });
    // a low bamboo fence in an arc behind the guide, two stone lanterns, a pine-ish shrub of three soft pads
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10 - 0.5) * 2.2, x = Math.sin(a) * 1.25, z = GZ - Math.cos(a) * 0.55;
      k.cyl(0.02, 0.022, 0.55, [x, 0.4, z], p.wood, { seg: 7 });
      if (i < 10) { const a2 = ((i + 1) / 10 - 0.5) * 2.2, x2 = Math.sin(a2) * 1.25, z2 = GZ - Math.cos(a2) * 0.55;
        for (const y of [0.32, 0.56]) k.box(Math.hypot(x2 - x, z2 - z), 0.014, 0.014, [(x + x2) / 2, y, (z + z2) / 2], dark(p.wood), { rot: [0, -Math.atan2(z2 - z, x2 - x), 0] }); }
    }
    for (const s of [-1, 1]) {
      const x = s * 0.95, z = GZ + 0.35;
      k.box(0.2, 0.05, 0.2, [x, 0.15, z], stone, {});
      k.cyl(0.04, 0.05, 0.35, [x, 0.35, z], stone, { seg: 8 });
      k.box(0.22, 0.14, 0.22, [x, 0.6, z], stone, {});
      k.box(0.14, 0.08, 0.14, [x, 0.6, z], p.bulb, { glow: true });
      k.cone(0.2, 0.12, [x, 0.73, z], stone, { seg: 4, rot: [0, Math.PI / 4, 0] });
    }
    for (const [x, y, s] of [[1.05, 0.55, 0.2], [1.15, 0.8, 0.15], [0.95, 0.95, 0.12]]) k.sphere(s, [x, y, GZ - 0.25], p.green, { seg: 12, scale: [1.3, 0.45, 1] });
    k.cyl(0.03, 0.05, 0.9, [1.05, 0.55, GZ - 0.25], p.wood, { seg: 7 });

    // ---- the guide: a paper-lantern body, a round lantern head with a little cap, two floating sleeve-hands
    const body = merged([
      { geom: new THREE.LatheGeometry([[0.0, 0], [0.12, 0.02], [0.17, 0.2], [0.16, 0.42], [0.1, 0.55], [0.05, 0.58]].map(([r, y]) => new THREE.Vector2(r, y)), 18), color: p.cream },
      ...[0.12, 0.24, 0.36, 0.48].map(y => ({ geom: new THREE.TorusGeometry(0.168 - Math.abs(y - 0.25) * 0.18, 0.006, 4, 24), color: p.wood, pos: [0, y, 0], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.SphereGeometry(0.11, 16, 12), color: p.cream, pos: [0, 0.7, 0] },
      { geom: new THREE.CylinderGeometry(0.05, 0.07, 0.03, 12), color: p.trim, pos: [0, 0.81, 0] },
      { geom: new THREE.SphereGeometry(0.016, 8, 6), color: p.dark, pos: [-0.04, 0.72, 0.1] },
      { geom: new THREE.SphereGeometry(0.016, 8, 6), color: p.dark, pos: [0.04, 0.72, 0.1] },
      // round six: a teal sash round the middle with a knot, a collar, a little knot on top of the cap
      { geom: new THREE.TorusGeometry(0.168, 0.012, 5, 24), color: p.trim, pos: [0, 0.3, 0], rot: [Math.PI / 2 - 0.18, 0, 0] },
      { geom: new THREE.SphereGeometry(0.025, 8, 6), color: p.trim, pos: [0.06, 0.29, 0.155] },
      { geom: new THREE.TorusGeometry(0.06, 0.01, 4, 16), color: p.cloth1, pos: [0, 0.585, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.003, 0.003, 0.06, 4), color: p.cloth1, pos: [0, 0.855, 0] },
      { geom: new THREE.ConeGeometry(0.012, 0.035, 6), color: p.cloth1, pos: [0, 0.9, 0] },
    ]);
    this.guideMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(p.bulb), emissiveIntensity: 0.35 });
    this.guide = new THREE.Mesh(body, this.guideMat);
    this.guide.position.set(0, 0.23, GZ);
    this.root.add(this.guide);
    this.gHands = [0, 1].map(() => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), new THREE.MeshBasicMaterial({ color: p.bulb2 }));
      this.root.add(m); return m;
    });
    // ---- your two spheres (soft glass, a bright heart) and the trail of dots ahead of them
    const cols = [new THREE.Color(p.cloth1), new THREE.Color(p.bulb)];
    this.spheres = cols.map(c => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 16), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.22, depthWrite: false }));
      const heart = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      m.add(heart); m.renderOrder = 2; this.root.add(m);
      return { m, c, heart, inside: false };
    });
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.008, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }), DOTS * 2);
    this.dots.frustumCulled = false;
    this.root.add(this.dots);
    this.decor();
    this.t = 0;
    this._reset();
  }

  // ---- round six: a moon gate and a pagoda behind the guide (looked at, never played on: nothing here has a collider)
  decor() {
    const k = this.kit, p = this.pal, r = rand(6161);
    // a white garden wall with a round moon gate, framing the guide; dark tiles along its top
    const wz = GZ - 0.75, gy = 1.0, GR = 0.82, wh = 1.95;
    for (const s of [-1, 1]) {
      k.box(0.42, wh, 0.14, [s * (GR + 0.21), wh / 2 + 0.1, wz], p.wall, { shade: 0.1 });
      k.box(0.44, 0.07, 0.2, [s * (GR + 0.21), wh + 0.13, wz], p.dark, { ground: false });
    }
    k.box(2 * GR + 0.06, wh + 0.1 - (gy + GR), 0.14, [0, (wh + 0.1 + gy + GR) / 2, wz], p.wall, { ground: false, shade: 0.05 });
    k.box(2 * GR + 0.9, 0.07, 0.22, [0, wh + 0.13, wz], p.dark, { ground: false });
    for (let i = 0; i < 14; i++) k.cyl(0.025, 0.025, 0.2, [-GR - 0.42 + i * (2 * GR + 0.84) / 13, wh + 0.19, wz], tint(p.dark, 1.2), { rot: [Math.PI / 2, 0, 0], seg: 6, ground: false });
    k.torus(GR, 0.07, [0, gy, wz], tint(p.stone, 1.05), { seg: 40, tseg: 6, ground: false });
    k.torus(GR + 0.075, 0.012, [0, gy, wz + 0.06], p.trim, { seg: 40, tseg: 3, ground: false });
    // fill the wall's corners round the ring
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(0.36, 0.36, 0.13, [s * (GR - 0.08), gy + t * (GR - 0.08), wz - 0.005], p.wall, { rot: [0, 0, s * t * Math.PI / 4], ground: false, shade: 0.05 });
    // through the gate: a three-tier pagoda with lit windows, a steaming pool, pines, ice cliffs far behind
    const px = 0.35, pz = GZ - 1.75;
    k.box(0.8, 0.16, 0.8, [px, 0.18, pz], tint(p.stone, 0.95), {});
    let y = 0.26;
    for (let t = 0; t < 3; t++) {
      const w = 0.56 - t * 0.12, h = 0.4 - t * 0.06;
      k.box(w, h, w, [px, y + h / 2, pz], p.cream, { shade: 0.1 });
      k.box(w * 0.5, h * 0.5, 0.01, [px, y + h * 0.55, pz + w / 2 + 0.003], p.bulb2, { glow: true, ground: false });
      y += h;
      k.cone(w * 0.95 + 0.12, 0.2, [px, y + 0.08, pz], tint(p.dark, 1.1 + t * 0.05), { seg: 4, rot: [0, Math.PI / 4, 0], ground: false });
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.sphere(0.018, [px + a * (w / 2 + 0.11), y - 0.02, pz + b * (w / 2 + 0.11)], p.bulb, { seg: 6, glow: true, ground: false });
      y += 0.06;
    }
    k.cyl(0.012, 0.016, 0.45, [px, y + 0.25, pz], p.metal, { seg: 6, ground: false });
    for (let i = 0; i < 5; i++) k.torus(0.04 - i * 0.004, 0.008, [px, y + 0.1 + i * 0.065, pz], p.metal, { rot: [Math.PI / 2, 0, 0], seg: 12, tseg: 3, ground: false });
    steamPool(k, p, -0.55, GZ - 1.3, 0.3, 7);
    pine(k, p, -1.05, GZ - 1.55, 1.9, 61);
    pine(k, p, 1.1, GZ - 1.2, 1.6, 62);
    iceCliffs(k, p, { x0: -1.35, x1: 1.35, z: GZ - 2.25, h: 2.6, seed: 91, depth: 0.5 });
    iceCrystal(k, p, -0.2, 0.1, GZ - 2.0, 0.55, 131, true);
    bamboo(k, p, -1.15, GZ - 0.85, 4, 1.8, 29);
    // paper lanterns hung from the wall either side of the gate
    for (const s of [-1, 1]) { k.box(0.02, 0.02, 0.18, [s * (GR + 0.3), 1.75, wz + 0.15], p.dark, { ground: false }); k.cyl(0.003, 0.003, 0.1, [s * (GR + 0.3), 1.69, wz + 0.23], p.dark, { seg: 4, ground: false }); paperLantern(k, p, s * (GR + 0.3), 1.5, wz + 0.23, 0.85); }
  }

  // ------------------------------------------------------------------ the form
  chest() { return new V3(0, 1.22 + (this.fitY || 0), STAND); }
  // warped time: eases in over the first 2 s and out over the last 2 s, so the spheres never jump
  warp(t) { const D = this.D, N = this.N; return t <= 0 ? 0 : t < 2 ? t * t / 4 : t <= D - 2 ? t - 1 : t < D ? N - (D - t) * (D - t) / 4 : N; }
  // both target points (booth-local) at form time t
  at(t, out = [new V3(), new V3()]) {
    const w = this.warp(t), cyc = this.L.cycle, P = this.path((w / cyc) % 1, w / cyc), c = this.chest();
    for (let i = 0; i < 2; i++) out[i].set(c.x + P[i][0], c.y + P[i][1], c.z - P[i][2]);
    return out;
  }
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this._reset();
    this.detail = '';
  }
  _reset() {
    this.phase = 'wait'; this.ft = -LEAD; this.hold = 0; this.ended = false;
    this.samples = 0; this.inSum = 0; this.strict = 0; this.flowSum = 0; this.cycleDone = 0; this.awarded = 0;
    this.prev = [null, null]; this.vel = [new V3(), new V3()];
    this._draw(0);
  }
  _score() {
    if (!this.samples) return 0;
    const inside = this.inSum / this.samples, flow = this.flowSum / this.samples;
    return Math.min(99, Math.round(99 * Math.pow(inside, 1.8) * (0.7 + 0.3 * flow)));
  }

  tick(dt) {
    this.t += dt;
    const hands = this.game.input.hands, tg = this.at(Math.max(0, this.ft));
    const tg2 = this.at(Math.max(0, this.ft + dt));
    const play = this.state === 'play' && !this.ended;
    for (let i = 0; i < 2; i++) {
      const h = hands[i], s = this.spheres[i];
      if (!h.connected) { this.prev[i] = null; s.inside = false; continue; }
      const p = h.holdPoint().applyMatrix4(this.inv);
      if (this.prev[i]) this.vel[i].lerp(p.clone().sub(this.prev[i]).multiplyScalar(1 / Math.max(dt, 1e-3)), clamp(dt / 0.12, 0, 1));
      this.prev[i] = p;
      const d = p.distanceTo(tg[i]), inside = d < R;
      if (play && inside !== s.inside && this.phase === 'flow') h.pulse(inside ? 0.12 : 0.3, inside ? 20 : 45);
      s.inside = inside; s.d = d;
      if (play && this.phase === 'flow' && this.ft >= 0) {
        this.samples++;
        this.inSum += inside ? 1 : d < SOFT * R ? 0.6 * (SOFT * R - d) / ((SOFT - 1) * R) : 0;
        if (inside) this.strict++;
        const sv = tg2[i].clone().sub(tg[i]).multiplyScalar(1 / Math.max(dt, 1e-3));
        this.flowSum += Math.exp(-this.vel[i].distanceTo(sv) / 0.22);
      }
    }
    if (play) {
      if (this.phase === 'wait') {
        // both hands in the start spheres and held there: the guide breathes in
        if (this.spheres[0].inside && this.spheres[1].inside) this.hold += dt; else this.hold = 0;
        if (this.hold >= START_HOLD) {
          this.phase = 'flow'; this.ft = -LEAD;
          this.game.audio?.play('bell', { pos: this.kit.toWorld([0, 1.4, GZ]), strength: 0.4 });
          this.game.fx?.say?.('Breathe in...', this.kit.toWorld([0, 1.55, GZ]));
          for (const h of hands) h.pulse(0.2, 40);
        }
      } else {
        this.ft += dt;
        const cyc = Math.floor(this.warp(this.ft) / this.L.cycle);
        if (cyc > this.cycleDone && this.ft < this.D) {
          this.cycleDone = cyc;
          const total = this._score();
          if (total > this.awarded) this.award(total - this.awarded, this.strict / Math.max(1, this.samples) > 0.95 ? 'flowing' : '', this.kit.toWorld([0, 1.5, GZ + 0.4]));
          this.awarded = Math.max(this.awarded, total);
          this.game.audio?.play('bell', { pos: this.kit.toWorld([0, 1.4, GZ]), strength: 0.25 });
        }
        if (this.ft >= this.D + 0.6) this._end();
      }
    }
    this._draw(dt);
  }
  idleTick(dt) { this.t += dt; this._draw(dt); }

  _end() {
    this.ended = true;
    const total = this._score(), share = this.strict / Math.max(1, this.samples);
    if (total > this.awarded) this.award(total - this.awarded, '', this.kit.toWorld([0, 1.5, GZ + 0.4]));
    this.awarded = Math.max(this.awarded, total);
    this.detail = `${Math.round(share * 100)}% inside`;
    if (share >= 0.95) {
      this.makeAce(this.kit.toWorld([0, 1.6, GZ + 0.3]));
      this.game.fx?.burst?.('sparkle', this.kit.toWorld([0, 1.3, STAND - 0.4]), this.pal.gold);
      this.detail = 'The whole form! ' + this.detail;
    } else this.game.fx?.say?.(`${Math.round(share * 100)}% in the flow`, this.kit.toWorld([0, 1.55, GZ]));
    this.later(1.0, () => this.clear());
  }

  _draw(dt) {
    const ft = Math.max(0, this.ft || 0), tg = this.at(ft), c = this.chest();
    const breath = Math.sin(this.t * 2 * Math.PI / 6);
    // spheres: brighter while your hand is in; before the start they breathe gently
    this.spheres.forEach((s, i) => {
      s.m.position.copy(tg[i]);
      const glow = s.inside ? 0.42 : 0.2;
      s.m.material.opacity += (glow - s.m.material.opacity) * clamp((dt || 0.016) * 6, 0, 1);
      const k = this.phase === 'wait' ? 1 + 0.06 * breath : 1;
      s.m.scale.setScalar(k);
    });
    // the guide: mirror of your spheres, a little above (its hands float at its own chest), breathing
    this.guide.position.y = 0.23 + 0.012 * breath;
    this.guideMat.emissiveIntensity = 0.3 + 0.08 * breath;
    tg.forEach((p, i) => this.gHands[i].position.set(p.x, p.y - c.y + 0.85 + 0.23, GZ + (STAND - p.z) - 0.02));
    // the trail: where each sphere goes over the next few seconds
    const m = new THREE.Matrix4(), q = new Q(), out = [new V3(), new V3()];
    let n = 0;
    for (let j = 1; j <= DOTS; j++) {
      this.at(ft + j * 0.55, out);
      const sc = this.phase === 'wait' ? 0.0001 : 1 - j / (DOTS + 2);
      for (let i = 0; i < 2; i++) { m.compose(out[i], q, new V3(sc, sc, sc)); this.dots.setMatrixAt(n++, m); }
    }
    this.dots.instanceMatrix.needsUpdate = true;
  }

  aimTargets() { return this.at(Math.max(0, this.ft || 0)).map(p => this.kit.toWorld(p)); }

  // ------------------------------------------------------------------ a scripted mover, both hands
  // Brings both hands into the start spheres, holds, then follows the spheres a little behind (by skill), with a slow
  // drift, a small tremor and a steady offset; now and then a young player looks away and drifts out for a moment.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const focus = 0.42 + 1.1 * rnd();   // some turns everyone is calmer than others
    for (const key of ['lag', 'drift', 'bias']) P[key] *= focus;
    const sides = ['left', 'right'];
    const plan = sides.map(() => ({
      bias: new V3(g(), g(), g()).multiplyScalar(P.bias / 1.7), ph: [0, 1, 2, 3, 4, 5].map(() => rnd() * 6.3),
      w: [0.55 + rnd() * 0.5, 0.7 + rnd() * 0.5, 0.5 + rnd() * 0.4], lag: P.lag * (0.8 + 0.4 * rnd()),
    }));
    // look-away moments, both hands drift the same way
    const lapses = [];
    for (let c = 0; c < this.L.cycles; c++) if (rnd() < P.lapse) lapses.push({ t: (c + rnd()) * this.L.cycle, dur: 1 + rnd() * 1.2, dir: new V3(g(), g() * 0.6, g() * 0.6).normalize().multiplyScalar(P.lapseD) });
    const q = this.kit.quatWorld([-0.3, 0, 0]);
    const place = (side, local) => this.kit.toWorld(local).sub(d.hand(side).holdOffset.clone().applyQuaternion(q));
    const start = this.at(0);
    await Promise.all(sides.map((s, i) => d.move(s, place(s, start[i].clone().add(plan[i].bias)), 0.8 + rnd() * 0.4, q)));
    await Promise.all(sides.map((s, i) => d.custom(s, (h, t) => {
      if (!alive()) return true;
      const pl = plan[i], ft = this.phase === 'flow' ? this.ft : -LEAD;
      if (this.phase === 'wait') {   // anyone settles their hands into the start spheres until they light up
        h.pos.copy(place(sides[i], this.at(0)[i].add(pl.bias.clone().multiplyScalar(0.3)))); h.quat.copy(q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        return false;
      }
      const tg = this.at(Math.max(0, ft - pl.lag))[i].clone().add(pl.bias);
      tg.x += P.drift * Math.sin(pl.w[0] * t + pl.ph[0]); tg.y += P.drift * Math.sin(pl.w[1] * t + pl.ph[1]); tg.z += P.drift * 0.6 * Math.sin(pl.w[2] * t + pl.ph[2]);
      tg.x += P.tremor * Math.sin(17 * t + pl.ph[3]); tg.y += P.tremor * Math.sin(21 * t + pl.ph[4]); tg.z += P.tremor * Math.sin(19 * t + pl.ph[5]);
      for (const l of lapses) { const u = (ft - l.t) / l.dur; if (u > 0 && u < 1) tg.addScaledVector(l.dir, Math.sin(Math.PI * u)); }
      h.pos.copy(place(sides[i], tg)); h.quat.copy(q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return false;
    })));
  }
}

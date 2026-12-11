// FIREFLY JAR: ice-fireflies (soft glowing motes in green, teal, pink and lilac) drift slowly over a snowy reed bed in
// front of you. A glass jar and its wooden lid wait on the stand: take the jar in one hand and the lid in the other.
// Bring the jar's mouth round a firefly so it drifts in, then cap it: put the lid on the mouth (near and facing it) and
// everything inside is yours. 45 seconds, from the moment you pick up the jar or the lid.
// Real-life trick (catching fireflies in a jar on a summer night): move slowly. A firefly isn't chased, it's collected:
// come up underneath it with the open mouth, let it rise into the jar, then cap it straight away, because a firefly in
// an open jar climbs back up the glass and out. Wave your hands about and they dart off.
// Here: every firefly flies its own slow, fixed path (the same every turn of a layout). A firefly only gets in through
// the mouth; one that meets the glass or the rim is bumped away. Inside an open jar it climbs toward the mouth (about
// 5 cm a second, after settling on the glass for a moment) and leaves if it gets there. A jar or lid swept past faster than 1.3 m/s within 18 cm scares fireflies
// off. The gold firefly is shy: it darts away from a jar or lid moving faster than 0.32 m/s within 35 cm, and climbs
// out of an open jar twice as fast; frighten it once (or let it climb out) and it flies home for good. It comes out
// once, about 14 s in, and goes home 16 s later anyway.
// Points, counted when the lid goes on: green 4, teal 6, pink 8, lilac 10 (capped at 99).
// ACE: the gold firefly in a capped jar.
// Layouts: Reed Bed (they wander over the reeds), Lantern Tree (they circle slowly round a little ice tree, so you meet
// them as they come round), Night Breeze (a gentle breeze carries them past from left to right: get ahead of them).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { ZenDecor } from './zen-decor.js';
import { Booth } from './base.js';

const STAND = 0.35;
const JR = 0.068, JB = -0.075, JM = 0.075, JZ = -0.075;   // jar: radius, bottom and mouth heights, centre (tool frame)
const LID_R = 0.08, LID_Y = -0.03;                         // lid disc radius, disc centre below the knob
const SHUT_D = 0.045, SHUT_DOT = -0.7;                     // lid this near the mouth and facing it: shut
const ROUND = 45, NF = 18;                                 // round (s), firefly bodies (plus the gold one)
const SCARE = { v: 1.3, r: 0.18 }, GOLD_SCARE = { v: 0.32, r: 0.35 };
const CLIMB = 0.07, REST = 0.35;                           // climbing out of an open jar (m/s), after settling (s)
const GOLD = { t: 14, life: 16 };
const KINDS = [{ name: 'green', pts: 4, col: 'green' }, { name: 'teal', pts: 6, col: 'teal' }, { name: 'pink', pts: 8, col: 'pink' }, { name: 'lilac', pts: 10, col: 'purple' }];
const ORDER = [0, 1, 0, 2, 1, 3, 0, 2, 1, 0, 3, 2, 1, 0, 2, 3, 1, 0];
const VOL = { x: 0.42, y0: 1.02, y1: 1.55, z0: -0.5, z1: 0.0 };   // where they fly (booth-local, before fitting your height)
const LAYOUTS = [
  { name: 'Reed Bed', kind: 'wander', speed: 0.09, shy: 0.3 },
  { name: 'Lantern Tree', kind: 'orbit', tree: [0, -0.25], speed: 0.1 },
  { name: 'Night Breeze', kind: 'breeze', speed: 0.075, shy: 0.32 },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const hash = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
// scripted catchers: jar speed (m/s), slow approach for the gold one, lift speed, mouth aim error (m), lid reaction (s),
// lid speed, lid aim error (m), going for the gold one (0..1), pause between catches (s)
const BOT = { speed: [0.42, 0.5, 0.6], goldV: [0.6, 0.37, 0.3], lift: [0.3, 0.22, 0.18], aim: [0.055, 0.03, 0.014], react: [1.0, 0.45, 0.22],
  lidV: [0.5, 0.8, 1.1], lidAim: [0.03, 0.018, 0.008], gold: [0.25, 0.75, 1], pause: [2.2, 2.0, 1.5] };

export default class FireflyJar extends Booth {
  static info = {
    id: 'fireflies', name: 'Firefly Jar', icon: 'jar',
    how: 'Jar in one hand, lid in the other. Let a firefly drift into the jar, then cap it. Move slowly!', ace: 'Cap the shy gold firefly',
    items: 2, shell: { w: 2.4, d: 2.0, walls: false, back: false, counter: false }, wrap: 1.3,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const snow = p.snow ?? p.white, stone = p.stone ?? p.metal, ice = p.ice ?? p.glass;
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();

    // ---- snow, a low boardwalk under you, a reed bed in front with snow on the tips, stones, a lantern
    k.cyl(1.2, 1.24, 0.04, [0, 0.02, -0.4], snow, { seg: 36 });
    k.box(0.9, 0.05, 0.7, [0, 0.045, STAND], p.wood, {});
    for (let i = 0; i < 6; i++) k.box(0.9, 0.006, 0.008, [0, 0.072, STAND - 0.3 + i * 0.12], new THREE.Color(p.wood).multiplyScalar(0.85).getHex(), { ground: false });
    for (let i = 0; i < 46; i++) {
      const x = -1.0 + 2.0 * hash(i, 1), z = -1.05 + 0.75 * hash(i, 2), h = 0.35 + 0.5 * hash(i, 3), lean = (hash(i, 4) - 0.5) * 0.3;
      if (Math.abs(x) < 0.25 && z > -0.5) continue;
      k.cyl(0.005, 0.008, h, [x, h / 2, z], i % 3 ? p.green : new THREE.Color(p.green).lerp(new THREE.Color(snow), 0.4).getHex(), { seg: 4, rot: [lean, 0, lean * 0.6] });
      if (i % 4 === 0) k.sphere(0.012, [x + Math.sin(lean * 0.6) * -h / 2, h + 0.005, z + Math.sin(lean) * h / 2], snow, { seg: 6 });
    }
    for (const [x, z, s] of [[0.75, -0.9, 0.09], [-0.8, -0.5, 0.07], [0.9, 0.3, 0.06]]) k.sphere(s, [x, 0.04 + s * 0.3, z], stone, { seg: 10, scale: [1.3, 0.6, 1.1] });
    k.cyl(0.02, 0.025, 1.3, [0.85, 0.65, -0.25], p.wood, { seg: 8 });
    new ZenDecor(this, 7).paperLantern(0.85, 1.38, -0.25, 0.9, p.bulb);
    // the firefly bush they come out of (a snowy mound with a glow inside), left at the back
    this.nest = new V3(L.kind === 'breeze' ? -0.95 : -0.7, 0.55, -0.85);
    k.sphere(0.32, [this.nest.x, 0.18, this.nest.z], p.green, { seg: 14, scale: [1.2, 0.8, 1] });
    k.sphere(0.24, [this.nest.x + 0.05, 0.34, this.nest.z], snow, { seg: 12, scale: [1.2, 0.5, 1] });
    k.sphere(0.06, [this.nest.x, 0.35, this.nest.z + 0.25], p.bulb2, { seg: 8, glow: true });
    if (L.kind === 'orbit') {
      // a little ice tree with crystal leaves; the fireflies circle it
      const [tx, tz] = L.tree;
      k.cyl(0.03, 0.05, 1.25, [tx, 0.62, tz], p.wood, { seg: 8 });
      for (const [y, r] of [[1.32, 0.16], [1.48, 0.12], [1.18, 0.12]]) k.sphere(r, [tx + (y - 1.3) * 0.4, y, tz], ice, { seg: 10, scale: [1, 0.7, 1] });
    }
    if (L.kind === 'breeze') {
      // ribbons on a post that show the breeze, and a second bush downwind where they settle
      k.cyl(0.015, 0.02, 1.7, [-0.95, 0.85, 0.05], p.wood, { seg: 6 });
      for (let i = 0; i < 3; i++) k.box(0.22, 0.012, 0.004, [-0.84, 1.62 - i * 0.05, 0.05], i % 2 ? p.cloth2 : p.cloth1, { rot: [0, 0, -0.15] });
      k.sphere(0.28, [0.95, 0.16, -0.75], p.green, { seg: 12, scale: [1.2, 0.8, 1] });
    }

    // ---- round six: the zen garden behind the reeds (gate, raked sand, bamboo fence, a stone lantern); no bright window
    // behind the fireflies, so they stay easy to see
    const zd = new ZenDecor(this, 5001 + this.variant);
    zd.zenBack({ d: 2.0, gate: { z: -1.18 }, gardenZ0: -1.24, rocks: [[-0.35, -1.55, 0.11], [0.4, -1.5, 0.09]],
      groves: [[-1.0, -1.78], [1.0, -1.78]], toro: [0.68, -1.55, 0.9], crystals: [[-0.72, -1.4, 0.9]], moon: { moon: false } });
    // ---- the fireflies: one instanced mesh (a bright core) and a soft halo round each
    const n = NF + 1;
    this.flyMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.011, 10, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    this.haloMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 10, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }), n);
    for (const m of [this.flyMesh, this.haloMesh]) { m.frustumCulled = false; this.root.add(m); }
    this.flies = [];
    for (let i = 0; i <= NF; i++) {
      const gold = i === NF, kind = gold ? null : KINDS[ORDER[i % ORDER.length]];
      const col = new THREE.Color(gold ? p.gold : p[kind.col]).lerp(new THREE.Color(0xffffff), 0.25);
      this.flyMesh.setColorAt(i, col); this.haloMesh.setColorAt(i, col);
      this.flies.push({ i, gold, kind, pts: gold ? 0 : kind.pts, col, p: new V3(), v: new V3(), flee: new V3(), state: 'wait', age: 0, slot: 0,
        anchor: new V3(-VOL.x + 2 * VOL.x * hash(i, 5), VOL.y0 + (VOL.y1 - VOL.y0) * hash(i, 6), VOL.z0 + (VOL.z1 - VOL.z0) * hash(i, 7)),
        w: [0.31 + 0.2 * hash(i, 8), 0.27 + 0.2 * hash(i, 9), 0.23 + 0.2 * hash(i, 10)], ph: [6 * hash(i, 11), 6 * hash(i, 12), 6 * hash(i, 13)],
        orbit: { r: 0.22 + 0.2 * hash(i, 14), y: 1.08 + 0.42 * hash(i, 15), a0: 6.283 * hash(i, 16), dir: i % 3 ? 1 : -1 } });
    }
    // when each comes out: five at once, then one every 3 s while fewer than six are about
    this.t = 0; this.rt = -1;
    this.onStep(dt => this._step(dt));
    this._reset();
  }

  // ------------------------------------------------------------------ the jar and the lid (tools)
  makeItem(i) {
    const p = this.pal, vm = this.game.material(0, 'vertex');
    if (i === 0) {
      const geo = merged([
        { geom: new THREE.CylinderGeometry(JR, JR, 0.006, 24), color: p.glass, pos: [0, JB + 0.003, JZ] },
        { geom: new THREE.TorusGeometry(JR + 0.004, 0.006, 6, 28), color: p.metal, pos: [0, JM - 0.006, JZ], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.TorusGeometry(JR + 0.003, 0.004, 6, 28), color: p.trim, pos: [0, JM - 0.03, JZ], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.TorusGeometry(JR + 0.002, 0.004, 6, 28), color: p.glass, pos: [0, JB + 0.01, JZ], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.CylinderGeometry(0.02, 0.02, 0.07, 10), color: p.cloth1, pos: [0, 0, 0.005] },
        // round six: a twine wrap at the neck with a paper tag
        ...[0, 1].map(j => ({ geom: new THREE.TorusGeometry(JR + 0.006, 0.0022, 4, 28), color: new THREE.Color(p.cream).lerp(new THREE.Color(p.yellow), 0.35).getHex(), pos: [0, JM - 0.016 - j * 0.006, JZ], rot: [Math.PI / 2, 0, 0] })),
        { geom: new THREE.BoxGeometry(0.03, 0.04, 0.002), color: p.cream, pos: [JR * 0.7, JM - 0.045, JZ + JR * 0.75], rot: [0, 0.75, 0.15] },
      ]);
      const t = this.kit.thing(geo, vm, [0, 1.2, STAND - 0.2], [{ type: 'cyl', r: JR, hh: (JM - JB) / 2, pos: new V3(0, (JM + JB) / 2, JZ) }], { mat: 'glass', mass: 0.3 });
      // the glass itself, see-through
      this.glassMat = new THREE.MeshPhongMaterial({ color: p.glass, emissive: new THREE.Color(p.bulb), emissiveIntensity: 0.02, transparent: true, opacity: 0.25, shininess: 120, specular: 0xffffff, depthWrite: false });
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(JR, JR, JM - JB, 24, 1, true).translate(0, (JM + JB) / 2, JZ), this.glassMat);
      glass.renderOrder = 3;
      t.mesh.add(glass);
      return this.jar = this.item(t, { kind: 'jar', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.08 });
    }
    const geo = merged([
      { geom: new THREE.CylinderGeometry(LID_R, LID_R, 0.014, 26), color: p.wood, pos: [0, LID_Y, 0] },
      { geom: new THREE.TorusGeometry(LID_R - 0.004, 0.005, 5, 26), color: p.trim, pos: [0, LID_Y - 0.004, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.018, 0.024, 0.03, 12), color: p.cloth1, pos: [0, LID_Y + 0.02, 0] },
      { geom: new THREE.SphereGeometry(0.02, 10, 8), color: p.cloth1, pos: [0, 0, 0] },
      // round six: carved rings on the lid
      ...[0.06, 0.042].map(r => ({ geom: new THREE.TorusGeometry(r, 0.0018, 3, 26), color: new THREE.Color(p.wood).multiplyScalar(0.75).getHex(), pos: [0, LID_Y + 0.007, 0], rot: [Math.PI / 2, 0, 0] })),
    ]);
    const t = this.kit.thing(geo, vm, [0.2, 1.2, STAND - 0.2], [{ type: 'cyl', r: LID_R, hh: 0.007, pos: new V3(0, LID_Y, 0) }], { mat: 'wood', mass: 0.15 });
    return this.lid = this.item(t, { kind: 'lid', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.08 });
  }
  slotPos(i) { return this.tray.localToWorld(new V3(i ? 0.1 : -0.07, i ? 1.05 : 1.06, i ? -0.02 : 0.07)); }
  grabbable(it, h) { if (it.state === 'held') return false; return super.grabbable(it, h); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.rt = -1; this.ended = false; this.points = 0; this.caught = 0; this.goldIn = false; this.awarded = 0;
    this.shut = false; this.lastSay = -9; this.scares = 0; this.jarPrev = null; this.lidPrev = null;
    this._reset();
    this.detail = '';
  }
  _reset() {
    this.next = 0; this.inJar = 0;
    for (const f of this.flies) { f.state = 'wait'; f.age = 0; f.flee.set(0, 0, 0); f.v.set(0, 0, 0); }
    for (let i = 0; i < 5; i++) this._emerge(this.flies[i], true);
    this.next = 5; this.nextAt = 2.6; this.goldOut = false;
  }
  _emerge(f, placed = false) {
    f.state = 'free'; f.age = 0; f.flee.set(0, 0, 0); f.v.set(0, 0, 0);
    if (placed) f.p.copy(this._target(f, 0)); else f.p.copy(this.nest).add(new V3(0, 0.25 + 0.15 * hash(f.i, 20), 0.15));
  }

  // where a free firefly wants to be at time t (booth-local)
  _target(f, t) {
    const L = this.L, fy = this.fitY || 0, out = new V3();
    if (L.kind === 'orbit') {
      const o = f.orbit, a = o.a0 + o.dir * t * L.speed * (f.gold ? 0.5 : 1) / o.r;
      return out.set(L.tree[0] + Math.cos(a) * o.r, o.y + fy + 0.05 * Math.sin(t * f.w[1] + f.ph[1]), L.tree[1] + Math.sin(a) * o.r * 0.9);
    }
    out.set(f.anchor.x + 0.16 * Math.sin(t * f.w[0] + f.ph[0]), f.anchor.y + fy + 0.08 * Math.sin(t * f.w[1] + f.ph[1]), f.anchor.z + 0.12 * Math.sin(t * f.w[2] + f.ph[2]));
    if (L.kind === 'breeze') out.x = -0.75 + ((f.anchor.x + 0.42 + t * L.speed + 0.3 * f.i) % 1.5);
    return out;
  }

  // a tool's pose for this physics step (booth-local), from the hand's path
  _pose(it, out = { p: new V3(), q: new Q() }) {
    if (it.state !== 'held') {
      const t = it.body.translation(), r = it.body.rotation();
      out.p.set(t.x, t.y, t.z).applyMatrix4(this.inv); out.q.copy(this.invQ).multiply(new Q(r.x, r.y, r.z, r.w));
      return out;
    }
    const a = clamp(1 - (this.game.phys.acc - 1 / 120) / Math.max(1e-3, it.fdt), 0, 1);
    out.p.lerpVectors(it.from.p, it.to.p, a).applyMatrix4(this.inv);
    out.q.slerpQuaternions(it.from.q, it.to.q, a).premultiply(this.invQ);
    return out;
  }
  jarFrame() { const J = this._pose(this.jar); J.m = new V3(0, JM, JZ).applyQuaternion(J.q).add(J.p); J.a = new V3(0, 1, 0).applyQuaternion(J.q); J.iq = J.q.clone().invert(); return J; }
  lidFrame() { const D = this._pose(this.lid); D.c = new V3(0, LID_Y, 0).applyQuaternion(D.q).add(D.p); D.n = new V3(0, -1, 0).applyQuaternion(D.q); return D; }
  // a point in the jar's own frame: y up the axis from the jar's middle, r from the axis
  _inJ(J, p) { const l = p.clone().sub(J.p).applyQuaternion(J.iq); l.z -= JZ; return l; }
  _fromJ(J, l) { return new V3(l.x, l.y, l.z + JZ).applyQuaternion(J.q).add(J.p); }

  // ------------------------------------------------------------------ physics rate
  _step(dt) {
    this.t += dt;
    const playing = this.state === 'play' && this.rt >= 0 && !this.ended;
    if (playing) { this.rt += dt; if (this.rt >= ROUND) this._end(); }
    const ft = this.rt >= 0 ? this.rt : this.t;
    const J = this.jarFrame(), D = this.lidFrame();
    // tool speeds
    const jv = this.jarPrev ? J.m.clone().sub(this.jarPrev).length() / dt : 0, lv = this.lidPrev ? D.c.clone().sub(this.lidPrev).length() / dt : 0;
    this.jarPrev = J.m.clone(); this.lidPrev = D.c.clone();
    this.jv = this.jv == null ? jv : this.jv + (jv - this.jv) * 0.15; this.lv = this.lv == null ? lv : this.lv + (lv - this.lv) * 0.15;
    const jarHeld = this.jar.state === 'held', shut = jarHeld && this.lid.state === 'held' && D.c.distanceTo(J.m) < SHUT_D && D.n.dot(J.a) < SHUT_DOT;
    if (shut && !this.shut) this._seal(J);
    this.shut = shut;

    // new fireflies from the bush
    if (playing) {
      if (this.rt >= this.nextAt) {
        this.nextAt = this.rt + 3.0;
        const free = this.flies.filter(f => f.state === 'free' && !f.gold).length;
        if (free < 6 && this.next < NF) this._emerge(this.flies[this.next++]);
      }
      const g = this.flies[NF];
      if (!this.goldOut && this.rt >= GOLD.t) { this.goldOut = true; this._emerge(g); g.p.copy(this.nest).add(new V3(0.2, 0.55, 0.25)); this.game.audio?.play('bell', { pos: this.kit.toWorld(g.p), strength: 0.5 }); this.game.fx?.say?.('A gold firefly! It is shy...', this.kit.toWorld(g.p.clone().add(new V3(0, 0.2, 0)))); }
      if (g.state === 'free' && g.age > GOLD.life) g.state = 'home';
    }
    for (const f of this.flies) {
      if (f.state === 'wait' || f.state === 'caught' || f.state === 'gone') continue;
      f.age += dt;
      if (f.state === 'home') {        // flying back to the bush, then gone
        const to = this.nest.clone().sub(f.p), d = to.length();
        if (d < 0.08) { f.state = 'gone'; continue; }
        f.p.addScaledVector(to, 0.2 * dt / d);
        continue;
      }
      if (f.state === 'jar') { this._inside(f, J, shut, dt); continue; }
      // free: drift toward its path, scared off by fast tools nearby
      const tgt = this._target(f, ft + f.i * 0.7), sp = f.gold ? 0.13 : 0.1;
      const want = tgt.sub(f.p).multiplyScalar(0.9);
      if (want.length() > sp) want.setLength(sp);
      if (this.L.kind === 'breeze') want.x += 0.03;
      f.v.lerp(want, clamp(dt / 0.6, 0, 1));
      const S = f.gold ? { v: this.L.shy ?? GOLD_SCARE.v, r: GOLD_SCARE.r } : SCARE;
      for (const [c, v, held] of [[J.m, this.jv, jarHeld], [D.c, this.lv, this.lid.state === 'held']]) {
        if (!held || v < S.v) continue;
        const away = f.p.clone().sub(c), d = away.length();
        if (d < S.r && d > 1e-4) { f.flee.addScaledVector(away, (f.gold ? 0.5 : 0.35) / d); if (f.flee.length() > 0.6) f.flee.setLength(0.6); if (playing && !f.scared) { f.scared = 0.6; this.scares++; this.log.push({ ev: 'scare', gold: f.gold, t: +this.turnTime.toFixed(2) }); if (f.gold) this._goldFlees(f); } }
      }
      if (f.scared > 0) f.scared -= dt;
      f.flee.multiplyScalar(Math.exp(-dt / 0.5));
      const prev = f.p.clone();
      f.p.addScaledVector(f.v, dt).addScaledVector(f.flee, dt);
      // the jar: in through the mouth only
      if (jarHeld) {
        const l = this._inJ(J, f.p), r = Math.hypot(l.x, l.z);
        if (r < JR && l.y < JM && l.y > JB) {
          const lp = this._inJ(J, prev);
          if (!shut && lp.y >= JM - 0.004 && Math.hypot(lp.x, lp.z) < JR - 0.006) { f.state = 'jar'; f.inAt = this.rt; f.rest = f.gold ? REST / 2 : REST; this.log.push({ ev: 'in', gold: f.gold, t: +this.turnTime.toFixed(2) }); this.jar.hand?.pulse(0.2, 20); continue; }
          // bumped by the glass or the rim
          const out = r > 1e-4 ? new V3(l.x / r, 0, l.z / r) : new V3(1, 0, 0);
          const toSide = JR + 0.008 - r, toTop = JM + 0.008 - l.y;
          if (toTop < toSide) l.y = JM + 0.008; else { l.x = out.x * (JR + 0.008); l.z = out.z * (JR + 0.008); }
          f.p.copy(this._fromJ(J, l));
          f.flee.add(f.p.clone().sub(J.m).setLength(0.15));
        }
      }
      // the lid's face pushes them too
      if (this.lid.state === 'held') {
        const rel = f.p.clone().sub(D.c), h = rel.dot(D.n), lat = rel.clone().addScaledVector(D.n, -h).length();
        if (Math.abs(h) < 0.015 && lat < LID_R) f.p.addScaledVector(D.n, (h >= 0 ? 0.015 : -0.015) - h);
      }
      f.p.y = Math.max(f.p.y, 0.5);
    }
  }

  // a firefly inside the jar climbs toward the mouth; capped, it can't get out
  _inside(f, J, shut, dt) {
    const l = this._inJ(J, f.p), climb = (f.gold ? 2.6 : 1) * CLIMB;
    if (f.rest > 0) f.rest -= dt; else l.y += climb * dt;   // it settles on the glass a moment, then climbs
    l.x += 0.02 * Math.sin(this.t * 3 + f.i) * dt; l.z += 0.02 * Math.cos(this.t * 2.6 + f.i) * dt;
    const r = Math.hypot(l.x, l.z), rmax = JR - 0.012;
    if (r > rmax) { l.x *= rmax / r; l.z *= rmax / r; }
    l.y = Math.max(l.y, JB + 0.012);
    if (shut || this.jar.state !== 'held') l.y = Math.min(l.y, JM - 0.012);
    if (l.y > JM + 0.006) {
      f.state = 'free'; f.flee.copy(J.a).multiplyScalar(0.15); f.v.set(0, 0, 0);
      this.log.push({ ev: 'out', gold: f.gold, t: +this.turnTime.toFixed(2) });
      if (f.gold) { this._goldFlees(f); return; }
      if (this.state === 'play' && this.t - this.lastSay > 2) { this.lastSay = this.t; this.game.fx?.say?.(f.gold ? 'Oh! The gold one slipped out.' : 'It climbed out! Cap it quicker.', this.kit.toWorld(J.m.clone().add(new V3(0, 0.15, 0)))); }
    }
    f.p.copy(this._fromJ(J, l));
  }

  // the gold firefly is shy: frightened once, it flies home to the bush for good
  _goldFlees(f) {
    if (f.state === 'home') return;
    f.state = 'home';
    if (this.state === 'play') this.game.fx?.say?.('The gold one flew home. Slowly next time!', this.kit.toWorld(f.p.clone().add(new V3(0, 0.15, 0))));
  }

  _seal(J) {
    const got = this.flies.filter(f => f.state === 'jar');
    const at = this.kit.toWorld(J.m.clone().add(new V3(0, 0.12, 0)));
    this.game.audio?.play('pop', { pos: at, strength: 0.4 });
    this.jar.hand?.pulse(0.4, 40); this.lid.hand?.pulse(0.4, 40);
    if (!got.length || this.state !== 'play' || this.rt < 0 || this.ended) return;
    let gold = false, pts = 0;
    for (const f of got) { f.state = 'caught'; f.slot = this.caught++; if (f.gold) gold = true; else pts += f.pts; }
    this.log.push({ ev: 'seal', n: got.length, gold, t: +this.turnTime.toFixed(2) });
    this.glassMat.emissiveIntensity = Math.min(0.5, 0.02 + 0.035 * this.caught);
    if (pts) {
      const total = Math.min(99, this.awarded + pts);
      if (total > this.awarded) { this.award(total - this.awarded, got.length > 1 ? `${got.length} fireflies` : got[0].kind?.name || '', at); this.awarded = total; this.game.fx?.burst?.('sparkle', at, this.pal.bulb2, 0.6); }
    }
    this.game.audio?.play('ding', { pos: at, strength: gold ? 0.9 : 0.5 });
    this.detail = `${this.caught} firefl${this.caught === 1 ? 'y' : 'ies'} in the jar`;
    if (gold) {
      this.makeAce(at);
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.detail = `The gold firefly! (${this.caught} in the jar)`;
      this.ended = true;
      this.later(1.6, () => this.clear());
    }
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    this.game.audio?.play('bell', { pos: this.kit.toWorld([0, 1.3, -0.3]) });
    this.detail = `${this.caught} firefl${this.caught === 1 ? 'y' : 'ies'} in the jar`;
    this.later(0.8, () => { this.game.fx?.say?.(`${this.caught} fireflies!`, this.kit.toWorld([0, 1.5, -0.3])); this.clear(); });
  }

  // ------------------------------------------------------------------ per frame: the clock and drawing
  tick() {
    for (const it of [this.jar, this.lid]) if (it.state === 'flying' && it.position.y < this.root.position.y + 0.15) this.toTray(it);
    if (this.state === 'play' && this.rt < 0 && (this.jar.state === 'held' || this.lid.state === 'held')) {
      this.rt = 0; this.nextAt = 2.6;
      this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.2, -0.3]), strength: 0.4 });
      this.game.fx?.say?.('Catch the fireflies!', this.kit.toWorld([0, 1.6, -0.4]));
    }
    if (this.state === 'play' && this.rt >= ROUND - 5 && this.rt < ROUND && Math.floor(this.rt) !== this._lastTick) { this._lastTick = Math.floor(this.rt); this.game.audio?.play('tick', { pos: this.kit.toWorld([0, 1.1, -0.2]), strength: 0.4 }); }
    this._draw();
  }
  idleTick() { this._draw(); }
  _draw() {
    const m = new THREE.Matrix4(), q = new Q(), J = this.caught ? this.jarFrame() : null;
    for (const f of this.flies) {
      let s = 0, pos = f.p;
      if (f.state === 'free' || f.state === 'jar' || f.state === 'home') s = 0.8 + 0.2 * Math.sin(this.t * 1.6 + f.i * 1.3);
      if (f.state === 'caught' && J) {   // resting at the bottom of the jar, glowing softly
        const a = f.slot * 2.4, r = f.slot ? 0.035 : 0;
        pos = this._fromJ(J, new V3(Math.cos(a) * r, JB + 0.02 + Math.floor(f.slot / 6) * 0.022, Math.sin(a) * r));
        s = 0.75 + 0.15 * Math.sin(this.t * 1.2 + f.i);
      }
      if (f.gold && s) s *= 1.25;
      m.compose(pos, q, new V3(s, s, s));
      this.flyMesh.setMatrixAt(f.i, m); this.haloMesh.setMatrixAt(f.i, m);
    }
    this.flyMesh.instanceMatrix.needsUpdate = true; this.haloMesh.instanceMatrix.needsUpdate = true;
  }

  afterThrow(item) { this.toTray(item); }
  finish() {
    for (const it of [this.jar, this.lid]) { if (it.hand) { it.hand.held = null; it.hand.holdBtn = null; } this.toTray(it); }
    super.finish();
  }
  aimTargets() { return this.flies.filter(f => f.state === 'free').map(f => this.kit.toWorld(f.p)); }

  // ------------------------------------------------------------------ a scripted player
  // Jar in the right hand, lid in the left. Picks a firefly (the gold one if it dares), brings the open mouth up under it,
  // lifts so it drifts in, and caps it with the lid; skill sets the speeds, the aim and how quickly the lid comes.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const sj = this.side === -1 ? 'left' : 'right', sl = sj === 'left' ? 'right' : 'left', sg = this.side || 1;
    const g = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = bySkill(skill, BOT[key]);
    P.gold = clamp(P.gold, 0, 1);
    await d.grab(sj, this.jar, this.kit.toWorld([0.15 * sg, 1.15, STAND - 0.2]));
    await d.grab(sl, this.lid, this.kit.toWorld([-0.15 * sg, 1.25, STAND - 0.2]));
    const hj = d.hand(sj), hl = d.hand(sl), Q0 = this.rootQ;
    const mouth = this.jarFrame().m, lidC = this.lidFrame().c;
    const goTo = (cur, goal, v, dt) => { const dv = goal.clone().sub(cur), L = dv.length(), s = v * dt; if (L > s) cur.addScaledVector(dv, s / L); else cur.copy(goal); return L; };
    const wantGold = rnd() < P.gold, goldK = 1 + 0.2 * g();
    let phase = 'pick', target = null, err = new V3(), pt = 0, lidGo = false, lidT = 0, lidErr = new V3(), sealedAt = -1, wait = 0.3;
    await d.custom(sj, (h, t, dt) => {
      if (!alive()) return true;
      pt += dt;
      const lidRest = mouth.clone().add(new V3(-0.15 * sg, 0.08, 0.04));
      let jv = P.speed;
      if (phase === 'pick') {
        if (pt > wait) {
          const cand = this.flies.filter(f => f.state === 'free' && Math.abs(f.p.x) < 0.5 && f.p.z > -0.55 && f.p.z < 0.1 && f.p.y < 1.62 + (this.fitY || 0))
            .map(f => [f, (f.gold ? (wantGold ? 50 : -50) : f.pts) / (0.25 + f.p.distanceTo(mouth))]).sort((a, b) => b[1] - a[1]);
          if (cand.length) { target = cand[0][0]; err.set(P.aim * g(), 0, P.aim * g()); phase = 'under'; pt = 0; }
        }
      } else if (phase === 'under' || phase === 'lift') {
        if (target.state === 'jar') { phase = 'hold'; pt = 0; lidGo = true; lidT = 0; lidErr.set(P.lidAim * g(), 0, P.lidAim * g()); }
        else if (target.state !== 'free' || pt > 6) { phase = 'pick'; pt = 0; wait = 0.2; }
        else {
          if (target.gold) jv = Math.min(jv, P.goldV * goldK);
          const lead = target.v.clone().multiplyScalar(0.4);
          if (phase === 'under') {
            const goal = target.p.clone().add(lead).add(err).add(new V3(0, -0.13, 0));
            if (goTo(mouth, goal, jv, dt) < 0.015) { phase = 'lift'; pt = 0; }
          } else {
            const goal = target.p.clone().add(lead).add(err).add(new V3(0, 0.07, 0));
            goTo(mouth, new V3(goal.x, mouth.y, goal.z), jv * 0.5, dt);
            mouth.y = Math.min(goal.y, mouth.y + P.lift * dt);
            if (mouth.y >= goal.y - 0.002 && pt > 0.4) { phase = 'pick'; pt = 0; wait = 0.2; }   // it slipped past the rim
          }
        }
      } else if (phase === 'hold') {
        // keep sweeping up a little so it sits deep in the jar
        const inside = this.flies.find(f => f.state === 'jar');
        if (inside && this._inJ(this.jarFrame(), inside.p).y > JM - 0.08 && pt < 0.5) mouth.y += P.lift * dt;
        if (!this.flies.some(f => f.state === 'jar')) { phase = sealedAt >= 0 ? 'rest' : 'pick'; pt = 0; wait = P.pause; lidGo = false; sealedAt = -1; }
      } else if (phase === 'rest') { if (pt > wait) { phase = 'pick'; pt = 0; wait = 0; } }
      // the lid hand
      lidT += dt;
      if (lidGo && lidT > P.react) {
        goTo(lidC, mouth.clone().add(lidErr).add(new V3(0, 0.008, 0)), P.lidV, dt);
        if (this.shut && sealedAt < 0) sealedAt = this.rt;
      } else goTo(lidC, lidRest, P.lidV, dt);
      if (sealedAt >= 0 && this.rt - sealedAt > 0.3) lidGo = false;
      const jp = mouth.clone().sub(new V3(0, JM, JZ)), lp = lidC.clone().sub(new V3(0, LID_Y, 0));
      h.pos.copy(this.kit.toWorld(jp)); h.quat.copy(Q0); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      hl.pos.copy(this.kit.toWorld(lp)); hl.quat.copy(Q0); hl.aimPos.copy(hl.pos); hl.aimQuat.copy(hl.quat);
      void hj;
      return false;
    });
  }
}

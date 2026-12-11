// TEA CEREMONY: a low tea table on a woven mat, a round iron kettle on its trivet and a few small tea cups, each with a
// thin painted line inside. Lift the kettle by its arched handle and tip it forward: tea runs from the spout in a real
// arcing stream. Fill every cup to its line, then set the kettle down (let go) to finish.
// Real-life trick (pouring tea, or anything from a spout): the stream leaves the spout with speed, so it lands a little
// in front of where the spout points; bring the spout close over the cup so it falls a short way, start slowly, and
// tip back a moment before the line, because tea is still on its way down when you stop. A full kettle pours at a
// small tilt; as it empties you have to tip it further.
// Here: how fast the tea runs follows how far you tilt past the point where it starts (that point moves as the kettle
// empties). The stream is a ballistic arc from the spout tip (faster when you tip further), worked out every frame:
// where it meets a cup's mouth, the cup fills; anywhere else is spilled. Dropped from high above a cup, some of it
// splashes out; a cup filled past its brim overflows. Nothing is random.
// Points: each cup is worth an equal share of 99 by how close it ends to its line; spilled tea costs points.
// ACE: every cup at the line (within a hair) and nothing spilled.
// Layouts: In a Row (four cups along the table), Steps (four cups on little stands of different heights, each with its
// line painted at its own level: some sit high near the spout, some low so the stream falls further), Turning Tray
// (four cups on a round tray that turns slowly: follow the cup as you pour).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { ZenDecor } from './zen-decor.js';

const STAND = 0.35;
const TY = 0.76, TZ = STAND - 0.62;            // table top, table centre z
const CR = 0.032, CH = 0.056, LINE = 0.75;     // cup inner radius, inner height, the painted line (fraction)
const SPOUT0 = new V3(0, -0.12, -0.075), SPOUT1 = new V3(0, -0.078, -0.165);   // spout base and tip in the kettle's frame
const BOTTOM = 0.192;                          // handle grip to the kettle's base
const RMAX = 0.62, TILT_SPAN = 32 * Math.PI / 180;   // cups a second at full pour; tilt past the start for full pour
const SPLASH_H = 0.2, OVER = 1.04, ROUND = 50, BEADS = 16;
const LAYOUTS = [
  { name: 'In a Row', cups: [[-0.24, 0, 0], [-0.08, 0, 0], [0.08, 0, 0], [0.24, 0, 0]] },
  { name: 'Steps', cups: [[-0.24, 0, 0.05, 0.6], [-0.08, 0, 0.15, 0.85], [0.08, 0, 0, 0.5], [0.24, 0, 0.1, 0.75]] },
  { name: 'Turning Tray', tray: 0.175, spin: 0.16, cups: [0, 1, 2, 3].map(i => [Math.sin((i + 0.5) / 4 * Math.PI * 2) * 0.175, Math.cos((i + 0.5) / 4 * Math.PI * 2) * 0.175, 0]) },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted pourers: where the stream lands off the cup's middle (m), how high the spout is held over the cup (m), how fast
// they pour (fraction of full), stopping error (cup fractions), whether they allow for the tea still falling (0..1),
// how far behind a moving cup their hand is (s), a slow sway of the hand (m)
const BOT = { aim: [0.013, 0.009, 0.0035], high: [0.15, 0.11, 0.075], pour: [0.75, 0.6, 0.5], stop: [0.11, 0.06, 0.03], allow: [0.1, 0.75, 1], lag: [0.4, 0.25, 0.12], sway: [0.008, 0.004, 0.0018] };

export default class TeaPour extends Booth {
  static info = {
    id: 'teapour', name: 'Tea Ceremony', icon: 'kettle',
    how: 'Lift the kettle and tip it to pour. Fill each cup to its painted line, then set the kettle down.', ace: 'Every cup at the line and nothing spilled',
    tip: 'Hold the spout low over the cup, pour slowly, and tip back just before the line.',
    items: 1, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    const sand = p.sand ?? p.cream, dark = c => new THREE.Color(c).multiplyScalar(0.84).getHex();
    // ---- the mat, the low table, a paper screen behind, a lantern and a little vase with one branch
    k.cyl(1.15, 1.18, 0.03, [0, 0.115, TZ + 0.1], sand, { seg: 40, ground: false });
    k.box(1.3, 0.02, 1.0, [0, 0.135, TZ + 0.25], p.cream, { ground: false });
    for (let i = 0; i < 8; i++) k.box(1.28, 0.003, 0.006, [0, 0.146, TZ - 0.2 + i * 0.12], dark(p.cream), { ground: false, shade: 0 });
    k.box(1.0, 0.04, 0.55, [0, TY - 0.02, TZ], p.wood, { collide: true, mat: 'wood' });
    for (const [x, z] of [[-0.44, -0.22], [0.44, -0.22], [-0.44, 0.22], [0.44, 0.22]]) k.box(0.06, TY - 0.18, 0.06, [x, (TY - 0.18) / 2 + 0.14, TZ + z], dark(p.wood), {});
    for (let i = 0; i < 4; i++) {
      const x = -0.75 + i * 0.5;
      k.box(0.5, 1.2, 0.02, [x, 0.75, TZ - 0.55], p.cloth2, {});
      for (const y of [0.4, 0.75, 1.1]) k.box(0.5, 0.012, 0.025, [x, y, TZ - 0.54], p.wood, {});
      k.box(0.02, 1.2, 0.03, [x - 0.25, 0.75, TZ - 0.54], p.wood, {});
    }
    k.cyl(0.006, 0.006, 0.4, [0.75, 1.75, TZ - 0.35], p.dark, { seg: 4 });
    // ---- round six: the zen garden behind the screen (gate, raked sand, bamboo, the Jupiter window), trim on the table
    const zd = new ZenDecor(this, 4501 + this.variant);
    zd.zenBack({ rocks: [[-0.5, -1.72, 0.13], [0.45, -1.62, 0.1]], moon: { my: 1.45, mr: 0.3, h: 1.35 } });
    zd.trim({ y: TY - 0.05, z: TZ + 0.285, x0: -0.48, x1: 0.48 });
    zd.stepStones([[-0.62, 0.36, 0.11], [0.62, 0.3, 0.1]]);
    zd.paperLantern(0.75, 1.43, TZ - 0.35, 1.15, p.bulb);
    k.cyl(0.03, 0.04, 0.14, [-0.4, TY + 0.07, TZ - 0.2], p.trim, { seg: 10 });
    k.cyl(0.004, 0.004, 0.32, [-0.4, TY + 0.28, TZ - 0.2], p.wood, { seg: 4, rot: [0, 0, 0.2] });
    for (const [dx, dy] of [[-0.05, 0.4], [-0.02, 0.36], [-0.06, 0.33]]) k.sphere(0.018, [-0.4 + dx, TY + dy, TZ - 0.2], p.pink, { seg: 8 });
    // the kettle's trivet: a ring of iron on three feet at the front middle of the table
    k.torus(0.07, 0.008, [0, TY + 0.025, TZ + 0.19], p.metal, { rot: [Math.PI / 2, 0, 0], seg: 24 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; k.cyl(0.006, 0.006, 0.025, [Math.cos(a) * 0.07, TY + 0.012, TZ + 0.19 + Math.sin(a) * 0.07], p.metal, { seg: 5 }); }
    k.colBox(0.16, 0.03, 0.16, [0, TY + 0.015, TZ + 0.19], null, 'metal');

    // ---- the cups: in a group (it turns on Turning Tray), on stands for Steps; tea inside each, a painted line
    this.cupG = new THREE.Group(); this.cupG.position.set(0, 0, TZ - 0.03); this.root.add(this.cupG);
    const parts = [];
    if (L.tray) {
      parts.push({ geom: new THREE.CylinderGeometry(L.tray + 0.06, L.tray + 0.065, 0.02, 32), color: p.trim, pos: [0, TY + 0.01, 0] });
      parts.push({ geom: new THREE.TorusGeometry(L.tray + 0.06, 0.008, 5, 32), color: dark(p.trim), pos: [0, TY + 0.02, 0], rot: [Math.PI / 2, 0, 0] });
    }
    const base = L.tray ? TY + 0.02 : TY;
    this.cups = L.cups.map(([x, z, h, line], i) => {
      const by = base + h;
      if (h > 0) parts.push({ geom: new THREE.CylinderGeometry(0.05, 0.055, h, 14), color: i % 2 ? p.wood : dark(p.wood), pos: [x, base + h / 2, z] });
      parts.push({ geom: new THREE.LatheGeometry([[0.02, 0], [0.03, 0.004], [CR + 0.004, CH * 0.6], [CR + 0.006, CH + 0.004], [CR, CH + 0.004], [CR - 0.002, CH * 0.6], [0.0, 0.006]].map(([r, y]) => new THREE.Vector2(r, y)), 20), color: i % 2 ? p.cream : p.white, pos: [x, by, z] });
      parts.push({ geom: new THREE.TorusGeometry(CR - 0.0005, 0.0013, 3, 20), color: p.trim, pos: [x, by + 0.006 + (line ?? LINE) * (CH - 0.002), z], rot: [Math.PI / 2, 0, 0] });
      const tea = new THREE.Mesh(new THREE.CylinderGeometry(CR - 0.001, CR * 0.75, 1, 16).translate(0, 0.5, 0), this.teaMat || (this.teaMat = new THREE.MeshLambertMaterial({ color: new THREE.Color(p.green).lerp(new THREE.Color(p.yellow), 0.45) })));
      tea.position.set(x, by + 0.006, z); tea.visible = false; this.cupG.add(tea);
      return { i, x, z, by, rim: by + CH + 0.004, tea, fill: 0, line: line ?? LINE };
    });
    this.cupG.add(new THREE.Mesh(merged(parts), this.game.material(0, 'vertex')));
    // ---- the stream: beads of tea along its arc
    this.beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshPhongMaterial({ color: new THREE.Color(p.green).lerp(new THREE.Color(p.yellow), 0.5), transparent: true, opacity: 0.85, shininess: 80 }), BEADS);
    this.beads.frustumCulled = false; this.beads.count = 0; this.root.add(this.beads);
    this.t = 0;
    this._reset();
  }

  // ------------------------------------------------------------------ the kettle (a tool)
  makeItem() {
    const p = this.pal, iron = new THREE.Color(p.dark).lerp(new THREE.Color(p.trim), 0.25).getHex();
    const dir = SPOUT1.clone().sub(SPOUT0), len = dir.length();
    const geo = merged([
      { geom: new THREE.SphereGeometry(0.082, 20, 14), color: iron, pos: [0, -0.125, 0], scale: [1, 0.82, 1] },
      { geom: new THREE.CylinderGeometry(0.05, 0.055, 0.012, 16), color: iron, pos: [0, -0.06, 0] },
      { geom: new THREE.SphereGeometry(0.012, 8, 6), color: p.gold, pos: [0, -0.05, 0] },
      { geom: new THREE.CylinderGeometry(0.009, 0.016, len, 10), color: iron, pos: SPOUT0.clone().add(SPOUT1).multiplyScalar(0.5).toArray(), rot: [Math.atan2(dir.z, dir.y), 0, 0] },
      { geom: new THREE.TorusGeometry(0.07, 0.007, 6, 18, Math.PI), color: p.wood, pos: [0, -0.07, 0], rot: [0, Math.PI / 2, 0] },
      { geom: new THREE.CylinderGeometry(0.012, 0.012, 0.07, 10), color: p.cloth1, pos: [0, 0, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.05, 0.05, 0.008, 16), color: iron, pos: [0, -0.19, 0] },
      // round six: the iron kettle's hobnail pattern (two rows, clear of the spout), a rim band, the handle's lugs
      ...[0.28, 0.6].flatMap((lat, row) => [...Array(16)].map((_, j) => (j + row * 0.5) / 16 * Math.PI * 2).filter(az => Math.abs(Math.atan2(Math.sin(az + Math.PI / 2), Math.cos(az + Math.PI / 2))) > 0.45).map(az => ({ geom: new THREE.SphereGeometry(0.0055, 6, 4), color: new THREE.Color(iron).multiplyScalar(1.25).getHex(), pos: [Math.cos(lat) * Math.cos(az) * 0.081, -0.125 + Math.sin(lat) * 0.081 * 0.82, Math.cos(lat) * Math.sin(az) * 0.081] }))),
      { geom: new THREE.TorusGeometry(0.056, 0.004, 4, 20), color: p.gold, pos: [0, -0.066, 0], rot: [Math.PI / 2, 0, 0] },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.012, 0.022, 0.012), color: iron, pos: [0, -0.072, s * 0.068] })),
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, TY + 0.03 + BOTTOM, TZ + 0.19], [{ type: 'ball', r: 0.075, pos: new V3(0, -0.12, 0) }], { mat: 'metal', mass: 0.8 });
    this.tool = this.item(t, { kind: 'kettle', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.12 });
    return this.tool;
  }
  _buildTray() { return new THREE.Group(); }
  slotPos() { return this.kit.toWorld([0, TY + 0.031 + BOTTOM, TZ + 0.19]); }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }

  // ------------------------------------------------------------------ a turn
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this._reset();
    this.detail = '';
  }
  _reset() {
    this.W0 = this.cups.reduce((s, c) => s + c.line, 0) * 1.3; this.W = this.W0;
    this.spill = 0; this.ended = false; this.poured = 0; this.wasHeld = false; this.rate = 0; this.started = -1; this.lastSay = -9; this.splashT = 0;
    this.cupG.rotation.y = 0;
    for (const c of this.cups) { c.fill = 0; c.tea.visible = false; }
    this.beads.count = 0;
  }
  // a cup's mouth centre (booth-local) now, or `ahead` seconds from now on the turning tray
  cupAt(c, ahead = 0) {
    const a = (this.cupG.rotation.y || 0) + (this.L.spin || 0) * ahead, s = Math.sin(a), co = Math.cos(a);
    return new V3(c.x * co + c.z * s, c.rim, TZ - 0.03 - c.x * s + c.z * co);
  }
  // the kettle's pose (booth-local position and rotation)
  _pose() {
    const it = this.tool, p = new V3(), q = new Q();
    if (it.state === 'held' && it.hand) it._target(it.hand, p, q); else { p.copy(it.position); q.copy(it.quaternion); }
    return { p: p.applyMatrix4(this.inv), q: this.invQ.clone().multiply(q) };
  }
  startTilt() { return (14 + 28 * (1 - this.W / this.W0)) * Math.PI / 180; }
  // the stream for a pose: exit point and velocity (booth-local), rate (cups a second)
  stream(pose) {
    const fwd = new V3(0, 0, -1).applyQuaternion(pose.q), tilt = Math.asin(clamp(-fwd.y, -1, 1));
    const f = this.W > 0 ? clamp((tilt - this.startTilt()) / TILT_SPAN, 0, 1) : 0;
    const tip = SPOUT1.clone().applyQuaternion(pose.q).add(pose.p);
    const dir = SPOUT1.clone().sub(SPOUT0).normalize().applyQuaternion(pose.q);
    return { tip, vel: dir.multiplyScalar(0.25 + 0.75 * f), rate: RMAX * Math.pow(f, 1.3), f };
  }
  // where a stream meets height y (booth-local), or null if it never comes down to it
  landing(s, y) {
    const v = s.vel, dy = s.tip.y - y, disc = v.y * v.y + 2 * 9.81 * dy;
    if (disc < 0) return null;
    const t = (v.y + Math.sqrt(disc)) / 9.81;
    return { p: new V3(s.tip.x + v.x * t, y, s.tip.z + v.z * t), t, h: dy };
  }

  tick(dt) {
    this.t += dt;
    const it = this.tool, held = it.state === 'held' && !!it.hand, play = this.state === 'play' && !this.ended;
    if (this.L.spin && play && this.started >= 0) this.cupG.rotation.y += this.L.spin * dt;
    this.cupG.updateMatrixWorld(true);
    let s = null, hit = null, land = null;
    if (held) {
      this.wasHeld = true;
      s = this.stream(this._pose());
      if (s.rate > 0 && play) {
        if (this.started < 0) this.started = this.turnTime;
        for (const c of this.cups) {          // the highest cup mouth the stream falls into
          const l = this.landing(s, c.rim);
          if (l && l.t > 0 && Math.hypot(l.p.x - this.cupAt(c).x, l.p.z - this.cupAt(c).z) < CR - 0.002 && (!hit || c.rim > hit.rim)) { hit = c; land = l; }
        }
        const v = Math.min(this.W, s.rate * dt);
        this.W -= v; this.poured += v;
        if (hit) {
          const splash = clamp((land.h - SPLASH_H) / 0.2, 0, 0.5) * v;
          hit.fill += v - splash; this.spill += splash;
          if (hit.fill > OVER) { this.spill += hit.fill - OVER; hit.fill = OVER; }
          if (splash > 0 && this.t - this.splashT > 0.25) { this.splashT = this.t; this.game.fx?.burst?.('splash', this.kit.toWorld(land.p), this.pal.white, 0.25); }
          if (Math.floor(this.t * 12) !== Math.floor((this.t - dt) * 12)) it.hand.pulse(0.06 + 0.12 * s.f, 12);
        } else {
          this.spill += v;
          land = this.landing(s, TY);
          if (this.t - this.splashT > 0.3 && land) { this.splashT = this.t; this.game.fx?.burst?.('splash', this.kit.toWorld(land.p), this.pal.white, 0.3); this.game.audio?.play('drip', { pos: this.kit.toWorld(land.p), strength: 0.4 }); }
          if (this.spill > 0.08 && this.t - this.lastSay > 3) { this.lastSay = this.t; this.game.fx?.say?.('Spilling!', this.kit.toWorld([0, 1.15, TZ])); }
        }
        this.rate = s.rate;
      } else this.rate = 0;
      if (play && this.W <= 0 && this.poured > 0) this._end('The kettle is empty');
    } else {
      this.rate = 0;
      // set the kettle down (let go) once you've poured: the ceremony ends
      if (play && this.wasHeld && this.poured > 0.02) this._end();
      this.wasHeld = false;
    }
    if (play && this.started >= 0 && this.turnTime - this.started > ROUND) this._end('Time for tea');
    this._draw(s, hit, land);
  }
  idleTick() { this._draw(null); }

  _draw(s, hit, land) {
    for (const c of this.cups) { c.tea.visible = c.fill > 0.01; c.tea.scale.set(1, Math.max(0.001, c.fill * (CH - 0.002)), 1); }
    if (!s || this.rate <= 0) { this.beads.count = 0; return; }
    const end = land || this.landing(s, TY), T = end ? end.t : 0.3, m = new THREE.Matrix4(), q = new Q(), r = 0.003 + 0.004 * s.f;
    for (let i = 0; i < BEADS; i++) {
      const t = T * (i + 0.5) / BEADS;
      m.compose(new V3(s.tip.x + s.vel.x * t, s.tip.y + s.vel.y * t - 4.905 * t * t, s.tip.z + s.vel.z * t), q, new V3(r, r * 1.6, r));
      this.beads.setMatrixAt(i, m);
    }
    this.beads.count = BEADS; this.beads.instanceMatrix.needsUpdate = true;
    void hit;
  }

  _score() {
    const n = this.cups.length;
    const q = this.cups.reduce((t, c) => t + Math.pow(clamp(1 - Math.abs(c.fill - c.line) / 0.2, 0, 1), 2), 0) / n;
    return Math.max(0, Math.min(99, Math.round(99 * q - 30 * this.spill)));
  }
  _end(msg = '') {
    if (this.ended) return;
    this.ended = true;
    const total = this._score(), at = this.kit.toWorld([0, 1.1, TZ]);
    if (total > 0) this.award(total, '', at);
    const good = this.cups.filter(c => Math.abs(c.fill - c.line) <= 0.05).length;
    this.detail = `${good} of ${this.cups.length} cups at the line${this.spill > 0.02 ? `, ${Math.round(this.spill * 100)}% of a cup spilled` : ''}`;
    if (good === this.cups.length && this.spill <= 0.02) {
      this.makeAce(at);
      this.game.fx?.burst?.('sparkle', this.kit.toWorld([0, TY + 0.15, TZ]), this.pal.gold);
      this.detail = 'A perfect ceremony! ' + this.detail;
    } else if (msg) this.game.fx?.say?.(msg, at);
    for (const c of this.cups) if (Math.abs(c.fill - c.line) <= 0.05) this.game.fx?.burst?.('sparkle', this.kit.toWorld(this.cupAt(c)), this.pal.bulb2, 0.3);
    this.later(1.0, () => this.clear());
  }
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    this.beads.count = 0;
    super.finish();
  }
  aimTargets() { return this.cups.map(c => this.kit.toWorld(this.cupAt(c))); }

  // ------------------------------------------------------------------ a scripted pourer
  // Lifts the kettle, and for each cup in turn: brings the spout over it (with the stream's carry allowed for), tips it
  // to their pouring speed, watches the tea rise, tips back near the line (early by the tea still falling, if they know
  // to), then sets the kettle down after the last cup. Aim, height, stopping and following a moving cup come from skill.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    await d.grab(side, this.tool, this.kit.toWorld([0, TY + 0.35, TZ + 0.25]));
    const qFor = tilt => this.rootQ.clone().multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), -tilt));
    const TB = 0.3;                                         // time to tip back
    for (const c of this.cups) for (let tries = 0; tries < 3 && c.fill < c.line - 0.12; tries++) {
      if (!alive()) return;
      const err = new V3(g() * P.aim, 0, g() * P.aim).multiplyScalar(tries ? 0.5 : 1), high = P.high * (0.85 + 0.3 * rnd()), stopErr = g() * P.stop;
      const f = clamp(P.pour + g() * 0.08, 0.25, 1), ph = rnd() * 6.3;
      let phase = 'over', tl = 0, t0 = 0, seen = 0, seenT = 0;   // seen: the fill they last saw rise
      await d.custom(side, (h, t, dt) => {
        if (!alive()) return true;
        const tilt0 = this.startTilt();
        const want = phase === 'over' ? tilt0 - 0.12 : phase === 'pour' ? tilt0 + TILT_SPAN * Math.pow(Math.min(1, (t - t0) / 0.4), 1) * f : Math.max(tilt0 - 0.15, tl - (t - t0) / TB * (TILT_SPAN * f + 0.15));
        if (phase === 'pour') tl = want;
        const q = this.invQ.clone().multiply(qFor(want));
        // where the stream would land with the kettle's grip at the origin, at this cup's mouth height + high
        const pose = { p: new V3(0, 0, 0), q };
        const tgt = this.cupAt(c, -P.lag).add(err);
        // they watch the stream and keep it on the cup (before it runs: where they expect it to fall)
        const qs = this.invQ.clone().multiply(qFor(phase === 'over' ? tilt0 + TILT_SPAN * f * 0.6 : Math.max(want, tilt0 + 0.03)));
        const sTry = this.stream({ p: new V3(), q: qs });
        pose.p.set(0, tgt.y + high - sTry.tip.y, 0);
        const l = this.landing(this.stream({ p: pose.p.clone(), q: qs }), tgt.y);
        const off = l ? l.p.clone().sub(pose.p) : new V3();
        pose.p.set(tgt.x - off.x + P.sway * Math.sin(1.7 * t + ph), tgt.y + high - sTry.tip.y, tgt.z - off.z + P.sway * Math.sin(2.3 * t));
        const wp = this.kit.toWorld(pose.p);
        if (phase === 'over') {
          // glide over (a short move), then start
          const k = clamp(dt * 6, 0, 1);
          h.pos.lerp(wp, k); h.quat.slerp(qFor(want), k);
          if (h.pos.distanceTo(wp) < 0.012 && t > 0.4) { phase = 'pour'; t0 = t; }
        } else {
          h.pos.copy(wp); h.quat.copy(qFor(want));
          if (phase === 'pour') {
            const ahead = this.rate * TB * 0.5 * P.allow;   // tea still to come while tipping back
            if (c.fill > seen + 0.002) { seen = c.fill; seenT = t; }
            // the tea isn't going in (they see it splash on the table): tip back and try again
            const missing = t - t0 > 0.6 && t - seenT > 0.45;
            if (c.fill >= c.line - ahead + stopErr || missing || t - t0 > 6) { phase = 'back'; t0 = t; }
          } else if (want <= tilt0 - 0.14) return true;
        }
        h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        return false;
      });
    }
    if (!alive()) return;
    await d.move(side, this.slotPos().add(new V3(0, 0.03, 0)), 0.6, this.rootQ);
    await d.set(side, 'grip', 0);
  }
}

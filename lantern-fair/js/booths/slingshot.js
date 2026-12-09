// SLINGSHOT GALLERY: a wooden slingshot and five soft balls; painted tin targets ride slowly along a rail and flip down
// when you hit them.
// Hold the slingshot in one hand (grip). With the other hand take a ball from the bowl, bring it to the pouch between
// the bands (it clicks in), pull straight back and let go. The further you pull, the faster it flies: the bands stretch.
// Real-life trick: hold the frame still and the draw the same every time; then only your aim changes. And lead a moving
// target: by the time the ball gets there, the target has moved on. A short pull drops, so aim a little high.
// Hits are judged along the ball's path, so a fast ball never skips through a target.
// Points: each tin target 22 (the small ones 28). ACE: knock down the SHOOTING STAR, a little gold star that zips across
// its own track every few seconds (on the same timetable for everyone).
// Layouts: One Rail (one rail of tins drifting past, the star above it), Two Rails (a low rail and a high one moving
// opposite ways, the star in between), Pop-Ups (tins that pop up and hide on a fixed rhythm; the star pops up briefly).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { Booth, botNoise } from './base.js';
import { velForSpeed, assist } from '../core/throw.js';

const BR = 0.022, BM = 0.03;                                    // soft ball
const TIP = 0.042, FORK_Y = 0.1;                                // slingshot: prong tips at (±TIP, FORK_Y, 0)
const POUCH0 = new V3(0, FORK_Y, 0.035), BRACE = 0.035;         // pouch at rest; its distance from the fork
const MAX_DRAW = 0.42, MIN_DRAW = 0.05, V_MIN = 4, V_MAX = 15;  // draw (m) -> speed (m/s)
const LOAD_R = 0.1;                                             // how close a held ball must come to the pouch to load
const speedFor = d => V_MIN + (V_MAX - V_MIN) * clamp(d / MAX_DRAW, 0, 1);
const drawFor = s => clamp((s - V_MIN) / (V_MAX - V_MIN), 0, 1) * MAX_DRAW;
// The controller's pointing ray relative to its grip (2026-12-09 precision pass). On a headset people point with the ray;
// the grip pose runs along the handle (tilted), so the frame faces where the controller points, fork up. The tests and
// the desktop have no separate ray (identity), so the bots and the PC controls behave as before.
const aimRel = (game, h, out = new Q()) => game.input.mode === 'xr' && h?.connected ? out.copy(h.quat).invert().multiply(h.aimQuat).normalize() : out.identity();
const PTS = 22, PTS_SMALL = 28;
const FLIP = 0.28;                                              // seconds to flip down
const lookQ = (dir, up = new V3(0, 1, 0)) => {
  const z = dir.clone().normalize().negate();
  let x = new V3().crossVectors(up, z); if (x.lengthSq() < 1e-8) x = new V3(1, 0, 0); x.normalize();
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V3().crossVectors(z, x), z));
};

// rails: y, z, speed (m/s, + moves right), half length; targets: [offset along the rail, radius, kind]
// comet: the shooting star's track (height, depth, speed m/s, how often it comes round (s), first pass at)
const LAYOUTS = [
  { name: 'One Rail', rails: [{ y: 1.25, z: -3.1, v: 0.2, hl: 1.0, t: [[0, 0.125], [0.33, 0.125], [0.66, 0.09, 'small'], [0.99, 0.125], [1.32, 0.125], [1.65, 0.125], [1.98, 0.125]] }],
    comet: { y: 1.62, z: -3.3, v: 1.0, period: 9, at: 1.5, rad: 0.025 } },
  { name: 'Two Rails', rails: [
    { y: 1.02, z: -2.9, v: 0.18, hl: 1.0, t: [[0, 0.135], [0.464, 0.135], [0.928, 0.135], [1.392, 0.135], [1.856, 0.135]] },
    { y: 1.62, z: -3.3, v: -0.24, hl: 1.0, t: [[0, 0.11], [0.77, 0.09, 'small'], [1.54, 0.11]] },
  ], comet: { y: 1.33, z: -3.6, v: -1.0, period: 9, at: 2.0, rad: 0.025 } },
  { name: 'Pop-Ups', pops: { y: 1.3, z: -3.1, period: 9, xs: [-0.75, -0.45, -0.15, 0.15, 0.45, 0.75],
    // [post, up at (s into the cycle), up for (s), radius, kind]
    t: [[0, 0.0, 2.8, 0.125], [3, 0.8, 2.8, 0.125], [5, 1.8, 2.6, 0.12], [1, 3.0, 2.8, 0.125], [4, 4.2, 2.4, 0.09, 'small'], [2, 5.4, 2.8, 0.125], [3, 6.2, 1.0, 0.034, 'gold'], [0, 6.8, 2.2, 0.12], [1, 2.4, 1.0, 0.034, 'gold']] } },
];

export default class SlingshotGallery extends Booth {
  static info = {
    id: 'slingshot', name: 'Slingshot Gallery', icon: 'slingshot',
    how: 'Load a ball in the pouch, pull back, let go. Knock the tins down.', ace: 'Knock down the little gold star',
    items: 5, shell: { lane: true, w: 2.8, d: 4.6, counter: false },
    settleMax: 4,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.qW = k.quatWorld([0, 0, 0]);
    this.tins = [];
    // ---- a low net behind everything (catches balls without hiding the sky), on painted posts
    const nz = -4.1, nh = 1.25;
    k.colBox(2.7, nh + 0.6, 0.04, [0, (nh + 0.6) / 2 + 0.1, nz], null, 'cloth');
    for (let i = 0; i <= 18; i++) k.box(0.008, nh, 0.008, [-1.35 + i * 0.15, 0.1 + nh / 2 + 0.3, nz], p.cream, { ground: false });
    for (let i = 0; i <= 8; i++) k.box(2.7, 0.008, 0.008, [0, 0.4 + i * nh / 8, nz], p.cream, { ground: false });
    for (const s of [-1, 1]) { k.cyl(0.035, 0.04, nh + 0.5, [s * 1.38, (nh + 0.5) / 2 + 0.1, nz], p.post, { seg: 8 }); k.sphere(0.05, [s * 1.38, nh + 0.66, nz], p.bulb, { glow: true, seg: 8 }); }
    k.box(2.7, 0.04, 0.6, [0, 0.12, nz + 0.3], p.dark, { collide: true, mat: 'felt' });   // a felt strip where balls land
    // ---- rails or pop-up posts
    if (L.rails) for (const r of L.rails) this.buildRail(r);
    if (L.pops) this.buildPops(L.pops);
    if (L.comet) this.buildComet(L.comet);
    // ---- the stand for the slingshot (on the other side from the ball bowl)
    this.stand = new THREE.Group();
    const sk = new Kit(this.game, this.stand, this);
    sk.cyl(0.025, 0.03, 0.7, [0, 0.35, 0], p.post, { seg: 8 });
    sk.box(0.12, 0.03, 0.1, [0, 0.71, 0], p.wood);
    sk.box(0.035, 0.06, 0.035, [0, 0.75, 0], p.trim);
    sk.commit();
    this.root.add(this.stand);
    this.stand.position.copy(this.standLocal());
    this.balls = [];
    this.loaded = null; this.loadHand = null; this.lastDraw = 0;
    this.items.push(this.makeSling());
    this.sling.index = 0;
    this.onStep((dt, t) => this.step(dt, t));
  }

  // a rail: a beam with bulbs, little houses at both ends where the tins turn round, and its targets
  buildRail(r) {
    const k = this.kit, p = this.pal, y0 = r.y - 0.24;
    k.box(2 * r.hl + 0.5, 0.05, 0.06, [0, y0, r.z], p.trim);
    k.box(2 * r.hl + 0.5, 0.012, 0.064, [0, y0 + 0.03, r.z], p.gold);
    for (let i = 0; i <= 10; i++) k.sphere(0.014, [-r.hl - 0.2 + i * (2 * r.hl + 0.4) / 10, y0 - 0.04, r.z + 0.035], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    for (const s of [-1, 1]) {
      const x = s * (r.hl + 0.16);
      k.box(0.3, 0.42, 0.22, [x, r.y - 0.02, r.z], p.cloth1);
      k.cone(0.24, 0.16, [x, r.y + 0.27, r.z], p.trim, { seg: 4, rot: [0, Math.PI / 4, 0] });
      k.box(0.1, 0.16, 0.01, [x, r.y - 0.05, r.z + 0.115], p.dark);
      k.cyl(0.025, 0.03, y0, [x, y0 / 2, r.z], p.post, { seg: 8 });
    }
    r.t.forEach(([off, rad, kind]) => this.tins.push(this.makeTin({ rail: r, off, rad, kind: kind || 'big' })));
  }
  // the shooting star's track: a thin gold wire with lamps, a little cloud at each end it hides behind
  buildComet(C) {
    const k = this.kit, p = this.pal, hl = 1.15;
    k.cyl(0.005, 0.005, 2 * hl + 0.3, [0, C.y - 0.07, C.z], p.gold, { rot: [0, 0, Math.PI / 2], seg: 5 });
    for (let i = 0; i <= 12; i++) k.sphere(0.011, [-hl - 0.1 + i * (2 * hl + 0.2) / 12, C.y - 0.085, C.z], i % 2 ? p.bulb2 : p.bulb, { glow: true, seg: 5 });
    for (const s of [-1, 1]) {
      for (const [dx, dy, r] of [[0, 0, 0.11], [0.08, 0.04, 0.08], [-0.08, 0.03, 0.08]]) k.sphere(r, [s * (hl + 0.08) + dx, C.y + dy, C.z], p.white, { seg: 10, scale: [1.2, 0.85, 0.7] });
      k.cyl(0.015, 0.015, C.y - 0.1, [s * (hl + 0.08), (C.y - 0.1) / 2, C.z - 0.05], p.post, { seg: 6 });
    }
    this.tins.push(this.makeTin({ comet: C, rad: C.rad, kind: 'gold' }));
  }
  buildPops(P) {
    const k = this.kit, p = this.pal;
    // a skirt board the tins hide behind, and a post for each slot
    k.box(2.0, 0.5, 0.05, [0, P.y - 0.42, P.z + 0.12], p.cloth1);
    k.stripes(1.96, 0.36, 0.01, 10, [0, P.y - 0.42, P.z + 0.15], [p.cloth1, p.cloth2]);
    k.box(2.04, 0.04, 0.07, [0, P.y - 0.16, P.z + 0.12], p.gold);
    for (const s of [-1, 1]) k.cyl(0.03, 0.035, P.y, [s * 1.02, P.y / 2, P.z + 0.12], p.post, { seg: 8 });
    for (const x of P.xs) k.box(0.03, P.y - 0.6, 0.03, [x, (P.y - 0.6) / 2, P.z - 0.03], p.post);
    P.t.forEach(([post, at, dur, rad, kind]) => this.tins.push(this.makeTin({ pop: P, x: P.xs[post], at, dur, rad, kind: kind || 'big' })));
  }

  // a tin target: a painted plate on a short stem, a kinematic body moved by the booth
  makeTin(def) {
    const p = this.pal, r = def.rad, gold = def.kind === 'gold';
    const face = [p.red, p.blue, p.green, p.purple, p.teal][this.tins.length % 5];
    const parts = [];
    if (gold) {
      const sh = new THREE.Shape();
      for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.5 : r * 1.15; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: false }); g.translate(0, 0, -0.004);
      parts.push({ geom: g, color: p.gold });
    } else {
      parts.push({ geom: new THREE.CylinderGeometry(r, r, 0.008, 28), color: p.metal, rot: [Math.PI / 2, 0, 0] });
      parts.push({ geom: new THREE.CylinderGeometry(r * 0.82, r * 0.82, 0.01, 28), color: p.white, rot: [Math.PI / 2, 0, 0] });
      parts.push({ geom: new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.012, 24), color: face, rot: [Math.PI / 2, 0, 0] });
      parts.push({ geom: new THREE.CylinderGeometry(r * 0.2, r * 0.2, 0.014, 16), color: def.kind === 'small' ? p.gold : p.white, rot: [Math.PI / 2, 0, 0] });
    }
    parts.push({ geom: new THREE.BoxGeometry(0.016, 0.2, 0.012), color: p.dark, pos: [0, -r - 0.1, -0.004] });
    const t = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), [0, 0, 0], [{ type: 'cyl', r: r * 0.95, hh: 0.006, quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }], { kind: 'kinematic', mat: 'tin' });
    Object.assign(t, def, { down: false, flipT: -1 });
    // the base resets and watches targets: these are moved by the booth, so reset = stand back up, moving = mid-flip
    t.reset = () => { t.down = false; t.flipT = -1; this.placeTin(t, this.galleryTime(), true); };
    t.moving = () => t.flipT >= 0 && t.flipT < FLIP;
    this.targets.push(t);
    return t;
  }
  galleryTime() { return this.game.phys.time - (this.t0 || 0); }
  // where a tin is at gallery time s (booth-local centre of the plate), and whether it is showing
  tinPose(t, s) {
    if (t.comet) {
      const C = t.comet, c = ((s - C.at) % C.period + C.period) % C.period, run = 2.5 / Math.abs(C.v);
      const u = Math.min(c, run) * Math.abs(C.v) - 1.25;
      return { p: new V3(Math.sign(C.v) * u, C.y, C.z), up: c < run && Math.abs(u) < 1.02 };
    }
    if (t.rail) {
      const r = t.rail, L = 2 * r.hl + 0.32, u = ((t.off + r.v * s) % L + L) % L;
      return { p: new V3(-r.hl - 0.16 + u, r.y, r.z), up: u > 0.12 && u < L - 0.12 };
    }
    const P = t.pop, c = ((s - t.at) % P.period + P.period) % P.period;
    const rise = c < t.dur ? Math.min(1, c / 0.25, (t.dur - c) / 0.25) : 0;
    return { p: new V3(t.x, P.y - 0.55 + 0.55 * Math.max(0, rise), P.z), up: rise > 0.6 };
  }
  placeTin(t, s, teleport = false) {
    const { p, up } = this.tinPose(t, s);
    t.showing = up;
    const flip = t.down ? Math.min(1, Math.max(0, t.flipT) / FLIP) : 0;
    // flips backward about the foot of its stem
    const hinge = new V3(0, -t.rad - 0.2, 0), a = -flip * Math.PI / 2;
    const ql = new Q().setFromAxisAngle(new V3(1, 0, 0), a);
    const pl = p.clone().add(hinge).add(hinge.clone().negate().applyQuaternion(ql));
    const w = this.kit.toWorld(pl), q = this.qW.clone().multiply(ql);
    const b = t.body;
    // a tin that wraps round the end of its rail (or the star starting its next pass) jumps metres in one step: place it
    // there outright. Swept as a kinematic move it would hit anything near its path at hundreds of m/s (2026-12-09: a
    // ball resting by the star's track was flung out of the fair).
    if (!teleport) { const c = b.translation(); if ((c.x - w.x) ** 2 + (c.y - w.y) ** 2 + (c.z - w.z) ** 2 > 0.09) teleport = true; }
    if (teleport) { b.setTranslation({ x: w.x, y: w.y, z: w.z }, true); b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); t.obj.position.copy(w); t.obj.quaternion.copy(q); }
    else { b.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z }); b.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w }); }
    t.pl = p;
  }

  // ------------------------------------------------------------------ the slingshot
  makeSling() {
    const p = this.pal;
    const prong = s => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new V3(0, 0.0, 0), new V3(s * 0.012, 0.05, 0), new V3(s * TIP, FORK_Y, 0)), 8, 0.009, 6);
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.014, 0.017, 0.12, 10), color: p.wood, pos: [0, -0.06, 0] },
      { geom: new THREE.CylinderGeometry(0.018, 0.018, 0.05, 10), color: p.cloth1, pos: [0, -0.07, 0] },
      { geom: prong(1), color: p.wood }, { geom: prong(-1), color: p.wood },
      { geom: new THREE.SphereGeometry(0.012, 8, 6), color: p.gold, pos: [TIP, FORK_Y, 0] },
      { geom: new THREE.SphereGeometry(0.012, 8, 6), color: p.gold, pos: [-TIP, FORK_Y, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], [{ type: 'ball', r: 0.016, pos: new V3(0, -0.08, 0) }], { mat: 'wood', mass: 0.3 });
    const sl = this.item(t, { kind: 'sling', tool: true, holdOffset: new V3(0, -0.0, -0.035), holdRot: [0, 0, 0], radius: 0.15 });
    // the bands and the pouch, redrawn every frame
    const bg = new THREE.CylinderGeometry(0.004, 0.004, 1, 5); bg.translate(0, 0.5, 0);
    const bm = this.game.material(p.red, 'matte');
    this.bands = [new THREE.Mesh(bg, bm), new THREE.Mesh(bg, bm)];
    this.pouch = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.022, 0.012), this.game.material(p.dark, 'matte'));
    for (const m of [...this.bands, this.pouch]) t.mesh.add(m);
    this.sling = sl;
    this.drawBands(null);
    return sl;
  }

  makeItem(i) {
    const b = this.ball(BR, BM, [this.pal.yellow, this.pal.pink, this.pal.teal, this.pal.white, this.pal.accent][i % 5], { mat: 'rubber', look: 'matte' });
    b.holdOffset = new V3(0, -0.01, -0.04);
    this.balls.push(b);
    return b;
  }
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal;
    k.cyl(0.025, 0.03, 0.85, [0, 0.425, 0], p.post, { seg: 8 });
    k.lathe([[0, 0], [0.11, 0.0], [0.15, 0.08], [0.145, 0.085], [0.1, 0.012], [0, 0.012]], [0, 0.86, 0], p.wood, { seg: 18 });
    k.torus(0.148, 0.01, [0, 0.945, 0], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 20 });
    k.commit();
    return g;
  }
  slotPos(i, n) {
    if (i === 0) { const sp = this.standLocal(); return this.kit.toWorld([sp.x, sp.y + 0.84, sp.z]); }
    const a = (i - 1) / Math.max(1, n - 1) * Math.PI * 2;
    return this.tray.localToWorld(new V3(Math.cos(a) * 0.06, 0.92 + BR, Math.sin(a) * 0.06));
  }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }
  // the slingshot's stand: on the frame-hand side, raised or lowered with the player's height (fitY) for an easy reach
  standLocal() { const s = this.side || 1; return new V3(-s * 0.45, this.fitY || 0, this.line - 0.12); }

  setup() {
    this.items.forEach((it, i) => { it.index = i; });
    // the stand stays on the ground and grows or shrinks (its cradle at 0.78 m tracks the fit), the slingshot just above
    const sp = this.standLocal();
    this.stand.position.set(sp.x, 0, sp.z); this.stand.scale.y = (0.78 + sp.y) / 0.78; this.stand.updateMatrixWorld(true);
    this.sling.rest(this.slotPos(0, this.items.length), this.restQuat());
    this.loaded = null; this.loadHand = null; this.lastDraw = 0;
    this.t0 = this.game.phys.time;
    for (const t of this.tins) { t.down = false; t.flipT = -1; this.placeTin(t, 0, true); }
    for (const b of this.balls) b.hitTin = null;
    this.hits = []; this.detail = '';
    this.drawBands(null);
  }
  busy() { return this.tins.some(t => t.moving()); }

  // ------------------------------------------------------------------ every frame: hold, load, draw, release
  // Before the base works out where held things go this frame: the frame turns with the controller's pointing ray. Set
  // once per frame, so the drawn slingshot, its bands, the loaded ball and the shot all use the very same pose.
  _hands(now) { this._aimSling(); super._hands(now); this._aimSling(); }
  _aimSling() { const s = this.sling; if (s?.hand) aimRel(this.game, s.hand, s.holdQuat); }
  slingPose() {
    const s = this.sling;
    if (s.state === 'held') return { p: s.to.p.clone(), q: s.to.q.clone() };
    return { p: s.position.clone(), q: s.quaternion.clone() };
  }
  pouchHand(h) { return new V3(0, -0.01, -0.04).applyQuaternion(h.quat).add(h.pos); }
  forkWorld(sp = this.slingPose()) { return new V3(0, FORK_Y, 0).applyQuaternion(sp.q).add(sp.p); }

  tick() {
    const s = this.sling;
    if (s.state === 'flying' || s.state === 'done') { if (this.loaded) this.unload(); this.toTray(s); }
    const sp = this.slingPose();
    if (this.loaded) {
      const b = this.loaded, h = this.loadHand;
      if (s.state !== 'held' || !h?.connected || b.state !== 'loaded') { this.unload(); this.drawBands(null); return; }
      const pw = this.pouchHand(h), F = this.forkWorld(sp);
      const along = F.clone().sub(pw), dist = along.length();
      const f = dist > 1e-4 ? along.divideScalar(dist) : new V3(0, 0, -1).applyQuaternion(sp.q);
      const draw = clamp(dist - BRACE, 0, MAX_DRAW);
      if (h.up(h.holdBtn) || (h.holdBtn === 'grip' && h.down('trigger'))) { this.loose(b, h, pw, f, draw); this.drawBands(null); return; }   // or squeeze the index trigger
      b.body.setTranslation({ x: pw.x, y: pw.y, z: pw.z }, true);
      b.obj.position.copy(pw);
      const step = Math.floor(draw / 0.05);
      if (step > Math.floor(this.lastDraw / 0.05)) { h.pulse(0.1 + 0.5 * draw / MAX_DRAW, 14); if (draw > MAX_DRAW * 0.85 && this.lastDraw <= MAX_DRAW * 0.85) this.game.audio?.play('creak', { pos: pw, strength: 0.35 }); }
      this.lastDraw = draw;
      this.drawBands(pw);
      return;
    }
    // a ball held in the other hand comes to the pouch: it clicks in
    if (s.state === 'held') {
      const P0 = POUCH0.clone().applyQuaternion(sp.q).add(sp.p);
      for (const b of this.balls) {
        if (b.state !== 'held' || !b.hand || b.hand === s.hand) continue;
        if (this.pouchHand(b.hand).distanceTo(P0) < LOAD_R) {
          b.state = 'loaded'; this.loaded = b; this.loadHand = b.hand; this.lastDraw = 0;
          b.hand.pulse(0.4, 25); this.game.audio?.play('tick', { pos: P0 });
          break;
        }
      }
    }
    this.drawBands(null);
  }
  idleTick() { this.drawBands(null); }
  unload() {
    const b = this.loaded;
    this.loaded = null; this.loadHand = null; this.lastDraw = 0;
    if (b && b.state === 'loaded') { if (b.hand?.held === b) { b.state = 'held'; b.from.p.copy(b.position); b.to.p.copy(b.position); } else this.toTray(b); }
  }
  loose(b, h, pw, f, draw) {
    this.loaded = null; this.loadHand = null; this.lastDraw = 0;
    if (draw < MIN_DRAW) { h.held = null; h.holdBtn = null; b.hand = null; this.toTray(b); return; }   // barely pulled: it drops back in the bowl
    let v = f.clone().multiplyScalar(speedFor(draw));
    const lvl = this.player?.settings?.assist || 'off';
    if (lvl !== 'off') v = assist(pw, v, this.aimTargets(), lvl);
    this.launch(b, pw, v);
    b.hitTin = null;
    this.game.audio?.play('boing', { pos: pw, strength: clamp(v.length() / V_MAX, 0.3, 1) });
    h.pulse(0.6, 40);
    if (this.sling.hand) this.sling.hand.pulse(0.5, 60);
  }
  drawBands(pw) {
    const sp = this.slingPose();
    let n = POUCH0.clone();
    if (pw) { n = pw.clone().sub(sp.p).applyQuaternion(sp.q.clone().invert()); }
    [-1, 1].forEach((s, i) => {
      const tip = new V3(s * TIP, FORK_Y, 0), d = n.clone().sub(tip), L = d.length(), m = this.bands[i];
      m.position.copy(tip); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.divideScalar(L || 1)); m.scale.set(1, L, 1);
    });
    this.pouch.position.copy(n);
  }

  // ------------------------------------------------------------------ the gallery (120 Hz): tins move, balls hit them
  step(dt) {
    const s = this.galleryTime() + dt;
    for (const t of this.tins) { if (t.down && t.flipT >= 0) t.flipT += dt; this.placeTin(t, s); }
    for (const b of this.balls) {
      if (b.state !== 'flying' || b.hitTin) continue;
      const bt = b.body.translation(), lv = b.body.linvel();
      const p0 = this.kit.toLocal(new V3(bt.x, bt.y, bt.z)), p1 = this.kit.toLocal(new V3(bt.x + lv.x * dt, bt.y + lv.y * dt, bt.z + lv.z * dt));
      for (const t of this.tins) {
        if (t.down || !t.showing) continue;
        const c = t.pl, z = c.z + 0.004 + BR;
        if (!(p0.z >= z && p1.z < z)) continue;
        const f = (p0.z - z) / (p0.z - p1.z), x = p0.x + (p1.x - p0.x) * f, y = p0.y + (p1.y - p0.y) * f;
        if (Math.hypot(x - c.x, y - c.y) > t.rad + BR * 0.5) continue;
        this.knock(t, b);
        break;
      }
    }
  }
  knock(t, b) {
    t.down = true; t.flipT = 0; b.hitTin = t;
    const at = this.kit.toWorld(t.pl.clone().add(new V3(0, t.rad + 0.18, 0)));
    this.game.audio?.play('ding', { pos: at });
    if (t.kind === 'gold') {
      this.hits.push('GOLD');
      this.makeAce(at);
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
    } else {
      const pts = t.kind === 'small' ? PTS_SMALL : PTS;
      this.hits.push(t.kind === 'small' ? 'small tin' : 'tin');
      this.award(pts, t.kind === 'small' ? 'little tin!' : 'tin!', at);
      this.game.fx?.burst?.('sparkle', at, this.pal.gold);
    }
  }

  afterThrow(item) {
    if (item.kind !== 'ball') return;
    if (!item.hitTin) this.hits.push('miss');
    this.detail = this.hits.join(', ');
    if (this.ace || this.tins.every(t => t.down)) this.clear();
    else if (this.used >= this.info.items && !this.balls.some(b => b.state === 'flying' || b.state === 'loaded')) this.clear();
  }

  aimTargets() { return this.tins.filter(t => !t.down && t.showing).map(t => this.kit.toWorld(t.pl)); }

  // ------------------------------------------------------------------ a scripted shooter, both hands through the driver
  // Picks up the slingshot, takes a ball, loads it, then pulls back and keeps the pouch on a lead of the target it has
  // picked (like following it with your eyes) and lets go. Aim and timing errors grow for less practised shooters.
  async bot(d, skill, rnd) {
    const sx = this.side || 1;
    const drawSide = sx === -1 ? 'left' : 'right', slSide = drawSide === 'left' ? 'right' : 'left';
    const dh = d.hand(drawSide);
    const at = this.kit.toWorld([-sx * 0.04, 1.42, this.line - 0.5]);
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    await d.grab(slSide, this.sling, at);
    await d.move(slSide, at, 0.2, this.qW);
    while (this.state === 'play' && this.used < this.info.items) {
      const ball = this.balls.find(b => b.state === 'rest');
      if (!ball) { await d.wait(drawSide, 0.2); continue; }
      await d.grab(drawSide, ball, this.kit.toWorld([sx * 0.22, 1.25, this.line - 0.1]));
      const F = this.forkWorld();
      const P0 = POUCH0.clone().applyQuaternion(this.slingPose().q).add(this.slingPose().p);
      const toHand = pw => pw.clone().sub(new V3(0, -0.01, -0.04).applyQuaternion(dh.quat));
      await d.move(drawSide, toHand(P0.clone().add(new V3(0, 0, 0.02))), 0.4);
      if (!this.loaded) { await d.set(drawSide, 'grip', 0); await d.wait(drawSide, 0.3); continue; }
      // pull back roughly, then track the lead and let go
      await d.move(drawSide, toHand(F.clone().add(new V3(0, 0.05, 0.3))), 0.6);
      const S = speedFor(MAX_DRAW * clamp(0.75 + 0.2 * skill, 0, 0.95));
      const tgt = this.pickTin(skill, rnd);
      const timing = g() * (0.03 + (1 - skill) * 0.2);
      const noise = botNoise(new V3(0, 0, -1), skill, rnd);           // a fixed aim error for this shot, applied to the aim
      const errQ = new Q().setFromUnitVectors(new V3(0, 0, -1), noise.clone().normalize()), errS = noise.length();
      const hold = 0.3 + rnd() * 0.3;
      await d.custom(drawSide, (h, t) => {
        const aim = this.leadFor(tgt, F, S, timing);
        if (aim) {
          const base = aim.clone().normalize(), v = base.clone().applyQuaternion(this._errFrame(base, errQ)).multiplyScalar(aim.length() * errS);
          const pw = F.clone().addScaledVector(v.clone().normalize(), -(BRACE + drawFor(v.length())));
          h.pos.copy(toHand(pw)); h.aimPos.copy(h.pos);
        }
        // let go once the hold is done and the target will be there when the ball arrives (or give up waiting)
        if ((t >= hold && (aim || tgt.rail)) || t >= hold + (tgt.pop ? 3 : 4)) { h.grip = 0; h.trigger = 0; return true; }
        return false;
      });
      await d.wait(drawSide, 0.15);
      await d.move(drawSide, this.kit.toWorld([sx * 0.25, 1.15, this.line]), 0.25);
      await this.botWaitSettled(d, 3);
    }
    await d.set(slSide, 'grip', 0);
  }
  // turn the aim error (made about -Z) into the frame of the real aim direction
  _errFrame(dir, errQ) {
    const toDir = new Q().setFromUnitVectors(new V3(0, 0, -1), dir);
    return toDir.clone().multiply(errQ).multiply(toDir.clone().invert());
  }
  // which tin to go for: most people take a shot at the star when it comes round (practised shooters pass on some, the
  // hard ones); otherwise a standing tin that will be in front of them
  pickTin(skill, rnd) {
    const soon = t => (t.pop ? [0.9, 1.3, 1.7, 2.1] : [0.9, 1.3, 1.7, 2.1, 2.5, 2.9, 3.3]).some(dt => { const q = this.tinPose(t, this.galleryTime() + dt); return q.up && Math.abs(q.p.x) < 0.75; });
    const gold = this.tins.find(t => t.kind === 'gold' && !t.down && soon(t));
    if (gold && rnd() < (skill > 0.8 ? 0.7 : skill > 0.4 ? 0.9 : 0.5)) return gold;
    const up = this.tins.filter(t => !t.down && t.kind !== 'gold');
    if (!up.length) return gold;
    const lt = up.map(t => ({ t, s: this.tinPose(t, this.galleryTime() + 1.2) })).filter(o => o.s.up && Math.abs(o.s.p.x) < 0.8);
    const pool = lt.length ? lt : up.map(t => ({ t }));
    return pool[Math.floor(rnd() * pool.length)].t;
  }
  // the launch velocity (world) from the fork that meets tin t, with the ball's flight time and the gallery moving on
  leadFor(t, F, S, timing = 0) {
    // the ball leaves from the pouch, pulled back behind the fork along the shot
    let tf = 0.3, v = null, from = F.clone();
    for (let k = 0; k < 5; k++) {
      const pose = this.tinPose(t, this.galleryTime() + tf + timing);
      if (!pose.up && !t.rail) return null;
      if (t.comet && Math.abs(pose.p.x) > 0.8) return null;
      const aimW = this.kit.toWorld(pose.p);
      v = velForSpeed(from, aimW, S);
      if (!v) return null;
      from = F.clone().addScaledVector(v.clone().normalize(), -(BRACE + drawFor(S)));
      tf = Math.hypot(aimW.x - from.x, aimW.z - from.z) / Math.hypot(v.x, v.z);
    }
    return v;
  }
}

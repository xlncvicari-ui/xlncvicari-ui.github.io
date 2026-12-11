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
    } else {
      k.box(2.2, 0.5, 0.9, [0, 0.25, this.C.z + 0.2], p.stone, { collide: true, mat: 'stone' });
      for (const s of [-1, 1]) k.box(0.12, 2.4, 0.12, [s * 1.0, 1.2, -0.62], p.trim, {});
      k.box(2.12, 0.1, 0.12, [0, 2.4, -0.62], p.trim, {});
    }
    deco(k, p, 0, 0.1, -2.1, 1.7, 1.5);
    k.box(0.5, 0.3, 0.3, [-0.95, 0.15, -0.2], p.wood, { collide: true });
    for (let i = 0; i < 3; i++) k.cyl(0.012, 0.012, 0.5, [-1.05 + i * 0.09, 0.45, -0.2], p.metal, { rot: [0, 0, 0.15 - i * 0.12], seg: 6 });
    k.box(0.5, 0.06, 0.3, [-0.95, 0.33, -0.2], p.trim, {});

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

  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.014, 0.017, 0.36, 10), color: p.wood, pos: [0, 0, -0.12], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.019, 0.019, 0.1, 10), color: p.cloth1, pos: [0, 0, 0.02], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.03, 0.05, 0.034), color: p.metal, pos: [0, 0, -HEAD_D] },
      { geom: new THREE.ConeGeometry(0.014, 0.06, 8), color: p.metal, pos: [0, -0.05, -HEAD_D], rot: [Math.PI, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.016, 0.016, 0.05, 10), color: p.gold, pos: [0, 0.045, -HEAD_D] },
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
    else { this.clean++; this.game.audio?.play('ding', { pos: wp, strength: 0.5 }); this.award(PTS.clean, 'clean flake', wp); }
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

// An Art Deco backdrop: a stepped panel with a gold sunburst on top
function deco(k, p, x, y, z, w, h) {
  k.box(w, h, 0.06, [x, y + h / 2, z], p.trim, {});
  k.box(w - 0.1, h - 0.1, 0.02, [x, y + h / 2, z + 0.035], p.wall, { ground: false });
  k.box(w * 0.72, 0.14, 0.06, [x, y + h + 0.07, z], p.trim, {});
  k.box(w * 0.46, 0.14, 0.06, [x, y + h + 0.21, z], p.trim, {});
  const cy = y + h + 0.28;
  for (let i = 0; i < 11; i++) { const a = Math.PI * (0.06 + 0.88 * i / 10); k.box(0.022, 0.3, 0.015, [x + Math.cos(a) * 0.24, cy + Math.sin(a) * 0.24, z + 0.04], p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
  k.cyl(0.1, 0.1, 0.03, [x, cy, z + 0.05], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false });
}

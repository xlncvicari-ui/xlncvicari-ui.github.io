// RING JOUST: tilting at the ring, Venetian style. A slow wooden carousel turns in front of you; from the end of each of
// its six arms a brass ring hangs on a cord, and every turn of the carousel carries each ring past you, face on. Pick up
// the light lance (that starts the carousel: two turns) and spear the rings as they pass: hold the tip just in front of
// where a ring will come, then thrust straight through its middle at the moment it arrives. A speared ring slides down
// your lance with a clink. Hit the rim instead and the ring jangles and swings away untaken.
// Real-life trick (from the old ring tilts, where riders took a hanging ring at a gallop): don't chase the ring with
// the point. Set the point still on its path, low and steady, watch the ring come, and thrust late and short: the
// lance only has to move a hand's width. Chasing sideways makes you hit the rim.
// Points: a big ring 14, a middle ring 18, the small ring 22, all five plain rings +4. Capped at 99.
// ACE: spear the small gold ring. It hangs on one arm on the second turn only, so you get one try at it.
// Layouts: GRAND CAROUSEL (all rings at one height, turning left to right); HIGH AND LOW (rings at two heights, every
// other one high); COUNTER TURN (a wider carousel turning right to left, a little quicker, rings a touch lower).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import * as TD from './titan-canal-deco.js';

const STAND = 0.35;                                   // everyone stands here: the rings pass in reach
const LEN = 0.95, TIP_R = 0.012;                      // the lance: tip in front of the grip (m), point radius
const ARM_Y = 2.1, N = 6, LAPS = 2;
const SIZES = { B: { R: 0.082, tube: 0.011, pts: 14 }, M: { R: 0.066, tube: 0.01, pts: 18 }, S: { R: 0.052, tube: 0.009, pts: 22 }, G: { R: 0.037, tube: 0.007, pts: 0 } };
const ALL_BONUS = 4;
const rx = a => new Q().setFromAxisAngle(new V3(1, 0, 0), a);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);

// zc, R: carousel centre (z) and arm length; period (s) and direction (+1: rings pass left to right); rings: kind and
// height per arm (the gold ring takes arm `goldArm`'s place on the second turn)
const LAYOUTS = [
  { name: 'Grand Carousel', zc: -1.75, R: 1.2, period: 15, dir: 1, rings: ['B', 'M', 'B', 'S', 'M', 'G'].map(k => ({ k, y: 1.32 })) },
  { name: 'High and Low', zc: -1.75, R: 1.2, period: 15, dir: 1, rings: ['B', 'M', 'B', 'S', 'M', 'G'].map((k, i) => ({ k, y: i % 2 ? 1.52 : 1.16 })) },
  { name: 'Counter Turn', zc: -2.05, R: 1.5, period: 16, dir: -1, rings: ['M', 'B', 'S', 'B', 'M', 'G'].map(k => ({ k, y: 1.24 })) },
];

export default class RingJoust extends Booth {
  static info = {
    id: 'joust', name: 'Ring Joust', icon: 'lance',
    how: 'Pick up the lance. Hold the point still where a ring will pass, then thrust through its middle.', ace: 'Spear the gold ring (it comes round once)',
    items: 1, shell: { w: 3.6, d: 3.9, counter: false, roof: false }, wrap: 1.2,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]);
    this.w = L.dir * 2 * Math.PI / L.period;
    // the carousel's base and post (static), the turning crown with its arms (one moving mesh)
    k.cyl(L.R * 0.5, L.R * 0.55, 0.12, [0, 0.06, L.zc], p.wood, { seg: 28, collide: true, mat: 'wood' });
    k.cyl(L.R * 0.47, L.R * 0.47, 0.02, [0, 0.13, L.zc], p.cream, { seg: 28 });
    k.cyl(0.07, 0.09, ARM_Y + 0.25, [0, (ARM_Y + 0.25) / 2, L.zc], p.post, { seg: 14, collide: true, mat: 'wood' });
    for (let i = 0; i < 8; i++) k.box(0.02, 0.5, 0.004, [Math.cos(i * 0.785) * 0.075, 0.8, L.zc + Math.sin(i * 0.785) * 0.075], p.gold, { rot: [0, -i * 0.785, 0] });
    // a low rail in front of you (where the rings pass) so the space reads like a tilting run
    k.box(1.6, 0.05, 0.05, [0, 0.55, L.zc + L.R + 0.25], p.trim, {});
    for (const s of [-1, 0, 1]) k.box(0.05, 0.55, 0.05, [s * 0.75, 0.275, L.zc + L.R + 0.25], p.trim, {});
    this.buildDecor();
    const parts = [
      // round six: the canopy in velvet and cream gores, a scalloped valance with gold tassels, mirrors round the drum,
      // a gilt crown ring and a pennant on top
      ...[...Array(12).keys()].map(j => ({ geom: new THREE.ConeGeometry(0.555, 0.425, 2, 1, true, j * Math.PI / 6, Math.PI / 6), color: j % 2 ? p.cloth2 : p.cloth1, pos: [0, ARM_Y + 0.452, 0] })),
      ...[...Array(16).keys()].flatMap(j => { const a = j / 16 * Math.PI * 2; return [
        { geom: new THREE.ConeGeometry(0.045, 0.08, 6), color: j % 2 ? p.cloth1 : p.cloth2, pos: [Math.sin(a) * 0.56, ARM_Y + 0.11, Math.cos(a) * 0.56], rot: [Math.PI, 0, 0] },
        { geom: new THREE.SphereGeometry(0.012, 6, 4), color: p.gold, pos: [Math.sin(a) * 0.56, ARM_Y + 0.065, Math.cos(a) * 0.56] },
        { geom: new THREE.CylinderGeometry(0.022, 0.022, 0.006, 10), color: j % 4 ? p.gold : p.glass, pos: [Math.sin(a + 0.2) * 0.565, ARM_Y + 0.2, Math.cos(a + 0.2) * 0.565], rot: [Math.PI / 2, a + 0.2, 0] },
      ]; }),
      { geom: new THREE.TorusGeometry(0.565, 0.014, 5, 32), color: p.gold, pos: [0, ARM_Y + 0.25, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.565, 0.014, 5, 32), color: p.gold, pos: [0, ARM_Y + 0.15, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.006, 0.006, 0.4, 5), color: p.dark, pos: [0, ARM_Y + 0.9, 0] },
      { geom: new THREE.BoxGeometry(0.004, 0.12, 0.22), color: p.cloth1, pos: [0, ARM_Y + 1.02, 0.11] },
      { geom: new THREE.ConeGeometry(0.55, 0.42, 16), color: p.cloth1, pos: [0, ARM_Y + 0.45, 0] },
      { geom: new THREE.CylinderGeometry(0.56, 0.56, 0.1, 16, 1, true), color: p.cloth2, pos: [0, ARM_Y + 0.2, 0] },
      { geom: new THREE.SphereGeometry(0.06, 10, 8), color: p.gold, pos: [0, ARM_Y + 0.7, 0] },
    ];
    L.rings.forEach((r, i) => {
      const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), S = SIZES[r.k];
      parts.push({ geom: new THREE.BoxGeometry(0.05, 0.05, L.R), color: p.wood, pos: [s * L.R / 2, ARM_Y, c * L.R / 2], rot: [0, a, 0] });
      parts.push({ geom: new THREE.SphereGeometry(0.035, 8, 6), color: p.gold, pos: [s * L.R, ARM_Y, c * L.R] });
      // round six: a gilt band and a little lantern under each arm's end
      parts.push({ geom: new THREE.BoxGeometry(0.056, 0.056, 0.02), color: p.gold, pos: [s * L.R * 0.6, ARM_Y, c * L.R * 0.6], rot: [0, a, 0] });
      parts.push({ geom: new THREE.CylinderGeometry(0.02, 0.026, 0.05, 8), color: p.bulb, glow: true, pos: [s * (L.R - 0.12), ARM_Y - 0.06, c * (L.R - 0.12)] });
      parts.push({ geom: new THREE.ConeGeometry(0.03, 0.03, 8), color: p.dark, pos: [s * (L.R - 0.12), ARM_Y - 0.02, c * (L.R - 0.12)] });
      const top = r.y + S.R + S.tube;
      parts.push({ geom: new THREE.CylinderGeometry(0.003, 0.003, ARM_Y - top, 4), color: p.dark, pos: [s * L.R, (ARM_Y + top) / 2, c * L.R] });
      parts.push({ geom: new THREE.BoxGeometry(0.03, 0.02, 0.012), color: p.metal, pos: [s * L.R, top + 0.008, c * L.R], rot: [0, a, 0] });
    });
    this.crown = new THREE.Mesh(merged(parts), this.game.material(0, 'vertex'));
    this.crown.position.set(0, 0, L.zc);
    this.root.add(this.crown);
    // the rings: one mesh each (they turn with the carousel, swing when struck, ride your lance when speared)
    this.rings = L.rings.map((r, i) => {
      const S = SIZES[r.k], gold = r.k === 'G';
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(S.R, S.tube, 8, 28), this.game.material(gold ? p.gold : (r.k === 'S' ? p.metal : r.k === 'M' ? p.cream : p.metal), 'metal'));
      this.root.add(mesh);
      return { ...r, ...S, i, gold, mesh, Rin: S.R - S.tube };
    });
    this.goldRing = this.rings.find(r => r.gold);
  }

  // ---- round six: a tilting ground in a Venetian campo. A pediment gate over your place (clear of the carousel's sweep),
  // palazzi and Saturn behind, a carved base for the carousel with gilt panels, gilt rings on its post, finials and a
  // velvet drape on the tilting rail, mooring poles with lanterns. Static, no colliders.
  buildDecor() {
    const k = this.kit, p = this.pal, T = TD.tones(p), L = this.L;
    TD.gate(k, p, { w: 3.3, z: -0.26, h: 2.65, style: 'pediment', crest: 'mask', r: 0.075, seed: 81 });
    TD.palazzi(k, p, { x0: -2.0, x1: 2.0, z: -4.05, h: [2.4, 3.4], seed: 82, lit: 0.4 });
    TD.saturnSky(k, p, [1.1, 4.3, -4.7], 0.45);
    // the carousel's base: gilt panels round the drum, a cream step, gilt rings on the post
    const n = 14, rb = L.R * 0.55;
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * Math.PI * 2;
      k.box(rb * 0.36, 0.07, 0.008, [Math.sin(a) * (rb + 0.003), 0.06, L.zc + Math.cos(a) * (rb + 0.003)], i % 2 ? p.gold : p.cloth1, { rot: [0, a, 0], ground: false });
    }
    k.torus(L.R * 0.47, 0.012, [0, 0.14, L.zc], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 36, tseg: 4, ground: false });
    for (const y of [0.3, 1.3, 1.9]) k.torus(0.085, 0.014, [0, y, L.zc], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 4, ground: false });
    // the tilting rail: gold finials, a velvet drape with tassels
    const rz = L.zc + L.R + 0.25;
    for (const s of [-1, 0, 1]) k.sphere(0.035, [s * 0.75, 0.6, rz], p.gold, { seg: 8, ground: false });
    for (const s of [-1, 1]) TD.swag(k, p, s > 0 ? 0 : -0.75, s > 0 ? 0.75 : 0, 0.5, rz + 0.03, { sag: 0.1, thick: 0.025 });
    // mooring poles with lanterns at the back corners
    for (const s of [-1, 1]) { TD.pole(k, p, s * 1.55, -3.5, 1.7, { seed: s + 88, c2: s > 0 ? p.cloth1 : p.blue }); TD.lantern(k, p, [s * 1.55, 1.87, -3.5], 0.9); }
  }

  // ------------------------------------------------------------------ the lance
  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.014, 0.016, 0.24, 10), color: p.cloth1, pos: [0, 0, 0.03], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.ConeGeometry(0.05, 0.09, 14, 1, true), color: p.gold, pos: [0, 0, -0.11], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.0075, 0.012, LEN - 0.2, 8), color: p.cream, pos: [0, 0, -0.15 - (LEN - 0.2) / 2], rot: [Math.PI / 2, 0, 0] },
      ...[0.35, 0.55, 0.75].map(z => ({ geom: new THREE.CylinderGeometry(0.0115, 0.0115, 0.03, 8), color: p.trim, pos: [0, 0, -z], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.ConeGeometry(0.009, 0.05, 8), color: p.metal, pos: [0, 0, -LEN + 0.025], rot: [-Math.PI / 2, 0, 0] },
      // round six (visual only): a gilt rim on the vamplate, a pommel, a velvet pennant by the guard, gilt collars
      { geom: new THREE.TorusGeometry(0.05, 0.005, 4, 18), color: p.gold, pos: [0, 0, -0.065] },
      { geom: new THREE.SphereGeometry(0.02, 10, 8), color: p.gold, pos: [0, 0, 0.155] },
      { geom: new THREE.BoxGeometry(0.003, 0.05, 0.11), color: p.cloth1, pos: [0, 0.035, -0.22] },
      { geom: new THREE.BoxGeometry(0.004, 0.003, 0.11), color: p.gold, pos: [0, 0.06, -0.22] },
      ...[0.25, 0.45, 0.65, 0.85].map(z => ({ geom: new THREE.CylinderGeometry(0.0108, 0.0108, 0.008, 8), color: p.gold, pos: [0, 0, -z], rot: [Math.PI / 2, 0, 0] })),
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1.0, STAND - 0.4], [{ type: 'capsule', r: 0.018, hh: 0.12, quat: rx(Math.PI / 2) }], { mat: 'wood', mass: 0.4 });
    this.tool = this.item(t, { kind: 'lance', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.08 });
    return this.tool;
  }
  restQuat() { return this.kit.quatWorld([-Math.PI / 2 + 0.25, 0, 0]); }       // stands upright on its rest
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.04; return v; }
  pose(out = { p: new V3(), q: new Q() }) {
    const it = this.tool;
    if (it.state === 'held' && it.hand) it._target(it.hand, out.p, out.q); else { out.p.copy(it.position); out.q.copy(it.quaternion); }
    return out;
  }
  tipLocal() { const { p, q } = this.pose(); return this.kit.toLocal(new V3(0, 0, -LEN).applyQuaternion(q).add(p)); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.got = []; this.prevTip = null; this.plain = 0;
    for (const r of this.rings) { r.state = r.gold ? 'away' : 'hang'; r.swing = 0; r.swingV = 0; r.knock = 0; }
    this.ang = this.angAt(0); this.placeAll();
    this.goldAt = this.passAfter(this.goldRing, 0) + Math.abs(Math.PI / this.w);   // half a turn after its first pass: round the back
    this.detail = '';
  }
  get run() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }
  // the carousel's angle; ring i sits at angle ang + i/N turn, and passes you (straight in front) at angle 0
  angAt(t) { return -Math.PI * 0.62 * this.L.dir + this.w * Math.max(0, t); }
  ringAng(r, ang = this.ang) { return ang + r.i / N * Math.PI * 2; }
  ringPos(r, ang = this.ang) { const a = this.ringAng(r, ang); return new V3(Math.sin(a) * this.L.R, r.y, this.L.zc + Math.cos(a) * this.L.R); }
  ringNormal(r, ang = this.ang) { const a = this.ringAng(r, ang); return new V3(Math.sin(a), 0, Math.cos(a)); }
  // show time when ring r is next straight in front of you, after time t
  passAfter(r, t) {
    const a = this.ringAng(r, this.angAt(t)), w = this.w;
    let d = w > 0 ? (2 * Math.PI - ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / w : -(((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / w;
    if (d < 0.05) d += Math.abs(2 * Math.PI / w);
    return t + d;
  }
  get runEnd() { return Math.abs(2 * Math.PI / this.w) * LAPS + 0.6; }

  placeAll() {
    this.crown.rotation.y = this.ang;
    const { p, q } = this.pose(), lp = this.kit.toLocal(p), lq = this.rootQ.clone().invert().multiply(q);
    let onLance = 0;
    for (const r of this.rings) {
      const m = r.mesh;
      m.visible = r.state !== 'away';
      if (r.state === 'speared') {
        // it rides your lance, slid back toward the guard
        m.position.copy(new V3(0, 0, -0.2 - onLance++ * 0.03).applyQuaternion(lq).add(lp));
        m.quaternion.copy(lq);
        continue;
      }
      m.position.copy(this.ringPos(r));
      const a = this.ringAng(r);
      m.quaternion.setFromAxisAngle(new V3(0, 1, 0), a).multiply(rx(r.swing));
      // a swinging ring pivots round its cord's clip
      if (r.swing) m.position.add(new V3(0, (1 - Math.cos(r.swing)) * r.R, 0).add(this.ringNormal(r).multiplyScalar(-Math.sin(r.swing) * r.R)));
    }
  }

  tick(dt) {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.2) this.toTray(tool);
    if (this.state !== 'play') { this.placeAll(); return; }
    if (this.t0 < 0 && tool.state === 'held') {
      this.t0 = this.turnTime;
      this.game.audio?.play('bell', { pos: this.kit.toWorld([0, 2.2, this.L.zc]), strength: 0.5 });
    }
    const t = this.run;
    this.ang = this.angAt(t);
    // the gold ring is hung on its arm while that arm is round the back, after it has passed you once empty
    const g = this.goldRing;
    if (g.state === 'away' && t >= this.goldAt) g.state = 'hang';
    for (const r of this.rings) {
      if (r.swing || r.swingV) { r.swingV += (-28 * Math.sin(r.swing) - 1.6 * r.swingV) * dt; r.swing += r.swingV * dt; if (Math.abs(r.swing) < 0.003 && Math.abs(r.swingV) < 0.02) r.swing = r.swingV = 0; }
      r.knock = Math.max(0, r.knock - dt);
    }
    const tip = tool.state === 'held' && t >= 0 ? this.tipLocal() : null;
    if (tip && this.prevTip) this.spear(this.prevTip, tip);
    this.prevTip = tip;
    this.placeAll();
    if (!this.ended && t > this.runEnd) {
      this.ended = true;
      this.game.audio?.play('bell', { pos: this.kit.toWorld([0, 2.2, this.L.zc]), strength: 0.4 });
      this.detail = `${this.got.length} rings` + (this.ace ? ', the gold ring!' : '');
      this.later(0.6, () => this.clear());
    }
  }

  // the point moved from a to b (booth-local): did it go through a ring's middle, or strike its rim?
  spear(a, b) {
    for (const r of this.rings) {
      if (r.state !== 'hang' || r.knock > 0) continue;
      const C = this.ringPos(r), n = this.ringNormal(r);
      const s0 = a.clone().sub(C).dot(n), s1 = b.clone().sub(C).dot(n);
      if (!(s0 > 0 && s1 <= 0)) continue;
      const X = a.clone().lerp(b, s0 / (s0 - s1)), off = X.sub(C), rad = off.addScaledVector(n, -off.dot(n)).length();
      const wp = this.kit.toWorld(C), h = this.tool.hand;
      if (rad < r.Rin - TIP_R) {
        r.state = 'speared'; this.got.push(r.k);
        h?.pulse(r.gold ? 0.9 : 0.6, r.gold ? 120 : 60);
        this.game.audio?.play('tin', { pos: wp, strength: 0.7 });
        this.log.push({ ev: 'spear', ring: r.k, off: +rad.toFixed(3), t: this.turnTime });
        if (r.gold) { this.makeAce(wp.clone().add(new V3(0, 0.3, 0))); this.game.fx?.burst?.('confetti', wp, this.pal.gold); }
        else {
          this.award(r.pts, r.k === 'S' ? 'small ring!' : 'ring!', wp.clone().add(new V3(0, 0.25, 0)));
          if (++this.plain === this.rings.length - 1) this.award(ALL_BONUS, 'every ring!', wp.clone().add(new V3(0, 0.5, 0)));
        }
        this.game.fx?.burst?.('sparkle', wp, r.gold ? this.pal.gold : this.pal.bulb2, 0.5);
      } else if (rad < r.R + r.tube + TIP_R) {
        // struck the rim: it jangles and swings, and can't be taken until it settles
        r.swingV = -7; r.knock = 1.2;
        h?.pulse(0.45, 35);
        this.game.audio?.play('metal', { pos: wp, strength: 0.5 });
        this.log.push({ ev: 'rim', ring: r.k, off: +rad.toFixed(3), t: this.turnTime });
      }
    }
  }

  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  idleTick() { if (this.crown) { this.ang = this.angAt(0); this.placeAll(); } }
  aimTargets() { return (this.rings || []).filter(r => r.state === 'hang').map(r => this.kit.toWorld(this.ringPos(r))); }

  // ------------------------------------------------------------------ a scripted player
  // Holds the lance level, sets the point just in front of the next ring's crossing (aim error by skill), waits, and
  // thrusts 20 cm through at the moment it should arrive (timing error by skill), then draws back. A young child
  // sometimes is late to set up and misses a pass.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd);
    const P = { aim: bySkill(skill, [0.045, 0.028, 0.012]), time: bySkill(skill, [0.18, 0.095, 0.045]), lapse: clamp(bySkill(skill, [0.2, 0.06, 0.0]), 0, 1), speed: bySkill(skill, [0.8, 1.1, 1.5]) };
    const qH = this.rootQ.clone();
    const handFor = tip => this.kit.toWorld(tip.clone().add(new V3(0, 0, LEN)));
    await d.grab(side, this.tool, this.kit.toWorld([0.1, 1.15, STAND - 0.2]));
    await d.move(side, this.kit.toWorld([0.05, 1.25, STAND - 0.25]), 0.3, qH);
    const THRUST = 1.6, BACK = 0.11;
    let tip = this.tipLocal(), job = null;
    const front = this.L.zc + this.L.R;
    await d.custom(side, (h, t, dt) => {
      if (!alive() || this.ended) return true;
      const s = this.run;
      if (s < 0) return false;
      if (job && (s > job.at + 0.5 || job.r.state === 'speared')) job = null;
      if (!job) {
        const lap = Math.abs(2 * Math.PI / this.w);
        const next = this.rings.map(r => ({ r, at: this.passAfter(r, s + 0.35) })).filter(j => j.r.state === 'hang' || (j.r.state === 'away' && j.at > lap * 1.1)).sort((a, b) => a.at - b.at)[0];
        if (next && next.at < this.runEnd) job = { ...next, skip: rnd() < P.lapse, dx: P.aim * g(), dy: P.aim * 0.8 * g(), dt: P.time * g() };
      }
      let want = new V3(0.05, 1.3, front + BACK + 0.08);
      if (job && !job.skip) {
        const go = job.at + job.dt - BACK / THRUST;
        const set = new V3(job.dx, job.r.y + job.dy, front + BACK);
        if (s < go) want = set;
        else if (s < go + 0.3) want = set.clone().add(new V3(0, 0, -THRUST * (s - go)));
        else want = set.clone().add(new V3(0, 0, 0.05));
        if (s >= go && s < go + 0.3) { tip.copy(want); h.pos.copy(handFor(tip)); h.quat.copy(qH); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat); return false; }
      }
      const dv = want.clone().sub(tip), step = P.speed * dt;
      if (dv.length() <= step) tip.copy(want); else tip.addScaledVector(dv.normalize(), step);
      h.pos.copy(handFor(tip)); h.quat.copy(qH); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return false;
    });
  }
}

// FENCING LESSON: a training foil and a masked fencing automaton on a brass pedestal (our own design: a cream padded
// plastron, a black mesh mask with a gold crest, a jointed wooden sword arm). Pick up the foil (grip) and the lesson
// starts: "En garde!". A lit spot glows on the automaton's plastron: thrust and touch it with the foil's tip (reach,
// don't step). Now and then the automaton draws back its blade, then slowly ripostes at you: parry by meeting its blade
// with yours (a short sideways beat of your blade against its blade while it comes).
// Real-life trick (fencing): the point leads. Extend the arm first and let the blade travel in a straight line to the
// target, small and quick, instead of swinging; and parry with a small move of the hand, keeping your point near the
// target, so the next touch is short.
// Here: a touch counts when the tip goes through the plastron (moving forward at least half a metre a second). Inside
// the lit spot scores 4, up to 10 dead centre; anywhere else on the plastron is off target and the spot goes out. A
// spot you don't touch in time goes out too. A parry counts when your moving blade meets its blade while it comes; if
// its point reaches you, you are touched (no points). Nothing is random: every lesson of a layout is the same.
// Points: spots 4-10, parries 8; scaled so a perfect bout is 99.
// ACE: a perfect bout: every spot touched and every riposte parried (never touched).
// Layouts: First Lesson (big spots, slow ripostes), Swaying Master (the automaton sways on its turntable: lead your
// point), Quick Hands (smaller spots that stay lit less long, quicker ripostes in four lines).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { palazzi, lagoon, archGate, lantern, mix, tint, gild } from './titan-deco.js';

const STAND = 0.35, PZ = STAND - 1.38;                 // the plastron's front plane
const PL = { x: 0, y: 1.3, hw: 0.17, hh: 0.25 };        // plastron: centre and half sizes (an ellipse)
const TIP = 0.9, GUARD = 0.04, BL = 0.78;               // foil tip distance from the grip, guard, automaton blade length
const V_TOUCH = 0.5, PARRY_D = 0.04, V_PARRY = 0.6;
const PTS_PARRY = 8;
const SPOTS = [[0.06, 1.42], [-0.08, 1.24], [0.1, 1.16], [-0.04, 1.46], [0, 1.3], [0.11, 1.36], [-0.11, 1.38], [0.05, 1.12], [-0.07, 1.14]];
// riposte lines: where its point is aimed at you (x, y): high outside, high inside, low outside, low inside
const LINES = [[0.2, 1.38], [-0.12, 1.36], [0.2, 1.05], [-0.12, 1.02]];
const LAYOUTS = [
  { name: 'First Lesson', sr: 0.05, win: 2.8, rt: 1.35, sway: 0, seq: ['s0', 's1', 'r0', 's2', 's3', 'r1', 's4', 's5', 'r0', 's6'] },
  { name: 'Swaying Master', sr: 0.05, win: 2.6, rt: 1.25, sway: 0.1, seq: ['s4', 's0', 'r1', 's6', 's2', 'r0', 's5', 's1', 'r1', 's3', 'r0'] },
  { name: 'Quick Hands', sr: 0.048, win: 2.1, rt: 1.1, sway: 0, seq: ['s1', 's5', 'r2', 's7', 's0', 'r1', 's8', 's3', 'r3', 's2', 's6', 'r0'] },
];

// closest distance between segments p1-q1 and p2-q2
function segDist(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
  let s = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
  return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t));
}
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted fencers: reaction (s), point aim error (m), how well they lead a swaying target, parry error (m), parry reaction (s)
const BOT = { react: [0.9, 0.5, 0.3], aim: [0.05, 0.029, 0.021], lead: [0.3, 0.75, 1], parry: [0.08, 0.045, 0.035], preact: [0.75, 0.45, 0.28] };

export default class FencingLesson extends Booth {
  static info = {
    id: 'fencing', name: 'Fencing Lesson', icon: 'sword',
    how: 'Pick up the foil. Touch the lit spots with its tip; when the automaton ripostes, meet its blade with yours.', ace: 'A perfect bout: every touch, never touched',
    items: 1, shell: { w: 2.4, d: 2.4, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    // a fencing piste: a long cream strip with red end lines, a gilded rail behind the automaton
    k.box(0.9, 0.012, 2.4, [0, 0.106, STAND - 0.7], p.cream, { ground: false });
    for (const z of [STAND - 0.05, PZ - 0.35]) k.box(0.9, 0.014, 0.03, [0, 0.108, z], p.red, { ground: false });
    k.box(0.05, 0.014, 2.4, [0, 0.109, STAND - 0.7], p.trim, { ground: false });
    for (const s of [-1, 1]) { k.cyl(0.03, 0.035, 1.1, [s * 0.8, 0.55, PZ - 0.45], p.gold, { seg: 8 }); k.sphere(0.05, [s * 0.8, 1.13, PZ - 0.45], p.gold, { seg: 10 }); }
    k.box(1.6, 0.04, 0.04, [0, 1.05, PZ - 0.45], p.gold, {});
    // the pedestal (it turns on Swaying Master)
    k.cyl(0.3, 0.36, 0.12, [0, 0.16, PZ - 0.12], p.metal, { seg: 24 });
    // the automaton: one moving mesh for body and head, one for the sword arm
    const mat = this.game.material(0, 'vertex');
    const d = PZ - 0.12;                                   // its centre line; the plastron front is at PZ
    this.body = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.05, 0.08, 0.82, 10), color: p.metal, pos: [0, 0.62, 0] },
      { geom: new THREE.CylinderGeometry(0.2, 0.16, 0.55, 16), color: p.cream, pos: [0, 1.3, 0], scale: [1, 1, 0.62] },
      { geom: new THREE.CylinderGeometry(0.16, 0.2, 0.06, 16), color: p.white, pos: [0, 1.04, 0], scale: [1, 1, 0.62] },
      { geom: new THREE.SphereGeometry(0.12, 14, 10), color: p.dark, pos: [0, 1.7, 0.01], scale: [0.85, 1.05, 1] },
      { geom: new THREE.BoxGeometry(0.17, 0.12, 0.06), color: p.white, pos: [0, 1.58, 0.06] },
      { geom: new THREE.TorusGeometry(0.1, 0.012, 6, 20, Math.PI), color: p.gold, pos: [0, 1.76, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.08, 12, 8), color: p.cream, pos: [-0.2, 1.48, 0] },
      { geom: new THREE.CylinderGeometry(0.035, 0.03, 0.3, 8), color: p.cream, pos: [-0.24, 1.32, -0.02], rot: [0, 0, 0.3] },
      { geom: new THREE.SphereGeometry(0.08, 12, 8), color: p.cream, pos: [0.2, 1.48, 0] },
      // round six: gilt epaulettes with fringe, a gilt belt, the mask's mesh bands and bib, brass rivets down the column
      ...[-1, 1].flatMap(s => [
        { geom: new THREE.SphereGeometry(0.075, 12, 6), color: p.gold, pos: [s * 0.2, 1.53, 0], scale: [1.1, 0.35, 1] },
        ...[-1, 0, 1].map(j => ({ geom: new THREE.ConeGeometry(0.012, 0.06, 5), color: p.gold, pos: [s * (0.27 + 0.0 * j), 1.49, j * 0.035], rot: [Math.PI, 0, 0] })),
      ]),
      { geom: new THREE.TorusGeometry(0.155, 0.014, 6, 24), color: p.gold, pos: [0, 1.06, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.62, 1] },
      ...[1.64, 1.7, 1.76].map(y => ({ geom: new THREE.TorusGeometry(0.098 - Math.abs(y - 1.7) * 0.6, 0.004, 4, 20), color: p.metal, pos: [0, y, 0.01], rot: [Math.PI / 2, 0, 0], scale: [0.88, 1, 1] })),
      { geom: new THREE.BoxGeometry(0.004, 0.2, 0.004), color: p.metal, pos: [0, 1.7, 0.115] },
      ...[0.35, 0.55, 0.75].map(y => ({ geom: new THREE.SphereGeometry(0.012, 6, 4), color: p.gold, pos: [0, y, 0.065] })),
    ]), mat);
    this.body.position.set(0, 0, d);
    this.root.add(this.body);
    this.arm = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8), color: p.cream, pos: [0, 0, -0.06], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.045, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), color: p.gold, pos: [0, 0, 0.02], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.004, 0.007, BL, 6), color: p.metal, pos: [0, 0, BL / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.009, 6, 4), color: p.dark, pos: [0, 0, BL] },
    ]), mat);
    this.root.add(this.arm);
    // the lit spot and its closing ring
    this.spot = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ color: p.gold }));
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 32), new THREE.MeshBasicMaterial({ color: p.bulb2 }));
    for (const m of [this.spot, this.ring]) { m.visible = false; this.root.add(m); }
    this.dress();
  }

  // round six: a sala d'armi on a canal. Palazzi and a campanile close the view, a strip of lagoon in front of them, an
  // arch behind the automaton with trophies of crossed foils, the piste's metre marks, a geared brass pedestal, lanterns
  dress() {
    const k = this.kit, p = this.pal, hw = 1.2;
    palazzi(k, p, { x0: -hw - 0.05, x1: hw + 0.05, z: -2.4, hMin: 2.3, hMax: 3.0, seed: 5, tower: -0.95 });
    lagoon(k, p, this.game, { x0: -hw, x1: hw, z0: -1.95, z1: -2.4 });
    archGate(k, p, { w: 1.9, z: -1.72, h: 2.05, rise: 0.36, drapes: false });
    for (const s of [-1, 1]) {
      // a trophy on each column: a round velvet shield with a gilt boss and two crossed foils
      const x = s * 0.95, y = 1.45, z = -1.6;
      for (const a of [-0.7, 0.7]) {
        k.cyl(0.003, 0.005, 0.62, [x, y, z + 0.02], p.white, { rot: [0, 0, a], seg: 5, ground: false });
        k.sphere(0.028, [x - Math.sin(a) * 0.3, y + Math.cos(a) * 0.3, z + 0.02], p.metal, { seg: 8, scale: [1, 1, 0.5], ground: false });
      }
      k.cyl(0.11, 0.11, 0.02, [x, y, z + 0.035], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
      k.torus(0.11, 0.008, [x, y, z + 0.045], p.gold, { seg: 20, tseg: 3, ground: false });
      k.sphere(0.03, [x, y, z + 0.05], p.gold, { seg: 10, scale: [1, 1, 0.6], ground: false });
      lantern(k, p, [s * 1.05, 0.1, -0.75], 1.6);
      k.cyl(0.05, 0.06, 0.04, [s * 1.05, 0.12, -0.75], tint(p.stone, s + 2), { seg: 10 });
    }
    // the piste: metre ticks down both edges, a centre line, a warning band before the end line
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) k.box(0.06, 0.004, 0.012, [s * 0.42, 0.113, STAND - 0.05 - i * 0.3], p.trim, { ground: false });
    k.box(0.3, 0.004, 0.012, [0, 0.113, STAND - 0.7], p.gold, { ground: false });
    k.box(0.88, 0.003, 0.2, [0, 0.113, PZ - 0.22], mix(p.cream, p.red, 0.25), { ground: false });
    // the pedestal: a toothed brass ring, rivets, a velvet skirt
    k.torus(0.34, 0.02, [0, 0.22, PZ - 0.12], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 32, tseg: 4, ground: false });
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; k.box(0.03, 0.03, 0.02, [Math.cos(a) * 0.36, 0.17, PZ - 0.12 + Math.sin(a) * 0.36], p.metal, { rot: [0, -a, 0], ground: false }); }
    k.cyl(0.37, 0.4, 0.06, [0, 0.13, PZ - 0.12], p.trim, { seg: 24, ground: false });
  }
  award(points, label, pos) { super.award(points, label, pos); gild(this, pos, 0.6); }

  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.014, 0.016, 0.12, 10), color: p.dark, pos: [0, 0, 0.04], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.02, 10, 8), color: p.gold, pos: [0, 0, 0.105] },
      { geom: new THREE.SphereGeometry(0.05, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), color: p.metal, pos: [0, 0, -GUARD + 0.01], rot: [-Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.003, 0.006, TIP - GUARD, 6), color: p.white, pos: [0, 0, -(TIP + GUARD) / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.008, 6, 4), color: p.red, pos: [0, 0, -TIP] },
      // round six: a gilt rim on the bell guard, the Italian crossbar inside it, a wrapped grip, a gold ferrule
      { geom: new THREE.TorusGeometry(0.05, 0.004, 4, 24), color: p.gold, pos: [0, 0, -GUARD + 0.01] },
      { geom: new THREE.BoxGeometry(0.075, 0.008, 0.008), color: p.gold, pos: [0, 0, -GUARD + 0.022] },
      ...[0.0, 0.025, 0.05, 0.075].map(z => ({ geom: new THREE.TorusGeometry(0.0155, 0.0025, 4, 10), color: p.cloth1, pos: [0, 0, z] })),
      { geom: new THREE.CylinderGeometry(0.008, 0.012, 0.03, 8), color: p.gold, pos: [0, 0, -GUARD - 0.012], rot: [Math.PI / 2, 0, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.3, 1.2, STAND - 0.3], [
      { type: 'capsule', r: 0.012, hh: 0.08, pos: new V3(0, 0, 0.03), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) },
      { type: 'capsule', r: 0.008, hh: (TIP - GUARD) / 2, pos: new V3(0, 0, -(TIP + GUARD) / 2), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) },
    ], { mat: 'metal', mass: 0.5 });
    this.foil = this.item(t, { kind: 'foil', tool: true, holdOffset: new V3(0, -0.01, -0.03), holdRot: [0, 0, 0], radius: 0.1 });
    return this.foil;
  }
  restQuat() { return this.kit.quatWorld([Math.PI / 2, 0, 0]); }          // point up over the stand
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.08; return v; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ev = -1; this.phase = 'wait'; this.pt = 0; this.ended = false;
    this.raw = 0; this.awarded = 0; this.hits = 0; this.parries = 0; this.touched = 0; this.offT = 0; this.lost = 0;
    this.prevTip = null; this.armed = true; this.cur = null;
    this.maxRaw = this.L.seq.reduce((s, e) => s + (e[0] === 's' ? 10 : PTS_PARRY), 0);
    this.spot.visible = this.ring.visible = false;
    this.detail = '';
    this._pose(0);
  }

  // ------------------------------------------------------------------ geometry
  swayX(t = this.turnTime) { return this.L.sway ? this.L.sway * Math.sin(2 * Math.PI * t / 5) : 0; }
  spotPos(e = this.cur, t = this.turnTime) { const s = SPOTS[+e.slice(1)]; return new V3(s[0] + this.swayX(t), s[1] + this.fitY, PZ); }
  // the foil, booth-local: guard and tip
  foilSeg() {
    const it = this.foil;
    if (it.state !== 'held') return null;
    const q = it.to.q, p = it.to.p;
    const g = new V3(0, 0, -GUARD).applyQuaternion(q).add(p).applyMatrix4(this.inv);
    const tip = new V3(0, 0, -TIP).applyQuaternion(q).add(p).applyMatrix4(this.inv);
    return { g, tip };
  }
  // the automaton's blade during a riposte: u 0 (drawn back) .. 1 (its point reaches you)
  bladeAt(u, line) {
    const L0 = LINES[line], sx = this.swayX();
    const T = new V3(L0[0], L0[1] + this.fitY, STAND - 0.12), H0 = new V3(0.2 + sx, 1.36 + this.fitY, PZ + 0.04);
    const dir = T.clone().sub(H0).normalize(), H1 = T.clone().addScaledVector(dir, -BL);
    const h = H0.clone().lerp(H1, clamp(u, 0, 1));
    return { h, tip: h.clone().addScaledVector(dir, BL), dir };
  }

  // ------------------------------------------------------------------ per frame
  tick(dt) {
    const play = this.state === 'play' && !this.ended, seg = this.foilSeg();
    if (play && this.t0 < 0 && this.foil.state === 'held') {
      this.t0 = this.turnTime; this.phase = 'gap'; this.pt = this.turnTime + 1.2;
      this.game.fx?.say?.('En garde!', this.kit.toWorld([0, 2.0, PZ]));
      this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.6, PZ]) });
    }
    if (play && this.t0 >= 0) {
      const now = this.turnTime;
      // the foil's point through the plastron
      if (seg && this.prevTip) {
        const a = this.prevTip, b = seg.tip;
        if (b.z > PZ + 0.03) this.armed = true;
        if (this.armed && a.z > PZ && b.z <= PZ && (a.z - b.z) / dt >= V_TOUCH) {
          const f = (a.z - PZ) / (a.z - b.z), x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
          const cx = PL.x + this.swayX(), cy = PL.y + this.fitY;
          if (((x - cx) / PL.hw) ** 2 + ((y - cy) / PL.hh) ** 2 <= 1) { this.armed = false; this._touch(x, y); }
        }
      }
      if (this.phase === 'gap' && now >= this.pt) this._next();
      else if (this.phase === 'spot' && now >= this.pt) this._spotOut('late');
      else if (this.phase === 'wind' && now >= this.pt) { this.phase = 'rip'; this.ripT = now; this.game.audio?.play('whoosh', { pos: this.kit.toWorld([0.2, 1.4, PZ]), strength: 0.5 }); }
      else if (this.phase === 'rip') {
        const u = (now - this.ripT) / this.L.rt, bl = this.bladeAt(u, this.line);
        if (seg && this.prevSeg) {
          const sp = seg.tip.distanceTo(this.prevSeg.tip) / dt;
          if (sp >= V_PARRY && segDist(seg.g, seg.tip, bl.h, bl.tip) < PARRY_D) this._parry(bl);
        }
        if (this.phase === 'rip' && u >= 1) this._touched();
      } else if (this.phase === 'back' && now >= this.pt) { this.phase = 'gap'; this.pt = now + 0.6; }
    }
    this.prevTip = seg ? seg.tip : null; this.prevSeg = seg;
    this._pose(dt);
  }
  idleTick(dt) { this._pose(dt); }

  _next() {
    this.ev++;
    if (this.ev >= this.L.seq.length) return this._end();
    const e = this.cur = this.L.seq[this.ev];
    if (e[0] === 's') { this.phase = 'spot'; this.pt = this.turnTime + this.L.win; this.spotT = this.turnTime; this.game.audio?.play('tick', { pos: this.kit.toWorld(this.spotPos().toArray()), strength: 0.4 }); }
    else { this.line = +e.slice(1); this.phase = 'wind'; this.pt = this.turnTime + 0.7; this.game.audio?.play('creak', { pos: this.kit.toWorld([0.2, 1.4, PZ]), strength: 0.4 }); }
  }
  _touch(x, y) {
    const wp = this.kit.toWorld([x, y, PZ + 0.01]);
    this.game.audio?.play('thunk', { pos: wp, strength: 0.4 });
    this.foil.hand?.pulse(0.5, 35);
    if (this.phase !== 'spot') return;
    const sp = this.spotPos(), dd = Math.hypot(x - sp.x, y - sp.y);
    if (dd <= this.L.sr) {
      const pts = 4 + 6 * (1 - dd / this.L.sr);
      this.raw += pts; this.hits++;
      this.game.fx?.popup?.(dd < this.L.sr * 0.35 ? 'touché!' : 'touch', wp, this.player, { color: '#ffd54f', size: 0.09, life: 0.6, rise: 0.1, quiet: true });
      this.game.fx?.burst?.('sparkle', wp, this.pal.gold, 0.4);
      this.game.audio?.play('ding', { pos: wp, strength: 0.5 });
      this.log.push({ ev: 'hit', e: this.cur, d: +(dd * 100).toFixed(1), t: +this.turnTime.toFixed(2) });
      this._flush();
      this.phase = 'gap'; this.pt = this.turnTime + 0.7; this.spot.visible = this.ring.visible = false;
    } else this._spotOut('off target');
  }
  _spotOut(why) {
    this.lost++;
    if (why === 'off target') this.offT++;
    this.game.fx?.say?.(why === 'late' ? 'Too slow!' : 'Off target!', this.kit.toWorld([0, 1.9, PZ]));
    this.log.push({ ev: 'lost', e: this.cur, why, t: +this.turnTime.toFixed(2) });
    this.phase = 'gap'; this.pt = this.turnTime + 0.7; this.spot.visible = this.ring.visible = false;
  }
  _parry(bl) {
    this.parries++; this.raw += PTS_PARRY;
    const wp = this.kit.toWorld(bl.h.clone().addScaledVector(bl.dir, 0.5).toArray());
    this.game.audio?.play('metal', { pos: wp, strength: 0.8 });
    this.game.fx?.burst?.('sparkle', wp, this.pal.white, 0.3);
    this.game.fx?.popup?.('parry!', wp, this.player, { color: '#ffffff', size: 0.09, life: 0.6, rise: 0.1, quiet: true });
    this.foil.hand?.pulse(0.8, 60);
    this.log.push({ ev: 'parry', e: this.cur, u: +((this.turnTime - this.ripT) / this.L.rt).toFixed(2), t: +this.turnTime.toFixed(2) });
    this._flush();
    this.phase = 'back'; this.backU = (this.turnTime - this.ripT) / this.L.rt; this.backT = this.turnTime; this.pt = this.turnTime + 0.5;
  }
  _touched() {
    this.touched++;
    for (const h of this.game.input.hands) h.pulse(0.6, 120);
    this.game.audio?.play('boing', { pos: this.kit.toWorld([0, 1.3, STAND]), strength: 0.4 });
    this.game.fx?.say?.('Touché! Parry its blade', this.kit.toWorld([0, 1.9, PZ]));
    this.log.push({ ev: 'touched', e: this.cur, t: +this.turnTime.toFixed(2) });
    this.phase = 'back'; this.backU = 1; this.backT = this.turnTime; this.pt = this.turnTime + 0.6;
  }
  _flush() {
    const total = Math.min(99, Math.round(99 * this.raw / this.maxRaw));
    if (total > this.awarded) { this.award(total - this.awarded, '', this.kit.toWorld([0, 2.05, PZ])); this.awarded = total; }
  }
  _end() {
    this.ended = true; this.phase = 'done'; this.spot.visible = this.ring.visible = false;
    this._flush();
    const nS = this.L.seq.filter(e => e[0] === 's').length, nR = this.L.seq.length - nS;
    this.detail = `${this.hits} of ${nS} touches, ${this.parries} of ${nR} parries`;
    if (this.hits === nS && this.parries === nR) {
      this.makeAce(this.kit.toWorld([0, 1.95, PZ]));
      this.game.fx?.burst?.('confetti', this.kit.toWorld([0, 1.7, PZ + 0.3]), this.pal.gold);
      this.detail = 'A perfect bout! ' + this.detail;
    } else this.game.fx?.say?.('Salute!', this.kit.toWorld([0, 1.95, PZ]));
    this.later(0.9, () => this.clear());
  }

  // ------------------------------------------------------------------ drawing
  _pose(dt) {
    const now = this.turnTime || 0, sx = this.swayX(now);
    this.body.position.x = sx;
    this.body.rotation.y = this.L.sway ? Math.cos(2 * Math.PI * now / 5) * 0.12 : 0;
    // the sword arm: on guard, drawn back, lunging, or swinging back after a parry
    let bl;
    if (this.phase === 'wind') bl = this.bladeAt(-0.25 * clamp(1 - (this.pt - now) / 0.7, 0, 1), this.line);
    else if (this.phase === 'rip') bl = this.bladeAt((now - this.ripT) / this.L.rt, this.line);
    else if (this.phase === 'back') bl = this.bladeAt(this.backU * Math.max(0, 1 - (now - this.backT) / 0.4), this.line ?? 0);
    else { const h = new V3(0.22 + sx, 1.2 + (this.fitY || 0), PZ + 0.02); bl = { h, tip: h.clone().add(new V3(0.15, -0.35, 0.6)), dir: null }; }
    this.arm.position.copy(bl.h);
    this.arm.lookAt(this.kit.toWorld(bl.tip.toArray()));
    if (this.phase === 'back' && this.backU < 1) this.arm.rotateY(0.5 * Math.max(0, 1 - (now - this.backT) / 0.4));
    if (this.phase === 'spot') {
      const p = this.spotPos(), k = clamp((this.pt - now) / this.L.win, 0, 1), r = this.L.sr;
      this.spot.visible = this.ring.visible = true;
      this.spot.position.copy(p).setZ(PZ + 0.004); this.spot.scale.setScalar(r);
      this.ring.position.copy(p).setZ(PZ + 0.006); this.ring.scale.setScalar(r * (1 + 1.2 * k));
    }
  }
  aimTargets() { return []; }

  // ------------------------------------------------------------------ a scripted fencer
  // Holds the foil low and to the side between actions. When a spot lights it reacts, raises its point in line and
  // thrusts straight through the spot (aim error by skill; on the swaying layout it leads the spot, partly for a kid).
  // When a riposte comes it sweeps its blade across the line of the incoming blade (late and off by skill).
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {};
    for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const day = 0.8 + 0.4 * rnd(); P.aim *= day; P.parry *= day;
    const side = this.side === -1 ? 'left' : 'right', sg = this.side === -1 ? -1 : 1;
    const h = d.hand(side);
    await d.grab(side, this.foil, this.kit.toWorld([0.15 * sg, 1.15, STAND - 0.2]));
    const down = new Q().setFromUnitVectors(new V3(0, 0, -1), new V3(0.25 * sg, -0.6, -1).normalize());
    const restQ = this.rootQ.clone().multiply(down);
    // hand pose (world) that puts the foil's point at `tip` (booth-local) pointing along `dir` (booth-local)
    const poseFor = (tip, dir) => {
      const q = this.rootQ.clone().multiply(new Q().setFromUnitVectors(new V3(0, 0, -1), dir.clone().normalize()));
      const pos = this.kit.toWorld(tip.toArray()).sub(h.holdOffset.clone().add(new V3(0, 0, -TIP)).applyQuaternion(q));
      return { pos, q };
    };
    const restPos = this.kit.toWorld([0.2 * sg, 1.0 + this.fitY, STAND - 0.25]);
    await d.move(side, restPos, 0.3, restQ);
    const seen = new Set();
    while (alive()) {
      const ph = this.phase, key = this.ev + ph;
      if ((ph === 'spot' || ph === 'wind') && !seen.has(key)) {
        seen.add(key);
        if (ph === 'spot') {
          await d.wait(side, P.react * (0.7 + 0.6 * rnd()));
          if (!alive() || this.phase !== 'spot') continue;
          const thrustT = 0.5 + 0.18;
          const now = this.turnTime, tHit = now + thrustT;
          const A = this.spotPos(this.cur, now).lerp(this.spotPos(this.cur, tHit), P.lead).add(new V3(P.aim * g(), P.aim * g(), 0));
          const shoulder = new V3(0.14 * sg, 1.3 + this.fitY, STAND - 0.1), dir = A.clone().sub(shoulder).normalize();
          const ready = poseFor(A.clone().addScaledVector(dir, -0.18), dir), done = poseFor(A.clone().addScaledVector(dir, 0.08), dir);
          await d.move(side, ready.pos, 0.5, ready.q);
          await d.move(side, done.pos, 0.18, done.q);
          await d.wait(side, 0.15);
          await d.move(side, restPos, 0.35, restQ);
        } else {
          // the parry: across its blade's line, at a point a hand's length in front of you
          await d.wait(side, Math.max(0, this.pt - this.turnTime));
          await d.wait(side, P.preact * (0.7 + 0.6 * rnd()));
          if (!alive() || this.phase !== 'rip') continue;
          const bl = this.bladeAt(0, this.line), Pp = bl.h.clone().addScaledVector(bl.dir, 0.7);   // a point its blade always covers
          const across = new V3().crossVectors(bl.dir, new V3(0, 1, 0)).normalize();
          const dir = new V3(0, 0.45, -1).add(across.clone().multiplyScalar(-0.3)).normalize();
          const miss = across.clone().multiplyScalar(P.parry * g()).add(new V3(0, 0.3 * P.parry * g(), 0));   // a sweep that starts or stops short of its line misses
          const along = 0.35, c = Pp.clone().add(miss);   // meet it with the strong part of your blade, near the guard
          const a = poseFor(c.clone().addScaledVector(dir, TIP - along).addScaledVector(across, 0.12), dir);
          const b = poseFor(c.clone().addScaledVector(dir, TIP - along).addScaledVector(across, -0.1), dir);
          await d.move(side, a.pos, 0.18, a.q);
          await d.move(side, b.pos, 0.2, b.q);
          await d.wait(side, 0.1);
          await d.move(side, restPos, 0.35, restQ);
        }
      } else await d.wait(side, 0.05);
    }
  }
}

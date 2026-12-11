// SAND RAKE: a waist-high box of fine raked sand with a few dark stones in it, like a little dry garden on a table. A
// faint ghost line of pale dots curves round the stones from a start ring to an end ring. Pick up the small wooden rake
// (grip or trigger), set its teeth in the sand at the start and draw it along the ghost line in one slow pass: the teeth
// leave five clean grooves behind them. Lift the rake at the end ring.
// Real-life trick (raking a zen garden): go slowly and keep looking a little ahead along the line, not at the teeth;
// the head follows your hand a moment late, so on a curve you steer a touch early and wide, or you cut the corner.
// Here: wherever the middle of the rake head first passes along the line is what counts (raking over it again doesn't
// change it, the sand remembers your first pass). Within 9 mm of the line is perfect, and it fades to nothing at 3.5 cm.
// Grooves raked well away from the line (off the path) cost a little. 45 s once the teeth first touch the sand.
// Points: how close you stayed along the whole line, out of 99, minus the stray grooves.
// ACE: the whole line, start to end, within the tight 9 mm band.
// Layouts: Round the Stone (an arc round the front of one stone), Between Two Stones (an S that weaves between two),
// Ripple Ring (a full circle round a stone, back to where you started).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { ZenDecor } from './zen-decor.js';

const STAND = 0.35;
const SY = 0.8, TZ = STAND - 0.6, BW = 0.92, BD = 0.5;      // sand top, box centre z, width, depth
const HEAD = new V3(0, -0.075, -0.33), HW = 0.1;            // the rake head's middle (rake frame, grip at the origin), its width
const TIGHT = 0.009, LOOSE = 0.035, BINS = 90, STRAY = 0.06, ROUND = 45, GROOVES = 700;
const LAYOUTS = [
  { name: 'Round the Stone', stones: [[0, -0.33, 0.06]], pts: [[-0.36, -0.12], [-0.25, -0.2], [-0.15, -0.16], [0, -0.13], [0.15, -0.16], [0.25, -0.2], [0.36, -0.12]] },
  { name: 'Between Two Stones', stones: [[-0.16, -0.32, 0.055], [0.17, -0.13, 0.05]], pts: [[-0.38, -0.14], [-0.26, -0.15], [-0.16, -0.19], [-0.05, -0.27], [0.06, -0.3], [0.17, -0.27], [0.27, -0.21], [0.37, -0.22]] },
  { name: 'Ripple Ring', stones: [[0, -0.27, 0.055]], ring: [0, -0.27, 0.15] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted rakers: raking speed (m/s), a steady offset (m), a slow wobble (m), how late the head follows the hand (s),
// how well they steer early on curves (0..1)
const BOT = { speed: [0.14, 0.1, 0.085], bias: [0.016, 0.0068, 0.004], wobble: [0.018, 0.0085, 0.005], lag: [0.35, 0.25, 0.2], early: [0, 0.5, 0.85] };

export default class SandRake extends Booth {
  static info = {
    id: 'sandrake', name: 'Sand Rake', icon: 'rake',
    how: 'Set the rake in the sand at the start ring and draw it along the ghost line, slowly. Lift it at the end.', ace: 'The whole line within the tight band',
    tip: 'Go slowly and look a little ahead on the line, not at the teeth.',
    items: 1, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    const sand = p.sand ?? p.cream, stone = p.stone ?? p.metal, dark = (c, f = 0.85) => new THREE.Color(c).multiplyScalar(f).getHex();
    const zd = new ZenDecor(this, 4301 + this.variant);
    // ---- the garden box: a frame of pale wood on legs, the sand, a faint pattern of old raking at the edges
    k.cyl(1.1, 1.13, 0.03, [0, 0.115, TZ + 0.1], sand, { seg: 40, ground: false });
    k.box(BW + 0.08, SY - 0.03, BD + 0.08, [0, (SY - 0.03) / 2 + 0.13, TZ], p.wood, { collide: true, mat: 'wood' });
    for (const s of [-1, 1]) {
      k.box(BW + 0.12, 0.05, 0.04, [0, SY + 0.01, TZ + s * (BD / 2 + 0.03)], dark(p.wood), { collide: true, mat: 'wood' });
      k.box(0.04, 0.05, BD + 0.1, [s * (BW / 2 + 0.03), SY + 0.01, TZ], dark(p.wood), { collide: true, mat: 'wood' });
    }
    k.box(BW, 0.02, BD, [0, SY - 0.01, TZ], sand, { collide: true, mat: 'snow', ground: false, shade: 0 });
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.box(BW - 0.04, 0.003, 0.005, [0, SY + 0.0015, TZ + s * (BD / 2 - 0.02 - i * 0.014)], dark(sand, 0.9), { ground: false, shade: 0 });
    // ---- the stones, with a ring of moss round each
    for (const [x, z, r] of L.stones) {
      k.sphere(r, [x, SY + r * 0.35, z], stone, { seg: 14, scale: [1.2, 0.75, 1] });
      k.torus(r * 1.25, 0.008, [x, SY + 0.004, z], new THREE.Color(p.green).lerp(new THREE.Color(sand), 0.4).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 3, ground: false });
    }
    // ---- the ghost line: pale dots on the sand, a start ring and an end ring
    const ctrl = L.ring ? Array.from({ length: 13 }, (_, i) => { const a = Math.PI / 2 + i / 12 * Math.PI * 2; return new V3(L.ring[0] + Math.cos(a) * L.ring[2], SY, L.ring[1] + Math.sin(a) * L.ring[2]); })
      : L.pts.map(([x, z]) => new V3(x, SY, z));
    const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
    this.ghost = curve.getSpacedPoints(BINS - 1);
    this.lineLen = curve.getLength();
    for (let i = 0; i < BINS; i += 2) k.cyl(0.0045, 0.0045, 0.002, [this.ghost[i].x, SY + 0.001, this.ghost[i].z], p.bulb2, { seg: 6, glow: true, ground: false });
    const s0 = this.ghost[0], s1 = this.ghost[BINS - 1];
    k.torus(0.028, 0.003, [s0.x, SY + 0.002, s0.z], p.teal, { rot: [Math.PI / 2, 0, 0], seg: 20, tseg: 3, glow: true });
    if (!L.ring) k.torus(0.028, 0.003, [s1.x, SY + 0.002, s1.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, tseg: 3, glow: true });
    // ---- a stone lantern and a small bamboo rake stand at the front middle
    zd.toro(0.85, TZ - 0.15, 0.85);
    // ---- round six: the zen garden behind (gate, raked sand, bamboo, the Jupiter window), trim on the box front
    zd.zenBack({ toro: [-0.78, -1.75, 1.0], crystals: [[0.82, -1.42, 1], [-0.5, -1.98, 0.8]] });
    zd.trim({ y: SY - 0.035, z: TZ + BD / 2 + 0.045, x0: -0.48, x1: 0.48 });
    zd.stepStones([[-0.6, 0.3, 0.12], [0.55, 0.25, 0.1], [0.98, 0.0, 0.09]]);
    for (const s of [-1, 1]) k.box(0.02, 0.06, 0.02, [s * 0.06, SY + 0.06, TZ + BD / 2 + 0.03], dark(p.wood), {});

    // ---- grooves: one instanced strip of five thin furrows, laid along the rake's path
    const furrows = [];
    for (let i = 0; i < 5; i++) furrows.push({ geom: new THREE.BoxGeometry(0.006, 0.002, 1), color: dark(sand, 0.72), pos: [(i - 2) * (HW / 4.4), 0, 0] });
    for (let i = 0; i < 4; i++) furrows.push({ geom: new THREE.BoxGeometry(0.008, 0.003, 1), color: new THREE.Color(sand).lerp(new THREE.Color(0xffffff), 0.25).getHex(), pos: [(i - 1.5) * (HW / 4.4), 0.001, 0] });
    this.grooves = new THREE.InstancedMesh(merged(furrows), this.game.material(0, 'vertex'), GROOVES);
    this.grooves.frustumCulled = false; this.grooves.count = 0; this.root.add(this.grooves);
    // the bins that are done light up along the line (perfect gold, good white): one instanced mesh
    this.marks = new THREE.InstancedMesh(new THREE.SphereGeometry(0.004, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), BINS);
    this.marks.frustumCulled = false; this.root.add(this.marks);
    const m = new THREE.Matrix4();
    this.ghost.forEach((pt, i) => { m.makeTranslation(pt.x, SY + 0.006, pt.z); this.marks.setMatrixAt(i, m); });
    this.cols = { none: new THREE.Color(0, 0, 0), tight: new THREE.Color(p.gold), ok: new THREE.Color(0xffffff), far: new THREE.Color(p.accent) };
    this.t = 0;
    this._reset();
  }

  // ------------------------------------------------------------------ the rake (a tool)
  makeItem() {
    const p = this.pal, len = HEAD.length();
    const handleDir = HEAD.clone().normalize(), e = new THREE.Euler().setFromQuaternion(new Q().setFromUnitVectors(new V3(0, 1, 0), handleDir), 'YXZ');
    const parts = [
      { geom: new THREE.CylinderGeometry(0.011, 0.012, len + 0.08, 8), color: p.wood, pos: HEAD.clone().multiplyScalar(0.5 - 0.04 / len).toArray(), rot: [e.x, e.y, e.z] },
      { geom: new THREE.CylinderGeometry(0.015, 0.015, 0.09, 10), color: p.cloth1, pos: [0, 0, 0.0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(HW + 0.02, 0.022, 0.02), color: p.wood, pos: [HEAD.x, HEAD.y + 0.022, HEAD.z] },
      // round six: bamboo nodes on the handle, a rope binding where it meets the head, end caps on the head bar
      ...[0.25, 0.5, 0.75].map(f => ({ geom: new THREE.CylinderGeometry(0.0135, 0.0135, 0.006, 8), color: new THREE.Color(p.wood).multiplyScalar(0.78).getHex(), pos: HEAD.clone().multiplyScalar(f).toArray(), rot: [e.x, e.y, e.z] })),
      ...[0, 1, 2].map(j => ({ geom: new THREE.CylinderGeometry(0.0145, 0.0145, 0.006, 8), color: p.cream, pos: HEAD.clone().multiplyScalar(0.9 - j * 0.03).add(new V3(0, 0.02, 0)).toArray(), rot: [e.x, e.y, e.z] })),
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.01, 0.026, 0.024), color: p.trim, pos: [HEAD.x + s * (HW / 2 + 0.015), HEAD.y + 0.022, HEAD.z] })),
      { geom: new THREE.BoxGeometry(HW + 0.03, 0.005, 0.022), color: p.trim, pos: [HEAD.x, HEAD.y + 0.035, HEAD.z] },
    ];
    for (let i = 0; i < 5; i++) parts.push({ geom: new THREE.CylinderGeometry(0.003, 0.004, 0.03, 5), color: new THREE.Color(p.wood).multiplyScalar(0.8).getHex(), pos: [HEAD.x + (i - 2) * (HW / 4.4), HEAD.y - 0.004, HEAD.z] });
    const t = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), [0, SY + 0.1, TZ + BD / 2 + 0.03], [{ type: 'capsule', r: 0.013, hh: len / 2, pos: HEAD.clone().multiplyScalar(0.5), quat: new Q().setFromUnitVectors(new V3(0, 1, 0), handleDir) }], { mat: 'wood', mass: 0.15 });
    this.tool = this.item(t, { kind: 'rake', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.1 });
    return this.tool;
  }
  _buildTray() { return new THREE.Group(); }
  // resting across the little stand at the front of the box, the head out over the sand
  slotPos() { return this.kit.toWorld([0, SY + 0.1 - HEAD.y * 0.3, TZ + BD / 2 + 0.03 - HEAD.z * 0.55]); }
  restQuat() { return this.kit.quatWorld([0.25, 0, 0]); }

  // ------------------------------------------------------------------ a turn
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this._reset();
    this.detail = '';
  }
  _reset() {
    this.best = new Float32Array(BINS).fill(-1);   // -1: not raked yet; else the lateral distance of the first pass
    this.stray = 0; this.rt = -1; this.ended = false; this.prev = null; this.lastGroove = null; this.out = 0; this.lastSay = -9;
    this.grooves.count = 0; this.grooves.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < BINS; i++) this.marks.setColorAt(i, this.cols.none);
    if (this.marks.instanceColor) this.marks.instanceColor.needsUpdate = true;
    this.marks.visible = false;
  }
  head() {
    const it = this.tool, p = new V3(), q = new Q();
    if (it.state === 'held' && it.hand) it._target(it.hand, p, q); else { p.copy(it.position); q.copy(it.quaternion); }
    return { p: HEAD.clone().applyQuaternion(q).add(p).applyMatrix4(this.inv), q };
  }
  // nearest point on the line: bin position (fractional) and lateral distance (in the sand plane)
  nearest(p) {
    let bd = Infinity, bs = 0;
    for (let i = 0; i < BINS - 1; i++) {
      const a = this.ghost[i], b = this.ghost[i + 1], abx = b.x - a.x, abz = b.z - a.z, L2 = abx * abx + abz * abz;
      const u = clamp(((p.x - a.x) * abx + (p.z - a.z) * abz) / L2, 0, 1), dx = a.x + abx * u - p.x, dz = a.z + abz * u - p.z, d = Math.hypot(dx, dz);
      if (d < bd) { bd = d; bs = i + u; }
    }
    return { s: bs, d: bd };
  }
  get covered() { let n = 0; for (const b of this.best) if (b >= 0) n++; return n; }

  tick(dt) {
    this.t += dt;
    const it = this.tool, held = it.state === 'held' && !!it.hand, play = this.state === 'play' && !this.ended;
    if (play && held) {
      const { p } = this.head();
      const inBox = Math.abs(p.x) < BW / 2 - 0.02 && Math.abs(p.z - TZ) < BD / 2 - 0.02;
      const touch = inBox && p.y < SY + 0.012 && p.y > SY - 0.08;
      if (touch) {
        if (this.rt < 0) { this.rt = 0; this.marks.visible = true; this.game.audio?.play('bell', { pos: this.kit.toWorld([0, SY + 0.3, TZ]), strength: 0.25 }); }
        this.out = 0;
        if (this.prev) {
          const step = Math.hypot(p.x - this.prev.x, p.z - this.prev.z);
          const n = this.nearest(p);
          if (n.d > STRAY) this.stray += step;
          else if (n.d < LOOSE) {
            // the first pass over each bin near here sets it
            for (let i = Math.max(0, Math.floor(n.s - 0.6)); i <= Math.min(BINS - 1, Math.ceil(n.s + 0.6)); i++) if (this.best[i] < 0) this._mark(i, n.d);
          }
          if (step > 0) it.hand.pulse(0.04 + clamp(step / dt, 0, 0.3), 8);
        }
        if (!this.lastGroove) this.lastGroove = p.clone();
        else if (Math.hypot(p.x - this.lastGroove.x, p.z - this.lastGroove.z) > 0.012) { this._groove(this.lastGroove, p); this.lastGroove = p.clone(); }
        this.prev = p.clone();
      } else {
        this.prev = null; this.lastGroove = null;
        // lifted at the end once the whole line is raked
        if (this.rt >= 0) { this.out += dt; if (this.out > 0.5 && this.covered >= BINS) this._end(); }
      }
    }
    // set the rake down (let go) after raking: done
    if (play && !held && this.rt >= 0 && (it.state === 'flying' || it.state === 'rest')) this._end();
    if (play && this.rt >= 0) { this.rt += dt; if (this.rt > ROUND) this._end(); }
  }
  _mark(i, d) {
    this.best[i] = d;
    this.marks.setColorAt(i, d <= TIGHT ? this.cols.tight : d < LOOSE * 0.6 ? this.cols.ok : this.cols.far);
    if (this.marks.instanceColor) this.marks.instanceColor.needsUpdate = true;
  }
  _groove(a, b) {
    if (this.grooves.count >= GROOVES) return;
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    const m = new THREE.Matrix4().compose(new V3((a.x + b.x) / 2, SY + 0.0012, (a.z + b.z) / 2), new Q().setFromAxisAngle(new V3(0, 1, 0), Math.atan2(dx, dz)), new V3(1, 1, len * 1.15));
    this.grooves.setMatrixAt(this.grooves.count++, m);
    this.grooves.instanceMatrix.needsUpdate = true;
  }
  _score() {
    let q = 0, tight = 0;
    for (const b of this.best) { if (b < 0) continue; q += b <= TIGHT ? 1 : clamp(1 - (b - TIGHT) / (LOOSE - TIGHT), 0, 1); if (b <= TIGHT) tight++; }
    // most of the score is the share of the line raked perfectly; near misses get some credit
    return { pts: clamp(Math.round(99 * Math.pow(0.6 * tight / BINS + 0.4 * q / BINS, 2) - 40 * this.stray), 0, 99), tight };
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    const { pts, tight } = this._score(), at = this.kit.toWorld([0, SY + 0.35, TZ]);
    if (pts > 0) { this.award(pts, '', at); this.game.fx?.burst?.('sparkle', at, this.pal.bulb2, 0.5); }
    this.detail = `${Math.round(100 * this.covered / BINS)}% of the line raked, ${Math.round(100 * tight / BINS)}% perfect`;
    if (tight === BINS) {
      this.makeAce(at);
      this.game.fx?.burst?.('sparkle', this.kit.toWorld([0, SY + 0.05, TZ]), this.pal.gold);
      this.detail = 'A perfect line! ' + this.detail;
    } else this.game.fx?.say?.(this.detail, at);
    this.later(1.0, () => this.clear());
  }
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return [this.kit.toWorld(this.ghost[0])]; }

  // ------------------------------------------------------------------ a scripted raker
  // Picks up the rake, sets the teeth in at the start ring and draws it along the line at a steady speed. The head
  // follows the hand a little late (so on curves it cuts in unless they steer early), with a small steady offset and a
  // slow wobble. Lifts at the end and puts the rake down.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const q = this.rootQ.clone().multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), -0.35));
    const handFor = local => this.kit.toWorld(local).sub(HEAD.clone().applyQuaternion(q));
    await d.grab(side, this.tool, this.kit.toWorld([0.12 * (this.side || 1), 1.1, STAND - 0.15]));
    const s0 = this.ghost[0];
    await d.move(side, handFor([s0.x, SY + 0.14, s0.z]), 0.8, q);
    await d.move(side, handFor([s0.x, SY - 0.005, s0.z]), 0.35, q);
    const focus = 0.4 + 1.1 * rnd();                       // some turns are calmer than others
    P.wobble *= focus;
    const bias = g() * P.bias * focus, ph = [rnd() * 6.3, rnd() * 6.3], v = P.speed * (0.85 + 0.3 * rnd());
    const along = new Float32Array(BINS); for (let i = 1; i < BINS; i++) along[i] = along[i - 1] + this.ghost[i].distanceTo(this.ghost[i - 1]);
    const at = s => { let i = 1; while (i < BINS - 1 && along[i] < s) i++; const u = clamp((s - along[i - 1]) / (along[i] - along[i - 1] || 1), 0, 1); return this.ghost[i - 1].clone().lerp(this.ghost[i], u); };
    const total = along[BINS - 1];
    let head = new V3(s0.x, SY - 0.005, s0.z), s = 0;
    await d.custom(side, (h, t, dt) => {
      if (!alive()) return true;
      s = Math.min(total + 0.02, s + v * dt);
      // the hand's aim: the line point now, plus (for those who steer early) where the head is about to lag to
      const pt = at(Math.min(total, s)), ahead = at(Math.min(total, s + v * P.lag));
      const dir = ahead.clone().sub(pt); const n = new V3(-dir.z, 0, dir.x).normalize();
      const aim = pt.clone().lerp(ahead, P.early).addScaledVector(n, bias + P.wobble * Math.sin(0.9 * t + ph[0]) + P.wobble * 0.5 * Math.sin(2.3 * t + ph[1]));
      aim.y = SY - 0.005;
      head.lerp(aim, clamp(dt / Math.max(0.02, P.lag), 0, 1));
      h.pos.copy(handFor(head.toArray())); h.quat.copy(q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return s >= total + 0.02 && t > 0.5;
    });
    if (!alive()) return;
    await d.move(side, handFor([head.x, SY + 0.08, head.z]), 0.4, q);
    await d.wait(side, 0.7);
    await d.set(side, 'grip', 0);
  }
}

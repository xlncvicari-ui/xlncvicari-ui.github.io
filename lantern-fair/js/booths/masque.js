// MASQUERADE WALTZ: a masked dance partner (a tall wooden figure in a velvet cloak and a gilded half-mask, our own
// design) stands in front of you on a little round floor. Touch the two hands it offers to begin: one bar of the waltz
// counts you in (ONE two three), then glowing hand marks appear in front of you, each on a beat of the 3/4 time. Put the
// right hand on the rose marks and the left hand on the teal ones just as the shrinking ring closes on them. Some marks
// glide on after you touch them (a sway, a turn): keep your palm on them until they fade. About 35 seconds of music.
// Real-life trick (the waltz): the first beat of every bar is the strong one; let the ONE carry you and move smoothly
// through two and three, instead of jabbing at each count. In a turn, follow your partner's hands, don't lead them.
// Here: a touch counts when your hand reaches the mark (within 7.5 cm). PERFECT within 0.075 s of the beat, GOOD within
// 0.24 s; reaching it earlier or later than that while its ring is showing uses the mark up. A mark touched with the other
// hand counts as good at most. A gliding mark also scores the share of its glide your hand stayed on it.
// Points: a perfect touch 1, a good one 0.4, a glide up to 1 more; scaled so a perfect waltz is 99. Nothing is random:
// every turn of a layout plays the same dance.
// ACE: a perfect waltz: every mark touched in time (perfect or good) and every glide followed most of the way (80%).
// Layouts: Minuet (a box step of single marks, two sways), Turning Waltz (the marks go round a circle as the couple
// turns, with long turning glides), Mirror (both hands at once, mirrored, swaying together).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { palazzi, lagoon, archGate, lantern, mix, tint, gild } from './titan-deco.js';

const STAND = 0.35, MARK_Z = STAND - 0.4, PARTNER_Z = STAND - 0.85;
const R_TOUCH = 0.075, R_FOLLOW = 0.085, PERFECT = 0.075, GOOD = 0.24, TAKE = 0.34, APPROACH = 1.2;
const BPM = 84, BEATS = 3;
const MAXN = 8;

// a note: { b: beat from the song start, s: 'L'|'R', p: [x, y] at the start, path: (u 0..1) => [x, y], len: glide beats }
const P = { hr: [0.24, 1.48], hl: [-0.24, 1.48], mr: [0.3, 1.22], ml: [-0.3, 1.22], lr: [0.2, 1.02], ll: [-0.2, 1.02], cr: [0.08, 1.35], cl: [-0.08, 1.35] };
const sway = (a, b) => u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + Math.sin(u * Math.PI) * 0.06];
const circ = (r, a0, a1, cy = 1.28) => u => { const a = a0 + (a1 - a0) * u; return [Math.cos(a) * r, cy + Math.sin(a) * r]; };
function minuet() {
  const n = [], seq = [['R', 'hr'], ['L', 'hl'], ['R', 'lr'], ['L', 'll'], ['R', 'mr'], ['L', 'ml'], ['R', 'cr'], ['L', 'cl']];
  for (let bar = 0; bar < 16; bar++) {
    const [s, k] = seq[bar % 8];
    if (bar === 7) { n.push({ b: bar * 3, s: 'R', p: P.mr, path: sway(P.mr, P.cl), len: 2 }); continue; }
    if (bar === 15) { n.push({ b: bar * 3, s: 'L', p: P.ml, path: sway(P.ml, P.cr), len: 2 }); continue; }
    n.push({ b: bar * 3, s, p: P[k] });
    if (bar % 2 === 0) n.push({ b: bar * 3 + 2, s: s === 'R' ? 'L' : 'R', p: P[seq[(bar + 1) % 8][1]].map((v, i) => i ? v + 0.08 : -v * 0.6) });
  }
  return n;
}
function turning() {
  const n = [], r = 0.27;
  for (let bar = 0; bar < 16; bar++) {
    const a = Math.PI / 2 - bar * Math.PI / 4;
    const at = ang => [Math.cos(ang) * r, 1.28 + Math.sin(ang) * r], side = ang => (Math.cos(ang) >= 0 ? 'R' : 'L');
    if (bar % 4 === 3) { n.push({ b: bar * 3, s: side(a), p: at(a), path: circ(r, a, a - Math.PI * 0.6), len: 2 }); continue; }
    n.push({ b: bar * 3, s: side(a), p: at(a) });
    if (bar % 4 !== 2) n.push({ b: bar * 3 + 2, s: side(a + Math.PI), p: at(a + Math.PI) });
  }
  return n;
}
function mirror() {
  const n = [], pairs = [[0.24, 1.46], [0.3, 1.2], [0.18, 1.02], [0.12, 1.36]];
  for (let bar = 0; bar < 16; bar++) {
    const [x, y] = pairs[bar % 4];
    if (bar % 4 === 3) {
      const d = bar % 8 === 3 ? 1 : -1, a = [0.3, 1.3], b = [0.12, 1.3 + 0.18 * d];
      n.push({ b: bar * 3, s: 'R', p: a, path: sway(a, b), len: 2 }, { b: bar * 3, s: 'L', p: [-a[0], a[1]], path: u => { const q = sway(a, b)(u); return [-q[0], q[1]]; }, len: 2 });
      continue;
    }
    n.push({ b: bar * 3, s: 'R', p: [x, y] }, { b: bar * 3, s: 'L', p: [-x, y] });
    if (bar % 4 < 2) n.push({ b: bar * 3 + 2, s: bar % 2 ? 'L' : 'R', p: [bar % 2 ? -0.1 : 0.1, 1.3] });
  }
  return n;
}
const LAYOUTS = [{ name: 'Minuet', notes: minuet }, { name: 'Turning Waltz', notes: turning }, { name: 'Mirror', notes: mirror }];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted dancers: timing error (s), aim error (m), lag while following a glide (s), chance to lose a mark, wrong hand
const BOT = { timing: [0.19, 0.12, 0.05], aim: [0.044, 0.024, 0.016], lag: [0.2, 0.1, 0.055], lapse: [0.08, 0.006, 0.022] };

export default class MasqueradeWaltz extends Booth {
  static info = {
    id: 'masque', name: 'Masquerade Waltz', icon: 'mask',
    how: 'Touch your partner\'s hands to begin. Put your hands on the glowing marks in time with the waltz.', ace: 'A perfect waltz: every mark in time',
    items: 1, shell: { w: 2.6, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  init() { super.init(); for (const it of this.items) it.dispose?.(); this.items.length = 0; return this; }
  makeItem() { return { rest() { }, dispose() { } }; }
  _buildTray() { return new THREE.Group(); }

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.spb = 60 / BPM;
    this.notes = L.notes().map((n, i) => ({ ...n, i, t: n.b * this.spb, dur: (n.len || 0) * this.spb }));
    this.songEnd = 16 * BEATS * this.spb;
    // the dance floor: a round inlaid floor (terracotta and cream), a balustrade of short columns behind, two candelabra
    k.cyl(1.2, 1.25, 0.04, [0, 0.12, STAND - 0.45], p.floor, { seg: 36, ground: false });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.box(0.5, 0.006, 0.08, [Math.cos(a) * 0.65, 0.143, STAND - 0.45 + Math.sin(a) * 0.65], i % 2 ? p.cloth1 : p.cream, { rot: [0, -a, 0], ground: false }); }
    k.torus(1.2, 0.02, [0, 0.145, STAND - 0.45], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 44 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 2.2, x = Math.sin(a) * 1.3, z = STAND - 0.45 - Math.cos(a) * 1.3;
      k.lathe([[0.05, 0], [0.035, 0.08], [0.06, 0.3], [0.035, 0.55], [0.05, 0.62]], [x, 0.14, z], p.wall, { seg: 10 });
    }
    k.torus(1.3, 0.03, [0, 0.79, STAND - 0.45], p.wall, { rot: [Math.PI / 2, 0, Math.PI / 2 - 1.1], arc: 2.2, seg: 30 });
    for (const s of [-1, 1]) {
      const x = s * 0.95, z = STAND - 1.2;
      k.cyl(0.02, 0.05, 1.7, [x, 0.95, z], p.gold, { seg: 8 });
      k.box(0.36, 0.02, 0.02, [x, 1.8, z], p.gold, {});
      for (const dx of [-0.17, 0, 0.17]) { k.cyl(0.015, 0.015, 0.1, [x + dx, 1.86, z], p.cream, { seg: 6 }); k.sphere(0.018, [x + dx, 1.93, z], p.bulb, { glow: true, seg: 6 }); }
    }
    // the partner: cloak, body, head, a gilded half-mask with a plume; arms reach to the marks
    const mat = this.game.material(0, 'vertex');
    this.partner = new THREE.Mesh(merged([
      { geom: new THREE.ConeGeometry(0.32, 1.1, 18, 1, true), color: p.cloth1, pos: [0, 0.65, 0] },
      { geom: new THREE.CylinderGeometry(0.11, 0.15, 0.45, 14), color: p.trim, pos: [0, 1.25, 0] },
      { geom: new THREE.SphereGeometry(0.13, 12, 8), color: p.cream, pos: [0, 1.46, 0], scale: [1.6, 0.45, 1] },
      { geom: new THREE.CylinderGeometry(0.03, 0.04, 0.08, 8), color: p.cream, pos: [0, 1.53, 0] },
      { geom: new THREE.SphereGeometry(0.1, 14, 10), color: p.cream, pos: [0, 1.66, 0] },
      { geom: new THREE.SphereGeometry(0.105, 14, 8, -Math.PI * 0.8, Math.PI * 0.6, Math.PI * 0.32, Math.PI * 0.28), color: p.gold, pos: [0, 1.66, 0] },
      { geom: new THREE.SphereGeometry(0.018, 8, 6), color: p.dark, pos: [-0.035, 1.68, 0.095] },
      { geom: new THREE.SphereGeometry(0.018, 8, 6), color: p.dark, pos: [0.035, 1.68, 0.095] },
      { geom: new THREE.ConeGeometry(0.03, 0.26, 6), color: p.white, pos: [0.06, 1.84, -0.02], rot: [0, 0, -0.35] },
      { geom: new THREE.ConeGeometry(0.025, 0.2, 6), color: p.pink, pos: [0.1, 1.8, -0.03], rot: [0, 0, -0.6] },
      { geom: new THREE.CylinderGeometry(0.13, 0.11, 0.05, 14), color: p.dark, pos: [0, 1.74, 0] },
      // round six: a gold hem and a second velvet layer on the cloak, gilt buttons and a lace jabot on the doublet, a ruff,
      // the mask's gilt brow and tear-drop pearls, a gold band on the hat
      { geom: new THREE.TorusGeometry(0.315, 0.014, 5, 28), color: p.gold, pos: [0, 0.11, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.ConeGeometry(0.26, 0.5, 18, 1, true), color: p.purple, pos: [0, 0.92, 0] },
      { geom: new THREE.TorusGeometry(0.155, 0.01, 4, 22), color: p.gold, pos: [0, 0.67, 0], rot: [Math.PI / 2, 0, 0] },
      ...[1.12, 1.22, 1.32, 1.42].map(y => ({ geom: new THREE.SphereGeometry(0.013, 8, 6), color: p.gold, pos: [0, y, 0.113 + (1.475 - y) / 0.45 * 0.04] })),
      ...[0, 1, 2].map(i => ({ geom: new THREE.ConeGeometry(0.035 - i * 0.006, 0.07, 6), color: p.white, pos: [0, 1.45 - i * 0.045, 0.11], rot: [Math.PI, 0, 0], scale: [1, 1, 0.45] })),
      { geom: new THREE.TorusGeometry(0.065, 0.022, 6, 18), color: p.white, pos: [0, 1.53, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.075, 0.006, 4, 18, Math.PI), color: p.gold, pos: [0, 1.69, 0.085], scale: [1, 0.45, 1] },
      ...[-1, 1].map(s => ({ geom: new THREE.SphereGeometry(0.009, 6, 4), color: p.cream, pos: [s * 0.06, 1.645, 0.09] })),
      { geom: new THREE.CylinderGeometry(0.132, 0.132, 0.015, 14), color: p.gold, pos: [0, 1.725, 0] },
    ]), mat);
    this.partner.position.set(0, 0, PARTNER_Z);
    this.root.add(this.partner);
    const armGeo = new THREE.CylinderGeometry(0.025, 0.03, 1, 8).translate(0, 0.5, 0).rotateX(Math.PI / 2);   // along +z, length 1
    this.arms = ['L', 'R'].map(() => { const m = new THREE.Mesh(armGeo, this.game.material(p.trim, 'matte')); this.root.add(m); return m; });
    this.gloves = ['L', 'R'].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8).scale(1, 1.2, 0.5), this.game.material(p.white, 'matte')); this.root.add(m); return m; });
    // marks (glowing palms) and their closing rings: one instanced mesh each
    this.cols = { L: new THREE.Color(p.teal).lerp(new THREE.Color(0xffffff), 0.35), R: new THREE.Color(p.pink).lerp(new THREE.Color(0xffffff), 0.2), dim: new THREE.Color(p.dark).lerp(new THREE.Color(p.cream), 0.3), perfect: new THREE.Color(p.gold), good: new THREE.Color(0xffffff) };
    this.marks = new THREE.InstancedMesh(new THREE.CircleGeometry(0.055, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), MAXN);
    this.rings = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.06, 6, 32), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAXN);
    for (const m of [this.marks, this.rings]) { m.frustumCulled = false; this.root.add(m); }
    this.prevIn = [[], []];
    this.dress();
  }

  // round six: a ballroom loggia on the water. An arch behind the balustrade, palazzi and a campanile over a lagoon,
  // a gilt chandelier of candles over the floor, tripod feet and drip pans on the candelabra, urns on the balustrade
  dress() {
    const k = this.kit, p = this.pal, fz = STAND - 0.45;
    palazzi(k, p, { x0: -1.35, x1: 1.35, z: -2.2, hMin: 2.3, hMax: 3.0, seed: 17, tower: -1.0 });
    lagoon(k, p, this.game, { x0: -1.3, x1: 1.3, z0: -1.75, z1: -2.2 });
    archGate(k, p, { w: 2.1, z: -1.62, h: 2.1, rise: 0.38, drapes: true, lanterns: false });
    // the chandelier: a chain, two gilt rings, eight candles and a drop of crystal under it
    const cy = 2.45, cz = PARTNER_Z + 0.25;
    k.cyl(0.005, 0.005, 0.42, [0, cy + 0.32, cz], p.dark, { seg: 4, ground: false });
    k.torus(0.26, 0.014, [0, cy, cz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 28, tseg: 4, ground: false });
    k.torus(0.14, 0.01, [0, cy + 0.08, cz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, tseg: 3, ground: false });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; k.box(0.008, 0.012, 0.27, [Math.cos(a) * 0.13, cy + 0.04, cz + Math.sin(a) * 0.13], p.gold, { rot: [0.3, -a + Math.PI / 2, 0], ground: false }); }
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, x = Math.cos(a) * 0.26, z = cz + Math.sin(a) * 0.26;
      k.cyl(0.022, 0.016, 0.02, [x, cy + 0.02, z], p.gold, { seg: 8, ground: false });
      k.cyl(0.01, 0.01, 0.08, [x, cy + 0.07, z], p.cream, { seg: 6, ground: false });
      k.cone(0.008, 0.025, [x, cy + 0.125, z], p.bulb2, { glow: true, seg: 5, ground: false });
    }
    k.sphere(0.05, [0, cy - 0.06, cz], p.glass, { seg: 10, scale: [1, 1.4, 1], ground: false });
    k.cone(0.03, 0.08, [0, cy - 0.15, cz], p.glass, { rot: [Math.PI, 0, 0], seg: 6, ground: false });
    for (const s of [-1, 1]) {
      const x = s * 0.95, z = STAND - 1.2;
      for (let j = 0; j < 3; j++) { const a = j * 2.09 + 0.5; k.box(0.02, 0.012, 0.2, [x + Math.cos(a) * 0.08, 0.13, z + Math.sin(a) * 0.08], p.gold, { rot: [0, -a + Math.PI / 2, 0], ground: false }); }
      k.sphere(0.04, [x, 0.95, z], p.gold, { seg: 10, scale: [1, 1.4, 1], ground: false });
      for (const dx of [-0.17, 0, 0.17]) k.cyl(0.03, 0.02, 0.015, [x + dx, 1.82, z], p.gold, { seg: 8, ground: false });
      // urns with candle flames on the ends of the balustrade
      const a = s * 1.1, ux = Math.sin(a) * 1.3, uz = fz - Math.cos(a) * 1.3;
      k.lathe([[0, 0], [0.06, 0.01], [0.04, 0.06], [0.08, 0.14], [0.05, 0.22], [0, 0.23]], [ux, 0.8, uz], p.gold, { seg: 10, ground: false });
      lantern(k, p, [s * 1.25, 0.12, STAND - 0.2], 1.4);
    }
    // the floor: a gilt star in the middle and a second inlay ring
    k.torus(0.4, 0.01, [0, 0.145, fz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 32, tseg: 3, ground: false });
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.box(0.04, 0.004, i % 2 ? 0.22 : 0.34, [Math.sin(a) * (i % 2 ? 0.11 : 0.17), 0.146, fz + Math.cos(a) * (i % 2 ? 0.11 : 0.17)], i % 2 ? p.gold : tint(p.cloth1, i), { rot: [0, a, 0], ground: false }); }
  }
  award(points, label, pos) { super.award(points, label, pos); gild(this, pos, 0.5); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.songT0 = -1; this.ended = false; this.nextBeat = 0;
    this.raw = 0; this.awarded = 0; this.nP = 0; this.nG = 0; this.nM = 0; this.lostGlide = 0; this.lastBar = -1;
    for (const n of this.notes) { n.res = null; n.at = 0; n.inT = 0; n.follow = null; n.hand = null; }
    this.inside = [new Set(), new Set()];
    this.detail = '';
    this._draw();
  }
  get song() { return this.songT0 < 0 ? -Infinity : this.turnTime - this.songT0; }
  markPos(n, s = this.song) {
    const u = n.len && s > n.t ? clamp((s - n.t) / n.dur, 0, 1) : 0, q = n.path ? n.path(u) : n.p;
    return new V3(q[0], q[1] + (this.fitY || 0), MARK_Z);
  }
  // the two hands the partner offers before the dance
  startMarks() { return [new V3(-0.2, 1.25 + (this.fitY || 0), MARK_Z), new V3(0.2, 1.25 + (this.fitY || 0), MARK_Z)]; }

  // ------------------------------------------------------------------ per frame
  tick(dt) {
    const hands = this.game.input.hands, play = this.state === 'play' && !this.ended;
    const hp = hands.map(h => h.connected ? h.holdPoint().applyMatrix4(this.inv) : null);
    if (play && this.songT0 < 0) {
      for (let hi = 0; hi < 2; hi++) if (hp[hi] && this.startMarks().some(m => m.distanceTo(hp[hi]) < R_TOUCH + 0.02)) { this._start(hands[hi]); break; }
    }
    if (play && this.songT0 >= 0) {
      const s = this.song;
      for (const n of this.notes) {
        if (n.res === null && s >= n.t - TAKE) {
          const m = this.markPos(n);
          for (let hi = 0; hi < 2; hi++) {
            const inside = !!hp[hi] && hp[hi].distanceTo(m) < R_TOUCH;
            const was = this.inside[hi].has(n.i);
            if (inside && !was) {
              // the hand reached the mark: when?
              const off = s - n.t;
              let res = Math.abs(off) <= PERFECT ? 'perfect' : Math.abs(off) <= GOOD ? 'good' : 'miss';
              if (s - n.t < -TAKE + 1 / 60) res = 'miss';       // it was already sitting there when the mark came
              if (res === 'perfect' && (hi ? 'R' : 'L') !== n.s) res = 'good';
              this._judge(n, res, off, hands[hi], hi);
            }
            if (inside) this.inside[hi].add(n.i); else this.inside[hi].delete(n.i);
            if (n.res !== null) break;
          }
          if (n.res === null && s > n.t + TAKE) this._judge(n, 'miss', TAKE, null, -1);
        } else if (n.res === null) {
          for (let hi = 0; hi < 2; hi++) if (hp[hi] && hp[hi].distanceTo(this.markPos(n)) < R_TOUCH) this.inside[hi].add(n.i); else this.inside[hi].delete(n.i);
        }
        // a glide: count the share of it the touching hand stays on
        if (n.follow && s > n.t && s <= n.t + n.dur) {
          const h = hp[n.hand];
          n.follow.total += dt;
          if (h && h.distanceTo(this.markPos(n)) < R_FOLLOW) { n.follow.on += dt; if (Math.floor(s * 6) !== Math.floor((s - dt) * 6)) hands[n.hand].pulse(0.12, 15); }
        }
        if (n.follow && !n.follow.done && s > n.t + n.dur) this._glideDone(n);
      }
      this._clock();
    }
    this._draw(dt);
  }
  idleTick(dt) { this._draw(dt); }

  _start(h) {
    this.songT0 = this.turnTime + BEATS * this.spb;   // one bar to count in
    this.nextBeat = -BEATS;
    h.pulse(0.4, 40);
    this.game.fx?.say?.('One, two, three...', this.kit.toWorld([0, 1.95, PARTNER_Z]));
    this.log.push({ ev: 'start', t: +this.turnTime.toFixed(2) });
  }
  _judge(n, res, off, h, hi) {
    n.res = res; n.at = this.turnTime; n.hand = hi;
    const wp = this.kit.toWorld(this.markPos(n).toArray());
    if (res === 'perfect') { this.nP++; this.raw += 1; }
    else if (res === 'good') { this.nG++; this.raw += 0.4; }
    else this.nM++;
    if (res !== 'miss') {
      h?.pulse(res === 'perfect' ? 0.45 : 0.3, 30);
      this._chime(n, res === 'perfect' ? 1 : 0.6);
      this.game.fx?.popup?.(res === 'perfect' ? 'perfect!' : 'good', wp, this.player, { color: res === 'perfect' ? '#ffd54f' : '#ffffff', size: 0.09, life: 0.5, rise: 0.1, quiet: true });
      if (n.len) n.follow = { on: 0, total: 0, done: false };
    }
    this.log.push({ ev: 'note', i: n.i, res, off: +off.toFixed(3), t: +this.turnTime.toFixed(2) });
  }
  _glideDone(n) {
    const f = n.follow.total > 0 ? n.follow.on / n.follow.total : 0;
    n.follow.done = true; n.follow.f = f;
    this.raw += clamp((f - 0.1) / 0.75, 0, 1);
    if (f < 0.8) this.lostGlide++;
    this.log.push({ ev: 'glide', i: n.i, f: +f.toFixed(2) });
  }
  maxRaw() { return this.notes.reduce((s, n) => s + (n.len ? 2 : 1), 0); }
  _clock() {
    const s = this.song;
    while (this.nextBeat * this.spb <= s + 0.06 && this.nextBeat < this.songEnd / this.spb) { const b = this.nextBeat++; this._beat(b, b * this.spb - s); }
    const bar = Math.floor(s / (4 * BEATS * this.spb));
    if (bar > this.lastBar && s > 0) { this.lastBar = bar; this._flush(); }
    if (s > this.songEnd + 0.8 && !this.ended) this._end();
  }
  _flush() {
    const total = Math.min(99, Math.round(99 * this.raw / this.maxRaw()));
    if (total > this.awarded) { this.award(total - this.awarded, '', this.kit.toWorld([0, 2.0, PARTNER_Z])); this.awarded = total; }
  }
  _end() {
    this.ended = true;
    for (const n of this.notes) if (n.follow && !n.follow.done) this._glideDone(n);
    this._flush();
    this.detail = `${this.nP} perfect, ${this.nG} good, ${this.nM} missed of ${this.notes.length}${this.lostGlide ? `, ${this.lostGlide} glides lost` : ''}`;
    if (!this.nM && !this.lostGlide) {
      this.makeAce(this.kit.toWorld([0, 1.9, PARTNER_Z]));
      this.game.fx?.burst?.('confetti', this.kit.toWorld([0, 1.6, STAND - 0.6]), this.pal.gold);
      this.detail = 'A perfect waltz! ' + this.detail;
    } else this.game.fx?.say?.('Bravo!', this.kit.toWorld([0, 1.95, PARTNER_Z]));
    this.later(0.8, () => this.clear());
  }

  // ------------------------------------------------------------------ sound (Web Audio, silent in tests): oom-pah-pah
  _bus(gain) {
    const a = this.game.audio, c = a?.ctx;
    if (!c || c.state !== 'running') return null;
    const g = c.createGain(); g.gain.value = gain; g.connect(a.sfx || c.destination);
    setTimeout(() => { try { g.disconnect(); } catch { } }, 3000);
    return { c, out: g };
  }
  _note(b, f, t, dur, vol, type = 'triangle') {
    const o = b.c.createOscillator(), g = b.c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(b.out); o.start(t); o.stop(t + dur + 0.05);
  }
  _beat(beat, ahead) {
    const b = this._bus(0.5); if (!b) return;
    const t = b.c.currentTime + Math.max(0.002, ahead), bar = Math.floor(beat / BEATS), one = ((beat % BEATS) + BEATS) % BEATS === 0;
    const roots = [0, 7, 5, 7, 0, 9, 5, 7], r = beat < 0 ? 0 : roots[((bar % 8) + 8) % 8], hz = m => 220 * Math.pow(2, m / 12);
    if (one) this._note(b, hz(r - 24), t, 0.5, 0.35, 'sine');
    else for (const m of [r, r + 4, r + 7]) this._note(b, hz(m), t, 0.22, 0.06);
  }
  _chime(n, k) {
    const b = this._bus(0.4); if (!b) return;
    const deg = [0, 2, 4, 7, 9, 12, 14][(n.i * 3) % 7];
    this._note(b, 440 * Math.pow(2, deg / 12), b.c.currentTime + 0.003, 0.6, 0.12 * k, 'sine');
  }

  // ------------------------------------------------------------------ drawing
  _draw(dt = 0) {
    const s = this.song, m4 = new THREE.Matrix4(), q = new Q(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
    let nm = 0;
    const shows = [];
    if (this.state === 'play' && this.songT0 < 0) for (const [i, p] of this.startMarks().entries()) shows.push({ p, col: this.cols[i ? 'R' : 'L'], ring: 1.3 + 0.2 * Math.sin(this.turnTime * 3) });
    if (Number.isFinite(s)) for (const n of this.notes) {
      const ahead = n.t - s;
      if (ahead > APPROACH) continue;
      const gliding = n.follow && !n.follow.done;
      if (!gliding && n.res !== null && this.turnTime - n.at > 0.15) continue;
      if (!gliding && n.res === null && ahead < -TAKE) continue;
      const col = n.res === 'miss' ? this.cols.dim : n.res ? this.cols[n.res] : this.cols[n.s];
      shows.push({ p: this.markPos(n), col, ring: n.res === null ? 1 + 1.8 * clamp(ahead / APPROACH, 0, 1) : 0 });
    }
    for (const sh of shows.slice(0, MAXN)) {
      m4.compose(sh.p, q, new V3(1, 1, 1)); this.marks.setMatrixAt(nm, m4); this.marks.setColorAt(nm, sh.col);
      const r = 0.06 * sh.ring;
      m4.compose(sh.p.clone().add(new V3(0, 0, 0.002)), q, sh.ring ? new V3(r, r, r) : new V3(0, 0, 0)); this.rings.setMatrixAt(nm, m4); this.rings.setColorAt(nm, sh.col);
      nm++;
    }
    for (let i = nm; i < MAXN; i++) { this.marks.setMatrixAt(i, hide); this.rings.setMatrixAt(i, hide); }
    for (const m of [this.marks, this.rings]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    // the partner sways on the waltz and reaches its hands toward the marks it is offering
    const ph = Number.isFinite(s) ? s / (BEATS * this.spb) : (this.turnTime || 0) * 0.3;
    this.partner.rotation.set(0, Math.sin(ph * Math.PI) * 0.12, Math.sin(ph * Math.PI * 2) * 0.025);
    const fy = this.fitY || 0;
    for (const [i, side] of ['L', 'R'].entries()) {
      const mine = shows.find((sh, j) => j < MAXN && sh.col === this.cols[side]);
      const target = (mine ? mine.p.clone() : new V3((i ? 0.22 : -0.22), 1.15 + fy, MARK_Z)).add(new V3(0, 0, -0.045));
      const g = this.gloves[i];
      g.position.lerp(target, dt ? clamp(dt * 10, 0, 1) : 1);
      const sh = new V3(i ? 0.14 : -0.14, 1.4, PARTNER_Z + 0.04), d = g.position.clone().sub(sh);
      const a = this.arms[i]; a.position.copy(sh); a.scale.set(1, 1, Math.max(0.05, d.length())); a.lookAt(this.kit.toWorld(g.position.toArray()));
    }
  }
  finish() { super.finish(); }
  aimTargets() { return []; }

  // ------------------------------------------------------------------ a scripted dancer, both hands
  // Touches the partner's offered hand to start, then each hand dances its own marks: it waits a few cm in front of the
  // next one and moves in so it arrives on the beat (off by a timing and an aim error by skill), follows glides a little
  // behind, then draws back.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), Pk = {};
    for (const key in BOT) Pk[key] = Math.max(0, bySkill(skill, BOT[key]));
    const day = 0.85 + 0.3 * rnd(); Pk.timing *= day; Pk.aim *= day;
    const q = this.kit.quatWorld([0.2, 0, 0]), V_IN = 0.55, BACK = new V3(0, 0, 0.12);
    const toW = v => this.kit.toWorld(v.toArray());
    const off = side => d.hand(side).holdOffset.clone().applyQuaternion(q);
    const plan = { L: [], R: [] };
    for (const n of this.notes) {
      if (rnd() < Pk.lapse) continue;
      plan[n.s].push({ n, at: n.t + Pk.timing * g(), err: new V3(Pk.aim * g(), Pk.aim * g(), Pk.aim * 0.5 * g()), lag: Pk.lag * (0.6 + 0.8 * rnd()) });
    }
    const run = (S) => {
      const side = S === 'L' ? 'left' : 'right', list = plan[S];
      let k = 0, hp = new V3(S === 'L' ? -0.2 : 0.2, 1.1, MARK_Z + 0.2);
      const go = (goal, dt, v = 1.6) => { const dv = goal.clone().sub(hp), st = v * dt; if (dv.length() <= st) hp.copy(goal); else hp.addScaledVector(dv.normalize(), st); };
      return d.custom(side, (h, t, dt) => {
        if (!alive()) return true;
        const s = this.song;
        if (!Number.isFinite(s)) {
          // the right hand starts the dance by touching the partner's offered hand
          const sm = this.startMarks()[S === 'L' ? 0 : 1];
          go(S === 'R' && this.turnTime > 0.6 ? sm : sm.clone().add(BACK.clone().multiplyScalar(1.5)), dt, 0.8);
        } else {
          while (k < list.length && s > list[k].at + (list[k].n.len ? list[k].n.dur + 0.1 : 0.15)) k++;
          const nx = list[k];
          if (!nx) go(new V3(S === 'L' ? -0.2 : 0.2, 1.1, MARK_Z + 0.2), dt);
          else {
            const lead = (0.12 - R_TOUCH) / V_IN;
            const mark = this.markPos(nx.n, Math.max(nx.n.t, s - nx.lag)).add(nx.err);
            if (s < nx.at - lead - 0.01) go(this.markPos(nx.n, nx.n.t).add(nx.err).add(BACK), dt);    // wait in front of it
            else if (s < nx.at + 0.12 || nx.n.len) go(mark, dt, nx.n.len && s > nx.at ? 2.5 : V_IN);    // move in (and follow)
            else go(mark.clone().add(BACK), dt);
          }
        }
        h.quat.copy(q); h.pos.copy(toW(hp)).sub(off(side)); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        return false;
      });
    };
    await Promise.all([run('L'), run('R')]);
  }
}

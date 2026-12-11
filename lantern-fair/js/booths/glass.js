// MURANO GLASS: a glassblower's bench in the Arsenale, the glory hole of a brick furnace glowing behind it. On the rack:
// a blowpipe with a glowing gather of molten glass on its end, and a wet wooden paddle. Pick up the pipe (that starts
// the glass cooling: about 30 seconds of working heat) and make the vase on the master's pattern card: its shape glows
// faintly round your gather as a ghost.
//  - TURN: twist your wrist back and forth all the time. Glass that isn't turning sags toward the ground and goes
//    lopsided; turning keeps it centred.
//  - STRETCH: point the pipe down and the gather droops longer; hold it level and it stops; tip it up and it slumps back.
//  - BLOW: hold the other button on the pipe hand (or A / X) to blow: the gather swells, most of all in its belly.
//  - SHAPE: press the edge of the paddle (other hand) against the glass to push it in there: a waist, a neck. Keep
//    turning while you press, or the paddle just flattens one side.
//  - DONE: set the pipe back on its rack (or let the glass cool) and the master holds your piece against the card.
// Real-life trick (from the furnaces of Murano): gravity does half the work. Swing the pipe down to lengthen, level to
// hold, and blow in short puffs; the glass keeps moving after you stop, so stop a little early. Never stop turning.
// Points: how well your piece matches the card (its outline, its length, how round it is): 64% match is nothing, 95% is
// 99. ACE: a 95% match or better.
// Layouts: BUD VASE (tall and slim with a pinched neck); ROUND BOWL (short and wide, a waist under a flared rim); AMPHORA (long, a narrow neck and a
// full belly).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { gate, palazzo, lantern, tint, terracotta, stone, C } from './titandeco.js';

const STAND = 0.35;
const PIPE = 0.72, BLADE = 0.27;                         // the gather's place on the pipe, the paddle's edge (in front of each grip)
const N = 10, WORK = 30;                                 // stations along the gather; seconds of working heat
const BLOW = 0.026, STRETCH = 0.06, SAG = 0.015, CENTRE = 1.5, PRESS = 25;   // rates (m/s, m/s, m/s, 1/rad, 1/s)
const R_MIN = 0.008;
const lerpPts = (pts, u) => { if (u <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (u <= pts[i][0]) { const [a, ra] = pts[i - 1], [b, rb] = pts[i]; return ra + (rb - ra) * (u - a) / (b - a); } return pts[pts.length - 1][1]; };
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);

// the card: height H (m), radius along the vase (u = 0 at the pipe, 1 at the foot), and how far off the outline may
// be on average before the match is nothing (tol, m: a wide bowl shows every wobble, so it is judged closer)
const LAYOUTS = [
  { name: 'Bud Vase', H: 0.19, tol: 0.04, pts: [[0, 0.018], [0.25, 0.0115], [0.5, 0.024], [0.75, 0.033], [1, 0.031]] },
  { name: 'Round Bowl', H: 0.14, tol: 0.042, pts: [[0, 0.03], [0.18, 0.024], [0.5, 0.044], [0.75, 0.05], [1, 0.045]] },
  { name: 'Amphora', H: 0.22, tol: 0.045, pts: [[0, 0.016], [0.2, 0.014], [0.42, 0.03], [0.65, 0.041], [0.85, 0.036], [1, 0.027]] },
];

export default class MuranoGlass extends Booth {
  static info = {
    id: 'glass', name: 'Murano Glass', icon: 'vase',
    how: 'Keep turning the pipe. Point it down to stretch, hold A to blow, press with the paddle to shape. Match the card!', ace: 'A 95% match',
    items: 2, shell: { w: 2.8, d: 2.8, counter: false, roof: false }, wrap: 1.6, tray: 'side',
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]);
    // the furnace: brick dome with a glowing mouth, the bench with its rails, the rack
    k.box(1.4, 1.2, 0.7, [0, 0.6, -1.35], p.red, { collide: true, mat: 'wood' });
    k.sphere(0.62, [0, 1.2, -1.35], p.red, { seg: 16, scale: [1.1, 0.7, 0.55] });
    k.cyl(0.2, 0.2, 0.05, [0, 1.0, -0.99], p.bulb2, { rot: [Math.PI / 2, 0, 0], glow: true, seg: 20 });
    k.torus(0.22, 0.03, [0, 1.0, -0.98], p.dark, { seg: 20 });
    k.box(1.0, 0.06, 0.4, [0, 0.6, -0.45], p.wood, { collide: true, mat: 'wood' });
    for (const s of [-1, 1]) { k.box(0.05, 0.6, 0.05, [s * 0.45, 0.3, -0.45], p.deck, {}); k.box(0.04, 0.04, 0.5, [s * 0.3, 0.68, -0.45], p.metal, {}); }
    k.box(0.5, 0.04, 0.1, [0, 0.86, STAND - 0.42], p.trim, {});
    for (const x of [-0.14, 0.14]) k.box(0.03, 0.86, 0.03, [x, 0.43, STAND - 0.42], p.post, {});
    // the master's card on an easel: the vase in gold outline
    const cx = 0.42, cy = 1.2, cz = -0.55;
    k.box(0.3, 0.36, 0.01, [cx, cy, cz], p.cream, { rot: [0, -0.4, 0] });
    for (let i = 0; i <= 16; i++) for (const s of [-1, 1]) {
      const u = i / 16, r = lerpPts(L.pts, u) * 2.2, y = cy + 0.14 - u * L.H * 1.25;
      const off = new V3(s * r, 0, 0.008).applyAxisAngle(new V3(0, 1, 0), -0.4);
      k.sphere(0.005, [cx + off.x, y, cz + off.z], p.gold, { seg: 5 });
    }
    // the gather (rebuilt as it changes) and its ghost, both drawn at the end of the pipe
    this.gather = new THREE.Mesh(new THREE.BufferGeometry(), this.game.material(p.bulb, 'glow'));
    this.ghost = new THREE.Mesh(this.lathe(i => lerpPts(L.pts, i / (N - 1)), L.H), new THREE.MeshBasicMaterial({ color: p.teal, transparent: true, opacity: 0.2, depthWrite: false }));
    this.game.scene.add(this.gather); this.game.scene.add(this.ghost);
    (this.dyn ||= []).push(this.gather, this.ghost);
    this.decor();
  }

  // ---- round six: the Arsenale glass works. Brick courses and a chimney on the furnace, a gilt glory hole, display
  // shelves of finished Murano pieces, a palazzo of the Arsenale behind, a Venetian gate over the bench, a heat gauge.
  decor() {
    const k = this.kit, p = this.pal, tc = terracotta(p), st = stone(p);
    // brick courses on the furnace front (z = -1.0), offset like real bricks
    for (let j = 0; j < 7; j++) {
      const y = 0.1 + j * 0.16, n = 7 + (j % 2), bw = 1.4 / n;
      for (let i = 0; i < n; i++) {
        const x = -0.7 + bw * (i + 0.5) - (j % 2) * bw * 0.25;
        if (Math.abs(x) > 0.66 || (Math.abs(x) < 0.36 && y > 0.66)) continue;
        k.box(bw * 0.92, 0.135, 0.012, [x, y, -0.995], tint(C(p.red).lerp(tc, 0.4), i * 3 + j, 0.18), { shade: 0.1 });
      }
    }
    for (const s of [-1, 1]) k.box(0.05, 1.2, 0.74, [s * 0.715, 0.6, -1.35], C(p.red).multiplyScalar(0.8), {});
    // the glory hole: a stone arch of voussoirs, a gilt ring, glowing embers below, two little side ports
    k.torus(0.27, 0.035, [0, 1.0, -0.975], st, { seg: 24, tseg: 6, ground: false });
    k.torus(0.31, 0.012, [0, 1.0, -0.97], p.gold, { seg: 24, tseg: 4, ground: false });
    for (let i = 0; i < 7; i++) { const a = Math.PI * (0.1 + 0.8 * i / 6); k.box(0.07, 0.1, 0.05, [Math.cos(a) * 0.34, 1.0 + Math.sin(a) * 0.34, -0.98], i === 3 ? p.gold : tint(st, i, 0.1), { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    for (const s of [-1, 1]) { k.cyl(0.06, 0.06, 0.03, [s * 0.42, 0.42, -0.99], p.bulb, { rot: [Math.PI / 2, 0, 0], glow: true, seg: 14 }); k.torus(0.07, 0.014, [s * 0.42, 0.42, -0.985], p.dark, { seg: 14, tseg: 4 }); }
    k.box(0.5, 0.04, 0.03, [0, 0.66, -0.985], p.bulb2, { glow: true });
    // the chimney on the dome
    k.cyl(0.17, 0.22, 1.1, [0, 2.05, -1.5], tc, { seg: 10 });
    for (const y of [1.7, 2.1, 2.5]) k.cyl(0.2, 0.2, 0.04, [0, y, -1.5], tint(st, y * 7, 0.08), { seg: 10, ground: false });
    k.cyl(0.25, 0.19, 0.12, [0, 2.66, -1.5], st, { seg: 10, ground: false });
    k.cyl(0.15, 0.15, 0.02, [0, 2.725, -1.5], C(p.dark), { seg: 10, ground: false });
    k.cyl(0.13, 0.13, 0.015, [0, 2.73, -1.5], p.bulb, { seg: 10, glow: true });
    // a water bucket by the furnace (for the paddle)
    k.cyl(0.11, 0.09, 0.22, [-0.6, 0.11, -0.75], p.wood, { seg: 12 });
    for (const y of [0.05, 0.17]) k.torus(0.1 + (y > 0.1 ? 0.01 : 0), 0.008, [-0.6, y, -0.75], p.metal, { rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 4 });
    k.cyl(0.095, 0.095, 0.01, [-0.6, 0.21, -0.75], C(p.accent).multiplyScalar(0.6), { seg: 12, ground: false });
    // display shelves of finished glass on both sides: three shelves, pieces in Murano colours
    const glassCols = [p.teal, p.pink, p.accent, p.purple, p.glass, p.gold, p.green, p.red];
    for (const s of [-1, 1]) {
      const x = s * 1.08, z = -1.55;
      for (const dx of [-0.22, 0.22]) k.box(0.04, 1.75, 0.04, [x + dx, 0.875, z], p.wood, {});
      k.box(0.5, 0.08, 0.3, [x, 1.79, z], p.trim, {});
      k.box(0.52, 0.015, 0.31, [x, 1.75, z], p.gold, { ground: false });
      for (let j = 0; j < 3; j++) {
        const y = 0.55 + j * 0.42;
        k.box(0.48, 0.025, 0.26, [x, y, z], tint(p.wood, j + s, 0.1), {});
        k.box(0.48, 0.01, 0.012, [x, y + 0.012, z + 0.13], p.gold, { ground: false });
        for (let i = 0; i < 3; i++) {
          const c = glassCols[(i + j * 3 + (s > 0 ? 4 : 0)) % glassCols.length], h = 0.12 + ((i * 0.37 + j * 0.21) % 1) * 0.12, xx = x - 0.15 + i * 0.15;
          const prof = (i + j) % 3 === 0 ? [[0.001, 0], [0.04, 0.005], [0.05, 0.4], [0.02, 0.75], [0.018, 0.9], [0.03, 1]] : (i + j) % 3 === 1 ? [[0.001, 0], [0.03, 0.01], [0.06, 0.35], [0.04, 0.8], [0.05, 1]] : [[0.001, 0], [0.025, 0.02], [0.03, 0.1], [0.012, 0.25], [0.012, 0.6], [0.055, 0.8], [0.06, 1]];
          k.lathe(prof.map(([r, yy]) => [r, yy * h]), [xx, y + 0.012, z], c, { seg: 12, ground: false, shade: 0.05 });
          k.torus(prof[prof.length - 1][0], 0.004, [xx, y + 0.012 + h, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 12, tseg: 3, ground: false });
        }
      }
      lantern(k, p, [x, 1.75, z + 0.14], 0.9, s > 0 ? p.bulb : p.bulb2);
    }
    // the Arsenale behind: a palazzo front with its campanile, and the gate over the bench
    palazzo(k, p, { w: 2.7, z: -2.62, h: 2.4, arches: 3, seed: 11, campanile: 'right' });
    gate(k, p, { w: 2.36, z: -0.82, h: 2.25, half: 0.62 });
    // the heat gauge: a brass-cased glass tube on the furnace front; its glowing column falls as the glass cools
    k.box(0.07, 0.62, 0.04, [-0.55, 1.25, -0.98], p.gold, { ground: false });
    k.cyl(0.022, 0.022, 0.56, [-0.55, 1.25, -0.955], p.dark, { seg: 10, ground: false });
    k.sphere(0.04, [-0.55, 0.94, -0.955], p.bulb, { glow: true, seg: 10 });
    for (let j = 0; j <= 4; j++) k.box(0.03, 0.006, 0.01, [-0.515, 0.98 + j * 0.13, -0.955], p.dark, { ground: false });
    this.gaugeMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 8).translate(0, 0.5, 0), this.gaugeMat);
    this.gauge.position.set(-0.55, 0.97, -0.94);
    this.gauge.scale.y = 0.54;
    this.root.add(this.gauge);
  }
  // a vase shape along -Z from the pipe end: radius per station, length len, its centre line pushed sideways by bend
  lathe(rad, len, bend = null) {
    const pts = [];
    for (let i = 0; i < N; i++) pts.push(new THREE.Vector2(Math.max(0.001, rad(i)), -i / (N - 1) * len));
    pts.push(new THREE.Vector2(0.001, -len - rad(N - 1) * 0.6));
    const g = new THREE.LatheGeometry(pts, 18);
    g.rotateX(Math.PI / 2);   // the lathe's y axis becomes -z (down the pipe)
    if (bend) { const a = g.attributes.position; for (let j = 0; j < a.count; j++) { const t = clamp(-a.getZ(j) / Math.max(0.02, len), 0, 1.2); a.setX(j, a.getX(j) + bend.x * t * t); a.setY(j, a.getY(j) + bend.y * t * t); } }
    g.computeVertexNormals();
    return g;
  }

  // ------------------------------------------------------------------ the pipe and the paddle
  makeItem(i) {
    const p = this.pal;
    if (i === 0) {
      const geo = merged([
        { geom: new THREE.CylinderGeometry(0.016, 0.016, 0.16, 10), color: p.wood, pos: [0, 0, 0], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.CylinderGeometry(0.008, 0.008, PIPE - 0.08, 8), color: p.metal, pos: [0, 0, -(PIPE - 0.08) / 2 - 0.08], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.SphereGeometry(0.012, 8, 6), color: p.gold, pos: [0, 0, 0.085] },
        // round six: a mouthpiece, grip rings, brass ferrules and a heat guard where the wood meets the steel
        { geom: new THREE.CylinderGeometry(0.006, 0.01, 0.03, 10), color: p.gold, pos: [0, 0, 0.105], rot: [Math.PI / 2, 0, 0] },
        ...[-0.05, 0, 0.05].map(z => ({ geom: new THREE.TorusGeometry(0.0165, 0.0025, 4, 12), color: p.trim, pos: [0, 0, z] })),
        { geom: new THREE.CylinderGeometry(0.019, 0.019, 0.012, 12), color: p.gold, pos: [0, 0, -0.082], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.CylinderGeometry(0.028, 0.012, 0.02, 14), color: p.gold, pos: [0, 0, -0.1], rot: [Math.PI / 2, 0, 0] },
        ...[0.3, 0.5].map(f => ({ geom: new THREE.CylinderGeometry(0.0105, 0.0105, 0.012, 8), color: p.gold, pos: [0, 0, -0.08 - (PIPE - 0.08) * f], rot: [Math.PI / 2, 0, 0] })),
        { geom: new THREE.CylinderGeometry(0.009, 0.009, 0.1, 8), color: C(p.metal).multiplyScalar(0.55), pos: [0, 0, -PIPE + 0.05], rot: [Math.PI / 2, 0, 0] },
      ]);
      const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], [{ type: 'capsule', r: 0.018, hh: 0.08, quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }], { mat: 'metal', mass: 0.6 });
      this.pipe = this.item(t, { kind: 'pipe', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.06 });
      return this.pipe;
    }
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.013, 0.013, 0.14, 8), color: p.wood, pos: [0, 0, -0.02], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.05, 0.012, 0.15), color: p.deck, pos: [0, 0, -BLADE + 0.05] },
      // round six: a darker wet edge, a brass collar, a knob and a gilt band on the handle
      { geom: new THREE.BoxGeometry(0.052, 0.013, 0.02), color: C(p.deck).multiplyScalar(0.6), pos: [0, 0, -BLADE - 0.02] },
      { geom: new THREE.CylinderGeometry(0.017, 0.015, 0.025, 10), color: p.gold, pos: [0, 0, -0.095], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.018, 10, 8), color: p.trim, pos: [0, 0, 0.055] },
      { geom: new THREE.TorusGeometry(0.014, 0.0025, 4, 12), color: p.gold, pos: [0, 0, 0.02] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], [{ type: 'capsule', r: 0.015, hh: 0.07, pos: new V3(0, 0, -0.02), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }], { mat: 'wood', mass: 0.2 });
    this.paddle = this.item(t, { kind: 'paddle', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.06 });
    return this.paddle;
  }
  // both stand in the rack in front of you, handles up: the pipe on the left, the paddle on the right
  slotPos(i) { return this.kit.toWorld([i === 0 ? -0.1 : 0.1, i === 0 ? 0.95 + 0.0 : 0.95, STAND - 0.42]); }
  restQuat(it) { return this.kit.quatWorld([-Math.PI / 2 + (it?.kind === 'pipe' ? 0.12 : 0.1), 0, 0]); }

  pose(it, out = { p: new V3(), q: new Q() }) {
    if (it.state === 'held' && it.hand) it._target(it.hand, out.p, out.q); else { out.p.copy(it.position); out.q.copy(it.quaternion); }
    return out;
  }
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.judged = false; this.prevQ = null; this.spin = 0; this.blowing = false; this.touching = 0;
    this.len = 0.07; this.r = [...Array(N).keys()].map(i => 0.016 + 0.006 * Math.sin(Math.PI * i / (N - 1)));
    this.sag = new THREE.Vector2();
    this.redraw();
    this.detail = '';
  }
  get heat() { return this.t0 < 0 ? 1 : clamp(1 - (this.turnTime - this.t0) / WORK, 0, 1); }

  // ------------------------------------------------------------------ per frame: the glass
  tick(dt) {
    for (const it of [this.pipe, this.paddle]) if (it.state === 'flying' && it.position.y < this.root.position.y + 0.25) this.toTray(it);
    if (this.state !== 'play' || this.judged) { this.redraw(); return; }
    const pipe = this.pipe, h = pipe.hand;
    if (this.t0 < 0) { if (pipe.state !== 'held') { this.redraw(); return; } this.t0 = this.turnTime; this.game.audio?.play('whoosh', { pos: pipe.position, strength: 0.3 }); }
    // the pipe let go after some work, or the glass cooled: the master judges it
    if ((pipe.state !== 'held' && this.turnTime - this.t0 > 5) || this.heat <= 0) { this.judge(); return; }
    if (pipe.state !== 'held') { this.redraw(); return; }
    const s = Math.max(0.15, this.heat), { p, q } = this.pose(pipe), d = new V3(0, 0, -1).applyQuaternion(q);
    // turning: the hand's spin about the pipe's own line
    let w = 0;
    if (this.prevQ) { const dq = q.clone().multiply(this.prevQ.clone().invert()); if (dq.w < 0) { dq.x *= -1; dq.y *= -1; dq.z *= -1; dq.w *= -1; } const ang = 2 * Math.acos(clamp(dq.w, -1, 1)), sn = Math.sqrt(Math.max(1e-12, 1 - dq.w * dq.w)); w = ang > 1e-5 ? new V3(dq.x / sn, dq.y / sn, dq.z / sn).dot(d) * ang / dt : 0; }
    this.prevQ = q.clone();
    this.spin += (Math.abs(w) - this.spin) * Math.min(1, dt * 6);
    // gravity: along the pipe it stretches (or slumps back), across it the glass sags unless it keeps turning
    const gW = new V3(0, -1, 0).applyQuaternion(this.rootQ.clone().invert()).applyQuaternion(this.rootQ);
    const along = gW.dot(d), perp = gW.clone().addScaledVector(d, -along).applyQuaternion(q.clone().invert());
    const L0 = this.len;
    this.len = clamp(this.len + STRETCH * along * s * dt, 0.05, 0.32);
    if (this.len !== L0) { const k = Math.sqrt(L0 / this.len); for (let i = 0; i < N; i++) this.r[i] *= k; }
    this.sag.x += perp.x * SAG * s * dt; this.sag.y += perp.y * SAG * s * dt;
    this.sag.multiplyScalar(Math.exp(-CENTRE * this.spin * dt));
    // blowing: the other button on the pipe hand, or A / X
    this.blowing = !!h && ((h.holdBtn === 'grip' ? h.trigger > 0.5 : h.grip > 0.5) || h.a);
    if (this.blowing) for (let i = 0; i < N; i++) { const u = i / (N - 1); this.r[i] += BLOW * (0.35 + 0.65 * Math.sin(Math.PI * (0.05 + 0.6 * u))) * s * dt; }   // the hot far end swells most
    if (this.blowing && Math.floor(this.turnTime * 8) !== Math.floor((this.turnTime - dt) * 8)) h?.pulse(0.1, 20);
    // the paddle's edge pushes the glass in where it touches
    const pd = this.paddle;
    this.touching = 0;
    if (pd.state === 'held') {
      const { p: pp, q: pq } = this.pose(pd), B = new V3(0, 0, -BLADE).applyQuaternion(pq).add(pp);
      const tip = new V3(0, 0, -PIPE).applyQuaternion(q).add(p), rel = B.clone().sub(tip), ax = rel.dot(d), off = rel.clone().addScaledVector(d, -ax), rho = off.length();
      const i = Math.round(ax / this.len * (N - 1));
      for (const j of [i - 1, i, i + 1]) {
        // the paddle's edge is rounded (3 cm): next to where it presses it reaches less deep
        const dx = (j / (N - 1)) * this.len - ax, depth = Math.max(R_MIN, rho + dx * dx / 0.06);
        if (j < 0 || j >= N || depth >= this.r[j] + 0.004) continue;
        this.r[j] = Math.max(R_MIN, this.r[j] - Math.max(0, this.r[j] - depth) * Math.min(1, PRESS * s * dt));
        this.touching++;
        // not turning: the paddle dents one side instead
        if (this.spin < 1.2) { const o = off.clone().applyQuaternion(q.clone().invert()).normalize(); this.sag.x -= o.x * 0.02 * dt; this.sag.y -= o.y * 0.02 * dt; }
      }
      if (this.touching) { pd.hand?.pulse(0.15, 15); if (Math.floor(this.turnTime * 6) !== Math.floor((this.turnTime - dt) * 6)) this.game.audio?.play('drip', { pos: B, strength: 0.25 }); }
    }
    this.redraw();
  }

  redraw() {
    const { p, q } = this.pose(this.pipe), tip = new V3(0, 0, -PIPE).applyQuaternion(q).add(p);
    this.gather.geometry.dispose();
    this.gather.geometry = this.lathe(i => this.r[i] ?? 0.016, this.len ?? 0.07, this.sag);
    this.gather.position.copy(tip); this.gather.quaternion.copy(q);
    this.ghost.position.copy(tip); this.ghost.quaternion.copy(q);
    this.ghost.visible = this.state === 'play' && !this.judged;
    if (this.gauge) { const ht = clamp(this.heat ?? 1, 0, 1); this.gauge.scale.y = Math.max(0.01, 0.54 * ht); this.gaugeMat.color.set(this.pal.bulb).lerp(new THREE.Color(this.pal.accent), 1 - ht); }
    const c = this.gather.material.color;
    if (this.heat < 1) c.set(this.pal.bulb).lerp(new THREE.Color(this.pal.glass), 1 - this.heat);
  }

  // how well it matches the card: outline (radius at 16 heights), length, roundness
  match() {
    const L = this.L, H = L.H, M = 16;
    let e = 0;
    for (let j = 0; j < M; j++) {
      const x = (j + 0.5) / M * Math.max(H, this.len), want = x <= H ? lerpPts(L.pts, x / H) : 0;
      const u = x / this.len, have = u <= 1 ? (() => { const f = u * (N - 1), i = Math.min(N - 2, Math.floor(f)); return this.r[i] + (this.r[i + 1] - this.r[i]) * (f - i); })() : 0;
      e += Math.abs(have - want);
    }
    e /= M;
    const outline = 1 - e / L.tol, length = Math.abs(this.len - H) / H, round = clamp(this.sag.length() / 0.03, 0, 1);
    return clamp(outline - length * 0.3 - round * 0.06, 0, 1);
  }
  judge() {
    this.judged = true;
    const m = this.match(), at = this.kit.toWorld([0, 1.45, -0.4]);
    this.log.push({ ev: 'judge', match: +m.toFixed(3), len: +this.len.toFixed(3), sag: +this.sag.length().toFixed(4), t: this.turnTime, r: this.r.map(v => +(v * 1000).toFixed(0)).join(' '), want: this.r.map((v, i) => +(lerpPts(this.L.pts, clamp(i / (N - 1) * this.len / this.L.H, 0, 1)) * 1000).toFixed(0)).join(' ') });
    this.detail = `${Math.round(m * 100)}% match`;
    if (m >= 0.95) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); }
    else { const pts = Math.round(clamp((m - 0.64) / 0.31, 0, 1) * 99); if (pts) { this.award(pts, `${Math.round(m * 100)}% match`, at); this.game.fx?.burst?.('sparkle', at, this.pal.bulb2); } else this.game.fx?.say?.('The master shakes his head kindly. Try again!', at); }
    this.game.audio?.play('glass', { pos: at, strength: 0.6 });
    this.later(1.0, () => this.clear());
  }
  finish() {
    for (const t of [this.pipe, this.paddle]) { if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; } this.toTray(t); }
    super.finish();
  }
  idleTick() { this.redraw(); }
  aimTargets() { return [this.kit.toWorld([0, 1.0, -0.3])]; }

  // ------------------------------------------------------------------ a scripted glassblower
  // Pipe in one hand, paddle in the other. Rolls the wrist back and forth the whole time (a young child forgets now
  // and then), points the pipe down until the gather looks long enough, levels it, blows in puffs until the belly looks
  // full enough, then presses the paddle down the neck to the card's line. Every "looks right" has an error by skill.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.judged;
    const g = gaussOf(rnd), sx = this.side || 1, ps = sx === -1 ? 'left' : 'right', os = sx === -1 ? 'right' : 'left';
    const day = Math.exp(0.55 * g());   // some turns go better than others
    const L = this.L, P = { len: bySkill(skill, [0.2, 0.1, 0.026]) * day, belly: bySkill(skill, [0.3, 0.15, 0.04]) * day, neck: bySkill(skill, [0.35, 0.17, 0.045]) * day, lapse: bySkill(skill, [0.6, 0.2, 0.02]), roll: bySkill(skill, [1.6, 2.2, 2.8]) };
    const eL = P.len * g() + bySkill(skill, [0.08, 0.03, 0]), eB = P.belly * g() + bySkill(skill, [0.16, 0.06, 0]);   // the less practised blow and stretch a little too much
    await d.grab(ps, this.pipe, null);
    await d.grab(os, this.paddle, this.kit.toWorld([0.25 * -sx, 1.1, STAND - 0.15]));
    const base = this.kit.toWorld([0.08 * sx, 1.08, STAND - 0.12]);
    let pitch = -1.15, t = 0, lapseT = 0, phase = 'stretch', ni = 0, pressT = 0;
    const qOf = (pt, roll) => this.rootQ.clone().multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), pt)).multiply(new Q().setFromAxisAngle(new V3(0, 0, -1), roll));
    const tipNow = () => { const { p, q } = this.pose(this.pipe); return { tip: new V3(0, 0, -PIPE).applyQuaternion(q).add(p), d: new V3(0, 0, -1).applyQuaternion(q) }; };
    const H = L.H, bellyWant = Math.max(...[0.5, 0.6, 0.7, 0.8].map(u => lerpPts(L.pts, u))) * (1 + eB);
    const paddleHand = d.hand(os);
    // the paddle hand: hovers aside, then presses station by station along the neck
    const paddleJob = d.custom(os, (h, tt, dt) => {
      if (!alive()) return true;
      const { tip, d: dir } = tipNow(), side = new V3(1, 0, 0).applyQuaternion(this.rootQ).multiplyScalar(-sx);
      let want;
      if (phase !== 'shape') want = tip.clone().addScaledVector(side, 0.12).add(new V3(0, 0.05, 0));
      else {
        const u = ni / (N - 1), x = u * this.len, r0 = lerpPts(L.pts, clamp(x / H, 0, 1)) * (1 + P.neck * this.noise[ni]);
        want = tip.clone().addScaledVector(dir, x).addScaledVector(side, Math.max(R_MIN, r0));
      }
      const B = want.clone().sub(new V3(0, 0, -BLADE).applyQuaternion(h.quat));
      h.pos.lerp(B, Math.min(1, dt * 14)); h.aimPos.copy(h.pos);
      return false;
    });
    void paddleJob; void paddleHand;
    this.noise = [...Array(N).keys()].map(() => g());
    await d.custom(ps, (h, tt, dt) => {
      if (!alive()) return true;
      t += dt;
      // the wrist keeps rolling, unless a lapse
      if (lapseT > 0) lapseT -= dt; else if (rnd() < P.lapse * dt * 0.5) lapseT = 1.0;
      const roll = lapseT > 0 ? 0.0 : 1.1 * Math.sin(t * P.roll * 1.0);
      if (phase === 'stretch') { pitch = -1.15; if (this.len >= H * (1 + eL) - 0.007) phase = 'blow'; }
      else { pitch += (-0.02 - pitch) * Math.min(1, dt * 14); }
      if (phase === 'blow') {
        const belly = Math.max(...this.r.slice(Math.round(N * 0.45), N - 1));
        h.trigger = belly < bellyWant ? 1 : 0;
        if (belly >= bellyWant) { phase = 'shape'; ni = 0; pressT = 0; h.trigger = 0; }
      }
      if (phase === 'shape') {
        pressT += dt;
        if (pressT > 0.45) { ni++; pressT = 0; }
        // only stations whose card line is narrower than the glass need pressing (the neck and the waist)
        while (ni < N && lerpPts(L.pts, clamp(ni / (N - 1) * this.len / H, 0, 1)) >= this.r[ni] - 0.001) ni++;
        if (ni >= N) phase = 'done';
      }
      h.pos.copy(base); h.quat.copy(qOf(pitch, roll)); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      if (phase === 'done') { h.trigger = 0; return true; }
      return false;
    });
    if (!alive()) return;
    // set the pipe back on its rack
    await d.wait(ps, 0.3);
    await d.set(ps, 'grip', 0);
  }
}

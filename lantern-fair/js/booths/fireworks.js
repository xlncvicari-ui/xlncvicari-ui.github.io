// FIREWORKS SHOW: a little rack of six paper rockets stands on a workbench in the Arsenale, each with its fuse hanging
// toward you, and a painted show card behind them. Pick up the glowing punk stick (that starts the show: two ticks to
// count in) and touch its tip to a fuse: hold it there a moment and the fuse catches with a fizz, a spark runs up it,
// and the rocket whooshes into the sky over the lake and bursts. The show card is a little score: one row per rocket,
// a flame mark where you light it and a star where it bursts, and a glowing bar runs along it like a playhead. Light
// each rocket when the bar reaches its flame and the bursts paint the card's picture in the sky.
// Real-life trick (a pyrotechnician's): fuses burn at a steady speed, so you light by fuse length, not by burst order.
// A long fuse lit first can burst together with a short one lit after it. Be at the next fuse before its moment,
// hover just above it, and touch down a beat early: a fuse needs about a sixth of a second to catch.
// Points: a burst within 0.08 s of its cue 14 (PERFECT), within 0.2 s 4, within 0.45 s 2, any other burst 1; a rocket
// never lit is a dud (0). All six lit in the card's order +3. Capped at 99.
// ACE: a perfect show (all six bursts PERFECT).
// Layouts: RISING STAIR (equal fuses, one burst a beat, a staircase climbing left to right); TWIN HEARTS (long and short
// fuses: pairs burst together, so the lighting order is not the rack order); THE CROWN (the gold rocket in the middle
// bursts last, highest, after a quick run inward from both ends).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { Booth } from './base.js';
import * as TD from './titan-canal-deco.js';

const STAND = 0.3;                                   // everyone stands here: the rack has to be in reach
const TABLE_Y = 0.84, RACK_Z = -0.36;                // bench top, the rockets' line
const TIP = 0.3;                                     // the punk's glowing tip, in front of the grip (m)
const CATCH = 0.16, TOUCH_R = 0.035;                 // a fuse catches after this long within this distance of the tip
const RISE = 1.1, COUNT_IN = 2.0;                    // a rocket's climb (s); ticks before the show clock starts
const WIN = [[0.08, 14, 'PERFECT'], [0.2, 4, 'good'], [0.45, 2, 'early or late']];
const rx = a => new Q().setFromAxisAngle(new V3(1, 0, 0), a);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);

// rockets in rack order: fuse (s), burst (show time, s), sky (x, y) of the burst; gold: the crown rocket
const LAYOUTS = [
  { name: 'Rising Stair', rockets: [0, 1, 2, 3, 4, 5].map(i => ({ fuse: 1.5, burst: 4.2 + i * 1.25, sky: [-1.6 + i * 0.64, 2.6 + i * 0.42] })) },
  { name: 'Twin Hearts', rockets: [
    { fuse: 2.0, burst: 5.0, sky: [-0.55, 3.9] }, { fuse: 1.0, burst: 5.0, sky: [0.55, 3.9] },
    { fuse: 2.0, burst: 7.9, sky: [-1.0, 3.2] }, { fuse: 1.0, burst: 7.9, sky: [1.0, 3.2] },
    { fuse: 1.5, burst: 10.4, sky: [-0.4, 2.5] }, { fuse: 1.5, burst: 11.2, sky: [0.4, 2.5] }] },
  { name: 'The Crown', rockets: [
    { fuse: 1.0, burst: 4.4, sky: [-1.7, 2.7] }, { fuse: 1.0, burst: 5.6, sky: [-0.9, 3.3] }, { fuse: 2.0, burst: 9.8, sky: [0, 4.7], gold: true },
    { fuse: 1.5, burst: 7.4, sky: [0.45, 3.8] }, { fuse: 1.5, burst: 6.8, sky: [0.9, 3.3] }, { fuse: 1.0, burst: 5.0, sky: [1.7, 2.7] }] },
];

export default class FireworksShow extends Booth {
  static info = {
    id: 'fireworks', name: 'Fireworks Show', icon: 'rocket',
    how: 'Touch the glowing stick to each fuse when the bar reaches its flame. Paint the card in the sky!', ace: 'A perfect show: every burst right on its cue',
    items: 1, shell: { w: 3.2, d: 4.2, counter: false, roof: false }, wrap: 1.4, tray: 'side',
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]);
    const cols = [p.cloth1, p.accent, p.teal, p.purple, p.blue, p.green];
    this.rk = L.rockets.map((r, i) => ({ ...r, i, x: (i - (L.rockets.length - 1) / 2) * 0.13, color: r.gold ? p.gold : cols[i % cols.length], light: r.burst - r.fuse - RISE }));
    this.showEnd = Math.max(...this.rk.map(r => r.burst)) + 1.5;
    // the workbench: a heavy table with a stone top, and a rack rail with six brass tubes
    k.box(1.0, 0.05, 0.36, [0, TABLE_Y - 0.025, -0.34], p.cream, { collide: true, mat: 'wood' });
    k.box(0.96, TABLE_Y - 0.05, 0.3, [0, (TABLE_Y - 0.05) / 2, -0.36], p.wood, { collide: true, mat: 'wood' });
    k.box(0.9, 0.04, 0.05, [0, TABLE_Y + 0.02, RACK_Z - 0.06], p.trim, {});
    for (const r of this.rk) {
      k.cyl(0.03, 0.034, 0.08, [r.x, TABLE_Y + 0.04, RACK_Z], p.metal, { seg: 12 });
      // the fuse: a thin cord from the rocket's foot toward you; its length is its burn time
      const len = this.fuseLen(r);
      k.cyl(0.003, 0.003, len, [r.x, TABLE_Y + 0.05, RACK_Z + 0.03 + len / 2], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 5 });
      k.sphere(0.009, [r.x, TABLE_Y + 0.05, RACK_Z + 0.03 + len], r.color, { seg: 8 });
      k.box(0.06, 0.004, 0.03, [r.x, TABLE_Y + 0.002, RACK_Z + 0.1], r.color, {});    // a colour chip in front of each tube
    }
    this.buildCard();
    // the far shore: a low palazzo silhouette and the lake, so the bursts have somewhere to hang
    k.box(3.0, 0.02, 2.2, [0, 0.03, -2.9], p.accent, { shade: 0 });
    k.box(2.8, 0.9, 0.2, [0, 0.45, -4.0], p.wall, {});
    for (let i = 0; i < 7; i++) k.box(0.16, 0.34, 0.03, [-1.2 + i * 0.4, 0.55, -3.89], p.trim, {});
    this.buildDecor();
    // the rockets (each its own moving mesh) and their fuse sparks
    const mat = this.game.material(0, 'vertex');
    this.rk.forEach(r => {
      r.mesh = new THREE.Mesh(merged([
        { geom: new THREE.CylinderGeometry(0.022, 0.022, 0.2, 12), color: r.color, pos: [0, 0.1, 0] },
        { geom: new THREE.CylinderGeometry(0.0225, 0.0225, 0.03, 12, 1, true), color: p.cream, pos: [0, 0.16, 0] },
        { geom: new THREE.ConeGeometry(0.026, 0.07, 12), color: r.gold ? p.yellow : p.cream, pos: [0, 0.235, 0] },
        { geom: new THREE.CylinderGeometry(0.003, 0.003, 0.24, 5), color: p.wood, pos: [0.026, 0.02, 0] },
        // round six: a gilt band, a paper star on the body, three little fins
        { geom: new THREE.CylinderGeometry(0.0228, 0.0228, 0.008, 12), color: p.gold, pos: [0, 0.195, 0] },
        { geom: new THREE.CylinderGeometry(0.0228, 0.0228, 0.006, 12), color: p.gold, pos: [0, 0.01, 0] },
        { geom: new THREE.OctahedronGeometry(0.012), color: r.gold ? p.red : p.cream, pos: [0, 0.09, 0.021], scale: [1, 1, 0.25] },
        ...[0, 1, 2].map(j => ({ geom: new THREE.BoxGeometry(0.003, 0.04, 0.02), color: r.gold ? p.gold : p.cream, pos: [Math.sin(j * 2.094) * 0.026, 0.02, Math.cos(j * 2.094) * 0.026], rot: [0, j * 2.094, 0] })),
      ]), mat);
      this.root.add(r.mesh);
      r.spark = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), this.game.material(p.bulb2, 'glow'));
      this.root.add(r.spark);
    });
  }
  // ---- round six: a fireworks barge night on the lagoon. Instead of a gate (it would hide the sky where the bursts
  // paint the picture), two tall Piazzetta columns frame the lake: one carries Saturn, one a winged lion. Gondolas and
  // mooring poles on the water, lantern glints, palazzi kept low under the bursts, a campanile off to the side,
  // the far wall's windows lit, gilt trim on the bench. Static, no colliders.
  buildDecor() {
    const k = this.kit, p = this.pal, T = TD.tones(p);
    for (const s of [-1, 1]) {
      const x = s * 1.42, z = -1.6, h = 2.3, top = h + 0.42;
      k.box(0.5, 0.12, 0.5, [x, 0.06, z], T.istria, {});
      k.box(0.42, 0.3, 0.42, [x, 0.27, z], T.stone, {});
      TD.column(k, p, x, z, h, { r: 0.09, y0: 0.42, seed: s + 90, color: TD.C(p.cream).lerp(TD.C(p.pink), 0.2) });
      if (s < 0) TD.saturn(k, p, [x, top + 0.2, z], 0.16);
      else {
        // a winged lion standing on the capital
        const c = p.gold, y = top + 0.1;
        k.sphere(0.12, [x, y + 0.05, z], c, { scale: [1.4, 0.8, 0.8], seg: 12, ground: false });
        k.sphere(0.08, [x - 0.17, y + 0.14, z], c, { seg: 10, ground: false });
        k.sphere(0.05, [x - 0.23, y + 0.12, z], c, { seg: 8, ground: false });
        for (const e of [-1, 1]) {
          k.box(0.03, 0.3, 0.18, [x + 0.02, y + 0.25, z + e * 0.09], c, { rot: [e * 0.5, 0, 0.3], ground: false });
          for (const f of [-1, 1]) k.cyl(0.02, 0.025, 0.14, [x + f * 0.1, y - 0.06, z + e * 0.05], c, { seg: 6, ground: false });
        }
        k.cyl(0.012, 0.016, 0.2, [x + 0.18, y + 0.1, z], c, { rot: [0, 0, -0.9], seg: 6, ground: false });
      }
    }
    // the lagoon: lantern glints, a gondola either side, mooring poles in the water
    for (let i = 0; i < 9; i++) k.box(0.08 + (i % 3) * 0.04, 0.003, 0.012, [-1.3 + ((i * 0.43) % 1) * 2.6, 0.045, -2.0 - ((i * 0.29) % 1) * 1.7], TD.C(p.bulb).multiplyScalar(0.5), { glow: true, ground: false });
    TD.gondola(k, p, { x: -0.85, z: -2.6, y: 0.0, len: 1.2, dir: 1 });
    TD.gondola(k, p, { x: 0.95, z: -3.35, y: 0.0, len: 1.1, dir: -1 });
    for (const [x, z, s] of [[-0.25, -2.45, 1], [0.15, -2.45, 2], [1.35, -3.0, 3]]) TD.pole(k, p, x, z, 0.85, { seed: s + 95, c2: s % 2 ? p.blue : p.cloth1, r: 0.03, n: 5 });
    // the far wall's arched windows, lit, and a balustrade along its top
    for (let i = 0; i < 7; i++) {
      const x = -1.2 + i * 0.4;
      k.box(0.12, 0.2, 0.01, [x, 0.5, -3.87], i % 3 === 1 ? p.dark : p.bulb, { glow: i % 3 !== 1, ground: false });
      k.torus(0.08, 0.012, [x, 0.7, -3.875], T.istria, { arc: Math.PI, seg: 8, tseg: 3, ground: false });
    }
    for (let i = 0; i < 15; i++) k.cyl(0.012, 0.015, 0.12, [-1.33 + i * 0.19, 0.96, -3.93], T.istria, { seg: 6, ground: false });
    k.box(2.8, 0.03, 0.08, [0, 1.035, -3.93], T.istria, { ground: false });
    // palazzi low enough to stay under the lowest burst, and a campanile off to the side
    TD.palazzi(k, p, { x0: -1.9, x1: 1.9, z: -4.15, h: [1.3, 2.0], seed: 92, lit: 0.5 });
    const cx = -2.45, cz = -4.6;
    k.box(0.4, 3.4, 0.4, [cx, 1.7, cz], T.terracotta, { shade: 0.1 });
    for (let i = 0; i < 3; i++) k.box(0.42, 0.03, 0.42, [cx, 0.9 + i * 0.8, cz], T.istria, {});
    k.box(0.44, 0.5, 0.44, [cx, 3.65, cz], T.istria, {});
    for (const dx of [-0.1, 0, 0.1]) k.box(0.06, 0.34, 0.01, [cx + dx, 3.65, cz + 0.225], p.bulb, { glow: true, ground: false });
    k.cone(0.27, 0.7, [cx, 4.25, cz], T.terracotta.clone().multiplyScalar(0.8), { seg: 4, rot: [0, Math.PI / 4, 0] });
    k.sphere(0.045, [cx, 4.64, cz], p.gold, { seg: 10, ground: false });
    // the bench: gilt trim, brass rings on the tubes
    TD.giltTrim(k, p, -0.46, 0.46, 0.62, -0.207, { step: 0.23, h: 0.08 });
    for (const r of this.rk) k.torus(0.034, 0.005, [r.x, TABLE_Y + 0.078, RACK_Z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 3, ground: false });
  }

  fuseLen(r) { return 0.035 + 0.05 * r.fuse; }
  fuseTip(r) { return new V3(r.x, TABLE_Y + 0.05, RACK_Z + 0.03 + this.fuseLen(r)); }

  // The show card: one row per rocket (its colour), a flame where you light it, a star where it bursts, and the picture
  // of the bursts above. A glowing playhead runs along it.
  buildCard() {
    const k = this.kit, p = this.pal, W = 0.9, rows = this.rk.length, top = 1.62, z = -0.62;
    this.card = { x0: -W / 2 + 0.05, x1: W / 2 - 0.05, y0: top - 0.27, y1: top - 0.02 - rows * 0.042, z: z + 0.012 };
    k.box(W + 0.06, 0.62, 0.02, [0, top - 0.22, z - 0.01], p.trim, {});
    k.box(W, 0.58, 0.01, [0, top - 0.22, z], p.cream, {});
    for (const s of [-1, 1]) k.box(0.03, top - 0.2 - TABLE_Y + 0.1, 0.03, [s * (W / 2 - 0.03), (top - 0.2 + TABLE_Y) / 2 - 0.05, z - 0.02], p.post, {});
    const tx = t => this.card.x0 + (this.card.x1 - this.card.x0) * t / this.showEnd;
    this.tx = tx;
    // the picture: each burst as a dot in its colour (the sky's shape in small)
    for (const r of this.rk) k.sphere(0.014 + (r.gold ? 0.006 : 0), [r.sky[0] * 0.11, top - 0.13 + (r.sky[1] - 3.6) * 0.07, z + 0.008], r.color, { seg: 8, glow: !!r.gold });
    this.rk.forEach((r, i) => {
      const y = this.card.y0 - i * 0.042;
      r.cardY = y;
      k.box(this.card.x1 - this.card.x0, 0.003, 0.004, [(this.card.x0 + this.card.x1) / 2, y, z + 0.006], p.wall, {});
      k.box(0.03, 0.03, 0.004, [this.card.x0 - 0.025, y, z + 0.006], r.color, {});
      const a = tx(r.light), b = tx(r.burst);
      k.box(b - a, 0.006, 0.004, [(a + b) / 2, y, z + 0.008], r.color, {});
      k.cone(0.011, 0.026, [a, y + 0.004, z + 0.01], p.red, { seg: 6 });                       // the flame: light here
      k.sphere(0.012, [b, y, z + 0.01], r.color, { seg: 8 });                                   // the star: it bursts here
    });
    this.playhead = new THREE.Mesh(new THREE.BoxGeometry(0.006, rows * 0.042 + 0.02, 0.006), this.game.material(this.pal.bulb, 'glow'));
    this.playhead.position.set(this.card.x0, this.card.y0 - (rows - 1) * 0.021, z + 0.014);
    this.root.add(this.playhead);
  }

  // ------------------------------------------------------------------ the punk stick
  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.012, 0.014, 0.1, 10), color: p.wood, pos: [0, 0, 0.0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.005, 0.006, TIP - 0.05, 8), color: p.dark, pos: [0, 0, -(TIP - 0.05) / 2 - 0.05], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.009, 8, 6), color: p.bulb, pos: [0, 0, -TIP], glow: true },
      // round six (visual only): a brass holder with a gilt cap and collar, a velvet grip band, a glowing ember ring
      { geom: new THREE.SphereGeometry(0.015, 10, 8), color: p.gold, pos: [0, 0, 0.05], scale: [1, 1, 0.6] },
      { geom: new THREE.CylinderGeometry(0.0145, 0.0145, 0.02, 10), color: p.cloth1, pos: [0, 0, 0.0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.008, 0.013, 0.03, 10), color: p.gold, pos: [0, 0, -0.06], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.0068, 0.0068, 0.006, 8), color: p.gold, pos: [0, 0, -0.18], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.0064, 0.0064, 0.012, 8), color: p.red, pos: [0, 0, -TIP + 0.012], rot: [Math.PI / 2, 0, 0], glow: true },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1.0, STAND - 0.4], [{ type: 'capsule', r: 0.014, hh: 0.05, quat: rx(Math.PI / 2) }], { mat: 'wood', mass: 0.05 });
    this.tool = this.item(t, { kind: 'punk', tool: true, holdOffset: new V3(0, 0, -0.02), radius: 0.06 });
    return this.tool;
  }
  restQuat() { return this.kit.quatWorld([0.35, 0, 0]); }
  tipNow(out = new V3()) {
    const it = this.tool;
    if (it.state === 'held' && it.hand) { const p = new V3(), q = new Q(); it._target(it.hand, p, q); return out.set(0, 0, -TIP).applyQuaternion(q).add(p); }
    return out.set(0, 0, -TIP).applyQuaternion(it.quaternion).add(it.position);
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.litOrder = []; this.perfect = 0; this.burstN = 0;
    for (const r of this.rk) { r.state = 'rack'; r.touch = 0; r.litAt = 0; this.poseRocket(r, 0); }
    this.playhead.position.x = this.card.x0;
    this.detail = '';
  }
  get show() { return this.t0 < 0 ? -1 : this.turnTime - this.t0 - COUNT_IN; }

  poseRocket(r, k) {
    // on the rack (k = 0) or climbing (k 0..1) to its burst point out over the lake
    const a = new V3(r.x, TABLE_Y + 0.02, RACK_Z), b = new V3(r.sky[0], r.sky[1], -3.6);
    const e = k * k * (3 - 2 * k);
    r.mesh.position.lerpVectors(a, b, e).add(new V3(0, Math.sin(Math.PI * k) * 0.25, 0));
    const d = b.clone().sub(a).normalize();
    r.mesh.quaternion.setFromUnitVectors(new V3(0, 1, 0), k > 0 ? d : new V3(0, 1, 0));
    r.mesh.visible = r.state !== 'burst';
    const ft = this.fuseTip(r), base = new V3(r.x, TABLE_Y + 0.05, RACK_Z + 0.03);
    r.spark.visible = r.state === 'lit';
    if (r.state === 'lit') r.spark.position.lerpVectors(ft, base, clamp((this.show - r.litAt) / r.fuse, 0, 1));
  }

  tick(dt) {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.2) this.toTray(tool);
    if (this.state !== 'play') return;
    if (this.t0 < 0) {
      if (tool.state !== 'held') return;
      this.t0 = this.turnTime;
      this.game.audio?.play('tick', { pos: this.kit.toWorld([0, 1.4, -0.6]) });
      this.later(COUNT_IN / 2, () => this.game.audio?.play('tick', { pos: this.kit.toWorld([0, 1.4, -0.6]) }));
      this.later(COUNT_IN, () => this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.4, -0.6]), strength: 0.4 }));
    }
    const t = this.show;
    this.playhead.position.x = this.tx(clamp(t, 0, this.showEnd));
    // lighting: the glowing tip held on a fuse for a moment
    const tip = tool.state === 'held' ? this.kit.toLocal(this.tipNow()) : null;
    for (const r of this.rk) {
      if (r.state === 'rack') {
        const near = tip && t > -COUNT_IN && tip.distanceTo(this.fuseTip(r)) < TOUCH_R;
        r.touch = near ? r.touch + dt : 0;
        if (near && tool.hand && Math.floor(r.touch * 30) !== Math.floor((r.touch - dt) * 30)) tool.hand.pulse(0.12, 10);
        if (r.touch >= CATCH) {
          r.state = 'lit'; r.litAt = t; this.litOrder.push(r.i);
          tool.hand?.pulse(0.5, 40);
          this.game.audio?.play('drip', { pos: this.kit.toWorld(this.fuseTip(r)), strength: 0.5 });
          this.game.fx?.burst?.('sparkle', this.kit.toWorld(this.fuseTip(r)), this.pal.bulb2, 0.3);
          this.log.push({ ev: 'lit', i: r.i, t: +t.toFixed(2), want: +r.light.toFixed(2) });
        }
      } else if (r.state === 'lit' && t - r.litAt >= r.fuse) {
        r.state = 'rise';
        this.game.audio?.play('whoosh', { pos: this.kit.toWorld([r.x, 1.0, RACK_Z]), strength: 0.7 });
      } else if (r.state === 'rise' && t - r.litAt >= r.fuse + RISE) this.burst(r, t);
      this.poseRocket(r, r.state === 'rise' ? clamp((t - r.litAt - r.fuse) / RISE, 0, 1) : 0);
    }
    // the show is over: every rocket gone up, or the card has run out and the rest are duds
    if (!this.ended && (this.rk.every(r => r.state === 'burst') || (t > this.showEnd && !this.rk.some(r => r.state === 'lit' || r.state === 'rise')))) {
      this.ended = true;
      const inOrder = this.litOrder.length === this.rk.length && this.litOrder.every((v, j) => v === this.order()[j]);
      if (inOrder && this.burstN === this.rk.length) this.award(3, 'in order!', this.kit.toWorld([0, 2.2, -2.5]));
      if (this.perfect === this.rk.length) { const at = this.kit.toWorld([0, 3.6, -3.6]); this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); }
      this.detail = `${this.burstN} of ${this.rk.length} burst, ${this.perfect} perfect`;
      this.later(1.0, () => this.clear());
    }
  }
  order() { return this.rk.slice().sort((a, b) => a.light - b.light).map(r => r.i); }

  burst(r, t) {
    r.state = 'burst'; this.burstN++;
    const err = Math.abs(t - r.burst), at = this.kit.toWorld([r.sky[0], r.sky[1], -3.6]);
    const w = WIN.find(([lim]) => err <= lim), pts = w ? w[1] : 1;
    if (w && w[1] === WIN[0][1]) this.perfect++;
    this.log.push({ ev: 'burst', i: r.i, err: +err.toFixed(3) });
    // a cheap burst: one ring of glowing dots that falls and fades (one pool, one draw call)
    const fx = this.game.fx, c = new THREE.Color(r.color);
    if (fx?.add) for (let j = 0; j < 36; j++) {
      const a = j / 36 * Math.PI * 2, v = new V3(Math.cos(a), Math.sin(a), 0.25 * Math.sin(a * 3)).applyQuaternion(this.rootQ).multiplyScalar(r.gold ? 2.6 : 2.0);
      fx.add({ pos: at, vel: v, life: 1.4, size: 0.06, color: c, shape: r.gold ? 'star' : 'dot', grav: 1.2, drag: 1.4, flicker: 0.4 });
    }
    this.game.audio?.play('pop', { pos: at, strength: 0.8 });
    this.award(pts, w ? w[2] : 'off cue', at.clone().add(new V3(0, -0.4, 0)));
  }

  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    for (const r of this.rk) if (r.state === 'lit' || r.state === 'rise') { r.state = 'burst'; this.poseRocket(r, 0); }
    super.finish();
  }
  idleTick() { for (const r of this.rk || []) if (r.state === 'burst' && this.state === 'idle') { r.state = 'rack'; this.poseRocket(r, 0); } }
  aimTargets() { return (this.rk || []).filter(r => r.state === 'rack').map(r => this.kit.toWorld(this.fuseTip(r))); }

  // ------------------------------------------------------------------ a scripted player
  // Picks up the punk, then for each rocket in lighting order: glides the tip over to hover just above its fuse, and
  // touches down a little before the flame mark (a catch takes CATCH s). Timing error grows as skill drops; a young
  // child sometimes looks at the wrong row and misses a rocket entirely.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd);
    const P = { sd: bySkill(skill, [0.27, 0.075, 0.05]), bias: bySkill(skill, [0.06, 0.01, 0.0]), lapse: clamp(bySkill(skill, [0.16, 0.04, 0.0]), 0, 1), speed: bySkill(skill, [0.7, 1.0, 1.4]) };
    const qH = this.rootQ.clone().multiply(rx(-0.55)), off = new V3(0, 0, -TIP).applyQuaternion(rx(-0.55));
    const handFor = tip => this.kit.toWorld(tip.clone().sub(off).sub(this.tool.holdOffset.clone().applyQuaternion(rx(-0.55))));
    await d.grab(side, this.tool, this.kit.toWorld([0.05, 1.1, STAND - 0.2]));
    const plan = this.order().map(i => ({ r: this.rk[i], skip: rnd() < P.lapse, at: this.rk[i].light - CATCH - 0.03 + P.bias + P.sd * g() }));
    let tip = this.kit.toLocal(this.tipNow());
    await d.custom(side, (h, t, dt) => {
      if (!alive() || this.ended) return true;
      const s = this.show;
      const job = plan.find(j => !j.skip && j.r.state === 'rack');
      let want = new V3(0, TABLE_Y + 0.14, RACK_Z + 0.25);
      if (job) {
        const ft = this.fuseTip(job.r);
        want = s >= job.at ? ft.clone().add(new V3(0, 0.004, 0)) : ft.clone().add(new V3(0, 0.05, 0.015));
      }
      const dv = want.clone().sub(tip), step = (job && s >= job.at ? 2.5 : P.speed) * dt;
      if (dv.length() <= step) tip.copy(want); else tip.addScaledVector(dv.normalize(), step);
      h.pos.copy(handFor(tip)); h.quat.copy(qH); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return false;
    });
  }
}

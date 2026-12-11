// SHIP IN A BOTTLE: a big clear bottle lies in a cradle on the model-maker's bench, its neck toward you. Inside, the
// hull already sits on a sea of blue putty. On the bench beside it: the ship's parts. Pick up the long brass tweezers
// (grip), and squeeze the other button to close their jaws. Take a part, thread it down the neck without touching the
// glass, set it on its glowing spot on the hull and open the jaws: it's glued. The masts go in folded flat. When every
// part is aboard, take the thread that hangs out of the neck with your other hand and pull it gently: the masts rise.
// Real-life trick (how it's really done): everything goes in through the neck lying down along the bottle, and the
// masts are hinged at the foot with a thread run through the bowsprit, so one pull stands them up. Keep the tweezers
// dead on the bottle's middle line while you're in the neck, and slow down there; speed is for the open bench.
// The clock starts when you pick up the first part and stops when you pull the thread.
// Points: each part set within 4 mm of its spot 12 (less the further off, at least 4); every touch of the glass -3;
// masts raised +9; time: +15 at or under par, falling to 0 at par + 20 s. Capped at 99.
// ACE: a perfect ship under par: every part within 10 mm, no touches of the glass, masts up, at or under par.
// Layouts: BRIGANTINE (a round bottle, two masts, a deckhouse, the bowsprit, a little boat); GALLEON FLASK (a narrower
// neck, three masts); TILTED BOTTLE (the bottle lies tipped up 14 degrees in its cradle: thread the neck at an angle).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import * as TD from './titan-canal-deco.js';

const STAND = 0.35, TOP = 0.85;
const TIP = 0.32;                                       // the tweezers' jaws, in front of the grip
const PICK = 0.03, SNAP = 0.035, GOOD = 0.004, PERFECT = 0.01;
const PULL = 0.11;                                      // how far the thread must come out
const PIECE_PTS = 12, TOUCH = 3, MASTS_PTS = 9, TIME_PTS = 15, TIME_FADE = 20;
const NECK_L = 0.17, BODY_L = 0.42, BODY_R = 0.1;
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);

// parts: kind, where on the hull (s: depth from the mouth along the bottle, u: height above the axis, x: across),
// r: its half-width (what must clear the neck), its bench spot (x, z)
const PARTS = {
  cabin: { r: 0.013, color: 'cloth1', size: [0.026, 0.018, 0.04] },
  bowsprit: { r: 0.006, color: 'wood', size: [0.008, 0.008, 0.08] },
  boat: { r: 0.011, color: 'cream', size: [0.022, 0.012, 0.035] },
  mast: { r: 0.008, color: 'wood', size: [0.009, 0.009, 0.1] },
};
const LAYOUTS = [
  { name: 'Brigantine', neckR: 0.03, tilt: 0, par: 30, parts: [['bowsprit', 0.27, 0.012, 0], ['mast', 0.31, 0.018, 0], ['cabin', 0.37, 0.02, 0], ['mast', 0.42, 0.018, 0], ['boat', 0.47, 0.02, 0.012]] },
  { name: 'Galleon Flask', neckR: 0.026, tilt: 0, par: 31, parts: [['bowsprit', 0.27, 0.012, 0], ['mast', 0.31, 0.018, 0], ['mast', 0.37, 0.018, 0], ['cabin', 0.43, 0.022, 0], ['mast', 0.48, 0.018, 0]] },
  { name: 'Tilted Bottle', neckR: 0.03, tilt: 0.245, par: 31, parts: [['bowsprit', 0.27, 0.012, 0], ['mast', 0.31, 0.018, 0], ['cabin', 0.37, 0.02, 0], ['mast', 0.42, 0.018, 0], ['boat', 0.47, 0.02, -0.012]] },
];
const SPOTS = [[-0.24, -0.06], [-0.17, -0.16], [0.17, -0.16], [0.24, -0.06], [-0.24, -0.26]];

export default class ShipInABottle extends Booth {
  static info = {
    id: 'bottleship', name: 'Ship in a Bottle', icon: 'ship',
    how: 'Grip the tweezers, squeeze the other button to close them. Thread each part down the neck onto its glowing spot, then pull the thread.', ace: 'A perfect ship under par: no touches, every part on its spot',
    items: 1, shell: { w: 2.8, d: 2.6, counter: false, roof: false }, wrap: 1.4, tray: 'side',
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]);
    // the bottle's frame: the mouth M, the axis a pointing in, u up across it
    this.M = new V3(0, 1.0, -0.2);
    this.a = new V3(0, Math.sin(-L.tilt), -Math.cos(L.tilt)).normalize();
    this.u = new V3(0, Math.cos(L.tilt), Math.sin(-L.tilt)).normalize().multiplyScalar(1);
    if (this.u.y < 0) this.u.negate();
    this.at = (s, up = 0, x = 0) => this.M.clone().addScaledVector(this.a, s).addScaledVector(this.u, up).add(new V3(x, 0, 0));
    // the bench and a cradle
    k.box(0.9, 0.05, 0.55, [0, TOP - 0.025, -0.35], p.wood, { collide: true, mat: 'wood' });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.05, TOP - 0.05, 0.05, [sx * 0.4, (TOP - 0.05) / 2, -0.35 + sz * 0.23], p.deck, {});
    for (const s of [NECK_L + 0.08, NECK_L + BODY_L - 0.06]) { const c = this.at(s, -BODY_R); k.box(0.16, Math.max(0.02, c.y - TOP), 0.04, [0, (c.y + TOP) / 2, c.z], p.trim, {}); }
    // the glass: neck and body as one see-through shape, a cork beside it, the putty sea and the hull inside
    const prof = [[0.031, 0], [L.neckR + 0.006, 0.004], [L.neckR + 0.005, NECK_L], [BODY_R * 0.7, NECK_L + 0.04], [BODY_R, NECK_L + 0.09], [BODY_R, NECK_L + BODY_L], [0.001, NECK_L + BODY_L + 0.005]];
    const glass = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 28);
    const gm = new THREE.Mesh(glass, this.game.material(p.glass, 'glass'));
    gm.position.copy(this.M); gm.quaternion.setFromUnitVectors(new V3(0, 1, 0), this.a);
    this.root.add(gm);
    const sea = this.at(NECK_L + BODY_L / 2 + 0.02, -BODY_R + 0.025);
    k.box(0.13, 0.03, BODY_L - 0.1, [0, sea.y, sea.z], p.blue, { rot: [-L.tilt, 0, 0] });
    const hull = this.at(0.37, -0.002);
    k.box(0.035, 0.022, 0.19, [0, hull.y, hull.z], p.wood, { rot: [-L.tilt, 0, 0] });
    k.cone(0.018, 0.04, this.at(0.255, -0.002).toArray(), p.wood, { rot: [Math.PI / 2 - L.tilt, 0, 0], seg: 6 });
    k.cyl(0.02, 0.016, 0.03, [0.3, TOP + 0.015, -0.42], p.cream, { seg: 10 });
    // the parts: each a small moving mesh; its glowing spot on the hull
    this.parts = L.parts.map(([kind, s, up, x], i) => {
      const D = PARTS[kind], [w, h, d] = D.size;
      const mesh = new THREE.Mesh(merged(kind === 'mast'
        ? [{ geom: new THREE.CylinderGeometry(w / 2, w / 2, d, 6), color: p.wood, rot: [Math.PI / 2, 0, 0] }, { geom: new THREE.BoxGeometry(0.05, 0.002, 0.045), color: p.cream, pos: [0, w / 2 + 0.001, -0.01] }]
        : kind === 'bowsprit' ? [{ geom: new THREE.CylinderGeometry(w / 2, w / 2, d, 6), color: p.wood, rot: [Math.PI / 2, 0, 0] }]
          : [{ geom: new THREE.BoxGeometry(w, h, d), color: p[D.color] }, { geom: new THREE.BoxGeometry(w * 1.05, 0.003, d * 1.05), color: p.gold, pos: [0, h / 2, 0] }]),
      this.game.material(0, 'vertex'));
      this.root.add(mesh);
      const slot = this.at(s, up, x);
      k.sphere(0.005, slot.clone().addScaledVector(this.u, -0.006).toArray(), p.bulb, { glow: true, seg: 6 });
      return { i, kind, ...D, s, slot, mesh, home: new V3(SPOTS[i][0], TOP + h / 2 + 0.004, SPOTS[i][1]) };
    });
    // the thread: a cord from the bowsprit out of the neck, ending in a bead you pull
    this.threadMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 1, 4).translate(0, 0.5, 0), this.game.material(p.dark, 'matte'));
    this.bead = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), this.game.material(p.red, 'gloss'));
    this.root.add(this.threadMesh); this.root.add(this.bead);
    this.beadRest = this.M.clone().add(new V3(0.05, -0.05, 0.04));
    this.buildDecor();
  }

  // ---- round six: the Arsenale model-maker's loft. A loggia gate with Saturn over the bench, a tall cabinet of finished
  // ships in bottles and models behind it (a galleon under full sail on top, a globe, a telescope), palazzi beyond the
  // net, gilt trim and an apron on the bench, an oil lamp and a rolled chart on the bench's back corners.
  // Static, no colliders.
  buildDecor() {
    const k = this.kit, p = this.pal, T = TD.tones(p);
    TD.gate(k, p, { w: 2.4, z: -0.98, h: 2.3, style: 'loggia', crest: 'saturn', r: 0.06, seed: 101 });
    TD.palazzi(k, p, { x0: -1.6, x1: 1.6, z: -2.72, h: [2.2, 3.2], seed: 102, lit: 0.45 });
    TD.saturnSky(k, p, [0.8, 3.9, -3.3], 0.36);
    // the bench: a velvet apron with gilt trim, gold knobs on the legs
    k.box(0.84, 0.08, 0.012, [0, TOP - 0.09, -0.074], p.cloth1, { ground: false });
    TD.giltTrim(k, p, -0.41, 0.41, TOP - 0.09, -0.07, { band: false, step: 0.205, h: 0.07 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.sphere(0.03, [sx * 0.4, 0.03, -0.35 + sz * 0.23], p.gold, { seg: 8, scale: [1, 0.7, 1] });
    // an oil lamp (back left) and a rolled chart with a brass divider (back right)
    const lx = -0.36, lz = -0.56;
    k.cyl(0.035, 0.045, 0.02, [lx, TOP + 0.01, lz], p.gold, { seg: 12, ground: false });
    k.sphere(0.035, [lx, TOP + 0.05, lz], p.gold, { seg: 10, scale: [1, 0.7, 1], ground: false });
    k.cyl(0.024, 0.028, 0.08, [lx, TOP + 0.11, lz], p.bulb2, { seg: 10, glow: true, ground: false });
    k.cyl(0.006, 0.004, 0.02, [lx, TOP + 0.12, lz], p.bulb, { seg: 6, glow: true, ground: false });
    k.cyl(0.03, 0.024, 0.02, [lx, TOP + 0.16, lz], p.gold, { seg: 10, ground: false });
    k.cyl(0.022, 0.022, 0.3, [0.34, TOP + 0.022, -0.55], p.cream, { rot: [0, 0, Math.PI / 2], seg: 10, ground: false });
    k.cyl(0.0225, 0.0225, 0.01, [0.29, TOP + 0.022, -0.55], p.cloth1, { rot: [0, 0, Math.PI / 2], seg: 10, ground: false });
    for (const s of [-1, 1]) k.box(0.004, 0.003, 0.1, [0.25 + s * 0.012, TOP + 0.002, -0.47], p.gold, { rot: [0, s * 0.15, 0], ground: false });
    // the cabinet of finished ships
    const cz = -1.75, cw = 1.9, ch = 2.0;
    for (const s of [-1, 1]) k.box(0.06, ch, 0.36, [s * cw / 2, ch / 2, cz], p.wood, {});
    k.box(cw + 0.06, 0.04, 0.38, [0, ch + 0.02, cz], p.wood, {});
    k.box(cw + 0.12, 0.05, 0.42, [0, ch + 0.065, cz], T.istria, {});
    k.box(cw, ch, 0.02, [0, ch / 2, cz - 0.17], TD.C(p.cloth1).multiplyScalar(0.55), {});
    const shelves = [0.45, 0.95, 1.45];
    shelves.forEach((y, j) => {
      k.box(cw, 0.03, 0.34, [0, y, cz], p.wood, {});
      k.box(cw, 0.02, 0.01, [0, y + 0.005, cz + 0.172], p.gold, { ground: false });
      for (let i = 0; i < 4; i++) {
        const x = -0.66 + i * 0.44, sy = y + 0.015;
        if ((i + j) % 2 === 0) {
          // a ship in a bottle on a little stand
          k.box(0.05, 0.03, 0.03, [x - 0.07, sy + 0.015, cz], p.wood, {}); k.box(0.05, 0.03, 0.03, [x + 0.07, sy + 0.015, cz], p.wood, {});
          k.cyl(0.055, 0.055, 0.26, [x, sy + 0.085, cz], p.glass, { rot: [0, 0, Math.PI / 2], seg: 12, ground: false });
          k.cyl(0.022, 0.03, 0.06, [x + 0.16, sy + 0.085, cz], p.glass, { rot: [0, 0, Math.PI / 2], seg: 10, ground: false });
          k.cyl(0.02, 0.018, 0.025, [x + 0.2, sy + 0.085, cz], p.cream, { rot: [0, 0, Math.PI / 2], seg: 8, ground: false });
          k.box(0.16, 0.025, 0.04, [x, sy + 0.05, cz], p.blue, { ground: false });
          k.box(0.12, 0.018, 0.025, [x, sy + 0.07, cz], p.wood, { ground: false });
          for (const mx of [-0.03, 0.03]) { k.cyl(0.002, 0.002, 0.07, [x + mx, sy + 0.105, cz], p.wood, { seg: 4, ground: false }); k.box(0.004, 0.04, 0.035, [x + mx, sy + 0.11, cz], p.cream, { ground: false }); }
        } else {
          // a little model hull on a cradle, or a stack of books
          if (j === 1) { k.box(0.24, 0.05, 0.14, [x, sy + 0.025, cz], TD.tint(p.cloth1, i, 0.1), {}); k.box(0.2, 0.04, 0.12, [x + 0.01, sy + 0.07, cz], TD.tint(p.accent, i, 0.1), {}); }
          else {
            k.sphere(0.12, [x, sy + 0.07, cz], p.dark, { scale: [1, 0.35, 0.3], seg: 12, ground: false });
            k.cyl(0.003, 0.003, 0.2, [x, sy + 0.16, cz], p.wood, { seg: 4, ground: false });
            k.box(0.004, 0.1, 0.08, [x, sy + 0.17, cz], p.cream, { ground: false });
          }
        }
      }
    });
    // on top: a galleon under sail, a globe, a brass telescope
    k.sphere(0.25, [0, ch + 0.2, cz], p.wood, { scale: [1, 0.32, 0.3], seg: 14, ground: false });
    k.box(0.08, 0.1, 0.14, [-0.2, ch + 0.25, cz], p.wood, { ground: false });
    for (const [x, hh] of [[-0.1, 0.42], [0.04, 0.5], [0.16, 0.36]]) {
      k.cyl(0.005, 0.006, hh, [x, ch + 0.22 + hh / 2, cz], p.wood, { seg: 5, ground: false });
      for (let j = 0; j < 2; j++) k.box(0.006, 0.1 - j * 0.02, 0.15 - j * 0.03, [x, ch + 0.32 + j * 0.13, cz], p.cream, { ground: false });
      k.box(0.004, 0.03, 0.04, [x, ch + 0.24 + hh, cz], p.cloth1, { ground: false });
    }
    k.cyl(0.008, 0.008, 0.2, [0.3, ch + 0.22, cz], p.wood, { rot: [0, 0, -1.2], seg: 5, ground: false });
    k.sphere(0.12, [-0.65, ch + 0.25, cz], p.blue, { seg: 14, ground: false });
    k.torus(0.135, 0.008, [-0.65, ch + 0.25, cz], p.gold, { rot: [0, Math.PI / 2, 0.4], seg: 20, tseg: 3, ground: false });
    k.cyl(0.02, 0.04, 0.1, [-0.65, ch + 0.13, cz], p.gold, { seg: 10, ground: false });
    k.cyl(0.02, 0.028, 0.34, [0.66, ch + 0.2, cz], p.gold, { rot: [0, 0, 1.2], seg: 10, ground: false });
    for (const s of [-1, 1]) k.cyl(0.004, 0.004, 0.12, [0.66 + s * 0.04, ch + 0.13, cz], p.wood, { rot: [0, 0, s * 0.35], seg: 4, ground: false });
    // lanterns either side of the cabinet
    for (const s of [-1, 1]) TD.bracketLantern(k, p, s * (cw / 2 + 0.03), 1.55, cz + 0.12, s, 1.0);
  }

  // ------------------------------------------------------------------ the tweezers
  makeItem() {
    const p = this.pal, parts = [{ geom: new THREE.CylinderGeometry(0.012, 0.012, 0.1, 8), color: p.cloth1, rot: [Math.PI / 2, 0, 0] }];
    for (const s of [-1, 1]) parts.push({ geom: new THREE.BoxGeometry(0.004, 0.006, TIP - 0.05), color: p.gold, pos: [s * 0.004, 0, -0.05 - (TIP - 0.05) / 2] });
    // round six (visual only): gilt end caps, a ribbed grip, finger pads on the arms, dark jaw tips
    for (const z of [0.05, -0.05]) parts.push({ geom: new THREE.CylinderGeometry(0.0135, 0.0135, 0.008, 10), color: p.gold, pos: [0, 0, z], rot: [Math.PI / 2, 0, 0] });
    parts.push({ geom: new THREE.SphereGeometry(0.012, 8, 6), color: p.gold, pos: [0, 0, 0.056], scale: [1, 1, 0.5] });
    for (const z of [-0.02, 0, 0.02]) parts.push({ geom: new THREE.TorusGeometry(0.0122, 0.0016, 4, 10), color: p.gold, pos: [0, 0, z] });
    for (const s of [-1, 1]) {
      parts.push({ geom: new THREE.BoxGeometry(0.006, 0.01, 0.03), color: p.cloth1, pos: [s * 0.006, 0, -0.1] });
      parts.push({ geom: new THREE.BoxGeometry(0.0045, 0.0065, 0.02), color: p.dark, pos: [s * 0.004, 0, -TIP + 0.01] });
    }
    const t = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), [0, 1, STAND - 0.3], [{ type: 'capsule', r: 0.013, hh: 0.05, quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }], { mat: 'metal', mass: 0.08 });
    this.tool = this.item(t, { kind: 'tweezers', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.06 });
    return this.tool;
  }
  restQuat() { return this.kit.quatWorld([0.2, 0, 0]); }
  tipLocal() {
    const it = this.tool, p = new V3(), q = new Q();
    if (it.state === 'held' && it.hand) it._target(it.hand, p, q); else { p.copy(it.position); q.copy(it.quaternion); }
    return this.kit.toLocal(new V3(0, 0, -TIP).applyQuaternion(q).add(p));
  }
  // in the bottle's frame: depth along the axis and distance from it
  inBottle(l) { const d = l.clone().sub(this.M), s = d.dot(this.a); return { s, r: d.addScaledVector(this.a, -s).length() }; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.held = null; this.placed = 0; this.touches = 0; this.lastTouch = -9; this.t0 = -1; this.raised = false; this.raiseK = 0;
    this.pullHand = null; this.pullFrom = null; this.errs = []; this.jawWas = false;
    for (const P of this.parts) { P.state = 'bench'; P.pos = P.home.clone(); P.err = 0; }
    this.drawParts();
    this.detail = '';
  }
  jaw() { const h = this.tool.hand; if (!h || this.tool.state !== 'held') return false; return (h.holdBtn === 'grip' ? h.trigger : h.grip) > 0.5; }

  tick(dt) {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.3) this.toTray(tool);
    if (this.state !== 'play') { this.drawParts(); return; }
    const tip = tool.state === 'held' ? this.tipLocal() : null, jaw = this.jaw(), h = tool.hand;
    // closing the jaws on a part
    if (tip && jaw && !this.jawWas && !this.held) {
      const P = this.parts.filter(P => P.state !== 'glued').map(P => ({ P, d: P.pos.distanceTo(tip) })).sort((a, b) => a.d - b.d)[0];
      if (P && P.d < PICK) {
        this.held = P.P; P.P.state = 'held'; h?.pulse(0.3, 20);
        this.game.audio?.play('pick', { pos: this.kit.toWorld(tip) });
        if (this.t0 < 0) this.t0 = this.turnTime;
      } else h?.pulse(0.08, 10);
    }
    // opening them: on its spot it's glued, anywhere else it drops (to the putty if inside, back to the bench outside)
    if (this.held && (!jaw || tool.state !== 'held')) {
      const P = this.held; this.held = null;
      const e = P.pos.distanceTo(P.slot);
      const near = this.parts.filter(Q => Q.kind === P.kind && Q.state !== 'glued').sort((a, b) => a.slot.distanceTo(P.pos) - b.slot.distanceTo(P.pos))[0];
      const ee = near ? near.slot.distanceTo(P.pos) : e;
      if (near && ee < SNAP) {
        if (near !== P) { [near.slot, P.slot] = [P.slot, near.slot]; }   // two masts are alike: any mast spot will do
        this.glue(P, ee);
      } else {
        const b = this.inBottle(P.pos);
        if (b.s > NECK_L && b.s < NECK_L + BODY_L) { P.state = 'loose'; P.pos.copy(this.at(b.s, -BODY_R + 0.045)); }
        else { P.state = 'bench'; P.pos.copy(P.home); }
        this.game.audio?.play('wood', { pos: this.kit.toWorld(P.pos), strength: 0.2 });
      }
    }
    this.jawWas = jaw;
    if (this.held && tip) this.held.pos.copy(tip);
    // the glass: the jaws (and what they carry) must stay inside the neck and the bottle
    if (tip) {
      const b = this.inBottle(tip), R = b.s < 0 ? 9 : b.s < NECK_L ? this.L.neckR : b.s < NECK_L + 0.06 ? this.L.neckR + (BODY_R - this.L.neckR) * (b.s - NECK_L) / 0.06 : BODY_R;
      const need = b.r + (this.held ? this.held.r : 0.004);
      if (b.s > -0.005 && b.s < NECK_L + BODY_L && need > R && b.r < R + 0.03 && this.turnTime - this.lastTouch > 0.4) {
        this.lastTouch = this.turnTime; this.touches++;
        h?.pulse(0.5, 30);
        this.game.audio?.play('glass', { pos: this.kit.toWorld(tip), strength: 0.6 });
        this.log.push({ ev: 'touch', s: +b.s.toFixed(3), r: +b.r.toFixed(3), t: this.turnTime });
      }
    }
    // the thread
    const beadW = this.kit.toWorld(this.beadAt());
    for (const hh of this.game.input.hands) {
      if (!hh.connected || hh === tool.hand) continue;
      if (this.pullHand === hh) { if (hh.up('grip') || hh.up('trigger')) this.pullHand = null; continue; }
      if (!hh.held && (hh.down('grip') || hh.down('trigger')) && hh.holdPoint().distanceTo(beadW) < 0.06) { this.pullHand = hh; this.pullFrom = this.kit.toLocal(hh.holdPoint()); hh.pulse(0.2, 15); }
    }
    if (this.pullHand && !this.raised) {
      const pulled = this.pullFrom.distanceTo(this.kit.toLocal(this.pullHand.holdPoint()));
      if (pulled > PULL && this.parts.every(P => P.state === 'glued')) this.raise();
      else if (pulled > PULL && this.turnTime - (this._hint || -9) > 2) { this._hint = this.turnTime; this.game.fx?.say?.('Put every part aboard first', this.kit.toWorld([0, 1.25, -0.4])); }
    }
    if (this.raised) this.raiseK = Math.min(1, this.raiseK + dt / 0.8);
    this.drawParts();
    if (this.turnTime > 90 && !this.cleared) { this.detail = `${this.placed} of ${this.parts.length} parts (time up)`; this.clear(); }
  }
  beadAt() { return this.pullHand ? this.kit.toLocal(this.pullHand.holdPoint()) : this.beadRest; }

  glue(P, e) {
    P.state = 'glued'; P.err = e; P.pos.copy(P.slot); this.placed++;
    const pts = Math.max(4, Math.round(PIECE_PTS - Math.max(0, e - GOOD) * 900));
    this.award(pts, e <= GOOD ? 'spot on!' : 'glued', this.kit.toWorld(this.at(0.35, 0.12)));
    this.tool.hand?.pulse(0.4, 30);
    this.log.push({ ev: 'glue', kind: P.kind, err: +e.toFixed(4), t: this.turnTime });
  }
  raise() {
    this.raised = true;
    const t = this.turnTime - (this.t0 < 0 ? this.turnTime : this.t0), par = this.L.par;
    const at = this.kit.toWorld(this.at(0.38, 0.15));
    this.game.audio?.play('bell', { pos: at, strength: 0.5 });
    this.award(MASTS_PTS, 'masts up!', at);
    const bonus = Math.round(TIME_PTS * clamp((par + TIME_FADE - t) / TIME_FADE, 0, 1));
    if (bonus) this.award(bonus, `${t.toFixed(0)} s`, at.clone().add(new V3(0, 0.15, 0)));
    if (this.touches) { const pen = Math.min(this.touches * TOUCH, this.points); this.points -= pen; this.log.push({ ev: 'penalty', points: -pen }); this.game.fx?.say?.(`-${pen}: ${this.touches} touch${this.touches > 1 ? 'es' : ''} of the glass`, at.clone().add(new V3(0, 0.3, 0))); }
    if (!this.touches && t <= par && this.parts.every(P => P.err <= PERFECT)) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); }
    this.detail = `ship built in ${t.toFixed(0)} s, ${this.touches} touches`;
    this.later(1.0, () => this.clear());
  }

  drawParts() {
    for (const P of this.parts) {
      P.mesh.position.copy(P.pos);
      P.mesh.quaternion.setFromUnitVectors(new V3(0, 0, -1), this.a);
      // raised masts stand up on their feet
      if (P.kind === 'mast' && P.state === 'glued' && this.raiseK > 0) {
        const k = this.raiseK * this.raiseK * (3 - 2 * this.raiseK);
        P.mesh.quaternion.multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), k * Math.PI / 2));
        P.mesh.position.addScaledVector(this.u, 0.05 * k);
      }
    }
    // the thread from the bowsprit spot to the bead
    const a = this.parts[0].slot, b = this.beadAt(), d = b.clone().sub(a);
    this.threadMesh.position.copy(a); this.threadMesh.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.clone().normalize()); this.threadMesh.scale.set(1, d.length(), 1);
    this.bead.position.copy(b);
  }

  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t); this.held = null; this.pullHand = null;
    super.finish();
  }
  aimTargets() { return (this.parts || []).filter(P => P.state !== 'glued').map(P => this.kit.toWorld(P.slot)); }

  // ------------------------------------------------------------------ a scripted model maker
  // Takes the tweezers, and for each part: over it, jaws shut, up, to a point just outside the mouth on the bottle's
  // line (with a sideways error by skill: too far off and the part touches the glass), down the neck along the line,
  // onto its spot (placing error by skill), jaws open. Then the other hand pulls the thread. Hands move faster with skill.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd), sx = this.side || 1, side = sx === -1 ? 'left' : 'right', other = side === 'left' ? 'right' : 'left';
    const P = { line: bySkill(skill, [0.013, 0.0075, 0.0038]), place: bySkill(skill, [0.014, 0.0052, 0.0036]), speed: bySkill(skill, [0.38, 0.42, 0.56]) * (1 + 0.12 * g()) };
    const qT = new Q().setFromUnitVectors(new V3(0, 0, -1), this.a).premultiply(this.rootQ);
    const handFor = tip => this.kit.toWorld(tip.clone().addScaledVector(this.a, -TIP));
    await d.grab(side, this.tool, this.kit.toWorld([0.1 * sx, 1.1, STAND - 0.1]));
    await d.move(side, handFor(this.M.clone().add(new V3(0, 0.08, 0.1))), 0.3, qT);
    let tip = this.tipLocal();
    const go = async (to, speed = P.speed) => {
      const from = tip.clone(), dur = Math.max(0.08, from.distanceTo(to) / speed);
      await d.custom(side, (h, t) => { const k = Math.min(1, t / dur), e = k * k * (3 - 2 * k); tip.lerpVectors(from, to, e); h.pos.copy(handFor(tip)); h.quat.copy(qT); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat); return k >= 1 || !alive(); });
    };
    const jawBtn = () => (this.tool.hand?.holdBtn === 'trigger' ? 'grip' : 'trigger');
    for (const part of this.parts) {
      for (let tries = 0; tries < 3 && alive() && part.state !== 'glued'; tries++) {
        await go(part.pos.clone().add(new V3(0, 0.05, 0)), P.speed * 1.4);
        await go(part.pos.clone());
        await d.set(side, jawBtn(), 1); await d.wait(side, 0.05);
        if (this.held !== part) { await d.set(side, jawBtn(), 0); continue; }
        // line up outside the mouth, thread the neck slowly along the line, then onto the spot
        const off = new V3(g(), g(), 0).multiplyScalar(P.line);
        const entry = this.at(-0.05).add(off);
        await go(part.pos.clone().add(new V3(0, 0.06, 0)), P.speed * 1.4);
        await go(entry, P.speed * 1.4);
        await go(this.at(NECK_L + 0.03).add(off), P.speed * 0.45);
        const spot = this.parts.filter(Q => Q.kind === part.kind && Q.state !== 'glued').sort((a, b) => a.s - b.s)[0].slot;
        await go(spot.clone().add(new V3(g(), g(), g()).multiplyScalar(P.place)), P.speed * 0.6);
        await d.set(side, jawBtn(), 0); await d.wait(side, 0.05);
        // back out along the line
        await go(this.at(NECK_L * 0.5), P.speed * 0.6);
        await go(this.at(-0.05), P.speed);
      }
    }
    if (!alive()) return;
    await go(this.M.clone().add(new V3(0.06 * sx, 0.1, 0.12)), P.speed * 1.4);
    // the thread, with the other hand
    const oh = d.hand(other), bead = this.kit.toWorld(this.beadRest).sub(oh.holdOffset.clone().applyQuaternion(oh.quat));
    await d.move(other, bead, 0.5);
    await d.set(other, 'grip', 1); await d.wait(other, 0.05);
    await d.move(other, bead.clone().add(new V3(0, 0, 0.16).applyQuaternion(this.rootQ)), 0.4);
    await d.wait(other, 0.3);
    await d.set(other, 'grip', 0);
  }
}

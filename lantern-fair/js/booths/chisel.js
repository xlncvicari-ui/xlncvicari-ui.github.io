// ICE CARVER: a block of clear ice on a low stone plinth, with glowing score lines drawn on it. A steel chisel and a
// round wooden mallet rest on the plinth's front ledge: take one in each hand. Set the chisel's edge on a glowing line,
// stand it square to the face, and tap its cap with the mallet. A good tap splits the slab off clean along the line and
// it slides away onto the sand; a bad one cracks it off ragged. The 50 s round starts when you pick up a tool.
// Real-life trick (splitting ice, and stone): score first, split second. A few light taps along the line start a
// groove the split will follow; then one firm, square blow. Keep the chisel upright to the face and its edge along the
// line, or the crack wanders. A thin slab needs a lighter blow than a thick one, and a blow that is too hard shatters it.
// Here: a tap is the mallet head meeting the chisel's cap, moving toward its edge. Slower than the slab's "firm" speed it
// only scores the line (two scoring taps at most, each widening the clean window a little: +0.08 m/s). A firm tap splits
// the slab: clean if the chisel edge is within 8 mm of the line, tipped less than 10 degrees from square, its edge turned
// less than 10 degrees from the line, and the tap no harder than the slab allows. Otherwise it cracks. Thin slabs:
// firm from 1.0 m/s, clean up to 1.4; thick slabs 1.25 to 1.7. The order is real: a line only splits once the slabs
// outside it are off (the lines you can split glow brighter).
// Points: the block is worth 99 shared over its lines: a clean split pays in full, a cracked one a fifth.
// ACE: every slab split clean.
// Layouts: Ice Loaf (a long block, four lines across its top, split from both ends inward), Ice Pillar (a tall block,
// three lines across its front face, a little more forgiving: hold the chisel level and split the layers off from the top down), Four Corners
// (a square block, four diagonal lines that cut its top corners off: turn the chisel's edge to match each one).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { torii, bamboo, iceCrystal, pine, iceCliffs, pavilion, paperLantern, chime, tint, rand } from './europa-deco.js';

const STAND = 0.35;                                    // you stand here on every line (the block must be in reach)
const BZ = STAND - 0.62;                               // block centre (z)
const CL = 0.2, BUTT = 0.075;                          // chisel: grip to edge, grip to cap
const MH = 0.25, HEAD_R = 0.04, HIT_R = 0.05;          // mallet: grip to head centre, head radius, how close the head must pass the cap
const ROUND = 50, SOFT = 0.35, GROOVE = 0.08;          // round (s), slowest tap that counts, how much a scoring tap widens the window
const OFF_OK = 0.008, TILT_OK = 10, TWIST_OK = 10;      // clean split: edge from the line (m), tipped from square, turned from the line (deg)
const CRACK = 0.2;                                    // a cracked slab pays this much of a clean one
const THIN = [1.0, 1.4], THICK = [1.25, 1.7];
const D2R = Math.PI / 180;

// pieces: box [x0,x1, y0,y1, z0,z1] or prism { pts: [[x,z]...], y0, y1 } in booth-local space. lines: the point on the
// face, the face's outward normal, the line's direction, its length, the slab it frees, its window, which line must go first.
const s2 = Math.SQRT1_2;
const LAYOUTS = [
  { name: 'Ice Loaf', core: [-0.06, 0.06, 0.66, 0.86, BZ - 0.1, BZ + 0.1],
    lines: [
      { p: [-0.17, 0.86, BZ], n: [0, 1, 0], u: [0, 0, 1], len: 0.2, slab: [-0.25, -0.17, 0.66, 0.86, BZ - 0.1, BZ + 0.1], win: THIN, after: -1, out: [-1, 0, 0] },
      { p: [0.17, 0.86, BZ], n: [0, 1, 0], u: [0, 0, 1], len: 0.2, slab: [0.17, 0.25, 0.66, 0.86, BZ - 0.1, BZ + 0.1], win: THIN, after: -1, out: [1, 0, 0] },
      { p: [-0.06, 0.86, BZ], n: [0, 1, 0], u: [0, 0, 1], len: 0.2, slab: [-0.17, -0.06, 0.66, 0.86, BZ - 0.1, BZ + 0.1], win: THICK, after: 0, out: [-1, 0, 0] },
      { p: [0.06, 0.86, BZ], n: [0, 1, 0], u: [0, 0, 1], len: 0.2, slab: [0.06, 0.17, 0.66, 0.86, BZ - 0.1, BZ + 0.1], win: THICK, after: 1, out: [1, 0, 0] },
    ] },
  { name: 'Ice Pillar', ease: 1.0, core: [-0.13, 0.13, 0.66, 0.9, BZ - 0.1, BZ + 0.1],
    lines: [
      { p: [0, 1.12, BZ + 0.1], n: [0, 0, 1], u: [1, 0, 0], len: 0.26, slab: [-0.13, 0.13, 1.12, 1.2, BZ - 0.1, BZ + 0.1], win: THIN, after: -1, out: [0.6, 0, 1] },
      { p: [0, 1.02, BZ + 0.1], n: [0, 0, 1], u: [1, 0, 0], len: 0.26, slab: [-0.13, 0.13, 1.02, 1.12, BZ - 0.1, BZ + 0.1], win: THICK, after: 0, out: [-0.6, 0, 1] },
      { p: [0, 0.9, BZ + 0.1], n: [0, 0, 1], u: [1, 0, 0], len: 0.26, slab: [-0.13, 0.13, 0.9, 1.02, BZ - 0.1, BZ + 0.1], win: THICK, after: 1, out: [0.6, 0, 1] },
    ] },
  { name: 'Four Corners', core: { pts: [[0.03, -0.14], [0.14, -0.03], [0.14, 0.03], [0.03, 0.14], [-0.03, 0.14], [-0.14, 0.03], [-0.14, -0.03], [-0.03, -0.14]].map(([x, z]) => [x, z + BZ]), y0: 0.68, y1: 0.9 },
    lines: [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([sx, sz], i) => ({
      p: [sx * 0.085, 0.9, BZ + sz * 0.085], n: [0, 1, 0], u: [sx * s2, 0, -sz * s2], len: 0.155,
      slab: { pts: [[sx * 0.14, sz * 0.03], [sx * 0.14, sz * 0.14], [sx * 0.03, sz * 0.14]].map(([x, z]) => [x, z + BZ]), y0: 0.68, y1: 0.9 },
      win: i % 2 ? THICK : THIN, after: -1, out: [sx, 0, sz] })) },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const basisQ = (x, z) => { const y = new V3().crossVectors(z, x); return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
// scripted players: edge off the line (m), tip from square (deg), edge turn (deg), tap speed error (m/s), scoring taps, reaction (s)
const BOT = { off: [0.012, 0.005, 0.0035], tilt: [11, 5.8, 4.5], twist: [13, 6.2, 5], speed: [0.32, 0.17, 0.11], soft: [0, 1, 2], pause: [0.6, 0.4, 0.25] };

function pieceGeo(P, color, crack) {
  const parts = [];
  if (Array.isArray(P)) {
    const [x0, x1, y0, y1, z0, z1] = P;
    parts.push({ geom: new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), color });
  } else {
    const sh = new THREE.Shape(); P.pts.forEach(([x, z], i) => i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: P.y1 - P.y0, bevelEnabled: false }); g.rotateX(-Math.PI / 2);
    const c = pieceCentre(P); g.translate(-c.x, -(P.y1 - P.y0) / 2, -c.z);
    parts.push({ geom: g, color });
  }
  if (crack) { const s = pieceSize(P); parts.push({ geom: new THREE.BoxGeometry(s.x * 0.9, 0.004, 0.004), color: crack, pos: [0, s.y / 2 + 0.002, 0], rot: [0, 0.5, 0] }, { geom: new THREE.BoxGeometry(0.004, s.y * 0.8, 0.004), color: crack, pos: [s.x * 0.2, 0, s.z / 2 + 0.002], rot: [0, 0, 0.4] }); }
  return merged(parts);
}
function pieceCentre(P) {
  if (Array.isArray(P)) return new V3((P[0] + P[1]) / 2, (P[2] + P[3]) / 2, (P[4] + P[5]) / 2);
  const c = P.pts.reduce((a, [x, z]) => a.add(new V3(x, 0, z)), new V3()).multiplyScalar(1 / P.pts.length); c.y = (P.y0 + P.y1) / 2; return c;
}
function pieceSize(P) {
  if (Array.isArray(P)) return new V3(P[1] - P[0], P[3] - P[2], P[5] - P[4]);
  const xs = P.pts.map(q => q[0]), zs = P.pts.map(q => q[1]);
  return new V3(Math.max(...xs) - Math.min(...xs), P.y1 - P.y0, Math.max(...zs) - Math.min(...zs));
}

export default class IceCarver extends Booth {
  static info = {
    id: 'chisel', name: 'Ice Carver', icon: 'ice',
    how: 'Chisel in one hand, mallet in the other. Set the chisel on a glowing line and tap its cap.', ace: 'Every slab split clean',
    tip: 'A couple of light taps to score the line, then one firm square tap. Keep the chisel upright, its edge along the line.',
    items: 2, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.2,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const ice = p.ice ?? p.glass, sand = p.sand ?? p.cream, stone = p.stone ?? p.metal;
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.root.updateMatrixWorld(true); this.inv = this.root.matrixWorld.clone().invert();
    // raked sand, stones, two stone lanterns
    k.cyl(1.05, 1.08, 0.02, [0, 0.11, BZ], sand, { seg: 40, ground: false, shade: 0 });
    for (const r of [0.6, 0.74, 0.88]) k.torus(r, 0.005, [0, 0.122, BZ], new THREE.Color(sand).multiplyScalar(0.9).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 3, ground: false });
    for (const x of [-0.75, 0.75]) {
      k.box(0.16, 0.5, 0.16, [x, 0.36, BZ - 0.25], stone, {});
      k.box(0.22, 0.04, 0.22, [x, 0.63, BZ - 0.25], stone, {});
      k.box(0.12, 0.12, 0.12, [x, 0.71, BZ - 0.25], p.bulb, { glow: true });
      k.cone(0.17, 0.12, [x, 0.83, BZ - 0.25], stone, { seg: 4, rot: [0, Math.PI / 4, 0] });
    }
    // the plinth and its front ledge where the tools rest
    const py = Math.min(...[L.core, ...L.lines.map(l => l.slab)].map(P => Array.isArray(P) ? P[2] : P.y0));
    k.box(0.62, py - 0.12, 0.42, [0, (py - 0.12) / 2 + 0.12, BZ], stone, { collide: true, mat: 'stone' });
    k.box(0.66, 0.03, 0.46, [0, py - 0.015, BZ], p.trim, { collide: true, mat: 'wood' });
    k.box(0.34, 0.04, 0.1, [0, py - 0.08, BZ + 0.27], p.wood, { collide: true, mat: 'wood' });
    this.ledgeY = py - 0.06;
    // the ice: the core stays, each line frees a slab (its own mesh so it can slide away); colliders for dropped tools
    const iceMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 110, specular: 0xffffff, transparent: true, opacity: 0.82, emissive: new THREE.Color(p.cloth1), emissiveIntensity: 0.06 });
    this.iceMat = iceMat;
    const mk = (P, crack) => { const m = new THREE.Mesh(pieceGeo(P, ice, crack), iceMat); m.position.copy(pieceCentre(P)); this.root.add(m); return m; };
    mk(L.core);
    const s = pieceSize(L.core), c = pieceCentre(L.core);
    k.colBox(s.x, s.y, s.z, [c.x, c.y, c.z], null, 'ice');
    this.lines = L.lines.map((l, i) => {
      const line = { ...l, i, P: new V3(...l.p), N: new V3(...l.n).normalize(), U: new V3(...l.u).normalize(), O: new V3(...l.out).normalize() };
      line.home = pieceCentre(l.slab);
      line.mesh = mk(l.slab, null);
      line.crackMesh = mk(l.slab, p.dark); line.crackMesh.visible = false;
      // the glowing score line, lying on the face
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, l.len), new THREE.MeshBasicMaterial({ color: p.cloth1, transparent: true, opacity: 0.8 }));
      g.position.copy(line.P).addScaledVector(line.N, 0.002);
      g.quaternion.copy(new Q().setFromUnitVectors(new V3(0, 0, 1), line.U));
      this.root.add(g); line.glow = g;
      return line;
    });
    this.decor();
    this.onStep(dt => this._step(dt));
  }

  // ---- round six: the carvers' yard (looked at, never played on: nothing here has a collider)
  decor() {
    const k = this.kit, p = this.pal, r = rand(4242);
    torii(k, p, { z: -1.2, w: 2.2, h: 2.15, post: 0.055 });
    chime(k, p, -0.6, 1.66, -1.2);
    // finished carvings on stone plinths: an ice lotus, a tall ice lantern, a leaping ice fish
    const plinth = (x, z, h) => { k.box(0.3, h, 0.3, [x, 0.1 + h / 2, z], tint(p.stone, 0.92 + r() * 0.1), { shade: 0.12 }); k.box(0.34, 0.03, 0.34, [x, 0.1 + h + 0.015, z], p.dark, { ground: false }); return 0.1 + h + 0.03; };
    let y = plinth(-0.75, -1.75, 0.45);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.cone(0.05, 0.16, [-0.75 + Math.cos(a) * 0.06, y + 0.07, -1.75 + Math.sin(a) * 0.06], p.glass, { seg: 4, rot: [Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7], scale: [1, 1, 0.35], ground: false, shade: 0 }); }
    k.sphere(0.04, [-0.75, y + 0.07, -1.75], p.bulb2, { seg: 10, glow: true, ground: false });
    y = plinth(0.05, -2.05, 0.3);
    k.box(0.2, 0.08, 0.2, [0.05, y + 0.04, -2.05], tint(p.ice, 1.02), { ground: false, shade: 0.04 });
    k.cyl(0.06, 0.07, 0.36, [0.05, y + 0.26, -2.05], p.glass, { seg: 6, ground: false, shade: 0.04 });
    k.box(0.15, 0.15, 0.15, [0.05, y + 0.52, -2.05], p.bulb, { glow: true, ground: false });
    k.cone(0.2, 0.14, [0.05, y + 0.66, -2.05], tint(p.ice, 1.04), { seg: 4, rot: [0, Math.PI / 4, 0], ground: false, shade: 0 });
    k.cone(0.03, 0.08, [0.05, y + 0.76, -2.05], p.glass, { seg: 6, ground: false });
    y = plinth(0.8, -1.7, 0.4);
    k.sphere(0.1, [0.8, y + 0.2, -1.7], p.glass, { seg: 10, scale: [0.55, 0.9, 1.6], rot: [0.9, 0.4, 0], ground: false, shade: 0.04 });
    k.cone(0.07, 0.12, [0.8, y + 0.1, -1.55], tint(p.ice, 1.02), { seg: 4, rot: [-0.6, 0, 0], scale: [0.3, 1, 1], ground: false });
    k.cyl(0.015, 0.02, 0.14, [0.8, y + 0.07, -1.72], p.ice, { seg: 6, ground: false });
    // raw blocks stacked by the workshop, a pavilion behind, pines and ice cliffs closing the view
    for (const [x, z, yy, a] of [[-0.25, -2.35, 0, 0.1], [0.15, -2.42, 0, -0.15], [-0.05, -2.4, 0.26, 0.4]]) k.box(0.3, 0.26, 0.26, [x, 0.1 + yy + 0.13, z], tint(p.ice, 0.95 + r() * 0.08), { rot: [0, a, 0], shade: 0.05 });
    pavilion(k, p, -0.85, -2.35, 0.85, 0.3);
    pine(k, p, 1.15, -2.3, 1.7, 14);
    iceCliffs(k, p, { x0: -1.3, x1: 1.3, z: -2.7, h: 2.3, seed: 43, depth: 0.5 });
    iceCrystal(k, p, 0.6, 0.1, -2.5, 0.5, 81, true);
    bamboo(k, p, -1.1, -1.1, 3, 1.5, 15);
    // the round clock: a stick of incense in a little stone bowl beside the block, burning down over the 50 s
    const ix = -0.52, iz = BZ - 0.05;
    k.cyl(0.04, 0.05, 0.42, [ix, 0.31, iz], tint(p.stone, 0.95), { seg: 8 });
    k.cyl(0.06, 0.045, 0.05, [ix, 0.545, iz], p.dark, { seg: 12, ground: false });
    k.cyl(0.05, 0.05, 0.004, [ix, 0.57, iz], p.sand, { seg: 12, ground: false });
    this.incense = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.003, 0.003, 1, 5).translate(0, 0.5, 0), color: p.cloth1 },
    ]), this.game.material(0, 'vertex'));
    this.incense.position.set(ix, 0.57, iz); this.incense.scale.set(1, 0.22, 1);
    this.ember = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 4), new THREE.MeshBasicMaterial({ color: p.accent }));
    this.ember.position.set(ix, 0.79, iz);
    this.root.add(this.incense, this.ember);
  }
  _incense(rt) {
    if (!this.incense) return;
    const f = rt < 0 ? 1 : clamp(1 - rt / ROUND, 0.03, 1);
    this.incense.scale.y = 0.22 * f; this.ember.position.y = 0.57 + 0.22 * f; this.ember.visible = rt >= 0 && f > 0.03;
  }

  // ------------------------------------------------------------------ the chisel (item 0) and the mallet (item 1)
  makeItem(i) {
    const p = this.pal;
    let t;
    if (i === 0) {
      const geo = merged([
        { geom: new THREE.CylinderGeometry(0.017, 0.017, 0.012, 12), color: p.metal, pos: [0, 0, BUTT - 0.006], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.CylinderGeometry(0.015, 0.013, 0.13, 10), color: p.wood, pos: [0, 0, BUTT - 0.077], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.CylinderGeometry(0.007, 0.007, 0.1, 8), color: p.metal, pos: [0, 0, -0.11], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.BoxGeometry(0.03, 0.004, 0.045), color: p.white, pos: [0, 0, -CL + 0.022] },
        // round six: a leather washer under the cap, a steel ferrule, the tang's bolster, a bright bevel at the edge
        { geom: new THREE.CylinderGeometry(0.0165, 0.0165, 0.006, 12), color: p.dark, pos: [0, 0, BUTT - 0.015], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.CylinderGeometry(0.0145, 0.0145, 0.016, 12), color: p.metal, pos: [0, 0, BUTT - 0.138], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.CylinderGeometry(0.011, 0.008, 0.014, 8), color: p.metal, pos: [0, 0, -0.06], rot: [Math.PI / 2, 0, 0] },
        ...[BUTT - 0.05, BUTT - 0.1].map(z => ({ geom: new THREE.CylinderGeometry(0.0147, 0.0147, 0.004, 10), color: p.trim, pos: [0, 0, z], rot: [Math.PI / 2, 0, 0] })),
        { geom: new THREE.BoxGeometry(0.031, 0.0045, 0.008), color: p.cloth1, pos: [0, 0, -CL + 0.004], glow: true },
        { geom: new THREE.BoxGeometry(0.012, 0.0045, 0.04), color: p.metal, pos: [0, 0, -CL + 0.06] },
      ]);
      t = this.kit.thing(geo, new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x999999 }), [-0.08, 1, 0], [
        { type: 'capsule', r: 0.015, hh: 0.1, pos: new V3(0, 0, BUTT - 0.14), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) },
      ], { mat: 'metal', mass: 0.25 });
      this.chisel = this.item(t, { kind: 'chisel', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.05 });
      return this.chisel;
    }
    const hl = MH + 0.04;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.012, 0.015, hl, 8), color: p.wood, pos: [0, 0, 0.04 - hl / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.017, 0.017, 0.09, 10), color: p.trim, pos: [0, 0, 0.0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(HEAD_R, HEAD_R, 0.11, 16), color: new THREE.Color(p.wood).multiplyScalar(0.8).getHex(), pos: [0, 0, -MH], rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.TorusGeometry(HEAD_R, 0.004, 4, 16), color: p.cloth1, pos: [0.04, 0, -MH], rot: [0, Math.PI / 2, 0] },
      { geom: new THREE.TorusGeometry(HEAD_R, 0.004, 4, 16), color: p.cloth1, pos: [-0.04, 0, -MH], rot: [0, Math.PI / 2, 0] },
      // round six: pale end-grain faces with growth rings, a wedge in the handle, a bound grip and a knob
      ...[-1, 1].map(sx => ({ geom: new THREE.CylinderGeometry(HEAD_R * 0.97, HEAD_R * 0.97, 0.003, 16), color: p.wood, pos: [sx * 0.0555, 0, -MH], rot: [0, 0, Math.PI / 2] })),
      ...[-1, 1].flatMap(sx => [0.6, 0.3].map(f => ({ geom: new THREE.TorusGeometry(HEAD_R * f, 0.0016, 3, 14), color: new THREE.Color(p.wood).multiplyScalar(0.75).getHex(), pos: [sx * 0.057, 0, -MH], rot: [0, Math.PI / 2, 0] }))),
      { geom: new THREE.BoxGeometry(0.008, 0.004, 0.03), color: p.dark, pos: [0, HEAD_R + 0.0005, -MH] },
      ...[-0.03, 0.03].map(z => ({ geom: new THREE.TorusGeometry(0.0172, 0.0018, 4, 12), color: p.cream, pos: [0, 0, z] })),
      { geom: new THREE.SphereGeometry(0.018, 10, 6), color: p.trim, pos: [0, 0, 0.045], scale: [1, 1, 0.6] },
    ]);
    t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.08, 1, 0], [
      { type: 'capsule', r: 0.013, hh: hl / 2, pos: new V3(0, 0, 0.04 - hl / 2), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) },
      { type: 'cyl', r: HEAD_R, hh: 0.055, pos: new V3(0, 0, -MH), quat: new Q().setFromAxisAngle(new V3(0, 0, 1), Math.PI / 2) },
    ], { mat: 'wood', mass: 0.4 });
    this.mallet = this.item(t, { kind: 'mallet', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.06 });
    return this.mallet;
  }
  _buildTray() { return new THREE.Group(); }     // the tools rest on the plinth's own ledge
  slotPos(i) { return this.kit.toWorld([i ? 0.09 : -0.09, (this.ledgeY ?? 0.6) + 0.035, BZ + 0.27 + (i ? 0.1 : 0.03)]); }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }
  grabbable(it, h) { return it.state !== 'held' && super.grabbable(it, h); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.lastTap = -9; this.prevHead = null;
    this.raw = 0; this.awarded = 0; this.clean = 0; this.cracked = 0;
    for (const l of this.lines) {
      l.state = 'on'; l.groove = 0; l.anim = -1;
      l.mesh.visible = true; l.crackMesh.visible = false;
      l.mesh.position.copy(l.home); l.mesh.quaternion.identity();
      l.glow.visible = true;
    }
    this.detail = '';
  }
  get rt() { return this.t0 < 0 ? -1 : this.game.phys.time - this.t0; }
  open(l) { return l.state === 'on' && (l.after < 0 || this.lines[l.after].state !== 'on'); }

  // ------------------------------------------------------------------ per frame: round clock, slabs sliding away
  tick(dt) {
    for (const it of this.items) if (it.state === 'flying' && it.position.y < this.root.position.y + 0.15) this.toTray(it);
    if (this.state === 'play' && this.t0 < 0 && this.items.some(it => it.state === 'held')) this.t0 = this.game.phys.time;
    const rt = this.rt;
    for (const l of this.lines) {
      l.glow.visible = l.state === 'on';
      l.glow.material.opacity = this.open(l) ? 0.6 + 0.3 * Math.sin(this.game.phys.time * 2.4 + l.i) : 0.25;
      if (l.anim >= 0) this._slide(l, dt);
    }
    this._incense(this.state === 'play' ? rt : -1);
    if (this.state !== 'play' || this.ended) return;
    const done = this.lines.every(l => l.state !== 'on');
    if (done || (rt >= 0 && rt > ROUND)) {
      this.ended = true;
      const at = this.kit.toWorld([0, 1.25, BZ]);
      if (done && this.clean === this.lines.length) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.game.fx?.say?.('Every slab clean!', at); }
      else if (!done) { this.game.audio?.play('buzzer', { pos: at }); this.game.fx?.say?.('Time!', at); }
      this.later(done ? 1.1 : 0.6, () => this.clear());
    }
  }
  _slide(l, dt) {
    l.anim += dt;
    const m = l.crackMesh.visible ? l.crackMesh : l.mesh, a = l.anim;
    const k1 = clamp(a / 0.35, 0, 1), k2 = clamp((a - 0.35) / 0.55, 0, 1);
    const pos = l.home.clone().addScaledVector(l.O, 0.05 * k1 * k1 + 0.2 * k2);
    pos.y = l.home.y + 0.02 * k1 - (l.home.y - 0.2) * k2 * k2;
    m.position.copy(pos);
    m.quaternion.setFromAxisAngle(new V3().crossVectors(new V3(0, 1, 0), l.O).normalize(), 1.1 * k2);
    if (k2 >= 1 && !l.landed) { l.landed = true; this.game.audio?.play('glass', { pos: this.kit.toWorld(pos), strength: 0.5 }); }
  }

  // ------------------------------------------------------------------ 120 Hz: the mallet head meeting the chisel's cap
  _pose(it) { const b = it.body, t = b.translation(), r = b.rotation(); return { p: new V3(t.x, t.y, t.z).applyMatrix4(this.inv), q: this.invQ.clone().multiply(new Q(r.x, r.y, r.z, r.w)) }; }
  _step(dt) {
    const now = this.game.phys.time;
    if (this.mallet.state !== 'held' || this.chisel.state !== 'held') { this.prevHead = null; return; }
    const M = this._pose(this.mallet), C = this._pose(this.chisel);
    const head = new V3(0, 0, -MH).applyQuaternion(M.q).add(M.p);
    const cap = new V3(0, 0, BUTT).applyQuaternion(C.q).add(C.p), axis = new V3(0, 0, -1).applyQuaternion(C.q);
    const prev = this.prevHead; this.prevHead = { head, cap };
    if (!prev || now - this.lastTap < 0.22 || this.state !== 'play' || this.ended) return;
    // closest approach of the head's path to the cap this step (in the chisel's moving frame)
    const a = prev.head.clone().sub(prev.cap), b = head.clone().sub(cap), seg = b.clone().sub(a);
    const u = clamp(-a.dot(seg) / Math.max(1e-9, seg.lengthSq()), 0, 1);
    if (a.clone().addScaledVector(seg, u).length() > HIT_R) return;
    const v = seg.dot(axis) / dt;                        // closing speed along the chisel, toward its edge
    if (v < SOFT) return;
    this.lastTap = now;
    this._tap(v, axis, C);
  }
  _tap(v, axis, C) {
    const tip = new V3(0, 0, -CL).applyQuaternion(C.q).add(C.p), edge = new V3(1, 0, 0).applyQuaternion(C.q);
    const at = this.kit.toWorld(tip);
    this.chisel.hand?.pulse(clamp(0.2 + v * 0.3, 0.2, 0.9), 30); this.mallet.hand?.pulse(clamp(0.15 + v * 0.25, 0.15, 0.7), 25);
    // which line is the edge on? (near the face, within the line's length)
    let best = null, bo = 0.03;
    for (const l of this.lines) {
      if (l.state !== 'on') continue;
      const d = tip.clone().sub(l.P), h = d.dot(l.N), al = d.dot(l.U), off = d.clone().addScaledVector(l.N, -h).addScaledVector(l.U, -al).length();
      if (h < -0.015 || h > 0.03 || Math.abs(al) > l.len / 2 + 0.01) continue;
      if (off < bo) { bo = off; best = l; }
    }
    if (!best) { this.game.audio?.play('tin', { pos: at, strength: 0.3 }); return; }
    if (!this.open(best)) { this.game.audio?.play('tin', { pos: at, strength: 0.3 }); this.game.fx?.say?.('Split the outer slab first', at); return; }
    const l = best, [lo, hi] = l.win;
    if (v < lo) {                                       // a scoring tap: the groove deepens
      l.groove = Math.min(2, l.groove + 1);
      this.game.audio?.play('glass', { pos: at, strength: 0.25 });
      this.game.fx?.burst?.('dust', at, this.pal.snow ?? this.pal.white, 0.25);
      this.log.push({ ev: 'score', line: l.i, v: +v.toFixed(2), t: this.turnTime });
      return;
    }
    const tilt = axis.angleTo(l.N.clone().negate()) / D2R;
    const twist = Math.acos(clamp(Math.abs(edge.clone().addScaledVector(l.N, -edge.dot(l.N)).normalize().dot(l.U)), 0, 1)) / D2R;
    const e = this.L.ease || 1;
    const clean = bo <= OFF_OK * e && tilt <= TILT_OK * e && twist <= TWIST_OK * e && v <= hi + GROOVE * l.groove;
    l.state = clean ? 'clean' : 'crack'; l.anim = 0; l.landed = false;
    if (!clean) { l.mesh.visible = false; l.crackMesh.visible = true; }
    const pts = (clean ? 1 : CRACK) / this.lines.length;
    this.raw += pts;
    const total = Math.min(99, Math.round(99 * this.raw));
    if (total > this.awarded) { this.award(total - this.awarded, clean ? 'clean!' : 'cracked', at.clone().add(new V3(0, 0.15, 0))); this.awarded = total; }
    if (clean) { this.clean++; this.game.audio?.play('ding', { pos: at, strength: 0.6 }); this.game.fx?.burst?.('sparkle', at, this.pal.cloth1, 0.6); }
    else {
      this.cracked++; this.game.audio?.play('creak', { pos: at, strength: 0.5 }); this.game.audio?.play('thunk', { pos: at, strength: 0.5 });
      const why = bo > OFF_OK * e ? 'Off the line' : tilt > TILT_OK * e ? 'Hold it square' : twist > TWIST_OK * e ? 'Edge along the line' : 'Too hard';
      this.game.fx?.say?.(why, at.clone().add(new V3(0, 0.2, 0)));
    }
    this.log.push({ ev: clean ? 'clean' : 'crack', line: l.i, v: +v.toFixed(2), off: +bo.toFixed(3), tilt: +tilt.toFixed(1), twist: +twist.toFixed(1), t: this.turnTime });
    this.detail = `${this.clean} clean, ${this.cracked} cracked of ${this.lines.length}`;
  }

  afterThrow(item) { this.toTray(item); }
  finish() {
    for (const it of this.items) { if (it.hand) { it.hand.held = null; it.hand.holdBtn = null; } this.toTray(it); }
    super.finish();
  }
  aimTargets() { return this.lines.filter(l => l.state === 'on').map(l => this.kit.toWorld(l.P)); }

  // ------------------------------------------------------------------ a scripted carver
  // Chisel in the off hand, mallet in the throwing hand. For each line it can split: set the edge on the line (with a
  // skill-sized error in place, tilt and turn), a few light scoring taps (practised carvers), then one firm tap aimed at
  // the middle of the slab's clean window.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {}; for (const k in BOT) P[k] = bySkill(skill, BOT[k]);
    const ms = this.side === -1 ? 'left' : 'right', cs = ms === 'left' ? 'right' : 'left', sg = ms === 'left' ? -1 : 1;
    const W = q => this.rootQ.clone().multiply(q);
    await d.grab(cs, this.chisel, this.kit.toWorld([-sg * 0.12, 1.05, STAND - 0.15]));
    await d.grab(ms, this.mallet, this.kit.toWorld([sg * 0.2, 1.05, STAND - 0.1]));
    const soft = Math.round(P.soft);
    while (alive()) {
      const l = this.lines.find(x => this.open(x));
      if (!l) break;
      // where the chisel goes: its edge on the line (with errors), standing square to the face (with a tilt), turned
      const tilt = Math.abs(P.tilt * g()) * D2R, ta = rnd() * Math.PI * 2;
      const side = new V3().crossVectors(l.N, l.U);
      const n2 = l.N.clone().applyAxisAngle(l.U.clone().multiplyScalar(Math.cos(ta)).add(side.clone().multiplyScalar(Math.sin(ta))).normalize(), tilt);
      const u2 = l.U.clone().applyAxisAngle(l.N, P.twist * g() * D2R);
      const u3 = u2.addScaledVector(n2, -u2.dot(n2)).normalize();
      const tip = l.P.clone().addScaledVector(side, P.off * g()).addScaledVector(l.U, l.len * 0.12 * g());
      const qc = basisQ(u3, n2), handC = tip.clone().addScaledVector(n2, CL);
      await d.move(cs, this.kit.toWorld(handC), 0.45, W(qc));
      await d.wait(cs, P.pause);
      const cap = handC.clone().addScaledVector(n2, BUTT);
      // the mallet: its handle level and across, the head swung in along the chisel toward the cap
      const across = Math.abs(n2.y) > 0.7 ? new V3(sg, 0, 0) : new V3(sg, 0, 0.3).normalize();
      const dirM = across.clone().negate();               // the mallet's -Z points from the hand to the head
      const zM = dirM.clone().negate(), yM = n2.clone().addScaledVector(zM, -n2.dot(zM)).normalize(), xM = new V3().crossVectors(yM, zM);
      const qm = new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xM, yM, zM));
      const handFor = head => this.kit.toWorld(head.clone().sub(dirM.clone().multiplyScalar(MH)));
      const swing = async v => {
        const from = cap.clone().addScaledVector(n2, 0.12), to = cap.clone().addScaledVector(n2, -0.025);
        await d.move(ms, handFor(from), 0.35, W(qm));
        await d.path(ms, [handFor(from), handFor(to)], 0.145 / Math.max(0.2, v), [W(qm), W(qm)]);
        await d.move(ms, handFor(from), 0.25);
      };
      for (let i = 0; i < soft && alive() && this.open(l); i++) await swing(0.6 + 0.08 * g());
      const [lo, hi] = l.win, top = hi + GROOVE * l.groove;
      const n0 = this.lines.filter(x => x.state === 'on').length;
      await swing(Math.max(0.45, (lo + top) / 2 + P.speed * g()));
      await d.wait(ms, 0.2);
      if (this.lines.filter(x => x.state === 'on').length === n0 && this.rt > ROUND - 0.5) break;
    }
    await d.move(cs, this.kit.toWorld([-sg * 0.2, 1.0, STAND - 0.1]), 0.3);
  }
}

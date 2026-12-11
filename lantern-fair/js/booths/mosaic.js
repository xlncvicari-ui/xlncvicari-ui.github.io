// MOSAIC TILES: a gilded frame stands on an easel in front of you, leaning back a little, with a mosaic drawn faintly on
// its plaster: the outline and colours of every tile. Below it, a tray of loose coloured glass tiles lies face up, each
// turned some other way. Pick a tile up (grip or trigger): it turns to face the frame in your hand. Roll your wrist to
// turn it (the tile turns as your hand turns about the frame's face), bring it to its place and let go: if it is close
// enough in place and angle it clicks in and stays; if not it slides back to the tray. A ring lights round the spot your
// tile is over: pale when the place is right but the angle isn't, gold when it will click in. The clock is a calm
// candle (60 s) that starts with the first tile you take.
// Real-life trick (setting a mosaic): turn the tile on the way, not at the frame: by the time your hand arrives it should
// already match. Read each tile's shape and paint (the stripes, the split halves) and match it to the drawing before you
// move; a hexagon fits six ways, a triangle three, a split tile only one.
// Points: the mosaic finished in t seconds scores 99 x (ACE time / t)^3, never under 40; not
// finished: 5 a tile. ACE: the whole mosaic under the layout's ACE time (Rose Window 11.8 s, Carnival Mask 14.8 s,
// Lagoon Waves 17 s).
// Layouts: Rose Window (a gold hexagon ringed by six triangles), Carnival Mask (diamond eyes, a striped crown, triangles
// for the nose and cheeks), Lagoon Waves (nine identical split tiles: only how you turn each one makes the waves).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { column, palazzo, lantern, cypress, urn, mask, tint, stone, terracotta, C as Col } from './titandeco.js';

const D = Math.PI / 180;
const STAND = 0.35;
const TILT = 20 * D, C = new V3(0, 1.24, -0.27), BW = 0.3, BH = 0.24;   // the frame: centre, tilt back, half width, half height
const TH = 0.012, LIFT = TH / 2 + 0.004;                               // tile thickness, how far a set tile sits off the plaster
const TRAY = { y: 0.93, z: 0.05, gap: 0.11 };
const SNAP = 0.03, SNAP_A = 15 * D, NEAR_W = 0.07;                     // clicks in within 3 cm and 15 degrees, near the face
const LIMIT = 60;

// shapes: polygons in the tile's plane (x right, y up, metres) and their colours; sym = how many ways it fits
const reg = (n, R, a0 = 90) => Array.from({ length: n }, (_, i) => [R * Math.cos((a0 + i * 360 / n) * D), R * Math.sin((a0 + i * 360 / n) * D)]);
const SQ = 0.075, HEX = 0.08, TRI = 0.08;
const SHAPES = {
  hex: { sym: 6, parts: [[reg(6, HEX, 0), 'gold']] },
  tri: { sym: 3, parts: [[reg(3, TRI / Math.sqrt(3)), 'cloth1']] },
  tri2: { sym: 3, parts: [[reg(3, TRI / Math.sqrt(3)), 'teal']] },
  diam: { sym: 2, parts: [[[[0, 0.05], [-0.028, 0], [0, -0.05], [0.028, 0]], 'accent']] },
  half: { sym: 1, parts: [[[[-SQ / 2, -SQ / 2], [0, -SQ / 2], [0, SQ / 2], [-SQ / 2, SQ / 2]], 'cloth1'], [[[0, -SQ / 2], [SQ / 2, -SQ / 2], [SQ / 2, SQ / 2], [0, SQ / 2]], 'cream']] },
  wave: { sym: 1, parts: [[[[-SQ / 2, -SQ / 2], [SQ / 2, -SQ / 2], [-SQ / 2, SQ / 2]], 'teal'], [[[SQ / 2, -SQ / 2], [SQ / 2, SQ / 2], [-SQ / 2, SQ / 2]], 'cream']] },
};
const S = (shape, u, v, a) => ({ shape, u, v, a: a * D });
const ROSE = (() => {
  const ap = HEX * Math.cos(30 * D), out = ap + TRI / (2 * Math.sqrt(3)) + 0.004, sp = [S('hex', 0, 0, 0)];
  for (let k = 0; k < 6; k++) { const al = 30 + 60 * k; sp.push(S(k % 2 ? 'tri' : 'tri2', out * Math.cos(al * D), out * Math.sin(al * D), al - 90)); }
  return sp;
})();
const WAVES = [[0, 90, 0], [180, 270, 180], [0, 90, 0]].flatMap((row, r) => row.map((a, c) => S('wave', (c - 1) * 0.085, (1 - r) * 0.085, a)));
const LAYOUTS = [
  { name: 'Rose Window', ace: 11.8, spots: ROSE },
  { name: 'Carnival Mask', ace: 14.8, spots: [S('half', -0.085, 0.13, 0), S('half', 0, 0.13, 90), S('half', 0.085, 0.13, 180),
    S('diam', -0.095, 0.03, 65), S('diam', 0.095, 0.03, -65), S('tri', 0, -0.04, 180), S('tri2', -0.11, -0.1, 150), S('tri2', 0.11, -0.1, -150)] },
  { name: 'Lagoon Waves', ace: 17.0, spots: WAVES },
];
const trayAngle = i => ((i * 71 + 35) % 360) * D;

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// the nearest way to turn by d (radians) for a shape that fits `sym` ways
const symTurn = (d, sym) => { const p = 2 * Math.PI / sym; let x = ((d % p) + p) % p; if (x > p / 2) x -= p; return x; };
// scripted setters: hand speed (m/s), wrist speed (rad/s), place error (m), angle error (deg), pause to look (s), how
// often they notice a bad fit before letting go (the ring didn't light) and fix it
const BOT = { speed: [0.45, 0.9, 1.05], wrist: [2.5, 4.6, 6], err: [0.02, 0.0105, 0.007], ang: [14, 7.2, 4.5], think: [1.0, 0.42, 0.3], check: [0.15, 0.62, 0.85] };

export default class Mosaic extends Booth {
  static info = {
    id: 'mosaic', name: 'Mosaic Tiles', icon: 'mosaic',
    how: 'Turn each tile to match the drawing and set it in the frame!', ace: 'The whole mosaic under the ACE time',
    tip: 'Pick up a tile, roll your wrist to turn it, and let go over its place when the ring glows gold.',
    items: 1, shell: { w: 2.4, d: 2.0, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    throwZ: -50,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.bqL = new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2 - TILT);   // board frame (local): x right, y out of the face, z down it
    this.bq = this.rootQ.clone().multiply(this.bqL);
    this.nL = new V3(0, 1, 0).applyQuaternion(this.bqL); this.upL = new V3(0, Math.cos(TILT), -Math.sin(TILT));
    this.nW = this.nL.clone().applyQuaternion(this.rootQ);
    this.spots = L.spots.map((s, i) => ({ ...s, i, sym: SHAPES[s.shape].sym }));
    this.geo = {};

    // ---- the easel and frame: plaster face, gilded frame, a back leg; the drawing on the plaster
    const at = (u, v, w = 0) => C.clone().addScaledVector(new V3(1, 0, 0), u).addScaledVector(this.upL, v).addScaledVector(this.nL, w);
    const rotB = [Math.PI / 2 - TILT, 0, 0];
    k.box(2 * BW, 0.02, 2 * BH, at(0, 0, -0.01).toArray(), p.cream, { rot: rotB, collide: true, mat: 'wood' });
    for (const s of [-1, 1]) {
      k.box(2 * BW + 0.08, 0.035, 0.04, at(0, s * (BH + 0.02), 0.0).toArray(), p.gold, { rot: rotB });
      k.box(0.04, 0.035, 2 * BH, at(s * (BW + 0.02), 0, 0.0).toArray(), p.gold, { rot: rotB });
      k.box(0.035, at(s * 0.22, -BH).y, 0.035, [s * 0.22, at(0, -BH).y / 2, at(0, -BH).z - 0.01], p.wood, { collide: true, mat: 'wood' });
    }
    k.box(0.035, 1.3, 0.035, [0, 0.65, C.z - 0.33], p.wood, { rot: [0.32, 0, 0] });
    for (const s of this.spots) this._paint(k, s, at(s.u, s.v, 0.001), 0.55);
    // the tray table under the frame
    k.box(0.42, 0.03, 0.4, [0, TRAY.y - 0.015, TRAY.z], p.wood, { collide: true, mat: 'felt' });
    k.box(0.38, 0.004, 0.36, [0, TRAY.y + 0.001, TRAY.z], p.cloth1, { ground: false });
    for (const sx of [-1, 1]) k.box(0.04, TRAY.y - 0.03, 0.04, [sx * 0.17, (TRAY.y - 0.03) / 2, TRAY.z], p.post, { collide: true, mat: 'wood' });
    // a low rail behind, a lantern arch over the easel
    for (let i = 0; i <= 8; i++) { const x = -1.1 + i * 0.275; k.box(0.035, 0.45, 0.035, [x, 0.225, STAND - 1.5], p.post, {}); }
    k.box(2.25, 0.04, 0.04, [0, 0.43, STAND - 1.5], p.trim, { collide: true, mat: 'wood' });
    for (const sx of [-1, 1]) k.cyl(0.03, 0.035, 2.1, [sx * 0.8, 1.05, C.z - 0.2], p.post, { seg: 8, collide: true, mat: 'wood' });
    k.torus(0.8, 0.025, [0, 2.1, C.z - 0.2], p.trim, { arc: Math.PI, seg: 22 });
    for (let i = 1; i < 9; i++) { const a = i / 9 * Math.PI; k.sphere(0.035, [Math.cos(a) * 0.8, 2.1 + Math.sin(a) * 0.8 - 0.07, C.z - 0.2], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 8 }); }
    // the candle clock along the front of the tray, the ring that shows where a held tile will go
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.016, 0.012), this.barMat);
    this.bar.position.set(0, TRAY.y - 0.02, TRAY.z + 0.207); this.root.add(this.bar);
    this.hintMat = new THREE.MeshBasicMaterial({ color: p.gold, transparent: true, opacity: 0.85 });
    this.hint = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.004, 4, 28).rotateX(Math.PI / 2), this.hintMat);
    this.hint.quaternion.copy(this.bqL); this.hint.visible = false; this.root.add(this.hint);
    this.at = at;

    // ---- the tiles: the base makes one more after build, so build makes all but the last
    this.tiles = [];
    for (let i = 0; i < this.spots.length - 1; i++) this.items.push(this._tile(i));
    this.decor();
  }

  // ---- round six: a mosaic workshop before a basilica. The gilt frame gets a bead moulding, corner rosettes and a
  // masked crest; the easel carved feet; the tray table a gilt edge and spare tesserae in bowls; the lantern arch fluted
  // columns; behind the rail a basilica front with gold-mosaic lunettes over its portals and three domes with lanterns.
  decor() {
    const k = this.kit, p = this.pal, at = this.at, st = stone(p), tc = terracotta(p);
    const rotB = [Math.PI / 2 - TILT, 0, 0];
    // the frame: an inner bead of gold, rosettes at the corners, a crest with a mask above
    for (const s of [-1, 1]) {
      k.box(2 * BW + 0.01, 0.012, 0.012, at(0, s * (BH + 0.002), 0.012).toArray(), p.trim, { rot: rotB, ground: false });
      k.box(0.012, 0.012, 2 * BH, at(s * (BW + 0.002), 0, 0.012).toArray(), p.trim, { rot: rotB, ground: false });
      for (const e of [-1, 1]) { const q = at(s * (BW + 0.02), e * (BH + 0.02), 0.02); k.sphere(0.03, q.toArray(), p.gold, { seg: 10, scale: [1, 1, 0.6], ground: false }); k.sphere(0.012, at(s * (BW + 0.02), e * (BH + 0.02), 0.04).toArray(), p.red, { seg: 6, ground: false }); }
    }
    for (const s of [-1, 1]) k.torus(0.05, 0.01, at(s * 0.07, BH + 0.06, 0.0).toArray(), p.gold, { arc: Math.PI, rot: [-TILT, 0, s > 0 ? 0 : 0], seg: 10, tseg: 4, ground: false });
    mask(k, p, at(0, BH + 0.1, 0.03).toArray(), 0.06, null, p.cloth1);
    // the easel's carved feet and a cross bar
    for (const s of [-1, 1]) { k.sphere(0.03, [s * 0.22, 0.03, at(0, -BH).z - 0.01], p.gold, { seg: 8 }); k.box(0.05, 0.04, 0.05, [s * 0.22, at(0, -BH).y - 0.02, at(0, -BH).z - 0.01], p.gold, {}); }
    k.box(0.47, 0.03, 0.03, [0, 0.45, at(0, -BH).z - 0.01], p.wood, {});
    // the tray table: a gilt edge, turned legs, bowls of spare tesserae
    k.box(0.43, 0.012, 0.012, [0, TRAY.y - 0.006, TRAY.z + 0.203], p.gold, { ground: false });
    for (const sx of [-1, 1]) for (const y of [0.25, 0.6]) k.box(0.05, 0.03, 0.05, [sx * 0.17, y, TRAY.z], p.gold, {});
    for (const sx of [-1, 1]) {
      const bx = sx * 0.5, bz = TRAY.z - 0.05;
      k.cyl(0.03, 0.035, 0.75, [bx, 0.375, bz], tint(st, sx, 0.06), { seg: 10 });
      k.lathe([[0.001, 0], [0.05, 0.005], [0.08, 0.04], [0.085, 0.05]], [bx, 0.75, bz], tc, { seg: 14 });
      const cols = [p.teal, p.gold, p.red, p.blue, p.cream, p.green];
      for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.02 + (i % 3) * 0.02; k.box(0.022, 0.008, 0.022, [bx + Math.cos(a) * r, 0.79 + (i % 2) * 0.006, bz + Math.sin(a) * r], cols[(i + (sx > 0 ? 2 : 0)) % cols.length], { rot: [0.2 * (i % 3), a, 0], ground: false }); }
    }
    // the lantern arch on fluted columns
    for (const sx of [-1, 1]) column(k, p, sx * 0.8, C.z - 0.2, 0, 2.1, 0.05, sx + 4);
    k.torus(0.88, 0.014, [0, 2.1, C.z - 0.2], p.gold, { arc: Math.PI, seg: 26, tseg: 4, ground: false });
    // the basilica behind the rail: a front with five portals, gold lunettes, a gallery, three domes
    const bz = -1.85;
    palazzo(k, p, { w: 2.4, z: bz, h: 1.9, arches: 5, windows: 3, seed: 51 });
    for (let i = 0; i < 5; i++) {
      const x = -1.2 + 2.4 * (i + 0.5) / 5, r = i === 2 ? 0.2 : 0.15, y = 1.9 * 0.3 + 0.12;
      k.cyl(r, r, 0.015, [x, y + 0.1, bz + 0.01], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, glow: i === 2, ground: false });
      k.box(2 * r, r, 0.016, [x, y + 0.1 - r / 2, bz + 0.012], tint(p.gold, i, 0.1), { ground: false });
      k.torus(r + 0.01, 0.012, [x, y + 0.1, bz + 0.02], st, { arc: Math.PI, seg: 14, tseg: 4, ground: false });
    }
    for (const [x, r, z] of [[-0.75, 0.32, bz - 0.4], [0, 0.42, bz - 0.5], [0.75, 0.32, bz - 0.4]]) {
      k.cyl(r * 0.9, r * 0.9, 0.25, [x, 2.0 + 0.12, z], st, { seg: 16 });
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.box(0.04, 0.12, 0.01, [x + Math.cos(a) * r * 0.91, 2.12, z + Math.sin(a) * r * 0.91], Col(p.dark).lerp(Col(p.trim), 0.3), { rot: [0, -a + Math.PI / 2, 0], ground: false }); }
      k.sphere(r, [x, 2.25, z], tint(Col(p.metal).lerp(Col(p.teal), 0.25), x * 3, 0.08), { seg: 18, scale: [1, 0.9, 1] });
      k.cyl(0.04, 0.05, 0.14, [x, 2.25 + r * 0.9 + 0.05, z], st, { seg: 8 });
      k.sphere(0.05, [x, 2.25 + r * 0.9 + 0.14, z], p.gold, { seg: 10, scale: [1, 1.4, 1] });
      k.box(0.012, 0.16, 0.012, [x, 2.25 + r * 0.9 + 0.27, z], p.gold, { ground: false });
      k.box(0.08, 0.012, 0.012, [x, 2.25 + r * 0.9 + 0.3, z], p.gold, { ground: false });
    }
    for (const sx of [-1, 1]) { cypress(k, p, sx * 1.02, -1.4, 1.8 + sx * 0.12, sx + 9); urn(k, p, sx * 0.4, 0, -1.33, 0.75, null, sx + 11); }
  }
  // a shape's geometry in the tile's own frame (its face is +y; x right, -z up the tile)
  _geom(shape, fade = 0) {
    const p = this.pal, parts = SHAPES[shape].parts.map(([pts, col]) => {
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * 0.985, y * 0.985))), { depth: TH, bevelEnabled: false });
      g.rotateX(-Math.PI / 2); g.translate(0, -TH / 2, 0);
      const c = new THREE.Color(p[col]); if (fade) c.lerp(new THREE.Color(p.cream), fade);
      return { geom: g, color: c };
    });
    return merged(parts);
  }
  _paint(k, s, pos, fade) {
    const g = this._geom(s.shape, fade);
    g.scale(1, 0.1, 1);
    g.applyQuaternion(this.bqL.clone().multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), s.a)));
    g.translate(pos.x, pos.y, pos.z);
    const col = g.attributes.color;
    k.add(g, [0, 0, 0], 0xffffff, { ground: false });
    g.setAttribute('color', col);   // keep the merged colours (add() paints one colour)
  }
  _tile(i) {
    const s = this.spots[i];
    const t = this.kit.thing(this._geom(s.shape), this.game.material(0, 'vertex'), [0, 1, 0], { type: 'box', hx: 0.035, hy: TH / 2, hz: 0.035 }, { mat: 'glass', mass: 0.03 });
    const it = this.item(t, { kind: 'tile', holdOffset: new V3(0, -0.01, -0.07), radius: 0.04, dropSpeed: 5 });
    it.shape = s.shape; it.index = i; it.phi = trayAngle(i);
    this.tiles.push(it);
    return it;
  }
  makeItem() { return this._tile(this.spots.length - 1); }
  _buildTray() { return new THREE.Group(); }
  slotPos(i) { const c = i % 3, r = Math.floor(i / 3); return this.kit.toWorld([(c - 1) * TRAY.gap, TRAY.y + TH / 2 + 0.002, TRAY.z - 0.11 + r * TRAY.gap]); }
  restQuat(it) { return this.rootQ.clone().multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), trayAngle(Math.max(0, it.index)))); }
  toTray(it) { it.placed = null; it.grabHand = null; it.phi = trayAngle(it.index); super.toTray(it); }
  grabbable(it, h) { return !it.placed && super.grabbable(it, h); }
  spotPose(s) { return { p: this.kit.toWorld(this.at(s.u, s.v, LIFT)), q: this.bq.clone().multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), s.a)) }; }

  setup() {
    this.items.forEach((it, i) => { it.index = i; });
    this.items.forEach(it => this.toTray(it));
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.filled = this.spots.map(() => null); this.misses = 0;
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb); this.hint.visible = false;
    this.detail = '';
  }
  get rt() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }
  get placed() { return this.filled.filter(Boolean).length; }

  // ------------------------------------------------------------------ hands: a held tile faces the frame and turns with your wrist
  _hands(now) {
    super._hands(now);
    this.hint.visible = false;
    for (const h of this.game.input.hands) {
      const it = h.held;
      if (!it || it.booth !== this || it.state !== 'held') continue;
      if (it.grabHand !== h) { it.grabHand = h; it.grabQ = h.quat.clone(); it.phi0 = it.phi; h.pulse(0.2, 15); }
      // the hand's turn about the frame's face since it took the tile (swing-twist: only the twist about the normal)
      const dq = h.quat.clone().multiply(it.grabQ.clone().invert()), n = this.nW;
      const along = dq.x * n.x + dq.y * n.y + dq.z * n.z;
      it.phi = it.phi0 + 2 * Math.atan2(along, dq.w);
      it.holdQuat.copy(h.quat).invert().multiply(this.bq).multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), it.phi));
      it._target(h, it.to.p, it.to.q);
      const f = this._fit(it, it.to.p);
      if (f.s) {
        this.hint.visible = true;
        this.hint.position.copy(this.at(f.s.u, f.s.v, LIFT + 0.004));
        this.hintMat.color.set(f.ok ? this.pal.gold : this.pal.cream);
        if (f.ok && it.lastOk !== f.s) h.pulse(0.3, 20);
        it.lastOk = f.ok ? f.s : null;
      } else it.lastOk = null;
    }
  }
  // the open spot (same shape) nearest a tile centred at world point wp, and whether it would click in
  _fit(it, wp) {
    const rel = this.kit.toLocal(wp).sub(C), w = rel.dot(this.nL), u = rel.x, v = rel.dot(this.upL);
    if (Math.abs(w - LIFT) > NEAR_W) return {};
    let best = null, bd = SNAP * 1.6;
    for (const s of this.spots) {
      if (this.filled[s.i] || s.shape !== it.shape) continue;
      const d = Math.hypot(u - s.u, v - s.v);
      if (d < bd) { bd = d; best = s; }
    }
    if (!best) return {};
    return { s: best, ok: bd < SNAP && Math.abs(symTurn(it.phi - best.a, best.sym)) < SNAP_A };
  }
  // let go: it clicks into its spot, or slides back to the tray
  onThrow(it) {
    if (this.state !== 'play' || this.ended) { this.toTray(it); return; }
    const f = this._fit(it, it.releasePos);
    if (f.ok) {
      const pose = this.spotPose(f.s);
      it.rest(pose.p, pose.q); it.placed = f.s; it.grabHand = null;
      this.filled[f.s.i] = it;
      this.game.audio?.play('ding', { pos: pose.p, strength: 0.5 });
      this.game.fx?.burst?.('sparkle', pose.p, this.pal.gold, 0.3);
      for (const h of this.game.input.hands) h.pulse(0.45, 35);
      this.log.push({ ev: 'tile', n: this.placed, t: +this.rt.toFixed(2) });
      this.detail = `${this.placed} of ${this.spots.length} tiles`;
      if (this.placed === this.spots.length) this._done();
    } else {
      this.misses++;
      this.log.push({ ev: 'miss', t: +this.rt.toFixed(2) });
      this.game.audio?.play('pop', { pos: it.releasePos, strength: 0.25 });
      this.toTray(it);
    }
  }

  // ------------------------------------------------------------------ per frame: the clock, the end
  tick() {
    if (this.state !== 'play') return;
    if (this.t0 < 0 && this.items.some(it => it.state === 'held' || it.state === 'fetch')) {
      this.t0 = this.turnTime;
      this.game.audio?.play('whistle', { pos: this.kit.toWorld(C) });
    }
    const rt = this.rt;
    if (rt < 0 || this.ended) return;
    this.bar.scale.x = Math.max(0.001, 1 - rt / LIMIT);
    if (rt > LIMIT - 5) this.barMat.color.set(this.pal.red);
    if (rt >= LIMIT) {
      this.ended = true;
      const n = this.placed, at = this.kit.toWorld(this.at(0, BH + 0.1, 0.05));
      this.game.audio?.play('buzzer', { pos: at });
      if (n) this.award(5 * n, `${n} of ${this.spots.length}`, at);
      this.detail = `${n} of ${this.spots.length} tiles in ${LIMIT} s`;
      this.later(1.0, () => this.clear());
    }
  }
  _done() {
    this.ended = true;
    const t = this.rt, at = this.kit.toWorld(this.at(0, BH + 0.1, 0.05));
    this.game.audio?.play('bell', { pos: at });
    this.game.fx?.burst?.('confetti', at, this.pal.gold);
    this.log.push({ ev: 'built', t: +t.toFixed(2), misses: this.misses });
    if (t <= this.L.ace) { this.makeAce(at); this.detail = `A perfect mosaic in ${t.toFixed(1)} s!`; }
    else {
      this.award(clamp(Math.round(99 * (this.L.ace / t) ** 3), 40, 99), `${t.toFixed(1)} s`, at);
      this.detail = `Finished in ${t.toFixed(1)} s`;
    }
    this.later(1.2, () => this.clear());
  }
  busy() { return false; }
  aimTargets() { return []; }

  // ------------------------------------------------------------------ a scripted setter
  // Takes the next spot of the drawing, picks up a tile of that shape, turns its wrist the short way on the way over
  // (with an error by skill), and lets go over the spot. A careful player sees the ring stay pale and fixes the tile
  // before letting go; a tile that misses goes back to the tray and is tried again.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {};
    for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const day = 0.65 + 0.7 * rnd(); P.speed *= day; P.wrist *= day; P.think /= day;
    const side = this.side === -1 ? 'left' : 'right', h = d.hand(side);
    const qFace = this.bq.clone().multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), -Math.PI / 2));   // pointing at the frame
    const off = () => h.holdOffset.clone();
    const go = async (tileAt, q, extra = 0) => {
      const to = tileAt.clone().sub(off().applyQuaternion(q));
      await d.move(side, to, Math.max(0.15, to.distanceTo(h.pos) / P.speed + extra), q);
    };
    let guard = 0;
    while (alive() && guard++ < 60) {
      const s = this.spots.find(o => !this.filled[o.i]);
      if (!s) break;
      const it = this.tiles.filter(o => o.state === 'rest' && !o.placed && o.shape === s.shape)
        .sort((a, b) => a.position.distanceTo(h.pos) - b.position.distanceTo(h.pos))[0];
      if (!it) { await d.wait(side, 0.2); continue; }
      await d.wait(side, P.think * (0.6 + 0.8 * rnd()));
      h.holdOffset.copy(it.holdOffset);
      await go(it.position.clone().add(new V3(0, 0.1, 0)), qFace);
      await go(it.position.clone(), qFace, 0.05);
      await d.set(side, 'grip', 1);
      await d.wait(side, 0.06);
      if (h.held !== it) { await d.set(side, 'grip', 0); continue; }
      // turn on the way over, the short way for this shape
      const turnBy = symTurn(s.a - it.phi, s.sym), axis = this.nW;
      let da = g() * P.ang * D, du = g() * P.err, dv = g() * P.err;
      const pose = () => ({ q: new Q().setFromAxisAngle(axis, turnBy + da).multiply(qFace), p: this.kit.toWorld(this.at(s.u + du, s.v + dv, LIFT)) });
      let ps = pose();
      await go(ps.p, ps.q, Math.abs(turnBy) / P.wrist);
      await d.wait(side, 0.05);
      if (!this.hint.visible || this.hintMat.color.getHex() !== new THREE.Color(this.pal.gold).getHex()) {
        if (rnd() < P.check) { da *= 0.3; du *= 0.3; dv *= 0.3; ps = pose(); await go(ps.p, ps.q, 0.25); }
      }
      await d.set(side, 'grip', 0);
      await d.wait(side, 0.05);
      await d.move(side, h.pos.clone().addScaledVector(this.nW, 0.08), 0.15);
    }
    await d.set(side, 'grip', 0);
  }
}

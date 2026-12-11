// BEAN BAG BOARD (cornhole): toss four soft bags at a slanted board with a hole near the top.
// The board and hole are full size (24 x 48 in board, 6 in hole 9 in from the back, front 3.5 in high, back 12 in);
// the throw is about half the real 27 ft, so it fits a booth and feels right in VR.
// Real-life trick: the slide. Bags barely bounce and grip the board, but the board is slick enough that a flat bag
// landing on the lower half slides up and drops in. Good players land it a foot short of the hole and let it slide,
// rather than trying to drop it straight in. A bag that's already on the board can be knocked in by a later one.
// A real bag is floppy: when its middle is over the hole it sags through. Here a bag whose middle slows down over the
// hole sags in the same way (a short drop through the hole), and its collider is a slightly smaller disc than the cushion.
// Bags are counted where they end up: one that slides or is knocked in later still counts, one knocked off stops counting.
// Layouts (a new one each round, like the holes of a course):
//   0 Classic Board: one board straight ahead. In the hole 36, on the board 12 (cornhole's 3 and 1, times 12).
//                    ACE: two bags in the hole.
//   1 Corner Board:  the board turned 29 degrees across the lane, so a bag slides across it, not up it: land it where
//                    its slide will cross the hole. Same points and ACE.
//   2 Two Boards:    a near board (in 24, on 8) and a far one (in 36, on 12). ACE: a bag in each hole.
import { THREE, RAPIER, V3, Q } from '../core/util.js';
import { merged } from '../core/kit.js';
import { GROUP_STATIC, GROUP_HELD, GROUP_ITEM, MATERIALS } from '../core/phys.js';
import { Booth, botNoise } from './base.js';
import { boardwalkGate, seaside } from './boardwalk-look.js';
import { velForTime } from '../core/throw.js';

const G0 = 0.1;                                       // floor top (the lane shell's floor)
const BW = 0.61, BL = 1.22, TH = 0.06;                // board width, length (along the top), top thickness
const FRONT_H = 0.09, BACK_H = 0.305;                 // heights of the top surface above the floor
const BETA = Math.asin((BACK_H - FRONT_H) / BL);      // ~10 degrees
const HOLE_R = 0.076, HOLE_S = BL - 0.229;            // hole radius; its centre, up the board from the front edge
const BAG = 0.075, BAG_T = 0.034, BAG_R = 0.064;      // cushion half-width and thickness; collider radius
// each board: front edge centre (x, z), turn (yaw, radians), points for a bag in the hole and on the board
const LAYOUTS = [
  { name: 'Classic Board', ace: 'two', boards: [{ x: 0, z: -2.8, yaw: 0, inPts: 36, onPts: 12 }] },
  { name: 'Corner Board', ace: 'two', boards: [{ x: -0.36, z: -2.85, yaw: -0.5, inPts: 36, onPts: 12 }] },
  { name: 'Two Boards', ace: 'each', boards: [
    { x: -0.42, z: -2.25, yaw: 0.08, inPts: 24, onPts: 8, near: true },
    { x: 0.42, z: -3.55, yaw: -0.08, inPts: 36, onPts: 12 }] },
];
const EX0 = new V3(1, 0, 0), ES0 = new V3(0, Math.sin(BETA), -Math.cos(BETA)), EN0 = new V3(0, Math.cos(BETA), Math.sin(BETA));

// One board's own frame: u across, s up the top from the front edge, n above the top (booth-local).
class Board {
  constructor(o) {
    Object.assign(this, o);
    const q = new Q().setFromAxisAngle(new V3(0, 1, 0), o.yaw);
    this.q = q;
    this.EX = EX0.clone().applyQuaternion(q); this.ES = ES0.clone().applyQuaternion(q); this.EN = EN0.clone().applyQuaternion(q);
    this.FWD = new V3(0, 0, -1).applyQuaternion(q);
    this.front = new V3(o.x, G0 + FRONT_H, o.z);
    this.hole = this.pt(0, HOLE_S);
  }
  pt(u, s, n = 0) { return this.front.clone().addScaledVector(this.EX, u).addScaledVector(this.ES, s).addScaledVector(this.EN, n); }
  coords(local) { const l = local.clone().sub(this.front); return { u: l.dot(this.EX), s: l.dot(this.ES), n: l.dot(this.EN) }; }
  floor(u, s) { const p = this.pt(u, s); p.y = G0; return p; }   // the floor point under a spot on the board
}

export default class BeanBagBoard extends Booth {
  static info = {
    id: 'beanbag', name: 'Bean Bag Board', icon: 'beanbag',
    how: 'Toss the bags underhand. On the board is good, in the hole is best. Let them slide!', ace: 'Two bags in the hole (two boards: one in each)',
    items: 4, shell: { lane: true, w: 1.9, d: 5.6, counter: false },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
    settleMax: 6, wrap: 1.0,
  };

  get layout() { return LAYOUTS[this.variant] || LAYOUTS[0]; }

  build() {
    const k = this.kit, p = this.pal;
    this.boards = this.layout.boards.map(o => new Board(o));
    for (const b of this.boards) this.buildBoard(b);
    // ---- scenery: hay bales at the back and sides, a bead counter by the player
    const bale = (w, h, d, x, z, ry = 0) => {
      k.box(w, h, d, [x, G0 + h / 2, z], p.yellow, { rot: [0, ry, 0], collide: true, mat: 'cloth' });
      for (const f of [-0.3, 0.3]) k.box(w + 0.006, 0.02, d + 0.006, [x, G0 + h / 2 + f * h, z], p.wood, { rot: [0, ry, 0] });
    };
    bale(1.1, 0.4, 0.45, 0, -5.0); bale(0.55, 0.4, 0.45, -0.75, -4.95, 0.2); bale(0.55, 0.4, 0.45, 0.75, -4.95, -0.2);
    if (this.boards.length === 1) for (const s of [-1, 1]) bale(0.34, 0.35, 0.8, s * 0.76, -3.7, 0);
    k.cyl(0.02, 0.025, 1.0, [-0.75, 0.5, -0.1], p.post, { seg: 8 });
    k.box(0.36, 0.22, 0.03, [-0.75, 1.05, -0.1], p.trim);
    for (let i = 0; i < 4; i++) k.sphere(0.024, [-0.88 + i * 0.087, 1.05, -0.08], [p.red, p.blue, p.yellow, p.green][i], { seg: 8 });
    this.dress();
  }

  // Round six (2026-12-11): the look. A carved gate and a beach-of-parasols diorama past the bales
  // (boardwalk-look.js), two lantern posts behind the bales with a string of pennants between them, brass corner plates
  // on every board, and a gold rim and cap on the bead counter. Visual only: no colliders.
  dress() {
    const k = this.kit, p = this.pal;
    boardwalkGate(this, { gull: -1 });
    seaside(this, { kind: 'parasols', sun: -1, boats: 2 });
    const z = -5.35;
    for (const s of [-1, 1]) {
      k.cyl(0.03, 0.04, 2.0, [s * 0.85, 1.0, z], p.post, { seg: 8 });
      for (const y of [0.4, 1.2]) k.cyl(0.042, 0.042, 0.03, [s * 0.85, y, z], p.gold, { seg: 8 });
      k.cyl(0.07, 0.08, 0.16, [s * 0.85, 2.08, z], p.bulb2, { glow: true, seg: 8 });
      k.cone(0.1, 0.1, [s * 0.85, 2.21, z], p.trim, { seg: 8 });
    }
    const cols = [p.cloth1, p.blue, p.yellow, p.cloth2, p.teal];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, x = -0.85 + 1.7 * t, y = 1.95 - Math.sin(t * Math.PI) * 0.2;
      if (i < 10) { const t1 = (i + 1) / 10, x1 = -0.85 + 1.7 * t1, y1 = 1.95 - Math.sin(t1 * Math.PI) * 0.2; k.box(Math.hypot(x1 - x, y1 - y), 0.006, 0.006, [(x + x1) / 2, (y + y1) / 2, z], p.dark, { rot: [0, 0, Math.atan2(y1 - y, x1 - x)], ground: false }); }
      if (i > 0 && i < 10) k.cone(0.04, 0.09, [x, y - 0.05, z], cols[i % cols.length], { rot: [Math.PI, 0, 0], seg: 3, scale: [1, 1, 0.2], ground: false });
    }
    for (const b of this.boards) for (const sx of [-1, 1]) for (const s of [0.02, BL - 0.02]) { const c = b.pt(sx * (BW / 2 - 0.02), s, 0.002); k.box(0.04, 0.003, 0.04, [c.x, c.y, c.z], p.gold, { rot: new Q().copy(b.q).multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), BETA)) }); }
    k.box(0.4, 0.025, 0.04, [-0.75, 1.17, -0.1], p.gold, { ground: false });
    k.box(0.4, 0.025, 0.04, [-0.75, 0.93, -0.1], p.gold, { ground: false });
    k.sphere(0.035, [-0.75, 1.21, -0.1], p.gold, { seg: 8, ground: false });
  }
  award(points, label, pos) { super.award(points, label, pos); if (pos) this.game.fx?.burst?.('confetti', pos, null, 0.4); }

  // A board: a top with a real hole (one trimesh collider), a closed frame under it, legs at the back, a little flag.
  buildBoard(b) {
    const k = this.kit, p = this.pal;
    const sh = new THREE.Shape();
    sh.moveTo(-BW / 2, 0); sh.lineTo(BW / 2, 0); sh.lineTo(BW / 2, BL); sh.lineTo(-BW / 2, BL); sh.lineTo(-BW / 2, 0);
    const hole = new THREE.Path(); hole.absarc(0, HOLE_S, HOLE_R, 0, Math.PI * 2, true); sh.holes.push(hole);
    const top = new THREE.ExtrudeGeometry(sh, { depth: TH, bevelEnabled: false, curveSegments: 28 });
    top.applyMatrix4(new THREE.Matrix4().makeBasis(b.EX, b.ES, b.EN).setPosition(b.front.clone().addScaledVector(b.EN, -TH)));
    const verts = this.verts(top);
    this.meshCollider(verts, verts.map((_, i) => i), 'board', 0.22);
    k.add(top, [0, 0, 0], b.near ? p.cream : p.wood, {});
    // paint: a border, a gold ring round the hole, a band of the booth colour, three dots
    const rot = new Q().copy(b.q).multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), BETA));
    const flat = (w, l, u, s, color, n = 0.0012) => { const c = b.pt(u, s, n); k.box(w, 0.002, l, [c.x, c.y, c.z], color, { rot }); };
    flat(0.03, BL - 0.02, -BW / 2 + 0.03, BL / 2, p.trim); flat(0.03, BL - 0.02, BW / 2 - 0.03, BL / 2, p.trim);
    flat(BW - 0.06, 0.03, 0, 0.03, p.trim); flat(BW - 0.06, 0.03, 0, BL - 0.03, p.trim);
    flat(0.16, HOLE_S - HOLE_R - 0.14, 0, (HOLE_S - HOLE_R - 0.06) / 2 + 0.04, b.near ? p.cloth2 : p.cloth1);
    const ringRot = new Q().copy(rot).multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2));
    { const c = b.pt(0, HOLE_S, 0.003); k.torus(HOLE_R + 0.012, 0.007, [c.x, c.y, c.z], p.gold, { rot: ringRot, seg: 32 }); }
    for (const s of [0.18, 0.32, 0.46]) { const c = b.pt(0, s, 0.003); k.cyl(0.022, 0.022, 0.002, [c.x, c.y, c.z], b.near ? p.green : p.gold, { rot, seg: 12 }); }
    // frame: two side aprons (2x4s), a front apron and a back apron, so a bag only gets under through the hole
    const frameH = s => FRONT_H + s * Math.sin(BETA) - TH, run = BL * Math.cos(BETA);
    const side = new THREE.Shape([[0, 0], [run, 0], [run, frameH(BL)], [0, frameH(0)]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const sx of [-1, 1]) {
      const g = new THREE.ExtrudeGeometry(side, { depth: 0.04, bevelEnabled: false });
      const o = new V3(b.x, G0, b.z).addScaledVector(b.EX, sx * BW / 2 - (sx > 0 ? 0.04 : 0));
      g.applyMatrix4(new THREE.Matrix4().makeBasis(b.FWD, new V3(0, 1, 0), b.EX).setPosition(o));
      const gv = this.verts(g);
      this.meshCollider(gv, gv.map((_, i) => i), 'wood');
      k.add(g, [0, 0, 0], p.trim, {});
    }
    const yaw = [0, b.yaw, 0];
    { const c = new V3(b.x, G0 + (FRONT_H - TH) / 2, b.z).addScaledVector(b.FWD, -0.015); k.box(BW, FRONT_H - TH, 0.03, [c.x, c.y, c.z], p.trim, { rot: yaw, collide: true, mat: 'wood' }); }
    { const c = b.floor(0, BL).addScaledVector(b.FWD, -0.015); c.y = G0 + (BACK_H - TH) / 2; k.box(BW, BACK_H - TH, 0.03, [c.x, c.y, c.z], p.trim, { rot: yaw, collide: true, mat: 'wood' }); }
    for (const sx of [-1, 1]) { const c = b.floor(sx * (BW / 2 - 0.06), BL).addScaledVector(b.FWD, -0.06); k.box(0.05, BACK_H - 0.03, 0.05, [c.x, G0 + (BACK_H - 0.03) / 2, c.z], p.post, { rot: yaw }); }
    // a dark pocket under the hole so you see the bag drop in
    { const c = b.floor(0, HOLE_S); k.box(BW - 0.09, 0.004, 0.32, [c.x, G0 + 0.003, c.z], p.dark, { rot: yaw }); }
    // a little flag on the back corner
    { const f = b.pt(BW / 2 - 0.05, BL - 0.05); k.cyl(0.006, 0.006, 0.5, [f.x, f.y + 0.25, f.z], p.post, { seg: 6 });
      const fl = f.clone().addScaledVector(b.FWD, 0.09); k.box(0.004, 0.12, 0.18, [fl.x, f.y + 0.43, fl.z], b.near ? p.cloth2 : p.cloth1, { rot: yaw }); }
  }
  verts(geom) { const a = geom.attributes.position, out = []; for (let i = 0; i < a.count; i++) out.push(new V3().fromBufferAttribute(a, i)); return out; }

  // A trimesh collider from booth-local triangles, with its own friction. (Not Rapier's internal-edge fix: with that
  // flag a convex-hull body like the bag falls straight through a trimesh in Rapier 0.21. Tested.)
  meshCollider(local, idx, mat, friction = null) {
    this.root.updateMatrixWorld(true);
    const mw = this.root.matrixWorld, verts = [];
    for (const q of local) { const v = q.clone().applyMatrix4(mw); verts.push(v.x, v.y, v.z); }
    const M = MATERIALS[mat], ph = this.game.phys;
    const desc = RAPIER.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(idx))
      .setFriction(friction ?? M.friction).setRestitution(M.restitution).setCollisionGroups(GROUP_STATIC)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(2);
    const col = ph.world.createCollider(desc);
    ph.info.set(col.handle, { mat: M, matName: mat, owner: this, tag: null, collider: col });
    return col;
  }

  makeItem(i) {
    const p = this.pal, col = i % 2 ? p.red : p.blue;
    // a plump square cushion with a stitched seam
    const cushion = new THREE.SphereGeometry(1, 18, 10);
    const a = cushion.attributes.position;
    for (let j = 0; j < a.count; j++) {
      const x = a.getX(j), y = a.getY(j), z = a.getZ(j);
      const sq = v => Math.sign(v) * Math.pow(Math.abs(v), 0.55);
      a.setXYZ(j, sq(x) * BAG, y * BAG_T / 2 * (0.55 + 0.45 * (1 - Math.max(Math.abs(x), Math.abs(z)) ** 4)), sq(z) * BAG);
    }
    cushion.computeVertexNormals();
    const geo = merged([
      { geom: cushion, color: col },
      ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => ({ geom: new THREE.BoxGeometry(x ? 0.005 : BAG * 1.7, 0.005, z ? 0.005 : BAG * 1.7), color: p.cream, pos: [x * BAG * 0.93, 0, z * BAG * 0.93] })),
      // round six: a stitched star patch on each face
      ...[1, -1].map(s => ({ geom: new THREE.CylinderGeometry(0.026, 0.026, 0.002, 5), color: p.gold, pos: [0, s * BAG_T / 2, 0] })),
      ...[1, -1].map(s => ({ geom: new THREE.TorusGeometry(0.03, 0.0015, 3, 20), color: p.cream, pos: [0, s * BAG_T / 2, 0], rot: [Math.PI / 2, 0, 0] })),
    ]);
    // collider: a rounded disc a little smaller than the cushion (see the note at the top)
    const pts = [];
    for (let j = 0; j < 16; j++) {
      const t = j / 16 * Math.PI * 2;
      for (const [r, y] of [[BAG_R, 0.008], [BAG_R, -0.008], [BAG_R - 0.012, BAG_T / 2 - 0.001], [BAG_R - 0.012, -BAG_T / 2 + 0.001]]) pts.push(Math.cos(t) * r, y, Math.sin(t) * r);
    }
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], { type: 'hull', points: new Float32Array(pts), restitution: 0, friction: 0.5 },
      { mat: 'cloth', mass: 0.45, ccd: true, linDamp: 0.02, angDamp: 1.2 });
    // a bag never bounces (Min rule on restitution)
    for (const c of t.body.userData.cols) c.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min);
    return this.item(t, { kind: 'bag', radius: BAG, holdOffset: new V3(0, -0.03, -0.07), dropSpeed: 0.8 });
  }

  setup() {
    this.score = 0; this.inHole = 0; this.detail = '';
    for (const it of this.items) it.drape = null;
  }

  // the floppy bag: middle over a hole, touching the board and slowing down -> it sags through (0.25 s)
  tick(dt) {
    for (const it of this.items) {
      if (it.drape) {
        const d = it.drape; d.t += dt;
        const k = Math.min(1, d.t / 0.25);
        const p = this.kit.toWorld(d.from.clone().lerp(d.to, k * k));
        it.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
        if (k >= 1) {
          it.body.setBodyType(0, true); it._groups(GROUP_ITEM);
          it.body.setLinvel({ x: 0, y: -0.5, z: 0 }, true); it.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
          it.drape = null;
        }
        continue;
      }
      if (it.state !== 'flying' || !it.counted) continue;
      const l = this.kit.toLocal(it.position);
      for (const b of this.boards) {
        const { u, s, n } = b.coords(l);
        if (Math.hypot(u, s - HOLE_S) < HOLE_R * 1.1 && n < BAG_T && n > -0.02 && it.speed() < 1.6) {
          it.body.setBodyType(2, true); it._groups(GROUP_HELD);
          it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); it.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
          it.drape = { t: 0, from: l, to: b.hole.clone().addScaledVector(b.EN, -TH - 0.05) };
          this.game.audio?.play('thunk', { pos: it.position.clone() });
          break;
        }
      }
    }
  }
  busy() { return this.items.some(i => i.drape); }

  // where a bag is: { board, state: 'in' (dropped through) | 'on' (lying on it) } or null
  bagState(it) {
    const l = this.kit.toLocal(it.position);
    for (const b of this.boards) {
      const { u, s, n } = b.coords(l);
      if (Math.abs(u) < BW / 2 && s > 0 && s < BL && n < -0.035) return { board: b, state: 'in' };
      if (Math.abs(u) < BW / 2 + 0.01 && s > -0.01 && s < BL + 0.01 && n > -0.01 && n < BAG_T + 0.03) return { board: b, state: 'on' };
    }
    return null;
  }

  afterThrow(item, n) {
    const thrown = this.items.filter(i => i.counted && (i.state === 'done' || i.state === 'flying'));
    const states = thrown.map(i => this.bagState(i)).filter(Boolean);
    const ins = states.filter(s => s.state === 'in');
    const total = states.reduce((t, s) => t + (s.state === 'in' ? s.board.inPts : s.board.onPts), 0);
    const mine = this.bagState(item);
    const b = mine?.board || this.boards[this.boards.length - 1];
    const at = this.kit.toWorld(b.hole.clone().add(new V3(0, 0.35, 0)));
    const gain = total - this.score;
    if (gain > 0) this.award(gain, ins.length > this.inHole ? (ins.length - this.inHole > 1 || mine?.state !== 'in' ? 'knocked in!' : 'in the hole!') : 'on the board', at);
    else if (gain < 0) { this.points += gain; this.game.fx?.say?.('Knocked off!', at); }
    else if (!mine) this.game.fx?.say?.(['Just off!', 'So close!', 'Nearly!'][n % 3], at);
    if (ins.length > this.inHole) { this.game.audio?.play('thunk', { pos: at }); this.game.fx?.burst?.('pop', at, this.pal.gold); }
    this.score = total; this.inHole = ins.length;
    this.detail = `${ins.length} in the hole, ${states.length - ins.length} on the board`;
    const ace = this.layout.ace === 'each' ? this.boards.every(bd => ins.some(s => s.board === bd)) : ins.length >= 2;
    if (ace) { this.makeAce(at); this.clear(); }
  }

  aimTargets() { return this.boards.map(b => this.kit.toWorld(b.pt(0, HOLE_S, 0.03))); }

  // An underhand lob: hand low and forward, a soft swing, let go about waist high. Good players land it short of the
  // hole and let it slide in; kids just throw at the hole. With two boards: one hole, then the other.
  async bot(d, skill, rnd) {
    const side = this.side === -1 ? 'left' : 'right';
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      let b = this.boards[0];
      if (this.boards.length > 1) {
        const filled = new Set(this.items.filter(i => i.counted).map(i => this.bagState(i)).filter(s => s?.state === 'in').map(s => s.board));
        const open = this.boards.filter(bd => !filled.has(bd));
        b = open.length ? open[(this.used + (skill < 0.4 ? 0 : 1)) % open.length] : this.boards[1];
      }
      // kids lob it at the hole; better players throw flatter and land it short so it slides on (along their throw)
      const k = Math.min(1, Math.max(0, (skill - 0.25) / 0.7));
      const hole = b.pt(0, HOLE_S, 0.02), from = new V3(0.16 * (this.side || 1), 0.95, this.line - 0.35);
      const dist = Math.hypot(hole.x, hole.z - this.line);   // from where you stand
      const short = (0.04 + k * (BeanBagBoard.SHORT - 0.04)) * dist / 4.4, flight = (0.95 - k * (0.95 - BeanBagBoard.FLIGHT)) * Math.sqrt(dist / 4.4);
      const dir = new V3(hole.x - from.x, 0, hole.z - from.z).normalize();
      const aim = hole.clone().addScaledVector(dir, -short);
      aim.y = b.pt(0, b.coords(aim).s, 0.02).y;
      const target = this.kit.toWorld(aim);
      const ready = this.kit.toWorld([0.16 * (this.side || 1), 0.95, this.line - 0.28]);
      await d.grab(side, it, ready);
      const h = d.hand(side), late = 0.012;
      let p = h.holdPoint().clone(), v = null;
      for (let j = 0; j < 2; j++) { v = velForTime(p, target, flight); p = h.holdPoint().clone().addScaledVector(v, late); }
      await d.throwVel(side, botNoise(v, skill, rnd), { dur: 0.34, late });
      await d.move(side, this.kit.toWorld([0.25 * (this.side || 1), 1.0, this.line]), 0.2);
      await this.botWaitSettled(d);
    }
  }
}
BeanBagBoard.SHORT = 0.3;    // how far short of the hole a good player lands it (m, along the throw)
BeanBagBoard.FLIGHT = 0.72;  // lob time over the usual distance (s)

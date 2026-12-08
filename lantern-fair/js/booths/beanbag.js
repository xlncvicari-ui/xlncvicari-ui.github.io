// BEAN BAG BOARD (cornhole): toss four soft bags at a slanted board with a hole near the top.
// The board and hole are full size (24 x 48 in board, 6 in hole 9 in from the back, front 3.5 in high, back 12 in);
// the throw is about half the real 27 ft, so it fits a booth and feels right in VR.
// Real-life trick: the slide. Bags barely bounce and grip the board, but the board is slick enough that a flat bag
// landing on the lower half slides up and drops in. Good players land it a foot short of the hole and let it slide,
// rather than trying to drop it straight in. A bag that's already on the board can be knocked in by a later one.
// A real bag is floppy: when its middle is over the hole it sags through. Here a bag whose middle slows down over the
// hole sags in the same way (a short drop through the hole), and its collider is a slightly smaller disc than the cushion.
// Points: in the hole 36, on the board 12 (cornhole's 3 and 1, times 12). Bags are counted where they end up: one that
// slides or is knocked in later still counts, one knocked off the board stops counting.
// ACE: two bags in the hole in one turn (sim: about 1 in 10 for a casual player, half the time for a good one).
import { THREE, RAPIER, V3, Q } from '../core/util.js';
import { merged } from '../core/kit.js';
import { GROUP_STATIC, GROUP_HELD, GROUP_ITEM, MATERIALS } from '../core/phys.js';
import { Booth, botNoise } from './base.js';
import { velForTime } from '../core/throw.js';

const G0 = 0.1;                                       // floor top (the lane shell's floor)
const BW = 0.61, BL = 1.22, TH = 0.06;                // board width, length (along the top), top thickness
const FRONT_Z = -2.8, FRONT_H = 0.09, BACK_H = 0.305; // front edge, heights of the top surface above the floor
const BETA = Math.asin((BACK_H - FRONT_H) / BL);      // ~10 degrees
const HOLE_R = 0.076, HOLE_S = BL - 0.229;            // hole radius; its centre, up the board from the front edge
const BAG = 0.075, BAG_T = 0.034, BAG_R = 0.064;      // cushion half-width and thickness; collider radius
const IN_PTS = 36, ON_PTS = 12, ACE_IN = 2;

const ES = new V3(0, Math.sin(BETA), -Math.cos(BETA)), EN = new V3(0, Math.cos(BETA), Math.sin(BETA)), EX = new V3(1, 0, 0);
const FRONT = new V3(0, G0 + FRONT_H, FRONT_Z);                       // front edge of the top surface (centre)
const boardPt = (u, s, n = 0) => FRONT.clone().addScaledVector(EX, u).addScaledVector(ES, s).addScaledVector(EN, n);
const HOLE = boardPt(0, HOLE_S);
const BACK_Z = boardPt(0, BL).z;

export default class BeanBagBoard extends Booth {
  static info = {
    id: 'beanbag', name: 'Bean Bag Board', icon: 'beanbag',
    how: 'Toss the bags underhand. On the board is good, in the hole is best. Let them slide!', ace: 'Two bags in the hole',
    items: 4, shell: { lane: true, w: 1.9, d: 5.6, counter: false },
    settleMax: 6, wrap: 1.0,
  };

  build() {
    const k = this.kit, p = this.pal;
    // ---- the board: a top with a real hole (one smooth collider), a closed frame under it, legs at the back
    const sh = new THREE.Shape();
    sh.moveTo(-BW / 2, 0); sh.lineTo(BW / 2, 0); sh.lineTo(BW / 2, BL); sh.lineTo(-BW / 2, BL); sh.lineTo(-BW / 2, 0);
    const hole = new THREE.Path(); hole.absarc(0, HOLE_S, HOLE_R, 0, Math.PI * 2, true); sh.holes.push(hole);
    const top = new THREE.ExtrudeGeometry(sh, { depth: TH, bevelEnabled: false, curveSegments: 28 });
    const m = new THREE.Matrix4().makeBasis(EX, ES, EN).setPosition(FRONT.clone().addScaledVector(EN, -TH));
    top.applyMatrix4(m);
    const posAttr = top.attributes.position, verts = [];
    for (let i = 0; i < posAttr.count; i++) verts.push(new V3().fromBufferAttribute(posAttr, i));
    this.meshCollider(verts, top.index ? Array.from(top.index.array) : verts.map((_, i) => i), 'board', 0.22);
    k.add(top, [0, 0, 0], p.wood, {});
    // paint: a border, a gold ring round the hole, a band of the booth colour, three dots
    const flat = (w, l, u, s, color, n = 0.0012) => { const c = boardPt(u, s, n); k.box(w, 0.002, l, [c.x, c.y, c.z], color, { rot: [BETA, 0, 0] }); };
    flat(0.03, BL - 0.02, -BW / 2 + 0.03, BL / 2, p.trim); flat(0.03, BL - 0.02, BW / 2 - 0.03, BL / 2, p.trim);
    flat(BW - 0.06, 0.03, 0, 0.03, p.trim); flat(BW - 0.06, 0.03, 0, BL - 0.03, p.trim);
    flat(0.16, HOLE_S - HOLE_R - 0.14, 0, (HOLE_S - HOLE_R - 0.06) / 2 + 0.04, p.cloth1);
    { const c = boardPt(0, HOLE_S, 0.003); k.torus(HOLE_R + 0.012, 0.007, [c.x, c.y, c.z], p.gold, { rot: [Math.PI / 2 + BETA, 0, 0], seg: 32 }); }
    for (const s of [0.18, 0.32, 0.46]) { const c = boardPt(0, s, 0.003); k.cyl(0.022, 0.022, 0.002, [c.x, c.y, c.z], p.gold, { rot: [BETA, 0, 0], seg: 12 }); }
    // frame: two side aprons (2x4s), a front apron and a back apron, so a bag only gets under through the hole
    const frameH = s => boardPt(0, s).y - G0 - TH;
    for (const sx of [-1, 1]) {
      const pts = [[0, 0], [BL, 0], [BL, frameH(BL)], [0, frameH(0)]];
      const sideShape = new THREE.Shape(pts.map(([s, y]) => new THREE.Vector2(-boardPt(0, s).z, G0 + y)));
      const g = new THREE.ExtrudeGeometry(sideShape, { depth: 0.04, bevelEnabled: false });
      k.add(g, [sx * BW / 2 - (sx > 0 ? 0.04 : 0), 0, 0], p.trim, { rot: [0, Math.PI / 2, 0] });
      const ga = g.attributes.position, gv = [];
      for (let i = 0; i < ga.count; i++) gv.push(new V3().fromBufferAttribute(ga, i));
      this.meshCollider(gv, gv.map((_, i) => i), 'wood');
    }
    k.box(BW, FRONT_H - TH, 0.03, [0, G0 + (FRONT_H - TH) / 2, FRONT_Z - 0.015], p.trim, { collide: true, mat: 'wood' });
    k.box(BW, BACK_H - TH, 0.03, [0, G0 + (BACK_H - TH) / 2, BACK_Z + 0.015], p.trim, { collide: true, mat: 'wood' });
    for (const sx of [-1, 1]) k.box(0.05, BACK_H - 0.03, 0.05, [sx * (BW / 2 - 0.06), G0 + (BACK_H - 0.03) / 2, BACK_Z + 0.06], p.post);
    // a dark pocket under the hole so you see the bag drop in
    k.box(BW - 0.09, 0.004, 0.32, [0, G0 + 0.003, HOLE.z], p.dark);
    // ---- scenery: hay bales at the back and sides, a little flag on the board, a bead counter by the player
    const bale = (w, h, d, x, z, ry = 0) => {
      k.box(w, h, d, [x, G0 + h / 2, z], p.yellow, { rot: [0, ry, 0], collide: true, mat: 'cloth' });
      for (const f of [-0.3, 0.3]) k.box(w + 0.006, 0.02, d + 0.006, [x, G0 + h / 2 + f * h, z], p.wood, { rot: [0, ry, 0] });
    };
    bale(1.1, 0.4, 0.45, 0, -5.0); bale(0.55, 0.4, 0.45, -0.75, -4.95, 0.2); bale(0.55, 0.4, 0.45, 0.75, -4.95, -0.2);
    bale(0.4, 0.35, 0.8, -0.75, -3.7, 0); bale(0.4, 0.35, 0.8, 0.75, -3.7, 0);
    { const b = boardPt(BW / 2 - 0.05, BL - 0.05); k.cyl(0.006, 0.006, 0.5, [b.x, b.y + 0.25, b.z], p.post, { seg: 6 });
      k.box(0.004, 0.12, 0.18, [b.x, b.y + 0.43, b.z - 0.09], p.cloth1); }
    k.cyl(0.02, 0.025, 1.0, [-0.75, 0.5, -0.1], p.post, { seg: 8 });
    k.box(0.36, 0.22, 0.03, [-0.75, 1.05, -0.1], p.trim);
    for (let i = 0; i < 4; i++) k.sphere(0.024, [-0.88 + i * 0.087, 1.05, -0.08], [p.red, p.blue, p.yellow, p.green][i], { seg: 8 });
  }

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
    this.inHole = 0; this.score = 0; this.detail = '';
    for (const it of this.items) it.drape = null;
  }

  // board coordinates of a bag: u across, s up the board from the front edge, n above the top
  local(it) { const l = this.kit.toLocal(it.position).sub(FRONT); return { u: l.x, s: l.dot(ES), n: l.dot(EN) }; }

  // the floppy bag: middle over the hole, touching the board and slowing down -> it sags through (0.25 s)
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
      if (it.state !== 'flying') continue;
      const { u, s, n } = this.local(it);
      if (Math.hypot(u, s - HOLE_S) < HOLE_R * 1.1 && n < BAG_T && n > -0.02 && it.speed() < 1.6) {
        it.body.setBodyType(2, true); it._groups(GROUP_HELD);
        it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); it.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        const from = this.kit.toLocal(it.position);
        it.drape = { t: 0, from, to: HOLE.clone().addScaledVector(EN, -TH - 0.05) };
        this.game.audio?.play('thunk', { pos: it.position.clone() });
      }
    }
  }
  busy() { return this.items.some(i => i.drape); }

  // where a bag is: 'in' (dropped through), 'on' (lying on the board), or null
  bagState(it) {
    const l = this.kit.toLocal(it.position).sub(FRONT);
    const u = l.x, s = l.dot(ES), n = l.dot(EN);
    if (Math.abs(u) < BW / 2 && s > 0 && s < BL && n < -0.035) return 'in';
    if (Math.abs(u) < BW / 2 + 0.01 && s > -0.01 && s < BL + 0.01 && n > -0.01 && n < BAG_T + 0.03) return 'on';
    return null;
  }

  afterThrow(item, n) {
    const thrown = this.items.filter(i => i.state === 'done' || i.state === 'flying');
    const states = thrown.map(i => this.bagState(i));
    const inN = states.filter(s => s === 'in').length, onN = states.filter(s => s === 'on').length;
    const total = inN * IN_PTS + onN * ON_PTS;
    const mine = this.bagState(item);
    const at = this.kit.toWorld(HOLE.clone().add(new V3(0, 0.35, 0)));
    const gain = total - this.score;
    if (gain > 0) this.award(gain, inN > this.inHole ? (inN - this.inHole > 1 || mine !== 'in' ? 'knocked in!' : 'in the hole!') : 'on the board', at);
    else if (gain < 0) { this.points += gain; this.game.fx?.say?.('Knocked off!', at); }
    else if (!mine) this.game.fx?.say?.(['Just off!', 'So close!', 'Nearly!'][n % 3], at);
    if (inN > this.inHole) { this.game.audio?.play('thunk', { pos: at }); this.game.fx?.burst?.('pop', at, this.pal.gold); }
    this.score = total; this.inHole = inN;
    this.detail = `${inN} in the hole, ${onN} on the board`;
    if (inN >= ACE_IN) { this.makeAce(at); this.clear(); }
  }

  aimTargets() { return [this.kit.toWorld(boardPt(0, HOLE_S, 0.03))]; }

  // An underhand lob: hand low and forward, a soft swing, let go about waist high. Good players land it short of the
  // hole and let it slide in; kids just throw at the hole.
  async bot(d, skill, rnd) {
    const side = this.side === -1 ? 'left' : 'right';
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      // kids lob it at the hole; better players throw flatter and land it short so it slides up
      const k = Math.min(1, Math.max(0, (skill - 0.25) / 0.7));
      const dist = HOLE.z - this.line;   // a shorter toss slides less, so land it a bit closer
      const short = (0.04 + k * (BeanBagBoard.SHORT - 0.04)) * Math.abs(dist) / 4.4, flight = 0.95 - k * (0.95 - BeanBagBoard.FLIGHT);
      const target = this.kit.toWorld(boardPt(0, HOLE_S - short, 0.02));
      const ready = this.kit.toWorld([0.16 * (this.side || 1), 0.95, this.line - 0.28]);
      await d.grab(side, it, ready);
      const h = d.hand(side), late = 0.012;
      let p = h.holdPoint().clone(), v = null;
      for (let k = 0; k < 2; k++) { v = velForTime(p, target, flight); p = h.holdPoint().clone().addScaledVector(v, late); }
      await d.throwVel(side, botNoise(v, skill, rnd), { dur: 0.34, late });
      await d.move(side, this.kit.toWorld([0.25 * (this.side || 1), 1.0, this.line]), 0.2);
      await this.botWaitSettled(d);
    }
  }
}
BeanBagBoard.SHORT = 0.3;    // how far short of the hole a good player lands it (m, along the board)
BeanBagBoard.FLIGHT = 0.72;  // lob time (s)

// BALLOON DARTS: a cork board packed with balloons. Throw darts and pop as many as you can.
// Real-life trick: carnival balloons are often soft and the darts blunt, so a dart can bounce off. Here every balloon is
// firm and every dart is sharp (a fair version): what you hit pops. The skill is picking the small balloons, which are worth more.
// Flight: a dart turns to face where it is flying (its flights act like a weathervane), with a little air drag, and its
// tip sticks in the cork board or the backdrop where it lands. A balloon pops when the tip's path passes through it.
// Points: big balloon 10, medium 18, small 28, the little gold balloon 30. ACE: pop the gold balloon with your first dart.
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { GROUP_HELD } from '../core/phys.js';
import { Booth } from './base.js';

const BOARD_Z = -2.6, BOARD_Y = 1.38, BOARD_W = 1.5, BOARD_H = 0.97, BOARD_T = 0.06;
const FACE_Z = BOARD_Z + BOARD_T / 2;              // front face of the cork
const BACK_Z = -3.08, BACK_W = 2.6, BACK_Y0 = 0.5, BACK_Y1 = 2.3;   // the cloth backdrop catches misses
const TIP = 0.078;                                 // tip distance in front of the dart's origin (local -Z)
const STICK_MIN = 2.0;                             // m/s: slower than this and the dart just drops
const SIZES = { B: [0.098, 10], M: [0.084, 18], S: [0.068, 28], G: [0.042, 30] };
// the board, top row first (G = the gold balloon in the middle)
const LAYOUT = [
  'BSMBMSB',
  'MBSSBM',
  'SMBGBMS',
  'MBSSBM',
  'BSMBMSB',
];
const DX = 0.2, DY = 0.175;

export default class BalloonDarts extends Booth {
  static info = {
    id: 'balloons', name: 'Balloon Darts', icon: 'balloon',
    how: 'Pop balloons. The small ones score more.', ace: 'Pop the gold balloon with your first dart',
    items: 4, shell: { w: 2.8, d: 3.2 },
  };

  build() {
    const k = this.kit, p = this.pal;
    // the backdrop: a striped cloth wall that catches darts
    k.box(BACK_W + 0.1, BACK_Y1 - BACK_Y0 + 0.1, 0.05, [0, (BACK_Y0 + BACK_Y1) / 2, BACK_Z - 0.03], p.cloth2, { collide: true, mat: 'cloth' });
    k.stripes(BACK_W, BACK_Y1 - BACK_Y0, 0.01, 9, [0, (BACK_Y0 + BACK_Y1) / 2, BACK_Z + 0.002], [p.cloth1, p.cloth2]);
    // the cork board on two legs, with a painted frame
    k.box(BOARD_W, BOARD_H, BOARD_T, [0, BOARD_Y, BOARD_Z], p.wood, { collide: true, mat: 'board' });
    k.box(BOARD_W - 0.04, BOARD_H - 0.04, 0.004, [0, BOARD_Y, FACE_Z + 0.001], p.cream, { collide: false });
    const fr = 0.05;
    for (const s of [-1, 1]) {
      k.box(fr, BOARD_H + fr * 2, BOARD_T + 0.03, [s * (BOARD_W / 2 + fr / 2), BOARD_Y, BOARD_Z], p.trim, { collide: true, mat: 'wood' });
      k.box(BOARD_W + fr * 2, fr, BOARD_T + 0.03, [0, BOARD_Y + s * (BOARD_H / 2 + fr / 2), BOARD_Z], p.trim, { collide: true, mat: 'wood' });
      k.box(0.07, BOARD_Y - BOARD_H / 2, 0.07, [s * (BOARD_W / 2 - 0.15), (BOARD_Y - BOARD_H / 2) / 2, BOARD_Z - 0.02], p.post, { collide: true, mat: 'wood' });
    }
    // a little bulb on each frame corner
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) k.sphere(0.028, [sx * (BOARD_W / 2 + fr / 2), BOARD_Y + sy * (BOARD_H / 2 + fr / 2), FACE_Z + 0.02], sy > 0 ? p.bulb : p.bulb2, { glow: true, seg: 8 });

    // balloons: one instanced mesh, a color per balloon
    const cols = [p.red, p.blue, p.green, p.pink, p.purple, p.teal, p.accent];   // no yellow: the gold one must stand out
    this.balloons = [];
    LAYOUT.forEach((row, ri) => {
      const n = row.length, y = BOARD_Y + (LAYOUT.length - 1) / 2 * DY - ri * DY;
      for (let c = 0; c < n; c++) {
        const kind = row[c], [r, pts] = SIZES[kind];
        const x = (c - (n - 1) / 2) * DX;
        const gold = kind === 'G';
        const color = gold ? p.gold : cols[(ri * 3 + c * 5) % cols.length];
        const local = new V3(x, y, FACE_Z + r * 0.95);
        this.balloons.push({ kind, r, pts, gold, color, local, center: k.toWorld(local), popped: false, phase: ri * 1.7 + c * 2.3 });
        // the tie point on the board
        k.sphere(0.012, [x, y - r * 0.25, FACE_Z + 0.006], p.dark, { collide: false, seg: 6 });
      }
    });
    const g = this.balloons.find(b => b.gold);
    // a glowing ring round the gold balloon and a star above it, so it reads from across the fair
    k.torus(g.r + 0.022, 0.006, [g.local.x, g.local.y, FACE_Z + 0.006], p.gold, { glow: true, seg: 24 });
    k.sphere(0.022, [g.local.x, g.local.y + g.r + 0.05, FACE_Z + 0.02], p.gold, { glow: true, seg: 8 });

    // balloon shape: a soft teardrop with a knot, knot toward the board
    const prof = [[0, -1], [0.34, -0.93], [0.68, -0.68], [0.9, -0.3], [0.98, 0.08], [0.92, 0.46], [0.68, 0.8], [0.34, 0.96], [0, 1]];
    const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 16);
    const knot = new THREE.ConeGeometry(0.16, 0.22, 8); knot.translate(0, -1.08, 0);
    const bg = merged([{ geom: geo, color: 0xffffff }, { geom: knot, color: 0xdddddd }]);
    bg.rotateX(Math.PI / 2 - 0.25);
    this.balloonMesh = new THREE.InstancedMesh(bg, new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x666666 }), this.balloons.length);
    this.balloonMesh.frustumCulled = false;
    this.balloons.forEach((b, i) => this.balloonMesh.setColorAt(i, new THREE.Color(b.color)));
    this.root.add(this.balloonMesh);
    this._m = new THREE.Matrix4(); this._q = new Q(); this._s = new V3();
    this.drawBalloons(0);

    this.darts = [];
    this.onStep((dt) => this.flight(dt));
  }

  makeItem(i) {
    const p = this.pal, fl = [p.red, p.blue, p.yellow, p.green][i % 4];
    const cone = (r, h) => new THREE.ConeGeometry(r, h, 10);
    const cyl = (r0, r1, h, s = 10) => new THREE.CylinderGeometry(r0, r1, h, s);
    const geo = merged([
      { geom: cone(0.0032, 0.024), color: p.metal, pos: [0, 0, -0.066], rot: [-Math.PI / 2, 0, 0] },
      { geom: cyl(0.0068, 0.006, 0.06), color: p.metal, pos: [0, 0, -0.026], rot: [Math.PI / 2, 0, 0] },
      { geom: cyl(0.0045, 0.0068, 0.012), color: p.dark, pos: [0, 0, 0.01], rot: [Math.PI / 2, 0, 0] },
      { geom: cyl(0.0026, 0.0026, 0.05), color: p.dark, pos: [0, 0, 0.038], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.044, 0.0016, 0.042), color: fl, pos: [0, 0, 0.058] },
      { geom: new THREE.BoxGeometry(0.0016, 0.044, 0.042), color: fl, pos: [0, 0, 0.058] },
    ]);
    const shapes = [{ type: 'capsule', r: 0.008, hh: 0.055, pos: new V3(0, 0, 0.002), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }];
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], shapes, { mat: 'metal', mass: 0.025, ccd: true, linDamp: 0, angDamp: 0.5 });
    const it = this.item(t, { kind: 'dart', holdOffset: new V3(0, -0.012, -0.06), holdRot: [0, 0, 0], radius: 0.02 });
    it.stuck = false;
    this.darts.push(it);
    return it;
  }

  // darts stand tip-down in a little pot on the tray
  slotPos(i, n) {
    const a = (i / Math.max(1, n)) * Math.PI * 2 + 0.4;
    return this.tray.localToWorld(new V3(Math.cos(a) * 0.045, 1.08, Math.sin(a) * 0.045));
  }
  restQuat() { return this.kit.quatWorld([-Math.PI / 2 + 0.12, 0, 0]); }
  _buildTray() {
    const g = super._buildTray(), k = new Kit(this.game, g, this);
    k.cyl(0.07, 0.055, 0.09, [0, 1.015, 0], this.pal.cloth1, { seg: 14 });
    k.cyl(0.074, 0.074, 0.015, [0, 1.06, 0], this.pal.trim, { seg: 14 });
    k.commit();
    return g;
  }

  setup() {
    for (const b of this.balloons) b.popped = false;
    for (const d of this.darts) d.stuck = false;
    this.pops = 0; this.goldBy = 0;
    this.drawBalloons(this.game.time || 0);
  }

  // ------------------------------------------------------------------ flight, sticking, popping (120 Hz)
  flight(dt) {
    for (const d of this.darts) {
      if (d.state !== 'flying' || d.stuck) continue;
      const b = d.body, lv = b.linvel();
      const v = new V3(lv.x, lv.y, lv.z), V = v.length();
      if (!Number.isFinite(V)) continue;
      const r = b.rotation(), q = new Q(r.x, r.y, r.z, r.w);
      let f = new V3(0, 0, -1).applyQuaternion(q);
      if (V > 0.6) {
        // weathervane: the flights swing the nose into the airflow, faster the faster it flies
        const vd = v.clone().divideScalar(V);
        const ang = f.angleTo(vd);
        if (ang > 1e-4) {
          const turn = Math.min(1, (2.6 * V * dt) / ang);
          const dq = new Q().setFromUnitVectors(f, vd);
          q.premultiply(new Q().slerp(dq, turn)).normalize();
          b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
          f = new V3(0, 0, -1).applyQuaternion(q);
          const w = b.angvel(), roll = w.x * f.x + w.y * f.y + w.z * f.z;
          b.setAngvel({ x: f.x * roll, y: f.y * roll, z: f.z * roll }, true);
        }
        // a little air drag
        const k = 1 - 0.006 * V * dt;
        v.multiplyScalar(k);
        b.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
      }
      const c = b.translation();
      const tip0 = new V3(c.x, c.y, c.z).addScaledVector(f, TIP);
      const tip1 = tip0.clone().addScaledVector(v, dt);
      // stick in the cork board or the backdrop?
      const l0 = this.kit.toLocal(tip0), l1 = this.kit.toLocal(tip1);
      let hit = null;
      for (const pl of [{ z: FACE_Z, x: BOARD_W / 2, y0: BOARD_Y - BOARD_H / 2, y1: BOARD_Y + BOARD_H / 2 }, { z: BACK_Z, x: BACK_W / 2, y0: BACK_Y0, y1: BACK_Y1 }]) {
        if (l0.z < pl.z - 0.002 || l1.z > pl.z + 0.012 || l0.z - l1.z < 1e-5) continue;
        const s = (l0.z - pl.z) / (l0.z - l1.z);
        const at = l0.clone().lerp(l1, s);
        if (Math.abs(at.x) > pl.x || at.y < pl.y0 || at.y > pl.y1) continue;
        hit = { s, at };
        break;
      }
      this.popAlong(d, tip0, hit ? tip0.clone().lerp(tip1, hit.s) : tip1);
      if (!hit) continue;
      const nose = -this.kit.toLocal(tip0.clone().add(f)).sub(l0).z;   // how straight it meets the board (1 = square on)
      if (V < STICK_MIN || nose < 0.35) continue;                        // too slow or too sideways: bounces off
      const atW = this.kit.toWorld(hit.at);
      const pos = atW.addScaledVector(f, 0.016 - TIP);
      b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      b.setBodyType(2, true);
      b.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
      d.stuck = true;
      d._groups(GROUP_HELD);   // a stuck one no longer bumps later throws (kinder than real life)
      this.game.audio?.play('thunk', { pos: atW, strength: clamp(V / 10, 0.3, 1) });
    }
  }

  // pop every balloon the tip passes through between a and b
  popAlong(dart, a, b) {
    const ab = b.clone().sub(a), L2 = ab.lengthSq();
    const popped = [];
    for (const bl of this.balloons) {
      if (bl.popped) continue;
      const t = L2 > 1e-12 ? clamp(bl.center.clone().sub(a).dot(ab) / L2, 0, 1) : 0;
      if (a.clone().addScaledVector(ab, t).distanceToSquared(bl.center) <= bl.r * bl.r) popped.push(bl);
    }
    if (!popped.length) return;
    for (const bl of popped) {
      bl.popped = true;
      this.pops++;
      this.game.fx?.burst?.('pop', bl.center, bl.color);
      this.game.audio?.play('pop', { pos: bl.center });
      if (bl.gold) {
        this.goldBy = dart.throwN;
        if (dart.throwN === 1) { this.makeAce(bl.center.clone().add(new V3(0, 0.3, 0))); this.clear(); }
      }
      this.award(bl.pts, bl.gold ? 'gold balloon!' : popped.length > 1 ? 'double pop!' : 'pop!', bl.center.clone().add(new V3(0, bl.r + 0.08, 0)));
    }
    this.drawBalloons(this.game.time || 0);
  }

  drawBalloons(t) {
    const m = this._m, s = this._s;
    this.balloons.forEach((b, i) => {
      if (b.popped) s.set(0, 0, 0); else s.setScalar(b.r);
      // a slow, small sway: balloons tied to a board breathe a little
      const sw = Math.sin(t * 0.9 + b.phase) * 0.05;
      this._q.setFromAxisAngle(new V3(0, 0, 1), sw);
      m.compose(b.local, this._q, s);
      this.balloonMesh.setMatrixAt(i, m);
    });
    this.balloonMesh.instanceMatrix.needsUpdate = true;
    if (this.balloonMesh.instanceColor) this.balloonMesh.instanceColor.needsUpdate = true;
  }

  tick() { this.drawBalloons(this.game.time || 0); }
  idleTick() { this.drawBalloons(this.game.time || 0); }

  afterThrow() {
    const live = this.balloons.filter(b => !b.popped).length;
    this.detail = `${this.pops} popped` + (this.goldBy ? ', gold!' : '');
    if (!live) this.clear();
  }

  offMid(b) { return Math.hypot(b.local.x, b.local.y - BOARD_Y); }

  aimTargets() { return this.balloons.filter(b => !b.popped).map(b => b.center.clone()); }

  // A scripted player: overhand from beside the head. First dart at the gold (the ACE); after that a small child goes for
  // big balloons near the middle, everyone else weighs the points against how likely they are to hit it.
  async bot(d, skill, rnd) {
    const side = this.side === -1 ? 'left' : 'right';
    while (this.state === 'play' && this.left > 0) {
      const live = this.balloons.filter(b => !b.popped);
      if (!live.length) break;
      const gold = live.find(b => b.gold);
      let pick;
      if (gold && this.used === 0) pick = gold;                       // everyone tries for the ACE first
      else if (skill < 0.4) {
        // a small child goes for a big one near the middle
        const big = live.filter(b => b.kind !== 'S' && b.kind !== 'G').sort((a, b) => this.offMid(a) - this.offMid(b));
        pick = (big.length ? big : live)[Math.floor(rnd() * Math.min(big.length || live.length, 6))];
      } else {
        // everyone else weighs points against how sure they are to hit it (a person knows roughly how good they are)
        const sig = 0.03 + (1 - skill) * 0.18;
        const ev = b => b.pts * (1 - Math.exp(-(b.r * b.r) / (2 * sig * sig))) - this.offMid(b) * 4;
        const best = live.slice().sort((a, b) => ev(b) - ev(a));
        pick = best[Math.floor(rnd() * Math.min(best.length, skill > 0.8 ? 2 : 5))];
      }
      const ready = this.kit.toWorld([0.16 * (this.side || 1), 1.52, this.line - 0.08]);
      await this.botThrow(d, pick.center.clone().add(new V3(0, 0.006, 0)), { time: 0.38, skill, rnd, side, ready });
      await this.botWaitSettled(d);
    }
  }
}

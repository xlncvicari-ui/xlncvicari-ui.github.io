// FISHBOWL TOSS: a table packed with little glass bowls of colored water. Toss ping-pong balls; a ball that ends up
// floating in a bowl scores. Bowls farther back (or higher up) are worth more; one bowl is gold.
// Real-life trick: a ping-pong ball is light and bouncy, so a hard throw skips off the glass rims from bowl to bowl and
// out, and the prize bowl's mouth is the narrowest on the table. A soft, high toss that drops straight into a mouth stays
// (the water kills the bounce). Here the bowls are real glass colliders with a rounded lip, the balls float a little on
// the air like real ones, and the trick is in plain sight: the gold bowl's mouth is about 1.6 balls wide (the others
// nearly 3). Its gold lip is soft, so a near miss drops into a neighbour instead of skipping off the table.
// Low boards round the table send long and wide skips back over the bowls.
// Points a ball: by row or ring (gold dots on the table count them). ACE: a ball in the gold bowl.
// Layouts: 0 Tiered Table (5 rows rising to the back, gold in the middle of the back row; 7, 11, 16, 23, 33),
// 1 Cake Stand (a round three-tier stand: outer ring 12, middle ring 40, the gold bowl on top),
// 2 Long Table (3 long rows, 14 / 25 / 40, the gold bowl second from the left in the back row).
import { THREE, V3, Q, RAPIER } from '../core/util.js';
import { Kit } from '../core/kit.js';
import { Booth } from './base.js';
import { boardwalkGate, counterTrim, seaside } from './boardwalk-look.js';

const BALL_R = 0.02;

const LAYOUTS = [
  { kind: 'rows', rows: 5, cols: 5, pts: [7, 11, 16, 23, 33], gold: [4, 2], z0: -1.5 },
  { kind: 'cake', cz: -1.75, pts: [12, 40], mrGold: 0.0355 },
  { kind: 'rows', rows: 3, cols: 7, pts: [14, 25, 40], gold: [2, 1], z0: -1.6, mrGold: 0.033 },
];

export default class FishbowlToss extends Booth {
  // br: bowl radius at its widest, mr / mrGold: mouth radius (the gold bowl's mouth is narrower), gx: spacing in a row,
  // gz: row spacing (rows are offset half a bowl, packed like real fishbowl tables), drag: the ball's air drag (1/s)
  static tune = { br: 0.065, mr: 0.058, mrGold: 0.032, h: 0.12, gx: 0.135, gz: 0.117, step: 0.04, y0: 0.82, drag: 0.25, ballE: 0.6, botT: 0.75, goldLipE: 0.25 };
  static info = {
    id: 'fishbowl', name: 'Fishbowl Toss', icon: 'fishbowl',
    how: 'Toss soft and high. Back rows score more. Gold bowl = ACE!', ace: 'A ball in the gold bowl',
    items: 5, shell: { w: 2.8, d: 4.0 }, settleMax: 5,
    variants: 3, variantNames: ['Tiered Table', 'Cake Stand', 'Long Table'],
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const T = this.T = { ...this.constructor.tune, ...(L.mrGold ? { mrGold: L.mrGold } : {}) };
    this.bowls = [];
    this.glassGroup = new THREE.Group(); this.root.add(this.glassGroup);
    this.gk = new Kit(this.game, this.glassGroup, this);         // glass: its own see-through merged mesh
    if (L.kind === 'cake') this._cake(L, T); else this._rows(L, T);
    this.gk.commit(this.game.material(p.glass, 'glass'));

    // a catch net behind with a painted wave and bulbs (see-through: the fair is open to the sky), a star over gold
    const bz = Math.min(...this.bowls.map(b => b.z)) - 0.42;
    this._net(1.8, 1.5, [0, 1.1, bz]);
    for (let i = 0; i < 9; i++) k.sphere(0.06, [-0.8 + i * 0.2, 1.72 + (i % 2) * 0.04, bz + 0.03], p.blue, { seg: 10, scale: [1.4, 0.5, 0.3] });
    for (let i = 0; i <= 8; i++) k.sphere(0.02, [-0.8 + i * 0.2, 1.97, bz + 0.03], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    const g = this.bowls.find(b => b.gold);
    k.sphere(0.03, [g.x, g.y + T.h + 0.28, g.z], p.gold, { glow: true, seg: 8 });
    k.cyl(0.004, 0.004, 0.2, [g.x, g.y + T.h + 0.17, g.z], p.gold, { seg: 4 });
    k.box(2.0, 0.03, 2.4, [0, 0.115, -2.4], p.cream, { collide: true, mat: 'felt', shade: 0.05 });
    this.dress(bz);

    this.onStep(() => {
      if (this.state !== 'play' && this.state !== 'wrap') return;
      for (const it of this.items) {
        if (it.state !== 'flying' || it._still) continue;
        // floating in a bowl or lying on the floor: it soon stops
        if (this.bowlOf(it) || it.position.y < this.root.position.y + 0.3) { it._still = true; it.body.setLinearDamping(4); it.body.setAngularDamping(4); }
      }
    });
  }

  // Round six (2026-12-11): the look. A carved gate and a whale-and-leaping-fish diorama behind the back wall
  // (boardwalk-look.js), more goldfish (with tails and fins) in the bowls, a glowing ring on the gold bowl's water, gold
  // edges and painted shells on the catch net's header. Visual only: no colliders.
  dress(bz) {
    const k = this.kit, p = this.pal, T = this.T;
    boardwalkGate(this, { gull: -1 });
    counterTrim(this);
    seaside(this, { kind: 'whale', sun: 1, boats: 1 });
    const cols = [p.accent, p.yellow, p.red, p.white];
    this.bowls.forEach((b, j) => {
      const wy = b.y + T.h * 0.5 + 0.004;
      if (b.gold) { k.torus(T.br * 0.6, 0.004, [b.x, wy, b.z], p.bulb2, { rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 3, glow: true }); return; }
      if (j % 3 !== 1) return;
      const c = cols[j % cols.length], a = j * 1.7, fx = b.x - Math.cos(a) * 0.012, fz = b.z + Math.sin(a) * 0.012;
      k.sphere(0.013, [fx, wy, fz], c, { seg: 8, scale: [1.5, 0.8, 0.8], rot: [0, a, 0] });
      k.cone(0.009, 0.013, [fx - Math.cos(a) * 0.026, wy, fz + Math.sin(a) * 0.026], c, { rot: [0, a, Math.PI / 2], seg: 5 });
      k.cone(0.005, 0.01, [fx, wy + 0.011, fz], c, { seg: 4 });
    });
    for (const t of [-1, 1]) k.box(1.86, 0.025, 0.04, [0, 1.84 + t * 0.2, bz + 0.02], p.gold, { ground: false });
    for (const t of [-1, 1]) {
      const x = t * 1.0, y = 2.05;
      for (let i = 0; i < 7; i++) { const a = Math.PI * (0.1 + 0.8 * i / 6); k.box(0.022, 0.11, 0.015, [x + Math.cos(a) * 0.05, y + Math.sin(a) * 0.05, bz + 0.03], i % 2 ? p.pink : p.cream, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
      k.sphere(0.025, [x, y, bz + 0.035], p.pink, { seg: 8, scale: [1.3, 0.8, 0.5], ground: false });
    }
  }
  award(points, label, pos) { super.award(points, label, pos); if (pos) this.game.fx?.burst?.('splash', pos, null, 0.4); }

  // a fixed collider with its own bounce ('min': the lower bounce and the higher grip of the pair win: water, gold lip)
  _fix(shape, pos, q, mat, e, f, rule) {
    if (e != null) shape.restitution = e; if (f != null) shape.friction = f;
    const c = this.game.phys.fixed(shape, this.kit.toWorld(pos), this.kit.quatWorld(q || [0, 0, 0]), { mat, owner: this });
    if (rule === 'min') { const CR = RAPIER.CoefficientCombineRule; c.setRestitutionCombineRule(CR.Min); c.setFrictionCombineRule(CR.Max); }
    return c;
  }

  // one bowl: glass, lip, colored water (and sometimes a toy fish), and its colliders
  _bowl(x, y, z, pts, gold, tag, i) {
    const k = this.kit, p = this.pal, T = this.T, gk = this.gk, mr = gold ? T.mrGold : T.mr;
    const waterY = T.h * 0.5, inner = T.br - 0.006;
    const prof = [[T.br * 0.55, 0], [T.br * 0.85, 0.01], [T.br, T.h * 0.42], [Math.max(T.br * 0.95, mr + 0.006), T.h * 0.72], [mr + 0.004, T.h * 0.95], [mr + 0.008, T.h]];
    const waters = [p.blue, p.teal, p.purple, p.pink, p.green];
    gk.lathe(prof, [x, y, z], p.glass, { seg: 16 });
    gk.torus(mr + 0.008, 0.005, [x, y + T.h, z], p.glass, { rot: [Math.PI / 2, 0, 0], seg: 16 });
    k.cyl(inner * 0.97, T.br * 0.55, waterY, [x, y + waterY / 2 + 0.002, z], gold ? p.gold : waters[i % waters.length], { seg: 14 });
    if (gold) k.torus(mr + 0.012, 0.007, [x, y + T.h + 0.002, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 16 });
    if (i % 3 === 0 && !gold) {
      k.sphere(0.014, [x + 0.01, y + waterY + 0.004, z], p.accent, { seg: 8, scale: [1.5, 0.8, 0.8] });
      k.cone(0.01, 0.014, [x - 0.016, y + waterY + 0.004, z], p.accent, { rot: [0, 0, Math.PI / 2], seg: 6 });
    }
    // colliders: the glass below the water, the water surface (kills the bounce), slanted glass walls up to a round lip
    this._fix({ type: 'cyl', r: T.br, hh: (waterY - 0.004) / 2 }, [x, y + (waterY - 0.004) / 2, z], null, 'glass');
    this._fix({ type: 'cyl', r: inner, hh: 0.002 }, [x, y + waterY - 0.002, z], null, 'water', 0, 1, 'min');
    const nst = 12, y1 = waterY, y2 = T.h, r1 = T.br, r2 = mr + 0.004;
    const slant = Math.atan2(r2 - r1, y2 - y1), Ls = Math.hypot(y2 - y1, r2 - r1);
    for (let j = 0; j < nst; j++) {
      const a = (j + 0.5) / nst * Math.PI * 2, rm = (r1 + r2) / 2 + 0.002;
      const q = new Q().setFromAxisAngle(new V3(0, 1, 0), -a).multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), -slant));
      this._fix({ type: 'box', hx: 0.002, hy: Ls / 2, hz: Math.PI * 2 * T.br / nst * 0.55 }, [x + Math.cos(a) * rm, y + (y1 + y2) / 2, z + Math.sin(a) * rm], q, 'glass', 0.4, 0.3);
    }
    const nl = 12, lr = mr + 0.008, seg = 2 * Math.PI * lr / nl;
    for (let j = 0; j < nl; j++) {
      const a = (j + 0.5) / nl * Math.PI * 2;
      const q = new Q().setFromAxisAngle(new V3(0, 1, 0), -a).multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2));
      this._fix({ type: 'capsule', hh: seg / 2, r: 0.005 }, [x + Math.cos(a) * lr, y + T.h, z + Math.sin(a) * lr], q, 'glass', gold ? T.goldLipE : 0.5, 0.3, gold ? 'min' : null);
    }
    this.bowls.push({ x, y, z, r: tag, gold, mr, pts });
  }

  // rows of bowls on a stepped table, offset half a bowl like real fishbowl tables, with low boards round the back and sides
  _rows(L, T) {
    const k = this.kit, p = this.pal, W = (L.cols + 0.5) * T.gx + 0.08;
    for (let r = 0; r < L.rows; r++) {
      const z = L.z0 - r * T.gz, y = T.y0 + r * T.step;
      k.box(W, y, T.gz + 0.002, [0, y / 2, z], r % 2 ? p.cloth1 : p.cloth2, { collide: true, mat: 'felt' });
      for (let d = 0; d <= r; d++) k.sphere(0.012, [(d - r / 2) * 0.04, y - 0.03, z + T.gz / 2 + 0.002], p.gold, { seg: 6 });
      for (let c = 0; c < L.cols; c++) {
        const x = (c - (L.cols - 1) / 2 + (r % 2 ? 0.25 : -0.25)) * T.gx;
        const gold = r === L.gold[0] && c === L.gold[1];
        this._bowl(x, y, z, L.pts[r], gold, r, r * 2 + c);
      }
    }
    // front skirt and a low front rail
    const zf = L.z0 + T.gz / 2;
    k.box(W + 0.06, 0.05, 0.02, [0, T.y0 + 0.025, zf + 0.01], p.trim, { collide: true, mat: 'wood' });
    k.stripes(W, 0.5, 0.012, 7, [0, T.y0 - 0.3, zf + 0.004], [p.cloth1, p.cloth2]);
    // low painted boards round the back and sides of the table: a ball that skips long or wide comes back over the bowls
    const zb = L.z0 - (L.rows - 1) * T.gz - T.gz / 2, yt = T.y0 + (L.rows - 1) * T.step, depth = L.rows * T.gz, zc = L.z0 + T.gz / 2 - depth / 2;
    const wallH = 0.3;
    k.box(W + 0.06, yt + wallH, 0.03, [0, (yt + wallH) / 2, zb - 0.015], p.wood, { collide: true, mat: 'wood' });
    k.box(W + 0.08, 0.03, 0.05, [0, yt + wallH, zb - 0.015], p.trim, {});
    for (const s of [-1, 1]) {
      const h0 = T.y0 + wallH * 0.6;
      k.box(0.03, h0, depth, [s * (W / 2 + 0.015), h0 / 2, zc], p.wood, { collide: true, mat: 'wood' });
      k.box(0.05, 0.03, depth, [s * (W / 2 + 0.015), h0, zc], p.trim, {});
    }
  }

  // a round three-tier cake stand: an outer ring of bowls, a middle ring higher up, the gold bowl on top; a raised
  // scalloped rim round the bottom tier keeps skipping balls on the stand
  _cake(L, T) {
    const k = this.kit, p = this.pal, cz = L.cz, y0 = T.y0 - 0.06;
    const tiers = [[0.44, y0, p.cloth2], [0.26, y0 + 0.1, p.cloth1], [0.1, y0 + 0.2, p.gold]];
    for (const [r, y, col] of tiers) {
      k.cyl(r, r, y, [0, y / 2, cz], col, { collide: true, mat: 'felt', seg: 32 });
      k.torus(r, 0.012, [0, y, cz], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 32 });
    }
    k.cyl(0.47, 0.5, 0.06, [0, 0.13, cz], p.wood, { seg: 32 });
    let i = 0;
    const ring = (n, rr, y, pts, tag) => { for (let j = 0; j < n; j++) { const a = (j + 0.5) / n * Math.PI * 2; this._bowl(Math.cos(a) * rr, y, cz + Math.sin(a) * rr, pts, false, tag, i++); } };
    ring(15, 0.36, y0, L.pts[0], 0);
    ring(7, 0.175, y0 + 0.1, L.pts[1], 1);
    this._bowl(0, y0 + 0.2, cz, L.pts[1] + 10, true, 2, i++);
    // the scalloped rim (16 boards round the bottom tier) and gold dots on the tiers' sides
    const nb = 16, R = 0.455, hgt = 0.16;
    for (let j = 0; j < nb; j++) {
      const a = (j + 0.5) / nb * Math.PI * 2, w = 2 * Math.PI * R / nb * 1.05;
      k.box(0.025, hgt, w, [Math.cos(a) * R, y0 + hgt / 2, cz + Math.sin(a) * R], j % 2 ? p.wood : p.cream, { rot: [0, -a, 0], collide: true, mat: 'wood' });
    }
    for (let d = 0; d < 2; d++) k.sphere(0.012, [(d - 0.5) * 0.04, y0 + 0.07, cz + 0.265], p.gold, { seg: 6 });
    // a curved painted fence behind the stand: long skips bounce back over the bowls
    const nf = 11, RF = 0.56, hf = 0.5;
    for (let j = 0; j < nf; j++) {
      const a = Math.PI * (1.08 + 0.84 * (j + 0.5) / nf), w = 2 * Math.PI * RF * 0.42 / nf * 1.08;
      k.box(0.025, y0 + hf, w, [Math.cos(a) * RF, (y0 + hf) / 2, cz + Math.sin(a) * RF], j % 2 ? p.wood : p.cream, { rot: [0, -a, 0], collide: true, mat: 'wood' });
      k.sphere(0.018, [Math.cos(a) * RF, y0 + hf + 0.015, cz + Math.sin(a) * RF], p.trim, { seg: 6 });
    }
  }

  // a see-through catch net in a frame (one soft collider), facing the player
  _net(w, h, [x, y, z]) {
    const k = this.kit, p = this.pal;
    for (const s of [-1, 1]) k.box(0.06, h + 0.1, 0.06, [x + s * w / 2, y + 0.05, z], p.trim, {});
    k.box(w + 0.1, 0.06, 0.06, [x, y + h / 2 + 0.1, z], p.trim, {});
    for (let i = 1; i < 12; i++) k.box(0.006, h, 0.006, [x - w / 2 + w * i / 12, y, z], p.cloth2, {});
    for (let j = 0; j < 10; j++) k.box(w, 0.006, 0.006, [x, y - h / 2 + h * (j + 0.5) / 10, z], p.cloth2, {});
    k.colBox(w, h, 0.05, [x, y, z], null, 'cloth');
  }

  makeItem() {
    const T = this.constructor.tune;
    const it = this.ball(BALL_R, 0.0027, this.pal.white, { mat: 'pingpong', linDamp: T.drag, angDamp: 0.6, look: 'matte' });
    for (const c of it.body.userData.cols) c.setRestitution(T.ballE);
    return it;
  }

  setup() { this.caught = []; }
  onThrow(it) { it.body.setLinearDamping(this.T.drag); it.body.setAngularDamping(0.6); it._still = false; }

  // the bowl a ball is floating in, if any
  bowlOf(it) {
    const l = this.kit.toLocal(it.position), T = this.T;
    for (const b of this.bowls) {
      const dy = l.y - b.y;
      if (dy > T.h * 0.3 && dy < T.h - 0.005 && Math.hypot(l.x - b.x, l.z - b.z) < T.br - 0.008) return b;
    }
    return null;
  }

  afterThrow(item, n) {
    const b = item && this.bowlOf(item);
    if (b) {
      this.caught.push(b);
      const at = this.kit.toWorld([b.x, b.y + 0.35, b.z]);
      this.award(b.pts, b.gold ? 'GOLD BOWL!' : 'splash!', at);
      this.game.fx?.burst?.('splash', this.kit.toWorld([b.x, b.y + this.T.h, b.z]), b.gold ? this.pal.gold : this.pal.blue);
      this.game.audio?.play('splash', { pos: at, strength: 0.4 });
      if (b.gold) { this.makeAce(at); this.clear(); }
    } else {
      this.game.fx?.say?.(['Plink! Softer!', 'Off the rim!', 'So close!'][n % 3], this.kit.toWorld([0, 1.3, -1.8]));
    }
    this.detail = `${this.caught.length} in a bowl`;
  }

  aimTargets() { return this.bowls.map(b => this.kit.toWorld([b.x, b.y + this.T.h + 0.01, b.z])); }

  // A person learns that a ping-pong ball floats on the air: aim as if the throw had no drag, but a little farther.
  // This finds the release velocity that does land on `at` with this ball's real drag, and returns the drag-free
  // target that velocity would aim at, so the shared throw helper can do the rest.
  _dragAim(at, T) {
    const c = this.T.drag, g = 9.81;
    const p0 = this.kit.toWorld([0.18 * (this.side || 1), 1.34, this.line - 0.195]);
    const f = c * T / (1 - Math.exp(-c * T));
    const vx = (at.x - p0.x) / T * f, vz = (at.z - p0.z) / T * f;
    const vy = (at.y - p0.y + g * T / c) * c / (1 - Math.exp(-c * T)) - g / c;
    return new V3(p0.x + vx * T, p0.y + vy * T - g * T * T / 2, p0.z + vz * T);
  }

  async bot(d, skill, rnd) {
    const gold = this.bowls.find(b => b.gold), tags = Math.max(...this.bowls.map(b => b.r)) + 1;
    while (this.state === 'play' && this.left > 0) {
      // the better you are, the more often you go for the gold bowl; otherwise pick a bowl, more often a far / high one
      let b;
      if (rnd() < skill) b = gold;
      else {
        const tag = Math.min(tags - 1, Math.floor(rnd() * tags * (0.6 + 0.6 * skill)));
        const pick = this.bowls.filter(x => x.r === tag && !x.gold);
        b = pick[Math.floor(rnd() * pick.length)] || gold;
      }
      const T = this.T.botT;
      const at = this.kit.toWorld([b.x, b.y + this.T.h * 0.5, b.z]);      // the water in the middle of the bowl
      await this.botThrow(d, this._dragAim(at, T), { time: T, skill, rnd });
      await this.botWaitSettled(d);
    }
  }
}

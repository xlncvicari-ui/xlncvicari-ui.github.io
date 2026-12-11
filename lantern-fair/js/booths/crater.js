// CRATER ROLL: a model Mars crater set into an Art Deco display table: a big shallow bowl of red regolith with a raised rim,
// a ring-shaped moat round the bottom and a central peak (real big craters have one), with scoring pits round the bowl,
// up the peak, and one tiny gold pit right on its summit. Roll a heavy brass ball across the table and over the rim.
// Real-life trick (a lag putt up a hill): the ball has to climb the peak, so the game is the weight of the roll, not the
// aim. Rolled softly it runs out of pace on the peak's lower slope and drops into a pit there (or rolls back into the
// moat); just right, it creeps over the summit at walking pace and drops into the gold pit; too hard and it runs over the
// top, down the far side and round the bowl. A roll off the line swings round the peak and spirals round the moat until it
// slows and drops into a moat pit. A ball only drops into a pit it crosses slowly (fast ones roll over holes).
// Mars: the ball gets the lift of the low gravity (0.38 g, 0.62 of its weight each physics step) and the regolith drags
// a little (a steady rolling resistance), so it rolls long and lazy and settles where the speed runs out.
// Points per ball: summit pit 24, upper peak pits 20 (one each side of the summit, front, back, left, right), lower peak
// pits 5, moat pits 3, wall pits 2, resting anywhere in the crater 1, out of it 0. Five balls; the last is gold.
// ACE: the gold ball in the gold summit pit.
// Layouts:
//   0 Classic Crater: one big crater.
//   1 Twin Craters:   two smaller craters joined by a low saddle (a ball can roll from one into the other). The near one is
//                     Phobos (its summit pays 16, its upper pits 14), the far one Deimos, with the gold summit pit.
//   2 Spinning Floor: the bottom of the crater (moat and peak with their pits) turns slowly: three seconds round, two
//                     seconds still, over and over, the same for everyone. The turning floor drags a rolling ball and
//                     carries its pits round with it; the summit pit sits on the axis and never moves.
import { THREE, RAPIER, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { GROUP_HELD, GROUP_STATIC, MATERIALS } from '../core/phys.js';
import { Booth, botNoise } from './base.js';
import * as D from './mars-deco.js';

const G = 9.81, LIFT = 0.62, GL = G * (1 - LIFT);
const Y0 = 0.8;                                   // table top (the crater's rim level)
const Z0 = 0.2, ZB = -2.35, TW = 2.3;             // table front edge, back edge, width
const R = 0.04, MASS = 0.6;                       // the brass ball
const ROLL = 0.2;                                 // rolling resistance of the regolith (m/s^2 of slowing)
const FRICTION = 0.8;
const CAP = 0.04, V_CAP = 0.25;                   // a ring pit catches a ball whose centre passes this close, this slowly
const CAP0 = 0.042, V_CAP0 = 0.15;               // the tiny summit pit (the small craters' summits allow 0.22 m/s)
// points: the summit pit, the upper and lower peak pits, the moat, the wall, resting in the crater without a pit
const P = { summit: 24, near: 16, nearUp: 14, upper: 20, lower: 5, moat: 3, wall: 2, rest: 1 };
const REST_PTS = P.rest;
const UCAP = 0.05;                       // the big craters' upper peak pits are a little wider
const smooth = t => t * t * (3 - 2 * t);
const D2R = Math.PI / 180;

// craters: centre (cx, cz), crest radius Rc, the wall reaches the moat floor at Rw, depth D, central peak radius Rp and
// height Hp (from the moat floor), lip height Lh and half width Lw. rings: pit rings [radius, count, start angle (deg,
// 90 = the side facing you), points, label]. summit: points; gold: the ACE pit.
const BIG = { Rc: 0.85, Rw: 0.45, D: 0.1, Rp: 0.36, Hp: 0.1, Lh: 0.008, Lw: 0.1 };
const bigRings = moat => [[0.12, 4, 90, P.upper, 'high on the peak!', UCAP], [0.24, 6, 90, P.lower, 'on the peak'], [moat, 8, 90, P.moat, 'in the moat'], [0.62, 8, 112.5, P.wall, 'on the wall']];
const SMALL = { Rc: 0.5, Rw: 0.25, D: 0.08, Rp: 0.2, Hp: 0.08, Lh: 0.006, Lw: 0.08, vcap: 0.22 };
const smallRings = up => [[0.1, 4, 90, up, 'high on the peak!', CAP], [0.225, 6, 90, P.moat, 'in the moat']];
const LAYOUTS = [
  { name: 'Classic Crater', craters: [{ cx: 0, cz: -1.3, ...BIG, rings: bigRings(0.405), summit: P.summit, gold: true }] },
  { name: 'Twin Craters', craters: [
    { cx: -0.45, cz: -1.12, ...SMALL, rings: smallRings(P.nearUp), summit: P.near, name: 'Phobos' },
    { cx: 0.45, cz: -1.48, ...SMALL, rings: smallRings(P.upper), summit: P.summit, gold: true, name: 'Deimos' }] },
  { name: 'Spinning Floor', craters: [{ cx: 0, cz: -1.3, ...BIG, rings: bigRings(0.38), summit: P.summit, gold: true }],
    spin: { RS: 0.405, w: 0.35, on: 3, off: 2 } },
];

export default class CraterRoll extends Booth {
  static info = {
    id: 'crater', name: 'Crater Roll', icon: 'crater',
    how: 'Roll the ball into the crater. Weight it to creep over the peak into the gold pit.',
    ace: 'The gold ball in the tiny gold pit on the summit',
    items: 5, shell: { w: 3.2, d: 3.0, counter: false },
    lines: { junior: 0.35, regular: 0.55, pro: 0.75 },
    throwZ: -0.15, settleMax: 14, wrap: 1.0,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  get layout() { return LAYOUTS[this.variant] || LAYOUTS[0]; }

  // ---------------------------------------------------------------- the surface
  // height of one crater above the table at distance r from its centre: bowl, central peak, raised lip
  craterH(c, r) {
    const bowl = r >= c.Rc ? 0 : -c.D * smooth(clamp((c.Rc - r) / (c.Rc - c.Rw), 0, 1));
    const peak = r < c.Rp ? c.Hp * Math.cos(Math.PI * r / (2 * c.Rp)) ** 2 : 0;
    return { bowl: bowl + peak, lip: Math.abs(r - c.Rc) < c.Lw ? c.Lh * Math.cos(Math.PI * (r - c.Rc) / (2 * c.Lw)) ** 2 : 0, inside: r < c.Rc };
  }
  // the table surface (booth-local y) at x, z
  H(x, z) {
    const cs = this.layout.craters;
    if (cs.length === 1) { const c = cs[0], h = this.craterH(c, Math.hypot(x - c.cx, z - c.cz)); return Y0 + h.bowl + h.lip; }
    // twin: the deeper bowl wins where they overlap (that makes the saddle); each lip only outside the other bowl
    const a = this.craterH(cs[0], Math.hypot(x - cs[0].cx, z - cs[0].cz)), b = this.craterH(cs[1], Math.hypot(x - cs[1].cx, z - cs[1].cz));
    const wa = smooth(clamp((Math.hypot(x - cs[0].cx, z - cs[0].cz) - cs[0].Rc * 0.8) / (cs[0].Rc * 0.3), 0, 1));
    const wb = smooth(clamp((Math.hypot(x - cs[1].cx, z - cs[1].cz) - cs[1].Rc * 0.8) / (cs[1].Rc * 0.3), 0, 1));
    return Y0 + Math.min(a.bowl, b.bowl) + Math.max(a.lip * wb, b.lip * wa);
  }
  normalAt(x, z) { const e = 0.004; return new V3(this.H(x - e, z) - this.H(x + e, z), 2 * e, this.H(x, z - e) - this.H(x, z + e)).normalize(); }
  // a colour for the regolith by depth: dusty sand on the table, deep rust down in the bowl
  soil(y, x, z) {
    const p = this.pal, c = new THREE.Color(p.sand).lerp(new THREE.Color(p.stone), clamp((Y0 + 0.01 - y) / 0.15, 0, 1));
    const n = Math.sin(x * 37.1 + z * 11.7) * Math.sin(z * 29.3 - x * 7.1);
    return c.multiplyScalar(0.94 + 0.06 * n);
  }

  // a polar mesh round (cx, cz) from r0 out to rOut, then morphing out to the table's edge (if `table`)
  polarMesh(cx, cz, r0, rOut, table, local = false) {
    const NT = 128, rings = [];
    for (let r = r0; r < rOut - 1e-6; r += 0.015) rings.push(r);
    rings.push(rOut);
    const verts = [], idx = [], ringR = [];
    const edge = a => {   // distance from the centre to the table edge along angle a
      const dx = Math.cos(a), dz = Math.sin(a); let t = Infinity;
      if (dx > 1e-6) t = Math.min(t, (TW / 2 - cx) / dx); if (dx < -1e-6) t = Math.min(t, (-TW / 2 - cx) / dx);
      if (dz > 1e-6) t = Math.min(t, (Z0 - cz) / dz); if (dz < -1e-6) t = Math.min(t, (ZB - cz) / dz);
      return t;
    };
    const K = table ? 4 : 0;
    const nr = rings.length + K;
    for (let j = 0; j < nr; j++) for (let i = 0; i < NT; i++) {
      const a = i / NT * Math.PI * 2;
      const r = j < rings.length ? rings[j] : rOut + (edge(a) - rOut) * (j - rings.length + 1) / K;
      const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      verts.push(new V3(local ? x - cx : x, this.H(x, z) - (local ? Y0 : 0), local ? z - cz : z));
    }
    const centre = r0 < 1e-6;
    for (let j = 0; j < nr - 1; j++) for (let i = 0; i < NT; i++) {
      const a = j * NT + i, b = j * NT + (i + 1) % NT, c = a + NT, d = b + NT;
      if (centre && j === 0) { idx.push(a, d, c); continue; }   // the first ring is a point: a fan
      idx.push(a, b, c, b, d, c);
    }
    return { verts, idx };
  }
  rectMesh(step = 0.02) {
    const nx = Math.round(TW / step), nz = Math.round((Z0 - ZB) / step), verts = [], idx = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = -TW / 2 + TW * i / nx, z = Z0 - (Z0 - ZB) * j / nz; verts.push(new V3(x, this.H(x, z), z)); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    return { verts, idx };
  }
  // make sure every triangle faces up (Rapier's one-sided internal-edge fix needs a consistent winding)
  faceUp(verts, idx) {
    for (let t = 0; t < idx.length; t += 3) {
      const a = verts[idx[t]], b = verts[idx[t + 1]], c = verts[idx[t + 2]];
      const n = new V3().crossVectors(b.clone().sub(a), c.clone().sub(a));
      if (n.y < 0) { const s = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = s; }
    }
    return idx;
  }
  geometry(verts, idx, colorAt) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(verts.length * 3), col = new Float32Array(verts.length * 3);
    verts.forEach((v, i) => { pos.set([v.x, v.y, v.z], i * 3); const c = colorAt(v); col.set([c.r, c.g, c.b], i * 3); });
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g.toNonIndexed();
  }
  trimesh(verts, idx, body = null) {
    const flat = new Float32Array(verts.length * 3);
    if (!body) this.root.updateMatrixWorld(true);
    verts.forEach((v, i) => { const w = body ? v : v.clone().applyMatrix4(this.root.matrixWorld); flat.set([w.x, w.y, w.z], i * 3); });
    const M = MATERIALS.stone, ph = this.game.phys;
    const desc = RAPIER.ColliderDesc.trimesh(flat, new Uint32Array(idx), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES)
      .setFriction(FRICTION).setRestitution(0).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min)
      .setCollisionGroups(GROUP_STATIC).setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(2);
    const col = ph.world.createCollider(desc, body || undefined);
    ph.info.set(col.handle, { mat: M, matName: 'stone', owner: this, tag: null, collider: col });
    return col;
  }

  // ---------------------------------------------------------------- building
  build() {
    const k = this.kit, p = this.pal, L = this.layout;
    this.clk = 0; this.phi = 0; this.tok = 0;
    this.qW = this.kit.quatWorld([0, 0, 0]);
    // the pits: crater, angle, radius, points, label, capture radius, whether it rides the turning floor
    this.pits = [];
    L.craters.forEach((c, ci) => {
      this.pits.push({ c, ci, a: 0, r: 0, pts: c.summit, label: c.gold ? 'THE SUMMIT!' : 'summit!', summit: true, gold: !!c.gold });
      for (const [r, n, a0, pts, label, cap] of c.rings) for (let i = 0; i < n; i++) this.pits.push({ c, ci, a: (a0 + i * 360 / n) * D2R, r, pts, label, cap: cap || CAP, spin: !!L.spin && r < L.spin.RS });
    });
    const color = v => this.soil(v.y, v.x, v.z);
    // ---- the surface: one smooth trimesh (or a turning disc plus the rest)
    if (L.spin) {
      const c = L.craters[0], S = L.spin;
      const out = this.polarMesh(c.cx, c.cz, S.RS, 0.98, true);
      this.faceUp(out.verts, out.idx);
      k.parts.push(this.geometry(out.verts, out.idx, color));
      this.trimesh(out.verts, out.idx);
      // the turning floor: a kinematic body at the crater's centre with its own trimesh, the pits painted on it
      const disc = this.polarMesh(c.cx, c.cz, 0, S.RS, false, true);
      this.faceUp(disc.verts, disc.idx);
      const parts = [{ geom: this.geometry(disc.verts, disc.idx, v => this.soil(v.y + Y0, v.x, v.z)), color: 0xffffff, pre: true }];
      for (const pt of this.pits) if (pt.spin || pt.summit) this._pitParts(pt, parts, true);
      // a brass ring marks the edge of the turning floor, with chevrons pointing the way it turns
      parts.push({ geom: new THREE.TorusGeometry(S.RS, 0.006, 5, 64), color: p.gold, pos: [0, this.H(c.cx + S.RS, c.cz) - Y0 + 0.004, 0], rot: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2, rr = S.RS - 0.025, y = this.H(c.cx + rr, c.cz) - Y0 + 0.006;
        parts.push({ geom: new THREE.BoxGeometry(0.03, 0.004, 0.008), color: p.gold, pos: [Math.cos(a) * rr + Math.sin(a) * 0.008, y, Math.sin(a) * rr - Math.cos(a) * 0.008], rot: [0, -a + 0.6, 0] });
        parts.push({ geom: new THREE.BoxGeometry(0.03, 0.004, 0.008), color: p.gold, pos: [Math.cos(a) * rr - Math.sin(a) * 0.008, y, Math.sin(a) * rr + Math.cos(a) * 0.008], rot: [0, -a - 0.6, 0] });
      }
      this.floor = k.thing(this._merge(parts), this.game.material(0, 'vertex'), [c.cx, Y0, c.cz], [], { kind: 'kinematic', mat: 'stone' });
      this.floorCol = this.trimesh(disc.verts, disc.idx, this.floor.body);
    } else {
      const m = L.craters.length === 1 ? this.polarMesh(L.craters[0].cx, L.craters[0].cz, 0, 0.98, true) : this.rectMesh(0.02);
      this.faceUp(m.verts, m.idx);
      k.parts.push(this.geometry(m.verts, m.idx, color));
      this.trimesh(m.verts, m.idx);
    }
    // ---- the pits that don't turn: dark holes with brass rims; the summit pit glows gold
    const statics = [];
    for (const pt of this.pits) if (!pt.spin && !(L.spin && pt.summit)) this._pitParts(pt, statics, false);
    for (const q of statics) { const g = q.geom; g.applyMatrix4(new THREE.Matrix4().compose(new V3(...q.pos), q.rot instanceof Q ? q.rot : new Q().setFromEuler(new THREE.Euler(...q.rot)), new V3(1, 1, 1))); this._paint(g, q.color, q.glow); (q.glow ? k.glow : k.parts).push(g); }
    // little gold flags on the summits
    for (const c of L.craters) {
      if (L.spin) continue;
      const y = this.H(c.cx, c.cz);
      k.cyl(0.003, 0.003, 0.14, [c.cx + 0.05, y + 0.07, c.cz - 0.03], p.metal, { seg: 4, ground: false });
      k.box(0.05, 0.03, 0.002, [c.cx + 0.075, y + 0.125, c.cz - 0.03], c.gold ? p.gold : p.teal, { ground: false });
    }
    this._table();

    this.onStep(dt => this.step(dt));
  }

  _merge(parts) {
    const pre = parts.filter(q => q.pre).map(q => q.geom), rest = parts.filter(q => !q.pre);
    const g = rest.length ? merged(rest) : null;
    const gs = [...pre, ...(g ? [g] : [])].map(x => { x.deleteAttribute?.('uv'); return x.index ? x.toNonIndexed() : x; });
    for (const x of gs) if (!x.attributes.normal) x.computeVertexNormals();
    return gs.length === 1 ? gs[0] : mergeTwo(gs);
  }
  _paint(g, color, glow) {
    g.deleteAttribute('uv');
    const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  // where a pit's centre is now (booth-local), its surface point and normal
  pitPos(pt, phi = this.phi) {
    const a = pt.a + (pt.spin ? phi : 0);
    const x = pt.c.cx + Math.cos(a) * pt.r, z = pt.c.cz + Math.sin(a) * pt.r;
    return new V3(x, this.H(x, z), z);
  }
  // a pit drawn as a dark hole with a brass rim, lying on the surface (local: relative to the turning floor's centre)
  _pitParts(pt, out, local) {
    const p = this.pal, x = pt.c.cx + Math.cos(pt.a) * pt.r, z = pt.c.cz + Math.sin(pt.a) * pt.r, y = this.H(x, z);
    const n = this.normalAt(x, z), q = new Q().setFromUnitVectors(new V3(0, 1, 0), n);
    const at = off => { const v = new V3(x, y, z).addScaledVector(n, off); if (local) { v.x -= pt.c.cx; v.y -= Y0; v.z -= pt.c.cz; } return v.toArray(); };
    const rr = pt.summit ? 0.03 : 0.036;
    out.push({ geom: new THREE.CylinderGeometry(rr, rr, 0.002, 18), color: p.dark, pos: at(0.0015), rot: q });
    const qt = q.clone().multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2));
    out.push({ geom: new THREE.TorusGeometry(rr + 0.004, pt.summit ? 0.006 : 0.004, 5, 20), color: pt.gold ? p.gold : pt.summit ? p.teal : p.metal, pos: at(0.003), rot: qt, glow: pt.gold });
  }

  // the Art Deco display table round the crater: a terracotta plinth with gold chevrons, a brass rail, a ball rack
  _table() {
    const k = this.kit, p = this.pal, W = TW, Dz = Z0 - ZB, zc = (Z0 + ZB) / 2;
    k.box(W + 0.1, Y0 - 0.06, Dz + 0.1, [0, (Y0 - 0.06) / 2, zc], p.cloth1, { shade: 0.15 });
    for (let i = 0; i < 11; i++) {
      const x = -W / 2 + 0.15 + i * (W - 0.3) / 10;
      for (const s of [-1, 1]) k.box(0.1, 0.022, 0.01, [x + s * 0.035, 0.45, Z0 + 0.056], p.gold, { rot: [0, 0, s * 0.7] });
    }
    k.box(W + 0.12, 0.04, 0.01, [0, 0.62, Z0 + 0.056], p.teal, {});
    k.box(W + 0.12, 0.04, 0.01, [0, 0.28, Z0 + 0.056], p.teal, {});
    k.box(W + 0.16, 0.08, Dz + 0.16, [0, 0.04, zc], p.trim, {});
    // a brass rail round the back and sides (balls stop against it); the front stays open for rolling, with a low lip
    for (const s of [-1, 1]) {
      k.box(0.04, 0.06, Dz, [s * (W / 2 + 0.02), Y0 + 0.03, zc], p.gold, { collide: true, mat: 'wood' });
      k.colBox(0.04, 0.3, Dz, [s * (W / 2 + 0.02), Y0 + 0.15, zc], null, 'wood');
    }
    k.box(W + 0.08, 0.06, 0.04, [0, Y0 + 0.03, ZB - 0.02], p.gold, { collide: true, mat: 'wood' });
    k.colBox(W + 0.08, 0.3, 0.04, [0, Y0 + 0.15, ZB - 0.02], null, 'wood');
    k.box(W, 0.012, 0.02, [0, Y0 + 0.006, Z0 - 0.01], p.gold, { collide: true, mat: 'wood' });
    // the ball rack on the left side of the table: scored balls come back here
    const r0 = this.rack(0), r1 = this.rack(this.info.items - 1);
    k.box(0.1, 0.02, Math.abs(r1.z - r0.z) + 0.12, [r0.x, r0.y - R - 0.01, (r0.z + r1.z) / 2], p.gold, {});
    k.cyl(0.02, 0.025, r0.y - R - 0.02, [r0.x, (r0.y - R - 0.02) / 2, (r0.z + r1.z) / 2], p.post, { seg: 8 });
    // a sunburst sign at the back: the crater's name plate with rays
    k.box(1.2, 0.3, 0.04, [0, Y0 + 0.55, ZB - 0.1], p.trim, {});
    for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.3; k.box(0.025, 0.36, 0.01, [Math.sin(a) * 0.32, Y0 + 0.72 + Math.cos(a) * 0.18, ZB - 0.07], i % 2 ? p.gold : p.teal, { rot: [0, 0, -a] }); }
    k.cyl(0.05, 0.05, 0.5, [0, Y0 + 0.25, ZB - 0.12], p.post, { seg: 10 });
    // Phobos and Deimos on brass stalks over the back corners
    k.sphere(0.07, [-0.95, Y0 + 0.75, ZB - 0.05], p.stone, { seg: 10, scale: [1.2, 0.9, 1] });
    k.sphere(0.045, [0.95, Y0 + 0.65, ZB - 0.05], p.sand, { seg: 10 });
    for (const [x, h] of [[-0.95, 0.68], [0.95, 0.6]]) k.cyl(0.006, 0.006, h, [x, Y0 + h / 2, ZB - 0.05], p.gold, { seg: 5 });
    this._decor();
  }
  // ---- round six (all visual, no colliders): stepped feet and gold corner caps on the table, beacons on the brass rail,
  // an observatory gate with a sunburst behind the table, stepped towers with teal glass and the red canyon behind the
  // back wall, so you look over the model crater into the real one
  _decor() {
    const k = this.kit, p = this.pal, W = TW, Dz = Z0 - ZB, zc = (Z0 + ZB) / 2;
    for (const sx of [-1, 1]) for (const z of [Z0 + 0.03, ZB - 0.03]) {
      for (let j = 0; j < 3; j++) k.box(0.16 - j * 0.04, 0.05, 0.16 - j * 0.04, [sx * (W / 2 + 0.02), 0.105 + j * 0.05, z], j % 2 ? p.gold : p.trim, {});
      k.box(0.07, Y0 - 0.32, 0.07, [sx * (W / 2 + 0.03), (Y0 + 0.2) / 2 + 0.04, z], p.white, { shade: 0.1 });
      k.box(0.09, 0.03, 0.09, [sx * (W / 2 + 0.03), Y0 - 0.075, z], p.gold, {});
    }
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) {
      const z = ZB + 0.25 + i * (Dz - 0.5) / 3;
      k.cyl(0.012, 0.016, 0.05, [sx * (W / 2 + 0.02), Y0 + 0.085, z], p.gold, { seg: 8 });
      k.sphere(0.016, [sx * (W / 2 + 0.02), Y0 + 0.12, z], i % 2 ? p.bulb : p.accent, { glow: true, seg: 8 });
    }
    for (let i = 0; i < 6; i++) { const x = -W / 2 + 0.25 + i * (W - 0.5) / 5; k.cyl(0.012, 0.016, 0.05, [x, Y0 + 0.085, ZB - 0.02], p.gold, { seg: 8 }); k.sphere(0.016, [x, Y0 + 0.12, ZB - 0.02], i % 2 ? p.accent : p.bulb, { glow: true, seg: 8 }); }
    D.gate(k, p, { hx: 1.4, z: ZB - 0.45, h: 2.25, r: 0.5 });
    for (const s of [-1, 1]) D.sconce(k, p, [s * 1.4, 1.45, ZB - 0.37]);
    for (const [x, z, h, sd] of [[-1.25, -3.3, 2.0, 1], [1.3, -3.35, 1.7, 2], [-0.45, -3.55, 1.55, 3], [0.55, -3.6, 1.35, 4]]) D.stepTower(k, p, [x, z], h, 0.34, sd);
    D.canyonWall(k, p, { x0: -1.85, x1: 1.85, z: -3.75, h: 2.9, seed: 6 });
    D.dunes(k, p, [[-1.0, -3.45, 0.4], [0.9, -3.5, 0.45]]);
  }
  rack(i) { return new V3(-TW / 2 - 0.14, Y0 - 0.02, -0.05 - i * (2 * R + 0.012)); }

  // ---------------------------------------------------------------- physics each step
  spinRate(t) { const S = this.layout.spin; if (!S) return 0; const u = t % (S.on + S.off); return u < S.on ? S.w * smooth(clamp(u / 0.4, 0, 1)) * smooth(clamp((S.on - u) / 0.4, 0, 1)) : 0; }
  step(dt) {
    this.clk += dt;
    if (this.floor) {
      this.phi += this.spinRate(this.clk) * dt;
      const q = this.qW.clone().multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), -this.phi));
      this.floor.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
    if (this.state !== 'play' && this.state !== 'wrap') return;
    for (const it of this.items) {
      const b = it.body;
      if (it.sink || b.bodyType() !== 0) continue;
      b.wakeUp();
      // Mars gravity: lift of 0.62 of its weight
      b.applyImpulse({ x: 0, y: b.mass() * G * LIFT * dt, z: 0 }, true);
      if (it.state !== 'flying') continue;
      const l = this.kit.toLocal(it.position), sy = this.H(l.x, l.z);
      if (l.y - sy > R * 1.35 + 0.01) continue;   // in the air
      // the regolith's rolling drag: a steady slowing, on the roll and the spin together
      const v = b.linvel(), w = b.angvel(), sp = Math.hypot(v.x, v.y, v.z);
      if (sp > 1e-4) {
        // (a ball still wandering round the bowl after a few seconds drags a little more, so turns don't drag on)
        const k = Math.max(0, sp - ROLL * (1 + Math.max(0, this.game.input.time - it.thrownAt - 4) * 0.6) * dt) / sp;
        b.setLinvel({ x: v.x * k, y: v.y * k, z: v.z * k }, true);
        b.setAngvel({ x: w.x * k, y: w.y * k, z: w.z * k }, true);
      }
      if (it.counted && it.cr === undefined) this.catchCheck(it, l, sp);
    }
  }
  // does a pit catch it? (it passes over the hole slowly enough)
  catchCheck(it, l, sp) {
    for (const pt of this.pits) {
      const c = this.pitPos(pt);
      const d = Math.hypot(l.x - c.x, l.z - c.z);
      if (d < (pt.summit ? CAP0 : pt.cap) && sp < (pt.summit ? pt.c.vcap ?? V_CAP0 : V_CAP)) { this.score(it, pt.pts, pt.label, pt); return; }
    }
  }

  // ---------------------------------------------------------------- items and scoring
  makeItem(i) {
    const gold = i === this.info.items - 1;
    const it = this.ball(R, MASS, gold ? this.pal.gold : this.pal.metal, { mat: 'metal', look: 'metal', linDamp: 0, angDamp: 0, noSkin: true });
    it.gold = gold;
    for (const c of it.body.userData.cols) { c.setRestitution(0.05); c.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min); c.setFriction(FRICTION); }
    it.settleTime = 0.6;
    return it;
  }
  setup() {
    this.tok++;
    this.parked = 0; this.byPit = 0; this.clk = 0; this.phi = 0;
    if (this.floor) { const q = this.qW; this.floor.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); this.floor.obj.quaternion.copy(q); }
    for (const it of this.items) { it.cr = undefined; it.sink = null; it.body.setLinearDamping(0); it.body.setAngularDamping(0); }
    this.detail = '';
  }
  // the ball leaves the hand already rolling (a controller can't feel that), so it gets the topspin of a real roll
  onThrow(it) {
    const v = it.body.linvel(), up = new V3(0, 1, 0), vel = new V3(v.x, v.y, v.z);
    const w = new V3().crossVectors(up, vel.addScaledVector(up, -vel.dot(up))).multiplyScalar(1 / R);
    it.body.setAngvel({ x: w.x, y: w.y, z: w.z }, true);
  }

  score(it, val, label, pt = null) {
    it.cr = val;
    const at = it.position.clone(), pos = at.clone().add(new V3(0, 0.2, 0));
    it.body.setBodyType(2, true);
    it._groups(GROUP_HELD);
    it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); it.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    const l = this.kit.toLocal(at);
    it.sink = { t: 0, from: l, down: pt ? this.normalAt(l.x, l.z).negate() : new V3(0, -1, 0), slot: this.parked++, hole: !!pt };
    const ace = pt?.gold && it.gold;
    if (val > 0) {
      if (pt) this.byPit++;
      this.award(val, ace ? 'GOLD SUMMIT!' : label, pos);
      this.game.audio?.play(pt?.summit ? 'bell' : pt ? 'ding' : 'thunk', { pos: at, strength: 0.4 + val / 50 });
      if (pt) this.game.fx?.burst?.(pt.summit ? 'confetti' : 'dust', at, pt.summit ? this.pal.gold : this.pal.sand);
      for (const h of this.game.input.hands) h.pulse(pt?.summit ? 0.7 : 0.3, pt?.summit ? 90 : 40);
      if (ace) this.makeAce(pos);
      else if (pt?.gold) this.game.fx?.say?.('The summit! Now do it with the gold ball', pos);
    } else {
      this.game.audio?.play('nope', { pos: at });
      this.game.fx?.say?.(['Roll it a touch harder', 'Easy: it rolls long on Mars', 'Into the crater!'][it.sink.slot % 3], pos);
    }
    this.detail = `${this.byPit} in the pits`;
  }
  // the ball drops out of sight into its pit, then comes back on the rack beside the table
  sinkStep(it, dt) {
    const sk = it.sink;
    sk.t += dt;
    if (sk.t < 0.25 && sk.hole) {
      const p = this.kit.toWorld(sk.from.clone().addScaledVector(sk.down, sk.t / 0.25 * R * 2.2));
      it.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
      return;
    }
    const p = this.kit.toWorld(this.rack(sk.slot));
    it.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
    it.obj.position.copy(p);
    it.sink = null;
  }
  tick(dt) { for (const it of this.items) if (it.sink) this.sinkStep(it, dt); }

  // a ball that came to rest without dropping into a pit: in the crater 3, out of it 0
  afterThrow(item) {
    if (item.cr !== undefined) return;
    const l = this.kit.toLocal(item.position);
    const inside = this.layout.craters.some(c => Math.hypot(l.x - c.cx, l.z - c.cz) < c.Rc) && l.y < Y0 + 0.02;
    this.score(item, inside ? REST_PTS : 0, inside ? 'in the crater' : '', null);
  }
  busy() { return this.items.some(i => i.sink); }

  aimTargets() { return this.layout.craters.map(c => this.kit.toWorld([c.cx, this.H(c.cx, c.cz) + R, c.cz])); }

  // ---------------------------------------------------------------- bots
  // A person lines up behind the crater they want, crouches, and rolls it underhand along the table. Everyone goes for
  // the summit; on Twin Craters kids take the near crater and good players the far gold one.
  async bot(d, skill, rnd) {
    const tok = this.tok, side = this.side === -1 ? 'left' : 'right', cs = this.layout.craters;
    // a first roll goes in with an Earth arm (too hard for Mars); each roll after that corrects some of it, more for
    // practised players than for kids
    let bias = CraterRoll.EARTH;
    const learn = 0.25 + 0.7 * skill;
    while (this.state === 'play' && this.left > 0 && tok === this.tok) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const ci = cs.length === 1 ? 0 : (it.gold && skill > 0.4) || rnd() < skill * 0.8 ? 1 : 0;
      const c = cs[ci], V = CraterRoll.V[this.variant][ci];
      const zr = Math.min(this.line - 0.45, 0.06);
      await d.grab(side, it, this.kit.toWorld([c.cx, Y0 + 0.2, zr + 0.1]));
      await d.move(side, this.kit.toWorld([c.cx, Y0 + R + 0.035, zr]), 0.25);
      if (this.layout.spin && skill > 0.8) {
        const S = this.layout.spin, cyc = S.on + S.off, want = CraterRoll.SPIN_REL;
        let t = 0;
        while (tok === this.tok && Math.abs(((this.clk - want) % cyc + cyc) % cyc - cyc / 2) < cyc / 2 - 0.25 * (1.6 - skill) && t < cyc) { await d.wait(side, 0.05); t += 0.05; }
      }
      if (tok !== this.tok) return;
      // weight is the hard part: everyone's pace wobbles a little more than their aim (a low underhand swing)
      const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
      const v = this.kit.toWorld([0, -0.12, -V]).sub(this.kit.toWorld([0, 0, 0])).multiplyScalar(1 + bias + g() * CraterRoll.WOBBLE);
      bias *= 1 - learn;
      await d.throwVel(side, botNoise(v, skill, rnd), { dur: 0.3, late: 0.012 });
      await d.move(side, this.kit.toWorld([0.25 * (this.side || 1), 1.0, this.line]), 0.2);
      let t = 0;
      while (this.state === 'play' && tok === this.tok && this.items.some(i => i.state === 'flying' && i.cr === undefined) && t < 14) { await d.wait(side, 0.1); t += 0.1; }
    }
  }
}
// release speeds (m/s) that creep over each summit (tuned with tests/sim.mjs), per layout and crater
CraterRoll.V = [[0.73], [0.75, 0.845], [0.735]];
CraterRoll.WOBBLE = 0.02;
CraterRoll.EARTH = 0.1;
CraterRoll.SPIN_REL = 1.0;   // Spinning Floor: when in the floor's 5 s cycle to let go, so the ball climbs the peak while it is still

function mergeTwo(gs) {
  // merge non-indexed geometries with position, normal and color
  let n = 0; for (const g of gs) n += g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const arr = new Float32Array(n * 3); let o = 0;
    for (const g of gs) { const a = g.attributes[name]; if (a) arr.set(a.array, o); o += g.attributes.position.count * 3; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  }
  return out;
}

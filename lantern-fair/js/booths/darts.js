// DECO DARTS: three real darts at an Art Deco sunburst dartboard on Mars. The board is a gold bull in a teal ring, a
// sunburst of gold and cream rays round it, then a teal band and a cream rim, framed in chrome.
// Throw overhand from beside your head, like a real dart: a short, smooth push with the wrist, not a hurl.
// Flight: Mars gravity is real here (3.71 m/s2: every loose dart gets a lift of 0.62 of its weight each physics step),
// so a dart flies a long flat arc and you aim only a hand's width above the bull, not a whole forearm. The flights turn
// the nose into the airflow (a weathervane) and the tip sticks where it meets the board square enough (a glancing or
// slow dart bounces off). Mars air is thin: no drag.
// Real-life trick (any pub dartboard): the same stance, the same elbow, the same release every time; aim with the
// elbow still and let only the forearm move. On Mars the trick is to unlearn the Earth lob: a soft, flat throw.
// Points per dart, by where its tip sticks: gold bull 33, teal ring 10, sunburst 7 (on a gold ray 10), outer band 4,
// rim 2, the wall 0. Two Boards: the near board pays 0.85 of that, the far board full.
// ACE: three darts in the gold bull (Two Boards: the far board's bull).
// Layouts: 0 Classic Board; 1 Revolving Board (a two-faced board turns slowly on a chrome pillar, one turn in 13 s: throw
// so the dart arrives while a face looks at you; both faces score); 2 Two Boards (a small near board low on the left,
// the big board high and far on the right).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { GROUP_HELD } from '../core/phys.js';
import { Booth } from './base.js';
import { velForTime } from '../core/throw.js';

const G_MARS = 3.71, LIFT = 1 - G_MARS / 9.81;
const T = 0.045;                                    // board thickness
const TIP = 0.078;                                  // tip distance in front of the dart's origin (local -Z)
const STICK_MIN = 2.0, SQUARE = 0.45;               // slower than this, or meeting the face flatter than this, bounces
// ring edges as fractions of the board radius, and points: bull, teal ring, sunburst (gold ray), outer band, rim
const RINGS = [[0.135, 33], [0.25, 10], [0.5, 7], [0.74, 4], [1.0, 2]];
const RAY_PTS = 10, RAYS = 12;
const FLIGHT = 0.42;                                // how long a scripted dart takes (s)
const BIAS = 0.018;                                 // the scripted release runs a touch fast, so their darts land this much high
const aimRel = (game, h, out = new Q()) => game.input.mode === 'xr' && h?.connected ? out.copy(h.quat).invert().multiply(h.aimQuat).normalize() : out.identity();
const LAYOUTS = [
  { name: 'Classic Board', boards: [{ x: 0, y: 1.55, z: -2.45, R: 0.3, k: 1, gold: true }], back: -2.95 },
  { name: 'Revolving Board', boards: [{ x: 0, y: 1.55, z: -2.55, R: 0.3, k: 1, gold: true, spin: 2 * Math.PI / 13, faces: 2 }], back: -3.15 },
  { name: 'Two Boards', boards: [{ x: -0.45, y: 1.32, z: -1.95, R: 0.25, k: 0.85 }, { x: 0.42, y: 1.72, z: -3.35, R: 0.3, k: 1, gold: true, bull: 0.16 }], back: -3.75 },
];
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);

export default class DecoDarts extends Booth {
  static info = {
    id: 'darts', name: 'Deco Darts', icon: 'dart',
    how: 'Throw soft and flat: Mars gravity is low. Bull is 33.', ace: 'Three darts in the gold bull',
    items: 3, shell: { w: 2.8, d: 4.0 },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.boards = L.boards.map((b, i) => ({ ...b, i, ang: 0, rings: RINGS.map(([f, pts], j) => [b.R * (j === 0 && b.bull ? b.bull : f), pts]) }));
    // the wall behind: a stepped Deco panel in cream and teal that catches misses
    const BW = 2.6, y0 = 0.6, y1 = 2.5;
    this.back = { z: L.back, w: BW, y0, y1 };
    k.box(BW, y1 - y0, 0.06, [0, (y0 + y1) / 2, L.back - 0.03], p.cream, { collide: true, mat: 'board' });
    for (let i = 0; i < 4; i++) k.box(BW - i * 0.4, 0.05, 0.03, [0, y1 - 0.03 - i * 0.06, L.back + 0.01], i % 2 ? p.gold : p.trim, {});
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) k.box(0.16 - j * 0.04, y1 + 0.1 + j * 0.12, 0.1, [s * (BW / 2 - 0.08), (y1 + 0.1 + j * 0.12) / 2, L.back - 0.02], j % 2 ? p.gold : p.white, { shade: 0.1 });
      for (let j = 0; j < 4; j++) k.box(0.18, 0.025, 0.012, [s * (BW / 2 - 0.4), 0.9 + j * 0.09, L.back + 0.005], p.gold, { rot: [0, 0, s * 0.55] });
    }
    // a gold sunburst fan painted on the wall above the boards
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (i + 0.5) / 11, len = i % 2 ? 0.3 : 0.42;
      k.box(0.025, len, 0.01, [Math.cos(a) * (0.1 + len / 2), y1 - 0.25 + Math.sin(a) * (0.1 + len / 2) - 0.2, L.back + 0.006], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
    }
    for (const B of this.boards) this._board(B);
    this.deco();
    this.darts = []; this.t0 = 0;
    this.onStep(dt => this.flight(dt));
  }

  // ---- round six: a canyon beyond the wall, a sunburst gate, a chrome rim of rays round each still board, counter chevrons
  deco() {
    const k = this.kit, p = this.pal, L = this.L, S = this.info.shell, BW = this.back.w, y1 = this.back.y1;
    decoCanyon(k, p, { x0: -2.0, x1: 2.0, z: -S.d - 0.3, h: 3.2, seed: 5 + this.variant, towers: [[-1.1, 4.3]] });
    decoGate(k, p, { w: S.w + 0.06, z: -1.3, h: 2.35, rays: 15 });
    decoChevrons(k, p, -1.25, 1.25, 0.8, -0.445, 0.5);
    // the wall's crown: a stepped parapet in trim and gold with a teal glass lamp in the middle
    for (let j = 0; j < 3; j++) k.box(BW * (0.7 - j * 0.2), 0.09, 0.08, [0, y1 + 0.045 + j * 0.09, L.back - 0.03], j % 2 ? p.gold : p.trim, {});
    k.cyl(0.05, 0.05, 0.06, [0, y1 + 0.33, L.back - 0.03], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 16, glow: true });
    for (const s of [-1, 1]) {
      k.cyl(0.006, 0.012, 0.1, [s * (BW / 2 - 0.08), y1 + 0.39, L.back - 0.02], p.gold, { seg: 6 });
      k.sphere(0.028, [s * (BW / 2 - 0.08), y1 + 0.46, L.back - 0.02], p.bulb2, { glow: true, seg: 8 });
    }
    for (const B of this.boards) {
      if (B.spin) {
        // the turning board's pillar: a stepped chrome collar and a glowing teal ring at its foot
        for (let j = 0; j < 3; j++) k.cyl(0.075 - j * 0.015, 0.075 - j * 0.015, 0.04, [B.x, 0.33 + j * 0.04, B.z], j % 2 ? p.gold : p.white, { seg: 16 });
        k.torus(0.2, 0.008, [B.x, 0.215, B.z], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 4, glow: true });
        continue;
      }
      // a chrome sunburst halo behind the board's rim (behind the face, so a dart never meets it)
      const zb = B.z - T / 2 - 0.012, R0 = B.R + 0.03;
      for (let i = 0; i < 24; i++) {
        const a = i / 24 * Math.PI * 2, len = (i % 2 ? 0.05 : 0.09) * decoJit(i, 0.1);
        k.box(0.018, len, 0.008, [B.x + Math.cos(a) * (R0 + len / 2), B.y + Math.sin(a) * (R0 + len / 2), zb], i % 2 ? p.white : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
      }
      k.torus(B.R + 0.03, 0.006, [B.x, B.y, zb + 0.004], p.gold, { seg: 40, tseg: 4, ground: false });
    }
  }

  // one board: a painted disc (static, or a turning Thing on a pillar) in a chrome rim, on a stand
  _board(B) {
    const k = this.kit, p = this.pal;
    const face = (zs) => {
      const parts = [];
      const disc = (r0, r1, c, z) => ({ geom: new THREE.RingGeometry(r0, r1, 48), color: c, pos: [0, 0, z], rot: zs < 0 ? [0, Math.PI, 0] : [0, 0, 0] });
      const cols = [p.gold, p.trim, p.cream, p.teal, p.cream];
      let r0 = 0;
      B.rings.forEach(([r], j) => { parts.push(disc(r0, r, cols[j], zs * (T / 2 + 0.001))); r0 = r; });
      // the sunburst rays: gold wedges inside the cream band
      const [ra, rb] = [B.rings[1][0], B.rings[2][0]];
      for (let i = 0; i < RAYS; i += 2) {
        const g = new THREE.RingGeometry(ra, rb, 6, 1, (i / RAYS) * Math.PI * 2, Math.PI * 2 / RAYS);
        parts.push({ geom: g, color: p.yellow, pos: [0, 0, zs * (T / 2 + 0.002)], rot: zs < 0 ? [0, Math.PI, 0] : [0, 0, 0] });
      }
      for (const r of [B.rings[0][0], B.rings[1][0], B.rings[3][0]]) parts.push({ geom: new THREE.TorusGeometry(r, 0.003, 4, 48), color: p.metal, pos: [0, 0, zs * (T / 2 + 0.002)] });
      return parts;
    };
    const parts = [
      { geom: new THREE.CylinderGeometry(B.R + 0.02, B.R + 0.02, T, 48), color: p.dark, rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(B.R + 0.02, 0.018, 8, 48), color: p.white },
      ...face(1), ...(B.faces === 2 ? face(-1) : []),
    ];
    // a stepped Deco stand: chrome pillar on a gold-banded plinth
    k.box(0.36, 0.12, 0.36, [B.x, 0.17, B.z], p.trim, { collide: true, mat: 'wood' });
    k.box(0.28, 0.08, 0.28, [B.x, 0.27, B.z], p.gold, {});
    k.cyl(0.04, 0.05, B.y - 0.3, [B.x, (B.y + 0.3) / 2, B.z - (B.spin ? 0 : 0.05)], p.white, { seg: 12, collide: true, mat: 'metal' });
    const geo = merged(parts);
    if (B.spin) {
      B.thing = k.thing(geo, this.game.material(0, 'vertex'), [B.x, B.y, B.z], [{ type: 'cyl', r: B.R + 0.02, hh: T / 2, quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }], { kind: 'kinematic', mat: 'board' });
    } else {
      geo.translate(B.x, B.y, B.z);
      const m = new THREE.Mesh(geo, this.game.material(0, 'vertex'));
      this.root.add(m);
      k.colCyl(B.R + 0.02, T, [B.x, B.y, B.z], [Math.PI / 2, 0, 0], 'board');
    }
    if (B.gold) k.sphere(0.02, [B.x, B.y + B.R + 0.07, B.z + (B.spin ? 0 : 0.01)], p.gold, { glow: true, seg: 10 });
  }
  // the board's pose: centre (booth-local) and turn
  boardQ(B, ang = B.ang) { return new Q().setFromAxisAngle(new V3(0, 1, 0), ang); }
  spinAt(B, time) { return B.spin ? B.spin * (time - this.t0) : 0; }

  makeItem(i) {
    const p = this.pal, fl = [p.teal, p.red, p.gold][i % 3];
    const cyl = (r0, r1, h, s = 10) => new THREE.CylinderGeometry(r0, r1, h, s);
    const geo = merged([
      { geom: new THREE.ConeGeometry(0.0032, 0.024, 10), color: p.metal, pos: [0, 0, -0.066], rot: [-Math.PI / 2, 0, 0] },
      { geom: cyl(0.0068, 0.006, 0.06), color: p.white, pos: [0, 0, -0.026], rot: [Math.PI / 2, 0, 0] },
      { geom: cyl(0.0071, 0.0071, 0.008), color: p.gold, pos: [0, 0, -0.04], rot: [Math.PI / 2, 0, 0] },
      { geom: cyl(0.0045, 0.0068, 0.012), color: p.dark, pos: [0, 0, 0.01], rot: [Math.PI / 2, 0, 0] },
      { geom: cyl(0.0026, 0.0026, 0.05), color: p.dark, pos: [0, 0, 0.038], rot: [Math.PI / 2, 0, 0] },
      // stepped Deco flights
      { geom: new THREE.BoxGeometry(0.044, 0.0016, 0.042), color: fl, pos: [0, 0, 0.058] },
      { geom: new THREE.BoxGeometry(0.0016, 0.044, 0.042), color: fl, pos: [0, 0, 0.058] },
      { geom: new THREE.BoxGeometry(0.03, 0.0018, 0.01), color: p.gold, pos: [0, 0, 0.074] },
    ]);
    const shapes = [{ type: 'capsule', r: 0.008, hh: 0.055, pos: new V3(0, 0, 0.002), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }];
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], shapes, { mat: 'metal', mass: 0.022, ccd: true, linDamp: 0, angDamp: 0.5 });
    const it = this.item(t, { kind: 'dart', holdOffset: new V3(0, -0.012, -0.06), holdRot: [0, 0, 0], radius: 0.02 });
    it.stuck = false; it.ride = null;
    this.darts.push(it);
    return it;
  }
  slotPos(i, n) { const a = (i / Math.max(1, n)) * Math.PI * 2 + 0.4; return this.tray.localToWorld(new V3(Math.cos(a) * 0.04, 1.08, Math.sin(a) * 0.04)); }
  restQuat() { return this.kit.quatWorld([-Math.PI / 2 + 0.12, 0, 0]); }
  _buildTray() {
    const g = super._buildTray(), k = new Kit(this.game, g, this);
    k.cyl(0.065, 0.05, 0.09, [0, 1.015, 0], this.pal.trim, { seg: 14 });
    k.cyl(0.07, 0.07, 0.012, [0, 1.06, 0], this.pal.gold, { seg: 14 });
    k.commit();
    return g;
  }

  setup() {
    for (const d of this.darts) { d.stuck = false; d.ride = null; }
    this.bulls = 0; this.hits = []; this.t0 = this.game.phys.time;
    for (const B of this.boards) B.ang = 0;
    this._pose();
  }
  _pose() {
    for (const B of this.boards) if (B.thing) {
      const p = this.kit.toWorld([B.x, B.y, B.z]), q = this.kit.quatWorld([0, B.ang, 0]);
      B.thing.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
      B.thing.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
  }

  // ------------------------------------------------------------------ flight and sticking (120 Hz)
  flight(dt) {
    for (const B of this.boards) if (B.spin) B.ang = this.spinAt(B, this.game.phys.time + dt);
    this._pose();
    for (const d of this.darts) {
      if (d.state !== 'flying' || d.stuck) continue;
      const b = d.body;
      b.applyImpulse({ x: 0, y: b.mass() * 9.81 * LIFT * dt, z: 0 }, true);   // Mars gravity
      const lv = b.linvel(), v = new V3(lv.x, lv.y, lv.z), V = v.length();
      if (!Number.isFinite(V)) continue;
      const r = b.rotation(), q = new Q(r.x, r.y, r.z, r.w);
      let f = new V3(0, 0, -1).applyQuaternion(q);
      if (V > 0.6) {
        const vd = v.clone().divideScalar(V), ang = f.angleTo(vd);
        if (ang > 1e-4) {
          const turn = Math.min(1, (2.6 * V * dt) / ang);
          q.premultiply(new Q().slerp(new Q().setFromUnitVectors(f, vd), turn)).normalize();
          b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
          f = new V3(0, 0, -1).applyQuaternion(q);
          const w = b.angvel(), roll = w.x * f.x + w.y * f.y + w.z * f.z;
          b.setAngvel({ x: f.x * roll, y: f.y * roll, z: f.z * roll }, true);
        }
      }
      const c = b.translation(), tip0 = new V3(c.x, c.y, c.z).addScaledVector(f, TIP), tip1 = tip0.clone().addScaledVector(v, dt);
      const hit = this.findHit(tip0, tip1);
      if (!hit) continue;
      const nose = hit.n ? -f.dot(hit.n) : 1;
      if (V < STICK_MIN || nose < SQUARE) continue;              // too slow or too sideways: it bounces off
      const atW = tip0.clone().lerp(tip1, hit.s), pos = atW.clone().addScaledVector(f, 0.016 - TIP);
      b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      b.setBodyType(2, true);
      b.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
      d.stuck = true;
      d._groups(GROUP_HELD);
      if (hit.B?.spin) {
        const bq = this.kit.quatWorld([0, hit.B.ang, 0]), inv = bq.clone().invert(), cw = this.kit.toWorld([hit.B.x, hit.B.y, hit.B.z]);
        d.ride = { B: hit.B, p: pos.clone().sub(cw).applyQuaternion(inv), q: inv.multiply(q) };
      }
      this.game.audio?.play('thunk', { pos: atW, strength: clamp(V / 10, 0.3, 1) });
      for (const h of this.game.input.hands) h.pulse(0.15, 15);
      this.score(d, hit, atW);
    }
  }
  // where the tip's path from a to b (world) meets a board face or the wall; s = fraction along the path
  findHit(a, b) {
    const la = this.kit.toLocal(a), lb = this.kit.toLocal(b);
    let best = null;
    for (const B of this.boards) {
      const inv = this.boardQ(B).invert(), c = new V3(B.x, B.y, B.z);
      const pa = la.clone().sub(c).applyQuaternion(inv), pb = lb.clone().sub(c).applyQuaternion(inv);
      for (const zs of B.faces === 2 ? [1, -1] : [1]) {
        const z = zs * T / 2, da = (pa.z - z) * zs, db = (pb.z - z) * zs;
        if (da < -0.002 || db > 0.006 || da - db < 1e-6) continue;
        const s = clamp(da / (da - db), 0, 1), at = pa.clone().lerp(pb, s), r = Math.hypot(at.x, at.y);
        if (r > B.R + 0.02) continue;
        if (!best || s < best.s) best = { s, B, r, ang: Math.atan2(at.y, at.x), n: new V3(0, 0, zs).applyQuaternion(this.boardQ(B)).applyQuaternion(this.kit.quatWorld([0, 0, 0])) };
      }
    }
    if (best) return best;
    const W = this.back;
    if (la.z >= W.z - 0.002 && lb.z <= W.z + 0.006 && la.z - lb.z > 1e-6) {
      const s = clamp((la.z - W.z) / (la.z - lb.z), 0, 1), at = la.clone().lerp(lb, s);
      if (Math.abs(at.x) < W.w / 2 && at.y > W.y0 && at.y < W.y1) return { s, B: null, n: null };
    }
    return null;
  }
  // points for where a dart stuck
  ringOf(B, r, ang) {
    for (let j = 0; j < B.rings.length; j++) if (r <= B.rings[j][0]) {
      let pts = B.rings[j][1];
      if (j === 2) { const w = ((ang / (Math.PI * 2 / RAYS)) % RAYS + RAYS) % RAYS; if (Math.floor(w) % 2 === 0) pts = RAY_PTS; }
      return { j, pts: Math.round(pts * B.k) };
    }
    return { j: -1, pts: 0 };
  }
  score(d, hit, atW) {
    const up = atW.clone().add(new V3(0, 0.14, 0));
    if (!hit.B) { this.hits.push(0); this.game.fx?.say?.('Off the board', up); return; }
    const { j, pts } = this.ringOf(hit.B, hit.r, hit.ang);
    this.hits.push(pts);
    const bull = j === 0 && hit.B.gold;
    if (!bull && pts > 0) this.game.fx?.burst?.('sparkle', atW, [this.pal.gold, this.pal.teal, this.pal.cream, this.pal.teal, this.pal.cream][j] ?? this.pal.cream, 0.3);
    if (bull) {
      this.bulls++;
      this.game.fx?.burst?.('sparkle', atW, this.pal.gold, 0.8);
      this.game.audio?.play('ding', { pos: atW });
    }
    if (bull && this.bulls === 3) { this.makeAce(up); this.clear(); }
    if (pts > 0) this.award(pts, j === 0 ? 'BULL!' : '', up);
  }
  afterPhysics() {
    super.afterPhysics();
    for (const d of this.darts) {
      if (!d.stuck || !d.ride || d.state === 'rest' || d.state === 'held') continue;
      const B = d.ride.B, bq = this.kit.quatWorld([0, B.ang, 0]), cw = this.kit.toWorld([B.x, B.y, B.z]);
      d.obj.position.copy(d.ride.p).applyQuaternion(bq).add(cw);
      d.obj.quaternion.copy(bq).multiply(d.ride.q);
    }
  }
  _hands(now) { this._aimDarts(); super._hands(now); this._aimDarts(); }
  _aimDarts() { for (const d of this.darts || []) if (d.hand && (d.state === 'held' || d.state === 'fetch')) aimRel(this.game, d.hand, d.holdQuat); }

  afterThrow() { this.detail = `${this.hits.length ? this.hits.join(' + ') : 'no darts in'}${this.bulls ? `, ${this.bulls} bull${this.bulls > 1 ? 's' : ''}` : ''}`; }

  goldBoard() { return this.boards.find(B => B.gold); }
  aimTargets() { return this.boards.map(B => this.kit.toWorld([B.x, B.y, B.z + T / 2])); }

  // A scripted player: picks a board and aims at its bull (a small child aims at the middle of the nearest board), with
  // an aim error in the board's plane by skill. On the revolving board they wait until the dart will arrive while a
  // face looks their way (a practised player waits for a square face, a child throws whenever).
  async bot(d, skill, rnd) {
    const sx = this.side || 1, side = sx === -1 ? 'left' : 'right', h = d.hand(side);
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    const far = this.variant === 2;
    const sig0 = bySkill(skill, [0.07, 0.034, 0.019]);
    const lapse = bySkill(skill, [0.25, 0.08, 0.02]);
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const ready = this.kit.toWorld([0.16 * sx, 1.55, this.line - 0.08]);
      await d.grab(side, it, ready);
      let B = this.goldBoard();
      if (far && rnd() > bySkill(skill, [0.1, 0.9, 1])) B = this.boards[0];
      const sig = sig0 * Math.hypot(B.z - this.line, B.y - 1.55, B.x) / 3.05;   // nearer is easier
      if (B.spin) {
        const tol = (10 + (1 - skill) * 40) * Math.PI / 180;
        for (let t = 0; t < 14; t += 0.05) {
          const a = this.spinAt(B, this.game.phys.time + 0.36 + FLIGHT) % Math.PI;
          if (Math.min(a, Math.PI - a) < tol) break;
          await d.wait('left', 0.05);
        }
      }
      const e = rnd() < lapse ? 3 : 1;
      const target = this.kit.toWorld([B.x + g() * sig * e, B.y - BIAS + g() * sig * e, B.z + T / 2]);
      const late = 0.012;
      let p = h.holdPoint().clone(), v = null;
      for (let k = 0; k < 2; k++) { v = velForTime(p, target, FLIGHT, G_MARS); p = h.holdPoint().clone().addScaledVector(v, late); }
      v.multiplyScalar(1 + g() * 0.006);
      await d.throwVel(side, v, { late });
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.0, this.line]), 0.2);
      await this.botWaitSettled(d);
    }
  }
}

// ---------------------------------------------------------------- Mars Art Deco dressing (round six)
// Static parts only, through the kit (merged into the booth's one mesh), and never a collider: nothing here can touch a
// ball, a bolt or a hand. Repeated pieces get a small tint and size wobble so nothing looks stamped.
const decoJit = (i, a = 0.08) => 1 - a / 2 + a * (((Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1 + 1) % 1);
const decoTint = (c, i, a = 0.08) => new THREE.Color(c).multiplyScalar(decoJit(i, a));
// a chrome pylon: a plinth, a fluted shaft with gold bands, a stepped cap and a teal glass lamp on a gold finial
function decoPylon(k, p, x, z, h, w = 0.14) {
  k.box(w + 0.08, 0.14, w + 0.08, [x, 0.07, z], p.trim, {});
  k.box(w + 0.04, 0.05, w + 0.04, [x, 0.165, z], p.gold, {});
  k.box(w, h - 0.19, w, [x, 0.19 + (h - 0.19) / 2, z], p.white, { shade: 0.1 });
  for (const s of [-1, 1]) k.box(0.012, h - 0.5, 0.008, [x + s * w * 0.22, 0.2 + (h - 0.3) / 2, z + w / 2 + 0.002], p.teal, {});
  for (let j = 0; j < 3; j++) k.box(w + 0.014, 0.024, w + 0.014, [x, 0.55 + j * (h - 0.75) / 2.4, z], p.gold, {});
  for (let j = 0; j < 3; j++) k.box(w + 0.07 - j * 0.045, 0.07, w + 0.07 - j * 0.045, [x, h + 0.035 + j * 0.07, z], j % 2 ? p.gold : p.trim, {});
  k.cyl(0.01, 0.018, 0.14, [x, h + 0.28, z], p.gold, { seg: 6 });
  k.cyl(0.032, 0.026, 0.07, [x, h + 0.38, z], p.accent, { seg: 8, glow: true });
  k.cone(0.03, 0.05, [x, h + 0.44, z], p.gold, { seg: 8 });
}
// the gate over a booth: two pylons, a lintel with chevrons, a gold sunburst fan with a teal glass eye
function decoGate(k, p, { w, z, h = 2.3, rays = 15, lintel = true, fan = 0.62 }) {
  for (const s of [-1, 1]) decoPylon(k, p, s * w / 2, z, h);
  if (!lintel) return;
  k.box(w, 0.08, 0.1, [0, h + 0.1, z], p.trim, {});
  k.box(w, 0.025, 0.11, [0, h + 0.05, z], p.gold, {});
  const n = Math.max(3, Math.floor(w / 0.32));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) if (Math.abs(-w / 2 + (i + 0.5) * w / n) > 0.3) k.box(0.09, 0.016, 0.01, [-w / 2 + (i + 0.5) * w / n + s * 0.03, h + 0.1, z + 0.056], p.gold, { rot: [0, 0, s * 0.6], ground: false });
  const cy = h + 0.15;
  for (let i = 0; i < rays; i++) {
    const a = Math.PI * (i + 0.5) / rays, len = (i % 2 ? 0.76 : 1) * fan * decoJit(i, 0.06);
    k.box(0.034, len, 0.02, [Math.cos(a) * (0.16 + len / 2), cy + Math.sin(a) * (0.16 + len / 2), z], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.17, 0.17, 0.04, [0, cy, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
  k.cyl(0.11, 0.11, 0.05, [0, cy, z + 0.005], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false, glow: true });
  k.torus(0.135, 0.008, [0, cy, z + 0.03], p.white, { seg: 24, tseg: 4, ground: false });
}
// the canyon behind a booth (from x0 to x1, its face at z, going back): stepped strata mesas in two rows with tinted
// bands, hoodoo pillars at the ends, dunes at the foot, and optional Deco towers with teal glass (towers: [[x, h], ...])
function decoCanyon(k, p, { x0, x1, z, h = 2.8, seed = 1, towers = [], dunes = true }) {
  const sand = p.sand ?? p.floor, stone = p.stone ?? p.wood, strata = [stone, p.red, sand, p.deck ?? stone, stone];
  const n = Math.max(3, Math.round((x1 - x0) / 0.42)), cw = (x1 - x0) / n;
  for (let row = 0; row < 2; row++) for (let i = 0; i < n + row; i++) {
    const x = x0 + cw * (i + 0.5 - row * 0.5), hh = (h + row * 0.75) * (0.86 + 0.14 * Math.sin(i * 1.7 + seed * 2.3 + row)) + ((i + seed) % 3) * 0.12;
    const d = 0.4 + (i % 2) * 0.08, zz = z - d / 2 - row * 0.62 - (i % 2) * 0.05;
    for (let j = 0; j < 5; j++) {
      const bh = hh / 5 * (j === 4 ? 0.8 : 1), y = j * hh / 5 + bh / 2, inset = j * 0.012 + (j === 4 ? 0.04 : 0);
      k.box(cw * 1.04 - inset, bh, d - inset, [x, y, zz], decoTint(strata[(i + j + seed + row) % 5], i * 7 + j + row * 31).multiplyScalar(row ? 0.88 : 1), { shade: 0.06 });
    }
  }
  for (const [x, s] of [[x0 - 0.12, -1], [x1 + 0.12, 1]]) for (const [dz, hh, r] of [[0.1, h * 0.95, 0.2], [-0.5, h * 1.12, 0.25]]) {
    k.cyl(r * 0.78, r, hh, [x + s * 0.05, hh / 2, z + dz], stone, { seg: 6 });
    k.cyl(r * 0.84, r * 0.84, 0.12, [x + s * 0.05, hh * 0.56, z + dz], p.red, { seg: 6 });
    k.cyl(r * 0.6, r * 0.8, 0.22, [x + s * 0.05, hh + 0.11, z + dz], sand, { seg: 6 });
  }
  if (dunes) for (let i = 0; i < 4; i++) {
    const x = x0 + (x1 - x0) * (i + 0.5) / 4 + Math.sin(i * 2.1 + seed) * 0.2, r = 0.35 + 0.12 * ((i + seed) % 3);
    k.sphere(r, [x, 0.02, z + 0.22], decoTint(sand, i + seed * 5, 0.1), { scale: [1.6, 0.3, 0.7], seg: 12, shade: 0.1 });
  }
  for (const [tx, th] of towers) decoTower(k, p, tx, z - 0.75, th);
}
// a stepped Art Deco tower: three setbacks in cream and white with gold bands, glowing teal window strips and a spire
function decoTower(k, p, x, z, h) {
  const tiers = [[0.62, h * 0.5], [0.46, h * 0.3], [0.3, h * 0.2]];
  let y = 0;
  tiers.forEach(([w, th], i) => {
    k.box(w, th, w * 0.8, [x, y + th / 2, z], i % 2 ? p.white : p.cream, { shade: 0.12 });
    k.box(w + 0.03, 0.04, w * 0.8 + 0.03, [x, y + th, z], p.gold, {});
    for (let j = -1; j <= 1; j++) k.box(0.035, th * 0.66, 0.01, [x + j * w * 0.26, y + th * 0.5, z + w * 0.4 + 0.004], p.accent, { glow: i === 0 || j === 0, ground: false });
    y += th;
  });
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (i + 0.5) / 7, len = i % 2 ? 0.14 : 0.2;
    k.box(0.02, len, 0.012, [x + Math.cos(a) * (0.06 + len / 2), y - 0.2 + Math.sin(a) * (0.06 + len / 2), z + 0.13], p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.006, 0.03, 0.5, [x, y + 0.25, z], p.gold, { seg: 6 });
  k.sphere(0.035, [x, y + 0.52, z], p.bulb2, { glow: true, seg: 8 });
}
// chevrons in a row (a counter front, a plinth): pairs of gold slats meeting in a V
function decoChevrons(k, p, x0, x1, y, z, step = 0.5, col) {
  const n = Math.max(1, Math.round((x1 - x0) / step));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) k.box(0.13, 0.025, 0.01, [x0 + (i + 0.5) * (x1 - x0) / n + s * 0.045, y, z], col ?? p.gold, { rot: [0, 0, s * 0.6], ground: false });
}

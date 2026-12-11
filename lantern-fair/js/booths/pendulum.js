// PENDULUM GATE: a brass clockwork gate in Saturn Gardens. A short curved ramp runs down from in front of you onto a
// straight lane; over the lane hang brass pendulums with round blades, each swinging steadily across the lane on its own
// beat. At the end of the lane the ball drops into a row of cups. Take a brass ball from the rack, set it at the top of
// the ramp where you like (left to right picks the cup) and let go: it rolls down, under the gate, and into a cup. A
// blade that meets the ball knocks it off the lane into the felt gutter. Three balls.
// Real-life trick (any swinging-door or pendulum obstacle): don't watch the blade next to you, watch the far one, and
// count its beat. A pendulum keeps perfect time, so let go a fixed count after a blade passes and the ball arrives in
// the gap every time. In front of the gold cup hangs the gold gate: a brass plate with a slot at its foot, swinging
// right across that side of the lane. The only way through is the slot, and it sweeps past the gold cup's line at the
// fastest part of its swing (a pendulum lingers at the ends and hurries through the middle), so the gold cup needs the
// ball to arrive on that exact beat; the cup beside it lines up with the slot near the end of its swing, much easier.
// Here: the blades are real moving bodies (a ball they meet is really knocked away), and a pendulum's period comes from
// its length like a real one (longer swings slower). Every turn starts every pendulum from the same mark, so everyone
// sees the same rhythm. Skill only: where you set the ball and when you let it go.
// Points: each ball scores its cup's painted value (20 to 33, the outside cups pay most), 99 at most. ACE: a ball in
// the gold cup.
// Layouts: Pendulum Wave (four pendulums, each a little longer than the last, let go together: their pattern drifts
// in and out of step like the science-museum toy), Three in Step (three equal pendulums, each a beat behind the one
// before), Wide Swing (one great slow pendulum swinging right across, a small quick one over each half of the lane).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { gate as venetianGate, palazzo, lantern, cypress, urn, column, tint, stone, terracotta, C as Col } from './titandeco.js';

const STAND = 0.35;
const LY = 0.84, LW = 0.52;                 // lane surface height, lane width
const RZ0 = -0.12, RZ1 = -0.62, RH = 0.18;  // ramp top z, ramp foot z, ramp drop
const LE = -1.72;                           // end of the lane (z): balls drop into the cups beyond
const TY = 0.66;                            // table top (the gutter and the cups' floor)
const CD = 0.3;                             // cup depth (z)
const BR = 0.025, BM = 0.12;                // ball radius, mass
const RB = 0.1, BT = 0.032;                 // blade radius, blade thickness (z)
const GAP = 0.004;                          // a hanging blade clears the lane by this much
const G9 = 9.81;
const rampY = z => LY + RH * Math.pow(clamp((z - RZ1) / (RZ0 - RZ1), 0, 1), 2);

// pendulums: z (where it crosses the lane), L (length), amp (how far the blade swings out, m), ph (start phase, rad),
// cx (middle of its swing), rb (blade radius), gold (the little gold gate in front of the gold cup);
// cups: [x0, x1, points] with points 0 = the gold cup
// the gold gate: plate half-width hw, slot half-width sw, slot height sh, plate height ph2 (m)
const gate = (cx, ph = 0, sw = 0.06) => ({ z: LE + 0.1, L: 0.5, amp: 0.08, ph, cx, gold: true, hw: 0.16, sw, sh: 0.068, h: 0.14 });
const LAYOUTS = [
  { name: 'Pendulum Wave', pend: [{ z: -0.8, L: 0.5, amp: 0.3, ph: 0 }, { z: -1.03, L: 0.62, amp: 0.3, ph: 0 }, { z: -1.26, L: 0.76, amp: 0.3, ph: 0 }, { z: -1.49, L: 0.92, amp: 0.3, ph: 0 }, gate(0.2)],
    cups: [[-0.26, -0.15, 33], [-0.15, -0.04, 26], [-0.04, 0.07, 20], [0.07, 0.165, 30], [0.165, 0.26, 0]] },
  { name: 'Three in Step', pend: [{ z: -0.85, L: 0.7, amp: 0.3, ph: 0 }, { z: -1.15, L: 0.7, amp: 0.3, ph: 1.4 }, { z: -1.45, L: 0.7, amp: 0.3, ph: 2.8 }, gate(-0.2, 1.0)],
    cups: [[-0.26, -0.165, 0], [-0.165, -0.07, 30], [-0.07, 0.04, 20], [0.04, 0.15, 26], [0.15, 0.26, 33]] },
  { name: 'Wide Swing', pend: [{ z: -0.85, L: 0.45, amp: 0.12, ph: 0.6, cx: -0.13 }, { z: -1.15, L: 1.05, amp: 0.36, ph: 0 }, { z: -1.45, L: 0.45, amp: 0.12, ph: 2.6, cx: 0.13 }, gate(0.2, 2.0, 0.052)],
    cups: [[-0.26, -0.15, 33], [-0.15, -0.04, 26], [-0.04, 0.07, 20], [0.07, 0.165, 30], [0.165, 0.26, 0]] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: placing error (m), timing error (s), how often they read the beat at all, how far ahead they look
// (s), the clearance they want (m), balls tried at the gold cup, how greedy for the outside cups (0..1)
const BOT = { ex: [0.045, 0.022, 0.009], et: [0.2, 0.09, 0.035], read: [0.35, 0.85, 1], look: [0.8, 1.8, 3.2], want: [0.0, 0.03, 0.06], slack: [0.03, 0.05, 0.05], gold: [0.1, 0.5, 1.3], greed: [0, 0.5, 1] };
// when a ball let go at the top of the ramp reaches z (s): measured from the real physics, z = -0.62 is the ramp's foot
const ARRIVE = [[-0.62, 0.66], [-0.8, 0.855], [-1.0, 1.085], [-1.2, 1.315], [-1.4, 1.538], [-1.6, 1.77], [-1.7, 1.883]];
const arriveAt = z => {
  for (let i = 0; i < ARRIVE.length - 1; i++) { const [z0, t0] = ARRIVE[i], [z1, t1] = ARRIVE[i + 1]; if (z >= z1 || i === ARRIVE.length - 2) return t0 + (t1 - t0) * (z - z0) / (z1 - z0); }
  return 1;
};

export default class PendulumGate extends Booth {
  static info = {
    id: 'pendulum', name: 'Pendulum Gate', icon: 'clock',
    how: 'Set a ball on the ramp and let go between the swings: roll it into a cup!', ace: 'A ball in the gold cup',
    tip: 'Count the beat of the far pendulum, then let go on the count.',
    items: 3, shell: { w: 2.2, d: 2.6, walls: false, back: false, counter: false }, settleMax: 6, wrap: 1.0,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    throwZ: RZ0 - 0.14,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    const brass = p.metal, dk = new THREE.Color(p.wood).multiplyScalar(0.75);

    // ---- the table: a felt-lined gutter tray from the rack to the cups, a stone-and-wood base
    const z0 = 0.06, z1 = LE - CD - 0.04, TL = z0 - z1, TC = (z0 + z1) / 2, TWd = 0.9;
    k.box(TWd, 0.04, TL, [0, TY - 0.02, TC], dk, { collide: true, mat: 'felt' });
    k.box(TWd - 0.04, 0.003, TL - 0.04, [0, TY + 0.0015, TC], p.cloth1, { ground: false });
    for (const s of [-1, 1]) k.box(0.03, 0.08, TL, [s * (TWd / 2 - 0.015), TY + 0.04, TC], p.wood, { collide: true, mat: 'wood' });
    k.box(TWd, 0.08, 0.03, [0, TY + 0.04, z1 + 0.015], p.wood, { collide: true, mat: 'wood' });
    k.box(TWd, 0.08, 0.03, [0, TY + 0.04, z0 - 0.015], p.wood, { collide: true, mat: 'wood' });
    k.stripes(TWd, 0.3, 0.01, 6, [0, TY - 0.19, z0 + 0.005], [p.cloth1, p.cloth2]);
    for (const zz of [z0 - 0.08, z1 + 0.08]) for (const s of [-1, 1]) k.box(0.06, TY - 0.04, 0.06, [s * (TWd / 2 - 0.06), (TY - 0.04) / 2, zz], p.post, { collide: true, mat: 'wood' });

    // ---- the lane: a polished wooden runway on a plinth, with a brass edge
    const lz0 = RZ1 + 0.02, ll = lz0 - LE;
    k.box(LW, LY - TY, ll, [0, (LY + TY) / 2, (lz0 + LE) / 2], p.wood, { collide: true, mat: 'felt' });
    k.box(LW + 0.006, 0.004, ll, [0, LY - 0.006, (lz0 + LE) / 2], brass, { ground: false });
    for (let i = 1; i < 6; i++) k.box(0.004, 0.0012, ll, [-LW / 2 + i * LW / 6, LY + 0.0006, (lz0 + LE) / 2], new THREE.Color(p.wood).multiplyScalar(1.15), { ground: false });
    // ---- the ramp: a smooth curve (eight short boards) from the top down to the lane, with side rails and a back stop
    const N = 12;
    for (let i = 0; i < N; i++) {
      const za = RZ0 + (RZ1 - RZ0) * i / N, zb = RZ0 + (RZ1 - RZ0) * (i + 1) / N, ya = rampY(za), yb = rampY(zb);
      const len = Math.hypot(za - zb, ya - yb) + 0.012, ang = Math.atan2(ya - yb, za - zb);
      k.box(LW, 0.03, len, [0, (ya + yb) / 2 - 0.015 * Math.cos(ang), (za + zb) / 2 + 0.015 * Math.sin(ang)], p.wood, { collide: true, mat: 'felt', rot: [-ang, 0, 0] });
      for (const s of [-1, 1]) k.box(0.016, 0.06, len, [s * (LW / 2 + 0.008), (ya + yb) / 2 + 0.015, (za + zb) / 2], brass, { collide: true, mat: 'metal', rot: [-ang, 0, 0] });
    }
    k.box(LW + 0.03, 0.05, 0.02, [0, rampY(RZ0) + 0.01, RZ0 + 0.02], brass, { collide: true, mat: 'metal' });
    for (const s of [-1, 1]) k.box(0.03, rampY(RZ0) - TY, 0.03, [s * (LW / 2 - 0.02), (rampY(RZ0) + TY) / 2 - 0.02, RZ0 + 0.01], p.post, {});
    // the start line: little brass ticks across the top of the ramp, one over each cup
    const topY = rampY(RZ0 - 0.03) + 0.002;
    k.box(LW, 0.002, 0.006, [0, topY, RZ0 - 0.03], p.cream, { ground: false, rot: [-Math.atan(2 * RH / (RZ0 - RZ1)), 0, 0] });

    // ---- the cups: a row of bins past the end of the lane, painted with their value colour (gold for the gold cup)
    const cupY = TY, wallH = LY - TY - 0.05;
    k.box(LW + 0.06, LY - TY + 0.12, 0.03, [0, (LY + TY) / 2 + 0.06, LE - CD - 0.015], p.trim, { collide: true, mat: 'wood' });
    const edges = new Set();
    for (const [x0, x1] of L.cups) { edges.add(+x0.toFixed(3)); edges.add(+x1.toFixed(3)); }
    for (const x of edges) k.box(0.008, wallH, CD, [x, cupY + wallH / 2, LE - CD / 2], brass, { collide: true, mat: 'metal' });
    for (const [x0, x1, pts] of L.cups) {
      const c = pts === 0 ? p.gold : pts >= 30 ? p.accent : pts >= 24 ? p.teal : p.cream;
      k.box(x1 - x0 - 0.01, 0.004, CD - 0.02, [(x0 + x1) / 2, cupY + 0.003, LE - CD / 2], c, { ground: false });
      k.box(x1 - x0 - 0.01, 0.03, 0.006, [(x0 + x1) / 2, cupY + wallH - 0.02, LE - CD + 0.003], c, { ground: false, glow: pts === 0 });
    }
    // ---- the clockwork gantry: two brass columns and a beam the pendulums hang from
    const BY = LY + GAP + RB + Math.max(...L.pend.map(q => q.L + (q.rb || RB) - RB)) + 0.06, gz0 = Math.max(...L.pend.map(q => q.z)) + 0.2, gz1 = Math.min(...L.pend.map(q => q.z)) - 0.2;
    for (const s of [-1, 1]) {
      for (const zz of [gz0, gz1]) { k.cyl(0.025, 0.03, BY - TY, [s * 0.46, (BY + TY) / 2, zz], brass, { seg: 10, collide: true, mat: 'metal' }); k.sphere(0.04, [s * 0.46, BY + 0.03, zz], p.gold, { seg: 10 }); }
      k.box(0.05, 0.05, gz0 - gz1, [s * 0.46, BY, (gz0 + gz1) / 2], brass, {});
    }
    // ---- the pendulums: a rod, a round blade with a gold rim; a kinematic body for the blade
    this.pends = L.pend.map(q => {
      const cx = q.cx || 0, rb = q.rb || RB, py = LY + GAP + (q.gold ? 0 : rb) + q.L;
      k.box(0.92, 0.04, 0.04, [0, BY, q.z], brass, {});
      if (py < BY - 0.01) k.cyl(0.008, 0.008, BY - py, [cx, (BY + py) / 2, q.z], brass, { seg: 6 });
      k.sphere(0.022, [cx, py, q.z], p.gold, { seg: 10 });
      // collider pieces in the pendulum's own frame (origin at the pivot): a round blade, or the gate's plate round its slot
      const parts = [], shapes = [], rotX = new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2);
      if (q.gold) {
        const y0 = -q.L, pc = (x0, x1, ya, yb) => {
          parts.push({ geom: new THREE.BoxGeometry(x1 - x0, yb - ya, 0.02), color: p.gold, pos: [(x0 + x1) / 2, (ya + yb) / 2, 0] });
          shapes.push({ type: 'box', hx: (x1 - x0) / 2, hy: (yb - ya) / 2, hz: 0.01, pos: new V3((x0 + x1) / 2, (ya + yb) / 2, 0) });
        };
        pc(-q.hw, -q.sw, y0, y0 + q.h); pc(q.sw, q.hw, y0, y0 + q.h); pc(-q.sw, q.sw, y0 + q.sh, y0 + q.h);
        parts.push({ geom: new THREE.BoxGeometry(2 * q.hw + 0.012, 0.012, 0.024), color: p.cream, pos: [0, y0 + q.h, 0] });
        for (const sx of [-1, 1]) parts.push({ geom: new THREE.BoxGeometry(0.006, q.sh, 0.024), color: p.trim, pos: [sx * q.sw, y0 + q.sh / 2, 0] });
        parts.push({ geom: new THREE.BoxGeometry(2 * q.sw + 0.006, 0.006, 0.024), color: p.trim, pos: [0, y0 + q.sh, 0] });
        parts.push({ geom: new THREE.CylinderGeometry(0.007, 0.007, q.L - q.h, 6), color: brass, pos: [0, -(q.L - q.h) / 2, 0] });
      } else {
        parts.push({ geom: new THREE.CylinderGeometry(0.006, 0.006, q.L, 6), color: brass, pos: [0, -q.L / 2, 0] },
          { geom: new THREE.CylinderGeometry(rb, rb, BT, 28), color: brass, pos: [0, -q.L, 0], rot: [Math.PI / 2, 0, 0] },
          { geom: new THREE.TorusGeometry(rb, 0.007, 6, 28), color: p.gold, pos: [0, -q.L, 0] },
          { geom: new THREE.CylinderGeometry(rb * 0.35, rb * 0.35, BT + 0.004, 16), color: p.trim, pos: [0, -q.L, 0], rot: [Math.PI / 2, 0, 0] });
        // round six: an engraved sun on each face (rays and rivets), a gilt boss, a collar where the rod meets the blade
        for (const f of [-1, 1]) {
          parts.push({ geom: new THREE.CylinderGeometry(rb * 0.16, rb * 0.16, 0.004, 12), color: p.gold, pos: [0, -q.L, f * (BT / 2 + 0.004)], rot: [Math.PI / 2, 0, 0] });
          for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4; parts.push({ geom: new THREE.BoxGeometry(0.005, rb * 0.25, 0.002), color: p.gold, pos: [Math.cos(a) * rb * 0.52, -q.L + Math.sin(a) * rb * 0.52, f * (BT / 2 + 0.002)], rot: [0, 0, a - Math.PI / 2] }); }
          for (let j = 0; j < 12; j++) { const a = j * Math.PI / 6 + 0.26; parts.push({ geom: new THREE.SphereGeometry(0.0035, 4, 3), color: p.gold, pos: [Math.cos(a) * rb * 0.82, -q.L + Math.sin(a) * rb * 0.82, f * (BT / 2 + 0.001)] }); }
        }
        parts.push({ geom: new THREE.CylinderGeometry(0.012, 0.012, 0.02, 10), color: p.gold, pos: [0, -q.L + rb + 0.008, 0] });
        shapes.push({ type: 'cyl', r: rb, hh: BT / 2, pos: new V3(0, -q.L, 0), quat: rotX });
      }
      const g = merged(parts);
      const mesh = new THREE.Mesh(g, this.game.material(0, 'vertex'));
      this.root.add(mesh);
      mesh.position.set(cx, py, q.z);
      const t = k.thing(new THREE.SphereGeometry(0.01, 4, 3), 0xffffff, [cx, py, q.z], shapes, { kind: 'kinematic', mat: 'metal' });
      t.mesh.visible = false;
      this.game.phys.unlink(t.body);
      const P = 2 * Math.PI * Math.sqrt(q.L / G9), th = Math.asin(clamp(q.amp / q.L, 0, 0.95));
      return { ...q, cx, rb, py, P, th, mesh, t, hit: -9 };
    });
    // rack for the balls at the front, in the middle
    k.box(0.24, 0.02, 0.07, [0, 0.9, 0.02], brass, {});
    for (const x of [-0.07, 0, 0.07]) k.torus(0.02, 0.005, [x, 0.913, 0.02], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 14 });
    k.cyl(0.02, 0.025, 0.9 - TY, [0, (0.9 + TY) / 2, 0.02], p.post, { seg: 8 });

    this.clock = 0;
    this._poseAll(0, true);
    this.onStep(dt => this._step(dt));
    this.decor(BY, gz0, gz1);
  }

  // ---- round six: a clockmaker's garden. The gantry gets gilt bands, finials, a cresting and big gear wheels on its
  // ends; the table carved panels; behind the cups a clock-tower front with an enamel dial (gold sun, zodiac ring) and
  // two bronze bell-ringers by a bell; cypresses and urns either side; a Venetian gate over the booth.
  decor(BY, gz0, gz1) {
    const k = this.kit, p = this.pal, st = stone(p), dk = Col(p.metal).multiplyScalar(0.75);
    // the gantry
    for (const s of [-1, 1]) {
      for (const zz of [gz0, gz1]) { for (const y of [TY + 0.1, (TY + BY) / 2]) k.torus(0.033, 0.007, [s * 0.46, y, zz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 12, tseg: 4 }); k.cone(0.02, 0.07, [s * 0.46, BY + 0.1, zz], p.gold, { seg: 8, ground: false }); }
      // a gear wheel on each end of the gantry, its teeth all round
      const gx = s * 0.5, gy = BY - 0.02, gzc = (gz0 + gz1) / 2, R = 0.1;
      k.torus(R, 0.012, [gx, gy, gzc], p.gold, { rot: [0, Math.PI / 2, 0], seg: 24, tseg: 4, ground: false });
      for (let j = 0; j < 16; j++) { const a = j / 16 * Math.PI * 2; k.box(0.012, 0.022, 0.016, [gx, gy + Math.sin(a) * (R + 0.015), gzc + Math.cos(a) * (R + 0.015)], p.gold, { rot: [a, 0, 0], ground: false }); }
      for (let j = 0; j < 4; j++) k.box(0.008, 2 * R, 0.01, [gx, gy, gzc], dk, { rot: [j * Math.PI / 4, 0, 0], ground: false });
      k.cyl(0.02, 0.02, 0.03, [gx, gy, gzc], p.trim, { rot: [0, 0, Math.PI / 2], seg: 10, ground: false });
    }
    for (let i = 0; i < 9; i++) k.cone(0.012, 0.04 + (i % 2) * 0.02, [-0.4 + i * 0.1, BY + 0.045, gz0], p.gold, { seg: 6, ground: false });
    // the table's front: carved stone panels and gilt bosses under the stripes
    for (const s of [-1, 1]) k.sphere(0.025, [s * 0.38, TY - 0.05, 0.065], p.gold, { seg: 8 });
    // the clock tower behind the cups
    const tz = -2.45;
    palazzo(k, p, { w: 2.0, z: tz, h: 2.5, arches: 3, windows: 2, seed: 71 });
    const cy = 1.85, cR = 0.3;
    k.cyl(cR + 0.05, cR + 0.05, 0.03, [0, cy, tz + 0.02], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 32, ground: false });
    k.cyl(cR, cR, 0.034, [0, cy, tz + 0.025], Col(p.blue).multiplyScalar(0.55), { rot: [Math.PI / 2, 0, 0], seg: 32, ground: false });
    k.torus(cR * 0.72, 0.008, [0, cy, tz + 0.045], p.gold, { seg: 28, tseg: 4, ground: false });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.box(0.02, 0.045, 0.006, [Math.cos(a) * cR * 0.86, cy + Math.sin(a) * cR * 0.86, tz + 0.045], i % 3 ? p.cream : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    for (let i = 0; i < 10; i++) { const a = i * 1.7; k.sphere(0.008, [Math.cos(a) * cR * (0.3 + (i % 3) * 0.12), cy + Math.sin(a) * cR * (0.3 + (i % 3) * 0.12), tz + 0.044], p.bulb2, { seg: 5, glow: true }); }
    k.sphere(0.05, [0, cy, tz + 0.05], p.gold, { seg: 12, scale: [1, 1, 0.5], ground: false });
    k.box(0.016, 0.24, 0.006, [0.06, cy + 0.08, tz + 0.06], p.gold, { rot: [0, 0, -0.6], ground: false });
    k.sphere(0.02, [0.18, cy + 0.17, tz + 0.06], p.bulb, { seg: 8, glow: true });
    // the bell and two bronze bell-ringers on the roof
    const ry = 2.5 + 0.06, bronze = Col(p.metal).lerp(Col(p.dark), 0.55);
    for (const s of [-1, 1]) k.box(0.05, 0.4, 0.05, [s * 0.22, ry + 0.2, tz - 0.05], st, {});
    k.box(0.5, 0.05, 0.08, [0, ry + 0.42, tz - 0.05], st, {});
    k.lathe([[0.001, 0.2], [0.04, 0.19], [0.07, 0.12], [0.1, 0.02], [0.11, 0]], [0, ry + 0.17, tz - 0.05], p.gold, { seg: 16 });
    for (const s of [-1, 1]) {
      const x = s * 0.4;
      k.cyl(0.05, 0.065, 0.22, [x, ry + 0.11, tz - 0.05], bronze, { seg: 10 });
      k.sphere(0.045, [x, ry + 0.27, tz - 0.05], bronze, { seg: 10 });
      k.cyl(0.035, 0.03, 0.04, [x, ry + 0.32, tz - 0.05], bronze, { seg: 8 });
      k.cyl(0.012, 0.012, 0.3, [x - s * 0.08, ry + 0.25, tz - 0.05], bronze, { rot: [0, 0, s * 0.7], seg: 6 });
      k.box(0.05, 0.04, 0.04, [x - s * 0.18, ry + 0.36, tz - 0.05], bronze, {});
    }
    for (const s of [-1, 1]) { cypress(k, p, s * 0.95, -2.2, 2.0 + s * 0.1, s + 7); urn(k, p, s * 0.62, 0, -2.2, 0.85, null, s + 15); }
    // the gate over the booth, clear above the gantry
    venetianGate(k, p, { w: 2.06, z: -0.42, h: 2.2, half: 0.66 });
  }
  makeItem() { return this.ball(BR, BM, new THREE.Color(this.pal.metal).lerp(new THREE.Color(0xffffff), 0.35).getHex(), { mat: 'stone', look: 'metal', linDamp: 0.02, angDamp: 0.05, noSkin: true }); }
  _buildTray() { return new THREE.Group(); }
  slotPos(i) { return this.kit.toWorld([(i - 1) * 0.07, 0.913 + BR, 0.02]); }

  // ------------------------------------------------------------------ the swing
  angle(pd, t) { return pd.th * Math.sin(2 * Math.PI * t / pd.P + pd.ph); }
  bladeAt(pd, t) { const a = this.angle(pd, t); return { x: pd.cx + pd.L * Math.sin(a), y: pd.py - pd.L * Math.cos(a), a }; }
  // How far a ball centre at (x, y) in the lane is from touching this pendulum at time t (m; below 0 it hits). For the
  // gold gate: beside the plate, or through its slot.
  clearOf(pd, x, y, t) {
    const a = this.angle(pd, t), dx = x - pd.cx, dy = y - pd.py, c = Math.cos(a), s = Math.sin(a);
    const lx = c * dx + s * dy, ly = -s * dx + c * dy;          // the ball in the pendulum's frame
    if (!pd.gold) return Math.hypot(lx, ly + pd.L) - pd.rb - BR;
    const beside = Math.abs(lx) - pd.hw - BR, under = (-pd.L) - (ly + BR);
    const slot = Math.min(pd.sw - BR - Math.abs(lx), -pd.L + pd.sh - (ly + BR));
    return Math.max(beside, under, slot);
  }
  _poseAll(t, teleport) {
    for (const pd of this.pends) {
      const b = this.bladeAt(pd, t), wp = this.kit.toWorld([pd.cx, pd.py, pd.z]), wq = this.rootQ.clone().multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), b.a));
      const body = pd.t.body;
      if (teleport) { body.setTranslation(wp, true); body.setRotation(wq, true); } else { body.setNextKinematicTranslation(wp); body.setNextKinematicRotation(wq); }
    }
  }
  _step(dt) {
    this.clock += dt;
    this._poseAll(this.clock, false);
    // a blade meeting a ball: a clunk and a buzz in the hands
    if (this.state !== 'play') return;
    for (const pd of this.pends) for (const it of this.items) {
      if (it.state !== 'flying') continue;
      const lp = this.kit.toLocal(it.position);
      if (Math.abs(lp.z - pd.z) < BT / 2 + BR + 0.004 && this.clearOf(pd, lp.x, lp.y, this.clock) < 0.003 && this.clock - pd.hit > 0.4) {
        pd.hit = this.clock; it.knocked = true;
        this.game.audio?.play('metal', { pos: it.position, strength: 0.7 });
        for (const h of this.game.input.hands) h.pulse(0.35, 40);
      }
    }
  }
  afterPhysics() {
    super.afterPhysics();
    for (const pd of this.pends) pd.mesh.rotation.z = this.angle(pd, this.clock);
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.clock = 0; this._poseAll(0, true);
    for (const pd of this.pends) pd.hit = -9;
    for (const it of this.items) it.knocked = false;
    this.got = []; this.detail = '';
  }
  onThrow(it) { it.knocked = false; }

  afterThrow(it) {
    const p = this.kit.toLocal(it.position);
    const cup = p.y < LY - 0.05 && p.z < LE + 0.01 && p.z > LE - CD - 0.02 ? this.L.cups.find(([x0, x1]) => p.x >= x0 && p.x < x1) : null;
    const at = this.kit.toWorld([p.x, LY + 0.2, LE - CD / 2]);
    if (!cup) {
      this.got.push('-');
      this.game.audio?.play('nope', { pos: it.position, strength: 0.4 });
      this.game.fx?.say?.(it.knocked ? 'Knocked off!' : 'Off the lane', it.position);
    } else if (cup[2] === 0) {
      this.got.push('gold');
      this.game.audio?.play('bell', { pos: at });
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.makeAce(at);
    } else {
      this.got.push(cup[2]);
      this.game.audio?.play('ding', { pos: at, strength: 0.6 });
      this.award(cup[2], '', at);
      this.game.fx?.burst?.('sparkle', at, this.pal.bulb2, 0.35);
    }
    this.detail = this.got.join(' / ');
    if (this.ace) this.later(0.6, () => this.clear());
  }
  aimTargets() { return []; }

  // ------------------------------------------------------------------ a scripted player
  // Takes a ball, picks a cup (practised players go for the gold cup first, then the outside cups), sets the ball over
  // it at the top of the ramp, reads the pendulums' beat (how near each blade will be when the ball gets there, from the
  // measured roll times) and lets go at the best moment it sees, a little early or late by skill. Kids often just let go.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ace;
    const g = gaussOf(rnd), S = {}; for (const key in BOT) S[key] = Math.max(0, bySkill(skill, BOT[key]));
    const side = this.side === -1 ? 'left' : 'right', h = d.hand(side);
    let goldLeft = S.gold + rnd() - 0.5;
    const cups = this.L.cups;
    while (alive() && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) { await d.wait(side, 0.1); continue; }
      // which cup
      let cup;
      if (goldLeft >= 0.5) { cup = cups.find(c => c[2] === 0); goldLeft -= 1; }
      else {
        const good = cups.filter(c => c[2] > 0).sort((a, b) => b[2] - a[2]);
        cup = S.greed > 0.7 ? good[0] : S.greed > 0.3 ? good[Math.min(good.length - 1, 1 + (rnd() < 0.5 ? 1 : 0))] : good[good.length - 1 - Math.floor(rnd() * 2)];
      }
      const x = clamp((cup[0] + cup[1]) / 2 + g() * S.ex, -LW / 2 + BR + 0.004, LW / 2 - BR - 0.004);
      const zr = RZ0 - 0.03, top = this.kit.toWorld([x, rampY(zr) + BR + 0.003, zr]);
      await d.grab(side, it, this.kit.toWorld([x, 1.15, 0.1]));
      await d.move(side, top.clone().sub(h.holdOffset.clone().applyQuaternion(h.quat)), 0.45);
      await d.wait(side, 0.25);
      if (!alive()) break;
      // read the beat: clearance of every blade as the ball passes, for each moment it could let go
      const now = this.clock, clear = t => {
        let m = 1;
        for (const pd of this.pends) {
          const ta = t + arriveAt(pd.z);
          for (const dt of [-0.035, 0, 0.035]) m = Math.min(m, this.clearOf(pd, x, LY + BR, ta + dt));
        }
        return m;
      };
      let tRel = now + 0.2 + rnd() * 1.2;
      if (rnd() < S.read) {
        let best = -9, bt = tRel;
        for (let t = now + 0.15; t < now + 0.15 + S.look; t += 0.01) { const m = Math.min(clear(t - S.slack), clear(t), clear(t + S.slack)); if (m > best + 0.002) { best = m; bt = t; } if (best > S.want) break; }
        tRel = bt;
      }
      tRel += g() * S.et;

      await d.custom(side, () => !alive() || this.clock >= tRel - 0.035);   // (the fingers take a moment to open)
      await d.set(side, 'grip', 0);
      await d.wait(side, 0.1);
      await d.move(side, this.kit.toWorld([0.2 * (this.side || 1), 1.05, 0.25]), 0.3);
      let w = 0;
      while (alive() && this.items.some(i => i.state === 'flying') && w < 8) { await d.wait(side, 0.1); w += 0.1; }
      await d.wait(side, 0.15);
    }
  }
}

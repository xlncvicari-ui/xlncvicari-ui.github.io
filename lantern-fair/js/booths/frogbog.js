// FROG BOG: a pond full of lily pads and a golden lotus somewhere among them. On the counter sits a seesaw
// launcher with a rubber frog in its cup. Hit the pad end with the mallet and the frog flies: the harder the hit, the
// farther it goes. Turn the launcher by its knob with your free hand (or squeeze the trigger near it with the mallet
// hand), and a hit on the left or right side of the pad tips the shot a little that way.
// Real-life trick: distance is all in how hard you hit, so the winners watch where the first frog lands and adjust the
// next swing by feel ("a bit softer"), and they lead the turntable instead of aiming where a pad is now.
// Here: the launcher always throws at 52 degrees up; its rubber stop soaks up hard hits, so the launch speed grows with
// the hit speed to the power 0.6 (a 6 m/s chop reaches the lotus, a gentle 2.8 m/s tap the near pads, 8 m/s the back).
// Layouts: LILY POND (three pads ride a slow turntable round a big still pad with the lotus in its middle); DRIFTING RAFT
// (a little raft of two logs drifts slowly across the middle of the pond with the lotus riding on it: lead it); FAR
// ISLAND (the lotus sits on a mossy island at the back, past a turntable).
// Points by pad (the pad's color shows its value): near green 18, middle yellow 24 (the big centre pad too), turntable
// pink 28 (the raft too), far purple 33 (the island too); all three frogs on pads +9 (a turn without the ACE tops out at 99).
// ACE: a frog on the golden lotus.
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.15;                                 // you stand here on every line: the launcher has to be in reach
const P = new V3(0, 0.975, -0.56);                  // launcher pivot: top of its turntable base, on the counter
const AXLE = 0.07;                                  // seesaw axle height above the base
const PAD_L = 0.15, CUP_L = -0.24;                  // pad and cup along the beam (+z toward you)
const TH_REST = -0.24, TH_FIRE = 0.42;              // beam tilt: pad end up at rest, flipped when fired
const PAD_R = 0.058;
const YAW_MAX = 0.55;                               // how far the launcher turns each way (rad)
const KNOB = new V3(-0.13, 0.05, 0.07);             // steering knob on the launcher (its own frame)
const V_REF = 6, S_REF = 3.8, GAMMA = 0.6, S_MAX = 5.4, EL = 52 * Math.PI / 180, NUDGE = 1.6;
const launchSpeed = v => Math.min(S_MAX, S_REF * Math.pow(Math.max(0, v) / V_REF, GAMMA));
const hitFor = s => V_REF * Math.pow(s / S_REF, 1 / GAMMA);
const HEAD_D = 0.32, HEAD_R = 0.05, HEAD_L = 0.12;
const WATER_Y = 0.62, TANK = { x: 1.15, z0: -0.98, z1: -3.45 };
// Layouts: near pads (angles), middle pads [distance, angles], far pads [distance, angles], the turntable (centre, orbit
// radius, pad radius, turn rate rad/s), the big centre pad or island, the drifting log (z, length, width, how far it
// drifts each way, period s), the golden lotus's radius.
const LAYOUTS = [
  { name: 'Lily Pond', near: [-24, 0, 24], mid: [1.3, [-24, 24]], far: [2.36, [-21, 0, 21]],
    tt: { x: 0, z: -2.4, R: 0.52, r: 0.14, w: 0.12 }, center: { x: 0, z: -2.4, r: 0.25, pts: 24, name: 'big pad' }, gold: { r: 0.065 } },
  { name: 'Drifting Raft', near: [-24, 0, 24], mid: [1.25, [-27, 27]], far: [2.36, [-21, 0, 21]],
    log: { z: -2.55, len: 0.7, w: 0.3, amp: 0.42, period: 34 }, gold: { r: 0.085 } },
  { name: 'Far Island', near: [-24, 0, 24], mid: [1.3, [-34, 34]], far: [2.05, [-26, 26]],
    tt: { x: 0, z: -2.15, R: 0.34, r: 0.13, w: 0.12, hub: true }, center: { x: 0, z: -3.08, r: 0.34, pts: 33, name: 'island' }, gold: { r: 0.09 } },
];
const FROGS = 3;

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const rx = a => new Q().setFromAxisAngle(new V3(1, 0, 0), a);
const ry = a => new Q().setFromAxisAngle(new V3(0, 1, 0), a);
// scripted players: launcher turn error (rad), hit-speed error (fraction), sideways aim on the pad (m), lead the turntable
const BOT = { yaw: [0.08, 0.04, 0.024], speed: [0.14, 0.075, 0.062], side: [0.022, 0.012, 0.005], lead: [0, 0.6, 1], learn: [0.15, 0.5, 0.8] };

export default class FrogBog extends Booth {
  static info = {
    id: 'frogbog', name: 'Frog Bog', icon: 'frog',
    how: 'Whack the launcher pad to fling the frog onto a lily pad. Turn it by the knob.', ace: 'A frog on the golden lotus',
    items: 1 + FROGS, shell: { w: 2.6, d: 3.8 }, settleMax: 6, wrap: 1.0,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal;
    this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();

    // ---- the pond: a wooden tank, water, reeds, stones
    const tw = TANK.x * 2, td = TANK.z0 - TANK.z1, tz = (TANK.z0 + TANK.z1) / 2;
    k.box(tw, WATER_Y - 0.14, td, [0, (WATER_Y - 0.14) / 2, tz], p.dark, { collide: true, mat: 'ground' });
    k.box(tw - 0.02, 0.02, td - 0.02, [0, WATER_Y - 0.01, tz], p.blue, { ground: false, shade: 0 });
    for (const [w, d, x, z] of [[tw + 0.1, 0.06, 0, TANK.z0 + 0.03], [tw + 0.1, 0.06, 0, TANK.z1 - 0.03], [0.06, td, -TANK.x - 0.03, tz], [0.06, td, TANK.x + 0.03, tz]])
      k.box(w, WATER_Y + 0.08, d, [x, (WATER_Y + 0.08) / 2, z], p.wood, { collide: true, mat: 'wood' });
    for (const [x, z] of [[-1.0, -1.1], [-1.05, -3.3], [1.02, -3.25], [0.98, -1.2], [-0.95, -2.2]]) {
      for (let i = 0; i < 4; i++) {
        const dx = (i % 2 - 0.5) * 0.06, dz = (i > 1 ? 0.04 : -0.03), h = 0.35 + i * 0.06;
        k.cyl(0.005, 0.006, h, [x + dx, WATER_Y + h / 2, z + dz], p.green, { seg: 5 });
        k.cyl(0.013, 0.013, 0.07, [x + dx, WATER_Y + h - 0.02, z + dz], p.wood, { seg: 6 });
      }
      k.sphere(0.07, [x + 0.05, WATER_Y, z + 0.06], p.metal, { seg: 8, scale: [1.3, 0.6, 1] });
    }

    // ---- lily pads (static), values by size and color; a notch shows each is a leaf
    this.pads = [];
    const ang = d => d * Math.PI / 180;
    const cupZ = P.z + CUP_L, L = this.L;
    const fan = (D, deg) => [-(Math.sin(ang(deg)) * D), cupZ - Math.cos(ang(deg)) * D];
    const leaf = (x, z, r, color, opts = {}) => {
      const g = new THREE.CylinderGeometry(r, r, 0.012, 22, 1, false, 0.35, Math.PI * 2 - 0.5);
      k.add(g, [x, WATER_Y + 0.006, z], color, { rot: [0, opts.turn || 0, 0], ground: false });
      if (opts.collide !== false) k.colCyl(r, 0.012, [x, WATER_Y + 0.006, z], null, 'felt');
    };
    for (const deg of L.near) { const [x, z] = fan(0.85, deg); leaf(x, z, 0.17, p.green, { turn: deg / 40 }); this.pads.push({ x, z, r: 0.17, pts: 18, name: 'lily pad' }); }
    if (L.mid) for (const deg of L.mid[1]) { const [x, z] = fan(L.mid[0], deg); leaf(x, z, 0.16, p.yellow, { turn: 2 + deg / 30 }); this.pads.push({ x, z, r: 0.16, pts: 24, name: 'lily pad' }); }
    for (const deg of L.far[1]) { const [x, z] = fan(L.far[0], deg); leaf(x, z, 0.16, p.purple, { turn: 1 + deg / 30 }); this.pads.push({ x, z, r: 0.16, pts: 33, name: 'far pad' }); }
    for (const pd of this.pads) if (pd.pts >= 24) k.sphere(0.028, [pd.x + 0.06, WATER_Y + 0.025, pd.z - 0.05], pd.pts === 33 ? p.white : p.cream, { seg: 8, scale: [1, 0.7, 1], ground: false });
    const lotus = (x, y, z, r) => {
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.cone(r * 0.25, 0.04, [x + Math.cos(a) * r * 0.92, y + 0.02, z + Math.sin(a) * r * 0.92], p.pink, { seg: 6, rot: [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6], ground: false }); }
      k.sphere(0.02, [x, y + 0.025, z], p.bulb, { glow: true, seg: 10 });
    };
    const C = L.center;
    if (C?.name === 'big pad') {
      // the big still pad in the middle of the turntable (a post holds it) with the golden lotus on it
      leaf(C.x, C.z, C.r, p.yellow, { turn: 0.6 });
      this.pads.push({ x: C.x, z: C.z, r: C.r, pts: C.pts, name: C.name, center: true });
      k.cyl(L.gold.r, L.gold.r, 0.016, [C.x, WATER_Y + 0.02, C.z], p.gold, { collide: true, mat: 'felt', seg: 24, ground: false });
      lotus(C.x, WATER_Y + 0.025, C.z, L.gold.r);
      this.goldStatic = { x: C.x, z: C.z, r: L.gold.r, top: WATER_Y + 0.028 };
    } else if (C?.name === 'island') {
      // a mossy island at the back, ringed with stones, the golden lotus in its middle
      k.cyl(C.r, C.r + 0.04, 0.06, [C.x, WATER_Y, C.z], p.green, { collide: true, mat: 'felt', seg: 28, ground: false });
      for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2; k.sphere(0.04, [C.x + Math.cos(a) * (C.r + 0.02), WATER_Y + 0.01, C.z + Math.sin(a) * (C.r + 0.02)], i % 2 ? p.metal : p.cream, { seg: 6, scale: [1.2, 0.6, 1], ground: false }); }
      for (const [dx, dz] of [[-0.2, -0.17], [0.21, -0.15], [-0.17, 0.16]]) { k.cyl(0.005, 0.006, 0.3, [C.x + dx, WATER_Y + 0.18, C.z + dz], p.green, { seg: 4 }); k.cyl(0.012, 0.012, 0.06, [C.x + dx, WATER_Y + 0.31, C.z + dz], p.wood, { seg: 6 }); }
      this.pads.push({ x: C.x, z: C.z, r: C.r, pts: C.pts, name: C.name, center: true, top: WATER_Y + 0.03 });
      k.cyl(L.gold.r, L.gold.r, 0.016, [C.x, WATER_Y + 0.038, C.z], p.gold, { collide: true, mat: 'felt', seg: 24, ground: false });
      lotus(C.x, WATER_Y + 0.043, C.z, L.gold.r);
      this.goldStatic = { x: C.x, z: C.z, r: L.gold.r, top: WATER_Y + 0.046 };
    }
    if (L.tt?.hub) {   // a clump of reeds the turntable turns round
      for (let i = 0; i < 5; i++) { const a = i * 1.3; k.cyl(0.005, 0.006, 0.4, [L.tt.x + Math.cos(a) * 0.04, WATER_Y + 0.2, L.tt.z + Math.sin(a) * 0.04], p.green, { seg: 4 }); }
      k.cyl(0.06, 0.07, 0.05, [L.tt.x, WATER_Y, L.tt.z], p.metal, { seg: 10, ground: false });
    }

    // ---- the launcher's base on the counter, the frogs' log, a backdrop of willow
    k.cyl(0.13, 0.14, 0.025, [P.x, P.y - 0.0125, P.z], p.metal, { collide: true, mat: 'metal', seg: 20 });
    k.cyl(0.07, 0.04, 0.16, [0.42, 1.03, -0.68], p.wood, { rot: [0, 0, Math.PI / 2], seg: 12, collide: true, mat: 'wood' });
    for (const s of [-1, 1]) k.cyl(0.035, 0.045, 2.5, [s * 1.22, 1.25, -3.7], p.wood, { seg: 8 });
    k.cyl(0.03, 0.03, 2.5, [0, 2.48, -3.7], p.wood, { rot: [0, 0, Math.PI / 2], seg: 8 });
    for (let i = 0; i < 9; i++) {
      const x = -1.1 + i * 0.275;
      k.cyl(0.006, 0.006, 1.0, [x, 1.95, -3.7], p.green, { seg: 4 });
      k.sphere(0.05, [x, 1.42, -3.7], i % 2 ? p.green : p.teal, { seg: 6, scale: [1, 1.6, 0.5] });
    }

    // ---- moving parts
    const mat = this.game.material(0, 'vertex'), TT = L.tt;
    if (TT) {
      // the turntable: three pads riding a slow circle
      const ttParts = [], ttShapes = [];
      for (let i = 0; i < 3; i++) {
        const a = i / 3 * Math.PI * 2, x = Math.cos(a) * TT.R, z = Math.sin(a) * TT.R;
        ttParts.push({ geom: new THREE.CylinderGeometry(TT.r, TT.r, 0.012, 22, 1, false, 0.35, Math.PI * 2 - 0.5), color: p.pink, pos: [x, 0, z], rot: [0, -a, 0] });
        ttParts.push({ geom: new THREE.SphereGeometry(0.022, 8, 6), color: p.white, pos: [x - 0.05, 0.012, z + 0.04] });
        ttShapes.push({ type: 'cyl', r: TT.r, hh: 0.006, pos: new V3(x, 0, z) });
      }
      ttParts.push({ geom: new THREE.TorusGeometry(TT.R, 0.008, 4, 40), color: p.green, rot: [Math.PI / 2, 0, 0], pos: [0, -0.01, 0] });
      this.turntable = k.thing(merged(ttParts), mat, [TT.x, WATER_Y + 0.012, TT.z], ttShapes, { kind: 'kinematic', mat: 'felt' });
    }
    if (L.log) {
      // a little raft of logs (they run toward you) drifting slowly across the pond with the golden lotus riding on it
      const G = L.log, gr = L.gold.r;
      const parts = [];
      for (const s of [-1, 0, 1]) {
        parts.push({ geom: new THREE.CylinderGeometry(0.05, 0.055, G.len, 14), color: p.wood, rot: [Math.PI / 2, 0, 0], pos: [s * 0.098, 0, 0] });
        for (const e of [-1, 1]) parts.push({ geom: new THREE.CylinderGeometry(0.052, 0.052, 0.012, 14), color: p.cream, rot: [Math.PI / 2, 0, 0], pos: [s * 0.098, 0, e * G.len / 2] });
      }
      for (const z of [-0.25, 0.25]) parts.push({ geom: new THREE.BoxGeometry(G.w + 0.02, 0.03, 0.03), color: p.cloth1, pos: [0, 0.05, z] });
      parts.push(
        { geom: new THREE.BoxGeometry(G.w - 0.04, 0.012, G.len * 0.92), color: p.trim, pos: [0, 0.052, 0] },
        { geom: new THREE.CylinderGeometry(gr, gr, 0.012, 24), color: p.gold, pos: [0, 0.062, 0] },
        { geom: new THREE.SphereGeometry(0.02, 10, 8), color: p.bulb, pos: [0, 0.09, 0], glow: true },
        { geom: new THREE.SphereGeometry(0.03, 8, 6), color: p.red, pos: [0.02, 0.07, -0.24], scale: [1, 0.6, 1] },
        { geom: new THREE.SphereGeometry(0.025, 8, 6), color: p.yellow, pos: [-0.03, 0.068, 0.26], scale: [1, 0.6, 1] },
      );
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; parts.push({ geom: new THREE.ConeGeometry(gr * 0.25, 0.04, 6), color: p.pink, pos: [Math.cos(a) * gr * 0.92, 0.082, Math.sin(a) * gr * 0.92], rot: [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6] }); }
      this.logThing = k.thing(merged(parts), mat, [0, WATER_Y, G.z], [
        { type: 'box', hx: G.w / 2, hy: 0.052, hz: G.len / 2 },
        { type: 'cyl', r: gr, hh: 0.006, pos: new V3(0, 0.062, 0) },
      ], { kind: 'kinematic', mat: 'felt' });
    }
    this.ttA = 0;

    // launcher yoke (turns) and seesaw beam (turns and tips)
    this.yoke = k.thing(merged([
      { geom: new THREE.CylinderGeometry(0.11, 0.11, 0.02, 20), color: p.trim, pos: [0, 0.01, 0] },
      { geom: new THREE.BoxGeometry(0.02, AXLE + 0.02, 0.06), color: p.metal, pos: [-0.055, AXLE / 2 + 0.01, 0] },
      { geom: new THREE.BoxGeometry(0.02, AXLE + 0.02, 0.06), color: p.metal, pos: [0.055, AXLE / 2 + 0.01, 0] },
      { geom: new THREE.CylinderGeometry(0.008, 0.008, 0.13, 8), color: p.metal, pos: [0, AXLE, 0], rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6), color: p.metal, pos: [KNOB.x, KNOB.y - 0.025, KNOB.z] },
      { geom: new THREE.SphereGeometry(0.028, 12, 10), color: p.red, pos: [KNOB.x, KNOB.y, KNOB.z] },
      { geom: new THREE.TorusGeometry(0.11, 0.006, 4, 28), color: p.gold, pos: [0, 0.02, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.012, 0.016, 0.012, 10), color: p.gold, pos: [KNOB.x, KNOB.y - 0.03, KNOB.z] },
      ...[0, 1, 2, 3, 4, 5].map(j => { const a = j * Math.PI / 3; return { geom: new THREE.BoxGeometry(0.012, 0.006, 0.012), color: p.cream, pos: [Math.cos(a) * 0.085, 0.022, Math.sin(a) * 0.085], rot: [0, -a, 0] }; }),
    ]), mat, [P.x, P.y, P.z], { type: 'cyl', r: 0.11, hh: 0.01, pos: new V3(0, 0.01, 0) }, { kind: 'kinematic' });
    const bl = PAD_L - CUP_L + 0.06;
    this.beam = k.thing(merged([
      { geom: new THREE.BoxGeometry(0.05, 0.022, bl), color: p.wood, pos: [0, 0, (PAD_L + CUP_L) / 2] },
      { geom: new THREE.BoxGeometry(0.012, 0.024, bl * 0.7), color: p.cloth1, pos: [0, 0.001, (PAD_L + CUP_L) / 2 - 0.02] },
      { geom: new THREE.CylinderGeometry(PAD_R, PAD_R, 0.03, 20), color: p.red, pos: [0, 0.026, PAD_L] },
      { geom: new THREE.CylinderGeometry(PAD_R * 0.45, PAD_R * 0.45, 0.032, 16), color: p.cream, pos: [0, 0.026, PAD_L] },
      { geom: new THREE.CylinderGeometry(0.05, 0.035, 0.03, 16, 1, true), color: p.green, pos: [0, 0.026, CUP_L] },
      { geom: new THREE.CylinderGeometry(0.035, 0.035, 0.006, 16), color: p.green, pos: [0, 0.014, CUP_L] },
      // round six: brass rivets along the beam, a brass rim round the pad, a leafy rim on the cup, a painted fly on the pad
      ...[-0.18, -0.08, 0.02, 0.1].map(z => ({ geom: new THREE.SphereGeometry(0.006, 6, 4), color: p.gold, pos: [0.018, 0.012, z] })),
      ...[-0.18, -0.08, 0.02, 0.1].map(z => ({ geom: new THREE.SphereGeometry(0.006, 6, 4), color: p.gold, pos: [-0.018, 0.012, z] })),
      { geom: new THREE.TorusGeometry(PAD_R, 0.004, 4, 24), color: p.gold, pos: [0, 0.041, PAD_L], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.05, 0.006, 4, 16), color: p.teal, pos: [0, 0.041, CUP_L], rot: [Math.PI / 2, 0, 0] },
    ]), mat, [P.x, P.y + AXLE, P.z], { type: 'box', hx: 0.025, hy: 0.011, hz: bl / 2, pos: new V3(0, 0, (PAD_L + CUP_L) / 2) }, { kind: 'kinematic' });
    this.yaw = 0; this.th = TH_REST; this.fireT = -1;

    this.prevHead = null; this.steer = null;
    this.onStep(dt => this._step(dt));
    this.buildMarsh();
  }

  // ---- round six (looks only, no colliders): a boathouse on stilts past the back net, with a little dock, a rowboat,
  // cattails and lantern poles over the marsh and the sea beyond; a bent-willow gate with rope, a carved frog sign and a
  // hanging lantern over the pond; brass corners and stones on the tank
  buildMarsh() {
    const k = this.kit, p = this.pal, C = c => new THREE.Color(c), tint = (c, i) => C(c).multiplyScalar(0.9 + (Math.abs(Math.round(i * 37)) % 10) / 70);
    const z0 = -4.05;
    // marsh water and the sea behind it
    k.box(4.0, 0.02, 3.2, [0, 0.12, z0 - 1.5], C(p.blue).lerp(C(p.green), 0.35), { ground: false, shade: 0 });
    k.box(4.4, 0.02, 2.0, [0, 0.1, z0 - 4.0], p.blue, { ground: false, shade: 0 });
    for (let i = 0; i < 6; i++) k.box(0.3 + (i % 3) * 0.12, 0.012, 0.03, [-1.9 + i * 0.75, 0.12, z0 - 3.4 - (i % 3) * 0.5], p.white, { ground: false });
    // the boathouse on stilts: a planked deck, board walls, a lit window and door, a peaked roof, a weathervane fish
    const hx = 0.55, hz = z0 - 1.6, hw = 1.5, hd = 1.0, fy = 0.55, wh = 1.0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(0.04, 0.045, fy + 0.1, [hx + sx * (hw / 2 - 0.05), (fy + 0.1) / 2, hz + sz * (hd / 2 + 0.25)], p.wood, { seg: 6 });
    for (let i = 0; i < 10; i++) k.box(hw / 10 * 0.95, 0.04, hd + 0.6, [hx - hw / 2 + hw / 10 * (i + 0.5), fy, hz], tint(p.deck, i));
    for (let i = 0; i < 9; i++) k.box(hw / 9 * 0.97, wh, 0.04, [hx - hw / 2 + hw / 9 * (i + 0.5), fy + wh / 2, hz - hd / 2 + 0.1], tint(p.teal, i), { shade: 0.15 });
    for (const s of [-1, 1]) k.box(0.04, wh, hd - 0.1, [hx + s * hw / 2, fy + wh / 2, hz - 0.05], tint(p.teal, s + 4));
    k.box(0.38, 0.32, 0.02, [hx - 0.35, fy + 0.6, hz - hd / 2 + 0.13], p.bulb2, { glow: true });
    k.box(0.42, 0.04, 0.03, [hx - 0.35, fy + 0.42, hz - hd / 2 + 0.14], p.white);
    k.box(0.02, 0.32, 0.03, [hx - 0.35, fy + 0.6, hz - hd / 2 + 0.14], p.white);
    k.box(0.36, 0.7, 0.02, [hx + 0.3, fy + 0.35, hz - hd / 2 + 0.13], C(p.wood).multiplyScalar(0.7));
    for (const s of [-1, 1]) for (let j = 0; j < 6; j++) k.box(hw / 2 + 0.18, 0.025, 0.22, [hx + s * (hw / 4 + 0.04), fy + wh + 0.26 - j * 0.0, hz - hd / 2 + 0.05 + j * 0.2], tint(p.red, j + (s > 0 ? 7 : 0)), { rot: [0, 0, -s * 0.55], ground: false });
    for (let j = 0; j < 4; j++) { const w = hw * (1 - j / 4); k.box(w, 0.11, 0.04, [hx, fy + wh + 0.055 + j * 0.11, hz - hd / 2 + 0.1], tint(p.teal, j + 2)); }
    k.cyl(0.008, 0.008, 0.35, [hx, fy + wh + 0.62, hz], p.dark, { seg: 4 });
    k.sphere(0.04, [hx, fy + wh + 0.78, hz], p.gold, { seg: 8, scale: [2.2, 0.8, 0.5] });
    k.cone(0.04, 0.06, [hx + 0.11, fy + wh + 0.78, hz], p.gold, { rot: [0, 0, Math.PI / 2], seg: 3, scale: [1, 1, 0.4] });
    // the dock out front, with a rope rail, and a rowboat tied to it
    for (let i = 0; i < 9; i++) k.box(0.5, 0.03, 0.1, [hx - 0.45, fy - 0.12, hz + hd / 2 + 0.35 + i * 0.12], tint(p.wood, i));
    for (const dz of [0.35, 1.3]) { k.cyl(0.035, 0.04, fy + 0.2, [hx - 0.72, (fy + 0.2) / 2, hz + hd / 2 + dz], p.wood, { seg: 6 }); k.sphere(0.04, [hx - 0.72, fy + 0.22, hz + hd / 2 + dz], p.gold, { seg: 6 }); }
    k.torus(0.475, 0.008, [hx - 0.72, fy + 0.2, hz + hd / 2 + 0.825], p.cream, { rot: [0, Math.PI / 2, Math.PI], arc: Math.PI, scale: [1, 0.2, 1], seg: 12, tseg: 3, ground: false });
    const bx = -0.75, bz = z0 - 0.9;
    k.lathe([[0.02, 0], [0.18, 0.06], [0.22, 0.16], [0.21, 0.2]], [bx, 0.12, bz], p.white, { seg: 14, scale: [1, 1, 2.4] });
    k.torus(0.21, 0.015, [bx, 0.32, bz], p.red, { rot: [Math.PI / 2, 0, 0], scale: [1, 2.4, 1], seg: 20, tseg: 4 });
    for (const dz of [-0.15, 0.2]) k.box(0.38, 0.025, 0.08, [bx, 0.27, bz + dz], p.wood);
    k.box(0.03, 0.02, 0.9, [bx + 0.12, 0.3, bz], p.wood, { rot: [0.2, 0.3, 0.2] });
    // cattails and lantern poles in the marsh
    for (let i = 0; i < 18; i++) {
      const x = -1.8 + ((i * 0.61) % 1) * 3.6, z = z0 - 0.2 - ((i * 0.37) % 1) * 2.2, h = 0.5 + (i % 4) * 0.12;
      if (x > -0.4 && x < 1.5 && z < z0 - 0.9) continue;
      k.cyl(0.005, 0.006, h, [x, 0.12 + h / 2, z], tint(p.green, i), { seg: 4, rot: [0, 0, ((i % 5) - 2) * 0.05] });
      k.cyl(0.014, 0.014, 0.08, [x + ((i % 5) - 2) * 0.05 * -h, 0.12 + h - 0.03, z], p.wood, { seg: 6 });
    }
    for (const [x, z] of [[-1.6, z0 - 0.4], [1.75, z0 - 0.6], [-1.2, z0 - 2.2]]) {
      k.cyl(0.025, 0.03, 1.5, [x, 0.75, z], p.wood, { seg: 6 });
      k.box(0.18, 0.03, 0.03, [x + 0.08, 1.48, z], p.wood);
      k.cyl(0.004, 0.004, 0.12, [x + 0.15, 1.41, z], p.dark, { seg: 4 });
      k.cyl(0.045, 0.045, 0.1, [x + 0.15, 1.31, z], p.bulb, { glow: true, seg: 8 });
      k.cone(0.06, 0.05, [x + 0.15, 1.38, z], p.red, { seg: 8 });
    }
    // ---- the bent-willow gate over the pond: two posts, an arched bough wrapped in rope, a frog sign, a lantern
    const gz = -1.5, gx = 1.27, gh = 2.2;
    for (const s of [-1, 1]) {
      k.cyl(0.055, 0.07, gh, [s * gx, gh / 2, gz], tint(p.wood, s + 1), { seg: 8 });
      for (const y of [0.4, 1.3]) k.cyl(0.075, 0.075, 0.03, [s * gx, y, gz], p.gold, { seg: 8 });
      for (let j = 0; j < 6; j++) k.torus(0.062, 0.008, [s * gx, 1.75 + j * 0.022, gz], p.cream, { rot: [Math.PI / 2, 0, 0], seg: 10, tseg: 3 });
      for (let j = 0; j < 5; j++) k.sphere(0.05, [s * gx + Math.sin(j * 2.3) * 0.05, 0.4 + j * 0.38, gz + Math.cos(j * 1.7) * 0.05], tint(p.green, j + s), { seg: 6, scale: [1.2, 0.8, 1.2] });
    }
    k.torus(gx, 0.05, [0, gh, gz], tint(p.wood, 3), { arc: Math.PI, seg: 26, tseg: 6, scale: [1, 0.35, 1] });
    for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; k.sphere(0.045 + (i % 3) * 0.01, [Math.cos(a) * gx, gh + Math.sin(a) * gx * 0.35 + 0.04, gz], tint(p.green, i), { seg: 6 }); if (i % 2) k.sphere(0.017, [Math.cos(a) * gx * 0.97, gh + Math.sin(a) * gx * 0.35 - 0.04, gz + 0.04], i % 4 === 1 ? p.bulb : p.bulb2, { glow: true, seg: 6 }); }
    const sy = gh + 0.18;
    k.cyl(0.24, 0.24, 0.035, [0, sy, gz + 0.02], p.green, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false });
    k.torus(0.24, 0.015, [0, sy, gz + 0.02], p.gold, { seg: 22, tseg: 4, ground: false });
    k.sphere(0.12, [0, sy - 0.02, gz + 0.05], p.green, { seg: 12, scale: [1.1, 0.75, 0.4] });
    for (const s of [-1, 1]) { k.sphere(0.04, [s * 0.06, sy + 0.08, gz + 0.07], p.white, { seg: 8, scale: [1, 1, 0.6] }); k.sphere(0.02, [s * 0.06, sy + 0.08, gz + 0.095], p.dark, { seg: 6 }); }
    k.torus(0.05, 0.008, [0, sy - 0.04, gz + 0.1], p.red, { arc: Math.PI, rot: [0, 0, Math.PI], seg: 10, tseg: 3, ground: false });
    // ---- the tank: brass corner caps, a row of stones along the front
    for (const x of [-TANK.x - 0.03, TANK.x + 0.03]) for (const z of [TANK.z0 + 0.03, TANK.z1 - 0.03]) k.box(0.09, 0.03, 0.09, [x, WATER_Y + 0.095, z], p.gold);
    for (let i = 0; i < 11; i++) k.sphere(0.045 + (i % 3) * 0.01, [-1.05 + i * 0.21, 0.13, TANK.z0 + 0.12], tint(p.stone, i), { seg: 7, scale: [1.3, 0.6, 1] });
  }

  _frogGeo(c) {
    const p = this.pal, S = (r, w = 12) => new THREE.SphereGeometry(r, w, Math.max(6, w * 0.6 | 0));
    return merged([
      { geom: S(0.032, 16), color: c, pos: [0, 0.02, 0.004], scale: [1.1, 0.62, 1.25] },
      { geom: S(0.024, 12), color: c, pos: [0, 0.028, -0.026], scale: [1.1, 0.8, 1] },
      { geom: S(0.022, 10), color: p.cream, pos: [0, 0.012, -0.012], scale: [1, 0.5, 1.2] },
      { geom: S(0.011, 8), color: p.white, pos: [-0.016, 0.046, -0.03] },
      { geom: S(0.011, 8), color: p.white, pos: [0.016, 0.046, -0.03] },
      { geom: S(0.0062, 8), color: p.dark, pos: [-0.016, 0.048, -0.039] },
      { geom: S(0.0062, 8), color: p.dark, pos: [0.016, 0.048, -0.039] },
      { geom: S(0.015, 8), color: c, pos: [-0.032, 0.012, 0.022], scale: [0.8, 0.7, 1.4] },
      { geom: S(0.015, 8), color: c, pos: [0.032, 0.012, 0.022], scale: [0.8, 0.7, 1.4] },
      { geom: S(0.009, 6), color: c, pos: [-0.022, 0.004, -0.036] },
      { geom: S(0.009, 6), color: c, pos: [0.022, 0.004, -0.036] },
      { geom: S(0.005, 6), color: p.pink, pos: [-0.022, 0.032, -0.044] },
      { geom: S(0.005, 6), color: p.pink, pos: [0.022, 0.032, -0.044] },
      ...[[-0.012, 0.012], [0.013, 0.006], [0.0, 0.024], [-0.004, -0.002]].map(([x, z]) => ({ geom: S(0.0065, 6), color: p.dark, pos: [x, 0.04, z], scale: [1, 0.4, 1] })),
      { geom: new THREE.TorusGeometry(0.03, 0.0022, 3, 16, Math.PI), color: p.gold, pos: [0, 0.03, -0.006], rot: [Math.PI / 2, 0, 0] },
    ]);
  }

  makeItem(i) {
    const p = this.pal, mat = this.game.material(0, 'vertex');
    if (i === 0) {
      const hl = HEAD_D + 0.06;
      const geo = merged([
        { geom: new THREE.CylinderGeometry(0.014, 0.017, hl, 10), color: p.wood, pos: [0, 0, 0.06 - hl / 2], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.CylinderGeometry(0.02, 0.02, 0.1, 10), color: p.cloth1, pos: [0, 0, 0.005], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.CylinderGeometry(HEAD_R, HEAD_R, HEAD_L, 18), color: p.green, pos: [0, 0, -HEAD_D] },
        { geom: new THREE.CylinderGeometry(HEAD_R * 1.04, HEAD_R * 1.04, 0.022, 18), color: p.cream, pos: [0, HEAD_L / 2 - 0.011, -HEAD_D] },
        { geom: new THREE.CylinderGeometry(HEAD_R * 1.04, HEAD_R * 1.04, 0.022, 18), color: p.cream, pos: [0, -HEAD_L / 2 + 0.011, -HEAD_D] },
        ...[-1, 1].map(s => ({ geom: new THREE.TorusGeometry(HEAD_R * 1.03, 0.0035, 4, 20), color: p.gold, pos: [0, s * (HEAD_L / 2 - 0.03), -HEAD_D], rot: [Math.PI / 2, 0, 0] })),
        ...[-1, 1].map(s => ({ geom: new THREE.CylinderGeometry(HEAD_R * 0.6, HEAD_R * 0.6, 0.004, 14, 1, false, 0.35, Math.PI * 2 - 0.5), color: p.green, pos: [0, s * (HEAD_L / 2 + 0.001), -HEAD_D] })),
        { geom: new THREE.CylinderGeometry(0.019, 0.019, 0.012, 12), color: p.gold, pos: [0, 0, -0.05], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.TorusGeometry(0.03, 0.004, 4, 14), color: p.cloth1, pos: [0, -0.026, 0.075], rot: [0, Math.PI / 2, 0] },
      ]);
      const t = this.kit.thing(geo, mat, [0.4, 1.2, STAND - 0.1], [
        { type: 'capsule', r: 0.018, hh: hl / 2, pos: new V3(0, 0, 0.06 - hl / 2), quat: rx(Math.PI / 2) },
        { type: 'cyl', r: HEAD_R, hh: HEAD_L / 2, pos: new V3(0, 0, -HEAD_D) },
      ], { mat: 'wood', mass: 0.5 });
      this.tool = this.item(t, { kind: 'mallet', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.1 });
      return this.tool;
    }
    const col = [p.green, p.yellow, p.teal][(i - 1) % 3];
    const t = this.kit.thing(this._frogGeo(col), mat, [0, 1.2, -0.7], [{ type: 'box', hx: 0.033, hy: 0.017, hz: 0.04, pos: new V3(0, 0.018, 0), friction: 1.0, restitution: 0.05 }],
      { mat: 'rubber', mass: 0.06, ccd: true, linDamp: 0.05, angDamp: 0.6 });
    const it = this.item(t, { kind: 'frog', radius: 0.04, settleTime: 0.4 });
    (this.frogs ||= []).push(it);
    return it;
  }

  // the mallet stands on the tray; frogs wait on the log; the next one sits in the launcher's cup
  slotPos(i, n) {
    if (i === 0) { const v = super.slotPos(0, 1); v.y += 0.08; return v; }
    return this.kit.toWorld([0.3 + (i - 1) * 0.06, 1.1, -0.68]);
  }
  restQuat(it) { return it === this.tool ? this.kit.quatWorld([Math.PI / 2, 0, 0]) : this.kit.quatWorld([0, -0.4, 0]); }
  // only the mallet can be picked up: frogs go by launcher
  nearestItem(h) { const it = super.nearestItem(h); return it === this.tool ? it : null; }
  pointedItem(h) { const it = super.pointedItem(h); return it === this.tool ? it : null; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.launched = 0; this.settled = 0; this.onPads = 0; this.loaded = null; this.hop = null; this.fireT = -1;
    this.yaw = 0; this.th = TH_REST; this.steer = null; this.prevHead = null; this.heldSince = -1; this.lastTap = -9;
    this.results = [];
    for (const f of this.frogs) { f.wet = false; f.down = null; f.caught = false; f.body.setLinearDamping(0); f.body.setAngularDamping(0.6); }
    this.lastDown = null;
    this._poseLauncher(true);
    this.later(0.4, () => this._load());
    this.detail = '';
  }

  // ------------------------------------------------------------------ launcher geometry (booth-local)
  _beamQ(th = this.th) { return ry(this.yaw).multiply(rx(th)); }
  _beamPt(local, th = this.th) { return local.clone().applyQuaternion(this._beamQ(th)).add(new V3(P.x, P.y + AXLE, P.z)); }
  cupLocal(th = TH_REST) { return this._beamPt(new V3(0, 0.03, CUP_L), th); }
  padLocal() { return this._beamPt(new V3(0, 0.042, PAD_L), TH_REST); }
  knobLocal() { return KNOB.clone().applyQuaternion(ry(this.yaw)).add(P); }
  _w(v) { return v.clone().applyMatrix4(this.root.matrixWorld); }
  _poseLauncher(now = false) {
    const set = (thing, pos, q) => {
      const wp = this._w(pos), wq = this.rootQ.clone().multiply(q);
      if (now) { thing.body.setTranslation(wp, true); thing.body.setRotation(wq, true); thing.obj.position.copy(wp); thing.obj.quaternion.copy(wq); }
      else { thing.body.wakeUp(); thing.body.setNextKinematicTranslation(wp); thing.body.setNextKinematicRotation(wq); }
    };
    set(this.yoke, P, ry(this.yaw));
    set(this.beam, new V3(P.x, P.y + AXLE, P.z), this._beamQ());
  }
  // where the launcher sends a frog from its cup, for a launch speed s (booth-local)
  launchVel(s, yaw = this.yaw) { return new V3(-Math.sin(yaw) * Math.cos(EL), Math.sin(EL), -Math.cos(yaw) * Math.cos(EL)).multiplyScalar(s); }

  _load() {
    if (this.state !== 'play' || this.launched >= FROGS || this.loaded) return;
    const f = this.frogs[this.launched];
    if (!f || f.state !== 'rest') return;
    this.hop = { f, t: 0, from: f.position.clone() };
    this.game.audio?.play('ribbit', { pos: f.position });
  }

  // ------------------------------------------------------------------ per frame: steering, the frog hopping in
  tick(dt) {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.15) this.toTray(tool);
    if (this.state !== 'play') return;
    // steering: squeeze grip or trigger with a hand at the knob, then move the hand round the launcher
    const ang = h => { const l = this.kit.toLocal(h.pos); return Math.atan2(l.x - P.x, l.z - P.z); };
    if (this.steer) {
      const h = this.steer.h;
      if (!h.connected || h.up(this.steer.btn) || !(this.steer.btn === 'grip' ? h.gripOn : h.triggerOn)) this.steer = null;
      else {
        let d = ang(h) - this.steer.a0; d = Math.atan2(Math.sin(d), Math.cos(d));
        const y = clamp(this.steer.y0 + d, -YAW_MAX, YAW_MAX);
        if (Math.abs(y - this.yaw) > 0.02) { this.game.audio?.play('creak', { pos: this._w(P), strength: 0.15 }); }
        this.yaw = y;
      }
    } else {
      for (const h of this.game.input.hands) {
        const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
        if (!btn || (h.held && h.held !== tool) || (h.held === tool && btn === 'grip')) continue;
        if (this.kit.toLocal(h.pos).distanceTo(this.knobLocal()) > 0.11) continue;
        this.steer = { h, btn, a0: ang(h), y0: this.yaw };
        h.pulse(0.25, 25);
      }
    }
    // the next frog hops from the log into the cup
    if (this.hop) {
      const hp = this.hop; hp.t += dt;
      const k = clamp(hp.t / 0.35, 0, 1), to = this._w(this.cupLocal());
      const p = new V3().lerpVectors(hp.from, to, k); p.y += Math.sin(k * Math.PI) * 0.12;
      hp.f.rest(p, this.rootQ.clone().multiply(ry(this.yaw)));
      if (k >= 1) { this.loaded = hp.f; this.hop = null; }
    } else if (this.loaded) {
      this.loaded.rest(this._w(this.cupLocal()), this.rootQ.clone().multiply(ry(this.yaw)));
    }
  }

  // ------------------------------------------------------------------ physics rate: turntable, beam, the strike, water
  headLocal(out = new V3()) {
    const b = this.tool.body, t = b.translation(), r = b.rotation();
    return out.set(0, 0, -HEAD_D).applyQuaternion(new Q(r.x, r.y, r.z, r.w)).add(new V3(t.x, t.y, t.z)).applyMatrix4(this.inv);
  }
  headVel(out = new V3()) {
    const it = this.tool;
    const a = new V3(0, 0, -HEAD_D).applyQuaternion(it.to.q).add(it.to.p);
    const b = new V3(0, 0, -HEAD_D).applyQuaternion(it.from.q).add(it.from.p);
    return out.copy(a.sub(b)).multiplyScalar(1 / it.fdt).applyQuaternion(this.invQ);
  }
  ttPads(t = null) {
    const TT = this.L.tt;
    if (!TT) return [];
    const A = t == null ? this.ttA : this.ttA + TT.w * (t - this.game.phys.time);
    return [0, 1, 2].map(i => { const a = i / 3 * Math.PI * 2 - A; return { x: TT.x + Math.cos(a) * TT.R, z: TT.z + Math.sin(a) * TT.R, r: TT.r, pts: 28, name: 'turntable pad', tt: i }; });
  }
  // the drifting raft (now, or at a physics time): one rectangle, and the points along it a player would aim at
  logX(t = this.game.phys.time) { const G = this.L.log; return G ? G.amp * Math.sin(2 * Math.PI * t / G.period) : 0; }
  logPads(t = this.game.phys.time) {
    const G = this.L.log;
    if (!G) return [];
    const x = this.logX(t);
    return [{ x, z: G.z, hx: G.w / 2, hz: G.len / 2, r: 0.15, pts: 28, name: 'raft', log: 0, rect: true, top: WATER_Y + 0.052 }];
  }
  goldAt(t = this.game.phys.time) {
    if (this.L.log) return { x: this.logX(t), z: this.L.log.z, r: this.L.gold.r, top: WATER_Y + 0.068, moving: true };
    return this.goldStatic;
  }
  get gold() { return this.goldAt(); }
  // is a point (booth-local) on this pad, with a margin (negative = well inside)
  inPad(p, l, m = 0) { return p.rect ? Math.abs(l.x - p.x) < p.hx + m && Math.abs(l.z - p.z) < p.hz + m : Math.hypot(l.x - p.x, l.z - p.z) < p.r + m; }
  movingPads(t) { return [...this.ttPads(t), ...this.logPads(t ?? this.game.phys.time)]; }

  _step(dt) {
    // turntable and log (always moving, even between turns)
    const TT = this.L.tt;
    if (TT) {
      this.ttA += TT.w * dt;
      this.turntable.body.wakeUp();
      this.turntable.body.setNextKinematicTranslation(this._w(new V3(TT.x, WATER_Y + 0.012, TT.z)));
      this.turntable.body.setNextKinematicRotation(this.rootQ.clone().multiply(ry(this.ttA)));
    }
    if (this.logThing) {
      this.logThing.body.wakeUp();
      this.logThing.body.setNextKinematicTranslation(this._w(new V3(this.logX(this.game.phys.time + dt), WATER_Y, this.L.log.z)));
      this.logThing.body.setNextKinematicRotation(this.rootQ);
    }
    // beam flip
    if (this.fireT >= 0) {
      this.fireT += dt;
      const t = this.fireT;
      this.th = t < 0.045 ? TH_REST + (TH_FIRE - TH_REST) * (t / 0.045) : TH_FIRE + (TH_REST - TH_FIRE) * clamp((t - 0.2) / 0.5, 0, 1);
      if (t > 0.75) { this.fireT = -1; this.th = TH_REST; }
    }
    this._poseLauncher();
    // frogs in the water sink slowly; note where each first comes down
    for (const f of this.frogs || []) {
      if (f.state !== 'flying' || f.wet) continue;
      const l = this._local(f.position.clone());
      if (!f.down && l.y < WATER_Y + 0.05 && f.body.linvel().y < 0) { f.down = l.clone(); this.lastDown = { at: l.clone(), n: f.throwN }; }
      // soft pads: a frog that comes down well inside a pad is caught (one near the rim can still slide off)
      if (!f.caught && l.y < WATER_Y + 0.15) {
        const pad = this._padUnder(l, -0.03);
        if (pad && l.y < (pad.top ?? WATER_Y + 0.012) + 0.07) { f.caught = true; f.body.setLinearDamping(14); f.body.setAngularDamping(10); this.game.audio?.play('squeak', { pos: f.position, strength: 0.4 }); }
      }
      if (l.y < WATER_Y + 0.004 && Math.abs(l.x) < TANK.x && l.z < TANK.z0 && l.z > TANK.z1 && !this._onSomething(l)) {
        f.wet = true;
        f.body.setLinearDamping(9); f.body.setAngularDamping(6);
        const wp = this._w(new V3(l.x, WATER_Y + 0.01, l.z));
        this.game.audio?.play('splash', { pos: wp, strength: 0.6 });
        this.game.fx?.burst?.('splash', wp, this.pal.white);
      }
    }
    // the mallet against the pad
    if (this.tool?.state !== 'held') { this.prevHead = null; this.heldSince = -1; return; }
    const now = this.game.phys.time;
    if (this.heldSince < 0) this.heldSince = now;
    const cur = this.headLocal(), prev = this.prevHead;
    this.prevHead = cur;
    if (!prev || this.state !== 'play' || this.fireT >= 0 || now - this.heldSince < 0.2) return;
    const C = this.padLocal(), plane = C.y + HEAD_R;
    if (!(prev.y > plane && cur.y <= plane)) return;
    const s = (prev.y - plane) / Math.max(1e-6, prev.y - cur.y);
    const hit = new V3().lerpVectors(prev, cur, s).sub(C).applyQuaternion(ry(-this.yaw));
    if (Math.abs(hit.x) > PAD_R + 0.025 || Math.abs(hit.z) > PAD_R + 0.025) return;
    this._fire(this.headVel(), hit.x);
  }
  _local(v) { return v.applyMatrix4(this.inv); }
  _padUnder(l, margin = 0) {
    for (const p of [this.gold, ...this.movingPads(), ...this.pads]) if (this.inPad(p, l, margin)) return p;
    return null;
  }
  _onSomething(l) {
    for (const p of [this.gold, ...this.movingPads(), ...this.pads]) if (this.inPad(p, l, 0.02)) return true;
    return false;
  }

  _fire(vel, side) {
    const v = vel.length(), down = clamp(-vel.y / Math.max(1e-6, v), 0, 1);
    const veff = v * clamp(0.4 + 0.6 * down / 0.8, 0.4, 1);
    this.fireT = 0;
    const padW = this._w(this.padLocal());
    this.game.audio?.play('thunk', { pos: padW, strength: clamp(v / 7, 0.3, 1) });
    this.tool.hand?.pulse(clamp(0.4 + v / 12, 0.4, 0.9), 50);
    const f = this.loaded;
    if (!f) return;
    const s = launchSpeed(veff);
    const yaw = this.yaw - side * NUDGE;
    const pos = this._w(this.cupLocal().add(new V3(0, 0.012, 0)));
    const vw = this.launchVel(s, yaw).applyQuaternion(this.rootQ);
    this.loaded = null;
    f.wet = false; f.caught = false; f.down = null; f.body.setLinearDamping(0); f.body.setAngularDamping(0.6);
    this.launch(f, pos, vw, this.rootQ.clone().multiply(ry(yaw)), new V3(-1.2, 0, 0).applyQuaternion(this.rootQ.clone().multiply(ry(yaw))));
    this.launched++;
    this.log.push({ ev: 'fire', v: +v.toFixed(2), down: +down.toFixed(2), s: +s.toFixed(2), yaw: +(yaw * 180 / Math.PI).toFixed(1), side: +(side * 100).toFixed(1), t: this.turnTime });
    this.game.audio?.play('boing', { pos, strength: clamp(s / S_MAX, 0.3, 1) });
    if (this.launched < FROGS) this.later(1.0, () => this._load());
  }

  // ------------------------------------------------------------------ scoring
  afterThrow(item) {
    if (item === this.tool) return;
    const l = this._local(item.position.clone());
    let where = null;
    if (!item.wet && l.y > WATER_Y - 0.01 && l.y < WATER_Y + 0.12) {
      const G = this.gold;
      if (Math.hypot(l.x - G.x, l.z - G.z) < G.r + 0.01) where = 'gold';
      else for (const p of [...this.movingPads(), ...this.pads]) if (this.inPad(p, l, 0.012)) { where = p; break; }
    }
    this.settled++;
    const dn = item.down || l;
    this.log.push({ ev: 'land', x: +dn.x.toFixed(2), z: +dn.z.toFixed(2), gx: +this.gold.x.toFixed(2), gz: +this.gold.z.toFixed(2), wet: !!item.wet, on: where === 'gold' ? 'gold' : where?.pts || 0, t: this.turnTime });
    const at = this._w(new V3(l.x, WATER_Y + 0.25, l.z));
    if (where === 'gold') {
      this.makeAce(at);
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.game.audio?.play('ribbit', { pos: at, strength: 1 });
      this.detail = 'On the golden lotus!';
      this.clear();
      return;
    }
    if (where) {
      this.onPads++;
      this.award(where.pts, where.name, at);
      this.game.audio?.play('ribbit', { pos: at });
    } else this.game.fx?.say?.(item.wet ? ['Splash!', 'Plop!', 'Swim, froggy!'][this.settled % 3] : 'Missed the pads', at);
    this.results.push(where ? where.pts : 0);
    if (this.settled >= FROGS) {
      if (this.onPads === FROGS) this.award(Math.min(9, 99 - this.points), 'all three on pads!', at);
      this.clear();
    }
    this.detail = `${this.onPads} of ${this.settled} frogs on pads`;
  }

  finish() { this.steer = null; super.finish(); }
  aimTargets() { return [this._w(new V3(this.gold.x, this.gold.top, this.gold.z)), ...this.pads.map(p => this._w(new V3(p.x, WATER_Y, p.z)))]; }

  // ------------------------------------------------------------------ a scripted player
  // Mallet in the right hand. For each frog: pick a pad, turn the launcher with the left hand at the knob, work out how
  // hard to hit for that distance, and chop down on the pad. Errors in turn, hit speed and where on the pad by skill.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd);
    const E = { yaw: bySkill(skill, BOT.yaw), speed: bySkill(skill, BOT.speed), side: bySkill(skill, BOT.side), lead: clamp(bySkill(skill, BOT.lead), 0, 1), learn: clamp(bySkill(skill, BOT.learn), 0, 1) };
    const ready = this.kit.toWorld([0.16, 1.3, STAND - 0.15]), qUp = this.kit.quatWorld([0.9, 0, 0]);
    await d.grab('right', this.tool, ready);
    await d.move('right', ready, 0.2, qUp);
    let feel = 1, aimD = 0;              // the bot's feel for how hard to hit, tuned after each frog
    while (alive() && this.launched < FROGS) {
      while (alive() && !this.loaded) await d.wait('right', 0.1);
      if (!alive()) break;
      // choose a target: practised players go for the lotus, others for a pad they think they can reach
      const pick = arr => arr[Math.floor(rnd() * arr.length)];
      const of = pts => this.pads.filter(p => p.pts === pts && !p.center);
      const mid = of(24).length ? of(24) : this.movingPads(), moves = this.movingPads();
      let tgt;
      const r = rnd();
      if (skill >= 0.8) tgt = this.gold;                                         // aiming at the lotus: the pad round it is a safe miss
      else if (skill < 0.4) tgt = r < 0.6 ? pick(of(18)) : r < 0.93 ? pick(mid) : this.gold;
      else if (r < 0.36) tgt = this.gold;
      else if (r < 0.58) tgt = pick(of(33).length ? of(33) : mid);
      else if (r < 0.7) tgt = pick(moves.length ? moves : mid);
      else tgt = pick(mid);
      const moving = tgt.moving || tgt.tt != null || tgt.log != null;
      // where it will be when the frog lands (better players lead the turntable)
      const yawFor = (x, z) => Math.atan2(-(x - P.x), -(z - P.z));
      const plan = (x, z) => {
        const yaw = clamp(yawFor(x, z), -YAW_MAX, YAW_MAX);
        const cup = new V3(P.x, P.y + AXLE, P.z).add(new V3(0, 0.03, CUP_L).applyQuaternion(ry(yaw).multiply(rx(TH_REST))));
        const D = Math.hypot(x - cup.x, z - cup.z), dy = cup.y + 0.012 - (WATER_Y + 0.02);
        const s2 = 9.81 * D * D / (2 * Math.cos(EL) ** 2 * (D * Math.tan(EL) + dy));
        const s = Math.sqrt(Math.max(0.1, s2));
        return { yaw, s, x, z, T: D / (s * Math.cos(EL)) };
      };
      let pl = plan(tgt.x, tgt.z);
      if (moving) {
        // where it will be when the frog lands, ~2.2 s to steer and swing plus the flight (kids don't lead it)
        const at = this.game.phys.time + (pl.T + 2.2) * E.lead;
        const there = tgt.tt != null ? this.ttPads(at)[tgt.tt] : tgt.log != null ? this.logPads(at).find(q => q.log === tgt.log) : this.goldAt(at);
        pl = plan(there.x, there.z);
      }
      const yawGoal = clamp(pl.yaw + E.yaw * g(), -YAW_MAX, YAW_MAX);
      if (Math.abs(yawGoal - this.yaw) > 0.012) await this.botSteer(d, yawGoal);
      if (!alive()) break;
      // learn from the last frog: it came down short or long of where we meant it to
      if (this.lastDown && this.lastDown.n === this.launched && aimD) {
        const c = this.cupLocal(), got = Math.hypot(this.lastDown.at.x - c.x, this.lastDown.at.z - c.z);
        if (got > 0.2) feel *= Math.pow(clamp(aimD / got, 0.6, 1.6), E.learn / (2 * GAMMA));
      }
      const cupNow = this.cupLocal();
      aimD = Math.hypot(pl.x - cupNow.x, pl.z - cupNow.z);
      const vHit = hitFor(pl.s) * feel * (1 + E.speed * g());
      await d.wait('right', 0.2 + rnd() * 0.3);
      await this.botStrike(d, vHit, E.side * g());
      await d.move('right', ready, 0.4, qUp);
      // watch it land
      let w = 0;
      while (alive() && this.frogs.some(f => f.state === 'flying') && w < 5) { await d.wait('right', 0.1); w += 0.1; }
    }
  }

  async botSteer(d, yawGoal) {
    const k0 = this._w(this.knobLocal());
    await d.move('left', k0, 0.45);
    await d.set('left', 'grip', 1);
    await d.wait('left', 0.06);
    const y0 = this.yaw, dur = 0.25 + Math.abs(yawGoal - y0) * 0.8;
    await d.custom('left', (h, t) => {
      const k = Math.min(1, t / dur), e = k * k * (3 - 2 * k);
      const y = y0 + (yawGoal - y0) * e;
      h.pos.copy(this._w(KNOB.clone().applyQuaternion(ry(y)).add(P)));
      h.aimPos.copy(h.pos);
      return k >= 1 && t > dur + 0.05;
    });
    await d.set('left', 'grip', 0);
    await d.move('left', this.kit.toWorld([-0.25, 1.05, STAND - 0.1]), 0.35);
  }

  // A short chop: the head swings round the elbow and meets the pad going down at speed v, `side` m off its centre line.
  async botStrike(d, v, side) {
    const aHit = -0.3, Rf = 0.28, Rh = Rf + HEAD_D, D = 0.8;
    const dir = a => new V3(0, Math.sin(a), -Math.cos(a));
    const C = this.padLocal(), xAx = new V3(1, 0, 0).applyQuaternion(ry(this.yaw));
    const T = C.clone().addScaledVector(xAx, side).add(new V3(0, HEAD_R, 0));
    const Eb = T.clone().addScaledVector(dir(aHit), -Rh);
    const pose = a => ({ p: this._w(Eb.clone().addScaledVector(dir(a), Rf)), q: this.rootQ.clone().multiply(rx(a)) });
    const a0 = aHit + D, w = Math.max(0.5, v) / Rh, dur = Math.PI * D / w;
    const s = pose(a0);
    await d.move('right', s.p, 0.45, s.q);
    await d.custom('right', (h, t) => {
      const k = Math.min(t, dur);
      const a = a0 - (w * dur / Math.PI) * (1 - Math.cos(Math.PI * k / dur));
      const ps = pose(a);
      h.pos.copy(ps.p); h.quat.copy(ps.q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return t >= dur + 0.04;
    });
  }
}

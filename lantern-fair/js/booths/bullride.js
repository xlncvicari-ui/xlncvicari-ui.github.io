// MECHANICAL BULL (a thrill ride: it moves you; opt-in with the Motion games setting, and a warning sign stands by it).
// A padded carnival bull on a brass pedestal in a ring of soft cushions. Stand over the saddle, take the rope handle
// (squeeze the grip): the bull starts gently, then bucks, rocks, dips and swings round, wilder over 45 seconds. You are
// carried with the saddle, so the fair tips and turns round you. Your balance is your head: keep it under the real sky
// (when the bull tips left, lean right; when the nose dips, lean back) and a touch into each lurch. Keep the free arm up
// like a rider and the margin is wider. A bubble level on the bull's neck shows it: keep the dot in the green middle.
// Out of balance for too long, or let go of the handle, and you're thrown: a short fade and you're back on your feet
// on the padded ring, the bull at rest. Let go of everything at any time to stop the same gentle way.
// Real-life trick (rodeo and bull riding): sit deep, chin down, move your upper body against the buck instead of
// stiffening, and use the free arm as a counterweight, high and loose. Watch the bull's head: the buck follows it.
// Comfort (see _ride.js): tilt at most 25 degrees a second and 24 degrees in all, spins at most 25 degrees a second,
// no jerks (every move eases in and out), comfort edges on, and it always starts gentle.
// Points: 99 x (0.6 x seconds on / 45 + 0.4 x seconds in clean balance / 45). ACE: ride the full 45 s, wildest stretch
// included, without the meter ever dipping into the red.
// Layouts: GENTLE CALF (soft rocking, small swings round), RODEO (proper bucks, half-turn swings), WILD BULL (big bucks,
// dips and wide swings, bucks coming quicker).
import { THREE, V3, clamp, rng } from '../core/util.js';
import { ThrillRide, bump, ease } from './_ride.js';

const STAND = 0.3, ROUND = 45, PIV_Y = 0.55;
const LAYOUTS = [
  { name: 'Gentle Calf', a0: 0.13, a1: 0.26, spin: 0.22, gap: [3.2, 2.2], dip: 0.03, lurch: 0.06, tol: 0.088 },
  { name: 'Rodeo', a0: 0.17, a1: 0.34, spin: 0.45, gap: [2.8, 1.8], dip: 0.06, lurch: 0.1, tol: 0.09 },
  { name: 'Wild Bull', a0: 0.2, a1: 0.42, spin: 0.7, gap: [2.4, 1.4], dip: 0.1, lurch: 0.14, tol: 0.088, red: 0.4 },
];

export default class MechanicalBull extends ThrillRide {
  static info = {
    id: 'bullride', name: 'Mechanical Bull', icon: 'bull', thrill: true,
    how: 'Motion ride! Grip the handle and lean against the bucks. Keep the dot in the middle for 45 s.', ace: 'Ride all 45 s and never go into the red',
    tip: 'Squeeze the grip on the rope handle. Lean the other way when the bull tips, keep your free arm up. Let go to stop.',
    items: 0, shell: { w: 3.6, d: 3.2, walls: false, back: false, counter: false, floor: false }, wrap: 1.8,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0], C = c => new THREE.Color(c);
    this.ROUND = ROUND; this.RED = L.red ?? 0.5; this.LEVER = 0.55; this.INERTIA = 0.05; this.TOL = L.tol;
    this.BOT = { lag: [0.34, 0.21, 0.15], gain: [0.74, 0.88, 0.94], noise: [0.045, 0.03, 0.025], lapse: [0.12, 0.045, 0.026], drift: [0.18, 0.12, 0.09], tau: [0.24, 0.15, 0.1], arm: [0.3, 0.7, 0.95] };
    // the bucks: a fixed seeded order per layout (the same ride for everyone), quicker as the clock runs
    const r = rng(4400 + this.variant * 17); this.bucks = [];
    for (let t = 3.5; t < ROUND - 1; ) { this.bucks.push({ t, s: r() < 0.6 ? 1 : -1, side: r() * 2 - 1, d: 1.9 + r() * 0.5 }); t += L.gap[0] + (L.gap[1] - L.gap[0]) * (t / ROUND) + r() * 0.5; }
    this.ph = [r() * 6, r() * 6, r() * 6, r() * 6];
    // ---- the ring: soft cushions round an octagon, a blue mat, a cream circle where the bull stands
    k.box(4.2, 0.04, 4.2, [0, 0.02, STAND - 0.3], p.blue, { shade: 0.05 });
    k.cyl(1.25, 1.25, 0.05, [0, 0.045, STAND - 0.3], p.cream, { seg: 32, ground: false });
    k.cyl(1.05, 1.05, 0.052, [0, 0.047, STAND - 0.3], C(p.blue).multiplyScalar(1.1), { seg: 32, ground: false });
    for (let i = 0; i < 16; i++) {
      const a = (i + 0.5) / 16 * Math.PI * 2, R = 1.95, x = Math.sin(a) * R, z = STAND - 0.3 + Math.cos(a) * R;
      if (Math.cos(a) > 0.8) continue;                          // an opening at the front where you step in
      k.box(0.78, 0.34, 0.36, [x, 0.2, z], C(i % 2 ? p.cloth1 : p.cloth2).multiplyScalar(0.94 + (i % 3) * 0.03), { rot: [0, a, 0], shade: 0.15 });
      k.box(0.8, 0.05, 0.38, [x, 0.39, z], p.cream, { rot: [0, a, 0] });
    }
    // the pedestal: a brass-banded drum with bolts the bull turns on
    k.cyl(0.32, 0.4, 0.3, [0, 0.2, STAND], p.metal, { seg: 20 });
    k.torus(0.37, 0.02, [0, 0.12, STAND], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 28 });
    k.torus(0.33, 0.018, [0, 0.33, STAND], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 28 });
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; k.sphere(0.016, [Math.sin(a) * 0.37, 0.22, STAND + Math.cos(a) * 0.37], p.gold, { seg: 6 }); }
    // ---- the gate over the ring: carved posts with brass bands, a striped canvas header, a bulb marquee, a rope swag
    const gz = -1.55;
    for (const s of [-1, 1]) {
      k.cyl(0.08, 0.1, 3.0, [s * 1.75, 1.5, gz], p.post, { seg: 10, collide: true, mat: 'wood' });
      for (let j = 0; j < 4; j++) k.cyl(0.095, 0.095, 0.05, [s * 1.75, 0.6 + j * 0.6, gz], p.gold, { seg: 10 });
      k.sphere(0.12, [s * 1.75, 3.08, gz], p.gold, { seg: 12 });
      k.cone(0.06, 0.18, [s * 1.75, 3.27, gz], p.cloth1, { seg: 8 });
    }
    k.stripes(3.3, 0.5, 0.06, 11, [0, 2.72, gz], [p.cloth1, p.cloth2]);
    k.box(3.42, 0.06, 0.1, [0, 2.45, gz], p.trim); k.box(3.42, 0.06, 0.1, [0, 3.0, gz], p.trim);
    for (let i = 0; i < 15; i++) k.sphere(0.035, [-1.55 + i * 0.22, 2.36, gz + 0.04], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 8 });
    for (let i = 0; i < 12; i++) { const t0 = i / 12, t1 = (i + 1) / 12, y = t => 2.2 - Math.sin(t * Math.PI) * 0.25; k.box(3.5 / 12, 0.02, 0.02, [-1.75 + 3.5 * (t0 + t1) / 2, (y(t0) + y(t1)) / 2, gz + 0.08], p.cream, { rot: [0, 0, Math.atan2(y(t1) - y(t0), 3.5 / 12)] }); }
    // ---- behind: a striped tent wall, hay bales, barrels, a lantern string: a little rodeo corner
    const bz = -2.9;
    for (let i = 0; i < 14; i++) k.box(0.3, 2.3 + (i % 2) * 0.12, 0.05, [-2.0 + i * 0.3 + 0.15, 1.15, bz - (i % 2) * 0.03], C(i % 2 ? p.cloth1 : p.cloth2).multiplyScalar(0.95 + (i % 3) * 0.025), { shade: 0.2 });
    for (let i = 0; i <= 14; i++) k.cone(0.15, 0.3, [-2.1 + i * 0.3, 2.45, bz - 0.02], i % 2 ? p.cloth2 : p.cloth1, { seg: 4, rot: [Math.PI, Math.PI / 4, 0] });
    for (const [x, z, y] of [[-1.5, -2.45, 0.22], [-1.0, -2.5, 0.22], [-1.25, -2.45, 0.62], [1.45, -2.4, 0.22]]) {
      k.box(0.5, 0.42, 0.34, [x, y, z], C(p.yellow).multiplyScalar(0.86 + (x * 10 % 3) * 0.03), { shade: 0.2 });
      for (const o of [-0.12, 0.12]) k.box(0.505, 0.425, 0.02, [x + o, y, z], p.cream, { rot: [0, Math.PI / 2, 0], scale: [0.7, 1, 1] });
    }
    for (const [x, z] of [[2.1, -2.2], [1.95, -1.9]]) { k.cyl(0.2, 0.18, 0.55, [x, 0.28, z], p.wood, { seg: 14 }); for (const y of [0.12, 0.44]) k.torus(0.2, 0.012, [x, y, z], p.metal, { rot: [Math.PI / 2, 0, 0], seg: 20 }); }
    for (let i = 0; i < 9; i++) k.sphere(0.05, [-1.9 + i * 0.48, 2.62 - Math.sin(i / 8 * Math.PI) * 0.2, bz + 0.25], i % 2 ? p.bulb : p.accent, { glow: true, seg: 10 });
    // the clock: a brass tube on the gate; its glowing fill runs down as the ride goes
    k.box(1.3, 0.07, 0.06, [0, 2.12, gz + 0.06], p.dark); for (const s of [-1, 1]) k.sphere(0.05, [s * 0.67, 2.12, gz + 0.06], p.gold, { seg: 10 });
    this.clockMat = new THREE.MeshBasicMaterial({ color: p.gold });
    this.clock = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.04, 0.03).translate(0.62, 0, 0), this.clockMat); this.clock.position.set(-0.62, 2.12, gz + 0.09); this.root.add(this.clock);
    this.buildWarning(1.6, 1.1, -0.55);
    // ---- the bull (moves): a padded body, a big head with horns, a leather saddle with brass studs, the rope handle
    this.makeRide([0, PIV_Y, STAND]);
    const rk = this.rk, hide = C(p.deck).multiplyScalar(0.55), hideD = C(p.deck).multiplyScalar(0.42);
    rk.sphere(0.3, [0, 0.12, -0.02], hide, { scale: [1, 0.85, 2.05], seg: 20 });
    rk.sphere(0.26, [0, 0.2, -0.42], hide, { scale: [1.05, 1, 1], seg: 18 });          // the shoulders' hump
    rk.sphere(0.2, [0, 0.27, -0.78], hide, { scale: [0.95, 1, 1.1], seg: 18 });         // the head
    rk.cyl(0.11, 0.13, 0.16, [0, 0.2, -0.95], p.cream, { rot: [Math.PI / 2 - 0.3, 0, 0], seg: 14 });   // the muzzle
    for (const s of [-1, 1]) {
      rk.sphere(0.025, [s * 0.05, 0.17, -1.03], hideD, { seg: 8 });                      // nostrils
      rk.sphere(0.03, [s * 0.14, 0.33, -0.88], p.dark, { seg: 8 });                      // eyes
      rk.cone(0.05, 0.3, [s * 0.27, 0.42, -0.76], p.cream, { rot: [0, 0, -s * 1.15], seg: 10 });
      rk.sphere(0.022, [s * 0.4, 0.5, -0.76], p.gold, { seg: 8 });                       // brass horn tips
      rk.sphere(0.07, [s * 0.18, 0.4, -0.7], hideD, { scale: [1.4, 0.5, 0.8], seg: 8 });   // ears
      for (const z of [-0.3, 0.3]) rk.cyl(0.06, 0.05, 0.3, [s * 0.15, -0.18, z], hideD, { seg: 10 });   // stubby legs to the plate
      for (let i = 0; i < 3; i++) rk.box(0.012, 0.22, 0.09, [s * 0.305, 0.0, -0.12 + i * 0.12], i % 2 ? p.cloth2 : p.cloth1, {});   // the blanket's tassels
    }
    rk.cyl(0.36, 0.36, 0.05, [0, -0.33, 0], p.metal, { seg: 22 });                       // the turning plate
    rk.torus(0.36, 0.014, [0, -0.31, 0], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 26 });
    rk.sphere(0.3, [0, 0.28, 0.04], p.cloth1, { scale: [0.9, 0.25, 1.1], seg: 18 });          // the saddle seat, a raised cantle behind
    rk.sphere(0.14, [0, 0.33, 0.3], C(p.cloth1).multiplyScalar(0.85), { scale: [1.5, 0.6, 0.6], seg: 12 });
    rk.box(0.7, 0.03, 0.62, [0, 0.18, 0.02], p.cloth2, { rot: [0, 0, 0] });              // the blanket
    rk.box(0.72, 0.02, 0.58, [0, 0.196, 0.02], p.cloth1, { scale: [1, 1, 0.92] });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; rk.sphere(0.016, [Math.cos(a) * 0.27, 0.29, 0.04 + Math.sin(a) * 0.33], p.gold, { seg: 6 }); }
    rk.cyl(0.04, 0.05, 0.12, [0, 0.4, -0.26], p.wood, { seg: 10 });                     // the horn the handle rope ties to
    rk.torus(0.09, 0.016, [0, 0.5, -0.26], p.cream, { rot: [0, 0, 0], seg: 18 });        // the rope loop
    rk.cyl(0.022, 0.022, 0.2, [0, 0.47, -0.26], p.gold, { rot: [0, 0, Math.PI / 2], seg: 10 });   // the brass grip bar
    rk.cyl(0.018, 0.012, 0.45, [0, 0.12, 0.62], hideD, { rot: [-1.1, 0, 0], seg: 6 });   // the tail
    rk.sphere(0.045, [0, -0.08, 0.82], hideD, { seg: 8 });
    this.handles = [new V3(0, 0.47, -0.26)];
    this.gaugeAt = [0, 0.5, -0.62];
    this.startLine = 'Ride it! Lean against each buck, free arm up.';
    this.finishRide();
  }

  // the pose the bull heads for at ride time t (the comfort limiter smooths it)
  target(t, o) {
    const L = this.L, ph = this.ph, r = ease(t / 4) * (0.35 + 0.65 * clamp(t / ROUND, 0, 1)), A = L.a0 + (L.a1 - L.a0) * clamp(t / ROUND, 0, 1);
    let pitch = 0, lurch = 0, dip = 0;
    for (const b of this.bucks) {
      const u = (t - b.t) / b.d; if (u < 0) break; if (u >= 1) continue;
      const w = bump(u), back = Math.sin(u * Math.PI * 2);     // a buck: the nose dips then rears (or the other way)
      pitch += b.s * A * (0.75 * w - 0.35 * back); lurch += b.side * L.lurch * w; dip += L.dip * w;
    }
    o.roll = r * A * 0.75 * (0.6 * Math.sin(t * 1.45 + ph[0]) + 0.4 * Math.sin(t * 2.3 + ph[1])) + lurch * 0.6;
    o.pitch = r * pitch + r * A * 0.15 * Math.sin(t * 1.1 + ph[2]);
    o.yaw = r * L.spin * Math.sin(t * 0.42 + ph[3]);
    o.x = r * lurch * 0.6; o.y = -r * dip; o.z = r * 0.04 * Math.sin(t * 1.3);
  }
  rideTick(t) { this.clock.scale.x = Math.max(0.01, 1 - t / ROUND); if (t > ROUND - 10) this.clockMat.color.set(this.pal.red); }
  setupRide() { this.clock.scale.x = 1; this.clockMat.color.set(this.pal.gold); }
  score() {
    const on = clamp(this.endT, 0, ROUND), done = this.why === 'done';
    const pts = 99 * (0.6 * (on / ROUND) ** 0.75 + 0.4 * clamp(this.clean / ROUND, 0, 1));
    const ace = done && !this.red;
    return { pts, ace, label: done ? 'rode it out!' : '', detail: `${done ? 'all 45 s' : on.toFixed(1) + ' s on'}, ${Math.round(100 * this.clean / ROUND)}% clean${ace ? ', never in the red!' : ''}` };
  }
}

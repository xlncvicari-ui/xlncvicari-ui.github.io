// ROCKET RODEO (a thrill ride: it moves you; opt-in with the Motion games setting, and a warning sign stands by it).
// A chrome-and-gold toy rocket hovers over an Art Deco launch pad, tethered by a cable to a stepped pylon. Stand astride
// its saddle and take a handlebar (squeeze the grip, either hand): the show begins. The rocket bobs gently, then its
// little thrusters fire in bursts, one side at a time, shoving it the other way and tipping it. You always see a burst
// coming: that nozzle glows first (teal, then gold) for most of a second. Lean INTO each burst, toward the glowing
// nozzle (it is the side that lifts), and you stay settled; lean late and your balance slips. Keep your free arm up
// for a wider margin. A bubble level on the dash shows it: keep the dot in the green middle. Out of balance too long,
// or let go of the bars, and the rocket sets you down: a short fade and you're on the pad. Let go any time to stop.
// Real-life trick (riding a bucking ride, standing on a moving train): read the warning, shift your weight before the
// shove instead of after it, and keep your hips loose so your head stays still.
// Comfort (see _ride.js): no spins, tilt at most 25 degrees a second and 24 in all, shoves eased in and out within
// 0.4 m, comfort edges on, and the show starts with a calm hover. Mars: the low gravity changes nothing here.
// Points: 99 x (0.6 x (seconds on / 40) ^ 0.6 + 0.4 x seconds in clean balance / 40). ACE: ride out the whole show
// without the meter ever dipping into the red.
// Layouts: GENTLE HOVER (soft bursts, well spaced), LIVELY BURSTS (stronger, quicker), WILD SHOW (the strongest, and
// now and then two nozzles fire one after the other).
import { THREE, V3, clamp, rng } from '../core/util.js';
import { ThrillRide, bump, ease } from './_ride.js';

const STAND = 0.3, ROUND = 40, PIV_Y = 0.6, WARN = 0.9, BURST = 2.2;
const DIRS = [[1, 0], [-1, 0], [0, -1], [0, 1]];                 // nozzles: right, left, nose, tail (where they point)
const NOZ = [[0.27, 0.02, -0.05], [-0.27, 0.02, -0.05], [0, 0.0, -0.86], [0, 0.0, 0.8]];
const LAYOUTS = [
  { name: 'Gentle Hover', gap: [3.8, 3.0], tilt: 0.21, shove: 0.18, combo: 0, tol: 0.075 },
  { name: 'Lively Bursts', gap: [3.3, 2.5], tilt: 0.25, shove: 0.22, combo: 0, tol: 0.083 },
  { name: 'Wild Show', gap: [3.0, 2.2], tilt: 0.3, shove: 0.26, combo: 0.3, tol: 0.077, red: 0.4 },
];

export default class RocketRodeo extends ThrillRide {
  static info = {
    id: 'rocketrodeo', name: 'Rocket Rodeo', icon: 'rocket', thrill: true,
    how: 'Motion ride! Grip a handlebar. A nozzle glows before it fires: lean toward it.', ace: 'Ride out the whole show, never in the red',
    tip: 'Squeeze a grip on a handlebar. Watch the nozzles: lean toward the glowing one before it fires. Let go to stop.',
    items: 0, shell: { w: 3.6, d: 3.2, walls: false, back: false, counter: false, floor: false }, wrap: 1.8,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0], C = c => new THREE.Color(c);
    this.ROUND = ROUND; this.RED = L.red ?? 0.5; this.LEVER = 0.55; this.INERTIA = 0.04; this.TOL = L.tol;
    this.BOT = { lag: [0.34, 0.21, 0.15], gain: [0.74, 0.88, 0.94], noise: [0.045, 0.03, 0.025], lapse: [0.12, 0.045, 0.026], drift: [0.18, 0.12, 0.09], tau: [0.24, 0.15, 0.1], arm: [0.3, 0.7, 0.95], antic: [0, 0.35, 0.7] };
    // the show: a fixed seeded order of bursts per layout (the same for everyone)
    const r = rng(6100 + this.variant * 23); this.bursts = [];
    for (let t = 4.5; t < ROUND - 2; ) {
      const d = r.int(0, 3); this.bursts.push({ t, d });
      if (r() < L.combo) { let d2 = r.int(0, 3); if (d2 === d) d2 = (d + 1) % 4; this.bursts.push({ t: t + 0.9, d: d2 }); t += 0.9; }
      t += L.gap[0] + (L.gap[1] - L.gap[0]) * (t / ROUND) + r() * 0.5;
    }
    this.ph = [r() * 6, r() * 6, r() * 6];
    // ---- the launch pad: concentric rings of oxblood and chrome, gold chevrons pointing in, teal lamps
    k.cyl(1.7, 1.75, 0.08, [0, 0.04, STAND - 0.2], p.stone, { seg: 40 });
    k.cyl(1.4, 1.4, 0.085, [0, 0.045, STAND - 0.2], p.cloth1, { seg: 40, ground: false });
    k.cyl(1.05, 1.05, 0.09, [0, 0.047, STAND - 0.2], p.white, { seg: 40, ground: false, shade: 0.1 });
    k.cyl(0.7, 0.7, 0.095, [0, 0.05, STAND - 0.2], p.trim, { seg: 40, ground: false });
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, R = 1.22;
      for (const s of [-1, 1]) k.box(0.16, 0.01, 0.035, [Math.sin(a) * R + Math.cos(a) * s * 0.05, 0.094, STAND - 0.2 + Math.cos(a) * R - Math.sin(a) * s * 0.05], p.gold, { rot: [0, a + s * 0.6, 0] });
      if (i % 3 === 0) { k.cyl(0.07, 0.09, 0.1, [Math.sin(a) * 1.58, 0.13, STAND - 0.2 + Math.cos(a) * 1.58], p.white, { seg: 10 }); k.sphere(0.06, [Math.sin(a) * 1.58, 0.2, STAND - 0.2 + Math.cos(a) * 1.58], p.accent, { glow: true, seg: 10 }); }
    }
    // ---- the tether pylon: a stepped chrome tower with gold bands and a sunburst fan at the top
    const px = -1.45, pz = STAND - 0.9, pyT = 2.35;
    for (let j = 0; j < 4; j++) k.box(0.36 - j * 0.07, 0.6, 0.36 - j * 0.07, [px, 0.3 + j * 0.6, pz], j % 2 ? p.white : C(p.white).multiplyScalar(0.92), { shade: 0.12 });
    for (let j = 0; j < 4; j++) k.box(0.38 - j * 0.07, 0.035, 0.38 - j * 0.07, [px, 0.6 + j * 0.6, pz], p.gold);
    for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; k.box(0.03, 0.32, 0.02, [px + Math.cos(a) * 0.24, pyT + 0.12 + Math.sin(a) * 0.24, pz], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    k.sphere(0.07, [px, pyT + 0.1, pz], p.accent, { glow: true, seg: 12 });
    this.anchor = new V3(px + 0.1, pyT - 0.05, pz);
    this.cableMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 1, 6).translate(0, 0.5, 0), this.game.material(p.metal, 'metal'));
    this.root.add(this.cableMesh);
    // ---- the canyon behind: layered strata in a stepped mesa, rock pillars, and the gold-fan gate over the pad
    const strata = [p.stone, p.red, p.sand, p.deck, p.stone], back = -3.6;
    for (let i = 0; i < 12; i++) {
      const x = -2.4 + i * 0.44, h = 2.5 + Math.sin(i * 1.3) * 0.5 + (i % 3) * 0.2;
      for (let j = 0; j < 5; j++) k.box(0.46, h / 5, 0.42 + (j % 2) * 0.08, [x, h / 10 + j * h / 5, back - (j % 2) * 0.05], C(strata[(i + j) % 5]).multiplyScalar(0.92 + 0.08 * ((i + j) % 2)), { shade: 0.08 });
    }
    for (const [x, z, h] of [[2.1, -2.2, 2.4], [-2.3, -2.6, 2.8], [2.4, -0.4, 1.6]]) { k.cyl(0.18, 0.24, h, [x, h / 2, z], p.stone, { seg: 6 }); k.cyl(0.2, 0.2, 0.1, [x, h * 0.6, z], p.red, { seg: 6 }); k.cyl(0.13, 0.18, 0.22, [x, h + 0.1, z], p.sand, { seg: 6 }); }
    const gz = -1.75;
    for (const s of [-1, 1]) {
      k.box(0.14, 2.6, 0.14, [s * 1.9, 1.3, gz], p.white, { shade: 0.1, collide: true, mat: 'metal' });
      for (let j = 0; j < 3; j++) k.box(0.22 - j * 0.05, 0.08, 0.22 - j * 0.05, [s * 1.9, 2.64 + j * 0.08, gz], j % 2 ? p.gold : p.trim);
      for (let j = 0; j < 5; j++) k.box(0.15, 0.03, 0.15, [s * 1.9, 0.4 + j * 0.45, gz], p.gold);
    }
    k.box(3.94, 0.07, 0.1, [0, 2.6, gz], p.trim); k.box(3.94, 0.025, 0.11, [0, 2.56, gz], p.gold);
    for (let i = 0; i < 15; i++) { const a = Math.PI * (i + 0.5) / 15, len = i % 2 ? 0.42 : 0.56; k.box(0.035, len, 0.02, [Math.cos(a) * (0.16 + len / 2), 2.64 + Math.sin(a) * (0.16 + len / 2), gz], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    k.cyl(0.17, 0.17, 0.04, [0, 2.64, gz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
    // the show clock: a chrome case on the gate, its teal fill runs down
    k.box(1.5, 0.06, 0.06, [0, 2.4, gz + 0.06], p.white); for (const s of [-1, 1]) k.box(0.06, 0.09, 0.09, [s * 0.77, 2.4, gz + 0.06], p.gold);
    this.clockMat = new THREE.MeshBasicMaterial({ color: p.accent });
    this.clock = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.03, 0.03).translate(0.7, 0, 0), this.clockMat); this.clock.position.set(-0.7, 2.4, gz + 0.1); this.root.add(this.clock);
    this.buildWarning(1.7, 1.15, -0.55, [p.gold, p.dark]);
    // ---- the rocket (moves): chrome body, gold bands, teal portholes, tail fins, an oxblood saddle, chrome handlebars
    this.makeRide([0, PIV_Y, STAND]);
    const rk = this.rk, X = [Math.PI / 2, 0, 0];
    rk.cyl(0.23, 0.23, 1.2, [0, 0, -0.05], p.white, { rot: X, seg: 24 });
    rk.cone(0.23, 0.45, [0, 0, -0.875], p.white, { rot: [-Math.PI / 2, 0, 0], seg: 24 });
    rk.sphere(0.035, [0, 0, -1.1], p.gold, { seg: 10 });
    rk.cyl(0.2, 0.15, 0.22, [0, 0, 0.66], p.metal, { rot: X, seg: 20 });
    for (const z of [-0.55, -0.35, 0.3, 0.52]) rk.cyl(0.236, 0.236, 0.04, [0, 0, z], p.gold, { rot: X, seg: 24 });
    for (const s of [-1, 1]) { rk.cyl(0.06, 0.06, 0.02, [s * 0.225, 0.05, -0.45], p.gold, { rot: [0, 0, Math.PI / 2], seg: 14 }); rk.cyl(0.045, 0.045, 0.025, [s * 0.228, 0.05, -0.45], p.accent, { rot: [0, 0, Math.PI / 2], seg: 14, glow: true }); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; rk.box(0.02, 0.26, 0.34, [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.56], i % 2 ? p.cloth1 : p.trim, { rot: [0, 0, a - Math.PI / 2] }); }
    for (let i = 0; i < 5; i++) rk.box(0.1, 0.012, 0.05, [0, 0.23, -0.2 + i * 0.12], p.gold, { rot: [0, 0, 0], scale: [1, 1, 1] });
    rk.box(0.34, 0.08, 0.5, [0, 0.24, 0.08], p.cloth1, {});                                // the saddle
    rk.box(0.36, 0.02, 0.52, [0, 0.29, 0.08], C(p.cloth1).multiplyScalar(1.1), {});
    rk.box(0.2, 0.12, 0.1, [0, 0.27, -0.3], p.white, {});                                  // the dash (the level sits on it)
    for (const s of [-1, 1]) {
      rk.cyl(0.016, 0.016, 0.24, [s * 0.12, 0.32, -0.34], p.white, { rot: [0, 0, Math.PI / 2], seg: 8 });
      rk.cyl(0.024, 0.024, 0.12, [s * 0.27, 0.32, -0.34], p.cloth1, { rot: [0, 0, Math.PI / 2], seg: 10 });
      rk.sphere(0.028, [s * 0.34, 0.32, -0.34], p.gold, { seg: 8 });
    }
    // the four thrusters: one instanced mesh of nozzles whose colour is the warning, one of flame cones
    const C0 = new THREE.Color();
    this.noz = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.06, 0.1, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }), 4);
    this.flame = new THREE.InstancedMesh(new THREE.ConeGeometry(0.05, 0.3, 10).translate(0, -0.15, 0), new THREE.MeshBasicMaterial({ color: p.yellow, transparent: true, opacity: 0.8 }), 4);
    for (const m of [this.noz, this.flame]) { m.frustumCulled = false; this.ride.add(m); }
    this.nozQ = DIRS.map(([dx, dz]) => new THREE.Quaternion().setFromUnitVectors(new V3(0, -1, 0), new V3(dx, 0, dz)));
    for (let i = 0; i < 4; i++) this.noz.setColorAt(i, C0.set(p.dark));
    this.colWarm = [C(p.dark), C(p.accent), C(p.gold)];
    this.handles = [new V3(-0.27, 0.32, -0.34), new V3(0.27, 0.32, -0.34)];
    this.botHandle = 1;
    this.gaugeAt = [0, 0.37, -0.36];
    this.startLine = 'Hold on! Lean toward a nozzle when it glows.';
    this.thrownLine = 'Whoa! The rocket set you down.';
    this.finishRide();
    this.drawJets(0);
  }

  setupRide() { this.clock.scale.x = 1; for (const b of this.bursts) b.fired = false; this.drawJets(0); }
  onRest() { this.drawJets(-1); }
  // the hover bob plus every burst near now: a shove away from the nozzle and a tip that lifts its side
  plan(t, o) {
    const L = this.L, ph = this.ph, r = ease(t / 3);
    let x = 0, z = 0, roll = 0, pitch = 0; const g = 0.55 + 0.45 * clamp(t / (ROUND * 0.7), 0, 1);   // the show builds up
    for (const b of this.bursts) {
      const u = (t - b.t) / BURST; if (u < 0) break; if (u >= 1) continue;
      const [dx, dz] = DIRS[b.d], w = bump(u), lead = bump(clamp(u * 1.25, 0, 1));
      x -= dx * g * L.shove * w; z -= dz * g * L.shove * w; roll += dx * g * L.tilt * lead; pitch -= dz * g * L.tilt * lead;
    }
    o.x = x; o.z = z; o.y = 0.06 * r * Math.sin(t * 1.3 + ph[0]);
    o.roll = roll + 0.05 * r * Math.sin(t * 0.9 + ph[1]); o.pitch = pitch + 0.04 * r * Math.sin(t * 1.1 + ph[2]); o.yaw = 0;
    return o;
  }
  target(t, o) { this.plan(t, o); }
  rideTick(t) {
    this.clock.scale.x = Math.max(0.01, 1 - t / ROUND);
    for (const b of this.bursts) if (!b.fired && t >= b.t) {
      b.fired = true;
      const at = this.ride.localToWorld(new V3(...NOZ[b.d]));
      this.game.audio?.play('whoosh', { pos: at, strength: 0.7 });
      this.game.fx?.burst?.('dust', at, this.pal.sand);
      for (const h of this.held) h.pulse(0.45, 70);
    }
    this.drawJets(t);
  }
  drawJets(t) {
    const m = new THREE.Matrix4(), C0 = new THREE.Color(), s = new V3();
    for (let i = 0; i < 4; i++) {
      let warn = 0, fire = 0;
      if (t >= 0 && this.bursts) for (const b of this.bursts) {
        if (b.d !== i) continue;
        const dt = b.t - t;
        if (dt > 0 && dt < WARN) warn = Math.max(warn, 1 - dt / WARN);
        if (dt <= 0 && dt > -0.7) fire = Math.max(fire, 1 + dt / 0.7);
      }
      const c = warn > 0 || fire > 0 ? (warn < 0.5 && !fire ? C0.copy(this.colWarm[0]).lerp(this.colWarm[1], warn * 2) : C0.copy(this.colWarm[1]).lerp(this.colWarm[2], fire ? 1 : (warn - 0.5) * 2)) : C0.copy(this.colWarm[0]);
      this.noz.setColorAt(i, c);
      this.noz.setMatrixAt(i, m.compose(new V3(...NOZ[i]), this.nozQ[i], s.setScalar(1 + warn * 0.25)));
      this.flame.setMatrixAt(i, m.compose(new V3(...NOZ[i]).addScaledVector(new V3(DIRS[i][0], 0, DIRS[i][1]), 0.05), this.nozQ[i], s.set(1, Math.max(0.001, fire), 1).multiplyScalar(fire > 0 ? 1 : 0.001)));
    }
    this.noz.instanceColor.needsUpdate = true; this.noz.instanceMatrix.needsUpdate = true; this.flame.instanceMatrix.needsUpdate = true;
    // the tether: from the pylon to the rocket's nose
    const a = this.anchor, b = this.kit.toLocal(this.ride.localToWorld(new V3(0, 0.05, -1.0))), d = b.clone().sub(a);
    this.cableMesh.position.copy(a); this.cableMesh.scale.set(1, d.length(), 1); this.cableMesh.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
  }
  score() {
    const on = clamp(this.endT, 0, ROUND), done = this.why === 'done';
    const pts = 99 * (0.6 * (on / ROUND) ** 0.6 + 0.4 * clamp(this.clean / ROUND, 0, 1));
    const ace = done && !this.red;
    return { pts, ace, label: done ? 'rode out the show!' : '', detail: `${done ? 'the whole show' : on.toFixed(1) + ' s on'}, ${Math.round(100 * this.clean / ROUND)}% clean${ace ? ', never in the red!' : ''}` };
  }
  // a practised rider reads the glowing nozzle and leans before the shove (part of the way, by skill)
  botExtra(t, P, want) {
    if (!P.antic) return;
    const o = this.plan(t + 0.35, {}), lean = new V3(this.LEVER * Math.sin(o.roll), 0, -this.LEVER * Math.sin(o.pitch));
    want.lerp(lean.multiplyScalar(P.gain), P.antic * 0.5);
  }
}

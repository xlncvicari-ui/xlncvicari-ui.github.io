// GONDOLA RAPIDS (a thrill ride: it moves you; opt-in with the Motion games setting, and a warning sign stands by it).
// A black-and-gilt gondola rides a short run of lively water down a canal between lit palazzi, under a stone bridge.
// Stand in it and take the long pole from its rest in front of you (squeeze the grip): the run begins. The water rocks
// the boat (it builds up as the run goes on): keep your head over the boat, leaning against each tip, free arm up for a
// wider margin; a bubble level on the prow shows it. Rocks come down the run toward the boat, left and right, each
// with a ring of foam: point the pole at a rock as it comes near and plant the tip on it to push off. A clean push sways
// the boat gently away; a rock you miss knocks the hull: a hard bump that tips you and costs balance. Out of balance
// too long, or drop the pole, and you're out of the boat: a short fade and you're on the quay. Let go any time to stop.
// Real-life trick (gondoliers, punting, rafting): read the water early, push off with a long, calm reach rather than
// a jab, and keep your knees soft so the boat moves under you while your head stays still.
// Comfort (see _ride.js): no spins, tilt at most 25 degrees a second and 24 in all, bumps eased in and out (never a
// jolt), the boat drifts sideways at most 0.4 m, comfort edges on, and the run starts on calm water.
// Points: 99 x (0.45 x (seconds aboard / 45) ^ 0.7 + 0.3 x seconds in clean balance / 45 + 0.25 x rocks pushed off /
// all the rocks). ACE: the whole run with no hard knocks (every rock pushed off) and no fall.
// Layouts: CALM CANAL (few rocks, soft rocking), LIVELY RUN (more rocks, a livelier boat), WHITE WATER (rocks in quick
// pairs, the liveliest water).
import { THREE, V3, Q, clamp, rng } from '../core/util.js';
import { ThrillRide, ease } from './_ride.js';

const STAND = 0.3, ROUND = 45, PIV_Y = 0.35, V = 2.0, AHEAD = 4.5, RX = 0.8, RR = 0.28, BOW = STAND - 1.25, ZONE = STAND - 3.4;
const POLE_F = 2.2, POLE_B = 0.7, REACH = RR + 0.16;
const LAYOUTS = [
  { name: 'Calm Canal', gap: [4.4, 3.4], rock: [0.1, 0.07], pair: 0, tol: 0.09 },
  { name: 'Lively Run', gap: [3.6, 2.8], rock: [0.14, 0.09], pair: 0, tol: 0.09 },
  { name: 'White Water', gap: [3.4, 2.6], rock: [0.17, 0.11], pair: 0.35, tol: 0.09 },
];

export default class GondolaRapids extends ThrillRide {
  static info = {
    id: 'rapids', name: 'Gondola Rapids', icon: 'boat', thrill: true,
    how: 'Motion ride! Take the pole, keep your balance, and push off the rocks before they bump you.', ace: 'The whole run with no hard knocks',
    tip: 'Squeeze the grip on the pole. Point it at a rock as it comes near to push off. Lean against the rocking. Let go to stop.',
    items: 0, shell: { w: 3.6, d: 3.2, walls: false, back: false, counter: false, floor: false }, wrap: 1.8,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0], C = c => new THREE.Color(c);
    this.ROUND = ROUND; this.RED = 0.5; this.LEVER = 0.55; this.INERTIA = 0.05; this.TOL = L.tol;
    this.BOT = { lag: [0.34, 0.21, 0.15], gain: [0.74, 0.88, 0.94], noise: [0.045, 0.03, 0.025], lapse: [0.12, 0.045, 0.026], drift: [0.18, 0.12, 0.09], tau: [0.24, 0.15, 0.1], arm: [0.3, 0.7, 0.95], poke: [0.55, 0.88, 0.96], aim: [0.12, 0.06, 0.03] };
    // the run: a fixed seeded line of rocks per layout (the same water for everyone)
    const r = rng(7300 + this.variant * 31); this.rocks = [];
    for (let t = 6; t < ROUND - 2.5; ) {
      const side = r() < 0.5 ? -1 : 1; this.rocks.push({ t, side });
      if (r() < L.pair) { this.rocks.push({ t: t + 1.3, side: -side }); t += 1.3; }
      t += L.gap[0] + (L.gap[1] - L.gap[0]) * (t / ROUND) + r() * 0.6;
    }
    this.ph = [r() * 6, r() * 6, r() * 6];
    // ---- the canal: dark water with soft light on it, stone quays with terracotta and arched windows, mooring poles
    const zc = -3.4, len = 11, water = C(p.dark).lerp(C(p.teal), 0.28);
    k.box(3.6, 0.06, len, [0, 0.03, zc], water, { shade: 0.03 });
    for (let i = 0; i < 6; i++) k.box(0.4, 0.004, 0.05, [-1.2 + i * 0.5, 0.064, -0.6 - i * 1.3], C(p.bulb).multiplyScalar(0.6), { glow: true });
    for (const s of [-1, 1]) {
      k.box(0.5, 0.35, len, [s * 2.05, 0.17, zc], C(p.stone).multiplyScalar(1.2), { shade: 0.2 });
      for (let i = 0; i < 11; i++) k.box(0.52, 0.04, 0.96, [s * 2.05, 0.37, zc + len / 2 - 0.5 - i * 1.0], C(p.cream).multiplyScalar(0.9 + (i % 3) * 0.04), {});
      // palazzo fronts: terracotta and cream, arched windows that glow, a gilt band
      for (let j = 0; j < 4; j++) {
        const z = -1.4 - j * 2.2, h = 2.6 + (j % 2) * 0.5, wall = C(j % 2 ? p.deck : p.wall).multiplyScalar(0.92 + (j % 3) * 0.04);
        k.box(0.3, h, 2.1, [s * 2.45, h / 2 + 0.35, z], wall, { shade: 0.25 });
        k.box(0.34, 0.06, 2.12, [s * 2.45, 1.45, z], p.gold, {});
        for (const dz of [-0.55, 0, 0.55]) for (const y of [1.0, 2.0]) {
          if (y > h) continue;
          k.box(0.02, 0.42, 0.26, [s * 2.29, y, z + dz], p.bulb, { glow: true });
          k.cyl(0.13, 0.13, 0.02, [s * 2.29, y + 0.21, z + dz], p.bulb, { rot: [0, 0, Math.PI / 2], seg: 12, glow: true });
          k.box(0.04, 0.05, 0.34, [s * 2.3, y - 0.24, z + dz], p.cream, {});
        }
        k.box(0.36, 0.1, 2.16, [s * 2.45, h + 0.4, z], p.trim, {});
      }
      for (const z of [-0.3, -2.6, -5.2]) {
        const x = s * 1.62;
        for (let j = 0; j < 6; j++) k.cyl(0.05, 0.05, 0.28, [x, 0.14 + j * 0.28, z], j % 2 ? p.cloth1 : p.cream, { seg: 8 });
        k.sphere(0.07, [x, 1.86, z], p.gold, { seg: 10 });
      }
    }
    // the bridge closing the view: a stone arch with a balustrade, a lantern at its crown
    const bz = -8.2;
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * i / 12, x = Math.cos(a) * 1.9, y = 0.3 + Math.sin(a) * 1.5;
      k.box(0.36, 0.3, 0.6, [x, y, bz], C(p.cream).multiplyScalar(0.9 + (i % 2) * 0.05), { rot: [0, 0, a - Math.PI / 2] });
    }
    for (const s of [-1, 1]) k.box(0.7, 1.9, 0.62, [s * 2.25, 0.95, bz], p.cream, { shade: 0.2 });
    k.box(4.9, 0.12, 0.7, [0, 2.0, bz], p.trim, {});
    for (let i = 0; i < 13; i++) k.cyl(0.035, 0.05, 0.3, [-2.2 + i * 0.367, 2.21, bz], p.cream, { seg: 8 });
    k.box(4.9, 0.06, 0.68, [0, 2.38, bz], p.cream, {});
    k.sphere(0.12, [0, 2.6, bz], p.bulb2, { glow: true, seg: 12 });
    // the quay you step from: terracotta tiles
    for (let i = 0; i < 8; i++) k.box(0.44, 0.04, 0.9, [-1.55 + i * 0.44, 0.02, 1.6], C(i % 2 ? p.deck : p.sand).multiplyScalar(0.95), { shade: 0.08 });
    this.buildWarning(1.75, 1.2, -0.55, [p.gold, p.cloth1]);
    // ---- moving things on the water: rocks (with foam rings) and drifting foam streaks
    const nR = this.rocks.length;
    this.rockMesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(RR, 0).scale(1, 0.75, 1), this.game.material(C(p.stone).multiplyScalar(0.75).getHex(), 'matte'), nR);
    this.foamMesh = new THREE.InstancedMesh(new THREE.TorusGeometry(RR + 0.06, 0.03, 4, 18).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: C(p.white).multiplyScalar(0.9) }), nR);
    this.streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.025, 0.006, 0.45), new THREE.MeshBasicMaterial({ color: C(p.white).multiplyScalar(0.75), transparent: true, opacity: 0.55 }), 16);
    for (const m of [this.rockMesh, this.foamMesh, this.streaks]) { m.frustumCulled = false; this.root.add(m); }
    this.sx = [...Array(16)].map((_, i) => [-1.5 + ((i * 0.618) % 1) * 3.0, ((i * 0.41) % 1) * 10]);
    // ---- the gondola (moves): a long black hull with upturned ends, gilt lines, the prow's comb, a velvet seat, the pole rest
    this.makeRide([0, PIV_Y, STAND]);
    const rk = this.rk, hull = C(p.dark).multiplyScalar(0.9);
    rk.box(0.86, 0.32, 2.3, [0, -0.12, -0.15], hull, {});
    rk.box(0.7, 0.04, 2.1, [0, -0.0, -0.15], C(p.wood).multiplyScalar(0.8), {});           // the floorboards
    for (const s of [-1, 1]) { rk.box(0.05, 0.08, 2.3, [s * 0.43, 0.06, -0.15], hull, {}); rk.box(0.055, 0.015, 2.28, [s * 0.43, 0.1, -0.15], p.gold, {}); }
    rk.cone(0.43, 0.7, [0, -0.08, -1.62], hull, { rot: [-Math.PI / 2, 0, 0], seg: 4, scale: [1, 1, 0.45] });
    rk.cone(0.43, 0.6, [0, -0.08, 1.28], hull, { rot: [Math.PI / 2, 0, 0], seg: 4, scale: [1, 1, 0.45] });
    rk.box(0.06, 0.55, 0.06, [0, 0.2, -1.88], hull, { rot: [-0.35, 0, 0] });                 // the prow's neck
    for (let i = 0; i < 6; i++) rk.box(0.02, 0.025, 0.13, [0, 0.12 + i * 0.07, -1.98 - i * 0.025], p.gold, {});   // the comb
    rk.box(0.03, 0.06, 0.32, [0, 0.5, -2.0], p.gold, { rot: [-0.3, 0, 0] });
    rk.box(0.7, 0.12, 0.38, [0, 0.12, 0.75], p.cloth1, {});                                   // a velvet seat behind you
    rk.box(0.72, 0.3, 0.05, [0, 0.27, 0.95], C(p.cloth1).multiplyScalar(0.85), {});
    for (const s of [-1, 1]) rk.sphere(0.035, [s * 0.36, 0.43, 0.95], p.gold, { seg: 8 });
    rk.cyl(0.018, 0.022, 0.62, [0, 0.31, -1.42], p.gold, { seg: 8 });                         // a lantern on a gilt post at the bow
    rk.sphere(0.07, [0, 0.66, -1.42], p.bulb, { glow: true, seg: 10, scale: [1, 1.3, 1] });
    rk.box(0.05, 0.3, 0.05, [0, 0.12, -0.38], p.gold, {});                                    // the pole rest in front of you
    rk.torus(0.05, 0.012, [0, 0.3, -0.38], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 14 });
    this.pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, POLE_F + POLE_B, 8).translate(0, (POLE_F - POLE_B) / 2, 0), this.game.material(p.wood, 'matte'));
    this.root.add(this.pole);
    this.handles = [new V3(0, 0.38, -0.38)];
    this.gaugeAt = [0, 0.58, -1.0];
    this.startLine = 'Off you go! Lean with the water, push off the rocks with the pole.';
    this.thrownLine = 'Splash! Out of the boat.';
    this.finishRide();
    this.drawWater(0);
  }

  setupRide() { this.kick = { x: 0, roll: 0 }; this.pushes = 0; this.knocks = 0; this.poleH = null; this.prevTip = null; for (const R of this.rocks) { R.res = null; R.dx = 0; R.try = undefined; } this.drawWater(0); }
  onRest() { this.poleH = null; this.drawWater(this.rt || 0); }
  armBusy(h) { return h === this.poleH; }
  rockPos(R, t, out = new V3()) { return out.set(R.side * (RX + R.dx), 0.12, BOW - (R.t - t) * V); }
  target(t, o) {
    const L = this.L, ph = this.ph, r = ease(t / 4) * (0.4 + 0.6 * clamp(t / ROUND, 0, 1));
    o.roll = r * L.rock[0] * (0.6 * Math.sin(t * 1.25 + ph[0]) + 0.4 * Math.sin(t * 2.05 + ph[1])) + this.kick.roll;
    o.pitch = r * L.rock[1] * Math.sin(t * 1.55 + ph[2]);
    o.x = this.kick.x; o.y = r * 0.05 * Math.sin(t * 1.9); o.z = 0; o.yaw = 0;
  }
  rideTick(t, dt) {
    this.kick.x *= Math.exp(-dt / 1.0); this.kick.roll *= Math.exp(-dt / 0.9);
    // the pole: in the hand that took it, along where that hand points
    if (!this.poleH || !this.held.has(this.poleH)) this.poleH = [...this.held][0] || null;
    const tip = this.poleTip();
    for (const R of this.rocks) {
      if (R.res) { if (R.res !== 'knock') R.dx += dt * 0.9; continue; }
      const rp = this.rockPos(R, t);
      if (rp.z < ZONE) continue;
      if (tip && tip.distanceTo(rp) < REACH && rp.z < BOW) {
        R.res = 'push'; this.pushes++;
        this.kick.x += -R.side * 0.12; this.kick.roll += R.side * 0.04;
        const at = this.kit.toWorld(rp);
        this.game.audio?.play('thunk', { pos: at, strength: 0.4 }); this.game.fx?.burst?.('splash', at, this.pal.white);
        this.poleH?.pulse(0.45, 50);
        this.log.push({ ev: 'push', t: +t.toFixed(2) });
      } else if (rp.z >= BOW) {
        R.res = 'knock'; this.knocks++;
        this.kick.x += -R.side * 0.22; this.kick.roll += R.side * 0.2; this.m -= 0.22;
        const at = this.kit.toWorld(rp);
        this.game.audio?.play('thunk', { pos: at, strength: 0.9 }); this.game.fx?.burst?.('splash', at, this.pal.white);
        for (const h of this.game.input.hands) h.pulse(0.8, 140);
        this.game.fx?.say?.('Bump!', this.kit.toWorld([R.side * 0.6, 1.6, STAND - 1.2]));
        this.log.push({ ev: 'knock', t: +t.toFixed(2) });
        if (this.m <= 0) return this._end('thrown');
      }
    }
    this.drawWater(t);
  }
  poleTip() {
    const h = this.poleH; if (!h) return null;
    const hp = this.kit.toLocal(h.holdPoint()), dir = new V3(0, 0, -1).applyQuaternion(h.aimQuat).applyQuaternion(this.kit.quatWorld([0, 0, 0]).invert());
    return hp.addScaledVector(dir, POLE_F);
  }
  drawWater(t) {
    const m = new THREE.Matrix4(), q = new Q(), s = new V3(1, 1, 1), P = new V3();
    this.rocks.forEach((R, i) => {
      const ahead = R.t - t, show = ahead < AHEAD && this.rockPos(R, t, P).z < STAND + 2;
      q.setFromEuler(new THREE.Euler(0.3 * i, i, 0));
      this.rockMesh.setMatrixAt(i, m.compose(P, q, s.setScalar(show ? 1 : 0.001)));
      this.foamMesh.setMatrixAt(i, m.compose(P.setY(0.07), q.identity(), s.setScalar(show ? 1 + 0.08 * Math.sin(t * 4 + i) : 0.001)));
    });
    this.rockMesh.instanceMatrix.needsUpdate = true; this.foamMesh.instanceMatrix.needsUpdate = true;
    this.sx.forEach(([x, z0], i) => { this.streaks.setMatrixAt(i, m.compose(P.set(x, 0.068, 1.6 - ((z0 + t * V) % 10)), q.identity(), s.set(1, 1, 0.6 + (i % 3) * 0.3))); });
    this.streaks.instanceMatrix.needsUpdate = true;
    // the pole: on its rest, or in your hand
    const h = this.phase === 'ride' ? this.poleH : null;
    if (h) {
      const hp = this.kit.toLocal(h.holdPoint()), dir = new V3(0, 0, -1).applyQuaternion(h.aimQuat).applyQuaternion(this.kit.quatWorld([0, 0, 0]).invert());
      this.pole.position.copy(hp); this.pole.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir);
    } else {
      this.ride.updateMatrixWorld(true);
      this.pole.position.copy(this.kit.toLocal(this.ride.localToWorld(new V3(0, 0.38, -0.38))));
      this.pole.quaternion.copy(this.ride.quaternion).multiply(new Q().setFromEuler(new THREE.Euler(-Math.PI / 2 + 0.25, 0, 0)));
    }
  }
  score() {
    const on = clamp(this.endT, 0, ROUND), done = this.why === 'done', N = this.rocks.length;
    const pts = 99 * (0.45 * (on / ROUND) ** 0.7 + 0.3 * clamp(this.clean / ROUND, 0, 1) + 0.25 * this.pushes / N);
    const ace = done && this.knocks === 0;
    return { pts, ace, label: done ? 'down the rapids!' : '', detail: `${done ? 'the whole run' : on.toFixed(1) + ' s aboard'}, ${this.pushes} of ${N} rocks pushed off, ${this.knocks} knock${this.knocks === 1 ? '' : 's'}` };
  }
  // the scripted gondolier points the pole at the nearest rock coming into reach (or misses it, by skill)
  botHold(h, P, rnd) {
    const t = this.rt, R = this.rocks.find(x => !x.res && this.rockPos(x, t).z > ZONE - 1.2);
    const base = this.ride.localToWorld(new V3(0.18 * (this.side || 1), this.h0.y - 0.55, -0.05));
    let to;
    if (R) {
      if (R.try === undefined) { R.try = rnd() < P.poke; R.err = new V3((rnd() * 2 - 1), 0, (rnd() * 2 - 1)).multiplyScalar(P.aim * 3); }
      to = this.kit.toWorld(this.rockPos(R, t).add(R.err).setY(R.try ? 0.14 : 0.9));
      if (!R.try) to.x += R.side * 1.2;
    } else to = this.ride.localToWorld(new V3(0.4, -0.3, -2.0));
    h.pos.copy(base).sub(h.holdOffset.clone().applyQuaternion(h.quat));
    const dir = to.clone().sub(base).normalize();
    h.quat.setFromUnitVectors(new V3(0, 0, -1), dir); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
    return true;
  }
}

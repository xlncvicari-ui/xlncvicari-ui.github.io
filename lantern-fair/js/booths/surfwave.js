// ICE WAVE SURF (a thrill ride: it moves you; opt-in with the Motion games setting, and a warning sign stands by it).
// A long, slow, glowing swell rolls through a still pool of Europa's meltwater under a timber gate and paper lanterns.
// Stand on the board and squeeze a grip (either hand) to drop in: the board rides the face of the wave and the swell
// rocks it gently. Lean left or right (your head and hips) and the board carves that way along the face, banking a
// little into the turn; lantern rings float on the water ahead and come toward you, so carve to pass through each one.
// The swell tips the board too: stay over it (lean against the tilt) and keep your carving lean moderate. Lean too far
// (to a side, or forward or back) for too long and you slip off into the water: a short fade, and you're standing on
// the deck again. Let go of both grips at any time to stop the same gentle way.
// Real-life trick (surfing, wakeboarding): look where you want to go, steer with the hips and shoulders together, keep
// the knees soft, and start each turn early: a board needs a moment to change its line.
// Comfort (see _ride.js): the board only slides sideways (at most 0.5 m/s, within 0.7 m), banks at most 25 degrees a
// second, the swell is slow and small, no spins at all, comfort edges on, and it always starts calm.
// Points: 99 x (0.7 x rings / all the rings + 0.3 x (seconds riding / 40) ^ 0.8). ACE: every ring, the golden last one
// included, without falling in.
// Layouts: GENTLE SWELL (rings close to the middle, a soft swell), ROLLING WAVE (rings spread wider and closer together,
// a bigger swell), TWIN CURL (rings swing from side to side, the liveliest swell).
import { THREE, V3, clamp, rng } from '../core/util.js';
import { ThrillRide, ease } from './_ride.js';

const STAND = 0.3, ROUND = 40, PIV_Y = 0.1, V = 2.4, AHEAD = 3.4, HIT = 0.2, XMAX = 0.7, STEER = 0.13, SPEED = 0.48;
const LAYOUTS = [
  { name: 'Gentle Swell', gap: 3.0, spread: 0.45, zig: false, sw: [0.07, 0.05, 0.05], tol: 0.1 },
  { name: 'Rolling Wave', gap: 2.6, spread: 0.62, zig: false, sw: [0.1, 0.07, 0.08], tol: 0.1 },
  { name: 'Twin Curl', gap: 2.4, spread: 0.52, zig: true, sw: [0.115, 0.08, 0.1], tol: 0.1 },
];

export default class IceWaveSurf extends ThrillRide {
  static info = {
    id: 'surfwave', name: 'Ice Wave Surf', icon: 'wave', thrill: true,
    how: 'Motion ride! Squeeze a grip to drop in, lean left and right to carve through the lantern rings.', ace: 'Every ring, no fall',
    tip: 'Hold either grip to ride. Lean your head and hips to carve; not too far or you slip in. Let go to stop.',
    items: 0, shell: { w: 3.4, d: 3.0, walls: false, back: false, counter: false, floor: false }, wrap: 1.8,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0], C = c => new THREE.Color(c);
    this.ROUND = ROUND; this.LEVER = 0.55; this.INERTIA = 0; this.TOL = L.tol; this.RED = 0.4; this.gaugeX = 0.45;
    this.BOT = { lag: [0.34, 0.21, 0.12], gain: [0.74, 0.88, 0.95], noise: [0.04, 0.026, 0.018], lapse: [0.08, 0.03, 0.012], drift: [0.14, 0.1, 0.07], tau: [0.24, 0.15, 0.1], arm: [0.3, 0.6, 0.9], aim: [0.25, 0.14, 0.095], over: [1.75, 1.3, 1.05] };
    // the rings: a fixed seeded line per layout (the same wave for everyone); the last one is gold
    const r = rng(5200 + this.variant * 29); this.rings = []; let x = 0, side = 1;
    for (let t = 4; t < ROUND - 1.2; t += L.gap) {
      x = L.zig ? (side = -side) * (0.22 + r() * (L.spread - 0.22)) : clamp(x + (r() * 2 - 1) * L.spread * 1.1, -L.spread, L.spread);
      this.rings.push({ t, x });
    }
    this.ph = [r() * 6, r() * 6, r() * 6];
    // ---- the pool: a pale stone rim, still meltwater with glowing seams, the wave's curl along the left
    const zc = -3.6, len = 10.4, water = C(p.ice).lerp(C(p.teal), 0.35);
    k.box(3.3, 0.06, len, [0, 0.03, zc], water, { shade: 0.05 });
    for (let i = 0; i < 7; i++) k.box(0.012, 0.004, len * (0.6 + (i % 3) * 0.12), [-1.35 + i * 0.45, 0.063, zc - (i % 2) * 0.6], p.teal, { glow: true });
    for (const s of [-1, 1]) {
      k.box(0.3, 0.22, len, [s * 1.8, 0.11, zc], C(p.stone).multiplyScalar(1.18), { shade: 0.2 });
      for (let i = 0; i < 12; i++) k.box(0.32, 0.03, 0.82, [s * 1.8, 0.235, zc + len / 2 - 0.43 - i * 0.87], C(p.snow).multiplyScalar(0.92 + (i % 3) * 0.03), {});
    }
    // the curl: a long rounded ridge of glowing ice beside you, a lower one across
    k.cyl(0.55, 0.55, len - 0.6, [-1.35, 0.2, zc], C(p.ice).multiplyScalar(1.02), { rot: [Math.PI / 2, 0, 0], seg: 18, scale: [1, 1, 0.7] });
    k.cyl(0.03, 0.03, len - 0.6, [-1.12, 0.6, zc], p.cloth1, { rot: [Math.PI / 2, 0, 0], seg: 6, glow: true });
    k.cyl(0.3, 0.3, len - 1.2, [1.45, 0.1, zc - 0.3], C(p.ice).multiplyScalar(0.97), { rot: [Math.PI / 2, 0, 0], seg: 14, scale: [1, 1, 0.6] });
    // ---- the deck you step on from: timber planks and a raked-sand strip
    for (let i = 0; i < 9; i++) k.box(0.38, 0.05, 1.3, [-1.52 + i * 0.38, 0.025, 1.85], C(p.wood).multiplyScalar(0.92 + (i % 3) * 0.04), { shade: 0.08 });
    for (let i = 0; i < 6; i++) k.box(1.1, 0.012, 0.025, [1.1, 0.055, 1.4 + i * 0.13], C(p.sand).multiplyScalar(0.9), {});
    // ---- the gate over the pool: two vermilion posts, the double lintel with upturned ends, paper lanterns
    const gz = -2.4;
    for (const s of [-1, 1]) {
      k.cyl(0.09, 0.11, 3.0, [s * 1.6, 1.5, gz], p.red, { seg: 12, collide: true, mat: 'wood' });
      k.cyl(0.14, 0.14, 0.2, [s * 1.6, 0.1, gz], p.dark, { seg: 12 });
      for (const y of [0.9, 1.7]) k.cyl(0.4, 0.07, 0.6, [s * 1.6, y + 0.9, gz - 0.3], p.cream, { seg: 12, glow: true, scale: [0.5, 1, 0.5] });
    }
    k.box(3.7, 0.16, 0.22, [0, 3.05, gz], p.dark, {});
    k.box(3.9, 0.07, 0.28, [0, 3.17, gz], p.dark, {});
    for (const s of [-1, 1]) k.box(0.4, 0.08, 0.28, [s * 2.05, 3.22, gz], p.dark, { rot: [0, 0, s * 0.25] });
    k.box(3.3, 0.12, 0.16, [0, 2.65, gz], p.red, {});
    k.box(0.14, 0.38, 0.06, [0, 2.86, gz + 0.1], p.gold, {});
    for (let i = 0; i < 5; i++) {
      const x = -1.2 + i * 0.6, y = 2.25 - (i % 2) * 0.12;
      k.cyl(0.003, 0.003, 2.6 - y, [x, (2.6 + y) / 2 + 0.03, gz + 0.12], p.dark, { seg: 4 });
      k.sphere(0.12, [x, y, gz + 0.12], i === 2 ? p.bulb2 : p.bulb, { glow: true, seg: 12, scale: [1, 1.25, 1] });
      for (const dy of [-0.15, 0.15]) k.cyl(0.06, 0.06, 0.03, [x, y + dy, gz + 0.12], p.dark, { seg: 10 });
    }
    // ---- round the pool: bamboo clumps, ice crystals, stone lanterns, and an ice cliff closing the view
    for (const [bx, bz] of [[-2.3, -1.2], [2.35, -1.6], [-2.4, -5.2], [2.3, -6.0]]) for (let j = 0; j < 5; j++) {
      const h = 1.6 + ((j * 37) % 9) * 0.12, x = bx + (j % 3 - 1) * 0.12, z = bz + (j % 2) * 0.14;
      k.cyl(0.025, 0.03, h, [x, h / 2, z], C(p.green).multiplyScalar(0.85 + (j % 3) * 0.06), { seg: 6 });
      for (let n = 1; n < 4; n++) k.cyl(0.032, 0.032, 0.025, [x, n * h / 4, z], C(p.green).multiplyScalar(0.7), { seg: 6 });
    }
    for (const [x, z] of [[-2.1, 0.4], [2.15, -3.4]]) {
      k.cyl(0.18, 0.22, 0.12, [x, 0.06, z], p.stone, { seg: 8 }); k.cyl(0.07, 0.09, 0.5, [x, 0.37, z], p.stone, { seg: 8 });
      k.box(0.3, 0.22, 0.3, [x, 0.73, z], p.stone, {}); k.box(0.18, 0.12, 0.31, [x, 0.73, z], p.bulb, { glow: true });
      k.cone(0.28, 0.2, [x, 0.94, z], p.stone, { seg: 4, rot: [0, Math.PI / 4, 0] });
    }
    for (let i = 0; i < 16; i++) {
      const x = -2.2 + i * 0.3, h = 0.9 + Math.abs(Math.sin(i * 2.3)) * 1.4;
      k.box(0.36, h, 0.5, [x, h / 2, -9.0 - (i % 3) * 0.15], C(p.ice).multiplyScalar(0.88 + (i % 4) * 0.04), { rot: [0, 0.2 * Math.sin(i), 0.06 * Math.cos(i * 1.7)], shade: 0.25 });
      if (i % 3 === 0) k.cone(0.12, 0.5 + (i % 2) * 0.3, [x + 0.05, h + 0.2, -8.9], p.glass, { seg: 5 });
    }
    for (const [x, z, s] of [[-2.0, -7.6, 1], [2.0, -8.0, 0.8], [1.95, 0.6, 0.6]]) for (let j = 0; j < 4; j++)
      k.cone(0.07 * s, (0.4 + j * 0.12) * s, [x + Math.cos(j * 1.6) * 0.1, 0.2 * s + j * 0.04, z + Math.sin(j * 1.6) * 0.1], p.glass, { seg: 5, rot: [Math.cos(j) * 0.3, 0, Math.sin(j) * 0.3] });
    this.buildWarning(1.7, 1.25, -0.55, [p.teal, p.cream]);
    // ---- moving things on the water: the lantern rings (one instanced mesh) and drifting light streaks
    this.ringMesh = new THREE.InstancedMesh(new THREE.TorusGeometry(0.42, 0.028, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffffff }), this.rings.length);
    this.ringMesh.frustumCulled = false; this.root.add(this.ringMesh);
    for (let i = 0; i < this.rings.length; i++) this.ringMesh.setColorAt(i, C(i === this.rings.length - 1 ? p.gold : p.bulb));
    this.streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.006, 0.5), new THREE.MeshBasicMaterial({ color: C(p.ice).lerp(C(p.white), 0.5), transparent: true, opacity: 0.6 }), 18);
    this.streaks.frustumCulled = false; this.root.add(this.streaks);
    this.sx = [...Array(18)].map((_, i) => [-1.4 + ((i * 0.618) % 1) * 2.8, ((i * 0.37) % 1) * 10]);
    this._mm = new THREE.Matrix4(); this._qq = new THREE.Quaternion();
    // ---- the board (moves): a long cream board with a teal stripe, foot pads, a fin, a bamboo stalk with the level
    this.makeRide([0, PIV_Y, STAND]);
    const rk = this.rk;
    rk.sphere(0.9, [0, 0, -0.05], p.cream, { scale: [0.31, 0.05, 1], seg: 24 });
    rk.box(0.05, 0.01, 1.55, [0, 0.046, -0.05], p.teal, {});
    for (const s of [-1, 1]) rk.box(0.012, 0.008, 1.3, [s * 0.18, 0.04, -0.05], p.gold, { scale: [1, 1, 0.92] });
    for (const z of [-0.18, 0.26]) rk.box(0.26, 0.012, 0.3, [0, 0.05, z], C(p.dark).multiplyScalar(1.3), {});
    rk.box(0.012, 0.14, 0.16, [0, -0.1, 0.7], p.dark, { rot: [0.3, 0, 0] });
    rk.cyl(0.012, 0.016, 0.85, [0, 0.43, -0.68], C(p.green).multiplyScalar(0.9), { seg: 6, rot: [0.15, 0, 0] });
    for (const y of [0.2, 0.45, 0.7]) rk.cyl(0.019, 0.019, 0.02, [0, y, -0.68 + y * 0.15 - 0.06], C(p.green).multiplyScalar(0.7), { seg: 6 });
    rk.sphere(0.03, [0, 0.03, -0.92], p.bulb2, { seg: 8, glow: true });
    this.handles = null;
    this.gaugeAt = [0, 0.88, -0.64];
    this.startLine = 'Surf! Lean to carve through the lantern rings.';
    this.thrownLine = 'Splash! You slipped in.';
    this.finishRide();
    this.drawWater(0);
  }

  setupRide() { this.bx = 0; this.lastT = 0; this.steer = 0; this.got = 0; this.q = 0; this.aimErr = new Map(); for (const R of this.rings) R.res = null; this.drawWater(0); }
  onRest() { this.drawWater(this.rt || 0); }
  // the swell rocks the board; your carve slides it along the face and banks it
  target(t, o) {
    const L = this.L, ph = this.ph, r = ease(t / 3), dt = Math.max(0, t - this.lastT); this.lastT = t;
    this.steer = clamp((this.errV?.x || 0) / STEER, -1, 1);
    this.bx = clamp(this.bx + this.steer * SPEED * dt, -XMAX, XMAX);
    this.swR = r * L.sw[0] * Math.sin(t * 1.6 + ph[0]); this.swP = r * L.sw[1] * Math.sin(t * 1.2 + ph[1]);
    o.x = this.bx; o.y = r * L.sw[2] * Math.sin(t * 1.4 + ph[2]); o.z = 0;
    o.roll = this.swR - this.steer * 0.14; o.pitch = this.swP; o.yaw = -this.steer * 0.05;
  }
  // stay over the board against the swell's tilt (the carve is yours: leaning sideways steers)
  need(out = new V3()) { return out.set(this.LEVER * Math.sin(this.swR || 0), 0, -this.LEVER * Math.sin(this.swP || 0)); }
  errOf(ex, ez) { return Math.hypot(ex * 0.45, ez); }
  rideTick(t) {
    for (const R of this.rings) {
      if (R.res || t < R.t) continue;
      const dx = Math.abs(this.cur.x - R.x), ok = dx < HIT, gold = R === this.rings[this.rings.length - 1];
      R.res = ok ? 'got' : 'miss';
      const at = this.kit.toWorld([R.x, 1.0, STAND - 0.3]);
      if (ok) {
        this.got++; this.q += 0.3 + 0.7 * (1 - dx / HIT);
        this.game.audio?.play(gold ? 'bell' : 'ding', { pos: at, strength: 0.6 });
        this.game.fx?.burst?.('sparkle', at, gold ? this.pal.gold : this.pal.bulb);
        for (const h of this.held) h.pulse(0.3, 30);
      } else this.game.audio?.play('splash', { pos: at, strength: 0.3 });
      this.log.push({ ev: 'ring', res: R.res, t: +t.toFixed(2) });
    }
    this.drawWater(t);
  }
  drawWater(t) {
    const m = this._mm, q = this._qq.identity(), s = new V3(), P = new V3();
    this.rings.forEach((R, i) => {
      const ahead = R.t - t, z = STAND - ahead * V, show = ahead < AHEAD && ahead > -0.7;
      const k = R.res === 'got' ? Math.max(0, 1 + ahead * 2.5) : show ? Math.min(1, (AHEAD - ahead) * 1.5) : 0;
      P.set(R.x, 1.0 + Math.sin(t * 2 + i) * 0.02, z); s.setScalar(Math.max(0.001, k * (R.res === 'got' ? 1.25 : 1)));
      this.ringMesh.setMatrixAt(i, m.compose(P, q, s));
    });
    this.ringMesh.instanceMatrix.needsUpdate = true;
    this.sx.forEach(([x, z0], i) => {
      const z = 1.4 - ((z0 + t * V) % 10);
      this.streaks.setMatrixAt(i, m.compose(P.set(x, 0.068, z), q, s.set(1, 1, 0.6 + (i % 3) * 0.3)));
    });
    this.streaks.instanceMatrix.needsUpdate = true;
  }
  score() {
    const N = this.rings.length, on = clamp(this.endT, 0, ROUND), done = this.why === 'done';
    const pts = 99 * (0.72 * this.q / N + 0.28 * (on / ROUND) ** 0.8);
    return { pts, ace: done && this.got === N, label: done ? 'rode the wave!' : '', detail: `${this.got} of ${N} rings, ${done ? 'no fall' : on.toFixed(1) + ' s on the board'}` };
  }
  // the scripted surfer looks ahead to the next ring and carves for it (aiming a little off by skill, over-leaning a kid's way)
  botExtra(t, P, want, rnd) {
    const R = this.rings.find(x => !x.res);
    if (!R) return;
    if (!this.aimErr.has(R)) { const g = Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(6.2832 * rnd()); this.aimErr.set(R, g * P.aim); }
    const xt = R.x + this.aimErr.get(R), dtr = Math.max(0.35, (R.t - t) * 0.75);
    const steer = clamp((xt - this.cur.x) / dtr / SPEED, -1, 1);
    want.x += steer * STEER * P.over;
  }
}

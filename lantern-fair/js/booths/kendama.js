// CUP AND BALL: a wooden kendama-style toy: a handle with a big cup and a small cup on the ends of its cross-piece and a
// spike on top, and a red wooden ball on a string tied to the cross-piece. Pick it up; the ball hangs below. Pull up
// sharply and stop: the ball flies up out of the string's pull, and you bring a cup under it and catch it.
// The screen calls the tricks one at a time (big cup, small cup, ... and last the spike), three tries each.
// Real-life trick (kendama): the pull is from the knees and the hand together, and it is the STOP that throws the ball:
// it carries on up when your hand stops. Then you don't reach for the ball, you go under it and "give" with it as it
// lands, sinking the cup a little so the ball settles instead of bouncing out. For the spike, pull straight up so the
// ball rises without swinging (its hole stays pointing down) and let it fall onto the spike.
// Here: the ball is its own little physics step at 120 Hz (gravity, a little air drag) on a string that only pulls
// (a distance limit: slack when the ball is closer). A ball meeting a cup that faces up, near the cup's middle and slow
// enough relative to the cup, settles in; too fast or off centre and it bounces off the rim or the cross-piece. A ball in
// a cup rides it, and pops out if the cup is pulled away faster than it falls (that is how you hop it to the next cup).
// It counts after resting half a second. The spike takes a ball landing within about a centimetre of its tip, falling
// slowly, without much sideways drift, with the spike pointing up.
// Points: each called cup trick is worth its number (big cup 18, small cup 24, base cup 22) on the first try, 70% on the second,
// 45% on the third; a miss is a real toss that comes back to hang on the string, or the wrong cup. Capped at 99.
// ACE: a spike catch (any time).
// Layouts: Classic (big, small, big, small, then the spike), Base Cup (big, base, small, base: the little cup on the end
// of the handle, caught with the toy turned upside down), Cup Hop (hop the ball straight from one cup to the next for
// +6 a hop).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { ZenDecor } from './zen-decor.js';
import { Booth } from './base.js';

const STAND = 0.35;
const BR = 0.03, CROSS_Y = 0.035, TIP_Y = 0.118, HANDLE_B = -0.075;   // ball radius; cross-piece, spike tip, handle end (tool frame)
const ANCHOR = new V3(0, CROSS_Y - 0.02, 0);
const HOLD = 0.45, VMAX = { big: 1.7, small: 1.3, spike: 1.15 };      // seconds in the cup to count; slowest-bounce speeds
const TRY = [1, 0.7, 0.45], HOP = 6, DEC = 40;   // (DEC: how hard the scripted players stop their pull, m/s^2)
// the catch spots in the tool frame: where the ball's middle sits when caught, the axis it opens along, centring tolerance
const SPOTS = {
  big: { seat: new V3(0.075 + BR - 0.012, CROSS_Y, 0), axis: new V3(1, 0, 0), tol: 0.021, rim: 0.031, pts: 18, name: 'Big cup' },
  small: { seat: new V3(-0.068 - BR + 0.006, CROSS_Y, 0), axis: new V3(-1, 0, 0), tol: 0.014, rim: 0.024, pts: 24, name: 'Small cup' },
  base: { seat: new V3(0, HANDLE_B - BR + 0.01, 0), axis: new V3(0, -1, 0), tol: 0.016, rim: 0.026, pts: 22, name: 'Base cup' },
  spike: { seat: new V3(0, TIP_Y - 0.005, 0), axis: new V3(0, 1, 0), tol: 0.0074, pts: 0, name: 'Spike' },
};
const LAYOUTS = [
  { name: 'Classic', g: 9.81, L: 0.36, calls: ['big', 'small', 'big', 'small', 'spike'] },
  { name: 'Base Cup', g: 9.81, L: 0.36, calls: ['big', 'base', 'small', 'base', 'spike'] },
  { name: 'Cup Hop', g: 9.81, L: 0.36, calls: ['big', 'small', 'big', 'small', 'spike'], hop: true },
];
// the wooden parts the ball can knock against (capsules a-b, radius), tool frame
const PARTS = [
  [new V3(0, HANDLE_B + 0.04, 0), new V3(0, 0.015, 0), 0.017], [new V3(-0.035, CROSS_Y, 0), new V3(0.035, CROSS_Y, 0), 0.02],
  [new V3(0, 0.02, 0), new V3(0, TIP_Y - 0.018, 0), 0.008],
];
for (const k of ['big', 'small', 'base']) {   // each cup's rim as six little knobs (the ball can sit inside them)
  const S = SPOTS[k], c = k === 'base' ? new V3(0, HANDLE_B, 0) : new V3(Math.sign(S.axis.x) * (k === 'big' ? 0.075 : 0.068), CROSS_Y, 0);
  const u = k === 'base' ? new V3(1, 0, 0) : new V3(0, 1, 0), w = new V3(0, 0, 1);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, p = c.clone().addScaledVector(u, Math.cos(a) * S.rim).addScaledVector(w, Math.sin(a) * S.rim); PARTS.push([p, p, 0.006]); }
}

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const rz = a => new Q().setFromAxisAngle(new V3(0, 0, 1), a);
const segClosest = (p, a, b, out) => { const ab = b.clone().sub(a), L2 = ab.lengthSq(); const u = L2 > 1e-9 ? clamp(p.clone().sub(a).dot(ab) / L2, 0, 1) : 0; return out.copy(a).addScaledVector(ab, u); };
// scripted players: pull speed error (fraction), centring error (m), how much they sink with the ball (0..1),
// reaction before moving under it (s), how long they let the ball settle (s)
const BOT = { pull: [0.1, 0.05, 0.025], aim: [0.03, 0.019, 0.0085], give: [0.1, 0.3, 0.5], drop: [0.16, 0.1, 0.07], react: [0.14, 0.07, 0.04], settle: [0.25, 0.3, 0.4] };

export default class CupAndBall extends Booth {
  static info = {
    id: 'kendama', name: 'Cup and Ball', icon: 'kendama',
    how: 'Pull up sharply and stop: the ball flies up. Catch it in the cup the sign calls. Last, the spike!', ace: 'Land the ball on the spike',
    items: 1, shell: { w: 2.2, d: 1.9, walls: false, back: false, counter: false }, wrap: 1.3,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const snow = p.snow ?? p.white, stone = p.stone ?? p.metal, sand = p.sand ?? p.cream;
    this.spots = {}; for (const key in SPOTS) this.spots[key] = { ...SPOTS[key], tol: L.tol?.[key] ?? SPOTS[key].tol };
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();

    // ---- a raked-sand square with a stepping stone to stand on, a calm backdrop: a paper screen with the trick list
    k.cyl(1.15, 1.18, 0.04, [0, 0.02, -0.2], snow, { seg: 36 });
    k.box(1.2, 0.03, 1.0, [0, 0.05, -0.35], sand, { ground: false });
    for (let i = 0; i < 8; i++) k.box(1.2, 0.004, 0.01, [0, 0.067, -0.8 + i * 0.12], new THREE.Color(sand).multiplyScalar(0.9).getHex(), { ground: false });
    k.cyl(0.32, 0.34, 0.05, [0, 0.03, STAND], stone, { seg: 20 });
    for (const [x, z, s] of [[0.5, -0.7, 0.08], [0.62, -0.55, 0.05], [-0.55, -0.6, 0.07]]) k.sphere(s, [x, 0.06 + s * 0.3, z], stone, { seg: 10, scale: [1.3, 0.6, 1.1] });
    // the screen: a wooden frame with a paper panel and five little plaques (lit one by one as you go)
    for (const s of [-1, 1]) k.box(0.05, 1.7, 0.05, [s * 0.55, 0.85, -1.05], p.wood, {});
    k.box(1.15, 0.05, 0.06, [0, 1.72, -1.05], p.wood, {});
    k.box(1.0, 1.1, 0.01, [0, 1.12, -1.06], p.cream, {});
    k.box(1.15, 0.04, 0.06, [0, 0.55, -1.05], p.wood, {});
    this.plaques = L.calls.map((c, i) => {
      const x = -0.36 + i * 0.18, y = 1.2;
      // a picture of the trick: a cup facing left or right, or the spike
      if (c === 'base') { k.torus(0.03, 0.006, [x, y - 0.01, -1.045], p.dark, { arc: Math.PI, rot: [0, 0, Math.PI], seg: 12, tseg: 4 }); k.box(0.012, 0.06, 0.01, [x, y + 0.03, -1.045], p.dark, {}); }
      else if (c === 'spike') { k.cyl(0.004, 0.012, 0.09, [x, y + 0.03, -1.045], p.dark, { seg: 8 }); }
      else { const s = c === 'big' ? 1 : -1, r = c === 'big' ? 0.04 : 0.03; k.torus(r, 0.006, [x + s * 0.02, y, -1.045], p.dark, { rot: [0, Math.PI / 2, 0], seg: 14, tseg: 4 }); k.box(0.05, 0.012, 0.01, [x - s * 0.02, y, -1.045], p.dark, {}); }
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.075, 20), new THREE.MeshBasicMaterial({ color: p.cloth2, transparent: true, opacity: 0.5 }));
      m.position.set(x, y, -1.049); this.root.add(m);
      return m;
    });
    for (const [x, c] of [[-0.75, p.bulb], [0.75, p.bulb2]]) {
      k.cyl(0.018, 0.022, 1.3, [x, 0.65, -0.95], p.wood, { seg: 8 });
      new ZenDecor(this, 7).paperLantern(x, 1.38, -0.95, 0.9, c);
    }

    // ---- round six: the zen garden behind the screen (gate, raked sand, bamboo fence, a stone lantern), steps in front
    const zd = new ZenDecor(this, 4901 + this.variant);
    zd.zenBack({ w: 2.2, d: 1.9, gate: { z: -1.18, lanterns: false }, gardenZ0: -1.28, rocks: [[-0.4, -1.55, 0.11], [0.35, -1.5, 0.08]],
      groves: [[-0.88, -1.68, 4], [0.88, -1.68, 4]], toro: [0.68, -1.48, 0.85], crystals: [[-0.68, -1.4, 0.9]], moon: { moon: false } });
    zd.stepStones([[-0.55, 0.3, 0.1], [0.6, 0.28, 0.09]]);
    // ---- the ball and its string (drawn here, simulated in _step)
    const ballGeo = merged([
      { geom: new THREE.SphereGeometry(BR, 18, 12), color: p.red },
      { geom: new THREE.TorusGeometry(BR * 1.0, 0.003, 4, 24), color: p.cream, rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CircleGeometry(0.008, 10), color: p.dark, pos: [0, -BR - 0.0005, 0], rot: [Math.PI / 2, 0, 0] },
    ]);
    this.ballMesh = new THREE.Mesh(ballGeo, this.game.material(0, 'vertex'));
    this.root.add(this.ballMesh);
    this.strGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(13 * 3), 3));
    this.string = new THREE.Line(this.strGeo, new THREE.LineBasicMaterial({ color: p.cream }));
    this.string.frustumCulled = false;
    this.root.add(this.string);
    this.b = { p: new V3(), v: new V3(), state: 'hang', spot: null, holdT: 0, counted: false, maxY: 0, launchY: 0, from: null };
    this.prevA = null; this.vc = new V3();
    this.onStep(dt => this._step(dt));
  }

  // ------------------------------------------------------------------ the kendama (a tool)
  makeItem() {
    const p = this.pal, wood = p.wood, pale = new THREE.Color(p.wood).lerp(new THREE.Color(p.cream), 0.45).getHex();
    const cup = (x, s, R, D) => ({ geom: new THREE.CylinderGeometry(R, R * 0.55, D, 18, 1, true), color: pale, pos: [x + s * D / 2 * 0, CROSS_Y, 0], rot: [0, 0, -s * Math.PI / 2] });
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.016, 0.019, CROSS_Y - HANDLE_B, 12), color: wood, pos: [0, (CROSS_Y + HANDLE_B) / 2, 0] },
      { geom: new THREE.CylinderGeometry(0.02, 0.028, 0.022, 16, 1, true), color: pale, pos: [0, HANDLE_B + 0.011, 0] },
      { geom: new THREE.CircleGeometry(0.022, 16), color: new THREE.Color(pale).multiplyScalar(0.85).getHex(), pos: [0, HANDLE_B + 0.012, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.02, 0.02, 0.13, 12), color: pale, pos: [0, CROSS_Y, 0], rot: [0, 0, Math.PI / 2] },
      { ...cup(0.068, 1, 0.031, 0.022) }, { ...cup(-0.062, -1, 0.024, 0.016) },
      { geom: new THREE.CircleGeometry(0.028, 16), color: new THREE.Color(pale).multiplyScalar(0.85).getHex(), pos: [0.062, CROSS_Y, 0], rot: [0, Math.PI / 2, 0] },
      { geom: new THREE.CircleGeometry(0.02, 16), color: new THREE.Color(pale).multiplyScalar(0.85).getHex(), pos: [-0.058, CROSS_Y, 0], rot: [0, -Math.PI / 2, 0] },
      { geom: new THREE.CylinderGeometry(0.003, 0.01, TIP_Y - CROSS_Y - 0.015, 10), color: pale, pos: [0, (TIP_Y + CROSS_Y + 0.015) / 2, 0] },
      { geom: new THREE.TorusGeometry(0.0175, 0.003, 4, 14), color: p.teal, pos: [0, -0.03, 0], rot: [Math.PI / 2, 0, 0] },
      // round six: painted bands by the cups, grain rings on the handle, a brass ring where the string is tied
      ...[-0.036, 0.04].map(x => ({ geom: new THREE.TorusGeometry(0.0205, 0.0022, 4, 16), color: p.accent, pos: [x, CROSS_Y, 0], rot: [0, Math.PI / 2, 0] })),
      ...[-0.052, -0.012, 0.012].map(y => ({ geom: new THREE.TorusGeometry(0.0176 + y * 0.03, 0.0011, 3, 14), color: new THREE.Color(wood).multiplyScalar(0.72).getHex(), pos: [0, y, 0], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.TorusGeometry(0.005, 0.0014, 4, 10), color: p.gold, pos: [0, CROSS_Y - 0.021, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.3, 1.3, STAND - 0.2], [
      { type: 'capsule', r: 0.018, hh: (CROSS_Y - HANDLE_B) / 2, pos: new V3(0, (CROSS_Y + HANDLE_B) / 2, 0) },
    ], { mat: 'wood', mass: 0.15 });
    return this.tool = this.item(t, { kind: 'kendama', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.08 });
  }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.38; return v; }   // it hangs over the stand, the ball dangling

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.call = 0; this.tries = 0; this.awarded = 0; this.raw = 0; this.ended = false; this.landed = 0; this.misses = 0; this.hops = 0;
    this._hang();
    this._showCall();
    this.detail = '';
  }
  get want() { return this.L.calls[this.call]; }

  // ------------------------------------------------------------------ the tool's pose and the ball
  _toolPose(out = { p: new V3(), q: new Q() }) {
    const it = this.tool;
    if (it.state === 'held' || it.state === 'fetch') {
      const a = clamp(1 - (this.game.phys.acc - 1 / 120) / Math.max(1e-3, it.fdt), 0, 1);
      out.p.lerpVectors(it.from.p, it.to.p, a).applyMatrix4(this.inv); out.q.slerpQuaternions(it.from.q, it.to.q, a).premultiply(this.invQ);
    } else {
      const t = it.body.translation(), r = it.body.rotation();
      out.p.set(t.x, t.y, t.z).applyMatrix4(this.inv); out.q.copy(this.invQ).multiply(new Q(r.x, r.y, r.z, r.w));
    }
    return out;
  }
  _hang() {
    const T = this._toolPose(), A = ANCHOR.clone().applyQuaternion(T.q).add(T.p);
    const b = this.b; b.p.copy(A).add(new V3(0, -this.L.L + 0.002, 0)); b.v.set(0, 0, 0); b.state = 'hang'; b.spot = null; b.counted = false; b.from = null;
    this.prevA = null;
  }

  _step(dt) {
    const L = this.L, b = this.b, T = this._toolPose(), q = T.q;
    const A = ANCHOR.clone().applyQuaternion(q).add(T.p);
    if (this.prevA && A.distanceTo(this.prevA) > 0.3) { this._hang(); return; }   // the toy jumped (back to its stand)
    const vA = this.prevA ? A.clone().sub(this.prevA).multiplyScalar(1 / dt) : new V3();
    this.vc.lerp(vA, clamp(dt / 0.02, 0, 1));   // the toy's velocity, smoothed over a few steps
    this.prevA = A.clone();
    const held = this.tool.state === 'held', playing = this.state === 'play' && !this.ended;
    const g = L.g;

    if (b.state === 'cup' || b.state === 'spike') {
      const S = this.spots[b.spot], a = S.axis.clone().applyQuaternion(q), seat = S.seat.clone().applyQuaternion(q).add(T.p);
      b.v.y -= g * dt;
      const rel = b.v.clone().sub(this.vc), along = rel.dot(a);
      const tipped = b.state === 'spike' ? a.y < -0.2 : a.y < 0.35;
      if (!held || tipped || along > 0.02) {
        // it leaves: popped out by a cup pulled away, or rolled out of a tipped cup
        b.from = b.counted ? b.spot : null; b.state = 'air'; b.launchY = b.p.y; b.maxY = b.p.y; b.maxRel = b.p.y - A.y; b.kind = tipped ? 'tip' : 'pop'; b.spikeOff = false;
        b.v.copy(this.vc).addScaledVector(a, Math.max(0, along));
        if (tipped) b.v.add(new V3(0, -0.2, 0)).addScaledVector(a, 0.15);
        b.spot0 = b.spot; b.spot = null;
      } else {
        b.v.copy(this.vc); b.p.copy(seat);
        b.holdT += dt;
        if (!b.counted && b.holdT >= (b.state === 'spike' ? 0.35 : HOLD)) { b.counted = true; if (playing) this._landed(b.spot); }
        return;
      }
    }
    // flying or hanging
    b.v.y -= g * dt;
    // air drag; a hanging ball's swing dies away quickly (relative to the hand, so a pull isn't slowed)
    if (b.state === 'hang') {
      const dh = b.p.clone().sub(A).normalize(), rel = b.v.clone().sub(vA), tan = rel.addScaledVector(dh, -rel.dot(dh));
      b.v.addScaledVector(tan, -2.2 * Math.sqrt(g / L.L) * dt);   // about critical damping: the swing dies in a moment
    } else b.v.multiplyScalar(1 - 0.15 * dt);
    const prev = b.p.clone();
    b.p.addScaledVector(b.v, dt);
    if (b.state === 'air') { b.maxY = Math.max(b.maxY, b.p.y); b.maxRel = Math.max(b.maxRel, b.p.y - A.y); }
    if (held) {
      // catches first
      for (const key in this.spots) {
        const S = this.spots[key], a = S.axis.clone().applyQuaternion(q);
        if (a.y < (key === 'spike' ? 0.8 : 0.45)) continue;
        const seat = S.seat.clone().applyQuaternion(q).add(T.p), d = b.p.clone().sub(seat), h = d.dot(a), lat = d.clone().addScaledVector(a, -h).length();
        const rel = b.v.clone().sub(this.vc), into = rel.dot(a);
        // a slow ball resting on a cup's rim with its middle inside the rim rolls in; anything else needs a clean landing
        const rolls = key !== 'spike' && rel.length() < 0.3 && h < 0.045 && h > -0.02 && lat < S.rim - 0.005;
        if (!rolls && (into >= 0 || h > 0.025 || h < -0.02 || lat > S.tol)) continue;
        const side = rel.clone().addScaledVector(a, -into).length();
        if (rel.length() > VMAX[key] || (key === 'spike' && (side > 0.5 || b.spikeOff))) continue;   // too fast: it knocks off the rim
        this._settle(key, b, seat);
        return;
      }
      // the wooden parts
      const c = new V3();
      for (let pi = 0; pi < PARTS.length; pi++) {
        const [pa, pb, r] = PARTS[pi];
        const A1 = pa.clone().applyQuaternion(q).add(T.p), B1 = pb.clone().applyQuaternion(q).add(T.p);
        segClosest(b.p, A1, B1, c);
        const n = b.p.clone().sub(c), dist = n.length(), R = r + BR;
        if (dist >= R || dist < 1e-6) continue;
        n.divideScalar(dist);
        if (pi === 2) b.spikeOff = true;   // knocked on the spike's side: no clean landing on it this toss
        b.p.copy(c).addScaledVector(n, R);
        const rel = b.v.clone().sub(this.vc), vn = rel.dot(n);
        if (vn < 0) {
          b.v.copy(this.vc).add(rel.addScaledVector(n, -1.35 * vn).multiplyScalar(0.85));
          if (-vn > 0.4) { this.game.audio?.play('thunk', { pos: this.kit.toWorld(b.p), strength: clamp(-vn / 3, 0.2, 0.7) }); this.tool.hand?.pulse(clamp(-vn / 4, 0.15, 0.5), 25); }
        }
      }
    }
    // the string only pulls
    const d = b.p.clone().sub(A), len = d.length(), Ls = L.L;
    if (len > Ls) {
      d.divideScalar(len);
      b.p.copy(A).addScaledVector(d, Ls);
      const rel = b.v.clone().sub(vA), r = rel.dot(d);
      if (r > 0) {
        b.v.addScaledVector(d, -r * 1.05);
        if (b.state === 'air') {
          // a miss is a real toss (a pull that sent it up 12 cm or more, or a hop out of a cup) that comes back to the string
          const real = b.kind !== 'tip' && b.maxY - b.launchY > (b.kind === 'pull' ? 0.12 : 0.06) && b.p.y < A.y;
          b.state = 'hang';
          if (real && playing) this._miss('tug');
          if (r > 0.6) this.tool.hand?.pulse(clamp(r / 4, 0.2, 0.6), 30);
        }
      }
    } else if (b.state === 'hang' && len < Ls - 0.015 && b.v.y > 0.2) { b.state = 'air'; b.launchY = prev.y; b.maxY = b.p.y; b.maxRel = b.p.y - A.y; b.from = null; b.kind = 'pull'; b.spikeOff = false; }
    if (b.p.y < BR + 0.06) { b.p.y = BR + 0.06; b.v.y = Math.abs(b.v.y) * 0.2; b.v.x *= 0.6; b.v.z *= 0.6; }
  }

  _settle(key, b, seat) {
    const fromOther = b.state === 'air' && b.from && b.from !== key, quick = b.state === 'air' && b.maxY - b.launchY < 0.06;
    b.state = key === 'spike' ? 'spike' : 'cup'; b.spot = key; b.holdT = 0;
    b.counted = quick && b.from === key;   // a tiny jiggle in the same cup doesn't count it twice
    b.hop = fromOther && !quick;
    b.p.copy(seat); b.v.copy(this.vc);
    const at = this.kit.toWorld(seat);
    this.game.audio?.play('thunk', { pos: at, strength: 0.5 });
    this.game.audio?.play('tick', { pos: at, strength: 0.4 });
    this.tool.hand?.pulse(0.4, 35);
  }

  _landed(key) {
    const at = this.kit.toWorld(this.b.p.clone().add(new V3(0, 0.12, 0)));
    this.log.push({ ev: 'land', spot: key, want: this.want, hop: !!this.b.hop, t: +this.turnTime.toFixed(2) });
    if (key === 'spike') {
      this.makeAce(at);
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.detail = `On the spike! (${this.landed} cup tricks)`;
      this.ended = true;
      this.later(1.5, () => this.clear());
      return;
    }
    if (key !== this.want) { this._miss('wrong'); return; }
    let pts = this.spots[key].pts * TRY[this.tries];
    if (this.L.hop && this.b.hop) { pts += HOP; this.hops++; }
    this.raw += pts; this.landed++;
    const total = Math.min(99, Math.round(this.raw));
    if (total > this.awarded) { this.award(total - this.awarded, this.b.hop && this.L.hop ? 'hop!' : this.spots[key].name.toLowerCase() + '!', at); this.awarded = total; }
    this.game.fx?.burst?.('sparkle', at, this.pal.cloth1, 0.5);
    this._next();
  }
  _miss(why) {
    this.misses++; this.tries++;
    this.log.push({ ev: 'miss', why, want: this.want, t: +this.turnTime.toFixed(2) });
    if (this.tries >= 3) {
      this.game.fx?.say?.(`${this.spots[this.want].name}: next time!`, this.kit.toWorld([0, 1.55, -0.9]));
      this._next();
    } else if (why === 'wrong') this.game.fx?.say?.(`That was the other cup. ${this.spots[this.want].name}!`, this.kit.toWorld([0, 1.55, -0.9]));
  }
  _next() {
    this.call++; this.tries = 0;
    this.detail = `${this.landed} cup trick${this.landed === 1 ? '' : 's'}${this.hops ? `, ${this.hops} hops` : ''}`;
    if (this.call >= this.L.calls.length) { this.ended = true; this.later(0.9, () => this.clear()); }
    this._showCall();
  }
  _showCall() {
    this.plaques.forEach((m, i) => { m.material.color.set(i === this.call ? (this.L.calls[i] === 'spike' ? this.pal.gold : this.pal.bulb) : i < this.call ? this.pal.cloth1 : this.pal.cloth2); m.material.opacity = i === this.call ? 0.9 : 0.45; });
    if (this.state === 'play' && this.call < this.L.calls.length && this.call > 0) this.game.fx?.say?.(`Next: ${this.spots[this.want].name}`, this.kit.toWorld([0, 1.55, -0.9]));
  }

  // ------------------------------------------------------------------ per frame: drawing the ball and the string
  tick() {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.15) this.toTray(tool);
    if (this.state === 'play' && this.turnTime > 90 && !this.ended) { this.ended = true; this.later(0.5, () => this.clear()); }
    this._draw();
  }
  idleTick() { this._draw(); }
  _draw() {
    const b = this.b, T = this._toolPose(), A = ANCHOR.clone().applyQuaternion(T.q).add(T.p);
    this.ballMesh.position.copy(b.p);
    // the hole faces the way the ball came off the string (down while it hangs or flies straight)
    const toA = A.clone().sub(b.p);
    if (toA.lengthSq() > 1e-6) this.ballMesh.quaternion.setFromUnitVectors(new V3(0, -1, 0), toA.normalize().negate());
    const pos = this.strGeo.attributes.position, Ls = this.L.L, len = A.distanceTo(b.p), sag = Math.sqrt(Math.max(0, Ls * Ls - len * len)) * 0.5;
    const tieOn = b.p.clone().add(new V3(0, BR * 0.6, 0));
    for (let i = 0; i <= 12; i++) {
      const s = i / 12, pt = new V3().lerpVectors(A, tieOn, s);
      pt.y -= sag * 4 * s * (1 - s);
      pos.setXYZ(i, pt.x, pt.y, pt.z);
    }
    pos.needsUpdate = true;
  }

  afterThrow(item) { if (item === this.tool) this.toTray(item); }
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return [this.kit.toWorld(this.b.p)]; }

  // ------------------------------------------------------------------ a scripted player
  // Holds the toy turned so the called cup faces up (upright for the spike), waits for the ball to hang still, pulls up
  // and stops, watches the ball, slides the cup under where it will come down and sinks with it as it lands. After a
  // catch it tips the ball out (or, on Cup Hop, pops it straight up into the next cup).
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', sg = this.side || 1, L = this.L, g = L.g;
    const G = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const home = new V3(0.12 * sg, 0.98 + (this.fitY || 0), STAND - 0.32);
    await d.grab(side, this.tool, this.kit.toWorld(home.clone().add(new V3(0, 0.25, 0))));
    const qFor = key => key === 'big' ? rz(Math.PI / 2) : key === 'small' ? rz(-Math.PI / 2) : key === 'base' ? rz(Math.PI) : new Q();
    const qDump = key => key === 'big' ? rz(-Math.PI / 2) : key === 'small' ? rz(Math.PI / 2) : key === 'base' ? new Q() : rz(Math.PI);
    const hp = home.clone(), hq = qFor(this.want);
    const b = this.b;
    let yc0 = null, phase = 'settle', pt = 0, u = 0, dir = new V3(), err = new V3(), stopV = 0, trackFor = null, sinking = false;
    const seatOf = (key, q, at = hp) => this.spots[key].seat.clone().applyQuaternion(q).add(at);
    const turnTo = (goal, dt, rate = 7) => { const a = hq.angleTo(goal); if (a > 1e-4) hq.rotateTowards(goal, rate * dt); };
    const moveTo = (goal, v, dt) => { const dv = goal.clone().sub(hp), l = dv.length(), s = v * dt; if (l > s) hp.addScaledVector(dv, s / l); else hp.copy(goal); return l; };
    await d.custom(side, (h, t, dt) => {
      if (!alive()) return true;
      pt += dt;
      const key = this.want;
      if (phase === 'settle') {
        if (b.state === 'cup' || b.state === 'spike') {
          phase = L.hop && b.counted && b.state === 'cup' && key !== 'spike' && key !== b.spot ? 'flick' : 'dump'; pt = 0; u = 0;
        } else {
          turnTo(qFor(key), dt); moveTo(home, 0.8, dt);
          const An = ANCHOR.clone().applyQuaternion(hq).add(hp), under = Math.hypot(b.p.x - An.x, b.p.z - An.z);
          if (b.state === 'hang' && b.v.length() < 0.1 && under < 0.03 && pt > P.settle && hq.angleTo(qFor(key)) < 0.02 && hp.distanceTo(home) < 0.005) {
            phase = 'pull'; pt = 0;
            // how fast to pull so the ball tops out about 9 cm over the catch spot
            const S = seatOf(key, hq), A = ANCHOR.clone().applyQuaternion(hq).add(hp);
            // the ball flies on from where the hand starts to stop; the cup itself rises u^2 / 2 DEC more while it stops
            const rise = (S.y - (A.y - L.L)) + 0.09;
            u = Math.sqrt(rise / (1 / (2 * g) - 1 / (2 * DEC))) * (1 + P.pull * G());
            dir.set(0, 1, 0); stopV = u;
          }
        }
      } else if (phase === 'pull' || phase === 'flick') {
        // speed up for a moment, then stop hard: the ball flies on
        const acc = phase === 'pull' ? 0.04 : 0.04, cruise = phase === 'pull' ? 0.03 : 0.02;
        if (phase === 'flick' && u === 0) { u = Math.sqrt(2 * g * 0.16) * (1 + P.pull * G()); dir.set(0, 1, 0); stopV = u; trackFor = this.want; }
        let v = 0;
        if (pt < acc) v = stopV * pt / acc; else if (pt < acc + cruise) v = stopV; else v = Math.max(0, stopV - DEC * (pt - acc - cruise));
        hp.addScaledVector(dir, v * dt);
        if (phase === 'flick') turnTo(qFor(this.want), dt, 9);
        if (v <= 0) { phase = 'watch'; pt = 0; err.set(P.aim * G(), 0, P.aim * G()); sinking = false; trackFor = this.want; yc0 = null; }
      } else if (phase === 'watch') {
        turnTo(qFor(trackFor), dt, 9);
        if (b.state === 'cup' || b.state === 'spike') { phase = 'hold'; pt = 0; }
        else if (b.state === 'hang' || pt > 4 || hp.distanceTo(home) > 0.4) { phase = b.state === 'hang' ? 'settle' : 'dump'; pt = 0; }
        else if (!sinking && b.v.y > 0.9 * Math.sqrt(g / 9.81) && b.p.y < seatOf(trackFor, hq).y + 0.03) {
          // it is still coming up past the toy: lean the toy back out of its way
          const dodge = hp.clone(); dodge.z = Math.max(hp.z, b.p.z + 0.11); moveTo(dodge, 2.2, dt);
        }
        else if (pt > P.react && (b.v.y < 0.9 * Math.sqrt(g / 9.81) || sinking)) {   // near its top: go under it
          // where it comes down through a height a little under its top
          const vy = b.v.y, top = b.p.y + Math.max(0, vy) * vy / (2 * g);
          if (yc0 === null) yc0 = top - P.drop;   // pick the catch height once, as it tops out
          const yc = yc0;
          const tc = (Math.max(0, vy) + Math.sqrt(Math.max(0, vy * vy + 2 * g * (b.p.y - yc)))) / g;
          const land = new V3(b.p.x + b.v.x * tc, yc, b.p.z + b.v.z * tc).add(err);
          const seat = seatOf(trackFor, hq);
          if (!sinking) {
            const goal = hp.clone().add(land.clone().sub(seat));
            if (seat.y > yc + 0.01 && Math.hypot(seat.x - land.x, seat.z - land.z) > 0.03) { goal.x = hp.x; goal.z = hp.z; }   // first down beside it, then in under it
            moveTo(goal, 2.2, dt);
            if (vy < 0 && b.p.y - seat.y < 0.07 && b.p.y > seat.y && Math.hypot(seat.x - land.x, seat.z - land.z) < 0.03) sinking = true;
          } else {
            // give with it: sink the cup at a fraction of the ball's speed, and drift with it sideways
            // (once it has come to rest on the toy without dropping in, hold still and let it roll off)
            if (b.v.clone().sub(this.vc).length() > 0.15 || b.p.y - seatOf(trackFor, hq).y > 0.05) {
              hp.add(new V3(b.v.x, Math.min(0, b.v.y) * P.give, b.v.z).multiplyScalar(dt));
              const off = b.p.clone().add(err).sub(seatOf(trackFor, hq)); off.y = 0;
              hp.addScaledVector(off, clamp(dt * 12, 0, 1));
            }
          }
        }
      } else if (phase === 'hold') {
        moveTo(hp.clone(), 0, dt);
        if (b.state !== 'cup' && b.state !== 'spike') { phase = 'settle'; pt = 0; }
        else if (b.counted && pt > 0.15) { phase = 'settle'; pt = 0; }
      } else if (phase === 'dump') {
        turnTo(qDump(b.spot || 'big'), dt, 4);
        moveTo(home, 0.6, dt);
        if (b.state === 'hang' && pt > 0.6) { phase = 'settle'; pt = 0; }
        if (pt > 3) { phase = 'settle'; pt = 0; }
      }
      h.pos.copy(this.kit.toWorld(hp)); h.quat.copy(this.rootQ).multiply(hq);
      h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return false;
    });
  }
}

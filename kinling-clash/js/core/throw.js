// How a throw leaves your hand.
//
// What good VR throwing does (and what this does):
//  - Never trust a single frame. We keep ~150 ms of positions of the HELD OBJECT (not the controller), so a flick of the
//    wrist that swings the ball round the grip counts, like it does with a real ball.
//  - Fit a line through a short window of samples (least squares over ~5 frames) instead of averaging: an average mixes in
//    the wind-up and comes out slow.
//  - People let go a little late, after the hand has already started to slow down. So we look at the windows ending in the
//    last ~60 ms and take the fastest one (its direction too). That's the "release timing compensation" most games use.
//  - When the headset reports its own controller velocity (WebXR linearVelocity), we blend it in: it is filtered by the
//    tracking system and helps on fast flicks.
//  - A gentle aim helper (per player: OFF / GENTLE / HELPER) bends the throw a small way toward the nearest target the booth
//    names. It never adds more than a set fraction, so a bad throw stays a miss.
import { V3, Q, clamp } from './util.js';

export const THROW = {
  WINDOW: 0.07,        // seconds per regression window (~5 frames at 72 Hz)
  LOOKBACK: 0.06,      // consider windows that end up to this long before release
  KEEP: 0.2,           // seconds of history kept
  GAIN: 1.02,          // global multiplier on release speed: the 5-frame fit reads ~2% slow at the peak (tests/sim measured)
  RT_BLEND: 0.6,       // share of the headset's own velocity in the blend, when it has one (its tracking is filtered and
                       // sampled faster than our frames; trusted more after the owner's first headset test, 2026-12-07)
  MAX_SPEED: 24,       // m/s, sanity cap
  // aim helper per level: [max share of the correction, how far off (m) a throw can be and still get help, max change of speed]
  ASSIST: { off: [0, 0, 0], gentle: [0.35, 0.45, 0.08], helper: [0.7, 0.9, 0.15] },
  LATERAL: 0.3,        // share of the help that may steer left/right
};

export class Tracker {
  constructor() { this.s = []; }
  clear() { this.s.length = 0; }
  push(t, p, q, rtVel) {
    this.s.push({ t, p: p.clone(), q: q ? q.clone() : null, rt: rtVel ? rtVel.clone() : null });
    while (this.s.length > 2 && t - this.s[0].t > THROW.KEEP) this.s.shift();
  }
  // least-squares velocity over samples with t in (t1 - win, t1]
  fit(t1, win = THROW.WINDOW) {
    const pts = this.s.filter(x => x.t <= t1 + 1e-6 && x.t > t1 - win - 1e-6);
    if (pts.length < 2) return null;
    let st = 0; for (const x of pts) st += x.t; st /= pts.length;
    const mp = new V3(); for (const x of pts) mp.add(x.p); mp.multiplyScalar(1 / pts.length);
    let den = 0; const num = new V3(), d = new V3();
    for (const x of pts) { const dt = x.t - st; den += dt * dt; num.addScaledVector(d.copy(x.p).sub(mp), dt); }
    if (den < 1e-9) return null;
    return num.multiplyScalar(1 / den);
  }
  // release velocity with late-release compensation
  velocity(now) {
    if (this.s.length < 2) return new V3();
    let best = null, bestSpeed = -1;
    for (const x of this.s) {
      if (x.t < now - THROW.LOOKBACK - 1e-6) continue;
      const v = this.fit(x.t);
      if (v && v.length() > bestSpeed) { best = v; bestSpeed = v.length(); }
    }
    if (!best) best = this.fit(now, THROW.WINDOW * 2) || new V3();
    // blend the headset's own velocity (peak in the same window) when present
    let rtBest = null, rtSpeed = -1;
    for (const x of this.s) if (x.rt && x.t >= now - THROW.LOOKBACK && x.rt.length() > rtSpeed) { rtBest = x.rt; rtSpeed = x.rt.length(); }
    if (rtBest) best.lerp(rtBest, THROW.RT_BLEND);
    if (best.length() > THROW.MAX_SPEED) best.setLength(THROW.MAX_SPEED);
    return best;
  }
  // angular velocity (rad/s, world) from the last two orientations
  spin() {
    const n = this.s.length;
    if (n < 3 || !this.s[n - 1].q) return new V3();
    const a = this.s[n - 3], b = this.s[n - 1];
    const dt = b.t - a.t; if (dt <= 0) return new V3();
    const dq = b.q.clone().multiply(a.q.clone().invert());
    if (dq.w < 0) { dq.x *= -1; dq.y *= -1; dq.z *= -1; dq.w *= -1; }
    const ang = 2 * Math.acos(clamp(dq.w, -1, 1));
    const s = Math.sqrt(1 - dq.w * dq.w);
    if (s < 1e-5 || ang < 1e-5) return new V3();
    return new V3(dq.x / s, dq.y / s, dq.z / s).multiplyScalar(ang / dt);
  }
}

// Where a ballistic object (no drag) is at time t.
export function ballisticAt(p0, v, t, g = 9.81, out = new V3()) {
  return out.set(p0.x + v.x * t, p0.y + v.y * t - 0.5 * g * t * t, p0.z + v.z * t);
}

// Velocity that reaches `target` from `p0` in `t` seconds.
export function velForTime(p0, target, t, g = 9.81) {
  return new V3((target.x - p0.x) / t, (target.y - p0.y + 0.5 * g * t * t) / t, (target.z - p0.z) / t);
}

// Velocity that reaches `target` with launch speed `speed` (low arc if possible, `high` for a lob). null if out of reach.
export function velForSpeed(p0, target, speed, high = false, g = 9.81) {
  const dx = target.x - p0.x, dz = target.z - p0.z, dy = target.y - p0.y;
  const x = Math.hypot(dx, dz);
  const v2 = speed * speed;
  const disc = v2 * v2 - g * (g * x * x + 2 * dy * v2);
  if (disc < 0) return null;
  const ang = Math.atan2(v2 + (high ? 1 : -1) * Math.sqrt(disc), g * x);
  const h = Math.cos(ang) * speed;
  return new V3(dx / x * h, Math.sin(ang) * speed, dz / x * h);
}

// Closest approach of a throw to a point: { t, dist }.
export function closest(p0, v, target, g = 9.81, tMax = 3) {
  let best = { t: 0, dist: Infinity };
  const p = new V3();
  for (let t = 0; t <= tMax; t += 0.01) {
    ballisticAt(p0, v, t, g, p);
    const d = p.distanceTo(target);
    if (d < best.dist) best = { t, dist: d };
    if (p.y < target.y - 2) break;
  }
  return best;
}

// The aim helper. targets: array of V3 (centres the booth wants you to hit). level: 'off' | 'gentle' | 'helper'.
export function assist(p0, v, targets, level = 'gentle', g = 9.81) {
  const [share, reach, maxSpeedChange] = THROW.ASSIST[level] || THROW.ASSIST.off;
  if (!share || !targets?.length || v.length() < 1.2) return v.clone();
  let best = null;
  for (const tg of targets) {
    const c = closest(p0, v, tg, g);
    if (c.dist < reach && (!best || c.dist < best.c.dist)) best = { tg, c };
  }
  if (!best || best.c.t < 0.05) return v.clone();
  // help fades out toward the edge of reach, so a near miss gets most of the help and a wide one little
  const k = share * (1 - best.c.dist / reach);
  const need = velForTime(p0, best.tg, best.c.t, g);
  // People misjudge distance and height in VR far more than direction (CHI 2020), so the helper fixes the throw
  // in its own vertical plane at full strength and only nudges it sideways (LATERAL of the strength).
  const corr = need.sub(v);
  const side = new V3(-v.z, 0, v.x); if (side.lengthSq() > 1e-9) side.normalize();
  const lat = side.multiplyScalar(corr.dot(side));
  corr.sub(lat).addScaledVector(lat, THROW.LATERAL);
  const out = v.clone().addScaledVector(corr, k);
  const s0 = v.length(), s1 = out.length();
  if (Math.abs(s1 - s0) > s0 * maxSpeedChange) out.setLength(s0 * (1 + Math.sign(s1 - s0) * maxSpeedChange));
  return out;
}

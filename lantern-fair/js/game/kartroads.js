// The go-kart roads on Mars (2026-12-10): pure layout maths, no three.js, nothing built at import time.
// karts.js drives on them; worlds.js (Mars scenery) and life.js (props) ask kartKeepOut() so nothing stands in the way.
// Coordinates follow districts.js: a point at angle a round the plaza and radius r is (x = sin a * r, z = cos a * r).
//
//   RED CANYON RING   the main circuit round the outskirts (r 57-69, two lanes, 7.2 m of tarmac), driven with the angle
//                     increasing. Gentle the whole way round: no bend tighter than about 30 m.
//   ROCKET ROW        an inner street past the chrome rocket and the dome garden; leaves and rejoins the ring (shorter)
//   CANYON DRIVE      an outer street that swings out toward the mesas behind the Ferris wheel (longer, scenic)
//   PIT LANE          the garage's lane out to the ring (a speed limit while you're on it)
//   GARAGE            the Kart Club pavilion on the plaza's west side (angle 1.5 pi, r 40.2-49.4), four bays
//
// Every road is a polyline with a tarmac half-width W and a verge V (kerb, then sand) on each side; the drivable area is
// the union of all of them. Streets with "flat ends" stop square (their ends sit inside another road).
const PI = Math.PI, TAU = PI * 2;

export const ROAD = {
  MAIN: { W: 3.6, V: 2.4 },       // the ring: 7.2 m of tarmac, 2.4 m of kerb and sand each side
  STREET: { W: 3.0, V: 2.0 },
  PAD: { W: 5.2, V: 0.8 },        // the garage floor (paved all over)
  KERB: 0.45,                     // kerb width past the tarmac edge
  LOOP_N: 400,                    // samples round the ring (one every ~0.95 m; branch ends land on samples)
};
export const START_A = 1.54 * PI;   // the gold start arch, just past the pit lane (laps run with the angle increasing)
export const PIT_R = 52.5;          // closer to the plaza than this: the pit speed limit
export const GARAGE = {
  x0: -49.4, x1: -40.2, cx: -44.8,  // the pavilion floor (x), centred on z = 0; roads stay outside r 40
  kartX: -44.1, bays: [-3.9, -1.3, 1.3, 3.9], yaw: PI / 2,   // karts parked facing the pit lane (-x)
};
export const PATH = { x0: -40.2, x1: -18, half: 1.3 };   // the promenade from the walkers' ring path (13-19 m) to the garage

// Radius of the ring at each angle (angle / pi, metres): kept 6 m clear of the Deco towers, domes and rockets, and
// bulging out at 0.35-0.55 pi so Rocket Row runs inside it with room between.
const KNOTS = [[0, 60], [0.12, 59], [0.25, 62], [0.35, 65.5], [0.43, 67], [0.52, 65.5], [0.62, 61], [0.75, 58], [0.88, 57.5],
  [1.0, 58.5], [1.12, 57.5], [1.25, 58], [1.38, 59.5], [1.5, 60], [1.62, 59.5], [1.75, 59], [1.88, 58.5]];

export function loopR(a) {
  let t = ((a / PI) % 2 + 2) % 2;
  const n = KNOTS.length, A = i => KNOTS[((i % n) + n) % n][0] + 2 * Math.floor(i / n), R = i => KNOTS[((i % n) + n) % n][1];
  let i = 0; while (i < n - 1 && !(t >= A(i) && t < A(i + 1))) i++;
  if (t < A(0)) t += 2;
  const a0 = A(i), a1 = A(i + 1), h = a1 - a0, u = (t - a0) / h;
  const m = j => (R(j + 1) - R(j - 1)) / (A(j + 1) - A(j - 1));
  const m0 = m(i) * h, m1 = m(i + 1) * h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * R(i) + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * R(i + 1) + (u3 - u2) * m1;
}
const polar = (a, r) => [Math.sin(a) * r, Math.cos(a) * r];

// ------------------------------------------------------------------ polylines
function makeRoad(id, name, pts, { closed = false, W, V, flatEnds = !closed, kind = 'street', y = 0.018 }) {
  const n = pts.length, P = new Float64Array(n * 2), cum = new Float64Array(n + (closed ? 1 : 0));
  pts.forEach((p, i) => { P[i * 2] = p[0]; P[i * 2 + 1] = p[1]; });
  for (let i = 1; i < cum.length; i++) { const j = i % n, k = i - 1; cum[i] = cum[i - 1] + Math.hypot(P[j * 2] - P[k * 2], P[j * 2 + 1] - P[k * 2 + 1]); }
  const len = cum[cum.length - 1];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, P[i * 2]); x1 = Math.max(x1, P[i * 2]); z0 = Math.min(z0, P[i * 2 + 1]); z1 = Math.max(z1, P[i * 2 + 1]); }
  const m = W + V + 2;
  return { id, name, P, cum, n, len, closed, W, V, flatEnds, kind, y, box: [x0 - m, x1 + m, z0 - m, z1 + m] };
}
// A point at arc length s (wraps on closed roads, clamps on open ones): { x, z, tx, tz } (unit tangent).
export function roadAt(road, s, out = {}) {
  const { P, cum, n, len, closed } = road;
  if (closed) s = ((s % len) + len) % len; else s = Math.max(0, Math.min(len, s));
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid; }
  const i = lo, j = closed ? (i + 1) % n : Math.min(i + 1, n - 1);
  const seg = cum[i + 1] - cum[i] || 1, t = (s - cum[i]) / seg;
  const ax = P[i * 2], az = P[i * 2 + 1], bx = P[j * 2], bz = P[j * 2 + 1], dl = Math.hypot(bx - ax, bz - az) || 1;
  out.x = ax + (bx - ax) * t; out.z = az + (bz - az) * t; out.tx = (bx - ax) / dl; out.tz = (bz - az) / dl; out.i = i;
  return out;
}
// Nearest point on a road to (x, z): lateral distance d, arc position s, tangent, and how far inside the drivable area
// you are (inset, metres; negative = outside) with the outward normal at that edge (nx, nz).
export function nearest(road, x, z, out = {}) {
  const { P, cum, n, closed } = road, segs = closed ? n : n - 1;
  let best = Infinity, bi = 0, bt = 0;
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % n, ax = P[i * 2], az = P[i * 2 + 1], ex = P[j * 2] - ax, ez = P[j * 2 + 1] - az;
    const L2 = ex * ex + ez * ez || 1e-9;
    let t = ((x - ax) * ex + (z - az) * ez) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - (ax + ex * t), dz = z - (az + ez * t), d2 = dx * dx + dz * dz;
    if (d2 < best) { best = d2; bi = i; bt = t; }
  }
  const j = (bi + 1) % n, ax = P[bi * 2], az = P[bi * 2 + 1], ex = P[j * 2] - ax, ez = P[j * 2 + 1] - az, L = Math.hypot(ex, ez) || 1;
  const px = ax + ex * bt, pz = az + ez * bt, d = Math.sqrt(best);
  out.d = d; out.s = cum[bi] + (cum[bi + 1] - cum[bi]) * bt; out.px = px; out.pz = pz; out.tx = ex / L; out.tz = ez / L;
  out.inset = road.W + road.V - d;
  if (d > 1e-6) { out.nx = (x - px) / d; out.nz = (z - pz) / d; } else { out.nx = -out.tz; out.nz = out.tx; }
  out.side = (x - px) * -out.tz + (z - pz) * out.tx;   // >0: right of the direction of travel
  if (road.flatEnds) {
    // square ends: the start and the end of the road are edges too
    const sx = P[2] - P[0], sz = P[3] - P[1], sl = Math.hypot(sx, sz) || 1, a0 = ((x - P[0]) * sx + (z - P[1]) * sz) / sl;
    const k = n - 1, fx = P[k * 2] - P[k * 2 - 2], fz = P[k * 2 + 1] - P[k * 2 - 1], fl = Math.hypot(fx, fz) || 1, a1 = ((P[k * 2] - x) * fx + (P[k * 2 + 1] - z) * fz) / fl;
    const lat = road.W + road.V - (a0 < 0 || a1 < 0 ? Math.abs(out.side) : d);
    if (a0 < 0 || a1 < 0) out.d = Math.abs(out.side);
    if (a0 < lat && a0 <= a1) { out.inset = a0; out.nx = -sx / sl; out.nz = -sz / sl; out.end = true; }
    else if (a1 < lat) { out.inset = a1; out.nx = fx / fl; out.nz = fz / fl; out.end = true; }
    else out.inset = lat;
  }
  return out;
}

// ------------------------------------------------------------------ the layout (built once, on first use)
let LAYOUT = null;
export function layout() {
  if (LAYOUT) return LAYOUT;
  const N = ROAD.LOOP_N, loopPts = [];
  for (let i = 0; i < N; i++) { const a = i / N * TAU; loopPts.push(polar(a, loopR(a))); }
  const main = makeRoad('main', 'Red Canyon Ring', loopPts, { closed: true, ...ROAD.MAIN, kind: 'main', y: 0.02 });
  const loopAt = a => polar(a, loopR(a));
  // a branch: control points (angle / pi, radius) between two ring samples; phantom points along the ring before and
  // after make it leave and rejoin the ring along its direction
  const branch = (id, name, a1, a2, ctrl) => {
    const A1 = a1 * PI, A2 = a2 * PI;
    const cps = [loopAt(A1 - 0.06 * PI), loopAt(A1), ...ctrl.map(([a, r]) => polar(a * PI, r)), loopAt(A2), loopAt(A2 + 0.06 * PI)];
    const dense = [];
    for (let i = 1; i < cps.length - 2; i++) for (let k = 0; k < 40; k++) dense.push(catmull(cps[i - 1], cps[i], cps[i + 1], cps[i + 2], k / 40));
    dense.push(cps[cps.length - 2]);
    const r = makeRoad(id, name, resample(dense, 1.0), { ...ROAD.STREET, kind: 'street', y: 0.018 }); r.a1 = A1; r.a2 = A2; return r;
  };
  const rocket = branch('rocket', 'Rocket Row', 0.23, 0.63, [[0.30, 58.8], [0.365, 55.6], [0.43, 54.6], [0.495, 55.6], [0.56, 58.8]]);
  const canyon = branch('canyon', 'Canyon Drive', 0.76, 1.24, [[0.84, 62], [0.92, 69.5], [1.0, 72.5], [1.08, 69.5], [1.16, 62]]);
  const lanePts = []; for (let x = -42; x >= -64.001; x -= 1) lanePts.push([x, 0]);   // overlaps the garage floor and the ring by 6+ m (square ends inside them never act as walls)
  const lane = makeRoad('pit', 'Pit Lane', lanePts, { ...ROAD.STREET, kind: 'pit', y: 0.017 });
  const pad = makeRoad('garage', 'Kart Club', [[GARAGE.x1, 0], [GARAGE.x0, 0]], { ...ROAD.PAD, kind: 'pad', y: 0.022 });
  const roads = [main, rocket, canyon, lane, pad];
  // the bots' laps: the ring from the start arch, or with one of the streets in place of the ring between its ends
  const iOf = a => Math.round(((a % TAU) + TAU) % TAU / TAU * N) % N;
  const ringFrom = (a0, a1) => { const out = []; let i = iOf(a0); const j = iOf(a1); for (let c = 0; c <= N; c++) { out.push(loopPts[i]); if (i === j && c > 0) break; i = (i + 1) % N; } return out; };
  const route = (via) => {
    let pts;
    if (!via) pts = ringFrom(START_A, START_A + TAU - 1e-6).concat([loopPts[iOf(START_A)]]);
    else {
      const b = [];
      for (let i = 0; i < via.n; i++) b.push([via.P[i * 2], via.P[i * 2 + 1]]);
      pts = ringFrom(START_A, via.a1).concat(b.slice(1, -1), ringFrom(via.a2, START_A));
    }
    const W = pts.map(p => (via && nearest(via, p[0], p[1]).d < 0.5 && nearest(main, p[0], p[1]).d > 0.5) ? via.W : main.W);
    const r = makeRoad('route', 'route', pts, { W: 3, V: 0, closed: false, flatEnds: false });
    r.Wat = W;
    return r;
  };
  LAYOUT = { roads, main, rocket, canyon, lane, pad, routes: { ring: route(null), rocket: route(rocket), canyon: route(canyon) }, startS: nearest(main, ...loopAt(START_A)).s };
  return LAYOUT;
}
function catmull(p0, p1, p2, p3, t) {
  // centripetal Catmull-Rom (no loops or cusps on uneven spacing)
  const d = (a, b) => Math.pow(Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, 0.5);
  const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3), u = t1 + (t2 - t1) * t;
  const L = (a, b, ta, tb) => [((tb - u) * a[0] + (u - ta) * b[0]) / (tb - ta), ((tb - u) * a[1] + (u - ta) * b[1]) / (tb - ta)];
  const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3), B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
  return L(B1, B2, t1, t2);
}
function resample(pts, step) {
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const len = cum[cum.length - 1], n = Math.max(2, Math.round(len / step)), out = []; let j = 0;
  for (let k = 0; k <= n; k++) { const s = k / n * len; while (j < pts.length - 2 && cum[j + 1] < s) j++; const t = (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1); out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t]); }
  return out;
}

// ------------------------------------------------------------------ questions
// Where (x, z) is on the roads: the road you're most inside, how far inside (inset, negative = outside), the outward
// normal at that edge, and what's under the wheels (tarmac, kerb or sand).
const _q = {};
export function query(x, z, out = {}) {
  const L = layout();
  let best = null, bi = -Infinity;
  for (const r of L.roads) {
    const b = r.box; if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue;
    const q = nearest(r, x, z, _q);
    if (q.inset > bi) { bi = q.inset; best = r; Object.assign(out, q); }
  }
  out.road = best; out.inset = best ? bi : -99;
  if (!best) { const rr = Math.hypot(x, z) || 1; out.nx = x / rr; out.nz = z / rr; out.d = 99; }
  // the surface: tarmac if any road's tarmac is under you
  out.surface = 'sand';
  if (best) for (const r of L.roads) { const b = r.box; if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue; const q = nearest(r, x, z, _q); if (q.inset < 0) continue; const d = q.d; if (d <= r.W) { out.surface = 'tarmac'; break; } if (d <= r.W + ROAD.KERB && r.kind !== 'pad') out.surface = 'kerb'; }
  out.pit = Math.hypot(x, z) < PIT_R;
  return out;
}
// Inside some road's band, widened by m (tarmac only if tarmac = true)? Used to skip kerbs, lines and rails at junctions.
export function insideOther(self, x, z, m = 0, tarmac = false) {
  for (const r of layout().roads) {
    if (r === self) continue;
    const b = r.box; if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) continue;
    const q = nearest(r, x, z, _q);
    if (tarmac ? (q.inset > r.V + 0.01 && q.d < r.W + m) || (r.kind === 'pad' && q.inset > -m) : q.inset > -m) return true;
  }
  return false;
}
// Scenery and props must keep clear of the roads (with their rails and lamps), the garage and the promenade.
export function kartKeepOut(x, z, rad = 0) {
  const rr = Math.hypot(x, z);
  const nearPath = x < PATH.x1 + rad + 2 && x > GARAGE.x0 - 3 - rad && Math.abs(z) < 8 + rad;
  if (!nearPath && (rr + rad < 37 || rr - rad > 86)) return false;
  if (nearPath) {
    if (x > PATH.x0 - 1 && x < PATH.x1 + 1 + rad && Math.abs(z) < PATH.half + 0.8 + rad) return true;               // the promenade
    if (x > GARAGE.x0 - 1.5 - rad && x < GARAGE.x1 + 1.5 + rad && Math.abs(z) < 7.8 + rad) return true;             // the pavilion
  }
  for (const r of layout().roads) {
    const b = r.box; if (x < b[0] - rad || x > b[1] + rad || z < b[2] - rad || z > b[3] + rad) continue;
    if (nearest(r, x, z, _q).inset > -(1.6 + rad)) return true;   // rails and lamps stand 0.9 m past the verge
  }
  // the start arch's pylons and the lamp posts are inside that margin
  return false;
}

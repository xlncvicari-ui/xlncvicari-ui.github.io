// Golf on a green, shared by the Putting Green booth and the mini golf course (2026-12-10).
// A green is a gently shaped surface in its own flat frame (x right, z toward the player; play usually runs toward -z).
// The ball always sits on the surface (2.5D): slopes pull it the way a real rolling ball is pulled ((5/7) g x slope),
// the carpet slows it at a steady rate, bumpers bounce it, posts and turning blades knock it about, water takes it.
// Real-life numbers it keeps: a 42.7 mm ball, a 108 mm cup, a ball rolling across the cup drops only if it falls about
// its own radius before it reaches the far rim (so a firm putt lips out and a dying one falls in from the side), a ball
// rests on a slope of a few percent but not on a steep one.
// Pure logic (no Rapier), cheap enough to predict thousands of putts (the scripted players read greens with it), plus
// surfaceGeometry() which drapes a painted mesh over a green.
import { THREE, V3 } from '../core/util.js';

export const BALL_R = 0.0214, CUP_R = 0.054;
export const ROLL = 0.5;               // how fast the carpet slows a rolling ball (m/s^2): a smooth, quickish green
export const SMASH = 1.5;              // ball speed per putter-head speed (a putter is ~8x the ball's mass, face COR ~0.8)
const G57 = 9.81 * 5 / 7;              // a rolling ball feels 5/7 of the slope's pull
const FALL = 1.5 * BALL_R;             // how far it must drop over the hole to be caught by the far rim (a dead-centre putt drops up to ~1.3 m/s)
const REST_V = 0.016;                  // slower than this, on a gentle enough slope, the ball stops

// point in polygon ([[x,z], ...])
export function inPoly(poly, x, z) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}
const inShape = (s, x, z) => s.circle ? Math.hypot(x - s.circle[0], z - s.circle[1]) < s.circle[2] : s.rect ? Math.abs(x - s.rect[0]) < s.rect[2] / 2 && Math.abs(z - s.rect[1]) < s.rect[3] / 2 : inPoly(s.poly, x, z);
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2)) : 0;
  const qx = ax + dx * t, qz = az + dz * t;
  return { d: Math.hypot(px - qx, pz - qz), qx, qz };
}

// opts: { base (surface height at h=0), terms: [...], area: [[x,z],...] (bumpers round its edge unless rails:false),
//   walls: [[[x,z],[x,z],...], ...] extra bumper lines, posts: [{ x, z, r }], movers: [{ x, z, r0, r1, n, w, phase }],
//   cups: [{ x, z, ...anything }], water: [shape], dry: [shape] (a bridge over the water), roll }
// terms (heights in metres, added up):
//   { plane: [gx, gz], at: [x, z] }              a tilt (rise per metre along x and z)
//   { bump: [x, z], r, h }                        a round mound (h > 0) or hollow (h < 0), cosine shaped
//   { ridge: [ax, az, bx, bz], w, h }             a long hump (or a trough) along a line, w wide each side
//   { step: [z0, z1], h, x: [x0, x1]? }           a smooth rise of h from z0 to z1 (a tier), optional x span
// shapes: { circle: [x, z, r] } | { rect: [cx, cz, w, d] } | { poly: [[x,z],...] }
export class Green {
  constructor(o = {}) {
    this.base = o.base ?? 0.06; this.terms = o.terms || []; this.roll = o.roll ?? ROLL;
    this.area = o.area || null; this.posts = o.posts || []; this.movers = o.movers || [];
    this.cups = (o.cups || []).map(c => ({ ...c })); this.water = o.water || []; this.dry = o.dry || [];
    this.walls = [];
    const line = (pts, closed) => { for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; this.walls.push([a[0], a[1], b[0], b[1]]); } };
    if (this.area && o.rails !== false) line(this.area, true);
    for (const w of o.walls || []) line(w, false);
    this.bounce = o.bounce ?? 0.62;
  }
  h(x, z) {
    let y = 0;
    for (const t of this.terms) {
      if (t.plane) y += t.plane[0] * (x - (t.at?.[0] || 0)) + t.plane[1] * (z - (t.at?.[1] || 0));
      else if (t.bump) { const d = Math.hypot(x - t.bump[0], z - t.bump[1]); if (d < t.r) y += t.h * 0.5 * (1 + Math.cos(Math.PI * d / t.r)); }
      else if (t.ridge) { const { d } = segDist(x, z, ...t.ridge); if (d < t.w) y += t.h * 0.5 * (1 + Math.cos(Math.PI * d / t.w)); }
      else if (t.step) { if (!t.x || (x > t.x[0] && x < t.x[1])) y += t.h * smooth((z - t.step[0]) / (t.step[1] - t.step[0])); }
    }
    return y;
  }
  y(x, z) { return this.base + this.h(x, z); }
  grad(x, z, out = [0, 0]) { const e = 0.01; out[0] = (this.h(x + e, z) - this.h(x - e, z)) / (2 * e); out[1] = (this.h(x, z + e) - this.h(x, z - e)) / (2 * e); return out; }
  wet(x, z) { return this.water.some(s => inShape(s, x, z)) && !this.dry.some(s => inShape(s, x, z)); }
  inside(x, z) { return !this.area || inPoly(this.area, x, z); }
  // the blades of a mover at time t: [[ax, az, bx, bz], ...]
  blades(m, t) {
    const out = [];
    for (let i = 0; i < m.n; i++) {
      const a = (m.phase || 0) + m.w * t + i * Math.PI * 2 / m.n, s = Math.sin(a), c = Math.cos(a);
      out.push([m.x + s * m.r0, m.z + c * m.r0, m.x + s * m.r1, m.z + c * m.r1]);
    }
    return out;
  }
}

// One ball on a green. state: 'rest' | 'roll' | 'cup' | 'water' | 'out'. step() returns the events of that step:
// { ev: 'wall'|'post'|'blade'|'cup'|'lip'|'water'|'out'|'stop', v, cup }.
export class Ball {
  constructor(green) {
    this.g = green; this.x = 0; this.z = 0; this.vx = 0; this.vz = 0; this.state = 'rest'; this.cup = null; this.lip = null;
    this.slopeK = 1; this._gr = [0, 0];
  }
  place(x, z) { this.x = x; this.z = z; this.vx = this.vz = 0; this.state = 'rest'; this.cup = null; this.lip = null; return this; }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get y() { return this.g.y(this.x, this.z) + BALL_R; }
  pos(out = new V3()) { return out.set(this.x, this.y, this.z); }
  hit(vx, vz) { this.vx = vx; this.vz = vz; this.state = 'roll'; this.lip = null; }
  clone() { const b = new Ball(this.g); Object.assign(b, { x: this.x, z: this.z, vx: this.vx, vz: this.vz, state: this.state, slopeK: this.slopeK }); return b; }

  step(dt, t) {
    const ev = [];
    if (this.state === 'rest') { this._blades(t, ev); if (this.state === 'rest') return ev; }
    if (this.state !== 'roll') return ev;
    const sp = this.speed, n = Math.max(1, Math.ceil(sp * dt / (BALL_R * 0.6)));
    const h = dt / n, g = this.g;
    for (let k = 0; k < n && this.state === 'roll'; k++) {
      const tt = t + h * k;
      g.grad(this.x, this.z, this._gr);
      const ax = -G57 * this._gr[0] * this.slopeK, az = -G57 * this._gr[1] * this.slopeK;
      let s = Math.hypot(this.vx, this.vz);
      if (s < REST_V && Math.hypot(ax, az) < g.roll * 0.85) { this.vx = this.vz = 0; this.state = 'rest'; ev.push({ ev: 'stop' }); break; }
      if (s > 1e-6) { const k2 = Math.max(0, s - g.roll * h) / s; this.vx *= k2; this.vz *= k2; }
      this.vx += ax * h; this.vz += az * h;
      this.x += this.vx * h; this.z += this.vz * h;
      // bumpers and posts
      for (const w of g.walls) this._push(w[0], w[1], w[2], w[3], 0, 0, 0, g.bounce, ev, 'wall');
      for (const p of g.posts) {
        const dx = this.x - p.x, dz = this.z - p.z, d = Math.hypot(dx, dz);
        if (d < p.r + BALL_R && d > 1e-6) this._resolve(dx / d, dz / d, p.r + BALL_R - d, 0, 0, p.e ?? 0.5, ev, 'post');
      }
      this._blades(tt, ev);
      // the cups
      this._cups(ev);
      if (this.state !== 'roll') break;
      if (g.water.length && g.wet(this.x, this.z)) { this.state = 'water'; ev.push({ ev: 'water' }); break; }
      if (g.area && !g.inside(this.x, this.z) && !this._near(g)) { this.state = 'out'; ev.push({ ev: 'out' }); break; }
    }
    return ev;
  }
  _near(g) { for (const w of g.walls) if (segDist(this.x, this.z, ...w).d < BALL_R * 1.5) return true; return false; }
  _blades(t, ev) {
    for (const m of this.g.movers) {
      const bt = m.t ?? 0.012;
      for (const b of this.g.blades(m, t)) this._push(b[0], b[1], b[2], b[3], m.w, m.x, m.z, 0.4, ev, 'blade', bt);
    }
  }
  // a segment (moving if w: turning at w rad/s round (cx, cz)) against the ball
  _push(ax, az, bx, bz, w, cx, cz, e, ev, kind, thick = 0) {
    const s = segDist(this.x, this.z, ax, az, bx, bz), R = BALL_R + thick;
    if (s.d >= R) return;
    let nx, nz;
    if (s.d > 1e-7) { nx = (this.x - s.qx) / s.d; nz = (this.z - s.qz) / s.d; }
    else { const L = Math.hypot(bx - ax, bz - az) || 1; nx = -(bz - az) / L; nz = (bx - ax) / L; }
    const ux = w ? w * (s.qz - cz) : 0, uz = w ? -w * (s.qx - cx) : 0;
    this._resolve(nx, nz, R - s.d, ux, uz, e, ev, kind);
  }
  _resolve(nx, nz, depth, ux, uz, e, ev, kind) {
    this.x += nx * depth; this.z += nz * depth;
    const rx = this.vx - ux, rz = this.vz - uz, vn = rx * nx + rz * nz;
    if (vn < 0) {
      const tx = rx - vn * nx, tz = rz - vn * nz;
      this.vx = ux + tx * 0.94 - e * vn * nx; this.vz = uz + tz * 0.94 - e * vn * nz;
      if (this.state === 'rest') this.state = 'roll';
      if (-vn > 0.05) ev.push({ ev: kind, v: -vn });
    }
  }
  _cups(ev) {
    for (const c of this.g.cups) {
      if (c.closed) continue;
      const dx = c.x - this.x, dz = c.z - this.z, d = Math.hypot(dx, dz);
      if (this.lip === c) { if (d > CUP_R + 0.004) this.lip = null; continue; }
      if (d >= CUP_R) continue;
      const s = this.speed;
      if (s < 1e-4) { this._sink(c, ev); return; }
      const ux = this.vx / s, uz = this.vz / s, b = Math.abs(ux * dz - uz * dx);
      const along = ux * dx + uz * dz;              // how far the cup centre still lies ahead along the line
      const L = Math.max(0, along) + Math.sqrt(Math.max(0, CUP_R * CUP_R - b * b));   // rim to far rim, from here
      const tau = L / s;
      if (0.5 * 9.81 * tau * tau >= FALL) { this._sink(c, ev); return; }
      // lip out: the rim turns it away from the middle and takes some pace
      const side = Math.sign(ux * dz - uz * dx) || 1, turn = -side * (1 - b / CUP_R) * 0.45;
      const cs = Math.cos(turn), sn = Math.sin(turn);
      const vx = (this.vx * cs - this.vz * sn) * 0.82, vz = (this.vx * sn + this.vz * cs) * 0.82;
      this.vx = vx; this.vz = vz; this.lip = c;
      ev.push({ ev: 'lip', cup: c, v: s });
    }
  }
  _sink(c, ev) { this.state = 'cup'; this.cup = c; this.x = c.x; this.z = c.z; this.vx = this.vz = 0; ev.push({ ev: 'cup', cup: c }); }
}

// Where a putt ends up: { x, z, state, cup, t } (the scripted players' "read" of a green; slopeK < 1 misreads the break)
export function predict(green, x, z, vx, vz, t0 = 0, opts = {}) {
  const b = new Ball(green).place(x, z); b.slopeK = opts.slopeK ?? 1; b.hit(vx, vz);
  const dt = opts.dt || 1 / 120, max = opts.max || 12;
  let t = 0, minD = Infinity;
  const aim = opts.aim;
  while (b.state === 'roll' && t < max) {
    b.step(dt, t0 + t); t += dt;
    if (aim) { const d = Math.hypot(b.x - aim.x, b.z - aim.z); if (d < minD) minD = d; }
  }
  return { x: b.x, z: b.z, state: b.state, cup: b.cup, t, minD };
}

// A scripted player's choice of putt toward cup `c` (or the point `aim`): searches headings and paces with predict(),
// and picks the one that holes it, or else stops nearest. Returns { vx, vz, speed, res }. opts: { slopeK, spread, t0,
// past (how far past the hole a good putt would roll), water (penalty for a wet result, metres), wide (search wider) }
export function planPutt(green, x, z, aim, opts = {}) {
  const dx = aim.x - x, dz = aim.z - z, dist = Math.hypot(dx, dz), base = Math.atan2(dx, dz);
  const spread = opts.spread ?? 0.35, t0 = opts.t0 || 0;
  const score = (r, sp) => {
    let d = Math.hypot(r.x - aim.x, r.z - aim.z);
    if (r.state === 'cup') d = r.cup === aim.cup || r.cup?.x === aim.x && r.cup?.z === aim.z ? -1 + sp * 0.02 : d;   // among putts that drop, the gentlest
    if (r.state === 'water' || r.state === 'out') d = (opts.water ?? 5) + d;
    return d;
  };
  let best = null;
  const tryShot = (a, s) => {
    const r = predict(green, x, z, Math.sin(a) * s, Math.cos(a) * s, t0, { slopeK: opts.slopeK ?? 1 });
    const sc = score(r, s);
    if (!best || sc < best.sc) best = { a, s, sc, res: r };
  };
  // coarse grid, then refine round the best
  const nA = opts.wide ? 49 : 25, smax = Math.min(6, Math.sqrt(2 * ROLL * (dist * (opts.wide ? 2.6 : 1.5) + 0.6)) + 0.6);
  for (let i = 0; i < nA; i++) {
    const a = base + (i / (nA - 1) - 0.5) * 2 * (opts.wide ? Math.PI * 0.75 : spread);
    for (let j = 1; j <= 12; j++) tryShot(a, smax * j / 12);
  }
  let da = (opts.wide ? Math.PI * 0.75 : spread) * 2 / (nA - 1), ds = smax / 12;
  for (let r = 0; r < 5; r++) {
    const b0 = best;
    for (const ka of [-1, -0.5, 0, 0.5, 1]) for (const ks of [-1, -0.5, 0, 0.5, 1]) if (ka || ks) tryShot(b0.a + ka * da, Math.max(0.05, b0.s + ks * ds));
    da *= 0.5; ds *= 0.5;
  }
  // a good putter gives the hole a chance: among the lines that drop, the one with the widest range of pace that still
  // drops, struck a little below the middle of that range (dying in, not charging)
  if (best.res.state === 'cup') {
    const drops = (a, s) => { const r = predict(green, x, z, Math.sin(a) * s, Math.cos(a) * s, t0, { slopeK: opts.slopeK ?? 1 }); return r.state === 'cup' && (r.cup?.x === aim.x && r.cup?.z === aim.z); };
    let pick = null;
    for (let i = -6; i <= 6; i++) {
      const a = best.a + i * 0.005;
      let run = 0, bestRun = 0, end = 0;
      for (let j = 0; j <= 28; j++) { const s = best.s * (0.7 + j * 0.025); if (drops(a, s)) { run++; if (run > bestRun) { bestRun = run; end = j; } } else run = 0; }
      if (bestRun && (!pick || bestRun > pick.n || (bestRun === pick.n && Math.abs(i) < Math.abs(pick.i)))) pick = { i, a, n: bestRun, lo: best.s * (0.7 + (end - bestRun + 1) * 0.025), hi: best.s * (0.7 + end * 0.025) };
    }
    if (pick) { best.a = pick.a; best.s = pick.lo + (pick.hi - pick.lo) * (opts.firm ?? 0.4); }
  }
  return { vx: Math.sin(best.a) * best.s, vz: Math.cos(best.a) * best.s, speed: best.s, heading: best.a, res: best.res };
}

// Putter (or club) head against the ball: the head is a box (centre, face normal n, toe-heel u, up the shaft s, half
// sizes hn hu hs) that moved from h0 to h1 this step. Returns the first touch: { dn, du, ds, f } (the ball's centre in
// the head's frame, and how far along the move) or null. All V3 in one frame.
const _d = new V3(), _h = new V3();
export function headTouch(ball, r, h0, h1, n, u, s, hn, hu, hs) {
  const K = Math.max(1, Math.min(48, Math.ceil(h0.distanceTo(h1) / 0.006)));
  for (let k = 1; k <= K; k++) {
    _h.lerpVectors(h0, h1, k / K);
    _d.subVectors(ball, _h);
    const dn = _d.dot(n), du = _d.dot(u), ds = _d.dot(s);
    const cn = Math.max(-hn, Math.min(hn, dn)), cu = Math.max(-hu, Math.min(hu, du)), cs = Math.max(-hs, Math.min(hs, ds));
    if ((dn - cn) ** 2 + (du - cu) ** 2 + (ds - cs) ** 2 < r * r) return { dn, du, ds, f: k / K };
  }
  return null;
}

// A painted mesh draped over a green inside polygon `poly` ([[x,z],...], the green's own frame): triangulated, cut into
// cells about `cell` metres, each vertex at the green's height, with smooth normals from the slope and vertex colours
// from color(x, z) (a number or a function). Ready for Kit (kit.parts.push(geo)).
export function surfaceGeometry(green, poly, { cell = 0.25, color = 0x6fbf6a, lift = 0, shade = true } = {}) {
  const tri = THREE.ShapeUtils.triangulateShape(poly.map(([x, z]) => new THREE.Vector2(x, z)), []);
  const pos = [], nrm = [], col = [], c = new THREE.Color(), gr = [0, 0];
  const vert = (x, z) => {
    pos.push(x, green.y(x, z) + lift, z);
    green.grad(x, z, gr);
    const L = Math.hypot(gr[0], 1, gr[1]); nrm.push(-gr[0] / L, 1 / L, -gr[1] / L);
    c.set(typeof color === 'function' ? color(x, z) : color);
    const k = shade ? 1 - Math.min(0.12, Math.hypot(gr[0], gr[1]) * 1.2) : 1;
    col.push(c.r * k, c.g * k, c.b * k);
  };
  for (const [ia, ib, ic] of tri) {
    let A = poly[ia], B = poly[ib], C = poly[ic];
    if ((B[1] - A[1]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[1] - A[1]) < 0) [B, C] = [C, B];   // face up
    const n = Math.max(1, Math.ceil(Math.max(Math.hypot(B[0] - A[0], B[1] - A[1]), Math.hypot(C[0] - A[0], C[1] - A[1]), Math.hypot(C[0] - B[0], C[1] - B[1])) / cell));
    const P = (i, j) => [A[0] + (B[0] - A[0]) * i / n + (C[0] - A[0]) * j / n, A[1] + (B[1] - A[1]) * i / n + (C[1] - A[1]) * j / n];
    for (let i = 0; i < n; i++) for (let j = 0; i + j < n; j++) {
      const p0 = P(i, j), p1 = P(i + 1, j), p2 = P(i, j + 1);
      vert(...p0); vert(...p1); vert(...p2);
      if (i + j + 2 <= n) { const p3 = P(i + 1, j + 1); vert(...p1); vert(...p3); vert(...p2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// A grip-frame quaternion for a club held with its shaft along `down` (world or local, unit) and its face looking
// along `face` (unit, roughly at right angles to the shaft): grip -Z down the shaft, +X out of the face.
export function clubQuat(face, down, out = new THREE.Quaternion()) {
  const Z = down.clone().multiplyScalar(-1).normalize();
  const X = face.clone().addScaledVector(Z, -face.dot(Z)).normalize();
  const Y = new V3().crossVectors(Z, X);
  return out.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
}

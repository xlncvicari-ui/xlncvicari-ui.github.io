// ICE CURL: a little bobsled run of clear ice. At the counter a waist-high ice trough (the start rail) dips into a chute that
// swings round a banked curve and spits the stone out onto a frozen pond with a curling house painted under the ice and a
// small hole at the button. Grip a squat curling stone by its handle, set it in the trough, push it forward along the rail
// and let go: the chute does the steering, you only choose the speed.
// Real-life trick (a bobsled turn): in a banked curve a faster sled rides higher up the outside wall, and the ice gives
// back little: the slide grows with the square of the speed. So the whole game is one smooth push repeated, changed only a
// little. A push that's too soft crawls out of the chute and stops short; a hard one sails through the house into the snow.
// Stones knock each other like real curling stones, and every stone keeps the best spot it has rested on (knocking your
// own stone away never costs you; knocking one closer earns the difference).
// Points per stone, by how close it rests to the button: within 8 cm 24, 16 cm 15, 26 cm 7, 40 cm 2.
// ACE: a stone that falls into the hole at the button. The hole is barely wider than a stone, so it has to arrive slowly
// and dead centre (a stone at a crawl can be a little off centre and still drop; one that is moving hops over it).
// Layouts: Left Bend (the chute drops away to the right, then whips round a banked left turn), S-Bend (a banked left then
// a banked right), Pin Pond (a banked right turn onto a pond that leans gently, gold chevrons show which way: a slow stone
// curls further downhill, so the push picks the line into six ice pins. A frame is two stones like bowling: 7 a pin, a
// spare (all six) +35. ACE: a strike, all six with the first stone.)
import { THREE, RAPIER, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { GROUP_HELD, GROUP_STATIC, GROUP_PROP, MATERIALS } from '../core/phys.js';
import { THROW } from '../core/throw.js';
import { Booth, botNoise } from './base.js';
import { torii, stoneLantern, bamboo, iceCrystal, pine, iceCliffs, pavilion, paperLantern, chime, tint, rand } from './europa-deco.js';

const D2R = Math.PI / 180, GRAV = 9.81;
const DS = 0.02;                                  // chute sections every 2 cm
const RAIL_Y = 0.9;                               // bottom of the start trough at the near end
const RAIL_LEN = 0.55, RAIL_SLOPE = 3 * D2R;      // the start rail: a short trough that falls gently
const DROP_LEN = 0.85, DROP_H = 0.26;             // then the dip
const YP = 0.3;                                   // the pond's ice surface
const SR = 0.065, SH = 0.034, BR = 0.028;         // a stone: radius, half height, rounded edge
const SMASS = 2.0;
const A_RAIL = 0.08, A_POND = 0.6, A_SNOW = 7;    // how fast a stone slows on the rail, the pond and in snow (m/s^2)
const V_MIN = 0.35, EASE = 0.3;                   // the slowest a stone crawls down the chute; how long a bend eases in
const HOLE_R = 0.072, CAP_R = 0.03, V_CAP = 0.2;      // the hole, just wider than a stone: it drops only if its centre passes within
                                                  // CAP_R of the middle slower than V_CAP
const BANDS = [[0.08, 24, 'on the button!'], [0.16, 15, 'in the house'], [0.26, 7, 'in the rings'], [0.4, 2, 'just in']];
const PIN_PTS = 7, CLEAR = [0, 0, 35], PIN_STONES = 2;   // Pin Pond: 7 a pin, a spare (all six with two stones) +35

// plan view of a chute: lines and arcs from the start (heading 0 = straight away from you, + = turning left); an arc marked
// 'end' runs right onto the pond. button: the middle of the house (booth-local x, z), on the line the calibrated pushes
// stop along (IceCurl.CAL). pins: the head pin (x, z), the heading the rack faces (psi), the lean of the ice (degrees, about
// heading leanPsi), the push a practised player uses (v), rows of pins.
const LEFT = [['line', RAIL_LEN], ['arc', 1.5, -30], ['line', 0.35], ['arc', 0.55, 50, 'end']];
const LAYOUTS = [
  { name: 'Left Bend', x0: 0.18, segs: LEFT, button: [0.32, -3.96] },
  { name: 'S-Bend', x0: 0.35, segs: [['line', RAIL_LEN], ['line', 0.75], ['arc', 0.62, 62], ['line', 0.3], ['arc', 0.62, -62, 'end']], button: [-0.82, -4.24] },
  { name: 'Pin Pond', x0: -0.05, segs: LEFT.map(s => s[0] === 'arc' ? ['arc', s[1], -s[2], s[3]] : s), pins: { head: [-0.1, -4.3], psi: -14, leanPsi: -14, v: 2.37, lean: 3, rows: 3 } },
];

export default class IceCurl extends Booth {
  static info = {
    id: 'icecurl', name: 'Ice Curl', icon: 'curl',
    how: 'Push the stone down the ice run. Speed picks where it stops.', ace: 'Drop a stone in the hole at the button',
    items: 4, shell: { w: 4.2, d: 6.0, counter: false },
    lines: { junior: 0.3, regular: 0.45, pro: 0.6 },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
    settleMax: 14, wrap: 1.1,
  };

  get layout() { return LAYOUTS[this.variant] || LAYOUTS[0]; }

  // ------------------------------------------------------------------ the chute
  path() {
    const L = this.layout, P = [];
    let x = L.x0, z = 0.08, psi = 0, s = 0;
    P.push({ x, z, psi, k: 0, s });
    // walk the plan in small steps; arcs ease in and out of their bend (a bobsled track never turns all at once)
    const walk = (len, kf) => {
      const n = Math.max(1, Math.round(len / DS)), d = len / n;
      for (let i = 0; i < n; i++) {
        const k0 = kf(i * d), k1 = kf((i + 1) * d), sub = 8;
        for (let j = 0; j < sub; j++) { const kk = k0 + (k1 - k0) * (j + 0.5) / sub; psi += kk * d / sub / 2; x -= Math.sin(psi) * d / sub; z -= Math.cos(psi) * d / sub; psi += kk * d / sub / 2; }
        s += d; P.push({ x, z, psi, k: k1, s });
      }
    };
    for (const [type, a, b, end] of L.segs) {
      if (type === 'line') walk(a, () => 0);
      else if (end) {
        // the last bend runs right to the pond: the stone leaves it from wherever it rides on the bank
        const turn = b * D2R, k = Math.sign(turn) / a, lr = EASE, lc = Math.max(0, Math.abs(turn) * a - lr / 2);
        walk(lr + lc, u => u < lr ? k * u / lr : k);
      } else {
        const turn = b * D2R, k = Math.sign(turn) / a, lr = EASE, lc = Math.max(0, Math.abs(turn) * a - lr);
        walk(lr + lc + lr, u => u < lr ? k * u / lr : u < lr + lc ? k : k * Math.max(0, (2 * lr + lc - u) / lr));
      }
    }
    const S = s, s1 = RAIL_LEN, s2 = RAIL_LEN + DROP_LEN;
    const y1 = RAIL_Y - Math.tan(RAIL_SLOPE) * s1, y2 = y1 - DROP_H - Math.tan(RAIL_SLOPE) * DROP_LEN * 0.5, yE = YP + 0.003;
    for (const q of P) {
      if (q.s <= s1) q.y = RAIL_Y - Math.tan(RAIL_SLOPE) * q.s;
      else if (q.s <= s2) { const u = (q.s - s1) / DROP_LEN; q.y = y1 - DROP_H * (1 - Math.cos(Math.PI * u)) / 2 - Math.tan(RAIL_SLOPE) * (q.s - s1) * (1 - u / 2); }
      else q.y = y2 + (yE - y2) * (q.s - s2) / (S - s2);
      // the speed the ice lets a stone keep: the dip adds a rush that the long run out takes back by the pond
      q.u = clamp((q.s - s1) / (S - s1), 0, 1);   // how much of the run's drag (v^2 lost on the way) is behind it
      q.f = q.s <= s1 ? 0 : q.s <= s2 ? (1 - Math.cos(Math.PI * (q.s - s1) / DROP_LEN)) / 2 : Math.max(0, 1 - (q.s - s2) / Math.max(0.2, S - s2 - 0.25));
    }
    // smoothed bend (which wall is the outside, and how much), pipe radius
    for (const q of P) {
      let sum = 0, n = 0;
      for (const o of P) if (Math.abs(o.s - q.s) < 0.25) { sum += o.k; n++; }
      q.ks = sum / n;
      const w = clamp((q.s - (s1 - 0.1)) / 0.7, 0, 1);
      q.r = 0.13 + (0.3 - 0.13) * w * w * (3 - 2 * w);
      const out = clamp(Math.abs(q.ks) * 0.75, 0, 1), base = 64 + 6 * w;
      q.phiOut = (base + 52 * out) * D2R; q.phiIn = (base - 14 * out) * D2R;
      q.phiL = q.ks > 0 ? q.phiIn : q.phiOut;      // turning left: the right wall is the outside
      q.phiR = q.ks > 0 ? q.phiOut : q.phiIn;
    }
    // frames
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      const q = P[i];
      q.c = new V3(q.x, q.y, q.z);
      q.t = new V3(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
      q.lat = new V3(-Math.cos(q.psi), 0, Math.sin(q.psi));               // left
      q.up = new V3().crossVectors(q.t, q.lat).normalize();
    }
    this.railEnd = P.find(q => q.s >= s1);
    this.P = P; this.S = S;
    const e = P[P.length - 1];
    this.exit = { x: e.x, z: e.z, psi: e.psi, dir: new V3(-Math.sin(e.psi), 0, -Math.cos(e.psi)) };
    return P;
  }
  // a point on the chute wall: section q, angle phi (<0 left wall, >0 right wall), offset off the surface (+ = outward)
  wallPt(q, phi, off = 0) {
    const r = q.r + off;
    return q.c.clone().addScaledVector(q.lat, -Math.sin(phi) * r).addScaledVector(q.up, q.r - Math.cos(phi) * r);
  }

  build() {
    const k = this.kit, p = this.pal, L = this.layout;
    this.qW = this.kit.quatWorld([0, 0, 0]); this.qL = this.qW.clone().invert();
    const P = this.path();
    // the chute as a sheet of sections: N steps up each wall from the bottom. The collider is finer than the drawing, so a
    // stone sliding up the bank never feels the facets.
    const sheet = (N, off = 0) => {
      const M = 2 * N + 1, pts = [], idx = [];
      for (const q of P) for (let i = 0; i < M; i++) pts.push(this.wallPt(q, i < N ? -q.phiL * (N - i) / N : q.phiR * (i - N) / N, off));
      for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < M - 1; i++) { const a = j * M + i, b = a + 1, c = a + M, d = c + 1; idx.push(a, c, b, b, c, d); }
      // wind it so the inside faces up at the bottom of the first section
      const n0 = new V3().crossVectors(pts[M + N].clone().sub(pts[N]), pts[N + 1].clone().sub(pts[N]));
      if (n0.y < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
      return { pts, idx, M };
    };
    const col = sheet(IceCurl.T.colN);
    this.meshCollider(col.pts, col.idx, 'ice');
    const N = 10, vis = sheet(N), M = vis.M, inner = vis.pts, idx = vis.idx, outer = sheet(N, 0.035).pts;
    const geo = (pts, ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(v => [v.x, v.y, v.z]), 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
    const flip = idx.slice(); for (let i = 0; i < flip.length; i += 3) { const t = flip[i + 1]; flip[i + 1] = flip[i + 2]; flip[i + 2] = t; }
    k.add(geo(inner, idx), [0, 0, 0], p.ice, { shade: 0.06 });
    k.add(geo(outer, flip), [0, 0, 0], p.wood, { shade: 0.12 });
    // rims: a teal lip along both top edges, and a cap at the start
    const rimPts = [], rimIdx = [];
    for (const side of [0, M - 1]) {
      const base = rimPts.length;
      for (let j = 0; j < P.length; j++) { rimPts.push(inner[j * M + side], outer[j * M + side]); }
      for (let j = 0; j < P.length - 1; j++) { const a = base + 2 * j; rimIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    { const base = rimPts.length; for (let i = 0; i < M; i++) rimPts.push(inner[i], outer[i]);
      for (let i = 0; i < M - 1; i++) { const a = base + 2 * i; rimIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
    k.add(geo(rimPts, rimIdx), [0, 0, 0], p.trim, { shade: 0.05 });
    // a stop at the near end so a stone set down there can't slide back off
    k.colBox(0.3, 0.12, 0.03, [L.x0, RAIL_Y + 0.05, P[0].z + 0.035], null, 'wood');
    // painted arrows along the rail, and a gold start line
    for (let i = 0; i < 3; i++) { const q = P[Math.round((0.12 + i * 0.13) / DS)]; k.cone(0.022, 0.04, [q.x, q.y + 0.003, q.z], p.accent, { rot: [-Math.PI / 2 - RAIL_SLOPE, 0, 0], seg: 3, scale: [1, 1, 0.08] }); }
    // trestles under the chute: pale wood posts with a cross bar, a paper lantern on some
    let next = 0.3, lant = 0;
    for (const q of P) {
      if (q.s < next) continue;
      next += 0.55;
      const bot = q.c.clone().addScaledVector(q.up, -0.04), h = bot.y - 0.1;
      if (h < 0.08) continue;
      for (const sd of [-1, 1]) {
        const at = bot.clone().addScaledVector(q.lat, sd * q.r * 0.55);
        k.cyl(0.022, 0.026, at.y - 0.08, [at.x, (at.y + 0.08) / 2, at.z], p.post, { seg: 6 });
      }
      k.box(q.r * 1.3, 0.025, 0.03, [bot.x, bot.y - 0.02, bot.z], p.trim, { rot: [0, q.psi, 0] });
      if (q.s > 1.2 && lant++ % 2 === 0) {
        // a low paper lantern on the outer side of the run (never between you and the pond)
        const out = Math.sign(q.x) || 1, lp = bot.clone().addScaledVector(q.lat, Math.sign(q.lat.x || 1) * out * (q.r + 0.14));
        k.cyl(0.012, 0.012, 0.5, [lp.x, 0.35, lp.z], p.post, { seg: 5 });
        k.cyl(0.05, 0.05, 0.13, [lp.x, 0.66, lp.z], p.bulb2, { glow: true, seg: 10 });
        k.cyl(0.032, 0.05, 0.028, [lp.x, 0.74, lp.z], p.dark, { seg: 10 });
      }
    }
    this.buildPond();
    this.decor();
    this.onStep(dt => this.glide(dt));
  }

  // ---- round six: the little world round the run (looked at, never played on: nothing here has a collider)
  decor() {
    const k = this.kit, p = this.pal, d = this.shell?.d || 6, L = this.layout;
    // a timber gate over the pond frames the house, wind chimes hanging from its tie beam
    torii(k, p, { z: -2.9, w: 3.96, h: 2.35, post: 0.06 });
    for (const s of [-1, 1]) chime(k, p, s * 1.15, 1.88, -2.9);
    // behind the back board: a tea pavilion, two snowy pines and a wall of ice cliffs that closes the view
    pavilion(k, p, 0.35, -d - 0.75, 1.35);
    pine(k, p, -1.5, -d - 0.45, 2.1, 3);
    pine(k, p, 1.65, -d - 0.5, 1.75, 5);
    iceCliffs(k, p, { x0: -2.15, x1: 2.15, z: -d - 1.45, h: 2.6, seed: 11, depth: 0.6 });
    bamboo(k, p, -0.75, -d - 0.5, 5, 2.0, 7);
    // ice crystals growing out of the snow at the pond's back corners (the gold lip stays the one strong colour)
    iceCrystal(k, p, -1.55, YP, -5.78, 0.75, 21, true);
    iceCrystal(k, p, 1.5, YP, -5.8, 0.6, 22);
    iceCrystal(k, p, 1.88, YP, -3.4, 0.4, 23);
    // stone lanterns and bamboo by the start, out to the sides (well clear of your hands)
    for (const s of [-1, 1]) stoneLantern(k, p, s * 1.7, -0.8, 1.15);
    bamboo(k, p, -1.88, -1.35, 4, 1.7, 9);
    bamboo(k, p, 1.9, -1.5, 3, 1.5, 13);
    // a soft glowing ring round the house so it reads from the counter
    if (!L.pins) k.torus(0.79, 0.008, [this.button.x, YP + 0.003, this.button.z], p.bulb, { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 3, glow: true, ground: false });
  }
  award(points, label, pos) { super.award(points, label, pos); if (pos) this.game.fx?.burst?.('sparkle', pos, this.pal.bulb2); }

  // The frozen pond: one smooth ice slab with snowbanks round it. The house (or the pins) sits out on it.
  buildPond() {
    const k = this.kit, p = this.pal, L = this.layout, d = this.shell?.d || 6;
    const x0 = -1.95, x1 = 1.95, z0 = Math.min(-1.4, this.exit.z + 0.5), z1 = -d + 0.3;
    this.pond = { x0: x0 + 0.12, x1: x1 - 0.12, z0, z1: z1 + 0.12 };
    // Pin Pond leans gently to one side (the ice is tilted about the line the stones travel), so a slow stone curls further
    // downhill than a fast one, like a putt across a slope: the push picks the line into the pins
    const lean = L.pins?.lean ? L.pins.lean * D2R : 0, lp = (L.pins?.leanPsi ?? L.pins?.psi ?? 0) * D2R, ld = L.pins ? new V3(-Math.sin(lp), 0, -Math.cos(lp)) : this.exit.dir;
    this.grad = new V3(ld.z, 0, -ld.x).multiplyScalar(Math.tan(lean));     // which way is uphill, and how steep
    const nrm = new V3(-this.grad.x, 1, -this.grad.z).normalize(), qs = this.qIce = new Q().setFromUnitVectors(new V3(0, 1, 0), nrm);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, cy = this.pondY(cx, cz) - 0.05;
    const slab = k.colBox(x1 - x0, 0.1, z0 - z1, [cx, cy, cz], qs, 'ice');
    slab.setFriction(0.05); slab.setRestitution(0); slab.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min);
    k.box(x1 - x0, 0.1, z0 - z1, [cx, cy, cz], p.ice, { shade: 0.04, rot: qs });
    if (lean) for (let i = 0; i < 4; i++) {
      // gold chevrons on the ice point downhill so you can read the lean
      const c = new V3(this.exit.x, 0, this.exit.z).addScaledVector(ld, 0.6 + i * 0.45), dn = this.grad.clone().normalize().negate();
      k.cone(0.04, 0.07, [c.x, this.pondY(c.x, c.z) + 0.002, c.z], p.gold, { rot: [Math.PI / 2, Math.atan2(dn.x, dn.z), 0], seg: 3, scale: [1, 1, 0.06], shade: 0 });
    }
    k.box(x1 - x0 + 0.1, YP - 0.1, z0 - z1 + 0.1, [(x0 + x1) / 2, (YP - 0.1) / 2 + 0.1, (z0 + z1) / 2], p.sand, { shade: 0.2 });
    // faint scratches in the ice: long pale streaks
    for (let i = 0; i < 9; i++) {
      const x = x0 + 0.3 + ((i * 0.37) % 1) * (x1 - x0 - 0.6), z = z1 + 0.5 + ((i * 0.61) % 1) * (z0 - z1 - 1);
      k.box(0.4 + (i % 3) * 0.2, 0.001, 0.006, [x, this.pondY(x, z) + 0.0006, z], p.snow, { rot: [0, i * 0.7, 0], shade: 0 });
    }
    // snowbanks: dead soft walls (a stone that reaches them stops)
    const bank = (w, dd, x, z) => {
      const c = k.colBox(w, 0.16, dd, [x, this.pondY(x, z) + 0.07, z], qs, 'snow');   // tilted with the ice (Pin Pond leans)
      c.setRestitution(0); c.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min);
      const n = Math.max(2, Math.round(Math.max(w, dd) / 0.22));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, px = w > dd ? x - w / 2 + w * t : x, pz = w > dd ? z : z - dd / 2 + dd * t;
        k.sphere(0.13 + (i % 3) * 0.02, [px, this.pondY(px, pz) + 0.02, pz], p.snow, { seg: 9, scale: [1.1, 0.6, 1.1], shade: 0.08 });
      }
    };
    bank(x1 - x0, 0.14, (x0 + x1) / 2, z1 + 0.07);
    bank(0.14, z0 - z1, x0 + 0.07, (z0 + z1) / 2);
    bank(0.14, z0 - z1, x1 - 0.07, (z0 + z1) / 2);
    // the near bank, with a gap where the chute comes in
    const ex = this.exit.x, gap = 0.55;
    if (ex - gap - x0 > 0.2) bank(ex - gap - x0, 0.14, (x0 + ex - gap) / 2, z0 - 0.07);
    if (x1 - ex - gap > 0.2) bank(x1 - ex - gap, 0.14, (x1 + ex + gap) / 2, z0 - 0.07);
    // smooth stones and little bamboo clumps round the pond, paper lanterns on poles at the corners
    for (const [x, z, r] of [[x0 - 0.05, z0 + 0.25, 0.09], [x1 + 0.02, z0 + 0.15, 0.07], [x0 + 0.1, z1 - 0.12, 0.08], [x1 - 0.2, z1 - 0.1, 0.1]]) k.sphere(r, [x, 0.1 + r * 0.4, z], p.stone, { seg: 10, scale: [1.3, 0.6, 1] });
    for (const [x, z] of [[x0 - 0.02, z1 + 0.6], [x1 + 0.0, z1 + 1.4]]) for (let i = 0; i < 4; i++) k.cyl(0.014, 0.016, 1.1 + i * 0.18, [x + (i % 2) * 0.05, 0.6 + i * 0.09, z + (i >> 1) * 0.05], p.green, { seg: 5 });
    for (const [x, z] of [[x0 + 0.1, z1 + 0.1], [x1 - 0.1, z1 + 0.1]]) {
      k.cyl(0.018, 0.022, 1.5, [x, 0.85, z], p.post, { seg: 6 });
      k.cyl(0.07, 0.07, 0.2, [x, 1.66, z], p.bulb2, { glow: true, seg: 12 });
      k.cyl(0.045, 0.07, 0.035, [x, 1.775, z], p.dark, { seg: 12 });
      k.cyl(0.07, 0.05, 0.02, [x, 1.55, z], p.dark, { seg: 12 });
    }
    if (L.pins) this.buildPins();
    else {
      const [bx, bz] = L.button;
      this.button = new V3(bx, YP, bz);
      // the house under the ice: rings and the button, then the hole with a gold lip
      const rings = [[0.75, p.teal], [0.5, p.white], [0.3, p.accent], [0.12, p.white]];
      rings.forEach(([r, c], i) => k.cyl(r, r, 0.002, [bx, YP + 0.0004 + i * 0.0004, bz], c, { seg: 40, shade: 0 }));
      k.cyl(HOLE_R, HOLE_R, 0.002, [bx, YP + 0.0022, bz], p.dark, { seg: 24, shade: 0 });
      k.torus(HOLE_R + 0.006, 0.006, [bx, YP + 0.002, bz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 4 });
      // a tee line and centre line, like a sheet of curling ice
      k.box(1.7, 0.001, 0.008, [bx, YP + 0.0028, bz], p.dark, { rot: [0, this.exit.psi, 0], shade: 0 });
      k.box(0.008, 0.001, 1.7, [bx, YP + 0.0028, bz], p.dark, { rot: [0, this.exit.psi, 0], shade: 0 });
      // a glowing lantern on a short post behind the house marks it from the counter
      const back = new V3(bx, 0, bz).addScaledVector(this.exit.dir, 1.0);
      k.cyl(0.015, 0.015, 0.5, [back.x, YP + 0.25, back.z], p.post, { seg: 6 });
      k.sphere(0.06, [back.x, YP + 0.55, back.z], p.gold, { glow: true, seg: 10 });
    }
  }

  // the height of the ice at a point (only Pin Pond leans)
  pondY(x, z) { const g = this.grad; return g ? YP + (x - this.exit.x) * g.x + (z - this.exit.z) * g.z : YP; }

  buildPins() {
    const p = this.pal, L = this.layout, [hx, hz] = L.pins.head;
    const ps = (L.pins.psi ?? this.exit.psi * 180 / Math.PI) * D2R, dir = new V3(-Math.sin(ps), 0, -Math.cos(ps)), lat = new V3(-dir.z, 0, dir.x);
    const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 14);
    const prof = [[0, 0], [0.022, 0], [0.03, 0.03], [0.038, 0.075], [0.032, 0.11], [0.018, 0.14], [0.016, 0.16], [0.022, 0.18], [0.017, 0.196], [0, 0.2]];
    const geo = merged([
      { geom: lathe(prof), color: p.ice },
      { geom: new THREE.CylinderGeometry(0.0185, 0.0195, 0.008, 14, 1, true), color: p.accent, pos: [0, 0.138, 0] },
      { geom: new THREE.CylinderGeometry(0.0165, 0.017, 0.006, 14, 1, true), color: p.teal, pos: [0, 0.152, 0] },
    ]);
    const mat = this.game.material(0, 'vertex');
    const pts = new Float32Array(prof.filter(([, y]) => y <= 0.14).flatMap(([r, y]) => { const o = []; for (let a = 0; a < 10; a++) o.push(Math.cos(a / 10 * Math.PI * 2) * r, y, Math.sin(a / 10 * Math.PI * 2) * r); return o; }));
    const shapes = [{ type: 'hull', points: pts, restitution: 0.4, friction: IceCurl.T.pinF }, { type: 'ball', r: 0.02, pos: new V3(0, 0.18, 0), restitution: 0.4, friction: IceCurl.T.pinF }];
    const SP = IceCurl.T.pinSp, row = SP * Math.sin(Math.PI / 3);
    this.pins = [];
    this.pinSpots = [];
    for (let r = 0; r < (L.pins.rows || 3); r++) for (let i = 0; i <= r; i++) {
      const at = new V3(hx, 0, hz).addScaledVector(dir, r * row).addScaledVector(lat, (i - r / 2) * SP);
      this.pinSpots.push(at);
      const t = this.kit.thing(geo, mat, [at.x, this.pondY(at.x, at.z) + 0.001, at.z], shapes, { rot: this.qIce, mat: 'glass', mass: IceCurl.T.pinM, ccd: true, angDamp: 0.2, linDamp: 0.3 });
      this.pins.push(t);
      this.kit.cyl(0.03, 0.03, 0.002, [at.x, this.pondY(at.x, at.z) + 0.0015, at.z], p.teal, { seg: 12, shade: 0 });
    }
    this.targets.push(...this.pins);
    this.button = new V3(hx, YP, hz);
  }

  // A smooth collider through the chute: one trimesh with Rapier's internal-edge fix, so a stone never kicks up off a seam.
  meshCollider(local, idx, mat) {
    this.root.updateMatrixWorld(true);
    const m = this.root.matrixWorld, verts = [];
    for (const q of local) { const v = q.clone().applyMatrix4(m); verts.push(v.x, v.y, v.z); }
    const M = MATERIALS[mat], ph = this.game.phys;
    const desc = RAPIER.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(idx), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES)
      .setFriction(0.05).setRestitution(0).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(GROUP_STATIC)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(2);
    const col = ph.world.createCollider(desc);
    ph.info.set(col.handle, { mat: M, matName: mat, owner: this, tag: null, collider: col });
    return col;
  }

  // ------------------------------------------------------------------ stones
  makeItem(i) {
    const p = this.pal, col = [p.accent, p.teal, p.yellow, p.blue][i % 4];
    const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 20);
    const geo = merged([
      { geom: lathe([[0, -SH], [0.042, -SH], [0.058, -SH + 0.008], [0.065, -0.006], [0.064, 0.01], [0.054, SH - 0.004], [0.04, SH], [0, SH]]), color: p.stone },
      { geom: new THREE.CylinderGeometry(0.0655, 0.0655, 0.012, 20, 1, true), color: col, pos: [0, 0.002, 0] },
      { geom: new THREE.CylinderGeometry(0.032, 0.032, 0.004, 16), color: col, pos: [0, SH + 0.001, 0] },
      { geom: new THREE.CylinderGeometry(0.006, 0.007, 0.024, 6), color: p.white, pos: [0.022, SH + 0.012, 0] },
      { geom: new THREE.BoxGeometry(0.07, 0.012, 0.018), color: col, pos: [-0.008, SH + 0.028, 0] },
      // round six: a dark running band underneath, a polished striking band, a trim ring on the cap, a rounded grip end
      { geom: new THREE.CylinderGeometry(0.046, 0.046, 0.003, 20, 1, true), color: p.dark, pos: [0, -SH + 0.006, 0] },
      { geom: new THREE.CylinderGeometry(0.0652, 0.0652, 0.004, 20, 1, true), color: p.white, pos: [0, 0.012, 0] },
      { geom: new THREE.CylinderGeometry(0.0652, 0.0652, 0.004, 20, 1, true), color: p.white, pos: [0, -0.008, 0] },
      { geom: new THREE.TorusGeometry(0.032, 0.003, 4, 20), color: p.trim, pos: [0, SH + 0.003, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.0095, 8, 6), color: col, pos: [-0.043, SH + 0.028, 0] },
      { geom: new THREE.BoxGeometry(0.03, 0.014, 0.02), color: p.dark, pos: [-0.02, SH + 0.028, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], { type: 'roundcyl', hh: SH - BR, r: SR - BR, br: BR }, { mat: 'stone', mass: SMASS, ccd: true, linDamp: 0, angDamp: 0.6 });
    t.body.setEnabledRotations(false, true, false, true);   // a curling stone stays flat on the ice: it spins, it never tips
    for (const c of t.body.userData.cols) {
      c.setFriction(0); c.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
      c.setRestitution(0.8);
    }
    const it = this.item(t, { kind: 'stone', radius: SR, holdOffset: new V3(0, -0.07, -0.03), holdRot: [0, 0, 0], dropSpeed: 0.35 });
    return it;
  }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }

  setup() {
    for (const it of this.items) { it.parked = false; it.sunk = false; it.sink = null; it.onPond = false; it.chuted = false; it.hopped = 0; it.si = null; it.v0 = null; it.best = 0; it.obj.visible = true; }
    this.pts = 0; this.marks = []; this.detail = ''; this.lift = [];
    this.knocked = new Set();
    if (this.pins) for (const pin of this.pins) { pin.obj.visible = true; pin.swept = false; for (const c of pin.body.userData.cols) c.setCollisionGroups(GROUP_PROP); }
  }

  local(it) { return this.kit.toLocal(it.position); }
  lvel(it) { const v = it.body.linvel(); return new V3(v.x, v.y, v.z).applyQuaternion(this.qL); }
  setLvel(it, v) { const w = v.clone().applyQuaternion(this.qW); it.body.setLinvel({ x: w.x, y: w.y, z: w.z }, true); }

  // Let go over the rail: set the stone down in the trough (a curling stone is slid, never thrown), moving along it at the
  // speed of your push. Anywhere else it simply falls where you let go.
  onThrow(it) {
    const q0 = this.kit.quatWorld([0, 0, 0]);
    it.body.setRotation({ x: q0.x, y: q0.y, z: q0.z, w: q0.w }, true);
    it.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    const l = this.local(it), L = this.layout, re = this.railEnd;
    if (Math.abs(l.x - L.x0) > 0.22 || l.z > this.P[0].z + 0.2 || l.z < re.z - 0.08 || l.y < RAIL_Y - 0.15 || l.y > RAIL_Y + 0.35) return;
    const s = clamp(this.P[0].z - l.z, 0.03, RAIL_LEN), q = this.P[Math.round(s / DS)];
    const v = this.lvel(it);
    let speed = Math.max(0, -v.z);
    speed = this._assist(speed);
    const at = q.c.clone().addScaledVector(q.up, SH + 0.001), w = this.kit.toWorld(at);
    it.body.setTranslation({ x: w.x, y: w.y, z: w.z }, true);
    it.obj.position.copy(w);
    this.setLvel(it, q.t.clone().multiplyScalar(speed));
    it.chuted = true; it.si = Math.round(s / DS);
    it.pushSpeed = speed;
    this.game.audio?.play('whoosh', { pos: w, strength: clamp(speed / 3, 0.2, 0.8) });
  }
  // aim helper: nudges the push toward the speed that stops on the button (people misjudge strength, not the line here)
  _assist(s) {
    const lvl = this.player?.settings?.assist || 'off';
    const [share, , maxDs] = THROW.ASSIST[lvl] || THROW.ASSIST.off;
    if (!share || s < 0.3) return s;
    const ideal = this.idealSpeed() * IceCurl.HAND;
    return clamp(s + (ideal - s) * share * 0.6, s * (1 - maxDs), s * (1 + maxDs));
  }

  // ------------------------------------------------------------------ the ice (120 Hz)
  // In the chute the ice and the slope roughly cancel: a stone keeps the speed you gave it, plus the rush of the dip,
  // and trades speed for height when it rides up a wall (that is what sets its line). The swing across the trough dies
  // away a little (ice drags a stone that slides sideways). On the pond it slows steadily; in the snow it stops.
  glide(dt) {
    if (this.state === 'idle' || this.state === 'done') return;
    const T = IceCurl.T;
    for (const it of this.items) {
      if (it.parked || it.sink || (it.state !== 'flying' && it.state !== 'done')) continue;
      const b = it.body;
      if (b.bodyType() !== 0 || b.isSleeping()) continue;
      const l = this.local(it), v = this.lvel(it);
      if (!it.onPond && l.y < YP + SH + 0.03 && this.pastExit(l) > -0.02) it.onPond = true;
      const sp = v.length();
      if (it.onPond) {
        const P = this.pond, inside = l.x > P.x0 && l.x < P.x1 && l.z < P.z0 && l.z > P.z1;
        const a = inside ? T.pond : A_SNOW;
        if (sp > 1e-5) {
          v.multiplyScalar(Math.max(0, sp - a * dt) / sp);
          if (l.y < YP + SH + 0.004) v.y = Math.min(v.y, 0);
          this.setLvel(it, v);
        }
        if (!this.pins) this.holeCheck(it, l, v);
        continue;
      }
      const q = this.section(it, l);
      if (q.s < RAIL_LEN) {
        if (sp > 1e-5) { v.multiplyScalar(Math.max(0, sp - A_RAIL * dt) / sp); this.setLvel(it, v); }
        continue;
      }
      if (it.v0 == null) it.v0 = Math.max(V_MIN, sp);
      const rel = l.clone().sub(q.c), h = Math.max(0, rel.dot(q.up) - SH);
      if (rel.length() > q.r + 0.25 || this.pastExit(l) > 0) continue;   // flying clear of the chute: leave it to gravity
      const vt2 = Math.max(V_MIN * V_MIN, it.v0 * it.v0 + 2 * GRAV * DROP_H * T.gain * q.f - T.loss * q.u) - 2 * GRAV * h;
      const want = Math.sqrt(Math.max(0.0025, vt2));
      // damp the sideways swing (velocity across the track, in the plane of the cross-section, not into the ice), then set
      // the speed along the track so the total is what the ice allows
      const along = v.dot(q.t), cross = new V3().crossVectors(q.t, rel).normalize(), sw = v.dot(cross);
      const sw2 = sw * Math.exp(-(this.layout.pins?.swing ?? T.swing) * dt);
      const rest = v.clone().addScaledVector(q.t, -along).addScaledVector(cross, sw2 - sw);
      const a2 = Math.sqrt(Math.max(0, want * want - rest.lengthSq()));
      if (along > 0.05) this.setLvel(it, rest.addScaledVector(q.t, a2));
    }
  }
  // the chute section nearest a stone (searched near the last one it was at)
  section(it, l) {
    const P = this.P, far = it.si == null;
    const lo = far ? 0 : Math.max(0, it.si - 8), hi = far ? P.length - 1 : Math.min(P.length - 1, it.si + 8);
    let best = lo, bd = 1e9;
    for (let i = lo; i <= hi; i++) { const c = P[i].c, d = (c.x - l.x) ** 2 + (c.y - l.y) ** 2 + (c.z - l.z) ** 2; if (d < bd) { bd = d; best = i; } }
    it.si = best;
    return P[best];
  }
  pastExit(l) { const e = this.exit; return (l.x - e.x) * e.dir.x + (l.z - e.z) * e.dir.z; }

  // The hole at the button: slow and dead centre drops in; over it too fast hops; a slow brush of the lip turns it aside.
  holeCheck(it, l, v) {
    const b = this.button, dx = l.x - b.x, dz = l.z - b.z, d = Math.hypot(dx, dz), sp = Math.hypot(v.x, v.z);
    if (d > HOLE_R) { if (it.hopped && d > HOLE_R + 0.05) it.hopped = 0; return; }
    if (d < CAP_R * (1 - sp / V_CAP)) { this.sinkStone(it); return; }   // the slower it is, the further off centre it can be and still fall in
    if (it.hopped) return;
    it.hopped = 1;
    const at = this.kit.toWorld([l.x, YP + 0.05, l.z]);
    if (sp >= V_CAP) { this.game.audio?.play('skip', { pos: at, strength: 0.5 }); v.y = Math.max(v.y, 0.35); this.setLvel(it, v); }
    else {
      // lipped out: the edge of the hole turns it a little away from the middle
      const n = new V3(dx, 0, dz).normalize(), push = 0.18 * sp;
      v.addScaledVector(n, push); this.setLvel(it, v);
      this.game.audio?.play('squeak', { pos: at, strength: 0.4 });
      this.game.fx?.say?.('Lipped out!', this.kit.toWorld([l.x, YP + 0.4, l.z]));
    }
  }
  sinkStone(it) {
    it.sunk = true;
    it.body.setBodyType(2, true);
    it._groups(GROUP_HELD);
    it.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    it.sink = { t: 0, from: this.local(it) };
    const at = this.kit.toWorld([this.button.x, YP + 0.25, this.button.z]);
    this.game.audio?.play('bell', { pos: at });
    this.game.fx?.burst?.('splash', at, this.pal.ice);
    this.game.fx?.burst?.('confetti', at, this.pal.gold);
    this.makeAce(at);
    this.detail = 'In the hole!';
    this.clear();
  }

  tick(dt) {
    for (const it of this.items) {
      const sk = it.sink;
      if (!sk || sk.t > 1) continue;
      sk.t += dt;
      const k = Math.min(1, sk.t / 0.5), b = this.button;
      const p = this.kit.toWorld([sk.from.x + (b.x - sk.from.x) * k, YP + SH - k * 0.12, sk.from.z + (b.z - sk.from.z) * k]);
      it.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
      if (k >= 1) { it.obj.visible = false; sk.t = 2; }
    }
    for (let i = this.lift.length - 1; i >= 0; i--) {
      const L = this.lift[i];
      L.t += dt;
      const k = Math.min(1, L.t / 0.6), p = L.from.clone(); p.y += k * k * 0.5;
      L.thing.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
      if (k >= 1) {
        L.thing.obj.visible = false;
        const far = this.kit.toWorld([L.slot * 0.2 - 1, -0.6, -2]);
        L.thing.body.setTranslation({ x: far.x, y: far.y, z: far.z }, true);
        this.lift.splice(i, 1);
      }
    }
  }

  busy() {
    if (this.lift.length || this.items.some(it => it.sink && it.sink.t <= 1)) return true;
    if (this.pins?.some(p => !p.swept && p.moving())) return true;
    return this.items.some(it => !it.parked && !it.sunk && (it.state === 'done' || it.state === 'flying') && it.counted && it.body.bodyType() === 0 && !it.body.isSleeping() && it.speed() > 0.03);
  }

  // ------------------------------------------------------------------ scoring
  value(it) {
    if (it.parked || it.sunk || !it.onPond || !it.chuted) return null;
    const l = this.local(it);
    if (l.y < YP || l.y > YP + SH + 0.05) return null;
    const d = Math.hypot(l.x - this.button.x, l.z - this.button.z);
    for (const [r, pts, label] of BANDS) if (d < r) return [pts, label, d];
    return [0, '', d];
  }
  park(it, slot) {
    it.parked = true;
    it.body.setBodyType(1, true);
    it._groups(GROUP_HELD);
    const w = this.kit.toWorld([1.55 - (slot % 4) * 0.16, YP + 0.16 + SH, this.pond.z0 + 0.1]);
    it.body.setTranslation({ x: w.x, y: w.y, z: w.z }, true);
    it.obj.position.copy(w);
  }

  afterThrow(item, n) {
    if (this.pins) return this.afterPins(item, n);
    const at = this.kit.toWorld([this.button.x, YP + 0.55, this.button.z]);
    let note = '';
    if (!item.sunk && !item.chuted) { note = 'off'; this.game.fx?.say?.('Slide it down the chute!', at); }
    else if (!item.sunk && !item.onPond) { note = 'stuck'; this.game.fx?.say?.('Stuck in the chute! Push harder.', at); }
    if (note && !item.sunk) this.park(item, item.index);
    if (this.ace) return;
    // every stone keeps the best spot it has rested on: knocking your own stone away never costs you, knocking one
    // closer earns the difference
    let total = 0;
    for (const s of this.items) {
      if (!s.counted) continue;
      const v = this.value(s);
      if (v && v[0] > (s.best || 0)) s.best = v[0];
      total += s.best || 0;
    }
    const gain = total - this.pts, mine = this.value(item);
    if (gain > 0) this.award(gain, mine && mine[0] === item.best ? mine[1] : 'knocked closer!', at);
    else if (!note) this.game.fx?.say?.(mine && mine[2] < 1.2 ? (this.pastButton(item) ? 'A touch softer!' : 'A touch harder!') : 'Wide of the house!', at);
    if (mine && mine[0] >= 17) this.game.audio?.play('ding', { pos: item.position });
    this.pts = total;
    this.marks.push(note || (item.best ? String(item.best) : 'out'));
    this.detail = this.marks.join(', ');
  }
  pastButton(it) { const l = this.local(it), e = this.exit; return (l.x - this.button.x) * e.dir.x + (l.z - this.button.z) * e.dir.z > 0; }

  // Pin Pond: like a pinsetter, fallen pins are lifted away after each stone, and the stone is taken off the ice.
  isDown(pin) {
    if (pin.swept) return true;
    const l = this.kit.toLocal(pin.position), P = this.pond;
    const home = this.pinSpots[this.pins.indexOf(pin)], off = Math.hypot(l.x - home.x, l.z - home.z);
    return pin.tilt() > 35 || off > IceCurl.T.pinOff || l.y < YP - 0.05 || l.x < P.x0 || l.x > P.x1 || l.z > P.z0 || l.z < P.z1;
  }
  afterPins(item, n) {
    const down = this.pins.filter(p => this.isDown(p) && !this.knocked.has(p));
    for (const p of down) this.knocked.add(p);
    const at = this.kit.toWorld([this.button.x, YP + 0.6, this.button.z]);
    const all = this.knocked.size === this.pins.length;
    if (n === 1 && all) {
      this.makeAce(at);
      this.game.fx?.say?.('STRIKE!', at);
      this.game.audio?.play('cheer', { pos: at });
      this.detail = 'Strike!';
      this.clear();
      return;
    }
    if (down.length) this.award(PIN_PTS * down.length, down.length === 1 ? '1 pin' : `${down.length} pins`, at);
    else this.game.fx?.say?.(!item.chuted ? 'Slide it down the chute!' : !item.onPond ? 'Stuck in the chute! Push harder.' : 'Missed them!', at);
    if (all) {
      this.award(CLEAR[n] || 10, 'cleared!', this.kit.toWorld([this.button.x, YP + 0.8, this.button.z]));
      this.game.audio?.play('bell', { pos: at });
      this.detail = `Cleared with stone ${n}!`;
      this.clear();
    } else {
      this.detail = `${this.knocked.size} of ${this.pins.length} pins`;
      if (n >= PIN_STONES) this.clear();     // a frame is two stones, like bowling
    }
    this.park(item, item.index);
    this.sweep();
  }
  sweep() {
    let slot = 0;
    for (const pin of this.pins) {
      if (pin.swept || !this.knocked.has(pin)) continue;
      pin.swept = true;
      pin.body.setBodyType(2, true);
      for (const c of pin.body.userData.cols) c.setCollisionGroups(GROUP_HELD);
      pin.body.setLinvel({ x: 0, y: 0, z: 0 }, true); pin.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      this.lift.push({ thing: pin, t: 0, from: pin.position.clone(), slot: slot++ });
    }
    if (this.lift.length) this.game.audio?.play('creak', { pos: this.kit.toWorld([this.button.x, YP + 0.4, this.button.z]) });
  }

  aimTargets() { return [this.kit.toWorld([this.button.x, YP + SH, this.button.z])]; }

  // ------------------------------------------------------------------ a scripted player
  // The speed that stops a stone at a point: read off the calibration table (hand speed -> where a lone stone stopped,
  // measured through the real hand code, each row the mean of three pushes).
  calTable() { return IceCurl.CAL[this.variant] || []; }
  idealSpeed(target = null) {
    const T = this.calTable();
    if (this.pins) return this.layout.pins.v;
    if (!T.length) return 1.5;
    const b = target || this.button;
    let best = T[0], bd = 1e9;
    // the speed whose stop point is nearest the target, refined between table rows
    for (let i = 0; i < T.length - 1; i++) {
      for (let f = 0; f <= 1; f += 0.05) {
        const x = T[i][1] + (T[i + 1][1] - T[i][1]) * f, z = T[i][2] + (T[i + 1][2] - T[i][2]) * f;
        const dd = Math.hypot(x - b.x, z - b.z);
        if (dd < bd) { bd = dd; best = [T[i][0] + (T[i + 1][0] - T[i][0]) * f]; }
      }
    }
    return best[0];
  }
  // What this player tries: the push that stops on the button, every time (skill is how close the real push comes to it).
  botSpeed(skill, rnd) {
    if (!this.pins) return this.idealSpeed();
    // Pin Pond: the first stone goes for the pocket; after that, at the middle of what's still standing. The lean of
    // the ice turns speed into a line (calibration table: push speed -> where it crosses the front of the rack).
    const up = this.pins.filter(p => !this.isDown(p));
    if (!up.length || up.length === this.pins.length) return this.layout.pins.v;
    const ps = this.layout.pins.psi * D2R, dir = new V3(-Math.sin(ps), 0, -Math.cos(ps)), lat = new V3(-dir.z, 0, dir.x), [hx, hz] = this.layout.pins.head;
    const want = up.reduce((a, p) => { const l = this.kit.toLocal(p.position); return a + (l.x - hx) * lat.x + (l.z - hz) * lat.z; }, 0) / up.length;
    const T = IceCurl.PINCAL;
    for (let i = 0; i < T.length - 1; i++) if ((T[i][1] - want) * (T[i + 1][1] - want) <= 0) return T[i][0] + (T[i + 1][0] - T[i][0]) * (want - T[i][1]) / (T[i + 1][1] - T[i][1] || 1);
    return want > T[0][1] ? T[0][0] : T[T.length - 1][0];
  }

  async bot(d, skill, rnd) {
    const sx = this.side || 1, side = sx === -1 ? 'left' : 'right';
    const q = this.kit.quatWorld([0, 0, 0]);
    // a turn can end with stones left (Pin Pond is two stones); this player stops when a new turn starts
    const run = this._botRun = {}, mine = () => this._botRun === run && this.state === 'play';
    while (mine() && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      await d.grab(side, it, this.kit.toWorld([0.15 * sx, 1.15, this.line - 0.1]));
      if (!mine()) break;
      await this.botPush(d, side, it, this.botSpeed(skill, rnd), skill, rnd, q);
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.05, this.line]), 0.25);
      let t = 0;
      while (mine() && t < 16 && (this.items.some(i => i.state === 'flying') || this.pending.length || this.busy())) { await d.wait(side, 0.1); t += 0.1; }
    }
  }
  // set the stone in the trough, draw it back a little, push it smoothly forward along the rail and let go
  async botPush(d, side, it, speed, skill = 1, rnd = Math.random, q = this.kit.quatWorld([0, 0, 0]), noise = true) {
    const L = this.layout, rel0 = this.P[Math.round(0.3 / DS)];
    const off = it.holdOffset.clone().applyQuaternion(q);
    const rel = this.kit.toWorld(rel0.c.clone().addScaledVector(rel0.up, SH + 0.004)).sub(off);
    const v = this.kit.toWorld(rel0.t.clone()).sub(this.kit.toWorld([0, 0, 0])).normalize().multiplyScalar(speed);
    const DUR = 0.36, vn = noise ? botNoise(v, skill, rnd) : v;
    const wind = rel.clone().addScaledVector(vn, -DUR / 2);
    await d.move(side, wind.clone().add(new V3(0, 0.1, 0)), 0.35, q);
    await d.move(side, wind, 0.2, q);
    await pushFrom(d, side, vn, DUR);
    return vn.length();
  }
}
IceCurl.HAND = 1.0;
IceCurl.T = { gain: 0.6, swing: 25, pond: A_POND, loss: 1.0, pinF: 1.0, pinM: 0.45, pinSp: 0.15, colN: 24, pinOff: 0.1 };   // pinOff: a pin knocked this far off its spot is out too (on ice they skate away)
// calibration: [hand speed m/s, x, z] where a lone stone stopped, per layout (measured through the hand code)
// Pin Pond: [hand speed, where it crosses the front of the rack across the lane (m)], measured the same way
IceCurl.PINCAL = [[1.9, 0.604], [2, 0.359], [2.05, 0.305], [2.1, 0.275], [2.15, 0.162], [2.2, 0.165], [2.25, 0.051], [2.3, 0.018], [2.35, -0.115], [2.4, -0.027], [2.45, -0.095], [2.5, -0.136], [2.55, -0.16], [2.6, -0.188], [2.7, -0.26], [2.8, -0.284], [2.9, -0.271]];
IceCurl.CAL = [
  [[1.3, 0.501, -2.978], [1.35, 0.472, -3.07], [1.4, 0.443, -3.2], [1.45, 0.432, -3.252], [1.5, 0.369, -3.388], [1.55, 0.361, -3.477], [1.6, 0.375, -3.546], [1.65, 0.349, -3.694], [1.7, 0.305, -3.835], [1.75, 0.319, -3.952], [1.8, 0.319, -4.087], [1.85, 0.339, -4.245], [1.9, 0.327, -4.368], [1.95, 0.276, -4.513], [2, 0.309, -4.676], [2.05, 0.266, -4.848], [2.1, 0.264, -5.043], [2.15, 0.255, -5.203], [2.2, 0.302, -5.347], [2.25, 0.287, -5.465], [2.3, 0.332, -5.495], [2.35, 0.358, -5.495], [2.4, 0.364, -5.495], [2.45, 0.36, -5.495], [2.5, 0.472, -5.495]],
  [[1.3, -0.792, -3.37], [1.35, -0.805, -3.474], [1.4, -0.812, -3.547], [1.45, -0.825, -3.616], [1.5, -0.792, -3.772], [1.55, -0.796, -3.807], [1.6, -0.824, -3.931], [1.65, -0.864, -4.012], [1.7, -0.809, -4.124], [1.75, -0.82, -4.184], [1.8, -0.821, -4.336], [1.85, -0.837, -4.464], [1.9, -0.849, -4.539], [1.95, -0.853, -4.649], [2, -0.84, -4.756], [2.05, -0.919, -4.91], [2.1, -0.904, -5.015], [2.15, -0.958, -5.089], [2.2, -0.994, -5.179], [2.25, -1.023, -5.257], [2.3, -1.043, -5.388], [2.35, -1.179, -5.495], [2.4, -1.147, -5.495], [2.45, -1.255, -5.495], [2.5, -1.339, -5.495]],
  [],
];

// A smooth push from where the hand is now (the speed rises and falls like a real arm), letting go just after the peak.
function pushFrom(d, side, v, dur = 0.36, late = 0.012, follow = 0.14) {
  let p0 = null, released = false;
  const a = Math.PI / 2 / dur, b = Math.PI / 2 / follow;
  return d.custom(side, (h, t) => {
    if (!p0) p0 = h.pos.clone();
    let s;
    if (t <= dur) s = t / 2 - Math.sin(2 * a * t) / (4 * a);
    else { const u = Math.min(t - dur, follow); s = dur / 2 + u / 2 + Math.sin(2 * b * u) / (4 * b); }
    h.pos.copy(p0).addScaledVector(v, s);
    h.aimPos.copy(h.pos);
    if (!released && t >= dur + late) { released = true; h.grip = 0; h.trigger = 0; }
    return t >= dur + follow;
  });
}

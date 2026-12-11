// The Earth (Seaside Boardwalk) look for the Midway and Lantern Lanes booths, round six (2026-12-11, the owner: "all of
// the games as detailed as Meteor Blaster"). Not a booth: a few builders the boardwalk booths call at the end of build().
// Everything here is static detail through the booth's kit (merged into the booth's one mesh, glow parts into its glow),
// with NO colliders, and it stays out of the play space: the gate stands round the counter posts and above the sign,
// the counter trim is on the counter's front face, and the seaside diorama stands BEHIND the back wall (or the lane's end).
//   boardwalkGate(booth)            carved candy-striped pilasters, a gull, rope swags with bunting, a bulb sunburst crest
//   counterTrim(booth)              rope along the lip, a life ring, brass rosettes with bulbs, a scalloped skirt
//   seaside(booth, { kind, ... })   a painted seaside stage set: framed sky backdrop, sun, layered wave flats, clouds,
//                                   gulls, and one landmark per booth (kind: lighthouse harbor shack castle huts whale
//                                   tower carousel wheel pier parasols)
import { THREE } from '../core/util.js';

const C = c => new THREE.Color(c);
const hash = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const tint = (c, i, a = 0.1) => C(c).multiplyScalar(1 - a / 2 + a * hash(i));
const mix = (a, b, t) => C(a).lerp(C(b), t);

// a flat cut-out (a painted wooden flat): an outline in the XY plane, extruded `depth` (centred on z = 0)
function flat(pts, depth = 0.03) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  return g;
}
const tri = (w, h) => flat([[-w / 2, 0], [w / 2, 0], [0, h]], 0.012);

// the shell's numbers (see shell.js): where its posts, awning and sign are
function frame(b) {
  const o = b.shell || { w: 3, d: 5, h: 2.5 }, W = o.w, hw = W / 2, D = o.d, H = o.h ?? 2.5;
  const postH = o.lane ? 2.6 : H + 0.35, ay1 = postH + 0.15, signW = Math.min(W - 0.2, 2.4);
  return { o, W, hw, D, H, postH, ay1, signW, lane: !!o.lane };
}

// ------------------------------------------------------------------ the gate over the counter
export function boardwalkGate(b, { gull = 1 } = {}) {
  const k = b.kit, p = b.pal, F = frame(b), z = -0.43, seed = b.info.id.length * 7;
  const top = F.postH + 0.3;
  for (const s of [-1, 1]) {
    const x = s * (F.hw + 0.15);
    // plinth with a moulding
    k.box(0.25, 0.3, 0.25, [x, 0.15, z], tint(p.wood, seed + s), { shade: 0.15 });
    k.box(0.28, 0.04, 0.28, [x, 0.32, z], p.trim);
    k.box(0.21, 0.03, 0.21, [x, 0.355, z], p.gold, { ground: false });
    // the shaft: candy-striped bands with brass rings every few
    const n = Math.max(8, Math.round((top - 0.55) / 0.17)), bh = (top - 0.55) / n;
    for (let i = 0; i < n; i++) {
      k.cyl(0.072, 0.072, bh * 1.002, [x, 0.37 + bh * (i + 0.5), z], i % 2 ? p.cloth1 : tint(p.cloth2, i), { seg: 10, ground: false, shade: 0.05 });
      if (i % 3 === 2) k.cyl(0.08, 0.08, 0.018, [x, 0.37 + bh * (i + 1), z], p.gold, { seg: 12, ground: false });
    }
    // carved capital: steps, a trim block, little scrolls on the front
    k.box(0.19, 0.05, 0.19, [x, top - 0.15, z], p.gold, { ground: false });
    k.box(0.24, 0.12, 0.24, [x, top - 0.065, z], p.trim, { ground: false });
    k.box(0.28, 0.04, 0.28, [x, top + 0.015, z], tint(p.wood, seed + 3), { ground: false });
    for (const t of [-1, 1]) k.torus(0.035, 0.01, [x + t * 0.06, top - 0.07, z + 0.125], p.gold, { seg: 10, tseg: 4, arc: Math.PI * 1.5, rot: [0, 0, t > 0 ? 0 : Math.PI / 2], ground: false });
    // brass cup and a glowing globe, or the gull's perch
    if (s === gull) gullFigure(k, p, [x, top + 0.035, z], s);
    else {
      k.cyl(0.05, 0.03, 0.05, [x, top + 0.06, z], p.gold, { seg: 10, ground: false });
      k.sphere(0.065, [x, top + 0.14, z], p.bulb2, { glow: true, seg: 10 });
      k.cyl(0.02, 0.02, 0.03, [x, top + 0.215, z], p.gold, { seg: 8, ground: false });
    }
  }
  // the crest: a sunburst fan of canvas wedges behind the top of the sign, ringed with bulbs, a gold scroll at the top
  const cy = F.ay1 + 0.5, cz = -0.72, R = F.signW * 0.36, n = 11;
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (i + 0.5) / n, wdg = flat([[0, 0], [Math.cos(a - Math.PI / n / 2) * R, Math.sin(a - Math.PI / n / 2) * R], [Math.cos(a + Math.PI / n / 2) * R, Math.sin(a + Math.PI / n / 2) * R]], 0.025);
    k.add(wdg, [0, cy, cz], i % 2 ? p.cloth1 : p.cloth2, { ground: false, shade: 0 });
  }
  k.torus(R + 0.02, 0.025, [0, cy, cz], p.trim, { arc: Math.PI, seg: 24, tseg: 6, ground: false });
  k.torus(R * 0.3, 0.02, [0, cy, cz + 0.01], p.gold, { arc: Math.PI, seg: 14, tseg: 5, ground: false });
  for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; k.sphere(0.024, [Math.cos(a) * (R + 0.02), cy + Math.sin(a) * (R + 0.02), cz + 0.03], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 }); }
  // gold scroll and star at the top, scroll feet at the ends
  k.sphere(0.06, [0, cy + R + 0.1, cz], p.gold, { seg: 10, ground: false });
  k.cone(0.03, 0.12, [0, cy + R + 0.21, cz], p.gold, { seg: 8, ground: false });
  for (const s of [-1, 1]) k.torus(0.06, 0.014, [s * (R + 0.07), cy + 0.06, cz], p.gold, { arc: Math.PI * 1.4, rot: [0, 0, s > 0 ? -0.6 : Math.PI + 0.6 - Math.PI * 0.4], seg: 12, tseg: 4, ground: false });
  // rope swags with bunting from the pilaster tops to the crest
  for (const s of [-1, 1]) {
    const a = [s * (F.hw + 0.15), top + 0.02, z], c = [s * (R + 0.05), cy + 0.04, cz], segs = 8, pts = [];
    for (let i = 0; i <= segs; i++) { const t = i / segs; pts.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(t * Math.PI) * 0.22, a[2] + (c[2] - a[2]) * t]); }
    rope(k, pts, mix(p.wood, p.dark, 0.25), 0.009);
    const cols = [p.cloth1, p.blue, p.yellow, p.cloth2, p.teal];
    for (let i = 1; i < segs; i++) { const q = pts[i]; const f = tri(0.075, 0.1); f.rotateZ(Math.PI); k.add(f, [q[0], q[1] - 0.005, q[2]], cols[(i + (s > 0 ? 2 : 0)) % cols.length], { ground: false, shade: 0 }); }
  }
}

// a gull standing on a perch (a pilaster top, a piling)
function gullFigure(k, p, [x, y, z], s = 1) {
  const grey = mix(p.metal, p.white, 0.45);
  k.sphere(0.06, [x, y + 0.07, z], p.white, { seg: 10, scale: [0.8, 0.75, 1.35], ground: false });
  k.sphere(0.036, [x, y + 0.13, z + 0.06], p.white, { seg: 8, ground: false });
  k.cone(0.011, 0.045, [x, y + 0.125, z + 0.11], p.yellow, { rot: [Math.PI / 2, 0, 0], seg: 6, ground: false });
  for (const t of [-1, 1]) {
    k.box(0.012, 0.045, 0.11, [x + t * 0.043, y + 0.085, z - 0.015], grey, { rot: [0.15, 0, t * 0.12], ground: false });
    k.box(0.01, 0.025, 0.035, [x + t * 0.04, y + 0.09, z - 0.08], p.dark, { rot: [0.3, 0, 0], ground: false });
    k.cyl(0.004, 0.004, 0.04, [x + t * 0.018, y + 0.02, z], p.accent, { seg: 4, ground: false });
    k.sphere(0.0035, [x + t * 0.02, y + 0.14, z + 0.085], p.dark, { seg: 4, ground: false });
  }
  k.box(0.04, 0.012, 0.05, [x, y + 0.075, z - 0.1], grey, { rot: [-0.3, 0, 0], ground: false });
}

// a rope through a list of points (short cylinders)
function rope(k, pts, color, r = 0.01) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = new THREE.Vector3(...pts[i]), c = new THREE.Vector3(...pts[i + 1]), d = c.clone().sub(a), L = d.length();
    const g = new THREE.CylinderGeometry(r, r, L * 1.04, 5);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    k.add(g, a.clone().add(c).multiplyScalar(0.5), color, { ground: false, shade: 0 });
  }
}

// ------------------------------------------------------------------ the counter front
export function counterTrim(b) {
  const k = b.kit, p = b.pal, F = frame(b);
  if (!F.o.counter || F.lane) return;
  const W = F.W, rc = mix(p.wood, p.dark, 0.2);
  // a rope along the lip, with knots
  k.cyl(0.012, 0.012, W - 0.12, [0, 0.9, -0.404], rc, { rot: [0, 0, Math.PI / 2], seg: 6, ground: false });
  for (let i = 0; i < 7; i++) k.sphere(0.02, [-(W - 0.2) / 2 + (W - 0.2) * i / 6, 0.9, -0.404], rc, { seg: 6, ground: false });
  // the life ring in the middle: red and white quarters, a rope round it
  const lz = -0.43, ly = 0.47;
  for (let q = 0; q < 4; q++) k.torus(0.12, 0.034, [0, ly, lz], q % 2 ? p.white : p.red, { arc: Math.PI / 2, rot: [0, 0, q * Math.PI / 2 + Math.PI / 4], seg: 8, tseg: 8, ground: false });
  k.torus(0.12, 0.006, [0, ly, lz + 0.033], rc, { seg: 24, tseg: 4, ground: false });
  for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2; k.torus(0.04, 0.007, [Math.cos(a) * 0.12, ly + Math.sin(a) * 0.12, lz], rc, { rot: [0, Math.PI / 2, a], seg: 8, tseg: 3, ground: false }); }
  // brass rosettes with a little bulb, either side
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.25);
    k.cyl(0.05, 0.05, 0.015, [x, 0.47, -0.437], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 14, ground: false });
    k.torus(0.05, 0.008, [x, 0.47, -0.43], p.trim, { seg: 14, tseg: 4, ground: false });
    k.sphere(0.022, [x, 0.47, -0.425], p.bulb2, { glow: true, seg: 8 });
  }
  // a scalloped skirt along the bottom
  const n = Math.max(6, Math.round((W - 0.2) / 0.16)), sw = (W - 0.2) / n;
  for (let i = 0; i < n; i++) {
    const pts = []; for (let j = 0; j <= 6; j++) { const a = Math.PI + Math.PI * j / 6; pts.push([Math.cos(a) * sw / 2, Math.sin(a) * 0.06]); }
    k.add(flat([[-sw / 2, 0.05], ...pts, [sw / 2, 0.05]], 0.01), [-(W - 0.2) / 2 + sw * (i + 0.5), 0.13, -0.44], i % 2 ? p.trim : p.cloth2, { ground: false, shade: 0 });
  }
}

// ------------------------------------------------------------------ the seaside diorama behind the targets
// opts: kind (the landmark), sun: -1 | 1 (which side the sun sets), z0 (front of the set, default just behind the back
// wall or the lane's end), depth (how deep the set is), boats (sailboats on the sea)
export function seaside(b, opts = {}) {
  const k = b.kit, p = b.pal, F = frame(b);
  const W = Math.min(F.W + 0.4, 3.6), hw = W / 2, z0 = opts.z0 ?? (-F.D - 0.14), dep = opts.depth ?? 1.6, zb = z0 - dep;
  const s = Math.max(0.6, Math.min(1.15, F.W / 2.8)), sun = opts.sun ?? 1, seed = b.info.id.charCodeAt(0) + b.info.id.length * 13;
  // the stage floor (boards) and, for an open lane, a low painted skirt in front
  const nb = Math.round(W / 0.24);
  for (let i = 0; i < nb; i++) k.box(W / nb * 0.97, 0.08, dep, [-hw + W / nb * (i + 0.5), 0.04, z0 - dep / 2], tint(p.floor, seed + i, 0.12), { shade: 0.1 });
  if (F.lane) {
    k.box(W, 0.55, 0.05, [0, 0.275, z0 + 0.02], p.wall, { shade: 0.12 });
    k.stripes(W - 0.16, 0.32, 0.01, 9, [0, 0.3, z0 + 0.05], [p.cloth1, p.cloth2]);
    k.box(W + 0.04, 0.05, 0.09, [0, 0.57, z0 + 0.02], p.trim);
  }
  // the painted sky: a tall framed backdrop, peach at the horizon to blue at the top, with a carved frame
  const BH = 3.0, sky = [mix(p.gold, p.white, 0.55), mix(p.accent, p.white, 0.6), mix(p.pink, p.white, 0.55), mix(p.blue, p.white, 0.55), mix(p.blue, p.white, 0.35), mix(p.blue, p.white, 0.2)];
  for (let i = 0; i < sky.length; i++) { const h = (BH - 0.6) / sky.length; k.box(W - 0.1, h * 1.01, 0.04, [0, 0.6 + h * (i + 0.5), zb], sky[i], { ground: false, shade: 0 }); }
  k.box(W - 0.1, 0.62, 0.04, [0, 0.31, zb], mix(p.blue, p.teal, 0.4), { shade: 0.1 });
  for (const sx of [-1, 1]) {
    k.box(0.1, BH + 0.1, 0.1, [sx * (hw - 0.02), (BH + 0.1) / 2, zb + 0.02], tint(p.wood, seed + sx), { shade: 0.15 });
    k.sphere(0.06, [sx * (hw - 0.02), BH + 0.16, zb + 0.02], p.gold, { seg: 10, ground: false });
    // side wings: painted flats that close the set at the sides
    k.box(0.04, 2.2, dep - 0.1, [sx * (hw - 0.02), 1.1, z0 - dep / 2 - 0.05], p.wall, { shade: 0.12 });
    k.box(0.05, 0.06, dep - 0.1, [sx * (hw - 0.02), 2.22, z0 - dep / 2 - 0.05], p.trim, { ground: false });
    for (let j = 0; j < 3; j++) k.box(0.045, 0.5, 0.1, [sx * (hw - 0.02), 1.3, z0 - 0.3 - j * (dep - 0.4) / 2], j % 2 ? p.cloth1 : p.cloth2, { ground: false });
  }
  k.box(W + 0.1, 0.1, 0.12, [0, BH + 0.05, zb + 0.02], p.trim, { ground: false });
  // a scalloped canvas valance across the top
  const nv = Math.round(W / 0.3);
  for (let i = 0; i < nv; i++) {
    const x = -hw + W * (i + 0.5) / nv, sw = W / nv;
    k.box(sw * 1.003, 0.22, 0.02, [x, BH - 0.06, zb + 0.09], i % 2 ? p.cloth1 : p.cloth2, { ground: false, shade: 0 });
    k.cyl(sw / 2, sw / 2, 0.02, [x, BH - 0.17, zb + 0.09], i % 2 ? p.cloth1 : p.cloth2, { rot: [Math.PI / 2, 0, 0], seg: 10, ground: false, shade: 0 });
  }
  // the sun, low over the sea, with soft rays
  const sx = sun * hw * 0.45, sy = 1.45;
  k.cyl(0.3 * s, 0.3 * s, 0.02, [sx, sy, zb + 0.05], mix(p.bulb, p.accent, 0.25), { rot: [Math.PI / 2, 0, 0], seg: 28, glow: true });
  for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9; k.box(0.05 * s, 0.22 * s, 0.01, [sx + Math.cos(a) * 0.45 * s, sy + Math.sin(a) * 0.45 * s, zb + 0.045], mix(p.gold, p.white, 0.35), { rot: [0, 0, a - Math.PI / 2], ground: false, shade: 0 }); }
  // three rows of wave flats, far to near, each a little darker, with foam on the crests
  const rows = [[zb + 0.25, 1.34, 0.07, 0.42], [z0 - dep * 0.45, 1.2, 0.09, 0.5], [z0 - 0.18, 1.08, 0.11, 0.6]];
  rows.forEach(([z, base, amp, lam], r) => waveRow(k, -hw + 0.03, hw - 0.03, base, amp, lam, z, mix(p.blue, p.teal, 0.3 + r * 0.2).multiplyScalar(1.08 - r * 0.08), mix(p.white, p.glass, 0.3), r * 0.9));
  // clouds hung on wires from the valance
  for (const [cx, cy, cs] of [[-sun * hw * 0.55, 2.35, 1], [sun * hw * 0.1, 2.6, 0.8], [sun * hw * 0.7, 2.25, 0.7]]) {
    cloud(k, p, [cx, cy, zb + 0.2], cs * s);
    k.cyl(0.003, 0.003, BH - 0.2 - cy, [cx, (BH - 0.2 + cy) / 2, zb + 0.2], p.dark, { seg: 4, ground: false });
  }
  // gulls in flight, on wires
  for (const [gx, gy, gz, gs] of [[-sun * hw * 0.2, 2.05, zb + 0.45, 1], [-sun * hw * 0.32, 1.92, zb + 0.5, 0.75], [sun * hw * 0.45, 2.2, zb + 0.6, 0.85]]) {
    const gw = flat([[-0.13, 0.02], [-0.07, 0.05], [0, 0], [0.07, 0.05], [0.13, 0.02], [0.07, 0.035], [0, -0.02], [-0.07, 0.035]], 0.012);
    gw.scale(gs * s, gs * s, 1);
    k.add(gw, [gx, gy, gz], p.white, { ground: false, shade: 0 });
    k.cyl(0.002, 0.002, BH - 0.2 - gy, [gx, (BH - 0.2 + gy) / 2, gz], p.dark, { seg: 3, ground: false });
  }
  const L = { k, p, W, hw, z0, zb, dep, s, sun, seed, F };
  const kinds = { lighthouse, harbor, shack, castle, huts, whale, tower, carousel, wheel, pier, parasols };
  (kinds[opts.kind] || lighthouse)(L, opts);
  for (let i = 0; i < (opts.boats ?? 1); i++) sailboat(k, p, [-sun * hw * (0.25 + i * 0.35), 1.24 + (i % 2) * 0.05, zb + 0.4 + i * 0.25], s * (0.8 - i * 0.15), i % 2 ? p.blue : p.red);
}

function waveRow(k, x0, x1, base, amp, lam, z, color, foam, phase) {
  const f = x => base + amp * Math.pow(Math.abs(Math.sin(Math.PI * (x - x0) / lam + phase)), 0.6);
  const n = Math.ceil((x1 - x0) / lam * 7), top = [];
  for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; top.push([x, f(x)]); }
  k.add(flat([[x0, 0], [x1, 0], ...top.slice().reverse()], 0.03), [0, 0, z], color, { shade: 0.06 });
  k.add(flat([...top.map(([x, y]) => [x, y + 0.004]), ...top.slice().reverse().map(([x, y]) => [x, y - 0.028])], 0.012), [0, 0, z + 0.022], foam, { ground: false, shade: 0 });
}

function cloud(k, p, [x, y, z], s) {
  const c = mix(p.white, p.cream, 0.15);
  for (const [dx, dy, r] of [[-0.2, 0, 0.13], [-0.05, 0.06, 0.17], [0.13, 0.03, 0.14], [0.27, -0.01, 0.09], [0.04, -0.04, 0.12]])
    k.sphere(r * s, [x + dx * s, y + dy * s, z], c, { seg: 10, scale: [1.15, 0.85, 0.25], ground: false, shade: 0 });
}

function sailboat(k, p, [x, y, z], s, hull) {
  k.add(flat([[-0.24, 0.06], [0.26, 0.06], [0.19, -0.04], [-0.18, -0.04]].map(([a, b]) => [a * s, b * s]), 0.05 * s), [x, y, z], hull, { ground: false, shade: 0.05 });
  k.box(0.5 * s, 0.012 * s, 0.055 * s, [x + 0.01 * s, y + 0.062 * s, z], p.white, { ground: false });
  k.box(0.012 * s, 0.5 * s, 0.012 * s, [x, y + 0.3 * s, z], p.wood, { ground: false });
  k.add(flat([[0.01, 0.1], [0.01, 0.52], [0.22, 0.1]].map(([a, b]) => [a * s, b * s]), 0.01), [x, y, z], p.cloth2, { ground: false, shade: 0 });
  k.add(flat([[-0.01, 0.12], [-0.01, 0.46], [-0.17, 0.12]].map(([a, b]) => [a * s, b * s]), 0.01), [x, y, z + 0.005], tint(p.cream, 4), { ground: false, shade: 0 });
  k.add(tri(0.04 * s, 0.07 * s).rotateZ(-Math.PI / 2), [x, y + 0.53 * s, z], p.cloth1, { ground: false, shade: 0 });
}

// ------------------------------------------------------------------ landmarks (one per booth)
function lighthouse({ k, p, hw, zb, s, sun }) {
  const x = sun * hw * 0.62, z = zb + 0.55, h = 2.3 * s;
  for (const [dx, dz, r] of [[-0.18, 0.05, 0.2], [0.15, 0.1, 0.17], [0, -0.08, 0.24], [0.25, -0.05, 0.13]]) k.sphere(r * s, [x + dx * s, 0.95, z + dz * s], tint(p.stone, dx * 50, 0.2), { seg: 8, scale: [1.2, 0.8, 1], shade: 0.1 });
  const n = 6;
  for (let i = 0; i < n; i++) { const y0 = 1.0 + h * i / n, r0 = 0.2 * s - 0.065 * s * i / n, r1 = 0.2 * s - 0.065 * s * (i + 1) / n; k.cyl(r1, r0, h / n * 1.01, [x, y0 + h / n / 2, z], i % 2 ? p.white : p.red, { seg: 16, ground: false, shade: 0.05 }); }
  const ty = 1.0 + h;
  k.box(0.05 * s, 0.09 * s, 0.01, [x, 1.0 + h * 0.25, z + 0.19 * s], p.dark, { ground: false });
  k.box(0.04 * s, 0.07 * s, 0.01, [x, 1.0 + h * 0.6, z + 0.165 * s], p.dark, { ground: false });
  k.cyl(0.2 * s, 0.2 * s, 0.035, [x, ty + 0.02, z], p.dark, { seg: 16, ground: false });
  k.torus(0.19 * s, 0.006, [x, ty + 0.1, z], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 3, ground: false });
  k.cyl(0.1 * s, 0.1 * s, 0.17 * s, [x, ty + 0.12 * s, z], p.bulb2, { seg: 12, glow: true });
  k.cone(0.15 * s, 0.14 * s, [x, ty + 0.27 * s, z], p.red, { seg: 12, ground: false });
  k.sphere(0.025 * s, [x, ty + 0.35 * s, z], p.gold, { seg: 8, ground: false });
}

function harbor({ k, p, hw, zb, s, sun }) {
  // a little pier on pilings running out to sea, a harbour house at its end
  const x0 = sun * hw * 0.85, x1 = sun * hw * 0.2, z = zb + 0.7, y = 1.3;
  k.box(Math.abs(x0 - x1), 0.04, 0.22, [(x0 + x1) / 2, y, z], tint(p.deck, 2), { ground: false });
  for (let i = 0; i <= 5; i++) { const x = x0 + (x1 - x0) * i / 5; k.cyl(0.025, 0.028, y - 0.9, [x, (y + 0.9) / 2, z + 0.09], tint(p.wood, i, 0.2), { seg: 6 }); k.cyl(0.025, 0.028, y - 0.9, [x, (y + 0.9) / 2, z - 0.09], tint(p.wood, i + 9, 0.2), { seg: 6 }); }
  for (let i = 0; i <= 5; i++) k.box(0.015, 0.12, 0.015, [x0 + (x1 - x0) * i / 5, y + 0.08, z + 0.1], p.post, { ground: false });
  k.box(Math.abs(x0 - x1), 0.012, 0.012, [(x0 + x1) / 2, y + 0.13, z + 0.1], p.post, { ground: false });
  const hx = x1 + sun * 0.08;
  k.box(0.32 * s, 0.26 * s, 0.24 * s, [hx, y + 0.15 * s, z], p.wall, { ground: false });
  k.add(flat([[-0.2, 0], [0.2, 0], [0, 0.16]].map(([a, b]) => [a * s, b * s]), 0.28 * s), [hx, y + 0.28 * s, z], p.red, { ground: false });
  k.box(0.07 * s, 0.13 * s, 0.01, [hx, y + 0.1 * s, z + 0.125 * s], p.trim, { ground: false });
  k.box(0.06 * s, 0.06 * s, 0.01, [hx + 0.1 * s, y + 0.17 * s, z + 0.125 * s], p.bulb2, { glow: true, ground: false });
  gullFigure(k, p, [x0 + (x1 - x0) * 0.4, y + 0.14, z + 0.1], 1);
}

function shack({ k, p, hw, zb, s, sun }) {
  // a fishing shack on stilts: plank walls, a tin roof, a net hung to dry, crates and a buoy
  const x = sun * hw * 0.55, z = zb + 0.6, y = 1.25;
  for (const dx of [-0.25, 0.25]) for (const dz of [-0.12, 0.12]) k.cyl(0.025, 0.03, y - 0.85, [x + dx * s, (y + 0.85) / 2, z + dz], tint(p.wood, dx * 10 + dz * 7, 0.25), { seg: 6 });
  k.box(0.7 * s, 0.04, 0.34, [x, y, z], tint(p.deck, 5), { ground: false });
  for (let i = 0; i < 7; i++) k.box(0.075 * s, 0.42 * s, 0.26, [x - 0.27 * s + i * 0.09 * s, y + 0.23 * s, z], tint(i % 2 ? p.teal : mix(p.teal, p.white, 0.3), i, 0.15), { ground: false });
  k.add(flat([[-0.42, 0], [0.42, 0], [0, 0.24]].map(([a, b]) => [a * s, b * s]), 0.4), [x, y + 0.44 * s, z], p.metal, { ground: false });
  k.box(0.12 * s, 0.1 * s, 0.01, [x + 0.12 * s, y + 0.3 * s, z + 0.135], p.bulb2, { glow: true, ground: false });
  k.box(0.1 * s, 0.24 * s, 0.01, [x - 0.12 * s, y + 0.14 * s, z + 0.135], p.dark, { ground: false });
  // the drying net: a frame and a sagging mesh beside the shack
  const nx = x - sun * 0.6 * s;
  for (const t of [-1, 1]) k.cyl(0.015, 0.015, 0.7, [nx + t * 0.25 * s, 1.15, z + 0.1], p.wood, { seg: 5 });
  for (let i = 0; i < 6; i++) k.box(0.5 * s, 0.006, 0.006, [nx, 1.45 - i * 0.06 - Math.sin(i / 5 * Math.PI) * 0.02, z + 0.1], mix(p.wood, p.dark, 0.2), { ground: false, shade: 0 });
  for (let i = 0; i < 8; i++) k.box(0.006, 0.32, 0.006, [nx - 0.25 * s + i * 0.5 * s / 7, 1.3, z + 0.1], mix(p.wood, p.dark, 0.2), { ground: false, shade: 0 });
  k.sphere(0.06, [nx + 0.1 * s, 1.32, z + 0.13], p.accent, { seg: 8, ground: false });
  for (const [dx, c] of [[-0.25, p.wood], [-0.08, p.yellow]]) k.box(0.13, 0.1, 0.1, [x + dx * s, y + 0.07, z + 0.2], tint(c, dx * 20), { ground: false });
  gullFigure(k, p, [x + 0.15 * s, y + 0.44 * s + 0.24 * s - 0.03, z], 1);
}

function castle({ k, p, hw, zb, s, sun }) {
  // a big sandcastle on a beach strip, with a flag, a pail and a spade
  const z = zb + 0.65, sand = p.sand, x = sun * hw * 0.35;
  k.sphere(0.9 * s, [x, 0.95, z], sand, { seg: 16, scale: [1.4, 0.3, 0.6], shade: 0.05 });
  k.box(0.7 * s, 0.32 * s, 0.3 * s, [x, 1.1 + 0.16 * s, z], tint(sand, 1), { ground: false });
  for (let i = 0; i < 6; i++) k.box(0.07 * s, 0.07 * s, 0.3 * s, [x - 0.3 * s + i * 0.12 * s, 1.1 + 0.355 * s, z], tint(sand, i + 3), { ground: false });
  for (const t of [-1, 1]) {
    const tx = x + t * 0.4 * s;
    k.cyl(0.12 * s, 0.14 * s, 0.5 * s, [tx, 1.1 + 0.25 * s, z], tint(sand, t + 7), { seg: 12, ground: false });
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.box(0.04 * s, 0.06 * s, 0.04 * s, [tx + Math.cos(a) * 0.11 * s, 1.1 + 0.53 * s, z + Math.sin(a) * 0.11 * s], tint(sand, i), { ground: false }); }
    k.box(0.05 * s, 0.08 * s, 0.01, [tx, 1.1 + 0.32 * s, z + 0.14 * s], mix(sand, p.dark, 0.4), { ground: false });
  }
  k.cyl(0.11 * s, 0.13 * s, 0.32 * s, [x, 1.1 + 0.48 * s, z], tint(sand, 11), { seg: 12, ground: false });
  k.cone(0.13 * s, 0.22 * s, [x, 1.1 + 0.75 * s, z], tint(sand, 13), { seg: 12, ground: false });
  k.cyl(0.006, 0.006, 0.3 * s, [x, 1.1 + 0.95 * s, z], p.wood, { seg: 4, ground: false });
  k.add(tri(0.08 * s, 0.13 * s).rotateZ(-Math.PI / 2), [x, 1.1 + 1.06 * s, z], p.cloth1, { ground: false, shade: 0 });
  k.box(0.14 * s, 0.2 * s, 0.01, [x, 1.1 + 0.08 * s, z + 0.155 * s], mix(sand, p.dark, 0.45), { ground: false });
  // the pail and spade beside it
  const px = x - sun * 0.75 * s;
  k.cyl(0.08 * s, 0.06 * s, 0.13 * s, [px, 1.0 + 0.065 * s, z + 0.15], p.blue, { seg: 12, ground: false });
  k.torus(0.08 * s, 0.006, [px, 1.0 + 0.16 * s, z + 0.15], p.metal, { arc: Math.PI, seg: 10, tseg: 3, ground: false });
  k.box(0.015, 0.3 * s, 0.015, [px + 0.15 * s, 1.08 + 0.1 * s, z + 0.15], p.wood, { rot: [0, 0, 0.35], ground: false });
  k.box(0.07 * s, 0.09 * s, 0.01, [px + 0.2 * s, 1.0, z + 0.15], p.red, { rot: [0, 0, 0.35], ground: false });
}

function huts({ k, p, hw, zb, s }) {
  // a row of beach huts with striped doors and pointed roofs, on a strip of sand
  const z = zb + 0.65, cols = [p.blue, p.yellow, p.pink, p.teal, p.green];
  k.box(hw * 2 - 0.1, 0.1, 0.5, [0, 1.12, z], p.sand, { shade: 0.05 });
  const n = Math.max(3, Math.round(hw * 2 / 0.48)), step = (hw * 2 - 0.3) / n;
  for (let i = 0; i < n; i++) {
    const x = -hw + 0.15 + step * (i + 0.5), c = cols[i % cols.length], h = 0.38 * s * (0.95 + hash(i) * 0.1);
    k.box(step * 0.8, h, 0.26, [x, 1.17 + h / 2, z], tint(c, i, 0.08), { ground: false });
    k.add(flat([[-step * 0.48, 0], [step * 0.48, 0], [0, 0.17 * s]], 0.3), [x, 1.17 + h, z], p.white, { ground: false });
    for (let j = 0; j < 3; j++) k.box(step * 0.12, h * 0.7, 0.01, [x - step * 0.12 + j * step * 0.12, 1.17 + h * 0.37, z + 0.135], j % 2 ? p.white : c, { ground: false });
    k.sphere(0.012, [x, 1.17 + h + 0.17 * s, z], p.gold, { seg: 6, ground: false });
  }
}

function whale({ k, p, hw, zb, s, sun }) {
  // a friendly whale tail rising from the waves with a water spout, and fish leaping in an arc
  const x = sun * hw * 0.5, z = zb + 0.55, y = 1.15, c = mix(p.blue, p.dark, 0.35);
  k.add(flat([[-0.05, 0], [0.05, 0], [0.06, 0.3], [0.32, 0.48], [0.2, 0.47], [0.05, 0.4], [0, 0.36], [-0.05, 0.4], [-0.2, 0.47], [-0.32, 0.48], [-0.06, 0.3]].map(([a, b]) => [a * s, b * s]), 0.05), [x, y, z], c, { ground: false });
  k.add(flat([[-0.04, 0], [0.04, 0], [0.12, 0.35], [0.05, 0.42], [0, 0.32], [-0.05, 0.42], [-0.12, 0.35]].map(([a, b]) => [a * s, b * s]), 0.03), [x - sun * 0.55 * s, y - 0.05, z + 0.3], mix(p.white, p.glass, 0.4), { ground: false, shade: 0 });
  for (let i = 0; i < 5; i++) {
    const t = i / 4, fx = -sun * hw * (0.1 + t * 0.4), fy = 1.25 + Math.sin(t * Math.PI) * 0.35;
    const f = flat([[-0.07, 0], [0.03, 0.03], [0.07, 0], [0.03, -0.03], [-0.07, 0], [-0.1, 0.03], [-0.1, -0.03]], 0.015);
    f.rotateZ(Math.cos(t * Math.PI) * 0.8 * -sun + (sun > 0 ? Math.PI : 0)); f.scale(s, s, 1);
    k.add(f, [fx, fy, zb + 0.75], i === 2 ? p.gold : tint(p.accent, i, 0.2), { ground: false, shade: 0 });
  }
}

function tower({ k, p, hw, zb, s, sun }) {
  // a lifeguard tower: stilts, a hut with a red cross-free stripe, a ladder, a flag, and a striped parasol beside it
  const x = sun * hw * 0.55, z = zb + 0.6, y = 1.55;
  for (const dx of [-0.2, 0.2]) for (const dz of [-0.12, 0.12]) k.cyl(0.02, 0.025, y - 0.95, [x + dx * s, (y + 0.95) / 2, z + dz], p.white, { seg: 6 });
  k.box(0.46 * s, 0.03, 0.3, [x, y, z], p.wood, { ground: false });
  k.box(0.38 * s, 0.3 * s, 0.24, [x, y + 0.15 * s, z], p.white, { ground: false });
  k.box(0.39 * s, 0.06 * s, 0.25, [x, y + 0.2 * s, z], p.red, { ground: false });
  k.box(0.26 * s, 0.1 * s, 0.01, [x, y + 0.13 * s, z + 0.125], p.glass, { ground: false });
  k.add(flat([[-0.27, 0], [0.27, 0], [0.2, 0.08], [-0.2, 0.08]].map(([a, b]) => [a * s, b * s]), 0.32), [x, y + 0.3 * s, z], p.red, { ground: false });
  for (let i = 0; i < 4; i++) k.box(0.14 * s, 0.012, 0.012, [x - 0.06 * s, 1.0 + i * 0.13, z + 0.2], p.wood, { ground: false });
  k.cyl(0.006, 0.006, 0.4, [x + 0.2 * s, y + 0.55 * s, z], p.post, { seg: 4, ground: false });
  k.add(tri(0.1, 0.16).rotateZ(-Math.PI / 2), [x + 0.2 * s, y + 0.68 * s, z], p.yellow, { ground: false, shade: 0 });
  parasol(k, p, [x - sun * 0.7 * s, 1.0, z + 0.3], s, p.cloth1);
}

function parasol(k, p, [x, y, z], s, c) {
  k.cyl(0.008, 0.008, 0.55 * s, [x, y + 0.27 * s, z], p.post, { seg: 4, ground: false });
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.add(flat([[0, 0], [Math.cos(a) * 0.3 * s, Math.sin(a) * 0.3 * s], [Math.cos(a + Math.PI / 4) * 0.3 * s, Math.sin(a + Math.PI / 4) * 0.3 * s]], 0.01).rotateX(-Math.PI / 2 + 0.25), [x, y + 0.55 * s, z], i % 2 ? c : p.cloth2, { ground: false, shade: 0 }); }
  k.sphere(0.015, [x, y + 0.57 * s, z], p.gold, { seg: 6, ground: false });
}

function carousel({ k, p, hw, zb, s, sun }) {
  // a carousel: striped canopy, brass poles, painted horses, a glowing crown
  const x = sun * hw * 0.42, z = zb + 0.7, y = 1.05, r = 0.55 * s;
  k.cyl(r, r + 0.02, 0.08, [x, y, z], p.trim, { seg: 20, ground: false });
  k.torus(r, 0.012, [x, y + 0.04, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 4, ground: false });
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2, px = x + Math.cos(a) * r * 0.75, pz = z + Math.sin(a) * r * 0.75;
    k.cyl(0.008, 0.008, 0.6 * s, [px, y + 0.3 * s, pz], p.gold, { seg: 5, ground: false });
    if (Math.sin(a) > -0.3) horse(k, p, [px, y + 0.18 * s + (i % 2) * 0.06 * s, pz], s * 0.9, a, [p.white, p.cream, p.pink, p.yellow][i % 4]);
  }
  k.cyl(0.1 * s, 0.12 * s, 0.6 * s, [x, y + 0.3 * s, z], p.cloth2, { seg: 12, ground: false });
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.add(flat([[0, 0], [Math.cos(a) * r, Math.sin(a) * r], [Math.cos(a + Math.PI / 6) * r, Math.sin(a + Math.PI / 6) * r]], 0.01).rotateX(-Math.PI / 2 + 0.38), [x, y + 0.62 * s, z], i % 2 ? p.cloth1 : p.cloth2, { ground: false, shade: 0 }); }
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; k.sphere(0.018, [x + Math.cos(a) * r * 0.98, y + 0.6 * s, z + Math.sin(a) * r * 0.98], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 5 }); }
  k.sphere(0.07 * s, [x, y + 0.86 * s, z], p.gold, { seg: 10, ground: false });
  k.add(tri(0.08, 0.12).rotateZ(-Math.PI / 2), [x, y + 0.98 * s, z], p.cloth1, { ground: false, shade: 0 });
  k.cyl(0.005, 0.005, 0.15, [x, y + 0.95 * s, z], p.gold, { seg: 4, ground: false });
}

function horse(k, p, [x, y, z], s, a, c) {
  const f = flat([[-0.12, 0], [0.1, 0], [0.13, 0.06], [0.17, 0.1], [0.19, 0.08], [0.2, 0.13], [0.14, 0.16], [0.1, 0.1], [-0.1, 0.1], [-0.15, 0.13], [-0.14, 0.06], [-0.1, -0.07], [-0.07, -0.07], [-0.08, 0.01], [0.06, 0.01], [0.09, -0.07], [0.12, -0.07]].map(([u, v]) => [u * s, v * s]), 0.03 * s);
  f.rotateY(-a + Math.PI / 2);
  k.add(f, [x, y, z], c, { ground: false, shade: 0.05 });
  k.box(0.08 * s, 0.015, 0.032 * s, [x, y + 0.1 * s, z], p.red, { rot: [0, -a + Math.PI / 2, 0], ground: false });
}

function wheel({ k, p, hw, zb, s, sun }) {
  // a Ferris wheel: two rims, spokes, gondolas, bulbs round the rim, an A-frame
  const R = 0.85 * s, x = sun * hw * 0.38, z = zb + 0.6, cy = 1.15 + R + 0.12;
  for (const dz of [-0.07, 0.07]) {
    k.torus(R, 0.014, [x, cy, z + dz], p.white, { seg: 36, tseg: 4, ground: false });
    k.torus(R * 0.55, 0.01, [x, cy, z + dz], p.trim, { seg: 24, tseg: 4, ground: false });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.box(0.012, R, 0.012, [x + Math.cos(a) * R / 2, cy + Math.sin(a) * R / 2, z + dz], p.white, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    for (const t of [-1, 1]) { const fx = x + t * R * 0.55; k.box(0.025, Math.hypot(R * 0.55, cy - 1.0), 0.025, [(fx + x) / 2, (cy + 1.0) / 2, z + dz * 1.6], p.trim, { rot: [0, 0, Math.atan2(x - fx, cy - 1.0) * -1], ground: false }); }
  }
  k.cyl(0.05, 0.05, 0.22, [x, cy, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 10, ground: false });
  const cols = [p.cloth1, p.blue, p.yellow, p.teal, p.pink, p.green];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2, gx = x + Math.cos(a) * R, gy = cy + Math.sin(a) * R;
    if (i % 2 === 0) { k.box(0.09 * s, 0.07 * s, 0.1, [gx, gy - 0.07 * s, z], cols[(i / 2) % cols.length], { ground: false }); k.box(0.11 * s, 0.015, 0.11, [gx, gy - 0.025 * s, z], p.white, { ground: false }); }
    k.sphere(0.016, [x + Math.cos(a + 0.26) * R, cy + Math.sin(a + 0.26) * R, z + 0.08], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 5 });
  }
}

function pier({ k, p, hw, zb, z0, dep, s, sun }) {
  // a long pier running out to a little lighthouse, lamp posts along its rail getting smaller into the distance
  const y = 1.18, zf = zb + 0.45;
  k.box(hw * 1.7, 0.035, 0.16, [-sun * hw * 0.05, y, zf], tint(p.deck, 3), { ground: false });
  for (let i = 0; i <= 8; i++) { const x = -hw * 0.9 + hw * 1.7 * i / 8; k.cyl(0.018, 0.02, y - 1.0, [x, (y + 1.0) / 2, zf], tint(p.wood, i, 0.2), { seg: 5 }); }
  for (let i = 0; i <= 5; i++) {
    const x = -sun * hw * 0.85 + sun * hw * 1.5 * i / 5, ls = 1 - i * 0.1;
    k.cyl(0.008, 0.008, 0.36 * ls, [x, y + 0.18 * ls, zf + 0.06], p.dark, { seg: 4, ground: false });
    k.sphere(0.025 * ls, [x, y + 0.37 * ls, zf + 0.06], p.bulb2, { glow: true, seg: 6 });
  }
  k.box(hw * 1.7, 0.01, 0.01, [-sun * hw * 0.05, y + 0.09, zf + 0.07], p.post, { ground: false });
  lighthouse({ k, p, hw, zb: zb - 0.12, s: s * 0.6, sun });
}

function parasols({ k, p, hw, zb, s, sun }) {
  // a beach of parasols and deckchairs, and a kite on a string
  const z = zb + 0.7;
  k.box(hw * 2 - 0.1, 0.08, 0.6, [0, 1.12, z], p.sand, { shade: 0.05 });
  const cols = [p.cloth1, p.blue, p.yellow, p.teal];
  for (let i = 0; i < 3; i++) {
    const x = -hw * 0.65 + i * hw * 0.62;
    parasol(k, p, [x, 1.16, z - 0.05 + (i % 2) * 0.12], s * 0.85, cols[i % cols.length]);
    const cx = x + 0.2 * s, cc = cols[(i + 1) % cols.length];
    k.box(0.16 * s, 0.012, 0.18 * s, [cx, 1.22, z + 0.12], cc, { rot: [0, 0, -0.5], ground: false });
    k.box(0.16 * s, 0.012, 0.18 * s, [cx + 0.13 * s, 1.2, z + 0.12], cc, { rot: [0, 0, 0.15], ground: false });
  }
  const kx = sun * hw * 0.5, ky = 2.35;
  k.add(flat([[0, 0.14], [0.09, 0], [0, -0.2], [-0.09, 0]], 0.01), [kx, ky, zb + 0.3], p.cloth1, { ground: false, shade: 0 });
  k.box(0.006, 0.34, 0.006, [kx, ky - 0.04, zb + 0.31], p.yellow, { ground: false });
  k.box(0.18, 0.006, 0.006, [kx, ky, zb + 0.31], p.yellow, { ground: false });
  for (let i = 0; i < 4; i++) k.add(tri(0.04, 0.05).rotateZ(Math.PI + (i % 2 ? 0.4 : -0.4)), [kx + (i % 2 ? 0.02 : -0.02), ky - 0.25 - i * 0.07, zb + 0.3], [p.blue, p.yellow][i % 2], { ground: false, shade: 0 });
  rope(k, [[kx, ky - 0.2, zb + 0.3], [kx - sun * 0.4, 1.9, zb + 0.6], [kx - sun * 0.7, 1.3, z]], p.dark, 0.003);
}

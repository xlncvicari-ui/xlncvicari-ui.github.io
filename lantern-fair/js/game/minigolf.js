// LANTERN LINKS: a 9-hole mini golf course on Earth's outskirts (2026-12-10, the owner: "mini golf on Earth on the
// outskirts of the map"). It lies round the +X axis past the Lantern Lanes and Skyward Green sections, about 37 to 49 m
// from the plaza: nine holes side by side, each running out or back, joined by a path at each end.
// How it plays: take the putter from the rack at the first tee by squeezing the grip (it stays in your hand while you
// hold the grip; let go and it hangs at your hip, or goes back to the rack if you walk away from the course). Your ball
// waits on the tee of your hole (the tee glows). Walk up and putt; strokes count on the little scorecard sign at each
// tee (the active player's strokes against par and their best). Water costs a stroke and the ball goes back to where
// you hit it from. Hole it and the next tee glows. After the ninth: your round, your best, tickets.
// Every player on the headset has their own ball, hole and card; passing the headset swaps them.
// The holes are our own: Welcome Lane, Lantern Arch (three lantern posts across the lane), Dogleg Bank (bank it
// off the corner),
// Paper Fan (a two-bladed paper fan turns across the lane), Tide Pool (a pool in a soft dish pulls balls in),
// Little Bridge (a stream across the lane, one humped plank bridge), Dune Tunnel (a sand dune with a tunnel through
// it, downhill to a punchbowl), Two Tiers (a ramp up to a top shelf), Lantern Bowl (everything rolls to the middle).
// Ball physics: golfball.js (shared with the Putting Green booth). Headless (tests) builds the physics and logic only.
// Cheap: each hole is one merged mesh (rails, green, props), plus one mesh for the turning fan, the ball, the putter,
// the tee glow and one shared sign texture for all nine scorecards.
import { THREE, V3, Q, HEADLESS, clamp, makeCanvas, FONT, rrect, hex } from '../core/util.js';
import { Kit } from '../core/kit.js';
import { Green, Ball, BALL_R, CUP_R, SMASH, planPutt, headTouch, surfaceGeometry, clubQuat, inPoly } from './golfball.js';
import { ballMaterial } from './skins.js';

// The putter looks (the kit table at spawn shows them and sets player.look.putter).
export const PUTTERS = [
  { id: 'putter-chrome', name: 'Classic Chrome', head: 0xc9d0d6, shaft: 0xdfe3e7, grip: 0x2b2b2e },
  { id: 'putter-wood', name: 'Wooden', head: 0x9a6a3e, shaft: 0xc8a070, grip: 0x5a3a22 },
  { id: 'putter-gold', name: 'Gold', head: 0xf2c14e, shaft: 0xe8d08a, grip: 0x3b2a1a },
  { id: 'putter-glow', name: 'Glow', head: 0x8ff0e0, shaft: 0xbff4ff, grip: 0x2a3a5a, glow: true },
];

// ---- where the course is (world): a lawn round the +X axis
export const COURSE = { x0: 36.4, x1: 49.6, z0: -16.4, z1: 16.4 };
const NEAR_X = 37.3, FAR_X = 48.7;            // the two paths that join the tees
// true for a point on the course's lawn (pad grows it): for anything that should keep off the course (props, trees)
export function onCourse(x, z, pad = 0) { return x > COURSE.x0 - pad && x < COURSE.x1 + pad && z > COURSE.z0 - pad && z < COURSE.z1 + pad; }

const L0 = 0.8;                               // putter mesh length (scaled to the player)
const HN = 0.018, HU = 0.055, HS = 0.016;     // head half sizes (face to face, toe to heel, sole to top)
const RAIL_T = 0.06, RAIL_UP = 0.07;          // bumper thickness and height above the green
const GRAB_R = 0.22;

const rect = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const chamfer = (x0, x1, z0, z1, c) => [[x0, z0], [x1, z0], [x1, z1 + c], [x1 - c, z1], [x0 + c, z1], [x0, z1 + c]];
const ring = (cx, cz, r, n, a0 = 0, a1 = Math.PI * 2) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.sin(a) * r, cz + Math.cos(a) * r]; });

// The holes, each in its own frame: tee at (0, 0), playing toward -z, x to the right. Heights in metres (gentle).
const HOLES = [
  { name: 'Welcome Lane', par: 2, area: chamfer(-0.55, 0.55, 0.6, -7.0, 0.25), cup: [0.18, -6.3],
    terms: [{ plane: [0.012, 0], at: [-0.55, 0] }], deco: 'gate' },
  { name: 'Lantern Arch', par: 2, area: chamfer(-0.62, 0.62, 0.6, -7.4, 0.3), cup: [0, -6.6],
    terms: [{ plane: [0, -0.004], at: [0, 0.6] }], posts: [-0.31, 0, 0.31].map(x => ({ x, z: -3.8, r: 0.055 })), deco: 'arch' },
  { name: 'Dogleg Bank', par: 3, cup: [-0.8, -7.9],
    area: [[-0.45, 0.6], [0.45, 0.6], [0.45, -4.7], [0.05, -5.1], [-0.35, -5.1], [-0.35, -8.6], [-1.25, -8.6], [-1.25, -4.6], [-0.85, -4.2], [-0.45, -4.2]],
    terms: [{ bump: [-0.4, -4.65], r: 0.7, h: 0.03 }, { plane: [0, -0.004], at: [0, 0.6] }] },
  { name: 'Paper Fan', par: 3, area: chamfer(-0.75, 0.75, 0.6, -8.0, 0.3), cup: [0.3, -7.2],
    terms: [{ plane: [-0.006, 0], at: [0.75, 0] }], movers: [{ x: 0, z: -4.0, r0: 0.07, r1: 0.67, n: 2, w: 0.9 }], posts: [{ x: 0, z: -4.0, r: 0.07 }], deco: 'fan' },
  { name: 'Tide Pool', par: 3, area: chamfer(-1.2, 1.2, 0.6, -8.5, 0.45), cup: [-0.35, -7.6],
    terms: [{ bump: [0, -4.2], r: 1.05, h: -0.035 }], water: [{ circle: [0, -4.2, 0.5] }],
    posts: [[-0.55, -3.7], [0.5, -4.75], [0.2, -3.62], [-0.35, -4.72]].map(([x, z]) => ({ x, z, r: 0.07 })), deco: 'pool' },
  { name: 'Little Bridge', par: 3, area: chamfer(-0.9, 0.9, 0.6, -8.6, 0.3), cup: [-0.35, -7.5],
    terms: [{ ridge: [-1.2, -4.1, 1.2, -4.1], w: 0.55, h: -0.035 }, { deck: [0.2, 0.23, -3.45, -4.75], h: 0.065 }],
    water: [{ rect: [0, -4.1, 1.8, 1.0] }], dry: [{ rect: [0.2, -4.1, 0.46, 1.4] }],
    walls: [{ pts: [[-0.03, -3.45], [-0.03, -4.75]] }, { pts: [[0.43, -3.45], [0.43, -4.75]] }], deco: 'bridge' },
  { name: 'Dune Tunnel', par: 3, area: chamfer(-1.0, 1.0, 0.6, -8.8, 0.35), cup: [0.1, -7.7],
    terms: [{ step: [-3.3, -5.6], h: -0.05 }, { bump: [0.1, -7.7], r: 0.5, h: -0.02 }],
    walls: [{ pts: [[-1.0, -3.5], [0.2, -3.5], [0.2, -5.3], [-1.0, -5.3]], hidden: true }, { pts: [[1.0, -3.5], [0.5, -3.5], [0.5, -5.3], [1.0, -5.3]], hidden: true }],
    tunnel: { x: 0.35, w: 0.3, z0: -3.5, z1: -5.3 }, deco: 'dune' },
  { name: 'Two Tiers', par: 3, area: chamfer(-0.85, 0.85, 0.6, -8.8, 0.3), cup: [-0.42, -7.8],
    terms: [{ step: [-3.8, -4.7], h: 0.09 }, { plane: [0.006, 0], at: [-0.85, 0] }] },
  { name: 'Lantern Bowl', par: 2, cup: [0, -6.6],
    area: [[-0.6, 0.6], [0.6, 0.6], ...ring(0, -6.6, 1.2, 16, Math.PI / 6, Math.PI * 11 / 6)],
    terms: [{ bump: [0, -6.6], r: 1.25, h: -0.055 }, { bump: [0.18, -2.6], r: 0.45, h: 0.035 }], deco: 'bowl' },
];
const PITCH = 3.5;
const holeSpot = i => { const out = i % 2 === 0; return { x: out ? 38.6 : 47.4, z: -14 + PITCH * i, yaw: out ? -Math.PI / 2 : Math.PI / 2 }; };
const nameStroke = d => d <= -3 ? 'Albatross!' : d === -2 ? 'Eagle!' : d === -1 ? 'Birdie!' : d === 0 ? 'Par' : d === 1 ? 'Bogey' : d === 2 ? 'Double bogey' : `+${d}`;

// height terms the shared Green doesn't know: a bridge deck that replaces the height over its strip
class CourseGreen extends Green {
  h(x, z) {
    for (const t of this.terms) if (t.deck) {
      const [cx, hw, z0, z1] = t.deck;
      if (Math.abs(x - cx) < hw && (z - z0) * (z - z1) < 0) return t.h * Math.sin(Math.PI * (z - z0) / (z1 - z0));
    }
    return super.h(x, z);
  }
}

export default function build(fair) {
  const g = fair.game, p = fair.pal, owner = { minigolf: true };
  const course = new Course(fair, owner);
  fair.minigolf = course;
  return course;
}

class Course {
  constructor(fair, owner) {
    this.fair = fair; this.game = fair.game; this.owner = owner; this.pal = fair.pal;
    this.t = 0; this.acc = 0; this.phase = 'ready'; this.events = [];
    this.players = new Map();
    this.holes = HOLES.map((def, i) => this._hole(def, i));
    this._lawn();
    this._putter();
    this._ball();
    this._signs();
    this.cur = null;   // the active player's record
    this.headless = HEADLESS;
  }

  // ------------------------------------------------------------------ building
  _hole(def, i) {
    const s = holeSpot(i), grp = new THREE.Group();
    grp.position.set(s.x, 0, s.z); grp.rotation.y = s.yaw;
    this.fair.root.add(grp); grp.updateMatrixWorld(true);
    const walls = (def.walls || []).map(w => w.pts);
    const green = new CourseGreen({ base: 0.05, terms: def.terms || [], area: def.area, walls, posts: def.posts || [], movers: def.movers || [], cups: [{ x: def.cup[0], z: def.cup[1] }], water: def.water || [], dry: def.dry || [], bounce: 0.62 });
    // lift the shaping so its lowest point sits 3 cm above the ground
    let lo = Infinity;
    for (let x = -1.3; x <= 1.3; x += 0.05) for (let z = 0.6; z >= -9; z -= 0.05) if (inPoly(def.area, x, z)) lo = Math.min(lo, green.h(x, z));
    green.base = 0.03 - Math.min(0, lo);
    const H = { def, i, grp, green, par: def.par, inv: grp.matrixWorld.clone().invert(), q: grp.getWorldQuaternion(new Q()) };
    H.qi = H.q.clone().invert();
    H.toWorld = (x, y, z) => new V3(x, y, z).applyMatrix4(grp.matrixWorld);
    H.toLocal = v => v.clone().applyMatrix4(H.inv);
    const k = new Kit(this.game, grp, this.owner);
    // solid things you can't walk through: the dune, the fan's post, the arch posts
    if (def.deco === 'dune') k.colBox(2.6, 0.9, 2.0, [0, 0.45, -4.4], null, 'ground');
    if (def.deco === 'fan') k.colCyl(0.08, 1.4, [0, 0.7, -4.0], null, 'wood');
    if (def.deco === 'arch') for (const ps of def.posts) k.colCyl(0.06, 1.6, [ps.x, 0.8, ps.z], null, 'wood');
    if (!HEADLESS) this._dress(H, k);
    return H;
  }

  // the green, its bumpers, the cup, the tee and the hole's own pieces: one merged mesh
  _dress(H, k) {
    const { def, green } = H, p = this.pal, night = this.fair.theme.isNight;
    const g1 = new THREE.Color(p.green).lerp(new THREE.Color(0x3f9a52), 0.45), g2 = g1.clone().multiplyScalar(0.92);
    const water = new THREE.Color(this.fair.theme.water || 0x4f9fc4).lerp(new THREE.Color(0x8fd8e8), 0.35);
    k.parts.push(surfaceGeometry(green, def.area, { cell: 0.16, color: (x, z) => green.wet(x, z) ? water.getHex() : (Math.floor((0.6 - z) / 0.75) % 2 ? g2 : g1).getHex() }));
    // a skirt under the green's edge (so it reads as a raised carpet) and the bumpers round it
    const A = def.area, n = A.length;
    for (let j = 0; j < n; j++) {
      const a = A[j], b = A[(j + 1) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 1e-3) continue;
      const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      let nx = -dz, nz = dx; if (inPoly(A, mx + nx * 0.02, mz + nz * 0.02)) { nx = -nx; nz = -nz; }   // outward
      const top = Math.max(green.y(a[0], a[1]), green.y(b[0], b[1]), green.y(mx, mz)) + RAIL_UP, yaw = Math.atan2(dx, dz);
      k.box(RAIL_T, top, len + RAIL_T, [mx + nx * RAIL_T / 2, top / 2, mz + nz * RAIL_T / 2], p.wood, { rot: [0, yaw, 0], shade: 0.12 });
      k.box(RAIL_T + 0.02, 0.014, len + RAIL_T + 0.01, [mx + nx * RAIL_T / 2, top + 0.007, mz + nz * RAIL_T / 2], p.trim, { rot: [0, yaw, 0], ground: false });
    }
    for (const w of def.walls || []) if (!w.hidden) for (let j = 0; j < w.pts.length - 1; j++) {
      const a = w.pts[j], b = w.pts[j + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      const top = Math.max(green.y(a[0], a[1]), green.y(mx, mz), green.y(b[0], b[1])) + 0.06;
      k.box(0.035, top, len + 0.03, [mx, top / 2, mz], p.wood, { rot: [0, Math.atan2(b[0] - a[0], b[1] - a[1]), 0], shade: 0.1 });
    }
    // the cup: a dark hole with a white liner, and a numbered pennant on a post behind it, outside the green
    const [cx, cz] = def.cup, cy = green.y(cx, cz);
    k.cyl(CUP_R, CUP_R, 0.004, [cx, cy + 0.0015, cz], 0x1d2420, { seg: 20, ground: false });
    k.torus(CUP_R + 0.004, 0.004, [cx, cy + 0.002, cz], p.white, { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 4, ground: false });
    let fz = -9.2; for (const [, z] of def.area) fz = Math.min(fz, z - 0.35);
    k.cyl(0.015, 0.015, 1.1, [0, 0.55, fz], p.post, { seg: 6 });
    k.box(0.004, 0.2, 0.3, [0, 0.98, fz + 0.15], [p.red, p.blue, p.yellow, p.teal, p.pink, p.purple, p.accent, p.green, p.gold][H.i] ?? p.red, { ground: false });
    // the tee: a dark rubber mat with a cream spot
    const ty = green.y(0, 0);
    k.box(0.36, 0.006, 0.36, [0, ty + 0.001, 0], 0x2f4a36, { ground: false, shade: 0 });
    k.cyl(0.035, 0.035, 0.004, [0, ty + 0.005, 0], p.cream, { seg: 14, ground: false });
    // the scorecard sign's board and posts, beside the tee (the card itself is one shared texture)
    const sx = -1.05 - (Math.max(...def.area.map(a => Math.abs(a[0]))) - 0.6) * 0.6;
    H.sign = { x: sx, z: 0.95 };
    for (const s of [-1, 1]) k.cyl(0.02, 0.02, 1.0, [sx + s * 0.28, 0.5, 0.95], p.post, { seg: 6 });
    k.box(0.66, 0.36, 0.03, [sx, 1.05, 0.935], p.trim);
    // the hole's own pieces
    const lamp = (x, z, h = 1.6) => { k.cyl(0.025, 0.03, h, [x, h / 2, z], p.post, { seg: 6 }); k.cyl(0.07, 0.08, 0.16, [x, h + 0.05, z], night ? (this.fair.theme.light.lanterns || p.bulb) : p.bulb, { glow: true, seg: 8 }); k.cone(0.1, 0.1, [x, h + 0.18, z], p.cloth1, { seg: 8 }); };
    const d = def.deco;
    if (d === 'gate') { for (const s of [-1, 1]) lamp(s * 0.85, -0.6, 1.9); k.box(1.9, 0.08, 0.08, [0, 2.0, -0.6], p.trim); }
    if (d === 'arch') {
      for (const ps of def.posts) { k.cyl(ps.r, ps.r, 1.5, [ps.x, 0.75, ps.z], p.post, { seg: 10 }); k.sphere(0.07, [ps.x, 1.55, ps.z], p.gold, { seg: 8 }); }
      for (const s of [-1, 1]) { k.cyl(0.055, 0.055, 1.5, [s * 0.72, 0.75, -3.8], p.post, { seg: 10 }); }
      for (let j = 0; j < 4; j++) { const x0 = -0.72 + j * 0.36 + (j ? 0 : 0); k.torus(0.18, 0.02, [x0 + 0.18, 1.5, -3.8], p.trim, { arc: Math.PI, seg: 12, tseg: 4 }); k.cyl(0.05, 0.05, 0.1, [x0 + 0.18, 1.48, -3.8], [p.cloth1, p.bulb, p.accent, p.bulb2][j], { glow: true, seg: 8 }); }
    }
    if (d === 'fan') { k.cyl(0.08, 0.1, 0.2, [0, green.y(0, -4) + 0.1, -4.0], p.trim, { seg: 12 }); lamp(-1.05, -4.0); lamp(1.05, -4.0); }
    if (d === 'pool') {
      for (const ps of def.posts) k.sphere(ps.r * 1.15, [ps.x, green.y(ps.x, ps.z) + 0.02, ps.z], p.stone || 0x8a8580, { seg: 7, scale: [1, 0.7, 1] });
      for (let j = 0; j < 5; j++) { const a = j * 1.3; k.sphere(0.035, [Math.sin(a) * 0.3, green.y(0, -4.2) + 0.004, -4.2 + Math.cos(a) * 0.25], [p.pink, p.yellow, p.white][j % 3], { seg: 6, scale: [1, 0.3, 1] }); }   // lily blossoms
    }
    if (d === 'bridge') {
      const [bx, hw, z0, z1] = def.terms.find(t => t.deck).deck, nP = 10;
      for (let j = 0; j < nP; j++) { const z = z0 + (z1 - z0) * (j + 0.5) / nP; k.box(hw * 2 + 0.08, 0.02, Math.abs(z1 - z0) / nP * 0.9, [bx, green.y(bx, z) - 0.006, z], p.wood, { ground: false, shade: 0.05 }); }
      for (const s of [-1, 1]) for (let j = 0; j <= 4; j++) { const z = z0 + (z1 - z0) * j / 4; k.cyl(0.015, 0.015, 0.28, [bx + s * (hw + 0.025), green.y(bx, z) + 0.14, z], p.trim, { seg: 6 }); }
      lamp(-1.1, -4.1); lamp(1.1, -4.1);
    }
    if (d === 'dune') {
      const sand = p.sand || 0xf0d9a8, T = def.tunnel;
      k.sphere(1, [0, 0.0, -4.4], sand, { seg: 20, scale: [1.35, 0.85, 1.15] });
      for (const z of [T.z0 + 0.02, T.z1 - 0.02]) {
        k.cyl(T.w / 2 + 0.02, T.w / 2 + 0.02, 0.02, [T.x, green.y(T.x, z), z], 0x2a2420, { rot: [Math.PI / 2, 0, 0], seg: 16, ground: false });
        k.torus(T.w / 2 + 0.04, 0.035, [T.x, green.y(T.x, z), z + (z > -4.4 ? 0.02 : -0.02)], p.stone || 0x8a8580, { arc: Math.PI, seg: 12, tseg: 5 });
      }
      for (let j = 0; j < 5; j++) k.cone(0.03, 0.25, [-0.9 + j * 0.4, 0.75 + Math.sin(j) * 0.08, -4.4 + (j % 2) * 0.2], 0x7aa060, { seg: 5 });   // dune grass
    }
    if (d === 'bowl') { for (let j = 0; j < 6; j++) { const a = j / 6 * Math.PI * 2; lamp(Math.sin(a) * 1.55, -6.6 + Math.cos(a) * 1.55, 1.2); } }
    k.commit();
  }

  // the lawn under the course, the two paths, flower beds, lamps, the start arch with the putter rack
  _lawn() {
    if (HEADLESS) { this.rackPos = new V3(NEAR_X - 0.2, 0, -15.3); return; }
    const k = new Kit(this.game, this.fair.root, this.owner), p = this.pal, C = COURSE;
    const lawn = new THREE.Shape(); const r = 2.5;
    lawn.moveTo(C.x0 + r, C.z0); lawn.lineTo(C.x1 - r, C.z0); lawn.quadraticCurveTo(C.x1, C.z0, C.x1, C.z0 + r); lawn.lineTo(C.x1, C.z1 - r); lawn.quadraticCurveTo(C.x1, C.z1, C.x1 - r, C.z1);
    lawn.lineTo(C.x0 + r, C.z1); lawn.quadraticCurveTo(C.x0, C.z1, C.x0, C.z1 - r); lawn.lineTo(C.x0, C.z0 + r); lawn.quadraticCurveTo(C.x0, C.z0, C.x0 + r, C.z0);
    const lg = new THREE.ShapeGeometry(lawn, 6).rotateX(-Math.PI / 2); lg.translate(0, 0.011, 0);   // (the lawn is symmetric in z, so the flip doesn't move it)
    k.add(lg, [0, 0, 0], this.fair.theme.isNight ? 0x4f7a52 : 0x86c07a, { ground: false, shade: 0 });
    for (const x of [NEAR_X, FAR_X]) k.box(1.1, 0.01, C.z1 - C.z0 - 1.6, [x, 0.016, 0], 0xe2cfa6, { ground: false, shade: 0 });
    k.box(NEAR_X - 34.5, 0.01, 1.4, [(34.5 + NEAR_X) / 2, 0.016, 0], 0xe2cfa6, { ground: false, shade: 0 });   // the way in from the fair
    for (let i = 0; i < 9; i++) for (const x of [NEAR_X - 0.75, FAR_X + 0.75]) { const z = -14 + i * PITCH + PITCH / 2; if (z > 14.5) continue; for (let j = 0; j < 4; j++) k.sphere(0.07, [x + (j % 2 ? 0.08 : -0.08), 0.08, z - 0.3 + j * 0.2], [p.pink, p.yellow, p.white, p.purple][(i + j) % 4], { seg: 6 }); }
    for (const z of [-16, -8.75, 0, 8.75, 16]) for (const x of [NEAR_X - 0.9, FAR_X + 0.9]) { k.cyl(0.04, 0.05, 2.4, [x, 1.2, z], p.post, { seg: 8 }); k.cyl(0.1, 0.12, 0.26, [x, 2.4, z], this.fair.theme.light.lanterns || p.bulb, { glow: true, seg: 8 }); k.cone(0.15, 0.14, [x, 2.6, z], p.cloth1, { seg: 8 }); }
    // the start: an arch over the near path at the first tee, the putter rack under it
    const ax = NEAR_X, az = -15.6;
    for (const s of [-1, 1]) k.cyl(0.07, 0.09, 2.8, [ax + s * 0.8, 1.4, az], p.post, { seg: 10, collide: true });
    k.box(1.9, 0.5, 0.08, [ax, 2.75, az], p.trim);
    k.box(1.7, 0.36, 0.09, [ax, 2.75, az], p.cream);
    for (let j = 0; j < 9; j++) k.sphere(0.035, [ax - 0.8 + j * 0.2, 3.05, az], j % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    this.rackPos = new V3(ax - 0.2, 0, az + 0.45);
    const rp = this.rackPos;
    k.box(0.5, 0.04, 0.25, [rp.x, 0.02, rp.z], p.trim);
    k.cyl(0.025, 0.03, 1.05, [rp.x, 0.52, rp.z], p.post, { seg: 8 });
    k.box(0.05, 0.03, 0.18, [rp.x, 1.04, rp.z], p.wood);
    k.commit();
    // the name on the arch
    const c = makeCanvas(512, 108);
    if (c) {
      const x = c.getContext('2d'); x.fillStyle = hex(p.cream); x.fillRect(0, 0, 512, 108); x.fillStyle = hex(p.dark); x.font = `700 64px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('Lantern Links', 256, 58);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.35), new THREE.MeshBasicMaterial({ map: t })); m.position.set(ax, 2.75, az + s * 0.05); m.rotation.y = s > 0 ? 0 : Math.PI; this.fair.root.add(m); }
    }
  }

  // the putter (one mesh you see, wherever it is) and the tee glow
  _putter() {
    this.putter = { state: 'rack', hand: null, pos: new V3(), quat: new Q(), len: 0.78, look: null };
    this.putter.pos.copy(this.rackPos).setY(1.03); this.putter.quat.copy(this._downQ(new V3(1, 0, 0)));
    if (HEADLESS) return;
    const grp = new THREE.Group();
    this.pMats = { head: new THREE.MeshPhongMaterial({ shininess: 90 }), shaft: new THREE.MeshPhongMaterial({ shininess: 80 }), grip: new THREE.MeshLambertMaterial() };
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.26, 10).rotateX(Math.PI / 2).translate(0, 0, -0.08), this.pMats.grip);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, L0 - 0.2, 8).rotateX(Math.PI / 2).translate(0, 0, -0.2 - (L0 - 0.2) / 2 + 0.01), this.pMats.shaft);
    const head = new THREE.Mesh(new THREE.BoxGeometry(2 * HN, 2 * HU, 2 * HS).translate(0, 0, -L0), this.pMats.head);
    grp.add(grip, shaft, head);
    this.fair.root.add(grp);
    this.putterMesh = grp;
    const glow = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.26, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.pal.bulb, transparent: true, opacity: 0.8, fog: false }));
    this.fair.root.add(glow); this.teeGlow = glow;
  }
  _look(pl) {
    const id = pl?.look?.putter, c = PUTTERS.find(x => x.id === id) || PUTTERS[0];
    if (this.putter.look === c.id || !this.pMats) { this.putter.look = c.id; return; }
    this.putter.look = c.id;
    this.pMats.head.color.set(c.head); this.pMats.head.emissive.set(c.glow ? c.head : 0x000000); this.pMats.head.emissiveIntensity = c.glow ? 0.6 : 0;
    this.pMats.shaft.color.set(c.shaft); this.pMats.shaft.emissive.set(c.glow ? c.shaft : 0x000000); this.pMats.shaft.emissiveIntensity = c.glow ? 0.4 : 0;
    this.pMats.grip.color.set(c.grip);
  }
  _ball() {
    if (HEADLESS) return;
    this.ballMat0 = this.game.material(this.pal.ball || 0xffffff, 'gloss');
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 16, 12), this.ballMat0);
    this.fair.root.add(this.ballMesh);
    const fan = this.holes.find(H => H.def.deco === 'fan');
    if (fan) {
      const m = fan.def.movers[0], k = new Kit(this.game, new THREE.Group(), null), p = this.pal, y = fan.green.y(m.x, m.z);
      for (const s of [-1, 1]) {
        // a folding paper fan standing on its edge: ribs and a pleated paper sail, wider at the tip
        k.box(0.012, 0.03, m.r1 - m.r0, [0, y + 0.03, s * (m.r0 + m.r1) / 2], p.wood);
        for (let j = 0; j < 7; j++) { const z = s * (m.r0 + (m.r1 - m.r0) * (j + 0.5) / 7), hgt = 0.16 + 0.4 * (j + 0.5) / 7; k.box(0.008, hgt, (m.r1 - m.r0) / 7 * 1.02, [j % 2 ? 0.004 : -0.004, y + 0.04 + hgt / 2, z], j % 2 ? p.cloth1 : p.cloth2, { ground: false }); }
      }
      k.cyl(0.03, 0.03, 0.62, [0, y + 0.31, 0], p.gold, { seg: 8 });
      const [mesh] = k.commit();
      mesh.matrixAutoUpdate = true;
      const holder = new THREE.Group(); fan.grp.add(holder); holder.position.set(m.x, 0, m.z); holder.add(mesh);
      this.fan = { holder, m };
    }
  }

  // one canvas for all nine scorecards: a tile per hole
  _signs() {
    if (HEADLESS) return;
    const c = makeCanvas(512, 256 * 9); if (!c) return;
    this.signCanvas = c; this.signTex = new THREE.CanvasTexture(c); this.signTex.colorSpace = THREE.SRGBColorSpace; this.signTex.anisotropy = 4;
    const geos = [];
    for (const H of this.holes) {
      const gq = new THREE.PlaneGeometry(0.6, 0.3), uv = gq.attributes.uv;
      for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j), 1 - (H.i + 1 - uv.getY(j)) / 9);
      gq.translate(H.sign.x, 1.05, 0.955);
      gq.applyMatrix4(H.grp.matrixWorld);
      geos.push(gq);
    }
    import('../../lib/addons/BufferGeometryUtils.js').then(({ mergeGeometries }) => { const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ map: this.signTex })); this.fair.root.add(m); });
    for (const H of this.holes) this._drawSign(H);
  }
  _drawSign(H) {
    const c = this.signCanvas; if (!c) return;
    const x = c.getContext('2d'), y0 = H.i * 256, p = this.pal, rec = this.cur, pl = this.player;
    x.fillStyle = hex(p.cream); x.fillRect(0, y0, 512, 256);
    x.lineWidth = 10; x.strokeStyle = hex(p.trim); rrect(x, 6, y0 + 6, 500, 244, 28); x.stroke();
    x.fillStyle = hex(p.dark); x.textBaseline = 'middle';
    x.textAlign = 'left'; x.font = `700 64px ${FONT}`; x.fillText(String(H.i + 1), 28, y0 + 62);
    x.font = `600 38px ${FONT}`; x.fillText(H.def.name, 96, y0 + 52);
    x.font = `500 30px ${FONT}`; x.fillText(`Par ${H.par}`, 98, y0 + 94);
    const best = pl?.stats?.golf?.best?.[H.i];
    if (best) { x.textAlign = 'right'; x.fillText(`best ${best}`, 488, y0 + 94); }
    x.textAlign = 'left'; x.font = `600 36px ${FONT}`;
    let line = '';
    if (rec) {
      if (rec.done[H.i]) line = `${pl?.name || 'You'}: ${rec.strokes[H.i]}  (${nameStroke(rec.strokes[H.i] - H.par)})`;
      else if (rec.hole === H.i) line = `${pl?.name || 'You'}: ${rec.strokes[H.i] ? rec.strokes[H.i] + ' so far' : 'your turn'}`;
      else line = '';
      if (H.i === 8 && rec.lastRound) line = `Round: ${rec.lastRound.total} (par ${rec.lastRound.par})`;
    }
    x.fillText(line, 28, y0 + 170);
    if (rec && !this.headless) { const tot = rec.strokes.reduce((a, b) => a + b, 0), par = HOLES.slice(0, rec.done.filter(Boolean).length).reduce((a, h) => a + h.par, 0); if (tot) { x.font = `500 28px ${FONT}`; x.fillText(`Card: ${tot} after ${rec.done.filter(Boolean).length} holes (par ${par})`, 28, y0 + 218); } }
    this.signTex.needsUpdate = true;
  }

  // ------------------------------------------------------------------ players
  get player() { return this.game.activePlayer || (this._solo ||= { id: 'solo', name: 'You', look: {}, stats: {} }); }
  _record(pl) {
    let r = this.players.get(pl.id);
    if (!r) { r = { hole: 0, strokes: Array(9).fill(0), done: Array(9).fill(false), ball: null, last: null, lastRound: null }; this.players.set(pl.id, r); }
    return r;
  }
  _switch(pl) {
    if (this.cur && this.ballObj) this.cur.ball = { x: this.ballObj.x, z: this.ballObj.z };
    this.cur = this._record(pl); this.curId = pl.id;
    const H = this.holes[this.cur.hole];
    this.ballObj = new Ball(H.green);
    if (this.cur.ball) this.ballObj.place(this.cur.ball.x, this.cur.ball.z); else this.ballObj.place(0, 0);
    this.phase = 'ready';
    if (this.ballMesh) this.ballMesh.material = ballMaterial(pl.look?.ball) || this.ballMat0;
    this._look(pl);
    for (const h of this.holes) this._drawSign(h);
  }
  get hole() { return this.holes[this.cur?.hole ?? 0]; }

  // ------------------------------------------------------------------ per frame
  update(dt, head) {
    dt = Math.min(dt, 0.1);
    const pl = this.player;
    if (!this.cur || this.curId !== pl.id) this._switch(pl);
    if (this.player.look?.putter !== this.putter.look) this._look(this.player);
    this._hands(dt, head);
    for (let i = (this.timers || []).length - 1; i >= 0; i--) { const tm = this.timers[i]; tm.t -= dt; if (tm.t <= 0) { this.timers.splice(i, 1); tm.fn(); } }
    // the ball (and the fan) at 120 Hz
    this.acc += dt;
    const H = this.hole, b = this.ballObj, step = 1 / 120;
    while (this.acc >= step) {
      this.acc -= step; this.t += step;
      if (this.phase === 'rolling' || b.state === 'rest') for (const e of b.step(step, this.t)) this._event(e);
      if (this.phase === 'ready' && b.state === 'roll') { this.phase = 'rolling'; this.rollT = 0; }   // the fan nudged a resting ball
      if (this.phase === 'rolling') {
        this.rollT += step;
        if (this.rollT > 25 && b.state === 'roll') { b.vx = b.vz = 0; b.state = 'rest'; }
        if (b.state !== 'roll') this._stopped();
      }
    }
    if (!HEADLESS) this._draw(dt, head);
  }

  _downQ(face, out = new Q()) { return clubQuat(face, new V3(0, -1, 0), out); }
  _eye(head) { const rig = this.game.rig; const e = head ? head.y - ((rig?.group?.position.y ?? 0) - (rig?.boost ?? 0)) : 1.6; return clamp(Number.isFinite(e) ? e : 1.6, 1.0, 2.1); }
  _hands(dt, head) {
    const P = this.putter, hands = this.game.input.hands;
    if (P.state === 'held') {
      const h = P.hand;
      if (!h.connected || h.up('grip') || h.grip < 0.2) {   // let go: it hangs at your hip
        P.state = 'hip'; P.hand = null; this.prevHead = null;
        this.game.audio?.play('pick', { pos: P.pos, strength: 0.3 });
      } else {
        P.pos.copy(h.pos); P.quat.copy(h.quat);
        this._swing(dt);
        return;
      }
    }
    // at the hip while you're on the course; back to its rack if you walk away
    if (P.state === 'hip' && head) {
      if (!onCourse(head.x, head.z, 6)) P.state = 'rack';
      else {
        const yaw = this.game.rig?.headYaw?.() ?? 0, side = new V3(Math.cos(yaw), 0, -Math.sin(yaw));
        const ground = (this.game.rig?.group?.position.y ?? 0) - (this.game.rig?.boost ?? 0);
        P.pos.set(head.x, ground + Math.min(1.0, P.len + 0.12), head.z).addScaledVector(side, 0.26);
        this._downQ(new V3(-Math.sin(yaw), 0, -Math.cos(yaw)), P.quat);
      }
    }
    if (P.state === 'rack') { P.pos.copy(this.rackPos).setY(1.03); this._downQ(new V3(1, 0, 0), P.quat); }
    P.len = clamp(0.5 * this._eye(head) - 0.02, 0.5, 0.95);
    // squeeze the grip with a hand at the putter's grip: it's yours
    for (const h of hands) {
      if (!h.connected || h.held || !h.down('grip')) continue;
      if (h.holdPoint().distanceTo(P.pos) > GRAB_R && h.pos.distanceTo(P.pos) > GRAB_R) continue;
      P.state = 'held'; P.hand = h; this.prevHead = null;
      h.pulse(0.3, 30); this.game.audio?.play('pick', { pos: P.pos });
      if (this.hole && this.cur && !this.cur.started) { this.cur.started = true; this.game.fx?.say?.(`Hole ${this.cur.hole + 1}: ${this.hole.def.name}. Par ${this.hole.par}.`, this.hole.toWorld(0, 1.5, -1)); }
      break;
    }
  }
  // the putter head against your ball (in the hole's own frame)
  _swing(dt) {
    const P = this.putter, H = this.hole, b = this.ballObj;
    const q = H.qi.clone().multiply(P.quat), pos = H.toLocal(P.pos);
    const hp = { h: new V3(0, 0, -P.len).applyQuaternion(q).add(pos), n: new V3(1, 0, 0).applyQuaternion(q), u: new V3(0, 1, 0).applyQuaternion(q), s: new V3(0, 0, 1).applyQuaternion(q) };
    if (this.prevHead && this.phase === 'ready' && b.state === 'rest') {
      const hit = headTouch(b.pos(), BALL_R, this.prevHead, hp.h, hp.n, hp.u, hp.s, HN, HU, HS * P.len / L0);
      if (hit) this._strike(hp, hp.h.clone().sub(this.prevHead).divideScalar(Math.max(dt, 1e-3)), hit);
    }
    this.prevHead = hp.h;
  }
  _strike(hp, vel, hit) {
    const side = Math.sign(hit.dn) || 1, n = hp.n.clone().multiplyScalar(side); n.y = 0;
    if (n.lengthSq() < 0.25) return;
    n.normalize();
    const vn = vel.x * n.x + vel.z * n.z;
    if (vn < 0.1 / SMASH) return;
    const path = new V3(vel.x, 0, vel.z).normalize();
    const dir = n.clone().multiplyScalar(0.85).addScaledVector(path, 0.15).normalize();
    const off = Math.max(0, Math.abs(hit.du) - 0.025), sp = Math.min(6, SMASH * vn * (1 - clamp(off * 6, 0, 0.4)));
    dir.applyAxisAngle(new V3(0, 1, 0), -Math.sign(hit.du) * off * 2);
    const b = this.ballObj, r = this.cur;
    r.last = { x: b.x, z: b.z };
    r.strokes[r.hole]++;
    b.hit(dir.x * sp, dir.z * sp);
    this.phase = 'rolling'; this.rollT = 0;
    this.events.push({ ev: 'stroke', hole: r.hole, n: r.strokes[r.hole], v: +sp.toFixed(2) });
    this.game.audio?.play('tick', { pos: this.hole.toWorld(b.x, b.y, b.z), strength: clamp(sp / 3, 0.25, 0.9) });
    this.putter.hand?.pulse(clamp(0.2 + sp / 6, 0.25, 0.7), 35);
    this._drawSign(this.hole);
  }
  _event(e) {
    const H = this.hole, b = this.ballObj, at = () => H.toWorld(b.x, b.y, b.z);
    if (e.ev === 'wall' || e.ev === 'post' || e.ev === 'blade') this.game.audio?.play('thunk', { pos: at(), strength: clamp(e.v / 2, 0.15, 0.6) });
    else if (e.ev === 'lip') this.game.audio?.play('tick', { pos: at(), strength: 0.5 });
    else if (e.ev === 'cup') this.game.audio?.play('drip', { pos: at(), strength: 0.8 });
    else if (e.ev === 'water') { this.game.audio?.play('splash', { pos: at() }); this.game.fx?.burst?.('splash', at(), null, 0.6); }
    if (e.ev === 'water' || e.ev === 'out') this.events.push({ ev: e.ev, hole: H.i });
    if (e.ev === 'blade' && this.phase === 'ready') { this.phase = 'rolling'; this.rollT = 0; }   // the fan nudged a resting ball
  }
  _stopped() {
    const H = this.hole, b = this.ballObj, r = this.cur, at = H.toWorld(b.x, b.y + 0.5, b.z);
    this.phase = 'wait';
    if (b.state === 'cup') return this._holed();
    if (b.state === 'water' || b.state === 'out') {
      r.strokes[r.hole]++;   // a penalty stroke; play again from where you hit it
      this.game.fx?.say?.(b.state === 'water' ? 'Splash! +1 stroke' : 'Out! +1 stroke', at);
      this._after(1.0, () => { b.place(r.last.x, r.last.z); this.phase = 'ready'; this._drawSign(H); this._capCheck(); });
      return;
    }
    this.phase = 'ready';
    this._capCheck();
  }
  // a hole stops at par + 3 (mini golf's pick-up rule), so nobody is stuck on one hole
  _capCheck() {
    const H = this.hole, r = this.cur;
    if (this.phase !== 'ready' || r.done[r.hole] || r.strokes[r.hole] < H.par + 3) return;
    r.strokes[r.hole] = H.par + 3;
    this.game.fx?.say?.('Pick it up: on to the next hole', H.toWorld(this.ballObj.x, 0.7, this.ballObj.z));
    this.phase = 'wait';
    this._finishHole(false);
  }
  _holed() {
    const H = this.hole, r = this.cur, n = r.strokes[r.hole], at = H.toWorld(H.def.cup[0], 0.8, H.def.cup[1]), pl = this.player;
    if (n === 1) { this.game.fx?.ace?.(at, pl); this.game.audio?.play('ace', { pos: at }); this.game.fx?.burst?.('confetti', at, this.pal.gold); }
    else { this.game.fx?.popup?.(nameStroke(n - H.par), at, pl); this.game.audio?.play('score', { pos: at, strength: 0.6 }); }
    for (const h of this.game.input.hands) h.pulse(n === 1 ? 0.8 : 0.4, n === 1 ? 160 : 60);
    this._finishHole(true);
  }
  _finishHole(holed) {
    const H = this.hole, r = this.cur, n = r.strokes[r.hole], pl = this.player;
    r.done[r.hole] = true;
    this.events.push({ ev: 'holed', hole: H.i, strokes: n, par: H.par, picked: !holed });
    const st = pl.stats || (pl.stats = {});
    const gs = st.golf || (st.golf = { best: Array(9).fill(0), bestRound: 0, rounds: 0, holesInOne: 0 });
    if (!gs.best[H.i] || n < gs.best[H.i]) gs.best[H.i] = n;
    if (holed && n === 1) gs.holesInOne = (gs.holesInOne || 0) + 1;
    this._drawSign(H);
    if (r.hole === 8) {
      const total = r.strokes.reduce((a, b) => a + b, 0), par = HOLES.reduce((a, h) => a + h.par, 0), aces = r.strokes.filter((s, i) => s === 1 && r.done[i]).length;
      gs.rounds = (gs.rounds || 0) + 1;
      const best = !gs.bestRound || total < gs.bestRound; if (best) gs.bestRound = total;
      const tickets = clamp(Math.round(12 + 2 * (par - total) + 3 * aces), 4, 30);
      r.lastRound = { total, par, best };
      this.events.push({ ev: 'round', total, par, tickets });
      const at = H.toWorld(H.def.cup[0], 1.4, H.def.cup[1]);
      this.game.fx?.say?.(`Round done: ${total} (par ${par})${best ? ' - your best!' : ''}`, at);
      this.game.awardTickets?.(pl, tickets, 'Mini golf', at);
      this.game.profiles?.save?.();
      this._after(2.0, () => { r.hole = 0; r.strokes = Array(9).fill(0); r.done = Array(9).fill(false); this._toHole(0); for (const h of this.holes) this._drawSign(h); });
      return;
    }
    this.game.profiles?.save?.();
    this._after(1.4, () => this._toHole(r.hole + 1));
  }
  _toHole(i) {
    const r = this.cur; r.hole = i; r.ball = null;
    this.ballObj = new Ball(this.holes[i].green).place(0, 0);
    this.phase = 'ready'; this.prevHead = null;
    this._drawSign(this.holes[i]);
  }
  _after(sec, fn) { (this.timers ||= []).push({ t: sec, fn }); }

  // ------------------------------------------------------------------ drawing
  _draw(dt, head) {
    const H = this.hole, b = this.ballObj, P = this.putter;
    if (this.ballMesh) {
      const y = b.state === 'cup' ? b.y - 0.035 : b.state === 'water' ? b.y - 0.03 : b.y;
      this.ballMesh.position.copy(H.toWorld(b.x, y, b.z));
      const s = b.speed;
      if (s > 1e-4) { const ax = new V3(-b.vz, 0, b.vx).normalize().applyQuaternion(H.q); this.ballMesh.quaternion.premultiply(new Q().setFromAxisAngle(ax, -s * dt / BALL_R)); }
    }
    if (this.putterMesh) { this.putterMesh.position.copy(P.pos); this.putterMesh.quaternion.copy(P.quat); this.putterMesh.scale.set(1, 1, P.len / L0); }
    if (this.teeGlow) {
      const T = H.toWorld(0, H.green.y(0, 0) + 0.008, 0); this.teeGlow.position.copy(T);
      this.teeGlow.material.opacity = 0.45 + 0.35 * Math.sin(this.t * 2.2) ** 2;
      this.teeGlow.visible = this.phase === 'ready' && b.x === 0 && b.z === 0;
    }
    if (this.fan) { const m = this.fan.m; this.fan.holder.rotation.y = (m.phase || 0) + m.w * this.t; }
  }

  walkable(p) { return onCourse(p.x, p.z, 0.5); }
  dispose() { const P = this.putter; if (P.hand) P.hand = null; P.state = 'rack'; this.game.phys?.removeOwned?.(this.owner); }

  // ------------------------------------------------------------------ a scripted player (tests, demos)
  // Plans a putt on this hole with the same physics (reads all of the slope at skill 1), then strokes the putter
  // through the ball like the booth's helper. Resolves when the ball has come to rest (or dropped).
  async botPutt(d, skill = 0.8, rnd = Math.random, side = 'right') {
    const P = this.putter, H = this.hole, b = this.ballObj, gs = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    if (P.state !== 'held') {
      const h = d.hand(side);
      h.grip = 0; await d.wait(side, 0.05);
      await d.move(side, P.pos.clone().sub(h.holdOffset.clone().applyQuaternion(h.quat)), 0.3);
      await d.set(side, 'grip', 1); await d.wait(side, 0.1);
    }
    while (this.phase !== 'ready') await d.wait(side, 0.1);
    const cup = H.green.cups[0];
    const plan = planPutt(H.green, b.x, b.z, { x: cup.x, z: cup.z, cup }, { slopeK: 0.4 + 0.6 * skill, wide: true, t0: this.t + 1.5, water: 6, firm: 0.35 });
    const a = plan.heading + gs() * (0.004 + (1 - skill) * 0.04), sp = Math.max(0.15, plan.speed * (1 + gs() * (0.02 + (1 - skill) * 0.12)));
    const dir = new V3(Math.sin(a), 0, Math.cos(a)), vh = sp / SMASH;
    const contact = b.pos().addScaledVector(dir, -(BALL_R + HN + 0.001)); contact.y += 0.003;
    const dur = clamp(0.25 + vh * 0.25, 0.25, 0.6), back = vh * dur / 2, follow = 0.22;
    const q = H.q.clone().multiply(this._downQ(dir));
    const hand = v => H.toWorld(v.x, v.y + P.len, v.z);
    const start = contact.clone().addScaledVector(dir, -back);
    // wait so the stroke lands when the plan expected (the fan turns)
    const t0 = this.t;
    await d.move(side, hand(start.clone().add(new V3(0, 0.12, 0))), 0.45, q);
    await d.move(side, hand(start), 0.25, q);
    while (this.t < t0 + 1.5 - dur - 0.02) await d.wait(side, 1 / 72);
    const aa = Math.PI / 2 / dur, bb = Math.PI / 2 / follow;
    await d.custom(side, (h, t) => {
      let s;
      if (t <= dur) s = vh * (t / 2 - Math.sin(2 * aa * t) / (4 * aa));
      else { const u = Math.min(t - dur, follow); s = vh * (dur / 2 + u / 2 + Math.sin(2 * bb * u) / (4 * bb)); }
      h.pos.copy(hand(start.clone().addScaledVector(dir, s))); h.quat.copy(q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return t >= dur + follow;
    });
    await d.move(side, hand(contact.clone().add(new V3(0, 0.25, 0))), 0.3, q);
    let w = 0;
    while (this.phase !== 'ready' && w < 40) { await d.wait(side, 0.1); w += 0.1; }
  }
}

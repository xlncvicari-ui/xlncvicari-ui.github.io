// LONG BOW: a tall bow on a stand, four arrows beside it, and a round target far away across raked sand, set in a bank
// of sand under a little roof. Take the bow in one hand (grip). Bring your other hand to the string and squeeze: an
// arrow comes onto the string. Draw it all the way back, to your cheek. Once you're at full draw a soft ring of breath
// appears round the arrow and slowly shrinks while you hold still; let go (or, holding with the grip, press the index
// trigger) when it is calm.
// Real-life trick (Japanese archery): steadiness, not strength. A full draw held still until the shot is ready; the
// release is the end of a long calm breath, not a jerk. A shot let go before you settle creeps forward and drops low,
// and a hand that wanders or snaps sideways at the release throws the arrow.
// Here: the arrow flies exactly along the line from your string hand through the bow's grip, so wherever your hands
// are at the release is where it goes (a trembling hand = arrows all round the target). The breath ring shows how
// steady you are: at full draw it shrinks over about a second while your hands stay within about a millimetre of where
// they rest, and grows again when they wander (it measures how far each hand strays round its own resting spot over the
// last 0.4 s). Let go while it is wide and the shot creeps: up to 5% slower and 1.2 cm per metre lower. A string hand
// moving sideways at the release pushes the arrow that way. Less than a full draw: a slower arrow that drops more
// (full draw 55 cm past the brace: 36 m/s). Gravity is real; there is no drag. Nothing random anywhere.
// Points per arrow: white 24, teal 17, sand 11, dark 6. ACE: an arrow in the gold centre.
// Layouts: Sand Bank (one target 10 m away), Near and Far (a big target at 6.5 m and a far one at 12 m with the gold),
// High Mark (a smaller target raised on a post at 10.5 m).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { GROUP_HELD } from '../core/phys.js';
import { Booth } from './base.js';
import { velForSpeed } from '../core/throw.js';

// ------------------------------------------------------------------ Europa detail (round six)
// The zen ice-resort pieces this booth's scene is built from: a torii-like timber gate (stone feet, a tie beam, a
// curved top beam with upturned ends, a sagging straw rope with paper zigzags, paper lanterns, a plaque that glows
// when you score), raked sand, a cliff of ice in tinted strata with a snow cap, bamboo, stone lanterns, ice crystals,
// a steaming pool and mossy stones. All static (merged into the booth's one mesh) and none of it collides.
const zH = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
function zen(k, p) {
  const C = c => new THREE.Color(c), T = (c, i, a = 0.07) => C(c).multiplyScalar(1 - a + 2 * a * zH(i)).getHex();
  const stone = p.stone ?? p.metal, sand = p.sand ?? p.cream, snow = p.snow ?? p.white, ice = p.ice ?? p.glass;
  const timber = C(p.wood).multiplyScalar(0.7).getHex(), straw = C(sand).multiplyScalar(0.86).getHex();
  let n = 1;
  const Z = {
    T, stone, sand, snow, ice, timber,
    // the gate; returns the plaque's glowing face (one mesh: Z.glow() fades it, Z.flash() lights it)
    gate({ x = 1.1, z, h = 2.3, lamps = true, rope = true }) {
      for (const s of [-1, 1]) {
        k.cyl(0.05, 0.062, h, [s * x, h / 2, z], T(timber, n++), { seg: 12 });
        k.cyl(0.085, 0.1, 0.14, [s * x, 0.07, z], T(stone, n++), { seg: 12 });
        k.cyl(0.067, 0.067, 0.07, [s * x, 0.175, z], p.dark, { seg: 12 });
        k.cyl(0.058, 0.058, 0.025, [s * x, h - 0.5, z], p.dark, { seg: 12, ground: false });
        k.box(0.035, 0.05, 0.13, [s * (x + 0.11), h - 0.42, z], p.dark, { ground: false });
      }
      k.box(2 * x + 0.36, 0.07, 0.06, [0, h - 0.42, z], timber, { ground: false });
      k.box(0.06, 0.36, 0.05, [0, h - 0.2, z - 0.01], timber, { ground: false });
      k.box(0.25, 0.31, 0.03, [0, h - 0.2, z + 0.028], p.dark, { ground: false });
      k.box(2 * x + 0.44, 0.07, 0.11, [0, h + 0.02, z], T(timber, n++), { ground: false });
      k.box(2 * x + 0.16, 0.075, 0.15, [0, h + 0.1, z], p.dark, { ground: false });
      for (const s of [-1, 1]) {
        k.box(0.36, 0.075, 0.15, [s * (x + 0.24), h + 0.125, z], p.dark, { rot: [0, 0, s * 0.17], ground: false });
        k.box(0.04, 0.1, 0.16, [s * (x + 0.42), h + 0.165, z], p.cream, { rot: [0, 0, s * 0.17], ground: false });
      }
      if (rope) {
        const y0 = h - 0.56, N = 8, xa = -x + 0.07, xb = x - 0.07, sag = 0.08;
        const at = u => [xa + (xb - xa) * u, y0 - sag * 4 * u * (1 - u)];
        for (let i = 0; i < N; i++) {
          const [x0, ya] = at(i / N), [x1, yb] = at((i + 1) / N);
          k.cyl(0.02, 0.02, Math.hypot(x1 - x0, yb - ya) + 0.01, [(x0 + x1) / 2, (ya + yb) / 2, z + 0.01], straw, { rot: [0, 0, Math.PI / 2 + Math.atan2(yb - ya, x1 - x0)], seg: 7, ground: false });
        }
        for (const u of [0.22, 0.5, 0.78]) {
          const [sx, sy] = at(u);
          for (let j = 0; j < 3; j++) k.box(0.05, 0.06, 0.004, [sx + (j % 2 ? 0.018 : -0.006), sy - 0.06 - j * 0.055, z + 0.03], p.white, { ground: false });
        }
      }
      if (lamps) for (const s of [-1, 1]) {
        const lx = s * (x + 0.3), ly = h - 0.1;
        k.cyl(0.003, 0.003, 0.2, [lx, h + 0.03, z], p.dark, { seg: 4, ground: false });
        k.cyl(0.07, 0.07, 0.19, [lx, ly - 0.1, z], p.bulb2, { seg: 12, glow: true, ground: false });
        for (const dy of [0, -0.2]) k.cyl(0.052, 0.052, 0.022, [lx, ly + dy, z], p.dark, { seg: 12, ground: false });
        for (const dy of [-0.05, -0.1, -0.15]) k.torus(0.071, 0.003, [lx, ly + dy, z], C(p.bulb2).multiplyScalar(0.8).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 14, tseg: 3, ground: false });
        k.cone(0.012, 0.06, [lx, ly - 0.26, z], p.trim, { seg: 6, ground: false });
      }
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.25), new THREE.MeshBasicMaterial({ color: p.bulb2 }));
      m.position.set(0, h - 0.2, z + 0.045);
      k.root.add(m);
      Z.plaque = m; Z.lit = 0;
      Z.glow(0);
      return m;
    },
    glow(dt) {
      if (!Z.plaque) return;
      Z.lit = Math.max(0, Z.lit - dt * 0.8); if (!Z.lit) Z.gold = false;
      const base = C(p.bulb2).multiplyScalar(0.55);
      Z.plaque.material.color.copy(base).lerp(C(Z.gold ? p.gold : p.bulb2).multiplyScalar(1.1), Math.min(1, Z.lit));
    },
    flash(ace = false) { Z.lit = ace ? 2.5 : 1; if (ace) Z.gold = true; },
    // raked sand: a bed with long lines, or rings round a point
    rake(x0, x1, z0, z1, { y = 0.112, step = 0.13, rings = null } = {}) {
      k.box(x1 - x0, 0.02, z0 - z1, [(x0 + x1) / 2, y, (z0 + z1) / 2], sand, { ground: false, shade: 0.06 });
      const line = C(sand).multiplyScalar(0.88).getHex();
      if (rings) for (let i = 0; i < rings.n; i++) k.torus(rings.r + i * 0.09, 0.005, [rings.x, y + 0.012, rings.z], line, { rot: [Math.PI / 2, 0, 0], seg: 36, tseg: 3, ground: false });
      else for (let zz = z0 - step / 2; zz > z1; zz -= step) k.box(x1 - x0 - 0.04, 0.005, 0.012, [(x0 + x1) / 2, y + 0.012, zz], line, { ground: false });
    },
    // a cliff of ice: columns in strata (ice, snow, glass, teal tints), stepped in depth, capped with snow
    cliff(x0, x1, zb, { h = 1.3, d = 0.36, w = 0.3, y = 0 } = {}) {
      const cols = [ice, snow, p.glass, C(ice).lerp(C(p.teal), 0.25).getHex(), ice];
      const nc = Math.max(2, Math.round((x1 - x0) / w)), cw = (x1 - x0) / nc;
      for (let i = 0; i < nc; i++) {
        const x = x0 + cw * (i + 0.5), hh = h * (0.72 + 0.28 * zH(i * 3.1 + x0)) + (i % 3) * 0.06, nb = 4;
        for (let j = 0; j < nb; j++) {
          const dz = (j % 2) * 0.05 + zH(i + j * 7) * 0.04;
          k.box(cw * 1.02, hh / nb, d + dz, [x, y + hh / nb * (j + 0.5), zb - dz / 2], T(cols[(i + j) % 5], i * 5 + j, 0.05), { shade: 0.06 });
        }
        k.box(cw * 1.08, 0.06, d + 0.08, [x, y + hh + 0.02, zb], snow, { shade: 0.04, rot: [0, 0, (zH(i * 9) - 0.5) * 0.12] });
        if (i % 2) k.cone(0.03 + zH(i) * 0.02, 0.18 + zH(i * 2) * 0.12, [x + (zH(i * 4) - 0.5) * cw * 0.6, y + hh * 0.55, zb + d / 2 + 0.03], ice, { seg: 5, rot: [Math.PI, 0, 0] });
      }
    },
    // a clump of bamboo: stalks with nodes and leaf sprays
    bamboo(x, z, { n = 5, h = 2.3, r = 0.2 } = {}) {
      for (let i = 0; i < n; i++) {
        const a = i * 2.4 + x, rr = r * Math.sqrt((i + 0.5) / n), bx = x + Math.cos(a) * rr, bz = z + Math.sin(a) * rr, hh = h * (0.75 + 0.25 * zH(i + x * 9)), g = T(p.green, i + 31, 0.12);
        k.cyl(0.022, 0.026, hh, [bx, hh / 2, bz], g, { seg: 7 });
        for (let y = 0.35; y < hh - 0.1; y += 0.38) k.cyl(0.027, 0.027, 0.018, [bx, y, bz], C(g).multiplyScalar(0.8).getHex(), { seg: 7 });
        for (let j = 0; j < 3; j++) {
          const la = a + j * 2.1, ly = hh * (0.62 + j * 0.13);
          k.cone(0.045, 0.26, [bx + Math.cos(la) * 0.11, ly, bz + Math.sin(la) * 0.11], T(p.green, i * 3 + j, 0.15), { seg: 4, rot: [Math.sin(la) * 1.2, 0, -Math.cos(la) * 1.2], scale: [1, 1, 0.25], ground: false });
        }
      }
    },
    // a stone lantern (toro): foot, post, firebox with a glowing window, a curved roof, a jewel on top
    lantern(x, z, s = 1, y0 = 0.1) {
      const st = T(stone, n++);
      k.cyl(0.12 * s, 0.14 * s, 0.07 * s, [x, y0 + 0.035 * s, z], st, { seg: 6 });
      k.cyl(0.045 * s, 0.055 * s, 0.38 * s, [x, y0 + 0.26 * s, z], st, { seg: 8 });
      k.cyl(0.1 * s, 0.08 * s, 0.05 * s, [x, y0 + 0.47 * s, z], st, { seg: 6 });
      k.box(0.14 * s, 0.14 * s, 0.14 * s, [x, y0 + 0.565 * s, z], st);
      k.box(0.08 * s, 0.08 * s, 0.145 * s, [x, y0 + 0.57 * s, z], p.bulb, { glow: true });
      k.box(0.145 * s, 0.08 * s, 0.08 * s, [x, y0 + 0.57 * s, z], p.bulb, { glow: true });
      k.cone(0.17 * s, 0.11 * s, [x, y0 + 0.69 * s, z], st, { seg: 6 });
      k.cone(0.12 * s, 0.05 * s, [x, y0 + 0.66 * s, z], snow, { seg: 6, ground: false });
      k.sphere(0.028 * s, [x, y0 + 0.76 * s, z], st, { seg: 8 });
    },
    // a cluster of ice crystals; the middle one glows softly
    crystal(x, z, s = 1, { y = 0, glow = true } = {}) {
      for (let i = 0; i < 4; i++) {
        const a = i * 1.9 + x * 3, l = s * (i ? 0.16 + zH(i + z) * 0.1 : 0.3), tilt = i ? 0.35 : 0.05;
        const g = new THREE.OctahedronGeometry(1, 0);
        k.add(g, [x + Math.cos(a) * s * 0.06 * (i ? 1 : 0), y + l * 0.45, z + Math.sin(a) * s * 0.06 * (i ? 1 : 0)], i ? T(ice, i + 50, 0.06) : C(ice).lerp(C(p.teal), 0.3).getHex(),
          { scale: [0.045 * s, l * 0.5, 0.045 * s], rot: [Math.sin(a) * tilt, 0, -Math.cos(a) * tilt], glow: glow && !i, ground: false });
      }
    },
    // a little steaming hot pool with a stone rim and three rising wisps
    pool(x, z, r = 0.3) {
      k.cyl(r, r, 0.02, [x, 0.12, z], C(p.teal).lerp(C(ice), 0.4).getHex(), { seg: 24, ground: false, shade: 0 });
      for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2 + 0.3; k.sphere(0.055 + zH(i + x) * 0.025, [x + Math.cos(a) * (r + 0.03), 0.13, z + Math.sin(a) * (r + 0.03)], T(stone, i + 70, 0.1), { seg: 7, scale: [1.3, 0.65, 1.1] }); }
      for (let i = 0; i < 3; i++) k.sphere(0.06 - i * 0.012, [x + (i - 1) * 0.05, 0.25 + i * 0.13, z - i * 0.02], snow, { seg: 7, scale: [1.6, 0.5, 1], ground: false, shade: 0 });
    },
    // a mossy boulder
    rock(x, z, s = 0.12) {
      k.sphere(s, [x, 0.1 + s * 0.35, z], T(stone, n++, 0.1), { seg: 9, scale: [1.35, 0.65, 1.1] });
      k.sphere(s * 0.7, [x - s * 0.2, 0.1 + s * 0.72, z + s * 0.1], T(p.green, n++, 0.1), { seg: 8, scale: [1.2, 0.28, 1], ground: false });
    },
  };
  return Z;
}

const BRACE = 0.16, FULL = 0.55, VMAX = 36, ARROW_L = 0.85, NOCK_R = 0.14;
const TIP_TOP = new V3(0, 1.0, 0.05), TIP_BOT = new V3(0, -0.62, 0.05);     // bow-local limb tips (the grip is the origin)
const CREEP_V = 0.05, CREEP_A = 0.012, JERK = 0.03;                        // a shot let go unsettled; a sideways snap (rad per m/s)
const R1 = [[0.05, 30, 'gold'], [0.12, 24, 'white'], [0.2, 17, 'teal'], [0.28, 11, 'sand'], [0.36, 6, 'dark']];
const sc = (rings, k, pts = 1, gold = 0) => rings.map(([r, p, c], i) => [i === 0 && gold ? gold : r * k, Math.round(p * pts), c]);
const LAYOUTS = [
  { name: 'Sand Bank', targets: [{ x: 0, y: 0.95, z: -10, rings: sc(R1, 1, 1, 0.046) }] },
  { name: 'Near and Far', targets: [{ x: -0.45, y: 0.85, z: -6.5, rings: sc(R1, 0.95, 0.7).slice(1), near: true }, { x: 0.38, y: 1.05, z: -12, rings: sc(R1, 1.05, 1, 0.062) }] },
  { name: 'High Mark', targets: [{ x: 0, y: 1.75, z: -10.5, rings: sc(R1, 0.85, 1.1, 0.056), post: true }] },
];
const lookQ = dir => {
  const z = dir.clone().normalize().negate(), up = new V3(0, 1, 0);
  let x = new V3().crossVectors(up, z); if (x.lengthSq() < 1e-8) x = new V3(1, 0, 0); x.normalize();
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V3().crossVectors(z, x), z));
};
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted archers: aim error (rad), hand tremor (m), how full they draw (share), how calm they wait for (breath), longest
// hold (s), sideways snap at the release (m/s)
const BOT = { aim: [0.016, 0.009, 0.0068], trem: [0.0045, 0.0022, 0.0011], draw: [0.88, 0.97, 1.0], calm: [0.9, 0.4, 0.1], hold: [0.6, 2.2, 4.0], snap: [0.25, 0.1, 0.03] };

export default class LongBow extends Booth {
  static info = {
    id: 'kyudo', name: 'Long Bow', icon: 'bow',
    how: 'Bow in one hand, the other to the string. Draw fully, hold still while the breath ring shrinks, then let go.', ace: 'An arrow in the gold centre',
    items: 4, shell: { lane: true, w: 2.4, d: 12.6, counter: false }, settleMax: 4, wrap: 1.2,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const sand = p.sand ?? p.cream, stone = p.stone ?? p.metal;
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.tg = L.targets.map(t => ({ ...t, R: t.rings[t.rings.length - 1][0] }));
    // raked sand down the range, stepping stones by your feet
    k.box(2.3, 0.02, 12, [0, 0.11, -6.3], sand, { ground: false });
    for (let i = 0; i < 12; i++) k.box(2.25, 0.005, 0.012, [0, 0.123, -1.0 - i * 0.95], new THREE.Color(sand).multiplyScalar(0.9).getHex(), { ground: false });
    for (const [x, z] of [[-0.3, 0.9], [0.3, 0.4], [-0.2, -0.2]]) k.cyl(0.16, 0.17, 0.03, [x, 0.125, z], stone, { seg: 12, ground: false });
    // the bank of sand under its roof, behind the targets
    const bz = Math.min(...this.tg.map(t => t.z)) - 0.35;
    k.box(2.4, 1.3, 0.9, [0, 0.65, bz - 0.3], new THREE.Color(sand).multiplyScalar(0.85).getHex(), { rot: [-0.25, 0, 0], collide: true, mat: 'ground' });
    k.box(2.4, 2.4, 0.08, [0, 1.2, bz - 0.75], sand, { collide: true, mat: 'ground' });
    for (const s of [-1, 1]) k.box(0.1, 2.6, 0.1, [s * 1.15, 1.3, bz - 0.1], p.wood, { collide: true, mat: 'wood' });
    k.box(2.6, 0.06, 1.2, [0, 2.62, bz - 0.4], p.dark, { rot: [0.18, 0, 0] });
    k.box(2.5, 0.12, 0.12, [0, 2.55, bz + 0.1], p.trim);
    // paper lanterns down both sides
    for (const z of [-2.5, -5.0, -7.5]) for (const s of [-1, 1]) { k.cyl(0.018, 0.02, 1.25, [s * 1.05, 0.63, z], p.wood, { seg: 6 }); k.sphere(0.08, [s * 1.05, 1.32, z], p.bulb, { seg: 10, scale: [1, 1.25, 1], glow: true }); }
    for (const t of this.tg) {
      const parts = [];
      for (let i = t.rings.length - 1; i >= 0; i--) { const [r, , c] = t.rings[i]; parts.push({ geom: new THREE.CylinderGeometry(r, r, 0.03, 40), color: c === 'sand' ? sand : p[c], rot: [Math.PI / 2, 0, 0], pos: [0, 0, (t.rings.length - 1 - i) * 0.0015] }); }
      parts.push({ geom: new THREE.TorusGeometry(t.R, 0.012, 6, 40), color: p.wood, pos: [0, 0, 0.01] });
      const g = merged(parts); g.translate(t.x, t.y, t.z); k.parts.push(g);
      k.colCyl(t.R, 0.03, [t.x, t.y, t.z - 0.01], [Math.PI / 2, 0, 0], 'wood');
      if (t.post) k.cyl(0.04, 0.05, t.y - t.R, [t.x, (t.y - t.R) / 2, t.z - 0.05], p.wood, { seg: 8, collide: true, mat: 'wood' });
      else k.box(0.05, t.y - t.R + 0.05, 0.05, [t.x, (t.y - t.R) / 2, t.z - 0.05], p.wood, { collide: true });
    }
    // the breath ring round the arrow rest (shows while an arrow is on the string)
    this.breath = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 6, 36), new THREE.MeshBasicMaterial({ color: p.bulb2, transparent: true, opacity: 0.6, depthWrite: false }));
    this.breath.visible = false; this.breath.renderOrder = 4; this.game.scene.add(this.breath); (this.dyn ||= []).push(this.breath);
    this.arrows = [];
    this.items.push(this.makeBow());
    this.onStep(dt => this.flight(dt));
    this._decor();
  }

  // ---- round six: a timber gate over the range (high above every arrow's flight), stone lanterns down the far end, and
  // behind the sand bank an ice cliff in strata with bamboo rising over it, crystals and a hot pool. All static; the only
  // new pieces near the arrows' path stand well outside it, and none of them collide.
  _decor() {
    const k = this.kit, p = this.pal, Z = this.zen = zen(k, p);
    const bz = Math.min(...this.tg.map(t => t.z)) - 0.35;
    Z.gate({ x: 1.12, z: -4.2, h: 2.75, rope: false });
    Z.cliff(-1.2, 1.2, bz - 1.25, { h: 3.7, d: 0.4, w: 0.3 });
    Z.bamboo(-0.85, bz - 0.95, { n: 6, h: 4.3 }); Z.bamboo(0.9, bz - 0.92, { n: 5, h: 3.9 });
    for (const z of [-8.6, bz + 0.2]) for (const s of [-1, 1]) Z.lantern(s * 1.0, z, 0.95);
    for (const s of [-1, 1]) { Z.crystal(s * 0.55, bz - 0.9, 1.2, { glow: s > 0 }); Z.rock(s * 0.98, -6.2, 0.09); }
    // pebble borders along both edges of the sand, tinted stone by stone
    for (let i = 0; i < 26; i++) for (const s of [-1, 1]) k.sphere(0.035 + zH(i * 2 + s) * 0.015, [s * 1.1, 0.12, -0.6 - i * 0.37], Z.T(Z.stone, i * 2 + s + 9, 0.1), { seg: 6, scale: [1.3, 0.6, 1] });
    // the shooting line: a dark timber sill at the sand, and a mat with dark edges where you stand
    k.box(1.6, 0.03, 0.08, [0, 0.125, -0.5], Z.timber, { ground: false });
    k.box(0.9, 0.012, 1.3, [0, 0.066, 0.6], Z.T(p.cloth1, 2, 0.03), { ground: false });
    for (const z of [-0.04, 1.24]) k.box(0.92, 0.014, 0.025, [0, 0.068, z], p.dark, { ground: false });
    this.onStep(dt => Z.glow(dt));
  }
  award(points, label, pos) { super.award(points, label, pos); this.zen?.flash(); }
  makeAce(pos) { const was = this.ace; super.makeAce(pos); if (!was) this.zen?.flash(true); }

  // ------------------------------------------------------------------ the bow, the arrows, their stand
  makeBow() {
    const p = this.pal;
    const limb = (a, b, c) => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, b, c), 14, 0.012, 6);
    const geo = merged([
      { geom: limb(new V3(0, 0.08, 0), new V3(0, 0.55, -0.12), TIP_TOP), color: p.dark },
      { geom: limb(new V3(0, -0.08, 0), new V3(0, -0.36, -0.1), TIP_BOT), color: p.dark },
      { geom: new THREE.CylinderGeometry(0.02, 0.02, 0.18, 10), color: p.cloth2 },
      { geom: new THREE.CylinderGeometry(0.021, 0.021, 0.03, 10), color: p.red, pos: [0, 0.1, 0] },
      // rattan bindings along both limbs, cream tips where the string ties, an arrow rest above the grip
      ...[[new V3(0, 0.08, 0), new V3(0, 0.55, -0.12), TIP_TOP], [new V3(0, -0.08, 0), new V3(0, -0.36, -0.1), TIP_BOT]].flatMap(([a, b, c]) => {
        const cu = new THREE.QuadraticBezierCurve3(a, b, c);
        return [0.12, 0.3, 0.5, 0.7, 0.88].map(t => ({ geom: new THREE.CylinderGeometry(0.0145, 0.0145, 0.012, 8), color: new THREE.Color(p.wood).multiplyScalar(0.75).getHex(), pos: cu.getPoint(t).toArray(),
          rot: new THREE.Euler().setFromQuaternion(new Q().setFromUnitVectors(new V3(0, 1, 0), cu.getTangent(t))).toArray().slice(0, 3) }))
          .concat([{ geom: new THREE.SphereGeometry(0.016, 8, 6), color: p.cream, pos: c.toArray(), scale: [1, 1.6, 1] }]);
      }),
      { geom: new THREE.BoxGeometry(0.012, 0.012, 0.03), color: p.cream, pos: [0, 0.122, -0.01] },
      { geom: new THREE.CylinderGeometry(0.0215, 0.0215, 0.006, 10), color: p.trim, pos: [0, -0.092, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], [{ type: 'capsule', r: 0.02, hh: 0.08 }], { mat: 'wood', mass: 0.6 });
    const bow = this.item(t, { kind: 'bow', tool: true, holdOffset: new V3(0, 0, -0.03), holdRot: [0, 0, 0], radius: 0.1 });
    const sg = new THREE.CylinderGeometry(0.0018, 0.0018, 1, 4); sg.translate(0, 0.5, 0);
    const sm = this.game.material(p.cream, 'matte');
    this.string = [new THREE.Mesh(sg, sm), new THREE.Mesh(sg, sm)];
    for (const s of this.string) t.mesh.add(s);
    this.bow = bow;
    return bow;
  }
  makeItem(i) {
    const p = this.pal;
    const parts = [
      { geom: new THREE.CylinderGeometry(0.004, 0.004, ARROW_L - 0.02, 6), color: p.wood, pos: [0, 0, -ARROW_L / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.ConeGeometry(0.007, 0.03, 6), color: p.metal, pos: [0, 0, -ARROW_L + 0.01], rot: [-Math.PI / 2, 0, 0] },
    ];
    for (let k = 0; k < 3; k++) parts.push({ geom: new THREE.BoxGeometry(0.0014, 0.024, 0.1), color: k ? p.cream : (i % 2 ? p.dark : p.red), pos: [Math.sin(k * 2.094) * 0.011, Math.cos(k * 2.094) * 0.011, -0.08], rot: [0, 0, -k * 2.094] });
    const t = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), [0, 1, 0], [{ type: 'capsule', r: 0.008, hh: 0.4, pos: new V3(0, 0, -0.43), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }], { mat: 'wood', mass: 0.03, ccd: true, linDamp: 0, angDamp: 0.5 });
    const a = this.item(t, { kind: 'arrow', radius: 0.05 });
    this.arrows.push(a);
    return a;
  }
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal;
    k.box(0.36, 0.05, 0.16, [0, 0.36, 0], p.wood);
    k.box(0.05, 0.36, 0.05, [-0.12, 0.18, 0], p.wood); k.box(0.05, 0.36, 0.05, [0.12, 0.18, 0], p.wood);
    k.box(0.05, 0.9, 0.05, [-0.08, 0.83, 0], p.wood); k.box(0.12, 0.04, 0.06, [-0.08, 1.06, 0], p.trim);
    k.cyl(0.04, 0.035, 0.45, [0.12, 0.61, 0], p.cloth1, { seg: 10 });
    k.commit();
    return g;
  }
  slotPos(i) { return i === 0 ? this.tray.localToWorld(new V3(-0.08, 1.1, 0)) : this.tray.localToWorld(new V3(0.12 + ((i % 2) - 0.5) * 0.02, 1.3, ((i >> 1) - 0.5) * 0.02)); }
  restQuat(it) { return it?.kind === 'arrow' ? this.kit.quatWorld([-Math.PI / 2, 0, 0]) : this.kit.quatWorld([0, 0, 0]); }
  // the bow is never passed hand to hand, and arrows come to the string by themselves
  grabbable(it, h) { if (it.kind === 'arrow') return false; if (it.kind === 'bow' && it.state === 'held') return false; return super.grabbable(it, h); }

  setup() {
    this.items.forEach((it, i) => { it.index = i; });
    for (const a of this.arrows) a.stuck = null;
    this.nocked = null; this.nockHand = null; this.lastDraw = 0; this.b = 1; this.hist = []; this.hits = [];
    this.breath.visible = false;
    this.drawString(null);
  }

  // ------------------------------------------------------------------ hands: nock, draw, breathe, release (per frame)
  restW() { return this.bow.state === 'held' ? this.bow.to.p.clone() : this.bow.position.clone(); }
  bowQ() { return this.bow.state === 'held' ? this.bow.to.q : this.bow.quaternion; }
  nockAt() { return new V3(0, 0, BRACE).applyQuaternion(this.bowQ()).add(this.restW()); }
  tick(dt) {
    const bow = this.bow, held = bow.state === 'held' && bow.hand;
    if (this.nocked && (!held || this.nocked.state !== 'nocked')) this.unnock();
    if (held && !this.nocked && this.state === 'play') {
      for (const h of this.game.input.hands) {
        if (!h.connected || h === bow.hand || h.held) continue;
        const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
        const a = this.arrows.find(x => x.state === 'rest');
        if (!btn || !a || h.holdPoint().distanceTo(this.nockAt()) > NOCK_R) continue;
        a.state = 'nocked'; a.hand = h; h.held = a; h.holdBtn = btn;
        a.body.setBodyType(2, true); a._groups(GROUP_HELD);
        this.nocked = a; this.nockHand = h; this.lastDraw = 0; this.b = 1; this.hist = [];
        h.pulse(0.4, 25); this.game.audio?.play('tick', { pos: this.nockAt() });
        break;
      }
    }
    if (this.nocked) {
      const h = this.nockHand, nk = h.holdPoint(), rest = this.restW();
      const dir = rest.clone().sub(nk), draw = clamp(dir.length() - BRACE, 0, FULL * 1.1); dir.normalize();
      // how steady: each hand's stray from its own mean over the last 0.4 s
      const now = this.turnTime;
      this.hist.push({ t: now, n: nk.clone(), r: rest.clone() });
      while (this.hist.length > 2 && now - this.hist[0].t > 0.4) this.hist.shift();
      const mn = new V3(), mr = new V3(); for (const s of this.hist) { mn.add(s.n); mr.add(s.r); } mn.divideScalar(this.hist.length); mr.divideScalar(this.hist.length);
      let dev = 0; for (const s of this.hist) dev += s.n.distanceToSquared(mn) + s.r.distanceToSquared(mr);
      dev = Math.sqrt(dev / this.hist.length);
      const full = draw >= FULL * 0.95, floor = full ? clamp((dev - 0.0008) / 0.004, 0, 1) : 1;
      this.b += (floor - this.b) * (1 - Math.exp(-dt / (floor < this.b ? 0.55 : 0.12)));
      if (full && this.lastDraw < FULL * 0.95) { h.pulse(0.5, 40); this.game.audio?.play('creak', { pos: rest, strength: 0.4 }); }
      else if (Math.floor(draw / 0.05) > Math.floor(this.lastDraw / 0.05)) h.pulse(0.1 + 0.4 * draw / FULL, 14);
      if (full && Math.floor(now * (1.2 + 2 * this.b)) !== this._beat) { this._beat = Math.floor(now * (1.2 + 2 * this.b)); h.pulse(0.05 + 0.1 * this.b, 12); }
      this.lastDraw = draw;
      if (h.up(h.holdBtn) || (h.holdBtn === 'grip' && h.down('trigger'))) { this.loose(nk, dir, draw); return; }
      this.posed = { nk, dir };
    }
    this.drawString(this.nocked ? this.nockHand.holdPoint() : null);
  }
  idleTick() { this.drawString(null); }
  afterPhysics() {
    super.afterPhysics();
    if (this.nocked) {
      const nk = this.nockHand.holdPoint(), dir = this.restW().sub(nk).normalize(), q = lookQ(dir);
      this.nocked.obj.position.copy(nk); this.nocked.obj.quaternion.copy(q);
      this.nocked.body.setTranslation({ x: nk.x, y: nk.y, z: nk.z }, true);
      this.breath.visible = this.lastDraw >= FULL * 0.95;
      this.breath.position.copy(this.restW()).addScaledVector(dir, 0.06); this.breath.quaternion.copy(q);
      const r = 0.025 + 0.085 * this.b; this.breath.scale.set(r, r, r);
      this.breath.material.color.set(this.b < 0.15 ? this.pal.teal : this.pal.bulb2);
    } else this.breath.visible = false;
    this.drawString(this.nocked ? this.nockHand.holdPoint() : null);
  }
  unnock() {
    const a = this.nocked, h = this.nockHand;
    this.nocked = null; this.nockHand = null; this.lastDraw = 0;
    if (h && h.held === a) { h.held = null; h.holdBtn = null; }
    if (a) this.toTray(a);
  }
  loose(nk, dir, draw) {
    const a = this.nocked, h = this.nockHand, b = this.b;
    this.nocked = null; this.nockHand = null; this.lastDraw = 0;
    h.held = null; h.holdBtn = null; a.hand = null;
    if (draw < 0.08) { this.toTray(a); return; }
    // the string hand's sideways speed at the release, from the last few frames
    const hs = this.hist, n = hs.length;
    const hv = n > 3 ? hs[n - 1].n.clone().sub(hs[n - 4].n).divideScalar(Math.max(1e-3, hs[n - 1].t - hs[n - 4].t)) : new V3();
    const side = hv.addScaledVector(dir, -hv.dot(dir));
    let d = dir.clone().addScaledVector(side, -JERK);           // the arrow goes the other way from a snapping string hand
    const right = new V3().crossVectors(d, new V3(0, 1, 0)).normalize();
    d.applyAxisAngle(right, -CREEP_A * b).normalize();           // unsettled: it creeps and drops
    const v = d.multiplyScalar(VMAX * (0.55 + 0.45 * Math.min(1, draw / FULL)) * (1 - CREEP_V * b));
    this.launch(a, nk, v, lookQ(v));
    a.breath = +b.toFixed(2);
    this.log.push({ ev: 'loose', draw: +draw.toFixed(3), breath: a.breath, t: +this.turnTime.toFixed(2) });
    this.game.audio?.play('whoosh', { pos: nk, strength: 0.6 });
    h.pulse(0.6, 40); this.bow.hand?.pulse(0.5, 60);
    this.breath.visible = false;
  }
  drawString(nockW) {
    const bp = this.bow.position, q = this.bow.quaternion;
    let n = new V3(0, 0, 0.05);
    if (nockW) { n = nockW.clone().sub(bp).applyQuaternion(q.clone().invert()); if (n.z < 0.05) n.z = 0.05; }
    [TIP_TOP, TIP_BOT].forEach((tp, i) => {
      const m = this.string[i], dv = n.clone().sub(tp), Lg = dv.length();
      m.position.copy(tp); m.quaternion.setFromUnitVectors(new V3(0, 1, 0), dv.divideScalar(Lg || 1)); m.scale.set(1, Lg, 1);
    });
  }

  // ------------------------------------------------------------------ arrows in flight (120 Hz): face the way they fly, stick in the target
  flight(dt) {
    for (const a of this.arrows) {
      if (a.state !== 'flying' || a.stuck) continue;
      const b = a.body, lv = b.linvel(), v = new V3(lv.x, lv.y, lv.z), V = v.length();
      if (!(V > 1)) continue;
      // turn it to face the way it flies, about its middle (its weight), so turning never lifts or drops it
      const q = lookQ(v), r0 = b.rotation(), c0 = b.translation(), com = new V3(0, 0, -0.43);
      const shift = com.clone().applyQuaternion(new Q(r0.x, r0.y, r0.z, r0.w)).sub(com.clone().applyQuaternion(q));
      b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      b.setTranslation({ x: c0.x + shift.x, y: c0.y + shift.y, z: c0.z + shift.z }, true);
      const c = b.translation(), f = v.clone().divideScalar(V);
      const tip0 = new V3(c.x, c.y, c.z).addScaledVector(f, ARROW_L), tip1 = tip0.clone().addScaledVector(v, dt);
      const l0 = this.kit.toLocal(tip0), l1 = this.kit.toLocal(tip1);
      for (const t of this.tg) {
        const fz = t.z + 0.016;
        if (l0.z < fz || l1.z > fz) continue;
        const s = (l0.z - fz) / (l0.z - l1.z), at = l0.clone().lerp(l1, s), rr = Math.hypot(at.x - t.x, at.y - t.y);
        if (rr > t.R) continue;
        const atW = this.kit.toWorld(at), pos = atW.clone().addScaledVector(f, -ARROW_L + 0.06);
        b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setBodyType(2, true);
        b.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
        a.stuck = t; a._groups(GROUP_HELD);
        this.game.audio?.play('thunk', { pos: atW, strength: 0.8 });
        this.scoreHit(t, rr, atW);
        break;
      }
    }
  }
  scoreHit(t, rr, atW) {
    const ring = t.rings.findIndex(([r]) => rr <= r);
    if (ring < 0) return;
    const [, pts, c] = t.rings[ring], pop = atW.clone().add(new V3(0, 0.35, 0.1));
    this.game.fx?.burst?.('dust', atW, this.pal.sand ?? this.pal.cream, 0.3);
    if (ring <= 1) this.game.fx?.burst?.('sparkle', atW, this.pal.bulb2, 0.4);
    this.hits.push(c);
    if (c === 'gold') { this.makeAce(pop); this.game.fx?.burst?.('confetti', atW, this.pal.gold); }
    else this.award(pts, c, pop);
  }
  afterThrow(item) {
    if (item.kind !== 'arrow') return;
    if (!item.stuck) this.hits.push('miss');
    this.detail = this.hits.join(', ');
    if (this.ace || (this.used >= this.info.items && !this.arrows.some(a => a.state === 'flying' || a.state === 'nocked'))) this.clear();
  }
  finish() { this.unnock(); super.finish(); }
  aimTargets() { return this.tg.map(t => this.kit.toWorld([t.x, t.y, t.z])); }

  // ------------------------------------------------------------------ a scripted archer, both hands through the driver
  // Takes the bow, brings the string hand to the string, then raises the bow toward where the arrow must leave to land on
  // the centre (it knows the drop) while drawing back to full, holds with a small tremor of its own while the breath ring
  // shrinks, and lets go when calm enough for it (or when it can't hold any longer). Skill sets aim, tremor, how full it
  // draws, patience and how cleanly it lets go. Small children shoot the near target on Near and Far.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const sx = this.side || 1, drawSide = sx === -1 ? 'left' : 'right', bowSide = drawSide === 'left' ? 'right' : 'left';
    const g = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = bySkill(skill, BOT[key]);
    P.draw = clamp(P.draw, 0.75, 1.0); P.calm = clamp(P.calm, 0.03, 1);
    const hq = this.rootQ.clone();
    const B = this.kit.toWorld([-sx * 0.06, 1.42 + (this.fitY || 0), this.line - 0.62]);
    await d.grab(bowSide, this.bow, B);
    const bh = d.hand(bowSide), dh = d.hand(drawSide);
    const handFor = (hand, at) => at.clone().sub(hand.holdOffset.clone().applyQuaternion(hand.quat));
    while (this.state === 'play' && this.used < this.info.items) {
      if (!this.arrows.some(a => a.state === 'rest')) { await d.wait(drawSide, 0.2); continue; }
      await d.move(drawSide, handFor(dh, this.nockAt().add(new V3(0, 0, 0.03))), 0.5, hq);
      await d.set(drawSide, 'grip', 1);
      await d.wait(drawSide, 0.1);
      if (!this.nocked) { await d.set(drawSide, 'grip', 0); await d.wait(drawSide, 0.3); continue; }
      const t = this.tg.length > 1 ? (skill < 0.4 ? this.tg.find(x => x.near) : this.tg.find(x => !x.near)) : this.tg[0];
      const target = this.kit.toWorld([t.x, t.y + 0.035, t.z]), drawL = FULL * clamp(P.draw + 0.03 * g(), 0.7, 1.02);
      const speed = VMAX * (0.55 + 0.45 * Math.min(1, drawL / FULL));
      const rest0 = this.restW();
      let dir = target.clone().sub(rest0).normalize();
      for (let k = 0; k < 3; k++) { const v = velForSpeed(rest0.clone().addScaledVector(dir, ARROW_L - BRACE - drawL), target, speed); if (v) dir = v.normalize(); }
      const err = new V3(g(), g(), 0).multiplyScalar(P.aim);
      dir.applyAxisAngle(new V3(0, 1, 0), err.x).applyAxisAngle(new V3().crossVectors(dir, new V3(0, 1, 0)).normalize(), err.y).normalize();
      const restAt = rest0.clone(), nockGoal = restAt.clone().addScaledVector(dir, -(BRACE + drawL));
      const n0 = dh.holdPoint().clone();
      const ph = [rnd() * 6, rnd() * 6, rnd() * 6, rnd() * 6], f1 = 6 + rnd() * 3, f2 = 8 + rnd() * 3;
      const hold = P.hold * (0.8 + 0.4 * rnd()), drawT = 1.0 + 0.3 * rnd();
      let held = 0, snapV = new V3(g(), g() * 0.5, 0).multiplyScalar(P.snap);
      await d.custom(drawSide, (h, tt, dt) => {
        if (this.state !== 'play' || !this.nocked) return true;
        const k = Math.min(1, tt / drawT), e = k * k * (3 - 2 * k);
        const tr = (a, i) => new V3(Math.sin(tt * f1 * 6.28 + ph[i]) * a, Math.sin(tt * f2 * 6.28 + ph[i + 1]) * a, 0);
        const nk = n0.clone().lerp(nockGoal, e).add(tr(P.trem, 0));
        if (k >= 1) held += dt;
        const ready = k >= 1 && held > 0.3 && (this.b <= P.calm || held >= hold);
        if (ready) { nk.addScaledVector(snapV, dt); if (held > 0.3 && !this._snapT) this._snapT = tt; }
        h.pos.copy(nk).sub(h.holdOffset.clone().applyQuaternion(h.quat)); h.aimPos.copy(h.pos);
        const bp = restAt.clone().add(tr(P.trem * 0.7, 2));
        bh.pos.copy(bp).sub(this.bow.holdOffset.clone().applyQuaternion(bh.quat)); bh.aimPos.copy(bh.pos);
        if (ready && tt - this._snapT > 0.05) { h.grip = 0; h.trigger = 0; this._snapT = 0; return true; }
        return false;
      });
      this._snapT = 0;
      await d.wait(drawSide, 0.2);
      await d.move(drawSide, this.kit.toWorld([sx * 0.3, 1.1, this.line]), 0.3, hq);
      await this.botWaitSettled(d);
    }
    await d.set(bowSide, 'grip', 0);
  }
}

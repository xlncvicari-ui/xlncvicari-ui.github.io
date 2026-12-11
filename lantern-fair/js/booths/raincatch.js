// METHANE RAIN: a brass rain-cloud machine hangs over a strip of dark Titan lake in front of you and drips slow amber
// drops of methane rain on a set pattern (every turn the same). Each drop first swells on its spout for a moment, then
// lets go and falls. Take a Murano glass goblet in each hand (grip or trigger) and catch the drops: each goblet has a
// gold line near its rim. Then pour into the tall glass vase in front of you: tip a goblet over the vase's mouth and the
// rain runs out of its lip. Fill the vase to ITS gold line. The vase's line is never just two full goblets, so you pour
// one and part of the other, and stop on the line.
// Real-life trick (catching and pouring): watch the swelling drop, not the falling one, and be there first, cup still
// and level. Count your drops and step aside once a goblet is at its line: a brimming goblet splashes. To pour to a
// line, tip fast at first, then tip back to a trickle as the level nears the line, and stop just before it (the last of
// the stream is still falling). Keep the lip right over the mouth: a stream that misses is spilled.
// Here: a goblet catches a drop that falls into its mouth while it is upright (tipped less than 30 degrees). It holds
// 10 drops; its line is at 8. A goblet pours once it is tipped past the point where the rain reaches its lip (a full
// goblet at 40 degrees, nearly empty at 90), faster the further you tip. Spilled rain: a drop into a brimming goblet,
// a stream that misses the vase's mouth, a goblet dropped with rain in it.
// Points: up to 30 for how full the vase is (to its line), up to 54 for how close to the line it ends, up to 15 for
// spilling nothing. ACE: the vase on its line (within a third of a drop) with nothing spilled.
// Layouts: Steady Shower (one long cloud, drops in turn left and right), Two Clouds (a near cloud on the left, a far
// one on the right, often dripping together: both hands at once), Drifting Cloud (one cloud sailing slowly left and
// right: the drop falls from where the spout is when it lets go).
import { THREE, V3, Q, clamp, rng } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { lantern, saturn, cypress, urn, bricole, column, tint, terracotta, stone, C } from './titandeco.js';

const STAND = 0.3;
const SPOUT_Y = 1.93, BEAD = 0.6;                   // spouts' height; how long a drop swells before it falls (s)
const ACC = 4, VT = 1.5;                            // drops: acceleration (m/s2) up to a slow terminal speed (m/s)
const BASIN_Y = 0.5;                                // the lake strip under the rain
const CR = 0.055, RIM = 0.05, BOT_Y = -0.016;       // goblet: mouth radius, rim height and bowl floor (local, m)
const BRIM = 10, LINE = 8;                          // a goblet holds 10 drops, its line is at 8
const VX = 0, VZ = 0.0, VBASE = 0.55, VH = 0.32, VMOUTH = 0.055, VCAP = 22, VFILL = 0.26;   // the vase
const CUPX = 0.2, CUPY = 0.96;                      // where the goblets wait (x = +-CUPX), their centre height
const LEAD = 1.6, POUR = 14, TOL = 0.3;            // rain starts this long after you take a goblet; pouring time after the rain (s)
const VPROF = [[0.0, 0], [0.06, 0], [0.08, 0.06], [0.09, 0.14], [0.08, 0.22], [0.05, 0.285], [0.062, VH]];
const pourStart = f => (95 - 55 * f / BRIM) * Math.PI / 180;   // the tilt at which a goblet with f drops starts to pour
const RATE = 0.12 * 180 / Math.PI, RATE_MAX = 6;   // pour rate: drops/s per radian past that, at most

// drop patterns: [time (s), x, z] for one cloud; built once from a fixed seed so every turn is the same
function pattern(v) {
  const r = rng(301 + v), out = [];
  if (v === 0) {
    const xs = [-0.36, -0.22, -0.08, 0.08, 0.22, 0.36];
    let side = 1, t = 0;
    for (let i = 0; i < 24; i++) { if (i % 5 !== 4) side = -side; out.push([t, xs[(side > 0 ? 3 : 0) + r.int(0, 2)], -0.3]); t += 0.7 + 0.1 * r.int(0, 2); }
  } else if (v === 1) {
    let t = 0;
    for (let i = 0; i < 14; i++) {
      const both = i % 3 !== 2, first = r() < 0.5 ? -1 : 1;
      for (const s of both ? [-1, 1] : [first]) out.push([t + (both && s === 1 ? 0.15 * r.int(0, 2) : 0), s * (0.12 + 0.28 * r()), s < 0 ? -0.22 : -0.42]);
      t += both ? 1.25 : 0.8;
    }
  } else {
    let t = 0;
    for (let i = 0; i < 24; i++) { out.push([t, [-0.14, 0, 0.14][r.int(0, 2)], -0.3]); t += 0.62 + 0.08 * r.int(0, 2); }
  }
  return out.sort((a, b) => a[0] - b[0]);
}
const drift = (v, t) => v === 2 ? 0.24 * Math.sin(2 * Math.PI * t / 7) : 0;
const LAYOUTS = [{ name: 'Steady Shower', vl: 14 }, { name: 'Two Clouds', vl: 13 }, { name: 'Drifting Cloud', vl: 14.5 }];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const rz = a => new Q().setFromAxisAngle(new V3(0, 0, 1), a);
// scripted players: reaction to a swelling drop (s), hand speed (m/s), where the goblet ends up (m, error), how well they
// read a drifting spout (0..1), miscounted drops, how well they judge the vase's level (drops), reaction when pouring (s)
const BOT = { react: [0.55, 0.32, 0.18], speed: [0.9, 1.4, 2.0], pos: [0.05, 0.026, 0.013], read: [0.2, 0.7, 1], count: [3, 0.7, 0.05], level: [3.2, 1.55, 0.5], prt: [0.45, 0.25, 0.12], comp: [0, 0.5, 0.9], slow: [0, 1.2, 2.2] };

export default class RainCatch extends Booth {
  static info = {
    id: 'raincatch', name: 'Methane Rain', icon: 'rain',
    how: 'Catch the rain in both goblets, then pour the vase up to its gold line!', ace: 'The vase on its line, nothing spilled',
    tip: 'Watch the drop swell on its spout, and be under it first. Tip back to a trickle near the line.',
    items: 2, shell: { w: 2.4, d: 2.0, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND }, throwZ: -50, tray: 'side',
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.drops = pattern(this.variant);
    this.vl = L.vl;
    // ---- the lake strip under the rain, a stone kerb, two striped mooring posts holding the cloud's brass arch
    k.box(1.3, 0.04, 0.62, [0, BASIN_Y - 0.02, -0.33], p.dark, { ground: false });
    k.box(1.24, 0.01, 0.56, [0, BASIN_Y + 0.006, -0.33], new THREE.Color(p.teal).multiplyScalar(0.45), { ground: false });
    for (const s of [-1, 1]) {
      k.box(1.36, 0.06, 0.05, [0, BASIN_Y + 0.01, -0.33 + s * 0.31], p.stone, {});
      k.box(0.05, 0.06, 0.62, [s * 0.66, BASIN_Y + 0.01, -0.33], p.stone, {});
      k.box(0.05, BASIN_Y, 0.05, [s * 0.62, BASIN_Y / 2, -0.05], p.stone, {});
      k.box(0.05, BASIN_Y, 0.05, [s * 0.62, BASIN_Y / 2, -0.6], p.stone, {});
      k.cyl(0.03, 0.035, 2.25, [s * 0.75, 1.125, -0.33], p.post, { seg: 10 });
      for (let i = 0; i < 4; i++) k.cyl(0.031, 0.031, 0.12, [s * 0.75, 0.4 + i * 0.5, -0.33], p.cloth1, { seg: 10 });
      k.sphere(0.05, [s * 0.75, 2.27, -0.33], p.gold, { seg: 10 });
    }
    k.box(1.5, 0.03, 0.03, [0, 2.2, -0.33], p.metal, {});
    // ---- the vase on a terracotta pedestal, its gold line, and the goblets' stand
    k.cyl(0.11, 0.14, VBASE, [VX, VBASE / 2, VZ], p.red, { seg: 16 });
    k.cyl(0.13, 0.13, 0.03, [VX, VBASE - 0.015, VZ], p.cream, { seg: 16 });
    const vase = new THREE.Mesh(new THREE.LatheGeometry([...VPROF, [0.056, VH], [0.044, 0.285]].map(([r, y]) => new THREE.Vector2(r, y)), 22), this.game.material(p.glass, 'glass'));
    vase.position.set(VX, VBASE, VZ); this.root.add(vase);
    this.vLiq = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.85, 1, 18), this.game.material(0xd8a040, 'gloss'));
    this.root.add(this.vLiq);
    const lineY = VBASE + 0.01 + VFILL * this.vl / VCAP;
    k.torus(this._vr(lineY - VBASE) + 0.004, 0.004, [VX, lineY, VZ], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 28, glow: true, ground: false });
    for (const s of [-1, 1]) {
      k.cyl(0.018, 0.022, CUPY - 0.08, [s * CUPX, (CUPY - 0.08) / 2, VZ], p.metal, { seg: 8 });
      k.cyl(0.045, 0.045, 0.012, [s * CUPX, CUPY - 0.08, VZ], p.gold, { seg: 14 });
    }
    // ---- the cloud(s): soft puffs on a brass band with little spouts; they move only on the drifting layout
    const clouds = this.variant === 1 ? [{ x: -0.27, z: -0.22, w: 0.4 }, { x: 0.27, z: -0.42, w: 0.4 }] : this.variant === 2 ? [{ x: 0, z: -0.3, w: 0.42 }] : [{ x: 0, z: -0.3, w: 0.9 }];
    this.clouds = clouds.map(c => {
      const parts = [], n = Math.round(c.w / 0.11);
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * c.w / n, r = 0.09 + 0.03 * Math.sin(i * 2.3 + c.x * 9);
        parts.push({ geom: new THREE.SphereGeometry(r, 12, 8), color: p.cream, pos: [x, 0.11 + 0.03 * Math.cos(i * 1.7), 0] });
        parts.push({ geom: new THREE.SphereGeometry(r * 0.8, 10, 7), color: p.white, pos: [x + 0.03, 0.16, 0.04 * Math.sin(i)] });
      }
      parts.push({ geom: new THREE.BoxGeometry(c.w + 0.1, 0.03, 0.14), color: p.metal, pos: [0, 0.03, 0] });
      // round six: the machine's brasswork. A gilt band with rivets, a scalloped valance, end caps with little gauges
      parts.push({ geom: new THREE.BoxGeometry(c.w + 0.12, 0.012, 0.012), color: p.gold, pos: [0, 0.03, 0.075] });
      for (let i = 0; i < Math.round(c.w / 0.06); i++) parts.push({ geom: new THREE.SphereGeometry(0.005, 5, 4), color: p.gold, pos: [-c.w / 2 + 0.03 + i * 0.06, 0.042, 0.072] });
      for (let i = 0; i < Math.round(c.w / 0.07); i++) parts.push({ geom: new THREE.CylinderGeometry(0.03, 0.03, 0.006, 10, 1, false, 0, Math.PI), color: i % 2 ? p.cloth1 : p.trim, pos: [-c.w / 2 + 0.035 + i * 0.07, 0.015, 0.073], rot: [Math.PI / 2, 0, Math.PI] });
      for (const s of [-1, 1]) {
        parts.push({ geom: new THREE.CylinderGeometry(0.035, 0.035, 0.05, 12), color: p.gold, pos: [s * (c.w / 2 + 0.07), 0.05, 0], rot: [0, 0, Math.PI / 2] });
        parts.push({ geom: new THREE.CylinderGeometry(0.022, 0.022, 0.012, 12), color: p.cream, pos: [s * (c.w / 2 + 0.07), 0.05, 0.035], rot: [Math.PI / 2, 0, 0] });
        parts.push({ geom: new THREE.BoxGeometry(0.003, 0.016, 0.003), color: p.dark, pos: [s * (c.w / 2 + 0.07), 0.055, 0.042], rot: [0, 0, s * 0.6] });
      }
      const m = new THREE.Mesh(merged(parts), this.game.material(0, 'vertex'));
      m.position.set(c.x, SPOUT_Y, c.z); this.root.add(m);
      return { ...c, m };
    });
    // the spouts every drop falls from (static clouds: one per place)
    for (const [, x, z] of this.drops) if (this.variant !== 2) k.cone(0.012, 0.03, [x, SPOUT_Y + 0.01, z], p.gold, { rot: [Math.PI, 0, 0], seg: 8 });
    if (this.variant === 2) for (const x of [-0.14, 0, 0.14]) this.clouds[0].m.add(new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.03, 8).rotateX(Math.PI).translate(x, 0.01, 0), this.game.material(p.gold, 'metal')));
    // ---- drops, the pouring stream, the clock bar
    const dropGeo = new THREE.SphereGeometry(0.011, 10, 7); dropGeo.scale(1, 1.45, 1);
    this.pool = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(dropGeo, this.game.material(0xe8c070, 'glass')); m.visible = false; this.root.add(m); return m; });
    this.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.007, 1, 8).translate(0, -0.5, 0), this.game.material(0xe8b860, 'glass'));
    this.stream.visible = false; this.root.add(this.stream);
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.016, 0.016), this.barMat);
    this.bar.position.set(VX, VBASE - 0.06, VZ + 0.15); this.root.add(this.bar);
    this.decor();
  }

  // ---- round six: a garden pool in Saturn Gardens. The mooring posts get plinths and gilt capitals and carry a gilt
  // arch with a Saturn medallion and two lanterns; the lake strip gets lily pads; behind it a sunken pool with a tiered
  // fountain, lilies, mooring poles, a balustrade with urns and two cypresses. The vase stands on a dressed pedestal.
  decor() {
    const k = this.kit, p = this.pal, st = stone(p), tc = terracotta(p), Z = -0.33;
    for (const s of [-1, 1]) {
      k.box(0.12, 0.1, 0.12, [s * 0.75, 0.05, Z], tint(st, s + 2, 0.08), {});
      k.box(0.13, 0.02, 0.13, [s * 0.75, 0.11, Z], p.gold, {});
      k.cyl(0.045, 0.035, 0.05, [s * 0.75, 2.19, Z], p.gold, { seg: 10 });
      k.box(0.12, 0.03, 0.12, [s * 0.75, 2.225, Z], st, {});
      k.box(0.18, 0.012, 0.012, [s * 0.84, 1.95, Z], p.gold, { ground: false });
      lantern(k, p, [s * 0.92, 1.95, Z], 0.9, s > 0 ? p.bulb : p.bulb2);
    }
    // the arch over the rain machine
    const a = 0.62, R = 0.75 / Math.sin(a), cy = 2.27 - R * Math.cos(a);
    k.torus(R, 0.022, [0, cy, Z], p.gold, { rot: [0, 0, Math.PI / 2 - a], arc: 2 * a, seg: 28, tseg: 5, ground: false });
    k.torus(R - 0.07, 0.01, [0, cy, Z], p.gold, { rot: [0, 0, Math.PI / 2 - a], arc: 2 * a, seg: 28, tseg: 4, ground: false });
    for (let i = 1; i < 10; i++) { const t = -a + 2 * a * i / 10; k.box(0.008, 0.07, 0.008, [Math.sin(t) * (R - 0.035), cy + Math.cos(t) * (R - 0.035), Z], p.gold, { rot: [0, 0, -t], ground: false }); }
    saturn(k, p, [0, cy + R + 0.1, Z + 0.02], 0.1);
    // lily pads at the ends of the lake strip (outside the rain)
    for (const [x, z, r] of [[-0.55, -0.12, 0.05], [0.56, -0.5, 0.045], [-0.5, -0.52, 0.04], [0.52, -0.16, 0.038]]) {
      k.cyl(r, r, 0.006, [x, BASIN_Y + 0.014, z], C(p.green).multiplyScalar(0.8), { seg: 12, ground: false });
      if (r > 0.042) k.sphere(0.014, [x + 0.01, BASIN_Y + 0.025, z], p.pink, { seg: 6, ground: false });
    }
    // the vase's pedestal: a stone foot, gilt bands, a cushion of velvet under the vase
    k.box(0.32, 0.06, 0.32, [VX, 0.03, VZ], tint(st, 9, 0.06), {});
    for (const y of [0.12, VBASE - 0.06]) k.torus(0.135 - y * 0.04, 0.008, [VX, y, VZ], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, tseg: 4 });
    // the sunken pool behind, with its kerb
    const pz = -1.35, pw = 2.1, pd = 1.0;
    k.box(pw, 0.02, pd, [0, 0.115, pz], C(p.teal).multiplyScalar(0.38), { ground: false, shade: 0 });
    for (const s of [-1, 1]) { k.box(pw + 0.12, 0.1, 0.06, [0, 0.15, pz + s * (pd / 2 + 0.03)], tint(st, s + 4, 0.06), {}); k.box(0.06, 0.1, pd, [s * (pw / 2 + 0.03), 0.15, pz], tint(st, s + 7, 0.06), {}); }
    // a tiered fountain in the middle
    k.lathe([[0.001, 0], [0.3, 0], [0.32, 0.12], [0.28, 0.13], [0.001, 0.11]], [0, 0.1, pz], st, { seg: 20 });
    k.cyl(0.27, 0.27, 0.01, [0, 0.22, pz], C(p.teal).multiplyScalar(0.55), { seg: 20, ground: false });
    k.lathe([[0.06, 0], [0.04, 0.2], [0.07, 0.35], [0.05, 0.42]], [0, 0.2, pz], st, { seg: 12 });
    k.lathe([[0.001, 0], [0.16, 0.02], [0.17, 0.07], [0.001, 0.06]], [0, 0.6, pz], st, { seg: 16 });
    k.cyl(0.15, 0.15, 0.006, [0, 0.665, pz], C(p.teal).multiplyScalar(0.6), { seg: 16, ground: false });
    k.lathe([[0.025, 0], [0.015, 0.12], [0.04, 0.18], [0.001, 0.22]], [0, 0.66, pz], p.gold, { seg: 10 });
    k.torus(0.17, 0.008, [0, 0.67, pz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, tseg: 4, ground: false });
    for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2; k.cyl(0.003, 0.003, 0.09, [Math.cos(t) * 0.12, 0.58, pz + Math.sin(t) * 0.12], p.glass, { seg: 4, ground: false }); }
    // lilies, poles, balustrade with urns, cypresses
    for (const [x, z, r] of [[-0.7, -1.1, 0.07], [-0.55, -1.6, 0.06], [0.62, -1.2, 0.08], [0.45, -1.65, 0.055], [-0.35, -1.0, 0.05]]) {
      k.cyl(r, r, 0.006, [x, 0.13, z], tint(C(p.green).multiplyScalar(0.8), x * 10, 0.15), { seg: 12, ground: false });
      k.cone(0.02, 0.03, [x + 0.015, 0.145, z], r > 0.06 ? p.pink : p.cream, { seg: 6, ground: false });
    }
    bricole(k, p, [[-0.92, -1.05], [0.9, -1.62]], 1.5);
    const bz = pz - pd / 2 - 0.12;
    k.box(pw + 0.2, 0.06, 0.14, [0, 0.1, bz], st, {});
    for (let i = 0; i <= 24; i++) k.lathe([[0.001, 0], [0.025, 0.01], [0.015, 0.08], [0.03, 0.18], [0.015, 0.26], [0.025, 0.29], [0.001, 0.3]], [-pw / 2 + i * pw / 24, 0.13, bz], tint(st, i, 0.06), { seg: 6 });
    k.box(pw + 0.24, 0.05, 0.16, [0, 0.455, bz], st, {});
    k.box(pw + 0.2, 0.012, 0.012, [0, 0.42, bz + 0.07], p.gold, { ground: false });
    for (const x of [-0.75, 0, 0.75]) urn(k, p, x, 0.48, bz, 0.8, null, Math.round(x * 4 + 3));
    for (const s of [-1, 1]) cypress(k, p, s * 1.05, bz - 0.15, 2.1 + s * 0.15, s + 1);
  }
  // the vase's outer radius at a height above its foot
  _vr(y) { for (let i = 1; i < VPROF.length; i++) { const [r0, y0] = VPROF[i - 1], [r1, y1] = VPROF[i]; if (y <= y1) return r0 + (r1 - r0) * clamp((y - y0) / (y1 - y0 || 1), 0, 1); } return 0.06; }

  // ---- the goblets
  makeItem(i) {
    const p = this.pal;
    const prof = [[0.0, -0.075], [0.035, -0.075], [0.036, -0.07], [0.008, -0.064], [0.007, -0.03], [0.03, -0.022], [0.046, -0.004], [0.053, 0.025], [CR + 0.001, RIM], [CR - 0.003, RIM], [0.049, 0.025], [0.041, -0.004], [0.0, BOT_Y]];
    const lineY = BOT_Y + (RIM - BOT_Y) * LINE / BRIM;
    const geo = merged([
      { geom: new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 20), color: i ? p.glass : new THREE.Color(p.glass).lerp(new THREE.Color(p.teal), 0.25) },
      { geom: new THREE.TorusGeometry(CR, 0.003, 5, 22), color: p.gold, pos: [0, RIM, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.051, 0.0022, 4, 22), color: p.gold, pos: [0, lineY, 0], rot: [Math.PI / 2, 0, 0] },
      // round six: a gilt knop on the stem, a gilt foot ring, prunts on the bowl
      { geom: new THREE.SphereGeometry(0.012, 10, 8), color: p.gold, pos: [0, -0.045, 0], scale: [1, 0.7, 1] },
      { geom: new THREE.TorusGeometry(0.035, 0.0025, 4, 20), color: p.gold, pos: [0, -0.072, 0], rot: [Math.PI / 2, 0, 0] },
      ...[0, 1, 2, 3].map(j => ({ geom: new THREE.SphereGeometry(0.006, 6, 5), color: i ? p.teal : p.pink, pos: [Math.cos(j * 1.571 + 0.4) * 0.047, 0.0, Math.sin(j * 1.571 + 0.4) * 0.047] })),
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], { type: 'cyl', r: 0.048, hh: 0.06, pos: new V3(0, -0.015, 0) }, { mat: 'glass', mass: 0.2, angDamp: 0.6 });
    const it = this.item(t, { kind: 'cup', tool: true, holdOffset: new V3(0, 0.02, -0.035), holdRot: [0, 0, 0], radius: 0.07 });
    it.liq = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.45, 1, 14), this.game.material(0xd8a040, 'gloss'));
    it.liq.visible = false; t.mesh.add(it.liq);
    it.fill = 0;
    return it;
  }
  _buildTray() { return new THREE.Group(); }
  slotPos(i) { return this.kit.toWorld([(i ? 1 : -1) * CUPX, CUPY, VZ]); }
  restQuat() { return this.rootQ.clone(); }
  _cupUp(it, out = new V3()) { return out.set(0, 1, 0).applyQuaternion(it.quaternion); }
  _rim(it, out = new V3()) { return out.set(0, RIM, 0).applyQuaternion(it.quaternion).add(it.position); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.vase = 0; this.spill = 0; this.caught = 0; this.next = 0; this.live = [];
    this.lastPour = -9; this._dinged = false; this.rainEnd = this.drops[this.drops.length - 1][0] + 1.6;
    for (const it of this.items) { it.fill = 0; it.pouring = 0; }
    for (const m of this.pool) m.visible = false;
    this.stream.visible = false; this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    this.detail = '';
    this._draw();
  }
  get rt() { return this.t0 < 0 ? -1 : this.turnTime - this.t0 - LEAD; }
  spout(d, t) { return { x: d[1] + drift(this.variant, t), z: d[2] }; }
  // where a drop is, a time s after it let go (it swells for BEAD seconds before that)
  fallY(s) { const t1 = VT / ACC; return s < t1 ? SPOUT_Y - 0.5 * ACC * s * s : SPOUT_Y - 0.5 * VT * t1 - VT * (s - t1); }

  tick(dt) {
    if (this.state !== 'play') { this._draw(); return; }
    if (this.t0 < 0) {
      if (!this.items.some(it => it.state === 'held')) return;
      this.t0 = this.turnTime;
      this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.5, -0.3]), strength: 0.5 });
      this.game.fx?.say?.('Here comes the rain!', this.kit.toWorld([0, 1.7, -0.3]));
    }
    if (this.ended) return;
    const rt = this.rt;
    // a goblet that leaves your hand spills what it held
    for (const it of this.items) if (it.state !== 'held' && it.state !== 'fetch' && it.fill > 0) { this.spill += it.fill; it.fill = 0; this.game.audio?.play('splash', { pos: it.position, strength: 0.4 }); }
    // drops: swell, fall, get caught or splash in the lake
    while (this.next < this.drops.length && rt >= this.drops[this.next][0] - BEAD) this.live.push({ d: this.drops[this.next++], prevY: SPOUT_Y, m: null });
    for (let i = this.live.length - 1; i >= 0; i--) {
      const o = this.live[i], s = rt - o.d[0];
      if (!o.m) o.m = this.pool.find(m => !m.visible && !this.live.some(q => q.m === m)) || this.pool[0];
      if (s < 0) {      // swelling on its spout
        const sp = this.spout(o.d, rt), k = 0.3 + 0.7 * (1 + s / BEAD);
        o.m.visible = true; o.m.position.set(sp.x, SPOUT_Y - 0.012 * k, sp.z); o.m.scale.setScalar(k);
        o.x = sp.x; o.z = sp.z;
        continue;
      }
      if (s >= 0 && o.prevY === SPOUT_Y) { const sp = this.spout(o.d, o.d[0]); o.x = sp.x; o.z = sp.z; }
      const y = this.fallY(s);
      o.m.position.set(o.x, y, o.z); o.m.scale.setScalar(1);
      const caught = this._catch(o, y);
      o.prevY = y;
      if (caught || y < BASIN_Y + 0.01) {
        if (!caught) { this.game.fx?.burst?.('splash', this.kit.toWorld([o.x, BASIN_Y + 0.02, o.z]), 0xe8c070, 0.25); this.game.audio?.play('drip', { pos: this.kit.toWorld([o.x, BASIN_Y, o.z]), strength: 0.25 }); }
        o.m.visible = false; this.live.splice(i, 1);
      }
    }
    // pouring
    let pouring = false;
    for (const it of this.items) {
      it.pouring = 0;
      if (it.state !== 'held' || it.fill <= 0) continue;
      const up = this._cupUp(it), tilt = Math.acos(clamp(up.y, -1, 1)), th0 = pourStart(it.fill);
      if (tilt <= th0) continue;
      const amt = Math.min(it.fill, Math.max(0.6, Math.min(RATE_MAX, RATE * (tilt - th0))) * dt);
      it.fill -= amt; it.pouring = amt / dt; pouring = true;
      // the lip: the lowest point of the rim (on the side the goblet leans to)
      const low = new V3(0, -1, 0).addScaledVector(up, up.y).normalize().multiplyScalar(CR);
      const lip = this.kit.toLocal(this._rim(it).add(low));
      const intoVase = Math.hypot(lip.x - VX, lip.z - VZ) < VMOUTH && lip.y > VBASE + VH - 0.01;
      if (intoVase) { this.vase += amt; if (this.vase > VCAP) { this.spill += this.vase - VCAP; this.vase = VCAP; } }
      else this.spill += amt;
      const bottom = intoVase ? VBASE + VH - 0.02 : 0.02;
      this.stream.visible = true; this.stream.position.copy(lip); this.stream.scale.set(1, Math.max(0.01, lip.y - bottom), 1);
      if (Math.floor(this.turnTime * 10) !== this._pz) { this._pz = Math.floor(this.turnTime * 10); it.hand?.pulse(0.12, 15); }
      if (!intoVase && Math.floor(this.turnTime * 4) !== this._sz) { this._sz = Math.floor(this.turnTime * 4); this.game.audio?.play('splash', { pos: this.kit.toWorld(lip), strength: 0.15 }); }
      if (this.vase >= this.vl && !this._dinged) { this._dinged = true; this.game.audio?.play('ding', { pos: this.kit.toWorld([VX, VBASE + VH, VZ]), strength: 0.5 }); }
    }
    if (!pouring) this.stream.visible = false; else this.lastPour = rt;
    // the clock: the rain, then a little while to pour
    const total = this.rainEnd + POUR, left = clamp(1 - rt / total, 0, 1);
    this.bar.scale.x = Math.max(0.001, left);
    if (total - rt < 4) this.barMat.color.set(Math.floor(rt * 4) % 2 ? this.pal.red : this.pal.bulb);
    // the end: time's up; or the rain is over and the goblets are empty; or the vase is on its line and both goblets rest
    const empty = this.items.every(it => it.fill <= 0.001), still = rt - this.lastPour > 1.0, onLine = this.vase >= this.vl - TOL;
    const dry = rt > this.rainEnd && !this.live.length;
    if (rt >= total || (still && (onLine || (dry && (empty || rt - Math.max(this.lastPour, this.rainEnd) > 4))))) this._end();
    this._draw();
  }
  _catch(o, y) {
    for (const it of this.items) {
      if (it.state !== 'held') continue;
      const rim = this.kit.toLocal(this._rim(it)), up = this._cupUp(it);
      if (o.prevY < rim.y || y >= rim.y || up.y < Math.cos(30 * Math.PI / 180)) continue;
      if (Math.hypot(o.x - rim.x, o.z - rim.z) > CR - 0.006) continue;
      this.caught++;
      if (it.fill + 1 > BRIM) { this.spill += it.fill + 1 - BRIM; it.fill = BRIM; this.game.audio?.play('splash', { pos: it.position, strength: 0.35 }); it.hand?.pulse(0.6, 60); this.game.fx?.say?.('Brimming over!', this.kit.toWorld([rim.x, rim.y + 0.15, rim.z])); }
      else { it.fill += 1; this.game.audio?.play('drip', { pos: it.position, strength: 0.6 }); it.hand?.pulse(0.35, 25); if (it.fill === LINE) { this.game.audio?.play('ding', { pos: it.position, strength: 0.35 }); this.game.fx?.burst?.('sparkle', it.position, this.pal.gold, 0.3); } }
      return true;
    }
    return false;
  }
  _end() {
    this.ended = true;
    this.stream.visible = false;
    for (const o of this.live) o.m.visible = false;
    this.live = [];
    const v = this.vase, err = Math.abs(v - this.vl), at = this.kit.toWorld([VX, VBASE + VH + 0.25, VZ]);
    this.log.push({ ev: 'vase', v: +v.toFixed(2), spill: +this.spill.toFixed(2), caught: this.caught });
    const sp = this.spill > 0.05 ? `, ${this.spill.toFixed(1)} spilled` : ', nothing spilled';
    if (err <= TOL && this.spill <= 0.05) {
      this.makeAce(at); this.detail = 'Right on the line, nothing spilled!';
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
    } else {
      const fill = clamp(Math.min(v, this.vl) / this.vl, 0, 1);
      const pts = 30 * fill + 54 * clamp(1 - err / 1.3, 0, 1) + 15 * clamp(1 - this.spill / 3, 0, 1) * fill;
      if (pts >= 1) this.award(Math.round(pts), err <= 1 ? 'on the line' : '', at);
      this.detail = `Vase ${v.toFixed(1)} of ${this.vl}` + sp;
      this.game.audio?.play(err <= 1 ? 'bell' : 'buzzer', { pos: at, strength: 0.5 });
    }
    this.later(1.1, () => this.clear());
  }
  _draw() {
    for (const it of this.items) {
      const f = clamp(it.fill / BRIM, 0, 1), r = 0.022 + 0.03 * f;
      it.liq.visible = f > 0.01;
      it.liq.position.y = BOT_Y + (RIM - BOT_Y) * f / 2; it.liq.scale.set(r, Math.max(0.001, (RIM - BOT_Y) * f), r);
    }
    const h = VFILL * clamp(this.vase / VCAP, 0, 1);
    this.vLiq.visible = h > 0.002;
    this.vLiq.position.set(VX, VBASE + 0.01 + h / 2, VZ); this.vLiq.scale.set(0.068, Math.max(0.001, h), 0.068);
    if (this.variant === 2) this.clouds[0].m.position.x = drift(2, this.rt > -LEAD && this.state === 'play' && this.t0 >= 0 ? this.rt : 0);
  }
  idleTick() { this._draw(); }
  busy() { return false; }
  aimTargets() { return []; }

  // ------------------------------------------------------------------ a scripted player
  // A goblet in each hand. Each hand watches the drops on its side: once it notices a drop swelling (a moment late, by
  // skill) it moves its goblet under where the drop will fall, level, with an error; once it thinks its goblet is at the
  // line it holds it back out of the rain. When the rain is over (or both are full) it pours: the left goblet first, lip
  // over the vase's mouth, tipping fast and then to a trickle near the line, and tipping back when the level looks right.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), S = {}; for (const key in BOT) S[key] = Math.max(0, bySkill(skill, BOT[key]));
    const day = 0.7 + 0.6 * rnd(); S.pos *= day; S.react *= day; S.level *= day;
    const sides = ['left', 'right'], cupOf = { left: this.items[0], right: this.items[1] };
    await Promise.all(sides.map(s => d.grab(s, cupOf[s], this.kit.toWorld([s === 'left' ? -0.2 : 0.2, 1.1, 0.0]))));
    const hands = sides.map(s => d.hand(s)), q0 = this.rootQ;
    const st = sides.map((s, i) => ({ side: s, sx: i ? 1 : -1, it: cupOf[s], c: this.kit.toLocal(cupOf[s].position), a: 0, want: Math.round(LINE + (skill < 0.4 ? 2 + 2 * rnd() : g() * S.count)), seen: 0, noise: new Map() }));
    const target = this.vl + g() * S.level;
    let pourer = 0, latch = false;
    const seenAt = new Map(), hist = [];
    await d.custom('right', (h, t, dt) => {
      if (!alive()) return true;
      const rt = this.rt, raining = rt < this.rainEnd;
      hist.push([t, this.vase]); while (hist.length > 2 && hist[1][0] <= t - S.prt) hist.shift();
      const seen = hist[0][1];
      for (const o of this.live) if (!seenAt.has(o.d)) seenAt.set(o.d, t + S.react * (0.7 + 0.6 * rnd()));
      const full = st.every(s => s.it.fill >= Math.min(s.want, BRIM));
      const pourTime = latch = latch || !raining || (skill >= 0.5 && full);   // once pouring, keep pouring
      st.forEach((s, i) => {
        const hh = hands[i];
        if (hh.held !== s.it) return;
        let goal = null, a = 0;
        if (!pourTime) {
          // the next drop on my side that I have noticed and that is still above my goblet
          const mine = this.live.filter(o => seenAt.get(o.d) <= t && (o.x < 0) === (s.sx < 0) && o.prevY > 1.0).sort((x, y) => x.d[0] - y.d[0])[0];
          if (mine && s.it.fill < s.want) {
            if (!s.noise.has(mine.d)) s.noise.set(mine.d, [g() * S.pos, g() * S.pos]);
            const [ex, ez] = s.noise.get(mine.d), when = this.rt < mine.d[0] ? mine.d[0] : null;
            const rx = when != null && this.variant === 2 ? mine.x + S.read * (this.spout(mine.d, mine.d[0]).x - mine.x) : mine.x;
            goal = new V3(rx + ex, 1.12 - RIM, mine.z + ez);
          } else goal = new V3(s.sx * 0.26, 1.02, -0.02 + (s.it.fill >= s.want ? 0.05 : -0.18));
        } else if (i === pourer && s.it.fill > 0.001) {
          // pour: lip over the mouth, tip past the pouring point, ease off near the line, tip back at the level they want
          const th0 = pourStart(s.it.fill), lead = S.comp * S.prt * Math.max(0.6, s.it.pouring);
          const remaining = target - seen - lead;
          const wantA = remaining <= 0 ? 0 : th0 + (remaining < S.slow ? 0.07 : 0.4);
          const there = s.c.distanceTo(new V3(VX + s.sx * (Math.sin(s.a) * RIM + Math.cos(s.a) * CR), VBASE + VH + 0.07, VZ)) < 0.012;
          s.a += clamp(wantA - s.a, -6 * dt, there || wantA < s.a ? 2.5 * dt : 0);
          a = s.a;
          if (remaining <= 0 && s.a < 0.3) { s.done = true; pourer = 1; }
          goal = new V3(VX + s.sx * (Math.sin(a) * RIM + Math.cos(a) * CR) + g() * 0.0015, VBASE + VH + 0.07, VZ);
        } else {
          if (i === pourer && s.it.fill <= 0.001) pourer = 1;
          goal = new V3(s.sx * 0.24, 1.0, 0.04); s.a += clamp(-s.a, -6 * dt, 6 * dt);
        }
        if (i !== pourer || !pourTime) s.a += clamp(-s.a, -6 * dt, 6 * dt);
        a = s.a;
        const step = S.speed * dt, dv = goal.clone().sub(s.c), len = dv.length();
        s.c.addScaledVector(dv, len > step ? step / len : 1);
        const quat = q0.clone().multiply(rz(s.sx * a));
        hh.quat.copy(quat);
        hh.pos.copy(this.kit.toWorld(s.c.toArray())).sub(s.it.holdOffset.clone().applyQuaternion(quat));
        hh.aimPos.copy(hh.pos); hh.aimQuat.copy(hh.quat);
      });
      return false;
    });
    for (const s of sides) await d.set(s, 'grip', 0);
  }
}

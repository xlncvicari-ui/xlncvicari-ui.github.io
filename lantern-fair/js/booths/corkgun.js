// CORK GALLERY: a classic cork pop-gun shooting gallery. Pick up the wooden pop-gun (grip), pull the trigger: POP, a cork
// flies and tin targets flip down with a clank. Ten corks.
// Reloading is a real action: rack the knob at the back of the gun with your other hand (grab it, pull it back: click),
// or flick the thumb lever (A / X on the gun hand). Do neither and the gun clicks itself ready after 1.2 s, so a small
// kid can just keep pulling the trigger.
// Real-life trick: a cork gun shoots a little low and the cork slows down, so you aim at the top of the target, not the
// middle; you squeeze the trigger instead of jerking it; and you lead a moving duck so it swims into the cork.
// Here: the cork leaves at 22 m/s and really flies (gravity and air drag, so it drops ~10 cm by the back row and more on
// long shots). Hits are judged along the cork's path every physics step, so a fast cork never skips through a tin.
// Points: every tin that flips down pays its row's value: big ducks, owls and stars 10, little ducks 12, moons 13.
// A turn is capped at 99.
// ACE: hit the GOLD target. It is shy: a cork that whizzes past within 25 cm of it (a near miss) scares it into hiding
// for the rest of the turn. So you get one good try, and you pick your moment.
// Layouts: DUCK ROWS (two rows gliding opposite ways; the gold duck swims in the back row); OWL BARN (owls pop up in the
// barn's six windows on a fixed rhythm, the same for everyone, and a hit owl comes back fresh on its next turn at the
// window; the gold owl peeks out of the round loft window for a second every five); CAROUSEL DRUM (stars and moons on a
// slowly turning drum: they only count while they face you; a spinning gold sun sits on top).
// Bots (tests/sim.mjs): practised shooters rack the knob, casual ones use the thumb lever, young kids wait for the
// auto-reload, so all three reload paths get played.
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { Booth } from './base.js';
import { assist } from '../core/throw.js';

const V_CORK = 22, DRAG = 0.012, G = 9.81;                 // muzzle speed (m/s), air drag (1/m), gravity
const CORK_R = 0.009, CORK_HH = 0.011, CORK_M = 0.004;     // a real cork's size and weight (kg)
// Held like a real pistol: the barrel points exactly along the controller's pointing ray (the line Quest draws from the
// front of the controller, the way people point). The grip pose is tipped up along the handle, so a fixed pitch from it
// (the old -0.3 rad) never quite matched. Off the headset (tests, desktop) the grip is the pointing ray.
const aimRel = (game, h, out = new Q()) => game.input.mode === 'xr' && h?.connected ? out.copy(h.quat).invert().multiply(h.aimQuat).normalize() : out.identity();
const MUZZLE = new V3(0, 0.05, -0.285);                    // in the gun's own frame (barrel along -z)
const KNOB0 = new V3(0, 0.05, 0.085);                      // the cocking knob at the back (pulls back along +z)
const RACK = 0.065, RACK_ON = 0.042, RACK_R = 0.1;         // knob travel, how far it must go to cock, grab distance
const AUTO = 1.2;                                          // auto-reload after a shot (s)
const FLIP = 0.3;                                          // seconds for a tin to flip down
const SHY_R = 0.25;                                       // a cork this close to the gold (and not on it) scares it off
const CORKS = 10;
const lookQ = (dir, up = new V3(0, 1, 0)) => {
  const z = dir.clone().normalize().negate();
  let x = new V3().crossVectors(up, z); if (x.lengthSq() < 1e-8) x = new V3(1, 0, 0); x.normalize();
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V3().crossVectors(z, x), z));
};
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0), AZ = new V3(0, 0, 1);

// Layouts. rails: y, z, speed (m/s, + moves right), half length, how many tins, kind, hit radius, points; gold: which
// slot on that rail is the gold one. barn: windows (x, y), the owls' rhythm (period, how long each is up, the order they
// come up in, beat between them). drum: centre, radius, turn speed (rad/s), tiers. gold: the gold target's own spot.
const LAYOUTS = [
  { name: 'Duck Rows', rails: [
    { y: 1.1, z: -2.85, v: 0.3, hl: 1.05, n: 6, kind: 'duck', r: 0.085, pts: 10 },
    { y: 1.5, z: -3.2, v: -0.4, hl: 1.05, n: 6, kind: 'duckS', r: 0.068, pts: 12, gold: 3, goldR: 0.043 },
  ] },
  { name: 'Owl Barn', barn: { z: -3.0, xs: [-0.56, 0, 0.56], ys: [0.98, 1.46], r: 0.074, pts: 10, period: 6, dur: 2.4, order: [0, 4, 2, 5, 1, 3], beat: 1 },
    gold: { pop: true, x: 0, y: 1.95, at: 2.2, dur: 0.95, period: 5, r: 0.04 } },
  { name: 'Carousel Drum', drum: { x: 0, z: -3.25, R: 0.62, w: 0.28, tiers: [
    { y: 1.02, n: 8, kind: 'star', r: 0.082, pts: 10, a0: 0 },
    { y: 1.42, n: 6, kind: 'moon', r: 0.07, pts: 13, a0: Math.PI / 6 }] },
    gold: { sun: true, x: 0, y: 2.07, z: -2.74, r: 0.04 } },
];

export default class CorkGallery extends Booth {
  static info = {
    id: 'corkgun', name: 'Cork Gallery', icon: 'target',
    how: 'Pick up the pop-gun, pull the trigger. Rack the knob (or press A) to reload.', ace: 'Hit the shy gold target (a near miss scares it off)',
    items: CORKS, shell: { w: 3.2, d: 4.2 }, settleMax: 3, wrap: 1.0,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  // ------------------------------------------------------------------ build
  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.tg = [];                    // every target: { kind, r, pts, gold, motion..., down, gone, flipT, cur }
    this.inst = {};                  // kind -> InstancedMesh
    // a low painted backdrop with a soft felt strip where corks land
    k.box(3.0, 0.04, 1.4, [0, 0.12, -3.45], p.dark, { collide: true, mat: 'felt' });
    if (L.rails) this.buildRails(L.rails);
    if (L.barn) this.buildBarn(L.barn, L.gold);
    if (L.drum) this.buildDrum(L.drum, L.gold);
    this.makeInstances();
    // the gun is item 0; the base makes the corks after build() (items 1..10)
    this.corks = [];
    this.items.push(this.makeGun());
    this.gun.index = 0;
    this.loaded = true; this.reloadAt = 0; this.rack = null; this.kick = 0; this.heldT = 0;
    this.onStep(dt => this.step(dt));
    this.step(0);
    this.buildHarbor();
  }

  // ---- round six (looks only, no colliders): a painted harbour diorama past the back net (rows of scalloped wave
  // boards in sea blues, a sailing ship cutout, a lighthouse with a glowing lamp, a pier, gulls and clouds on wires, a
  // sky flat with a sun), a gallery marquee over the booth (striped valance, bulb board, a gilded shell crest), brass
  // and chevrons along the counter
  buildHarbor() {
    const k = this.kit, p = this.pal, C = c => new THREE.Color(c), tint = (c, i) => C(c).multiplyScalar(0.9 + (Math.abs(Math.round(i * 37)) % 10) / 70);
    const bz = -4.35, W = 3.6;
    // the sky flat with a sun, clouds on wires
    k.box(W, 2.7, 0.03, [0, 1.35, bz - 0.9], C(p.blue).lerp(C(p.white), 0.55), { ground: false, shade: 0 });
    k.box(W, 1.1, 0.035, [0, 2.15, bz - 0.89], C(p.blue).lerp(C(p.white), 0.3), { ground: false, shade: 0 });
    k.cyl(0.28, 0.28, 0.02, [-1.1, 2.2, bz - 0.86], p.yellow, { rot: [Math.PI / 2, 0, 0], seg: 22, glow: true, ground: false });
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5; k.box(0.045, 0.12, 0.012, [-1.1 + Math.cos(a) * 0.38, 2.2 + Math.sin(a) * 0.38, bz - 0.86], p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    for (const [x, y, z] of [[0.2, 2.35, bz - 0.7], [1.2, 2.1, bz - 0.75], [-0.4, 1.95, bz - 0.6]]) {
      k.cyl(0.004, 0.004, 2.7 - y, [x, (2.7 + y) / 2, z], p.dark, { seg: 3 });
      for (const [dx, dy, r] of [[-0.13, 0, 0.1], [0, 0.05, 0.14], [0.15, 0, 0.09]]) k.cyl(r, r, 0.025, [x + dx, y + dy, z], p.white, { rot: [Math.PI / 2, 0, 0], seg: 16, ground: false });
    }
    for (const [x, y] of [[0.65, 1.85], [0.85, 1.95], [-0.15, 2.5]]) for (const s of [-1, 1]) k.box(0.09, 0.012, 0.01, [x + s * 0.04, y + 0.015, bz - 0.55], p.dark, { rot: [0, 0, s * 0.45], ground: false });
    // a lighthouse on a rock on the left, a pier on the right
    k.sphere(0.4, [-1.35, 0.6, bz - 0.7], tint(p.stone, 2), { seg: 10, scale: [1.2, 0.7, 0.4] });
    k.lathe([[0.17, 0], [0.11, 1.15]], [-1.35, 0.8, bz - 0.7], p.white, { seg: 12 });
    for (let j = 0; j < 3; j++) k.cyl(0.162 - j * 0.02, 0.168 - j * 0.02, 0.13, [-1.35, 0.95 + j * 0.36, bz - 0.7], p.red, { seg: 12 });
    k.cyl(0.13, 0.13, 0.04, [-1.35, 1.97, bz - 0.7], p.dark, { seg: 12 });
    k.cyl(0.085, 0.085, 0.14, [-1.35, 2.06, bz - 0.7], p.bulb, { glow: true, seg: 10 });
    k.cone(0.13, 0.14, [-1.35, 2.2, bz - 0.7], p.red, { seg: 12 });
    for (let i = 0; i < 6; i++) k.cyl(0.035, 0.04, 0.9, [0.95 + i * 0.16, 0.45, bz - 0.55], p.wood, { seg: 6 });
    k.box(1.0, 0.05, 0.2, [1.35, 0.92, bz - 0.55], p.deck);
    for (let i = 0; i < 4; i++) { k.cyl(0.02, 0.02, 0.22, [0.95 + i * 0.27, 1.05, bz - 0.47], p.wood, { seg: 5 }); }
    k.box(0.95, 0.02, 0.02, [1.35, 1.12, bz - 0.47], p.cream);
    // the sailing ship cutout between them
    const sx = 0.15, sy = 1.18, sz = bz - 0.62;
    k.box(0.75, 0.16, 0.03, [sx, sy, sz], p.dark);
    k.box(0.85, 0.04, 0.035, [sx, sy + 0.09, sz], p.gold);
    for (let i = 0; i < 4; i++) k.cyl(0.02, 0.02, 0.005, [sx - 0.25 + i * 0.17, sy + 0.02, sz + 0.02], p.bulb2, { rot: [Math.PI / 2, 0, 0], seg: 8, glow: true });
    for (const [mx, mh] of [[-0.15, 0.7], [0.18, 0.85]]) {
      k.box(0.02, mh, 0.02, [sx + mx, sy + 0.1 + mh / 2, sz - 0.01], p.wood);
      for (let j = 0; j < 2; j++) k.box(0.26 - j * 0.06, 0.24, 0.012, [sx + mx, sy + 0.32 + j * 0.28, sz], p.cream, { ground: false });
      k.cone(0.05, 0.1, [sx + mx + 0.05, sy + 0.18 + mh, sz], p.red, { rot: [0, 0, -Math.PI / 2], seg: 3, scale: [1, 1, 0.12] });
    }
    // rows of scalloped wave boards, deepest blue at the back, on feet
    [[bz - 0.45, 1.08, p.blue], [bz - 0.25, 0.88, p.teal], [bz - 0.05, 0.68, p.blue]].forEach(([z, y, c], j) => {
      const n = 12;
      for (let i = 0; i < n; i++) k.cyl(W / n / 2, W / n / 2, 0.025, [-W / 2 + W / n * (i + 0.5) + (j % 2) * 0.1, y, z], tint(c, i + j * 5), { rot: [Math.PI / 2, 0, 0], seg: 12, scale: [1, 1, 0.6], ground: false });
      k.box(W, y, 0.025, [0, y / 2, z], tint(c, j), { ground: false });
      for (let i = 0; i < 6; i++) k.box(0.1, 0.012, 0.03, [-1.5 + i * 0.6 + j * 0.2, y + 0.02, z + 0.01], p.white, { ground: false });
    });
    // ---- the gallery marquee: posts with brass bands, a striped valance, a bulb board and a gilded shell crest
    const gz = -1.6, gx = 1.7, gh = 2.55;
    for (const s of [-1, 1]) {
      k.cyl(0.06, 0.07, gh, [s * gx, gh / 2, gz], p.post, { seg: 10 });
      k.cyl(0.1, 0.11, 0.1, [s * gx, 0.05, gz], p.trim, { seg: 10 });
      for (const y of [0.5, 1.2, 1.9]) k.cyl(0.075, 0.075, 0.035, [s * gx, y, gz], p.gold, { seg: 10 });
      for (let j = 0; j < 8; j++) k.sphere(0.017, [s * gx, 0.3 + j * 0.27, gz + 0.075], j % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
      k.cone(0.1, 0.24, [s * gx, gh + 0.3, gz], p.cloth1, { seg: 10 });
      k.sphere(0.025, [s * gx, gh + 0.44, gz], p.gold, { seg: 6 });
    }
    k.box(2 * gx + 0.2, 0.32, 0.08, [0, gh, gz], p.trim);
    for (const y of [-0.16, 0.16]) k.box(2 * gx + 0.24, 0.03, 0.09, [0, gh + y, gz], p.gold);
    for (let i = 0; i < 18; i++) k.sphere(0.02, [-gx + 0.08 + i * (2 * gx - 0.16) / 17, gh, gz + 0.05], i % 3 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    const nv = 12;
    for (let i = 0; i < nv; i++) { const x = -gx + (i + 0.5) * 2 * gx / nv, c = i % 2 ? p.cloth1 : p.cloth2; k.box(2 * gx / nv * 1.01, 0.12, 0.012, [x, gh - 0.22, gz + 0.03], c, { ground: false }); k.cyl(gx / nv, gx / nv, 0.012, [x, gh - 0.28, gz + 0.03], c, { rot: [Math.PI / 2, 0, 0], seg: 12, ground: false }); }
    const cy = gh + 0.36;
    for (let i = 0; i < 9; i++) { const a = Math.PI * (0.08 + i * 0.105); k.box(0.05, 0.3, 0.03, [Math.cos(a) * 0.15, cy + Math.sin(a) * 0.15, gz], i % 2 ? p.gold : p.yellow, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    k.cyl(0.07, 0.09, 0.05, [0, cy - 0.02, gz + 0.01], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 12, ground: false });
    k.sphere(0.035, [0, cy + 0.02, gz + 0.04], p.bulb2, { glow: true, seg: 8 });
    // ---- brass chevrons and studs along the counter front
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box(0.13, 0.022, 0.01, [-1.4 + i * 0.35 + s * 0.045, 0.82, -0.445], p.gold, { rot: [0, 0, s * 0.6] });
    for (let i = 0; i < 16; i++) k.sphere(0.008, [-1.5 + i * 0.2, 0.92, -0.405], p.gold, { seg: 4, ground: false });
  }

  // ---- Duck Rows: rails with bulbs, little duck houses at the ends, wave boards in front that hide the stems
  buildRails(rails) {
    const k = this.kit, p = this.pal;
    for (const r of rails) {
      const y0 = r.y - r.r - 0.17;
      k.box(2 * r.hl + 0.5, 0.05, 0.06, [0, y0, r.z], p.trim);
      k.box(2 * r.hl + 0.5, 0.012, 0.064, [0, y0 + 0.03, r.z], p.gold);
      for (let i = 0; i <= 12; i++) k.sphere(0.014, [-r.hl - 0.2 + i * (2 * r.hl + 0.4) / 12, y0 - 0.04, r.z + 0.035], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
      // waves (scalloped board) the ducks swim in: a real board, corks that hit it bounce off
      const wy = r.y - r.r * 0.86, wz = r.z + 0.06, n = 14, W = 2 * r.hl + 0.3;
      k.box(W, 0.12, 0.02, [0, wy - 0.06, wz], p.blue, { collide: true, mat: 'wood' });
      for (let i = 0; i < n; i++) k.cyl(W / n / 2, W / n / 2, 0.02, [-W / 2 + W / n * (i + 0.5), wy - 0.02, wz + 0.001], i % 2 ? p.blue : p.teal, { rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.45], seg: 12 });
      for (const s of [-1, 1]) {
        const x = s * (r.hl + 0.17);
        k.box(0.3, 0.4, 0.22, [x, r.y - 0.04, r.z], p.cloth1);
        k.cone(0.24, 0.16, [x, r.y + 0.24, r.z], p.trim, { seg: 4, rot: [0, Math.PI / 4, 0] });
        k.box(0.12, 0.17, 0.01, [x, r.y - 0.06, r.z + 0.115], p.dark);
        k.cyl(0.025, 0.03, y0, [x, y0 / 2, r.z], p.post, { seg: 8 });
      }
      const L = 2 * r.hl + 0.34, slots = r.n;
      for (let i = 0; i < slots; i++) {
        const gold = r.gold === i;
        this.tg.push({ kind: gold ? 'duckG' : r.kind, gold, r: gold ? r.goldR : r.r, pts: r.pts, rail: r, off: i * L / slots, hb: (gold ? r.goldR : r.r) * 0.9 + 0.14 });
      }
    }
  }

  // ---- Owl Barn: a barn front with six windows and a round loft window; owls lie flat behind the sills and pop up
  buildBarn(B, G0) {
    const k = this.kit, p = this.pal, z = B.z, ww = 0.27, wh = 0.27, r = B.r;
    const W = 1.85, H = 2.12, x0 = -W / 2, x1 = W / 2, front = z + 0.05;
    // facade: solid strips round the window openings (each a real collider, so corks bounce off the barn)
    const cols = B.xs.map(x => [x - ww / 2, x + ww / 2]);
    const rows = B.ys.map(y => [y - 1.3 * r - 0.005, y - 1.3 * r + wh]);
    const ys = [0.12, ...rows.flat(), H - 0.35];
    for (let j = 0; j < ys.length - 1; j++) {
      const ya = ys[j], yb = ys[j + 1], open = j % 2 === 1;
      if (!open) { k.box(W, yb - ya, 0.05, [0, (ya + yb) / 2, front], j === 0 ? p.cloth1 : p.red, { collide: true, mat: 'wood' }); continue; }
      const xs = [x0, ...cols.flat(), x1];
      for (let i = 0; i < xs.length - 1; i += 2) k.box(xs[i + 1] - xs[i], yb - ya, 0.05, [(xs[i] + xs[i + 1]) / 2, (ya + yb) / 2, front], p.red, { collide: true, mat: 'wood' });
      for (const [a, b] of cols) {
        k.box(b - a + 0.05, 0.03, 0.07, [(a + b) / 2, ya - 0.012, front + 0.01], p.white, {});
        k.box(b - a + 0.05, 0.03, 0.07, [(a + b) / 2, yb + 0.012, front + 0.01], p.white, {});
        for (const xx of [a, b]) k.box(0.03, yb - ya, 0.07, [xx, (ya + yb) / 2, front + 0.01], p.white, {});
      }
    }
    // the gable with the round loft window (built from wedges round a ring), white X braces on the lower panel
    const gy = H - 0.35, gh = 0.62;
    const gab = new THREE.Shape(); gab.moveTo(x0, gy); gab.lineTo(x1, gy); gab.lineTo(0, gy + gh); gab.closePath();
    const hole = new THREE.Path(); hole.absarc(G0.x, G0.y, 0.12, 0, Math.PI * 2, true); gab.holes.push(hole);
    const gg = new THREE.ExtrudeGeometry(gab, { depth: 0.05, bevelEnabled: false, curveSegments: 20 }); gg.translate(0, 0, front - 0.025);
    k.add(gg, [0, 0, 0], p.red, { collide: false });
    k.colBox(W, G0.y - 0.125 - gy, 0.05, [0, (G0.y - 0.125 + gy) / 2, front], null, 'wood');
    for (const s of [-1, 1]) k.colBox(0.45, 0.25, 0.05, [G0.x + s * (0.125 + 0.225), G0.y, front], null, 'wood');
    k.colBox(0.5, gy + gh - (G0.y + 0.125), 0.05, [G0.x, (gy + gh + G0.y + 0.125) / 2, front], null, 'wood');
    k.torus(0.125, 0.018, [G0.x, G0.y, front + 0.03], p.white, { seg: 24 });
    k.box(W + 0.12, 0.05, 0.08, [0, gy, front + 0.02], p.white, {});
    for (const s of [-1, 1]) k.box(Math.hypot(W / 2, gh) + 0.08, 0.06, 0.09, [s * W / 4, gy + gh / 2 + 0.03, front + 0.02], p.dark, { rot: [0, 0, -s * Math.atan2(gh, W / 2)], ground: false });
    for (const s of [-1, 1]) k.box(Math.hypot(W, ys[1] - 0.12) * 0.98, 0.04, 0.012, [0, (0.12 + ys[1]) / 2, front + 0.03], p.white, { rot: [0, 0, s * Math.atan2(ys[1] - 0.12, W)], ground: false });
    // sills inside (the owls lie on them) and a dark inside so the windows read as openings
    k.box(W - 0.1, H - 0.2, 0.04, [0, H / 2, z - 0.32], p.dark, { collide: true, mat: 'wood' });
    for (const y of B.ys) for (const x of B.xs) k.box(ww, 0.02, 0.3, [x, y - 1.3 * r - 0.012, z - 0.14], p.wood, {});
    k.box(0.26, 0.02, 0.3, [G0.x, G0.y - 1.3 * G0.r - 0.012, z - 0.14], p.wood, {});
    // the owls: each window has a place in the rhythm
    let i = 0;
    for (const y of B.ys) for (const x of B.xs) {
      const ord = B.order[i++];
      this.tg.push({ kind: 'owl', r, pts: B.pts, pop: { x, y, z, at: ord * B.beat, dur: B.dur, period: B.period }, hb: 1.3 * r });
    }
    this.tg.push({ kind: 'owlG', gold: true, r: G0.r, pts: 0, pop: { x: G0.x, y: G0.y, z, at: G0.at, dur: G0.dur, period: G0.period }, hb: 1.3 * G0.r });
  }

  // ---- Carousel Drum: a striped drum turning under a canopy, tins on two ledges, a gold sun on a post on top
  buildDrum(D, G0) {
    const k = this.kit, p = this.pal;
    const ys = D.tiers.map(t => t.y);
    k.colCyl(D.R - 0.06, 1.05, [D.x, 0.62 + 1.05 / 2, D.z], null, 'wood');
    const parts = [];
    const n = 16, h = 1.05;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, wd = 2 * Math.PI * (D.R - 0.06) / n;
      parts.push({ geom: new THREE.BoxGeometry(wd * 1.02, h, 0.02), color: i % 2 ? p.cloth1 : p.cloth2, pos: [Math.sin(a) * (D.R - 0.07), 0, Math.cos(a) * (D.R - 0.07)], rot: [0, a, 0] });
    }
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2; parts.push({ geom: new THREE.SphereGeometry(0.018, 8, 6), color: i % 2 ? p.bulb : p.bulb2, pos: [Math.sin(a) * (D.R - 0.04), h / 2 - 0.04, Math.cos(a) * (D.R - 0.04)], glow: true }); }
    this.drumMesh = new THREE.Mesh(merged(parts), this.game.material(0, 'vertex'));
    this.drumMesh.position.set(D.x, 0.62 + h / 2, D.z);
    this.root.add(this.drumMesh);
    // ledges the tins stand on (round, so they don't need to turn), the base and the canopy
    for (const t of D.tiers) k.torus(D.R - 0.02, 0.025, [D.x, t.y - t.r - 0.12, D.z], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 40 });
    k.cyl(D.R + 0.08, D.R + 0.12, 0.62, [D.x, 0.31, D.z], p.trim, { seg: 24, collide: true, mat: 'wood' });
    k.cyl(0.05, 0.05, 0.45, [D.x, 1.88, D.z], p.post, { seg: 8 });
    k.cone(D.R + 0.15, 0.32, [D.x, 1.83, D.z], p.cloth1, { seg: 16 });
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; k.sphere(0.022, [D.x + Math.sin(a) * (D.R + 0.13), 1.66, D.z + Math.cos(a) * (D.R + 0.13)], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 }); }
    // the sun's post
    k.cyl(0.012, 0.012, G0.y - 1.75, [G0.x, (G0.y + 1.75) / 2 - 0.08, G0.z - 0.02], p.metal, { seg: 6 });
    for (const t of D.tiers) for (let i = 0; i < t.n; i++) this.tg.push({ kind: t.kind, r: t.r, pts: t.pts, drum: D, y: t.y, a0: t.a0 + i / t.n * Math.PI * 2, hb: t.r + 0.12 });
    this.tg.push({ kind: 'sun', gold: true, r: G0.r, pts: 0, fixed: G0, hb: 0 });
  }

  // ------------------------------------------------------------------ target pictures (flat painted tin, facing +z)
  makeInstances() {
    const byKind = {};
    for (const t of this.tg) (byKind[t.kind] ||= []).push(t);
    for (const kind in byKind) {
      const list = byKind[kind], geo = this.targetGeo(kind, list[0].r, list[0].hb, list[0].rail?.v < 0);
      const m = new THREE.InstancedMesh(geo, this.game.material(0, 'vertex'), list.length);
      m.frustumCulled = false;
      list.forEach((t, i) => { t.mesh = m; t.idx = i; });
      this.root.add(m);
      this.inst[kind] = m;
    }
    for (const t of this.tg) { t.down = false; t.gone = false; t.flipT = -1; t.cur = { c: new V3(), n: new V3(0, 0, 1), up: false, hide: 0, spin: 0 }; }
  }
  targetGeo(kind, r, hb, mirror = false) {
    const p = this.pal, parts = [], gold = kind.endsWith('G') || kind === 'sun';
    const ext = (sh, z = 0, d = 0.008) => { const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 12 }); g.translate(0, 0, z - d / 2); return g; };
    const circ = (rr, x = 0, y = 0) => { const s = new THREE.Shape(); s.absarc(x, y, rr, 0, Math.PI * 2, false); return s; };
    const ell = (rx, ry, x = 0, y = 0) => { const s = new THREE.Shape(); s.absellipse(x, y, rx, ry, 0, Math.PI * 2, false, 0); return s; };
    const poly = pts => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); return s; };
    const add = (geom, color, glow = false) => parts.push({ geom, color, glow });
    const eye = (x, y, rr) => { add(ext(circ(rr * 1.9, x, y), 0.008, 0.004), p.white); add(ext(circ(rr, x, y), 0.011, 0.004), p.dark); };
    const bull = (rr, y = 0) => { add(ext(circ(rr, 0, y), 0.008, 0.004), p.white); add(ext(circ(rr * 0.62, 0, y), 0.011, 0.004), p.red); add(ext(circ(rr * 0.22, 0, y), 0.014, 0.004), p.white); };
    if (kind.startsWith('duck')) {
      const body = gold ? p.gold : kind === 'duck' ? p.yellow : p.white, wing = gold ? p.yellow : kind === 'duck' ? p.accent : p.blue;
      const f = mirror ? -r : r;       // ducks face the way their row swims
      add(ext(ell(1.15 * r, 0.72 * r, -0.08 * f, -0.12 * r)), body);
      add(ext(poly([[-1.05 * f, 0.05 * r], [-1.55 * f, 0.5 * r], [-1.35 * f, -0.2 * r]])), body);
      add(ext(circ(0.5 * r, 0.78 * f, 0.62 * r)), body);
      add(ext(poly([[1.15 * f, 0.7 * r], [1.62 * f, 0.56 * r], [1.15 * f, 0.44 * r]])), gold ? p.white : p.accent);
      add(ext(ell(0.45 * r, 0.27 * r, -0.5 * f, 0.02 * r), 0.006, 0.004), wing);
      eye(0.86 * f, 0.72 * r, 0.06 * r);
      bull(0.34 * r);
    } else if (kind.startsWith('owl')) {
      const body = gold ? p.gold : p.purple, face = gold ? p.yellow : p.cream;
      add(ext(ell(r, 1.15 * r, 0, -0.1 * r)), body);
      add(ext(poly([[-0.85 * r, 0.6 * r], [-0.6 * r, 1.25 * r], [-0.3 * r, 0.85 * r]])), body);
      add(ext(poly([[0.85 * r, 0.6 * r], [0.6 * r, 1.25 * r], [0.3 * r, 0.85 * r]])), body);
      add(ext(ell(0.86 * r, 0.6 * r, 0, 0.16 * r), 0.005, 0.004), face);
      add(ext(ell(0.55 * r, 0.42 * r, 0, -0.68 * r), 0.005, 0.004), face);
      for (const s of [-1, 1]) eye(s * 0.38 * r, 0.2 * r, 0.12 * r);
      add(ext(poly([[-0.1 * r, 0.02 * r], [0.1 * r, 0.02 * r], [0, -0.2 * r]]), 0.012, 0.004), gold ? p.white : p.gold);
      add(ext(circ(0.12 * r, 0, -0.1 * r), 0.014, 0.003), p.red);
    } else if (kind === 'star') {
      const pts = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.55 : r * 1.22; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
      add(ext(circ(r * 0.98), -0.003, 0.004), p.metal);
      add(ext(poly(pts)), p.yellow);
      bull(0.34 * r);
    } else if (kind === 'moon') {
      add(ext(circ(r)), p.blue);
      const s = new THREE.Shape(), a0 = Math.atan2(0.866, 0.15);
      s.absarc(0, 0, r * 0.97, Math.PI / 3, Math.PI * 5 / 3, false);
      s.absarc(0.35 * r, 0, 0.879 * r * 0.97, Math.PI * 2 - a0, a0, true);
      add(ext(s, 0.006, 0.004), p.cream);
      bull(0.3 * r);
    } else if (kind === 'sun') {
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; add(ext(poly([[Math.cos(a - 0.17) * r * 0.95, Math.sin(a - 0.17) * r * 0.95], [Math.cos(a) * r * 1.75, Math.sin(a) * r * 1.75], [Math.cos(a + 0.17) * r * 0.95, Math.sin(a + 0.17) * r * 0.95]]), -0.002), i % 2 ? p.gold : p.yellow); }
      add(ext(circ(r)), p.gold);
      add(ext(circ(r * 0.82), 0.004, 0.004), p.yellow);
      for (const s of [-1, 1]) add(ext(circ(r * 0.1, s * r * 0.32, r * 0.22), 0.008, 0.004), p.dark);
      add(ext(smile(r), 0.008, 0.004), p.red);
    }
    if (hb > 0) parts.push({ geom: new THREE.BoxGeometry(0.016, hb - r * 0.85, 0.01), color: p.dark, pos: [0, -r * 0.85 - (hb - r * 0.85) / 2, -0.006] });
    // a dark back so the tin reads from behind too (when it lies flipped)
    return merged(parts);
  }

  // ------------------------------------------------------------------ the pop-gun
  makeGun() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.BoxGeometry(0.032, 0.105, 0.042), color: p.wood, pos: [0, -0.035, 0.016], rot: [-0.28, 0, 0] },
      { geom: new THREE.BoxGeometry(0.04, 0.046, 0.15), color: p.wood, pos: [0, 0.035, -0.02] },
      { geom: new THREE.BoxGeometry(0.042, 0.012, 0.15), color: p.trim, pos: [0, 0.06, -0.02] },
      { geom: new THREE.CylinderGeometry(0.016, 0.016, 0.2, 14), color: p.red, pos: [0, 0.05, -0.185], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.019, 0.019, 0.018, 14), color: p.gold, pos: [0, 0.05, -0.28], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.018, 0.018, 0.012, 14), color: p.gold, pos: [0, 0.05, -0.1], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.006, 0.006, 0.06, 8), color: p.metal, pos: [0, 0.05, 0.065], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.02, 0.004, 4, 12, Math.PI), color: p.metal, pos: [0, -0.003, -0.03], rot: [0, Math.PI / 2, Math.PI] },
      { geom: new THREE.BoxGeometry(0.008, 0.026, 0.01), color: p.dark, pos: [0, 0.0, -0.032], rot: [0.3, 0, 0] },
      { geom: new THREE.BoxGeometry(0.012, 0.018, 0.012), color: p.gold, pos: [0, 0.07, -0.25] },
      { geom: new THREE.BoxGeometry(0.03, 0.008, 0.02), color: p.gold, pos: [0.024, 0.055, 0.03] },   // thumb lever (A / X)
      // round six: brass bands down the barrel, a bead sight, a brass butt plate, carved grip lines, side plates with
      // rivets, a tasselled cord from the grip
      ...[-0.13, -0.16, -0.22, -0.25].map(z => ({ geom: new THREE.CylinderGeometry(0.0172, 0.0172, 0.005, 14), color: p.gold, pos: [0, 0.05, z], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.SphereGeometry(0.005, 8, 6), color: p.cream, pos: [0, 0.071, -0.265] },
      { geom: new THREE.BoxGeometry(0.004, 0.008, 0.03), color: p.gold, pos: [0, 0.066, 0.04] },
      { geom: new THREE.BoxGeometry(0.034, 0.012, 0.044), color: p.gold, pos: [0, -0.086, 0.03], rot: [-0.28, 0, 0] },
      ...[-0.06, -0.04, -0.02, 0.0].map(y => ({ geom: new THREE.BoxGeometry(0.034, 0.003, 0.003), color: p.dark, pos: [0, y - 0.005, 0.016 + 0.28 * (y - 0.005) * -0.6 + 0.022], rot: [-0.28, 0, 0] })),
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.003, 0.03, 0.1), color: p.cloth1, pos: [s * 0.0215, 0.033, -0.02] })),
      ...[-1, 1].flatMap(s => [-0.06, 0.02].map(z => ({ geom: new THREE.SphereGeometry(0.003, 6, 4), color: p.gold, pos: [s * 0.023, 0.033, z] }))),
      { geom: new THREE.CylinderGeometry(0.0015, 0.0015, 0.07, 4), color: p.cloth1, pos: [0, -0.115, 0.05], rot: [0.3, 0, 0] },
      { geom: new THREE.ConeGeometry(0.007, 0.022, 6), color: p.red, pos: [0, -0.155, 0.062] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, 0.5], [
      { type: 'box', hx: 0.018, hy: 0.05, hz: 0.022, pos: new V3(0, -0.035, 0.016) },
      { type: 'box', hx: 0.02, hy: 0.025, hz: 0.075, pos: new V3(0, 0.035, -0.02) },
    ], { mat: 'wood', mass: 0.35 });
    const gun = this.item(t, { kind: 'popgun', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.1 });
    // the cocking knob (slides back when cocked) and the cork sitting in the muzzle when loaded
    this.knob = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 8), this.game.material(p.gold, 'gloss'));
    this.plug = new THREE.Mesh(new THREE.CylinderGeometry(CORK_R * 0.95, CORK_R * 0.8, 0.02, 10).rotateX(Math.PI / 2), this.game.material(p.cream, 'matte'));
    this.plug.position.copy(MUZZLE).add(new V3(0, 0, -0.004));
    t.mesh.add(this.knob); t.mesh.add(this.plug);
    this.gun = gun;
    return gun;
  }
  makeItem(i) {
    const geo = new THREE.CylinderGeometry(CORK_R * 0.82, CORK_R, CORK_HH * 2, 10);
    const t = this.kit.thing(geo, this.pal.cream, [0, 1, 0], { type: 'cyl', r: CORK_R, hh: CORK_HH }, { mat: 'wood', mass: CORK_M, ccd: true, linDamp: 0, angDamp: 1.5, look: 'matte' });
    const c = this.item(t, { kind: 'cork', radius: CORK_R, settleTime: 0.25 });
    this.corks.push(c);
    return c;
  }
  // the gun's tray: a little stand with a cork box showing the corks you have left
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal;
    k.cyl(0.025, 0.03, 0.9, [0, 0.45, 0], p.post, { seg: 8 });
    k.box(0.24, 0.03, 0.16, [0, 0.915, 0], p.wood);
    k.box(0.24, 0.035, 0.012, [0, 0.945, 0.074], p.trim); k.box(0.24, 0.035, 0.012, [0, 0.945, -0.074], p.trim);
    k.box(0.06, 0.05, 0.03, [0, 0.955, 0.0], p.cloth1);
    k.commit();
    const cm = new THREE.InstancedMesh(new THREE.CylinderGeometry(CORK_R * 0.82, CORK_R, CORK_HH * 2, 10), this.game.material(this.pal.cream, 'matte'), CORKS);
    const m = new THREE.Matrix4();
    for (let i = 0; i < CORKS; i++) cm.setMatrixAt(i, m.makeTranslation(-0.1 + (i % 5) * 0.05, 0.942, i < 5 ? 0.035 : -0.035));
    cm.frustumCulled = false;
    g.add(cm);
    this.corkBox = cm;
    return g;
  }
  slotPos(i, n) {
    if (i === 0) return this.tray.localToWorld(new V3(0, 1.06, 0));
    return this.tray.localToWorld(new V3(0, 0.45, 0));          // corks wait out of sight inside the stand's post (the box shows them)
  }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }

  // corks are never picked up by hand (the gun loads them); the gun can't be snatched from the hand holding it
  grabbable(it, h) {
    if (it.kind === 'cork') return false;
    if (it.state === 'held') return false;
    return super.grabbable(it, h);
  }
  pointedItem(h) {
    const g = this.gun;
    if (g.state !== 'rest') return null;
    const to = g.position.clone().sub(h.aimPos), along = to.dot(h.aimDir);
    if (along < 0 || along > 4) return null;
    return to.addScaledVector(h.aimDir, -along).length() < 0.15 ? g : null;
  }

  setup() {
    this.items.forEach((it, i) => { it.index = i; });
    this.gun.rest(this.slotPos(0, this.items.length), this.restQuat());
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = this.game.phys.time;
    this.loaded = true; this.reloadAt = 0; this.rack = null; this.kick = 0; this.heldT = 0; this.knobZ = 0;
    this.hits = []; this.detail = ''; this.goldTried = false;
    for (const t of this.tg) { t.down = false; t.gone = false; t.flipT = -1; t.cycle = -1; }
    for (const c of this.corks) c.hitT = null;
    this.step(0);
  }
  galleryTime() { return this.game.phys.time - (this.t0 || 0); }
  busy() { return this.tg.some(t => t.flipT >= 0 && t.flipT < FLIP); }

  // ------------------------------------------------------------------ where every target is (booth-local), at gallery time s
  pose(t, s, out = { c: new V3(), n: new V3(), up: false, hide: 0, spin: 0 }) {
    out.n.set(0, 0, 1); out.hide = 0; out.spin = 0;
    if (t.rail) {
      const r = t.rail, L = 2 * r.hl + 0.34, u = ((t.off + r.v * s) % L + L) % L;
      out.c.set(-r.hl - 0.17 + u, r.y, r.z);
      out.up = u > 0.16 && u < L - 0.16;
    } else if (t.pop) {
      const P = t.pop, c = ((s - P.at) % P.period + P.period) % P.period;
      const rise = c < P.dur ? clamp(Math.min(c / 0.16, (P.dur - c) / 0.16), 0, 1) : 0;
      out.c.set(P.x, P.y, P.z); out.hide = 1 - rise; out.up = rise > 0.7;
      out.cycle = Math.floor((s - P.at) / P.period);
    } else if (t.drum) {
      const D = t.drum, a = t.a0 + D.w * s;
      out.n.set(Math.sin(a), 0, Math.cos(a));
      out.c.set(D.x + D.R * out.n.x, t.y, D.z + D.R * out.n.z);
      out.up = out.n.z > 0.45;
    } else {
      const F = t.fixed;
      out.c.set(F.x, F.y, F.z); out.up = true; out.spin = s * 1.6;
    }
    return out;
  }

  // ------------------------------------------------------------------ 120 Hz: targets move and flip, corks fly and hit
  step(dt) {
    const s = this.galleryTime() + dt;
    const m = new THREE.Matrix4(), qf = new Q(), qx = new Q(), qs = new Q(), hv = new V3(), pl = new V3(), one = new V3(1, 1, 1);
    for (const t of this.tg) {
      if (t.flipT >= 0) t.flipT += dt;
      const P = this.pose(t, s, t.cur);
      // a pop-up owl that was hit comes back as a fresh owl on its next turn at the window
      if (t.pop && !t.gold && t.down && P.cycle !== t.cycle && P.hide > 0.99) { t.down = false; t.flipT = -1; }
      if (t.pop) t.curCycle = P.cycle;
      const fk = (t.down || t.gone) ? clamp(t.flipT / FLIP, 0, 1) : 0, hide = Math.max(fk, P.hide, t.gone && t.pop ? 1 : 0);
      qf.setFromAxisAngle(AY, Math.atan2(P.n.x, P.n.z));
      qx.setFromAxisAngle(AX, -hide * Math.PI / 2);
      qs.setFromAxisAngle(AZ, P.spin);
      hv.set(0, -t.hb, 0);
      pl.copy(hv).negate().applyQuaternion(qx).add(hv).applyQuaternion(qf).add(P.c);
      t.mesh.setMatrixAt(t.idx, m.compose(pl, qf.multiply(qx).multiply(qs), one));
    }
    for (const k in this.inst) this.inst[k].instanceMatrix.needsUpdate = true;
    if (this.drumMesh) this.drumMesh.rotation.y = this.L.drum.w * s;

    // corks in flight: air drag, then judge the path from here to where this step takes them
    for (const c of this.corks) {
      if (c.state !== 'flying' || c.hitT) continue;
      const b = c.body, lv = b.linvel(), V = Math.hypot(lv.x, lv.y, lv.z);
      if (!Number.isFinite(V)) continue;
      const k = Math.max(0, 1 - DRAG * V * dt);
      b.setLinvel({ x: lv.x * k, y: lv.y * k, z: lv.z * k }, true);
      const bt = b.translation();
      const w0 = new V3(bt.x, bt.y, bt.z), w1 = w0.clone().add(new V3(lv.x * k, lv.y * k - G * dt, lv.z * k).multiplyScalar(dt));
      const p0 = this.kit.toLocal(w0), p1 = this.kit.toLocal(w1);
      let best = null;
      for (const t of this.tg) {
        if (t.down || t.gone || !t.cur.up) continue;
        const n = t.cur.n, s0 = p0.clone().sub(t.cur.c).dot(n), s1 = p1.clone().sub(t.cur.c).dot(n);
        if (!(s0 >= 0 && s1 < 0)) continue;
        const f = s0 / (s0 - s1), x = p0.clone().lerp(p1, f), d = x.distanceTo(t.cur.c);
        if (d <= t.r + CORK_R * 0.5 && (!best || f < best.f)) best = { t, f, x, hit: true };
        else if (t.gold && d < SHY_R && (!best || f < best.f)) best = { t, f, x, hit: false };
      }
      if (!best) continue;
      if (best.hit) this.knock(best.t, c, best.x);
      else this.scare(best.t, c);
    }
  }

  knock(t, c, xl) {
    t.down = true; t.flipT = 0; t.cycle = t.curCycle; c.hitT = t;
    // the cork bounces back off the tin
    const nW = t.cur.n.clone().applyQuaternion(this.rootQ), lv = c.body.linvel(), v = new V3(lv.x, lv.y, lv.z);
    v.addScaledVector(nW, -1.35 * v.dot(nW)).multiplyScalar(0.3);
    c.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
    const at = this.kit.toWorld(xl), pop = this.kit.toWorld(t.cur.c.clone().add(new V3(0, t.r + 0.16, 0.05)));
    this.game.audio?.play('tin', { pos: at, strength: 0.9 });
    for (const h of this.game.input.hands) if (h.held === this.gun) h.pulse(0.3, 30);
    if (t.gold) {
      this.hits.push('GOLD');
      this.makeAce(pop);
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
    } else {
      this.hits.push(t.kind);
      this.award(t.pts, '', pop);
      this.game.fx?.burst?.('sparkle', at, this.pal.gold, 0.6);
    }
  }
  // a near miss: the gold one ducks away for the rest of the turn
  scare(t, c) {
    if (t.gone) return;
    t.gone = true; t.flipT = 0; this.goldTried = true;
    const at = this.kit.toWorld(t.cur.c);
    this.game.audio?.play('squeak', { pos: at });
    this.game.fx?.say?.(t.kind === 'owlG' ? 'Whoo! The gold owl hid.' : t.kind === 'sun' ? 'The gold sun ducked away!' : 'The gold duck dived!', this.kit.toWorld(t.cur.c.clone().add(new V3(0, 0.3, 0.1))));
    this.log.push({ ev: 'shy', t: this.turnTime });
  }

  // every frame, before the hands are read and again after a fresh pick-up: the barrel follows the pointing ray
  _hands(now) { this._aimHold(); super._hands(now); this._aimHold(); }
  _aimHold() { const g = this.gun; if (g?.hand && (g.state === 'held' || g.state === 'fetch')) aimRel(this.game, g.hand, g.holdQuat); }
  // ------------------------------------------------------------------ per frame: holding, firing, reloading
  tick(dt) {
    const g = this.gun, h = g.hand;
    if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 7);
    if (g.state === 'held' && h) {
      // picked up with the trigger: it stays in the hand, so the trigger is free to fire (squeeze the grip to put it down)
      if (h.holdBtn === 'trigger') h.holdBtn = 'grip';
      this.heldT += dt;
      if (this.state === 'play' && this.heldT > 0.12 && h.down('trigger')) this.fire(h);
      if (this.state === 'play' && h.down('a')) this.cock('thumb');
    } else this.heldT = 0;
    // racking the knob with the other hand
    if (g.state === 'held' && h && this.state === 'play') {
      const q = g.to.q, knob0 = KNOB0.clone().applyQuaternion(q).add(g.to.p), back = AZ.clone().applyQuaternion(q);
      if (!this.rack) {
        for (const o of this.game.input.hands) {
          if (o === h || o.held || !o.connected) continue;
          const btn = o.down('grip') ? 'grip' : o.down('trigger') ? 'trigger' : null;
          if (btn && o.holdPoint().distanceTo(knob0.clone().addScaledVector(back, this.knobZ)) < RACK_R) {
            this.rack = { hand: o, btn, start: o.holdPoint().sub(knob0).dot(back) - this.knobZ, z: this.knobZ, clicked: this.loaded };
            o.pulse(0.25, 15); this.game.audio?.play('pick', { pos: knob0 });
          }
        }
      }
      if (this.rack) {
        const o = this.rack.hand;
        const z = clamp(o.holdPoint().sub(knob0).dot(back) - this.rack.start, 0, RACK);
        if (Math.floor(z / 0.02) > Math.floor(this.rack.z / 0.02)) o.pulse(0.12, 10);
        this.rack.z = z;
        if (z >= RACK_ON && !this.rack.clicked) { this.rack.clicked = true; this.cock('rack', o); }
        if (o.up(this.rack.btn) || !o.connected) this.rack = null;
      }
    } else this.rack = null;
    // nobody reloaded: it clicks itself ready
    if (this.state === 'play' && !this.loaded && this.turnTime >= this.reloadAt && this.corksLeft() > 0) this.cock('auto');
    const want = this.rack ? Math.max(this.rack.z, this.loaded ? RACK : 0) : this.loaded ? RACK : 0;
    this.knobZ += (want - this.knobZ) * Math.min(1, dt * (this.rack ? 60 : want > this.knobZ ? 14 : 40));
    this._show();
  }
  idleTick(dt) { if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 7); this._show(); }
  corksLeft() { return this.info.items - this.used - (this.loaded ? 1 : 0); }
  cock(how, hand = null) {
    if (this.loaded || this.corksLeft() <= 0 || this.state !== 'play') return;
    this.loaded = true;
    const at = this.gun.position;
    this.game.audio?.play('tick', { pos: at, strength: 0.6 });
    if (how !== 'auto') this.game.audio?.play('creak', { pos: at, strength: 0.25 });
    if (this.gun.hand) this.gun.hand.pulse(how === 'auto' ? 0.15 : 0.35, 20);
    if (hand) hand.pulse(0.45, 25);
    this.log.push({ ev: 'load', how, t: this.turnTime });
  }
  fire(h) {
    const g = this.gun, q = g.to.q.clone(), dir = new V3(0, 0, -1).applyQuaternion(q);
    const muz = MUZZLE.clone().applyQuaternion(q).add(g.to.p).addScaledVector(dir, 0.016);
    if (!this.loaded) {
      this.game.audio?.play('tick', { pos: muz, strength: 0.25 }); h.pulse(0.08, 10);
      return;
    }
    const c = this.corks.find(x => x.state === 'rest');
    if (!c) { this.loaded = false; return; }
    let v = dir.clone().multiplyScalar(V_CORK);
    const lvl = this.player?.settings?.assist || 'off';
    if (lvl !== 'off') v = assist(muz, v, this.aimTargets(), lvl);
    c.hitT = null;
    this.launch(c, muz, v, new Q().setFromUnitVectors(AY, dir), null);
    this.loaded = false; this.reloadAt = this.turnTime + AUTO; this.kick = 1;
    this.game.audio?.play('pop', { pos: muz, strength: 0.85 });
    this.game.fx?.burst?.('dust', muz, this.pal.white, 0.45);
    h.pulse(0.85, 55);
  }
  afterPhysics() {
    super.afterPhysics();
    const g = this.gun;
    if (g.state === 'held' && this.kick > 0) {
      const k = this.kick * this.kick;
      g.obj.quaternion.multiply(new Q().setFromAxisAngle(AX, 0.22 * k));
      g.obj.position.add(AZ.clone().applyQuaternion(g.obj.quaternion).multiplyScalar(0.025 * k));
    }
  }
  _show() {
    this.knob.position.copy(KNOB0).add(new V3(0, 0, this.knobZ));
    this.plug.visible = !!this.loaded;
    if (this.corkBox) this.corkBox.count = this.state === 'idle' ? CORKS : clamp(this.corksLeft(), 0, CORKS);
  }

  afterThrow(item) {
    if (item.kind !== 'cork') return;
    if (!item.hitT) this.hits.push('miss');
    this.toTray(item);
    const tins = this.hits.filter(x => x !== 'miss' && x !== 'GOLD').length;
    this.detail = `${tins} tin${tins === 1 ? '' : 's'}${this.ace ? ' + GOLD' : ''} with ${this.used} cork${this.used === 1 ? '' : 's'}`;
    const regLeft = this.tg.some(t => !t.gold && !t.down && !t.pop), gold = this.tg.find(t => t.gold);
    const flying = this.corks.some(c => c.state === 'flying');
    if (this.ace) this.clear();
    else if (this.used >= this.info.items && !flying) this.clear();
    else if (!regLeft && !this.L.barn && (!gold || gold.down || gold.gone) && !flying) this.clear();
  }
  finish() {
    const g = this.gun;
    if (g.hand) { g.hand.held = null; g.hand.holdBtn = null; }
    this.toTray(g); this.rack = null;
    super.finish();
  }
  aimTargets() { return this.tg.filter(t => !t.down && !t.gone && t.cur.up).map(t => this.kit.toWorld(t.cur.c)); }

  // ------------------------------------------------------------------ a scripted shooter, through the hand driver
  // Picks up the gun, picks a tin that will be in front of it, tracks it (leading a moving one by the cork's flight time),
  // squeezes, reloads (practised players rack the knob with the other hand, casual ones flick the thumb lever, young kids
  // wait for the auto click). Aim error, timing error and how long they settle grow for less practised shooters. They
  // take one try at the gold when it comes round well placed (it's shy).
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd), sx = this.side || 1;
    const gs = sx === -1 ? 'left' : 'right', os = gs === 'left' ? 'right' : 'left';
    const P = {
      aim: bySkill(skill, [0.034, 0.02, 0.0115]), lead: bySkill(skill, [0.16, 0.08, 0.025]), hold: bySkill(skill, [0.75, 0.55, 0.42]),
      shake: bySkill(skill, [0.006, 0.0035, 0.0012]), gold: bySkill(skill, [0.45, 0.7, 0.95]),
      reload: skill >= 0.75 ? 'rack' : skill >= 0.45 ? 'thumb' : 'auto',
    };
    const handAt = this.kit.toWorld([sx * 0.1, 1.38, this.line - 0.36]);
    const holdInv = new Q();                               // the barrel is the pointing ray (see aimRel)
    await d.grab(gs, this.gun, handAt);
    const gh = d.hand(gs), oh = d.hand(os);
    while (alive() && this.used < this.info.items) {
      if (!this.loaded) {
        if (this.corksLeft() <= 0) break;
        if (P.reload === 'rack') {
          const q = this.gun.to.q, knob = KNOB0.clone().applyQuaternion(q).add(this.gun.to.p), back = AZ.clone().applyQuaternion(q);
          const toHand = w => w.clone().sub(oh.holdOffset.clone().applyQuaternion(oh.quat));
          await d.move(os, toHand(knob.clone().addScaledVector(back, 0.01)), 0.3);
          await d.set(os, 'grip', 1);
          await d.move(os, toHand(knob.clone().addScaledVector(back, RACK + 0.01)), 0.16);
          await d.set(os, 'grip', 0);
          await d.move(os, this.kit.toWorld([-sx * 0.25, 1.05, this.line + 0.1]), 0.25);
        } else if (P.reload === 'thumb') { await d.set(gs, 'a', 1); await d.wait(gs, 0.05); await d.set(gs, 'a', 0); }
        let w = 0; while (!this.loaded && alive() && w < 2.5) { await d.wait(gs, 0.05); w += 0.05; }
        if (!this.loaded) break;
      }
      const plan = this.pickShot(skill, rnd, P, handAt);
      if (!plan) { await d.wait(gs, 0.15); continue; }
      const eYaw = g() * P.aim, ePitch = g() * P.aim, eT = g() * P.lead * (plan.t.rail || plan.t.drum ? 1 : 0.4);
      const ph = [rnd() * 6.3, rnd() * 6.3];
      let fired = false;
      await d.custom(gs, (h, t) => {
        if (!alive()) return true;
        const sNow = this.galleryTime();
        const fireAt = Math.max(plan.fire, sNow);
        const aim = this.solveAim(handAt, plan.t, fireAt, eT);
        if (aim) {
          const dir = aim.dir.clone().applyAxisAngle(AY, eYaw + P.shake * Math.sin(5.1 * t + ph[0]));
          const right = new V3().crossVectors(dir, AY).normalize();
          dir.applyAxisAngle(right, ePitch + P.shake * Math.sin(4.3 * t + ph[1]));
          h.quat.copy(lookQ(dir)).multiply(holdInv);
        }
        h.pos.copy(handAt); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        if (t >= P.hold * 0.6 && sNow >= plan.fire - 1 / 120) { h.trigger = 1; fired = true; return true; }
        return t > P.hold + 4;
      });
      await d.wait(gs, 2 / 72);
      await d.set(gs, 'trigger', 0);
      if (!fired) continue;
      await d.wait(gs, 0.12 + rnd() * 0.15);
    }
    let w = 0; while (this.corks.some(c => c.state === 'flying') && w < 4) { await d.wait(gs, 0.1); w += 0.1; }
    await d.set(gs, 'grip', 0);
  }
  // pick what to shoot next and when (gallery time): the gold if it will be up and well placed soon (once), else a tin
  pickShot(skill, rnd, P, handAt) {
    const s0 = this.galleryTime() + P.hold, ok = (t, s) => {
      const tf = this.flightTime(handAt, t, s);
      const a = this.pose(t, s + tf), b = this.pose(t, s + tf + 0.12);
      return a.up && b.up && Math.abs(a.c.x) < (t.gold ? 0.5 : 0.85) && (!t.drum || a.n.z > 0.6);
    };
    const win = (t, span) => { for (let s = s0; s <= s0 + span; s += 0.05) if (ok(t, s)) return s; return null; };
    const gold = this.tg.find(t => t.gold && !t.down && !t.gone);
    if (gold && !this.goldTried) {
      const s = win(gold, skill > 0.5 ? 2.6 : 1.2);
      if (s != null) { this.goldTried = true; if (rnd() < P.gold) return { t: gold, fire: s }; }
    }
    const opts = [];
    for (const t of this.tg) { if (t.gold || t.down) continue; const s = win(t, 1.0); if (s != null) opts.push({ t, fire: s }); }
    if (!opts.length) return null;
    opts.sort((a, b) => a.fire - b.fire);
    const pool = opts.filter(o => o.fire <= opts[0].fire + 0.4);
    return pool[Math.floor(rnd() * pool.length)];
  }
  flightTime(handAt, t, s) {
    const c = this.kit.toWorld(this.pose(t, s).c);
    const dx = c.distanceTo(handAt);
    return (Math.exp(DRAG * dx) - 1) / (DRAG * V_CORK);      // v(x) = V e^(-DRAG x) under quadratic drag
  }
  // the barrel direction from a hand at `handAt` that puts the cork on target t, fired at gallery time sFire
  solveAim(handAt, t, sFire, eT = 0) {
    let tf = this.flightTime(handAt, t, sFire), target = null, nW = null;
    let dir = null, aim = null;
    for (let k = 0; k < 4; k++) {
      const P = this.pose(t, sFire + tf + eT);
      target = this.kit.toWorld(P.c); nW = P.n.clone().applyQuaternion(this.rootQ);
      if (!aim) { aim = target.clone(); dir = target.clone().sub(handAt).normalize(); }
      const q = lookQ(dir), muz = MUZZLE.clone().applyQuaternion(q).add(handAt);
      const hit = this.predict(muz, dir.clone().multiplyScalar(V_CORK), target, nW);
      if (!hit) break;
      tf = hit.t;
      aim.add(target.clone().sub(hit.p));
      dir = aim.clone().sub(muz).normalize();
    }
    return dir ? { dir, tf } : null;
  }
  // the cork's flight as step() flies it: drag, gravity; where it crosses the target's face
  predict(p0, v0, target, nW) {
    const p = p0.clone(), v = v0.clone(), dt = 1 / 120;
    let s0 = p.clone().sub(target).dot(nW);
    for (let i = 0; i < 120; i++) {
      v.multiplyScalar(Math.max(0, 1 - DRAG * v.length() * dt));
      v.y -= G * dt;
      const q = p.clone().addScaledVector(v, dt), s1 = q.clone().sub(target).dot(nW);
      if (s0 >= 0 && s1 < 0) return { p: p.clone().lerp(q, s0 / (s0 - s1)), t: (i + s0 / (s0 - s1)) * dt };
      p.copy(q); s0 = s1;
    }
    return null;
  }
}

// the sun's smile (a thin arc band)
function smile(r) {
  const s = new THREE.Shape();
  s.absarc(0, -0.02 * r, r * 0.42, Math.PI * 1.2, Math.PI * 1.8, false);
  s.absarc(0, -0.02 * r, r * 0.3, Math.PI * 1.8, Math.PI * 1.2, true);
  return s;
}

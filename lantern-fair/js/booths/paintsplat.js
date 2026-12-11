// PAINT SPLAT: a chrome Art Deco paintball marker and a little resort street of stepped Deco walls. Robot cut-outs pop
// up from behind the walls; splat them with paint. Waving tourist-bot cut-outs (sun hats, striped shirts, one arm up)
// pop up too: don't paint the tourists.
// Cocking is the real thing: hold the marker in one hand (grip) and pump the slide under the barrel with the other
// (grab it, pull it back, push it forward: clack-clack). Then the trigger fires one paint ball. One-handed players can
// press A / X on the marker hand for a slow thumb cock, and a marker left alone cocks itself after 1.6 s, so a small
// child can just keep pulling the trigger (slower, but it works).
// The ball is slow and you can watch it fly: 12 m/s in Mars gravity (3.71 m/s2), so it drops about 15 cm by the back
// walls. Aim a touch high on the far ones. Hits are judged along the ball's path every physics step. Splats stay where
// they land, on the robots, the walls and the street, for the rest of the turn.
// Real-life trick (paintball): pump with the support hand without taking the marker off the target, so the next shot is
// already lined up; squeeze, don't jerk; and pick your shots, because the hopper is small.
// The round: 32 s from the moment you pick the marker up, twelve paint balls, the same pop-up pattern every turn.
// Points: 7 a robot (each robot counts once), a tourist painted costs 5. A turn is capped at 99.
// ACE: splat the GOLD robot, a little one. It pops up once, about 20 s in (a chime warns you; the street goes quiet just
// before), for under a second: keep a ball in the hopper and the marker cocked for it.
// Layouts: 0 Deco Walls (six stepped walls at three depths: the cut-outs rise behind them); 1 Sliding Doors (tall chrome
// pillars: the cut-outs slide out sideways and back); 2 Balcony (a low wall close by and a high balcony far back).
import { THREE, V3, Q, clamp, rng } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { velForSpeed } from '../core/throw.js';

const ROUND = 32, BALLS = 12, PER = 7, OOPS = 5, GOLD_T = 20;
const V_BALL = 12, G_MARS = 3.71, BALL_R = 0.017;
const PUMP0 = new V3(0, -0.005, -0.16), PUMP_TRAVEL = 0.07, PUMP_BACK = 0.045, PUMP_R = 0.1;   // the slide, in the marker's frame
const MUZZLE = new V3(0, 0.035, -0.33);
const THUMB = 0.6, AUTO = 1.6;                       // thumb cock time, self-cock after this long uncocked (s)
const GOLD_S = 0.45, GOLD_UP = 0.9, GOLD_V = 0.9;   // the gold robot: a little one, up only briefly, scooting sideways (m/s)
const RISE = 0.28;                                   // how long a cut-out takes to pop up or hide (s)
const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0), AZ = new V3(0, 0, 1);
const aimRel = (game, h, out = new Q()) => game.input.mode === 'xr' && h?.connected ? out.copy(h.quat).invert().multiply(h.aimQuat).normalize() : out.identity();
const lookQ = dir => { const z = dir.clone().normalize().negate(); let x = new V3().crossVectors(AY, z); if (x.lengthSq() < 1e-8) x.set(1, 0, 0); x.normalize(); return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V3().crossVectors(z, x), z)); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// slots: where a cut-out stands when up (x, y = centre of its body, z) and how it hides (dx, dy); walls: [w, h, d, x, y, z]
const LAYOUTS = [
  { name: 'Deco Walls', gold: 3, goldDir: -1, goldUp: 0.85, goldV: 1.2,
    slots: [[-0.8, 1.2, -2.75, 0, -0.72], [0.75, 1.2, -2.75, 0, -0.72], [-0.3, 1.2, -3.45, 0, -0.72], [0.55, 1.2, -3.5, 0, -0.72], [-0.95, 1.2, -4.2, 0, -0.72], [0.15, 1.2, -4.25, 0, -0.72]],
    walls: [[0.72, 0.92, 0.18, -0.8, 0.46, -2.55], [0.72, 0.92, 0.18, 0.75, 0.46, -2.55], [0.72, 0.92, 0.18, -0.3, 0.46, -3.25], [0.72, 0.92, 0.18, 0.55, 0.46, -3.3], [0.72, 0.92, 0.18, -0.95, 0.46, -4.0], [0.72, 0.92, 0.18, 0.15, 0.46, -4.05]] },
  { name: 'Sliding Doors', gold: 1, goldDir: -1, goldUp: 0.75,
    slots: [[-0.45, 1.15, -2.85, -0.55, 0], [0.62, 1.15, -3.1, 0.56, 0], [0.95, 1.2, -3.95, -0.6, 0], [-0.15, 1.25, -4.25, -0.6, 0]],
    walls: [[0.5, 2.1, 0.22, -1.0, 1.05, -2.65], [0.5, 2.1, 0.22, 1.18, 1.05, -2.9], [0.5, 2.1, 0.22, 0.35, 1.05, -3.75], [0.5, 2.1, 0.22, -0.75, 1.05, -4.05]] },
  { name: 'Balcony', gold: 4, goldDir: 1, goldUp: 0.7, upK: 0.75,
    slots: [[-0.7, 1.18, -2.95, 0, -0.72], [0.05, 1.18, -2.95, 0, -0.72], [0.75, 1.18, -2.95, 0, -0.72], [-0.75, 1.98, -4.05, 0, -0.66], [0.05, 1.98, -4.05, 0, -0.66], [0.82, 1.98, -4.05, 0, -0.66]],
    walls: [[2.3, 0.92, 0.18, 0, 0.46, -2.75], [2.4, 0.3, 0.14, 0, 1.6, -3.85]], balcony: true },
];
const FIG = { body: [0.36, 0.42], head: [0.22, 0.2] };   // the cut-out's hit boxes (w, h), head above the body

// the fixed pop-up pattern for a layout (seeded: the same every turn)
function plan(L, seed) {
  const r = rng(seed), out = [], busy = L.slots.map(() => -9);
  let t = 1.0, k = 0;
  while (t < ROUND - 1.8) {
    if (t > GOLD_T - 1.6 && t < GOLD_T + 1.4) { t = GOLD_T + 1.4; continue; }
    const u = t / ROUND, up = (2.4 - 0.9 * u) * (L.upK || 1);
    const free = L.slots.map((s, i) => i).filter(i => busy[i] < t && i !== (t > GOLD_T - 4 && t < GOLD_T ? L.gold : -1));
    if (free.length) {
      const slot = free[Math.floor(r() * free.length)];
      const kind = (k % 4 === 2 || r() < 0.1) ? 'tourist' : 'robot';
      out.push({ t, slot, kind, up });
      busy[slot] = t + up + RISE * 2 + 0.3; k++;
    }
    t += (1.2 - 0.5 * u) * (0.85 + 0.3 * r());
  }
  out.push({ t: GOLD_T, slot: L.gold, kind: 'gold', up: L.goldUp ?? GOLD_UP });
  return out.sort((a, b) => a.t - b.t);
}

export default class PaintSplat extends Booth {
  static info = {
    id: 'paintsplat', name: 'Paint Splat', icon: 'star',
    how: 'Pump the slide with your other hand, then pull the trigger. Splat the robots, not the tourists! 32 seconds.', ace: 'Splat the gold robot',
    tip: 'Grab the slide under the barrel, pull it back and push it forward to cock. A or X cocks it slowly with one hand.',
    items: 1, shell: { w: 3.0, d: 4.8 }, wrap: 1.2, settleMax: 3,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.pops = plan(L, 20261210 + this.variant * 77);
    this.robots = this.pops.filter(x => x.kind === 'robot').length;
    // the street: sand paving, a cream back wall with a gold chevron frieze
    k.box(2.9, 0.02, 4.3, [0, 0.11, -2.65], p.sand ?? p.floor, { shade: 0 });
    for (let i = 0; i < 8; i++) k.box(2.9, 0.005, 0.03, [0, 0.122, -0.9 - i * 0.5], p.cream, {});
    k.box(2.9, 2.4, 0.08, [0, 1.2, -4.72], p.cream, { collide: true, mat: 'board' });
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box(0.2, 0.03, 0.01, [-1.28 + i * 0.32 + s * 0.07, 2.25, -4.67], p.gold, { rot: [0, 0, s * 0.6] });
    for (const [w, h, d, x, y, z] of L.walls) this._wall(w, h, d, x, y, z);
    if (L.balcony) {
      k.box(2.6, 0.12, 0.9, [0, 1.0, -4.15], p.white, { collide: true, mat: 'board' });
      for (let i = 0; i < 9; i++) k.cyl(0.035, 0.045, 0.55, [-1.2 + i * 0.3, 1.33, -3.85], p.white, { seg: 8 });
      for (const s of [-1, 1]) k.box(0.18, 1.0, 0.18, [s * 1.2, 0.5, -3.85], p.trim, { collide: true, mat: 'wood' });
    }
    this.boxes = L.walls.map(([w, h, d, x, y, z]) => ({ min: new V3(x - w / 2, y - h / 2, z - d / 2), max: new V3(x + w / 2, y + h / 2, z + d / 2) }));
    if (L.balcony) this.boxes.push({ min: new V3(-1.3, 0.94, -4.6), max: new V3(1.3, 1.06, -3.7) });
    // the cut-outs: one mesh per slot, its picture swapped (robot, tourist, gold robot)
    this.geo = { robot: this._robotGeo(false), gold: this._robotGeo(true).scale(GOLD_S, GOLD_S, 1), tourist: this._touristGeo() };
    const mat = this.game.material(0, 'vertex');
    this.slots = L.slots.map(([x, y, z, dx, dy], i) => {
      const m = new THREE.Mesh(this.geo.robot, mat);
      this.root.add(m);
      return { i, up: new V3(x, y, z), hide: new V3(x + dx, y + dy, z), m, pop: null, state: 'down', k: 0, hit: false };
    });
    // splats: flat paint discs (one instanced mesh), paint balls in the air (another)
    const sg = new THREE.SphereGeometry(1, 12, 6); sg.scale(1, 1, 0.18);
    this.splatMesh = new THREE.InstancedMesh(sg, new THREE.MeshLambertMaterial({ color: 0xffffff }), 64);
    this.ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(BALL_R, 10, 8), new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 80 }), 8);
    for (const m of [this.splatMesh, this.ballMesh]) { m.frustumCulled = false; m.count = 0; this.root.add(m); }
    for (let i = 0; i < 64; i++) this.splatMesh.setColorAt(i, new THREE.Color(0xffffff));
    for (let i = 0; i < 8; i++) this.ballMesh.setColorAt(i, new THREE.Color(0xffffff));
    this.paints = [p.teal, p.pink, p.purple, p.accent].map(c => new THREE.Color(c));
    this.splats = []; this.balls = [];
    // the round clock: a glowing bar on the counter
    k.box(1.5, 0.05, 0.06, [0, 0.975, -0.8], p.white, { ground: false });
    this.barMat = new THREE.MeshBasicMaterial({ color: p.accent });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.026, 0.03), this.barMat);
    this.bar.position.set(0, 1.008, -0.8); this.root.add(this.bar);
    this.deco();
    this.onStep(dt => this.step(dt));
  }
  // ---- round six: the resort street's skyline above the back wall, the canyon beyond, a gate, lamps, a dressed clock
  deco() {
    const k = this.kit, p = this.pal, S = this.info.shell, WZ = -4.72;
    decoCanyon(k, p, { x0: -2.1, x1: 2.1, z: -S.d - 0.35, h: 3.3, seed: 3 + this.variant, towers: [[1.2, 4.4]] });
    decoGate(k, p, { w: S.w + 0.06, z: -1.3, h: 2.35, rays: 15 });
    decoChevrons(k, p, -1.25, 1.25, 0.8, -0.445, 0.5);
    // the back wall becomes a Deco hotel front above the splash line (y > 2.4): a stepped parapet, teal glass windows,
    // a sunburst over the middle and a marquee of bulbs (nothing a paint ball can reach is changed)
    for (let j = 0; j < 3; j++) k.box(2.9 - j * 0.7, 0.16, 0.1, [0, 2.48 + j * 0.16, WZ], j % 2 ? p.white : p.cream, { shade: 0.1 });
    for (let j = 0; j < 3; j++) k.box(2.92 - j * 0.7, 0.025, 0.11, [0, 2.565 + j * 0.16, WZ], p.gold, {});
    for (let i = 0; i < 6; i++) { const x = -1.2 + i * 0.48; if (Math.abs(x) > 0.3) k.box(0.16, 0.11, 0.01, [x, 2.48, WZ + 0.052], p.accent, { glow: i % 2 === 0, ground: false }); }
    for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9, len = i % 2 ? 0.22 : 0.32; k.box(0.025, len, 0.012, [Math.cos(a) * (0.1 + len / 2), 2.88 + Math.sin(a) * (0.1 + len / 2), WZ], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    k.cyl(0.1, 0.1, 0.03, [0, 2.88, WZ + 0.02], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false });
    k.cyl(0.06, 0.06, 0.035, [0, 2.88, WZ + 0.025], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false, glow: true });
    for (let i = 0; i < 15; i++) k.sphere(0.018, [-1.4 + i * 0.2, 2.41, WZ + 0.06], i % 3 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    // Deco street lamps at the street's edges (outside the field of fire): a chrome post, a gold collar, a glass globe
    for (const s of [-1, 1]) for (const z of [-2.0, -3.6]) {
      const x = s * 1.38;
      k.box(0.12, 0.08, 0.12, [x, 0.16, z], p.trim, {});
      k.cyl(0.018, 0.026, 1.7, [x, 1.0, z], p.white, { seg: 8 });
      for (let j = 0; j < 3; j++) k.cyl(0.034 - j * 0.006, 0.034 - j * 0.006, 0.02, [x, 1.75 + j * 0.02, z], j % 2 ? p.trim : p.gold, { seg: 10 });
      k.sphere(0.06, [x, 1.86, z], p.bulb2, { glow: true, seg: 10 });
      k.cone(0.04, 0.05, [x, 1.94, z], p.gold, { seg: 8 });
    }
    // the clock's case: gold end caps and a chevron pair under the glowing bar
    for (const s of [-1, 1]) k.box(0.06, 0.08, 0.08, [s * 0.77, 0.99, -0.8], p.gold, { ground: false });
    // the paving: a teal and gold inlay line down the middle of the street
    k.box(0.04, 0.004, 3.6, [0, 0.122, -2.75], p.teal, { ground: false });
  }
  _wall(w, h, d, x, y, z) {
    const k = this.kit, p = this.pal;
    k.box(w, h, d, [x, y, z], p.wall, { collide: true, mat: 'board', shade: 0.12 });
    for (let j = 1; j <= 2; j++) k.box(w - j * 0.12, 0.06, d - 0.02, [x, y + h / 2 + 0.03 + (j - 1) * 0.06, z], j % 2 ? p.trim : p.gold, {});
    k.box(w - 0.06, 0.03, 0.01, [x, y + h / 2 - 0.1, z + d / 2 + 0.004], p.gold, {});
    k.box(0.04, h * 0.6, 0.01, [x, y - h * 0.1, z + d / 2 + 0.004], p.teal, {});
  }
  _robotGeo(gold) {
    const p = this.pal, body = gold ? p.gold : p.white, trim = gold ? p.yellow : p.metal;
    return merged([
      { geom: new THREE.BoxGeometry(0.36, 0.42, 0.025), color: body },
      { geom: new THREE.BoxGeometry(0.3, 0.05, 0.03), color: trim, pos: [0, 0.1, 0.002] },
      { geom: new THREE.BoxGeometry(0.22, 0.2, 0.025), color: body, pos: [0, 0.31, 0] },
      { geom: new THREE.BoxGeometry(0.16, 0.05, 0.03), color: gold ? p.white : p.teal, pos: [0, 0.32, 0.004], glow: true },
      { geom: new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6), color: trim, pos: [0, 0.46, 0] },
      { geom: new THREE.SphereGeometry(0.022, 8, 6), color: gold ? p.yellow : p.red, pos: [0, 0.52, 0], glow: true },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.06, 0.32, 0.022), color: trim, pos: [s * 0.22, -0.02, 0], rot: [0, 0, s * 0.12] })),
      ...[0, 1, 2].map(i => ({ geom: new THREE.BoxGeometry(0.1 - i * 0.03, 0.02, 0.03), color: gold ? p.white : p.gold, pos: [0, -0.06 - i * 0.04, 0.003] })),
    ]);
  }
  _touristGeo() {
    const p = this.pal;
    return merged([
      { geom: new THREE.BoxGeometry(0.32, 0.42, 0.025), color: p.cloth2 },
      ...[0, 1, 2, 3].map(i => ({ geom: new THREE.BoxGeometry(0.32, 0.045, 0.03), color: p.blue, pos: [0, -0.15 + i * 0.1, 0.002] })),
      { geom: new THREE.CylinderGeometry(0.1, 0.1, 0.025, 16), color: p.pink, pos: [0, 0.31, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.17, 0.17, 0.02, 16), color: p.yellow, pos: [0, 0.4, 0.004], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 0.35] },
      { geom: new THREE.BoxGeometry(0.12, 0.07, 0.03), color: p.yellow, pos: [0, 0.44, 0.004] },
      { geom: new THREE.BoxGeometry(0.06, 0.3, 0.022), color: p.pink, pos: [0.22, 0.3, 0], rot: [0, 0, -0.35] },
      { geom: new THREE.BoxGeometry(0.06, 0.28, 0.022), color: p.pink, pos: [-0.2, -0.04, 0], rot: [0, 0, 0.12] },
    ]);
  }

  // ------------------------------------------------------------------ the marker
  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.BoxGeometry(0.03, 0.11, 0.045), color: p.trim, pos: [0, -0.04, 0.03], rot: [-0.25, 0, 0] },
      { geom: new THREE.BoxGeometry(0.045, 0.06, 0.2), color: p.white, pos: [0, 0.03, -0.02] },
      { geom: new THREE.BoxGeometry(0.047, 0.012, 0.2), color: p.gold, pos: [0, 0.062, -0.02] },
      { geom: new THREE.CylinderGeometry(0.014, 0.016, 0.22, 14), color: p.white, pos: [0, 0.035, -0.22], rot: [Math.PI / 2, 0, 0] },
      ...[0.15, 0.19, 0.23, 0.27].map(z => ({ geom: new THREE.CylinderGeometry(0.019, 0.019, 0.006, 14), color: p.gold, pos: [0, 0.035, -z], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.TorusGeometry(0.02, 0.004, 4, 12, Math.PI), color: p.gold, pos: [0, -0.005, -0.01], rot: [0, Math.PI / 2, Math.PI] },
      { geom: new THREE.BoxGeometry(0.008, 0.03, 0.01), color: p.dark, pos: [0, -0.002, -0.012], rot: [0.3, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.012, 0.012, 0.04, 10), color: p.metal, pos: [0, 0.075, 0.0] },
      { geom: new THREE.SphereGeometry(0.045, 14, 10), color: p.glass, pos: [0, 0.12, 0.0] },
      // round six: sights, gold grip panels, chevrons down the body, a stepped muzzle crown and a teal sight jewel
      { geom: new THREE.BoxGeometry(0.004, 0.018, 0.012), color: p.gold, pos: [0, 0.057, -0.32] },
      { geom: new THREE.BoxGeometry(0.02, 0.012, 0.01), color: p.trim, pos: [0, 0.068, 0.07] },
      { geom: new THREE.SphereGeometry(0.005, 8, 6), color: p.accent, pos: [0, 0.07, -0.32], glow: true },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.003, 0.07, 0.032), color: p.gold, pos: [s * 0.0165, -0.04, 0.03], rot: [-0.25, 0, 0] })),
      ...[-1, 1].flatMap(s => [0, 1, 2].map(i => ({ geom: new THREE.BoxGeometry(0.002, 0.008, 0.03), color: p.gold, pos: [s * 0.0235, 0.03, -0.07 + i * 0.04], rot: [i % 2 ? 0.6 : -0.6, 0, 0] }))),
      ...[0, 1].map(i => ({ geom: new THREE.CylinderGeometry(0.02 - i * 0.004, 0.022 - i * 0.004, 0.008, 14), color: i ? p.white : p.gold, pos: [0, 0.035, -0.334 - i * 0.008], rot: [Math.PI / 2, 0, 0] })),
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, 0.5], [
      { type: 'box', hx: 0.017, hy: 0.055, hz: 0.025, pos: new V3(0, -0.04, 0.03) },
      { type: 'box', hx: 0.025, hy: 0.04, hz: 0.18, pos: new V3(0, 0.03, -0.12) },
    ], { mat: 'metal', mass: 0.6 });
    const gun = this.item(t, { kind: 'marker', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.1 });
    // the pump slide (moves back when you pump) and the paint showing in the hopper
    this.slide = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.02, 0.02, 0.08, 12), color: p.trim, rot: [Math.PI / 2, 0, 0] },
      ...[-0.025, 0, 0.025].map(z => ({ geom: new THREE.TorusGeometry(0.02, 0.003, 4, 12), color: p.gold, pos: [0, 0, z] })),
    ]), this.game.material(0, 'vertex'));
    this.fill = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshLambertMaterial({ color: p.teal }));
    this.fill.position.set(0, 0.12, 0);
    t.mesh.add(this.slide); t.mesh.add(this.fill);
    this.gun = gun;
    return gun;
  }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.06; return v; }
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.started = false; this.ended = false; this.clock = 0; this.next = 0;
    this.left0 = BALLS; this.cocked = true; this.uncockedAt = 0; this.pump = null; this.slideZ = 0; this.thumb = -1;
    this.heldT = 0; this.kick = 0; this.hitsR = 0; this.oops = 0; this.shots = 0; this.goldHit = false; this.shown = 0;
    this.splats.length = 0; this.balls.length = 0;
    for (const s of this.slots) { s.pop = null; s.state = 'down'; s.k = 0; s.hit = false; s.splats = 0; }
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.accent);
    this.detail = '';
    this.draw();
  }
  busy() { return false; }

  // ------------------------------------------------------------------ 120 Hz: pops, paint balls
  step(dt) {
    const run = this.started && !this.ended && this.state === 'play';
    if (run) {
      this.clock += dt;
      while (this.next < this.pops.length && this.pops[this.next].t <= this.clock) {
        const pop = this.pops[this.next++], s = this.slots[pop.slot];
        s.pop = pop; s.state = 'rise'; s.hit = false; s.splats = 0;
        this.splats = this.splats.filter(x => x.slot !== s);
        s.m.geometry = this.geo[pop.kind];
        if (pop.kind === 'gold') this.game.audio?.play('ding', { pos: this.kit.toWorld(s.up) });
      }
    }
    for (const s of this.slots) {
      if (s.state === 'rise') { s.k = Math.min(1, s.k + dt / RISE); if (s.k >= 1) s.state = 'up'; }
      else if (s.state === 'up' && this.clock >= s.pop.t + RISE + s.pop.up) s.state = 'hide';
      else if (s.state === 'hide') { s.k = Math.max(0, s.k - dt / RISE); if (s.k <= 0) { s.state = 'down'; s.pop = null; } }
    }
    for (const b of this.balls) {
      if (!b.on) continue;
      const p0 = b.p.clone();
      b.v.y -= G_MARS * dt;
      const p1 = p0.clone().addScaledVector(b.v, dt);
      const hit = this.trace(p0, p1);
      if (hit) { b.on = false; this.land(b, hit); continue; }
      b.p.copy(p1);
      if (p1.z < -4.68 || p1.y < 0.13 || Math.abs(p1.x) > 1.45) {
        b.on = false;
        this.land(b, { at: p1.clone(), n: p1.y < 0.13 ? AY : AZ, slot: null });
      }
    }
    this.balls = this.balls.filter(b => b.on);
  }
  // a cut-out's centre now (booth-local)
  slotPos3(s, out = new V3(), at = this.clock) {
    const e = s.k * s.k * (3 - 2 * s.k);
    out.lerpVectors(s.hide, s.up, e);
    if (s.pop?.kind === 'gold') out.x += this.L.goldDir * (this.L.goldV ?? GOLD_V) * clamp(at - s.pop.t - RISE, 0, s.pop.up + RISE);
    return out;
  }
  // where a cut-out will be `ahead` seconds from now, if it stays up (what a shooter judges by eye)
  future(s, ahead) { const o = s.up.clone(); if (s.pop?.kind === 'gold') o.x += this.L.goldDir * (this.L.goldV ?? GOLD_V) * clamp(this.clock + ahead - s.pop.t - RISE, 0, s.pop.up + RISE); return o; }
  // the first thing a ball's path p0 -> p1 meets: a cut-out face (up or rising), a wall
  trace(p0, p1) {
    let best = null;
    const seg = p1.clone().sub(p0);
    for (const s of this.slots) {
      if (s.state === 'down') continue;
      const c = this.slotPos3(s), z = c.z + 0.015;
      if (!(p0.z >= z && p1.z < z)) continue;
      const f = (p0.z - z) / (p0.z - p1.z), at = p0.clone().addScaledVector(seg, f);
      const k = s.pop?.kind === 'gold' ? GOLD_S : 1, dx = (at.x - c.x) / k, dy = (at.y - c.y) / k;
      const inBody = Math.abs(dx) < FIG.body[0] / 2 + BALL_R / k && Math.abs(dy) < FIG.body[1] / 2 + BALL_R / k;
      const inHead = Math.abs(dx) < FIG.head[0] / 2 + BALL_R / k && Math.abs(dy - 0.31) < FIG.head[1] / 2 + BALL_R / k;
      if ((inBody || inHead) && (!best || f < best.f)) best = { f, at, n: AZ, slot: s };
    }
    for (const B of this.boxes) {
      const f = slab(p0, seg, B.min, B.max, BALL_R);
      if (f != null && (!best || f.t < best.f)) best = { f: f.t, at: p0.clone().addScaledVector(seg, f.t), n: f.n, slot: null };
    }
    return best;
  }
  land(b, hit) {
    const at = this.kit.toWorld(hit.at);
    this.game.audio?.play('splash', { pos: at, strength: 0.35 });
    this.game.fx?.burst?.('splash', at, '#' + b.color.getHexString(), 0.35);
    const s = hit.slot;
    if (this.splats.length >= 64) this.splats.shift();
    this.splats.push({ slot: s, off: s ? hit.at.clone().sub(this.slotPos3(s)) : hit.at.clone(), n: hit.n.clone(), color: b.color, r: 0.035 + (b.n % 3) * 0.006 });
    if (!s || !s.pop || this.state !== 'play') return;
    if (s.hit) return;
    s.hit = true;
    const kind = s.pop.kind, up = at.clone().add(new V3(0, 0.35, 0));
    for (const h of this.game.input.hands) if (h.held === this.gun) h.pulse(0.45, 40);
    if (kind === 'tourist') {
      this.oops++; this.points = Math.max(0, this.points - OOPS);
      this.game.fx?.say?.(`Oops, a tourist! -${OOPS}`, up);
      this.game.audio?.play('nope', { pos: at });
    } else if (kind === 'gold') {
      this.goldHit = true;
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
      this.makeAce(up);
      this.ended = true;
      this.later(1.4, () => this.clear());
    } else {
      this.hitsR++;
      this.award(PER, 'splat!', up);
      this.game.fx?.burst?.('sparkle', at, this.pal.accent, 0.5);
      this.game.audio?.play('boing', { pos: at, strength: 0.4 });
    }
    // a painted cut-out ducks a moment later (with its paint on)
    if (s.state === 'up' || s.state === 'rise') s.pop = { ...s.pop, up: Math.min(s.pop.up, this.clock - s.pop.t - RISE + 0.45) };
    this.detail = `${this.hitsR} robot${this.hitsR === 1 ? '' : 's'} splatted${this.oops ? `, ${this.oops} tourist${this.oops > 1 ? 's' : ''}` : ''}${this.goldHit ? ', GOLD!' : ''}`;
  }

  // ------------------------------------------------------------------ per frame: holding, pumping, firing
  _hands(now) { this._aimHold(); super._hands(now); this._aimHold(); }
  _aimHold() { const g = this.gun; if (g?.hand && (g.state === 'held' || g.state === 'fetch')) aimRel(this.game, g.hand, g.holdQuat); }
  tick(dt) {
    const g = this.gun, h = g.hand, play = this.state === 'play' && !this.ended;
    if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 8);
    if (g.state === 'held' && h) {
      if (h.holdBtn === 'trigger') h.holdBtn = 'grip';
      this.heldT += dt;
      if (play && !this.started) {
        this.started = true;
        this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.4, -1.5]) });
        this.game.fx?.say?.('Go!', this.kit.toWorld([0, 1.6, -1.6]));
      }
      if (play && this.heldT > 0.12 && h.down('trigger')) this.fire(h);
      if (play && !this.cocked && this.thumb < 0 && h.down('a')) this.thumb = THUMB;
      this._pump(h, play);
    } else { this.heldT = 0; this.pump = null; }
    if (this.thumb >= 0) { this.thumb -= dt; if (this.thumb < 0) this.cock('thumb'); }
    if (play && this.started && !this.cocked && this.left0 > 0 && this.turnTime - this.uncockedAt > AUTO) this.cock('auto');
    const want = this.pump ? this.pump.z : 0;
    this.slideZ += (want - this.slideZ) * Math.min(1, dt * (this.pump ? 60 : 18));
    this.slide.position.copy(PUMP0).add(new V3(0, 0, this.slideZ));
    this.fill.scale.setScalar(Math.max(0.05, this.left0 / BALLS));
    if (play && this.started) {
      this.bar.scale.x = Math.max(0.001, 1 - this.clock / ROUND);
      if (this.clock > ROUND - 5) this.barMat.color.set(Math.floor(this.clock * 4) % 2 ? this.pal.red : this.pal.accent);
      const out = this.left0 <= 0 && !this.balls.length && this.clock > 0.5;
      if (this.clock >= ROUND || out) {
        this.ended = true;
        if (this.clock >= ROUND) this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.2, -1.5]) });
        this.detail ||= 'no robots splatted';
        this.later(0.7, () => this.clear());
      }
    }
    this.draw();
  }
  idleTick(dt) { if (this.kick > 0) this.kick = Math.max(0, this.kick - dt * 8); this.draw(); }
  // the other hand on the slide: back (clack) and forward (clack) cocks it
  _pump(h, play) {
    const g = this.gun, q = g.to.q, s0 = PUMP0.clone().applyQuaternion(q).add(g.to.p), back = AZ.clone().applyQuaternion(q);
    if (!this.pump && play) for (const o of this.game.input.hands) {
      if (o === h || o.held || !o.connected) continue;
      const btn = o.down('grip') ? 'grip' : o.down('trigger') ? 'trigger' : null;
      if (btn && o.holdPoint().distanceTo(s0) < PUMP_R) { this.pump = { hand: o, btn, start: o.holdPoint().sub(s0).dot(back), z: 0, back: false }; o.pulse(0.2, 15); }
    }
    if (!this.pump) return;
    const o = this.pump.hand, z = clamp(o.holdPoint().sub(s0).dot(back) - this.pump.start, 0, PUMP_TRAVEL);
    this.pump.z = z;
    if (!this.pump.back && z >= PUMP_BACK) { this.pump.back = true; o.pulse(0.4, 20); this.game.audio?.play('tick', { pos: s0, strength: 0.5 }); }
    if (this.pump.back && z <= 0.012) { this.pump.back = false; this.cock('pump', o); }
    if (o.up(this.pump.btn) || !o.connected) this.pump = null;
  }
  cock(how, hand = null) {
    if (this.cocked || this.left0 <= 0) return;
    this.cocked = true; this.thumb = -1;
    this.game.audio?.play('creak', { pos: this.gun.position, strength: 0.3 });
    this.game.audio?.play('tick', { pos: this.gun.position, strength: 0.7 });
    this.gun.hand?.pulse(how === 'auto' ? 0.15 : 0.35, 20); hand?.pulse(0.5, 25);
    this.log.push({ ev: 'cock', how, t: this.turnTime });
  }
  fire(h) {
    const g = this.gun, q = g.to.q.clone(), dir = new V3(0, 0, -1).applyQuaternion(q), muz = MUZZLE.clone().applyQuaternion(q).add(g.to.p);
    if (!this.cocked || this.left0 <= 0) { this.game.audio?.play('tick', { pos: muz, strength: 0.2 }); h.pulse(0.06, 8); return; }
    this.cocked = false; this.uncockedAt = this.turnTime; this.left0--; this.shots++; this.kick = 1;
    const n = this.shots, color = this.paints[n % this.paints.length];
    this.balls.push({ on: true, n, color, p: this.kit.toLocal(muz), v: dir.multiplyScalar(V_BALL).applyQuaternion(this.invQ) });
    this.log.push({ ev: 'shot', t: this.turnTime });
    this.game.audio?.play('pop', { pos: muz, strength: 0.6 });
    h.pulse(0.6, 35);
  }
  afterPhysics() {
    super.afterPhysics();
    const g = this.gun;
    if (g.state === 'held' && this.kick > 0) g.obj.quaternion.multiply(new Q().setFromAxisAngle(AX, 0.1 * this.kick * this.kick));
  }
  draw() {
    const m = new THREE.Matrix4(), sc = new V3(), q = new Q(), c = new V3();
    for (const s of this.slots) {
      s.m.visible = s.state !== 'down';
      if (!s.m.visible) continue;
      this.slotPos3(s, s.m.position);
      s.m.rotation.z = s.pop?.kind === 'tourist' ? Math.sin(this.clock * 5 + s.i) * 0.08 : 0;
    }
    let n = 0;
    for (const sp of this.splats) {
      if (sp.slot && sp.slot.state === 'down') continue;
      c.copy(sp.off); if (sp.slot) c.add(this.slotPos3(sp.slot)).add(new V3(0, 0, 0.016));
      q.setFromUnitVectors(AZ, sp.n);
      m.compose(c, q, sc.setScalar(sp.r)); this.splatMesh.setMatrixAt(n, m); this.splatMesh.setColorAt(n, sp.color); n++;
    }
    this.splatMesh.count = n; this.splatMesh.instanceMatrix.needsUpdate = true;
    if (this.splatMesh.instanceColor) this.splatMesh.instanceColor.needsUpdate = true;
    let nb = 0;
    for (const b of this.balls) { if (!b.on) continue; m.compose(b.p, q.identity(), sc.setScalar(1)); this.ballMesh.setMatrixAt(nb, m); this.ballMesh.setColorAt(nb, b.color); nb++; }
    this.ballMesh.count = nb; this.ballMesh.instanceMatrix.needsUpdate = true;
    if (this.ballMesh.instanceColor) this.ballMesh.instanceColor.needsUpdate = true;
  }
  finish() {
    const g = this.gun;
    if (g.hand) { g.hand.held = null; g.hand.holdBtn = null; }
    this.toTray(g); this.pump = null; this.balls.length = 0;
    super.finish();
  }
  aimTargets() { return this.slots.filter(s => s.state === 'up' && s.pop?.kind !== 'tourist').map(s => this.kit.toWorld(s.up)); }

  // ------------------------------------------------------------------ a scripted player
  // Picks up the marker (that starts the round), aims at a robot that is up (a young kid sometimes paints a tourist by
  // mistake), aims a touch high for the drop, squeezes, then cocks again: practised players pump the slide with the other
  // hand, casual ones press the thumb button, kids wait for the marker to cock itself. Careful players keep one ball for
  // the gold robot.
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    const sx = this.side || 1, gs = sx === -1 ? 'left' : 'right', os = gs === 'left' ? 'right' : 'left';
    const P = { aim: bySkill(skill, [0.15, 0.085, 0.027]), lead: bySkill(skill, [0.7, 0.45, 0.35]), reactSd: bySkill(skill, [0.25, 0.15, 0.09]), settle: bySkill(skill, [0.6, 0.4, 0.28]), react: bySkill(skill, [0.75, 0.45, 0.28]), oops: bySkill(skill, [0.3, 0.08, 0.01]),
      save: bySkill(skill, [0, 0.5, 1]), gold: bySkill(skill, [0.5, 0.85, 1]), lapse: bySkill(skill, [0.35, 0.12, 0.03]),
      cock: skill >= 0.7 ? 'pump' : skill >= 0.4 ? 'thumb' : 'auto' };
    const handAt = this.kit.toWorld([sx * 0.08, 1.4, this.line - 0.38]);
    await d.grab(gs, this.gun, handAt);
    const wantsGold = rnd() < P.gold, saves = rnd() < P.save, seen = new Map();
    const react = pop => { if (!seen.has(pop)) seen.set(pop, Math.max(0.12, P.react + g() * P.reactSd)); return seen.get(pop); };
    const oh = d.hand(os);
    while (alive()) {
      if (!this.cocked) {
        if (this.left0 <= 0) break;
        if (P.cock === 'pump') {
          const q = this.gun.to.q, s0 = PUMP0.clone().applyQuaternion(q).add(this.gun.to.p), back = AZ.clone().applyQuaternion(q);
          const toHand = w => w.clone().sub(oh.holdOffset.clone().applyQuaternion(oh.quat));
          await d.move(os, toHand(s0), 0.22);
          await d.set(os, 'grip', 1);
          await d.move(os, toHand(s0.clone().addScaledVector(back, PUMP_TRAVEL)), 0.12);
          await d.move(os, toHand(s0), 0.12);
          await d.set(os, 'grip', 0);
          await d.move(os, this.kit.toWorld([-sx * 0.25, 1.05, this.line + 0.1]), 0.2);
        } else if (P.cock === 'thumb') { await d.set(gs, 'a', 1); await d.wait(gs, 0.05); await d.set(gs, 'a', 0); }
        let w = 0; while (!this.cocked && alive() && w < 2.5) { await d.wait(gs, 0.05); w += 0.05; }
        if (!this.cocked) break;
      }
      const goldSoon = wantsGold && !this.goldHit && this.clock < GOLD_T + 1.2;
      const keep = goldSoon && this.left0 <= 1 && saves;
      const up = this.slots.filter(s => (s.state === 'up' || s.state === 'rise') && !s.hit && this.clock >= s.pop.t + react(s.pop) && this.clock < s.pop.t + RISE + s.pop.up - 0.25);
      let tgt = up.find(s => s.pop.kind === 'gold');
      if (!tgt && !keep) {
        const robots = up.filter(s => s.pop.kind === 'robot'), tour = up.filter(s => s.pop.kind === 'tourist');
        tgt = tour.length && rnd() < P.oops ? tour[0] : robots.sort((a, b) => a.up.z - b.up.z).reverse()[0];
      }
      if (!tgt || rnd() < P.lapse * 0.15) { await d.wait(gs, 0.08 + (tgt ? 0.3 : 0)); continue; }
      const ex = g() * P.aim, ey = g() * P.aim, ph = rnd() * 6, eL = 1 + g() * P.lead, settle = P.settle * (0.8 + 0.4 * rnd());
      let fired = false;
      await d.custom(gs, (h, t) => {
        if (!alive() || tgt.state === 'hide' || tgt.state === 'down') return true;
        const muz = this.kit.toLocal(MUZZLE.clone().applyQuaternion(this.gun.to.q).add(handAt));
        const fl = tgt.up.distanceTo(muz) / V_BALL, aim = this.future(tgt, (Math.max(0, settle - t) + fl) * eL).add(new V3(ex, ey, 0));
        const v = velForSpeed(muz, aim, V_BALL, false, G_MARS);
        if (v) {
          const dir = v.normalize().applyQuaternion(this.rootQ);
          dir.applyAxisAngle(AY, Math.sin(t * 4 + ph) * 0.004 * (1 - skill));
          h.quat.copy(lookQ(dir));
        }
        h.pos.copy(handAt); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        if (t >= settle) { h.trigger = 1; fired = true; return true; }
        return false;
      });
      await d.wait(gs, 2 / 72);
      await d.set(gs, 'trigger', 0);
      if (fired) await d.wait(gs, 0.1 + rnd() * 0.2 + (rnd() < P.lapse ? 0.8 : 0));
    }
    await d.set(gs, 'grip', 0);
  }
}

// where a moving sphere (radius r) from p0 along seg first touches an axis-aligned box: { t (0..1), n } or null
function slab(p0, seg, min, max, r) {
  let t0 = 0, t1 = 1, n = null;
  for (const ax of ['x', 'y', 'z']) {
    const lo = min[ax] - r, hi = max[ax] + r, s = seg[ax], o = p0[ax];
    if (Math.abs(s) < 1e-9) { if (o < lo || o > hi) return null; continue; }
    let a = (lo - o) / s, b = (hi - o) / s, sign = -1;
    if (a > b) { [a, b] = [b, a]; sign = 1; }
    if (a > t0) { t0 = a; n = new V3(ax === 'x' ? sign : 0, ax === 'y' ? sign : 0, ax === 'z' ? sign : 0); }
    if (b < t1) t1 = b;
    if (t0 > t1) return null;
  }
  return n ? { t: t0, n } : null;
}

// ---------------------------------------------------------------- Mars Art Deco dressing (round six)
// Static parts only, through the kit (merged into the booth's one mesh), and never a collider: nothing here can touch a
// ball, a bolt or a hand. Repeated pieces get a small tint and size wobble so nothing looks stamped.
const decoJit = (i, a = 0.08) => 1 - a / 2 + a * (((Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1 + 1) % 1);
const decoTint = (c, i, a = 0.08) => new THREE.Color(c).multiplyScalar(decoJit(i, a));
// a chrome pylon: a plinth, a fluted shaft with gold bands, a stepped cap and a teal glass lamp on a gold finial
function decoPylon(k, p, x, z, h, w = 0.14) {
  k.box(w + 0.08, 0.14, w + 0.08, [x, 0.07, z], p.trim, {});
  k.box(w + 0.04, 0.05, w + 0.04, [x, 0.165, z], p.gold, {});
  k.box(w, h - 0.19, w, [x, 0.19 + (h - 0.19) / 2, z], p.white, { shade: 0.1 });
  for (const s of [-1, 1]) k.box(0.012, h - 0.5, 0.008, [x + s * w * 0.22, 0.2 + (h - 0.3) / 2, z + w / 2 + 0.002], p.teal, {});
  for (let j = 0; j < 3; j++) k.box(w + 0.014, 0.024, w + 0.014, [x, 0.55 + j * (h - 0.75) / 2.4, z], p.gold, {});
  for (let j = 0; j < 3; j++) k.box(w + 0.07 - j * 0.045, 0.07, w + 0.07 - j * 0.045, [x, h + 0.035 + j * 0.07, z], j % 2 ? p.gold : p.trim, {});
  k.cyl(0.01, 0.018, 0.14, [x, h + 0.28, z], p.gold, { seg: 6 });
  k.cyl(0.032, 0.026, 0.07, [x, h + 0.38, z], p.accent, { seg: 8, glow: true });
  k.cone(0.03, 0.05, [x, h + 0.44, z], p.gold, { seg: 8 });
}
// the gate over a booth: two pylons, a lintel with chevrons, a gold sunburst fan with a teal glass eye
function decoGate(k, p, { w, z, h = 2.3, rays = 15, lintel = true, fan = 0.62 }) {
  for (const s of [-1, 1]) decoPylon(k, p, s * w / 2, z, h);
  if (!lintel) return;
  k.box(w, 0.08, 0.1, [0, h + 0.1, z], p.trim, {});
  k.box(w, 0.025, 0.11, [0, h + 0.05, z], p.gold, {});
  const n = Math.max(3, Math.floor(w / 0.32));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) if (Math.abs(-w / 2 + (i + 0.5) * w / n) > 0.3) k.box(0.09, 0.016, 0.01, [-w / 2 + (i + 0.5) * w / n + s * 0.03, h + 0.1, z + 0.056], p.gold, { rot: [0, 0, s * 0.6], ground: false });
  const cy = h + 0.15;
  for (let i = 0; i < rays; i++) {
    const a = Math.PI * (i + 0.5) / rays, len = (i % 2 ? 0.76 : 1) * fan * decoJit(i, 0.06);
    k.box(0.034, len, 0.02, [Math.cos(a) * (0.16 + len / 2), cy + Math.sin(a) * (0.16 + len / 2), z], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.17, 0.17, 0.04, [0, cy, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
  k.cyl(0.11, 0.11, 0.05, [0, cy, z + 0.005], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false, glow: true });
  k.torus(0.135, 0.008, [0, cy, z + 0.03], p.white, { seg: 24, tseg: 4, ground: false });
}
// the canyon behind a booth (from x0 to x1, its face at z, going back): stepped strata mesas in two rows with tinted
// bands, hoodoo pillars at the ends, dunes at the foot, and optional Deco towers with teal glass (towers: [[x, h], ...])
function decoCanyon(k, p, { x0, x1, z, h = 2.8, seed = 1, towers = [], dunes = true }) {
  const sand = p.sand ?? p.floor, stone = p.stone ?? p.wood, strata = [stone, p.red, sand, p.deck ?? stone, stone];
  const n = Math.max(3, Math.round((x1 - x0) / 0.42)), cw = (x1 - x0) / n;
  for (let row = 0; row < 2; row++) for (let i = 0; i < n + row; i++) {
    const x = x0 + cw * (i + 0.5 - row * 0.5), hh = (h + row * 0.75) * (0.86 + 0.14 * Math.sin(i * 1.7 + seed * 2.3 + row)) + ((i + seed) % 3) * 0.12;
    const d = 0.4 + (i % 2) * 0.08, zz = z - d / 2 - row * 0.62 - (i % 2) * 0.05;
    for (let j = 0; j < 5; j++) {
      const bh = hh / 5 * (j === 4 ? 0.8 : 1), y = j * hh / 5 + bh / 2, inset = j * 0.012 + (j === 4 ? 0.04 : 0);
      k.box(cw * 1.04 - inset, bh, d - inset, [x, y, zz], decoTint(strata[(i + j + seed + row) % 5], i * 7 + j + row * 31).multiplyScalar(row ? 0.88 : 1), { shade: 0.06 });
    }
  }
  for (const [x, s] of [[x0 - 0.12, -1], [x1 + 0.12, 1]]) for (const [dz, hh, r] of [[0.1, h * 0.95, 0.2], [-0.5, h * 1.12, 0.25]]) {
    k.cyl(r * 0.78, r, hh, [x + s * 0.05, hh / 2, z + dz], stone, { seg: 6 });
    k.cyl(r * 0.84, r * 0.84, 0.12, [x + s * 0.05, hh * 0.56, z + dz], p.red, { seg: 6 });
    k.cyl(r * 0.6, r * 0.8, 0.22, [x + s * 0.05, hh + 0.11, z + dz], sand, { seg: 6 });
  }
  if (dunes) for (let i = 0; i < 4; i++) {
    const x = x0 + (x1 - x0) * (i + 0.5) / 4 + Math.sin(i * 2.1 + seed) * 0.2, r = 0.35 + 0.12 * ((i + seed) % 3);
    k.sphere(r, [x, 0.02, z + 0.22], decoTint(sand, i + seed * 5, 0.1), { scale: [1.6, 0.3, 0.7], seg: 12, shade: 0.1 });
  }
  for (const [tx, th] of towers) decoTower(k, p, tx, z - 0.75, th);
}
// a stepped Art Deco tower: three setbacks in cream and white with gold bands, glowing teal window strips and a spire
function decoTower(k, p, x, z, h) {
  const tiers = [[0.62, h * 0.5], [0.46, h * 0.3], [0.3, h * 0.2]];
  let y = 0;
  tiers.forEach(([w, th], i) => {
    k.box(w, th, w * 0.8, [x, y + th / 2, z], i % 2 ? p.white : p.cream, { shade: 0.12 });
    k.box(w + 0.03, 0.04, w * 0.8 + 0.03, [x, y + th, z], p.gold, {});
    for (let j = -1; j <= 1; j++) k.box(0.035, th * 0.66, 0.01, [x + j * w * 0.26, y + th * 0.5, z + w * 0.4 + 0.004], p.accent, { glow: i === 0 || j === 0, ground: false });
    y += th;
  });
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (i + 0.5) / 7, len = i % 2 ? 0.14 : 0.2;
    k.box(0.02, len, 0.012, [x + Math.cos(a) * (0.06 + len / 2), y - 0.2 + Math.sin(a) * (0.06 + len / 2), z + 0.13], p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.006, 0.03, 0.5, [x, y + 0.25, z], p.gold, { seg: 6 });
  k.sphere(0.035, [x, y + 0.52, z], p.bulb2, { glow: true, seg: 8 });
}
// chevrons in a row (a counter front, a plinth): pairs of gold slats meeting in a V
function decoChevrons(k, p, x0, x1, y, z, step = 0.5, col) {
  const n = Math.max(1, Math.round((x1 - x0) / step));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) k.box(0.13, 0.025, 0.01, [x0 + (i + 0.5) * (x1 - x0) / n + s * 0.045, y, z], col ?? p.gold, { rot: [0, 0, s * 0.6], ground: false });
}

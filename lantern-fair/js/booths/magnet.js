// MAGNET GLOVE: a chrome-and-brass magnet gauntlet and a heap of rover scrap. Pick up the gauntlet (you wear it for the
// turn; 40 s from then). Point it at a piece of scrap and hold the trigger: the piece lifts and flies to your palm and
// sticks there. Carry it over the bin for its kind (gears, springs, bolts: the bins show their kind and colour) and let go
// of the trigger to drop it in. Press the grip to PUSH: a piece stuck to the glove shoots off the way you point (a lob into
// a far bin), or a piece you point at gets shoved away.
// Real-life trick (a scrapyard's lifting magnet, or a magnet on a string): the pull grows fast as it gets close, so pull
// one piece at a time along a clear line, and lower it before you let go: a piece dropped from high bounces out.
// Here: the scrap pieces are real physics bodies in Mars gravity (0.38 g). Holding the trigger pulls the piece nearest your
// pointing line (up to 2.6 m) at up to 2.2 m/s; within 3.5 cm it locks to the palm. Letting go gives it your hand's
// speed. A push sends it at 2.8 m/s along your pointing line. Anything that falls to the ground goes back to the heap.
// Points: 7 for every piece in its own bin (12 pieces). A piece in the wrong bin stays there and pays nothing.
// ACE: a perfect sort in time: all twelve in their own bins, none wrong, before the clock runs out (35 s; Far Bins 50 s).
// Layouts: SCRAP HEAP (a heap on a bench, bins at your hands), CONVEYOR (the scrap rides past on a slow belt: pull it off
// as it goes by; the bins are in a new order), FAR BINS (the bins stand on a shelf behind the heap: pull a piece to you,
// then point and push to lob it in).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { G, groups } from '../core/phys.js';
import { Booth } from './base.js';
import { velForSpeed } from '../core/throw.js';

const STAND = 0.35, ROUND = 36, PTS = 7, MARS = 3.71 / 9.81;
const HOLD = 0.15, RANGE = 2.6, PULL_V = 2.2, LOCK = 0.035, PUSH_V = 2.8;
const KINDS = ['gear', 'spring', 'bolt'];
const SCRAP_G = groups(G.PROP, G.STATIC | G.PROP | G.ITEM);   // the glove itself never bats the scrap about
const LAYOUTS = [
  { name: 'Scrap Heap', table: { z: -1.1, w: 1.3, d: 0.5, y: 0.78 }, round: 35, bins: { z: -0.2, y: 0.82, w: 0.17, xs: [-0.27, 0, 0.27], order: ['gear', 'spring', 'bolt'] } },
  { name: 'Conveyor', belt: 0.16, table: { z: -1.12, w: 1.9, d: 0.3, y: 0.78 }, round: 35, bins: { z: -0.2, y: 0.82, w: 0.17, xs: [-0.27, 0, 0.27], order: ['bolt', 'gear', 'spring'] } },
  { name: 'Far Bins', far: true, round: 50, table: { z: -0.78, w: 1.2, d: 0.34, y: 0.74 }, bins: { z: -1.75, y: 0.9, w: 0.34, xs: [-0.46, 0, 0.46], order: ['spring', 'bolt', 'gear'] } },
];
// scripted players by skill: thinking time per piece (s), pointing wobble (rad), carry/aim error over the bin (m), how
// often they mix up a kind, push aim wobble (rad) and speed error
const BOT = { react: [2.1, 0.7, 0.5], point: [0.09, 0.04, 0.012], drop: [0.07, 0.04, 0.016], mix: [0.12, 0.04, 0.03], push: [0.08, 0.035, 0.022], carry: [0.4, 0.85, 1.0] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const FWD = new V3(0, 0, -1);

export default class MagnetGlove extends Booth {
  static info = {
    id: 'magnet', name: 'Magnet Glove', icon: 'magnet',
    how: 'Point the glove, hold the trigger to pull scrap in, drop it in its bin. Grip pushes!', ace: 'A perfect sort: all twelve in their own bins, in time',
    items: 1, shell: { w: 2.8, d: 2.4, walls: false, back: false, counter: false }, wrap: 1.3,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0], T = L.table, B = L.bins;
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.colors = { gear: p.gold, spring: p.teal, bolt: p.red };
    // the bench (or the belt) the scrap lies on
    k.box(T.w, 0.06, T.d, [0, T.y - 0.03, T.z], L.belt ? p.dark : p.wood, { collide: true, mat: L.belt ? 'rubber' : 'wood' });
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(0.05, T.y - 0.06, 0.05, [s * (T.w / 2 - 0.05), (T.y - 0.06) / 2, T.z + t * (T.d / 2 - 0.05)], p.trim, {});
    for (const s of [-1, 1]) k.box(T.w + 0.02, 0.05, 0.02, [0, T.y + 0.02, T.z + s * (T.d / 2 + 0.01)], p.metal, { collide: true, mat: 'metal' });   // lips keep pieces on
    if (L.belt) for (let i = 0; i <= 8; i++) k.cyl(0.03, 0.03, T.d + 0.02, [-T.w / 2 + T.w * i / 8, T.y - 0.07, T.z], p.metal, { rot: [Math.PI / 2, 0, 0], seg: 8 });
    if (L.belt) for (let i = 0; i < 12; i++) k.box(0.012, 0.004, T.d * 0.9, [-T.w / 2 + T.w * (i + 0.5) / 12, T.y + 0.001, T.z], p.metal, { ground: false });
    // the bins: open boxes on stands, a coloured plate and a model of their kind on the front
    this.bins = B.order.map((kind, i) => {
      const x = B.xs[i], w = B.w, h = 0.16, y = B.y, z = B.z, c = this.colors[kind];
      k.box(w, 0.02, w, [x, y - h, z], p.trim, { collide: true, mat: 'metal' });
      for (const s of [-1, 1]) { k.box(0.015, h, w, [x + s * w / 2, y - h / 2, z], p.metal, { collide: true, mat: 'metal' }); k.box(w, h, 0.015, [x, y - h / 2, z + s * w / 2], p.metal, { collide: true, mat: 'metal' }); }
      k.box(0.04, y - h, 0.04, [x, (y - h) / 2, z], p.post, {});
      k.box(w * 0.8, 0.07, 0.01, [x, y - 0.06, z + w / 2 + 0.01], c, { ground: false });
      const ic = this._shape(kind, 0.8);
      ic.applyMatrix4(new THREE.Matrix4().makeRotationX(kind === 'gear' ? Math.PI / 2 : 0).setPosition(x, y + 0.06, z + w / 2 + 0.02));
      k.parts.push(ic);
      // gold rims, a stepped foot, a lamp in the bin's colour
      for (const s of [-1, 1]) { k.box(w + 0.03, 0.012, 0.012, [x, y + 0.004, z + s * w / 2], p.gold, { ground: false }); k.box(0.012, 0.012, w + 0.03, [x + s * w / 2, y + 0.004, z], p.gold, { ground: false }); }
      k.box(0.12, 0.04, 0.12, [x, 0.12, z], p.trim, {}); k.box(0.08, 0.03, 0.08, [x, 0.155, z], p.gold, {});
      k.sphere(0.014, [x, y - h + 0.03, z + w / 2 + 0.012], c, { glow: true, seg: 8, ground: false });
      return { kind, x, z, y, w, h };
    });
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(0.075, 0.03, 0.075, [s * (T.w / 2 - 0.05), 0.115, T.z + t * (T.d / 2 - 0.05)], p.gold, {});
    chevrons(k, p, -T.w / 2 + 0.1, T.w / 2 - 0.1, T.y - 0.05, T.z + T.d / 2 + 0.012, 0.07);
    deco(k, p, 0, 0.1, L.far ? -2.1 : -1.6, 1.8, 1.25);
    this.buildYard();
    if (L.far) { k.box(1.5, 0.05, 0.42, [0, B.y - 0.18, B.z], p.wood, { collide: true }); }
    // the clock
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.025, 0.01), this.barMat);
    this.bar.position.set(0, T.y + 0.25, T.z - T.d / 2 - 0.05); this.root.add(this.bar);

    // the scrap: three of each kind, laid out the same every turn
    this.scrap = [];
    const spots = L.belt ? [...Array(12)].map((_, i) => [-0.86 + i * 0.156, 0]) : [...Array(12)].map((_, i) => [-0.45 + (i % 4) * 0.3 + (i / 4 | 0) * 0.05 - 0.05, -0.13 + (i / 4 | 0) * 0.13 + ((i * 7) % 3 - 1) * 0.012]);
    const order = ['gear', 'bolt', 'spring', 'spring', 'gear', 'bolt', 'bolt', 'spring', 'gear', 'gear', 'spring', 'bolt'];
    spots.forEach(([x, z], i) => {
      const kind = order[i], s = this._body(kind, [x * (L.belt ? 1 : T.w / 1.3), T.y + 0.03, T.z + z * (T.d / 0.5)]);
      s.kind = kind; this.scrap.push(s); this.targets.push(s);
    });
    this.onStep(dt => this._step(dt));
  }
  // ---- the scrapyard: the red canyon, the deco gate, a heap of scrap on a mound, a lifting-magnet crane
  buildYard() {
    const k = this.kit, p = this.pal;
    canyon(k, p, { w: 2.8, z: -2.32, h: 2.1, seed: 2 });
    gate(k, p, { w: 2.8, z: -1.45 });
    // the heap: a low mound with gears, springs and bolts strewn over it (static copies of the real pieces)
    const hx = -0.98, hz = -2.0;
    k.sphere(0.34, [hx, 0.06, hz], p.stone ?? p.red, { scale: [1.2, 0.55, 0.9], seg: 12 });
    KINDS.forEach((kind, j) => { for (let i = 0; i < 3; i++) {
      const a = (i * 3 + j) * 0.7, r = 0.08 + 0.1 * rnd01(i * 3 + j, 5), g = this._shape(kind, 1.25);
      g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(a, a * 1.7, a * 0.6)).setPosition(hx + Math.cos(a) * r * 1.2, 0.2 + 0.08 * (1 - r / 0.18), hz + Math.sin(a) * r * 0.9));
      k.parts.push(g);
    } });
    // the crane: a chrome mast with gold bands, an arm out over the yard, a big disc magnet hanging on a chain
    const cx = 0.98, cz = -1.98;
    k.box(0.22, 0.12, 0.22, [cx, 0.16, cz], p.trim, {});
    k.cyl(0.045, 0.06, 1.9, [cx, 1.05, cz], p.white, { seg: 10 });
    for (const y of [0.6, 1.1, 1.6]) k.cyl(0.065, 0.065, 0.025, [cx, y, cz], p.gold, { seg: 10 });
    k.box(0.62, 0.06, 0.06, [cx - 0.27, 1.95, cz], p.trim, {});
    k.box(0.4, 0.02, 0.02, [cx - 0.16, 1.78, cz], p.gold, { rot: [0, 0, 0.42] });
    k.cyl(0.004, 0.004, 0.3, [cx - 0.52, 1.79, cz], p.metal, { seg: 4 });
    k.cyl(0.11, 0.12, 0.06, [cx - 0.52, 1.61, cz], p.metal, { seg: 18 });
    k.torus(0.115, 0.01, [cx - 0.52, 1.6, cz], p.red, { rot: [Math.PI / 2, 0, 0], seg: 18, tseg: 5 });
    k.cyl(0.07, 0.07, 0.008, [cx - 0.52, 1.576, cz], p.accent, { seg: 16, glow: true, ground: false });
  }

  // one piece's look (painted geometry): a toothed gear, a coil spring, a hex bolt; scale 1 = real size
  _shape(kind, sc = 1) {
    const c = this.colors[kind], m = this.pal.metal, parts = [];
    if (kind === 'gear') {
      parts.push({ geom: new THREE.CylinderGeometry(0.04, 0.04, 0.014, 18), color: c });
      parts.push({ geom: new THREE.CylinderGeometry(0.012, 0.012, 0.016, 10), color: this.pal.dark });
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; parts.push({ geom: new THREE.BoxGeometry(0.014, 0.012, 0.014), color: c, pos: [Math.cos(a) * 0.045, 0, Math.sin(a) * 0.045], rot: [0, -a, 0] }); }
    } else if (kind === 'spring') {
      for (let i = 0; i < 5; i++) parts.push({ geom: new THREE.TorusGeometry(0.018, 0.0045, 5, 14), color: c, pos: [0, 0, -0.03 + i * 0.015], rot: [0, 0.18, 0] });
    } else {
      parts.push({ geom: new THREE.CylinderGeometry(0.019, 0.019, 0.014, 6), color: c, pos: [0, 0, -0.035], rot: [Math.PI / 2, 0, 0] });
      parts.push({ geom: new THREE.CylinderGeometry(0.008, 0.008, 0.07, 8), color: m, pos: [0, 0, 0.005], rot: [Math.PI / 2, 0, 0] });
    }
    const g = merged(parts); if (sc !== 1) g.scale(sc, sc, sc);
    return g;
  }
  _body(kind, pos) {
    const shapes = kind === 'gear' ? [{ type: 'cyl', r: 0.047, hh: 0.008 }]
      : [{ type: 'capsule', r: kind === 'spring' ? 0.022 : 0.012, hh: 0.03, quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) },
        ...(kind === 'bolt' ? [{ type: 'cyl', r: 0.02, hh: 0.008, pos: new V3(0, 0, -0.035), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }] : [])];
    const t = this.kit.thing(this._shape(kind), this.game.material(0, 'vertex'), pos, shapes, { mass: 0.12, mat: 'metal', group: SCRAP_G, linDamp: 0.02, angDamp: 0.6, ccd: true });
    t.body.setGravityScale(MARS, true);
    return t;
  }

  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.BoxGeometry(0.075, 0.035, 0.1), color: p.metal, pos: [0, 0, -0.02] },
      { geom: new THREE.CylinderGeometry(0.042, 0.046, 0.07, 14), color: p.trim, pos: [0, 0, 0.06], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.03, 0.011, 8, 16, Math.PI), color: p.red, pos: [0, 0, -0.085], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.022, 0.022, 0.02), color: p.white, pos: [0.03, 0, -0.1] },
      { geom: new THREE.BoxGeometry(0.022, 0.022, 0.02), color: p.white, pos: [-0.03, 0, -0.1] },
      { geom: new THREE.BoxGeometry(0.08, 0.008, 0.02), color: p.gold, pos: [0, 0.021, 0.02] },
      // finger plates with gold knuckle studs, a cuff with chevrons, a little gauge on the back of the hand
      ...[-1.5, -0.5, 0.5, 1.5].map(i => ({ geom: new THREE.BoxGeometry(0.016, 0.01, 0.05), color: p.trim, pos: [i * 0.018, 0.021, -0.045] })),
      ...[-1.5, -0.5, 0.5, 1.5].map(i => ({ geom: new THREE.SphereGeometry(0.005, 6, 4), color: p.gold, pos: [i * 0.018, 0.027, -0.025] })),
      { geom: new THREE.CylinderGeometry(0.048, 0.048, 0.008, 16), color: p.gold, pos: [0, 0, 0.095], rot: [Math.PI / 2, 0, 0] },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.022, 0.005, 0.004), color: p.gold, pos: [s * 0.008, 0.046, 0.075], rot: [0, 0, s * 0.6] })),
      { geom: new THREE.CylinderGeometry(0.014, 0.014, 0.006, 14), color: p.cream, pos: [0, 0.022, 0.0] },
      { geom: new THREE.TorusGeometry(0.014, 0.002, 4, 14), color: p.gold, pos: [0, 0.025, 0.0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.002, 0.002, 0.012), color: p.red, pos: [0.003, 0.026, -0.003], rot: [0, 0.5, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.3, 1.2, STAND - 0.1], [{ type: 'box', hx: 0.04, hy: 0.02, hz: 0.06 }], { mat: 'metal', mass: 0.4 });
    // the coil round the wrist: dim teal at rest, bright while the magnet pulls, gold while it holds a piece
    this.coilMat = new THREE.MeshBasicMaterial({ color: p.accent });
    this.coil = new THREE.Mesh(merged([0.04, 0.055, 0.07].map(z => ({ geom: new THREE.TorusGeometry(0.0465, 0.0035, 4, 18), color: 0xffffff, glow: true, pos: [0, 0, z] }))), this.coilMat);
    t.mesh.add(this.coil);
    this.glove = this.item(t, { kind: 'glove', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.08 });
    return this.glove;
  }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.04; return v; }
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.right = 0; this.wrong = 0; this.tgt = null; this.caught = null; this.wornAt = 0;
    this.Hprev = null; this.Hvel = new V3(); this.spent = false;
    this.coilMat?.color.set(this.pal.accent).multiplyScalar(0.6);
    for (const s of this.scrap) { s.binned = null; s.ground = 0; s.body.setGravityScale(MARS, true); s.body.setBodyType(0, true); }
    this.bar.scale.x = 1; this.detail = '';
  }

  // ------------------------------------------------------------------ the glove's ray and palm (world)
  ray() {
    const h = this.glove.hand;
    if (!h) return null;
    return { o: h.aimPos.clone(), d: h.aimDir.clone().normalize(), H: h.pos.clone().addScaledVector(h.aimDir, HOLD) };
  }
  pointed(r, maxAlong = RANGE) {
    let best = null, bd = 1e9;
    for (const s of this.scrap) {
      if (s.binned || s === this.caught) continue;
      const to = s.position.clone().sub(r.o), along = to.dot(r.d);
      if (along < 0.05 || along > maxAlong) continue;
      const perp = to.addScaledVector(r.d, -along).length();
      if (perp < 0.06 + 0.05 * along && perp < bd) { bd = perp; best = s; }
    }
    return best;
  }

  // ------------------------------------------------------------------ per frame: wearing, pulling, pushing, the clock
  tick(dt) {
    if (this.state !== 'play') return;
    const g = this.glove, h = g.hand;
    if (g.state === 'held' && h) {
      if (h.holdBtn !== 'worn') { h.holdBtn = 'worn'; this.wornAt = this.turnTime; }   // you wear it: it stays on for the turn
      if (this.t0 < 0) { this.t0 = this.turnTime; this.game.audio?.play('whistle', { pos: g.position }); }
    }
    if (this.t0 >= 0 && !this.ended) {
      const rt = this.turnTime - this.t0;
      this.bar.scale.x = Math.max(0.001, 1 - rt / (this.L.round || ROUND));
      if (rt >= (this.L.round || ROUND)) this._end();
    }
    const r = g.state === 'held' ? this.ray() : null;
    if (r) { if (this.Hprev) this.Hvel.copy(r.H).sub(this.Hprev).multiplyScalar(1 / Math.max(dt, 1e-3)); this.Hprev = r.H.clone(); } else this.Hprev = null;
    const on = !!r && !this.ended && h.trigger > 0.5;
    this.coilMat.color.set(this.caught ? this.pal.gold : on ? this.pal.bulb2 : this.pal.accent).multiplyScalar(on || this.caught ? 1 : 0.6);
    if (!on) this.spent = false;   // after a push the magnet waits for a fresh squeeze of the trigger
    if (on && !this.spent && !this.tgt && !this.caught) { this.tgt = this.pointed(r); if (this.tgt) { this.tgt.body.setGravityScale(0, true); this.tgt.body.wakeUp(); h.pulse(0.2, 20); } }
    if (!on && (this.tgt || this.caught)) this._drop(this.Hvel);
    if (r && h.down('grip') && this.turnTime - this.wornAt > 0.25 && !this.ended) {
      h.pulse(0.6, 40); this.game.audio?.play('boing', { pos: r.H, strength: 0.5 });
      const v = r.d.clone().multiplyScalar(PUSH_V).add(this.Hvel.clone().multiplyScalar(0.3));
      if (this.caught) { this._drop(v); this.spent = true; }
      else { const s = this.pointed(r, 1.4); if (s) { s.body.wakeUp(); s.body.setLinvel({ x: r.d.x * PUSH_V * 0.6, y: r.d.y * PUSH_V * 0.6 + 0.5, z: r.d.z * PUSH_V * 0.6 }, true); } }
    }
    this._bins(dt);
  }
  _drop(v) {
    const s = this.caught || this.tgt;
    this.caught = null; this.tgt = null;
    if (!s) return;
    if (s.body.bodyType() !== 0) s.body.setBodyType(0, true);
    s.body.setGravityScale(MARS, true);
    s.body.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
    s.body.wakeUp();
  }

  // physics rate: the pull, the lock to the palm, the belt
  _step(dt) {
    const r = this.glove.state === 'held' ? this.ray() : null;
    if (this.tgt && r) {
      const s = this.tgt, p = s.position, d = r.H.clone().sub(p), dist = d.length();
      if (dist < LOCK) {
        this.caught = s; this.tgt = null;
        s.body.setBodyType(2, true);
        this.glove.hand?.pulse(0.45, 30);
        this.game.audio?.play('tick', { pos: r.H, strength: 0.6 });
      } else if (dist > RANGE + 0.4) this._drop(new V3());
      else {
        const vd = d.multiplyScalar(Math.min(PULL_V, 0.6 + 3 * dist) / dist), v = s.body.linvel(), k = Math.min(1, 12 * dt);
        s.body.setLinvel({ x: v.x + (vd.x - v.x) * k, y: v.y + (vd.y - v.y) * k, z: v.z + (vd.z - v.z) * k }, true);
        const w = s.body.angvel(); s.body.setAngvel({ x: w.x * 0.9, y: w.y * 0.9, z: w.z * 0.9 }, true);
      }
    }
    if (this.caught && r) this.caught.body.setNextKinematicTranslation({ x: r.H.x, y: r.H.y, z: r.H.z });
    else if (this.caught) this._drop(new V3());
    if (this.L.belt && this.state !== 'idle') {
      const T = this.L.table, dir = new V3(1, 0, 0).applyQuaternion(this.rootQ);
      for (const s of this.scrap) {
        if (s === this.tgt || s === this.caught || s.binned) continue;
        const l = this.kit.toLocal(s.position);
        if (Math.abs(l.z - T.z) > T.d / 2 || l.y > T.y + 0.06 || l.y < T.y - 0.02) continue;
        if (l.x > T.w / 2 - 0.06) { const w = this.kit.toWorld([-T.w / 2 + 0.07, T.y + 0.03, l.z]); s.body.setTranslation(w, true); continue; }
        const v = s.body.linvel(); s.body.wakeUp();
        s.body.setLinvel({ x: dir.x * this.L.belt + (v.x - dir.x * this.L.belt) * 0.8, y: v.y, z: dir.z * this.L.belt + (v.z - dir.z * this.L.belt) * 0.8 }, true);
      }
    }
  }

  // which bin a piece has come to rest in; anything on the ground goes back to the heap
  _bins(dt) {
    for (const s of this.scrap) {
      if (s.binned || s === this.tgt || s === this.caught) continue;
      const l = this.kit.toLocal(s.position);
      if (l.y < 0.35) {
        s.ground += dt;
        if (s.ground > 1.0) { s.ground = 0; s.body.setBodyType(0, true); s.body.setTranslation(s.home.p, true); s.body.setLinvel({ x: 0, y: 0, z: 0 }, true); s.body.setRotation(s.home.q, true); }
        continue;
      }
      s.ground = 0;
      if (this.ended || this.t0 < 0) continue;
      const b = this.bins.find(b => Math.abs(l.x - b.x) < b.w / 2 && Math.abs(l.z - b.z) < b.w / 2 && l.y < b.y && l.y > b.y - b.h - 0.03);
      if (!b || s.speed() > 0.25) continue;
      s.binned = b;
      const at = this.kit.toWorld([b.x, b.y + 0.15, b.z]);
      if (b.kind === s.kind) {
        this.right++;
        this.award(PTS, s.kind, at);
        this.game.audio?.play('ding', { pos: at, strength: 0.5 });
        this.game.fx?.burst?.('sparkle', at, this.colors[s.kind], 0.5);
      } else {
        this.wrong++;
        this.game.audio?.play('nope', { pos: at });
        this.game.fx?.say?.(`That ${s.kind} isn't a ${b.kind}!`, at);
      }
      this.detail = `${this.right} sorted${this.wrong ? `, ${this.wrong} wrong` : ''}`;
      if (this.scrap.every(x => x.binned)) this._end();
    }
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    this._drop(new V3());
    const at = this.kit.toWorld([0, 1.5, this.L.bins.z]);
    if (this.right === this.scrap.length && !this.wrong) { this.game.fx?.burst?.('confetti', at, this.pal.gold); this.makeAce(at); this.detail = 'A perfect sort!'; }
    else this.game.audio?.play(this.scrap.every(x => x.binned) ? 'cheer' : 'buzzer', { pos: at });
    this.later(1.0, () => this.clear());
  }
  busy() { return false; }
  afterThrow(item) { if (item === this.glove) this.toTray(item); }
  finish() { this._drop(new V3()); super.finish(); }
  aimTargets() { return this.scrap.filter(s => !s.binned).map(s => s.position.clone()); }

  // ------------------------------------------------------------------ a scripted player
  // Puts the glove on, points at the nearest loose piece, holds the trigger until it locks on, carries it over its bin
  // (or, on Far Bins, points along a lob and presses the grip) and lets go. Thinking time, pointing, carrying and lob aim
  // wobble by skill, and now and then a kid mixes up a kind.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd), h = d.hand(side);
    const P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const day = 0.6 + 0.9 * rnd(); P.react *= day; P.carry /= day;   // some turns they're quicker than others
    const look = dir => new Q().setFromUnitVectors(FWD, dir.clone().normalize());
    const wob = (dir, a) => dir.clone().applyAxisAngle(new V3(0, 1, 0), a * g()).applyAxisAngle(new V3(1, 0, 0).applyQuaternion(this.rootQ), a * g()).normalize();
    await d.grab(side, this.glove, this.kit.toWorld([0.12, 1.15, STAND - 0.2]));
    await d.set(side, 'grip', 0);
    const home = this.kit.toWorld([0.1, 1.15, STAND - 0.25]);
    while (alive()) {
      const left = this.scrap.filter(s => !s.binned && s.position.y > this.root.position.y + 0.5 && this.kit.toLocal(s.position).z < -0.5);
      if (!left.length) { await d.wait(side, 0.2); continue; }
      const s = left.sort((a, b) => a.position.distanceTo(h.pos) - b.position.distanceTo(h.pos))[0];
      await d.wait(side, P.react * (0.7 + 0.6 * rnd()));
      if (!alive()) break;
      const wobble = wob(new V3(0, 0, -1), P.point).sub(new V3(0, 0, -1));
      // point at it and pull (keep pointing as it comes)
      await d.custom(side, (hh, t) => {
        const dir = s.position.clone().sub(hh.pos).normalize().add(t < 0.25 ? wobble : new V3()).normalize();
        hh.quat.copy(look(dir)); hh.aimQuat.copy(hh.quat); hh.aimPos.copy(hh.pos);
        if (t > 0.25) hh.trigger = 1;
        return this.caught === s || t > 2.6 || !alive() || (t > 0.4 && !this.tgt && !this.caught);
      });
      if (this.caught !== s) { await d.set(side, 'trigger', 0); continue; }
      const kind = rnd() < P.mix ? KINDS[(KINDS.indexOf(s.kind) + 1 + (rnd() < 0.5 ? 1 : 0)) % 3] : s.kind;
      const b = this.bins.find(b => b.kind === kind);
      if (!this.L.far) {
        const over = this.kit.toWorld([b.x + P.drop * g(), b.y + 0.07, b.z + P.drop * g()]);
        const dir = new V3(0, -0.55, -0.83).applyQuaternion(this.rootQ).normalize();
        const hp = over.clone().addScaledVector(dir, -HOLD), dist = hp.distanceTo(h.pos);
        await d.move(side, hp, Math.max(0.3, dist / P.carry), look(dir));
        await d.wait(side, 0.15);
        await d.set(side, 'trigger', 0);
        await d.wait(side, 0.25);
      } else {
        const lp = this.kit.toWorld([0.05, 1.2, STAND - 0.3]);
        await d.move(side, lp, 0.45);
        const tgt = this.kit.toWorld([b.x, b.y - 0.06, b.z]);
        let v = new V3(0, 0, -1).applyQuaternion(this.rootQ);
        for (let k = 0; k < 3; k++) { const H0 = lp.clone().addScaledVector(v.clone().normalize(), HOLD); v = velForSpeed(H0, tgt, PUSH_V, true, 3.71) || tgt.clone().sub(H0); }   // a lob: the high arc drops in
        const dir = wob(v, P.push);
        await d.move(side, lp, 0.25, look(dir));
        await d.wait(side, 0.15);
        await d.set(side, 'grip', 1); await d.wait(side, 0.05); await d.set(side, 'grip', 0);
        await d.set(side, 'trigger', 0);
        await d.wait(side, 0.6);
      }
      await d.move(side, home, 0.3);
    }
  }
}

// ------------------------------------------------------------------ Rover Yard scenery (round six detail pass)
// Static, merged into the booth's one mesh, no colliders: nothing here touches play.
const fr = x => x - Math.floor(x);
const rnd01 = (i, s) => fr(Math.sin(i * 12.9898 + s * 78.233) * 43758.5453);
const tint = (c, i, s, a = 0.07) => new THREE.Color(c).multiplyScalar(1 - a + 2 * a * rnd01(i, s));

// An Art Deco workshop front: a stepped panel, chrome side pylons with teal glass, gold bands and a sunburst
function deco(k, p, x, y, z, w, h) {
  k.box(w, h, 0.06, [x, y + h / 2, z], p.trim, {});
  k.box(w - 0.1, h - 0.1, 0.02, [x, y + h / 2, z + 0.035], p.wall, { ground: false });
  k.box(w - 0.1, 0.02, 0.025, [x, y + h - 0.09, z + 0.045], p.gold, { ground: false });
  k.box(w * 0.72, 0.14, 0.06, [x, y + h + 0.07, z], p.trim, {});
  k.box(w * 0.46, 0.14, 0.06, [x, y + h + 0.21, z], p.trim, {});
  k.box(w * 0.72 + 0.02, 0.018, 0.07, [x, y + h + 0.14, z], p.gold, { ground: false });
  const cy = y + h + 0.28;
  for (let i = 0; i < 11; i++) { const a = Math.PI * (0.06 + 0.88 * i / 10); k.box(0.022, i % 2 ? 0.24 : 0.3, 0.015, [x + Math.cos(a) * (i % 2 ? 0.21 : 0.24), cy + Math.sin(a) * (i % 2 ? 0.21 : 0.24), z + 0.04], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
  k.cyl(0.1, 0.1, 0.03, [x, cy, z + 0.05], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false });
  k.cyl(0.06, 0.06, 0.035, [x, cy, z + 0.055], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false, glow: true });
  // side pylons: chrome shafts with stepped caps and a strip of teal glass
  for (const s of [-1, 1]) {
    const px = x + s * (w / 2 + 0.06);
    k.box(0.12, h + 0.25, 0.12, [px, y + (h + 0.25) / 2, z], p.white, { shade: 0.1 });
    for (let j = 0; j < 3; j++) k.box(0.15 - j * 0.04, 0.06, 0.15 - j * 0.04, [px, y + h + 0.28 + j * 0.06, z], j % 2 ? p.gold : p.trim, {});
    k.box(0.03, h * 0.6, 0.01, [px, y + h * 0.45, z + 0.062], p.accent, { glow: true, ground: false });
    for (let j = 0; j < 3; j++) k.box(0.13, 0.02, 0.13, [px, y + 0.25 + j * h * 0.35, z], p.gold, {});
  }
  // chevrons along the foot
  for (let i = 0; i < Math.floor(w / 0.24); i++) for (const s of [-1, 1]) k.box(0.1, 0.02, 0.01, [x - w / 2 + 0.12 + i * 0.24 + s * 0.035, y + 0.12, z + 0.05], p.gold, { rot: [0, 0, s * 0.6], ground: false });
}

// The red canyon that closes the view: layered strata stepped like a mesa (a taller, darker row behind), rock pillars at
// the sides, dunes and loose rocks on the floor. w: width, z: front face of the wall, h: height in the middle.
function canyon(k, p, { w, z, h = 2.2, seed = 1, pillars = true, floor = true }) {
  const sand = p.sand ?? p.floor, stone = p.stone ?? p.wood, bands = [stone, p.red, sand, p.deck ?? stone, stone];
  const n = Math.max(5, Math.round(w / 0.36)), cw = w / n;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + cw * (i + 0.5), edge = Math.abs(x) / (w / 2), hh = h * (0.8 + 0.25 * edge + 0.14 * rnd01(i, seed));
    for (let j = 0; j < 5; j++) {
      const bh = hh / 5, dz = (j % 2) * 0.05 + rnd01(i * 7 + j, seed) * 0.04;
      k.box(cw * 1.02, bh * 1.01, 0.38 + dz, [x, bh * (j + 0.5), z - 0.19 + dz / 2], tint(bands[(i + j + seed) % 5], i * 5 + j, seed), { shade: 0.08 });
    }
    if (i % 2 === seed % 2) k.box(cw * 0.78, 0.07, 0.3, [x, hh + 0.035, z - 0.2], tint(sand, i, seed + 3), { shade: 0.05 });
  }
  const n2 = Math.ceil(n / 2), cw2 = w / n2;
  for (let i = 0; i < n2; i++) {
    const x = -w / 2 + cw2 * (i + 0.5), hh = h * (1.15 + 0.2 * rnd01(i + 40, seed));
    for (let j = 0; j < 4; j++) k.box(cw2 * 1.01, hh / 4 * 1.01, 0.34, [x, hh / 4 * (j + 0.5), z - 0.57], tint(bands[(i + j + 2) % 5], i * 3 + j + 90, seed).multiplyScalar(0.86), { shade: 0.06 });
  }
  if (pillars) for (const s of [-1, 1]) for (const [dz, ph, r] of [[0.32, 1.7, 0.15], [0.78, 1.35, 0.12]]) {
    const px = s * (w / 2 - 0.16), pz = z + dz, hgt = ph * (0.92 + 0.16 * rnd01(dz * 10 + s, seed));
    k.cyl(r * 0.78, r, hgt, [px, hgt / 2, pz], tint(stone, dz * 9 + s, seed), { seg: 6 });
    k.cyl(r * 0.84, r * 0.84, 0.1, [px, hgt * 0.55, pz], p.red, { seg: 6 });
    k.cyl(r * 0.84, r * 0.86, 0.06, [px, hgt * 0.3, pz], tint(p.deck ?? stone, dz + s, seed), { seg: 6 });
    k.cyl(r * 0.55, r * 0.78, 0.2, [px, hgt + 0.1, pz], sand, { seg: 6 });
  }
  if (floor) {
    for (const s of [-1, 1]) {
      k.sphere(0.5, [s * (w / 2 - 0.35), 0.08, z + 0.3], tint(sand, s + 5, seed), { scale: [1.5, 0.3, 0.9], seg: 14, shade: 0.1 });
      for (let i = 0; i < 4; i++) {
        const r = 0.035 + 0.04 * rnd01(i + s * 11, seed);
        k.add(new THREE.DodecahedronGeometry(r, 0), [s * (w / 2 - 0.12 - 0.25 * rnd01(i + 20 + s, seed)), 0.1 + r * 0.5, z + 0.5 + 0.5 * rnd01(i + 30 + s, seed)], tint(stone, i + s * 3, seed, 0.12), { rot: [i, i * 2.1, 0] });
      }
    }
  }
}

// A chrome Art Deco gate over the booth: stepped pylons with gold bands, teal glass and lamp globes, a lintel with
// chevrons and a gold sunburst fan. lintel: false leaves the sky open (only the pylons stand).
function gate(k, p, { w, z, h = 2.3, fan = 0.46, lintel = true }) {
  const x0 = w / 2 - 0.12;
  for (const s of [-1, 1]) {
    const x = s * x0;
    k.box(0.2, 0.14, 0.2, [x, 0.17, z], p.trim, {});
    k.box(0.13, h - 0.24, 0.13, [x, 0.24 + (h - 0.24) / 2, z], p.white, { shade: 0.12 });
    for (let j = 0; j < 4; j++) k.box(0.15, 0.024, 0.15, [x, 0.6 + j * (h - 0.8) / 3, z], p.gold, {});
    k.box(0.024, h * 0.5, 0.006, [x, h * 0.55, z + 0.068], p.accent, { glow: true, ground: false });
    for (let j = 0; j < 3; j++) k.box(0.2 - j * 0.05, 0.07, 0.2 - j * 0.05, [x, h + 0.035 + j * 0.07, z], j % 2 ? p.gold : p.trim, {});
    k.cyl(0.012, 0.012, 0.08, [x, h + 0.25, z], p.gold, { seg: 6 });
    k.sphere(0.045, [x, h + 0.32, z], p.bulb, { glow: true, seg: 10 });
  }
  if (!lintel) return;
  k.box(2 * x0, 0.08, 0.1, [0, h, z], p.trim, {});
  k.box(2 * x0, 0.022, 0.11, [0, h - 0.045, z], p.gold, { ground: false });
  for (let i = 0; i < Math.floor(2 * x0 / 0.22) - 2; i++) for (const s of [-1, 1]) k.box(0.07, 0.014, 0.008, [-x0 + 0.33 + i * 0.22 + s * 0.024, h, z + 0.054], p.gold, { rot: [0, 0, s * 0.6], ground: false });
  const cy = h + 0.05;
  for (let i = 0; i < 13; i++) {
    const a = Math.PI * (i + 0.5) / 13, len = i % 2 ? fan * 0.72 : fan;
    k.box(0.03, len, 0.018, [Math.cos(a) * (0.14 + len / 2), cy + Math.sin(a) * (0.14 + len / 2), z], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.15, 0.15, 0.035, [0, cy, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
  k.cyl(0.095, 0.095, 0.045, [0, cy, z + 0.004], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false, glow: true });
}

// a row of gold chevrons along x (on the front face of a stand, desk or rim)
function chevrons(k, p, x0, x1, y, z, size = 0.1, col = p.gold) {
  const n = Math.max(1, Math.floor((x1 - x0) / (size * 2.4)));
  for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / n; for (const s of [-1, 1]) k.box(size, size * 0.2, 0.008, [x + s * size * 0.34, y, z], col, { rot: [0, 0, s * 0.6], ground: false }); }
}

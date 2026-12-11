// METEOR CATCH: a padded catcher's mitt on a stand, and far down the red canyon an Art Deco meteor mortar (or two crater
// vents) that lobs glowing toy meteorites at you on long, slow Mars arcs (g = 3.71, so they hang up high and drop in
// gently). Put the mitt on (pick it up: that starts the 40 s round) and catch them: hold the mitt where one comes down and
// squeeze the trigger to snap the mitt shut just as it lands in the pocket. No squeeze, and it bounces out.
// Hot red meteors come too: let them pass. One that touches your mitt (caught or brushed) burns: it costs points and
// spoils the ACE. They tend to land where the last good one did, so catch, then move.
// Real-life trick (catching a fly ball): don't watch your glove, watch the ball; read the arc early, get the glove to the
// spot and wait for it with the pocket facing the ball, and close the glove as it hits, not before (too early and it
// bounces off the closed fingers, too late and it pops out). Two hands, or the glove tilted up, makes a bigger target.
// Here: every turn of a layout lobs the same meteors from the same launchers at the same moments (a fixed show, so a
// family compares fairly). The launcher glows for half a second before each shot. A catch needs the meteor to reach the
// pocket from the front, and the trigger squeezed from 0.1 s before it reaches the pocket to 0.16 s after.
// Points: big slow meteors 4, medium 6, small fast ones 9, the gold meteor 12 (raw), a red burn -6; scaled so catching
// every one you could is 99. ACE: catch the gold meteor (the finale) with no red one touched all round.
// Layouts: Meteor Shower (one mortar, the spread widens as the round goes on), Crossfire (two vents, left and right,
// taking turns; the meteors come in on a slant), Pairs (two mortars fire together: two meteors land at once, far
// apart; take the better one, and every other pair a red one lands first on the near one's spot).
import { THREE, V3, Q, clamp, rng } from '../core/util.js';
import { merged } from '../core/kit.js';
import * as Deco from './mars-deco.js';
import { Booth } from './base.js';

const STAND = 0.4, ZC = STAND - 0.62;             // you stand here (all lines); meteors land on the plane z = ZC
const GM = 3.71, ROUND = 40;                     // Mars gravity; round length (s)
const POCKET = new V3(0, 0.03, -0.1), POCKET_R = 0.07, MITT_R = 0.1;   // the pocket in the mitt's frame, catch radius
const PRE = 0.1, POST = 0.16, FACE = -0.15;      // squeeze window around the moment it reaches the pocket; front check
const SIZES = { big: { r: 0.07, T: 3.2, val: 4 }, mid: { r: 0.05, T: 2.7, val: 6 }, small: { r: 0.035, T: 2.2, val: 9 }, gold: { r: 0.04, T: 2.3, val: 12 } };
const RED = { r: 0.055, T: 2.6, burn: 6 };
const TILT = 0.4;                                 // a relaxed mitt faces a little upward
const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0);

// sources: launcher muzzles (booth-local). gap: time between landings at the start and the end. spread: x reach at start/end.
const LAYOUTS = [
  { name: 'Meteor Shower', src: [[0, 1.1, -8.3]], gap: [1.75, 1.2], spread: [0.25, 0.55], redEvery: 4, after: -1, seed: 7101 },
  { name: 'Crossfire', src: [[-2.5, 0.45, -6.4], [2.5, 0.45, -6.4]], gap: [1.7, 1.2], spread: [0.4, 0.55], redEvery: 4, after: 3, alt: true, seed: 7202 },
  { name: 'Pairs', src: [[-1.15, 1.1, -8.0], [1.15, 1.1, -8.0]], gap: [2.2, 1.7], spread: [0.55, 0.55], pairs: true, seed: 7303 },
];
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted catchers: reaction (s), hand speed (m/s), aim error (m), squeeze timing error (s), chance to not see a meteor
// (a red one), chance to pick the better meteor of a pair
const BOT = { react: [0.7, 0.45, 0.28], speed: [0.9, 1.4, 2.0], aim: [0.085, 0.066, 0.04], time: [0.16, 0.11, 0.07], lapse: [0.2, 0.08, 0.02], redLapse: [0.45, 0.18, 0.08], choose: [0.4, 0.75, 0.95] };

// The same show every turn: landing spots that hop 0.2 to 0.5 m, sizes from big early to small late, every few a red one
// landing first on the spot where the next good one will (or on the spot you just caught at), and the gold one as the finale.
function show(L) {
  const r = rng(L.seed), ms = [];
  let a = 4.2, last = [0.1, 1.25], ev = 0, side = 0;
  const add = (o) => { const S = o.kind === 'red' ? RED : SIZES[o.size]; ms.push({ ...o, r: S.r, T: S.T, val: o.kind === 'red' ? 0 : S.val, t: o.arrive - S.T, i: ms.length }); };
  const spot = (k, from, minHop, maxHop) => {
    const sx = L.spread[0] + (L.spread[1] - L.spread[0]) * k;
    for (let n = 0; n < 40; n++) {
      const x = (r() * 2 - 1) * sx, y = 1.08 + r() * 0.34, h = Math.hypot(x - from[0], y - from[1]);
      if (h >= minHop && h <= maxHop) return [x, y];
    }
    return [clamp(-from[0], -sx, sx), 1.25];
  };
  const size = k => { const u = r(); return u < 0.45 - 0.3 * k ? 'big' : u < 0.8 - 0.2 * k ? 'mid' : 'small'; };
  const endAt = ROUND - 4.5;
  while (a < endAt) {
    const k = (a - 4) / (endAt - 4);
    const hot = (p, at, src) => add({ ev: -1, kind: 'red', x: p[0] + (r() - 0.5) * 0.06, y: p[1] + (r() - 0.5) * 0.06, arrive: at, src });
    if (L.pairs) {
      const p1 = spot(k, last, 0.15, 0.5), p2 = spot(k, p1, 0.6, 1.1), s1 = size(k);
      if (ev % 2 === 1) hot(p1, a - 0.5, 1);          // a hot one lands first where the near good one will
      add({ ev, kind: 'n', size: s1, x: p1[0], y: p1[1], arrive: a, src: 0 });
      add({ ev, kind: 'n', size: s1 === 'mid' ? 'small' : 'mid', x: p2[0], y: p2[1], arrive: a + 0.12, src: 1 });
      last = r() < 0.5 ? p1 : p2;
    } else {
      const p = spot(k, last, 0.2, 0.5), src = L.alt ? (side = 1 - side) : 0;
      if (ev % L.redEvery === 1) hot(p, a - 0.5, L.alt ? 1 - src : 0);    // first the hot one, then the good one, same spot
      add({ ev, kind: 'n', size: size(k), x: p[0], y: p[1], arrive: a, src });
      if (ev % L.redEvery === L.after) hot(p, a + 0.6 + 0.2 * r(), L.alt ? 1 - src : 0);   // a hot one where you just caught
      last = p;
    }
    ev++;
    a += L.gap[0] + (L.gap[1] - L.gap[0]) * k;
  }
  // the finale: the gold meteor, with a red one landing on its spot half a second before
  const g = spot(1, last, 0.3, 0.5);
  add({ ev: -1, kind: 'red', x: g[0], y: g[1], arrive: a + 0.3, src: 0 });
  add({ ev, kind: 'gold', size: 'gold', x: g[0], y: g[1], arrive: a + 0.8, src: L.src.length - 1 });
  return ms;
}

export default class MeteorCatch extends Booth {
  static info = {
    id: 'metcatch', name: 'Meteor Catch', icon: 'meteor',
    how: 'Put on the mitt. Hold it where a meteor lands and squeeze the trigger as it hits. Let the red ones pass!',
    ace: 'Catch the gold meteor with no red one touched',
    items: 1, shell: { w: 3.4, d: 9.4, h: 2.6, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.ms = show(L);
    this.rawAll = this._rawAll();
    // ---- the canyon: a sand floor, layered mesas on both sides, a sunburst panel at the back
    k.box(5.2, 0.04, 9.2, [0, 0.12, -4.7], p.sand, { shade: 0.05 });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const z = -2.2 - i * 2.1, w = 0.9 + (i % 2) * 0.3, h = 0.9 + i * 0.35;
      k.box(w, h, 1.9, [s * (3.0 + (i % 2) * 0.25), h / 2, z], i % 2 ? p.stone : p.deck, { shade: 0.3 });
      k.box(w + 0.12, 0.06, 2.0, [s * (3.0 + (i % 2) * 0.25), h * 0.55, z], p.sand, {});
    }
    k.box(4.4, 2.2, 0.1, [0, 1.1, -9.2], p.cream, {});
    for (let i = 0; i < 13; i++) { const a = (i - 6) * 0.22; k.box(0.06, 1.7, 0.02, [Math.sin(a) * 0.95, 0.4 + Math.cos(a) * 0.85, -9.13], i % 2 ? p.gold : p.teal, { rot: [0, 0, -a] }); }
    // ---- the launchers: Deco mortars on stepped plinths, or crater vents in the sand
    this.glows = [];
    for (const [x, y, z] of L.src) {
      if (L.alt) {
        k.torus(0.32, 0.08, [x, 0.16, z], p.stone, { rot: [Math.PI / 2, 0, 0], seg: 20 });
        k.cyl(0.26, 0.26, 0.02, [x, 0.15, z], p.dark, { seg: 18 });
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.box(0.05, 0.02, 0.16, [x + Math.cos(a) * 0.48, 0.14, z + Math.sin(a) * 0.48], p.gold, { rot: [0, -a, 0] }); }
      } else {
        k.cyl(0.42, 0.5, 0.18, [x, 0.09, z], p.trim, { seg: 20 });
        k.cyl(0.32, 0.36, 0.3, [x, 0.33, z], p.cream, { seg: 20 });
        k.cyl(0.34, 0.34, 0.04, [x, 0.49, z], p.gold, { seg: 20 });
        k.cyl(0.13, 0.17, 0.7, [x, y - 0.3, z + 0.06], p.metal, { seg: 16, rot: [0.35, 0, 0] });
        k.torus(0.135, 0.025, [x, y - 0.02, z - 0.06], p.gold, { rot: [Math.PI / 2 + 0.35, 0, 0], seg: 18 });
      }
      const gm = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: p.bulb, transparent: true, opacity: 0.85 }));
      gm.position.set(x, y + 0.02, z); gm.scale.setScalar(0.01);
      this.root.add(gm); this.glows.push(gm);
    }
    // ---- the timer gauge (a bar that burns down) and the dish that collects your catches
    for (const s of [-1, 1]) k.box(0.04, 0.5, 0.04, [s * 0.45, 0.37, -1.3], p.post, {});
    k.box(0.96, 0.05, 0.06, [0, 0.64, -1.3], p.trim, {});
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.03, 0.03), this.barMat);
    this.bar.position.set(0, 0.68, -1.3); this.root.add(this.bar);
    k.cyl(0.03, 0.04, 0.8, [-0.85, 0.4, -0.15], p.post, { seg: 8 });
    k.cyl(0.17, 0.12, 0.05, [-0.85, 0.82, -0.15], p.gold, { seg: 20 });
    this.dishSpots = Array.from({ length: 28 }, (_, i) => { const a = i * 2.4, rr = 0.03 + 0.11 * Math.sqrt((i % 14) / 14); return new V3(-0.85 + Math.cos(a) * rr, 0.87 + (i >= 14 ? 0.035 : 0), -0.15 + Math.sin(a) * rr); });
    this.dish = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.025, 0), new THREE.MeshBasicMaterial({ color: p.bulb }), 28);
    this.dish.frustumCulled = false; this.root.add(this.dish);
    this._decor();
    // ---- the meteors: one instanced mesh, a colour each
    this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), this.ms.length);
    this.mesh.frustumCulled = false; this.root.add(this.mesh);
    const cN = new THREE.Color(p.bulb), cR = new THREE.Color(p.red).lerp(new THREE.Color(0xff6040), 0.3), cG = new THREE.Color(p.gold).lerp(new THREE.Color(0xffffff), 0.15);
    this.ms.forEach((m, i) => this.mesh.setColorAt(i, m.kind === 'red' ? cR : m.kind === 'gold' ? cG : cN.clone().multiplyScalar(m.size === 'small' ? 1 : m.size === 'mid' ? 0.92 : 0.82)));
    this.onStep(dt => this._step(dt));
  }
  // ---- round six (all visual, no colliders, clear of the meteors' arcs): a stage plate where you stand, chrome pylons with
  // gold fans either side of the catching spot (no beam: the arcs come down there), chevrons and lamps on the mortars,
  // lamps down the canyon floor, stepped towers between the mesas, the canyon and spires behind the back panel
  _decor() {
    const k = this.kit, p = this.pal, L = this.L;
    Deco.floorPlate(k, p, { w: 1.6, d: 1.2, z: STAND, y0: 0.06 });
    for (const s of [-1, 1]) { Deco.pylon(k, p, [s * 1.55, -1.5], 2.2, 0.14); Deco.sunburst(k, p, [s * 1.55, 2.44, -1.5], 0.3, 11); Deco.sconce(k, p, [s * 1.55, 1.4, -1.42]); }
    for (const [x, , z] of L.src) {
      if (L.alt) { for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2; k.sphere(0.02, [x + Math.cos(a) * 0.62, 0.16, z + Math.sin(a) * 0.62], i % 2 ? p.bulb : p.accent, { glow: true, seg: 6 }); } continue; }
      Deco.chevrons(k, p, { w: 0.6, y: 0.33, z: z + 0.34, n: 3 });
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; k.box(0.03, 0.22, 0.1, [x + Math.cos(a) * 0.4, 0.29, z + Math.sin(a) * 0.4], p.gold, { rot: [0, -a, 0] }); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.sphere(0.016, [x + Math.cos(a) * 0.47, 0.19, z + Math.sin(a) * 0.47], i % 2 ? p.bulb : p.accent, { glow: true, seg: 6 }); }
    }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = -2.2 - i * 1.15; k.cyl(0.016, 0.02, 0.12, [s * 2.0, 0.2, z], p.gold, { seg: 8 }); k.sphere(0.018, [s * 2.0, 0.275, z], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 }); }
    for (const [x, z, h, sd] of [[-2.35, -3.2, 2.3, 1], [2.35, -3.4, 2.0, 2], [-2.3, -7.9, 2.6, 3], [2.3, -7.7, 2.2, 4]]) Deco.stepTower(k, p, [x, z], h, 0.32, sd);
    Deco.canyonWall(k, p, { x0: -2.5, x1: 2.5, z: -9.35, h: 3.3, seed: 12 });
    for (const [x, sd] of [[-1.6, 1], [1.7, 2]]) Deco.spire(k, p, [x, -10.0], 3.7 + sd * 0.3, 0.3, sd);
    Deco.moonStem(k, p, [-0.6, 3.9, -9.9], 0.2); Deco.moonStem(k, p, [0.8, 3.5, -10.0], 0.13);
  }
  _rawAll() {
    const by = new Map();
    for (const m of this.ms) if (m.kind !== 'red') by.set(m.ev, Math.max(by.get(m.ev) || 0, m.val));
    return [...by.values()].reduce((s, v) => s + v, 0);
  }

  // ------------------------------------------------------------------ the mitt (a tool)
  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.SphereGeometry(0.1, 16, 12), color: p.wood, pos: [0, 0.03, -0.04], scale: [1, 1.15, 0.6] },
      { geom: new THREE.CylinderGeometry(0.068, 0.068, 0.006, 20), color: p.deck, pos: [0, 0.03, -0.098], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.085, 0.012, 6, 24), color: p.gold, pos: [0, 0.03, -0.094] },
      ...[-0.04, 0, 0.04].map(x => ({ geom: new THREE.BoxGeometry(0.012, 0.06, 0.012), color: p.cloth1, pos: [x, 0.14, -0.08] })),
      { geom: new THREE.CylinderGeometry(0.05, 0.055, 0.07, 14), color: p.trim, pos: [0, -0.06, 0.04], rot: [0.5, 0, 0] },
      { geom: new THREE.TorusGeometry(0.052, 0.008, 5, 16), color: p.gold, pos: [0, -0.04, 0.03], rot: [Math.PI / 2 + 0.5, 0, 0] },
      // round six: stitches round the pocket, laces at the finger tops, a gold fan badge on the back, a glowing wrist stud
      ...[...Array(14)].map((_, i) => { const a = i / 14 * Math.PI * 2; return { geom: new THREE.BoxGeometry(0.004, 0.012, 0.004), color: p.dark, pos: [Math.cos(a) * 0.074, 0.03 + Math.sin(a) * 0.074, -0.1], rot: [0, 0, a] }; }),
      ...[-0.04, 0, 0.04].map(x => ({ geom: new THREE.TorusGeometry(0.008, 0.0025, 4, 10), color: p.cream, pos: [x, 0.172, -0.08], rot: [0, Math.PI / 2, 0] })),
      ...[0, 1, 2, 3, 4].map(i => ({ geom: new THREE.BoxGeometry(0.006, 0.035, 0.004), color: i % 2 ? p.yellow : p.gold, pos: [Math.sin((i - 2) * 0.42) * 0.022, 0.03 + Math.cos((i - 2) * 0.42) * 0.022, 0.022], rot: [0, 0, -(i - 2) * 0.42] })),
      { geom: new THREE.CylinderGeometry(0.012, 0.012, 0.006, 12), color: p.gold, pos: [0, 0.03, 0.022], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.009, 8, 6), color: p.accent, glow: true, pos: [0, -0.065, 0.075] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1.2, STAND - 0.1], [{ type: 'ball', r: MITT_R, pos: new V3(0, 0.03, -0.04) }], { mat: 'cloth', mass: 0.4 });
    // the thumb flap that snaps shut when you squeeze
    const thumb = new THREE.Mesh(merged([{ geom: new THREE.SphereGeometry(0.05, 10, 8), color: p.wood, pos: [0.02, 0, -0.04], scale: [0.6, 1.3, 0.5] }]), this.game.material(0, 'vertex'));
    thumb.position.set(0.085, 0.0, -0.06);
    t.mesh.add(thumb);
    this.thumb = thumb;
    this.tool = this.item(t, { kind: 'mitt', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.12 });
    return this.tool;
  }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.08; return v; }
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.rt = -1; this.sqT = -9; this.raw = 0; this.awarded = 0; this.caught = 0; this.burns = 0; this.ended = false; this.snap = 0;
    for (const m of this.ms) { m.state = 'wait'; m.p = new V3(); m.prev = new V3(); m.v = new V3(); }
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    this.detail = '';
    this._draw();
  }
  // the pocket (booth-local): centre, which way it faces, and the mitt's centre
  pocket() {
    const b = this.tool.body, t = b.translation(), r = b.rotation(), q = new Q(r.x, r.y, r.z, r.w), w = new V3(t.x, t.y, t.z);
    return {
      c: POCKET.clone().applyQuaternion(q).add(w).applyMatrix4(this.inv),
      f: new V3(0, 0, -1).applyQuaternion(q).applyQuaternion(this.invQ),
      m: new V3(0, 0.03, -0.04).applyQuaternion(q).add(w).applyMatrix4(this.inv),
    };
  }
  _src(m) { return new V3(...this.L.src[m.src]); }

  // ------------------------------------------------------------------ 120 Hz: flights, catches, burns
  _step(dt) {
    if (this.state !== 'play' || this.rt < 0 || this.ended) return;
    this.rt += dt;
    const rt = this.rt, held = this.tool.state === 'held', P = held ? this.pocket() : null;
    for (const m of this.ms) {
      if (m.state === 'wait' && rt >= m.t) {
        m.state = 'fly';
        m.p0 = this._src(m);
        const tgt = new V3(m.x, m.y + (this.fitY || 0), ZC);
        m.v0 = tgt.sub(m.p0).divideScalar(m.T).add(new V3(0, 0.5 * GM * m.T, 0));
        m.p.copy(m.p0); m.prev.copy(m.p0);
        this.game.audio?.play('pop', { pos: this.kit.toWorld(m.p0), strength: 0.5 });
        this.game.fx?.burst?.('dust', this.kit.toWorld(m.p0), this.pal.sand, 0.5);
      }
      if (m.state === 'fly') {
        const tau = rt - m.t;
        m.prev.copy(m.p);
        m.p.copy(m.p0).addScaledVector(m.v0, tau); m.p.y -= 0.5 * GM * tau * tau;
        m.v.copy(m.v0); m.v.y -= GM * tau;
        if (P) {
          if (m.kind === 'red') { if (segDist(P.m, m.prev, m.p) < MITT_R + m.r) { this._burn(m, P); continue; } }
          else if (segDist(P.c, m.prev, m.p) < POCKET_R + m.r) {
            if (m.v.clone().normalize().dot(P.f) < FACE) {
              if (rt - this.sqT < PRE) this._catch(m); else { m.state = 'cup'; m.cupT = rt; this.tool.hand?.pulse(0.3, 20); }
            } else this._loose(m, m.v.clone().reflect(P.f).multiplyScalar(0.4));
            continue;
          }
        }
        if (m.p.z > ZC + 0.12 || m.p.y < 0.2) this._fizzle(m);
      } else if (m.state === 'cup') {
        if (!P) { this._loose(m, new V3(0, 0.5, 0)); continue; }
        m.p.copy(P.c);
        if (this.sqT >= m.cupT - PRE) this._catch(m);
        else if (rt - m.cupT > POST) { this._loose(m, P.f.clone().multiplyScalar(1.1).add(new V3(0, 1.2, 0))); this.game.audio?.play('boing', { pos: this.kit.toWorld(m.p), strength: 0.3 }); }
      } else if (m.state === 'loose') {
        m.v.y -= GM * dt; m.p.addScaledVector(m.v, dt);
        if (m.p.y < 0.25 || rt - m.looseT > 1.2) this._fizzle(m);
      }
    }
    const lastA = this.ms.reduce((s, m) => Math.max(s, m.t + m.T), 0);
    if ((rt >= ROUND || (rt > lastA + 0.6 && this.ms.every(m => m.state === 'gone' || m.state === 'caught'))) && !this.ended) this._end();
  }
  _loose(m, v) { m.state = 'loose'; m.v.copy(v); m.looseT = this.rt; }
  _fizzle(m) { m.state = 'gone'; this.game.fx?.burst?.('sparkle', this.kit.toWorld(m.p), m.kind === 'red' ? this.pal.red : this.pal.bulb2, 0.3); }
  _catch(m) {
    m.state = 'caught';
    this.caught++; this.raw += m.val;
    const wp = this.kit.toWorld(m.p);
    this.snap = 1;
    this._score(m.kind === 'gold' ? 'gold meteor!' : m.size === 'small' ? 'quick one!' : '', wp.clone().add(new V3(0, 0.2, 0)));
    this.game.audio?.play(m.kind === 'gold' ? 'bell' : 'thunk', { pos: wp, strength: 0.6 });
    this.game.fx?.burst?.('sparkle', wp, m.kind === 'gold' ? this.pal.gold : this.pal.bulb2, 0.6);
    this.tool.hand?.pulse(m.kind === 'gold' ? 0.9 : 0.55, m.kind === 'gold' ? 120 : 50);
    this.log.push({ ev: 'catch', i: m.i, kind: m.kind, t: +this.rt.toFixed(2) });
    if (m.kind === 'gold') {
      if (!this.burns) { this.makeAce(wp); this.game.fx?.burst?.('confetti', wp, this.pal.gold); }
      else this.game.fx?.say?.('The gold one! (a red one touched your mitt, so no ACE)', wp.clone().add(new V3(0, 0.35, 0)));
    }
  }
  _burn(m, P) {
    this.burns++; this.raw -= RED.burn;
    const wp = this.kit.toWorld(m.p);
    this._loose(m, m.v.clone().reflect(P.f).multiplyScalar(0.3));
    this._score('', wp);
    this.game.audio?.play('nope', { pos: wp });
    this.game.fx?.burst?.('pop', wp, this.pal.red, 0.6);
    this.game.fx?.say?.('Hot! Let the red ones pass', wp.clone().add(new V3(0, 0.3, 0)));
    this.tool.hand?.pulse(1, 140);
    this.log.push({ ev: 'burn', i: m.i, t: +this.rt.toFixed(2) });
  }
  _score(label, at) {
    const total = clamp(Math.round(99 * this.raw / this.rawAll), 0, 99), diff = total - this.awarded;
    if (diff > 0) this.award(diff, label, at);
    else if (diff < 0) { this.points += diff; this.log.push({ ev: 'award', points: diff, label: 'burn', t: this.turnTime }); this.game.fx?.popup?.(`${diff}`, at, this.player); this.signUpdate(); }
    this.awarded = total;
    this.detail = `${this.caught} caught${this.burns ? `, ${this.burns} burn${this.burns > 1 ? 's' : ''}` : ''}`;
  }
  _end() {
    this.ended = true;
    this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.2, -1.2]) });
    this.later(this.ace ? 1.2 : 0.6, () => { this.game.fx?.say?.(`${this.caught} meteors caught!`, this.kit.toWorld([0, 1.6, -1.2])); this.clear(); });
  }

  // ------------------------------------------------------------------ per frame: start, the squeeze, drawing
  tick(dt) {
    const tool = this.tool, h = tool.hand;
    if (this.state === 'play' && this.rt < 0 && tool.state === 'held') {
      this.rt = 0;
      this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.3, -1.5]) });
      this.game.fx?.say?.('Here they come!', this.kit.toWorld([0, 1.7, -1.5]));
    }
    if (tool.state === 'held' && h) {
      if (h.holdBtn === 'trigger') h.holdBtn = 'grip';     // picked up with the trigger: it stays on, the trigger snaps it
      if (this.state === 'play' && h.down('trigger')) { this.sqT = this.rt; this.snap = 1; h.pulse(0.15, 12); }
    }
    this.snap = Math.max(0, this.snap - dt * 4);
    if (this.rt >= 0 && this.state === 'play') {
      this.bar.scale.x = Math.max(0.001, 1 - this.rt / ROUND);
      if (this.rt > ROUND - 5) this.barMat.color.set(Math.floor(this.rt * 4) % 2 ? this.pal.red : this.pal.bulb);
    }
    this._draw();
  }
  idleTick() { this._draw(); }
  _draw() {
    const M = new THREE.Matrix4(), hide = new THREE.Matrix4().makeScale(0, 0, 0), q = new Q(), s = new V3(), t = this.game.phys.time, rt = this.rt ?? -1;
    this.ms.forEach((m, i) => {
      if (m.p && (m.state === 'fly' || m.state === 'cup' || m.state === 'loose')) {
        q.setFromAxisAngle(AY, t * 2 + i).multiply(new Q().setFromAxisAngle(AX, t * 1.3));
        M.compose(m.p, q, s.setScalar(m.r * (m.kind === 'red' ? 1 + 0.08 * Math.sin(t * 9) : 1)));
        this.mesh.setMatrixAt(i, M);
      } else this.mesh.setMatrixAt(i, hide);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    // launchers glow for half a second before each shot
    this.glows.forEach((g, si) => {
      let k = 0;
      if (this.state === 'play' && rt >= 0) for (const m of this.ms) if (m.src === si && m.state === 'wait' && m.t - rt < 0.5) k = Math.max(k, 1 - (m.t - rt) / 0.5);
      g.scale.setScalar(0.01 + k);
    });
    const n = (this.state === 'play' || this.state === 'wrap') ? Math.min(28, this.caught || 0) : 0;
    for (let i = 0; i < 28; i++) this.dish.setMatrixAt(i, i < n ? M.makeTranslation(this.dishSpots[i].x, this.dishSpots[i].y, this.dishSpots[i].z) : hide);
    this.dish.instanceMatrix.needsUpdate = true;
    if (this.thumb) this.thumb.rotation.y = -0.9 * this.snap;
  }
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return this.ms.filter(m => m.kind !== 'red').slice(0, 6).map(m => this.kit.toWorld([m.x, m.y, ZC])); }

  // ------------------------------------------------------------------ a scripted catcher
  // Puts the mitt on (that starts the round), holds it tilted up a little, and after a reaction time moves the pocket to
  // where each meteor it has seen will land (with an aim error by skill), squeezes the trigger at the moment it lands
  // (a timing error by skill), and moves the mitt away from any red one it has seen that will land near it. Of a pair it
  // takes the better one (practised players more often).
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = bySkill(skill, BOT[key]);
    await d.grab(side, this.tool, this.kit.toWorld([0.15 * (this.side || 1), 1.15, STAND - 0.3]));
    const q = this.rootQ.clone().multiply(new Q().setFromAxisAngle(AX, TILT)), off = POCKET.clone().applyQuaternion(q);
    const handFor = c => this.kit.toWorld(c).sub(off);
    const pk = new V3(0.1 * (this.side || 1), 1.2, ZC);
    await d.move(side, handFor(pk), 0.3, q);
    const plans = new Map(), skip = new Set(), fy = () => this.fitY || 0;
    let squeezed = false, done = new Set();
    await d.custom(side, (h, t, dt) => {
      if (!alive() || this.ended) { h.trigger = 0; return true; }
      const rt = this.rt;
      if (squeezed) { h.trigger = 0; squeezed = false; }
      for (const m of this.ms) if (!plans.has(m) && m.state !== 'wait') {
        const lapse = rnd() < (m.kind === 'red' ? P.redLapse : P.lapse);
        plans.set(m, { see: lapse ? Infinity : m.t + Math.max(0.15, P.react + 0.12 * g()), aim: new V3(P.aim * g(), P.aim * g(), 0), sq: m.t + m.T + P.time * g() });
        // a pair: pick one
        const mate = this.ms.find(o => o !== m && o.ev === m.ev && m.ev >= 0 && plans.has(o));
        if (mate) { const better = mate.val >= m.val ? mate : m, worse = better === mate ? m : mate; skip.add(rnd() < P.choose ? worse : better); }
      }
      const seen = m => plans.get(m)?.see <= rt;
      const next = this.ms.filter(m => m.kind !== 'red' && (m.state === 'fly' || m.state === 'cup') && seen(m) && !skip.has(m)).sort((a, b) => (a.t + a.T) - (b.t + b.T))[0];
      let goal = next ? new V3(next.x, next.y + fy(), ZC).add(plans.get(next).aim) : pk.clone();
      // keep clear of red ones about to land
      for (const m of this.ms) {
        if (m.kind !== 'red' || m.state !== 'fly' || !seen(m)) continue;
        const land = m.t + m.T - rt, rp = new V3(m.x, m.y + fy(), ZC);
        if (land < 0.7 && land > -0.15 && (!next || next.t + next.T - rt > land - 0.05) && goal.distanceTo(rp) < 0.27) {
          // step aside (left or right, toward the open side): a red one drops steeply, so never just under it
          const sx = Math.abs(goal.x - rp.x) > 0.08 ? Math.sign(goal.x - rp.x) : rp.x > 0 ? -1 : 1;
          goal = rp.clone().add(new V3(sx * 0.32, 0.05, 0));
        }
      }
      goal.x = clamp(goal.x, -0.7, 0.7); goal.y = clamp(goal.y, 0.9, 1.55);
      const dv = goal.clone().sub(pk), step = P.speed * dt;
      if (dv.length() <= step) pk.copy(goal); else pk.addScaledVector(dv.normalize(), step);
      if (next && !done.has(next) && rt >= plans.get(next).sq) { h.trigger = 1; squeezed = true; done.add(next); }
      h.pos.copy(handFor(pk)); h.quat.copy(q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return false;
    });
  }
}

// distance from point c to the segment a-b
function segDist(c, a, b) {
  const ab = b.clone().sub(a), l2 = ab.lengthSq();
  const k = l2 > 1e-12 ? clamp(c.clone().sub(a).dot(ab) / l2, 0, 1) : 0;
  return a.clone().addScaledVector(ab, k).distanceTo(c);
}

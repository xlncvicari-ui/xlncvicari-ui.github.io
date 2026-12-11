// SQUIRT RACE: a water pistol and a big friendly lantern-fish with its mouth open. Squeeze the grip to pick up the
// pistol; after "Ready, set, GO!" hold the trigger and keep the stream in the fish's mouth. The water runs into a glass
// column beside it and floats a paper boat up to the top. Beat the clock (other players later).
// Real-life trick: the stream arcs, so you aim a little above the mouth, then hold dead still; the winners watch where
// the water lands and nudge, instead of sweeping the stream around.
// Here: the water is ~90 droplets a second at 9.5 m/s from the nozzle (plus the pistol's own motion), each flying a
// real arc; a droplet that passes through the mouth opening fills the column. A perfect stream fills it in 5.5 s.
// Points: by finish time, 99 x (6.9 s / your time) to the power 2.6 (8 s about 67, 10 s about 38, 12 s about 24); not
// full after 30 s: up to 35 for how full it got. Releasing the trigger early never costs anything but time.
// Layouts: OPEN WIDE (one fish, still); BOBBING FISH (it bobs up and down and sways a little: keep the stream on the
// mouth as it moves); TWO MOUTHS (two smaller fish take turns being hungry every 5 s, the hungry one's lantern lit:
// only water in that mouth counts). Each layout has its own ace time and point curve to match.
// ACE: fill it in 6.9 s or less on Open Wide (a perfect stream from GO takes 5.5 s); 7.05 s Bobbing Fish; 8.6 s Two Mouths.
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { stall, lantern, mask, mix, tint, gild } from './titan-deco.js';

const FISH_Z = -2.5;                                   // the mouths' plane (they face you, +z)
const MOUTH_R = 0.05, FACE_R = 0.3;                    // the opening, the fish's face
const COL = { x: 0.62, z: -2.45, y0: 0.55, h: 1.35, r: 0.11 };   // the glass column with the boat (x, z per layout)
const V_WATER = 9.5, RATE = 90, SPREAD = 0.008;        // m/s, droplets per second, cone half-width (rad)
const FILL_N = Math.round(RATE * 5.5);                 // droplets in the mouth to fill the column (a perfect 5.5 s)
const LIMIT = 30, COUNT = 1.8, CURVE = 2.6;            // time limit, ready-set-go length (s), point curve
// Layouts: the fish (mouth x, y, size; bob = [up/down m, period s], sway = [side to side m, period s]), Two Mouths' turn
// length (s), where the column stands, the ace time (s).
const LAYOUTS = [
  { name: 'Open Wide', fish: [{ x: 0, y: 1.38, s: 1 }], col: { x: 0.62, z: -2.45 }, tAce: 6.9 },
  { name: 'Bobbing Fish', fish: [{ x: 0, y: 1.38, s: 1, bob: [0.075, 3.6], sway: [0.045, 5.3] }], col: { x: 0.62, z: -2.45 }, tAce: 7.05, curve: 2.35 },
  { name: 'Two Mouths', fish: [{ x: -0.46, y: 1.3, s: 0.75 }, { x: 0.46, y: 1.44, s: 0.75 }], swap: 5, col: { x: 0, z: -2.42 }, tAce: 8.6, curve: 2.2 },
];
const POOL = 150, DROP_R = 0.0075;
// Held like a real pistol: the barrel points exactly along the controller's pointing ray (the line Quest draws from the
// front of the controller, the way people point). The grip pose is tipped up along the handle, so a fixed pitch from it
// (the old -0.3 rad) never quite matched. Off the headset (tests, desktop) the grip is the pointing ray.
const aimRel = (game, h, out = new Q()) => game.input.mode === 'xr' && h?.connected ? out.copy(h.quat).invert().multiply(h.aimQuat).normalize() : out.identity();
const NOZZLE = new V3(0, 0.045, -0.16);                // in the pistol's own frame (barrel along -z)

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const rx = a => new Q().setFromAxisAngle(new V3(1, 0, 0), a);
// scripted players: first-aim error (rad), hand shake (rad, varies turn to turn x0.45 to x1.55), how fast they correct
// toward where the water lands (1/s), reaction to GO (s)
const BOT = { bias: [0.045, 0.025, 0.022], shake: [0.02, 0.013, 0.0075], fix: [1.0, 2.2, 3.5], react: [0.55, 0.38, 0.25], lead: [0.2, 0.6, 1] };

export default class SquirtRace extends Booth {
  static info = {
    id: 'squirt', name: 'Squirt Race', icon: 'water',
    how: 'Pick up the water pistol. On GO, hold the trigger and keep the water in the fish\'s mouth!', ace: 'Float the boat to the top in record time',
    items: 1, shell: { w: 2.6, d: 3.0 }, wrap: 1.4,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal;
    const L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.col = { ...COL, ...L.col }; this.tAce = L.tAce;
    const COLX = this.col.x, COLZ = this.col.z;
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();

    // ---- the lantern-fish (each a moving part riding a pole): a round body, fins, a tail, big eyes, the open mouth,
    // and a lure whose lantern glows (brighter as the column fills; on Two Mouths only the hungry fish's is lit)
    this.fish = L.fish.map((F, i) => this._fish(F, i));
    // pipes from still fish to the column
    if (!L.fish.some(F => F.bob)) for (const F of L.fish) {
      const y = F.y - 0.25 * F.s, z = FISH_Z - 0.28 * F.s, x0 = F.x, x1 = this.col.x, dx = x1 - x0;
      if (Math.abs(dx) > 0.05) k.cyl(0.025, 0.025, Math.abs(dx) - 0.1, [(x0 + x1) / 2 - Math.sign(dx) * 0.05 * 0 , y, z], p.metal, { rot: [0, 0, Math.PI / 2], seg: 8 });
      k.cyl(0.025, 0.025, Math.max(0.05, y - this.col.y0 + 0.05), [x1, (y + this.col.y0) / 2, z], p.metal, { seg: 8 });
      k.cyl(0.025, 0.025, Math.abs(this.col.z - z), [x1, this.col.y0 + 0.02, (z + this.col.z) / 2], p.metal, { rot: [Math.PI / 2, 0, 0], seg: 8 });
    }

    // ---- the glass column, its finish flag and bell
    k.cyl(COL.r + 0.03, COL.r + 0.04, 0.08, [COLX, COL.y0 - 0.04, COLZ], p.trim, { seg: 18, collide: true, mat: 'wood' });
    k.cyl(0.03, 0.04, COL.y0 - 0.08, [COLX, (COL.y0 - 0.08) / 2, COLZ], p.post, { seg: 10 });
    k.torus(COL.r + 0.012, 0.012, [COLX, COL.y0 + COL.h, COLZ], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20 });
    for (let i = 1; i < 5; i++) k.box(0.05, 0.008, 0.008, [COLX - COL.r - 0.01, COL.y0 + COL.h * i / 5, COLZ + 0.03], p.white, {});
    k.cyl(0.006, 0.006, 0.4, [COLX + COL.r + 0.03, COL.y0 + COL.h + 0.2, COLZ], p.metal, { seg: 6 });
    k.box(0.16, 0.1, 0.006, [COLX + COL.r + 0.115, COL.y0 + COL.h + 0.34, COLZ], p.red, {});
    k.lathe([[0, 0], [0.03, -0.005], [0.05, -0.05], [0.055, -0.06], [0, -0.06]], [COLX, COL.y0 + COL.h + 0.17, COLZ], p.gold, { seg: 14 });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(COL.r, COL.r, COL.h, 20, 1, true),
      new THREE.MeshPhongMaterial({ color: p.glass, shininess: 110, specular: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }));
    glass.position.set(COLX, COL.y0 + COL.h / 2, COLZ);
    this.root.add(glass);
    this.waterMat = new THREE.MeshLambertMaterial({ color: p.blue, transparent: true, opacity: 0.92 });
    this.water = new THREE.Mesh(new THREE.CylinderGeometry(COL.r - 0.006, COL.r - 0.006, 1, 18).translate(0, 0.5, 0), this.waterMat);
    this.water.position.set(COLX, COL.y0, COLZ);
    this.root.add(this.water);
    // a splash board behind the fish on two legs (it stands on its own in the open), bubbles painted on it
    k.box(1.4, 1.1, 0.04, [0, 1.35, -2.95], p.blue, { collide: true, mat: 'wood' });
    for (const sd of [-1, 1]) k.box(0.06, 0.82, 0.06, [sd * 0.62, 0.41, -2.95], p.post, { collide: true, mat: 'wood' });
    for (const [x, y, r] of [[-0.55, 1.7, 0.05], [-0.45, 1.85, 0.03], [0.5, 1.15, 0.04], [-0.6, 1.05, 0.035], [0.35, 1.8, 0.03]]) k.torus(r, 0.006, [x, y, -2.92], p.white, { seg: 12 });

    // ---- the paper boat (rides the water up the column)
    const boatGeo = merged([
      { geom: new THREE.CylinderGeometry(0.07, 0.04, 0.035, 4, 1), color: p.white, scale: [1, 1, 0.45], rot: [0, Math.PI / 4, 0], pos: [0, 0.017, 0] },
      { geom: new THREE.ConeGeometry(0.045, 0.06, 4), color: p.cream, pos: [0, 0.064, 0], scale: [1, 1, 0.25], rot: [0, Math.PI / 4, 0] },
      { geom: new THREE.CylinderGeometry(0.003, 0.003, 0.08, 4), color: p.dark, pos: [0, 0.08, 0] },
      { geom: new THREE.BoxGeometry(0.04, 0.025, 0.003), color: p.red, pos: [0.02, 0.11, 0] },
    ]);
    this.boat = k.thing(boatGeo, this.game.material(0, 'vertex'), [COLX, COL.y0, COLZ], { type: 'box', hx: 0.06, hy: 0.02, hz: 0.03, pos: new V3(0, 0.02, 0) }, { kind: 'kinematic' });

    // ---- the water stream: a pool of droplets drawn as one instanced mesh
    this.drops = Array.from({ length: POOL }, () => ({ p: new V3(), v: new V3(), on: false }));
    this.dropMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(DROP_R, 6, 4), new THREE.MeshLambertMaterial({ color: p.glass }), POOL);
    this.dropMesh.frustumCulled = false;
    this.root.add(this.dropMesh);
    this.next = 0; this.emit = 0; this.spray = 0;

    this.fill = 0; this.hits = []; this.hitN = 0; this.lastFx = 0;
    this.onStep(dt => this._step(dt));
    this._show();
    this.dress();
  }

  // round six: palazzi and a campanile behind, the column-and-arch gate, velvet swags on the counter; the splash board
  // painted as a lagoon in a gilt frame with a mask on its pediment and Saturn in its sky; a gilt crown on the column
  dress() {
    const k = this.kit, p = this.pal, bz = -2.928, COLX = this.col.x, COLZ = this.col.z;
    stall(this, { gateZ: -1.3, gateH: 1.95, seed: 41, tower: -1 });
    for (const [w, h, x, y] of [[1.48, 0.05, 0, 1.92], [1.48, 0.05, 0, 0.78], [0.05, 1.18, -0.72, 1.35], [0.05, 1.18, 0.72, 1.35]]) k.box(w, h, 0.03, [x, y, bz], p.gold, { ground: false });
    for (let i = 0; i < 4; i++) k.box(1.38, 0.035, 0.006, [0, 0.9 + i * 0.07, bz + 0.004], i % 2 ? mix(p.teal, p.blue, 0.4) : mix(p.teal, p.white, 0.3), { ground: false });
    k.sphere(0.1, [-0.45, 1.68, bz + 0.004], p.cream, { seg: 14, scale: [1, 1, 0.1], ground: false });
    k.torus(0.17, 0.01, [-0.45, 1.68, bz + 0.01], p.gold, { scale: [1, 0.3, 1], seg: 24, tseg: 3, ground: false });
    k.box(0.5, 0.08, 0.04, [0, 1.98, bz], p.cream, { ground: false });
    k.cone(0.3, 0.16, [0, 2.1, bz], p.trim, { seg: 3, rot: [0, 0, 0], scale: [1.4, 1, 0.12], ground: false });
    mask(k, p, [0, 2.06, bz + 0.05], 0.8, p.white, { plume: true });
    for (const s of [-1, 1]) k.sphere(0.04, [s * 0.74, 1.96, bz], p.gold, { seg: 8, ground: false });
    // the column's gilt crown and a velvet ribbon round its foot
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.cone(0.012, 0.05, [COLX + Math.cos(a) * 0.12, this.col.y0 + this.col.h + 0.03, COLZ + Math.sin(a) * 0.12], p.gold, { seg: 4, ground: false }); }
    k.torus(this.col.r + 0.035, 0.012, [COLX, this.col.y0 - 0.01, COLZ], p.cloth1, { rot: [Math.PI / 2, 0, 0], seg: 20, tseg: 4, ground: false });
    for (const s of [-1, 1]) lantern(k, p, [s * 1.05, 0.1, -2.75], 1.5);
  }
  award(points, label, pos) { super.award(points, label, pos); gild(this, pos, 0.5); }

  // One lantern-fish, built round its mouth (local origin), scaled by F.s (the mouth keeps its size).
  _fish(F, i) {
    const k = this.kit, p = this.pal, s = F.s, parts = [];
    const S = (r, w = 14) => new THREE.SphereGeometry(r, w, Math.max(6, w * 0.6 | 0));
    const fz = -0.33 * s;
    parts.push({ geom: S(0.36 * s, 24), color: i ? p.purple : p.teal, pos: [0, 0.05 * s, fz], scale: [1, 0.9, 0.85] });
    parts.push({ geom: S(0.27 * s, 20), color: p.cream, pos: [0, -0.06 * s, fz + 0.09 * s], scale: [0.9, 0.7, 0.8] });
    for (const sd of [-1, 1]) {
      parts.push({ geom: new THREE.ConeGeometry(0.12 * s, 0.22 * s, 4), color: p.accent, pos: [sd * 0.38 * s, -0.02 * s, fz], rot: [0, 0, -sd * 1.9] });
      parts.push({ geom: S(0.075 * s), color: p.white, pos: [sd * 0.14 * s, 0.2 * s, 0.02 * s] });
      parts.push({ geom: S(0.042 * s, 10), color: p.dark, pos: [sd * 0.14 * s, 0.2 * s, 0.08 * s] });
      parts.push({ geom: S(0.014 * s, 6), color: p.white, pos: [sd * 0.125 * s, 0.225 * s, 0.115 * s], glow: true });
      parts.push({ geom: S(0.035 * s, 8), color: p.pink, pos: [sd * 0.2 * s, 0.05 * s, -0.045 * s], scale: [1, 0.6, 0.5] });
    }
    parts.push({ geom: new THREE.ConeGeometry(0.2 * s, 0.28 * s, 4), color: p.accent, pos: [0, 0.05 * s, fz - 0.42 * s], rot: [-Math.PI / 2, 0, 0] });
    parts.push({ geom: new THREE.TorusGeometry(MOUTH_R + 0.022, 0.024, 8, 24), color: p.red, pos: [0, 0, 0.01] });
    parts.push({ geom: new THREE.CylinderGeometry(MOUTH_R + 0.005, MOUTH_R + 0.005, 0.04, 20), color: p.dark, pos: [0, 0, -0.01], rot: [Math.PI / 2, 0, 0] });
    const stalk = [[0, 0.33, -0.25], [0, 0.45, -0.12], [0, 0.5, 0.02], [0, 0.47, 0.13]].map(v => new V3(...v).multiplyScalar(s));
    for (let j = 0; j < stalk.length - 1; j++) {
      const a = stalk[j], b = stalk[j + 1], mid = a.clone().add(b).multiplyScalar(0.5), d = b.clone().sub(a);
      const e = new THREE.Euler().setFromQuaternion(new Q().setFromUnitVectors(new V3(0, 1, 0), d.clone().normalize()), 'YXZ');
      parts.push({ geom: new THREE.CylinderGeometry(0.012, 0.012, d.length(), 6), color: p.dark, pos: mid.toArray(), rot: [e.x, e.y, e.z] });
    }
    parts.push({ geom: new THREE.ConeGeometry(0.045, 0.04, 8), color: p.cloth1, pos: [0, 0.49 * s, 0.13 * s] });
    // the fish rides a rod down into a sleeve on its pole (so a bobbing fish slides up and down it)
    const rodTop = -0.25 * s, rodLen = 0.45;
    parts.push({ geom: new THREE.CylinderGeometry(0.03, 0.03, rodLen, 8), color: p.metal, pos: [0, rodTop - rodLen / 2, fz] });
    const thing = k.thing(merged(parts), this.game.material(0, 'vertex'), [F.x, F.y, FISH_Z], { type: 'ball', r: 0.3 * s, pos: new V3(0, 0.05 * s, fz) }, { kind: 'kinematic' });
    const lureMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    const lure = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), lureMat);
    lure.position.set(0, 0.42 * s, 0.13 * s);
    thing.mesh.add(lure);
    const sleeveTop = F.y + rodTop - rodLen + 0.12 - (F.bob ? F.bob[0] : 0);
    k.cyl(0.05, 0.08, sleeveTop, [F.x, sleeveTop / 2, FISH_Z + fz], p.post, { seg: 10, collide: true, mat: 'wood' });
    return { thing, F, lureMat, i };
  }
  // where fish i's mouth is (booth-local), now or at a physics time
  mouthAt(i, t = this.game.phys.time) {
    const F = this.fish[i].F, m = new V3(F.x, F.y, FISH_Z);
    if (F.bob) m.y += F.bob[0] * Math.sin(2 * Math.PI * t / F.bob[1]);
    if (F.sway) m.x += F.sway[0] * Math.sin(2 * Math.PI * t / F.sway[1] + 1.3);
    return m;
  }
  // which fish is hungry (Two Mouths: they take turns on a fixed beat from GO)
  hungry(t = this.raceTime) { return this.L.swap ? Math.floor(Math.max(0, t) / this.L.swap) % 2 : 0; }

  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.BoxGeometry(0.034, 0.1, 0.042), color: p.blue, pos: [0, -0.035, 0.012], rot: [-0.25, 0, 0] },
      { geom: new THREE.BoxGeometry(0.044, 0.05, 0.15), color: p.blue, pos: [0, 0.03, -0.045] },
      { geom: new THREE.CylinderGeometry(0.012, 0.016, 0.06, 10), color: p.yellow, pos: [0, 0.045, -0.13], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.032, 0.032, 0.07, 14), color: p.yellow, pos: [0, 0.085, -0.02], rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.CylinderGeometry(0.008, 0.008, 0.022, 8), color: p.red, pos: [0, 0.125, -0.02] },
      { geom: new THREE.BoxGeometry(0.01, 0.03, 0.012), color: p.red, pos: [0, -0.01, -0.035], rot: [0.3, 0, 0] },
      { geom: new THREE.TorusGeometry(0.022, 0.004, 4, 12, Math.PI), color: p.blue, pos: [0, -0.012, -0.03], rot: [0, Math.PI / 2, Math.PI] },
      // round six: a Murano-blue pistol with brass fittings: bands on the barrel, a gilt muzzle, a glass window in the
      // tank, a pressure gauge at the back, velvet grip panels, a gilt guard
      ...[-0.07, -0.1].map(z => ({ geom: new THREE.BoxGeometry(0.048, 0.054, 0.01), color: p.gold, pos: [0, 0.03, z] })),
      { geom: new THREE.CylinderGeometry(0.018, 0.013, 0.014, 10), color: p.gold, pos: [0, 0.045, -0.165], rot: [Math.PI / 2, 0, 0] },
      ...[-1, 1].map(sd => ({ geom: new THREE.BoxGeometry(0.004, 0.026, 0.04), color: p.teal, pos: [sd * 0.035, 0.085, -0.02], glow: true })),
      ...[-1, 1].map(sd => ({ geom: new THREE.TorusGeometry(0.032, 0.003, 4, 14), color: p.gold, pos: [sd * 0.034, 0.085, -0.02], rot: [0, Math.PI / 2, 0] })),
      { geom: new THREE.CylinderGeometry(0.016, 0.016, 0.006, 12), color: p.cream, pos: [0, 0.035, 0.033], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.002, 0.012, 0.002), color: p.dark, pos: [0.003, 0.039, 0.037], rot: [0, 0, -0.6] },
      { geom: new THREE.TorusGeometry(0.017, 0.002, 4, 12), color: p.gold, pos: [0, 0.035, 0.034] },
      ...[-1, 1].map(sd => ({ geom: new THREE.BoxGeometry(0.004, 0.07, 0.03), color: p.cloth1, pos: [sd * 0.018, -0.04, 0.014], rot: [-0.25, 0, 0] })),
      { geom: new THREE.TorusGeometry(0.023, 0.003, 4, 12, Math.PI), color: p.gold, pos: [0.006, -0.012, -0.03], rot: [0, Math.PI / 2, Math.PI] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, 0.5], [
      { type: 'box', hx: 0.022, hy: 0.05, hz: 0.022, pos: new V3(0, -0.035, 0.012) },
      { type: 'box', hx: 0.022, hy: 0.025, hz: 0.075, pos: new V3(0, 0.03, -0.045) },
    ], { mat: 'plastic', mass: 0.3 });
    this.tool = this.item(t, { kind: 'pistol', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.08 });
    return this.tool;
  }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.05; return v; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.fill = 0; this.inN = 0; this.goAt = -1; this.tGo = -1; this.doneT = -1; this.ended = false; this.countBeats = 0;
    this.hits.length = 0; this.hitN = 0; this.shot = 0;
    for (const d of this.drops) d.on = false;
    this._show();
    this.detail = '';
  }
  get raceTime() { return this.tGo < 0 ? -1 : this.turnTime - this.tGo; }

  // ------------------------------------------------------------------ the pistol
  nozzle(out = new V3()) {      // booth-local nozzle position and barrel direction, from the held pose this physics step
    const it = this.tool;
    const a = it.state === 'held' ? clamp(1 - (this.game.phys.acc - 1 / 120) / Math.max(1e-3, it.fdt), 0, 1) : 1;
    const p = it.state === 'held' ? new V3().lerpVectors(it.from.p, it.to.p, a) : it.position.clone();
    const q = it.state === 'held' ? new Q().slerpQuaternions(it.from.q, it.to.q, a) : it.quaternion.clone();
    out.copy(NOZZLE).applyQuaternion(q).add(p).applyMatrix4(this.inv);
    const dir = new V3(0, 0, -1).applyQuaternion(q).applyQuaternion(this.invQ);
    return { p: out, dir, q };
  }
  nozzleVel() {
    const it = this.tool;
    if (it.state !== 'held') return new V3();
    const a = NOZZLE.clone().applyQuaternion(it.to.q).add(it.to.p), b = NOZZLE.clone().applyQuaternion(it.from.q).add(it.from.p);
    return a.sub(b).multiplyScalar(1 / it.fdt).applyQuaternion(this.invQ);
  }
  squirting() {
    const it = this.tool, h = it.hand;
    return it.state === 'held' && h && h.holdBtn !== 'trigger' && h.trigger > 0.5;
  }

  // ------------------------------------------------------------------ physics rate: the water
  _step(dt) {
    const rt = this.state === 'play' ? this.raceTime : -1;
    const running = rt >= 0 && this.doneT < 0 && !this.ended;
    // new droplets
    if (running && this.squirting()) {
      this.emit += RATE * dt;
      const { p, dir } = this.nozzle(), nv = this.nozzleVel();
      const side = new V3().crossVectors(dir, new V3(0, 1, 0)).normalize(), up = new V3().crossVectors(side, dir).normalize();
      while (this.emit >= 1) {
        this.emit -= 1;
        // a fixed sunflower pattern for the spread (no randomness in the water)
        const k = this.shot++, r = SPREAD * Math.sqrt((k % 37 + 0.5) / 37), ang = k * 2.39996;
        const d = dir.clone().addScaledVector(side, Math.cos(ang) * r).addScaledVector(up, Math.sin(ang) * r).normalize();
        const drop = this.drops[this.next++ % POOL];
        drop.on = true; drop.p.copy(p); drop.v.copy(d).multiplyScalar(V_WATER).add(nv);
      }
      if (this.tool.hand && Math.floor(this.turnTime * 10) !== this._buzz) { this._buzz = Math.floor(this.turnTime * 10); this.tool.hand.pulse(0.12, 25); }
    } else this.emit = 0;
    // the fish (bobbing ones move)
    const now = this.game.phys.time;
    for (const f of this.fish) if (f.F.bob || f.F.sway) {
      const m = this.mouthAt(f.i, now + dt);
      f.thing.body.wakeUp(); f.thing.body.setNextKinematicTranslation(this._w(m)); f.thing.body.setNextKinematicRotation(this.rootQ);
    }
    const mouths = this.fish.map(f => this.mouthAt(f.i, now)), want = this.hungry();
    // flying droplets
    const mz = FISH_Z + 0.01;
    for (const d of this.drops) {
      if (!d.on) continue;
      const pz = d.p.z, py = d.p.y, px = d.p.x;
      d.v.y -= 9.81 * dt;
      d.p.addScaledVector(d.v, dt);
      if (pz > mz && d.p.z <= mz) {
        const k = (pz - mz) / (pz - d.p.z), x = px + (d.p.x - px) * k, y = py + (d.p.y - py) * k;
        const hm = mouths[want], offs = mouths.map(m => Math.hypot(x - m.x, y - m.y));
        if (Math.hypot(x - hm.x, y - hm.y) < 1.2) {   // where the water crosses the hungry fish's face plane (what a player watches)
          if (this.hits.length > 40) this.hits.shift();
          this.hits.push({ x: x - hm.x, y: y - hm.y, t: this.turnTime }); this.hitN++;
        }
        const fi = offs.findIndex((o, j) => o < (FACE_R + 0.1) * this.fish[j].F.s);
        if (fi >= 0) {
          d.on = false;
          const off = offs[fi];
          if (off < MOUTH_R && fi === want) { if (running) this._gulp(); }
          else if (off < MOUTH_R && running && this.turnTime - (this._nope || 0) > 1.2) { this._nope = this.turnTime; this.game.fx?.say?.('Not that one: the lit one is hungry!', this._w(new V3(x, y + 0.35, mz))); }
          else if (this.turnTime - this.lastFx > 0.12) { this.lastFx = this.turnTime; this.game.fx?.burst?.('splash', this._w(new V3(x, y, mz + 0.03)), this.pal.white); this.game.audio?.play('drip', { pos: this._w(new V3(x, y, mz)), strength: 0.25 }); }
          continue;
        }
      }
      if (d.p.y < 0.05 || d.p.z < -2.9 || Math.abs(d.p.x) > 1.3) d.on = false;
    }
    // the boat bobs on the water
    const top = COL.y0 + COL.h * clamp(this.fill, 0, 1);
    this.boat.body.wakeUp();    // a resting kinematic body falls asleep and stops following its targets
    this.boat.body.setNextKinematicTranslation(this._w(new V3(this.col.x, top + 0.004 * Math.sin(this.turnTime * 3), this.col.z)));
    this.boat.body.setNextKinematicRotation(this.rootQ.clone().multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), 0.06 * Math.sin(this.turnTime * 2.3))));
  }
  _w(v) { return v.clone().applyMatrix4(this.root.matrixWorld); }

  _gulp() {
    this.inN++;
    this.fill = this.inN / FILL_N;
    if (this.turnTime - this.lastFx > 0.25) { this.lastFx = this.turnTime; this.game.audio?.play('splash', { pos: this._w(new V3(this.col.x, COL.y0 + COL.h * this.fill, this.col.z)), strength: 0.2 }); }
    if (this.fill >= 1 && this.doneT < 0) this._finish();
  }

  _finish() {
    const t = this.raceTime;
    this.doneT = t;
    const at = this._w(new V3(this.col.x, COL.y0 + COL.h + 0.3, this.col.z));
    this.game.audio?.play('bell', { pos: at, strength: 1 });
    this.game.fx?.burst?.('confetti', at, this.pal.gold);
    this.log.push({ ev: 'full', t: +t.toFixed(2) });
    if (t <= this.tAce) { this.makeAce(at); this.detail = `Full in ${t.toFixed(1)} s!`; }
    else {
      const pts = clamp(Math.round(99 * (this.tAce / t) ** (this.L.curve || CURVE)), 1, 99);
      this.award(pts, `${t.toFixed(1)} s`, at);
      this.detail = `Full in ${t.toFixed(1)} s`;
    }
    this.later(1.2, () => this.clear());
  }

  // every frame, before the hands are read and again after a fresh pick-up: the barrel follows the pointing ray
  _hands(now) { this._aimHold(); super._hands(now); this._aimHold(); }
  _aimHold() { const g = this.tool; if (g?.hand && (g.state === 'held' || g.state === 'fetch')) aimRel(this.game, g.hand, g.holdQuat); }
  // ------------------------------------------------------------------ per frame: the countdown, the clock, drawing
  tick(dt) {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.15) this.toTray(tool);
    // picked up with the trigger: keep it in the hand for the race, so the trigger is free to squirt
    if (tool.state === 'held' && tool.hand?.holdBtn === 'trigger') tool.hand.holdBtn = 'race';
    if (this.state === 'play') {
      if (this.goAt < 0 && tool.state === 'held') this.goAt = this.turnTime + COUNT;
      if (this.goAt > 0 && this.tGo < 0) {
        const left = this.goAt - this.turnTime, beat = Math.ceil(left / (COUNT / 3));
        if (beat !== this.countBeats && beat > 0) { this.countBeats = beat; this.game.audio?.play('tick', { pos: this.kit.toWorld([0, 1.6, -1]) }); this.game.fx?.say?.(['Set...', 'Ready...', 'Ready...'][beat - 1] || 'Ready...', this.kit.toWorld([0, 1.7, -1.4])); }
        if (left <= 0) {
          this.tGo = this.turnTime;
          this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.6, -1]) });
          this.game.fx?.say?.('GO!', this.kit.toWorld([0, 1.7, -1.4]));
        }
      }
      const rt = this.raceTime;
      if (rt >= LIMIT && this.doneT < 0 && !this.ended) {
        this.ended = true;
        this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.6, -1]) });
        const pts = Math.round(35 * clamp(this.fill, 0, 1));
        if (pts > 0) this.award(pts, `${Math.round(this.fill * 100)}% full`, this._w(new V3(this.col.x, COL.y0 + COL.h * this.fill + 0.2, this.col.z)));
        this.detail = `Filled ${Math.round(this.fill * 100)}% in ${LIMIT} s`;
        this.later(1.0, () => this.clear());
      }
      if (tool.state === 'held' && h_squeezeEarly(this)) {
        if (this.turnTime - (this._click || 0) > 0.4) { this._click = this.turnTime; this.game.audio?.play('tick', { pos: tool.position, strength: 0.2 }); }
      }
    }
  }
  idleTick() { this._show(); }
  afterPhysics() { super.afterPhysics(); this._show(); }   // droplets drawn where this frame's physics steps left them
  _show() {
    const m = new THREE.Matrix4(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < POOL; i++) {
      const d = this.drops[i];
      this.dropMesh.setMatrixAt(i, d.on ? m.makeTranslation(d.p.x, d.p.y, d.p.z) : hide);
    }
    this.dropMesh.instanceMatrix.needsUpdate = true;
    const f = clamp(this.fill, 0, 1);
    this.water.scale.y = Math.max(0.001, f * COL.h);
    const hw = this.hungry(), blink = this.L.swap && this.raceTime >= 0 ? 0.85 + 0.15 * Math.sin(this.turnTime * 9) : 1;
    for (const fh of this.fish) fh.lureMat.color.set(this.pal.dark).lerp(new THREE.Color(this.pal.bulb), this.L.swap ? (fh.i === hw ? blink : 0.12) : 0.25 + 0.75 * f);
  }

  afterThrow(item) { if (item === this.tool) this.toTray(item); }
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return this.fish.map(f => this._w(this.mouthAt(f.i))); }

  // ------------------------------------------------------------------ a scripted player
  // Picks up the pistol, aims a little above the mouth (the stream arcs), squeezes on GO and holds the trigger, nudging
  // the aim toward the mouth by watching where the water lands. Its first aim is off and its hand shakes by skill.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd);
    const P = { bias: bySkill(skill, BOT.bias), shake: bySkill(skill, BOT.shake) * (0.45 + 1.1 * rnd()), fix: bySkill(skill, BOT.fix), react: bySkill(skill, BOT.react), lead: clamp(bySkill(skill, BOT.lead), 0, 1) };
    const side = this.side === -1 ? 'left' : 'right', sx = this.side === -1 ? -1 : 1;
    const handAt = new V3(0.16 * sx, 1.32, this.line - 0.28);
    const holdQ = new Q();                                 // the barrel is the pointing ray (see aimRel)
    // the barrel direction that sends water through a point from here (low arc), and the hand pose that points it
    const aimDir = target => {
      const p0 = handAt.clone().add(NOZZLE.clone().applyQuaternion(holdQ));
      const dx = target.x - p0.x, dz = target.z - p0.z, dy = target.y - p0.y, x = Math.hypot(dx, dz), v2 = V_WATER * V_WATER;
      const disc = v2 * v2 - 9.81 * (9.81 * x * x + 2 * dy * v2);
      const ang = Math.atan2(v2 - Math.sqrt(Math.max(0, disc)), 9.81 * x);
      return { yaw: Math.atan2(-dx, -dz), pitch: ang };
    };
    const handQ = (yaw, pitch) => this.rootQ.clone().multiply(new Q().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))).multiply(holdQ.clone().invert());
    // where it aims: the hungry mouth (noticed a reaction time after it changes), led by the water's flight time on a
    // moving fish, plus its own aim error, which it corrects by watching where the water lands
    let tgt = 0, offYaw = P.bias * g(), offPitch = P.bias * g();
    const aimAt = () => aimDir(this.mouthAt(tgt, this.game.phys.time + 0.3 * P.lead));
    const first = aimAt();
    await d.grab(side, this.tool, this.kit.toWorld(handAt));
    await d.move(side, this.kit.toWorld(handAt), 0.4, handQ(first.yaw + offYaw, first.pitch + offPitch));
    // shake: slow sine waves per axis
    const waves = [0, 1].map(() => [0, 1, 2].map(() => ({ f: 0.6 + rnd() * 3.5, ph: rnd() * 6.3, a: 0.4 + rnd() * 0.6 })));
    const shake = t => waves.map(ax => ax.reduce((s, w) => s + w.a * Math.sin(w.f * 6.283 * t + w.ph), 0) * P.shake / 1.3);
    const reactAt = () => this.tGo >= 0 ? this.tGo + Math.max(0.15, P.react + 0.08 * g()) : Infinity;
    let fireAt = Infinity, seenHits = 0, noticeLag = Math.max(0.15, P.react + 0.08 * g());
    await d.custom(side, (h, t, dt) => {
      if (!alive()) { h.trigger = 0; return true; }
      if (fireAt === Infinity && this.tGo >= 0) fireAt = reactAt();
      const firing = this.turnTime >= fireAt && this.doneT < 0 && !this.ended;
      h.trigger = firing ? 1 : 0;
      // Two Mouths: switch target a reaction time after the other fish lights up, with a fresh (smaller) aim error
      const seen = this.L.swap ? this.hungry(this.raceTime - noticeLag) : 0;
      if (seen !== tgt) { tgt = seen; offYaw = (tgt ? 0.45 : 0.3) * P.bias * g() + 0.5 * offYaw; offPitch = 0.4 * P.bias * g() + 0.6 * offPitch; noticeLag = Math.max(0.15, P.react + 0.08 * g()); seenHits = this.hitN + 6; }
      // watch the last splashes (round the hungry mouth) and nudge toward it
      if (firing && tgt === this.hungry() && this.hitN > seenHits) {
        const recent = this.hits.slice(-8), mx = recent.reduce((s, q) => s + q.x, 0) / recent.length, my = recent.reduce((s, q) => s + q.y, 0) / recent.length;
        const dist = this.line - FISH_Z;
        offYaw += clamp(mx / dist, -0.05, 0.05) * P.fix * dt;
        offPitch -= clamp(my / dist, -0.05, 0.05) * P.fix * dt;
        seenHits = this.hitN;
      }
      const a = aimAt(), [sy, sp] = shake(t);
      h.quat.copy(handQ(a.yaw + offYaw + sy, a.pitch + offPitch + sp));
      h.pos.copy(this.kit.toWorld(handAt));
      h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return this.doneT >= 0 || this.ended;
    });
    d.hand(side).trigger = 0;
  }
}

// trigger squeezed before GO: the pistol just clicks
function h_squeezeEarly(b) { const h = b.tool.hand; return h && b.tGo < 0 && h.holdBtn !== 'trigger' && h.down('trigger'); }

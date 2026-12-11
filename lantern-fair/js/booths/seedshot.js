// SEED SHOOTER: a brass hand-pumped seed gun and a little glass-ribbed greenhouse dome full of soil pots. Pick the gun up
// (grip), then with your OTHER hand take the pump slide under the barrel and pump it: pull it back, push it forward. Each
// full pump adds pressure (up to three; the lamps on the gun show it). Pull the trigger: PFFT, a seed pod flies out, and
// the more pumps, the faster and farther. Land it in a pot and a plant sprouts. Six pods.
// Real-life trick (any air gun, a garden hose, a water rocket): pick the power first, then the angle. The same pump
// count always gives the same speed, so a practised shot is "two pumps, a hand above the pot".
// Here: pods leave at 2.3, 3.1 or 3.9 m/s (one, two, three pumps) along the barrel and fly in Mars gravity (0.38 g), so
// arcs are long and lazy. A pod that drops onto a pot's soil plants it; a pod that hits the side bounces off.
// Points: every pot pays the number painted on it (12 to 20), once. ACE: plant the small gold pot at the back.
// Layouts: ROWS (two benches of pots and the gold pot on a plinth at the back), TERRACES (pots climbing a stepped
// rockery, each higher and farther), HANGING BASKETS (baskets on chains from the dome, swaying slowly on a fixed rhythm).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { G, groups } from '../core/phys.js';
import { Booth } from './base.js';
import { velForSpeed } from '../core/throw.js';

const STAND = 0.4, PODS = 6, MARS = 3.71 / 9.81, GM = 3.71;
const SPEED = [0, 2.3, 3.1, 3.9];
const MUZZLE = new V3(0, 0.045, -0.33), SLIDE0 = -0.17, STROKE = 0.1;
const POD_R = 0.02, POD_G = groups(G.PROP, G.STATIC | G.PROP);
const DOME = { z: -2.35, r: 1.75 };
const P_ = (x, z, y, pts, o = {}) => ({ x, z, y, pts, r: o.r || 0.095, gold: !!o.gold, sway: o.sway || null });
const LAYOUTS = [
  { name: 'Rows', pots: [P_(-0.45, -1.45, 0.72, 12), P_(0.05, -1.5, 0.72, 14), P_(0.5, -1.45, 0.72, 16), P_(-0.35, -2.45, 0.95, 18), P_(0.38, -2.5, 0.95, 20), P_(0.0, -3.25, 1.2, 0, { gold: true, r: 0.058 })] },
  { name: 'Terraces', pots: [P_(-0.5, -1.5, 0.7, 12), P_(0.45, -1.85, 0.92, 14), P_(-0.25, -2.3, 1.15, 16), P_(0.32, -2.75, 1.38, 18), P_(-0.42, -3.05, 1.6, 20), P_(0.08, -3.4, 1.82, 0, { gold: true, r: 0.058 })] },
  { name: 'Hanging Baskets', pots: [P_(-0.45, -1.5, 1.25, 12, { sway: [0.12, 5.1, 0] }), P_(0.42, -1.75, 1.35, 14, { sway: [0.14, 4.6, 1.3] }), P_(-0.15, -2.3, 1.5, 16, { sway: [0.16, 5.6, 2.5] }), P_(0.35, -2.65, 1.45, 18, { sway: [0.18, 4.3, 0.7] }), P_(-0.4, -3.0, 1.6, 20, { sway: [0.2, 5.0, 3.6] }), P_(0.1, -3.3, 1.7, 0, { gold: true, r: 0.06, sway: [0.22, 3.9, 2.0] })] },
];
// scripted players by skill: aim wobble (rad), how often they pump one too few/many, how well they lead a swinging basket
const BOT = { aim: [0.05, 0.026, 0.0125], miscount: [0.22, 0.06, 0.0], lead: [0.3, 0.7, 1], think: [1.0, 0.6, 0.35] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const FWD = new V3(0, 0, -1);
// held like a real pistol: the barrel follows the controller's pointing ray (identity off the headset)
const aimRel = (game, h, out = new Q()) => game.input.mode === 'xr' && h?.connected ? out.copy(h.quat).invert().multiply(h.aimQuat).normalize() : out.identity();

export default class SeedShooter extends Booth {
  static info = {
    id: 'seedshot', name: 'Seed Shooter', icon: 'sprout',
    how: 'Pump the slide with your other hand (1 to 3 pumps), aim, pull the trigger: plant the pots!', ace: 'Plant the gold pot',
    items: 1, shell: { w: 3.0, d: 4.4, walls: false, back: false, counter: false }, wrap: 1.2,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]);
    // the greenhouse: brass ribs over a round planter floor, a gold finial, and the benches
    k.cyl(DOME.r, DOME.r, 0.12, [0, 0.06, DOME.z], p.sand ?? p.floor, { seg: 40, collide: true, mat: 'ground' });
    k.torus(DOME.r, 0.025, [0, 0.13, DOME.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 40 });
    for (let i = 0; i < 8; i++) k.torus(DOME.r, 0.014, [0, 0.12, DOME.z], p.metal, { rot: [0, i * Math.PI / 8, 0], arc: Math.PI, seg: 24, tseg: 5 });
    for (const y of [0.7, 1.25]) { const r = Math.sqrt(DOME.r ** 2 - y * y); k.torus(r, 0.012, [0, 0.12 + y, DOME.z], p.metal, { rot: [Math.PI / 2, 0, 0], seg: 36, tseg: 5 }); }
    k.sphere(0.08, [0, DOME.r + 0.18, DOME.z], p.gold, {});
    if (this.variant === 0) for (const [z, y] of [[-1.47, 0.6], [-2.47, 0.83]]) k.box(1.4, 0.05, 0.3, [0, y, z], p.wood, { collide: true });
    if (this.variant === 0) k.cyl(0.12, 0.16, 1.08, [0, 0.54, -3.25], p.trim, { collide: true, seg: 14 });
    if (this.variant === 1) L.pots.forEach((q, i) => k.box(0.5, q.y - 0.12, 0.42, [q.x, (q.y - 0.12) / 2, q.z], i % 2 ? p.stone ?? p.wall : p.sand ?? p.wall, { collide: true, mat: 'stone' }));
    deco(k, p, 0, 0.1, -4.25, 1.9, 1.2);
    this.buildGarden();
    // the pots: painted clay with soil, a number plate, a sprout that grows when planted
    this.pots = L.pots.map(q => {
      const parts = [
        { geom: new THREE.CylinderGeometry(q.r, q.r * 0.75, 0.16, 18, 1, true), color: q.gold ? p.gold : p.cloth1, pos: [0, -0.08, 0] },
        { geom: new THREE.TorusGeometry(q.r, 0.012, 6, 18), color: q.gold ? p.gold : p.cream, rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.CylinderGeometry(q.r * 0.95, q.r * 0.95, 0.01, 16), color: p.dark, pos: [0, -0.025, 0] },
        { geom: new THREE.CylinderGeometry(q.r * 0.75, q.r * 0.75, 0.01, 16), color: q.gold ? p.gold : p.cloth1, pos: [0, -0.16, 0] },
      ];
      if (q.sway) parts.push({ geom: new THREE.CylinderGeometry(0.005, 0.005, 2.0, 5), color: p.metal, pos: [0, 1.0, 0] });
      const t = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), [q.x, q.y, q.z], [{ type: 'cyl', r: q.r, hh: 0.09, pos: new V3(0, -0.115, 0) }], { kind: 'kinematic', mat: 'stone' });
      const plant = new THREE.Mesh(merged([
        { geom: new THREE.CylinderGeometry(0.006, 0.008, 0.12, 6), color: p.green, pos: [0, 0.06, 0] },
        { geom: new THREE.SphereGeometry(0.035, 8, 6).scale(1, 0.35, 0.6), color: p.green, pos: [0.03, 0.1, 0], rot: [0, 0, 0.5] },
        { geom: new THREE.SphereGeometry(0.035, 8, 6).scale(1, 0.35, 0.6), color: p.green, pos: [-0.03, 0.08, 0], rot: [0, 0, -0.5] },
        { geom: new THREE.SphereGeometry(0.03, 8, 6), color: q.gold ? p.gold : p.pink, pos: [0, 0.13, 0] },
      ]), this.game.material(0, 'vertex'));
      plant.position.y = -0.03; t.mesh.add(plant);
      if (!q.gold) {
        const tag = new THREE.Mesh(new THREE.BoxGeometry(0.02 + q.pts * 0.004, 0.03, 0.01), new THREE.MeshBasicMaterial({ color: p.cream }));
        tag.position.set(0, -0.06, q.r * 0.9); t.mesh.add(tag);
      }
      return { ...q, t, plant, grow: 0, done: false };
    });
    // the pods (they wait inside the gun stand until fired)
    this.pods = [...Array(PODS)].map(() => {
      const t = this.kit.thing(new THREE.SphereGeometry(POD_R, 10, 8).scale(1, 1.25, 1), p.green, [0, -0.5, STAND], { type: 'ball', r: POD_R }, { mass: 0.01, mat: 'felt', ccd: true, group: POD_G, linDamp: 0, angDamp: 0.5, kind: 'kinematic' });
      return { t, state: 'park' };
    });
    this.barMats = [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: p.dark }));
    this.onStep(dt => this._step(dt));
  }

  // ---- the garden: the red canyon behind, the deco gate, the dome's brass feet and lamps, a stepped spire, a ring of
  // Mars plants round the planter's edge, a seed barrel and a watering can by the gate
  buildGarden() {
    const k = this.kit, p = this.pal, L = this.L;
    canyon(k, p, { w: 3.0, z: -4.45, h: 2.0, seed: 4 });
    gate(k, p, { w: 3.0, z: -0.7, fan: 0.3 });
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8, x = Math.sin(a) * DOME.r, z = DOME.z + Math.cos(a) * DOME.r;
      k.box(0.07, 0.07, 0.07, [x, 0.155, z], i % 2 ? p.trim : p.gold, { rot: [0, a, 0] });
      if (i % 4 === 2) k.sphere(0.03, [x * 0.985, 0.22, DOME.z + (z - DOME.z) * 0.985], p.bulb, { glow: true, seg: 8 });
    }
    const top = DOME.r + 0.18;
    k.cyl(0.05, 0.08, 0.06, [0, top - 0.1, DOME.z], p.trim, { seg: 12 });
    k.cyl(0.012, 0.02, 0.32, [0, top + 0.2, DOME.z], p.gold, { seg: 8 });
    k.torus(0.05, 0.006, [0, top + 0.12, DOME.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 4 });
    k.sphere(0.025, [0, top + 0.38, DOME.z], p.accent, { glow: true, seg: 8 });
    // plants round the edge of the planter: tufts of spiky leaves, a few with a bloom
    for (let i = 0; i < 18; i++) {
      const a = (i + 0.5) * Math.PI * 2 / 18, r = DOME.r - 0.18 - 0.06 * rnd01(i, 4), x = Math.sin(a) * r, z = DOME.z + Math.cos(a) * r;
      if (z > DOME.z + DOME.r - 0.5) continue;   // keep the front edge clear
      const sc = 0.8 + 0.5 * rnd01(i + 9, 4);
      for (let j = 0; j < 4; j++) { const b = j * 1.6 + i; k.cone(0.018 * sc, 0.2 * sc, [x + Math.sin(b) * 0.03, 0.12 + 0.09 * sc, z + Math.cos(b) * 0.03], tint(j % 2 ? p.green : p.teal, i * 4 + j, 4, 0.1), { rot: [Math.cos(b) * 0.4, 0, -Math.sin(b) * 0.4], seg: 5 }); }
      if (i % 3 === 0) k.sphere(0.03 * sc, [x, 0.12 + 0.22 * sc, z], i % 2 ? p.pink : p.yellow, { seg: 8 });
    }
    if (L.pots.some(q => q.sway)) k.torus(0.3, 0.012, [0, DOME.r + 0.02, DOME.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 5 });
    if (this.variant === 0) for (const [z, y] of [[-1.47, 0.6], [-2.47, 0.83]]) { k.box(1.42, 0.012, 0.31, [0, y + 0.03, z], p.gold, { ground: false }); for (const sx of [-1, 1]) k.box(0.05, y - 0.1, 0.05, [sx * 0.62, (y + 0.1) / 2, z], p.trim, {}); }
    // a seed barrel and a watering can by the gate
    k.cyl(0.13, 0.12, 0.34, [-1.05, 0.27, -0.42], p.wood, { seg: 14 });
    for (const y of [0.16, 0.38]) k.torus(0.128, 0.008, [-1.05, y, -0.42], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 4 });
    for (let i = 0; i < 7; i++) k.sphere(0.022, [-1.05 + Math.sin(i * 2.4) * 0.06, 0.45, -0.42 + Math.cos(i * 2.4) * 0.06], i % 3 ? p.green : p.yellow, { seg: 6, scale: [1, 1.25, 1] });
    k.cyl(0.07, 0.08, 0.16, [1.05, 0.18, -0.42], p.gold, { seg: 14 });
    k.cyl(0.01, 0.014, 0.2, [0.93, 0.25, -0.42], p.gold, { rot: [0, 0, 0.9], seg: 6 });
    k.torus(0.05, 0.007, [1.07, 0.3, -0.42], p.trim, { seg: 12, tseg: 4 });
  }

  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.BoxGeometry(0.034, 0.1, 0.045), color: p.wood, pos: [0, -0.04, 0.02], rot: [-0.25, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.03, 0.03, 0.16, 14), color: p.gold, pos: [0, 0.03, -0.05], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.016, 0.02, 0.2, 12), color: p.metal, pos: [0, 0.045, -0.23], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.02, 0.005, 6, 14), color: p.gold, pos: [0, 0.045, -0.33] },
      { geom: new THREE.CylinderGeometry(0.008, 0.008, 0.16, 8), color: p.metal, pos: [0, 0.0, -0.16], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.018, 0.004, 4, 10, Math.PI), color: p.metal, pos: [0, -0.012, -0.01], rot: [0, Math.PI / 2, Math.PI] },
      // a glass seed hopper on a gold neck, gold fins along the tank, bands on the barrel, a ring sight, grip panels
      { geom: new THREE.CylinderGeometry(0.008, 0.012, 0.02, 8), color: p.gold, pos: [0, 0.064, 0.015] },
      { geom: new THREE.SphereGeometry(0.024, 12, 8), color: p.glass, pos: [0, 0.092, 0.015] },
      ...[[0.008, 0.088, 0.01], [-0.007, 0.09, 0.022], [0.0, 0.1, 0.012]].map(q => ({ geom: new THREE.SphereGeometry(0.007, 6, 4), color: p.green, pos: q })),
      { geom: new THREE.CylinderGeometry(0.006, 0.006, 0.006, 8), color: p.gold, pos: [0, 0.118, 0.015] },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.004, 0.03, 0.12), color: p.gold, pos: [s * 0.031, 0.03, -0.05] })),
      ...[-0.13, -0.2, -0.27].map(z => ({ geom: new THREE.TorusGeometry(0.019, 0.004, 4, 12), color: p.gold, pos: [0, 0.045, z] })),
      { geom: new THREE.TorusGeometry(0.009, 0.0025, 4, 10), color: p.gold, pos: [0, 0.074, -0.29] },
      { geom: new THREE.BoxGeometry(0.003, 0.01, 0.003), color: p.gold, pos: [0, 0.064, -0.29] },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.004, 0.07, 0.032), color: p.trim, pos: [s * 0.018, -0.045, 0.02], rot: [-0.25, 0, 0] })),
      { geom: new THREE.SphereGeometry(0.008, 6, 4), color: p.green, pos: [0.031, 0.03, 0.0], scale: [0.4, 1, 1.6] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.3, 1.2, STAND - 0.1], [
      { type: 'box', hx: 0.018, hy: 0.05, hz: 0.024, pos: new V3(0, -0.04, 0.02) },
      { type: 'box', hx: 0.02, hy: 0.02, hz: 0.14, pos: new V3(0, 0.035, -0.15) },
    ], { mat: 'metal', mass: 0.5 });
    // the pump slide and the three pressure lamps ride on the gun
    this.slide = new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.02, 0.02, 0.07, 12), color: p.wood, rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.021, 0.004, 4, 12), color: p.gold, pos: [0, 0, 0.03] },
    ]), this.game.material(0, 'vertex'));
    this.slide.position.set(0, 0.0, SLIDE0); t.mesh.add(this.slide);
    this.barMats.forEach((m, i) => { const l = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), m); l.position.set(0, 0.064, -0.09 + i * 0.03); t.mesh.add(l); });
    this.gun = this.item(t, { kind: 'seedgun', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.1 });
    return this.gun;
  }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.04; return v; }
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }   // the other hand works the pump, it can't snatch the gun
  _hands(now) { this._aimHold(); super._hands(now); this._aimHold(); }
  _aimHold() { const g = this.gun; if (g?.hand && (g.state === 'held' || g.state === 'fetch')) aimRel(this.game, g.hand, g.holdQuat); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.fired = 0; this.pumps = 0; this.pump = null; this.slideS = 0; this.back = false; this.ended = false; this.planted = 0; this.heldT = 0;
    for (const q of this.pots) { q.done = false; q.grow = 0; q.plant.scale.setScalar(0.001); }
    for (const pd of this.pods) this._park(pd);
    this._lamps(); this.detail = '';
  }
  _park(pd) { pd.state = 'park'; pd.t.body.setBodyType(2, true); pd.t.body.setTranslation(this.kit.toWorld([0, -0.4, STAND]), true); pd.t.body.setLinvel({ x: 0, y: 0, z: 0 }, true); }
  _lamps() { this.barMats.forEach((m, i) => m.color.set(i < this.pumps ? this.pal.bulb : this.pal.dark)); }
  potAt(q, t = this.game.phys.time) { const s = q.sway; return new V3(q.x + (s ? s[0] * Math.sin(2 * Math.PI * t / s[1] + s[2]) : 0), q.y, q.z); }

  // ------------------------------------------------------------------ per frame: holding, pumping, firing
  tick(dt) {
    for (const q of this.pots) if (q.done && q.grow < 1) { q.grow = Math.min(1, q.grow + dt * 1.8); q.plant.scale.setScalar(0.001 + q.grow * (q.gold ? 1.3 : 1)); }
    if (this.state !== 'play') return;
    const g = this.gun, h = g.hand;
    if (g.state === 'held' && h) {
      if (h.holdBtn === 'trigger') h.holdBtn = 'grip';   // picked up with the trigger: the trigger is now free to fire
      this.heldT += dt;
      if (this.heldT > 0.15 && h.down('trigger') && !this.ended) this.fire(h);
      this._pumpHand(h);
    } else { this.heldT = 0; this.pump = null; }
    const s = this.pump ? this.slideS : Math.max(0, this.slideS - dt * 0.8);
    this.slideS = s; this.slide.position.z = SLIDE0 + s;
  }
  _pumpHand(gh) {
    const g = this.gun, q = g.to.q, back = new V3(0, 0, 1).applyQuaternion(q);
    const slideW = new V3(0, 0, SLIDE0 + this.slideS).applyQuaternion(q).add(g.to.p);
    if (!this.pump) {
      for (const o of this.game.input.hands) {
        if (o === gh || o.held || !o.connected) continue;
        const btn = o.down('grip') ? 'grip' : o.down('trigger') ? 'trigger' : null;
        if (btn && o.holdPoint().distanceTo(slideW) < 0.08) { this.pump = { hand: o, btn, start: o.holdPoint().sub(g.to.p).dot(back) - this.slideS }; o.pulse(0.25, 15); this.game.audio?.play('pick', { pos: slideW }); }
      }
      return;
    }
    const o = this.pump.hand;
    if (o.up(this.pump.btn) || !o.connected) { this.pump = null; return; }
    const sNew = clamp(o.holdPoint().sub(g.to.p).dot(back) - this.pump.start, 0, STROKE);
    if (Math.floor(sNew / 0.025) !== Math.floor(this.slideS / 0.025)) o.pulse(0.1, 8);
    this.slideS = sNew;
    if (sNew > STROKE * 0.85) this.back = true;
    if (this.back && sNew < STROKE * 0.2) {
      this.back = false;
      if (this.pumps < 3) { this.pumps++; this._lamps(); o.pulse(0.5, 35); gh.pulse(0.3, 25); this.game.audio?.play('creak', { pos: slideW, strength: 0.4 + this.pumps * 0.15 }); this.log.push({ ev: 'pump', n: this.pumps, t: this.turnTime }); }
      else this.game.audio?.play('tick', { pos: slideW, strength: 0.3 });
    }
  }
  fire(h) {
    const g = this.gun, q = g.to.q.clone(), dir = FWD.clone().applyQuaternion(q);
    const muz = MUZZLE.clone().applyQuaternion(q).add(g.to.p);
    if (!this.pumps || this.fired >= PODS) { this.game.audio?.play('tick', { pos: muz, strength: 0.3 }); h.pulse(0.08, 10); if (!this.pumps) this.game.fx?.say?.('Pump it first!', muz); return; }
    const pd = this.pods.find(x => x.state === 'park');
    const v = dir.multiplyScalar(SPEED[this.pumps]);
    const b = pd.t.body;
    b.setBodyType(0, true); b.setGravityScale(MARS, true);
    b.setTranslation(muz.clone().addScaledVector(v, 0.01), true); b.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
    pd.state = 'fly'; pd.t0 = this.turnTime;
    this.log.push({ ev: 'fire', pumps: this.pumps, t: this.turnTime });
    this.fired++; this.pumps = 0; this._lamps();
    this.game.audio?.play('pop', { pos: muz, strength: 0.6 }); this.game.fx?.burst?.('dust', muz, this.pal.cream, 0.3);
    h.pulse(0.6, 45);
    this.detail = `${this.planted} planted, ${PODS - this.fired} pods left`;
  }

  // physics rate: swinging baskets, pods landing in pots
  _step(dt) {
    const t = this.game.phys.time;
    for (const q of this.pots) if (q.sway || !q.placed) { const w = this.kit.toWorld(this.potAt(q, t)); q.t.body.setNextKinematicTranslation(w); q.placed = true; }
    for (const pd of this.pods) {
      if (pd.state !== 'fly') continue;
      const tr = pd.t.body.translation(), v = pd.t.body.linvel(), l = this.kit.toLocal(new V3(tr.x, tr.y, tr.z)), n = this.kit.toLocal(new V3(tr.x + v.x * dt, tr.y + v.y * dt, tr.z + v.z * dt));
      for (const q of this.pots) {
        const c = this.potAt(q, t);
        const inside = a => Math.hypot(a.x - c.x, a.z - c.z) < q.r - 0.006 && a.y < c.y + 0.02 && a.y > c.y - 0.08;   // over the soil, at the rim or below
        if (inside(l) || inside(n)) { this._plant(pd, q); break; }
      }
    }
  }
  _plant(pd, q) {
    this._park(pd);
    const at = this.kit.toWorld(this.potAt(q).add(new V3(0, 0.2, 0)));
    if (this.state !== 'play' || this.ended) return;
    if (q.done) { this.game.fx?.say?.('Already growing!', at); return; }
    q.done = true; this.planted++;
    this.game.audio?.play('pop', { pos: at, strength: 0.4 }); this.game.fx?.burst?.('sparkle', at, q.gold ? this.pal.gold : this.pal.green, 0.6);
    this.gun.hand?.pulse(0.5, 50);
    this.log.push({ ev: 'plant', gold: q.gold, pts: q.pts, t: this.turnTime });
    if (q.gold) { this.makeAce(at); this.detail = 'The gold pot!'; this._end(); return; }
    this.award(q.pts, 'sprouted!', at);
    this.detail = `${this.planted} planted, ${PODS - this.fired} pods left`;
  }
  _end() { if (this.ended) return; this.ended = true; this.later(1.2, () => this.clear()); }
  // a pod that has come to rest (or flown long enough) goes back in the stand; once all six are back, the turn is over
  update(dt) {
    super.update(dt);
    if (this.state !== 'play') return;
    for (const pd of this.pods) if (pd.state === 'fly' && ((pd.t.speed() < 0.05 && this.turnTime - pd.t0 > 0.3) || this.turnTime - pd.t0 > 4 || pd.t.position.y < this.root.position.y - 1)) this._park(pd);
    if (!this.ended && this.fired >= PODS && this.pods.every(pd => pd.state === 'park')) this._end();
  }
  busy() { return false; }
  afterThrow(item) { if (item === this.gun) this.toTray(item); }
  aimTargets() { return this.pots.filter(q => !q.done).map(q => this.kit.toWorld(this.potAt(q))); }

  // ------------------------------------------------------------------ a scripted player
  // Holds the gun in one hand, pumps the slide with the other (the right number of pumps for the pot, kids sometimes
  // one off), then points along the arc for that speed and pulls the trigger. Practised players try the gold pot with
  // their first pod and again with any spare; casual players save their last pod for it; kids shoot the near pots.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const gs = this.side === -1 ? 'left' : 'right', ps = gs === 'left' ? 'right' : 'left';
    const g = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const ready = this.kit.toWorld([0.08, 1.15, STAND - 0.3]), qReady = this.rootQ.clone();
    await d.grab(gs, this.gun, ready);
    await d.move(gs, ready, 0.2, qReady);
    const gh = d.hand(gs), ph = d.hand(ps);
    const gold = this.pots.find(q => q.gold), regs = this.pots.filter(q => !q.gold);
    while (alive() && this.fired < PODS) {
      const left = PODS - this.fired, open = regs.filter(q => !q.done);
      let tgt;
      if (skill >= 0.8) tgt = (this.fired === 0 || left > open.length) ? gold : open.sort((a, b) => b.pts - a.pts)[0];
      else if (skill >= 0.45) tgt = left === 1 || !open.length ? gold : open.sort((a, b) => a.pts - b.pts)[0];
      else tgt = open.length ? open.sort((a, b) => a.pts - b.pts)[0] : gold;
      await d.wait(gs, P.think * (0.7 + 0.6 * rnd()));
      // how many pumps: the least that reaches it with a gentle arc
      const muzAt = q => MUZZLE.clone().applyQuaternion(q).add(gh.pos);
      const where = this.kit.toWorld(this.potAt(tgt));
      // pumps and arc: practised players pick the speed whose arc is nearest 45 degrees (where a small aim error matters
      // least); others take the fewest pumps that reach, kids with the flat arc
      const arcs = [];
      for (let m = 1; m <= 3; m++) for (const hi of [false, true]) { const v = velForSpeed(muzAt(qReady), where, SPEED[m], hi, GM); if (v) arcs.push({ n: m, hi, a: Math.asin(v.y / SPEED[m]) }); }
      let pick = skill >= 0.8 ? arcs.sort((a, b) => Math.abs(a.a - 0.8) - Math.abs(b.a - 0.8))[0] : skill >= 0.45 ? arcs.find(a => a.a > 0.35 && a.a < 1.1) : arcs.find(a => !a.hi);
      pick = pick || arcs[0] || { n: 3, hi: false };
      let n = pick.n; const hi = pick.hi;
      if (rnd() < P.miscount) n = clamp(n + (rnd() < 0.5 ? -1 : 1), 1, 3);
      // pump n times with the other hand
      const slideAt = s => new V3(0, 0, SLIDE0 + s).applyQuaternion(gh.quat).add(gh.pos).sub(ph.holdOffset.clone().applyQuaternion(this.rootQ));
      await d.move(ps, slideAt(0), 0.35, this.rootQ.clone());
      await d.set(ps, 'grip', 1);
      for (let i = 0; i < n && alive(); i++) { await d.move(ps, slideAt(STROKE + 0.01), 0.22); await d.move(ps, slideAt(0), 0.22); }
      await d.set(ps, 'grip', 0);
      await d.move(ps, this.kit.toWorld([-0.3, 1.0, STAND]), 0.3);
      if (!alive()) break;
      // aim: where the pot will be when the pod gets there (lead a basket by skill), then the arc for that speed
      let q = qReady.clone(), v = null;
      for (let k = 0; k < 3; k++) {
        const flight = v ? Math.hypot(where.x - muzAt(q).x, where.z - muzAt(q).z) / Math.max(0.3, Math.hypot(v.x, v.z)) : 1.2, aim = this.kit.toWorld(this.potAt(tgt, this.game.phys.time + 0.5 + flight * P.lead));
        v = velForSpeed(muzAt(q), aim, SPEED[n], hi, GM) || aim.clone().sub(muzAt(q)).add(new V3(0, 1.5, 0));
        q = new Q().setFromUnitVectors(FWD, v.clone().normalize());
      }
      const dir = v.clone().normalize().applyAxisAngle(new V3(0, 1, 0), P.aim * g());
      dir.applyAxisAngle(new V3().crossVectors(dir, new V3(0, 1, 0)).normalize(), P.aim * 0.8 * g());
      await d.move(gs, ready, 0.4, new Q().setFromUnitVectors(FWD, dir));
      await d.wait(gs, 0.1);
      await d.set(gs, 'trigger', 1); await d.wait(gs, 0.06); await d.set(gs, 'trigger', 0);
      for (let k = 0; k < 60 && alive() && this.pods.some(pd => pd.state === 'fly'); k++) await d.wait(gs, 0.1);
      await d.move(gs, ready, 0.25, qReady);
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

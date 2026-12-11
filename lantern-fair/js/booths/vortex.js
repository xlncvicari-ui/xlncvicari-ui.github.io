// VORTEX CANNON: a big brass drum on a swivel post, open at the front, a stretched membrane at the back facing you. Take
// one of its tiller handles to aim (they stick out behind it: push the handle right and the drum swings left, lift it
// and the drum dips, like a ship's cannon), then THUMP the membrane: punch it with your other fist, or grab the knob in
// its middle, pull it back and let go. A smoke ring puffs out and glides across the yard, slowing as it goes, and knocks
// paper cups off their shelves. Six rings.
// Real-life trick (air vortex cannons, smoke rings): a short, sharp thump makes a tight ring that carries far; a soft
// push makes a lazy ring that rises and dies; a wild punch makes a wobbly ring that breaks up. Rings drift up a little
// as they slow, so aim a touch low for far targets.
// Here: the ring leaves at 1.2 to 5 m/s (punch: from your fist's speed into the membrane, over 3.6 m/s it breaks up
// after 1.4 m; pull: from how far you drew the knob, 2 to 14 cm) and slows like a real vortex ring; it knocks a cup over
// only while it still moves faster than 0.7 m/s. It grows a little as it goes (18 cm across at first); a cup tips when it passes through the ring.
// Points: a near cup 8, a far cup 12, a gold cup 10. ACE: knock all three gold cups of the little gold stack down with
// one single ring.
// Layouts: CUP SHELVES (two shelves, the gold stack on the high back one), SLIDING SHELF (the back shelf slides slowly
// side to side on a rail: lead it), WINDOW WALL (a painted wall with three round windows: the ring must fly clean
// through a window, and the gold stack hides behind the smallest).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Phys } from '../core/phys.js';
import { Booth } from './base.js';

const STAND = 0.4, RINGS = 6, PIV = new V3(0, 1.12, -0.3), BACK = 0.2, MEM_R = 0.15;
const HANDLE = [new V3(-0.14, -0.04, 0.32), new V3(0.14, -0.04, 0.32)], KNOB = new V3(0, 0, BACK + 0.035), PULL = 0.14;
const K = 1.5, RISE = 0.07, V_KNOCK = 0.7, R0 = 0.09, GROW = 0.02, COOL = 0.8;
const CUP = (x, y, z, pts, o = {}) => ({ x, y, z, pts, gold: !!o.gold, r: o.r || 0.042, h: o.h || 0.1, slide: !!o.slide });
const goldStack = (x, y, z, slide = false) => [CUP(x - 0.038, y, z, 10, { gold: true, r: 0.034, h: 0.075, slide }), CUP(x + 0.038, y, z, 10, { gold: true, r: 0.034, h: 0.075, slide }), CUP(x, y + 0.077, z, 10, { gold: true, r: 0.034, h: 0.075, slide })];
const LAYOUTS = [
  { name: 'Cup Shelves', shelves: [{ z: -2.1, y: 0.92, w: 1.5 }, { z: -2.9, y: 1.3, w: 1.6 }],
    cups: [CUP(-0.5, 0.92, -2.1, 8), CUP(0, 0.92, -2.1, 8), CUP(0.5, 0.92, -2.1, 8), CUP(-0.55, 1.3, -2.9, 12), CUP(0.55, 1.3, -2.9, 12), ...goldStack(0, 1.3, -2.9)] },
  { name: 'Sliding Shelf', slide: { amp: 0.35, period: 7 }, shelves: [{ z: -2.1, y: 0.92, w: 1.5 }, { z: -2.9, y: 1.3, w: 0.9, slide: true }],
    cups: [CUP(-0.5, 0.92, -2.1, 8), CUP(0, 0.92, -2.1, 8), CUP(0.5, 0.92, -2.1, 8), CUP(-0.32, 1.3, -2.9, 12, { slide: true }), CUP(0.32, 1.3, -2.9, 12, { slide: true }), ...goldStack(0, 1.3, -2.9, true)] },
  { name: 'Window Wall', wall: { z: -1.7, holes: [{ x: -0.36, y: 1.0, r: 0.22 }, { x: 0.29, y: 1.11, r: 0.22 }, { x: 0.0, y: 1.3, r: 0.16 }] },
    shelves: [{ z: -2.3, y: 0.9, w: 0.5, x: -0.5 }, { z: -2.6, y: 1.05, w: 0.5, x: 0.46 }, { z: -3.0, y: 1.42, w: 0.4, x: 0 }],
    cups: [CUP(-0.6, 0.9, -2.3, 8), CUP(-0.42, 0.9, -2.3, 8), CUP(0.38, 1.05, -2.6, 12), CUP(0.56, 1.05, -2.6, 12), ...goldStack(0, 1.42, -3.0)] },
];
// scripted players by skill: aim wobble (rad), punch speed and spread (m/s), pull spread (m), how much rise they allow for
const BOT = { aim: [0.036, 0.022, 0.009], punch: [2.0, 2.8, 2.9], punchSd: [0.7, 0.4, 0.2], pullSd: [0.03, 0.012, 0.006], rise: [0, 0.6, 1], think: [1.2, 0.7, 0.4] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const dirOf = (yaw, pitch) => new V3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
const qOf = (yaw, pitch) => new Q().setFromEuler(new THREE.Euler(pitch, -yaw, 0, 'YXZ'));
const angB = v => ({ y: Math.atan2(v.x, v.z), p: Math.atan2(v.y, Math.hypot(v.x, v.z)) });

export default class VortexCannon extends Booth {
  static info = {
    id: 'vortex', name: 'Vortex Cannon', icon: 'drum',
    how: 'Aim the drum by a handle, then thump the back: punch it, or pull the knob and let go. Smoke rings knock cups down!', ace: 'All three gold cups with one ring',
    items: 2, shell: { w: 2.6, d: 3.3, walls: false, back: false, counter: false }, wrap: 1.2, tray: 'side',
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    // the swivel post and the drum (it turns)
    k.cyl(0.05, 0.08, PIV.y - 0.15, [PIV.x, (PIV.y - 0.15) / 2, PIV.z], p.metal, { seg: 12, collide: true });
    k.cyl(0.18, 0.2, 0.05, [PIV.x, 0.025, PIV.z], p.trim, { seg: 20 });
    const mat = this.game.material(0, 'vertex');
    const drum = merged([
      { geom: new THREE.CylinderGeometry(0.17, 0.17, 0.4, 28, 1, true), color: p.gold, rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.TorusGeometry(0.17, 0.014, 6, 28), color: p.trim, pos: [0, 0, -0.2] },
      { geom: new THREE.TorusGeometry(0.17, 0.014, 6, 28), color: p.trim, pos: [0, 0, 0.2] },
      { geom: new THREE.TorusGeometry(0.11, 0.02, 6, 24), color: p.trim, pos: [0, 0, -0.21] },
      { geom: new THREE.CircleGeometry(MEM_R + 0.01, 24), color: p.cream, pos: [0, 0, BACK] },
      ...HANDLE.map(h => ({ geom: new THREE.CylinderGeometry(0.018, 0.018, 0.1, 10), color: p.wood, pos: [h.x, h.y, h.z] })),
      ...HANDLE.map(h => ({ geom: new THREE.BoxGeometry(0.02, 0.02, 0.14), color: p.metal, pos: [h.x, h.y, h.z - 0.07] })),
      { geom: new THREE.BoxGeometry(0.08, 0.06, 0.06), color: p.metal, pos: [0, -0.17, 0] },
      // the front face with a gold sunburst round the bore, a soft teal ring inside the bore, eight tension rods with
      // lugs, a gold band round the middle with chevrons
      { geom: new THREE.RingGeometry(0.11, 0.17, 28, 1), color: p.trim, pos: [0, 0, -0.203], rot: [0, Math.PI, 0] },
      ...[...Array(16)].map((_, i) => { const a = i * Math.PI / 8; return { geom: new THREE.BoxGeometry(0.008, i % 2 ? 0.03 : 0.045, 0.004), color: i % 2 ? p.yellow : p.gold, pos: [Math.cos(a) * (0.125 + (i % 2 ? 0.015 : 0.0225)), Math.sin(a) * (0.125 + (i % 2 ? 0.015 : 0.0225)), -0.207], rot: [0, 0, a - Math.PI / 2] }; }),
      { geom: new THREE.TorusGeometry(0.104, 0.005, 4, 24), color: p.accent, pos: [0, 0, -0.17], glow: true },
      ...[...Array(8)].map((_, i) => { const a = (i + 0.5) * Math.PI / 4; return { geom: new THREE.CylinderGeometry(0.005, 0.005, 0.38, 5), color: p.white, pos: [Math.cos(a) * 0.182, Math.sin(a) * 0.182, 0], rot: [Math.PI / 2, 0, 0] }; }),
      ...[...Array(8)].map((_, i) => { const a = (i + 0.5) * Math.PI / 4; return { geom: new THREE.BoxGeometry(0.018, 0.018, 0.04), color: p.trim, pos: [Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0.1], rot: [0, 0, a] }; }),
      { geom: new THREE.TorusGeometry(0.173, 0.008, 4, 28), color: p.gold, pos: [0, 0, -0.03] },
      { geom: new THREE.TorusGeometry(0.173, 0.008, 4, 28), color: p.gold, pos: [0, 0, 0.03] },
    ]);
    this.drum = new THREE.Mesh(drum, mat); this.drum.position.copy(PIV); this.root.add(this.drum);
    this.knob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 8), this.game.material(p.red, 'gloss')); this.drum.add(this.knob);
    // shelves, the window wall, the backdrop
    for (const s of L.shelves) {
      if (s.slide) { this.slideShelf = s; continue; }
      k.box(s.w, 0.04, 0.24, [s.x || 0, s.y - 0.02, s.z], p.wood, { collide: true });
      for (const e of [-1, 1]) k.box(0.04, s.y, 0.04, [(s.x || 0) + e * (s.w / 2 - 0.04), s.y / 2, s.z], p.trim, {});
    }
    if (L.slide) {
      const s = this.slideShelf;
      k.box(1.7, 0.03, 0.06, [0, s.y - 0.09, s.z], p.metal, {});
      for (const e of [-1, 1]) k.box(0.04, s.y - 0.09, 0.04, [e * 0.85, (s.y - 0.09) / 2, s.z], p.trim, {});
      this.slider = k.thing(merged([{ geom: new THREE.BoxGeometry(s.w, 0.04, 0.24), color: p.wood }, { geom: new THREE.BoxGeometry(0.1, 0.06, 0.08), color: p.metal, pos: [0, -0.05, 0] }]), mat, [0, s.y - 0.02, s.z], [{ type: 'box', hx: s.w / 2, hy: 0.02, hz: 0.12 }], { kind: 'kinematic' });
    }
    if (L.wall) {
      const W = L.wall, wallH = 1.9;
      // the wall is drawn as a frame of panels round each window (one panel per gap), with a gold ring on each hole
      k.box(1.9, 0.75, 0.05, [0, 0.375, W.z], p.wall, {});
      k.box(1.9, 0.25, 0.05, [0, wallH - 0.125, W.z], p.wall, {});
      for (const hl of W.holes) k.torus(hl.r, 0.02, [hl.x, hl.y, W.z + 0.03], p.gold, { seg: 28 });
      for (let x = -0.9; x < 0.95; x += 0.1) for (let y = 0.8; y < 1.62; y += 0.1) {   // painted tiles, leaving the windows open
        if (W.holes.some(hl => Math.hypot(x - hl.x, y - hl.y) < hl.r + 0.05)) continue;
        k.box(0.1, 0.1, 0.05, [x, y, W.z], ((x * 10 + y * 10) | 0) % 2 ? p.wall : p.cloth2, { ground: false });
      }
    }
    deco(k, p, 0, 0.1, -3.25, 1.9, 1.4);
    this.buildRange();
    // the cups (paper, light), standing still until a ring knocks them
    const cupGeo = (c, col) => merged([
      { geom: new THREE.LatheGeometry([[c.r * 0.75, 0], [c.r, c.h], [c.r * 1.03, c.h]].map(([r, y]) => new THREE.Vector2(r, y)), 16), color: col },
      { geom: new THREE.CylinderGeometry(c.r * 0.75, c.r * 0.75, 0.004, 14), color: col, pos: [0, 0.002, 0] },
      { geom: new THREE.TorusGeometry(c.r * 0.9, 0.005, 4, 16), color: p.white, pos: [0, c.h * 0.55, 0], rot: [Math.PI / 2, 0, 0] },
    ]);
    this.cups = L.cups.map(c => {
      const t = k.thing(cupGeo(c, c.gold ? p.gold : c.pts > 8 ? p.teal : p.cloth1), mat, [c.x, c.y, c.z], [{ type: 'cyl', r: c.r * 0.9, hh: c.h / 2, pos: new V3(0, c.h / 2, 0) }], { mass: 0.03, mat: 'cloth', linDamp: 0.3, angDamp: 0.4 });
      return { ...c, t, down: false, hitBy: -1 };
    });
    // smoke rings: a small pool
    this.rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.22, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false })); m.visible = false; this.root.add(m); return { m, on: false }; });
    this.yaw = 0; this.pitch = 0.05;
    this.onStep(dt => this._step(dt));
  }

  // ---- the range: the red canyon behind, the deco gate, a stepped base and gold bands on the swivel post, gold edges
  // on the shelves, and a little smoke boiler with a stack and a gauge
  buildRange() {
    const k = this.kit, p = this.pal, L = this.L;
    canyon(k, p, { w: 2.6, z: -3.45, h: 2.1, seed: 8 });
    gate(k, p, { w: 2.6, z: -1.2 });
    k.cyl(0.13, 0.16, 0.05, [PIV.x, 0.075, PIV.z], p.gold, { seg: 20 });
    for (const y of [0.35, 0.6, 0.85]) k.cyl(0.088 - y * 0.031, 0.088 - y * 0.031, 0.02, [PIV.x, y, PIV.z], p.gold, { seg: 12 });
    k.cyl(0.07, 0.055, 0.04, [PIV.x, PIV.y - 0.17, PIV.z], p.trim, { seg: 12 });
    for (const sh of L.shelves) {
      if (sh.slide) continue;
      const x = sh.x || 0;
      k.box(sh.w + 0.01, 0.012, 0.012, [x, sh.y - 0.004, sh.z + 0.122], p.gold, { ground: false });
      for (const e of [-1, 1]) { k.box(0.06, 0.03, 0.06, [x + e * (sh.w / 2 - 0.04), 0.115, sh.z], p.gold, {}); k.box(0.012, 0.1, 0.1, [x + e * (sh.w / 2 - 0.04), sh.y - 0.09, sh.z], p.gold, { rot: [Math.PI / 4, 0, 0] }); }
    }
    if (L.wall) {
      const W = L.wall;
      k.box(1.92, 0.025, 0.07, [0, 0.76, W.z], p.gold, {});
      k.box(1.92, 0.025, 0.07, [0, 1.64, W.z], p.gold, {});
      chevrons(k, p, -0.85, 0.85, 0.4, W.z + 0.03, 0.09);
    }
    // the smoke boiler (left, by the gate): a round tank with gold bands, a stack, a pressure gauge, a soft lamp
    const bx = -1.0, bz = -0.75;
    k.box(0.32, 0.1, 0.32, [bx, 0.15, bz], p.trim, {});
    k.cyl(0.13, 0.13, 0.42, [bx, 0.41, bz], p.white, { seg: 16 });
    for (const y of [0.25, 0.41, 0.57]) k.torus(0.132, 0.008, [bx, y, bz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, tseg: 4 });
    k.sphere(0.13, [bx, 0.62, bz], p.white, { seg: 14, scale: [1, 0.45, 1] });
    k.cyl(0.03, 0.035, 0.5, [bx - 0.04, 0.92, bz - 0.04], p.trim, { seg: 10 });
    for (let i = 0; i < 3; i++) k.cyl(0.048 - i * 0.008, 0.048 - i * 0.008, 0.03, [bx - 0.04, 1.18 + i * 0.03, bz - 0.04], i % 2 ? p.trim : p.gold, { seg: 10 });
    k.cyl(0.04, 0.04, 0.02, [bx + 0.06, 0.48, bz + 0.12], p.cream, { rot: [Math.PI / 2 - 0.4, 0, 0], seg: 14 });
    k.torus(0.04, 0.005, [bx + 0.06, 0.48, bz + 0.131], p.gold, { rot: [-0.4, 0, 0], seg: 14, tseg: 4 });
    k.sphere(0.02, [bx + 0.09, 0.66, bz + 0.06], p.accent, { glow: true, seg: 8 });
  }

  // invisible grab points at the two handles (walking up and taking one starts a turn)
  makeItem(i) {
    const t = this.kit.thing(new THREE.SphereGeometry(0.01, 4, 3), 0xffffff, [0, PIV.y, PIV.z], { type: 'ball', r: 0.01 }, { mass: 0.05 });
    t.mesh.visible = false;
    return this.item(t, { kind: 'handle', tool: true, radius: 0.04 });
  }
  _buildTray() { return new THREE.Group(); }
  slotPos(i) { return this.kit.toWorld(this.handleAt(i, 0, 0.05)); }
  handleAt(i, yaw = this.yaw, pitch = this.pitch) { return HANDLE[i].clone().applyQuaternion(qOf(yaw, pitch)).add(PIV); }
  membrane(yaw = this.yaw, pitch = this.pitch) { return new V3(0, 0, BACK).applyQuaternion(qOf(yaw, pitch)).add(PIV); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.fired = 0; this.cool = 0; this.grips = [null, null]; this.pull = null; this.pullQ = 0; this.prevHp = [null, null];
    this.yaw = 0; this.pitch = 0.05; this.goldBy = null; this.st = this.game.phys.time;
    for (const r of this.rings) { r.on = false; r.m.visible = false; }
    for (const c of this.cups) { c.down = false; c.hitBy = -1; c.ringT = 0; this._stand(c, true); }
    this.detail = ''; this._show();
  }
  slideX(t = this.game.phys.time) { const s = this.L.slide; return s ? s.amp * Math.sin(2 * Math.PI * t / s.period) : 0; }
  cupHome(c, t) { return new V3(c.x + (c.slide ? this.slideX(t) : 0), c.y, c.z); }
  _stand(c, now) {
    const b = c.t.body, w = this.kit.toWorld(this.cupHome(c));
    if (now) { b.setBodyType(1, true); Phys.place(b, w, this.rootQ); c.t.obj.position.copy(w); c.t.obj.quaternion.copy(this.rootQ); }
    else b.setTranslation(w, true);
  }

  // ------------------------------------------------------------------ hands: handles, the knob, a punch
  _hands() {
    const hands = this.game.input.hands;
    for (const h of hands) {
      const g = this.grips[h.index];
      if (g) { if (!h.connected || h.up(g.btn) || this.state !== 'play') { this.grips[h.index] = null; this._rebase(); } continue; }
      if (this.pull?.hand === h) { if (!h.connected || h.up(this.pull.btn) || this.state !== 'play') this._release(); continue; }
      if (this.state !== 'play' || !h.connected || h.held || this.ended) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || (btn === 'trigger' && this.game.ui?.wants?.(h))) continue;
      const hp = this.kit.toLocal(h.holdPoint());
      const kn = KNOB.clone().applyQuaternion(qOf(this.yaw, this.pitch)).add(PIV);
      if (!this.pull && hp.distanceTo(kn) < 0.06) { this.pull = { hand: h, btn, start: hp.clone() }; this._begin(h); continue; }
      const hi = [0, 1].find(i => !this.grips.some(x => x?.i === i) && hp.distanceTo(this.handleAt(i)) < 0.09);
      if (hi == null) continue;
      this.grips[h.index] = { btn, i: hi };
      this._rebase(); this._begin(h);
    }
  }
  _begin(h) { h.pulse(0.3, 25); this.game.audio?.play('pick', { pos: h.holdPoint() }); if (this.t0 < 0) this.t0 = this.turnTime; }
  _rebase() {
    const hands = this.game.input.hands;
    this.base = { yaw: this.yaw, pitch: this.pitch, a: hands.map(h => this.grips[h.index] ? angB(this.kit.toLocal(h.holdPoint()).sub(PIV)) : null) };
  }
  _aim() {
    const hands = this.game.input.hands, B = this.base, held = hands.filter(h => this.grips[h.index] && B?.a[h.index]);
    if (!held.length) return;
    let dy = 0, dp = 0;
    for (const h of held) { const a = angB(this.kit.toLocal(h.holdPoint()).sub(PIV)), a0 = B.a[h.index]; dy += Math.atan2(Math.sin(a.y - a0.y), Math.cos(a.y - a0.y)); dp += a.p - a0.p; }
    this.yaw = clamp(B.yaw - dy / held.length, -0.65, 0.65);
    this.pitch = clamp(B.pitch - dp / held.length, -0.2, 0.55);
  }
  _release() {
    const q = this.pullQ, h = this.pull.hand; this.pull = null; this.pullQ = 0;
    if (q > 0.02) this.fire(1.2 + (5 - 1.2) * clamp((q - 0.02) / (PULL - 0.02), 0, 1), false, h);
  }

  tick(dt) {
    if (this.state !== 'play') return this._show();
    this.cool = Math.max(0, this.cool - dt);
    this._aim();
    const d = dirOf(this.yaw, this.pitch), M = this.membrane();
    // the knob: how far it's drawn back along the drum
    if (this.pull) { const hp = this.kit.toLocal(this.pull.hand.holdPoint()); const q = clamp(hp.sub(this.pull.start).dot(d.clone().negate()), 0, PULL); if (Math.floor(q / 0.02) !== Math.floor(this.pullQ / 0.02)) this.pull.hand.pulse(0.1, 8); this.pullQ = q; }
    // a punch: a free hand's hold point crossing the membrane from behind, fast, near the middle
    for (const h of this.game.input.hands) {
      const hp = this.kit.toLocal(h.holdPoint()), prev = this.prevHp[h.index];
      this.prevHp[h.index] = hp;
      if (!prev || this.grips[h.index] || this.pull?.hand === h || this.ended || !h.connected) continue;
      const s0 = prev.clone().sub(M).dot(d) * -1, s1 = hp.clone().sub(M).dot(d) * -1;
      if (s0 > 0 && s1 <= 0) {
        const hit = prev.clone().lerp(hp, s0 / (s0 - s1)), lat = hit.clone().sub(M).addScaledVector(d, -hit.clone().sub(M).dot(d)).length();
        const vp = hp.clone().sub(prev).dot(d) / Math.max(dt, 1e-3);
        if (lat < MEM_R && vp > 0.8) { if (this.t0 < 0) this.t0 = this.turnTime; this.fire(clamp(0.6 + 1.25 * vp, 1.2, 5), vp > 3.6, h); }
      }
    }
    // cups that have fallen off: score them
    for (const c of this.cups) {
      if (c.down || c.hitBy < 0) continue;
      const l = this.kit.toLocal(c.t.position), home = this.cupHome(c);
      if (l.y < home.y - 0.06 || Math.hypot(l.x - home.x, l.z - home.z) > 0.12) {
        c.down = true;
        if (this.state === 'play' && !this.ended) { this.award(c.pts, c.gold ? 'gold cup' : 'cup', c.t.position.clone().add(new V3(0, 0.2, 0))); this.game.fx?.burst?.('sparkle', c.t.position, c.gold ? this.pal.gold : this.pal.cream, 0.45); }
        this.log.push({ ev: 'cup', gold: c.gold, ring: c.hitBy, t: this.turnTime });
        this._checkGold();
      } else if (this.game.phys.time - c.ringT > 2.5) { c.hitBy = -1; this._stand(c, true); }   // only rocked: it stands again
    }
    this.detail = `${this.cups.filter(c => c.down).length} cups down, ${RINGS - this.fired} rings left`;
    const live = this.rings.some(r => r.on) || this.cups.some(c => c.hitBy >= 0 && !c.down);
    if (!this.ended && (this.fired >= RINGS && !live || this.cups.every(c => c.down) || (this.t0 >= 0 && this.turnTime - this.t0 > 75))) this._end();
    this._show();
  }
  _checkGold() {
    const g = this.cups.filter(c => c.gold);
    if (g.every(c => c.down) && new Set(g.map(c => c.hitBy)).size === 1 && !this.ace) { const at = g[2].t.position.clone().add(new V3(0, 0.3, 0)); this.game.fx?.burst?.('confetti', at, this.pal.gold); this.makeAce(at); this.detail = 'All three gold cups with one ring!'; this._end(); }
  }
  _end() { if (this.ended) return; this.ended = true; this.later(1.0, () => this.clear()); }

  fire(v0, wild, h) {
    if (this.cool > 0 || this.fired >= RINGS || this.ended || this.state !== 'play') return;
    const r = this.rings.find(r => !r.on);
    if (!r) return;
    const d = dirOf(this.yaw, this.pitch), A = new V3(0, 0, -0.22).applyQuaternion(qOf(this.yaw, this.pitch)).add(PIV);
    Object.assign(r, { on: true, A, d, v0, t: 0, n: this.fired, wild, broke: false, x: 0 });
    r.m.visible = true;
    this.fired++; this.cool = COOL;
    this.log.push({ ev: 'ring', v0: +v0.toFixed(2), wild, yaw: +this.yaw.toFixed(3), pitch: +this.pitch.toFixed(3), t: this.turnTime });
    this.game.audio?.play('thunk', { pos: this.kit.toWorld(PIV), strength: clamp(v0 / 5, 0.3, 1) });
    this.game.audio?.play('whoosh', { pos: this.kit.toWorld(A), strength: 0.4 });
    h?.pulse(clamp(0.3 + v0 / 8, 0.3, 0.9), 60);
    for (const x of this.game.input.hands) if (this.grips[x.index]) x.pulse(0.4, 40);
  }
  ringPos(r, t = r.t) { const x = r.v0 / K * Math.log(1 + K * t); return r.A.clone().addScaledVector(r.d, x).add(new V3(0, 0.5 * RISE * t * t, 0)); }

  // physics rate: rings fly, cups get knocked, the sliding shelf moves
  _step(dt) {
    const t = this.game.phys.time;
    if (this.slider) { const s = this.slideShelf; this.slider.body.setNextKinematicTranslation(this.kit.toWorld([this.slideX(t + dt), s.y - 0.02, s.z])); }
    for (const c of this.cups) if (c.slide && c.hitBy < 0 && !c.down) this._stand(c, false);
    for (const r of this.rings) {
      if (!r.on) continue;
      const p0 = this.ringPos(r); r.t += dt;
      const p1 = this.ringPos(r), v = r.v0 / (1 + K * r.t), rad = R0 + GROW * r.t, x = r.v0 / K * Math.log(1 + K * r.t);
      if (v < 0.45 || r.t > 5 || (r.wild && x > 1.4)) { r.on = false; r.broke = r.wild && x > 1.4; continue; }
      // the window wall: the ring flies on only through a window it fits
      const W = this.L.wall;
      if (W && p0.z > W.z && p1.z <= W.z) {
        const s = (p0.z - W.z) / (p0.z - p1.z), c = p0.clone().lerp(p1, s);
        if (!W.holes.some(hl => Math.hypot(c.x - hl.x, c.y - hl.y) + rad * 0.85 < hl.r)) { r.on = false; r.broke = true; this.game.audio?.play('pop', { pos: this.kit.toWorld(c), strength: 0.3 }); continue; }
      }
      if (v < V_KNOCK) continue;
      for (const c of this.cups) {
        if (c.down || c.hitBy >= 0) continue;
        const cc = this.cupHome(c, t).add(new V3(0, c.h / 2, 0));
        const a0 = cc.clone().sub(p0).dot(r.d), a1 = cc.clone().sub(p1).dot(r.d);
        if (!(a0 >= 0 && a1 < 0) && Math.abs(a1) > 0.03) continue;
        const perp = cc.clone().sub(p1).addScaledVector(r.d, -a1).length();
        if (perp > rad * 0.95) continue;   // the ring's wind blows through its middle
        // knocked: the cup is now a light paper cup in the ring's wind
        const b = c.t.body; b.setBodyType(0, true); b.wakeUp();
        const kv = r.d.clone().applyQuaternion(this.rootQ).multiplyScalar(v * 0.9).add(new V3(0, 0.4, 0));
        b.setLinvel({ x: kv.x, y: kv.y, z: kv.z }, true); b.setAngvel({ x: -kv.z * 8, y: 0, z: kv.x * 8 }, true);
        c.hitBy = r.n; c.ringT = t;
      }
    }
  }
  _show() {
    this.drum.quaternion.copy(qOf(this.yaw, this.pitch));
    this.knob.position.set(0, 0, KNOB.z + this.pullQ);
    for (const r of this.rings) {
      if (!r.on) { r.m.visible = false; continue; }
      const p = this.ringPos(r), rad = R0 + GROW * r.t, v = r.v0 / (1 + K * r.t);
      r.m.position.copy(p); r.m.quaternion.setFromUnitVectors(new V3(0, 0, 1), r.d);
      if (r.wild) r.m.quaternion.multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), 0.25 * Math.sin(r.t * 9)));
      r.m.scale.set(rad, rad, rad * 0.8);
      r.m.material.opacity = clamp(0.25 + 0.5 * v / 3, 0.15, 0.7);
    }
  }
  idleTick() { this._show(); }
  busy() { return false; }
  aimTargets() { return []; }
  finish() { this.grips = [null, null]; this.pull = null; super.finish(); }

  // ------------------------------------------------------------------ a scripted player
  // One hand takes a handle and swings the drum onto the target (practised players allow for the rise and lead the
  // sliding shelf), checking the drum and correcting once; the other hand draws the knob back the right amount and lets
  // go (kids punch the membrane instead). Practised players open with the gold stack; others take it with the last ring.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const aimS = 'left', fireS = 'right', ah = d.hand(aimS), fh = d.hand(fireS);
    const toHand = (h, local) => this.kit.toWorld(local).sub(h.holdOffset.clone().applyQuaternion(h.quat));
    await d.move(aimS, toHand(ah, this.handleAt(0)), 0.5);
    await d.set(aimS, 'grip', 1); await d.wait(aimS, 0.1);
    while (alive() && this.fired < RINGS) {
      const up = this.cups.filter(c => !c.down && c.hitBy < 0);
      if (!up.length) { await d.wait(fireS, 0.2); continue; }
      const gold = up.filter(c => c.gold), plain = up.filter(c => !c.gold).sort((a, b) => b.pts - a.pts);
      const goGold = gold.length && (skill >= 0.8 ? this.fired === 0 || !plain.length : this.fired === RINGS - 1 || !plain.length);
      const tg = goGold ? gold.reduce((s, c) => s.add(this.cupHome(c)), new V3()).multiplyScalar(1 / gold.length).add(new V3(0, 0.05, 0)) : this.cupHome(plain[0]).add(new V3(0, plain[0].h / 2, 0));
      const moving = goGold ? gold[0].slide : plain[0]?.slide, tgT = this.game.phys.time;
      await d.wait(fireS, P.think * (0.7 + 0.6 * rnd()));
      // ring speed: pull for a ring that still flies at 1.6 m/s at the target (kids punch)
      const dist = tg.distanceTo(PIV), v0 = clamp(1.6 * Math.exp(K * dist / 4.5) + 0.4, 2.2, 4.8);
      const tFly = (Math.exp(K * (dist - 0.22) / v0) - 1) / K, tRel = this.game.phys.time + 2.0;   // they let it go on a count
      let aim = tg.clone();
      if (moving) aim.x += this.slideX(tRel + tFly) - this.slideX(tgT);   // lead the shelf
      aim.y -= 0.5 * RISE * tFly * tFly * P.rise;
      const want = angB(aim.clone().sub(PIV).negate());   // the back of the drum points away from the target
      const yaw = -want.y + g() * P.aim, pitch = -want.p + g() * P.aim * 0.8;
      // swing the drum: put the handle where it sits at that aim, then check and correct once
      for (let k = 0; k < 2 && alive(); k++) {
        const ey = yaw - this.yaw, ep = pitch - this.pitch;
        const hp = this.kit.toLocal(ah.holdPoint()).sub(PIV), a = angB(hp);
        const r = hp.length(), ny = a.y - ey, np = a.p - ep;
        const to = new V3(Math.sin(ny) * Math.cos(np) * r, Math.sin(np) * r, Math.cos(ny) * Math.cos(np) * r).add(PIV);
        await d.move(aimS, this.kit.toWorld(to).sub(ah.holdOffset.clone().applyQuaternion(ah.quat)), 0.35);
      }
      if (!alive()) break;
      while (alive() && this.cool > 0) await d.wait(fireS, 0.05);
      if (skill < 0.4) {
        // a punch: from 25 cm behind the membrane, straight in along the drum
        const dd = dirOf(this.yaw, this.pitch), M = this.membrane(), vp = Math.max(1.0, P.punch + P.punchSd * g());
        const S = M.clone().addScaledVector(dd, -0.25), E = M.clone().addScaledVector(dd, 0.06);
        await d.move(fireS, toHand(fh, S), 0.35);
        while (alive() && this.game.phys.time < tRel - 0.1) await d.wait(fireS, 1 / 72);
        await d.custom(fireS, (h, t) => { const p = S.clone().addScaledVector(dd, Math.min(0.31, vp * t)); h.pos.copy(toHand(h, p)); h.aimPos.copy(h.pos); return vp * t >= 0.31; });
        await d.move(fireS, toHand(fh, S), 0.3);
      } else {
        const dd = dirOf(this.yaw, this.pitch), kn = KNOB.clone().applyQuaternion(qOf(this.yaw, this.pitch)).add(PIV);
        const q = clamp(0.02 + (v0 - 1.2) / (5 - 1.2) * (PULL - 0.02) + P.pullSd * g(), 0.025, PULL);
        await d.move(fireS, toHand(fh, kn), 0.35);
        await d.set(fireS, 'grip', 1); await d.wait(fireS, 0.06);
        await d.move(fireS, toHand(fh, kn.clone().addScaledVector(dd, -q)), 0.35);
        while (alive() && this.game.phys.time < tRel) await d.wait(fireS, 1 / 72);
        await d.set(fireS, 'grip', 0); await d.wait(fireS, 0.1);
        await d.move(fireS, this.kit.toWorld([0.3, 1.0, STAND]), 0.25);
      }
      // watch the ring reach the shelf (and the cups fall) before the next one
      for (let k = 0; k < 30 && alive() && (this.rings.some(r => r.on && r.t < tFly + 0.2) || this.cups.some(c => c.hitBy >= 0 && !c.down && this.game.phys.time - c.ringT < 1.2)); k++) await d.wait(fireS, 0.1);
    }
    await d.set(aimS, 'grip', 0);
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

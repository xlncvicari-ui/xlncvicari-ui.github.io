// ROBOT REPAIR: a chrome Art Deco robot has gone quiet. Its chest is a panel of coloured sockets, and five plugs on
// coloured cords dangle from the brass rail above it. Reach up, take a plug (grip or trigger; the clock starts with the
// first one), carry it to the socket of its own colour and push it straight in: CLICK. A plug pushed into the wrong
// colour sparks and drops back. Plug all five before the 40 s run out and the robot wakes up.
// Real-life trick (any plug, from a lamp to a guitar lead): line it up first, then push straight in along the socket's
// own line. Coming in at an angle, or stabbing at it, just skates round the rim. Keyed plugs only go in turned the
// right way, so turn your wrist to match the slot before you push.
// Here: the plug's tip has to arrive within 2.5 cm of the socket's centre while pointing within 35 degrees of straight
// in (Keyed Plugs: and turned within 20 degrees of the slot). The cords are drawn as a hanging curve that tightens as
// you pull a plug away.
// Points: 5 for each plug in its own socket; all five in, and the robot pays up to 64 more for speed (all of it at the
// layout's par time, falling away to none at 18 s). A wrong plug pays nothing and costs time.
// ACE: the robot repaired with no wrong plug, under par (Chest Panel 7.4 s, Head and Arms 8.1 s, Keyed Plugs 7.5 s).
// Layouts: CHEST PANEL (five sockets in an arch on the chest), HEAD AND ARMS (two in the head, one in each forearm, one
// in the belly), KEYED PLUGS (each socket has a slot at its own angle: turn the plug to match).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.3, ROUND = 40, PER = 5, BONUS = 64, SLOW = 18;
const CAP = 0.025, CONE = Math.cos(35 * Math.PI / 180), KEY = 20 * Math.PI / 180, TIP = 0.05, SEGS = 12;
const COL = ['red', 'blue', 'yellow', 'green', 'purple'];
const S_ = (x, y, z, c, key = null) => ({ x, y, z, c, key });
const LAYOUTS = [
  { name: 'Chest Panel', par: 7.4, rail: { y: 1.62, z: -0.1 }, len: 0.42,
    sockets: [S_(-0.19, 1.1, -0.22, 'red'), S_(-0.1, 0.96, -0.22, 'blue'), S_(0, 1.2, -0.22, 'yellow'), S_(0.1, 0.96, -0.22, 'green'), S_(0.19, 1.1, -0.22, 'purple')],
    plugs: ['green', 'red', 'purple', 'blue', 'yellow'] },
  { name: 'Head and Arms', par: 8.1, rail: { y: 1.78, z: -0.06 }, len: 0.46, arms: true,
    sockets: [S_(-0.07, 1.5, -0.17, 'blue'), S_(0.07, 1.5, -0.17, 'purple'), S_(-0.36, 1.0, -0.14, 'yellow'), S_(0.36, 1.0, -0.14, 'red'), S_(0, 0.86, -0.22, 'green')],
    plugs: ['red', 'yellow', 'green', 'purple', 'blue'] },
  { name: 'Keyed Plugs', par: 7.5, rail: { y: 1.62, z: -0.1 }, len: 0.42, keyed: true,
    sockets: [S_(-0.2, 1.08, -0.22, 'purple', 0), S_(-0.1, 1.22, -0.22, 'green', 45), S_(0, 0.98, -0.22, 'red', 90), S_(0.1, 1.22, -0.22, 'yellow', -45), S_(0.2, 1.08, -0.22, 'blue', 30)],
    plugs: ['blue', 'yellow', 'red', 'purple', 'green'] },
];
// scripted players by skill: thinking time per plug (s), hand speed (m/s), how far off the socket's centre their push
// lands (m), wrist turn error on a keyed socket (rad), how often a plug goes to the wrong colour
const BOT = { think: [2.6, 0.6, 0.5], speed: [0.4, 0.8, 1.1], aim: [0.03, 0.02, 0.009], roll: [0.4, 0.16, 0.17], mix: [0.1, 0.03, 0.035] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const FWD = new V3(0, 0, -1), UP = new V3(0, 1, 0), N = new V3(0, 0, 1);

export default class RobotRepair extends Booth {
  static info = {
    id: 'cables', name: 'Robot Repair', icon: 'robot',
    how: 'Take a plug and push it straight into the socket of its colour. All five, quick!', ace: 'Repaired with no wrong plug, under par',
    items: 5, shell: { w: 2.4, d: 2.0, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]);
    this.cols = { red: p.red, blue: p.blue, yellow: p.yellow, green: p.green, purple: p.purple };
    // the robot: a stepped chrome torso, a round head with a fin, arms, on a plinth
    k.box(0.7, 0.5, 0.5, [0, 0.25, -0.5], p.trim, { collide: true });
    k.box(0.5, 0.55, 0.3, [0, 0.78, -0.4], p.metal, {});
    k.box(0.56, 0.36, 0.34, [0, 1.13, -0.4], p.metal, {});
    k.box(0.46, 0.3, 0.02, [0, 1.07, -0.235], p.dark, { ground: false });
    k.box(0.36, 0.08, 0.3, [0, 1.35, -0.4], p.gold, {});
    k.cyl(0.13, 0.13, 0.2, [0, 1.5, -0.32], p.metal, { rot: [Math.PI / 2, 0, 0], seg: 20 });
    k.box(0.02, 0.16, 0.18, [0, 1.65, -0.34], p.gold, {});
    k.box(0.26, 0.2, 0.02, [0, 1.5, -0.215], p.dark, { ground: false });
    for (const s of [-1, 1]) {
      k.sphere(0.07, [s * 0.33, 1.25, -0.4], p.gold, {});
      if (L.arms) { k.cyl(0.04, 0.045, 0.3, [s * 0.36, 1.1, -0.3], p.metal, { rot: [0.5, 0, 0], seg: 10 }); k.box(0.1, 0.12, 0.16, [s * 0.36, 1.0, -0.22], p.metal, {}); }
      else k.cyl(0.04, 0.045, 0.42, [s * 0.36, 1.02, -0.4], p.metal, { seg: 10 });
    }
    this.eyeMat = new THREE.MeshBasicMaterial({ color: p.dark });
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), this.eyeMat); e.position.set(s * 0.05, L.arms ? 1.58 : 1.5, -0.2); this.root.add(e); }
    // the rail the cords hang from, on two deco posts
    k.box(0.8, 0.04, 0.04, [0, L.rail.y, L.rail.z], p.gold, {});
    for (const s of [-1, 1]) k.cyl(0.02, 0.025, L.rail.y, [s * 0.42, L.rail.y / 2, L.rail.z], p.trim, { seg: 8 });
    deco(k, p, 0, 0.1, -1.4, 1.6, 1.3);
    this.buildShop();
    // sockets: a coloured ring, a dark hole, a key slot on Keyed Plugs
    this.sockets = L.sockets.map(s => {
      const c = this.cols[s.c];
      k.cyl(0.032, 0.032, 0.02, [s.x, s.y, s.z + 0.01], c, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false });
      k.cyl(0.018, 0.018, 0.022, [s.x, s.y, s.z + 0.012], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 12, ground: false });
      if (s.key != null) { const a = s.key * Math.PI / 180; k.box(0.008, 0.05, 0.024, [s.x, s.y, s.z + 0.013], p.cream, { rot: [0, 0, a], ground: false }); }
      return { ...s, p: new V3(s.x, s.y, s.z + 0.02), key: s.key == null ? null : s.key * Math.PI / 180, plug: null };
    });
    // plugs and cords
    const mat = this.game.material(0, 'vertex');
    this.plugs = L.plugs.map((c, i) => {
      const parts = [
        { geom: new THREE.CylinderGeometry(0.02, 0.022, 0.06, 12), color: this.cols[c], rot: [Math.PI / 2, 0, 0], pos: [0, 0, 0.0] },
        { geom: new THREE.CylinderGeometry(0.012, 0.012, 0.03, 10), color: p.gold, rot: [Math.PI / 2, 0, 0], pos: [0, 0, -0.04] },
        { geom: new THREE.BoxGeometry(0.004, 0.022, 0.02), color: p.cream, pos: [0, 0, -0.045] },
        { geom: new THREE.BoxGeometry(0.03, 0.006, 0.02), color: p.white, pos: [0, 0.022, 0.01] },
      ];
      const m = new THREE.Mesh(merged(parts), mat); this.root.add(m);
      const x = -0.28 + i * 0.14;
      return { c, i, m, root: new V3(x, L.rail.y - 0.02, L.rail.z), hand: null, in: null, back: 0, pos: new V3(), q: new Q() };
    });
    this.cord = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 6), new THREE.MeshLambertMaterial({ color: 0xffffff }), this.plugs.length * SEGS);
    this.cord.frustumCulled = false; this.root.add(this.cord);
    this.plugs.forEach((pl, i) => { for (let j = 0; j < SEGS; j++) this.cord.setColorAt(i * SEGS + j, new THREE.Color(this.cols[pl.c]).multiplyScalar(0.8)); });
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.02, 0.01), this.barMat); this.bar.position.set(0, 0.62, -0.24); this.root.add(this.bar);
    this.grips = [null, null];
    this.t = 0;
    this._rest(true); this._draw();
  }

  // ---- the repair shop: the canyon close behind, the deco gate, the robot's trim (rivets, ear bolts, a grille, a gold
  // frame round the panel, chevrons on the plinth), gold finials on the rail posts, a parts rack and a workbench
  buildShop() {
    const k = this.kit, p = this.pal, L = this.L;
    canyon(k, p, { w: 2.4, z: -1.62, h: 2.0, seed: 5, pillars: false });
    gate(k, p, { w: 2.4, z: -1.05 });
    // the robot
    k.box(0.72, 0.03, 0.52, [0, 0.5, -0.5], p.gold, {});
    k.box(0.74, 0.08, 0.54, [0, 0.12, -0.5], p.trim, {});
    chevrons(k, p, -0.3, 0.3, 0.3, -0.245, 0.09);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.box(0.005, 0.02, 0.2, [s * 0.253, 0.66 + i * 0.07, -0.4], p.dark, { ground: false });
    const fy = 1.07, fz = -0.229;
    for (const s of [-1, 1]) { k.box(0.5, 0.014, 0.012, [0, fy + s * 0.157, fz], p.gold, { ground: false }); k.box(0.014, 0.33, 0.012, [s * 0.237, fy, fz], p.gold, { ground: false }); }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.sphere(0.008, [s * 0.265, 0.98 + i * 0.09, -0.228], p.gold, { seg: 6, ground: false });
    k.box(0.58, 0.02, 0.36, [0, 1.31, -0.4], p.gold, {});
    for (const s of [-1, 1]) {
      k.cyl(0.04, 0.04, 0.04, [s * 0.15, 1.5, -0.32], p.gold, { rot: [0, 0, Math.PI / 2], seg: 14 });
      k.cyl(0.022, 0.022, 0.046, [s * 0.15, 1.5, -0.32], p.accent, { rot: [0, 0, Math.PI / 2], seg: 12, glow: true });
      k.cyl(0.075, 0.068, 0.035, [s * 0.33, 1.325, -0.4], p.trim, { seg: 14 });
    }
    for (let i = 0; i < 3; i++) k.box(0.16, 0.008, 0.006, [0, 1.425 + i * 0.016, -0.202], p.gold, { ground: false });
    k.cyl(0.006, 0.006, 0.12, [0.08, 1.68, -0.34], p.metal, { seg: 5 });
    k.sphere(0.018, [0.08, 1.75, -0.34], p.accent, { glow: true, seg: 8 });
    for (const s of [-1, 1]) { k.sphere(0.028, [s * 0.42, L.rail.y + 0.03, L.rail.z], p.gold, { seg: 10 }); k.cyl(0.035, 0.04, 0.05, [s * 0.42, 0.125, L.rail.z], p.gold, { seg: 10 }); }
    // the parts rack (left): coils of spare cable in the five colours, a crate of plugs
    const rx = -0.88, rz = -0.75;
    k.box(0.05, 1.2, 0.05, [rx - 0.18, 0.7, rz], p.trim, {}); k.box(0.05, 1.2, 0.05, [rx + 0.18, 0.7, rz], p.trim, {});
    for (const y of [0.55, 0.95]) k.box(0.42, 0.025, 0.25, [rx, y, rz], p.wood, {});
    COL.forEach((c, i) => k.torus(0.055, 0.016, [rx - 0.12 + (i % 3) * 0.12, (i < 3 ? 0.95 : 0.55) + 0.07, rz], this.cols[c], { seg: 16, tseg: 6 }));
    k.box(0.3, 0.14, 0.2, [rx, 0.17, rz], p.wood, {});
    for (const s of [-1, 1]) k.box(0.31, 0.015, 0.205, [rx, 0.17 + s * 0.05, rz], p.gold, {});
    // the workbench (right): a vice, a wrench, a spare robot hand and a soft work lamp
    const bx = 0.88, bz = -0.75;
    k.box(0.45, 0.04, 0.32, [bx, 0.78, bz], p.wood, {});
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(0.035, 0.66, 0.035, [bx + s * 0.19, 0.43, bz + t * 0.13], p.trim, {});
    k.box(0.4, 0.02, 0.27, [bx, 0.3, bz], p.trim, {});
    k.box(0.08, 0.06, 0.06, [bx - 0.12, 0.83, bz + 0.08], p.metal, {});
    k.box(0.16, 0.012, 0.025, [bx + 0.04, 0.806, bz + 0.07], p.metal, { rot: [0, 0.4, 0] });
    k.torus(0.016, 0.006, [bx + 0.12, 0.81, bz + 0.04], p.metal, { rot: [Math.PI / 2, 0, 0], seg: 10, tseg: 4 });
    k.box(0.1, 0.04, 0.08, [bx + 0.06, 0.82, bz - 0.06], p.metal, {});
    for (let i = 0; i < 3; i++) k.box(0.016, 0.02, 0.05, [bx + 0.03 + i * 0.025, 0.83, bz - 0.12], p.metal, {});
    k.cyl(0.008, 0.008, 0.4, [bx + 0.17, 0.98, bz - 0.1], p.gold, { seg: 5 });
    k.cone(0.05, 0.06, [bx + 0.12, 1.16, bz - 0.1], p.trim, { rot: [0, 0, 0.6], seg: 12 });
    k.sphere(0.018, [bx + 0.105, 1.14, bz - 0.1], p.bulb, { glow: true, seg: 8 });
  }

  // invisible grab points where the plugs hang (walking up and taking one starts a turn)
  makeItem(i) {
    const t = this.kit.thing(new THREE.SphereGeometry(0.01, 4, 3), 0xffffff, [0, 1.2, 0], { type: 'ball', r: 0.01 }, { mass: 0.05 });
    t.mesh.visible = false;
    return this.item(t, { kind: 'plug', tool: true, radius: 0.04 });
  }
  _buildTray() { return new THREE.Group(); }
  slotPos(i) { const pl = this.plugs[i]; return this.kit.toWorld(pl ? this.hangAt(pl) : [0, 1.2, 0]); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.right = 0; this.wrong = 0; this.grips = [null, null];
    for (const s of this.sockets) s.plug = null;
    for (const pl of this.plugs) { pl.hand = null; pl.in = null; pl.back = 0; }
    this.eyeMat.color.set(this.pal.dark); this.bar.scale.x = 1; this.detail = '';
    this._rest(true); this._draw();
  }
  hangAt(pl, t = this.t) { return pl.root.clone().add(new V3(0.012 * Math.sin(t * 1.3 + pl.i * 1.7), -this.L.len, 0.008 * Math.sin(t * 0.9 + pl.i))); }
  _rest(now) { for (const pl of this.plugs) if (!pl.hand && !pl.in && (now || pl.back <= 0)) { pl.pos.copy(this.hangAt(pl)); pl.q.setFromUnitVectors(FWD, new V3(0, -1, 0)); } }

  // ------------------------------------------------------------------ hands: take a plug, carry it, push it in
  _hands() {
    for (const h of this.game.input.hands) {
      const g = this.grips[h.index];
      if (g) { if (!h.connected || h.up(g.btn) || this.state !== 'play') this._letGo(h); continue; }
      if (this.state !== 'play' || !h.connected || h.held || this.ended) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || (btn === 'trigger' && this.game.ui?.wants?.(h))) continue;
      const hp = this.kit.toLocal(h.holdPoint());
      let best = null, bd = 0.08;
      for (const pl of this.plugs) if (!pl.hand && !pl.in) { const d = hp.distanceTo(pl.pos); if (d < bd) { bd = d; best = pl; } }
      if (!best) continue;
      best.hand = h; this.grips[h.index] = { btn, pl: best };
      h.pulse(0.3, 25); this.game.audio?.play('pick', { pos: h.holdPoint() });
      if (this.t0 < 0) { this.t0 = this.turnTime; this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.2, -0.3]) }); }
    }
  }
  _letGo(h) {
    const g = this.grips[h.index]; this.grips[h.index] = null;
    if (g?.pl && g.pl.hand === h) { g.pl.hand = null; g.pl.back = 0.5; }
  }

  tick(dt) {
    this.t += dt;
    if (this.state === 'play' && this.t0 >= 0 && !this.ended) {
      const rt = this.turnTime - this.t0;
      this.bar.scale.x = Math.max(0.001, 1 - rt / ROUND);
      if (rt >= ROUND) this._end();
    }
    const qR = this.rootQ.clone().invert();
    for (const pl of this.plugs) {
      if (pl.hand) {
        const h = pl.hand;
        pl.pos.copy(this.kit.toLocal(h.holdPoint())); pl.q.copy(qR).multiply(h.quat);
        if (!this.ended) this._tryIn(pl);
      } else if (!pl.in && pl.back > 0) {   // let go: it swings back to hang from its cord
        pl.back -= dt;
        const k = Math.min(1, dt * 7);
        pl.pos.lerp(this.hangAt(pl), k); pl.q.slerp(new Q().setFromUnitVectors(FWD, new V3(0, -1, 0)), k);
      }
    }
    this._rest(false); this._draw();
  }
  idleTick(dt) { this.t += dt; this._rest(false); this._draw(); }

  _tryIn(pl) {
    const fwd = FWD.clone().applyQuaternion(pl.q), tip = pl.pos.clone().addScaledVector(fwd, TIP);
    for (const s of this.sockets) {
      if (s.plug || tip.distanceTo(s.p) > CAP || -fwd.dot(N) < CONE) continue;
      if (s.key != null) {   // the plug's flat (its up) must line up with the slot (either way round)
        const up = UP.clone().applyQuaternion(pl.q), a = Math.atan2(-up.x, up.y);
        const d = Math.abs(((a - s.key) % Math.PI + Math.PI * 1.5) % Math.PI - Math.PI / 2);
        if (d > KEY) continue;
      }
      const h = pl.hand, at = this.kit.toWorld(s.p);
      this._letGo(h);
      if (s.c !== pl.c) {
        this.wrong++;
        pl.back = 0.6;
        this.game.audio?.play('buzzer', { pos: at, strength: 0.4 }); this.game.fx?.burst?.('sparkle', at, this.pal.yellow, 0.5);
        this.game.fx?.say?.('Wrong colour!', at);
        h.pulse(0.9, 90);
        this.log.push({ ev: 'wrong', t: this.turnTime });
        return;
      }
      s.plug = pl; pl.in = s; pl.back = 0;
      pl.pos.copy(s.p).addScaledVector(N, TIP - 0.035);
      pl.q.setFromUnitVectors(FWD, N.clone().negate());
      if (s.key != null) pl.q.premultiply(new Q().setFromAxisAngle(N, s.key));
      this.right++;
      this.award(PER, 'click!', at);
      this.game.audio?.play('tick', { pos: at, strength: 0.8 });
      this.game.fx?.burst?.('sparkle', at, this.cols[s.c], 0.45);
      h.pulse(0.7, 50);
      this.log.push({ ev: 'plug', t: this.turnTime });
      this.detail = `${this.right} of ${this.sockets.length} plugged${this.wrong ? `, ${this.wrong} wrong` : ''}`;
      if (this.right === this.sockets.length) this._end();
      return;
    }
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    for (const h of this.game.input.hands) if (this.grips[h.index]) this._letGo(h);
    const at = this.kit.toWorld([0, 1.75, -0.3]), rt = this.turnTime - this.t0;
    if (this.right === this.sockets.length) {
      this.eyeMat.color.set(this.pal.bulb);
      this.game.audio?.play('cheer', { pos: at });
      this.game.fx?.burst?.('sparkle', this.kit.toWorld([0, 1.55, -0.2]), this.pal.accent, 1.2);
      if (!this.wrong && rt <= this.L.par) { this.makeAce(at); this.detail = `Repaired in ${rt.toFixed(1)} s, no wrong plugs!`; }
      else {
        const b = Math.round(BONUS * clamp((SLOW - rt) / (SLOW - this.L.par), 0, 1) ** 2);
        if (b > 0) this.award(b, 'it works!', at);
        this.detail = `Repaired in ${rt.toFixed(1)} s${this.wrong ? `, ${this.wrong} wrong` : ''}`;
      }
    } else this.game.audio?.play('buzzer', { pos: at });
    this.later(1.2, () => this.clear());
  }

  // the plugs and their cords: a hanging curve from the rail that pulls tight as the plug goes further
  _draw() {
    const m = new THREE.Matrix4(), q = new Q(), sc = new V3(), a = new V3(), b = new V3(), c = new V3(), pt = [];
    this.plugs.forEach((pl, i) => {
      pl.m.position.copy(pl.pos); pl.m.quaternion.copy(pl.q);
      const end = pl.pos.clone().addScaledVector(FWD.clone().applyQuaternion(pl.q), -0.035);
      const span = end.distanceTo(pl.root), sag = Math.max(0.02, (this.L.len * 1.25 - span) * 0.6);
      c.copy(pl.root).add(end).multiplyScalar(0.5).add(new V3(0, -sag, 0));
      pt.length = 0;
      for (let j = 0; j <= SEGS; j++) { const t = j / SEGS; pt.push(new V3().copy(pl.root).multiplyScalar((1 - t) ** 2).addScaledVector(c, 2 * t * (1 - t)).addScaledVector(end, t * t)); }
      for (let j = 0; j < SEGS; j++) {
        a.copy(pt[j]); b.copy(pt[j + 1]);
        const d = b.clone().sub(a), len = d.length();
        q.setFromUnitVectors(UP, len > 1e-6 ? d.multiplyScalar(1 / len) : UP);
        sc.set(1, len, 1);
        m.compose(a.add(b).multiplyScalar(0.5), q, sc);
        this.cord.setMatrixAt(i * SEGS + j, m);
      }
    });
    this.cord.instanceMatrix.needsUpdate = true;
  }
  busy() { return false; }
  aimTargets() { return []; }
  finish() { for (const h of this.game.input.hands) if (this.grips[h.index]) this._letGo(h); super.finish(); }

  // ------------------------------------------------------------------ a scripted player
  // Reaches for the nearest hanging plug, carries it to a hand's width in front of its socket, turns the wrist to the
  // slot on Keyed Plugs, and pushes straight in. A push that misses (too far off centre) is backed out and tried again,
  // a little more carefully. Kids now and then go for the wrong colour.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', h = d.hand(side), g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const day = 0.55 + 0.85 * rnd(); P.think *= day; P.speed /= day;   // some turns quicker than others
    const handFor = (tipL, q) => this.kit.toWorld(tipL.clone().addScaledVector(FWD.clone().applyQuaternion(q), -TIP)).sub(h.holdOffset.clone().applyQuaternion(this.rootQ.clone().multiply(q)));
    const go = async (to, q) => { const dist = to.distanceTo(h.pos); await d.move(side, to, Math.max(0.15, dist / P.speed), q ? this.rootQ.clone().multiply(q) : null); };
    while (alive()) {
      const free = this.plugs.filter(pl => !pl.in && !pl.hand);
      if (!free.length) break;
      const hl = this.kit.toLocal(h.pos), pl = free.sort((a, b) => a.pos.distanceTo(hl) - b.pos.distanceTo(hl))[0];
      await d.wait(side, P.think * (0.7 + 0.6 * rnd()));
      if (!alive()) break;
      // reach the plug where it hangs and take it
      const at = this.kit.toWorld(this.hangAt(pl, this.t + 0.3)).sub(h.holdOffset.clone().applyQuaternion(h.quat));
      await go(at);
      await d.set(side, 'grip', 1); await d.wait(side, 0.06);
      if (pl.hand !== h) { await d.set(side, 'grip', 0); continue; }
      const goodS = this.sockets.find(s => s.c === pl.c && !s.plug);
      const s = rnd() < P.mix ? (this.sockets.find(x => x !== goodS && !x.plug) || goodS) : goodS;
      let tries = 0, aim = P.aim;
      while (alive() && pl.hand === h && tries < 6) {
        const qIn = new Q().setFromUnitVectors(FWD, N.clone().negate());
        if (s.key != null) qIn.premultiply(new Q().setFromAxisAngle(N, s.key + P.roll * g() * (tries ? 0.6 : 1)));
        const err = new V3(aim * g(), aim * g(), 0);
        await go(handFor(s.p.clone().add(err).addScaledVector(N, 0.1), qIn), qIn);
        await d.move(side, handFor(s.p.clone().add(err).addScaledVector(N, -0.012), qIn), 0.25);
        if (pl.hand !== h) break;
        await d.move(side, handFor(s.p.clone().add(err).addScaledVector(N, 0.1), qIn), 0.2);
        tries++; aim *= 0.75;
      }
      await d.set(side, 'grip', 0);
      await d.wait(side, 0.1);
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

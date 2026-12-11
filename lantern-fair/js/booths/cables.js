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

// An Art Deco backdrop: a stepped panel with a gold sunburst on top
function deco(k, p, x, y, z, w, h) {
  k.box(w, h, 0.06, [x, y + h / 2, z], p.trim, {});
  k.box(w - 0.1, h - 0.1, 0.02, [x, y + h / 2, z + 0.035], p.wall, { ground: false });
  k.box(w * 0.72, 0.14, 0.06, [x, y + h + 0.07, z], p.trim, {});
  k.box(w * 0.46, 0.14, 0.06, [x, y + h + 0.21, z], p.trim, {});
  const cy = y + h + 0.28;
  for (let i = 0; i < 11; i++) { const a = Math.PI * (0.06 + 0.88 * i / 10); k.box(0.022, 0.3, 0.015, [x + Math.cos(a) * 0.24, cy + Math.sin(a) * 0.24, z + 0.04], p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
  k.cyl(0.1, 0.1, 0.03, [x, cy, z + 0.05], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, ground: false });
}

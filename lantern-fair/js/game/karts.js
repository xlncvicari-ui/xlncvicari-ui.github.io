// Go-karts on Mars (2026-12-10, the owner: "a go-kart game on one planet where you can take the go-karts out and drive
// them around between rounds, on the roads and streets that are made for them. Only on that one specific world.").
//
// THE ROADS (kartroads.js has the layout): the Red Canyon Ring round the outskirts, Rocket Row (an inner street past the
// chrome rocket), Canyon Drive (an outer street toward the mesas) and the pit lane to the Kart Club, a Deco pavilion on
// the plaza's west side. Dark plum tarmac, cream edge lines, gold dashes and chevrons, red-and-cream kerbs, sand verges,
// low cream rails with a teal band, fluted lamp posts, a gold start arch with a sunburst. Flat everywhere.
//
// DRIVING: walk into the Kart Club and grab a kart's steering wheel (grip, or point at the kart and pull the trigger).
// Behind a short fade you're in the seat. Right trigger: go. Left trigger: brake, then reverse. Steer by holding the
// wheel with both hands (grips) and turning it like a real one; with a hand off the wheel, the left stick steers.
// B or Y gets you out (main.js calls driving.exit()). Not during a round.
//
// COMFORT (the owner and his family get motion sick easily; ../surge-league/v5/js/comfort.js has the research):
//  - The kart is a REST FRAME: a cowl and dashboard in front, side pods and armrails at your hips, all moving with you.
//  - Your view is never pitched or rolled; only the kart's heading turns it, and that turn rate is capped at 26 deg/s
//    and eased in and out (yaw acceleration capped), so turns build and settle smoothly.
//  - Speed eases in over about 1.5 s (jerk limited); top speed 9 m/s (32 km/h); the pit lane is limited to 4.5 m/s.
//  - Comfort edges (rig.extraEdges) darken the edges of your view with speed and turning.
//  - Kerbs and rails stop you softly: only the part of your motion INTO the rail is taken away, at no more than 8 m/s2,
//    so you slide along; nothing ever bounces you back or jolts the view. Other karts are the same.
//  - "Comfort turns" (a per-player setting on the Kart Club sign): the view turns in 12-degree steps behind a quick blink
//    instead of smoothly. Same idea as snap turning.
//
// TIME TRIAL: cross the gold arch to start a lap (any of the three routes counts: laps are measured round the fair).
// The lap time is on the dash; your best lap is in player.stats.kart, with a ghost kart of it next time. A new best pays
// 5 tickets. LIFE: three bot karts in Deco colours lap slowly in the right-hand lane; they stop for you, never ram you,
// and pass a parked player on the left.
//
// main.js calls update(dt, head) every frame after physics. Headless (the Node tests): logic only, no meshes.
import { THREE, V3, Q, HEADLESS, clamp, rng, FONT, rrect } from '../core/util.js';
import { Kit, paint } from '../core/kit.js';
import { Panel } from '../core/ui.js';
import { mergeGeometries } from '../../lib/addons/BufferGeometryUtils.js';
import { layout, query, roadAt, insideOther, ROAD, START_A, GARAGE, PATH } from './kartroads.js';

export const KART_PAINTS = [
  { id: 'kart-canyon', name: 'Canyon Red', body: 0xd2442e, trim: 0xe8b84a },
  { id: 'kart-teal', name: 'Deco Teal', body: 0x2a9a94, trim: 0xf3e2c0 },
  { id: 'kart-ivory', name: 'Ivory Liner', body: 0xf3e2c0, trim: 0x1f6f6a },
  { id: 'kart-midnight', name: 'Midnight Chrome', body: 0x2a2230, trim: 0xd8dcdf },
  { id: 'kart-sunburst', name: 'Sunburst Gold', body: 0xe8b84a, trim: 0x2a2230 },
];
const PAINT = id => KART_PAINTS.find(p => p.id === id) || KART_PAINTS[0];

export const KART = {
  VMAX: 9, VREV: 2.5, PIT_V: 4.5, SAND_V: 3.2,   // m/s
  ACC: 2.2, BRAKE: 3.5, REV_ACC: 1.0, COAST: 0.7, SAND_DEC: 2.5,   // m/s2
  JERK: 1.5, JERK_DOWN: 4,                       // m/s3: speeding up eases in over ~1.5 s; easing off is quicker
  KMAX: 1 / 5.5,                                 // tightest turn at walking pace: 5.5 m radius
  WMAX: 0.45, WACC: 1.0,                         // view turn rate cap (rad/s, 26 deg/s) and how fast it can change
  DEC: 8,                                        // the soft stop at rails and karts (m/s2)
  R: 0.68, AX: 0.45,                             // a kart is two circles (radius R, AX ahead and behind its middle)
  SNAP: 12 * Math.PI / 180,                      // comfort turns: one step
  LOCK: Math.PI / 2,                             // the steering wheel turns a quarter turn each way
  BOT_V: [5.2, 4.6, 5.8],                        // the bots' cruising speeds
};
const EYE = [0, 1.1, 0.14], WHEEL_AT = [0, 0.76, -0.3], WHEEL_R = 0.17, TILT = 0.6;   // kart-local (forward is -z)
const TAU = Math.PI * 2, UP = new V3(0, 1, 0);
const wrapPi = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const fmt = t => { if (!(t > 0)) return '--:--'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`; };

export default function build(fair) { return new Karts(fair); }

export class Karts {
  constructor(fair) {
    this.fair = fair; this.game = fair.game; this.L = layout();
    // a kart session left over from a world that was rebuilt under it: let go of the rig
    if (this.game.driving?.karts && this.game.driving.karts !== this) this.game.driving.release?.();
    this.q = {}; this.t = 0; this.drv = null; this.r = rng(77);
    this.karts = GARAGE.bays.map((z, i) => this._kart(KART_PAINTS[i], { x: GARAGE.kartX, z, h: GARAGE.yaw }, { wheel: true }));
    const R = this.L.routes, picks = [R.ring, R.rocket, R.canyon];
    this.bots = [1, 4, 3].map((pi, i) => {
      const b = this._kart(KART_PAINTS[pi], { x: 0, z: 0, h: 0 }, { driver: true });
      Object.assign(b, { bot: true, route: picks[i % 3], s: picks[i % 3].len * i / 3, v: 0, cruise: KART.BOT_V[i], lat: 1.4, latT: 1.4, blocked: 0 });
      this._botPlace(b, 0);
      return b;
    });
    if (!HEADLESS) { this._world(); this._ghost(); this._keys(); }
  }

  // ------------------------------------------------------------------ the karts
  _kart(paint, home, opts = {}) {
    const k = { paint, home: { ...home }, x: home.x, z: home.z, h: home.h, hv: home.h, v: 0, a: 0, w: 0, sx: 0, sz: 0, steer: 0, wheelAng: 0, opts };
    if (!HEADLESS) {
      k.group = new THREE.Group();
      k.body = new THREE.Mesh(kartGeometry(paint, opts), this.game.mats.static);
      k.group.add(k.body);
      if (opts.wheel) { k.wheel = new THREE.Mesh(wheelGeometry(), this.game.mats.static); k.wheel.position.set(...WHEEL_AT); k.wheel.rotation.set(-TILT, 0, 0); k.group.add(k.wheel); }
      this.fair.root.add(k.group);
      this._pose(k);
    }
    return k;
  }
  _pose(k) { if (!k.group) return; k.group.position.set(k.x, 0, k.z); k.group.rotation.set(0, k.hv, 0); if (k.wheel) k.wheel.rotation.set(-TILT, 0, k.wheelAng); }
  _repaint(k, id) {
    const p = PAINT(id); if (k.paint === p) return; k.paint = p;
    if (k.body) { k.body.geometry.dispose(); k.body.geometry = kartGeometry(p, k.opts); }
  }
  toWorld(k, l, out = new V3()) { const c = Math.cos(k.hv), s = Math.sin(k.hv); return out.set(k.x + l[0] * c + l[2] * s, l[1], k.z - l[0] * s + l[2] * c); }
  toLocal(k, p, out = new V3()) { const dx = p.x - k.x, dz = p.z - k.z, c = Math.cos(k.hv), s = Math.sin(k.hv); return out.set(dx * c - dz * s, p.y, dx * s + dz * c); }
  _home(k) { k.x = k.home.x; k.z = k.home.z; k.h = k.hv = k.home.h; k.v = k.a = k.w = k.sx = k.sz = k.steer = k.wheelAng = 0; this._pose(k); }

  // ------------------------------------------------------------------ per frame
  update(dt, head) {
    const g = this.game;
    if (g.fair && g.fair !== this.fair) return;
    this.t += dt;
    const d = this.drv;
    if (d && !d.entering && !d.leaving && this._roundBlocks()) this.exit({ instant: true, stay: true });
    if (!this.drv) this._enterCheck(head);
    if (this.drv && !this.drv.entering && !this.drv.leaving) {
      const n = Math.max(1, Math.ceil(dt / 0.0125)), h = dt / n, inp = this._input(dt);
      for (let i = 0; i < n; i++) this._drive(this.drv.kart, h, inp);
      this._lap(dt);
      this._placeRig(dt);
      this._feel(dt);
    }
    this._botsFrame(dt, head);
    for (const k of this.karts) {
      // a kart left outside its bay goes home once nobody is near it
      if (k !== this.drv?.kart && (Math.abs(k.x - k.home.x) > 0.05 || Math.abs(k.z - k.home.z) > 0.05) && head && Math.hypot(head.x - k.x, head.z - k.z) > 14) this._home(k);
      this._pose(k);
    }
    for (const b of this.bots) this._pose(b);
    this._ghostFrame();
    this._signFrame();
  }
  _roundBlocks() { const r = this.game.round; return !!(r && r.state === 'playing' && !r.free); }
  _canDrive() {
    const g = this.game;
    return !(g.riding || g.travel?.trip || g.knocked || g.skyboard?.open || this._roundBlocks() || (g.rig.altitude?.() > 0.5) || g.rig.fade?.target > 0.5);
  }
  // Grab a kart's steering wheel (grip or trigger), or point at a kart and pull the trigger.
  _enterCheck(head) {
    const g = this.game;
    for (const h of g.input.hands) {
      if (!h.connected || h.held || !(h.down('grip') || h.down('trigger'))) continue;
      let pick = null;
      for (const k of this.karts) if (h.pos.distanceTo(this.toWorld(k, WHEEL_AT)) < 0.32) pick = k;
      if (!pick && h.down('trigger') && !g.ui?.wants?.(h)) {
        let bd = 0.8;
        for (const k of this.karts) {
          const to = this.toWorld(k, [0, 0.55, 0]).sub(h.aimPos), along = to.dot(h.aimDir);
          if (along < 0.3 || along > 5) continue;
          const perp = to.addScaledVector(h.aimDir, -along).length();
          if (perp < bd) { bd = perp; pick = k; }
        }
      }
      if (!pick) continue;
      if (!this._canDrive()) { if (this._roundBlocks()) g.fx?.say?.('The karts are free between rounds', head.clone().add(g.rig.forward().multiplyScalar(1.3))); return; }
      return this.enter(pick);
    }
    if (this.keys?.has('g')) {   // desktop testing: G gets into the nearest kart
      this.keys.delete('g');
      const k = this.karts.reduce((a, b) => Math.hypot(b.x - head.x, b.z - head.z) < Math.hypot(a.x - head.x, a.z - head.z) ? b : a);
      if (Math.hypot(k.x - head.x, k.z - head.z) < 6 && this._canDrive()) this.enter(k);
    }
  }

  // ------------------------------------------------------------------ in and out
  enter(k) {
    const g = this.game, rig = g.rig;
    if (this.drv) return;
    const d = this.drv = { kart: k, entering: true, attached: [false, false], lap: { on: false }, edges: 0.2, hum: 0, bump: 0, dashT: 0 };
    g.driving = this.handle = { karts: this, kart: k, exit: () => this.exit(), release: () => this._release() };
    g.menus?.pocket?.show?.(false);
    rig.teleportOn = false; rig.landing = null; rig.aimHand = { kart: true };   // keeps the pointer laser off while the triggers drive
    rig.setFly?.(false);
    g.audio?.play('whoosh', { strength: 0.4 });
    const go = () => {
      g.setView?.(false, true); g.seated = null;
      const p = g.activePlayer, want = p?.look?.kart;
      if (want) this._repaint(k, want);
      k.v = k.a = k.w = k.sx = k.sz = 0; k.h = k.hv;
      rig.setBoost(0);
      const eyeH = rig.head().y - rig.group.position.y, eye = this.toWorld(k, EYE);
      rig.place(new V3(eye.x, eye.y - eyeH, eye.z), k.hv, true);
      const gp = rig.group.position, dx = gp.x - k.x, dz = gp.z - k.z, c = Math.cos(k.hv), s = Math.sin(k.hv);
      d.off = { x: dx * c - dz * s, z: dx * s + dz * c }; d.yawOff = rig.group.rotation.y - k.hv; d.gy = gp.y;
      d.snap = p?.settings?.kartTurns === 'steps';
      rig.locked = true; rig.extraEdges = d.edges;
      d.lastA = Math.atan2(k.x, k.z);
      d.entering = false;
      if (this.dash) { k.group.add(this.dash.mesh); this.dash.mesh.visible = true; d.hint = 'Grab the wheel with both grips. Right trigger: go. B: get out.'; this.dash.redraw(); }
      rig.fadeTo(0);
      g.later?.(0.5, () => { if (this.drv === d) g.fx?.say?.('Right trigger: go. Left trigger: brake. Hold the wheel with both grips to steer (or the left stick).', rig.head().add(rig.forward().multiplyScalar(1.4))); });
    };
    if (g.headless) go(); else rig.fadeTo(1, go);
  }
  // Out behind a fade: beside the kart in the garage or the pit lane; from anywhere else, back at the garage (the kart
  // reappears in its bay). stay: leave the rig where it is (a round has just taken you to a booth).
  exit({ instant = false, stay = false } = {}) {
    const d = this.drv, g = this.game, rig = g.rig;
    if (!d || d.entering || d.leaving) return;
    d.leaving = true;
    const done = () => {
      const k = d.kart;
      this._release();
      if (!stay) {
        const inPit = Math.hypot(k.x, k.z) < 51.5 && k.x < GARAGE.x1;
        if (!inPit) this._home(k);
        const left = this.toWorld(k, [-1.35, 0, 0.2]);
        if (g.fair?.walkable?.(left) === false) { this._home(k); this.toWorld(k, [-1.35, 0, 0.2], left); }
        rig.setBoost(0);
        rig.place(left, k.hv);
        g.fitHeight?.(false);
      } else { rig.group.position.y = rig.boost; rig.group.updateMatrixWorld(true); }
      k.v = k.a = k.w = k.sx = k.sz = k.steer = k.wheelAng = 0; k.h = k.hv;
      this._pose(k);
    };
    g.audio?.play('teleport');
    if (instant || g.headless) done(); else rig.fadeTo(1, () => { done(); rig.fadeTo(0); });
  }
  _release() {
    const g = this.game, rig = g.rig;
    rig.locked = false; rig.extraEdges = 0; rig.teleportOn = true; rig.aimHand = null; rig.landing = null;
    if (g.driving === this.handle || g.driving?.karts === this) g.driving = null;
    if (this.dash) { this.dash.mesh.visible = false; this.dash.mesh.parent?.remove(this.dash.mesh); }
    if (this.ghost) this.ghost.visible = false;
    this.drv = null;
  }

  // ------------------------------------------------------------------ controls
  _input(dt) {
    const g = this.game, d = this.drv, k = d.kart, [Lh, Rh] = g.input.hands, K = this.keys;
    const trig = v => clamp((v - 0.06) / 0.88, 0, 1);
    let gas = Rh.connected ? trig(Rh.trigger) : 0, brake = Lh.connected ? trig(Lh.trigger) : 0, stick = 0;
    if (K) { if (K.has('w') || K.has('arrowup')) gas = 1; if (K.has('s') || K.has('arrowdown')) brake = 1; stick = (K.has('d') || K.has('arrowright') ? 1 : 0) - (K.has('a') || K.has('arrowleft') ? 1 : 0); }
    // the steering wheel: grab it (grip near the rim), hold on, turn it
    const wl = this._wheelFrame(k);
    g.input.hands.forEach((h, i) => {
      if (!h.connected || !h.gripOn) { d.attached[i] = false; return; }
      if (!d.attached[i] && h.down('grip') && this._toWheel(h.pos, wl).len < WHEEL_R + 0.16) { d.attached[i] = true; h.pulse(0.3, 30); }
    });
    let steerIn;
    if (d.attached[0] && d.attached[1]) {
      const a = this._toWheel(Lh.pos, wl), b = this._toWheel(Rh.pos, wl), th = Math.atan2(b.v - a.v, b.u - a.u);
      if (!d.both) { d.both = true; d.th0 = th; d.ang0 = k.wheelAng; }
      k.wheelAng = clamp(d.ang0 + wrapPi(th - d.th0), -KART.LOCK, KART.LOCK);
      steerIn = -k.wheelAng / KART.LOCK;
      k.steer = steerIn;
    } else {
      d.both = false;
      const sx = Math.abs(Rh.stick?.x || 0) > Math.abs(Lh.stick?.x || 0) ? Rh.stick.x : (Lh.stick?.x || 0), m = Math.abs(sx);
      steerIn = stick || (m < 0.15 ? 0 : Math.sign(sx) * Math.pow((m - 0.15) / 0.85, 1.4));
      k.steer += (steerIn - k.steer) * Math.min(1, dt * 7);
      k.wheelAng += (-k.steer * KART.LOCK - k.wheelAng) * Math.min(1, dt * 10);
    }
    return { gas, brake };
  }
  _wheelFrame(k) {
    const c = this.toWorld(k, WHEEL_AT), cs = Math.cos(k.hv), sn = Math.sin(k.hv);
    const u = new V3(cs, 0, -sn);                                                       // the kart's right
    const v = new V3(0, Math.cos(TILT), 0).add(new V3(-sn, 0, -cs).multiplyScalar(Math.sin(TILT)));   // up the wheel's face
    return { c, u, v, n: new V3().crossVectors(u, v) };
  }
  _toWheel(p, w) { const r = p.clone().sub(w.c); return { u: r.dot(w.u), v: r.dot(w.v), len: r.length() }; }

  // ------------------------------------------------------------------ the kart moves
  _drive(k, dt, { gas, brake }) {
    const K = KART, q = query(k.x, k.z, this.q), d = this.drv, v0 = k.v;
    let vmax = K.VMAX; if (q.pit) vmax = K.PIT_V; if (q.surface === 'sand') vmax = Math.min(vmax, K.SAND_V);
    let at;
    if (brake > 0.05 && gas < 0.05 && k.v < 0.4) at = k.v > -K.VREV * brake ? -K.REV_ACC * brake : 0.4;   // slow, then reverse
    else if (brake > 0.05 && k.v >= 0.4) at = -K.BRAKE * brake * Math.min(1, k.v / 1.2 + 0.25);
    else if (gas > 0.05 && k.v < -0.05) at = K.BRAKE * gas * Math.min(1, -k.v / 1.2 + 0.25);
    else if (gas > 0.05) { const tv = gas * vmax; at = k.v < tv ? K.ACC * Math.min(1, (tv - k.v) / 1.5 + 0.05) : -Math.min(2.5, K.COAST + (k.v - tv) * 0.8); }
    else at = -Math.sign(k.v) * K.COAST * Math.min(1, Math.abs(k.v) / 0.8);
    if (k.v > vmax + 0.05) at = Math.min(at, -Math.min(K.SAND_DEC, (k.v - vmax) * 2 + 0.4));
    const rate = (at > k.a ? K.JERK : K.JERK_DOWN) * dt;
    k.a += clamp(at - k.a, -rate, rate);
    let v = k.v + k.a * dt;
    const reversing = brake > 0.05 && gas < 0.05;
    if (k.v > 0 && v < 0 && !reversing) { v = 0; k.a = Math.max(0, k.a); }
    if (k.v < 0 && v > 0 && !(gas > 0.05)) { v = 0; k.a = Math.min(0, k.a); }
    if (Math.abs(v) < 0.02 && gas < 0.05 && brake < 0.05) { v = 0; k.a = 0; }
    k.v = clamp(v, -K.VREV, K.VMAX);
    // turning: the wheel sets a curve; the turn rate is capped and eased (it never snaps)
    const wt = clamp(-k.steer * K.KMAX * k.v, -K.WMAX, K.WMAX);
    k.w += clamp(wt - k.w, -K.WACC * dt, K.WACC * dt);
    k.h += k.w * dt;
    if (!d?.snap) k.hv = k.h;
    // where it wants to go, then the soft stops: rails, kerbs' far side, other karts (only motion INTO them is removed)
    const fx = -Math.sin(k.hv), fz = -Math.cos(k.hv);
    // while a soft stop holds you, it is the only thing slowing you (the sand's drag and the brakes don't stack on it)
    // the fastest you may close on an edge this far away and still stop at it at K.DEC (exact for steps of dt)
    const stopIn = gap => gap <= 0 ? 0 : K.DEC * (Math.sqrt(dt * dt + 2 * gap / K.DEC) - dt);
    const cushion = vBase => {
      let vx = fx * vBase + k.sx, vz = fz * vBase + k.sz, hit = 0;
      const inset = q.inset - K.R, vn = vx * q.nx + vz * q.nz;
      if (vn > 0) { const allow = stopIn(inset); if (vn > allow) { vx -= q.nx * (vn - allow); vz -= q.nz * (vn - allow); hit = vn - allow; } }
      for (const o of this._others(k)) {
        if (Math.abs(o.x - k.x) > 6 || Math.abs(o.z - k.z) > 6) continue;
        // the other kart's own motion counts: closing speed, not just yours
        const ovx = o.bot ? (o.fx || 0) * o.v : 0, ovz = o.bot ? (o.fz || 0) * o.v : 0;
        for (const ca of [-K.AX, K.AX]) for (const cb of [-K.AX, K.AX]) {
          const ax = k.x + fx * ca, az = k.z + fz * ca, ox = o.x - Math.sin(o.hv) * cb, oz = o.z - Math.cos(o.hv) * cb;
          let nx = ax - ox, nz = az - oz; const dist = Math.hypot(nx, nz) || 1e-6; nx /= dist; nz /= dist;
          const gap = dist - 2 * K.R; if (gap > 2.5) continue;
          const appr = -((vx - ovx) * nx + (vz - ovz) * nz), allow = stopIn(gap);
          if (appr > allow) { vx += nx * (appr - allow); vz += nz * (appr - allow); hit = Math.max(hit, appr - allow); }
        }
      }
      return [vx, vz, hit];
    };
    let [vx, vz, hit] = cushion(k.v);
    if (hit > 0 && v0 > k.v) { [vx, vz, hit] = cushion(v0); k.a = Math.max(k.a, 0); }
    let x = k.x + vx * dt, z = k.z + vz * dt;
    const q2 = query(x, z, this.q), in2 = q2.inset - K.R;
    if (in2 < 0) { x += q2.nx * in2; z += q2.nz * in2; const o = vx * q2.nx + vz * q2.nz; if (o > 0) { vx -= q2.nx * o; vz -= q2.nz * o; } }
    k.x = x; k.z = z;
    k.v = vx * fx + vz * fz;
    const decay = Math.exp(-6 * dt);
    k.sx = (vx - fx * k.v) * decay; k.sz = (vz - fz * k.v) * decay;
    if (d) { d.bump = Math.max(d.bump, hit); d.surface = q2.surface; }
  }
  _others(k) { const out = []; for (const o of this.karts) if (o !== k) out.push(o); for (const b of this.bots) if (b !== k) out.push(b); return out; }

  // Comfort turns: when the kart's heading has turned a step away from your view, the view catches up behind a blink.
  _snapFrame() {
    const d = this.drv, k = d.kart, rig = this.game.rig, diff = wrapPi(k.h - k.hv);
    if (Math.abs(diff) < KART.SNAP || d.snapping) return;
    const step = Math.sign(diff) * KART.SNAP;
    if (this.game.headless) { k.hv += step; return; }
    if (rig.fade.target > 0 || rig.fade.a > 0.01) return;
    d.snapping = true;
    rig.fadeTo(0.85, () => { if (this.drv === d) { k.hv += step; d.snapping = false; } rig.fadeTo(0); }, 0.05);
    this.game.audio?.play('turn');
  }

  // The rig sits in the seat: yaw follows the kart (never pitch or roll); your head still moves the view one to one.
  _placeRig() {
    const d = this.drv, k = d.kart, g = this.game, gp = g.rig.group;
    if (d.snap) this._snapFrame();
    const ox = gp.position.x, oz = gp.position.z, oy = gp.position.y, orY = gp.rotation.y;
    const c = Math.cos(k.hv), s = Math.sin(k.hv);
    const nx = k.x + d.off.x * c + d.off.z * s, nz = k.z - d.off.x * s + d.off.z * c, nr = k.hv + d.yawOff;
    gp.position.set(nx, d.gy, nz); gp.rotation.set(0, nr, 0); gp.updateMatrixWorld(true);
    // the hands were read with the rig where it was a moment ago: carry them along, so they stay on the wheel
    const dr = nr - orY, cd = Math.cos(dr), sd = Math.sin(dr), qd = new Q().setFromAxisAngle(UP, dr);
    const carry = p => { const rx = p.x - ox, rz = p.z - oz; p.x = nx + rx * cd + rz * sd; p.z = nz - rx * sd + rz * cd; p.y += d.gy - oy; };
    for (const h of g.input.hands) { carry(h.pos); carry(h.aimPos); h.quat.premultiply(qd); h.aimQuat.premultiply(qd); h.aimDir.applyQuaternion(qd); }
    this._pose(k);
  }
  // Comfort edges, the hum in your hands, kerb rumble, the soft bump at a rail, the dash.
  _feel(dt) {
    const d = this.drv, k = d.kart, g = this.game, K = KART, sp = Math.abs(k.v) / K.VMAX;
    const turn = d.snap ? 0 : Math.abs(k.w) / K.WMAX, acc = Math.min(1, Math.abs(k.a) / K.ACC);
    const want = Math.min(0.82, 0.16 + 0.32 * sp + 0.36 * turn + 0.1 * acc + (d.surface === 'sand' ? 0.06 : 0));
    d.edges += (want - d.edges) * Math.min(1, dt * 4);
    g.rig.extraEdges = d.edges;
    d.hum -= dt;
    if (d.hum <= 0) {
      d.hum = d.surface === 'kerb' ? 0.07 : 0.12;
      const s = d.surface === 'kerb' ? 0.22 : d.surface === 'sand' ? 0.12 + Math.random() * 0.08 : 0.03 + 0.06 * sp;
      if (Math.abs(k.v) > 0.3) for (const h of g.input.hands) h.pulse(s, 18);
    }
    if (d.bump > 0.4 && this.t - (d.bumpT || 0) > 0.4) { d.bumpT = this.t; g.audio?.play('thunk', { pos: g.rig.head(), strength: Math.min(1, d.bump / 6) }); for (const h of g.input.hands) h.pulse(Math.min(0.8, 0.2 + d.bump / 8), 60); }
    d.bump = 0;
    d.dashT -= dt;
    if (this.dash && d.dashT <= 0) { d.dashT = 0.12; this.dash.redraw(); }
  }

  // ------------------------------------------------------------------ time trial
  _lap(dt) {
    const d = this.drv, k = d.kart, g = this.game, lap = d.lap;
    const a = Math.atan2(k.x, k.z), da = wrapPi(a - d.lastA), r = Math.hypot(k.x, k.z);
    d.lastA = a;
    if (lap.on) {
      lap.prog += da; lap.time += dt;
      while (lap.samples.length / 3 * 0.1 <= lap.time) lap.samples.push(Math.round(k.x * 100) / 100, Math.round(k.z * 100) / 100, Math.round(k.hv * 1000) / 1000);
      if (lap.prog < -0.25) { lap.on = false; d.hint = 'Wrong way: the lap is off'; g.fx?.say?.('Wrong way: lap cancelled', g.rig.head().add(g.rig.forward().multiplyScalar(1.4))); }
      else if (lap.prog >= TAU) {
        const past = da > 1e-6 ? Math.min(1, (lap.prog - TAU) / da) * dt : 0;
        this._lapDone(lap.time - past, lap.samples);
        d.lap = { on: true, prog: lap.prog - TAU, time: past, samples: [] };
      }
    } else if (r > 50 && Math.abs(da) < 0.3 && da > 0) {
      const before = wrapPi(a - da - START_A), now = wrapPi(a - START_A);
      if (before < 0 && now >= 0) {
        const past = Math.min(dt, now / da * dt);
        d.lap = { on: true, prog: now, time: past, samples: [] };
        d.hint = null; g.audio?.play('tick');
      }
    }
  }
  _lapDone(t, samples) {
    const g = this.game, p = g.activePlayer, d = this.drv;
    d.last = t; g.audio?.play('ding');
    if (!p) return;
    const st = (p.stats ||= {}).kart ||= { best: 0, laps: 0 };
    st.laps = (st.laps || 0) + 1;
    const first = !st.best, best = first || t < st.best;
    const at = g.rig.head().add(g.rig.forward().multiplyScalar(1.5));
    if (best) {
      st.best = Math.round(t * 1000) / 1000; st.ghost = samples.slice(); st.paint = d.kart.paint.id;
      g.audio?.play('cheer');
      g.awardTickets?.(p, 5, first ? 'First kart lap!' : 'New best lap!', at);
      if (!g.awardTickets) g.fx?.say?.(`New best lap: ${fmt(t)}`, at);
    } else g.fx?.say?.(`Lap ${fmt(t)}  (best ${fmt(st.best)})`, at);
    const gl = g.profiles?.global;
    if (gl && (!gl.kartRecord || t < gl.kartRecord.t)) gl.kartRecord = { t: Math.round(t * 1000) / 1000, name: p.name };
    g.profiles?.save?.();
    this.sign?.redraw();
  }

  // ------------------------------------------------------------------ the bots
  _botPlace(b, dt) {
    const R = b.route, P = roadAt(R, b.s, this._ra ||= {}), A = roadAt(R, b.s + 2.5, this._rb ||= {}), B = roadAt(R, b.s - 0.5, this._rc ||= {});
    let tx = A.x - B.x, tz = A.z - B.z; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const W = R.Wat[Math.min(R.Wat.length - 1, P.i ?? 0)];
    b.laneW = W;
    b.x = P.x - tz * b.lat; b.z = P.z + tx * b.lat;
    b.h = b.hv = Math.atan2(-tx, -tz);
    b.fx = tx; b.fz = tz;
  }
  _botsFrame(dt, head) {
    const g = this.game, me = this.drv && !this.drv.entering ? this.drv.kart : null;
    const walker = !me && head && Math.hypot(head.x, head.z) > 47 ? { x: head.x, z: head.z, player: true } : null;
    for (const b of this.bots) {
      const agents = [];
      if (me) agents.push({ x: me.x, z: me.z, player: true });
      if (walker) agents.push(walker);
      for (const o of this.bots) if (o !== b) agents.push(o);
      const rx = -b.fz, rz = b.fx;
      // the lane: right (+) normally, the left one to pass something that has stopped in front
      const ahead = (lat, range) => { let gap = Infinity, who = null; for (const o of agents) { const ox = o.x - b.x, oz = o.z - b.z, along = ox * b.fx + oz * b.fz, side = ox * rx + oz * rz; if (along > -0.5 && along < range && Math.abs(side - (lat - b.lat)) < 2.3 && along - 3.2 < gap) { gap = along - 3.2; who = o; } } return { gap, who }; };
      const right = Math.min(1.5, (b.laneW || 3.6) - 1.7);
      const here = ahead(b.lat, 16);
      let target = b.cruise;
      if (here.gap < Infinity) target = Math.min(target, Math.max(0, here.gap * 0.6));
      for (const o of agents) if (Math.hypot(o.x - b.x, o.z - b.z) < 3.0 && ((o.x - b.x) * b.fx + (o.z - b.z) * b.fz) > -0.3) target = 0;
      b.blocked = target < 0.5 && here.who?.player ? b.blocked + dt : 0;
      if (b.latT > 0 && b.blocked > 3 && ahead(-right, 22).gap === Infinity) b.latT = -right;
      else if (b.latT < 0 && ahead(right, 12).gap === Infinity && !agents.some(o => o.player && Math.abs((o.x - b.x) * b.fx + (o.z - b.z) * b.fz) < 6)) b.latT = right;
      else if (b.latT > 0) b.latT = right;
      b.lat += clamp(b.latT - b.lat, -0.7 * dt, 0.7 * dt);
      b.v += clamp(target - b.v, -3.5 * dt, 1.2 * dt);
      b.s += b.v * dt;
      if (b.s >= b.route.len) { b.s -= b.route.len; const R = this.L.routes, x = this.r(); b.route = x < 0.5 ? R.ring : x < 0.75 ? R.rocket : R.canyon; }
      this._botPlace(b, dt);
    }
  }

  // ------------------------------------------------------------------ walking: the garage floor
  walkable(p) { return p.x > GARAGE.x0 && p.x < GARAGE.x1 && Math.abs(p.z) < ROAD.PAD.W + ROAD.PAD.V; }

  dispose() {
    if (this.drv) this._release();
    if (this._kd) { removeEventListener('keydown', this._kd); removeEventListener('keyup', this._ku); }
    if (this.sign) this.game.ui?.remove?.(this.sign);
  }
  // For the tests: what's going on.
  state() { return { drv: this.drv, karts: this.karts, bots: this.bots, layout: this.L }; }

  // ================================================================== the world (headset and browser only)
  _keys() {
    const g = this.game;
    if (typeof addEventListener !== 'function') return;
    if (g._kartKeys) { removeEventListener('keydown', g._kartKeys[0]); removeEventListener('keyup', g._kartKeys[1]); }
    this.keys = new Set();
    this._kd = e => { if (g.fair !== this.fair || g.renderer?.xr?.isPresenting) return; const k = e.key.toLowerCase(); this.keys.add(k); if ((k === 'b' || k === 'backspace') && this.drv) this.exit(); };
    this._ku = e => this.keys.delete(e.key.toLowerCase());
    addEventListener('keydown', this._kd); addEventListener('keyup', this._ku);
    g._kartKeys = [this._kd, this._ku];
  }
  _ghost() {
    this.ghost = new THREE.Mesh(kartGeometry(KART_PAINTS[1], {}), new THREE.MeshBasicMaterial({ color: 0xbff4ff, transparent: true, opacity: 0.26, depthWrite: false }));
    this.ghost.visible = false; this.fair.root.add(this.ghost);
  }
  _ghostFrame() {
    const G = this.ghost; if (!G) return;
    const d = this.drv, gh = d?.lap?.on ? this.game.activePlayer?.stats?.kart?.ghost : null;
    if (!gh || gh.length < 6) { G.visible = false; return; }
    const f = d.lap.time / 0.1, i = Math.floor(f), n = gh.length / 3;
    if (i >= n - 1) { G.visible = false; return; }
    const t = f - i, a = i * 3, b = a + 3;
    G.position.set(gh[a] + (gh[b] - gh[a]) * t, 0, gh[a + 1] + (gh[b + 1] - gh[a + 1]) * t);
    G.rotation.set(0, gh[a + 2] + wrapPi(gh[b + 2] - gh[a + 2]) * t, 0);
    G.visible = Math.hypot(G.position.x - d.kart.x, G.position.z - d.kart.z) > 2.2;   // never inside your own kart
  }
  _signFrame() {
    if (!this.sign) return;
    const p = this.game.activePlayer, key = (p?.id || '') + (p?.settings?.kartTurns || '') + (p?.stats?.kart?.best || 0);
    if (key !== this._signKey) { this._signKey = key; this.sign.redraw(); }
  }

  _world() {
    const g = this.game, fair = this.fair, th = fair.theme, p = fair.pal, night = th.isNight, L = this.L;
    const k = new Kit(g, fair.root, null), M = new Mesher();
    // the ground past the fair's own disc, out to the mesas (the fair's disc ends at 60 m)
    const ring = new THREE.RingGeometry(58.5, 150, 120, 4).rotateX(-Math.PI / 2); ring.translate(0, -0.03, 0);
    paint(ring, th.ground, { ground: false });
    { const col = ring.attributes.color, pos = ring.attributes.position, base = new THREE.Color(th.ground), alt = new THREE.Color(th.groundAlt); for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), n = 0.5 + 0.5 * Math.sin(x * 0.11 + Math.cos(z * 0.09) * 2) * Math.cos(z * 0.13); const c = base.clone().lerp(alt, n); col.setXYZ(i, c.r, c.g, c.b); } }
    k.parts.push(ring);
    const TAR = night ? 0x2e2630 : 0x3f3338, TAR2 = night ? 0x352b33 : 0x4a3c3e, CREAM = 0xf3e2c0, GOLD = p.gold, TEAL = p.teal, RED = p.red, SAND = p.sand || 0xe0a878;
    const at = {};
    const P = (road, s, lat, y) => { roadAt(road, s, at); return [at.x - at.tz * lat, y, at.z + at.tx * lat]; };
    const strip = (road, s0, s1, o0, o1, y, color, step, skip) => {
      const n = Math.max(1, Math.ceil((s1 - s0) / step));
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const s = s0 + (s1 - s0) * i / n, A = P(road, s, o0, y), B = P(road, s, o1, y);
        if (prev && !(skip && skip(road, s - (s1 - s0) / n / 2, (o0 + o1) / 2))) M.flat(prev[0], prev[1], B, A, color);
        prev = [A, B];
      }
    };
    const skipT = m => (road, s, lat) => { const q = P(road, s, lat, 0); return insideOther(road, q[0], q[2], m, true); };
    const skipD = m => (road, s, lat) => { const q = P(road, s, lat, 0); return insideOther(road, q[0], q[2], m, false); };
    for (const road of L.roads) {
      const { W, V, len, y } = road, pad = road.kind === 'pad', main = road.kind === 'main';
      if (pad) continue;   // the garage floor is drawn with the pavilion
      // tarmac, sand verges
      strip(road, 0, len, -W, W, y, main ? TAR : TAR2, 1);
      for (const sg of [-1, 1]) strip(road, 0, len, sg * (W + ROAD.KERB), sg * (W + V + 0.12), 0.008, SAND, 2, skipT(0.05));
      // edge lines and the centre line (gold dashes on the ring, cream on the streets)
      for (const sg of [-1, 1]) strip(road, 0, len, sg * (W - 0.36), sg * (W - 0.2), y + 0.004, CREAM, 1.5, skipT(0.3));
      for (let s = 1; s < len - 2; s += 6) strip(road, s, s + 3, -0.08, 0.08, y + 0.004, main ? GOLD : CREAM, 1.5, skipT(0.2));
      // kerbs: red and cream blocks, raised a little
      for (const sg of [-1, 1]) for (let s = 0, i = 0; s < len - 0.6; s += 1.2, i++) {
        if (skipT(0.4)(road, s + 0.6, sg * (W + 0.2))) continue;
        const c = i % 2 ? RED : CREAM, a0 = P(road, s, sg * W, 0.045), a1 = P(road, s + 1.2, sg * W, 0.045), b0 = P(road, s, sg * (W + ROAD.KERB), 0.045), b1 = P(road, s + 1.2, sg * (W + ROAD.KERB), 0.045);
        M.flat(a0, a1, b1, b0, c);
        M.wall([a0[0], y, a0[2]], [a1[0], y, a1[2]], 0.045, c, [a0[0] - b0[0], a0[2] - b0[2]]);
      }
      // the rails at the edge of the drivable area: cream, a teal band, a gold cap line
      for (const sg of [-1, 1]) for (let s = 0; s < len - 0.1; s += 1.5) {
        const s1 = Math.min(len, s + 1.5), lat = sg * (W + V + 0.08);
        if (skipD(0.3)(road, (s + s1) / 2, lat)) continue;
        const a = P(road, s, lat, 0), b = P(road, s1, lat, 0);
        M.wall(a, b, 0.3, CREAM, [P(road, s, 0, 0)[0] - a[0], P(road, s, 0, 0)[2] - a[2]], 0);
        M.wall(a, b, 0.42, TEAL, [P(road, s, 0, 0)[0] - a[0], P(road, s, 0, 0)[2] - a[2]], 0.3);
        M.wall(a, b, 0.42, CREAM, [a[0] - P(road, s, 0, 0)[0], a[2] - P(road, s, 0, 0)[2]], 0);
        M.flat([a[0], 0.42, a[2]], [b[0], 0.42, b[2]], P(road, s1, lat + sg * 0.12, 0.42), P(road, s, lat + sg * 0.12, 0.42), GOLD);
        // walkers can't step over the rails near the fair (the karts' own soft stop doesn't need colliders)
        if (Math.hypot(a[0], a[2]) < 54.5) {
          const m = [(a[0] + b[0]) / 2, 0.3, (a[2] + b[2]) / 2], yaw = Math.atan2(b[0] - a[0], b[2] - a[2]);
          g.phys.fixed({ type: 'box', hx: 0.08, hy: 0.3, hz: Math.hypot(b[0] - a[0], b[2] - a[2]) / 2 + 0.05 }, new V3(...m), new Q().setFromAxisAngle(UP, yaw), { mat: 'metal' });
        }
      }
      // gold chevrons on the ring, pointing the way round
      if (main) for (let s = 20; s < len - 10; s += 38) {
        if (Math.abs(s - L.startS) < 12 || skipT(1)(road, s, 0)) continue;
        for (const sg of [-1, 1]) { const t0 = P(road, s, 0, y + 0.006), t1 = P(road, s - 1.5, sg * 1.5, y + 0.006), t0b = P(road, s - 0.4, 0, y + 0.006), t1b = P(road, s - 1.9, sg * 1.5, y + 0.006); M.flat(t0, t1, t1b, t0b, GOLD); }
      }
      // lamp posts: the ring's outer side (and some inner), both sides of the streets
      const lampAt = (s, lat) => { const q = P(road, s, lat, 0); if (insideOther(road, q[0], q[2], 1.2, false)) return; lamp(k, q, p, CREAM, GOLD, TEAL); };
      if (main) for (let s = 8, i = 0; s < len; s += 25, i++) { if (Math.abs(s - L.startS) < 9) continue; lampAt(s, W + V + 0.9); if (i % 2) lampAt(s + 12, -(W + V + 0.9)); }
      else if (road.kind === 'street') for (let s = 10, i = 0; s < len - 8; s += 18, i++) lampAt(s, (i % 2 ? 1 : -1) * (W + V + 0.9));
    }
    this._arch(k, M, p);
    this._garage(k, M, p);
    k.parts.push(M.geometry());
    k.commit();
    // the dash timer (moves into whichever kart you're driving)
    this.dash = new Panel(g.ui, 0.3, 0.11, (x, pn) => this._drawDash(x, pn), { px: 1700 });
    this.dash.mesh.position.set(0, 0.915, -0.562); this.dash.mesh.rotation.x = -0.4; this.dash.mesh.visible = false;
  }
  _arch(k, M, p) {
    const L = this.L, road = L.main, at = roadAt(road, L.startS, {}), yaw = Math.atan2(-at.tx, -at.tz), W = road.W, half = W + road.V + 0.9;
    const pt = lat => [at.x - at.tz * lat, at.z + at.tx * lat];
    // the chequered line
    for (let r = 0; r < 2; r++) for (let i = 0; i < 12; i++) {
      const l0 = -W + i * 0.6, s0 = L.startS - 0.25 + r * 0.25, c = (i + r) % 2 ? 0x2a2230 : 0xf3e2c0;
      const A = roadAt(road, s0, {}), B = roadAt(road, s0 + 0.25, {});
      const q = (R, lat) => [R.x - R.tz * lat, 0.027, R.z + R.tx * lat];
      M.flat(q(A, l0), q(A, l0 + 0.6), q(B, l0 + 0.6), q(B, l0), c);
    }
    // two stepped Deco pylons and a beam with a sunburst
    for (const sg of [-1, 1]) {
      const [x, z] = pt(sg * half);
      k.box(1.2, 0.5, 1.2, [x, 0.25, z], p.cream, { rot: [0, yaw, 0] });
      k.box(0.85, 4.6, 0.85, [x, 2.8, z], p.cream, { rot: [0, yaw, 0] });
      for (const f of [-0.25, 0, 0.25]) { const o = [x + Math.cos(yaw) * f, z - Math.sin(yaw) * f]; k.box(0.07, 3.6, 0.9, [o[0], 2.6, o[1]], p.gold, { rot: [0, yaw, 0] }); }
      k.box(1.0, 0.3, 1.0, [x, 5.25, z], p.teal, { rot: [0, yaw, 0] }); k.box(0.7, 0.3, 0.7, [x, 5.55, z], p.gold, { rot: [0, yaw, 0] });
      k.sphere(0.26, [x, 5.95, z], p.bulb, { glow: true, seg: 12 });
    }
    const [cx, cz] = pt(0), span = half * 2;
    k.box(span, 0.5, 0.5, [cx, 5.0, cz], p.cream, { rot: [0, yaw, 0] });
    k.box(span + 0.1, 0.1, 0.55, [cx, 4.78, cz], p.gold, { rot: [0, yaw, 0] });
    k.cyl(1.4, 1.4, 0.3, [cx, 5.25, cz], p.teal, { rot: [Math.PI / 2, yaw, 0], seg: 24 });
    for (let i = 0; i < 11; i++) { const a = -Math.PI / 2 + i / 10 * Math.PI, r = 1.75; k.box(0.08, 1.2, 0.08, [cx + Math.cos(yaw) * Math.sin(a) * r, 5.25 + Math.cos(a) * r, cz - Math.sin(yaw) * Math.sin(a) * r], p.gold, { rot: [0, yaw, -a] }); }
    k.box(0.5, 0.5, 0.56, [cx, 5.3, cz], p.bulb, { rot: [0, yaw, 0], glow: true });
    // the name, both ways
    for (const f of [0, Math.PI]) {
      const s = new Panel(this.game.ui, 4.4, 0.42, (x, pn) => { x.fillStyle = '#26140f'; rrect(x, 0, 0, pn.cw, pn.ch, 40); x.fill(); x.strokeStyle = '#e9c25c'; x.lineWidth = 10; rrect(x, 6, 6, pn.cw - 12, pn.ch - 12, 34); x.stroke(); x.fillStyle = '#f7e7cf'; x.font = `700 ${pn.ch * 0.62}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('RED CANYON RING', pn.cw / 2, pn.ch / 2 + 4); }, { px: 300 });
      s.mesh.position.set(cx + Math.sin(yaw + f) * 0.27, 4.42, cz + Math.cos(yaw + f) * 0.27); s.mesh.rotation.y = yaw + f;
      this.fair.root.add(s.mesh);
    }
  }
  _garage(k, M, p) {
    const G = GARAGE, cx = G.cx, x1 = G.x1, x0 = G.x0, w = x1 - x0, zs = 6.75, g = this.game;
    // terrazzo floor with a teal border, gold bay lines and a sunburst inlay at the door
    k.box(w + 0.6, 0.03, 12.6, [cx, 0.02, 0], 0xead2b0, { ground: false });
    for (const z of [-6.2, 6.2]) k.box(w + 0.6, 0.032, 0.25, [cx, 0.022, z], p.teal, { ground: false });
    for (const z of [-5.2, -2.6, 0, 2.6, 5.2]) k.box(3.6, 0.034, 0.07, [G.kartX + 0.3, 0.024, z], p.gold, { ground: false });
    for (let i = 0; i < 9; i++) { const a = -1.2 + i * 0.3; k.box(0.06, 0.034, 1.6, [x1 - 0.5 - Math.cos(a) * 0.8, 0.024, Math.sin(a) * 0.8], p.gold, { rot: [0, Math.PI / 2 + a, 0], ground: false }); }
    // columns: teal shafts on cream bases, gold capitals
    for (const x of [x1 - 0.2, cx, x0 + 0.2]) for (const z of [-zs, zs]) {
      k.box(0.8, 0.3, 0.8, [x, 0.15, z], p.cream); k.box(0.5, 3.1, 0.5, [x, 1.85, z], p.teal, { collide: true });
      k.box(0.7, 0.18, 0.7, [x, 3.45, z], p.cream); k.box(0.06, 2.6, 0.52, [x, 1.9, z], p.gold);
    }
    // the stepped roof
    k.box(w + 1.0, 0.3, 14.4, [cx, 3.68, 0], p.cream); k.box(w + 1.2, 0.18, 14.6, [cx, 3.46, 0], p.teal); k.box(w + 1.3, 0.07, 14.7, [cx, 3.57, 0], p.gold);
    k.box(w - 2.2, 0.26, 11, [cx, 3.96, 0], p.cream); k.box(w - 5, 0.22, 7.6, [cx, 4.2, 0], p.teal);
    k.box(0.08, 0.06, 12.8, [x1 + 0.55, 3.34, 0], p.bulb, { glow: true }); k.box(0.08, 0.06, 12.8, [x0 - 0.55, 3.34, 0], p.bulb, { glow: true });
    // a crest over the door with a sunburst, facing the plaza
    k.box(0.3, 1.5, 5.2, [x1 + 0.45, 4.5, 0], p.cream);
    k.cyl(1.0, 1.0, 0.12, [x1 + 0.64, 4.2, 0], p.gold, { rot: [0, 0, Math.PI / 2], seg: 20 });
    for (let i = 0; i < 9; i++) { const a = -1.25 + i * 0.3125; k.box(0.06, 1.0, 0.08, [x1 + 0.66, 4.2 + Math.cos(a) * 1.25, Math.sin(a) * 1.25], p.gold, { rot: [a, 0, 0] }); }
    // gold bollards at the door (people walk between them; karts stop short of them)
    for (let z = -5.6; z <= 5.61; z += 1.6) { k.cyl(0.08, 0.09, 0.62, [x1 + 0.25, 0.31, z], p.gold, { seg: 8 }); k.sphere(0.09, [x1 + 0.25, 0.66, z], p.bulb, { glow: true, seg: 8 }); }
    // the promenade from the walkers' ring path, chevrons pointing to the garage
    const pl = PATH.x1 - PATH.x0, pm = (PATH.x1 + PATH.x0) / 2;
    k.box(pl, 0.02, PATH.half * 2, [pm, 0.016, 0], 0xf0dcc0, { ground: false });
    for (const z of [-PATH.half, PATH.half]) k.box(pl, 0.024, 0.1, [pm, 0.018, z], p.gold, { ground: false });
    for (let x = PATH.x1 - 2; x > PATH.x0 + 1; x -= 4) for (const sg of [-1, 1]) k.box(0.7, 0.026, 0.12, [x - 0.22, 0.02, sg * 0.22], p.teal, { rot: [0, sg * 0.9, 0], ground: false });
    // a signpost where the promenade starts, and the Kart Club board at the door
    k.cyl(0.05, 0.06, 2.2, [PATH.x1 - 0.5, 1.1, 1.9], p.post, { seg: 8 });
    const post = new Panel(g.ui, 1.1, 0.34, (x, pn) => { x.fillStyle = '#26140f'; rrect(x, 0, 0, pn.cw, pn.ch, 30); x.fill(); x.strokeStyle = '#e9c25c'; x.lineWidth = 8; rrect(x, 5, 5, pn.cw - 10, pn.ch - 10, 26); x.stroke(); x.fillStyle = '#f7e7cf'; x.font = `700 ${pn.ch * 0.5}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('GO-KARTS  ›', pn.cw / 2, pn.ch / 2 + 3); }, { px: 400 });
    post.mesh.position.set(PATH.x1 - 0.5, 2.0, 1.9); post.mesh.rotation.y = Math.PI / 2; this.fair.root.add(post.mesh);
    k.cyl(0.05, 0.06, 1.0, [x1 + 0.9, 0.5, 3.6], p.post, { seg: 8 });
    this.sign = g.ui.add(new Panel(g.ui, 1.3, 1.1, (x, pn) => this._drawSign(x, pn), { px: 400 }));
    this.sign.mesh.position.set(x1 + 0.9, 1.45, 3.6); this.sign.mesh.rotation.y = Math.PI / 2;
    this.fair.root.add(this.sign.mesh);
  }
  _drawSign(x, pn) {
    const g = this.game, P = g.activePlayer, W = pn.cw, H = pn.ch, st = P?.stats?.kart, rec = g.profiles?.global?.kartRecord, steps = P?.settings?.kartTurns === 'steps';
    x.fillStyle = '#26140f'; rrect(x, 0, 0, W, H, 34); x.fill();
    x.save(); x.globalAlpha = 0.18; x.strokeStyle = '#e9c25c'; x.lineWidth = 3; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI; x.beginPath(); x.moveTo(W / 2, 0); x.lineTo(W / 2 + Math.cos(a) * W * 0.6, Math.sin(a) * 80); x.stroke(); } x.restore();
    x.strokeStyle = '#e9c25c'; x.lineWidth = 8; rrect(x, 5, 5, W - 10, H - 10, 30); x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#f7e7cf';
    x.font = `700 50px ${FONT}`; x.fillText('Kart Club', W / 2, 58);
    x.font = `500 25px ${FONT}`; x.fillStyle = '#cfae92';
    x.fillText('Grab a kart\'s wheel to drive. B or Y gets you out.', W / 2, 108);
    x.fillText('Cross the gold arch to start a lap.', W / 2, 140);
    x.fillStyle = '#f7e7cf'; x.font = `700 32px ${FONT}`;
    x.fillText(`${P?.name || 'You'}: best lap ${fmt(st?.best)}`, W / 2, 196);
    x.font = `500 26px ${FONT}`; x.fillStyle = '#cfae92';
    x.fillText(rec ? `Headset record: ${fmt(rec.t)} by ${rec.name}` : 'No laps yet: set the first record!', W / 2, 236);
    x.fillText('Turning in the kart:', W / 2, 290);
    const b = (id, label, on, bx, cb) => { const hv = pn.button(id, bx, 316, 230, 80, cb); x.fillStyle = on ? '#55c6bc' : hv ? '#4a2a1f' : '#361f17'; rrect(x, bx, 316, 230, 80, 24); x.fill(); x.lineWidth = hv ? 6 : 3; x.strokeStyle = on ? '#55c6bc' : '#6e3f2b'; x.stroke(); x.fillStyle = on ? '#26140f' : '#f7e7cf'; x.font = `700 30px ${FONT}`; x.fillText(label, bx + 115, 356); };
    const set = v => { if (!P) return; P.settings.kartTurns = v; g.profiles?.save?.(); pn.redraw(); };
    b('smooth', 'Smooth', !steps, W / 2 - 240, () => set('smooth'));
    b('steps', 'Comfort steps', steps, W / 2 + 10, () => set('steps'));
    x.font = `500 21px ${FONT}`; x.fillStyle = '#cfae92';
    x.fillText(steps ? 'The view turns in small steps behind a blink.' : 'The view turns smoothly and gently.', W / 2, 420);
  }
  _drawDash(x, pn) {
    const d = this.drv, W = pn.cw, H = pn.ch;
    x.clearRect(0, 0, W, H);
    x.fillStyle = '#1a0f0c'; rrect(x, 0, 0, W, H, 40); x.fill(); x.strokeStyle = '#e9c25c'; x.lineWidth = 10; rrect(x, 5, 5, W - 10, H - 10, 34); x.stroke();
    if (!d) return;
    const k = d.kart, st = this.game.activePlayer?.stats?.kart, kmh = Math.round(Math.abs(k.v) * 3.6);
    x.textBaseline = 'middle';
    if (d.hint && !d.lap.on) {
      x.textAlign = 'center'; x.fillStyle = '#f7e7cf'; x.font = `600 ${H * 0.16}px ${FONT}`;
      const words = d.hint.split(' '), mid = Math.ceil(words.length / 2);
      x.fillText(words.slice(0, mid).join(' '), W / 2, H * 0.36); x.fillText(words.slice(mid).join(' '), W / 2, H * 0.62);
      x.fillStyle = '#55c6bc'; x.font = `700 ${H * 0.14}px ${FONT}`; x.fillText(`${kmh} km/h`, W / 2, H * 0.85);
      return;
    }
    x.textAlign = 'left'; x.fillStyle = '#f7e7cf'; x.font = `700 ${H * 0.48}px ${FONT}`;
    x.fillText(d.lap.on ? fmt(d.lap.time) : '--:--', W * 0.07, H * 0.42);
    x.font = `600 ${H * 0.17}px ${FONT}`; x.fillStyle = '#e9c25c';
    x.fillText(`BEST ${fmt(st?.best)}${d.last ? `   LAST ${fmt(d.last)}` : ''}`, W * 0.07, H * 0.8);
    x.textAlign = 'right'; x.fillStyle = '#55c6bc'; x.font = `700 ${H * 0.34}px ${FONT}`; x.fillText(String(kmh), W * 0.93, H * 0.4);
    x.font = `600 ${H * 0.14}px ${FONT}`; x.fillText('km/h', W * 0.93, H * 0.7);
  }
}

// ------------------------------------------------------------------ geometry
const _col = new THREE.Color();
// One merged geometry from flat-coloured triangles (roads, kerbs, rails): position, normal, colour.
class Mesher {
  constructor() { this.p = []; this.n = []; this.c = []; }
  tri(a, b, c, color) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    _col.set(color);
    for (const q of [a, b, c]) { this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz); this.c.push(_col.r, _col.g, _col.b); }
  }
  // a flat quad, always facing up
  flat(a, b, c, d, color) {
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (ny >= 0) { this.tri(a, b, c, color); this.tri(a, c, d, color); } else { this.tri(a, c, b, color); this.tri(a, d, c, color); }
  }
  // an upright quad from a to b (on the ground), from height y0 to y1, facing the direction face [x, z]
  wall(a, b, y1, color, face, y0 = null) {
    const lo = y0 ?? Math.min(a[1], b[1]), A = [a[0], lo, a[2]], B = [b[0], lo, b[2]], C = [b[0], y1, b[2]], D = [a[0], y1, a[2]];
    const nx = (B[2] - A[2]), nz = -(B[0] - A[0]);   // the normal of A,B,C winding (right-hand, viewed from outside)
    if (nx * face[0] + nz * face[1] >= 0) { this.tri(A, C, B, color); this.tri(A, D, C, color); } else { this.tri(A, B, C, color); this.tri(A, C, D, color); }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}
function lamp(k, q, p, CREAM, GOLD, TEAL) {
  const [x, , z] = q;
  k.box(0.5, 0.3, 0.5, [x, 0.15, z], CREAM);
  k.cyl(0.09, 0.12, 4.0, [x, 2.2, z], CREAM, { seg: 8 });
  for (const y of [1.2, 3.0]) k.cyl(0.14, 0.14, 0.07, [x, y, z], GOLD, { seg: 10 });
  k.cyl(0.18, 0.23, 0.12, [x, 4.22, z], TEAL, { seg: 10 });
  k.sphere(0.24, [x, 4.5, z], p.bulb, { glow: true, seg: 10 });
  k.cone(0.07, 0.3, [x, 4.88, z], GOLD, { seg: 6 });
}
// A kart from painted pieces, one geometry (forward is -z; the seat is at the middle).
function kartGeometry(pt, { driver = false, wheel = false } = {}) {
  const B = pt.body, T = pt.trim, C = 0xd8dcdf, D = 0x2a2226, CR = 0xf3e2c0, SEAT = 0x6a2a24, GOLD = 0xe8b84a, GLASS = 0xc8e6e0;
  const L = [];
  const box = (w, h, d, c, pos, rot, o = {}) => L.push({ g: new THREE.BoxGeometry(w, h, d), c, p: pos, r: rot, ...o });
  const cyl = (rt, rb, h, c, pos, rot, o = {}) => L.push({ g: new THREE.CylinderGeometry(rt, rb, h, o.seg || 14), c, p: pos, r: rot, ...o });
  const sph = (r, c, pos, s, o = {}) => L.push({ g: new THREE.SphereGeometry(r, o.seg || 14, 10), c, p: pos, s, ...o });
  box(1.2, 0.1, 2.3, D, [0, 0.2, 0]);
  for (const sx of [-1, 1]) {
    box(0.18, 0.32, 1.7, B, [sx * 0.56, 0.42, 0.02]);
    box(0.19, 0.05, 1.6, T, [sx * 0.56, 0.6, 0.02]);
    cyl(0.03, 0.03, 1.5, C, [sx * 0.56, 0.645, 0.05], [Math.PI / 2, 0, 0], { seg: 8 });
    box(0.19, 0.03, 0.5, GOLD, [sx * 0.56, 0.47, -0.4], [0, 0, 0]);
  }
  // cowl and dash in front of you, the hood and the round nose beyond
  box(0.98, 0.3, 0.42, B, [0, 0.66, -0.56]);
  cyl(0.025, 0.025, 0.98, C, [0, 0.815, -0.355], [0, 0, Math.PI / 2], { seg: 8 });
  box(0.9, 0.26, 0.6, B, [0, 0.5, -1.02]);
  sph(0.45, B, [0, 0.47, -1.25], [1, 0.45, 0.62]);
  box(0.14, 0.02, 0.95, T, [0, 0.635, -0.98]);
  for (const sx of [-1, 1]) box(0.05, 0.02, 0.36, GOLD, [sx * 0.2, 0.636, -1.02], [0, sx * 0.45, 0]);
  box(0.5, 0.14, 0.04, C, [0, 0.43, -1.53]);
  for (const sx of [-1, 1]) sph(0.09, CR, [sx * 0.34, 0.6, -1.3], null, { glow: true, seg: 10 });
  cyl(0.035, 0.035, 1.15, C, [0, 0.3, -1.55], [0, 0, Math.PI / 2], { seg: 8 });
  // a low split windscreen in a chrome frame (its top is well below your eyes)
  for (const sx of [-1, 1]) { box(0.42, 0.16, 0.012, GLASS, [sx * 0.22, 0.9, -0.74], [-0.5, sx * 0.3, 0]); box(0.44, 0.02, 0.02, C, [sx * 0.22, 0.98, -0.78], [-0.5, sx * 0.3, 0]); }
  // the timer's binnacle and two gauges
  box(0.34, 0.14, 0.07, D, [0, 0.9, -0.6], [-0.4, 0, 0]);
  for (const sx of [-1, 1]) { cyl(0.058, 0.058, 0.015, GOLD, [sx * 0.3, 0.7, -0.352], [Math.PI / 2, 0, 0], { seg: 16 }); cyl(0.05, 0.05, 0.02, CR, [sx * 0.3, 0.7, -0.345], [Math.PI / 2, 0, 0], { seg: 16 }); }
  // the seat, the engine deck, tail fins, exhausts
  box(0.58, 0.12, 0.5, SEAT, [0, 0.34, 0.28]);
  box(0.58, 0.66, 0.12, SEAT, [0, 0.66, 0.56], [0.2, 0, 0]);
  box(0.6, 0.04, 0.14, GOLD, [0, 0.99, 0.62], [0.2, 0, 0]);
  box(1.0, 0.32, 0.55, B, [0, 0.46, 0.97]);
  for (const sx of [-1, 1]) { box(0.05, 0.42, 0.55, T, [sx * 0.44, 0.76, 1.0], [-0.25, 0, 0]); cyl(0.05, 0.06, 0.45, C, [sx * 0.28, 0.38, 1.32], [Math.PI / 2, 0, 0], { seg: 10 }); sph(0.06, 0xff6a4a, [sx * 0.32, 0.5, 1.25], null, { glow: true, seg: 8 }); }
  cyl(0.035, 0.035, 1.05, C, [0, 0.3, 1.3], [0, 0, Math.PI / 2], { seg: 8 });
  // whitewall wheels with chrome hubs
  for (const sx of [-1, 1]) for (const z of [-0.8, 0.8]) {
    cyl(0.24, 0.24, 0.2, D, [sx * 0.7, 0.24, z], [0, 0, Math.PI / 2], { seg: 18 });
    cyl(0.18, 0.18, 0.21, CR, [sx * 0.7, 0.24, z], [0, 0, Math.PI / 2], { seg: 16 });
    cyl(0.1, 0.1, 0.22, C, [sx * 0.7, 0.24, z], [0, 0, Math.PI / 2], { seg: 12 });
  }
  if (wheel === 'merged' || driver) for (const part of wheelParts()) { part.p = part.p || [0, 0, 0]; L.push({ ...part, world: true }); }
  if (driver) {
    box(0.4, 0.42, 0.26, T, [0, 0.62, 0.25]);
    sph(0.12, 0xe0a882, [0, 0.97, 0.22]);
    sph(0.14, B, [0, 1.03, 0.24], [1, 0.85, 1.05]);
    box(0.22, 0.05, 0.04, C, [0, 0.99, 0.11]);
    box(0.36, 0.08, 0.06, CR, [0, 0.83, 0.18]);
    for (const sx of [-1, 1]) cyl(0.04, 0.04, 0.52, T, [sx * 0.17, 0.77, -0.02], [Math.PI / 2 - 0.1, 0, 0], { seg: 8 });
  }
  return mergeGeometries(L.map(it => {
    const g = it.g.index ? it.g.toNonIndexed() : it.g;
    const m = new THREE.Matrix4().compose(new V3(...(it.p || [0, 0, 0])), new Q().setFromEuler(new THREE.Euler(...(it.r || [0, 0, 0]), 'YXZ')), it.s ? new V3(...it.s) : new V3(1, 1, 1));
    g.applyMatrix4(m);
    if (it.world) g.applyMatrix4(new THREE.Matrix4().compose(new V3(...WHEEL_AT), new Q().setFromEuler(new THREE.Euler(-TILT, 0, 0, 'XYZ')), new V3(1, 1, 1)));
    paint(g, it.c, { ground: false, emissive: !!it.glow });
    g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(it.glow ? 1 : 0), 1));
    return g;
  }), false);
}
// The steering wheel in its own frame (its face is the XY plane, facing +z toward you).
function wheelParts() {
  const C = 0xd8dcdf, WOOD = 0x6a3a22, GOLD = 0xe8b84a;
  return [
    { g: new THREE.TorusGeometry(WHEEL_R, 0.018, 8, 28), c: WOOD },
    { g: new THREE.BoxGeometry(WHEEL_R * 2 - 0.02, 0.018, 0.012), c: C },
    { g: new THREE.BoxGeometry(0.018, WHEEL_R - 0.01, 0.012), c: C, p: [0, -WHEEL_R / 2, 0] },
    { g: new THREE.CylinderGeometry(0.036, 0.036, 0.03, 14), c: GOLD, r: [Math.PI / 2, 0, 0] },
  ];
}
function wheelGeometry() {
  return mergeGeometries(wheelParts().map(it => {
    const g = it.g.index ? it.g.toNonIndexed() : it.g;
    g.applyMatrix4(new THREE.Matrix4().compose(new V3(...(it.p || [0, 0, 0])), new Q().setFromEuler(new THREE.Euler(...(it.r || [0, 0, 0]), 'YXZ')), new V3(1, 1, 1)));
    paint(g, it.c, { ground: false });
    g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(0), 1));
    return g;
  }), false);
}
export { kartGeometry, wheelGeometry };

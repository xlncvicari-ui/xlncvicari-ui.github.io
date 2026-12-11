// SINGING BOWL: bronze singing bowls on round cushions on a low tea table, a wooden striker on its rest in front.
// Pick up the striker (grip or trigger), tap the glowing bowl once to wake it, then rub its rim with the striker's
// padded end in steady circles, round and round: the bowl starts to sing. A soft ring round the bowl shows how strong
// the tone is, and two faint lines mark the target band. Keep the tone inside the band until the bowl's dots are all
// lit. Rub too fast or in jerks and the striker chatters on the rim (a rattle): the song falls apart.
// Real-life trick (singing bowls): it is all even speed and even pressure. Strike once to get it going, then circle at
// about one turn a second for a medium bowl, slower for a big one, quicker for a small one, never speeding up to chase
// the sound. The sound builds slowly and keeps ringing a moment after you lift off.
// Here: the tone follows how fast your striker's tip goes round the rim (in turns a second), against the bowl's own
// best speed; it builds and fades over about a second, so you steer it, you can't jump it. Rub before tapping and the
// bowl stays silent. Every bowl's numbers are painted by its size, nothing changes between turns.
// Points: each bowl is worth an equal share of 99, by how much of its hold time you filled (the hold drains a little slower
// than it fills while you're out of the band). ACE: every bowl held through its whole hold time (all its dots lit) without a
// single rattle.
// Layouts: One Bowl (a big-voiced medium bowl, a long hold), Two Bowls (two the same, one after the other), Three Sizes
// (big, medium, small: each wants its own rubbing speed).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { ZenDecor } from './zen-decor.js';

const STAND = 0.35;
const TY = 0.74, TZ = STAND - 0.6;           // table top, table centre z
const TIP = new V3(0, 0, -0.19);             // the padded end of the striker, in its own frame (grip at the origin)
const RATTLE = 1.45;                         // tone = rubbing speed / the bowl's best speed; rattle above this
const JERK = 0.5, BUILD = 1.0, FADE = 2.2;   // how uneven is too uneven; tone builds and fades (s)
const GRACE = 0.35, DOTS = 12, DRAIN = 0.6;   // the hold drains at 0.6x while you're out of the band
// bowls: x, rim radius, height, best speed (turns a second), voice (Hz)
const LAYOUTS = [
  { name: 'One Bowl', need: 10, band: 0.11, pow: 1.4, bowls: [[0, 0.11, 0.085, 0.85, 196]] },
  { name: 'Two Bowls', need: 6.5, band: 0.12, pow: 2, bowls: [[-0.17, 0.1, 0.08, 0.9, 220], [0.17, 0.1, 0.08, 0.9, 247]] },
  { name: 'Three Sizes', need: 4, band: 0.12, pow: 2, bowls: [[-0.25, 0.13, 0.1, 0.65, 147], [0, 0.1, 0.08, 0.9, 220], [0.23, 0.075, 0.062, 1.2, 330]] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// scripted players: speed off the bowl's best (fraction), a slow sway in speed, how far the tip wanders off the rim (m),
// chance per bowl of speeding up to chase the sound, how much they learn a new bowl's speed (0..1), how quickly they
// correct their speed when they see the ring leave the band (per second)
const BOT = { bias: [0.3, 0.18, 0.07], sway: [0.22, 0.15, 0.065], wander: [0.016, 0.01, 0.005], chase: [0.5, 0.15, 0.03], learn: [0.2, 0.6, 0.9], fix: [0.12, 0.3, 0.55] };

export default class SingingBowl extends Booth {
  static info = {
    id: 'singbowl', name: 'Singing Bowl', icon: 'bowl',
    how: 'Tap the bowl once, then rub its rim in slow, steady circles. Keep the tone ring inside the band.', ace: 'Every bowl held through its whole song, unbroken',
    tip: 'Even speed, even pressure. Never speed up to chase the sound.',
    items: 1, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    const sand = p.sand ?? p.cream, stone = p.stone ?? p.metal, bronze = new THREE.Color(p.gold).lerp(new THREE.Color(p.wood), 0.45).getHex();
    const dark = c => new THREE.Color(c).multiplyScalar(0.85).getHex();
    const zd = new ZenDecor(this, 4101 + this.variant);
    // ---- a sand circle, a woven mat, the low table on four short legs, a stone lantern and a reed vase
    k.cyl(1.15, 1.18, 0.03, [0, 0.115, TZ + 0.1], sand, { seg: 40, ground: false });
    for (const r of [0.85, 0.97, 1.08]) k.torus(r, 0.005, [0, 0.131, TZ + 0.1], dark(sand), { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 3, ground: false });
    k.box(1.0, 0.04, 0.5, [0, TY - 0.02, TZ], p.wood, { collide: true, mat: 'wood' });
    k.box(1.04, 0.012, 0.54, [0, TY - 0.046, TZ], dark(p.wood), {});
    for (const [x, z] of [[-0.44, -0.2], [0.44, -0.2], [-0.44, 0.2], [0.44, 0.2]]) k.box(0.06, TY - 0.06, 0.06, [x, (TY - 0.06) / 2 + 0.13, TZ + z], dark(p.wood), {});
    k.box(0.9, 0.003, 0.08, [0, TY + 0.0015, TZ + 0.2], p.cloth1, { ground: false });   // a runner
    zd.toro(-0.85, TZ - 0.25, 0.9);
    k.cyl(0.05, 0.065, 0.2, [0.85, 0.23, TZ - 0.25], p.trim, { seg: 12 });
    for (let i = 0; i < 5; i++) k.cyl(0.004, 0.004, 0.55, [0.85 + (i - 2) * 0.012, 0.6, TZ - 0.25 + (i % 2) * 0.01], p.green, { seg: 4, rot: [0, 0, (i - 2) * 0.08] });
    // ---- round six: the zen garden behind (gate, raked sand, bamboo, the Jupiter window), trim on the table front
    zd.zenBack();
    zd.trim({ y: TY - 0.05, z: TZ + 0.262, x0: -0.48, x1: 0.48 });
    zd.stepStones([[-0.55, 0.3, 0.12], [0.6, 0.22, 0.1], [-0.95, -0.05, 0.09]]);
    // ---- the striker's rest: two little wooden forks at the front of the table, in the middle
    for (const s of [-1, 1]) k.box(0.02, 0.05, 0.02, [s * 0.05, TY + 0.025, TZ + 0.21], dark(p.wood), {});
    // ---- the bowls: a cushion, the bronze bowl (a lathe, open), its band lines and its hold dots
    this.bowls = L.bowls.map(([x, r, h, best, hz], i) => {
      const z = TZ - 0.02, rimY = TY + 0.045 + h;
      k.cyl(r + 0.035, r + 0.04, 0.045, [x, TY + 0.0225, z], i % 2 ? p.cloth2 : p.accent, { seg: 24 });
      k.torus(r + 0.035, 0.012, [x, TY + 0.04, z], dark(i % 2 ? p.cloth2 : p.accent), { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 5 });
      k.lathe([[r * 0.45, 0], [r * 0.75, 0.01], [r * 0.95, h * 0.45], [r, h * 0.85], [r - 0.004, h], [r - 0.009, h * 0.95], [r * 0.9, h * 0.5], [r * 0.4, 0.012]], [x, TY + 0.045, z], bronze, { seg: 32 });
      k.colCyl(r, h, [x, TY + 0.045 + h / 2, z], null, 'metal');
      for (const e of [1 - L.band, 1 + L.band]) k.torus(this.ringR(r, e), 0.0025, [x, rimY + 0.004, z], p.bulb2, { rot: [Math.PI / 2, 0, 0], seg: 40, tseg: 3, glow: true });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 5, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: p.bulb, transparent: true, opacity: 0, depthWrite: false }));
      ring.position.set(x, rimY + 0.004, z); this.root.add(ring);
      return { i, x, z, r, h, rimY, w0: best * 2 * Math.PI, hz, ring };
    });
    this.dotMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.007, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }), DOTS * this.bowls.length);
    this.dotMesh.frustumCulled = false;
    const m = new THREE.Matrix4();
    this.bowls.forEach((b, bi) => { for (let j = 0; j < DOTS; j++) { const a = Math.PI / 2 + (j + 0.5) / DOTS * Math.PI * 2; m.makeTranslation(b.x + Math.cos(a) * (b.r + 0.05), TY + 0.05, b.z + Math.sin(a) * (b.r + 0.05)); this.dotMesh.setMatrixAt(bi * DOTS + j, m); } });
    this.root.add(this.dotMesh);
    // the marker that floats over the bowl to play next
    this.marker = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.035, 10).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: p.bulb }));
    this.root.add(this.marker);
    this.cols = { dim: new THREE.Color(p.dark).lerp(new THREE.Color(p.cream), 0.4), lit: new THREE.Color(p.gold), done: new THREE.Color(p.bulb2) };
    this.t = 0;
    this._resetBowls();
  }
  ringR(r, e) { return r + 0.018 + 0.07 * clamp(e, 0, 1.6); }

  // ------------------------------------------------------------------ the striker (a tool)
  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.011, 0.013, 0.22, 10), color: p.wood, pos: [0, 0, -0.06], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.016, 0.016, 0.075, 12), color: p.cloth2, pos: [0, 0, -0.155], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.016, 12, 8), color: p.cloth2, pos: [0, 0, -0.193] },
      { geom: new THREE.TorusGeometry(0.012, 0.003, 4, 12), color: p.trim, pos: [0, 0, 0.04] },
      // round six: a lacquered collar where the pad starts, grain bands, a brass end cap and a little silk tassel
      { geom: new THREE.CylinderGeometry(0.0145, 0.0135, 0.012, 12), color: p.gold, pos: [0, 0, -0.113], rot: [Math.PI / 2, 0, 0] },
      ...[-0.07, -0.02, 0.01].map(z => ({ geom: new THREE.TorusGeometry(0.0123, 0.0012, 3, 12), color: new THREE.Color(p.wood).multiplyScalar(0.7).getHex(), pos: [0, 0, z] })),
      ...[-0.135, -0.16].map(z => ({ geom: new THREE.TorusGeometry(0.0162, 0.0016, 3, 14), color: p.accent, pos: [0, 0, z] })),
      { geom: new THREE.SphereGeometry(0.0125, 10, 6), color: p.gold, pos: [0, 0, 0.05], scale: [1, 1, 0.6] },
      { geom: new THREE.CylinderGeometry(0.0015, 0.0015, 0.04, 4), color: p.accent, pos: [0, -0.018, 0.058], rot: [0.3, 0, 0] },
      { geom: new THREE.ConeGeometry(0.006, 0.025, 6), color: p.accent, pos: [0, -0.045, 0.066], rot: [0.3, 0, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, TY + 0.06, TZ + 0.21], [{ type: 'capsule', r: 0.014, hh: 0.11, pos: new V3(0, 0, -0.07), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }], { mat: 'wood', mass: 0.12 });
    this.tool = this.item(t, { kind: 'striker', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.08 });
    return this.tool;
  }
  _buildTray() { return new THREE.Group(); }
  slotPos() { return this.kit.toWorld([0.06, TY + 0.055, TZ + 0.21]); }
  restQuat() { return this.kit.quatWorld([0, Math.PI / 2, 0]); }

  // ------------------------------------------------------------------ a turn
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this._resetBowls();
    this.detail = '';
  }
  _resetBowls() {
    this.cur = 0; this.ended = false; this.awarded = 0; this.rattles = 0; this.prevTip = null; this.lastSay = -9;
    for (const b of this.bowls) Object.assign(b, { awake: false, E: 0, hold: 0, best: 0, clock: 0, inBand: false, entered: false, out: 0, broken: false, done: false,
      phi: null, w: 0, wFast: 0, cool: 0, contact: false, ct: 0 });
    this._draw(0);
  }
  _tip(out = new V3()) {
    const it = this.tool, h = it.hand;
    if (it.state === 'held' && h) { const p = new V3(), q = new Q(); it._target(h, p, q); return out.copy(TIP).applyQuaternion(q).add(p).applyMatrix4(this.inv); }
    return out.copy(TIP).applyQuaternion(it.quaternion).add(it.position).applyMatrix4(this.inv);
  }

  tick(dt) {
    this.t += dt;
    const it = this.tool, held = it.state === 'held' && it.hand, play = this.state === 'play' && !this.ended;
    const tip = this._tip(), prev = this.prevTip;
    this.prevTip = held ? tip.clone() : null;
    const b = this.bowls[this.cur];
    if (play && b && held) {
      const rho = Math.hypot(tip.x - b.x, tip.z - b.z), dy = tip.y - b.rimY;
      // a tap: the tip comes into the bowl's side fast
      if (prev) {
        const pr = Math.hypot(prev.x - b.x, prev.z - b.z), sp = tip.distanceTo(prev) / Math.max(dt, 1e-3);
        if (pr > b.r + 0.004 && rho <= b.r + 0.004 && dy < 0.01 && dy > -b.h && sp > 0.45) this._tap(b, sp, it.hand);
      }
      b.contact = b.awake && rho > b.r - 0.025 && rho < b.r + 0.03 && dy > -0.045 && dy < 0.02;
      if (b.contact) {
        const phi = Math.atan2(tip.z - b.z, tip.x - b.x);
        if (b.phi !== null) {
          const w = wrap(phi - b.phi) / Math.max(dt, 1e-3);
          b.w += (w - b.w) * clamp(dt / 0.3, 0, 1);
          b.wFast += (w - b.wFast) * clamp(dt / 0.06, 0, 1);
        }
        b.phi = phi; b.ct += dt;
      } else { b.phi = null; b.ct = 0; b.w *= Math.exp(-dt / 0.3); b.wFast = b.w; }
    }
    if (play && b) this._bowl(b, dt);
    this._draw(dt);
    this._voice();
  }
  idleTick(dt) { this.t += dt; this._draw(dt); this._voice(); }

  _tap(b, sp, h) {
    h.pulse(0.6, 40);
    this.game.audio?.play('bell', { pos: this.kit.toWorld([b.x, b.rimY, b.z]), strength: clamp(sp / 2, 0.3, 0.8) });
    if (!b.awake) { b.awake = true; b.E = Math.max(b.E, 0.4); this.log.push({ ev: 'tap', bowl: b.i, t: +this.turnTime.toFixed(2) }); }
  }

  // the tone, the band, the hold clock and the rattle for the bowl being played
  _bowl(b, dt) {
    if (!b.awake) {
      if (b.contact === false && this.prevTip && Math.hypot(this.prevTip.x - b.x, this.prevTip.z - b.z) < b.r + 0.02 && this.prevTip.y > b.rimY - 0.04 && this.t - this.lastSay > 3) {
        this.lastSay = this.t; this.game.fx?.say?.('Tap it once first', this.kit.toWorld([b.x, b.rimY + 0.2, b.z]));
      }
      return;
    }
    b.clock += dt;
    const r = Math.abs(b.w) / b.w0;
    if (b.cool > 0) b.cool -= dt;
    else if (b.contact && b.ct > 0.6 && (r > RATTLE || Math.abs(b.wFast - b.w) / b.w0 > JERK) && b.E > 0.15) this._rattle(b);
    const target = b.contact && b.cool <= 0 ? Math.min(r, 1.6) : 0;
    b.E += (target - b.E) * clamp(dt / (target > b.E ? BUILD : FADE), 0, 1);
    const inBand = Math.abs(b.E - 1) <= this.L.band;
    if (inBand) { b.hold += dt; b.entered = true; b.out = 0; }
    else { b.hold = Math.max(0, b.hold - DRAIN * dt); if (b.entered) { b.out += dt; if (b.out > GRACE && !b.broken) { b.broken = true; this.log.push({ ev: 'break', bowl: b.i, t: +this.turnTime.toFixed(2) }); } } }
    if (inBand !== b.inBand && this.tool.hand) this.tool.hand.pulse(inBand ? 0.2 : 0.1, 25);
    b.inBand = inBand;
    b.best = Math.max(b.best, b.hold);
    if (b.hold >= this.L.need) this._next(b, true);
    else if (b.clock > this.L.need + 7) this._next(b, false);
  }
  _rattle(b) {
    b.cool = 0.7; b.E *= 0.45; b.broken = true; this.rattles++;
    const at = this.kit.toWorld([b.x, b.rimY + 0.05, b.z]);
    this.game.audio?.play('tick', { pos: at, strength: 0.9 });
    this.later(0.07, () => this.game.audio?.play('tick', { pos: at, strength: 0.7 }));
    this.later(0.15, () => this.game.audio?.play('tick', { pos: at, strength: 0.5 }));
    this.tool.hand?.pulse(0.7, 90);
    if (this.t - this.lastSay > 1.5) { this.lastSay = this.t; this.game.fx?.say?.('Rattle! Slower, steadier', at.clone().add(new V3(0, 0.15, 0))); }
    this.log.push({ ev: 'rattle', bowl: b.i, t: +this.turnTime.toFixed(2) });
  }
  _next(b, full) {
    b.done = true;
    const n = this.bowls.length, at = this.kit.toWorld([b.x, b.rimY + 0.15, b.z]);
    const total = Math.min(99, Math.round(99 * this.bowls.reduce((s, x) => s + Math.pow(Math.min(1, x.best / this.L.need), this.L.pow), 0) / n));
    if (total > this.awarded) this.award(total - this.awarded, full ? (b.broken ? 'sung' : 'pure') : '', at);
    this.awarded = Math.max(this.awarded, total);
    if (full) { this.game.fx?.burst?.('sparkle', at, this.pal.bulb2, 0.7); this.game.audio?.play('ding', { pos: at, strength: 0.5 }); }
    this.cur++;
    if (this.cur >= n) this._end();
    else this.game.fx?.say?.(n === 3 ? ['', 'Now the middle one: a little quicker', 'The small one: quicker still'][this.cur] : 'Now the next bowl', this.kit.toWorld([this.bowls[this.cur].x, 1.25, TZ]));
  }
  _end() {
    this.ended = true;
    const sung = this.bowls.filter(b => b.best >= this.L.need).length;
    this.detail = `${sung} of ${this.bowls.length} bowl${this.bowls.length > 1 ? 's' : ''} sung${this.rattles ? `, ${this.rattles} rattle${this.rattles > 1 ? 's' : ''}` : ''}`;
    if (this.bowls.every(b => b.best >= this.L.need) && !this.rattles) {
      this.makeAce(this.kit.toWorld([0, 1.3, TZ]));
      this.game.fx?.burst?.('sparkle', this.kit.toWorld([0, 1.0, TZ]), this.pal.gold);
      this.detail = 'A pure song! ' + this.detail;
    }
    this.later(1.2, () => this.clear());
  }

  // ------------------------------------------------------------------ drawing and the bowls' voices
  _draw(dt) {
    this.bowls.forEach((b, bi) => {
      const e = b.E, k = this.ringR(b.r, e);
      b.ring.scale.set(k, 1, k);
      b.ring.material.opacity = clamp(e * 0.8, 0, 0.75);
      b.ring.material.color.set(b.inBand ? this.pal.gold : this.pal.bulb2);
      b.ring.position.y = b.rimY + 0.004 + 0.002 * Math.sin(this.t * 14) * e;
      const lit = Math.floor(DOTS * Math.min(1, b.best / this.L.need));
      for (let j = 0; j < DOTS; j++) this.dotMesh.setColorAt(bi * DOTS + j, b.done && b.best >= this.L.need ? this.cols.done : j < lit ? this.cols.lit : this.cols.dim);
    });
    if (this.dotMesh.instanceColor) this.dotMesh.instanceColor.needsUpdate = true;
    const b = this.bowls[Math.min(this.cur, this.bowls.length - 1)];
    this.marker.visible = !this.ended && this.cur < this.bowls.length;
    this.marker.position.set(b.x, b.rimY + 0.12 + 0.015 * Math.sin(this.t * 2), b.z);
    void dt;
  }
  _voice() {
    const a = this.game.audio, c = a?.ctx;
    if (!c || c.state !== 'running' || !a.sfx) return;
    for (const b of this.bowls) {
      const want = b.awake && b.E > 0.02 && (this.state === 'play' || this.state === 'wrap');
      if (want && !b.osc) {
        const g = c.createGain(); g.gain.value = 0; g.connect(a.sfx);
        const o1 = c.createOscillator(), o2 = c.createOscillator(), o3 = c.createOscillator(), g2 = c.createGain();
        o1.frequency.value = b.hz; o2.frequency.value = b.hz * 1.004; o3.frequency.value = b.hz * 2.71; g2.gain.value = 0.25;
        o1.connect(g); o2.connect(g); o3.connect(g2).connect(g);
        for (const o of [o1, o2, o3]) o.start();
        b.osc = { g, os: [o1, o2, o3] };
      }
      if (b.osc) {
        const lvl = want ? 0.07 * Math.min(1.3, b.E) * Math.min(1.3, b.E) : 0;
        b.osc.g.gain.setTargetAtTime(lvl, c.currentTime, 0.08);
        if (!want && b.E < 0.02) this._mute(b);
      }
    }
  }
  _mute(b) { if (!b.osc) return; const o = b.osc; b.osc = null; try { o.g.gain.setTargetAtTime(0, o.g.context.currentTime, 0.1); setTimeout(() => { for (const x of o.os) { try { x.stop(); } catch { } } try { o.g.disconnect(); } catch { } }, 600); } catch { } }
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  dispose() { for (const b of this.bowls) this._mute(b); super.dispose(); }
  aimTargets() { const b = this.bowls[Math.min(this.cur, this.bowls.length - 1)]; return [this.kit.toWorld([b.x, b.rimY, b.z])]; }

  // ------------------------------------------------------------------ a scripted player
  // Picks up the striker, taps the bowl from the front, sets the padded end on the rim and circles it. Their speed is a
  // little off the bowl's best (less so for a practised player, who also learns each bowl), sways slowly, and the tip
  // wanders off the rim now and then; a young player sometimes speeds up to chase the sound.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const q = this.kit.quatWorld([-0.95, 0, 0]);               // the striker held pointing down and forward
    const tipOff = TIP.clone().applyQuaternion(q);
    const handAt = local => this.kit.toWorld(local).sub(tipOff);
    await d.grab(side, this.tool, this.kit.toWorld([0.15 * (this.side || 1), 1.05, STAND - 0.2]));
    let habit = g() * P.bias;                                  // a player's own sense of "steady"
    while (alive() && this.cur < this.bowls.length) {
      const b = this.bowls[this.cur], bi = this.cur;
      // a new size: hands keep the last bowl's speed until they learn this one
      const carry = bi ? (this.bowls[bi - 1].w0 / b.w0 - 1) * (1 - P.learn) * 0.6 : 0;
      const err = carry + habit * (1 - P.learn) + g() * P.bias * 0.7, chase = rnd() < P.chase, ph = rnd() * 6.3, wf = 0.5 + rnd() * 0.5;
      const front = Math.PI / 2;                               // the side of the bowl facing you
      const out = (rr, y, a = front) => new V3(b.x + Math.cos(a) * rr, y, b.z + Math.sin(a) * rr);
      await d.move(side, handAt(out(b.r + 0.07, b.rimY - 0.03)), 0.6, q);
      await d.move(side, handAt(out(b.r - 0.006, b.rimY - 0.03)), 0.07, q);       // tap
      await d.move(side, handAt(out(b.r + 0.006, b.rimY - 0.012)), 0.35, q);
      let phi = front, w = 0, fix = 0;
      await d.custom(side, (h, t, dt) => {
        if (!alive() || this.cur !== bi) return true;
        // listening: when the ring is out of the band they ease their speed back toward it
        if (t > 2 && Math.abs(b.E - 1) > this.L.band) fix -= (b.E - 1) * P.fix * dt;
        const want = b.w0 * (1 + err + fix + P.sway * Math.sin(wf * t + ph) + (chase && t > 2.5 ? 0.35 * Math.min(1, (t - 2.5) / 2) : 0));
        w += (want - w) * clamp(dt / 0.5, 0, 1);
        phi -= w * dt;
        const rr = b.r + 0.006 + P.wander * Math.sin(1.3 * t + ph * 2) + P.wander * 0.6 * Math.sin(3.1 * t);
        h.pos.copy(handAt(out(rr, b.rimY - 0.012 + P.wander * 0.5 * Math.sin(2.2 * t + ph), phi))); h.quat.copy(q);
        h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        return false;
      });
      habit *= 0.7;
    }
  }
}

// BREATH ORB: a soft glowing orb rests in a stone bowl in front of you. Bring both hands to it, one either side, as if
// holding a ball of light: it rises between your hands and begins to breathe, slowly growing (breathe in) and
// shrinking (breathe out) to a calm rhythm, with pauses on some layouts. Follow its surface with your hands, moving
// them apart and together as it breathes. The closer your hands stay to its surface, the warmer it glows.
// Real-life trick (paced breathing, as in tai chi and meditation apps): a long, slow out-breath calms you, and the
// way to follow a rhythm is to feel it coming, not to chase it. Move with the orb as it starts to change, smoothly,
// not in jerks after it.
// Here: the orb's radius goes from 9 to 21 cm and back on a smooth (eased) curve. Every frame the game measures how far
// your hands' half-spacing is from the orb's radius, and that both hands are round the orb (their midpoint within
// 12 cm of its middle; the orb drifts gently to follow your hands). Within 6 mm is a perfect match, and the match
// falls to nothing at 4 cm off. Your score is the average match over the whole session (about 30 s, starting when both
// hands first rest on the orb). Nothing to throw, nothing random.
// Points: a 25% match or less is 0 and a 95% match is 99, in a straight line between. ACE: a 95% match or better.
// Layouts (our own names): Ocean Breath (in 4 s, out 6 s, three times), Square Breath (in 4, hold 4, out 4, hold 4,
// twice), Moon Breath (in 5, hold 3, out 7, twice).
import { THREE, V3, clamp } from '../core/util.js';
import { Kit } from '../core/kit.js';
import { Booth } from './base.js';

const R_MIN = 0.09, R_MAX = 0.21, PERFECT = 0.006, TOL = 0.04, MID = 0.12, ORB_Y = 1.2;
const LO = 0.25, HI = 0.95;                                    // match share for 0 points and for the ACE (99 just under it)
// phases: [kind, seconds] with kind 'in' | 'out' | 'hold'
const LAYOUTS = [
  { name: 'Ocean Breath', phases: [['in', 4], ['out', 6]], cycles: 3 },
  { name: 'Square Breath', phases: [['in', 4], ['hold', 4], ['out', 4], ['hold', 4]], cycles: 2 },
  { name: 'Moon Breath', phases: [['in', 5], ['hold', 3], ['out', 7]], cycles: 2 },
];
const SAY = { in: 'Breathe in...', out: 'And out...', hold: 'Hold...' };
const ease = k => 0.5 - 0.5 * Math.cos(Math.PI * clamp(k, 0, 1));
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: how late they follow (s), how far off their sense of the size is (share), hand wobble (m), how
// often their attention drifts (per s) and how far (m)
const BOT = { lag: [0.8, 0.46, 0.2], scale: [0.2, 0.085, 0.045], wob: [0.015, 0.008, 0.004], drift: [0.12, 0.035, 0.006], driftM: [0.04, 0.025, 0.012] };

export default class BreathOrb extends Booth {
  static info = {
    id: 'breathorb', name: 'Breath Orb', icon: 'orb',
    how: 'Hold the orb between your hands and follow it as it breathes in and out.', ace: 'A 95% match or better',
    items: 0, shell: { w: 2.4, d: 2.0, walls: false, back: false, counter: false }, wrap: 1.6,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const sand = p.sand ?? p.cream, stone = p.stone ?? p.metal;
    this.cycleT = L.phases.reduce((s, x) => s + x[1], 0);
    this.total = this.cycleT * L.cycles;
    // raked sand in rings round the bowl, three stones, low lanterns that light one by one as the breaths go by
    k.box(2.3, 0.02, 1.9, [0, 0.11, -0.4], sand, { ground: false });
    for (let i = 0; i < 6; i++) k.torus(0.45 + i * 0.13, 0.005, [0, 0.122, 0.2], new THREE.Color(sand).multiplyScalar(0.9).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 3, ground: false });
    for (const [x, z, s] of [[0.85, -0.9, 0.12], [0.98, -0.75, 0.07], [-0.9, -0.85, 0.1]]) k.sphere(s, [x, 0.12 + s * 0.35, z], stone, { seg: 12, scale: [1.3, 0.6, 1.1] });
    this.beads = [];
    const n = L.cycles;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 0.32, z = -0.95;
      k.cyl(0.06, 0.07, 0.3, [x, 0.27, z], stone, { seg: 8 });
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ color: p.dark }));
      m.position.set(x, 0.48, z); this.root.add(m); this.beads.push(m);
    }
    // the orb, a warm core inside it, and two soft glows where your hands meet it
    this.orbMat = new THREE.MeshPhongMaterial({ color: p.bulb2, emissive: new THREE.Color(p.teal), emissiveIntensity: 0.4, transparent: true, opacity: 0.55, shininess: 80, depthWrite: false });
    this.orb = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), this.orbMat);
    this.core = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 10), new THREE.MeshBasicMaterial({ color: p.bulb }));
    this.orb.add(this.core); this.orb.renderOrder = 3;
    this.touch = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: p.bulb2, transparent: true, opacity: 0.5, depthWrite: false })); m.visible = false; this.root.add(m); return m; });
    this.root.add(this.orb);
    this.home = new V3(0, ORB_Y, -0.4);
    this.c = this.home.clone(); this.r = R_MIN;
  }
  // the stone bowl the orb rests in (it stands where the tray would: in the middle, at the player's height fit)
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal, stone = p.stone ?? p.metal;
    k.cyl(0.08, 0.12, 0.82, [0, 0.41, 0], stone, { seg: 10 });
    k.lathe([[0.04, 0.82], [0.13, 0.88], [0.16, 0.94]], [0, 0, 0], new THREE.Color(stone).multiplyScalar(0.85).getHex(), { seg: 20 });
    k.torus(0.16, 0.01, [0, 0.94, 0], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 24, tseg: 4 });
    k.commit();
    return g;
  }
  busy() { return !this.cleared; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t = -1; this.sum = 0; this.n = 0; this.ended = false; this.phaseI = -1; this.lastPulse = 0; this.acc = 0;
    this.home.copy(this.kit.toLocal(this.tray.localToWorld(new V3(0, 0, 0)))).setY(ORB_Y + (this.fitY || 0));
    this.rest = this.home.clone().setY(0.94 + (this.fitY || 0) + R_MIN * 0.8);
    this.c.copy(this.rest); this.r = R_MIN;
    for (const b of this.beads) b.material.color.set(this.pal.dark);
    this.detail = '';
    this._draw();
  }
  // the orb's radius at session time t (s)
  radiusAt(t) {
    const L = this.L;
    if (t < 0) return R_MIN;
    let s = t % this.cycleT, r = R_MIN;
    for (const [kind, d] of L.phases) {
      if (s <= d) { if (kind === 'in') return R_MIN + (R_MAX - R_MIN) * ease(s / d); if (kind === 'out') return R_MAX - (R_MAX - R_MIN) * ease(s / d); return r; }
      s -= d; r = kind === 'in' ? R_MAX : kind === 'out' ? R_MIN : r;
    }
    return r;
  }
  phaseAt(t) { let s = ((t % this.cycleT) + this.cycleT) % this.cycleT, i = 0; for (const [, d] of this.L.phases) { if (s < d) return i; s -= d; i++; } return 0; }

  // ------------------------------------------------------------------ per frame
  tick(dt) {
    const hands = this.game.input.hands.filter(h => h.connected);
    const hp = hands.map(h => this.kit.toLocal(h.holdPoint()));
    const play = this.state === 'play' && !this.ended;
    // start: both hands resting on the orb
    if (play && this.t < 0 && hp.length === 2) {
      const on = hp.every(q => Math.abs(q.distanceTo(this.c) - this.r) < 0.07);
      if (on) { this.t = 0; this.game.audio?.play('bell', { pos: this.kit.toWorld(this.c), strength: 0.4 }); for (const h of hands) h.pulse(0.3, 40); }
    }
    if (play && this.t >= 0) {
      this.t += dt;
      this.r = this.radiusAt(this.t);
      // the orb lifts to its place, then drifts gently to stay between your hands
      const mid = hp.length === 2 ? hp[0].clone().add(hp[1]).multiplyScalar(0.5) : this.home;
      const want = this.home.clone().add(mid.clone().sub(this.home).clampLength(0, 0.15));
      this.c.lerp(want, 1 - Math.exp(-dt / 0.9));
      // how well the hands match it
      let acc = 0;
      if (hp.length === 2) {
        const half = hp[0].distanceTo(hp[1]) / 2, off = mid.distanceTo(this.c);
        acc = clamp(1 - Math.max(0, Math.abs(half - this.r) - PERFECT) / (TOL - PERFECT), 0, 1) * (off < MID ? 1 : clamp(1 - (off - MID) / 0.06, 0, 1));
      }
      this.acc += (acc - this.acc) * (1 - Math.exp(-dt / 0.3));
      this.sum += acc * dt; this.n += dt;
      // a soft pulse in both hands while you're with it, and at every change of breath
      const ph = this.phaseAt(this.t);
      if (ph !== this.phaseI) { this.phaseI = ph; const kind = this.L.phases[ph][0]; this.game.fx?.say?.(SAY[kind], this.kit.toWorld(this.c.clone().add(new V3(0, 0.34, 0)))); for (const h of hands) h.pulse(0.25, 30); this.game.audio?.play('tick', { pos: this.kit.toWorld(this.c), strength: 0.2 }); }
      if (acc > 0.8 && this.t - this.lastPulse > 1) { this.lastPulse = this.t; for (const h of hands) h.pulse(0.08, 20); }
      const done = Math.floor(this.t / this.cycleT);
      this.beads.forEach((b, i) => b.material.color.set(i < done ? this.pal.bulb : this.pal.dark));
      this.detail = `${Math.round(100 * this.sum / Math.max(1e-6, this.n))}% match`;
      if (this.t >= this.total) this._end();
    } else if (this.t < 0) { this.c.lerp(this.rest, 1 - Math.exp(-dt / 0.4)); this.r = R_MIN; }
    this._draw(hp);
  }
  idleTick() { this._draw(); }
  _end() {
    this.ended = true;
    const m = this.sum / Math.max(1e-6, this.n), at = this.kit.toWorld(this.c.clone().add(new V3(0, 0.3, 0)));
    this.log.push({ ev: 'match', m: +m.toFixed(3) });
    this.detail = `${Math.round(m * 100)}% match`;
    if (m >= HI) { this.makeAce(at); this.game.fx?.burst?.('sparkle', at, this.pal.gold); }
    else { const pts = Math.round(99 * clamp((m - LO) / (HI - LO), 0, 1)); if (pts > 0) this.award(pts, `${Math.round(m * 100)}% match`, at); }
    this.game.audio?.play('bell', { pos: at, strength: 0.6 });
    this.later(0.6, () => this.clear());
  }
  _draw(hp = null) {
    this.orb.position.copy(this.c); this.orb.scale.setScalar(this.r);
    const warm = this.t >= 0 ? this.acc : 0;
    this.orbMat.emissive.set(this.pal.teal).lerp(new THREE.Color(this.pal.bulb), warm);
    this.orbMat.emissiveIntensity = 0.35 + 0.5 * warm;
    this.touch.forEach((m, i) => {
      const q = hp?.[i];
      if (!q || this.t < 0 || this.ended) { m.visible = false; return; }
      const d = q.clone().sub(this.c), dist = d.length(), near = clamp(1 - Math.abs(dist - this.r) / 0.06, 0, 1);
      m.visible = near > 0.05; m.position.copy(this.c).addScaledVector(d.normalize(), this.r); m.scale.setScalar(0.012 + 0.03 * near);
    });
  }
  finish() { this.touch.forEach(m => { m.visible = false; }); super.finish(); }

  // ------------------------------------------------------------------ a scripted player
  // Brings both hands to the orb, then holds them either side of it, following its size a little late (or, practised,
  // right with it), with a sense of the size that is a little off, a small wobble, and moments its attention drifts.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {}; for (const key in BOT) P[key] = bySkill(skill, BOT[key]);
    for (const key in P) P[key] = Math.max(0, P[key]);
    P.lag *= Math.exp(0.6 * g()); P.wob *= Math.exp(0.35 * g());   // some sessions go better than others
    const sc = 1 + P.scale * g(), hq = this.kit.quatWorld([0, 0, 0]);
    const L = d.hand('left'), R = d.hand('right');
    const put = (h, local) => { h.pos.copy(this.kit.toWorld(local)).sub(h.holdOffset.clone().applyQuaternion(hq)); h.quat.copy(hq); h.aimPos.copy(h.pos); h.aimQuat.copy(hq); };
    // reach in and rest the hands on the orb
    const c0 = this.c.clone();
    await Promise.all([d.move('left', this.kit.toWorld(c0.clone().add(new V3(-R_MIN - 0.01, 0, 0))).sub(L.holdOffset.clone().applyQuaternion(hq)), 0.8, hq),
      d.move('right', this.kit.toWorld(c0.clone().add(new V3(R_MIN + 0.01, 0, 0))).sub(R.holdOffset.clone().applyQuaternion(hq)), 0.8, hq)]);
    let half = R_MIN + 0.01, wa = 0, wb = 0, drift = 0, driftT = 0, ctr = this.c.clone();
    await d.custom('right', (h, t, dt) => {
      if (!alive()) return true;
      const tt = this.t < 0 ? -1 : this.t;
      const want = this.radiusAt(tt < 0 ? -1 : tt + 0.02) * sc;
      half += (want - half) * (1 - Math.exp(-dt / Math.max(0.03, P.lag)));
      wa += (g() * P.wob - wa) * Math.min(1, dt * 4); wb += (g() * P.wob - wb) * Math.min(1, dt * 4);
      if (driftT > 0) driftT -= dt; else if (rnd() < P.drift * dt) { driftT = 0.6 + rnd(); drift = P.driftM * (rnd() < 0.5 ? -1 : 1); }
      const dr = driftT > 0 ? drift : 0;
      ctr.lerp(this.c, 1 - Math.exp(-dt / 0.25));
      put(L, ctr.clone().add(new V3(-(half + dr + wa), 0, 0)));
      put(h, ctr.clone().add(new V3(half + dr + wb, 0, 0)));
      return false;
    });
  }
}

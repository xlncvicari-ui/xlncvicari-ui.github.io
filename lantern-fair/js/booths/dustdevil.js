// DUST DEVIL: a sandy Martian stage behind the counter where little whirlwinds of red dust wander slow, set paths between
// Art Deco mesa ledges. Baskets sit on the ledges. Toss a light foam ball into a dust devil: it whips the ball round and
// up its funnel for two seconds, then spits it out of the top, and where it spits it is where the gold pennant on its rim
// is pointing at that moment. The pennant turns slowly round, and the devil keeps wandering, so you watch both and let go
// so the ball reaches the devil just as the ride will end with the pennant on your basket. Land it in and it scores.
// Real-life trick (any moving target with a delay): don't throw at the basket, throw at the thing that will carry it there,
// and count ahead. The ride always takes the same time and the ball always leaves at the same speed, so once you have
// seen one ride you can read the rest: "pennant on the basket in about three seconds, ball takes one, ride takes two".
// Mars: the foam balls get 0.62 of their weight as lift each physics step (3.71 m/s^2 gravity) and a little air drag.
// Points per ball: a basket after a ride pays the basket's number (15 to 20); a ball lobbed straight into a basket pays 6;
// a ride that lands anywhere else 4. Five balls, the last one gold. ACE: the gold ball into the gold basket off a ride.
// Layouts:
//   0 Twin Devils: two devils on small ovals, four ledges round them and the gold basket on the high mesa at the back.
//   1 Wanderer:    one big devil on a slow figure-eight across the stage, ledges all round, the gold basket up high.
//   2 Devil Alley: three devils sliding side to side in a row, near to far, the baskets beyond them.
import { THREE, V3, clamp } from '../core/util.js';
import { GROUP_HELD, GROUP_ITEM } from '../core/phys.js';
import { velForTime } from '../core/throw.js';
import * as Deco from './mars-deco.js';
import { Booth, botNoise } from './base.js';

const G = 9.81, LIFT = 0.62, GL = G * (1 - LIFT), DAMP = 0.12, STEP = 1 / 120;
const BR = 0.05, BMASS = 0.03;                    // a foam ball
const SAND = 0.12;                                // the stage's sand surface (booth-local y)
const RC = 0.24, HTOP = 1.55, RR = 0.09;           // a devil's catch radius, the height it spits from, the core it spins at
const RIDE = 2.0, WF = 7;                         // seconds a ride takes, the ball's spin round the core (rad/s)
const VOUT = 1.2, VUP = 0.8;                      // how fast it spits the ball out (sideways, up)
const BH = 0.16;                                  // basket depth
const DIRECT = 6, RIDE_PTS = 4;
const smooth = t => t * t * (3 - 2 * t);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// devils: path { kind: oval | eight, cx, cz, ax, az, P (s a lap, negative turns the other way), ph }; a devil spits along
// the way it is travelling (its gold arrow), so each devil throws its rides out along a ring round its path and each
// basket is reached once a lap. baskets: [devil, when in its lap it is reached (0..1), ledge top y, radius, points, gold]:
// the basket is placed (in build) exactly where that devil's ride lands at that moment, so every one can be made.
const LAYOUTS = [
  { name: 'Twin Devils',
    devils: [{ kind: 'oval', cx: -0.55, cz: -2.55, ax: 0.3, az: 0.3, P: 10, ph: 0 }, { kind: 'oval', cx: 0.6, cz: -3.45, ax: 0.3, az: 0.3, P: -12, ph: 1.5 }],
    baskets: [[0, 0.18, 0.6, 0.21, 15], [0, 0.85, 0.5, 0.21, 15], [0, 0.45, 0.75, 0.2, 17], [1, 0.15, 0.85, 0.2, 17], [1, 0.3, 0.95, 0.1, 20, true]] },
  { name: 'Wanderer',
    devils: [{ kind: 'eight', cx: 0, cz: -3.1, ax: 0.75, az: 0.4, P: 12, ph: 0 }],
    baskets: [[0, 0.05, 0.5, 0.21, 15], [0, 0.55, 0.5, 0.21, 15], [0, 0.18, 0.8, 0.2, 17], [0, 0.68, 0.8, 0.2, 17], [0, 0.3, 1.0, 0.1, 20, true]] },
  { name: 'Devil Alley',
    devils: [{ kind: 'oval', cx: -0.7, cz: -2.3, ax: 0.2, az: 0.2, P: 8, ph: 0 }, { kind: 'oval', cx: 0.1, cz: -3.15, ax: 0.22, az: 0.22, P: -10, ph: 2 },
      { kind: 'oval', cx: 0.75, cz: -4.0, ax: 0.2, az: 0.2, P: 9, ph: 4 }],
    baskets: [[0, 0.13, 0.5, 0.21, 15], [0, 0.4, 0.7, 0.21, 16], [1, 0.05, 0.6, 0.21, 16], [1, 0.5, 0.85, 0.2, 18], [2, 0.9, 1.0, 0.1, 20, true]] },
];

export default class DustDevil extends Booth {
  static info = {
    id: 'dustdevil', name: 'Dust Devil', icon: 'tornado',
    how: 'Toss a ball into a dust devil. It spits it out where the gold pennant points: land it in a basket.',
    ace: 'The gold ball into the gold basket off a dust devil ride',
    items: 5, shell: { w: 4.0, d: 6.0, h: 2.6 }, settleMax: 10, wrap: 1.0,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  get layout() { return LAYOUTS[this.variant] || LAYOUTS[0]; }

  build() {
    const k = this.kit, p = this.pal, L = this.layout, S = this.info.shell;
    this.clk = 0; this.tok = 0;
    this.devils = L.devils.map(d => ({ ...d }));
    this.baskets = L.baskets.map(([di, ph, y, r, pts, gold]) => {
      const D = this.devils[di], l = this.landing(D, ph * Math.abs(D.P) + 40 * Math.abs(D.P), y + BH);
      return { x: l.x, z: l.z, y, r, pts, gold: !!gold, rim: y + BH, n: 0, D };
    });
    if (globalThis.process?.env?.DD) console.log('baskets', this.baskets.map(B => B.x.toFixed(2) + ',' + B.z.toFixed(2)).join(' | '));
    // the sand stage (balls die in it) with a gold chevron border along its front
    const zf = -1.0, zb = -S.d + 0.1;
    k.box(S.w - 0.2, 0.04, zf - zb, [0, SAND - 0.02, (zf + zb) / 2], p.sand, { collide: true, mat: 'felt', shade: 0.05 });
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box(0.16, 0.006, 0.03, [-1.6 + i * 0.4 + s * 0.055, SAND + 0.003, zf - 0.08], p.gold, { rot: [0, s * 0.6, 0] });
    // ripples in the sand
    for (let i = 0; i < 7; i++) k.box(S.w - 0.5, 0.008, 0.025, [0, SAND + 0.002, -1.5 - i * 0.62], p.stone, { shade: 0 });
    // the mesas: stepped red rock with a gold band and a teal cap, a wicker basket on top
    for (const B of this.baskets) this._mesa(B);
    // the canyon wall at the back: layered rock bands
    for (let i = 0; i < 4; i++) k.box(S.w - 0.1, 0.3, 0.12, [0, 0.27 + i * 0.3, -S.d + 0.15 + i * 0.03], i % 2 ? p.stone : p.sand, { collide: false });
    // a tall invisible catch roof (a spat ball goes high)
    k.colBox(S.w, 0.1, S.d - 0.45, [0, 3.2, -(S.d + 0.45) / 2], null, 'cloth');
    for (const s of [-1, 1]) k.colBox(0.1, 0.8, S.d - 0.45, [s * S.w / 2, 2.8, -(S.d + 0.45) / 2], null, 'cloth');
    // the devils: a spinning funnel of dust, a dust skirt and the gold pennant
    this._decor();
    const funnel = new THREE.MeshLambertMaterial({ color: p.sand, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
    const skirt = new THREE.MeshLambertMaterial({ color: p.stone, transparent: true, opacity: 0.35, depthWrite: false });
    for (const D of this.devils) {
      D.g = new THREE.Group(); this.root.add(D.g);
      const segs = [[0.05, 0.12, SAND, 0.45], [0.12, 0.2, SAND + 0.45, 0.5], [0.2, 0.34, SAND + 0.95, HTOP - SAND - 0.9]];
      const geos = segs.map(([r0, r1, y0, h]) => new THREE.CylinderGeometry(r1, r0, h, 14, 1, true).translate(0, y0 + h / 2, 0));
      D.funnel = new THREE.Group();
      for (const gm of geos) D.funnel.add(new THREE.Mesh(gm, funnel));
      for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.1 + i * 0.09, 0.008, 4, 18, 4.2), funnel); m.rotation.x = Math.PI / 2; m.position.y = 0.4 + i * 0.45; D.funnel.add(m); }
      D.g.add(D.funnel);
      const sk = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 20), skirt); sk.rotation.x = Math.PI / 2; sk.position.y = SAND + 0.03; sk.scale.set(1, 1, 0.5); D.g.add(sk);
      D.pen = new THREE.Group(); D.pen.position.y = HTOP;
      const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 8).rotateZ(-Math.PI / 2).translate(0.38, 0, 0), new THREE.MeshBasicMaterial({ color: p.gold }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.008, 4, 24), new THREE.MeshBasicMaterial({ color: p.gold }));
      ring.rotation.x = Math.PI / 2;
      D.pen.add(arrow, ring); D.g.add(D.pen);
    }
    this._draw(0);
    this.onStep(dt => this.step(dt));
  }

  _mesa(B) {
    const k = this.kit, p = this.pal;
    const h1 = B.y * 0.55, h2 = B.y - h1, w = B.r * 2 + 0.22;
    k.box(w + 0.16, h1, w + 0.12, [B.x, h1 / 2, B.z], p.stone, { collide: true, mat: 'stone' });
    k.box(w + 0.18, 0.04, w + 0.14, [B.x, h1, B.z], p.gold, {});
    k.box(w, h2, w - 0.02, [B.x, h1 + h2 / 2, B.z], p.cloth1, { collide: true, mat: 'stone' });
    k.box(w + 0.02, 0.03, w, [B.x, B.y - 0.015, B.z], p.trim, {});
    for (const s of [-1, 1]) k.box(0.03, h2 * 0.7, 0.01, [B.x + s * w * 0.25, h1 + h2 / 2, B.z + w / 2], p.gold, {});
    // the basket: wicker sides, a rim (gold for the ACE basket), colliders as a ring of slats
    k.cyl(B.r + 0.01, B.r - 0.02, BH, [B.x, B.y + BH / 2, B.z], B.gold ? p.gold : p.wood, { seg: 18, open: true });
    k.cyl(B.r - 0.02, B.r - 0.02, 0.01, [B.x, B.y + 0.005, B.z], p.dark, { seg: 18 });
    k.torus(B.r + 0.01, 0.012, [B.x, B.rim, B.z], B.gold ? p.gold : p.trim, { rot: [Math.PI / 2, 0, 0], seg: 22, glow: B.gold });
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      k.colBox(0.02, BH, 2 * Math.PI * B.r / 10 + 0.01, [B.x + Math.cos(a) * B.r, B.y + BH / 2, B.z + Math.sin(a) * B.r], [0, -a, 0], 'cloth');
    }
    // the basket's points as little gold pips on the mesa front
    const n = Math.round((B.pts - 13) / 2);
    for (let i = 0; i < n; i++) k.sphere(0.018, [B.x + (i - (n - 1) / 2) * 0.05, B.y * 0.3, B.z + (w + 0.12) / 2 + 0.01], B.gold ? p.gold : p.teal, { seg: 6, glow: B.gold });
    // round six: strata bands on the lower step (each mesa a little different), stepped gold corner caps, chevrons on the
    // upper step, a lamp at each front corner; the gold basket's mesa gets a ring of glowing studs
    const sd = Math.round(B.x * 13 + B.z * 7);
    for (let j = 1; j < 3; j++) k.box(w + 0.165, 0.035, w + 0.125, [B.x, h1 * j / 3, B.z], Deco.tint(j % 2 ? p.red : p.sand, sd + j, 0.14), {});
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.05, 0.03, 0.05, [B.x + sx * (w / 2 + 0.06), h1 + 0.035, B.z + sz * (w / 2 + 0.045)], p.gold, {});
    for (const s of [-1, 1]) k.box(0.07, 0.012, 0.006, [B.x + s * 0.022, h1 + h2 * 0.78, B.z + w / 2 - 0.005], p.gold, { rot: [0, 0, s * 0.6], ground: false });
    for (const sx of [-1, 1]) k.sphere(0.014, [B.x + sx * (w / 2 + 0.06), h1 + 0.065, B.z + (w + 0.14) / 2 - 0.02], p.bulb, { glow: true, seg: 6 });
    if (B.gold) for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.sphere(0.012, [B.x + Math.cos(a) * (B.r + 0.05), B.y + 0.005, B.z + Math.sin(a) * (B.r + 0.05)], p.bulb2, { glow: true, seg: 6 }); }
  }

  // ---- round six (all visual, no colliders): an Art Deco gate with a sunburst over the front of the stage, chevron trim
  // on the counter, sconces, layered canyon walls and spires behind the back wall, stepped towers and a moon
  _decor() {
    const k = this.kit, p = this.pal, S = this.info.shell;
    Deco.gate(k, p, { hx: S.w / 2 - 0.12, z: -1.02, h: 2.35, r: 0.55 });
    for (const s of [-1, 1]) Deco.sconce(k, p, [s * (S.w / 2 - 0.12), 1.4, -0.94]);
    Deco.chevrons(k, p, { w: S.w - 0.4, y: 0.82, z: -0.445 });
    k.box(S.w - 0.1, 0.012, 0.012, [0, 0.9, -0.444], p.gold, { ground: false });
    for (const [x, z, h, sd] of [[-1.6, -6.35, 2.4, 1], [1.65, -6.4, 2.1, 2], [-0.6, -6.55, 1.8, 3], [0.75, -6.6, 1.6, 4]]) Deco.stepTower(k, p, [x, z], h, 0.34, sd);
    Deco.canyonWall(k, p, { x0: -2.15, x1: 2.15, z: -6.8, h: 3.1, seed: 10 });
    for (const [x, sd] of [[-1.15, 1], [1.2, 2]]) Deco.spire(k, p, [x, -7.4], 3.4 + sd * 0.3, 0.26, sd);
    Deco.moonStem(k, p, [0.1, 3.6, -7.1], 0.16);
    // a dusty swirl painted on the sand under each devil's path: faint rings of darker sand
    for (const D of this.devils) for (let i = 0; i < 2; i++) k.torus(Math.max(D.ax, D.az) + RC * (0.4 + i * 0.5), 0.008, [D.cx, SAND + 0.002, D.cz], Deco.tint(p.stone, i + 3, 0.1), { rot: [Math.PI / 2, 0, 0], seg: 40, tseg: 3, ground: false, scale: [D.ax >= D.az ? 1 : D.ax / D.az, D.az >= D.ax ? 1 : D.az / D.ax, 1] });
  }

  // ---------------------------------------------------------------- the devils' motion (pure functions of the clock)
  centre(D, t, out = new V3()) {
    const a = 2 * Math.PI * t / D.P + D.ph;   // (a negative P runs it the other way round)
    if (D.kind === 'oval') return out.set(D.cx + D.ax * Math.cos(a), 0, D.cz + D.az * Math.sin(a));
    if (D.kind === 'eight') return out.set(D.cx + D.ax * Math.sin(a), 0, D.cz + D.az * Math.sin(2 * a));
    return out.set(D.cx + D.ax * Math.sin(a), 0, D.cz);
  }
  vel(D, t) { const a = this.centre(D, t + 0.01), b = this.centre(D, t - 0.01); return a.sub(b).multiplyScalar(50); }
  spout(D, t) { const v = this.vel(D, t); return Math.atan2(v.z, v.x); }
  // where a ride that ends at te comes down through height y (local x, z)
  landing(D, te, y) {
    const ex = this.exitState(D, te), p = ex.pos, v = ex.v, k = 1 / (1 + STEP * DAMP);
    for (let i = 0; i < 600; i++) { const py = p.y; v.y -= GL * STEP; v.multiplyScalar(k); p.addScaledVector(v, STEP); if (py > y && p.y <= y) break; }
    return p;
  }
  // where a ride ends: the ball's local position and velocity as it leaves the top
  exitState(D, te) {
    const s = this.spout(D, te), u = new V3(Math.cos(s), 0, Math.sin(s));
    const pos = this.centre(D, te).addScaledVector(u, RR); pos.y = HTOP;
    const v = u.multiplyScalar(VOUT).add(this.vel(D, te)); v.y = VUP;
    return { pos, v };
  }
  // the ball's place during a ride (local)
  carryPos(c, t, out = new V3()) {
    const D = c.D, s = clamp((t - c.tc) / RIDE, 0, 1), te = c.tc + RIDE;
    const aEnd = this.spout(D, te), aLin = aEnd + WF * (c.tc - te);
    const a = aEnd + WF * (t - te) + wrap(c.a0 - aLin) * (1 - smooth(s));
    const r = c.r0 + (RR - c.r0) * smooth(Math.min(1, s / 0.35));
    this.centre(D, t, out);
    out.x += Math.cos(a) * r; out.z += Math.sin(a) * r; out.y = c.y0 + (HTOP - c.y0) * smooth(s);
    return out;
  }
  catchable(D, l, t) {
    const c = this.centre(D, t);
    return Math.hypot(l.x - c.x, l.z - c.z) < RC && l.y > SAND && l.y < HTOP - 0.15;
  }

  // ---------------------------------------------------------------- 120 Hz
  step(dt) {
    const t0 = this.clk;
    this.clk += dt;
    const live = this.state === 'play' || this.state === 'wrap';
    for (const it of this.items) {
      const b = it.body;
      if (it.carry && it.state !== 'flying') it.carry = null;
      if (it.carry) {
        const c = it.carry, t = this.clk;
        it.still = 0;   // riding: not settled, whatever the kinematic body reports
        if (t >= c.tc + RIDE) {
          const ex = this.exitState(c.D, c.tc + RIDE), w = this.kit.toWorld(ex.pos), v = ex.v.applyQuaternion(this.qW || (this.qW = this.kit.quatWorld([0, 0, 0])));
          if (globalThis.process?.env?.DD) 0 && console.log('EXIT tc', c.tc.toFixed(3), 'a0', c.a0.toFixed(2), 'pos', ex.pos.toArray().map(x=>x.toFixed(2)).join(','));
          it.carry = null;
          b.setBodyType(0, true); it._groups(GROUP_ITEM);
          b.setTranslation({ x: w.x, y: w.y, z: w.z }, true); b.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
          it.prevY = HTOP;
          this.game.audio?.play('whoosh', { pos: w, strength: 0.6 });
          this.game.fx?.burst?.('dust', w, this.pal.sand, 0.5);
        } else {
          const w = this.kit.toWorld(this.carryPos(c, t));
          b.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z });
        }
        continue;
      }
      if (b.bodyType() !== 0 || b.isSleeping()) continue;
      b.applyImpulse({ x: 0, y: b.mass() * G * LIFT * dt, z: 0 }, false);   // Mars
      if (!live || it.state !== 'flying' || it.scored) continue;
      const l = this.kit.toLocal(it.position);
      // into a devil?
      if (!it.rode) for (const D of this.devils) if (this.catchable(D, l, t0)) { this._ride(it, D, l, t0); break; }
      if (it.carry) continue;
      // into a basket? (down through its rim)
      const py = it.prevY ?? l.y;
      for (const B of this.baskets) if (py > B.rim && l.y <= B.rim && Math.hypot(l.x - B.x, l.z - B.z) < B.r - 0.025) { this._basket(it, B); break; }
      it.prevY = l.y;
      if (!it._soft && l.y < SAND + 0.1 && l.z < -1.0) { it._soft = true; b.setLinearDamping(3); b.setAngularDamping(3); }
    }
  }
  _ride(it, D, l, t0) {
    const c = this.centre(D, t0);
    it.rode = D;
    it.carry = { D, tc: t0, y0: l.y, r0: Math.hypot(l.x - c.x, l.z - c.z), a0: Math.atan2(l.z - c.z, l.x - c.x) };
    it.body.setBodyType(2, true); it._groups(GROUP_HELD);
    this.game.audio?.play('whoosh', { pos: it.position, strength: 0.4 });
    this.log.push({ ev: 'ride', t: this.turnTime });
  }
  _basket(it, B) {
    it.scored = B;
    const at = this.kit.toWorld([B.x, B.rim + 0.35, B.z]);
    const ace = it.rode && it.gold && B.gold;
    if (it.rode) this.made++;
    this.award(it.rode ? B.pts : DIRECT, ace ? 'GOLD!' : it.rode ? (B.gold ? 'gold basket!' : 'off the devil!') : 'straight in', at);
    this.game.audio?.play(B.gold ? 'bell' : 'ding', { pos: at, strength: 0.6 });
    this.game.fx?.burst?.('sparkle', at, B.gold ? this.pal.gold : this.pal.teal);
    if (ace) { this.makeAce(at); this.game.fx?.burst?.('confetti', at, this.pal.gold); }
    else if (it.gold && B.gold) this.game.fx?.say?.('Gold in gold! Now off a dust devil for the ACE', at);
    // the ball settles in the basket
    const w = this.kit.toWorld([B.x + (B.n % 2 ? 0.05 : -0.05) * Math.min(1, B.n), B.y + BR + 0.01 + Math.floor(B.n / 2) * 0.06, B.z]);
    B.n++;
    const b = it.body;
    b.setBodyType(2, true); it._groups(GROUP_HELD);
    b.setTranslation({ x: w.x, y: w.y, z: w.z }, true); it.obj.position.copy(w);
  }

  // ---------------------------------------------------------------- drawing
  _draw(dt) {
    for (const D of this.devils) {
      this.centre(D, this.clk, D.g.position);
      D.funnel.rotation.y -= dt * 5;
      D.pen.rotation.y = -this.spout(D, this.clk);
    }
  }
  tick(dt) { this._draw(dt); }
  idleTick(dt) { this._draw(dt); }

  // ---------------------------------------------------------------- items and turns
  makeItem(i) {
    const gold = i === this.info.items - 1;
    const it = this.ball(BR, BMASS, gold ? this.pal.gold : this.pal.ball, { mat: 'felt', linDamp: DAMP, angDamp: 0.5, noSkin: gold });
    it.gold = gold;
    return it;
  }
  setup() {
    this.tok++; this.clk = 0; this.made = 0;
    for (const B of this.baskets) B.n = 0;
    for (const it of this.items) { it.carry = null; it.rode = null; it.scored = null; it._soft = false; }
    this._draw(0);
  }
  onThrow(it) {
    it.relT = this.clk;
    it.carry = null; it.rode = null; it.scored = null; it._soft = false; it.prevY = null;
    it.body.setLinearDamping(DAMP); it.body.setAngularDamping(0.5);
  }
  afterThrow(item) {
    if (globalThis.process?.env?.DD && item._dbg) console.log('DBG', JSON.stringify(item._dbg), 'rel', (item.relT - item._dbg.tr).toFixed(3), 'rode', !!item.rode, 'scored', item.scored ? item.scored.pts : 0, 'at', this.kit.toLocal(item.position).toArray().map(x => x.toFixed(2)).join(','));
    if (!item.scored) {
      const at = item.position.clone().add(new V3(0, 0.3, 0));
      if (item.rode) this.award(RIDE_PTS, 'a ride!', at);
      else this.game.fx?.say?.(['Into a dust devil!', 'Watch the gold pennant', 'Count the ride: two seconds'][this.used % 3], at);
    }
    this.detail = `${this.made} of ${this.info.items} off the devils`;
    if (this.ace) this.clear();
  }
  aimTargets() { return this.devils.map(D => this.kit.toWorld(this.centre(D, this.clk).setY(0.9))); }

  // ---------------------------------------------------------------- a scripted player
  // Fly a ball (local) from p with v, starting at clock t0, like the physics does: Mars gravity, drag, the devils.
  // Returns the landing miss to basket B (m), or 9 if it never rides a devil or never comes down through the rim.
  predict(p0, v0, t0, B) {
    const p = p0.clone(), v = v0.clone(), k = 1 / (1 + STEP * DAMP);
    let t = t0, ride = null;
    for (let i = 0; i < 600 && !ride; i++) {
      for (const D of this.devils) if (this.catchable(D, p, t)) { ride = D; break; }
      if (ride) break;
      t += STEP; v.y -= GL * STEP; v.multiplyScalar(k); p.addScaledVector(v, STEP);
      if (p.y < SAND) return 9;
    }
    if (!ride) return 9;
    this._ptc = t;
    const ex = this.exitState(ride, t + RIDE);
    this._pex = ex.pos.toArray().map(x=>x.toFixed(2)).join(',') + ' d' + this.devils.indexOf(ride);
    p.copy(ex.pos); v.copy(ex.v);
    for (let i = 0; i < 600; i++) {
      const py = p.y;
      v.y -= GL * STEP; v.multiplyScalar(k); p.addScaledVector(v, STEP);
      if (py > B.rim && p.y <= B.rim) return Math.hypot(p.x - B.x, p.z - B.z) / B.r;
      if (p.y < SAND) return 9;
    }
    return 9;
  }
  // the throw that reaches point T (local) in tf seconds, corrected for the drag
  aimAt(p0, T, tf) {
    let v = velForTime(p0, T, tf, GL);
    const k = 1 / (1 + STEP * DAMP), n = Math.round(tf / STEP);
    for (let it = 0; it < 2; it++) {
      const p = p0.clone(), w = v.clone();
      for (let i = 0; i < n; i++) { w.y -= GL * STEP; w.multiplyScalar(k); p.addScaledVector(w, STEP); }
      v.addScaledVector(T.clone().sub(p), 1 / tf);
    }
    return v;
  }
  // the throw that rides devil D, released at clock tr from p (local)
  throwFor(D, p, tr) {
    const c = this.centre(D, tr + 0.8), tf = 0.55 + 0.12 * Math.hypot(c.x - p.x, c.z - p.z);
    return this.aimAt(p, this.centre(D, tr + tf).setY(0.85), tf);
  }
  // the first moment (wait from now) a throw from p rides B's devil into B: like a person counting ahead
  plan(B, p, tMin) {
    let best = null;
    for (let w = tMin; w < tMin + Math.abs(B.D.P) + 0.5; w += 0.04) {
      const v = this.throwFor(B.D, p, this.clk + w), m = this.predict(p, v, this.clk + w, B);
      if (!best || m < best.m) best = { m, w, v, B };
      if (m < 0.3) break;
    }
    return best;
  }
  async bot(d, skill, rnd) {
    const tok = this.tok, sx = this.side || 1, side = sx === -1 ? 'left' : 'right', h = d.hand(side);
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    const late = 0.012, dur = 0.3, lead = dur + late + 0.003;   // (the release lands this long after the swing starts)
    const T = DustDevil.BOT, timing = globalThis.process?.env?.DDT ? +globalThis.process.env.DDT : T.timing[0] + (1 - skill) ** 1.3 * T.timing[1];
    while (this.state === 'play' && this.left > 0 && tok === this.tok) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      const ready = this.kit.toWorld([0.15 * sx, 1.4, this.line - 0.15]);
      await d.grab(side, it, ready);
      if (tok !== this.tok) return;
      const p = this.kit.toLocal(h.holdPoint());
      // the release point runs a little ahead of the hand's ready spot (the swing carries on through the release)
      p.z -= 0.07; p.y += 0.024;
      // which basket: the gold ball goes for gold (kids not always); otherwise practised players weigh points against the
      // wait, casual ones take whatever comes round soonest, kids pick one and wait for it
      const gold = this.baskets.find(B => B.gold), plain = this.baskets.filter(B => !B.gold);
      let plan;
      if (it.gold && (skill > 0.4 || rnd() < T.kidGold)) plan = this.plan(gold, p, lead + 0.1);
      else {
        const all = plain.map(B => this.plan(B, p, lead + 0.1)).filter(q => q.m < 0.5);
        const val = q => (skill > 0.8 ? q.B.pts : 15) - q.w * 1.5;   // (kids and casual players: whatever comes soonest)
        plan = all.sort((a, b) => val(b) - val(a))[0] || this.plan(plain[0], p, lead + 0.1);
      }
      const at = this.clk + plan.w - lead + g() * timing;
      if (globalThis.process?.env?.DD) it._dbg = { m: +plan.m.toFixed(2), B: plan.B.pts, tr: this.clk + plan.w };
      while (this.clk < at && tok === this.tok) await d.wait(side, 1 / 72);
      if (tok !== this.tok) return;
      const vw = plan.v.clone().applyQuaternion(this.kit.quatWorld([0, 0, 0]));
      await d.throwVel(side, botNoise(vw, skill, rnd), { dur, late });
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.0, this.line]), 0.2);
      // the next ball can go while this one rides: wait until it is caught (or has landed)
      let t = 0;
      while (tok === this.tok && it.state === 'flying' && !it.rode && t < 2.5) { await d.wait(side, 0.1); t += 0.1; }
    }
    await this.botWaitSettled(d, 10);
  }
}
// the scripted players: timing error (s) practised .. young kid; how often a kid tries the gold ball on the gold basket
DustDevil.BOT = { timing: [0.09, 1.2], kidGold: 0.3 };

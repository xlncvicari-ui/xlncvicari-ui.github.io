// KOI FEEDING: a round, steaming hot-spring pond in the snow with koi gliding under the surface and floating lotus
// rings: pink ones near, lilac ones far (they pay more), and a gold ring in the middle. A wooden bowl of pellets stands in front of you.
// Take a pinch (squeeze in the bowl) and toss it underhand onto the water: it scatters into five floating pellets, and
// the nearest koi come and eat them. Six pinches.
// Real-life trick (feeding koi): koi come to food that lands softly and close to them; the big bold ones get there first.
// So you don't just aim at a spot, you read the fish: toss where the koi you want will be the nearest fish, a little
// ahead of where it is swimming. A soft, low toss keeps the pinch together; a hard one scatters it wide.
// Here: every koi swims its own slow, fixed loop (the same every turn of a layout) and, when food is on the water, turns
// toward the nearest pellet and swims to it (a limited turning rate, a little faster when chasing). Pellets float where
// they land (a hard toss spreads them more) and sink after 8 s. A pellet eaten inside a ring pays that ring.
// Points per pellet: pink ring 3, lilac ring 4, gold centre ring 3 (capped at 99). The gold koi is slower and gentler
// than the others: it only wins a pellet when no other koi is nearer.
// ACE: the gold koi eats a pellet inside the gold centre ring.
// Layouts: Lotus Pond (still rings), Drifting Lotus (the rings drift slowly round the pond: lead them), Shy Koi (a pinch
// that splashes down within 30 cm of a koi frightens it away for a moment: feed them just ahead, not on their heads).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { ZenDecor } from './zen-decor.js';
import { Booth } from './base.js';

const PZ = -2.15, PR = 0.95, WY = 0.32;                 // pond centre z, water radius, water surface height
const PINCH = 6, NP = 5, LIFE = 8, NK = 7;              // pinches, pellets a pinch, pellet life (s), koi (the last is gold)
const SEE = 1.0, EAT_R = 0.05, MOUTH = 0.085;           // how far a koi notices food, mouth reach, mouth ahead of its middle
const SPREAD = [[0, 0], [0.7, 0.35], [-0.6, 0.45], [0.25, -0.7], [-0.5, -0.45]];
// rings: x, z (from the pond centre), radius, points; gold = the centre ring
const RINGS = [
  { x: 0, z: 0, r: 0.11, pts: 3, gold: true },
  { x: -0.5, z: 0.45, r: 0.2, pts: 3 }, { x: 0.5, z: 0.42, r: 0.2, pts: 3 },
  { x: -0.45, z: -0.5, r: 0.18, pts: 4 }, { x: 0.48, z: -0.48, r: 0.18, pts: 4 },
];
const LAYOUTS = [
  { name: 'Lotus Pond', drift: 0, goldR: 0.33 },
  { name: 'Drifting Lotus', drift: 0.07, goldR: 0.18 },
  { name: 'Shy Koi', drift: 0, shy: 0.3, goldR: 0.2 },
];
const KOI_COL = [['white', 'red'], ['accent', 'white'], ['white', 'dark'], ['red', 'white'], ['cream', 'accent'], ['accent', 'dark']];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
// scripted feeders: going for the centre ring (0..1), patience waiting for the gold koi (s), toss time (s)
const BOT = { centre: [0.1, 0.55, 0.85], wait: [0, 2.5, 4.5], time: [0.75, 0.8, 0.85] };

export default class KoiFeeding extends Booth {
  static info = {
    id: 'koifeed', name: 'Koi Feeding', icon: 'koi',
    how: 'Take a pinch of pellets and toss it softly. A pellet eaten inside a lotus ring scores.', ace: 'The gold koi eats in the gold centre ring',
    items: PINCH, shell: { w: 2.8, d: 3.6, walls: false, back: false, counter: false }, settleMax: 5, wrap: 1.2, throwZ: -1.0,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const snow = p.snow ?? p.white, stone = p.stone ?? p.metal;
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();

    // ---- snow round a stone-rimmed pond, dark water with a soft glow, steam puffs, lanterns, a little bamboo spout
    k.cyl(1.45, 1.5, 0.04, [0, 0.02, PZ], snow, { seg: 40 });
    k.cyl(PR + 0.02, PR + 0.02, 0.02, [0, 0.06, PZ], p.dark, { seg: 40, ground: false });
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2, r = PR + 0.1, s = 0.1 + 0.03 * Math.sin(i * 2.3);
      k.sphere(s, [Math.sin(a) * r, 0.12 + s * 0.3, PZ + Math.cos(a) * r], stone, { seg: 8, scale: [1.3, 0.75, 1.1] });
      k.colBox(0.26, 0.3, 0.16, [Math.sin(a) * r, 0.15, PZ + Math.cos(a) * r], [0, a, 0], 'stone');
    }
    this.waterMat = new THREE.MeshPhongMaterial({ color: new THREE.Color(p.teal).lerp(new THREE.Color(p.dark), 0.35), transparent: true, opacity: 0.55, shininess: 100, specular: 0xffffff, depthWrite: false });
    const water = new THREE.Mesh(new THREE.CircleGeometry(PR, 48).rotateX(-Math.PI / 2), this.waterMat);
    water.position.set(0, WY, PZ); water.renderOrder = 2; this.root.add(water);
    k.cyl(PR, PR, 0.02, [0, WY - 0.2, PZ], new THREE.Color(p.teal).lerp(new THREE.Color(p.dark), 0.65).getHex(), { seg: 40, ground: false });
    for (const [x, z, h] of [[0.95, PZ - 0.75, 1.3], [-1.05, PZ - 0.5, 1.4], [1.15, PZ + 0.6, 1.2]]) {
      k.cyl(0.02, 0.025, h, [x, h / 2, z], p.wood, { seg: 8 });
      new ZenDecor(this, 7).paperLantern(x, h + 0.08, z, 0.95, p.bulb);
    }
    for (let i = 0; i < 3; i++) k.cyl(0.03, 0.03, 0.7 + i * 0.15, [-1.2 + i * 0.07, 0.35 + i * 0.07, PZ + 0.2 - i * 0.05], p.green, { seg: 8 });
    // steam: a few soft white puffs over the water
    for (const [x, z, y, s] of [[0.3, -0.3, 0.55, 0.14], [-0.35, 0.1, 0.62, 0.11], [0.1, 0.5, 0.5, 0.12]]) k.sphere(s, [x, y, PZ + z], snow, { seg: 10, scale: [1.4, 0.6, 1.4], ground: false });

    // ---- round six: a timber gate before the pond, a bamboo fence with the Jupiter window at the back, bamboo, a stone
    // lantern and crystals in the snow
    const zd = new ZenDecor(this, 5101 + this.variant);
    zd.gate({ z: -0.78, x: 1.28, h: 2.4 });
    zd.fence({ z: -3.48, x0: -1.32, x1: 1.32, h: 1.3, my: 0.95, mr: 0.4, snowTop: true });
    zd.bamboo(1.18, -3.28, { n: 5, h: 2.8 }); zd.bamboo(-1.25, -3.05, { n: 4, h: 2.6 });
    zd.toro(-0.68, -3.32, 0.8, true);
    zd.crystals(0.62, -3.35, 0.85);
    // ---- the lotus rings (floating: drawn as moving meshes so they can drift)
    this.rings = RINGS.map((R, i) => {
      const col = R.gold ? p.gold : R.pts >= 3 ? p.purple : p.pink;
      const g = merged([
        { geom: new THREE.TorusGeometry(R.r, 0.014, 6, 32), color: col, rot: [Math.PI / 2, 0, 0] },
        ...[0, 1, 2, 3, 4, 5].map(j => ({ geom: new THREE.SphereGeometry(0.026, 8, 6), color: j % 2 ? col : p.green, pos: [Math.cos(j * 1.047) * R.r, 0.01, Math.sin(j * 1.047) * R.r], scale: [1, 0.45, 1] })),
      ]);
      const m = new THREE.Mesh(g, this.game.material(0, 'vertex'));
      this.root.add(m);
      return { ...R, i, m, a0: Math.atan2(R.z, R.x), rr: Math.hypot(R.x, R.z), cx: R.x, cz: R.z };
    });

    // ---- the koi (drawn only; they swim in our own step)
    const S = (r, w = 12) => new THREE.SphereGeometry(r, w, Math.max(6, w * 0.6 | 0));
    this.koi = [];
    for (let i = 0; i < NK; i++) {
      const gold = i === NK - 1, [c1, c2] = gold ? ['gold', 'yellow'] : KOI_COL[i % KOI_COL.length];
      const sc = gold ? 1.12 : 0.9 + 0.08 * (i % 3);
      const geo = merged([
        { geom: S(0.05, 14), color: p[c1], scale: [0.8, 0.6, 2.2] },
        { geom: S(0.032, 10), color: p[c2], pos: [0, 0.012, -0.03], scale: [0.9, 0.6, 1.6] },
        { geom: new THREE.ConeGeometry(0.035, 0.07, 8), color: p[c1], pos: [0, 0, 0.14], rot: [-Math.PI / 2, 0, 0], scale: [1, 1, 0.3] },
        { geom: S(0.006, 6), color: p.dark, pos: [0.025, 0.01, -0.085] }, { geom: S(0.006, 6), color: p.dark, pos: [-0.025, 0.01, -0.085] },
      ]);
      geo.scale(sc, sc, sc);
      const m = new THREE.Mesh(geo, this.game.material(0, 'vertex'));
      this.root.add(m);
      const a = i / NK * Math.PI * 2;
      this.koi.push({ i, gold, m, sc, home: { r: gold ? L.goldR : 0.34 + 0.11 * (i % 4), a0: a, w: (i % 2 ? 1 : -1) * (gold ? 0.16 : 0.17 + 0.03 * (i % 3)), wob: gold ? 0.1 : 0.08 + 0.04 * (i % 3) },
        speed: gold ? [0.09, 0.17] : [0.12, 0.3], turn: gold ? 1.7 : 2.3, p: new V3(), h: 0, eat: 0, scared: 0, flee: new V3() });
    }
    // ---- pellets (one instanced mesh)
    this.pelMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.009, 6, 4), this.game.material(p.wood, 'matte'), PINCH * NP + 10);
    this.pelMesh.frustumCulled = false; this.pelMesh.count = 0; this.root.add(this.pelMesh);
    this.pellets = [];
    this.t = 0;
    this._resetKoi();
    this.onStep(dt => this._step(dt));
  }

  // the bowl of pellets in front of you is the tray
  _buildTray() {
    const g = new THREE.Group(), k = new (this.kit.constructor)(this.game, g, this), p = this.pal;
    k.cyl(0.03, 0.035, 0.85, [0, 0.425, 0], p.wood, { seg: 8 });
    k.lathe([[0.05, 0.84], [0.15, 0.88], [0.19, 0.98], [0.2, 1.0], [0.185, 1.0], [0.14, 0.9], [0, 0.89]], [0, 0, 0], p.wood, { seg: 20 });
    k.cyl(0.165, 0.15, 0.04, [0, 0.95, 0], new THREE.Color(p.wood).multiplyScalar(0.7).getHex(), { seg: 18, ground: false });
    for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 0.03 + (i % 4) * 0.035; k.sphere(0.012, [Math.cos(a) * r, 0.975, Math.sin(a) * r], p.wood, { seg: 5, ground: false }); }
    k.commit();
    return g;
  }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y -= 0.045; return v; }

  makeItem() {
    const p = this.pal, parts = SPREAD.map(([x, z], j) => ({ geom: new THREE.SphereGeometry(0.008, 6, 4), color: p.wood, pos: [x * 0.012, (j % 2) * 0.006, z * 0.012] }));
    const t = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), [0, 1, 0], { type: 'ball', r: 0.014 }, { mat: 'cloth', mass: 0.02, ccd: true, linDamp: 0.1, angDamp: 1 });
    return this.item(t, { kind: 'pinch', radius: 0.02, holdOffset: new V3(0, -0.012, -0.05), dropSpeed: 0.6 });
  }
  toTray(it) { it.mesh && (it.mesh.visible = true); it.obj.visible = true; super.toTray(it); }
  onThrow(it) { it.splashed = false; it.obj.visible = true; it.body.setGravityScale(1, true); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    for (const it of this.items) { it.obj.visible = true; it.splashed = false; it.body.setGravityScale(1, true); }
    this.pellets.length = 0; this.awarded = 0; this.eaten = 0; this.inRing = 0; this.goldCentre = false; this.t = 0;
    this._resetKoi();
    this.detail = '';
  }
  _resetKoi() {
    this.t = 0;
    for (const f of this.koi) { const H = this._homeAt(f, 0); f.p.copy(H); f.h = Math.atan2(H.x - this._homeAt(f, -0.1).x, H.z - this._homeAt(f, -0.1).z); f.eat = 0; f.scared = 0; f.flee.set(0, 0, 0); }
    for (const R of this.rings) { R.cx = R.x; R.cz = R.z; }
  }
  // a koi's own slow loop round the pond (pond-centre coordinates, y unused)
  _homeAt(f, t) {
    const H = f.home, a = H.a0 + H.w * t, r = H.r + H.wob * Math.sin(t * 0.37 + f.i);
    return new V3(Math.cos(a) * r, 0, Math.sin(a) * r * 0.9);
  }
  // where a ring floats at time t (pond-centre coordinates)
  ringPos(R, t, out = new V3()) {
    const d = this.L.drift;
    if (!d) return out.set(R.x, 0, R.z);
    if (R.gold) return out.set(0.22 * Math.sin(t * d * 2.5), 0, 0.18 * Math.cos(t * d * 2.0));
    return out.set(Math.cos(R.a0 + t * d) * R.rr, 0, Math.sin(R.a0 + t * d) * R.rr);
  }
  ringAt(x, z) { return this.rings.find(R => Math.hypot(x - R.cx, z - R.cz) < R.r - 0.005) || null; }

  // ------------------------------------------------------------------ physics rate: pinches, pellets, koi
  _step(dt) {
    this.t += dt;
    const L = this.L;
    if (L.drift) for (const R of this.rings) { const c = this.ringPos(R, this.t); R.cx = c.x; R.cz = c.z; }
    // a pinch meeting the water scatters into pellets
    for (const it of this.items) {
      if (it.state !== 'flying' || it.splashed) continue;
      const l = this.kit.toLocal(it.position), x = l.x, z = l.z - PZ;
      if (l.y > WY + 0.012 || Math.hypot(x, z) > PR) continue;
      it.splashed = true;
      const v = it.body.linvel(), sp = Math.hypot(v.x, v.y, v.z), hv = Math.atan2(v.x, v.z);
      it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); it.body.setAngvel({ x: 0, y: 0, z: 0 }, true); it.body.setGravityScale(0, true);
      it.obj.visible = false;
      const spread = 0.03 + 0.012 * sp, c = Math.cos(hv), s = Math.sin(hv);
      for (const [ox, oz] of SPREAD) {
        const px = clamp(x + (ox * c + oz * s) * spread, -PR + 0.05, PR - 0.05), pz = z + (-ox * s + oz * c) * spread;
        if (Math.hypot(px, pz) < PR - 0.03) this.pellets.push({ x: px, z: pz, age: 0, n: it.throwN || this.used });
      }
      const at = this.kit.toWorld([x, WY + 0.02, z + PZ]);
      this.game.audio?.play('drip', { pos: at, strength: 0.5 });
      this.game.fx?.burst?.('splash', at, this.pal.white, 0.3);
      if (L.shy) for (const f of this.koi) { const d = Math.hypot(f.p.x - x, f.p.z - z); if (d < L.shy) { f.scared = 1.6; f.flee.set(f.p.x - x, 0, f.p.z - z).setLength(0.28); } }
      this.log.push({ ev: 'splash', ring: this.ringAt(x, z)?.i ?? -1, sp: +sp.toFixed(2), t: +this.turnTime.toFixed(2) });
    }
    // pellets: drift apart a touch, then sink
    for (let i = this.pellets.length - 1; i >= 0; i--) { const q = this.pellets[i]; q.age += dt; if (q.age > LIFE) this.pellets.splice(i, 1); }
    // koi
    for (const f of this.koi) {
      if (f.eat > 0) { f.eat -= dt; continue; }
      let tgt = null, best = SEE, chase = false;
      if (f.scared > 0) { f.scared -= dt; tgt = f.p.clone().add(f.flee); chase = true; }
      else for (const q of this.pellets) { const d = Math.hypot(q.x - f.p.x, q.z - f.p.z); if (d < best) { best = d; tgt = new V3(q.x, 0, q.z); chase = true; } }
      if (!tgt) tgt = this._homeAt(f, this.t + 0.8);
      const want = Math.atan2(tgt.x - f.p.x, tgt.z - f.p.z), dh = wrapA(want - f.h);
      f.h = wrapA(f.h + clamp(dh, -f.turn * dt, f.turn * dt));
      const sp = (chase ? f.speed[1] : f.speed[0]) * (Math.abs(dh) > 1.2 ? 0.5 : 1);
      f.p.x += Math.sin(f.h) * sp * dt; f.p.z += Math.cos(f.h) * sp * dt;
      // stay off the rim and off each other
      const r = Math.hypot(f.p.x, f.p.z);
      if (r > PR - 0.12) { f.p.x *= (PR - 0.12) / r; f.p.z *= (PR - 0.12) / r; }
      for (const o of this.koi) if (o !== f) { const dx = f.p.x - o.p.x, dz = f.p.z - o.p.z, d = Math.hypot(dx, dz); if (d < 0.09 && d > 1e-4) { f.p.x += dx / d * (0.09 - d) * 0.5; f.p.z += dz / d * (0.09 - d) * 0.5; } }
      // eat a pellet at its mouth
      const mx = f.p.x + Math.sin(f.h) * MOUTH * f.sc, mz = f.p.z + Math.cos(f.h) * MOUTH * f.sc;
      for (let i = 0; i < this.pellets.length; i++) {
        const q = this.pellets[i];
        if (Math.hypot(q.x - mx, q.z - mz) > EAT_R) continue;
        this.pellets.splice(i, 1); f.eat = 0.3;
        this._ate(f, q);
        break;
      }
    }
  }

  _ate(f, q) {
    const R = this.ringAt(q.x, q.z), at = this.kit.toWorld([q.x, WY + 0.05, q.z + PZ]);
    this.eaten++;
    this.game.audio?.play('pop', { pos: at, strength: 0.25 });
    this.log.push({ ev: 'eat', gold: f.gold, ring: R ? R.i : -1, t: +this.turnTime.toFixed(2) });
    if (this.state !== 'play') return;
    if (R) {
      this.inRing++;
      const total = Math.min(99, this.awarded + R.pts);
      if (total > this.awarded) { this.award(total - this.awarded, R.gold ? 'centre!' : '', at); this.awarded = total; this.game.fx?.burst?.('sparkle', at, R.gold ? this.pal.gold : this.pal.pink, 0.5); }
    }
    if (f.gold && R?.gold && !this.ace) {
      this.goldCentre = true;
      this.makeAce(at);
      this.game.fx?.burst?.('confetti', at, this.pal.gold);
    }
    this.detail = `${this.inRing} pellet${this.inRing === 1 ? '' : 's'} eaten in the rings${this.goldCentre ? ', the gold koi in the centre!' : ''}`;
  }

  busy() { return this.pellets.length > 0 || this.items.some(it => it.state === 'flying' && !it.splashed); }
  afterThrow() { }

  // ------------------------------------------------------------------ per frame: drawing
  tick() { this._draw(); }
  idleTick() { this._draw(); }
  _draw() {
    for (const f of this.koi) {
      f.m.position.set(f.p.x, WY - 0.05 + (f.eat > 0 ? 0.03 : 0), f.p.z + PZ);
      f.m.rotation.set(0, f.h + Math.PI + 0.12 * Math.sin(this.t * 6 + f.i), 0);
    }
    for (const R of this.rings) { R.m.position.set(R.cx, WY + 0.005 + 0.004 * Math.sin(this.t * 1.3 + R.i), R.cz + PZ); R.m.rotation.y = this.t * 0.05 * (R.i % 2 ? 1 : -1); }
    const m = new THREE.Matrix4(), q = new Q(), one = new V3(1, 1, 1);
    this.pelMesh.count = Math.min(this.pellets.length, PINCH * NP + 10);
    for (let i = 0; i < this.pelMesh.count; i++) {
      const P = this.pellets[i], sink = clamp((P.age - LIFE + 1) / 1, 0, 1);
      m.compose(new V3(P.x, WY + 0.004 - 0.04 * sink, P.z + PZ), q, one);
      this.pelMesh.setMatrixAt(i, m);
    }
    this.pelMesh.instanceMatrix.needsUpdate = true;
  }

  aimTargets() { return this.rings.map(R => this.kit.toWorld([R.cx, WY, R.cz + PZ])); }

  // ------------------------------------------------------------------ a scripted player
  // Tosses each pinch softly at a ring. Better players go for the gold centre ring and wait for the moment the gold koi
  // is the nearest fish to it (on the drifting layout they lead the ring; on Shy Koi they land it just ahead of the fish).
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const P = {}; for (const key in BOT) P[key] = bySkill(skill, BOT[key]);
    P.centre = clamp(P.centre, 0, 1);
    const G = gaussOf(rnd);
    while (alive() && this.left > 0) {
      // a child picks any ring; others aim for a far lilac ring, or (sometimes) try for the gold koi in the centre
      let R = skill < 0.45 ? (rnd() < P.centre ? this.rings[0] : this.rings[1 + Math.floor(rnd() * (this.rings.length - 1))])
        : !this.ace && rnd() < P.centre ? this.rings[0] : this.rings[3 + Math.floor(rnd() * 2)];
      let lead = 0, target = null;
      if (R.gold && skill > 0.45 && !this.ace) {
        // wait (a while) for the gold koi to be heading into the centre ring with no other koi nearer
        const gk = this.koi[NK - 1];
        for (let w = 0; w < P.wait && alive(); w += 0.1) {
          const ahead = new V3(gk.p.x + Math.sin(gk.h) * 0.2, 0, gk.p.z + Math.cos(gk.h) * 0.2);
          const near = this.koi.filter(f => !f.gold).every(f => Math.hypot(f.p.x - ahead.x, f.p.z - ahead.z) > Math.hypot(gk.p.x - ahead.x, gk.p.z - ahead.z) + 0.06);
          if (near && Math.hypot(ahead.x - R.cx, ahead.z - R.cz) < R.r * 1.3) { target = ahead.lerp(new V3(R.cx, 0, R.cz), 0.5); break; }
          await d.wait('left', 0.1);
        }
        if (!target && rnd() < 0.5) R = this.rings[3 + Math.floor(rnd() * 2)];   // no clear chance: half the time a lilac ring instead
      }
      if (!alive()) break;
      lead = P.time + 0.3;
      if (!target) {
        // lead a drifting ring by where it will be when the pinch lands
        target = this.ringPos(R, this.t + lead);
      }
      const at = this.kit.toWorld([target.x + 0.01 * G(), WY + 0.01, target.z + PZ]);
      await this.botThrow(d, at, { time: P.time, skill, rnd });
      for (let w = 0; w < 1.6 && alive(); w += 0.1) await d.wait('left', 0.1);
    }
  }
}

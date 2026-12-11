// SPINNING TOPS: a shallow dish of polished ice on a low stand in front of you, painted under the ice with three rings
// round a small gold centre, and three wooden tops on a little rack at its near edge, each wound with a teal cord that
// ends in a wooden bead. Pick a top up in one hand and hold it over the dish. With your other hand take the bead and
// pull, fast and smooth, straight away from the top: the cord unwinds (a click in your hand for every turn) and when it
// runs out the top drops from your fingers, spinning. Then it spins, wanders, precesses and slowly dies.
// Real-life trick (string tops): the spin is all in the pull. A quick, smooth, full-length pull winds up the most spin;
// a slow or jerky one gives a lazy top. And let it go low and still: a top dropped from high, or from a moving hand,
// lands hard, tilts and skates off, and a tilted top wobbles and dies sooner.
// Here: spin life comes from the cord's speed over its last part (about 4 s at a gentle pull, 12 s at a strong one), less
// for a high drop or a moving hand. The dish is a shallow bowl, so a top drifts gently toward the middle; as it slows it
// tilts and walks in widening circles (precession). Tops that meet clack together and both lose spin. Its motion is
// worked out here (a top on ice is a few simple rules), so the same pull always gives the same spin.
// Points: while a top spins, for up to 8 s from landing: 3 a second in the gold centre, 2.25 in the middle ring, 1.25 in
// the outer ring, nothing off the dish (three tops, at most 99).
// ACE: a top that settles in the gold centre (from 1.5 s after landing) and spins out the whole 8 s timer there.
// Layouts: Ice Dish (a plain shallow bowl), Moat Ring (a low ice ridge round the middle ring: a slow top can't cross
// it, in or out), Turning Dish (the dish turns slowly, like a potter's wheel: a top off the centre is dragged round and
// spirals in, and one landing off-centre gets a kick from the moving ice).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { groups, G } from '../core/phys.js';
import { Booth } from './base.js';
import { torii, bamboo, iceCrystal, pine, iceCliffs, stoneLantern, pavilion, steamPool, chime, tint } from './europa-deco.js';

const STAND = 0.35;                                    // you stand here on every line (the dish has to be in reach)
const DZ = STAND - 0.62, DY = 0.76, DR = 0.3, RC = 2.5;   // dish centre z, surface height at the centre, radius, bowl radius of curvature
const TR = 0.034, TH = 0.036;                          // top radius, half height (tip to crown)
const GRAV = 1.315;                                    // Europa
const K = GRAV / RC, DAMP = 0.9;                       // the bowl's pull to the middle (1/s2), the ice's drag (1/s)
const WALK = 0.33, PREC = 2.6;                         // precession walk speed per radian of tilt (m/s), its turn rate (rad/s)
const CORD = 0.42, TOGGLE_R = 0.1;                     // cord length (m), how close a hand must be to take the bead
const TIMER = 8, RINGS = [0.04, 0.14, 0.26], RATE = [3.0, 2.25, 1.25];
const NOHIT = groups(G.ITEM, 0);

const LAYOUTS = [
  { name: 'Ice Dish' },
  { name: 'Moat Ring', ridge: 0.15 },
  { name: 'Turning Dish', turn: 0.35 },
];
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: pull speed and its spread (m/s), aim error over the dish (m), drop height (m), hand drift while pulling (m/s)
const BOT = { pull: [1.6, 2.85, 3.15], pullSd: [0.35, 0.4, 0.3], aim: [0.06, 0.03, 0.018], drop: [0.22, 0.085, 0.075], drift: [0.18, 0.05, 0.045] };
const surfY = r => DY + r * r / (2 * RC);

export default class SpinningTops extends Booth {
  static info = {
    id: 'tops', name: 'Spinning Tops', icon: 'top',
    how: 'Hold a top over the dish, take the bead with your other hand and pull the cord fast.', ace: 'A top spins the whole 8 s in the gold centre',
    tip: 'Hold the top low and still over the gold centre, then pull the bead straight away, fast and smooth.',
    items: 3, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, settleMax: 16, wrap: 1.0, throwZ: -9,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const ice = p.ice ?? p.glass, snow = p.snow ?? p.white, stone = p.stone ?? p.metal, sand = p.sand ?? p.cream;
    this.rootQ = k.quatWorld([0, 0, 0]);
    // raked sand in rings round the stand, stones, two paper lanterns
    k.cyl(1.0, 1.02, 0.02, [0, 0.11, DZ], sand, { seg: 40, ground: false, shade: 0 });
    for (const r of [0.62, 0.74, 0.86, 0.97]) k.torus(r, 0.005, [0, 0.122, DZ], new THREE.Color(sand).multiplyScalar(0.9).getHex(), { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 3, ground: false });
    for (const [x, z, r] of [[0.75, DZ - 0.55, 0.1], [-0.8, DZ - 0.35, 0.07], [0.55, DZ + 0.75, 0.06]]) k.sphere(r, [x, 0.12, z], stone, { scale: [1.2, 0.55, 1], seg: 12 });
    for (const [x, z] of [[-0.72, DZ - 0.15], [0.72, DZ - 0.15]]) {
      k.cyl(0.018, 0.022, 1.25, [x, 0.62, z], p.wood, { seg: 8 });
      k.sphere(0.08, [x, 1.3, z], p.bulb, { glow: true, seg: 12, scale: [1, 1.25, 1] });
      k.cyl(0.045, 0.045, 0.02, [x, 1.41, z], p.dark, { seg: 10 });
    }
    // the stand (a low stone drum) and the ice dish: a shallow bowl with a snow rim
    k.cyl(DR + 0.06, DR + 0.1, DY - 0.08, [0, (DY - 0.08) / 2 + 0.02, DZ], stone, { seg: 32, collide: true, mat: 'stone' });
    const prof = []; for (let i = 0; i <= 10; i++) { const r = DR * i / 10; prof.push([r, surfY(r) - DY]); }
    prof.push([DR + 0.04, surfY(DR) - DY + 0.025]);
    this.dish = new THREE.Group(); this.dish.position.set(0, DY, DZ); this.root.add(this.dish);
    const dk = { parts: [] };
    const dm = (geom, color, glow, pos = [0, 0, 0], rot = [0, 0, 0]) => dk.parts.push({ geom, color, glow, pos, rot });
    dm(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 40), ice);
    dm(new THREE.TorusGeometry(DR + 0.04, 0.02, 6, 40), snow, false, [0, surfY(DR) - DY + 0.025, 0], [Math.PI / 2, 0, 0]);
    // the rings under the ice and painted marks that show the turning dish going round
    const ringCol = [p.gold, p.cloth1, p.trim];
    RINGS.forEach((r, i) => dm(new THREE.TorusGeometry(r, 0.004, 4, 40), ringCol[i], true, [0, surfY(r) - DY + 0.0015, 0], [Math.PI / 2, 0, 0]));
    dm(new THREE.CircleGeometry(RINGS[0] - 0.006, 24), p.gold, false, [0, 0.0015, 0], [-Math.PI / 2, 0, 0]);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, r = 0.2; dm(new THREE.BoxGeometry(0.05, 0.002, 0.008), p.cloth2, false, [Math.cos(a) * r, surfY(r) - DY + 0.002, Math.sin(a) * r], [0, -a, 0]); }
    if (L.ridge) dm(new THREE.TorusGeometry(L.ridge, 0.009, 6, 40), snow, false, [0, surfY(L.ridge) - DY + 0.004, 0], [Math.PI / 2, 0, 0]);
    this.dish.add(new THREE.Mesh(merged(dk.parts), this.game.material(0, 'vertex')));
    k.colCyl(DR, 0.03, [0, DY - 0.015, DZ], null, 'ice');
    // glowing ring lights (one per ring) that brighten while a top spins in that ring
    this.ringGlow = RINGS.map((r, i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(r - 0.004, 0.006, 4, 40), new THREE.MeshBasicMaterial({ color: ringCol[i], transparent: true, opacity: 0 }));
      m.rotation.x = Math.PI / 2; m.position.set(0, surfY(r) + 0.003, DZ); this.root.add(m); return m;
    });
    // the rack: a little wooden bar across the near rim with three pegs
    k.box(0.56, 0.03, 0.05, [0, DY + 0.08, DZ + DR + 0.12], p.wood, {});
    for (const s of [-1, 1]) k.box(0.03, 0.12, 0.03, [s * 0.27, DY + 0.02, DZ + DR + 0.12], p.wood, {});
    for (let i = 0; i < 3; i++) k.cyl(0.008, 0.008, 0.03, [(i - 1) * 0.18, DY + 0.105, DZ + DR + 0.12], p.trim, { seg: 6 });
    // the bead on the cord, and the cord (one stretched cylinder)
    this.bead = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), this.game.material(p.wood, 'gloss'));
    this.cord = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 1, 5).translate(0, 0.5, 0), this.game.material(p.trim, 'matte'));
    this.root.add(this.bead, this.cord); this.bead.visible = this.cord.visible = false;
    this.tops = [];
    this.decor();
    this.onStep(dt => this._step(dt));
  }

  // ---- round six: the top maker's garden (looked at, never played on: nothing here has a collider)
  decor() {
    const k = this.kit, p = this.pal;
    torii(k, p, { z: -1.2, w: 2.2, h: 2.1, post: 0.055 });
    chime(k, p, 0.62, 1.62, -1.2);
    // a big carved top on a stone plinth, leaning as if mid-spin, with painted bands (the garden's sculpture)
    const gx = 0.72, gz = -1.75, sc = 5.2;
    k.cyl(0.24, 0.28, 0.22, [gx, 0.21, gz], tint(p.stone, 0.95), { seg: 8 });
    k.cyl(0.27, 0.27, 0.03, [gx, 0.335, gz], p.dark, { seg: 8, ground: false });
    const prof = [[0.0005, -TH], [0.006, -TH + 0.006], [0.02, -0.012], [TR, 0.004], [TR * 0.92, 0.014], [0.014, 0.02], [0.008, 0.024], [0.008, TH - 0.004], [0.002, TH]].map(([r, y]) => [r * sc, y * sc]);
    const tilt = [0.12, 0, -0.16], cy = 0.35 + TH * sc;
    k.lathe(prof, [gx, cy, gz], p.wood, { seg: 18, rot: tilt, ground: false });
    for (const [y, r, c] of [[0.006, TR * 1.005, p.red], [-0.007, 0.026, p.cloth2], [0.014, TR * 0.9, p.dark]]) k.cyl(r * sc, r * sc, 0.006 * sc, [gx + Math.sin(-tilt[2]) * y * sc, cy + y * sc, gz + Math.sin(tilt[0]) * y * sc], c, { seg: 18, rot: tilt, open: true, ground: false });
    k.sphere(0.0095 * sc, [gx - Math.sin(tilt[2]) * (TH - 0.006) * sc, cy + (TH - 0.006) * sc, gz + Math.sin(tilt[0]) * (TH - 0.006) * sc], p.red, { seg: 10, ground: false });
    for (const r of [0.38, 0.46]) k.torus(r, 0.005, [gx, 0.115, gz], tint(p.sand, 0.9), { rot: [Math.PI / 2, 0, 0], seg: 32, tseg: 3, ground: false });
    k.cyl(0.5, 0.5, 0.012, [gx, 0.108, gz], p.sand, { seg: 32, shade: 0, ground: false });
    // the maker's pavilion with a shelf of finished tops on its step, a steaming pool, pines and ice behind
    pavilion(k, p, -0.62, -2.0, 0.95, 0.25);
    for (let i = 0; i < 4; i++) {
      const x = -0.92 + i * 0.13, c = [p.red, p.blue, p.green, p.teal][i];
      k.cone(0.025, 0.035, [x, 0.33, -1.6 + i * 0.035], p.wood, { seg: 10, rot: [Math.PI, 0, 0], ground: false });
      k.cyl(0.026, 0.026, 0.008, [x, 0.35, -1.6 + i * 0.035], c, { seg: 10, ground: false });
      k.cyl(0.006, 0.006, 0.03, [x, 0.37, -1.6 + i * 0.035], p.wood, { seg: 6, ground: false });
    }
    steamPool(k, p, 0.05, -2.25, 0.28, 3);
    pine(k, p, 1.1, -2.3, 1.7, 11);
    pine(k, p, -1.15, -1.5, 1.5, 12);
    iceCliffs(k, p, { x0: -1.3, x1: 1.3, z: -2.65, h: 2.2, seed: 37, depth: 0.5 });
    iceCrystal(k, p, 0.5, 0.1, -2.5, 0.55, 71, true);
    bamboo(k, p, 1.05, -0.95, 3, 1.4, 6);
    // trim on the rack: a cream bead on each post and a teal cord along the bar
    for (const s of [-1, 1]) k.sphere(0.02, [s * 0.27, DY + 0.105, DZ + DR + 0.12], p.cream, { seg: 8, ground: false });
    k.box(0.5, 0.006, 0.052, [0, DY + 0.096, DZ + DR + 0.12], p.trim, { ground: false });
  }

  makeItem(i) {
    const p = this.pal, cols = [p.red, p.blue, p.green];
    const body = new THREE.LatheGeometry([[0.0005, -TH], [0.006, -TH + 0.006], [0.02, -0.012], [TR, 0.004], [TR * 0.92, 0.014], [0.014, 0.02], [0.008, 0.024], [0.008, TH - 0.004], [0.002, TH]].map(([r, y]) => new THREE.Vector2(r, y)), 18);
    const geo = merged([
      { geom: body, color: p.wood },
      { geom: new THREE.CylinderGeometry(TR * 1.005, TR * 0.99, 0.006, 18, 1, true), color: cols[i % 3], pos: [0, 0.006, 0] },
      { geom: new THREE.CylinderGeometry(0.0285, 0.0215, 0.005, 18, 1, true), color: p.cloth2, pos: [0, -0.007, 0] },
      { geom: new THREE.SphereGeometry(0.0095, 8, 6), color: cols[i % 3], pos: [0, TH - 0.006, 0] },
      { geom: new THREE.CylinderGeometry(0.0003, 0.0035, 0.008, 6), color: p.metal, pos: [0, -TH + 0.002, 0] },
      // round six: a dark band on the shoulder, a coloured ring round the stem, a cream ring at the crown
      { geom: new THREE.CylinderGeometry(TR * 0.94, TR * 0.99, 0.004, 18, 1, true), color: p.dark, pos: [0, 0.0105, 0] },
      { geom: new THREE.CylinderGeometry(0.0085, 0.0085, 0.005, 10, 1, true), color: cols[i % 3], pos: [0, 0.03, 0] },
      { geom: new THREE.TorusGeometry(0.0115, 0.0018, 4, 14), color: p.cream, pos: [0, 0.019, 0], rot: [Math.PI / 2, 0, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [(i - 1) * 0.18, DY + 0.16, DZ + DR + 0.12], { type: 'cyl', r: TR, hh: TH * 0.8 }, { mat: 'wood', mass: 0.08 });
    const it = this.item(t, { kind: 'top', radius: TR, holdOffset: new V3(0, -0.055, -0.03), holdRot: [0, 0, 0] });
    it.ts = { live: false, phase: 'idle', p: new V3(), v: new V3() };
    this.tops.push(it);
    return it;
  }
  _buildTray() { return new THREE.Group(); }
  slotPos(i) { return this.kit.toWorld([(i - 1) * 0.18, DY + 0.155, DZ + DR + 0.12]); }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }
  // a top that has been spun this turn stays put; no passing a top to the hand that pulls the cord
  grabbable(it, h) { if (it.counted || it.state === 'held') return false; if (this.tops.some(x => x.state === 'held' && x.hand !== h)) return false; return super.grabbable(it, h); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.pull = null; this.spun = 0; this.score = 0; this.list = [];
    for (const t of this.tops) { t.ts.live = false; t.ts.phase = 'idle'; }
    this.detail = '';
  }

  // ------------------------------------------------------------------ the cord (per frame)
  _beadAt(top) {
    const s = top.hand?.side === 'left' ? 1 : -1;
    return this.kit.toLocal(top.position.clone()).add(new V3(s * 0.065, -0.005, 0));
  }
  tick(dt) {
    const top = this.tops.find(t => t.state === 'held' && t.hand), now = this.game.input.time;
    if (!top || this.state !== 'play') { this.pull = null; this.bead.visible = this.cord.visible = false; }
    else {
      const th = top.hand, tl = this.kit.toLocal(top.position.clone());
      if (!this.pull) {
        const b = this._beadAt(top);
        for (const o of this.game.input.hands) {
          if (o === th || o.held || !o.connected) continue;
          const btn = o.down('grip') ? 'grip' : o.down('trigger') ? 'trigger' : null;
          if (btn && this.kit.toLocal(o.holdPoint()).distanceTo(b) < TOGGLE_R) {
            this.pull = { hand: o, btn, top, d0: this.kit.toLocal(o.holdPoint()).distanceTo(tl), un: 0, hist: [], click: 0 };
            o.pulse(0.3, 20); this.game.audio?.play('pick', { pos: o.holdPoint() });
          }
        }
      }
      const P = this.pull;
      let beadL = this._beadAt(top);
      if (P && P.top === top) {
        const o = P.hand, hl = this.kit.toLocal(o.holdPoint());
        P.un = Math.max(P.un, hl.distanceTo(tl) - P.d0);
        P.hist.push([now, P.un]); while (P.hist.length > 2 && now - P.hist[1][0] > 0.12) P.hist.shift();
        beadL = hl;
        const c = Math.floor(P.un / 0.035);
        if (c > P.click) { P.click = c; o.pulse(0.2, 8); th.pulse(0.12, 8); }
        if (P.un >= CORD) this._spin(top, P);
        else if (o.up(P.btn) || !o.connected) this.pull = null;   // let go of the bead: the cord winds back
      } else if (P) this.pull = null;
      this.bead.visible = this.cord.visible = !!this.tops.find(t => t.state === 'held');
      if (this.bead.visible) {
        this.bead.position.copy(beadL);
        const d = beadL.clone().sub(tl), len = d.length();
        this.cord.position.copy(tl); this.cord.scale.set(1, Math.max(0.01, len), 1);
        this.cord.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
      }
    }
    // ring lights
    const lit = [0, 0, 0];
    for (const t of this.tops) if (t.ts.phase === 'spin' && t.ts.ring >= 0) lit[t.ts.ring] = 1;
    this.ringGlow.forEach((m, i) => { m.material.opacity += ((lit[i] ? 0.85 : 0) - m.material.opacity) * Math.min(1, dt * 6); });
    if (this.L.turn) this.dish.rotation.y = -this.L.turn * this.game.phys.time;
  }
  idleTick(dt) { if (this.L.turn) this.dish.rotation.y = -this.L.turn * this.game.phys.time; void dt; }

  // the cord ran out: the top drops spinning (counts as a throw)
  _spin(top, P) {
    const h = P.hist[0], last = P.hist[P.hist.length - 1];
    const speed = last[0] > h[0] ? (last[1] - h[1]) / (last[0] - h[0]) : 0;
    const now = this.game.input.time, th = top.hand;
    const hv = th.tracker.velocity(now);
    const pos = top.position.clone();
    this.pull = null;
    this.launch(top, pos, hv, top.quaternion.clone());
    top._groups(NOHIT); top.body.setGravityScale(0, true);
    const ts = top.ts;
    ts.live = true; ts.phase = 'fall'; ts.p.copy(this.kit.toLocal(pos)); ts.v.copy(hv.clone().applyQuaternion(this.rootQ.clone().invert()));
    ts.pull = speed; ts.t = 0; ts.T = 0; ts.pts = 0; ts.centre = true; ts.ring = -1; ts.phi = 0; ts.psi = 0; ts.tilt = 0; ts.full = false; ts.hopped = false;
    th.pulse(0.6, 50); P.hand.pulse(0.5, 40);
    this.game.audio?.play('whoosh', { pos, strength: clamp(speed / 4, 0.2, 0.8) });
    this.log.push({ ev: 'pull', speed: +speed.toFixed(2), t: this.turnTime });
  }

  // ------------------------------------------------------------------ 120 Hz: falling, spinning, wandering, clacking
  _step(dt) {
    const L = this.L;
    for (const top of this.tops) {
      const s = top.ts;
      if (!s.live || top.state !== 'flying') continue;
      const p = s.p, v = s.v, p0 = p.clone();
      const dx = p.x, dz = p.z - DZ, r = Math.hypot(dx, dz);
      if (s.phase === 'fall') {
        v.y -= GRAV * dt; p.addScaledVector(v, dt);
        const rr = Math.hypot(p.x, p.z - DZ);
        if (rr > DR + 0.02 && p.y < DY - 0.05) { this._die(top, 'off'); }
        else if (rr <= DR + 0.02 && p.y - TH <= surfY(Math.min(rr, DR))) this._land(top);
      } else if (s.phase === 'spin') {
        s.t += dt;
        const f = s.t / s.T;
        s.tilt = s.tilt0 + 0.5 * f * f * f;
        s.phi += PREC * dt;
        // the bowl pulls it to the middle; the ice drags it toward the ice's own motion (still, or the turning dish)
        const vs = L.turn ? new V3(L.turn * dz, 0, -L.turn * dx) : new V3();
        v.x += -K * dx * dt; v.z += -K * dz * dt;
        const kd = 1 - Math.exp(-DAMP * dt); v.x += (vs.x - v.x) * kd; v.z += (vs.z - v.z) * kd;
        const wv = WALK * s.tilt;
        p.x += (v.x + wv * Math.cos(s.phi)) * dt; p.z += (v.z + wv * Math.sin(s.phi)) * dt;
        let r1 = Math.hypot(p.x, p.z - DZ);
        if (L.ridge && (r - L.ridge) * (r1 - L.ridge) < 0) {
          const nx = dx / Math.max(r, 1e-6), nz = dz / Math.max(r, 1e-6), vr = (p.x - p0.x) * nx / dt + (p.z - p0.z) * nz / dt;
          if (Math.abs(vr) < 0.35) { p.x = p0.x; p.z = p0.z; const vn = v.x * nx + v.z * nz; v.x -= 1.5 * vn * nx; v.z -= 1.5 * vn * nz; r1 = r; }
          else if (!s.hopped) { s.hopped = true; this.game.audio?.play('glass', { pos: this.kit.toWorld(p), strength: 0.3 }); }
        }
        p.y = surfY(Math.min(r1, DR)) + TH;
        // points by ring, for up to TIMER s
        s.ring = r1 < RINGS[0] ? 0 : r1 < RINGS[1] ? 1 : r1 < RINGS[2] ? 2 : -1;
        if (s.t <= TIMER) { if (s.ring >= 0) s.pts += RATE[s.ring] * dt; if (s.t > 1.5 && s.ring !== 0) s.centre = false; }
        if (r1 > DR) this._die(top, 'off');
        else if (s.t >= s.T) this._die(top, 'out');
        else if (s.t >= TIMER && !s.full) { s.full = true; s.T = Math.min(s.T, s.t + 1.2); if (s.centre) this._ace(top); }   // the timer's bell: it winds down
      } else if (s.phase === 'fallen') {
        s.t += dt; v.multiplyScalar(Math.exp(-4 * dt)); p.addScaledVector(v, dt);
        const rr = Math.hypot(p.x, p.z - DZ);
        p.y = rr <= DR ? surfY(rr) + TR * 0.6 : Math.max(0.2, p.y - 0.8 * dt);
        s.tilt = Math.min(1.25, s.tilt + 4 * dt);
        if (s.t > 0.8) { s.live = false; v.set(0, 0, 0); }
      }
      // two spinning tops meet: they clack apart and both lose spin
      if (s.phase === 'spin') for (const o of this.tops) {
        const so = o.ts;
        if (o === top || !so.live || so.phase !== 'spin') continue;
        const d = new V3(p.x - so.p.x, 0, p.z - so.p.z), dl = d.length();
        if (dl < 2 * TR && dl > 1e-6) {
          d.multiplyScalar(1 / dl); p.addScaledVector(d, (2 * TR - dl) / 2); so.p.addScaledVector(d, -(2 * TR - dl) / 2);
          const rel = (v.x - so.v.x) * d.x + (v.z - so.v.z) * d.z;
          if (rel < 0) { v.addScaledVector(d, -rel); so.v.addScaledVector(d, rel); }
          v.addScaledVector(d, 0.15); so.v.addScaledVector(d, -0.15);
          for (const x of [s, so]) x.T = x.t + (x.T - x.t) * 0.75;
          this.game.audio?.play('wood', { pos: this.kit.toWorld(p), strength: 0.7 });
        }
      }
      // pose the body: tilted toward the walk, spinning about its own axis
      if (s.phase === 'spin') s.psi += (2 + 40 * Math.max(0, 1 - s.t / s.T)) * dt;
      const q = this.rootQ.clone().multiply(new Q().setFromAxisAngle(new V3(Math.sin(s.phi), 0, -Math.cos(s.phi)), s.tilt)).multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), s.psi));
      const w0 = this.kit.toWorld(p0), w1 = this.kit.toWorld(p), wv = w1.sub(w0).multiplyScalar(1 / dt);
      top.body.setTranslation(w0, true); top.body.setRotation(q, true); top.body.setLinvel(wv, true);
      top.body.setAngvel(s.live ? { x: 0, y: s.phase === 'spin' ? 6 : 1, z: 0 } : { x: 0, y: 0, z: 0 }, true);
    }
  }
  _land(top) {
    const s = top.ts, vh = Math.hypot(s.v.x, s.v.z), vy = Math.abs(s.v.y);
    let T = s.pull < 0.5 ? 0 : clamp(4.2 + (s.pull - 0.5) * 3.0, 0, 15);
    T *= 1 - clamp((vy - 0.45) * 0.6, 0, 0.4) - clamp(vh * 0.6, 0, 0.4);
    s.tilt0 = 0.04 + clamp((vy - 0.3) * 0.5, 0, 0.3) + clamp(vh * 0.6, 0, 0.3);
    s.p.y = surfY(Math.hypot(s.p.x, s.p.z - DZ)) + TH;
    s.v.y = 0; s.v.multiplyScalar(0.8);
    const at = this.kit.toWorld(s.p);
    this.game.audio?.play('glass', { pos: at, strength: clamp(vy, 0.2, 0.7) });
    if (T < 0.6) { this._die(top, 'flop'); return; }
    s.phase = 'spin'; s.T = T; s.t = 0; s.tilt = s.tilt0;
    this.log.push({ ev: 'land', T: +T.toFixed(2), x: +s.p.x.toFixed(3), z: +(s.p.z - DZ).toFixed(3), t: this.turnTime });
  }
  _die(top, why) {
    const s = top.ts;
    s.phase = 'fallen'; s.t = 0; s.why = why;
    const at = this.kit.toWorld(s.p);
    this.game.audio?.play(why === 'off' ? 'thunk' : 'wood', { pos: at, strength: 0.4 });
    const pts = Math.round(s.pts);
    this.list.push(pts);
    if (pts > 0 && !this.ace) this.award(pts, s.full ? 'full spin!' : 'spin', at.clone().add(new V3(0, 0.25, 0)));
    else if (why === 'flop') this.game.fx?.say?.('Pull faster!', at.clone().add(new V3(0, 0.25, 0)));
    else if (why === 'off') this.game.fx?.say?.('Off the dish!', at.clone().add(new V3(0, 0.25, 0)));
    this.detail = `${this.list.length} top${this.list.length === 1 ? '' : 's'}: ${this.list.join(' + ')}`;
  }
  _ace(top) {
    const at = this.kit.toWorld(top.ts.p).add(new V3(0, 0.3, 0));
    this.makeAce(at);
    this.game.fx?.burst?.('confetti', at, this.pal.gold);
    this.game.fx?.say?.('Spun out in the gold!', at);
    this.later(1.5, () => this.clear());
  }

  afterThrow(item) {
    item.ts.live = false;
    if (this.used >= this.info.items && !this.tops.some(t => t.ts.live)) this.clear();
  }
  busy() { return false; }
  aimTargets() { return [this.kit.toWorld([0, DY + 0.1, DZ])]; }

  // ------------------------------------------------------------------ a scripted player
  // Waits for the dish to be clear, picks up a top, holds it over the middle, takes the bead with the other hand and
  // pulls it straight out to the side. Aim, drop height, steadiness and pull speed come from skill.
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ace;
    const side = this.side === -1 ? 'left' : 'right', other = side === 'left' ? 'right' : 'left', sg = side === 'left' ? -1 : 1;
    const g = gaussOf(rnd), P = {}; for (const k in BOT) P[k] = bySkill(skill, BOT[k]);
    const q = this.rootQ, hold = new V3(0, -0.055, -0.03);
    const handFor = c => this.kit.toWorld(c).sub(hold.clone().applyQuaternion(q));
    while (alive() && this.used < this.info.items) {
      let w = 0; while (alive() && this.tops.some(t => t.ts.live && !t.ts.full) && w < 16) { await d.wait(side, 0.1); w += 0.1; }
      const top = this.tops.find(t => t.state === 'rest' && !t.counted);
      if (!alive() || !top) break;
      await d.grab(side, top, handFor(new V3(sg * 0.1, DY + 0.25, DZ + 0.15)));
      const c = new V3(g() * P.aim, surfY(0) + TH + Math.max(0.02, P.drop * (1 + 0.5 * g())), DZ + g() * P.aim);
      await d.move(side, handFor(c), 0.5, q);
      const bead = this._beadAt(top), oh = d.hand(other);
      await d.move(other, this.kit.toWorld(bead).sub(oh.holdOffset.clone().applyQuaternion(oh.quat)), 0.4);
      await d.set(other, 'grip', 1);
      await d.wait(other, 0.1);
      const V = Math.max(0.6, P.pull + P.pullSd * g()), dir = new V3(-sg, 0.15 * g(), 0.2 * g()).normalize();
      const drift = new V3(g(), 0.3 * g(), g()).normalize().multiplyScalar(P.drift);
      const o0 = oh.pos.clone(), hp = d.hand(side).pos.clone();
      const n = this.used;
      d.custom(side, (h, t) => { if (this.used > n || t > 2.5 || !alive()) return true; h.pos.copy(hp).addScaledVector(drift, Math.min(t, 0.6)); return false; });
      await d.custom(other, (h, t) => {
        const s = t < 0.12 ? V * t * t / 0.24 : V * 0.06 + V * (t - 0.12);
        h.pos.copy(o0).addScaledVector(dir.clone().applyQuaternion(q), s);
        return this.used > n || t > 2.5 || !alive();
      });
      await d.set(other, 'grip', 0);
      await d.set(side, 'grip', 0);
      d.move(other, this.kit.toWorld([-sg * 0.25, 1.0, STAND - 0.1]), 0.3);
      await d.move(side, this.kit.toWorld([sg * 0.2, 1.05, STAND - 0.15]), 0.3);
    }
    let w = 0; while (this.state === 'play' && this.tops.some(t => t.ts.live) && w < 16) { await d.wait(side, 0.1); w += 0.1; }
  }
}

// RUBY PANNING: a long wooden trough of water over red Mars sand, a brass prospector's pan and a glass vial on a stand.
// Pick up the pan (the 55 s clock starts), dip it to the bottom of the trough to scoop a load of sand, then hold it in
// the water and SWIRL it: little circles of your wrist, pan level. The sand washes over the rim and the rubies show.
// Pick them out of the pan with your other hand and drop them into the vial. Three scoops.
// Real-life trick (gold panning): the heavy stones sink and the light sand rides on top, so a steady, level swirl at
// the surface washes the sand away and keeps the gems. Swirl too hard, or tip the pan, and the gems slosh out with it;
// drag it back and forth instead of round and the sand barely moves.
// Here: the pan's middle is tracked every frame. In the water, moving at a calm swirling speed (Wash Tub 0.12 to 0.6
// m/s; Fine Silt 0.08 to 0.34) while it keeps turning round, the sand washes off in about three seconds of swirling.
// Faster than the slosh speed (0.75; Fine Silt 0.45), or tipped past 35 degrees, and every 0.3 s of it washes a
// ruby out, in the order they lie. Rubies show once the sand is nearly gone.
// Points: a small ruby 6, a middle one 10 (Vial Rack: only in the vial for its size). ACE: the big ruby (in the second
// scoop, lying right where a careless swirl washes it out early) in the vial.
// Layouts: WASH TUB (one trough, one vial), FINE SILT (light silt that wants a slower, gentler swirl), VIAL RACK (three
// vials, small / middle / big: sort them as you pick).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.35, ROUND = 55;
const TR = { x: 0, z: -0.32, w: 0.9, d: 0.34 }, W = 0.8, SAND = 0.66;      // trough (local), water surface, sand bed
const PAN_D = 0.17, PAN_R = 0.12, PICK_R = 0.045, BIG_CAP = 0.014, BIG_SLOSH = 0.8;
const PTS = { s: 6, m: 10 };
const SCOOPS = [['s', 's', 'm'], ['m', 's', 's'], ['s', 'b', 's', 'm']];
const SPOTS = [[0.05, 0.02], [-0.045, 0.04], [0.0, -0.055], [-0.05, -0.03], [0.06, -0.04]];
const LAYOUTS = [
  { name: 'Wash Tub', swirl: [0.12, 0.6], slosh: 0.75, vials: [{ x: -0.24, z: 0.02, k: null }] },
  { name: 'Fine Silt', swirl: [0.08, 0.34], slosh: 0.45, silt: true, vials: [{ x: -0.24, z: 0.02, k: null }] },
  { name: 'Vial Rack', swirl: [0.12, 0.6], slosh: 0.75, vials: [{ x: -0.3, z: 0.06, k: 's' }, { x: -0.2, z: 0.06, k: 'm' }, { x: -0.25, z: -0.03, k: 'b' }] },
];
const VIAL = { y: 0.86, h: 0.12, r: 0.03 };
// scripted players by skill: swirl speed (as a share of the window's middle), its spread, how often they tip, picking
// and dropping error (m), how often they put a ruby in the wrong vial, thinking (s)
const BOT = { speed: [1.45, 1.06, 1.0], sd: [0.45, 0.35, 0.15], drop: [0.036, 0.019, 0.012], mix: [0.25, 0.08, 0.02], think: [1.0, 0.5, 0.3], hand: [0.45, 0.7, 1.0] };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const UP = new V3(0, 1, 0);

export default class RubyPanning extends Booth {
  static info = {
    id: 'goldpan', name: 'Ruby Panning', icon: 'gem',
    how: 'Scoop sand from the trough, swirl the pan gently in the water, pick the rubies into the vial!', ace: 'The big ruby in the vial',
    items: 1, shell: { w: 2.4, d: 1.8, walls: false, back: false, counter: false }, wrap: 1.2,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.rootQ = k.quatWorld([0, 0, 0]);
    // the trough: wooden sides on trestles, red sand under water
    k.box(TR.w + 0.08, 0.04, TR.d + 0.08, [TR.x, SAND - 0.06, TR.z], p.wood, { collide: true });
    for (const s of [-1, 1]) { k.box(TR.w + 0.08, W - SAND + 0.12, 0.03, [TR.x, (W + SAND) / 2, TR.z + s * (TR.d / 2 + 0.03)], p.wood, { collide: true }); k.box(0.03, W - SAND + 0.12, TR.d + 0.08, [TR.x + s * (TR.w / 2 + 0.03), (W + SAND) / 2, TR.z], p.wood, { collide: true }); }
    for (const s of [-1, 1]) k.box(0.06, SAND - 0.08, TR.d, [TR.x + s * (TR.w / 2 - 0.08), (SAND - 0.08) / 2, TR.z], p.trim, {});
    k.box(TR.w, 0.02, TR.d, [TR.x, SAND - 0.03, TR.z], L.silt ? p.pink : p.sand ?? p.red, { ground: false });
    const water = new THREE.Mesh(new THREE.BoxGeometry(TR.w, 0.01, TR.d), new THREE.MeshPhongMaterial({ color: this.game.theme.water ?? p.teal, transparent: true, opacity: 0.55, shininess: 90 }));
    water.position.set(TR.x, W, TR.z); this.root.add(water);
    k.box(0.12, 0.6, 0.03, [TR.x + TR.w / 2 + 0.12, W + 0.1, TR.z - 0.1], p.metal, {});   // a pump spout
    deco(k, p, 0, 0.1, -1.4, 1.7, 1.2);
    this.buildCamp();
    // the vials on a brass stand
    this.vials = L.vials.map(v => {
      k.cyl(0.05, 0.06, VIAL.y - 0.01, [v.x, (VIAL.y - 0.01) / 2, v.z], p.trim, { seg: 10 });
      k.cyl(VIAL.r + 0.004, VIAL.r + 0.004, 0.01, [v.x, VIAL.y, v.z], p.gold, { seg: 14 });
      k.cyl(VIAL.r, VIAL.r * 0.9, VIAL.h, [v.x, VIAL.y + VIAL.h / 2, v.z], p.glass, { seg: 14, open: true, ground: false });
      k.torus(VIAL.r, 0.004, [v.x, VIAL.y + VIAL.h, v.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 16 });
      if (v.k) k.sphere({ s: 0.008, m: 0.012, b: 0.018 }[v.k], [v.x, VIAL.y - 0.03, v.z + 0.06], p.red, { ground: false });
      return { ...v, n: 0 };
    });
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.02, 0.01), this.barMat); this.bar.position.set(0, SAND - 0.02, TR.z + TR.d / 2 + 0.05); this.root.add(this.bar);
    // the rubies (a pool of five, reused for every scoop) and the vials' contents
    const gemGeo = new THREE.OctahedronGeometry(1, 0);
    this.gemMats = { s: this.game.material(p.red, 'glass'), m: this.game.material(p.pink, 'glass'), b: this.game.material(p.red, 'gloss') };
    this.gems = [0, 1, 2, 3, 4].map(() => { const m = new THREE.Mesh(gemGeo, this.gemMats.s); m.visible = false; this.root.add(m); return { m, state: 'none' }; });
    this.inVial = [];
  }

  // ---- the panning camp: the canyon close behind, the deco gate, gold trim and chevrons on the trough, a hand pump
  // with a gold wheel, a sluice chute with riffles, sacks of red sand, and the big ruby on show in a glass case
  buildCamp() {
    const k = this.kit, p = this.pal;
    canyon(k, p, { w: 2.4, z: -1.62, h: 2.0, seed: 7, pillars: false });
    gate(k, p, { w: 2.4, z: -1.05, fan: 0.38 });
    // the trough's trim
    const top = W + 0.06, fz = TR.z + TR.d / 2 + 0.047;
    for (const s of [-1, 1]) { k.box(TR.w + 0.12, 0.014, 0.045, [TR.x, top, TR.z + s * (TR.d / 2 + 0.03)], p.gold, { ground: false }); k.box(0.045, 0.014, TR.d + 0.1, [TR.x + s * (TR.w / 2 + 0.03), top, TR.z], p.gold, { ground: false }); }
    chevrons(k, p, TR.x - TR.w / 2 + 0.06, TR.x + TR.w / 2 - 0.06, (W + SAND) / 2 - 0.03, fz, 0.08);
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.box(0.05, 0.27, 0.05, [TR.x + s * (TR.w / 2 + 0.035), (W + SAND) / 2, TR.z + t * (TR.d / 2 + 0.035)], p.trim, { ground: false });
    // the pump: a gold-capped column beside the spout, a wheel with a crank handle, a pipe over to the spout
    const px = TR.x + TR.w / 2 + 0.24, pz = TR.z - 0.1;
    k.cyl(0.04, 0.05, 0.95, [px, 0.575, pz], p.trim, { seg: 10 });
    k.cyl(0.055, 0.055, 0.03, [px, 1.06, pz], p.gold, { seg: 10 });
    k.torus(0.1, 0.008, [px + 0.06, 0.9, pz], p.gold, { rot: [0, Math.PI / 2, 0], seg: 20, tseg: 4 });
    for (let i = 0; i < 4; i++) k.box(0.006, 0.2, 0.006, [px + 0.06, 0.9, pz], p.gold, { rot: [i * Math.PI / 4, 0, 0] });
    k.cyl(0.008, 0.008, 0.07, [px + 0.095, 0.9 + 0.1, pz], p.wood, { rot: [0, 0, Math.PI / 2], seg: 6 });
    k.cyl(0.014, 0.014, 0.12, [px - 0.06, 1.0, pz], p.metal, { rot: [0, 0, Math.PI / 2], seg: 8 });
    // the sluice: a wooden chute climbing away behind the trough, riffle bars, water in it, trestle legs
    const c0 = new V3(-0.18, top + 0.02, TR.z - TR.d / 2 - 0.12), c1 = new V3(-0.18, 1.3, -1.18), len = c0.distanceTo(c1), mid = c0.clone().lerp(c1, 0.5), ang = Math.atan2(c1.y - c0.y, c0.z - c1.z);
    k.box(0.22, 0.02, len, [mid.x, mid.y, mid.z], p.wood, { rot: [ang, 0, 0] });
    for (const s of [-1, 1]) k.box(0.015, 0.06, len, [mid.x + s * 0.11, mid.y + 0.025, mid.z], tint(p.wood, s, 7).multiplyScalar(0.88), { rot: [ang, 0, 0] });
    k.box(0.19, 0.006, len * 0.96, [mid.x, mid.y + 0.014, mid.z], this.game.theme.water ?? p.teal, { rot: [ang, 0, 0], ground: false });
    for (let i = 1; i < 7; i++) { const q = c0.clone().lerp(c1, i / 7); k.box(0.19, 0.016, 0.012, [q.x, q.y + 0.02, q.z], p.gold, { rot: [ang, 0, 0], ground: false }); }
    for (const f of [0.45, 0.92]) { const q = c0.clone().lerp(c1, f); for (const s of [-1, 1]) k.box(0.03, q.y - 0.1, 0.03, [q.x + s * 0.1, (q.y + 0.1) / 2, q.z], p.trim, {}); }
    // sacks of sand by the trough (left)
    for (const [x, z, r] of [[-0.75, -0.55, 0.11], [-0.92, -0.42, 0.1], [-0.83, -0.72, 0.09]]) { k.sphere(r, [x, 0.1 + r * 0.8, z], tint(p.cream, x * 10, 7), { scale: [1, 1.2, 0.9], seg: 10 }); k.torus(r * 0.35, 0.008, [x, 0.1 + r * 1.75, z], p.wood, { rot: [Math.PI / 2, 0, 0], seg: 10, tseg: 4 }); }
    // the big ruby on show: a stepped pedestal, a glass case, the ruby glowing inside
    const rx = 0.82, rz = -0.75;
    k.box(0.22, 0.12, 0.22, [rx, 0.16, rz], p.trim, {});
    k.box(0.16, 0.6, 0.16, [rx, 0.52, rz], p.wall, {});
    for (const y of [0.3, 0.78]) k.box(0.17, 0.02, 0.17, [rx, y, rz], p.gold, {});
    chevrons(k, p, rx - 0.06, rx + 0.06, 0.55, rz + 0.082, 0.05);
    k.box(0.19, 0.03, 0.19, [rx, 0.835, rz], p.gold, {});
    k.cyl(0.075, 0.075, 0.18, [rx, 0.94, rz], p.glass, { seg: 16, open: true, ground: false });
    k.cyl(0.08, 0.06, 0.03, [rx, 1.045, rz], p.gold, { seg: 16 });
    k.add(new THREE.OctahedronGeometry(0.045, 0), [rx, 0.92, rz], p.red, { scale: [1, 1.3, 1], glow: true, rot: [0, 0.4, 0] });
  }

  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.LatheGeometry([[0.0, -0.025], [PAN_R * 0.55, -0.025], [PAN_R, 0.012], [PAN_R + 0.008, 0.016]].map(([r, y]) => new THREE.Vector2(r, y)), 28), color: p.gold, pos: [0, 0, -PAN_D] },
      { geom: new THREE.CylinderGeometry(0.014, 0.016, 0.1, 10), color: p.wood, pos: [0, 0.0, -0.01], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.02, 0.008, 0.05), color: p.metal, pos: [0, 0.0, -0.065] },
      // riffle rings round the inside of the pan, a rolled rim, wraps on the handle and a gold end cap
      ...[[0.085, -0.012], [0.1, -0.0015]].map(([r, y]) => ({ geom: new THREE.TorusGeometry(r, 0.0022, 4, 28), color: p.yellow, pos: [0, y + 0.001, -PAN_D], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.TorusGeometry(PAN_R + 0.006, 0.004, 5, 28), color: p.gold, pos: [0, 0.015, -PAN_D], rot: [Math.PI / 2, 0, 0] },
      ...[0.0, 0.022].map(z => ({ geom: new THREE.TorusGeometry(0.0165, 0.003, 4, 10), color: p.dark, pos: [0, 0, z] })),
      { geom: new THREE.SphereGeometry(0.018, 10, 8), color: p.gold, pos: [0, 0, 0.04] },
      { geom: new THREE.CylinderGeometry(0.03, 0.03, 0.004, 14), color: p.gold, pos: [0, -0.028, -PAN_D] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.3, 1.2, STAND - 0.1], [
      { type: 'cyl', r: PAN_R, hh: 0.02, pos: new V3(0, 0, -PAN_D) },
      { type: 'box', hx: 0.015, hy: 0.015, hz: 0.06, pos: new V3(0, 0, -0.02) },
    ], { mat: 'metal', mass: 0.4 });
    this.sandMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20), this.game.material(this.L.silt ? this.pal.pink : this.pal.sand ?? this.pal.red, 'matte'));
    this.sandMesh.position.set(0, -0.008, -PAN_D); t.mesh.add(this.sandMesh);
    this.pan = this.item(t, { kind: 'pan', tool: true, holdOffset: new V3(0, 0, 0.02), radius: 0.12 });
    return this.pan;
  }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.04; return v; }
  grabbable(it, h) { return it.state === 'held' ? false : super.grabbable(it, h); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.scoop = 0; this.loaded = false; this.sand = 0; this.slosh = 0; this.prev = null; this.turn = 0; this.lastHd = null;
    this.got = { s: 0, m: 0, b: 0 }; this.wrong = 0; this.lost = 0; this.held = [null, null];
    for (const g of this.gems) { g.state = 'none'; g.m.visible = false; }
    for (const v of this.vials) v.n = 0;
    for (const m of this.inVial) this.root.remove(m); this.inVial = [];
    this.bar.scale.x = 1; this.detail = ''; this._sandShow();
  }

  // ------------------------------------------------------------------ the pan
  panPose() {
    const it = this.pan, c = new V3(0, 0, -PAN_D).applyQuaternion(it.to.q).add(it.to.p);
    return { c: this.kit.toLocal(c), n: UP.clone().applyQuaternion(it.to.q).applyQuaternion(this.rootQ.clone().invert()), q: it.to.q };
  }
  inTrough(c, pad = 0) { return Math.abs(c.x - TR.x) < TR.w / 2 - PAN_R * 0.6 + pad && Math.abs(c.z - TR.z) < TR.d / 2 - PAN_R * 0.4 + pad; }
  gemWorld(i) { const s = SPOTS[i]; return new V3(s[0], 0.004 + (this.sand > 0.3 ? 0.002 : 0.008), -PAN_D + s[1]).applyQuaternion(this.pan.to.q).add(this.pan.to.p); }
  _sandShow() { const s = this.loaded ? this.sand : 0; this.sandMesh.visible = s > 0.01; this.sandMesh.scale.set(PAN_R * (0.6 + 0.35 * s), 0.004 + 0.02 * s, PAN_R * (0.6 + 0.35 * s)); }

  tick(dt) {
    if (this.state !== 'play') return;
    const it = this.pan, h = it.hand;
    if (this.t0 < 0 && it.state === 'held') { this.t0 = this.turnTime; this.game.audio?.play('whistle', { pos: it.position }); }
    if (this.t0 >= 0 && !this.ended) {
      const rt = this.turnTime - this.t0;
      this.bar.scale.x = Math.max(0.001, 1 - rt / ROUND);
      if (rt >= ROUND) return this._end();
    }
    if (it.state === 'held' && h && !this.ended) this._panning(dt, h);
    else this.prev = null;
    this._picking();
    if (!this.ended && this.scoop >= SCOOPS.length && !this.loaded && !this.gems.some(g => g.state === 'pan' || g.state === 'hand')) this._end();
    this._draw();
  }
  _panning(dt, h) {
    const { c, n } = this.panPose(), L = this.L;
    const pans = this.gems.filter(g => g.state === 'pan' || g.state === 'hand').length;
    // scoop: the pan's middle down at the sand bed, with an empty pan and scoops left
    if (!this.loaded && !pans && this.scoop < SCOOPS.length && this.inTrough(c) && c.y < SAND + 0.05) {
      this.loaded = true; this.sand = 1; this.slosh = 0;
      const list = SCOOPS[this.scoop++];
      list.forEach((sz, i) => { const g = this.gems[i]; g.state = 'pan'; g.size = sz; g.spot = i; g.m.material = this.gemMats[sz]; g.m.scale.setScalar({ s: 0.009, m: 0.013, b: 0.02 }[sz]); });
      this.game.audio?.play('splash', { pos: this.kit.toWorld(c), strength: 0.5 }); h.pulse(0.5, 60);
      this.log.push({ ev: 'scoop', n: this.scoop, t: this.turnTime });
    }
    // the swirl: horizontal speed of the pan's middle, and how fast its direction of travel turns
    if (this.prev) {
      const v = c.clone().sub(this.prev).multiplyScalar(1 / Math.max(dt, 1e-3)), sp = Math.hypot(v.x, v.z), hd = Math.atan2(v.x, v.z);
      if (sp > 0.04 && this.lastHd != null) { const dh = Math.atan2(Math.sin(hd - this.lastHd), Math.cos(hd - this.lastHd)); this.turn += (Math.abs(dh) / dt - this.turn) * Math.min(1, dt * 6); }
      else this.turn *= Math.exp(-dt * 4);
      this.lastHd = sp > 0.04 ? hd : this.lastHd;
      const wet = this.inTrough(c, 0.04) && c.y < W + 0.03 && c.y > SAND + 0.01;
      if (this.loaded) {
        const big = this.gems.some(g => g.state === 'pan' && g.size === 'b');
        const tipped = n.y < Math.cos(35 * Math.PI / 180), wild = wet && sp > L.slosh * (big ? BIG_SLOSH : 1);
        if (tipped || wild) {
          this.slosh += dt * (tipped ? 2 : 1);
          if (this.slosh >= 0.3) { this.slosh = 0; this._washOut(); }
        } else this.slosh = Math.max(0, this.slosh - dt * 0.5);
        if (wet && this.sand > 0 && sp >= L.swirl[0] && sp <= L.swirl[1] && n.y > 0.9) {
          const round = this.turn > 1.6;
          this.sand = Math.max(0, this.sand - dt * (round ? 0.34 : 0.05));
          if (round && Math.floor(this.turnTime * 4) !== Math.floor((this.turnTime - dt) * 4)) h.pulse(0.12, 15);
        }
        if (this.sand <= 0.12 && this.sand > 0) { this.sand = 0; this.game.audio?.play('ding', { pos: this.kit.toWorld(c), strength: 0.4 }); h.pulse(0.4, 40); }
        if (!this.gems.some(g => g.state === 'pan' || g.state === 'hand') && this.sand <= 0) this.loaded = false;
      }
    }
    this.prev = c;
    this._sandShow();
  }
  _washOut() {
    const g = this.gems.filter(g => g.state === 'pan').sort((a, b) => a.spot - b.spot)[0];
    if (!g) return;
    g.state = 'lost'; g.m.visible = false; this.lost++;
    const at = this.gemWorld(g.spot);
    this.game.audio?.play('splash', { pos: at, strength: 0.3 }); this.game.fx?.say?.(g.size === 'b' ? 'The big ruby washed out!' : 'A ruby sloshed out!', at);
    this.pan.hand?.pulse(0.7, 70);
    this.log.push({ ev: 'washout', size: g.size, t: this.turnTime });
    if (!this.gems.some(x => x.state === 'pan' || x.state === 'hand') && this.sand <= 0) this.loaded = false;
  }

  // ------------------------------------------------------------------ the free hand picks rubies
  _picking() {
    for (const h of this.game.input.hands) {
      if (h === this.pan.hand) continue;
      const g = this.held[h.index];
      if (g) {
        if (h.up(g.btn) || !h.connected || this.state !== 'play') this._release(h, g);
        continue;
      }
      if (this.ended || !h.connected || h.held || this.sand > 0.12 || this.pan.state !== 'held') continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn) continue;
      const hp = h.holdPoint();
      let best = null, bd = PICK_R;
      for (const x of this.gems) if (x.state === 'pan') { const d = this.gemWorld(x.spot).distanceTo(hp); if (d < bd) { bd = d; best = x; } }
      if (!best) continue;
      best.state = 'hand'; best.btn = btn; this.held[h.index] = best;
      h.pulse(0.3, 20); this.game.audio?.play('pick', { pos: hp });
    }
  }
  _release(h, g) {
    this.held[h.index] = null;
    const l = this.kit.toLocal(h.holdPoint());
    const cap = g.size === 'b' ? BIG_CAP : 0.045;   // the big ruby only just fits the vial's neck
    const v = this.vials.find(v => Math.hypot(l.x - v.x, l.z - v.z) < cap && l.y > VIAL.y + VIAL.h - 0.02 && l.y < VIAL.y + VIAL.h + 0.3);
    if (v) {
      g.state = 'vial'; g.m.visible = false;
      const at = this.kit.toWorld([v.x, VIAL.y + VIAL.h + 0.1, v.z]);
      const m = g.m.clone(); m.position.set(v.x + 0.008 * Math.sin(v.n * 2.4), VIAL.y + 0.015 + v.n * 0.014, v.z + 0.008 * Math.cos(v.n * 2.4)); this.root.add(m); this.inVial.push(m); v.n++;
      if (v.k && v.k !== g.size) { this.wrong++; this.game.audio?.play('nope', { pos: at }); this.game.fx?.say?.('Wrong vial!', at); this.log.push({ ev: 'wrongvial', t: this.turnTime }); return; }
      this.got[g.size]++;
      h.pulse(0.5, 40); this.game.audio?.play('ding', { pos: at, strength: g.size === 'b' ? 1 : 0.5 });
      this.log.push({ ev: 'vial', size: g.size, t: this.turnTime });
      if (g.size === 'b') { this.game.fx?.burst?.('confetti', at, this.pal.gold); this.makeAce(at); this.detail = 'The big ruby!'; this.ended = true; this.later(1.3, () => this.clear()); return; }
      this.award(PTS[g.size], g.size === 'm' ? 'ruby!' : 'chip', at);
      this.game.fx?.burst?.('sparkle', at, g.size === 'm' ? this.pal.pink : this.pal.red, 0.5);
      this.detail = `${this.got.s + this.got.m} rubies in the vial`;
    } else {
      const { c } = this.panPose();
      if (this.pan.state === 'held' && l.distanceTo(c) < PAN_R + 0.05) g.state = 'pan';   // back into the pan
      else { g.state = 'lost'; g.m.visible = false; this.lost++; this.game.audio?.play('splash', { pos: h.holdPoint(), strength: 0.3 }); if (g.size === 'b') this.game.fx?.say?.('It bounced off the rim!', h.holdPoint()); }
    }
    if (!this.gems.some(x => x.state === 'pan' || x.state === 'hand') && this.sand <= 0) this.loaded = false;
    if (this.scoop >= SCOOPS.length && !this.loaded) this._end();
  }
  _draw() {
    for (const g of this.gems) {
      if (g.state === 'pan' && this.pan.state === 'held') { g.m.visible = this.sand < 0.45; g.m.position.copy(this.kit.toLocal(this.gemWorld(g.spot))); }
      else if (g.state === 'pan') g.m.visible = false;
      else if (g.state === 'hand') { const h = this.game.input.hands.find(x => this.held[x.index] === g); if (h) g.m.position.copy(this.kit.toLocal(h.holdPoint())); g.m.visible = true; }
    }
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    for (const h of this.game.input.hands) if (this.held[h.index]) { this.held[h.index].state = 'lost'; this.held[h.index] = null; }
    this.game.audio?.play(this.got.s + this.got.m ? 'cheer' : 'buzzer', { pos: this.kit.toWorld([0, 1.2, TR.z]) });
    this.later(1.0, () => this.clear());
  }
  busy() { return false; }
  afterThrow(item) { if (item === this.pan) this.toTray(item); }
  aimTargets() { return []; }
  finish() { this.held = [null, null]; super.finish(); }

  // ------------------------------------------------------------------ a scripted player
  // Holds the pan in one hand: dips it to the sand bed, brings it up to the surface and swirls it in little circles
  // (speed and steadiness by skill; kids swirl too hard now and then), then lifts it over the trough and picks each ruby
  // with the other hand into the vial.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const ps = this.side === -1 ? 'left' : 'right', fs = ps === 'left' ? 'right' : 'left', g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const ph = d.hand(ps), fh = d.hand(fs), lvl = this.rootQ.clone();
    const handFor = c => this.kit.toWorld(c).sub(new V3(0, 0, -PAN_D).add(this.pan.holdOffset).applyQuaternion(lvl));
    await d.grab(ps, this.pan, this.kit.toWorld([0.12, 1.0, STAND - 0.2]));
    await d.move(ps, ph.pos.clone(), 0.2, lvl);
    const mid = (this.L.swirl[0] + this.L.swirl[1]) / 2;
    while (alive() && this.scoop < SCOOPS.length) {
      const C = new V3(TR.x + 0.08, 0, TR.z + 0.02);
      await d.wait(ps, P.think * (0.7 + 0.6 * rnd()));
      await d.move(ps, handFor(C.clone().setY(W + 0.08)), 0.4, lvl);
      await d.move(ps, handFor(C.clone().setY(SAND + 0.03)), 0.35, lvl);
      await d.move(ps, handFor(C.clone().setY(W - 0.03)), 0.35, lvl);
      if (!this.loaded) continue;
      // swirl: circles of 5 cm at a speed by skill, wavering
      let ang = 0, sp = mid * P.speed, chg = 0;
      await d.custom(ps, (h, t, dt) => {
        if (!alive() || this.sand <= 0 || !this.loaded || t > 14) return true;
        if ((chg -= dt) <= 0) { chg = 0.5; sp = Math.max(0.05, mid * (P.speed + P.sd * g())); }
        const r = 0.05; ang += sp / r * dt;
        const c = C.clone().setY(W - 0.03).add(new V3(Math.cos(ang) * r, 0, Math.sin(ang) * r));
        h.pos.copy(handFor(c)); h.quat.copy(lvl); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        return false;
      });
      if (!alive()) break;
      // lift it out, level, over the trough's near edge, and pick
      const lift = new V3(0.02, 0.92, TR.z + 0.2);
      await d.move(ps, handFor(lift), 0.4, lvl);
      for (let k = 0; k < 8 && alive(); k++) {
        const gm = this.gems.filter(x => x.state === 'pan').sort((a, b) => (b.size === 'b') - (a.size === 'b'))[0];
        if (!gm) break;
        await d.wait(fs, P.think * 0.6);
        const at = this.gemWorld(gm.spot).sub(fh.holdOffset.clone().applyQuaternion(fh.quat)).add(new V3(P.drop * g() * 0.5, 0, P.drop * g() * 0.5));
        await d.move(fs, at, Math.max(0.2, at.distanceTo(fh.pos) / P.hand));
        await d.set(fs, 'grip', 1); await d.wait(fs, 0.06);
        if (gm.state !== 'hand') { await d.set(fs, 'grip', 0); continue; }
        const want = rnd() < P.mix ? this.vials[Math.floor(rnd() * this.vials.length)] : (this.vials.find(v => v.k === gm.size) || this.vials[0]);
        const to = this.kit.toWorld([want.x + P.drop * g(), VIAL.y + VIAL.h + 0.06, want.z + P.drop * g()]).sub(fh.holdOffset.clone().applyQuaternion(fh.quat));
        await d.move(fs, to, Math.max(0.2, to.distanceTo(fh.pos) / P.hand));
        await d.set(fs, 'grip', 0); await d.wait(fs, 0.1);
      }
      await d.move(fs, this.kit.toWorld([-0.3, 1.0, STAND]), 0.3);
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

// ORRERY: a brass orrery on a round pedestal in front of you, a sun lamp glowing in the middle and planets riding round
// it on brass arms, each at its own height. A painted sunbeam runs from the sun out to a gold mark on the rim. On the
// console at the front is a row of little cranks, one per planet, each capped in its planet's colour. Take a crank's
// knob (grip or trigger) and wind it round its axle like a real crank: two turns of the crank carry its planet once
// round the sun. Line every planet up on the sunbeam before the eclipse: a dark moon slides across the sun's face on
// the stand behind, and when it covers it the orrery locks. Tap the brass bell at the front to lock in early.
// Real-life trick (any geared dial): wind briskly to get close, then slow right down for the last few degrees and stop
// on the mark; a planet glows when it sits in the beam. Don't chase it back and forth: small, calm corrections.
// Geared layout: like a real orrery's gear train, each crank also turns the next planet out at half speed, so work from
// the inside out (the inner planet first): set an outer planet first and the next crank knocks it off again.
// Points: each planet is worth 72 / n, full on the line and nothing 8 degrees off; plus up to 27 for time left on the
// eclipse clock, scaled by how well you lined up. ACE: every planet right on the beam (Three Worlds within 1.8 degrees, Five Worlds 2.3, Geared 2.2; a planet glows within 4).
// Layouts: Three Worlds (three planets, 26 s), Five Worlds (five planets, 50 s), Geared (four planets on a gear train, 45 s).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { column, lantern, palazzo, cypress, urn, saturn, tint, stone, terracotta, C } from './titandeco.js';

const D = Math.PI / 180;
const STAND = 0.35;
const OY = 0.98, OZ = -0.5, DISC = 0.38;          // the orrery's top plate: height, centre z, radius
const CY = 0.93, CZ = 0.035, CR = 0.042;           // the crank row: axle height, front face z, knob radius
const KZ = CZ + 0.04;                              // where your hand holds a knob (its end, toward you)
const BELL = new V3(0, 0.81, 0.06);
const RATIO = 0.5, LIT = 4, ZERO = 8, PLANET_PTS = 72, TIME_PTS = 27;
const LAYOUTS = [
  { name: 'Three Worlds', T: 26, tol: 1.8, beam: 64, start: [100, -140, 70], r: [0.14, 0.23, 0.32], x: [-0.15, 0, 0.15] },
  { name: 'Five Worlds', T: 50, tol: 2.3, beam: -50, start: [-80, 130, 45, -160, 95], r: [0.1, 0.155, 0.21, 0.265, 0.32], x: [-0.24, -0.12, 0, 0.12, 0.24] },
  { name: 'Geared', T: 45, tol: 2.2, beam: 22, geared: true, start: [70, -110, 150, -40], r: [0.12, 0.18, 0.25, 0.32], x: [-0.21, -0.07, 0.07, 0.21] },
];

const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: crank speed (rad/s), relative winding error, steadiness at the stop (planet deg), how well they see
// the line (deg), when they call it good (deg), corrections they bother with, pause to look (s), hand speed (m/s)
const BOT = { speed: [2.4, 4, 6.5], rel: [0.2, 0.1, 0.05], abs: [6, 2.9, 1.4], see: [5.5, 2.0, 1.5], tol: [10, 3.0, 1.8], tries: [1, 3, 5], react: [0.8, 0.45, 0.28], reach: [0.4, 0.65, 0.95] };

export default class Orrery extends Booth {
  static info = {
    id: 'orrery', name: 'Orrery', icon: 'orrery',
    how: 'Wind the cranks: line every planet up on the sunbeam before the eclipse!', ace: 'Every planet right on the sunbeam',
    tip: 'Take a crank knob and wind it round. Ring the bell when the planets sit on the golden beam.',
    items: 1, shell: { w: 2.4, d: 2.0, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    throwZ: -50,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.n = L.r.length; this.beam = L.beam * D;
    this.cols = [p.red, p.teal, p.yellow, p.blue, p.purple];
    const brass = p.gold, dkBrass = new THREE.Color(p.metal).multiplyScalar(0.8);

    // ---- pedestal, plate, the painted sunbeam and its gold mark, the crank console, the bell
    k.cyl(0.5, 0.52, 0.02, [0, 0.01, OZ + 0.1], p.cloth1, { seg: 32, ground: false });
    k.lathe([[0.2, 0], [0.18, 0.05], [0.08, 0.1], [0.06, 0.5], [0.09, OY - 0.12], [0.16, OY - 0.05], [DISC, OY - 0.02]], [0, 0, OZ], p.wood, { seg: 28, collide: true, mat: 'wood' });
    k.cyl(DISC, DISC, 0.02, [0, OY - 0.01, OZ], p.metal, { seg: 40, collide: true, mat: 'metal' });
    k.torus(DISC, 0.008, [0, OY, OZ], brass, { rot: [Math.PI / 2, 0, 0], seg: 40 });
    for (const r of L.r) k.torus(r, 0.0025, [0, OY + 0.001, OZ], dkBrass, { rot: [Math.PI / 2, 0, 0], seg: 36, ground: false });
    const bx = Math.sin(this.beam), bz = -Math.cos(this.beam);
    k.box(0.014, 0.003, DISC - 0.05, [bx * (DISC + 0.05) / 2, OY + 0.002, OZ + bz * (DISC + 0.05) / 2], p.bulb, { rot: [0, -this.beam, 0], glow: true });
    k.cone(0.03, 0.05, [bx * (DISC + 0.03), OY + 0.012, OZ + bz * (DISC + 0.03)], p.gold, { rot: [Math.PI / 2, 0, -this.beam + Math.PI], seg: 4 });
    this.sunPos = this.kit.toWorld([0, OY + 0.1, OZ]);
    k.cyl(0.012, 0.02, 0.08, [0, OY + 0.04, OZ], brass, { seg: 10 });
    k.sphere(0.045, [0, OY + 0.1, OZ], p.bulb2, { glow: true, seg: 16 });
    k.torus(0.06, 0.004, [0, OY + 0.1, OZ], brass, { rot: [Math.PI / 2, 0, 0.4], seg: 24 });
    // the console: a brass-trimmed wooden box in front of the plate, the cranks on its face
    k.box(0.64, 0.18, 0.1, [0, CY - 0.01, CZ - 0.05], p.wood, { collide: true, mat: 'wood' });
    k.box(0.66, 0.015, 0.11, [0, CY + 0.085, CZ - 0.05], brass, {});
    k.box(0.06, CY - 0.1, 0.06, [0, (CY - 0.1) / 2, CZ - 0.06], p.post, { collide: true, mat: 'wood' });
    L.x.forEach((x, i) => { k.cyl(CR + 0.012, CR + 0.012, 0.006, [x, CY, CZ + 0.002], dkBrass, { rot: [Math.PI / 2, 0, 0], seg: 22 }); k.sphere(0.012, [x, CY + CR + 0.03, CZ], this.cols[i], { seg: 10 }); });
    // the bell push under the console
    k.box(0.04, 0.12, 0.03, [0, BELL.y + 0.07, CZ - 0.02], p.post, {});
    k.lathe([[0.04, 0], [0.038, 0.01], [0.026, 0.03], [0.012, 0.05], [0, 0.055]], [BELL.x, BELL.y - 0.03, BELL.z], brass, { seg: 18 });
    // the eclipse stand behind: the sun's face, and the moon that slides over it
    const EY = 1.55, EZ = OZ - 0.45;
    k.cyl(0.02, 0.03, EY - 0.1, [0, (EY - 0.1) / 2, EZ], p.post, { seg: 8, collide: true, mat: 'wood' });
    k.torus(0.13, 0.012, [0, EY, EZ], brass, { seg: 30 });
    k.cyl(0.115, 0.115, 0.01, [0, EY, EZ - 0.01], p.bulb, { rot: [Math.PI / 2, 0, 0], glow: true, seg: 30 });
    this.moon = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.01, 30).rotateX(Math.PI / 2), this.game.material(p.dark, 'matte'));
    this.moonX0 = -0.26; this.moon.position.set(this.moonX0, EY, EZ + 0.008); this.root.add(this.moon);
    // a low rail behind, a lantern arch over the stand
    for (let i = 0; i <= 8; i++) { const x = -1.1 + i * 0.275; k.box(0.035, 0.45, 0.035, [x, 0.225, STAND - 1.6], p.post, {}); }
    k.box(2.25, 0.04, 0.04, [0, 0.43, STAND - 1.6], p.trim, { collide: true, mat: 'wood' });
    for (const sx of [-1, 1]) k.cyl(0.03, 0.035, 2.05, [sx * 0.85, 1.025, OZ - 0.1], p.post, { seg: 8, collide: true, mat: 'wood' });
    k.torus(0.85, 0.025, [0, 2.05, OZ - 0.1], p.trim, { arc: Math.PI, seg: 22 });
    for (let i = 1; i < 9; i++) { const a = i / 9 * Math.PI; k.sphere(0.035, [Math.cos(a) * 0.85, 2.05 + Math.sin(a) * 0.85 - 0.07, OZ - 0.1], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 8 }); }
    // the clock: a candle bar along the console
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.014, 0.01), this.barMat);
    this.bar.position.set(0, CY - 0.085, CZ + 0.003); this.root.add(this.bar);
    // a faint blade of light along the beam (it shows where the line is at every planet's height)
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.12, DISC - 0.06), new THREE.MeshBasicMaterial({ color: p.bulb2, transparent: true, opacity: 0.16, depthWrite: false }));
    blade.position.set(bx * (DISC + 0.06) / 2, OY + 0.07, OZ + bz * (DISC + 0.06) / 2); blade.rotation.y = -this.beam; this.root.add(blade);

    // ---- the planets: an arm, a post and a ball each, turning about the sun; a halo when it sits in the beam
    this.planets = L.r.map((r, i) => {
      const py = 0.05 + i * 0.028, arm = 0.012 + i * 0.006, pr = 0.02 + (i % 3) * 0.005;
      const parts = [
        { geom: new THREE.CylinderGeometry(0.016, 0.016, 0.008, 14), color: p.metal, pos: [0, arm, 0] },
        { geom: new THREE.BoxGeometry(0.008, 0.005, r), color: p.gold, pos: [0, arm, -r / 2] },
        { geom: new THREE.CylinderGeometry(0.003, 0.003, py - arm, 6), color: p.gold, pos: [0, (py + arm) / 2, -r] },
        { geom: new THREE.SphereGeometry(pr, 16, 10), color: this.cols[i], pos: [0, py, -r] },
      ];
      if (i === 2) parts.push({ geom: new THREE.TorusGeometry(pr * 1.7, 0.003, 4, 20), color: p.cream, pos: [0, py, -r], rot: [Math.PI / 2 - 0.4, 0, 0] });
      const m = new THREE.Mesh(merged(parts), this.game.material(0, 'vertex'));
      m.position.set(0, OY, OZ); this.root.add(m);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(pr + 0.012, 0.003, 4, 20), new THREE.MeshBasicMaterial({ color: p.bulb }));
      halo.position.set(0, py, -r); halo.visible = false; m.add(halo);
      return { m, halo, r, py };
    });
    // ---- the cranks: a disc, an arm and a knob, each turned by your hand
    this.cranks = L.x.map((x, i) => {
      const g = merged([
        { geom: new THREE.CylinderGeometry(CR * 0.55, CR * 0.55, 0.012, 18), color: p.gold, pos: [0, 0, 0.008], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.BoxGeometry(CR, 0.012, 0.008), color: p.gold, pos: [CR / 2, 0, 0.016] },
        { geom: new THREE.CylinderGeometry(0.011, 0.013, 0.045, 12), color: p.wood, pos: [CR, 0, 0.042], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.SphereGeometry(0.012, 10, 8), color: this.cols[i], pos: [0, 0, 0.016] },
        // round six: a gilt collar and a planet-coloured cap on the knob, a toothed rim on the disc
        { geom: new THREE.CylinderGeometry(0.015, 0.015, 0.006, 12), color: p.gold, pos: [CR, 0, 0.022], rot: [Math.PI / 2, 0, 0] },
        { geom: new THREE.SphereGeometry(0.012, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), color: this.cols[i], pos: [CR, 0, 0.064], rot: [Math.PI / 2, 0, 0] },
        ...Array.from({ length: 12 }, (_, j) => ({ geom: new THREE.BoxGeometry(0.006, 0.006, 0.01), color: p.gold, pos: [Math.cos(j * 0.5236) * CR * 0.6, Math.sin(j * 0.5236) * CR * 0.6, 0.008], rot: [0, 0, j * 0.5236] })),
      ]);
      const m = new THREE.Mesh(g, this.game.material(0, 'vertex'));
      m.position.set(x, CY, CZ); this.root.add(m);
      return { x, m, c: 0, click: 0 };
    });
    this.grips = [null, null];
    this.decor();
  }

  // ---- round six: a stargazer's terrace in Saturn Gardens. The pedestal gets gilt bands, claw feet and a ring of zodiac
  // marks; the console gets inlay, corner mounts and a nameplate per crank; the sun on the eclipse stand gets rays; the
  // lantern arch stands on fluted columns with a Saturn medallion; behind the rail an academy front with a star clock,
  // cypresses, urns and a brass telescope on a tripod.
  decor() {
    const k = this.kit, p = this.pal, L = this.L, st = stone(p), dk = C(p.metal).multiplyScalar(0.8);
    // pedestal
    for (const [y, r] of [[0.1, 0.085], [0.5, 0.068], [OY - 0.12, 0.095]]) k.torus(r, 0.008, [0, y, OZ], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, tseg: 4 });
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; k.sphere(0.035, [Math.cos(a) * 0.2, 0.03, OZ + Math.sin(a) * 0.2], p.gold, { seg: 10, scale: [1.2, 0.8, 1.2] }); }
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; k.box(i % 2 ? 0.006 : 0.012, 0.004, 0.022, [Math.sin(a) * (DISC - 0.022), OY + 0.002, OZ - Math.cos(a) * (DISC - 0.022)], i % 2 ? dk : p.cream, { rot: [0, -a, 0], ground: false }); }
    // console dressing
    k.box(0.56, 0.11, 0.004, [0, CY - 0.012, CZ + 0.001], C(p.wood).multiplyScalar(0.75), { ground: false });
    for (const sx of [-1, 1]) { k.box(0.03, 0.18, 0.012, [sx * 0.31, CY - 0.01, CZ + 0.002], p.gold, { ground: false }); k.sphere(0.018, [sx * 0.33, CY + 0.1, CZ - 0.05], p.gold, { seg: 8 }); }
    L.x.forEach((x, i) => { k.box(0.05, 0.016, 0.004, [x, CY - 0.062, CZ + 0.004], p.cream, { ground: false }); k.sphere(0.006, [x, CY - 0.062, CZ + 0.008], this.cols[i], { seg: 6, ground: false }); });
    // rays round the sun on the eclipse stand (behind the moon's path)
    const EY = 1.55, EZ = OZ - 0.45;
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, l = i % 2 ? 0.05 : 0.08; k.box(0.018, l, 0.006, [Math.cos(a) * (0.15 + l / 2), EY + Math.sin(a) * (0.15 + l / 2), EZ - 0.018], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    k.torus(0.03, 0.006, [0, EY - 0.3, EZ], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 10, tseg: 4 });
    // the lantern arch on fluted columns, a Saturn medallion at its crown
    for (const sx of [-1, 1]) column(k, p, sx * 0.85, OZ - 0.1, 0, 2.05, 0.05, sx + 2);
    k.torus(0.93, 0.014, [0, 2.05, OZ - 0.1], p.gold, { arc: Math.PI, seg: 26, tseg: 4, ground: false });
    saturn(k, p, [0, 2.98, OZ - 0.08], 0.11);
    // behind the rail: an academy front with a star clock, cypresses, urns, a telescope
    palazzo(k, p, { w: 2.3, z: -1.85, h: 2.1, arches: 3, windows: 2, seed: 41 });
    k.cyl(0.24, 0.24, 0.03, [0, 1.38, -1.82], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 28, ground: false });
    k.cyl(0.21, 0.21, 0.032, [0, 1.38, -1.81], C(p.blue).multiplyScalar(0.6), { rot: [Math.PI / 2, 0, 0], seg: 28, ground: false });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.sphere(0.012, [Math.cos(a) * 0.17, 1.38 + Math.sin(a) * 0.17, -1.79], i % 3 ? p.bulb2 : p.gold, { seg: 6, glow: i % 3 !== 0 }); }
    k.sphere(0.04, [0, 1.38, -1.79], p.bulb, { seg: 10, glow: true });
    k.box(0.012, 0.15, 0.008, [0.05, 1.43, -1.785], p.gold, { rot: [0, 0, -0.6], ground: false });
    for (const sx of [-1, 1]) { cypress(k, p, sx * 1.0, -1.55, 1.9 + sx * 0.1, sx + 4); urn(k, p, sx * 0.55, 0, -1.45, 0.9, null, sx + 7); }
    // the telescope: a tripod and a brass tube aimed up at Saturn
    const tx = 0.98, tz = -0.95;
    for (let i = 0; i < 3; i++) { const a = i * 2.094; k.cyl(0.01, 0.012, 1.0, [tx + Math.cos(a) * 0.1, 0.48, tz + Math.sin(a) * 0.1], p.wood, { rot: [Math.sin(a) * 0.2, 0, -Math.cos(a) * 0.2], seg: 6 }); }
    k.sphere(0.03, [tx, 0.97, tz], p.gold, { seg: 8 });
    k.cyl(0.03, 0.04, 0.5, [tx - 0.05, 1.08, tz - 0.08], p.gold, { rot: [-0.9, 0, 0.35], seg: 12 });
    k.cyl(0.045, 0.045, 0.04, [tx - 0.12, 1.22, tz - 0.27], dk, { rot: [-0.9, 0, 0.35], seg: 12, ground: false });
    for (const f of [0.3, 0.6]) k.torus(0.038, 0.005, [tx - 0.05 - 0.07 * (f - 0.5) * 2, 1.08 + 0.14 * (f - 0.5) * 2, tz - 0.08 - 0.19 * (f - 0.5) * 2], p.trim, { rot: [-0.9 + Math.PI / 2, 0, 0.35], seg: 12, tseg: 4, ground: false });
  }

  // The one "item" is an invisible grab point on the first crank's knob: taking a crank starts the turn.
  makeItem() {
    const t = this.kit.thing(new THREE.SphereGeometry(0.01, 4, 3), 0xffffff, [0, CY, KZ], { type: 'ball', r: 0.01 }, { mass: 0.05 });
    t.mesh.visible = false;
    return this.item(t, { kind: 'handle', tool: true, radius: 0.04 });
  }
  _buildTray() { return new THREE.Group(); }
  slotPos() { return this.kit.toWorld(this.knob(0)); }
  knob(i, out = new V3()) { const c = this.cranks[i]; return out.set(c.x + CR * Math.cos(c.c), CY + CR * Math.sin(c.c), KZ); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.a = this.L.start.map(s => this.beam + s * D);
    for (const c of this.cranks) { c.c = Math.PI / 2; c.click = 0; }
    this.grips = [null, null]; this.t0 = -1; this.ended = false;
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    this.detail = '';
    this._draw();
  }
  get rt() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }
  err(i) { return Math.abs(wrap(this.a[i] - this.beam)) / D; }

  // ------------------------------------------------------------------ hands: take a knob and wind; tap the bell
  _hands() {
    for (const h of this.game.input.hands) {
      const g = this.grips[h.index];
      if (g) { if (!h.connected || h.up(g.btn) || this.state !== 'play' || this.ended) this.grips[h.index] = null; else this._wind(h, g); continue; }
      if (this.state !== 'play' || this.ended || !h.connected || h.held) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || (btn === 'trigger' && this.game.ui?.wants?.(h))) continue;
      const hp = this.kit.toLocal(h.holdPoint());
      let best = -1, bd = 0.08;
      this.cranks.forEach((c, i) => {
        if (this.grips.some(o => o && o.i === i)) return;
        const d = Math.min(hp.distanceTo(this.knob(i)), hp.distanceTo(new V3(c.x, CY, KZ)) + 0.01);
        if (d < bd) { bd = d; best = i; }
      });
      if (this.t0 >= 0 && hp.distanceTo(BELL) < Math.min(bd, 0.07)) { this._lock('bell'); continue; }
      if (best < 0) continue;
      this.grips[h.index] = { i: best, btn, prev: null };
      h.pulse(0.3, 25);
      this.game.audio?.play('pick', { pos: h.holdPoint() });
      if (this.t0 < 0) { this.t0 = this.turnTime; this.game.audio?.play('whistle', { pos: this.sunPos }); this.game.fx?.say?.('Wind them into line!', this.kit.toWorld([0, 1.45, OZ])); }
    }
  }
  // the crank follows your hand round its axle (the angle of your hand about the axle, in the console's face)
  _wind(h, g) {
    const hp = this.kit.toLocal(h.holdPoint()), c = this.cranks[g.i];
    const dx = hp.x - c.x, dy = hp.y - CY;
    if (Math.hypot(dx, dy) < 0.012) { g.prev = null; return; }
    const ang = Math.atan2(dy, dx);
    if (g.prev == null) { g.prev = ang; return; }
    const dc = wrap(ang - g.prev); g.prev = ang;
    c.c += dc;
    this.a[g.i] -= dc * RATIO;
    if (this.L.geared && g.i + 1 < this.n) this.a[g.i + 1] -= dc * RATIO * 0.5;
    c.click += dc;
    if (Math.abs(c.click) > 14 * D) {   // a gear tooth clicks past
      c.click = 0;
      h.pulse(this.err(g.i) < LIT ? 0.45 : 0.15, 10);
      this.game.audio?.play('tick', { pos: h.holdPoint(), strength: 0.25 });
    }
  }
  _lock(why) {
    if (this.ended) return;
    this.ended = true; this.grips = [null, null];
    const t = this.rt, errs = this.a.map((_, i) => this.err(i));
    const at = this.kit.toWorld([0, OY + 0.35, OZ]);
    this.game.audio?.play('bell', { pos: at });
    for (const h of this.game.input.hands) h.pulse(0.5, 60);
    this.log.push({ ev: 'lock', why, t: +t.toFixed(2), errs: errs.map(e => +e.toFixed(1)) });
    const worst = Math.max(...errs);
    if (worst <= this.L.tol) { this.makeAce(at); this.detail = `A perfect line in ${t.toFixed(1)} s!`; }
    else {
      let pts = 0;
      errs.forEach(e => { pts += PLANET_PTS / this.n * clamp(1 - e / ZERO, 0, 1) ** 1.5; });
      const frac = pts / PLANET_PTS, bonus = TIME_PTS * frac * clamp((this.L.T - t) / (this.L.T * 0.75), 0, 1) ** 2;
      if (pts + bonus > 0.5) this.award(Math.round(pts + bonus), why === 'bell' ? `${t.toFixed(1)} s` : 'eclipse!', at);
      const near = errs.filter(e => e <= this.L.tol).length;
      this.detail = `${near} of ${this.n} on the beam, furthest ${worst.toFixed(0)}°`;
    }
    this.game.fx?.burst?.('sparkle', this.sunPos, this.pal.gold);
    errs.forEach((e, i) => { if (e <= LIT) { const pl = this.planets[i]; this.game.fx?.burst?.('sparkle', pl.m.localToWorld(new V3(0, pl.py, -pl.r)), this.cols[i]); } });
    this.later(1.2, () => this.clear());
  }

  // ------------------------------------------------------------------ per frame: the eclipse clock, drawing
  tick() {
    if (this.state === 'play' && this.t0 >= 0 && !this.ended) {
      const k = this.rt / this.L.T;
      this.bar.scale.x = Math.max(0.001, 1 - k);
      if (k > 0.85) this.barMat.color.set(this.pal.red);
      if (this.rt >= this.L.T) this._lock('eclipse');
    }
    this._draw();
  }
  idleTick() { this._draw(); }
  _draw() {
    if (!this.a) return;
    this.planets.forEach((pl, i) => { pl.m.rotation.y = -this.a[i]; pl.halo.visible = this.err(i) <= LIT; });
    for (const c of this.cranks) c.m.rotation.z = c.c;
    const k = this.t0 < 0 ? 0 : clamp(this.rt / this.L.T, 0, 1);
    this.moon.position.x = this.moonX0 * (1 - k);
  }
  busy() { return false; }
  aimTargets() { return []; }
  finish() { this.grips = [null, null]; super.finish(); }

  // ------------------------------------------------------------------ a scripted player
  // Goes along the cranks from left to right (the inside out on the Geared layout), takes each knob, winds it by the
  // amount it judges the planet needs (a little off, by skill), looks again and makes smaller corrections until it
  // calls the planet good, then lets go. Then it rings the bell.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), S = {};
    for (const key in BOT) S[key] = Math.max(0, bySkill(skill, BOT[key]));
    const day = 0.75 + 0.5 * rnd(); S.speed *= day; S.react /= day; S.reach *= day;
    const side = this.side === -1 ? 'left' : 'right', h = d.hand(side), q = this.rootQ.clone();
    const handAt = local => this.kit.toWorld(local).sub(h.holdOffset.clone().applyQuaternion(q));
    const go = async (local, extra = 0) => { const to = handAt(local); await d.move(side, to, Math.max(0.15, to.distanceTo(h.pos) / S.reach + extra), q); };
    await go([0, CY + 0.12, KZ + 0.08]);
    for (let i = 0; i < this.n && alive(); i++) {
      await go(this.knob(i).toArray());
      await d.set(side, 'grip', 1);
      await d.wait(side, 0.06);
      for (let k = 0; k <= Math.round(S.tries) && alive(); k++) {
        const seen = wrap(this.a[i] - this.beam) + g() * S.see * D * (k ? 1 : 1.5);
        if (k > 0 && Math.abs(seen) < S.tol * D) break;
        let dc = seen / RATIO;   // planet moves -dc * RATIO
        dc = dc * (1 + g() * S.rel) + g() * S.abs * D / RATIO;
        const c = this.cranks[i], hub = new V3(c.x, CY, KZ);
        const p0 = this.kit.toLocal(h.holdPoint()), ph0 = Math.atan2(p0.y - CY, p0.x - c.x);
        const T = Math.abs(dc) / S.speed + 0.15;
        await d.custom(side, (hh, t) => {
          if (!alive()) return true;
          const u = Math.min(1, t / T), e = u * u * (3 - 2 * u), ph = ph0 + dc * e;
          hh.pos.copy(handAt([hub.x + CR * Math.cos(ph), hub.y + CR * Math.sin(ph), KZ]));
          hh.aimPos.copy(hh.pos); hh.aimQuat.copy(hh.quat);
          return u >= 1;
        });
        await d.wait(side, S.react * (0.6 + 0.8 * rnd()));
      }
      await d.set(side, 'grip', 0);
      await d.wait(side, 0.05);
    }
    if (!alive()) return;
    await go([BELL.x, BELL.y + 0.04, BELL.z + 0.03]);
    await go([BELL.x, BELL.y, BELL.z], 0.05);
    await d.set(side, 'grip', 1);
    await d.wait(side, 0.1);
    await d.set(side, 'grip', 0);
  }
}

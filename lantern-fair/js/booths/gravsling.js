// GRAVITY WELL: a round Art Deco table whose top is a gravity well, a funnel that drops steeper and steeper toward a little
// planet in the middle (the shape of a real gravity field: height falls off as 1/r). Crouch at the near edge and roll a
// steel ball onto the rim with your hand. It swings round the planet, orbit after orbit, and spirals in as it slows.
// Pockets sit round the slope; a ball that rolls over one drops in. One that never finds a pocket falls into the planet.
// Real-life trick (the coin funnels at science museums): a ball only orbits if it goes in sideways, along the rim, at
// just the right pace. Too slow and it slides straight down the slope into the planet; too hard and it swings wide,
// clatters on the brass rail and comes back down any old way. Rolled along the rim at the pace of a circle, it circles
// for a long time, and you decide where it comes down by how much more or less than that you give it.
// The well is steep, so it runs at a lively pace even in Mars gravity: the ball gets the real 0.38 g (a lift of 0.62 of
// its weight each physics step) and the polished brass track drags a little (a steady rolling resistance).
// Points per ball: the orbits it makes before it drops (3 a full orbit, up to 3 orbits), plus where it drops: the pockets
// pay 6 to 14 by how hard they are to find, the gold pocket 16, the planet 2; off the table 0. Four balls, the last is gold.
// ACE: the gold ball makes at least one full orbit, then drops into the gold pocket.
// Layouts:
//   0 Single Well: one planet, a ring of pockets round the slope, the gold pocket on the far side.
//   1 Binary Star:  two planets side by side; the ball swings round both in a figure eight. Gold pocket between them.
//   2 Moon Gate:    a small moon rolls slowly round its own orbit on the slope (the same timing for everyone); a ball it
//                   meets gets knocked off its path (one lap every 6 s). Let go just after it passes and the
//                   ball's orbits stay clear of it; let go as it comes round and it bats the ball away.
import { THREE, RAPIER, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { GROUP_HELD, GROUP_STATIC, MATERIALS } from '../core/phys.js';
import * as Deco from './mars-deco.js';
import { Booth, botNoise } from './base.js';

const G = 9.81, LIFT = 0.62;
const Y0 = 0.95, CZ = -0.62;              // the rim's height and the table's centre (booth-local z)
const RT = 0.56, RL = 0.56;              // the well's rim radius (the slope runs right up to the rail)
const R = 0.028, MASS = 0.2;             // the steel ball
const ROLL = 0.11;                        // rolling resistance (m/s^2)
const GAP = 0.25;                         // half width (rad) of the open entry gap in the rail, facing you
const ORBIT = 3, MAX_ORBITS = 3;
// the slot ring round a planet: how far (degrees) a slot is from the gold slot's middle, and what it pays
const BANDS = [[8, 14, 'gold'], [30, 9], [65, 5], [180, 2]];
const SLOT_COL = { 14: 'gold', 9: 'teal', 5: 'cream', 3: 'stone', 2: 'stone' };
const D2R = Math.PI / 180;

// wells: x, z (relative to the table centre), A (depth scale: the height falls by A / r), rb (planet radius), rd (the
// slot ring's radius round it: a ball that rolls inside it drops into the slot it crosses), gold: the gold slot's
// direction (degrees round the planet, 90 = the side facing you, -90 the far side; null: no gold slot, bands from 'low').
const LAYOUTS = [
  { name: 'Single Well', wells: [{ x: 0, z: 0, A: 0.06, rb: 0.1, rd: 0.155, gold: [-135, -45] }] },
  { name: 'Binary Star', wells: [{ x: -0.11, z: 0, A: 0.034, rb: 0.07, rd: 0.105, gold: [-90] }, { x: 0.11, z: 0, A: 0.034, rb: 0.07, rd: 0.105, gold: [-90] }], bands: [[3, 14, 'gold'], [22, 9], [60, 5], [180, 3]] },
  { name: 'Moon Gate', wells: [{ x: 0, z: 0, A: 0.06, rb: 0.1, rd: 0.155, gold: [-135, -45] }], moon: { r: 0.36, R: 0.04, period: 6 } },
];

export default class GravityWell extends Booth {
  static info = {
    id: 'gravsling', name: 'Gravity Well', icon: 'planet',
    how: 'Roll the ball onto the rim, sideways. Orbit the planet, then drop into a pocket.',
    ace: 'The gold ball orbits once, then drops in the gold pocket',
    items: 4, shell: { w: 2.8, d: 2.4, counter: false },
    lines: { junior: 0.35, regular: 0.5, pro: 0.65 },
    throwZ: CZ + RL - 0.02, settleMax: 16, wrap: 1.0,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  get layout() { return LAYOUTS[this.variant] || LAYOUTS[0]; }

  // ---------------------------------------------------------------- the surface
  U(x, z) {
    let u = 0;
    for (const w of this.layout.wells) {
      const r = Math.hypot(x - w.x, z - w.z);
      u += r > w.rb ? w.A / r : w.A * (1.5 / w.rb - 0.5 * r * r / w.rb ** 3);   // flat-bottomed under the planet
    }
    return u;
  }
  // the table surface (booth-local y) at table-relative x, z
  Hr(x, z) { return Math.hypot(x, z) >= RT ? Y0 : Y0 - Math.max(0, this.U(x, z) - this.U0); }
  H(x, z) { return this.Hr(x, z - CZ); }
  normalAt(x, z) { const e = 0.003; return new V3(this.H(x - e, z) - this.H(x + e, z), 2 * e, this.H(x, z - e) - this.H(x, z + e)).normalize(); }
  colorAt(v) {
    const p = this.pal, d = clamp((Y0 - v.y) / 0.45, 0, 1), r = Math.hypot(v.x, v.z - CZ);
    const c = new THREE.Color(p.trim).lerp(new THREE.Color(p.dark), d * 0.8);
    if (r > RT - 0.004) c.set(p.gold);
    else if (Math.abs(Math.sin(r * 26)) < 0.07) c.lerp(new THREE.Color(p.teal), 0.6);   // engraved contour rings
    return c;
  }

  // ---------------------------------------------------------------- building
  build() {
    const k = this.kit, p = this.pal, L = this.layout;
    this.U0 = 0;
    for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; this.U0 = Math.max(this.U0, this.U(Math.cos(a) * RT, Math.sin(a) * RT)); }
    this.clk = 0; this.tok = 0;
    // ---- the well: one smooth trimesh (polar, rings packed tighter where it is steep)
    const NT = 144, NR = 64, verts = [], idx = [];
    const rr = j => j === 0 ? 0 : j <= NR ? 0.02 * (RL / 0.02) ** ((j - 1) / (NR - 1)) : RL;
    for (let j = 0; j <= NR; j++) for (let i = 0; i < NT; i++) {
      const a = i / NT * Math.PI * 2, r = Math.min(RL, rr(j)), x = Math.cos(a) * r, z = Math.sin(a) * r;
      verts.push(new V3(x, this.Hr(x, z), z + CZ));
    }
    for (let j = 0; j < NR; j++) for (let i = 0; i < NT; i++) {
      const a = j * NT + i, b = j * NT + (i + 1) % NT, c = a + NT, d = b + NT;
      if (j === 0) idx.push(a, d, c); else idx.push(a, b, c, b, d, c);
    }
    this.faceUp(verts, idx);
    k.parts.push(this.geometry(verts, idx, v => this.colorAt(v)));
    this.trimesh(verts, idx);
    // ---- planets: glossy spheres with a teal ring, the colliders the ball hits as it falls in
    for (const w of L.wells) {
      const y = this.Hr(w.x, w.z);
      k.sphere(w.rb * 0.95, [w.x, y + w.rb * 0.75, w.z + CZ], p.red, { seg: 20, collide: true, mat: 'stone' });
      k.torus(w.rb * 1.35, 0.006, [w.x, y + w.rb * 0.8, w.z + CZ], p.teal, { rot: [Math.PI / 2 - 0.35, 0, 0.2], seg: 28 });
      // round six: a gold outer ring, darker bands and craters on the planet, a glowing pole cap
      k.torus(w.rb * 1.5, 0.003, [w.x, y + w.rb * 0.8, w.z + CZ], p.gold, { rot: [Math.PI / 2 - 0.35, 0, 0.2], seg: 28, tseg: 4, ground: false });
      for (const [b, sc] of [[0.25, 0.97], [-0.2, 0.98]]) k.cyl(w.rb * 0.95 * Math.cos(Math.asin(b)) * sc + 0.002, w.rb * 0.95 * Math.cos(Math.asin(b)) * sc + 0.002, w.rb * 0.1, [w.x, y + w.rb * 0.75 + b * w.rb * 0.95, w.z + CZ], p.stone, { seg: 20, ground: false });
      for (const [a, e] of [[0.6, 0.3], [2.2, -0.1], [3.9, 0.45], [5.1, 0.05]]) { const n = new V3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)); k.sphere(w.rb * 0.2, [w.x + n.x * w.rb * 0.9, y + w.rb * 0.75 + n.y * w.rb * 0.9, w.z + CZ + n.z * w.rb * 0.9], p.stone, { seg: 6, ground: false, scale: [1, 0.5, 1] }); }
      k.sphere(w.rb * 0.18, [w.x, y + w.rb * 1.68, w.z + CZ], p.bulb2, { glow: true, seg: 8, ground: false });
    }
    // ---- the slot rings: a ring of coloured tiles round each planet, the gold slot glowing, brass dividers between slots
    for (const w of L.wells) for (let i = 0; i < 72; i++) {
      const am = (i + 0.5) * 5 - 180, sl = this.slotAt(w, am), r = w.rd - 0.012, a = am * D2R;
      const x = w.x + Math.cos(a) * r, z = w.z + Math.sin(a) * r, n = this.normalAt(x, z + CZ);
      const q = new Q().setFromUnitVectors(new V3(0, 1, 0), n).multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), -a));
      const at = new V3(x, this.Hr(x, z), z + CZ).addScaledVector(n, 0.002);
      k.box(0.024, 0.003, 2 * Math.PI * r / 72 * 0.9, at, p[SLOT_COL[sl.pts]], { rot: q, glow: sl.gold, ground: false });
      if (this.slotAt(w, am + 5).pts !== sl.pts) {
        const ad = (am + 2.5) * D2R, xd = w.x + Math.cos(ad) * r, zd = w.z + Math.sin(ad) * r, nd = this.normalAt(xd, zd + CZ);
        k.box(0.03, 0.008, 0.004, new V3(xd, this.Hr(xd, zd), zd + CZ).addScaledVector(nd, 0.004), p.gold, { rot: new Q().setFromUnitVectors(new V3(0, 1, 0), nd).multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), -ad)), ground: false });
      }
    }
    // ---- the moon (Moon Gate): a kinematic ball that rolls round its track on the slope
    if (L.moon) {
      const M = L.moon, geo = merged([{ geom: new THREE.SphereGeometry(M.R, 16, 10), color: p.cream }, { geom: new THREE.TorusGeometry(M.R * 0.6, 0.006, 4, 16), color: p.stone, pos: [0, M.R * 0.85, 0], rot: [Math.PI / 2, 0, 0] }]);
      this.moon = k.thing(geo, this.game.material(0, 'vertex'), [M.r, Y0, CZ], [{ type: 'ball', r: M.R }], { kind: 'kinematic', mat: 'stone' });
      for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, x = Math.cos(a) * M.r, z = Math.sin(a) * M.r; if (i % 2) k.sphere(0.004, [x, this.Hr(x, z) + 0.002, z + CZ], p.cream, { seg: 4, ground: false }); }
      this.placeMoon(0, true);
    }
    this._table();
    this.onStep(dt => this.step(dt));
  }

  faceUp(verts, idx) {
    for (let t = 0; t < idx.length; t += 3) {
      const a = verts[idx[t]], b = verts[idx[t + 1]], c = verts[idx[t + 2]];
      if (new V3().crossVectors(b.clone().sub(a), c.clone().sub(a)).y < 0) { const s = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = s; }
    }
  }
  geometry(verts, idx, colorAt) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(verts.length * 3), col = new Float32Array(verts.length * 3);
    verts.forEach((v, i) => { pos.set([v.x, v.y, v.z], i * 3); const c = colorAt(v); col.set([c.r, c.g, c.b], i * 3); });
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g.toNonIndexed();
  }
  trimesh(verts, idx) {
    this.root.updateMatrixWorld(true);
    const flat = new Float32Array(verts.length * 3);
    verts.forEach((v, i) => { const w = v.clone().applyMatrix4(this.root.matrixWorld); flat.set([w.x, w.y, w.z], i * 3); });
    const desc = RAPIER.ColliderDesc.trimesh(flat, new Uint32Array(idx), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES)
      .setFriction(0.8).setRestitution(0).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min)
      .setCollisionGroups(GROUP_STATIC).setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(2);
    const col = this.game.phys.world.createCollider(desc);
    this.game.phys.info.set(col.handle, { mat: MATERIALS.metal, matName: 'metal', owner: this, tag: null, collider: col });
  }

  // the round Art Deco table: a stepped drum with gold chevrons, a brass rail open at the front, a rack, a sunburst
  _table() {
    const k = this.kit, p = this.pal;
    k.cyl(RL + 0.03, RL + 0.03, 0.05, [0, Y0 - 0.03, CZ], p.gold, { seg: 48 });
    k.cyl(RL - 0.02, RL - 0.06, Y0 - 0.12, [0, (Y0 - 0.12) / 2 + 0.06, CZ], p.cloth1, { seg: 40, shade: 0.15 });
    k.cyl(RL + 0.05, RL + 0.08, 0.08, [0, 0.04, CZ], p.trim, { seg: 40 });
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, x = Math.cos(a) * (RL - 0.025), z = Math.sin(a) * (RL - 0.025) + CZ;
      for (const s of [-1, 1]) k.box(0.1, 0.02, 0.01, [x, 0.48 + s * 0.03, z], p.gold, { rot: [0, -a - Math.PI / 2, s * 0.6] });
    }
    // the rail: brass posts and a bar round the back, open over the front so you can roll in
    const n = 40;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2, am = (a0 + a1) / 2;
      if (Math.abs(Math.atan2(Math.sin(am - Math.PI / 2), Math.cos(am - Math.PI / 2))) < GAP) continue;
      const len = 2 * RL * Math.sin(Math.PI / n) + 0.004, x = Math.cos(am) * (RL + 0.015), z = Math.sin(am) * (RL + 0.015) + CZ;
      k.box(0.025, 0.05, len, [x, Y0 + 0.025, z], p.gold, { rot: [0, -am, 0], collide: true, mat: 'metal' });
    }
    // the ball rack on the left, a sunburst sign at the back with the well's name rays
    for (let i = 0; i < this.info.items; i++) { const r = this.rack(i); k.cyl(0.02, 0.02, 0.01, [r.x, r.y - R - 0.005, r.z], p.trim, { seg: 10 }); }
    k.box(0.08, Y0 - 0.1, 0.08, [-RL - 0.2, (Y0 - 0.1) / 2, CZ + 0.25], p.post, {});
    k.box(0.12, 0.02, 0.36, [-RL - 0.2, Y0 - 0.1, CZ + 0.25], p.gold, {});
    k.box(1.1, 0.26, 0.04, [0, Y0 + 0.75, CZ - RL - 0.12], p.trim, {});
    for (let i = 0; i < 11; i++) { const a = (i - 5) * 0.26; k.box(0.022, 0.34, 0.01, [Math.sin(a) * 0.3, Y0 + 0.9 + Math.cos(a) * 0.17, CZ - RL - 0.09], i % 2 ? p.gold : p.teal, { rot: [0, 0, -a] }); }
    k.cyl(0.04, 0.05, Y0 + 0.62, [0, (Y0 + 0.62) / 2, CZ - RL - 0.14], p.post, { seg: 10 });
    this._decor();
  }
  // ---- round six (all visual, no colliders): lamps and a stepped base round the drum, a planetarium gate with a
  // sunburst behind the table, orbit rings and stepped towers over the back wall, the red canyon behind it
  _decor() {
    const k = this.kit, p = this.pal;
    for (let j = 0; j < 2; j++) k.cyl(RL + 0.1 + j * 0.06, RL + 0.12 + j * 0.06, 0.04, [0, 0.1 - j * 0.04, CZ], j ? p.gold : p.trim, { seg: 40 });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.13; k.sphere(0.015, [Math.cos(a) * (RL - 0.01), 0.72, CZ + Math.sin(a) * (RL - 0.01)], i % 3 ? p.bulb : p.accent, { glow: true, seg: 6 }); }
    k.torus(RL - 0.02, 0.006, [0, 0.66, CZ], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 40, tseg: 4 });
    k.torus(RL - 0.03, 0.006, [0, 0.28, CZ], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 40, tseg: 4 });
    Deco.gate(k, p, { hx: 1.2, z: -1.75, h: 2.25, r: 0.5 });
    for (const s of [-1, 1]) Deco.sconce(k, p, [s * 1.2, 1.4, -1.67]);
    // a tilted orbit ring with two little worlds, hung in the gate (well above the table)
    k.torus(0.62, 0.01, [0, 2.0, -1.8], p.metal, { rot: [Math.PI / 2 - 0.25, 0, 0.15], seg: 40, tseg: 4, ground: false });
    k.sphere(0.06, [0.6, 2.05, -1.75], p.red, { seg: 12, ground: false }); k.sphere(0.04, [-0.55, 1.95, -1.9], p.cream, { seg: 10, ground: false });
    for (const [x, z, h, sd] of [[-1.15, -2.7, 2.0, 1], [1.2, -2.75, 1.7, 2], [-0.4, -2.95, 1.5, 3], [0.5, -3.0, 1.3, 4]]) Deco.stepTower(k, p, [x, z], h, 0.32, sd);
    Deco.canyonWall(k, p, { x0: -1.65, x1: 1.65, z: -3.2, h: 2.8, seed: 9 });
  }
  rack(i) { return new V3(-RL - 0.2, Y0 - 0.06, CZ + 0.12 + i * (2 * R + 0.012)); }

  // ---------------------------------------------------------------- physics each step
  moonAt(t) { const M = this.layout.moon, a = -Math.PI / 2 + 2 * Math.PI * t / M.period, x = Math.cos(a) * M.r, z = Math.sin(a) * M.r; return new V3(x, this.Hr(x, z) + M.R, z + CZ); }
  placeMoon(t, tp = false) {
    const w = this.kit.toWorld(this.moonAt(t)), b = this.moon.body;
    if (tp) { b.setTranslation({ x: w.x, y: w.y, z: w.z }, true); this.moon.obj.position.copy(w); } else b.setNextKinematicTranslation({ x: w.x, y: w.y, z: w.z });
  }
  step(dt) {
    this.clk += dt;
    if (this.moon) this.placeMoon(this.clk + dt);
    if (this.state !== 'play' && this.state !== 'wrap') return;
    for (const it of this.items) {
      const b = it.body;
      if (it.sink || b.bodyType() !== 0) continue;
      b.wakeUp();
      b.applyImpulse({ x: 0, y: b.mass() * G * LIFT * dt, z: 0 }, true);
      if (it.state !== 'flying' || !it.counted) continue;
      const l = this.kit.toLocal(it.position), x = l.x, z = l.z - CZ;
      if (l.y - this.Hr(x, z) > R / this.normalAt(l.x, l.z).y + 0.012) continue;   // in the air (or off the table)
      const v = b.linvel(), w = b.angvel(), sp = Math.hypot(v.x, v.y, v.z);
      if (sp > 1e-4) {
        const k = Math.max(0, sp - ROLL * (1 + Math.max(0, this.game.input.time - it.thrownAt - 9)) * dt) / sp;
        b.setLinvel({ x: v.x * k, y: v.y * k, z: v.z * k }, true); b.setAngvel({ x: w.x * k, y: w.y * k, z: w.z * k }, true);
      }
      // the angle it has swept round the table's centre
      const a = Math.atan2(z, x);
      if (it.lastA !== undefined) { let d = a - it.lastA; it.swept += Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); }
      it.lastA = a;
      if (it.cr !== undefined) continue;
      // rolled in through a planet's slot ring: it drops into the slot it crossed
      for (const wl of this.layout.wells) {
        const r = Math.hypot(x - wl.x, z - wl.z);
        if (r < wl.rd) { const ad = Math.atan2(z - wl.z, x - wl.x) / D2R; this.log.push({ ev: "drain", a: Math.round(ad), w: this.layout.wells.indexOf(wl), orb: +(it.swept / 6.283).toFixed(2) }); this.score(it, this.slotAt(wl, ad)); break; }
      }
    }
  }
  // the slot at angle a (degrees) round a well: its points by how far it is from the gold slot
  slotAt(w, a) {
    const d = Math.min(...w.gold.map(g => Math.abs(((a - g) % 360 + 540) % 360 - 180)));
    for (const [lim, pts, gold] of this.layout.bands || BANDS) if (d <= lim) return { pts, gold: !!gold, label: gold ? 'gold slot!' : pts >= 9 ? 'near the gold!' : 'slot ' + pts };
    return { pts: 2, gold: false, label: 'slot 2' };
  }
  orbits(it) { return Math.min(MAX_ORBITS, Math.floor(Math.abs(it.swept || 0) / (2 * Math.PI))); }

  // ---------------------------------------------------------------- items and scoring
  makeItem(i) {
    const gold = i === this.info.items - 1;
    const it = this.ball(R, MASS, gold ? this.pal.gold : this.pal.metal, { mat: 'metal', look: 'metal', linDamp: 0, angDamp: 0, noSkin: true });
    it.gold = gold;
    for (const c of it.body.userData.cols) { c.setRestitution(0.1); c.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min); c.setFriction(0.8); }
    it.settleTime = 0.6;
    return it;
  }
  setup() {
    this.tok++; this.clk = 0; this.parked = 0; this.inPockets = 0; this.totalOrbits = 0;
    if (this.moon) this.placeMoon(0, true);
    for (const it of this.items) { it.cr = undefined; it.sink = null; it.swept = 0; it.lastA = undefined; }
    this.detail = '';
  }
  // the ball leaves the hand already rolling (topspin of a real roll); its orbit count starts fresh
  onThrow(it) {
    const v = it.body.linvel(), up = new V3(0, 1, 0), vel = new V3(v.x, v.y, v.z);
    const w = new V3().crossVectors(up, vel.addScaledVector(up, -vel.dot(up))).multiplyScalar(1 / R);
    it.body.setAngvel({ x: w.x, y: w.y, z: w.z }, true);
    it.swept = 0; it.lastA = undefined; it.cr = undefined;
  }
  score(it, pk) {
    const orb = this.orbits(it), at = it.position.clone(), pos = at.clone().add(new V3(0, 0.22, 0));
    const val = pk ? pk.pts + orb * ORBIT : 0;
    it.cr = val;
    it.body.setBodyType(2, true); it._groups(GROUP_HELD);
    it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); it.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    const l = this.kit.toLocal(at);
    it.sink = { t: 0, from: l, down: pk ? this.normalAt(l.x, l.z).negate() : new V3(0, -1, 0), slot: this.parked++, hole: !!pk };
    this.totalOrbits += orb;
    const ace = pk?.gold && it.gold && orb >= 1;
    if (val > 0) {
      if (pk) this.inPockets++;
      const tag = orb ? ` (${orb} orbit${orb > 1 ? 's' : ''})` : '';
      this.award(val, ace ? 'GOLD ORBIT!' : pk.label + tag, pos);
      this.game.audio?.play(pk?.gold ? 'bell' : pk ? 'ding' : 'thunk', { pos: at, strength: 0.4 + val / 40 });
      this.game.fx?.burst?.(pk?.gold ? 'confetti' : 'sparkle', at, pk?.gold ? this.pal.gold : this.pal.teal);
      for (const h of this.game.input.hands) h.pulse(pk ? 0.5 : 0.25, pk ? 60 : 30);
      if (ace) this.makeAce(pos);
      else if (pk?.gold && it.gold) this.game.fx?.say?.('Gold slot! Orbit once first for the ACE', pos);
      else if (pk?.gold) this.game.fx?.say?.('Now do it with the gold ball', pos);
    } else {
      this.game.audio?.play('nope', { pos: at });
      this.game.fx?.say?.(['Softer: let it circle', 'Roll it sideways, along the rim', 'Off the table!'][it.sink.slot % 3], pos);
    }
    this.detail = `${this.inPockets} in pockets, ${this.totalOrbits} orbit${this.totalOrbits === 1 ? '' : 's'}`;
  }
  sinkStep(it, dt) {
    const sk = it.sink;
    sk.t += dt;
    if (sk.t < 0.25 && sk.hole) {
      const p = this.kit.toWorld(sk.from.clone().addScaledVector(sk.down, sk.t / 0.25 * R * 2.2));
      it.body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
      return;
    }
    const p = this.kit.toWorld(this.rack(sk.slot));
    it.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true); it.obj.position.copy(p);
    it.sink = null;
  }
  tick(dt) { for (const it of this.items) if (it.sink) this.sinkStep(it, dt); }
  // a ball that came to rest without a pocket or the planet (it rolled off the table): nothing
  afterThrow(item) { if (item.cr === undefined) this.score(item, null); }
  busy() { return this.items.some(i => i.sink); }
  aimTargets() { return [this.kit.toWorld([0, this.Hr(0, 0) + R, CZ])]; }

  // ---------------------------------------------------------------- bots
  // A person crouches at the front of the table, puts the ball down on the rim off to one side and rolls it along the
  // rim. A planned pace and line for each layout (tuned with tests/sim.mjs); the pace wobbles more for kids, and a first
  // roll goes in a little hard, corrected on later balls. Practised players on Moon Gate wait for the moon's timing.
  async bot(d, skill, rnd) {
    const tok = this.tok, side = this.side === -1 ? 'left' : 'right', sx = this.side === -1 ? -1 : 1;
    const P = GravityWell.PLAN[this.variant];
    // a first roll goes in a little hard and aimed too much at the planet (everyone's instinct); later balls correct
    let bias = GravityWell.FIRST * (1 - skill), inBias = GravityWell.INWARD * (1 - skill);
    const learn = 0.1 + 0.7 * skill, h = d.hand(side);
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    while (this.state === 'play' && this.left > 0 && tok === this.tok) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      // where on the rim to let go (mirrored for a left hand: it rolls the other way round)
      const ph = (sx > 0 ? P.ph : 180 - P.ph) * D2R, rel = new V3(Math.cos(ph) * P.r, Y0 + R + 0.015, CZ + Math.sin(ph) * P.r);
      const handTo = l => this.kit.toWorld(l).sub(h.holdOffset.clone().applyQuaternion(h.quat));
      await d.grab(side, it, this.kit.toWorld([rel.x, Y0 + 0.22, rel.z + 0.12]));
      await d.move(side, handTo(rel), 0.3);
      if (this.moon && skill > 0.4) {
        // wait for the moon to come round to the safe part of its lap (practised players time it closely)
        let t = 0;
        const per = this.layout.moon.period, ok = 0.55 + (1 - skill) * 1.5;
        while (tok === this.tok && Math.abs(((this.clk - P.moonT) % per + per) % per - per / 2) < per / 2 - ok && t < per) { await d.wait(side, 0.05); t += 0.05; }
      }
      if (tok !== this.tok) return;
      // the tangent along the rim (clockwise for a right hand), turned in toward the planet by inw
      const inw = P.inw + inBias, tan = new V3(Math.sin(ph) * sx, 0, -Math.cos(ph) * sx), nrm = new V3(-Math.cos(ph), 0, -Math.sin(ph));
      const dir = tan.multiplyScalar(Math.cos(inw)).addScaledVector(nrm, Math.sin(inw)); dir.y = -0.05;
      const v = dir.multiplyScalar(P.V * (1 + bias + g() * GravityWell.WOBBLE * (1.3 - skill)));
      const vw = this.kit.toWorld(v).sub(this.kit.toWorld([0, 0, 0]));
      bias *= 1 - learn; inBias *= 1 - learn;
      await d.throwVel(side, botNoise(vw, skill, rnd), { dur: 0.3, late: 0.012 });
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.0, this.line]), 0.2);
      let t = 0;
      while (this.state === 'play' && tok === this.tok && this.items.some(i => i.state === 'flying' && i.cr === undefined) && t < 16) { await d.wait(side, 0.1); t += 0.1; }
    }
  }
}
// the scripted players' roll per layout: where on the rim they let go (ph: degrees round the table, 90 = the front;
// r: its radius), the heading (inw: rad turned in from along the rim toward the planet) and the pace V (m/s), tuned with
// tests/sim.mjs; moonT: when in the moon's cycle to let go
GravityWell.PLAN = [{ ph: 140, r: 0.48, inw: 0.15, V: 0.62 }, { ph: 140, r: 0.48, inw: 0.15, V: 0.65 }, { ph: 140, r: 0.48, inw: 0.15, V: 0.62, moonT: 2.75 }];
GravityWell.WOBBLE = 0.03;
GravityWell.INWARD = 0.6;
GravityWell.FIRST = 0.1;

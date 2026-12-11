// SHUFFLEBOARD: a long, waxed, waist-high table with three scoring zones painted near the far end and a small gold spot.
// Slide four weighted pucks down the table by pushing them along it, low and level, and let them glide.
// Real-life trick: it's all touch. The table is so slick that a gentle push carries a puck the whole way, and the distance
// grows with the square of your speed: push 10% harder and it slides about 20% further. Good players push with the same
// smooth arm every time and change it only a little. A puck that hits another one stops and hands its speed on, so you
// can knock your own puck off the end, or bump a short one up into the 3.
// Pucks that stop before the line in front of the 1 zone are taken off the table (the real rule).
// Points (counted again after every puck, so a knock can win or lose points): 1 zone 10, 2 zone 16, 3 zone 22,
// a HANGER (hanging over the far edge) 26. ACE: a puck that comes to rest on the gold spot.
// Layouts: Classic (a straight table), Bumper Peg (a rubber peg mid-table guards the spot: go round it at an angle),
// Bank Rail (rubber cushions down both sides and a block in front of the gold spot: bank it off a cushion).
import { THREE, RAPIER, V3, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { GROUP_HELD } from '../core/phys.js';
import { THROW } from '../core/throw.js';
import { Booth, botNoise } from './base.js';

const TY = 0.8, TW = 0.5, HW = TW / 2;          // table surface height and width
const ZN = 0.0;                                  // near end of the playing surface (the far edge is per layout)
const GUT = 0.07, RAIL = 0.05;                   // gutter and outer rail widths
const PR = 0.03, PH = 0.024, PMASS = 0.35;       // a puck: radius, height, kg
const DECEL = 0.65;                              // how fast a puck slows on the waxed top (m/s^2): a 2.2 m/s push goes 3.7 m
const FELT = 5;                                  // ...and in a felt gutter or the pit
const E_PUCK = 0.75;                             // puck on puck, puck on rubber (the contact setting)
const E_BANK = 0.79;                             // what a cushion really gives back across the rail (measured in the physics)
const ZONES = [[0.4, 22, 'in the 3'], [0.8, 15, 'in the 2'], [1.2, 8, 'in the 1']];   // [depth from the edge, points, label]
const HANGER = 26;
const SPOT_R = 0.045, ACE_R = SPOT_R;            // the painted gold spot: a puck whose centre rests on it is the ACE

// ze: the far edge; spot and block are measured back from it (+z, toward you)
const LAYOUTS = [
  { name: 'Classic', ze: -4.0, spot: [0, 0.2] },
  { name: 'Bumper Peg', ze: -3.4, spot: [0, 0.2], peg: { x: 0, z: -1.55, r: 0.025 } },
  { name: 'Bank Rail', ze: -4.0, spot: [0, 0.2], cushions: true, block: { x: 0, dz: 1.05, hw: 0.045, hd: 0.03 } },
];

export default class Shuffleboard extends Booth {
  static info = {
    id: 'shuffle', name: 'Shuffleboard', icon: 'puck',
    how: 'Push the puck along the table, low and smooth. Let it glide.', ace: 'A puck at rest on the gold spot',
    items: 4, shell: { lane: true, w: 1.6, d: 4.9, counter: false },
    lines: { junior: 0.3, regular: 0.45, pro: 0.6 },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
    settleMax: 8, wrap: 1.0,
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    const ZE = this.ZE = L.ze, TL = ZN - ZE, FAR_LINE = this.FAR = ZE + 1.2;   // pucks must get past the far line
    this.spot = [L.spot[0], ZE + L.spot[1]];
    if (L.block) this.block = { ...L.block, z: ZE + L.block.dz };
    const mid = (ZN + ZE) / 2, OUT = HW + GUT;
    // ---- the table: legs, a striped apron, the waxed top, felt gutters and wooden side rails
    for (const z of [-0.15, (ZE - 0.15) / 3, (ZE - 0.15) * 2 / 3, ZE + 0.1]) for (const s of [-1, 1]) k.box(0.07, TY - 0.1, 0.07, [s * (OUT - 0.02), (TY - 0.1) / 2, z], p.post, { collide: true, mat: 'wood' });
    for (const s of [-1, 1]) k.box(0.05, 0.05, TL - 0.3, [s * (OUT - 0.02), 0.2, mid], p.post);
    k.box(2 * OUT + 2 * RAIL, 0.14, TL + 0.02, [0, TY - 0.12, mid], p.trim);
    for (const s of [-1, 1]) for (let i = 0; i < 14; i++) {
      const z = ZN - (i + 0.5) * TL / 14;
      k.box(0.012, 0.1, TL / 14 * 0.98, [s * (OUT + RAIL + 0.006), TY - 0.12, z], i % 2 ? p.cloth1 : p.cloth2, { ground: false });
    }
    k.box(2 * OUT + 2 * RAIL, 0.1, 0.012, [0, TY - 0.12, ZN + 0.016], p.cloth1);
    // the playing surface: one smooth collider (so a puck never catches on a joint), painted planks on top
    const top = k.colBox(TW, 0.06, TL, [0, TY - 0.03, mid], null, 'wood');
    top.setRestitution(0); top.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min);
    for (let i = 0; i < 5; i++) k.box(TW / 5 * 0.995, 0.06, TL, [-HW + TW / 5 * (i + 0.5), TY - 0.03, mid], i % 2 ? p.cream : p.wood, { shade: 0.05 });
    // gutters (felt) and the outer rails
    for (const s of [-1, 1]) {
      k.box(GUT, 0.02, TL + 0.3, [s * (HW + GUT / 2), TY - 0.07, mid - 0.15], p.dark, { collide: true, mat: 'felt' });
      k.box(RAIL, 0.11, TL + 0.36, [s * (OUT + RAIL / 2), TY - 0.025, mid - 0.15], p.wood, { collide: true, mat: 'wood' });
      k.box(RAIL + 0.006, 0.012, TL + 0.36, [s * (OUT + RAIL / 2), TY + 0.036, mid - 0.15], p.gold);
      // bulbs along the rails
      for (let i = 0; i < Math.floor(TL / 0.5); i++) k.sphere(0.016, [s * (OUT + RAIL / 2), TY + 0.055, ZN - 0.3 - i * 0.5], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    }
    // ---- the far end: a padded pit catches pucks that slide off
    const pz0 = ZE - 0.02, pz1 = ZE - 0.34;
    k.box(2 * OUT, 0.03, pz0 - pz1, [0, TY - 0.135, (pz0 + pz1) / 2], p.dark, { collide: true, mat: 'felt' });
    k.box(2 * OUT + 2 * RAIL, 0.16, 0.05, [0, TY - 0.07, pz1 - 0.025], p.cloth1, { collide: true, mat: 'cloth' });
    k.box(2 * OUT + 2 * RAIL, 0.02, 0.06, [0, TY + 0.02, pz1 - 0.025], p.gold);
    // ---- paint: zones, lines, numbers as pips, the gold spot
    const zc = [p.teal, p.blue, p.red];
    ZONES.forEach(([depth, , ], i) => {
      const z1 = ZE + depth, z0 = i ? ZE + ZONES[i - 1][0] : ZE;
      k.box(TW, 0.002, z1 - z0 - 0.012, [0, TY + 0.001, (z0 + z1) / 2], zc[2 - i], { shade: 0 });
      k.box(TW, 0.002, 0.012, [0, TY + 0.0012, z1], p.white, { shade: 0 });
      // pips: 3, 2, 1 little white dots near the left edge
      const n = 3 - i;
      for (let j = 0; j < n; j++) k.cyl(0.011, 0.011, 0.002, [-HW + 0.045 + j * 0.03, TY + 0.0016, (z0 + z1) / 2 + 0.07], p.white, { seg: 10 });
    });
    k.box(TW, 0.002, 0.012, [0, TY + 0.0012, ZE + 0.006], p.gold);
    for (let i = 0; i < 9; i++) k.box(TW / 9 * 0.6, 0.002, 0.014, [-HW + TW / 9 * (i + 0.5), TY + 0.0012, FAR_LINE - 0.03], p.dark);
    const [sx, sz] = this.spot;
    k.cyl(SPOT_R + 0.01, SPOT_R + 0.01, 0.002, [sx, TY + 0.0018, sz], p.dark, { seg: 24 });
    k.cyl(SPOT_R, SPOT_R, 0.002, [sx, TY + 0.002, sz], p.gold, { seg: 24 });
    k.cyl(0.008, 0.008, 0.002, [sx, TY + 0.0022, sz], p.white, { seg: 8 });
    // a near-end launch strip and little arrows pointing down the table
    k.box(TW, 0.002, 0.3, [0, TY + 0.001, ZN - 0.15], p.wood);
    for (let i = -2; i <= 2; i++) k.cone(0.02, 0.04, [i * 0.09, TY + 0.0015, ZN - 0.75], p.dark, { rot: [-Math.PI / 2, 0, 0], seg: 3, scale: [1, 1, 0.05] });
    // ---- layout pieces
    if (L.peg) {
      const g = L.peg;
      k.cyl(g.r, g.r, 0.07, [g.x, TY + 0.035, g.z], p.red, { collide: true, mat: 'rubber', seg: 16 });
      k.cyl(g.r * 1.05, g.r * 1.05, 0.012, [g.x, TY + 0.072, g.z], p.gold, { seg: 16 });
      k.sphere(0.012, [g.x, TY + 0.085, g.z], p.bulb, { glow: true, seg: 8 });
    }
    if (L.cushions) {
      for (const s of [-1, 1]) {
        k.box(0.03, 0.04, TL - 0.1, [s * (HW + 0.015), TY + 0.02, mid - 0.05], p.red, { collide: true, mat: 'rubber' });
        k.box(0.034, 0.008, TL - 0.1, [s * (HW + 0.015), TY + 0.044, mid - 0.05], p.gold);
      }
    }
    if (L.block) {
      const b = this.block, w = 2 * (b.hw - b.hd);
      k.box(w, 0.05, 2 * b.hd, [b.x, TY + 0.025, b.z], p.wood, { collide: true, mat: 'rubber' });
      for (const s of [-1, 1]) k.cyl(b.hd, b.hd, 0.05, [b.x + s * w / 2, TY + 0.025, b.z], p.red, { collide: true, mat: 'rubber', seg: 14 });
      k.box(w + 0.01, 0.01, 2 * b.hd + 0.004, [b.x, TY + 0.054, b.z], p.gold);
      for (const s of [-1, 1]) k.sphere(0.012, [b.x + s * w / 2, TY + 0.066, b.z], p.bulb, { glow: true, seg: 8 });
    }
    // rubber bits bounce pucks like the real cushions (the same bounce as puck on puck)
    this._fixRubber();
    // ---- scenery: two lantern posts at the far end
    for (const s of [-1, 1]) {
      k.cyl(0.03, 0.035, 1.6, [s * (OUT + 0.25), 0.8, ZE - 0.2], p.post, { seg: 8 });
      k.box(0.12, 0.16, 0.12, [s * (OUT + 0.25), 1.68, ZE - 0.2], p.trim);
      k.sphere(0.05, [s * (OUT + 0.25), 1.68, ZE - 0.2], p.bulb, { glow: true, seg: 10 });
      k.cone(0.1, 0.1, [s * (OUT + 0.25), 1.81, ZE - 0.2], p.cloth1, { seg: 4 });
    }
    // a garland of little flags over the far end
    k.cyl(0.004, 0.004, 2 * (OUT + 0.25), [0, 1.62, ZE - 0.2], p.cream, { rot: [0, 0, Math.PI / 2], seg: 4 });
    for (let i = -4; i <= 4; i++) k.cone(0.035, 0.08, [i * 0.09, 1.57, ZE - 0.2], [p.red, p.yellow, p.blue, p.green][(i + 4) % 4], { rot: [Math.PI, 0, 0], seg: 3 });
    this.buildClub(OUT, mid, TL);

    this.onStep(dt => this.glide(dt));
  }
  // ---- round six (looks only, no colliders): a beach-club veranda past the far end (a striped cabana, deck chairs,
  // a palm, a lifebuoy, the sea), a bulb arch over the table with the zone colours on its plaque, brass on the table, a brass-ringed puck
  buildClub(OUT, mid, TL) {
    const k = this.kit, p = this.pal, ZE = this.ZE, C = c => new THREE.Color(c), tint = (c, i) => C(c).multiplyScalar(0.9 + (Math.abs(Math.round(i * 37)) % 10) / 70);
    const dz0 = ZE - 0.62, dz1 = ZE - 2.3, dy = 0.28;
    // the veranda deck, white balustrade along its front
    for (let i = 0; i < 12; i++) k.box(2.8 / 12 * 0.96, dy, dz0 - dz1, [-1.4 + 2.8 / 12 * (i + 0.5), dy / 2, (dz0 + dz1) / 2], tint(p.deck, i), { shade: 0.1 });
    for (let i = 0; i <= 22; i++) { const x = -1.36 + i * 2.72 / 22; if (Math.abs(x) < 0.4) continue; k.lathe([[0.016, 0], [0.024, 0.06], [0.012, 0.14], [0.022, 0.24], [0.014, 0.3]], [x, dy, dz0 - 0.04], p.white, { seg: 8 }); }
    for (const s of [-1, 1]) { k.box(0.96, 0.04, 0.07, [s * 0.88, dy + 0.32, dz0 - 0.04], p.white); k.box(0.08, 0.42, 0.08, [s * 0.42, dy + 0.21, dz0 - 0.04], p.trim); k.sphere(0.045, [s * 0.42, dy + 0.46, dz0 - 0.04], p.gold, { seg: 8 }); }
    for (let i = 0; i < 3; i++) k.box(0.8 - i * 0.04, 0.05, 0.22, [0, dy - 0.05 - i * 0.07, dz0 + 0.1 + i * 0.2], tint(p.wood, i), {});   // steps
    // the cabana: four posts, a peaked striped roof with a scalloped valance, a canvas back
    const cx = 0, cz = dz0 - 1.0, cw = 1.5, cd = 0.9, ch = 1.6;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.cyl(0.03, 0.035, ch, [cx + sx * cw / 2, dy + ch / 2, cz + sz * cd / 2], p.white, { seg: 8 }); k.sphere(0.04, [cx + sx * cw / 2, dy + ch + 0.36, cz + sz * cd / 2], p.gold, { seg: 8 }); }
    for (let i = 0; i < 10; i++) for (const sz of [-1, 1]) {
      const x = cx - cw / 2 + cw / 10 * (i + 0.5);
      k.box(cw / 10 * 1.004, 0.02, cd * 0.6, [x, dy + ch + 0.17, cz + sz * cd * 0.26], i % 2 ? p.cloth1 : p.cloth2, { rot: [sz * 0.62, 0, 0], ground: false });
      k.cyl(cw / 20, cw / 20, 0.015, [x, dy + ch - 0.02, cz + sz * (cd / 2 + 0.03)], i % 2 ? p.cloth1 : p.cloth2, { rot: [Math.PI / 2, 0, 0], seg: 10, ground: false });
    }
    k.stripes(cw, ch - 0.1, 0.015, 10, [cx, dy + (ch - 0.1) / 2 + 0.05, cz - cd / 2], [p.cloth2, p.cloth1]);
    k.box(cw + 0.06, 0.05, 0.05, [cx, dy + ch, cz + cd / 2], p.trim);
    k.cone(0.03, 0.22, [cx, dy + ch + 0.5, cz], p.trim, { seg: 6 });
    k.cone(0.07, 0.1, [cx + 0.04, dy + ch + 0.56, cz], p.red, { rot: [0, 0, -Math.PI / 2], seg: 3, scale: [1, 1, 0.15] });   // pennant
    k.sphere(0.06, [cx, dy + ch - 0.18, cz], p.bulb, { glow: true, seg: 10 });
    // two deck chairs with striped canvas, a little table with a lemonade jug
    for (const s of [-1, 1]) {
      const x = cx + s * 0.42, z = cz + 0.05, r = -s * 0.25;
      for (const e of [-1, 1]) { k.box(0.03, 0.03, 0.62, [x + e * 0.2, dy + 0.18, z], p.wood, { rot: [0.5, r, 0] }); k.box(0.03, 0.03, 0.5, [x + e * 0.2, dy + 0.14, z + 0.05], p.wood, { rot: [-0.6, r, 0] }); }
      for (let i = 0; i < 4; i++) k.box(0.1, 0.012, 0.56, [x - 0.15 + i * 0.1, dy + 0.22, z], i % 2 ? p.blue : p.cloth2, { rot: [0.5, r, 0], ground: false });
    }
    k.cyl(0.16, 0.16, 0.025, [cx, dy + 0.4, cz + 0.08], p.white, { seg: 16 });
    k.cyl(0.02, 0.03, 0.4, [cx, dy + 0.2, cz + 0.08], p.trim, { seg: 8 });
    k.lathe([[0.04, 0], [0.05, 0.06], [0.035, 0.13], [0.04, 0.15]], [cx, dy + 0.41, cz + 0.08], p.yellow, { seg: 12 });
    // a palm leaning over the veranda (curved trunk of rings, drooping fronds, coconuts)
    const px = 1.15, pz = dz0 - 0.5;
    let tx = px, ty = dy, lean = -0.05;
    for (let i = 0; i < 11; i++) { k.cyl(0.07 - i * 0.003, 0.08 - i * 0.003, 0.24, [tx, ty + 0.12, pz], tint(p.wood, i + 1), { rot: [0, 0, lean], seg: 7 }); tx -= Math.sin(lean) * 0.22; ty += Math.cos(lean) * 0.22; lean += 0.025; }
    for (let i = 0; i < 9; i++) { const a = i * Math.PI * 2 / 9; k.box(0.13, 0.012, 0.75, [tx + Math.sin(a) * 0.32, ty - 0.06, pz + Math.cos(a) * 0.32], tint(p.green, i), { rot: [0.45, a, 0], ground: false }); }
    for (let i = 0; i < 3; i++) k.sphere(0.05, [tx + Math.cos(i * 2.1) * 0.07, ty - 0.08, pz + Math.sin(i * 2.1) * 0.07], C(p.wood).multiplyScalar(0.6), { seg: 8 });
    // a lifebuoy on the balustrade post
    for (let i = 0; i < 8; i++) k.torus(0.15, 0.04, [-0.42, dy + 0.75, dz0 - 0.08], i % 2 ? p.white : p.red, { arc: Math.PI / 4, rot: [0, 0, i * Math.PI / 4], seg: 6, tseg: 8 });
    k.cyl(0.02, 0.02, 0.3, [-0.42, dy + 0.48, dz0 - 0.04], p.post, { seg: 6 });
    // beyond: the sea, small whitecaps, a far sailboat
    k.box(2.9, 0.02, 2.4, [0, 0.03, dz1 - 1.2], p.blue, { ground: false, shade: 0 });
    for (let i = 0; i < 5; i++) k.box(0.3 + (i % 3) * 0.1, 0.012, 0.03, [-1.15 + i * 0.58, 0.05, dz1 - 0.5 - (i % 3) * 0.6], p.white, { ground: false });
    k.box(0.4, 0.06, 0.12, [-0.9, 0.07, dz1 - 2.0], p.white); k.cone(0.16, 0.5, [-0.9, 0.35, dz1 - 2.0], p.cloth2, { seg: 3, scale: [1, 1, 0.1] });
    // ---- a bulb arch over the table: posts outside the rails, an arc of bulbs, a plaque with the zone colours
    const az = -1.6, ax = OUT + 0.3, ay = 2.15;
    for (const s of [-1, 1]) {
      k.cyl(0.035, 0.045, ay, [s * ax, ay / 2, az], p.post, { seg: 8 });
      for (const y of [0.3, 1.0, 1.7]) k.cyl(0.05, 0.05, 0.03, [s * ax, y, az], p.gold, { seg: 8 });
      k.sphere(0.05, [s * ax, ay + 0.04, az], p.cloth1, { seg: 10 });
    }
    k.torus(ax, 0.03, [0, ay, az], p.trim, { arc: Math.PI, seg: 24, tseg: 6 });
    for (let i = 0; i <= 12; i++) { const a = Math.PI * i / 12; k.sphere(0.02, [Math.cos(a) * ax, ay + Math.sin(a) * ax, az + 0.03], i % 3 ? p.bulb : p.bulb2, { glow: true, seg: 6 }); }
    k.box(0.62, 0.2, 0.04, [0, ay + ax * 0.55, az], p.white);
    k.box(0.66, 0.03, 0.05, [0, ay + ax * 0.55 - 0.11, az], p.gold);
    k.box(0.66, 0.03, 0.05, [0, ay + ax * 0.55 + 0.11, az], p.gold);
    [p.red, p.blue, p.teal].forEach((c, i) => { k.cyl(0.06, 0.06, 0.02, [(i - 1) * 0.18, ay + ax * 0.55, az + 0.025], c, { rot: [Math.PI / 2, 0, 0], seg: 16, ground: false }); for (let j = 0; j < 3 - i; j++) k.sphere(0.01, [(i - 1) * 0.18 + (j - (2 - i) / 2) * 0.025, ay + ax * 0.55, az + 0.04], p.white, { seg: 4, ground: false }); });
    // ---- brass on the table: corner caps and nail heads along the apron
    for (const z of [ZN, ZE]) for (const s of [-1, 1]) k.box(RAIL + 0.012, 0.02, 0.06, [s * (OUT + RAIL / 2), TY + 0.04, z], p.gold);
    for (const s of [-1, 1]) for (let i = 0; i < 18; i++) k.sphere(0.006, [s * (OUT + RAIL + 0.013), TY - 0.065, ZN - (i + 0.5) * TL / 18], p.gold, { seg: 4, ground: false });
  }
  _fixRubber() {
    // every collider this booth made with mat 'rubber' gets the puck's bounce
    for (const [, inf] of this.game.phys.info) {
      if (inf.owner !== this || inf.matName !== 'rubber' || !inf.collider || inf.collider.parent?.()) continue;
      inf.collider.setRestitution(0.85); inf.collider.setFriction(0);
    }
  }

  makeItem(i) {
    const p = this.pal, cap = [p.red, p.blue, p.yellow, p.green][i % 4];
    const geo = merged([
      { geom: new THREE.CylinderGeometry(PR, PR, PH * 0.8, 22), color: p.metal, pos: [0, -PH * 0.1, 0] },
      { geom: new THREE.CylinderGeometry(PR * 0.94, PR, PH * 0.2, 22), color: cap, pos: [0, PH * 0.4, 0] },
      { geom: new THREE.CylinderGeometry(PR * 0.45, PR * 0.45, 0.002, 14), color: p.white, pos: [0, PH / 2 + 0.001, 0] },
      { geom: new THREE.TorusGeometry(PR * 0.62, 0.0018, 4, 20), color: p.gold, pos: [0, PH / 2 + 0.001, 0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(PR * 0.2, PR * 0.2, 0.002, 10), color: cap, pos: [0, PH / 2 + 0.0018, 0] },
      { geom: new THREE.TorusGeometry(PR * 0.98, 0.0025, 4, 22), color: p.dark, pos: [0, PH * 0.3, 0], rot: [Math.PI / 2, 0, 0] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], { type: 'cyl', r: PR, hh: PH / 2 }, { mat: 'metal', mass: PMASS, ccd: true, linDamp: 0, angDamp: 1.5 });
    // a waxed puck: no friction on the table (we slow it ourselves, see glide()), lively off other pucks, dead on the wood
    for (const c of t.body.userData.cols) {
      c.setFriction(0); c.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
      c.setRestitution(E_PUCK); c.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Min);
    }
    const it = this.item(t, { kind: 'puck', radius: PR, holdOffset: new V3(0, -0.035, -0.05), holdRot: [0, 0, 0], dropSpeed: 0.6 });
    it.parked = false;
    return it;
  }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }

  setup() {
    for (const it of this.items) it.parked = false;
    this.pts = 0; this.marks = []; this.detail = '';
  }

  // ------------------------------------------------------------------ the waxed table (120 Hz)
  // The puck's contacts have no friction at all; here it slows at a steady rate wherever it slides (the bead wax on the
  // table, felt in the gutters and the pit), and it stays flat on the table.
  glide(dt) {
    const ZE = this.ZE;
    for (const it of this.items) {
      if (it.parked || (it.state !== 'flying' && it.state !== 'done')) continue;
      const b = it.body;
      if (b.bodyType() !== 0 || b.isSleeping()) continue;
      const v = b.linvel();
      if (Math.abs(v.y) > 0.3) continue;                 // in the air: falling off an edge or tossed
      const l = this.kit.toLocal(it.position);
      const onTop = l.y > TY + PH / 2 - 0.006 && l.y < TY + PH / 2 + 0.01 && Math.abs(l.x) < HW - PR * 0.4 && l.z > ZE + PR * 0.4 && l.z < ZN;
      const a = onTop ? DECEL : l.y < TY - 0.01 ? FELT : DECEL * 2;
      const s = Math.hypot(v.x, v.z);
      if (s > 1e-5) {
        const k = Math.max(0, s - a * dt) / s;
        b.setLinvel({ x: v.x * k, y: onTop ? Math.min(v.y, 0) : v.y, z: v.z * k }, true);
      }
      if (onTop) { const w = b.angvel(); b.setAngvel({ x: 0, y: w.y * (1 - 2 * dt), z: 0 }, true); }
    }
  }

  // Released over the table: set it down flat on the top (a real puck is slid, never thrown), keep the push level.
  onThrow(it) {
    const ZE = this.ZE;
    const l = this.kit.toLocal(it.position);
    if (Math.abs(l.x) > HW || l.z < ZE + 0.3 || l.z > ZN + 0.2 || l.y > TY + 0.25 || l.y < TY - 0.12) return;
    l.x = clamp(l.x, -HW + PR, HW - PR); l.z = Math.min(l.z, ZN - PR - 0.002); l.y = TY + PH / 2 + 0.0005;
    const w = this.kit.toWorld(l), q = this.kit.quatWorld([0, 0, 0]);
    const v = it.body.linvel(), vh = new V3(v.x, 0, v.z);
    this._assist(l, vh);
    it.body.setTranslation({ x: w.x, y: w.y, z: w.z }, true);
    it.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    it.body.setLinvel({ x: vh.x, y: 0, z: vh.z }, true);
    const av = it.body.angvel();
    it.body.setAngvel({ x: 0, y: clamp(av.y, -12, 12), z: 0 }, true);
    it.obj.position.copy(w); it.obj.quaternion.copy(q);
  }
  // The aim helper for a slid puck: mostly fixes the strength of the push (what people misjudge), nudges the line a little.
  _assist(l, vh) {
    const lvl = this.player?.settings?.assist || 'off';
    const [share, reach, maxDs] = THROW.ASSIST[lvl] || THROW.ASSIST.off;
    const s = vh.length();
    if (!share || s < 0.5) return;
    const [tx, tz] = this.spot;
    const dir = this.kit.toLocal(this.kit.toWorld([0, 0, 0]).add(vh)).normalize();
    const to = new V3(tx - l.x, 0, tz - l.z), along = to.dot(dir);
    if (along < 0.5) return;
    const off = to.clone().addScaledVector(dir, -along).length();
    if (off > reach * 0.4) return;
    const kk = share * (1 - off / (reach * 0.4));
    const ideal = Math.sqrt(2 * DECEL * along);
    const ns = clamp(s + (ideal - s) * kk, s * (1 - maxDs), s * (1 + maxDs));
    const a0 = Math.atan2(dir.x, -dir.z), a1 = Math.atan2(to.x, -to.z), a = a0 + (a1 - a0) * kk * THROW.LATERAL;
    const nl = new V3(Math.sin(a), 0, -Math.cos(a)).multiplyScalar(ns);
    const nw = this.kit.toWorld(nl).sub(this.kit.toWorld([0, 0, 0]));
    vh.set(nw.x, 0, nw.z);
  }

  busy() { return this.items.some(it => !it.parked && (it.state === 'done' || it.state === 'flying') && it.body.bodyType() === 0 && !it.body.isSleeping() && it.speed() > 0.03); }

  // ------------------------------------------------------------------ scoring
  value(it) {
    const l = this.kit.toLocal(it.position);
    if (l.y < TY + PH / 2 - 0.012 || Math.abs(l.x) > HW) return null;   // off the table
    const e = l.z - this.ZE;
    if (e < 0) return null;
    if (e < PR) return [HANGER, 'HANGER!'];
    for (const [depth, pts, label] of ZONES) if (e < depth) return [pts, label];
    return [0, ''];
  }
  onSpot(it) {
    const l = this.kit.toLocal(it.position);
    return l.y > TY && Math.hypot(l.x - this.spot[0], l.z - this.spot[1]) < ACE_R;
  }
  park(it, i) {
    // a dead puck is lifted off and set in the pit, out of play
    it.parked = true;
    it.body.setBodyType(1, true);
    it._groups(GROUP_HELD);
    const w = this.kit.toWorld([-HW + 0.06 + (i % 4) * 0.075, TY - 0.12 + PH / 2, this.ZE - 0.12]);
    it.body.setTranslation({ x: w.x, y: w.y, z: w.z }, true);
    it.obj.position.copy(w);
  }

  afterThrow(item, n) {
    const l = this.kit.toLocal(item.position);
    let note = '';
    if (!item.parked && l.y > TY && Math.abs(l.x) < HW && l.z > this.FAR) {
      this.park(item, item.index);
      note = 'short';
      this.game.fx?.say?.('Short! That one comes off.', this.kit.toWorld([0, TY + 0.4, this.FAR + 0.6]));
    }
    // count every puck on the table again (a knock can move them)
    const live = this.items.filter(i => i.counted && i.state === 'done' && !i.parked);
    let total = 0;
    for (const p of live) { const v = this.value(p); if (v) total += v[0]; }
    const gain = total - this.pts;
    const mine = item.parked ? null : this.value(item);
    const at = this.kit.toWorld([0, TY + 0.45, this.ZE + 0.6]);
    if (gain > 0) this.award(gain, mine && mine[0] ? mine[1] : 'knocked up!', at);
    else if (gain < 0) { this.points += gain; this.game.fx?.say?.('Knocked off!', at); }
    else if (!note) this.game.fx?.say?.(['Off the end!', 'Nearly!', 'So close!'][n % 3], at);
    this.pts = total;
    this.marks.push(note || (mine ? (mine[0] ? mine[1].replace('in the ', '') : 'short') : 'off'));
    this.detail = this.marks.join(', ');
    if (live.some(p => this.onSpot(p))) {
      const s = this.kit.toWorld([this.spot[0], TY + 0.3, this.spot[1]]);
      this.makeAce(s);
      this.game.fx?.burst?.('confetti', s, this.pal.gold);
      this.detail = 'On the gold spot!';
      this.clear();
    }
  }

  aimTargets() { return [this.kit.toWorld([this.spot[0], TY + PH / 2, this.spot[1]])]; }

  // ------------------------------------------------------------------ a scripted player
  // Plans its push like a person who has watched a few: the line (straight, round the peg, or off a cushion) and the
  // strength for the distance, then reaches to the near end of the table and slides the puck from a short back-swing.
  async bot(d, skill, rnd) {
    const sx = this.side || 1, side = sx === -1 ? 'left' : 'right';
    const q = this.kit.quatWorld([0, 0, 0]);
    while (this.state === 'play' && this.left > 0) {
      const it = this.items.find(i => i.state === 'rest');
      if (!it) break;
      await d.grab(side, it, this.kit.toWorld([0.15 * sx, 1.1, this.line - 0.1]));
      const P = this.botPlan(skill, rnd);
      const z0 = Math.min(-0.06, this.line - 0.55);
      const off = it.holdOffset.clone().applyQuaternion(q);
      const rel = this.kit.toWorld([P.x0, TY + PH / 2 + 0.002, z0]).sub(off);
      const dirW = this.kit.toWorld([P.hx, 0, P.hz]).sub(this.kit.toWorld([0, 0, 0])).normalize();
      const v = dirW.clone().multiplyScalar(P.speed * Shuffleboard.HAND);
      const DUR = 0.34, vn = botNoise(v, skill, rnd);
      const wind = rel.clone().addScaledVector(vn, -DUR / 2);
      await d.move(side, wind.clone().add(new V3(0, 0.12, 0)), 0.35, q);
      await d.move(side, wind, 0.2, q);
      await pushFrom(d, side, vn, DUR);
      await d.move(side, this.kit.toWorld([0.25 * sx, 1.05, this.line]), 0.25);
      let t = 0;
      while (this.state === 'play' && t < 12 && (this.items.some(i => i.state === 'flying') || this.pending.length || this.busy())) { await d.wait(side, 0.1); t += 0.1; }
    }
  }

  // What this player tries: kids slide for the middle of the 3; better players go for the gold spot (round the peg, or
  // banked off a cushion), and pick a clear lane past their own pucks.
  botPlan(skill, rnd) {
    const L = this.L, z0 = Math.min(-0.06, this.line - 0.55);
    const pucks = this.items.filter(i => i.counted && i.state === 'done' && !i.parked).map(i => this.kit.toLocal(i.position)).filter(l => l.y > TY);
    const [sx, sz] = this.spot;
    const goSpot = skill > 0.75 || rnd() < skill * 0.8;
    const tries = [];
    if (L.cushions && goSpot) tries.push(...this.bankPlans(z0, sx, sz, pucks));
    if (L.peg && goSpot) for (const x0 of [0.2, -0.2, 0.17, -0.17]) tries.push(this.straight(x0, z0, sx, sz, pucks));
    if (!L.peg && !L.cushions) for (const dx of [0, 0.05, -0.05, 0.1, -0.1, 0.15, -0.15]) tries.push(this.straight(0, z0, sx + dx, sz, pucks));
    // a plain slide down a lane into the 3 (a side lane if the middle is guarded)
    const lanes = L.peg ? [0.09, -0.09, 0.15, -0.15] : L.block ? [0.13, -0.13, 0.17, -0.17] : [0, 0.08, -0.08, 0.15, -0.15];
    for (const x of lanes) tries.push(this.straight(x, z0, x, this.ZE + 0.22, pucks));
    const ok = tries.filter(t => t && t.clear);
    return ok[0] || tries.find(t => t) || { x0: 0, hx: 0, hz: -1, speed: 2.2 };
  }
  straight(x0, z0, tx, tz, pucks) {
    const dx = tx - x0, dz = tz - z0, len = Math.hypot(dx, dz);
    const hx = dx / len, hz = dz / len;
    const r = this.trace(x0, z0, hx, hz, len, pucks);
    return { x0, hx, hz, speed: Math.sqrt(2 * DECEL * len), clear: !r.hit && r.gap > 0.008 };
  }
  // banked off a cushion: from each side, the line that stops on the spot and passes the block (and any pucks) widest
  bankPlans(z0, tx, tz, pucks) {
    const out = [];
    for (const x0 of [-0.2, 0.2, -0.17, 0.17]) {
      let best = null;
      for (let a = 0.05; a <= 0.3; a += 0.002) {
        const hx = -Math.sign(x0) * Math.sin(a), hz = -Math.cos(a);
        const r = this.trace(x0, z0, hx, hz, 9, pucks, tx, tz);
        if (!r.bounced || r.near > 0.006) continue;
        if (!best || r.gap > best.gap) best = { ...r, hx, hz };
      }
      if (!best) continue;
      out.push({ x0, hx: best.hx, hz: best.hz, speed: this.speedFor(x0, z0, best.hx, best.hz, best.lenAt), clear: best.gap > 0.025, gap: best.gap });
    }
    out.sort((a, b) => b.gap - a.gap);
    return out;
  }
  // 2D path of a puck's centre (booth-local x, z) along a heading for `len` metres, with cushion bounces. It stops at
  // the first thing it would hit. Returns the end, what it hit, and for a target (tx, tz): the nearest pass, the path
  // length there, and the smallest gap to the peg, the block or a puck on the way there (`gap`, else over the whole way).
  trace(x, z, hx, hz, len, pucks, tx = null, tz = null) {
    const L = this.L, ds = 0.004, wall = HW - PR;
    let s = 0, bounced = false, near = 9, lenAt = 0, gap = 0.1, gapAt = 0.1, hit = null;
    while (s < len) {
      x += hx * ds; z += hz * ds; s += ds;
      if (L.cushions && Math.abs(x) > wall) { x = Math.sign(x) * wall; hx = -hx * E_BANK; const n = Math.hypot(hx, hz); hx /= n; hz /= n; bounced = true; }
      if (!L.cushions && Math.abs(x) > HW) { hit = 'off'; break; }
      if (z < this.ZE) { hit = 'off'; break; }
      let c = 0.1;
      if (L.peg) c = Math.min(c, Math.hypot(x - L.peg.x, z - L.peg.z) - L.peg.r - PR);
      if (L.block) {
        const b = this.block, w = b.hw - b.hd, dx = Math.max(0, Math.abs(x - b.x) - w);
        c = Math.min(c, Math.hypot(dx, z - b.z) - b.hd - PR);
      }
      for (const p of pucks) c = Math.min(c, Math.hypot(x - p.x, z - p.z) - 2 * PR);
      gap = Math.min(gap, c);
      if (tx !== null) { const dn = Math.hypot(x - tx, z - tz); if (dn < near) { near = dn; lenAt = s; gapAt = gap; } }
      if (c < 0) { hit = 'block'; break; }
    }
    return { x, z, hit, bounced, near, lenAt, gap: tx !== null ? gapAt : gap };
  }
  // the push that stops after `len` metres of this path (bisection on the speed, with the bounce losses)
  speedFor(x0, z0, hx, hz, len) {
    let lo = 0.3, hi = 5;
    for (let i = 0; i < 30; i++) {
      const v = (lo + hi) / 2;
      if (this.slide(x0, z0, hx, hz, v) > len) hi = v; else lo = v;
    }
    return (lo + hi) / 2;
  }
  slide(x, z, hx, hz, v) {
    const ds = 0.004, wall = HW - PR;
    let s = 0, v2 = v * v;
    while (v2 > 0 && s < 12) {
      x += hx * ds; z += hz * ds; s += ds; v2 -= 2 * DECEL * ds;
      if (this.L.cushions && Math.abs(x) > wall) {
        x = Math.sign(x) * wall;
        v2 *= hz * hz + E_BANK * E_BANK * hx * hx;
        hx = -hx * E_BANK; const n = Math.hypot(hx, hz); hx /= n; hz /= n;
      }
    }
    return s;
  }
}
Shuffleboard.HAND = 1.0;     // hand speed per planned puck speed (measured: the push reads within 1%; tuned with 1.0)

// A smooth push from where the hand is now: speed rises and falls like a real arm (the same curve as the driver's
// throwVel), peaking at v after dur/2 of travel, letting go just after the peak, then a short follow-through.
export function pushFrom(d, side, v, dur = 0.34, late = 0.012, follow = 0.14) {
  let p0 = null, released = false;
  const a = Math.PI / 2 / dur, b = Math.PI / 2 / follow;
  return d.custom(side, (h, t) => {
    if (!p0) p0 = h.pos.clone();
    let s;
    if (t <= dur) s = t / 2 - Math.sin(2 * a * t) / (4 * a);
    else { const u = Math.min(t - dur, follow); s = dur / 2 + u / 2 + Math.sin(2 * b * u) / (4 * b); }
    h.pos.copy(p0).addScaledVector(v, s);
    h.aimPos.copy(h.pos);
    if (!released && t >= dur + late) { released = true; h.grip = 0; h.trigger = 0; }
    return t >= dur + follow;
  });
}

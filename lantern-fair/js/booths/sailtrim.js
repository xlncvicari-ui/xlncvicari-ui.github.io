// SAIL TRIM: a model sailboat on a round-cornered pond set into a stone table, with buoys to sail round in order (the
// last one gold). On the little control box in front of you: a TILLER stick and the SHEET, a rope with a wooden toggle
// that runs out to the boom. Take the tiller in one hand (push it right and the boat turns right, like a steering
// stick), the sheet's toggle in the other: pull the toggle toward you to pull the sail in, let it forward to let the
// sail out. Let go of either and it stays where you left it. A brass wind vane shows where the breeze comes from; it
// swings slowly. The clock starts when you take a control.
// Real-life trick (sail trim): set the sail about halfway between the wind and the boat's line. Sailing across the
// wind, let it out to about 45 degrees; running before the wind, let it all the way out; heading up toward the wind,
// pull it right in. Too loose and the sail flaps (luffs) and the boat slows; too tight and it stalls. No boat sails
// straight into the wind: to reach a buoy upwind, zigzag (tack) across it at about 50 degrees each side.
// Here: the boat's speed comes from the angle off the wind (none inside 40 degrees, best across it) times how well the
// sail is set (the sheet sets how far the boom may swing out, 8 to 85 degrees; the best is half the angle off the wind).
// It turns faster when it moves (a little even when still, so you can never get stuck). Nothing random: the wind
// swings on the same schedule every turn. A buoy counts when the boat passes within 10 cm of it.
// Points: 40 shared out over the buoys as you round them; finish and the total becomes 99 x (ACE time / your time)^5 (^8 / ^6 on Figure Eight / Shifting Wind)
// (never less than 41). Not finished in 60 s: the buoys only.
// ACE: every buoy, under the layout's ACE time (Triangle 23.6 s, Figure Eight 27.8 s, Shifting Wind 24.9 s).
// Layouts: Triangle (wind from the left: a reach out, a run across, then beat home), Figure Eight (wind from the far
// side, round four buoys in a figure of eight), Shifting Wind (the breeze swings a quarter turn while you sail: a reach
// becomes a beat; watch the vane and retrim).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { gate, palazzo, lantern, bricole, urn, tint, stone as stoneOf, terracotta, C } from './titandeco.js';

const STAND = 0.35;
const TY = 0.82, PX = 0.72, PZ0 = -0.4, PZ1 = -1.42, PZC = (PZ0 + PZ1) / 2;   // water level, pond half width, near / far edge
const EDGE = 0.07;                                         // the boat's middle keeps this far from the rim
const BOXZ = STAND - 0.45, BOXY = 0.93;                    // the control box (top)
const TIL = { x: 0.12, y: BOXY + 0.02, len: 0.12 }, AMAX = 0.7;          // tiller pivot, stick length, most it leans (rad)
const SH = { x: -0.12, y: BOXY + 0.06, z: BOXZ - 0.08, min: 0.04, max: 0.34 };   // sheet fairlead, toggle travel
const VMAX = 0.18, NOGO = 0.7, DMIN = 0.14, DMAX = 1.48;   // top speed (m/s), no-go half angle, boom limits (rad)
const BUOY_R = 0.1, BUOY_PTS = 40, LIMIT = 60, CURVE = 5;
const D = Math.PI / 180;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const ry = a => new Q().setFromAxisAngle(new V3(0, 1, 0), a), rz = a => new Q().setFromAxisAngle(new V3(0, 0, 1), a);
const smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

// heading and wind: angle from straight away from you (-z), clockwise toward +x. wind(t) = where it blows FROM.
const LAYOUTS = [
  { name: 'Triangle', ace: 23.6, start: [-0.45, -0.55, 0], wind: t => -90 * D + 0.12 * Math.sin(2 * Math.PI * t / 30),
    buoys: [[-0.35, -1.2], [0.5, -0.95], [-0.45, -0.55]] },
  { name: 'Figure Eight', ace: 27.8, curve: 8, start: [0, -0.5, 60 * D], wind: t => 0.1 * Math.sin(2 * Math.PI * t / 26),
    buoys: [[0.45, -0.75], [-0.45, -1.2], [0.45, -1.2], [-0.45, -0.75]] },
  { name: 'Shifting Wind', ace: 24.9, curve: 6, start: [0.45, -0.5, 0], wind: t => -90 * D + 90 * D * smooth(t / 40),
    buoys: [[0.4, -1.2], [-0.45, -1.05], [-0.2, -0.52], [0.5, -0.8]] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted sailors: reaction delay (s), steering gain, steering wobble (rad), sheet error (share of travel), seconds
// between retrims, how close they aim past a buoy (m), tacking angle (deg off the wind)
const BOT = { delay: [0.6, 0.28, 0.15], gain: [1.2, 2.8, 2.8], wob: [0.25, 0.08, 0.05], sheet: [0.3, 0.09, 0.05], trim: [3.5, 0.7, 0.3], aim: [0.05, 0.025, 0.015], tack: [62, 52, 50] };

// one small step of the boat. s: { x, z, psi, v, w }, rudder -1..1, sheet 0 (all out) .. 1 (all in), wind from phi
export function sail(s, rudder, sheet, phi, dt) {
  const alpha = Math.abs(wrap(s.psi - phi));
  const dmax = DMAX - sheet * (DMAX - DMIN), d = Math.min(dmax, alpha), dopt = clamp(alpha / 2, 0.25, DMAX);
  const eff = alpha < NOGO ? 0 : Math.exp(-(((d - dopt) / (d > dopt ? 0.28 : 0.4)) ** 2));
  const polar = clamp((alpha - NOGO) / 0.15, 0, 1) * (0.75 + 0.25 * Math.sin(alpha));
  s.alpha = alpha; s.eff = eff; s.boom = d; s.luff = alpha < NOGO ? 1 : clamp((d - dopt) / 0.5, 0, 1);
  const vt = VMAX * eff * polar;
  s.v += (vt - s.v) * Math.min(1, (vt > s.v ? 1.0 : 0.45) * dt);   // it speeds up in a second and coasts a while (it carries way through a tack)
  s.w = rudder * (0.6 + 2.6 * s.v);
  s.psi = wrap(s.psi + s.w * dt);
  s.x += Math.sin(s.psi) * s.v * dt; s.z -= Math.cos(s.psi) * s.v * dt;
  s.hit = false;
  if (s.x < -PX + EDGE || s.x > PX - EDGE || s.z > PZ0 - EDGE || s.z < PZ1 + EDGE) {
    s.x = clamp(s.x, -PX + EDGE, PX - EDGE); s.z = clamp(s.z, PZ1 + EDGE, PZ0 - EDGE); s.v *= 0.3; s.hit = true;
  }
  return s;
}

export default class SailTrim extends Booth {
  static info = {
    id: 'sailtrim', name: 'Sail Trim', icon: 'boat',
    how: 'Steer with the tiller, trim the sail with the sheet: round every buoy in order!', ace: 'Every buoy, under the ACE time',
    tip: 'Set the sail halfway between the wind and your course. Upwind? Zigzag.',
    items: 2, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    throwZ: -50,
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    // ---- the pond table: a stone rim, dark water, a skirt
    const pw = 2 * PX, pd = PZ0 - PZ1, stone = new THREE.Color(p.stone || p.post);
    k.box(pw + 0.24, TY - 0.06, pd + 0.24, [0, (TY - 0.06) / 2, PZC], stone, { collide: true, mat: 'stone' });
    k.box(pw, 0.01, pd, [0, TY - 0.005, PZC], new THREE.Color(p.accent).lerp(new THREE.Color(p.dark), 0.5), { ground: false });
    for (const s of [-1, 1]) {
      k.box(pw + 0.24, 0.06, 0.12, [0, TY + 0.0, s > 0 ? PZ0 + 0.06 : PZ1 - 0.06], p.cream, { collide: true, mat: 'stone' });
      k.box(0.12, 0.06, pd, [s * (PX + 0.06), TY, PZC], p.cream, { collide: true, mat: 'stone' });
    }
    k.stripes(pw + 0.24, 0.3, 0.01, 10, [0, TY - 0.3, PZ0 + 0.125], [p.cloth1, p.cloth2]);
    // ---- the buoys: a little float with a band; the last one gold
    this.buoys = L.buoys.map(([x, z], i) => {
      const last = i === L.buoys.length - 1;
      k.cyl(0.022, 0.026, 0.05, [x, TY + 0.012, z], last ? p.gold : p.cream, { seg: 12, ground: false });
      k.cyl(0.023, 0.023, 0.012, [x, TY + 0.025, z], last ? p.cream : p.red, { seg: 12, ground: false });
      k.sphere(0.012, [x, TY + 0.05, z], last ? p.gold : p.red, { seg: 8, ground: false });
      return { x, z, i };
    });
    this.halo = new THREE.Mesh(new THREE.TorusGeometry(BUOY_R, 0.005, 5, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: p.bulb, transparent: true, opacity: 0.7 }));
    this.root.add(this.halo);
    // ---- the wind vane on a post at the back of the pond: points where the breeze blows to
    k.cyl(0.012, 0.016, 0.5, [-PX + 0.05, TY + 0.25, PZ1 + 0.05], p.metal, { seg: 8 });
    k.box(0.06, 0.004, 0.004, [-PX + 0.05, TY + 0.5, PZ1 + 0.05], p.dark, {});
    this.vane = new THREE.Mesh(merged([
      { geom: new THREE.BoxGeometry(0.008, 0.008, 0.2), color: p.gold },
      { geom: new THREE.ConeGeometry(0.02, 0.05, 4), color: p.gold, pos: [0, 0, -0.12], rot: [-Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.004, 0.05, 0.06), color: p.gold, pos: [0, 0, 0.09] },
    ]), this.game.material(0, 'vertex'));
    this.vane.position.set(-PX + 0.05, TY + 0.53, PZ1 + 0.05); this.root.add(this.vane);
    // ---- the control box with its tiller and sheet
    k.box(0.42, BOXY - 0.04, 0.16, [0, (BOXY - 0.04) / 2, BOXZ], p.wood, { collide: true, mat: 'wood' });
    k.box(0.46, 0.04, 0.2, [0, BOXY - 0.02, BOXZ], p.trim, {});
    k.sphere(0.02, [TIL.x, TIL.y - 0.005, BOXZ], p.metal, { seg: 10 });
    k.box(0.03, 0.03, 0.03, [SH.x, SH.y - 0.02, SH.z], p.metal, {});
    k.torus(0.012, 0.004, [SH.x, SH.y, SH.z], p.gold, { seg: 12 });
    this.stick = new THREE.Group(); this.stick.position.set(TIL.x, TIL.y, BOXZ); this.root.add(this.stick);
    this.stick.add(new THREE.Mesh(merged([
      { geom: new THREE.CylinderGeometry(0.007, 0.009, TIL.len, 8), color: p.wood, pos: [0, TIL.len / 2, 0] },
      { geom: new THREE.SphereGeometry(0.02, 10, 8), color: p.cloth1, pos: [0, TIL.len, 0] },
    ]), this.game.material(0, 'vertex')));
    this.toggle = new THREE.Mesh(merged([{ geom: new THREE.CylinderGeometry(0.012, 0.012, 0.07, 8), color: p.wood, rot: [0, 0, Math.PI / 2] }]), this.game.material(0, 'vertex'));
    this.root.add(this.toggle);
    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 1, 5).translate(0, 0.5, 0).rotateX(Math.PI / 2), this.game.material(p.cream, 'matte'));
    this.rope.position.set(SH.x, SH.y, SH.z); this.root.add(this.rope);
    // the clock: a candle bar along the front of the box
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.014, 0.01), this.barMat);
    this.bar.position.set(0, BOXY - 0.07, BOXZ + 0.085); this.root.add(this.bar);
    // ---- the boat: hull, deck, mast, keel; the sail turns on its boom
    const hull = [[0.0, -0.13], [0.035, -0.08], [0.045, 0.0], [0.04, 0.08], [0.03, 0.12]];
    const shape = new THREE.Shape(); shape.moveTo(0, -0.13);
    for (const [x, z] of hull) shape.lineTo(x, z); for (const [x, z] of [...hull].reverse()) shape.lineTo(-x, z);
    const hg = new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: false }); hg.rotateX(Math.PI / 2); hg.translate(0, 0.02, 0);
    this.boat = new THREE.Mesh(merged([
      { geom: hg, color: p.white },
      { geom: new THREE.BoxGeometry(0.06, 0.004, 0.16), color: p.wood, pos: [0, 0.021, 0.0] },
      { geom: new THREE.BoxGeometry(0.004, 0.012, 0.25), color: p.trim, pos: [0, 0.008, 0.0] },
      { geom: new THREE.CylinderGeometry(0.003, 0.004, 0.27, 6), color: p.wood, pos: [0, 0.155, -0.03] },
      { geom: new THREE.SphereGeometry(0.006, 6, 4), color: p.gold, pos: [0, 0.29, -0.03] },
      // round six: a gilt rubbing strake, a little cabin with a window, a bowsprit, a rudder, a pennant at the masthead
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.004, 0.005, 0.2), color: p.gold, pos: [s * 0.042, 0.012, 0.0], rot: [0, s * 0.05, 0] })),
      { geom: new THREE.BoxGeometry(0.04, 0.022, 0.05), color: p.cream, pos: [0, 0.033, 0.055] },
      { geom: new THREE.BoxGeometry(0.046, 0.006, 0.056), color: p.trim, pos: [0, 0.046, 0.055] },
      ...[-1, 1].map(s => ({ geom: new THREE.BoxGeometry(0.002, 0.008, 0.012), color: p.accent, pos: [s * 0.021, 0.035, 0.055] })),
      { geom: new THREE.CylinderGeometry(0.002, 0.003, 0.07, 5), color: p.wood, pos: [0, 0.025, -0.16], rot: [Math.PI / 2 - 0.2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.004, 0.03, 0.025), color: p.wood, pos: [0, -0.005, 0.13] },
      { geom: new THREE.ConeGeometry(0.008, 0.05, 3), color: p.cloth1, pos: [0, 0.285, -0.005], rot: [0, 0, -Math.PI / 2], scale: [1, 1, 0.3] },
    ]), this.game.material(0, 'vertex'));
    this.game.scene.add(this.boat); (this.dyn ||= []).push(this.boat);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.035, 0, 0, 0.28, 0, 0, 0.035, 0.14], 3)); sg.computeVertexNormals();
    this.sail = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ color: p.cloth2, side: THREE.DoubleSide }));
    this.sail.position.set(0, 0, -0.03); this.boat.add(this.sail);
    this.grips = [null, null];
    this._place();
    this.decor();
  }

  // ---- round six: a model-yacht pond by a canal. The pond table gets a gilt rim line, carved panels and lantern posts at
  // its far corners; the buoys little flags; the vane a compass cross; the control box inlay and a compass rose; behind
  // it a canal with a moored gondola, mooring poles and a palazzo front, all under a Venetian gate.
  decor() {
    const k = this.kit, p = this.pal, L = this.L, st = stoneOf(p), pw = 2 * PX, pd = PZ0 - PZ1;
    // the pond table
    k.box(pw + 0.25, 0.012, 0.012, [0, TY - 0.035, PZ0 + 0.125], p.gold, { ground: false });
    for (const s of [-1, 1]) {
      k.box(0.012, 0.012, pd + 0.24, [s * (PX + 0.125), TY - 0.035, PZC], p.gold, { ground: false });
      for (let i = 0; i < 3; i++) k.box(0.005, 0.32, 0.26, [s * (PX + 0.123), 0.35, PZ1 + 0.18 + i * pd / 3], tint(st, i + s, 0.08), {});
      k.box(0.12, 0.42, 0.12, [s * (PX + 0.09), TY + 0.24, PZ1 - 0.09], tint(st, s + 3, 0.06), {});
      k.box(0.14, 0.03, 0.14, [s * (PX + 0.09), TY + 0.465, PZ1 - 0.09], p.gold, {});
      lantern(k, p, [s * (PX + 0.09), TY + 0.67, PZ1 - 0.09], 1, s > 0 ? p.bulb : p.bulb2);
      k.box(0.012, 0.2, 0.012, [s * (PX + 0.09), TY + 0.57, PZ1 - 0.09], p.gold, { ground: false });
      k.sphere(0.03, [s * (PX + 0.06), TY + 0.05, PZ0 + 0.06], p.gold, { seg: 10 });
    }
    // flags on the buoys
    L.buoys.forEach(([x, z], i) => { const last = i === L.buoys.length - 1; k.cyl(0.002, 0.002, 0.06, [x, TY + 0.085, z], p.dark, { seg: 4, ground: false }); k.box(0.025, 0.016, 0.002, [x + 0.013, TY + 0.105, z], last ? p.gold : p.cloth1, { ground: false }); });
    // the vane's compass cross
    for (const [dx, dz] of [[1, 0], [0, 1]]) k.box(0.12 * dx + 0.004, 0.004, 0.12 * dz + 0.004, [-PX + 0.05, TY + 0.44, PZ1 + 0.05], p.gold, {});
    k.sphere(0.018, [-PX + 0.05, TY + 0.44, PZ1 + 0.05], p.gold, { seg: 8 });
    // the control box: inlaid panel, gilt corners, a compass rose between the controls
    k.box(0.36, BOXY - 0.2, 0.004, [0, (BOXY - 0.04) / 2 - 0.02, BOXZ + 0.082], C(p.wood).multiplyScalar(0.75), { ground: false });
    for (const s of [-1, 1]) k.box(0.025, BOXY - 0.04, 0.025, [s * 0.21, (BOXY - 0.04) / 2, BOXZ + 0.08], p.gold, {});
    k.cyl(0.038, 0.038, 0.006, [0, BOXY + 0.003, BOXZ], p.cream, { seg: 18, ground: false });
    k.torus(0.038, 0.004, [0, BOXY + 0.006, BOXZ], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 18, tseg: 4, ground: false });
    for (let i = 0; i < 4; i++) k.box(0.006, 0.003, 0.05, [0, BOXY + 0.008, BOXZ], i ? p.dark : p.red, { rot: [0, i * Math.PI / 4, 0], ground: false });
    // the canal behind: water on the deck, a stone quay edge, a moored gondola, poles, a palazzo, the gate
    const cz = -1.85;
    k.box(2.3, 0.02, 0.5, [0, 0.112, cz], C(this.game.theme.water || p.accent).multiplyScalar(0.9), { ground: false, shade: 0 });
    k.box(2.34, 0.06, 0.06, [0, 0.13, cz + 0.28], st, {});
    const gx = 0.1, gy = 0.16;
    k.sphere(1, [gx, gy, cz], C(p.dark), { seg: 14, scale: [0.85, 0.06, 0.1] });
    k.box(1.3, 0.01, 0.12, [gx, gy + 0.045, cz], C(p.dark).lerp(C(p.trim), 0.3), { ground: false });
    k.box(0.22, 0.12, 0.13, [gx - 0.05, gy + 0.1, cz], p.trim, {});
    k.box(0.24, 0.015, 0.15, [gx - 0.05, gy + 0.165, cz], p.gold, { ground: false });
    for (let i = 0; i < 6; i++) k.box(0.012, 0.025, 0.07, [gx - 0.78 - i * 0.018, gy + 0.1 + i * 0.008, cz], p.gold, { ground: false });
    k.box(0.05, 0.14, 0.02, [gx - 0.83, gy + 0.08, cz], p.gold, { rot: [0, 0, -0.5], ground: false });
    k.box(0.04, 0.1, 0.02, [gx + 0.8, gy + 0.06, cz], C(p.dark), { rot: [0, 0, 0.6], ground: false });
    k.cyl(0.007, 0.007, 0.9, [gx + 0.45, gy + 0.25, cz + 0.02], p.wood, { rot: [0, 0, 0.5], seg: 5 });
    bricole(k, p, [[-1.0, cz - 0.1], [-0.65, cz + 0.12], [1.0, cz - 0.05]], 1.4);
    palazzo(k, p, { w: 2.3, z: -2.2, h: 2.2, arches: 3, seed: 61, campanile: 'left' });
    gate(k, p, { w: 2.2, z: -1.55, h: 2.25, half: 0.66 });
    for (const s of [-1, 1]) urn(k, p, s * 1.0, 0, -0.25, 0.8, null, s + 13);
  }

  // two invisible "items" at the tiller and the toggle: they let the fair start a turn when you reach for a control
  makeItem() {
    const t = this.kit.thing(new THREE.SphereGeometry(0.01, 4, 3), 0xffffff, [0, BOXY, BOXZ], { type: 'ball', r: 0.01 }, { mass: 0.05 });
    t.mesh.visible = false;
    return this.item(t, { kind: 'handle', tool: true, radius: 0.04 });
  }
  _buildTray() { return new THREE.Group(); }
  slotPos(i) { return i === 0 ? this.tillerTop() : this.togglePos(); }

  tillerTop(a = this.lever || 0) { return this.kit.toWorld([TIL.x + Math.sin(a) * TIL.len, TIL.y + Math.cos(a) * TIL.len, BOXZ]); }
  togglePos(len = this.len ?? 0.2) { return this.kit.toWorld([SH.x, SH.y, SH.z + len]); }
  _place() {
    const [x, z, psi] = this.L.start;
    this.s = { x, z, psi, v: 0, w: 0, alpha: 0, eff: 0, boom: 0.5, luff: 1 };
    this.lever = 0; this.len = 0.2; this.clock = 0;
    this._draw();
  }
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.next = 0; this.grips = [null, null]; this.bumps = 0;
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    this.detail = '';
    this._place();
  }
  get rt() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }
  get sheet() { return (this.len - SH.min) / (SH.max - SH.min); }

  // ------------------------------------------------------------------ hands: take the tiller or the toggle
  _hands() {
    for (const h of this.game.input.hands) {
      const g = this.grips[h.index];
      if (g) {
        if (!h.connected || h.up(g.btn) || this.state !== 'play' || this.ended) { this.grips[h.index] = null; continue; }
        const lp = this.kit.toLocal(h.holdPoint());
        if (g.what === 'tiller') this.lever = clamp(Math.atan2(lp.x - TIL.x, Math.max(0.03, lp.y - TIL.y)), -AMAX, AMAX);
        else this.len = clamp(lp.z - SH.z, SH.min, SH.max);
        continue;
      }
      if (this.state !== 'play' || this.ended || !h.connected) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || (btn === 'trigger' && this.game.ui?.wants?.(h))) continue;
      const hp = h.holdPoint(), dt = hp.distanceTo(this.tillerTop()), ds = hp.distanceTo(this.togglePos());
      const taken = new Set(this.grips.filter(Boolean).map(x => x.what));
      const what = dt < 0.12 && !taken.has('tiller') && (dt <= ds || taken.has('sheet') || ds >= 0.12) ? 'tiller' : ds < 0.12 && !taken.has('sheet') ? 'sheet' : null;
      if (!what) continue;
      this.grips[h.index] = { what, btn };
      h.pulse(0.3, 25);
      this.game.audio?.play('pick', { pos: hp });
      if (this.t0 < 0) {
        this.t0 = this.turnTime;
        this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.1, PZC]) });
        this.game.fx?.say?.('Set sail!', this.kit.toWorld([0, 1.25, PZC]));
      }
    }
  }

  // ------------------------------------------------------------------ the boat, buoys, the clock
  tick(dt) {
    if (this.state === 'play' && this.t0 >= 0 && !this.ended) {
      this.clock = this.rt;
      const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
      for (let i = 0; i < n; i++) {
        sail(this.s, this.lever / AMAX, this.sheet, this.L.wind(this.clock), h);
        if (this.s.hit && !this.wasHit) { this.bumps++; this._buzz(0.5, 60); this.game.audio?.play('wood', { pos: this.boat.position, strength: 0.4 }); }
        this.wasHit = this.s.hit;
        const b = this.buoys[this.next];
        if (b && Math.hypot(this.s.x - b.x, this.s.z - b.z) < BUOY_R) this._buoy(b);
        if (this.ended) break;
      }
      // the sheet hand feels a flapping sail, the tiller hand the boat turning
      this.feelT = (this.feelT || 0) + dt;
      if (this.feelT > 0.15) {
        this.feelT = 0;
        for (const hh of this.game.input.hands) {
          const g = this.grips[hh.index];
          if (g?.what === 'sheet' && this.s.luff > 0.3) hh.pulse(0.08 + 0.15 * this.s.luff, 20);
          if (g?.what === 'tiller' && Math.abs(this.s.w) > 0.3) hh.pulse(0.06, 12);
        }
      }
      this.bar.scale.x = Math.max(0.001, 1 - this.clock / LIMIT);
      if (!this.ended && this.clock >= LIMIT) this._timeUp();
    }
    this._draw();
  }
  _buzz(s, ms) { for (const h of this.game.input.hands) if (this.grips[h.index]) h.pulse(s, ms); }
  _buoy(b) {
    const n = this.buoys.length, at = this.kit.toWorld([b.x, TY + 0.15, b.z]);
    this.next++;
    this.award(Math.round(BUOY_PTS * this.next / n) - Math.round(BUOY_PTS * (this.next - 1) / n), '', at);
    this.game.audio?.play('bell', { pos: at, strength: 0.5 });
    this.game.fx?.burst?.('sparkle', at, this.next === n ? this.pal.gold : this.pal.bulb, 0.4);
    this._buzz(0.5, 50);
    this.log.push({ ev: 'buoy', n: this.next, t: +this.clock.toFixed(2) });
    this.detail = `${this.next} of ${n} buoys`;
    if (this.next < n) return;
    this.ended = true;
    const t = this.clock;
    if (t <= this.L.ace) { this.makeAce(at); this.detail = `Round the course in ${t.toFixed(1)} s!`; this.game.fx?.burst?.('confetti', at, this.pal.gold); }
    else {
      const total = clamp(Math.round(99 * (this.L.ace / t) ** (this.L.curve || CURVE)), BUOY_PTS + 1, 99), bonus = total - Math.round(this.points);
      if (bonus > 0) this.award(bonus, `${t.toFixed(1)} s`, at);
      this.detail = `Round the course in ${t.toFixed(1)} s`;
    }
    this.later(1.3, () => this.clear());
  }
  _timeUp() {
    this.ended = true;
    this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.1, BOXZ]) });
    this.detail = `${this.next} of ${this.buoys.length} buoys in ${LIMIT} s`;
    this.later(1.0, () => this.clear());
  }
  _draw() {
    const s = this.s, t = this.game.phys.time, phi = this.L.wind(this.clock || 0);
    const rel = wrap(phi - s.psi), roll = (rel > 0 ? 1 : -1) * 0.35 * s.eff * Math.min(1, s.v / VMAX);
    this.boat.position.copy(this.kit.toWorld([s.x, TY - 0.012, s.z]));
    this.boat.quaternion.copy(this.rootQ).multiply(ry(-s.psi)).multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), roll));
    const flap = s.luff > 0.2 ? Math.sin(t * 17) * 0.12 * s.luff : 0;
    this.sail.rotation.y = (rel > 0 ? -1 : 1) * s.boom + flap;   // the boom swings out on the side away from the wind
    this.vane.rotation.y = -phi + Math.PI;
    const b = this.buoys[this.next];
    this.halo.visible = !!b && this.state === 'play';
    if (b) { this.halo.position.set(b.x, TY + 0.004, b.z); this.halo.material.opacity = 0.45 + 0.25 * Math.sin(t * 3); }
    this.stick.rotation.z = -this.lever;
    const tp = [SH.x, SH.y, SH.z + this.len];
    this.toggle.position.set(...tp);
    this.rope.scale.set(1, 1, this.len);
  }
  idleTick() { this._draw(); }
  busy() { return false; }
  aimTargets() { return []; }
  finish() { this.grips = [null, null]; super.finish(); }

  // ------------------------------------------------------------------ a scripted sailor
  // Tiller in the main hand, sheet in the other. Every frame they look at the boat and the vane (a moment late, by
  // skill), steer for the next buoy (or zigzag toward it when it lies upwind), and now and then retrim the sheet to
  // about half the angle off the wind. Beginners retrim rarely, set it roughly, and steer with a wobble.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), S = {};
    for (const key in BOT) S[key] = Math.max(0, bySkill(skill, BOT[key]));
    const focus = 0.3 + 1.3 * rnd(); S.delay *= focus; S.wob *= focus; S.sheet *= focus; S.trim *= focus; S.tack += (rnd() - 0.5) * 14; S.gain *= 0.8 + 0.45 * rnd();   // some turns go better than others
    const main = this.side === -1 ? 'left' : 'right', other = main === 'left' ? 'right' : 'left';
    const q = this.rootQ.clone(), at = (h, p) => p.clone().sub(h.holdOffset.clone().applyQuaternion(q));
    const ht = d.hand(main), hs = d.hand(other);
    await Promise.all([d.move(main, at(ht, this.tillerTop()), 0.5, q), d.move(other, at(hs, this.togglePos()), 0.5, q)]);
    await Promise.all([d.set(main, 'grip', 1), d.set(other, 'grip', 1)]);
    await d.wait(main, 0.2);
    const hist = [], aims = this.buoys.map(() => [g() * S.aim, g() * S.aim]);
    let tack = 0, sheetWant = this.sheet, lastTrim = -9, lever = 0;
    const waves = [0, 1].map(() => ({ f: 0.2 + rnd() * 0.5, ph: rnd() * 6.3 }));
    await d.custom(main, (h, t) => {
      if (!alive()) return true;
      const st = this.s;
      hist.push({ t, x: st.x, z: st.z, psi: st.psi, w: st.w, phi: this.L.wind(this.clock) });
      while (hist.length > 2 && hist[1].t <= t - S.delay) hist.shift();
      const o = hist[0], b = this.buoys[Math.min(this.next, this.buoys.length - 1)], e = aims[Math.min(this.next, aims.length - 1)];
      const bx = b.x + e[0], bz = b.z + e[1], bearing = Math.atan2(bx - o.x, -(bz - o.z)), off = wrap(bearing - o.phi);
      const ta = S.tack * D;
      let want = bearing;
      if (Math.abs(off) < ta) {                                // upwind: zigzag
        if (!tack) tack = Math.abs(wrap(o.phi + ta - o.psi)) < Math.abs(wrap(o.phi - ta - o.psi)) ? 1 : -1;   // the tack that needs the smaller turn
        want = o.phi + tack * ta;
        const ax = o.x + Math.sin(want) * 0.12, az = o.z - Math.cos(want) * 0.12;   // about to hit the rim: tack
        if (ax < -PX + 0.12 || ax > PX - 0.12 || az > PZ0 - 0.12 || az < PZ1 + 0.12) { tack = -tack; want = o.phi + tack * ta; }
      } else tack = 0;
      const err = wrap(want - o.psi) + Math.sin(waves[0].f * 6.28 * t + waves[0].ph) * S.wob;
      lever = clamp(S.gain * err * 0.5 - 0.15 * o.w, -AMAX, AMAX);
      // the sheet: retrim now and then to about half the angle off the wind
      if (t - lastTrim > S.trim) {
        lastTrim = t;
        const alpha = Math.abs(wrap(o.psi - o.phi)), dopt = clamp(alpha / 2, 0.25, DMAX);
        sheetWant = clamp((DMAX - dopt) / (DMAX - DMIN) + g() * S.sheet, 0, 1);
      }
      const top = this.kit.toLocal(this.tillerTop(lever));
      h.pos.copy(at(h, this.kit.toWorld(top.toArray()))); h.quat.copy(q); h.aimPos.copy(h.pos); h.aimQuat.copy(q);
      const len = SH.min + sheetWant * (SH.max - SH.min), cur = this.len;
      const step = clamp(len - cur, -0.4 / 72, 0.4 / 72);      // hands move at a human pace
      hs.pos.copy(at(hs, this.togglePos(cur + step))); hs.quat.copy(q); hs.aimPos.copy(hs.pos); hs.aimQuat.copy(q);
      return false;
    });
    await Promise.all([d.set(main, 'grip', 0), d.set(other, 'grip', 0)]);
  }
}

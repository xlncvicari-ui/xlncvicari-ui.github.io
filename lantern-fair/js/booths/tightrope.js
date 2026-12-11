// TIGHTROPE: a toy carnival acrobat (a little masked figure in a two-pointed cap, its own balance pole in its hands)
// walks a tightrope that runs away from you, from a striped Venetian mooring post near you to a gilded one across the
// garden pool. You hold the big balance pole that rests on two hooks in front of you: whatever your pole does, the
// acrobat's pole does too. Tip your pole (lift one end, lower the other) and its weight shifts; slide it sideways and
// so does its weight. Keep the little acrobat upright all the way across. 45 s on the clock from when you take the pole.
// Both hands on the pole ends is the natural way; one hand also works (then roll your wrist to tip the pole).
// Real-life trick (rope walkers): the long pole is what saves you. When you start to lean, lift the pole on the side
// you lean toward (its weight swings the other way and brings you back), early and small, and let it settle level
// again. Chasing a wobble late, with big moves, only swings you the other way. Gusts come off the canal: the pennants
// on the far posts stream and a wisp of haze blows in from that side about a second before each one, so get ready.
// Here: the acrobat is a real inverted pendulum (its lean speeds up the further it leans), your pole tilt pushes it back,
// gusts come on the same schedule every turn (nothing random). It walks at a steady pace while it is nearly upright and
// slows, then stops, when it leans past 12 degrees. Past 35 degrees it falls into the safety net below and climbs back
// up at the same spot (about 2 s lost).
// Points: up to 40 for how far it got, 10 for reaching the far post, up to 40 for steadiness (the average lean over the
// walk: all of it at 2 degrees, none at 8.5, scaled by how far it got), minus 8 a fall; 99 at most. ACE: across with no
// fall and no big wobble (it never leans more than the layout's limit: Calm Evening 10.3 degrees, Gusty Canal 11.1,
// Slack Rope 12.1).
// Layouts: Calm Evening (soft single gusts from alternate sides), Gusty Canal (stronger gusts, some in quick pairs from
// both sides), Slack Rope (a loose rope that swings slowly from side to side under it: a steady rhythm to lean against,
// plus a few gusts).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { column, mask, lantern, palazzo, hedge, cypress, topiary, urn, swag, tint, stone, C as Col } from './titandeco.js';

const STAND = 0.35;
const PZ = STAND - 0.32, PY = 1.03, HX = 0.32, POLE_L = 1.1;      // the pole's hooks: z, height; handle half spread, length
const ZN = STAND - 0.78, ZF = STAND - 2.95, YN = 1.2, YF = 1.32;   // rope: near and far ends (z, y)
const S0 = 0.05, S1 = 0.95;                                       // where the walk starts and ends along the rope
const NET_Y = 0.72;
const A = 3.3, C = 1.0, K = 10, KS = 1.5, LAG = 0.1;              // pendulum, damping, pole gain, slide gain, pole lag
const MAXT = 25 * Math.PI / 180, MAXS = 0.15;
const DEG = Math.PI / 180, FALL = 35 * DEG, SLOW = 12 * DEG, STOP = 20 * DEG;
const WALK = 18, START = 1.0, ROUND = 45, CUE = 0.85, FALL_BACK = 2.0;
const RMS_GOOD = 2, RMS_BAD = 8.5, PROG = 40, ACROSS = 10, STEADY = 40, FALL_PTS = 8;

// gusts: [time on the clock (s), direction (+1 pushes it to your right), strength (rad/s2), length (s)]; the list
// repeats every `every` seconds. slack: the rope swings side to side (amplitude m in the middle, period s)
const LAYOUTS = [
  { name: 'Calm Evening', ace: 10.3, every: 18, gusts: [[3.5, 1, 1.75, 1.1], [7.2, -1, 1.95, 1.1], [10.8, 1, 2.15, 1.2], [14.4, -1, 2.05, 1.0], [17.4, 1, 1.85, 1.0]] },
  { name: 'Gusty Canal', ace: 11.1, every: 18, gusts: [[2.8, -1, 2.3, 0.9], [5.6, 1, 2.5, 0.8], [6.7, -1, 2.3, 0.8], [9.6, 1, 2.6, 1.0], [12.4, -1, 2.4, 0.8], [13.5, 1, 2.4, 0.8], [16.4, -1, 2.6, 1.0]] },
  { name: 'Slack Rope', ace: 12.1, every: 18, slack: { amp: 0.075, period: 3.4, sag: 0.07 }, gusts: [[5.0, 1, 1.6, 1.0], [11.5, -1, 1.7, 1.0], [16.5, 1, 1.5, 1.0]] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const rz = a => new Q().setFromAxisAngle(new V3(0, 0, 1), a);
// scripted players: reaction delay (s), lean gain and damping (in units of the pendulum), how well they read the gust
// cues (0..1), tremor (deg), how fast they can tip the pole (rad/s), gain error (share)
const FORM = 0.15;   // how much a scripted player's form varies from turn to turn (skill units)
const BOT = { delay: [0.24, 0.18, 0.165], kp: [3.5, 4.3, 4.5], kd: [2.0, 2.2, 2.3], read: [0.15, 0.6, 0.64], lead: [0.0, 0.1, 0.12], tremor: [2.6, 1.3, 1.15], rate: [2.0, 2.9, 3.2], gerr: [0.3, 0.15, 0.12] };

export default class Tightrope extends Booth {
  static info = {
    id: 'tightrope', name: 'Tightrope', icon: 'rope',
    how: 'Hold the balance pole: keep the little acrobat upright all the way across!', ace: 'Across with no fall and no big wobble',
    tip: 'It leans? Lift your pole on the side it leans toward, early and gently. Watch the pennants for gusts.',
    items: 2, shell: { w: 2.4, d: 3.6, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND }, throwZ: -50, tray: 'side',
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.rootQ = this.kit.quatWorld([0, 0, 0]); this.invQ = this.rootQ.clone().invert();
    this.gustList = [];
    for (let r = 0; r * L.every < ROUND + 4; r++) for (const [t, dir, a, dur] of L.gusts) this.gustList.push({ t: t + r * L.every, dir, a, dur });
    // ---- the garden pool under the rope, its stone kerb, the safety net
    const midZ = (ZN + ZF) / 2, len = ZN - ZF;
    k.box(1.3, 0.04, len + 0.5, [0, 0.02, midZ], p.stone || p.wood, { ground: false });
    k.box(1.18, 0.012, len + 0.38, [0, 0.045, midZ], this.game.theme.water || p.accent, { ground: false });
    k.box(0.62, 0.01, len - 0.2, [0, NET_Y, midZ], new THREE.Color(p.dark).lerp(new THREE.Color(p.cloth2), 0.25), { ground: false });
    for (const sx of [-1, 1]) {
      k.box(0.03, 0.03, len - 0.2, [sx * 0.32, NET_Y + 0.01, midZ], p.trim, {});
      for (const z of [ZN - 0.12, midZ, ZF + 0.12]) k.cyl(0.015, 0.018, NET_Y, [sx * 0.32, NET_Y / 2, z], p.metal, { seg: 8 });
    }
    for (let i = 1; i < 10; i++) k.box(0.62, 0.006, 0.006, [0, NET_Y + 0.008, ZN - 0.1 - i * (len - 0.2) / 10], p.cloth2, { ground: false });
    // ---- the two ends: a pair of striped mooring posts with a little platform between, gold caps, pennants on top
    const end = (z, y, far) => {
      for (const sx of [-1, 1]) {
        const x = sx * 0.13, top = y + 0.42;
        for (let i = 0; i < 8; i++) k.cyl(0.025, 0.025, top / 8, [x, (i + 0.5) * top / 8, z], i % 2 ? p.cloth1 : p.post, { seg: 10 });
        k.sphere(0.04, [x, top + 0.03, z], p.gold, { seg: 10 });
      }
      k.cyl(0.11, 0.1, 0.03, [0, y - 0.015, z + (far ? -0.05 : 0.05)], far ? p.gold : p.wood, { seg: 16 });
      k.box(0.3, 0.025, 0.025, [0, y - 0.04, z], p.trim, {});
      k.box(0.03, y - 0.04, 0.03, [0, (y - 0.04) / 2, z + (far ? -0.05 : 0.05)], p.post, {});
    };
    end(ZN, YN, false); end(ZF, YF, true);
    // ---- the stand with two hooks for your pole, a candle bar (the clock) along its front
    k.cyl(0.18, 0.2, 0.03, [0, 0.015, PZ], p.wood, { seg: 18 });
    k.cyl(0.022, 0.028, PY - 0.06, [0, (PY - 0.06) / 2, PZ], p.post, { seg: 10 });
    k.box(2 * HX + 0.12, 0.03, 0.04, [0, PY - 0.06, PZ], p.trim, {});
    for (const sx of [-1, 1]) {
      k.box(0.02, 0.06, 0.02, [sx * HX, PY - 0.03, PZ + 0.025], p.metal, {});
      k.box(0.02, 0.06, 0.02, [sx * HX, PY - 0.03, PZ - 0.025], p.metal, {});
    }
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(2 * HX, 0.014, 0.012), this.barMat);
    this.bar.position.set(0, PY - 0.085, PZ + 0.03); this.root.add(this.bar);
    // a lantern arch over the far post
    for (const sx of [-1, 1]) k.cyl(0.03, 0.035, 2.2, [sx * 0.75, 1.1, ZF - 0.3], p.post, { seg: 8 });
    k.torus(0.75, 0.025, [0, 2.2, ZF - 0.3], p.trim, { arc: Math.PI, seg: 22 });
    for (let i = 1; i < 9; i++) { const a = i / 9 * Math.PI; k.sphere(0.035, [Math.cos(a) * 0.75, 2.2 + Math.sin(a) * 0.75 - 0.07, ZF - 0.3], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 8 }); }

    // ---- moving parts: the rope (segments), the acrobat, your pole, two pennants, a wisp of haze
    this.NSEG = 14;
    this.rope = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.006, 0.006, 1, 6).translate(0, 0.5, 0), this.game.material(p.cream, 'matte'), this.NSEG);
    this.rope.frustumCulled = false; this.root.add(this.rope);
    const body = merged([
      { geom: new THREE.CylinderGeometry(0.035, 0.05, 0.11, 10), color: p.cloth1, pos: [0, 0.2, 0] },
      { geom: new THREE.CylinderGeometry(0.052, 0.052, 0.018, 10), color: p.gold, pos: [0, 0.16, 0] },
      { geom: new THREE.SphereGeometry(0.04, 12, 8), color: p.cream, pos: [0, 0.29, 0] },
      { geom: new THREE.SphereGeometry(0.041, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2.4), color: p.white, pos: [0, 0.29, 0], rot: [-Math.PI / 2, 0, 0] },
      { geom: new THREE.BoxGeometry(0.07, 0.016, 0.004), color: p.gold, pos: [0, 0.3, -0.04] },
      { geom: new THREE.ConeGeometry(0.03, 0.08, 8), color: p.cloth1, pos: [-0.035, 0.345, 0], rot: [0, 0, 0.9] },
      { geom: new THREE.ConeGeometry(0.03, 0.08, 8), color: p.cream, pos: [0.035, 0.345, 0], rot: [0, 0, -0.9] },
      { geom: new THREE.SphereGeometry(0.012, 8, 6), color: p.gold, pos: [-0.07, 0.37, 0] },
      { geom: new THREE.SphereGeometry(0.012, 8, 6), color: p.gold, pos: [0.07, 0.37, 0] },
      { geom: new THREE.CylinderGeometry(0.011, 0.011, 0.1, 6), color: p.cloth1, pos: [-0.06, 0.2, -0.02], rot: [0.9, 0, 0.5] },
      { geom: new THREE.CylinderGeometry(0.011, 0.011, 0.1, 6), color: p.cloth1, pos: [0.06, 0.2, -0.02], rot: [0.9, 0, -0.5] },
      // round six: a ruff, buttons, cuffs and a sash
      { geom: new THREE.TorusGeometry(0.035, 0.012, 5, 14), color: p.white, pos: [0, 0.255, 0], rot: [Math.PI / 2, 0, 0] },
      ...[0.18, 0.21, 0.235].map(y => ({ geom: new THREE.SphereGeometry(0.006, 6, 4), color: p.gold, pos: [0, y, 0.045 - (y - 0.18) * 0.2] })),
      ...[-1, 1].map(s => ({ geom: new THREE.SphereGeometry(0.013, 8, 6), color: p.white, pos: [s * 0.085, 0.165, -0.05] })),
      { geom: new THREE.BoxGeometry(0.012, 0.1, 0.09), color: p.cloth2, pos: [0, 0.2, 0], rot: [0, 0, 0.7] },
    ]);
    const vmat = this.game.material(0, 'vertex');
    this.acro = new THREE.Group(); this.root.add(this.acro);
    this.acroBody = new THREE.Mesh(body, vmat); this.acro.add(this.acroBody);
    this.legs = [-1, 1].map(s => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.01, 0.15, 6).translate(0, -0.075, 0), this.game.material(p.dark, 'matte')); m.position.set(s * 0.02, 0.15, 0); this.acro.add(m); return m; });
    this.miniPole = new THREE.Mesh(merged([{ geom: new THREE.CylinderGeometry(0.005, 0.005, 0.46, 6), color: p.wood, rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.SphereGeometry(0.013, 8, 6), color: p.gold, pos: [-0.23, 0, 0] }, { geom: new THREE.SphereGeometry(0.013, 8, 6), color: p.gold, pos: [0.23, 0, 0] }]), vmat);
    this.miniPole.position.set(0, 0.2, -0.06); this.acro.add(this.miniPole);
    this.pole = new THREE.Mesh(merged([{ geom: new THREE.CylinderGeometry(0.014, 0.014, POLE_L, 10), color: p.wood, rot: [0, 0, Math.PI / 2] },
      ...[-1, 1].flatMap(s => [{ geom: new THREE.CylinderGeometry(0.019, 0.019, 0.13, 10), color: p.cloth1, pos: [s * HX, 0, 0], rot: [0, 0, Math.PI / 2] },
        { geom: new THREE.SphereGeometry(0.034, 12, 8), color: p.gold, pos: [s * POLE_L / 2, 0, 0] },
        // round six: gilt collars, a carved finial and a tassel at each end, a band in the middle
        ...[0.075, -0.075].map(d => ({ geom: new THREE.CylinderGeometry(0.021, 0.021, 0.012, 10), color: p.gold, pos: [s * HX + d, 0, 0], rot: [0, 0, Math.PI / 2] })),
        { geom: new THREE.ConeGeometry(0.02, 0.05, 10), color: p.gold, pos: [s * (POLE_L / 2 + 0.05), 0, 0], rot: [0, 0, -s * Math.PI / 2] },
        { geom: new THREE.CylinderGeometry(0.003, 0.003, 0.06, 4), color: p.gold, pos: [s * (POLE_L / 2 - 0.02), -0.05, 0] },
        { geom: new THREE.ConeGeometry(0.012, 0.04, 6), color: p.cloth1, pos: [s * (POLE_L / 2 - 0.02), -0.09, 0] },
        { geom: new THREE.CylinderGeometry(0.016, 0.016, 0.06, 10), color: p.trim, pos: [s * 0.12, 0, 0], rot: [0, 0, Math.PI / 2] }])]), vmat);
    this.root.add(this.pole);
    this.pennants = [[-0.13, ZF, YF + 0.5], [0.13, ZN, YN + 0.5]].map(([x, z, y]) => {
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.2, 3).rotateZ(-Math.PI / 2).translate(0.1, 0, 0).scale(1, 1, 0.25), this.game.material(p.cloth1, 'matte'));
      m.position.set(x, y, z); this.root.add(m); return m;
    });
    this.haze = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshBasicMaterial({ color: p.cream, transparent: true, opacity: 0, depthWrite: false }));
    this.root.add(this.haze);
    this.th = 0; this.om = 0; this.ua = 0; this.tTilt = 0; this.tShift = 0; this.grips = [null, null]; this.clock = -1; this.s = S0; this.fallT = -1;
    this.onStep(dt => this._step(dt));
    this._ropeDraw(0, true);
    this.decor();
  }

  // ---- round six: a garden pool in Saturn Gardens. The pool is raised onto the deck (water, kerb, lilies), the far
  // arch becomes two fluted columns carrying it with a masked keystone, urns and topiary line the pool, and behind the
  // far post a hedge garden with cypresses closes on a palazzo loggia. The pole's stand gets a gilt foot and cushions.
  decor() {
    const k = this.kit, p = this.pal, st = stone(p), midZ = (ZN + ZF) / 2, len = ZN - ZF;
    // the pool on the deck
    k.box(1.18, 0.02, len + 0.38, [0, 0.112, midZ], Col(this.game.theme.water || p.accent).multiplyScalar(0.95), { ground: false, shade: 0 });
    for (const s of [-1, 1]) { k.box(0.07, 0.07, len + 0.52, [s * 0.625, 0.135, midZ], tint(st, s + 1, 0.06), {}); k.box(1.32, 0.07, 0.07, [0, 0.135, midZ + s * (len / 2 + 0.225)], tint(st, s + 4, 0.06), {}); }
    for (const [x, z, r] of [[-0.45, ZN - 0.25, 0.06], [0.42, ZN - 0.7, 0.07], [-0.4, midZ, 0.05], [0.45, midZ - 0.4, 0.06], [-0.43, ZF + 0.35, 0.07]]) {
      k.cyl(r, r, 0.006, [x, 0.124, z], tint(Col(p.green).multiplyScalar(0.8), x * 10 + z, 0.15), { seg: 12, ground: false });
      k.cone(0.02, 0.03, [x + 0.015, 0.14, z], r > 0.06 ? p.pink : p.cream, { seg: 6, ground: false });
    }
    // the far arch, rebuilt as a Roman arch on fluted columns
    const az = ZF - 0.3;
    for (const sx of [-1, 1]) column(k, p, sx * 0.75, az, 0, 2.2, 0.055, sx + 3);
    k.torus(0.83, 0.02, [0, 2.2, az], p.gold, { arc: Math.PI, seg: 26, tseg: 4, ground: false });
    for (let i = 0; i < 11; i++) { const a = (i + 0.5) / 11 * Math.PI; k.box(0.12, 0.07, 0.07, [Math.cos(a) * 0.79, 2.2 + Math.sin(a) * 0.79, az - 0.04], i % 2 ? tint(st, i, 0.06) : tint(Col(p.red).lerp(Col(p.sand), 0.5), i, 0.1), { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    mask(k, p, [0, 3.06, az + 0.02], 0.08);
    swag(k, p, [-0.7, 2.25, az + 0.06], [0.7, 2.25, az + 0.06], 0.12, p.cloth1, 10);
    // urns and topiary along the pool
    for (const sx of [-1, 1]) {
      urn(k, p, sx * 0.86, 0.1, ZN - 0.45, 0.85, null, sx + 2);
      topiary(k, p, sx * 0.86, midZ - 0.25, sx + 5);
      urn(k, p, sx * 0.86, 0.1, ZF + 0.25, 0.85, [p.yellow, p.cream], sx + 8);
    }
    // the garden behind: hedges, cypresses, lanterns, and a palazzo loggia at the very back
    hedge(k, p, -1.2, -0.55, ZF - 0.55, 0.8, 0.3, 1); hedge(k, p, 0.55, 1.2, ZF - 0.55, 0.8, 0.3, 4);
    for (const sx of [-1, 1]) { cypress(k, p, sx * 0.48, ZF - 0.62, 1.9 + sx * 0.12, sx + 2); cypress(k, p, sx * 1.05, ZF - 0.75, 2.3, sx + 6); }
    palazzo(k, p, { w: 2.4, z: ZF - 0.85, h: 2.2, arches: 3, seed: 31 });
    // the pole's stand: a gilt foot ring, a velvet cushion on each hook, a gilt finial under the bar
    k.torus(0.19, 0.012, [0, 0.03, PZ], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, tseg: 4 });
    for (const y of [0.35, 0.7]) k.torus(0.03, 0.008, [0, y, PZ], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 12, tseg: 4 });
    for (const sx of [-1, 1]) { k.sphere(0.022, [sx * (HX + 0.09), PY - 0.06, PZ], p.gold, { seg: 8 }); k.box(0.05, 0.012, 0.07, [sx * HX, PY - 0.07, PZ], p.cloth1, {}); }
    for (const z of [ZN, ZF]) lantern(k, p, [0, (z === ZN ? YN : YF) - 0.06, z + (z === ZN ? 0.06 : -0.06)], 0.7);
  }
  makeItem() {   // the pole's two handle points (invisible): take one to start, like picking up a ball. Nothing is thrown.
    const t = this.kit.thing(new THREE.SphereGeometry(0.01, 4, 3), 0xffffff, [0, PY, PZ], { type: 'ball', r: 0.01 }, { mass: 0.05 });
    t.mesh.visible = false;
    return this.item(t, { kind: 'handle', tool: true, radius: 0.04 });
  }
  _buildTray() { return new THREE.Group(); }
  slotPos(i) { return this.kit.toWorld([i === 0 ? -HX : HX, PY + this.lift(), PZ]); }
  lift() { return clamp(this.fitY || 0, -0.08, 0.1); }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.clock = -1; this.ended = false; this.grips = [null, null]; this.base = null;
    this.th = 0; this.om = 0; this.ua = 0; this.tTilt = 0; this.tShift = 0; this.s = S0; this.fallT = -1; this.falls = 0;
    this.sumSq = 0; this.walkT = 0; this.maxLean = 0; this.gustN = 0; this.cueN = 0; this.buzz = 0; this.done = false; this.bow = 0;
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    this.detail = '';
  }

  // ------------------------------------------------------------------ the rope, the wind
  // the rope's middle line at s (0 near .. 1 far) and time t (booth-local); slack ropes sag and swing sideways
  ropeAt(s, t, out = new V3()) {
    const sl = this.L.slack, b = 4 * s * (1 - s);
    out.set(0, YN + (YF - YN) * s, ZN + (ZF - ZN) * s);
    if (sl) { out.y -= sl.sag * b; out.x = -sl.amp * b * Math.sin(2 * Math.PI * Math.max(0, t) / sl.period); }
    return out;
  }
  // the side push the swinging rope gives the acrobat (rad/s2): its feet are carried one way, its body leans the other
  pushAt(s, t) {
    const sl = this.L.slack; if (!sl || t < 0) return 0;
    const w = 2 * Math.PI / sl.period;
    return -sl.amp * 4 * s * (1 - s) * w * w * Math.sin(w * t) / 0.3;
  }
  gustAt(t) {
    let g = 0;
    for (const G0 of this.gustList) if (t > G0.t && t < G0.t + G0.dur) g += G0.dir * G0.a * Math.sin(Math.PI * (t - G0.t) / G0.dur) ** 2;
    return g;
  }

  // ------------------------------------------------------------------ hands: take the pole, tip it, slide it
  _hands() {
    for (const h of this.game.input.hands) {
      const g = this.grips[h.index];
      if (g) { if (!h.connected || h.up(g.btn) || this.state !== 'play') this._letGo(h); continue; }
      if (this.state !== 'play' || !h.connected || h.held || this.ended) continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn || (btn === 'trigger' && this.game.ui?.wants?.(h))) continue;
      const hp = h.holdPoint();
      let best = 0, bd = 0.15;
      for (const s of [-1, 1]) { if (this.grips.some(o => o && o.side === s)) continue; const d = hp.distanceTo(this.handleAt(s)); if (d < bd) { bd = d; best = s; } }
      if (!best) continue;
      this.grips[h.index] = { btn, side: best };
      this._rebase();
      h.pulse(0.3, 25);
      this.game.audio?.play('pick', { pos: hp });
      if (this.t0 < 0) {
        this.t0 = this.turnTime; this.clock = 0;
        this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, YN + 0.3, ZN]) });
        this.game.fx?.say?.('Go!', this.kit.toWorld([0, YN + 0.55, ZN - 0.2]));
      }
    }
  }
  _letGo(h) { this.grips[h.index] = null; this._rebase(); }
  _rebase() {
    this.base = { tilt: this.tTilt, shift: this.tShift, hands: this.game.input.hands.map(h => this.grips[h.index] ? { p: this.kit.toLocal(h.pos), q: h.quat.clone() } : null) };
  }
  // the pole's handle (world) on side s, where the pole is drawn now
  handleAt(s) { return this.kit.toWorld(this.poleC ? this.poleC.clone().addScaledVector(this.poleD, s * HX) : new V3(s * HX, PY + this.lift(), PZ)); }
  _wanted() {
    const hands = this.game.input.hands, B = this.base;
    const held = hands.filter(h => this.grips[h.index] && B?.hands[h.index]);
    if (!held.length) return null;
    const lp = h => this.kit.toLocal(h.pos), d = h => lp(h).sub(B.hands[h.index].p);
    const r = held.find(h => this.grips[h.index].side > 0), l = held.find(h => this.grips[h.index].side < 0);
    let tilt, shift;
    if (r && l) { tilt = B.tilt + Math.atan2(d(r).y - d(l).y, 2 * HX); shift = B.shift + (d(r).x + d(l).x) / 2; }
    else {   // one hand: the wrist's roll tips the pole about your hand
      const h = held[0], dq = this.invQ.clone().multiply(h.quat).multiply(B.hands[h.index].q.clone().invert()).multiply(this.rootQ);
      if (dq.w < 0) { dq.x = -dq.x; dq.y = -dq.y; dq.z = -dq.z; dq.w = -dq.w; }
      tilt = B.tilt + 2 * Math.atan2(dq.z, dq.w); shift = B.shift + d(h).x;
    }
    return { tilt: clamp(tilt, -MAXT, MAXT), shift: clamp(shift, -MAXS, MAXS) };
  }

  // ------------------------------------------------------------------ physics rate: the pole, the acrobat
  _step(dt) {
    const playing = this.state === 'play' && !this.ended && this.t0 >= 0;
    const w = playing ? this._wanted() : null;
    if (w) { this.tTilt = w.tilt; this.tShift = w.shift; }
    else { const e = Math.exp(-dt * 3); this.tTilt *= e; this.tShift *= e; }
    this.ua += (this.tTilt - KS * this.tShift - this.ua) * (1 - Math.exp(-dt / LAG));
    if (!playing) return;
    this.clock += dt;
    const t = this.clock;
    if (this.fallT >= 0) {
      this.fallT += dt;
      if (this.fallT >= FALL_BACK) { this.fallT = -1; this.th = 0; this.om = 0; }
      return;
    }
    if (t < START) return;
    const acc = A * Math.sin(this.th) - C * this.om - K * this.ua + this.gustAt(t) + this.pushAt(this.s, t) + 0.25 * Math.sin(2 * Math.PI * this.walkT / 1.1);
    this.om += acc * dt; this.th += this.om * dt;
    const lean = Math.abs(this.th), f = clamp((STOP - lean) / (STOP - SLOW), 0, 1);
    this.s += (S1 - S0) / WALK * f * dt;
    this.walkT += dt; this.sumSq += this.th * this.th * dt; this.maxLean = Math.max(this.maxLean, lean / DEG);
    if (lean > FALL) this._fall();
    else if (this.s >= S1) { this.s = S1; this._across(); }
  }
  _fall() {
    this.fallT = 0; this.fallDir = Math.sign(this.th) || 1; this.falls++;
    const at = this.kit.toWorld(this.ropeAt(this.s, this.clock));
    this.game.audio?.play('boing', { pos: at, strength: 0.6 });
    this.later(0.45, () => this.game.audio?.play('thunk', { pos: at, strength: 0.3 }));
    for (const h of this.game.input.hands) if (this.grips[h.index]) h.pulse(0.7, 120);
    this.log.push({ ev: 'fall', t: +this.clock.toFixed(2), s: +this.s.toFixed(2) });
    if (this.falls === 1 || this.falls % 3 === 0) this.game.fx?.say?.(this.falls === 1 ? 'Into the net! Up it climbs...' : 'Small moves, early!', at.clone().add(new V3(0, 0.45, 0)));
  }
  _score(across) {
    const prog = (this.s - S0) / (S1 - S0), rms = Math.sqrt(this.sumSq / Math.max(0.5, this.walkT)) / DEG;
    const steady = STEADY * prog * clamp((RMS_BAD - rms) / (RMS_BAD - RMS_GOOD), 0, 1);
    return { pts: Math.round(PROG * prog + (across ? ACROSS : 0) + steady - FALL_PTS * this.falls), rms };
  }
  _across() {
    this.ended = true; this.done = true;
    const at = this.kit.toWorld([0, YF + 0.45, ZF]), { pts, rms } = this._score(true);
    this.game.audio?.play('bell', { pos: at }); this.game.audio?.play('cheer', { pos: at });
    this.game.fx?.burst?.('confetti', at, this.pal.gold);
    for (const h of this.game.input.hands) if (this.grips[h.index]) h.pulse(0.8, 150);
    this.log.push({ ev: 'across', t: +this.clock.toFixed(2), falls: this.falls, max: +this.maxLean.toFixed(1), rms: +rms.toFixed(1) });
    if (!this.falls && this.maxLean <= this.L.ace) { this.makeAce(at); this.detail = `Across in ${this.clock.toFixed(1)} s, rock steady!`; }
    else {
      this.award(clamp(pts, 1, 99), 'across', at);
      this.detail = `Across in ${this.clock.toFixed(1)} s` + (this.falls ? `, ${this.falls} fall${this.falls > 1 ? 's' : ''}` : `, biggest wobble ${Math.round(this.maxLean)}°`);
    }
    this.later(1.6, () => this.clear());
  }
  _timeUp() {
    this.ended = true;
    const { pts } = this._score(false), pct = Math.round(100 * (this.s - S0) / (S1 - S0));
    this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, PY, PZ]) });
    if (pts > 0) this.award(Math.min(99, pts), `${pct}% across`, this.kit.toWorld([0, YN + 0.5, (ZN + ZF) / 2]));
    this.detail = `${pct}% of the way` + (this.falls ? `, ${this.falls} fall${this.falls > 1 ? 's' : ''}` : '');
    this.later(1.0, () => this.clear());
  }

  // ------------------------------------------------------------------ per frame: clock, cues, feel, drawing
  tick(dt) {
    if (this.state === 'play' && this.t0 >= 0 && !this.ended) {
      const t = this.clock;
      this.bar.scale.x = Math.max(0.001, 1 - t / ROUND);
      if (t > ROUND - 5) { this.barMat.color.set(Math.floor(t * 4) % 2 ? this.pal.red : this.pal.bulb); if (Math.floor(t) !== this._lastTick) { this._lastTick = Math.floor(t); this.game.audio?.play('tick', { pos: this.kit.toWorld([0, PY, PZ]) }); } }
      if (t >= ROUND) this._timeUp();
      // a gust's cue (a whoosh from its side) and its arrival (a nudge in your hands)
      const G0 = this.gustList[this.cueN];
      if (G0 && t > G0.t - CUE) { this.cueN++; this.game.audio?.play('whoosh', { pos: this.kit.toWorld([-G0.dir * 0.8, YN + 0.2, ZN - 0.8]), strength: 0.3 + 0.15 * G0.a }); }
      const G1 = this.gustList[this.gustN];
      if (G1 && t > G1.t) { this.gustN++; for (const h of this.game.input.hands) if (this.grips[h.index]) h.pulse(0.25, 40); }
      // the pole hums in your hands as it leans, stronger the further
      this.buzz += dt;
      if (this.buzz > 0.12 && this.fallT < 0) {
        this.buzz = 0;
        const lean = Math.abs(this.th) / DEG;
        if (lean > 5) for (const h of this.game.input.hands) { const g = this.grips[h.index]; if (g) h.pulse(Math.min(0.5, lean / 60) * (g.side === Math.sign(this.th) ? 1 : 0.5), 25); }
        if (lean > 15 && Math.floor(this.clock * 2) !== this._creak) { this._creak = Math.floor(this.clock * 2); this.game.audio?.play('creak', { pos: this.acro.getWorldPosition(new V3()), strength: 0.4 }); }
      }
    }
    this._draw(dt);
  }
  idleTick(dt) { this._draw(dt); }
  _draw(dt) {
    const t = this.state === 'play' && this.t0 >= 0 ? this.clock : this.game.phys.time, rt = this.clock;
    // your pole: between your hands, or resting on its hooks
    const hands = this.game.input.hands, held = hands.filter(h => this.grips[h.index]);
    this.poleD = new V3(Math.cos(this.tTilt), Math.sin(this.tTilt), 0);
    if (held.length === 2) this.poleC = held.reduce((c, h) => c.add(this.kit.toLocal(h.holdPoint())), new V3()).multiplyScalar(0.5);
    else if (held.length === 1) this.poleC = this.kit.toLocal(held[0].holdPoint()).addScaledVector(this.poleD, -this.grips[held[0].index].side * HX);
    else this.poleC = new V3(this.tShift, PY + this.lift(), PZ);
    this.pole.position.copy(this.poleC); this.pole.rotation.set(0, 0, this.tTilt);
    // the rope
    this._ropeDraw(this.L.slack ? Math.max(0, rt) : 0, false);
    // the acrobat: on the rope, leaning; in the net after a fall; a bow at the far post
    const p = this.ropeAt(this.s, Math.max(0, rt));
    let roll = -this.th, y = p.y, yaw = 0;
    if (this.fallT >= 0) {
      const f = this.fallT, down = clamp(f / 0.45, 0, 1), up = clamp((f - (FALL_BACK - 0.5)) / 0.5, 0, 1), k = down * (1 - up);
      y = p.y + (NET_Y + 0.03 - p.y) * k * k; roll = -this.fallDir * (FALL + (Math.PI / 2 - FALL) * k) * (1 - up);
    }
    if (this.done) { this.bow = Math.min(1, this.bow + (dt || 0) * 2); yaw = Math.PI * this.bow; }
    if (this.state !== 'play' || this.t0 < 0) roll = 0.03 * Math.sin(t * 1.3);
    this.acro.position.set(p.x, y, p.z); this.acro.rotation.set(0, yaw, roll);
    this.miniPole.rotation.set(0, 0, this.ua - roll);
    const step = this.walkT * Math.PI / 0.55 * (this.fallT < 0 && !this.done ? 1 : 0);
    this.legs.forEach((m, i) => { m.rotation.x = 0.35 * Math.sin(step + i * Math.PI); });
    // pennants stream with the wind coming (cue time ahead); a wisp of haze blows in from that side
    const ahead = this.t0 >= 0 && !this.ended ? this.gustAt(rt + CUE) : 0;
    this.pennants.forEach((m, i) => { m.rotation.set(0, (ahead >= 0 ? 0 : Math.PI) + 0.12 * Math.sin(t * 3 + i), -0.9 * (1 - clamp(Math.abs(ahead) / 2, 0, 0.85))); });
    const near = this.t0 >= 0 && !this.ended ? this.gustList.find(G0 => rt > G0.t - CUE && rt < G0.t + G0.dur) : null;
    if (near) { const k = clamp((rt - (near.t - CUE)) / (CUE + near.dur), 0, 1); this.haze.position.set(-near.dir * (0.9 - 0.9 * k), p.y + 0.15, p.z); this.haze.material.opacity = 0.22 * Math.sin(Math.PI * k); this.haze.visible = true; }
    else this.haze.visible = false;
  }
  _ropeDraw(t, force) {
    if (!force && !this.L.slack) return;
    const m = new THREE.Matrix4(), up = new V3(0, 1, 0), a = new V3(), b = new V3(), q = new Q(), sc = new V3();
    for (let i = 0; i < this.NSEG; i++) {
      this.ropeAt(i / this.NSEG, t, a); this.ropeAt((i + 1) / this.NSEG, t, b);
      const dir = b.clone().sub(a), l = dir.length();
      q.setFromUnitVectors(up, dir.normalize()); sc.set(1, l, 1);
      this.rope.setMatrixAt(i, m.compose(a, q, sc));
    }
    this.rope.instanceMatrix.needsUpdate = true;
  }
  busy() { return false; }
  aimTargets() { return []; }
  finish() { for (const h of this.game.input.hands) this.grips[h.index] = null; super.finish(); }

  // ------------------------------------------------------------------ a scripted player
  // Takes the pole (both ends if practised, one end and the wrist if not), then every frame looks at the acrobat (a
  // moment late, by skill) and tips the pole against its lean and how fast it is falling, with hands that can only move
  // so fast and shake a little. Better players also read the pennants and lean into a gust as it arrives.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), S = {};
    const form = clamp(skill + g() * FORM, 0.1, 1.1);                            // some turns go better than others
    for (const key in BOT) S[key] = Math.max(0, bySkill(form, BOT[key]));
    const ge = 1 + g() * S.gerr, kp = S.kp * ge, kd = S.kd * (1 + g() * S.gerr);
    const two = skill >= 0.45, main = this.side === -1 ? 'left' : 'right';
    const sides = two ? ['left', 'right'] : [main];
    const handAt = (s, h) => this.handleAt(s === 'left' ? -1 : 1).sub(h.holdOffset.clone().applyQuaternion(this.rootQ));
    await Promise.all(sides.map(s => d.move(s, handAt(s, d.hand(s)), 0.5, this.rootQ.clone())));
    for (const s of sides) await d.set(s, 'grip', 1);
    await d.wait(main, 0.1);
    const hands = sides.map(s => d.hand(s)), h0 = hands.map(h => ({ p: h.pos.clone(), q: h.quat.clone() }));
    const waves = [0, 1, 2].map(() => ({ f: 0.7 + rnd() * 2.5, ph: rnd() * 6.3 }));
    const shake = t => waves.reduce((s, w, i) => s + Math.sin(w.f * 6.283 * t + w.ph) / (i + 1.5), 0);
    const hist = [];
    let u = 0;
    await d.custom(main, (h, t, dt) => {
      if (!alive()) return true;
      hist.push({ t, th: this.th, om: this.om, fallen: this.fallT >= 0 });
      while (hist.length > 2 && hist[1].t <= t - S.delay) hist.shift();
      const o = hist[0], c = this.clock;
      let want = 0;
      if (!o.fallen && this.fallT < 0 && c >= START - 0.2) {
        want = (A * Math.sin(o.th) + kp * o.th + kd * o.om) / K;
        want += S.read * (this.gustAt(c + S.lead) + this.pushAt(this.s, c + S.lead)) / K;
      }
      want += shake(t) * S.tremor * DEG;
      u += clamp(want - u, -S.rate * dt, S.rate * dt);
      u = clamp(u, -MAXT, MAXT);
      hands.forEach((hh, i) => {
        if (two) { hh.pos.copy(h0[i].p); hh.pos.y += (sides[i] === 'left' ? -1 : 1) * HX * Math.tan(u); hh.quat.copy(h0[i].q); }
        else { hh.pos.copy(h0[i].p); hh.quat.copy(this.rootQ).multiply(rz(u)).multiply(this.invQ).multiply(h0[i].q); }
        hh.aimPos.copy(hh.pos); hh.aimQuat.copy(hh.quat);
      });
      return false;
    });
    for (const s of sides) await d.set(s, 'grip', 0);
  }
}

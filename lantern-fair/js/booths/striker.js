// HIGH STRIKER: a tall tower with a lantern puck on a track and a bell at the top. Grab the mallet and strike the pad
// on the lever in front of you; the puck flies up the track. Ring the bell and the big lantern on top lights up.
// Real-life trick: a real striker rewards a square, centred blow far more than raw strength (an off-centre hit loses
// most of its energy into the lever's frame), which is why small people with good aim can ring it.
// Here: the puck's height is (head speed x centredness x how straight down the blow is / V_FULL) squared, like the
// energy a real puck gets. A dead-centre, straight-down hit at V_FULL (7 m/s) rings it; 2 cm off needs ~18% more
// speed, 4 cm off ~70% more.
// The swing must stay small: the pad sits at waist height right in front, and the mallet reaches it from where you stand.
// Points: 3 swings, the best one counts, 99 x the height it reached (tiers are painted on the tower).
// ACE: ring the bell.
import { THREE, V3, Q, clamp, makeCanvas, FONT, hex, rrect } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const STAND = 0.45;                                   // you stand here on every line: the pad has to be in reach
const PAD = { x: 0, y: 0.74, z: STAND - 0.72, r: 0.11 };   // top centre of the striking pad, cushion radius
const HEAD_D = 0.36, HEAD_R = 0.066, HEAD_L = 0.16;   // mallet head: distance from the grip, radius, barrel length
const PIVOT_Z = -0.74, LEVER_Y = 0.66;                // lever pivot (the pad end dips, the tower end kicks the puck)
const TOWER_Z = -1.02, TRACK_Y0 = 0.86, TRACK_Y1 = 3.02, BELL_Y = 3.16, PUCK_Z = TOWER_Z + 0.12;
const V_FULL = 7.0;     // m/s of mallet head that rings the bell with a dead-centre, straight-down blow (headset: tune here)
const V_MIN = 1.4;      // slower is a tap, not a swing (no swing used)
const SWEET = 0.036;    // centredness falloff (m): 1 cm off keeps 96%, 3 cm 72%, 5 cm 50%
const SWINGS = 3;
const BOT = { v: [5.0, 6.35, 6.95], vSd: [0.9, 1.25, 0.5], aim: [0.035, 0.024, 0.012] };   // scripted players (see bot())
const TIERS = [[0, 'Sprout'], [0.14, 'Ladybug'], [0.28, 'Bumblebee'], [0.42, 'Bunny'], [0.57, 'Fox'], [0.71, 'Bear'], [0.85, 'Moose']];

const aimK = d => 0.42 + 0.58 * Math.exp(-((d / SWEET) ** 2));
const dirK = c => clamp(0.5 + 0.5 * c / 0.75, 0.5, 1);      // c = how straight down (1) the blow is
const tierOf = f => TIERS.filter(t => f >= t[0]).pop()[1];
const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const rx = a => new Q().setFromAxisAngle(new V3(1, 0, 0), a);
// a bot number by skill: linear between anchors at skill 0.25 (young kid), 0.6 (casual adult), 0.95 (practised)
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);

export default class HighStriker extends Booth {
  static info = {
    id: 'striker', name: 'High Striker', icon: 'bell',
    how: 'Grab the mallet and hit the pad: fast AND dead centre sends the lantern up.', ace: 'Ring the bell',
    items: 1, shell: false, wrap: 1.2,
    lines: { junior: STAND, regular: STAND, pro: STAND },
  };

  build() {
    const k = this.kit, p = this.pal;
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();

    // ---- a round stage, the player's mat, a low fence
    k.cyl(1.45, 1.5, 0.06, [0, 0.03, -0.55], p.floor, { collide: true, mat: 'wood', seg: 28, shade: 0.1 });
    k.cyl(0.42, 0.42, 0.012, [0, 0.066, STAND], p.cloth1, { seg: 24 });
    k.torus(0.42, 0.012, [0, 0.07, STAND], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 28 });
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.62 + i * 0.22);
      const x = Math.cos(a) * 1.42, z = -0.55 + Math.sin(a) * 1.42;
      k.cyl(0.025, 0.03, 0.5, [x, 0.3, z], p.post, { seg: 8 });
      k.sphere(0.035, [x, 0.57, z], i % 2 ? p.cloth1 : p.gold, { seg: 8 });
    }

    // ---- the tower: a post, a painted scale board with tier bands, two rails, the bell and the lantern
    const H = BELL_Y + 0.55;
    k.box(0.2, H, 0.14, [0, H / 2, TOWER_Z - 0.04], p.wall, { collide: true, mat: 'wood' });
    k.box(0.36, 0.18, 0.3, [0, 0.09, TOWER_Z], p.trim, { collide: true, mat: 'wood' });          // foot
    k.box(1.12, TRACK_Y1 - TRACK_Y0 + 0.16, 0.03, [0, (TRACK_Y0 + TRACK_Y1) / 2, TOWER_Z + 0.04], p.trim, {});
    const bands = [p.green, p.teal, p.blue, p.purple, p.pink, p.accent, p.red];
    for (let i = 0; i < TIERS.length; i++) {
      const f0 = TIERS[i][0], f1 = i + 1 < TIERS.length ? TIERS[i + 1][0] : 1;
      const y0 = TRACK_Y0 + f0 * (TRACK_Y1 - TRACK_Y0), y1 = TRACK_Y0 + f1 * (TRACK_Y1 - TRACK_Y0);
      k.box(1.06, (y1 - y0) - 0.012, 0.012, [0, (y0 + y1) / 2, TOWER_Z + 0.058], bands[i], { ground: false });
      k.box(1.1, 0.012, 0.016, [0, y0, TOWER_Z + 0.062], p.cream, { ground: false });            // tier line
    }
    k.box(1.06, 0.1, 0.012, [0, TRACK_Y1 + 0.05, TOWER_Z + 0.058], p.gold, { ground: false });
    // rails
    for (const s of [-1, 1]) k.cyl(0.009, 0.009, TRACK_Y1 - TRACK_Y0 + 0.2, [s * 0.06, (TRACK_Y0 + TRACK_Y1) / 2 + 0.05, PUCK_Z], p.metal, { seg: 8 });
    // chaser bulbs up both edges of the board
    for (let i = 0; i <= 16; i++) for (const s of [-1, 1]) k.sphere(0.019, [s * 0.56, TRACK_Y0 + i * (TRACK_Y1 - TRACK_Y0) / 16, TOWER_Z + 0.07], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    // bell bracket and the lantern's roof
    k.box(0.05, 0.05, 0.22, [0, BELL_Y + 0.17, TOWER_Z + 0.07], p.metal, {});
    k.cone(0.15, 0.12, [0, H + 0.33, TOWER_Z - 0.04], p.cloth1, { seg: 12 });
    k.sphere(0.03, [0, H + 0.41, TOWER_Z - 0.04], p.gold, { seg: 8 });
    k.cyl(0.11, 0.11, 0.02, [0, H + 0.02, TOWER_Z - 0.04], p.metal, { seg: 12 });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; k.cyl(0.008, 0.008, 0.26, [Math.cos(a) * 0.1, H + 0.15, TOWER_Z - 0.04 + Math.sin(a) * 0.1], p.metal, { seg: 6 }); }

    // ---- arch with the sign over the top, bulbs up the posts, the theme's finials
    const st = this.game.theme.style;
    for (const s of [-1, 1]) {
      k.cyl(0.05, 0.06, 4.75, [s * 0.78, 2.375, TOWER_Z], p.post, { collide: true, mat: 'wood', seg: 10 });
      if (st === 'gothic') { k.sphere(0.07, [s * 0.78, 4.82, TOWER_Z], p.metal, {}); k.cone(0.03, 0.18, [s * 0.78, 4.95, TOWER_Z], p.metal, {}); }
      else if (st === 'cloud') k.sphere(0.09, [s * 0.78, 4.82, TOWER_Z], p.gold, {});
      else k.cone(0.1, 0.26, [s * 0.78, 4.88, TOWER_Z], p.cloth1, { seg: 10 });
      for (let i = 0; i < 14; i++) k.sphere(0.02, [s * 0.78, 0.4 + i * 0.29, TOWER_Z + 0.06], i % 3 ? p.bulb : p.bulb2, { glow: true, seg: 6 });
    }
    k.box(1.62, 0.08, 0.1, [0, 4.22, TOWER_Z], p.trim, {});
    k.box(1.5, 0.5, 0.05, [0, 4.5, TOWER_Z + 0.02], p.trim, { ground: false });
    this.signAt = { pos: [0, 4.5, TOWER_Z + 0.05], w: 1.4, h: 0.42 };
    for (let i = 0; i <= 8; i++) k.sphere(0.022, [-0.75 + i * 0.1875, 4.17, TOWER_Z + 0.07], i % 2 ? p.bulb : p.bulb2, { glow: true, seg: 6 });

    // ---- lever stand: an A-frame at the pivot, a rubber stop under the pad end
    for (const s of [-1, 1]) k.box(0.03, LEVER_Y, 0.05, [s * 0.07, LEVER_Y / 2, PIVOT_Z], p.metal, { rot: [0, 0, s * 0.12] });
    k.cyl(0.02, 0.02, 0.18, [0, LEVER_Y, PIVOT_Z], p.metal, { rot: [0, 0, Math.PI / 2], seg: 8 });
    k.cyl(0.05, 0.06, PAD.y - 0.12, [PAD.x, (PAD.y - 0.12) / 2, PAD.z], p.post, { seg: 10 });
    k.cyl(0.055, 0.055, 0.03, [PAD.x, PAD.y - 0.11, PAD.z], p.dark, { seg: 12 });

    // ---- moving parts
    const mat = this.game.material(0, 'vertex');
    // the lever: beam from the pad to the tower foot, pad cushion with a bullseye (origin at the pivot)
    const padDz = PAD.z - PIVOT_Z, towDz = (TOWER_Z + 0.12) - PIVOT_Z;
    const beamLen = padDz - towDz;
    this.lever = k.thing(merged([
      { geom: new THREE.BoxGeometry(0.09, 0.05, beamLen), color: p.wood, pos: [0, 0, (padDz + towDz) / 2] },
      { geom: new THREE.CylinderGeometry(PAD.r, PAD.r * 1.04, 0.045, 28), color: p.red, pos: [0, PAD.y - LEVER_Y - 0.0225, padDz] },
      { geom: new THREE.CylinderGeometry(PAD.r * 0.72, PAD.r * 0.72, 0.047, 24), color: p.cream, pos: [0, PAD.y - LEVER_Y - 0.0225, padDz] },
      { geom: new THREE.CylinderGeometry(PAD.r * 0.42, PAD.r * 0.42, 0.049, 20), color: p.red, pos: [0, PAD.y - LEVER_Y - 0.0225, padDz] },
      { geom: new THREE.CylinderGeometry(PAD.r * 0.16, PAD.r * 0.16, 0.051, 16), color: p.gold, pos: [0, PAD.y - LEVER_Y - 0.0225, padDz] },
      { geom: new THREE.CylinderGeometry(0.06, 0.06, 0.04, 14), color: p.metal, pos: [0, 0.03, towDz + 0.04] },
    ]), mat, [0, LEVER_Y, PIVOT_Z], { type: 'box', hx: 0.05, hy: 0.03, hz: beamLen / 2, pos: new V3(0, 0, (padDz + towDz) / 2) }, { kind: 'kinematic' });

    // the puck: a little lantern that slides up the rails
    this.puck = k.thing(merged([
      { geom: new THREE.CylinderGeometry(0.05, 0.05, 0.07, 16), color: p.bulb, glow: true },
      { geom: new THREE.CylinderGeometry(0.058, 0.058, 0.018, 16), color: p.gold, pos: [0, 0.044, 0] },
      { geom: new THREE.CylinderGeometry(0.058, 0.058, 0.018, 16), color: p.gold, pos: [0, -0.044, 0] },
      { geom: new THREE.ConeGeometry(0.045, 0.04, 12), color: p.red, pos: [0, 0.072, 0] },
      { geom: new THREE.BoxGeometry(0.1, 0.012, 0.012), color: p.metal, pos: [0, 0, -0.03] },
    ]), mat, [0, TRACK_Y0, PUCK_Z], { type: 'cyl', r: 0.05, hh: 0.045 }, { kind: 'kinematic' });

    // the bell (origin at its hinge, so it can swing)
    this.bell = k.thing(merged([
      { geom: new THREE.LatheGeometry([[0, 0], [0.04, -0.01], [0.075, -0.06], [0.1, -0.15], [0.115, -0.17], [0, -0.17]].map(([r, y]) => new THREE.Vector2(r, y)), 20), color: p.gold },
      { geom: new THREE.SphereGeometry(0.025, 10, 8), color: p.metal, pos: [0, -0.17, 0] },
      { geom: new THREE.TorusGeometry(0.02, 0.006, 6, 12), color: p.metal, pos: [0, 0.01, 0] },
    ]), mat, [0, BELL_Y + 0.15, PUCK_Z], { type: 'ball', r: 0.09, pos: new V3(0, -0.1, 0) }, { kind: 'kinematic' });

    // the big lantern on top: it glows brighter the higher your best swing went, and blazes on a ring
    this.lanternMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 12), this.lanternMat);
    this.lantern.position.set(0, H + 0.15, TOWER_Z - 0.04);
    this.root.add(this.lantern);
    this._lanternGlow(0);

    this._labels();

    this.ringT = -1; this.levT = -1; this.puckAnim = null; this.prevHead = null;
    this.onStep(dt => this._step(dt));
  }

  // the tier names, painted on one canvas left of the track (browser only), ~9 cm letters so they read from the line
  _labels() {
    const span = TRACK_Y1 - TRACK_Y0 + 0.16, y0 = TRACK_Y0 - 0.08, w = 0.44;
    const W = 512, H = Math.round(W * span / w);
    const c = makeCanvas(W, H);
    if (!c) return;
    const p = this.pal, g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const at = f => H - ((TRACK_Y0 + f * (TRACK_Y1 - TRACK_Y0)) - y0) / span * H;
    for (let i = 0; i < TIERS.length; i++) {
      const f1 = i + 1 < TIERS.length ? TIERS[i + 1][0] : 1;
      const y = (at(TIERS[i][0]) + at(f1)) / 2;
      let px = 96; g.font = `600 ${px}px ${FONT}`;
      while (g.measureText(TIERS[i][1]).width > W - 70 && px > 40) { px -= 4; g.font = `600 ${px}px ${FONT}`; }
      g.fillStyle = hex(p.cream); rrect(g, 10, y - 66, W - 20, 132, 48); g.fill();
      g.fillStyle = hex(p.dark); g.fillText(TIERS[i][1], W / 2, y + 4);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, span), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
    m.position.set(-0.08 - w / 2, y0 + span / 2, TOWER_Z + 0.068);
    this.root.add(m);
  }

  makeItem() {
    const p = this.pal, hl = HEAD_D + 0.07;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.016, 0.019, hl, 10), color: p.wood, pos: [0, 0, 0.07 - hl / 2], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.022, 0.022, 0.12, 10), color: p.cloth1, pos: [0, 0, 0.01], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.025, 10, 8), color: p.trim, pos: [0, 0, 0.075] },
      { geom: new THREE.CylinderGeometry(HEAD_R, HEAD_R, HEAD_L, 20), color: p.wood, pos: [0, 0, -HEAD_D] },
      { geom: new THREE.CylinderGeometry(HEAD_R * 1.04, HEAD_R * 1.04, 0.03, 20), color: p.red, pos: [0, HEAD_L / 2 - 0.015, -HEAD_D] },
      { geom: new THREE.CylinderGeometry(HEAD_R * 1.04, HEAD_R * 1.04, 0.03, 20), color: p.red, pos: [0, -HEAD_L / 2 + 0.015, -HEAD_D] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, STAND - 0.1], [
      { type: 'capsule', r: 0.02, hh: hl / 2, pos: new V3(0, 0, 0.07 - hl / 2), quat: rx(Math.PI / 2) },
      { type: 'cyl', r: HEAD_R, hh: HEAD_L / 2, pos: new V3(0, 0, -HEAD_D) },
    ], { mat: 'wood', mass: 0.8 });
    this.tool = this.item(t, { kind: 'mallet', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.1 });
    return this.tool;
  }
  // the mallet stands on its handle above the tray, head up
  restQuat() { return this.kit.quatWorld([Math.PI / 2, 0, 0]); }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.08; return v; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.swings = 0; this.best = 0; this.bestPts = 0; this.rang = false;
    this.puckAnim = null; this.prevHead = null; this.heldSince = -1; this.lastTap = -9;
    this._lanternGlow(0);
    this._place(this.puck, 0, TRACK_Y0, PUCK_Z, null, true);
    this._place(this.lever, 0, LEVER_Y, PIVOT_Z, rx(0), true);
    this._place(this.bell, 0, BELL_Y + 0.15, PUCK_Z, rx(0), true);
    this.detail = '';
  }

  // ------------------------------------------------------------------ physics-rate logic
  _local(v) { return v.applyMatrix4(this.inv); }
  _place(thing, x, y, z, q = null, now = false) {
    const p = new V3(x, y, z).applyMatrix4(this.root.matrixWorld);
    const wq = this.rootQ.clone(); if (q) wq.multiply(q);
    if (now) { thing.body.setTranslation(p, true); thing.body.setRotation(wq, true); thing.obj.position.copy(p); thing.obj.quaternion.copy(wq); }
    else { thing.body.wakeUp(); thing.body.setNextKinematicTranslation(p); thing.body.setNextKinematicRotation(wq); }   // (a resting kinematic body falls asleep)
  }
  headLocal(out = new V3()) {
    const b = this.tool.body, t = b.translation(), r = b.rotation();
    return this._local(out.set(0, 0, -HEAD_D).applyQuaternion(new Q(r.x, r.y, r.z, r.w)).add(new V3(t.x, t.y, t.z)));
  }
  // Head velocity (booth-local) from the hand's pose this frame and last frame. The held body's own per-step motion
  // jitters between ~0.7x and ~1.7x of the hand speed at 72 fps / 120 Hz, so it is used for where, not how fast.
  headVel(out = new V3()) {
    const it = this.tool;
    const a = new V3(0, 0, -HEAD_D).applyQuaternion(it.to.q).add(it.to.p);
    const b = new V3(0, 0, -HEAD_D).applyQuaternion(it.from.q).add(it.from.p);
    return out.copy(a.sub(b)).multiplyScalar(1 / it.fdt).applyQuaternion(this.invQ);
  }
  canSwing() { return this.state === 'play' && !this.puckAnim && !this.rang && this.swings < SWINGS; }

  _step(dt) {
    const now = this.game.phys.time;
    // the mallet: look for the head coming down through the pad
    if (this.tool?.state === 'held') {
      if (this.heldSince < 0) this.heldSince = now;
      const cur = this.headLocal();
      const prev = this.prevHead;
      const plane = PAD.y + HEAD_R;
      if (prev && now - this.heldSince > 0.2 && prev.y > plane && cur.y <= plane && this.canSwing()) {
        const s = (prev.y - plane) / Math.max(1e-6, prev.y - cur.y);
        const hit = new V3().lerpVectors(prev, cur, s);
        const off = Math.hypot(hit.x - PAD.x, hit.z - PAD.z);
        if (off < PAD.r + HEAD_R * 0.6) this._strike(this.headVel(), off, hit);
      }
      this.prevHead = cur;
    } else { this.prevHead = null; this.heldSince = -1; }

    // lever dip
    if (this.levT >= 0) {
      this.levT += dt;
      const a = this.levT < 0.05 ? this.levT / 0.05 : Math.exp(-(this.levT - 0.05) * 9) * Math.cos((this.levT - 0.05) * 30);
      this._place(this.lever, 0, LEVER_Y, PIVOT_Z, rx(0.07 * a));
      if (this.levT > 0.8) { this.levT = -1; this._place(this.lever, 0, LEVER_Y, PIVOT_Z, rx(0)); }
    }
    // puck flight
    const pa = this.puckAnim;
    if (pa) {
      pa.t += dt;
      let y;
      if (pa.t < pa.up) { const u = pa.t / pa.up; y = TRACK_Y0 + pa.h * (1 - (1 - u) * (1 - u)); }
      else {
        if (!pa.peaked) { pa.peaked = true; this._peak(pa); }
        const u = Math.min(1, (pa.t - pa.up) / pa.down); y = TRACK_Y0 + pa.h * (1 - u * u);
        if (u >= 1 && !pa.landed) { pa.landed = true; this._landed(pa); }
      }
      this._place(this.puck, 0, y, PUCK_Z);
    }
    // bell swing
    if (this.ringT >= 0) {
      this.ringT += dt;
      this._place(this.bell, 0, BELL_Y + 0.15, PUCK_Z, rx(0.35 * Math.exp(-this.ringT * 1.6) * Math.sin(this.ringT * 13)));
      if (this.ringT > 4) { this.ringT = -1; this._place(this.bell, 0, BELL_Y + 0.15, PUCK_Z, rx(0)); }
    }
  }

  _strike(vel, off, at) {
    const v = vel.length();
    const now = this.game.phys.time;
    const wp = this.kit.toWorld(at);
    if (v < V_MIN) {
      if (now - this.lastTap > 1.5) { this.lastTap = now; this.game.fx?.say?.('Give it a real swing!', this.kit.toWorld([0, 1.5, PAD.z])); }
      this.game.audio?.play('thunk', { pos: wp, strength: 0.2 });
      return;
    }
    const down = clamp(-vel.y / v, 0, 1);
    const f = (v * aimK(off) * dirK(down) / V_FULL) ** 2;
    this.swings++;
    this.levT = 0;
    this.lastHit = { v: +v.toFixed(2), off: +(off * 100).toFixed(1), down: +down.toFixed(2), f: +f.toFixed(3) };
    this.log.push({ ev: 'strike', ...this.lastHit, t: this.turnTime });
    const rings = f >= 1;
    const h = rings ? (TRACK_Y1 - TRACK_Y0) : Math.max(0.06, f) * (TRACK_Y1 - TRACK_Y0);
    const up = 0.3 + 0.6 * Math.sqrt(h / (TRACK_Y1 - TRACK_Y0));
    this.puckAnim = { t: 0, h, up, down: rings ? up * 0.8 : up * 0.85, f: Math.min(f, 1), rings, peaked: false, landed: false };
    this.game.audio?.play('thunk', { pos: wp, strength: clamp(v / 8, 0.3, 1) });
    this.game.audio?.play('whoosh', { pos: this.kit.toWorld([0, TRACK_Y0 + 0.4, PUCK_Z]), strength: clamp(f, 0.2, 1) });
    this.game.fx?.burst?.('dust', wp, this.pal.cream);
    const hand = this.tool.hand;
    hand?.pulse(clamp(0.45 + v / 14, 0.5, 1), 70);
    if (off > SWEET * 1.3) this.later(0.25, () => this.game.fx?.say?.(off > PAD.r * 0.7 ? 'Off the edge! Aim for the gold' : 'Hit the gold dot for more', this.kit.toWorld([0.3, 1.3, PAD.z])));
  }

  _peak(pa) {
    const top = this.kit.toWorld([0, TRACK_Y0 + pa.h + 0.15, PUCK_Z + 0.1]);
    if (pa.rings) {
      this.rang = true; this.ringT = 0;
      this.game.audio?.play('bell', { pos: top, strength: 1 });
      this.game.fx?.burst?.('confetti', top, this.pal.gold);
      this._lanternGlow(1.4);
      for (const h of this.game.input.hands) h.pulse(0.9, 200);
      this.makeAce(top);
      this.detail = `Rang the bell on swing ${this.swings}`;
      return;
    }
    const pts = Math.max(1, Math.round(99 * pa.f));
    if (pts > this.bestPts) {
      this.award(pts - this.bestPts, `${tierOf(pa.f)}!`, top);
      this.bestPts = pts; this.best = pa.f;
      this._lanternGlow(this.best);
    } else this.game.fx?.say?.(`${tierOf(pa.f)}`, top);
    this.detail = `Best: ${tierOf(this.best)} (${Math.round(this.best * 100)}% of the way)`;
  }

  _landed(pa) {
    this.puckAnim = null;
    this._place(this.puck, 0, TRACK_Y0, PUCK_Z);
    this.game.audio?.play('thunk', { pos: this.kit.toWorld([0, TRACK_Y0, PUCK_Z]), strength: 0.3 });
    if (this.rang || this.swings >= SWINGS) this.clear();
    else this.game.fx?.say?.(`Swing ${this.swings + 1} of ${SWINGS}`, this.kit.toWorld([0, 1.6, PAD.z - 0.2]));
  }

  _lanternGlow(f) {
    const c = new THREE.Color(this.pal.dark).lerp(new THREE.Color(this.pal.bulb), clamp(0.25 + 0.6 * f, 0, 1));
    if (f > 1) c.set(this.pal.bulb2);
    this.lanternMat.color.copy(c);
  }

  // a dropped mallet goes back on the tray
  afterThrow(item) { if (item === this.tool) this.toTray(item); }
  tick() {
    if (this.tool.state === 'flying' && this.tool.position.y < this.root.position.y + 0.15) this.toTray(this.tool);
  }
  // when the turn ends the attendant takes the mallet back
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }

  aimTargets() { return [this.kit.toWorld([PAD.x, PAD.y, PAD.z])]; }

  // ------------------------------------------------------------------ a scripted player
  // Grabs the mallet, lifts it, and swings it down in an arc round the elbow, aiming for the gold dot. Head speed and aim
  // vary with skill (a young kid ~4.6 m/s and 4 cm off, a practised player ~7.1 m/s and 1 cm off).
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const side = this.side === -1 ? 'left' : 'right', sx = this.side === -1 ? -1 : 1;
    const g = gaussOf(rnd);
    // head speed (m/s): kids swing softer; casual adults swing hard but wide of the centre; practised players hit square
    const vMu = bySkill(skill, BOT.v), vSd = bySkill(skill, BOT.vSd), aimSd = bySkill(skill, BOT.aim);
    const ready = this.kit.toWorld([0.12 * sx, 1.25, STAND - 0.15]);
    await d.grab(side, this.tool, ready);
    await d.move(side, ready, 0.2, this.kit.quatWorld([0.9, 0, 0]));
    while (alive() && this.swings < SWINGS && !this.rang) {
      while (alive() && !this.canSwing()) await d.wait(side, 0.1);
      if (!alive()) break;
      await d.wait(side, 0.3 + rnd() * 0.5);
      const v = Math.max(1.8, vMu + vSd * g());
      await this.botSwing(d, side, v, PAD.x + aimSd * g(), PAD.z + aimSd * g(), skill, rnd);
      if (!alive()) break;
      await d.move(side, ready, 0.45, this.kit.quatWorld([0.9, 0, 0]));
    }
  }

  // One swing: the head travels a circle round a pivot (the elbow) and passes the aim point at speed v, tipped 20° down.
  async botSwing(d, side, v, ax, az, skill, rnd) {
    const aHit = -0.35 - (1 - skill) * 0.25 * rnd();   // kids hit with the mallet tipped further down (a glancing blow)
    const Rf = 0.3, Rh = Rf + HEAD_D, D = 1.0;
    const dir = a => new V3(0, Math.sin(a), -Math.cos(a));
    const T = new V3(ax, PAD.y + HEAD_R, az);
    const E = T.clone().addScaledVector(dir(aHit), -Rh);
    const pose = a => ({ p: this.kit.toWorld(E.clone().addScaledVector(dir(a), Rf)), q: this.rootQ.clone().multiply(rx(a)) });
    const a0 = aHit + D, w = v / Rh, dur = Math.PI * D / w;
    const s = pose(a0);
    await d.move(side, s.p, 0.5, s.q);
    await d.custom(side, (h, t) => {
      const k = Math.min(t, dur);
      const a = a0 - (w * dur / Math.PI) * (1 - Math.cos(Math.PI * k / dur));
      const ps = pose(a);
      h.pos.copy(ps.p); h.quat.copy(ps.q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return t >= dur + 0.04;
    });
  }
}

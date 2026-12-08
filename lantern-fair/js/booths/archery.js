// SUCTION-CUP ARCHERY: a toy bow and three suction-cup arrows at a painted round target.
// Hold the bow in one hand (grip). With the other hand take an arrow from the quiver, bring its end to the string (it
// clicks on), pull back and let go. The further you pull, the faster it flies: the string shows how far you have drawn.
// Real-life trick: archers aim with the bow hand and keep the drawing hand still at the same spot by the cheek every time,
// so every arrow gets the same power. Short draws drop low, so you aim a little higher.
// Flight: the fletching turns the arrow to face where it flies, with a little drag. The suction cup sticks only when it
// meets the smooth target face square enough and fast enough; anything else bounces off.
// Points per arrow: X 30, gold 25, red 18, blue 12, black 7, white 3. ACE: an arrow in the tiny X at the heart of the gold.
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged, Kit } from '../core/kit.js';
import { GROUP_HELD } from '../core/phys.js';
import { Booth, botNoise } from './base.js';
import { velForSpeed, assist } from '../core/throw.js';

const T_Z = -4.4, T_Y = 1.35;                                   // target face centre (booth-local)
const RINGS = [                                                 // outer radius, points, label, colour key
  [0.027, 30, 'X!', 'yellow'], [0.07, 25, 'gold', 'gold'], [0.14, 18, 'red', 'red'],
  [0.21, 12, 'blue', 'blue'], [0.28, 7, 'black', 'dark'], [0.35, 3, 'white', 'white'],
];
const FACE_R = 0.35;
const NOCK0 = new V3(0, 0.035, 0.09), REST = new V3(0, 0.035, -0.03), BRACE = 0.12;   // bow-local string and arrow rest
const TIP_TOP = new V3(0, 0.42, 0.075), TIP_BOT = new V3(0, -0.42, 0.075);
const MAX_DRAW = 0.5, MIN_DRAW = 0.07, V_MIN = 4, V_MAX = 15;   // draw (m past brace) -> arrow speed (m/s)
const ARROW_L = 0.71, NOCK_R = 0.11;                            // tip distance from the nock; how close the nock must come
const speedFor = draw => V_MIN + (V_MAX - V_MIN) * clamp(draw / MAX_DRAW, 0, 1);
const drawFor = speed => clamp((speed - V_MIN) / (V_MAX - V_MIN), 0, 1) * MAX_DRAW;
const lookQ = (dir, up = new V3(0, 1, 0)) => {
  const z = dir.clone().normalize().negate();
  let x = new V3().crossVectors(up, z); if (x.lengthSq() < 1e-8) x = new V3(1, 0, 0); x.normalize();
  const y = new V3().crossVectors(z, x);
  return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
};

export default class Archery extends Booth {
  static info = {
    id: 'archery', name: 'Suction-Cup Archery', icon: 'bow',
    how: 'Put an arrow on the string, pull back, let go.', ace: 'An arrow in the tiny X at the center',
    items: 3,                       // arrows; the bow is an extra item made in build() (a tool), the turn ends after the third arrow
    shell: { w: 3, d: 5 },
    settleMax: 5,
  };

  build() {
    const k = this.kit, p = this.pal;
    // the target: a painted round face on a straw boss, on an easel
    k.box(0.86, 0.86, 0.2, [0, T_Y, T_Z - 0.12], p.cream, { collide: true, mat: 'cloth' });
    k.box(0.9, 0.04, 0.22, [0, T_Y + 0.25, T_Z - 0.12], p.yellow, { collide: false });
    k.box(0.9, 0.04, 0.22, [0, T_Y - 0.25, T_Z - 0.12], p.yellow, { collide: false });
    for (let i = RINGS.length - 1; i >= 0; i--) {
      const [r, , , ck] = RINGS[i];
      k.cyl(r, r, 0.02, [0, T_Y, T_Z - 0.01 + (RINGS.length - 1 - i) * 0.0015], p[ck], { rot: [Math.PI / 2, 0, 0], seg: 40, collide: i === RINGS.length - 1, mat: 'plastic' });
    }
    // the X: a little cross in the middle
    for (const a of [Math.PI / 4, -Math.PI / 4]) k.box(0.03, 0.005, 0.003, [0, T_Y, T_Z + 0.012], p.dark, { rot: [0, 0, a], collide: false });
    // ring borders, so the colours read at a distance
    for (const [r] of RINGS.slice(1)) k.torus(r, 0.0025, [0, T_Y, T_Z + 0.011], p.dark, { seg: 48 });
    // easel legs
    for (const s of [-1, 1]) k.box(0.05, 1.5, 0.05, [s * 0.32, 0.75, T_Z - 0.2], p.post, { rot: [0.18, 0, s * 0.08], collide: true, mat: 'wood' });
    k.box(0.05, 1.3, 0.05, [0, 0.65, T_Z - 0.55], p.post, { rot: [-0.35, 0, 0], collide: false });
    // little flags on the boss corners and a lamp
    for (const s of [-1, 1]) {
      k.cyl(0.006, 0.006, 0.3, [s * 0.43, T_Y + 0.56, T_Z - 0.12], p.post, { seg: 6 });
      k.cone(0.06, 0.12, [s * 0.43 + s * 0.05, T_Y + 0.66, T_Z - 0.12], s > 0 ? p.cloth1 : p.accent, { rot: [0, 0, -s * Math.PI / 2], seg: 3 });
    }
    k.sphere(0.035, [0, T_Y + 0.52, T_Z - 0.05], p.bulb, { glow: true, seg: 8 });
    // hay bales either side of the target (a low one and a stack), with twine
    const bale = (x, y, z, ry) => {
      k.box(0.62, 0.36, 0.4, [x, y + 0.18, z], p.yellow, { rot: [0, ry, 0], collide: true, mat: 'cloth' });
      for (const o of [-0.17, 0.17]) k.box(0.025, 0.37, 0.41, [x + Math.cos(ry) * o, y + 0.18, z - Math.sin(ry) * o], p.wood, { rot: [0, ry, 0], collide: false });
    };
    bale(-0.95, 0.1, T_Z - 0.1, 0.12); bale(-0.95, 0.46, T_Z - 0.12, -0.08); bale(0.98, 0.1, T_Z - 0.05, -0.15);
    // strings of flags across the booth
    for (const z of [-1.7, -3.1]) {
      k.cyl(0.005, 0.005, 2.9, [0, 2.25, z], p.cream, { rot: [0, 0, Math.PI / 2], seg: 4 });
      for (let i = -6; i <= 6; i++) k.cone(0.045, 0.1, [i * 0.22, 2.19, z], [p.red, p.yellow, p.blue, p.green][(i + 6) % 4], { rot: [Math.PI, 0, 0], seg: 3 });
    }

    // a stand for the bow on the other side of the player (moved for each player's line and hand in setup())
    this.stand = new THREE.Group();
    const sk = new Kit(this.game, this.stand, this);
    sk.cyl(0.025, 0.03, 0.62, [0, 0.31, 0], p.post, { seg: 8 });
    sk.box(0.16, 0.03, 0.08, [0, 0.63, 0], p.wood);
    for (const s of [-1, 1]) sk.box(0.025, 0.07, 0.06, [s * 0.065, 0.67, 0], p.trim);
    sk.commit();
    this.root.add(this.stand);
    this.stand.position.copy(this.standLocal());

    this.arrows = [];
    this.nocked = null; this.nockHand = null; this.lastDraw = 0;
    // the bow is item 0 (the base makes the arrows after build(), so they follow it in this.items)
    this.items.push(this.makeBow());
    this.bow.index = 0;
    this.onStep(dt => this.flight(dt));
  }

  makeItem(i) { return this.makeArrow(i); }

  makeBow() {
    const p = this.pal;
    const limb = s => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new V3(0, s * 0.09, -0.005), new V3(0, s * 0.3, -0.085), TIP_TOP.clone().setY(s * TIP_TOP.y)), 10, 0.011, 6);
    const geo = merged([
      { geom: new THREE.BoxGeometry(0.03, 0.2, 0.04), color: p.wood },
      { geom: new THREE.CylinderGeometry(0.019, 0.019, 0.09, 10), color: p.cloth1, pos: [0, -0.025, 0.004] },
      { geom: new THREE.BoxGeometry(0.02, 0.012, 0.05), color: p.dark, pos: [0, 0.03, -0.015] },
      { geom: limb(1), color: p.trim }, { geom: limb(-1), color: p.trim },
      { geom: new THREE.SphereGeometry(0.014, 8, 6), color: p.gold, pos: TIP_TOP.toArray() },
      { geom: new THREE.SphereGeometry(0.014, 8, 6), color: p.gold, pos: TIP_BOT.toArray() },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, 1, 0], [{ type: 'ball', r: 0.012, pos: new V3(0, -0.1, 0.01) }], { mat: 'wood', mass: 0.5, kind: 'dynamic' });
    const bow = this.item(t, { kind: 'bow', tool: true, holdOffset: new V3(0, -0.005, -0.035), holdRot: [0, 0, 0], radius: 0.2 });
    // the string: two thin pieces from the limb tips to the nocking point, redrawn every frame
    const sg = new THREE.CylinderGeometry(0.0022, 0.0022, 1, 5); sg.translate(0, 0.5, 0);
    const sm = this.game.material(p.cream, 'matte');
    this.string = [new THREE.Mesh(sg, sm), new THREE.Mesh(sg, sm)];
    for (const s of this.string) t.mesh.add(s);
    this.bow = bow;
    this.drawString(null);
    return bow;
  }

  makeArrow(i) {
    const p = this.pal, fl = [p.yellow, p.blue, p.green][i % 3];
    // origin at the nock (the end you hold); the suction cup points down -Z
    const parts = [
      { geom: new THREE.CylinderGeometry(0.0045, 0.0045, 0.66, 8), color: p.white, pos: [0, 0, -0.35], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.02, 0.006, 0.026, 14), color: p.red, pos: [0, 0, -ARROW_L + 0.013], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.006, 0.006, 0.014, 8), color: p.dark, pos: [0, 0, -0.008], rot: [Math.PI / 2, 0, 0] },
    ];
    for (let k = 0; k < 3; k++) parts.push({ geom: new THREE.BoxGeometry(0.0014, 0.022, 0.07), color: k ? fl : p.white, pos: [Math.sin(k * 2.094) * 0.012, Math.cos(k * 2.094) * 0.012, -0.07], rot: [0, 0, -k * 2.094] });
    const shapes = [{ type: 'capsule', r: 0.014, hh: 0.33, pos: new V3(0, 0, -0.35), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }];
    const t = this.kit.thing(merged(parts), this.game.material(0, 'vertex'), [0, 1, 0], shapes, { mat: 'plastic', mass: 0.03, ccd: true, linDamp: 0, angDamp: 0.5 });
    const a = this.item(t, { kind: 'arrow', holdOffset: new V3(0, -0.01, -0.03), holdRot: [0, 0, 0], radius: 0.06 });
    a.stuck = false;
    this.arrows.push(a);
    return a;
  }

  // the quiver on the dominant side (the base's tray spot), the bow on its stand on the other side
  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this), p = this.pal;
    k.cyl(0.022, 0.028, 0.5, [0, 0.25, 0], p.post, { seg: 8 });
    k.cyl(0.075, 0.06, 0.55, [0, 0.74, 0], p.cloth1, { seg: 14 });
    k.cyl(0.08, 0.08, 0.03, [0, 1.0, 0], p.trim, { seg: 14 });
    k.cyl(0.078, 0.078, 0.03, [0, 0.55, 0], p.trim, { seg: 14 });
    k.commit();
    return g;
  }
  slotPos(i, n) {
    if (i === 0) {
      const sp = this.standLocal();
      return this.kit.toWorld([sp.x, sp.y + 0.82, sp.z]);
    }
    const a = (i - 1) / 3 * Math.PI * 2 + 0.5;
    return this.tray.localToWorld(new V3(Math.cos(a) * 0.03, 1.12 + (i - 1) * 0.015, Math.sin(a) * 0.03));
  }
  restQuat(it) {
    if (it?.kind === 'bow') return this.kit.quatWorld([0, 0, 0]);
    return this.kit.quatWorld([-Math.PI / 2 + 0.08, 0, 0]);   // standing in the quiver, nock up
  }
  standLocal() { const s = this.side || 1; return new V3(-s * 0.45, 0, this.line - 0.12); }

  setup() {
    this.items.forEach((it, i) => { it.index = i; });   // the bow is items[0]: keep each index equal to its place
    const sp = this.standLocal();
    this.stand.position.copy(sp); this.stand.updateMatrixWorld(true);
    this.bow.rest(this.slotPos(0, 4), this.restQuat(this.bow));
    for (const a of this.arrows) a.stuck = false;
    this.nocked = null; this.nockHand = null; this.lastDraw = 0;
    this.hits = [];
    this.drawString(null);
  }

  // ------------------------------------------------------------------ bow, nock, draw, release (per frame)
  bowPose() {
    const b = this.bow;
    if (b.state === 'held') return { p: b.to.p.clone(), q: b.to.q.clone() };
    return { p: b.position.clone(), q: b.quaternion.clone() };
  }
  nockWorld(h) { return new V3(0, -0.01, -0.03).applyQuaternion(h.quat).add(h.pos); }

  tick() {
    const bow = this.bow;
    // let go of the bow: it goes back on its stand
    if (bow.state === 'flying' || bow.state === 'done') {
      if (this.nocked) this.unnock();
      this.toTray(bow);
    }
    const bp = this.bowPose();
    const restW = REST.clone().applyQuaternion(bp.q).add(bp.p);
    if (this.nocked) {
      const a = this.nocked, h = this.nockHand;
      if (bow.state !== 'held' || !h?.connected || a.state !== 'nocked') { this.unnock(); this.drawString(null); return; }
      const nk = this.nockWorld(h);
      const along = restW.clone().sub(nk), dist = along.length();
      const f = dist > 1e-4 ? along.divideScalar(dist) : new V3(0, 0, -1).applyQuaternion(bp.q);
      const draw = clamp(dist - BRACE, 0, MAX_DRAW);
      if (h.up(h.holdBtn)) { this.loose(a, h, nk, f, draw); this.drawString(null); return; }
      // the arrow lies from your hand through the arrow rest
      const q = lookQ(f, new V3(0, 1, 0).applyQuaternion(bp.q));
      a.body.setTranslation({ x: nk.x, y: nk.y, z: nk.z }, true);
      a.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
      a.obj.position.copy(nk); a.obj.quaternion.copy(q);
      // feel the draw: a click every 5 cm, a creak near full
      const step = Math.floor(draw / 0.05);
      if (step > Math.floor(this.lastDraw / 0.05)) {
        h.pulse(0.12 + 0.5 * draw / MAX_DRAW, 14);
        if (draw > MAX_DRAW * 0.85 && this.lastDraw <= MAX_DRAW * 0.85) this.game.audio?.play('creak', { pos: restW, strength: 0.4 });
      }
      this.lastDraw = draw;
      this.drawString(nk);
      return;
    }
    // an arrow held in the other hand comes to the string: it clicks on
    if (bow.state === 'held') {
      const s0 = NOCK0.clone().applyQuaternion(bp.q).add(bp.p);
      for (const a of this.arrows) {
        if (a.state !== 'held' || !a.hand || a.hand === bow.hand) continue;
        if (this.nockWorld(a.hand).distanceTo(s0) < NOCK_R) {
          a.state = 'nocked'; this.nocked = a; this.nockHand = a.hand; this.lastDraw = 0;
          a.hand.pulse(0.4, 25);
          this.game.audio?.play('tick', { pos: s0 });
          break;
        }
      }
    }
    this.drawString(null);
  }
  idleTick() { this.drawString(null); }

  unnock() {
    const a = this.nocked;
    this.nocked = null; this.nockHand = null; this.lastDraw = 0;
    if (a && a.state === 'nocked') {
      if (a.hand?.held === a) { a.state = 'held'; a.from.p.copy(a.position); a.to.p.copy(a.position); }
      else this.toTray(a);
    }
  }

  // let the string go
  loose(a, h, nk, f, draw) {
    this.nocked = null; this.nockHand = null; this.lastDraw = 0;
    if (draw < MIN_DRAW) {
      // barely drawn: the arrow just slips off and goes back to the quiver
      h.held = null; h.holdBtn = null; a.hand = null;
      this.toTray(a);
      return;
    }
    let v = f.clone().multiplyScalar(speedFor(draw));
    const lvl = this.player?.settings?.assist || 'off';
    if (lvl !== 'off') v = assist(nk.clone().addScaledVector(f, ARROW_L), v, this.aimTargets(), lvl);
    const q = lookQ(v, new V3(0, 1, 0));
    this.launch(a, nk, v, q, f.clone().multiplyScalar(8));
    this.game.audio?.play('whoosh', { pos: nk, strength: clamp(v.length() / V_MAX, 0.3, 1) });
    h.pulse(0.6, 40);
    if (this.bow.hand) this.bow.hand.pulse(0.5, 60);
  }

  // the string: from each limb tip to the nocking point (bow-local)
  drawString(nockW) {
    const bp = this.bowPose();
    let n = NOCK0.clone();
    if (nockW) {
      n = nockW.clone().sub(bp.p).applyQuaternion(bp.q.clone().invert());
      if (n.z < NOCK0.z) n.z = NOCK0.z;
    }
    [TIP_TOP, TIP_BOT].forEach((tp, i) => {
      const m = this.string[i], d = n.clone().sub(tp), L = d.length();
      m.position.copy(tp);
      m.quaternion.setFromUnitVectors(new V3(0, 1, 0), d.divideScalar(L || 1));
      m.scale.set(1, L, 1);
    });
  }

  // ------------------------------------------------------------------ arrows in flight (120 Hz)
  flight(dt) {
    for (const a of this.arrows) {
      if (a.state !== 'flying' || a.stuck) continue;
      const b = a.body, lv = b.linvel();
      const v = new V3(lv.x, lv.y, lv.z), V = v.length();
      if (!Number.isFinite(V)) continue;
      const r = b.rotation(), q = new Q(r.x, r.y, r.z, r.w);
      let f = new V3(0, 0, -1).applyQuaternion(q);
      if (V > 0.8) {
        // fletching turns the arrow into the airflow
        const vd = v.clone().divideScalar(V), ang = f.angleTo(vd);
        if (ang > 1e-4) {
          const turn = Math.min(1, (1.8 * V * dt) / ang);
          q.premultiply(new Q().slerp(new Q().setFromUnitVectors(f, vd), turn)).normalize();
          b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
          f = new V3(0, 0, -1).applyQuaternion(q);
          const w = b.angvel(), roll = w.x * f.x + w.y * f.y + w.z * f.z;
          b.setAngvel({ x: f.x * roll, y: f.y * roll, z: f.z * roll }, true);
        }
        v.multiplyScalar(1 - 0.004 * V * dt);
        b.setLinvel({ x: v.x, y: v.y, z: v.z }, true);
      }
      const c = b.translation();
      const tip0 = new V3(c.x, c.y, c.z).addScaledVector(f, ARROW_L), tip1 = tip0.clone().addScaledVector(v, dt);
      const l0 = this.kit.toLocal(tip0), l1 = this.kit.toLocal(tip1);
      if (l0.z < T_Z - 0.01 || l1.z > T_Z + 0.025 || l0.z - l1.z < 1e-5) continue;
      const s = (l0.z - (T_Z + 0.012)) / (l0.z - l1.z), at = l0.clone().lerp(l1, s);
      const rr = Math.hypot(at.x, at.y - T_Y);
      if (rr > FACE_R) continue;
      const square = -this.kit.toLocal(tip0.clone().add(f)).sub(l0).z;
      if (V < 2.5 || square < 0.55) continue;        // glancing or weak: the cup won't grip, it bounces
      // it sticks: cup flat on the face
      const atW = this.kit.toWorld(at), pos = atW.clone().addScaledVector(f, -ARROW_L);
      b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      b.setBodyType(2, true);
      b.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
      a.stuck = true;
      a._groups(GROUP_HELD);   // a stuck one no longer bumps later throws (kinder than real life)
      this.game.audio?.play('thunk', { pos: atW, strength: clamp(V / 12, 0.3, 1) });
      this.scoreHit(a, rr, atW);
    }
  }

  scoreHit(a, rr, atW) {
    const ring = RINGS.findIndex(([r]) => rr <= r);
    if (ring < 0) return;
    const [, pts, label] = RINGS[ring];
    this.hits.push(label);
    const pop = atW.clone().add(new V3(0, 0.22, 0.1));
    this.award(pts, label, pop);
    if (ring === 0) { this.makeAce(pop); this.game.fx?.burst?.('confetti', atW, this.pal.gold); }
    else if (ring === 1) this.game.fx?.burst?.('sparkle', atW, this.pal.gold);
  }

  afterThrow(item, n) {
    if (item.kind !== 'arrow') return;
    if (!item.stuck) this.hits.push('miss');
    this.detail = this.hits.join(', ');
    if (this.ace) this.clear();
    else if (this.used >= this.info.items && !this.arrows.some(a => a.state === 'flying' || a.state === 'nocked')) this.clear();
  }

  aimTargets() { return [this.kit.toWorld([0, T_Y, T_Z])]; }

  // ------------------------------------------------------------------ a scripted archer, both hands through the driver
  // Picks up the bow, points it, takes an arrow, nocks it on the string, draws back to an anchor and lets go.
  // Aim error and draw length vary with skill; small children draw less (so they must aim higher).
  async bot(d, skill, rnd) {
    const sx = this.side || 1;
    const drawSide = sx === -1 ? 'left' : 'right', bowSide = drawSide === 'left' ? 'right' : 'left';
    const dh = d.hand(drawSide);
    const bowAt = this.kit.toWorld([-sx * 0.05, 1.45, this.line - 0.52]);
    await d.grab(bowSide, this.bow, bowAt);
    const target = this.kit.toWorld([0, T_Y, T_Z]);
    while (this.state === 'play' && this.used < this.info.items) {
      const arrow = this.arrows.find(a => a.state === 'rest');
      if (!arrow) { await d.wait(drawSide, 0.2); continue; }
      // where it should go: speed for the planned draw, then the launch direction for that speed
      const plan = MAX_DRAW * clamp(0.7 + 0.22 * skill, 0, 0.95);
      const bowQ = this.bowAim(bowAt, target, plan);
      const v0 = this.solve(bowAt, bowQ, target, plan);
      const v = botNoise(v0, skill, rnd);
      const draw = drawFor(v.length()), dir = v.clone().normalize();
      const q = lookQ(dir);
      const restW = this.restFor(bowAt, q);
      // point the bow, take an arrow, bring it to the string, draw, hold, let go
      await d.move(bowSide, bowAt, 0.25, q);
      await d.grab(drawSide, arrow, this.kit.toWorld([sx * 0.25, 1.25, this.line - 0.1]));
      const toHand = n => n.clone().sub(new V3(0, -0.01, -0.03).applyQuaternion(dh.quat));
      await d.move(drawSide, toHand(restW.clone().addScaledVector(dir, -(BRACE + 0.03))), 0.45);
      if (this.nocked) {
        await d.move(drawSide, toHand(restW.clone().addScaledVector(dir, -(BRACE + draw))), 0.75 + rnd() * 0.3);
        await d.wait(drawSide, 0.25 + rnd() * 0.35);
      }
      await d.set(drawSide, 'grip', 0);
      await d.wait(drawSide, 0.15);
      await d.move(drawSide, this.kit.toWorld([sx * 0.25, 1.15, this.line]), 0.25);
      await this.botWaitSettled(d);
    }
    await d.set(bowSide, 'grip', 0);
  }
  // the bow hand's orientation for an aim (one refinement step is plenty)
  bowAim(bowAt, target, draw) {
    let q = lookQ(target.clone().sub(bowAt));
    for (let k = 0; k < 2; k++) q = lookQ(this.solve(bowAt, q, target, draw));
    return q;
  }
  restFor(handPos, q) { return this.bow.holdOffset.clone().add(REST).applyQuaternion(q).add(handPos); }
  // the launch velocity that puts the cup on the target for this draw: aim at a point, fly the arrow in your head, move the
  // aim point by the miss, repeat (what a person does over a few practice shots)
  solve(handPos, q, target, draw) {
    const restW = this.restFor(handPos, q), S = speedFor(draw);
    const aim = target.clone();
    let dir = target.clone().sub(restW).normalize(), v = dir.clone().multiplyScalar(S);
    for (let k = 0; k < 4; k++) {
      const tip = restW.clone().addScaledVector(dir, ARROW_L - BRACE - draw);
      v = velForSpeed(tip, aim, S) || dir.clone().multiplyScalar(S);
      dir = v.clone().normalize();
      const hit = this.predict(restW.clone().addScaledVector(dir, -(BRACE + draw)), v);
      if (!hit) break;
      aim.add(target.clone().sub(hit));
    }
    return v;
  }
  // the same flight as flight(): gravity, drag, the arrow turning into the airflow. Returns where the cup meets the face.
  predict(nk, v0) {
    const p = nk.clone(), v = v0.clone(), f = v0.clone().normalize(), dt = 1 / 120;
    for (let i = 0; i < 240; i++) {
      const V = v.length(), vd = v.clone().divideScalar(V), ang = f.angleTo(vd);
      if (ang > 1e-4) f.applyQuaternion(new Q().slerp(new Q().setFromUnitVectors(f, vd), Math.min(1, 1.8 * V * dt / ang))).normalize();
      v.multiplyScalar(1 - 0.004 * V * dt);
      v.y -= 9.81 * dt;
      p.addScaledVector(v, dt);
      const tip = p.clone().addScaledVector(f, ARROW_L);
      if (this.kit.toLocal(tip).z <= T_Z + 0.012) return tip;
    }
    return null;
  }
}

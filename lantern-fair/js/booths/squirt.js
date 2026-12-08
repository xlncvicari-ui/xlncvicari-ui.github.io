// SQUIRT RACE: a water pistol and a big friendly lantern-fish with its mouth open. Squeeze the grip to pick up the
// pistol; after "Ready, set, GO!" hold the trigger and keep the stream in the fish's mouth. The water runs into a glass
// column beside it and floats a paper boat up to the top. Beat the clock (other players later).
// Real-life trick: the stream arcs, so you aim a little above the mouth, then hold dead still; the winners watch where
// the water lands and nudge, instead of sweeping the stream around.
// Here: the water is ~90 droplets a second at 9.5 m/s from the nozzle (plus the pistol's own motion), each flying a
// real arc; a droplet that passes through the mouth opening fills the column. A perfect stream fills it in 5.5 s.
// Points: by finish time, 99 x (6.9 s / your time) to the power 2.6 (8 s about 67, 10 s about 38, 12 s about 24); not
// full after 30 s: up to 35 for how full it got. Releasing the trigger early never costs anything but time.
// ACE: fill it in 6.9 s or less (a perfect stream from GO takes 5.5 s).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';

const FISH = { x: 0, y: 1.38, z: -2.5 };              // centre of the mouth opening (it faces you, +z)
const MOUTH_R = 0.05, FACE_R = 0.3;                    // the opening, the fish's face
const COL = { x: 0.62, z: -2.45, y0: 0.55, h: 1.35, r: 0.11 };   // the glass column with the boat
const V_WATER = 9.5, RATE = 90, SPREAD = 0.008;        // m/s, droplets per second, cone half-width (rad)
const FILL_N = Math.round(RATE * 5.5);                 // droplets in the mouth to fill the column (a perfect 5.5 s)
const T_ACE = 6.9, LIMIT = 30, COUNT = 1.8, CURVE = 2.6;           // ace time, time limit, ready-set-go length (s)
const POOL = 150, DROP_R = 0.0075;
const GUN_PITCH = -0.3;                                // barrel tipped down from the grip's forward axis (headset: tune)
const NOZZLE = new V3(0, 0.045, -0.16);                // in the pistol's own frame (barrel along -z)

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
const rx = a => new Q().setFromAxisAngle(new V3(1, 0, 0), a);
// scripted players: first-aim error (rad), hand shake (rad, varies turn to turn x0.45 to x1.55), how fast they correct
// toward where the water lands (1/s), reaction to GO (s)
const BOT = { bias: [0.045, 0.025, 0.022], shake: [0.02, 0.013, 0.0075], fix: [1.0, 2.2, 3.5], react: [0.55, 0.38, 0.25] };

export default class SquirtRace extends Booth {
  static info = {
    id: 'squirt', name: 'Squirt Race', icon: 'water',
    how: 'Pick up the water pistol. On GO, hold the trigger and keep the water in the fish\'s mouth!', ace: `Float the boat to the top in ${T_ACE} s`,
    items: 1, shell: { w: 2.6, d: 3.0 }, wrap: 1.4,
  };

  build() {
    const k = this.kit, p = this.pal;
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();

    // ---- the lantern-fish: a round body, fins, a tail, big eyes, the open mouth, a lure with a lantern
    const fz = FISH.z - 0.33;          // body centre: its face sits just behind the mouth's lips
    k.sphere(0.36, [FISH.x, FISH.y + 0.05, fz], p.teal, { seg: 24, scale: [1, 0.9, 0.85], collide: true, mat: 'plastic' });
    k.sphere(0.27, [FISH.x, FISH.y - 0.06, fz + 0.09], p.cream, { seg: 20, scale: [0.9, 0.7, 0.8] });
    for (const s of [-1, 1]) {
      k.cone(0.12, 0.22, [s * 0.38, FISH.y - 0.02, fz], p.accent, { rot: [0, 0, -s * 1.9], seg: 4 });
      k.sphere(0.075, [s * 0.14, FISH.y + 0.2, FISH.z + 0.02], p.white, { seg: 14 });
      k.sphere(0.042, [s * 0.14, FISH.y + 0.2, FISH.z + 0.08], p.dark, { seg: 10 });
      k.sphere(0.014, [s * 0.125, FISH.y + 0.225, FISH.z + 0.115], p.white, { seg: 6, glow: true });
      k.sphere(0.035, [s * 0.2, FISH.y + 0.05, FISH.z - 0.045], p.pink, { seg: 8, scale: [1, 0.6, 0.5] });
    }
    k.cone(0.2, 0.28, [FISH.x, FISH.y + 0.05, fz - 0.42], p.accent, { rot: [-Math.PI / 2, 0, 0], seg: 4 });
    k.torus(MOUTH_R + 0.022, 0.024, [FISH.x, FISH.y, FISH.z + 0.01], p.red, { seg: 24 });
    k.cyl(MOUTH_R + 0.005, MOUTH_R + 0.005, 0.04, [FISH.x, FISH.y, FISH.z - 0.01], p.dark, { rot: [Math.PI / 2, 0, 0], seg: 20 });
    // the lure: an arching stalk over the head, a lantern at the end that glows brighter as the column fills
    const stalk = [[0, 0.33, -0.25], [0, 0.45, -0.12], [0, 0.5, 0.02], [0, 0.47, 0.13]];
    for (let i = 0; i < stalk.length - 1; i++) {
      const a = new V3(...stalk[i]).add(new V3(FISH.x, FISH.y, FISH.z)), b = new V3(...stalk[i + 1]).add(new V3(FISH.x, FISH.y, FISH.z));
      const mid = a.clone().add(b).multiplyScalar(0.5), d = b.clone().sub(a);
      const q = new Q().setFromUnitVectors(new V3(0, 1, 0), d.clone().normalize()), e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
      k.cyl(0.012, 0.012, d.length(), mid.toArray(), p.dark, { rot: [e.x, e.y, e.z], seg: 6 });
    }
    this.lureMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.lure = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), this.lureMat);
    this.lure.position.set(FISH.x, FISH.y + 0.42, FISH.z + 0.13);
    this.root.add(this.lure);
    k.cone(0.045, 0.04, [FISH.x, FISH.y + 0.49, FISH.z + 0.13], p.cloth1, { seg: 8 });
    // a stand under the fish, a pipe from its back to the column
    k.cyl(0.05, 0.08, FISH.y - 0.25, [FISH.x, (FISH.y - 0.25) / 2, fz], p.post, { seg: 10, collide: true, mat: 'wood' });
    k.cyl(0.025, 0.025, COL.x - 0.2, [COL.x / 2 + 0.1, FISH.y - 0.25, fz + 0.05], p.metal, { rot: [0, 0, Math.PI / 2], seg: 8 });
    k.cyl(0.025, 0.025, FISH.y - 0.25 - COL.y0 + 0.05, [COL.x, (FISH.y - 0.25 + COL.y0) / 2, fz + 0.05], p.metal, { seg: 8 });

    // ---- the glass column, its finish flag and bell
    k.cyl(COL.r + 0.03, COL.r + 0.04, 0.08, [COL.x, COL.y0 - 0.04, COL.z], p.trim, { seg: 18, collide: true, mat: 'wood' });
    k.cyl(0.03, 0.04, COL.y0 - 0.08, [COL.x, (COL.y0 - 0.08) / 2, COL.z], p.post, { seg: 10 });
    k.torus(COL.r + 0.012, 0.012, [COL.x, COL.y0 + COL.h, COL.z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20 });
    for (let i = 1; i < 5; i++) k.box(0.05, 0.008, 0.008, [COL.x - COL.r - 0.01, COL.y0 + COL.h * i / 5, COL.z + 0.03], p.white, {});
    k.cyl(0.006, 0.006, 0.4, [COL.x + COL.r + 0.03, COL.y0 + COL.h + 0.2, COL.z], p.metal, { seg: 6 });
    k.box(0.16, 0.1, 0.006, [COL.x + COL.r + 0.115, COL.y0 + COL.h + 0.34, COL.z], p.red, {});
    k.lathe([[0, 0], [0.03, -0.005], [0.05, -0.05], [0.055, -0.06], [0, -0.06]], [COL.x, COL.y0 + COL.h + 0.17, COL.z], p.gold, { seg: 14 });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(COL.r, COL.r, COL.h, 20, 1, true),
      new THREE.MeshPhongMaterial({ color: p.glass, shininess: 110, specular: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }));
    glass.position.set(COL.x, COL.y0 + COL.h / 2, COL.z);
    this.root.add(glass);
    this.waterMat = new THREE.MeshLambertMaterial({ color: p.blue, transparent: true, opacity: 0.92 });
    this.water = new THREE.Mesh(new THREE.CylinderGeometry(COL.r - 0.006, COL.r - 0.006, 1, 18).translate(0, 0.5, 0), this.waterMat);
    this.water.position.set(COL.x, COL.y0, COL.z);
    this.root.add(this.water);
    // a splash board behind the fish, bubbles on the back wall
    k.box(1.4, 1.1, 0.04, [0, 1.35, -2.95], p.blue, { collide: true, mat: 'wood' });
    for (const [x, y, r] of [[-0.55, 1.7, 0.05], [-0.45, 1.85, 0.03], [0.5, 1.15, 0.04], [-0.6, 1.05, 0.035], [0.35, 1.8, 0.03]]) k.torus(r, 0.006, [x, y, -2.92], p.white, { seg: 12 });

    // ---- the paper boat (rides the water up the column)
    const boatGeo = merged([
      { geom: new THREE.CylinderGeometry(0.07, 0.04, 0.035, 4, 1), color: p.white, scale: [1, 1, 0.45], rot: [0, Math.PI / 4, 0], pos: [0, 0.017, 0] },
      { geom: new THREE.ConeGeometry(0.045, 0.06, 4), color: p.cream, pos: [0, 0.064, 0], scale: [1, 1, 0.25], rot: [0, Math.PI / 4, 0] },
      { geom: new THREE.CylinderGeometry(0.003, 0.003, 0.08, 4), color: p.dark, pos: [0, 0.08, 0] },
      { geom: new THREE.BoxGeometry(0.04, 0.025, 0.003), color: p.red, pos: [0.02, 0.11, 0] },
    ]);
    this.boat = k.thing(boatGeo, this.game.material(0, 'vertex'), [COL.x, COL.y0, COL.z], { type: 'box', hx: 0.06, hy: 0.02, hz: 0.03, pos: new V3(0, 0.02, 0) }, { kind: 'kinematic' });

    // ---- the water stream: a pool of droplets drawn as one instanced mesh
    this.drops = Array.from({ length: POOL }, () => ({ p: new V3(), v: new V3(), on: false }));
    this.dropMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(DROP_R, 6, 4), new THREE.MeshLambertMaterial({ color: p.glass }), POOL);
    this.dropMesh.frustumCulled = false;
    this.root.add(this.dropMesh);
    this.next = 0; this.emit = 0; this.spray = 0;

    this.fill = 0; this.hits = []; this.hitN = 0; this.lastFx = 0;
    this.onStep(dt => this._step(dt));
    this._show();
  }

  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.BoxGeometry(0.034, 0.1, 0.042), color: p.blue, pos: [0, -0.035, 0.012], rot: [-0.25, 0, 0] },
      { geom: new THREE.BoxGeometry(0.044, 0.05, 0.15), color: p.blue, pos: [0, 0.03, -0.045] },
      { geom: new THREE.CylinderGeometry(0.012, 0.016, 0.06, 10), color: p.yellow, pos: [0, 0.045, -0.13], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.032, 0.032, 0.07, 14), color: p.yellow, pos: [0, 0.085, -0.02], rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.CylinderGeometry(0.008, 0.008, 0.022, 8), color: p.red, pos: [0, 0.125, -0.02] },
      { geom: new THREE.BoxGeometry(0.01, 0.03, 0.012), color: p.red, pos: [0, -0.01, -0.035], rot: [0.3, 0, 0] },
      { geom: new THREE.TorusGeometry(0.022, 0.004, 4, 12, Math.PI), color: p.blue, pos: [0, -0.012, -0.03], rot: [0, Math.PI / 2, Math.PI] },
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, 0.5], [
      { type: 'box', hx: 0.022, hy: 0.05, hz: 0.022, pos: new V3(0, -0.035, 0.012) },
      { type: 'box', hx: 0.022, hy: 0.025, hz: 0.075, pos: new V3(0, 0.03, -0.045) },
    ], { mat: 'plastic', mass: 0.3 });
    this.tool = this.item(t, { kind: 'pistol', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [GUN_PITCH, 0, 0], radius: 0.08 });
    return this.tool;
  }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.05; return v; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.fill = 0; this.inN = 0; this.goAt = -1; this.tGo = -1; this.doneT = -1; this.ended = false; this.countBeats = 0;
    this.hits.length = 0; this.hitN = 0; this.shot = 0;
    for (const d of this.drops) d.on = false;
    this._show();
    this.detail = '';
  }
  get raceTime() { return this.tGo < 0 ? -1 : this.turnTime - this.tGo; }

  // ------------------------------------------------------------------ the pistol
  nozzle(out = new V3()) {      // booth-local nozzle position and barrel direction, from the held pose this physics step
    const it = this.tool;
    const a = it.state === 'held' ? clamp(1 - (this.game.phys.acc - 1 / 120) / Math.max(1e-3, it.fdt), 0, 1) : 1;
    const p = it.state === 'held' ? new V3().lerpVectors(it.from.p, it.to.p, a) : it.position.clone();
    const q = it.state === 'held' ? new Q().slerpQuaternions(it.from.q, it.to.q, a) : it.quaternion.clone();
    out.copy(NOZZLE).applyQuaternion(q).add(p).applyMatrix4(this.inv);
    const dir = new V3(0, 0, -1).applyQuaternion(q).applyQuaternion(this.invQ);
    return { p: out, dir, q };
  }
  nozzleVel() {
    const it = this.tool;
    if (it.state !== 'held') return new V3();
    const a = NOZZLE.clone().applyQuaternion(it.to.q).add(it.to.p), b = NOZZLE.clone().applyQuaternion(it.from.q).add(it.from.p);
    return a.sub(b).multiplyScalar(1 / it.fdt).applyQuaternion(this.invQ);
  }
  squirting() {
    const it = this.tool, h = it.hand;
    return it.state === 'held' && h && h.holdBtn !== 'trigger' && h.trigger > 0.5;
  }

  // ------------------------------------------------------------------ physics rate: the water
  _step(dt) {
    const rt = this.state === 'play' ? this.raceTime : -1;
    const running = rt >= 0 && this.doneT < 0 && !this.ended;
    // new droplets
    if (running && this.squirting()) {
      this.emit += RATE * dt;
      const { p, dir } = this.nozzle(), nv = this.nozzleVel();
      const side = new V3().crossVectors(dir, new V3(0, 1, 0)).normalize(), up = new V3().crossVectors(side, dir).normalize();
      while (this.emit >= 1) {
        this.emit -= 1;
        // a fixed sunflower pattern for the spread (no randomness in the water)
        const k = this.shot++, r = SPREAD * Math.sqrt((k % 37 + 0.5) / 37), ang = k * 2.39996;
        const d = dir.clone().addScaledVector(side, Math.cos(ang) * r).addScaledVector(up, Math.sin(ang) * r).normalize();
        const drop = this.drops[this.next++ % POOL];
        drop.on = true; drop.p.copy(p); drop.v.copy(d).multiplyScalar(V_WATER).add(nv);
      }
      if (this.tool.hand && Math.floor(this.turnTime * 10) !== this._buzz) { this._buzz = Math.floor(this.turnTime * 10); this.tool.hand.pulse(0.12, 25); }
    } else this.emit = 0;
    // flying droplets
    const mz = FISH.z + 0.01;
    for (const d of this.drops) {
      if (!d.on) continue;
      const pz = d.p.z, py = d.p.y, px = d.p.x;
      d.v.y -= 9.81 * dt;
      d.p.addScaledVector(d.v, dt);
      if (pz > mz && d.p.z <= mz) {
        const k = (pz - mz) / (pz - d.p.z), x = px + (d.p.x - px) * k, y = py + (d.p.y - py) * k;
        const off = Math.hypot(x - FISH.x, y - FISH.y);
        if (off < 1.2) {           // where the water crosses the fish's face plane (what a player watches)
          if (this.hits.length > 40) this.hits.shift();
          this.hits.push({ x: x - FISH.x, y: y - FISH.y, t: this.turnTime }); this.hitN++;
        }
        if (off < FACE_R + 0.1) {
          d.on = false;
          if (off < MOUTH_R) { if (running) this._gulp(); }
          else if (this.turnTime - this.lastFx > 0.12) { this.lastFx = this.turnTime; this.game.fx?.burst?.('splash', this._w(new V3(x, y, mz + 0.03)), this.pal.white); this.game.audio?.play('drip', { pos: this._w(new V3(x, y, mz)), strength: 0.25 }); }
          continue;
        }
      }
      if (d.p.y < 0.05 || d.p.z < -2.9 || Math.abs(d.p.x) > 1.3) d.on = false;
    }
    // the boat bobs on the water
    const top = COL.y0 + COL.h * clamp(this.fill, 0, 1);
    this.boat.body.wakeUp();    // a resting kinematic body falls asleep and stops following its targets
    this.boat.body.setNextKinematicTranslation(this._w(new V3(COL.x, top + 0.004 * Math.sin(this.turnTime * 3), COL.z)));
    this.boat.body.setNextKinematicRotation(this.rootQ.clone().multiply(new Q().setFromAxisAngle(new V3(0, 0, 1), 0.06 * Math.sin(this.turnTime * 2.3))));
  }
  _w(v) { return v.clone().applyMatrix4(this.root.matrixWorld); }

  _gulp() {
    this.inN++;
    this.fill = this.inN / FILL_N;
    if (this.turnTime - this.lastFx > 0.25) { this.lastFx = this.turnTime; this.game.audio?.play('splash', { pos: this._w(new V3(COL.x, COL.y0 + COL.h * this.fill, COL.z)), strength: 0.2 }); }
    if (this.fill >= 1 && this.doneT < 0) this._finish();
  }

  _finish() {
    const t = this.raceTime;
    this.doneT = t;
    const at = this._w(new V3(COL.x, COL.y0 + COL.h + 0.3, COL.z));
    this.game.audio?.play('bell', { pos: at, strength: 1 });
    this.game.fx?.burst?.('confetti', at, this.pal.gold);
    this.log.push({ ev: 'full', t: +t.toFixed(2) });
    if (t <= T_ACE) { this.makeAce(at); this.detail = `Full in ${t.toFixed(1)} s!`; }
    else {
      const pts = clamp(Math.round(99 * (T_ACE / t) ** CURVE), 1, 99);
      this.award(pts, `${t.toFixed(1)} s`, at);
      this.detail = `Full in ${t.toFixed(1)} s`;
    }
    this.later(1.2, () => this.clear());
  }

  // ------------------------------------------------------------------ per frame: the countdown, the clock, drawing
  tick(dt) {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.15) this.toTray(tool);
    // picked up with the trigger: keep it in the hand for the race, so the trigger is free to squirt
    if (tool.state === 'held' && tool.hand?.holdBtn === 'trigger') tool.hand.holdBtn = 'race';
    if (this.state === 'play') {
      if (this.goAt < 0 && tool.state === 'held') this.goAt = this.turnTime + COUNT;
      if (this.goAt > 0 && this.tGo < 0) {
        const left = this.goAt - this.turnTime, beat = Math.ceil(left / (COUNT / 3));
        if (beat !== this.countBeats && beat > 0) { this.countBeats = beat; this.game.audio?.play('tick', { pos: this.kit.toWorld([0, 1.6, -1]) }); this.game.fx?.say?.(['Set...', 'Ready...', 'Ready...'][beat - 1] || 'Ready...', this.kit.toWorld([0, 1.7, -1.4])); }
        if (left <= 0) {
          this.tGo = this.turnTime;
          this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.6, -1]) });
          this.game.fx?.say?.('GO!', this.kit.toWorld([0, 1.7, -1.4]));
        }
      }
      const rt = this.raceTime;
      if (rt >= LIMIT && this.doneT < 0 && !this.ended) {
        this.ended = true;
        this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.6, -1]) });
        const pts = Math.round(35 * clamp(this.fill, 0, 1));
        if (pts > 0) this.award(pts, `${Math.round(this.fill * 100)}% full`, this._w(new V3(COL.x, COL.y0 + COL.h * this.fill + 0.2, COL.z)));
        this.detail = `Filled ${Math.round(this.fill * 100)}% in ${LIMIT} s`;
        this.later(1.0, () => this.clear());
      }
      if (tool.state === 'held' && h_squeezeEarly(this)) {
        if (this.turnTime - (this._click || 0) > 0.4) { this._click = this.turnTime; this.game.audio?.play('tick', { pos: tool.position, strength: 0.2 }); }
      }
    }
    this._show();
  }
  idleTick() { this._show(); }
  _show() {
    const m = new THREE.Matrix4(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < POOL; i++) {
      const d = this.drops[i];
      this.dropMesh.setMatrixAt(i, d.on ? m.makeTranslation(d.p.x, d.p.y, d.p.z) : hide);
    }
    this.dropMesh.instanceMatrix.needsUpdate = true;
    const f = clamp(this.fill, 0, 1);
    this.water.scale.y = Math.max(0.001, f * COL.h);
    this.lureMat.color.set(this.pal.dark).lerp(new THREE.Color(this.pal.bulb), 0.25 + 0.75 * f);
  }

  afterThrow(item) { if (item === this.tool) this.toTray(item); }
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return [this._w(new V3(FISH.x, FISH.y, FISH.z))]; }

  // ------------------------------------------------------------------ a scripted player
  // Picks up the pistol, aims a little above the mouth (the stream arcs), squeezes on GO and holds the trigger, nudging
  // the aim toward the mouth by watching where the water lands. Its first aim is off and its hand shakes by skill.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = gaussOf(rnd);
    const P = { bias: bySkill(skill, BOT.bias), shake: bySkill(skill, BOT.shake) * (0.45 + 1.1 * rnd()), fix: bySkill(skill, BOT.fix), react: bySkill(skill, BOT.react) };
    const side = this.side === -1 ? 'left' : 'right', sx = this.side === -1 ? -1 : 1;
    const handAt = new V3(0.16 * sx, 1.32, this.line - 0.28);
    const holdQ = rx(GUN_PITCH), target = new V3(FISH.x, FISH.y, FISH.z);
    // the barrel direction that sends water through the mouth from here (low arc), and the hand pose that points it
    const aimDir = () => {
      const p0 = handAt.clone().add(NOZZLE.clone().applyQuaternion(holdQ));
      const dx = target.x - p0.x, dz = target.z - p0.z, dy = target.y - p0.y, x = Math.hypot(dx, dz), v2 = V_WATER * V_WATER;
      const disc = v2 * v2 - 9.81 * (9.81 * x * x + 2 * dy * v2);
      const ang = Math.atan2(v2 - Math.sqrt(Math.max(0, disc)), 9.81 * x);
      return { yaw: Math.atan2(-dx, -dz), pitch: ang };
    };
    const handQ = (yaw, pitch) => this.rootQ.clone().multiply(new Q().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))).multiply(holdQ.clone().invert());
    const ideal = aimDir();
    let yaw = ideal.yaw + P.bias * g(), pitch = ideal.pitch + P.bias * g();
    await d.grab(side, this.tool, this.kit.toWorld(handAt));
    await d.move(side, this.kit.toWorld(handAt), 0.4, handQ(yaw, pitch));
    // shake: slow sine waves per axis
    const waves = [0, 1].map(() => [0, 1, 2].map(() => ({ f: 0.6 + rnd() * 3.5, ph: rnd() * 6.3, a: 0.4 + rnd() * 0.6 })));
    const shake = t => waves.map(ax => ax.reduce((s, w) => s + w.a * Math.sin(w.f * 6.283 * t + w.ph), 0) * P.shake / 1.3);
    const reactAt = () => this.tGo >= 0 ? this.tGo + Math.max(0.15, P.react + 0.08 * g()) : Infinity;
    let fireAt = Infinity, seenHits = 0;
    await d.custom(side, (h, t, dt) => {
      if (!alive()) { h.trigger = 0; return true; }
      if (fireAt === Infinity && this.tGo >= 0) fireAt = reactAt();
      const firing = this.turnTime >= fireAt && this.doneT < 0 && !this.ended;
      h.trigger = firing ? 1 : 0;
      // watch the last splashes and nudge toward the mouth
      if (firing && this.hitN > seenHits) {
        const recent = this.hits.slice(-8), mx = recent.reduce((s, q) => s + q.x, 0) / recent.length, my = recent.reduce((s, q) => s + q.y, 0) / recent.length;
        const dist = this.line - FISH.z;
        yaw += clamp(mx / dist, -0.05, 0.05) * P.fix * dt;
        pitch -= clamp(my / dist, -0.05, 0.05) * P.fix * dt;
        seenHits = this.hitN;
      }
      const [sy, sp] = shake(t);
      h.quat.copy(handQ(yaw + sy, pitch + sp));
      h.pos.copy(this.kit.toWorld(handAt));
      h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return this.doneT >= 0 || this.ended;
    });
    d.hand(side).trigger = 0;
  }
}

// trigger squeezed before GO: the pistol just clicks
function h_squeezeEarly(b) { const h = b.tool.hand; return h && b.tGo < 0 && h.holdBtn !== 'trigger' && h.down('trigger'); }

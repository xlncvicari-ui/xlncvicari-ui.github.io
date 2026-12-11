// STACK DROP: a stack of coloured wooden discs on a little table, with a round lantern-head doll sitting on top (a paper
// lantern face with a tiny cap, our own design). Pick up the small wooden hammer and knock the BOTTOM disc out sideways:
// hit it swift and level and it shoots out from under the stack, which drops straight down onto the table. Again, and
// again, until only the doll is left standing on the table.
// Real-life trick (the old stacking-hammer toy): speed beats strength. A quick, flat swipe right at the bottom disc's
// middle slides it out before friction can drag the stack along; a slow push, a swing that rises or dips, or a hit near
// the disc's edge drags the stack sideways and it leans. Wait for the wobble to settle before the next swing.
// Here: the stack is worked out, not left to chance: each hit adds lean by how slow it was (below about 2.3 m/s), how
// much it rose or dipped, how far off the disc's middle height it landed, and how much the stack was still wobbling.
// Lean adds up; at full lean the stack topples and the turn ends. Too slow (under 0.7 m/s) or too high (on the disc
// above) and the disc doesn't come out at all: you just push the stack.
// Points: every disc knocked out, plus a little for each clean one. ACE: every disc out and the doll still standing.
// Layouts: Five Discs (the classic), Thin Six (six thinner discs: aim the height finely), Big Head (narrower discs under
// a heavier doll: the stack leans more for every fault).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { ZenDecor } from './zen-decor.js';

const STAND = 0.35;
const TY = 0.82, TZ = STAND - 0.55;                   // table top, stack centre z
const HEAD = new V3(0, 0, -0.22), HR = 0.022;         // the hammer head's middle (hammer frame, grip at the origin), its radius
const VMIN = 0.7, VFAST = 2.3, ROUND = 45;
const K = { speed: 1.0, level: 1.2, height: 0.6, wobble: 0.8 };   // lean added per hit for each fault
const LAYOUTS = [
  { name: 'Five Discs', n: 5, r: 0.055, t: 0.035, head: 0.05, top: 1.25 },
  { name: 'Thin Six', n: 6, r: 0.055, t: 0.026, head: 0.05, top: 0.85 },
  { name: 'Big Head', n: 5, r: 0.047, t: 0.035, head: 0.062, top: 1.25 },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: swing speed and its spread (m/s), rise or dip of the swing (fraction of the speed), height error (m),
// how long they wait for the wobble to settle (s)
const BOT = { speed: [1.7, 1.95, 2.25], speedSd: [0.5, 0.38, 0.38], rise: [0.2, 0.11, 0.085], height: [0.009, 0.006, 0.0052], wait: [0.25, 0.6, 1.0] };

export default class Daruma extends Booth {
  static info = {
    id: 'daruma', name: 'Stack Drop', icon: 'hammer',
    how: 'Knock the bottom disc out with a quick, flat swing so the stack drops straight. Leave only the doll standing.', ace: 'Every disc out, the doll still standing',
    tip: 'Swipe fast and level at the middle of the bottom disc. Let the wobble settle first.',
    items: 1, shell: { w: 2.4, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    const sand = p.sand ?? p.cream, stone = p.stone ?? p.metal, dark = (c, f = 0.84) => new THREE.Color(c).multiplyScalar(f).getHex();
    const zd = new ZenDecor(this, 4401 + this.variant);
    // ---- sand, a woven mat, the low table with a felt top, a lantern and a small pine in a pot
    k.cyl(1.1, 1.13, 0.03, [0, 0.115, TZ + 0.1], sand, { seg: 40, ground: false });
    for (const r of [0.75, 0.88, 1.0]) k.torus(r, 0.005, [0, 0.131, TZ + 0.1], dark(sand, 0.9), { rot: [Math.PI / 2, 0, 0], seg: 48, tseg: 3, ground: false });
    k.box(0.62, 0.04, 0.42, [0, TY - 0.02, TZ], p.wood, { collide: true, mat: 'wood' });
    k.box(0.56, 0.004, 0.36, [0, TY + 0.002, TZ], p.cloth1, { ground: false });
    for (const [x, z] of [[-0.27, -0.17], [0.27, -0.17], [-0.27, 0.17], [0.27, 0.17]]) k.box(0.05, TY - 0.17, 0.05, [x, (TY - 0.17) / 2 + 0.13, TZ + z], dark(p.wood), {});
    k.cyl(0.08, 0.085, 0.006, [0, TY + 0.005, TZ], p.cream, { seg: 24, ground: false });                 // the spot the stack stands on
    zd.toro(-0.8, TZ - 0.2, 0.85);
    // ---- round six: the zen garden behind (gate, raked sand, bamboo, the Jupiter window), trim on the table front
    zd.zenBack({ rocks: [[-0.5, -1.7, 0.12], [0.3, -1.58, 0.1]] });
    zd.trim({ y: TY - 0.05, z: TZ + 0.222, x0: -0.3, x1: 0.3, rope: false });
    zd.stepStones([[-0.55, 0.32, 0.12], [0.6, 0.25, 0.1], [-0.98, 0.0, 0.09]]);
    k.cyl(0.07, 0.06, 0.12, [0.8, 0.19, TZ - 0.15], p.trim, { seg: 12 });
    for (const [y, s] of [[0.42, 0.13], [0.55, 0.1], [0.65, 0.07]]) k.sphere(s, [0.8, y, TZ - 0.15], p.green, { seg: 10, scale: [1.2, 0.5, 1.2] });
    k.cyl(0.015, 0.025, 0.45, [0.8, 0.45, TZ - 0.15], p.wood, { seg: 6 });
    // the hammer's rest: two little posts at the front middle of the table
    for (const s of [-1, 1]) k.box(0.02, 0.04, 0.02, [s * 0.07, TY + 0.02, TZ + 0.17], dark(p.wood), {});

    // ---- the discs (moving meshes) and the doll
    const cols = [p.red, p.blue, p.yellow, p.green, p.purple, p.pink];
    this.discs = [];
    for (let i = 0; i < L.n; i++) {
      const c = cols[i % cols.length];
      const g = merged([
        { geom: new THREE.CylinderGeometry(L.r, L.r, L.t * 0.94, 28), color: c },
        { geom: new THREE.CylinderGeometry(L.r * 1.002, L.r * 1.002, L.t * 0.25, 28), color: new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.45).getHex() },
      ]);
      const m = new THREE.Mesh(g, this.game.material(0, 'vertex'));
      this.root.add(m);
      this.discs.push({ m, i });
    }
    const hr = L.head;
    const head = merged([
      { geom: new THREE.SphereGeometry(hr, 20, 14), color: p.cream, pos: [0, hr, 0], scale: [1, 0.92, 1] },
      ...[-0.45, 0, 0.45].map(y => ({ geom: new THREE.TorusGeometry(hr * Math.sqrt(1 - y * y) * 1.01, 0.0025, 4, 24), color: dark(p.cream, 0.8), pos: [0, hr + y * hr * 0.92, 0], rot: [Math.PI / 2, 0, 0] })),
      { geom: new THREE.CylinderGeometry(hr * 0.45, hr * 0.55, hr * 0.25, 14), color: p.trim, pos: [0, hr * 1.95, 0] },
      { geom: new THREE.CylinderGeometry(hr * 0.5, hr * 0.5, hr * 0.12, 14), color: p.trim, pos: [0, hr * 0.06, 0] },
      { geom: new THREE.SphereGeometry(hr * 0.12, 8, 6), color: p.dark, pos: [-hr * 0.33, hr * 1.08, hr * 0.86] },
      { geom: new THREE.SphereGeometry(hr * 0.12, 8, 6), color: p.dark, pos: [hr * 0.33, hr * 1.08, hr * 0.86] },
      { geom: new THREE.TorusGeometry(hr * 0.18, hr * 0.04, 4, 10, Math.PI), color: p.accent, pos: [0, hr * 0.82, hr * 0.9], rot: [0, 0, Math.PI] },
    ]);
    this.headMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(p.bulb), emissiveIntensity: 0.25 });
    this.doll = new THREE.Mesh(head, this.headMat);
    this.root.add(this.doll);
    this.t = 0;
    this._reset();
  }

  // ------------------------------------------------------------------ the hammer (a tool)
  makeItem() {
    const p = this.pal;
    const geo = merged([
      { geom: new THREE.CylinderGeometry(0.009, 0.011, 0.24, 8), color: p.wood, pos: [0, 0, -0.1], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.014, 0.014, 0.08, 10), color: p.cloth1, pos: [0, 0, 0.0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(HR, HR, 0.085, 16), color: new THREE.Color(p.wood).lerp(new THREE.Color(p.dark), 0.25).getHex(), pos: HEAD.toArray(), rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.CylinderGeometry(HR * 1.02, HR * 1.02, 0.012, 16), color: p.gold, pos: [0.034, HEAD.y, HEAD.z], rot: [0, 0, Math.PI / 2] },
      { geom: new THREE.CylinderGeometry(HR * 1.02, HR * 1.02, 0.012, 16), color: p.gold, pos: [-0.034, HEAD.y, HEAD.z], rot: [0, 0, Math.PI / 2] },
      // round six: a wedge through the head, cord wraps on the grip, a lacquered butt cap, grain bands on the shaft
      { geom: new THREE.BoxGeometry(0.012, 0.008, 0.016), color: new THREE.Color(p.wood).multiplyScalar(0.7).getHex(), pos: [0, HEAD.y + HR, HEAD.z] },
      ...[-0.03, -0.01, 0.01, 0.03].map(z => ({ geom: new THREE.TorusGeometry(0.0145, 0.0018, 4, 12), color: p.cream, pos: [0, 0, z] })),
      { geom: new THREE.SphereGeometry(0.016, 10, 6), color: p.accent, pos: [0, 0, 0.045], scale: [1, 1, 0.55] },
      ...[-0.08, -0.13, -0.17].map(z => ({ geom: new THREE.TorusGeometry(0.0102, 0.0012, 3, 10), color: new THREE.Color(p.wood).multiplyScalar(0.72).getHex(), pos: [0, 0, z] })),
    ]);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0, TY + 0.05, TZ + 0.2], [{ type: 'capsule', r: 0.012, hh: 0.12, pos: new V3(0, 0, -0.1), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) }], { mat: 'wood', mass: 0.2 });
    this.tool = this.item(t, { kind: 'hammer', tool: true, holdOffset: new V3(0, 0, 0), radius: 0.1 });
    return this.tool;
  }
  _buildTray() { return new THREE.Group(); }
  slotPos() { return this.kit.toWorld([0, TY + 0.05, TZ + 0.17 - HEAD.z * 0.5]); }
  restQuat() { return this.kit.quatWorld([0, 0, 0]); }

  // ------------------------------------------------------------------ a turn
  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this._reset();
    this.detail = '';
  }
  _reset() {
    this.out = 0; this.clean = 0; this.lean = 0; this.leanDir = new V3(1, 0, 0); this.wob = 0; this.wobT = 0; this.drop = 0;
    this.toppled = false; this.topT = 0; this.ended = false; this.rt = -1; this.cool = 0; this.prev = null; this.vel = new V3(); this.lastSay = -9;
    for (const d of this.discs) { d.gone = false; d.fly = null; d.m.visible = true; }
    this._draw(0);
  }
  headPos() {
    const it = this.tool, p = new V3(), q = new Q();
    if (it.state === 'held' && it.hand) it._target(it.hand, p, q); else { p.copy(it.position); q.copy(it.quaternion); }
    return HEAD.clone().applyQuaternion(q).add(p).applyMatrix4(this.inv);
  }

  tick(dt) {
    this.t += dt;
    const it = this.tool, held = it.state === 'held' && !!it.hand, play = this.state === 'play' && !this.ended;
    if (this.cool > 0) this.cool -= dt;
    if (held) {
      const hp = this.headPos();
      if (this.prev) this.vel.lerp(hp.clone().sub(this.prev).multiplyScalar(1 / Math.max(dt, 1e-3)), clamp(dt / 0.025, 0, 1));
      if (play && this.prev && this.cool <= 0 && !this.toppled) {
        const L = this.L, rIn = L.r + HR, inside = q => Math.hypot(q.x, q.z - TZ) < rIn && q.y > TY - HR * 0.5 && q.y < TY + (L.n - this.out) * L.t + HR;
        if (inside(hp) && !inside(this.prev)) this._hit(hp, it.hand);
      }
      if (play && this.rt < 0) this.rt = 0;
      this.prev = hp;
    } else { this.prev = null; this.vel.set(0, 0, 0); }
    if (play && this.rt >= 0) { this.rt += dt; if (this.rt > ROUND) this._end(); }
    this._draw(dt);
  }
  idleTick(dt) { this.t += dt; this._draw(dt); }

  _hit(hp, hand) {
    const L = this.L, v = this.vel.clone(), sp = v.length();
    const radial = new V3(-hp.x, 0, TZ - hp.z).normalize(), vin = Math.max(0, v.x * radial.x + v.z * radial.z);
    const at = this.kit.toWorld(hp);
    this.cool = 0.3;
    const level = sp > 0.01 ? Math.abs(v.y) / sp : 0, dy = hp.y - (TY + L.t / 2), which = Math.floor((hp.y - TY) / L.t);
    const wobNow = this.wob * Math.abs(Math.cos(this.wobT * 9));
    this.game.audio?.play('thunk', { pos: at, strength: clamp(sp / 3, 0.3, 1) });
    hand.pulse(clamp(0.3 + sp / 4, 0.3, 1), 50);
    if (vin < VMIN || which >= 1) {
      // too slow, or on the disc above: the disc stays and the stack is shoved
      this._lean(0.55 * L.top + K.wobble * wobNow, radial, at, which >= 1 ? 'Too high! Hit the bottom disc' : 'Too slow: a quick swipe!');
      this.log.push({ ev: 'shove', v: +vin.toFixed(2), t: +this.turnTime.toFixed(2) });
      return;
    }
    const add = L.top * (K.speed * Math.pow(clamp((VFAST - vin) / VFAST, 0, 1), 1.5) + K.level * level + K.height * Math.pow(Math.abs(dy) / (L.t / 2), 2)) + K.wobble * wobNow;
    // the bottom disc shoots out along the hit
    const d = this.discs[this.out];
    d.gone = true; d.fly = { p: new V3(0, TY + L.t / 2, TZ), v: radial.clone().multiplyScalar(vin * 0.8).add(new V3(0, 0.4, 0)), w: (vin * 6) * (dy > 0 ? 1 : -1), a: 0, t: 0, axis: new V3(radial.z, 0, -radial.x) };
    this.out++; this.drop = L.t;
    const clean = add < 0.08;
    if (clean) this.clean++;
    this.log.push({ ev: 'out', v: +vin.toFixed(2), add: +add.toFixed(3), t: +this.turnTime.toFixed(2) });
    if (this._lean(add, radial, at, '')) return;
    this.award(clean ? 19 : 15, clean ? 'clean!' : '', this.kit.toWorld([0, TY + 0.25, TZ]));
    this.game.fx?.burst?.(clean ? 'sparkle' : 'dust', this.kit.toWorld([0, TY + 0.03, TZ]), clean ? this.pal.bulb2 : this.pal.cream, 0.45);
    if (this.out >= L.n) {
      this.makeAce(this.kit.toWorld([0, TY + 0.2, TZ]));
      this.game.fx?.burst?.('sparkle', this.kit.toWorld([0, TY + 0.1, TZ]), this.pal.gold);
      this.game.audio?.play('bell', { pos: this.kit.toWorld([0, TY + 0.1, TZ]), strength: 0.5 });
      this.detail = `The doll stands! ${this.clean} clean hit${this.clean === 1 ? '' : 's'}`;
      this.ended = true;
      this.later(1.2, () => this.clear());
    }
  }
  // add lean in the hit's direction; returns true if the stack topples
  _lean(add, dir, at, msg) {
    // every fault loosens the stack a little more (a drag one way and then the other doesn't undo it)
    this.lean += add; this.leanDir.copy(dir);
    this.wob = Math.min(1, this.wob + add * 1.5); this.wobT = 0;
    if (this.lean >= 1) {
      this.toppled = true; this.topT = 0; this.ended = true;
      this.game.audio?.play('thunk', { pos: at, strength: 0.8 });
      this.game.fx?.say?.('It toppled!', this.kit.toWorld([0, TY + 0.4, TZ]));
      this.detail = `${this.out} of ${this.L.n} discs out before it toppled`;
      this.later(1.6, () => this.clear());
      return true;
    }
    if (msg && this.t - this.lastSay > 1) { this.lastSay = this.t; this.game.fx?.say?.(msg, at.clone().add(new V3(0, 0.15, 0))); }
    else if (add > 0.35 && this.t - this.lastSay > 1) { this.lastSay = this.t; this.game.fx?.say?.('Careful, it leans!', at.clone().add(new V3(0, 0.15, 0))); }
    return false;
  }
  _end() {
    if (this.ended) return;
    this.ended = true;
    this.detail = `${this.out} of ${this.L.n} discs out`;
    this.later(0.6, () => this.clear());
  }

  // ------------------------------------------------------------------ drawing: the stack (leaning, wobbling, dropping), flying discs
  _draw(dt) {
    const L = this.L;
    this.wobT += dt; this.wob *= Math.exp(-dt / 0.9);
    this.drop = Math.max(0, this.drop - dt * 0.9);   // drops one disc height in about a third of a second (eased below)
    const sink = this.drop > 0 ? L.t * Math.pow(this.drop / L.t, 2) : 0;
    let tilt = this.lean * 0.16 + this.wob * 0.12 * Math.sin(this.wobT * 9);
    if (this.toppled) { this.topT += dt; tilt = Math.min(1.45, 0.16 + this.topT * this.topT * 6); }
    const axis = new V3(this.leanDir.z, 0, -this.leanDir.x), q = new Q().setFromAxisAngle(axis, -tilt);
    const pivot = new V3(0, TY, TZ).addScaledVector(this.leanDir, -L.r);   // the stack rocks on its bottom edge
    const place = (m, y) => { const off = new V3(L.r * 0, y, 0).addScaledVector(this.leanDir, L.r).applyQuaternion(q); m.position.copy(pivot).add(off); m.quaternion.copy(q); };
    let k = 0;
    for (const d of this.discs) {
      if (d.fly) {
        const f = d.fly; f.t += dt; f.v.y -= 9.81 * dt; f.p.addScaledVector(f.v, dt); f.a += f.w * dt;
        if (f.p.y < TY + L.t / 2 && Math.hypot(f.p.x, f.p.z - TZ) < 0.3) { f.p.y = TY + L.t / 2; f.v.multiplyScalar(0.6); f.v.y = Math.abs(f.v.y) * 0.3; f.w *= 0.6; }
        d.m.position.copy(f.p); d.m.quaternion.setFromAxisAngle(f.axis, f.a);
        d.m.visible = f.t < 1.4 && f.p.y > 0.15;
        continue;
      }
      if (d.gone) { d.m.visible = false; continue; }
      d.m.visible = true;
      place(d.m, L.t * (k + 0.5) + sink); k++;
    }
    place(this.doll, L.t * k + sink);
    this.headMat.emissiveIntensity = 0.22 + 0.05 * Math.sin(this.t * 1.5);
  }

  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return [this.kit.toWorld([0, TY + this.L.t / 2, TZ])]; }

  // ------------------------------------------------------------------ a scripted player
  // Picks up the hammer, waits for the wobble (as long as their patience lasts), lines the head up beside the bottom
  // disc and swipes across it: speed, rise and height errors by skill. Swings back and forth, from the side it ended on.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const side = this.side === -1 ? 'left' : 'right', g = gaussOf(rnd), sx = this.side || 1;
    const P = {}; for (const key in BOT) P[key] = Math.max(0, bySkill(skill, BOT[key]));
    const q = this.rootQ.clone();
    const handFor = local => this.kit.toWorld(local).sub(HEAD.clone().applyQuaternion(q));
    await d.grab(side, this.tool, this.kit.toWorld([0.15 * sx, 1.1, STAND - 0.15]));
    let sw = sx;                                            // which side they swing from: back and forth
    while (alive()) {
      const L = this.L, y = TY + L.t / 2;
      await d.move(side, handFor([sw * (L.r + 0.14), y + 0.05, TZ]), 0.5, q);
      await d.wait(side, P.wait * (0.6 + 0.8 * rnd()));
      if (!alive()) return;
      const sp = Math.max(0.3, P.speed + g() * P.speedSd), rise = g() * P.rise, dy = g() * P.height;
      const from = new V3(sw * (L.r + 0.14), y + dy - rise * 0.08, TZ), to = new V3(-sw * (L.r + 0.14), y + dy + rise * 0.08, TZ);
      await d.move(side, handFor(from.toArray()), 0.3, q);
      // the swipe: speeds up to sp over the first 4 cm, holds it across the stack, slows after
      const len = from.distanceTo(to), dir = to.clone().sub(from).normalize();
      let s = 0;
      await d.custom(side, (h, t, dt) => {
        if (!alive()) return true;
        const v = s < 0.04 ? Math.max(0.4, sp * Math.sqrt(s / 0.04)) : s > len - 0.03 ? sp * 0.5 : sp;
        s += v * dt;
        h.pos.copy(handFor(from.clone().addScaledVector(dir, Math.min(s, len)).toArray())); h.quat.copy(q); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        return s >= len;
      });
      await d.move(side, handFor([-sw * (L.r + 0.14), y + 0.08, TZ + 0.05]), 0.3, q);
      sw = -sw;
    }
  }
}

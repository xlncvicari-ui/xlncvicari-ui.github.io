// SPINNING PLATES: painted majolica plates turning on top of tall slim sticks in an arc round you, like a street
// juggler's act in the piazza. Flick a plate's rim with your hand (sweep along the edge, the way the arrows on the rim
// go) and it spins faster. Every plate slowly loses its spin; below a certain speed it starts to wobble, and if you leave
// it wobbling it falls off its stick. More plates join as the act goes on, and toward the end they slow down faster. 45 seconds; the clock starts at your first flick.
// Real-life trick (plate spinning): don't wait for the wobble. Performers walk the line and give each plate a quick
// light flick while it still spins well; a plate already wobbling needs several flicks and steals time from the others.
// Here: a flick counts when your hand crosses the rim band (a few cm either side of the edge, at the plate's height)
// moving along the rim in the arrows' direction faster than about half a metre a second; the plate gains spin in
// proportion to that speed (a flick the wrong way slows it). Nothing is random: the plates join at the same moments.
// A fallen plate is put back on its stick by the assistant 4 s later, spinning slowly (the fall still counts).
// Points: every second a plate is up earns 1 while it spins fast, 0.6 while it slows, 0.25 while it wobbles, nothing
// once it has fallen.
// Score = 99 x what you earned / every second all the plates could have been up.
// ACE: every plate still up at the end.
// Layouts: Seven Sticks (an even arc), High and Low (seven sticks, every other one tall), Two Rows (a low front row of four
// and a tall back row of three: reach over).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { palazzi, lagoon, archGate, lantern, mix, tint, gild } from './titan-deco.js';

const STAND = 0.35;
const PR = 0.12;                                  // plate radius
const BAND_IN = 0.06, BAND_OUT = 0.05, BAND_Y = 0.06;   // the rim band a flick has to cross
const V_FLICK = 0.45, GAIN = 4.4, OMAX = 22, COOL = 0.22;
const DECAY = [0.7, 0.05], RUSH = 1.3;            // spin lost per second: a + b x spin (rad/s), x (1 + RUSH x (t/45)^2) as the act speeds up
const STEADY = 13, WOBBLE = 8, FALL = 3, START_W = 16, JOIN_W = 12;
const ROUND = 45, BACK = 4;                    // a fallen plate goes back on its stick after BACK s

function arc(n, R, spread, ys, joins) {
  return Array.from({ length: n }, (_, i) => { const a = (i / (n - 1) - 0.5) * 2 * spread; return { x: Math.sin(a) * R, z: STAND - Math.cos(a) * R, y: ys[i], join: joins[i] }; });
}
const LAYOUTS = [
  { name: 'Seven Sticks', plates: arc(7, 0.7, 1.1, [1.42, 1.46, 1.5, 1.52, 1.5, 1.46, 1.42], [12, 6, 0, 0, 2, 8, 15]) },
  { name: 'High and Low', plates: arc(7, 0.64, 1.1, [1.1, 1.55, 1.12, 1.58, 1.12, 1.55, 1.1], [34, 22, 8, 0, 0, 15, 28]) },
  { name: 'Two Rows', plates: [...arc(4, 0.5, 0.85, [1.12, 1.14, 1.14, 1.12], [18, 0, 0, 27]), ...arc(3, 0.8, 0.55, [1.58, 1.62, 1.58], [9, 34, 22])] },
];

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted spinners: hand travel speed (m/s), flick speed (m/s), aim error (m), spin at which they go to a plate,
// how often they look round for the next plate (s)
const BOT = { move: [1.1, 1.5, 1.66], flick: [0.9, 1.33, 1.47], aim: [0.032, 0.02, 0.015], care: [9, 12.5, 14], look: [0.62, 0.4, 0.31] };

export default class SpinningPlates extends Booth {
  static info = {
    id: 'plates', name: 'Spinning Plates', icon: 'plate',
    how: 'Flick the plate rims along the arrows to keep them spinning. Don\'t let one fall!', ace: 'Every plate still up at the end',
    items: 1, shell: { w: 2.6, d: 2.2, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  // bare hands: no items, no tray
  init() { super.init(); for (const it of this.items) it.dispose?.(); this.items.length = 0; return this; }
  makeItem() { return { rest() { }, dispose() { } }; }
  _buildTray() { return new THREE.Group(); }

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    // a round terracotta stage, a velvet mat where you stand, a striped backdrop of two masks' colours
    k.cyl(1.25, 1.3, 0.04, [0, 0.12, STAND - 0.45], p.floor, { seg: 32, ground: false });
    k.torus(1.25, 0.02, [0, 0.14, STAND - 0.45], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 40 });
    k.cyl(0.4, 0.4, 0.012, [0, 0.146, STAND], p.cloth1, { seg: 24, ground: false });
    for (let i = 0; i < 7; i++) {
      const a = (i / 6 - 0.5) * 2.4, x = Math.sin(a) * 1.25, z = STAND - 0.45 - Math.cos(a) * 1.25;
      k.cyl(0.03, 0.035, 2.2, [x, 1.1, z], p.post, { seg: 8 });
      k.sphere(0.05, [x, 2.24, z], p.gold, { seg: 10 });
      k.cyl(0.07, 0.07, 0.16, [x, 2.0, z], p.bulb2, { glow: true, seg: 10 });
    }
    // the sticks: slim lacquered rods in brass feet
    this.plates = L.plates.map((c, i) => {
      k.cyl(0.05, 0.065, 0.05, [c.x, 0.165, c.z], p.metal, { seg: 12 });
      k.cyl(0.006, 0.009, c.y - 0.19, [c.x, (c.y + 0.19) / 2 - 0.01, c.z], i % 2 ? p.trim : p.cloth1, { seg: 6 });
      k.sphere(0.009, [c.x, c.y - 0.012, c.z], p.gold, { seg: 6 });
      const m = new THREE.Mesh(this._plateGeo(i), this.game.material(0, 'vertex'));
      m.position.set(c.x, c.y, c.z);
      this.root.add(m);
      return { ...c, i, m, w: 0, ang: 0, st: 'wait', fallT: 0, cool: [0, 0], prev: [null, null], wob: 0 };
    });
    // the clock: a candle bar on a low gilded beam behind the arc
    k.box(0.9, 0.05, 0.05, [0, 0.5, STAND - 1.5], p.trim, {});
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.03, 0.03), this.barMat);
    this.bar.position.set(0, 0.54, STAND - 1.47);
    this.root.add(this.bar);
    this.prevHand = [null, null];
    this.dress();
  }

  // round six: a street juggler's pitch in the piazza. Garlands swag between the lamp posts, gilt bands on the posts,
  // an arch with palazzi and a lagoon behind, the juggler's open trunk with spare plates, a hat for coins, candle ends
  // on the clock beam and a mosaic ring on the stage
  dress() {
    const k = this.kit, p = this.pal, cz = STAND - 0.45;
    palazzi(k, p, { x0: -1.35, x1: 1.35, z: -2.2, hMin: 2.2, hMax: 2.9, seed: 21, tower: 1.0 });
    lagoon(k, p, this.game, { x0: -1.3, x1: 1.3, z0: -1.78, z1: -2.2 });
    archGate(k, p, { w: 1.7, z: -1.6, h: 2.0, rise: 0.34, drapes: false, lanterns: false });
    const posts = [];
    for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.4; posts.push([Math.sin(a) * 1.25, cz - Math.cos(a) * 1.25]); }
    posts.forEach(([x, z], i) => {
      for (const y of [0.5, 1.2]) k.cyl(0.04, 0.04, 0.03, [x, y, z], p.gold, { seg: 8, ground: false });
      k.cyl(0.06, 0.08, 0.06, [x, 0.17, z], tint(p.metal, i), { seg: 10 });
      k.cyl(0.08, 0.05, 0.03, [x, 1.91, z], p.gold, { seg: 10, ground: false });
      k.cone(0.08, 0.08, [x, 2.12, z], p.trim, { seg: 8, ground: false });
      if (i < 6) {
        // a velvet garland swagged to the next post, with a little pennant hanging from its low point
        const [x2, z2] = posts[i + 1], mx = (x + x2) / 2, mz = (z + z2) / 2, L = Math.hypot(x2 - x, z2 - z), ry = -Math.atan2(z2 - z, x2 - x);
        k.torus(L / 2, 0.012, [mx, 1.86, mz], i % 2 ? p.cloth1 : p.cloth2, { arc: Math.PI, rot: [0, ry, Math.PI], scale: [1, 0.45, 1], seg: 14, tseg: 4, ground: false });
        k.cone(0.045, 0.1, [mx, 1.7, mz], i % 2 ? p.cloth2 : p.cloth1, { rot: [Math.PI, ry, 0], seg: 3, scale: [1, 1, 0.15], ground: false });
      }
    });
    // the juggler's trunk, lid open, with a stack of spare plates; a velvet hat upturned for coins
    const tx = -0.62, tz = -1.55;
    k.box(0.5, 0.28, 0.3, [tx, 0.24, tz], p.wood, {});
    for (const dx of [-0.2, 0.2]) k.box(0.03, 0.29, 0.31, [tx + dx, 0.24, tz], p.gold, { ground: false });
    k.box(0.5, 0.3, 0.03, [tx, 0.52, tz - 0.17], tint(p.wood, 3), { rot: [-0.25, 0, 0], ground: false });
    k.box(0.44, 0.24, 0.01, [tx, 0.52, tz - 0.15], p.trim, { rot: [-0.25, 0, 0], ground: false });
    for (let i = 0; i < 6; i++) k.cyl(0.12, 0.1, 0.012, [tx - 0.08, 0.39 + i * 0.014, tz + 0.02], [p.blue, p.cream, p.cloth1, p.teal, p.cream, p.yellow][i], { seg: 18, ground: false });
    for (let i = 0; i < 3; i++) k.cyl(0.012, 0.012, 0.5, [tx + 0.12 + i * 0.03, 0.42, tz + 0.04], i % 2 ? p.trim : p.cloth1, { rot: [0.2, 0, 0.9 + i * 0.1], seg: 5, ground: false });
    const hx = 0.6, hz = -1.5;
    k.cyl(0.14, 0.14, 0.012, [hx, 0.11, hz], p.purple, { seg: 18, ground: false });
    k.cyl(0.09, 0.08, 0.1, [hx, 0.16, hz], p.purple, { seg: 16, open: true, ground: false });
    k.torus(0.088, 0.008, [hx, 0.2, hz], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 16, tseg: 3, ground: false });
    for (let i = 0; i < 5; i++) k.cyl(0.012, 0.012, 0.003, [hx + ((i * 0.618) % 1 - 0.5) * 0.08, 0.13 + i * 0.004, hz + ((i * 0.377) % 1 - 0.5) * 0.08], p.gold, { seg: 8, ground: false });
    // candle ends on the clock beam
    for (const s of [-1, 1]) { k.cyl(0.035, 0.03, 0.02, [s * 0.47, 0.535, STAND - 1.5], p.gold, { seg: 8, ground: false }); k.cyl(0.012, 0.012, 0.08, [s * 0.47, 0.585, STAND - 1.5], p.cream, { seg: 6, ground: false }); k.cone(0.009, 0.025, [s * 0.47, 0.64, STAND - 1.5], p.bulb2, { glow: true, seg: 5, ground: false }); }
    // a mosaic ring on the stage
    for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; k.box(0.09, 0.004, 0.05, [Math.sin(a) * 1.08, 0.142, cz + Math.cos(a) * 1.08], i % 2 ? p.cloth1 : (i % 4 ? p.teal : p.gold), { rot: [0, a, 0], ground: false }); }
    for (const s of [-1, 1]) lantern(k, p, [s * 1.2, 0.14, STAND - 0.05], 1.4);
  }
  award(points, label, pos) { super.award(points, label, pos); gild(this, pos, 0.5); }
  // a shallow plate: white glaze, a coloured band, three gold arrows round the rim showing which way it spins
  _plateGeo(i) {
    const p = this.pal, band = [p.accent, p.cloth1, p.teal, p.purple, p.red, p.blue][i % 6];
    const parts = [
      { geom: new THREE.CylinderGeometry(PR, PR * 0.55, 0.018, 28), color: p.white },
      { geom: new THREE.TorusGeometry(PR * 0.92, 0.008, 6, 28), color: band, rot: [Math.PI / 2, 0, 0], pos: [0, 0.01, 0] },
      { geom: new THREE.CylinderGeometry(PR * 0.4, PR * 0.4, 0.004, 20), color: band, pos: [0, 0.01, 0] },
    ];
    for (let j = 0; j < 3; j++) {
      const a = j / 3 * Math.PI * 2, r = PR * 0.7;
      // the arrow points along +phi (the way a good flick goes): cone tip along (-sin a, 0, cos a) in plate space
      parts.push({ geom: new THREE.ConeGeometry(0.018, 0.04, 3), color: p.gold, pos: [Math.cos(a) * r, 0.012, Math.sin(a) * r], rot: [Math.PI / 2, -a, 0] });
    }
    return merged(parts);
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.ended = false; this.earned = 0; this.awarded = 0; this.lastAward = 0; this.flicks = 0; this.falls = 0;
    this.possible = this.plates.reduce((s, pl) => s + (ROUND - pl.join), 0);
    for (const pl of this.plates) {
      pl.st = pl.join === 0 ? 'up' : 'wait'; pl.w = pl.join === 0 ? START_W : 0; pl.ang = pl.i; pl.fallT = 0; pl.downT = 0; pl.wob = 0; pl.cool = [0, 0];
      pl.m.visible = pl.st === 'up'; pl.m.position.set(pl.x, pl.y, pl.z); pl.m.quaternion.identity(); pl.m.scale.setScalar(1);
    }
    this.prevHand = [null, null];
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    this.detail = '';
  }
  get rt() { return this.t0 < 0 ? -1 : this.turnTime - this.t0; }

  // ------------------------------------------------------------------ per frame
  tick(dt) {
    const play = this.state === 'play' && !this.ended;
    const hands = this.game.input.hands;
    for (let hi = 0; hi < 2; hi++) {
      const h = hands[hi];
      if (!h.connected) { this.prevHand[hi] = null; continue; }
      const cur = h.holdPoint().applyMatrix4(this.inv), prev = this.prevHand[hi];
      this.prevHand[hi] = cur;
      if (!prev || !play) continue;
      const v = cur.clone().sub(prev).multiplyScalar(1 / Math.max(dt, 1e-3));
      for (const pl of this.plates) if (pl.st === 'up') this._touch(pl, hi, h, cur, v);
    }
    if (play && this.t0 >= 0) this._run(dt);
    this._draw(dt);
  }
  idleTick(dt) { this._draw(dt); }

  _touch(pl, hi, h, cur, v) {
    if (this.turnTime < pl.cool[hi]) return;
    const dx = cur.x - pl.x, dz = cur.z - pl.z, dy = cur.y - pl.y, r = Math.hypot(dx, dz);
    if (Math.abs(dy) > BAND_Y || r < PR - BAND_IN || r > PR + BAND_OUT || r < 1e-4) return;
    const vt = (-dz * v.x + dx * v.z) / r;            // speed along the rim, + the arrows' way
    if (Math.abs(vt) < V_FLICK || Math.abs(vt) < 0.55 * Math.hypot(v.x, v.z)) return;   // along the rim, not straight through
    pl.cool[hi] = this.turnTime + COOL;
    const before = pl.w;
    pl.w = clamp(pl.w + GAIN * vt * (vt > 0 ? 1 : 0.5), 0, OMAX);   // a brush the wrong way brakes it a little
    this.flicks++;
    h.pulse(clamp(0.2 + Math.abs(vt) * 0.2, 0.2, 0.7), 30);
    this.game.audio?.play(vt > 0 ? 'tick' : 'squeak', { pos: this.kit.toWorld([pl.x, pl.y, pl.z]), strength: 0.4 });
    this.log.push({ ev: 'flick', plate: pl.i, vt: +vt.toFixed(2), w: +before.toFixed(1), t: +this.turnTime.toFixed(2) });
    if (this.t0 < 0) {
      this.t0 = this.turnTime;
      this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.4, STAND - 0.8]) });
      this.game.fx?.say?.('Keep them spinning!', this.kit.toWorld([0, 1.8, STAND - 1.0]));
    }
  }

  _run(dt) {
    const rt = this.rt;
    for (const pl of this.plates) {
      if (pl.st === 'wait' && rt >= pl.join) {
        pl.st = 'up'; pl.w = JOIN_W; pl.m.visible = true; pl.m.scale.setScalar(0.2);
        this.game.audio?.play('ding', { pos: this.kit.toWorld([pl.x, pl.y, pl.z]), strength: 0.4 });
        this.game.fx?.say?.('Another plate!', this.kit.toWorld([pl.x, pl.y + 0.25, pl.z]));
      }
      if (pl.st === 'down' && (pl.downT += dt) > BACK) {
        // the assistant picks it up and puts it back with a whirl: it counts as a fall, but the act goes on
        pl.st = 'up'; pl.w = JOIN_W; pl.m.position.set(pl.x, pl.y, pl.z); pl.m.scale.setScalar(0.2);
        this.game.audio?.play('ding', { pos: this.kit.toWorld([pl.x, pl.y, pl.z]), strength: 0.3 });
      }
      if (pl.st !== 'up') continue;
      pl.w = Math.max(0, pl.w - (DECAY[0] + DECAY[1] * pl.w) * (1 + RUSH * (rt / ROUND) ** 2) * dt);
      this.earned += dt * (pl.w >= STEADY ? 1 : pl.w >= WOBBLE ? 0.6 : 0.25);
      if (pl.w < FALL) {
        pl.st = 'falling'; pl.fallT = 0; pl.downT = 0; this.falls++;
        this.game.audio?.play('creak', { pos: this.kit.toWorld([pl.x, pl.y, pl.z]), strength: 0.5 });
        this.log.push({ ev: 'fall', plate: pl.i, t: +rt.toFixed(2) });
      }
    }
    if (rt - this.lastAward >= 5) { this.lastAward = rt; this._flush(''); }
    this.bar.scale.x = Math.max(0.001, 1 - rt / ROUND);
    if (rt > ROUND - 5) this.barMat.color.set(Math.floor(rt * 4) % 2 ? this.pal.red : this.pal.bulb);
    if (rt >= ROUND) this._end();
  }
  score() { return Math.min(99, Math.round(99 * this.earned / this.possible)); }
  _flush(label) {
    const s = this.score();
    if (s > this.awarded) { this.award(s - this.awarded, label, this.kit.toWorld([0, 1.75, STAND - 1.0])); this.awarded = s; }
  }
  _end() {
    this.ended = true;
    this._flush('');
    const fell = this.falls, n = this.plates.length;
    this.detail = `${n} plates, ${fell ? fell + (fell > 1 ? ' falls' : ' fall') : 'no falls'}, ${this.flicks} flicks`;
    if (!fell) {
      this.makeAce(this.kit.toWorld([0, 1.6, STAND - 0.8]));
      this.game.fx?.burst?.('confetti', this.kit.toWorld([0, 1.5, STAND - 0.6]), this.pal.gold);
      this.detail = 'All plates up! ' + this.detail;
    } else this.game.fx?.say?.(`${fell} ${fell > 1 ? 'plates' : 'plate'} fell`, this.kit.toWorld([0, 1.7, STAND - 0.9]));
    this.later(0.8, () => this.clear());
  }

  _draw(dt = 0) {
    for (const pl of this.plates) {
      if (!pl.m.visible) continue;
      if (pl.m.scale.x < 1) pl.m.scale.setScalar(Math.min(1, pl.m.scale.x + dt * 4));
      if (pl.st === 'falling' || pl.st === 'down') {
        if (pl.st === 'falling') {
          pl.fallT += dt;
          const u = Math.min(1, pl.fallT / 0.7), out = new V3(pl.x, 0, pl.z - STAND).normalize();
          pl.m.position.set(pl.x + out.x * 0.25 * u, pl.y + (0.17 - pl.y) * u * u, pl.z + out.z * 0.25 * u);
          pl.m.quaternion.setFromAxisAngle(new V3(-out.z, 0, out.x), 1.4 * u);
          if (u >= 1) {
            pl.st = 'down';
            this.game.audio?.play('thunk', { pos: pl.m.getWorldPosition(new V3()), strength: 0.5 });
            this.game.fx?.burst?.('dust', pl.m.getWorldPosition(new V3()), this.pal.cream);
          }
        }
        continue;
      }
      pl.ang += pl.w * dt;
      // the wobble: below WOBBLE speed the plate tips over, wider as it slows, its tilt going round with the spin
      const wk = clamp((WOBBLE - pl.w) / (WOBBLE - FALL), 0, 1);
      pl.wob = wk;
      const tilt = 0.04 + 0.42 * wk * wk, ph = pl.ang * 0.45;
      const axis = new V3(Math.cos(ph), 0, Math.sin(ph));
      pl.m.quaternion.setFromAxisAngle(axis, pl.st === 'up' && (this.t0 >= 0 || pl.w > 0) ? tilt * (pl.w < WOBBLE ? 1 : 0.15) : 0)
        .multiply(new Q().setFromAxisAngle(new V3(0, 1, 0), -pl.ang));
    }
  }
  aimTargets() { return this.plates.map(pl => this.kit.toWorld([pl.x, pl.y, pl.z])); }

  // ------------------------------------------------------------------ a scripted spinner, both hands
  // Each hand looks after the plates on its side: when one drops below the spin it cares about (by skill), it goes to the
  // near edge of that plate and sweeps along the rim in the arrows' direction, then backs off and looks round again
  // (more often the better it is). Aim errors put a flick a little high, low, in or out: far enough and it misses.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play' && !this.ended;
    const g = gaussOf(rnd), P = {};
    for (const key in BOT) P[key] = bySkill(skill, BOT[key]);
    const day = 0.82 + 0.36 * rnd(); P.aim /= day; P.move *= day; P.flick *= day; P.look /= day;   // some turns go better than others
    const q = this.kit.quatWorld([-0.4, 0, 0]);
    const toW = v => this.kit.toWorld(v);
    const off = side => d.hand(side).holdOffset.clone().applyQuaternion(q);
    const claim = new Map();
    const run = side => {
      const sg = side === 'left' ? -1 : 1;
      const home = new V3(0.22 * sg, 1.2, STAND - 0.2);
      const s = { hp: home.clone(), mode: 'idle', next: 0, pl: null, a: null, b: null, k: 0 };
      return d.custom(side, (h, t, dt) => {
        if (!alive()) return true;
        const now = this.turnTime;
        let goal = null, speed = P.move;
        if (s.mode === 'idle') {
          goal = home;
          if (now >= s.next) {
            s.next = now + P.look * (0.7 + 0.6 * rnd());
            const mine = this.plates.filter(pl => pl.st === 'up' && pl.x * sg >= -0.04 && claim.get(pl) !== (side === 'left' ? 'right' : 'left'));
            const start = this.t0 < 0;
            let pick = null;
            for (const pl of mine) if ((start ? side === 'right' : pl.w < P.care) && (!pick || pl.w < pick.w)) pick = pl;
            if (pick) {
              // the near edge of the plate, the rim tangent there, aim error in height and radius
              const u = new V3(-pick.x, 0, STAND - pick.z).normalize(), tng = new V3(-u.z, 0, u.x);
              const c = new V3(pick.x, pick.y + P.aim * g(), pick.z).addScaledVector(u, PR + P.aim * g());
              s.pl = pick; claim.set(pick, side);
              s.a = c.clone().addScaledVector(tng, -0.09); s.b = c.clone().addScaledVector(tng, 0.09).addScaledVector(u, 0.03);
              s.a.addScaledVector(u, 0.03); s.mode = 'go';
              s.way = [s.a.clone().addScaledVector(u, 0.14), s.a];      // come in from your side, not across the others
            }
          }
        }
        if (s.mode === 'go') { goal = s.way[0]; if (s.hp.distanceTo(goal) < 0.01) { if (s.way.length > 1) s.way.shift(); else { s.mode = 'sweep'; s.k = 0; } } }
        if (s.mode === 'sweep') {
          const L = s.a.distanceTo(s.b);
          s.k = Math.min(1, s.k + P.flick * dt / L);
          s.hp.lerpVectors(s.a, s.b, s.k);
          if (s.k >= 1) { s.mode = 'back'; }
        } else if (s.mode === 'back') {
          goal = s.b.clone().addScaledVector(new V3(-s.pl.x, 0, STAND - s.pl.z).normalize(), 0.14);
          if (s.hp.distanceTo(goal) < 0.01) { claim.delete(s.pl); s.pl = null; s.mode = 'idle'; s.next = Math.min(s.next, now + 0.1); }
        }
        if (goal && s.mode !== 'sweep') {
          const dv = goal.clone().sub(s.hp), step = speed * dt;
          if (dv.length() <= step) s.hp.copy(goal); else s.hp.addScaledVector(dv.normalize(), step);
        }
        h.quat.copy(q); h.pos.copy(toW(s.hp)).sub(off(side)); h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
        return false;
      });
    };
    await Promise.all([run('left'), run('right')]);
  }
}

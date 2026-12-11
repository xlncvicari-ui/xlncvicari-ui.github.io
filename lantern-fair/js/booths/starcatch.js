// STAR CATCH: a little lantern net on a handle, and a tree (or a cloud) full of glowing stars right above you. Pick up
// the net and the 40 s round starts: one star at a time wobbles on its branch, then lets go and drifts down. Hold the
// net under it and it drops in. Golden stars are worth more. Once a round a shooting star streaks down out of the sky.
// Real-life trick (catching anything that falls): don't chase the star, go to where it will be. Watch the wobble, move
// the net under the spot early, then hold still and let it fall in; keep the hoop flat.
// Here: every turn of a layout drops the same stars from the same spots at the same speeds (a fixed pattern, so a family
// can compare fairly and a practised player can learn it). Stars fall gently (slower than a real ball) and the slow ones
// float. A star counts when it falls in through the hoop from above (or you scoop up under it); the net must be held
// roughly flat. Points: a star is worth 2, a golden star 5, scaled so catching every one is 99.
// ACE: catch the shooting star. It twinkles high in the sky for a moment, then streaks down across the booth fast, on its
// own (the tree goes quiet for it). Put the net in its path. Catching it ends the turn with an ACE.
// Layouts: Star Tree (one tree in front), Twin Trees (stars drop from branches on both sides, wider), Breezy Cloud (a
// cloud drops them and a breeze carries them sideways as they fall; the breeze turns now and then, the ribbons show it).
import { THREE, V3, Q, clamp, rng } from '../core/util.js';
import { merged } from '../core/kit.js';
import { Booth } from './base.js';
import { torii, bamboo, iceCrystal, pine, iceCliffs, stoneLantern, pavilion, chime, tint, rand } from './europa-deco.js';

const STAND = 0.35;                              // you stand here on every line (all within reach)
const CATCH_Y = 1.12;                            // a relaxed arm holds the net about here
const HOOP_R = 0.13, HOOP_D = 0.29;              // hoop radius, hoop centre distance from the grip along the handle
const STAR_R = 0.05, MINI_R = 0.022;             // a falling star, a star resting in the net
const ROUND = 40, WARN = 0.85;                   // round length (s), how long a star wobbles before it lets go
const PTS = { star: 2, gold: 5 };
const SPEED = { slow: [1.2, 1.1], mid: [2.0, 1.6], fast: [3.1, 2.2] };   // fall acceleration (m/s2), top speed (m/s)
const FLAT = 0.35;                               // the hoop's up axis must point at least this much up to catch
const SHOOT = { t: 27, warn: 0.6, speed: 4.2 };   // shooting star: when it streaks, twinkle before, speed (m/s)

// The three layouts. drop: where stars hang (booth-local y), spots: [x, z] where they let go, breeze: sideways m/s.
const LAYOUTS = [
  { name: 'Star Tree', dropY: 1.98, spots: grid([-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42], [STAND - 0.86, STAND - 0.7, STAND - 0.55]),
    shootFrom: [-1.3, 4.3, -2.6], shootTo: [0.56, 1.1, STAND - 0.47], seed: 4101 },
  { name: 'Twin Trees', dropY: 1.95, spots: grid([-0.55, -0.42, -0.3, 0.3, 0.42, 0.55], [STAND - 0.84, STAND - 0.68, STAND - 0.56]).concat([[-0.12, STAND - 0.7], [0.12, STAND - 0.7]]),
    sides: true, shootFrom: [1.4, 4.4, -2.6], shootTo: [-0.56, 1.1, STAND - 0.47], seed: 5203 },
  { name: 'Breezy Cloud', dropY: 1.98, spots: grid([-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42], [STAND - 0.84, STAND - 0.7, STAND - 0.57]),
    breeze: 0.38, shootFrom: [-1.2, 4.4, -3.0], shootTo: [0.55, 1.1, STAND - 0.86], seed: 6307 },
];
function grid(xs, zs) { const o = []; for (const z of zs) for (const x of xs) o.push([x, z]); return o; }

const gaussOf = rnd => () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// scripted players: reaction (s), hand speed (m/s), aim error (m), chance to miss seeing a star, shooting-star aim error and miss chance
const BOT = { react: [0.68, 0.48, 0.32], speed: [0.75, 1.15, 1.7], aim: [0.12, 0.085, 0.045], lapse: [0.22, 0.1, 0.02], shootAim: [0.3, 0.17, 0.105], shootLapse: [0.76, 0.46, 0.15], gold: [0, 0.5, 1] };

// how far a star has fallen after tau seconds (gentle acceleration up to a top speed)
function fallDist(sp, tau) { const [a, vm] = SPEED[sp], t1 = vm / a; return tau < t1 ? 0.5 * a * tau * tau : 0.5 * vm * t1 + vm * (tau - t1); }
function fallTime(sp, d) { const [a, vm] = SPEED[sp], t1 = vm / a, d1 = 0.5 * vm * t1; return d < d1 ? Math.sqrt(2 * d / a) : t1 + (d - d1) / vm; }

// The same stars every turn of a layout: rising pace, a quiet sky round the shooting star, every star reachable from the
// last one by a quick hand, golden ones spread through the round. From 14 s on, some stars come in pairs at two far
// apart spots a moment apart: you can only get one, so you pick (the golden one, when there is one).
function choreography(L) {
  const r = rng(L.seed), stars = [];
  let c = 2.2, last = [0, STAND - 0.7], n = 0, flip = 1, ev = 0;
  const add = (c, x, z, sp, gold) => {
    const breeze = L.breeze ? L.breeze * (Math.floor(c / 8) % 2 ? -1 : 1) : 0;
    const fall = fallTime(sp, L.dropY - CATCH_Y);
    const x0 = clamp(x - breeze * fall, -0.52, 0.52);          // a breeze carries it sideways while it falls
    stars.push({ i: n++, c, t: c - fall, x: x0, z, xc: x0 + breeze * fall, sp, breeze, gold, fall });
    return [x0 + breeze * fall, z];
  };
  const speed = k => r() < 0.4 - 0.3 * k ? 'slow' : r() < 0.7 - 0.3 * k ? 'mid' : 'fast';
  // (the stars just before the shooting star land well away from its path, so nobody's net is there by chance)
  const pick = (from, minHop, avoid = false) => {
    let cand = L.spots.filter(([x, z]) => Math.hypot(x - from[0], z - from[1]) > minHop && !(avoid && Math.hypot(x - L.shootTo[0], z - L.shootTo[2]) < 0.55));
    if (!cand.length) cand = [L.spots.reduce((a, b) => Math.hypot(b[0] - from[0], b[1] - from[1]) > Math.hypot(a[0] - from[0], a[1] - from[1]) ? b : a)];
    if (L.sides) { const c2 = cand.filter(([x]) => Math.sign(x) === flip); if (c2.length) cand = c2; flip = r() < 0.75 ? -flip : flip; }
    return cand[Math.floor(r() * cand.length)];
  };
  while (c < ROUND - 1.0) {
    if (c > SHOOT.t - 1.7 && c < SHOOT.t + 1.9) { c = SHOOT.t + 1.9; continue; }
    const k = c / ROUND, gold = ev % 5 === 3, pair = c > 14 && r() < 0.4;
    const avoid = c > SHOOT.t - 6 && c < SHOOT.t;
    const [x, z] = pick(last, 0.18, avoid);
    const at = add(c, x, z, speed(k), gold && !(pair && ev % 2));
    if (pair) { const [x2, z2] = pick(at, 0.5, avoid); add(c + 0.1 + 0.2 * r(), x2, z2, speed(k), gold && !!(ev % 2)); }
    const hop = Math.hypot(at[0] - last[0], at[1] - last[1]);
    last = at; ev++;
    c += Math.max((1.25 - 0.5 * k) * (0.8 + 0.4 * r()), hop / 1.7 + 0.3);
  }
  return stars;
}

function starShape(R, r = R * 0.47) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R;
    if (i) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  s.closePath();
  return s;
}
function starGeo(R) {
  const g = new THREE.ExtrudeGeometry(starShape(R), { depth: R * 0.28, bevelEnabled: true, bevelThickness: R * 0.16, bevelSize: R * 0.12, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -R * 0.14); g.deleteAttribute('uv'); g.computeVertexNormals();
  return g;
}

export default class StarCatch extends Booth {
  static info = {
    id: 'starcatch', name: 'Star Catch', icon: 'star',
    how: 'Pick up the net and catch the falling stars. Golden stars are worth more!', ace: 'Catch the shooting star',
    items: 1, shell: { w: 2.6, d: 2.6, h: 2.9, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.rootQ = this.kit.quatWorld([0, 0, 0]);
    this.invQ = this.rootQ.clone().invert();
    this.stars = choreography(L);
    this.rawAll = this.stars.reduce((s, st) => s + (st.gold ? PTS.gold : PTS.star), 0);

    // ---- open-air: a soft grass patch under the stars, a low picket rail round the sides and back
    k.cyl(1.05, 1.1, 0.03, [0, 0.115, -0.95], p.green, { seg: 28, ground: false });
    this._rail(-1.2, 1.2, -2.25, -0.5);
    // a small star-shaped flowerbed of glowing buds in the grass
    for (const [x, z, c] of [[-0.7, -1.4, p.pink], [0.75, -1.5, p.yellow], [-0.3, -1.85, p.purple], [0.35, -1.9, p.pink], [0.95, -0.85, p.purple], [-0.95, -0.9, p.yellow]]) {
      k.cyl(0.006, 0.006, 0.12, [x, 0.19, z], p.green, { seg: 4 });
      k.sphere(0.03, [x, 0.27, z], c, { seg: 8, glow: true });
    }
    if (this.variant === 0) this._tree(0, -1.55, 1, [[0, -0.55, 0]]);
    else if (this.variant === 1) { this._tree(-1.0, -0.95, 0.85, [[0.55, -0.15, 0.6]]); this._tree(1.0, -0.95, 0.85, [[-0.55, -0.15, -0.6]]); }
    else this._cloud();
    // a little glowing bud under every spot a star can hang from
    if (!L.breeze) for (const [x, z] of L.spots) k.sphere(0.012, [x, L.dropY + 0.07, z], p.bulb2, { glow: true, seg: 6 });

    // ---- the timer: a candle bar on a little stand in the grass, burning down through the round
    k.box(0.04, 0.55, 0.04, [-0.4, 0.3, STAND - 1.15], p.post, { collide: true, mat: 'wood' });
    k.box(0.04, 0.55, 0.04, [0.4, 0.3, STAND - 1.15], p.post, { collide: true, mat: 'wood' });
    k.box(0.86, 0.05, 0.06, [0, 0.6, STAND - 1.15], p.trim, {});
    this.barMat = new THREE.MeshBasicMaterial({ color: p.bulb });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.03), this.barMat);
    this.bar.position.set(0, 0.64, STAND - 1.15);
    this.root.add(this.bar);

    // ---- the stars: one instanced mesh (and one for their soft glow), a colour per star
    const n = this.stars.length;
    this.starMesh = new THREE.InstancedMesh(starGeo(STAR_R), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    this.haloMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(STAR_R * 1.5, 10, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending }), n);
    for (const m of [this.starMesh, this.haloMesh]) { m.frustumCulled = false; this.root.add(m); }
    const cStar = new THREE.Color(p.bulb2).lerp(new THREE.Color(0xffffff), 0.3), cGold = new THREE.Color(p.gold).lerp(new THREE.Color(p.yellow), 0.3);
    this.stars.forEach((s, i) => { const c = s.gold ? cGold : cStar; this.starMesh.setColorAt(i, c); this.haloMesh.setColorAt(i, c); });
    // the shooting star and its tail
    this.shoot = new THREE.Group();
    const sm = new THREE.Mesh(starGeo(STAR_R * 1.25), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.pink).lerp(new THREE.Color(0xffffff), 0.55) }));
    const tail = new THREE.Mesh(new THREE.ConeGeometry(STAR_R * 1.1, 0.9, 10, 1, true).translate(0, -0.45, 0).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: p.pink, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    const glow = new THREE.Mesh(new THREE.SphereGeometry(STAR_R * 2.2, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.shoot.add(sm, tail, glow); this.shoot.userData = { star: sm, tail, glow };
    this.shoot.visible = false;
    this.root.add(this.shoot);
    const a = new V3(...L.shootFrom), b = new V3(...L.shootTo);
    this.shootDir = b.clone().sub(a).normalize();
    this.shootFrom = a;
    this.shootArrive = SHOOT.t;                                  // it passes shootTo at this round time
    this.shootStart = SHOOT.t - a.distanceTo(b) / SHOOT.speed;   // when it starts streaking

    this.prevHoop = null;
    this.decor();
    this.onStep(dt => this._step(dt));
  }

  // ---- round six: a stargazers' garden behind the rail (looked at, never played on: nothing here has a collider)
  decor() {
    const k = this.kit, p = this.pal, r = rand(3131);
    torii(k, p, { z: -2.45, w: 2.3, h: 2.45, post: 0.058 });
    // a star shrine: a stone pillar with a glowing star on top, a ring of stones round its foot
    const sx = 0.72, sz = -2.85;
    k.cyl(0.18, 0.22, 0.12, [sx, 0.16, sz], tint(p.stone, 0.9), { seg: 8 });
    k.cyl(0.06, 0.08, 1.1, [sx, 0.77, sz], tint(p.stone, 1.0), { seg: 8 });
    k.cyl(0.12, 0.09, 0.05, [sx, 1.345, sz], p.dark, { seg: 8, ground: false });
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; k.cone(0.035, 0.11, [sx + Math.sin(a) * 0.06, 1.48 + Math.cos(a) * 0.06, sz], p.bulb2, { rot: [0, 0, -a], seg: 4, glow: true, ground: false }); }
    k.sphere(0.05, [sx, 1.48, sz], p.bulb, { seg: 10, glow: true, ground: false });
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; k.sphere(0.05 + r() * 0.02, [sx + Math.cos(a) * 0.36, 0.11, sz + Math.sin(a) * 0.36], tint(p.stone, 0.85 + r() * 0.2), { seg: 7, scale: [1.2, 0.6, 1] }); }
    // a little star-watching pavilion, its paper walls lit
    pavilion(k, p, -0.62, -2.95, 0.95, 0.15);
    // a constellation strung between two bamboo poles: glowing beads joined by fine wires
    const cx0 = -0.25, cz = -2.6, cy = 1.75, pts = [[-0.45, 0.25], [-0.22, 0.12], [0.0, 0.2], [0.12, -0.02], [0.35, 0.06], [0.2, -0.22], [0.45, -0.25]];
    for (const s of [-1, 1]) k.cyl(0.015, 0.018, 2.2, [cx0 + s * 0.62, 1.2, cz], p.green, { seg: 6 });
    k.cyl(0.004, 0.004, 1.24, [cx0, 2.22, cz], p.dark, { rot: [0, 0, Math.PI / 2], seg: 4, ground: false });
    pts.forEach(([x, y], i) => {
      k.sphere(i === 3 ? 0.026 : 0.018, [cx0 + x, cy + y, cz], i === 3 ? p.bulb : p.bulb2, { seg: 6, glow: true, ground: false });
      if (i) { const [ax, ay] = pts[i - 1], len = Math.hypot(x - ax, y - ay); k.box(len, 0.003, 0.003, [cx0 + (x + ax) / 2, cy + (y + ay) / 2, cz], p.metal, { rot: [0, 0, Math.atan2(y - ay, x - ax)], ground: false, shade: 0 }); }
    });
    // snowy pines and ice behind, a stone lantern by the rail, bamboo at the corners
    pine(k, p, 1.2, -3.2, 1.9, 31);
    pine(k, p, -1.2, -3.25, 1.7, 32);
    iceCliffs(k, p, { x0: -1.4, x1: 1.4, z: -3.45, h: 2.6, seed: 61, depth: 0.5 });
    iceCrystal(k, p, 0.1, 0.1, -3.2, 0.55, 101, true);
    stoneLantern(k, p, -1.0, -2.0, 0.85);
    bamboo(k, p, 1.0, -2.05, 3, 1.7, 19);
    // the timer stand gets caps and a cream band
    for (const s of [-1, 1]) k.sphere(0.03, [s * 0.4, 0.6 + 0.04, STAND - 1.15], p.cream, { seg: 8, ground: false });
    k.box(0.88, 0.012, 0.065, [0, 0.578, STAND - 1.15], p.cream, { ground: false });
  }

  // low picket rail along the sides and the back (open to the sky)
  _rail(x0, x1, z0, z1) {
    const k = this.kit, p = this.pal;
    for (const s of [-1, 1]) {
      k.box(0.04, 0.04, z1 - z0, [s * x1, 0.42, (z0 + z1) / 2], p.trim, { collide: true, mat: 'wood' });
      for (let z = z0; z <= z1 + 1e-6; z += 0.25) k.box(0.035, 0.42, 0.035, [s * x1, 0.21, z], p.post, {});
    }
    k.box(x1 - x0, 0.04, 0.04, [(x0 + x1) / 2, 0.42, z0], p.trim, { collide: true, mat: 'wood' });
    for (let x = x0; x <= x1 + 1e-6; x += 0.25) k.box(0.035, 0.42, 0.035, [x, 0.21, z0], p.post, {});
  }
  // a round friendly tree: trunk, a cloud of leaves, a branch reaching out over where the stars hang
  _tree(x, z, s, arms) {
    const k = this.kit, p = this.pal, L = this.L;
    k.cyl(0.07 * s, 0.11 * s, 2.3 * s, [x, 1.15 * s, z], p.wood, { seg: 10, collide: true, mat: 'wood' });
    const leaf = [p.green, p.teal, p.green];
    for (const [dx, dy, dz, r] of [[0, 2.55, 0, 0.62], [-0.45, 2.35, 0.1, 0.42], [0.45, 2.4, 0.05, 0.45], [0, 2.3, 0.4, 0.45], [0.1, 2.85, -0.1, 0.4]])
      k.sphere(r * s, [x + dx * s, dy * s + (1 - s) * 0.6, z + dz * s], leaf[Math.abs(Math.round(dx * 10)) % 3], { seg: 14 });
    // branches toward the stars
    for (const [ax, , az] of arms) {
      const from = new V3(x, 2.15, z), to = new V3(x + ax * (this.variant === 1 ? 1.25 : 1) , L.dropY + 0.14, STAND - 0.72);
      const steps = 3;
      for (let i = 0; i < steps; i++) {
        const a = from.clone().lerp(to, i / steps), b = from.clone().lerp(to, (i + 1) / steps);
        a.y += Math.sin(i / steps * Math.PI) * 0.12; b.y += Math.sin((i + 1) / steps * Math.PI) * 0.12;
        this._stick(a, b, 0.035 - i * 0.007, p.wood);
      }
      // twigs across the catch area that the stars hang from, with little leaf tufts
      for (const zz of [STAND - 0.86, STAND - 0.7, STAND - 0.55]) {
        const tw = this.variant === 1 ? [x + Math.sign(ax) * 0.4, x + Math.sign(ax) * 1.6] : [-0.5, 0.5];
        this._stick(new V3(Math.min(...tw), L.dropY + 0.1, zz), new V3(Math.max(...tw), L.dropY + 0.1, zz), 0.012, p.wood);
        for (let j = 0; j < 3; j++) k.sphere(0.05, [tw[0] + (tw[1] - tw[0]) * (0.2 + 0.3 * j), L.dropY + 0.14, zz], p.green, { seg: 8 });
      }
      this._stick(new V3(to.x, to.y, STAND - 0.9), new V3(to.x, to.y, STAND - 0.5), 0.02, p.wood);
    }
  }
  _stick(a, b, r, color) {
    const mid = a.clone().add(b).multiplyScalar(0.5), d = b.clone().sub(a);
    const q = new Q().setFromUnitVectors(new V3(0, 1, 0), d.clone().normalize()), e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
    this.kit.cyl(r, r * 1.15, d.length(), mid.toArray(), color, { rot: [e.x, e.y, e.z], seg: 6, ground: false });
  }
  // a plump cloud on two tall poles, with ribbons that show the breeze
  _cloud() {
    const k = this.kit, p = this.pal, L = this.L, y = L.dropY + 0.32, z = STAND - 0.7;
    for (const s of [-1, 1]) k.cyl(0.03, 0.04, y + 0.1, [s * 0.95, (y + 0.1) / 2, z - 0.35], p.post, { seg: 8, collide: true, mat: 'wood' });
    k.box(1.9, 0.04, 0.04, [0, y + 0.05, z - 0.35], p.post, {});
    for (const [dx, dy, dz, r] of [[0, 0.08, 0, 0.3], [-0.32, 0, 0.05, 0.24], [0.33, 0.02, 0.02, 0.25], [-0.6, -0.04, 0, 0.17], [0.62, -0.03, -0.02, 0.18], [0.12, 0.16, -0.18, 0.24], [-0.18, 0.1, 0.18, 0.2]])
      k.sphere(r, [dx, y + dy, z + dz], p.white, { seg: 14, scale: [1, 0.72, 1] });
    k.box(1.3, 0.03, 0.5, [0, y - 0.16, z], p.cream, { ground: false });
    // ribbons on the poles (they swing to show the breeze: moving parts)
    this.ribbons = [];
    for (const s of [-1, 1]) {
      const g = new THREE.BoxGeometry(0.3, 0.05, 0.004).translate(0.15, 0, 0);
      const m = new THREE.Mesh(g, this.game.material(s < 0 ? p.cloth1 : p.accent, 'matte'));
      m.position.set(s * 0.95, y + 0.12, z - 0.35);
      this.root.add(m); this.ribbons.push(m);
    }
  }

  // ------------------------------------------------------------------ the net (a tool)
  makeItem() {
    const p = this.pal, hl = HOOP_D - HOOP_R + 0.02;
    const parts = [
      { geom: new THREE.CylinderGeometry(0.015, 0.018, hl + 0.1, 10), color: p.wood, pos: [0, 0, 0.05 - (hl + 0.1) / 2 + 0.0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.CylinderGeometry(0.021, 0.021, 0.1, 10), color: p.cloth1, pos: [0, 0, 0.0], rot: [Math.PI / 2, 0, 0] },
      { geom: new THREE.SphereGeometry(0.022, 10, 8), color: p.trim, pos: [0, 0, 0.055] },
      { geom: new THREE.TorusGeometry(HOOP_R, 0.011, 8, 32), color: p.gold, pos: [0, 0, -HOOP_D], rot: [Math.PI / 2, 0, 0] },
      // the net bag: a soft bowl under the hoop, open at the top
      { geom: new THREE.SphereGeometry(HOOP_R * 0.97, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), color: p.cream, pos: [0, 0.0, -HOOP_D], scale: [1, 0.95, 1] },
      { geom: new THREE.TorusGeometry(HOOP_R * 0.7, 0.004, 4, 24), color: p.cloth2, pos: [0, -0.09, -HOOP_D], rot: [Math.PI / 2, 0, 0] },
    ];
    // round six: the net's cords (meridians down the bag) and cloth bindings round the hoop
    for (let i = 0; i < 6; i++) parts.push({ geom: new THREE.TorusGeometry(HOOP_R * 0.975, 0.0018, 3, 16, Math.PI), color: p.cloth2, pos: [0, 0, -HOOP_D], rot: [Math.PI, i * Math.PI / 6, 0], scale: [1, 0.95, 1] });
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2; parts.push({ geom: new THREE.TorusGeometry(0.014, 0.004, 4, 8), color: p.cloth1, pos: [Math.cos(a) * HOOP_R, 0, -HOOP_D + Math.sin(a) * HOOP_R], rot: [0, -a, 0] }); }
    parts.push({ geom: new THREE.CylinderGeometry(0.0125, 0.0125, 0.03, 8), color: p.gold, pos: [0, 0, -HOOP_D + HOOP_R + 0.02], rot: [Math.PI / 2, 0, 0] });
    // little lanterns hanging off the hoop
    for (const a of [0.7, 2.44, 4.2]) parts.push({ geom: new THREE.SphereGeometry(0.014, 8, 6), color: p.bulb, pos: [Math.cos(a) * HOOP_R, -0.012, -HOOP_D + Math.sin(a) * HOOP_R], glow: true });
    const geo = merged(parts);
    const t = this.kit.thing(geo, this.game.material(0, 'vertex'), [0.4, 1.2, STAND - 0.1], [
      { type: 'capsule', r: 0.02, hh: (hl + 0.1) / 2, pos: new V3(0, 0, 0.05 - (hl + 0.1) / 2), quat: new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2) },
      { type: 'cyl', r: HOOP_R + 0.01, hh: 0.05, pos: new V3(0, -0.04, -HOOP_D) },
    ], { mat: 'cloth', mass: 0.3 });
    // the stars you have caught pile up in the net
    this.pile = new THREE.InstancedMesh(starGeo(MINI_R), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.bulb2).lerp(new THREE.Color(0xffffff), 0.3) }), 14);
    this.pile.frustumCulled = false;
    this.pileSpots = Array.from({ length: 14 }, (_, i) => {
      const a = i * 2.39996, r = 0.025 + 0.075 * Math.sqrt((i % 9) / 9);
      return new V3(Math.cos(a) * r, -0.075 + (i >= 9 ? 0.03 : 0) + 0.02 * Math.sqrt((i % 9) / 9), -HOOP_D + Math.sin(a) * r);
    });
    t.mesh.add(this.pile);
    this.tool = this.item(t, { kind: 'net', tool: true, holdOffset: new V3(0, 0, 0), holdRot: [0, 0, 0], radius: 0.1 });
    return this.tool;
  }
  slotPos(i, n) { const v = super.slotPos(i, n); v.y += 0.07; return v; }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.t0 = -1; this.rt = -1; this.raw = 0; this.awarded = 0; this.caught = 0; this.golds = 0; this.missed = 0; this.ended = false;
    for (const s of this.stars) { s.state = 'wait'; s.p = new V3(s.x, this.L.dropY, s.z); s.prev = s.p.clone(); }
    this.sh = { state: 'wait', p: this.shootFrom.clone(), prev: this.shootFrom.clone() };
    this.prevHoop = null;
    this.bar.scale.x = 1; this.barMat.color.set(this.pal.bulb);
    this.detail = '';
    this._draw();
  }

  // ------------------------------------------------------------------ the hoop (booth-local), from the net's body pose
  hoop() {
    const b = this.tool.body, t = b.translation(), r = b.rotation(), q = new Q(r.x, r.y, r.z, r.w);
    const c = new V3(0, 0, -HOOP_D).applyQuaternion(q).add(new V3(t.x, t.y, t.z)).applyMatrix4(this.inv);
    const n = new V3(0, 1, 0).applyQuaternion(q).applyQuaternion(this.invQ);
    return { c, n };
  }
  // a point moving from a to b: did it fall in through the hoop (from the open side)? Uses the hoop's pose last step
  // and this step, so scooping up under a star counts too.
  _through(a, b, h0, h1, flatOk = true) {
    if (flatOk && (h0.n.y < FLAT || h1.n.y < FLAT)) return false;
    const s0 = a.clone().sub(h0.c).dot(h0.n), s1 = b.clone().sub(h1.c).dot(h1.n);
    if (!(s0 > 0 && s1 <= 0)) return false;
    const f = s0 / (s0 - s1), hit = a.clone().lerp(b, f), c = h0.c.clone().lerp(h1.c, f), n = h0.n.clone().lerp(h1.n, f).normalize();
    const off = hit.sub(c); off.addScaledVector(n, -off.dot(n));
    return off.length() < HOOP_R + STAR_R * 0.3;
  }

  // ------------------------------------------------------------------ physics rate: stars falling, catches
  _step(dt) {
    if (this.state !== 'play' || this.rt < 0 || this.ended) { this.prevHoop = null; return; }
    this.rt += dt;
    const rt = this.rt, L = this.L;
    const held = this.tool.state === 'held';
    const h1 = held ? this.hoop() : null, h0 = this.prevHoop || h1;
    this.prevHoop = h1;
    for (const s of this.stars) {
      if (s.state === 'wait' && rt >= s.t - WARN) {
        s.state = 'hang';
        if (s.gold) this.game.audio?.play('ding', { pos: this._w(s.p), strength: 0.35 });
      }
      if (s.state === 'hang' && rt >= s.t) s.state = 'fall';
      if (s.state !== 'fall') continue;
      const tau = rt - s.t;
      s.prev.copy(s.p);
      s.p.set(s.x + s.breeze * tau + (L.breeze ? 0.03 * Math.sin(2.1 * tau + s.i) : 0), L.dropY - fallDist(s.sp, tau), s.z);
      if (held && this._through(s.prev, s.p, h0, h1)) { this._catch(s); continue; }
      if (s.p.y < 0.16) { s.state = 'gone'; this.missed++; this.game.fx?.burst?.('sparkle', this._w(s.p), s.gold ? this.pal.gold : this.pal.bulb2, 0.4); }
    }
    // the shooting star
    const sh = this.sh;
    if (sh.state === 'wait' && rt >= this.shootStart - SHOOT.warn) {
      sh.state = 'twinkle';
      this.game.audio?.play('ding', { pos: this._w(this.shootFrom), strength: 0.8 });
      this.game.fx?.say?.('A shooting star!', this._w(new V3(0, 2.3, STAND - 1.0)));
    }
    if (sh.state === 'twinkle' && rt >= this.shootStart) { sh.state = 'fly'; this.game.audio?.play('whoosh', { pos: this._w(this.shootFrom), strength: 1 }); }
    if (sh.state === 'fly') {
      sh.prev.copy(sh.p);
      sh.p.copy(this.shootFrom).addScaledVector(this.shootDir, SHOOT.speed * (rt - this.shootStart));
      // any angle that lets it in through the open side of the hoop counts
      if (held && this._through(sh.prev, sh.p, h0, h1, false)) this._ace();
      else if (sh.p.y < 0.2 || rt > this.shootArrive + 1.2) { sh.state = 'gone'; this.game.fx?.burst?.('sparkle', this._w(sh.p), this.pal.pink, 0.6); }
    }
    if (rt >= ROUND && !this.ended) this._end();
  }
  _w(v) { return v.clone().applyMatrix4(this.root.matrixWorld); }

  _catch(s) {
    s.state = 'caught';
    this.caught++; if (s.gold) this.golds++;
    this.raw += s.gold ? PTS.gold : PTS.star;
    const wp = this._w(s.p);
    const total = Math.min(99, Math.round(99 * this.raw / this.rawAll));
    if (total > this.awarded) { this.award(total - this.awarded, s.gold ? 'golden star!' : '', wp.clone().add(new V3(0, 0.15, 0))); this.awarded = total; }
    this.game.fx?.burst?.('sparkle', wp, s.gold ? this.pal.gold : this.pal.bulb2);
    this.game.audio?.play('ding', { pos: wp, strength: s.gold ? 0.7 : 0.3 });
    this.tool.hand?.pulse(s.gold ? 0.7 : 0.45, s.gold ? 70 : 40);
    this.log.push({ ev: 'catch', i: s.i, gold: s.gold, t: +this.rt.toFixed(2) });
    this.detail = `${this.caught} of ${this.stars.length} stars${this.golds ? `, ${this.golds} golden` : ''}`;
  }
  _ace() {
    const sh = this.sh;
    sh.state = 'caught';
    const wp = this._w(sh.p);
    this.makeAce(wp);
    this.game.fx?.burst?.('confetti', wp, this.pal.pink);
    this.tool.hand?.pulse(1, 150);
    this.log.push({ ev: 'shooting', t: +this.rt.toFixed(2) });
    this.detail = `Caught the shooting star! (${this.caught} stars)`;
    this.ended = true;
    this.later(1.6, () => this.clear());
  }
  _end() {
    this.ended = true;
    this.game.audio?.play('buzzer', { pos: this.kit.toWorld([0, 1.2, STAND - 1.0]) });
    this.detail = `${this.caught} of ${this.stars.length} stars${this.golds ? `, ${this.golds} golden` : ''}`;
    this.later(0.7, () => {
      this.game.fx?.say?.(`${this.caught} stars caught!`, this.kit.toWorld([0, 1.5, STAND - 1.0]));
      this.clear();
    });
  }

  // ------------------------------------------------------------------ per frame: the round clock and drawing
  tick(dt) {
    const tool = this.tool;
    if (tool.state === 'flying' && tool.position.y < this.root.position.y + 0.15) this.toTray(tool);
    if (this.state === 'play' && this.rt < 0 && tool.state === 'held') {
      this.rt = 0;
      this.game.audio?.play('whistle', { pos: this.kit.toWorld([0, 1.3, STAND - 0.8]) });
      this.game.fx?.say?.('Catch the stars!', this.kit.toWorld([0, 1.6, STAND - 1.0]));
    }
    if (this.rt >= 0 && this.state === 'play') {
      this.bar.scale.x = Math.max(0.001, 1 - this.rt / ROUND);
      if (this.rt > ROUND - 5) this.barMat.color.set(Math.floor(this.rt * 4) % 2 ? this.pal.red : this.pal.bulb);
    }
    this._draw();
  }
  idleTick() { this._draw(); }

  _draw() {
    const m = new THREE.Matrix4(), hide = new THREE.Matrix4().makeScale(0, 0, 0), q = new Q(), s = new V3(), e = new THREE.Euler();
    const t = this.game.phys.time, rt = this.rt ?? -1;
    this.stars.forEach((st, i) => {
      let show = false, sc = 1;
      if (st.state === 'hang') { show = true; const k = clamp((rt - (st.t - WARN)) / 0.25, 0, 1); sc = 0.4 + 0.6 * k; e.set(0, 0, Math.sin(t * 22) * 0.25 * k); }
      else if (st.state === 'fall') { show = true; e.set(0, 0, (rt - st.t) * (st.sp === 'fast' ? 4 : 2) * (st.i % 2 ? 1 : -1)); }
      else if (this.state !== 'play' || rt < 0) {
        // before the round: the first few stars twinkle on their branches to say hello
        show = i < 6; sc = 0.75 + 0.15 * Math.sin(t * 2 + i); e.set(0, 0, Math.sin(t * 0.8 + i) * 0.3);
        if (show && st.p) st.p.set(st.x, this.L.dropY, st.z);
      }
      if (show) {
        const p = st.p || new V3(st.x, this.L.dropY, st.z);
        q.setFromEuler(e); s.setScalar(sc * (st.gold ? 1.2 : 1));
        m.compose(p, q, s);
        this.starMesh.setMatrixAt(i, m);
        s.setScalar(sc * (st.gold ? 1.3 : 1) * (0.9 + 0.12 * Math.sin(t * 6 + i)));
        m.compose(p, q.identity(), s);
        this.haloMesh.setMatrixAt(i, m);
      } else { this.starMesh.setMatrixAt(i, hide); this.haloMesh.setMatrixAt(i, hide); }
    });
    this.starMesh.instanceMatrix.needsUpdate = true; this.haloMesh.instanceMatrix.needsUpdate = true;
    // the net's pile
    const n = Math.min(this.pileSpots.length, (this.state === 'play' || this.state === 'wrap') ? this.caught || 0 : 0);
    for (let i = 0; i < this.pileSpots.length; i++) {
      if (i < n) { q.setFromEuler(e.set(-Math.PI / 2 + 0.3 * Math.sin(i), i, 0)); m.compose(this.pileSpots[i], q, s.setScalar(1)); this.pile.setMatrixAt(i, m); }
      else this.pile.setMatrixAt(i, hide);
    }
    this.pile.instanceMatrix.needsUpdate = true;
    // the shooting star
    const sh = this.sh;
    this.shoot.visible = !!sh && (sh.state === 'twinkle' || sh.state === 'fly');
    if (this.shoot.visible) {
      this.shoot.position.copy(sh.p);
      this.shoot.quaternion.setFromUnitVectors(new V3(0, 0, 1), this.shootDir);
      const tw = sh.state === 'twinkle';
      this.shoot.userData.tail.visible = !tw;
      this.shoot.userData.star.rotation.z = t * 6;
      this.shoot.scale.setScalar(tw ? 0.7 + 0.5 * Math.abs(Math.sin(t * 9)) : 1);
    }
    // ribbons lean with the breeze
    if (this.ribbons) {
      const br = this.L.breeze * (Math.floor(Math.max(0, rt) / 8) % 2 ? -1 : 1);
      for (const r of this.ribbons) { r.rotation.y = br > 0 ? 0.15 * Math.sin(t * 5) : Math.PI + 0.15 * Math.sin(t * 5); r.rotation.z = -0.25 + 0.1 * Math.sin(t * 7); }
    }
  }

  afterThrow(item) { if (item === this.tool) this.toTray(item); }
  finish() {
    const t = this.tool;
    if (t.hand) { t.hand.held = null; t.hand.holdBtn = null; }
    this.toTray(t);
    super.finish();
  }
  aimTargets() { return this.L.spots.map(([x, z]) => this.kit.toWorld([x, CATCH_Y, z])); }

  // ------------------------------------------------------------------ a scripted player
  // Picks up the net (that starts the round), holds it flat, and after a reaction time moves it under where each star
  // will reach catch height, at a hand speed and with an aim error by skill. Watches for the shooting star.
  async bot(d, skill = 0.7, rnd = Math.random) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const side = this.side === -1 ? 'left' : 'right';
    const g = gaussOf(rnd);
    const P = {}; for (const key in BOT) P[key] = bySkill(skill, BOT[key]);
    P.lapse = clamp(P.lapse, 0, 1); P.shootLapse = clamp(P.shootLapse, 0, 1);
    const off = new V3(0, 0, -HOOP_D);                       // hoop centre from the grip, item frame
    const handFor = c => this.kit.toWorld(c.clone().sub(off));
    await d.grab(side, this.tool, this.kit.toWorld([0.2 * (this.side || 1), 1.1, STAND - 0.05]));
    const hoop = new V3(0.05 * (this.side || 1), CATCH_Y - 0.06, STAND - 0.7);
    await d.move(side, handFor(hoop), 0.35, this.rootQ.clone());
    const plans = new Map();                                 // star -> { seeAt, aim }
    let shPlan = null;
    await d.custom(side, (h, t, dt) => {
      if (!alive() || this.ended) return true;
      const rt = this.rt;
      for (const s of this.stars) if (!plans.has(s) && (s.state === 'hang' || s.state === 'fall'))
        plans.set(s, { seeAt: rnd() < P.lapse ? Infinity : s.t - WARN + Math.max(0.12, P.react + 0.1 * g()), aim: new V3(P.aim * g() * (s.breeze ? 1.4 : 1), 0, P.aim * g()), prefer: s.gold && rnd() < P.gold });
      let goal = null, speed = P.speed;
      // the shooting star wins over everything
      if (this.sh.state === 'twinkle' || this.sh.state === 'fly') {
        if (!shPlan) {
          const y = CATCH_Y;
          const k = (y - this.shootFrom.y) / this.shootDir.y, at = this.shootFrom.clone().addScaledVector(this.shootDir, k);
          shPlan = { seeAt: rnd() < P.shootLapse ? Infinity : this.shootStart - SHOOT.warn + Math.max(0.15, P.react + 0.1 * g()), aim: at.add(new V3(P.shootAim * g(), 0.35 * P.shootAim * g(), P.shootAim * g())) };
        }
        if (rt >= shPlan.seeAt) { goal = shPlan.aim.clone().add(new V3(0, -0.02, 0)); speed = P.speed * 1.3; }
      }
      if (!goal) {
        // the next star it has seen that is still above the net, soonest first
        const cand = this.stars.filter(s => (s.state === 'hang' || s.state === 'fall') && plans.get(s).seeAt <= rt && s.p.y > hoop.y - 0.02)
          .sort((a, b) => a.c - b.c);
        // a pair: a player who knows the game goes for the golden one
        if (cand.length > 1 && cand[1].gold && !cand[0].gold && cand[1].c - cand[0].c < 0.4 && plans.get(cand[1]).prefer) cand.unshift(cand.splice(1, 1)[0]);
        for (const s of cand) {
          const at = new V3(s.xc, CATCH_Y - 0.06, s.z).add(plans.get(s).aim);
          const tLeft = s.t + fallTime(s.sp, this.L.dropY - at.y) - rt;
          if (hoop.distanceTo(at) / speed < tLeft + 0.05) { goal = at; break; }
        }
      }
      if (goal) {
        goal.x = clamp(goal.x, -0.72, 0.72); goal.z = clamp(goal.z, STAND - 1.05, STAND - 0.33); goal.y = clamp(goal.y, 0.85, 1.45);
        const dv = goal.clone().sub(hoop), step = speed * dt;
        if (dv.length() <= step) hoop.copy(goal); else hoop.addScaledVector(dv.normalize(), step);
      }
      h.pos.copy(handFor(hoop)); h.quat.copy(this.rootQ);
      h.aimPos.copy(h.pos); h.aimQuat.copy(h.quat);
      return false;
    });
  }
}

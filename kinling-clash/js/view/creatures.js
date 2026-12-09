// Kinling models, built from the `body` recipe of each species in js/data/roster.js. No model files: every creature is
// put together from rounded shapes, like a vinyl toy, then merged so the headset draws it cheaply.
//
// How a kinling is built:
//  - A plan (quad, biped, bird, float, serpent, bug, crab) makes the body, legs, head and the "anchors" the parts hang on
//    (head centre and size, top of the back, tail root, shoulders). TWEAK below shapes each species (long legs, low body...).
//  - Every part token in the recipe (ears-*, tail-*, horn-*, back-*, face-*, wings-*, extra-*) adds its pieces.
//  - SPECIAL adds what the lore line asks for that no token covers (the fish in Pondybara's pond, Sunjelly's tentacles...).
//  - Pieces are tied to bones (body, head, eyes, ears, tail, legs, arms, wings, orbit, flames) and merged into at most three
//    skinned meshes that share the bones: opaque (lit, vertex colored), glow (unlit) and glass (see-through). So a kinling
//    costs 2-3 draw calls and animates by turning a dozen bones. Materials are shared by every kinling.
//  - The model is built at roughly 1 unit tall and scaled so it stands species.body.size * opts.scale metres high,
//    feet on y = 0, facing +Z.
import { THREE, V3, HEADLESS, clamp } from '../core/util.js';
import { mergeGeometries } from '../../lib/addons/BufferGeometryUtils.js';
import { BY_SPECIES } from '../data/roster.js';

// ------------------------------------------------------------------------------------------------ shared materials
const MAT = {};
function mats() {
  if (MAT.o) return MAT;
  MAT.o = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 34, specular: 0x2a2a2a });
  MAT.g = new THREE.MeshBasicMaterial({ vertexColors: true });
  MAT.t = new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.62, shininess: 100, specular: 0xffffff, depthWrite: false });
  MAT.flash = new Map();
  return MAT;
}
function flashMat(color) {
  const m = mats().flash;
  if (!m.has(color)) m.set(color, new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 34, specular: 0x2a2a2a, emissive: new THREE.Color(color), emissiveIntensity: 0.75 }));
  return m.get(color);
}

// ------------------------------------------------------------------------------------------------ per-species shaping
// legLen, bodyLen, bodyH, bodyW, headR, headY, headZ, neck, snout (length), eyeA (spread), eyeB (height), eyeR, shape (float)
const TWEAK = {
  waxlin:     { legLen: 0.5, bodyLen: 1.35, bodyH: 0.85, headR: 0.72, snout: 1.6, headY: 0.4 },
  anvilox:    { legLen: 0.9, bodyLen: 1.05, bodyH: 1.2, bodyW: 1.15, headR: 1.0, headY: 0.35, headZ: 1.0, hoof: true },
  calderock:  { legLen: 0.42, bodyLen: 1.55, bodyH: 0.7, bodyW: 1.05, headR: 0.85, headY: 0.3, snout: 2.2, eyeB: 0.42, eyeA: 0.5 },
  pondybara:  { legLen: 0.55, bodyLen: 1.3, bodyH: 1.05, bodyW: 1.05, headR: 0.95, headL: 1.35, headH: 0.9, headW: 0.85, snout: 1.7, headY: 0.55, earS: 0.6 },
  mossadillo: { legLen: 0.45, bodyLen: 1.0, bodyH: 1.05, headR: 0.75, snout: 1.2, headY: 0.4 },
  okafern:    { legLen: 1.9, bodyLen: 0.95, bodyH: 0.9, bodyW: 0.85, headR: 0.85, neck: 1.6, snout: 1.3, hoof: true },
  stratosail: { legLen: 0.5, bodyLen: 0.85, bodyH: 0.9, headR: 1.05, headY: 0.8 },
  gemmole:    { legLen: 0.42, bodyLen: 1.05, bodyH: 1.0, bodyW: 1.1, headR: 0.85, snout: 1.4, headY: 0.35 },
  cragibex:   { legLen: 1.55, bodyLen: 0.95, bodyH: 0.95, bodyW: 0.9, headR: 0.85, neck: 1.25, snout: 1.1, hoof: true },
  voltypus:   { legLen: 0.42, bodyLen: 1.15, bodyH: 0.85, bodyW: 1.1, headR: 0.85, headY: 0.3 },
  hoarstag:   { legLen: 2.0, bodyLen: 0.95, bodyH: 0.85, bodyW: 0.8, headR: 0.8, neck: 1.7, snout: 1.25, hoof: true },
  fadeleon:   { legLen: 0.75, bodyLen: 1.3, bodyH: 0.8, bodyW: 0.75, headR: 0.9, headY: 0.45, headL: 1.25, eyeA: 0.85, eyeR: 1.15, splay: 1.45, ghost: true, legR: 0.7 },
  stormtapir: { legLen: 0.95, bodyLen: 1.2, bodyH: 1.15, bodyW: 1.1, headR: 0.9, headY: 0.45 },
  orrerine:   { legLen: 1.45, bodyLen: 0.95, bodyH: 0.95, bodyW: 0.9, headR: 0.9, neck: 1.35, snout: 1.15, hoof: true },
  // bipeds
  slowbloom:  { bodyH: 1.1, bodyW: 1.05, armLen: 1.9, headR: 0.95, legLen: 0.8 },
  coilemur:   { bodyH: 1.0, bodyW: 0.9, armLen: 1.2, headR: 0.95, legLen: 1.3 },
  ayegloom:   { bodyH: 0.95, bodyW: 0.85, armLen: 1.4, headR: 1.0, legLen: 1.1 },
  glowkka:    { bodyH: 1.0, bodyW: 1.1, armLen: 0.8, headR: 1.05, legLen: 0.9 },
  jerbreeze:  { bodyH: 0.85, bodyW: 0.85, armLen: 0.6, headR: 1.0, legLen: 1.6, bigFeet: true },
  // birds
  pokerbill:  { legLen: 0.6, bodyW: 1.15, bodyH: 1.15, bodyLen: 1.0, neck: 0.5, headR: 0.9, noWings: true },
  galebill:   { legLen: 1.6, bodyW: 0.95, neck: 1.4, headR: 1.25 },
  prismbill:  { legLen: 0.9, neck: 1.0, headR: 1.0 },
  // floats
  lenscoil:   { shape: 'nautilus' },
  spiraltusk: { shape: 'whale' },
  ampfly:     { shape: 'fly' },
  duskmoth:   { shape: 'moth' },
  eclipsmoth: { shape: 'moth', bodyLen: 1.2 },
  sunjelly:   { shape: 'jelly' },
  boombat:    { shape: 'bat' },
  hymnatee:   { shape: 'whale', bodyW: 1.25, bodyH: 1.15 },
  voidkoi:    { shape: 'fish' },
  // serpents, bugs, crabs
  frillfrost: { segs: 5, legs: true, headR: 1.15 },
  glaciwyrm:  { segs: 7, legs: true, headR: 0.95, rise: 1.4 },
  tumbleroch: { kind: 'louse' },
  chirpit:    { kind: 'cricket' },
  cubecrab:   {},
};

// ------------------------------------------------------------------------------------------------ geometry helpers
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), UP = new V3(0, 1, 0);
const v = (x, y, z) => new V3(x, y, z);
function X(g, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  _e.set(r[0], r[1], r[2]); _q.setFromEuler(_e);
  _m.compose(p.isVector3 ? p : v(p[0], p[1], p[2]), _q, Array.isArray(s) ? v(s[0], s[1], s[2]) : v(s, s, s));
  return g.applyMatrix4(_m);
}
// Point a Y-up geometry along `dir`, then move it to `pos`.
function aim(g, pos, dir, spin = 0) {
  if (spin) g.rotateY(spin);
  _q.setFromUnitVectors(UP, dir.clone().normalize());
  _m.makeRotationFromQuaternion(_q); g.applyMatrix4(_m);
  return g.translate(pos.x, pos.y, pos.z);
}
// A tapered tube between two points.
function seg(a, b, r1, r2 = r1, s = 8) {
  const d = b.clone().sub(a), L = d.length();
  const g = new THREE.CylinderGeometry(r2, r1, L, s, 1, false);
  g.translate(0, L / 2, 0);
  return aim(g, a, d);
}
const sph = (r, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);
const ell = (p, s, w = 10, h = 7, rot = [0, 0, 0]) => X(sph(1, w, h), p, rot, s);
const cone = (r, h, s = 9) => new THREE.ConeGeometry(r, h, s, 1);
const oct = (r) => new THREE.OctahedronGeometry(r, 0);

const col = c => new THREE.Color(c);
const mix = (a, b, t) => col(a).lerp(col(b), t);
const shade = (c, k) => { const o = col(c); o.multiplyScalar(k); return o; };
const DARK = '#1f1b24', WHITE = '#fbf8f2', GOLD = '#e8b84a';

// ------------------------------------------------------------------------------------------------ the builder
class Builder {
  constructor(sp, C, opts) {
    this.sp = sp; this.C = C; this.opts = opts;
    this.tw = TWEAK[sp.id] || {};
    this.parts = new Set(sp.body.parts);
    this.layers = { o: [], g: [], t: [] };
    this.bones = {}; this.boneList = []; this.boneWorld = {};
    this.flames = []; this.A = {};
    this.mainLayer = this.tw.ghost ? 't' : 'o';
    this.seed = (opts.seed ?? hash(sp.id)) >>> 0;
    this.bone('root', null, [0, 0, 0]);
  }
  has(p) { return this.parts.has(p); }
  rand() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }
  bone(name, parent, at) {
    if (this.bones[name]) return this.bones[name];
    const b = new THREE.Bone(); b.name = name;
    const w = at.isVector3 ? at.clone() : v(at[0], at[1], at[2]);
    this.boneWorld[name] = w;
    if (parent) { const pw = this.boneWorld[parent]; b.position.copy(w).sub(pw); this.bones[parent].add(b); }
    else b.position.copy(w);
    b.userData.i = this.boneList.length;
    this.bones[name] = b; this.boneList.push(b);
    return b;
  }
  flame(parent, at) { const n = 'flame' + this.flames.length; this.bone(n, parent, at); this.flames.push(n); return n; }
  // Add a piece: geometry already in model space, a color, the bone it moves with, the layer (o / g / t).
  // paint: { belly: 'down'|'front', bellyColor, grad: [color, y0, y1] }
  add(g, color, bone = 'body', layer = 'o', paint = null) {
    if (!this.bones[bone]) bone = 'body';
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, n = P.count;
    const cols = new Float32Array(n * 3), base = col(color), bc = paint?.bellyColor ? col(paint.bellyColor) : null, tmp = new THREE.Color();
    const cy = paint?.center ?? 0;
    for (let i = 0; i < n; i++) {
      tmp.copy(base);
      if (bc) {
        let w = 0;
        if (paint.belly === 'down') w = clamp((-N.getY(i) - 0.05) * 2.2, 0, 1);
        else if (paint.belly === 'front') w = clamp((N.getZ(i) - 0.35) * 2.5, 0, 1) * clamp((cy - P.getY(i)) * 6 + 1.2, 0, 1);
        if (w > 0) tmp.lerp(bc, w * w * (3 - 2 * w));
      }
      if (paint?.grad) { const [gc, y0, y1] = paint.grad; tmp.lerp(col(gc), clamp((P.getY(i) - y0) / (y1 - y0), 0, 1)); }
      cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), bi = this.bones[bone].userData.i;
    for (let i = 0; i < n; i++) { si[i * 4] = bi; sw[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    this.layers[layer].push(g);
    return g;
  }
  // A point on the body ellipsoid: u along the length (-1 back .. 1 front), a = angle from the top (+ = left/+x).
  onBody(u, a, lift = 0) {
    const b = this.A.body, s = Math.sqrt(Math.max(0, 1 - u * u));
    const p = v(b.c.x + b.r[0] * s * Math.sin(a), b.c.y + b.r[1] * s * Math.cos(a), b.c.z + b.r[2] * u);
    const n = v((p.x - b.c.x) / (b.r[0] ** 2), (p.y - b.c.y) / (b.r[1] ** 2), (p.z - b.c.z) / (b.r[2] ** 2)).normalize();
    return { p: p.addScaledVector(n, lift), n };
  }
  onHead(ax, ay, k = 1) {   // ax: angle left/right from forward, ay: angle up from the equator
    const h = this.A.head;
    const d = v(Math.sin(ax) * Math.cos(ay), Math.sin(ay), Math.cos(ax) * Math.cos(ay));
    return { p: h.c.clone().addScaledVector(d, h.r * k), n: d };
  }
}
function hash(s) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

// ------------------------------------------------------------------------------------------------ plans
const PLANS = {
  quad(B) {
    const t = B.tw, C = B.C;
    const legL = 0.3 * (t.legLen ?? 1), bl = 0.5 * (t.bodyLen ?? 1), bh = 0.28 * (t.bodyH ?? 1), bw = 0.34 * (t.bodyW ?? 1);
    const by = legL + bh * 0.62;
    B.bone('body', 'root', [0, by, 0]);
    B.A.body = { c: v(0, by, 0), r: [bw, bh, bl] };
    const L = B.mainLayer;
    B.add(ell([0, by, 0], [bw, bh, bl], 14, 10), C.main, 'body', L, { belly: 'down', bellyColor: C.belly });
    const lr = 0.075 * (0.8 + 0.25 * (t.bodyW ?? 1)) * (legL > 0.55 ? 0.62 : legL > 0.4 ? 0.85 : 1.05) * (t.legR ?? 1);
    B.A.legR = lr;
    const legs = [['legFL', 1, 1], ['legFR', -1, 1], ['legBL', 1, -1], ['legBR', -1, -1]];
    for (const [n, sx, sz] of legs) {
      const hip = v(sx * bw * 0.58, by - bh * 0.25, sz * bl * 0.58);
      B.bone(n, 'body', hip);
      const foot = v(hip.x * (t.splay ?? 1), 0.03, hip.z + 0.01);
      B.add(seg(foot, hip, lr * 0.95, lr * 1.25), C.main, n, L);
      if (legL > 0.55) B.add(ell(hip.clone().lerp(foot, 0.45), [lr * 1.15, lr * 1.3, lr * 1.15], 7, 5), C.main, n, L);   // a knee
      B.add(ell([foot.x, 0.03, foot.z + 0.01], [lr * 1.25, lr * 0.7, lr * 1.45], 10, 6), t.hoof ? '#3a302a' : shade(C.belly, 0.8), n, L);
    }
    const hr = 0.24 * (t.headR ?? 1), neck = t.neck ?? 1;
    const hc = v(0, by + bh * (0.35 + 0.6 * (t.headY ?? 1)) + (neck - 1) * 0.32, bl * (t.headZ ?? 0.92) + hr * 0.45 + (neck - 1) * 0.05);
    const nb = v(0, by + bh * 0.3, bl * 0.72);
    B.bone('head', 'body', nb);
    B.add(seg(nb, hc.clone().add(v(0, -hr * 0.2, -hr * 0.3)), hr * 0.72, hr * 0.62, 10), C.main, 'head', L, { belly: 'down', bellyColor: C.belly });
    B.add(ell(hc, [hr * (t.headW ?? 1), hr * 0.92 * (t.headH ?? 1), hr * 1.02 * (t.headL ?? 1)], 11, 8), C.main, 'head', L, { belly: 'down', bellyColor: C.belly });
    B.A.head = { c: hc, r: hr };
    B.A.tail = { p: v(0, by + bh * 0.2, -bl * 0.92), dir: v(0, 0.4, -1).normalize() };
    B.A.back = { p: v(0, by + bh, 0), len: bl, wid: bw };
    B.A.shoulder = v(bw * 0.8, by + bh * 0.35, bl * 0.3);
    B.A.arm = null;
  },
  biped(B) {
    const t = B.tw, C = B.C;
    const legL = 0.1 * (t.legLen ?? 1), bh = 0.3 * (t.bodyH ?? 1), bw = 0.27 * (t.bodyW ?? 1), bd = 0.24 * (t.bodyW ?? 1);
    const by = legL + bh * 0.85;
    B.bone('body', 'root', [0, by, 0]);
    B.A.body = { c: v(0, by, 0), r: [bw, bh, bd] };
    B.add(ell([0, by, 0], [bw, bh, bd], 16, 12), C.main, 'body', 'o', { belly: 'front', bellyColor: C.belly, center: by + bh * 0.4 });
    for (const [n, sx] of [['legL', 1], ['legR', -1]]) {
      const hip = v(sx * bw * 0.5, by - bh * 0.55, 0);
      B.bone(n, 'body', hip);
      B.add(seg(v(hip.x, 0.04, hip.z), hip, 0.07, 0.09), C.main, n);
      const fl = t.bigFeet ? 1.9 : 1;
      B.add(ell([hip.x, 0.035, 0.05 * fl], [0.075, 0.045, 0.1 * fl], 10, 6), shade(C.belly, 0.85), n);
    }
    const al = 0.2 * (t.armLen ?? 1);
    for (const [n, sx] of [['armL', 1], ['armR', -1]]) {
      const sh = v(sx * bw * 0.9, by + bh * 0.3, 0.03);
      B.bone(n, 'body', sh);
      const hand = sh.clone().add(v(sx * 0.04, -al, 0.06 + al * 0.15));
      B.add(seg(sh, hand, 0.055, 0.045), C.main, n);
      B.add(ell(hand, [0.05, 0.045, 0.05], 7, 5), shade(C.belly, 0.9), n);
      B.A[n] = hand;
    }
    const hr = 0.3 * (t.headR ?? 1);
    const hc = v(0, by + bh * 0.82 + hr * 0.7, 0.03);
    B.bone('head', 'body', [0, by + bh * 0.7, 0]);
    B.add(ell(hc, [hr * 1.04, hr * 0.94, hr * 0.96], 16, 12), C.main, 'head', 'o', { belly: 'front', bellyColor: C.belly, center: hc.y - hr * 0.1 });
    B.A.head = { c: hc, r: hr };
    B.A.tail = { p: v(0, by - bh * 0.5, -bd * 0.85), dir: v(0, 0.15, -1).normalize() };
    B.A.back = { p: v(0, by + bh * 0.6, -bd * 0.6), len: bd, wid: bw };
    B.A.shoulder = v(bw * 0.9, by + bh * 0.4, -0.02);
  },
  bird(B) {
    const t = B.tw, C = B.C;
    const legL = 0.28 * (t.legLen ?? 1), br = 0.27;
    const bw = br * (t.bodyW ?? 1), bh = br * (t.bodyH ?? 1), bl = br * 1.3 * (t.bodyLen ?? 1);
    const by = legL + bh * 0.75;
    B.bone('body', 'root', [0, by, 0]);
    B.A.body = { c: v(0, by, 0), r: [bw, bh, bl] };
    B.add(ell([0, by, 0], [bw, bh, bl], 16, 12, [-0.18, 0, 0]), C.main, 'body', 'o', { belly: 'down', bellyColor: C.belly });
    for (const [n, sx] of [['legL', 1], ['legR', -1]]) {
      const hip = v(sx * bw * 0.4, by - bh * 0.6, 0.02);
      B.bone(n, 'body', hip);
      const legC = t.legLen > 1.2 ? '#3a3a3a' : shade(C.accent, 0.9);
      B.add(seg(v(hip.x, 0.02, hip.z), hip, 0.025, 0.035, 6), legC, n);
      for (const a of [-0.5, 0, 0.5]) B.add(seg(v(hip.x, 0.015, hip.z), v(hip.x + Math.sin(a) * 0.09, 0.012, hip.z + Math.cos(a) * 0.09), 0.018, 0.012, 5), legC, n);
      B.add(sph(0.032, 6, 5).translate(hip.x, 0.025, hip.z), legC, n);
    }
    const hr = 0.2 * (t.headR ?? 1), neck = t.neck ?? 1;
    const hc = v(0, by + bh * 0.55 + 0.17 * neck, bl * 0.72 + 0.04 * neck);
    const nb = v(0, by + bh * 0.4, bl * 0.55);
    B.bone('head', 'body', nb);
    if (neck > 0.7) B.add(seg(nb, hc, hr * 0.75, hr * 0.62, 10), C.main, 'head', 'o', { belly: 'down', bellyColor: C.belly });
    B.add(ell(hc, [hr, hr, hr * 1.05], 14, 11), C.main, 'head', 'o', { belly: 'down', bellyColor: C.belly });
    B.A.head = { c: hc, r: hr };
    B.A.tail = { p: v(0, by + bh * 0.1, -bl * 0.9), dir: v(0, 0.35, -1).normalize() };
    B.A.back = { p: v(0, by + bh, -0.02), len: bl, wid: bw };
    B.A.shoulder = v(bw * 0.88, by + bh * 0.25, bl * 0.2);
  },
  float(B) {
    const t = B.tw, C = B.C, shape = t.shape || 'blob';
    const hover = 0.3;
    if (shape === 'whale' || shape === 'fish') {
      const bw = 0.27 * (t.bodyW ?? 1), bh = 0.26 * (t.bodyH ?? 1), bl = 0.55;
      const by = hover + bh;
      B.bone('body', 'root', [0, by, 0]);
      B.A.body = { c: v(0, by, 0), r: [bw, bh, bl] };
      B.add(ell([0, by, 0.05], [bw, bh, bl], 18, 12), C.main, 'body', 'o', { belly: 'down', bellyColor: C.belly });
      B.bone('head', 'body', [0, by, bl * 0.3]);
      const hr = bh * 0.95;
      B.A.head = { c: v(0, by + bh * 0.1, bl * 0.55), r: hr };
      B.A.tail = { p: v(0, by, -bl * 0.85), dir: v(0, 0.1, -1).normalize() };
      B.A.back = { p: v(0, by + bh, 0), len: bl, wid: bw };
      B.A.shoulder = v(bw * 0.85, by - bh * 0.25, bl * 0.25);
      B.A.noHeadMesh = true;
    } else if (shape === 'jelly') {
      const r = 0.3, by = hover + 0.12;
      B.bone('body', 'root', [0, by, 0]);
      B.A.body = { c: v(0, by + r * 0.35, 0), r: [r, r * 0.8, r] };
      const bell = new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
      B.add(X(bell, [0, by, 0], [0, 0, 0], [1, 1.05, 1]), C.main, 'body', 't');
      B.add(X(new THREE.SphereGeometry(r * 0.98, 16, 4, 0, Math.PI * 2, Math.PI * 0.52, 0.12), [0, by + 0.005, 0]), C.accent, 'body', 'o');
      B.bone('head', 'body', [0, by + r * 0.4, 0]);
      B.A.head = { c: v(0, by + r * 0.45, 0.02), r: r * 0.82 };
      B.A.tail = { p: v(0, by, 0), dir: v(0, -1, 0) };
      B.A.back = { p: v(0, by + r * 1.05, 0), len: r, wid: r };
      B.A.shoulder = v(r * 0.9, by + 0.05, 0);
      B.A.noHeadMesh = true;
    } else if (shape === 'nautilus') {
      const by = hover + 0.18;
      B.bone('body', 'root', [0, by, 0]);
      B.A.body = { c: v(0, by, -0.05), r: [0.2, 0.26, 0.26] };
      B.bone('head', 'body', [0, by, 0.12]);
      const hr = 0.17;
      B.add(ell([0, by - 0.02, 0.17], [hr * 1.05, hr * 0.95, hr], 14, 10), C.belly, 'head');
      B.A.head = { c: v(0, by - 0.02, 0.17), r: hr };
      B.A.tail = { p: v(0, by - 0.12, 0.18), dir: v(0, -0.5, 1).normalize() };
      B.A.back = { p: v(0, by + 0.2, -0.05), len: 0.2, wid: 0.2 };
      B.A.shoulder = v(0.16, by - 0.05, 0.1);
      B.A.noHeadMesh = true;
    } else {
      // fly / moth / bat / blob: a round body with the head on the front of it
      const r = shape === 'fly' ? 0.17 : shape === 'moth' ? 0.16 : 0.24;
      const by = hover + r + 0.05;
      const bl = r * (shape === 'moth' ? 1.5 * (t.bodyLen ?? 1) : shape === 'fly' ? 1.25 : 1);
      B.bone('body', 'root', [0, by, 0]);
      B.A.body = { c: v(0, by, -0.02), r: [r, r * (shape === 'bat' ? 1 : 0.95), bl] };
      B.add(ell([0, by, -0.02], [r, r * (shape === 'bat' ? 1 : 0.95), bl], 16, 12, shape === 'moth' ? [-0.35, 0, 0] : [0, 0, 0]), C.main, 'body', 'o', { belly: 'down', bellyColor: C.belly });
      const hr = shape === 'bat' ? r * 0.92 : r * 0.82;
      const hc = shape === 'bat' ? v(0, by + r * 0.55, r * 0.35) : v(0, by + r * 0.35, bl * 0.75);
      B.bone('head', 'body', [0, by + r * 0.2, r * 0.3]);
      B.add(ell(hc, [hr, hr * 0.95, hr], 14, 11), C.main, 'head', 'o', { belly: 'down', bellyColor: C.belly });
      B.A.head = { c: hc, r: hr };
      B.A.tail = { p: v(0, by - r * 0.1, -bl * 0.9), dir: v(0, -0.2, -1).normalize() };
      B.A.back = { p: v(0, by + r, 0), len: bl, wid: r };
      B.A.shoulder = v(r * 0.7, by + r * 0.35, 0);
    }
    B.A.float = true;
  },
  serpent(B) {
    const t = B.tw, C = B.C, n = t.segs ?? 5, rise = t.rise ?? 1;
    const r0 = 0.13, base = 0.13;
    B.bone('body', 'root', [0, base, 0.1]);
    B.bone('mid', 'body', [0, base, -0.12]);
    B.bone('tail', 'mid', [0, base, -0.32]);
    let z = 0.25, pts = [];
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1), r = r0 * (1.05 - 0.6 * k * k);
      const x = Math.sin(k * 3.4) * 0.07;
      pts.push({ p: v(x, r * 0.92, z), r });
      z -= r * 1.05;
    }
    pts.forEach(({ p, r }, i) => {
      const bone = p.z > -0.05 ? 'body' : p.z > -0.3 ? 'mid' : 'tail';
      B.add(ell(p, [r * 1.05, r, r * 1.25], 11, 7), C.main, bone, 'o', { belly: 'down', bellyColor: C.belly });
      if (i) B.add(seg(pts[i - 1].p, p, pts[i - 1].r * 0.92, r * 0.92, 10), C.main, bone, 'o', { belly: 'down', bellyColor: C.belly });
    });
    B.A.body = { c: v(0, base + 0.09, 0.05), r: [r0, r0, 0.3] };
    const hr = 0.17 * (t.headR ?? 1);
    const front = pts[0].p;
    const hc = v(0, front.y + 0.13 * rise + hr * 0.4, front.z + hr * 0.75);
    B.bone('head', 'body', front.clone().add(v(0, 0.04, 0)));
    B.add(seg(front, hc, pts[0].r * 0.9, hr * 0.7, 12), C.main, 'head', 'o', { belly: 'down', bellyColor: C.belly });
    B.add(ell(hc, [hr * 1.15, hr * 0.85, hr * 1.05], 14, 11), C.main, 'head', 'o', { belly: 'down', bellyColor: C.belly });
    B.A.head = { c: hc, r: hr };
    const last = pts[n - 1];
    B.A.tail = { p: last.p.clone(), dir: v(0, 0.05, -1) };
    B.A.back = { p: v(0, base + r0 * 1.7, 0.05), len: 0.3, wid: r0 };
    B.A.shoulder = v(r0 * 0.9, base + 0.1, 0.12);
    B.A.spine = pts;
    if (t.legs) {
      const legs = [['legFL', 1, pts[0].p.z - 0.02], ['legFR', -1, pts[0].p.z - 0.02], ['legBL', 1, pts[Math.min(2, n - 1)].p.z], ['legBR', -1, pts[Math.min(2, n - 1)].p.z]];
      for (const [nm, sx, lz] of legs) {
        const hip = v(sx * 0.08, 0.085, lz);
        B.bone(nm, lz > -0.05 ? 'body' : 'mid', hip);
        const foot = v(sx * 0.19, 0.02, lz + 0.04);
        B.add(seg(hip, foot, 0.035, 0.028), C.main, nm);
        B.add(ell(foot, [0.045, 0.02, 0.05], 8, 5), C.belly, nm);
      }
    }
  },
  bug(B) {
    const t = B.tw, C = B.C, louse = t.kind === 'louse';
    const bw = louse ? 0.36 : 0.2, bh = louse ? 0.27 : 0.17, bl = louse ? 0.5 : 0.36;
    const by = louse ? bh * 0.72 + 0.04 : 0.2;
    B.bone('body', 'root', [0, by, 0]);
    B.A.body = { c: v(0, by, 0), r: [bw, bh, bl] };
    B.add(ell([0, by, 0], [bw, bh, bl], 16, 12, louse ? [0, 0, 0] : [-0.15, 0, 0]), C.main, 'body', 'o', { belly: 'down', bellyColor: C.belly });
    if (!louse) B.add(ell([0, by + 0.02, -bl * 0.75], [bw * 0.8, bh * 0.85, bl * 0.6], 12, 9, [0.25, 0, 0]), shade(C.main, 0.92), 'body', 'o', { belly: 'down', bellyColor: C.belly });
    const hr = louse ? 0.17 : 0.15;
    const hc = v(0, by + (louse ? -0.02 : 0.07), bl * 0.92 + hr * 0.4);
    B.bone('head', 'body', [0, by, bl * 0.75]);
    B.add(ell(hc, [hr * 1.05, hr * 0.95, hr], 14, 10), louse ? shade(C.main, 1.1) : C.main, 'head', 'o', { belly: 'down', bellyColor: C.belly });
    B.A.head = { c: hc, r: hr };
    const names = [['legFL', 1, 0.45], ['legFR', -1, 0.45], ['legML', 1, 0], ['legMR', -1, 0], ['legBL', 1, -0.45], ['legBR', -1, -0.45]];
    for (const [n, sx, u] of names) {
      const hip = v(sx * bw * 0.55, by - bh * 0.55, u * bl);
      B.bone(n, 'body', hip);
      const back = n.startsWith('legB') && !louse;
      const knee = hip.clone().add(v(sx * (back ? 0.1 : 0.12), back ? 0.2 : 0.06, back ? -0.08 : 0));
      const foot = v(hip.x + sx * (back ? 0.14 : 0.2), 0.01, hip.z + (back ? -0.2 : u * 0.12));
      const lc = shade(C.main, 0.7);
      B.add(seg(hip, knee, 0.025, back ? 0.04 : 0.025, 6), lc, n);
      B.add(seg(knee, foot, back ? 0.03 : 0.022, 0.014, 6), lc, n);
    }
    B.A.tail = { p: v(0, by, -bl), dir: v(0, 0.1, -1) };
    B.A.back = { p: v(0, by + bh, 0), len: bl, wid: bw };
    B.A.shoulder = v(bw * 0.6, by + bh * 0.5, bl * 0.2);
  },
  crab(B) {
    const C = B.C;
    const by = 0.16, bw = 0.2, bh = 0.13, bl = 0.17;
    B.bone('body', 'root', [0, by, 0]);
    B.A.body = { c: v(0, by, 0.08), r: [bw, bh, bl] };
    B.add(ell([0, by, 0.1], [bw, bh, bl], 14, 10), C.main, 'body', 'o', { belly: 'down', bellyColor: C.belly });
    B.bone('head', 'body', [0, by + 0.05, 0.2]);
    // eye stalks carry the eyes
    B.A.head = { c: v(0, by + 0.17, 0.2), r: 0.1, stalks: true };
    for (const sx of [1, -1]) B.add(seg(v(sx * 0.05, by + 0.08, 0.22), v(sx * 0.07, by + 0.2, 0.23), 0.018, 0.016, 6), C.main, 'head');
    for (const [n, sx] of [['armL', 1], ['armR', -1]]) {
      const sh = v(sx * bw * 0.75, by - 0.02, 0.2);
      B.bone(n, 'body', sh);
      const big = sx > 0 ? 1.25 : 0.9;
      const claw = sh.clone().add(v(sx * 0.06, 0.02, 0.12));
      B.add(seg(sh, claw, 0.035, 0.04), C.main, n);
      B.add(ell(claw.clone().add(v(0, 0, 0.05 * big)), [0.07 * big, 0.055 * big, 0.08 * big], 9, 6), C.main, n, 'o', { belly: 'down', bellyColor: C.belly });
      B.add(X(cone(0.03 * big, 0.08 * big, 6), claw.clone().add(v(sx * 0.015, 0.035 * big, 0.12 * big)), [Math.PI / 2 - 0.3, 0, 0]), C.belly, n);
    }
    const legs = [['legFL', 1, 0.12], ['legFR', -1, 0.12], ['legML', 1, 0.02], ['legMR', -1, 0.02], ['legBL', 1, -0.08], ['legBR', -1, -0.08]];
    for (const [n, sx, z] of legs) {
      const hip = v(sx * bw * 0.85, by - 0.03, z);
      B.bone(n, 'body', hip);
      const knee = hip.clone().add(v(sx * 0.1, 0.06, 0));
      B.add(seg(hip, knee, 0.025, 0.022, 6), C.main, n);
      B.add(seg(knee, v(hip.x + sx * 0.17, 0.005, z), 0.022, 0.01, 6), shade(C.main, 0.85), n);
    }
    B.A.tail = { p: v(0, by, -0.05), dir: v(0, 0.3, -1).normalize() };
    B.A.back = { p: v(0, by + bh, -0.05), len: bl, wid: bw };
    B.A.shoulder = v(bw, by + 0.05, 0);
  },
};

// ------------------------------------------------------------------------------------------------ eyes
function eyes(B) {
  const t = B.tw, C = B.C, h = B.A.head;
  const big = B.has('extra-big-eyes') ? 1.3 : 1, glow = B.has('extra-glow-eyes');
  const er = h.r * 0.27 * big * (t.eyeR ?? 1);
  const ax = t.eyeA ?? 0.46, ay = t.eyeB ?? 0.16;
  let L, R;
  if (h.stalks) { L = { p: v(0.075, h.c.y + 0.045, 0.235), n: v(0.2, 0.3, 1).normalize() }; R = { p: v(-0.075, h.c.y + 0.045, 0.235), n: v(-0.2, 0.3, 1).normalize() }; }
  else { L = B.onHead(ax, ay, 0.86); R = B.onHead(-ax, ay, 0.86); }
  const mid = L.p.clone().add(R.p).multiplyScalar(0.5);
  B.bone('eyes', 'head', mid);
  for (const E of [L, R]) {
    const p = E.p, n = E.n;
    if (glow) {
      B.add(ell(p, [er, er, er * 0.75], 10, 7), DARK, 'eyes');
      B.add(X(sph(er * 0.78, 10, 7), p.clone().addScaledVector(n, er * 0.32)), C.glow, 'eyes', 'g');
      B.add(X(sph(er * 0.3, 6, 4), p.clone().addScaledVector(n, er * 0.7).add(v(0, 0, 0))), WHITE, 'eyes', 'g');
    } else {
      B.add(ell(p, [er, er * 1.05, er * 0.8], 9, 6), WHITE, 'eyes');
      const ip = p.clone().addScaledVector(n, er * 0.42);
      B.add(X(sph(er * 0.72, 10, 7), ip), DARK, 'eyes');
      B.add(X(sph(er * 0.24, 6, 4), ip.clone().addScaledVector(n, er * 0.55).add(v(0, er * 0.28, 0))), WHITE, 'eyes', 'g');
      B.add(X(sph(er * 0.1, 4, 3), ip.clone().addScaledVector(n, er * 0.6).add(v(n.x > 0 ? -er * 0.2 : er * 0.2, -er * 0.25, 0))), WHITE, 'eyes', 'g');
    }
  }
  if (/smil/i.test(B.sp.lore)) {
    const f = B.onHead(0, -0.2, 0.97);
    const m = new THREE.TorusGeometry(h.r * 0.18, h.r * 0.035, 5, 10, Math.PI);
    B.add(aim(m.rotateZ(Math.PI).rotateX(Math.PI / 2), f.p, v(0, 1, 0)), DARK, 'head');
  }
}

// ------------------------------------------------------------------------------------------------ parts
const PARTS = {
  // ---- ears
  'ears-round'(B) {
    for (const s of [1, -1]) {
      const { p } = B.onHead(s * 0.85, 0.75, 0.95), b = 'ear' + (s > 0 ? 'L' : 'R');
      B.bone(b, 'head', p);
      const r = B.A.head.r * 0.33 * (B.tw.earS ?? 1);
      B.add(ell(p.clone().add(v(0, r * 0.4, 0)), [r, r, r * 0.45], 8, 5, [0, s * 0.4, 0]), B.C.main, b);
      B.add(ell(p.clone().add(v(0, r * 0.4, r * 0.25)), [r * 0.62, r * 0.62, r * 0.2], 6, 3, [0, s * 0.4, 0]), B.C.belly, b);
    }
  },
  'ears-long'(B) {
    const h = B.A.head;
    if (B.sp.body.plan === 'bug' || B.tw.shape === 'moth' || B.tw.shape === 'fly') {   // antennae
      for (const s of [1, -1]) {
        const { p } = B.onHead(s * 0.3, 0.7, 0.9), b = 'ear' + (s > 0 ? 'L' : 'R');
        B.bone(b, 'head', p);
        const mid = p.clone().add(v(s * 0.06, 0.16, 0.06)), tip = p.clone().add(v(s * 0.16, 0.26, -0.05 + (B.tw.shape === 'moth' ? 0.1 : 0)));
        B.add(seg(p, mid, 0.012, 0.01, 5), DARK, b); B.add(seg(mid, tip, 0.01, 0.008, 5), DARK, b);
        if (B.tw.shape === 'moth') for (let i = 1; i <= 4; i++) { const q = mid.clone().lerp(tip, i / 5); B.add(ell(q, [0.035, 0.008, 0.012], 6, 4, [0, 0, s * 0.8]), B.C.accent, b); }
        else B.add(sph(0.02, 6, 5).translate(tip.x, tip.y, tip.z), B.C.accent, b);
      }
      return;
    }
    for (const s of [1, -1]) {
      const { p } = B.onHead(s * 0.55, 0.85, 0.85), b = 'ear' + (s > 0 ? 'L' : 'R');
      B.bone(b, 'head', p);
      const L = h.r * 1.25;
      B.add(ell(p.clone().add(v(s * L * 0.18, L * 0.5, -L * 0.05)), [h.r * 0.24, L * 0.55, h.r * 0.12], 9, 6, [-0.1, 0, -s * 0.35]), B.C.main, b);
      B.add(ell(p.clone().add(v(s * L * 0.18, L * 0.5, -L * 0.05 + h.r * 0.07)), [h.r * 0.15, L * 0.45, h.r * 0.07], 6, 4, [-0.1, 0, -s * 0.35]), B.C.belly, b);
    }
  },
  'ears-kite'(B) {
    const h = B.A.head;
    for (const s of [1, -1]) {
      const { p } = B.onHead(s * 0.5, 0.9, 0.85), b = 'ear' + (s > 0 ? 'L' : 'R');
      B.bone(b, 'head', p);
      const L = h.r * 2.1, W = h.r * 1.2;
      const kite = (k, c, dz, layer = 'o') => {
        const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(W * 0.5 * k, L * 0.42 * k); sh.lineTo(0, L * k); sh.lineTo(-W * 0.5 * k, L * 0.42 * k); sh.closePath();
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 1 });
        X(g, [0, (1 - k) * L * 0.25, dz], [0, 0, 0]);
        X(g, [0, 0, 0], [-0.15, s * 0.25, -s * 0.5]);
        g.translate(p.x, p.y, p.z);
        B.add(g, c, b, layer);
      };
      kite(1, B.C.main, 0); kite(0.72, B.C.accent, 0.018);
    }
  },
  'ears-speaker'(B) {
    const h = B.A.head;
    for (const s of [1, -1]) {
      const { p, n } = B.onHead(s * 0.75, 0.75, 0.9), b = 'ear' + (s > 0 ? 'L' : 'R');
      B.bone(b, 'head', p);
      const dir = v(s * 0.8, 0.9, 0.35).normalize(), R = h.r * 0.75, L = h.r * 0.7;
      const outer = new THREE.CylinderGeometry(R, R * 0.25, L, 16, 1, true); outer.translate(0, L / 2, 0);
      B.add(aim(outer, p, dir), B.C.main, b);
      const inner = new THREE.CylinderGeometry(R * 0.93, R * 0.22, L * 0.95, 16, 1, true); inner.scale(-1, 1, 1); inner.translate(0, L / 2, 0);
      B.add(aim(inner, p, dir), DARK, b);
      const rim = new THREE.TorusGeometry(R * 0.98, R * 0.07, 5, 18); rim.rotateX(Math.PI / 2); rim.translate(0, L, 0);
      B.add(aim(rim, p, dir), B.C.accent, b, 'g');
      const cap = new THREE.SphereGeometry(R * 0.3, 10, 6); cap.scale(1, 0.4, 1); cap.translate(0, L * 0.35, 0);
      B.add(aim(cap, p, dir), B.C.accent, b);
      void n;
    }
  },
  'ears-fin'(B) {
    for (const s of [1, -1]) {
      const { p } = B.onHead(s * 1.2, 0.2, 0.95), b = 'ear' + (s > 0 ? 'L' : 'R');
      B.bone(b, 'head', p);
      B.add(ell(p.clone().add(v(s * 0.04, 0.02, -0.03)), [0.015, 0.07, 0.09], 8, 6, [0.3, 0, -s * 0.3]), B.C.accent, b);
    }
  },
  // ---- tails
  'tail-thin'(B) {
    const quad = B.sp.body.plan === 'quad', low = quad && (B.tw.legLen ?? 1) < 0.6;
    tailCurve(B, 6, low ? 0.11 : 0.06, low ? 0.025 : 0.018, B.C.main, low ? 0.75 : 0.55, quad ? (low ? -0.12 : 0.08) : 0.25, B.mainLayer);
  },
  'tail-stub'(B) { const t = B.A.tail; B.bone('tail', 'body', t.p); B.add(sph(0.06, 7, 5).translate(t.p.x, t.p.y + 0.01, t.p.z - 0.02), B.C.main, 'tail'); },
  'tail-fluffy'(B) {
    const t = B.A.tail; B.bone('tail', 'body', t.p);
    const big = B.sp.id === 'stratosail' ? 1.35 : B.sp.body.plan === 'biped' ? 1 : 0.8;
    const up = B.sp.id === 'stratosail' || B.sp.body.plan === 'biped';
    const pts = up ? [[0, 0.04, -0.08, 0.08], [0, 0.15, -0.17, 0.11], [0, 0.29, -0.19, 0.12], [0, 0.41, -0.12, 0.1]]
      : [[0, -0.01, -0.06, 0.05], [0, -0.07, -0.1, 0.06], [0, -0.15, -0.12, 0.075]];
    pts.forEach(([x, y, z, r], i) => B.add(ell(t.p.clone().add(v(x, y * big, z * big)), [r * big, r * big * (up ? 1.05 : 1.3), r * big * 0.9], 9, 6), i === pts.length - 1 ? (B.sp.aff === 'rift' ? B.C.glow : B.C.belly) : B.C.main, 'tail', i === pts.length - 1 && B.sp.aff === 'rift' ? 'g' : 'o'));
  },
  'tail-flame'(B) {
    const tip = tailCurve(B, 5, 0.05, 0.03, B.C.main, 0.4, 0.4);
    const f = B.flame('tail', tip); flameAt(B, tip, 0.09, f);
  },
  'tail-wick'(B) {
    const tip = tailCurve(B, 5, 0.1, 0.05, B.C.main, 0.62, -0.05);
    B.add(seg(tip.clone().add(v(0, -0.03, 0)), tip.clone().add(v(0, 0.06, 0)), 0.045, 0.042, 10), '#fff6e0', 'tail');
    for (let i = 0; i < 3; i++) B.add(ell(tip.clone().add(v(Math.cos(i * 2.1) * 0.04, 0.02 - i * 0.012, Math.sin(i * 2.1) * 0.04)), [0.014, 0.03, 0.014], 6, 5), '#fff6e0', 'tail');
    B.add(seg(tip.clone().add(v(0, 0.06, 0)), tip.clone().add(v(0, 0.09, 0)), 0.006, 0.005, 4), DARK, 'tail');
    const f = B.flame('tail', tip.clone().add(v(0, 0.1, 0))); flameAt(B, tip.clone().add(v(0, 0.1, 0)), 0.05, f);
  },
  'tail-coil'(B) {
    const t = B.A.tail; B.bone('tail', 'body', t.p);
    if (B.sp.aff === 'volt') {   // Coilemur: a ringed copper coil, glowing tip
      const pts = [];
      for (let i = 0; i <= 10; i++) { const k = i / 10; pts.push(t.p.clone().add(v(0, Math.sin(k * 2.2) * 0.42 + k * 0.12, -0.05 - Math.sin(k * 1.6) * 0.3 + k * k * 0.18))); }
      for (let i = 0; i < pts.length - 1; i++) {
        const r = 0.05 - i * 0.0025, g = new THREE.TorusGeometry(r, r * 0.5, 4, 8); g.rotateX(Math.PI / 2);
        B.add(aim(g, pts[i], pts[i + 1].clone().sub(pts[i])), i % 2 ? '#c8783a' : B.C.main, 'tail');
      }
      B.add(sph(0.045, 7, 5).translate(...pts[10].toArray()), B.C.glow, 'tail', 'g');
      return;
    }
    // Fadeleon: a flat spiral curl
    let prev = t.p.clone();
    for (let i = 0; i < 22; i++) {
      const a = i * 0.42, r = 0.13 * Math.exp(-i * 0.06);
      const p = t.p.clone().add(v(0, -0.05 + (0.13 - Math.cos(a) * r) * 0.9, -0.08 - Math.sin(a) * r * 0.9 - (i < 3 ? i * 0.02 : 0.04)));
      const rr = 0.035 * (1 - i / 26);
      B.add(seg(prev, p, rr * 1.05, rr, 6), i > 16 ? B.C.accent : B.C.main, 'tail');
      prev = p;
    }
  },
  'tail-fan'(B) {
    const t = B.A.tail; B.bone('tail', 'body', t.p);
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.32, L = 0.22 - Math.abs(i) * 0.02;
      const g = ell([0, 0, 0], [0.045, 0.012, L * 0.5], 8, 5);
      g.translate(0, 0, -L * 0.5); g.rotateX(-0.35); g.rotateY(a);
      g.translate(t.p.x, t.p.y, t.p.z);
      B.add(g, i % 2 ? B.C.accent : shade(B.C.main, 0.9), 'tail');
    }
  },
  'tail-fin'(B) {
    const t = B.A.tail; B.bone('tail', 'body', t.p);
    if (B.sp.body.plan === 'quad') {   // a flat paddle (Voltypus)
      B.add(ell(t.p.clone().add(v(0, -0.02, -0.12)), [0.11, 0.025, 0.14], 10, 6, [-0.15, 0, 0]), shade(B.C.main, 0.85), 'tail');
      return;
    }
    if (B.tw.shape === 'jelly' || B.tw.shape === 'nautilus') return;   // tentacles are their own special
    const big = B.tw.shape === 'whale' ? 1.2 : B.tw.shape === 'fish' ? 1.1 : 0.8;
    const stub = t.p.clone().add(t.dir.clone().multiplyScalar(0.12 * big));
    B.add(seg(t.p, stub, 0.08 * big, 0.04 * big, 10), B.C.main, 'tail', 'o', { belly: 'down', bellyColor: B.C.belly });
    for (const s of [1, -1]) {
      const g = ell([0, 0, 0], [0.13 * big, 0.018, 0.075 * big], 10, 6);
      g.translate(s * 0.09 * big, 0, -0.03); g.rotateY(s * 0.35);
      if (B.tw.shape === 'fish') g.rotateZ(Math.PI / 2);
      g.translate(stub.x, stub.y, stub.z);
      B.add(g, B.tw.shape === 'fish' ? B.C.accent : B.C.main, 'tail', B.tw.shape === 'fish' ? 't' : 'o');
    }
  },
  'tail-leaf'(B) {
    const t = B.A.tail; B.bone('tail', 'body', t.p);
    const p = t.p.clone().add(v(0, 0.12, -0.1));
    B.add(ell(p, [0.06, 0.018, 0.14], 10, 6, [-0.9, 0, 0]), B.C.accent, 'tail');
    B.add(seg(t.p, p.clone().add(v(0, 0.1, -0.08)), 0.012, 0.006, 5), shade(B.C.accent, 0.6), 'tail');
  },
  // ---- horns
  'horn-stub'(B) { for (const s of [1, -1]) { const { p, n } = B.onHead(s * 0.35, 0.95, 0.9); B.add(aim(cone(0.035, 0.08, 7).translate(0, 0.04, 0), p, n.clone().add(v(0, 0.6, 0))), B.C.accent, 'head'); } },
  'horn-spiral'(B) {
    const { p } = B.onHead(0, 0.6, 0.92), dir = v(0, 1, 0.55).normalize(), L = B.A.head.r * 1.7;
    B.add(aim(cone(B.A.head.r * 0.17, L, 10).translate(0, L / 2, 0), p, dir), B.C.belly, 'head');
    for (let i = 0; i < 10; i++) {
      const k = i / 10, a = k * Math.PI * 5, r = B.A.head.r * 0.17 * (1 - k);
      const loc = v(Math.cos(a) * r, k * L, Math.sin(a) * r);
      _q.setFromUnitVectors(UP, dir); loc.applyQuaternion(_q).add(p);
      B.add(sph(B.A.head.r * 0.05 * (1 - k * 0.6), 6, 4).translate(loc.x, loc.y, loc.z), B.C.accent, 'head', 'g');
    }
    B.A.hornTip = p.clone().addScaledVector(dir, L * 0.65);
  },
  'horn-ram'(B) {
    for (const s of [1, -1]) {
      const { p } = B.onHead(s * 0.55, 0.65, 0.9);
      let prev = p;
      for (let i = 1; i <= 14; i++) {
        const a = i * 0.42, r = B.A.head.r * (0.42 - i * 0.012);
        const q = p.clone().add(v(s * (0.06 + i * 0.006), Math.sin(a) * r, -Math.cos(a) * r + r * 0.8 - 0.02));
        const w = B.A.head.r * (0.2 - i * 0.009);
        B.add(seg(prev, q, w * 1.05, w, 7), i % 2 ? B.C.accent : shade(B.C.accent, 1.25), 'head');
        prev = q;
      }
    }
  },
  'horn-antler'(B) {
    const hr = B.A.head.r;
    for (const s of [1, -1]) {
      const { p } = B.onHead(s * 0.4, 0.85, 0.9);
      const a = p.clone().add(v(s * hr * 0.4, hr * 0.8, -hr * 0.1)), b = a.clone().add(v(s * hr * 0.35, hr * 0.6, -hr * 0.2));
      const bc = '#7a5a3a';
      B.add(seg(p, a, hr * 0.07, hr * 0.06, 6), bc, 'head'); B.add(seg(a, b, hr * 0.06, hr * 0.04, 6), bc, 'head');
      const t1 = a.clone().add(v(s * -hr * 0.05, hr * 0.45, hr * 0.15)), t2 = b.clone().add(v(s * hr * 0.25, hr * 0.15, hr * 0.1));
      B.add(seg(a, t1, hr * 0.045, hr * 0.03, 5), bc, 'head'); B.add(seg(b, t2, hr * 0.04, hr * 0.025, 5), bc, 'head');
      for (const q of [t1, t2, b.clone().add(v(0, hr * 0.12, -hr * 0.1))]) for (let i = 0; i < 2; i++) B.add(sph(hr * 0.095, 6, 4).translate(q.x + Math.cos(i * 2) * hr * 0.08, q.y + Math.sin(i * 3) * hr * 0.05, q.z + Math.sin(i * 2) * hr * 0.08), B.C.glow, 'head');
    }
  },
  'horn-crystal'(B) {
    const hr = B.A.head.r, wyrm = B.sp.body.plan === 'serpent';
    for (const s of [1, -1]) {
      const { p } = B.onHead(s * 0.45, 0.8, 0.85);
      if (!wyrm) {
        const ice = mix(B.C.accent, '#ffffff', 0.3);
        const crystal = (a, b, w) => { const d = b.clone().sub(a), L = d.length(); const g = oct(1); g.scale(w, L * 0.56, w * 0.8); g.translate(0, L * 0.5, 0); B.add(aim(g, a, d), ice, 'head'); const c = oct(1); c.scale(w * 0.35, L * 0.4, w * 0.3); c.translate(0, L * 0.5, 0); B.add(aim(c, a, d), B.C.glow, 'head', 'g'); };
        const a = p.clone().add(v(s * hr * 0.45, hr * 0.85, -hr * 0.15)), b = a.clone().add(v(s * hr * 0.4, hr * 0.75, -hr * 0.3)), c = b.clone().add(v(s * hr * 0.1, hr * 0.55, hr * 0.05));
        crystal(p, a, hr * 0.12); crystal(a, b, hr * 0.1); crystal(b, c, hr * 0.08);
        crystal(a, a.clone().add(v(-s * hr * 0.05, hr * 0.5, hr * 0.3)), hr * 0.07);
        crystal(b, b.clone().add(v(s * hr * 0.45, hr * 0.2, hr * 0.15)), hr * 0.06);
        crystal(b.clone().lerp(c, 0.5), b.clone().lerp(c, 0.5).add(v(-s * hr * 0.15, hr * 0.35, hr * 0.2)), hr * 0.05);
        continue;
      }
      const spikes = wyrm ? [[s * 0.25, 1, -0.6, 1.1]] : [[s * 0.35, 1, -0.15, 1.2], [s * 0.7, 0.8, 0.2, 0.75], [s * 0.1, 1, -0.5, 0.8], [s * 0.6, 1.1, -0.3, 0.7]];
      let base = p;
      spikes.forEach(([x, y, z, L], i) => {
        const dir = v(x, y, z).normalize(), len = hr * L * (wyrm ? 1.3 : 1.35);
        const g = oct(1); g.scale(hr * 0.12, len * 0.5, hr * 0.12); g.translate(0, len * 0.5, 0);
        const from = i === 0 ? base : base.clone().addScaledVector(v(spikes[0][0], spikes[0][1], spikes[0][2]).normalize(), hr * 0.5 * i * 0.6);
        B.add(aim(g, from, dir), mix(B.C.accent, '#ffffff', 0.25), 'head', 'o');
        const core = oct(1); core.scale(hr * 0.045, len * 0.35, hr * 0.04); core.translate(0, len * 0.45, 0);
        B.add(aim(core, from, dir), B.C.glow, 'head', 'g');
      });
    }
  },
  'horn-anvil'(B) {
    const hr = B.A.head.r, c = B.A.head.c;
    const top = c.clone().add(v(0, hr * 0.78, hr * 0.12)); const hr0 = hr; { const hr = hr0 * 1.3;
    const metal = '#4a4a55', hot = B.C.glow;
    B.add(X(new THREE.BoxGeometry(hr * 1.5, hr * 0.32, hr * 0.7), top), metal, 'head');
    B.add(X(new THREE.BoxGeometry(hr * 1.0, hr * 0.22, hr * 0.5), top.clone().add(v(0, -hr * 0.22, 0))), shade(metal, 0.8), 'head');
    B.add(X(cone(hr * 0.16, hr * 0.7, 8), top.clone().add(v(0, 0, hr * 0.68)), [Math.PI / 2, 0, 0]), metal, 'head');
    B.add(X(new THREE.BoxGeometry(hr * 1.52, hr * 0.05, hr * 0.72), top.clone().add(v(0, hr * 0.12, 0))), hot, 'head', 'g');
    for (const s of [1, -1]) B.add(X(cone(hr * 0.12, hr * 0.5, 7), top.clone().add(v(s * hr * 0.85, hr * 0.12, 0)), [0, 0, -s * 1.2]), '#e8dcc0', 'head'); }
  },
  'horn-casque'(B) {
    const hr = B.A.head.r, f = B.onHead(0, 0.45, 0.8);
    const g = ell([0, 0, 0], [hr * 0.28, hr * 0.38, hr * 1.0], 10, 7); g.translate(f.p.x, f.p.y + hr * 0.15, f.p.z + hr * 0.55);
    B.add(g, mix(B.C.accent, '#ffffff', 0.3), 'head', 't');
    B.add(ell(f.p.clone().add(v(0, hr * 0.15, hr * 0.55)), [hr * 0.08, hr * 0.22, hr * 0.8], 7, 5), B.C.glow, 'head', 'g');
  },
  // ---- backs
  'back-plates'(B) {
    const louse = B.sp.body.plan === 'bug';
    const rows = louse ? 7 : 4;
    for (let i = 0; i < rows; i++) {
      const u = 0.75 - i * (1.5 / (rows - 1));
      if (louse) {   // armoured bands across the whole back
        const { p } = B.onBody(u, 0, 0.005), b = B.A.body, s = Math.sqrt(1 - u * u);
        const g = new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI * 0.62);
        g.scale(b.r[0] * s * 1.08, b.r[1] * s * 1.08, 0.085); g.translate(0, b.c.y - p.y + p.y, 0);
        g.translate(0, 0, p.z - b.c.z);
        B.add(g.translate(0, 0, b.c.z), i % 2 ? B.C.main : shade(B.C.main, 1.15), 'body');
        continue;
      }
      // overlapping pointed scales, each row offset, the back edge lifted like a pangolin's
      const across = i % 2 ? [-1.1, 0, 1.1] : [-1.4, -0.55, 0.55, 1.4];
      for (const a of across) {
        const { p, n } = B.onBody(u, a, 0.005);
        const big = B.A.body.r[0] * 0.48;
        const g = new THREE.SphereGeometry(big, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(0.9, 0.32, 1.3); g.translate(0, 0, -big * 0.25); g.rotateX(-0.5);
        const tone = i % 2 ? mix(B.C.main, '#c89050', 0.4) : mix(B.C.main, '#d8a868', 0.2);
        B.add(aim(g, p, n), tone, 'body', 'o', { grad: [shade(tone, 0.75), p.y + 0.02, p.y - 0.06] });
        if (B.sp.id === 'waxlin' && (i * 5 + Math.round(a * 3)) % 4 === 0) {   // red wax drips over the edge
          const d = p.clone().addScaledVector(n, 0.02).add(v(0, -0.015, -0.1));
          B.add(ell(d, [0.016, 0.035, 0.014], 5, 3), B.C.accent, 'body');
          B.add(sph(0.016, 5, 3).translate(d.x, d.y - 0.03, d.z), B.C.accent, 'body');
        }
      }
    }
  },
  'back-moss'(B) {
    for (let i = 0; i < 12; i++) {
      const u = B.rand() * 1.6 - 0.8, a = (B.rand() - 0.5) * 2;
      const { p, n } = B.onBody(u, a, -0.01), r = 0.05 + B.rand() * 0.05;
      B.add(aim(ell([0, 0, 0], [r, r * 0.55, r], 6, 4), p, n), i % 3 ? B.C.accent : shade(B.C.accent, 0.75), 'body');
    }
  },
  'back-mushrooms'(B) {
    const sp = [[0.3, 0.3], [-0.2, -0.4], [-0.45, 0.35], [0.1, -0.1]];
    sp.forEach(([u, a], i) => {
      const { p, n } = B.onBody(u, a, -0.005), h = 0.06 + i * 0.01;
      B.add(aim(new THREE.CylinderGeometry(0.014, 0.018, h, 6).translate(0, h / 2, 0), p, n), '#f0e6d0', 'body');
      const cap = new THREE.SphereGeometry(0.045 + i * 0.006, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2); cap.scale(1, 0.7, 1); cap.translate(0, h, 0);
      B.add(aim(cap, p, n), i % 2 ? '#e05a4a' : '#d89a4a', 'body');
      const dot = sph(0.008, 5, 4); dot.translate(0.02, h + 0.03, 0.01);
      B.add(aim(dot, p, n), WHITE, 'body');
    });
  },
  'back-pond'(B) {
    const { p } = B.onBody(-0.05, 0, -0.005), b = B.A.back;
    const R = b.wid * 0.62, L = b.len * 0.55;
    B.add(X(new THREE.CylinderGeometry(1, 0.9, 0.03, 18), p.clone().add(v(0, 0.01, 0)), [0, 0, 0], [R, 1, L]), '#5a4a30', 'body');
    B.add(X(new THREE.CylinderGeometry(1, 1, 0.012, 18), p.clone().add(v(0, 0.03, 0)), [0, 0, 0], [R * 0.9, 1, L * 0.9]), '#3aa0e8', 'body', 't');
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; B.add(ell(p.clone().add(v(Math.cos(a) * R, 0.028, Math.sin(a) * L)), [0.034, 0.024, 0.034], 5, 4), i % 3 ? '#9a9088' : '#7a7068', 'body'); }
    B.add(X(new THREE.CylinderGeometry(0.06, 0.06, 0.006, 12, 1, false, 0, Math.PI * 1.7), p.clone().add(v(R * 0.35, 0.04, L * 0.3))), '#5cbf4a', 'body');
    B.add(sph(0.018, 6, 5).translate(p.x + R * 0.35, p.y + 0.05, p.z + L * 0.3), '#f4a0c0', 'body');
    // a tiny fish swimming round (orbit bone)
    B.bone('orbit', 'body', p.clone().add(v(0, 0.03, 0)));
    B.add(ell(p.clone().add(v(R * 0.5, 0.032, 0)), [0.014, 0.012, 0.032], 6, 5), '#ff8a3a', 'orbit');
    B.add(X(cone(0.014, 0.02, 5), p.clone().add(v(R * 0.5, 0.032, -0.04)), [-Math.PI / 2, 0, 0], [1, 1, 0.4]), '#ff8a3a', 'orbit');
  },
  'back-kiln'(B) {
    const { p } = B.onBody(-0.1, 0, -0.01);
    const dome = new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    B.add(dome.translate(p.x, p.y, p.z), '#b0603a', 'body');
    B.add(ell(p.clone().add(v(0, 0.04, 0.1)), [0.04, 0.035, 0.02], 7, 5), B.C.glow, 'body', 'g');
  },
  'back-caldera'(B) {
    const { p } = B.onBody(-0.05, 0, -0.02), r = B.A.back.wid;
    B.add(X(new THREE.CylinderGeometry(r * 0.42, r * 0.95, r * 0.75, 14, 1, true), p.clone().add(v(0, r * 0.33, 0))), shade(B.C.main, 0.8), 'body', 'o', { grad: ['#3a2a2a', p.y, p.y + r * 0.7] });
    const inner = new THREE.CylinderGeometry(r * 0.4, r * 0.85, r * 0.7, 14, 1, true); inner.scale(-1, 1, 1);
    B.add(inner.translate(p.x, p.y + r * 0.34, p.z), '#5a2a1a', 'body');
    const f = B.flame('body', p.clone().add(v(0, r * 0.66, 0)));
    B.add(X(new THREE.CylinderGeometry(r * 0.38, r * 0.38, 0.01, 14), p.clone().add(v(0, r * 0.62, 0))), B.C.accent, f, 'g');
    B.add(sph(r * 0.16, 7, 5).translate(p.x, p.y + r * 0.7, p.z), B.C.glow, f, 'g');
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3 + 0.3, q = p.clone().add(v(Math.cos(a) * r * 0.55, r * 0.35, Math.sin(a) * r * 0.55));
      B.add(ell(q, [0.025, r * 0.25, 0.02], 6, 5, [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]), B.C.accent, 'body', 'g');
    }
  },
  'back-spines'(B) {
    for (let i = 0; i < 6; i++) { const { p, n } = B.onBody(0.6 - i * 0.24, 0, -0.01); B.add(aim(cone(0.03, 0.1, 6).translate(0, 0.05, 0), p, n.clone().add(v(0, 0, -0.6))), B.C.accent, 'body'); }
  },
  'back-shell'(B) {   // nautilus: a coiled striped shell
    const c = B.A.body.c;
    let prev = null;
    for (let i = 0; i < 17; i++) {
      const a = i * 0.48, r = 0.22 * Math.exp(-a * 0.16);
      const p = c.clone().add(v(0, Math.cos(a) * r + 0.02, -Math.sin(a) * r * 0.9 - 0.02));
      const rr = 0.155 * Math.exp(-a * 0.16);
      B.add(ell(p, [rr * 1.1, rr, rr], 8, 6), i % 2 ? B.C.main : B.C.accent, 'body');
      prev = p;
    }
    void prev;
  },
  'back-sail'(B) {   // a strip of cloud along each side
    const b = B.A.body;
    for (const s of [1, -1]) {
      const g = ell([0, 0, 0], [b.r[0] * 0.75, 0.018, b.r[2] * 0.9], 12, 6);
      g.translate(s * (b.r[0] + b.r[0] * 0.55), b.c.y - b.r[1] * 0.1, b.c.z);
      B.add(g, '#f4f8ff', 'body', 't');
      for (let i = 0; i < 4; i++) { const z = b.c.z + b.r[2] * (0.75 - i * 0.5); B.add(sph(0.055 + (i % 2) * 0.015, 7, 5).translate(s * (b.r[0] * 1.95), b.c.y - b.r[1] * 0.1, z), WHITE, 'body'); }
    }
  },
  'back-crystals'(B) {
    [[0.1, 0, 0.15, 1.2], [-0.2, 0.5, 0.1, 0.9], [-0.25, -0.5, 0.1, 0.8], [0.35, -0.3, 0.08, 0.7]].forEach(([u, a, r, k]) => {
      const { p, n } = B.onBody(u, a, -0.02);
      const g = oct(1); g.scale(r * 0.45, r * k, r * 0.45); g.translate(0, r * k * 0.8, 0);
      B.add(aim(g, p, n.clone().add(v(0, 0.5, 0))), B.C.accent, 'body', 't');
      const c = oct(1); c.scale(r * 0.15, r * k * 0.6, r * 0.15); c.translate(0, r * k * 0.8, 0);
      B.add(aim(c, p, n.clone().add(v(0, 0.5, 0))), B.C.glow, 'body', 'g');
    });
  },
  'back-cloud'(B) {
    const b = B.A.back, storm = B.sp.aff === 'volt';
    const at = b.p.clone().add(v(0, storm ? 0.17 : 0.05, storm ? -0.02 : -b.len * 0.3));
    B.bone('cloud', 'body', at);
    const n = storm ? 7 : 4;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, r = (storm ? 0.09 : 0.06) + (i % 3) * 0.02;
      B.add(sph(r, 9, 6).translate(at.x + Math.cos(a) * b.wid * 0.6, at.y + (i % 2) * 0.03, at.z + Math.sin(a) * b.len * 0.35), storm ? (i % 2 ? '#5a6070' : '#727a8a') : WHITE, 'cloud');
    }
    B.add(sph(storm ? 0.13 : 0.08, 9, 6).translate(at.x, at.y + 0.04, at.z), storm ? '#626a7a' : WHITE, 'cloud');
    if (storm) {   // a zigzag bolt under the cloud
      const z = [[0, 0], [0.03, -0.05], [-0.01, -0.07], [0.02, -0.12]];
      for (let i = 0; i < 3; i++) B.add(seg(at.clone().add(v(0.08 + z[i][0], -0.05 + z[i][1], 0.05)), at.clone().add(v(0.08 + z[i + 1][0], -0.05 + z[i + 1][1], 0.05)), 0.009, 0.009, 4), B.C.glow, 'cloud', 'g');
    }
  },
  'back-ice'(B) {
    const pts = B.A.spine || [];
    pts.forEach(({ p, r }, i) => {
      if (i === pts.length - 1) return;
      const bone = p.z > -0.05 ? 'body' : p.z > -0.3 ? 'mid' : 'tail';
      const g = oct(1); g.scale(r * 0.25, r * 0.9, r * 0.5); g.translate(p.x, p.y + r * 1.25, p.z);
      B.add(g, B.C.accent, bone, 't');
    });
  },
  // ---- faces
  'face-snout'(B) {
    const h = B.A.head, k = B.tw.snout ?? 1;
    const f = B.onHead(0, -0.25, 0.65);
    const L = h.r * 0.55 * k;
    B.add(ell(f.p.clone().add(v(0, 0, L * 0.5)), [h.r * 0.48, h.r * 0.38, L * 0.85], 11, 8), B.sp.body.plan === 'float' ? B.C.main : mix(B.C.main, B.C.belly, 0.45), 'head');
    B.add(ell(f.p.clone().add(v(0, h.r * 0.12, L * 1.3)), [h.r * 0.16, h.r * 0.11, h.r * 0.1], 7, 5), DARK, 'head');
    B.A.snoutTip = f.p.clone().add(v(0, 0, L * 1.3));
  },
  'face-bill'(B) {
    const h = B.A.head, f = B.onHead(0, -0.2, 0.75);
    B.add(ell(f.p.clone().add(v(0, -0.01, h.r * 0.55)), [h.r * 0.62, h.r * 0.16, h.r * 0.75], 12, 7), '#2e2a30', 'head');
    for (const s of [1, -1]) B.add(sph(h.r * 0.05, 5, 4).translate(f.p.x + s * h.r * 0.12, f.p.y + h.r * 0.1, f.p.z + h.r * 1.05), B.C.glow, 'head', 'g');
  },
  'face-tusk'(B) {
    const h = B.A.head, f = B.onHead(0, 0, 0.95), L = h.r * 2.6, dir = v(0, 0.12, 1).normalize();
    B.add(aim(cone(h.r * 0.2, L, 10).translate(0, L / 2, 0), f.p, dir), B.C.accent, 'head', 't');
    for (let i = 0; i < 16; i++) {
      const k = i / 16, a = k * Math.PI * 7, r = h.r * 0.19 * (1 - k);
      const loc = v(Math.cos(a) * r, k * L, Math.sin(a) * r); _q.setFromUnitVectors(UP, dir); loc.applyQuaternion(_q).add(f.p);
      B.add(sph(h.r * 0.06 * (1 - k * 0.5), 5, 4).translate(loc.x, loc.y, loc.z), B.C.glow, 'head', 'g');
    }
  },
  'face-beak'(B) {
    const h = B.A.head, f = B.onHead(0, -0.1, 0.85), shoe = B.sp.id === 'galebill';
    if (shoe) {   // a big clog of a beak
      B.add(ell(f.p.clone().add(v(0, -h.r * 0.1, h.r * 0.55)), [h.r * 0.48, h.r * 0.42, h.r * 0.8], 10, 7), B.C.accent, 'head');
      B.add(X(cone(h.r * 0.12, h.r * 0.25, 6), f.p.clone().add(v(0, -h.r * 0.3, h.r * 1.3)), [Math.PI * 0.75, 0, 0]), shade(B.C.accent, 0.8), 'head');
      return;
    }
    const col = B.sp.id === 'prismbill' ? '#e8c050' : B.C.accent;
    B.add(X(cone(h.r * 0.32, h.r * 1.1, 10), f.p.clone().add(v(0, -h.r * 0.05, h.r * 0.5)), [Math.PI / 2 + 0.15, 0, 0], [1, 0.8, 1]), col, 'head');
  },
  'face-long-bill'(B) {
    const h = B.A.head, f = B.onHead(0, -0.1, 0.85), L = h.r * 3.2, dir = v(0, -0.35, 1).normalize();
    B.add(aim(new THREE.CylinderGeometry(h.r * 0.05, h.r * 0.16, L, 8).translate(0, L / 2, 0), f.p, dir), '#d8c0a0', 'head', 'o', { grad: ['#d8c0a0', 0, 1] });
    const tip = f.p.clone().addScaledVector(dir, L);
    const fl = B.flame('head', tip);
    B.add(X(sph(h.r * 0.12, 7, 5), tip), B.C.accent, fl, 'g');
    B.add(X(sph(h.r * 0.2, 7, 5), tip), B.C.glow, fl, 't');
  },
  'face-trunk'(B) {
    const h = B.A.head, f = B.onHead(0, -0.2, 0.85);
    let prev = f.p;
    for (let i = 1; i <= 4; i++) {
      const p = f.p.clone().add(v(0, -i * h.r * 0.14 - i * i * 0.01, i * h.r * 0.2));
      B.add(seg(prev, p, h.r * (0.32 - i * 0.03), h.r * (0.3 - i * 0.04), 10), B.C.main, 'head');
      prev = p;
    }
    B.add(ell(prev, [h.r * 0.17, h.r * 0.08, h.r * 0.13], 7, 5), DARK, 'head');
  },
  'face-whiskers'(B) {
    const h = B.A.head, f = B.A.snoutTip || B.onHead(0, -0.2, 0.95).p;
    for (const s of [1, -1]) for (let i = -1; i <= 1; i++) B.add(seg(f.clone().add(v(s * h.r * 0.15, i * h.r * 0.05, -h.r * 0.1)), f.clone().add(v(s * h.r * 0.95, i * h.r * 0.12 - h.r * 0.05, -h.r * 0.2)), h.r * 0.018, h.r * 0.008, 4), B.sp.aff === 'rift' ? B.C.glow : '#e8e0d0', 'head', B.sp.aff === 'rift' ? 'g' : 'o');
  },
  'extra-whiskers'(B) { PARTS['face-whiskers'](B); },
  'face-mandibles'(B) {
    const h = B.A.head;
    for (const s of [1, -1]) {
      const p = B.onHead(s * 0.35, -0.35, 0.85).p;
      const a = p.clone().add(v(s * h.r * 0.25, -h.r * 0.1, h.r * 0.4)), b = a.clone().add(v(-s * h.r * 0.25, 0, h.r * 0.3));
      B.add(seg(p, a, h.r * 0.1, h.r * 0.08, 6), B.C.accent, 'head'); B.add(seg(a, b, h.r * 0.08, h.r * 0.03, 6), B.C.accent, 'head');
    }
  },
  // ---- wings
  'wings-feather'(B) {
    const sh = B.A.shoulder;
    for (const s of [1, -1]) {
      const b = 'wing' + (s > 0 ? 'L' : 'R'), p = v(s * sh.x, sh.y, sh.z);
      B.bone(b, 'body', p);
      for (let i = 0; i < 3; i++) {
        const L = 0.3 - i * 0.05;
        const g = ell([0, 0, 0], [0.03, 0.09 - i * 0.015, L * 0.5], 10, 6);
        g.translate(0, -i * 0.04, -L * 0.42); g.rotateX(0.25);
        g.translate(p.x + s * (0.02 + i * 0.008), p.y, p.z);
        B.add(g, i === 0 ? B.C.main : i === 1 ? shade(B.C.main, 0.85) : B.C.accent, b);
      }
    }
  },
  'wings-moth'(B) {
    const sh = B.A.shoulder, big = B.sp.rarity === 'epic' ? 1.25 : B.tw.shape === 'fly' ? 0.6 : 1;
    for (const s of [1, -1]) {
      const b = 'wing' + (s > 0 ? 'L' : 'R'), p = v(s * sh.x * 0.6, sh.y, sh.z);
      B.bone(b, 'body', p);
      const fly = B.tw.shape === 'fly';
      const up = ell([0, 0, 0], [0.26 * big, 0.012, 0.17 * big], 14, 6); up.rotateY(s * 0.5); up.translate(s * 0.24 * big, 0.02, 0.06 * big);
      const lo = ell([0, 0, 0], [0.17 * big, 0.012, 0.13 * big], 12, 6); lo.rotateY(-s * 0.6); lo.translate(s * 0.17 * big, 0, -0.14 * big);
      for (const g of [up, lo]) { g.rotateZ(s * 0.35); g.translate(p.x, p.y, p.z); }
      B.add(up, fly ? '#e8f0ff' : B.C.main, b, fly ? 't' : 'o'); B.add(lo, fly ? '#e8f0ff' : shade(B.C.main, 0.85), b, fly ? 't' : 'o');
      if (!fly) {
        const spot = ell([0, 0, 0], [0.06 * big, 0.016, 0.06 * big], 10, 5); spot.translate(s * 0.27 * big, 0.022, 0.06 * big); spot.rotateZ(s * 0.35); spot.translate(p.x, p.y, p.z);
        B.add(spot, B.C.accent, b, 'g');
        const spot2 = ell([0, 0, 0], [0.025 * big, 0.018, 0.025 * big], 8, 4); spot2.translate(s * 0.27 * big, 0.026, 0.06 * big); spot2.rotateZ(s * 0.35); spot2.translate(p.x, p.y, p.z);
        B.add(spot2, B.C.main, b);
      }
    }
  },
  'wings-membrane'(B) {
    const sh = B.A.shoulder, bug = B.sp.body.plan === 'bug';
    for (const s of [1, -1]) {
      const b = 'wing' + (s > 0 ? 'L' : 'R');
      if (bug) {   // cricket wing cases on the back
        const p = v(s * 0.06, B.A.back.p.y - 0.02, 0.05); B.bone(b, 'body', p);
        B.add(ell(p.clone().add(v(s * 0.02, 0, -0.18)), [0.08, 0.025, 0.28], 10, 6, [0.15, 0, -s * 0.2]), shade(B.C.main, 1.2), b);
        B.add(ell(p.clone().add(v(s * 0.02, 0.005, -0.2)), [0.05, 0.026, 0.2], 8, 5, [0.15, 0, -s * 0.2]), B.C.accent, b);
        continue;
      }
      const p = v(s * sh.x, sh.y, sh.z); B.bone(b, 'body', p);
      const W = 0.42, H = 0.26;
      const shp = new THREE.Shape(); shp.moveTo(0, 0); shp.lineTo(W, H * 0.55);
      for (let i = 0; i < 3; i++) { const x0 = W - i * W / 3, x1 = x0 - W / 3; shp.quadraticCurveTo((x0 + x1) / 2, H * 0.55 - H * (0.5 + 0.1 * i), x1, H * (0.4 - i * 0.15) - 0.02); }
      shp.lineTo(0, 0);
      const g = new THREE.ExtrudeGeometry(shp, { depth: 0.008, bevelEnabled: false }); g.rotateX(Math.PI / 2); if (s < 0) g.scale(-1, 1, 1);
      g.rotateZ(s * 0.25); g.translate(p.x, p.y, p.z + 0.06);
      B.add(g, shade(B.C.main, 1.15), b);
      for (let i = 0; i < 3; i++) B.add(seg(p, p.clone().add(v(s * (W - i * W / 3) * 0.97, (H * 0.55 - i * 0.04) * Math.sin(0.25) + 0.02, 0.06 - (H * 0.55 - i * H * 0.2))), 0.012, 0.006, 5), DARK, b);
    }
  },
  'wings-fin'(B) {
    const sh = B.A.shoulder;
    for (const s of [1, -1]) {
      const b = 'wing' + (s > 0 ? 'L' : 'R'), p = v(s * sh.x, sh.y, sh.z); B.bone(b, 'body', p);
      const g = ell([0, 0, 0], [0.13, 0.018, 0.07], 10, 6); g.rotateY(-s * 0.5); g.rotateZ(-s * 0.35); g.translate(p.x + s * 0.09, p.y - 0.02, p.z);
      B.add(g, B.tw.shape === 'fish' ? B.C.accent : shade(B.C.main, 0.9), b, B.tw.shape === 'fish' ? 't' : 'o');
    }
  },
  'wings-crystal'(B) {
    const sh = B.A.shoulder;
    for (const s of [1, -1]) {
      const b = 'wing' + (s > 0 ? 'L' : 'R'), p = v(s * sh.x, sh.y + 0.04, sh.z); B.bone(b, 'body', p);
      for (let i = 0; i < 4; i++) {
        const L = 0.28 - i * 0.045, dir = v(s * (1 - i * 0.12), 0.9 - i * 0.25, -0.3 - i * 0.25).normalize();
        const g = oct(1); g.scale(0.03, L * 0.5, 0.012); g.translate(0, L * 0.5, 0);
        B.add(aim(g, p, dir), B.C.accent, b, 't');
      }
      B.add(sph(0.025, 6, 4).translate(p.x, p.y, p.z), B.C.glow, b, 'g');
    }
  },
  // ---- extras
  'extra-halo'(B) {
    const h = B.A.head, at = B.A.back.p.clone().add(v(0, h.r * 0.45, 0));
    B.bone('orbit', 'body', at);
    const g = new THREE.TorusGeometry(h.r * 0.75, h.r * 0.06, 6, 24); g.rotateX(Math.PI / 2); g.translate(at.x, at.y, at.z);
    B.add(g, B.C.glow, 'orbit', 'g');
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; B.add(oct(h.r * 0.07).translate(at.x + Math.cos(a) * h.r * 0.75, at.y, at.z + Math.sin(a) * h.r * 0.75), B.C.accent, 'orbit', 'g'); }
  },
  'extra-frill'(B) {
    const h = B.A.head;
    if (B.sp.aff === 'frost') {   // axolotl gills, frosted
      for (const s of [1, -1]) for (let i = 0; i < 3; i++) {
        const { p } = B.onHead(s * (1.0 + i * 0.25), 0.25 - i * 0.18, 0.85);
        const tip = p.clone().add(v(s * h.r * 0.75, h.r * (0.45 - i * 0.28), -h.r * 0.35));
        B.add(seg(p, tip, h.r * 0.07, h.r * 0.05, 6), B.C.accent, 'head');
        for (let j = 1; j <= 3; j++) B.add(ell(p.clone().lerp(tip, j / 3.3), [h.r * 0.13, h.r * 0.04, h.r * 0.12], 5, 3, [0, 0, s * 0.5]), WHITE, 'head', 't');
      }
      return;
    }
    // a collar fan behind the head
    const c = h.c.clone().add(v(0, 0, -h.r * 0.45));
    for (let i = 0; i < 7; i++) {
      const a = -1.3 + i * (2.6 / 6), dir = v(Math.sin(a), Math.cos(a), -0.25).normalize();
      const g = ell([0, 0, 0], [h.r * 0.2, h.r * 0.55, h.r * 0.04], 8, 5); g.translate(0, h.r * 0.5, 0);
      B.add(aim(g, c, dir), i % 2 ? B.C.accent : shade(B.C.main, 1.2), 'head');
    }
  },
  'extra-glow-eyes'() { /* handled in eyes() */ },
  'extra-big-eyes'() { /* handled in eyes() */ },
  'extra-lantern'(B) {
    const h = B.A.head, p = B.onHead(0, 0.9, 1).p, tip = p.clone().add(v(0, h.r * 0.5, h.r * 0.6));
    B.add(seg(p, tip, h.r * 0.04, h.r * 0.03, 5), B.C.main, 'head');
    const f = B.flame('head', tip.clone().add(v(0, -h.r * 0.15, 0)));
    B.add(sph(h.r * 0.16, 7, 5).translate(tip.x, tip.y - h.r * 0.15, tip.z), B.C.glow, f, 'g');
  },
  'extra-bulb'(B) {
    const t = B.A.tail; B.bone('tail', 'body', t.p);
    const c = t.p.clone().add(v(0, -0.04, -0.09));
    B.add(ell(c, [0.12, 0.11, 0.15], 11, 8), B.C.belly, 'tail', 'g');
    for (let i = 0; i < 3; i++) B.add(X(new THREE.TorusGeometry(0.1 - i * 0.015, 0.012, 5, 14), c.clone().add(v(0, 0, 0.06 - i * 0.06)), [0, 0, 0], [1.15, 1.05, 1]), B.C.main, 'tail');
    B.add(X(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8), c.clone().add(v(0, 0, -0.16)), [Math.PI / 2, 0, 0]), '#b0b0b8', 'tail');
  },
  'extra-ring'(B) {
    const id = B.sp.id;
    if (id === 'orrerine' && B.A.hornTip) {   // tiny planets circling the horn
      const at = B.A.hornTip; B.bone('orbit', 'head', at);
      const g = new THREE.TorusGeometry(B.A.head.r * 0.8, 0.004, 3, 24); g.rotateX(Math.PI / 2 - 0.3); g.translate(at.x, at.y, at.z);
      B.add(g, B.C.glow, 'orbit', 'g');
      [['#ff9a5a', 0.07], ['#7ad0ff', 0.055], ['#ffcf4a', 0.045]].forEach(([c, r], i) => {
        const a = i * 2.1, R = B.A.head.r * 0.8;
        B.add(sph(B.A.head.r * r * 1.8, 7, 5).translate(at.x + Math.cos(a) * R, at.y + Math.sin(a) * R * Math.sin(0.3), at.z + Math.sin(a) * R * Math.cos(0.3)), c, 'orbit', i === 2 ? 'g' : 'o');
      });
      return;
    }
    if (id === 'eclipsmoth') {   // rings of light on the wings
      for (const s of [1, -1]) {
        const b = 'wing' + (s > 0 ? 'L' : 'R'), p = B.boneWorld[b]; if (!p) continue;
        const g = new THREE.TorusGeometry(0.085, 0.014, 5, 20); g.rotateX(Math.PI / 2); g.translate(s * 0.33, 0.028, 0.075); g.rotateZ(s * 0.35); g.translate(p.x, p.y, p.z);
        B.add(g, B.C.glow, b, 'g');
      }
      return;
    }
    // a slow ring of bubble lenses round the body (Lenscoil and anyone else)
    const c = B.A.body.c; B.bone('orbit', 'body', c);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, R = 0.34; B.add(ell(c.clone().add(v(Math.cos(a) * R, 0.05 * Math.sin(a * 2), Math.sin(a) * R)), [0.04, 0.04, 0.015], 10, 6, [0, -a, 0]), B.C.glow, 'orbit', 't'); }
  },
  'extra-stars'(B) {
    // star speckles over the skin: small glowing points just above the surface
    const b = B.A.body;
    for (let i = 0; i < 34; i++) {
      const u = B.rand() * 1.8 - 0.9, a = (B.rand() * 2 - 1) * Math.PI * 0.95;
      const { p } = B.onBody(u, a, 0.002);
      const r = 0.006 + B.rand() * 0.012;
      B.add(oct(r).translate(p.x, p.y, p.z), B.rand() < 0.25 ? B.C.accent : B.rand() < 0.5 ? '#ffffff' : B.C.glow, 'body', 'g');
    }
    // a faint nebula band
    for (let i = 0; i < 5; i++) { const { p, n } = B.onBody(-0.6 + i * 0.27, Math.sin(i) * 0.6, 0.001); B.add(aim(ell([0, 0, 0], [0.06, 0.004, 0.05], 6, 3), p, n), mix(B.C.main, B.C.glow, 0.25), 'body'); }
    void b;
  },
  'extra-shell-ice'(B) {
    const c = B.A.body.c.clone().add(v(0, 0.12, -0.14));
    const g = new THREE.BoxGeometry(0.34, 0.3, 0.3, 2, 2, 2);
    const P = g.attributes.position;   // round the corners
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); const k = 0.92 + 0.08 * (1 - (Math.abs(x) / 0.17) * (Math.abs(y) / 0.15) * (Math.abs(z) / 0.15)); P.setXYZ(i, x * k, y * k, z * k); }
    g.computeVertexNormals(); g.rotateY(0.25); g.rotateZ(0.08); g.translate(c.x, c.y, c.z);
    B.add(g, B.C.accent, 'body', 't');
    B.add(X(new THREE.BoxGeometry(0.2, 0.17, 0.17), c, [0.3, 0.6, 0.2]), '#ffffff', 'body', 't');
    for (let i = 0; i < 4; i++) B.add(oct(0.02).translate(c.x - 0.1 + i * 0.07, c.y + 0.16, c.z + (i % 2) * 0.05), WHITE, 'body');
  },
  'extra-finger'(B) {
    if (B.sp.body.plan === 'biped') {   // one long thin finger
      const s = 1, hand = B.A.armL; if (!hand) return;
      let prev = hand.clone();
      for (let i = 1; i <= 3; i++) { const p = hand.clone().add(v(s * 0.01, -0.02 * i, 0.05 * i)); B.add(seg(prev, p, 0.011, 0.009, 5), shade(B.C.main, 0.8), 'armL'); prev = p; }
      B.add(sph(0.012, 5, 4).translate(prev.x, prev.y, prev.z), B.C.glow, 'armL', 'g');
      return;
    }
    // big digging claws with gem tips on the front feet
    for (const [n, s] of [['legFL', 1], ['legFR', -1]]) {
      const hip = B.boneWorld[n]; if (!hip) continue;
      for (let i = -1; i <= 1; i++) {
        const base = v(hip.x + i * 0.025, 0.03, hip.z + 0.07);
        B.add(aim(cone(0.018, 0.07, 6).translate(0, 0.035, 0), base, v(i * 0.2, -0.2, 1)), '#e8e0d0', n);
        B.add(oct(0.016).translate(base.x + i * 0.01, base.y - 0.005, base.z + 0.06), B.C.accent, n, 't');
      }
      void s;
    }
  },
  'extra-cheeks'(B) { for (const s of [1, -1]) { const { p, n } = B.onHead(s * 0.85, -0.2, 0.93); B.add(aim(ell([0, 0, 0], [B.A.head.r * 0.2, B.A.head.r * 0.05, B.A.head.r * 0.17], 10, 5), p, n), B.C.glow, 'head', 'g'); } },
  'extra-beard'(B) { const h = B.A.head, p = B.onHead(0, -0.75, 0.8).p; B.add(X(cone(h.r * 0.2, h.r * 0.7, 7), p.clone().add(v(0, -h.r * 0.3, h.r * 0.15)), [Math.PI + 0.25, 0, 0]), shade(B.C.main, 0.7), 'head'); },
  'extra-mane'(B) {
    const h = B.A.head, c = B.boneWorld.head.clone().lerp(h.c, 0.3), yak = B.sp.aff !== 'rift';
    const n = yak ? 12 : 14;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, r = h.r * (yak ? 0.85 : 1.0) * (1 + (i % 2) * 0.12);
      if (yak && Math.sin(a) < -0.5) continue;
      const p = c.clone().add(v(Math.cos(a) * r, Math.sin(a) * r * 0.9 + h.r * 0.15, -h.r * (yak ? 0.35 : 0.2)));
      B.add(ell(p, [h.r * 0.28, h.r * (yak ? 0.4 : 0.32), h.r * 0.42], 6, 4), B.sp.aff === 'rift' ? mix(B.C.belly, B.C.glow, 0.35) : i % 2 ? B.C.main : shade(B.C.main, 0.82), 'head', B.sp.aff === 'rift' ? 't' : 'o');
    }
    if (B.sp.aff === 'rift') for (let i = 0; i < 10; i++) { const a = i * 0.63; B.add(oct(h.r * 0.05).translate(c.x + Math.cos(a) * h.r * 1.15, c.y + Math.sin(a) * h.r + h.r * 0.15, c.z - h.r * 0.1), B.C.accent, 'head', 'g'); }
  },
  'extra-scales'(B) {
    for (let i = 0; i < 15; i++) {
      const u = -0.8 + (i % 5) * 0.38, a = -0.9 + Math.floor(i / 5) * 0.9;
      const { p, n } = B.onBody(u, a, -0.004);
      B.add(aim(ell([0, 0, 0], [0.04, 0.012, 0.034], 6, 3), p, n), mix(B.C.main, B.C.accent, 0.35), 'body');
    }
  },
  'extra-leaf-hat'(B) {
    const h = B.A.head, p = B.onHead(0, 1.2, 0.95).p;
    const g = ell([0, 0, 0], [h.r * 0.8, h.r * 0.07, h.r * 0.55], 12, 6); g.rotateZ(0.2); g.rotateX(-0.15); g.translate(p.x, p.y + h.r * 0.05, p.z - h.r * 0.05);
    B.add(g, '#5cbf4a', 'head');
    B.add(seg(p, p.clone().add(v(h.r * 0.1, h.r * 0.25, 0)), h.r * 0.03, h.r * 0.02, 5), '#3a7a2a', 'head');
    const f = p.clone().add(v(h.r * 0.45, h.r * 0.12, h.r * 0.2));
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; B.add(ell(f.clone().add(v(Math.cos(a) * h.r * 0.11, 0, Math.sin(a) * h.r * 0.11)), [h.r * 0.1, h.r * 0.04, h.r * 0.07], 6, 4, [0, -a, 0]), B.C.accent, 'head'); }
    B.add(sph(h.r * 0.06, 6, 5).translate(f.x, f.y + h.r * 0.02, f.z), '#ffe066', 'head');
  },
};

// A curved tail of shrinking spheres along a bend; returns the tip.
function tailCurve(B, n, r0, r1, color, len = 0.5, curl = 0.3, layer = 'o') {
  const t = B.A.tail; B.bone('tail', 'body', t.p);
  let prev = t.p.clone(), tip = prev;
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    const p = t.p.clone().add(v(0, Math.sin(k * Math.PI * 0.6) * len * curl + k * k * len * curl * 0.6, -k * len * 0.8));
    B.add(seg(prev, p, r0 + (r1 - r0) * (k - 1 / n), r0 + (r1 - r0) * k, 8), color, 'tail', layer);
    B.add(sph(r0 + (r1 - r0) * k, 6, 4).translate(p.x, p.y, p.z), color, 'tail', layer);
    prev = p; tip = p;
  }
  return tip;
}
function flameAt(B, p, r, bone) {
  B.add(X(cone(r * 0.7, r * 2.2, 8), p.clone().add(v(0, r * 0.9, 0))), B.C.glow, bone, 'g');
  B.add(X(sph(r * 0.75, 7, 5), p), B.C.accent, bone, 'g');
  B.add(X(cone(r * 0.35, r * 1.2, 6), p.clone().add(v(0, r * 0.6, 0))), '#ffffff', bone, 'g');
}

// ------------------------------------------------------------------------------------------------ lore specials
const SPECIAL = {
  sunjelly(B) {   // hanging tentacles and a little sun at the heart
    const c = B.boneWorld.body;
    B.bone('tail', 'body', c);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, r = 0.18;
      let prev = c.clone().add(v(Math.cos(a) * r, 0, Math.sin(a) * r));
      for (let j = 1; j <= 4; j++) { const p = prev.clone().add(v(Math.sin(j + i) * 0.015, -0.06, Math.cos(j * 1.3 + i) * 0.015)); B.add(seg(prev, p, 0.016 - j * 0.002, 0.014 - j * 0.002, 5), j % 2 ? B.C.belly : B.C.accent, 'tail', j > 2 ? 't' : 'o'); prev = p; }
    }
    const f = B.flame('body', c.clone().add(v(0, 0.1, 0)));
    B.add(sph(0.09, 11, 8).translate(c.x, c.y + 0.1, c.z), B.C.accent, f, 'g');
    B.add(sph(0.06, 9, 6).translate(c.x, c.y + 0.1, c.z), '#ffffff', f, 'g');
  },
  lenscoil(B) {   // tentacles under the head
    const h = B.A.head;
    B.bone('tail', 'head', h.c.clone().add(v(0, -h.r * 0.6, 0)));
    for (let i = 0; i < 6; i++) {
      const a = -0.9 + i * 0.36; let prev = h.c.clone().add(v(Math.sin(a) * h.r * 0.6, -h.r * 0.55, Math.cos(a) * h.r * 0.5));
      for (let j = 1; j <= 3; j++) { const p = prev.clone().add(v(Math.sin(a) * 0.02, -0.045, 0.02)); B.add(seg(prev, p, 0.02 - j * 0.004, 0.017 - j * 0.004, 5), B.C.belly, 'tail'); prev = p; }
    }
  },
  pondybara(B) { /* the pond and fish are in back-pond */ },
  ampfly(B) {   // little legs dangling
    const b = B.A.body;
    for (const s of [1, -1]) for (let i = 0; i < 2; i++) B.add(seg(v(s * 0.05, b.c.y - b.r[1] * 0.7, 0.05 - i * 0.08), v(s * 0.08, b.c.y - b.r[1] * 1.4, 0.07 - i * 0.08), 0.012, 0.008, 5), DARK, 'body');
  },
  voidkoi(B) {   // koi barbels are whiskers; add a dorsal fin and long trailing fins
    const b = B.A.body;
    const d = ell([0, 0, 0], [0.012, 0.09, 0.2], 7, 5); d.translate(0, b.c.y + b.r[1] * 0.95, -0.05);
    B.add(d, B.C.accent, 'body', 't');
  },
  spiraltusk(B) { const b = B.A.body; B.add(X(new THREE.TorusGeometry(0.03, 0.008, 5, 10), [0, b.c.y + b.r[1] * 0.98, 0.15], [Math.PI / 2, 0, 0]), DARK, 'body'); },
  hymnatee(B) { const b = B.A.body; for (const s of [1, -1]) B.add(ell([s * 0.06, b.c.y + 0.04, b.r[2] * 0.95], [0.04, 0.035, 0.03], 7, 5), shade(B.C.main, 1.2), 'head'); },
  boombat(B) { const h = B.A.head; for (const s of [1, -1]) B.add(X(cone(h.r * 0.07, h.r * 0.18, 5), h.c.clone().add(v(s * h.r * 0.25, -h.r * 0.45, h.r * 0.85)), [Math.PI, 0, 0]), WHITE, 'head'); },
  calderock(B) {   // teeth along the long snout
    const t = B.A.snoutTip; if (!t) return;
    for (let i = 0; i < 4; i++) for (const s of [1, -1]) B.add(X(cone(0.012, 0.03, 4), t.clone().add(v(s * 0.06, -0.035, -0.04 - i * 0.05)), [Math.PI, 0, 0]), WHITE, 'head');
  },
  galebill(B) { /* clog beak is in face-beak */ },
  okafern(B) {   // striped fern legs: cream bands on the back legs and a fern frond on each hip
    const lr = B.A.legR || 0.03;
    for (const n of ['legBL', 'legBR']) {
      const hip = B.boneWorld[n];
      for (let i = 0; i < 3; i++) { const y = hip.y * (0.32 + i * 0.2); B.add(X(new THREE.TorusGeometry(lr * 1.05, lr * 0.3, 3, 8), [hip.x, y, hip.z + 0.005], [Math.PI / 2, 0, 0]), B.C.belly, n); }
      for (let i = 0; i < 3; i++) B.add(ell(hip.clone().add(v(Math.sign(hip.x) * 0.02, 0.03 + i * 0.025, -0.02 - i * 0.03)), [0.008, 0.012, 0.035], 5, 3, [0.4, 0, Math.sign(hip.x) * 0.6]), B.C.accent, 'body');
    }
  },
  fadeleon(B) {   // a chameleon that fades: see-through body, a pointed snout and a little head crest
    const h = B.A.head;
    B.add(X(cone(h.r * 0.5, h.r * 0.9, 10), h.c.clone().add(v(0, -h.r * 0.12, h.r * 1.05)), [Math.PI / 2, 0, 0], [1, 0.75, 1]), B.C.main, 'head', 't');
    const crest = new THREE.SphereGeometry(h.r * 0.7, 10, 6, 0, Math.PI, 0, Math.PI / 2); crest.scale(0.25, 1, 1.2); crest.rotateY(Math.PI / 2);
    B.add(crest.translate(h.c.x, h.c.y + h.r * 0.6, h.c.z - h.r * 0.35), B.C.accent, 'head');
    for (let i = 0; i < 5; i++) { const { p } = B.onBody(0.6 - i * 0.3, 0, 0.005); B.add(X(cone(0.025, 0.05, 5), p.clone().add(v(0, 0.02, 0))), B.C.accent, 'body'); }
  },
  cubecrab(B) { /* the ice cube is extra-shell-ice */ },
  chirpit(B) {   // drum-stick hind legs already; a little drum pattern on the wing cases is the accent stripe
  },
  stormtapir(B) { const h = B.A.head; for (const s of [1, -1]) B.add(ell(h.c.clone().add(v(s * h.r * 0.7, h.r * 0.75, -h.r * 0.1)), [h.r * 0.2, h.r * 0.26, h.r * 0.1], 7, 5), B.C.main, 'head'); },
  glowkka(B) { },
  coilemur(B) {   // a dark mask round the eyes and a dark muzzle
    const h = B.A.head;
    for (const s of [1, -1]) { const { p, n } = B.onHead(s * 0.46, 0.16, 0.97); B.add(aim(ell([0, 0, 0], [h.r * 0.36, h.r * 0.05, h.r * 0.42], 9, 4), p, n), B.C.accent, 'head'); }
    const f = B.onHead(0, -0.3, 0.75); B.add(ell(f.p.clone().add(v(0, 0, h.r * 0.3)), [h.r * 0.32, h.r * 0.24, h.r * 0.35], 9, 6), B.C.accent, 'head');
    B.add(ell(f.p.clone().add(v(0, h.r * 0.08, h.r * 0.62)), [h.r * 0.1, h.r * 0.07, h.r * 0.06], 6, 4), '#000000', 'head');
  },
  glaciwyrm(B) {   // a wyrm's snout with icy nostrils
    const h = B.A.head, f = B.onHead(0, -0.2, 0.7);
    B.add(ell(f.p.clone().add(v(0, 0, h.r * 0.45)), [h.r * 0.6, h.r * 0.42, h.r * 0.75], 10, 7), B.C.main, 'head', 'o', { belly: 'down', bellyColor: B.C.belly });
    for (const s of [1, -1]) B.add(sph(h.r * 0.07, 5, 4).translate(f.p.x + s * h.r * 0.22, f.p.y + h.r * 0.2, f.p.z + h.r * 1.12), B.C.accent, 'head');
  },
  ayegloom(B) { },
};

// ------------------------------------------------------------------------------------------------ colors for one individual
function colorsFor(sp, opts) {
  const c = { ...sp.body.colors };
  if (opts.tint) { const m = col(c.main).lerp(col(opts.tint), 0.16); c.main = '#' + m.getHexString(); }
  if (opts.gilded) { c.accent = GOLD; c.glow = '#fff0a8'; }
  return c;
}

// ------------------------------------------------------------------------------------------------ build
export function buildKinling(species, opts = {}) {
  if (typeof species === 'string') species = BY_SPECIES[species];
  const M = mats();
  const B = new Builder(species, colorsFor(species, opts), opts);
  PLANS[species.body.plan](B);
  for (const p of species.body.parts) {
    const f = PARTS[p];
    if (f) f(B); else console.warn('kinling part not built:', p, species.id);
  }
  SPECIAL[species.id]?.(B);
  eyes(B);
  if (opts.gilded) {
    if (!B.bones.orbit) B.bone('orbit', 'body', B.A.body.c);
    const c = B.boneWorld.orbit;
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, R = Math.max(B.A.body.r[0], B.A.body.r[2]) * 1.25; B.add(oct(0.018).translate(c.x + Math.cos(a) * R, c.y + Math.sin(a * 3) * 0.06 + 0.05, c.z + Math.sin(a) * R), '#fff3b0', 'orbit', 'g'); }
  }

  // size: the tallest point stands species.body.size * scale metres high
  const box = new THREE.Box3(), tmp = new THREE.Box3();
  for (const L of Object.values(B.layers)) for (const g of L) { g.computeBoundingBox(); tmp.copy(g.boundingBox); box.union(tmp); }
  const scale = opts.scale ?? 1, height = species.body.size * scale;
  const k = height / Math.max(0.05, box.max.y);
  const group = new THREE.Group(); group.name = 'kinling-' + species.id;
  const model = new THREE.Group(); model.scale.setScalar(k); group.add(model);
  model.add(B.bones.root);
  const skeleton = new THREE.Skeleton(B.boneList);
  const meshes = {};
  for (const [key, list] of Object.entries(B.layers)) {
    if (!list.length) continue;
    const geo = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    geo.computeBoundingSphere();
    const mesh = new THREE.SkinnedMesh(geo, M[key]);
    mesh.frustumCulled = false;
    if (key === 'o') { mesh.castShadow = true; mesh.receiveShadow = false; }
    if (key === 't') mesh.renderOrder = 2;
    model.add(mesh); meshes[key] = mesh;
  }
  group.updateMatrixWorld(true);
  for (const m of Object.values(meshes)) m.bind(skeleton);

  const radius = Math.max(Math.abs(box.min.x), box.max.x, 0.6 * Math.max(Math.abs(box.min.z), box.max.z)) * k;
  const view = new KinlingView(species, group, model, B, meshes, height, radius);
  return view;
}

// ------------------------------------------------------------------------------------------------ animation
const ONE_SHOT = { attack: 0.45, cast: 0.8, hit: 0.35 };
class KinlingView {
  constructor(species, group, model, B, meshes, height, radius) {
    this.species = species; this.group = group; this.model = model; this.meshes = meshes;
    this.height = height; this.radius = radius;
    this.bones = B.bones; this.flames = B.flames; this.float = !!B.A.float;
    this.plan = species.body.plan; this.shape = B.tw.shape;
    this.rest = new Map();
    for (const b of B.boneList) this.rest.set(b, { p: b.position.clone(), r: b.rotation.clone(), s: b.scale.clone() });
    this.state = 'idle'; this.base = 'idle'; this.st = 0; this.t = Math.random() * 10;
    this.blinkT = 1 + Math.random() * 3; this.blink = 0; this.flashT = 0;
    this.lookT = 0; this.look = 0;
    this.tris = Object.values(meshes).reduce((s, m) => s + m.geometry.attributes.position.count / 3, 0);
    this.drawCalls = Object.keys(meshes).length;
    group.userData.kinling = this;
  }
  setState(name) {
    if (ONE_SHOT[name]) { this.state = name; this.st = 0; return; }
    if (name === this.state && name === this.base) return;
    this.base = name; this.state = name; this.st = 0;
  }
  flash(color = '#ffffff') {
    const o = this.meshes.o; if (!o) return;
    o.material = flashMat(color); this.flashT = 0.12;
  }
  update(dt) {
    this.t += dt; this.st += dt;
    const t = this.t, s = this.state, B = this.bones;
    if (ONE_SHOT[s] && this.st >= ONE_SHOT[s]) { this.state = this.base; this.st = 0; }
    if (this.flashT > 0 && (this.flashT -= dt) <= 0) this.meshes.o.material = mats().o;
    for (const [b, r] of this.rest) { b.position.copy(r.p); b.rotation.copy(r.r); b.scale.copy(r.s); }
    const root = B.root, body = B.body, head = B.head;
    const st = this.state, k = ONE_SHOT[st] ? this.st / ONE_SHOT[st] : 0, pulse = Math.sin(k * Math.PI);
    let eyesShut = st === 'faint' || st === 'sleep';
    // breathing + blinking
    const breathe = st === 'sleep' ? 0.04 * Math.sin(t * 1.3) : 0.022 * Math.sin(t * 2.3);
    body.scale.y *= 1 + breathe; body.scale.x *= 1 - breathe * 0.4;
    if ((this.blinkT -= dt) <= 0) { this.blink = 0.13; this.blinkT = 2 + Math.random() * 3.5; }
    if (this.blink > 0) { this.blink -= dt; eyesShut = true; }
    if (B.eyes) B.eyes.scale.y = eyesShut ? 0.12 : 1;
    // idle look-around
    if ((this.lookT -= dt) <= 0) { this.lookT = 1.5 + Math.random() * 3; this.look = (Math.random() - 0.5) * 0.9; }
    const hover = this.float ? 0.05 * Math.sin(t * 1.7) : 0;
    root.position.y += hover;
    // wings: floats flap all the time, birds tuck
    const flapSpeed = this.shape === 'moth' ? 6 : this.shape === 'fly' ? 26 : this.shape === 'bat' ? 9 : 3;
    const flapAmp = this.float ? (this.shape === 'fly' ? 0.35 : 0.45) : 0.06;
    for (const [n, sgn] of [['wingL', 1], ['wingR', -1]]) if (B[n]) B[n].rotation.z += sgn * flapAmp * Math.sin(t * flapSpeed * (st === 'walk' ? 1.4 : 1));
    if (B.tail) B.tail.rotation.y += 0.22 * Math.sin(t * 1.9);
    if (B.mid) B.mid.rotation.y += 0.12 * Math.sin(t * 1.9 + 1);
    for (const n of ['earL', 'earR']) if (B[n]) B[n].rotation.z += (n === 'earL' ? 1 : -1) * 0.08 * Math.max(0, Math.sin(t * 0.9 + (n === 'earL' ? 0 : 2)) - 0.8) * 6;
    if (B.orbit) B.orbit.rotation.y += t * (st === 'cast' ? 3 : 0.7);
    if (B.cloud) B.cloud.position.y += 0.02 * Math.sin(t * 1.4);
    this.flames.forEach((n, i) => { const f = 1 + 0.14 * Math.sin(t * 17 + i * 2.3) + 0.08 * Math.sin(t * 29 + i); B[n].scale.set(1 / f, f * (st === 'cast' ? 1.6 : 1), 1 / f); });

    switch (st) {
      case 'idle':
        if (head) { head.rotation.y += this.look * 0.6; head.rotation.x += 0.05 * Math.sin(t * 0.8); }
        break;
      case 'walk': {
        const w = t * 11;
        this.legs(w, 0.55);
        root.position.y += this.float ? 0 : Math.abs(Math.sin(w)) * 0.025;
        body.rotation.z += 0.05 * Math.sin(w);
        if (this.float) { body.rotation.x += 0.15; }
        if (this.plan === 'bird' && head) head.position.z += 0.03 * Math.sin(w * 2);
        if (B.tail) B.tail.rotation.y += 0.25 * Math.sin(w);
        if (B.mid) B.mid.rotation.y += 0.35 * Math.sin(w * 0.5);
        break;
      }
      case 'attack':
        root.position.z += 0.22 * pulse * (k < 0.35 ? -0.4 : 1);
        body.rotation.x += 0.22 * pulse;
        if (head) head.rotation.x += 0.35 * pulse;
        if (B.armL) B.armL.rotation.x -= 1.6 * pulse;
        if (B.armR) B.armR.rotation.x -= 1.0 * pulse;
        if (B.tail) B.tail.rotation.x -= 0.4 * pulse;
        break;
      case 'cast':
        root.position.y += 0.08 * pulse;
        if (head) head.rotation.x -= 0.35 * pulse;
        for (const n of ['wingL', 'wingR', 'armL', 'armR']) if (B[n]) B[n].rotation.z += (n.endsWith('L') ? 1 : -1) * 0.7 * pulse;
        body.scale.multiplyScalar(1 + 0.06 * pulse);
        break;
      case 'hit':
        root.position.z -= 0.12 * pulse;
        root.position.x += 0.03 * Math.sin(this.st * 70) * (1 - k);
        body.rotation.x -= 0.3 * pulse;
        if (head) head.rotation.x -= 0.25 * pulse;
        break;
      case 'faint': {
        const f = Math.min(1, this.st / 0.55), e = 1 - Math.pow(1 - f, 3) + Math.sin(f * Math.PI) * 0.08;
        root.rotation.z += 1.35 * e;
        root.position.y -= (this.float ? 0.25 : 0) * e;
        root.position.x += 0.12 * e;
        if (head) head.rotation.x += 0.25 * e;
        this.legs(0, 0);
        for (const n of ['legFL', 'legFR', 'legBL', 'legBR', 'legL', 'legR']) if (B[n]) B[n].rotation.x += 0.4 * e;
        break;
      }
      case 'happy': {
        const hop = Math.abs(Math.sin(t * 7));
        root.position.y += 0.12 * hop;
        if (B.tail) B.tail.rotation.y += 0.6 * Math.sin(t * 16);
        for (const n of ['earL', 'earR', 'armL', 'armR']) if (B[n]) B[n].rotation.z += (n.endsWith('L') ? 1 : -1) * 0.35 * hop;
        if (head) head.rotation.z += 0.12 * Math.sin(t * 7);
        break;
      }
      case 'sleep':
        root.position.y -= this.float ? 0.18 : 0.02;
        if (head) head.rotation.x += 0.4;
        this.legs(0, 0);
        break;
      case 'struggle':
        root.rotation.z += 0.22 * Math.sin(t * 23);
        root.rotation.y += 0.35 * Math.sin(t * 13);
        root.position.x += 0.02 * Math.sin(t * 31);
        this.legs(t * 25, 0.6);
        if (head) head.rotation.y += 0.5 * Math.sin(t * 17);
        break;
    }
  }
  legs(w, amp) {
    const B = this.bones;
    const L = { legFL: 0, legBR: 0, legFR: Math.PI, legBL: Math.PI, legML: Math.PI, legMR: 0, legL: 0, legR: Math.PI };
    for (const n in L) if (B[n]) {
      if (this.plan === 'bug' || this.plan === 'crab') B[n].rotation.y += amp * 0.6 * Math.sin(w + L[n]);
      else B[n].rotation.x += amp * Math.sin(w + L[n]);
    }
    if (B.armL) B.armL.rotation.x += amp * 0.8 * Math.sin(w + Math.PI);
    if (B.armR) B.armR.rotation.x += amp * 0.8 * Math.sin(w);
  }
  dispose() {
    for (const m of Object.values(this.meshes)) m.geometry.dispose();
    this.group.removeFromParent();
  }
}

// ------------------------------------------------------------------------------------------------ portraits for cards
let _icon = null;
const _iconCache = new Map();
export function iconCanvas(species, size = 256, opts = {}) {
  if (HEADLESS) return null;
  if (typeof species === 'string') species = BY_SPECIES[species];
  const key = species.id + ':' + size + ':' + (opts.gilded ? 'g' : '');
  if (_iconCache.has(key)) return _iconCache.get(key);
  try {
    if (!_icon) {
      const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
      const scene = new THREE.Scene();
      scene.add(new THREE.HemisphereLight(0xfff4e6, 0x6a5a7a, 1.6));
      const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(1, 2, 2); scene.add(d);
      const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
      _icon = { r, scene, cam };
    }
    const { r, scene, cam } = _icon;
    r.setSize(size, size, false); r.setPixelRatio(1);
    const k = buildKinling(species, { gilded: opts.gilded });
    k.group.rotation.y = 0.55; k.update(0.016);
    scene.add(k.group);
    const H = k.height, R = Math.max(H, k.radius * 1.5);
    cam.position.set(0, H * 0.75, R * 2.35); cam.lookAt(0, H * 0.48, 0); cam.updateProjectionMatrix();
    r.setClearColor(0x000000, 0); r.render(scene, cam);
    const c = document.createElement('canvas'); c.width = c.height = size;
    c.getContext('2d').drawImage(r.domElement, 0, 0);
    k.dispose();
    _iconCache.set(key, c);
    return c;
  } catch (e) { console.warn('icon failed', e); return null; }
}

// For tools/tests: triangles per piece of a recipe (node tools/kinling-tris.mjs).
export function trisBreakdown(species) {
  if (typeof species === 'string') species = BY_SPECIES[species];
  const B = new Builder(species, colorsFor(species, {}), {});
  const count = () => Object.values(B.layers).flat().reduce((s, g) => s + g.attributes.position.count / 3, 0);
  const out = {}; let last = 0;
  const step = (name, f) => { f(); const c = count(); out[name] = Math.round(c - last); last = c; };
  step('plan:' + species.body.plan, () => PLANS[species.body.plan](B));
  for (const p of species.body.parts) step(p, () => PARTS[p]?.(B));
  step('special', () => SPECIAL[species.id]?.(B));
  step('eyes', () => eyes(B));
  out.total = Math.round(last);
  return out;
}

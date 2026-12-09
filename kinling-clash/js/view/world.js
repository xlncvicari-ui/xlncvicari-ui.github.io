// The places: the room round the kitchen island (full VR), the island itself, the play mat, the battle arenas on it,
// and the twelve biome dioramas you explore. Everything is low-poly with vertex colors and merged into a handful of
// meshes per scene (Quest 2: few draw calls), like a model-railway terrain piece.
//
// Coordinates are table coordinates (js/sim/arena.js): x along the 2.7 m length, z across it, y up. buildRoom and
// buildTable live in room space (floor at y = 0); buildArena and buildBiome return groups meant to be parented to
// table.top (local y = 0 is the table surface).
//
// Materials (one set per scene, see Bucket):
//   lit    flat-shaded Lambert with vertex colors; attributes `sway` (0 at the base, 1 at the tip: wind) and `patch`
//          (tall-grass patch index, -1 = none: rustle). Shared uniforms: uTime, uRustle[16].
//   glow   unlit vertex colors with fake facet shading baked in; `sway` there is a pulse amount (lava, pads, crystals).
//   water  glossy, see-through, a moving shimmer.
import { THREE, V3, rng } from '../core/util.js';
import { TABLE, ARENA, LAYOUTS } from '../sim/arena.js';
import { BIOMES, BY_BIOME } from '../data/biomes.js';

const HEADLESS = typeof document === 'undefined';
const C = c => new THREE.Color(c);
const mix = (a, b, t) => C(a).lerp(C(b), t);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
function hash(x, y, z) {   // 0..1, stable for a position (keeps jittered shapes watertight)
  let h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
function seedOf(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
// soft value noise from a few sines (cheap, smooth, good enough for ground)
const noise2 = (x, z, s = 0) => 0.5 + 0.25 * Math.sin(x * 3.1 + s) * Math.cos(z * 4.3 - s * 0.7) + 0.15 * Math.sin(x * 7.7 + z * 5.3 + s * 2.1) + 0.1 * Math.sin(x * 17.3 - z * 13.1 + s);

// ------------------------------------------------------------------------------------------------ materials
function makeMaterials() {
  const U = { uTime: { value: 0 }, uRustle: { value: new Array(16).fill(0) } };
  const lit = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  lit.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uRustle = U.uRustle;
    sh.vertexShader = 'attribute float aSway;\nattribute float aPatch;\nuniform float uTime;\nuniform float uRustle[16];\n' +
      sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aSway > 0.0) {
          float r = 0.0; int pi = int(aPatch + 0.5);
          if (aPatch > -0.5 && pi < 16) r = uRustle[pi];
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float w = sin(uTime * 1.6 + wp.x * 9.0 + wp.z * 6.0) * 0.0035 + sin(uTime * 23.0 + wp.x * 61.0 + wp.z * 37.0) * 0.014 * r;
          transformed.x += w * aSway; transformed.z += w * 0.7 * aSway;
        }`);
  };
  lit.customProgramCacheKey = () => 'kc-lit';
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  glow.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = 'attribute float aSway;\nvarying float vPulse;\nuniform float uTime;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wq = modelMatrix * vec4(position, 1.0);
        vPulse = 1.0 + aSway * 0.32 * sin(uTime * 2.4 + wq.x * 7.0 + wq.z * 5.0);`);
    sh.fragmentShader = 'varying float vPulse;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= vPulse;\n#include <opaque_fragment>');
  };
  glow.customProgramCacheKey = () => 'kc-glow';
  const water = new THREE.MeshPhongMaterial({ vertexColors: true, transparent: true, opacity: 0.85, shininess: 120, specular: 0x556677, depthWrite: false });
  water.onBeforeCompile = sh => {
    sh.uniforms.uTime = U.uTime;
    sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vWp;\nuniform float uTime;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
      `float sh1 = sin(vWp.x * 70.0 + uTime * 1.9) * sin(vWp.z * 63.0 - uTime * 1.4);
       float sh2 = sin((vWp.x + vWp.z) * 41.0 - uTime * 2.6);
       outgoingLight += vec3(0.07) * smoothstep(0.55, 1.0, sh1 * 0.6 + sh2 * 0.5);
       #include <opaque_fragment>`);
  };
  water.customProgramCacheKey = () => 'kc-water';
  const cloud = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x303540 });
  return { U, lit, glow, water, cloud };
}

// ------------------------------------------------------------------------------------------------ bucket (merged mesh)
// Collect many small geometries into one non-indexed BufferGeometry with color / sway / patch attributes.
const LIGHT = new V3(0.4, 0.85, 0.35).normalize();
class Bucket {
  constructor(kind) { this.kind = kind; this.pos = []; this.nor = []; this.col = []; this.sway = []; this.patch = []; }
  // geo: any three geometry (consumed). m: Matrix4 or null. opts: { color, color2 (top), grad (0..1 dark at bottom),
  //   jitter (per-face brightness), sway ('h' = by height in the part, number = constant), patch, swayH, shade (glow) }
  add(geo, m, opts = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (geo !== g) geo.dispose();
    g.deleteAttribute('uv'); if (!g.attributes.normal) g.computeVertexNormals();
    if (m) g.applyMatrix4(m);
    const p = g.attributes.position, n = g.attributes.normal, cnt = p.count;
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < cnt; i++) { const y = p.getY(i); if (y < minY) minY = y; if (y > maxY) maxY = y; }
    const span = Math.max(1e-5, maxY - minY);
    const c1 = C(opts.color ?? '#ffffff'), c2 = opts.color2 ? C(opts.color2) : null;
    const grad = opts.grad ?? 0.25, jit = opts.jitter ?? 0.06, tmp = new THREE.Color(), nv = new V3();
    const swayH = opts.swayH ?? span;
    for (let i = 0; i < cnt; i += 3) {
      // one brightness wobble per face: crisp faceted variety
      const fx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, fy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, fz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
      const fj = 1 + (hash(fx * 31, fy * 47, fz * 29) - 0.5) * 2 * jit;
      for (let k = 0; k < 3; k++) {
        const j = i + k, y = p.getY(j), t = (y - minY) / span;
        this.pos.push(p.getX(j), y, p.getZ(j));
        nv.set(n.getX(j), n.getY(j), n.getZ(j));
        this.nor.push(nv.x, nv.y, nv.z);
        if (typeof opts.colorFn === 'function') tmp.copy(opts.colorFn(p.getX(j), y, p.getZ(j), t));
        else { tmp.copy(c1); if (c2) tmp.lerp(c2, t); }
        let b = (1 - grad + grad * t) * fj;
        if (this.kind === 'glow' && opts.shade !== false) b *= 0.72 + 0.28 * Math.max(0, nv.normalize().dot(LIGHT));
        this.col.push(tmp.r * b, tmp.g * b, tmp.b * b);
        const s = opts.sway === 'h' ? clamp((y - minY) / swayH, 0, 1) : (opts.sway || 0);
        this.sway.push(s); this.patch.push(opts.patch ?? -1);
      }
    }
    g.dispose();
    return this;
  }
  get empty() { return this.pos.length === 0; }
  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.sway, 1));
    g.setAttribute('aPatch', new THREE.Float32BufferAttribute(this.patch, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  }
}

// ------------------------------------------------------------------------------------------------ matrices & shapes
const M = (x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) =>
  new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new V3(sx, sy, sz));
// a lumpy rock: icosahedron with stable per-vertex jitter, slightly flattened
function rockGeo(r, detail = 0, lump = 0.28, seed = 0) {
  const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (hash(x * 13 + seed, y * 17, z * 19) - 0.5) * 2 * lump;
    p.setXYZ(i, x * k, y * k * 0.78, z * k);
  }
  g.computeVertexNormals();
  return g;
}
function blobGeo(r, seed = 0, lump = 0.18) { return rockGeo(r, 1, lump, seed); }
const cyl = (r1, r2, h, s = 7) => new THREE.CylinderGeometry(r1, r2, h, s, 1).translate(0, h / 2, 0);
const cone = (r, h, s = 7) => new THREE.ConeGeometry(r, h, s, 1).translate(0, h / 2, 0);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
// a tapered blade (a thin 3-sided cone) leaning a little
function blade(h, w) { return new THREE.ConeGeometry(w, h, 3, 1).translate(0, h / 2, 0); }

// ------------------------------------------------------------------------------------------------ the room
export function buildRoom() {
  const group = new THREE.Group(); group.name = 'room';
  const mats = makeMaterials();
  const B = new Bucket('lit'), G = new Bucket('glow');
  const WX = 4.6, WZ = 4.2, H = 2.8;
  // oak floor planks: staggered strips with a dark gap
  const PW = 0.19;
  for (let i = 0, z = -WZ; z < WZ - 1e-3; i++, z += PW) {
    let x = -WX - (i * 0.53 % 1.2);
    while (x < WX) {
      const len = 0.9 + hash(i, x, 3) * 0.9, x0 = Math.max(-WX, x), x1 = Math.min(WX, x + len);
      const tone = hash(i * 3.1, x * 1.7, 1);
      const col = mix('#b07c4a', '#d4a26a', tone);
      B.add(box(x1 - x0 - 0.004, 0.01, PW - 0.004), M((x0 + x1) / 2, -0.01, z + PW / 2), { color: col, grad: 0, jitter: 0.02 });
      x += len;
    }
  }
  B.add(box(WX * 2, 0.005, WZ * 2), M(0, -0.014, 0), { color: '#4a3020', grad: 0, jitter: 0 });   // the gaps between planks
  // walls: plaster above a sage wainscot, baseboard, crown
  const wall = (len, ry, x, z, win = false) => {
    const m = (gx, gy, gz, w, h, d, col, j = 0.02) => B.add(box(w, h, d), new THREE.Matrix4().multiplyMatrices(M(x, 0, z, ry), M(gx, gy, gz)), { color: col, grad: 0.12, jitter: j });
    if (!win) m(0, 0, 0, len, H, 0.08, '#efe3cf');
    else {   // a wide window in the middle: wall pieces around it
      const ww = 2.6, wy0 = 0.95, wy1 = 2.35;
      m(-(len + ww) / 4 - 0, 0, 0, (len - ww) / 2, H, 0.08, '#efe3cf');
      m((len + ww) / 4, 0, 0, (len - ww) / 2, H, 0.08, '#efe3cf');
      m(0, 0, 0, ww, wy0, 0.08, '#efe3cf');
      m(0, wy1, 0, ww, H - wy1, 0.08, '#efe3cf');
      // frame + mullions
      m(0, wy0 - 0.04, 0.06, ww + 0.12, 0.05, 0.16, '#f7f2ea');
      m(0, wy1, 0.04, ww + 0.12, 0.06, 0.1, '#f7f2ea');
      for (const fx of [-ww / 2, -ww / 6, ww / 6, ww / 2]) m(fx, wy0, 0.04, 0.05, wy1 - wy0, 0.07, '#f7f2ea');
      m(0, (wy0 + wy1) / 2, 0.04, ww, 0.035, 0.06, '#f7f2ea');
      // the view: sky gradient + far hills (glow, so it reads as daylight)
      const sky = new THREE.PlaneGeometry(ww, wy1 - wy0, 1, 6).translate(0, (wy0 + wy1) / 2, -0.05);
      G.add(sky, M(x, 0, z, ry), { colorFn: (px, py) => mix('#fff1d6', '#8cc4f0', smooth((py - wy0) / (wy1 - wy0))), grad: 0, jitter: 0, shade: false });
      const hills = new THREE.PlaneGeometry(ww, 0.4, 16, 1), hp = hills.attributes.position;
      for (let i = 0; i < hp.count; i++) if (hp.getY(i) > 0) hp.setY(i, hp.getY(i) - 0.15 + Math.sin(hp.getX(i) * 3.1) * 0.08 + Math.sin(hp.getX(i) * 7.3) * 0.03);
      hills.translate(0, wy0 + 0.2, -0.04);
      G.add(hills, M(x, 0, z, ry), { color: '#8fb07a', grad: 0, jitter: 0, shade: false });
      // a sill plant
      m(-0.8, wy0, 0.12, 0.14, 0.12, 0.14, '#c96f4a');
      B.add(blobGeo(0.11, 4), new THREE.Matrix4().multiplyMatrices(M(x, 0, z, ry), M(-0.8, wy0 + 0.2, 0.12)), { color: '#4f8a3a', color2: '#7ab04a', grad: 0.3 });
    }
    m(0, 0, 0.045, len, 0.95, 0.025, '#8fa58a');        // wainscot
    m(0, 0.95, 0.06, len, 0.03, 0.04, '#f7f2ea');       // chair rail
    m(0, 0, 0.06, len, 0.12, 0.03, '#f7f2ea');          // baseboard
    m(0, H - 0.1, 0.05, len, 0.1, 0.04, '#f7f2ea');     // crown
  };
  wall(WX * 2, 0, 0, -WZ, true);           // behind the far coach: the window
  wall(WX * 2, Math.PI, 0, WZ);
  wall(WZ * 2, Math.PI / 2, -WX, 0);
  wall(WZ * 2, -Math.PI / 2, WX, 0);
  B.add(box(WX * 2, 0.02, WZ * 2), M(0, H, 0), { color: '#f6efe2', grad: 0, jitter: 0 });   // ceiling
  // back counter along the -x wall with upper cabinets, a kettle and a fruit bowl
  const bx = -WX + 0.33;
  B.add(box(0.62, 0.88, 3.2), M(bx, 0, 0), { color: '#7f9a86', grad: 0.25 });
  B.add(box(0.66, 0.04, 3.24), M(bx, 0.88, 0), { color: '#e8e2d6', grad: 0, jitter: 0.03 });
  for (let i = -3; i <= 3; i += 2) B.add(box(0.01, 0.7, 0.012), M(bx + 0.31, 0.08, i * 0.4), { color: '#5a7060', grad: 0 });
  B.add(box(0.36, 0.7, 3.2), M(-WX + 0.2, 1.55, 0), { color: '#7f9a86', grad: 0.2 });
  B.add(cyl(0.08, 0.09, 0.18, 10), M(bx, 0.92, -0.9), { color: '#d8604a', grad: 0.2 });
  B.add(cyl(0.16, 0.1, 0.08, 12), M(bx, 0.92, 0.7), { color: '#f2ede4', grad: 0.2 });
  for (let i = 0; i < 5; i++) B.add(new THREE.IcosahedronGeometry(0.045, 0), M(bx + Math.cos(i * 1.3) * 0.06, 1.0 + (i > 2 ? 0.04 : 0), 0.7 + Math.sin(i * 1.3) * 0.06), { color: ['#e8a23a', '#d84a3a', '#8ac04a', '#e8a23a', '#f2d43a'][i], grad: 0.3 });
  // a tall plant in the corner and a rug-free reading chair corner on +x
  B.add(cyl(0.16, 0.12, 0.38, 10), M(WX - 0.4, 0, -WZ + 0.45), { color: '#c96f4a', grad: 0.3 });
  for (let i = 0; i < 7; i++) B.add(new THREE.ConeGeometry(0.06, 0.7, 4).translate(0, 0.35, 0), M(WX - 0.4, 0.36, -WZ + 0.45, i, 1, 1, 1, Math.cos(i * 2.1) * 0.5, Math.sin(i * 2.1) * 0.5), { color: '#3f7a3a', color2: '#7ab04a', grad: 0.3 });
  // pendant lamps over the island
  for (const lx of [-0.85, 0, 0.85]) {
    B.add(cyl(0.004, 0.004, H - 2.15, 4), M(lx, 2.15, 0), { color: '#222222', grad: 0 });
    B.add(new THREE.SphereGeometry(0.16, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.75, 1), M(lx, 1.98, 0), { color: '#2e4a3a', grad: 0.3, jitter: 0.02 });
    G.add(new THREE.IcosahedronGeometry(0.05, 1), M(lx, 2.0, 0), { color: '#fff2c8', grad: 0, jitter: 0, shade: false });
    G.add(new THREE.CircleGeometry(0.15, 16).rotateX(Math.PI / 2), M(lx, 1.985, 0), { color: '#ffe8b0', grad: 0, jitter: 0, shade: false });
  }
  group.add(B.mesh(mats.lit), G.mesh(mats.glow));
  // lights (not inside the group, so mixed reality can hide the room and keep the lighting): the caller adds them.
  const hemi = new THREE.HemisphereLight(0xfff4e6, 0x8a6a4a, 1.35);
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.5); sun.position.set(0.8, 3.2, -2.6);
  const lamp = new THREE.PointLight(0xffd9a0, 1.6, 3.2, 1.6); lamp.position.set(0, 1.85, 0);
  return { group, lights: [hemi, sun, lamp], update(dt) { mats.U.uTime.value += dt; } };
}

// ------------------------------------------------------------------------------------------------ the island
export function buildTable() {
  const group = new THREE.Group(); group.name = 'island';
  const mats = makeMaterials();
  const B = new Bucket('lit');
  const { w, d, h } = TABLE, t = TABLE.top;
  // countertop: thick butcher block, strips along the length with a soft edge band
  const strips = 13;
  for (let i = 0; i < strips; i++) {
    const sz = d / strips, z = -d / 2 + sz * (i + 0.5);
    B.add(box(w, t, sz - 0.0015), M(0, h - t, z), { color: mix('#b98454', '#d9a874', hash(i, 2, 7)), grad: 0.18, jitter: 0.025 });
  }
  B.add(box(w + 0.006, t - 0.008, d + 0.006), M(0, h - t + 0.004, 0), { color: '#9a6a40', grad: 0.2, jitter: 0 });
  // cabinet base: inset so the top overhangs 0.25 m on the coaches' sides and 0.1 at the ends
  const cw = w - 0.2, cd = d - 0.5, ch = h - t;
  B.add(box(cw, ch - 0.1, cd), M(0, 0.1, 0), { color: '#2f4b5a', grad: 0.25 });
  B.add(box(cw - 0.06, 0.1, cd - 0.06), M(0, 0, 0), { color: '#1e2e38', grad: 0 });   // toe kick
  // door panels + brass pulls on both long faces
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
    const px = -cw / 2 + cw / 8 + i * cw / 4;
    B.add(box(cw / 4 - 0.05, ch - 0.2, 0.012), M(px, 0.15, side * (cd / 2 + 0.004)), { color: '#3a5a6a', grad: 0.2 });
    B.add(box(cw / 4 - 0.11, ch - 0.32, 0.01), M(px, 0.21, side * (cd / 2 + 0.01)), { color: '#2f4b5a', grad: 0.2 });
    B.add(box(0.1, 0.012, 0.016), M(px, ch - 0.12, side * (cd / 2 + 0.02)), { color: '#c8a24a', grad: 0, jitter: 0 });
  }
  // four stools, tucked under the overhang toward the ends (the coaches stand in the middle)
  for (const sx of [-1.05, 1.05]) for (const side of [-1, 1]) {
    const z = side * (cd / 2 + 0.16);
    B.add(cyl(0.17, 0.16, 0.05, 14), M(sx, 0.64, z), { color: '#e3d4bc', grad: 0.2 });
    B.add(cyl(0.02, 0.02, 0.62, 6), M(sx, 0.02, z), { color: '#2a2a2a', grad: 0 });
    B.add(new THREE.TorusGeometry(0.12, 0.008, 4, 16).rotateX(Math.PI / 2), M(sx, 0.25, z), { color: '#2a2a2a', grad: 0 });
    B.add(cyl(0.16, 0.18, 0.02, 14), M(sx, 0, z), { color: '#2a2a2a', grad: 0 });
  }
  const meshT = B.mesh(mats.lit); group.add(meshT);
  const top = new THREE.Object3D(); top.name = 'top'; top.position.set(0, h, 0); group.add(top);
  const mat = buildMat(); top.add(mat);
  return { group, top, mat, update(dt) { mats.U.uTime.value += dt; } };
}

// The play mat: a thin rounded board with a printed border (a canvas texture). Sits on the counter in every mode.
function buildMat() {
  const MW = 2.45, MD = 1.1, MT = 0.012, R = 0.06;
  const shape = new THREE.Shape(), hw = MW / 2, hd = MD / 2;
  shape.moveTo(-hw + R, -hd); shape.lineTo(hw - R, -hd); shape.quadraticCurveTo(hw, -hd, hw, -hd + R);
  shape.lineTo(hw, hd - R); shape.quadraticCurveTo(hw, hd, hw - R, hd); shape.lineTo(-hw + R, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - R); shape.lineTo(-hw, -hd + R); shape.quadraticCurveTo(-hw, -hd, -hw + R, -hd);
  const g = new THREE.ExtrudeGeometry(shape, { depth: MT, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.003, bevelSegments: 1, curveSegments: 6 });
  g.rotateX(-Math.PI / 2); g.translate(0, 0.002, 0);   // shape plane -> table plane, thickness upward
  // uv from x,z so the print maps across the top
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + hw) / MW, 1 - (p.getZ(i) + hd) / MD);
  let map = null;
  if (!HEADLESS) {
    const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 920;
    const x = cv.getContext('2d'), W = cv.width, H = cv.height;
    const grd = x.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, W * 0.6);
    grd.addColorStop(0, '#2f4a46'); grd.addColorStop(1, '#1f3030'); x.fillStyle = grd; x.fillRect(0, 0, W, H);
    // felt speckle
    for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.035})`; x.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
    x.strokeStyle = '#d9b45a'; x.lineWidth = 7; const m = 34;
    x.strokeRect(m, m, W - 2 * m, H - 2 * m);
    x.lineWidth = 2.5; x.strokeRect(m + 16, m + 16, W - 2 * m - 32, H - 2 * m - 32);
    // centre ring + line, corner stars
    x.beginPath(); x.arc(W / 2, H / 2, 120, 0, Math.PI * 2); x.stroke();
    x.beginPath(); x.moveTo(m + 16, H / 2); x.lineTo(W / 2 - 120, H / 2); x.moveTo(W / 2 + 120, H / 2); x.lineTo(W - m - 16, H / 2); x.stroke();
    const star = (cx, cy, r) => { x.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.42 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.closePath(); x.fillStyle = '#d9b45a'; x.fill(); };
    for (const [cx, cy] of [[m + 70, m + 70], [W - m - 70, m + 70], [m + 70, H - m - 70], [W - m - 70, H - m - 70]]) star(cx, cy, 22);
    x.fillStyle = 'rgba(217,180,90,0.55)'; x.font = '700 44px Fredoka, system-ui'; x.textAlign = 'center';
    x.fillText('KINLING  CLASH', W / 2, H / 2 + 14);
    map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  }
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, color: map ? 0xffffff : 0x2f4a46 }));
  mesh.name = 'mat';
  return mesh;
}

// ------------------------------------------------------------------------------------------------ battle arenas
const MAT_TOP = 0.016;   // table-local height of the mat's surface (arena ground sits right on it)
export function buildArena(layoutId, biome) {
  biome = typeof biome === 'string' ? BY_BIOME[biome] : (biome || BIOMES[0]);
  const L = biome.look, obs = LAYOUTS[layoutId] || LAYOUTS.open, P = palette(biome);
  const group = new THREE.Group(); group.name = 'arena:' + layoutId;
  const mats = makeMaterials();
  const B = new Bucket('lit'), G = new Bucket('glow'), Wt = new Bucket('water');
  const hx = ARENA.hx, hz = ARENA.hz, y0 = MAT_TOP + 0.004;
  // ground: a gently tinted field with a lighter border line and centre line
  const gg = new THREE.PlaneGeometry(hx * 2, hz * 2, 46, 20).rotateX(-Math.PI / 2);
  const lineC = mix(L.ground2, '#ffffff', 0.45);
  B.add(gg, M(0, y0, 0), { grad: 0, jitter: 0.035, colorFn: (x, y, z) => {
    let c = mix(L.ground, L.ground2, noise2(x * 2, z * 2, 1.3));
    const edge = Math.min(hx - Math.abs(x), hz - Math.abs(z));
    if (edge < 0.035 && edge > 0.018) c.lerp(lineC, 0.6);
    if (Math.abs(z) < 0.008) c.lerp(lineC, 0.45);
    for (const o of obs) {   // contact shadow under each obstacle
      const d = o.type === 'log' ? Math.max(Math.abs(x - o.x) - o.hx, Math.abs(z - o.z) - o.hz, 0) : Math.max(0, Math.hypot(x - o.x, z - o.z) - o.r);
      if (o.type !== 'pad' && o.type !== 'pool') c.multiplyScalar(0.72 + 0.28 * smooth(d / 0.05));
    }
    return c;
  } });
  // a low lip round the field in the biome's edge color
  const lip = (w, d, x, z) => B.add(box(w, 0.012, d), M(x, MAT_TOP, z), { color: L.edge, grad: 0.3 });
  lip(hx * 2 + 0.04, 0.02, 0, hz + 0.01); lip(hx * 2 + 0.04, 0.02, 0, -hz - 0.01);
  lip(0.02, hz * 2, hx + 0.01, 0); lip(0.02, hz * 2, -hx - 0.01, 0);
  const R = rng(seedOf(layoutId + biome.id));
  for (const o of obs) {
    if (o.type === 'rock') {
      // one main boulder + two leaners, filling o.r
      B.add(rockGeo(o.r * 0.85, 1, 0.22, o.x * 9), M(o.x, y0 + o.r * 0.45, o.z, R() * 6), { color: P.rock, color2: P.rockTop, grad: 0.45, jitter: 0.08 });
      for (let k = 0; k < 2; k++) {
        const a = R() * 6.28, rr = o.r * (0.35 + R() * 0.15);
        B.add(rockGeo(rr, 0, 0.3, k + o.z * 7), M(o.x + Math.cos(a) * o.r * 0.7, y0 + rr * 0.4, o.z + Math.sin(a) * o.r * 0.7, R() * 6), { color: P.rock, color2: P.rockTop, grad: 0.4, jitter: 0.08 });
      }
    } else if (o.type === 'bush') {
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * 6.28 + R(), d = k ? o.r * 0.55 : 0, rr = o.r * (k ? 0.48 : 0.62);
        B.add(blobGeo(rr, k + o.x * 5, 0.2), M(o.x + Math.cos(a) * d, y0 + rr * 0.65, o.z + Math.sin(a) * d, R() * 6, 1, 0.8, 1), { color: P.leafDark, color2: P.leaf, grad: 0.55, jitter: 0.1, sway: 0.25 });
      }
      for (let k = 0; k < 5; k++) {
        const a = R() * 6.28, d = R() * o.r * 0.8;
        G.add(new THREE.IcosahedronGeometry(0.007, 0), M(o.x + Math.cos(a) * d, y0 + o.r * 0.75 + R() * 0.02, o.z + Math.sin(a) * d), { color: L.accent, grad: 0, jitter: 0 });
      }
    } else if (o.type === 'pool') {
      B.add(new THREE.CylinderGeometry(o.r, o.r * 0.9, 0.006, 24).translate(0, 0.003, 0), M(o.x, y0 - 0.001, o.z), { color: mix(L.water, '#10202a', 0.55), grad: 0 });
      Wt.add(new THREE.CircleGeometry(o.r * 0.97, 28).rotateX(-Math.PI / 2), M(o.x, y0 + 0.007, o.z), { color: mix(L.water, '#06141c', 0.3), grad: 0, jitter: 0 });
      const n = Math.round(o.r * 90);
      for (let k = 0; k < n; k++) {
        const a = k / n * 6.28 + R() * 0.2, rr = 0.011 + R() * 0.008;
        B.add(rockGeo(rr, 0, 0.3, k), M(o.x + Math.cos(a) * o.r, y0 + rr * 0.35, o.z + Math.sin(a) * o.r, R() * 6), { color: P.rock, color2: P.rockTop, grad: 0.3 });
      }
    } else if (o.type === 'log') {
      const along = o.hx >= o.hz, len = (along ? o.hx : o.hz) * 2, rad = Math.min(o.hx, o.hz) * 0.95;
      const g = new THREE.CylinderGeometry(rad, rad * 1.05, len, 9, 1).rotateZ(Math.PI / 2);
      const ry = along ? 0 : Math.PI / 2;
      B.add(g, M(o.x, y0 + rad, o.z, ry), { color: P.bark, color2: mix(P.bark, '#ffffff', 0.15), grad: 0.4, jitter: 0.1 });
      for (const s of [-1, 1]) B.add(new THREE.CircleGeometry(rad * 0.98, 9).rotateY(along ? s * Math.PI / 2 : (s > 0 ? 0 : Math.PI)), M(o.x + (along ? s * len / 2 * 1.001 : 0), y0 + rad, o.z + (along ? 0 : s * len / 2 * 1.001)), { color: '#e0c08a', grad: 0, jitter: 0.04 });
      B.add(blobGeo(rad * 0.7, 3), M(o.x + (along ? len * 0.2 : 0), y0 + rad * 1.75, o.z + (along ? 0 : len * 0.2), 0, 1, 0.45, 1), { color: P.leaf, grad: 0.3, sway: 0.2 });
    } else if (o.type === 'pad') {
      G.add(new THREE.RingGeometry(o.r * 0.82, o.r, 32).rotateX(-Math.PI / 2), M(o.x, y0 + 0.002, o.z), { color: L.accent, grad: 0, jitter: 0, sway: 1, shade: false });
      G.add(new THREE.RingGeometry(o.r * 0.38, o.r * 0.46, 24).rotateX(-Math.PI / 2), M(o.x, y0 + 0.002, o.z), { color: mix(L.accent, '#ffffff', 0.4), grad: 0, jitter: 0, sway: 1, shade: false });
      for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; G.add(new THREE.ConeGeometry(0.006, 0.02, 4).translate(0, 0.01, 0), M(o.x + Math.cos(a) * o.r * 0.91, y0, o.z + Math.sin(a) * o.r * 0.91), { color: L.accent, grad: 0.3, sway: 1 }); }
    }
  }
  group.add(B.mesh(mats.lit));
  if (!G.empty) group.add(G.mesh(mats.glow));
  if (!Wt.empty) { const w = Wt.mesh(mats.water); w.renderOrder = 2; group.add(w); }
  return { group, groundY: y0, update(dt) { mats.U.uTime.value += dt; } };
}

// ------------------------------------------------------------------------------------------------ biome palettes
const PAL = {
  glade:      { rock: '#8a877c', rockTop: '#a8a594', leaf: '#7ab04a', leafDark: '#3f7a32', trunk: '#6a4a30', bark: '#7a5236' },
  caldera:    { rock: '#2a2424', rockTop: '#4a3e3a', leaf: '#6a6a3a', leafDark: '#3a3a22', trunk: '#2a1e1a', bark: '#3a2a22' },
  tidepools:  { rock: '#6e655c', rockTop: '#8e857a', leaf: '#5aa05a', leafDark: '#2e6a3a', trunk: '#8a6a48', bark: '#9a7a58' },
  frostshelf: { rock: '#6e7e90', rockTop: '#a8b8c8', leaf: '#3a6a5a', leafDark: '#1e4a40', trunk: '#4a3a30', bark: '#5a4a40' },
  dunes:      { rock: '#b88a5a', rockTop: '#d8b080', leaf: '#8aa05a', leafDark: '#5a7a3a', trunk: '#8a6a48', bark: '#9a7a58' },
  stormspire: { rock: '#454a58', rockTop: '#6a7080', leaf: '#5a7a5a', leafDark: '#34503a', trunk: '#3a3430', bark: '#4a423a' },
  fungal:     { rock: '#4a4a3e', rockTop: '#62624e', leaf: '#3a5a30', leafDark: '#20381e', trunk: '#3a2e24', bark: '#4a3a2c' },
  crystal:    { rock: '#2e2840', rockTop: '#4a4060', leaf: '#3a5a5a', leafDark: '#203838', trunk: '#2a2430', bark: '#3a3040' },
  bog:        { rock: '#3e4436', rockTop: '#56604a', leaf: '#4a6a32', leafDark: '#26381c', trunk: '#2e2a20', bark: '#3e3628' },
  skyreef:    { rock: '#9a8a7a', rockTop: '#c0b0a0', leaf: '#6ab84a', leafDark: '#3a8a3a', trunk: '#7a5a3a', bark: '#8a6a4a' },
  scrapyard:  { rock: '#6a5e52', rockTop: '#8a7c6e', leaf: '#6a7a42', leafDark: '#3e4e2a', trunk: '#4a3a2a', bark: '#5a4a38' },
  crater:     { rock: '#6e6e7c', rockTop: '#9a9aaa', leaf: '#4a6a6a', leafDark: '#2a4040', trunk: '#3a3a44', bark: '#4a4a58' },
};
function palette(b) { return PAL[b.id] || PAL.glade; }

// ------------------------------------------------------------------------------------------------ biome dioramas
const BX = 1.3, BZ = 0.62, BASE = 0.03;          // diorama footprint (half sizes) and slab height
const NX = 84, NZ = 40;
// The order features are built in: terrain shapers first (they bend the ground), then big pieces, then small ones.
const ORDER = ['pond', 'stream', 'tidepools', 'lava-pools', 'craters', 'dunes', 'snow-drifts', 'tall-grass',
  'sky-islands', 'ruins', 'pillars', 'giant-mushrooms', 'round-trees', 'pines', 'palms', 'boulders', 'cacti', 'coral', 'ice-spikes',
  'crystals', 'scrap', 'gears', 'vents', 'rocks', 'mushrooms', 'reeds', 'lily-pads', 'kelp', 'shells', 'bones', 'star-shards',
  'lanterns', 'tufts', 'clouds', 'fireflies'];

export function buildBiome(biomeId) {
  const biome = typeof biomeId === 'string' ? BY_BIOME[biomeId] : biomeId;
  const L = biome.look, P = palette(biome), R = rng(seedOf(biome.id));
  const group = new THREE.Group(); group.name = 'biome:' + biome.id;
  const mats = makeMaterials();
  const B = new Bucket('lit'), G = new Bucket('glow'), Wt = new Bucket('water'), Cl = new Bucket('lit'), Is = new Bucket('lit'), IsG = new Bucket('glow');
  const ops = [], paints = [], blocks = [], wet = [], shadows = [], grass = [], occupied = [];
  const counts = Object.fromEntries(biome.features);
  const snowy = biome.id === 'frostshelf';

  // ---------------- placement
  const free = (x, z, r) => occupied.every(o => Math.hypot(x - o.x, z - o.z) > r + o.r);
  function place(r, { tries = 60, margin = 0.04, onWater = false, nearWater = false, avoid = true, zone = null } = {}) {
    for (let i = 0; i < tries; i++) {
      let x, z;
      if (zone) { const a = R() * 6.28, d = Math.sqrt(R()) * zone.r; x = zone.x + Math.cos(a) * d; z = zone.z + Math.sin(a) * d; }
      else { x = (R() * 2 - 1) * (BX - r - margin); z = (R() * 2 - 1) * (BZ - r - margin); }
      if (Math.abs(x) > BX - r - 0.02 || Math.abs(z) > BZ - r - 0.02) continue;
      const inWet = wet.some(w => Math.hypot(x - w.x, z - w.z) < w.r - (onWater ? r : -r));
      if (onWater ? !inWet : inWet) continue;
      if (nearWater && !wet.some(w => Math.hypot(x - w.x, z - w.z) < w.r + r + 0.08)) continue;
      if (avoid && !free(x, z, r)) continue;
      if (inStream(x, z, r)) { if (!onWater) continue; }
      return { x, z };
    }
    return null;
  }
  let stream = null;   // polyline in z with x(z)
  const streamX = z => stream.x + Math.sin(z * 4.2 + 0.7) * 0.09 + Math.sin(z * 9.1) * 0.025;
  function inStream(x, z, r = 0) { return stream && Math.abs(x - streamX(z)) < stream.w + r; }

  // ---------------- ground height
  function rawH(x, z) {
    let h = BASE + (noise2(x * 1.3, z * 1.6, 3.7) - 0.5) * 0.012;
    for (const o of ops) {
      if (o.t === 'dip') { const d = Math.hypot(x - o.x, z - o.z) / o.r; if (d < 1) h -= o.d * Math.pow(1 - d * d, 0.8); }
      else if (o.t === 'mound') {
        const dx = x - o.x, dz = z - o.z, ca = Math.cos(o.a), sa = Math.sin(o.a);
        const u = (dx * ca + dz * sa) / o.rx, v = (-dx * sa + dz * ca) / o.rz, d = u * u + v * v;
        if (d < 1) h += o.h * smooth(1 - d) * (o.skew ? (u < 0 ? 1 : smooth(1 - u)) : 1);
      } else if (o.t === 'crater') {
        const d = Math.hypot(x - o.x, z - o.z) / o.r;
        if (d < 0.8) h -= o.d * (1 - (d / 0.8) ** 2);
        else if (d < 1.35) h += o.h * Math.sin((d - 0.8) / 0.55 * Math.PI);
      }
    }
    if (stream) { const d = Math.abs(x - streamX(z)); if (d < stream.w * 1.6) h -= 0.012 * smooth(1 - d / (stream.w * 1.6)); }
    // flatten toward the slab edge so the skirt stays tidy
    const e = Math.min(BX - Math.abs(x), BZ - Math.abs(z));
    return BASE + (h - BASE) * smooth(e / 0.06);
  }
  const heightAt = (x, z) => rawH(x, z);

  // ---------------- features
  const builders = {
    'pond': n => { for (let i = 0; i < n; i++) { const r = 0.14 + R() * 0.06, p = place(r + 0.03); if (!p) continue; ops.push({ t: 'dip', x: p.x, z: p.z, r: r * 1.15, d: 0.016 }); wet.push({ x: p.x, z: p.z, r, kind: 'water' }); occupied.push({ x: p.x, z: p.z, r: r + 0.02 }); paints.push({ x: p.x, z: p.z, r: r * 1.25, c: mix(L.ground, '#5a4630', 0.6), k: 0.8 }); } },
    'stream': () => { stream = { x: 0.55, w: 0.05 }; for (let z = -BZ; z <= BZ; z += 0.08) occupied.push({ x: streamX(z), z, r: 0.07 }); },
    'tidepools': n => { for (let i = 0; i < n; i++) { const r = 0.06 + R() * 0.06, p = place(r + 0.03); if (!p) continue; ops.push({ t: 'dip', x: p.x, z: p.z, r: r * 1.2, d: 0.012 }); wet.push({ x: p.x, z: p.z, r, kind: 'water' }); occupied.push({ x: p.x, z: p.z, r: r + 0.025 }); paints.push({ x: p.x, z: p.z, r: r * 1.5, c: '#8a7a60', k: 0.6 }); ringRocks(p.x, p.z, r, 0.012); } },
    'lava-pools': n => { for (let i = 0; i < n; i++) { const r = 0.06 + R() * 0.07, p = place(r + 0.04); if (!p) continue; ops.push({ t: 'dip', x: p.x, z: p.z, r: r * 1.2, d: 0.01 }); wet.push({ x: p.x, z: p.z, r, kind: 'lava' }); occupied.push({ x: p.x, z: p.z, r: r + 0.03 }); paints.push({ x: p.x, z: p.z, r: r * 1.7, c: '#140e0e', k: 0.85 }); } },
    'craters': n => { for (let i = 0; i < n; i++) { const r = 0.07 + R() * 0.11, p = place(r * 1.3, { avoid: true }); if (!p) continue; ops.push({ t: 'crater', x: p.x, z: p.z, r, d: 0.02 + r * 0.16, h: 0.01 + r * 0.06 }); occupied.push({ x: p.x, z: p.z, r: r * 0.7 }); paints.push({ x: p.x, z: p.z, r: r * 0.8, c: mix(L.ground, '#3a3a48', 0.55), k: 0.7 }); paints.push({ x: p.x, z: p.z, r: r * 1.5, c: '#d8d8e8', k: 0.25 }); } },
    'dunes': n => { for (let i = 0; i < n; i++) { const x = (R() * 2 - 1) * 1.05, z = (R() * 2 - 1) * 0.42; ops.push({ t: 'mound', x, z, rx: 0.28 + R() * 0.18, rz: 0.09 + R() * 0.06, a: 0.35 + R() * 0.3, h: 0.035 + R() * 0.035, skew: true }); } },
    'snow-drifts': n => { for (let i = 0; i < n; i++) { const x = (R() * 2 - 1) * 1.1, z = (R() * 2 - 1) * 0.45; ops.push({ t: 'mound', x, z, rx: 0.14 + R() * 0.14, rz: 0.07 + R() * 0.05, a: R() * 3, h: 0.02 + R() * 0.03 }); } },
    'tall-grass': n => {
      for (let i = 0; i < n; i++) {
        const r = 0.07 + R() * 0.03, p = place(r, { margin: 0.05 }); if (!p) continue;
        grass.push({ x: p.x, z: p.z, r }); occupied.push({ x: p.x, z: p.z, r: r * 0.8 });
        paints.push({ x: p.x, z: p.z, r: r * 1.2, c: mix(L.ground, '#000000', 0.25), k: 0.5 });
      }
    },
  };
  function ringRocks(x, z, r, s) {
    const n = Math.max(5, Math.round(r * 70));
    for (let k = 0; k < n; k++) { const a = k / n * 6.28 + R() * 0.3, rr = s * (0.7 + R() * 0.6); later.push(() => B.add(rockGeo(rr, 0, 0.3, k + x * 9), M(x + Math.cos(a) * r, heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r) + rr * 0.2, z + Math.sin(a) * r, R() * 6), { color: P.rock, color2: P.rockTop, grad: 0.35 })); }
  }
  const later = [];
  // pieces that sit on the ground: built after the terrain exists
  const tf = (x, z, extra = 0) => heightAt(x, z) - 0.002 + extra;
  const solid = (x, z, r, sh = 1) => { blocks.push({ x, z, r }); occupied.push({ x, z, r }); shadows.push({ x, z, r: r * 1.25, k: 0.35 * sh }); };
  const objects = {
    'boulders': n => { for (let i = 0; i < n; i++) { const r = 0.045 + R() * 0.05, p = place(r); if (!p) continue; solid(p.x, p.z, r * 0.9); B.add(rockGeo(r, 1, 0.25, i * 3.3), M(p.x, tf(p.x, p.z) + r * 0.5, p.z, R() * 6), { color: P.rock, color2: snowy ? '#f4f8ff' : (biome.id === 'glade' || biome.id === 'bog' ? mix(P.rockTop, P.leaf, 0.5) : P.rockTop), grad: 0.5, jitter: 0.08 }); if (R() < 0.6) { const rr = r * 0.45; B.add(rockGeo(rr, 0, 0.3, i), M(p.x + r * 0.8, tf(p.x + r * 0.8, p.z) + rr * 0.3, p.z + r * 0.3, R() * 6), { color: P.rock, color2: P.rockTop, grad: 0.45 }); } } },
    'rocks': n => { for (let i = 0; i < n; i++) { const r = 0.012 + R() * 0.02, p = place(r, { avoid: true }); if (!p) continue; occupied.push({ x: p.x, z: p.z, r }); shadows.push({ x: p.x, z: p.z, r: r * 1.4, k: 0.25 }); B.add(rockGeo(r, 0, 0.32, i * 1.7), M(p.x, tf(p.x, p.z) + r * 0.3, p.z, R() * 6), { color: P.rock, color2: P.rockTop, grad: 0.4, jitter: 0.1 }); } },
    'pines': n => { for (let i = 0; i < n; i++) { const h = 0.18 + R() * 0.16, p = place(0.05 + h * 0.15); if (!p) continue; solid(p.x, p.z, 0.025, 1.6); const y = tf(p.x, p.z); B.add(cyl(0.008, 0.012, h * 0.3, 5), M(p.x, y, p.z), { color: P.trunk, grad: 0.2 }); for (let k = 0; k < 3; k++) { const rr = (0.06 - k * 0.014) * (h / 0.25), hh = h * (0.42 - k * 0.05); B.add(cone(rr, hh, 7), M(p.x, y + h * (0.2 + k * 0.24), p.z, R()), { color: P.leafDark, color2: snowy && k > 0 ? '#eef6ff' : P.leaf, grad: 0.5, jitter: 0.08, sway: 0.12 }); } } },
    'round-trees': n => { for (let i = 0; i < n; i++) { const h = 0.2 + R() * 0.14, p = place(0.08); if (!p) continue; solid(p.x, p.z, 0.025, 2); const y = tf(p.x, p.z); B.add(cyl(0.011, 0.018, h * 0.55, 6), M(p.x, y, p.z, 0, 1, 1, 1, (R() - .5) * 0.15), { color: P.trunk, grad: 0.3 }); for (let k = 0; k < 4; k++) { const a = k * 1.9 + R(), d = k ? 0.035 : 0, rr = (k ? 0.045 : 0.06) * (h / 0.26); B.add(blobGeo(rr, i * 7 + k, 0.2), M(p.x + Math.cos(a) * d, y + h * 0.62 + (k ? R() * 0.03 : 0.035), p.z + Math.sin(a) * d, R() * 6), { color: P.leafDark, color2: P.leaf, grad: 0.55, jitter: 0.09, sway: 0.15 }); } if (biome.night) for (let k = 0; k < 3; k++) G.add(new THREE.IcosahedronGeometry(0.005, 0), M(p.x + (R() - .5) * 0.08, y + h * 0.5 + R() * 0.08, p.z + (R() - .5) * 0.08), { color: L.accent, grad: 0, jitter: 0 }); } },
    'palms': n => { for (let i = 0; i < n; i++) { const p = place(0.07); if (!p) continue; solid(p.x, p.z, 0.02, 1.5); let x = p.x, z = p.z, y = tf(p.x, p.z); const lean = R() * 6.28, seg = 6, h = 0.26 + R() * 0.06; for (let k = 0; k < seg; k++) { const t = k / seg, nx = x + Math.cos(lean) * 0.012 * t * 2, nz = z + Math.sin(lean) * 0.012 * t * 2; B.add(cyl(0.011 - t * 0.004, 0.013 - t * 0.004, h / seg + 0.002, 6), M(x, y, z, 0, 1, 1, 1, Math.sin(lean) * 0.12, -Math.cos(lean) * 0.12), { color: k % 2 ? P.trunk : mix(P.trunk, '#ffffff', 0.15), grad: 0.1 }); x = nx; z = nz; y += h / seg; } for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28; const fr = new THREE.ConeGeometry(0.025, 0.14, 3).rotateX(Math.PI / 2).translate(0, 0, 0.07).scale(1, 0.25, 1); B.add(fr, M(x, y, z, -a + Math.PI / 2, 1, 1, 1, 0.45), { color: P.leafDark, color2: P.leaf, grad: 0.4, sway: 0.3 }); } for (let k = 0; k < 3; k++) B.add(new THREE.IcosahedronGeometry(0.011, 0), M(x + Math.cos(k * 2) * 0.014, y - 0.012, z + Math.sin(k * 2) * 0.014), { color: '#6a4a2a', grad: 0.2 }); } },
    'reeds': n => { for (let i = 0; i < n; i++) { const p = place(0.03, { nearWater: wet.length > 0, tries: 80 }) || place(0.03); if (!p) continue; occupied.push({ x: p.x, z: p.z, r: 0.02 }); const y = tf(p.x, p.z); for (let k = 0; k < 5; k++) { const ox = (R() - .5) * 0.035, oz = (R() - .5) * 0.035, h = 0.07 + R() * 0.07; B.add(cyl(0.0018, 0.0025, h, 3), M(p.x + ox, y, p.z + oz, 0, 1, 1, 1, (R() - .5) * 0.2, (R() - .5) * 0.2), { color: '#4a5a2a', color2: '#8a9a4a', grad: 0.3, sway: 'h', swayH: 0.12 }); if (k < 2) B.add(new THREE.CapsuleGeometry(0.0045, 0.018, 2, 5).translate(0, h + 0.006, 0), M(p.x + ox, y, p.z + oz), { color: '#5a3a22', grad: 0.1, sway: 1 }); } } },
    'mushrooms': n => { const glowy = biome.night; for (let i = 0; i < n; i++) { const p = place(0.012); if (!p) continue; const y = tf(p.x, p.z), h = 0.012 + R() * 0.016, cr = 0.008 + R() * 0.008; B.add(cyl(0.0025, 0.003, h, 5), M(p.x, y, p.z), { color: '#efe4cc', grad: 0.2 }); const cap = new THREE.SphereGeometry(cr, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1); const col = glowy ? mix(L.accent, '#ffffff', R() * 0.3) : R() < 0.5 ? '#d8483a' : '#e8b05a'; (glowy ? G : B).add(cap, M(p.x, y + h, p.z), { color: col, grad: 0.25 }); } },
    'giant-mushrooms': n => { for (let i = 0; i < n; i++) { const h = 0.16 + R() * 0.2, cr = 0.07 + R() * 0.06, p = place(cr * 0.8); if (!p) continue; solid(p.x, p.z, 0.025, 2.2); const y = tf(p.x, p.z), lean = (R() - .5) * 0.25; B.add(cyl(0.013, 0.02, h, 8), M(p.x, y, p.z, 0, 1, 1, 1, lean), { color: '#d8d0b8', color2: '#efe8d6', grad: 0.4 }); const top = new V3(0, h, 0).applyEuler(new THREE.Euler(lean, 0, 0)); const cap = new THREE.SphereGeometry(cr, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1); const tint = [L.accent, '#7ad0f0', '#c08aff'][i % 3]; B.add(cap, M(p.x, y + top.y, p.z + top.z), { color: mix(tint, '#20301a', 0.5), color2: mix(tint, '#ffffff', 0.1), grad: 0.6, jitter: 0.06 }); G.add(new THREE.CircleGeometry(cr * 0.97, 12).rotateX(Math.PI / 2), M(p.x, y + top.y - 0.001, p.z + top.z), { color: tint, grad: 0, jitter: 0, sway: 0.6, shade: false }); for (let k = 0; k < 6; k++) { const a = R() * 6.28, d = R() * cr * 0.7; G.add(new THREE.IcosahedronGeometry(0.004 + R() * 0.004, 0), M(p.x + Math.cos(a) * d, y + top.y + cr * 0.55 * Math.sqrt(1 - (d / cr) ** 2) - 0.001, p.z + top.z + Math.sin(a) * d), { color: '#ffffff', grad: 0, jitter: 0 }); } } },
    'crystals': n => { for (let i = 0; i < n; i++) { const p = place(0.04); if (!p) continue; const y = tf(p.x, p.z), big = R() < 0.4, cnt = 3 + Math.floor(R() * 4); solid(p.x, p.z, big ? 0.045 : 0.028, 0.8); const tint = biome.id === 'stormspire' ? '#fff07a' : biome.id === 'skyreef' ? '#ff9ad0' : L.accent; for (let k = 0; k < cnt; k++) { const h = (big ? 0.15 : 0.075) * (0.5 + R() * 0.7), w = h * 0.2; const g = new THREE.OctahedronGeometry(1, 0).scale(w, h / 2, w).translate(0, h * 0.35, 0); G.add(g, M(p.x + (R() - .5) * 0.03, y, p.z + (R() - .5) * 0.03, R() * 6, 1, 1, 1, (R() - .5) * 0.7, (R() - .5) * 0.7), { color: mix(tint, '#ffffff', 0.15 + R() * 0.2), color2: mix(tint, '#ffffff', 0.6), grad: 0.45, jitter: 0.12, sway: 0.35 }); } shadows.push({ x: p.x, z: p.z, r: big ? 0.13 : 0.08, k: -0.45, c: tint }); } },
    'vents': n => { for (let i = 0; i < n; i++) { const p = place(0.035); if (!p) continue; solid(p.x, p.z, 0.025, 0.5); const y = tf(p.x, p.z); B.add(new THREE.CylinderGeometry(0.008, 0.035, 0.022, 9, 1, true).translate(0, 0.011, 0), M(p.x, y, p.z), { color: P.rock, color2: '#5a2a1a', grad: 0.4 }); G.add(new THREE.CircleGeometry(0.009, 9).rotateX(-Math.PI / 2), M(p.x, y + 0.016, p.z), { color: '#ffb347', grad: 0, jitter: 0, sway: 1, shade: false }); vents.push({ x: p.x, y: y + 0.022, z: p.z }); } },
    'ice-spikes': n => { for (let i = 0; i < n; i++) { const p = place(0.03); if (!p) continue; solid(p.x, p.z, 0.02, 0.6); const y = tf(p.x, p.z); for (let k = 0; k < 3; k++) { const h = 0.05 + R() * 0.1; B.add(cone(0.012 + R() * 0.008, h, 5), M(p.x + (R() - .5) * 0.03, y, p.z + (R() - .5) * 0.03, R() * 6, 1, 1, 1, (R() - .5) * 0.4, (R() - .5) * 0.4), { color: '#8ac4ee', color2: '#f0faff', grad: 0.35, jitter: 0.1 }); } } },
    'ruins': n => { for (let i = 0; i < n; i++) { const p = place(0.1); if (!p) continue; const y = tf(p.x, p.z), a = R() * 3.14, len = 0.12 + R() * 0.1, rows = 3 + Math.floor(R() * 3), stone = P.rockTop; blocks.push({ x: p.x, z: p.z, r: len * 0.45 }); occupied.push({ x: p.x, z: p.z, r: len * 0.55 }); shadows.push({ x: p.x, z: p.z, r: len * 0.6, k: 0.3 }); const ca = Math.cos(a), sa = Math.sin(a); for (let r = 0; r < rows; r++) { const nb = 5; for (let b = 0; b < nb; b++) { if (r > 0 && R() < r * 0.22) continue; if (r === rows - 1 && (b === 0 || b === nb - 1) && R() < 0.5) continue; const off = (b - (nb - 1) / 2 + (r % 2) * 0.5) * len / nb; if (Math.abs(off) > len / 2) continue; B.add(box(len / nb - 0.003, 0.022, 0.03), M(p.x + ca * off, y + r * 0.023, p.z + sa * off, -a + (R() - .5) * 0.06), { color: mix(stone, P.rock, R() * 0.4), grad: 0.25, jitter: 0.06 }); } } if (R() < 0.6) { const off = len * 0.75; B.add(box(len / 5, 0.022, 0.03), M(p.x + ca * off, y + 0.004, p.z + sa * off + 0.03, R() * 3, 1, 1, 1, 0, 0.3), { color: stone, grad: 0.3 }); } } },
    'pillars': n => { for (let i = 0; i < n; i++) { const p = place(0.04); if (!p) continue; solid(p.x, p.z, 0.028, 1.5); const y = tf(p.x, p.z), broken = R() < 0.45, h = broken ? 0.06 + R() * 0.08 : 0.2 + R() * 0.08, stone = biome.id === 'stormspire' ? P.rockTop : mix(P.rockTop, '#ffffff', 0.2); B.add(box(0.056, 0.016, 0.056), M(p.x, y, p.z), { color: stone, grad: 0.3 }); B.add(cyl(0.02, 0.023, h, 8), M(p.x, y + 0.016, p.z, R()), { color: stone, grad: 0.3, jitter: 0.05 }); if (!broken) B.add(box(0.06, 0.014, 0.06), M(p.x, y + 0.016 + h, p.z), { color: stone, grad: 0.2 }); else { const fx = p.x + 0.05, fz = p.z + (R() - .5) * 0.08; B.add(cyl(0.02, 0.02, 0.08, 8).rotateZ(Math.PI / 2), M(fx, tf(fx, fz) + 0.018, fz, R() * 3), { color: stone, grad: 0.3 }); } } },
    'cacti': n => { for (let i = 0; i < n; i++) { const p = place(0.03); if (!p) continue; solid(p.x, p.z, 0.016, 1.2); const y = tf(p.x, p.z), h = 0.06 + R() * 0.08, col = { color: '#4a8a4a', color2: '#7ab86a', grad: 0.35, jitter: 0.05 }; B.add(new THREE.CapsuleGeometry(0.011, h, 3, 7).translate(0, h / 2 + 0.011, 0), M(p.x, y, p.z), col); for (const s of [-1, 1]) if (R() < 0.7) { const ah = h * 0.35, ay = h * (0.35 + R() * 0.3); B.add(new THREE.CapsuleGeometry(0.007, 0.018, 2, 6).rotateZ(Math.PI / 2), M(p.x + s * 0.018, y + ay, p.z), col); B.add(new THREE.CapsuleGeometry(0.007, ah, 2, 6).translate(0, ah / 2, 0), M(p.x + s * 0.03, y + ay, p.z), col); } if (R() < 0.4) G.add(new THREE.IcosahedronGeometry(0.006, 0), M(p.x, y + h + 0.022, p.z), { color: '#ff8ab0', grad: 0 }); } },
    'coral': n => { const tints = ['#ff7a8a', '#ffb06a', L.accent, '#c08aff', '#ff9ad0']; for (let i = 0; i < n; i++) { const p = place(0.04, { nearWater: true, tries: 60 }) || place(0.04); if (!p) continue; occupied.push({ x: p.x, z: p.z, r: 0.03 }); const y = tf(p.x, p.z), tint = tints[i % tints.length]; if (i % 2) { for (let k = 0; k < 7; k++) { const h = 0.025 + R() * 0.035; B.add(cyl(0.003, 0.005, h, 5), M(p.x + (R() - .5) * 0.03, y, p.z + (R() - .5) * 0.03, 0, 1, 1, 1, (R() - .5) * 0.8, (R() - .5) * 0.8), { color: tint, color2: mix(tint, '#ffffff', 0.4), grad: 0.4, sway: 'h', swayH: 0.08 }); } } else { B.add(new THREE.CircleGeometry(0.03, 9, 0, Math.PI).translate(0, 0.003, 0), M(p.x, y, p.z, R() * 3), { color: tint, color2: mix(tint, '#ffffff', 0.4), grad: 0.4, sway: 'h', swayH: 0.05 }); B.add(new THREE.CircleGeometry(0.03, 9, 0, Math.PI).translate(0, 0.003, 0).rotateY(Math.PI), M(p.x, y, p.z, 0), { color: tint, grad: 0.4 }); } } },
    'shells': n => { const tints = ['#fff0e6', '#ffd0c0', '#f0e0c8', '#ffe0ea']; for (let i = 0; i < n; i++) { const p = place(0.008, { avoid: false }); if (!p || wet.some(w => Math.hypot(p.x - w.x, p.z - w.z) < w.r)) continue; const y = tf(p.x, p.z); if (i % 2) B.add(new THREE.ConeGeometry(0.005, 0.014, 6).rotateZ(Math.PI / 2), M(p.x, y + 0.004, p.z, R() * 6), { color: tints[i % 4], grad: 0.3 }); else B.add(new THREE.SphereGeometry(0.007, 7, 2, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1), M(p.x, y, p.z, R() * 6), { color: tints[i % 4], grad: 0.4, jitter: 0.15 }); } for (let i = 0; i < 4; i++) { const p = place(0.012, { avoid: false }); if (!p) continue; const y = tf(p.x, p.z); for (let k = 0; k < 5; k++) B.add(new THREE.ConeGeometry(0.0035, 0.012, 3).rotateZ(-Math.PI / 2).translate(0.006, 0, 0), M(p.x, y + 0.002, p.z, k * 1.2566 + i, 1, 0.5, 1), { color: L.accent, grad: 0 }); } },
    'lily-pads': n => { for (let i = 0; i < n; i++) { const p = wet.length ? place(0.016, { onWater: true, avoid: false, tries: 80 }) : place(0.016); if (!p) continue; const r = 0.012 + R() * 0.01, y = wet.length ? waterY(p.x, p.z) + 0.001 : tf(p.x, p.z); B.add(new THREE.CircleGeometry(r, 10, 0.4, Math.PI * 2 - 0.4).rotateX(-Math.PI / 2), M(p.x, y, p.z, R() * 6), { color: '#3a7a3a', color2: '#6aa05a', grad: 0, jitter: 0.08 }); if (R() < 0.35) G.add(new THREE.ConeGeometry(0.006, 0.008, 5).translate(0, 0.004, 0), M(p.x, y, p.z), { color: '#ffd0e8', grad: 0.3 }); } },
    'kelp': n => { for (let i = 0; i < n; i++) { const p = place(0.02, { nearWater: true, tries: 60, avoid: true }) || place(0.02); if (!p) continue; const y = tf(p.x, p.z); for (let k = 0; k < 3; k++) { const h = 0.06 + R() * 0.06, g = new THREE.PlaneGeometry(0.012, h, 1, 5).translate(0, h / 2, 0), gp = g.attributes.position; for (let v = 0; v < gp.count; v++) gp.setX(v, gp.getX(v) + Math.sin(gp.getY(v) * 60 + k) * 0.006); g.computeVertexNormals(); B.add(g, M(p.x + (R() - .5) * 0.02, y, p.z + (R() - .5) * 0.02, R() * 6), { color: '#3a4a22', color2: '#8a8a3a', grad: 0.3, sway: 'h', swayH: 0.1 }); B.add(g.clone().rotateY(Math.PI), M(p.x, y, p.z), { color: '#3a4a22', grad: 0.3, sway: 'h', swayH: 0.1 }); } } },
    'bones': n => { for (let i = 0; i < n; i++) { const p = place(0.05); if (!p) continue; occupied.push({ x: p.x, z: p.z, r: 0.04 }); const y = tf(p.x, p.z), a = R() * 6.28, bone = '#e8dcc0'; for (let k = 0; k < 5; k++) { const rib = new THREE.TorusGeometry(0.025 - Math.abs(k - 2) * 0.003, 0.0025, 3, 10, Math.PI); B.add(rib, M(p.x + Math.cos(a) * (k - 2) * 0.012, y, p.z + Math.sin(a) * (k - 2) * 0.012, -a + Math.PI / 2), { color: bone, grad: 0.3 }); } B.add(cyl(0.003, 0.003, 0.07, 4).rotateZ(Math.PI / 2), M(p.x, y + 0.002, p.z, -a), { color: bone, grad: 0.2 }); B.add(rockGeo(0.014, 0, 0.15, i), M(p.x + Math.cos(a) * 0.045, y + 0.008, p.z + Math.sin(a) * 0.045, a), { color: bone, grad: 0.4 }); } },
    'star-shards': n => { for (let i = 0; i < n; i++) { const p = place(0.015); if (!p) continue; const y = tf(p.x, p.z), h = 0.02 + R() * 0.03; G.add(new THREE.OctahedronGeometry(1, 0).scale(h * 0.3, h * 0.6, h * 0.3), M(p.x, y + h * 0.35, p.z, R() * 6, 1, 1, 1, (R() - .5) * 0.6, (R() - .5) * 0.6), { color: L.accent, color2: '#ffffff', grad: 0.4, sway: 0.8 }); shadows.push({ x: p.x, z: p.z, r: 0.03, k: -0.3, c: L.accent }); } },
    'lanterns': n => { for (let i = 0; i < n; i++) { const p = place(0.02); if (!p) continue; solid(p.x, p.z, 0.012, 0.6); const y = tf(p.x, p.z), h = 0.09 + R() * 0.04; B.add(cyl(0.0025, 0.003, h, 4), M(p.x, y, p.z), { color: '#3a2e22', grad: 0.2 }); B.add(box(0.025, 0.003, 0.004), M(p.x + 0.01, y + h, p.z), { color: '#3a2e22', grad: 0 }); G.add(box(0.012, 0.016, 0.012), M(p.x + 0.02, y + h - 0.02, p.z, 0.4), { color: L.accent, color2: '#fff2c8', grad: 0.3, sway: 0.5 }); B.add(cone(0.01, 0.007, 4), M(p.x + 0.02, y + h - 0.004, p.z, 0.4 + Math.PI / 4), { color: '#2a2018', grad: 0 }); shadows.push({ x: p.x + 0.02, z: p.z, r: 0.07, k: -0.35, c: L.accent }); } },
    'scrap': n => { const metals = ['#8a5a3a', '#a0522d', '#6a6a70', '#5a6a5a', '#8a7a5a']; for (let i = 0; i < n; i++) { const p = place(0.05); if (!p) continue; solid(p.x, p.z, 0.035, 1.3); const y = tf(p.x, p.z); for (let k = 0; k < 4; k++) { const s = 0.018 + R() * 0.025, col = metals[Math.floor(R() * metals.length)]; const g = R() < 0.5 ? box(s * 1.4, s, s) : cyl(s * 0.5, s * 0.5, s * 1.6, 7); B.add(g, M(p.x + (R() - .5) * 0.05, y + k * 0.012, p.z + (R() - .5) * 0.05, R() * 6, 1, 1, 1, (R() - .5) * 0.8, (R() - .5) * 0.8), { color: col, color2: mix(col, '#d8c0a0', 0.25), grad: 0.35, jitter: 0.12 }); } if (i % 3 === 0) { B.add(new THREE.TorusGeometry(0.02, 0.006, 5, 10), M(p.x + 0.04, y + 0.015, p.z, R() * 3, 1, 1, 1, 0.3), { color: '#2a2a2a', grad: 0.2 }); } } },
    'gears': n => { for (let i = 0; i < n; i++) { const r = 0.025 + R() * 0.04, p = place(r * 0.9); if (!p) continue; const y = tf(p.x, p.z), upright = R() < 0.5, col = R() < 0.5 ? '#b8862a' : '#8a6a4a'; const g = gearGeo(r, 0.01); if (upright) { solid(p.x, p.z, r * 0.4, 0.8); B.add(g.rotateX(Math.PI / 2), M(p.x, y + r * 0.7, p.z, R() * 6), { color: col, color2: mix(col, '#fff0c0', 0.3), grad: 0.35, jitter: 0.06 }); } else { occupied.push({ x: p.x, z: p.z, r }); B.add(g, M(p.x, y + 0.001, p.z, R() * 6), { color: col, grad: 0.2 }); } } },
    'sky-islands': n => { for (let i = 0; i < n; i++) { const r = 0.08 + R() * 0.07, p = place(r * 0.7, { avoid: true }); if (!p) continue; occupied.push({ x: p.x, z: p.z, r: r * 0.5 }); const y = 0.12 + R() * 0.2; islands.push({ x: p.x, z: p.z, y, ph: R() * 6.28 }); const ig = new THREE.ConeGeometry(r, r * 1.3, 8, 2).rotateX(Math.PI), gp = ig.attributes.position; for (let v = 0; v < gp.count; v++) { const k = 1 + (hash(gp.getX(v) * 40, gp.getY(v) * 40, gp.getZ(v) * 40 + i) - 0.5) * 0.4; gp.setXYZ(v, gp.getX(v) * k, gp.getY(v), gp.getZ(v) * k); } ig.computeVertexNormals(); Is.add(ig, M(p.x, y - r * 0.65, p.z), { color: '#6a5a4a', color2: P.rockTop, grad: 0.5, jitter: 0.1 }); Is.add(new THREE.CylinderGeometry(r * 1.02, r, 0.012, 8), M(p.x, y + 0.006, p.z), { color: P.leafDark, color2: P.leaf, grad: 0.4 }); if (R() < 0.7) { Is.add(cyl(0.006, 0.009, 0.05, 5), M(p.x, y + 0.012, p.z), { color: P.trunk }); Is.add(blobGeo(0.035, i), M(p.x, y + 0.075, p.z), { color: P.leafDark, color2: '#ffb0d8', grad: 0.6, sway: 0.15 }); } for (let k = 0; k < 2; k++) IsG.add(new THREE.OctahedronGeometry(0.008, 0).scale(1, 2, 1), M(p.x + (R() - .5) * r, y - r * 0.4, p.z + (R() - .5) * r), { color: L.accent, grad: 0.3, sway: 0.5 }); } },
    'tufts': n => { for (let i = 0; i < n; i++) { const p = place(0.01, { avoid: false }); if (!p || wet.some(w => Math.hypot(p.x - w.x, p.z - w.z) < w.r + 0.01) || inStream(p.x, p.z)) continue; const y = tf(p.x, p.z); const base = snowy ? '#9ab0a8' : biome.id === 'caldera' ? '#6a6a3a' : biome.id === 'crater' ? '#7a8a9a' : mix(L.ground2, '#000000', 0.15); for (let k = 0; k < 5; k++) { const h = 0.012 + R() * 0.012; B.add(blade(h, 0.0022), M(p.x + (R() - .5) * 0.012, y, p.z + (R() - .5) * 0.012, R() * 6, 1, 1, 1, (R() - .5) * 0.5, (R() - .5) * 0.5), { color: base, color2: mix(base, '#f0f0a0', 0.35), grad: 0.4, sway: 'h', swayH: 0.025 }); } if (biome.id === 'glade' && R() < 0.3) G.add(new THREE.IcosahedronGeometry(0.0035, 0), M(p.x, y + 0.02, p.z), { color: R() < 0.5 ? '#fff6a0' : '#ffffff', grad: 0, sway: 0.2 }); } },
    'clouds': n => { const storm = biome.id === 'stormspire', sky = biome.id === 'skyreef'; for (let i = 0; i < (sky ? Math.ceil(n / 2) : n); i++) { let x = (R() * 2 - 1) * 1.1, z = (R() * 2 - 1) * 0.45, y = sky ? 0.3 + R() * 0.1 : storm ? 0.36 + R() * 0.08 : 0.32 + R() * 0.1; const col = storm ? '#5a6070' : '#ffffff', col2 = storm ? '#9aa0b0' : '#fff8f0'; for (let k = 0; k < 5; k++) { const rr = 0.03 + R() * 0.035; Cl.add(new THREE.SphereGeometry(rr, 9, 6), M(x + (k - 2) * 0.035, y + (k % 2) * 0.012, z + (R() - .5) * 0.04, R() * 6, 1, 0.7, 1), { color: col, color2: col2, grad: 0.3, jitter: 0 }); } if (storm && i % 2 === 0) bolts.push({ x, y, z }); } if (sky) { for (let i = 0; i < 46; i++) { const t = i / 46, per = 2 * (2 * BX + 2 * BZ), d = t * per; let x, z; if (d < 2 * BX) { x = -BX + d; z = BZ; } else if (d < 2 * BX + 2 * BZ) { x = BX; z = BZ - (d - 2 * BX); } else if (d < 4 * BX + 2 * BZ) { x = BX - (d - 2 * BX - 2 * BZ); z = -BZ; } else { x = -BX; z = -BZ + (d - 4 * BX - 2 * BZ); } const rr = 0.05 + R() * 0.035; Cl.add(new THREE.SphereGeometry(rr, 9, 6), M(x + (R() - .5) * 0.03, 0.005 + R() * 0.015, z + (R() - .5) * 0.03, R() * 6, 1.2, 0.55, 1.2), { color: '#e8f0ff', color2: '#ffffff', grad: 0.25, jitter: 0 }); } } },
    'fireflies': n => { for (let i = 0; i < n; i++) flies.push({ x: (R() * 2 - 1) * 1.1, z: (R() * 2 - 1) * 0.5, y: 0.04 + R() * 0.12, ph: R() * 6.28, sp: 0.4 + R() * 0.6 }); },
  };
  const vents = [], islands = [], flies = [], bolts = [];

  // ---------------- the landmark: one big piece per place at one end of the table, so each reads at a glance
  const LS = R() < 0.5 ? -1 : 1, LX = LS * 1.0, LZ = -0.28;
  occupied.push({ x: LX, z: LZ, r: 0.2 });
  if (biome.id === 'crater') ops.push({ t: 'crater', x: LX, z: LZ, r: 0.19, d: 0.03, h: 0.016 });
  if (biome.id === 'caldera') ops.push({ t: 'mound', x: LX, z: LZ, rx: 0.24, rz: 0.2, a: 0, h: 0.02 });
  const lit = (g, m, o) => B.add(g, m, o), glo = (g, m, o) => G.add(g, m, o);
  const landmark = () => {
    const y = tf(LX, LZ), x = LX, z = LZ;
    const rockJ = (g, amt, sd) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + (hash(p.getX(i) * 30 + sd, p.getY(i) * 30, p.getZ(i) * 30) - 0.5) * amt; p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); } g.computeVertexNormals(); return g; };
    switch (biome.id) {
      case 'glade': {   // the old oak with a swing
        blocks.push({ x, z, r: 0.05 }); shadows.push({ x, z, r: 0.2, k: 0.4 });
        lit(cyl(0.028, 0.05, 0.24, 8), M(x, y, z), { color: P.trunk, color2: mix(P.trunk, '#ffffff', 0.15), grad: 0.35 });
        for (let k = 0; k < 5; k++) lit(cone(0.018, 0.07, 5).rotateZ(Math.PI / 2.4), M(x, y + 0.01, z, k * 1.256), { color: P.trunk, grad: 0.3 });
        lit(cyl(0.012, 0.016, 0.12, 6).rotateZ(-1.1), M(x, y + 0.2, z, 0.4), { color: P.trunk, grad: 0.2 });
        for (let k = 0; k < 9; k++) { const a = k * 0.7, d = k ? 0.06 + (k % 3) * 0.025 : 0; lit(blobGeo(0.07 + (k % 3) * 0.015, k + 40, 0.2), M(x + Math.cos(a) * d, y + 0.27 + (k % 2) * 0.04 + (k ? 0 : 0.06), z + Math.sin(a) * d, k), { color: P.leafDark, color2: P.leaf, grad: 0.55, jitter: 0.1, sway: 0.1 }); }
        const sx = x + Math.cos(0.4) * 0.1, sz = z - Math.sin(0.4) * 0.1;
        for (const o of [-0.012, 0.012]) lit(cyl(0.0008, 0.0008, 0.15, 3), M(sx + o, y + 0.07, sz), { color: '#d8c8a0', grad: 0 });
        lit(box(0.034, 0.004, 0.014), M(sx, y + 0.068, sz), { color: '#8a5a32', grad: 0 });
        for (let k = 0; k < 14; k++) { const a = R() * 6.28, d = 0.08 + R() * 0.08; glo(new THREE.IcosahedronGeometry(0.004, 0), M(x + Math.cos(a) * d, tf(x + Math.cos(a) * d, z + Math.sin(a) * d) + 0.008, z + Math.sin(a) * d), { color: ['#fff6a0', '#ffffff', '#ffb0d0'][k % 3], grad: 0 }); }
        break;
      }
      case 'caldera': {   // a small volcano with a glowing crater
        blocks.push({ x, z, r: 0.17 });
        lit(rockJ(new THREE.CylinderGeometry(0.06, 0.2, 0.22, 14, 4, true).translate(0, 0.11, 0), 0.25, 1), M(x, y - 0.005, z), { color: '#1e1818', color2: '#4a3430', grad: 0.4, jitter: 0.1 });
        glo(new THREE.CircleGeometry(0.058, 14).rotateX(-Math.PI / 2), M(x, y + 0.205, z), { color: '#ffd060', grad: 0, sway: 1, shade: false });
        for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.5; const g = new THREE.BoxGeometry(0.014, 0.004, 0.24).translate(0, 0, 0.12).rotateX(1.0); glo(g, M(x + Math.cos(a) * 0.062, y + 0.205, z + Math.sin(a) * 0.062, -a + Math.PI / 2), { color: '#ff6a1f', color2: '#ffc060', grad: 0.5, sway: 1, shade: false }); }
        vents.push({ x, y: y + 0.21, z }); vents.push({ x: x + 0.01, y: y + 0.21, z: z - 0.01 });
        break;
      }
      case 'tidepools': {   // a sea arch and a little lighthouse
        blocks.push({ x: x - 0.08, z, r: 0.05 }, { x: x + 0.08, z, r: 0.05 });
        for (const s2 of [-1, 1]) lit(rockJ(cyl(0.04, 0.055, 0.13, 8), 0.3, s2), M(x + s2 * 0.085, y, z), { color: P.rock, color2: P.rockTop, grad: 0.45, jitter: 0.1 });
        lit(rockJ(new THREE.TorusGeometry(0.085, 0.03, 6, 12, Math.PI), 0.25, 3), M(x, y + 0.12, z), { color: P.rock, color2: P.rockTop, grad: 0.4, jitter: 0.1 });
        const hx2 = x - LS * 0.12, hz2 = z + 0.12; blocks.push({ x: hx2, z: hz2, r: 0.04 });
        lit(rockGeo(0.05, 1, 0.25, 9), M(hx2, y + 0.01, hz2), { color: P.rock, color2: P.rockTop, grad: 0.4 });
        for (let k = 0; k < 4; k++) lit(cyl(0.022 - k * 0.002, 0.024 - k * 0.002, 0.035, 10), M(hx2, y + 0.04 + k * 0.035, hz2), { color: k % 2 ? '#ffffff' : '#d84a3a', grad: 0.15, jitter: 0.02 });
        glo(new THREE.CylinderGeometry(0.017, 0.017, 0.02, 8).translate(0, 0.01, 0), M(hx2, y + 0.18, hz2), { color: '#fff2b0', grad: 0, sway: 0.6 });
        lit(cone(0.022, 0.025, 8), M(hx2, y + 0.2, hz2), { color: '#3a3a44', grad: 0.2 });
        break;
      }
      case 'frostshelf': {   // a glacier block with a frozen waterfall
        blocks.push({ x, z, r: 0.15 });
        for (let k = 0; k < 7; k++) { const a = k * 0.9, d = k ? 0.08 : 0, h = 0.14 + R() * 0.2 - d * 0.6, w = 0.05 + R() * 0.03; lit(rockJ(box(w, h, w * 0.9), 0.3, k), M(x + Math.cos(a) * d, y - 0.005, z + Math.sin(a) * d * 0.7, R() * 6), { color: '#7ab8e8', color2: '#f4fbff', grad: 0.55, jitter: 0.08 }); }
        glo(new THREE.PlaneGeometry(0.05, 0.22, 1, 4).translate(0, 0.11, 0), M(x, y, z + 0.1), { color: '#bfe8ff', color2: '#ffffff', grad: 0.4, sway: 0.4 });
        break;
      }
      case 'dunes': {   // a sandstone gate with a glowing keystone, and a fallen obelisk
        blocks.push({ x: x - 0.09, z, r: 0.035 }, { x: x + 0.09, z, r: 0.035 });
        const st = mix(P.rockTop, '#ffffff', 0.15);
        for (const s2 of [-1, 1]) for (let k = 0; k < 5; k++) lit(box(0.05, 0.04, 0.05), M(x + s2 * 0.09 + (R() - .5) * 0.004, y + k * 0.04, z, (R() - .5) * 0.06), { color: mix(st, P.rock, R() * 0.35), grad: 0.3, jitter: 0.06 });
        lit(box(0.25, 0.04, 0.06), M(x, y + 0.2, z), { color: st, grad: 0.3 });
        glo(new THREE.OctahedronGeometry(0.018, 0), M(x, y + 0.22, z + 0.03), { color: L.accent, color2: '#ffffff', grad: 0.4, sway: 0.8 });
        const ox = x - LS * 0.05, oz = z + 0.16; blocks.push({ x: ox, z: oz, r: 0.03 });
        lit(cone(0.03, 0.22, 4).rotateZ(Math.PI / 2 - 0.12), M(ox, y + 0.012, oz, 0.5), { color: st, color2: mix(st, '#ffffff', 0.2), grad: 0.3 });
        break;
      }
      case 'stormspire': {   // the spire, with a lightning rod crystal
        blocks.push({ x, z, r: 0.1 });
        let yy = y - 0.005;
        for (let k = 0; k < 6; k++) { const r = 0.1 - k * 0.014, h = 0.075; lit(rockJ(new THREE.CylinderGeometry(r * 0.8, r, h, 7, 1).translate(0, h / 2, 0), 0.35, k), M(x + Math.sin(k) * 0.008, yy, z, k), { color: '#3a3e4a', color2: '#6a7080', grad: 0.4, jitter: 0.1 }); yy += h * 0.92; }
        glo(new THREE.OctahedronGeometry(1, 0).scale(0.016, 0.05, 0.016), M(x, yy + 0.04, z), { color: '#fff07a', color2: '#ffffff', grad: 0.4, sway: 1 });
        bolts.push({ x, y: yy + 0.42, z: z });
        break;
      }
      case 'fungal': {   // a fallen hollow log covered in shelf fungi
        blocks.push({ x: x - 0.1, z, r: 0.06 }, { x, z, r: 0.06 }, { x: x + 0.1, z, r: 0.06 });
        lit(new THREE.CylinderGeometry(0.055, 0.06, 0.34, 10, 1, true).rotateZ(Math.PI / 2), M(x, y + 0.05, z, 0.25), { color: P.bark, color2: mix(P.bark, '#8a7a5a', 0.3), grad: 0.4, jitter: 0.1 });
        for (const s2 of [-1, 1]) lit(new THREE.RingGeometry(0.035, 0.058, 10).rotateY(s2 * Math.PI / 2), M(x + Math.cos(0.25) * s2 * 0.17, y + 0.05, z - Math.sin(0.25) * s2 * 0.17, 0), { color: '#c8a878', grad: 0 });
        for (let k = 0; k < 8; k++) { const t = (k / 7 - 0.5) * 0.28, a = 0.25; glo(new THREE.CircleGeometry(0.018 + (k % 3) * 0.006, 8, 0, Math.PI).rotateX(-Math.PI / 2), M(x + Math.cos(a) * t, y + 0.07 + (k % 2) * 0.03, z - Math.sin(a) * t + 0.055, 0), { color: ['#b6f08a', '#7ad0f0', '#ffcf7a'][k % 3], grad: 0, sway: 0.7 }); }
        lit(blobGeo(0.035, 5), M(x - 0.05, y + 0.105, z, 0, 1, 0.5, 1), { color: '#3a6a2a', color2: '#6a9a3a', grad: 0.3 });
        break;
      }
      case 'crystal': {   // the heart crystal
        blocks.push({ x, z, r: 0.1 });
        lit(rockGeo(0.1, 1, 0.3, 7), M(x, y, z, 0, 1, 0.5, 1), { color: P.rock, color2: P.rockTop, grad: 0.4 });
        for (let k = 0; k < 7; k++) { const h = k ? 0.12 + R() * 0.12 : 0.34, w = h * 0.17, a = k * 0.9; glo(new THREE.OctahedronGeometry(1, 0).scale(w, h / 2, w).translate(0, h * 0.4, 0), M(x + (k ? Math.cos(a) * 0.05 : 0), y + 0.02, z + (k ? Math.sin(a) * 0.05 : 0), R() * 6, 1, 1, 1, k ? Math.sin(a) * 0.45 : 0, k ? -Math.cos(a) * 0.45 : 0), { color: mix(L.accent, '#ffffff', 0.1), color2: mix(L.accent, '#ffffff', 0.7), grad: 0.5, jitter: 0.12, sway: 0.5 }); }
        shadows.push({ x, z, r: 0.22, k: -0.4, c: L.accent });
        break;
      }
      case 'bog': {   // a crooked dead tree hung with lanterns
        blocks.push({ x, z, r: 0.04 }); shadows.push({ x, z, r: 0.12, k: 0.3 });
        let px = x, py = y, pz = z;
        for (let k = 0; k < 6; k++) { const nx = px + Math.sin(k * 1.7) * 0.02, nz = pz + Math.cos(k * 1.3) * 0.012, ny = py + 0.05, len = Math.hypot(nx - px, ny - py, nz - pz); const g = new THREE.CylinderGeometry(0.02 - k * 0.0025, 0.024 - k * 0.0025, len, 6).rotateX(Math.PI / 2); g.lookAt(new V3(nx - px, ny - py, nz - pz)); g.translate((px + nx) / 2, (py + ny) / 2, (pz + nz) / 2); lit(g, null, { color: '#2e2820', color2: '#4a4234', grad: 0.3 }); px = nx; py = ny; pz = nz; }
        for (let k = 0; k < 5; k++) { const a = k * 1.3 + 0.3, by = y + 0.14 + k * 0.03, len = 0.12 - k * 0.012, ex = x + Math.cos(a) * len, ez = z + Math.sin(a) * len; const g = new THREE.CylinderGeometry(0.003, 0.008, len, 4).rotateX(Math.PI / 2); g.lookAt(new V3(ex - x, 0.03, ez - z)); g.translate((x + ex) / 2, by + 0.015, (z + ez) / 2); lit(g, null, { color: '#3a3428', grad: 0.2 }); if (k < 4) { lit(cyl(0.0006, 0.0006, 0.04, 3), M(ex, by - 0.01, ez), { color: '#222', grad: 0 }); glo(box(0.012, 0.016, 0.012), M(ex, by - 0.026, ez, a), { color: L.accent, color2: '#fff2c8', grad: 0.3, sway: 0.6 }); shadows.push({ x: ex, z: ez, r: 0.08, k: -0.3, c: L.accent }); } }
        break;
      }
      case 'skyreef': {   // the high island with a waterfall and a tiny shrine
        const iy = 0.3, r = 0.16; islands.push({ x, z, y: iy });
        Is.add(rockJ(new THREE.ConeGeometry(r, r * 1.5, 10, 3).rotateX(Math.PI), 0.35, 2), M(x, iy - r * 0.75, z), { color: '#6a5a4a', color2: P.rockTop, grad: 0.5, jitter: 0.1 });
        Is.add(new THREE.CylinderGeometry(r * 1.03, r, 0.014, 10), M(x, iy + 0.007, z), { color: P.leafDark, color2: P.leaf, grad: 0.4 });
        Is.add(box(0.03, iy * 0.9, 0.006), M(x + LS * -0.02, iy * 0.1, z + r * 0.92), { color: '#cfefff', color2: '#ffffff', grad: 0.5, jitter: 0.12 });
        for (const s2 of [-1, 1]) Is.add(cyl(0.006, 0.006, 0.06, 6), M(x + s2 * 0.03, iy + 0.014, z), { color: '#e86a6a', grad: 0.2 });
        Is.add(box(0.085, 0.008, 0.02), M(x, iy + 0.072, z), { color: '#e86a6a', grad: 0.2 });
        Is.add(blobGeo(0.04, 8), M(x - 0.07, iy + 0.05, z - 0.05), { color: P.leafDark, color2: '#ffb0d8', grad: 0.6 });
        Cl.add(new THREE.SphereGeometry(0.05, 9, 6), M(x, 0.04, z + 0.16), { color: '#ffffff', grad: 0.2, jitter: 0 });
        break;
      }
      case 'scrapyard': {   // a rusted crane tower with a hook and a lamp
        blocks.push({ x, z, r: 0.07 });
        const H2 = 0.38, w = 0.07, rust = '#8a4a2a';
        for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) lit(cyl(0.004, 0.005, H2, 4), M(x + dx * w / 2, y, z + dz * w / 2), { color: rust, grad: 0.3 });
        for (let k = 1; k < 7; k++) for (const [ax, az, bx2, bz2] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) { const g = cyl(0.0025, 0.0025, w * 1.12, 3).rotateZ(Math.PI / 2).translate(-w * 0.56, 0, 0); const ang = Math.atan2(-(bz2 - az), bx2 - ax); lit(g, M(x + ax * w / 2, y + k * H2 / 7, z + az * w / 2, ang, 1, 1, 1, 0, (k % 2 ? 0.5 : -0.5)), { color: rust, grad: 0 }); }
        lit(box(0.3, 0.012, 0.016).translate(0.08, 0, 0), M(x, y + H2, z, LS > 0 ? Math.PI : 0), { color: '#c8862a', grad: 0.2 });
        const hx2 = x + (LS > 0 ? -0.2 : 0.2);
        lit(cyl(0.0008, 0.0008, 0.18, 3), M(hx2, y + H2 - 0.18, z), { color: '#222', grad: 0 });
        lit(new THREE.TorusGeometry(0.012, 0.003, 4, 8, Math.PI * 1.4), M(hx2, y + H2 - 0.19, z, 0, 1, 1, 1, 0, Math.PI), { color: '#555', grad: 0 });
        glo(new THREE.IcosahedronGeometry(0.012, 0), M(x, y + H2 + 0.02, z), { color: L.accent, grad: 0, sway: 1 });
        const g2 = gearGeo(0.08, 0.014); lit(g2.rotateX(Math.PI / 2), M(x - LS * 0.1, y + 0.06, z + 0.08, 0.6, 1, 1, 1, 0.3), { color: '#a0722a', color2: '#e0b060', grad: 0.35 });
        break;
      }
      case 'crater': {   // the fallen star: a meteor with glowing cracks in the big crater
        blocks.push({ x, z, r: 0.08 });
        lit(rockGeo(0.075, 1, 0.3, 11), M(x, y + 0.03, z, 0.3), { color: '#2a2830', color2: '#5a5868', grad: 0.4, jitter: 0.12 });
        for (let k = 0; k < 9; k++) { const a = k * 0.7, e = 0.3 + (k % 3) * 0.4; glo(new THREE.OctahedronGeometry(1, 0).scale(0.012, 0.03, 0.012), M(x + Math.cos(a) * 0.06 * Math.cos(e), y + 0.03 + Math.sin(e) * 0.05, z + Math.sin(a) * 0.06 * Math.cos(e), a, 1, 1, 1, Math.cos(a) * 0.8, Math.sin(a) * 0.8), { color: L.accent, color2: '#ffffff', grad: 0.4, sway: 1 }); }
        shadows.push({ x, z, r: 0.25, k: -0.35, c: L.accent });
        break;
      }
    }
  };
  later.push(landmark);

  // shaping + reservations first, then terrain, then objects
  for (const kind of ORDER) if (counts[kind] && builders[kind]) builders[kind](counts[kind]);
  const waterY = (x, z) => BASE - 0.004;
  // objects
  for (const kind of ORDER) if (counts[kind] && objects[kind]) objects[kind](counts[kind]);
  for (const f of later) f();

  // tall grass patches (one patch index each, for rustle)
  grass.forEach((g, i) => {
    const n = 70, base = biome.id === 'caldera' ? '#7a6a3a' : biome.id === 'crater' ? '#a8b4c8' : snowy ? '#8aa8a0' : biome.id === 'dunes' ? '#a8a050' : mix(L.ground2, '#2a5a1a', 0.35);
    const tip = biome.night ? mix(base, L.accent, biome.id === 'crater' ? 0.7 : 0.35) : mix(base, '#f2f0a0', 0.4);
    for (let k = 0; k < n; k++) {
      const a = R() * 6.28, d = Math.sqrt(R()) * g.r, x = g.x + Math.cos(a) * d, z = g.z + Math.sin(a) * d, h = 0.04 + R() * 0.04 * (1 - d / g.r * 0.6);
      B.add(blade(h, 0.006), M(x, heightAt(x, z) - 0.002, z, R() * 6, 1, 1, 1, (R() - .5) * 0.45, (R() - .5) * 0.45), { color: base, color2: tip, grad: 0.45, jitter: 0.08, sway: 'h', swayH: 0.07, patch: Math.min(15, i) });
    }
  });

  // ---------------- terrain (grid + skirt)
  const tg = new THREE.PlaneGeometry(BX * 2, BZ * 2, NX, NZ).rotateX(-Math.PI / 2), tp = tg.attributes.position;
  for (let i = 0; i < tp.count; i++) tp.setY(i, rawH(tp.getX(i), tp.getZ(i)));
  tg.computeVertexNormals();
  const g0 = C(L.ground), g1 = C(L.ground2);
  B.add(tg, null, { grad: 0, jitter: 0.03, colorFn: (x, y, z) => {
    const c = g0.clone().lerp(g1, clamp(noise2(x * 2.2, z * 2.6, 1.1) * 1.2 - 0.1, 0, 1));
    const lift = y - BASE;
    if (counts['dunes']) c.lerp(C('#fff0c8'), clamp(lift * 9, 0, 0.5));
    if (counts['snow-drifts']) { c.lerp(C('#b8d0ec'), clamp((0.012 - lift) * 25, 0, 0.45)); c.lerp(C('#ffffff'), clamp(lift * 18, 0, 0.8)); }
    if (counts['craters'] && lift < -0.004) c.multiplyScalar(0.8);
    for (const p of paints) { const d = Math.hypot(x - p.x, z - p.z) / p.r; if (d < 1) c.lerp(C(p.c), p.k * smooth(1 - d)); }
    if (stream) { const d = Math.abs(x - streamX(z)); if (d < stream.w * 1.5) c.lerp(C('#6a5a40'), 0.6 * smooth(1 - d / (stream.w * 1.5))); }
    for (const s of shadows) { const d = Math.hypot(x - s.x, z - s.z) / s.r; if (d < 1) { if (s.k > 0) c.multiplyScalar(1 - s.k * smooth(1 - d)); else c.lerp(C(s.c), -s.k * smooth(1 - d)); } }
    return c;
  } });
  // skirt round the slab: the model-base edge
  const skirt = (ax, az, bx, bz, steps) => {
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps;
      const x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
      const h0 = rawH(x0, z0), h1 = rawH(x1, z1);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([x0, -0.001, z0, x1, -0.001, z1, x1, h1, z1, x0, -0.001, z0, x1, h1, z1, x0, h0, z0], 3));
      g.computeVertexNormals();
      B.add(g, null, { color: mix(L.edge, '#000000', 0.25), color2: L.edge, grad: 0, jitter: 0.04 });
    }
  };
  skirt(-BX, BZ, BX, BZ, 24); skirt(BX, -BZ, -BX, -BZ, 24); skirt(BX, BZ, BX, -BZ, 10); skirt(-BX, -BZ, -BX, BZ, 10);
  // a thin trim band just under the top edge
  for (const [w, d, x, z] of [[BX * 2 + 0.006, 0.004, 0, BZ], [BX * 2 + 0.006, 0.004, 0, -BZ], [0.004, BZ * 2, BX, 0], [0.004, BZ * 2, -BX, 0]])
    B.add(box(w, 0.004, d), M(x, 0.004, z), { color: mix(L.edge, '#ffffff', 0.25), grad: 0, jitter: 0 });

  // ---------------- water / lava surfaces
  for (const w of wet) {
    const y = waterY(w.x, w.z);
    if (w.kind === 'lava') {
      G.add(new THREE.RingGeometry(0.0001, w.r * 1.02, 28, 7).rotateX(-Math.PI / 2), M(w.x, y + 0.001, w.z), { grad: 0, jitter: 0.05, sway: 1, shade: false, colorFn: (x, yy, z) => { const d = clamp(Math.hypot(x - w.x, z - w.z) / w.r, 0, 1), n = noise2(x * 50, z * 50, w.x * 9); return mix(mix('#ffc050', '#ff5a14', d ** 0.8), '#b02808', clamp((n - 0.5) * 2.5, 0, 0.7) * (0.3 + d)); } }); G.add(new THREE.RingGeometry(w.r * 1.0, w.r * 1.22, 28).rotateX(-Math.PI / 2), M(w.x, y + 0.004, w.z), { grad: 0, jitter: 0.1, shade: false, colorFn: (x, yy, z) => mix('#a02a08', '#1a0c08', clamp((Math.hypot(x - w.x, z - w.z) / w.r - 1) / 0.22, 0, 1) ** 0.6) });
      for (let k = 0; k < 4; k++) { const a = R() * 6.28, d = R() * w.r * 0.6; if (k < 2) B.add(rockGeo(0.01 + R() * 0.01, 0, 0.3, k), M(w.x + Math.cos(a) * d, y + 0.002, w.z + Math.sin(a) * d, R() * 6, 1, 0.5, 1), { color: '#1a1414', color2: '#5a2a1a', grad: 0.5 }); }
    } else {
      Wt.add(new THREE.CircleGeometry(w.r * 1.04, 24).rotateX(-Math.PI / 2), M(w.x, y, w.z), { grad: 0, jitter: 0, colorFn: (x, yy, z) => mix(mix(L.water, '#06141c', 0.45), L.water, clamp(Math.hypot(x - w.x, z - w.z) / w.r, 0, 1) ** 2) });
    }
  }
  if (stream) {
    const steps = 30, pts = [];
    for (let i = 0; i <= steps; i++) { const z = -BZ + (2 * BZ) * i / steps; pts.push([streamX(z), z]); }
    const pos = [];
    for (let i = 0; i < steps; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], y = BASE - 0.006, w = stream.w * 0.95;
      pos.push(ax - w, y, az, bx - w, y, bz, bx + w, y, bz, ax - w, y, az, bx + w, y, bz, ax + w, y, az);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    Wt.add(g, null, { color: mix(L.water, '#06141c', 0.3), grad: 0, jitter: 0 });
    for (let i = 0; i < 14; i++) { const z = -BZ + 0.05 + R() * (BZ * 2 - 0.1), s = R() < 0.5 ? -1 : 1, x = streamX(z) + s * stream.w * (0.9 + R() * 0.3), rr = 0.008 + R() * 0.01; B.add(rockGeo(rr, 0, 0.3, i), M(x, rawH(x, z) + rr * 0.2, z, R() * 6), { color: P.rock, color2: P.rockTop, grad: 0.3 }); }
    // a little plank bridge
    const bz = 0.18, bx = streamX(bz);
    for (let k = -3; k <= 3; k++) B.add(box(stream.w * 2.8, 0.004, 0.011), M(bx, BASE + 0.004, bz + k * 0.012, 0), { color: mix(P.bark, '#e0c08a', hash(k, 1, 2) * 0.4), grad: 0.2 });
  }

  // ---------------- meshes
  group.add(B.mesh(mats.lit));
  if (!G.empty) group.add(G.mesh(mats.glow));
  if (!Wt.empty) { const w = Wt.mesh(mats.water); w.renderOrder = 2; group.add(w); }
  let cloudMesh = null, islandGroup = null;
  if (!Cl.empty) { cloudMesh = Cl.mesh(mats.cloud); cloudMesh.matrixAutoUpdate = true; group.add(cloudMesh); }
  if (!Is.empty) { islandGroup = new THREE.Group(); islandGroup.add(Is.mesh(mats.lit)); if (!IsG.empty) islandGroup.add(IsG.mesh(mats.glow)); group.add(islandGroup); }
  // moving bits: fireflies, vent smoke, lightning flashes (one instanced mesh each)
  const dummy = new THREE.Object3D();
  let flyMesh = null, smokeMesh = null, boltMesh = null;
  if (flies.length) {
    flyMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.004, 0), new THREE.MeshBasicMaterial({ color: biome.night ? L.accent : '#fff6a0' }), flies.length);
    flyMesh.frustumCulled = false; group.add(flyMesh);
  }
  const puffs = [];
  if (vents.length) {
    for (const v of vents) for (let k = 0; k < 4; k++) puffs.push({ v, t: k / 4 });
    smokeMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.012, 0), new THREE.MeshLambertMaterial({ color: '#a89a98', transparent: true, opacity: 0.45, depthWrite: false, flatShading: true }), puffs.length);
    smokeMesh.frustumCulled = false; group.add(smokeMesh);
  }
  if (bolts.length) {
    const bg = []; for (const b of bolts) { let x = b.x, y = b.y - 0.02, z = b.z; for (let k = 0; k < 4; k++) { const nx = x + (R() - .5) * 0.05, ny = y - 0.07, nz = z + (R() - .5) * 0.03; const seg = new THREE.CylinderGeometry(0.0025, 0.0025, Math.hypot(nx - x, ny - y, nz - z), 3).rotateX(Math.PI / 2); seg.lookAt(new V3(nx - x, ny - y, nz - z)); seg.translate((x + nx) / 2, (y + ny) / 2, (z + nz) / 2); bg.push(seg.toNonIndexed()); x = nx; y = ny; z = nz; } }
    const BB = new Bucket('glow'); for (const g of bg) BB.add(g, null, { color: '#fff8c0', grad: 0, jitter: 0, shade: false });
    boltMesh = BB.mesh(mats.glow); boltMesh.visible = false; group.add(boltMesh);
  }

  // ---------------- walking + spots
  const walk = (x, z) => {
    if (Math.abs(x) > BX - 0.05 || Math.abs(z) > BZ - 0.05) return false;
    if (inStream(x, z, 0.01)) return false;
    for (const w of wet) if (Math.hypot(x - w.x, z - w.z) < w.r + 0.01) return false;
    for (const b of blocks) if (Math.hypot(x - b.x, z - b.z) < b.r + 0.015) return false;
    return true;
  };
  const spots = [], SR = rng(seedOf(biome.id + ':spots'));
  for (let i = 0; i < 400 && spots.length < 30; i++) {
    const x = (SR() * 2 - 1) * (BX - 0.1), z = (SR() * 2 - 1) * (BZ - 0.1);
    if (!walk(x, z) || blocks.some(b => Math.hypot(x - b.x, z - b.z) < b.r + 0.05)) continue;
    if (grass.some(g => Math.hypot(x - g.x, z - g.z) < g.r)) continue;
    if (spots.some(s => Math.hypot(x - s.x, z - s.z) < 0.12)) continue;
    spots.push({ x, z });
  }

  let time = 0, flash = 0, nextFlash = 3;
  const rustleAmp = mats.U.uRustle.value;
  return {
    group, grass, spots, walk, heightAt,
    rustle(i, amount = 1) { if (i >= 0 && i < 16) rustleAmp[i] = Math.max(rustleAmp[i], amount); },
    update(dt) {
      time += dt; mats.U.uTime.value = time;
      for (let i = 0; i < 16; i++) if (rustleAmp[i] > 0) rustleAmp[i] = Math.max(0, rustleAmp[i] - dt * 1.6);
      if (cloudMesh) cloudMesh.position.x = Math.sin(time * 0.05) * 0.08;
      if (islandGroup) islandGroup.position.y = Math.sin(time * 0.6) * 0.006;
      if (flyMesh) {
        flies.forEach((f, i) => {
          const t = time * f.sp + f.ph;
          dummy.position.set(f.x + Math.sin(t * 0.7) * 0.06, f.y + Math.sin(t * 1.3) * 0.02, f.z + Math.cos(t * 0.53) * 0.05);
          const s = 0.6 + 0.6 * Math.max(0, Math.sin(t * 2.3)); dummy.scale.setScalar(s); dummy.updateMatrix(); flyMesh.setMatrixAt(i, dummy.matrix);
        });
        flyMesh.instanceMatrix.needsUpdate = true;
      }
      if (smokeMesh) {
        puffs.forEach((p, i) => {
          p.t = (p.t + dt * 0.35) % 1;
          dummy.position.set(p.v.x + Math.sin(p.t * 6 + i) * 0.01, p.v.y + p.t * 0.13, p.v.z); dummy.scale.setScalar(0.5 + p.t * 1.6); dummy.updateMatrix(); smokeMesh.setMatrixAt(i, dummy.matrix);
        });
        smokeMesh.instanceMatrix.needsUpdate = true;
      }
      if (boltMesh) { nextFlash -= dt; if (nextFlash <= 0) { flash = 0.16; nextFlash = 2.5 + Math.random() * 5; } flash -= dt; boltMesh.visible = flash > 0 && (flash > 0.1 || flash < 0.04); }
    },
  };
}
function gearGeo(r, t) {
  const parts = [new THREE.CylinderGeometry(r, r, t, 14).toNonIndexed()];
  const n = Math.max(8, Math.round(r * 300));
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; parts.push(new THREE.BoxGeometry(r * 0.28, t, r * 0.22).translate(r * 1.08, 0, 0).rotateY(a).toNonIndexed()); }
  parts.push(new THREE.CylinderGeometry(r * 0.3, r * 0.3, t * 1.6, 8).toNonIndexed());
  // merge by hand (positions/normals only)
  const pos = [], nor = [];
  for (const g of parts) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

// ------------------------------------------------------------------------------------------------ sky + fog for full VR
export function skyFor(biome) {
  biome = typeof biome === 'string' ? BY_BIOME[biome] : biome;
  const L = biome.look;
  const background = C(L.sky);
  const fog = biome.night ? new THREE.Fog(C(L.fog), 3, 11) : new THREE.Fog(C(L.fog), 5, 16);
  const light = biome.night
    ? { hemiSky: mix('#8a96c8', L.accent, 0.22), hemiGround: mix(L.ground2, '#30304a', 0.4), hemi: 1.8, sunColor: mix('#b0c0ff', L.accent, 0.2), sun: 0.9 }
    : { hemiSky: mix(L.sky, '#ffffff', 0.4), hemiGround: C(L.ground2), hemi: 1.25, sunColor: C('#fff2dc'), sun: 1.5 };
  return { background, fog, light };
}

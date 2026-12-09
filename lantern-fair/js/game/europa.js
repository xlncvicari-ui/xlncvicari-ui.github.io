// EUROPA (2026-12-08, the owner's brief): a zen beach resort on the frozen shore of Jupiter's ice moon.
// Everything is laid out open: pale raked sand, low wooden decks, paper and stone lanterns, bamboo, blossom trees whose
// flowers are ice crystals, steaming hot pools with floating lanterns, white cabanas, and past the beach a frozen ocean
// of clear blue ice with glowing cracks and pressure ridges. Jupiter fills about a quarter of the sky (49 degrees across),
// its bands drifting slowly; Io, Ganymede and Callisto hang nearby. A vermilion gate stands out on the ice under it.
// Style: Japanese zen calm (stone, wood, paper, raked sand) meets a quiet beach resort. Static parts merge (Kit), the
// steam is a few particles near you; Jupiter is one shader sphere.
import { THREE, V3, HEADLESS } from '../core/util.js';
import { paint } from '../core/kit.js';
import { FAIR_RADIUS } from './districts.js';
import { dreamMode } from './dream.js';

export const JUPITER_DIR = new V3(0.08, 0.36, -1).normalize();   // above the ice shore, beyond the welcome board
const J_DIST = 400, J_R = 182;

// Jupiter: latitude bands with soft turbulence, a great red oval, lit by the far sun with a soft terminator.
export function jupiter(root, sunDir, { moons = true } = {}) {
  if (HEADLESS) return null;
  const mat = new THREE.ShaderMaterial({
    fog: false, depthWrite: true,
    uniforms: { sun: { value: new V3(...sunDir).normalize() }, t: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vL; varying vec3 vW;
      void main(){ vL = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vW = (modelMatrix * vec4(position,1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }`,
    fragmentShader: `uniform vec3 sun; uniform float t; varying vec3 vN; varying vec3 vL; varying vec3 vW;
      float h(float n){ return fract(sin(n)*43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); float a=h(i.x+i.y*57.0), b=h(i.x+1.0+i.y*57.0), c=h(i.x+(i.y+1.0)*57.0), d=h(i.x+1.0+(i.y+1.0)*57.0); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
      void main(){
        float lat = vL.y, lon = atan(vL.z, vL.x) + t;
        float w = noise(vec2(lon*3.0, lat*22.0))*0.08 + noise(vec2(lon*9.0, lat*60.0))*0.03;
        float b = sin((lat + w) * 23.0) * 0.5 + 0.5, b2 = sin((lat + w*1.6) * 51.0) * 0.5 + 0.5;
        vec3 cream = vec3(0.95,0.88,0.76), tan = vec3(0.82,0.62,0.44), brown = vec3(0.58,0.38,0.26), rust = vec3(0.78,0.45,0.28), pole = vec3(0.55,0.58,0.62);
        vec3 c = mix(cream, tan, b);
        c = mix(c, brown, smoothstep(0.65, 1.0, b2) * 0.45 * smoothstep(0.75, 0.2, abs(lat)));
        c = mix(c, rust, smoothstep(0.08, 0.0, abs(lat + 0.18 + w*0.4)) * 0.5);
        c = mix(c, pole, smoothstep(0.6, 0.95, abs(lat)));
        // the great red oval
        vec2 s = vec2((lon - 0.9) * 2.2, (lat + 0.36) * 7.5); float o = length(s);
        c = mix(c, vec3(0.80,0.40,0.28), smoothstep(1.0, 0.55, o)); c = mix(c, vec3(0.95,0.82,0.70), smoothstep(1.15, 1.0, o) * smoothstep(0.95, 1.08, o) * 0.6);
        float l = dot(vN, sun);
        float lit = smoothstep(-0.25, 0.35, l) * 0.92 + 0.08;
        vec3 view = normalize(cameraPosition - vW); float rim = pow(1.0 - max(dot(vN, view), 0.0), 2.5);
        c = c * lit * (1.0 - rim * 0.35) + vec3(0.55,0.65,0.85) * rim * 0.25 * lit;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(J_R, 64, 40), mat);
  m.position.copy(JUPITER_DIR).multiplyScalar(J_DIST);
  m.rotation.z = 0.05;
  m.renderOrder = -9; m.frustumCulled = false;
  root.add(m);
  if (!moons) return m;
  // three of its moons, small and still
  const moon = (dir, r, color) => { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), new THREE.MeshLambertMaterial({ color, fog: false })); s.position.copy(new V3(...dir).normalize().multiplyScalar(420)); root.add(s); };
  moon([-0.55, 0.42, -0.72], 5.5, 0xf2d46a);   // Io
  moon([0.62, 0.58, -0.55], 8, 0xb8aa98);      // Ganymede
  moon([-0.3, 0.75, -0.4], 6.5, 0x7a7068);     // Callisto
  return m;
}

// Everything past the resort's edge, and the resort's own touches. k: a Kit on the fair's root (static, merged).
export function europaScenery(fair, k) {
  const g = fair.game, p = fair.pal, r = fair.r, night = fair.theme.isNight;
  const R = FAIR_RADIUS;
  // the frozen ocean: a huge disc of blue-white ice just under the beach, with lighter and darker patches
  const ice = new THREE.CircleGeometry(440, 96, 0, Math.PI * 2).rotateX(-Math.PI / 2);
  paint(ice, fair.theme.water, { ground: false });
  { const col = ice.attributes.color, pos = ice.attributes.position, a = new THREE.Color(fair.theme.water), b = new THREE.Color(night ? 0x2a5a7a : 0xe4f6fb);
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), n = 0.5 + 0.5 * Math.sin(x * 0.045 + Math.cos(z * 0.031) * 3) * Math.cos(z * 0.052 + x * 0.01); const c = a.clone().lerp(b, n * 0.7); col.setXYZ(i, c.r, c.g, c.b); } }
  ice.translate(0, -0.12, 0); if (dreamMode(g) !== 'full') k.parts.push(ice);   // the dreamy look puts a glowing sea here instead
  // the shoreline: a band of pale wet sand
  const shore = new THREE.RingGeometry(R + 1, R + 9, 96).rotateX(-Math.PI / 2); shore.translate(0, -0.06, 0);
  k.parts.push(paint(shore, night ? 0x8a8676 : 0xf1e8d2, { ground: false }));
  // pressure ridges: long low ice blocks out on the ocean
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, d = R + 25 + r() * 220, x = Math.sin(a) * d, z = Math.cos(a) * d;
    k.box(6 + r() * 14, 0.6 + r() * 1.6, 1.2 + r() * 1.6, [x, 0.1, z], r() < 0.5 ? 0xd8f2fa : 0xa8dcec, { rot: [0.1 * (r() - 0.5), r() * Math.PI, 0.25 * (r() - 0.5)], ground: false });
  }
  // ice spires and far cliffs on the horizon
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * Math.PI * 2 + r() * 0.2, d = 260 + r() * 120, s = 8 + r() * 22;
    k.cone(s * 0.7, s * 2.4, [Math.sin(a) * d, s * 0.9, Math.cos(a) * d], r() < 0.5 ? 0xcfeef8 : 0x9ccfe2, { seg: 5, rot: [0, r() * 3, 0.15 * (r() - 0.5)], ground: false });
  }
  // the vermilion gate standing on the ice under Jupiter
  { const gz = -95, gx = 6, H = 11, red = 0xd4452e, blk = 0x2a2422;
    for (const s of [-1, 1]) { k.cyl(0.42, 0.5, H, [gx + s * 4.2, H / 2, gz], red, { seg: 12 }); k.cyl(0.7, 0.7, 0.6, [gx + s * 4.2, 0.3, gz], blk, { seg: 12 }); }
    k.box(11.6, 0.8, 1.0, [gx, H + 0.2, gz], blk); k.box(10.8, 0.5, 0.8, [gx, H - 0.5, gz], red); k.box(9.6, 0.5, 0.6, [gx, H - 2.2, gz], red);
    k.box(0.5, 1.4, 0.5, [gx, H - 1.35, gz], red); }
  // glowing cracks in the ice (a faint blue line web), drawn as one line mesh
  if (!HEADLESS) {
    const pts = [];
    for (let c = 0; c < 70; c++) {
      let a = r() * Math.PI * 2, d = R + 12 + r() * 160, x = Math.sin(a) * d, z = Math.cos(a) * d, dir = r() * Math.PI * 2;
      for (let s = 0; s < 9; s++) { const nx = x + Math.sin(dir) * (3 + r() * 6), nz = z + Math.cos(dir) * (3 + r() * 6); pts.push(new V3(x, -0.05, z), new V3(nx, -0.05, nz)); x = nx; z = nz; dir += (r() - 0.5) * 1.2; }
    }
    fair.iceCracks = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: night ? 0x7fe0ff : 0x5ab6d6, transparent: true, opacity: night ? 0.9 : 0.55 }));
    fair.root.add(fair.iceCracks);
  }
  // the resort round the edge of the beach: bamboo groves, crystal blossom trees, stone lanterns, cabanas, hot pools
  const bamboo = (x, z) => { for (let i = 0; i < 9; i++) { const bx = x + (r() - 0.5) * 2.2, bz = z + (r() - 0.5) * 2.2, h = 4 + r() * 3; k.cyl(0.05, 0.06, h, [bx, h / 2, bz], 0x7fae5a, { seg: 6 }); for (let j = 1; j < 5; j++) k.cyl(0.065, 0.065, 0.05, [bx, j * h / 5, bz], 0x5f8a40, { seg: 6 }); k.sphere(0.5, [bx, h, bz], 0x8fc46a, { seg: 6, scale: [1, 0.5, 1] }); } };
  const crystalTree = (x, z, s = 1) => {
    k.cyl(0.12 * s, 0.2 * s, 2.2 * s, [x, 1.1 * s, z], 0xb99a7a, { seg: 7, rot: [0, 0, 0.1] });
    const cols = r() < 0.5 ? [0xd6f4ff, 0xa8e2f4, 0xffffff] : [0xffd6e6, 0xf4b0c4, 0xffffff];
    for (let i = 0; i < 7; i++) { const a = i * 1.7; const geo = new THREE.IcosahedronGeometry(0.55 * s, 0); geo.translate(x + Math.sin(a) * 0.7 * s, 2.5 * s + (i % 3) * 0.35 * s, z + Math.cos(a) * 0.7 * s); k.parts.push(paint(geo, cols[i % 3], { ground: false })); }
  };
  const stoneLantern = (x, z) => {
    k.cyl(0.32, 0.38, 0.18, [x, 0.09, z], p.stone); k.cyl(0.09, 0.11, 0.7, [x, 0.53, z], p.stone, { seg: 8 });
    k.box(0.42, 0.06, 0.42, [x, 0.9, z], p.stone); k.box(0.3, 0.28, 0.3, [x, 1.07, z], 0xffd9a0, { glow: true });
    k.cone(0.36, 0.26, [x, 1.34, z], p.stone, { seg: 4, rot: [0, Math.PI / 4, 0] }); k.sphere(0.06, [x, 1.5, z], p.stone, { seg: 6 });
  };
  const cabana = (x, z, yaw) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    for (const [lx, lz] of [[-1.2, -1], [1.2, -1], [-1.2, 1], [1.2, 1]]) { const [px, pz] = at(lx, lz); k.cyl(0.05, 0.05, 2.5, [px, 1.25, pz], p.wood, { seg: 6 }); }
    k.box(2.7, 0.08, 2.3, [x, 2.55, z], p.cloth2, { rot: [0, yaw, 0] });
    const [bx, bz] = at(0, 0); k.box(2.0, 0.3, 1.6, [bx, 0.18, bz], p.wood, { rot: [0, yaw, 0] }); k.box(1.9, 0.14, 1.5, [bx, 0.4, bz], 0xfbfaf6, { rot: [0, yaw, 0] });
    for (const lx of [-0.5, 0.5]) { const [cx, cz] = at(lx, -0.5); k.box(0.5, 0.18, 0.3, [cx, 0.55, cz], p.cloth1, { rot: [0, yaw, 0] }); }
    fair.seats.push({ pos: new V3(bx, 0, bz), yaw: yaw + Math.PI, h: 0.47, kind: 'lounger' });
  };
  const pool = (x, z, rad) => {
    k.cyl(rad + 0.35, rad + 0.45, 0.32, [x, 0.16, z], p.stone, { seg: 24, collide: true });
    k.cyl(rad, rad, 0.06, [x, 0.3, z], night ? 0x3aa6b8 : 0x6cd2dc, { seg: 24, glow: night });
    for (let i = 0; i < 4; i++) { const a = i * 1.6 + r(); k.cyl(0.07, 0.07, 0.1, [x + Math.sin(a) * rad * 0.55, 0.37, z + Math.cos(a) * rad * 0.55], 0xffd49a, { glow: true, seg: 8 }); }
    (fair.steam ||= []).push({ pos: new V3(x, 0.35, z), r: rad });
  };
  const zen = (x, z, rad) => {   // raked sand rings round a few rocks
    for (let i = 1; i <= 5; i++) { const t = new THREE.TorusGeometry(rad * i / 5, 0.025, 4, 48).rotateX(Math.PI / 2); t.translate(x, 0.015, z); k.parts.push(paint(t, night ? 0x9a9284 : 0xd8ccb0, { ground: false })); }
    k.sphere(rad * 0.22, [x, 0.02, z], p.stone, { seg: 7, scale: [1.3, 0.75, 1] }); k.sphere(rad * 0.12, [x + rad * 0.3, 0.02, z + rad * 0.1], p.stone, { seg: 6, scale: [1, 0.8, 1.2] });
  };
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.13; bamboo(Math.sin(a) * (R - 4), Math.cos(a) * (R - 4)); }
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2 + 0.35 + r() * 0.1, d = R - 7 + r() * 3; crystalTree(Math.sin(a) * d, Math.cos(a) * d, 0.9 + r() * 0.5); }
  for (const a of [0.15, 0.85, 1.15, 1.85].map(v => v * Math.PI)) for (const d of [14, 31]) crystalTree(Math.sin(a) * d, Math.cos(a) * d, 0.8);
  // stone lanterns along the four paths out of the plaza and round it
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; stoneLantern(Math.sin(a) * 8.6, Math.cos(a) * 8.6); }
  // cabanas and pools along the beach toward the ice, a raked garden by each
  [[-0.38, 44], [0.38, 44], [0.72, 46], [-0.72, 46]].forEach(([a, d], i) => { const x = Math.sin(Math.PI + a) * d, z = Math.cos(Math.PI + a) * d; cabana(x, z, Math.PI + a); if (i < 2) pool(x * 0.82 + (i ? 6 : -6), z * 0.82, 2.2); });
  pool(13, 30, 2.6); pool(-14, 31, 2.4);
  zen(-31, -12, 4.5); zen(30, -14, 4); zen(0, 33, 5);
  // a short wooden deck out of the plaza toward the Ice Shore gate, with paper lanterns (it stops before the booths)
  for (let z = -8; z > -13; z -= 2.4) { k.box(3.2, 0.12, 2.3, [0, 0.06, z], p.deck, { ground: false }); }
  for (let z = -10; z > -13; z -= 6) for (const s of [-1, 1]) { k.cyl(0.05, 0.05, 1.5, [s * 1.9, 0.75, z], p.wood, { seg: 6 }); k.cyl(0.14, 0.14, 0.32, [s * 1.9, 1.65, z], 0xfff0d0, { glow: true, seg: 10 }); }
  void g;
}

// A little steam over the hot pools while you're near (a few soft particles a second).
export function europaTick(fair, dt, head) {
  if (!fair.steam || !fair.game.fx?.add) return;
  fair._steamT = (fair._steamT || 0) - dt;
  if (fair._steamT > 0) return;
  fair._steamT = 0.12;
  for (const s of fair.steam) {
    if (s.pos.distanceTo(head) > 26) continue;
    const a = Math.random() * Math.PI * 2, d = Math.random() * s.r * 0.8;
    fair.game.fx.add({ pos: s.pos.clone().add(new V3(Math.sin(a) * d, 0, Math.cos(a) * d)), vel: new V3((Math.random() - 0.5) * 0.08, 0.25 + Math.random() * 0.2, (Math.random() - 0.5) * 0.08), life: 3.2, size: 0.22 + Math.random() * 0.2, color: '#ffffff', shape: 'dot', alpha: 0.22, drag: 0.2, wobble: 0.25, fade: 0.6 });
  }
}

// Paper lanterns drifting slowly up over the ice (one instanced mesh), and a water plume that erupts far out on the
// ocean every so often (Europa really does vent water vapour through its ice). Both are slow and far away.
export function europaLife(fair) {
  if (HEADLESS) return;
  const g = fair.game, r = fair.r, N = 36;
  const geo = new THREE.CylinderGeometry(0.22, 0.26, 0.5, 8);
  const lan = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffc879, fog: false }), N);
  lan.frustumCulled = false; fair.root.add(lan);
  const L = Array.from({ length: N }, () => ({ a: r() * Math.PI * 2, d: FAIR_RADIUS + 6 + r() * 70, y: r() * 60, sp: 0.25 + r() * 0.3, ph: r() * 6 }));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new V3(1, 1, 1), p = new V3();
  // the plume: a tall soft white column that rises, hangs and fades
  const plumeMat = new THREE.MeshBasicMaterial({ color: 0xeaf8ff, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const plume = new THREE.Mesh(new THREE.ConeGeometry(6, 60, 16, 1, true).rotateX(Math.PI).translate(0, 30, 0), plumeMat);
  plume.visible = false; fair.root.add(plume);
  let pt = 8, on = 0;
  fair.anim.push(dt => {
    for (let i = 0; i < N; i++) {
      const l = L[i]; l.y += dt * l.sp; if (l.y > 70) l.y = 0;
      p.set(Math.sin(l.a) * l.d + Math.sin(g.time * 0.2 + l.ph) * 1.5, l.y + 1, Math.cos(l.a) * l.d);
      const k = Math.min(1, l.y / 4) * Math.min(1, (70 - l.y) / 10);
      s.setScalar(Math.max(0.001, k)); m.compose(p, q, s); lan.setMatrixAt(i, m);
    }
    lan.instanceMatrix.needsUpdate = true;
    pt -= dt;
    if (pt <= 0 && !on) { on = 0.001; const a = Math.PI + (r() - 0.5) * 1.6, d = 140 + r() * 90; plume.position.set(Math.sin(a) * d, 0, Math.cos(a) * d); plume.visible = true; }
    if (on) {
      on += dt; const t = on;
      plume.scale.set(0.4 + t * 0.06, Math.min(1, t / 3), 0.4 + t * 0.06);
      plumeMat.opacity = Math.min(0.45, t / 3 * 0.45) * Math.max(0, 1 - Math.max(0, t - 6) / 6);
      if (t > 12) { on = 0; plume.visible = false; pt = 35 + r() * 30; }
    }
  });
}

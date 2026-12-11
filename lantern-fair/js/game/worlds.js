// Two more worlds (2026-12-09, the owner: "at least 2 more planets we can visit right now", each in its own style from
// history, each with lots of games):
//  MARS   a 1920s-30s Art Deco resort in a red canyon: stepped towers with gold sunbursts and chevrons, glass domes with
//         gardens inside, chrome rockets on plinths, dunes, layered mesas all round, Phobos and Deimos overhead, and Earth
//         a bright blue star. Mars gravity shows up in the Low-G Hoops and Crater Roll booths.
//  TITAN  a Renaissance Venetian carnival on Titan's dark lakes: a stone quay with a balustrade, striped mooring poles,
//         gondolas, palazzi standing in the water with rows of arched windows that glow at night, a campanile and a
//         domed basilica, under a golden haze with ringed Saturn hanging huge in the sky.
// Everything static merges into one mesh (Kit); the sky bodies are a few meshes.
import { THREE, V3, HEADLESS } from '../core/util.js';
import { paint } from '../core/kit.js';
import { FAIR_RADIUS } from './districts.js';
import { kartKeepOut } from './kartroads.js';

export const SATURN_DIR = new V3(0.55, 0.42, -0.72).normalize();

// ---------------------------------------------------------------- skies
export function marsSky(root) {
  if (HEADLESS) return;
  const lumpy = (r, color) => { const g = new THREE.IcosahedronGeometry(r, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = new V3().fromBufferAttribute(p, i); v.multiplyScalar(1 + Math.sin(v.x * 3.1) * 0.08 + Math.cos(v.y * 2.3 + v.z) * 0.07); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, fog: false })); };
  const phobos = lumpy(9, 0x8a7a6e); phobos.position.copy(new V3(-0.4, 0.55, -0.7).normalize().multiplyScalar(400)); phobos.scale.set(1.3, 1, 1); root.add(phobos);
  const deimos = lumpy(4.5, 0x9a8a7a); deimos.position.copy(new V3(0.65, 0.7, 0.3).normalize().multiplyScalar(410)); root.add(deimos);
  const earth = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 8), new THREE.MeshBasicMaterial({ color: 0x8fc8ff, fog: false })); earth.position.copy(new V3(-0.7, 0.25, 0.65).normalize().multiplyScalar(420)); root.add(earth);
}
export function saturnSky(root, sunDir) {
  if (HEADLESS) return null;
  const g = new THREE.Group(); g.position.copy(SATURN_DIR).multiplyScalar(380); g.rotation.set(0.42, 0.3, 0.32); root.add(g);
  const mat = new THREE.ShaderMaterial({
    fog: false, uniforms: { sun: { value: new V3(...sunDir).normalize() } },
    vertexShader: 'varying vec3 vN; varying vec3 vL; void main(){ vL = normalize(position); vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 sun; varying vec3 vN; varying vec3 vL;
      void main(){ float b = sin(vL.y * 26.0 + sin(vL.y * 7.0) * 1.5) * 0.5 + 0.5;
        vec3 c = mix(vec3(0.93, 0.82, 0.6), vec3(0.8, 0.62, 0.4), b * 0.7); c = mix(c, vec3(0.7, 0.66, 0.6), smoothstep(0.75, 0.95, abs(vL.y)));
        float l = smoothstep(-0.3, 0.4, dot(vN, sun)) * 0.85 + 0.15;
        c = mix(c * l, vec3(0.95, 0.72, 0.45), 0.28);    // Titan's haze softens it
        gl_FragColor = vec4(c, 1.0); }`,
  });
  g.add(new THREE.Mesh(new THREE.SphereGeometry(70, 48, 32), mat));
  // the rings: a flat disc with bands painted by radius
  const ring = new THREE.RingGeometry(88, 160, 128, 1).rotateX(-Math.PI / 2);
  const rm = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false,
    vertexShader: 'varying float r; void main(){ r = length(position.xz); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying float r; void main(){ float t = (r - 88.0) / 72.0;
      float a = 0.55 + 0.35 * sin(t * 60.0) * sin(t * 13.0);
      a *= smoothstep(0.0, 0.05, t) * smoothstep(1.0, 0.9, t); a *= 1.0 - 0.85 * smoothstep(0.58, 0.6, t) * smoothstep(0.64, 0.62, t);
      vec3 c = mix(vec3(0.95, 0.85, 0.65), vec3(0.85, 0.7, 0.5), t);
      gl_FragColor = vec4(mix(c, vec3(0.95, 0.72, 0.45), 0.3), a * 0.85); }`,
  });
  g.add(new THREE.Mesh(ring, rm));
  return g;
}

// ---------------------------------------------------------------- Mars
export function marsScenery(fair, k) {
  const p = fair.pal, r = fair.r, night = fair.theme.isNight, R = FAIR_RADIUS;
  // the go-kart roads (karts.js, kartroads.js) run round the outskirts: mesas, dunes and rocks keep out of their way,
  // and life.js asks fair.keepOut before placing a prop (same random draws as before, so the canyon looks the same)
  const kept = (x, z, rad) => { try { return kartKeepOut(x, z, rad); } catch { return false; } };
  fair.keepOut = kept;
  const out = (a, d, rad) => { while (kept(Math.sin(a) * d, Math.cos(a) * d, rad) && d < 240) d += 3; return d; };
  // the canyon: rings of layered mesas, nearer ones lower
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * Math.PI * 2 + r() * 0.12, d0 = 78 + r() * 60, h = 14 + r() * 34, w = 14 + r() * 22, d = out(a, d0, w * 1.06 + 2);
    const x = Math.sin(a) * d, z = Math.cos(a) * d, bands = [0xb85a3a, 0xc8724a, 0xa84a30, 0xd8865a];
    for (let b = 0; b < 4; b++) k.cyl(w * (1 - b * 0.08), w * (1.05 - b * 0.08), h / 4, [x, h / 8 + b * h / 4, z], bands[(b + i) % 4], { seg: 7, ground: false });
  }
  // dunes just past the edge, and scattered rocks
  for (let i = 0; i < 40; i++) { const a = r() * Math.PI * 2, d0 = R + 2 + r() * 18, s = 4 + r() * 6, c = r() < 0.5 ? 0xd8865a : 0xe0985e, d = out(a, d0, s * 1.7); k.sphere(s, [Math.sin(a) * d, -1.5, Math.cos(a) * d], c, { seg: 10, scale: [1.8, 0.45, 1], ground: false }); }
  for (let i = 0; i < 60; i++) { const a = r() * Math.PI * 2, d = 10 + r() * (R - 12); if (Math.abs(Math.sin(a)) < 0.1) continue; const s = 0.15 + r() * 0.35; if (kept(Math.sin(a) * d, Math.cos(a) * d, s)) continue; k.sphere(s, [Math.sin(a) * d, 0.05, Math.cos(a) * d], 0x9a4a30, { seg: 6, scale: [1.2, 0.6, 1] }); }
  // Art Deco towers: stepped shafts, a gold sunburst fan, chevrons, a glowing crown
  const tower = (x, z, h, s = 1) => {
    for (let i = 0; i < 4; i++) k.box((1.6 - i * 0.3) * s, h / 4, (1.6 - i * 0.3) * s, [x, h / 8 + i * h / 4, z], i % 2 ? p.cream : p.wall);
    for (let i = 0; i < 5; i++) k.box(0.08 * s, h * 0.9, 0.05, [x - 0.4 * s + i * 0.2 * s, h * 0.45, z + 0.81 * s], p.gold);
    for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + i / 6 * Math.PI; k.box(0.06 * s, 1.1 * s, 0.05, [x + Math.cos(a) * 0.55 * s, h + 0.2 + Math.sin(a + Math.PI) * -0.45 * s, z], p.gold, { rot: [0, 0, a + Math.PI / 2] }); }
    k.cone(0.45 * s, 1.2 * s, [x, h + 0.8 * s, z], p.teal, { seg: 4 }); k.sphere(0.22 * s, [x, h + 1.5 * s, z], p.bulb, { glow: true, seg: 8 });
  };
  [[0.12, 40, 14], [0.62, 44, 11], [1.12, 41, 13], [1.6, 43, 18], [1.88, 39, 10]].forEach(([a, d, h]) => tower(Math.sin(a * Math.PI) * d, Math.cos(a * Math.PI) * d, h, 1.4));
  fair.luckyAt = new V3(Math.sin(1.6 * Math.PI) * 43, 18 + 1.5 * 1.4 + 0.35, Math.cos(1.6 * Math.PI) * 43);
  // glass domes with gardens: teal glass with gold ribs, little trees inside
  const dome = (x, z, R2) => {
    const g = new THREE.SphereGeometry(R2, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2); g.translate(x, 0, z); k.parts.push(paint(g, night ? 0x4a8a90 : 0xa8dcd8, { ground: false }));
    for (let i = 0; i < 8; i++) { const t = new THREE.TorusGeometry(R2 + 0.02, 0.05, 4, 24, Math.PI); t.rotateY(i / 8 * Math.PI); t.translate(x, 0, z); k.parts.push(paint(t, p.gold, { ground: false })); }
    k.cyl(R2 + 0.15, R2 + 0.2, 0.3, [x, 0.15, z], p.metal, { seg: 20 });
  };
  dome(-30, 28, 5); dome(32, 30, 4); dome(-36, -24, 4.5);
  // chrome rockets on plinths
  const rocket = (x, z, s) => { k.box(1.6 * s, 0.6 * s, 1.6 * s, [x, 0.3 * s, z], p.dark); k.cyl(0.45 * s, 0.5 * s, 2.6 * s, [x, 1.9 * s, z], 0xd8dcdf, { seg: 14 }); k.cone(0.46 * s, 1.1 * s, [x, 3.75 * s, z], p.red, { seg: 14 }); for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; k.box(0.06 * s, 0.9 * s, 0.6 * s, [x + Math.sin(a) * 0.55 * s, 0.95 * s, z + Math.cos(a) * 0.55 * s], p.red, { rot: [0, a, 0] }); } };
  rocket(-18, 34, 1.2); rocket(20, -34, 1); rocket(44, 10, 1.4);
}

// ---------------------------------------------------------------- Titan
export function titanScenery(fair, k) {
  const p = fair.pal, r = fair.r, night = fair.theme.isNight, R = FAIR_RADIUS, g = fair.game;
  // the lake: a dark glassy disc round the island
  if (!HEADLESS) {
    const lake = new THREE.Mesh(new THREE.CircleGeometry(440, 64).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: fair.theme.water, shininess: 90, specular: 0x8a6a4a }));
    lake.position.y = -0.6; fair.root.add(lake); fair.sea = lake;
  }
  // the quay: a stone edge, a balustrade, striped mooring poles and gondolas
  const quay = new THREE.RingGeometry(R - 2, R + 3, 96).rotateX(-Math.PI / 2); quay.translate(0, 0.01, 0); k.parts.push(paint(quay, p.stone, { ground: false }));
  for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 2; k.cyl(0.07, 0.09, 0.7, [Math.sin(a) * (R + 2.6), 0.35, Math.cos(a) * (R + 2.6)], p.cream, { seg: 6 }); }
  for (let i = 0; i < 24; i++) { const a0 = i / 24 * Math.PI * 2, a1 = (i + 1) / 24 * Math.PI * 2, rr = R + 2.6; const m = new V3(Math.sin((a0 + a1) / 2) * rr, 0.75, Math.cos((a0 + a1) / 2) * rr); k.box(2 * Math.PI * rr / 24, 0.1, 0.22, [m.x, m.y, m.z], p.cream, { rot: [0, (a0 + a1) / 2 + Math.PI / 2, 0] }); }
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2 + 0.1, rr = R + 6;
    for (let s = 0; s < 5; s++) k.cyl(0.12, 0.12, 0.7, [Math.sin(a) * rr, -0.2 + s * 0.7, Math.cos(a) * rr], s % 2 ? p.cloth1 : p.white, { seg: 8 });
    k.sphere(0.16, [Math.sin(a) * rr, 3.3, Math.cos(a) * rr], p.gold, { seg: 8 });
    if (i % 2 === 0) {   // a gondola moored beside it
      const ga = a + 0.04, gx = Math.sin(ga) * (rr + 1.6), gz = Math.cos(ga) * (rr + 1.6), yaw = ga + Math.PI / 2;
      k.box(5.5, 0.45, 1.1, [gx, -0.4, gz], 0x1a1416, { rot: [0, yaw, 0] });
      k.box(0.2, 1.1, 0.12, [gx + Math.sin(yaw + Math.PI / 2) * 2.8, 0.1, gz + Math.cos(yaw + Math.PI / 2) * 2.8], 0xc8c8c8, { rot: [0, yaw, 0.3] });
      k.box(1.2, 0.35, 0.9, [gx, -0.05, gz], p.cloth1, { rot: [0, yaw, 0] });
    }
  }
  // palazzi standing in the water all round: ochre, rose and terracotta, rows of arched windows that glow at night
  const facade = [0xd8a868, 0xc87a6a, 0xd89a7a, 0xe8c898, 0xb86a50, 0xe0b080];
  for (let i = 0; i < 30; i++) {
    const a = i / 30 * Math.PI * 2 + r() * 0.04, d = R + 16 + (i % 3) * 7, w = 10 + r() * 6, h = 9 + r() * 8;
    const x = Math.sin(a) * d, z = Math.cos(a) * d, yaw = a + Math.PI;
    k.box(w, h, 7, [x, h / 2 - 0.6, z], facade[i % facade.length], { rot: [0, yaw, 0], ground: false });
    k.box(w + 0.4, 0.4, 7.4, [x, h - 0.4, z], p.cream, { rot: [0, yaw, 0], ground: false });
    const fx = new V3(Math.cos(yaw), 0, -Math.sin(yaw)), fz = new V3(Math.sin(yaw), 0, Math.cos(yaw));
    for (let row = 0; row < 3; row++) for (let c = 0; c < Math.floor(w / 1.8); c++) {
      const off = -w / 2 + 0.9 + c * 1.8, wy = 1.6 + row * (h - 2.5) / 3;
      const q = new V3(x, wy, z).addScaledVector(fx, off).addScaledVector(fz, 3.52);
      const lit = night && ((i * 7 + row * 3 + c) % 3 !== 0);
      k.box(0.7, 1.2, 0.05, [q.x, q.y, q.z], lit ? 0xffc870 : 0x3a2a2a, { rot: [0, yaw, 0], glow: lit });
      k.cyl(0.35, 0.35, 0.05, [q.x, q.y + 0.6, q.z], lit ? 0xffc870 : 0x3a2a2a, { rot: [Math.PI / 2, yaw, 0], seg: 10, glow: lit });
    }
  }
  // the campanile and the basilica dome, across the water behind the welcome board
  const cx = -14, cz = -78;
  k.box(6, 34, 6, [cx, 17, cz], 0xa8503a); k.box(6.6, 5, 6.6, [cx, 36.5, cz], p.cream);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; k.box(1.2, 3, 0.2, [cx + Math.sin(a) * 3.31, 36.5, cz + Math.cos(a) * 3.31], night ? 0xffc870 : 0x3a2a2a, { rot: [0, a, 0], glow: night }); }
  k.cone(4.6, 8, [cx, 43, cz], 0x5a8a6a, { seg: 4, rot: [0, Math.PI / 4, 0] }); k.sphere(0.6, [cx, 47.4, cz], p.gold, { seg: 8 });
  fair.luckyAt = new V3(cx, 48.25, cz);
  const bx = 22, bz = -88;
  k.box(26, 14, 18, [bx, 7, bz], 0xe8d8b8); const dm = new THREE.SphereGeometry(9, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); dm.translate(bx, 14, bz); k.parts.push(paint(dm, 0x8aa090, { ground: false }));
  k.cyl(1.2, 1.4, 3, [bx, 24.5, bz], p.cream, { seg: 10 }); k.sphere(0.7, [bx, 26.6, bz], p.gold, { seg: 8 });
  for (let i = 0; i < 5; i++) k.box(2.6, 4.5, 0.3, [bx - 10 + i * 5, 3.5, bz + 9.05], night ? 0xffc870 : 0x6a3a2a, { glow: night });
  void g;
}

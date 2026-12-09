// The DREAMY look (2026-12-08, from the owner's reference video: a glowing nebula sky full of stars over a luminous,
// glittering sea, everything soft with glow). It switches on at night in every fair and always on Europa (whose sky is
// space). Daytime keeps the classic painted style. The board's Fair tab has Look: Dreamy / Classic; Classic is the old
// graphics exactly (the owner may ask to "revert back to old graphics": that's this switch).
// Built for the headset's budget:
//  - the nebula sky is painted ONCE when the fair loads (a slow noise shader rendered into a cube map), then drawn with a
//    one-lookup shader, so the expensive clouds cost nothing per frame; real stars twinkle on top as one points mesh
//  - the luminous sea is one shader disc: two cheap noises for the colour, rolling waves in the vertices, glitter that
//    sparkles near you and fades with distance
//  - soft halos round every lantern and bulb (fake bloom: one additive points mesh, no extra render pass)
//  - a little stardust drifting round you (one points mesh)
import { THREE, V3, HEADLESS } from '../core/util.js';

// 2026-12-09, the owner: the space look and the glowing sea belong to Europa only; Earth (and the other worlds) keep
// their own natural nights. So: 'full' on Europa, 'warm' (just the soft halos round lanterns, for a cosy night) on other
// worlds at night, nothing by day. Look: Classic turns all of it off.
export const dreamMode = game => {
  if ((game.profiles?.global?.look ?? 'dream') === 'classic') return null;
  if (game.theme.realm === 'europa') return 'full';
  return game.theme.isNight ? 'warm' : null;
};
export const dreamOn = game => !!dreamMode(game);

const NOISE = `
  float h3(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
  float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a*n3(p); p *= 2.03; a *= 0.5; } return s; }`;

// palettes: [nebula A, nebula B, nebula C] and the sea [deep, mid, bright]
const PAL = {
  boardwalk: { neb: [0x8c26c0, 0xff7040, 0x3a48ff], sea: [0x1a0838, 0xc0309a, 0x40a0ff], strength: 1.0 },
  gothic: { neb: [0x6a20a8, 0xff5a6a, 0x2a3aa0], sea: [0x14082a, 0x8a2a8a, 0x5a6aff], strength: 0.85 },
  clouds: { neb: [0xb04ad0, 0xffa060, 0x5a7aff], sea: [0x2a1a5a, 0xd060b0, 0x80c0ff], strength: 0.9 },
  europa: { neb: [0x8a2ac8, 0xff7a5a, 0x3a5aff], sea: [0x1a0a40, 0xd040b8, 0x48c8ff], strength: 0.85 },
};

export class Dream {
  constructor(game) {
    this.game = game; this.mode = HEADLESS ? null : dreamMode(game); this.on = !!this.mode;
    if (!this.on) return;
    const th = game.theme, P = PAL[th.id] || PAL.boardwalk;
    this.pal = P;
    if (this.mode === 'full') { this._sky(th, P); this._sea(th, P); this._dust(); }
    this.halos();
  }

  // ---------------------------------------------------------------- sky: bake a nebula into a cube map, draw it cheaply
  _sky(th, P) {
    const g = this.game, f = g.fair, s = th.sky;
    if (!f.sky) return;
    const bake = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(s.top) }, mid: { value: new THREE.Color(s.mid) }, bot: { value: new THREE.Color(s.bottom) },
        a: { value: new THREE.Color(P.neb[0]) }, b: { value: new THREE.Color(P.neb[1]) }, c: { value: new THREE.Color(P.neb[2]) }, k: { value: P.strength } },
      vertexShader: 'varying vec3 vd; void main(){ vd = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top, mid, bot, a, b, c; uniform float k; varying vec3 vd; ${NOISE}
        void main(){ vec3 d = normalize(vd); float h = d.y;
          vec3 col = h > 0.0 ? mix(mid, top, pow(clamp(h*1.6, 0.0, 1.0), 0.7)) : mix(mid, bot, clamp(-h*4.0, 0.0, 1.0));
          col *= 0.55;
          vec3 q = d*2.1;
          float w = fbm(q*1.6 + 4.0);
          float n = fbm(q + w*0.9);
          float cloud = smoothstep(0.42, 0.82, n) * smoothstep(-0.08, 0.2, h);
          vec3 neb = mix(a, b, smoothstep(0.5, 0.78, fbm(q*1.25 + 3.0)));
          neb = mix(neb, c, smoothstep(0.55, 0.85, fbm(q*0.9 + 7.0)) * 0.7);
          col += neb * cloud * 1.15 * k;
          col += neb * pow(cloud, 3.0) * 0.6 * k;                       // hot cores
          col += a * 0.18 * k * smoothstep(0.3, 0.0, abs(h - 0.05));     // a soft glow along the horizon
          // dust lanes darken some of it, the way real nebulae look
          col *= 1.0 - 0.45 * smoothstep(0.55, 0.75, fbm(q*2.4 + 11.0)) * cloud;
          // faint far stars painted in
          vec3 sp = d*220.0; float r = h3(floor(sp));
          if (r > 0.992) col += vec3(1.0, 0.95, 1.0) * smoothstep(0.42, 0.0, length(fract(sp) - 0.5)) * (r - 0.992) * 120.0;
          gl_FragColor = vec4(col, 1.0); }`,
    });
    const tmp = new THREE.Scene(), ball = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), bake); tmp.add(ball);
    const rt = new THREE.WebGLCubeRenderTarget(1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    const cam = new THREE.CubeCamera(0.1, 100, rt);
    const r = g.renderer, xr = r.xr.enabled, tm = r.toneMapping;
    r.xr.enabled = false; r.toneMapping = THREE.NoToneMapping;
    cam.update(r, tmp);
    r.xr.enabled = xr; r.toneMapping = tm;
    ball.geometry.dispose(); bake.dispose();
    const sd = new V3(...s.sunDir).normalize();
    f.sky.material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { env: { value: rt.texture }, sun: { value: new THREE.Color(s.sun) }, dir: { value: sd }, moon: { value: s.moon ? 1 : 0 } },
      vertexShader: 'varying vec3 vd; void main(){ vd = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform samplerCube env; uniform vec3 sun, dir; uniform float moon; varying vec3 vd;
        void main(){ vec3 d = normalize(vd); vec3 c = textureCube(env, d).rgb; float s = max(dot(d, dir), 0.0);
          c += sun * (moon > 0.5 ? (smoothstep(0.9993, 0.9996, s)*0.9 + pow(s, 40.0)*0.12) : (pow(s, 600.0)*1.0 + pow(s, 14.0)*0.12));
          gl_FragColor = vec4(c, 1.0); }`,
    });
    this.skyRT = rt;
    // brighter, twinkling stars over the top
    const n = 1500, pos = new Float32Array(n * 3), tw = new Float32Array(n);
    for (let i = 0; i < n; i++) { const v = new V3(Math.random() - 0.5, Math.random() * 0.95 + 0.02, Math.random() - 0.5).normalize().multiplyScalar(430); pos.set([v.x, v.y, v.z], i * 3); tw[i] = Math.random() * 6.3; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('tw', new THREE.BufferAttribute(tw, 1));
    this.stars = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
      vertexShader: `attribute float tw; uniform float t; varying float a;
        void main(){ a = 0.55 + 0.45 * sin(t * (1.2 + fract(tw) * 2.0) + tw * 7.0); vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = 2.0 + 2.5 * fract(tw * 3.7); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.94, 1.0) * a * smoothstep(0.5, 0.0, d), 1.0); }',
    }));
    this.stars.frustumCulled = false; f.root.add(this.stars);
    // the scene's light leans toward the nebula colours: violet from above, a warm magenta bounce from the ground
    g.scene.fog?.color?.lerp(new THREE.Color(P.neb[2]).multiplyScalar(0.35), 0.35);
    if (f.hemi) { f.hemi.color.lerp(new THREE.Color(P.neb[0]).lerp(new THREE.Color(0xffffff), 0.45), 0.6); f.hemi.groundColor.lerp(new THREE.Color(P.sea[1]), 0.55); f.hemi.intensity *= 1.15; }
    if (f.sunLight) f.sunLight.color.lerp(new THREE.Color(P.neb[1]), 0.35);
  }

  // ---------------------------------------------------------------- the luminous sea
  _sea(th, P) {
    const g = this.game, f = g.fair, y = th.id === 'europa' ? -0.1 : -0.4;
    if (f.sea) f.sea.visible = false;
    if (f.iceCracks) f.iceCracks.visible = false;
    const geo = new THREE.RingGeometry(th.id === 'europa' ? 58 : 60, 440, 160, 40).rotateX(-Math.PI / 2);
    this.seaMat = new THREE.ShaderMaterial({
      fog: false,
      uniforms: { t: { value: 0 }, c1: { value: new THREE.Color(P.sea[0]) }, c2: { value: new THREE.Color(P.sea[1]) }, c3: { value: new THREE.Color(P.sea[2]) },
        hz: { value: new THREE.Color(P.neb[0]).multiplyScalar(0.45) } },
      vertexShader: `uniform float t; varying vec3 wp; varying float wh;
        void main(){ vec3 p = position;
          float w = sin(p.x*0.11 + t*0.7) * 0.5 + sin(p.z*0.09 - t*0.55 + p.x*0.03) * 0.5 + sin((p.x + p.z)*0.23 + t*1.1) * 0.25;
          float edge = smoothstep(58.0, 80.0, length(p.xz));
          p.y += w * 0.45 * edge; wh = w * 0.5 + 0.5;
          vec4 wpos = modelMatrix * vec4(p, 1.0); wp = wpos.xyz; gl_Position = projectionMatrix * viewMatrix * wpos; }`,
      fragmentShader: `uniform float t; uniform vec3 c1, c2, c3, hz; varying vec3 wp; varying float wh;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
        void main(){
          vec2 p = wp.xz * 0.025;
          float n = n2(p + vec2(t*0.015, t*0.01)) * 0.6 + n2(p*2.7 - vec2(t*0.02, 0.0)) * 0.4;
          vec3 col = mix(c1, c2, smoothstep(0.32, 0.72, n));
          col = mix(col, c3, smoothstep(0.62, 0.9, n2(p*0.8 + 5.0 + t*0.01)) * 0.8);
          // bright glowing bands that drift, like light moving under the surface
          float band = smoothstep(0.55, 0.95, n2(p*1.6 + vec2(t*0.04, -t*0.03)));
          col += c2 * band * 0.9 + c3 * pow(band, 3.0) * 0.6;
          col *= 0.45 + wh * 1.25;
          float d = length(wp.xz - cameraPosition.xz);
          // small ripples near you, and bright crests on the big swells
          float rip = n2(wp.xz * 0.9 + vec2(t * 0.35, t * 0.2)) * n2(wp.xz * 1.7 - vec2(t * 0.25, 0.0));
          col *= 0.85 + rip * 0.6 * (1.0 - smoothstep(15.0, 70.0, d));
          col += vec3(1.0, 0.82, 1.0) * pow(wh, 5.0) * 0.55;
          // glitter: tiny sparks that come and go, only near you so the distance stays calm
          vec2 gq = wp.xz * 2.2; float r = h2(floor(gq) + floor(t * 2.0 + h2(floor(gq)) * 4.0));
          float sp = step(0.985, r) * smoothstep(0.42, 0.0, length(fract(gq) - 0.5)) * (1.0 - smoothstep(25.0, 90.0, d));
          col += vec3(1.0, 0.92, 1.0) * sp * 2.2 * (0.4 + wh);
          col = mix(col, hz, smoothstep(140.0, 430.0, d));
          gl_FragColor = vec4(col, 1.0); }`,
    });
    this.sea = new THREE.Mesh(geo, this.seaMat); this.sea.position.y = y; this.sea.frustumCulled = false;
    f.root.add(this.sea);
  }

  // ---------------------------------------------------------------- halos round every light (fake bloom)
  halos() {
    const g = this.game, L = g.glowSink;
    if (this.halo) { this.halo.parent?.remove(this.halo); this.halo.geometry.dispose(); this.halo = null; }
    if (!L?.length) return;
    const n = L.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
    L.forEach((e, i) => { pos.set([e.p.x, e.p.y, e.p.z], i * 3); col.set([e.c.r, e.c.g, e.c.b], i * 3); size[i] = Math.min(1.6, Math.max(0.22, e.r * 5)); });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
    this.halo = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, vertexColors: true,
      vertexShader: `attribute float size; varying vec3 vc; void main(){ vc = color; vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(size * 900.0 / -mv.z, 1.0, 160.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'varying vec3 vc; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.2) * 0.55; gl_FragColor = vec4(vc * a, 1.0); }',
    }));
    this.halo.frustumCulled = false; this.halo.renderOrder = 5;
    g.scene.add(this.halo);
  }

  // ---------------------------------------------------------------- stardust drifting round you
  _dust() {
    const n = 420, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos.set([(Math.random() - 0.5) * 30, Math.random() * 9, (Math.random() - 0.5) * 30], i * 3); seed[i] = Math.random() * 100; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.dustMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 }, at: { value: new V3() }, a: { value: new THREE.Color(this.pal.neb[0]) }, b: { value: new THREE.Color(this.pal.sea[2]) } },
      vertexShader: `attribute float seed; uniform float t; uniform vec3 at; uniform vec3 a, b; varying vec3 vc; varying float al;
        void main(){ vec3 p = position + vec3(sin(t*0.13 + seed)*0.8, mod(t*0.12 + seed, 9.0), cos(t*0.11 + seed*1.3)*0.8);
          p.y = mod(p.y, 9.0); p.xz = at.xz + mod(p.xz - at.xz + 15.0, 30.0) - 15.0;
          vc = mix(a, b, fract(seed*0.37)) + 0.35; al = (0.5 + 0.5*sin(t*2.0 + seed*5.0)) * smoothstep(0.0, 1.5, p.y) * smoothstep(9.0, 6.5, p.y);
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = clamp(60.0 / -mv.z, 1.0, 9.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'varying vec3 vc; varying float al; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vc * al * smoothstep(0.5, 0.0, d), 1.0); }',
    });
    this.dust = new THREE.Points(geo, this.dustMat); this.dust.frustumCulled = false;
    this.game.scene.add(this.dust);
  }

  update(dt, head) {
    if (!this.on) return;
    const t = this.game.time;
    if (this.stars) this.stars.material.uniforms.t.value = t;
    if (this.seaMat) this.seaMat.uniforms.t.value = t;
    if (this.dustMat) { this.dustMat.uniforms.t.value = t; this.dustMat.uniforms.at.value.copy(head); }
  }
}

// Kit calls this for every glowing part while the dreamy look is on: where it is, how big, what colour (for its halo).
export function noteGlow(game, geom, root, color, owner) {
  const L = game.glowSink; if (!L) return;
  geom.computeBoundingSphere();
  const bs = geom.boundingSphere; if (!bs || bs.radius > 2.5) return;
  root.updateMatrixWorld?.(true);
  L.push({ p: bs.center.clone().applyMatrix4(root.matrixWorld), r: bs.radius, c: new THREE.Color(color), o: owner });
}

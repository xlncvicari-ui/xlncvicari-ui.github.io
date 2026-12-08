// Effects: one pool of particles drawn in a single draw call (confetti, bubbles, petals, stars, hearts, fireworks,
// butterflies, sky lanterns, splashes) and the floating "+25 ringer!" words.
// Which burst you get when you score is a prize you pick in the shop (look.effect).
import { THREE, V3, makeCanvas, FONT, HEADLESS, clamp } from './util.js';

const SHAPES = ['dot', 'star', 'heart', 'petal', 'rect', 'lantern', 'note', 'fly'];
const N = 1800;

function atlas() {
  const S = 64, c = makeCanvas(S * SHAPES.length, S), x = c.getContext('2d');
  const at = (i, fn) => { x.save(); x.translate(i * S + S / 2, S / 2); fn(); x.restore(); };
  x.fillStyle = '#fff';
  at(0, () => { const g = x.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-32, -32, 64, 64); });
  at(1, () => { x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 11 : 28, a = i * Math.PI / 5 - Math.PI / 2; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); });
  at(2, () => { x.beginPath(); x.moveTo(0, 22); x.bezierCurveTo(-34, -2, -18, -30, 0, -12); x.bezierCurveTo(18, -30, 34, -2, 0, 22); x.fill(); });
  at(3, () => { x.beginPath(); x.ellipse(0, 0, 12, 26, 0.3, 0, Math.PI * 2); x.fill(); });
  at(4, () => { x.fillRect(-16, -9, 32, 18); });
  at(5, () => { const g = x.createRadialGradient(0, 0, 4, 0, 0, 31); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-32, -32, 64, 64); x.fillStyle = '#fff'; x.beginPath(); x.roundRect(-11, -15, 22, 28, 7); x.fill(); });
  at(6, () => { x.beginPath(); x.ellipse(-6, 14, 10, 8, -0.4, 0, Math.PI * 2); x.fill(); x.fillRect(2, -22, 5, 36); x.beginPath(); x.moveTo(2, -22); x.quadraticCurveTo(22, -16, 16, -2); x.lineTo(7, -10); x.fill(); });
  at(7, () => { for (const s of [-1, 1]) { x.beginPath(); x.ellipse(s * 13, -6, 13, 15, s * 0.4, 0, Math.PI * 2); x.fill(); x.beginPath(); x.ellipse(s * 10, 12, 9, 10, -s * 0.3, 0, Math.PI * 2); x.fill(); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const VS = `
attribute float aSize; attribute float aAlpha; attribute float aShape; attribute float aRot;
varying vec3 vColor; varying float vAlpha; varying float vShape; varying float vRot;
uniform float uScale;
void main() {
  vColor = color; vAlpha = aAlpha; vShape = aShape; vRot = aRot;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(aSize * uScale / max(0.1, -mv.z), 1.0, 160.0);
  gl_Position = projectionMatrix * mv;
}`;
const FS = `
uniform sampler2D uMap; varying vec3 vColor; varying float vAlpha; varying float vShape; varying float vRot;
void main() {
  vec2 p = gl_PointCoord - 0.5; float c = cos(vRot), s = sin(vRot);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) discard;
  vec4 t = texture2D(uMap, vec2((vShape + p.x) / ${SHAPES.length}.0, 1.0 - p.y));
  float a = t.a * vAlpha; if (a < 0.02) discard;
  gl_FragColor = vec4(vColor * t.rgb, a);
}`;

export class FX {
  constructor(game) {
    this.game = game;
    this.parts = [];
    this.popups = [];
    if (HEADLESS) return;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3);
    this.size = new Float32Array(N); this.alpha = new Float32Array(N); this.shape = new Float32Array(N); this.rot = new Float32Array(N);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aShape', new THREE.BufferAttribute(this.shape, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aRot', new THREE.BufferAttribute(this.rot, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, vertexColors: true, transparent: true, depthWrite: false,
      uniforms: { uMap: { value: atlas() }, uScale: { value: 700 } } });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 10;
    game.scene.add(this.points);
  }

  // One particle. o: { pos, vel, life, size, color, shape, grav, drag, spin, alpha, kind, wobble, glow }
  add(o) {
    if (HEADLESS || this.parts.length >= N) return;
    this.parts.push({ p: o.pos.clone(), v: o.vel?.clone() || new V3(), life: o.life || 1, t: 0, size: o.size || 0.05, c: new THREE.Color(o.color ?? 0xffffff),
      shape: SHAPES.indexOf(o.shape || 'dot'), grav: o.grav ?? 0, drag: o.drag ?? 0.6, spin: o.spin ?? 0, rot: Math.random() * 6.28, a: o.alpha ?? 1,
      wobble: o.wobble || 0, ph: Math.random() * 6.28, fade: o.fade ?? 0.3, then: o.then || null, flicker: o.flicker || 0 });
  }

  // Named bursts. pos: V3 world.
  burst(kind, pos, color = null, k = 1) {
    if (HEADLESS) return;
    const R = Math.random, rv = (s) => new V3((R() - 0.5) * s, (R() - 0.5) * s, (R() - 0.5) * s);
    const pal = ['#ff7aa2', '#ffd166', '#7ad6cc', '#9b7fd1', '#7ab8f5', '#ff9f5a', '#ffffff'];
    const pick = () => color ?? pal[Math.floor(R() * pal.length)];
    const n = Math.round(k * 1);
    switch (kind) {
      case 'sparkle': for (let i = 0; i < 14 * n; i++) this.add({ pos, vel: rv(1.6).add(new V3(0, 0.6, 0)), life: 0.7 + R() * 0.4, size: 0.03, color: color ?? '#fff2b0', shape: R() < 0.5 ? 'star' : 'dot', drag: 2, spin: 4 }); break;
      case 'confetti': for (let i = 0; i < 70 * n; i++) this.add({ pos, vel: rv(3.2).add(new V3(0, 2.6, 0)), life: 2.2 + R(), size: 0.04, color: pick(), shape: 'rect', grav: 2.2, drag: 1.4, spin: 9 * (R() - 0.5), wobble: 0.6 }); break;
      case 'bubbles': for (let i = 0; i < 30 * n; i++) this.add({ pos: pos.clone().add(rv(0.4)), vel: new V3((R() - 0.5) * 0.3, 0.3 + R() * 0.5, (R() - 0.5) * 0.3), life: 2 + R() * 1.5, size: 0.05 + R() * 0.06, color: '#cfefff', shape: 'dot', alpha: 0.55, drag: 0.4, wobble: 0.3 }); break;
      case 'petals': for (let i = 0; i < 45 * n; i++) this.add({ pos: pos.clone().add(new V3((R() - 0.5) * 1.2, 0.8 + R() * 0.4, (R() - 0.5) * 1.2)), vel: new V3(0, -0.2, 0), life: 3 + R(), size: 0.045, color: R() < 0.6 ? '#ffb7cf' : '#ffffff', shape: 'petal', grav: 0.15, drag: 1.2, spin: 2 * (R() - 0.5), wobble: 0.5 }); break;
      case 'stars': for (let i = 0; i < 14 * n; i++) { const v = rv(5).add(new V3(0, 2, 0)); this.add({ pos, vel: v, life: 1.2, size: 0.07, color: '#ffe066', shape: 'star', drag: 1.2, spin: 6, then: 'trail' }); } break;
      case 'hearts': for (let i = 0; i < 22 * n; i++) this.add({ pos: pos.clone().add(rv(0.5)), vel: new V3((R() - 0.5) * 0.6, 0.6 + R() * 0.6, (R() - 0.5) * 0.6), life: 2.2 + R(), size: 0.06, color: R() < 0.7 ? '#ff6b8b' : '#ffb3c6', shape: 'heart', drag: 0.8, wobble: 0.3 }); break;
      case 'fireworks': for (let j = 0; j < 3 * n; j++) setTimeout(() => {
        const at = pos.clone().add(new V3((R() - 0.5) * 1.5, 1.4 + R() * 0.8, (R() - 0.5) * 1.5)), c = pick();
        for (let i = 0; i < 60; i++) this.add({ pos: at, vel: rv(1).normalize().multiplyScalar(2.2 + R() * 0.6), life: 1.3 + R() * 0.4, size: 0.04, color: c, shape: 'dot', grav: 1.5, drag: 1.6, flicker: 0.6 });
        this.game.audio?.play('pop', { pos: at, strength: 0.25 });
      }, j * 320); break;
      case 'butterflies': for (let i = 0; i < 12 * n; i++) this.add({ pos: pos.clone().add(rv(0.6)), vel: new V3((R() - 0.5) * 0.8, 0.5 + R() * 0.5, (R() - 0.5) * 0.8), life: 3.5 + R(), size: 0.07, color: pick(), shape: 'fly', drag: 0.5, wobble: 1.2, flap: true }); break;
      case 'lanterns': for (let i = 0; i < 9 * n; i++) this.add({ pos: pos.clone().add(new V3((R() - 0.5) * 1.4, R() * 0.3, (R() - 0.5) * 1.4)), vel: new V3((R() - 0.5) * 0.1, 0.35 + R() * 0.25, (R() - 0.5) * 0.1), life: 6 + R() * 2, size: 0.12, color: R() < 0.5 ? '#ffb347' : '#ffd27a', shape: 'lantern', drag: 0.05, wobble: 0.15, flicker: 0.25, fade: 0.4 }); break;
      case 'splash': for (let i = 0; i < 40 * n; i++) this.add({ pos, vel: new V3((R() - 0.5) * 2.4, 1.5 + R() * 2.5, (R() - 0.5) * 2.4), life: 0.9 + R() * 0.3, size: 0.035, color: color ?? '#bfe8ff', shape: 'dot', grav: 9, drag: 0.3, alpha: 0.85 }); break;
      case 'pop': for (let i = 0; i < 16 * n; i++) this.add({ pos, vel: rv(3), life: 0.6, size: 0.035, color: color ?? pick(), shape: 'rect', grav: 4, drag: 2, spin: 12 }); break;
      case 'dust': for (let i = 0; i < 12 * n; i++) this.add({ pos: pos.clone().add(rv(0.2)), vel: rv(0.6).add(new V3(0, 0.3, 0)), life: 1 + R() * 0.5, size: 0.08, color: color ?? '#d8c8a8', shape: 'dot', alpha: 0.5, drag: 2.5 }); break;
      default: break;
    }
  }

  // A player's score effect: their ACE celebration (big) or a small version for regular points.
  celebrate(pos, player, big = true) {
    const fx = (player?.look?.effect || 'fx-confetti').replace('fx-', '');
    this.burst(fx, pos, null, big ? 1 : 0.35);
    if (big) this.burst('sparkle', pos, null, 2);
  }

  // ------------------------------------------------------------------ words
  popup(text, pos, player = null, opts = {}) {
    if (HEADLESS) return;
    // the canvas fits the words (a long booth name must not be cut off)
    const probe = makeCanvas(8, 8).getContext('2d'); probe.font = `700 64px ${FONT}`;
    const tw = Math.ceil(probe.measureText(text).width) + 40;
    const c = makeCanvas(Math.max(128, tw), 128), x = c.getContext('2d');
    x.font = `700 64px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 12; x.strokeStyle = 'rgba(40,30,30,0.85)'; x.lineJoin = 'round';
    x.strokeText(text, c.width / 2, 64);
    x.fillStyle = opts.color || '#fff6d8'; x.fillText(text, c.width / 2, 64);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, fog: false }));
    const s = opts.size || 0.55; sp.scale.set(s * c.width / 128, s, 1); sp.renderOrder = 20;
    sp.position.copy(pos);
    this.game.scene.add(sp);
    this.popups.push({ sp, t: 0, life: opts.life || 1.8, rise: opts.rise ?? 0.45, y0: pos.y });
    if (!opts.quiet) this.burst('sparkle', pos, null, 0.6);
  }
  say(text, pos) { this.popup(text, pos, null, { color: '#d9f3ff', size: 0.4, life: 2.2, rise: 0.2, quiet: true }); }
  ace(pos, player) {
    this.popup('ACE!', pos.clone().add(new V3(0, 0.35, 0)), player, { color: '#ffd54f', size: 0.9, life: 2.8, rise: 0.6 });
    this.celebrate(pos, player, true);
  }

  update(dt) {
    if (HEADLESS) return;
    const P = this.parts;
    for (let i = P.length - 1; i >= 0; i--) {
      const q = P[i]; q.t += dt;
      if (q.t >= q.life) {
        if (q.then === 'trail') { /* stars leave a little glitter where they end */ for (let k = 0; k < 4; k++) this.add({ pos: q.p, vel: new V3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4), life: 0.6, size: 0.025, color: '#fff6c0', shape: 'star', drag: 2 }); }
        P.splice(i, 1); continue;
      }
      q.v.y -= q.grav * dt; q.v.multiplyScalar(Math.exp(-q.drag * dt));
      if (q.wobble) { q.v.x += Math.sin(q.t * 3 + q.ph) * q.wobble * dt; q.v.z += Math.cos(q.t * 2.6 + q.ph) * q.wobble * dt; }
      q.p.addScaledVector(q.v, dt); q.rot += q.spin * dt;
    }
    const n = Math.min(P.length, N);
    for (let i = 0; i < n; i++) {
      const q = P[i], f = q.t / q.life;
      this.pos[i * 3] = q.p.x; this.pos[i * 3 + 1] = q.p.y; this.pos[i * 3 + 2] = q.p.z;
      this.col[i * 3] = q.c.r; this.col[i * 3 + 1] = q.c.g; this.col[i * 3 + 2] = q.c.b;
      let a = q.a * (f > 1 - q.fade ? (1 - f) / q.fade : 1) * Math.min(1, q.t * 12);
      if (q.flicker) a *= 1 - q.flicker * (0.5 + 0.5 * Math.sin(q.t * 23 + q.ph));
      this.alpha[i] = clamp(a, 0, 1);
      this.size[i] = q.size * (q.shape === 7 ? 0.7 + 0.3 * Math.abs(Math.sin(q.t * 14 + q.ph)) : 1);
      this.shape[i] = q.shape; this.rot[i] = q.rot;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    for (const k of ['position', 'color', 'aSize', 'aAlpha', 'aShape', 'aRot']) g.attributes[k].needsUpdate = true;
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i]; p.t += dt;
      const f = p.t / p.life;
      p.sp.position.y = p.y0 + p.rise * Math.sin(Math.min(1, f) * Math.PI / 2);
      p.sp.material.opacity = f < 0.75 ? 1 : (1 - f) / 0.25;
      if (f >= 1) { this.game.scene.remove(p.sp); p.sp.material.map.dispose(); p.sp.material.dispose(); this.popups.splice(i, 1); }
    }
  }
}

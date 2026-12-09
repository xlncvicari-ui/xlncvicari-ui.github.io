// Little effects on the table: floating numbers and words, sparks, rings that grow, flashes. Pooled and cheap
// (one sprite or one mesh each, all additive), because the table is small and the effects are close to your eyes.
import { THREE, V3, makeCanvas, FONT, TAU } from '../core/util.js';

const textCache = new Map();
function textTexture(text, color, size = 64, outline = '#1b1626') {
  const key = text + color + size;
  if (textCache.has(key)) return textCache.get(key);
  const c = makeCanvas(8, 8), x = c.getContext('2d');
  x.font = `700 ${size}px ${FONT}`;
  const w = Math.ceil(x.measureText(text).width) + size * 0.6, h = Math.ceil(size * 1.4);
  c.width = w; c.height = h;
  x.font = `700 ${size}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = size * 0.16; x.strokeStyle = outline; x.lineJoin = 'round'; x.strokeText(text, w / 2, h / 2);
  x.fillStyle = color; x.fillText(text, w / 2, h / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.userData = { aspect: w / h };
  if (textCache.size > 300) textCache.clear();
  textCache.set(key, t);
  return t;
}
let dotTex = null;
function dot() {
  if (dotTex) return dotTex;
  const c = makeCanvas(64, 64), x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#ffffffcc'); g.addColorStop(1, '#ffffff00');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  dotTex = new THREE.CanvasTexture(c); return dotTex;
}

export class FX {
  constructor(parent) {
    this.parent = parent; this.items = [];
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2);
    this.discGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  }
  // A word or number that rises and fades. pos is in the parent's space (table space).
  text(str, pos, { color = '#ffffff', size = 0.035, life = 1.1, rise = 0.12 } = {}) {
    const tex = textTexture(str, color);
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, fog: false }));
    m.renderOrder = 50; m.scale.set(size * tex.userData.aspect, size, 1); m.position.copy(pos);
    this.parent.add(m);
    this.items.push({ m, life, t: 0, kind: 'text', vy: rise / life, base: m.scale.clone() });
    return m;
  }
  sparks(pos, color, n = 12, { speed = 0.5, life = 0.5, size = 0.018, up = 0.4, grav = 1.2 } = {}) {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      s.position.copy(pos); s.scale.setScalar(size * (0.6 + Math.random() * 0.8));
      const a = Math.random() * TAU, sp = speed * (0.4 + Math.random() * 0.6);
      this.parent.add(s);
      this.items.push({ m: s, life: life * (0.6 + Math.random() * 0.6), t: 0, kind: 'spark', v: new V3(Math.cos(a) * sp, up * (0.5 + Math.random()), Math.sin(a) * sp), grav });
    }
  }
  ring(pos, color, radius, { life = 0.45, from = 0.2, y = 0.004, opacity = 0.9 } = {}) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.position.set(pos.x, y, pos.z); m.scale.setScalar(radius * from);
    this.parent.add(m);
    this.items.push({ m, life, t: 0, kind: 'ring', radius, from, opacity });
    return m;
  }
  // A flat flash on the table (bursts, landings).
  disc(pos, color, radius, { life = 0.35, opacity = 0.55 } = {}) {
    const m = new THREE.Mesh(this.discGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    m.position.set(pos.x, 0.003, pos.z); m.scale.setScalar(radius);
    this.parent.add(m);
    this.items.push({ m, life, t: 0, kind: 'fade', opacity });
  }
  // A beam from a to b (table space), width w, that flashes and thins out.
  beam(a, b, color, w, { life = 0.35 } = {}) {
    const len = a.distanceTo(b);
    const g = new THREE.CylinderGeometry(w / 2, w / 2, len, 10, 1, true).rotateZ(Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    this.parent.add(m);
    this.items.push({ m, life, t: 0, kind: 'beam', opacity: 0.9, ownGeo: true });
  }
  // A fan on the table (cones).
  cone(pos, dir, range, arc, color, { life = 0.35 } = {}) {
    const g = new THREE.CircleGeometry(range, 24, -arc / 2, arc).rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.position.set(pos.x, 0.01, pos.z);
    m.rotation.y = -Math.atan2(dir.z, dir.x);
    this.parent.add(m);
    this.items.push({ m, life, t: 0, kind: 'fade', opacity: 0.55, ownGeo: true });
  }
  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]; it.t += dt;
      const k = Math.min(1, it.t / it.life), m = it.m;
      if (it.kind === 'text') { m.position.y += it.vy * dt; m.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3; const s = k < 0.12 ? 0.6 + k / 0.12 * 0.5 : 1.1 - Math.min(0.1, (k - 0.12)); m.scale.set(it.base.x * s, it.base.y * s, 1); }
      else if (it.kind === 'spark') { it.v.y -= it.grav * dt; m.position.addScaledVector(it.v, dt); if (m.position.y < 0.003) { m.position.y = 0.003; it.v.y *= -0.3; it.v.x *= 0.7; it.v.z *= 0.7; } m.material.opacity = 1 - k; }
      else if (it.kind === 'ring') { m.scale.setScalar(it.radius * (it.from + (1 - it.from) * (1 - (1 - k) * (1 - k)))); m.material.opacity = it.opacity * (1 - k); }
      else if (it.kind === 'fade' || it.kind === 'beam') { m.material.opacity = it.opacity * (1 - k); if (it.kind === 'beam') m.scale.set(1, 1 - k * 0.8, 1 - k * 0.8); }
      if (k >= 1) { m.parent?.remove(m); m.material.dispose(); if (it.ownGeo) m.geometry.dispose(); this.items.splice(i, 1); }
    }
  }
  clear() { for (const it of this.items) { it.m.parent?.remove(it.m); it.m.material.dispose(); if (it.ownGeo) it.m.geometry.dispose(); } this.items.length = 0; }
}
export { textTexture, dot };

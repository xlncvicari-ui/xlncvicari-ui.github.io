// How a coach looks: the gloves you see on your controllers, your team color and your emblem. Picked on the wrist menu's
// Look tab. Your color also marks your kinling's ring, your order flag and your console; online, the rival will see your
// gloves and emblem across the table.
import { THREE, makeCanvas } from '../core/util.js';

export const GLOVES = {
  band:     { name: 'Charm band' },
  paw:      { name: 'Paw pads' },
  crystal:  { name: 'Crystal cuff' },
  gauntlet: { name: 'Gauntlet' },
  wisp:     { name: 'Wisps' },
};
export const EMBLEMS = ['paw', 'star', 'leaf', 'bolt', 'moon', 'wave', 'flame', 'crown'];
export const TEAM_COLORS = ['#5ad0ff', '#7ad8c8', '#8ae06a', '#ffe066', '#ffb347', '#ff8a8a', '#ff7ac8', '#c47aff', '#e8e8f0', '#4a6aff'];

// Draw an emblem shape on a canvas context, centred on (0, 0), about r across.
export function drawEmblem(x, kind, r, color) {
  x.save(); x.fillStyle = color; x.strokeStyle = color; x.lineJoin = 'round'; x.lineCap = 'round';
  x.beginPath();
  switch (kind) {
    case 'star': for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.42 : r; x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } x.closePath(); x.fill(); break;
    case 'leaf': x.moveTo(0, r); x.quadraticCurveTo(r * 1.1, 0, 0, -r); x.quadraticCurveTo(-r * 1.1, 0, 0, r); x.fill(); break;
    case 'bolt': x.moveTo(r * 0.2, -r); x.lineTo(-r * 0.5, r * 0.1); x.lineTo(0, r * 0.1); x.lineTo(-r * 0.2, r); x.lineTo(r * 0.5, -r * 0.1); x.lineTo(0, -r * 0.1); x.closePath(); x.fill(); break;
    case 'moon': x.arc(0, 0, r, 0.5, Math.PI * 2 - 0.5); x.arc(r * 0.45, 0, r * 0.75, Math.PI * 2 - 0.9, 0.9, true); x.closePath(); x.fill(); break;
    case 'wave': x.lineWidth = r * 0.28; for (let j = 0; j < 2; j++) { x.beginPath(); for (let i = 0; i <= 20; i++) { const t = i / 20; x.lineTo(-r + t * 2 * r, -r * 0.25 + j * r * 0.6 + Math.sin(t * Math.PI * 2) * r * 0.25); } x.stroke(); } break;
    case 'flame': x.moveTo(0, r); x.bezierCurveTo(-r, r * 0.6, -r * 0.6, -r * 0.3, 0, -r); x.bezierCurveTo(r * 0.1, -r * 0.4, r * 0.9, -r * 0.1, r * 0.6, r * 0.5); x.quadraticCurveTo(r * 0.4, r, 0, r); x.fill(); break;
    case 'crown': x.moveTo(-r, r * 0.6); x.lineTo(-r, -r * 0.4); x.lineTo(-r * 0.5, r * 0.1); x.lineTo(0, -r * 0.8); x.lineTo(r * 0.5, r * 0.1); x.lineTo(r, -r * 0.4); x.lineTo(r, r * 0.6); x.closePath(); x.fill(); break;
    default: // paw
      x.ellipse(0, r * 0.3, r * 0.5, r * 0.42, 0, 0, Math.PI * 2); x.fill();
      for (const [a, b] of [[-0.6, -0.25], [-0.22, -0.62], [0.22, -0.62], [0.6, -0.25]]) { x.beginPath(); x.ellipse(a * r, b * r, r * 0.18, r * 0.23, 0, 0, Math.PI * 2); x.fill(); }
  }
  x.restore();
}
const emblemCache = new Map();
export function emblemTexture(kind, color) {
  const key = kind + color;
  if (emblemCache.has(key)) return emblemCache.get(key);
  const c = makeCanvas(128, 128); if (!c) return null;
  const x = c.getContext('2d'); x.translate(64, 64);
  x.fillStyle = '#1b2131'; x.beginPath(); x.arc(0, 0, 60, 0, Math.PI * 2); x.fill();
  x.lineWidth = 6; x.strokeStyle = color; x.stroke();
  drawEmblem(x, kind, 36, color);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; emblemCache.set(key, t);
  return t;
}

// A glove for one controller. Origin at the grip; -Z points where the controller points.
export function buildGlove(look, side = 1) {
  const g = new THREE.Group(), col = new THREE.Color(look.color);
  const dark = new THREE.MeshStandardMaterial({ color: 0x23273a, roughness: 0.6 });
  const tint = new THREE.MeshStandardMaterial({ color: col, roughness: 0.35, emissive: col.clone().multiplyScalar(0.25) });
  const glow = new THREE.MeshBasicMaterial({ color: col });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.06, 4, 10).rotateX(Math.PI / 2 - 0.5), dark);
  g.add(body);
  switch (look.glove) {
    case 'paw': {
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.03, 14, 10), tint); pad.scale.set(1.1, 0.55, 1.2); pad.position.set(0, 0.02, -0.03); g.add(pad);
      for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), tint); t.position.set((i - 1.5) * 0.016, 0.028, -0.065 + Math.abs(i - 1.5) * 0.006); g.add(t); }
      break;
    }
    case 'crystal':
      for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.012 + (i % 2) * 0.005, 0), glow); s.scale.set(0.6, 1.8, 0.6); const a = -0.9 + i * 0.45; s.position.set(Math.sin(a) * 0.035, 0.03 + Math.cos(a) * 0.012, -0.01); s.rotation.z = -a * 0.8; g.add(s); }
      break;
    case 'gauntlet':
      for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.05 - i * 0.008, 0.008, 0.026), tint); p.position.set(0, 0.024 + i * 0.006, 0.02 - i * 0.024); p.rotation.x = -0.25; g.add(p); }
      break;
    case 'wisp':
      for (let i = 0; i < 3; i++) { const w = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.05, 6), glow); w.position.set((i - 1) * 0.018, 0.045, 0.01); w.rotation.z = (i - 1) * -0.3; w.userData.wisp = i; g.add(w); }
      break;
    default: { // band
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.006, 8, 24), tint);
      ring.position.set(0, 0.03, -0.02); ring.rotation.x = 0.4; g.add(ring);
    }
  }
  // the emblem sits on the back of the glove (outer side of each hand)
  const tex = emblemTexture(look.emblem, look.color);
  if (tex) { const e = new THREE.Mesh(new THREE.CircleGeometry(0.014, 20), new THREE.MeshBasicMaterial({ map: tex, transparent: true })); e.position.set(side ? 0.021 : -0.021, 0.006, 0.02); e.rotation.y = side ? Math.PI / 2 : -Math.PI / 2; g.add(e); }
  g.userData.update = t => { g.traverse(o => { if (o.userData.wisp != null) o.scale.y = 0.8 + 0.3 * Math.sin(t * 6 + o.userData.wisp * 2); }); };
  g.userData.dispose = () => g.traverse(o => { o.geometry?.dispose(); if (o.material && o.material !== glow) o.material.dispose?.(); });
  return g;
}

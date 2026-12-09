// How the ball skins and mitts look (2026-12-08). A ball skin replaces the look of every plain throwing ball in a booth
// while it's your turn (booths that paint a ball on purpose, like the gold money ball, keep theirs). Painted on small
// canvases once and shared; nothing is downloaded.
import { THREE, makeCanvas, HEADLESS } from '../core/util.js';
import { BY_ID } from './cosmetics.js';

const cache = new Map();
function tex(w, h, paint) {
  const c = makeCanvas(w, h), x = c.getContext('2d'); paint(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const bands = (cols, wob = 0) => (x, w, h) => {
  const n = cols.length * 3;
  for (let i = 0; i < n; i++) { x.fillStyle = cols[i % cols.length]; x.fillRect(0, i / n * h, w, h / n + 1); }
  if (wob) for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${0.08 + Math.random() * 0.1})`; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 8 + Math.random() * 20, 2 + Math.random() * 3, 0, 0, 7); x.fill(); }
};

// The material for a ball skin id, or null for the booth's own look.
export function ballMaterial(id) {
  if (HEADLESS || !id || id === 'ball-plain') return null;
  if (cache.has(id)) return cache.get(id);
  let m = null;
  switch (id) {
    case 'ball-beach': m = new THREE.MeshPhongMaterial({ map: tex(256, 128, (x, w, h) => { const c = ['#e5484d', '#ffffff', '#3d8fd6', '#f7c843', '#ffffff', '#5bbf7a']; c.forEach((col, i) => { x.fillStyle = col; x.fillRect(i * w / 6, 0, w / 6 + 1, h); }); x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, 10); x.fillRect(0, h - 10, w, 10); }), shininess: 60 }); break;
    case 'ball-starry': m = new THREE.MeshPhongMaterial({ map: tex(256, 128, (x, w, h) => { x.fillStyle = '#1e2a5a'; x.fillRect(0, 0, w, h); x.fillStyle = '#ffe08a'; for (let i = 0; i < 26; i++) { const cx = Math.random() * w, cy = 15 + Math.random() * (h - 30), r = 3 + Math.random() * 5; x.beginPath(); for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, rr = k % 2 ? r * 0.45 : r; x.lineTo(cx + Math.sin(a) * rr, cy + Math.cos(a) * rr); } x.fill(); } }), shininess: 80 }); break;
    case 'ball-gold': m = new THREE.MeshPhongMaterial({ color: 0xf2c14e, specular: 0xffffff, shininess: 120, emissive: 0x3a2a00 }); break;
    case 'ball-seaglass': m = new THREE.MeshPhongMaterial({ color: 0x8fe0cf, specular: 0xffffff, shininess: 140, transparent: true, opacity: 0.78, emissive: 0x0a3a34 }); break;
    case 'ball-moonstone': m = new THREE.MeshPhongMaterial({ map: tex(256, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#f4f0ff'); g.addColorStop(0.5, '#cfd8ff'); g.addColorStop(1, '#f8e8ff'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(160,190,255,${0.1 + Math.random() * 0.15})`; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 30, 4 + Math.random() * 10, Math.random() * 3, 0, 7); x.fill(); } }), specular: 0xbfd0ff, shininess: 120, emissive: 0x141830 }); break;
    case 'ball-cloud': m = new THREE.MeshPhongMaterial({ map: tex(256, 128, (x, w, h) => { x.fillStyle = '#9cc8f2'; x.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { x.fillStyle = '#ffffff'; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 8 + Math.random() * 16, 0, 7); x.fill(); } }), shininess: 30 }); break;
    case 'ball-jupiter': m = new THREE.MeshPhongMaterial({ map: tex(256, 128, (x, w, h) => { bands(['#f2e0c2', '#d29e6e', '#f6ead6', '#a8704a', '#e8c8a0'], 1)(x, w, h); x.fillStyle = '#c8603e'; x.beginPath(); x.ellipse(w * 0.62, h * 0.66, 18, 8, 0, 0, 7); x.fill(); }), shininess: 40 }); break;
    case 'ball-mars': m = new THREE.MeshPhongMaterial({ map: tex(256, 128, (x, w, h) => { x.fillStyle = '#c8603a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 50; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '120,50,30' : '230,150,100'},0.5)`; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 6 + Math.random() * 20, 3 + Math.random() * 8, Math.random() * 3, 0, 7); x.fill(); } x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, 7); x.fillRect(0, h - 7, w, 7); }), shininess: 20 }); break;
    case 'ball-saturn': m = new THREE.MeshPhongMaterial({ map: tex(256, 128, (x, w, h) => { bands(['#f0dcb0', '#d8b080', '#f4e6c8', '#c89a68'], 0)(x, w, h); x.fillStyle = 'rgba(80,50,30,0.55)'; x.fillRect(0, h * 0.47, w, h * 0.06); }), shininess: 50 }); break;
    case 'ball-comet': m = new THREE.MeshBasicMaterial({ map: tex(128, 64, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#bff4ff'); g.addColorStop(1, '#6ad0ff'); x.fillStyle = g; x.fillRect(0, 0, w, h); }) }); break;
  }
  cache.set(id, m);
  return m;
}

// Mitt material for a glove id (null: the player's own color).
export function gloveMaterial(id, color) {
  const it = BY_ID[id];
  if (HEADLESS) return null;
  if (!it || !it.color) return new THREE.MeshLambertMaterial({ color });
  if (it.glow) return new THREE.MeshBasicMaterial({ color: it.color });
  if (it.metal) return new THREE.MeshPhongMaterial({ color: it.color, specular: 0xffffff, shininess: 110 });
  if (it.color2) return new THREE.MeshLambertMaterial({ map: tex(64, 64, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? it.color2 : it.color; x.fillRect(0, i * h / 8, w, h / 8 + 1); } }) });
  return new THREE.MeshLambertMaterial({ color: it.color });
}

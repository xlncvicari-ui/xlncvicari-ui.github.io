// Small shared helpers. Everything in Lantern Fair imports three.js and Rapier through here,
// so the paths live in one place (the libraries sit in ../../lib, copied from npm, no build step).
import * as THREE from '../../lib/three.module.js';
import RAPIER from '../../lib/rapier.js';
export { THREE, RAPIER };

export const V3 = THREE.Vector3, Q = THREE.Quaternion;
export const HEADLESS = typeof document === 'undefined';   // Node tests: no canvas, no audio, no renderer
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => t * t * (3 - 2 * t);
export const v3 = (x = 0, y = 0, z = 0) => new V3(x, y, z);

// Seeded random (mulberry32), so a round's booth draw and the tests can be replayed.
export function rng(seed = Date.now()) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * r());
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.gauss = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v); };
  r.shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  return r;
}

// A canvas that works in the browser and quietly does nothing in Node.
export function makeCanvas(w, h) {
  if (HEADLESS) return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export const FONT = '"Fredoka", "Trebuchet MS", system-ui, sans-serif';

// Rounded rectangle path for canvas drawing.
export function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function hex(c) { return '#' + new THREE.Color(c).getHexString(); }

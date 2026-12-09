// Small shared helpers. Everything that draws imports three.js through here (the library sits in ../../lib, copied from
// npm, no build step). Borrowed from Lantern Fair's js/core/util.js (minus the physics engine; this game needs none).
import * as THREE from '../../lib/three.module.js';
export { THREE };
export { rng } from '../sim/rng.js';

export const V3 = THREE.Vector3, Q = THREE.Quaternion;
export const HEADLESS = typeof document === 'undefined';
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => t * t * (3 - 2 * t);
export const v3 = (x = 0, y = 0, z = 0) => new V3(x, y, z);

export function makeCanvas(w, h) {
  if (HEADLESS) return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
export const FONT = '"Fredoka", "Trebuchet MS", system-ui, sans-serif';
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

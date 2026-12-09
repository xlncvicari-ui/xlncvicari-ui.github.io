// Loads the creature builder (js/view/creatures.js). If it fails to load, a simple stand-in keeps the game playable
// (a colored bean with eyes), so a broken model never stops a battle.
import { THREE } from '../core/util.js';
import { BY_SPECIES, TABLE_SCALE } from '../data/roster.js';

let builder = null, iconer = null;
export async function loadCreatures() {
  try { const m = await import('./creatures.js'); builder = m.buildKinling; iconer = m.iconCanvas || null; }
  catch (e) { console.warn('creature models failed to load, using stand-ins', e); builder = null; }
}
export function kinView(ind) {
  const sp = BY_SPECIES[ind.species];
  if (builder) {
    try { return builder(sp, { gilded: ind.gilded, tint: hueShift(sp.body.colors.main, ind.tint || 0), scale: (ind.scale || 1) * TABLE_SCALE, seed: hashStr(ind.uid || ind.species) }); }
    catch (e) { console.warn('model failed for', sp.id, e); }
  }
  return standIn(sp, ind);
}
export function kinIcon(sp, size) { try { return iconer ? iconer(sp, size) : null; } catch { return null; } }

function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function hueShift(hex, deg) { const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl); c.setHSL((hsl.h + deg / 360 + 1) % 1, hsl.s, hsl.l); return '#' + c.getHexString(); }

function standIn(sp, ind) {
  const s = sp.body.size * (ind.scale || 1) * TABLE_SCALE, c = sp.body.colors;
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);
  const mat = new THREE.MeshLambertMaterial({ color: c.main });
  const b = new THREE.Mesh(new THREE.SphereGeometry(s * 0.45, 16, 12), mat); b.scale.set(1, 1.1, 1); b.position.y = s * 0.5; body.add(b);
  const eyeM = new THREE.MeshBasicMaterial({ color: 0x111111 });
  for (const x of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(s * 0.07, 8, 6), eyeM); e.position.set(x * s * 0.15, s * 0.62, s * 0.4); body.add(e); }
  let state = 'idle', t = 0, flashT = 0;
  return {
    group, height: s, radius: s * 0.45,
    setState(n) { state = n; t = 0; },
    flash() { flashT = 0.15; },
    update(dt) {
      t += dt; flashT = Math.max(0, flashT - dt);
      mat.emissive?.setScalar(flashT > 0 ? 0.6 : 0);
      body.position.y = state === 'walk' ? Math.abs(Math.sin(t * 12)) * s * 0.08 : Math.sin(t * 2) * s * 0.02;
      body.rotation.z = state === 'faint' ? Math.min(1.4, t * 4) : 0;
      body.scale.setScalar(state === 'attack' && t < 0.2 ? 1.15 : 1);
    },
    dispose() { b.geometry.dispose(); mat.dispose(); },
  };
}

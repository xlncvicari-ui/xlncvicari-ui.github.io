// The part of the game that runs anywhere, the headset and the Node tests alike: scene, physics, hands, materials, theme.
// The full game (js/main.js) adds the renderer, the fair, menus, sound and effects on top of this.
import { THREE, RAPIER, V3, HEADLESS } from './util.js';
import { Phys } from './phys.js';
import { Input } from './input.js';
import { THEMES } from '../game/themes.js';
import { shadowShader } from '../game/bakeshadow.js';

// The shared scenery material: lit by the sun and sky, except vertices whose 'glow' attribute is 1 (bulbs, lanterns),
// which show their own color at full strength. Geometry without the attribute reads 0 (lit).
function litOrGlow(m) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = `attribute float glow;\nvarying float vGlow;\n` + sh.vertexShader.replace('#include <begin_vertex>', `vGlow = glow;\n#include <begin_vertex>`);
    sh.fragmentShader = `varying float vGlow;\n` + sh.fragmentShader.replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, diffuseColor.rgb, vGlow);\n#include <opaque_fragment>`);
    shadowShader(sh);   // baked sun shadows (bakeshadow.js); glowing parts stay bright
  };
  m.customProgramCacheKey = () => 'litOrGlow';
  return m;
}

let rapierReady = null;
export function initRapier() { return rapierReady || (rapierReady = RAPIER.init()); }

export class Core {
  constructor({ theme = 'boardwalk' } = {}) {
    this.headless = HEADLESS;
    this.theme = THEMES[theme] || THEMES.boardwalk;
    this.scene = new THREE.Scene();
    this.phys = new Phys();
    this.input = new Input();
    this.driver = this.input.driver;
    this.time = 0;
    this.mats = {
      static: litOrGlow(new THREE.MeshLambertMaterial({ vertexColors: true })),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }),
    };
    this._mcache = new Map();
    // stubs the full game replaces
    this.audio = { play() { } };
    this.fx = { popup() { }, ace() { }, say() { }, burst() { } };
    this.ui = null;
    this.ground = this.phys.fixed({ type: 'box', hx: 400, hy: 0.5, hz: 400 }, new V3(0, -0.5, 0), null, { mat: 'ground', tag: 'ground' });
  }
  // Shared materials for moving things: one per color and look.
  material(color, look = 'gloss') {
    const key = color + ':' + look;
    let m = this._mcache.get(key);
    if (!m) {
      if (look === 'gloss') m = new THREE.MeshPhongMaterial({ color, shininess: 70, specular: 0x444444 });
      else if (look === 'glass') m = new THREE.MeshPhongMaterial({ color, shininess: 110, specular: 0xffffff, transparent: true, opacity: 0.72 });
      else if (look === 'metal') m = new THREE.MeshPhongMaterial({ color, shininess: 90, specular: 0x999999 });
      else if (look === 'glow') m = new THREE.MeshBasicMaterial({ color });
      else if (look === 'vertex') m = new THREE.MeshLambertMaterial({ vertexColors: true });
      else m = new THREE.MeshLambertMaterial({ color });
      this._mcache.set(key, m);
    }
    return m;
  }
  // Game-time timers (they pause with the game and run fast in tests).
  later(sec, fn) { (this.timers ||= []).push({ t: sec, fn }); }
  tickTimers(dt) {
    const T = this.timers; if (!T?.length) return;
    for (let i = T.length - 1; i >= 0; i--) { T[i].t -= dt; if (T[i].t <= 0) { const f = T[i].fn; T.splice(i, 1); f(); } }
  }
  // One simulation frame without rendering (the tests call this; the game's loop does the same plus drawing).
  stepFrame(dt, booths = []) {
    this.time += dt;
    this.tickTimers(dt);
    this.input.update(dt);
    for (const b of booths) b.update(dt);
    this.phys.step(dt);
    for (const b of booths) b.afterPhysics?.();
  }
}

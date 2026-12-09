// Lucky balls (2026-12-08, owner: "when they find a ball on each level, they unlock that ball to keep using; find them
// all and they unlock a rare one"). One lucky ball hides somewhere high in every world: on the lighthouse roof, on the
// manor's tallest spire, in a hot-air balloon's basket, on top of the gate out on Europa's ice. Fly up to it (hold the
// right stick forward while pointing up) and grab it, or point at it from close by and pull the trigger.
// Finding one makes that ball yours: it becomes the ball you throw at every booth (change it in the shop's Balls tab).
// Find them all (one per world: six) and the Comet Ball (it leaves a trail of stars) and the Star Mitts are yours too. Skill and curiosity
// only: nothing random. Each player on the headset finds their own.
import { THREE, V3, HEADLESS } from '../core/util.js';
import { BY_ID } from './cosmetics.js';
import { ballMaterial } from './skins.js';

export const LUCKY = {
  boardwalk: { ball: 'ball-seaglass', pos: [-70, 21.75, -95], hint: 'on the lighthouse roof, out past the beach' },
  gothic: { ball: 'ball-moonstone', pos: [55, 32.45, -110], hint: "on the manor's tallest spire" },
  clouds: { ball: 'ball-cloud', pos: [28.75, 13.75, 52.6], hint: "in a hot-air balloon's basket" },
  europa: { ball: 'ball-jupiter', pos: [6, 11.8, -95], hint: 'on top of the red gate out on the ice' },
  mars: { ball: 'ball-mars', pos: null, hint: 'on the crown of the tallest Art Deco tower' },
  titan: { ball: 'ball-saturn', pos: null, hint: 'on the very top of the campanile' },
};
export const RARE = ['ball-comet', 'glove-star'];

export class LuckyBalls {
  constructor(game) {
    this.game = game;
    const th = game.theme.id, L = LUCKY[th];
    const at = L?.pos ? new V3(...L.pos) : game.fair?.luckyAt;   // Mars and Titan place theirs with the scenery
    this.spot = L && at ? { ...L, pos: at.clone(), theme: th } : null;
    if (HEADLESS || !this.spot) return;
    const mat = ballMaterial(L.ball) || game.material(0xffffff);
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), mat);
    this.mesh.position.copy(this.spot.pos);
    // a soft glow round it so a sharp eye can spot it from the ground
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,245,200,0.9)'); gr.addColorStop(1, 'rgba(255,245,200,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }));
    this.glow.scale.set(1.3, 1.3, 1); this.glow.position.copy(this.spot.pos);
    game.scene.add(this.mesh, this.glow);
    this.refresh();
  }
  owned(p, id) { return p.owned.includes(id); }
  found(p = this.game.activePlayer) { return Object.values(LUCKY).filter(l => this.owned(p, l.ball)); }
  count(p = this.game.activePlayer) { return { found: this.found(p).length, total: Object.keys(LUCKY).length }; }
  refresh() { if (this.mesh) { const v = !this.owned(this.game.activePlayer, this.spot.ball); this.mesh.visible = this.glow.visible = v; } }

  update(dt, t) {
    if (!this.mesh?.visible) return;
    this.mesh.rotation.y += dt * 0.8;
    this.mesh.position.y = this.spot.pos.y + Math.sin(t * 1.6) * 0.04;
    this.glow.material.opacity = 0.55 + Math.sin(t * 2.3) * 0.25;
    for (const h of this.game.input.hands) {
      if (!h.connected || h.held) continue;
      const w = this.mesh.position;
      let hit = false;
      if (h.down('grip') || h.down('trigger')) hit = w.distanceTo(h.pos) < 0.35;
      if (!hit && h.down('trigger') && !this.game.ui?.wants?.(h)) { const to = w.clone().sub(h.aimPos), along = to.dot(h.aimDir); hit = along > 0 && along < 6 && to.addScaledVector(h.aimDir, -along).length() < 0.3; }
      if (hit) { this.collect(h); break; }
    }
  }
  collect(h) {
    const g = this.game, p = g.activePlayer, id = this.spot.ball, at = this.mesh.position.clone();
    if (!p.owned.includes(id)) p.owned.push(id);
    p.look.ball = id;
    g.fx?.burst?.('stars', at); g.fx?.burst?.('sparkle', at, null, 2);
    g.audio?.play('ace', { pos: at }); h?.pulse?.(0.9, 200);
    const c = this.count(p);
    g.fx?.popup?.(`You found the ${BY_ID[id].name}! (${c.found} of ${c.total})`, at.clone().add(new V3(0, 0.5, 0)), p, { color: '#ffe08a', size: 0.4, life: 4 });
    g.fx?.say?.("It's your ball now: you'll throw it at every booth.", at.clone().add(new V3(0, 0.1, 0)));
    const total = Object.keys(LUCKY).length;
    if (c.found === c.total && !RARE.every(r => p.owned.includes(r))) {
      for (const r of RARE) if (!p.owned.includes(r)) p.owned.push(r);
      p.look.ball = 'ball-comet'; p.look.glove = 'glove-star';
      g.later(2.2, () => { g.fx?.ace?.(at, p); g.fx?.popup?.(`All ${total}! The Comet Ball and Star Mitts are yours`, at.clone().add(new V3(0, 0.9, 0)), p, { color: '#bff4ff', size: 0.42, life: 5 }); g.audio?.play('cheer'); });
    }
    g.profiles.save();
    this.refresh();
    g.applyLook?.();
    g.menus?.board?.redraw();
  }
}

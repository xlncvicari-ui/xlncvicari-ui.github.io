// Hidden lanterns: one tiny paper lantern tucked somewhere round every booth (under a counter, on the crest, behind a
// post...). Spot it, point at it and pull the trigger (or reach out and squeeze) to collect it. Each fair has its own
// set; finding every one in a fair earns the "Lantern Finder" title. Pure exploration: nothing random, no points.
import { THREE, V3, Q, HEADLESS } from '../core/util.js';
import { merged } from '../core/kit.js';

// candidate hiding spots in booth-local coordinates, given the booth shell's width w, depth d, height h
const SPOTS = [
  (w, d, h) => [w / 2 - 0.3, 0.16, -1.0],        // on the booth floor behind the counter, right
  (w, d, h) => [-w / 2 + 0.3, 0.16, -1.0],       // on the booth floor behind the counter, left
  (w, d, h) => [0, h + 0.45, -d + 0.1],           // on the roof, over the back wall
  (w, d, h) => [w / 2 + 0.18, 1.6, -1.4],         // outside the right wall
  (w, d, h) => [-w / 2 - 0.18, 1.2, -2.0],        // outside the left wall
  (w, d, h) => [-w / 2 - 0.25, 0.12, 0.25],       // at the foot of the left post
  (w, d, h) => [w / 2 + 0.3, 0.12, 0.6],          // by the deck, right
];
const hash = s => { let x = 2166136261; for (const c of s) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; };

export class HiddenLanterns {
  constructor(game) {
    this.game = game; this.list = [];
    if (HEADLESS) return;
    const theme = game.theme.id;
    // every lantern in the fair is one instanced mesh: one draw call
    const geo = merged([{ geom: new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10), color: 0xffb347, glow: true }, { geom: new THREE.CylinderGeometry(0.018, 0.032, 0.015, 10), color: 0x5a4030, pos: [0, 0.037, 0], glow: true }, { geom: new THREE.CylinderGeometry(0.031, 0.031, 0.008, 10), color: 0xc0392b, pos: [0, -0.03, 0], glow: true }]);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }), game.fair.booths.length);
    this.mesh.frustumCulled = false;
    game.scene.add(this.mesh);
    for (const b of game.fair.booths) {
      const s = b.shell || { w: 3, d: 5, h: 2.5 };
      const spot = SPOTS[hash(b.info.id + theme) % SPOTS.length](s.w, s.d, s.h || 2.5);
      const pos = b.kit.toWorld(spot);
      this.list.push({ id: b.info.id, pos, booth: b, visible: true, spin: hash(b.info.id) % 6 });
    }
    this.refresh();
  }
  key() { return this.game.theme.id; }
  found(p) { return (p.found ||= {})[this.key()] ||= []; }
  refresh() { const f = this.found(this.game.activePlayer); for (const l of this.list) l.visible = !f.includes(l.id); this._draw(0); }
  _draw(t) {
    if (!this.mesh) return;
    const m = new THREE.Matrix4(), q = new Q(), one = new V3(1, 1, 1), none = new V3(0, 0, 0);
    this.list.forEach((l, i) => { q.setFromAxisAngle(new V3(0, 1, 0), l.spin + t * 0.6); m.compose(l.pos, q, l.visible ? one : none); this.mesh.setMatrixAt(i, m); });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  count(p = this.game.activePlayer) { return { found: this.found(p).length, total: this.list.length }; }

  update(dt, t) {
    if (!this.list.length) return;
    const p = this.game.activePlayer, f = this.found(p);
    this._draw(t);
    for (const h of this.game.input.hands) {
      if (!h.connected || h.held) continue;
      const pick = h.down('trigger') && !this.game.ui?.wants?.(h) ? 'ray' : h.down('grip') ? 'reach' : null;
      if (!pick) continue;
      for (const l of this.list) {
        if (!l.visible) continue;
        const w = l.pos;
        let hit = false;
        if (pick === 'reach') hit = w.distanceTo(h.pos) < 0.15;
        else { const to = w.clone().sub(h.aimPos), along = to.dot(h.aimDir); hit = along > 0 && along < 7 && to.addScaledVector(h.aimDir, -along).length() < 0.06 + along * 0.01; }
        if (!hit) continue;
        f.push(l.id); l.visible = false; this._draw(t);
        this.game.profiles.save();
        this.game.fx?.burst?.('lanterns', w, null, 0.4); this.game.fx?.burst?.('sparkle', w);
        this.game.audio?.play('ding', { pos: w });
        const c = this.count(p);
        this.game.fx?.popup?.(`Hidden lantern ${c.found} of ${c.total}`, w.clone().add(new V3(0, 0.3, 0)), p, { color: '#ffd27a', size: 0.25 });
        if (c.found === c.total) { p.title = 'lantern-finder'; this.game.fx?.popup?.('Every lantern in this fair!', w.clone().add(new V3(0, 0.6, 0)), p, { color: '#ffe08a', size: 0.32 }); this.game.profiles.save(); }
        h.pulse(0.5, 60);
        this.game.menus?.board?.redraw();
        break;
      }
    }
  }
}

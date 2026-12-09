// Exploring a place: the whole table becomes a diorama of it. A few wild kinlings wander in the open; more hide in the
// tall grass and give themselves away by rustling (hidden ones are twice as likely to be rare). Point at a wild kinling
// (or at rustling grass) and pull the trigger to challenge it: the table turns into this place's arena and the battle
// starts. Weaken it, then throw a bond charm and win the tether tug to catch it.
import { THREE, V3, rrect, FONT, clamp, rng } from '../core/util.js';
import { Panel, MENU, btn } from '../core/ui.js';
import { AFFINITIES, RARITY } from '../data/affinities.js';
import { BY_SPECIES } from '../data/roster.js';
import { BY_BIOME } from '../data/biomes.js';
import { rollWild, biomeOdds } from '../sim/wild.js';
import { TABLE } from '../sim/arena.js';
import { buildBiome } from '../view/world.js';
import { kinView } from '../view/kinview.js';

const VISIBLE = 4;

export class ExploreMode {
  constructor(game, biomeId) {
    this.g = game; this.save = game.save; this.id = biomeId; this.b = BY_BIOME[biomeId]; this.biomeLight = this.b;
    this.r = rng((Date.now() & 0xffffff) + 3);
    game.table.mat.visible = false;
    this.d = buildBiome(biomeId); game.top.add(this.d.group);
    this.wild = [];
    for (let i = 0; i < VISIBLE; i++) this._spawn();
    this.rustleT = 1.5; this.hot = null;   // the grass patch that is rustling right now (a hidden kinling)
    this.panel = new Panel(game.ui, 0.9, 0.2, (x, pn) => this.draw(x, pn), { px: 800 });
    this.panel.mesh.position.set(0, 0.58, -TABLE.d / 2 + 0.02); this.panel.mesh.rotation.x = -0.1;
    game.top.add(this.panel.mesh); game.ui.add(this.panel);
    this.tip = 0;
  }
  _spot() {
    for (let i = 0; i < 20; i++) { const s = this.d.spots[Math.floor(this.r() * this.d.spots.length)]; if (!this.wild.some(w => Math.hypot(w.x - s.x, w.z - s.z) < 0.2)) return s; }
    return this.d.spots[0];
  }
  _spawn(at = null, hidden = false) {
    const k = rollWild(this.id, this.save.partyLevel(), this.r, { hidden });
    const s = at || this._spot();
    const view = kinView(k); view.group.position.set(s.x, this.d.heightAt?.(s.x, s.z) ?? 0, s.z);
    view.group.rotation.y = this.r() * Math.PI * 2; view.setState(this.r() < 0.3 ? 'sleep' : 'idle');
    this.g.top.add(view.group);
    const w = { k, view, x: s.x, z: s.z, goal: null, t: this.r() * 4, hidden };
    this.wild.push(w);
    return w;
  }
  draw(x, pn) {
    const W = pn.cw, H = pn.ch, b = this.b;
    x.fillStyle = 'rgba(24,28,42,0.92)'; rrect(x, 0, 0, W, H, 26); x.fill();
    x.lineWidth = 5; x.strokeStyle = b.look.accent; x.stroke();
    x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillStyle = '#ffe9a8'; x.font = `700 34px ${FONT}`; x.fillText(b.name, 24, 38);
    x.fillStyle = MENU.muted; x.font = `500 17px ${FONT}`;
    const odds = biomeOdds(this.id), c = this.save.coach;
    fit(x, 'Point at a wild kinling, or at rustling grass, and pull the trigger.', 24, 76, W - 200);
    fit(x, 'Lives here: ' + odds.slice(0, 8).map(o => c.caught[o.id] || c.seen[o.id] ? BY_SPECIES[o.id].name : '???').join(', ') + (odds.length > 8 ? '...' : ''), 24, 106, W - 200);
    fit(x, `Charms: ${c.charms.bond} bond · ${c.charms.kindred} kindred · ${c.charms.star} star`, 24, 136, W - 200);
    btn(x, pn, 'home', 'Home', W - 150, 14, 130, 54, () => this.g.goHome(), { size: 0.4 });
    btn(x, pn, 'places', 'Places', W - 150, 78, 130, 54, () => this.g.goHome({ page: 'places' }), { size: 0.4 });
  }
  update(dt) {
    const g = this.g;
    this.d.update(dt);
    // wanderers
    for (const w of this.wild) {
      w.t -= dt;
      if (!w.goal && w.t <= 0) { if (this.r() < 0.6) { w.goal = this._spot(); w.view.setState('walk'); } else { w.view.setState(this.r() < 0.25 ? 'sleep' : this.r() < 0.5 ? 'happy' : 'idle'); w.t = 2 + this.r() * 4; } }
      if (w.goal) {
        const dx = w.goal.x - w.x, dz = w.goal.z - w.z, d = Math.hypot(dx, dz), v = 0.08 * dt;
        if (d < 0.02) { w.goal = null; w.t = 1.5 + this.r() * 3; w.view.setState('idle'); }
        else { const nx = w.x + dx / d * v, nz = w.z + dz / d * v; if (!this.d.walk || this.d.walk(nx, nz)) { w.x = nx; w.z = nz; } else w.goal = null; w.view.group.rotation.y = Math.atan2(dx, dz); }
        w.view.group.position.set(w.x, this.d.heightAt?.(w.x, w.z) ?? 0, w.z);
      }
      w.view.update(dt);
    }
    // a hidden one rustles in the tall grass now and then
    this.rustleT -= dt;
    if (this.rustleT <= 0 && this.d.grass?.length) {
      this.hot = { i: Math.floor(this.r() * Math.min(16, this.d.grass.length)), t: 2.6 };
      this.rustleT = 4 + this.r() * 5;
      const p = this.d.grass[this.hot.i]; g.sfx('rustle', new V3(p.x, 0.05, p.z));
    }
    if (this.hot) { this.hot.t -= dt; this.d.rustle?.(this.hot.i, 1); if (this.hot.t <= 0) this.hot = null; }
    // pointing: challenge a wanderer, or search the rustling grass
    for (const h of g.input.hands) {
      if (!h.down('trigger') || g.ui.hits[h.index]) continue;
      const hit = g.pointedAt(h, this.wild.map(w => ({ x: w.x, z: w.z, r: Math.max(0.06, w.view.radius || 0.05), h: w.view.height || 0.1, w })));
      if (hit) { this._challenge(hit.w); return; }
      const p = g.tablePoint(h);
      if (p && this.hot) {
        const gp = this.d.grass[this.hot.i];
        if (Math.hypot(p.x - gp.x, p.z - gp.z) < (gp.r || 0.1) + 0.06) {
          const w = this._spawn({ x: gp.x, z: gp.z }, true); this.hot = null;
          g.fx.text('!', new V3(w.x, 0.25, w.z), { color: '#ffe066', size: 0.08, life: 1 }); g.sfx('spot', new V3(w.x, 0.1, w.z));
          setTimeout(() => this._challenge(w), 700);
          return;
        }
      }
      if (p) g.fx.ring(new V3(p.x, (this.d.heightAt?.(p.x, p.z) ?? 0) + 0.005, p.z), '#ffffff', 0.04, { life: 0.3 });
    }
  }
  _challenge(w) {
    if (this.leaving) return; this.leaving = true;
    const g = this.g, id = this.id, k = w.k;
    this.save.coach.seen[k.species] = true; this.save.save();
    g.fx.text(`A wild ${BY_SPECIES[k.species].name}!`, new V3(w.x, 0.3, w.z), { color: RARITY[BY_SPECIES[k.species].rarity].color, size: 0.04, life: 1.4 });
    setTimeout(() => g.startBattle({ wild: k, biome: id, layout: this.b.arena, onEnd: () => g.explore(id) }), 900);
  }
  dispose() {
    for (const w of this.wild) { this.g.top.remove(w.view.group); w.view.dispose?.(); }
    this.g.top.remove(this.d.group);
    this.d.group.traverse(o => { o.geometry?.dispose?.(); });
    this.g.table.mat.visible = true;
    this.g.ui.remove(this.panel);
  }
}
// one line of text, shrunk until it fits a width
function fit(x, text, px, py, maxW) {
  const f = x.font; let size = parseInt(/(\d+)px/.exec(f)[1]);
  while (size > 11 && x.measureText(text).width > maxW) { size--; x.font = f.replace(/\d+px/, size + 'px'); }
  x.fillText(text, px, py); x.font = f;
}
void THREE; void AFFINITIES; void clamp;

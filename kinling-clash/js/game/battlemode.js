// A battle on the table: against a bot coach, or against a wild kinling you found while exploring (then you can catch it).
//
// Your hands, in a battle:
//   point at the table + trigger   send your kinling there (it holds that spot: behind a rock, in a pool, on the spirit pad)
//   point at the rival + trigger   chase it again (or point at your own kinling)
//   A / B (right), X (left)        call its moves, aimed where you point (or at the rival)
//   grip on a charm in your tray   pick it up; throw it on the table to swap that kinling in
//   wild battles: throw a bond charm (right tray) at the wild kinling, then the TETHER TUG: hold the trigger and draw
//   your hand back when it rests, give when it tugs. Keep the tension in the green band.
//   Y (left)                       give up / leave
import { THREE, V3, rrect, FONT, clamp } from '../core/util.js';
import { Panel, MENU, btn, wrap } from '../core/ui.js';
import { AFFINITIES, RARITY } from '../data/affinities.js';
import { BY_SPECIES } from '../data/roster.js';
import { BY_BIOME } from '../data/biomes.js';
import { Battle, TICK } from '../sim/battle.js';
import { Coach } from '../sim/ai.js';
import { Tug, CHARMS, TUG, fleeChance } from '../sim/capture.js';
import { gainXp, xpFor, displayName, statsOf } from '../sim/kinling.js';
import { rewards } from '../sim/wild.js';
import { TABLE } from '../sim/arena.js';
import { buildArena } from '../view/world.js';
import { BattleView } from './battleview.js';
import { CoachConsole } from './console.js';
import { CharmTray } from './charms.js';

export class BattleMode {
  // opts: { rival: { name, party }, level, biome, layout, wild: kinling (wild battle), onEnd(result) }
  constructor(game, opts) {
    this.g = game; this.o = opts; this.save = game.save;
    const coach = this.save.coach, party = this.save.partyKin();
    this.biome = BY_BIOME[opts.biome] || BY_BIOME.glade; this.biomeLight = this.biome;
    this.arena = buildArena(opts.layout || this.biome.arena, this.biome);
    game.top.add(this.arena.group);
    this.root = new THREE.Group(); this.root.position.y = this.arena.groundY || 0.02; game.top.add(this.root);
    this.seed = (Date.now() & 0x7fffffff) || 1;
    this.b = new Battle({
      seed: this.seed, layout: opts.layout || this.biome.arena, night: this.biome.night, wild: !!opts.wild,
      sides: [{ name: coach.name, coach: 'player', party }, opts.wild ? { name: 'Wild', coach: 'wild', party: [opts.wild] } : { name: opts.rival.name, coach: 'ai', party: opts.rival.party }],
    });
    this.ai = new Coach(this.b, 1, opts.wild ? 'wild' : opts.level || 'trainer', this.seed + 1);
    this.view = new BattleView(game, this.b, this.root);
    this.console = new CoachConsole(game, this.b, game.top, { onSwap: i => this.swap(i) });
    this.tray = new CharmTray(game, game.top, { onLand: (c, x, z) => this._landed(c, x, z) });
    this.tray.setParty(party, this.b.sides[0].hp);
    if (opts.wild) this.tray.setBond(coach.charms);
    this.acc = 0; this.tug = null; this.result = null; this.endPanel = null; this.lastHp = '';
    if (opts.wild) { coach.seen[opts.wild.species] = true; this.save.save(); }
    // the bond charm button (wild battles, for players without a headset or who prefer pointing)
    if (opts.wild) {
      this.capBtn = new Panel(game.ui, 0.3, 0.1, (x, pn) => {
        const c = this.save.coach;
        const kind = ['bond', 'kindred', 'star'].find(k => c.charms[k] > 0);
        btn(x, pn, 'cap', kind ? `Throw ${CHARMS[kind].name}` : 'No charms', 0, 0, pn.cw, pn.ch, () => this.throwBond(kind), { enabled: !!kind && this.b.state === 'fight', color: CHARMS[kind || 'bond'].color, on: true, size: 0.34, sub: kind ? `F · ${c.charms.bond}/${c.charms.kindred}/${c.charms.star} left` : null });
      }, { px: 900 });
      this.capBtn.mesh.position.set(0.72, 0.09, TABLE.d / 2 - 0.05); this.capBtn.mesh.rotation.x = -1.0;
      game.top.add(this.capBtn.mesh); game.ui.add(this.capBtn);
    }
    game.sfx('send');
  }

  // ------------------------------------------------------------------ commands from your hands
  useMove(slot) {
    if (this.b.state !== 'fight') return;
    const u = this.b.unit(0); if (!u) return;
    let aim = null;
    const h = this.g.input.hands[1];
    const p = h.connected ? this.g.tablePoint(h) : null;
    if (p && Math.abs(p.x) < 1.2 && Math.abs(p.z) < 0.55) aim = { x: p.x, z: p.z };
    this.b.command(0, { type: 'use', slot, ...(aim || {}) });
  }
  swap(i, at = null) {
    const s = this.b.sides[0];
    if (s.unit) this.b.command(0, { type: 'swap', idx: i, ...(at || {}) });
    else this.b.command(0, { type: 'send', idx: i, ...(at || {}) });
  }
  throwBond(kind) {
    if (!kind || this.b.state !== 'fight') return;
    const w = this.b.unit(1); if (!w) return;
    const c = this.tray.charms.find(ch => ch.kind === 'bond' && ch.data.charm === kind);
    // aim where it will be when the charm lands
    if (c) this.tray.lob(c, w.x + (w.moving ? w.fx * w.speed() * 0.6 : 0), w.z + (w.moving ? w.fz * w.speed() * 0.6 : 0), 0.6);
  }
  _landed(charm, x, z) {
    if (this.b.state !== 'fight') return false;
    if (charm.kind === 'party') {
      // a party charm on your half sends that kinling there
      if (z < 0.05) { this.g.fx.text('throw it on your half', new V3(x, 0.06, z), { size: 0.016 }); return false; }
      const s = this.b.sides[0];
      if (s.unit && s.unit.idx === charm.data.idx) { this.b.command(0, { type: 'go', x, z }); return true; }
      this.swap(charm.data.idx, { x, z });
      return true;
    }
    if (charm.kind === 'bond' && this.o.wild) {
      const w = this.b.unit(1);
      if (!w || Math.hypot(w.x - x, w.z - z) > w.r + 0.14) return false;
      const coach = this.save.coach;
      if (!(coach.charms[charm.data.charm] > 0)) return false;
      coach.charms[charm.data.charm]--; this.save.save();
      this.tray.setBond(coach.charms);
      this._startTug(charm.data.charm, charm.thrownBy || this.g.input.hands[1]);
      return true;
    }
    return false;
  }
  _startTug(kind, hand) {
    const w = this.b.beginCapture(); if (!w) return;
    const slowed = w.has('soak') || w.has('chill') || w.has('root') || w.has('jolt');
    this.tug = { t: new Tug({ wild: w.ind, hpFrac: w.hp / w.maxHp, slowed, charm: kind, seed: this.seed + 7 }), hand, anchor: null, at: new V3(w.x, 0.05, w.z), kind, pulseT: 0 };
    // the thread and the meter
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.tug.line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: CHARMS[kind].color, transparent: true, opacity: 0.9 }));
    this.tug.line.frustumCulled = false; this.g.scene.add(this.tug.line);
    this.tug.meter = new Panel(this.g.ui, 0.34, 0.2, (x, pn) => this._drawMeter(x, pn), { px: 800 });
    this.tug.meter.mesh.position.set(clamp(w.x, -0.9, 0.9), 0.24, Math.min(0.2, w.z + 0.28)); this.tug.meter.mesh.rotation.x = -0.35; this.root.add(this.tug.meter.mesh);
    this.g.sfx('snap', null, 0.2);
  }
  _drawMeter(x, pn) {
    const T = this.tug?.t; if (!T) return;
    const W = pn.cw, H = pn.ch, cx = W / 2, cy = H * 0.86, R = H * 0.68;
    x.fillStyle = 'rgba(20,22,34,0.85)'; rrect(x, 0, 0, W, H, 30); x.fill();
    const ang = v => Math.PI + clamp(v, 0, 1) * Math.PI;
    x.lineWidth = 26; x.lineCap = 'butt';
    x.strokeStyle = '#3a3f58'; x.beginPath(); x.arc(cx, cy, R, Math.PI, 2 * Math.PI); x.stroke();
    x.strokeStyle = '#ff6a5a'; x.beginPath(); x.arc(cx, cy, R, ang(TUG.snapAt), 2 * Math.PI); x.stroke();
    x.strokeStyle = T.inBand ? '#7af09a' : '#4ab06a'; x.beginPath(); x.arc(cx, cy, R, ang(T.lo), ang(T.hi)); x.stroke();
    // needle
    const a = ang(T.tension); x.strokeStyle = '#ffffff'; x.lineWidth = 8; x.lineCap = 'round';
    x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * (R + 18), cy + Math.sin(a) * (R + 18)); x.stroke();
    // progress
    x.fillStyle = '#2a3048'; rrect(x, 40, 22, W - 80, 22, 11); x.fill();
    x.fillStyle = CHARMS[this.tug.kind].color; rrect(x, 40, 22, Math.max(14, (W - 80) * clamp(T.progress, 0, 1)), 22, 11); x.fill();
    x.fillStyle = '#ffffff'; x.font = `700 26px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(T.tension > T.hi ? 'Give!' : T.tension < T.lo ? 'Pull!' : 'Hold it there', cx, cy - 40);
  }
  _tugFrame(dt) {
    const T = this.tug, h = T.hand, xr = this.g.renderer.xr.isPresenting || this.g.scripted;
    // how hard you pull: VR = how far your hand has drawn back since you squeezed; PC = drag the mouse down
    let pull = 0;
    if (xr) {
      const held = h.trigger > 0.5 || h.grip > 0.5;
      const p = this.g.top.worldToLocal(h.pos.clone());
      if (held && !T.anchor) T.anchor = p.clone();
      if (!held) T.anchor = null;
      if (T.anchor) { const back = (p.z - T.anchor.z) + (p.y - T.anchor.y) * 0.5; pull = clamp(back / TUG.handPull, 0, 1); }
    } else {
      const dk = this.g.dk;
      if (dk.down && T.anchorY == null) T.anchorY = dk.py;
      if (!dk.down) T.anchorY = null;
      if (T.anchorY != null) pull = clamp((dk.py - T.anchorY) / 160, 0, 1);
    }
    const state = T.t.update(dt, pull);
    // feel it: the thread buzzes harder the tighter it is, and thumps when it tugs
    T.pulseT -= dt;
    if (T.pulseT <= 0) { T.pulseT = 0.08; h.pulse(clamp(T.t.tension, 0.05, 1) * 0.7, 40); if (T.t.tension > T.t.hi) this.g.sfx('tug', T.at, T.t.tension); }
    const a = this.root.localToWorld(T.at.clone()), b = xr ? h.pos : this.g.camera.getWorldPosition(new V3()).add(new V3(0, -0.25, 0));
    const pos = T.line.geometry.attributes.position; pos.setXYZ(0, a.x, a.y, a.z); pos.setXYZ(1, b.x, b.y, b.z); pos.needsUpdate = true;
    T.line.material.color.set(T.t.tension > TUG.snapAt ? '#ff6a5a' : T.t.inBand ? '#7af09a' : CHARMS[T.kind].color);
    T.meter.redraw();
    if (state !== 'tugging') this._endTug(state);
  }
  _endTug(state) {
    const T = this.tug, w = this.b.unit(1);
    this.g.scene.remove(T.line); T.line.geometry.dispose(); T.line.material.dispose();
    this.g.ui.remove(T.meter); this.root.remove(T.meter.mesh);
    this.tug = null;
    if (state === 'caught') {
      this.g.sfx('caught'); this.g.fx.sparks(new V3(w.x, 0.08, w.z), '#ffe066', 40, { speed: 0.4, up: 0.8 });
      this.b.endCapture(true);
    } else {
      this.g.sfx('snap');
      this.g.fx.text(state === 'snapped' ? 'The charm cracked!' : 'It slipped free!', new V3(w.x, 0.2, w.z), { color: '#ff9a8a', size: 0.03, life: 1.6 });
      const flee = this.b.r() < fleeChance(w.ind.species);
      this.b.endCapture(false, flee);
      if (flee) this.g.fx.text('...and it ran off', new V3(w.x, 0.14, w.z), { color: '#c8c8d8', size: 0.026, life: 2 });
    }
  }

  // ------------------------------------------------------------------ the frame
  update(dt) {
    const g = this.g, b = this.b;
    if (this.tug) this._tugFrame(dt);
    else if (b.state === 'fight') this._hands();
    // fixed 30 Hz battle steps
    this.acc = Math.min(this.acc + dt, 0.25);
    // KC.autoCoach = true lets a bot coach your side too (testing on a PC)
    if (g.autoCoach && !this.ai0) this.ai0 = new Coach(b, 0, 'trainer', this.seed + 2);
    while (this.acc >= TICK) { this.acc -= TICK; if (b.state === 'fight') { this.ai.update(TICK); if (g.autoCoach) this.ai0.update(TICK); } b.step(); }
    this.view.update(dt);
    this.arena.update(dt);
    this.console.update(dt);
    this.tray.update(dt);
    const hpKey = b.sides[0].hp.join();
    if (hpKey !== this.lastHp) { this.lastHp = hpKey; this.tray.setHp(b.sides[0].hp.map((h, i) => b.sides[0].unit?.idx === i ? b.sides[0].unit.hp : h)); }
    this.capBtn?.redraw();
    if (b.state === 'over' && !this.endPanel) this._finish();
  }
  _hands() {
    const g = this.g, b = this.b, H = g.input.hands;
    const me = b.unit(0), foe = b.unit(1);
    const units = [me, foe].filter(Boolean).map(u => ({ x: u.x, z: u.z, r: u.r, h: 0.12, u }));
    let aimShown = null;
    for (const h of H) {
      if (!h.connected || h.held) continue;
      const p = g.tablePoint(h);
      if (p && Math.abs(p.x) < 1.2 && Math.abs(p.z) < 0.55 && h.index === 1) aimShown = p;
      if (h.down('trigger') && !g.ui.hits[h.index]) {
        const hit = g.pointedAt(h, units);
        if (hit) { b.command(0, { type: 'chase' }); g.fx.ring(new V3(hit.x, 0, hit.z), '#ff8a7a', 0.08, { life: 0.4 }); g.sfx('ui'); }
        else if (p && Math.abs(p.x) < 1.2 && Math.abs(p.z) < 0.55) { b.command(0, { type: 'go', x: p.x, z: p.z }); g.fx.ring(new V3(p.x, 0, p.z), '#5ad0ff', 0.05, { life: 0.35 }); g.sfx('ui'); }
      }
    }
    // A, B on the right hand; X on the left (Y = leave)
    if (H[1].down('a')) this.useMove(1);
    if (H[1].down('b')) this.useMove(2);
    if (H[0].down('a')) this.useMove(3);
    if (H[0].down('b')) this._leaveAsk();
    this.view.showAim(aimShown);
    void me; void foe;
  }
  onKey(k) { if (k === 'f' && this.o.wild) { const c = this.save.coach; this.throwBond(['bond', 'kindred', 'star'].find(x => c.charms[x] > 0)); } if (k === 'z' || k === 'x' || k === 'c') this.swap('zxc'.indexOf(k)); }
  back() { this._leaveAsk(); }
  _leaveAsk() { if (this.b.state === 'over') return this._close(); if (this._leaving) { this.b.command(0, { type: 'forfeit' }); return; } this._leaving = true; this.g.fx.text(this.o.wild ? 'Press again to walk away' : 'Press again to give up', new V3(0, 0.25, 0.3), { size: 0.03, life: 2 }); setTimeout(() => this._leaving = false, 2500); }
  onNeedSend(side) { if (side === 0) this.g.fx.text('Throw your next charm!', new V3(0, 0.22, 0.3), { color: '#7ad8ff', size: 0.03, life: 2.5 }); }

  // ------------------------------------------------------------------ the end
  _finish() {
    const b = this.b, r = b.results(), coach = this.save.coach, won = r.winner === 0;
    this.g.fx.clear();
    const party = this.save.partyKin();
    const foeLevels = b.sides[1].party.map(k => k.level);
    const lines = [];
    // xp: split between the kinlings that are still standing (fainted ones get a third)
    const xp = b.sides[1].party.reduce((a, k, i) => a + (b.sides[1].hp[i] <= 0 || r.caught ? xpFor(k.level, BY_SPECIES[k.species].rarity) : 0), 0);
    if (xp > 0) party.forEach((k, i) => {
      const share = Math.round(xp / party.length * (r.hp[0][i] > 0 ? 1 : 0.33));
      const res = gainXp(k, share);
      k.bond = Math.min(100, (k.bond || 0) + 2); k.battles = (k.battles || 0) + 1; if (won) k.wins = (k.wins || 0) + 1;
      lines.push(`${displayName(k)} +${share} xp${res.levels ? `, now level ${k.level}!` : ''}${res.learned.length ? ` Learned ${res.learned.join(', ')}.` : ''}`);
    });
    if (!this.o.wild) { if (won) coach.record.wins++; else if (r.winner === 1) coach.record.losses++; }
    const rw = rewards({ wild: !!this.o.wild, foeLevels, won });
    coach.glints += rw.glints; for (const [k, n] of Object.entries(rw.charms)) coach.charms[k] += n;
    lines.push(`+${rw.glints} glints${Object.keys(rw.charms).length ? `, +${rw.charms.bond} bond charms` : ''}`);
    let headline = won ? 'You win!' : r.winner === 1 ? 'You lost this one' : 'A draw';
    if (r.caught) {
      const k = r.caught; k.xp = 0;
      this.save.addCaught(k, this.biome.id);
      headline = `Caught ${BY_SPECIES[k.species].name}!`;
      lines.unshift(`${RARITY[BY_SPECIES[k.species].rarity].name} · Lv ${k.level}${k.gilded ? ' · GILDED!' : ''} · ${coach.party.includes(k.uid) ? 'joined your party' : 'went to your satchel'}`);
    } else if (r.reason === 'fled') headline = 'It got away';
    else if (this.o.wild && won) headline = 'The wild one fainted';
    this.save.save();
    this.g.sfx(won ? 'win' : 'lose');
    this.endLines = lines; this.headline = headline;
    this.endPanel = new Panel(this.g.ui, 0.9, 0.5, (x, pn) => {
      x.fillStyle = 'rgba(24,28,42,0.96)'; rrect(x, 0, 0, pn.cw, pn.ch, 30); x.fill();
      x.lineWidth = 6; x.strokeStyle = won || r.caught ? '#e8c46a' : '#4a5578'; x.stroke();
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = '#ffe9a8'; x.font = `700 46px ${FONT}`; x.fillText(this.headline, pn.cw / 2, 56);
      x.fillStyle = MENU.text; x.font = `500 22px ${FONT}`;
      let y = 110; for (const l of this.endLines.slice(0, 6)) { y = wrap(x, l, pn.cw / 2, y, pn.cw - 60, 28) + 4; }
      btn(x, pn, 'ok', 'Continue', pn.cw / 2 - 150, pn.ch - 84, 300, 64, () => this._close(), { on: true, color: MENU.teal, size: 0.42 });
    }, { px: 700 });
    this.endPanel.mesh.position.set(0, 0.35, -0.1); this.endPanel.mesh.rotation.x = -0.25;
    this.g.top.add(this.endPanel.mesh); this.g.ui.add(this.endPanel);
  }
  _close() { const end = this.o.onEnd; if (end) end(this.b.results()); else this.g.goHome(); }

  dispose() {
    if (this.tug) { this.g.scene.remove(this.tug.line); this.g.ui.remove(this.tug.meter); }
    this.view.dispose(); this.console.dispose(); this.tray.dispose();
    for (const p of [this.capBtn, this.endPanel]) if (p) { this.g.ui.remove(p); p.mesh.parent?.remove(p.mesh); }
    this.g.top.remove(this.arena.group, this.root);
    this.arena.group.traverse(o => { o.geometry?.dispose?.(); });
  }
}
void AFFINITIES; void statsOf;

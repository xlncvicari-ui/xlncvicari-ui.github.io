// Home: the island with your party standing on it, and the coach's board on the far edge (the menus).
// A brand-new coach first picks a kinling from three drawn just for them.
import { THREE, V3, rrect, FONT, clamp, rng } from '../core/util.js';
import { Panel, MENU, btn, wrap } from '../core/ui.js';
import { AFFINITIES, RARITY, mult, AFF_IDS } from '../data/affinities.js';
import { SPECIES, BY_SPECIES, TALENTS, QUIRKS, STAT_NAMES } from '../data/roster.js';
import { MOVES, moveLine } from '../data/moves.js';
import { BIOMES } from '../data/biomes.js';
import { CHARMS } from '../sim/capture.js';
import { makeKinling, statsOf, displayName, sparkGrade, xpToNext, STATS } from '../sim/kinling.js';
import { biomeOdds } from '../sim/wild.js';
import { TABLE } from '../sim/arena.js';
import { kinView } from '../view/kinview.js';

export const PRICES = { bond: 20, kindred: 60, star: 250 };
const RIVALS = ['Marisol', 'Tobin', 'Odessa', 'Kip', 'Juniper', 'Ravi', 'Ines', 'Bram', 'Noor', 'Theo', 'Wren', 'Soren'];
export const LEVELS = { rookie: { name: 'Rookie coach', n: 2, dl: -2, rare: 0 }, trainer: { name: 'Trainer', n: 3, dl: 0, rare: 0.15 }, champion: { name: 'Champion', n: 3, dl: 3, rare: 0.45 } };

// A bot coach's party for a level, built round your party's level.
export function rivalParty(level, partyLevel, seed = Date.now()) {
  const r = rng(seed), L = LEVELS[level];
  const pool = SPECIES.filter(s => s.rarity !== 'mythic' && (s.rarity === 'common' || s.rarity === 'uncommon' || r() < L.rare));
  const picks = [];
  while (picks.length < L.n) { const s = pool[Math.floor(r() * pool.length)]; if (!picks.some(p => p.aff === s.aff)) picks.push(s); }
  return { name: RIVALS[Math.floor(r() * RIVALS.length)] + ', ' + L.name, party: picks.map(s => makeKinling(s.id, { level: Math.max(3, partyLevel + L.dl + Math.round(r() * 2 - 1)), r })) };
}
// Places open as your field guide fills: three more species caught opens the next ring of places.
export function placeOpen(coach, b) { return Object.keys(coach.caught).length >= (b.unlock || 0) * 3; }

export class HomeMode {
  constructor(game, { page = null } = {}) {
    this.g = game; this.save = game.save; this.views = []; this.sel = null; this.pageN = 0; this.confirm = null;
    this.page = page || (this.save.coach.started ? 'main' : 'starter');
    if (this.page === 'starter') this.starters = this.save.starterChoices();
    this.panel = new Panel(game.ui, 1.36, 0.78, (x, pn) => this.draw(x, pn), { px: 700 });
    this.panel.mesh.position.set(0, 0.45, -TABLE.d / 2 + 0.05);
    this.panel.mesh.rotation.x = -0.12;
    game.top.add(this.panel.mesh); game.ui.add(this.panel);
    this._stage();
  }
  // Kinlings standing on the table: the starters, the one you are looking at, or your party.
  _stage() {
    for (const v of this.views) { this.g.top.remove(v.view.group); v.view.dispose?.(); }
    this.views = [];
    let list = [];
    if (this.page === 'starter') list = this.starters.map((k, i) => ({ k, x: -0.5 + i * 0.5, z: 0.05, s: 1 }));
    else if (this.page === 'kin' && this.sel) list = [{ k: this.sel, x: 0, z: 0.1, s: 1.4 }];
    else list = this.save.partyKin().map((k, i, a) => ({ k, x: (i - (a.length - 1) / 2) * 0.42, z: 0.12, s: 1 }));
    for (const it of list) {
      const view = kinView(it.k);
      view.group.position.set(it.x, 0.02, it.z); view.group.scale.setScalar(it.s); view.group.rotation.y = 0;
      this.g.top.add(view.group); view.setState('idle');
      this.views.push({ ...it, view, t: Math.random() * 5 });
    }
  }
  go(page) { this.page = page; this.pageN = 0; this.confirm = null; this._stage(); this.panel.redraw(); }
  back() { if (this.page === 'kin') this.go('satchel'); else if (this.page !== 'main' && this.page !== 'starter') this.go('main'); }
  update(dt) {
    for (const v of this.views) {
      v.t += dt; v.view.update(dt);
      if (v.t > 4) { v.t = 0; v.view.setState(Math.random() < 0.5 ? 'happy' : 'idle'); }
      const cam = this.g.camera.getWorldPosition(new V3()); const lp = this.g.top.worldToLocal(cam);
      const want = Math.atan2(lp.x - v.x, lp.z - v.z); let d = want - v.view.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
      v.view.group.rotation.y += d * Math.min(1, dt * 3);
    }
    // point at a starter on the table and pull the trigger to pick it
    if (this.page === 'starter') {
      for (const h of this.g.input.hands) {
        if (!h.down('trigger')) continue;
        const hit = this.g.pointedAt(h, this.views.map(v => ({ x: v.x, z: v.z, r: 0.08, h: 0.2, v })));
        if (hit) this._pick(hit.v.k);
      }
    }
  }
  _pick(k) { this.save.takeStarter(k); this.g.sfx('caught'); this.g.fx.sparks(new V3(0, 0.1, 0.05), '#ffe066', 30, { speed: 0.4 }); this.go('main'); }
  onKey(k) { if (k === 'backspace') this.back(); }

  // ------------------------------------------------------------------ the board
  draw(x, pn) {
    const W = pn.cw, H = pn.ch, c = this.save.coach;
    x.fillStyle = 'rgba(24,28,42,0.96)'; rrect(x, 0, 0, W, H, 34); x.fill();
    x.lineWidth = 6; x.strokeStyle = '#4a5578'; rrect(x, 3, 3, W - 6, H - 6, 32); x.stroke();
    x.textBaseline = 'middle';
    const title = (t, sub) => { x.textAlign = 'left'; x.fillStyle = '#ffe9a8'; x.font = `700 40px ${FONT}`; x.fillText(t, 30, 44); if (sub) { x.fillStyle = MENU.muted; x.font = `500 20px ${FONT}`; x.fillText(sub, 32, 80); } };
    const backBtn = () => btn(x, pn, 'back', 'Back', W - 150, 18, 128, 50, () => this.back(), { size: 0.4 });
    switch (this.page) {
      case 'starter': {
        title('Choose your first kinling', 'Three kinlings came to your table. Point at one and pull the trigger, or press its button.');
        this.starters.forEach((k, i) => {
          const sp = BY_SPECIES[k.species], aff = AFFINITIES[sp.aff], bx = 30 + i * 314, by = 110, bw = 296, bh = 400;
          x.fillStyle = '#252d42'; rrect(x, bx, by, bw, bh, 22); x.fill(); x.lineWidth = 4; x.strokeStyle = aff.color; x.stroke();
          x.textAlign = 'center'; x.fillStyle = aff.glow; x.font = `700 32px ${FONT}`; x.fillText(sp.name, bx + bw / 2, by + 40);
          x.fillStyle = MENU.muted; x.font = `500 19px ${FONT}`; x.fillText(`${aff.name} · ${sp.role}`, bx + bw / 2, by + 74);
          x.fillStyle = MENU.text; x.font = `500 18px ${FONT}`; wrap(x, sp.lore, bx + bw / 2, by + 112, bw - 30, 25);
          x.fillStyle = MENU.muted; x.fillText(`${QUIRKS[k.quirk].name} · ${sparkGrade(k)} sparks`, bx + bw / 2, by + 300);
          btn(x, pn, 'pick' + i, 'Choose', bx + 30, by + bh - 70, bw - 60, 52, () => this._pick(k), { color: aff.color, on: true, size: 0.42 });
        });
        break;
      }
      case 'main': {
        title('Kinling Clash', `${c.name} · ${c.record.wins} wins · ${c.record.caught} caught · ${c.glints} glints · charms ${c.charms.bond}/${c.charms.kindred}/${c.charms.star}`);
        const items = [
          ['Battle a coach', 'Your party against a bot coach', () => this.go('battle'), MENU.amber],
          ['Explore', 'Find and catch wild kinlings', () => this.go('places'), MENU.teal],
          ['Satchel', `${c.kin.length} kinlings · party of ${c.party.length}`, () => this.go('satchel'), MENU.lilac],
          ['Field guide', `${Object.keys(c.caught).length} / ${SPECIES.length} caught`, () => this.go('guide'), MENU.gold],
          ['Charm shop', `${c.glints} glints to spend`, () => this.go('shop'), MENU.rose],
          ['Coaches & settings', 'Players on this headset, sound, table', () => this.go('settings'), '#8a93a8'],
        ];
        items.forEach(([label, sub, fn, col], i) => btn(x, pn, 'mm' + i, label, 30 + (i % 2) * 460, 110 + Math.floor(i / 2) * 120, 440, 104, fn, { color: col, sub, size: 0.36 }));
        x.fillStyle = MENU.muted; x.font = `500 18px ${FONT}`; x.textAlign = 'left';
        x.fillText('In battle: point at the table to send your kinling there, point at the rival to chase it. A, B, X call moves.', 32, 486);
        x.fillText('Grab a charm from your tray (grip) and throw it onto the table to swap in that kinling.', 32, 512);
        break;
      }
      case 'battle': {
        title('Battle a coach', `Your party (level ${this.save.partyLevel()}) against a bot coach. Win glints and charms.`); backBtn();
        Object.entries(LEVELS).forEach(([id, L], i) => btn(x, pn, 'lv' + id, L.name, 30 + i * 306, 120, 290, 130, () => {
          const rival = rivalParty(id, this.save.partyLevel());
          const biome = BIOMES[Math.floor(Math.random() * BIOMES.length)];
          this.g.startBattle({ rival, level: id, biome: biome.id, layout: biome.arena });
        }, { color: [MENU.teal, MENU.amber, MENU.rose][i], sub: [`${L.n} kinlings, a bit weaker`, `${L.n} kinlings, your level`, `${L.n}, +3 levels, rarer`][i], size: 0.34 }));
        x.fillStyle = MENU.text; x.font = `500 20px ${FONT}`; x.textAlign = 'left';
        const p = this.save.partyKin(); x.fillText('Your party: ' + p.map(k => `${displayName(k)} (Lv ${k.level})`).join(', '), 32, 300);
        x.fillStyle = MENU.muted; x.fillText('Change your party in the Satchel.', 32, 332);
        break;
      }
      case 'places': {
        title('Explore', 'Pick a place. It covers the whole table: search the tall grass, challenge what you find, then catch it.'); backBtn();
        BIOMES.forEach((b, i) => {
          const open = placeOpen(c, b);
          btn(x, pn, 'pl' + b.id, open ? b.name : `🔒 ${b.name}`, 30 + (i % 3) * 306, 104 + Math.floor(i / 3) * 104, 290, 92, () => this.g.explore(b.id),
            { enabled: open, color: b.look.accent, sub: open ? b.tag : `catch ${b.unlock * 3} kinds to open`, size: 0.3 });
        });
        break;
      }
      case 'satchel': {
        title('Satchel', 'Your kinlings. ★ = in your party (up to three). Pick one for its card.'); backBtn();
        const per = 12, pages = Math.max(1, Math.ceil(c.kin.length / per)), list = c.kin.slice(this.pageN * per, this.pageN * per + per);
        list.forEach((k, i) => {
          const sp = BY_SPECIES[k.species], inParty = c.party.includes(k.uid);
          btn(x, pn, 'k' + k.uid, `${inParty ? '★ ' : ''}${displayName(k)}`, 30 + (i % 4) * 230, 104 + Math.floor(i / 4) * 112, 216, 100, () => { this.sel = k; this.go('kin'); },
            { color: AFFINITIES[sp.aff].color, sub: `Lv ${k.level} · ${RARITY[sp.rarity].name}${k.gilded ? ' · Gilded' : ''}`, size: 0.28, on: inParty });
        });
        if (pages > 1) { btn(x, pn, 'pp', '◀', 30, 456, 80, 50, () => { this.pageN = (this.pageN + pages - 1) % pages; pn.redraw(); }); btn(x, pn, 'pn', '▶', 120, 456, 80, 50, () => { this.pageN = (this.pageN + 1) % pages; pn.redraw(); }); }
        break;
      }
      case 'kin': {
        const k = this.sel; if (!k) { this.page = 'satchel'; break; }
        const sp = BY_SPECIES[k.species], aff = AFFINITIES[sp.aff], st = statsOf(k), q = QUIRKS[k.quirk], inParty = c.party.includes(k.uid);
        title(`${displayName(k)}${k.gilded ? ' ✦' : ''}`, `${sp.name} · Lv ${k.level} (${k.xp}/${xpToNext(k.level)} xp) · ${aff.name} · ${RARITY[sp.rarity].name} · ${sp.role} · bond ${k.bond}`); backBtn();
        x.textAlign = 'left'; x.font = `500 19px ${FONT}`; x.fillStyle = MENU.text; wrap(x, sp.lore, 32 + 230, 116, 400, 24);
        // stats
        STATS.forEach((s, i) => {
          const y = 116 + i * 36, v = s === 'hp' ? st.maxHp : Math.round(st[s]), max = s === 'hp' ? 260 : 220;
          x.fillStyle = MENU.muted; x.textAlign = 'left'; x.fillText(STAT_NAMES[s], 500, y);
          x.fillStyle = '#343048'; rrect(x, 600, y - 9, 200, 18, 9); x.fill();
          x.fillStyle = q.up === s ? '#ffcf6a' : q.down === s ? '#8aa0d8' : aff.color; rrect(x, 600, y - 9, Math.max(10, 200 * clamp(v / max, 0, 1)), 18, 9); x.fill();
          x.fillStyle = MENU.text; x.fillText(`${v}  ·  spark ${k.spark[s]}`, 812, y);
        });
        x.fillStyle = MENU.text;
        x.fillText(`Quirk: ${q.name}${q.up ? ` (+${STAT_NAMES[q.up]}, -${STAT_NAMES[q.down]})` : ''} · ${sparkGrade(k)} sparks`, 500, 306);
        x.fillText(`Talent: ${TALENTS[sp.talent].name}: ${TALENTS[sp.talent].desc}`, 500, 336);
        k.moves.forEach((id, i) => { const m = MOVES[id]; x.fillStyle = AFFINITIES[m.aff].glow; x.fillText(`${i ? ['A', 'B', 'X'][i - 1] : 'auto'}  ${m.name}`, 500, 372 + i * 28); x.fillStyle = MENU.muted; x.fillText(moveLine(m), 720, 372 + i * 28); });
        btn(x, pn, 'party', inParty ? 'Leave the party' : 'Join the party', 30, 470, 300, 56, () => {
          if (inParty) { if (c.party.length > 1) this.save.setParty(c.party.filter(u => u !== k.uid)); }
          else this.save.setParty([...c.party.slice(-2), k.uid].slice(-3));
          pn.redraw();
        }, { enabled: inParty ? c.party.length > 1 : true, color: MENU.teal, size: 0.36 });
        btn(x, pn, 'rel', this.confirm === k.uid ? 'Really let it go?' : 'Let it go', 344, 470, 260, 56, () => {
          if (this.confirm !== k.uid) { this.confirm = k.uid; pn.redraw(); return; }
          this.save.release(k.uid); this.sel = null; this.go('satchel');
        }, { enabled: c.kin.length > 1, color: MENU.rose, on: this.confirm === k.uid, size: 0.34 });
        btn(x, pn, 'nick', 'Nickname ✎', 618, 470, 260, 56, () => this.g.wrist.editText({ title: `Nickname for ${sp.name} (empty = its kind's name)`, value: k.nick || '', max: 14,
          onDone: v => { k.nick = v.trim() || null; this.save.save(); pn.redraw(); } }), { color: MENU.lilac, size: 0.34 });
        break;
      }
      case 'guide': {
        const g = this.save.guideCount();
        title('Field guide', `${g.caught} caught, ${g.seen} seen, ${g.total} in all. Rarer kinlings live in later places.`); backBtn();
        SPECIES.forEach((sp, i) => {
          const cx = 30 + (i % 6) * 152, cy = 100 + Math.floor(i / 6) * 70, caught = c.caught[sp.id], seen = c.seen[sp.id];
          x.fillStyle = caught ? '#2c3a52' : '#22283a'; rrect(x, cx, cy, 144, 62, 12); x.fill();
          x.lineWidth = 3; x.strokeStyle = caught ? RARITY[sp.rarity].color : '#323a52'; x.stroke();
          x.textAlign = 'center'; x.font = `700 17px ${FONT}`; x.fillStyle = caught ? AFFINITIES[sp.aff].glow : seen ? MENU.muted : '#4a5270';
          x.fillText(caught || seen ? sp.name : '???', cx + 72, cy + 22);
          x.font = `500 14px ${FONT}`; x.fillStyle = MENU.muted; x.fillText(caught ? `${RARITY[sp.rarity].name} · x${caught}` : seen ? 'seen' : `#${i + 1}`, cx + 72, cy + 45);
        });
        break;
      }
      case 'shop': {
        title('Charm shop', `You have ${c.glints} glints. Win battles to earn more.`); backBtn();
        Object.entries(CHARMS).forEach(([id, ch], i) => {
          const price = PRICES[id], can = c.glints >= price;
          btn(x, pn, 'buy' + id, `${ch.name} · ${price}`, 30 + i * 306, 120, 290, 130, () => { if (c.glints < price) return; c.glints -= price; c.charms[id]++; this.save.save(); this.g.sfx('buy'); pn.redraw(); },
            { enabled: can, color: ch.color, sub: `${ch.desc} You have ${c.charms[id]}.`, size: 0.3 });
        });
        break;
      }
      case 'settings': {
        title('Coaches & settings', 'Everyone who plays on this headset has their own kinlings.'); backBtn();
        this.save.data.coaches.forEach((co, i) => btn(x, pn, 'co' + i, co.name, 30 + (i % 4) * 230, 110, 216, 80, () => { this.save.setActive(i); this.go(this.save.coach.started ? 'main' : 'starter'); if (!this.save.coach.started) { this.starters = this.save.starterChoices(); this._stage(); } },
          { on: i === this.save.data.active, color: co.color, sub: `${co.kin.length} kinlings`, size: 0.34 }));
        btn(x, pn, 'addco', '+ New coach', 30, 210, 216, 70, () => { const n = this.save.data.coaches.length + 1; this.save.addCoach('Coach ' + n); this.save.setActive(n - 1); this.starters = this.save.starterChoices(); this.go('starter'); }, { size: 0.32 });
        const v = Math.round((this.save.settings.sfx ?? 0.9) * 10);
        btn(x, pn, 'vd', 'Sound −', 30, 310, 160, 64, () => { this.save.settings.sfx = clamp((v - 1) / 10, 0, 1); this.g.audio.setVolume('sfx', this.save.settings.sfx); this.save.save(); pn.redraw(); }, { size: 0.34 });
        btn(x, pn, 'vu', 'Sound +', 200, 310, 160, 64, () => { this.save.settings.sfx = clamp((v + 1) / 10, 0, 1); this.g.audio.setVolume('sfx', this.save.settings.sfx); this.save.save(); this.g.sfx('ui'); pn.redraw(); }, { size: 0.34 });
        x.fillStyle = MENU.text; x.font = `500 22px ${FONT}`; x.textAlign = 'left'; x.fillText(`sound ${v * 10}%`, 380, 342);
        if (this.g.xrKind === 'mr') btn(x, pn, 'place', 'Move the board', 30, 400, 300, 64, () => this.g.startPlacing(), { color: MENU.teal, size: 0.34 });
        if (this.g.xrKind === 'vr') btn(x, pn, 'recenter', 'Stand at the table', 30, 400, 300, 64, () => this.g.recenter(), { color: MENU.teal, size: 0.34 });
        x.fillStyle = MENU.muted; x.font = `500 17px ${FONT}`; x.fillText('Names: type them on the 2D page before you put the headset on.', 32, 500);
        break;
      }
    }
  }
  dispose() {
    for (const v of this.views) { this.g.top.remove(v.view.group); v.view.dispose?.(); }
    this.g.ui.remove(this.panel); this.panel.mat?.dispose(); this.panel.tex?.dispose();
  }
}
void mult; void AFF_IDS; void biomeOdds; void THREE;

// Players on this headset: names, look, tickets, prizes owned and worn, settings, stats. Saved on the device under this
// app's own key. Several people can share one headset (each keeps their own everything).
import { SAVE_KEY, DEFAULT_SETTINGS, GLOBAL_DEFAULTS, NAME_A, NAME_B, TITLES, SELL_BACK } from './data.js';
import { FREE, DEFAULT_LOOK, BY_ID, SKINS, COLORS, CATALOG } from './cosmetics.js';

const store = typeof localStorage !== 'undefined' ? localStorage : { getItem: () => null, setItem() { } };
const uid = () => Math.random().toString(36).slice(2, 9);

export function newPlayer(name) {
  const r = Math.random;
  return {
    id: uid(),
    name: name || `${NAME_A[Math.floor(r() * NAME_A.length)]} ${NAME_B[Math.floor(r() * NAME_B.length)]}`,
    skin: SKINS[Math.floor(r() * SKINS.length)],
    color: COLORS[Math.floor(r() * COLORS.length)],
    tickets: 0, ticketsEver: 0,
    owned: [...FREE],
    look: { ...DEFAULT_LOOK },
    title: 'newcomer',
    settings: { ...DEFAULT_SETTINGS },
    stats: { rounds: 0, booths: {}, aces: 0, best9: 0, best18: 0, mostAcesInRound: 0, turns: 0 },
    created: Date.now(),
  };
}

export class Profiles {
  constructor() {
    this.data = this.load();
  }
  load() {
    let d = null;
    try { d = JSON.parse(store.getItem(SAVE_KEY) || 'null'); } catch { d = null; }
    if (!d || !Array.isArray(d.players)) d = { players: [], active: [], global: { ...GLOBAL_DEFAULTS } };
    d.global = { ...GLOBAL_DEFAULTS, ...(d.global || {}) };
    for (const p of d.players) {           // fill fields added in later versions
      const f = newPlayer(p.name);
      for (const k of Object.keys(f)) if (p[k] === undefined) p[k] = f[k];
      p.settings = { ...DEFAULT_SETTINGS, ...p.settings };
      if ((p.settings.v || 0) < 2) { p.settings.assist = 'off'; p.settings.height = 'auto'; p.settings.move = 'walk'; p.settings.v = 2; }   // 2026-12-07 defaults
      if (p.settings.v < 3) { if (p.settings.hand !== 'left') p.settings.hand = 'auto'; p.settings.v = 3; }   // 2026-12-09: Hand Auto
      p.look = { ...DEFAULT_LOOK, ...p.look };
      p.stats = { ...f.stats, ...p.stats };
      for (const id of FREE) if (!p.owned.includes(id)) p.owned.push(id);
    }
    if (!d.players.length) d.players.push(newPlayer());
    if (!d.active?.length) d.active = [d.players[0].id];
    d.active = d.active.filter(id => d.players.some(p => p.id === id));
    if (!d.active.length) d.active = [d.players[0].id];
    return d;
  }
  save() { try { store.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch { } }

  get all() { return this.data.players; }
  get global() { return this.data.global; }
  get active() { return this.data.active.map(id => this.byId(id)).filter(Boolean); }
  byId(id) { return this.data.players.find(p => p.id === id); }
  setActive(ids) { this.data.active = ids.filter(id => this.byId(id)); if (!this.data.active.length) this.data.active = [this.all[0].id]; this.save(); }
  add(name) { const p = newPlayer(name); this.data.players.push(p); this.save(); return p; }
  remove(id) {
    if (this.all.length <= 1) return false;
    this.data.players = this.all.filter(p => p.id !== id);
    this.data.active = this.data.active.filter(a => a !== id);
    if (!this.data.active.length) this.data.active = [this.all[0].id];
    this.save(); return true;
  }
  rename(id, name) { const p = this.byId(id); if (p && name?.trim()) { p.name = name.trim().slice(0, 18); this.save(); } }

  // ---- tickets and prizes
  earn(p, n, why = '') { n = Math.max(0, Math.round(n)); p.tickets += n; p.ticketsEver += n; this.save(); return n; }
  owns(p, id) { return p.owned.includes(id); }
  canBuy(p, id) { const it = BY_ID[id]; return it && !it.found && !this.owns(p, id) && p.tickets >= it.price; }   // found prizes are found, never bought
  buy(p, id) {
    const it = BY_ID[id];
    if (!this.canBuy(p, id)) return false;
    p.tickets -= it.price; p.owned.push(id); p.look[it.cat] = id;
    this.save(); return true;
  }
  // a bet: the stake leaves your tickets now (and comes back if the turn is cancelled)
  stake(p, n) { n = Math.max(0, Math.round(n)); if (p.tickets < n) return false; p.tickets -= n; this.save(); return true; }
  refund(p, n) { p.tickets += Math.max(0, Math.round(n)); this.save(); }
  sellPrice(id) { const it = BY_ID[id]; return it && !it.found && !it.free && it.price > 0 ? Math.floor(it.price * SELL_BACK) : 0; }
  sellBack(p, id) {
    const it = BY_ID[id], n = this.sellPrice(id);
    if (!n || !this.owns(p, id)) return 0;
    p.owned = p.owned.filter(x => x !== id); p.tickets += n;
    if (p.look[it.cat] === id) p.look[it.cat] = (CATALOG.find(c => c.cat === it.cat && c.free) || {}).id || null;
    this.save(); return n;
  }
  wear(p, id) { const it = BY_ID[id]; if (it && this.owns(p, id)) { p.look[it.cat] = id; this.save(); return true; } return false; }

  // ---- stats and titles
  recordTurn(p, result) {
    const s = p.stats, b = s.booths[result.booth] || (s.booths[result.booth] = { best: 0, plays: 0, aces: 0 });
    b.plays++; b.best = Math.max(b.best, result.points); if (result.ace) { b.aces++; s.aces++; }
    s.turns++;
    this.save();
  }
  recordRound(p, size, total, aces) {
    const s = p.stats;
    s.rounds++;
    if (size === 9) s.best9 = Math.max(s.best9, total);
    if (size === 18) s.best18 = Math.max(s.best18, total);
    s.mostAcesInRound = Math.max(s.mostAcesInRound, aces);
    this.save();
    return this.newTitles(p);
  }
  titlesOf(p) { return TITLES.filter(t => t.test(p.stats)); }
  newTitles(p) {
    p.seenTitles = p.seenTitles || ['newcomer'];
    const fresh = this.titlesOf(p).filter(t => !p.seenTitles.includes(t.id));
    for (const t of fresh) p.seenTitles.push(t.id);
    if (fresh.length) { p.title = fresh[fresh.length - 1].id; this.save(); }
    return fresh;
  }
  titleName(p) { return (TITLES.find(t => t.id === p.title) || TITLES[0]).name; }
}

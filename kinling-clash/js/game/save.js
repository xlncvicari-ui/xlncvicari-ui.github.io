// Everything a coach owns, kept on this headset under this game's own storage key (never shared with another app).
// Several coaches can share one headset. Each has: their kinlings (the satchel), a party of up to three, charms,
// glints (coins), the field guide (species seen / caught), places unlocked, and a record.
// Online play later sends a coach's party only (never the whole save).
import { makeKinling } from '../sim/kinling.js';
import { SPECIES, BY_SPECIES } from '../data/roster.js';
import { AFF_IDS } from '../data/affinities.js';
import { rng } from '../sim/rng.js';

const KEY = 'kinling-clash-v1';
const COLORS = ['#5ad0ff', '#7ad8c8', '#c47aff', '#ffb347', '#ff8a8a', '#b6f08a'];
// A coach's look (the wrist menu's Look tab): team color (your rings, flag, gloves, console), glove style, emblem.
export const DEFAULT_LOOK = { color: '#5ad0ff', glove: 'band', emblem: 'paw' };
export const DEFAULT_SETTINGS = { sfx: 0.9, music: 0.5, mode: 'mr', wrist: 'left', tableLift: 0, hints: true };

function newCoach(name, i) {
  return { id: 'c' + Date.now().toString(36) + i, name, color: COLORS[i % COLORS.length], kin: [], party: [], charms: { bond: 8, kindred: 1, star: 0 },
    glints: 50, seen: {}, caught: {}, unlocked: 1, record: { wins: 0, losses: 0, caught: 0 }, started: false, hand: 'right',
    look: { ...DEFAULT_LOOK, color: COLORS[i % COLORS.length] } };
}

export class Save {
  constructor() {
    this.data = null;
    try { this.data = JSON.parse(globalThis.localStorage?.getItem(KEY) || 'null'); } catch { }
    if (!this.data?.coaches?.length) this.data = { coaches: [newCoach('Coach', 0)], active: 0, settings: { ...DEFAULT_SETTINGS } };
    // saves from before the wrist menu: fill in what is new
    this.data.settings = { ...DEFAULT_SETTINGS, ...this.data.settings };
    for (const c of this.data.coaches) c.look = { ...DEFAULT_LOOK, ...(c.look || {}) };
  }
  get coach() { return this.data.coaches[this.data.active] || this.data.coaches[0]; }
  get settings() { return this.data.settings; }
  save() { try { globalThis.localStorage?.setItem(KEY, JSON.stringify(this.data)); } catch { } }
  addCoach(name) { const c = newCoach(name, this.data.coaches.length); this.data.coaches.push(c); this.save(); return c; }
  setActive(i) { this.data.active = i; this.save(); }

  // A new coach chooses a first kinling from three common eggs of different affinities, drawn for them
  // (not a fixed starter trio: every coach's first three are their own).
  starterChoices(seed = Date.now()) {
    const r = rng(seed), commons = SPECIES.filter(s => s.rarity === 'common' && AFF_IDS.includes(s.aff));
    const picks = [];
    for (const s of r.weighted ? shuffle(commons, r) : commons) { if (picks.length < 3 && !picks.some(p => p.aff === s.aff)) picks.push(s); }
    return picks.map(s => makeKinling(s.id, { level: 5, r }));
  }
  takeStarter(k) {
    const c = this.coach;
    k.caught = { biome: 'home', at: Date.now() };
    c.kin.push(k); c.party = [k.uid]; c.started = true;
    c.seen[k.species] = true; c.caught[k.species] = (c.caught[k.species] || 0) + 1;
    this.save();
  }
  partyKin(c = this.coach) { return c.party.map(uid => c.kin.find(k => k.uid === uid)).filter(Boolean); }
  addCaught(k, biome) {
    const c = this.coach;
    k.caught = { biome, at: Date.now() };
    c.kin.push(k); c.record.caught++;
    c.seen[k.species] = true; c.caught[k.species] = (c.caught[k.species] || 0) + 1;
    if (c.party.length < 3) c.party.push(k.uid);
    this.save();
  }
  setParty(uids) { this.coach.party = uids.slice(0, 3); this.save(); }
  release(uid) { const c = this.coach; if (c.kin.length <= 1) return; c.kin = c.kin.filter(k => k.uid !== uid); c.party = c.party.filter(u => u !== uid); if (!c.party.length) c.party = [c.kin[0].uid]; this.save(); }
  partyLevel() { const p = this.partyKin(); return p.length ? Math.round(p.reduce((a, k) => a + k.level, 0) / p.length) : 5; }
  guideCount() { const c = this.coach; return { seen: Object.keys(c.seen).length, caught: Object.keys(c.caught).length, total: SPECIES.length }; }
}
function shuffle(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
void BY_SPECIES;

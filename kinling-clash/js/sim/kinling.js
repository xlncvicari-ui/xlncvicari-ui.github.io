// One kinling: what makes this one different from every other of its species.
//   level 1-50, xp           sparks: 0-15 per stat, rolled when found (Gilded ones get +3, capped at 15)
//   quirk (+10% / -10%)      tint + scale (size 0.85-1.2: bigger = a little more health, a little slower)
//   moves: the 4 it uses     bond: grows with every battle; at 50+ its basic move recovers 8% faster
// Stats (see statsOf) scale with level so that a 10-level gap is a real edge but not a wall, and a rarer species is
// stronger at the same level (rarity budget in affinities.js). The numbers were tuned with tests/sim.mjs.
import { BY_SPECIES, QUIRKS, QUIRK_IDS, TABLE_SCALE } from '../data/roster.js';
import { RARITY, GILDED_ODDS } from '../data/affinities.js';
import { MOVES } from '../data/moves.js';

const STATS = ['hp', 'pow', 'grd', 'spd', 'foc'];
let uidCounter = 0;

export function makeKinling(speciesId, { level = 5, r = Math.random, gilded = null, quirk = null, nick = null } = {}) {
  const sp = BY_SPECIES[speciesId];
  if (!sp) throw new Error('no species ' + speciesId);
  const R = typeof r === 'function' ? r : Math.random;
  const g = gilded ?? R() < GILDED_ODDS;
  const spark = {};
  for (const s of STATS) spark[s] = Math.min(15, Math.floor(R() * 16) + (g ? 3 : 0));
  const k = {
    uid: Date.now().toString(36) + '-' + (uidCounter++).toString(36) + '-' + Math.floor(R() * 1e6).toString(36),
    species: speciesId,
    nick: nick || null,
    level, xp: 0,
    spark,
    quirk: quirk || QUIRK_IDS[Math.floor(R() * QUIRK_IDS.length)],
    gilded: g,
    tint: Math.round((R() - 0.5) * 24),        // hue nudge in degrees
    scale: +(0.85 + R() * 0.35).toFixed(2),
    moves: movesAt(sp, level),
    bond: 0, wins: 0, battles: 0,
    caught: null,                              // { biome, at } once it is yours
  };
  return k;
}

// The four moves a kinling of this species knows at a level: the species' starting four, with later ones replacing the
// weakest non-basic move as they are learned.
export function movesAt(sp, level) {
  const moves = sp.moves.slice(0, 4);
  for (const [lv, id] of Object.entries(sp.learn || {}).sort((a, b) => a[0] - b[0])) {
    if (level >= +lv && !moves.includes(id)) {
      let worst = 1, wp = Infinity;
      for (let i = 1; i < moves.length; i++) { const p = (MOVES[moves[i]].power || 10) + MOVES[moves[i]].cost * 3; if (p < wp) { wp = p; worst = i; } }
      moves[worst] = id;
    }
  }
  return moves;
}

export function displayName(k) { return k.nick || BY_SPECIES[k.species].name; }

// Battle stats for this kinling right now.
export function statsOf(k) {
  const sp = BY_SPECIES[k.species], q = QUIRKS[k.quirk] || QUIRKS.mellow, out = {};
  const lv = 1 + k.level * 0.02;
  for (const s of STATS) {
    let v = sp.stats[s] * lv * (1 + k.spark[s] / 60);
    if (q.up === s) v *= 1.1;
    if (q.down === s) v *= 0.9;
    out[s] = v;
  }
  const size = k.scale || 1;
  out.maxHp = Math.round(10 + out.hp * 1.1 * (0.92 + size * 0.08));
  // how quick it is for its own build (speed against its average stat, about 0.5 to 1.6): sets walking speed,
  // how fast its moves recover and how often it slips a hit
  out.agility = out.spd / ((out.hp + out.pow + out.grd + out.spd + out.foc) / 5);
  out.moveSpeed = (0.13 + 0.12 * out.agility + k.level * 0.001) * (1.06 - size * 0.06);   // metres per second on the table
  out.radius = Math.max(0.05, Math.min(0.16, sp.body.size * TABLE_SCALE * 0.42 * size));
  return out;
}

// XP needed to go from this level to the next.
export const xpToNext = level => Math.round(20 + level * level * 1.6);
// XP for beating a kinling of this level and rarity.
export function xpFor(level, rarity) { return Math.round((12 + level * 4) * (RARITY[rarity]?.xp || 1)); }

// Give XP; returns { levels: n, learned: [moveIds] }.
export function gainXp(k, amount) {
  const sp = BY_SPECIES[k.species], before = k.moves.slice(), out = { levels: 0, learned: [] };
  k.xp += amount;
  while (k.level < 50 && k.xp >= xpToNext(k.level)) { k.xp -= xpToNext(k.level); k.level++; out.levels++; }
  if (k.level >= 50) k.xp = 0;
  if (out.levels) {
    k.moves = movesAt(sp, k.level);
    out.learned = k.moves.filter(m => !before.includes(m));
  }
  return out;
}

// A one-word read of how good this one's sparks are, for the card ("Bright" = most stats high).
export function sparkGrade(k) {
  const sum = STATS.reduce((a, s) => a + k.spark[s], 0);   // 0..75
  return sum >= 66 ? 'Radiant' : sum >= 54 ? 'Bright' : sum >= 36 ? 'Steady' : sum >= 20 ? 'Dim' : 'Faint';
}
export { STATS };

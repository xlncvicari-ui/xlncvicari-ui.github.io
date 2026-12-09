// Who lives where: rolling a wild kinling for a place (species from the place's spawn list x rarity weight, a level
// near your party's, its own sparks and quirk), plus the rewards for winning.
import { BY_BIOME } from '../data/biomes.js';
import { BY_SPECIES } from '../data/roster.js';
import { RARITY } from '../data/affinities.js';
import { makeKinling } from './kinling.js';

export function rollWild(biomeId, partyLevel, r, { hidden = false } = {}) {
  const b = BY_BIOME[biomeId];
  // hidden ones (found by searching tall grass) are twice as likely to be rare or better
  const entries = Object.entries(b.spawns).map(([id, w]) => {
    const rar = BY_SPECIES[id].rarity;
    return [id, w * RARITY[rar].weight * (hidden && rar !== 'common' && rar !== 'uncommon' ? 2 : 1)];
  });
  const id = r.weighted(entries);
  const rar = BY_SPECIES[id].rarity;
  const bump = { common: 0, uncommon: 1, rare: 2, epic: 4, mythic: 6 }[rar];
  const level = Math.max(2, Math.min(50, Math.round(partyLevel - 1 + r() * 3 + bump + (b.unlock || 0) * 0.5)));
  return makeKinling(id, { level, r });
}

// Odds of each species showing up in a place (for the field guide), in percent.
export function biomeOdds(biomeId) {
  const b = BY_BIOME[biomeId];
  const entries = Object.entries(b.spawns).map(([id, w]) => [id, w * RARITY[BY_SPECIES[id].rarity].weight]);
  const sum = entries.reduce((a, [, w]) => a + w, 0);
  return entries.map(([id, w]) => ({ id, pct: w / sum * 100 })).sort((a, b) => b.pct - a.pct);
}

// Glints (the coin) and charms for a win.
export function rewards({ wild, foeLevels, won }) {
  if (!won) return { glints: 5, charms: {} };
  const avg = foeLevels.reduce((a, b) => a + b, 0) / Math.max(1, foeLevels.length);
  return { glints: Math.round(15 + avg * 3 * (wild ? 0.6 : 1)), charms: wild ? {} : { bond: 2 } };
}

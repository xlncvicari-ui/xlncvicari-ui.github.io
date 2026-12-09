// CAMPAIGN (2026-12-09, the owner: a solo mode to enjoy a round of games and try to beat your own scores and the
// headset's records). Every world has a tour of 8 stages. A stage is a short set of booths in fixed layouts (the same
// for everyone on every headset, so records are comparable) with three targets: one star for a solid run, two for a
// good one, three for an excellent one. One star unlocks the next stage. Each stage remembers your best total and the
// headset's record (who set it). Stages grow from 3 booths to 5 and the targets rise as you go.
// Scores only, never chance: the same booth and layout every time, so it's all your skill.
import { rng } from '../core/util.js';

export const STAGES = 8;
const NAMES = ['Warm-Up', 'Steady Hands', 'Sharp Eye', 'Long Shots', 'Night Owl', 'Full House', 'Showstopper', 'Grand Finale'];

// The stages of the world you're in. Booths and layouts come from a seed per world, so they never change.
export function stages(game) {
  const realm = game.theme.realm || 'earth', ids = game.booths.map(b => b.info.id).sort();
  const out = [];
  for (let s = 1; s <= STAGES; s++) {
    const r = rng(realm.length * 1009 + s * 7919), n = s <= 3 ? 3 : s <= 6 ? 4 : 5;
    const pick = r.shuffle(ids.slice()).slice(0, Math.min(n, ids.length));
    const variants = Object.fromEntries(pick.map(id => [id, r.int(0, (game.fair.classes?.[id]?.info?.variants || 1) - 1)]));
    const t1 = 35 + s * 4;   // per booth: one star, two stars (+15), three stars (+28)
    out.push({ key: `${realm}:${s}`, s, name: NAMES[s - 1], ids: pick, variants, targets: [t1, t1 + 15, t1 + 28].map(t => t * pick.length) });
  }
  return out;
}
export const starsFor = (stage, total) => stage.targets.filter(t => total >= t).length;

export function progress(p, key) { return (p.campaign ||= {})[key] || { best: 0, stars: 0 }; }
export function unlocked(p, list, i) { return i === 0 || progress(p, list[i - 1].key).stars > 0; }

// Save a finished stage: your best and stars, and the headset's record. Returns what's new.
export function record(profiles, p, stage, total) {
  const cur = progress(p, stage.key), stars = starsFor(stage, total);
  const newBest = total > cur.best;
  p.campaign[stage.key] = { best: Math.max(cur.best, total), stars: Math.max(cur.stars, stars) };
  const recs = (profiles.global.records ||= {}), rec = recs[stage.key];
  const newRecord = !rec || total > rec.total;
  if (newRecord) recs[stage.key] = { total, name: p.name };
  profiles.save();
  return { stars, newBest, newRecord, record: recs[stage.key], best: p.campaign[stage.key].best };
}

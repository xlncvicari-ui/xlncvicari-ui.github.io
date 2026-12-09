// Affinities: the ten elements a kinling (and every move) belongs to, plus RIFT, which only mythics have.
// Our own chart. Most pairs are even (x1). Strong = x1.5, weak = x0.67. A few pairs are deliberately lopsided
// ("unfair": x2, or x0.4 when grounded/smothered), because the owner wants some matchups to feel unfair, and
// that is what makes a party worth planning. RIFT hits everything a little harder and is itself only weak to RIFT.
//
// Statuses each affinity tends to cause (the moves say exactly which and how often):
//   Ember burn (damage over time)      Tide soak (slower; Volt hits it x1.3)    Bloom root (can't move)
//   Gale knock (shoved back)           Stone crack (guard down)                 Volt jolt (short stun)
//   Frost chill (cooldowns run slow)   Shade blind (attacks can miss)           Lumen dazzle (can't aim, heals allies)
//   Echo daze (moves in a random direction, takes x1.15 from Echo)             Rift fold (pulled through space)

export const AFFINITIES = {
  ember: { name: 'Ember', color: '#ff7a33', glow: '#ffb347', icon: 'flame', status: 'burn' },
  tide:  { name: 'Tide',  color: '#3aa0e8', glow: '#8fd8ff', icon: 'drop', status: 'soak' },
  bloom: { name: 'Bloom', color: '#5cbf4a', glow: '#b6f08a', icon: 'leaf', status: 'root' },
  gale:  { name: 'Gale',  color: '#9fd6d0', glow: '#e6fffb', icon: 'swirl', status: 'knock' },
  stone: { name: 'Stone', color: '#a48a68', glow: '#e0c89a', icon: 'rock', status: 'crack' },
  volt:  { name: 'Volt',  color: '#f2d43a', glow: '#fff59a', icon: 'bolt', status: 'jolt' },
  frost: { name: 'Frost', color: '#a8ddf7', glow: '#ffffff', icon: 'flake', status: 'chill' },
  shade: { name: 'Shade', color: '#6b4fa8', glow: '#b99cff', icon: 'moon', status: 'blind' },
  lumen: { name: 'Lumen', color: '#ffe9a8', glow: '#fffbe6', icon: 'sun', status: 'dazzle' },
  echo:  { name: 'Echo',  color: '#e06aa8', glow: '#ffb3d9', icon: 'wave', status: 'daze' },
  rift:  { name: 'Rift',  color: '#2a1f5c', glow: '#7af0ff', icon: 'star', status: 'fold' },
  plain: { name: 'Plain', color: '#c9c2b5', glow: '#ffffff', icon: 'dot', status: null },
};
export const AFF_IDS = ['ember', 'tide', 'bloom', 'gale', 'stone', 'volt', 'frost', 'shade', 'lumen', 'echo'];

// CHART[attacker][defender] -> multiplier (missing = 1)
const S = 1.5, W = 0.67, U = 2, G = 0.4;
export const CHART = {
  ember: { bloom: S, frost: U, tide: W, stone: W, ember: W },
  tide:  { ember: U, stone: S, bloom: W, tide: W, frost: W },
  bloom: { tide: S, stone: S, ember: W, gale: W, bloom: W },
  gale:  { bloom: S, shade: S, stone: W, volt: W },
  stone: { ember: S, volt: S, gale: S, bloom: W, echo: W },
  volt:  { tide: U, gale: S, stone: G, bloom: W, volt: W },
  frost: { bloom: S, gale: S, ember: W, frost: W, stone: W },
  shade: { echo: S, lumen: W, shade: W },
  lumen: { shade: U, frost: S, lumen: W, bloom: W },
  echo:  { stone: S, lumen: S, frost: S, shade: W, echo: W },
  rift:  { rift: U },
  plain: { stone: W },
};
export function mult(attAff, defAff) {
  if (attAff === 'rift') return defAff === 'rift' ? U : 1.25;
  return CHART[attAff]?.[defAff] ?? 1;
}
// Words for the popup over a hit.
export function multWord(m) { return m >= 2 ? 'CRUSHING!' : m > 1.01 ? 'Strong!' : m <= 0.45 ? 'Barely felt it' : m < 0.99 ? 'Weak...' : ''; }

export const RARITY = {
  common:   { name: 'Common',   color: '#b9c2c9', weight: 55,  bst: 300, captureSec: 3.5, xp: 1.0 },
  uncommon: { name: 'Uncommon', color: '#6fd17a', weight: 28,  bst: 325, captureSec: 4.5, xp: 1.1 },
  rare:     { name: 'Rare',     color: '#4aa8ff', weight: 12,  bst: 355, captureSec: 5.5, xp: 1.25 },
  epic:     { name: 'Epic',     color: '#c47aff', weight: 4.5, bst: 390, captureSec: 7, xp: 1.4 },
  mythic:   { name: 'Mythic',   color: '#ffcf4a', weight: 0.5, bst: 430, captureSec: 7.5, xp: 1.6 },
};
export const RARITY_IDS = ['common', 'uncommon', 'rare', 'epic', 'mythic'];
export const GILDED_ODDS = 1 / 300;   // a gold-trimmed look, +3 to every spark; purely lucky

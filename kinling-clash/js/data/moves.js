// Every move a kinling can learn. Distances are in metres on the table (the arena is about 2.4 x 1.1 m), times in seconds.
// Kinds the battle engine knows (js/sim/battle.js):
//   strike  melee hit on the target if within `range` (the kinling walks in first)
//   bolt    a projectile at `speed`; rocks stop it; `count` > 1 fires a spread
//   beam    instant line to `range`, `width` wide; rocks stop it unless `pierce`
//   burst   everything within `radius` of the user
//   cone    everything in front within `range` and `arc` (radians)
//   dash    charge `range` toward the target, hitting anything on the way
//   zone    leaves a patch at the target point for `dur` that applies `status` to rivals inside (and `power` per second)
//   guard   cuts damage taken by `block` for `dur`
//   buff    boosts the user (or heals with `heal` = share of max health)
//   blink   jump to a spot `range` away (behind the target for Shade, anywhere for Rift)
// cost: coach spirit (0 to 6; the bar holds 10 and refills 1 a second). Basic moves cost 0 and fire on their own.
// status: [kind, chance 0-1, seconds]. Focus raises the chance and the time; the target's focus lowers them.

export const MOVES = {
  // ---------------------------------------------------------------- plain (anyone can learn)
  bump:      { name: 'Bump',       aff: 'plain', kind: 'strike', power: 7, cost: 0, cd: 1.1, range: 0.13, basic: true },
  brace:     { name: 'Brace',      aff: 'plain', kind: 'guard', block: 0.6, dur: 1.6, cost: 2, cd: 7 },
  hustle:    { name: 'Hustle',     aff: 'plain', kind: 'blink', range: 0.35, cost: 1, cd: 4, dodge: true },
  rally:     { name: 'Rally',      aff: 'plain', kind: 'buff', buff: { pow: 1.3 }, dur: 6, cost: 3, cd: 14 },

  // ---------------------------------------------------------------- ember
  cindernip: { name: 'Cinder Nip', aff: 'ember', kind: 'strike', power: 8, cost: 0, cd: 1.15, range: 0.13, basic: true, status: ['burn', 0.12, 3] },
  emberflick:{ name: 'Ember Flick',aff: 'ember', kind: 'bolt', power: 14, speed: 1.4, range: 1.1, cost: 2, cd: 3.2, status: ['burn', 0.35, 4] },
  heathaze:  { name: 'Heat Haze',  aff: 'ember', kind: 'zone', power: 4, radius: 0.16, dur: 5, range: 0.9, cost: 3, cd: 9, status: ['burn', 0.5, 3] },
  kilnblast: { name: 'Kiln Blast', aff: 'ember', kind: 'cone', power: 30, range: 0.38, arc: 0.9, cost: 5, cd: 12, status: ['burn', 0.5, 5] },
  forgecharge:{name: 'Forge Charge',aff: 'ember', kind: 'dash', power: 34, range: 0.7, cost: 5, cd: 11, sig: true, status: ['crack', 0.5, 5] },
  magmarise: { name: 'Magma Rise', aff: 'ember', kind: 'burst', power: 38, radius: 0.3, cost: 6, cd: 14, sig: true, status: ['burn', 0.7, 5] },

  // ---------------------------------------------------------------- tide
  brinenip:  { name: 'Brine Nip',  aff: 'tide', kind: 'strike', power: 8, cost: 0, cd: 1.15, range: 0.13, basic: true },
  pearlshot: { name: 'Pearl Shot', aff: 'tide', kind: 'bolt', power: 15, speed: 1.5, range: 1.1, cost: 2, cd: 3, status: ['soak', 0.5, 5] },
  tidepull:  { name: 'Tidepull',   aff: 'tide', kind: 'burst', power: 10, radius: 0.4, pull: 0.18, cost: 3, cd: 9, status: ['soak', 0.6, 4] },
  undertow:  { name: 'Undertow',   aff: 'tide', kind: 'beam', power: 28, range: 0.9, width: 0.12, cost: 5, cd: 11, status: ['soak', 0.8, 5] },
  spiralspout:{name: 'Spiral Spout',aff: 'tide', kind: 'beam', power: 36, range: 1.2, width: 0.08, pierce: true, cost: 6, cd: 13, sig: true },

  // ---------------------------------------------------------------- bloom
  thornnip:  { name: 'Thorn Nip',  aff: 'bloom', kind: 'strike', power: 8, cost: 0, cd: 1.15, range: 0.13, basic: true },
  seedvolley:{ name: 'Seed Volley',aff: 'bloom', kind: 'bolt', power: 6, count: 3, spread: 0.25, speed: 1.3, range: 1.0, cost: 2, cd: 3.4 },
  rootsnare: { name: 'Rootsnare',  aff: 'bloom', kind: 'zone', power: 2, radius: 0.13, dur: 4, range: 0.9, cost: 3, cd: 10, status: ['root', 0.9, 2] },
  sapmend:   { name: 'Sap Mend',   aff: 'bloom', kind: 'buff', heal: 0.28, cost: 4, cd: 16 },
  bramblebloom:{name:'Bramble Bloom',aff:'bloom', kind: 'burst', power: 30, radius: 0.3, cost: 5, cd: 12, status: ['root', 0.5, 2] },

  // ---------------------------------------------------------------- gale
  breezenip: { name: 'Breeze Nip', aff: 'gale', kind: 'strike', power: 7, cost: 0, cd: 0.95, range: 0.14, basic: true },
  kitecutter:{ name: 'Kite Cutter',aff: 'gale', kind: 'bolt', power: 13, speed: 2.0, range: 1.2, cost: 2, cd: 2.6, curve: 0.6 },
  updraft:   { name: 'Updraft',    aff: 'gale', kind: 'burst', power: 12, radius: 0.28, knock: 0.3, cost: 3, cd: 8, status: ['knock', 1, 0.6] },
  squall:    { name: 'Squall Line',aff: 'gale', kind: 'beam', power: 26, range: 1.0, width: 0.18, knock: 0.25, cost: 5, cd: 11 },
  tailwind:  { name: 'Tailwind',   aff: 'gale', kind: 'buff', buff: { spd: 1.45 }, dur: 6, cost: 2, cd: 12 },

  // ---------------------------------------------------------------- stone
  pebblebash:{ name: 'Pebble Bash',aff: 'stone', kind: 'strike', power: 9, cost: 0, cd: 1.3, range: 0.13, basic: true },
  shardtoss: { name: 'Shard Toss', aff: 'stone', kind: 'bolt', power: 17, speed: 1.1, range: 0.95, cost: 2, cd: 3.4, arc: true, status: ['crack', 0.3, 5] },
  bedrock:   { name: 'Bedrock Brace',aff:'stone', kind: 'guard', block: 0.75, dur: 2.2, cost: 3, cd: 9, reflect: 0.2 },
  quakestep: { name: 'Quakestep',  aff: 'stone', kind: 'burst', power: 30, radius: 0.32, cost: 5, cd: 12, status: ['crack', 0.5, 5] },
  tumblecrush:{name: 'Tumble Crush',aff: 'stone', kind: 'dash', power: 36, range: 0.75, cost: 5, cd: 11, sig: true, status: ['crack', 0.6, 5] },

  // ---------------------------------------------------------------- volt
  zapnip:    { name: 'Zap Nip',    aff: 'volt', kind: 'strike', power: 7, cost: 0, cd: 1.0, range: 0.13, basic: true, status: ['jolt', 0.08, 0.5] },
  arcdart:   { name: 'Arc Dart',   aff: 'volt', kind: 'bolt', power: 14, speed: 2.2, range: 1.2, cost: 2, cd: 2.8, status: ['jolt', 0.3, 0.8] },
  staticfield:{name: 'Static Field',aff: 'volt', kind: 'zone', power: 5, radius: 0.15, dur: 6, range: 0.9, cost: 3, cd: 10, status: ['jolt', 0.25, 0.7] },
  overcharge:{ name: 'Overcharge', aff: 'volt', kind: 'beam', power: 32, range: 1.1, width: 0.07, cost: 5, cd: 11, status: ['jolt', 0.5, 1.2] },
  stormsnort:{ name: 'Storm Snort',aff: 'volt', kind: 'cone', power: 34, range: 0.45, arc: 1.1, cost: 6, cd: 14, sig: true, status: ['jolt', 0.6, 1.4] },

  // ---------------------------------------------------------------- frost
  rimenip:   { name: 'Rime Nip',   aff: 'frost', kind: 'strike', power: 8, cost: 0, cd: 1.15, range: 0.13, basic: true, status: ['chill', 0.1, 3] },
  sleetdart: { name: 'Sleet Dart', aff: 'frost', kind: 'bolt', power: 14, speed: 1.6, range: 1.1, cost: 2, cd: 3, status: ['chill', 0.45, 4] },
  frostpatch:{ name: 'Frost Patch',aff: 'frost', kind: 'zone', power: 3, radius: 0.17, dur: 6, range: 0.9, cost: 3, cd: 10, status: ['chill', 0.7, 3], slow: 0.5 },
  whiteout:  { name: 'Whiteout',   aff: 'frost', kind: 'burst', power: 28, radius: 0.34, cost: 5, cd: 12, status: ['chill', 0.7, 5] },
  glacierbreath:{name:'Glacier Breath',aff:'frost', kind: 'cone', power: 40, range: 0.5, arc: 0.8, cost: 6, cd: 14, sig: true, status: ['chill', 0.9, 5] },

  // ---------------------------------------------------------------- shade
  shadenip:  { name: 'Shade Nip',  aff: 'shade', kind: 'strike', power: 8, cost: 0, cd: 1.05, range: 0.13, basic: true },
  gloomdart: { name: 'Gloom Dart', aff: 'shade', kind: 'bolt', power: 13, speed: 1.6, range: 1.1, cost: 2, cd: 3, status: ['blind', 0.4, 3] },
  fadestep:  { name: 'Fade Step',  aff: 'shade', kind: 'blink', range: 0.6, behind: true, power: 14, cost: 3, cd: 8 },
  nightveil: { name: 'Night Veil', aff: 'shade', kind: 'burst', power: 24, radius: 0.36, cost: 5, cd: 12, status: ['blind', 0.8, 4] },
  eclipsewing:{name: 'Eclipse Wing',aff: 'shade', kind: 'dash', power: 38, range: 0.8, cost: 6, cd: 13, sig: true, status: ['blind', 0.7, 4] },

  // ---------------------------------------------------------------- lumen
  glintnip:  { name: 'Glint Nip',  aff: 'lumen', kind: 'strike', power: 8, cost: 0, cd: 1.15, range: 0.13, basic: true },
  prismray:  { name: 'Prism Ray',  aff: 'lumen', kind: 'beam', power: 15, range: 1.0, width: 0.06, cost: 2, cd: 3.2, status: ['dazzle', 0.3, 1.5] },
  glowmend:  { name: 'Glow Mend',  aff: 'lumen', kind: 'buff', heal: 0.3, cleanse: true, cost: 4, cd: 15 },
  daybreak:  { name: 'Daybreak',   aff: 'lumen', kind: 'burst', power: 27, radius: 0.34, cost: 5, cd: 12, status: ['dazzle', 0.7, 2] },
  suncore:   { name: 'Sun Core',   aff: 'lumen', kind: 'beam', power: 40, range: 1.3, width: 0.1, pierce: true, cost: 6, cd: 14, sig: true },

  // ---------------------------------------------------------------- echo
  clicknip:  { name: 'Click Nip',  aff: 'echo', kind: 'strike', power: 8, cost: 0, cd: 1.1, range: 0.14, basic: true },
  chirpring: { name: 'Chirp Ring', aff: 'echo', kind: 'bolt', power: 13, speed: 1.2, range: 1.0, cost: 2, cd: 3, grow: true, status: ['daze', 0.35, 2] },
  resonate:  { name: 'Resonate',   aff: 'echo', kind: 'zone', power: 3, radius: 0.2, dur: 5, range: 0.9, cost: 3, cd: 10, status: ['daze', 0.5, 2], vuln: 1.2 },
  boomchord: { name: 'Boom Chord', aff: 'echo', kind: 'cone', power: 30, range: 0.45, arc: 1.0, cost: 5, cd: 12, knock: 0.2, status: ['daze', 0.5, 2.5] },
  hymnwave:  { name: 'Hymn Wave',  aff: 'echo', kind: 'burst', power: 34, radius: 0.45, cost: 6, cd: 14, sig: true, status: ['daze', 0.7, 3], heal: 0.1 },

  // ---------------------------------------------------------------- rift (mythic only)
  foldnip:   { name: 'Fold Nip',   aff: 'rift', kind: 'strike', power: 9, cost: 0, cd: 1.0, range: 0.15, basic: true },
  fold:      { name: 'Fold',       aff: 'rift', kind: 'blink', range: 0.8, power: 10, cost: 2, cd: 6 },
  riftlance: { name: 'Rift Lance', aff: 'rift', kind: 'beam', power: 24, range: 1.4, width: 0.07, pierce: true, cost: 3, cd: 5 },
  collapse:  { name: 'Collapse',   aff: 'rift', kind: 'burst', power: 42, radius: 0.5, pull: 0.25, cost: 6, cd: 15, sig: true, status: ['fold', 0.6, 2] },
};
for (const [id, m] of Object.entries(MOVES)) m.id = id;

// One line per move for cards and the coach's board.
export function moveLine(m) {
  const k = { strike: 'melee', bolt: 'shot', beam: 'beam', burst: 'around self', cone: 'cone', dash: 'charge', zone: 'patch', guard: 'guard', buff: m.heal ? 'heal' : 'boost', blink: 'blink' }[m.kind];
  return `${k}${m.power ? ' · ' + m.power + ' pow' : ''}${m.cost ? ' · ' + m.cost + ' spirit' : ''}`;
}

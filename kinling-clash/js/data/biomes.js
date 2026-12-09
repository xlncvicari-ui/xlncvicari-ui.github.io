// The places you explore. Each one turns the table into a living diorama (js/view/biomes.js builds it) where wild
// kinlings wander. Spawn odds = the species' own weight here x its rarity's weight (RARITY in affinities.js), so a
// rare one listed with a big weight is still rarer than a common one.
// night: true = after-dark place (Nightborn kinlings dodge more, Sunlit ones are weaker).
// look: colors and pieces for the diorama builder. features: [kind, how many]; the builder knows these kinds:
//   tall-grass (where hidden kinlings rustle) tufts pond stream rocks boulders pines round-trees palms reeds mushrooms
//   giant-mushrooms crystals lava-pools vents ice-spikes snow-drifts dunes ruins pillars cacti coral tidepools shells
//   lily-pads clouds sky-islands scrap gears craters star-shards bones fireflies lanterns kelp
// arena: the obstacles used when a battle starts here (rock = blocks moves and shots, bush = cover, pool = slows
// non-Tide kinlings and speeds Tide ones, log = blocks moves only, hole... see js/sim/arena.js).

export const BIOMES = [
  { id: 'glade', name: 'Mossy Glade', tag: 'Soft grass, old oaks and a stream', night: false, unlock: 0,
    look: { ground: '#6fa04a', ground2: '#8ab85a', edge: '#5a3e28', accent: '#f2e27a', sky: '#bfe3ff', fog: '#d8ecd0', water: '#5ab0d8' },
    features: [['tall-grass', 9], ['tufts', 40], ['round-trees', 6], ['stream', 1], ['rocks', 6], ['mushrooms', 8], ['fireflies', 12]],
    spawns: { mossadillo: 10, jerbreeze: 8, pondybara: 6, glowkka: 6, chirpit: 8, slowbloom: 4, okafern: 2, ampfly: 4, waxlin: 3 },
    arena: 'meadow' },
  { id: 'caldera', name: 'Ember Caldera', tag: 'Black rock, lava pools and warm vents', night: false, unlock: 1,
    look: { ground: '#3a302c', ground2: '#5a4038', edge: '#22191a', accent: '#ff7a33', sky: '#ffb89a', fog: '#c08070', water: '#ff6a1f' },
    features: [['lava-pools', 5], ['vents', 6], ['boulders', 8], ['rocks', 14], ['bones', 4], ['tall-grass', 5]],
    spawns: { waxlin: 10, pokerbill: 8, gemmole: 6, anvilox: 3, calderock: 1.4, cragibex: 3 },
    arena: 'rocky' },
  { id: 'tidepools', name: 'Tide Pools', tag: 'Wet sand, rock pools and shells', night: false, unlock: 1,
    look: { ground: '#e8d4a8', ground2: '#d8c090', edge: '#8a7050', accent: '#e86a6a', sky: '#a8dcff', fog: '#d8f0ff', water: '#3aa0e8' },
    features: [['tidepools', 7], ['shells', 20], ['rocks', 10], ['coral', 6], ['kelp', 8], ['tall-grass', 4], ['palms', 3]],
    spawns: { pondybara: 8, lenscoil: 8, cubecrab: 6, voltypus: 5, hymnatee: 2, spiraltusk: 2, galebill: 3 },
    arena: 'shore' },
  { id: 'frostshelf', name: 'Frost Shelf', tag: 'Snow drifts and blue ice', night: false, unlock: 2,
    look: { ground: '#eef4fa', ground2: '#d8e6f2', edge: '#7a9ab8', accent: '#7ac0f0', sky: '#cfe6ff', fog: '#eaf4ff', water: '#8ad0f0' },
    features: [['snow-drifts', 10], ['ice-spikes', 10], ['pines', 7], ['pond', 1], ['rocks', 6], ['tall-grass', 5]],
    spawns: { cubecrab: 10, frillfrost: 7, hoarstag: 3, glaciwyrm: 1.2, cragibex: 4, stratosail: 2 },
    arena: 'icy' },
  { id: 'dunes', name: 'Dune Ruins', tag: 'Sand, pillars and buried stones', night: false, unlock: 2,
    look: { ground: '#e8c890', ground2: '#d8b070', edge: '#8a6030', accent: '#3aa0a0', sky: '#ffe0a8', fog: '#f0d8b0', water: '#4ac0c0' },
    features: [['dunes', 8], ['ruins', 5], ['pillars', 6], ['cacti', 8], ['bones', 4], ['tall-grass', 4]],
    spawns: { jerbreeze: 10, gemmole: 6, cragibex: 6, prismbill: 4, coilemur: 2, galebill: 3, anvilox: 1.5 },
    arena: 'ruins' },
  { id: 'stormspire', name: 'Storm Spire', tag: 'A high peak in a lightning storm', night: false, unlock: 3,
    look: { ground: '#5a6070', ground2: '#707888', edge: '#2a2e3a', accent: '#f2d43a', sky: '#5a6a8a', fog: '#7a8498', water: '#8ab0d8' },
    features: [['boulders', 6], ['rocks', 12], ['pillars', 4], ['clouds', 6], ['tall-grass', 5], ['crystals', 4]],
    spawns: { ampfly: 10, voltypus: 6, coilemur: 4, galebill: 5, stratosail: 4, stormtapir: 1.3 },
    arena: 'rocky' },
  { id: 'fungal', name: 'Fungal Hollow', tag: 'Giant glowing mushrooms under the trees', night: true, unlock: 3,
    look: { ground: '#3a3a2a', ground2: '#4a4a30', edge: '#22201a', accent: '#b6f08a', sky: '#1a2420', fog: '#2a3a30', water: '#4a8a6a' },
    features: [['giant-mushrooms', 7], ['mushrooms', 24], ['tall-grass', 7], ['fireflies', 24], ['rocks', 5], ['round-trees', 3]],
    spawns: { mossadillo: 8, slowbloom: 7, duskmoth: 8, ampfly: 5, okafern: 3, fadeleon: 4, chirpit: 4 },
    arena: 'meadow' },
  { id: 'crystal', name: 'Crystal Cavern', tag: 'Humming crystals in the dark', night: true, unlock: 4,
    look: { ground: '#2a2438', ground2: '#3a3050', edge: '#16121e', accent: '#c06ad8', sky: '#0e0a18', fog: '#1e1830', water: '#5a8ad8' },
    features: [['crystals', 16], ['rocks', 10], ['pond', 1], ['tall-grass', 4], ['star-shards', 6]],
    spawns: { gemmole: 9, boombat: 7, chirpit: 5, frillfrost: 4, hymnatee: 2, tumbleroch: 3, ayegloom: 2 },
    arena: 'cave' },
  { id: 'bog', name: 'Night Bog', tag: 'Reeds, lily pads and lanterns in the mist', night: true, unlock: 4,
    look: { ground: '#3a4a30', ground2: '#2e3a26', edge: '#1a2014', accent: '#ffcf4a', sky: '#141c22', fog: '#2a3830', water: '#2a4a40' },
    features: [['reeds', 16], ['lily-pads', 12], ['pond', 2], ['tall-grass', 8], ['lanterns', 5], ['round-trees', 3], ['fireflies', 18]],
    spawns: { duskmoth: 9, fadeleon: 6, voltypus: 5, ayegloom: 3, boombat: 5, pondybara: 4, eclipsmoth: 1.2 },
    arena: 'marsh' },
  { id: 'skyreef', name: 'Sky Reef', tag: 'Floating islands above the clouds', night: false, unlock: 5,
    look: { ground: '#9ad07a', ground2: '#b8e08a', edge: '#8a7a6a', accent: '#ff9ad0', sky: '#8ac8ff', fog: '#dff0ff', water: '#ffffff' },
    features: [['sky-islands', 6], ['clouds', 10], ['tall-grass', 6], ['round-trees', 3], ['crystals', 3]],
    spawns: { stratosail: 7, galebill: 6, sunjelly: 3, prismbill: 6, spiraltusk: 3, glowkka: 6 },
    arena: 'islands' },
  { id: 'scrapyard', name: 'Clockwork Yard', tag: 'Old gears, wire and rusted machines', night: false, unlock: 5,
    look: { ground: '#7a6a5a', ground2: '#8a7a68', edge: '#3a3028', accent: '#f2a63a', sky: '#c8b8a0', fog: '#a89a88', water: '#5a7a8a' },
    features: [['scrap', 10], ['gears', 8], ['pillars', 3], ['tall-grass', 6], ['rocks', 6], ['lanterns', 3]],
    spawns: { ampfly: 7, coilemur: 4, tumbleroch: 3, gemmole: 6, voltypus: 5, anvilox: 2, stormtapir: 0.8 },
    arena: 'ruins' },
  { id: 'crater', name: 'Moon Crater', tag: 'Silver dust where the stars feel close', night: true, unlock: 6,
    look: { ground: '#9a9aa8', ground2: '#b0b0c0', edge: '#4a4a58', accent: '#7af0ff', sky: '#06060f', fog: '#101020', water: '#7af0ff' },
    features: [['craters', 9], ['star-shards', 14], ['rocks', 10], ['crystals', 6], ['tall-grass', 4]],
    spawns: { glowkka: 6, duskmoth: 6, sunjelly: 3, eclipsmoth: 1.5, hoarstag: 2, voidkoi: 0.6, orrerine: 0.5 },
    arena: 'crater' },
];
export const BY_BIOME = Object.fromEntries(BIOMES.map(b => [b.id, b]));

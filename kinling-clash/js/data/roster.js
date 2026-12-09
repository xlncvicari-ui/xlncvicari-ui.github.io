// The kinlings: 36 species, all our own designs. Each is an unusual animal crossed with an element on purpose, so none
// of them reads as a copy of a famous creature (see PLAYBOOK.md "Originality guardrails" before adding one).
//
// stats: base values (hp, pow, grd, spd, foc) that add up to the rarity's budget (RARITY.bst), shaped by the role.
// moves: the four it knows when caught (the first is its basic move, which fires on its own); learn: more at levels.
// talent: a passive (TALENTS below). body: how js/view/creatures.js builds the model:
//   plan   quad | biped | bird | float | serpent | bug | crab
//   size   height in metres on the table (0.07 small to 0.26 huge)
//   colors main, belly, accent, glow (hex)
//   parts  any of: ears-round ears-long ears-kite ears-speaker ears-fin | tail-thin tail-fluffy tail-flame tail-coil tail-fan
//          tail-fin tail-leaf tail-wick tail-stub | horn-stub horn-spiral horn-ram horn-antler horn-crystal horn-anvil
//          horn-casque | back-plates back-moss back-pond back-kiln back-caldera back-spines back-shell back-sail
//          back-crystals back-cloud back-mushrooms back-ice | face-bill face-snout face-tusk face-beak face-trunk
//          face-long-bill face-whiskers face-mandibles | wings-feather wings-moth wings-membrane wings-fin wings-crystal
//          | extra-halo extra-frill extra-glow-eyes extra-lantern extra-bulb extra-ring extra-stars extra-shell-ice
//          extra-big-eyes extra-finger extra-cheeks extra-beard extra-mane extra-scales extra-leaf-hat
// lore: one line for the collection book.

const ROLE = {
  striker:    { hp: .20, pow: .27, grd: .17, spd: .21, foc: .15 },
  bruiser:    { hp: .24, pow: .24, grd: .18, spd: .14, foc: .20 },
  warden:     { hp: .26, pow: .17, grd: .23, spd: .14, foc: .20 },
  skirmisher: { hp: .21, pow: .23, grd: .18, spd: .24, foc: .14 },
  mystic:     { hp: .23, pow: .20, grd: .19, spd: .16, foc: .22 },
  trickster:  { hp: .21, pow: .21, grd: .18, spd: .21, foc: .19 },
};
// Kinlings stand this much bigger on the table than body.size says (the arena is 2.3 m long; at true size they read
// as specks from across an island). Models and hit sizes both use it.
export const TABLE_SCALE = 1.7;
const BST = { common: 300, uncommon: 325, rare: 355, epic: 390, mythic: 430 };

const S = (id, name, aff, rarity, role, moves, talent, body, lore, learn = {}) => {
  const r = ROLE[role], b = BST[rarity], stats = {};
  for (const k in r) stats[k] = Math.round(r[k] * b);
  return { id, name, aff, rarity, role, stats, moves, learn, talent, body, lore };
};

export const SPECIES = [
  // ------------------------------------------------------------------ ember
  S('waxlin', 'Waxlin', 'ember', 'common', 'warden', ['cindernip', 'emberflick', 'brace', 'heathaze'], 'waxseal',
    { plan: 'quad', size: 0.09, colors: { main: '#f3dfb8', belly: '#fff4dc', accent: '#c0503a', glow: '#ffb347' }, parts: ['back-plates', 'tail-wick', 'face-snout', 'extra-big-eyes'] },
    'A pangolin whose scales are candle wax. It curls up and lets them harden when scared.', { 12: 'kilnblast' }),
  S('pokerbill', 'Pokerbill', 'ember', 'uncommon', 'striker', ['cindernip', 'emberflick', 'hustle', 'kilnblast'], 'sharpeyes',
    { plan: 'bird', size: 0.1, colors: { main: '#3a2a26', belly: '#6a4a3a', accent: '#ff7a33', glow: '#ffcf6a' }, parts: ['face-long-bill', 'tail-stub', 'extra-glow-eyes', 'extra-scales'] },
    'A flightless night bird. Its long bill glows red hot at the tip, and it pokes the embers of old campfires back to life.'),
  S('anvilox', 'Anvilox', 'ember', 'rare', 'bruiser', ['cindernip', 'forgecharge', 'emberflick', 'brace'], 'thickhide',
    { plan: 'quad', size: 0.17, colors: { main: '#5a3a2e', belly: '#8a5a40', accent: '#3a3a44', glow: '#ff8a2a' }, parts: ['horn-anvil', 'extra-mane', 'tail-fluffy', 'extra-glow-eyes'] },
    'A shaggy yak with an anvil for a brow. Smiths in the mountains leave it coal, and it leaves them its shed horn plates.', { 18: 'kilnblast' }),
  S('calderock', 'Calderock', 'ember', 'epic', 'bruiser', ['cindernip', 'magmarise', 'emberflick', 'bedrock'], 'grounded',
    { plan: 'quad', size: 0.22, colors: { main: '#2e2a2a', belly: '#5a4038', accent: '#ff5a1f', glow: '#ffb347' }, parts: ['back-caldera', 'face-snout', 'tail-thin', 'extra-scales'] },
    'A low crocodile with a living volcano on its back. When it sleeps the crater glows and the ground around it stays warm all night.'),

  // ------------------------------------------------------------------ tide
  S('pondybara', 'Pondybara', 'tide', 'common', 'warden', ['brinenip', 'pearlshot', 'brace', 'tidepull'], 'regen',
    { plan: 'quad', size: 0.1, colors: { main: '#a77a52', belly: '#c89a6e', accent: '#3aa0e8', glow: '#8fd8ff' }, parts: ['back-pond', 'ears-round', 'face-snout', 'tail-stub'] },
    'A calm capybara carrying a tiny pond on its back. Small fish live in it, and other kinlings come to drink.'),
  S('lenscoil', 'Lenscoil', 'tide', 'uncommon', 'trickster', ['brinenip', 'pearlshot', 'tidepull', 'undertow'], 'amplify',
    { plan: 'float', size: 0.1, colors: { main: '#f1e6d2', belly: '#e0b78a', accent: '#3aa0e8', glow: '#bff0ff' }, parts: ['back-shell', 'extra-big-eyes', 'tail-fin', 'extra-ring'] },
    'A spiral-shelled drifter that blows bubbles shaped like lenses. Looking through one shows the sea floor far below.'),
  S('spiraltusk', 'Spiraltusk', 'tide', 'rare', 'striker', ['brinenip', 'spiralspout', 'pearlshot', 'hustle'], 'swift',
    { plan: 'float', size: 0.16, colors: { main: '#5a7a9a', belly: '#dfe9f0', accent: '#8fd8ff', glow: '#e6fbff' }, parts: ['face-tusk', 'tail-fin', 'wings-fin', 'extra-scales'] },
    'A small sky-whale with a twisted tusk of running water. It swims through rain as easily as through the sea.', { 20: 'undertow' }),

  // ------------------------------------------------------------------ bloom
  S('mossadillo', 'Mossadillo', 'bloom', 'common', 'warden', ['thornnip', 'seedvolley', 'brace', 'sapmend'], 'thickhide',
    { plan: 'quad', size: 0.08, colors: { main: '#6a7a4a', belly: '#c8b48a', accent: '#5cbf4a', glow: '#b6f08a' }, parts: ['back-moss', 'back-mushrooms', 'ears-round', 'tail-thin'] },
    'An armadillo grown over with moss and tiny mushrooms. When it rolls into a ball it looks exactly like a mossy stone.'),
  S('slowbloom', 'Slowbloom', 'bloom', 'uncommon', 'mystic', ['thornnip', 'rootsnare', 'sapmend', 'seedvolley'], 'regen',
    { plan: 'biped', size: 0.12, colors: { main: '#8a7a5a', belly: '#d8c8a0', accent: '#e86aa0', glow: '#ffd0e6' }, parts: ['extra-leaf-hat', 'face-snout', 'extra-big-eyes', 'tail-leaf'] },
    'A sloth so slow that flowers bloom in its fur. It only hurries when something steps on its flowers.', { 16: 'bramblebloom' }),
  S('okafern', 'Okafern', 'bloom', 'rare', 'skirmisher', ['thornnip', 'seedvolley', 'rootsnare', 'bramblebloom'], 'swift',
    { plan: 'quad', size: 0.17, colors: { main: '#5a3a2a', belly: '#e8dcc0', accent: '#4a9a3a', glow: '#ff5a6a' }, parts: ['horn-antler', 'ears-long', 'tail-leaf', 'extra-scales'] },
    'A shy forest runner with striped fern legs and antlers of red berries. Birds follow it to eat what falls.'),

  // ------------------------------------------------------------------ gale
  S('jerbreeze', 'Jerbreeze', 'gale', 'common', 'skirmisher', ['breezenip', 'kitecutter', 'hustle', 'squall'], 'swift',
    { plan: 'biped', size: 0.07, colors: { main: '#e8d4b0', belly: '#fff6e6', accent: '#9fd6d0', glow: '#e6fffb' }, parts: ['ears-kite', 'tail-thin', 'extra-big-eyes'] },
    'A hopping desert jerboa whose huge ears work like kites. On windy days it rides the gusts for whole fields at a time.'),
  S('galebill', 'Galebill', 'gale', 'uncommon', 'striker', ['breezenip', 'kitecutter', 'updraft', 'squall'], 'sharpeyes',
    { plan: 'bird', size: 0.14, colors: { main: '#8a9aa8', belly: '#c8d4dc', accent: '#3a4a5a', glow: '#e6fffb' }, parts: ['face-beak', 'wings-feather', 'tail-fan', 'extra-glow-eyes'] },
    'A tall marsh bird with a clog-shaped beak. It stands perfectly still, then claps its wings and the whole reed bed bends.'),
  S('stratosail', 'Stratosail', 'gale', 'rare', 'skirmisher', ['breezenip', 'squall', 'kitecutter', 'updraft'], 'slippery',
    { plan: 'quad', size: 0.12, colors: { main: '#d8e6ee', belly: '#ffffff', accent: '#7ab8e0', glow: '#ffffff' }, parts: ['back-sail', 'back-cloud', 'tail-fluffy', 'ears-round'] },
    'A gliding squirrel whose sail is a strip of cloud. It never lands if it can help it.'),

  // ------------------------------------------------------------------ stone
  S('gemmole', 'Gemmole', 'stone', 'common', 'bruiser', ['pebblebash', 'shardtoss', 'bedrock', 'quakestep'], 'grounded',
    { plan: 'quad', size: 0.08, colors: { main: '#5a4a44', belly: '#a08a7a', accent: '#c06ad8', glow: '#f0b0ff' }, parts: ['face-snout', 'extra-finger', 'back-crystals', 'tail-stub'] },
    'A mole with gem-tipped claws. It digs toward any sound of running water and leaves crystal-lined tunnels behind.'),
  S('cragibex', 'Cragibex', 'stone', 'uncommon', 'skirmisher', ['pebblebash', 'shardtoss', 'hustle', 'tumblecrush'], 'grounded',
    { plan: 'quad', size: 0.14, colors: { main: '#9a8a74', belly: '#e0d4c0', accent: '#6a5a4a', glow: '#e0c89a' }, parts: ['horn-ram', 'extra-beard', 'tail-stub'] },
    'A cliff goat whose curled horns are made of layered slate. It can stand on a ledge no wider than a coin.'),
  S('tumbleroch', 'Tumbleroch', 'stone', 'rare', 'warden', ['pebblebash', 'tumblecrush', 'bedrock', 'quakestep'], 'sturdy',
    { plan: 'bug', size: 0.13, colors: { main: '#7a7a80', belly: '#5a5a60', accent: '#c8a46a', glow: '#ffe0a0' }, parts: ['back-plates', 'face-mandibles', 'extra-glow-eyes'] },
    'A woodlouse the size of a boulder. Rolled up, it bowls down hills and nobody can tell it apart from a rockslide.'),

  // ------------------------------------------------------------------ volt
  S('ampfly', 'Ampfly', 'volt', 'common', 'skirmisher', ['zapnip', 'arcdart', 'hustle', 'staticfield'], 'swift',
    { plan: 'float', size: 0.06, colors: { main: '#3a3a4a', belly: '#f2d43a', accent: '#6a6a7a', glow: '#fff59a' }, parts: ['wings-moth', 'extra-bulb', 'extra-big-eyes'] },
    'A firefly whose glowing tail is a tiny battery. A swarm can light a whole meadow, and a careless hand gets a buzz.'),
  S('voltypus', 'Voltypus', 'volt', 'uncommon', 'trickster', ['zapnip', 'arcdart', 'staticfield', 'overcharge'], 'amplify',
    { plan: 'quad', size: 0.1, colors: { main: '#6a4a3a', belly: '#c8a080', accent: '#f2d43a', glow: '#fff59a' }, parts: ['face-bill', 'tail-fin', 'extra-glow-eyes'] },
    'A river platypus that hunts by feeling the tiny sparks of living things. Its bill crackles before it strikes.'),
  S('coilemur', 'Coilemur', 'volt', 'rare', 'striker', ['zapnip', 'overcharge', 'arcdart', 'hustle'], 'sharpeyes',
    { plan: 'biped', size: 0.13, colors: { main: '#d8d4cc', belly: '#ffffff', accent: '#2a2a33', glow: '#fff59a' }, parts: ['tail-coil', 'extra-big-eyes', 'ears-round'] },
    'A lemur whose ringed tail is a copper coil. It winds it up by spinning, then lets the whole charge go at once.'),
  S('stormtapir', 'Stormtapir', 'volt', 'epic', 'warden', ['zapnip', 'stormsnort', 'arcdart', 'staticfield'], 'thickhide',
    { plan: 'quad', size: 0.2, colors: { main: '#2a2e3a', belly: '#e8e8f0', accent: '#5a6aa8', glow: '#fff59a' }, parts: ['face-trunk', 'back-cloud', 'tail-stub', 'extra-glow-eyes'] },
    'A heavy tapir with a storm cloud riding its back. Its snort is the thunder; nobody wants to hear what the sneeze does.'),

  // ------------------------------------------------------------------ frost
  S('cubecrab', 'Cubecrab', 'frost', 'common', 'warden', ['rimenip', 'sleetdart', 'brace', 'frostpatch'], 'thickhide',
    { plan: 'crab', size: 0.07, colors: { main: '#e87a5a', belly: '#ffd0b8', accent: '#bfe8ff', glow: '#ffffff' }, parts: ['extra-shell-ice', 'extra-big-eyes'] },
    'A hermit crab that lives in an ice cube instead of a shell. It moves house every spring, in a hurry.'),
  S('frillfrost', 'Frillfrost', 'frost', 'uncommon', 'mystic', ['rimenip', 'sleetdart', 'frostpatch', 'whiteout'], 'slippery',
    { plan: 'serpent', size: 0.08, colors: { main: '#e8f0ff', belly: '#ffffff', accent: '#7ac0f0', glow: '#e6fbff' }, parts: ['extra-frill', 'extra-big-eyes', 'tail-fin'] },
    'A smiling cave salamander with frills of frost. The frost grows thicker the colder the water around it.'),
  S('hoarstag', 'Hoarstag', 'frost', 'rare', 'skirmisher', ['rimenip', 'sleetdart', 'hustle', 'whiteout'], 'swift',
    { plan: 'quad', size: 0.18, colors: { main: '#c8d8e8', belly: '#ffffff', accent: '#8ab8e0', glow: '#e6fbff' }, parts: ['horn-crystal', 'tail-stub', 'ears-long'] },
    'A pale deer with antlers of growing ice. Each winter they branch once more; the oldest look like frozen trees.'),
  S('glaciwyrm', 'Glaciwyrm', 'frost', 'epic', 'mystic', ['rimenip', 'glacierbreath', 'frostpatch', 'sleetdart'], 'amplify',
    { plan: 'serpent', size: 0.2, colors: { main: '#9ac8e8', belly: '#e8f4ff', accent: '#3a6a9a', glow: '#ffffff' }, parts: ['back-ice', 'horn-crystal', 'wings-crystal', 'tail-fin'] },
    'A long ice wyrm that sleeps inside glaciers. When it wakes, the glacier moves with it.'),

  // ------------------------------------------------------------------ shade
  S('duskmoth', 'Duskmoth', 'shade', 'common', 'trickster', ['shadenip', 'gloomdart', 'hustle', 'nightveil'], 'nightborn',
    { plan: 'float', size: 0.07, colors: { main: '#3a2e4a', belly: '#6a5a7a', accent: '#b99cff', glow: '#d0c0ff' }, parts: ['wings-moth', 'ears-long', 'extra-glow-eyes'] },
    'A soft dark moth that drinks the last light of evening. Where a flock lands, the shadows look deeper.'),
  S('fadeleon', 'Fadeleon', 'shade', 'uncommon', 'trickster', ['shadenip', 'fadestep', 'gloomdart', 'nightveil'], 'slippery',
    { plan: 'quad', size: 0.1, colors: { main: '#4a3a6a', belly: '#8a7aa8', accent: '#2a1f3a', glow: '#b99cff' }, parts: ['tail-coil', 'extra-big-eyes', 'extra-frill'] },
    'A chameleon that does not change color: it fades. Only its curled tail and its eyes stay to show it was there.'),
  S('ayegloom', 'Ayegloom', 'shade', 'rare', 'mystic', ['shadenip', 'gloomdart', 'fadestep', 'nightveil'], 'nightborn',
    { plan: 'biped', size: 0.12, colors: { main: '#2a2430', belly: '#4a4050', accent: '#ffcf4a', glow: '#ffcf4a' }, parts: ['ears-long', 'extra-finger', 'extra-glow-eyes', 'tail-fluffy'] },
    'A long-fingered night climber with lantern eyes. It taps on hollow trees and listens to what answers.', { 18: 'eclipsewing' }),
  S('eclipsmoth', 'Eclipsmoth', 'shade', 'epic', 'bruiser', ['shadenip', 'eclipsewing', 'gloomdart', 'nightveil'], 'sharpeyes',
    { plan: 'float', size: 0.18, colors: { main: '#1a1628', belly: '#3a2e4a', accent: '#ffcf4a', glow: '#fff2b0' }, parts: ['wings-moth', 'extra-ring', 'extra-glow-eyes', 'ears-long'] },
    'A great moth with a ring of light on its wings, like the sun hiding behind the moon. Seen once a year, if that.'),

  // ------------------------------------------------------------------ lumen
  S('glowkka', 'Glowkka', 'lumen', 'common', 'mystic', ['glintnip', 'prismray', 'glowmend', 'daybreak'], 'sunlit',
    { plan: 'biped', size: 0.08, colors: { main: '#c8a070', belly: '#f0dcc0', accent: '#ffe9a8', glow: '#fffbe6' }, parts: ['extra-cheeks', 'ears-round', 'tail-stub', 'extra-big-eyes'] },
    'A small marsupial that is always smiling. Its round cheeks store sunlight and glow softly all night.'),
  S('prismbill', 'Prismbill', 'lumen', 'uncommon', 'striker', ['glintnip', 'prismray', 'hustle', 'daybreak'], 'sharpeyes',
    { plan: 'bird', size: 0.13, colors: { main: '#2a2a2a', belly: '#f0f0e8', accent: '#ffcf4a', glow: '#fffbe6' }, parts: ['horn-casque', 'face-beak', 'tail-fan', 'wings-feather'] },
    'A hornbill with a glass casque on its beak. Sunlight through the casque splits into a rainbow it can aim.'),
  S('sunjelly', 'Sunjelly', 'lumen', 'rare', 'mystic', ['glintnip', 'suncore', 'glowmend', 'prismray'], 'regen',
    { plan: 'float', size: 0.14, colors: { main: '#fff2c8', belly: '#ffe08a', accent: '#ffb347', glow: '#fffbe6' }, parts: ['extra-halo', 'tail-fin', 'extra-glow-eyes'] },
    'A floating jellyfish with a little sun at its heart. It drifts above the clouds at noon to fill up.'),

  // ------------------------------------------------------------------ echo
  S('chirpit', 'Chirpit', 'echo', 'common', 'skirmisher', ['clicknip', 'chirpring', 'hustle', 'resonate'], 'swift',
    { plan: 'bug', size: 0.06, colors: { main: '#6a8a3a', belly: '#a8c870', accent: '#e06aa8', glow: '#ffb3d9' }, parts: ['ears-long', 'extra-big-eyes', 'wings-membrane'] },
    'A cricket that drums on its own wing cases. A whole field of them keeps perfect time.'),
  S('boombat', 'Boombat', 'echo', 'uncommon', 'trickster', ['clicknip', 'chirpring', 'resonate', 'boomchord'], 'amplify',
    { plan: 'float', size: 0.1, colors: { main: '#4a3a4a', belly: '#8a6a7a', accent: '#e06aa8', glow: '#ffb3d9' }, parts: ['ears-speaker', 'wings-membrane', 'extra-big-eyes'] },
    'A bat with ears shaped like speaker cones. It can whisper across a valley, or shout and knock down a fence.'),
  S('hymnatee', 'Hymnatee', 'echo', 'rare', 'warden', ['clicknip', 'hymnwave', 'brace', 'chirpring'], 'regen',
    { plan: 'float', size: 0.17, colors: { main: '#9aa0b0', belly: '#d8d8e0', accent: '#e06aa8', glow: '#ffb3d9' }, parts: ['face-snout', 'tail-fin', 'wings-fin', 'extra-whiskers'] },
    'A gentle sea cow that sings. Its songs carry for miles under water, and calm anything that hears them.'),

  // ------------------------------------------------------------------ mythic (rift)
  S('voidkoi', 'Voidkoi', 'rift', 'mythic', 'trickster', ['foldnip', 'riftlance', 'fold', 'collapse'], 'riftborn',
    { plan: 'float', size: 0.18, colors: { main: '#14102a', belly: '#2a1f5c', accent: '#ff6a8a', glow: '#7af0ff' }, parts: ['tail-fin', 'wings-fin', 'extra-stars', 'extra-whiskers'] },
    'A koi that swims through folds in space. People who see one say the stars on its scales are the real sky, seen from behind.'),
  S('orrerine', 'Orrerine', 'rift', 'mythic', 'mystic', ['foldnip', 'collapse', 'riftlance', 'fold'], 'riftborn',
    { plan: 'quad', size: 0.22, colors: { main: '#1a1838', belly: '#e8e4ff', accent: '#ffcf4a', glow: '#7af0ff' }, parts: ['horn-spiral', 'extra-ring', 'extra-stars', 'extra-mane', 'tail-fluffy'] },
    'A star-maned goat with tiny planets circling its horn. Old maps mark where it was seen with a circle and nothing else.'),
];
export const BY_SPECIES = Object.fromEntries(SPECIES.map(s => [s.id, s]));

// Passive talents (one per species).
export const TALENTS = {
  waxseal:   { name: 'Wax Seal',   desc: 'The first hit it takes in a battle is halved.' },
  thickhide: { name: 'Thick Hide', desc: 'Takes 15% less from basic moves.' },
  sharpeyes: { name: 'Sharp Eyes', desc: '+10% chance of a critical hit.' },
  regen:     { name: 'Rest Up',    desc: 'Heals 1% a second while standing still.' },
  amplify:   { name: 'Amplify',    desc: 'Its statuses last 30% longer.' },
  swift:     { name: 'Swift',      desc: 'Moves 12% faster on the table.' },
  slippery:  { name: 'Slippery',   desc: 'Statuses on it wear off 35% sooner.' },
  grounded:  { name: 'Grounded',   desc: 'Can not be shoved or pulled.' },
  sturdy:    { name: 'Last Stand', desc: 'Survives one knockout hit with 1 health, once a battle.' },
  nightborn: { name: 'Nightborn',  desc: 'Dodges 15% of shots in night places.' },
  sunlit:    { name: 'Sunlit',     desc: '+15% power in daylight places.' },
  riftborn:  { name: 'Riftborn',   desc: 'Its shots pass through rocks.' },
};

// Quirks: every caught kinling has one. +10% to one stat, -10% to another (Mellow and Curious change nothing).
export const QUIRKS = {
  gutsy:   { name: 'Gutsy',   up: 'hp',  down: 'foc' },
  prickly: { name: 'Prickly', up: 'pow', down: 'foc' },
  fierce:  { name: 'Fierce',  up: 'pow', down: 'hp' },
  wild:    { name: 'Wild',    up: 'pow', down: 'spd' },
  steady:  { name: 'Steady',  up: 'grd', down: 'spd' },
  stoic:   { name: 'Stoic',   up: 'grd', down: 'foc' },
  zippy:   { name: 'Zippy',   up: 'spd', down: 'grd' },
  plucky:  { name: 'Plucky',  up: 'spd', down: 'hp' },
  sly:     { name: 'Sly',     up: 'spd', down: 'pow' },
  dreamy:  { name: 'Dreamy',  up: 'foc', down: 'pow' },
  keen:    { name: 'Keen',    up: 'foc', down: 'hp' },
  stout:   { name: 'Stout',   up: 'hp',  down: 'spd' },
  mellow:  { name: 'Mellow',  up: null,  down: null },
  curious: { name: 'Curious', up: null,  down: null },
};
export const QUIRK_IDS = Object.keys(QUIRKS);
export const STAT_NAMES = { hp: 'Health', pow: 'Power', grd: 'Guard', spd: 'Speed', foc: 'Focus' };

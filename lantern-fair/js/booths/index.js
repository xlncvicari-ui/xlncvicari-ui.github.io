// Every booth in the fair. A round draws 9 or 18 of these at random.
// Each id is a file in this folder (./<id>.js) whose default export extends Booth.
export const BOOTH_IDS = [
  'bottles',     // Milk Bottle Stack
  'rings',       // Ring Toss (bottle necks)
  'skee',        // Skee Roll
  'cans',        // Tin Can Alley
  'bucket',      // Bushel Basket
  'hoops',       // Hoop Shot
  'fishbowl',    // Fishbowl Toss
  'dunk',        // Dunk Tank
  'bowling',     // Pin Alley
  'beanbag',     // Bean Bag Board
  'horseshoes',  // Horseshoes
  'hoopla',      // Peg Hoopla
  'tire',        // Tire Swing Toss
  'striker',     // High Striker
  'whack',       // Whack-a-Critter
  'frogbog',     // Frog Bog
  'duckpond',    // Hook-a-Duck
  'balloons',    // Balloon Darts
  'archery',     // Suction-Cup Archery
  'planes',      // Paper Plane Rings
  'skipping',    // Stone Skipping
  'squirt',      // Squirt Race
  // added 2026-12-07 (owner asked for more kinds of games)
  'shuffle',     // Shuffleboard
  'bocce',       // Bocce Green
  'slingshot',   // Slingshot Gallery
  'discs',       // Disc Baskets
  'starcatch',   // Star Catch
  'drums',       // Lantern Drums
  'cupstack',    // Cup Stack
  'juggle',      // Juggle Jam
  // added 2026-12-08 (owner: more interactive games, shooting ones especially)
  'corkgun',     // Cork Gallery (pop-gun shooting gallery)
  'cannon',      // Cannon Castle (load, aim, fire)
  'tiltmaze',    // Tilt Maze (tilt the board, roll the marble home)
  'bubbles',     // Bubble Garden (grow a bubble with the wand, float it through hoops)
];
// Europa (2026-12-08): a world of its own with booths you only find there.
export const EUROPA_IDS = [
  'icecurl',     // Ice Curl (a stone down a banked ice chute onto the house)
  'geyser',      // Geyser Pop (toss a ball into a geyser as it blows)
  'stonestack',  // Stone Stack (a zen cairn on the beach)
  'bells',       // Temple Bells (ring the melody in order)
  'snowfort',    // Snowball Fort (pack snowballs, hit the snow-sprites)
  'jellyscoop',  // Jelly Scoop (net the glowing jellies into the lantern jar)
];
// added 2026-12-09 (owner: every world should have lots of games; reuse only the best kinds; more shooting games)
export const EARTH_NEW = ['skeet', 'quickdraw'];                    // Lantern Skeet, Quickdraw
export const MARS_IDS = ['meteor', 'lasers', 'lowghoops', 'crater'];    // Meteor Blaster, Laser Mirrors, Low-G Hoops, Crater Roll
export const TITAN_IDS = ['canalcannon', 'crossbow', 'ringsaturn'];     // Canal Cannons, Carnevale Crossbow, Ring Saturn
// the classics that travel: the strongest kinds, repainted in each world's colours
const BEST = { europa: ['bottles', 'rings', 'skee', 'hoops', 'archery', 'corkgun', 'slingshot', 'cans'],
  mars: ['hoops', 'cans', 'archery', 'bowling', 'whack', 'balloons', 'corkgun', 'cannon', 'tiltmaze'],
  titan: ['rings', 'skee', 'duckpond', 'skipping', 'squirt', 'slingshot', 'bottles', 'balloons', 'cannon'] };
BOOTH_IDS.push(...EARTH_NEW);
export const ALL_IDS = [...new Set([...BOOTH_IDS, ...EUROPA_IDS, ...MARS_IDS, ...TITAN_IDS])];
// which booths stand in each world (each world's own games first)
export const REALM_BOOTHS = { earth: BOOTH_IDS, europa: [...EUROPA_IDS, ...BEST.europa], mars: [...MARS_IDS, ...BEST.mars], titan: [...TITAN_IDS, ...BEST.titan] };
export const homeRealm = id => MARS_IDS.includes(id) ? 'mars' : TITAN_IDS.includes(id) ? 'titan' : EUROPA_IDS.includes(id) ? 'europa' : 'earth';
export const realmBooths = realm => REALM_BOOTHS[realm] || BOOTH_IDS;

const cache = new Map();
export async function loadBooth(id) {
  if (!cache.has(id)) cache.set(id, import(`./${id}.js`).then(m => m.default).catch(e => { console.warn('booth not available:', id, e.message); return null; }));
  return cache.get(id);
}
export async function loadBooths(ids = ALL_IDS) {
  const out = {};
  for (const id of ids) { const c = await loadBooth(id); if (c) out[id] = c; }
  return out;
}

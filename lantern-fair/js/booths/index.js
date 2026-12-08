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
];

const cache = new Map();
export async function loadBooth(id) {
  if (!cache.has(id)) cache.set(id, import(`./${id}.js`).then(m => m.default).catch(e => { console.warn('booth not available:', id, e.message); return null; }));
  return cache.get(id);
}
export async function loadBooths(ids = BOOTH_IDS) {
  const out = {};
  for (const id of ids) { const c = await loadBooth(id); if (c) out[id] = c; }
  return out;
}

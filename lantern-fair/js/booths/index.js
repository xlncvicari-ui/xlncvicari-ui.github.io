// Every booth in the fair, world by world (2026-12-10, the owner: "4 sections of games that flow into each other on
// each planet, 8 games per section, and the minigame types completely different on every planet").
// Each id is a file in this folder (./<id>.js) whose default export extends Booth. No booth stands in two worlds.
// A round draws 9 or 18 of the current world's booths at random. A missing file is skipped (the fair still builds).
export const SECTIONS = {
  earth: [
    { id: 'midway', name: 'The Midway', ids: ['bottles', 'rings', 'cans', 'bucket', 'hoops', 'fishbowl', 'dunk', 'hoopla'] },
    { id: 'lanes', name: 'Lantern Lanes', ids: ['skee', 'bowling', 'beanbag', 'horseshoes', 'shuffle', 'bocce', 'discs', 'putting'] },
    { id: 'tinker', name: 'Tinker Yard', ids: ['striker', 'whack', 'frogbog', 'juggle', 'cupstack', 'corkgun', 'quickdraw', 'barhang'] },
    { id: 'sky', name: 'Skyward Green', ids: ['balloons', 'archery', 'planes', 'tire', 'slingshot', 'cannon', 'skeet', 'longdrive'] },
  ],
  europa: [
    { id: 'shore', name: 'Ice Shore', ids: ['icecurl', 'puckshot', 'icefish', 'icexylo', 'tops', 'chisel', 'snowflake', 'starcatch'] },
    { id: 'garden', name: 'Zen Garden', ids: ['bells', 'stonestack', 'taichi', 'singbowl', 'teapour', 'bonsai', 'sandrake', 'daruma'] },
    { id: 'cove', name: 'Snow Cove', ids: ['snowfort', 'geyser', 'jellyscoop', 'kendama', 'fireflies', 'koifeed', 'mochi', 'fanfeather'] },
    { id: 'terrace', name: 'Lantern Terrace', ids: ['bubbles', 'drums', 'skylanterns', 'kite', 'kyudo', 'breathorb', 'telescope', 'lotus'] },
  ],
  mars: [
    { id: 'boulevard', name: 'Rocket Boulevard', ids: ['meteor', 'lasers', 'darts', 'paintsplat', 'tesla', 'ricochet', 'laserharp', 'robobox'] },
    { id: 'dome', name: 'Crystal Dome', ids: ['lowghoops', 'tiltmaze', 'claw', 'pinball', 'airhockey', 'pingpong', 'gyro', 'stacker'] },
    { id: 'canyon', name: 'Canyon Lanes', ids: ['crater', 'rocket', 'javelin', 'gravsling', 'dustdevil', 'drone', 'metcatch', 'slotcars'] },
    { id: 'roveryard', name: 'Rover Yard', ids: ['mining', 'magnet', 'satellite', 'seedshot', 'cables', 'rcrover', 'goldpan', 'vortex'] },
  ],
  titan: [
    { id: 'piazza', name: 'Piazza of Masks', ids: ['ringsaturn', 'fencing', 'flagtoss', 'marionette', 'masque', 'plates', 'pizza', 'organ'] },
    { id: 'canal', name: 'Grand Canal', ids: ['canalcannon', 'skipping', 'squirt', 'duckpond', 'gondola', 'regatta', 'fountain', 'boatpush'] },
    { id: 'arsenale', name: 'The Arsenale', ids: ['crossbow', 'trebuchet', 'hatchet', 'joust', 'fireworks', 'bottleship', 'glass', 'brassring'] },
    { id: 'gardens', name: 'Saturn Gardens', ids: ['raincatch', 'tightrope', 'orrery', 'balloonburner', 'mosaic', 'sailtrim', 'pendulum', 'clockbirds'] },
  ],
};
// Thrill rides (2026-12-11, the owner: "games with movement, like riding a bull that throws you around"): the only booths
// that move your view. One per world, standing on its own past the Ferris wheel with a warning sign. Always open in free
// play; drawn into rounds only when everyone playing has Motion games turned on (wrist menu, Settings).
export const THRILL = { earth: 'bullride', europa: 'surfwave', mars: 'rocketrodeo', titan: 'rapids' };
export const THRILL_IDS = Object.values(THRILL);
export const REALMS = Object.keys(SECTIONS);
export const REALM_BOOTHS = Object.fromEntries(REALMS.map(r => [r, SECTIONS[r].flatMap(s => s.ids)]));
export const BOOTH_IDS = REALM_BOOTHS.earth;
export const EUROPA_IDS = REALM_BOOTHS.europa, MARS_IDS = REALM_BOOTHS.mars, TITAN_IDS = REALM_BOOTHS.titan;
export const ALL_IDS = [...REALMS.flatMap(r => REALM_BOOTHS[r]), ...THRILL_IDS];
const HOME = Object.fromEntries([...REALMS.flatMap(r => REALM_BOOTHS[r].map(id => [id, r])), ...REALMS.map(r => [THRILL[r], r])]);
export const homeRealm = id => HOME[id] || 'earth';
export const realmBooths = realm => [...(REALM_BOOTHS[realm] || BOOTH_IDS), THRILL[realm] || THRILL.earth];
export const sectionOf = id => { for (const r of REALMS) for (const s of SECTIONS[r]) if (s.ids.includes(id)) return s; return null; };

const cache = new Map();
export async function loadBooth(id) {
  if (!cache.has(id)) cache.set(id, import(`./${id}.js`).then(m => m.default).catch(e => { if (!/Cannot find|Failed to fetch|ERR_MODULE_NOT_FOUND|404/.test(e.message)) console.warn('booth not available:', id, e.message); return null; }));
  return cache.get(id);
}
export async function loadBooths(ids = ALL_IDS) {
  const out = {};
  const got = await Promise.all(ids.map(id => loadBooth(id)));
  ids.forEach((id, i) => { if (got[i]) out[id] = got[i]; });
  return out;
}

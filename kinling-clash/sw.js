// Kinling Clash app: plays offline after the first launch. Always tries the live file first so updates arrive right away.
const CACHE = 'kinling-clash-app-26d9ea89cd';
const FILES = ["./","./?app=1","fonts/OFL-Fredoka.txt","fonts/fredoka-latin-500-normal.woff2","fonts/fredoka-latin-700-normal.woff2","icons/icon-192.png","icons/icon-512.png","icons/maskable-512.png","index.html","js/core/audio.js","js/core/input.js","js/core/throw.js","js/core/ui.js","js/core/util.js","js/data/affinities.js","js/data/biomes.js","js/data/moves.js","js/data/roster.js","js/game/battlemode.js","js/game/battleview.js","js/game/charms.js","js/game/console.js","js/game/explore.js","js/game/fx.js","js/game/home.js","js/game/look.js","js/game/save.js","js/game/sfx.js","js/game/wrist.js","js/main.js","js/sim/ai.js","js/sim/arena.js","js/sim/battle.js","js/sim/capture.js","js/sim/kinling.js","js/sim/rng.js","js/sim/wild.js","js/view/creatures.js","js/view/kinview.js","js/view/world.js","lib/THREE-LICENSE.txt","lib/addons/BufferGeometryUtils.js","lib/three.core.js","lib/three.module.js","manifest.webmanifest"];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(f).catch(() => null))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('kinling-clash-app-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // no-cache: ask for the newest file (GitHub Pages lets browsers keep a copy for 10 minutes otherwise); offline, use the saved one
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; })
    .catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || Response.error())));
});

// Beatbox Lab service worker: the app opens from this phone, with or without the HQ.
// Made from _tools/phone-sw/template.js by `node _tools/phone-sw/install.mjs`. Change the template, not this copy.
// - The first visit saves the WHOLE app (it follows every script, style, icon and data file starting at index.html).
// - When the HQ answers within 3 seconds you get the newest version; if not (PC off, Tailscale off or half-connected)
//   the saved copy opens. After a miss it uses the saved copy for 30 s so every file doesn't wait again.
// - Only files inside this app's folder are kept. /api/ and other apps are never touched.
const APP = 'Beatbox Lab', CACHE = 'beatbox-lab-v1';
const PAGE_WAIT_MS = 3000, FILE_WAIT_MS = 8000, OFFLINE_HOLD_MS = 30e3, SAVE_LIMIT_MS = 30e3;
let offlineUntil = 0, saving = null;

const scope = () => self.registration.scope;
const keyOf = (url) => { const u = new URL(url); u.search = ''; u.hash = ''; return u.href; };
const DONE = () => scope() + '__saved';   // written only once every file is in; until then each visit tries again

// Which local files does this file use?
function linksIn(url, text) {
  const out = [], add = (re, base) => { for (const m of text.matchAll(re)) out.push([m[1], base]); };
  if (/\.html$|\/$/.test(url)) add(/(?:src|href)=["']([^"'#?:$]+\.(?:m?js|css|png|svg|json|webmanifest|woff2))["']/g, url);
  if (/\.css$/.test(url)) add(/url\(["']?([^"')#?:]+)["']?\)/g, url);
  if (/\.(?:m?js|html)$|\/$/.test(url)) {
    add(/(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g, url);
    add(/new URL\(\s*["'](\.{1,2}\/[^"']+)["']/g, url);
    add(/fetch\(\s*["']([^"'`:?$]+\.\w+)["']/g, scope());   // fetch() counts from the page, not the script
  }
  return out.map(([f, base]) => keyOf(new URL(f, base).href)).filter((u) => u.startsWith(scope()));
}
async function saveApp() {
  const c = await caches.open(CACHE), seen = new Set(), todo = ['index.html', 'manifest.json', 'manifest.webmanifest', 'icon-180.png'].map((f) => scope() + f);
  const optional = new Set(todo.slice(1));
  let complete = true;
  while (todo.length) {
    const batch = todo.splice(0).filter((u) => !seen.has(u) && seen.add(u));
    await Promise.all(batch.map(async (url) => {
      try {
        const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(SAVE_LIMIT_MS) });
        if (r.status !== 200) { if (r.status !== 404) complete = false; else if (url.endsWith('/index.html')) complete = false; return; }
        const res = await plain(r);
        if (/\.(?:html|css|m?js)$/.test(url)) todo.push(...linksIn(url, await res.clone().text()));
        if (url.endsWith('/index.html')) await c.put(scope(), res.clone());
        await c.put(url, res);
      } catch (_) { if (!optional.has(url)) complete = false; }
    }));
  }
  if (complete) await c.put(DONE(), new Response('ok'));
}
const saveOnce = () => (saving ||= saveApp().catch(() => {}).finally(() => { saving = null; }));

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(saveOnce()); });
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE && [].includes(k)) await caches.delete(k);   // this app's own old copies only
  await self.clients.claim();
})()));

// Safari won't take a redirected answer from a service worker; copy it into a plain one.
async function plain(res) {
  if (!res.redirected) return res;
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
}
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function answer(e) {
  const req = e.request, page = req.mode === 'navigate', key = keyOf(req.url);
  const c = await caches.open(CACHE);
  const saved = (await c.match(key)) || (page ? await c.match(scope() + 'index.html') : undefined);
  if (saved && Date.now() < offlineUntil) return saved;
  const net = fetch(req).then(async (r) => {
    offlineUntil = 0;
    const res = await plain(r);
    if (res.status === 200) await c.put(key, res.clone()).catch(() => {});   // a full phone must not stop the app opening
    return res;
  });
  e.waitUntil(net.then(async () => { if (page && !(await c.match(DONE()))) await saveOnce(); }).catch(() => {}));
  if (!saved) return net.catch(() => (page ? noCopyYet() : Response.error()));
  const fallback = (hold) => { if (hold) offlineUntil = Date.now() + OFFLINE_HOLD_MS; return saved.clone(); };
  return Promise.race([
    // A request the page itself cancelled says nothing about the HQ: no 30 s hold for that.
    net.then((r) => (r.ok ? r : fallback(false)), (err) => fallback(!err || err.name !== 'AbortError')),
    wait(page ? PAGE_WAIT_MS : FILE_WAIT_MS).then(() => fallback(true)),
  ]);
}
function noCopyYet() {
  return new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<body style="background:#000;color:#ececec;font:16px -apple-system,sans-serif;padding:48px 20px"><h2>${APP} isn't saved on this phone yet</h2>
<p>Open it once with internet. After that it opens offline.</p><p><a style="color:#ffb340" href="">Try again</a></p></body>`,
  { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(scope()) || e.request.url.includes('/api/')) return;
  e.respondWith(answer(e));
});

// Big things that live outside the booth sections, one module each, built after the fair (2026-12-10):
//   Earth  mini golf: a course on the outskirts (minigolf.js)
//   Mars   go-karts: a garage and roads made for them, drive between rounds (karts.js)
// A module's default export is build(fair) -> { update(dt, head), dispose?(), walkable?(p) } (or a Promise of it).
// A module that fails to load or build is skipped, so the fair always opens.
const BY_REALM = { earth: ['./minigolf.js'], mars: ['./karts.js'] };

export async function buildExtras(fair) {
  const out = [];
  for (const path of BY_REALM[fair.realm] || []) {
    try {
      const m = await import(path);
      const x = await m.default(fair);
      if (x) out.push(x);
    } catch (e) { if (!/Cannot find|Failed to fetch|ERR_MODULE_NOT_FOUND|404/.test(e.message)) console.warn('extra not available:', path, e); }
  }
  return out;
}

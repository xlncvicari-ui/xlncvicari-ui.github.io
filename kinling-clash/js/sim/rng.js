// Seeded random (mulberry32), borrowed from Lantern Fair. The battle engine only ever uses this, never Math.random,
// so a battle replays exactly from its seed and its list of commands: that is what makes online play cheap later
// (both headsets run the same battle and only send each other the commands).
export function rng(seed = Date.now()) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * r());
  r.pick = arr => arr[Math.floor(r() * arr.length)];
  r.chance = p => r() < p;
  r.weighted = entries => {   // [[value, weight], ...]
    let sum = 0; for (const [, w] of entries) sum += w;
    let x = r() * sum;
    for (const [v, w] of entries) { x -= w; if (x <= 0) return v; }
    return entries[entries.length - 1][0];
  };
  r.state = () => a;
  return r;
}

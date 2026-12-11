// Life in the fair (2026-12-09, the owner: the open areas felt too empty; make it warmer, more welcoming and lively).
//  - PROPS fill the open ground between the plaza, the paths and the districts: food carts with striped canopies, picnic
//    tables under umbrellas (you can sit at them), flower planters, balloon bunches, barrels and crates, little lamp
//    posts, potted trees, plus a few things only each world has (beach umbrellas and surfboards on the Boardwalk,
//    pumpkins and iron lamps in Moonlit Hollow, wagasa parasols and tea tables on Europa, chrome lamp pylons and cactus
//    planters on Mars, mask kiosks and Venetian lamps on Titan). A flower ring borders the plaza. All of it is placed
//    by a seeded planner that keeps clear of booths, paths, seats and landmarks, and merges into one mesh.
//  - FAIRGOERS: a few caricature visitors in random prize outfits stroll round the plaza, stand at the district gates
//    and sit on benches. Ghosts to the physics (you walk through them); one draw call each.
import { THREE, V3, HEADLESS, rng } from '../core/util.js';
import { Kit } from '../core/kit.js';
import { FAIR_RADIUS } from './districts.js';
import { figurine, CATALOG, SKINS } from './cosmetics.js';
import { PAD } from './travel.js';

export function buildLife(fair) {
  const g = fair.game, p = fair.pal, st = fair.theme.style, night = fair.theme.isNight;
  const r = rng(fair.theme.id.length * 977 + 13), R = FAIR_RADIUS;
  const k = new Kit(g, fair.root, null);
  const placed = [];
  // ---- where things may go
  const booths = fair.booths.map(b => ({ b, w: b.shell?.w || b.info.shell?.w || 3, d: b.shell?.d || b.info.shell?.d || 5 }));
  const segs = (fair.plan?.districts || []).map(d => [d.origin.clone().setLength(7.2), d.entrance.clone()]);
  const segDist = (q, a, b) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, q.clone().sub(a).dot(ab) / ab.lengthSq())); return q.distanceTo(a.clone().addScaledVector(ab, t)); };
  const landmarks = [[new V3(0, 0, -9.5), 6.5], [new V3(0, 0, -7.1), 1.6], [PAD, 5], [new V3(2.3, 0, 13.8), 1.5], [new V3(-7.4, 0, 0.8), 3.6], [new V3(7.4, 0, 0.8), 3.2], [new V3(0, 0, 3.4), 2.2], [new V3(0, 0, 6.4), 2]];
  const free = (q, rad) => {
    const rr = Math.hypot(q.x, q.z);
    if (rr < 8.6 || rr > R - 6.5) return false;
    if (fair.keepOut?.(q.x, q.z, rad) || fair.thrillOut?.(q.x, q.z, rad)) return false;   // a world's own big things (Mars: the go-kart roads and garage)
    if (Math.abs(rr - 12.2) < 1.3 + rad) return false;   // the strollers' ring
    for (const [c, cr] of landmarks) if (Math.hypot(q.x - c.x, q.z - c.z) < cr + rad) return false;
    for (const [a, b] of segs) if (segDist(new V3(q.x, 0, q.z), new V3(a.x, 0, a.z), new V3(b.x, 0, b.z)) < 2.2 + rad) return false;
    for (const d of fair.plan?.districts || []) {
      const l = q.clone().sub(d.origin).applyAxisAngle(new V3(0, 1, 0), -d.yaw);
      if ((d.kind === 'circle' || d.kind === 'arc') && Math.hypot(l.x, l.z) < (d.ringR || 9) + 1) return false;
      if (d.kind === 'street' && Math.abs(l.x) < (d.street?.S || 3.4) + 5 && l.z < 9 && l.z > (d.street?.to ?? -30) - 2) return false;
      if (d.kind === 'lanes' && Math.abs(l.x) < (d.terrace?.w || 20) / 2 + 1.5 && l.z > -12 && l.z < 9) return false;
    }
    for (const { b, w, d } of booths) { const l = b.kit.toLocal(q); if (l.x > -w / 2 - 1.2 - rad && l.x < w / 2 + 1.2 + rad && l.z > -d - 1 - rad && l.z < 2.6 + rad) return false; }
    for (const s of fair.seats || []) if (Math.hypot(q.x - s.pos.x, q.z - s.pos.z) < 1.2 + rad) return false;
    for (const o of placed) if (Math.hypot(q.x - o.x, q.z - o.z) < o.r + rad + 0.6) return false;
    return true;
  };
  const spot = (rad, rMin = 9, rMax = R - 7) => { for (let t = 0; t < 60; t++) { const a = r() * Math.PI * 2, d = rMin + Math.sqrt(r()) * (rMax - rMin) /* spread evenly over the ground: the middle stays open and calm */, q = new V3(Math.sin(a) * d, 0, Math.cos(a) * d); if (free(q, rad)) { placed.push({ x: q.x, z: q.z, r: rad }); return q; } } return null; };
  const seat = (pos, yaw, h, kind = 'bench') => (fair.seats ||= []).push({ pos, yaw, h, kind });
  const C = [p.red, p.blue, p.yellow, p.green, p.pink, p.purple, p.teal, p.accent];
  const pick = a => a[Math.floor(r() * a.length)];

  // ---- the props
  const cart = q => {
    const yaw = Math.atan2(-q.x, -q.z), c1 = pick(C);
    k.box(1.4, 0.8, 0.8, [q.x, 0.6, q.z], p.cream, { rot: [0, yaw, 0], collide: true });
    k.box(1.42, 0.12, 0.82, [q.x, 1.02, q.z], c1, { rot: [0, yaw, 0] });
    for (const s of [-1, 1]) { const o = new V3(s * 0.6, 0, 0).applyAxisAngle(new V3(0, 1, 0), yaw); k.cyl(0.25, 0.25, 0.06, [q.x + o.x, 0.25, q.z + o.z], p.dark, { rot: [0, yaw, Math.PI / 2], seg: 12 }); k.cyl(0.03, 0.03, 1.2, [q.x + o.x * 1.1, 1.6, q.z + o.z * 1.1], p.metal, { seg: 6 }); }
    k.stripes(1.7, 0.08, 1.1, 6, [q.x, 2.2, q.z], [c1, p.white]);
    k.box(0.5, 0.35, 0.3, [q.x, 1.25, q.z], night ? p.bulb : p.yellow, { rot: [0, yaw, 0], glow: night });
  };
  const picnic = q => {
    const yaw = r() * Math.PI;
    k.box(1.6, 0.06, 0.8, [q.x, 0.74, q.z], p.wood, { rot: [0, yaw, 0], collide: true });
    for (const s of [-1, 1]) { const o = new V3(0, 0, s * 0.68).applyAxisAngle(new V3(0, 1, 0), yaw); k.box(1.6, 0.05, 0.3, [q.x + o.x, 0.45, q.z + o.z], p.wood, { rot: [0, yaw, 0], collide: true }); seat(new V3(q.x + o.x, 0, q.z + o.z), yaw + (s > 0 ? Math.PI : 0), 0.47, 'bench'); }
    k.cyl(0.03, 0.03, 2.3, [q.x, 1.15, q.z], p.metal, { seg: 6 });
    k.cone(1.3, 0.55, [q.x, 2.35, q.z], pick([p.cloth1, p.red, p.teal, p.yellow]), { seg: 10 });
  };
  const planter = q => {
    k.box(1.2, 0.4, 0.6, [q.x, 0.2, q.z], st === 'europa' ? p.stone : p.wood, { rot: [0, r() * 3, 0], collide: true });
    for (let i = 0; i < 6; i++) k.sphere(0.12 + r() * 0.06, [q.x - 0.45 + i * 0.18, 0.48 + r() * 0.08, q.z + (r() - 0.5) * 0.25], st === 'mars' ? pick([0x5aa878, 0x8ac46a]) : pick([p.pink, p.yellow, p.white, p.purple, p.red]), { seg: 6 });
  };
  const balloons = q => { k.cyl(0.04, 0.05, 1.1, [q.x, 0.55, q.z], p.metal, { seg: 6 }); for (let i = 0; i < 7; i++) { const a = i * 0.9; k.sphere(0.2, [q.x + Math.sin(a) * 0.3, 2.1 + (i % 3) * 0.3, q.z + Math.cos(a) * 0.3], C[i % C.length], { seg: 10, scale: [1, 1.2, 1] }); } };
  const barrels = q => { k.cyl(0.3, 0.3, 0.8, [q.x, 0.4, q.z], p.wood, { seg: 12, collide: true }); k.cyl(0.3, 0.3, 0.8, [q.x + 0.62, 0.4, q.z + 0.1], p.wood, { seg: 12, collide: true }); k.box(0.6, 0.6, 0.6, [q.x + 0.3, 1.1, q.z], p.cream, { rot: [0, 0.4, 0] }); };
  const lamp = q => { k.cyl(0.05, 0.07, 2.6, [q.x, 1.3, q.z], st === 'titan' || st === 'gothic' ? p.dark : p.post, { seg: 8 }); k.cyl(0.15, 0.17, 0.32, [q.x, 2.7, q.z], p.bulb, { glow: true, seg: 8 }); k.cone(0.22, 0.2, [q.x, 2.95, q.z], p.dark, { seg: 8 }); };
  const pottedTree = q => {
    k.cyl(0.35, 0.28, 0.5, [q.x, 0.25, q.z], st === 'mars' ? p.teal : p.cloth1, { seg: 10, collide: true });
    if (st === 'boardwalk') { for (let i = 0; i < 4; i++) k.cyl(0.06, 0.08, 0.5, [q.x, 0.7 + i * 0.45, q.z], 0x9a7a55, { seg: 6 }); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; k.box(0.25, 0.03, 1.0, [q.x + Math.sin(a) * 0.45, 2.45, q.z + Math.cos(a) * 0.45], 0x4f9e5a, { rot: [0.5, a, 0] }); } }
    else if (st === 'mars') { k.cyl(0.12, 0.14, 1.3, [q.x, 1.1, q.z], 0x5aa878, { seg: 8 }); for (const s of [-1, 1]) k.cyl(0.08, 0.09, 0.5, [q.x + s * 0.2, 1.25, q.z], 0x5aa878, { seg: 8, rot: [0, 0, s * 0.6] }); }
    else { k.cyl(0.05, 0.07, 1.0, [q.x, 0.9, q.z], 0x8a6a4a, { seg: 6 }); k.sphere(0.55, [q.x, 1.6, q.z], st === 'gothic' ? pick([0xc8642a, 0xd88a32]) : st === 'europa' ? pick([0xffd6e6, 0xd6f4ff]) : pick([0x6aa85a, 0x8fd48a]), { seg: 8 }); }
  };
  // things only each world has
  const special = {
    boardwalk: [q => { k.cyl(0.03, 0.03, 2.2, [q.x, 1.1, q.z], p.white, { seg: 6 }); k.cone(1.2, 0.5, [q.x, 2.3, q.z], pick([p.red, p.blue, p.yellow]), { seg: 12 }); k.box(1.6, 0.25, 0.6, [q.x + 0.8, 0.12, q.z], p.cloth2); },
      q => { for (let i = 0; i < 3; i++) k.box(0.45, 1.7, 0.06, [q.x + i * 0.5, 0.85, q.z], pick(C), { rot: [0.25, 0, 0] }); k.box(1.6, 0.08, 0.3, [q.x + 0.5, 1.6, q.z - 0.35], p.wood); }],
    gothic: [q => { for (let i = 0; i < 4; i++) k.sphere(0.22 + r() * 0.12, [q.x + (i - 1.5) * 0.45, 0.2, q.z + (r() - 0.5) * 0.4], 0xe0782a, { seg: 8, scale: [1, 0.8, 1] }); }, lamp],
    cloud: [balloons, q => { for (let i = 0; i < 4; i++) k.sphere(0.5, [q.x + i * 0.4, 0.4 + (i % 2) * 0.2, q.z], 0xffffff, { seg: 8 }); }],
    europa: [q => { k.cyl(0.02, 0.02, 2.1, [q.x, 1.05, q.z], p.wood, { seg: 6 }); k.cone(1.1, 0.45, [q.x, 2.15, q.z], 0xd84a3a, { seg: 16 }); k.box(1.0, 0.3, 0.6, [q.x + 0.9, 0.15, q.z], p.wood); k.cyl(0.06, 0.06, 0.1, [q.x + 0.9, 0.35, q.z], p.white, { seg: 8 }); },
      q => { k.cyl(0.25, 0.3, 0.3, [q.x, 0.15, q.z], p.stone, { seg: 10 }); k.cyl(0.04, 0.06, 0.5, [q.x, 0.5, q.z], 0x6a4a3a, { seg: 6, rot: [0, 0, 0.3] }); k.sphere(0.3, [q.x + 0.12, 0.85, q.z], 0x6a9a5a, { seg: 7, scale: [1.4, 0.5, 1] }); }],
    mars: [q => { k.cyl(0.1, 0.12, 3.2, [q.x, 1.6, q.z], 0xd8dcdf, { seg: 10 }); for (let i = 0; i < 3; i++) k.cyl(0.18 - i * 0.04, 0.18 - i * 0.04, 0.06, [q.x, 2.6 + i * 0.2, q.z], p.gold, { seg: 12 }); k.sphere(0.2, [q.x, 3.35, q.z], 0x9ff0e8, { glow: true, seg: 10 }); },
      q => { k.box(1.2, 0.5, 0.9, [q.x, 0.4, q.z], 0xd8dcdf, { collide: true }); for (const s of [-1, 1]) for (const t of [-1, 1]) k.cyl(0.18, 0.18, 0.1, [q.x + s * 0.5, 0.18, q.z + t * 0.5], p.dark, { rot: [0, 0, Math.PI / 2], seg: 10 }); k.cyl(0.03, 0.03, 0.6, [q.x, 0.95, q.z], p.metal, { seg: 6 }); k.box(0.3, 0.2, 0.05, [q.x, 1.3, q.z], p.gold); }],
    titan: [q => { k.box(1.2, 1.0, 0.7, [q.x, 0.5, q.z], p.wood, { collide: true }); k.stripes(1.4, 0.06, 0.9, 5, [q.x, 2.0, q.z], [p.cloth1, p.cloth2]); for (const s of [-1, 1]) k.cyl(0.03, 0.03, 1.0, [q.x + s * 0.6, 1.5, q.z], p.metal, { seg: 6 }); for (let i = 0; i < 4; i++) { k.sphere(0.12, [q.x - 0.45 + i * 0.3, 1.25, q.z + 0.3], pick([p.gold, p.white, p.cloth1, p.blue]), { seg: 8, scale: [1, 1.2, 0.4] }); } },
      q => { k.cyl(0.06, 0.08, 2.8, [q.x, 1.4, q.z], p.dark, { seg: 8 }); for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; k.box(0.4, 0.04, 0.04, [q.x + Math.sin(a) * 0.2, 2.75, q.z + Math.cos(a) * 0.2], p.dark, { rot: [0, a, 0] }); k.cyl(0.1, 0.12, 0.28, [q.x + Math.sin(a) * 0.4, 2.6, q.z + Math.cos(a) * 0.4], p.bulb, { glow: true, seg: 8 }); } }],
  }[st] || [];
  // calmer and more varied (2026-12-10, the owner: "a lot less of the same items, a different variety, less of a strain on
  // the eyes and the peripherals"): about 45 props instead of 140, each kind capped, more natural things than painted ones
  const stoneC = st === 'mars' ? 0x9a5a40 : st === 'europa' ? (p.stone ?? 0xb0aaa0) : st === 'titan' ? 0x8a7a68 : 0x9a968c;
  const birdbath = q => { k.cyl(0.08, 0.12, 0.8, [q.x, 0.4, q.z], stoneC, { seg: 10, collide: true }); k.cyl(0.34, 0.22, 0.1, [q.x, 0.85, q.z], stoneC, { seg: 16 }); k.cyl(0.3, 0.3, 0.02, [q.x, 0.9, q.z], st === 'mars' ? 0x5ac8d0 : 0x8ac8d8, { seg: 16 }); };
  const boulder = q => { k.sphere(0.5 + r() * 0.3, [q.x, 0.1, q.z], stoneC, { seg: 7, scale: [1.3, 0.7, 1], collide: true }); k.sphere(0.25, [q.x + 0.6, 0.05, q.z + 0.2], stoneC, { seg: 6, scale: [1.2, 0.6, 1] }); if (st !== 'mars') k.sphere(0.3, [q.x - 0.1, 0.42, q.z], 0x6a9a5a, { seg: 6, scale: [1.4, 0.35, 1] }); };
  const grass = q => { for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; k.cone(0.05, 0.5 + r() * 0.3, [q.x + Math.sin(a) * 0.18, 0.28, q.z + Math.cos(a) * 0.18], st === 'mars' ? 0xb89a6a : st === 'europa' ? 0xc8d8d0 : 0x7aa85a, { seg: 4, rot: [Math.sin(a) * 0.25, 0, Math.cos(a) * 0.25] }); } };
  const sundial = q => { k.cyl(0.3, 0.36, 0.7, [q.x, 0.35, q.z], stoneC, { seg: 12, collide: true }); k.cyl(0.32, 0.32, 0.03, [q.x, 0.72, q.z], p.gold, { seg: 16 }); k.box(0.02, 0.18, 0.22, [q.x, 0.82, q.z], p.dark, { rot: [0, 0.6, 0] }); };
  const chimes = q => { k.cyl(0.04, 0.05, 2.2, [q.x, 1.1, q.z], p.post, { seg: 6 }); k.box(0.5, 0.04, 0.04, [q.x, 2.2, q.z], p.post); for (let i = 0; i < 5; i++) k.cyl(0.012, 0.012, 0.3 + i * 0.05, [q.x - 0.2 + i * 0.1, 1.95 - i * 0.025, q.z], st === 'titan' || st === 'mars' ? p.gold : 0xc8d0d8, { seg: 6 }); };
  const kinds = [[picnic, 1.4, 5], [planter, 0.8, 4], [pottedTree, 0.6, 5], [boulder, 1.0, 5], [grass, 0.4, 6], [birdbath, 0.5, 2], [sundial, 0.5, 2], [chimes, 0.4, 3], [cart, 1.2, 3], [barrels, 0.9, 2], [lamp, 0.3, 4], [balloons, 0.5, 1], ...special.map((f, i) => [f, 1.0, i ? 1 : 2])];
  const used = new Map();
  let n = 0;
  const pools = [];
  for (let i = 0; i < 200 && n < 46; i++) { const [f, rad, cap] = kinds[i % kinds.length]; if ((used.get(f) || 0) >= cap) continue; const q = spot(rad); if (q) { f(q); n++; used.set(f, (used.get(f) || 0) + 1); if (f === lamp || f === cart || (special.includes(f) && st !== 'boardwalk')) pools.push(q); } }
  // quiet corners, in the spirit of guided tai chi and meditation spaces: a still reflecting pool with stepping stones,
  // a round deck with cushions to sit on, and one big shade tree with a bench, out where it's open and quiet
  const water = st === 'mars' ? 0x4ab8c0 : st === 'titan' ? 0x2a3a3c : st === 'europa' ? 0x9adbe8 : 0x6ab0c8;
  const pool = q => { k.cyl(2.2, 2.2, 0.03, [q.x, 0.02, q.z], water, { seg: 32 }); k.torus(2.2, 0.12, [q.x, 0.05, q.z], stoneC, { rot: [Math.PI / 2, 0, 0], seg: 32 }); for (let i = 0; i < 5; i++) k.cyl(0.22, 0.24, 0.08, [q.x - 1.6 + i * 0.8, 0.05, q.z + Math.sin(i) * 0.4], stoneC, { seg: 10 }); for (let i = 0; i < 6; i++) { const a = r() * 6.28, d = 0.6 + r() * 1.2; k.cyl(0.18, 0.18, 0.012, [q.x + Math.sin(a) * d, 0.045, q.z + Math.cos(a) * d], st === 'mars' ? 0x8ad0a0 : 0x5a9a5a, { seg: 8 }); if (i % 2 === 0) k.sphere(0.06, [q.x + Math.sin(a) * d, 0.08, q.z + Math.cos(a) * d], st === 'titan' ? p.gold : 0xffb7cf, { seg: 6 }); } };
  const deck = q => { k.cyl(2.0, 2.0, 0.12, [q.x, 0.06, q.z], st === 'europa' || st === 'titan' ? stoneC : p.wood, { seg: 24, collide: true }); k.torus(2.0, 0.04, [q.x, 0.12, q.z], p.trim, { rot: [Math.PI / 2, 0, 0], seg: 32 }); for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4, c = new V3(q.x + Math.sin(a) * 1.3, 0, q.z + Math.cos(a) * 1.3); k.cyl(0.26, 0.28, 0.1, [c.x, 0.17, c.z], i % 2 ? p.cloth1 : p.cloth2, { seg: 12 }); seat(c, Math.atan2(q.x - c.x, q.z - c.z) + Math.PI, 0.22, 'cushion'); } };
  const shadeTree = q => { k.cyl(0.25, 0.4, 3.2, [q.x, 1.6, q.z], 0x6a4a32, { seg: 9, collide: true }); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; k.sphere(1.4 + r() * 0.4, [q.x + Math.sin(a) * 1.2, 3.7 + r() * 0.6, q.z + Math.cos(a) * 1.2], st === 'europa' ? 0xffd6e6 : st === 'mars' ? 0x6ab88a : st === 'titan' ? 0x5a7a4a : 0x5a9a4a, { seg: 8, scale: [1, 0.7, 1] }); } const b = new V3(q.x + 1.8, 0, q.z); k.box(1.4, 0.07, 0.4, [b.x, 0.45, b.z], p.wood, { rot: [0, Math.PI / 2, 0], collide: true }); seat(b, -Math.PI / 2, 0.48, 'bench'); };
  for (const [f, rad] of [[pool, 2.8], [deck, 2.5], [shadeTree, 2.6]]) { const q = spot(rad, 24, R - 8); if (q) f(q); }
  // warm pools of light on the ground round lamps and carts at night: the cosy glow you walk through
  if (night && !HEADLESS && pools.length) {
    const geos = pools.map(q => new THREE.CircleGeometry(2.6, 20).rotateX(-Math.PI / 2).translate(q.x, 0.03, q.z));
    import('../../lib/addons/BufferGeometryUtils.js').then(({ mergeGeometries }) => {
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,190,110,0.55)'); gr.addColorStop(1, 'rgba(255,170,90,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      m.renderOrder = 2; fair.root.add(m);
    });
  }
  // a flower ring round the plaza edge, broken where the paths come in
  for (let i = 0; i < 36; i++) {
    const a = i / 36 * Math.PI * 2, q = new V3(Math.sin(a) * 7.9, 0, Math.cos(a) * 7.9);
    if (segs.some(([s]) => Math.abs(Math.atan2(s.x, s.z) - a) % (Math.PI * 2) < 0.22 || Math.abs(Math.abs(Math.atan2(s.x, s.z) - a) - Math.PI * 2) < 0.22)) continue;
    if (landmarks.some(([c, cr]) => Math.hypot(q.x - c.x, q.z - c.z) < cr * 0.8)) continue;
    k.box(0.9, 0.22, 0.35, [q.x, 0.11, q.z], st === 'europa' || st === 'titan' ? p.stone : p.wood, { rot: [0, a, 0] });
    for (let j = 0; j < 3; j++) k.sphere(0.1, [q.x + Math.cos(a) * (j - 1) * 0.28, 0.3, q.z - Math.sin(a) * (j - 1) * 0.28], st === 'mars' ? 0x5aa878 : [p.white, p.pink ?? 0xffb7cf, 0x9ad08a][(i + j) % 3], { seg: 6 });   // two soft colours and green, not a rainbow
  }
  k.commit();
  fair.propCount = n;
  if (!HEADLESS) fairgoers(fair, r);
}

// A few visitors: some stroll round the plaza, some stand at the gates, some sit. Their outfits come from the prize shop.
function fairgoers(fair, r) {
  const g = fair.game, mat = g.material(0, 'vertex'), people = [];
  const cat = c => CATALOG.filter(x => x.cat === c && !x.found);
  const look = () => ({ hat: pick(cat('hat')).id, shirt: pick(cat('shirt')).id, pet: r() < 0.25 ? pick(cat('pet')).id : 'pet-none' });
  function pick(a) { return a[Math.floor(r() * a.length)]; }
  const make = (scale) => { const lk = look(), sk = pick(SKINS), m = new THREE.Mesh(figurine(lk, sk), mat); m.scale.setScalar(scale); m.userData.look = lk; m.userData.skin = sk; fair.root.add(m); return m; };
  // strollers on a ring round the plaza
  for (let i = 0; i < 8; i++) people.push({ m: make(r() < 0.3 ? 2.4 : 3.2), kind: 'walk', a: r() * Math.PI * 2, R: 11.6 + r() * 0.8, v: (0.5 + r() * 0.35) * (r() < 0.5 ? 1 : -1), ph: r() * 6 });
  // standing at the district gates, looking in
  for (const d of fair.plan?.districts || []) {
    const e = d.entrance, toward = d.origin.clone().sub(e).setY(0).normalize(), side = new V3(-toward.z, 0, toward.x);
    for (const s of [-1, 1]) if (r() < 0.7) { const pos = e.clone().addScaledVector(side, s * 2.6).addScaledVector(toward, -0.6); people.push({ m: make(r() < 0.3 ? 2.4 : 3.2), kind: 'stand', pos, yaw: Math.atan2(toward.x, toward.z) + (r() - 0.5) * 0.8, ph: r() * 6 }); }
  }
  // sitting on a few seats (those seats are taken, so they leave the list you can sit on)
  const seats = fair.seats || [];
  for (let i = 0; i < 6 && seats.length > 10; i++) {
    const j = Math.floor(r() * seats.length), s = seats[j];
    if (!['bench', 'log', 'bleacher'].includes(s.kind)) continue;
    seats.splice(j, 1);
    people.push({ m: make(3.0), kind: 'sit', pos: s.pos.clone(), yaw: s.yaw + Math.PI, h: s.h, ph: r() * 6 });
  }
  fair.anim.push(dt => {
    const t = g.time;
    for (const P of people) {
      if (P.busy) continue;   // knocked over, getting up or walking home (npcs.js moves them then)
      if (P.kind === 'walk') {
        P.a += P.v * dt / P.R;
        const x = Math.sin(P.a) * P.R, z = Math.cos(P.a) * P.R;
        P.m.position.set(x, Math.abs(Math.sin(t * 5 + P.ph)) * 0.05, z);
        P.m.rotation.set(0, P.a + (P.v > 0 ? Math.PI / 2 : -Math.PI / 2), Math.sin(t * 5 + P.ph) * 0.04);
      } else if (P.kind === 'stand') {
        P.m.position.copy(P.pos); P.m.rotation.set(0, P.yaw + Math.sin(t * 0.4 + P.ph) * 0.3, Math.sin(t * 1.3 + P.ph) * 0.02);
      } else {
        P.m.position.set(P.pos.x, P.h - 0.3, P.pos.z); P.m.rotation.set(0, P.yaw, 0); P.m.scale.y = 3.0 * (0.94 + Math.sin(t * 1.1 + P.ph) * 0.01);
      }
    }
  });
  for (const P of people) { P.look = P.m.userData.look; P.skin = P.m.userData.skin; }
  fair.people = people;
}

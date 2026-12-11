// The standard booth around every game: deck, counter, side walls, back wall, striped awning with a scalloped edge,
// corner posts, a sign board and a string of bulbs. The theme decides colors and a few shapes.
// Booth-local frame: the player stands near (0, 0, 0+) facing -Z. The counter's front edge is at z = COUNTER_Z.
import { THREE } from '../core/util.js';
import { petGeometry } from '../game/cosmetics.js';
const Color = THREE.Color;

export const COUNTER_Z = -0.45, COUNTER_H = 0.95, COUNTER_D = 0.4;

// shell options (static info.shell on a booth): { w: 3, d: 5, h: 2.5, walls: true, back: true, roof: false, counter: true,
//   lane: false (a long open lane with low rails instead of walls), floor: true }
export function buildShell(booth) {
  const k = booth.kit, pal = booth.pal, st = booth.game.theme.style;
  const o = { w: 3, d: 5, h: 2.5, walls: true, back: true, roof: true, counter: true, lane: false, floor: true, ...(booth.info.shell || {}) };
  const W = o.w, D = o.d, H = o.h, hw = W / 2;
  booth.shell = o;

  // deck under the booth (and a step of deck where the player stands)
  if (o.floor) {
    k.colBox(W, 0.1, D - Math.abs(COUNTER_Z), [0, 0.05, (COUNTER_Z - D) / 2], null, 'wood', 'noteleport');
    k.colBox(W + 0.6, 0.06, 2.0, [0, 0.03, 0.55], null, 'wood');
    // planks: boards along the booth, two tones, the far end a little darker
    const nb = Math.max(6, Math.round(W / 0.22)), bw = W / nb, fl = new Color(pal.floor);
    for (let i = 0; i < nb; i++) k.box(bw * 0.97, 0.1, D - Math.abs(COUNTER_Z), [-W / 2 + bw * (i + 0.5), 0.05, (COUNTER_Z - D) / 2], fl.clone().multiplyScalar(i % 2 ? 0.93 : 1.0 + (i % 3) * 0.02), { shade: 0.1 });
    const nd = Math.round((W + 0.6) / 0.25), dw = (W + 0.6) / nd, dk = new Color(pal.deck);
    for (let i = 0; i < nd; i++) k.box(dw * 0.96, 0.06, 2.0, [-(W + 0.6) / 2 + dw * (i + 0.5), 0.03, 0.55], dk.clone().multiplyScalar(i % 2 ? 0.94 : 1.02), { shade: 0.05 });
  }
  if (o.counter) {
    const cz = COUNTER_Z - COUNTER_D / 2;
    k.box(W - 0.1, COUNTER_H - 0.06, COUNTER_D - 0.04, [0, (COUNTER_H - 0.06) / 2, cz], pal.trim, { collide: true, mat: 'wood' });
    k.box(W + 0.04, 0.06, COUNTER_D + 0.08, [0, COUNTER_H - 0.03, cz], pal.wood, { collide: true, mat: 'wood' });
    // painted front panel stripes
    const n = 6;
    for (let i = 0; i < n; i++) k.box((W - 0.3) / n * 0.86, 0.5, 0.012, [-(W - 0.3) / 2 + (W - 0.3) / n * (i + 0.5), 0.45, COUNTER_Z + 0.004], i % 2 ? pal.cloth1 : pal.cloth2, { collide: false });
  }
  if (o.lane) {
    // low rails both sides of an open lane
    for (const s of [-1, 1]) k.box(0.08, 0.25, D - 0.5, [s * hw, 0.125, -(D + 0.5) / 2], pal.wood, { collide: true, mat: 'wood' });
  } else if (o.walls) {
    // OPEN AIR (2026-12-07, the owner's notes: no hard walls, the sky is the focus). The catch walls are still there for
    // the balls, but invisible; what you see is a low painted fence, slim posts, and a sparse rope net above it.
    const L = D + COUNTER_Z, zc = (COUNTER_Z - D) / 2, wall = new Color(pal.wall);
    for (const s of [-1, 1]) {
      k.colBox(0.08, H, L, [s * hw, H / 2, zc], null, 'wood');
      // fence: boards to just under waist height, a capping rail
      const nb = Math.max(4, Math.round(L / 0.22)), bl = L / nb;
      for (let i = 0; i < nb; i++) k.box(0.04, 0.9, bl * 0.9, [s * hw, 0.45, COUNTER_Z - bl * (i + 0.5)], i % 2 ? pal.cloth1 : wall, { shade: 0.15 });
      k.box(0.08, 0.06, L, [s * hw, 0.93, zc], pal.trim, {});
      netWall(k, [s * hw, 0.96, COUNTER_Z], [s * hw, H, -D], pal.metal);
      for (let i = 0; i <= Math.ceil(L / 1.6); i++) { const z = Math.max(-D, COUNTER_Z - i * 1.6); k.cyl(0.03, 0.035, H, [s * hw, H / 2, z], pal.post, { seg: 6 }); }
      // prizes hang from the top rope by the counter (decoration: the shop's pets)
      if (L > 2.6 && o.prizes !== false) {
        const pets = ['pet-teddy', 'pet-bunny', 'pet-duck', 'pet-owl', 'pet-cat', 'pet-goldfish'];
        const z = COUNTER_Z - 0.7, id = pets[(booth.info.id.length + (s > 0 ? 1 : 0)) % pets.length];
        const g = petGeometry(id);
        if (g) { g.scale(2.0, 2.0, 2.0); g.rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2); g.translate(s * (hw - 0.12), 1.55, z); k.parts.push(g); k.cyl(0.006, 0.006, H - 1.95, [s * (hw - 0.1), (H + 1.95) / 2, z], pal.metal, { seg: 4 }); }
      }
    }
  }
  if (o.back && !o.lane) {
    k.colBox(W, H, 0.08, [0, H / 2, -D], null, 'wood');
    // a low painted backboard, a net above it, and the crest on a slim arch over the top
    k.box(W, 1.1, 0.06, [0, 0.55, -D], pal.wall, {});
    k.stripes(W - 0.2, 0.7, 0.01, 7, [0, 0.62, -D + 0.04], [pal.cloth1, pal.cloth2], {});
    k.box(W, 0.06, 0.1, [0, 1.12, -D], pal.trim, {});
    netWall(k, [-hw, 1.14, -D], [hw, H, -D], pal.metal);
    for (const s of [-1, 1]) k.cyl(0.035, 0.04, H + 0.3, [s * hw, (H + 0.3) / 2, -D], pal.post, { seg: 8 });
    k.torus(hw, 0.03, [0, H + 0.3, -D], pal.trim, { arc: Math.PI, seg: 20, tseg: 5 });
    k.cyl(0.3, 0.3, 0.04, [0, H + 0.3 + hw * 0.55, -D + 0.02], pal.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
    k.cyl(0.22, 0.22, 0.045, [0, H + 0.3 + hw * 0.55, -D + 0.03], pal.trim, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
  }
  // no ceiling: strings of bulbs across the open sky instead
  if (!o.lane && o.walls && o.roof !== false) {
    const L = D + COUNTER_Z;
    for (let j = 1; j <= Math.max(2, Math.round(L / 1.8)); j++) {
      const z = COUNTER_Z - j * L / (Math.max(2, Math.round(L / 1.8)) + 1), n = Math.round(W / 0.28);
      for (let i = 0; i <= n; i++) { const t = i / n, x = -hw + W * t, y = H + 0.05 - Math.sin(t * Math.PI) * 0.3; k.sphere(0.024, [x, y, z], i % 3 ? pal.bulb : pal.bulb2, { glow: true, seg: 5 }); }
      for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, x0 = -hw + W * t0, x1 = -hw + W * t1, y0 = H + 0.05 - Math.sin(t0 * Math.PI) * 0.3, y1 = H + 0.05 - Math.sin(t1 * Math.PI) * 0.3;
        k.box(Math.hypot(x1 - x0, y1 - y0), 0.006, 0.006, [(x0 + x1) / 2, (y0 + y1) / 2, z], pal.dark, { rot: [0, 0, Math.atan2(y1 - y0, x1 - x0)], ground: false }); }
    }
  }

  // corner posts and the awning
  const postH = o.lane ? 2.6 : H + 0.35;
  for (const s of [-1, 1]) k.cyl(0.06, 0.07, postH, [s * hw, postH / 2, COUNTER_Z + 0.02], pal.post, { collide: true, mat: 'wood', seg: 10 });
  const aw = W + 0.3, az0 = COUNTER_Z + 0.55, az1 = COUNTER_Z - 0.75, ay0 = postH - 0.25, ay1 = postH + 0.15;
  const slope = Math.atan2(ay1 - ay0, az0 - az1), len = Math.hypot(ay1 - ay0, az0 - az1);
  const stripes = 8;
  for (let i = 0; i < stripes; i++) {
    const x = -aw / 2 + aw / stripes * (i + 0.5);
    k.box(aw / stripes * 1.002, 0.03, len, [x, (ay0 + ay1) / 2, (az0 + az1) / 2], i % 2 ? pal.cloth1 : pal.cloth2, { rot: [slope, 0, 0], collide: false, ground: false });
    // scalloped edge
    k.cyl(aw / stripes / 2, aw / stripes / 2, 0.02, [x, ay0 - 0.02, az0 + 0.01], i % 2 ? pal.cloth1 : pal.cloth2, { rot: [Math.PI / 2, 0, 0], seg: 12, collide: false, ground: false });
  }
  // sign board above the awning (the text is a separate panel the game draws)
  k.box(Math.min(W - 0.2, 2.4), 0.5, 0.06, [0, ay1 + 0.32, (az0 + az1) / 2 - 0.1], pal.trim, { collide: false, ground: false });
  booth.signAt = { pos: [0, ay1 + 0.32, (az0 + az1) / 2 - 0.06], w: Math.min(W - 0.3, 2.3), h: 0.42 };

  // bulbs along the awning edge
  const bulbs = Math.round(W / 0.25);
  for (let i = 0; i <= bulbs; i++) k.sphere(0.022, [-aw / 2 + aw * i / bulbs, ay0 - 0.08, az0 + 0.02], i % 3 ? pal.bulb : pal.bulb2, { glow: true, seg: 6, collide: false });

  // theme touches
  if (st === 'gothic') {
    for (const s of [-1, 1]) {
      k.sphere(0.07, [s * hw, postH + 0.07, COUNTER_Z + 0.02], pal.metal, { collide: false });
      k.cone(0.03, 0.18, [s * hw, postH + 0.2, COUNTER_Z + 0.02], pal.metal, { collide: false });
    }
  } else if (st === 'europa') {
    // paper lanterns on the post tops
    for (const s of [-1, 1]) { k.cyl(0.08, 0.08, 0.2, [s * hw, postH + 0.12, COUNTER_Z + 0.02], pal.bulb2, { collide: false, glow: true, seg: 10 }); k.cyl(0.05, 0.08, 0.04, [s * hw, postH + 0.24, COUNTER_Z + 0.02], pal.dark, { collide: false, seg: 10 }); }
  } else if (st === 'cloud') {
    for (const s of [-1, 1]) k.sphere(0.09, [s * hw, postH + 0.05, COUNTER_Z + 0.02], pal.gold, { collide: false });
  } else {
    for (const s of [-1, 1]) k.cone(0.12, 0.3, [s * hw, postH + 0.12, COUNTER_Z + 0.02], pal.cloth1, { collide: false, seg: 10 });
  }
  return o;
}

// Where the item tray stands for a player on a line: in the middle, just in front of you (2026-12-10, the owner: "set up
// in the middle so each player can stand how they want with each item"), so either hand reaches it the same and it never
// swaps sides under you when the game learns which hand you throw with. 'side' is kept for booths that still pass it.
export function trayPos(line, side = 0) { return side ? [side * 0.42, 0, line - 0.12] : [0, 0, line - 0.4]; }

// A sparse rope net between two corners (an axis-aligned wall in the x=const or z=const plane): thin cords every 30 cm.
function netWall(k, a, b, color) {
  const [ax, ay, az] = a, [bx, by, bz] = b, cord = 0.008, step = 0.3;
  const alongX = Math.abs(bx - ax) > Math.abs(bz - az);
  const len = alongX ? Math.abs(bx - ax) : Math.abs(bz - az), h = by - ay;
  if (len <= 0 || h <= 0) return;
  for (let y = ay + step; y < by; y += step) {
    if (alongX) k.box(len, cord, cord, [(ax + bx) / 2, y, az], color, { ground: false, shade: 0 });
    else k.box(cord, cord, len, [ax, y, (az + bz) / 2], color, { ground: false, shade: 0 });
  }
  for (let t = 0; t <= len + 1e-6; t += step) {
    const x = alongX ? Math.min(ax, bx) + t : ax, z = alongX ? az : Math.min(az, bz) + t;
    k.box(cord, h, cord, [x, (ay + by) / 2, z], color, { ground: false, shade: 0 });
  }
}

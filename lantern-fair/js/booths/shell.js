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
    const L = D + COUNTER_Z, zc = (COUNTER_Z - D) / 2, wall = new Color(pal.wall);
    for (const s of [-1, 1]) {
      k.colBox(0.08, H, L, [s * hw, H / 2, zc], null, 'wood');
      k.box(0.08, H, L, [s * hw, H / 2, zc], wall.clone().multiplyScalar(0.8), {});
      // wainscot: vertical boards to waist height, a rail, then striped cloth hanging above
      const nb = Math.max(4, Math.round(L / 0.2)), bl = L / nb;
      for (let i = 0; i < nb; i++) k.box(0.02, 1.0, bl * 0.94, [s * (hw - 0.05), 0.55, COUNTER_Z - bl * (i + 0.5)], wall.clone().multiplyScalar(i % 2 ? 0.9 : 1.0), {});
      k.box(0.05, 0.06, L, [s * (hw - 0.06), 1.08, zc], pal.trim, {});
      const ns = Math.max(4, Math.round(L / 0.32)), sl = L / ns;
      for (let i = 0; i < ns; i++) k.box(0.015, H - 1.25, sl * 1.001, [s * (hw - 0.05), 1.1 + (H - 1.25) / 2, COUNTER_Z - sl * (i + 0.5)], i % 2 ? pal.cloth1 : pal.cloth2, { ground: false, shade: 0.1 });
      k.box(0.05, 0.08, L, [s * (hw - 0.06), H - 0.12, zc], pal.trim, {});
      // bulbs along the top of the wall, inside
      for (let i = 0; i < Math.round(L / 0.35); i++) k.sphere(0.02, [s * (hw - 0.09), H - 0.2, COUNTER_Z - 0.2 - i * 0.35], i % 2 ? pal.bulb : pal.bulb2, { glow: true, seg: 5 });
      // prizes hanging on the wall (decoration: the shop's pets)
      if (L > 2.6 && o.prizes !== false) {
        const pets = ['pet-teddy', 'pet-bunny', 'pet-duck', 'pet-owl', 'pet-cat', 'pet-goldfish'];
        for (let i = 0; i < 2; i++) {
          const z = COUNTER_Z - 0.9 - i * Math.min(1.3, (L - 1.6) / 2), id = pets[(booth.info.id.length + i * 2 + (s > 0 ? 1 : 0)) % pets.length];
          const g = petGeometry(id); if (!g) continue;
          g.scale(2.0, 2.0, 2.0); g.rotateY(s > 0 ? -Math.PI / 2 : Math.PI / 2);
          g.translate(s * (hw - 0.22), 1.35, z);
          k.parts.push(g);
          k.cyl(0.006, 0.006, 0.25, [s * (hw - 0.2), 1.85, z], pal.metal, { seg: 4 });
        }
      }
    }
  }
  if (o.back && !o.lane) {
    k.box(W, H, 0.08, [0, H / 2, -D], pal.wall, { collide: true, mat: 'wood' });
    k.stripes(W - 0.2, H * 0.55, 0.01, 7, [0, H * 0.6, -D + 0.05], [pal.cloth1, pal.cloth2], {});
    k.box(W - 0.1, 0.1, 0.03, [0, H * 0.33, -D + 0.06], pal.trim, {});
    // a painted crest over the backdrop
    k.cyl(0.32, 0.32, 0.04, [0, H - 0.12, -D + 0.07], pal.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
    k.cyl(0.24, 0.24, 0.045, [0, H - 0.12, -D + 0.08], pal.trim, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
  }
  // a striped tent ceiling over closed booths
  if (!o.lane && o.walls && o.roof !== false) {
    const L = D + COUNTER_Z, n = 8;
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + W / n * (i + 0.5);
      k.box(W / n * 1.002, 0.02, L, [x, H + 0.02 + Math.sin((i + 0.5) / n * Math.PI) * 0.25, (COUNTER_Z - D) / 2], i % 2 ? pal.cloth1 : pal.cloth2, { ground: false, shade: 0 });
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
  } else if (st === 'cloud') {
    for (const s of [-1, 1]) k.sphere(0.09, [s * hw, postH + 0.05, COUNTER_Z + 0.02], pal.gold, { collide: false });
  } else {
    for (const s of [-1, 1]) k.cone(0.12, 0.3, [s * hw, postH + 0.12, COUNTER_Z + 0.02], pal.cloth1, { collide: false, seg: 10 });
  }
  return o;
}

// Where the item tray stands for a player on a line: beside the dominant hand, just in front.
export function trayPos(line, side = 1) { return [side * 0.42, 0, line - 0.12]; }

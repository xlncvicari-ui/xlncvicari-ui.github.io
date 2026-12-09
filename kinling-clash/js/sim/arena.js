// The table and the battle arenas on it. Pure numbers (no three.js), so the battle engine and the Node tests use it too.
//
// The table is an extra-large kitchen island: 2.7 m long, 1.3 m deep, 92 cm high. The two coaches stand on the LONG
// sides, facing each other across it (like friends round an island). Table coordinates: x along the length (-1.35..1.35),
// z across it (-0.65..0.65), y up from the floor. Coach 0 (you) stands at +z, coach 1 at -z.
// The arena is the play area on top: x -1.15..1.15, z -0.5..0.5 (a 2.3 x 1.0 m field). Kinlings start on their
// coach's half. Every layout is point-mirrored through the centre, so both sides get the same field.

export const TABLE = { w: 2.7, d: 1.3, h: 0.92, top: 0.05 };
export const ARENA = { hx: 1.15, hz: 0.5 };
export const START = [{ x: 0, z: 0.32 }, { x: 0, z: -0.32 }];   // where each side's kinling lands by default

// Obstacle kinds:
//   rock { x, z, r }        blocks walking, shots and beams (unless the move pierces)
//   bush { x, z, r }        cover: shots at a kinling inside miss 35% of the time; walking slows a little
//   pool { x, z, r }        water: Tide kinlings move 25% faster in it, everyone else 35% slower
//   log  { x, z, hx, hz }   blocks walking only (shots fly over); an axis-aligned box
//   pad  { x, z, r }        a glowing ring: standing in it refills your coach's spirit 50% faster
const mirror = list => {
  const out = [];
  for (const o of list) {
    out.push(o);
    if (Math.abs(o.x) > 1e-6 || Math.abs(o.z) > 1e-6) out.push({ ...o, x: -o.x, z: -o.z });
  }
  return out;
};

export const LAYOUTS = {
  meadow:  mirror([{ type: 'rock', x: -0.45, z: 0.05, r: 0.08 }, { type: 'bush', x: 0.55, z: 0.18, r: 0.12 }, { type: 'log', x: 0, z: 0.0, hx: 0.16, hz: 0.035 }, { type: 'pad', x: 0.95, z: 0, r: 0.09 }]),
  rocky:   mirror([{ type: 'rock', x: -0.3, z: 0.12, r: 0.1 }, { type: 'rock', x: 0.25, z: 0.2, r: 0.07 }, { type: 'rock', x: 0.75, z: -0.05, r: 0.09 }, { type: 'pad', x: 0, z: 0, r: 0.09 }]),
  shore:   mirror([{ type: 'pool', x: 0, z: 0, r: 0.2 }, { type: 'rock', x: -0.6, z: 0.15, r: 0.08 }, { type: 'bush', x: 0.7, z: 0.25, r: 0.1 }, { type: 'pad', x: -0.95, z: 0.3, r: 0.08 }]),
  icy:     mirror([{ type: 'rock', x: -0.5, z: 0, r: 0.09 }, { type: 'pool', x: 0.4, z: 0.12, r: 0.13 }, { type: 'log', x: 0, z: 0.2, hx: 0.12, hz: 0.03 }, { type: 'pad', x: 0, z: 0, r: 0.08 }]),
  ruins:   mirror([{ type: 'rock', x: -0.25, z: 0.0, r: 0.07 }, { type: 'rock', x: 0.6, z: 0.22, r: 0.07 }, { type: 'log', x: -0.7, z: 0.2, hx: 0.04, hz: 0.14 }, { type: 'bush', x: 0.25, z: -0.3, r: 0.09 }, { type: 'pad', x: 0.95, z: 0.35, r: 0.08 }]),
  cave:    mirror([{ type: 'rock', x: -0.15, z: 0.1, r: 0.11 }, { type: 'rock', x: 0.7, z: 0.0, r: 0.1 }, { type: 'pool', x: -0.75, z: 0.25, r: 0.1 }, { type: 'pad', x: 0, z: 0.38, r: 0.07 }]),
  marsh:   mirror([{ type: 'pool', x: -0.4, z: 0.1, r: 0.16 }, { type: 'bush', x: 0.35, z: 0.05, r: 0.13 }, { type: 'bush', x: 0.9, z: 0.3, r: 0.09 }, { type: 'pad', x: 0, z: 0, r: 0.08 }]),
  islands: mirror([{ type: 'pool', x: 0, z: 0, r: 0.14 }, { type: 'pool', x: -0.65, z: 0.2, r: 0.12 }, { type: 'rock', x: 0.45, z: 0.08, r: 0.07 }, { type: 'pad', x: 0.95, z: -0.3, r: 0.08 }]),
  crater:  mirror([{ type: 'rock', x: -0.55, z: 0.2, r: 0.08 }, { type: 'rock', x: 0.2, z: 0.1, r: 0.06 }, { type: 'pool', x: 0.8, z: 0.05, r: 0.11 }, { type: 'pad', x: 0, z: 0, r: 0.1 }]),
  open:    [{ type: 'pad', x: 0, z: 0, r: 0.09 }],
};
export const LAYOUT_IDS = Object.keys(LAYOUTS);

// ---------------------------------------------------------------- geometry helpers used by the battle engine
export function inArena(x, z, pad = 0) { return Math.abs(x) <= ARENA.hx - pad && Math.abs(z) <= ARENA.hz - pad; }
export function clampArena(p, pad = 0.03) {
  p.x = Math.max(-ARENA.hx + pad, Math.min(ARENA.hx - pad, p.x));
  p.z = Math.max(-ARENA.hz + pad, Math.min(ARENA.hz - pad, p.z));
  return p;
}
// Does a body of radius r at (x, z) overlap a solid obstacle (rock or log)? Returns the push-out vector or null.
export function solidPush(obs, x, z, r) {
  for (const o of obs) {
    if (o.type === 'rock') {
      const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), m = o.r + r;
      if (d < m) { const k = d > 1e-6 ? (m - d) / d : 0; return { x: dx * k || m, z: dz * k }; }
    } else if (o.type === 'log') {
      const cx = Math.max(o.x - o.hx, Math.min(o.x + o.hx, x)), cz = Math.max(o.z - o.hz, Math.min(o.z + o.hz, z));
      const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d < r) {
        if (d > 1e-6) { const k = (r - d) / d; return { x: dx * k, z: dz * k }; }
        // centre inside the box: push out the short way
        const px = o.hx + r - Math.abs(x - o.x), pz = o.hz + r - Math.abs(z - o.z);
        return px < pz ? { x: Math.sign(x - o.x || 1) * px, z: 0 } : { x: 0, z: Math.sign(z - o.z || 1) * pz };
      }
    }
  }
  return null;
}
// The first rock a segment from a to b passes through (shots and beams), as a fraction 0..1 along it, or null.
export function segRock(obs, ax, az, bx, bz, rad = 0) {
  let best = null;
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
  if (L2 < 1e-9) return null;
  for (const o of obs) {
    if (o.type !== 'rock') continue;
    // closest approach of the segment to the circle centre, then the entry point
    const fx = ax - o.x, fz = az - o.z, R = o.r + rad;
    const b = 2 * (fx * dx + fz * dz), c = fx * fx + fz * fz - R * R, disc = b * b - 4 * L2 * c;
    if (disc < 0) continue;
    const t = (-b - Math.sqrt(disc)) / (2 * L2);
    if (t >= 0 && t <= 1 && (best === null || t < best)) best = t;
    else if (c < 0 && best === null) best = 0;
  }
  return best;
}
export function zoneAt(obs, type, x, z) {
  for (const o of obs) if (o.type === type && Math.hypot(x - o.x, z - o.z) < o.r) return o;
  return null;
}

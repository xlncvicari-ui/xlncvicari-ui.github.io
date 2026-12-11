// The fair's districts (2026-12-07, from the owner's headset notes): instead of one ring of identical booths, the games
// live in four open-air districts round the central plaza, each with its own layout, ground, light and places to sit:
//   The Midway      classic ball throws on a street, booths facing each other, benches down the middle
//   Lantern Lanes   rolling and sliding games side by side, bleachers behind the players
//   Tinker Yard     tools and timing games in a ring round a campfire with log seats
//   Skyward Green   things that fly, in an arc facing the open sky, loungers and a stargazing blanket
// Lantern strings run from the tall pole in the plaza out to each district's gate. No walls anywhere: the sky is the roof.
import { THREE, V3, HEADLESS, makeCanvas, rrect, FONT } from '../core/util.js';
import { Kit } from '../core/kit.js';
import { SECTIONS } from '../booths/index.js';

// Every world has four sections of eight games (js/booths/index.js SECTIONS). The section's kind sets its layout and
// where it sits round the plaza: a street of booths facing each other, lanes side by side, a ring round a centre piece,
// or an arc facing the open sky. A ring promenade links the gates so one section flows into the next.
const KIND_AT = { street: 1.25, lanes: 0.75, circle: 1.75, arc: 0.25 };   // angle round the plaza (x pi)
const STYLE = {
  earth: { midway: ['street', 0x8a6a4a, 0x6a5240, 0xffc46a], lanes: ['lanes', 0x6f9a5a, 0x4a6a48, 0xfff0b0], tinker: ['circle', 0x9a7f62, 0x6a5a4a, 0xffa860], sky: ['arc', 0x8fbf7a, 0x5a7a5a, 0xbfe0ff] },
  europa: { shore: ['lanes', 0xe4d8bc, 0x8a8070, 0xbfeaff], garden: ['circle', 0xefe6d2, 0x8a8274, 0xffe2b0], cove: ['arc', 0xf2f6fa, 0x9aa4b4, 0xd6f0ff], terrace: ['street', 0xe8dcc4, 0x8a7e6c, 0xffd8a8] },
  mars: { boulevard: ['street', 0xc87a50, 0x6a4a40, 0xffd08a], dome: ['circle', 0xe0b890, 0x7a6050, 0x9ff0e8], canyon: ['lanes', 0xb86a48, 0x5a4038, 0xffb070], roveryard: ['arc', 0xc89060, 0x6a5040, 0xffe0a0] },
  titan: { piazza: ['circle', 0xd8c8a8, 0x6a5e52, 0xffc870], canal: ['street', 0xc8b496, 0x5e5246, 0xffb860], arsenale: ['lanes', 0xb8a284, 0x584c40, 0xffd090], gardens: ['arc', 0xc8c49a, 0x5a5a4a, 0xffe8b0] },
};
const DIST = { street: 24, lanes: 23, circle: 25, arc: 25 };
const defsFor = realm => (SECTIONS[realm] || SECTIONS.earth).map(sec => {
  const [kind, ground, groundNight, lamp] = STYLE[realm]?.[sec.id] || ['arc', 0x8fbf7a, 0x5a7a5a, 0xffe0a0];
  return { id: sec.id, name: sec.name, kind, angle: Math.PI * KIND_AT[kind], dist: DIST[kind], ground, groundNight, lamp, booths: sec.ids };
});
export const DISTRICTS = defsFor('earth');
export const DISTRICTS_BY_REALM = Object.fromEntries(Object.keys(SECTIONS).map(r => [r, defsFor(r)]));
const GAP = 1.3;          // metres between neighbouring booths
export const FAIR_RADIUS = 56;

const footprint = C => ({ w: C?.info?.shell?.w ?? C?.info?.footprint?.w ?? 3, d: C?.info?.shell?.d ?? C?.info?.footprint?.d ?? 5 });
const rotY = (v, a) => new V3(v.x * Math.cos(a) + v.z * Math.sin(a), v.y, -v.x * Math.sin(a) + v.z * Math.cos(a));

// Where every booth goes. Returns { slots: { id: { pos, yaw } }, districts: [{ ...def, origin, yaw, entrance, ids, toWorld }] }.
export function planDistricts(classes, realm = 'earth') {
  const ids = Object.keys(classes), used = new Set(), out = { slots: {}, districts: [] };
  const defs = (DISTRICTS_BY_REALM[realm] || DISTRICTS).map(d => ({ ...d, ids: d.booths.filter(id => classes[id]) }));
  for (const d of defs) d.ids.forEach(id => used.add(id));
  // booths no district names (new ones) join the district with the fewest booths
  for (const id of ids) if (!used.has(id)) defs.reduce((a, b) => a.ids.length <= b.ids.length ? a : b).ids.push(id);
  for (const d of defs) {
    const dir = new V3(Math.sin(d.angle), 0, Math.cos(d.angle));
    const origin = dir.clone().multiplyScalar(d.dist), yaw = Math.atan2(-dir.x, -dir.z);   // local -Z points away from the plaza
    const toWorld = (x, z, y = 0) => origin.clone().add(rotY(new V3(x, y, z), yaw));
    const fp = d.ids.map(id => footprint(classes[id]));
    const place = (i, x, z, localYaw) => { out.slots[d.ids[i]] = { pos: toWorld(x, z), yaw: yaw + localYaw, district: d.id }; };
    let entranceZ = 9;
    if (d.kind === 'street') {
      // two rows facing each other across a 7 m street that runs out from the plaza
      const S = 3.4; let zl = 6, zr = 6;
      d.ids.forEach((id, i) => {
        const w = fp[i].w;
        if (i % 2 === 0) { place(i, -S, zl - w / 2, Math.PI / 2); zl -= w + GAP; }
        else { place(i, S, zr - w / 2, -Math.PI / 2); zr -= w + GAP; }
      });
      d.street = { S, from: 7.5, to: Math.min(zl, zr) - 1 };
      entranceZ = 8.5;
    } else if (d.kind === 'lanes') {
      // side by side, all playing away from the plaza; the players' end is a terrace with bleachers behind it
      const total = fp.reduce((s, f) => s + f.w, 0) + GAP * (fp.length - 1);
      let x = -total / 2;
      d.gaps = [x - GAP / 2];
      d.ids.forEach((id, i) => { place(i, x + fp[i].w / 2, 2.5, 0); x += fp[i].w + GAP; d.gaps.push(x - GAP / 2); });
      d.terrace = { w: total + 2, z: 5.2 };
      entranceZ = 9;
    } else if (d.kind === 'circle' || d.kind === 'arc') {
      // round a centre (a campfire, or the lounge), every booth playing outward; the side toward the plaza stays open
      const span = d.kind === 'circle' ? Math.PI * 1.55 : Math.PI * 1.15;
      const total = fp.reduce((s, f) => s + f.w + GAP, 0);
      const R = Math.max(d.kind === 'circle' ? 8 : 9.5, total / span);
      let acc = 0;
      d.ids.forEach((id, i) => {
        const a = Math.PI + (acc + (fp[i].w + GAP) / 2) / total * span - span / 2;   // centred on local -Z (away from the plaza)
        acc += fp[i].w + GAP;
        place(i, Math.sin(a) * R, Math.cos(a) * R, Math.atan2(-Math.sin(a), -Math.cos(a)));
      });
      d.ringR = R;
      entranceZ = R + 2.5;
    }
    d.origin = origin; d.yaw = yaw; d.toWorld = toWorld; d.entrance = toWorld(0, entranceZ);
    out.districts.push(d);
  }
  return out;
}

// Everything round the booths: ground, gates, paths, lantern strings, lights, and the places to sit.
export function buildDistricts(fair, plan) {
  const g = fair.game, p = fair.pal, night = fair.theme.isNight, st = fair.theme.style, eu = st === 'europa' || st === 'mars' || st === 'titan';
  const k = new Kit(g, fair.root, null);
  fair.seats = fair.seats || [];
  const seat = (pos, yaw, h = 0.45, kind = 'bench') => fair.seats.push({ pos, yaw, h, kind });
  const bench = (pos, yaw, len = 1.6) => {
    const f = new V3(-Math.sin(yaw), 0, -Math.cos(yaw)), r = new V3(-f.z, 0, f.x);   // facing f
    k.box(len, 0.07, 0.42, [pos.x, 0.45, pos.z], p.wood, { rot: [0, yaw, 0], collide: true });
    const back = pos.clone().addScaledVector(f, -0.2);
    k.box(len, 0.42, 0.06, [back.x, 0.72, back.z], p.wood, { rot: [0, yaw, 0] });
    for (const s of [-1, 1]) { const leg = pos.clone().addScaledVector(r, s * (len / 2 - 0.1)); k.box(0.07, 0.45, 0.38, [leg.x, 0.22, leg.z], p.metal, { rot: [0, yaw, 0] }); }
    for (const s of [-0.3, 0.3]) seat(pos.clone().addScaledVector(r, s * len), yaw, 0.48, 'bench');
  };
  const lantern = (pos, color, s = 1) => { k.cyl(0.11 * s, 0.13 * s, 0.28 * s, [pos.x, pos.y, pos.z], color, { glow: true, seg: 8 }); k.sphere(0.13 * s, [pos.x, pos.y, pos.z], color, { glow: true, seg: 8, scale: [1, 0.75, 1] }); };
  const post = (pos, h, lampColor) => {
    k.cyl(0.06, 0.09, h, [pos.x, h / 2, pos.z], p.post, { collide: true, seg: 8 });
    k.sphere(0.1, [pos.x, h + 0.06, pos.z], p.gold, { seg: 8 });
    lantern(new V3(pos.x, h - 0.4, pos.z), lampColor, 0.9);
  };
  const strings = [];
  const swag = (a, b, sag, n, colors, size = 0.05) => {
    for (let j = 0; j <= 12; j++) { const t0 = j / 12, t1 = (j + 1) / 12; if (j === 12) break; const q0 = a.clone().lerp(b, t0); q0.y -= Math.sin(t0 * Math.PI) * sag; const q1 = a.clone().lerp(b, t1); q1.y -= Math.sin(t1 * Math.PI) * sag; strings.push(q0, q1); }
    for (let j = 1; j < n; j++) { const t = j / n, q = a.clone().lerp(b, t); q.y -= Math.sin(t * Math.PI) * sag; if (size > 0.08) lantern(q, colors[j % colors.length], 0.9); else k.sphere(size, [q.x, q.y, q.z], colors[j % colors.length], { glow: true, seg: 6 }); }
  };
  const groundCol = d => night ? d.groundNight : d.ground;
  const top = new V3(0, 9.2, 0);

  for (const d of plan.districts) {
    const W = d.toWorld, yaw = d.yaw;
    // the district's own ground: a soft rounded patch (two overlapping discs and a strip toward the plaza)
    const R = d.kind === 'street' ? 11 : d.kind === 'lanes' ? Math.max(11, (d.terrace?.w || 20) / 2 + 2) : (d.ringR || 9) + 3.5;
    const patch = new THREE.CircleGeometry(R, 40).rotateX(-Math.PI / 2);
    if (d.kind === 'street') patch.scale(0.75, 1, 1.25);
    if (d.kind === 'lanes') patch.scale(1, 1, 0.65);
    patch.rotateY(yaw); const c0 = W(0, d.kind === 'lanes' ? 3 : 0); patch.translate(c0.x, 0.008, c0.z);
    k.parts.push(paintFlat(patch, groundCol(d)));
    // the path from the plaza to the gate
    const from = d.origin.clone().setLength(7.2), to = d.entrance, len = from.distanceTo(to), mid = from.clone().lerp(to, 0.5);
    k.box(2.6, 0.02, len, [mid.x, 0.012, mid.z], night ? 0x7a6e66 : 0xd8c4a0, { rot: [0, Math.atan2(to.x - from.x, to.z - from.z), 0], ground: false });
    // the gate: two posts, a beam, the name on a board, lanterns
    const ez = W(0, 0).distanceTo(d.entrance);
    const pL = W(-1.9, ez), pR = W(1.9, ez);
    for (const q of [pL, pR]) { k.cyl(0.11, 0.14, 3.6, [q.x, 1.8, q.z], p.post, { collide: true, seg: 10 }); k.sphere(0.15, [q.x, 3.7, q.z], p.gold, { seg: 8 }); }
    const beam = W(0, ez); k.box(4.2, 0.2, 0.2, [beam.x, 3.35, beam.z], p.trim, { rot: [0, yaw, 0] });
    lantern(new V3(pL.x, 3.05, pL.z), d.lamp); lantern(new V3(pR.x, 3.05, pR.z), d.lamp);
    fair.districtSigns = fair.districtSigns || [];
    fair.districtSigns.push({ name: d.name, pos: new V3(beam.x, 3.0, beam.z), yaw: yaw + Math.PI, lamp: d.lamp });
    // lantern string from the pole to this gate (the fair's name), and a swag of bulbs over the gate
    swag(top, new V3(beam.x, 3.6, beam.z), 1.4, 9, [p.cloth1, p.bulb, p.accent, p.cloth2, p.gold], 0.12);
    // district layouts: seats and lights
    if (d.kind === 'street') {
      const { S, from: z0, to: z1 } = d.street;
      for (let z = z0 - 2; z > z1 + 1; z -= 4.5) { const q = W(0, z); bench(q.clone().add(rotY(new V3(-0.55, 0, 0), yaw)), yaw - Math.PI / 2); bench(q.clone().add(rotY(new V3(0.55, 0, 0), yaw)), yaw + Math.PI / 2); }
      // posts down both kerbs with bulbs swagged across the street
      const posts = [];
      for (let z = z0; z > z1; z -= 4) { const a = W(-S + 1.1, z), b = W(S - 1.1, z); post(a, 3.4, d.lamp); post(b, 3.4, d.lamp); posts.push([a, b]); }
      for (const [a, b] of posts) swag(new V3(a.x, 3.3, a.z), new V3(b.x, 3.3, b.z), 0.6, 10, [p.bulb, p.bulb2, d.lamp]);
      for (let i = 1; i < posts.length; i++) for (const s of [0, 1]) swag(new V3(posts[i - 1][s].x, 3.3, posts[i - 1][s].z), new V3(posts[i][s].x, 3.3, posts[i][s].z), 0.4, 6, [p.bulb2, d.lamp]);
      // a popcorn cart at the far end
      const cart = W(0, z1 - 0.5);
      k.box(1.2, 0.9, 0.7, [cart.x, 0.55, cart.z], p.cloth1, { rot: [0, yaw, 0], collide: true }); k.box(1.1, 0.6, 0.6, [cart.x, 1.3, cart.z], 0xfff3c8, { rot: [0, yaw, 0], glow: true });
      k.cone(0.9, 0.5, [cart.x, 1.85, cart.z], p.cloth2, { seg: 8 });
    } else if (d.kind === 'lanes') {
      // bleachers behind the players: three steps of benches facing the lanes
      const tw = d.terrace.w;
      for (let row = 0; row < 3; row++) {
        const z = d.terrace.z + 1.2 + row * 0.9, h = 0.45 + row * 0.42, q = W(0, z);
        k.box(tw, h, 0.85, [q.x, h / 2, q.z], row % 2 ? p.wood : p.deck, { rot: [0, yaw, 0], collide: true });
        for (let x = -tw / 2 + 1; x < tw / 2 - 0.5; x += 1.4) seat(W(x, z), yaw, h + 0.02, 'bleacher');
      }
      // lamp posts stand in the gaps between the lanes, never in front of one
      const px = d.gaps.filter((x, i) => i % 2 === 0 || i === d.gaps.length - 1);
      for (const x of px) post(W(x, d.terrace.z - 0.4), 3.6, d.lamp);
      for (let i = 1; i < px.length; i++) { const a = W(px[i - 1], d.terrace.z - 0.4), b = W(px[i], d.terrace.z - 0.4); swag(new V3(a.x, 3.5, a.z), new V3(b.x, 3.5, b.z), 0.5, 8, [p.bulb, d.lamp, p.bulb2]); }
    } else if (d.kind === 'circle') {
      // a campfire in the middle with log seats round it
      const c = W(0, 0);
      if (st === 'mars') {
        // Mars: an Art Deco fountain: stepped basins and glowing jets
        k.cyl(2.2, 2.3, 0.35, [c.x, 0.17, c.z], p.wall, { seg: 24, collide: true }); k.cyl(2.0, 2.0, 0.05, [c.x, 0.36, c.z], 0x5ac8d0, { seg: 24, glow: night });
        k.cyl(0.9, 1.0, 0.7, [c.x, 0.7, c.z], p.gold, { seg: 16 }); k.cyl(0.35, 0.45, 1.2, [c.x, 1.4, c.z], p.teal, { seg: 12 });
        for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; k.cone(0.06, 1.1, [c.x + Math.sin(a) * 1.4, 0.9, c.z + Math.cos(a) * 1.4], 0xbff4ff, { seg: 6, glow: true }); }
      } else if (st === 'titan') {
        // Titan: an octagonal Venetian well with an iron lamp
        k.cyl(1.0, 1.1, 0.9, [c.x, 0.45, c.z], p.stone, { seg: 8, collide: true }); k.cyl(0.85, 0.85, 0.05, [c.x, 0.91, c.z], 0x1e2a2c, { seg: 8 });
        for (const s of [-1, 1]) k.box(0.1, 1.6, 0.1, [c.x + s * 0.8, 1.7, c.z], p.metal); k.box(1.8, 0.1, 0.1, [c.x, 2.5, c.z], p.metal);
        k.cyl(0.18, 0.22, 0.35, [c.x, 2.25, c.z], 0xffc870, { glow: true, seg: 8 });
      } else if (eu) {
        // Europa: a raked sand circle with three stones and a stone lantern instead of a campfire
        for (let i = 1; i <= 6; i++) k.torus(i * 0.42, 0.022, [c.x, 0.015, c.z], night ? 0x9a9284 : 0xd6caae, { rot: [Math.PI / 2, 0, 0], seg: 40 });
        k.sphere(0.5, [c.x - 0.4, 0.05, c.z], p.stone, { seg: 7, scale: [1.3, 0.7, 1] }); k.sphere(0.32, [c.x + 0.5, 0.05, c.z + 0.3], p.stone, { seg: 6, scale: [1, 0.8, 1.2] }); k.sphere(0.22, [c.x + 0.2, 0.05, c.z - 0.6], p.stone, { seg: 6 });
        k.box(0.32, 0.3, 0.32, [c.x + 1.9, 1.05, c.z], 0xffd9a0, { glow: true }); k.cyl(0.08, 0.1, 0.75, [c.x + 1.9, 0.5, c.z], p.stone, { seg: 8 }); k.cone(0.36, 0.26, [c.x + 1.9, 1.33, c.z], p.stone, { seg: 4, rot: [0, Math.PI / 4, 0] });
      }
      if (!eu) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.cyl(0.06, 0.08, 0.7, [c.x + Math.sin(a) * 0.25, 0.2, c.z + Math.cos(a) * 0.25], 0x5a3a2a, { rot: [0.9, a, 0], seg: 6 }); }
      if (!eu) { k.cone(0.32, 0.6, [c.x, 0.4, c.z], 0xffa040, { glow: true, seg: 7 }); k.cone(0.18, 0.4, [c.x, 0.5, c.z], 0xffe08a, { glow: true, seg: 7 }); }
      if (!eu) for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; k.sphere(0.12, [c.x + Math.sin(a) * 0.55, 0.06, c.z + Math.cos(a) * 0.55], 0x7a7a80, { seg: 6, scale: [1, 0.6, 1] }); }
      if (!eu) { fair.fires = fair.fires || []; fair.fires.push(c); }
      for (let i = 0; i < 5; i++) {
        const a = (i + 0.5) / 5 * Math.PI * 2 + Math.PI / 5, q = c.clone().add(new V3(Math.sin(a) * 2.6, 0, Math.cos(a) * 2.6)), ly = Math.atan2(c.x - q.x, c.z - q.z) + Math.PI;
        if (eu) k.box(1.3, 0.38, 0.55, [q.x, 0.19, q.z], p.stone, { rot: [0, ly, 0], collide: true }); else k.cyl(0.2, 0.2, 1.4, [q.x, 0.2, q.z], 0x7a5236, { rot: [0, ly, Math.PI / 2], seg: 8, collide: true });
        seat(q, ly, 0.4, 'log');
      }
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; post(c.clone().add(new V3(Math.sin(a) * ((d.ringR || 8) - 2.6), 0, Math.cos(a) * ((d.ringR || 8) - 2.6))), 3.2, d.lamp); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, rr = (d.ringR || 8) - 2.6; swag(c.clone().add(new V3(Math.sin(a) * rr, 3.1, Math.cos(a) * rr)), new V3(c.x, 5.2, c.z), 0.5, 6, [d.lamp, p.bulb]); }
    } else if (d.kind === 'arc') {
      // the lounge: deck chairs facing the open sky past the booths, a hammock, a big blanket for stargazing
      const c = W(0, 2);
      for (let i = -2; i <= 2; i++) {
        const q = W(i * 1.6, 3.2), ly = yaw;
        k.box(0.62, 0.08, 1.4, [q.x, 0.32, q.z], i % 2 ? p.cloth1 : p.cloth2, { rot: [0.32, ly, 0] });
        const qb = W(i * 1.6, 3.85); k.box(0.62, 0.06, 0.6, [qb.x, 0.58, qb.z], p.wood, { rot: [-0.9, ly, 0] });
        seat(q, ly, 0.36, 'lounger');
      }
      const blanket = W(0, -0.5);
      k.box(3.2, 0.03, 2.4, [blanket.x, 0.02, blanket.z], night ? 0x6a5a8a : 0xe8a0a0, { rot: [0, yaw, 0] });
      for (let i = 0; i < 6; i++) { const sq = W(0, -1.5 + i * 0.4); k.box(3.2, 0.032, 0.12, [sq.x, 0.035, sq.z], p.cloth2, { rot: [0, yaw, 0] }); }
      seat(blanket.clone(), yaw, 0.05, 'blanket');
      const h1 = W(-5.5, 4.5), h2 = W(-3.2, 4.5);
      for (const q of [h1, h2]) k.cyl(0.09, 0.11, 1.8, [q.x, 0.9, q.z], p.post, { seg: 8, collide: true });
      const hm = h1.clone().lerp(h2, 0.5); k.box(2.0, 0.05, 0.8, [hm.x, 0.75, hm.z], p.cloth1, { rot: [0, yaw + Math.PI / 2, 0] }); seat(hm, yaw, 0.75, 'hammock');
      for (let i = -3; i <= 3; i++) post(W(i * 2.4, 5.2), 2.8, d.lamp);
      for (let i = -3; i < 3; i++) { const a = W(i * 2.4, 5.2), b = W((i + 1) * 2.4, 5.2); swag(new V3(a.x, 2.7, a.z), new V3(b.x, 2.7, b.z), 0.35, 6, [d.lamp, p.bulb2]); }
      void c;
    }
  }
  // The promenade (2026-12-10, the owner: "4 sections of games that flow into each other intuitively"): a ring path
  // joins every section's gate to the next one round the plaza, and a signpost at each gate points both ways, so you
  // can walk the whole world section after section without going back to the middle.
  const ring = [...plan.districts].sort((a, b) => Math.atan2(a.entrance.x, a.entrance.z) - Math.atan2(b.entrance.x, b.entrance.z));
  const pathCol = night ? 0x7a6e66 : (st === 'mars' ? 0xd8a070 : st === 'europa' ? 0xe8e0cc : st === 'titan' ? 0xd0c0a0 : 0xd8c4a0);
  fair.signposts = [];
  ring.forEach((d, i) => {
    const e = ring[(i + 1) % ring.length], a0 = Math.atan2(d.entrance.x, d.entrance.z), a1raw = Math.atan2(e.entrance.x, e.entrance.z);
    const a1 = a1raw <= a0 ? a1raw + Math.PI * 2 : a1raw, r0 = Math.hypot(d.entrance.x, d.entrance.z), r1 = Math.hypot(e.entrance.x, e.entrance.z);
    const n = 16;
    for (let j = 0; j < n; j++) {
      const t0 = j / n, t1 = (j + 1) / n, aa = a0 + (a1 - a0) * t0, bb = a0 + (a1 - a0) * t1;
      // bow outward between gates so the path swings round the plaza's edge, not across it
      const bow = t => Math.sin(t * Math.PI) * 3.5, ra = r0 + (r1 - r0) * t0 + bow(t0), rb = r0 + (r1 - r0) * t1 + bow(t1);
      const pa = new V3(Math.sin(aa) * ra, 0, Math.cos(aa) * ra), pb = new V3(Math.sin(bb) * rb, 0, Math.cos(bb) * rb), m = pa.clone().lerp(pb, 0.5);
      k.box(1.8, 0.02, pa.distanceTo(pb) + 0.05, [m.x, 0.011, m.z], pathCol, { rot: [0, Math.atan2(pb.x - pa.x, pb.z - pa.z), 0], ground: false });
    }
    // a signpost beside the gate: arrows to the sections either side
    const prev = ring[(i + ring.length - 1) % ring.length], side = new V3(-Math.cos(d.yaw), 0, Math.sin(d.yaw)), post = d.entrance.clone().addScaledVector(side, -2.8);
    k.cyl(0.06, 0.08, 2.4, [post.x, 1.2, post.z], p.post, { seg: 8, collide: true });
    fair.signposts.push({ pos: post, yaw: d.yaw + Math.PI, left: prev.name, right: e.name, lamp: d.lamp });
  });
  k.commit();
  if (!HEADLESS && fair.signposts.length) {
    const S = fair.signposts, cw = 512, ch = 96, c = makeCanvas(cw, ch * S.length * 2), x = c.getContext('2d'), geos = [];
    const board = (row, text, dir) => {
      const y0 = row * ch; x.fillStyle = '#1b2131'; x.beginPath();
      if (dir < 0) { x.moveTo(40, y0 + ch / 2); x.lineTo(80, y0 + 6); x.lineTo(cw - 6, y0 + 6); x.lineTo(cw - 6, y0 + ch - 6); x.lineTo(80, y0 + ch - 6); }
      else { x.moveTo(cw - 40, y0 + ch / 2); x.lineTo(cw - 80, y0 + 6); x.lineTo(6, y0 + 6); x.lineTo(6, y0 + ch - 6); x.lineTo(cw - 80, y0 + ch - 6); }
      x.closePath(); x.fill();
      x.fillStyle = '#f1e8d6'; x.font = `700 46px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, cw / 2 + (dir < 0 ? 22 : -22), y0 + ch / 2 + 3);
    };
    S.forEach((s, i) => {
      board(i * 2, s.left, -1); board(i * 2 + 1, s.right, 1);
      [[i * 2, 2.05], [i * 2 + 1, 1.7]].forEach(([row, y]) => {
        for (const back of [0, 1]) {
          const gq = new THREE.PlaneGeometry(1.5, 0.28), uv = gq.attributes.uv;
          for (let j = 0; j < uv.count; j++) uv.setXY(j, back ? 1 - uv.getX(j) : uv.getX(j), 1 - (row * ch + (1 - uv.getY(j)) * ch) / (ch * S.length * 2));
          gq.rotateY(s.yaw + (back ? Math.PI : 0)); gq.translate(s.pos.x, y, s.pos.z); geos.push(gq);
        }
      });
    });
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    import('../../lib/addons/BufferGeometryUtils.js').then(({ mergeGeometries }) => fair.root.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }))));
  }
  if (!HEADLESS && strings.length) fair.root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(strings), new THREE.LineBasicMaterial({ color: night ? 0x1e1a26 : 0x6a5a4a, transparent: true, opacity: 0.7 })));
  // district names on their gates (one shared texture, one mesh)
  if (!HEADLESS && fair.districtSigns?.length) {
    const S = fair.districtSigns, cw = 1024, ch = 192, c = makeCanvas(cw, ch * 4), x = c.getContext('2d'), geos = [];
    S.forEach((s, i) => {
      const y0 = i * ch;
      x.fillStyle = '#1b2131'; rrect(x, 6, y0 + 6, cw - 12, ch - 12, 50); x.fill();
      x.lineWidth = 10; x.strokeStyle = '#' + new THREE.Color(s.lamp).getHexString(); x.stroke();
      x.fillStyle = '#f1e8d6'; x.font = `700 96px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s.name, cw / 2, y0 + ch / 2 + 6);
      const gq = new THREE.PlaneGeometry(3.6, 0.68), uv = gq.attributes.uv;
      for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j), 1 - (y0 + (1 - uv.getY(j)) * ch) / (ch * 4));
      gq.rotateY(s.yaw); gq.translate(s.pos.x, s.pos.y, s.pos.z);
      geos.push(gq);
      const gb = new THREE.PlaneGeometry(3.6, 0.68), uvb = gb.attributes.uv;
      for (let j = 0; j < uvb.count; j++) uvb.setXY(j, uvb.getX(j), 1 - (y0 + (1 - uvb.getY(j)) * ch) / (ch * 4));
      gb.rotateY(s.yaw + Math.PI); gb.translate(s.pos.x, s.pos.y, s.pos.z); geos.push(gb);
    });
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    import('../../lib/addons/BufferGeometryUtils.js').then(({ mergeGeometries }) => fair.root.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ map: tex }))));
  }
}

function paintFlat(geom, color) {
  geom.deleteAttribute('uv');
  const n = geom.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color(color);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geom;
}

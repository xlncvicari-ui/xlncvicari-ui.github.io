// LASER HARP: an Art Deco arch with soft vertical beams of light strung across it like harp strings, right in front of
// you, and a glass highway sloping away behind it. Break a beam with your hand (just pass your hand through it) and it
// sings its note. Break any beam to begin: four soft clicks count you in, then glowing notes glide down the highway, one
// lane per beam, and reach the arch on the beat. Play each note as it arrives. A long glowing bar is a held note: keep
// your hand in the beam until its tail has passed. Two notes side by side are a chord: one hand each.
// About 33 seconds of a slow, calm original tune (72 to 80 beats a minute). Nothing is fast: it's a music box, not a
// race.
// Real-life trick (any rhythm game, and real harpists): watch the notes a little way up the highway, not at the arch,
// and let your hand fall into the beam on the beat; keep your hands close to the strings and move them only sideways.
// Here: the same tune every turn of a layout, so a family compares fairly. A note counts when a hand enters its beam
// within 0.18 s of the beat (PERFECT within 0.06 s); a note left alone is a miss. Breaking a beam with no note near
// just plays its note (no harm done).
// Points: a perfect 1, a good 0.3, a held note held all the way +0.3 (part of it for part); the total is scaled so a
// flawless run would be 99. ACE: the whole song with no misses.
// Layouts: 0 Five Beams (a short arch, single notes); 1 Chord Harp (six beams, chords for two hands); 2 Long Notes
// (seven beams in a gentle curve round you, held notes).
import { THREE, V3, Q, clamp } from '../core/util.js';
import { Booth } from './base.js';

const STAND = 0.3;                                   // every line stands here: the strings have to be in reach
const BZ = STAND - 0.5;                              // the beams' plane (booth-local z, straight layouts)
const Y0 = 0.95, Y1 = 1.8, STRIKE_Y = 1.32;          // beams run from Y0 to Y1; notes arrive at STRIKE_Y
const LEAD = 2.6;                                    // how long a note glides down the highway (s)
const PERFECT = 0.06, GOOD = 0.18, IN_X = 0.05, IN_Z = 0.07;
const GOODPTS = 0.3, HOLDPTS = 0.3;                                // a good is worth this much of a perfect
const COUNT = 4;                                     // count-in beats
const SCALE = [57, 60, 62, 64, 67, 69, 72, 74];      // A minor pentatonic-ish, low to high (MIDI)
const bySkill = (s, [a, b, c]) => s <= 0.6 ? a + (b - a) * clamp((s - 0.25) / 0.35, -0.7, 1) : b + (c - b) * clamp((s - 0.6) / 0.35, 0, 1.15);
// a tune: bars of four beats split by '|'; a token is a lane, '.' a rest, '0+3' a chord, '2~2' a note held two beats
const LAYOUTS = [
  { name: 'Five Beams', lanes: 5, bpm: 80, gap: 0.16,
    tune: '0 2 4 2 | 3 1 . . | 0 2 4 3 | 2 . . . | 1 3 4 3 | 2 0 . . | 4 3 2 1 | 0 . . . | 2 4 . 4 | 3 1 2 3 | 4 . . . |' },
  { name: 'Chord Harp', lanes: 6, bpm: 72, gap: 0.15,
    tune: '0+3 . 2 . | 1+4 . 3 . | 2+5 . 4 . | 3 . . . | 0+3 . 1 2 | 4+1 . . . | 5 4 3 2 | 1+4 . . . | 1 2 3 4 | 2+5 . . .' },
  { name: 'Long Notes', lanes: 7, bpm: 76, gap: 0.15, curve: 0.62,
    tune: '3~2 . 4 5 | 6~2 . 2 4 | 2~2 . 1 2 | 3~2 . 5 4 | 0 2 4 6 | 5~2 . 3 2 | 1~2 . 2 3 | 4~2 . 1 0 | 6 5 4 3 | 3~4 . . .' },
];
function parse(L) {
  const out = [];
  L.tune.split('|').forEach((bar, bi) => bar.trim().split(/\s+/).forEach((tok, k) => {
    if (tok === '.') return;
    const [lanes, hold] = tok.split('~');
    for (const ln of lanes.split('+')) out.push({ beat: bi * 4 + k, lane: +ln, hold: +(hold || 0) });
  }));
  return out;
}

export default class LaserHarp extends Booth {
  static info = {
    tip: 'Pass your hand through a beam to play it. Break any beam to start; play each note as it reaches the arch.',
    id: 'laserharp', name: 'Laser Harp', icon: 'star',
    how: 'Break a beam with your hand to play it. Play each glowing note as it reaches the arch.', ace: 'The whole song with no misses',
    items: 1, shell: { w: 2.6, d: 4.0, walls: false, back: false, counter: false }, wrap: 1.4,
    lines: { junior: STAND, regular: STAND, pro: STAND },
    variants: 3, variantNames: LAYOUTS.map(l => l.name),
  };

  // You play with your bare hands: no items, no tray.
  init() { super.init(); for (const it of this.items) it.dispose?.(); this.items.length = 0; return this; }
  makeItem() { return { rest() { }, dispose() { } }; }
  _buildTray() { return new THREE.Group(); }

  build() {
    const k = this.kit, p = this.pal, L = this.L = LAYOUTS[this.variant] || LAYOUTS[0];
    this.root.updateMatrixWorld(true);
    this.inv = this.root.matrixWorld.clone().invert();
    this.spb = 60 / L.bpm;
    this.beams = [...Array(L.lanes)].map((_, i) => {
      const u = i - (L.lanes - 1) / 2, x0 = u * L.gap;
      // on the curved frame the beams stand on an arc round you
      const a = L.curve ? x0 / L.curve : 0, x = L.curve ? Math.sin(a) * L.curve : x0, z = L.curve ? STAND - Math.cos(a) * L.curve : BZ;
      return { i, x, z, a, note: SCALE[Math.min(SCALE.length - 1, i + (L.lanes < 7 ? 1 : 0))], flash: 0, inside: [false, false] };
    });
    this.notes = parse(L).map((n, i) => ({ ...n, i, t: (COUNT + n.beat) * this.spb, end: (COUNT + n.beat + n.hold) * this.spb }));
    this.songEnd = Math.max(...this.notes.map(n => n.end)) + 1.2;
    this.rawMax = this.notes.reduce((s, n) => s + 1 + (n.hold ? HOLDPTS : 0), 0);
    // the arch: stepped chrome pillars, a gold sunburst lintel, emitters top and bottom of each beam
    const xs = this.beams.map(b => b.x), xl = Math.min(...xs) - 0.14, xr = Math.max(...xs) + 0.14, zc = this.beams.reduce((s, b) => s + b.z, 0) / this.beams.length;
    k.box(xr - xl + 0.3, 0.08, 0.5, [(xl + xr) / 2, 0.15, zc], p.trim, {});
    for (const x of [xl, xr]) {
      for (let j = 0; j < 3; j++) k.box(0.12 - j * 0.025, Y1 + 0.25 + j * 0.06, 0.12 - j * 0.025, [x, (Y1 + 0.25 + j * 0.06) / 2, zc], j % 2 ? p.gold : p.white, { shade: 0.1 });
    }
    k.box(xr - xl + 0.12, 0.07, 0.1, [(xl + xr) / 2, Y1 + 0.12, zc], p.white, {});
    k.box(xr - xl + 0.02, 0.025, 0.11, [(xl + xr) / 2, Y1 + 0.075, zc], p.gold, {});
    for (let i = 0; i < 9; i++) { const a = Math.PI * (i + 0.5) / 9, len = i % 2 ? 0.16 : 0.24; k.box(0.02, len, 0.012, [(xl + xr) / 2 + Math.cos(a) * (0.06 + len / 2), Y1 + 0.16 + Math.sin(a) * (0.06 + len / 2), zc], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false }); }
    for (const b of this.beams) {
      k.box(0.05, 0.05, 0.05, [b.x, Y0 - 0.03, b.z], p.metal, { rot: [0, -b.a, 0] });
      k.box(0.05, 0.05, 0.05, [b.x, Y1 + 0.03, b.z], p.metal, { rot: [0, -b.a, 0] });
      k.cyl(0.012, 0.012, Y0 - 0.2, [b.x, (Y0 + 0.2) / 2 - 0.03, b.z], p.white, { seg: 6 });
    }
    // the glass highway: a gently rising ramp behind the arch, lane lines in gold
    this.far = { y: 2.0, z: -3.3 };
    const len = Math.hypot(this.far.z - (zc - 0.1), this.far.y - STRIKE_Y), ang = Math.atan2(this.far.y - STRIKE_Y, -(this.far.z - (zc - 0.1)));
    const hw = (xr - xl) * 0.5 + 0.25, mid = [0, (this.far.y + STRIKE_Y) / 2 - 0.06, (this.far.z + zc - 0.1) / 2];
    k.box(hw * 2 * 1.2, 0.02, len, mid, p.glass, { rot: [ang, 0, 0], ground: false, shade: 0 });
    for (const b of this.beams) { const fx = this.farX(b); k.box(0.006, 0.004, len, [(b.x + fx) / 2, mid[1] + 0.014, mid[2]], p.gold, { rot: [ang, -Math.atan2(fx - b.x, len), 0], ground: false }); }
    // the beams themselves: one thin glowing rod each (brighter when broken)
    this.beamMats = this.beams.map(b => new THREE.MeshBasicMaterial({ color: this.beamColor(b, 0), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.beams.forEach((b, i) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, Y1 - Y0, 6), this.beamMats[i]); m.position.set(b.x, (Y0 + Y1) / 2, b.z); this.root.add(m); });
    // notes: glowing beads, held notes get a tail bar
    this.beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 24);
    this.tails = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }), 12);
    for (const m of [this.beads, this.tails]) { m.frustumCulled = false; m.count = 0; this.root.add(m); }
    // a song bar on the plinth: burns down through the song
    this.barMat = new THREE.MeshBasicMaterial({ color: p.accent });
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(xr - xl, 0.02, 0.02), this.barMat);
    this.bar.position.set((xl + xr) / 2, 0.21, zc + 0.2); this.root.add(this.bar);
    this.songT = null;
    this.deco(xl, xr, zc, hw, len, ang, mid);
  }
  // ---- round six: a bandstand at the top of the highway, the canyon behind it, lit rails, a dressed arch
  // (all of it away from the beams, where your hands play)
  deco(xl, xr, zc, hw, len, ang, mid) {
    const k = this.kit, p = this.pal, F = this.far;
    decoCanyon(k, p, { x0: -2.0, x1: 2.0, z: F.z - 0.95, h: 3.6, seed: 13 + this.variant, towers: [[-1.3, 4.6], [1.45, 4.2]] });
    // the bandstand: a stepped Deco shell round the far end of the highway, a sunburst and a teal glow inside
    const bz = F.z - 0.35, by = F.y - 0.1;
    k.box(2.0, by, 0.4, [0, by / 2, bz], p.cream, { shade: 0.12 });
    k.box(2.04, 0.05, 0.42, [0, by + 0.025, bz], p.gold, {});
    for (let j = 0; j < 3; j++) {
      k.box(1.9 - j * 0.5, 0.22, 0.32, [0, by + 0.16 + j * 0.22, bz - 0.04], j % 2 ? p.white : p.cream, { shade: 0.1 });
      k.box(1.92 - j * 0.5, 0.025, 0.33, [0, by + 0.27 + j * 0.22, bz - 0.04], p.gold, {});
    }
    for (let i = 0; i < 4; i++) { const x = -0.75 + i * 0.5; k.box(0.08, by - 0.4, 0.01, [x, by / 2, bz + 0.205], p.accent, { glow: i === 1 || i === 2, ground: false }); }
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (i + 0.5) / 11, l = (i % 2 ? 0.5 : 0.7) * decoJit(i, 0.06);
      k.box(0.03, l, 0.015, [Math.cos(a) * (0.2 + l / 2), by + 0.72 + Math.sin(a) * (0.2 + l / 2), bz + 0.14], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
    }
    k.cyl(0.2, 0.2, 0.04, [0, by + 0.72, bz + 0.15], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false });
    k.cyl(0.13, 0.13, 0.05, [0, by + 0.72, bz + 0.16], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 22, ground: false, glow: true });
    // rails along the highway's edges: chrome with a row of little glowing studs, on stepped chrome legs
    const dirZ = -Math.cos(ang), dirY = Math.sin(ang), W = hw * 1.2 + 0.03;
    for (const s of [-1, 1]) {
      k.box(0.03, 0.04, len, [s * W, mid[1] + 0.03, mid[2]], p.white, { rot: [ang, 0, 0], ground: false });
      for (let i = 0; i < 9; i++) {
        const f = (i + 0.5) / 9 - 0.5, y = mid[1] + 0.06 + dirY * f * len, z = mid[2] + dirZ * f * len;
        k.sphere(0.012, [s * W, y, z], i % 2 ? p.bulb : p.accent, { glow: true, seg: 6 });
        if (i % 3 === 1) { k.cyl(0.015, 0.02, y - 0.12, [s * W, (y - 0.12) / 2 + 0.06, z], p.white, { seg: 6 }); k.box(0.08, 0.05, 0.08, [s * W, 0.025, z], p.trim, {}); }
      }
    }
    // the arch: gold chevrons up both pillars, a teal glass lamp on each, a stepped plinth front with chevrons
    for (const x of [xl, xr]) {
      for (let j = 0; j < 4; j++) for (const s of [-1, 1]) k.box(0.06, 0.014, 0.008, [x + s * 0.02, 0.6 + j * 0.3, zc + 0.062], p.gold, { rot: [0, 0, s * 0.6], ground: false });
      k.cyl(0.006, 0.012, 0.1, [x, Y1 + 0.47, zc], p.gold, { seg: 6 });
      k.sphere(0.03, [x, Y1 + 0.55, zc], p.accent, { glow: true, seg: 8 });
    }
    decoChevrons(k, p, xl - 0.1, xr + 0.1, 0.15, zc + 0.252, 0.3);
  }
  beamColor(b, k) { const c = new THREE.Color(b.i % 2 ? this.pal.accent : this.pal.cream); return c.lerp(new THREE.Color(0xffffff), k); }
  farX(b) { return b.x * 1.6; }
  // where a note is when it is `ahead` seconds from its beat (booth-local)
  notePos(n, ahead, out = new V3()) {
    const b = this.beams[n.lane], f = clamp(ahead / LEAD, -0.2, 1);
    return out.set(b.x + (this.farX(b) - b.x) * f, STRIKE_Y + (this.far.y - STRIKE_Y) * f, (b.z - 0.04) + (this.far.z - (b.z - 0.04)) * f);
  }

  setup() {
    this.turnId = (this.turnId || 0) + 1;
    this.songT = null; this.raw = 0; this.misses = 0; this.hitsN = 0; this.perfects = 0; this.lastClick = -1;
    for (const n of this.notes) { n.state = 'wait'; n.held = 0; n.hand = null; }
    for (const b of this.beams) { b.flash = 0; b.inside = [false, false]; }
    this.bar.scale.x = 1;
    this.detail = '';
  }
  busy() { return false; }

  // ------------------------------------------------------------------ per frame: hands in beams, the song
  tick(dt) {
    if (this.state !== 'play') { this.show(dt); return; }
    if (this.songT != null) this.songT += dt;
    const s = this.songT;
    // the count-in clicks
    if (s != null && s < COUNT * this.spb) { const beat = Math.floor(s / this.spb); if (beat > this.lastClick) { this.lastClick = beat; this.game.audio?.play('tick', { pos: this.kit.toWorld([0, 1.6, BZ]), strength: 0.5 }); } }
    const hands = this.game.input.hands, p = new V3();
    hands.forEach((h, hi) => {
      if (!h.connected) return;
      this.kit.toLocal(p.set(0, 0, -0.05).applyQuaternion(h.quat).add(h.pos), p);
      for (const b of this.beams) {
        const lx = (p.x - b.x) * Math.cos(b.a) + (p.z - b.z) * Math.sin(b.a), lz = -(p.x - b.x) * Math.sin(b.a) + (p.z - b.z) * Math.cos(b.a);
        const inside = Math.abs(lx) < IN_X && Math.abs(lz) < IN_Z && p.y > Y0 && p.y < Y1;
        if (inside && !b.inside[hi]) this.strike(b, h, hi);
        if (!inside && b.inside[hi]) this.leave(b, hi);
        b.inside[hi] = inside;
      }
    });
    if (s != null) {
      for (const n of this.notes) {
        if (n.state === 'wait' && s > n.t + GOOD) { n.state = 'miss'; this.misses++; this.beams[n.lane].flash = -0.6; }
        if (n.state === 'hold') {
          if (s >= n.end) { n.held = 1; n.state = 'done'; this.raw += HOLDPTS; this.chime(this.beams[n.lane], 0.5); }
          else n.held = (s - n.t) / (n.end - n.t);
        }
      }
      this.bar.scale.x = Math.max(0.001, 1 - s / this.songEnd);
      this.points = 99 * this.raw / this.rawMax;
      this.detail = `${this.hitsN} of ${this.notes.length} notes, ${this.perfects} perfect${this.misses ? `, ${this.misses} missed` : ''}`;
      if (s >= this.songEnd && !this.cleared) {
        if (!this.misses) this.makeAce(this.kit.toWorld([0, 2.1, BZ]));
        else this.game.fx?.say?.(`${this.hitsN} of ${this.notes.length} notes!`, this.kit.toWorld([0, 2.0, BZ]));
        this.clear();
      }
    }
    this.show(dt);
  }
  idleTick(dt) { this.show(dt); }

  strike(b, h, hi) {
    b.flash = 1;
    h.pulse(0.25, 25);
    if (this.songT == null) { this.songT = 0; this.lastClick = -1; this.voice(b, 0.6); return; }   // the first break starts the song
    const s = this.songT;
    let best = null;
    for (const n of this.notes) if (n.lane === b.i && n.state === 'wait' && Math.abs(s - n.t) <= GOOD && (!best || Math.abs(s - n.t) < Math.abs(s - best.t))) best = n;
    this.voice(b, best ? 1 : 0.5);
    if (!best) return;
    const e = Math.abs(s - best.t), perfect = e <= PERFECT;
    this.raw += perfect ? 1 : GOODPTS;
    this.hitsN++; if (perfect) this.perfects++;
    best.state = best.hold ? 'hold' : 'done'; best.hand = hi;
    h.pulse(perfect ? 0.6 : 0.4, perfect ? 45 : 30);
    this.game.fx?.burst?.('sparkle', this.kit.toWorld([b.x, STRIKE_Y, b.z]), perfect ? this.pal.gold : this.pal.bulb2, perfect ? 0.6 : 0.35);
  }
  // a hand leaving a beam lets go of a held note early (it keeps the part it held)
  leave(b, hi) {
    for (const n of this.notes) if (n.state === 'hold' && n.lane === b.i && n.hand === hi) { n.state = 'done'; this.raw += HOLDPTS * clamp(n.held, 0, 1); }
  }
  chime(b, v) { this.voice(b, v, true); }
  // the beam's note: a soft synth pluck (silent in the tests, where there is no audio)
  voice(b, v = 1, bell = false) {
    const a = this.game.audio, pos = this.kit.toWorld([b.x, STRIKE_Y, b.z]);
    if (!(a?._tone && a.ctx?.state === 'running')) { a?.play?.('ding', { pos, strength: 0.3 * v }); return; }
    if (a.voices > a.maxVoices) return;
    const o = a._out(pos, 1), t = a.ctx.currentTime + 0.005, f = 440 * Math.pow(2, (b.note - 69) / 12);
    a._tone(o, f, t, bell ? 0.9 : 1.4, { type: 'triangle', vol: 0.09 * v, attack: 0.012 });
    a._tone(o, f * 2, t, 0.6, { type: 'sine', vol: 0.03 * v, attack: 0.01 });
    if (!bell) a._tone(o, f / 2, t, 1.2, { type: 'sine', vol: 0.035 * v, attack: 0.04 });
  }

  show(dt = 0) {
    for (const b of this.beams) {
      const k = b.flash > 0 ? b.flash : 0, held = this.notes.some(n => n.state === 'hold' && n.lane === b.i);
      this.beamMats[b.i].color.copy(b.flash < 0 ? new THREE.Color(this.pal.dark).lerp(this.beamColor(b, 0), 1 + b.flash) : this.beamColor(b, Math.max(k, held ? 0.7 : 0)));
      this.beamMats[b.i].opacity = 0.55 + 0.4 * Math.max(k, held ? 0.6 : 0);
      b.flash = b.flash > 0 ? Math.max(0, b.flash - dt * 3) : Math.min(0, b.flash + dt * 1.5);
    }
    const m = new THREE.Matrix4(), q = new Q(), sc = new V3(), pos = new V3(), pos2 = new V3();
    let nb = 0, nt = 0;
    const s = this.songT;
    if (s != null && this.state === 'play') for (const n of this.notes) {
      const ahead = n.t - s;
      if (ahead > LEAD || n.state === 'miss' || (n.state === 'done' && !n.hold) || (n.state === 'done' && n.end < s)) continue;
      if (ahead < -GOOD && n.state === 'wait') continue;
      if (nb < 24 && n.state === 'wait') { this.notePos(n, ahead, pos); m.compose(pos, q.identity(), sc.set(1, 0.7, 1)); this.beads.setMatrixAt(nb, m); this.beads.setColorAt(nb, this.beamColor(this.beams[n.lane], 0.5)); nb++; }
      if (n.hold && nt < 12) {
        this.notePos(n, Math.max(0, ahead), pos); this.notePos(n, Math.min(LEAD, n.end - s), pos2);
        const d = pos2.clone().sub(pos), L = d.length();
        if (L > 0.01) { m.compose(pos.clone().add(pos2).multiplyScalar(0.5), q.setFromUnitVectors(new V3(0, 0, 1), d.normalize()), sc.set(0.03, 0.012, L)); this.tails.setMatrixAt(nt++, m); }
      }
    }
    this.beads.count = nb; this.tails.count = nt;
    this.beads.instanceMatrix.needsUpdate = true; this.tails.instanceMatrix.needsUpdate = true;
    if (this.beads.instanceColor) this.beads.instanceColor.needsUpdate = true;
  }
  aimTargets() { return this.beams.map(b => this.kit.toWorld([b.x, STRIKE_Y, b.z])); }

  // ------------------------------------------------------------------ a scripted player
  // Hands rest a hand's width in front of the strings. Each note goes to the hand on its side (the other hand if that one
  // is holding a note); the hand slides across to the lane, then dips through the beam on the beat, with a timing error
  // and the odd lapse by skill, and stays in for a held note.
  async bot(d, skill, rnd) {
    const turn = this.turnId, alive = () => this.turnId === turn && this.state === 'play';
    const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
    const P = { sd: bySkill(skill, [0.2, 0.085, 0.042]), bias: bySkill(skill, [0.05, 0.02, 0.0]), lapse: bySkill(skill, [0.15, 0.014, 0.016]), letgo: bySkill(skill, [0.5, 0.15, 0.03]) };
    const BACK = 0.17, IN = 0.15;
    // plan: which hand plays which note, when it enters the beam and when it leaves
    const plan = { left: [], right: [] }, free = { left: -9, right: -9 };
    for (const n of this.notes) {
      const b = this.beams[n.lane];
      let side = b.x < -1e-3 ? 'left' : b.x > 1e-3 ? 'right' : (free.left <= free.right ? 'left' : 'right');
      const chord = this.notes.find(o => o !== n && o.t === n.t && o.lane !== n.lane);
      if (chord) side = n.lane < chord.lane ? 'left' : 'right';
      const other = side === 'left' ? 'right' : 'left';
      if (free[side] > n.t - 0.25 && free[other] <= n.t - 0.25) side = other;
      if (rnd() < P.lapse) continue;                         // lost the thread for this one
      const te = n.t + P.bias + g() * P.sd;
      const out = n.hold ? (rnd() < P.letgo ? n.t + (n.end - n.t) * (0.3 + 0.5 * rnd()) : n.end + 0.08) : te + 0.12;
      plan[side].push({ te, out, b });
      free[side] = out + 0.12;
    }
    // first, break the middle beam to start the song
    const start = this.beams[Math.floor(this.beams.length / 2)];
    const at = (b, dz) => this.kit.toWorld([b.x - Math.sin(b.a) * dz, STRIKE_Y, b.z + Math.cos(b.a) * dz]);
    await d.move('left', at(this.beams[0], BACK), 0.4);
    await d.move('right', at(start, BACK), 0.4);
    await d.move('right', at(start, 0), 0.15);
    await d.move('right', at(start, BACK), 0.15);
    const run = side => d.custom(side, (h, t, dt) => {
      if (!alive()) return true;
      const s = this.songT ?? 0, list = plan[side];
      while (list.length && s > list[0].out + IN) list.shift();
      const ev = list[0];
      if (!ev) return s > this.songEnd;
      // slide sideways to the lane while out of the beam, dip in on time (the hand passes the beam's edge about 0.05 s
      // before it reaches the string), stay for a held note, then draw back
      const dzIn = clamp((ev.te + 0.056 - s) / IN, 0, 1), dzOut = clamp((s - ev.out) / IN, 0, 1);
      const dz = BACK * Math.max(dzIn, dzOut);
      const want = at(ev.b, dz), cur = h.pos.clone();
      const fx = want.clone().sub(cur);
      if (dz > 0.9 * BACK) h.pos.addScaledVector(fx, Math.min(1, dt * 10)); else h.pos.copy(want);
      h.aimPos.copy(h.pos);
      return false;
    });
    await Promise.all([run('left'), run('right')]);
  }
}

// ---------------------------------------------------------------- Mars Art Deco dressing (round six)
// Static parts only, through the kit (merged into the booth's one mesh), and never a collider: nothing here can touch a
// ball, a bolt or a hand. Repeated pieces get a small tint and size wobble so nothing looks stamped.
const decoJit = (i, a = 0.08) => 1 - a / 2 + a * (((Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1 + 1) % 1);
const decoTint = (c, i, a = 0.08) => new THREE.Color(c).multiplyScalar(decoJit(i, a));
// a chrome pylon: a plinth, a fluted shaft with gold bands, a stepped cap and a teal glass lamp on a gold finial
function decoPylon(k, p, x, z, h, w = 0.14) {
  k.box(w + 0.08, 0.14, w + 0.08, [x, 0.07, z], p.trim, {});
  k.box(w + 0.04, 0.05, w + 0.04, [x, 0.165, z], p.gold, {});
  k.box(w, h - 0.19, w, [x, 0.19 + (h - 0.19) / 2, z], p.white, { shade: 0.1 });
  for (const s of [-1, 1]) k.box(0.012, h - 0.5, 0.008, [x + s * w * 0.22, 0.2 + (h - 0.3) / 2, z + w / 2 + 0.002], p.teal, {});
  for (let j = 0; j < 3; j++) k.box(w + 0.014, 0.024, w + 0.014, [x, 0.55 + j * (h - 0.75) / 2.4, z], p.gold, {});
  for (let j = 0; j < 3; j++) k.box(w + 0.07 - j * 0.045, 0.07, w + 0.07 - j * 0.045, [x, h + 0.035 + j * 0.07, z], j % 2 ? p.gold : p.trim, {});
  k.cyl(0.01, 0.018, 0.14, [x, h + 0.28, z], p.gold, { seg: 6 });
  k.cyl(0.032, 0.026, 0.07, [x, h + 0.38, z], p.accent, { seg: 8, glow: true });
  k.cone(0.03, 0.05, [x, h + 0.44, z], p.gold, { seg: 8 });
}
// the gate over a booth: two pylons, a lintel with chevrons, a gold sunburst fan with a teal glass eye
function decoGate(k, p, { w, z, h = 2.3, rays = 15, lintel = true, fan = 0.62 }) {
  for (const s of [-1, 1]) decoPylon(k, p, s * w / 2, z, h);
  if (!lintel) return;
  k.box(w, 0.08, 0.1, [0, h + 0.1, z], p.trim, {});
  k.box(w, 0.025, 0.11, [0, h + 0.05, z], p.gold, {});
  const n = Math.max(3, Math.floor(w / 0.32));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) if (Math.abs(-w / 2 + (i + 0.5) * w / n) > 0.3) k.box(0.09, 0.016, 0.01, [-w / 2 + (i + 0.5) * w / n + s * 0.03, h + 0.1, z + 0.056], p.gold, { rot: [0, 0, s * 0.6], ground: false });
  const cy = h + 0.15;
  for (let i = 0; i < rays; i++) {
    const a = Math.PI * (i + 0.5) / rays, len = (i % 2 ? 0.76 : 1) * fan * decoJit(i, 0.06);
    k.box(0.034, len, 0.02, [Math.cos(a) * (0.16 + len / 2), cy + Math.sin(a) * (0.16 + len / 2), z], i % 2 ? p.yellow : p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.17, 0.17, 0.04, [0, cy, z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false });
  k.cyl(0.11, 0.11, 0.05, [0, cy, z + 0.005], p.accent, { rot: [Math.PI / 2, 0, 0], seg: 20, ground: false, glow: true });
  k.torus(0.135, 0.008, [0, cy, z + 0.03], p.white, { seg: 24, tseg: 4, ground: false });
}
// the canyon behind a booth (from x0 to x1, its face at z, going back): stepped strata mesas in two rows with tinted
// bands, hoodoo pillars at the ends, dunes at the foot, and optional Deco towers with teal glass (towers: [[x, h], ...])
function decoCanyon(k, p, { x0, x1, z, h = 2.8, seed = 1, towers = [], dunes = true }) {
  const sand = p.sand ?? p.floor, stone = p.stone ?? p.wood, strata = [stone, p.red, sand, p.deck ?? stone, stone];
  const n = Math.max(3, Math.round((x1 - x0) / 0.42)), cw = (x1 - x0) / n;
  for (let row = 0; row < 2; row++) for (let i = 0; i < n + row; i++) {
    const x = x0 + cw * (i + 0.5 - row * 0.5), hh = (h + row * 0.75) * (0.86 + 0.14 * Math.sin(i * 1.7 + seed * 2.3 + row)) + ((i + seed) % 3) * 0.12;
    const d = 0.4 + (i % 2) * 0.08, zz = z - d / 2 - row * 0.62 - (i % 2) * 0.05;
    for (let j = 0; j < 5; j++) {
      const bh = hh / 5 * (j === 4 ? 0.8 : 1), y = j * hh / 5 + bh / 2, inset = j * 0.012 + (j === 4 ? 0.04 : 0);
      k.box(cw * 1.04 - inset, bh, d - inset, [x, y, zz], decoTint(strata[(i + j + seed + row) % 5], i * 7 + j + row * 31).multiplyScalar(row ? 0.88 : 1), { shade: 0.06 });
    }
  }
  for (const [x, s] of [[x0 - 0.12, -1], [x1 + 0.12, 1]]) for (const [dz, hh, r] of [[0.1, h * 0.95, 0.2], [-0.5, h * 1.12, 0.25]]) {
    k.cyl(r * 0.78, r, hh, [x + s * 0.05, hh / 2, z + dz], stone, { seg: 6 });
    k.cyl(r * 0.84, r * 0.84, 0.12, [x + s * 0.05, hh * 0.56, z + dz], p.red, { seg: 6 });
    k.cyl(r * 0.6, r * 0.8, 0.22, [x + s * 0.05, hh + 0.11, z + dz], sand, { seg: 6 });
  }
  if (dunes) for (let i = 0; i < 4; i++) {
    const x = x0 + (x1 - x0) * (i + 0.5) / 4 + Math.sin(i * 2.1 + seed) * 0.2, r = 0.35 + 0.12 * ((i + seed) % 3);
    k.sphere(r, [x, 0.02, z + 0.22], decoTint(sand, i + seed * 5, 0.1), { scale: [1.6, 0.3, 0.7], seg: 12, shade: 0.1 });
  }
  for (const [tx, th] of towers) decoTower(k, p, tx, z - 0.75, th);
}
// a stepped Art Deco tower: three setbacks in cream and white with gold bands, glowing teal window strips and a spire
function decoTower(k, p, x, z, h) {
  const tiers = [[0.62, h * 0.5], [0.46, h * 0.3], [0.3, h * 0.2]];
  let y = 0;
  tiers.forEach(([w, th], i) => {
    k.box(w, th, w * 0.8, [x, y + th / 2, z], i % 2 ? p.white : p.cream, { shade: 0.12 });
    k.box(w + 0.03, 0.04, w * 0.8 + 0.03, [x, y + th, z], p.gold, {});
    for (let j = -1; j <= 1; j++) k.box(0.035, th * 0.66, 0.01, [x + j * w * 0.26, y + th * 0.5, z + w * 0.4 + 0.004], p.accent, { glow: i === 0 || j === 0, ground: false });
    y += th;
  });
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (i + 0.5) / 7, len = i % 2 ? 0.14 : 0.2;
    k.box(0.02, len, 0.012, [x + Math.cos(a) * (0.06 + len / 2), y - 0.2 + Math.sin(a) * (0.06 + len / 2), z + 0.13], p.gold, { rot: [0, 0, a - Math.PI / 2], ground: false });
  }
  k.cyl(0.006, 0.03, 0.5, [x, y + 0.25, z], p.gold, { seg: 6 });
  k.sphere(0.035, [x, y + 0.52, z], p.bulb2, { glow: true, seg: 8 });
}
// chevrons in a row (a counter front, a plinth): pairs of gold slats meeting in a V
function decoChevrons(k, p, x0, x1, y, z, step = 0.5, col) {
  const n = Math.max(1, Math.round((x1 - x0) / step));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) k.box(0.13, 0.025, 0.01, [x0 + (i + 0.5) * (x1 - x0) / n + s * 0.045, y, z], col ?? p.gold, { rot: [0, 0, s * 0.6], ground: false });
}

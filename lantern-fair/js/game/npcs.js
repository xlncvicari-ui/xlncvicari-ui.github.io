// The visitors are ragdolls you can play with (2026-12-10, the owner: "punch and ragdoll the NPCs and have fun throwing
// them around or dragging them"). A visitor stands, strolls or sits as one cheap mesh. Punch one (swing a hand into
// them), hit one with a thrown toy, or grab one with the grip, and they come apart into a six-piece ragdoll (head,
// body, two arms, two legs, joined at the neck, shoulders and hips): hold the grip to drag them about, swing and let go
// to throw them. Once they lie still they pop back up with a boing, see stars for a moment, and walk back to where they
// were. Not during your turn at a booth (you're playing then). At most four lie about at once.
// The same ragdoll is used for you when someone's toy knocks you over (main.js knockdown).
import { THREE, V3, Q, RAPIER, HEADLESS, clamp } from '../core/util.js';
import { figurineParts, FIG_PIVOTS } from './cosmetics.js';

export const RAG = { MAX_DOWN: 4, PUNCH_SPEED: 1.7, PUNCH_K: 5.5, GRAB_R: 0.14, PULL: 16, PULL_MAX: 11, STILL: 1.1, MAX_TIME: 9, WALK: 0.9 };
const HEAD_R = 0.13, HEAD_Y = 0.36;
// body shapes at scale 1 (capsules stand along Y) and masses in kg
const SHAPES = {
  head: { s: r => ({ type: 'ball', r: HEAD_R * r }), m: 1.6 },
  torso: { s: r => ({ type: 'capsule', hh: 0.045 * r, r: 0.075 * r }), m: 3.6 },
  armL: { s: r => ({ type: 'capsule', hh: 0.045 * r, r: 0.024 * r }), m: 0.5 }, armR: { s: r => ({ type: 'capsule', hh: 0.045 * r, r: 0.024 * r }), m: 0.5 },
  legL: { s: r => ({ type: 'capsule', hh: 0.028 * r, r: 0.034 * r }), m: 0.8 }, legR: { s: r => ({ type: 'capsule', hh: 0.028 * r, r: 0.034 * r }), m: 0.8 },
};
// joints: [part, anchor point on the standing figure at scale 1]
const JOINTS = [['head', [0, 0.255, 0]], ['armL', [-0.095, 0.232, 0]], ['armR', [0.095, 0.232, 0]], ['legL', [-0.04, 0.098, 0]], ['legR', [0.04, 0.098, 0]]];
const rotY = (v, a) => new V3(v.x * Math.cos(a) + v.z * Math.sin(a), v.y, -v.x * Math.sin(a) + v.z * Math.cos(a));

// A ragdoll of a figurine with this look, standing at pos facing yaw, scale s. Returns { parts: {tag: {body, mesh, r}}, owner, age, still }.
export function makeRagdoll(game, look, skin, pos, yaw, s, mat) {
  const phys = game.phys, owner = { ragdoll: true }, geos = HEADLESS ? null : figurineParts(look, skin), q = new Q().setFromAxisAngle(new V3(0, 1, 0), yaw);
  const parts = {};
  for (const [tag, piv] of Object.entries(FIG_PIVOTS)) {
    const at = pos.clone().add(rotY(new V3(...piv).multiplyScalar(s), yaw));
    const sh = SHAPES[tag].s(s);
    let mesh = null;
    if (!HEADLESS) { mesh = new THREE.Mesh(geos[tag], mat); mesh.scale.setScalar(s); mesh.position.copy(at); mesh.quaternion.copy(q); game.scene.add(mesh); }
    const body = phys.body(at, q, sh, { owner, mat: tag === 'head' ? 'rubber' : 'cloth', mass: SHAPES[tag].m, linDamp: 0.15, angDamp: 0.6, ccd: tag === 'head' || tag === 'torso', obj: mesh, sleep: true });
    parts[tag] = { body, mesh, r: sh.r + (sh.hh || 0) * 0.6, tag };
  }
  for (const [tag, a] of JOINTS) {
    const A = new V3(...a), T = new V3(...FIG_PIVOTS.torso), P = new V3(...FIG_PIVOTS[tag]);
    const l1 = A.clone().sub(T).multiplyScalar(s), l2 = A.clone().sub(P).multiplyScalar(s);
    const j = phys.world.createImpulseJoint(RAPIER.JointData.spherical({ x: l1.x, y: l1.y, z: l1.z }, { x: l2.x, y: l2.y, z: l2.z }), parts.torso.body, parts[tag].body, true);
    try { j.setContactsEnabled(false); } catch { }
  }
  return { parts, owner, age: 0, still: 0, scale: s };
}
export function removeRagdoll(game, rd) {
  game.phys.removeOwned(rd.owner);
  for (const p of Object.values(rd.parts)) if (p.mesh) { game.scene.remove(p.mesh); }
}
const bpos = b => { const t = b.translation(); return new V3(t.x, t.y, t.z); };
const bvel = b => { const v = b.linvel(); return new V3(v.x, v.y, v.z); };

export class Visitors {
  constructor(game) {
    this.game = game;
    this.people = game.fair?.people || [];
    this.down = [];                // visitors lying about as ragdolls
    this.grab = [null, null];      // per hand: { rd, part }
    this.prev = [new V3(), new V3()];
    this.vel = [new V3(), new V3()];
    this.mat = HEADLESS ? null : game.material(0, 'vertex');
    this._pre = (dt) => this._pull(dt);
    game.phys.preStep.add(this._pre);
  }
  // Where a standing visitor's body is: a capsule from the ground up (height from its scale).
  _standing(P) { const m = P.m; return { base: new V3(m.position.x, P.kind === 'sit' ? (P.h || 0.45) - 0.3 : 0, m.position.z), h: 0.36 * m.scale.y + 0.13 * m.scale.y, r: 0.1 * m.scale.x }; }
  // Is a point inside (or within pad of) any standing visitor? Returns that visitor.
  standingAt(p, pad = 0) {
    for (const P of this.people) {
      if (P.busy || !P.m.visible) continue;
      const c = this._standing(P);
      if (p.y < c.base.y - pad || p.y > c.base.y + c.h + pad) continue;
      if (Math.hypot(p.x - c.base.x, p.z - c.base.z) < c.r + pad) return P;
    }
    return null;
  }
  partAt(p, pad = 0) {
    let best = null, bd = Infinity;
    for (const d of this.down) for (const pt of Object.values(d.rd.parts)) { const dist = bpos(pt.body).distanceTo(p) - pt.r - pad; if (dist < 0 && dist < bd) { bd = dist; best = { d, pt }; } }
    return best;
  }
  // Knock a standing visitor over: they become a ragdoll with this push (kg m/s) at the torso.
  knock(P, impulse = new V3(), noisy = true) {
    if (P.busy) return null;
    if (this.down.length >= RAG.MAX_DOWN) this._getUp(this.down[0]);
    const g = this.game, m = P.m, s = m.scale.x;
    const base = new V3(m.position.x, P.kind === 'sit' ? Math.max(0, (P.h || 0.45) - 0.3) : 0, m.position.z);
    const rd = makeRagdoll(g, P.look || {}, P.skin, base, m.rotation.y, s, this.mat);
    m.visible = false; P.busy = 'down';
    const d = { P, rd, home: P.kind === 'walk' ? null : P.pos.clone() };
    this.down.push(d);
    rd.parts.torso.body.applyImpulse({ x: impulse.x, y: impulse.y, z: impulse.z }, true);
    rd.parts.head.body.applyImpulse({ x: impulse.x * 0.3, y: impulse.y * 0.3 + 0.4, z: impulse.z * 0.3 }, true);
    if (noisy) { g.audio?.play('boing', { pos: base, strength: 0.6 }); g.audio?.play('thunk', { pos: base, strength: 0.8 }); }
    return d;
  }
  // A thrown thing at speed hits whatever visitor it passes through.
  hitBy(p, vel, mass = 0.15) {
    const sp = vel.length(); if (sp < 2.5) return false;
    const P = this.standingAt(p, 0.06);
    if (P) { this.knock(P, vel.clone().multiplyScalar(Math.max(2.2, mass * 14)).add(new V3(0, 1.2, 0))); this.game.fx?.burst?.('stars', p, null, 0.3); return true; }
    const hit = this.partAt(p, 0.04);
    if (hit) { hit.pt.body.applyImpulse({ x: vel.x * mass * 4, y: vel.y * mass * 4 + 0.3, z: vel.z * mass * 4 }, true); return true; }
    return false;
  }

  update(dt) {
    const g = this.game, now = g.input.time;
    // not while you're taking a turn at a booth: your hands are busy playing
    const b = g.round?.state === 'playing' ? g.round.booth : null, playing = !!(b && (b.state === 'play' || b.state === 'wrap'));
    g.input.hands.forEach((h, i) => {
      const v = this.vel[i];
      if (h.connected) { v.copy(h.pos).sub(this.prev[i]).divideScalar(Math.max(dt, 1e-3)); this.prev[i].copy(h.pos); }
      if (!h.connected || playing || g.riding || g.driving || g.travel?.trip) { if (this.grab[i]) this._let(i, h); return; }
      const G = this.grab[i];
      if (G) { if (!(h.grip > 0.35)) this._let(i, h); return; }
      // grab: squeeze the grip on a visitor (standing ones fall into your hand)
      if (h.down('grip') && !h.held) {
        const hit = this.partAt(h.pos, RAG.GRAB_R);
        if (hit) { this.grab[i] = { d: hit.d, pt: hit.pt }; h.grabbingNpc = true; h.pulse(0.4, 40); g.audio?.play('squeak', { pos: h.pos }); return; }
        const P = this.standingAt(h.pos, RAG.GRAB_R);
        if (P) { const d = this.knock(P, new V3(0, 0.5, 0), false); if (d) { const pt = this._nearestPart(d.rd, h.pos); this.grab[i] = { d, pt }; h.grabbingNpc = true; h.pulse(0.5, 50); g.audio?.play('boing', { pos: h.pos, strength: 0.4 }); } return; }
      }
      // punch: a hand swung into a visitor
      const sp = v.length();
      if (sp > RAG.PUNCH_SPEED && !h.held) {
        const P = this.standingAt(h.pos, 0.05);
        if (P) { this.knock(P, v.clone().multiplyScalar(RAG.PUNCH_K).add(new V3(0, 1.6, 0))); h.pulse(0.9, 70); g.fx?.burst?.('stars', h.pos.clone(), null, 0.35); return; }
        const hit = this.partAt(h.pos, 0.03);
        if (hit && !hit.d.cool) { hit.pt.body.applyImpulse({ x: v.x * 1.4, y: v.y * 1.4 + 0.6, z: v.z * 1.4 }, true); hit.d.cool = 0.2; h.pulse(0.6, 40); g.audio?.play('thunk', { pos: h.pos, strength: 0.5 }); }
      }
    });
    // lying about: once still (and nobody holds them), up they get
    for (const d of [...this.down]) {
      d.rd.age += dt; if (d.cool) d.cool = Math.max(0, d.cool - dt);
      const held = this.grab.some(G => G?.d === d);
      const moving = Object.values(d.rd.parts).some(p => bvel(p.body).lengthSq() > 0.06);
      d.rd.still = held || moving ? 0 : d.rd.still + dt;
      const torso = bpos(d.rd.parts.torso.body);
      if (torso.y < -6) { this._getUp(d, true); continue; }
      if (!held && (d.rd.still > RAG.STILL || d.rd.age > RAG.MAX_TIME)) this._getUp(d);
    }
    this._returning(dt);
  }
  _nearestPart(rd, p) { let best = rd.parts.torso, bd = Infinity; for (const pt of Object.values(rd.parts)) { const x = bpos(pt.body).distanceTo(p); if (x < bd) { bd = x; best = pt; } } return best; }
  _let(i, h) {
    const G = this.grab[i]; this.grab[i] = null; if (h) h.grabbingNpc = false;
    if (!G) return;
    // let go mid-swing: they fly with your hand's speed
    const v = this.vel[i].clone().multiplyScalar(1.15);
    if (v.length() > 1.2) for (const p of Object.values(G.d.rd.parts)) { const w = bvel(p.body).lerp(v, p === G.pt ? 1 : 0.6); p.body.setLinvel({ x: w.x, y: w.y, z: w.z }, true); }
    this.game.audio?.play('whoosh', { pos: bpos(G.pt.body), strength: clamp(v.length() / 8, 0.2, 1) });
  }
  // held parts are pulled to the hand every physics step (a springy drag; the rest of the body dangles on its joints)
  _pull(dt) {
    this.grab.forEach((G, i) => {
      if (!G) return;
      const h = this.game.input.hands[i], b = G.pt.body, p = bpos(b);
      const want = h.pos.clone().sub(p).multiplyScalar(RAG.PULL);
      if (want.length() > RAG.PULL_MAX) want.setLength(RAG.PULL_MAX);
      b.setLinvel({ x: want.x, y: want.y, z: want.z }, true);
      const w = b.angvel(); b.setAngvel({ x: w.x * 0.9, y: w.y * 0.9, z: w.z * 0.9 }, true);
    });
  }
  // Pop back up where they landed (or by the plaza if they ended up somewhere odd), see stars, then walk home.
  _getUp(d, lost = false) {
    const g = this.game, P = d.P, torso = bpos(d.rd.parts.torso.body);
    this.grab.forEach((G, i) => { if (G?.d === d) { this.grab[i] = null; g.input.hands[i].grabbingNpc = false; } });
    removeRagdoll(g, d.rd);
    this.down.splice(this.down.indexOf(d), 1);
    let at = new V3(torso.x, 0, torso.z);
    if (lost || g.walkable?.(at) === false || Math.hypot(at.x, at.z) < 2) at = P.kind === 'walk' ? new V3(Math.sin(P.a) * P.R, 0, Math.cos(P.a) * P.R) : P.pos.clone();
    const m = P.m; m.visible = true; m.position.copy(at); m.rotation.set(-Math.PI / 2, m.rotation.y, 0);
    P.busy = 'up'; P.upT = 0; P.from = at.clone();
    g.audio?.play('boing', { pos: at, strength: 0.5 });
    g.fx?.burst?.('dust', at.clone().add(new V3(0, 0.1, 0)), null, 0.6);
  }
  _returning(dt) {
    const g = this.game;
    for (const P of this.people) {
      if (P.busy === 'up') {
        P.upT += dt; const m = P.m, s = m.scale.x, k = clamp(P.upT / 0.55, 0, 1);
        // spring up from lying flat with a little overshoot and a squash
        const e = 1 - Math.pow(1 - k, 3), over = Math.sin(k * Math.PI) * 0.25;
        m.rotation.x = -Math.PI / 2 * (1 - e) + over * 0.3;
        m.scale.set(s, s * (1 + Math.sin(k * Math.PI * 2) * 0.12), s);
        // dizzy stars round the head for a moment
        if (P.upT > 0.4 && P.upT < 2.0 && Math.random() < dt * 14) { const a = g.time * 6 + Math.random(); g.fx?.add?.({ pos: m.position.clone().add(new V3(Math.cos(a) * 0.18 * s / 3, 0.42 * s + 0.05, Math.sin(a) * 0.18 * s / 3)), vel: new V3(-Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4), life: 0.45, size: 0.045, color: '#ffe066', shape: 'star', drag: 0.5, spin: 6 }); }
        if (P.upT > 2.0) { m.rotation.x = 0; m.scale.setScalar(s); P.busy = 'home'; }
        continue;
      }
      if (P.busy !== 'home') continue;
      const m = P.m, s = m.scale.x;
      let goal;
      if (P.kind === 'walk') { const a = Math.atan2(m.position.x, m.position.z); goal = new V3(Math.sin(a) * P.R, 0, Math.cos(a) * P.R); }
      else goal = new V3(P.pos.x, 0, P.pos.z);
      const to = goal.clone().sub(new V3(m.position.x, 0, m.position.z)), dist = to.length();
      if (dist < 0.15) { if (P.kind === 'walk') P.a = Math.atan2(goal.x, goal.z); P.busy = null; m.scale.setScalar(s); continue; }
      to.normalize();
      m.position.x += to.x * Math.min(dist, RAG.WALK * dt); m.position.z += to.z * Math.min(dist, RAG.WALK * dt);
      m.position.y = Math.abs(Math.sin(g.time * 6 + (P.ph || 0))) * 0.05;
      m.rotation.set(0, Math.atan2(to.x, to.z), Math.sin(g.time * 6) * 0.05);
    }
  }
  dispose() { this.game.phys.preStep.delete(this._pre); for (const d of this.down) removeRagdoll(this.game, d.rd); this.down = []; }
}

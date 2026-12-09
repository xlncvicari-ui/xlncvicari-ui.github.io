// The battle engine. Real time, but a coach's game: your kinling fights on its own with its basic move, and you coach it.
// Point at the table to send it somewhere (it holds that spot: hide behind a rock, stand in a pool, take the spirit pad),
// point at the rival to set it chasing again, and call its four moves (A, B, X, Y on the controllers), which cost spirit
// from your coach's bar. Swap by throwing another charm onto the table.
//
// Deterministic on purpose: only the seeded rng, a fixed 30 Hz step, and every coach input is a command stamped with the
// tick it applies on. Two headsets that start from the same seed and see the same commands play the same battle, so
// online play only has to send commands (js/net later). The view (js/game/battleview.js) only reads state and events.
//
// Numbers (tuned with tests/sim.mjs; the PLAYBOOK has the targets):
//   damage = power x 0.45 x (power stat / guard stat)^0.6 x affinity x 1.15 if the move matches the user's affinity
//            x level edge (1.5% per level, at most +-30%) x 0.92..1.08 x 1.5 on a critical (6%, Sharp Eyes 16%)
//   an even 1-on-1 between same-level commons lasts about 35-60 s.
import { MOVES } from '../data/moves.js';
import { BY_SPECIES } from '../data/roster.js';
import { mult } from '../data/affinities.js';
import { rng } from './rng.js';
import { statsOf } from './kinling.js';
import { LAYOUTS, START, ARENA, clampArena, solidPush, segRock, zoneAt } from './arena.js';

export const TICK = 1 / 30;
export const SPIRIT = { max: 10, start: 4, regen: 1, padBonus: 0.5 };
export const LIMITS = { matchSec: 240, swapCooldown: 4, sendDelay: 0.8, autoSendSec: 8, arriveSec: 0.6, pendingSec: 3 };
const WINDUP = { strike: 0.16, bolt: 0.22, beam: 0.35, burst: 0.3, cone: 0.28, dash: 0.25, zone: 0.25, guard: 0.05, buff: 0.25, blink: 0.1 };
const STATUS_IDS = ['burn', 'soak', 'root', 'knock', 'crack', 'jolt', 'chill', 'blind', 'dazzle', 'daze', 'fold'];

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export class Unit {
  constructor(battle, side, idx, ind, hp, at) {
    this.b = battle; this.side = side; this.idx = idx; this.ind = ind;
    this.sp = BY_SPECIES[ind.species];
    this.st = statsOf(ind);
    this.maxHp = this.st.maxHp; this.hp = hp;
    this.r = this.st.radius;
    this.x = at.x; this.z = at.z;
    this.fx = 0; this.fz = side === 0 ? -1 : 1;          // facing (unit vector)
    this.cds = {};                                       // moveId -> seconds left
    this.status = {};                                    // name -> seconds left
    this.buffs = [];                                     // { stat, mult, t }
    this.guard = null;                                   // { block, t, reflect }
    this.order = { type: 'chase' };                      // chase | go {x,z} | hold {x,z}
    this.act = null;                                     // { move, slot, t, aim }
    this.pending = null;                                 // { slot, aim, t } walking into range for a strike or dash
    this.dash = null;                                    // { dx, dz, t, move, hit }
    this.push = { x: 0, z: 0 };                          // knockback / pull velocity
    this.dodgeT = 0; this.arriveT = LIMITS.arriveSec; this.stillT = 0;
    this.waxUsed = false; this.sturdyUsed = false;
    this.moving = false; this.state = 'idle';            // idle | walk | windup | cast | hit | faint (for the view)
    this.hitT = 0; this.faintT = 0; this.fainted = false; this.held = false;
    this.dmgDealt = 0; this.dmgTaken = 0;
    this.moves = ind.moves.map(id => MOVES[id]).filter(Boolean);
    this.basic = this.moves.find(m => m.basic) || MOVES.bump;
  }
  get talent() { return this.sp.talent; }
  has(s) { return (this.status[s] || 0) > 0; }
  statMult(stat) { let m = 1; for (const b of this.buffs) if (b.stat === stat) m *= b.mult; return m; }
  get pow() { return this.st.pow * this.statMult('pow') * (this.talent === 'sunlit' && !this.b.night ? 1.15 : 1); }
  get grd() { return this.st.grd * this.statMult('grd') * (this.has('crack') ? 0.7 : 1); }
  get foc() { return this.st.foc * this.statMult('foc'); }
  get canAct() { return !this.fainted && !this.held && this.arriveT <= 0 && !this.has('jolt') && !this.dash; }
  speed() {
    if (this.has('root') || this.has('jolt') || this.has('fold') || this.held) return 0;
    let v = this.st.moveSpeed * this.statMult('spd');
    if (this.talent === 'swift') v *= 1.12;
    if (this.has('soak')) v *= 0.75;
    if (this.has('chill')) v *= 0.85;
    const pool = zoneAt(this.b.obs, 'pool', this.x, this.z);
    if (pool) v *= this.sp.aff === 'tide' ? 1.25 : 0.65;
    if (zoneAt(this.b.obs, 'bush', this.x, this.z)) v *= 0.85;
    for (const zn of this.b.zones) if (zn.side !== this.side && zn.move.slow && Math.hypot(this.x - zn.x, this.z - zn.z) < zn.radius) v *= zn.move.slow;
    return v;
  }
  cdRate() { return (0.55 + 0.45 * this.st.agility) * (this.has('chill') ? 0.75 : 1) * (this.ind.bond >= 50 ? 1.04 : 1); }
}

export class Battle {
  // opt: { seed, layout, night, wild, sides: [{ name, coach: 'player'|'ai'|'wild'|'remote', party: [kinling...], lead }] }
  constructor(opt) {
    this.opt = opt;
    this.r = rng(opt.seed ?? 1);
    this.layoutId = opt.layout || 'meadow';
    this.obs = LAYOUTS[this.layoutId] || LAYOUTS.open;
    this.night = !!opt.night;
    this.wild = !!opt.wild;
    this.tick = 0; this.time = 0;
    this.events = []; this.queue = []; this.shots = []; this.zones = [];
    this.state = 'fight';              // fight | capture | over
    this.winner = null; this.endReason = null; this.caught = null;
    this.sides = opt.sides.map((s, i) => ({
      i, name: s.name || (i ? 'Rival' : 'You'), coach: s.coach || (i ? 'ai' : 'player'),
      party: s.party, hp: s.party.map(k => statsOf(k).maxHp),
      spirit: SPIRIT.start, unit: null, sendT: -1, sendIdx: -1, sendAt: null, swapT: 0, waitT: 0, kos: 0,
    }));
    for (const s of this.sides) {
      const lead = s.party[opt.sides[s.i].lead ?? 0] ? (opt.sides[s.i].lead ?? 0) : 0;
      this._send(s, this._firstAlive(s, lead));
    }
  }
  // ------------------------------------------------------------------ input
  // Commands: { type: 'go', x, z } | { type: 'chase' } | { type: 'use', slot, x?, z? } | { type: 'swap', idx, x?, z? }
  //           | { type: 'send', idx, x?, z? } (after a knockout) | { type: 'forfeit' }
  command(side, cmd) { this.queue.push({ ...cmd, side, tick: cmd.tick ?? this.tick }); }
  drain() { const e = this.events; this.events = []; return e; }
  unit(side) { return this.sides[side].unit; }
  foe(side) { return this.sides[1 - side].unit; }
  alive(side) { return this.sides[side].hp.filter(h => h > 0).length; }
  _firstAlive(s, pref = 0) { if (s.hp[pref] > 0) return pref; return s.hp.findIndex(h => h > 0); }
  _ev(e) { e.time = this.time; this.events.push(e); }

  // ------------------------------------------------------------------ the step
  step() {
    const dt = TICK;
    if (this.state === 'over') return;
    // commands for this tick (sorted for determinism: by tick, then side)
    if (this.queue.length) {
      this.queue.sort((a, b) => a.tick - b.tick || a.side - b.side);
      while (this.queue.length && this.queue[0].tick <= this.tick) this._apply(this.queue.shift());
    }
    if (this.state === 'capture') { this.time += dt; this.tick++; return; }

    for (const s of this.sides) {
      const u = s.unit;
      const onPad = u && !u.fainted && zoneAt(this.obs, 'pad', u.x, u.z);
      s.spirit = Math.min(SPIRIT.max, s.spirit + dt * SPIRIT.regen * (onPad ? 1 + SPIRIT.padBonus : 1));
      s.swapT = Math.max(0, s.swapT - dt);
      if (s.sendT >= 0) { s.sendT -= dt; if (s.sendT < 0) this._send(s, s.sendIdx, s.sendAt); }
      if (!u && s.sendT < 0 && this.alive(s.i) > 0) {
        // waiting for a coach to throw the next one: bots and the wild do it on their own, people get a few seconds
        s.waitT += dt;
        const auto = s.coach === 'player' || s.coach === 'remote' ? LIMITS.autoSendSec : 1.6;
        if (s.waitT >= auto) this._send(s, this._firstAlive(s));
      }
    }
    for (const s of this.sides) if (s.unit) this._unit(s.unit, dt);
    this._separate();
    this._shots(dt);
    this._zones(dt);
    this._faints(dt);
    this.time += dt; this.tick++;
    if (this.time >= LIMITS.matchSec && this.state === 'fight') this._timeUp();
  }

  _apply(c) {
    const s = this.sides[c.side], u = s.unit;
    if (c.type === 'forfeit') return this._end(1 - c.side, 'forfeit');
    if (this.state !== 'fight') return;
    switch (c.type) {
      case 'go': if (u && !u.fainted) { const p = clampArena({ x: c.x, z: c.z }, u.r); u.order = { type: 'go', x: p.x, z: p.z }; u.pending = null; } break;
      case 'chase': if (u && !u.fainted) u.order = { type: 'chase' }; break;
      case 'use': if (u) this._use(u, c.slot, c.x != null ? { x: c.x, z: c.z } : null); break;
      case 'swap': {
        if (!u || u.fainted || s.swapT > 0 || c.idx === u.idx || !(s.hp[c.idx] > 0)) return;
        s.hp[u.idx] = u.hp; s.unit = null; s.swapT = LIMITS.swapCooldown;
        this._ev({ t: 'recall', side: s.i, idx: u.idx, x: u.x, z: u.z });
        s.sendT = LIMITS.sendDelay; s.sendIdx = c.idx; s.sendAt = c.x != null ? { x: c.x, z: c.z } : null;
        break;
      }
      case 'send': {
        if (u || s.sendT >= 0 || !(s.hp[c.idx] > 0)) return;
        this._send(s, c.idx, c.x != null ? { x: c.x, z: c.z } : null);
        break;
      }
    }
  }

  _send(s, idx, at = null) {
    if (idx == null || idx < 0 || !(s.hp[idx] > 0)) return;
    // a thrown charm lands where it lands, but only on your own half
    let p = at ? { x: at.x, z: at.z } : { ...START[s.i] };
    if (s.i === 0) p.z = clamp(p.z, 0.08, ARENA.hz - 0.05); else p.z = clamp(p.z, -ARENA.hz + 0.05, -0.08);
    clampArena(p, 0.05);
    const u = new Unit(this, s.i, idx, s.party[idx], s.hp[idx], p);
    const push = solidPush(this.obs, u.x, u.z, u.r); if (push) { u.x += push.x; u.z += push.z; }
    s.unit = u; s.sendT = -1; s.waitT = 0;
    this._ev({ t: 'send', side: s.i, idx, x: u.x, z: u.z, species: u.ind.species });
  }

  // ------------------------------------------------------------------ moves
  _use(u, slot, aim) {
    const m = u.moves[slot];
    if (!m || u.fainted) return false;
    const s = this.sides[u.side];
    if ((u.cds[m.id] || 0) > 0 || s.spirit < m.cost || !u.canAct) { this._ev({ t: 'nope', side: u.side, move: m.id }); return false; }
    if (u.act) { u.pending = { slot, aim, t: LIMITS.pendingSec, queued: true }; return true; }
    const foe = this.foe(u.side);
    // melee and charges walk into range first
    if ((m.kind === 'strike') && foe && !foe.fainted && dist(u, foe) > m.range + u.r + foe.r + 0.01) { u.pending = { slot, aim, t: LIMITS.pendingSec }; return true; }
    this._start(u, m, slot, aim);
    return true;
  }
  _start(u, m, slot, aim) {
    const s = this.sides[u.side], foe = this.foe(u.side);
    s.spirit -= m.cost;
    u.cds[m.id] = m.cd;
    const target = aim || (foe && !foe.fainted ? { x: foe.x, z: foe.z } : { x: u.x + u.fx * 0.3, z: u.z + u.fz * 0.3 });
    u.act = { move: m, slot, t: WINDUP[m.kind] ?? 0.2, aim: { x: target.x, z: target.z } };
    this._face(u, target.x, target.z);
    u.state = 'windup';
    this._ev({ t: 'windup', side: u.side, move: m.id, x: u.x, z: u.z, ax: target.x, az: target.z, dur: u.act.t });
  }
  _face(u, x, z) { const dx = x - u.x, dz = z - u.z, d = Math.hypot(dx, dz); if (d > 1e-4) { u.fx = dx / d; u.fz = dz / d; } }
  _aimDir(u, aim) {
    // re-aim at the rival if it is the target (it may have moved during the windup), wobble when dazzled
    let dx = aim.x - u.x, dz = aim.z - u.z;
    let a = Math.atan2(dz, dx);
    if (u.has('dazzle')) a += (this.r() - 0.5) * 1.2;
    return { x: Math.cos(a), z: Math.sin(a), len: Math.hypot(dx, dz) };
  }

  _fire(u) {
    const { move: m, aim } = u.act; u.act = null; u.state = 'cast';
    const foe = this.foe(u.side), live = foe && !foe.fainted ? foe : null;
    // aim follows the rival if the coach aimed at it (aim within 12 cm of where it was)
    const a = live && Math.hypot(aim.x - live.x, aim.z - live.z) < 0.12 + live.r ? { x: live.x, z: live.z } : aim;
    this._face(u, a.x, a.z);
    const d = this._aimDir(u, a);
    this._ev({ t: 'cast', side: u.side, move: m.id, kind: m.kind, x: u.x, z: u.z, dx: d.x, dz: d.z });
    switch (m.kind) {
      case 'strike':
        if (live && dist(u, live) <= m.range + u.r + live.r + 0.03) this._hit(u, live, m);
        else this._ev({ t: 'whiff', side: u.side, x: u.x, z: u.z });
        break;
      case 'bolt': {
        const n = m.count || 1;
        for (let i = 0; i < n; i++) {
          const off = n > 1 ? (i / (n - 1) - 0.5) * (m.spread || 0.2) : 0, ang = Math.atan2(d.z, d.x) + off;
          this.shots.push({ id: this.tick * 8 + i, side: u.side, move: m, x: u.x + Math.cos(ang) * u.r, z: u.z + Math.sin(ang) * u.r,
            vx: Math.cos(ang) * (m.speed || 1.4), vz: Math.sin(ang) * (m.speed || 1.4), left: m.range || 1, rad: 0.022, curve: m.curve ? (this.r() < 0.5 ? -1 : 1) * m.curve : 0,
            pierce: u.talent === 'riftborn', owner: u });
        }
        break;
      }
      case 'beam': {
        const len = m.range || 1, ex = u.x + d.x * len, ez = u.z + d.z * len;
        let f = m.pierce || u.talent === 'riftborn' ? null : segRock(this.obs, u.x, u.z, ex, ez, 0);
        const end = f == null ? 1 : f;
        const bx = u.x + d.x * len * end, bz = u.z + d.z * len * end;
        this._ev({ t: 'beam', side: u.side, move: m.id, x: u.x, z: u.z, ex: bx, ez: bz, width: m.width || 0.06 });
        if (live && segDist(live.x, live.z, u.x, u.z, bx, bz) <= (m.width || 0.06) / 2 + live.r) this._hit(u, live, m);
        break;
      }
      case 'burst':
        this._ev({ t: 'burst', side: u.side, move: m.id, x: u.x, z: u.z, radius: m.radius });
        if (live && dist(u, live) <= m.radius + live.r) this._hit(u, live, m);
        if (m.heal) this._heal(u, m.heal);
        break;
      case 'cone': {
        this._ev({ t: 'cone', side: u.side, move: m.id, x: u.x, z: u.z, dx: d.x, dz: d.z, range: m.range, arc: m.arc });
        if (live) {
          const dd = dist(u, live), ang = Math.acos(clamp(((live.x - u.x) * d.x + (live.z - u.z) * d.z) / Math.max(1e-6, dd), -1, 1));
          if (dd <= m.range + live.r && ang <= m.arc / 2 + Math.atan2(live.r, Math.max(dd, 1e-3))) this._hit(u, live, m);
        }
        break;
      }
      case 'dash': {
        const len = Math.min(m.range, live ? dist(u, live) + 0.05 : m.range);
        u.dash = { dx: d.x, dz: d.z, left: len, speed: len / 0.25, move: m, hit: false };
        break;
      }
      case 'zone': {
        const L = Math.min(d.len, m.range || 0.9), p = clampArena({ x: u.x + d.x * L, z: u.z + d.z * L }, 0.02);
        this.zones.push({ side: u.side, move: m, x: p.x, z: p.z, radius: m.radius, t: m.dur, tickT: 0, owner: u });
        this._ev({ t: 'zone', side: u.side, move: m.id, x: p.x, z: p.z, radius: m.radius, dur: m.dur });
        break;
      }
      case 'guard':
        u.guard = { block: m.block, t: m.dur, reflect: m.reflect || 0 };
        this._ev({ t: 'guard', side: u.side, move: m.id, x: u.x, z: u.z, dur: m.dur });
        break;
      case 'buff':
        if (m.heal) this._heal(u, m.heal);
        if (m.cleanse) { for (const k of STATUS_IDS) u.status[k] = 0; }
        if (m.buff) for (const [stat, mm] of Object.entries(m.buff)) u.buffs.push({ stat, mult: mm, t: m.dur });
        this._ev({ t: 'buff', side: u.side, move: m.id, x: u.x, z: u.z });
        break;
      case 'blink': {
        let to;
        if (m.behind && live) to = { x: live.x - live.fx * (live.r + u.r + 0.02), z: live.z - live.fz * (live.r + u.r + 0.02) };
        else if (m.dodge) {   // Hustle: a quick sidestep, away from a shot if one is coming
          const side = this.r() < 0.5 ? 1 : -1;
          const base = live ? { x: u.x - live.x, z: u.z - live.z } : { x: d.x, z: d.z };
          const bl = Math.hypot(base.x, base.z) || 1;
          to = d.len > 0.05 && Math.hypot(a.x - u.x, a.z - u.z) > 0.05 && (!live || Math.hypot(a.x - live.x, a.z - live.z) > 0.15)
            ? { x: u.x + d.x * Math.min(m.range, d.len), z: u.z + d.z * Math.min(m.range, d.len) }
            : { x: u.x + (-base.z / bl) * side * m.range, z: u.z + (base.x / bl) * side * m.range };
          u.dodgeT = 0.35;
        } else to = { x: u.x + d.x * Math.min(m.range, d.len), z: u.z + d.z * Math.min(m.range, d.len) };
        clampArena(to, u.r);
        const push = solidPush(this.obs, to.x, to.z, u.r); if (push) { to.x += push.x; to.z += push.z; }
        this._ev({ t: 'blink', side: u.side, move: m.id, x: u.x, z: u.z, tx: to.x, tz: to.z });
        u.x = to.x; u.z = to.z;
        if (m.power && live && dist(u, live) <= u.r + live.r + 0.12) { this._face(u, live.x, live.z); this._hit(u, live, m); }
        if (u.order.type !== 'chase') u.order = { type: 'hold', x: u.x, z: u.z };
        break;
      }
    }
  }

  _heal(u, share) {
    const before = u.hp; u.hp = Math.min(u.maxHp, u.hp + u.maxHp * share);
    this._ev({ t: 'heal', side: u.side, amount: Math.round(u.hp - before), x: u.x, z: u.z });
  }

  // ------------------------------------------------------------------ hits
  _hit(att, def, m, scale = 1, { ranged = false, fromZone = false } = {}) {
    if (def.fainted) return 0;
    const shot = ranged || m.kind === 'bolt' || m.kind === 'beam';
    const slip = (m.kind === 'strike' || m.kind === 'bolt' || m.kind === 'dash') && this.r() < clamp((def.st.agility - att.st.agility) * 0.2, 0, 0.2);
    const miss = def.dodgeT > 0 || slip
      || (!fromZone && att.has('blind') && this.r() < 0.35)
      || (shot && m.kind === 'bolt' && zoneAt(this.obs, 'bush', def.x, def.z) && this.r() < 0.35)
      || (shot && def.talent === 'nightborn' && this.b_night() && this.r() < 0.15);
    if (miss) { this._ev({ t: 'miss', side: def.side, x: def.x, z: def.z }); return 0; }
    const aff = mult(m.aff, def.sp.aff);
    let dmg = (m.power || 0) * scale * 0.45 * Math.pow(att.pow / Math.max(1, def.grd), 0.6) * aff;
    if (m.aff === att.sp.aff) dmg *= 1.15;
    dmg *= 1 + clamp((att.ind.level - def.ind.level) * 0.01, -0.2, 0.2);
    dmg *= 0.85 + this.r() * 0.3;
    const crit = !fromZone && this.r() < (att.talent === 'sharpeyes' ? 0.18 : 0.08);
    if (crit) dmg *= 1.5;
    if (m.aff === 'echo' && def.has('daze')) dmg *= 1.15;
    if (m.aff === 'volt' && def.has('soak')) dmg *= 1.3;
    for (const zn of this.zones) if (zn.side !== def.side && zn.move.vuln && Math.hypot(def.x - zn.x, def.z - zn.z) < zn.radius + def.r) { dmg *= zn.move.vuln; break; }
    if (m.basic && def.talent === 'thickhide') dmg *= 0.85;
    if (def.talent === 'waxseal' && !def.waxUsed && dmg > 0) { dmg *= 0.5; def.waxUsed = true; }
    if (def.guard) {
      if (def.guard.reflect && !fromZone) { const back = dmg * def.guard.reflect; att.hp -= back; att.dmgTaken += back; this._ev({ t: 'hit', side: att.side, dmg: Math.round(back), mult: 1, x: att.x, z: att.z, reflect: true }); }
      dmg *= 1 - def.guard.block;
    }
    dmg = Math.max(m.power ? 1 : 0, Math.round(dmg));
    const before = def.hp;
    def.hp -= dmg;
    if (def.hp <= 0 && def.talent === 'sturdy' && !def.sturdyUsed && before > 1) { def.hp = 1; def.sturdyUsed = true; this._ev({ t: 'sturdy', side: def.side, x: def.x, z: def.z }); }
    att.dmgDealt += dmg; def.dmgTaken += dmg;
    def.hitT = 0.25; def.stillT = 0;
    this._ev({ t: 'hit', side: def.side, dmg, mult: aff, crit, move: m.id, x: def.x, z: def.z, zone: fromZone });
    // statuses
    if (m.status) {
      const [name, chance, dur] = m.status;
      const fm = clamp(0.6 + 0.8 * att.foc / Math.max(1, att.foc + def.foc), 0.6, 1.4);
      if (this.r() < chance * fm) {
        let t = dur * fm * (att.talent === 'amplify' ? 1.3 : 1) * (def.talent === 'slippery' ? 0.65 : 1);
        if (name === 'knock' || name === 'fold') t = dur;
        def.status[name] = Math.max(def.status[name] || 0, t);
        this._ev({ t: 'status', side: def.side, status: name, dur: t, x: def.x, z: def.z });
      }
    }
    // shoves and pulls
    const k = m.knock || (m.status?.[0] === 'knock' ? 0.2 : 0), p = m.pull || 0;
    if ((k || p) && def.talent !== 'grounded') {
      const dx = def.x - att.x, dz = def.z - att.z, d = Math.hypot(dx, dz) || 1;
      const amt = k ? k : -Math.min(p, Math.max(0, d - att.r - def.r - 0.02));
      def.push.x += dx / d * amt * 6; def.push.z += dz / d * amt * 6;
    }
    // a hard hit stops a move that is winding up (not a basic)
    if (def.act && !def.act.move.basic && dmg >= def.maxHp * 0.14) { this._ev({ t: 'interrupt', side: def.side, move: def.act.move.id, x: def.x, z: def.z }); def.act = null; def.state = 'hit'; }
    return dmg;
  }
  b_night() { return this.night; }

  // ------------------------------------------------------------------ per unit
  _unit(u, dt) {
    const foe = this.foe(u.side), live = foe && !foe.fainted ? foe : null;
    if (u.fainted) { u.faintT += dt; return; }
    u.arriveT = Math.max(0, u.arriveT - dt);
    u.hitT = Math.max(0, u.hitT - dt);
    u.dodgeT = Math.max(0, u.dodgeT - dt);
    for (const k in u.status) {
      if (u.status[k] > 0) {
        u.status[k] = Math.max(0, u.status[k] - dt);
        if (u.status[k] === 0) this._ev({ t: 'statusEnd', side: u.side, status: k });
      }
    }
    if (u.has('burn')) { const d = u.maxHp * 0.018 * dt; u.hp -= d; u.dmgTaken += d; u._burnAcc = (u._burnAcc || 0) + d; if (u._burnAcc >= 1) { this._ev({ t: 'hit', side: u.side, dmg: Math.round(u._burnAcc), mult: 1, x: u.x, z: u.z, dot: 'burn' }); u._burnAcc = 0; } }
    if (u.buffs.length) u.buffs = u.buffs.filter(b => (b.t -= dt) > 0);
    if (u.guard && (u.guard.t -= dt) <= 0) u.guard = null;
    const rate = u.cdRate();
    for (const id in u.cds) if (u.cds[id] > 0) u.cds[id] = Math.max(0, u.cds[id] - dt * rate);
    if (u.held) { u.state = 'struggle'; return; }

    // knockback / pull
    if (u.push.x || u.push.z) {
      this._moveBy(u, u.push.x * dt, u.push.z * dt);
      const f = Math.exp(-6 * dt); u.push.x *= f; u.push.z *= f;
      if (Math.abs(u.push.x) + Math.abs(u.push.z) < 0.01) u.push.x = u.push.z = 0;
    }
    // a charge in progress
    if (u.dash) {
      const step = Math.min(u.dash.left, u.dash.speed * dt);
      const moved = this._moveBy(u, u.dash.dx * step, u.dash.dz * step);
      u.dash.left -= step;
      if (!u.dash.hit && live && dist(u, live) <= u.r + live.r + 0.03) { u.dash.hit = true; this._hit(u, live, u.dash.move); u.dash.left = 0; }
      if (u.dash.left <= 1e-4 || moved < step * 0.3) { u.dash = null; u.state = 'idle'; if (u.order.type !== 'chase') u.order = { type: 'hold', x: u.x, z: u.z }; }
      return;
    }
    // winding up a move
    if (u.act) {
      if (!u.canAct) { u.act = null; }
      else if ((u.act.t -= dt) <= 0) this._fire(u);
      u.moving = false;
      return;
    }
    if (u.state === 'cast' || u.state === 'windup') u.state = 'idle';
    if (!u.canAct) { u.moving = false; u.state = u.has('jolt') ? 'hit' : 'idle'; return; }

    // a called move waiting to get in range (or for the last one to finish)
    if (u.pending) {
      u.pending.t -= dt;
      const m = u.moves[u.pending.slot];
      if (u.pending.t <= 0 || !m) u.pending = null;
      else if (!live || m.kind !== 'strike' || dist(u, live) <= m.range + u.r + live.r + 0.01) {
        const p = u.pending; u.pending = null;
        const s = this.sides[u.side];
        if ((u.cds[m.id] || 0) <= 0 && s.spirit >= m.cost) this._start(u, m, p.slot, p.aim); else this._ev({ t: 'nope', side: u.side, move: m.id });
        return;
      }
    }
    // the basic move fires on its own whenever the rival is in reach
    if (live && !u.pending && (u.cds[u.basic.id] || 0) <= 0 && dist(u, live) <= u.basic.range + u.r + live.r + 0.005) {
      this._start(u, u.basic, u.moves.indexOf(u.basic), null);
      return;
    }
    // walking
    let goal = null;
    if (u.pending && live) goal = live;
    else if (u.order.type === 'go') goal = u.order;
    else if (u.order.type === 'chase' && live) goal = live;
    let moving = false;
    if (goal) {
      const stop = goal === live ? u.basic.range * 0.8 + u.r + live.r : 0.01;
      const dx = goal.x - u.x, dz = goal.z - u.z, d = Math.hypot(dx, dz);
      if (d > stop) {
        let ang = Math.atan2(dz, dx);
        if (u.has('daze')) ang += Math.sin(this.time * 4.3 + u.side * 2) * 1.1;
        const v = Math.min(d - stop, u.speed() * dt);
        if (v > 1e-5) { const mv = this._moveBy(u, Math.cos(ang) * v, Math.sin(ang) * v, true); moving = mv > v * 0.2; this._face(u, u.x + Math.cos(ang), u.z + Math.sin(ang)); }
      } else if (u.order.type === 'go') u.order = { type: 'hold', x: u.order.x, z: u.order.z };
    }
    if (!moving && live) this._face(u, live.x, live.z);
    u.moving = moving;
    u.state = moving ? 'walk' : 'idle';
    u.stillT = moving ? 0 : u.stillT + dt;
    if (u.talent === 'regen' && u.stillT > 0.8 && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.01 * dt);
  }

  // Move with collisions (rocks, logs, the arena edge). Slides round round obstacles. Returns the distance moved.
  _moveBy(u, dx, dz, slide = false) {
    const x0 = u.x, z0 = u.z;
    u.x += dx; u.z += dz;
    for (let i = 0; i < 3; i++) { const p = solidPush(this.obs, u.x, u.z, u.r); if (!p) break; u.x += p.x; u.z += p.z; }
    clampArena(u, u.r);
    return Math.hypot(u.x - x0, u.z - z0);
  }
  _separate() {
    const a = this.sides[0].unit, b = this.sides[1].unit;
    if (!a || !b || a.fainted || b.fainted) return;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = a.r + b.r;
    if (d < m && d > 1e-6) { const k = (m - d) / d / 2; this._moveBy(a, -dx * k, -dz * k); this._moveBy(b, dx * k, dz * k); }
  }

  // ------------------------------------------------------------------ shots and patches
  _shots(dt) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      if (s.curve) { const a = s.curve * dt * 2, c = Math.cos(a), n = Math.sin(a); const vx = s.vx * c - s.vz * n; s.vz = s.vx * n + s.vz * c; s.vx = vx; s.curve *= Math.exp(-2.5 * dt); }
      const nx = s.x + s.vx * dt, nz = s.z + s.vz * dt, stepLen = Math.hypot(nx - s.x, nz - s.z);
      if (s.move.grow) s.rad = Math.min(0.07, s.rad + dt * 0.05);
      let gone = false;
      if (!s.pierce && segRock(this.obs, s.x, s.z, nx, nz, s.rad * 0.5) != null) { gone = true; this._ev({ t: 'shotEnd', id: s.id, x: nx, z: nz, blocked: true }); }
      s.x = nx; s.z = nz; s.left -= stepLen;
      const foe = this.foe(s.side);
      if (!gone && foe && !foe.fainted && Math.hypot(foe.x - s.x, foe.z - s.z) <= foe.r + s.rad) {
        this._hit(s.owner, foe, s.move, 1, { ranged: true }); gone = true; this._ev({ t: 'shotEnd', id: s.id, x: s.x, z: s.z, hit: true });
      }
      if (!gone && (s.left <= 0 || Math.abs(s.x) > ARENA.hx + 0.05 || Math.abs(s.z) > ARENA.hz + 0.05)) { gone = true; this._ev({ t: 'shotEnd', id: s.id, x: s.x, z: s.z }); }
      if (gone) this.shots.splice(i, 1);
    }
  }
  _zones(dt) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const zn = this.zones[i];
      zn.t -= dt; zn.tickT -= dt;
      if (zn.tickT <= 0) {
        zn.tickT = 0.5;
        const foe = this.foe(zn.side);
        if (foe && !foe.fainted && Math.hypot(foe.x - zn.x, foe.z - zn.z) < zn.radius + foe.r * 0.5) this._hit(zn.owner, foe, zn.move, 0.5, { fromZone: true });
      }
      if (zn.t <= 0) { this.zones.splice(i, 1); this._ev({ t: 'zoneEnd', x: zn.x, z: zn.z }); }
    }
  }

  // ------------------------------------------------------------------ knockouts and the end
  _faints(dt) {
    for (const s of this.sides) {
      const u = s.unit;
      if (!u) continue;
      if (!u.fainted && u.hp <= 0) {
        u.hp = 0; u.fainted = true; u.state = 'faint'; u.act = null; u.dash = null; u.pending = null;
        s.hp[u.idx] = 0;
        this.sides[1 - s.i].kos++;
        this._ev({ t: 'faint', side: s.i, idx: u.idx, x: u.x, z: u.z, species: u.ind.species });
        // shots and patches of the fallen stay (they were already thrown)
      }
      if (u.fainted && u.faintT > 1.2) {
        s.unit = null; s.waitT = 0;
        if (this.alive(s.i) === 0) return this._end(1 - s.i, 'knockout');
        this._ev({ t: 'needSend', side: s.i });
      }
    }
  }
  _timeUp() {
    const share = i => { const s = this.sides[i]; const hp = s.hp.map((h, j) => s.unit && s.unit.idx === j ? Math.max(0, s.unit.hp) : h); const max = s.party.map(k => statsOf(k).maxHp); return hp.reduce((a, b) => a + b, 0) / max.reduce((a, b) => a + b, 0); };
    const a = share(0), b = share(1);
    this._end(a === b ? -1 : a > b ? 0 : 1, 'time');
  }
  _end(winner, reason) {
    if (this.state === 'over') return;
    for (const s of this.sides) if (s.unit) s.hp[s.unit.idx] = Math.max(0, s.unit.hp);
    this.state = 'over'; this.winner = winner; this.endReason = reason;
    this._ev({ t: 'over', winner, reason });
  }

  // ------------------------------------------------------------------ capture (wild battles)
  // The coach throws a bond charm at the wild kinling. The battle holds still while the tether tug runs (js/sim/capture.js).
  beginCapture() {
    const w = this.unit(1);
    if (!this.wild || this.state !== 'fight' || !w || w.fainted) return null;
    this.state = 'capture'; w.held = true; w.act = null; w.dash = null;
    const me = this.unit(0); if (me) { me.act = null; me.pending = null; }
    this.shots.length = 0;
    this._ev({ t: 'captureStart', x: w.x, z: w.z });
    return w;
  }
  endCapture(success, flee = false) {
    const w = this.unit(1);
    if (this.state !== 'capture') return;
    if (w) w.held = false;
    if (success) { this.caught = w.ind; this.sides[1].hp[w.idx] = w.hp; this.state = 'fight'; this._end(0, 'caught'); return; }
    this.state = 'fight';
    if (flee) { this._ev({ t: 'flee', x: w.x, z: w.z }); this._end(-1, 'fled'); return; }
    this._ev({ t: 'breakFree', x: w.x, z: w.z });
  }

  // Everything the view or a test wants to know after the battle.
  results() {
    return {
      winner: this.winner, reason: this.endReason, time: this.time, caught: this.caught,
      hp: this.sides.map(s => s.hp.slice()), kos: this.sides.map(s => s.kos),
    };
  }
}

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
  let t = L2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / L2 : 0;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

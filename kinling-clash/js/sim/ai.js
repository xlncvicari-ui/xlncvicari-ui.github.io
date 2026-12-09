// A bot coach. It only sends commands, the same ones a person's hands send, so it can never cheat.
// Levels: rookie (slow to react, wastes spirit), trainer, champion (reads the rival's windups, guards big moves,
// swaps out of bad matchups, kites behind rocks with a ranged kinling), wild (a wild kinling: no swaps, plain habits).
import { mult } from '../data/affinities.js';
import { MOVES } from '../data/moves.js';
import { BY_SPECIES } from '../data/roster.js';
import { rng } from './rng.js';
import { ARENA } from './arena.js';

const SKILL = {
  rookie:   { think: 1.1, aim: 0.25, guard: 0.15, swap: 0.0, kite: 0.0, save: 0.0 },
  trainer:  { think: 0.6, aim: 0.1,  guard: 0.45, swap: 0.25, kite: 0.4, save: 0.3 },
  champion: { think: 0.3, aim: 0.03, guard: 0.85, swap: 0.6, kite: 0.8, save: 0.6 },
  wild:     { think: 0.9, aim: 0.2,  guard: 0.2,  swap: 0,    kite: 0.2, save: 0 },
};

export class Coach {
  constructor(battle, side, level = 'trainer', seed = 7) {
    this.b = battle; this.side = side; this.level = level;
    this.k = SKILL[level] || SKILL.trainer;
    this.r = rng(seed);
    this.t = this.r() * this.k.think;
  }
  update(dt) {
    const b = this.b;
    if (b.state !== 'fight') return;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = this.k.think * (0.7 + this.r() * 0.6);
    const s = b.sides[this.side], u = s.unit, foe = b.foe(this.side);
    // send the next one after a knockout (wild ones never have a second)
    if (!u) {
      if (s.sendT < 0 && b.alive(this.side) > 0) b.command(this.side, { type: 'send', idx: this._bestIdx(foe) });
      return;
    }
    if (u.fainted || !foe || foe.fainted || u.held) return;
    // swap out of a matchup that is crushing us
    if (this.k.swap && s.swapT <= 0 && b.alive(this.side) > 1 && u.hp > u.maxHp * 0.25) {
      const bad = mult(foe.sp.aff, u.sp.aff) >= 1.5 && mult(u.sp.aff, foe.sp.aff) <= 1;
      const best = this._bestIdx(foe);
      if (bad && best !== u.idx && this.r() < this.k.swap) { b.command(this.side, { type: 'swap', idx: best }); return; }
    }
    // guard a big move that is winding up at us
    const foeAct = foe.act?.move;
    if (foeAct && !foeAct.basic && (foeAct.power || 0) >= 24 && this.r() < this.k.guard) {
      const g = u.moves.findIndex(m => (m.kind === 'guard' || m.dodge) && (u.cds[m.id] || 0) <= 0 && s.spirit >= m.cost);
      if (g >= 0) { b.command(this.side, { type: 'use', slot: g }); return; }
    }
    // heal when low
    if (u.hp < u.maxHp * 0.42) {
      const h = u.moves.findIndex(m => m.heal && (u.cds[m.id] || 0) <= 0 && s.spirit >= m.cost);
      if (h >= 0) { b.command(this.side, { type: 'use', slot: h }); return; }
    }
    // pick the best attack we can afford; sometimes save up for the big one
    let best = -1, bestV = 0;
    const d = Math.hypot(foe.x - u.x, foe.z - u.z);
    u.moves.forEach((m, i) => {
      if (m.basic || (u.cds[m.id] || 0) > 0 || s.spirit < m.cost) return;
      if (m.kind === 'guard' || m.heal || m.dodge) return;
      let v = (m.power || 8) * mult(m.aff, foe.sp.aff) * (m.aff === u.sp.aff ? 1.15 : 1) * (m.count || 1);
      if (m.buff) v = u.hp > u.maxHp * 0.6 ? 20 : 6;
      if ((m.kind === 'burst' && d > m.radius + foe.r) || (m.kind === 'cone' && d > m.range + foe.r)) v *= 0.15;
      if (m.status && foe.has(m.status[0])) v *= 0.75;
      if (v > bestV) { bestV = v; best = i; }
    });
    const biggest = Math.max(...u.moves.map(m => m.cost));
    const saving = this.r() < this.k.save && s.spirit < biggest && u.moves[best]?.cost < biggest;
    if (best >= 0 && !saving) {
      const aim = { x: foe.x + (this.r() - 0.5) * this.k.aim, z: foe.z + (this.r() - 0.5) * this.k.aim };
      b.command(this.side, { type: 'use', slot: best, x: aim.x, z: aim.z });
      return;
    }
    // positioning: a ranged kinling facing a brawler keeps its distance, near cover
    const ranged = u.moves.filter(m => m.kind === 'bolt' || m.kind === 'beam').length >= 2;
    const foeMelee = !foe.moves.some(m => m.kind === 'bolt' || m.kind === 'beam');
    if (ranged && foeMelee && this.r() < this.k.kite && d < 0.35) {
      const away = { x: u.x - (foe.x - u.x) / (d || 1) * 0.3, z: u.z - (foe.z - u.z) / (d || 1) * 0.3 };
      away.x = Math.max(-ARENA.hx + 0.1, Math.min(ARENA.hx - 0.1, away.x)); away.z = Math.max(-ARENA.hz + 0.1, Math.min(ARENA.hz - 0.1, away.z));
      b.command(this.side, { type: 'go', x: away.x, z: away.z });
      return;
    }
    if (u.order.type !== 'chase' && this.r() < 0.5) b.command(this.side, { type: 'chase' });
  }
  // The party member that does best against this rival.
  _bestIdx(foe) {
    const s = this.b.sides[this.side];
    let best = -1, bv = -1;
    s.party.forEach((k, i) => {
      if (!(s.hp[i] > 0)) return;
      const aff = BY_SPECIES[k.species].aff;
      const v = (foe ? mult(aff, foe.sp.aff) / mult(foe.sp.aff, aff) : 1) * (0.5 + s.hp[i] / 200) + k.level * 0.02;
      if (v > bv) { bv = v; best = i; }
    });
    return best;
  }
}
void MOVES;

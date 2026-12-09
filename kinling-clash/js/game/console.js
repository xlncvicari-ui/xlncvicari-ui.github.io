// The coach's console: a slanted strip on your edge of the table, like a board game's player board.
// Left: your kinling. Middle: its three called moves (A, B, X on the controllers; 1, 2, 3 on a keyboard) with cost and
// recharge. Right: your spirit and your party (point at a card and pull the trigger to swap, or throw its charm).
// The rival's board stands on the far edge so you can read it across the table.
import { THREE, rrect, FONT, clamp } from '../core/util.js';
import { Panel, MENU } from '../core/ui.js';
import { AFFINITIES, RARITY, mult } from '../data/affinities.js';
import { BY_SPECIES } from '../data/roster.js';
import { MOVES, moveLine } from '../data/moves.js';
import { TABLE } from '../sim/arena.js';
import { SPIRIT } from '../sim/battle.js';
import { displayName, statsOf } from '../sim/kinling.js';

export const KEYS = [['A', '1'], ['B', '2'], ['X', '3']];

export class CoachConsole {
  constructor(game, battle, parent, { onSwap, onCharm } = {}) {
    this.game = game; this.b = battle; this.onSwap = onSwap; this.onCharm = onCharm;
    this.key = ''; this.t = 0;
    this.panel = new Panel(game.ui, 1.1, 0.24, (x, pn) => this.draw(x, pn), { px: 1000 });
    this.panel.mesh.position.set(0, 0.07, TABLE.d / 2 - 0.04);
    this.panel.mesh.rotation.x = -1.0;
    parent.add(this.panel.mesh); game.ui.add(this.panel);
    this.rival = new Panel(game.ui, 0.8, 0.17, (x, pn) => this.drawRival(x, pn), { px: 900 });
    this.rival.mesh.position.set(0, 0.2, -TABLE.d / 2 + 0.03);
    this.rival.mesh.rotation.x = -0.15;
    parent.add(this.rival.mesh); game.ui.add(this.rival);
  }
  update(dt) {
    this.t += dt;
    const b = this.b, s = b.sides[0], u = s.unit, f = b.sides[1].unit;
    const k = [Math.floor(s.spirit * 4), u ? Math.round(u.hp) + u.ind.uid + u.order.type : '-', u ? u.moves.map(m => Math.ceil((u.cds[m.id] || 0) * 4)).join() : '', s.hp.map(Math.round).join(), s.swapT > 0, b.state,
      f ? Math.round(f.hp) + f.ind.uid : '-', b.sides[1].hp.map(Math.round).join(), Math.floor(b.sides[1].spirit), this.panel.hover].join('|');
    if (k !== this.key) { this.key = k; this.panel.redraw(); this.rival.redraw(); }
  }
  draw(x, pn) {
    const W = pn.cw, H = pn.ch, b = this.b, s = b.sides[0], u = s.unit;
    x.fillStyle = 'rgba(22,26,40,0.94)'; rrect(x, 0, 0, W, H, 28); x.fill();
    x.lineWidth = 5; x.strokeStyle = '#3d4865'; rrect(x, 3, 3, W - 6, H - 6, 26); x.stroke();
    // ---- your kinling
    if (u) {
      const sp = BY_SPECIES[u.ind.species], aff = AFFINITIES[sp.aff];
      x.textAlign = 'left'; x.textBaseline = 'middle';
      x.fillStyle = aff.glow; x.font = `700 34px ${FONT}`; x.fillText(displayName(u.ind), 24, 40);
      x.fillStyle = MENU.muted; x.font = `500 22px ${FONT}`; x.fillText(`Lv ${u.ind.level} · ${aff.name} · ${RARITY[sp.rarity].name}`, 24, 76);
      const fr = clamp(u.hp / u.maxHp, 0, 1);
      x.fillStyle = '#343048'; rrect(x, 24, 98, 200, 18, 9); x.fill();
      x.fillStyle = fr > 0.5 ? '#6fd17a' : fr > 0.25 ? '#f2c14a' : '#ff6a5a'; rrect(x, 24, 98, Math.max(10, 200 * fr), 18, 9); x.fill();
      x.fillStyle = MENU.text; x.font = `500 20px ${FONT}`; x.fillText(`${Math.ceil(u.hp)} / ${u.maxHp}`, 24, 134);
      x.fillStyle = MENU.muted; x.font = `500 18px ${FONT}`; x.fillText(`auto: ${u.basic.name}`, 24, 162);
      const order = u.order.type === 'chase' ? 'chasing' : 'holding its spot';
      x.fillText(order, 24, 188);
    } else {
      x.fillStyle = MENU.amber; x.font = `700 28px ${FONT}`; x.textAlign = 'left'; x.fillText(b.alive(0) ? 'Throw a charm!' : '', 24, 60);
    }
    // ---- moves
    const foe = b.sides[1].unit;
    for (let i = 0; i < 3; i++) {
      const m = u?.moves[i + 1], bx = 250 + i * 190, by = 14, bw = 176, bh = H - 28;
      if (!m) continue;
      const aff = AFFINITIES[m.aff], cd = u.cds[m.id] || 0, afford = s.spirit >= m.cost, ready = cd <= 0 && afford && u.canAct;
      const hover = pn.button('m' + i, bx, by, bw, bh, () => this.game.useMove?.(i + 1), !!u);
      x.save();
      x.fillStyle = hover ? '#313b55' : '#252d42'; rrect(x, bx, by, bw, bh, 20); x.fill();
      x.lineWidth = ready ? 6 : 3; x.strokeStyle = ready ? aff.color : '#3d4865'; x.stroke();
      if (cd > 0) { const f = clamp(cd / m.cd, 0, 1); x.fillStyle = 'rgba(0,0,0,0.45)'; rrect(x, bx, by + bh * (1 - f), bw, bh * f, 20); x.fill(); }
      x.textAlign = 'center';
      x.fillStyle = aff.color; x.beginPath(); x.arc(bx + 30, by + 32, 20, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#1b1626'; x.font = `700 24px ${FONT}`; x.fillText(KEYS[i][0], bx + 30, by + 33);
      x.fillStyle = MENU.muted; x.font = `500 16px ${FONT}`; x.fillText(`key ${KEYS[i][1]}`, bx + 30, by + 66);
      x.fillStyle = ready ? MENU.text : MENU.muted; x.font = `700 ${m.name.length > 11 ? 22 : 26}px ${FONT}`; x.fillText(m.name, bx + bw / 2 + 18, by + 34);
      x.font = `500 17px ${FONT}`; x.fillStyle = MENU.muted; x.fillText(moveLine(m), bx + bw / 2, by + 100);
      if (foe) { const mm = mult(m.aff, foe.sp.aff); if (mm !== 1 && (m.power || 0) > 0) { x.font = `700 18px ${FONT}`; x.fillStyle = mm > 1 ? '#ffe066' : '#8a93a8'; x.fillText(mm >= 2 ? 'x2 vs rival' : mm > 1 ? 'strong vs rival' : 'weak vs rival', bx + bw / 2, by + 128); } }
      // cost pips
      for (let c = 0; c < m.cost; c++) { x.fillStyle = c < s.spirit ? '#7ad8ff' : '#3a4258'; x.beginPath(); x.arc(bx + bw / 2 - (m.cost - 1) * 9 + c * 18, by + bh - 22, 6, 0, Math.PI * 2); x.fill(); }
      x.restore();
    }
    // ---- spirit
    const sx = 830;
    x.textAlign = 'left'; x.fillStyle = '#7ad8ff'; x.font = `700 20px ${FONT}`; x.fillText('SPIRIT', sx, 30);
    for (let i = 0; i < SPIRIT.max; i++) { const fill = clamp(s.spirit - i, 0, 1); x.fillStyle = '#2a3248'; x.fillRect(sx + i * 15, 44, 12, 22); x.fillStyle = '#7ad8ff'; x.fillRect(sx + i * 15, 44 + 22 * (1 - fill), 12, 22 * fill); }
    // ---- party
    s.party.forEach((k, i) => {
      const bx = sx, by = 78 + i * 46, bw = 150, bh = 40, hp = s.hp[i], cur = u && u.idx === i, max = statsOf(k).maxHp;
      const alive = (cur ? u.hp : hp) > 0;
      const hover = pn.button('p' + i, bx, by, bw, bh, () => this.onSwap?.(i), alive && !cur && (s.swapT <= 0 || !u) && b.state === 'fight');
      x.fillStyle = cur ? '#33405e' : hover ? '#313b55' : '#252d42'; rrect(x, bx, by, bw, bh, 12); x.fill();
      x.strokeStyle = cur ? '#7ad8ff' : '#3d4865'; x.lineWidth = 3; x.stroke();
      x.fillStyle = alive ? AFFINITIES[BY_SPECIES[k.species].aff].glow : '#6a6478'; x.font = `700 17px ${FONT}`; x.fillText(displayName(k).slice(0, 11), bx + 10, by + 15);
      const fr = clamp((cur ? u.hp : hp) / max, 0, 1); x.fillStyle = '#343048'; x.fillRect(bx + 10, by + 27, 130, 6); x.fillStyle = fr > 0.25 ? '#6fd17a' : '#ff6a5a'; x.fillRect(bx + 10, by + 27, 130 * fr, 6);
    });
    if (s.swapT > 0 && u) { x.fillStyle = MENU.muted; x.font = `500 15px ${FONT}`; x.fillText(`swap in ${s.swapT.toFixed(1)} s`, sx, 222); }
  }
  drawRival(x, pn) {
    const W = pn.cw, H = pn.ch, b = this.b, s = b.sides[1], u = s.unit;
    x.fillStyle = 'rgba(30,22,30,0.92)'; rrect(x, 0, 0, W, H, 26); x.fill();
    x.lineWidth = 5; x.strokeStyle = '#6a3d4a'; rrect(x, 3, 3, W - 6, H - 6, 24); x.stroke();
    x.textBaseline = 'middle'; x.textAlign = 'left';
    x.fillStyle = '#ff9a8a'; x.font = `700 26px ${FONT}`; x.fillText(s.name, 24, 32);
    if (u) {
      const sp = BY_SPECIES[u.ind.species], aff = AFFINITIES[sp.aff];
      x.fillStyle = aff.glow; x.font = `700 36px ${FONT}`; x.fillText(`${displayName(u.ind)}  Lv ${u.ind.level}`, 24, 76);
      x.fillStyle = RARITY[sp.rarity].color; x.font = `500 22px ${FONT}`; x.fillText(`${RARITY[sp.rarity].name} · ${aff.name}`, 24, 112);
      const fr = clamp(u.hp / u.maxHp, 0, 1); x.fillStyle = '#3a2e38'; rrect(x, 24, 128, 420, 18, 9); x.fill();
      x.fillStyle = fr > 0.5 ? '#6fd17a' : fr > 0.25 ? '#f2c14a' : '#ff6a5a'; rrect(x, 24, 128, Math.max(10, 420 * fr), 18, 9); x.fill();
    }
    x.textAlign = 'right'; x.fillStyle = '#c8b8c8'; x.font = `500 20px ${FONT}`;
    x.fillText(b.wild ? 'WILD' : `party ${s.hp.filter(h => h > 0).length} / ${s.party.length}`, W - 24, 32);
    if (!b.wild) { x.fillText(`spirit ${Math.floor(s.spirit)}`, W - 24, 70); }
  }
  dispose() { for (const p of [this.panel, this.rival]) this.game.ui.remove(p); }
}
void MOVES;

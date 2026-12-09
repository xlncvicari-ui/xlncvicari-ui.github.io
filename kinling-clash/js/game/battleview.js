// Draws a battle on the table. Reads the battle's state every frame and turns its events into motion, light and sound.
// The battle steps at 30 Hz; the headset draws at 72, so positions are smoothed between steps.
// Table space: x along the table, z across (+z is your side), y up from the table surface.
import { THREE, V3, makeCanvas, FONT, rrect, clamp } from '../core/util.js';
import { AFFINITIES, multWord, RARITY } from '../data/affinities.js';
import { MOVES } from '../data/moves.js';
import { BY_SPECIES } from '../data/roster.js';
import { displayName } from '../sim/kinling.js';
import { kinView } from '../view/kinview.js';

const SIDE_COLOR = ['#5ad0ff', '#ff7a6a'];
const STATUS_ICON = { burn: ['🔥', '#ff7a33'], soak: ['💧', '#3aa0e8'], root: ['🌿', '#5cbf4a'], knock: ['💨', '#9fd6d0'], crack: ['🪨', '#a48a68'], jolt: ['⚡', '#f2d43a'],
  chill: ['❄', '#a8ddf7'], blind: ['🌑', '#6b4fa8'], dazzle: ['✨', '#ffe9a8'], daze: ['〰', '#e06aa8'], fold: ['✦', '#7af0ff'] };
const STATUS_WORD = { burn: 'Burned', soak: 'Soaked', root: 'Rooted', knock: 'Shoved', crack: 'Cracked', jolt: 'Jolted', chill: 'Chilled', blind: 'Blinded', dazzle: 'Dazzled', daze: 'Dazed', fold: 'Folded' };

export class BattleView {
  constructor(game, battle, parent) {
    this.game = game; this.b = battle; this.root = new THREE.Group(); parent.add(this.root);
    this.colors = [game.save?.coach?.look?.color || SIDE_COLOR[0], SIDE_COLOR[1]];   // your team color from the wrist menu's Look tab
    this.fx = game.fx;
    this.units = [null, null];      // { u, view, bar, ring, pos, shown }
    this.shots = new Map();
    this.zones = [];
    this.orderFlag = this._flag();
    this.root.add(this.orderFlag);
    this.ghost = this._ghost(); this.root.add(this.ghost);
    this.shotGeo = new THREE.SphereGeometry(1, 12, 8);
  }
  _flag() {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.06, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    pole.position.y = 0.03; g.add(pole);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.018), new THREE.MeshBasicMaterial({ color: this.colors[0], side: THREE.DoubleSide }));
    fl.position.set(0.015, 0.05, 0); g.add(fl);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.018, 0.024, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.colors[0], transparent: true, opacity: 0.8 }));
    ring.position.y = 0.002; g.add(ring);
    g.visible = false; return g;
  }
  // Where your aim lands (a soft ring), shown while you point at the table.
  _ghost() {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.028, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false }));
    m.position.y = 0.003; m.visible = false; return m;
  }
  _barCanvas() { const c = makeCanvas(256, 72); return { c, x: c.getContext('2d'), tex: new THREE.CanvasTexture(c) }; }
  _makeUnit(u) {
    const view = kinView(u.ind);
    view.group.position.set(u.x, 0, u.z);
    this.root.add(view.group);
    const bar = this._barCanvas(); bar.tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: bar.tex, transparent: true, depthTest: false, fog: false }));
    sprite.renderOrder = 40; sprite.scale.set(0.12, 0.034, 1);
    this.root.add(sprite);
    const ring = new THREE.Mesh(new THREE.RingGeometry(u.r * 1.05, u.r * 1.3, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.colors[u.side], transparent: true, opacity: 0.75, depthWrite: false }));
    ring.position.set(u.x, 0.002, u.z);
    this.root.add(ring);
    const e = { u, view, bar, sprite, ring, pos: new V3(u.x, 0, u.z), key: '', pop: 0, gone: 0 };
    view.group.scale.setScalar(0.01);
    return e;
  }
  _drawBar(e) {
    const u = e.u, st = Object.keys(u.status).filter(k => u.status[k] > 0);
    const key = Math.round(u.hp) + '|' + st.join(',') + '|' + (u.guard ? 'g' : '');
    if (key === e.key) return; e.key = key;
    const { x, c } = e.bar, W = c.width, H = c.height, sp = BY_SPECIES[u.ind.species];
    x.clearRect(0, 0, W, H);
    x.fillStyle = 'rgba(20,18,30,0.75)'; rrect(x, 2, 2, W - 4, H - 4, 14); x.fill();
    x.font = `700 22px ${FONT}`; x.textBaseline = 'middle'; x.textAlign = 'left';
    x.fillStyle = AFFINITIES[sp.aff].glow; x.fillText(`${displayName(u.ind)}`, 12, 20);
    x.textAlign = 'right'; x.fillStyle = '#f1e8d6'; x.fillText(`Lv ${u.ind.level}`, W - 12, 20);
    const f = clamp(u.hp / u.maxHp, 0, 1);
    x.fillStyle = '#3a3346'; rrect(x, 12, 38, W - 24, 14, 7); x.fill();
    x.fillStyle = f > 0.5 ? '#6fd17a' : f > 0.25 ? '#f2c14a' : '#ff6a5a'; rrect(x, 12, 38, Math.max(8, (W - 24) * f), 14, 7); x.fill();
    if (u.guard) { x.strokeStyle = '#bfe8ff'; x.lineWidth = 3; rrect(x, 10, 36, W - 20, 18, 9); x.stroke(); }
    x.font = `20px ${FONT}`; x.textAlign = 'left';
    st.slice(0, 5).forEach((s, i) => { x.fillStyle = STATUS_ICON[s]?.[1] || '#fff'; x.fillText(STATUS_ICON[s]?.[0] || '•', 14 + i * 26, 62); });
    e.bar.tex.needsUpdate = true;
  }

  update(dt) {
    const b = this.b;
    // events from the engine
    for (const ev of b.drain()) this._event(ev);
    // units: create, smooth, animate
    for (let s = 0; s < 2; s++) {
      const u = b.sides[s].unit;
      let e = this.units[s];
      if (e && e.u !== u) { this._dropUnit(e); e = this.units[s] = null; }
      if (u && !e) e = this.units[s] = this._makeUnit(u);
      if (!e) continue;
      e.pop = Math.min(1, e.pop + dt * 3.5);
      const pop = e.pop < 1 ? 1 + Math.sin(e.pop * Math.PI) * 0.25 : 1;
      e.view.group.scale.setScalar(Math.max(0.01, e.pop * pop) * (u.fainted ? Math.max(0.05, 1 - u.faintT * 0.7) : 1));
      e.pos.lerp(new V3(u.x, 0, u.z), 1 - Math.exp(-dt * 18));
      e.view.group.position.copy(e.pos);
      const yaw = Math.atan2(u.fx, u.fz);
      let dy = yaw - e.view.group.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      e.view.group.rotation.y += dy * (1 - Math.exp(-dt * 14));
      const want = u.fainted ? 'faint' : u.held ? 'struggle' : u.hitT > 0.1 ? 'hit' : u.state === 'windup' ? (u.act?.move.basic ? 'attack' : 'cast') : u.moving || u.dash ? 'walk' : 'idle';
      if (want !== e.state && !(e.lock > 0)) { e.state = want; e.view.setState(want); }
      e.lock = Math.max(0, (e.lock || 0) - dt);
      e.view.update(dt);
      e.ring.position.set(e.pos.x, 0.002, e.pos.z);
      e.ring.visible = !u.fainted;
      e.sprite.position.set(e.pos.x, (e.view.height || 0.1) * e.view.group.scale.y + 0.05, e.pos.z);
      e.sprite.visible = !u.fainted;
      this._drawBar(e);
    }
    // shots
    const live = new Set();
    for (const s of b.shots) {
      live.add(s.id);
      let m = this.shots.get(s.id);
      if (!m) {
        const col = AFFINITIES[s.move.aff].glow;
        m = new THREE.Mesh(this.shotGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
        const core = new THREE.Mesh(this.shotGeo, new THREE.MeshBasicMaterial({ color: 0xffffff })); core.scale.setScalar(0.5); m.add(core);
        this.root.add(m); this.shots.set(s.id, m); m.userData.trail = 0; m.userData.col = col;
      }
      const y = s.move.arc ? 0.03 + Math.sin(Math.PI * clamp(1 - s.left / (s.move.range || 1), 0, 1)) * 0.12 : 0.04;
      m.position.set(s.x, y, s.z); m.scale.setScalar(s.rad);
      if ((m.userData.trail += dt) > 0.03) { m.userData.trail = 0; this.fx.sparks(m.position, m.userData.col, 1, { speed: 0.03, up: 0.02, life: 0.3, size: s.rad * 0.8, grav: 0 }); }
    }
    for (const [id, m] of this.shots) if (!live.has(id)) { this.root.remove(m); m.material.dispose(); m.children[0]?.material.dispose(); this.shots.delete(id); }
    // patches
    for (const z of this.zones) {
      z.t += dt;
      z.m.material.opacity = 0.32 + Math.sin(z.t * 5) * 0.08;
      z.m.rotation.y += dt * 0.6;
      if (z.t >= z.dur) { this.root.remove(z.m); z.m.material.dispose(); z.m.geometry.dispose(); z.dead = true; }
    }
    this.zones = this.zones.filter(z => !z.dead);
    // your order flag
    const mine = b.sides[0].unit;
    this.orderFlag.visible = !!(mine && !mine.fainted && (mine.order.type === 'go' || mine.order.type === 'hold'));
    if (this.orderFlag.visible) this.orderFlag.position.set(mine.order.x, 0, mine.order.z);
  }
  _dropUnit(e) {
    this.root.remove(e.view.group, e.sprite, e.ring);
    e.view.dispose?.(); e.sprite.material.dispose(); e.bar.tex.dispose(); e.ring.geometry.dispose(); e.ring.material.dispose();
  }
  showAim(p) { this.ghost.visible = !!p; if (p) this.ghost.position.set(p.x, 0.003, p.z); }

  _event(ev) {
    const g = this.game, fx = this.fx, A = (id) => AFFINITIES[MOVES[id]?.aff || 'plain'];
    const at = (x, z, y = 0.06) => new V3(x, y, z);
    const e = this.units[ev.side];
    switch (ev.t) {
      case 'send': fx.ring(at(ev.x, ev.z), '#ffffff', 0.12, { life: 0.5 }); fx.sparks(at(ev.x, ev.z, 0.02), AFFINITIES[BY_SPECIES[ev.species].aff].glow, 16, { speed: 0.35, up: 0.5 }); g.sfx('send', at(ev.x, ev.z)); break;
      case 'recall': fx.sparks(at(ev.x, ev.z, 0.04), '#ffffff', 12, { speed: 0.2, up: 0.6 }); g.sfx('recall'); break;
      case 'windup': if (!MOVES[ev.move].basic) { fx.ring(at(ev.x, ev.z), A(ev.move).glow, 0.09, { life: ev.dur + 0.1, from: 1.4 }); g.sfx('charge', at(ev.x, ev.z)); if (e) { e.view.setState('cast'); e.state = 'cast'; e.lock = ev.dur; } } break;
      case 'cast': {
        const m = MOVES[ev.move], col = A(ev.move).glow, p = at(ev.x, ev.z, 0.04);
        if (e) { e.view.setState(m.kind === 'strike' || m.kind === 'dash' ? 'attack' : 'cast'); e.state = 'x'; e.lock = 0.25; }
        if (!m.basic) { this.game.say(ev.side, m.name, p, col); }
        if (m.kind === 'cone') fx.cone(at(ev.x, ev.z, 0), { x: ev.dx, z: ev.dz }, m.range, m.arc, col);
        if (m.kind === 'burst') { fx.ring(at(ev.x, ev.z), col, m.radius, { life: 0.5 }); fx.disc(at(ev.x, ev.z), col, m.radius); }
        if (m.kind === 'guard') fx.ring(at(ev.x, ev.z), '#bfe8ff', 0.1, { life: m.dur, from: 0.9, opacity: 0.7 });
        if (m.kind === 'buff') fx.sparks(p, col, 14, { speed: 0.1, up: 0.5, grav: 0 });
        g.sfx(m.basic ? 'swipe' : 'cast-' + m.aff, p, m.basic ? 0.4 : 0.8);
        break;
      }
      case 'beam': fx.beam(at(ev.x, ev.z, 0.045), at(ev.ex, ev.ez, 0.045), A(ev.move).glow, ev.width); break;
      case 'zone': {
        const m = MOVES[ev.move], col = A(ev.move).color;
        const mesh = new THREE.Mesh(new THREE.CircleGeometry(ev.radius, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
        mesh.position.set(ev.x, 0.004, ev.z); this.root.add(mesh);
        this.zones.push({ m: mesh, t: 0, dur: ev.dur }); fx.ring(at(ev.x, ev.z), A(ev.move).glow, ev.radius, { life: 0.5 }); void m;
        break;
      }
      case 'blink': fx.sparks(at(ev.x, ev.z, 0.04), A(ev.move).glow, 10, { speed: 0.2 }); fx.sparks(at(ev.tx, ev.tz, 0.04), A(ev.move).glow, 10, { speed: 0.2 }); g.sfx('blink', at(ev.tx, ev.tz)); break;
      case 'hit': {
        const p = at(ev.x, ev.z, 0.09), big = ev.crit || ev.mult >= 1.5;
        if (e) { e.view.flash?.(ev.mult >= 1.5 ? '#ffffff' : '#ffd0d0'); }
        if (ev.dot) { fx.text(String(ev.dmg), p, { color: '#ffb070', size: 0.022, life: 0.7 }); break; }
        fx.text((ev.crit ? '!' : '') + ev.dmg, p, { color: ev.side === 0 ? '#ff9a8a' : '#ffffff', size: big ? 0.045 : 0.032 });
        const w = multWord(ev.mult); if (w) fx.text(w, at(ev.x, ev.z, 0.15), { color: ev.mult > 1 ? '#ffe066' : '#a8b0c0', size: 0.026, life: 1.2 });
        if (ev.crit) fx.text('Critical', at(ev.x, ev.z, 0.18), { color: '#ffcf4a', size: 0.022 });
        fx.sparks(p, ev.move ? A(ev.move).glow : '#ffffff', big ? 16 : 7, { speed: big ? 0.5 : 0.3 });
        g.sfx(big ? 'hitBig' : 'hit', p, Math.min(1, 0.3 + ev.dmg / 30));
        g.haptic(ev.side === 0 ? 'hurt' : 'hit', big);
        break;
      }
      case 'miss': fx.text('miss', at(ev.x, ev.z, 0.1), { color: '#c8c8d8', size: 0.022 }); g.sfx('whiff', at(ev.x, ev.z)); break;
      case 'whiff': g.sfx('whiff', at(ev.x, ev.z)); break;
      case 'status': fx.text(STATUS_WORD[ev.status] || ev.status, at(ev.x, ev.z, 0.13), { color: STATUS_ICON[ev.status]?.[1] || '#fff', size: 0.022 }); break;
      case 'heal': fx.text('+' + ev.amount, at(ev.x, ev.z, 0.1), { color: '#8af09a', size: 0.03 }); fx.sparks(at(ev.x, ev.z, 0.05), '#b6f08a', 12, { speed: 0.1, up: 0.4, grav: 0 }); g.sfx('heal'); break;
      case 'interrupt': fx.text('Stopped!', at(ev.x, ev.z, 0.14), { color: '#ffe066', size: 0.024 }); break;
      case 'sturdy': fx.text('Hangs on!', at(ev.x, ev.z, 0.14), { color: '#ffe066', size: 0.026 }); break;
      case 'shotEnd': if (ev.blocked) { fx.sparks(at(ev.x, ev.z, 0.04), '#e0d8c8', 6, { speed: 0.2 }); g.sfx('thud', at(ev.x, ev.z), 0.4); } break;
      case 'faint': fx.sparks(at(ev.x, ev.z, 0.05), '#ffffff', 20, { speed: 0.25, up: 0.5 }); g.sfx('faint', at(ev.x, ev.z)); if (e) { e.view.setState('faint'); e.state = 'faint'; } this.game.onFaint?.(ev); break;
      case 'nope': if (ev.side === 0) g.sfx('nope'); break;
      case 'needSend': this.game.onNeedSend?.(ev.side); break;
      case 'captureStart': case 'breakFree': case 'flee': case 'over': this.game.onBattleEvent?.(ev); break;
    }
  }
  dispose() {
    for (const e of this.units) if (e) this._dropUnit(e);
    for (const m of this.shots.values()) { m.material.dispose(); }
    for (const z of this.zones) { z.m.material.dispose(); z.m.geometry.dispose(); }
    this.root.parent?.remove(this.root);
    this.shotGeo.dispose();
  }
}
export { SIDE_COLOR, STATUS_ICON };
void RARITY;

// Every menu in the fair, as panels you point at:
//  - the WELCOME BOARD in the plaza: who's playing, each player's throw line / aim helper / hand / height, play 9 or 18
//    booths, free play, the prize shop, which fair, music volume
//  - the PRIZE SHOP: prizes by category with prices, a try-on caricature of you that changes as you browse, buy and wear
//  - the SCORECARD beside each booth during a round, the PASS-THE-HEADSET screen, the RESULTS podium
//  - the POCKET MENU (B or Y): resume, skip this booth, end the round, back to the plaza, music
import { THREE, V3, Q, rrect, FONT, HEADLESS } from '../core/util.js';
import { Panel, btn, drawCard, drawName, wrap, css } from '../core/ui.js';
import { CATS, CATALOG, BY_ID, figurine, petGeometry } from './cosmetics.js';
import { THEMES, THEME_IDS } from './themes.js';
import { COMFORT, ROUND } from './data.js';
import { Kit } from '../core/kit.js';

const LINE_NAMES = { junior: 'Junior', regular: 'Regular', pro: 'Pro' };
const HELP_NAMES = { off: 'Off', gentle: 'Gentle', helper: 'Helper' };

export class Menus {
  constructor(game) {
    this.game = game; this.ui = game.ui;
    this.edit = null;               // the player whose settings the board shows
    this.shopCat = 'hat'; this.shopPage = 0; this.shopSel = null; this.shopWho = 0;
  }
  get P() { return this.game.profiles; }

  build() {
    if (HEADLESS) return;
    const g = this.game;
    this.board = this.ui.add(new Panel(this.ui, 2.5, 2.16, (x, pn) => this._drawBoard(x, pn), { px: 500 }));
    this.board.mesh.position.set(0, 1.6, 3.4);
    g.scene.add(this.board.mesh);
    this._boardFrame(new V3(0, 0, 3.4), 0);
    // the prize shop stall, left of the plaza, facing the spawn
    const shopAt = new V3(-5.2, 0, 4.6), shopYaw = 0.95;
    this.shopRoot = new THREE.Group(); this.shopRoot.position.copy(shopAt); this.shopRoot.rotation.y = shopYaw; g.scene.add(this.shopRoot);
    this._shopStall();
    this.shop = this.ui.add(new Panel(this.ui, 2.2, 1.45, (x, pn) => this._drawShop(x, pn), { px: 450 }));
    this.shop.mesh.position.set(0.25, 1.55, -0.55); this.shopRoot.add(this.shop.mesh);
    this.fig = new THREE.Mesh(new THREE.BufferGeometry(), g.material(0, 'vertex'));
    this.fig.scale.setScalar(2.2); this.fig.position.set(-1.55, 0.59, -0.3); this.fig.rotation.y = 0.5; this.shopRoot.add(this.fig);
    this._figLook();
    // results podium, right of the plaza
    const podAt = new V3(5.2, 0, 4.6), podYaw = -0.95;
    this.podRoot = new THREE.Group(); this.podRoot.position.copy(podAt); this.podRoot.rotation.y = podYaw; g.scene.add(this.podRoot);
    this._podium();
    this.results = this.ui.add(new Panel(this.ui, 2.0, 1.2, (x, pn) => this._drawResults(x, pn), { px: 500 }));
    this.results.mesh.position.set(0, 2.25, -1.0); this.podRoot.add(this.results.mesh);
    this.podFigs = [];
    // floating panels
    this.card = this.ui.add(new Panel(this.ui, 1.25, 0.72, (x, pn) => this._drawScorecard(x, pn), { px: 640 }));
    this.card.show(false); g.scene.add(this.card.mesh);
    this.pass = this.ui.add(new Panel(this.ui, 1.2, 0.7, (x, pn) => this._drawPass(x, pn), { overlay: true, px: 500 }));
    this.pass.show(false); g.rig.camera.add(this.pass.mesh); this.pass.mesh.position.set(0, 0, -1.1);
    this.pocket = this.ui.add(new Panel(this.ui, 1.0, 1.2, (x, pn) => this._drawPocket(x, pn), { overlay: true }));
    this.pocket.show(false); g.scene.add(this.pocket.mesh);
    // free-play "PLAY" tags on every booth
    this.tags = g.fair.booths.map(b => {
      const t = this.ui.add(new Panel(this.ui, 0.62, 0.24, (x, pn) => {
        const playing = b.state === 'play' || b.state === 'wrap';
        btn(x, pn, 'play', playing ? 'Playing' : `Play ${b.info.name.length > 14 ? '' : b.info.name}`.trim(), 4, 4, pn.cw - 8, pn.ch - 8, () => g.freePlay(b), { enabled: !playing && !g.round?.state?.startsWith?.('play'), color: '#2f9e6e', size: 0.36 });
      }));
      t.mesh.position.set(-(b.shell?.w || 3) / 2 - 0.45, 1.35, 0.15); t.mesh.rotation.y = 0.5; b.root.add(t.mesh);
      b.tag = t;
      return t;
    });
  }

  _boardFrame(at, yaw) {
    const k = new Kit(this.game, new THREE.Group(), null), p = this.game.theme.pal;
    k.box(2.75, 2.42, 0.1, [0, 1.6, -0.07], p.trim);
    for (const s of [-1, 1]) k.cyl(0.07, 0.09, 2.9, [s * 1.4, 1.45, -0.05], p.post, { seg: 8 });
    k.box(2.9, 0.16, 0.16, [0, 2.84, -0.05], p.wood); k.sphere(0.12, [0, 3.02, -0.05], p.gold, { glow: true, seg: 8 });
    k.root.position.copy(at); k.root.rotation.y = yaw; this.game.scene.add(k.root); k.commit();
  }
  _shopStall() {
    const k = new Kit(this.game, this.shopRoot, null), p = this.game.theme.pal;
    k.box(3.6, 0.1, 2.2, [0, 0.05, -1.4], p.floor);
    k.box(3.6, 2.6, 0.08, [0, 1.3, -2.5], p.wall);
    for (const s of [-1, 1]) { k.cyl(0.06, 0.07, 3.0, [s * 1.8, 1.5, -0.3], p.post, { seg: 8 }); k.box(0.08, 2.6, 2.2, [s * 1.8, 1.3, -1.4], p.wall); }
    for (let i = 0; i < 8; i++) k.box(3.9 / 8, 0.04, 1.4, [-1.95 + 3.9 / 8 * (i + 0.5), 3.0, -0.75], i % 2 ? p.cloth1 : p.cloth2, { rot: [0.25, 0, 0] });
    k.box(2.6, 0.45, 0.06, [0, 3.45, -0.35], p.trim);
    for (let r = 0; r < 3; r++) k.box(3.3, 0.04, 0.3, [0, 0.9 + r * 0.55, -2.32], p.wood);
    // the try-on pedestal
    k.cyl(0.32, 0.36, 0.55, [-1.55, 0.275, -0.3], p.trim, { seg: 20, collide: true }); k.cyl(0.34, 0.34, 0.04, [-1.55, 0.57, -0.3], p.gold, { seg: 20 });
    const prizes = ['pet-teddy', 'pet-bunny', 'pet-duck', 'pet-goldfish', 'pet-owl', 'pet-cat'];
    k.commit();
    // prize pets on the shelves
    prizes.forEach((id, i) => {
      const geo = petGeometry(id); if (!geo) return;
      const m = new THREE.Mesh(geo, this.game.material(0, 'vertex')); m.scale.setScalar(2.4);
      m.position.set(-1.3 + (i % 3) * 1.3, 0.93 + Math.floor(i / 3) * 0.55, -2.3); this.shopRoot.add(m);
    });
    // the ticket sign
    this.shopSign = new Panel(this.ui, 2.4, 0.4, (x, pn) => { x.fillStyle = '#fff7e6'; rrect(x, 4, 4, pn.cw - 8, pn.ch - 8, 30); x.fill(); x.fillStyle = css(p.trim); x.font = `700 ${pn.ch * 0.55}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('PRIZE SHOP', pn.cw / 2, pn.ch / 2 + 4); });
    this.shopSign.mesh.position.set(0, 3.45, -0.31); this.shopRoot.add(this.shopSign.mesh);
  }
  _podium() {
    const k = new Kit(this.game, this.podRoot, null), p = this.game.theme.pal;
    [[0, 0.6, p.gold], [-0.75, 0.4, p.white], [0.75, 0.25, p.accent]].forEach(([x, h, c]) => k.box(0.7, h, 0.7, [x, h / 2, -0.4], c, { collide: true }));
    k.box(2.4, 2.0, 0.08, [0, 2.0, -1.06], p.trim);
    k.commit();
  }

  // ------------------------------------------------------------------ the welcome board
  _drawBoard(x, pn) {
    const g = this.game, W = pn.cw, H = pn.ch, pal = g.theme.pal, P = this.P;
    x.fillStyle = '#fffaf0'; rrect(x, 0, 0, W, H, 40); x.fill();
    x.lineWidth = 10; x.strokeStyle = css(pal.trim); x.stroke();
    x.fillStyle = css(pal.dark); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `700 92px ${FONT}`; x.fillText('Lantern Fair', W / 2, 74);
    x.font = `500 34px ${FONT}`; x.fillStyle = '#7a6a5a'; x.fillText(g.theme.name + ' · ' + g.theme.tag, W / 2, 132);
    // who's playing
    x.textAlign = 'left'; x.font = `700 34px ${FONT}`; x.fillStyle = css(pal.dark); x.fillText("Who's playing?", 50, 196);
    const active = new Set(P.data.active);
    P.all.slice(0, 8).forEach((p, i) => {
      const bx = 50 + (i % 4) * 232, by = 222 + Math.floor(i / 4) * 92, on = active.has(p.id);
      pn.button('pl' + p.id, bx, by, 220, 80, () => {
        const ids = [...active];
        if (on && ids.length > 1) ids.splice(ids.indexOf(p.id), 1); else if (!on && ids.length < ROUND.MAX_PLAYERS) ids.push(p.id);
        P.setActive(ids); this.edit = p.id; pn.redraw();
      });
      x.save(); x.globalAlpha = on ? 1 : 0.5; drawCard(x, p, bx, by, 220, 80, `${p.tickets} tickets · ${p.stats.aces} aces★`); x.restore();
      if (on) { x.fillStyle = '#2f9e6e'; x.beginPath(); x.arc(bx + 205, by + 14, 13, 0, 7); x.fill(); x.fillStyle = '#fff'; x.font = `700 20px ${FONT}`; x.textAlign = 'center'; x.fillText('✓', bx + 205, by + 15); x.textAlign = 'left'; }
    });
    btn(x, pn, 'newp', '+ New player', 50, 412, 220, 64, () => { const p = P.add(); const ids = [...P.data.active]; if (ids.length < ROUND.MAX_PLAYERS) ids.push(p.id); P.setActive(ids); this.edit = p.id; pn.redraw(); }, { size: 0.36, color: '#2f9e6e' });
    x.font = `500 24px ${FONT}`; x.fillStyle = '#8a7a6a'; x.fillText('Names and looks: type them on the page outside VR', 290, 432);
    const hl = g.lanterns?.count?.(); if (hl?.total) { x.fillStyle = '#b5651d'; x.fillText(`Hidden lanterns found in this fair: ${hl.found} of ${hl.total}  (one hides near every booth)`, 290, 462); }
    // settings of one player
    const ed = P.byId(this.edit) || P.active[0];
    this.edit = ed.id;
    x.font = `700 32px ${FONT}`; x.fillStyle = css(pal.dark); x.fillText('Settings for', 50, 520); drawName(x, ed, 260, 520, 34, 'left');
    const row = (label, y, opts, cur, set) => {
      x.font = `500 28px ${FONT}`; x.fillStyle = '#5a4a3a'; x.textAlign = 'left'; x.fillText(label, 50, y + 30);
      opts.forEach(([v, name], i) => btn(x, pn, label + v, name, 250 + i * 160, y, 150, 58, () => { set(v); P.save(); g.applySettings?.(); pn.redraw(); }, { on: cur === v, size: 0.4 }));
    };
    row('Throw line', 548, Object.entries(LINE_NAMES), ed.settings.line, v => ed.settings.line = v);
    row('Aim helper', 616, Object.entries(HELP_NAMES), ed.settings.assist, v => ed.settings.assist = v);
    row('Throwing hand', 684, [['left', 'Left'], ['right', 'Right']], ed.settings.hand, v => ed.settings.hand = v);
    row('Height boost', 752, COMFORT.HEIGHT_BOOST.map((h, i) => [i, h ? `+${h * 100} cm` : 'None']), ed.settings.height, v => ed.settings.height = v);
    // play
    const rx = 780;
    btn(x, pn, 'r9', 'Play 9 booths', rx, 530, 380, 110, () => g.startRound(9), { color: '#e0662f', size: 0.36, sub: 'about 15 min per player' });
    btn(x, pn, 'r18', 'Play 18 booths', rx, 652, 380, 110, () => g.startRound(18), { color: '#e0662f', size: 0.36, sub: 'the full evening' });
    x.font = `700 30px ${FONT}`; x.fillStyle = css(pal.dark); x.textAlign = 'left'; x.fillText('Or wander:', 50, 850);
    btn(x, pn, 'free', 'Free play', 250, 812, 230, 70, () => g.freeRoam(), { color: '#2f9e6e', size: 0.4 });
    btn(x, pn, 'shop', 'Prize shop', 495, 812, 230, 70, () => g.goShop(), { color: '#9b59b6', size: 0.4 });
    // fairs
    x.font = `700 30px ${FONT}`; x.fillText('Fair:', 50, 930);
    THEME_IDS.forEach((id, i) => btn(x, pn, 'th' + id, THEMES[id].name, 250 + i * 185, 895, 178, 66, () => g.loadTheme(id), { on: g.theme.id === id, size: 0.26, color: '#3d6fb5' }));
    btn(x, pn, 'night', g.theme.isNight ? 'Night ☾' : 'Day ☀', 815, 895, 150, 66, () => g.setNight(!g.theme.isNight), { on: g.theme.isNight, size: 0.32, color: '#2a3a7a' });
    // together online
    const net = g.net;
    x.font = `700 30px ${FONT}`; x.fillStyle = css(pal.dark); x.textAlign = 'left'; x.fillText('Together:', 50, 1000 - 20);
    if (net.online) {
      x.font = `700 30px ${FONT}`; x.fillStyle = '#2f9e6e'; x.fillText(`Room ${net.room} · ${net.members.size + 1} here${net.isHost ? ' · you host' : ''}`, 250, 980);
      btn(x, pn, 'leave', 'Leave room', 880, 950, 260, 60, () => { net.leave(); pn.redraw(); }, { size: 0.36, color: '#a04040' });
    } else {
      btn(x, pn, 'mkroom', 'Make a room', 250, 950, 260, 60, () => net.connect(''), { size: 0.36, color: '#2f9e6e', enabled: net.status !== 'connecting' });
      btn(x, pn, 'jnroom', 'Join a room', 525, 950, 260, 60, () => this.keypad(), { size: 0.36, color: '#2f9e6e', enabled: net.status !== 'connecting' });
      x.font = `500 24px ${FONT}`; x.fillStyle = net.err ? '#b03a2e' : '#8a7a6a';
      x.fillText(net.status === 'connecting' ? 'Connecting…' : net.err || 'Each person on their own headset', 800, 980);
    }
    // music
    x.fillStyle = css(pal.dark); x.fillText('Music', 790, 850);
    btn(x, pn, 'm-', '–', 900, 812, 70, 70, () => g.setMusic(g.profiles.global.music - 0.1));
    btn(x, pn, 'm+', '+', 1070, 812, 70, 70, () => g.setMusic(g.profiles.global.music + 0.1));
    x.textAlign = 'center'; x.font = `700 32px ${FONT}`; x.fillText(Math.round(g.profiles.global.music * 100) + '%', 1020, 848);
    x.textAlign = 'left'; x.font = `500 22px ${FONT}`; x.fillStyle = '#8a7a6a';
    x.fillText('Move: push a stick forward, aim, let go · Turn: flick a stick sideways · Menu: B or Y', 50, 1052);
  }

  // ------------------------------------------------------------------ room code keypad
  keypad() {
    if (!this.pad) {
      this.pad = this.ui.add(new Panel(this.ui, 1.3, 0.95, (x, pn) => this._drawPad(x, pn), { px: 500 }));
      this.pad.mesh.position.set(0, 1.45, 3.9); this.game.scene.add(this.pad.mesh);
    }
    this.code = ''; this.pad.show(true); this.pad.redraw();
  }
  _drawPad(x, pn) {
    const W = pn.cw, H = pn.ch;
    x.fillStyle = '#fffaf0'; rrect(x, 0, 0, W, H, 30); x.fill(); x.lineWidth = 6; x.strokeStyle = '#2f9e6e'; x.stroke();
    x.fillStyle = '#2b3340'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 40px ${FONT}`;
    x.fillText('Room code: ' + (this.code + '____').slice(0, 4).split('').join(' '), W / 2, 50);
    const L = 'ABCDEFGHJKMNPQRSTUVWXYZ';
    [...L].forEach((ch, i) => btn(x, pn, 'k' + ch, ch, 30 + (i % 8) * 74, 100 + Math.floor(i / 8) * 80, 66, 70, () => { if (this.code.length < 4) this.code += ch; pn.redraw(); }, { size: 0.5 }));
    btn(x, pn, 'kdel', '⌫', 30 + 7 * 74, 260, 66, 70, () => { this.code = this.code.slice(0, -1); pn.redraw(); }, { size: 0.5 });
    btn(x, pn, 'kno', 'Cancel', 30, 360, 280, 70, () => this.pad.show(false), { size: 0.4 });
    btn(x, pn, 'kgo', 'Join', 330, 360, 280, 70, () => { this.pad.show(false); this.game.net.connect(this.code); }, { size: 0.45, color: '#2f9e6e', enabled: this.code.length === 4 });
  }

  // ------------------------------------------------------------------ the prize shop
  shopPlayer() { const a = this.P.active; return a[this.shopWho % a.length]; }
  _figLook() {
    if (HEADLESS || !this.fig) return;
    const p = this.shopPlayer(), look = { ...p.look };
    const sel = BY_ID[this.shopSel];
    if (sel && ['hat', 'shirt', 'pet'].includes(sel.cat)) look[sel.cat] = sel.id;
    this.fig.geometry.dispose(); this.fig.geometry = figurine(look, p.skin);
  }
  _drawShop(x, pn) {
    const W = pn.cw, H = pn.ch, p = this.shopPlayer(), P = this.P, pal = this.game.theme.pal;
    x.fillStyle = '#fffaf0'; rrect(x, 0, 0, W, H, 34); x.fill(); x.lineWidth = 8; x.strokeStyle = css(pal.trim); x.stroke();
    // whose tickets
    drawCard(x, p, 30, 24, 300, 96, `${p.tickets} tickets`);
    if (P.active.length > 1) btn(x, pn, 'who', 'Next player', 344, 40, 200, 64, () => { this.shopWho++; this.shopSel = null; this._figLook(); pn.redraw(); }, { size: 0.32 });
    x.font = `500 24px ${FONT}`; x.fillStyle = '#8a7a6a'; x.textAlign = 'left';
    x.fillText('Tickets come from playing. Every prize shows its price.', 570, 62);
    x.fillText(`This fair's specials are marked ★`, 570, 96);
    // categories
    CATS.forEach((c, i) => btn(x, pn, 'cat' + c.id, c.name, 30 + i * 105, 140, 98, 56, () => { this.shopCat = c.id; this.shopPage = 0; this.shopSel = null; this._figLook(); pn.redraw(); }, { on: this.shopCat === c.id, size: 0.24, color: '#9b59b6' }));
    // items: everything in the category except other fairs' specials
    const th = this.game.theme.id;
    const items = CATALOG.filter(c => c.cat === this.shopCat && (!c.theme || c.theme === th || P.owns(p, c.id)));
    const per = 8, pages = Math.max(1, Math.ceil(items.length / per));
    this.shopPage = Math.min(this.shopPage, pages - 1);
    items.slice(this.shopPage * per, this.shopPage * per + per).forEach((it, i) => {
      const bx = 30 + (i % 4) * 210, by = 214 + Math.floor(i / 4) * 150;
      const owned = P.owns(p, it.id), wearing = p.look[it.cat] === it.id, sel = this.shopSel === it.id;
      const hover = pn.button('it' + it.id, bx, by, 200, 140, () => { this.shopSel = it.id; this._figLook(); this.game.audio?.play('pick'); pn.redraw(); });
      x.fillStyle = sel ? '#ffe9b8' : hover ? '#fff4d6' : '#ffffff'; rrect(x, bx, by, 200, 140, 20); x.fill();
      x.lineWidth = sel ? 6 : 3; x.strokeStyle = wearing ? '#2f9e6e' : '#d9c9a8'; x.stroke();
      this._icon(x, it, bx + 100, by + 48);
      x.textAlign = 'center'; x.fillStyle = '#2b3340'; x.font = `700 21px ${FONT}`; x.fillText((it.theme ? '★ ' : '') + it.name, bx + 100, by + 100);
      x.font = `500 20px ${FONT}`; x.fillStyle = wearing ? '#2f9e6e' : owned ? '#3d6fb5' : p.tickets >= it.price ? '#b5651d' : '#a0a0a0';
      x.fillText(wearing ? 'Wearing' : owned ? 'Owned' : `${it.price} tickets`, bx + 100, by + 124);
    });
    if (pages > 1) { btn(x, pn, 'pg-', '‹', 860, 214, 60, 140, () => { this.shopPage = (this.shopPage + pages - 1) % pages; pn.redraw(); }); btn(x, pn, 'pg+', '›', 860, 364, 60, 140, () => { this.shopPage = (this.shopPage + 1) % pages; pn.redraw(); }); }
    // buy / wear
    const sel = BY_ID[this.shopSel];
    x.textAlign = 'left';
    if (sel) {
      const owned = P.owns(p, sel.id), wearing = p.look[sel.cat] === sel.id;
      x.font = `700 30px ${FONT}`; x.fillStyle = '#2b3340'; x.fillText(sel.name, 30, 548);
      if (!owned) btn(x, pn, 'buy', `Buy for ${sel.price}`, 440, 512, 290, 70, () => { if (P.buy(p, sel.id)) { this.game.audio?.play('buy'); this.game.fx?.celebrate?.(this.fig.getWorldPosition(new V3()).add(new V3(0, 1.2, 0)), p, false); this.game.applyLook?.(); } pn.redraw(); }, { enabled: p.tickets >= sel.price, color: '#e0662f', size: 0.36 });
      else btn(x, pn, 'wear', wearing ? 'Wearing it' : 'Wear it', 440, 512, 290, 70, () => { P.wear(p, sel.id); this.game.applyLook?.(); pn.redraw(); }, { enabled: !wearing, color: '#2f9e6e', size: 0.36 });
      if (!owned && p.tickets < sel.price) { x.font = `500 22px ${FONT}`; x.fillStyle = '#8a7a6a'; x.fillText(`${sel.price - p.tickets} more tickets`, 750, 552); }
    }
  }
  _icon(x, it, cx, cy) {
    x.save(); x.translate(cx, cy);
    if (it.cat === 'namestyle') { const fake = { name: 'Abc', look: { namestyle: it.id } }; drawName(x, fake, 0, 0, 40); }
    else if (it.cat === 'card') { const fake = { name: 'Abc', look: { card: it.id, namestyle: 'ns-plain' } }; drawCard(x, fake, -70, -30, 140, 60); }
    else if (it.cat === 'shirt') { (it.colors || ['#ccc']).forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(-24 + i * 16, 0, 22, 0, 7); x.fill(); }); }
    else {
      const glyph = { hat: '🎩', pet: '🧸', cursor: '✦', trail: '✧', effect: '🎉' }[it.cat] || '•';
      const special = { 'hat-none': '—', 'pet-none': '—', 'trail-none': '—', 'pet-duck': '🐤', 'pet-bunny': '🐰', 'pet-cat': '🐱', 'pet-owl': '🦉', 'pet-goldfish': '🐠', 'pet-dragon': '🐉', 'pet-crab': '🦀', 'pet-bat': '🦇', 'pet-sheep': '🐑', 'hat-paper': '👑', 'hat-party': '🥳', 'hat-witch': '🧙', 'hat-halo': '😇', 'hat-captain': '⚓', 'hat-ears': '🐰', 'hat-flower': '🌸', 'hat-boater': '👒', 'hat-beanie': '🧢', 'cur-star': '★', 'cur-heart': '♥', 'cur-paw': '🐾', 'cur-flower': '✿', 'cur-moon': '☾', 'cur-note': '♪', 'cur-lantern': '🏮', 'cur-shell': '🐚', 'cur-bat': '🦇', 'cur-cloud': '☁', 'cur-dot': '●', 'fx-fireworks': '🎆', 'fx-bubbles': '🫧', 'fx-petals': '🌸', 'fx-stars': '🌠', 'fx-hearts': '💕', 'fx-butterflies': '🦋', 'fx-lanterns': '🏮', 'trail-sparkle': '✨', 'trail-bubbles': '🫧', 'trail-petals': '🌸', 'trail-stars': '⭐', 'trail-rainbow': '🌈', 'trail-embers': '🔥' }[it.id];
      x.font = `48px ${FONT}, "Segoe UI Emoji", "Noto Color Emoji"`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#5a4a3a'; x.fillText(special || glyph, 0, 0);
    }
    x.restore();
  }

  // ------------------------------------------------------------------ round panels
  turnBanner(round, b, p) {
    const at = b.kit.toWorld([0, 2.0, -1.0]);
    this.game.fx?.popup?.(`${p.name}: ${b.info.name}`, at, p, { color: '#ffffff', size: 0.34, life: 2.6, rise: 0.15, quiet: true });
    this.game.fx?.say?.(b.info.how, at.clone().add(new V3(0, -0.3, 0)));
    if (b.info.ace) this.game.fx?.popup?.('ACE: ' + b.info.ace, at.clone().add(new V3(0, -0.55, 0)), p, { color: '#ffd54f', size: 0.2, life: 3.2, rise: 0.05, quiet: true });
    if ((p.stats?.turns || 0) < 3 && !p.remote) this.game.fx?.say?.(b.items[0]?.tool ? 'Reach for it and squeeze the grip to hold it' : 'Reach and squeeze to pick up, swing and let go to throw. Or point at a ball and squeeze.', b.kit.toWorld([0.5 * (b.side || 1), 1.35, b.line - 0.4]));
    this.scorecard(round);
  }
  scorecard(round) {
    if (HEADLESS || !this.card) return;
    this.cardRound = round;
    const b = round.booth;
    if (!b) return;
    this.card.mesh.position.copy(b.kit.toWorld([-1.75, 1.45, -0.1]));
    this.card.mesh.quaternion.copy(b.kit.quatWorld([0, 0.55, 0]));
    this.card.show(true); this.card.redraw();
  }
  _drawScorecard(x, pn) {
    const r = this.cardRound; if (!r) return;
    const W = pn.cw, H = pn.ch;
    x.fillStyle = 'rgba(255,250,240,0.96)'; rrect(x, 0, 0, W, H, 26); x.fill(); x.lineWidth = 5; x.strokeStyle = '#c9b48a'; x.stroke();
    x.fillStyle = '#2b3340'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = `700 30px ${FONT}`;
    x.fillText(`Booth ${Math.min(r.i + 1, r.size)} of ${r.size}`, 24, 34);
    x.textAlign = 'right'; x.font = `500 24px ${FONT}`; x.fillText('points · aces', W - 24, 34);
    const n = r.size, colW = Math.min(44, (W - 330) / n);
    r.players.forEach((p, j) => {
      const y = 86 + j * Math.min(62, (H - 100) / r.players.length);
      x.textAlign = 'left'; drawName(x, p, 24, y, 26, 'left');
      r.scores[p.id].forEach((s, i) => {
        x.textAlign = 'center'; x.font = `${s.ace ? 700 : 500} ${Math.min(22, colW * 0.7)}px ${FONT}`; x.fillStyle = s.ace ? '#e0a800' : '#5a4a3a';
        x.fillText(s.ace ? '★' : String(s.points), 210 + i * colW, y);
      });
      x.textAlign = 'right'; x.font = `700 28px ${FONT}`; x.fillStyle = '#2b3340';
      x.fillText(`${r.total(p)} · ${r.aces(p)}★`, W - 24, y);
    });
  }
  passTo(p, go) {
    if (HEADLESS) return go();
    if (this.game.auto) return go();
    this.passWho = p; this.passGo = go;
    this.game.rig.fadeTo(0.88);
    this.pass.show(true); this.pass.redraw();
  }
  _drawPass(x, pn) {
    const p = this.passWho; if (!p) return;
    const W = pn.cw, H = pn.ch;
    x.fillStyle = '#fffaf0'; rrect(x, 0, 0, W, H, 30); x.fill();
    x.fillStyle = '#5a4a3a'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `500 34px ${FONT}`;
    x.fillText('Pass the headset to', W / 2, 60);
    drawCard(x, p, W / 2 - 220, 92, 440, 110, this.P.titleName(p));
    btn(x, pn, 'ready', "I'm ready!", W / 2 - 170, 220, 340, 54, () => { this.pass.show(false); this.game.rig.fadeTo(0); const go = this.passGo; this.passGo = null; go?.(); }, { color: '#2f9e6e', size: 0.5 });
  }

  // ------------------------------------------------------------------ results
  showResults(round) {
    if (HEADLESS) return;
    this.resRound = round; this.results.redraw();
    for (const m of this.podFigs) this.podRoot.remove(m);
    this.podFigs = round.results.slice(0, 3).map((s, i) => {
      const m = new THREE.Mesh(figurine(s.p.look, s.p.skin), this.game.material(0, 'vertex'));
      m.scale.setScalar(1.6); m.position.set([0, -0.75, 0.75][i], [0.6, 0.4, 0.25][i], -0.4);
      this.podRoot.add(m); return m;
    });
    const at = this.podRoot.localToWorld(new V3(0, 0, 1.6));
    this.game.rig.goTo(at, this.podRoot.rotation.y, () => this.game.fx?.celebrate?.(this.podRoot.localToWorld(new V3(0, 1.8, -0.4)), round.results[0].p, true));
  }
  _drawResults(x, pn) {
    const r = this.resRound, W = pn.cw, H = pn.ch;
    x.fillStyle = '#fffaf0'; rrect(x, 0, 0, W, H, 30); x.fill(); x.lineWidth = 8; x.strokeStyle = '#c9a14a'; x.stroke();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#2b3340';
    if (!r) { x.font = `700 56px ${FONT}`; x.fillText('Tonight\'s best', W / 2, 80); x.font = `500 30px ${FONT}`; x.fillStyle = '#7a6a5a'; wrap(x, 'Finish a round to see the podium here.', W / 2, 180, W - 120, 40); return; }
    x.font = `700 52px ${FONT}`; x.fillText(`${r.size} booths: ${r.players.length > 1 ? (r.results[0].p.name + ' wins!') : 'round complete!'}`, W / 2, 62);
    r.results.forEach((s, i) => {
      const rowH = Math.min(72, (H - 250) / r.results.length), y = 140 + i * rowH;
      drawCard(x, s.p, 40, y - 30, 340, 62, this.P.titleName(s.p));
      x.textAlign = 'left'; x.font = `700 34px ${FONT}`; x.fillStyle = '#2b3340';
      x.fillText(`${s.total} points`, 410, y);
      x.font = `500 28px ${FONT}`; x.fillStyle = '#b8860b'; x.fillText(`${s.aces} ace${s.aces === 1 ? '' : 's'} ★`, 620, y);
      x.fillStyle = '#b5651d'; x.fillText(`+${s.bonus} tickets`, 770, y);
      if (s.titles?.length) { x.fillStyle = '#2f9e6e'; x.font = `500 22px ${FONT}`; x.fillText('New title: ' + s.titles.map(t => t.name).join(', '), 410, y + 26); }
    });
    btn(x, pn, 'again', 'Play again', 60, H - 100, 300, 76, () => this.game.startRound(r.size), { color: '#e0662f', size: 0.4 });
    btn(x, pn, 'home', 'Back to the board', 380, H - 100, 340, 76, () => this.game.goHome(), { size: 0.36 });
    btn(x, pn, 'shop2', 'Prize shop', 740, H - 100, 220, 76, () => this.game.goShop(), { color: '#9b59b6', size: 0.36 });
  }

  // ------------------------------------------------------------------ pocket menu
  togglePocket() {
    if (HEADLESS) return;
    const show = !this.pocket.visible;
    if (show) {
      const r = this.game.rig, head = r.head(), fwd = r.forward();
      this.pocket.mesh.position.copy(head).addScaledVector(fwd, 0.85).add(new V3(0, -0.12, 0));
      this.pocket.mesh.lookAt(head);
      this.pocket.redraw();
    }
    this.pocket.show(show);
  }
  _drawPocket(x, pn) {
    const g = this.game, W = pn.cw, H = pn.ch, inRound = g.round && g.round.state === 'playing';
    x.fillStyle = 'rgba(255,250,240,0.97)'; rrect(x, 0, 0, W, H, 30); x.fill();
    x.fillStyle = '#2b3340'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 44px ${FONT}`; x.fillText('Lantern Fair', W / 2, 50);
    const b = (id, label, y, fn, o = {}) => btn(x, pn, id, label, 50, y, W - 100, 62, () => { fn(); if (id !== 'm-' && id !== 'm+') this.pocket.show(false); }, { size: 0.42, ...o });
    b('resume', 'Resume', 90, () => { });
    if (inRound) { b('skip', 'Finish this turn now', 165, () => g.round.skip()); b('end', 'End the round', 240, () => g.endRound()); }
    b('home2', 'Back to the welcome board', inRound ? 315 : 165, () => g.goHome());
    b('shop3', 'Prize shop', inRound ? 390 : 240, () => g.goShop(), { color: '#9b59b6' });
  }
}

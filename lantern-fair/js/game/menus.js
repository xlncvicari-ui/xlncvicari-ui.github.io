// Every menu in the fair, as panels you point at:
//  - the WELCOME BOARD in the plaza: who's playing, each player's throw line / aim helper / hand / height, play 9 or 18
//    booths, free play, the prize shop, which fair, music volume
//  - the PRIZE SHOP: prizes by category with prices, a try-on caricature of you that changes as you browse, buy and wear
//  - the SCORECARD beside each booth during a round, the PASS-THE-HEADSET screen, the RESULTS podium
//  - the POCKET MENU (B or Y): resume, skip this booth, end the round, back to the plaza, music
import { THREE, V3, Q, rrect, FONT, HEADLESS } from '../core/util.js';
import { Panel, btn, drawCard, drawName, wrap, css, MENU, panelBg } from '../core/ui.js';
import { CATS, CATALOG, BY_ID, figurine, petGeometry } from './cosmetics.js';
import { THEMES, THEME_IDS } from './themes.js';
import { LUCKY } from './hunt.js';
import { stages as campaignStages, progress as stageProgress, unlocked as stageUnlocked, STAGES } from './campaign.js';
import { COMFORT, ROUND, WAGER } from './data.js';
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
    const shopAt = new V3(-7.4, 0, 0.8), shopYaw = Math.PI / 2;
    this.shopRoot = new THREE.Group(); this.shopRoot.position.copy(shopAt); this.shopRoot.rotation.y = shopYaw; g.scene.add(this.shopRoot);
    this._shopStall();
    this.shop = this.ui.add(new Panel(this.ui, 2.2, 1.45, (x, pn) => this._drawShop(x, pn), { px: 450 }));
    this.shop.mesh.position.set(0.25, 1.55, -0.55); this.shopRoot.add(this.shop.mesh);
    this.fig = new THREE.Mesh(new THREE.BufferGeometry(), g.material(0, 'vertex'));
    this.fig.scale.setScalar(2.2); this.fig.position.set(-1.55, 0.59, -0.3); this.fig.rotation.y = 0.5; this.shopRoot.add(this.fig);
    this._figLook();
    // results podium, right of the plaza
    const podAt = new V3(7.4, 0, 0.8), podYaw = -Math.PI / 2;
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
    this.tags = g.fair.booths.map(b => this.tagFor(b));
    // the bet board beside the booth you're playing (before your first throw)
    this.wager = this.ui.add(new Panel(this.ui, 0.66, 0.44, (x, pn) => this._drawWager(x, pn), { px: 600 }));
    this.wager.show(false); g.scene.add(this.wager.mesh);
  }
  // Every frame: put the bet board beside the booth being played, and keep it current.
  wagerFrame() {
    const w = this.wager; if (!w) return;
    const g = this.game, r = g.round, b = r?.state === 'playing' ? r.booth : null;
    const p = b?.player, on = !!(b && b.state === 'play' && p && !p.remote && p.settings?.wager !== false && !b.info.noWager && !r.campaign);
    if (!on) { if (w.visible !== false) { w.show(false); w.visible = false; } return; }
    if (w.booth !== b) { w.booth = b; b.root.add(w.mesh); w.mesh.position.set(0.95, 1.25 + (b.fitY || 0), b.line - 0.15); w.mesh.rotation.y = -0.95; /* at your right, within easy pointing reach */ }
    const key = `${b.used}|${b.wager?.stake || 0}|${p.tickets}`;
    if (w.visible !== true || w.key !== key) { w.show(true); w.visible = true; w.key = key; w.redraw(); }
  }
  _drawWager(x, pn) {
    const g = this.game, b = this.wager?.booth, p = b?.player, W = pn.cw, H = pn.ch;
    panelBg(x, pn, MENU.gold);
    if (!b || !p) return;
    const locked = b.used > 0, stake = b.wager?.stake || 0;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = MENU.text; x.font = `700 40px ${FONT}`; x.fillText('Bet on yourself', W / 2, 44);
    x.fillStyle = MENU.muted; x.font = `500 26px ${FONT}`;
    x.fillText(`Score ${WAGER.PAR}+ : stake x${WAGER.WIN_X}   ·   ACE: x${WAGER.ACE_X}`, W / 2, 92);
    if (locked) {
      x.fillStyle = stake ? MENU.gold : MENU.muted; x.font = `700 36px ${FONT}`;
      x.fillText(stake ? `Your bet: ${stake} tickets` : 'No bet this turn', W / 2, 170);
      return;
    }
    WAGER.CHIPS.forEach((c, i) => {
      const bw = (W - 60) / WAGER.CHIPS.length;
      btn(x, pn, 'chip' + c, c ? `${c}` : 'None', 30 + i * bw, 130, bw - 12, 76, () => {
        const P = this.P;
        if (b.wager?.stake) P.refund(p, b.wager.stake);
        b.wager = null;
        if (c && P.stake(p, c)) b.wager = { stake: c, par: WAGER.PAR };
        g.audio?.play(c ? 'ticket' : 'ui');
        this.wager.key = null;
      }, { on: stake === c, enabled: c <= p.tickets + stake, color: MENU.gold, size: 0.4 });
    });
    x.fillStyle = MENU.muted; x.font = `500 24px ${FONT}`; x.fillText(`${p.tickets} tickets in your pocket`, W / 2, 236);
  }
  tagFor(b) {
    if (HEADLESS) return null;
    const g = this.game;
    {
      const t = this.ui.add(new Panel(this.ui, 0.62, 0.24, (x, pn) => {
        const playing = b.state === 'play' || b.state === 'wrap';
        btn(x, pn, 'play', playing ? 'Playing' : `Play ${b.info.name.length > 14 ? '' : b.info.name}`.trim(), 4, 4, pn.cw - 8, pn.ch - 8, () => g.freePlay(b), { enabled: !playing && !g.round?.state?.startsWith?.('play'), color: MENU.teal, size: 0.36 });
      }));
      t.mesh.position.set(-(b.shell?.w || 3) / 2 - 0.45, 1.35, 0.15); t.mesh.rotation.y = 0.5; b.root.add(t.mesh);
      b.tag = t;
      return t;
    }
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
  // The welcome board: four tabs, a few big things on each, cream text on slate (calm at night).
  _drawBoard(x, pn) {
    const g = this.game, W = pn.cw, H = pn.ch, P = this.P, M = MENU;
    panelBg(x, pn, M.amber);
    x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillStyle = M.text; x.font = `700 70px ${FONT}`; x.fillText('Lantern Fair', 50, 70);
    x.fillStyle = M.muted; x.font = `500 30px ${FONT}`; x.fillText(g.theme.name + (g.theme.isNight ? ' · night' : ' · day'), 50, 122);
    const tabs = [['play', 'Play'], ['players', 'Players'], ['settings', 'Settings'], ['fair', 'Fair']];
    this.tab ||= 'play';
    tabs.forEach(([id, name], i) => btn(x, pn, 'tab' + id, name, 560 + i * 170, 44, 160, 74, () => { this.tab = id; pn.redraw(); }, { on: this.tab === id, color: M.amber, size: 0.42 }));
    x.fillStyle = M.line; x.fillRect(50, 160, W - 100, 3);
    const ed = P.byId(this.edit) || P.active[0];
    this.edit = ed.id;
    if (this.tab === 'play') {
      const who = P.active.map(p => p.name).join(', ');
      x.fillStyle = M.muted; x.font = `500 30px ${FONT}`; x.fillText(`Playing: ${who}`, 50, 205);
      btn(x, pn, 'free', 'Free Play', 50, 250, 560, 230, () => g.freeRoam(), { color: M.teal, size: 0.2, sub: 'walk the fair, play any booth, sit and relax' });
      const pool = g.booths?.length || 0;
      if (pool >= 18) {
        btn(x, pn, 'r9', 'Competition: 9 booths', 640, 250, 560, 108, () => g.startRound(9), { color: M.amber, size: 0.32, sub: 'everyone takes turns, best total wins' });
        btn(x, pn, 'r18', 'Competition: 18 booths', 640, 372, 560, 108, () => g.startRound(18), { color: M.amber, size: 0.32, sub: 'the full evening' });
      } else btn(x, pn, 'r9', `Competition: all ${pool} booths`, 640, 250, 560, 230, () => g.startRound(pool), { color: M.amber, size: 0.22, sub: `every game on ${g.theme.name}, best total wins` });
      btn(x, pn, 'shop', 'Prize shop', 50, 510, 360, 96, () => g.goShop(), { color: M.lilac, size: 0.38 });
      btn(x, pn, 'wheel', 'Ride the wheel', 430, 510, 360, 96, () => g.rideWheel?.(), { color: M.lilac, size: 0.38 });
      btn(x, pn, 'help', 'How to play', 810, 510, 390, 96, () => { this.tab = 'help'; pn.redraw(); }, { color: M.lilac, size: 0.38 });
      btn(x, pn, 'camp', 'Campaign (solo)', 640, 140 + 22, 560, 72, () => { this.tab = 'campaign'; pn.redraw(); }, { color: M.gold, size: 0.36 });
      // together online
      const net = g.net;
      x.fillStyle = M.text; x.font = `700 36px ${FONT}`; x.fillText('Play together (own headsets)', 50, 670);
      if (net.online) {
        x.fillStyle = M.teal; x.font = `700 40px ${FONT}`; x.fillText(`Room ${net.room}`, 50, 735);
        x.fillStyle = M.muted; x.font = `500 30px ${FONT}`; x.fillText(`${net.members.size + 1} here${net.isHost ? ' · you are the host' : ''}`, 260, 735);
        btn(x, pn, 'leave', 'Leave room', 880, 700, 320, 80, () => { net.leave(); pn.redraw(); }, { color: M.rose, size: 0.4 });
      } else {
        btn(x, pn, 'mkroom', 'Make a room', 50, 700, 360, 90, () => net.connect(''), { color: M.teal, size: 0.4, enabled: net.status !== 'connecting' });
        btn(x, pn, 'jnroom', 'Join a room', 430, 700, 360, 90, () => this.keypad(), { color: M.teal, size: 0.4, enabled: net.status !== 'connecting' });
        x.fillStyle = net.err ? M.rose : M.muted; x.font = `500 28px ${FONT}`;
        x.fillText(net.status === 'connecting' ? 'Connecting...' : net.err || 'Say the 4-letter code out loud', 810, 745);
      }
      const hl = g.lanterns?.count?.(), lb = g.hunt?.count?.();
      x.fillStyle = M.gold; x.font = `500 28px ${FONT}`;
      if (hl?.total) x.fillText(`Hidden lanterns here: ${hl.found} of ${hl.total} (one near every booth).`, 50, 840);
      if (lb) x.fillText(`Lucky balls: ${lb.found} of ${lb.total}. One hides high up in every world: fly to find it.`, 50, 885);
      x.fillStyle = M.muted; x.font = `500 26px ${FONT}`;
      x.fillText(ed.settings.move === 'teleport' ? 'Move: push a stick forward, aim, let go. Turn: flick a stick. Menu: B or Y.' : 'Walk: left stick. Turn: flick the right stick. Hop: push it forward. Menu: B or Y.', 50, 960);
      if (ed.settings.move !== 'teleport') x.fillText('Fly: click the right stick. Left stick goes where you look; right stick up or down rises and sinks.', 50, 1000);
      x.fillText('X: the sky board and a giant you.   A: see yourself.   The magic mirror is by the prize shop.', 50, 1040);
    } else if (this.tab === 'players') {
      x.fillStyle = M.text; x.font = `700 40px ${FONT}`; x.fillText("Who's playing? (tap to add or remove)", 50, 215);
      const active = new Set(P.data.active);
      P.all.slice(0, 8).forEach((p, i) => {
        const bx = 50 + (i % 4) * 290, by = 260 + Math.floor(i / 4) * 130, on = active.has(p.id);
        pn.button('pl' + p.id, bx, by, 270, 110, () => {
          const ids = [...active];
          if (on && ids.length > 1) ids.splice(ids.indexOf(p.id), 1); else if (!on && ids.length < ROUND.MAX_PLAYERS) ids.push(p.id);
          P.setActive(ids); this.edit = p.id; pn.redraw();
        });
        x.save(); x.globalAlpha = on ? 1 : 0.45; drawCard(x, p, bx, by, 270, 110, `${p.tickets} tickets · ${p.stats.aces} aces`); x.restore();
        if (on) { x.fillStyle = M.teal; x.beginPath(); x.arc(bx + 252, by + 18, 16, 0, 7); x.fill(); x.fillStyle = M.bg; x.font = `700 24px ${FONT}`; x.textAlign = 'center'; x.fillText('✓', bx + 252, by + 19); x.textAlign = 'left'; }
      });
      btn(x, pn, 'newp', '+ New player', 50, 560, 330, 90, () => { const p = P.add(); const ids = [...P.data.active]; if (ids.length < ROUND.MAX_PLAYERS) ids.push(p.id); P.setActive(ids); this.edit = p.id; pn.redraw(); }, { color: M.teal, size: 0.4 });
      x.fillStyle = M.muted; x.font = `500 30px ${FONT}`;
      x.fillText('Families on one headset: pick everyone, then pass it round when', 420, 590);
      x.fillText('it says whose turn it is. Type names on the page outside VR.', 420, 630);
    } else if (this.tab === 'settings') {
      x.fillStyle = M.text; x.font = `700 40px ${FONT}`; x.fillText('Settings for', 50, 215); drawName(x, ed, 300, 215, 40, 'left');
      if (P.active.length > 1) btn(x, pn, 'nextp', 'Next player', 900, 180, 300, 72, () => { const a = P.active, i = a.findIndex(p => p.id === ed.id); this.edit = a[(i + 1) % a.length].id; pn.redraw(); }, { size: 0.4 });
      const row = (label, y, opts, cur, set, hint) => {
        x.fillStyle = M.text; x.font = `500 34px ${FONT}`; x.textAlign = 'left'; x.fillText(label, 50, y + 40);
        opts.forEach(([v, name], i) => btn(x, pn, label + v, name, 330 + i * 220, y, 205, 80, () => { set(v); P.save(); g.applySettings?.(); pn.redraw(); }, { on: cur === v, size: 0.36 }));
        if (hint) { x.fillStyle = M.muted; x.font = `500 24px ${FONT}`; x.fillText(hint, 330, y + 100); }
      };
      row('Moving', 270, [['walk', 'Walk'], ['teleport', 'Teleport only']], ed.settings.move || 'walk', v => ed.settings.move = v, 'Walk: left stick, with soft dark edges. Teleport only: nothing moves you smoothly.');
      row('Height', 410, [['auto', 'Auto'], [0, 'None'], [1, '+20 cm'], [2, '+40 cm']], ed.settings.height ?? 'auto', v => ed.settings.height = v, 'Auto lifts kids and seated players so they can see into every booth.');
      row('Throw line', 550, Object.entries(LINE_NAMES), ed.settings.line, v => ed.settings.line = v, 'Junior stands at the counter, Pro stands further back.');
      row('Aim helper', 690, Object.entries(HELP_NAMES), ed.settings.assist, v => ed.settings.assist = v, 'Off: throws go exactly where your hand sends them.');
      row('Hand', 830, [['auto', 'Auto'], ['left', 'Left'], ['right', 'Right']], ed.settings.hand || 'auto', v => ed.settings.hand = v, 'Auto learns the hand you throw with; booths put the tray and tools on that side.');
      x.fillStyle = M.text; x.font = `500 34px ${FONT}`; x.fillText('Music', 50, 990);
      btn(x, pn, 'm-', '–', 330, 950, 90, 80, () => g.setMusic(g.profiles.global.music - 0.1), { size: 0.5 });
      btn(x, pn, 'm+', '+', 560, 950, 90, 80, () => g.setMusic(g.profiles.global.music + 0.1), { size: 0.5 });
      x.textAlign = 'center'; x.font = `700 36px ${FONT}`; x.fillText(Math.round(g.profiles.global.music * 100) + '%', 490, 990); x.textAlign = 'left';
    } else if (this.tab === 'fair') {
      x.fillStyle = M.text; x.font = `700 40px ${FONT}`; x.fillText('Where to? Three fairs on Earth, and three worlds by rocket', 50, 215);
      const here = g.theme.realm || 'earth';
      THEME_IDS.forEach((id, i) => {
        const T = THEMES[id], far = (T.realm || 'earth') !== here;
        btn(x, pn, 'th' + id, (far ? '🚀 ' : '') + T.name, 50 + (i % 3) * 390, 245 + Math.floor(i / 3) * 112, 370, 100, () => far ? g.travel?.go(id) : g.loadTheme(id), { on: g.theme.id === id, color: far ? M.teal : M.amber, size: 0.24, sub: far ? 'by rocket' : T.tag.split(' ').slice(0, 4).join(' ') });
      });
      x.fillStyle = M.text; x.font = `700 40px ${FONT}`; x.fillText('Time of day', 50, 505);
      const t = g.profiles.global.time || 'auto';
      [['auto', 'Auto', 'follows your clock'], ['day', 'Day', 'golden hour'], ['night', 'Night', 'lanterns and stars']].forEach(([v, name, sub], i) =>
        btn(x, pn, 'time' + v, name, 50 + i * 390, 535, 370, 120, () => g.setTimeOfDay?.(v), { on: t === v, color: M.lilac, size: 0.3, sub }));
      x.fillStyle = M.muted; x.font = `500 28px ${FONT}`;
      x.fillStyle = M.text; x.font = `700 40px ${FONT}`; x.fillText('Look', 50, 720);
      const lk = g.profiles.global.look || 'dream';
      [['dream', 'Dreamy', "Europa's space sky and glowing sea, warm lantern glow at night"], ['classic', 'Classic', 'the original painted look']].forEach(([v, name, sub], i) =>
        btn(x, pn, 'look' + v, name, 50 + i * 390, 750, 370, 120, () => g.setLook?.(v), { on: lk === v, color: M.lilac, size: 0.3, sub }));
      x.fillStyle = M.muted; x.font = `500 26px ${FONT}`;
      x.fillText('Earth keeps its natural sky; only Europa has the space sky and the glowing sea.', 50, 905);
      x.fillText('Every booth changes its layout each round. Europa has games you only find there:', 50, 960);
      x.fillText('take the Star Rocket behind the board, or fly up through the Sky Gate.', 50, 1000);
    } else if (this.tab === 'campaign') {
      const list = campaignStages(g), p = ed, recs = P.global.records || {};
      x.fillStyle = M.text; x.font = `700 40px ${FONT}`; x.fillText(`Campaign: ${g.theme.realm === 'earth' || !g.theme.realm ? 'Earth' : g.theme.name}`, 50, 215);
      x.fillStyle = M.muted; x.font = `500 26px ${FONT}`; x.fillText(`${p.name}: beat each stage's targets for stars. One star opens the next stage. Same booths for everyone.`, 50, 260);
      list.forEach((st, i) => {
        const bx = 50 + (i % 4) * 290, by = 300 + Math.floor(i / 4) * 300, pr = stageProgress(p, st.key), open = stageUnlocked(p, list, i), rec = recs[st.key];
        btn(x, pn, 'st' + i, `${st.s}. ${st.name}`, bx, by, 270, 280, () => g.startCampaign(st), { enabled: open, color: open ? M.gold : M.line, size: 0.2,
          sub: open ? `${'★'.repeat(pr.stars)}${'☆'.repeat(3 - pr.stars)}  ·  ${st.ids.length} booths` : 'locked' });
        x.textAlign = 'left'; x.font = `500 22px ${FONT}`; x.fillStyle = M.muted;
        if (open) { x.fillText(`Targets ${st.targets.join(' / ')}`, bx + 16, by + 205); x.fillText(`Your best ${pr.best || '·'}`, bx + 16, by + 235); x.fillText(rec ? `Record ${rec.total} · ${rec.name}` : 'No record yet', bx + 16, by + 262); }
      });
      btn(x, pn, 'back2', 'Back', 50, 920, 260, 90, () => { this.tab = 'play'; pn.redraw(); }, { size: 0.42 });
      void STAGES;
    } else if (this.tab === 'help') {
      x.fillStyle = M.text; x.font = `700 40px ${FONT}`; x.fillText('How to play', 50, 215);
      const lines = ['Pick up: reach and squeeze the grip or the trigger.', 'Or point at a ball from further away and squeeze: it flies to your hand.', 'Throw: swing and let go, like a real throw.',
        'Toss it up and catch it, or pass it hand to hand: only a throw over the counter counts.', 'Drop something? It goes back to its spot.', 'Point at things for others: hold the trigger with an empty hand.',
        'Each booth\'s sign says what to do. A perfect booth is an ACE.', 'Sit on any bench or seat: point at it and pull the trigger.',
        'Fly: click the right stick. Left stick goes where you look; touch the ground to land.', 'X: the sky board with a giant you.  A: step out and see yourself.'];
      x.font = `500 32px ${FONT}`; lines.forEach((l, i) => { x.fillStyle = i % 2 ? M.muted : M.text; x.fillText(l, 50, 280 + i * 70); });
      btn(x, pn, 'back', 'Back', 50, 880, 260, 90, () => { this.tab = 'play'; pn.redraw(); }, { size: 0.42 });
    }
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
    panelBg(x, pn, MENU.teal);
    x.fillStyle = MENU.text; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 40px ${FONT}`;
    x.fillText('Room code: ' + (this.code + '____').slice(0, 4).split('').join(' '), W / 2, 50);
    const L = 'ABCDEFGHJKMNPQRSTUVWXYZ';
    [...L].forEach((ch, i) => btn(x, pn, 'k' + ch, ch, 30 + (i % 8) * 74, 100 + Math.floor(i / 8) * 80, 66, 70, () => { if (this.code.length < 4) this.code += ch; pn.redraw(); }, { size: 0.5 }));
    btn(x, pn, 'kdel', '⌫', 30 + 7 * 74, 260, 66, 70, () => { this.code = this.code.slice(0, -1); pn.redraw(); }, { size: 0.5 });
    btn(x, pn, 'kno', 'Cancel', 30, 360, 280, 70, () => this.pad.show(false), { size: 0.4 });
    btn(x, pn, 'kgo', 'Join', 330, 360, 280, 70, () => { this.pad.show(false); this.game.net.connect(this.code); }, { size: 0.45, color: MENU.teal, enabled: this.code.length === 4 });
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
    panelBg(x, pn, MENU.lilac);
    // whose tickets
    drawCard(x, p, 30, 24, 300, 96, `${p.tickets} tickets`);
    if (P.active.length > 1) btn(x, pn, 'who', 'Next player', 344, 40, 200, 64, () => { this.shopWho++; this.shopSel = null; this._figLook(); pn.redraw(); }, { size: 0.32 });
    x.font = `500 24px ${FONT}`; x.fillStyle = MENU.muted; x.textAlign = 'left';
    x.fillText('Tickets come from playing. Every prize shows its price.', 570, 62);
    x.fillText(`This fair's specials are marked ★`, 570, 96);
    // categories
    CATS.forEach((c, i) => btn(x, pn, 'cat' + c.id, c.name, 30 + i * 94, 140, 88, 56, () => { this.shopCat = c.id; this.shopPage = 0; this.shopSel = null; this._figLook(); pn.redraw(); }, { on: this.shopCat === c.id, size: 0.24, color: MENU.lilac }));
    // items: everything in the category except other fairs' specials
    const th = this.game.theme.id;
    const items = CATALOG.filter(c => c.cat === this.shopCat && (!c.theme || c.theme === th || P.owns(p, c.id)));
    const per = 8, pages = Math.max(1, Math.ceil(items.length / per));
    this.shopPage = Math.min(this.shopPage, pages - 1);
    items.slice(this.shopPage * per, this.shopPage * per + per).forEach((it, i) => {
      const bx = 30 + (i % 4) * 210, by = 214 + Math.floor(i / 4) * 150;
      const owned = P.owns(p, it.id), wearing = p.look[it.cat] === it.id, sel = this.shopSel === it.id;
      const hover = pn.button('it' + it.id, bx, by, 200, 140, () => { this.shopSel = it.id; this._figLook(); this.game.audio?.play('pick'); pn.redraw(); });
      x.fillStyle = sel ? '#3d3658' : hover ? MENU.cardHi : MENU.card; rrect(x, bx, by, 200, 140, 20); x.fill();
      x.lineWidth = sel ? 6 : 3; x.strokeStyle = wearing ? MENU.teal : sel ? MENU.lilac : MENU.line; x.stroke();
      this._icon(x, it, bx + 100, by + 48);
      x.textAlign = 'center'; x.fillStyle = MENU.text; x.font = `700 21px ${FONT}`; x.fillText((it.theme ? '★ ' : '') + it.name, bx + 100, by + 100);
      x.font = `500 20px ${FONT}`; x.fillStyle = wearing ? MENU.teal : owned ? MENU.lilac : p.tickets >= it.price ? MENU.amber : MENU.muted;
      x.fillText(wearing ? 'Wearing' : owned ? 'Owned' : it.found ? (it.rare ? 'Find them all' : 'Find it') : `${it.price} tickets`, bx + 100, by + 124);
    });
    if (pages > 1) { btn(x, pn, 'pg-', '‹', 860, 214, 60, 140, () => { this.shopPage = (this.shopPage + pages - 1) % pages; pn.redraw(); }); btn(x, pn, 'pg+', '›', 860, 364, 60, 140, () => { this.shopPage = (this.shopPage + 1) % pages; pn.redraw(); }); }
    // buy / wear
    const sel = BY_ID[this.shopSel];
    x.textAlign = 'left';
    if (sel) {
      const owned = P.owns(p, sel.id), wearing = p.look[sel.cat] === sel.id;
      x.font = `700 30px ${FONT}`; x.fillStyle = MENU.text; x.fillText(sel.name, 30, 548);
      if (!owned && sel.found) { x.font = `500 24px ${FONT}`; x.fillStyle = MENU.teal; x.fillText(sel.rare ? 'Find every lucky ball (one in each world) to win it.' : `Hidden ${LUCKY[sel.found]?.hint || 'high up'} (${THEMES[sel.found]?.name}).`, 440, 548); }
      else if (!owned) btn(x, pn, 'buy', `Buy for ${sel.price}`, 440, 512, 290, 70, () => { if (P.buy(p, sel.id)) { this.game.audio?.play('buy'); this.game.fx?.celebrate?.(this.fig.getWorldPosition(new V3()).add(new V3(0, 1.2, 0)), p, false); this.game.applyLook?.(); } pn.redraw(); }, { enabled: p.tickets >= sel.price, color: MENU.amber, size: 0.36 });
      else btn(x, pn, 'wear', wearing ? 'Wearing it' : 'Wear it', 440, 512, 290, 70, () => { P.wear(p, sel.id); this.game.applyLook?.(); pn.redraw(); }, { enabled: !wearing, color: MENU.teal, size: 0.36 });
      const back = owned ? P.sellPrice(sel.id) : 0;
      if (back) btn(x, pn, 'sell', `Sell back: ${back}`, 745, 512, 200, 70, () => { const n = P.sellBack(p, sel.id); if (n) { this.game.audio?.play('ticket'); this.game.applyLook?.(); } pn.redraw(); }, { color: MENU.rose, size: 0.3 });
      if (!owned && p.tickets < sel.price) { x.font = `500 22px ${FONT}`; x.fillStyle = MENU.muted; x.fillText(`${sel.price - p.tickets} more tickets`, 750, 552); }
    }
  }
  _icon(x, it, cx, cy) {
    x.save(); x.translate(cx, cy);
    if (it.cat === 'namestyle') { const fake = { name: 'Abc', look: { namestyle: it.id } }; drawName(x, fake, 0, 0, 40); }
    else if (it.cat === 'card') { const fake = { name: 'Abc', look: { card: it.id, namestyle: 'ns-plain' } }; drawCard(x, fake, -70, -30, 140, 60); }
    else if (it.cat === 'shirt') { (it.colors || ['#ccc']).forEach((c, i) => { x.fillStyle = c; x.beginPath(); x.arc(-24 + i * 16, 0, 22, 0, 7); x.fill(); }); }
    else {
      const glyph = { hat: '🎩', pet: '🧸', cursor: '✦', trail: '✧', effect: '🎉' }[it.cat] || '•';
      const special = { 'ball-plain': '⚪', 'ball-beach': '🏐', 'ball-starry': '✨', 'ball-gold': '🟡', 'ball-seaglass': '🫧', 'ball-moonstone': '🌙', 'ball-cloud': '☁', 'ball-jupiter': '🪐', 'ball-comet': '☄', 'glove-plain': '🧤', 'glove-stripe': '🍬', 'glove-ice': '❄', 'glove-gold': '🥇', 'glove-star': '🌟', 'hat-none': '—', 'pet-none': '—', 'trail-none': '—', 'pet-duck': '🐤', 'pet-bunny': '🐰', 'pet-cat': '🐱', 'pet-owl': '🦉', 'pet-goldfish': '🐠', 'pet-dragon': '🐉', 'pet-crab': '🦀', 'pet-bat': '🦇', 'pet-sheep': '🐑', 'hat-paper': '👑', 'hat-party': '🥳', 'hat-witch': '🧙', 'hat-halo': '😇', 'hat-captain': '⚓', 'hat-ears': '🐰', 'hat-flower': '🌸', 'hat-boater': '👒', 'hat-beanie': '🧢', 'cur-star': '★', 'cur-heart': '♥', 'cur-paw': '🐾', 'cur-flower': '✿', 'cur-moon': '☾', 'cur-note': '♪', 'cur-lantern': '🏮', 'cur-shell': '🐚', 'cur-bat': '🦇', 'cur-cloud': '☁', 'cur-dot': '●', 'fx-fireworks': '🎆', 'fx-bubbles': '🫧', 'fx-petals': '🌸', 'fx-stars': '🌠', 'fx-hearts': '💕', 'fx-butterflies': '🦋', 'fx-lanterns': '🏮', 'trail-sparkle': '✨', 'trail-bubbles': '🫧', 'trail-petals': '🌸', 'trail-stars': '⭐', 'trail-rainbow': '🌈', 'trail-embers': '🔥' }[it.id];
      x.font = `48px ${FONT}, "Segoe UI Emoji", "Noto Color Emoji"`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = MENU.text; x.fillText(special || glyph, 0, 0);
    }
    x.restore();
  }

  // ------------------------------------------------------------------ round panels
  turnBanner(round, b, p) {
    const at = b.kit.toWorld([0, 2.0, -1.0]);
    this.game.fx?.popup?.(`${p.name}: ${b.info.name}${b.layoutName ? ' · ' + b.layoutName : ''}`, at, p, { color: '#ffffff', size: 0.34, life: 2.6, rise: 0.15, quiet: true });
    this.game.fx?.say?.(b.info.how, at.clone().add(new V3(0, -0.3, 0)));
    if (b.info.ace) this.game.fx?.popup?.('ACE: ' + b.info.ace, at.clone().add(new V3(0, -0.55, 0)), p, { color: '#ffd54f', size: 0.2, life: 3.2, rise: 0.05, quiet: true });
    if ((p.stats?.turns || 0) < 3 && !p.remote) this.game.fx?.say?.(b.info.tip || (b.items[0]?.tool ? 'Reach for it and squeeze the grip to hold it' : 'Reach and squeeze to pick up, swing and let go to throw. Or point at a ball and squeeze.'), b.kit.toWorld([0.5 * (b.side || 1), 1.35, b.line - 0.4]));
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
    panelBg(x, pn, MENU.line);
    x.fillStyle = MENU.text; x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = `700 30px ${FONT}`;
    x.fillText(`Booth ${Math.min(r.i + 1, r.size)} of ${r.size}`, 24, 34);
    x.textAlign = 'right'; x.font = `500 24px ${FONT}`; x.fillText('points · aces', W - 24, 34);
    const n = r.size, colW = Math.min(44, (W - 330) / n);
    r.players.forEach((p, j) => {
      const y = 86 + j * Math.min(62, (H - 100) / r.players.length);
      x.textAlign = 'left'; drawName(x, p, 24, y, 26, 'left');
      r.scores[p.id].forEach((s, i) => {
        x.textAlign = 'center'; x.font = `${s.ace ? 700 : 500} ${Math.min(22, colW * 0.7)}px ${FONT}`; x.fillStyle = s.ace ? MENU.gold : MENU.text;
        x.fillText(s.ace ? '★' : String(s.points), 210 + i * colW, y);
      });
      x.textAlign = 'right'; x.font = `700 28px ${FONT}`; x.fillStyle = MENU.text;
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
    panelBg(x, pn, MENU.teal);
    x.fillStyle = MENU.text; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `500 34px ${FONT}`;
    x.fillText('Pass the headset to', W / 2, 60);
    drawCard(x, p, W / 2 - 220, 92, 440, 110, this.P.titleName(p));
    btn(x, pn, 'ready', "I'm ready!", W / 2 - 170, 220, 340, 54, () => { this.pass.show(false); this.game.rig.fadeTo(0); const go = this.passGo; this.passGo = null; go?.(); }, { color: MENU.teal, size: 0.5 });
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
    panelBg(x, pn, MENU.gold);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = MENU.text;
    if (!r) { x.font = `700 56px ${FONT}`; x.fillText('Tonight\'s best', W / 2, 80); x.font = `500 30px ${FONT}`; x.fillStyle = MENU.muted; wrap(x, 'Finish a round to see the podium here.', W / 2, 180, W - 120, 40); return; }
    x.font = `700 52px ${FONT}`; x.fillText(r.campaign ? `Stage ${r.campaign.s}: ${r.campaign.name}` : `${r.size} booths: ${r.players.length > 1 ? (r.results[0].p.name + ' wins!') : 'round complete!'}`, W / 2, 62);
    r.results.forEach((s, i) => {
      const rowH = Math.min(72, (H - 250) / r.results.length), y = 140 + i * rowH;
      drawCard(x, s.p, 40, y - 30, 340, 62, this.P.titleName(s.p));
      x.textAlign = 'left'; x.font = `700 34px ${FONT}`; x.fillStyle = MENU.text;
      x.fillText(`${s.total} points`, 410, y);
      x.font = `500 28px ${FONT}`; x.fillStyle = MENU.gold; x.fillText(`${s.aces} ace${s.aces === 1 ? '' : 's'} ★`, 620, y);
      x.fillStyle = MENU.amber; x.fillText(`+${s.bonus} tickets`, 770, y);
      if (s.titles?.length) { x.fillStyle = MENU.teal; x.font = `500 22px ${FONT}`; x.fillText('New title: ' + s.titles.map(t => t.name).join(', '), 410, y + 26); }
      if (s.stage) { x.fillStyle = MENU.gold; x.font = `700 30px ${FONT}`; x.fillText(`${'★'.repeat(s.stage.stars)}${'☆'.repeat(3 - s.stage.stars)}  ${s.stage.newRecord ? 'New headset record!' : s.stage.newBest ? 'New personal best!' : 'Best ' + s.stage.best}`, 410, y + 34); }
    });
    btn(x, pn, 'again', r.campaign ? 'Try again' : 'Play again', 60, H - 100, 300, 76, () => r.campaign ? this.game.startCampaign(r.campaign) : this.game.startRound(r.size), { color: MENU.amber, size: 0.4 });
    btn(x, pn, 'home', 'Back to the board', 380, H - 100, 340, 76, () => this.game.goHome(), { size: 0.36 });
    btn(x, pn, 'shop2', 'Prize shop', 740, H - 100, 220, 76, () => this.game.goShop(), { color: MENU.lilac, size: 0.36 });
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
    panelBg(x, pn, MENU.amber);
    x.fillStyle = MENU.text; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `700 44px ${FONT}`; x.fillText('Lantern Fair', W / 2, 50);
    const b = (id, label, y, fn, o = {}) => btn(x, pn, id, label, 50, y, W - 100, 62, () => { fn(); if (id !== 'm-' && id !== 'm+') this.pocket.show(false); }, { size: 0.42, ...o });
    b('resume', 'Resume', 90, () => { });
    if (inRound) { b('skip', 'Finish this turn now', 165, () => g.round.skip()); b('end', 'End the round', 240, () => g.endRound()); }
    b('home2', 'Back to the welcome board', inRound ? 315 : 165, () => g.goHome());
    b('shop3', 'Prize shop', inRound ? 390 : 240, () => g.goShop(), { color: MENU.lilac });
    if (!inRound) {
      const r = g.rig, canFly = r.walk && r.flyOn && !g.riding && !g.driving;
      b('fly', r.flyMode ? 'Land' : 'Fly (or click the right stick)', 315, () => r.setFly(!r.flyMode), { enabled: canFly, color: MENU.teal });
      b('sky', 'Up to the clouds (X)', 390, () => g.skyboard?.toggle(true), { color: MENU.gold });
    }
  }
}

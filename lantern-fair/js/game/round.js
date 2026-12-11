// A round: 9 or 18 booths drawn at random from the whole fair, played in order like holes of golf. At each booth every
// player takes a turn (on one headset: "pass it to Mia"), then everyone moves on. Best total wins; ACES are counted
// separately, like holes in one. Tickets come from points, aces and finishing.
import { V3, rng } from '../core/util.js';
import { ROUND, TICKETS, WAGER } from './data.js';
import { record as recordStage } from './campaign.js';

export class Round {
  // online: players include the room's other people as { id: memberId, remote: true, ... }; ids come from the host.
  // variants: { boothId: layout } (online, from the host); otherwise every booth in the round gets a fresh layout
  constructor(game, { size = 9, players, seed = Date.now(), free = false, only = null, ids = null, online = false, variants = null, campaign = null }) {
    this.game = game; this.size = size; this.players = players; this.free = free; this.online = online; this.campaign = campaign;
    const r = rng(seed);
    // thrill rides (they move your view) only when everyone playing turned Motion games on
    const motion = players.length && players.every(p => p.settings?.motion === 'on');
    const pool = game.fair.booths.filter(b => motion || !b.info.thrill).map(b => b.info.id);
    this.ids = ids ? ids.filter(id => pool.includes(id)) : only ? [only] : r.shuffle(pool.slice()).slice(0, Math.min(size, pool.length));
    this.size = this.ids.length;
    const fair = game.fair;
    this.variants = variants || Object.fromEntries(this.ids.map(id => {
      const n = fair.classes?.[id]?.info?.variants || 1, cur = fair.booth(id)?.variant ?? 0;
      // free play: always a different layout from the one you just played; rounds: any layout
      let v = r.int(0, n - 1); if (free && n > 1 && v === cur) v = (v + 1 + r.int(0, n - 2)) % n;
      return [id, v];
    }));
    this.scores = Object.fromEntries(players.map(p => [p.id, []]));
    this.i = -1; this.turn = 0; this.state = 'ready'; this.log = [];
  }
  get booth() { return this.game.fair.booth(this.ids[this.i]); }
  get player() { return this.players[this.turn]; }
  total(p) { return this.scores[p.id].reduce((s, x) => s + x.points, 0); }
  aces(p) { return this.scores[p.id].filter(x => x.ace).length; }
  standings() { return this.players.map(p => ({ p, total: this.total(p), aces: this.aces(p) })).sort((a, b) => b.total - a.total || b.aces - a.aces); }

  start() {
    this.state = 'playing';
    // new layouts are swapped in behind the fade, before anyone sees the first booth
    const go = () => { this.game.fair.setVariants?.(this.variants); this.next(); };
    if (this.game.headless || !this.game.rig?.fadeTo) go(); else this.game.rig.fadeTo(1, go);
  }

  next() {
    if (this.state !== 'playing') return;
    if (this.i < 0 || this.turn >= this.players.length - 1) { this.i++; this.turn = 0; }
    else this.turn++;
    if (this.i >= this.ids.length) return this.finish();
    const b = this.booth, p = this.player;
    this.game.onTurnStart?.(this, b, p);
    if (p.left) { this.scores[p.id].push({ booth: b.info.id, points: 0, ace: false, detail: 'left the room' }); return this.next(); }
    if (this.players.length > 1 && !this.online && !this.game.headless) this.game.menus?.passTo(p, () => this.begin());
    else this.begin();
  }
  begin() {
    const b = this.booth, p = this.player;
    if (p.remote) return this.watch(b, p);
    this.game.setActivePlayer(p);
    const stand = b.standPose(b.lines[p.settings.line] ?? 0.6);
    this.game.rig.teleportOn = false;
    this.game.rig.goTo(stand.pos, stand.yaw, () => {
      this.game.fitHeight?.();   // whoever has the headset now: lift short or seated players (screen is dark here)
      b.onDone = res => this.turnDone(b, p, res);
      b.beginTurn(p);
      this.game.menus?.turnBanner?.(this, b, p);
      this.game.onTurnBegan?.(this, b, p);
      if (this.free) { this.game.rig.teleportOn = true; this.arrived = true; }   // free play: walk off whenever you like
    });
  }
  // Someone else in the room is playing: stand beside the counter and watch (their headset moves the booth).
  watch(b, p) {
    this.game.rig.teleportOn = false;
    const spot = b.kit.toWorld([(b.shell?.w || 3) / 2 + 0.2, 0, 1.4]);
    this.game.rig.goTo(spot, b.root.rotation.y + 0.45, () => { b.player = p; b.signUpdate?.(); this.game.menus?.turnBanner?.(this, b, p); });
  }
  remoteDone(m) {
    if (this.state !== 'playing' || m.i !== this.i || m.turn !== this.turn) return;
    const b = this.booth, p = this.player;
    this.game.net?.endRemote?.();
    this.scores[p.id].push(m.res);
    this.log.push({ booth: b.info.id, player: p.name, ...m.res });
    this.game.menus?.scorecard?.(this);
    this.game.later(ROUND.BETWEEN, () => this.next());
  }
  memberLeft(id) {
    const p = this.players.find(x => x.id === id);
    if (!p) return;
    p.left = true;
    if (this.player === p && this.state === 'playing') this.remoteDone({ i: this.i, turn: this.turn, res: { booth: this.booth.info.id, points: 0, ace: false, detail: 'left the room' } });
  }
  turnDone(b, p, res) {
    this.scores[p.id].push(res);
    this.log.push({ booth: b.info.id, player: p.name, ...res });
    if (this.online) this.game.net?.send('event', { e: 'turnDone', i: this.i, turn: this.turn, res });
    const prof = this.game.profiles;
    prof?.recordTurn(p, res);
    let t = Math.floor(res.points / 10) * TICKETS.PER_10_POINTS + (res.ace ? TICKETS.ACE : 0);
    if (this.free) t = Math.round(t * TICKETS.FREE_PLAY_SHARE);
    const got = prof ? prof.earn(p, t) : t;
    if (got) { this.game.fx?.popup?.(`+${got} tickets`, b.kit.toWorld([0.8, 1.5, -0.6]), p, { color: '#ffd27a', size: 0.32, rise: 0.3 }); this.game.audio?.play('ticket'); }
    // a bet on yourself (WAGER in data.js): doubled at par or better, five times for an ACE, gone below par
    const w = b.wager; b.wager = null;
    if (w?.stake && prof && !p.remote) {
      const x = res.ace ? WAGER.ACE_X : res.points >= w.par ? WAGER.WIN_X : 0, at = b.kit.toWorld([-0.8, 1.7, -0.6]);
      if (x) { const won = prof.earn(p, w.stake * x); this.game.fx?.popup?.(`Bet won! +${won} tickets`, at, p, { color: '#9ff0a8', size: 0.34, rise: 0.35 }); this.game.audio?.play('buy'); }
      else { this.game.fx?.popup?.(`Bet lost: ${w.stake} tickets`, at, p, { color: '#ff9a8a', size: 0.28, rise: 0.25 }); this.game.audio?.play('nope'); }
      this.lastStake = w.stake;
    } else this.lastStake = 0;
    this.game.menus?.scorecard?.(this);
    // free play never stops (owner, 2026-12-09): the booth resets right away for another go while you stay at it;
    // walk away and it ends quietly (main.js watches the distance) and changes its layout for next time
    if (this.free) {
      this.game.rig.teleportOn = true; this.plays = (this.plays || 0) + 1;
      this.game.menus?.board?.redraw();
      this.game.later(0.9, () => { if (this.state === 'playing' && this.free && b.state === 'done') { b.onDone = res => this.turnDone(b, p, res); b.beginTurn(p); if (this.lastStake && !p.remote && prof?.stake(p, this.lastStake)) b.wager = { stake: this.lastStake, par: WAGER.PAR }; this.game.menus?.scorecard?.(this); } });
      return;
    }
    this.game.later(ROUND.BETWEEN + (b.info.wrapExtra || 0), () => this.next());
  }
  skip() {
    const b = this.booth;
    if (b && (b.state === 'play' || b.state === 'wrap')) b.finish();
  }
  finish() {
    this.state = 'done';
    this.game.rig.teleportOn = true;
    const st = this.standings(), prof = this.game.profiles;
    this.results = st.map((s, rank) => {
      let t = this.size >= 18 ? TICKETS.ROUND_18 : TICKETS.ROUND_9;
      if (rank === 0 && this.players.length > 1 && s.total > (st[1]?.total ?? -1)) t += TICKETS.WIN;
      if (s.p.remote) return { ...s, rank: rank + 1, bonus: t, titles: [] };
      const bonus = prof ? prof.earn(s.p, t) : t;
      const titles = prof ? prof.recordRound(s.p, this.size, s.total, s.aces) : [];
      const stage = this.campaign && prof ? recordStage(prof, s.p, this.campaign, s.total) : null;
      return { ...s, rank: rank + 1, bonus, titles, stage };
    });
    this.game.onRoundEnd?.(this);
  }
  // free play: you walked away from the booth, so the endless turns stop here
  leaveFree() { if (!this.free || this.state !== 'playing') return; const b = this.booth; this.state = 'done'; if (b) { b.onDone = null; this._refund(b); for (const it of b.items) if ((it.hand && (it.state === 'held' || it.state === 'fetch')) || (it.state === 'flying' && !it.counted)) this.game.toys?.adopt(it); if (b.state === 'play' || b.state === 'wrap') b.finish(); b.state = 'idle'; b.freshNeeded = true; } this.game.rig.teleportOn = true; this.game.onRoundEnd?.(this); }
  _refund(b) { if (b?.wager?.stake && b.player && !b.player.remote) this.game.profiles?.refund(b.player, b.wager.stake); if (b) b.wager = null; }
  quit() { this.state = 'quit'; const b = this.booth; if (b) { this._refund(b); b.onDone = null; b.state = 'idle'; } this.game.rig.teleportOn = true; }
}

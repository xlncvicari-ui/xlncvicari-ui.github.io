// The booth every game extends. It owns the turn: items in the tray, grabbing (reach and squeeze, or point and squeeze
// to pull an item to your hand), throwing, the throw line, waiting for things to settle, points and the ACE.
//
// A booth file only writes the game itself:
//   static info = { id, name, how, ace, items, shell? , lines? , item? }
//   build()               scenery and targets (this.kit for static parts and colliders, this.kit.thing for moving targets)
//   makeItem(i)           one throwable (return this.ball(...) / this.ring(...) / an Item you made)
//   setup()               reset targets for a new turn (items are reset by the base)
//   afterThrow(item, n)   a throw has settled: award points (this.award), set this.ace, call this.clear() if nothing is left
//   busy()                (optional) true while targets are still moving
//   tick(dt)              (optional) per-frame logic (moving targets, timers)
//   aimTargets()          world points the aim helper and the bots aim at
//   async bot(d, skill, rnd)   (optional) how a scripted player plays it; default: throw at aimTargets()
// Score: every booth is out of 100. An ACE is the booth's perfect play and is always worth 100.
import { THREE, V3, Q, clamp } from '../core/util.js';
import { Kit, asV } from '../core/kit.js';
import { Item } from '../core/items.js';
import { GROUP_ITEM } from '../core/phys.js';
const _l = new V3();
import { velForSpeed, velForTime } from '../core/throw.js';
import { buildShell, trayPos, COUNTER_Z, COUNTER_H } from './shell.js';

export const LINES = { junior: 0.0, regular: 0.6, pro: 1.1 };   // where you stand (booth-local z); the counter is at -0.45
export const FOUL_REACH = 1.0;      // a release more than this far in front of your line is over the line
export const GRAB_R = 0.16;         // reach-and-squeeze distance (m)
export const POINT_R = 0.14, POINT_MAX = 4;
export const LUCKY = { NEAR: 0.45, ANY: 0.12, NEAR_R: 0.4 };   // chances of a lucky extra shot (see _lucky)   // point-and-squeeze: how close the ray must pass, how far away

export class Booth {
  static info = { id: 'base', name: 'Booth', how: '', ace: '', items: 3 };

  constructor(game, slot) {
    this.game = game;
    this.info = this.constructor.info;
    this.pal = game.theme.pal;
    this.root = new THREE.Group();
    this.root.position.copy(slot.pos);
    this.root.rotation.y = slot.yaw;
    this.root.name = 'booth:' + this.info.id;
    game.scene.add(this.root);
    this.root.updateMatrixWorld(true);
    this.slot = slot;
    // which layout of this booth to build (info.variants of them): each round draws one, like the holes of a new course
    this.variant = Math.max(0, Math.min((this.info.variants || 1) - 1, slot.variant | 0));
    this.kit = new Kit(game, this.root, this);
    this.items = [];
    this.targets = [];              // Things the base watches for busy()
    this.state = 'idle';            // idle | play | wrap | done
    this.timers = [];
    this.player = null;
    this.line = LINES.regular;
    this.lines = { ...LINES, ...(this.info.lines || {}) };
    this.throwZ = this.info.throwZ ?? -0.9;   // a released item counts as a throw once it is past this (booth-local z): over the counter
    this.onDone = null;             // (result) => void
    this.log = [];                  // what happened this turn (tests read it)
  }

  // ------------------------------------------------------------------ setup
  init() {
    if (this.info.shell !== false) buildShell(this);
    this.build();
    this.trayKit = new Kit(this.game, new THREE.Group(), this);
    this.tray = this._buildTray();
    this.root.add(this.tray);
    for (let i = 0; i < (this.info.items ?? 3); i++) {   // a tool-only booth can ask for 0
      const it = this.makeItem(i);
      it.index = i;
      this.items.push(it);
    }
    this.kit.commit();
    this.sign = this.game.ui?.boothSign?.(this) || null;
    this._placeTray(this.lines.regular, 1);
    this.items.forEach((it, i) => it.rest(this.slotPos(i, this.items.length), this.restQuat(it)));
    for (const t of this.targets) t.reset();
    return this;
  }

  _buildTray() {
    const g = new THREE.Group(), k = new Kit(this.game, g, this);
    k.cyl(0.025, 0.03, 0.9, [0, 0.45, 0], this.pal.post, { seg: 8 });
    k.cyl(0.17, 0.13, 0.08, [0, 0.93, 0], this.pal.wood, { seg: 14 });
    k.torus(0.165, 0.015, [0, 0.97, 0], this.pal.trim, { rot: [Math.PI / 2, 0, 0], seg: 20 });
    k.commit();
    return g;
  }
  // the tray stands in the middle in front of you; a booth whose own machine stands there (a cannon, a crank) sets info.tray = 'side'
  _placeTray(line, side) { const p = trayPos(line, this.info.tray === 'side' ? (side || 1) : 0); this.tray.position.set(p[0], p[1], p[2]); this.tray.updateMatrixWorld(true); }
  // where item i of n floats above the tray (world)
  slotPos(i, n) {
    const a = (i / Math.max(1, n)) * Math.PI * 2, r = n > 1 ? 0.085 : 0;
    const local = new V3(Math.cos(a) * r, 1.06 + (n > 6 ? (i % 2) * 0.05 : 0), Math.sin(a) * r);
    return this.tray.localToWorld(local);
  }
  restQuat(item) { return this.kit.quatWorld([0, 0, 0]); }

  // Take the whole booth away (to rebuild it in another layout): meshes, physics, per-step functions, its panels.
  dispose() {
    this.state = 'idle'; this.onDone = null; this._disposed = true;
    for (const h of this.game.input.hands) if (h.held?.booth === this) { h.held = null; h.holdBtn = null; }
    for (const it of this.items) it.dispose?.();
    for (const f of this._steps || []) this.game.phys.preStep.delete(f);
    this.game.phys.removeOwned(this);
    for (const o of this.dyn || []) this.game.scene.remove(o);
    this.game.scene.remove(this.root);
    if (this.sign) this.game.ui?.remove?.(this.sign);
    if (this.tag) this.game.ui?.remove?.(this.tag);
  }
  get layoutName() { const n = this.info.variantNames?.[this.variant]; return n || ((this.info.variants || 1) > 1 ? 'Layout ' + 'ABCDEFG'[this.variant] : ''); }

  // ------------------------------------------------------------------ item makers
  // A ball: radius m, mass kg. look: 'gloss' | 'matte'
  ball(r = 0.036, mass = 0.15, color = this.pal.ball || 0xffffff, opts = {}) {
    const geo = new THREE.SphereGeometry(r, 18, 12);
    const t = this.kit.thing(geo, color, [0, 1, 0], { type: 'ball', r }, { mat: opts.mat || 'ball', mass, ccd: true, linDamp: opts.linDamp ?? 0.05, angDamp: opts.angDamp ?? 0.3, look: opts.look || 'gloss' });
    const it = new Item(this.game, t, this, { kind: 'ball', radius: r, gain: opts.gain ?? 1, ...opts });
    // a plain throwing ball shows the player's ball skin on their turn (a booth's own special balls keep their look)
    it.skinnable = !opts.noSkin && color === (this.pal.ball || 0xffffff) && r >= 0.02 && r <= 0.08;
    return it;
  }
  // A ring: centre radius R, tube r. Built from capsules round the circle so it really catches on necks and pegs.
  ring(R = 0.05, r = 0.007, mass = 0.03, color = this.pal.accent, opts = {}) {
    const geo = new THREE.TorusGeometry(R, r, 8, 28); geo.rotateX(Math.PI / 2);
    const n = opts.segments || 12, shapes = [];
    const seg = 2 * Math.PI * R / n;
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * Math.PI * 2;
      const q = new Q().setFromAxisAngle(new V3(0, 1, 0), -a).multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), Math.PI / 2));
      shapes.push({ type: 'capsule', hh: seg / 2, r, pos: new V3(Math.cos(a) * R, 0, Math.sin(a) * R), quat: q });
    }
    const t = this.kit.thing(geo, color, [0, 1, 0], shapes, { mat: opts.mat || 'plastic', mass, ccd: true, linDamp: 0.05, angDamp: 0.2, look: 'gloss' });
    return new Item(this.game, t, this, { kind: 'ring', radius: R, holdRot: [Math.PI / 2, 0, 0], holdOffset: new V3(0, -0.01, -0.06), gain: opts.gain ?? 1, ...opts });
  }
  // Wrap any Thing as an Item.
  item(thing, opts = {}) { return new Item(this.game, thing, this, opts); }

  // ------------------------------------------------------------------ turn
  standPose(line = this.line) {
    return { pos: this.kit.toWorld([0, 0, line]), yaw: this.root.rotation.y };
  }
  beginTurn(player = null) {
    this.player = player;
    const pl = player?.settings || {};
    this.line = this.lines[pl.line || 'regular'] ?? LINES.regular;
    // which side: the Hand setting, or (Auto, the default) the hand this player last threw or fired with
    this.side = (pl.hand === 'auto' || !pl.hand ? (player?.handSeen || 'right') : pl.hand) === 'left' ? -1 : 1;
    // fit to the player (2026-12-09): their standing eye height above the ground (with Auto height's lift), and a
    // gentle offset booths use to raise or lower things you aim, hold or reach for (a tall adult gets a little higher,
    // a short one a little lower; clamped so the game's targets and balance never change)
    this.eye = this.game.rig?.head ? Math.max(1.0, Math.min(2.1, this.game.rig.head().y - ((this.game.rig.group?.position.y ?? 0) - (this.game.rig.boost ?? 0)))) : 1.6;
    if (!(this.eye > 0)) this.eye = 1.6;
    this.fitY = Math.max(-0.18, Math.min(0.15, (this.eye - 1.6) * 0.5));
    this.points = 0; this.ace = false; this.detail = ''; this.used = 0; this.cleared = false; this.fouls = 0; this.luckyUsed = false;
    this.turnTime = 0; this.timers = []; this.log = []; this.pending = [];
    this._placeTray(this.line, this.side);
    this.tray.position.y = this.fitY;   // the tray sits at a comfortable reach for this player
    this.tray.updateMatrixWorld(true);
    for (const h of this.game.input.hands) if (h.held?.booth === this) { h.held = null; h.holdBtn = null; }
    for (const it of this.items) if (it.toy) this.game.toys?.drop(it, false);   // a toy out in the fair comes home for the turn
    this.items.forEach((it, i) => { it.counted = false; it.foul = false; it.rest(this.slotPos(i, this.items.length), this.restQuat(it)); });
    for (const t of this.targets) t.reset();
    this.setup();
    this.game.skinBalls?.(this, player);
    this.state = 'play';
    this.signUpdate();
  }
  get left() { return this.items.filter(i => i.state === 'rest' || i.state === 'held' || i.state === 'fetch').length; }
  get flying() { return this.items.filter(i => i.state === 'flying'); }

  later(sec, fn) { this.timers.push({ t: sec, fn }); }

  update(dt) {
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const tm = this.timers[i]; tm.t -= dt;
      if (tm.t <= 0) { this.timers.splice(i, 1); tm.fn(); }
    }
    if (this.state === 'idle' || this.state === 'done') { this.idleTick?.(dt); return; }
    this.turnTime += dt;
    const now = this.game.input.time;
    this._hands(now);
    for (const it of this.items) it.frame(dt, this.game.phys.time, this.game.phys.acc);
    for (const it of this.items) {
      // a dropped tool (mallet, rod, pistol, bow) goes back to its spot once it lands, unless you catch it first
      if (it.tool) {
        if ((it.state === 'flying' || it.state === 'done') && (it.body.isSleeping() || this.turnTime - (it.dropAt ?? 0) > 1.6)) this._backToTray(it);
        continue;
      }
      // a throw counts once it passes over the counter; until then you can still catch it
      if (it.state === 'flying' && !it.counted && !it.foul && this.kit.toLocal(it.position, _l).z < this.throwZ) this._count(it);
      const maxT = it.counted ? (this.info.settleMax || 7) : 4;
      if (it.settleCheck(dt, now, this.root.position.y - 3, maxT)) {
        if (!it.counted) { this.log.push({ ev: 'drop', t: this.turnTime }); this._backToTray(it); continue; }
        this.log.push({ ev: 'settled', n: it.throwN, t: this.turnTime });
        if (!it.foul) this.pending.push({ it, n: it.throwN, t: this.turnTime });
      }
    }
    // judge a throw once its targets have stopped moving too (or after 3 s)
    if (this.pending.length && (!this.busy() || this.turnTime - this.pending[0].t > 3)) {
      for (const p of this.pending.splice(0)) { const before = this.points, wasAce = this.ace; this.afterThrow(p.it, p.n); this._lucky(p.it, before, wasAce); }
      this.signUpdate();
    }
    this.tick?.(dt);
    if (this.state === 'play') {
      const out = this.info.items - this.used;
      const done = this.cleared || (out <= 0 && !this.pending.length && !this.items.some(i => i.state === 'flying' || i.state === 'held' || i.state === 'fetch'));
      if (done && !this.busy()) {
        this.state = 'wrap';
        this.later(this.info.wrap ?? 0.9, () => this.finish());
      }
    }
  }

  busy() { return this.targets.some(t => t.moving()); }

  // Lucky bounces (2026-12-11, the owner: "probabilities, like if it hits the rim you can have an extra shot, in most
  // games"). Once a turn, a throw that scored nothing may give the item back as an extra shot: likely when it ended up
  // close to a target (off the rim, LUCKY.NEAR), now and then otherwise (LUCKY.ANY). Only in the real game (game.luckyOn),
  // never in the tests or campaign stages, never for tools. A booth can opt out with info.noLucky.
  _lucky(it, before, wasAce) {
    if (!this.game.luckyOn || this.luckyUsed || this.state !== 'play' || it.tool || this.info.noLucky || (this.info.items ?? 3) < 2) return;
    if (this.points !== before || this.ace !== wasAce || this.cleared || !it.counted) return;
    const tg = this.aimTargets?.() || [], near = tg.some(t => t.distanceTo(it.position) < LUCKY.NEAR_R);
    if (Math.random() >= (near ? LUCKY.NEAR : LUCKY.ANY)) return;
    this.luckyUsed = true;
    const at = it.position.clone().add(new V3(0, 0.35, 0));
    this.used = Math.max(0, this.used - 1);
    this.toTray(it);
    this.game.fx?.say?.(near ? 'Off the rim! Have another go' : 'Lucky bounce! An extra shot', at);
    this.game.fx?.burst?.('sparkle', at, '#ffe08a', 0.8);
    this.game.audio?.play('ding', { pos: at });
    for (const h of this.game.input.hands) h.pulse(0.4, 60);
    this.log.push({ ev: 'lucky', t: this.turnTime });
    this.signUpdate();
  }

  _hands(now) {
    const ui = this.game.ui;
    for (const h of this.game.input.hands) {
      if (!h.connected) continue;
      if (h.held) {
        if (h.held.booth === this && h.held.state === 'held' && h.up(h.holdBtn)) this.releaseItem(h.held, h, now);
        continue;
      }
      if (this.state !== 'play') continue;
      const btn = h.down('grip') ? 'grip' : h.down('trigger') ? 'trigger' : null;
      if (!btn) continue;
      if (btn === 'trigger' && ui?.wants?.(h)) continue;
      const it = this.nearestItem(h) || this.pointedItem(h);
      if (!it) continue;
      if (it.state === 'held' && it.hand && it.hand !== h) { const other = it.hand; other.held = null; other.holdBtn = null; it.hand = null; }   // hand to hand
      if (it.state !== 'rest' || it.position.distanceTo(h.holdPoint()) <= GRAB_R) it.grab(h, btn); else it.fetch(h, btn);
      this.game.audio?.play('pick', { pos: it.position });
    }
  }
  // What a hand can take: anything waiting on the tray, something in your other hand (pass it across), and anything you
  // let go of that hasn't gone over the counter yet (toss it up and catch it, pick up a fumble). Not a throw already counted.
  grabbable(it, h) {
    if (it.state === 'rest') return true;
    if (it.state === 'held') return !!it.hand && it.hand !== h;
    if (it.state === 'flying' || it.state === 'done') return !it.counted;
    return false;
  }
  nearestItem(h) {
    const hp = h.holdPoint(); let best = null, bd = GRAB_R;
    for (const it of this.items) if (this.grabbable(it, h)) { const d = it.position.distanceTo(hp) - (it.radius || 0) * 0.5; if (d < bd) { bd = d; best = it; } }
    return best;
  }
  pointedItem(h) {
    let best = null, bd = POINT_R;
    for (const it of this.items) {
      if (it.state !== 'rest' || !this.grabbable(it, h)) continue;   // a booth that says an item can't be taken can't have it pointed at either
      const to = it.position.clone().sub(h.aimPos), along = to.dot(h.aimDir);
      if (along < 0 || along > POINT_MAX) continue;
      const d = to.addScaledVector(h.aimDir, -along).length();
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  releaseItem(it, h, now) {
    if (this.player && h?.side) this.player.handSeen = h.side;   // Hand: Auto learns which hand you throw with
    const res = it.release(now, this.player?.settings?.assist || 'off', this.aimTargets());
    it.counted = false;
    if (it.tool) { it.dropAt = this.turnTime; return; }
    const local = this.kit.toLocal(it.releasePos);
    if (local.z < this.line - FOUL_REACH) {
      this.fouls++;
      this.log.push({ ev: 'foul', t: this.turnTime });
      it.rest(this.slotPos(it.index, this.items.length), this.restQuat(it));
      this.game.fx?.say?.('Step back behind your line!', it.releasePos);
      this.game.audio?.play('nope');
      return;
    }
    it.foul = false;
    it.relSpeed = res.speed;
    if (res.thrown) this.game.audio?.play('whoosh', { pos: it.releasePos, strength: clamp(res.speed / 12, 0.2, 1) });
    this.onThrow?.(it);
  }
  _count(it) {
    it.counted = true;
    this.used++;
    it.throwN = this.used;
    this.log.push({ ev: 'throw', n: this.used, speed: +(it.relSpeed || 0).toFixed(2), t: this.turnTime });
    this.signUpdate();
  }
  _backToTray(it) {
    const from = it.position.clone();
    this.toTray(it);
    this.game.fx?.burst?.('sparkle', from, null, 0.4);
  }
  // Held things are drawn exactly at the hand every frame (physics moves them a step behind; this keeps them glued).
  afterPhysics() {
    for (const it of this.items) if (it.state === 'held' && it.hand) it._target(it.hand, it.obj.position, it.obj.quaternion);
  }

  // For things the booth fires itself (an arrow off the bow, a frog off the launcher, a stone you flick): counts as a throw.
  launch(it, pos, vel, quat = null, spin = null) {
    if (it.hand) { it.hand.held = null; it.hand.holdBtn = null; it.hand = null; }
    it.body.setBodyType(0, true);
    it._groups(GROUP_ITEM);
    it.body.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
    if (quat) it.body.setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w }, true);
    it.body.setLinvel({ x: vel.x, y: vel.y, z: vel.z }, true);
    it.body.setAngvel(spin ? { x: spin.x, y: spin.y, z: spin.z } : { x: 0, y: 0, z: 0 }, true);
    it.body.enableCcd(true);
    it.releasePos.copy(pos); it.releaseVel.copy(vel);
    it.thrownAt = this.game.input.time; it.still = 0; it.state = 'flying'; it.foul = false; it.counted = true;
    this.used++; it.throwN = this.used;
    this.log.push({ ev: 'throw', n: this.used, speed: +vel.length().toFixed(2), t: this.turnTime, launched: true });
    this.signUpdate();
    return it;
  }
  // Run fn(dt, time) before every physics step (120 Hz): lift on a paper plane, a stone skipping, a moving target.
  onStep(fn) { this.game.phys.preStep.add(fn); return fn; }
  // Send an item back to its tray slot (not counted as a throw).
  toTray(it) { it.rest(this.slotPos(it.index, this.items.length), this.restQuat(it)); }

  // ------------------------------------------------------------------ scoring
  award(points, label = '', pos = null) {
    this.points += points;
    this.log.push({ ev: 'award', points, label, t: this.turnTime });
    const at = pos || this.kit.toWorld([0, 1.6, -2]), text = `+${points}${label ? ' ' + label : ''}`;
    this.game.fx?.popup?.(text, at, this.player);
    this.game.net?.fx?.('popup', at, text);
    this.game.audio?.play('score', { pos, strength: clamp(points / 40, 0.3, 1) });
    for (const h of this.game.input.hands) h.pulse(0.35, 50);
    this.signUpdate();
  }
  makeAce(pos = null) {
    if (this.ace) return;
    this.ace = true;
    this.log.push({ ev: 'ace', t: this.turnTime });
    const at = pos || this.kit.toWorld([0, 1.8, -2]);
    this.game.fx?.ace?.(at, this.player);
    this.game.net?.fx?.('ace', at);
    this.game.audio?.play('ace', { pos });
    for (const h of this.game.input.hands) h.pulse(0.8, 160);
  }
  clear() { this.cleared = true; }
  finish() {
    if (this.state === 'done') return;
    this.state = 'done';
    // anything still in a hand (a mallet, a pistol) goes back to the tray
    for (const it of this.items) if (!it.toy && (it.state === 'held' || it.state === 'fetch')) { if (it.hand) { it.hand.held = null; it.hand.holdBtn = null; } this.toTray(it); }
    const points = this.ace ? 100 : clamp(Math.round(this.points), 0, 99);
    const result = { booth: this.info.id, points, ace: this.ace, detail: this.detail, used: this.used, fouls: this.fouls, time: +this.turnTime.toFixed(1) };
    this.result = result;
    this.signUpdate();
    this.onDone?.(result);
  }
  signUpdate() { this.sign?.update?.(); }

  // ------------------------------------------------------------------ defaults a booth may replace
  build() { }
  setup() { }
  makeItem() { return this.ball(); }
  afterThrow() { }
  aimTargets() { return []; }

  // How a scripted player plays: grab the next item and throw it at a target, with aim noise by skill (0 to 1).
  async bot(d, skill = 0.7, rnd = Math.random) {
    while (this.state === 'play' && this.left > 0) {
      const tg = this.aimTargets();
      if (!tg.length) break;
      await this.botThrow(d, tg[Math.floor((rnd.int ? rnd() : Math.random()) * tg.length)], { skill, rnd });
      await this.botWaitSettled(d);
    }
  }
  // Grab the next item, wind up, throw at `target` (world V3). opts: { speed, time, high, skill, rnd, side, ready }
  async botThrow(d, target, opts = {}) {
    const side = opts.side || (this.side === -1 ? 'left' : 'right');
    const h = d.hand(side);
    const it = this.items.find(i => i.state === 'rest');
    if (!it) return;
    const ready = opts.ready || this.kit.toWorld([0.18 * (this.side || 1), 1.35, this.line - 0.15]);
    await d.grab(side, it, ready);
    const late = 0.012;
    let p = h.holdPoint().clone(), v = null;
    for (let k = 0; k < 2; k++) {
      v = opts.time ? velForTime(p, target, opts.time) : velForSpeed(p, target, opts.speed || 7, !!opts.high);
      if (!v) v = velForTime(p, target, 0.6);
      p = h.holdPoint().clone().addScaledVector(v, late);
    }
    v = botNoise(v, opts.skill ?? 0.7, opts.rnd || Math.random);
    await d.throwVel(side, v, { late, spin: opts.spin || null });
    await d.move(side, this.kit.toWorld([0.25 * (this.side || 1), 1.0, this.line]), 0.2);
  }
  async botWaitSettled(d, max = 9) {
    let t = 0;
    while ((this.items.some(i => i.state === 'flying') || this.busy()) && t < max) { await d.wait('left', 0.1); t += 0.1; }
  }
}

// Aim error for a scripted player: skill 1 is nearly perfect, 0 is a small child.
export function botNoise(v, skill, rnd = Math.random) {
  const g = () => { let u = 0, w = 0; while (!u) u = rnd(); while (!w) w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };
  const sSpeed = 0.012 + (1 - skill) * 0.09, sAng = 0.004 + (1 - skill) * 0.06;
  const out = v.clone().multiplyScalar(1 + g() * sSpeed);
  const up = new V3(0, 1, 0), right = new V3().crossVectors(out, up).normalize();
  out.applyAxisAngle(up, g() * sAng);
  out.applyAxisAngle(right, g() * sAng * 0.8);
  return out;
}

export { COUNTER_Z, COUNTER_H, asV };

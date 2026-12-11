// Fooling around (2026-12-10, the owner: "the ability to fuck around and have a great time with all of the minigame
// objects: throw them around or try to trick shot random things like the trash cans, which have an Easter egg of
// fireworks"; "when they are still on the ground for 1 second, they return to the original spot").
//  - TOYS: pick up any booth's ball, ring, bag or dart and simply walk away with it: it stays in your hand as a toy.
//    Throw it anywhere: at the scenery, at the visitors (they go flying), at your friends. Anything a toy hits on the
//    way is real physics. Once it has lain still for a second it pops back to its booth's tray with a sparkle. Toys
//    lying about can be picked up again.
//  - TRASH CANS round the fair: land a toy in one and the can shoots off a little fireworks show (and 2 tickets, once a
//    can every 20 s). Each world paints its cans its own way.
//  - A toy thrown hard that hits someone's head knocks them over (the funny fall in main.js knockdown), but never while
//    they're playing a booth.
import { THREE, V3, Q, HEADLESS, clamp } from '../core/util.js';
import { Kit } from '../core/kit.js';
import { GRAB_R } from '../booths/base.js';

export const TOY = { STILL: 1.0, STILL_SPEED: 0.12, CAN_R: 0.26, CAN_H: 0.82, CAN_COOL: 20, CAN_TICKETS: 2, HEAD_R: 0.2, HEAD_SPEED: 3.2 };

export class Toys {
  constructor(game) {
    this.game = game;
    this.list = new Set();
    this.cans = [];
    this._cans();
  }
  // Called when free play ends with the item still in your hand (or in the air): it's yours to play with now.
  adopt(it) {
    if (!it || it.toy) return;
    it.toy = true; it.toyStill = 0; it.toyBy = 'me';
    if (it.state === 'done') it.state = 'flying';
    this.list.add(it);
  }
  drop(it, home = true) {
    if (!it?.toy) return;
    it.toy = false; this.list.delete(it);
    if (it.hand) { it.hand.held = null; it.hand.holdBtn = null; it.hand = null; }
    if (home && it.booth && !it.booth._disposed) { const from = it.position.clone(); it.booth.toTray(it); this.game.fx?.burst?.('sparkle', from, null, 0.5); this.game.fx?.burst?.('sparkle', it.position.clone(), null, 0.4); }
  }
  update(dt) {
    const g = this.game, now = g.input.time, phys = g.phys;
    const turn = g.round?.state === 'playing' ? g.round.booth : null, playing = !!(turn && (turn.state === 'play' || turn.state === 'wrap'));
    // pick a loose toy up again (not while playing a booth: your hands belong to the game then)
    if (!playing && !g.riding && !g.driving) for (const h of g.input.hands) {
      if (!h.connected || h.held || h.grabbingNpc || !(h.down('grip') || h.down('trigger')) || g.ui?.wants?.(h)) continue;
      let best = null, bd = GRAB_R + 0.04;
      for (const it of this.list) if (it.state === 'flying' || it.state === 'done') { const d = it.position.distanceTo(h.holdPoint()) - (it.radius || 0) * 0.5; if (d < bd) { bd = d; best = it; } }
      if (best) { best.grab(h, h.down('grip') ? 'grip' : 'trigger'); g.audio?.play('pick', { pos: best.position }); }
    }
    for (const it of [...this.list]) {
      if (!it.booth || it.booth._disposed || !g.booths?.includes(it.booth)) { this.list.delete(it); it.toy = false; continue; }
      if (it.booth.state === 'play' || it.booth.state === 'wrap') { this.drop(it, false); continue; }   // its booth started a turn: the base has it back
      it.frame(dt, phys.time, phys.acc);
      it.obj.visible = true;   // carried away from its booth: stay drawn
      if ((it.state === 'held' || it.state === 'fetch') && it.hand) {
        if (it.state === 'held' && it.hand.up(it.hand.holdBtn)) { const h = it.hand; it.release(now, 'off', null); it.toyStill = 0; it.toyFrom = now; it.toyPrev = it.position.clone(); h.pulse(0.2, 20); }
        continue;
      }
      if (it.state === 'rest') { this.list.delete(it); it.toy = false; continue; }
      // in the air or lying about
      const v = it.body.linvel ? it.body.linvel() : { x: 0, y: 0, z: 0 }, vel = new V3(v.x, v.y, v.z), sp = vel.length(), p = it.position;
      if (sp > 2.5) g.visitors?.hitBy(p, vel, it.body.mass?.() || 0.15);
      if (sp > TOY.HEAD_SPEED && now - (it.toyFrom || 0) > 0.6) {
        const head = g.rig.head();
        if (p.distanceTo(head) < TOY.HEAD_R && !playing && !g.knocked) { g.knockdown?.(vel.clone().normalize()); it.body.setLinvel({ x: -v.x * 0.3, y: 1.5, z: -v.z * 0.3 }, true); }
      }
      this._canCheck(it, p, vel);
      it.toyStill = (it.body.isSleeping() || sp < TOY.STILL_SPEED) ? (it.toyStill || 0) + dt : 0;
      if (it.toyStill > TOY.STILL || p.y < -4) this.drop(it, true);
    }
    for (const c of this.cans) if (c.cool > 0) c.cool -= dt;
  }

  // ------------------------------------------------------------------ trash cans
  _cans() {
    const g = this.game, f = g.fair; if (!f) return;
    const st = g.theme.style, p = f.pal;
    const look = { mars: [0xd8dcdf, p.gold], europa: [p.stone ?? 0x9a9a9a, 0x6a8a7a], titan: [0x7a5a3a, p.gold], gothic: [0x2a2a30, 0x8a6a3a] }[st] || [0x4f8a5a, 0xe8e2cf];
    const spots = [new V3(3.9, 0, -4.4), new V3(-3.9, 0, -4.4)];
    for (const d of f.plan?.districts || []) { const side = new V3(-Math.cos(d.yaw), 0, Math.sin(d.yaw)); spots.push(d.entrance.clone().addScaledVector(side, 3.3)); }
    const k = new Kit(g, f.root, null);
    for (const at of spots) {
      if (g.walkable?.(at) === false) continue;
      const R = TOY.CAN_R + 0.04, H = TOY.CAN_H;
      k.cyl(R, R * 0.92, 0.04, [at.x, 0.02, at.z], look[0], { seg: 16, collide: true, mat: 'metal' });
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.box(0.17, H, 0.025, [at.x + Math.sin(a) * R, H / 2, at.z + Math.cos(a) * R], i % 2 ? look[0] : look[1], { rot: [0, a, 0], collide: true, mat: 'tin' }); }
      k.torus(R + 0.01, 0.022, [at.x, H, at.z], look[1], { rot: [Math.PI / 2, 0, 0], seg: 20 });
      this.cans.push({ at, cool: 0 });
    }
    k.commit();
  }
  _canCheck(it, p, vel) {
    for (const c of this.cans) {
      if (p.y > TOY.CAN_H - 0.05 || p.y < 0.03 || Math.hypot(p.x - c.at.x, p.z - c.at.z) > TOY.CAN_R - 0.02) continue;
      if (it.inCan === c) return; it.inCan = c;
      this.fireworks(c.at.clone().add(new V3(0, TOY.CAN_H, 0)));
      const g = this.game;
      if (c.cool <= 0) { c.cool = TOY.CAN_COOL; g.awardTickets?.(g.activePlayer, TOY.CAN_TICKETS, 'Trick shot!', c.at.clone().add(new V3(0, 1.6, 0))); }
      else g.fx?.popup?.('Trick shot!', c.at.clone().add(new V3(0, 1.4, 0)), g.activePlayer, { size: 0.3 });
      return;
    }
    it.inCan = null;
  }
  // A little show from the can: three rockets whistle up and burst high over it.
  fireworks(at) {
    const g = this.game, fx = g.fx; if (!fx?.add) return;
    const cols = ['#ffd166', '#ff7aa2', '#7fd8ff', '#b4f08a', '#c9a0ff', '#ffffff'];
    g.audio?.play('whistle', { pos: at });
    for (let n = 0; n < 3; n++) {
      const top = at.clone().add(new V3((Math.random() - 0.5) * 3, 7 + n * 1.6 + Math.random() * 2, (Math.random() - 0.5) * 3)), t = 0.9 + n * 0.45;
      for (let i = 0; i < 14; i++) { const k = i / 14; fx.add({ pos: at.clone().lerp(top, k * 0.15), vel: top.clone().sub(at).multiplyScalar(1 / t), life: t * (1 - k * 0.15), size: 0.05, color: '#ffe0a0', shape: 'dot', drag: 0, flicker: 0.5, fade: 0.3 }); }
      g.later?.(t + n * 0.05, () => {
        g.audio?.play('pop', { pos: top, strength: 1 });
        const c1 = cols[(n * 2) % cols.length], c2 = cols[(n * 2 + 3) % cols.length];
        for (let i = 0; i < 90; i++) { const d = new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); fx.add({ pos: top.clone(), vel: d.multiplyScalar(3.2 + Math.random() * 1.2), life: 1.4 + Math.random() * 0.6, size: 0.09, color: i % 2 ? c1 : c2, shape: i % 5 ? 'dot' : 'star', grav: 1.6, drag: 1.3, flicker: 0.6 }); }
      });
    }
  }
  dispose() { for (const it of this.list) this.drop(it, false); }
}

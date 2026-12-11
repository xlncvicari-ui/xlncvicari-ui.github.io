// The wrist menu (2026-12-11, the owner asked for it; the look-at-your-wrist gesture is borrowed from Kinling Clash's
// js/game/wrist.js, copied and changed here, that game untouched). A small glowing lantern charm sits on your left wrist.
// Turn the wrist toward you and look at it, like checking a watch, and a little menu opens above it; point at it with the
// other hand and pull the trigger. Look away and it closes. On a PC, Tab opens and closes it.
//   Go        welcome board, prize shop, fly / land, up to the clouds, ride the Ferris wheel
//   Settings  motion games (thrill rides in rounds), bets, lucky bounces, weather, music
import { THREE, V3, Q, FONT, HEADLESS } from '../core/util.js';
import { Panel, MENU, btn, panelBg } from '../core/ui.js';

export const WRIST = { OPEN_AFTER: 0.3, CLOSE_AFTER: 0.8, MAX_DIST: 0.7, LOOK_DEG: 34, FACE_DOT: 0.5 };

export class Wrist {
  constructor(game) {
    this.g = game; this.open = false; this.tab = 'go'; this.hold = 0; this.away = 0;
    if (HEADLESS) return;
    this.panel = game.ui.add(new Panel(game.ui, 0.34, 0.3, (x, pn) => this.draw(x, pn), { px: 1700 }));
    this.panel.show(false); game.scene.add(this.panel.mesh);
    const g = new THREE.CylinderGeometry(0.012, 0.014, 0.02, 8);
    this.watchMat = new THREE.MeshBasicMaterial({ color: 0xffc46a, transparent: true, opacity: 0.8 });
    this.watch = new THREE.Mesh(g, this.watchMat); this.watch.visible = false; game.scene.add(this.watch);
    this.pos = new V3();
  }
  get hand() { return this.g.input.hands[0]; }
  toggle() { this.open ? this.close() : this.show(); }
  show() { if (HEADLESS) return; this.open = true; this.away = 0; this.panel.show(true); this.panel.redraw(); this.g.audio?.play('ui'); if (!this.g.renderer.xr.isPresenting) this._desk(); }
  close() { if (HEADLESS) return; this.open = false; this.panel.show(false); this.hand.uiOff = false; }
  _desk() { const cam = this.g.rig.camera; this.panel.mesh.position.copy(cam.localToWorld(new V3(-0.12, -0.12, -0.55))); this.panel.mesh.quaternion.copy(cam.getWorldQuaternion(new Q())); }
  update(dt) {
    if (HEADLESS) return;
    const g = this.g, xr = g.renderer.xr.isPresenting, h = this.hand;
    h.uiOff = false;
    this.watch.visible = xr && h.connected && !g.driving;
    if (!xr) { if (this.open) this._desk(); return; }
    if (!h.connected || g.driving) { if (this.open) this.close(); return; }
    this.watch.position.copy(new V3(0, 0.012, 0.075).applyQuaternion(h.quat).add(h.pos)); this.watch.quaternion.copy(h.quat);
    const cam = g.rig.camera, head = cam.getWorldPosition(new V3()), fwd = new V3(0, 0, -1).applyQuaternion(cam.getWorldQuaternion(new Q()));
    const to = this.watch.position.clone().sub(head), dist = to.length(); to.normalize();
    const look = fwd.dot(to) > Math.cos(WRIST.LOOK_DEG * Math.PI / 180), facing = Math.abs(new V3(1, 0, 0).applyQuaternion(h.quat).dot(to)) > WRIST.FACE_DOT;
    const gesture = dist < WRIST.MAX_DIST && look && facing && !h.held;
    if (!this.open) {
      this.hold = gesture ? this.hold + dt : 0;
      const k = Math.min(1, this.hold / WRIST.OPEN_AFTER); this.watchMat.opacity = 0.6 + k * 0.4; this.watch.scale.setScalar(1 + k * 0.5);
      if (this.hold >= WRIST.OPEN_AFTER) { this.hold = 0; this.show(); h.pulse(0.25, 30); }
      return;
    }
    h.uiOff = true;   // the wrist hand doesn't point at its own menu
    const atMenu = fwd.dot(this.panel.mesh.position.clone().sub(head).normalize()) > Math.cos(40 * Math.PI / 180);
    this.away = gesture || atMenu ? 0 : this.away + dt;
    if (this.away > WRIST.CLOSE_AFTER || dist > 0.9) { this.close(); return; }
    const want = this.watch.position.clone().addScaledVector(to, -0.05).add(new V3(0, 0.16, 0));
    if (this.pos.lengthSq() === 0 || this.pos.distanceTo(want) > 0.3) this.pos.copy(want);
    this.pos.lerp(want, 1 - Math.exp(-dt * 12));
    this.panel.mesh.position.copy(this.pos); this.panel.mesh.lookAt(head);
  }
  draw(x, pn) {
    const g = this.g, W = pn.cw, H = pn.ch, M = MENU, p = g.activePlayer, gl = g.profiles.global;
    panelBg(x, pn, M.gold);
    const tab = (id, label, i) => btn(x, pn, 'wt' + id, label, 20 + i * (W - 40) / 2, 18, (W - 40) / 2 - 10, 62, () => { this.tab = id; pn.redraw(); }, { on: this.tab === id, size: 0.42, color: M.gold });
    tab('go', 'Go', 0); tab('set', 'Settings', 1);
    const b = (id, label, y, fn, o = {}) => btn(x, pn, id, label, 24, y, W - 48, 64, () => { fn(); pn.redraw(); }, { size: 0.38, ...o });
    if (this.tab === 'go') {
      const inRound = g.round?.state === 'playing' && !g.round.free;
      b('wboard', 'Welcome board', 96, () => { this.close(); g.goHome(); }, { enabled: !inRound });
      b('wshop', 'Prize shop', 170, () => { this.close(); g.goShop(); }, { enabled: !inRound, color: M.lilac });
      b('wfly', g.rig.flyMode ? 'Land' : 'Fly', 244, () => g.rig.setFly(!g.rig.flyMode), { enabled: g.rig.walk && !inRound && !g.riding, color: M.teal });
      b('wsky', 'Up to the clouds', 318, () => { this.close(); g.skyboard?.toggle(true); }, { color: M.gold });
      b('wwheel', 'Ride the Ferris wheel', 392, () => { this.close(); g.rideWheel(); }, { enabled: !inRound && !g.riding });
      x.fillStyle = M.muted; x.font = `500 26px ${FONT}`; x.textAlign = 'center'; x.fillText(`${p?.tickets ?? 0} tickets`, W / 2, H - 22);
    } else {
      const toggle = (id, label, y, on, set) => { x.fillStyle = M.text; x.font = `500 30px ${FONT}`; x.textAlign = 'left'; x.fillText(label, 26, y + 34); btn(x, pn, id, on ? 'On' : 'Off', W - 170, y, 146, 60, () => { set(!on); g.profiles.save(); g.applySettings?.(); pn.redraw(); }, { on, size: 0.4, color: M.teal }); };
      toggle('smot', 'Motion games in rounds', 96, p?.settings.motion === 'on', v => p.settings.motion = v ? 'on' : 'off');
      toggle('swag', 'Bets', 164, p?.settings.wager !== 'off', v => p.settings.wager = v ? 'on' : 'off');
      toggle('sluck', 'Lucky bounces', 232, gl.lucky !== false, v => gl.lucky = v);
      toggle('swea', 'Weather', 300, gl.weather !== false, v => gl.weather = v);
      x.fillStyle = M.text; x.font = `500 30px ${FONT}`; x.textAlign = 'left'; x.fillText('Music', 26, 402);
      btn(x, pn, 'wm-', '–', W - 290, 368, 80, 60, () => { g.setMusic(gl.music - 0.1); pn.redraw(); }, { size: 0.5 });
      btn(x, pn, 'wm+', '+', W - 104, 368, 80, 60, () => { g.setMusic(gl.music + 0.1); pn.redraw(); }, { size: 0.5 });
      x.textAlign = 'center'; x.font = `700 30px ${FONT}`; x.fillText(Math.round(gl.music * 100) + '%', W - 158, 402);
      x.fillStyle = M.muted; x.font = `500 22px ${FONT}`; x.fillText('Motion games move you: skip them if you feel queasy.', W / 2, H - 18);
    }
  }
}

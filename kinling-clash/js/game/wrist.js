// The wrist menu. A small glowing charm sits on your left wrist (or right: Settings). Turn your wrist toward your face
// and look at it, like checking a watch, and a menu opens above it. Point at it with your other hand and pull the trigger.
// Look away and it closes. On a PC, Tab opens and closes it.
//   Quick     home, places, give up / walk away, stand at the table (VR) or move the board (mixed reality), table height
//   Look      your team color, glove style, emblem, coach name (a keyboard opens right on the menu)
//   Settings  sound, which wrist, table height
//   Account   your coach card, switch coach, and the Meta account: what this game can and can't get from it
// Other screens can borrow the keyboard: game.wrist.editText({ title, value, onDone }) (the satchel uses it for nicknames).
import { THREE, V3, Q, rrect, FONT, clamp } from '../core/util.js';
import { Panel, MENU, btn } from '../core/ui.js';
import { SPECIES } from '../data/roster.js';
import { GLOVES, EMBLEMS, TEAM_COLORS, drawEmblem } from './look.js';

export const WRIST = { OPEN_AFTER: 0.3, CLOSE_AFTER: 0.8, MAX_DIST: 0.7, LOOK_DEG: 34, FACE_DOT: 0.5 };
const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

export class Wrist {
  constructor(game) {
    this.g = game; this.open = false; this.tab = 'quick'; this.hold = 0; this.away = 0; this.edit = null;
    this.panel = new Panel(game.ui, 0.36, 0.27, (x, pn) => this.draw(x, pn), { px: 1700 });
    this.panel.show(false);
    game.scene.add(this.panel.mesh); game.ui.add(this.panel);
    // the watch: a little hex charm on the wrist
    const hexG = new THREE.CylinderGeometry(0.013, 0.013, 0.006, 6); hexG.rotateY(Math.PI / 6);
    this.watchMat = new THREE.MeshBasicMaterial({ color: 0x7ad8c8, transparent: true, opacity: 0.85 });
    this.watch = new THREE.Mesh(hexG, this.watchMat); this.watch.visible = false;
    game.scene.add(this.watch);
    this.pos = new V3(); this.tmp = new V3();
  }
  get side() { return this.g.save.settings.wrist === 'right' ? 1 : 0; }
  get hand() { return this.g.input.hands[this.side]; }

  toggle() { this.open ? this.close() : this.show(); }
  show(tab = null) {
    if (tab) this.tab = tab;
    this.open = true; this.away = 0; this.panel.show(true); this.panel.redraw(); this.g.sfx('ui');
    if (!this.g.renderer.xr.isPresenting) this._placeDesktop(true);
  }
  close() { this.open = false; this.edit = null; this.panel.show(false); this.hand.uiOff = false; }
  editText({ title, value = '', max = 16, onDone }) {
    if (/^Coach( \d+)?$/.test(value)) value = '';   // a default name: start fresh instead of making you delete it
    this.edit = { title, value: value.slice(0, max), max, onDone }; this.show();
  }

  update(dt) {
    const g = this.g, xr = g.renderer.xr.isPresenting || g.scripted, h = this.hand;   // scripted: pretend controllers (tests)
    for (const x of g.input.hands) x.uiOff = false;
    this.watch.visible = xr && h.connected;
    if (!xr) { if (this.open) this._placeDesktop(false); return; }
    if (!h.connected) { if (this.open) this.close(); return; }
    // the watch rides on the wrist, just behind the controller
    this.watch.position.copy(new V3(0, 0.012, 0.075).applyQuaternion(h.quat).add(h.pos));
    this.watch.quaternion.copy(h.quat);
    // are you looking at your wrist, with the wrist turned toward you?
    const head = g.camera.getWorldPosition(new V3()), fwd = new V3(0, 0, -1).applyQuaternion(g.camera.getWorldQuaternion(new Q()));
    const toWrist = this.watch.position.clone().sub(head), dist = toWrist.length(); toWrist.normalize();
    const lookAt = fwd.dot(toWrist) > Math.cos(WRIST.LOOK_DEG * Math.PI / 180);
    const side = new V3(1, 0, 0).applyQuaternion(h.quat);                    // the back (or inside) of the wrist
    const facing = Math.abs(side.dot(toWrist)) > WRIST.FACE_DOT;
    const gesture = dist < WRIST.MAX_DIST && lookAt && facing && !h.held;
    if (!this.open) {
      this.hold = gesture ? this.hold + dt : 0;
      this.watchMat.opacity = 0.6 + Math.min(1, this.hold / WRIST.OPEN_AFTER) * 0.4;
      this.watch.scale.setScalar(1 + Math.min(1, this.hold / WRIST.OPEN_AFTER) * 0.5);
      if (this.hold >= WRIST.OPEN_AFTER) { this.hold = 0; this.show(); h.pulse(0.25, 30); }
      return;
    }
    // open: the menu floats above the wrist, turned to your face; the wrist hand doesn't point at it
    h.uiOff = true;
    const lookingAtMenu = fwd.dot(this.panel.mesh.position.clone().sub(head).normalize()) > Math.cos(40 * Math.PI / 180);
    this.away = gesture || lookingAtMenu ? 0 : this.away + dt;
    if (this.away > WRIST.CLOSE_AFTER || dist > 0.9) { this.close(); return; }
    const want = this.watch.position.clone().addScaledVector(toWrist, -0.05).add(new V3(0, 0.15, 0));
    if (this.pos.lengthSq() === 0 || this.pos.distanceTo(want) > 0.3) this.pos.copy(want);
    this.pos.lerp(want, 1 - Math.exp(-dt * 12));
    this.panel.mesh.position.copy(this.pos);
    this.panel.mesh.lookAt(head);
  }
  _placeDesktop(snap) {
    const cam = this.g.camera;
    this.panel.mesh.position.copy(cam.localToWorld(new V3(-0.16, -0.06, -0.55)));
    this.panel.mesh.quaternion.copy(cam.getWorldQuaternion(new Q()));
    void snap;
  }

  // ------------------------------------------------------------------ drawing
  draw(x, pn) {
    const W = pn.cw, H = pn.ch, g = this.g, save = g.save, c = save.coach, s = save.settings;
    x.fillStyle = 'rgba(22,26,40,0.96)'; rrect(x, 0, 0, W, H, 34); x.fill();
    x.lineWidth = 6; x.strokeStyle = c.look.color; rrect(x, 3, 3, W - 6, H - 6, 32); x.stroke();
    x.textBaseline = 'middle';
    const redraw = () => pn.redraw();
    if (this.edit) return this._keys(x, pn);
    // tabs
    const tabs = [['quick', 'Quick'], ['look', 'Look'], ['settings', 'Settings'], ['account', 'Account']];
    tabs.forEach(([id, label], i) => btn(x, pn, 'tab' + id, label, 14 + i * 128, 12, 120, 52, () => { this.tab = id; redraw(); }, { on: this.tab === id, color: c.look.color, size: 0.4 }));
    btn(x, pn, 'close', '✕', W - 64, 12, 52, 52, () => this.close(), { size: 0.5 });
    const top = 80;
    x.textAlign = 'left';
    const label = (t, px, py) => { x.fillStyle = MENU.muted; x.font = `500 20px ${FONT}`; x.fillText(t, px, py); };
    switch (this.tab) {
      case 'quick': {
        const mode = g.mode, inBattle = !!mode?.b, inExplore = !!mode?.wild && !mode?.b;
        btn(x, pn, 'home', 'Home', 14, top, 280, 74, () => { this.close(); g.goHome(); }, { color: MENU.teal, size: 0.36 });
        if (inBattle) btn(x, pn, 'quit', mode.o?.wild ? 'Walk away' : 'Give up', 306, top, 280, 74, () => { this.close(); mode.b.command(0, { type: 'forfeit' }); }, { color: MENU.rose, size: 0.36 });
        else btn(x, pn, 'places', 'Places', 306, top, 280, 74, () => { this.close(); g.goHome({ page: 'places' }); }, { color: MENU.amber, size: 0.36, enabled: !inExplore || true });
        if (g.xrKind === 'mr') btn(x, pn, 'place', 'Move the board', 14, top + 88, 280, 74, () => { this.close(); g.startPlacing(); }, { size: 0.34 });
        else btn(x, pn, 'recenter', 'Stand at the table', 14, top + 88, 280, 74, () => { g.recenter(); this.close(); }, { size: 0.34, enabled: g.xrKind === 'vr' });
        this._lift(x, pn, 306, top + 88);
        label(`${c.name} · ${c.glints} glints · charms ${c.charms.bond}/${c.charms.kindred}/${c.charms.star}`, 18, top + 196);
        label(`Look at your ${s.wrist} wrist to open this. Point with your other hand.`, 18, top + 228);
        break;
      }
      case 'look': {
        label('Team color', 18, top + 12);
        TEAM_COLORS.forEach((col, i) => {
          const bx = 18 + i * 56, by = top + 30, on = c.look.color === col;
          const hover = pn.button('col' + i, bx, by, 48, 48, () => this._setLook({ color: col }));
          x.fillStyle = col; rrect(x, bx, by, 48, 48, 12); x.fill();
          if (on || hover) { x.lineWidth = on ? 6 : 3; x.strokeStyle = '#ffffff'; rrect(x, bx - 3, by - 3, 54, 54, 14); x.stroke(); }
        });
        label('Gloves', 18, top + 104);
        Object.entries(GLOVES).forEach(([id, gl], i) => btn(x, pn, 'gl' + id, gl.name, 18 + i * 112, top + 120, 104, 52, () => this._setLook({ glove: id }), { on: c.look.glove === id, color: c.look.color, size: 0.3 }));
        label('Emblem', 18, top + 192);
        EMBLEMS.forEach((em, i) => {
          const bx = 18 + i * 62, by = top + 208, on = c.look.emblem === em;
          const hover = pn.button('em' + em, bx, by, 54, 54, () => this._setLook({ emblem: em }));
          x.fillStyle = on ? '#33405e' : hover ? '#2c3550' : '#252d42'; rrect(x, bx, by, 54, 54, 12); x.fill();
          if (on) { x.lineWidth = 4; x.strokeStyle = c.look.color; rrect(x, bx, by, 54, 54, 12); x.stroke(); }
          x.save(); x.translate(bx + 27, by + 27); drawEmblem(x, em, 17, on ? c.look.color : '#c8c8d8'); x.restore();
        });
        btn(x, pn, 'name', `Coach name: ${c.name}  ✎`, 18, top + 278, W - 36, 56, () => this.editText({ title: 'Coach name', value: c.name, onDone: v => { if (v.trim()) { c.name = v.trim(); save.save(); g.mode?.panel?.redraw?.(); } } }), { size: 0.34 });
        break;
      }
      case 'settings': {
        const v = Math.round((s.sfx ?? 0.9) * 10);
        label(`Sound ${v * 10}%`, 18, top + 30);
        btn(x, pn, 'sd', '−', 200, top + 4, 70, 56, () => { s.sfx = clamp((v - 1) / 10, 0, 1); g.audio.setVolume('sfx', s.sfx); save.save(); redraw(); }, { size: 0.5 });
        btn(x, pn, 'su', '+', 280, top + 4, 70, 56, () => { s.sfx = clamp((v + 1) / 10, 0, 1); g.audio.setVolume('sfx', s.sfx); save.save(); g.sfx('ui'); redraw(); }, { size: 0.5 });
        label('Wrist menu on', 18, top + 100);
        btn(x, pn, 'wl', 'Left wrist', 200, top + 74, 170, 56, () => { s.wrist = 'left'; save.save(); redraw(); }, { on: s.wrist !== 'right', color: c.look.color, size: 0.34 });
        btn(x, pn, 'wr', 'Right wrist', 380, top + 74, 170, 56, () => { s.wrist = 'right'; save.save(); this.close(); }, { on: s.wrist === 'right', color: c.look.color, size: 0.34 });
        label('Table height', 18, top + 170);
        this._lift(x, pn, 200, top + 140);
        label('Coaches and the full menus are on the board at home.', 18, top + 232);
        break;
      }
      case 'account': {
        // coach card
        x.fillStyle = '#252d42'; rrect(x, 14, top, W - 28, 112, 20); x.fill();
        x.save(); x.translate(70, top + 56); drawEmblem(x, c.look.emblem, 34, c.look.color); x.restore();
        x.fillStyle = MENU.text; x.font = `700 34px ${FONT}`; x.fillText(c.name, 124, top + 34);
        x.fillStyle = MENU.muted; x.font = `500 20px ${FONT}`;
        x.fillText(`${c.record.wins} wins · ${c.record.losses} losses · ${Object.keys(c.caught).length} / ${SPECIES.length} kinds caught · ${c.kin.length} kinlings`, 124, top + 76);
        const coaches = save.data.coaches;
        btn(x, pn, 'swc', coaches.length > 1 ? 'Next coach' : 'Only coach', W - 214, top + 24, 186, 60, () => {
          save.setActive((save.data.active + 1) % coaches.length); g.applyLook(); g.goHome(); redraw();
        }, { enabled: coaches.length > 1, size: 0.32 });
        // the Meta account
        x.fillStyle = MENU.text; x.font = `700 22px ${FONT}`; x.fillText('Meta account', 18, top + 136);
        x.font = `500 18px ${FONT}`;
        const a = g.account;
        const lines = [
          [a.storePurchases ? 'Store purchases: ready (Meta Horizon Store).' : 'Store purchases: switch on once the game is in the Horizon Store.', a.storePurchases],
          ['Signing in with your Meta account: Meta doesn\'t offer it to web games yet.', false],
          ['Saves stay on this headset. Online play will bring a sign-in of our own.', null],
        ];
        lines.forEach(([t, ok], i) => { x.fillStyle = ok ? '#8af09a' : ok === false ? '#e8c46a' : MENU.muted; x.fillText(t, 18, top + 168 + i * 28); });
        break;
      }
    }
  }
  _lift(x, pn, bx, by) {
    const s = this.g.save.settings, g = this.g;
    btn(x, pn, 'ld', 'Table −2 cm', bx, by, 136, 74, () => { s.tableLift = clamp((s.tableLift || 0) - 0.02, -0.3, 0.3); g.applyTableLift(); g.save.save(); pn.redraw(); }, { size: 0.26 });
    btn(x, pn, 'lu', 'Table +2 cm', bx + 144, by, 136, 74, () => { s.tableLift = clamp((s.tableLift || 0) + 0.02, -0.3, 0.3); g.applyTableLift(); g.save.save(); pn.redraw(); }, { size: 0.26, sub: `${Math.round((s.tableLift || 0) * 100)} cm` });
  }
  _setLook(part) { const c = this.g.save.coach; Object.assign(c.look, part); this.g.save.save(); this.g.applyLook(); this.panel.redraw(); }

  // ------------------------------------------------------------------ the keyboard
  _keys(x, pn) {
    const W = pn.cw, E = this.edit, c = this.g.save.coach;
    x.textAlign = 'left'; x.fillStyle = MENU.muted; x.font = `500 20px ${FONT}`; x.fillText(E.title, 18, 30);
    x.fillStyle = '#1b2131'; rrect(x, 14, 48, W - 28, 60, 14); x.fill();
    x.fillStyle = MENU.text; x.font = `700 32px ${FONT}`; x.fillText(E.value + (Math.floor(performance.now() / 500) % 2 ? '|' : ' '), 28, 79);
    const kw = 54, gap = 4;
    ROWS.forEach((row, r) => {
      const x0 = (W - row.length * (kw + gap)) / 2;
      [...row].forEach((ch, i) => btn(x, pn, 'k' + ch, E.value.length ? ch.toLowerCase() : ch, x0 + i * (kw + gap), 120 + r * 64, kw, 58, () => { if (E.value.length < E.max) E.value += E.value.length ? ch.toLowerCase() : ch; pn.redraw(); }, { size: 0.5 }));
    });
    btn(x, pn, 'kspace', 'space', 100, 316, 250, 58, () => { if (E.value.length < E.max && E.value.length) E.value += ' '; pn.redraw(); }, { size: 0.36 });
    btn(x, pn, 'kback', '⌫', 360, 316, 90, 58, () => { E.value = E.value.slice(0, -1); pn.redraw(); }, { size: 0.5 });
    btn(x, pn, 'kcancel', 'Cancel', 14, 316, 80, 58, () => { this.edit = null; pn.redraw(); }, { size: 0.3 });
    btn(x, pn, 'kdone', 'Done', 460, 316, W - 474, 58, () => { const e = this.edit; this.edit = null; e.onDone?.(e.value); this.g.sfx('ui'); pn.redraw(); }, { on: true, color: c.look.color, size: 0.4 });
  }
  dispose() { this.g.ui.remove(this.panel); this.g.scene.remove(this.watch); }
}

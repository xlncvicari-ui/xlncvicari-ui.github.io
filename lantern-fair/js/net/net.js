// Playing together online: a private room of up to 8 headsets joined by a 4-letter code (server/rooms.mjs).
// Everyone sees everyone: a head with their hat, a body in their shirt, mitten hands, their name card, their pet, and
// their pointer (cursor shape, color, trail) whenever they point. In a room round the players take turns at each booth;
// the others stand beside the counter and watch the throw happen live (the player's headset sends the booth's moving
// parts 15 times a second), with the same popups and celebrations.
// Online names come from word lists by default (safer for kids); nothing is stored on the server.
import { THREE, V3, Q, HEADLESS, makeCanvas } from '../core/util.js';
import { headGeometry, bodyGeometry, petGeometry, BY_ID } from '../game/cosmetics.js';
import { drawCard } from '../core/ui.js';
import { cursorTexture } from '../core/pointer.js';
import { NAME_A, NAME_B } from '../game/data.js';

const RATE = 1 / 15;
const r3 = v => Math.round(v * 1000) / 1000;
const pack = (p, q) => [r3(p.x), r3(p.y), r3(p.z), r3(q.x), r3(q.y), r3(q.z), r3(q.w)];

export function onlineName(p) {
  if (!p.onlineName) { const r = Math.random; p.onlineName = `${NAME_A[Math.floor(r() * NAME_A.length)]} ${NAME_B[Math.floor(r() * NAME_B.length)]}`; }
  return p.onlineName;
}

class Avatar {
  constructor(game, info) {
    this.game = game; this.info = info;
    this.g = new THREE.Group(); game.scene.add(this.g);
    this.mat = new THREE.MeshLambertMaterial({ color: info.color || '#ffd166' });
    this.hands = [0, 1].map(i => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8).scale(1, 0.7, 1.35), this.mat); this.g.add(m); m.visible = false; return m; });
    this.head = new THREE.Mesh(new THREE.BufferGeometry(), game.material(0, 'vertex')); this.g.add(this.head);
    this.body = new THREE.Mesh(new THREE.BufferGeometry(), game.material(0, 'vertex')); this.g.add(this.body);
    this.card = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, fog: false })); this.card.scale.set(0.5, 0.15, 1); this.g.add(this.card);
    this.lines = [0, 1].map(() => { const l = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)), new THREE.LineBasicMaterial({ color: info.color, transparent: true, opacity: 0.6 })); l.frustumCulled = false; l.visible = false; this.g.add(l); return l; });
    this.curs = [0, 1].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, fog: false })); s.visible = false; s.renderOrder = 60; this.g.add(s); return s; });
    this.pet = null;
    this.t = { h: null, l: null, r: null, pl: null, pr: null };   // targets (latest pose)
    this.c = { h: [new V3(), new Q()], l: [new V3(), new Q()], r: [new V3(), new Q()] };
    this.setInfo(info);
  }
  setInfo(info) {
    this.info = { ...this.info, ...info };
    const I = this.info;
    this.mat.color.set(I.color || '#ffd166');
    this.head.geometry.dispose(); this.head.geometry = headGeometry(I.look, I.skin || undefined);
    this.body.geometry.dispose(); this.body.geometry = bodyGeometry(I.look);
    for (const l of this.lines) l.material.color.set(I.color);
    // name card
    const c = makeCanvas(400, 120), x = c.getContext('2d');
    drawCard(x, { name: I.name, look: I.look }, 4, 4, 392, 112, I.title || '');
    this.card.material.map?.dispose(); this.card.material.map = new THREE.CanvasTexture(c); this.card.material.map.colorSpace = THREE.SRGBColorSpace; this.card.material.needsUpdate = true;
    // pointer cursor in their style
    const tex = cursorTexture((BY_ID[I.look?.cursor] || BY_ID['cur-dot']).shape, I.color);
    for (const s of this.curs) { s.material.map = tex; s.material.needsUpdate = true; }
    if (this.pet) { this.g.remove(this.pet); this.pet.geometry.dispose(); this.pet = null; }
    const pg = petGeometry(I.look?.pet);
    if (pg) { this.pet = new THREE.Mesh(pg, this.game.material(0, 'vertex')); this.pet.scale.setScalar(1.4); this.g.add(this.pet); }
  }
  pose(m) {
    const u = a => a ? [new V3(a[0], a[1], a[2]), new Q(a[3], a[4], a[5], a[6])] : null;
    const first = !this.t.h;
    this.t.h = u(m.h); this.t.l = u(m.l); this.t.r = u(m.r);
    this.t.pl = m.pl ? new V3(...m.pl) : null; this.t.pr = m.pr ? new V3(...m.pr) : null;
    if (first && this.t.h) { this.c.h[0].copy(this.t.h[0]); this.c.h[1].copy(this.t.h[1]); }
  }
  update(dt) {
    const k = 1 - Math.exp(-dt * 14);
    for (const key of ['h', 'l', 'r']) { const t = this.t[key]; if (t) { this.c[key][0].lerp(t[0], k); this.c[key][1].slerp(t[1], k); } }
    const [hp, hq] = this.c.h;
    this.head.position.copy(hp); this.head.quaternion.copy(hq);
    const yaw = new THREE.Euler().setFromQuaternion(hq, 'YXZ').y;
    this.body.position.copy(hp); this.body.rotation.set(0, yaw, 0);
    this.card.position.copy(hp).add(new V3(0, 0.34, 0));
    if (this.pet) { const side = new V3(Math.cos(yaw), 0, -Math.sin(yaw)); this.pet.position.copy(hp).addScaledVector(side, -0.55); this.pet.position.y = Math.max(0.05, hp.y - 1.2); this.pet.rotation.y = yaw; }
    ['l', 'r'].forEach((key, i) => {
      const t = this.t[key], m = this.hands[i]; m.visible = !!t;
      if (t) { m.position.copy(this.c[key][0]); m.quaternion.copy(this.c[key][1]); }
      const pt = this.t['p' + key], L = this.lines[i], C = this.curs[i];
      L.visible = C.visible = !!(pt && t);
      if (pt && t) {
        const a = L.geometry.attributes.position; a.setXYZ(0, m.position.x, m.position.y, m.position.z); a.setXYZ(1, pt.x, pt.y, pt.z); a.needsUpdate = true;
        C.position.copy(pt); const s = 0.05 + pt.distanceTo(m.position) * 0.012; C.scale.set(s, s, 1);
      }
    });
  }
  dispose() { this.game.scene.remove(this.g); }
}

export class Net {
  constructor(game) {
    this.game = game; this.ws = null; this.id = null; this.room = null; this.host = null;
    this.members = new Map();      // id -> { info, avatar }
    this.status = 'offline'; this.err = ''; this.t = 0; this.syncT = 0;
    this.remoteBooth = null;       // the booth someone else is playing (we mirror its moving parts)
  }
  get online() { return this.status === 'in-room'; }
  get isHost() { return this.online && this.host === this.id; }
  url() { return this.game.profiles.global.netUrl || `ws://${location.hostname || 'localhost'}:8791`; }

  connect(roomCode = '') {
    if (HEADLESS) return;
    this.leave();
    this.status = 'connecting'; this.err = ''; this._redraw();
    let ws;
    try { ws = new WebSocket(this.url()); } catch (e) { this.status = 'offline'; this.err = 'Could not reach the room server'; this._redraw(); return; }
    this.ws = ws;
    const timer = setTimeout(() => { if (this.status === 'connecting') { ws.close(); this.status = 'offline'; this.err = 'The room server did not answer'; this._redraw(); } }, 5000);
    ws.onopen = () => { clearTimeout(timer); const p = this.game.activePlayer; ws.send(JSON.stringify({ t: 'join', room: roomCode, name: onlineName(p), look: p.look, color: p.color, skin: p.skin })); this.game.profiles.save(); };
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } this.onMessage(m); };
    ws.onclose = () => { clearTimeout(timer); if (this.ws === ws) { this._clear(); this.status = 'offline'; this._redraw(); } };
    ws.onerror = () => { this.err = 'Could not reach the room server'; };
  }
  leave() { if (this.ws) { const w = this.ws; this.ws = null; try { w.close(); } catch { } } this._clear(); this.status = 'offline'; }
  _clear() { for (const m of this.members.values()) m.avatar?.dispose(); this.members.clear(); this.room = null; this.id = null; this.remoteBooth = null; }
  send(t, data = {}) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ t, ...data })); }
  _redraw() { this.game.menus?.board?.redraw(); }
  _add(m) {
    if (this.members.has(m.id)) return;
    this.members.set(m.id, { info: m, avatar: HEADLESS ? null : new Avatar(this.game, m) });
  }

  onMessage(m) {
    const g = this.game;
    switch (m.t) {
      case 'joined': this.id = m.id; this.room = m.room; this.host = m.host; this.status = 'in-room'; for (const x of m.members) this._add(x); this._redraw(); g.fx?.say?.(`Room ${m.room}: say the code to your family`, g.rig.head().add(g.rig.forward().multiplyScalar(1.4))); break;
      case 'member': this._add(m); this._redraw(); g.audio?.play('ding'); break;
      case 'left': { const x = this.members.get(m.id); x?.avatar?.dispose(); this.members.delete(m.id); this._redraw(); g.round?.memberLeft?.(m.id); break; }
      case 'host': this.host = m.id; this._redraw(); break;
      case 'error': this.err = m.why; this.status = 'offline'; this._redraw(); break;
      case 'look': { const x = this.members.get(m.id); if (x) { x.info = { ...x.info, ...m }; x.avatar?.setInfo(m); } break; }
      case 'pose': this.members.get(m.id)?.avatar?.pose(m); break;
      case 'event': g.onNetEvent?.(m); break;
      case 'sync': this._applySync(m); break;
      case 'fx': {
        const pos = new V3(...m.pos), who = this.members.get(m.id)?.info;
        if (m.kind === 'popup') g.fx?.popup?.(m.text, pos, who);
        else if (m.kind === 'ace') { g.fx?.ace?.(pos, who); g.audio?.play('ace', { pos }); }
        else g.fx?.burst?.(m.kind, pos);
        break;
      }
    }
  }

  // Each frame: send my pose 15 times a second, the booth I'm playing (if any), and move everyone's avatar.
  update(dt) {
    for (const m of this.members.values()) m.avatar?.update(dt);
    this._expireRemote();
    if (!this.online) return;
    this.t += dt;
    if (this.t >= RATE) {
      this.t = 0;
      const g = this.game, cam = g.rig.camera;
      const hp = cam.getWorldPosition(new V3()), hq = cam.getWorldQuaternion(new Q());
      const hand = h => h.connected && (g.renderer?.xr?.isPresenting || h.index === 1) ? pack(h.pos, h.quat) : 0;
      const pt = i => { const P = g.pointer?.parts?.[i]; return P?.cur?.visible ? [r3(P.cur.position.x), r3(P.cur.position.y), r3(P.cur.position.z)] : 0; };
      this.send('pose', { h: pack(hp, hq), l: hand(g.input.hands[0]), r: hand(g.input.hands[1]), pl: pt(0), pr: pt(1) });
      // the booth I'm playing: its moving parts, for the others to watch
      // the booth I'm playing (in a room round or in free play): its moving parts, for the others to watch
      const b = g.booths?.find(x => (x.state === 'play' || x.state === 'wrap') && !x.player?.remote);
      if (b) {
        const things = [...b.items, ...b.targets];
        this.send('sync', { b: b.info.id, o: things.map(t => pack(t.obj.position, t.obj.quaternion)) });
      }
    }
  }
  _applySync(m) {
    const b = this.game.fair?.booth(m.b);
    if (!b || b.state === 'play' || b.state === 'wrap') return;   // I'm playing this one myself
    (this.remote ||= new Map()).set(b, performance.now());
    b.remote = true; this.remoteBooth = b;
    const things = [...b.items, ...b.targets];
    m.o.forEach((a, i) => { const t = things[i]; if (!t) return; t.obj.position.set(a[0], a[1], a[2]); t.obj.quaternion.set(a[3], a[4], a[5], a[6]); });
  }
  _endOne(b) { b.remote = false; for (const t of b.targets) t.reset(); for (const it of b.items) b.toTray(it); this.remote?.delete(b); if (this.remoteBooth === b) this.remoteBooth = null; }
  endRemote() { for (const b of [...(this.remote?.keys() || [])]) this._endOne(b); }
  // someone stopped playing a booth (their turn ended, they walked off): put it back after a quiet moment
  _expireRemote() { const now = performance.now(); for (const [b, t] of this.remote || []) if (now - t > 2500 && !(this.game.round?.online && this.game.round.booth === b && this.game.round.player?.remote)) this._endOne(b); }

  // A popup or celebration that should show for everyone in the room.
  fx(kind, pos, text = '') { if (this.online) this.send('fx', { kind, pos: [r3(pos.x), r3(pos.y), r3(pos.z)], text }); }
  shareLook() { const p = this.game.activePlayer; if (this.online) this.send('look', { name: onlineName(p), look: p.look, color: p.color }); }
}

// The kit table (2026-12-10, the owner: "you spawn in and immediately have a table where you pick your desired / earned
// gloves, skins etc., something cool like picking the balls or clubs at the start of a mini golf game"). It stands
// right in front of where you arrive. On it: every ball skin (on little tees), every pair of mitts, and the world's own
// kit: putters on Earth (for the mini golf), kart paints on Mars (for the karts). Touch or squeeze one you own and it's
// yours to use, with a sparkle; the one you're using sits on a gold ring. Ones you haven't got yet are dark, and the
// sign says how to get them (the prize shop's price, or where the lucky ball hides).
import { THREE, V3, HEADLESS, FONT } from '../core/util.js';
import { Kit, merged } from '../core/kit.js';
import { Panel, MENU, panelBg } from '../core/ui.js';
import { CATALOG, BY_ID } from './cosmetics.js';
import { ballMaterial, gloveMaterial } from './skins.js';
import { SPAWN } from './fair.js';

const TOP = 0.86, R = 0.62, PICK_R = 0.1;
const WHERE = { boardwalk: 'Seaside Boardwalk', gothic: 'Moonlit Hollow', clouds: 'Cloud Isles', europa: 'Europa', mars: 'Mars', titan: 'Titan', all: 'every world' };

export class KitTable {
  constructor(game) {
    this.game = game; this.slots = []; this.hover = null; this.msg = '';
    this.at = SPAWN.pos.clone().add(new V3(0, 0, -1.05));
    if (HEADLESS) return;
    const g = game, p = g.theme.pal;
    this.root = new THREE.Group(); this.root.position.copy(this.at); g.scene.add(this.root);
    const k = new Kit(g, this.root, null);
    k.cyl(R, R, 0.05, [0, TOP - 0.025, 0], p.wood, { seg: 32, collide: true });
    k.cyl(R + 0.02, R + 0.02, 0.012, [0, TOP - 0.05, 0], p.trim, { seg: 32 });
    k.cyl(R * 0.92, R * 0.92, 0.006, [0, TOP + 0.003, 0], p.cream ?? 0xf2e8d0, { seg: 32 });
    k.torus(R * 0.92, 0.008, [0, TOP + 0.006, 0], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 40 });
    k.cyl(0.06, 0.09, TOP - 0.05, [0, (TOP - 0.05) / 2, 0], p.post, { seg: 10, collide: true });
    k.cyl(0.32, 0.36, 0.04, [0, 0.02, 0], p.post, { seg: 16 });
    k.commit();
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.006, 6, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd36a }));
    this.root.add(this.ring);
    this.sign = g.ui.add(new Panel(g.ui, 0.9, 0.22, (x, pn) => this._draw(x, pn), { px: 600 }));
    this.sign.mesh.position.set(0, TOP + 0.16, -R - 0.02); this.sign.mesh.rotation.x = -0.35; this.root.add(this.sign.mesh);
    this.build();
  }
  // (Re)lay the table for the active player. Drawn cheaply (2026-12-11: it cost up to 74 draw calls as single parts):
  // every ghost and every tee in one mesh each, an owned ball or pair of mitts as one mesh, a putter or kart as one
  // vertex-painted mesh.
  async build() {
    if (HEADLESS || !this.root) return;
    for (const s of this.slots) this.root.remove(s.mesh);
    for (const m of this.extra || []) { this.root.remove(m); m.geometry.dispose(); }
    this.slots = []; this.extra = [];
    const g = this.game, P = g.activePlayer; if (!P) return;
    const owns = id => BY_ID[id]?.free || g.profiles.owns(P, id);
    // prizes you haven't got yet are pale glass ghosts, so the table reads as 'more to win', not a row of black holes
    const ghostMat = this.ghost ||= new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false });
    const vmat = g.material(0, 'vertex'), ghosts = [], tees = [];
    const ballGeo = () => new THREE.SphereGeometry(0.036, 18, 12), mittGeo = () => new THREE.SphereGeometry(0.045, 14, 10).scale(1, 0.6, 1.35);
    const balls = CATALOG.filter(c => c.cat === 'ball'), mitts = CATALOG.filter(c => c.cat === 'glove');
    // balls on tees round the near edge, mitts inside them
    balls.forEach((c, i) => {
      const a = (i / (balls.length - 1) - 0.5) * Math.PI * 0.95, pos = new V3(Math.sin(a) * 0.5, TOP + 0.05, Math.cos(a) * 0.5);
      tees.push({ geom: new THREE.CylinderGeometry(0.012, 0.006, 0.05, 8), color: 0xf2e8d0, pos: [pos.x, pos.y - 0.03, pos.z] });
      const own = owns(c.id);
      let m;
      if (own) m = new THREE.Mesh(ballGeo(), ballMaterial(c.id) || (this.plainBall ||= new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 60 })));
      else { ghosts.push({ geom: ballGeo(), color: 0xffffff, pos: [pos.x, pos.y, pos.z] }); m = new THREE.Object3D(); }
      m.position.copy(pos);
      this._slot(c, 'ball', m, own);
    });
    mitts.forEach((c, i) => {
      const a = (i / (mitts.length - 1) - 0.5) * Math.PI * 0.8, pos = new V3(Math.sin(a) * 0.3, TOP + 0.03, Math.cos(a) * 0.3);
      const own = owns(c.id), pair = s => ({ geom: mittGeo(), color: 0xffffff, pos: [s * 0.035, 0, 0], rot: [0, s * 0.3, 0] });
      let m;
      if (own) m = new THREE.Mesh(merged([pair(-1), pair(1)]), gloveMaterial(c.id, P.color || '#ffd166'));
      else {
        for (const s of [-1, 1]) { const off = new V3(s * 0.035, 0, 0).applyAxisAngle(new V3(0, 1, 0), a); ghosts.push({ geom: mittGeo(), color: 0xffffff, pos: [pos.x + off.x, pos.y, pos.z + off.z], rot: [0, a + s * 0.3, 0] }); }
        m = new THREE.Object3D();
      }
      m.position.copy(pos); m.rotation.y = a;
      this._slot(c, 'glove', m, own);
    });
    const one = (parts, x, y, z) => { const m = new THREE.Mesh(merged(parts), vmat); m.position.set(x, y, z); return m; };
    for (const [parts, mat] of [[tees, vmat], [ghosts, ghostMat]]) if (parts.length) { const m = new THREE.Mesh(merged(parts), mat); this.root.add(m); this.extra.push(m); }
    // the world's own kit on the far half
    const realm = g.theme.realm || 'earth';
    try {
      if (realm === 'earth') {
        const { PUTTERS } = await import('./minigolf.js');
        (PUTTERS || []).forEach((c, i, all) => {
          const m = one([
            { geom: new THREE.CylinderGeometry(0.006, 0.006, 0.5, 6), color: c.shaft ?? 0xcfd4d8, pos: [0, 0, 0], rot: [Math.PI / 2, 0, 0] },
            { geom: new THREE.BoxGeometry(0.09, 0.025, 0.03), color: c.head ?? 0xb8bec4, pos: [0.03, 0, -0.25], glow: !!c.glow },
            { geom: new THREE.CylinderGeometry(0.011, 0.011, 0.14, 8), color: c.grip ?? 0x2a2a2a, pos: [0, 0, 0.19], rot: [Math.PI / 2, 0, 0] },
          ], (i - (all.length - 1) / 2) * 0.16, TOP + 0.02, -0.25);
          this._slot({ id: c.id, name: c.name, cat: 'putter', free: true }, 'putter', m, true);
        });
      } else if (realm === 'mars') {
        const { KART_PAINTS } = await import('./karts.js');
        (KART_PAINTS || []).forEach((c, i, all) => {
          const parts = [{ geom: new THREE.BoxGeometry(0.08, 0.03, 0.13), color: c.body, pos: [0, 0, 0] }, { geom: new THREE.BoxGeometry(0.082, 0.01, 0.06), color: c.trim, pos: [0, 0.02, 0.02] }];
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push({ geom: new THREE.CylinderGeometry(0.018, 0.018, 0.014, 10), color: 0x222222, pos: [sx * 0.047, -0.008, sz * 0.045], rot: [0, 0, Math.PI / 2] });
          this._slot({ id: c.id, name: c.name, cat: 'kart', free: true }, 'kart', one(parts, (i - (all.length - 1) / 2) * 0.17, TOP + 0.03, -0.3), true);
        });
      }
    } catch { /* that world's kit isn't built */ }
    this._mark();
  }
  _slot(c, kind, mesh, own) { this.root.add(mesh); this.slots.push({ c, kind, mesh, own, pos: () => mesh.getWorldPosition(new V3()) }); }
  _current(kind) { const L = this.game.activePlayer?.look || {}; return { ball: L.ball || 'ball-plain', glove: L.glove || 'glove-plain', putter: L.putter, kart: L.kart }[kind]; }
  _mark() {
    if (!this.ring) return;
    const cur = this.slots.find(s => s.kind === 'ball' && s.c.id === this._current('ball'));
    this.ring.visible = !!cur; if (cur) { this.ring.position.copy(cur.mesh.position); this.ring.position.y = TOP + 0.004; }
    for (const s of this.slots) if (s.kind !== 'ball') { const on = s.c.id === this._current(s.kind) || (!this._current(s.kind) && s === this.slots.find(q => q.kind === s.kind)); s.mesh.position.y = TOP + (on ? 0.06 : 0.03); }
  }
  // Every frame while you're near the table: reach and squeeze (or touch with the trigger) to pick.
  update(dt) {
    if (!this.root || HEADLESS) return;
    const g = this.game, head = g.rig.head();
    if (Math.hypot(head.x - this.at.x, head.z - this.at.z) > 2.2) { this.hover = null; return; }
    if (g.round?.state === 'playing' && !g.round.free) return;
    let hov = null;
    for (const h of g.input.hands) {
      if (!h.connected || h.held) continue;
      let best = null, bd = PICK_R;
      for (const s of this.slots) { const d = s.pos().distanceTo(h.pos); if (d < bd) { bd = d; best = s; } }
      if (!best) continue;
      hov = best;
      if (h.down('grip') || h.down('trigger')) this.pick(best, h);
    }
    for (const s of this.slots) { const want = s === hov ? 1.25 : 1; s.mesh.scale.lerp(new V3(want, want, want), Math.min(1, dt * 10)); }
    if (hov !== this.hover) { this.hover = hov; if (hov) { this.msg = ''; this.game.audio?.play('hover'); } this.sign.redraw(); }
  }
  pick(s, h) {
    const g = this.game, P = g.activePlayer;
    if (!s.own) { this.msg = s.c.found ? `Find it high up in ${WHERE[s.c.found] || 'a world'}` : `Prize shop: ${s.c.price} tickets`; g.audio?.play('nope'); this.sign.redraw(); return; }
    if (s.kind === 'ball' || s.kind === 'glove') g.profiles.wear(P, s.c.id);
    else { P.look[s.kind] = s.c.id; g.profiles.save(); }
    this.msg = `${s.c.name}: yours to use`;
    h?.pulse(0.5, 50); g.audio?.play('buy');
    g.fx?.burst?.('sparkle', s.pos(), null, 0.6);
    g.applyLook?.();
    this._mark(); this.sign.redraw();
  }
  _draw(x, pn) {
    const W = pn.cw, H = pn.ch;
    panelBg(x, pn, MENU.gold);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    const s = this.hover;
    x.fillStyle = MENU.text; x.font = `700 ${Math.round(H * 0.32)}px ${FONT}`;
    x.fillText(s ? s.c.name : 'Pick your kit', W / 2, H * 0.38);
    x.fillStyle = MENU.muted; x.font = `500 ${Math.round(H * 0.24)}px ${FONT}`;
    x.fillText(this.msg || (s ? (s.own ? 'Squeeze to use it' : s.c.found ? 'Not found yet' : `${s.c.price} tickets at the prize shop`) : 'reach out and squeeze one'), W / 2, H * 0.74);
  }
}

// The sky board (2026-12-08, owner: "press a button to see a big sign in the sky with everyone's scores, and a big
// version of me floating in the sky looking down on all the tiny people"). Press X (left controller) and a huge
// scoreboard opens high in the sky in front of you, with a giant you beside it: it copies your head and hands in real
// time like a mirror (raise a hand, it raises a hand; look down at the fair and it looks down too). Press X again to
// close it. Online, everyone in the room sees your giant while your board is open.
import { THREE, V3, Q, HEADLESS, rrect, FONT } from '../core/util.js';
import { Panel, drawName, MENU, panelBg } from '../core/ui.js';
import { Figure } from './avatar.js';

const DIST = 60, UP = 30, W = 30, H = 17;
export const GIANT = 12;

// Pose a giant figure (its group already placed and turned to face the person) as a mirror of someone: their pose in
// their own body frame (origin on the floor under their head, facing yaw), left and right flipped. hands: [left, right].
export function mirrorPose(fig, yaw, head, hq, hands, floor) {
  const inv = new Q().setFromAxisAngle(new V3(0, 1, 0), -yaw), origin = new V3(head.x, floor, head.z);
  const local = (p, q) => {
    const lp = p.clone().sub(origin).applyQuaternion(inv), lq = inv.clone().multiply(q);
    lp.x = -lp.x; lq.set(lq.x, -lq.y, -lq.z, lq.w);
    return [lp, lq];
  };
  const [hp, hql] = local(head, hq);
  const out = [1, 0].map(i => { const h = hands[i]; if (!h?.on) return { on: false }; const [p, q] = local(h.pos, h.quat); return { on: true, pos: p, quat: q }; });
  fig.pose(hp, hql, out, 0);
}

export class SkyBoard {
  constructor(game) {
    this.game = game; this.open = false;
    if (HEADLESS) return;
    this.panel = new Panel(game.ui, W, H, (x, pn) => this._draw(x, pn), { px: 44 });
    // the board is drawn over everything (the Ferris wheel, the pole), like a sign hanging in the sky
    this.panel.mesh.material.fog = false; this.panel.mesh.material.depthTest = false; this.panel.mesh.renderOrder = 40;
    this.panel.show(false); game.scene.add(this.panel.mesh);
    this.giant = new Figure(game, { layer: 0 });
    this.giant.group.scale.setScalar(GIANT); this.giant.group.visible = false;
    game.scene.add(this.giant.group);
    // a soft glow disc behind the giant so it reads against any sky
    this.halo = new THREE.Mesh(new THREE.CircleGeometry(9, 40), new THREE.MeshBasicMaterial({ color: 0xfff1c4, transparent: true, opacity: 0.22, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.halo.visible = false; game.scene.add(this.halo);
  }
  toggle(on = !this.open) {
    if (HEADLESS) return;
    const g = this.game;
    this.open = on;
    this.panel.show(on); this.giant.group.visible = on; this.halo.visible = on;
    if (!on) { g.net?.send?.('event', { e: 'sky', on: false }); return; }
    const head = g.rig.head(), fwd = g.rig.forward();
    this.yaw = Math.atan2(-fwd.x, -fwd.z);            // the way you were facing
    const right = new V3(-fwd.z, 0, fwd.x);
    const at = head.clone().addScaledVector(fwd, DIST); at.y = head.y + UP;
    this.panel.mesh.position.copy(at); this.panel.mesh.lookAt(head);
    // the giant floats beside the board, facing you and the fair
    this.anchor = at.clone().addScaledVector(right, W / 2 + 9).add(new V3(0, -H / 2 - 4, 0));
    this.giant.group.position.copy(this.anchor);
    this.giant.group.rotation.y = this.yaw + Math.PI;
    this.giant.setLook(g.activePlayer);
    this.halo.position.copy(this.anchor).add(new V3(0, GIANT * 0.95, 0)).addScaledVector(fwd, 4); this.halo.scale.setScalar(GIANT / 9); this.halo.lookAt(head);
    this.panel.redraw();
    g.audio?.play('bell');
    g.net?.send?.('event', { e: 'sky', on: true, at: [this.anchor.x, this.anchor.y, this.anchor.z], yaw: this.giant.group.rotation.y });
  }
  redraw() { if (this.open) this.panel.redraw(); }

  // Every frame while open: the giant copies you like a mirror (your right hand is its right hand as you face it).
  update() {
    if (!this.open || HEADLESS) return;
    const g = this.game, cam = g.rig.camera;
    const head = cam.getWorldPosition(new V3()), hq = cam.getWorldQuaternion(new Q());
    const hands = g.input.hands.map(h => ({ on: h.connected && (g.renderer?.xr?.isPresenting || h.index === 1), pos: h.pos, quat: h.quat }));
    mirrorPose(this.giant, this.yaw, head, hq, hands, g.rig.group.position.y - g.rig.boost);
  }

  _draw(x, pn) {
    const g = this.game, W = pn.cw, H = pn.ch, M = MENU;
    panelBg(x, pn, M.gold);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = M.text;
    const r = g.round?.state === 'playing' && !g.round.free ? g.round : (g.round?.state === 'done' && !g.round.free ? g.round : null);
    if (r) {
      x.font = `700 64px ${FONT}`;
      x.fillText(r.state === 'done' ? `${r.size} booths: final scores` : `Booth ${Math.min(r.i + 1, r.size)} of ${r.size}`, W / 2, 70);
      const rows = r.standings().slice(0, 8);
      rows.forEach((s, i) => {
        const y = 170 + i * Math.min(78, (H - 220) / rows.length);
        x.textAlign = 'left'; x.font = `700 46px ${FONT}`; x.fillStyle = i === 0 ? M.gold : M.text; x.fillText(`${i + 1}`, 70, y);
        drawName(x, s.p, 130, y, 44, 'left');
        x.textAlign = 'right'; x.font = `700 48px ${FONT}`; x.fillStyle = M.text; x.fillText(`${s.total}`, W - 260, y);
        x.font = `500 40px ${FONT}`; x.fillStyle = M.gold; x.fillText(`${s.aces} ★`, W - 70, y);
      });
      return;
    }
    // no round: everyone here tonight (players on this headset and the room)
    x.font = `700 64px ${FONT}`; x.fillText('Tonight at the fair', W / 2, 70);
    const P = g.profiles, list = P.active.map(p => ({ p, a: p.stats.aces, b: p.stats.best9, t: p.ticketsEver }));
    for (const m of g.net?.members?.values?.() || []) list.push({ p: { name: m.info.name, look: m.info.look }, a: null, b: null, t: null });
    list.sort((a, b) => (b.t ?? -1) - (a.t ?? -1));
    x.font = `500 34px ${FONT}`; x.fillStyle = M.muted;
    x.textAlign = 'right'; x.fillText('tickets won', W - 520, 130); x.fillText('best 9', W - 300, 130); x.fillText('aces', W - 70, 130);
    list.slice(0, 8).forEach((s, i) => {
      const y = 200 + i * 78;
      x.textAlign = 'left'; drawName(x, s.p, 90, y, 56, 'left');
      x.textAlign = 'right'; x.font = `700 54px ${FONT}`; x.fillStyle = M.text;
      x.fillText(s.t ?? '·', W - 520, y); x.fillText(s.b ?? '·', W - 300, y); x.fillStyle = M.gold; x.fillText(s.a != null ? `${s.a} ★` : '·', W - 70, y);
    });
    const balls = g.hunt?.count?.();
    if (balls) { x.textAlign = 'center'; x.font = `500 32px ${FONT}`; x.fillStyle = M.teal; x.fillText(`Lucky balls found: ${balls.found} of ${balls.total}  ·  press X to close`, W / 2, H - 50); }
    void rrect;
  }
}

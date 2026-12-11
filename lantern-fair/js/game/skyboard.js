// The sky board (2026-12-08, reworked 2026-12-10). Press X (left controller) and you rise into the clouds high over the
// fair: you stand on a soft cloud looking down on everybody, with a big scoreboard floating in front of you (the
// round's standings, or everyone at the fair tonight). Press X again and you're back where you stood. Online, the others
// in your room see a giant you up in the sky while you're up there.
import { THREE, V3, Q, HEADLESS, rrect, FONT } from '../core/util.js';
import { Panel, drawName, MENU, panelBg } from '../core/ui.js';
import { Figure } from './avatar.js';

const W = 30, H = 17;
// the view from the clouds (2026-12-10, the owner: 'you don't see your person in the clouds looking down over
// everybody, you see from that point of view: you're all the way up in the clouds')
export const SKY = { UP: 36, BACK: 30, BOARD_DIST: 17, BOARD_UP: -0.6, BOARD_SCALE: 0.4 };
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
    this.panel.mesh.material.fog = false; this.panel.mesh.renderOrder = 40;
    this.panel.mesh.scale.setScalar(SKY.BOARD_SCALE);
    this.panel.show(false); game.scene.add(this.panel.mesh);
    // the cloud you stand on up there: soft puffs under your feet and a few more drifting at your height
    this.cloud = new THREE.Group(); this.cloud.visible = false; game.scene.add(this.cloud);
    const puff = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9aa0b4, emissiveIntensity: 0.35, fog: false });
    const g = new THREE.IcosahedronGeometry(1, 2);
    const put = (x, y, z, s, sy = 0.55) => { const m = new THREE.Mesh(g, puff); m.position.set(x, y, z); m.scale.set(s, s * sy, s); this.cloud.add(m); };
    // a ring of small puffs round your feet with a clear middle, so looking down you see the whole fair below you, and a
    // faint misty floor so you feel you're standing on something
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; put(Math.sin(a) * 1.25, -0.25, Math.cos(a) * 1.25, 0.32 + (i % 3) * 0.08, 0.6); }
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.3, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false, fog: false }));
    floor.position.y = -0.02; this.cloud.add(floor);
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + 0.3, d = 16 + (i * 7) % 22; put(Math.sin(a) * d, -3 + (i % 4) * 1.6, Math.cos(a) * d, 3 + (i % 5), 0.42); }
    // others in an online room still see a giant you up there while your board is open
    this.giant = null;
  }
  // X (left controller): your view rises into the clouds high over the fair, looking down at everybody, with the
  // scoreboard floating in front of you. X again (or B) brings you back down to where you stood. Both behind a fade;
  // nothing moves your view while you're up there (no walking, no turning), and you stand on a soft cloud.
  toggle(on = !this.open) {
    if (HEADLESS) return;
    const g = this.game;
    if (on === this.open) return;
    if (on && (g.travel?.trip || g.riding || g.driving)) return;
    if (on && g.round?.state === 'playing' && ['play', 'wrap'].includes(g.round.booth?.state)) return;
    g.audio?.play(on ? 'bell' : 'turn');
    g.rig.fadeTo(1, () => {
      this.open = on;
      if (on) {
        g.setView?.(false, true);
        const head = g.rig.head(), fwd = g.rig.forward();
        this.back = { pos: new V3(head.x, 0, head.z), yaw: g.rig.headYaw(), boost: g.rig.boost, seated: g.seated };
        g.standUp?.(); g.seated = null;
        // stand back from the middle of the fair, high up, facing it
        this.yaw = Math.atan2(-fwd.x, -fwd.z);
        const at = fwd.clone().multiplyScalar(-SKY.BACK); at.y = SKY.UP;
        g.rig.setBoost(0); g.rig.place(at, this.yaw); g.rig.locked = true; g.rig.extraEdges = 0;
        this.at = at;
        this.cloud.position.set(at.x, at.y, at.z); this.cloud.visible = true;
        const eye = g.rig.head();
        const bp = eye.clone().addScaledVector(fwd, SKY.BOARD_DIST); bp.y = eye.y + SKY.BOARD_UP;
        this.panel.mesh.position.copy(bp); this.panel.mesh.lookAt(eye);
        this.panel.show(true); this.panel.redraw();
        g.net?.send?.('event', { e: 'sky', on: true, at: [at.x, at.y - GIANT * 1.45, at.z], yaw: this.yaw + Math.PI });
      } else {
        this.panel.show(false); this.cloud.visible = false;
        g.rig.locked = false;
        const b = this.back;
        if (b) { g.rig.setBoost(b.boost || 0); g.rig.place(b.pos, b.yaw); if (b.seated) g.sit?.(b.seated); else g.fitHeight?.(false); }
        g.net?.send?.('event', { e: 'sky', on: false });
      }
      g.rig.fadeTo(0);
    });
  }
  redraw() { if (this.open) this.panel.redraw(); }
  update() {
    if (!this.open || HEADLESS) return;
    // a round that moves you to your next booth takes you down first
    const g = this.game, b = g.round?.state === 'playing' ? g.round.booth : null;
    if (b && (b.state === 'play' || b.state === 'wrap')) { this.open = false; this.panel.show(false); this.cloud.visible = false; g.rig.locked = false; }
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
    if (balls) { x.textAlign = 'center'; x.font = `500 32px ${FONT}`; x.fillStyle = M.teal; x.fillText(`Lucky balls found: ${balls.found} of ${balls.total}  ·  press X to go back down`, W / 2, H - 50); }
    void rrect;
  }
}

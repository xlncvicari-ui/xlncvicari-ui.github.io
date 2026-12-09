// Borrowed from Lantern Fair (js/core/ui.js): booth signs and name styles removed.
// Menus and signs: flat panels painted on a canvas. Point at a button with either controller and pull the trigger.
// Panels can sit in the world (the welcome board, booth signs, shop tags) or follow you (the pocket menu).
import { THREE, V3, makeCanvas, rrect, FONT, HEADLESS, clamp } from './util.js';

const PX = 400;   // canvas pixels per metre

export class Panel {
  // w, h in metres. draw(ctx, panel) paints it; add buttons with panel.button(...) inside draw.
  constructor(ui, w, h, draw, opts = {}) {
    this.ui = ui; this.w = w; this.h = h; this.drawFn = draw; this.opts = opts;
    this.buttons = []; this.hover = null; this.visible = true;
    this.cw = Math.round(w * (opts.px || PX)); this.ch = Math.round(h * (opts.px || PX));
    this.mesh = new THREE.Object3D();
    if (HEADLESS) return;
    this.canvas = makeCanvas(this.cw, this.ch); this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, fog: false, depthWrite: !opts.overlay, depthTest: !opts.overlay, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mat);
    if (opts.overlay) this.mesh.renderOrder = 10001;   // after the fade shell, so it shows over the dimmed world
    this.mesh.userData.panel = this;
    this.redraw();
  }
  button(id, x, y, w, h, onClick, enabled = true) { this.buttons.push({ id, x, y, w, h, onClick, enabled }); return this.hover === id; }
  redraw() {
    if (HEADLESS) return;
    this.buttons = [];
    this.ctx.clearRect(0, 0, this.cw, this.ch);
    this.drawFn(this.ctx, this);
    this.tex.needsUpdate = true;
  }
  show(v = true) { this.visible = v; this.mesh.visible = v; }
  hitButton(uv) {
    const x = uv.x * this.cw, y = (1 - uv.y) * this.ch;
    return this.buttons.find(b => b.enabled && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) || null;
  }
}

export class UI {
  constructor(game) {
    this.game = game; this.panels = new Set(); this.ray = new THREE.Raycaster(); this.hits = [null, null];
  }
  add(panel) { this.panels.add(panel); return panel; }
  remove(panel) { this.panels.delete(panel); panel.mesh.parent?.remove(panel.mesh); }
  // Does this hand's trigger belong to a menu right now?
  wants(h) { const hit = this.hits[h.index]; return !!(hit && hit.button); }

  update() {
    if (HEADLESS) return;
    const meshes = [...this.panels].filter(p => p.visible && p.mesh.visible && isShown(p.mesh)).map(p => p.mesh);
    for (const h of this.game.input.hands) {
      this.hits[h.index] = null;
      if (!h.connected || h.held || h.uiOff || !meshes.length) continue;   // uiOff: the hand wearing the open wrist menu
      this.ray.set(h.aimPos, h.aimDir); this.ray.far = 8;
      const hit = this.ray.intersectObjects(meshes, false)[0];
      if (!hit?.uv) continue;
      const panel = hit.object.userData.panel, button = panel.hitButton(hit.uv);
      this.hits[h.index] = { panel, button, point: hit.point, dist: hit.distance };
      const id = button?.id || null;
      if (panel.hover !== id && h.index === this._lastHoverHand(h)) { panel.hover = id; panel.redraw(); if (id) { this.game.audio?.play('hover'); h.pulse(0.1, 10); } }
      if (button && h.down('trigger')) { this.game.audio?.play('ui'); h.pulse(0.3, 25); button.onClick?.(h); }
    }
    for (const p of this.panels) if (p.hover && !this.hits.some(x => x?.panel === p)) { p.hover = null; p.redraw(); }
  }
  _lastHoverHand(h) { return h.index; }

}

function isShown(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
export const css = c => '#' + new THREE.Color(c).getHexString();

// ------------------------------------------------------------------ drawing helpers for menus
export function wrap(x, text, cx, y, maxW, lh) {
  const words = String(text).split(' '); let line = '', yy = y;
  for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { x.fillText(line, cx, yy); line = w; yy += lh; } else line = t; }
  if (line) x.fillText(line, cx, yy);
  return yy + lh;
}
// Menu colours (dark and warm, easy on the eyes at night; text is always cream on slate or slate on a bright fill).
export const MENU = { bg: '#1b2131', card: '#252d42', cardHi: '#313b55', line: '#3d4865', text: '#f1e8d6', muted: '#aaa3b8', amber: '#f2a65a', teal: '#6cc3b5', lilac: '#a596f0', rose: '#e08a86', gold: '#e8c46a' };
export function panelBg(x, pn, accent = MENU.line) {
  x.fillStyle = MENU.bg; rrect(x, 0, 0, pn.cw, pn.ch, 36); x.fill();
  x.lineWidth = 6; x.strokeStyle = accent; rrect(x, 3, 3, pn.cw - 6, pn.ch - 6, 34); x.stroke();
}
export function btn(x, pn, id, label, bx, by, bw, bh, onClick, { on = false, enabled = true, color = MENU.teal, size = 0.42, sub = null } = {}) {
  const hover = pn.button(id, bx, by, bw, bh, onClick, enabled);
  x.save();
  x.globalAlpha = enabled ? 1 : 0.4;
  x.fillStyle = on ? color : hover ? MENU.cardHi : MENU.card;
  rrect(x, bx, by, bw, bh, Math.min(26, bh / 2.6)); x.fill();
  x.lineWidth = hover ? 6 : 3; x.strokeStyle = on ? color : hover ? color : MENU.line; x.stroke();
  x.fillStyle = on ? MENU.bg : MENU.text; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = `700 ${Math.round(bh * size)}px ${FONT}`;
  x.fillText(label, bx + bw / 2, by + bh / 2 - (sub ? bh * 0.13 : 0));
  if (sub) { x.font = `500 ${Math.min(30, Math.round(bh * 0.22))}px ${FONT}`; x.fillStyle = on ? MENU.bg : MENU.muted; x.fillText(sub, bx + bw / 2, by + bh * 0.72); }
  x.restore();
}


// Menus and signs: flat panels painted on a canvas. Point at a button with either controller and pull the trigger.
// Panels can sit in the world (the welcome board, booth signs, shop tags) or follow you (the pocket menu).
import { THREE, V3, makeCanvas, rrect, FONT, HEADLESS, clamp } from './util.js';
import { BY_ID } from '../game/cosmetics.js';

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
      if (!h.connected || h.held || !meshes.length) continue;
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

  // ------------------------------------------------------------------ booth signs
  boothSign(booth) {
    if (HEADLESS || !booth.signAt) return null;
    const s = booth.signAt, pal = booth.pal;
    const p = new Panel(this, s.w, s.h, (x, pn) => {
      const W = pn.cw, H = pn.ch, info = booth.info;
      x.fillStyle = css(pal.cream); rrect(x, 4, 4, W - 8, H - 8, 22); x.fill();
      x.lineWidth = 6; x.strokeStyle = css(pal.trim); x.stroke();
      x.fillStyle = css(pal.dark); x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = `700 ${H * 0.36}px ${FONT}`; x.fillText(info.name, W / 2, H * 0.33);
      x.font = `500 ${H * 0.17}px ${FONT}`;
      let line2 = info.how;
      if (booth.state === 'play' || booth.state === 'wrap') {
        const left = Math.max(0, (info.items || 0) - booth.used);
        line2 = `${booth.player?.name || ''}  ·  ${info.items > 1 ? `${left} left` : ''}  ·  ${Math.min(99, Math.round(booth.points))} pts`;
      } else if (booth.state === 'done' && booth.result) line2 = `${booth.result.ace ? 'ACE! ' : ''}${booth.result.points} points`;
      x.fillStyle = css(pal.trim); x.fillText(line2, W / 2, H * 0.72);
    });
    p.mesh.position.set(s.pos[0], s.pos[1], s.pos[2] + 0.035);
    booth.root.add(p.mesh);
    p.update = () => p.redraw();
    return p;
  }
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
// Every world paints its boards in its own colours (2026-12-10, the owner: "a different board layout colour for each of
// the planets to match their design"). setMenuStyle(realm) runs when a world is built; panels drawn after it use it.
const MENU_STYLES = {
  earth: { bg: '#1b2131', card: '#252d42', cardHi: '#313b55', line: '#3d4865', text: '#f1e8d6', muted: '#aaa3b8', amber: '#f2a65a', teal: '#6cc3b5', lilac: '#a596f0', rose: '#e08a86', gold: '#e8c46a', motif: 'bulbs' },
  europa: { bg: '#10222f', card: '#183244', cardHi: '#22445a', line: '#355d74', text: '#eef6fb', muted: '#9fbccb', amber: '#f0c08a', teal: '#7fdbe0', lilac: '#b6b4f2', rose: '#f0a6a8', gold: '#f2dca0', motif: 'waves' },
  mars: { bg: '#26140f', card: '#361f17', cardHi: '#4a2a1f', line: '#6e3f2b', text: '#f7e7cf', muted: '#cfae92', amber: '#ef9a46', teal: '#55c6bc', lilac: '#c9a0e0', rose: '#e8806a', gold: '#e9c25c', motif: 'sunburst' },
  titan: { bg: '#1c1426', card: '#2a1e37', cardHi: '#3a2a4a', line: '#56406c', text: '#f4e8d4', muted: '#b9a9c2', amber: '#e8a05a', teal: '#78b8a8', lilac: '#b598e8', rose: '#d8786a', gold: '#e2b85a', motif: 'arches' },
};
export function setMenuStyle(realm) { Object.assign(MENU, MENU_STYLES[realm] || MENU_STYLES.earth); }
export function panelBg(x, pn, accent = MENU.line) {
  x.fillStyle = MENU.bg; rrect(x, 0, 0, pn.cw, pn.ch, 36); x.fill();
  // the world's motif, faint, along the top edge
  x.save(); rrect(x, 0, 0, pn.cw, pn.ch, 36); x.clip(); x.globalAlpha = 0.16; x.strokeStyle = MENU.gold; x.fillStyle = MENU.gold; x.lineWidth = 3;
  const W = pn.cw, m = MENU.motif;
  if (m === 'sunburst') {
    for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI; x.beginPath(); x.moveTo(W / 2, 0); x.lineTo(W / 2 + Math.cos(a) * W * 0.6, Math.sin(a) * 70); x.stroke(); }
  } else if (m === 'waves') {
    for (let r = 0; r < 3; r++) { x.beginPath(); for (let px = 0; px <= W; px += 8) x.lineTo(px, 16 + r * 12 + Math.sin(px / 40 + r) * 5); x.stroke(); }
  } else if (m === 'arches') {
    for (let i = 0; i * 70 < W; i++) { x.beginPath(); x.arc(35 + i * 70, 40, 26, Math.PI, 0); x.stroke(); }
  } else {
    for (let i = 0; i * 46 < W; i++) { x.beginPath(); x.arc(23 + i * 46, 18 + Math.sin(i * 0.9) * 4, 5, 0, Math.PI * 2); x.fill(); }
  }
  x.restore();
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

// A player's name in their name style.
export function drawName(x, p, cx, cy, size, align = 'center') {
  const st = BY_ID[p?.look?.namestyle] || BY_ID['ns-plain'];
  x.font = `700 ${size}px ${FONT}`; x.textAlign = align; x.textBaseline = 'middle';
  const name = p?.name || 'Player', w = x.measureText(name).width;
  const x0 = align === 'center' ? cx - w / 2 : align === 'right' ? cx - w : cx;
  if (st.stroke) { x.lineWidth = size * 0.18; x.strokeStyle = st.stroke; x.lineJoin = 'round'; x.strokeText(name, cx, cy); }
  if (st.fill.length > 1) { const g = x.createLinearGradient(x0, 0, x0 + w, 0); st.fill.forEach((c, i) => g.addColorStop(i / (st.fill.length - 1), c)); x.fillStyle = g; }
  else x.fillStyle = st.fill[0];
  x.fillText(name, cx, cy);
}

// A title card: the card style, the name in its style, the earned title under it.
export function drawCard(x, p, bx, by, bw, bh, title = '') {
  const c = BY_ID[p?.look?.card] || BY_ID['card-plain'];
  x.save();
  rrect(x, bx, by, bw, bh, bh * 0.16); x.clip();
  if (c.bg.length > 1) { const g = x.createLinearGradient(bx, by, bx + bw, by + bh); c.bg.forEach((col, i) => g.addColorStop(i / (c.bg.length - 1), col)); x.fillStyle = g; } else x.fillStyle = c.bg[0];
  x.fillRect(bx, by, bw, bh);
  if (c.stripes) { x.fillStyle = c.bg[1]; for (let i = 0; i < 12; i++) x.fillRect(bx + i * bw / 12 + bw / 48, by, bw / 24, bh); x.fillStyle = 'rgba(255,255,255,0.55)'; x.fillRect(bx, by + bh * 0.2, bw, bh * 0.6); }
  if (c.stars) { x.fillStyle = '#fff6c0'; for (let i = 0; i < 18; i++) { x.globalAlpha = 0.4 + (i % 3) * 0.2; x.fillRect(bx + ((i * 97) % bw), by + ((i * 53) % bh), 3, 3); } x.globalAlpha = 1; }
  if (c.waves) { x.strokeStyle = 'rgba(255,255,255,0.7)'; x.lineWidth = 4; for (let j = 0; j < 3; j++) { x.beginPath(); for (let i = 0; i <= bw; i += 8) x.lineTo(bx + i, by + bh * (0.72 + j * 0.1) + Math.sin(i / 18 + j) * 5); x.stroke(); } }
  if (c.ivy) { x.fillStyle = c.edge; for (let i = 0; i < 14; i++) { x.beginPath(); x.ellipse(bx + i * bw / 13, by + 6 + (i % 2) * 6, 9, 5, i, 0, Math.PI * 2); x.fill(); } }
  if (c.clouds) { x.fillStyle = 'rgba(255,255,255,0.9)'; for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(bx + bw * (0.1 + i * 0.2), by + bh * 0.95, bh * 0.22, 0, Math.PI * 2); x.fill(); } }
  x.restore();
  x.lineWidth = c.frame ? 10 : 5; x.strokeStyle = c.edge; rrect(x, bx + 3, by + 3, bw - 6, bh - 6, bh * 0.15); x.stroke();
  if (c.frame) { x.lineWidth = 3; rrect(x, bx + 12, by + 12, bw - 24, bh - 24, bh * 0.12); x.stroke(); }
  if (c.notch) { x.fillStyle = '#00000000'; x.save(); x.globalCompositeOperation = 'destination-out'; for (const s of [0, 1]) { x.beginPath(); x.arc(bx + s * bw, by + bh / 2, bh * 0.14, 0, Math.PI * 2); x.fill(); } x.restore(); }
  const dark = c.stars || c.ivy;
  drawName(x, p, bx + bw / 2, by + bh * (title ? 0.42 : 0.5), bh * 0.36);
  if (title) { x.font = `500 ${bh * 0.2}px ${FONT}`; x.fillStyle = dark ? '#e8e2ff' : '#6b5a4a'; x.textAlign = 'center'; x.fillText(title, bx + bw / 2, by + bh * 0.76); }
}

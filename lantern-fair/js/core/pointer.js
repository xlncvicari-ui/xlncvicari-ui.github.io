// Your pointer: a soft laser from either hand with a cursor where it lands. It shows when you aim at a menu, or when you
// hold the trigger with an empty hand to point at something for the people around you ("look, the gold bottle!").
// The cursor's shape, color and trail are prizes (look.cursor, look.trail); online, everyone sees each other's.
import { THREE, V3, makeCanvas, HEADLESS } from './util.js';
import { BY_ID } from '../game/cosmetics.js';

export function cursorTexture(shape, color) {
  const S = 128, c = makeCanvas(S, S), x = c.getContext('2d');
  x.translate(S / 2, S / 2);
  const glow = x.createRadialGradient(0, 0, 4, 0, 0, 62); glow.addColorStop(0, color + 'aa'); glow.addColorStop(1, color + '00');
  x.fillStyle = glow; x.fillRect(-64, -64, 128, 128);
  x.fillStyle = '#ffffff'; x.strokeStyle = color; x.lineWidth = 7; x.lineJoin = 'round';
  const path = () => {
    x.beginPath();
    switch (shape) {
      case 'star': for (let i = 0; i < 10; i++) { const r = i % 2 ? 15 : 36, a = i * Math.PI / 5 - Math.PI / 2; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); break;
      case 'heart': x.moveTo(0, 30); x.bezierCurveTo(-46, 0, -24, -38, 0, -14); x.bezierCurveTo(24, -38, 46, 0, 0, 30); break;
      case 'paw': x.ellipse(0, 12, 20, 16, 0, 0, Math.PI * 2); for (const [a, b] of [[-24, -12], [-9, -26], [9, -26], [24, -12]]) { x.moveTo(a + 8, b); x.ellipse(a, b, 8, 10, 0, 0, Math.PI * 2); } break;
      case 'flower': for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; x.moveTo(Math.cos(a) * 20 + 13, Math.sin(a) * 20); x.arc(Math.cos(a) * 20, Math.sin(a) * 20, 13, 0, Math.PI * 2); } break;
      case 'moon': x.arc(0, 0, 32, 0.6, Math.PI * 2 - 0.6); x.arc(14, 0, 24, Math.PI * 2 - 0.95, 0.95, true); x.closePath(); break;
      case 'note': x.ellipse(-8, 20, 15, 11, -0.4, 0, Math.PI * 2); x.rect(3, -30, 7, 50); x.moveTo(3, -30); x.quadraticCurveTo(32, -22, 24, 0); x.lineTo(10, -14); break;
      case 'lantern': x.roundRect(-18, -24, 36, 46, 12); x.rect(-8, -32, 16, 8); break;
      case 'shell': for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.42; x.moveTo(0, 22); x.lineTo(Math.cos(a) * 36, Math.sin(a) * 36 + 6); } x.arc(0, 6, 36, -Math.PI, 0); x.lineTo(0, 22); x.closePath(); break;
      case 'bat': x.moveTo(0, -10); x.quadraticCurveTo(-20, -22, -42, -6); x.quadraticCurveTo(-30, 0, -24, 14); x.quadraticCurveTo(-12, 4, 0, 14); x.quadraticCurveTo(12, 4, 24, 14); x.quadraticCurveTo(30, 0, 42, -6); x.quadraticCurveTo(20, -22, 0, -10); break;
      case 'cloud': for (const [a, b, r] of [[-18, 6, 16], [0, -6, 22], [20, 6, 16]]) { x.moveTo(a + r, b); x.arc(a, b, r, 0, Math.PI * 2); } break;
      default: x.arc(0, 0, 18, 0, Math.PI * 2);
    }
  };
  path(); x.stroke(); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Pointer {
  constructor(game) {
    this.game = game; this.parts = [];
    if (HEADLESS) return;
    for (let i = 0; i < 2; i++) {
      const lg = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, fog: false, depthWrite: false }));
      line.frustumCulled = false; line.visible = false;
      const cur = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, fog: false }));
      cur.renderOrder = 60; cur.visible = false;
      game.scene.add(line, cur);
      this.parts.push({ line, cur, key: '', last: new V3(), trailT: 0 });
    }
  }
  style(player) {
    const cur = BY_ID[player?.look?.cursor] || BY_ID['cur-dot'];
    return { shape: cur.shape, color: player?.color || '#ffd166', trail: (player?.look?.trail || 'trail-none').replace('trail-', '') };
  }
  update(dt, player) {
    if (this.game.driving) { for (const P of this.parts || []) { if (P?.line) P.line.visible = false; if (P?.cur) P.cur.visible = false; } return; }   // both hands are on the wheel
    if (HEADLESS) return;
    const st = this.style(player), key = st.shape + st.color;
    for (const h of this.game.input.hands) {
      const P = this.parts[h.index];
      if (P.key !== key) { P.cur.material.map?.dispose(); P.cur.material.map = cursorTexture(st.shape, st.color); P.cur.material.needsUpdate = true; P.key = key; P.line.material.color.set(st.color); }
      let at = null;
      const ui = this.game.ui?.hits[h.index];
      if (h.connected && !h.held && ui) at = ui.point;
      else if (h.connected && !h.held && h.trigger > 0.5 && !this.game.rig?.aimHand) {
        const r = this.game.phys.ray(h.aimPos, h.aimDir, 30);
        at = r ? r.point : h.aimPos.clone().addScaledVector(h.aimDir, 30);
      }
      P.line.visible = P.cur.visible = !!at;
      if (!at) continue;
      const a = P.line.geometry.attributes.position;
      a.setXYZ(0, h.aimPos.x, h.aimPos.y, h.aimPos.z); a.setXYZ(1, at.x, at.y, at.z); a.needsUpdate = true;
      const d = at.distanceTo(h.aimPos);
      P.cur.position.copy(at).addScaledVector(h.aimDir, -0.01);
      const s = 0.035 + d * 0.012; P.cur.scale.set(s, s, 1);
      // trail
      P.trailT += dt;
      if (st.trail !== 'none' && P.trailT > 0.03 && at.distanceTo(P.last) > 0.004) {
        P.trailT = 0;
        const fx = this.game.fx, R = Math.random, base = { pos: at, life: 0.7, size: s * 0.5, drag: 1.5 };
        if (st.trail === 'sparkle') fx.add({ ...base, shape: 'star', color: '#fff2b0', spin: 5, vel: new V3((R() - .5) * .2, -.1, (R() - .5) * .2) });
        else if (st.trail === 'bubbles') fx.add({ ...base, shape: 'dot', color: '#cfefff', alpha: 0.6, vel: new V3(0, 0.25, 0), life: 1.2 });
        else if (st.trail === 'petals') fx.add({ ...base, shape: 'petal', color: R() < .5 ? '#ffb7cf' : '#ffffff', grav: 0.3, spin: 3, life: 1.2 });
        else if (st.trail === 'stars') fx.add({ ...base, shape: 'star', color: R() < .5 ? '#ffe066' : '#bfe0ff', spin: 2, life: 1 });
        else if (st.trail === 'rainbow') fx.add({ ...base, shape: 'dot', color: new THREE.Color().setHSL((performance.now() / 900) % 1, 0.85, 0.65), life: 0.9 });
        else if (st.trail === 'embers') fx.add({ ...base, shape: 'dot', color: R() < .5 ? '#ff9a3c' : '#ffcf6a', vel: new V3((R() - .5) * .1, 0.3, (R() - .5) * .1), flicker: 0.6, life: 1 });
      }
      P.last.copy(at);
    }
  }
}

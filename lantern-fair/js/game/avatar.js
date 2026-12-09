// You, as everyone else sees you (2026-12-08): your caricature with a big head, your hat, shirt and mitts, arms that
// reach to your real hands and legs down to the floor. It follows your headset and controllers every frame.
// Used by the magic mirror, the "see yourself" view (A button) and the giant you in the sky (X button).
// In first person it's on its own layer (SELF_LAYER) so you never see the inside of your own head.
import { THREE, V3, Q, HEADLESS } from '../core/util.js';
import { headGeometry, bodyGeometry, BY_ID, DEFAULT_LOOK } from './cosmetics.js';
import { gloveMaterial } from './skins.js';

export const SELF_LAYER = 3;
const Y = new V3(0, 1, 0);
const HEAD_SCALE = 1.6;

export class Figure {
  constructor(game, { layer = 0 } = {}) {
    this.game = game;
    this.group = new THREE.Group(); this.group.name = 'figure';
    if (HEADLESS) return;
    const vmat = game.material(0, 'vertex');
    this.head = new THREE.Mesh(new THREE.BufferGeometry(), vmat);
    this.body = new THREE.Mesh(new THREE.BufferGeometry(), vmat);
    this.pants = new THREE.MeshLambertMaterial({ color: 0x4a5568 });
    this.shirtMat = new THREE.MeshLambertMaterial({ color: 0x7fb3e8 });
    const leg = new THREE.CylinderGeometry(0.085, 0.07, 1, 12).translate(0, -0.5, 0);
    const arm = new THREE.CylinderGeometry(0.05, 0.042, 1, 10).translate(0, 0.5, 0);
    const shoe = new THREE.SphereGeometry(0.085, 12, 8).scale(1, 0.6, 1.55);
    const mitt = new THREE.SphereGeometry(0.058, 12, 8).scale(1, 0.72, 1.35);
    this.legs = [0, 1].map(() => new THREE.Mesh(leg, this.pants));
    this.shoes = [0, 1].map(() => new THREE.Mesh(shoe, new THREE.MeshLambertMaterial({ color: 0x3b3b3b })));
    this.arms = [0, 1].map(() => new THREE.Mesh(arm, this.shirtMat));
    this.mitts = [0, 1].map(() => new THREE.Mesh(mitt, new THREE.MeshLambertMaterial({ color: 0xffd166 })));
    for (const m of [this.head, this.body, ...this.legs, ...this.shoes, ...this.arms, ...this.mitts]) { m.frustumCulled = false; this.group.add(m); }
    this.setLayer(layer);
    this._yaw = null;
  }
  setLayer(n) { this.group.traverse(o => o.layers.set(n)); }
  setLook(p) {
    if (HEADLESS || !p) return;
    const look = { ...DEFAULT_LOOK, ...p.look };
    this.head.geometry.dispose(); this.head.geometry = headGeometry(look, p.skin); this.head.geometry.scale(HEAD_SCALE, HEAD_SCALE, HEAD_SCALE);
    this.body.geometry.dispose(); this.body.geometry = bodyGeometry(look); this.body.geometry.scale(1.45, 1.3, 1.35);   // a chunkier, friendlier body under the big head
    const sh = BY_ID[look.shirt] || BY_ID['shirt-plain'];
    this.shirtMat.color.set((sh.colors || ['#7fb3e8'])[0]);
    const gm = gloveMaterial(look.glove, p.color || '#ffd166');
    for (const m of this.mitts) m.material = gm;
  }
  // head: position and rotation (the figure's own frame); hands: [{ pos, quat, on }] left, right; floor: y of the floor.
  pose(head, headQ, hands, floor = 0) {
    if (HEADLESS) return;
    const fwd = new V3(0, 0, -1).applyQuaternion(headQ), yaw = Math.atan2(-fwd.x, -fwd.z);
    // the body turns with your head, a little lazily
    if (this._yaw === null) this._yaw = yaw;
    let d = yaw - this._yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this._yaw += d * 0.2;
    const by = new Q().setFromAxisAngle(Y, this._yaw), right = new V3(1, 0, 0).applyQuaternion(by);
    this.head.position.copy(head); this.head.quaternion.copy(headQ);
    const neck = head.clone().add(new V3(0, -0.03, 0)).addScaledVector(new V3(-Math.sin(this._yaw), 0, -Math.cos(this._yaw)), -0.04);
    this.body.position.copy(neck); this.body.quaternion.copy(by);
    const hip = neck.clone().add(new V3(0, -0.78, 0));
    const legLen = Math.max(0.08, hip.y - floor - 0.04);
    [-1, 1].forEach((s, i) => {
      const L = this.legs[i]; L.position.copy(hip).addScaledVector(right, s * 0.1); L.quaternion.copy(by); L.scale.set(1, legLen, 1);
      const S = this.shoes[i]; S.position.copy(L.position); S.position.y = floor + 0.03; S.quaternion.copy(by); S.position.addScaledVector(new V3(0, 0, -1).applyQuaternion(by), 0.04);
      const h = hands[i === 0 ? 0 : 1], A = this.arms[i], M = this.mitts[i];
      const sh = neck.clone().add(new V3(0, -0.3, 0)).addScaledVector(right, s * 0.22);
      const at = h?.on ? h.pos : sh.clone().add(new V3(0, -0.42, 0)).addScaledVector(right, s * 0.05);
      const dir = at.clone().sub(sh), len = Math.max(0.05, dir.length());
      A.position.copy(sh); A.quaternion.setFromUnitVectors(Y, dir.normalize()); A.scale.set(1, len, 1);
      M.position.copy(at); if (h?.on) M.quaternion.copy(h.quat); else M.quaternion.copy(by);
    });
  }
}

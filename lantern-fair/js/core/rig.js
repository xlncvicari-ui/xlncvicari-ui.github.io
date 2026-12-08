// You. The camera and both controllers live in this rig. Only two things ever move it, both behind a short fade to
// black: a teleport (push a thumbstick forward, aim the arc, let go) and a snap turn (flick a thumbstick sideways).
// Rounds move you between booths the same way. Nothing else moves your view: no smooth motion, no camera shake.
import { THREE, V3, Q, clamp } from './util.js';
import { COMFORT } from '../game/data.js';

const UP = new V3(0, 1, 0);

export class Rig {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    this.group.name = 'rig';
    game.scene.add(this.group);
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.05, 500);
    this.camera.position.set(0, 1.6, 0);   // desktop eye height; in VR the headset sets it
    this.group.add(this.camera);
    this.boost = 0;
    this.snapDeg = COMFORT.SNAP_DEFAULT;
    this.teleportOn = true;
    // fade: a black shell around your head
    this.fadeMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false });
    this.fadeMesh = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), this.fadeMat);
    this.fadeMesh.renderOrder = 9999; this.fadeMesh.visible = false; this.fadeMesh.frustumCulled = false;
    this.camera.add(this.fadeMesh);
    this.fade = { a: 0, target: 0, cb: null, hold: 0 };
    // teleport arc and landing ring
    const arcGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(40 * 3), 3));
    this.arc = new THREE.Line(arcGeo, new THREE.LineBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.85, fog: false }));
    this.arc.frustumCulled = false; this.arc.visible = false;
    game.scene.add(this.arc);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.85, fog: false }));
    this.ring.visible = false; game.scene.add(this.ring);
    this.aimHand = null; this.landing = null; this.snapArmed = [true, true];
  }

  head(out = new V3()) { this.camera.updateMatrixWorld(true); return this.camera.getWorldPosition(out); }
  headYaw() {
    const d = new V3(0, 0, -1).applyQuaternion(this.camera.getWorldQuaternion(new Q()));
    return Math.atan2(-d.x, -d.z);
  }
  forward(out = new V3()) { const y = this.headYaw(); return out.set(-Math.sin(y), 0, -Math.cos(y)); }

  // Put your head at pos (x, z) looking along yaw, keeping your real-room offset. instant: no fade.
  place(pos, yaw) {
    this.group.updateMatrixWorld(true);
    const camLocal = this.camera.position.clone();
    const camYawLocal = (() => { const d = new V3(0, 0, -1).applyQuaternion(this.camera.quaternion); return Math.atan2(-d.x, -d.z); })();
    this.group.rotation.set(0, yaw - camYawLocal, 0);
    const off = new V3(camLocal.x, 0, camLocal.z).applyAxisAngle(UP, this.group.rotation.y);
    this.group.position.set(pos.x - off.x, this.boost + (pos.y || 0), pos.z - off.z);
    this.group.updateMatrixWorld(true);
  }
  goTo(pos, yaw, cb = null, instant = false) {
    if (instant || this.game.headless) { this.place(pos, yaw); cb?.(); return; }
    this.fadeTo(1, () => { this.place(pos, yaw); cb?.(); this.fadeTo(0); });
  }
  snap(dir) {
    const head = this.head();
    const ang = dir * this.snapDeg * Math.PI / 180;
    const go = () => {
      this.group.rotation.y += ang;
      this.group.updateMatrixWorld(true);
      const now = this.head();
      this.group.position.x += head.x - now.x; this.group.position.z += head.z - now.z;
      this.group.updateMatrixWorld(true);
    };
    this.fadeTo(0.85, () => { go(); this.fadeTo(0); }, 0.06);
    this.game.audio?.play('turn');
  }
  setBoost(b) { this.group.position.y += b - this.boost; this.boost = b; }
  fadeTo(a, cb = null, speed = null) { this.fade.target = a; this.fade.cb = cb; this.fade.speed = speed; }

  update(dt) {
    // fade
    const f = this.fade;
    const rate = f.speed ? 1 / f.speed : (f.target > f.a ? 1 / COMFORT.FADE_OUT : 1 / COMFORT.FADE_IN);
    if (f.a !== f.target) {
      f.a = f.target > f.a ? Math.min(f.target, f.a + rate * dt) : Math.max(f.target, f.a - rate * dt);
      if (f.a === f.target && f.cb) { const cb = f.cb; f.cb = null; cb(); }
    } else if (f.cb) { const cb = f.cb; f.cb = null; cb(); }
    this.fadeMat.opacity = f.a; this.fadeMesh.visible = f.a > 0.001;

    // snap turn: flick either stick sideways (re-arms when it comes back to the middle)
    const hands = this.game.input.hands;
    hands.forEach((h, i) => {
      if (!h.connected) return;
      const x = h.stick.x;
      if (this.snapArmed[i] && Math.abs(x) > 0.75 && Math.abs(h.stick.y) < 0.6) { this.snapArmed[i] = false; this.snap(x > 0 ? -1 : 1); }
      if (Math.abs(x) < 0.3) this.snapArmed[i] = true;
    });

    // teleport: push a stick forward, aim, let go
    let aiming = null;
    if (this.teleportOn) for (const h of hands) if (h.connected && !h.held && h.stick.y < -0.6 && Math.abs(h.stick.x) < 0.7) { aiming = h; break; }
    if (aiming) { this.aimHand = aiming; this._arc(aiming); }
    else if (this.aimHand) {
      const land = this.landing;
      this.aimHand = null; this.arc.visible = false; this.ring.visible = false;
      if (land) { this.game.audio?.play('teleport'); this.goTo(land, this.headYaw()); }
      this.landing = null;
    }
  }

  // A throwing arc from the hand; lands on walkable ground (flat, low), never inside a booth.
  _arc(h) {
    const pos = this.arc.geometry.attributes.position, n = pos.count;
    const p = h.aimPos.clone(), v = h.aimDir.clone().multiplyScalar(7.5), g = 9.81, step = 0.045;
    let hit = null, i = 0;
    for (; i < n; i++) {
      pos.setXYZ(i, p.x, p.y, p.z);
      const next = p.clone().addScaledVector(v, step); v.y -= g * step;
      const seg = next.clone().sub(p), len = seg.length();
      const r = this.game.phys.ray(p, seg.normalize(), len);
      if (r) { hit = r; pos.setXYZ(Math.min(i + 1, n - 1), r.point.x, r.point.y, r.point.z); i++; break; }
      p.copy(next);
      if (p.y < -2) break;
    }
    for (let j = i + 1; j < n; j++) pos.setXYZ(j, pos.getX(i), pos.getY(i), pos.getZ(i));
    pos.needsUpdate = true;
    const head = this.head();
    const ok = hit && hit.normal.y > 0.8 && hit.point.y < 0.25 && hit.info?.tag !== 'noteleport' &&
      Math.hypot(hit.point.x - head.x, hit.point.z - head.z) < COMFORT.TELEPORT_MAX && this.game.walkable?.(hit.point) !== false;
    this.landing = ok ? hit.point.clone() : null;
    this.arc.visible = true;
    this.arc.material.color.set(ok ? 0xbfefff : 0xff9a9a);
    this.ring.visible = !!ok;
    if (ok) this.ring.position.copy(hit.point).add(new V3(0, 0.02, 0));
  }
}

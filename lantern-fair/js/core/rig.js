// You. The camera and both controllers live in this rig. What moves it:
//  - WALK (a per-player setting, on by default since the owner's headset test 2026-12-07): the left stick walks you where
//    you look, at an easy pace, with soft dark edges while you move (they hold the corners of your view still, which is
//    what stops most people feeling sick). You slide along counters, posts and rails instead of walking through them.
//  - TELEPORT: push the right stick forward (either stick in teleport-only mode), aim the arc, let go. Behind a short fade.
//  - SNAP TURN: flick the right stick sideways (either stick in teleport-only mode). Behind a short fade.
//  - FLY (reworked 2026-12-09 to work like the best mini golf game's flying): CLICK THE RIGHT STICK to start flying.
//    The left stick then moves you wherever you're looking, up and down included (look up and push forward to climb);
//    the right stick pushed up or down rises or sinks straight; flicking it sideways still snap turns. Let go and you
//    hover. Touch down on the ground (or click the right stick again) and you're walking. Holding the left stick
//    speeds you up gently. Soft dark edges while you move. Off in teleport-only mode and during your turn at a booth.
//    You can't land outside the fair (you hover 2 m up instead).
// Rounds move you between booths with the same fade. Nothing else moves your view: no camera shake, no forced motion.
import { THREE, V3, Q, clamp, RAPIER } from './util.js';
import { G, groups } from './phys.js';
import { COMFORT } from '../game/data.js';

const UP = new V3(0, 1, 0);
// Flying comfort (2026-12-10, the owner: 'bring back flying, but make it super easy to avoid nausea'): a slow cruise that
// eases in and out (no sudden starts or stops), climbing and sinking at half the rate of moving level, the comfort edges
// closing in further while you fly, a still grid in those edges that turns with your body and not with the world (a rest
// frame: the edges of your view hold still), and a soft shadow on the ground under you so you always know where down is.
export const FLY = { SPEED: 2.4, FAST: 4.2, FAST_AFTER: 3, RISE: 1.5, VERT: 0.5, EASE_IN: 1.6, EASE_OUT: 2.4, MAX_ALT: 60, RADIUS: 140 };
export const SHELL_LAYER = 4;   // things glued to your head (the fade, the comfort edges): never seen by the mirror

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
    this.fadeMesh.layers.set(SHELL_LAYER); this.camera.layers.enable(SHELL_LAYER);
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
    this.walk = true;            // the active player's setting (main.js sets it)
    this.walkSpeed = 1.6;        // m/s at full stick: an easy stroll
    this.moving = 0;             // 0..1, how fast you are walking right now (drives the comfort edges)
    // comfort edges: a shell round your head, clear in the middle, darker toward the edges while you walk
    this.edgeMat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide, fog: false,
      uniforms: { k: { value: 0 } },
      vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float k; varying vec3 vp; void main(){ float c = dot(vp, vec3(0.0,0.0,-1.0)); float a = k * (1.0 - smoothstep(0.55, 0.86, c)); gl_FragColor = vec4(0.02,0.02,0.05,a); }',
    });
    this.edges = new THREE.Mesh(new THREE.SphereGeometry(0.25, 24, 16), this.edgeMat);
    this.edges.renderOrder = 9998; this.edges.frustumCulled = false; this.edges.visible = false; this.edges.layers.set(SHELL_LAYER);
    this.flying = null; this.flyMode = false; this.flyV = new V3(); this.flyT = 0; this.flyOn = true;
    this.camera.add(this.edges);
    this.body = null;            // the walking collider (made per physics world)
    this.locked = false;         // true while a kart or another ride moves you (extras set it)
  }

  head(out = new V3()) { this.camera.updateMatrixWorld(true); return this.camera.getWorldPosition(out); }
  headYaw() {
    const d = new V3(0, 0, -1).applyQuaternion(this.camera.getWorldQuaternion(new Q()));
    return Math.atan2(-d.x, -d.z);
  }
  forward(out = new V3()) { const y = this.headYaw(); return out.set(-Math.sin(y), 0, -Math.cos(y)); }

  // Put your head at pos (x, z) looking along yaw, keeping your real-room offset. instant: no fade.
  place(pos, yaw, keepView = false) {
    if (!keepView) this.game.setView?.(false, true);
    this.setFly(false); this.flyV.set(0, 0, 0);
    this.group.updateMatrixWorld(true);
    const camLocal = this.camera.position.clone();
    const camYawLocal = (() => { const d = new V3(0, 0, -1).applyQuaternion(this.camera.quaternion); return Math.atan2(-d.x, -d.z); })();
    this.group.rotation.set(0, yaw - camYawLocal, 0);
    const off = new V3(camLocal.x, 0, camLocal.z).applyAxisAngle(UP, this.group.rotation.y);
    this.group.position.set(pos.x - off.x, this.boost + (pos.y || 0), pos.z - off.z);
    this.group.updateMatrixWorld(true);
  }
  goTo(pos, yaw, cb = null, instant = false, keepView = false) {
    if (instant || this.game.headless) { this.place(pos, yaw, keepView); cb?.(); return; }
    this.fadeTo(1, () => { this.place(pos, yaw, keepView); cb?.(); this.fadeTo(0); });
  }
  snap(dir) {
    const head = this.head();
    const ang = dir * this.snapDeg * Math.PI / 180;
    const go = () => {
      this.group.rotation.y += ang;
      this.group.updateMatrixWorld(true);
      const now = this.head();
      // in the see-yourself view you swing round your figure, not round the camera
      const off = this.game.viewOffset, want = off ? head.clone().sub(off).add(off.applyAxisAngle(UP, ang)) : head;
      this.group.position.x += want.x - now.x; this.group.position.z += want.z - now.z;
      this.group.updateMatrixWorld(true);
    };
    this.fadeTo(0.85, () => { go(); this.fadeTo(0); }, 0.06);
    this.game.audio?.play('turn');
  }
  setBoost(b) { this.group.position.y += b - this.boost; this.boost = b; }
  altitude() { return this.group.position.y - this.boost - (this.game.viewOffset?.y || 0); }   // how high you're flying (0 on the ground)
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

    const hands = this.game.input.hands;
    // something else drives you right now (a kart, a ride): no walking, turning, flying or teleporting
    if (this.locked) { this.moving = 0; const k = this.extraEdges || 0; this.edgeMat.uniforms.k.value = k; this.edges.visible = k > 0.01; this.arc.visible = false; this.ring.visible = false; return; }
    // walk with the left stick (walking mode): where you look, at an easy pace, sliding along anything solid
    this._walk(dt, hands[0]);
    // snap turn: flick a stick sideways (re-arms when it comes back to the middle). Walking mode: the right stick only.
    hands.forEach((h, i) => {
      if (!h.connected || (this.walk && i === 0) || this.game.riding) return;
      const x = h.stick.x;
      if (this.snapArmed[i] && Math.abs(x) > 0.75 && Math.abs(h.stick.y) < 0.6) { this.snapArmed[i] = false; this.snap(x > 0 ? -1 : 1); }
      if (Math.abs(x) < 0.3) this.snapArmed[i] = true;
    });

    // fly: the right stick forward while pointing up (or anywhere once you're up)
    this._fly(dt, hands);
    // teleport: push a stick forward, aim, let go
    let aiming = null;
    if (this.teleportOn && !this.flyMode && this.altitude() < 0.05) for (const h of hands) if (h.connected && !h.held && !(this.walk && h.index === 0) && h.stick.y < -0.6 && Math.abs(h.stick.x) < 0.7) { aiming = h; break; }
    if (aiming) { this.aimHand = aiming; this._arc(aiming); }
    else if (this.aimHand) {
      const land = this.landing;
      this.aimHand = null; this.arc.visible = false; this.ring.visible = false;
      if (land) { this.game.audio?.play('teleport'); this.game.standUp?.(); const off = this.game.viewOffset; if (off) this.goTo(land.clone().add(off), this.headYaw(), null, false, true); else this.goTo(land, this.headYaw()); }
      this.landing = null;
    }
  }

  _walk(dt, h) {
    let want = 0;
    if (this.walk && this.teleportOn && !this.flyMode && h?.connected && !this.game.paused) {
      const sx = h.stick.x, sy = h.stick.y, mag = Math.hypot(sx, sy);
      if (mag > 0.18) {
        want = Math.min(1, (mag - 0.18) / 0.82);
        const yaw = this.headYaw(), fwd = new V3(-Math.sin(yaw), 0, -Math.cos(yaw)), right = new V3(-fwd.z, 0, fwd.x);
        const move = fwd.multiplyScalar(-sy / mag).addScaledVector(right, sx / mag).multiplyScalar(want * this.walkSpeed * dt);
        if (this.game.seated) this.game.standUp?.();
        this._slide(move);
      }
    }
    // comfort edges ease in and out with your speed
    this.moving += (want - this.moving) * Math.min(1, dt * 8);
    const fly = Math.min(1, this.flyV.length() / FLY.SPEED);
    const k = this.comfortEdges === false ? 0 : Math.max(this.moving * 0.85, fly * 0.9, this.extraEdges || 0);
    this.edgeMat.uniforms.k.value = k; this.edges.visible = k > 0.01;
  }
  // The rest frame: a faint grid in the darkened edges that keeps the body's heading, and a soft shadow under you.
  _restFrame(k, on) {
    if (!this.grid) {
      const m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide, fog: false,
        uniforms: { k: { value: 0 }, fwd: { value: new V3(0, 0, -1) } },
        vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: `uniform float k; uniform vec3 fwd; varying vec3 vp;
          void main(){ float c = dot(vp, fwd); float edge = 1.0 - smoothstep(0.5, 0.82, c);
            float lon = atan(vp.x, vp.z) * 12.0 / 3.14159, lat = asin(clamp(vp.y, -1.0, 1.0)) * 12.0 / 3.14159;
            float g = max(1.0 - smoothstep(0.0, 0.06, abs(fract(lon) - 0.5) * 2.0 - 0.9), 1.0 - smoothstep(0.0, 0.06, abs(fract(lat) - 0.5) * 2.0 - 0.9));
            float hz = 1.0 - smoothstep(0.0, 0.025, abs(vp.y));
            gl_FragColor = vec4(0.75, 0.85, 1.0, k * edge * max(g * 0.22, hz * 0.45)); }` });
      this.grid = new THREE.Mesh(new THREE.SphereGeometry(0.24, 32, 16), m);
      this.grid.renderOrder = 9999; this.grid.frustumCulled = false; this.grid.layers.set(SHELL_LAYER); this.grid.visible = false;
      this.group.add(this.grid);
      this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.0, depthWrite: false, fog: false }));
      this.shadow.renderOrder = 5; this.shadow.visible = false; this.game.scene.add(this.shadow);
    }
    const show = on && k > 0.02;
    this.grid.visible = show;
    if (show) {
      this.camera.updateMatrixWorld(true);
      this.grid.position.copy(this.camera.position);
      this.grid.material.uniforms.k.value = k;
      this.grid.material.uniforms.fwd.value.set(0, 0, -1).applyQuaternion(this.camera.quaternion);   // in the rig's frame
    }
    const alt = this.altitude();
    this.shadow.visible = this.flyMode && alt > 0.3;
    if (this.shadow.visible) {
      const h = this.head(); if (this.shadow.parent !== this.game.scene) this.game.scene.add(this.shadow);
      this.shadow.position.set(h.x, 0.03, h.z); this.shadow.material.opacity = Math.max(0.12, 0.42 - alt * 0.012); this.shadow.scale.setScalar(1 + alt * 0.03);
    }
  }
  // Move your body (your head's spot on the floor) by 'move', sliding along counters, posts and rails, staying in the fair.
  // Flying: velocity eases toward where the right controller points; collisions with solid scenery; a ceiling and an edge.
  setFly(on) {
    if (!!on === !!this.flyMode) return;
    this.flyMode = !!on; this.flying = on ? true : null; this.flyT = 0;
    this.game.audio?.play(on ? 'whoosh' : 'thunk', { strength: 0.35 });
    for (const h of this.game.input.hands) h.pulse(on ? 0.4 : 0.25, 40);
    if (on && !this.flyTold) { this.flyTold = true; this.game.fx?.say?.('Flying! Left stick: go where you look. Right stick up or down: rise or sink. Click it again to land.', this.head().add(this.forward().multiplyScalar(1.5))); }
  }
  _fly(dt, hands) {
    const L = hands[0], Rh = hands[1];
    const can = this.walk && this.flyOn && this.teleportOn && !this.game.riding && !this.game.paused && !this.game.travel?.trip;
    if (!can) { this.setFly(false); this.flyV.set(0, 0, 0); return; }
    if (Rh?.connected && Rh.down('stickBtn')) this.setFly(!this.flyMode);
    let want = null;
    if (this.flyMode) {
      want = new V3();
      if (L?.connected && !this.game.paused) {
        const sx = L.stick.x, sy = L.stick.y, mag = Math.hypot(sx, sy);
        if (mag > 0.18) {
          this.flyT += dt;
          const k = Math.min(1, (mag - 0.18) / 0.82), sp = this.flyT > FLY.FAST_AFTER && k > 0.9 ? FLY.FAST : FLY.SPEED;
          const fwd = new V3(0, 0, -1).applyQuaternion(this.camera.getWorldQuaternion(new Q())), right = new V3().crossVectors(fwd, UP).normalize();
          want.addScaledVector(fwd, -sy / mag).addScaledVector(right, sx / mag).normalize().multiplyScalar(k * sp);
          want.y *= FLY.VERT;   // looking up or down climbs gently: vertical motion is the hardest on the stomach
        } else this.flyT = 0;
      }
      if (Rh?.connected && Math.abs(Rh.stick.y) > 0.5 && Math.abs(Rh.stick.x) < 0.6) want.y += -Rh.stick.y * FLY.RISE;
    }
    this.flyV.lerp(want || new V3(), 1 - Math.exp(-dt * (want && want.lengthSq() ? FLY.EASE_IN : FLY.EASE_OUT)));
    if (this.flyV.lengthSq() < 1e-4) { this.flyV.set(0, 0, 0); return; }
    if (this.game.seated) this.game.standUp?.();
    this._move3(this.flyV.clone().multiplyScalar(dt));
  }
  _move3(move) {
    const phys = this.game.phys, head = this.head();
    this._body();
    this.body.setTranslation({ x: head.x, y: Math.max(1.04, head.y - 0.6), z: head.z });
    this.cc.computeColliderMovement(this.body, { x: move.x, y: move.y, z: move.z }, undefined, groups(G.PLAYER, G.STATIC));
    const m = this.cc.computedMovement();
    const nx = head.x + m.x, nz = head.z + m.z;
    if (Math.hypot(nx, nz) > FLY.RADIUS && Math.hypot(nx, nz) > Math.hypot(head.x, head.z)) { m.x = 0; m.z = 0; }
    let alt = this.altitude() + m.y;
    if (move.y < 0 && this.altitude() < 0.45) alt = 0;   // sinking the last bit: set down on the ground (the body collider can stop a little above it)
    const inside = this.game.walkable?.(new V3(nx, 0, nz)) !== false;
    if (!inside) alt = Math.max(alt, Math.min(2, this.altitude()));   // no landing outside the fair
    alt = Math.min(Math.max(0, alt), FLY.MAX_ALT);
    if (alt < 0.05 && this.altitude() >= 0.05) { alt = 0; this.flyV.set(0, 0, 0); this.setFly(false); }   // touched down: walking again
    this.group.position.x += m.x; this.group.position.z += m.z; this.group.position.y = this.boost + alt + (this.game.viewOffset?.y || 0);
    this.group.updateMatrixWorld(true);
  }
  _body() {
    const phys = this.game.phys, head = this.head();
    if (!this.body || this.bodyWorld !== phys.world) {
      this.bodyWorld = phys.world;
      this.cc = phys.world.createCharacterController(0.02);
      this.cc.setSlideEnabled(true);
      const d = RAPIER.ColliderDesc.capsule(0.62, 0.22).setCollisionGroups(groups(G.PLAYER, G.STATIC)).setTranslation(head.x, 1.04, head.z);
      this.body = phys.world.createCollider(d);
    }
  }
  _slide(move) {
    const phys = this.game.phys, head = this.head();
    if (this.altitude() > 0.05) return this._move3(move);   // walking in the air
    if (!this.body || this.bodyWorld !== phys.world) {
      // a standing-person capsule that only bumps into solid scenery (feet start 20 cm up, so deck edges don't trip you)
      this.bodyWorld = phys.world;
      this.cc = phys.world.createCharacterController(0.02);
      this.cc.setSlideEnabled(true);
      const d = RAPIER.ColliderDesc.capsule(0.62, 0.22).setCollisionGroups(groups(G.PLAYER, G.STATIC)).setTranslation(head.x, 1.04, head.z);
      this.body = phys.world.createCollider(d);
    }
    this.body.setTranslation({ x: head.x, y: 1.04, z: head.z });
    this.cc.computeColliderMovement(this.body, { x: move.x, y: 0, z: move.z }, undefined, groups(G.PLAYER, G.STATIC));
    const m = this.cc.computedMovement();
    if (m.x * m.x + m.z * m.z < 1e-7) return;   // a tiny push-back from a counter you're leaning on: ignore it, so the view never trembles
    const next = new V3(head.x + m.x, 0, head.z + m.z);
    if (this.game.walkable?.(next) === false) return;
    this.group.position.x += m.x; this.group.position.z += m.z;
    this.group.updateMatrixWorld(true);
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

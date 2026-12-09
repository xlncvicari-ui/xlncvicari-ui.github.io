// Kinling Clash: the game shell. Builds the room and the kitchen island, runs the loop, enters VR or mixed reality,
// and hands the table to one mode at a time: home (menus, your party on the table), battle, explore (a place you search).
//
// Mixed reality: the island becomes your real kitchen counter. Point at the counter (the Quest finds the surface),
// pull the trigger to put the play mat there, turn it with the stick, pull again to confirm. The room and the virtual
// island hide; only the mat, the kinlings and the menus show over your kitchen.
//
// Without a headset (PC): right-drag to turn round the table, wheel to zoom, the mouse is your pointer (left click =
// trigger), 1 2 3 call moves, Esc goes home. Handy for testing; the headset is the real way to play.
import { THREE, V3, Q, clamp, HEADLESS } from './core/util.js';
import { Input } from './core/input.js';
import { UI } from './core/ui.js';
import { FX } from './game/fx.js';
import { Sfx } from './game/sfx.js';
import { Save } from './game/save.js';
import { buildRoom, buildTable, skyFor } from './view/world.js';
import { loadCreatures } from './view/kinview.js';
import { TABLE } from './sim/arena.js';
import { AFFINITIES } from './data/affinities.js';
import { BY_SPECIES } from './data/roster.js';
import { HomeMode } from './game/home.js';
import { BattleMode } from './game/battlemode.js';
import { ExploreMode } from './game/explore.js';
import { Wrist } from './game/wrist.js';
import { buildGlove } from './game/look.js';

export async function createGame(canvas) { await loadCreatures(); return new Game(canvas); }

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType('local-floor');
    this.scene = new THREE.Scene();
    this.bg = new THREE.Color('#2a2622'); this.scene.background = this.bg;
    // you
    this.rig = new THREE.Group(); this.scene.add(this.rig);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.02, 60);
    this.rig.add(this.camera);
    // the room, its lights, the island
    this.world = new THREE.Group(); this.scene.add(this.world);
    this.room = buildRoom(); this.world.add(this.room.group);
    for (const l of this.room.lights) this.scene.add(l);
    this.table = buildTable(); this.world.add(this.table.group);
    this.top = this.table.top;
    this.fx = new FX(this.top);
    // input, menus, sound, saves
    this.input = new Input();
    this.input.attachXR(this.renderer, this.rig);
    this.ui = new UI(this);
    this.audio = new Sfx(this);
    this.save = new Save();
    this.audio.vol.sfx = this.save.settings.sfx ?? 0.9;
    this.time = 0; this.mode = null; this.xrKind = null; this.place = null;
    // what this game can get from the Meta account: only store purchases, and only inside the Horizon Store (the
    // Digital Goods API). Meta's sign-in and user id are for native and Unity apps; web games don't get them (2026-12).
    this.account = { storePurchases: typeof window !== 'undefined' && 'getDigitalGoodsService' in window, signIn: null };
    this._pointers();
    this.wrist = new Wrist(this);
    this.applyLook();
    this._desktop();
    addEventListener('resize', () => this._resize()); this._resize();
  }
  start() {
    this.goHome();
    let last = performance.now();
    this.renderer.setAnimationLoop(() => {
      const now = performance.now(), dt = clamp((now - last) / 1000, 0.001, 0.05); last = now;
      this.frame(dt);
      this.renderer.render(this.scene, this.camera);
    });
  }

  // ------------------------------------------------------------------ modes
  setMode(m) { try { this.mode?.dispose(); } catch (e) { console.error(e); } this.fx.clear(); this.mode = m; this.setLight(m.biomeLight || null); }
  // A place brings its own light to the table (dim and blue for night places); home is the kitchen's own warm light.
  setLight(biome) {
    const [hemi, sun, lamp] = this.room.lights;
    if (!this._light0) this._light0 = { sky: hemi.color.clone(), ground: hemi.groundColor.clone(), hemi: hemi.intensity, sunC: sun.color.clone(), sun: sun.intensity, lamp: lamp.intensity };
    const L0 = this._light0;
    if (!biome) { hemi.color.copy(L0.sky); hemi.groundColor.copy(L0.ground); hemi.intensity = L0.hemi; sun.color.copy(L0.sunC); sun.intensity = L0.sun; lamp.intensity = L0.lamp; this.bg.set('#2a2622'); return; }
    const L = skyFor(biome).light;
    hemi.color.copy(L.hemiSky); hemi.groundColor.copy(L.hemiGround); hemi.intensity = L.hemi; sun.color.copy(L.sunColor); sun.intensity = L.sun;
    lamp.intensity = biome.night ? 0.25 : L0.lamp * 0.6;
    this.bg.set(biome.night ? '#0e1016' : '#2a2622');
  }
  goHome(opts) { this.setMode(new HomeMode(this, opts)); }
  startBattle(opts) { this.setMode(new BattleMode(this, opts)); }
  explore(biomeId) { this.setMode(new ExploreMode(this, biomeId)); }
  useMove(slot) { this.mode?.useMove?.(slot); }
  onNeedSend(side) { this.mode?.onNeedSend?.(side); }
  onFaint(ev) { this.mode?.onFaint?.(ev); }
  onBattleEvent(ev) { this.mode?.onBattleEvent?.(ev); }

  // ------------------------------------------------------------------ the frame
  frame(dt) {
    if (this.paused) return;
    this.time += dt;
    const xr = this.renderer.xr.isPresenting;
    this.input.mode = xr ? 'xr' : 'driver';
    if (!xr) this._desktopFrame(dt);
    this.input.update(dt);
    // KC.scripted = true: pretend controllers (input.driver) play instead of the mouse, to test the VR hand paths
    if (!xr && !this.scripted) this._desktopAim();
    if (this.placing) this._placeFrame(dt);
    else {
      this.wrist.update(dt);
      this.ui.update();
      try { this.mode?.update(dt); } catch (e) { console.error('mode error', e); if (!this._modeErr) { this._modeErr = true; setTimeout(() => { this._modeErr = false; this.goHome(); }, 50); } }
    }
    this.room.update(dt); this.table.update(dt);
    this.fx.update(dt);
    this._pointerFrame();
    const cam = this.camera.getWorldPosition(new V3()), right = new V3(1, 0, 0).applyQuaternion(this.camera.getWorldQuaternion(new Q()));
    this.audio.setListener(cam, right);
  }

  // ------------------------------------------------------------------ helpers for modes
  sfx(name, pos = null, strength = 0.6) { this.audio.play(name, { pos: pos ? this.top.localToWorld(pos.clone()) : null, strength }); }
  haptic(kind, big = false) {
    const h = this.input.hands;
    if (kind === 'hurt') for (const x of h) x.pulse(big ? 0.6 : 0.25, big ? 70 : 30);
    else if (kind === 'hit') h[1].pulse(big ? 0.45 : 0.15, big ? 50 : 20);
  }
  say(side, text, pos, color) { this.fx.text(text, pos.clone().setY(0.2), { color, size: 0.03, life: 1.3, rise: 0.05 }); }
  affColor(k) { return AFFINITIES[BY_SPECIES[k.species].aff].color; }
  // Where a hand's pointer meets the table top, in table space, or null (menus win: pointing at a panel is not the table).
  tablePoint(h) {
    if (!h.connected || this.ui.hits[h.index]) return null;
    const inv = this.top.matrixWorld.clone().invert();
    const o = h.aimPos.clone().applyMatrix4(inv), d = h.aimDir.clone().transformDirection(inv);
    if (d.y > -1e-3) return null;
    const t = -o.y / d.y; if (t <= 0 || t > 6) return null;
    const p = o.addScaledVector(d, t);
    if (Math.abs(p.x) > TABLE.w / 2 + 0.05 || Math.abs(p.z) > TABLE.d / 2 + 0.05) return null;
    return p;
  }
  // Is the pointer on a kinling? (a generous ball round each one)
  pointedAt(h, items) {
    if (!h.connected) return null;
    const inv = this.top.matrixWorld.clone().invert();
    const o = h.aimPos.clone().applyMatrix4(inv), d = h.aimDir.clone().transformDirection(inv).normalize();
    let best = null, bd = Infinity;
    for (const it of items) {
      const c = new V3(it.x, (it.h || 0.08) * 0.5, it.z), r = Math.max(0.05, (it.r || 0.05) * 1.4);
      const t = c.clone().sub(o).dot(d); if (t < 0) continue;
      const dist = o.clone().addScaledVector(d, t).distanceTo(c);
      if (dist < r && t < bd) { bd = t; best = it; }
    }
    return best;
  }

  // ------------------------------------------------------------------ pointers (a laser from each hand)
  _pointers() {
    this.lasers = [0, 1].map(() => {
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
      line.frustumCulled = false; line.visible = false;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false }));
      dot.renderOrder = 60; dot.visible = false;
      this.scene.add(line, dot);
      return { line, dot };
    });
    this.handMeshes = [null, null];   // your gloves (applyLook builds them)
  }
  // Your gloves, in your team color and style, with your emblem (the wrist menu's Look tab).
  applyLook() {
    const look = this.save.coach.look;
    this.handMeshes = this.handMeshes.map((old, i) => {
      if (old) { this.scene.remove(old); old.userData.dispose?.(); }
      const g = buildGlove(look, i); g.visible = false; this.scene.add(g); return g;
    });
    this.mode?.panel?.redraw?.();
  }
  // Raise or lower the whole table a little (the wrist menu), on top of where it was placed.
  applyTableLift() { this.world.position.y = (this._worldY || 0) + (this.save.settings.tableLift || 0); }
  _pointerFrame() {
    const xr = this.renderer.xr.isPresenting;
    for (const h of this.input.hands) {
      const L = this.lasers[h.index], hm = this.handMeshes[h.index];
      hm.visible = xr && h.connected; if (hm.visible) { hm.position.copy(h.pos); hm.quaternion.copy(h.quat); hm.userData.update?.(this.time); }
      if (h.uiOff) { L.line.visible = L.dot.visible = false; continue; }
      let at = null;
      const ui = this.ui.hits[h.index];
      if (ui) at = ui.point;
      else if (!h.held) { const p = this.tablePoint(h); if (p) at = this.top.localToWorld(p.clone()); }
      const show = h.connected && !h.held && (xr || h.index === 1) && !!at && !this.hideLasers;
      L.line.visible = show && xr; L.dot.visible = show;
      if (!show) continue;
      const a = L.line.geometry.attributes.position;
      a.setXYZ(0, h.aimPos.x, h.aimPos.y, h.aimPos.z); a.setXYZ(1, at.x, at.y, at.z); a.needsUpdate = true;
      L.dot.position.copy(at);
      L.dot.scale.setScalar(0.6 + h.aimPos.distanceTo(at) * 0.6);
    }
  }

  // ------------------------------------------------------------------ desktop (no headset)
  _desktop() {
    this.dk = { yaw: 0, pitch: 0.55, dist: 1.75, mx: 0, my: 0, drag: false, down: false, keys: new Set() };
    if (HEADLESS) return;
    const c = this.canvas;
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('pointerdown', e => {
      this.audio.unlock();
      this.dk.mx = e.clientX / innerWidth * 2 - 1; this.dk.my = -(e.clientY / innerHeight) * 2 + 1; this.dk.py = e.clientY;
      if (e.button === 2) { this.dk.drag = true; this.dk.lx = e.clientX; this.dk.ly = e.clientY; }
      if (e.button === 0) { this.dk.down = true; this.dk.clicked = true; this.dk.downY = e.clientY; }
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointerup', e => { if (e.button === 2) this.dk.drag = false; if (e.button === 0) this.dk.down = false; });
    c.addEventListener('pointermove', e => {
      this.dk.mx = e.clientX / innerWidth * 2 - 1; this.dk.my = -(e.clientY / innerHeight) * 2 + 1; this.dk.py = e.clientY;
      if (this.dk.drag) { this.dk.yaw -= (e.clientX - this.dk.lx) * 0.006; this.dk.pitch = clamp(this.dk.pitch + (e.clientY - this.dk.ly) * 0.004, 0.15, 1.35); this.dk.lx = e.clientX; this.dk.ly = e.clientY; }
    });
    c.addEventListener('wheel', e => { this.dk.dist = clamp(this.dk.dist * (1 + Math.sign(e.deltaY) * 0.1), 0.6, 3.5); }, { passive: true });
    addEventListener('keydown', e => {
      if (e.repeat) return;
      this.audio.unlock();
      const k = e.key.toLowerCase();
      if (k === '1' || k === '2' || k === '3') this.useMove(+k);
      else if (k === 'tab') { e.preventDefault(); this.wrist.toggle(); }
      else if (k === 'escape') { if (this.wrist.open) this.wrist.close(); else if (this.mode?.back) this.mode.back(); else this.goHome(); }
      else this.mode?.onKey?.(k);
    });
  }
  _desktopFrame() {
    const d = this.dk, tgt = new V3(0, TABLE.h + 0.12, -0.05);
    this.camera.position.set(tgt.x + Math.sin(d.yaw) * Math.cos(d.pitch) * d.dist, tgt.y + Math.sin(d.pitch) * d.dist, tgt.z + Math.cos(d.yaw) * Math.cos(d.pitch) * d.dist);
    this.camera.lookAt(tgt);
    this.rig.position.set(0, 0, 0); this.rig.rotation.set(0, 0, 0);
  }
  _desktopAim() {
    const h = this.input.hands[1], l = this.input.hands[0];
    const ray = new THREE.Raycaster(); ray.setFromCamera({ x: this.dk.mx, y: this.dk.my }, this.camera);
    h.aimPos.copy(ray.ray.origin); h.aimDir.copy(ray.ray.direction);
    h.aimQuat.setFromUnitVectors(new V3(0, 0, -1), ray.ray.direction);
    h.pos.copy(ray.ray.origin).addScaledVector(ray.ray.direction, 0.4);
    h.trigger = this.dk.down || this.dk.clicked ? 1 : 0;   // a click shorter than a frame still counts
    l.connected = false;
    // re-run the button edges with the mouse state (the driver already ran)
    h._prev.trigger = h._mousePrev || false;
    const now = h.trigger > 0.5; this.dk.clicked = false;
    h.edges = {}; if (now && !h._prev.trigger) h.edges.triggerDown = true; if (!now && h._prev.trigger) h.edges.triggerUp = true;
    h._prev.trigger = now; h._mousePrev = now;
  }
  _resize() {
    if (HEADLESS || this.renderer.xr.isPresenting) return;
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
  }

  // ------------------------------------------------------------------ VR and mixed reality
  async enterXR(kind = 'vr') {
    this.audio.unlock();
    if (!navigator.xr) throw new Error('WebXR is not available in this browser');
    const ar = kind === 'mr';
    const session = await navigator.xr.requestSession(ar ? 'immersive-ar' : 'immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'hit-test', 'plane-detection'] });
    try { this.renderer.xr.setFoveation(1); } catch { }
    await this.renderer.xr.setSession(session);
    try { if (session.updateTargetFrameRate && session.supportedFrameRates?.includes?.(72)) await session.updateTargetFrameRate(72); } catch { }
    this.xrKind = kind;
    this.camera.position.set(0, 0, 0); this.camera.rotation.set(0, 0, 0);
    this._mixed(ar);
    session.addEventListener('visibilitychange', () => {
      this.paused = session.visibilityState !== 'visible';
      try { if (this.paused) this.audio.ctx?.suspend(); else this.audio.ctx?.resume(); } catch { }
    });
    session.addEventListener('end', () => { this.paused = false; this.xrKind = null; this._mixed(false); this.placing = null; this.world.position.set(0, 0, 0); this.world.rotation.set(0, 0, 0); this._resize(); });
    if (ar) setTimeout(() => this.startPlacing(), 400);
    else setTimeout(() => this.recenter(), 400);
    return session;
  }
  _mixed(on) {
    this.scene.background = on ? null : this.bg;
    this.room.group.visible = !on;
    // in mixed reality only the top of the island stays: the board on your real counter
    for (const ch of this.table.group.children) if (ch !== this.top && !isAncestor(ch, this.top)) ch.visible = !on;
  }
  // Put the island in front of you, you standing at its near edge (VR).
  recenter() {
    const head = this.camera.getWorldPosition(new V3());
    const fwd = new V3(0, 0, -1).applyQuaternion(this.camera.getWorldQuaternion(new Q())); fwd.y = 0; fwd.normalize();
    const yaw = Math.atan2(-fwd.x, -fwd.z);
    this.world.rotation.set(0, yaw, 0);
    const edge = new V3(0, 0, TABLE.d / 2 + 0.35).applyAxisAngle(new V3(0, 1, 0), yaw);
    this._worldY = 0;
    this.world.position.set(head.x - edge.x, this.save.settings.tableLift || 0, head.z - edge.z);
  }
  // Mixed reality: aim at your counter and pull the trigger to put the board there.
  async startPlacing() {
    const session = this.renderer.xr.getSession(); if (!session) return;
    this.placing = { source: null, ref: null, yaw: 0, ok: false };
    this.world.visible = true;
    try {
      const ref = this.renderer.xr.getReferenceSpace();
      const src = [...session.inputSources].find(s => s.handedness === 'right') || session.inputSources[0];
      if (session.requestHitTestSource && src) this.placing.source = await session.requestHitTestSource({ space: src.targetRaySpace });
      this.placing.ref = ref;
    } catch (e) { console.warn('hit test unavailable', e); }
    if (!this.reticle) {
      this.reticle = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.08, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7ad8ff }));
      this.scene.add(this.reticle);
    }
    this.reticle.visible = true;
  }
  _placeFrame(dt) {
    const P = this.placing, h = this.input.hands[1];
    const frame = this.renderer.xr.getFrame?.();
    let hit = null;
    if (P.source && frame) { const r = frame.getHitTestResults(P.source)[0]; if (r) { const pose = r.getPose(P.ref); if (pose) hit = new V3().setFromMatrixPosition(new THREE.Matrix4().fromArray(pose.transform.matrix)); } }
    if (!hit && h.connected) hit = h.aimPos.clone().addScaledVector(h.aimDir, 0.7).setY(Math.max(0.7, h.aimPos.y - 0.25));   // no counter found: hold it in front
    if (hit) {
      P.yaw += -(Math.abs(h.stick.x) > 0.3 ? h.stick.x : 0) * dt * 1.6;
      const head = this.camera.getWorldPosition(new V3());
      const toHead = Math.atan2(head.x - hit.x, head.z - hit.z);
      this.reticle.position.copy(hit);
      this.world.rotation.set(0, toHead + P.yaw, 0);
      this._worldY = hit.y - TABLE.h;
      this.world.position.set(hit.x, this._worldY + (this.save.settings.tableLift || 0), hit.z);
    }
    if (h.down('trigger') || this.input.hands[0].down('trigger')) { this.placing = null; this.reticle.visible = false; this.sfx('send'); }
  }
}
function isAncestor(a, b) { let o = b; while (o) { if (o === a) return true; o = o.parent; } return false; }

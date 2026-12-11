// Lantern Fair: the game. Builds the world, runs the loop, enters VR, and wires menus, rounds, prizes and sound.
// On a PC (no headset) you can look around with the mouse, click menus, click where to throw, and press P to let a
// helper play your turn: handy for testing. The headset is the real way to play.
import { THREE, V3, Q, clamp, rng } from './core/util.js';
import { Core, initRapier } from './core/core.js';
import { Phys } from './core/phys.js';
import { Rig } from './core/rig.js';
import { UI, setMenuStyle } from './core/ui.js';
import { FX } from './core/fx.js';
import { Pointer } from './core/pointer.js';
import { Audio } from './core/audio.js';
import { Music } from './game/music.js';
import { THEMES } from './game/themes.js';
import { Fair, SPAWN } from './game/fair.js';
import { Profiles } from './game/profiles.js';
import { Menus } from './game/menus.js';
import { Round } from './game/round.js';
import { COMFORT } from './game/data.js';
import { petGeometry } from './game/cosmetics.js';
import { loadBooths } from './booths/index.js';
import { Net } from './net/net.js';
import { HiddenLanterns } from './game/lanterns.js';
import { Figure, SELF_LAYER } from './game/avatar.js';
import { Mirror } from './game/mirror.js';
import { SkyBoard, mirrorPose, GIANT } from './game/skyboard.js';
import { LuckyBalls } from './game/hunt.js';
import { Travel } from './game/travel.js';
import { ballMaterial, gloveMaterial } from './game/skins.js';
import { Dream, dreamOn, noteGlow } from './game/dream.js';
import { bakeShadows } from './game/bakeshadow.js';
import { Visitors, makeRagdoll, removeRagdoll } from './game/npcs.js';
import { Toys } from './game/toys.js';
import { KitTable } from './game/kittable.js';
import { Weather } from './game/weather.js';
import { Wrist } from './game/wrist.js';

// Physics must be loaded before anything builds a world, so make the game through this.
export async function createGame(canvas) { await initRapier(); return new Game(canvas); }

export class Game extends Core {
  constructor(canvas) {
    const profiles = new Profiles();
    super({ theme: profiles.global.theme });
    this.profiles = profiles;
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType('local-floor');
    this.rig = new Rig(this);
    this.input.attachXR(this.renderer, this.rig.group);
    this.input.mode = 'driver';
    this.audio = new Audio(this);
    this.audio.vol.music = profiles.global.music; this.audio.vol.sfx = profiles.global.sfx;
    this.music = new Music(this.audio);
    this.walkable = p => this.fair?.walkable(p);
    this.activePlayer = profiles.active[0];
    this.round = null; this.auto = false; this.stats = { frames: 0, slow: 0 };
    this.net = new Net(this);
    this._desktop();
    addEventListener('resize', () => this._resize()); this._resize();
  }

  async start() {
    await initRapier();
    try { await Promise.all([document.fonts.load(`700 40px Fredoka`), document.fonts.load(`500 40px Fredoka`)]); } catch { }
    this.classes = await loadBooths();
    await this.buildWorld(this.theme.id);
    this.rig.place(SPAWN.pos, SPAWN.yaw);
    let last = performance.now();
    this.renderer.setAnimationLoop((t) => {
      const now = performance.now(), dt = clamp((now - last) / 1000, 0.001, 0.05); last = now;
      this.frame(dt);
      this.renderer.render(this.renderScene || this.scene, this.rig.camera);
    });
  }

  // (Re)build everything that lives in the scene: used at start and when you switch fairs.
  async buildWorld(themeId) {
    const base = THEMES[themeId] || THEMES.boardwalk, t = this.profiles.global.time || 'auto', hr = new Date().getHours();
    // Auto (default): the fair follows your clock, day from 7 to 17, lanterns and stars in the evening and at night
    const night = base.night && (t === 'night' || (t === 'auto' && (hr >= 17 || hr < 7)));
    // night: the same fair after dark (its own sky, fog and light; booths keep their colors, lanterns glow brighter)
    this.theme = night ? { ...base, ...base.night, night: base.night, isNight: true, tag: base.tag + ', after dark' } : base;
    for (const x of this.fair?.extras || []) { try { x.dispose?.(); } catch { } }   // mini golf, karts: let go before the world goes
    this.driving = null; this.rig.locked = false;
    if (this.phys) { try { this.phys.world.free(); } catch { } }
    this.scene = new THREE.Scene();
    this.phys = new Phys();
    this.ground = this.phys.fixed({ type: 'box', hx: 400, hy: 0.5, hz: 400 }, new V3(0, -0.5, 0), null, { mat: 'ground', tag: 'ground' });
    this.phys.onSound = (name, k, p) => this.audio.play(name, { pos: p, strength: k });
    this.scene.add(this.rig.group, this.rig.arc, this.rig.ring);
    this._mcache = new Map();
    this.glowSink = dreamOn(this) ? [] : null;   // the dreamy look collects every light for its halos
    setMenuStyle(this.theme.realm || 'earth');   // every world's boards in its own colours
    this.ui = new UI(this); this.fx = new FX(this); this.pointer = new Pointer(this);
    this.fair = await new Fair(this).build(this.classes);
    this.booths = this.fair.booths;
    this.lanterns = new HiddenLanterns(this);
    this.visitors?.dispose?.(); this.visitors = new Visitors(this);   // the fairgoers are ragdolls you can play with
    this.toys = new Toys(this);                                        // booth things you carry off, trash-can trick shots
    this.knocked = null;
    this.weather = new Weather(this);   // now and then a breeze, gusts or light air changes how things fly
    this.menus = new Menus(this); this.menus.build();
    this.kitTable = new KitTable(this);
    this.wrist = new Wrist(this);   // look at your left wrist: a quick menu   // pick your ball, mitts and this world's kit where you arrive
    this._hands(); this._pet();
    // you as others see you (mirror, see-yourself view, the giant in the sky), the mirror by the shop, the sky board,
    // this world's lucky ball, and the rocket pad with the sky gate
    this.viewOffset = null; this.remoteGiants = null;
    this.self = new Figure(this, { layer: SELF_LAYER }); this.scene.add(this.self.group);
    const sr = this.menus.shopRoot;
    this.mirror = sr ? new Mirror(this, sr.localToWorld(new V3(2.75, 0, -0.35)), sr.rotation.y - 0.35) : null;
    this.skyboard = new SkyBoard(this);
    this.hunt = new LuckyBalls(this);
    this.travel = new Travel(this);
    this.dream = new Dream(this);
    bakeShadows(this);   // the sun's shadows, worked out once for this world
    this.setQuality?.(this.quality || 0);
    this.setActivePlayer(this.activePlayer || this.profiles.active[0]);
    if (this.audio.ctx) this.music.start(this.theme.music);
  }
  // A booth that throws an error is switched off (its turn ends with what it scored) instead of stopping the whole fair.
  boothFailed(b, e) {
    if (b._broken) return; b._broken = true;
    console.error('booth stopped after an error:', b.info.id, e);
    try { if (b.state === 'play' || b.state === 'wrap') b.finish(); } catch { }
    this.fx?.say?.('This booth needs a fix. Try another one!', b.kit.toWorld([0, 1.8, -1]));
  }
  setQuality(q) {
    this.quality = q;
    const d = this.dream; if (d?.halo) d.halo.visible = q < 1; if (d?.dust) d.dust.visible = q < 1;
    for (const P of this.fair?.people || []) P.m.visible = q < 2;
    if (this.mirror?.mesh) this.mirror.off = q >= 3;
  }
  noteGlow(geom, root, color, owner) { noteGlow(this, geom, root, color, owner); }
  setLook(v) { if (this.round?.state === 'playing') return; this.profiles.global.look = v; this.profiles.save(); this.loadTheme(this.theme.id, true); }
  setTimeOfDay(t) { if (this.round?.state === 'playing') return; this.profiles.global.time = t; this.profiles.save(); this.loadTheme(this.theme.id, true); }
  async loadTheme(id, force = false) {
    if (this.round?.state === 'playing' || (id === this.theme.id && !force)) return;
    this.profiles.global.theme = id; this.profiles.save();
    this.rig.fadeTo(1, async () => {
      await this.buildWorld(id);
      this.rig.place(SPAWN.pos, SPAWN.yaw);
      this.rig.fadeTo(0);
    });
  }

  // ------------------------------------------------------------------ the frame
  frame(dt) {
    // the Quest menu is open or the headset is off: everything waits (a store requirement), sound is paused too
    if (this.paused) return;
    this._rideFrame();
    this.time += dt; this.stats.frames++; if (dt > 1 / 60) this.stats.slow++;
    this._keepFrameRate(dt);
    this.tickTimers(dt);
    const xr = this.renderer.xr.isPresenting;
    this.input.mode = xr ? 'xr' : 'driver';
    if (!xr) this._desktopFrame(dt);
    this.input.update(dt);
    if (!xr) this._desktopAim();
    // in the rocket: only the cockpit runs (the next world is built behind the fade when you arrive)
    if (this.travel?.trip) { this.rig.update(dt); this.travel.update(dt); this.ui.update(); return; }
    for (const h of this.input.hands) if (h.down('a') && !h.held && !this.driving) { if (h.index === 0) this.skyboard?.toggle(); else this.setView(); }
    for (const h of this.input.hands) if (h.down('b')) { if (this.skyboard?.open) this.skyboard.toggle(false); else if (this.driving) this.driving.exit?.(); else if (this.riding) this.leaveWheel(); else this.menus.togglePocket(); }
    this.ui.update();
    this._walkUpAndPlay();
    this.rig.update(dt);
    for (const b of this.booths) if (b.state !== 'idle' && !b._broken) { try { b.update(dt); } catch (e) { this.boothFailed(b, e); } }
    this.phys.step(dt);
    for (const b of this.booths) if (b.state !== 'idle' && !b._broken) { try { b.afterPhysics?.(); } catch (e) { this.boothFailed(b, e); } }
    this.toys?.update(dt);
    this.kitTable?.update(dt);
    this.visitors?.update(dt);
    this._knockedFrame(dt);
    const head = this.rig.head();
    this.fair.update(dt, head);
    this.fx.update(dt);
    this.pointer.update(dt, this.activePlayer);
    this._handsFrame(); this._petFrame(dt, head);
    this.net.update(dt);
    this.lanterns?.update(dt, this.time);
    this.hunt?.update(dt, this.time);
    this.travel?.update(dt);
    this._seatsFrame();
    this._selfFrame();
    this._freePlayFrame();
    this._wheelMatFrame(dt);
    this.skyboard?.update();
    this.menus?.wagerFrame?.();
    this.wrist?.update(dt);
    this.luckyOn = this.profiles.global.lucky !== false && !this.round?.campaign;   // lucky extra shots (base.js _lucky)
    // safety: nothing may leave you stuck unable to walk (a booth that locked the sticks and was quit mid-turn)
    if (this.rig.locked && !this.driving && !this.skyboard?.open && !this.knocked && !this.booths.some(b => b.state === 'play' || b.state === 'wrap')) this.rig.locked = false;
    this.weather?.update?.(dt);
    this.dream?.update(dt, head);
    this._remoteGiantsFrame();
    this._cometTrail(dt);
    const right = new V3(1, 0, 0).applyQuaternion(this.rig.camera.getWorldQuaternion(new Q()));
    this.audio.setListener(head, right);
  }

  // Frame-rate keeper (in VR): if frames run long for 2 s, show other booths' moving parts only closer; if there is
  // room to spare for 8 s, let them come back. Your own booth always shows everything.
  _keepFrameRate(dt) {
    if (!this.renderer.xr.isPresenting || !this.fair) return;
    const k = this.fk ||= { t: 0, n: 0, sum: 0, good: 0 };
    k.t += dt; k.n++; k.sum += dt;
    if (k.t < 2) return;
    const avg = k.sum / k.n; k.t = 0; k.n = 0; k.sum = 0;
    // Late frames make the world judder in the headset (it feels like the ground shaking), so when frames run late the
    // fair sheds its extras in steps, most decorative first, and brings them back once there's time to spare:
    //   1 glow halos and stardust   2 the wandering visitors   3 the magic mirror and far booths' moving parts
    const f = this.fair, q = this.quality || 0;
    if (avg > 1 / 68) { k.good = 0; if (q < 3) this.setQuality(q + 1); else if (f.dynRange > 5) f.dynRange = Math.max(5, f.dynRange - 2.5); }
    else if (avg < 1 / 76) { k.good += 2; if (k.good >= 8) { k.good = 0; if (f.dynRange < 12) f.dynRange = Math.min(12, f.dynRange + 2); else if (q > 0) this.setQuality(q - 1); } }
  }

  // ------------------------------------------------------------------ players
  setActivePlayer(p) {
    if (!p) return;
    this.activePlayer = p;
    const s = p.settings;
    this.rig.walk = s.move !== 'teleport';
    this.fitHeight(this.renderer.xr.isPresenting);
    this.rig.snapDeg = s.snap || COMFORT.SNAP_DEFAULT;
    this.input.dominant = (s.hand === 'auto' || !s.hand ? p.handSeen : s.hand) === 'left' ? 0 : 1;
    this._pet();
    this._mitts();
    this.self?.setLook(p);
    this.lanterns?.refresh();
    this.hunt?.refresh();
    this.kitTable?.build();
  }
  applySettings() { this.setActivePlayer(this.activePlayer); }
  // Height. 'auto' (the default): whoever is wearing the headset gets their eyes to about 1.55 m if they are shorter or
  // sitting (eyes under 1.35 m), so every counter sits at chest height and they can see into every booth. Measured at
  // each turn and when VR starts; changed only behind a fade. A number picks a fixed boost instead.
  fitHeight(withFade = false) {
    const s = this.activePlayer?.settings || {};
    let boost = 0;
    if (s.height === 'auto' || s.height == null) {
      if (this.renderer.xr.isPresenting) {
        const eye = this.rig.head().y - this.rig.group.position.y;
        boost = eye > 0.3 && eye < 1.35 ? Math.min(0.7, 1.55 - eye) : 0;
      }
    } else boost = COMFORT.HEIGHT_BOOST[s.height] || 0;
    this.seated = null;
    if (Math.abs(boost - this.rig.boost) < 0.04) return;
    if (withFade) this.rig.fadeTo(1, () => { this.rig.setBoost(boost); this.rig.fadeTo(0); }); else this.rig.setBoost(boost);
  }
  applyLook() { this._pet(); this._mitts(); this.self?.setLook(this.activePlayer); this.net.shareLook(); }
  _mitts() { const p = this.activePlayer; if (!p || !this.handObjs) return; const m = gloveMaterial(p.look?.glove, p.color); if (!m) return; for (const o of this.handObjs) o.traverse(c => { if (c.isMesh) c.material = m; }); }

  // ------------------------------------------------------------------ seeing yourself
  // The see-yourself view (A on the right controller): your view steps back 2.3 m and up behind your figure, so you see
  // yourself in the fair in everything you've won. Your head still moves the view one to one (nothing else moves it),
  // you can walk and fly, and snap turns swing round your figure. A again, or starting a turn, steps you back in.
  setView(on = !this.viewOffset, instant = false) {
    if (!!on === !!this.viewOffset || (on && (this.travel?.trip || this.riding))) return;
    if (on && this.round?.state === 'playing' && ['play', 'wrap'].includes(this.round.booth?.state)) return;
    const apply = () => {
      if (on) { const f = this.rig.forward(); this.viewOffset = new V3(-f.x * 2.3, 0.75, -f.z * 2.3); this.rig.group.position.add(this.viewOffset); this.rig.camera.layers.enable(SELF_LAYER); }
      else { const o = this.viewOffset; this.viewOffset = null; if (!instant) this.rig.group.position.sub(o); this.rig.camera.layers.disable(SELF_LAYER); }
      this.rig.group.updateMatrixWorld(true);
    };
    if (instant || this.headless) apply(); else { this.audio.play('turn'); this.rig.fadeTo(1, () => { apply(); this.rig.fadeTo(0); }); }
  }
  // Your figure follows your headset and controllers every frame (it's what the mirror, the view and the sky giant show).
  _selfFrame() {
    if (!this.self) return;
    const off = this.viewOffset || new V3(), cam = this.rig.camera, xr = this.renderer.xr.isPresenting;
    const head = cam.getWorldPosition(new V3()).sub(off), hq = cam.getWorldQuaternion(new Q());
    const hands = this.input.hands.map(h => ({ on: h.connected && (xr || h.index === 1), pos: h.pos.clone().sub(off), quat: h.quat }));
    this.self.pose(head, hq, hands, this.rig.group.position.y - this.rig.boost - off.y);
  }
  // Your ball skin on every plain ball while it's your turn (booths call this when a turn begins).
  skinBalls(b, p) {
    const m = ballMaterial(p?.look?.ball);
    for (const it of b.items) { if (!it.skinnable) continue; it._mat0 ||= it.obj.material; it.obj.material = m || it._mat0; }
  }
  // The Comet Ball leaves a trail of little stars.
  _cometTrail(dt) {
    const b = this.round?.state === 'playing' ? this.round.booth : null;
    if (!b || b.player?.look?.ball !== 'ball-comet' || !this.fx?.add) return;
    this._ct = (this._ct || 0) - dt; if (this._ct > 0) return; this._ct = 0.025;
    for (const it of b.items) if (it.skinnable && it.state === 'flying' && it.body.linvel) { const v = it.body.linvel(); if (v.x * v.x + v.y * v.y + v.z * v.z > 4) this.fx.add({ pos: it.position.clone(), vel: new V3((Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.2), life: 0.6, size: 0.03, color: Math.random() < 0.5 ? '#bff4ff' : '#ffffff', shape: 'star', drag: 2, spin: 4 }); }
  }
  setMusic(v) { v = clamp(Math.round(v * 10) / 10, 0, 1); this.profiles.global.music = v; this.profiles.save(); this.audio.setVolume('music', v); }

  // Tickets from anywhere outside a booth (trick shots, mini golf, kart laps, wagers): a popup and the ticket sound.
  awardTickets(p, n, why = '', pos = null) {
    if (!p || !(n > 0)) return 0;
    const got = this.profiles.earn(p, n, why);
    const at = pos || this.rig.head().add(this.rig.forward().multiplyScalar(1.2));
    this.fx?.popup?.(`${why ? why + ' ' : ''}+${got} tickets`, at, p, { color: '#ffd27a', size: 0.3, rise: 0.3 });
    this.audio.play('ticket'); this.menus?.board?.redraw?.();
    return got;
  }

  // ------------------------------------------------------------------ knocked over
  // Someone's toy hits you on the head while you're not playing a booth (2026-12-10, the owner: "you will ragdoll to the
  // ground and then get back up, with a funny fall"). Your own view is never thrown about: a blink, and you watch your
  // figure tumble from a couple of metres back (your head still moves the view one to one), then it pops back up and a
  // second blink puts you back in your own eyes, with stars round your head for a moment.
  knockdown(dir = new V3(0, 0, -1)) {
    if (this.knocked || this.headless || this.travel?.trip || this.riding || this.driving || this.skyboard?.open || this.viewOffset) return;
    const b = this.round?.state === 'playing' ? this.round.booth : null;
    if (b && (b.state === 'play' || b.state === 'wrap')) return;
    this.knocked = { t: 0, rd: null };
    this.audio.play('thunk', { strength: 1 }); this.audio.play('boing', { strength: 0.8 });
    for (const h of this.input.hands) h.pulse(1, 180);
    this.rig.fadeTo(1, () => {
      const head = this.rig.head(), yaw = this.rig.headYaw(), p = this.activePlayer;
      this.setView(true, true);
      if (this.self) this.self.group.visible = false;
      this.rig.locked = true;
      const rd = makeRagdoll(this, p?.look || {}, p?.skin, new V3(head.x, 0, head.z), yaw + Math.PI, 4.3, this.material(0, 'vertex'));
      // you topple mostly away from where you're watching from (so you see the whole fall), a little the way you were hit
      const fwd = new V3(-Math.sin(yaw), 0, -Math.cos(yaw)), d = dir.clone().setY(0); if (d.lengthSq() < 0.01) d.copy(fwd); d.normalize().multiplyScalar(0.4).addScaledVector(fwd, 0.6).normalize();
      rd.parts.head.body.applyImpulse({ x: d.x * 2.4, y: 0.6, z: d.z * 2.4 }, true);
      rd.parts.torso.body.applyImpulse({ x: d.x * 1.2, y: 0.4, z: d.z * 1.2 }, true);
      this.knocked.rd = rd;
      this.rig.fadeTo(0);
    }, 0.08);
  }
  _knockedFrame(dt) {
    const k = this.knocked; if (!k?.rd) return;
    k.t += dt;
    if (k.t < 2.8 || k.up) return;
    k.up = true;
    this.rig.fadeTo(1, () => {
      removeRagdoll(this, k.rd);
      if (this.self) this.self.group.visible = true;
      this.rig.locked = false;
      this.setView(false, true);
      this.knocked = null;
      this.audio.play('boing', { strength: 0.5 });
      const head = this.rig.head();
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; this.fx?.add?.({ pos: head.clone().add(new V3(Math.cos(a) * 0.25, 0.2, Math.sin(a) * 0.25)), vel: new V3(-Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5), life: 1.4, size: 0.035, color: '#ffe066', shape: 'star', drag: 0.2, spin: 5 }); }
      this.fx?.say?.('Bonk! Back on your feet.', head.clone().add(this.rig.forward().multiplyScalar(1.3)));
      this.rig.fadeTo(0);
    }, 0.12);
  }

  // ------------------------------------------------------------------ sitting, and the Ferris wheel
  // Point at any bench, log, lounger, bleacher, hammock or blanket and pull the trigger: you sit there (your eyes at a
  // seated height). Walking or hopping away stands you back up.
  _seatsFrame() {
    if (!this.fair?.seats?.length || this.riding || this.driving) return;
    const b = this.round?.state === 'playing' ? this.round.booth : null;
    if (b && (b.state === 'play' || b.state === 'wrap')) return;
    for (const h of this.input.hands) {
      if (!h.connected || h.held || !h.down('trigger') || this.ui?.wants?.(h)) continue;
      let best = null, bd = 0.5;
      for (const s of this.fair.seats) {
        const c = s.pos.clone(); c.y += s.h + 0.15;
        const to = c.sub(h.aimPos), along = to.dot(h.aimDir);
        if (along < 0.3 || along > 9) continue;
        const d = to.addScaledVector(h.aimDir, -along).length();
        if (d < bd) { bd = d; best = s; }
      }
      if (best) { this.sit(best); break; }
    }
  }
  sit(s) {
    this.audio.play('ui');
    this.rig.fadeTo(1, () => {
      const eye = this.rig.head().y - this.rig.group.position.y;
      this.rig.setBoost(s.h + 0.72 - eye);
      this.rig.place(s.pos, s.yaw);
      this.seated = s;
      this.rig.fadeTo(0);
    });
  }
  standUp() { if (this.seated) this.fitHeight(false); }
  // Walk onto the boarding mat in front of the Ferris wheel and stay a moment: you step into the next seat.
  _wheelMatFrame(dt) {
    const W = this.fair?.wheel;
    if (!W?.board || this.riding || this.travel?.trip || (this.round?.state === 'playing' && !this.round.free)) { this._mat = 0; return; }
    const h = this.rig.head();
    if (Math.hypot(h.x - W.board.x, h.z - W.board.z) < 0.7 && this.rig.altitude() < 0.1) {
      if (!this._mat) this.fx?.say?.('Stay on the mat to board', h.clone().add(this.rig.forward().multiplyScalar(1.2)));
      this._mat = (this._mat || 0) + dt; if (this._mat > 1.2) { this._mat = 0; this.rideWheel(); }
    } else this._mat = 0;
  }
  // One slow loop on the Ferris wheel (about two minutes), in a gondola that stays level, soft edges on. B or Y gets off.
  rideWheel() {
    const W = this.fair?.wheel;
    if (!W || this.riding || (this.round?.state === 'playing' && !this.round.free)) return;
    this.menus?.pocket?.show(false);
    this.rig.fadeTo(1, () => {
      let best = 0, by = Infinity;
      for (let i = 0; i < W.n; i++) { const p = W.gondola(i); if (p.y < by) { by = p.y; best = i; } }
      this.seated = null;
      this.rig.setBoost(0);
      const gp = W.gondola(best), eye = this.rig.head().y - this.rig.group.position.y;
      this.rig.place(new V3(gp.x, gp.y - 0.28 - eye, gp.z - 0.06), Math.PI);   // seated on the bench, eyes above the lap bar
      this.riding = { i: best, off: this.rig.group.position.clone().sub(gp), turned: 0, last: W.group.rotation.z };
      this.rig.teleportOn = false; W.speed = 0.055; this.rig.extraEdges = 0.3;
      this.rig.fadeTo(0);
      this.fx.say('Enjoy the view. B or Y gets you off.', this.rig.head().add(this.rig.forward().multiplyScalar(1.4)));
    });
  }
  _rideFrame() {
    const r = this.riding, W = this.fair?.wheel;
    if (!r || !W) return;
    this.rig.group.position.copy(W.gondola(r.i)).add(r.off);
    this.rig.group.updateMatrixWorld(true);
    r.turned += W.group.rotation.z - r.last; r.last = W.group.rotation.z;
    if (r.turned >= Math.PI * 2) this.leaveWheel();
  }
  leaveWheel() {
    const W = this.fair?.wheel;
    if (!this.riding || !W) return;
    this.rig.fadeTo(1, () => {
      this.riding = null; W.speed = 0.035; this.rig.extraEdges = 0; this.rig.teleportOn = true;
      this.rig.setBoost(0);
      this.rig.place(new V3(W.at.x + 1.8, 0, W.at.z + 3.8), 0 + Math.PI);   // beside the boarding mat, not on it
      this.fitHeight(false);
      this.rig.fadeTo(0);
    });
  }

  // ------------------------------------------------------------------ rounds
  startRound(size) {
    if (this.net.online) {
      if (!this.net.isHost) { this.fx.say("The room's host starts the round", this.rig.head().add(this.rig.forward().multiplyScalar(1.4))); return; }
      const order = [{ id: this.net.id, name: this.activePlayer.onlineName, look: this.activePlayer.look, color: this.activePlayer.color, skin: this.activePlayer.skin }, ...[...this.net.members.values()].map(m => m.info)];
      const draw = new Round(this, { size, players: [] });
      this.net.send('event', { e: 'round', size, ids: draw.ids, variants: draw.variants, order, hostOnly: true });
      return this._onlineRound(draw.ids, order, draw.variants);
    }
    if (this.round?.state === 'playing') this.round.quit();
    this.menus.card.show(false);
    this.round = new Round(this, { size, players: this.profiles.active });
    this.round.start();
  }
  _onlineRound(ids, order, variants = null) {
    if (this.round?.state === 'playing') this.round.quit();
    this.menus.card.show(false);
    const players = order.map(o => o.id === this.net.id ? this.activePlayer : { id: o.id, name: o.name, look: o.look || {}, color: o.color, skin: o.skin, remote: true, settings: { line: 'regular' } });
    this.round = new Round(this, { size: ids.length, players, ids, online: true, variants });
    this.round.start();
  }
  onNetEvent(m) {
    if (m.e === 'round') this._onlineRound(m.ids, m.order, m.variants);
    else if (m.e === 'turnDone') this.round?.remoteDone?.(m);
    else if (m.e === 'endRound') { this.round?.quit(); this.net.endRemote(); this.goHome(); }
    else if (m.e === 'sky') this._remoteGiant(m);
    else if (m.e === 'bonk' && m.to === this.net.id) this.knockdown(new V3(...(m.dir || [0, 0, -1])));
  }
  // Someone in the room opened their sky board: their giant floats in the sky for everyone, copying them.
  _remoteGiant(m) {
    const G = (this.remoteGiants ||= new Map()), old = G.get(m.id);
    if (old) { this.scene.remove(old.fig.group); G.delete(m.id); }
    const mem = this.net.members.get(m.id);
    if (!m.on || !mem?.avatar || !m.at) return;
    const fig = new Figure(this, { layer: 0 });
    fig.setLook({ look: mem.info.look, skin: mem.info.skin, color: mem.info.color });
    fig.group.position.set(...m.at); fig.group.rotation.y = m.yaw; fig.group.scale.setScalar(GIANT);
    this.scene.add(fig.group);
    G.set(m.id, { fig, yaw: m.yaw - Math.PI, av: mem.avatar });
  }
  _remoteGiantsFrame() {
    for (const [id, x] of this.remoteGiants || []) {
      if (!this.net.members.has(id)) { this.scene.remove(x.fig.group); this.remoteGiants.delete(id); continue; }
      const a = x.av, [hp, hq] = a.c.h, hand = k => a.t[k] ? { on: true, pos: a.c[k][0], quat: a.c[k][1] } : { on: false };
      mirrorPose(x.fig, x.yaw, hp, hq, [hand('l'), hand('r')], Math.max(0, hp.y - 1.6));
    }
  }
  // A campaign stage: you alone, the stage's booths in its fixed layouts, then stars and records.
  startCampaign(stage) {
    if (this.round?.state === 'playing') this.round.quit();
    this.menus.card.show(false);
    this.round = new Round(this, { size: stage.ids.length, players: [this.activePlayer], ids: stage.ids, variants: stage.variants, campaign: stage });
    this.round.start();
  }
  freePlay(booth) {
    if (this.round?.state === 'playing') return;
    this.round = new Round(this, { size: 1, players: [this.activePlayer], free: true, only: booth.info.id });
    this.round.start();
  }
  // Free play the natural way: walk up to any booth and pick something up; a free turn starts right there (same layout,
  // no teleport). When you've played it and walked away, the booth quietly changes its layout for next time.
  _walkUpAndPlay() {
    if (this.riding || this.driving || (this.round?.state === 'playing') || this.viewOffset) return;
    const head = this.rig.head();
    for (const h of this.input.hands) {
      if (!h.connected || h.held || !(h.down('grip') || h.down('trigger')) || this.ui?.wants?.(h)) continue;
      for (const b of this.booths) {
        if (b.state === 'play' || b.state === 'wrap') continue;
        if (b.kit.toWorld([0, 0, b.lines.regular]).distanceTo(new V3(head.x, 0, head.z)) > 2.8) continue;
        const it = b.items.find(i => i.state === 'rest' && i.position.distanceTo(h.holdPoint()) < 0.25);
        if (!it) continue;
        this.round = new Round(this, { size: 1, players: [this.activePlayer], free: true, only: b.info.id, variants: { [b.info.id]: b.variant } });
        this.round.state = 'playing'; this.round.i = 0; this.round.turn = 0; this.round.arrived = true;
        b.onDone = res => this.round.turnDone(b, this.activePlayer, res);
        b.beginTurn(this.activePlayer);
        this.menus.turnBanner?.(this.round, b, this.activePlayer);
        return;
      }
    }
  }
  // Endless free play ends when you walk away from the booth (more than 4 m from where you stand to play it).
  _freePlayFrame() {
    const r = this.round;
    if (!r?.free || r.state !== 'playing' || !r.arrived) return;   // only once you're standing at the booth
    const b = r.booth; if (!b) return;
    const stand = b.kit.toWorld([0, 0, b.line]), head = this.rig.head();
    if (Math.hypot(head.x - stand.x, head.z - stand.z) > 4 || this.rig.altitude() > 3) r.leaveFree();
  }
  freeRoam() { this.rig.teleportOn = true; this.fx.say('Walk up to any booth and press Play', this.rig.head().add(this.rig.forward().multiplyScalar(1.5))); }
  endRound() { if (this.round?.online) this.net.send('event', { e: 'endRound' }); this.round?.quit(); this.net.endRemote(); this.goHome(); }
  goHome() { this.menus.card.show(false); this.rig.teleportOn = true; this.rig.goTo(SPAWN.pos, SPAWN.yaw); }
  goShop() {
    const m = this.menus; m.shopWho = Math.max(0, this.profiles.active.indexOf(this.activePlayer)); m._figLook(); m.shop.redraw();
    this.rig.teleportOn = true;
    this.rig.goTo(m.shopRoot.localToWorld(new V3(0.1, 0, 1.25)), m.shopRoot.rotation.y);
  }
  onRoundEnd(r) { if (!r.free) this.menus.showResults(r); this.menus.board.redraw(); }
  onTurnBegan(r, b, p) {
    if (!this.renderer.xr.isPresenting) { this.driver.clear(); this.driver.pose('left', b.kit.toWorld([-0.25, 1.0, b.line + 0.3])); this.driver.pose('right', b.kit.toWorld([0.25, 1.0, b.line + 0.3])); }
    if (this.auto) b.bot(this.driver, this.autoSkill ?? 0.7, rng(this.stats.frames)).catch(e => console.error('bot', e));
  }

  // ------------------------------------------------------------------ hands, pet
  // Soft mitten hands in the player's color (the thumb on the inside of each hand).
  _hands() {
    this.gloveMat = this.gloveMat || new THREE.MeshLambertMaterial({ color: this.activePlayer?.color || '#ffd166' });
    const make = side => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10).scale(1, 0.7, 1.35), this.gloveMat));
      const th = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6).scale(1, 1, 1.8), this.gloveMat);
      th.position.set(side * 0.04, 0.008, -0.01); g.add(th);
      this.scene.add(g);
      return g;
    };
    this.handObjs = [make(1), make(-1)];
  }
  _handsFrame() {
    this.input.hands.forEach((h, i) => {
      const o = this.handObjs[i];
      o.visible = h.connected && (this.renderer.xr.isPresenting || i === 1) && !this.viewOffset;
      o.position.copy(h.pos); o.quaternion.copy(h.quat);
    });
  }
  _pet() {
    if (this.petMesh) { this.scene.remove(this.petMesh); this.petMesh.geometry.dispose(); this.petMesh = null; }
    const geo = petGeometry(this.activePlayer?.look?.pet);
    if (!geo) return;
    this.petMesh = new THREE.Mesh(geo, this.material(0, 'vertex'));
    this.petMesh.scale.setScalar(1.4);
    this.scene.add(this.petMesh);
    this.petAt = null;
  }
  _petFrame(dt, head) {
    const m = this.petMesh; if (!m) return;
    const r = this.round, b = r?.state === 'playing' ? r.booth : null;
    let want;
    if (b && (b.state === 'play' || b.state === 'wrap')) want = b.kit.toWorld([-(b.shell?.w || 3) / 2 + 0.35, 0.97, -0.6]);
    else { const fwd = this.rig.forward(), side = new V3(-fwd.z, 0, fwd.x); want = head.clone().addScaledVector(side, -0.6).addScaledVector(fwd, 0.5); want.y = Math.max(0.05, head.y - 1.25); }
    if (!this.petAt || this.petAt.distanceTo(want) > 6) this.petAt = want.clone();
    this.petAt.lerp(want, 1 - Math.exp(-dt * 2.5));
    m.position.copy(this.petAt); m.position.y += Math.abs(Math.sin(this.time * 3)) * 0.02;
    const look = head.clone(); look.y = m.position.y; m.lookAt(look);
  }

  // ------------------------------------------------------------------ desktop (testing without a headset)
  _resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false); this.rig.camera.aspect = w / h; this.rig.camera.updateProjectionMatrix();
  }
  _desktop() {
    this.dk = { yaw: 0, pitch: 0, keys: new Set(), mouse: new THREE.Vector2(), drag: null, click: 0 };
    const c = this.canvas, d = this.dk;
    const at = e => { const r = c.getBoundingClientRect(); d.mouse.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
    c.addEventListener('pointerdown', e => { at(e); d.drag = { x: e.clientX, y: e.clientY, moved: false }; this.audio.unlock(); if (!this.music.timer) this.music.start(this.theme.music); });
    c.addEventListener('pointermove', e => {
      at(e);
      if (d.drag && (e.buttons & 1)) { const dx = e.clientX - d.drag.x, dy = e.clientY - d.drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) d.drag.moved = true; if (d.drag.moved) { d.yaw -= e.movementX * 0.004; d.pitch = clamp(d.pitch - e.movementY * 0.004, -1.2, 1.2); } }
    });
    c.addEventListener('pointerup', () => { if (d.drag && !d.drag.moved) d.click = 1; d.drag = null; });
    addEventListener('keydown', e => {
      d.keys.add(e.key.toLowerCase());
      const k = e.key.toLowerCase();
      if (k === 'escape' || k === 'm') this.menus.togglePocket();
      if (k === 'p') { const b = this.round?.booth; if (b?.state === 'play') b.bot(this.driver, 0.75, rng(Date.now())); }
      if (k === 'q') this.rig.snap(1); if (k === 'e') this.rig.snap(-1);
      if (k === 'tab') { e.preventDefault(); this.wrist?.toggle(); }
      if (k === 'v') this.setView(); if (k === 'x') this.skyboard?.toggle();
    });
    addEventListener('keyup', e => d.keys.delete(e.key.toLowerCase()));
  }
  _desktopFrame(dt) {
    const d = this.dk, cam = this.rig.camera;
    cam.rotation.set(d.pitch, d.yaw, 0, 'YXZ');
    if (this.rig.teleportOn) {
      const mv = new V3((d.keys.has('d') ? 1 : 0) - (d.keys.has('a') ? 1 : 0), 0, (d.keys.has('s') ? 1 : 0) - (d.keys.has('w') ? 1 : 0));
      const fy = (d.keys.has('r') ? 1 : 0) - (d.keys.has('f') ? 1 : 0);
      if (fy && this.rig.flyOn) this.rig._move3(new V3(0, fy * dt * 3, 0));
      if (mv.lengthSq() && this.rig.altitude() > 0.05) { mv.normalize().applyAxisAngle(new V3(0, 1, 0), this.rig.group.rotation.y + d.yaw).multiplyScalar(dt * 4); this.rig._move3(mv); }
      else if (mv.lengthSq()) { mv.normalize().applyAxisAngle(new V3(0, 1, 0), this.rig.group.rotation.y + d.yaw).multiplyScalar(dt * 3); const np = this.rig.group.position.clone().add(mv); if (this.fair.walkable(np)) this.rig.group.position.copy(np); }
    }
    // the right hand rests in front of you; menus are clicked through it
    const h = this.input.hands[1];
    if (!this.driver.busy && !h.held) this.driver.pose('right', cam.localToWorld(new V3(0.22, -0.28, -0.45)), cam.getWorldQuaternion(new Q()));
    // a click waits one frame so the menu ray has caught up with the mouse, then acts, then lets go
    if (d.click === 1) d.click = 2;
    else if (d.click === 2) {
      d.click = 3;
      const ui = this.ui.hits[1];
      if (ui?.button) { h.trigger = 1; return; }
      this._desktopClick();
    } else if (d.click === 3) { d.click = 0; h.trigger = 0; }
  }
  _desktopAim() {
    const h = this.input.hands[1], cam = this.rig.camera;
    const ray = new THREE.Raycaster(); ray.setFromCamera(this.dk.mouse, cam);
    h.aimPos.copy(ray.ray.origin); h.aimDir.copy(ray.ray.direction);
    h.aimQuat.setFromUnitVectors(new V3(0, 0, -1), h.aimDir);
  }
  _desktopClick() {
    const h = this.input.hands[1], hit = this.phys.ray(h.aimPos, h.aimDir, 40);
    const b = this.round?.state === 'playing' || this.round?.free ? this.round.booth : null;
    if (b && b.state === 'play' && hit && !b.items[0]?.tool && b.items.some(i => i.state === 'rest')) {
      const p = this.driver.hand('right').holdPoint(), dist = hit.point.distanceTo(p);
      b.botThrow(this.driver, hit.point, { time: 0.3 + dist * 0.09, skill: 0.85 });
      return;
    }
    if (this.rig.teleportOn && hit && hit.normal.y > 0.8 && hit.point.y < 0.25 && hit.info?.tag !== 'noteleport' && this.fair.walkable(hit.point)) this.rig.goTo(hit.point, this.rig.headYaw());
  }

  // ------------------------------------------------------------------ VR
  async enterVR() {
    this.audio.unlock();
    if (!navigator.xr) throw new Error('WebXR is not available in this browser');
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
    try { this.renderer.xr.setFoveation(1); } catch { }
    await this.renderer.xr.setSession(session);
    try { if (session.updateTargetFrameRate && session.supportedFrameRates?.includes?.(72)) await session.updateTargetFrameRate(72); } catch { }
    this.music.start(this.theme.music);
    this.dk.pitch = 0;
    this.rig.camera.rotation.set(0, 0, 0);
    setTimeout(() => this.rig.place(SPAWN.pos, SPAWN.yaw), 300);
    setTimeout(() => this.fitHeight(true), 1500);
    session.addEventListener('visibilitychange', () => {
      this.paused = session.visibilityState !== 'visible';
      try { if (this.paused) this.audio.ctx?.suspend(); else this.audio.ctx?.resume(); } catch { }
    });
    session.addEventListener('end', () => {
      this.paused = false; this.input.mode = 'driver'; this.rig.camera.position.set(0, 1.6, 0); this.rig.place(SPAWN.pos, SPAWN.yaw); });
    return session;
  }

  // ------------------------------------------------------------------ test hooks
  // Play a whole round with helpers (no headset): LF.autoRound(9).then(r => r.log)
  autoRound(size = 9, skill = 0.7) {
    this.auto = true; this.autoSkill = skill;
    this.startRound(size);
    const r = this.round;
    return new Promise(res => { const t = setInterval(() => { if (r.state !== 'playing') { clearInterval(t); this.auto = false; res(r); } }, 250); });
  }
}

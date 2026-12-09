// Getting to other worlds (2026-12-08, owner: "a rocket ship or a slingshot the user sits in, but it needs to be
// non-motion-sickness making, so anybody young or old can play").
//  - The ROCKET PAD behind the welcome board: walk up, pick a destination on its sign. You sit in a snug cockpit; a
//    countdown, a rumble in your hands, then the planet ahead slowly grows in the big front window while stars drift by.
//    The cockpit around you never moves and fills the edges of your view, so your eyes and your inner ear agree (the
//    same reason a car passenger looking ahead feels fine). About 12 seconds, then a fade and you step out on the new
//    world's pad.
//  - The SKY GATE: a golden ring high above the pad. Fly through it (click the right stick to fly)
//    and you take the same trip (from Earth to Europa; from any other world, home to Earth).
// The board's Fair tab can send you too.
import { THREE, V3, HEADLESS, FONT } from '../core/util.js';
import { Kit, paint } from '../core/kit.js';
import { Panel, btn, MENU, panelBg } from '../core/ui.js';
import { THEMES } from './themes.js';
import { jupiter } from './europa.js';

export const PAD = new V3(0, 0, 16);
export const PAD_EXIT = { pos: new V3(0, 0, 12.4), yaw: 0 };
export const GATE = new V3(0, 30, 24);
const TRIP = 12;   // seconds in the cockpit

const realmOf = id => THEMES[id]?.realm || 'earth';

export class Travel {
  constructor(game) {
    this.game = game;
    if (HEADLESS) return;
    this._pad(); this._gate();
  }
  // Where the rocket goes from here: Europa from Earth; from Europa, home to the Earth fair you came from.
  destination() { return realmOf(this.game.theme.id) === 'earth' ? 'europa' : (this.game.profiles.global.lastEarth || 'boardwalk'); }

  _pad() {
    const g = this.game, p = g.theme.pal, k = new Kit(g, g.scene, null), X = PAD.x, Z = PAD.z;
    k.cyl(3.2, 3.4, 0.16, [X, 0.08, Z], p.metal, { seg: 32, collide: true });
    k.torus(3.05, 0.06, [X, 0.17, Z], p.gold, { rot: [Math.PI / 2, 0, 0], seg: 48, glow: true });
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; k.sphere(0.07, [X + Math.sin(a) * 2.8, 0.2, Z + Math.cos(a) * 2.8], i % 2 ? p.bulb : p.cloth1, { glow: true, seg: 6 }); }
    // the rocket: a friendly tin toy, door open toward the plaza
    const RZ = Z + 1.2;
    k.cyl(0.95, 1.05, 4.4, [X, 2.6, RZ], p.white, { seg: 24, collide: true });
    for (const y of [1.2, 3.6]) k.cyl(1.07, 1.07, 0.28, [X, y, RZ], p.red, { seg: 24 });
    k.cone(0.96, 2.2, [X, 5.9, RZ], p.red, { seg: 24 }); k.sphere(0.14, [X, 7.05, RZ], p.gold, { glow: true, seg: 8 });
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + Math.PI / 3; k.box(0.12, 1.6, 1.0, [X + Math.sin(a) * 1.25, 1.05, RZ + Math.cos(a) * 1.25], p.red, { rot: [0, a, 0] }); }
    k.cyl(0.7, 0.85, 0.5, [X, 0.45, RZ], p.metal, { seg: 20 });
    k.torus(0.34, 0.06, [X, 4.6, RZ - 0.97], p.gold, { seg: 24 }); k.cyl(0.3, 0.3, 0.04, [X, 4.6, RZ - 0.96], 0xbff4ff, { rot: [Math.PI / 2, 0, 0], glow: true, seg: 20 });
    k.box(0.9, 1.7, 0.06, [X, 1.6, RZ - 1.0], p.dark);                       // the open door
    k.box(0.9, 0.06, 1.2, [X, 0.55, RZ - 1.55], p.metal, { rot: [-0.4, 0, 0] });   // its ramp
    k.commit();
    // the departures sign
    this.sign = g.ui.add(new Panel(g.ui, 1.6, 1.35, (x, pn) => this._drawSign(x, pn), { px: 420 }));
    this.sign.mesh.position.set(X + 2.3, 1.45, Z - 2.2); this.sign.mesh.rotation.y = Math.atan2(-2.3, -5.8);   // facing the plaza
    g.scene.add(this.sign.mesh);
  }
  // Every world you can fly to from here (Earth means the Earth fair you came from).
  _drawSign(x, pn) {
    const g = this.game, W = pn.cw, H = pn.ch, here = realmOf(g.theme.id);
    panelBg(x, pn, MENU.teal);
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = MENU.text; x.font = `700 54px ${FONT}`;
    x.fillText('Star Rocket', W / 2, 52);
    const ok = !(g.round?.state === 'playing' && !g.round.free);
    const dests = [['earth', g.profiles.global.lastEarth || 'boardwalk', 'Earth', 'home: ' + THEMES[g.profiles.global.lastEarth || 'boardwalk'].name],
      ['europa', 'europa', 'Europa', 'zen beach resort on an ice moon'], ['mars', 'mars', 'Mars', 'Art Deco resort in a red canyon'], ['titan', 'titan', 'Titan', 'Venetian carnival on Saturn’s moon']].filter(d => d[0] !== here);
    dests.forEach(([realm, id, name, sub], i) => btn(x, pn, 'go' + realm, 'Fly to ' + name, 40, 110 + i * 125, W - 80, 112, () => this.go(id), { color: MENU.teal, size: 0.36, sub, enabled: ok }));
    x.font = `500 22px ${FONT}`; x.fillStyle = MENU.muted;
    x.fillText('Or fly up through the golden Sky Gate above the pad.', W / 2, H - 40);
  }
  _gate() {
    const g = this.game;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.28, 12, 64), new THREE.MeshBasicMaterial({ color: 0xffd27a, fog: false }));
    ring.position.copy(GATE); g.scene.add(ring);
    this.swirl = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec2 vu; void main(){ vu = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float t; varying vec2 vu; void main(){ vec2 p = vu*2.0-1.0; float r = length(p), a = atan(p.y,p.x);
        float s = sin(a*5.0 + r*10.0 - t*1.5)*0.5+0.5; vec3 c = mix(vec3(0.35,0.55,1.0), vec3(1.0,0.85,0.55), s);
        gl_FragColor = vec4(c, (0.18 + 0.25*s) * smoothstep(1.0, 0.7, r)); }`,
    });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(4.3, 48), this.swirl);
    disc.position.copy(GATE); g.scene.add(disc);
  }

  update(dt) {
    const g = this.game;
    if (this.swirl) this.swirl.uniforms.t.value += dt;
    if (this.trip) return this._tripFrame(dt);
    // flying through the sky gate
    if (g.rig.flying || g.rig.altitude() > 10) {
      const h = g.rig.head();
      if (Math.abs(h.z - GATE.z) < 0.7 && Math.hypot(h.x - GATE.x, h.y - GATE.y) < 4.2) this.go(this.destination());
    }
  }

  // ------------------------------------------------------------------ the trip
  go(dest) {
    const g = this.game;
    if (HEADLESS || this.trip || !THEMES[dest] || g.riding) return;
    if (g.round?.state === 'playing') { if (!g.round.free) return; g.round.quit(); }
    if (realmOf(g.theme.id) === 'earth') g.profiles.global.lastEarth = g.theme.id;
    g.profiles.global.theme = dest; g.profiles.save();   // the next launch opens where you are
    g.menus?.pocket?.show(false); g.skyboard?.toggle(false); g.setView?.(false);
    g.rig.teleportOn = false;
    this.trip = { dest, t: 0, phase: 'in', said: -1 };
    g.audio?.play('teleport');
    g.rig.fadeTo(1, () => this._enterCockpit());
  }
  _enterCockpit() {
    const g = this.game, T = this.trip, S = new THREE.Scene(), p = g.theme.pal;
    S.background = new THREE.Color(0x02030a);
    S.add(new THREE.HemisphereLight(0xdfe8ff, 0x403040, 1.1));
    const key = new THREE.DirectionalLight(0xfff0dc, 1.4); key.position.set(3, 4, 6); S.add(key);   // the far sun, behind you, lights the way ahead
    // stars all round, drifting gently past the window
    const n = 1600, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const v = new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(60 + Math.random() * 200); pos.set([v.x, v.y, v.z], i * 3); }
    T.stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false }));
    S.add(T.stars);
    // where you're going, straight ahead through the window
    T.target = new THREE.Group(); T.target.position.set(0, 4, -330); S.add(T.target);
    if (T.dest === 'mars') {
      T.target.add(planet(28, (x, w, h) => { x.fillStyle = '#c8603a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '120,50,30' : '230,150,100'},0.45)`; x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 50, 5 + Math.random() * 20, Math.random() * 3, 0, 7); x.fill(); } x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, 10); x.fillRect(0, h - 12, w, 12); }));
    } else if (T.dest === 'titan') {
      const S = new THREE.Group(); S.position.set(80, 50, -200); S.rotation.set(0.4, 0.2, 0.3); T.target.add(S);
      S.add(planet(60, (x, w, h) => { for (let i = 0; i < 16; i++) { x.fillStyle = ['#f0dcb0', '#d8b080', '#f4e6c8', '#c89a68'][i % 4]; x.fillRect(0, i * h / 16, w, h / 16 + 1); } }));
      const ring = new THREE.Mesh(new THREE.RingGeometry(75, 130, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8d0a0, transparent: true, opacity: 0.6, side: THREE.DoubleSide })); S.add(ring);
      T.target.add(planet(24, (x, w, h) => { const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#e8a850'); gr.addColorStop(1, '#c8803a'); x.fillStyle = gr; x.fillRect(0, 0, w, h); }));
    } else if (T.dest === 'europa') {
      const J = jupiter(T.target, [0.7, 0.3, 0.6], { moons: false }); J.position.set(-90, 60, -260);
      T.target.add(planet(26, (x, w, h) => { x.fillStyle = '#efe6d2'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(150,80,50,0.55)'; for (let i = 0; i < 40; i++) { x.lineWidth = 1 + Math.random() * 2; x.beginPath(); let px = Math.random() * w, py = Math.random() * h; x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (Math.random() - 0.5) * 120; py += (Math.random() - 0.5) * 40; x.lineTo(px, py); } x.stroke(); } }));
    } else {
      T.target.add(planet(30, (x, w, h) => { x.fillStyle = '#2f6fc0'; x.fillRect(0, 0, w, h); x.fillStyle = '#4f9a5a'; for (let i = 0; i < 12; i++) { x.beginPath(); x.ellipse(Math.random() * w, h * 0.2 + Math.random() * h * 0.6, 20 + Math.random() * 40, 10 + Math.random() * 25, Math.random() * 3, 0, 7); x.fill(); } x.fillStyle = 'rgba(255,255,255,0.8)'; for (let i = 0; i < 40; i++) { x.beginPath(); x.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 40, 3 + Math.random() * 6, 0, 0, 7); x.fill(); } }));
    }
    T.target.scale.setScalar(0.25);
    // the cockpit: a snug round room, open at the front like a big windscreen
    const k = new Kit(g, S, null);
    k.cyl(1.7, 1.7, 0.1, [0, -0.05, 0], p.metal, { seg: 32 });
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - Math.PI) < 0.95) continue;   // leave the front open
      k.box(0.42, 2.6, 0.08, [Math.sin(a) * 1.7, 1.3, Math.cos(a) * 1.7], i % 2 ? p.white : p.cream, { rot: [0, a, 0] });
    }
    k.cyl(1.75, 1.75, 0.12, [0, 2.62, 0], p.red, { seg: 32 });
    const dome = new THREE.SphereGeometry(1.75, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2); dome.translate(0, 2.6, 0); k.parts.push(paint(dome, p.white, { ground: false }));
    // the windscreen frame: two posts, a top beam, and soft strip lights along the walls
    for (const s of [-1, 1]) { k.box(0.12, 2.6, 0.14, [s * 1.38, 1.3, -0.99], p.gold, { rot: [0, s * 0.95, 0] }); k.box(0.04, 1.6, 0.04, [s * 1.25, 1.5, -0.75], p.bulb, { glow: true, rot: [0, s * 0.95, 0] }); }
    k.box(2.9, 0.16, 0.16, [0, 2.45, -1.0], p.gold);
    for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - Math.PI) < 1.1 || i % 3) continue; k.box(0.06, 0.06, 0.3, [Math.sin(a) * 1.62, 2.1, Math.cos(a) * 1.62], p.bulb2, { glow: true, rot: [0, a, 0] }); }
    k.box(1.8, 0.7, 0.5, [0, 0.55, -1.25], p.dark); k.box(1.8, 0.08, 0.6, [0, 0.92, -1.2], p.metal, { rot: [-0.3, 0, 0] });
    for (let i = 0; i < 9; i++) k.sphere(0.035, [-0.6 + i * 0.15, 0.97, -1.12], [p.red, p.yellow, p.green, p.blue][i % 4], { glow: true, seg: 6 });
    k.box(0.7, 0.9, 0.12, [0, 0.45, 0.55], p.cloth1); k.box(0.7, 1.0, 0.12, [0, 1.0, 0.75], p.cloth1);
    k.commit();
    T.screen = new Panel(g.ui, 0.7, 0.32, (x, pn) => { panelBg(x, pn, MENU.teal); x.fillStyle = MENU.text; x.textAlign = 'center'; x.textBaseline = 'middle'; const msg = T.msg || 'Buckle up!'; x.font = `700 ${Math.min(pn.ch * 0.45, pn.cw * 1.6 / Math.max(4, msg.length))}px ${FONT}`; x.fillText(msg, pn.cw / 2, pn.ch / 2 + 4); }, { px: 400 });
    T.screen.mesh.position.set(0, 1.12, -1.02); T.screen.mesh.rotation.x = -0.35; S.add(T.screen.mesh);
    T.scene = S;
    S.add(g.rig.group);
    g.rig.place(new V3(0, 0, 0), 0);
    g.renderScene = S;
    T.phase = 'ride';
    g.rig.fadeTo(0);
  }
  _tripFrame(dt) {
    const g = this.game, T = this.trip;
    if (T.phase !== 'ride') return;
    T.t += dt;
    const say = (i, msg, hap = 0) => { if (T.said >= i) return; T.said = i; T.msg = msg; T.screen.redraw(); if (hap) for (const h of g.input.hands) h.pulse(hap, 120); g.audio?.play(i < 3 ? 'tick' : 'whoosh', { strength: 1 }); };
    if (T.t > 0.8) say(0, '3', 0.2); if (T.t > 1.8) say(1, '2', 0.3); if (T.t > 2.8) say(2, '1', 0.4);
    if (T.t > 3.8) say(3, 'Next stop: ' + ({ europa: 'Europa', mars: 'Mars', titan: 'Titan' }[realmOf(T.dest)] || 'Earth'), 0.7);
    if (T.t > 3.8 && T.t < 5.2 && Math.floor(T.t * 12) % 2 === 0) for (const h of g.input.hands) h.pulse(0.25, 40);   // the engine rumble, in your hands only
    // the destination grows slowly in the window; the stars drift past far away
    const k = Math.min(1, Math.max(0, (T.t - 3.8) / (TRIP - 4.5)));
    T.target.scale.setScalar(0.25 + 1.15 * k * k);
    T.target.position.z = -330 + 120 * k;
    const sp = T.stars.geometry.attributes.position;
    for (let i = 0; i < sp.count; i++) { let z = sp.getZ(i) + dt * 5 * Math.min(1, k * 4); if (z > 220) z -= 440; sp.setZ(i, z); }
    sp.needsUpdate = true;
    if (T.t > TRIP && T.phase === 'ride') {
      T.phase = 'out';
      g.rig.fadeTo(1, async () => {
        await g.buildWorld(T.dest);
        g.renderScene = null;
        g.rig.place(PAD_EXIT.pos, PAD_EXIT.yaw);
        this.trip = null;
        g.rig.teleportOn = true;
        g.rig.fadeTo(0);
        const D = THEMES[T.dest];
        g.later(0.6, () => g.fx?.say?.(`Welcome to ${realmOf(T.dest) === 'earth' ? D.name : D.name}!`, g.rig.head().add(g.rig.forward().multiplyScalar(1.6))));
      });
    }
  }
}

function planet(r, paint) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; paint(c.getContext('2d'), 512, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.SphereGeometry(r, 40, 24), new THREE.MeshLambertMaterial({ map: t }));
}

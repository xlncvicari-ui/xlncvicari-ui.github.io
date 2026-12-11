// The fairground: an oval of booths round a plaza, every booth facing in, so from any booth you turn round and see the
// whole fair. Strings of lanterns run from posts between the booths up to a tall lantern pole in the middle (the fair's
// name), a Ferris wheel turns slowly behind the plaza, and each theme dresses the world beyond the booths.
// Everything static is merged into a handful of meshes; far booths hide their moving parts to keep the headset smooth.
import { THREE, V3, Q, rng, HEADLESS, makeCanvas, rrect, FONT } from '../core/util.js';
import { Kit, paint } from '../core/kit.js';
import { mergeGeometries } from '../../lib/addons/BufferGeometryUtils.js';
import { planDistricts, buildDistricts, FAIR_RADIUS } from './districts.js';
import { realmBooths, THRILL } from '../booths/index.js';
const THRILL_AT = 33;   // metres from the plaza, straight past the Ferris wheel
import { buildExtras } from './extras.js';
import { onCourse } from './minigolf.js';
import { jupiter, europaScenery, europaTick, europaLife, JUPITER_DIR } from './europa.js';
import { marsSky, saturnSky, marsScenery, titanScenery } from './worlds.js';
import { buildLife } from './life.js';

export const OVAL = { a: 21, b: 16 };   // booth ring (x and z half-widths, metres)
export const SPAWN = { pos: new V3(0, 0, 6.4), yaw: 0 };          // facing -Z: the welcome board, the wheel behind it
const DYN_RANGE = 12;                    // moving parts (and the tray) of booths further than this are hidden
const SIGN_RANGE = 8, TAG_RANGE = 9;     // live booth signs and free-play Play tags hide beyond these (far signs are one shared mesh)

export function boothSlots(n, a = OVAL.a, b = OVAL.b) {
  // equal spacing by arc length; leave a gap at +z (the fair's entrance, behind the spawn point)
  const pts = [], N = 720;
  let len = 0, prev = null;
  for (let i = 0; i <= N; i++) {
    const t = i / N * Math.PI * 2, p = new V3(Math.sin(t) * a, 0, Math.cos(t) * b);
    if (prev) len += p.distanceTo(prev);
    pts.push({ t, p, len }); prev = p;
  }
  const gap = 0.09, out = [];
  for (let k = 0; k < n; k++) {
    const want = (gap / 2 + (1 - gap) * (k + 0.5) / n) * len;
    const s = pts.find(q => q.len >= want) || pts[pts.length - 1];
    const d = new V3(s.p.x / (a * a), 0, s.p.z / (b * b)).normalize();   // outward normal of the ellipse
    out.push({ pos: s.p.clone(), yaw: Math.atan2(-d.x, -d.z), t: s.t });
  }
  return out;
}

export class Fair {
  constructor(game) {
    this.game = game; this.theme = game.theme; this.pal = this.theme.pal;
    this.root = new THREE.Group(); this.root.name = 'fair';
    game.scene.add(this.root);
    this.booths = []; this.anim = [];
    this.dynRange = DYN_RANGE;          // lowered by the frame-rate keeper in main.js when the headset falls behind
    this.r = rng(11);
  }

  async build(AllClasses) {
    // each world (realm) has its own booths: Earth's fairs share theirs, Europa has its own
    this.realm = this.theme.realm || 'earth';
    const BoothClasses = Object.fromEntries(realmBooths(this.realm).filter(id => AllClasses[id]).map(id => [id, AllClasses[id]]));
    // Earth's mini golf lawn on the outskirts stays clear of trees and props (Mars sets its own for the kart roads)
    if (this.realm === 'earth') this.keepOut = (x, z, rad = 0) => onCourse(x, z, rad + 1.5);
    this._sky(); this._lights(); this._ground();
    const ids = Object.keys(BoothClasses);
    const thrillId = THRILL[this.realm], thrillCls = BoothClasses[thrillId];
    this.thrillOut = (x, z, rad = 0) => Math.hypot(x, z + THRILL_AT) < 6.5 + rad;   // keep trees and props off the ride's spot
    if (thrillCls) delete BoothClasses[thrillId];   // not part of a section: it stands on its own
    this.plan = planDistricts(BoothClasses, this.realm);
    // the thrill ride stands on its own past the Ferris wheel, facing the plaza
    if (thrillCls) { BoothClasses[thrillId] = thrillCls; this.plan.slots[thrillId] = { pos: new V3(0, 0, -THRILL_AT), yaw: 0, district: 'thrill' }; }
    const slots = ids.map(id => this.plan.slots[id]);
    this.classes = BoothClasses;
    ids.forEach((id, i) => {
      const b = this._make(id, slots[i], this.variantFor(id));
      if (!b) return;
      b.number = this.booths.length + 1;
      this.booths.push(b);
    });
    this.slots = slots;
    this._farSigns();
    this.seats = [];
    buildDistricts(this, this.plan);
    this._center();
    this._scenery();
    buildLife(this);   // props, a flower ring, and visitors: a fuller, livelier fair
    this.extras = await buildExtras(this);   // mini golf on Earth, go-karts on Mars
    return this;
  }
  booth(id) { return this.booths.find(b => b.info.id === id); }

  // Free play shows today's layouts (they change every day); rounds draw their own (Round asks setVariants).
  variantFor(id) {
    const n = this.classes[id]?.info?.variants || 1, day = Math.floor(Date.now() / 864e5);
    let h = day * 31; for (const c of id + this.theme.id) h = (h * 33 + c.charCodeAt(0)) >>> 0;
    return h % n;
  }
  _make(id, slot, variant = 0) {
    const g = this.game, before = new Set(g.scene.children), steps = new Set(g.phys.preStep);
    const b = new this.classes[id](g, { ...slot, variant });
    g.phys.owner = b;
    try { b.init(); }
    catch (e) { console.error('booth failed to build:', id, e); g.phys.owner = null; b.dyn = []; b._steps = []; b.dispose(); return null; }
    finally { g.phys.owner = null; }
    b.dyn = g.scene.children.filter(c => !before.has(c) && c !== b.root);
    b._steps = [...g.phys.preStep].filter(f => !steps.has(f));
    // a booth's per-step work (turntables, swings, flight) only runs while you're near it or it's being played
    if (!g.headless) b._steps = b._steps.map(fn => { g.phys.preStep.delete(fn); const w = (dt, t) => { if (b._broken || !(b._near !== false || b.state === 'play' || b.state === 'wrap')) return; try { fn(dt, t); } catch (e) { g.boothFailed?.(b, e); } }; g.phys.preStep.add(w); return w; });
    return b;
  }
  // Rebuild booths in new layouts: { id: variant }. Booths being played are left alone.
  setVariants(map) {
    let changed = 0;
    for (const [id, v] of Object.entries(map)) {
      const i = this.booths.findIndex(b => b.info.id === id);
      if (i < 0) continue;
      const old = this.booths[i];
      if (old.variant === v || old.state === 'play' || old.state === 'wrap') continue;
      if (this.game.glowSink) this.game.glowSink = this.game.glowSink.filter(e => e.o !== old);
      old.dispose();
      const nb = this._make(id, old.slot, v);
      if (!nb) continue;
      nb.number = old.number; nb._near = undefined;
      this.booths[i] = nb;
      this.game.menus?.tagFor?.(nb);
      changed++;
    }
    if (changed) { this.game.booths = this.booths; this.game.dream?.halos(); }
    return changed;
  }

  // Teleport rule: you can walk the plaza and the boardwalk in front of the booths, not behind them.
  walkable(p) { return Math.hypot(p.x, p.z) < FAIR_RADIUS - 3 || !!this.extras?.some(x => x.walkable?.(p)); }

  // ------------------------------------------------------------------ sky, light, ground
  _sky() {
    if (HEADLESS) return;
    const s = this.theme.sky, sd = new V3(...s.sunDir).normalize();
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(s.top) }, mid: { value: new THREE.Color(s.mid) }, bot: { value: new THREE.Color(s.bottom) }, sun: { value: new THREE.Color(s.sun) }, dir: { value: sd }, moon: { value: s.moon ? 1 : 0 } },
      vertexShader: 'varying vec3 vd; void main(){ vd = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top, mid, bot, sun, dir; uniform float moon; varying vec3 vd;
        void main(){ float h = vd.y; vec3 c = h > 0.0 ? mix(mid, top, pow(clamp(h*1.6,0.0,1.0),0.7)) : mix(mid, bot, clamp(-h*4.0,0.0,1.0));
          float d = max(dot(vd, dir), 0.0);
          c += sun * (moon > 0.5 ? (smoothstep(0.9993,0.9996,d)*0.9 + pow(d,40.0)*0.12) : (pow(d,600.0)*1.2 + pow(d,12.0)*0.18));
          gl_FragColor = vec4(c, 1.0); }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), mat);
    sky.renderOrder = -10; sky.frustumCulled = false;
    this.root.add(sky); this.sky = sky;
    if (s.jupiter) this.jupiter = jupiter(this.root, s.sunDir);
    if (s.mars) marsSky(this.root);
    if (s.saturn) this.saturn = saturnSky(this.root, s.sunDir);
    if (s.moon || s.jupiter || this.theme.isNight) {   // stars
      const n = s.jupiter ? 1400 : 700, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const v = new V3(this.r() - 0.5, this.r() * 0.9 + 0.08, this.r() - 0.5).normalize().multiplyScalar(420); pos.set([v.x, v.y, v.z], i * 3); }
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.root.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xfff8e0, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 })));
    }
    const f = this.theme.fog;
    this.game.scene.fog = new THREE.Fog(f.color, f.near, f.far);
    this.game.scene.background = new THREE.Color(s.mid);
  }
  _lights() {
    const L = this.theme.light;
    const hemi = new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemi);
    const sun = new THREE.DirectionalLight(L.sun, L.sunI);
    sun.position.set(...this.theme.sky.sunDir).multiplyScalar(50);
    this.root.add(hemi, sun); this.hemi = hemi; this.sunLight = sun;
    if (this.theme.sky.jupiter) { const js = new THREE.DirectionalLight(0xffd2a0, this.theme.isNight ? 0.55 : 0.35); js.position.copy(JUPITER_DIR).multiplyScalar(50); this.root.add(js); }
  }
  _ground() {
    const k = new Kit(this.game, this.root, null), p = this.pal, th = this.theme;
    const ground = new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2);
    // soft color patches baked into the ground
    paint(ground, th.ground, { ground: false });
    const col = ground.attributes.color, pos = ground.attributes.position, alt = new THREE.Color(th.groundAlt), base = new THREE.Color(th.ground);
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), n = 0.5 + 0.5 * Math.sin(x * 0.31 + Math.cos(z * 0.23) * 2) * Math.cos(z * 0.27); const c = base.clone().lerp(alt, n); col.setXYZ(i, c.r, c.g, c.b); }
    k.parts.push(ground);
    // the walkway ring in front of the booths, and the plaza disc
    const plaza = new THREE.CircleGeometry(7.5, 48).rotateX(-Math.PI / 2); plaza.translate(0, 0.014, 0);
    k.parts.push(paint(plaza, this.theme.style === 'cloud' ? 0xfbf6ee : this.theme.style === 'gothic' ? 0x5e5868 : this.theme.style === 'europa' ? 0xece6da : this.theme.style === 'mars' ? 0xf0d8b8 : this.theme.style === 'titan' ? 0xe0d2bc : 0xe6c79c, { ground: false }));
    // a two-tone tile ring round the plaza
    for (let i = 0; i < 32; i++) { const seg = new THREE.RingGeometry(6.35, 6.85, 3, 1, i / 32 * Math.PI * 2, Math.PI * 2 / 32).rotateX(-Math.PI / 2); seg.translate(0, 0.02, 0); k.parts.push(paint(seg, i % 2 ? p.cloth1 : p.cloth2, { ground: false })); }
    k.commit();
  }

  // Every booth's name on one shared texture, drawn as one mesh: what you see of the signs from across the fair.
  // A booth's live sign (whose turn, points) only shows up close or while it's being played.
  _farSigns() {
    if (HEADLESS) return;
    const bs = this.booths.filter(b => b.signAt);
    const cols = 2, cw = 1024, ch = 186, rows = Math.ceil(bs.length / cols), H = THREE.MathUtils.ceilPowerOfTwo(ch * rows);
    const c = makeCanvas(cw * cols, H), x = c.getContext('2d'), geos = [];
    bs.forEach((b, i) => {
      const col = i % cols, row = Math.floor(i / cols), x0 = col * cw, y0 = row * ch, p = b.pal;
      x.fillStyle = '#' + new THREE.Color(p.cream).getHexString(); rrect(x, x0 + 4, y0 + 4, cw - 8, ch - 8, 40); x.fill();
      x.lineWidth = 10; x.strokeStyle = '#' + new THREE.Color(p.trim).getHexString(); x.stroke();
      x.fillStyle = '#' + new THREE.Color(p.dark).getHexString(); x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = `700 ${Math.min(92, 1700 / Math.max(8, b.info.name.length))}px ${FONT}`; x.fillText(b.info.name, x0 + cw / 2, y0 + ch / 2 + 4);
      const g = new THREE.PlaneGeometry(b.signAt.w, b.signAt.h), uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + uv.getX(k)) / cols, 1 - (y0 + (1 - uv.getY(k)) * ch) / H);
      b.root.updateMatrixWorld(true);
      g.applyMatrix4(new THREE.Matrix4().makeTranslation(b.signAt.pos[0], b.signAt.pos[1], b.signAt.pos[2] + 0.03).premultiply(b.root.matrixWorld));
      geos.push(g);
    });
    if (!geos.length) return;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    this.root.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ map: tex })));
  }

  // ------------------------------------------------------------------ lamp posts, lantern strings
  _betweenBooths(slots) {
    const k = new Kit(this.game, this.root, null), p = this.pal, glow = [], strings = [];
    const lamp = this.theme.light.lanterns || p.bulb;
    this.posts = [];
    for (let i = 0; i < slots.length; i++) {
      const a = slots[i], b = slots[(i + 1) % slots.length];
      if (i === slots.length - 1) continue;   // the entrance gap
      const m = a.pos.clone().lerp(b.pos, 0.5).multiplyScalar(0.985);
      this.posts.push(m);
      const H = 3.6;
      k.cyl(0.07, 0.1, H, [m.x, H / 2, m.z], p.post, { collide: true, seg: 10 });
      k.cyl(0.18, 0.2, 0.2, [m.x, 0.1, m.z], p.trim, { seg: 10 });
      k.sphere(0.12, [m.x, H + 0.08, m.z], p.gold, { seg: 10 });
      // a hanging lantern
      k.cyl(0.11, 0.13, 0.3, [m.x, H - 0.45, m.z], lamp, { glow: true, seg: 10 });
      k.cyl(0.07, 0.11, 0.06, [m.x, H - 0.27, m.z], p.metal, { seg: 10 });
      // flowers / planters at the base, by theme
      if (this.theme.style !== 'gothic') for (let j = 0; j < 5; j++) k.sphere(0.09, [m.x + Math.cos(j * 1.3) * 0.3, 0.12, m.z + Math.sin(j * 1.3) * 0.3], [p.pink, p.yellow, p.white, p.purple, p.red][j], { seg: 6 });
      else for (const s of [-1, 1]) k.sphere(0.16, [m.x + s * 0.35, 0.14, m.z], 0xe0782a, { seg: 8, scale: [1, 0.8, 1] });
      // a string of lanterns up to the centre pole
      const top = new V3(0, 9.2, 0), from = new V3(m.x, H, m.z);
      const nL = 9;
      for (let j = 1; j < nL; j++) {
        const t = j / nL, pt = from.clone().lerp(top, t); pt.y -= Math.sin(t * Math.PI) * 1.2;
        glow.push({ pos: pt, color: [p.cloth1, p.bulb, p.accent, p.cloth2, p.gold][(i + j) % 5] });
      }
      for (let j = 0; j < 12; j++) {
        const t0 = j / 12, t1 = (j + 1) / 12;
        const a0 = from.clone().lerp(top, t0); a0.y -= Math.sin(t0 * Math.PI) * 1.2;
        const a1 = from.clone().lerp(top, t1); a1.y -= Math.sin(t1 * Math.PI) * 1.2;
        strings.push(a0, a1);
      }
      // bulbs swagged along the ring between neighbouring posts
      const n2 = slots[(i + 2) % slots.length];
      if (i < slots.length - 2) {
        const m2 = b.pos.clone().lerp(n2.pos, 0.5).multiplyScalar(0.985);
        for (let j = 1; j < 8; j++) { const t = j / 8, q = m.clone().lerp(m2, t); q.y = H - 0.3 - Math.sin(t * Math.PI) * 0.6; glow.push({ pos: q, color: p.bulb2, small: true }); }
      }
    }
    for (const g of glow) {
      if (g.small) k.sphere(0.05, g.pos, g.color, { glow: true, seg: 6 });
      else { k.cyl(0.12, 0.12, 0.26, g.pos, g.color, { glow: true, seg: 8 }); k.sphere(0.13, g.pos, g.color, { glow: true, seg: 8, scale: [1, 0.75, 1] }); }
    }
    k.commit();
    if (!HEADLESS) {
      const lg = new THREE.BufferGeometry().setFromPoints(strings);
      this.root.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: this.theme.style === 'gothic' ? 0x1e1a26 : 0x6a5a4a, transparent: true, opacity: 0.7 })));
    }
  }

  // ------------------------------------------------------------------ the middle: pole, wheel
  _center() {
    const k = new Kit(this.game, this.root, null), p = this.pal;
    k.cyl(0.14, 0.22, 9.4, [0, 4.7, 0], p.post, { collide: true, seg: 14 });
    k.cyl(0.6, 0.75, 0.4, [0, 0.2, 0], p.trim, { collide: true, seg: 18 });
    k.cone(0.5, 0.9, [0, 9.8, 0], p.cloth1, { seg: 12 });
    k.sphere(0.2, [0, 10.35, 0], p.gold, { glow: true, seg: 10 });
    // benches round the pole
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, x = Math.sin(a) * 2.4, z = Math.cos(a) * 2.4; k.box(1.4, 0.08, 0.45, [x, 0.45, z], p.wood, { rot: [0, a, 0], collide: true }); this.seats.push({ pos: new V3(x, 0, z), yaw: a + Math.PI, h: 0.48, kind: 'bench' }); k.box(1.4, 0.4, 0.06, [x + Math.sin(a) * 0.22, 0.7, z + Math.cos(a) * 0.22], p.wood, { rot: [0, a, 0] }); for (const s of [-1, 1]) k.box(0.08, 0.45, 0.4, [x + Math.cos(a) * s * 0.6, 0.22, z - Math.sin(a) * s * 0.6], p.metal, { rot: [0, a, 0] }); }
    k.commit();
    this._wheel(new V3(0, 0, -9.5));
  }
  _wheel(at) {
    if (HEADLESS) return;
    const p = this.pal, R = 6.2, AX = 8.0;   // the axle is high enough that the lowest open seat clears the platform
    const base = new Kit(this.game, this.root, null);
    for (const s of [-1, 1]) for (const lean of [-1, 1]) base.box(0.22, AX + 0.6, 0.22, [at.x + lean * 1.8, AX / 2, at.z + s * 0.9], p.metal, { rot: [s * -0.12, 0, lean * 0.24] });
    base.box(0.3, 0.3, 2.2, [at.x, AX, at.z], p.metal);
    base.box(5, 0.3, 3, [at.x, 0.15, at.z], p.trim, { collide: true });
    base.commit();
    const wheel = new THREE.Group(); wheel.position.set(at.x, AX, at.z); this.root.add(wheel);
    // a boarding mat in front of the wheel: stand on it and you step into the next seat at the bottom
    { const bk = new Kit(this.game, this.root, null); bk.box(1.6, 0.03, 1.1, [at.x, 0.02, at.z + 2.4], p.gold, { ground: false }); bk.box(1.3, 0.035, 0.8, [at.x, 0.03, at.z + 2.4], p.cloth1, { ground: false }); for (const s of [-1, 1]) { bk.cyl(0.05, 0.06, 1.1, [at.x + s * 0.95, 0.55, at.z + 2.4], p.post, { seg: 8 }); bk.sphere(0.08, [at.x + s * 0.95, 1.15, at.z + 2.4], p.bulb, { glow: true, seg: 8 }); } bk.commit(); }
    this.wheel = { board: new V3(at.x, 0, at.z + 2.4), group: wheel, at, R, AX, n: 12, speed: 0.035, gondola: i => { const a = wheel.rotation.z + i / 12 * Math.PI * 2; return new V3(at.x + Math.sin(a) * R, AX + Math.cos(a) * R, at.z); } };
    const wk = new Kit(this.game, wheel, null);
    for (const s of [-0.7, 0.7]) {
      wk.torus(R, 0.08, [0, 0, s], p.cloth1, { seg: 48, tseg: 6 });
      wk.torus(R * 0.55, 0.05, [0, 0, s], p.cloth2, { seg: 36, tseg: 6 });
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; wk.box(0.06, R, 0.06, [Math.sin(a) * R / 2, Math.cos(a) * R / 2, s], p.white, { rot: [0, 0, -a] }); }
    }
    for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2; for (const s of [-0.75, 0.75]) wk.sphere(0.07, [Math.sin(a) * R, Math.cos(a) * R, s], i % 2 ? p.bulb : p.cloth1, { glow: true, seg: 5 }); }
    wk.cyl(0.4, 0.4, 1.8, [0, 0, 0], p.gold, { rot: [Math.PI / 2, 0, 0] });
    wk.commit();
    // gondolas: one instanced mesh, kept upright
    const gk = new Kit(this.game, new THREE.Group(), null);
    // open bench gondolas (2026-12-09, owner: "more open so your face isn't stuck in the floor"): a striped canopy over
    // your head, a padded bench, a footplate and a lap bar below your eyes, nothing in front of your face
    gk.box(1.3, 0.05, 0.95, [0, 0.12, -0.05], p.cloth1); gk.box(1.3, 0.03, 0.97, [0, 0.16, -0.05], p.cloth2);
    for (const s of [-1, 1]) { gk.cyl(0.022, 0.022, 1.5, [s * 0.6, -0.62, -0.05], p.metal, { seg: 6 }); gk.box(0.05, 0.05, 0.62, [s * 0.6, -0.75, 0.0], p.metal); }
    gk.box(1.18, 0.09, 0.48, [0, -1.0, -0.12], p.cloth2); gk.box(1.18, 0.5, 0.07, [0, -0.74, -0.37], p.cloth2); gk.box(1.18, 0.06, 0.5, [0, -0.93, -0.12], p.cloth1);
    gk.box(1.2, 0.05, 0.75, [0, -1.38, 0.0], p.metal); gk.cyl(0.025, 0.025, 1.2, [0, -0.72, 0.3], p.gold, { rot: [0, 0, Math.PI / 2], seg: 8 });
    gk.box(0.06, 0.12, 0.06, [0, 0.0, -0.05], p.metal);
    const geo = mergeGeometries(gk.parts.map(g => g.index ? g.toNonIndexed() : g));
    const n = 12, gon = new THREE.InstancedMesh(geo, this.game.mats.static, n);
    gon.frustumCulled = false;
    this.root.add(gon);
    const m = new THREE.Matrix4();
    this.anim.push(dt => {
      wheel.rotation.z += dt * this.wheel.speed;
      for (let i = 0; i < n; i++) { const a = wheel.rotation.z + i / n * Math.PI * 2; m.makeTranslation(at.x + Math.sin(a) * R, AX + Math.cos(a) * R, at.z); gon.setMatrixAt(i, m); }
      gon.instanceMatrix.needsUpdate = true;
    });
  }

  // ------------------------------------------------------------------ beyond the booths
  _scenery() {
    if (HEADLESS) return;
    const k = new Kit(this.game, this.root, null), p = this.pal, r = this.r, st = this.theme.style;
    const tree = (x, z, s = 1) => {
      if (this.keepOut?.(x, z, 2) || this.thrillOut?.(x, z, 2)) return;
      if (st === 'boardwalk') { // palm
        for (let i = 0; i < 6; i++) k.cyl(0.16 * s, 0.2 * s, 0.8 * s, [x + i * 0.08 * s, 0.4 * s + i * 0.75 * s, z], 0x9a7a55, { rot: [0, 0, -0.08], seg: 7 });
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.box(0.5 * s, 0.05 * s, 2.0 * s, [x + 0.5 * s + Math.sin(a) * 0.9 * s, 4.8 * s, z + Math.cos(a) * 0.9 * s], 0x4f9e5a, { rot: [0.5, a, 0] }); }
      } else if (st === 'gothic') { // a crooked autumn tree
        k.cyl(0.18 * s, 0.32 * s, 3 * s, [x, 1.5 * s, z], 0x3a2e2a, { rot: [0, 0, 0.12], seg: 7 });
        for (let i = 0; i < 4; i++) k.sphere(1.1 * s, [x + Math.sin(i * 2) * 0.9 * s, 3.4 * s + (i % 2) * 0.6 * s, z + Math.cos(i * 2) * 0.8 * s], [0xc8642a, 0xd88a32, 0xa8442a, 0xe0a040][i], { seg: 7 });
      } else { // round cloud-garden tree
        k.cyl(0.12 * s, 0.18 * s, 1.6 * s, [x, 0.8 * s, z], 0xb08a62, { seg: 7 });
        k.sphere(1.0 * s, [x, 2.2 * s, z], [0x8fd48a, 0xf7b6d2, 0xfff1a8][Math.floor(r() * 3)], { seg: 10 });
      }
    };
    // a ring of trees behind the booths
    // trees round the edge of the fair, and a few between the districts
    if ((st === 'boardwalk' || st === 'gothic' || st === 'cloud')) for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2 + r() * 0.08, rr = FAIR_RADIUS - 5 + r() * 4; tree(Math.sin(a) * rr, Math.cos(a) * rr, 0.9 + r() * 0.5); }
    if ((st === 'boardwalk' || st === 'gothic' || st === 'cloud')) for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) for (const rr of [16, 30]) if (a !== 0) tree(Math.sin(a) * rr + (r() - 0.5) * 2, Math.cos(a) * rr + (r() - 0.5) * 2, 0.8 + r() * 0.4);
    if (st === 'europa') { europaScenery(this, k); k.commit(); europaLife(this); return; }
    if (st === 'mars') { marsScenery(this, k); k.commit(); return; }
    if (st === 'titan') { titanScenery(this, k); k.commit(); return; }
    if (st === 'boardwalk') {
      const sea = new THREE.Mesh(new THREE.CircleGeometry(440, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: this.theme.water }));
      sea.position.y = -0.4; this.root.add(sea); this.sea = sea;
      const beach = new THREE.RingGeometry(58, 75, 64).rotateX(-Math.PI / 2); beach.translate(0, -0.05, 0); k.parts.push(paint(beach, 0xf0d9a8, { ground: false }));
      // lighthouse
      const lx = -70, lz = -95;
      for (let i = 0; i < 6; i++) k.cyl(2.2 - i * 0.18, 2.4 - i * 0.18, 3, [lx, 1.5 + i * 3, lz], i % 2 ? p.red : p.white, { seg: 14 });
      k.cyl(1.3, 1.3, 1.6, [lx, 19, lz], 0xfff2b0, { glow: true, seg: 12 }); k.cone(1.6, 1.6, [lx, 20.6, lz], p.red, { seg: 12 });
      for (let i = 0; i < 10; i++) { const a = Math.PI + (i - 5) * 0.09; k.cyl(0.7, 0.7, 2.2, [Math.sin(a) * 66, 1, Math.cos(a) * 66], 0x8a6a4a, { seg: 8 }); }
    } else if (st === 'gothic') {
      // rolling hills, a manor with lit windows, iron fence
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; k.sphere(30 + r() * 20, [Math.sin(a) * 120, -18, Math.cos(a) * 120], 0x2a2638, { seg: 12, scale: [1.4, 0.7, 1.4] }); }
      const mx = 40, mz = -110;
      k.box(26, 14, 10, [mx, 10, mz], 0x2a2433); k.cone(9, 10, [mx - 8, 22, mz], 0x221d2a, { seg: 4 }); k.cone(9, 12, [mx + 8, 23, mz], 0x221d2a, { seg: 4 }); k.box(4, 22, 4, [mx + 15, 14, mz], 0x2a2433); k.cone(3.2, 7, [mx + 15, 28.5, mz], 0x221d2a, { seg: 4 });
      for (let i = 0; i < 12; i++) k.box(1.2, 1.8, 0.2, [mx - 10 + (i % 6) * 4, 8 + Math.floor(i / 6) * 5, mz + 5.1], 0xffb15c, { glow: true });
      const moon = new THREE.Mesh(new THREE.SphereGeometry(14, 24, 16), new THREE.MeshBasicMaterial({ color: 0xf4f0dc, fog: false }));
      moon.position.copy(new V3(...this.theme.sky.sunDir).normalize().multiplyScalar(380)); this.root.add(moon);
      for (let i = 0; i < 90; i++) { const a = i / 90 * Math.PI * 2; k.box(0.06, 1.2, 0.06, [Math.sin(a) * (FAIR_RADIUS - 1), 0.6, Math.cos(a) * (FAIR_RADIUS - 1)], 0x1e1a26); }
      for (let i = 0; i < 45; i++) { const a = i / 45 * Math.PI * 2; k.cone(0.06, 0.2, [Math.sin(a) * (FAIR_RADIUS - 1), 1.3, Math.cos(a) * (FAIR_RADIUS - 1)], 0x1e1a26, { seg: 4 }); }
    } else {
      // the island's rocky underside, a sea of clouds below, small floating islands, balloons
      k.cone(60, 40, [0, -20.05, 0], 0x9a8a7a, { seg: 24, rot: [Math.PI, 0, 0] });
      for (let i = 0; i < 160; i++) { const a = r() * Math.PI * 2, d = 70 + r() * 260; k.sphere(8 + r() * 14, [Math.sin(a) * d, -30 - r() * 8, Math.cos(a) * d], 0xffffff, { seg: 8, scale: [1.6, 0.55, 1.3] }); }
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * Math.PI * 2 + 0.3, d = 85 + r() * 50, x = Math.sin(a) * d, z = Math.cos(a) * d, y = -4 + r() * 26, s = 6 + r() * 6;
        k.cyl(s, s * 0.9, 1.2, [x, y, z], 0x8cc46a, { seg: 12 }); k.cone(s * 0.95, s * 1.4, [x, y - s * 0.75, z], 0x9a8a7a, { seg: 12, rot: [Math.PI, 0, 0] });
        k.sphere(s * 0.35, [x + s * 0.3, y + s * 0.5, z], 0xf7b6d2, { seg: 8 }); k.cyl(0.3, 0.4, s * 0.4, [x + s * 0.3, y + s * 0.2, z], 0xb08a62, { seg: 6 });
      }
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3 + 0.5, d = 60 + i * 18, x = Math.sin(a) * d, z = Math.cos(a) * d, y = 18 + i * 5;
        k.sphere(3.2, [x, y, z], [p.red, p.yellow, p.blue, p.pink, p.green][i], { seg: 12, scale: [1, 1.15, 1] });
        k.box(1.4, 1, 1.4, [x, y - 5, z], 0x9a6a3a);
      }
    }
    k.commit();
  }

  // ------------------------------------------------------------------ per frame
  update(dt, head) {
    for (const f of this.anim) f(dt);
    for (const x of this.extras || []) { try { x.update?.(dt, head); } catch (e) { console.error('extra stopped', e); x.update = null; } }
    if (this.jupiter) this.jupiter.material.uniforms.t.value += dt * 0.004;
    if (this.steam) europaTick(this, dt, head);
    // embers rising from the campfires
    if (this.fires?.length && this.game.fx?.add) {
      this._ember = (this._ember || 0) - dt;
      if (this._ember <= 0) { this._ember = 0.09; for (const c of this.fires) if (c.distanceTo(head) < 30) this.game.fx.add({ pos: c.clone().add(new V3((Math.random() - 0.5) * 0.3, 0.5, (Math.random() - 0.5) * 0.3)), vel: new V3((Math.random() - 0.5) * 0.15, 0.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.15), life: 1.6, size: 0.03, color: Math.random() < 0.5 ? '#ffb04a' : '#ffe08a', shape: 'dot', flicker: 0.7, wobble: 0.3, drag: 0.3 }); }
    }
    const playing = this.game.round?.state === 'playing';
    for (const b of this.booths) {
      const d = b.root.position.distanceTo(head);
      const near = !!(d < this.dynRange || b.state === 'play' || b.state === 'wrap' || b.remote);
      if (b._near !== near) { b._near = near; for (const o of b.dyn) o.visible = near; if (b.tray) b.tray.visible = near; }
      if (b.sign?.mesh) b.sign.mesh.visible = !!(d < SIGN_RANGE || b.state === 'play' || b.state === 'wrap' || (b.state === 'done' && d < 14) || b.remote);
      if (b.tag?.mesh) b.tag.mesh.visible = d < TAG_RANGE && !playing;
      // played in free play and now left behind: a new layout for next time
      if (b.freshNeeded && d > 12 && b.state !== 'play' && b.state !== 'wrap' && !b.items.some(i => i.toy)) { const n = b.info.variants || 1; b.freshNeeded = false; if (n > 1) { this.setVariants({ [b.info.id]: (b.variant + 1 + Math.floor(Math.random() * (n - 1))) % n }); break; } }
    }
  }
}

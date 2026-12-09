// Building blocks for booths and scenery.
// Static parts (counters, posts, canopies, shelves) are painted with vertex colors and merged into ONE mesh per booth,
// so a whole booth is about one draw call on the headset. A part can also get a matching fixed collider.
// Moving parts (bottles, cans, balls) are "things": a mesh plus a Rapier body, created in world space.
import { THREE, V3, Q, HEADLESS, clamp } from './util.js';
import { mergeGeometries } from '../../lib/addons/BufferGeometryUtils.js';
import { Phys, hullFrom, trimeshFrom, GROUP_PROP, GROUP_STATIC } from './phys.js';

const _m = new THREE.Matrix4(), _p = new V3(), _q = new Q(), _s = new V3(1, 1, 1), _c = new THREE.Color();
const asV = a => a instanceof V3 ? a : new V3(a?.[0] || 0, a?.[1] || 0, a?.[2] || 0);
const asQ = r => r instanceof Q ? r : new Q().setFromEuler(new THREE.Euler(r?.[0] || 0, r?.[1] || 0, r?.[2] || 0, 'YXZ'));

// Paint a geometry with one color, a gentle bottom-to-top shade, and darker undersides (cheap baked light).
export function paint(geom, color, { shade = 0.22, ground = true, emissive = false, jitter = 0.03, seed = 0 } = {}) {
  geom.deleteAttribute?.('uv');
  const pos = geom.attributes.position, nrm = geom.attributes.normal;
  const col = new Float32Array(pos.count * 3);
  _c.set(color);
  const j = 1 + ((Math.sin(seed * 12.9898 + pos.count * 0.37) * 43758.5453) % 1) * jitter;
  for (let i = 0; i < pos.count; i++) {
    let k = j;
    if (!emissive) {
      const y = pos.getY(i);
      if (ground) k *= 1 - shade + shade * clamp(y / 1.2, 0, 1);       // darker near the ground (fake contact shadow)
      if (nrm) k *= 0.86 + 0.14 * clamp(nrm.getY(i) * 0.5 + 0.5, 0, 1); // undersides a touch darker
    }
    col[i * 3] = _c.r * k; col[i * 3 + 1] = _c.g * k; col[i * 3 + 2] = _c.b * k;
  }
  geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geom;
}

export class Thing {
  constructor(game, obj, body, owner = null) {
    this.game = game; this.obj = obj; this.body = body; this.owner = owner;
    this.home = { p: Phys.pos(body), q: Phys.quat(body) };
    this.born = game.phys.time;
  }
  get position() { return this.obj.position; }
  get quaternion() { return this.obj.quaternion; }
  setHome(p, q) { this.home.p.copy(p); if (q) this.home.q.copy(q); }
  reset() {
    const b = this.body;
    if (b.bodyType() !== 0) b.setBodyType(0, true);   // 0 = dynamic
    Phys.place(b, this.home.p, this.home.q);
    this.obj.position.copy(this.home.p); this.obj.quaternion.copy(this.home.q);
    // a body that has never been through a physics step has no contacts yet: put to sleep now, it could fall through a
    // thin surface when something wakes it (a helper found the bocce jack sinking). Let it settle and sleep on its own.
    if (this.game.phys.time > this.born) b.sleep(); else b.wakeUp();
  }
  speed() { const v = this.body.linvel(); return Math.hypot(v.x, v.y, v.z); }
  spinRate() { const w = this.body.angvel(); return Math.hypot(w.x, w.y, w.z); }
  moving() { return !this.body.isSleeping() && (this.speed() > 0.06 || this.spinRate() > 0.4); }
  // how far its "up" axis has tipped from vertical, in degrees
  tilt() { return new V3(0, 1, 0).applyQuaternion(this.obj.quaternion).angleTo(new V3(0, 1, 0)) * 180 / Math.PI; }
}

export class Kit {
  // root: Object3D already placed in the world (the booth). owner: whatever collider info should point back to.
  constructor(game, root, owner = null) {
    this.game = game; this.root = root; this.owner = owner;
    this.parts = []; this.glow = []; this.mesh = null; this.seed = 1;
  }

  // ------------------------------------------------------------------ static parts
  // Every shape method: (dims..., pos, color, opts) with opts { rot:[x,y,z], collide:true|false|'hull'|'trimesh', mat:'wood', glow:false }
  add(geom, pos, color, opts = {}) {
    const q = asQ(opts.rot), p = asV(pos), s = opts.scale ? asV(opts.scale) : _s;
    _m.compose(p, q, s);
    geom.applyMatrix4(_m);
    paint(geom, color, { emissive: !!opts.glow, seed: this.seed++, ground: opts.ground !== false, shade: opts.shade ?? 0.22 });
    (opts.glow ? this.glow : this.parts).push(geom);
    if (opts.glow && this.game.glowSink) this.game.noteGlow?.(geom, this.root, color, this.owner);   // the dreamy look's halos
    if (opts.collide) this._collider(geom, opts, p, q);
    return geom;
  }
  box(w, h, d, pos, color, opts = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (opts.collide === true) opts = { ...opts, shape: { type: 'box', hx: w / 2, hy: h / 2, hz: d / 2 } };
    return this.add(g, pos, color, opts);
  }
  cyl(rt, rb, h, pos, color, opts = {}) {
    const g = new THREE.CylinderGeometry(rt, rb, h, opts.seg || 16, 1, !!opts.open);
    if (opts.collide === true) opts = { ...opts, shape: rt === rb ? { type: 'cyl', hh: h / 2, r: rt } : null, collide: rt === rb ? true : 'hull' };
    return this.add(g, pos, color, opts);
  }
  sphere(r, pos, color, opts = {}) {
    const g = new THREE.SphereGeometry(r, opts.seg || 14, Math.max(6, (opts.seg || 14) * 0.6 | 0));
    if (opts.collide === true) opts = { ...opts, shape: { type: 'ball', r } };
    return this.add(g, pos, color, opts);
  }
  cone(r, h, pos, color, opts = {}) { return this.add(new THREE.ConeGeometry(r, h, opts.seg || 16), pos, color, { ...opts, collide: opts.collide ? 'hull' : false }); }
  torus(R, r, pos, color, opts = {}) { return this.add(new THREE.TorusGeometry(R, r, opts.tseg || 8, opts.seg || 24, opts.arc || Math.PI * 2), pos, color, { ...opts, collide: opts.collide ? 'trimesh' : false }); }
  // profile: [[radius, y], ...] bottom to top
  lathe(profile, pos, color, opts = {}) {
    const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), opts.seg || 16);
    return this.add(g, pos, color, { ...opts, collide: opts.collide ? 'hull' : false });
  }
  // A flat plate lying on the ground (x,z size), slightly above y to avoid flicker.
  plate(w, d, pos, color, opts = {}) { return this.box(w, opts.h || 0.02, d, pos, color, opts); }
  // Alternating stripes along x (awnings, banners). colors: array.
  stripes(w, h, d, n, pos, colors, opts = {}) {
    const sw = w / n, p = asV(pos);
    for (let i = 0; i < n; i++) this.box(sw * 1.001, h, d, [p.x - w / 2 + sw * (i + 0.5), p.y, p.z], colors[i % colors.length], { ...opts, collide: false });
    if (opts.collide) this.colBox(w, h, d, p, opts.rot, opts.mat);
  }

  // ------------------------------------------------------------------ colliders only (booth-local coords)
  _world(p, q) {
    this.root.updateMatrixWorld(true);
    const m = new THREE.Matrix4().compose(asV(p), asQ(q), _s).premultiply(this.root.matrixWorld);
    const wp = new V3(), wq = new Q(); m.decompose(wp, wq, new V3());
    return { wp, wq, m };
  }
  _collider(geom, opts, p, q) {
    const mat = opts.mat || 'wood';
    if (opts.shape) {
      const { wp, wq } = this._world(p, q);
      return this.game.phys.fixed(opts.shape, wp, wq, { mat, owner: this.owner, tag: opts.tag });
    }
    // geometry is already in booth-local space: bring it to world
    this.root.updateMatrixWorld(true);
    const shape = opts.collide === 'trimesh' ? trimeshFrom(geom, this.root.matrixWorld) : hullFrom(geom, this.root.matrixWorld);
    return this.game.phys.fixed(shape, new V3(), new Q(), { mat, owner: this.owner, tag: opts.tag });
  }
  colBox(w, h, d, pos, rot, mat = 'wood', tag = null) {
    const { wp, wq } = this._world(pos, rot);
    return this.game.phys.fixed({ type: 'box', hx: w / 2, hy: h / 2, hz: d / 2 }, wp, wq, { mat, owner: this.owner, tag });
  }
  colCyl(r, h, pos, rot, mat = 'wood', tag = null) {
    const { wp, wq } = this._world(pos, rot);
    return this.game.phys.fixed({ type: 'cyl', hh: h / 2, r }, wp, wq, { mat, owner: this.owner, tag });
  }
  colBall(r, pos, mat = 'wood', tag = null) {
    const { wp, wq } = this._world(pos, null);
    return this.game.phys.fixed({ type: 'ball', r }, wp, wq, { mat, owner: this.owner, tag });
  }
  // A sensor region (no physical contact). Its info.tag is reported to phys.onCollide.
  sensorBox(w, h, d, pos, tag, rot) {
    const { wp, wq } = this._world(pos, rot);
    return this.game.phys.fixed({ type: 'box', hx: w / 2, hy: h / 2, hz: d / 2 }, wp, wq, { owner: this.owner, tag, sensor: true, group: (32 << 16) | 0xffff });
  }

  // booth-local point -> world point
  toWorld(p, out = new V3()) { this.root.updateMatrixWorld(true); return out.copy(asV(p)).applyMatrix4(this.root.matrixWorld); }
  toLocal(p, out = new V3()) { this.root.updateMatrixWorld(true); return this.root.worldToLocal(out.copy(p)); }
  quatWorld(rot) { const q = new Q(); this.root.getWorldQuaternion(q); return q.multiply(asQ(rot)); }

  // ------------------------------------------------------------------ moving things
  // geom: BufferGeometry in the thing's own frame; material: a three material or a color (gets a shared glossy material)
  // shapes: collider shapes in the thing's frame. opts: { mass, mat, ccd, rot, kind, group, linDamp, angDamp }
  thing(geom, material, pos, shapes, opts = {}) {
    const mtl = material?.isMaterial ? material : this.game.material(material ?? 0xffffff, opts.look || 'gloss');
    const mesh = new THREE.Mesh(geom, mtl);
    mesh.castShadow = false;
    const wp = this.toWorld(pos), wq = this.quatWorld(opts.rot);
    mesh.position.copy(wp); mesh.quaternion.copy(wq);
    this.game.scene.add(mesh);
    const body = this.game.phys.body(wp, wq, shapes, {
      mat: opts.mat || 'wood', owner: this.owner, tag: opts.tag, group: opts.group ?? GROUP_PROP, ccd: !!opts.ccd,
      mass: opts.mass ?? null, kind: opts.kind || 'dynamic', linDamp: opts.linDamp ?? 0.02, angDamp: opts.angDamp ?? 0.05, obj: mesh,
    });
    const t = new Thing(this.game, mesh, body, this.owner);
    t.mesh = mesh;
    return t;
  }

  // ------------------------------------------------------------------ finish
  // Static parts and glowing parts merge into ONE mesh: a per-vertex 'glow' value (0 lit, 1 glowing) tells the shared
  // material which is which, so lights cost no extra draw call. (A custom material keeps glow parts separate.)
  commit(material = null) {
    const out = [];
    const tag = (gs, v) => gs.map(p => { const g = p.index ? p.toNonIndexed() : p; g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1)); return g; });
    if (!material && (this.parts.length || this.glow.length)) {
      const g = mergeGeometries([...tag(this.parts, 0), ...tag(this.glow, 1)], false);
      const m = new THREE.Mesh(g, this.game.mats.static);
      m.matrixAutoUpdate = false;
      this.root.add(m); this.mesh = m; out.push(m);
      this.parts = []; this.glow = [];
      return out;
    }
    if (this.parts.length) {
      const g = mergeGeometries(this.parts.map(p => p.index ? p.toNonIndexed() : p), false);
      const m = new THREE.Mesh(g, material || this.game.mats.static);
      m.matrixAutoUpdate = false;
      this.root.add(m); this.mesh = m; out.push(m);
    }
    if (this.glow.length) {
      const g = mergeGeometries(this.glow.map(p => p.index ? p.toNonIndexed() : p), false);
      const m = new THREE.Mesh(g, this.game.mats.glow);
      m.matrixAutoUpdate = false;
      this.root.add(m); out.push(m);
    }
    this.parts = []; this.glow = [];
    return out;
  }
}

// Several painted pieces merged into one geometry (for a moving thing with more than one color: a striped bottle, a duck).
// parts: [{ geom, color, pos?:[x,y,z], rot?:[x,y,z], glow? }]. Use it with material look 'vertex'.
export function merged(parts) {
  const gs = parts.map((p, i) => {
    const g = p.geom.index ? p.geom.toNonIndexed() : p.geom;
    _m.compose(asV(p.pos), asQ(p.rot), p.scale ? asV(p.scale) : _s);
    g.applyMatrix4(_m);
    paint(g, p.color, { ground: false, emissive: !!p.glow, seed: i + 1, jitter: 0.02 });
    return g;
  });
  return mergeGeometries(gs, false);
}

export { asV, asQ };

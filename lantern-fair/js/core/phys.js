// Physics: one Rapier world for the whole fair, stepped at 120 Hz (thrown balls move 10+ m/s, so small steps
// and CCD on fast items keep them from passing through bottles and rims).
// Every collider carries a material (friction, bounce, the sound it makes) and an owner (the booth or thing it belongs to).
import { THREE, RAPIER, V3, Q } from './util.js';

export const STEP = 1 / 120;
export const MAX_STEPS = 6;

export const MATERIALS = {
  wood:    { friction: 0.6,  restitution: 0.3,  sound: 'wood' },
  board:   { friction: 0.5,  restitution: 0.35, sound: 'wood' },
  glass:   { friction: 0.35, restitution: 0.3,  sound: 'glass' },
  metal:   { friction: 0.35, restitution: 0.25, sound: 'metal' },
  tin:     { friction: 0.4,  restitution: 0.2,  sound: 'tin' },
  cloth:   { friction: 1.0,  restitution: 0.02, sound: 'cloth' },
  felt:    { friction: 0.9,  restitution: 0.08, sound: 'cloth' },
  ball:    { friction: 0.5,  restitution: 0.55, sound: 'ball' },
  rubber:  { friction: 0.85, restitution: 0.75, sound: 'rubber' },
  pingpong:{ friction: 0.3,  restitution: 0.8,  sound: 'pingpong' },
  plastic: { friction: 0.45, restitution: 0.45, sound: 'plastic' },
  rope:    { friction: 0.9,  restitution: 0.1,  sound: 'cloth' },
  ground:  { friction: 0.8,  restitution: 0.2,  sound: 'ground' },
  water:   { friction: 0.2,  restitution: 0.0,  sound: 'water' },
  ice:     { friction: 0.025, restitution: 0.15, sound: 'glass' },   // Europa: stones glide on it
  snow:    { friction: 1.0,  restitution: 0.0,  sound: 'cloth' },
  stone:   { friction: 0.75, restitution: 0.12, sound: 'wood' },
};

// Collision groups (16-bit membership << 16 | 16-bit filter).
export const G = { STATIC: 1, PROP: 2, ITEM: 4, HELD: 8, TOOL: 16, SENSOR: 32, PLAYER: 64 };
export const groups = (member, filter) => ((member & 0xffff) << 16) | (filter & 0xffff);
export const GROUP_STATIC = groups(G.STATIC, G.PROP | G.ITEM | G.TOOL | G.PLAYER);   // walking players slide along static scenery
export const GROUP_PROP = groups(G.PROP, G.STATIC | G.PROP | G.ITEM | G.TOOL);
export const GROUP_ITEM = groups(G.ITEM, G.STATIC | G.PROP | G.ITEM | G.TOOL);
export const GROUP_HELD = groups(G.HELD, 0);                         // a held ball passes through everything
export const GROUP_TOOL = groups(G.TOOL, G.STATIC | G.PROP | G.ITEM); // a held mallet hits things

const _v = new V3(), _q = new Q();

export class Phys {
  constructor() {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = STEP;
    this.world.numSolverIterations = 8;   // steadier stacks of bottles and cans
    this.events = new RAPIER.EventQueue(true);
    this.info = new Map();       // collider handle -> { mat, owner, tag }
    this.links = [];             // { body, obj } dynamic bodies drawn by a three.js object
    this.preStep = new Set();    // functions run before every physics step (held items, moving targets)
    this.onSound = null;         // (soundName, strength 0..1, position, info) -> void
    this.onCollide = null;       // (infoA, infoB, started) -> void for sensors
    this.acc = 0;
    this.owner = null;           // while a booth is being built, everything made is marked as its own (for rebuilds)
    this.time = 0;               // physics clock (seconds)
    this.lastSound = new Map();
  }

  // ---------------------------------------------------------------- stepping
  step(dt) {
    this.acc += Math.min(dt, 0.1);
    let n = 0;
    while (this.acc >= STEP && n < MAX_STEPS) {
      // just before the last step of this frame, remember where everything was, so drawing can blend between the two
      if (this.acc < 2 * STEP || n === MAX_STEPS - 1) this._remember();
      for (const f of this.preStep) f(STEP, this.time);
      this.world.step(this.events);
      this.time += STEP;
      this.acc -= STEP;
      n++;
      this.events.drainContactForceEvents(ev => this._contact(ev));
      this.events.drainCollisionEvents((h1, h2, started) => {
        if (!this.onCollide) return;
        const a = this.info.get(h1), b = this.info.get(h2);
        if (a || b) this.onCollide(a, b, started, h1, h2);
      });
    }
    if (n === MAX_STEPS) this.acc = 0;
    this.sync();
    return n;
  }

  // Smooth drawing (2026-12-09, owner: things felt "spastic, like an earthquake"). Physics runs 120 steps a second and
  // the headset draws 72 frames, so a frame gets one step or two in an uneven rhythm; drawn straight from the physics,
  // moving things lurch. Instead each moving thing is drawn blended between its last two steps by how far the clock is
  // into the next one: even motion every frame, at most one step (8 ms) behind. A jump (a reset, a teleport to the tray)
  // is drawn at once, not slid.
  _remember() {
    for (const l of this.links) {
      const b = l.body; if (b.isFixed?.()) { l.prev = null; continue; }
      const t = b.translation(), r = b.rotation();
      (l.prev ||= { p: new V3(), q: new Q(), ok: false }).p.set(t.x, t.y, t.z); l.prev.q.set(r.x, r.y, r.z, r.w); l.prev.ok = true;
    }
  }
  sync() {
    const a = Math.max(0, Math.min(1, this.acc / STEP));
    for (const l of this.links) {
      if (l.body.userData?.owner?.remote) continue;   // someone else is playing this booth online: their headset moves it
      const t = l.body.translation(), r = l.body.rotation();
      l.obj.position.set(t.x, t.y, t.z);
      l.obj.quaternion.set(r.x, r.y, r.z, r.w);
      const pv = l.prev;
      if (pv?.ok && a < 1 && pv.p.distanceToSquared(l.obj.position) < 0.09) {
        // the newest step is drawn a fraction (1 - a) back toward the step before it
        l.obj.position.lerp(pv.p, 1 - a); l.obj.quaternion.slerp(pv.q, 1 - a);
      }
      if (pv) pv.ok = false;
    }
  }

  _contact(ev) {
    if (!this.onSound) return;
    const h1 = ev.collider1(), h2 = ev.collider2();
    const a = this.info.get(h1), b = this.info.get(h2);
    const f = ev.maxForceMagnitude();
    // force -> a 0..1 strength (rough impulse: force * step / a light object's mass)
    const strength = Math.min(1, f * STEP / 0.9);
    if (strength < 0.03) return;
    const key = Math.min(h1, h2) * 100000 + Math.max(h1, h2);
    const last = this.lastSound.get(key) || -1;
    if (this.time - last < 0.07) return;
    this.lastSound.set(key, this.time);
    const c = this.world.getCollider(h1);
    const p = c ? c.translation() : { x: 0, y: 0, z: 0 };
    // the louder-sounding material wins (glass and tin ring over wood)
    const rank = s => ({ glass: 6, tin: 5, metal: 5, pingpong: 4, ball: 3, plastic: 3, wood: 2, rubber: 2, cloth: 1, ground: 1, water: 1 }[s] || 0);
    const sa = a?.mat?.sound, sb = b?.mat?.sound;
    const sound = rank(sa) >= rank(sb) ? sa : sb;
    if (sound) this.onSound(sound, strength, p, a, b);
  }

  // ---------------------------------------------------------------- colliders
  _desc(shape) {
    const s = shape;
    switch (s.type) {
      case 'box': return RAPIER.ColliderDesc.cuboid(s.hx, s.hy, s.hz);
      case 'ball': return RAPIER.ColliderDesc.ball(s.r);
      case 'cyl': return RAPIER.ColliderDesc.cylinder(s.hh, s.r);
      case 'capsule': return RAPIER.ColliderDesc.capsule(s.hh, s.r);
      case 'cone': return RAPIER.ColliderDesc.cone(s.hh, s.r);
      case 'roundcyl': return RAPIER.ColliderDesc.roundCylinder(s.hh, s.r, s.br);
      case 'hull': return RAPIER.ColliderDesc.convexHull(s.points);
      case 'trimesh': return RAPIER.ColliderDesc.trimesh(s.vertices, s.indices);
      default: throw new Error('unknown shape ' + s.type);
    }
  }

  // shape: { type, ...dims, pos?: V3 (offset in body), quat?: Q }
  _attach(shape, body, { mat = 'wood', owner = this.owner, tag = null, group = GROUP_STATIC, sensor = false, density = 1, events = true, worldPos, worldQuat } = {}) {
    const m = MATERIALS[mat] || MATERIALS.wood;
    const d = this._desc(shape)
      .setFriction(shape.friction ?? m.friction)
      .setRestitution(shape.restitution ?? m.restitution)
      .setDensity(shape.density ?? density)
      .setCollisionGroups(group)
      .setSensor(sensor);
    if (sensor) d.setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.DEFAULT | RAPIER.ActiveCollisionTypes.KINEMATIC_FIXED | RAPIER.ActiveCollisionTypes.DYNAMIC_FIXED);
    let ev = 0;
    if (sensor) ev |= RAPIER.ActiveEvents.COLLISION_EVENTS;
    if (events && !sensor) { ev |= RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS; d.setContactForceEventThreshold(2); }
    if (ev) d.setActiveEvents(ev);
    const p = body ? shape.pos : worldPos, q = body ? shape.quat : worldQuat;
    if (p) d.setTranslation(p.x, p.y, p.z);
    if (q) d.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    const col = this.world.createCollider(d, body || undefined);
    this.info.set(col.handle, { mat: m, matName: mat, owner, tag, collider: col });
    return col;
  }

  // A fixed collider placed in the world.
  fixed(shape, pos, quat, opts = {}) {
    return this._attach(shape, null, { ...opts, worldPos: pos, worldQuat: quat });
  }

  // A dynamic body with one or more collider shapes. Returns the body.
  body(pos, quat, shapes, { kind = 'dynamic', mat = 'wood', owner = null, tag = null, group = GROUP_PROP, ccd = false,
    linDamp = 0.02, angDamp = 0.05, mass = null, sleep = true, obj = null, density = 1 } = {}) {
    const t = { dynamic: RAPIER.RigidBodyDesc.dynamic, kinematic: RAPIER.RigidBodyDesc.kinematicPositionBased, fixed: RAPIER.RigidBodyDesc.fixed }[kind]();
    t.setTranslation(pos.x, pos.y, pos.z).setLinearDamping(linDamp).setAngularDamping(angDamp).setCcdEnabled(ccd).setCanSleep(sleep);
    if (quat) t.setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w });
    const b = this.world.createRigidBody(t);
    owner = owner ?? this.owner;
    const list = Array.isArray(shapes) ? shapes : [shapes];
    const cols = list.map(s => this._attach(s, b, { mat: s.mat || mat, owner, tag, group, density }));
    if (mass != null) {
      // scale density so the body weighs `mass` kg
      const m0 = b.mass();
      if (m0 > 0) for (const c of cols) c.setDensity(c.density() * mass / m0);
    }
    b.userData = { owner, tag, cols };
    if (obj) this.link(b, obj);
    return b;
  }

  link(body, obj) { this.links.push({ body, obj }); }
  unlink(body) { this.links = this.links.filter(l => l.body !== body); }

  // Take away every collider and body a booth made (rebuilding it in another layout).
  removeOwned(owner) {
    const bodies = new Set(), loose = [];
    for (const [h, inf] of this.info) {
      if (inf.owner !== owner) continue;
      const c = inf.collider, p = c?.parent?.();
      if (p) bodies.add(p); else if (c) loose.push(c);
      this.info.delete(h);
    }
    for (const b of this.world.bodies.getAll?.() || []) if (b.userData?.owner === owner) bodies.add(b);
    for (const b of bodies) { this.unlink(b); try { this.world.removeRigidBody(b); } catch { } }
    for (const c of loose) { try { this.world.removeCollider(c, false); } catch { } }
  }
  remove(body) {
    this.unlink(body);
    for (const c of body.userData?.cols || []) this.info.delete(c.handle);
    this.world.removeRigidBody(body);
  }

  // Ray cast; returns { point, normal, dist, info } or null. filterGroups limits what it can hit.
  ray(origin, dir, maxDist = 30, filterGroups = groups(0xffff, G.STATIC | G.PROP | G.ITEM | G.SENSOR), solid = true) {
    const r = new RAPIER.Ray({ x: origin.x, y: origin.y, z: origin.z }, { x: dir.x, y: dir.y, z: dir.z });
    const hit = this.world.castRayAndGetNormal(r, maxDist, solid, undefined, filterGroups);
    if (!hit) return null;
    const p = r.pointAt(hit.timeOfImpact);
    return { point: new V3(p.x, p.y, p.z), normal: new V3(hit.normal.x, hit.normal.y, hit.normal.z), dist: hit.timeOfImpact, info: this.info.get(hit.collider.handle), collider: hit.collider };
  }

  // Helpers for reading bodies as three.js values.
  static pos(body, out = new V3()) { const t = body.translation(); return out.set(t.x, t.y, t.z); }
  static quat(body, out = new Q()) { const r = body.rotation(); return out.set(r.x, r.y, r.z, r.w); }
  static vel(body, out = new V3()) { const v = body.linvel(); return out.set(v.x, v.y, v.z); }
  static place(body, pos, quat) {
    body.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
    if (quat) body.setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }
}

// Turn a three.js geometry (with a world matrix) into Rapier trimesh arrays.
export function trimeshFrom(geometry, matrix) {
  const g = geometry.index ? geometry : geometry; // non-indexed is fine too
  const pos = g.attributes.position;
  const verts = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i);
    if (matrix) _v.applyMatrix4(matrix);
    verts[i * 3] = _v.x; verts[i * 3 + 1] = _v.y; verts[i * 3 + 2] = _v.z;
  }
  let idx;
  if (g.index) idx = new Uint32Array(g.index.array);
  else { idx = new Uint32Array(pos.count); for (let i = 0; i < pos.count; i++) idx[i] = i; }
  return { type: 'trimesh', vertices: verts, indices: idx };
}

export function hullFrom(geometry, matrix) {
  const pos = geometry.attributes.position;
  const pts = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i);
    if (matrix) _v.applyMatrix4(matrix);
    pts[i * 3] = _v.x; pts[i * 3 + 1] = _v.y; pts[i * 3 + 2] = _v.z;
  }
  return { type: 'hull', points: pts };
}

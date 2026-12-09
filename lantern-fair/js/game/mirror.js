// The magic mirror (2026-12-08, owner: "add a mirror so people can see their character in real time with all of these
// cosmetics on"). A standing mirror beside the prize shop shows you as everyone else sees you: your caricature with
// your hat, shirt, mitts and pet, moving as you move.
// How: each frame it's in view, the scene is drawn once from your head reflected through the mirror's plane, with a
// frustum cut to the mirror's frame (an off-axis projection), into a texture on the glass. One extra view, only while
// you can see the mirror; the picture is the same for both eyes (like a very good screen), so it never fights your eyes.
import { THREE, V3, HEADLESS } from '../core/util.js';
import { Kit } from '../core/kit.js';
import { SELF_LAYER } from './avatar.js';

export class Mirror {
  // at: world position of the mirror's centre on the floor; yaw: which way it faces (toward the viewer)
  constructor(game, at, yaw, { w = 1.05, h = 1.75, lift = 0.18 } = {}) {
    this.game = game; this.w = w; this.h = h;
    this.root = new THREE.Group(); this.root.position.copy(at); this.root.rotation.y = yaw;
    game.scene.add(this.root);
    const p = game.theme.pal, k = new Kit(game, this.root, null), cy = lift + h / 2;
    // an oval-topped gold frame on a little stand
    k.box(w + 0.16, 0.08, 0.1, [0, lift - 0.04, 0], p.gold); k.box(w + 0.16, 0.08, 0.1, [0, lift + h + 0.04, 0], p.gold);
    for (const s of [-1, 1]) { k.box(0.08, h + 0.16, 0.1, [s * (w / 2 + 0.04), cy, 0], p.gold); k.box(0.1, 0.06, 0.5, [s * (w / 2 - 0.05), 0.03, 0], p.wood); }
    k.box(w, h, 0.04, [0, cy, -0.04], p.dark);
    k.sphere(0.09, [0, lift + h + 0.16, 0], p.gold, { seg: 10 });
    k.commit();
    this.center = new V3(0, cy, 0.012);
    if (HEADLESS) return;
    this.rt = new THREE.WebGLRenderTarget(512, Math.round(512 * h / w), { samples: 2 });
    this.rt.texture.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(w, h), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));   // a mirror image
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.rt.texture, color: 0xeef4ff, fog: false }));
    this.mesh.position.copy(this.center); this.root.add(this.mesh);
    this.cam = new THREE.PerspectiveCamera();
    this.cam.layers.enable(0); this.cam.layers.enable(SELF_LAYER);
    this.cam.matrixAutoUpdate = false;
    this.last = -1;
    this.mesh.onBeforeRender = (renderer, scene, camera) => this._render(renderer, scene, camera);
  }
  _render(renderer, scene, viewCam) {
    const g = this.game, f = g.stats.frames;
    if (this.last === f || this.busy || this.off) return;   // off: the frame-rate keeper needs the time          // once a frame (both eyes see the same picture)
    this.last = f;
    const E = g.rig.head();
    this.root.updateMatrixWorld(true);
    const P = this.mesh.getWorldPosition(new V3());
    const q = this.root.getWorldQuaternion(new THREE.Quaternion());
    const R = new V3(1, 0, 0).applyQuaternion(q), U = new V3(0, 1, 0).applyQuaternion(q), N = new V3(0, 0, 1).applyQuaternion(q);
    const rel = E.clone().sub(P), D = rel.dot(N);
    if (D < 0.08 || D > 9) return;
    const c = rel.dot(R), eu = rel.dot(U);
    const Ev = E.clone().addScaledVector(N, -2 * D);       // your head, reflected
    const cam = this.cam, n = Math.max(0.05, D - 0.005), s = n / D;
    cam.matrix.makeBasis(R.clone().negate(), U, N.clone().negate()).setPosition(Ev);
    cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrix).invert();
    cam.projectionMatrix.makePerspective((c - this.w / 2) * s, (c + this.w / 2) * s, (this.h / 2 - eu) * s, (-this.h / 2 - eu) * s, n, 120);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const cur = renderer.getRenderTarget(), xrOn = renderer.xr.enabled;
    this.busy = true; this.mesh.visible = false;
    renderer.xr.enabled = false;
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.xr.enabled = xrOn;
    renderer.setRenderTarget(cur);
    if (viewCam?.viewport) renderer.state.viewport(viewCam.viewport);   // in VR each eye has its own viewport
    this.mesh.visible = true; this.busy = false;
  }
}

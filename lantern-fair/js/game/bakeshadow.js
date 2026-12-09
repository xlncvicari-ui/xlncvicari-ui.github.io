// Baked sun shadows (2026-12-09, the owner liked the Godot test's baked light and asked for the new lighting).
// When a world loads, the fair is drawn ONCE from the sun's direction into a depth picture (2048 x 2048 over the whole
// fair). After that, every static surface (ground, decks, booths, props) checks that picture to know whether the sun
// reaches it, and is darkened softly where it doesn't: booths, trees, carts and the wheel cast soft shadows on the
// ground and on each other. It costs one small lookup per pixel, no real-time shadow pass, so the headset stays smooth.
// At night the shadows come from the moon and are much fainter.
import { THREE, V3, HEADLESS } from '../core/util.js';

export const SHADOW = { map: { value: null }, matrix: { value: new THREE.Matrix4() }, on: { value: 0 }, dark: { value: 0.6 }, texel: { value: 1 / 2048 } };

const SIZE = 2048, HALF = 64;

export function bakeShadows(game) {
  SHADOW.on.value = 0;
  if (HEADLESS || !game.renderer) return;
  const th = game.theme, dir = new V3(...th.sky.sunDir).normalize();
  if (dir.y < 0.08) return;
  let rt = game._shadowRT;
  if (!rt) {
    rt = game._shadowRT = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: true });
    rt.depthTexture = new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType);
    rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
  }
  const cam = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 1, 260);
  cam.position.copy(dir).multiplyScalar(130); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
  // only solid, ordinary-sized things cast: hide the sky, sea, glows, panels, points and lines while drawing
  const hidden = [];
  game.scene.traverse(o => {
    if (!o.visible) return;
    const m = o.material, big = o.geometry && (o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere))?.radius > 90;
    const solid = o.isMesh && !o.isInstancedMesh && m && !Array.isArray(m) && !m.transparent && m.depthWrite !== false && !m.isShaderMaterial && !big;
    if (!solid && (o.isMesh || o.isPoints || o.isLine || o.isSprite)) { o.visible = false; hidden.push(o); }
  });
  const r = game.renderer, xr = r.xr.enabled, cur = r.getRenderTarget(), bg = game.scene.background, fog = game.scene.fog;
  game.scene.background = null; game.scene.fog = null;
  r.xr.enabled = false;
  r.setRenderTarget(rt); r.clear(); r.render(game.scene, cam);
  r.setRenderTarget(cur); r.xr.enabled = xr;
  game.scene.background = bg; game.scene.fog = fog;
  for (const o of hidden) o.visible = true;
  SHADOW.map.value = rt.depthTexture;
  SHADOW.matrix.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  SHADOW.dark.value = th.isNight ? 0.86 : 0.55;
  SHADOW.on.value = 1;
}

// Hooks the shadow lookup into a material's shader (the shared static scenery material).
export function shadowShader(sh) {
  Object.assign(sh.uniforms, { shMap: SHADOW.map, shMat: SHADOW.matrix, shOn: SHADOW.on, shDark: SHADOW.dark, shTexel: SHADOW.texel });
  sh.vertexShader = 'uniform mat4 shMat;\nvarying vec4 vSh;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvSh = shMat * modelMatrix * vec4(transformed, 1.0);');
  sh.fragmentShader = `uniform sampler2D shMap; uniform float shOn, shDark, shTexel; varying vec4 vSh;
    float shTap(vec2 uv, float d){ return d - 0.0015 > texture2D(shMap, uv).x ? 1.0 : 0.0; }
    ` + sh.fragmentShader.replace('#include <opaque_fragment>', `
    if (shOn > 0.5) {
      vec3 p = vSh.xyz / vSh.w * 0.5 + 0.5;
      if (p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0) {
        float o = shTexel * 1.5;
        float s = (shTap(p.xy + vec2(-o, -o), p.z) + shTap(p.xy + vec2(o, -o), p.z) + shTap(p.xy + vec2(-o, o), p.z) + shTap(p.xy + vec2(o, o), p.z)) * 0.25;
        outgoingLight *= mix(1.0, shDark, s * (1.0 - vGlow));
      }
    }
    #include <opaque_fragment>`);
}

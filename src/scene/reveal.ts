// "Buried in sand" reveal. Every material in a station's scene starts covered in
// sand (sand colour, fully matte). When the camera arrives, the wind strips the
// sand away from the top down with a ragged edge, uncovering the real surface, and
// the loose sand blows off downwind as particles.
import * as THREE from 'three';
import { WIND, type LightUniform } from './atmosphere';

export interface Reveal { value: number }   // 0 = buried, 1 = clear

const NOISE = /* glsl */ `
  float rvHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float rvNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(rvHash(i), rvHash(i + vec3(1,0,0)), f.x), mix(rvHash(i + vec3(0,1,0)), rvHash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(rvHash(i + vec3(0,0,1)), rvHash(i + vec3(1,0,1)), f.x), mix(rvHash(i + vec3(0,1,1)), rvHash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }`;

/** Patch every standard material under `root` so it can be buried / uncovered. */
export function buryInSand(root: THREE.Object3D, reveal: Reveal, top: number) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const patched = mats.map((m) => {
      const mat = m as THREE.MeshStandardMaterial;
      if (!mat.isMeshStandardMaterial || /glass|flame|fire/i.test(mat.name)) return m;
      const c = mat.clone();
      c.onBeforeCompile = (sh) => {
        sh.uniforms.reveal = reveal;
        sh.uniforms.revealTop = { value: top };
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vRvW;')
          .replace('#include <project_vertex>', 'vRvW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>\nuniform float reveal; uniform float revealTop; varying vec3 vRvW;\n${NOISE}
            float sandCover() {
              float h = clamp(vRvW.y / revealTop, 0.0, 1.0);
              float n = rvNoise(vRvW * 6.0) * 0.6 + rvNoise(vRvW * 23.0) * 0.4;
              float edge = (1.0 - h) * 0.7 + n * 0.45;          // the top is uncovered first
              return smoothstep(reveal * 1.25 - 0.08, reveal * 1.25 + 0.08, edge);
            }`)
          .replace('#include <map_fragment>', `#include <map_fragment>
            float cover = sandCover();
            vec3 sandCol = vec3(0.55, 0.45, 0.33) * (0.8 + 0.4 * rvNoise(vRvW * 40.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, sandCol, cover);`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 1.0, cover);')
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.0, cover);')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= 1.0 - cover;');
      };
      c.customProgramCacheKey = () => 'sand-reveal';
      return c;
    });
    mesh.material = Array.isArray(mesh.material) ? patched : patched[0];
  });
}

/**
 * The sand blown off the objects: grains start on the objects' bounding volume and
 * fly downwind, lifted by the gust and pulled down by gravity, fading as they go.
 * `burst.value` = seconds since the reveal started (negative = not yet).
 */
export function sandBurst(box: THREE.Box3, lights: LightUniform, n = 2200) {
  const seed = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const burst = { value: -1 };
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { burst, bmin: { value: box.min.clone() }, bmax: { value: box.max.clone() }, px: { value: Math.min(devicePixelRatio, 1.75) }, lights },
    vertexShader: /* glsl */ `
      attribute vec4 seed; uniform float burst; uniform vec3 bmin; uniform vec3 bmax; uniform float px;
      uniform vec4 lights[8];
      varying vec3 vC; varying float vA;
      void main() {
        vec3 p0 = mix(bmin, bmax, seed.xyz);
        // a grain leaves when the stripping edge (top → bottom) reaches its height
        float hN = (p0.y - bmin.y) / max(bmax.y - bmin.y, 0.01);
        float t = burst - (1.0 - hN) * 1.6 - seed.w * 0.4;
        if (t < 0.0 || burst < 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vA = 0.0; return; }
        vec3 wind = vec3(${WIND.x.toFixed(3)}, 0.0, ${WIND.y.toFixed(3)}) * (1.2 + seed.x * 1.6);
        vec3 lift = vec3(0.0, 0.9 + seed.y * 1.2, 0.0);
        vec3 p = p0 + (wind + lift) * t + vec3(0.0, -0.5 * 3.0 * t * t, 0.0);   // drag-free arc, light gravity
        p.y = max(p.y, 0.01);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(px * 5.0 / -mv.z, 0.7, 2.4 * px);
        float l = 0.06;
        for (int i = 0; i < 8; i++) { vec3 d = lights[i].xyz - p; l += lights[i].w / (1.0 + dot(d, d) * 0.9); }
        vC = vec3(0.86, 0.74, 0.58) * l;
        vA = smoothstep(0.0, 0.1, t) * (1.0 - smoothstep(0.6, 1.8, t)) * 0.8;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC, vA * smoothstep(0.5, 0.15, d)); }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  return { object: pts, burst };
}

// Night atmosphere: a dark sky with crisp stars, sand blown across the ground,
// and fine dust in the air. The sand and dust are lit only by the real light
// sources in the scene (the glowing numerals and the lantern), passed in as
// `lights` (xyz = position, w = strength).
import * as THREE from 'three';

export const HORIZON = new THREE.Color('#0a0c12');
export const MAX_LIGHTS = 8;

export interface LightUniform { value: THREE.Vector4[] }
export const lightUniform = (): LightUniform => ({ value: Array.from({ length: MAX_LIGHTS }, () => new THREE.Vector4()) });

const LIGHT_GLSL = /* glsl */ `
  uniform vec4 lights[${MAX_LIGHTS}];
  vec3 nightLight(vec3 p) {
    float l = 0.0;
    for (int i = 0; i < ${MAX_LIGHTS}; i++) {
      vec3 d = lights[i].xyz - p;
      l += lights[i].w / (1.0 + dot(d, d) * 0.9);
    }
    return vec3(0.07, 0.08, 0.11) + vec3(1.0, 0.86, 0.66) * l; // faint moon + warm light
  }`;

const NOISE_GLSL = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }`;

/** Direction of the moon (low over the dunes, upper left of the view) and the Milky Way's plane. */
export const MOON_DIR = new THREE.Vector3(-0.36, 0.2, -0.91).normalize();
const GALAXY_N = new THREE.Vector3(0.62, 0.42, -0.66).normalize();


/**
 * Sky: black, with stars only. A desert night far from any city: the sky is black right
 * down to a faint haze at the horizon, stars are tiny points of uneven brightness (most
 * barely visible, a few bright), with a slow twinkle that is stronger near the horizon.
 */
export function sky() {
  const group = new THREE.Group();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(100, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { horizon: { value: HORIZON } },
      vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 horizon; varying vec3 vDir;
        void main() {
          float h = max(normalize(vDir).y, 0.0);
          gl_FragColor = vec4(mix(horizon, vec3(0.0), smoothstep(0.0, 0.22, h)), 1.0);
        }`,
    }),
  );
  dome.renderOrder = -3;
  group.add(dome);

  const n = 3200;
  const pos = new Float32Array(n * 3), seed = new Float32Array(n * 2);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    do {
      v.randomDirection();
      if (i % 3 === 0) v.addScaledVector(GALAXY_N, -v.dot(GALAXY_N) * (0.8 + Math.random() * 0.18)).normalize(); // a faint band of the Milky Way
    } while (v.y < 0.03);
    pos.set([v.x * 90, v.y * 90, v.z * 90], i * 3);
    seed.set([Math.pow(Math.random(), 9), Math.random()], i * 2); // magnitudes: very few bright stars
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 2));
  const starMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 }, px: { value: Math.min(devicePixelRatio, 1.75) } },
    vertexShader: /* glsl */ `
      attribute vec2 seed; uniform float time; uniform float px; varying float vA; varying vec3 vC;
      void main() {
        float air = 1.0 - smoothstep(4.0, 40.0, position.y);
        float tw = 1.0 - (0.1 + 0.4 * air) * (0.5 + 0.5 * sin(time * (1.2 + seed.y * 4.0) + seed.y * 40.0));
        vA = (0.08 + seed.x * 1.6) * tw * smoothstep(1.0, 14.0, position.y);
        vC = mix(vec3(1.0, 0.88, 0.76), vec3(0.82, 0.88, 1.0), fract(seed.y * 7.3));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (1.1 + seed.x * 1.8) * px;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA; varying vec3 vC;
      void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * vA * smoothstep(0.5, 0.1, d), 1.0); }`,
  });
  const stars = new THREE.Points(g, starMat);
  stars.renderOrder = -2;
  group.add(stars);

  return {
    group,
    update: (t: number, cam: THREE.Vector3) => {
      group.position.copy(cam);
      starMat.uniforms.time.value = t;
    },
  };
}

/** Wind direction over the ground (x, z): blowing toward the camera and a little to the right. */
export const WIND = new THREE.Vector2(0.38, 1).normalize();
const WIND_GLSL = `const vec2 WIND = vec2(${WIND.x.toFixed(4)}, ${WIND.y.toFixed(4)});`;

/** Wrap a world position into a window around the camera, flowing with the wind. */
const WRAP_GLSL = /* glsl */ `
  vec2 wrapAround(vec2 p, vec3 cam, float W, float D) {
    p.x = mod(p.x - cam.x + W * 0.5, W) - W * 0.5 + cam.x;
    p.y = cam.z + 1.0 - mod(cam.z + 1.0 - p.y, D);   // p.y holds z here
    return p;
  }`;

/**
 * Light reaching a dust grain, including forward scattering: a grain between the
 * camera and a light glows (as dust does in a headlight beam).
 */
const SCATTER_GLSL = /* glsl */ `
  vec3 scatterLight(vec3 p, vec3 cam) {
    vec3 toCam = normalize(cam - p);
    float l = 0.0;
    for (int i = 0; i < ${MAX_LIGHTS}; i++) {
      vec3 d = p - lights[i].xyz;
      float r2 = dot(d, d);
      float cosT = dot(normalize(d), toCam);
      float g = 0.72;                                                   // Henyey–Greenstein, forward
      float hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosT, 1.5);
      l += lights[i].w * (1.0 / (1.0 + r2 * 0.9) + hg * 0.05 / (1.0 + r2 * 0.03));
    }
    return vec3(0.06, 0.065, 0.085) + vec3(1.0, 0.86, 0.66) * l;
  }`;

/**
 * Saltation: how wind really moves sand. Grains are lifted, fly a short ballistic
 * arc under gravity (y = v0·τ − ½gτ²), land and are kicked up again, travelling
 * downwind in hops a few centimetres high. Gusts sweep through and set more grains moving.
 */
export function saltation(lights: LightUniform, n = 9000) {
  const seed = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { time: { value: 0 }, cam: { value: new THREE.Vector3() }, px: { value: Math.min(devicePixelRatio, 1.75) }, lights },
    vertexShader: /* glsl */ `
      attribute vec4 seed; uniform float time; uniform vec3 cam; uniform float px; varying vec3 vC; varying float vA;
      ${LIGHT_GLSL}
      ${NOISE_GLSL}
      ${WIND_GLSL}
      ${WRAP_GLSL}
      void main() {
        const float G = 9.8, W = 12.0, D = 24.0;
        float v0 = 0.9 + seed.w * 1.3;                 // take-off speed (m/s): hops 4–25 cm
        float T = 2.0 * v0 / G;                         // flight time of one hop
        float u = 2.2 + seed.w * 2.4;                   // downwind speed
        float tt = time + seed.z * 7.0;
        float hop = floor(tt / T), tau = tt - hop * T;
        float k = 0.55 + 0.45 * hash(vec2(hop, seed.x * 97.0)); // every hop is a little different
        vec2 xz = vec2(seed.x * W, seed.y * D) + WIND * u * time;
        xz = wrapAround(xz, cam, W, D);
        float y = k * (v0 * tau - 0.5 * G * tau * tau) + 0.015;
        vec3 p = vec3(xz.x, y, xz.y);
        // gusts: bands of activity travelling with the wind
        float gust = noise((xz - WIND * time * 3.0) * 0.25) * 0.8 + noise(xz * 0.9 - WIND * time * 4.0) * 0.4;
        float moving = smoothstep(0.45, 0.75, gust + seed.z * 0.15);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float depth = -mv.z;
        gl_PointSize = clamp(1.4 * px * 4.0 / depth, 0.6, 2.2 * px);
        vC = vec3(0.86, 0.74, 0.58) * nightLight(p);
        vA = moving * smoothstep(0.4, 1.2, depth) * smoothstep(22.0, 9.0, depth) * smoothstep(5.5, 3.0, abs(xz.x));
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC, vA * smoothstep(0.5, 0.2, d)); }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 3;
  return { object: pts, update: (t: number, cam: THREE.Vector3) => { mat.uniforms.time.value = t; mat.uniforms.cam.value.copy(cam); } };
}

/**
 * Suspended dust: fine particles carried by the wind toward (and past) the camera,
 * stirred by turbulence (the wind is faster higher up), arriving in gusty clouds.
 * Close to the lens they become big soft out-of-focus specks.
 */
export function dust(lights: LightUniform, n = 2600) {
  const seed = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) seed.set([Math.random(), Math.pow(Math.random(), 1.8), Math.random(), Math.random()], i * 4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { time: { value: 0 }, cam: { value: new THREE.Vector3() }, px: { value: Math.min(devicePixelRatio, 1.75) }, lights },
    vertexShader: /* glsl */ `
      attribute vec4 seed; uniform float time; uniform vec3 cam; uniform float px; varying vec3 vC; varying float vA;
      ${LIGHT_GLSL}
      ${SCATTER_GLSL}
      ${NOISE_GLSL}
      ${WIND_GLSL}
      ${WRAP_GLSL}
      void main() {
        const float W = 14.0, D = 26.0;
        float h = 0.05 + seed.y * 2.8;
        float u = 1.6 * log(1.0 + h * 8.0) / log(9.0) + 0.4;   // log wind profile: faster with height
        u *= 0.8 + seed.w * 0.5;
        vec2 xz = vec2(seed.x * W, seed.z * D) + WIND * u * time;
        // turbulence: eddies displace the grain (smooth, so it reads as air, not jitter)
        float e1 = time * (0.5 + seed.w * 0.4) + seed.x * 40.0;
        xz += vec2(sin(e1) * 0.25 + sin(e1 * 2.3) * 0.08, cos(e1 * 0.8) * 0.2);
        xz = wrapAround(xz, cam, W, D);
        float y = h + sin(time * (0.7 + seed.w) + seed.z * 30.0) * 0.12 * (0.4 + seed.y)
                    + noise(xz * 0.5 - WIND * time) * 0.3 * seed.y;
        vec3 p = vec3(xz.x, y, xz.y);
        float cloud = smoothstep(0.35, 0.8, noise((xz - WIND * time * 1.6) * 0.18) * 0.7 + noise(xz * 0.6) * 0.3);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float depth = max(-mv.z, 0.01);
        float size = (1.0 + seed.w * 1.4) * px * 7.0 / depth;
        gl_PointSize = clamp(size, 0.7, 46.0 * px);
        vC = vec3(0.86, 0.76, 0.62) * scatterLight(p, cam);
        // big near specks are blurred: same light spread over more pixels
        float spread = clamp(2.5 / max(size, 1.0), 0.04, 1.0);
        vA = (0.3 + 0.5 * cloud) * (0.4 + 0.6 * seed.w) * spread * smoothstep(0.12, 0.5, depth) * smoothstep(24.0, 12.0, depth);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC, vA * smoothstep(0.5, 0.0, d)); }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  return { object: pts, update: (t: number, cam: THREE.Vector3) => { mat.uniforms.time.value = t; mat.uniforms.cam.value.copy(cam); } };
}

/**
 * Wind ripples on the sand: small parallel crests (~12 cm apart) across the wind,
 * added to the sand material's normals. They fade out in the distance (no shimmer).
 */
export function addWindRipples(mat: THREE.MeshStandardMaterial) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRipW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvRipW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRipW;\n${NOISE_GLSL}\n${WIND_GLSL}`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          vec2 q = vRipW.xz;
          float warp = noise(q * 0.7) * 2.6 + noise(q * 2.3) * 0.6;
          float ph = dot(q, WIND) * 52.0 + warp * 6.0;
          // asymmetric ripple: gentle windward slope, steep lee face
          float s = sin(ph), c = cos(ph);
          float dh = (c + 0.35 * cos(2.0 * ph)) ;
          vec2 grad = WIND * dh * 52.0 * 0.0016;
          float fade = 1.0 - smoothstep(4.0, 16.0, length(vRipW - cameraPosition));
          vec3 nW = normalize(vec3(-grad.x * fade, 1.0, -grad.y * fade));
          vec3 nV = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
          normal = normalize(normal + (nV - (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) * 1.4);
        }`);
  };
}

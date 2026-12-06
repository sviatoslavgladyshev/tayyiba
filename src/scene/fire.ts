// A camp fire: flames (noise-driven, camera-facing), embers that rise on the heat
// and drift with the wind while they cool, a thin smoke, and a flickering light
// that lights the camp. Everything is procedural, so it moves like fire.
import * as THREE from 'three';
import { WIND } from './atmosphere';

const NOISE = /* glsl */ `
  float fHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float fNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(fHash(i), fHash(i + vec2(1, 0)), f.x), mix(fHash(i + vec2(0, 1)), fHash(i + vec2(1, 1)), f.x), f.y);
  }
  float fFbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * fNoise(p); p = p * 2.07 + 1.3; a *= 0.5; } return s; }`;

/** One flame sheet: a camera-facing quad whose shape is cut from rising noise. */
function flameSheet(w: number, h: number, seed: number, timeU: { value: number }) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { time: timeU, seed: { value: seed }, size: { value: new THREE.Vector2(w, h) } },
    vertexShader: /* glsl */ `
      uniform vec2 size; varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);      // billboard around the base
        c.xy += (uv - vec2(0.5, 0.0)) * size;
        gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time; uniform float seed; varying vec2 vUv;
      ${NOISE}
      void main() {
        vec2 uv = vUv;
        float x = (uv.x - 0.5) * 2.0;
        // noise scrolls upward fast (hot gas rising), warped sideways
        vec2 q = vec2(uv.x * 3.0 + seed, uv.y * 2.2 - time * 2.4);
        float n = fFbm(q + vec2(fFbm(q * 0.6 + time * 0.3) * 0.8, 0.0));
        // flame body: wide at the base, narrowing upward; licks break off at the top
        float body = 1.0 - smoothstep(0.0, 1.0, abs(x) / (1.0 - uv.y * 0.85 + 0.05));
        float f = body * (1.0 - uv.y * 0.9) * 1.6 - (1.0 - n) * (0.35 + uv.y * 0.9);
        f = clamp(f, 0.0, 1.0);
        f *= smoothstep(0.0, 0.08, uv.y);
        // colour by temperature: white-yellow core → orange → deep red edges
        vec3 col = mix(vec3(0.55, 0.06, 0.0), vec3(1.0, 0.42, 0.06), smoothstep(0.05, 0.4, f));
        col = mix(col, vec3(1.0, 0.86, 0.55), smoothstep(0.45, 0.85, f));
        gl_FragColor = vec4(col * f * 1.7, f);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), mat);
  m.frustumCulled = false;
  return m;
}

/** Embers: spawn in the fire, rise (buoyancy) with turbulence, drift downwind, cool and die. */
function embers(n: number, timeU: { value: number }) {
  const seed = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { time: timeU, px: { value: Math.min(devicePixelRatio, 1.75) } },
    vertexShader: /* glsl */ `
      attribute vec4 seed; uniform float time; uniform float px; varying vec3 vC; varying float vA;
      void main() {
        float life = 1.6 + seed.x * 2.4;
        float t = mod(time + seed.y * life * 3.0, life);
        float a = t / life;
        vec3 p = vec3((seed.z - 0.5) * 0.35, 0.1, (seed.w - 0.5) * 0.35);
        // buoyant rise that slows as the ember cools, plus sideways eddies and wind drift
        p.y += (1.4 + seed.w) * (1.0 - exp(-t * 1.3)) * 1.1;
        p.x += sin(t * 3.0 + seed.x * 20.0) * 0.12 * a + ${WIND.x.toFixed(3)} * t * t * 0.18;
        p.z += cos(t * 2.4 + seed.z * 20.0) * 0.12 * a + ${WIND.y.toFixed(3)} * t * t * 0.18;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(px * (2.4 - a) * 3.0 / -mv.z * 2.0, 1.0, 3.0 * px);
        vC = mix(vec3(1.0, 0.75, 0.3), vec3(0.8, 0.15, 0.0), a) * 2.0;   // cools from yellow to red
        vA = (1.0 - a) * smoothstep(0.0, 0.05, a) * (0.5 + 0.5 * sin(time * 20.0 + seed.x * 50.0) * 0.5 + 0.5);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * vA * smoothstep(0.5, 0.1, d), 1.0); }`,
  });
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  return p;
}

/** Smoke: a few large soft puffs, rising and bending downwind, very faint. */
function smoke(n: number, timeU: { value: number }) {
  const seed = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random()], i * 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 2));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { time: timeU, px: { value: Math.min(devicePixelRatio, 1.75) } },
    vertexShader: /* glsl */ `
      attribute vec2 seed; uniform float time; uniform float px; varying float vA;
      void main() {
        float life = 5.0;
        float t = mod(time + seed.x * life, life), a = t / life;
        vec3 p = vec3(0.0, 0.7 + t * 0.55, 0.0);
        p.xz += vec2(${WIND.x.toFixed(3)}, ${WIND.y.toFixed(3)}) * t * t * 0.09 + vec2(sin(t + seed.y * 9.0), cos(t * 0.7)) * 0.1 * a;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = px * (0.4 + a * 1.6) * 260.0 / -mv.z;
        vA = smoothstep(0.0, 0.15, a) * (1.0 - a) * 0.09;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.16, 0.14, 0.13), vA * smoothstep(0.5, 0.0, d)); }`,
  });
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  return p;
}

export function campFire(scale = 1) {
  const time = { value: 0 };
  const group = new THREE.Group();
  const flames = new THREE.Group();
  flames.add(
    flameSheet(0.75 * scale, 1.15 * scale, 0.0, time),
    flameSheet(0.55 * scale, 0.9 * scale, 3.7, time),
    flameSheet(0.4 * scale, 1.3 * scale, 7.9, time),
  );
  flames.children.forEach((f, i) => f.position.set((i - 1) * 0.06 * scale, 0.05, (i % 2) * 0.05));
  flames.renderOrder = 5;
  group.add(flames, embers(160, time), smoke(28, time));
  const light = new THREE.PointLight('#ff8a3a', 9, 0, 2);
  light.position.set(0, 0.55 * scale, 0);
  group.add(light);
  return {
    group, light,
    /** current brightness (0–1.2) for other shaders */
    flicker: 1,
    update(t: number) {
      time.value = t;
      // fire flicker: several incommensurate frequencies + a little noise
      const f = 0.82 + 0.1 * Math.sin(t * 9.1) + 0.07 * Math.sin(t * 15.7 + 1.3) + 0.06 * Math.sin(t * 23.3 + 0.4) + Math.random() * 0.05;
      this.flicker = f;
      light.intensity = 9 * f;
      light.position.x = Math.sin(t * 7.0) * 0.03;
    },
  };
}

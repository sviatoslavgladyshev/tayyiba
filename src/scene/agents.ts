// Living animals. Each agent walks, runs, stops, grazes or hunts on its own, picks
// routes that are clear of obstacles, steers around anything in its way (rocks,
// tents, the fire, the numeral, other animals), never slides (ground speed is the
// measured foot-stance speed of its gait), and leaves footprints in the sand with a
// small kick of sand at every step.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { duneHeight } from './terrain';
import { WIND, type LightUniform } from './atmosphere';

export type Rigged = { scene: THREE.Object3D; clips: THREE.AnimationClip[] };
export interface Obstacle { x: number; z: number; r: number }

// ───────────────────────── footprints + kicked sand ─────────────────────────

const MAX_PRINTS = 900, MAX_KICKS = 1200;

/** One shared system for the whole desert (world coordinates). */
export class SandMarks {
  readonly object = new THREE.Group();
  private prints: THREE.InstancedMesh;
  private printBirth: THREE.InstancedBufferAttribute;
  private pi = 0;
  private kickGeo: THREE.BufferGeometry;
  private ki = 0;
  private time = { value: 0 };
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);

  constructor(lights: LightUniform) {
    // A footprint is a small dent: darker in the hollow, a lighter rim pushed up on the far side.
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.printBirth = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PRINTS).fill(-1e4), 1);
    geo.setAttribute('birth', this.printBirth);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 } }]),
      vertexShader: /* glsl */ `
        attribute float birth; uniform float time; varying vec2 vUv; varying float vAge; varying vec3 vW;
        #include <fog_pars_vertex>
        void main() {
          vUv = uv; vAge = time - birth;
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz;
          vec4 mvPosition = viewMatrix * w;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        uniform vec4 lights[8]; varying vec2 vUv; varying float vAge; varying vec3 vW;
        #include <fog_pars_fragment>
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p * vec2(1.0, 0.8));
          float hollow = smoothstep(0.75, 0.25, r);
          float rim = smoothstep(0.55, 0.85, r) * smoothstep(1.0, 0.85, r) * smoothstep(-0.2, 0.6, p.y);
          float l = 0.07;
          for (int i = 0; i < 8; i++) { vec3 d = lights[i].xyz - vW; l += lights[i].w / (1.0 + dot(d, d) * 0.9); }
          // wind slowly fills the prints back in
          float fade = 1.0 - smoothstep(14.0, 30.0, vAge);
          float a = (hollow * 0.55 + rim * 0.25) * fade * smoothstep(0.0, 0.15, vAge);
          vec3 c = mix(vec3(0.0), vec3(0.9, 0.78, 0.62) * l * 1.4, rim / max(hollow * 0.55 + rim * 0.25, 0.001) * 0.25);
          gl_FragColor = vec4(c, a);
          #include <fog_fragment>
        }`,
    });
    mat.uniforms.lights = lights;
    mat.uniforms.time = this.time;
    this.prints = new THREE.InstancedMesh(geo, mat, MAX_PRINTS);
    this.prints.frustumCulled = false;
    this.prints.renderOrder = 1;
    for (let i = 0; i < MAX_PRINTS; i++) this.prints.setMatrixAt(i, this.m.makeScale(0, 0, 0));

    // Kicked sand: each grain flies a short ballistic arc (gravity), drifting downwind.
    this.kickGeo = new THREE.BufferGeometry();
    this.kickGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_KICKS * 3), 3));
    this.kickGeo.setAttribute('vel', new THREE.BufferAttribute(new Float32Array(MAX_KICKS * 3), 3));
    this.kickGeo.setAttribute('birth', new THREE.BufferAttribute(new Float32Array(MAX_KICKS).fill(-1e4), 1));
    const kmat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { time: this.time, lights, px: { value: Math.min(devicePixelRatio, 1.75) } },
      vertexShader: /* glsl */ `
        attribute vec3 vel; attribute float birth; uniform float time; uniform float px; uniform vec4 lights[8];
        varying vec3 vC; varying float vA;
        void main() {
          float t = time - birth;
          if (t < 0.0 || t > 1.2) { gl_Position = vec4(2.0); gl_PointSize = 0.0; vA = 0.0; return; }
          vec3 p = position + vel * t + vec3(${WIND.x.toFixed(3)}, 0.0, ${WIND.y.toFixed(3)}) * t * t * 0.6;
          p.y = max(position.y, p.y - 4.9 * t * t);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(px * 4.0 / -mv.z, 0.7, 2.5 * px);
          float l = 0.07;
          for (int i = 0; i < 8; i++) { vec3 d = lights[i].xyz - p; l += lights[i].w / (1.0 + dot(d, d) * 0.9); }
          vC = vec3(0.86, 0.74, 0.58) * l;
          vA = (1.0 - t / 1.2) * 0.85;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vA;
        void main() { float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC, vA * smoothstep(0.5, 0.15, d)); }`,
    });
    const kicks = new THREE.Points(this.kickGeo, kmat);
    kicks.frustumCulled = false;
    kicks.renderOrder = 4;
    this.object.add(this.prints, kicks);
  }

  /** A foot came down at world (x, z), heading `yaw`, for an animal of foot size `s`. */
  step(x: number, z: number, yaw: number, s: number, force: number) {
    const y = duneHeight(x, z) + 0.006;
    this.q.setFromAxisAngle(this.up, yaw);
    this.m.compose(new THREE.Vector3(x, y, z), this.q, new THREE.Vector3(s * 0.7, 1, s));
    this.prints.setMatrixAt(this.pi, this.m);
    this.printBirth.setX(this.pi, this.time.value);
    this.prints.instanceMatrix.addUpdateRange(this.pi * 16, 16);
    this.prints.instanceMatrix.needsUpdate = true;
    this.printBirth.addUpdateRange(this.pi, 1);
    this.printBirth.needsUpdate = true;
    this.pi = (this.pi + 1) % MAX_PRINTS;
    // kick
    const pos = this.kickGeo.attributes.position as THREE.BufferAttribute;
    const vel = this.kickGeo.attributes.vel as THREE.BufferAttribute;
    const birth = this.kickGeo.attributes.birth as THREE.BufferAttribute;
    const n = Math.round(4 + force * 8);
    for (let i = 0; i < n; i++) {
      const k = this.ki; this.ki = (this.ki + 1) % MAX_KICKS;
      const a = Math.random() * Math.PI * 2, sp = (0.15 + Math.random() * 0.5) * force;
      pos.setXYZ(k, x, y + 0.01, z);
      vel.setXYZ(k, Math.cos(a) * sp - Math.sin(yaw) * sp * 0.5, (0.4 + Math.random() * 0.9) * force, Math.sin(a) * sp - Math.cos(yaw) * sp * 0.5);
      birth.setX(k, this.time.value + Math.random() * 0.03);
    }
    pos.needsUpdate = vel.needsUpdate = birth.needsUpdate = true;
  }

  update(t: number) { this.time.value = t; }
}

// ───────────────────────── agents ─────────────────────────

export interface Gait { clip: string; speed: number } // ground speed in m/s at timeScale 1 (already scaled)
export interface Act { clip: string; time: number; weight: number }

export interface AgentSpec {
  src: Rigged;
  height: number;
  nativeH: number;
  /** Model's forward axis: +1 = +z, −1 = −z. */
  forward: 1 | -1;
  body: number;                 // body radius (m) for collisions
  halfLength?: number;          // long animals (camel): collide as a capsule, centre ± this along the heading
  foot: RegExp;                 // bones that touch the ground
  idle: string[];
  boxGround?: boolean;          // foot bones are ankles (above the hoof): ground by bounding box instead
  walk: Gait;                   // speeds here are measured stance speeds at native size
  run?: Gait;
  runChance?: number;
  idleTime?: [number, number];  // how long it stands still between walks (s)
  acts?: Act[];                 // things it does when it stops (graze, pounce…)
  area: THREE.Box2;             // where it may go (station coordinates)
  start: THREE.Vector2;
  turnRate?: number;
}

interface Foot { bone: THREE.Object3D; low: number; down: boolean; prevY: number }

/** Put a rigged animal's feet on y = 0: sample its walk cycle and lift/lower it so the
 *  lowest foot bone touches the ground (bind-pose boxes are unreliable for these rigs). */
function groundByFeet(inner: THREE.Object3D, scene: THREE.Object3D, mixer: THREE.AnimationMixer, clip: THREE.AnimationClip | undefined, feet: Foot[], pad: number) {
  if (!clip || !feet.length) return;
  const a = mixer.clipAction(clip).play();
  const v = new THREE.Vector3();
  let low = Infinity;
  for (let i = 0; i < 16; i++) {
    a.time = (i / 16) * clip.duration;
    mixer.update(0);
    inner.updateMatrixWorld(true);
    for (const f of feet) low = Math.min(low, f.bone.getWorldPosition(v).y);
  }
  a.stop();
  if (Number.isFinite(low)) scene.position.y -= low - pad;
}

export class Agent {
  readonly group: THREE.Group;
  pos: THREE.Vector2;
  yaw = Math.random() * Math.PI * 2;
  private mixer: THREE.AnimationMixer;
  private current: THREE.AnimationAction;
  private state: 'idle' | 'move' | 'act' = 'idle';
  private timer = 1 + Math.random() * 2;
  private gait: Gait;
  private target = new THREE.Vector2();
  private feet: Foot[] = [];
  private k: number;
  private v = new THREE.Vector3();
  private stamped = 0;
  private running = false;

  constructor(private s: AgentSpec, private world: { obstacles: Obstacle[]; agents: Agent[]; marks: SandMarks | null }) {
    const scene = cloneSkinned(s.src.scene);
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.frustumCulled = false;
      if ((o as THREE.Bone).isBone && s.foot.test(o.name)) this.feet.push({ bone: o, low: Infinity, down: false, prevY: 0 });
    });
    this.k = s.height / s.nativeH;
    // fit to height, standing on y = 0
    const inner = new THREE.Group();
    inner.add(scene);
    scene.scale.multiplyScalar(this.k);
    const box = new THREE.Box3().setFromObject(inner, true);
    scene.position.y -= box.min.y;
    this.group = new THREE.Group();
    this.group.add(inner);
    this.gait = { ...s.walk, speed: s.walk.speed * this.k };
    this.mixer = new THREE.AnimationMixer(scene);
    if (!s.boxGround) groundByFeet(inner, scene, this.mixer, s.src.clips.find((c) => c.name === s.walk.clip), this.feet, s.height * 0.012);
    this.current = this.action(s.idle[0]).play();
    this.current.time = Math.random() * this.current.getClip().duration;
    this.pos = s.start.clone();
    world.agents.push(this);
  }

  private vs = 0;
  get radius() { return this.s.body + (this.s.halfLength ?? 0) * 0.6; }
  /** Collision samples along the body: centre, and head/rear for long animals. */
  private samples() {
    const L = this.s.halfLength ?? 0;
    if (!L) return [0];
    return [-L, -L / 2, 0, L / 2, L];
  }

  private action(name: string) {
    return this.mixer.clipAction(this.s.src.clips.find((c) => c.name === name) ?? this.s.src.clips[0]);
  }

  private to(name: string, fade = 0.4, once = false) {
    const next = this.action(name);
    if (next === this.current) return;
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.fadeIn(fade).play();
    this.current.fadeOut(fade);
    this.current = next;
  }

  /** Is the straight line from a to b clear of every obstacle (with body clearance)? */
  private clear(a: THREE.Vector2, b: THREE.Vector2) {
    const ab = b.clone().sub(a), L2 = ab.lengthSq() || 1;
    for (const o of this.world.obstacles) {
      const t = THREE.MathUtils.clamp(((o.x - a.x) * ab.x + (o.z - a.y) * ab.y) / L2, 0, 1);
      if (Math.hypot(a.x + ab.x * t - o.x, a.y + ab.y * t - o.z) < o.r + this.radius + 0.05) return false;
    }
    return true;
  }

  private pick() {
    const A = this.s.area;
    for (let i = 0; i < 40; i++) {
      this.target.set(THREE.MathUtils.lerp(A.min.x, A.max.x, Math.random()), THREE.MathUtils.lerp(A.min.y, A.max.y, Math.random()));
      if (this.target.distanceTo(this.pos) < Math.max(1.2, this.s.height * 1.5)) continue; // big animals walk somewhere, not shuffle
      if (this.world.obstacles.some((o) => Math.hypot(this.target.x - o.x, this.target.y - o.z) < o.r + this.s.body + (this.s.halfLength ?? 0) + 0.25)) continue;
      if (this.clear(this.pos, this.target)) return true;
    }
    return false;
  }

  update(dt: number) {
    if (dt <= 0) return;
    const s = this.s;
    this.timer -= dt;
    if (this.state !== 'move' && this.timer <= 0) {
      const act = s.acts && Math.random() < 0.35 ? s.acts[Math.floor(Math.random() * s.acts.length)] : null;
      if (act && this.state === 'idle') { this.state = 'act'; this.to(act.clip, 0.4); this.timer = act.time; }
      else if (this.pick()) {
        this.state = 'move';
        this.running = !!s.run && Math.random() < (s.runChance ?? 0.25);
        const g = this.running ? s.run! : s.walk;
        this.gait = { clip: g.clip, speed: g.speed * this.k };
        this.vs = this.gait.speed * 0.6;
        this.to(g.clip, 0.45);
      } else { this.state = 'idle'; this.timer = 1.5; }
    }
    if (this.state === 'move') {
      const desired = this.target.clone().sub(this.pos);
      const d = desired.length();
      desired.normalize();
      // steer around obstacles and other animals that come close
      const rep = new THREE.Vector2();
      const near = (x: number, z: number, r: number) => {
        const dx = this.pos.x - x, dz = this.pos.y - z, dist = Math.hypot(dx, dz), clr = r + this.radius;
        if (dist < clr + 0.8 && dist > 1e-4) rep.addScaledVector(new THREE.Vector2(dx, dz).divideScalar(dist), (clr + 0.8 - dist) * 1.6);
      };
      this.world.obstacles.forEach((o) => near(o.x, o.z, o.r));
      this.world.agents.forEach((a) => a !== this && near(a.pos.x, a.pos.y, a.radius));
      desired.add(rep).normalize();
      const want = Math.atan2(desired.x, desired.y);
      let diff = ((want - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      this.yaw += THREE.MathUtils.clamp(diff, -(s.turnRate ?? 2) * dt, (s.turnRate ?? 2) * dt);
      diff = ((want - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      // slow in tight turns and on arrival, so the feet never skate
      const want_v = this.gait.speed * Math.max(0.55, Math.cos(diff)) * Math.min(1, 0.55 + d / 1.5);
      this.vs += (want_v - this.vs) * (1 - Math.exp(-3 * dt));   // speed changes smoothly (inertia)
      const v = this.vs;
      this.mixer.timeScale = THREE.MathUtils.clamp(v / this.gait.speed, 0.6, 1.2);
      this.pos.x += Math.sin(this.yaw) * v * dt;
      this.pos.y += Math.cos(this.yaw) * v * dt;
      // hard constraint: no part of the body inside anything (several passes settle corners)
      const hx = Math.sin(this.yaw), hz = Math.cos(this.yaw);
      for (let pass = 0; pass < 3; pass++) for (const off of this.samples()) for (const o of this.world.obstacles) {
        const px = this.pos.x + hx * off, pz = this.pos.y + hz * off;
        const dx = px - o.x, dz = pz - o.z, dist = Math.hypot(dx, dz), clr = o.r + s.body;
        if (dist < clr && dist > 1e-4) { this.pos.x += (dx / dist) * (clr - dist); this.pos.y += (dz / dist) * (clr - dist); }
      }
      if (d < 0.25) {
        this.state = 'idle'; this.mixer.timeScale = 1;
        this.to(s.idle[Math.floor(Math.random() * s.idle.length)], 0.5);
        const [i0, i1] = s.idleTime ?? [2.5, 6.5];
        this.timer = i0 + Math.random() * (i1 - i0);
      }
    } else if (this.state === 'act' && this.timer <= 0) {
      this.state = 'idle'; this.to(s.idle[0], 0.5); this.timer = 1.5 + Math.random() * 3;
    }
    if (this.state !== 'move') this.mixer.timeScale = 1;
    this.mixer.update(dt);
    this.group.position.set(this.pos.x, 0, this.pos.y);
    this.group.rotation.y = this.yaw + (s.forward === -1 ? Math.PI : 0);
    this.footsteps();
  }

  /** Detect each foot touching down and press a print into the sand. */
  private footsteps() {
    const marks = this.world.marks;
    if (!marks || this.state !== 'move') return;
    this.group.updateMatrixWorld(true);
    for (const f of this.feet) {
      f.bone.getWorldPosition(this.v);
      const y = this.v.y;
      f.low = Math.min(f.low + 0.0004, y);           // slowly forget the lowest point
      const down = y < f.low + 0.03 * this.s.height;
      if (down && !f.down && performance.now() - this.stamped > 40) {
        marks.step(this.v.x, this.v.z, this.yaw, 0.09 * Math.sqrt(this.s.height), this.running ? 1 : 0.5 + this.gait.speed * 0.3);
        this.stamped = performance.now();
      }
      f.down = down;
    }
  }
}

// ───────────────────────── the caravan ─────────────────────────

/**
 * A caravan of camels walking in single file along the dunes beside the route, from
 * one scene to the next, so every scene shares the same living desert. They follow
 * the ground (height and slope) and leave footprints.
 */
export class Caravan {
  readonly group = new THREE.Group();
  private camels: { g: THREE.Group; mixer: THREE.AnimationMixer; z: number; feet: Foot[] }[] = [];
  private speed: number;
  private v = new THREE.Vector3();

  constructor(src: Rigged, private o: { x: number; zStart: number; zEnd: number; height: number; nativeH: number; stance: number; groups: number[]; perGroup: number }, private marks: SandMarks) {
    const k = o.height / o.nativeH;
    this.speed = o.stance * k;
    for (const gz of o.groups) for (let i = 0; i < o.perGroup; i++) {
      const scene = cloneSkinned(src.scene);
      const feet: Foot[] = [];
      scene.traverse((n) => {
        if ((n as THREE.Mesh).isMesh) n.frustumCulled = false;
        if ((n as THREE.Bone).isBone && /^(Front|Back)Foot_[LR]_\d+$/.test(n.name)) feet.push({ bone: n, low: Infinity, down: false, prevY: 0 });
      });
      scene.scale.multiplyScalar(k);
      const inner = new THREE.Group(); inner.add(scene);
      const box = new THREE.Box3().setFromObject(inner, true);
      scene.position.y -= box.min.y;
      const g = new THREE.Group(); g.add(inner);
      g.rotation.order = 'YXZ';
      const mixer = new THREE.AnimationMixer(scene);
      const walk = src.clips.find((c) => /Walk/i.test(c.name)) ?? src.clips[0];
      groundByFeet(inner, scene, mixer, walk, feet, o.height * 0.012);
      const a = mixer.clipAction(walk).play();
      a.time = Math.random() * a.getClip().duration;
      this.group.add(g);
      this.camels.push({ g, mixer, z: gz - i * 3.4, feet });
    }
  }

  update(dt: number) {
    const span = this.o.zStart - this.o.zEnd;
    for (const c of this.camels) {
      c.mixer.update(dt);
      c.z -= this.speed * dt;
      if (c.z < this.o.zEnd) c.z += span;          // far behind, out of sight: start again
      const x = this.o.x + Math.sin(c.z * 0.05) * 1.2;
      const y = duneHeight(x, c.z);
      const ahead = duneHeight(this.o.x + Math.sin((c.z - 1) * 0.05) * 1.2, c.z - 1);
      c.g.position.set(x, y, c.z);
      c.g.rotation.y = -Math.atan2(Math.cos(c.z * 0.05) * 0.06, 1);  // model already faces −z (its walking direction)
      c.g.rotation.x = THREE.MathUtils.lerp(c.g.rotation.x, -Math.atan(ahead - y) * 0.7, 0.1); // follows the slope
      if (dt > 0) {
        c.g.updateMatrixWorld(true);
        for (const f of c.feet) {
          f.bone.getWorldPosition(this.v);
          const gy = duneHeight(this.v.x, this.v.z);
          const down = this.v.y < gy + 0.06;
          if (down && !f.down) this.marks.step(this.v.x, this.v.z, Math.PI, 0.2, 0.6); // heading −z
          f.down = down;
        }
      }
    }
  }
}

// One composition per chapter: each numeral gets its own small desert-night scene,
// and they are all part of one desert (a caravan walks past every scene; animals
// live in each). Rules:
//  • objects stay BEHIND the glyph (z < -0.3) or outside its width, so no Arabic
//    letter or dot is ever covered;
//  • every solid thing is registered as an obstacle, so animals walk around it;
//  • 1 unit ≈ 1 metre; animal ground speed = measured foot-stance speed of each gait.
import * as THREE from 'three';
import { sky } from '../ui/fireworks';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { campFire } from './fire';
import { Agent, type Obstacle, type Rigged, type SandMarks, type AgentSpec } from './agents';

export interface Assets {
  lantern: THREE.Object3D;
  branches: THREE.Object3D;
  quiver1: THREE.Object3D;   // quiver tree (desert aloe), tall
  quiver2: THREE.Object3D;   // quiver tree, smaller
  succulent: THREE.Object3D;
  boulder1: THREE.Object3D;
  boulder2: THREE.Object3D;
  dallah: THREE.Object3D;    // Arabic coffee pot + finjan cup
  tent: THREE.Object3D;      // Bedouin tent
  majlis: THREE.Object3D;    // open tent with cushions
  firePit: THREE.Object3D;
  houses: Record<'arches' | 'door' | 'small', THREE.Object3D>; // mud-brick houses, each with a doorway at the front (+z)
  camel: Rigged;             // decorated camel: Idle_01, Idle_02, WalkCycle (faces −z)
  fennec: Rigged;            // Idle, Walk, Trot, Gallop, Pounce (faces +z)
  gazelle: Rigged;           // Walk, Run, Eating, Idle… (faces +z)
  man: Rigged;               // a man in a thobe, idle
  palm?: THREE.Object3D;     // date palm (Sketchfab, 00amza, CC BY)
}

export interface Env {
  marks: SandMarks | null;
  /** A fire already burning (the loading fire): the first fire() of the set takes it over, and its size stays the caller's. */
  fire?: ReturnType<typeof campFire>;
}

export type HouseKind = 'arches' | 'door' | 'small' | 'tent' | 'majlis';
/** Where a house's doorway is, as a fraction of the house's width / height (front = +z). */
const DOORWAY: Record<HouseKind, { x: number; w: number; h: number; arch: boolean; open?: boolean }> = {
  arches: { x: -0.24, w: 0.21, h: 0.34, arch: true },
  door: { x: 0.24, w: 0.155, h: 0.26, arch: false },
  small: { x: 0, w: 0.5, h: 0.6, arch: true },
  // the tents are open at the front: no door carpet, we walk straight in under the cloth
  tent: { x: 0, w: 0.3, h: 0.55, arch: false, open: true },
  majlis: { x: 0, w: 0.4, h: 0.6, arch: false, open: true },
};

/** A doorway you can walk into: its centre on the threshold and the way it faces (outwards). */
export interface Door { pos: THREE.Vector3; dir: THREE.Vector3; height: number; /** which inside (room.ts INTERIORS) */ interior: string; /** 0 closed → 1 open: the door carpet swings aside */ open(k: number): void }

export interface Composition {
  group: THREE.Group;
  update(dt: number, t: number): void;
  /** A light source the scene brings with it (the fire), used for the dust shaders. */
  light?: THREE.PointLight;
  /** Called with the sand-reveal progress (0 buried → 1 clear). */
  onReveal?(r: number): void;
  /** The house of this station, if it has one (Play walks the camera in through it). */
  door?: Door;
}

// ───────────────────────── measured animals ─────────────────────────
// Stance speeds were measured from each clip's planted foot at the model's own size.
const FENNEC = (a: Assets, h: number, area: THREE.Box2, start: THREE.Vector2): AgentSpec => ({
  src: a.fennec, height: h, nativeH: 0.37, forward: 1, body: 0.22 * h / 0.5,
  foot: /^(hand|foot)[LR]_\d+$/, idle: ['01_Idle_Alert_Yawn'],
  walk: { clip: '02_Walk', speed: 0.207 }, run: { clip: '03_Trot', speed: 0.333 }, runChance: 0.3,
  area, start, turnRate: 1.5, // (the pounce clip carries root motion and snaps back: not used)
});
const GAZELLE = (a: Assets, h: number, area: THREE.Box2, start: THREE.Vector2, runChance = 0.25): AgentSpec => ({
  src: a.gazelle, height: h, nativeH: 0.01511, forward: 1, body: 0.4 * h,
  foot: /AnkleSHJnt/, idle: ['Idle', 'Idle01'],
  boxGround: true, walk: { clip: 'Walk', speed: 0.00634 }, run: { clip: 'Run', speed: 0.0155 }, runChance,
  acts: [{ clip: 'Eating', time: 6, weight: 1 }], area, start, turnRate: 1.8,
});
const CAMEL = (a: Assets, h: number, area: THREE.Box2, start: THREE.Vector2): AgentSpec => ({
  src: a.camel, height: h, nativeH: 1.94, forward: -1, body: 0.3 * h / 2 + 0.1, halfLength: 0.55 * h,
  foot: /^(Front|Back)Foot_[LR]_\d+$/, idle: ['Armature|Idle_01', 'Armature|Idle_02'],
  walk: { clip: 'Armature|WalkCycle', speed: 0.74 }, area, start, turnRate: 0.45, idleTime: [9, 18],
});

// ───────────────────────── helpers ─────────────────────────

/** Normalise any object to stand on y=0 with a given height (optionally stood upright). */
function fit(obj: THREE.Object3D, height: number, upright = false, inPlace = false): THREE.Group {
  const node = inPlace ? obj : obj.clone(); // rigged models are cloned with SkeletonUtils first
  node.position.set(0, 0, 0);
  if (upright) node.rotation.x = -Math.PI / 2;
  const g = new THREE.Group();
  g.add(node);
  g.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(g, true);
  node.scale.multiplyScalar(height / (box.max.y - box.min.y));
  g.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(g, true);
  const c = box.getCenter(new THREE.Vector3());
  node.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
  return g;
}

/**
 * A man sitting cross-legged on the sand, alive without an animation clip: every frame the
 * legs are posed cross-legged, he breathes, and every few seconds he does something
 * different: rests his hands on his knees, warms his hands at the fire, sips coffee, tends
 * the fire, looks around, leans in or straightens his back. Gestures ease in and out.
 */
function sitter(scene: THREE.Object3D, g: THREE.Group, h: number) {
  const bone = (re: RegExp) => { let b: THREE.Object3D | undefined; scene.traverse((o) => { if (!b && (o as THREE.Bone).isBone && re.test(o.name)) b = o; }); return b; };
  const B = {
    hips: bone(/^Hips/), spine: bone(/^Spine02/), chest: bone(/^Spine_/), neck: bone(/^neck/i), head: bone(/^Head_/),
    headEnd: bone(/^head_end/i),
  };
  const legs = (['Left', 'Right'] as const).map((side) => ({
    side: side === 'Left' ? 1 : -1,
    up: bone(new RegExp(`^${side}UpLeg`)), knee: bone(new RegExp(`^${side}Leg_`)), foot: bone(new RegExp(`^${side}Foot`)), toe: bone(new RegExp(`^${side}ToeBase`)),
  }));
  const arms = (['Left', 'Right'] as const).map((side) => ({
    side: side === 'Left' ? 1 : -1,
    arm: bone(new RegExp(`^${side}Arm_`)), fore: bone(new RegExp(`^${side}ForeArm`)), hand: bone(new RegExp(`^${side}Hand`)),
  }));
  if (!B.hips || !B.spine || !B.chest || !B.neck || !B.head || legs.some((l) => !l.up || !l.knee || !l.foot || !l.toe) || arms.some((l) => !l.arm || !l.fore || !l.hand)) return (_dt: number) => {};

  const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const q = new THREE.Quaternion(), pq = new THREE.Quaternion(), wq = new THREE.Quaternion(), gq = new THREE.Quaternion();
  const F = new THREE.Vector3(0, 0, 1), U = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
  const dir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
  const toWorld = (d: THREE.Vector3) => d.clone().normalize().applyQuaternion(g.getWorldQuaternion(gq));
  /** Rotate `bn` so that the direction to `child` points along `d` (in g's frame). */
  const aim = (bn: THREE.Object3D, child: THREE.Object3D, d: THREE.Vector3) => {
    bn.getWorldPosition(a); child.getWorldPosition(b);
    q.setFromUnitVectors(b.sub(a).normalize(), toWorld(d));
    bn.getWorldQuaternion(wq); bn.parent!.getWorldQuaternion(pq);
    bn.quaternion.copy(pq.invert().multiply(q).multiply(wq));
    bn.updateMatrixWorld(true);
  };
  /** Turn `bn` by `angle` about an axis given in g's frame. */
  const turn = (bn: THREE.Object3D, axis: THREE.Vector3, angle: number) => {
    if (Math.abs(angle) < 1e-5) return;
    bn.getWorldQuaternion(wq);
    q.setFromAxisAngle(toWorld(axis), angle);
    bn.parent!.getWorldQuaternion(pq);
    bn.quaternion.copy(pq.invert().multiply(q).multiply(wq));
    bn.updateMatrixWorld(true);
  };

  // Rest pose: the first frame of the clip, with the hips turned to face g's +z and the back upright.
  g.updateMatrixWorld(true);
  const hipL = legs[0].up!.getWorldPosition(new THREE.Vector3()), hipR = legs[1].up!.getWorldPosition(new THREE.Vector3());
  const across = hipL.sub(hipR); across.y = 0;
  turn(B.hips, U, Math.atan2(across.z, across.x));    // left hip toward +x
  B.chest.getWorldPosition(a); B.hips.getWorldPosition(b);
  q.setFromUnitVectors(a.clone().sub(b).normalize(), U);
  B.hips.getWorldQuaternion(wq); B.hips.parent!.getWorldQuaternion(pq);
  B.hips.quaternion.copy(pq.invert().multiply(q).multiply(wq));
  g.updateMatrixWorld(true);
  aim(B.neck, B.head, U);
  const rest = new Map<THREE.Object3D, THREE.Quaternion>();
  scene.traverse((o) => { if ((o as THREE.Bone).isBone) rest.set(o, o.quaternion.clone()); });
  const drop = B.hips.getWorldPosition(v).y - h * 0.085; // pelvis rests on the sand
  scene.position.y -= drop;

  // Gestures: target arm directions (upper arm, forearm) per side, in g's frame; head yaw/pitch; lean.
  type Pose = { arms: [THREE.Vector3, THREE.Vector3][]; yaw: number; pitch: number; lean: number };
  const restArms = (s: number): [THREE.Vector3, THREE.Vector3] => [dir(0.28 * s, -0.88, 0.38), dir(0.1 * s, -0.42, 0.9)]; // hands on knees
  const P: Record<string, () => Pose> = {
    rest: () => ({ arms: [restArms(1), restArms(-1)], yaw: 0, pitch: 0.12, lean: 0.06 }),
    open: () => ({ arms: [[dir(0.3, -0.86, 0.4), dir(0.05, -0.25, 1)], [dir(-0.3, -0.86, 0.4), dir(-0.05, -0.25, 1)]], yaw: 0, pitch: 0.14, lean: 0.08 }), // palms open over his knees
    sip: () => ({ arms: [restArms(1), [dir(-0.35, -0.55, 0.75), dir(0.42, 0.9, 0.05)]], yaw: 0.04, pitch: -0.08, lean: 0.02 }),
    glanceL: () => ({ arms: [restArms(1), restArms(-1)], yaw: 0.35, pitch: 0.08, lean: 0.04 }),
    glanceR: () => ({ arms: [restArms(1), restArms(-1)], yaw: -0.3, pitch: 0.1, lean: 0.04 }),
  };
  // mostly still: long rests, now and then a slow sip, open palms, a glance
  const order = ['rest', 'open', 'rest', 'glanceL', 'rest', 'sip', 'rest', 'glanceR', 'rest'];
  let from = P.rest(), to = P.rest(), k = 1, hold = 4 + Math.random() * 4, t = Math.random() * 10, n = Math.floor(Math.random() * order.length);
  const ease = (x: number) => x * x * (3 - 2 * x);
  const mixV = (p: THREE.Vector3, r: THREE.Vector3, w: number) => p.clone().lerp(r, w).normalize();

  // the gaze wanders on its own: a quick turn of the head to something, a pause, then another
  const gaze = { yaw: 0, pitch: 0, ty: 0, tp: 0, next: 1 };
  return (dt: number) => {
    t += dt;
    if ((gaze.next -= dt) <= 0) {
      const r = Math.random();
      gaze.ty = r < 0.35 ? 0 : (Math.random() - 0.5) * 1.1;          // often back to the fire
      gaze.tp = r < 0.35 ? 0.05 : (Math.random() - 0.4) * 0.35;
      gaze.next = 1.5 + Math.random() * 3.5;
    }
    const gk = 1 - Math.exp(-dt * 3.2);
    gaze.yaw += (gaze.ty - gaze.yaw) * gk; gaze.pitch += (gaze.tp - gaze.pitch) * gk;
    if (k < 1) k = Math.min(1, k + dt / 2.4);
    else if ((hold -= dt) <= 0) {
      from = { arms: to.arms, yaw: to.yaw, pitch: to.pitch, lean: to.lean };
      to = P[order[n++ % order.length]]();
      k = 0; hold = 5 + Math.random() * 5;
    }
    const w = ease(k);
    rest.forEach((r, bn) => bn.quaternion.copy(r));
    g.updateMatrixWorld(true);
    // breathing and a slow, small sway; leaning in toward the fire
    const lean = THREE.MathUtils.lerp(from.lean, to.lean, w);
    turn(B.spine!, X, lean * 0.6 + Math.sin(t * 1.2) * 0.008);
    turn(B.chest!, X, lean * 0.4 + Math.sin(t * 1.2 + 0.6) * 0.01);
    turn(B.spine!, F, Math.sin(t * 0.21) * 0.008);
    // legs, crossed
    for (const l of legs) {
      aim(l.up!, l.knee!, F.clone().multiplyScalar(0.72).addScaledVector(X, 0.62 * l.side).addScaledVector(U, -0.12));
      aim(l.knee!, l.foot!, X.clone().multiplyScalar(-0.86 * l.side).addScaledVector(F, -0.12 + (l.side > 0 ? 0.1 : -0.02)).addScaledVector(U, -0.08));
      aim(l.foot!, l.toe!, F.clone().multiplyScalar(0.4).addScaledVector(X, -0.5 * l.side).addScaledVector(U, -0.35));
    }
    // arms: blend slowly between gestures
    arms.forEach((arm, i) => {
      const [u0, f0] = from.arms[i], [u1, f1] = to.arms[i];
      const up = mixV(u0, u1, w), fore = mixV(f0, f1, w);
      aim(arm.arm!, arm.fore!, up);
      aim(arm.fore!, arm.hand!, fore.normalize());
    });
    // head: looks where the gesture says, with small saccade-like drifts
    const yaw = THREE.MathUtils.lerp(from.yaw, to.yaw, w) + gaze.yaw + Math.sin(t * 0.31) * 0.03;
    const pitch = THREE.MathUtils.lerp(from.pitch, to.pitch, w) + gaze.pitch + Math.sin(t * 0.23 + 1) * 0.015;
    turn(B.neck!, U, yaw * 0.4); turn(B.head!, U, yaw * 0.6);
    turn(B.neck!, X, pitch * 0.4); turn(B.head!, X, pitch * 0.6);
  };
}

/** A scene under construction: places things and records their footprint as obstacles. */
class Set {
  readonly parts: (Composition | THREE.Object3D)[] = [];
  readonly obstacles: Obstacle[] = [];
  readonly agents: Agent[] = [];
  constructor(readonly a: Assets, readonly env: Env, glyphR = 0) {
    if (glyphR) this.obstacles.push({ x: 0, z: 0, r: glyphR }); // the numeral stands at the origin
  }
  /** Place an object; it blocks a circle that covers its ground footprint (or several circles). */
  put(o: THREE.Object3D, x: number, z: number, ry = 0, solid = true) {
    o.position.set(x, 0, z); o.rotation.y = ry;
    this.parts.push(o);
    if (solid) this.block(o);
    return o;
  }
  /** Register an object's footprint: long things become a row of circles. */
  block(o: THREE.Object3D) {
    o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o, true);
    const sx = b.max.x - b.min.x, sz = b.max.z - b.min.z;
    const n = Math.max(1, Math.round(Math.max(sx, sz) / Math.max(0.3, Math.min(sx, sz))));
    const r = Math.min(sx, sz) / 2;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const x = sx >= sz ? THREE.MathUtils.lerp(b.min.x + r, b.max.x - r, t) : (b.min.x + b.max.x) / 2;
      const z = sx >= sz ? (b.min.z + b.max.z) / 2 : THREE.MathUtils.lerp(b.min.z + r, b.max.z - r, t);
      this.obstacles.push({ x, z, r: r * 0.95 });
    }
  }
  add(c: Composition) { this.parts.push(c); return c; }
  sway(o: THREE.Object3D, x: number, z: number, ry: number, k = 1) {
    this.put(o, x, z, ry);
    const g = new THREE.Group();
    g.position.copy(o.position); o.position.set(0, 0, 0); g.add(o);
    this.parts[this.parts.indexOf(o)] = g;
    const ph = Math.random() * 10;
    this.parts.push({
      group: new THREE.Group(),
      update: (_dt, t) => {
        const gust = 0.6 + 0.4 * Math.sin(t * 0.31 + ph * 0.2);
        g.rotation.z = -(0.012 + Math.sin(t * 1.1 + ph) * 0.01) * gust * k;
        g.rotation.x = Math.sin(t * 0.8 + ph * 1.3) * 0.005 * k;
      },
    });
  }
  animal(spec: AgentSpec) {
    const agent = new Agent(spec, { obstacles: this.obstacles, agents: this.agents, marks: this.env.marks });
    this.parts.push({ group: agent.group, update: (dt) => agent.update(dt) });
  }
  /** A person standing (idle animation), facing a point. */
  person(src: Rigged, x: number, z: number, faceX: number, faceZ: number, h = 1.78) {
    const scene = cloneSkinned(src.scene);
    // he stays mostly in shadow: darker, matte, only the fire's rim light picks him out
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.frustumCulled = false;
      m.material = (Array.isArray(m.material) ? m.material : [m.material]).map((mt) => {
        const c = (mt as THREE.MeshStandardMaterial).clone();
        c.color?.multiplyScalar(0.4);
        c.envMapIntensity = 0;
        c.roughness = Math.max(c.roughness ?? 1, 0.85);
        return c;
      }) as unknown as THREE.Material;
      if ((m.material as unknown as THREE.Material[]).length === 1) m.material = (m.material as unknown as THREE.Material[])[0];
    });
    // pose first: this rig's rest skeleton is tiny, its real size only appears once animated
    const mixer = new THREE.AnimationMixer(scene);
    const act = mixer.clipAction(src.clips[0]).play();
    act.time = Math.random() * act.getClip().duration;
    mixer.update(0);
    const g = fit(scene, h, false, true);
    // he sits cross-legged on the sand: the idle clip moves his upper body, the legs are posed here
    const sit = sitter(scene, g, h);
    sit(0);
    g.position.set(x, 0, z);
    g.rotation.y = Math.atan2(faceX - x, faceZ - z);
    this.parts.push({ group: g, update: (dt) => sit(dt) }); // the clip is only used for his first pose
    this.obstacles.push({ x, z, r: 0.55 });
  }
  fire(x: number, z: number, scale = 1) {
    const pit = fit(this.a.firePit, 0.22 * scale);
    this.put(pit, x, z);
    this.obstacles[this.obstacles.length - 1].r += 0.25; // keep a distance from the flames
    const own = this.env.fire;
    this.env.fire = undefined;
    const f = own ?? campFire(scale);
    f.group.position.set(x, 0.06, z);
    this.parts.push({
      group: f.group, light: f.light,
      update: (_dt, t) => f.update(t),
      onReveal: own ? undefined : (v) => f.group.scale.setScalar(Math.max(0.001, THREE.MathUtils.smoothstep(v, 0.35, 1))),
    });
  }
  /** A mud-brick house facing the camera, its doorway lit from inside. Play walks in through it. */
  house(kind: HouseKind, h: number, x: number, z: number, ry: number, interior: string) {
    const src = kind === 'tent' ? this.a.tent : kind === 'majlis' ? this.a.majlis : this.a.houses[kind];
    const o = fit(src, h);
    const size = new THREE.Box3().setFromObject(o, true).getSize(new THREE.Vector3()); // measured at the origin
    this.put(o, x, z, ry);
    const d = DOORWAY[kind];
    const dw = size.x * d.w, dh = size.y * d.h;
    const local = new THREE.Vector3(size.x * d.x, 0, size.z / 2);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(dw, dh), doorGlow(d.arch));
    glow.position.set(local.x, dh / 2, local.z - 0.06);
    const spill = new THREE.Mesh(new THREE.PlaneGeometry(dw * 3.4, dw * 4.4), new THREE.MeshBasicMaterial({ map: spillTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    spill.rotation.x = -Math.PI / 2;
    spill.position.set(local.x, 0.03, local.z + dw * 0.4); // centred on the threshold: the inner half is hidden by the walls
    // the door: a soft woven carpet hung in the doorway, in two halves. It stirs in the
    // night breeze; on Play the halves are drawn aside like curtains, gathering into folds.
    const tex = carpetTexture(d.arch);
    const halfW = dw / 2, ch = dh * 0.97;
    const leaves: { geo: THREE.PlaneGeometry; rest: Float32Array; side: number }[] = [];
    for (const side of d.open ? [] : [-1, 1]) {
      const t = tex.clone(); t.needsUpdate = true;
      t.repeat.x = 0.5; t.offset.x = side < 0 ? 0 : 0.5;
      const m = new THREE.MeshStandardMaterial({
        map: t, alphaTest: 0.5, roughness: 1, side: THREE.DoubleSide,
        emissive: new THREE.Color('#ff9a4a'), emissiveMap: t, emissiveIntensity: 0.22, // lamplight through the wool
      });
      const geo = new THREE.PlaneGeometry(halfW, ch, 18, 24);
      geo.translate(side * halfW / 2, ch / 2, 0); // left half: x ∈ [-halfW, 0]; right: [0, halfW]
      const leaf = new THREE.Mesh(geo, m);
      leaf.position.set(local.x, 0, local.z + 0.02);
      o.add(leaf);
      leaves.push({ geo, rest: (geo.attributes.position.array as Float32Array).slice(), side });
    }
    let want = 0, k = 0, vel = 0;
    const open = (x: number) => { want = x; };
    const drape = (t: number, dt: number) => {
      // a soft spring: the cloth lags behind and settles, never snaps
      if (dt <= 0) { k = want; vel = 0; } // reduced motion: no swinging
      else { const acc = (want - k) * 40 - vel * 11; vel += acc * dt; k += vel * dt; }
      const g = THREE.MathUtils.clamp(k, 0, 1.08);
      for (const L of leaves) {
        const pos = L.geo.attributes.position as THREE.BufferAttribute;
        const r = L.rest;
        for (let i = 0; i < pos.count; i++) {
          const x0 = r[i * 3], y0 = r[i * 3 + 1];
          const u = 1 - Math.abs(x0) / halfW;  // 0 at the jamb (where it hangs) → 1 at the middle
          const v = y0 / ch;                     // 0 hem → 1 top
          // drawn aside, most at the tie-back (about a third of the way up), less at the top
          const tie = 1 - Math.min(1, Math.abs(v - 0.38) * 1.25);
          const gather = g * (0.55 + 0.33 * tie);
          const jamb = L.side * halfW;
          const x = jamb + (x0 - jamb) * (1 - gather);
          // folds appear as the cloth bunches up; the hem swings in as we pass through
          const folds = Math.sin(u * Math.PI * 6 + L.side) * 0.022 * gather * (0.6 + 0.4 * (1 - v));
          const breeze = (Math.sin(t * 1.3 + u * 2.2 + L.side) * 0.6 + Math.sin(t * 2.7 + v * 4) * 0.4) * 0.012 * (1 - v) * (1 - 0.6 * g);
          const push = -Math.sin(Math.min(1, g) * Math.PI) * 0.12 * (1 - v) * u;
          const lift = g * 0.12 * (1 - v) * u * u;  // the inner corner of the hem lifts towards the tie-back
          pos.setXYZ(i, x, y0 + lift, folds + breeze + push);
        }
        pos.needsUpdate = true;
        L.geo.computeVertexNormals();
      }
    };
    drape(0, 0);
    this.parts.push({ group: new THREE.Group(), update: (dt, t) => drape(t, Math.min(dt, 1 / 30)) });
    o.add(spill);
    if (!d.open) o.add(glow);
    o.updateMatrix();
    this.door = {
      pos: local.clone().setY(dh * 0.5).applyMatrix4(o.matrix),
      dir: new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry)),
      height: dh,
      interior,
      open,
    };
    const mats = [glow.material, spill.material as THREE.MeshBasicMaterial];
    this.parts.push({ group: new THREE.Group(), update: () => {}, onReveal: (v) => mats.forEach((m) => (m.opacity = THREE.MathUtils.smoothstep(v, 0.5, 1))) });
    return o;
  }
  door?: Door;
  done(): Composition {
    const group = new THREE.Group();
    const updates: Composition['update'][] = [];
    const reveals: NonNullable<Composition['onReveal']>[] = [];
    let light: THREE.PointLight | undefined;
    for (const p of this.parts) {
      const c = p as Composition;
      if (c.update) { group.add(c.group); updates.push(c.update); if (c.onReveal) reveals.push(c.onReveal); light ??= c.light; }
      else group.add(p as THREE.Object3D);
    }
    return { group, light, door: this.door, update: (dt, t) => updates.forEach((u) => u(dt, t)), onReveal: (r) => reveals.forEach((f) => f(r)) };
  }
}

const tree = (a: Assets, big: boolean, h: number) => fit(big ? a.quiver1 : a.quiver2, h);
const branch = (a: Assets, k: 'a' | 'b' | 'c', h: number) => fit(a.branches.getObjectByName(`dry_branches_medium_01_${k}`)!, h, true);
const succ = (a: Assets, h: number) => fit(a.succulent, h);
const rock = (a: Assets, k: 1 | 2, h: number) => fit(k === 1 ? a.boulder1 : a.boulder2, h);
/** Warm lamplight seen through an open doorway: dark at the top, the lit floor and a glow
 *  low down, darker at the jambs (the depth of the wall). Arch- or door-shaped. */
function doorGlow(arch: boolean) {
  const W = 128, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  x.beginPath();
  if (arch) { x.moveTo(0, H); x.lineTo(0, W / 2); x.arc(W / 2, W / 2, W / 2, Math.PI, 0); x.lineTo(W, H); }
  else x.rect(0, 0, W, H);
  x.clip();
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1c0e06'); g.addColorStop(0.35, '#6a3412'); g.addColorStop(0.75, '#d77a2e'); g.addColorStop(1, '#ffc27a');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const r = x.createRadialGradient(W * 0.55, H * 0.62, 4, W * 0.55, H * 0.62, H * 0.45);
  r.addColorStop(0, 'rgba(255,214,150,0.55)'); r.addColorStop(1, 'rgba(255,214,150,0)');
  x.fillStyle = r; x.fillRect(0, 0, W, H);
  const j = x.createLinearGradient(0, 0, W, 0);
  j.addColorStop(0, 'rgba(10,5,2,0.85)'); j.addColorStop(0.18, 'rgba(10,5,2,0)'); j.addColorStop(0.82, 'rgba(10,5,2,0)'); j.addColorStop(1, 'rgba(10,5,2,0.85)');
  x.fillStyle = j; x.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, fog: false, toneMapped: false, depthWrite: false, color: new THREE.Color(0.8, 0.72, 0.64) });
}
/** The door carpet: a Sadu weave (red, black, cream bands) cut to the doorway's shape. */
function carpetTexture(arch: boolean) {
  const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d')!;
  x.beginPath();
  if (arch) { x.moveTo(0, H); x.lineTo(0, W / 2); x.arc(W / 2, W / 2, W / 2, Math.PI, 0); x.lineTo(W, H); }
  else x.rect(0, 0, W, H);
  x.clip();
  x.fillStyle = '#7d1c17'; x.fillRect(0, 0, W, H);
  const teeth = (y: number, bh: number, fg: string, bg: string) => {
    x.fillStyle = bg; x.fillRect(0, y, W, bh); x.fillStyle = fg;
    const n = 8, sw = W / n;
    for (let i = 0; i < n; i++) { x.beginPath(); x.moveTo(i * sw, y + bh); x.lineTo(i * sw + sw / 2, y); x.lineTo(i * sw + sw, y + bh); x.fill(); }
  };
  const diamonds = (y: number, bh: number, fg: string, bg: string) => {
    x.fillStyle = bg; x.fillRect(0, y, W, bh); x.fillStyle = fg;
    const n = 5, sw = W / n;
    for (let i = 0; i < n; i++) { x.beginPath(); x.moveTo(i * sw + sw / 2, y + 3); x.lineTo(i * sw + sw - 3, y + bh / 2); x.lineTo(i * sw + sw / 2, y + bh - 3); x.lineTo(i * sw + 3, y + bh / 2); x.fill(); }
  };
  for (let y = 40; y < H - 40; y += 118) { teeth(y, 26, '#1b1513', '#e9dfcc'); diamonds(y + 34, 52, '#e9dfcc', '#1b1513'); x.fillStyle = '#c9a254'; x.fillRect(0, y + 92, W, 5); }
  x.fillStyle = '#e9dfcc'; for (let i = 6; i < W; i += 14) x.fillRect(i, H - 14, 3, 14); // fringe
  for (let i = 0; i < 5000; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; x.fillRect(Math.random() * W, Math.random() * H, 2, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** The light spilling out of the door onto the sand: a soft fan, brightest at the threshold. */
function spillTexture() {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,160,80,0.32)'); g.addColorStop(0.45, 'rgba(255,140,60,0.1)'); g.addColorStop(1, 'rgba(255,140,60,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const box2 = (x0: number, z0: number, x1: number, z1: number) => new THREE.Box2(new THREE.Vector2(x0, z0), new THREE.Vector2(x1, z1));
const v2 = (x: number, z: number) => new THREE.Vector2(x, z);

// ───────────────────────── the six sets ─────────────────────────

export const compositions: Record<string, (a: Assets, glyphW: number, env: Env) => Composition> = {
  // Intro: a Bedouin camp at night. A man stands by the fire with the dallah beside it;
  // the tent behind; a camel moves about in the dark; a fennec roams the camp.
  intro: (a, _w, env) => {
    const s = new Set(a, env);
    s.fire(0.35, -1.0);
    s.put(fit(a.dallah, 0.42), 1.05, -0.55, 0.6);
    s.person(a.man, -0.95, -0.3, 0.35, -1.0); // turned to the fire, half away from us: a silhouette in its glow
    s.put(fit(a.tent, 2.4), 1.6, -6.6, -0.35);
    s.put(rock(a, 1, 0.5), -1.5, -2.6, 1.0);
    s.animal(CAMEL(a, 2.0, box2(-4.3, -9.0, -2.3, -3.0), v2(-3.4, -4.3)));
    s.animal(FENNEC(a, 0.55, box2(-2.4, -3.8, 3.0, -0.6), v2(1.8, -2.2)));
    return s.done();
  },

  // ١: a fennec lives by the numeral: it trots, stops, listens, pounces.
  collection: (a, w, env) => {
    const s = new Set(a, env, w * 0.5 + 0.15);
    s.house('arches', 4.4, 3.4, -7.8, -0.12, 'house-red');
    s.put(rock(a, 2, 1.3), -1.6, -2.0, 0.5);
    s.animal(FENNEC(a, 0.6, box2(-0.4, -3.0, 2.8, -0.5), v2(1.2, -0.8)));
    return s.done();
  },

  // ٢: a house in the dunes, its door lit; two gazelles graze, wander and sometimes run.
  round1: (a, w, env) => {
    const s = new Set(a, env, w * 0.5 + 0.15);
    s.house('door', 4.4, 1.2, -7.4, 0, 'house-blue');
    s.sway(tree(a, false, 2.8), -2.6, -4.2, 2.0, 0.6);
    s.animal(GAZELLE(a, 1.0, box2(-3.4, -4.6, 3.2, -1.0), v2(-1.6, -1.8)));
    s.animal(GAZELLE(a, 0.75, box2(-3.4, -4.6, 3.2, -1.0), v2(0.9, -3.4)));
    return s.done();
  },

  // ٣: the dallah and finjan and a lantern by the numeral; a house with two arches behind.
  round2: (a, w, env) => {
    const s = new Set(a, env, w * 0.5 + 0.15);
    s.put(fit(a.dallah, 0.62), -0.75, -0.5, 0.5);
    s.put(fit(a.lantern, 0.5), -1.45, -0.85, 0.3);
    s.house('tent', 3.3, 3.0, -7.0, 0, 'tent');
    s.animal(FENNEC(a, 0.5, box2(0.4, -3.6, 3.0, -1.6), v2(2.2, -2.4)));
    return s.done();
  },

  // ٤ (speed round): gazelles that run more than they walk.
  round3: (a, w, env) => {
    const s = new Set(a, env, w * 0.5 + 0.15);
    s.house('small', 2.7, 2.5, -6.4, 0, 'court');
    s.put(rock(a, 2, 1.0), -2.0, -3.0, 0.8);
    s.animal(GAZELLE(a, 0.95, box2(-4.5, -5.0, 4.5, -1.2), v2(-3.0, -2.0), 0.75));
    s.animal(GAZELLE(a, 0.9, box2(-4.5, -5.0, 4.5, -1.2), v2(2.5, -4.0), 0.75));
    return s.done();
  },

  // ٥ (the end): an oasis in the open desert, a fire and the host, and far behind the dunes the
  // skyline of Dubai, dark against the night (no lights in it), under a sky of fireworks.
  awards: (a, w, env) => {
    const s = new Set(a, env, w * 0.5 + 0.15);
    s.put(oasis(a.palm), -1.4, -3.4, 0);
    s.put(skyline(), 0, -27, 0, false);
    s.fire(2.5, -1.9, 0.8);
    s.person(a.man, 1.35, -1.15, 2.5, -1.9); // right of the numeral, clear of the text on the left
    return s.done();
  },
};

/** A date palm: a slender trunk that leans and curves a little, ringed where old fronds were cut,
 *  and a crown of long arching fronds. */
function palm(h: number, lean: number, turn: number, seed: number) {
  const r = rng(seed);
  const g = new THREE.Group();
  const bark = new THREE.MeshStandardMaterial({ color: '#4a3826', roughness: 1 });
  const ring = new THREE.MeshStandardMaterial({ color: '#3a2b1c', roughness: 1 });
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean * 0.2, h * 0.55, 0), new THREE.Vector3(lean, h, 0));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, h * 0.028, 8), bark));
  for (let k = 1; k < 12; k++) { // the rings of the trunk
    const t = k / 12, pnt = curve.getPoint(t);
    const m = new THREE.Mesh(new THREE.TorusGeometry(h * 0.03, h * 0.007, 4, 10), ring);
    m.position.copy(pnt); m.rotation.x = Math.PI / 2; g.add(m);
  }
  // the fronds: a narrow leaf shape, bent down along its length
  const leaf = new THREE.Shape();
  const L = h * 0.42;
  leaf.moveTo(0, 0); leaf.quadraticCurveTo(L * 0.5, L * 0.09, L, 0); leaf.quadraticCurveTo(L * 0.5, -L * 0.09, 0, 0);
  const lg = new THREE.ShapeGeometry(leaf, 10);
  const pos = lg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, -((x / L) ** 2) * L * 0.55); } // the arch
  lg.computeVertexNormals();
  const green = [new THREE.MeshStandardMaterial({ color: '#2f4422', roughness: 0.9, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ color: '#3b5229', roughness: 0.9, side: THREE.DoubleSide })];
  const top = curve.getPoint(1);
  const n = 11;
  for (let k = 0; k < n; k++) {
    const f = new THREE.Mesh(lg, green[k % 2]);
    f.position.copy(top);
    f.rotation.set(-Math.PI / 2 + 0.25 + r() * 0.35, 0, 0, 'YXZ');
    f.rotation.y = (k / n) * Math.PI * 2 + r() * 0.3;
    f.rotateX(-0.15 - r() * 0.3); // some up, some drooping
    g.add(f);
  }
  // a few clusters of dates under the crown
  const dates = new THREE.MeshStandardMaterial({ color: '#7a3b12', roughness: 0.6 });
  for (let k = 0; k < 3; k++) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(h * 0.035, 8, 6), dates);
    const a = k * 2.1 + r();
    c.position.set(top.x + Math.cos(a) * h * 0.05, top.y - h * 0.06, top.z + Math.sin(a) * h * 0.05); c.scale.y = 1.5;
    g.add(c);
  }
  g.rotation.y = turn;
  return g;
}

/** An oasis: a still pond with a sandy rim, date palms around it, a few low grasses. */
function oasis(model?: THREE.Object3D) {
  const g = new THREE.Group();
  const R = 1.7;
  // the pond: a dark, glassy surface that catches the moon, a little below the sand
  const shape = new THREE.Shape();
  const r = rng(7);
  for (let k = 0; k <= 40; k++) {
    const a = (k / 40) * Math.PI * 2, rr = R * (1 + 0.12 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5));
    const x = Math.cos(a) * rr * 1.35, z = Math.sin(a) * rr * 0.8;
    if (k === 0) shape.moveTo(x, z); else shape.lineTo(x, z);
  }
  const water = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), new THREE.MeshStandardMaterial({ color: '#0a1624', metalness: 0.7, roughness: 0.06 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.012;
  const rim = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), new THREE.MeshStandardMaterial({ color: '#5e4a33', roughness: 1 }));
  rim.rotation.x = -Math.PI / 2; rim.scale.set(1.12, 1.16, 1); rim.position.y = 0.006; // the wet sand around it
  g.add(rim, water);
  // palms: tall ones behind the water, a smaller one in front to the side
  ([[-2.2, -0.9, 3.4, 0.5, 0.3], [-0.6, -1.5, 4.1, -0.4, 1.4], [1.3, -1.2, 3.0, 0.6, 2.6], [2.6, 0.3, 2.4, 0.5, 4.0], [-2.9, 0.6, 2.2, -0.5, 5.1]] as const)
    .forEach(([x, z, h, lean, turn], k) => {
      const p = model ? fit(model, h) : palm(h, lean, turn, 11 + k);
      if (model) p.rotation.y = turn;
      p.position.set(x, 0, z); g.add(p);
    });
  // low grasses at the water's edge
  const grass = new THREE.MeshStandardMaterial({ color: '#46552c', roughness: 1, side: THREE.DoubleSide });
  for (let k = 0; k < 26; k++) {
    const a = r() * Math.PI * 2, d = R * (1.05 + r() * 0.25);
    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3 + r() * 0.25, 3), grass);
    blade.position.set(Math.cos(a) * d * 1.35, 0.15, Math.sin(a) * d * 0.8); blade.rotation.z = (r() - 0.5) * 0.5;
    g.add(blade);
  }
  return g;
}

/** The Dubai skyline, far behind the dunes: dark shapes against a faint glow low in the sky.
 *  No lit windows, nothing shines: only the outline (Burj Khalifa, the Burj Al Arab's sail, the
 *  Emirates Towers, and the towers around them). */
function skyline() {
  const g = new THREE.Group();
  const near = new THREE.MeshBasicMaterial({ color: '#05060a', fog: false });
  const far = new THREE.MeshBasicMaterial({ color: '#0b0d14', fog: false });
  const add = (pts: number[][], x: number, m: THREE.Material, z = 0) => {
    const sh = new THREE.Shape(pts.map(([px, py]) => new THREE.Vector2(px, py)));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(sh), m);
    mesh.position.set(x, -0.4, z); g.add(mesh);
  };
  const box = (x: number, w: number, h: number, m: THREE.Material, z = 0, spire = 0) =>
    add([[0, 0], [w, 0], [w, h], ...(spire ? [[w * 0.55, h], [w * 0.5, h + spire], [w * 0.45, h]] : []), [0, h]], x, m, z);
  // Burj Khalifa: a slender needle over the towers around it, stepping in as it rises; the
  // setbacks sit at different heights on each side (as on the real tower), then a short spire
  const left = [[0.85, 0], [0.85, 0.9], [0.7, 0.9], [0.7, 1.8], [0.55, 1.8], [0.55, 2.6], [0.4, 2.6], [0.4, 3.3], [0.26, 3.3], [0.26, 3.9], [0.13, 3.9], [0.13, 4.4], [0.06, 4.4]];
  const right = [[0.85, 0], [0.85, 1.3], [0.68, 1.3], [0.68, 2.2], [0.52, 2.2], [0.52, 3.0], [0.36, 3.0], [0.36, 3.6], [0.22, 3.6], [0.22, 4.15], [0.11, 4.15], [0.11, 4.5], [0.06, 4.5]];
  // slender: drawn on a wide grid above, narrowed here (the tower is far taller than it is wide)
  const SX = 0.4, SY = 1.15;
  const bk: number[][] = [...left.map(([hx, y]) => [-hx * SX, y * SY]), [0, 5.6 * SY], ...[...right].reverse().map(([hx, y]) => [hx * SX, y * SY])];
  add(bk, 0, near);
  // the Burj Al Arab: a sail on the sea, its mast above
  add([[0, 0], [0, 3.6], [0.06, 3.6], [0.06, 4.2], [0.1, 3.6], [1.5, 1.6], [1.3, 0]], 12, near);
  // the Emirates Towers: two slanted wedges
  add([[0, 0], [0.7, 0], [0.7, 3.8], [0, 4.4]], -6, near); add([[0, 0], [0.6, 0], [0.6, 3.0], [0, 3.5]], -5.1, near);
  // the city around them: a near row and a far, paler row
  const r = rng(29);
  for (let x = -20; x < 20; x += 0.7 + r() * 0.9) {
    if (Math.abs(x) < 1.4 || (x > 11 && x < 14) || (x > -6.4 && x < -4.3)) continue;
    const h = 0.5 + r() ** 2 * 2.4 * (1 - Math.abs(x) / 26);
    box(x, 0.45 + r() * 0.6, h, near, 0.02, r() < 0.15 ? 0.6 : 0);
  }
  for (let x = -24; x < 24; x += 0.6 + r() * 0.8) box(x, 0.5 + r() * 0.7, 0.8 + r() * 2.2 * (1 - Math.abs(x) / 30), far, -0.5);
  // the faint glow of the city in the haze behind it (so the outline can be seen at all)
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const x = c.getContext('2d')!; const gr = x.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(60,64,86,0)'); gr.addColorStop(0.7, 'rgba(60,64,86,0.35)'); gr.addColorStop(1, 'rgba(70,66,80,0.55)');
  x.fillStyle = gr; x.fillRect(0, 0, 4, 128);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(60, 9), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }));
  glow.position.set(0, 4.1, -1.5); g.add(glow);
  // the fireworks: a panel of sky behind everything else, showing the canvas they are drawn on
  const fwTex = new THREE.CanvasTexture(sky.canvas); fwTex.colorSpace = THREE.SRGBColorSpace;
  const fw = new THREE.Mesh(new THREE.PlaneGeometry(50, 22), new THREE.MeshBasicMaterial({
    map: fwTex, color: '#b8b8b8', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
  fw.position.set(0, 9, -3); fw.renderOrder = -1; g.add(fw);
  sky.onFrame = () => { fwTex.needsUpdate = true; };
  g.scale.setScalar(1.15);
  return g;
}

/** Small deterministic random, so every passage looks the same on each visit. */
function rng(seed: number) {
  let s = seed * 9301 + 49297;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
}

/**
 * The desert between two stations (centred at z = 0; the camera rests at z = -3 at
 * the next station, so everything here sits in z ∈ [-2, 8], behind it). Quiver trees,
 * rocks and succulents stand to both sides, halfway between the scenes; the camera flies over them.
 */
export function passage(a: Assets, seed: number): Composition {
  const r = rng(seed);
  const s = new Set(a, { marks: null });
  for (let i = 0; i < 5; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (2.1 + r() * 2.0);
    const z = 3.4 - i * 1.1 - r() * 0.4; // (well clear of the houses and tents at the back of each scene)
    const pick = r();
    if (pick < 0.3) s.sway(tree(a, r() < 0.4, 2.4 + r() * 1.6), x * 1.25, z, r() * 6, 0.6);
    else if (pick < 0.55) s.put(rock(a, r() < 0.5 ? 1 : 2, 0.4 + r() * 0.6), x * 1.2, z, r() * 6);
    else if (pick < 0.8) s.put(succ(a, 0.2 + r() * 0.12), x, z, r() * 6, false);
    else s.sway(branch(a, (['a', 'b', 'c'] as const)[Math.floor(r() * 3)], 1.6 + r() * 1.2), x * 1.2, z, r() * 6, 1.4);
  }
  return s.done();
}

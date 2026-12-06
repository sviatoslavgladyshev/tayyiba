// The night desert. Every chapter is a "station" on the sand between dunes: one white
// glyph standing on the sand with its own small scene behind it (compositions.ts).
// Scrolling to the next chapter flies the camera forward THROUGH quiver trees, rocks
// and animals to the next station. Haze hides what is ahead until you arrive.
// Real assets: Poly Haven (CC0) scans + sand + night-sky HDRI, Khronos Fox, three.js birds.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { buryInSand, sandBurst, type Reveal } from './reveal';
import { SandMarks, Caravan } from './agents';
import { duneHeight } from './terrain';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import gsap from 'gsap';
import { reducedMotion } from '../state';
import { compositions, passage, type Assets, type Composition } from './compositions';
import { sky, saltation, dust, addWindRipples, lightUniform, HORIZON, MAX_LIGHTS, MOON_DIR } from './atmosphere';

import lanternUrl from '../assets/models/brass_diya_lantern.glb?url';
import branchesUrl from '../assets/models/dry_branches_medium_01.glb?url';
import quiver1Url from '../assets/models/quiver_tree_01.glb?url';
import quiver2Url from '../assets/models/quiver_tree_02.glb?url';
import succulentUrl from '../assets/models/cheiridopsis_succulent.glb?url';
import boulder1Url from '../assets/models/namaqualand_boulder_02.glb?url';
import boulder2Url from '../assets/models/namaqualand_boulder_05.glb?url';
import dallahUrl from '../assets/models/dallah.glb?url';
import tentUrl from '../assets/models/bedouin_tent.glb?url';
import majlisUrl from '../assets/models/majlis_tent.glb?url';
import firePitUrl from '../assets/models/fire_pit.glb?url';
import housesUrl from '../assets/models/mud_houses.glb?url';
import camelUrl from '../assets/models/camel.glb?url';
import fennecUrl from '../assets/models/fennec.glb?url';
import gazelleUrl from '../assets/models/gazelle.glb?url';
import manUrl from '../assets/models/bedouin_man.glb?url';
import hdrUrl from '../assets/hdri/rogland_clear_night_1k.hdr?url';
import sandColUrl from '../assets/textures/sand_01_Diffuse.jpg?url';
import sandNorUrl from '../assets/textures/sand_01_nor_gl.jpg?url';
import sandRghUrl from '../assets/textures/sand_01_Rough.jpg?url';

export interface StationSpec { id: string; glyph: string; side: boolean }

const GLYPH_H = 1.7;   // world height of a glyph's ink
const GAP = 26;        // distance between stations along -z
const CAM_D = 10;      // camera distance in front of the glyph at rest
const CAM_Y = 1.0;
const HAZE = HORIZON;


/** Crisp white glyph on a transparent canvas, cropped to its ink box (dots included). */
function glyphTexture(text: string) {
  const font = '400 520px Amiri';
  const probe = document.createElement('canvas').getContext('2d')!;
  probe.font = font; probe.direction = 'rtl'; probe.textAlign = 'left';
  const m = probe.measureText(text);
  const pad = 24;
  const w = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + pad * 2;
  const h = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + pad * 2;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const x = cv.getContext('2d')!;
  x.font = font; x.direction = 'rtl'; x.textAlign = 'left'; x.fillStyle = '#ffffff';
  x.fillText(text, pad + m.actualBoundingBoxLeft, pad + m.actualBoundingBoxAscent);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return { texture: t, aspect: w / h };
}

async function loadGLB(url: string) {
  const gltf = await new GLTFLoader().loadAsync(url);
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (mat.transparent && !/glass|flame/.test(mat.name)) { mat.transparent = false; mat.alphaTest = 0.5; mat.depthWrite = true; mat.side = THREE.DoubleSide; }
  });
  return gltf;
}

interface Station {
  spec: StationSpec;
  group: THREE.Group;
  glyph: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null;
  glyphW: number;
  comp: Composition | null;
  light: THREE.PointLight | null;   // the numeral's glow (none on the intro: the fire lights it)
  reveal: Reveal;                   // 0 buried in sand → 1 uncovered
  burst: { value: number } | null;  // seconds since the sand started blowing off (−1 = idle)
  z: number;
  x: number;
}

export class Hero {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120);
  private rig = { z: CAM_D, x: 0, lift: 0 };   // lift: 0 on the ground → 1 at the top of a fly-over      // where the camera is travelling (animated)
  private stations: Station[] = [];
  private passages: Composition[] = [];
  private lights = lightUniform();           // the same light sources, for the sand + dust shaders
  private atmos: { update(t: number, cam: THREE.Vector3): void }[] = [];
  private marks: SandMarks;
  private caravan: Caravan | null = null;
  private clock = new THREE.Timer();
  private mouse = new THREE.Vector2();
  private running = false;
  private raf = 0;
  private index = 0;
  private portrait = false;
  ready: Promise<void>;

  constructor(private canvas: HTMLCanvasElement, specs: StationSpec[]) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.setClearColor(HAZE);
    // Linear haze: everything near the current station is clear; the next station is hidden.
    this.scene.fog = new THREE.Fog(HAZE, 12, 26);

    // A thin moon from behind-left: just enough to read dune crests and silhouettes.
    // All other light comes from the scene itself: each numeral glows, the camp fires burn.
    const moon = new THREE.DirectionalLight('#a4a6ae', 0.26);
    moon.position.copy(MOON_DIR).multiplyScalar(10); // moonlight comes from where the moon is
    this.scene.add(moon, new THREE.HemisphereLight('#1b1d24', '#0c0a08', 0.25));
    this.marks = new SandMarks(this.lights);
    this.scene.add(this.marks.object);
    const sk = sky(), sandFx = saltation(this.lights), dustFx = dust(this.lights);
    this.scene.add(sk.group, sandFx.object, dustFx.object);
    this.atmos.push(sk, sandFx, dustFx);

    // Stations with their glyphs (scenes are added once the models have loaded).
    this.portrait = innerWidth / innerHeight < 1;
    specs.forEach((spec, i) => {
      const group = new THREE.Group();
      if (!spec.glyph) { // a station without a word (the intro): the scene is the hero
        const st: Station = { spec, group, glyph: null, glyphW: 1.5, comp: null, light: null, reveal: { value: 0 }, burst: null, z: -i * GAP, x: 0 };
        this.placeStation(st); this.stations.push(st); this.scene.add(group);
        return;
      }
      const g = glyphTexture(spec.glyph);
      const h = GLYPH_H * 1.04, w = h * g.aspect;
      const glyph = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: g.texture, transparent: true, depthWrite: false, color: new THREE.Color(0.93, 0.92, 0.9), fog: false }),
      );
      glyph.scale.set(w, h, 1);
      glyph.position.set(0, h / 2 - 0.02, 0); // ink stands on the sand
      glyph.renderOrder = 2;
      group.add(glyph);
      // The numeral is the light source: a warm-white glow on the sand around it.
      const light = new THREE.PointLight('#ffeedd', 4.5, 0, 2);
      light.position.set(0, h * 0.42, 0.25);
      group.add(light);
      const st: Station = { spec, group, glyph, glyphW: w, comp: null, light, reveal: { value: 0 }, burst: null, z: -i * GAP, x: 0 };
      this.placeStation(st);
      this.stations.push(st);
      this.scene.add(group);
    });

    // Sand dunes along the whole route.
    const len = GAP * specs.length + 60;
    const ground = new THREE.PlaneGeometry(70, len, 140, Math.round(len * 2));
    ground.rotateX(-Math.PI / 2);
    const pos = ground.attributes.position as THREE.BufferAttribute;
    const zMid = -(GAP * specs.length) / 2 + 15;
    for (let k = 0; k < pos.count; k++) pos.setY(k, duneHeight(pos.getX(k), pos.getZ(k) + zMid));
    ground.computeVertexNormals();
    const tl = new THREE.TextureLoader();
    const tex = (u: string, srgb = false) => {
      const t = tl.load(u);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(70 / 3, len / 3);
      t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const sandMat = new THREE.MeshStandardMaterial({
      map: tex(sandColUrl, true), normalMap: tex(sandNorUrl), roughnessMap: tex(sandRghUrl),
      color: '#8f7c66', normalScale: new THREE.Vector2(0.35, 0.35),
      envMapIntensity: 0, // sand is matte: no cold sky glints on the ripples
    });
    addWindRipples(sandMat);
    const sand = new THREE.Mesh(ground, sandMat);
    sand.position.z = zMid;
    this.scene.add(sand);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.24, 0.4, 0.9)); // flame + a faint halo
    this.composer.addPass(new OutputPass());

    addEventListener('resize', this.resize);
    addEventListener('pointermove', (e) => this.mouse.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5), { passive: true });
    this.resize();
    this.ready = this.load();
  }

  /** Content chapters push their station to the right, so the text on the left stays clear. */
  private placeStation(st: Station) {
    st.x = st.spec.side && !this.portrait ? 2.3 : 0;
    st.group.position.set(st.x, 0, st.z);
  }

  private async load() {
    const [hdr, lantern, branches, quiver1, quiver2, succulent, boulder1, boulder2, dallah, tent, majlis, firePit, houses, camel, fennec, gazelle, man] = await Promise.all([
      new HDRLoader().loadAsync(hdrUrl), loadGLB(lanternUrl), loadGLB(branchesUrl),
      loadGLB(quiver1Url), loadGLB(quiver2Url), loadGLB(succulentUrl), loadGLB(boulder1Url), loadGLB(boulder2Url),
      loadGLB(dallahUrl), loadGLB(tentUrl), loadGLB(majlisUrl), loadGLB(firePitUrl), loadGLB(housesUrl),
      loadGLB(camelUrl), loadGLB(fennecUrl), loadGLB(gazelleUrl), loadGLB(manUrl),
    ]);
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromEquirectangular(hdr).texture;
    this.scene.environmentIntensity = 0.06; // night: only a hint of reflection on the brass
    hdr.dispose(); pmrem.dispose();

    const assets: Assets = {
      lantern: lantern.scene, branches: branches.scene,
      quiver1: quiver1.scene, quiver2: quiver2.scene, succulent: succulent.scene,
      boulder1: boulder1.scene, boulder2: boulder2.scene,
      dallah: dallah.scene, tent: tent.scene, majlis: majlis.scene, firePit: firePit.scene, houses: houses.scene,
      camel: { scene: camel.scene, clips: camel.animations },
      fennec: { scene: fennec.scene, clips: fennec.animations },
      gazelle: { scene: gazelle.scene, clips: gazelle.animations },
      man: { scene: man.scene, clips: man.animations },
    };
    // A caravan walks along the dunes to the right of the route, past every scene.
    const last = this.stations[this.stations.length - 1].z;
    this.caravan = new Caravan(assets.camel, {
      x: 10.5, zStart: 14, zEnd: last - 14, height: 2.0, nativeH: 1.94, stance: 0.74,
      groups: this.stations.map((s) => s.z - 4), perGroup: 3,
    }, this.marks);
    this.scene.add(this.caravan.group);
    this.stations.forEach((st, i) => {
      st.comp = (compositions[st.spec.id] ?? compositions.intro)(assets, st.glyphW, { marks: this.marks });
      st.group.add(st.comp.group);
      // Everything starts buried in sand; it is uncovered when the camera arrives.
      st.group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(st.comp.group, true);
      buryInSand(st.comp.group, st.reveal, Math.min(box.max.y, 4));
      box.max.y = Math.min(box.max.y, 3); box.min.y = 0;
      box.expandByScalar(-0.1);
      const b = sandBurst(box, this.lights);
      this.scene.add(b.object);
      st.burst = b.burst;
      st.comp.onReveal?.(0);
      // The stretch of garden between this station and the next: what you fly through.
      if (i < this.stations.length - 1) {
        const p = passage(assets, i * 7 + 3);
        p.group.position.set(((st.x + this.stations[i + 1].x) / 2) * 0.35, 0, st.z - GAP / 2); // centred on the camera's path
        this.scene.add(p.group);
        this.passages.push(p);
      }
    });
    await this.warmUp();
    this.uncover(this.index, 0.8);
  }

  /** Upload every texture and compile every shader now, so nothing appears untextured while flying. */
  private async warmUp() {
    const seen = new Set<THREE.Texture>();
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m) return;
      for (const mat of Array.isArray(m) ? m : [m]) {
        for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture && !seen.has(v as THREE.Texture)) {
          seen.add(v as THREE.Texture);
          this.renderer.initTexture(v as THREE.Texture);
        }
      }
    });
    // compile ignores the frustum, so stations far down the route are ready too
    const culled: THREE.Object3D[] = [];
    this.scene.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    try { await this.renderer.compileAsync(this.scene, this.camera); } catch { this.renderer.compile(this.scene, this.camera); }
    culled.forEach((o) => (o.frustumCulled = true));
  }

  /** The wind blows the sand off a station's scene (top first), revealing it. */
  private uncover(i: number, delay: number) {
    const st = this.stations[i];
    if (!st.comp || st.reveal.value > 0.01) return;
    if (reducedMotion) { st.reveal.value = 1; st.comp.onReveal?.(1); return; }
    gsap.to(st.reveal, {
      value: 1, duration: 3.4, delay, ease: 'power1.inOut',
      onStart: () => { if (st.burst) st.burst.value = 0; },
      onUpdate: () => st.comp?.onReveal?.(st.reveal.value),
    });
  }

  /** Bury a station again once it is far out of sight, so it can be uncovered next time. */
  private rebury(st: Station) {
    if (st.reveal.value === 0) return;
    gsap.killTweensOf(st.reveal);
    st.reveal.value = 0;
    st.comp?.onReveal?.(0);
    if (st.burst) st.burst.value = -1;
  }

  /** Fly to a chapter's station. Resolves when the camera arrives. */
  goTo(i: number, animate = true): Promise<void> {
    this.index = i;
    const st = this.stations[i];
    const d = animate && !reducedMotion ? 2.6 : 0;
    this.uncover(i, d * 0.55);
    // Like a drone: rise over the tents, trees and rocks, glide, then come down at the
    // next scene. The camera never passes through anything solid.
    if (d > 0) gsap.timeline()
      .to(this.rig, { lift: 1, duration: d * 0.45, ease: 'sine.inOut' })
      .to(this.rig, { lift: 0, duration: d * 0.55, ease: 'sine.inOut' });
    return new Promise((res) => {
      gsap.to(this.rig, { z: st.z + CAM_D * (this.portrait ? 1.6 : 1), x: st.x * 0.35, duration: d, ease: 'power2.inOut', onComplete: () => res() });
    });
  }

  private resize = () => {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const was = this.portrait;
    this.portrait = w / h < 1;
    if (was !== this.portrait) { this.stations.forEach((s) => this.placeStation(s)); this.goTo(this.index, false); }
  };

  private frame = () => {
    if (!this.running) return;
    this.clock.update();
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.getElapsed();
    const m = reducedMotion ? 0 : 1;
    for (const s of this.stations) {
      // only animate what can be seen
      const dist = this.rig.z - s.z;
      if (dist > -2 && dist < 26) s.comp?.update(dt * m, t * m);
      if (s.burst && s.burst.value >= 0) s.burst.value += dt;
      if ((dist < -4 || dist > 40) && s !== this.stations[this.index]) this.rebury(s);
      // glyph: fades in from the fog, and dissolves as the camera passes through it
      const far = 1 - THREE.MathUtils.smoothstep(dist, 13, 24);
      const near = THREE.MathUtils.smoothstep(dist, 1.5, 6);
      if (s.glyph) {
        s.glyph.material.opacity = far * near;
        s.glyph.visible = s.glyph.material.opacity > 0.001;
      }
    }
    this.passages.forEach((p) => p.update(dt * m, t * m));
    // Feed the light sources (numerals, fires) to the sand/dust shaders.
    let k = 0;
    const wp = new THREE.Vector3();
    for (const s of this.stations) {
      const vis = s.glyph ? s.glyph.material.opacity : 1;
      // (never toggle .visible on lights: that recompiles every shader and stutters)
      if (s.light && s.glyph) {
        s.light.intensity = 4.5 * vis;
        if (k < MAX_LIGHTS) this.lights.value[k++].set(...s.light.getWorldPosition(wp).toArray(), 0.55 * vis);
      }
      const fire = s.comp?.light;
      if (fire) {
        const r = THREE.MathUtils.smoothstep(s.reveal.value, 0.3, 1);
        fire.intensity *= r;                       // the fire was set this frame by its own flicker
        if (k < MAX_LIGHTS) this.lights.value[k++].set(...fire.getWorldPosition(wp).toArray(), 0.07 * fire.intensity);
      }
    }
    for (; k < MAX_LIGHTS; k++) this.lights.value[k].set(0, -100, 0, 0);
    this.caravan?.update(dt * m);
    this.marks.update(t);
    this.atmos.forEach((a) => a.update(t * m, this.camera.position));
    const tx = this.rig.x + this.mouse.x * 0.6 * m, ty = CAM_Y + this.rig.lift * 4.6 - this.mouse.y * 0.25 * m;
    this.camera.position.x += (tx - this.camera.position.x) * 0.05;
    this.camera.position.y += (ty - this.camera.position.y) * (this.rig.lift > 0.01 ? 0.25 : 0.05);
    this.camera.position.z = this.rig.z;
    this.camera.lookAt(this.camera.position.x * 0.6 + this.rig.x * 0.4, 1.15 + this.rig.lift * 1.2, this.rig.z - CAM_D);
    this.composer.render();
    this.raf = requestAnimationFrame(this.frame);
  };

  start() { if (this.running) return; this.running = true; this.clock.reset(); this.frame(); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
}

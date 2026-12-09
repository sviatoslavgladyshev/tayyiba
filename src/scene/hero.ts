// The night desert. Every chapter is a "station" on the sand between dunes: one white
// glyph standing on the sand with its own small scene behind it (compositions.ts).
// Scrolling to the next chapter flies the camera forward THROUGH quiver trees, rocks
// and animals to the next station. Haze hides what is ahead until you arrive.
// Real assets: Poly Haven (CC0) scans + sand, Khronos Fox, three.js birds.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { campFire, sparkBurst, FIRE_LAYER } from './fire';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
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
import houseArchesUrl from '../assets/models/house_arches.glb?url';
import houseDoorUrl from '../assets/models/house_door.glb?url';
import houseSmallUrl from '../assets/models/house_small.glb?url';
import palmUrl from '../assets/models/palm_tree.glb?url';
import tableUrl from '../assets/models/room/chinese_tea_table.glb?url';
import chandelierUrl from '../assets/models/room/lantern_chandelier_01.glb?url';
import pillowsUrl from '../assets/models/room/throw_pillows_01.glb?url';
import potUrl from '../assets/models/room/brass_pot_01.glb?url';
import gobletsUrl from '../assets/models/room/brass_goblets.glb?url';
import plateUrl from '../assets/models/room/carved_wooden_plate.glb?url';
import pomegranateUrl from '../assets/models/room/food_pomegranate_01.glb?url';
import dallahPotUrl from '../assets/models/dallah_pot.glb?url';
import { Room, INTERIORS, type RoomProps } from './room';
import { dishClicks, dishName, doorClick } from '../game/house';
import camelUrl from '../assets/models/camel.glb?url';
import fennecUrl from '../assets/models/fennec.glb?url';
import gazelleUrl from '../assets/models/gazelle.glb?url';
import manUrl from '../assets/models/bedouin_man.glb?url';
import sandColUrl from '../assets/textures/sand_01_Diffuse.jpg?url';
import sandNorUrl from '../assets/textures/sand_01_nor_gl.jpg?url';
import sandRghUrl from '../assets/textures/sand_01_Rough.jpg?url';

export interface StationSpec { id: string; glyph: string; side: boolean; /** 'none': no sign in the scene (the last step: its scene is the hero) */ mark?: 'none' }

const GLYPH_H = 1.7;   // world height of a glyph's ink
const GAP = 26;        // distance between stations along -z
const CAM_D = 10;      // camera distance in front of the glyph at rest
const CAM_Y = 1.0;
// the opening shot: low and close by the camp's fire pit (it stands at 0.35, -1.0)
const PIT_EYE = new THREE.Vector3(0.75, 0.72, 1.15);
const PIT_LOOK = new THREE.Vector3(0.33, 0.12, -1.0);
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

/** A render pass that draws only some layers (the opening draws the fire's glow separately). */
class LayerPass extends RenderPass {
  constructor(scene: THREE.Scene, camera: THREE.Camera, public mask: number) { super(scene, camera); }
  render(...args: Parameters<RenderPass['render']>) {
    const cam = this.camera, was = cam.layers.mask;
    cam.layers.mask = this.mask;
    super.render(...args);
    cam.layers.mask = was;
  }
}

// one loader for every model (the meshopt decoder is set up once); progress counts finished files
const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
let loaded = 0;
// Lazy, quiet loading: every file downloads at once, but they are unpacked one at a time, each in
// an idle moment, so the page (the welcome cards, the cursor) never freezes while the desert loads.
const idle = () => new Promise<void>((r) => ('requestIdleCallback' in window ? requestIdleCallback(() => r(), { timeout: 400 }) : setTimeout(r, 16)));
let turn: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const p = turn.then(idle).then(job);
  turn = p.catch(() => undefined);
  return p;
}
async function loadGLB(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const data = await res.arrayBuffer();
  const gltf = await inTurn(() => gltfLoader.parseAsync(data, ''));
  loaded++;
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    if (mat.transparent && !/glass|flame/.test(mat.name)) { mat.transparent = false; mat.alphaTest = 0.5; mat.depthWrite = true; mat.side = THREE.DoubleSide; }
  });
  return gltf;
}

interface Station {
  /** 0 → 1: the numeral wakes when its scene is reached (dark, then visible, then shining). */
  shine?: number;
  spec: StationSpec;
  group: THREE.Group;
  glyph: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null;
  glyphW: number;
  comp: Composition | null;
  light: THREE.Object3D | null;   // where the numeral's glow comes from (one shared light moves there) (none on the intro: the fire lights it)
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
  // inside a house: the room, the walk to the door (0 → 1) and the settle onto the seat
  private room: Room | null = null;                 // the inside we are in (or about to enter)
  private rooms = new Map<string, Room>();          // each kind of inside, built the first time it is entered
  private roomProps: RoomProps | null = null;
  /** The furniture of the insides: loaded only once the desert is up (nobody walks in before that). */
  private propsReady: Promise<RoomProps>;
  private propsResolve!: (p: RoomProps) => void;
  /** While the models load, the camp fire burns small and grows with the progress. */
  private loaderFire: ReturnType<typeof campFire> | null = null;
  /** When the loading screen lifts the fire catches: a burst of sparks, then it grows slowly to full size. */
  private ignition: { t: number; from: number } | null = null;
  private sparks: ReturnType<typeof sparkBurst>[] = [];
  private igniteNow = false;
  /** The opening: close on the camp's fire pit while it is being lit (1), pulled back to the camp (0). */
  private closeUp = reducedMotion ? 0 : 1;
  private openT = 0;                               // seconds since the fire caught (frame time: a stall never makes it jump)
  private begun = false;                           // the welcome is done: the opening is under way
  /** The opening is over (the camp out of the dark, the camera drawn back). */
  opening: Promise<void>;
  private openingResolve!: () => void;
  /** The opening darkness: 0 = only things that glow (sparks, the first flame) are seen; 1 = the whole scene. */
  private dark = { value: reducedMotion ? 1 : 0 };
  private darkPasses: RenderPass[] = [];
  private revealE = reducedMotion ? 1 : 0;           // the reveal, as the eye sees it (0 → 1)
  private camSaved = new THREE.Vector3();
  private loadK = 0;
  /** One light for the numerals: it sits at whichever numeral is showing (five real lights cost every pixel). */
  private glyphLight = new THREE.PointLight('#ffeedd', 0, 0, 2);
  private glyphTo = new THREE.Vector3();          // where the numeral's light is heading
  private glyphWant = 0;                          // and how bright it should be there
  /** Something is still fading in or out (a numeral, a scene rising, a light gliding): stay at full rate. */
  private easing = false;
  /** The numerals' shine: it rises with the loading, so they light up as the desert arrives. */
  private glow = 0;
  private glowIn = 0; // (glow follows this, which follows the loading: two soft steps, so it never jumps)
  /** Adaptive resolution: the pixel ratio drops when frames get slow, and comes back when they are fast. */
  private pr = Math.min(devicePixelRatio, 1.5);
  private prMax = Math.min(devicePixelRatio, 1.5);
  private ftime = 16;
  /** Energy: until this time (ms) the scene draws at full rate; after it, while nothing moves, at 30 fps. */
  private busyUntil = 0;
  private lastDraw = 0;
  /** Something is moving (camera, a flight, a door, a dish): draw at full rate for a while. */
  private wake(ms: number) { this.busyUntil = Math.max(this.busyUntil, performance.now() + ms); }
  private prCheck = 0;
  /** What each station draws (meshes only: hiding lights would recompile every shader). */
  private drawn = new Map<THREE.Object3D, { objs: THREE.Object3D[]; on: boolean; was: THREE.Object3D[] }>();
  private renderPass!: LayerPass;
  private inside = false;
  private walk = { k: 0 };
  private settle = { k: 1 };
  private walkFrom = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
  private look = new THREE.Vector3(0, 1.15, 0);
  private fade: HTMLElement;
  // looking around inside (drag): yaw / pitch away from the table
  private yaw = 0;
  private pitch = 0;
  // close-up of a dish: the camera glides there (smoothed), and back to the seat
  private focusId: string | null = null;
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camFresh = true;
  ready: Promise<void>;
  /** The home scene (the camp) is loaded, compiled and on screen: the loading screen may go. */
  home: Promise<void>;
  private homeResolve!: () => void;
  /** The loading screen is lifting: the camp fire catches (sparks, then it grows). */
  ignite() { this.igniteNow = true; }
  /** The welcome is done: the opening is under way (sparks in the dark, then the fire). */
  begin() {
    this.begun = true;
    if (this.asleep) { this.asleep = false; this.clock.update(); this.clock.getDelta(); } // (no jump in time on waking)
  }
  /** Coming back to a checkpoint (after a reload): no opening, the desert is simply there, lit. */
  resume() {
    this.begun = true; this.asleep = false;
    this.clock.update(); this.clock.getDelta();
    this.closeUp = 0; this.revealE = 1; this.dark.value = 1;
    this.darkPasses.forEach((p) => (p.enabled = false));
    this.renderPass.mask = 0xffffffff;
    this.ignition = { t: 0, from: 1 }; this.igniteNow = true;
    if (this.loaderFire) { this.loaderFire.group.scale.setScalar(1); this.loaderFire = null; }
    this.openingResolve();
  }
  /** Before the welcome is done: the scene loads but is not drawn (the cards cover it anyway). */
  private asleep = true;
  /** The rest of the desert has started loading (then the fire waits for it: see main). */
  restLoading = false;
  /** Where, on screen, the man's hands strike the flint, and where the sparks land (the opening shot). */
  sparkPoints() {
    const cam = this.camera.clone();
    cam.position.copy(PIT_EYE); cam.lookAt(PIT_LOOK); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const px = (v: THREE.Vector3) => { v.project(cam); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight }; };
    // he sits at (-0.95, -0.3), facing the fire; his hands reach out toward it at knee height
    return { from: px(new THREE.Vector3(-0.42, 0.3, -0.62)), to: px(new THREE.Vector3(0.35, 0.07, -1.0)) };
  }
  /** 0 → 1 while the camp's models arrive. */
  get progress() { return Math.min(1, loaded / 7); }

  constructor(private canvas: HTMLCanvasElement, specs: StationSpec[]) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.pr);
    this.propsReady = new Promise((r) => (this.propsResolve = r));
    this.home = new Promise((r) => (this.homeResolve = r));
    this.opening = new Promise((r) => (this.openingResolve = r));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.setClearColor(HAZE);
    // Linear haze: everything near the current station is clear; the next station is hidden.
    this.scene.fog = new THREE.Fog(HAZE, 12, 26);

    // A thin moon from behind-left: just enough to read dune crests and silhouettes.
    // All other light comes from the scene itself: each numeral glows, the camp fires burn.
    const moon = new THREE.DirectionalLight('#a4a6ae', 0.26);
    moon.position.copy(MOON_DIR).multiplyScalar(10); // moonlight comes from where the moon is
    this.scene.add(this.glyphLight);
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
      if (!spec.glyph || spec.mark === 'none') { // a station without a word (the intro, the end): the scene is the hero
        const st: Station = { spec, group, glyph: null, glyphW: 1.5, comp: null, light: null, reveal: { value: 0 }, burst: null, z: -i * GAP, x: 0 };
        this.placeStation(st); this.stations.push(st); this.scene.add(group);
        return;
      }
      const g = glyphTexture(spec.glyph);
      const h = GLYPH_H * 1.04, w = h * g.aspect;
      const glyph = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: g.texture, transparent: true, depthWrite: false, color: new THREE.Color(0.8, 0.79, 0.77), fog: false }),
      );
      glyph.scale.set(w, h, 1);
      glyph.position.set(0, h / 2 - 0.02, 0); // ink stands on the sand
      glyph.renderOrder = 2;
      group.add(glyph);
      // The numeral is the light source: a warm-white glow on the sand around it.
      const light = new THREE.Object3D();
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
    this.renderPass = new LayerPass(this.scene, this.camera, this.dark.value < 1 ? 1 << 0 : 0xffffffff);
    this.composer.addPass(this.renderPass);
    // The opening darkness, in one image: the camp is drawn (without the fire's glow), then darkened
    // evenly by a black veil that multiplies every pixel by the same amount, then the fire is drawn
    // on top at full brightness (still hidden by the stones in front: the depth is kept). As the
    // veil thins, every surface comes out of the dark at the same pace: no patches, no flicker.
    const veilScene = new THREE.Scene();
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { dark: this.dark },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform float dark; void main() { gl_FragColor = vec4(vec3(dark), 1.0); }',
      depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    }));
    veil.frustumCulled = false;
    veilScene.add(veil);
    const veilPass = new RenderPass(veilScene, new THREE.OrthographicCamera());
    const firePass = new LayerPass(this.scene, this.camera, 1 << FIRE_LAYER);
    veilPass.clear = firePass.clear = false;
    this.darkPasses = [veilPass, firePass];
    this.darkPasses.forEach((p) => { p.enabled = this.dark.value < 1; this.composer.addPass(p); });
    const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.24, 0.4, 0.85); // flame + a faint halo
    // the halo fades in over a wide band of brightness (three's default is a hard 0.01 step,
    // so a brightening numeral's halo would switch on all at once)
    (bloom.highPassUniforms as Record<string, THREE.IUniform>).smoothWidth.value = 0.12;
    const bloomSize = bloom.setSize.bind(bloom);
    bloom.setSize = (w: number, h: number) => bloomSize(Math.round(w / 2), Math.round(h / 2)); // a glow is soft: half size is plenty
    this.composer.addPass(bloom);
    this.composer.addPass(new OutputPass());

    // a black veil for stepping through a doorway
    this.fade = document.createElement('div');
    this.fade.className = 'doorfade';
    document.body.append(this.fade);

    this.lookAround();

    addEventListener('resize', this.resize);
    addEventListener('pointermove', (e) => { this.mouse.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5); this.wake(1500); }, { passive: true }); // (the camera eases after the pointer)
    this.resize();
    // the loading fire: where the intro's camp fire will burn, small at first
    const lf = campFire(1);
    lf.group.position.set(0.35, 0.06, -1.0);
    lf.group.scale.setScalar(0.0001); // no flame yet: only darkness and the sparks struck into the pit

    this.scene.add(lf.group);
    this.loaderFire = lf;
    this.ready = this.load();
  }

  /** Content chapters push their station to the right, so the text on the left stays clear. */
  private placeStation(st: Station) {
    st.x = st.spec.side && !this.portrait ? 2.3 : 0;
    st.group.position.set(st.x, 0, st.z);
  }

  private async load() {
    // ① first, only what the camp at the start needs: the fire grows while these arrive
    const [firePit, dallah, man, tent, boulder1, camel, fennec] = await Promise.all([
      loadGLB(firePitUrl), loadGLB(dallahUrl), loadGLB(manUrl), loadGLB(tentUrl),
      loadGLB(boulder1Url), loadGLB(camelUrl), loadGLB(fennecUrl),
    ]);
    // reflections: a generated soft room, kept very faint (night: only a hint on the brass); no sky file to download
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.02;
    pmrem.dispose();

    // the camel model wears a striped blanket over its whole body (it read as a zebra): a plain camel instead
    const coat: THREE.Object3D[] = [];
    camel.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && /coat/i.test(((o as THREE.Mesh).material as THREE.Material).name)) coat.push(o); });
    coat.forEach((o) => o.removeFromParent());
    const assets = {
      boulder1: boulder1.scene, dallah: dallah.scene, tent: tent.scene, firePit: firePit.scene,
      camel: { scene: camel.scene, clips: camel.animations },
      fennec: { scene: fennec.scene, clips: fennec.animations },
      man: { scene: man.scene, clips: man.animations },
    } as unknown as Assets; // (the rest is added in ②)
    // A caravan walks along the dunes to the right of the route, past every scene.
    const last = this.stations[this.stations.length - 1].z;
    this.caravan = new Caravan(assets.camel, {
      x: 10.5, zStart: 14, zEnd: last - 14, height: 2.0, nativeH: 1.94, stance: 0.74,
      groups: this.stations.map((s) => s.z - 4), perGroup: 3,
    }, this.marks);
    this.scene.add(this.caravan.group);
    const intro = this.stations.filter((st) => !st.spec.glyph);
    intro.forEach((st) => this.buildStation(st, assets, this.loaderFire ?? undefined));
    await this.warmUp();
    intro.forEach((st) => this.collectDrawn(st.group));
    this.loadK = 1;
    // the home scene is there whole when the loading screen lifts (no sand to blow off it)
    const cur = this.stations[this.index];
    if (cur && !cur.spec.glyph && cur.comp) { cur.reveal.value = 1; cur.comp.onReveal?.(1); }
    else this.uncover(this.index, 0.8);
    this.homeResolve();
    // the rest loads now if the welcome is still up; once the opening has begun it waits until
    // the camp is out of the dark (loading stalls the page, and the opening must run smoothly)
    if (this.begun) await this.opening;
    this.restLoading = true;

    // ② then the rest of the desert, while the camp is already alive: each scene rises
    //    out of the sand when the camera reaches it
    const [lantern, branches, quiver1, quiver2, succulent, boulder2, majlis, hArches, hDoor, hSmall, gazelle, palm] = await Promise.all([
      loadGLB(lanternUrl), loadGLB(branchesUrl), loadGLB(quiver1Url), loadGLB(quiver2Url), loadGLB(succulentUrl),
      loadGLB(boulder2Url), loadGLB(majlisUrl), loadGLB(houseArchesUrl), loadGLB(houseDoorUrl), loadGLB(houseSmallUrl),
      loadGLB(gazelleUrl), loadGLB(palmUrl),
    ]);
    Object.assign(assets, {
      lantern: lantern.scene, branches: branches.scene, quiver1: quiver1.scene, quiver2: quiver2.scene,
      succulent: succulent.scene, boulder2: boulder2.scene, majlis: majlis.scene,
      houses: { arches: hArches.scene, door: hDoor.scene, small: hSmall.scene },
      gazelle: { scene: gazelle.scene, clips: gazelle.animations },
      palm: palm.scene,
    });
    const rest = this.stations.filter((st) => !st.comp);
    rest.forEach((st) => this.buildStation(st, assets));
    this.stations.forEach((st, i) => {
      // The stretch of garden between this station and the next: what you fly through.
      if (i < this.stations.length - 1) {
        const p = passage(assets, i * 7 + 3);
        p.group.position.set(((st.x + this.stations[i + 1].x) / 2) * 0.35, 0, st.z - GAP / 2); // centred on the camera's path
        this.scene.add(p.group);
        this.passages.push(p);
      }
    });
    await this.warmUp();
    rest.forEach((st) => this.collectDrawn(st.group));
    this.passages.forEach((p) => this.collectDrawn(p.group));
    this.uncover(this.index, 0.2); // (if we flew on before it was here, it rises now)

    const loadProps = async () => {
      const [table, chandelier, pillows, pot, goblets, plate, pomegranate, dallahPot] = await Promise.all(
        [tableUrl, chandelierUrl, pillowsUrl, potUrl, gobletsUrl, plateUrl, pomegranateUrl, dallahPotUrl].map(loadGLB));
      return {
        table: table.scene, lantern: chandelier.scene, pillows: pillows.scene, pot: pot.scene, goblets: goblets.scene,
        plate: plate.scene, pomegranate: pomegranate.scene, dallah: dallah.scene, dallahPot: dallahPot.scene, diya: lantern.scene,
        tent: tent.scene, majlis: majlis.scene,
      } as RoomProps;
    };
    // the furniture of the insides comes after (nobody walks in before the desert is up)
    this.roomProps = await loadProps();
    this.propsResolve(this.roomProps);
    // (each inside is then built while the camera rests at its step: see prebuild)
  }

  /** Build this step's inside while we stand at its door reading (never during a flight), so Play never waits. */
  private building = false;
  private prebuild() {
    if (this.building || !this.roomProps || this.inside || gsap.isTweening(this.rig)) return;
    const key = this.stations[this.index]?.comp?.door?.interior;
    if (!key || this.rooms.has(key)) return;
    this.building = true;
    const go = async () => {
      if (!this.rooms.has(key) && !gsap.isTweening(this.rig)) {
        const room = new Room(this.roomProps!, this.renderer, INTERIORS[key] ?? INTERIORS['house-red']);
        this.rooms.set(key, room);
        await this.renderer.compileAsync(room.scene, this.camera).catch(() => {});
        await idle();
        if (!this.inside) { this.upload(room.scene); room.uploaded = true; }
      }
      this.building = false;
    };
    const ric = (globalThis as { requestIdleCallback?: (f: () => void, o?: object) => void }).requestIdleCallback;
    if (ric) ric(() => void go(), { timeout: 1500 }); else setTimeout(() => void go(), 300);
  }

  /** Draw a scene once, off screen, with nothing culled: every mesh's buffers and textures go to the GPU
   *  now, not on the frame it first comes into view (that first draw was the stutter mid-flight). */
  private upload(scene: THREE.Scene) {
    const rt = new THREE.WebGLRenderTarget(4, 4);
    const culled: THREE.Object3D[] = [], hidden: THREE.Object3D[] = [];
    scene.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } if (!o.visible && ((o as THREE.Mesh).isMesh)) { hidden.push(o); o.visible = true; } });
    const prev = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(rt);
    this.renderer.render(scene, this.camera);
    this.renderer.setRenderTarget(prev);
    culled.forEach((o) => (o.frustumCulled = true));
    hidden.forEach((o) => (o.visible = false));
    rt.dispose();
  }

  /** A station's scene: built, buried in sand, ready to be uncovered when the camera arrives. */
  private buildStation(st: Station, assets: Assets, fire?: ReturnType<typeof campFire>) {
    st.comp = (compositions[st.spec.id] ?? compositions.intro)(assets, st.glyphW, { marks: this.marks, fire });
    st.group.add(st.comp.group);
    st.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(st.comp.group, true);
    buryInSand(st.comp.group, st.reveal, Math.min(box.max.y, 4));
    box.max.y = Math.min(box.max.y, 3); box.min.y = 0;
    box.expandByScalar(-0.1);
    const b = sandBurst(box, this.lights);
    this.scene.add(b.object);
    st.burst = b.burst;
    st.comp.onReveal?.(0);
  }

  /** Upload every texture and compile every shader now, so nothing appears untextured while flying. */
  private async warmUp() {
    const seen = new Set<THREE.Texture>();
    this.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (!m) return;
      for (const mat of Array.isArray(m) ? m : [m]) {
        for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture) seen.add(v as THREE.Texture);
      }
    });
    // textures go to the GPU a few at a time, between frames (all at once would stall the page)
    let t0 = performance.now();
    for (const tex of seen) {
      this.renderer.initTexture(tex);
      if (performance.now() - t0 > 8) { await idle(); t0 = performance.now(); }
    }
    // compile ignores the frustum, so stations far down the route are ready too
    const culled: THREE.Object3D[] = [];
    this.scene.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    try { await this.renderer.compileAsync(this.scene, this.camera); } catch { this.renderer.compile(this.scene, this.camera); }
    culled.forEach((o) => (o.frustumCulled = true));
    this.upload(this.scene);
    if (this.room) {
      this.room.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if (m) for (const mat of Array.isArray(m) ? m : [m]) for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture) this.renderer.initTexture(v as THREE.Texture);
      });
      try { await this.renderer.compileAsync(this.room.scene, this.camera); } catch { this.renderer.compile(this.room.scene, this.camera); }
    }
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
    this.wake(6000); // (a flight, and the scene rising out of the sand)
    // never fly while sitting inside a house: step out at once
    if (this.inside) {
      this.inside = false; this.walk.k = 0; this.yaw = this.pitch = 0;
      this.renderPass.scene = this.scene;
      this.stations.forEach((st) => st.comp?.door?.open(0));
      gsap.killTweensOf(this.fade); this.fade.style.opacity = '0';
    }
    gsap.killTweensOf(this.walk); this.walk.k = 0;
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
      gsap.to(this.rig, { z: st.z + CAM_D * (this.portrait ? 1.6 : 1), x: st.x * 0.35, duration: d, ease: 'power2.inOut', onComplete: () => { res(); this.prebuild(); } });
    });
  }

  /** Inside the house: drag on the room (not on the card) to turn your head and look around. */
  private lookAround() {
    let drag: { x: number; y: number; yaw: number; pitch: number; moved: boolean } | null = null;
    const free = (t: EventTarget | null) => !!(t as Element)?.matches?.('.arena, .arena__bg, .arena__stage, .arena__bar, .arena__look');
    addEventListener('pointerdown', (e) => {
      if (!this.inside || !free(e.target)) return;
      drag = { x: e.clientX, y: e.clientY, yaw: this.yaw, pitch: this.pitch, moved: false };
      document.documentElement.classList.add('is-looking');
    });
    const ndc = new THREE.Vector2();
    const pickAt = (e: PointerEvent) => {
      if (!this.room) return null;
      ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      const id = this.room.pick(ndc, this.camera, !!dishClicks());
      return id === 'door' && !doorClick() ? null : id;
    };
    // a small label by the pointer: the dish's name, or "Step outside" on the door carpet
    const tip = document.createElement('div');
    tip.className = 'room-tip';
    document.body.append(tip);
    addEventListener('pointermove', (e) => {
      if (!drag && this.inside && this.room) {
        const id = free(e.target) ? pickAt(e) : null;
        this.room.hover(id);
        document.documentElement.classList.toggle('is-dish', !!id);
        tip.textContent = id === 'door' ? 'Step outside' : id ? dishName(id) : '';
        tip.classList.toggle('is-on', !!tip.textContent);
        tip.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 14}px)`;
      } else if (!this.inside) tip.classList.remove('is-on');
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      this.yaw = drag.yaw + dx * 0.005; // all the way round: the door behind, the windows
      this.pitch = THREE.MathUtils.clamp(drag.pitch - dy * 0.004, -0.55, 0.75);
    });
    const end = (e: PointerEvent) => {
      if (!drag) return;
      if (!drag.moved && e.type === 'pointerup') {
        const id = pickAt(e);
        tip.classList.remove('is-on');
        if (id === 'door') doorClick()?.();
        else if (id) dishClicks()?.(id);
      }
      drag = null; setTimeout(() => document.documentElement.classList.remove('is-looking'), 0); };
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  }

  selectDish(id: string | null) { this.wake(3000); this.room?.select(id); }
  pourCoffee() { this.wake(8000); this.room?.startPour(); }
  shakeCup() { this.wake(3000); this.room?.shakeCup(); }
  focusDish(id: string | null) {
    this.wake(3000);
    if (id === this.focusId) return;
    this.focusId = id;
    gsap.to(this, { yaw: 0, pitch: 0, duration: 1.0, ease: 'power2.inOut' }); // turn back to face it
  }

  get layout() {
    const d = this.stations[this.index]?.comp?.door;
    return (d && INTERIORS[d.interior]?.layout) || 'right';
  }

  /** Does the current station have a house to walk into? */
  get hasHouse() { return !!this.stations[this.index]?.comp?.door; }

  private veil(to: number, duration: number) {
    return new Promise<void>((res) => gsap.to(this.fade, { opacity: to, duration, ease: 'power1.inOut', onComplete: () => res() }));
  }

  /** Play: walk up to the lit doorway, step through, and sit down at the table inside. */
  async enterHouse() {
    this.wake(8000);
    const st = this.stations[this.index];
    const door = st?.comp?.door;
    if (!door || this.inside) return;
    if (!this.roomProps) this.roomProps = await this.propsReady; // (only if Play is pressed in the first seconds)
    if (this.inside || this.stations[this.index] !== st) return;
    // this step's inside: built (and its shaders compiled) while we walk to the door
    let room = this.rooms.get(door.interior);
    let ready: Promise<unknown> = Promise.resolve();
    if (!room) {
      room = new Room(this.roomProps, this.renderer, INTERIORS[door.interior] ?? INTERIORS['house-red']);
      this.rooms.set(door.interior, room);
      ready = this.renderer.compileAsync(room.scene, this.camera).catch(() => {});
    }
    this.room = room;
    this.camFresh = true;
    if (reducedMotion) {
      await this.veil(1, 0.25);
    } else {
      this.walkFrom.pos.copy(this.camera.position);
      this.walkFrom.look.copy(this.look);
      gsap.killTweensOf(this.walk);
      this.walk.k = 0;
      await new Promise<void>((res) => {
        // the first step starts at once: no rise, no glide, straight towards the door
        gsap.to(this.walk, { k: 1, duration: 2.1, ease: 'sine.inOut', onComplete: () => res() });
        gsap.to(this.fade, { opacity: 1, duration: 0.5, delay: 1.6, ease: 'power1.in' });
      });
    }
    await ready;
    // (the room's textures and buffers go to the GPU now, behind the black: never on its first frame)
    if (!room.uploaded) { this.upload(room.scene); room.uploaded = true; }
    this.inside = true;
    this.renderPass.scene = room.scene;
    this.settle.k = reducedMotion ? 1 : 0;
    if (!reducedMotion) gsap.to(this.settle, { k: 1, duration: 2.2, ease: 'power3.out' });
    await this.veil(0, reducedMotion ? 0.25 : 0.8);
  }

  /** Back out through the door into the desert night. */
  async leaveHouse(onDark?: () => void) {
    this.wake(4000);
    if (!this.inside) { onDark?.(); return; }
    await this.veil(1, 0.35);
    onDark?.();
    this.inside = false;
    this.walk.k = 0;
    this.yaw = this.pitch = 0;
    this.focusId = null; this.camFresh = true;
    this.room?.select(null); this.room?.hover(null);
    this.stations.forEach((st) => st.comp?.door?.open(0)); // the carpet falls closed behind us
    this.renderPass.scene = this.scene;
    // stand back where we were, outside
    this.camera.position.set(this.rig.x, CAM_Y, this.rig.z);
    await this.veil(0, 0.6);
  }

  private collectDrawn(root: THREE.Object3D) {
    const objs: THREE.Object3D[] = [];
    root.traverse((o) => { if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) objs.push(o); });
    this.drawn.set(root, { objs, on: true, was: [] });
  }
  /** Draw a station (or passage) only while it can be seen: beyond the haze it costs nothing. */
  private setDrawn(root: THREE.Object3D, on: boolean) {
    const d = this.drawn.get(root);
    if (!d || d.on === on) return;
    d.on = on;
    if (!on) { d.was = d.objs.filter((o) => o.visible); d.was.forEach((o) => (o.visible = false)); }
    else { d.was.forEach((o) => (o.visible = true)); d.was = []; }
  }
  /** Watch the frame time; trade resolution for smoothness when the machine struggles. */
  private adapt(dt: number) {
    if (dt <= 0 || dt > 0.1) return;
    this.ftime += (dt * 1000 - this.ftime) * 0.05;
    this.prCheck += dt;
    if (this.prCheck < 1.5) return;
    this.prCheck = 0;
    let pr = this.pr;
    if (this.ftime > 24 && pr > 0.75) pr = Math.max(0.75, pr - 0.25);
    else if (this.ftime < 13 && pr < this.prMax) pr = Math.min(this.prMax, pr + 0.25);
    if (pr !== this.pr) { this.pr = pr; this.renderer.setPixelRatio(pr); this.composer.setPixelRatio(pr); this.resize(); }
  }

  private resize = () => {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    const cap = Math.min(devicePixelRatio, 1.5, Math.max(0.75, Math.sqrt(2.3e6 / (w * h)))); // ≈ 2.3 million pixels at most
    if (cap !== this.prMax) {
      this.prMax = cap;
      if (this.pr > cap || this.pr === 0) { this.pr = cap; this.renderer.setPixelRatio(cap); this.composer?.setPixelRatio(cap); }
    }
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
    // behind the welcome cards nothing is drawn or animated: the desert only loads, quietly
    if (this.asleep) { this.raf = requestAnimationFrame(this.frame); return; }
    // energy: full rate (at most 60, even on a 120 Hz screen) while something moves; 30 fps when
    // the scene only breathes (fire, animals); 12 when the window is in the background
    const now = performance.now();
    const opening = this.ignition ? this.closeUp > 0 || this.dark.value < 1 : false;
    const calm = now > this.busyUntil && !opening && !this.easing && this.walk.k === 0 && !document.documentElement.classList.contains('is-looking');
    const fps = calm ? (document.hasFocus() ? 30 : 12) : 60;
    if (now - this.lastDraw < 1000 / fps - 3) { this.raf = requestAnimationFrame(this.frame); return; }
    this.lastDraw = now;
    this.clock.update();
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.getElapsed();
    const m = reducedMotion ? 0 : 1;
    // resolution is judged at full rate only (30 fps is a choice, not slowness), and changed only
    // when the view is still: changing it mid-flight rebuilds every image buffer, a visible hitch
    if (t > 4 && !calm && !gsap.isTweening(this.rig) && !this.easing) this.adapt(dt);
    this.easing = false; // (set again below by anything still fading this frame)
    if (!this.building && this.roomProps && this.closeUp <= 0 && (this.clock.getElapsed() % 1) < dt) this.prebuild(); // about once a second
    if (this.inside && this.room) { this.frameRoom(t, m, dt); return; }
    if (this.camera.fov !== 30) { this.camera.fov = 30; this.camera.updateProjectionMatrix(); }
    // the camp fire is the loading bar: it starts as a small flame and grows with every model that
    // arrives, then on to its full size (one fire all along: the intro's set takes it over)
    // While loading we look closely at it: a small flame that crackles and throws up a few sparks
    // now and then, and builds slowly as the camp arrives. Then it catches properly.
    const lf = this.loaderFire;
    const burst = (n: number, kind: 'rise' | 'strike', power: number) => {
      if (reducedMotion || !lf) return;
      const b = sparkBurst(n, kind, power);
      lf.group.getWorldPosition(b.points.position);
      this.scene.add(b.points);
      this.sparks.push(b);
    };
    if (lf) {
      if (this.igniteNow && !this.ignition) {
        this.ignition = { t, from: lf.group.scale.x };
        burst(26, 'rise', 0.55); // the kindling takes: a few sparks go up
      }
      let sc = 0.0001;
      if (this.ignition) {
        // an S-curve over 7 s: it starts barely moving, swells, and settles (no jump anywhere)
        const k = reducedMotion ? 1 : Math.min(1, this.openT / 7);
        sc = this.ignition.from + (1 - this.ignition.from) * THREE.MathUtils.smootherstep(k, 0, 1);
      }
      lf.group.scale.setScalar(sc);
      if (lf.group.parent === this.scene) { lf.update(t); lf.light.intensity *= sc; } // (until the camp takes it over)
      if (sc >= 1 && this.ignition) { lf.group.scale.setScalar(1); this.loaderFire = null; }
    }
    // (the opening's clock: frame time, capped, so after a stall it carries on from where it was)
    if (this.ignition) this.openT += dt;
    // the darkness lifts as the fire takes hold: slowly at first, the pit's stones, then the camp
    if (this.ignition && this.dark.value < 1) {
      // eased in what the eye sees: the pass works on linear light, so the eased value is raised
      // to ~2.2 (else the camp would brighten fast at first and then crawl)
      const k = reducedMotion ? 1 : Math.min(1, Math.max(0, (this.openT - 0.6) / 9));
      this.revealE = THREE.MathUtils.smoothstep(k, 0, 1);
      this.dark.value = k >= 1 ? 1 : Math.pow(this.revealE, 2.2);
      if (this.dark.value >= 1) { // (the opening is over: one pass draws everything again, as before)
        this.darkPasses.forEach((p) => (p.enabled = false));
        (this.renderPass as LayerPass).mask = 0xffffffff;
      }
    }
    // the camera draws back from the fire to the whole camp (after the first flames)
    if (this.ignition && this.closeUp > 0) {
      const k = reducedMotion ? 1 : Math.min(1, Math.max(0, (this.openT - 1.6) / 8.5));
      this.closeUp = 1 - THREE.MathUtils.smootherstep(k, 0, 1);
    }
    if (this.ignition && this.closeUp <= 0 && this.dark.value >= 1) this.openingResolve();
    for (const b of this.sparks) b.age.value += dt;
    this.sparks = this.sparks.filter((b) => {
      if (!b.done) return true;
      this.scene.remove(b.points); b.dispose(); return false;
    });
    // numerals shine up gradually with the loading (never faster than a slow breath)
    const glowTo = reducedMotion ? 1 : Math.min(1, loaded / 18) * (this.loadK >= 1 ? 1 : 0.6);
    this.glowIn += (glowTo - this.glowIn) * Math.min(1, dt * 0.8);
    this.glow += (this.glowIn - this.glow) * Math.min(1, dt * 0.8);
    if (glowTo >= 1 && this.glow > 0.998) this.glow = this.glowIn = 1;
    for (const s of this.stations) {
      // only animate what can be seen
      const dist = this.rig.z - s.z;
      this.setDrawn(s.group, dist > -6 && dist < 30);
      if (dist > -2 && dist < 26) s.comp?.update(dt * m, t * m);
      if (s.burst && s.burst.value >= 0) s.burst.value += dt;
      if ((dist < -4 || dist > 40) && s !== this.stations[this.index]) this.rebury(s);
      // glyph: fades in from the fog, and dissolves as the camera passes through it
      const far = 1 - THREE.MathUtils.smoothstep(dist, 13, 24);
      const near = THREE.MathUtils.smoothstep(dist, 1.5, 6);
      if (s.glyph) {
        // wake slowly at the current station (about 6 s); fall back to near-dark when left behind
        const want = s === this.stations[this.index] ? 1 : 0;
        s.shine = THREE.MathUtils.clamp((s.shine ?? 0) + (want ? dt / 6 : -dt / 3) * (reducedMotion ? 60 : 1), 0, 1);
        const e = THREE.MathUtils.smoothstep(s.shine, 0, 1); // (gentler in the middle than smootherstep)
        if (s.shine > 0 && s.shine < 1) this.easing = true;
        // eased as the eye sees it (light adds up linearly, the eye does not: raised to ~1.8, the
        // numeral brightens evenly instead of jumping up at first and then crawling)
        const ev = Math.pow(e, 1.8);
        // dim while the desert loads; once everything is in, the full shine (both eased, never a jump)
        s.glyph.material.opacity = far * near * (0.35 + 0.65 * this.glow) * (0.07 + 0.93 * ev);
        s.glyph.material.color.setScalar(0.4 + 0.58 * ev * this.glow);  // the shine comes after it shows
        s.glyph.visible = s.glyph.material.opacity > 0.001;
      }
    }
    this.passages.forEach((p) => {
      const dist = this.rig.z - p.group.position.z;
      this.setDrawn(p.group, dist > -16 && dist < 30);
      p.update(dt * m, t * m);
    });
    // Feed the light sources (numerals, fires) to the sand/dust shaders.
    let k = 0;
    const wp = new THREE.Vector3();
    let bestVis = 0;
    for (const s of this.stations) {
      const vis = s.glyph ? s.glyph.material.opacity : 1;
      // (never toggle .visible on lights: that recompiles every shader and stutters)
      if (s.light && s.glyph) {
        if (vis > bestVis) { bestVis = vis; s.light.getWorldPosition(this.glyphTo); this.glyphWant = 4.8 * vis * vis * this.glow; } // (its light comes last, softly)
        if (k < MAX_LIGHTS) this.lights.value[k++].set(...s.light.getWorldPosition(wp).toArray(), 0.55 * vis);
      }
      const fire = s.comp?.light;
      if (fire) {
        // (a station's fire comes up with its scene, eased as the eye sees it)
        const r = fire === lf?.light ? lf.group.scale.x : Math.pow(THREE.MathUtils.smoothstep(s.reveal.value, 0.3, 1), 1.6);
        if (s.reveal.value > 0 && s.reveal.value < 1) this.easing = true;
        // (the fire was set this frame by its own flicker; in the opening its light on the camp
        //  rises with the reveal: lit too soon, a face or the brass would float in the dark)
        fire.intensity *= r * (0.15 + 0.85 * this.revealE);
        if (k < MAX_LIGHTS) this.lights.value[k++].set(...fire.getWorldPosition(wp).toArray(), 0.07 * fire.intensity);
      }
    }
    if (lf && lf.group.parent === this.scene && k < MAX_LIGHTS) { this.lights.value[k++].set(...lf.light.getWorldPosition(wp).toArray(), 0.07 * lf.light.intensity); }
    // the numeral's light glides from one numeral to the next (it never jumps across the sand)
    if (!bestVis) this.glyphWant = 0;
    const gk = Math.min(1, dt * 3);
    if (this.glyphLight.intensity < 0.01) this.glyphLight.position.copy(this.glyphTo); // (dark: just move it)
    else this.glyphLight.position.lerp(this.glyphTo, gk);
    this.glyphLight.intensity += (this.glyphWant - this.glyphLight.intensity) * gk;
    if (Math.abs(this.glyphWant - this.glyphLight.intensity) > 0.02 || this.glyphLight.position.distanceToSquared(this.glyphTo) > 1e-4) this.easing = true;
    for (; k < MAX_LIGHTS; k++) this.lights.value[k].set(0, -100, 0, 0);
    this.caravan?.update(dt * m);
    this.marks.update(t);
    this.atmos.forEach((a) => a.update(t * m, this.camera.position));
    const tx = this.rig.x + this.mouse.x * 0.6 * m, ty = CAM_Y + this.rig.lift * 4.6 - this.mouse.y * 0.25 * m;
    this.camera.position.x += (tx - this.camera.position.x) * 0.05;
    this.camera.position.y += (ty - this.camera.position.y) * (this.rig.lift > 0.01 ? 0.25 : 0.05);
    this.camera.position.z = this.rig.z;
    this.look.set(this.camera.position.x * 0.6 + this.rig.x * 0.4, 1.15 + this.rig.lift * 1.2, this.rig.z - CAM_D);
    // Play: walk up to the doorway (a gentle step rhythm), looking in through it
    const door = this.stations[this.index]?.comp?.door;
    if (this.walk.k > 0 && door) {
      const st = this.stations[this.index];
      const dp = door.pos.clone().applyMatrix4(st.group.matrixWorld);
      const e = this.walk.k;
      const to = dp.clone().addScaledVector(door.dir, 0.75).setY(Math.min(1.45, door.pos.y + door.height * 0.15));
      this.camera.position.lerpVectors(this.walkFrom.pos, to, e);
      this.camera.position.y += Math.abs(Math.sin(e * Math.PI * 5)) * 0.03 * (1 - e) * m;
      const inLook = dp.clone().addScaledVector(door.dir, -3).setY(to.y);
      this.look.lerpVectors(this.walkFrom.look, inLook, e);
      // the door carpet swings open as we come close
      door.open(THREE.MathUtils.smoothstep(e, 0.45, 0.85));
    }
    // the opening close-up of the fire pit, blended into the usual view as we draw back
    const cu = this.closeUp;
    if (cu > 0) {
      this.camSaved.copy(this.camera.position);
      const sway = Math.sin(t * 0.4) * 0.03 * m;
      this.camera.position.lerp(PIT_EYE.clone().add(new THREE.Vector3(this.mouse.x * 0.12 * m + sway, -this.mouse.y * 0.05 * m, 0)), cu);
      this.look.lerp(PIT_LOOK, cu);
    }
    this.camera.lookAt(this.look);
    this.composer.render();
    if (cu > 0) this.camera.position.copy(this.camSaved); // (the usual camera keeps its own easing underneath)
    this.raf = requestAnimationFrame(this.frame);
  };

  /** Inside: seated across the low table; the table sits left of the task card (or above it on a phone). */
  private frameRoom(t: number, m: number, dt: number) {
    const r = this.room!;
    r.update(t, dt || 1 / 60);
    if (this.camera.fov !== 44) { this.camera.fov = 44; this.camera.updateProjectionMatrix(); } // a wider eye for a room
    const k = this.settle.k;
    const portrait = this.camera.aspect < 1;
    // where the camera wants to be: on the cushion across the table, or close over a dish
    const pos = r.seat.clone(), look = r.table.clone();
    if (portrait) pos.set(0, 1.45, 2.4);
    const dish = this.focusId ? r.dishPos(this.focusId) : null;
    if (dish) {
      pos.copy(dish).add(new THREE.Vector3(0.05, this.focusId === 'food-coffee' ? 0.6 : 0.48, this.focusId === 'food-coffee' ? 0.85 : 0.62));
      look.copy(dish).setY(dish.y + 0.04);
    }
    // stepping in: from the doorway behind, down onto the cushion
    if (!dish) { pos.z += (1 - k) * 1.4; pos.y += (1 - k) * 0.35; }
    // the thing looked at sits in the left part of the screen, beside the text (or above it on a phone)
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * pos.distanceTo(look);
    if (portrait || r.layout === 'bottom') look.y -= half * (portrait ? 0.5 : 0.42);
    else look.x += half * this.camera.aspect * (dish ? 0.46 : 0.42) * (r.layout === 'left' ? -1 : 1);
    // glide (a close-up is reached smoothly, and the way back too)
    if (this.camFresh || k < 1) { this.camPos.copy(pos); this.camLook.copy(look); this.camFresh = k >= 1 ? false : this.camFresh; }
    else {
      const a = 1 - Math.exp(-(dt || 1 / 60) * 2.6);
      this.camPos.lerp(pos, a); this.camLook.lerp(look, a);
    }
    const seat = this.camPos.clone();
    seat.x += this.mouse.x * (dish ? 0.06 : 0.18) * m + Math.sin(t * 0.21) * 0.02 * m;
    seat.y += -this.mouse.y * (dish ? 0.03 : 0.08) * m + Math.sin(t * 0.33) * 0.012 * m;
    this.camera.position.copy(seat);
    const view = this.camLook.clone();
    // turn the head (drag): rotate the view direction around the seat
    if (this.yaw || this.pitch) {
      const d = view.sub(seat);
      const len = d.length();
      const yaw0 = Math.atan2(d.x, -d.z), pitch0 = Math.asin(d.y / len);
      // looking away from the table the head comes up to level, so the door and windows are in view
      const yw = yaw0 + this.yaw, pt = THREE.MathUtils.clamp(pitch0 * (Math.cos(this.yaw) + 1) / 2 + 0.06 * (1 - Math.cos(this.yaw)) + this.pitch, -1.2, 1.2);
      view.set(Math.sin(yw) * Math.cos(pt), Math.sin(pt), -Math.cos(yw) * Math.cos(pt)).multiplyScalar(len).add(seat);
    }
    this.camera.lookAt(view);
    this.composer.render();
    this.raf = requestAnimationFrame(this.frame);
  }

  start() { if (this.running) return; this.running = true; this.clock.reset(); this.frame(); }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }
}

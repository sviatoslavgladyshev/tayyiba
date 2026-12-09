// Inside the house: a majlis room lit by a hanging lantern. Floor cushions along the
// walls, a Sadu-woven rug, and a low table set for guests: pomegranates on a
// carved plate, a bowl, the dallah and cups. Play walks the camera in here; the task
// card stands beside the table.
// Props: Poly Haven (CC0). Walls, floor: Poly Haven textures (CC0). Rug, cushion
// weave and window lattice are drawn here.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as food from './food3d';

import plasterCol from '../assets/textures/room/clay_plaster_diff.jpg?url';
import plasterNor from '../assets/textures/room/clay_plaster_nor_gl.jpg?url';
import plasterRgh from '../assets/textures/room/clay_plaster_rough.jpg?url';
import floorCol from '../assets/textures/room/clay_floor_001_diff.jpg?url';
import floorNor from '../assets/textures/room/clay_floor_001_nor_gl.jpg?url';
import floorRgh from '../assets/textures/room/clay_floor_001_rough.jpg?url';

/** Each step has its own inside: a majlis room, a goat-hair tent, an open courtyard. */
export type RoomKind = 'house' | 'tent' | 'court';
export type TentCloth = 'bedouin' | 'canvas';
export interface RoomOptions {
  kind: RoomKind;
  /** cushion colours: seat cloth base and back cushions */
  palette: { seat: string; back: string };
  /** where the page stands beside the scene: the camera keeps the table clear of it */
  layout: 'right' | 'left' | 'bottom';
  /** what is on the table (word ids), and how it is served: a long low table or a brass tray on the floor */
  dishes?: string[];
  serve?: 'table' | 'tray';
  /** a tent's cloth: matches the tent outside */
  cloth?: TentCloth;
}
export const INTERIORS: Record<string, RoomOptions> = {
  'house-red': { kind: 'house', palette: { seat: '#6e1915', back: '#5c1512' }, layout: 'right' },
  'house-blue': { kind: 'house', palette: { seat: '#1c3550', back: '#162a40' }, layout: 'right',
    dishes: ['food-meat', 'food-chicken', 'food-fish', 'food-vegetables', 'food-soup', 'food-salad'] },        // lunch
  tent: { kind: 'tent', cloth: 'bedouin', palette: { seat: '#6e1915', back: '#1b1513' }, layout: 'left', serve: 'tray',
    dishes: ['food-coffee', 'food-sweets', 'food-fruit', 'food-mango-juice'] },                                // welcoming a guest
  court: { kind: 'court', palette: { seat: '#2c4a3a', back: '#22382c' }, layout: 'bottom',
    dishes: ['food-fruit', 'food-mango-juice', 'food-salad', 'food-hummus', 'food-tabbouleh'] },              // a light supper outdoors
  'tent-gold': { kind: 'tent', cloth: 'canvas', palette: { seat: '#7a5a1c', back: '#3a2a10' }, layout: 'right', serve: 'tray',
    dishes: ['food-meat', 'food-chicken', 'food-fish', 'food-hummus', 'food-tabbouleh', 'food-sweets', 'food-coffee'] }, // the feast
};

export interface RoomProps {
  table: THREE.Object3D; lantern: THREE.Object3D; pillows: THREE.Object3D; pot: THREE.Object3D;
  goblets: THREE.Object3D; plate: THREE.Object3D; pomegranate: THREE.Object3D;
  dallah: THREE.Object3D;
  dallahPot: THREE.Object3D;
  /** the tents as they stand in the desert: inside a tent you sit in the very same one */
  tent: THREE.Object3D; majlis: THREE.Object3D; // the dallah alone (its cup cut away), to pour from
  diya: THREE.Object3D; // a small brass lantern
}

const W = 5.6, D = 5.0, H = 3.0; // the room: x ∈ ±W/2; the back wall at z = -D/2
const FRONT = 3.6;                 // the front wall (with the door we came in by), behind the seat
const L = FRONT + D / 2, ZC = (FRONT - D / 2) / 2; // the room's length and its centre in z
const DOOR = { x: 0.9, w: 1.15, h: 2.15 };         // the doorway in the front wall

/** Scale an object to a height and stand it on y = 0, centred. */
/** Take out of a model whatever stands in a column (radius r, below ymax) around x, z: the space
 *  over the table is kept clear. Geometry is copied first: the same model stands outside untouched. */
function clearAround(root: THREE.Object3D, x: number, z: number, r: number, ymax: number) {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.index ? m.geometry.clone() : m.geometry.clone().toNonIndexed();
    const pos = g.attributes.position as THREE.BufferAttribute;
    const idx = g.index ? (g.index.array as ArrayLike<number>) : Array.from({ length: pos.count }, (_, i) => i);
    // a pole: upright triangles, all within the column, reaching down below ymax (the roof above stays)
    const P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = new THREE.Vector3(), e = new THREE.Vector3();
    const keep: number[] = [];
    let cut = 0;
    for (let t = 0; t < idx.length; t += 3) {
      for (let k = 0; k < 3; k++) P[k].fromBufferAttribute(pos, idx[t + k]).applyMatrix4(m.matrixWorld);
      const within = P.every((q) => Math.hypot(q.x - x, q.z - z) < r);
      const low = Math.min(P[0].y, P[1].y, P[2].y) < ymax;
      n.subVectors(P[1], P[0]).cross(e.subVectors(P[2], P[0])).normalize();
      const tall = Math.max(P[0].y, P[1].y, P[2].y) - Math.min(P[0].y, P[1].y, P[2].y) > 0.6; // a pole's long strips (not a cushion's small faces)
      if (within && low && tall && Math.abs(n.y) < 0.6) { cut++; continue; }
      keep.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    if (!cut) return;
    g.setIndex(keep);
    m.geometry = g;
  });
}

function fit(src: THREE.Object3D, h: number) {
  const o = src.clone();
  const g = new THREE.Group(); g.add(o);
  let b = new THREE.Box3().setFromObject(g, true);
  o.scale.multiplyScalar(h / (b.max.y - b.min.y));
  g.updateMatrixWorld(true);
  b = new THREE.Box3().setFromObject(g, true);
  const c = b.getCenter(new THREE.Vector3());
  o.position.sub(new THREE.Vector3(c.x, b.min.y, c.z));
  return g;
}

function canvas(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Al Sadu: the Bedouin weave of the Gulf, red and black bands of triangles and diamonds on white. */
function sadu(w = 1024, h = 640) {
  return canvas(w, h, (x) => {
    x.fillStyle = '#7d1c17'; x.fillRect(0, 0, w, h);
    const band = (y: number, bh: number, fg: string, bg: string, kind: number) => {
      x.fillStyle = bg; x.fillRect(0, y, w, bh);
      x.fillStyle = fg;
      const n = Math.round(w / bh) * (kind === 2 ? 2 : 1), s = w / n;
      for (let i = 0; i < n; i++) {
        const x0 = i * s;
        x.beginPath();
        if (kind === 0) { x.moveTo(x0, y + bh); x.lineTo(x0 + s / 2, y); x.lineTo(x0 + s, y + bh); }            // teeth
        else if (kind === 1) { x.moveTo(x0 + s / 2, y + 2); x.lineTo(x0 + s - 2, y + bh / 2); x.lineTo(x0 + s / 2, y + bh - 2); x.lineTo(x0 + 2, y + bh / 2); } // diamonds
        else { x.rect(x0 + s * 0.25, y + bh * 0.3, s * 0.5, bh * 0.4); }                                       // dashes
        x.fill();
      }
    };
    const stripes = (y: number) => { ['#e9dfcc', '#1b1513', '#e9dfcc'].forEach((c, k) => { x.fillStyle = c; x.fillRect(0, y + k * 6, w, 6); }); };
    stripes(40); band(58, 46, '#1b1513', '#e9dfcc', 0); stripes(104);
    band(160, 70, '#e9dfcc', '#1b1513', 1); band(230, 30, '#c9a254', '#7d1c17', 2);
    band(260, 120, '#7d1c17', '#e9dfcc', 1);
    band(380, 30, '#c9a254', '#7d1c17', 2); band(410, 70, '#e9dfcc', '#1b1513', 1);
    stripes(h - 122); band(h - 104, 46, '#1b1513', '#e9dfcc', 0); stripes(h - 58);
    // a little irregularity, like handwoven wool
    for (let i = 0; i < 6000; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
  });
}

/** The cushion cloth: deep red with a narrow woven band. */
function cushionCloth(base: string) {
  return canvas(512, 256, (x) => {
    x.fillStyle = base; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#1b1513'; x.fillRect(0, 96, 512, 64);
    x.fillStyle = '#d9c7a4';
    for (let i = 0; i < 16; i++) { x.beginPath(); x.moveTo(i * 32, 156); x.lineTo(i * 32 + 16, 100); x.lineTo(i * 32 + 32, 156); x.fill(); }
    x.fillStyle = '#c9a254'; x.fillRect(0, 88, 512, 4); x.fillRect(0, 164, 512, 4);
    for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.1})`; x.fillRect(Math.random() * 512, Math.random() * 256, 2, 1); }
  });
}

/** Bait al-sha'ar, the house of hair: black-brown goat-hair cloth with pale woven stripes. */
/** The tent's cloth, the same as the tent seen from outside: the Bedouin tent's dark goat hair with
 *  cream stripes and a terracotta band, or the majlis tent's pale canvas with its seams. */
function tentCloth(w: number, shape = false, roof = false, style: TentCloth = 'bedouin') {
  const t = canvas(512, 512, (x) => {
    if (style === 'canvas') {
      x.fillStyle = '#b8a991'; x.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '80,64,44' : '235,225,205'},${Math.random() * 0.12})`; x.fillRect(Math.random() * 512, Math.random() * 512, 2, 1); }
      x.fillStyle = 'rgba(90,72,50,0.35)';
      if (!roof) for (const y of [0, 256]) x.fillRect(0, y, 512, 3);       // seams between the widths of canvas
      else for (const y of [0, 170, 340]) x.fillRect(0, y, 512, 3);
      for (const xx of [0, 256]) x.fillRect(xx, 0, 2, 512);
      if (!roof) { x.fillStyle = '#8a6a3a'; x.fillRect(0, 488, 512, 24); }  // a woven border at the bottom
      return;
    }
    x.fillStyle = '#231a14'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '90,70,55'},${Math.random() * 0.25})`; x.fillRect(Math.random() * 512, Math.random() * 512, 1, 3); }
    if (!roof) {
      x.fillStyle = '#9e4e40'; x.fillRect(0, 0, 512, 34);                    // the terracotta band along the top, as outside
      x.fillStyle = '#cdbb9a'; for (const y of [120, 136, 360]) x.fillRect(0, y, 512, 6);
    } else { x.fillStyle = 'rgba(205,187,154,0.6)'; for (const y of [60, 250, 440]) x.fillRect(0, y, 512, 5); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (shape) t.repeat.set(1 / 1.5, 1 / 1.5); else t.repeat.set(w / 1.5, roof ? 3 : H / 1.5);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 1, side: THREE.DoubleSide });
}

/** The night outside: deep blue-black with stars, a little lighter at the horizon. */
let stars: THREE.Texture | null = null;
function starSky() {
  return stars ??= canvas(1024, 512, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#050914'); g.addColorStop(0.6, '#142038'); g.addColorStop(1, '#3a4058');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 900; i++) {
      const r = Math.random() ** 6 * 1.8 + 0.3;
      x.fillStyle = `rgba(255,${235 + Math.random() * 20},${215 + Math.random() * 40},${0.4 + Math.random() * 0.6})`;
      x.beginPath(); x.arc(Math.random() * 1024, Math.random() * 470, r, 0, Math.PI * 2); x.fill();
    }
  });
}

/** A mashrabiya lattice for the window (alpha: the wood). */
function lattice() {
  return canvas(256, 256, (x) => {
    x.clearRect(0, 0, 256, 256);
    x.strokeStyle = '#fff'; x.lineWidth = 9;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
      const cx = i * 64, cy = j * 64;
      x.beginPath(); x.arc(cx, cy, 22, 0, Math.PI * 2); x.stroke();
      x.save(); x.translate(cx + 32, cy + 32); x.rotate(Math.PI / 4); x.strokeRect(-14, -14, 28, 28); x.restore();
    }
    x.lineWidth = 6;
    for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32, 256); x.moveTo(0, i * 32); x.lineTo(256, i * 32); x.stroke(); }
  });
}

/** An arch outline: rectangle with a round top, as a THREE.Shape centred on x = 0, bottom at y = 0. */
function archShape(w: number, h: number) {
  const s = new THREE.Shape(), r = w / 2;
  s.moveTo(-r, 0); s.lineTo(-r, h - r); s.absarc(0, h - r, r, Math.PI, 0, true); s.lineTo(r, 0); s.lineTo(-r, 0);
  return s;
}

/** A soft warm ring of light, laid on the table under a dish when it is chosen. */
let halo: THREE.Texture | null = null;
function haloTexture() {
  return halo ??= canvas(128, 128, (x) => {
    const g = x.createRadialGradient(64, 64, 20, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,200,120,0)'); g.addColorStop(0.55, 'rgba(255,190,110,0.85)'); g.addColorStop(0.72, 'rgba(255,170,90,0.35)'); g.addColorStop(1, 'rgba(255,170,90,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  });
}

const china = () => new THREE.MeshPhysicalMaterial({ color: '#f2ede4', roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.2, side: THREE.DoubleSide });
const gold = () => new THREE.MeshStandardMaterial({ color: '#d4a85a', metalness: 1, roughness: 0.3 });

/** A date: an elongated, wrinkled drop, glossy dark brown. */
let dateGeo: THREE.BufferGeometry | null = null;
function dateGeometry() {
  if (dateGeo) return dateGeo;
  const g = new THREE.SphereGeometry(1, 20, 14);
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const wr = 1 + 0.05 * Math.sin(v.y * 9 + v.x * 5) * Math.sin(v.z * 11);  // wrinkles
    v.set(v.x * 0.011 * wr, v.y * 0.021 * (v.y > 0 ? 0.92 : 1), v.z * 0.011 * wr);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return (dateGeo = g);
}

/** A finjan: the small handleless cup for Arabic coffee, with a gold band. */
function finjan() {
  const g = new THREE.Group();
  const s = 0.03;
  const pts = [[0, 0], [0.55, 0], [0.6, 0.08], [0.75, 0.5], [0.95, 1.1], [1, 1.3], [0.93, 1.3], [0.88, 1.1], [0.7, 0.5], [0, 0.5]];
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x * s, y * s)), 24), china()));
  const band = new THREE.Mesh(new THREE.TorusGeometry(s * 0.99, s * 0.06, 6, 24), gold());
  band.rotation.x = Math.PI / 2; band.position.y = s * 1.25; g.add(band);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(s * 0.86, 20), new THREE.MeshStandardMaterial({ color: '#8a6a2a', roughness: 0.2 }));
  coffee.rotation.x = -Math.PI / 2; coffee.position.y = s * 0.75; coffee.scale.setScalar(0.87); coffee.name = 'coffee'; g.add(coffee); // (a third of the cup)
  return g;
}

/** A tall glass of mango juice. */
function juice() {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.16, 28, 1, true), new THREE.MeshPhysicalMaterial({
    // (clear glass without 'transmission': that would draw the whole room a second time, every frame)
    color: '#ffffff', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false,
  }));
  glass.position.y = 0.08;
  const drink = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.034, 0.13, 28), new THREE.MeshStandardMaterial({ color: '#f5a524', roughness: 0.35, emissive: '#7a3a00', emissiveIntensity: 0.25 }));
  drink.position.y = 0.067;
  const slice = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 20, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: '#ffb52e', roughness: 0.5 }));
  slice.rotation.z = Math.PI / 2; slice.position.set(0.04, 0.16, 0);
  g.add(drink, glass, slice);
  return g;
}

export class Room {
  readonly scene = new THREE.Scene();
  /** Where the camera sits (on a cushion, across the table) and what it looks at. */
  readonly seat = new THREE.Vector3(0.25, 2.0, 2.75);
  /** The dishes on the table, by word id: hover lights them, a click opens their card. */
  readonly dishes: { id: string; obj: THREE.Object3D; halo: THREE.MeshBasicMaterial; hover: number; on: number }[] = [];
  private hovered: string | null = null;
  private carpet!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private carpetMat!: THREE.MeshStandardMaterial;
  private carpetRest!: Float32Array;
  private doorGlow = 0;
  /** Gahwa being poured: the dallah lifts and tilts, a thin stream runs into the first finjan. */
  private top = 0.42;
  private pour?: { pivot: THREE.Group; spoutLocal: THREE.Vector3; cups: { cup: THREE.Object3D; coffee: THREE.Mesh; level: number }[]; stream: THREE.Mesh; t: number; j: number; active: boolean };
  /** The guest's 'enough, thank you': the empty finjan lifted and shaken gently side to side. */
  private shake?: { c: { cup: THREE.Object3D; coffee: THREE.Mesh; level: number }; t: number };
  private selected: string | null = null;
  /** Its textures and buffers are on the GPU (done once, out of sight). */
  uploaded = false;
  readonly table = new THREE.Vector3(0, 0.46, -0.35);
  private lamp: THREE.PointLight;
  private flame: THREE.MeshBasicMaterial;

  readonly layout: RoomOptions['layout'];
  readonly kind: RoomKind;

  constructor(p: RoomProps, renderer: THREE.WebGLRenderer, o: RoomOptions) {
    const s = this.scene;
    this.layout = o.layout; this.kind = o.kind;
    s.background = new THREE.Color('#050403');
    const pm = new THREE.PMREMGenerator(renderer);
    s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.12; // a hint of reflection for the brass; the lantern does the rest
    pm.dispose();

    const tl = new THREE.TextureLoader();
    const tex = (u: string, rx: number, ry: number, srgb = false) => {
      const t = tl.load(u); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };
    const plaster = (rx: number, ry: number) => new THREE.MeshStandardMaterial({
      map: tex(plasterCol, rx, ry, true), normalMap: tex(plasterNor, rx, ry), roughnessMap: tex(plasterRgh, rx, ry),
      color: '#d8b68e', normalScale: new THREE.Vector2(0.8, 0.8),
    });

    // floor and walls
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, L), new THREE.MeshStandardMaterial({
      map: tex(floorCol, 2.4, 2.6, true), normalMap: tex(floorNor, 2.4, 2.6), roughnessMap: tex(floorRgh, 2.4, 2.6), color: '#b39070',
    }));
    floor.rotation.x = -Math.PI / 2; floor.position.z = ZC;
    s.add(floor);
    const wall = (w: number, x: number, z: number, ry: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), o.kind === 'tent' ? tentCloth(w, false, false, o.cloth) : plaster(w / 2.2, H / 2.2));
      m.position.set(x, H / 2, z); m.rotation.y = ry; s.add(m); return m;
    };
    const walls = [wall(W, 0, -D / 2, 0), wall(L, -W / 2, ZC, Math.PI / 2), wall(L, W / 2, ZC, -Math.PI / 2)];
    // the front wall, with the arched doorway we came in through
    const front = new THREE.Shape();
    front.moveTo(-W / 2, 0); front.lineTo(W / 2, 0); front.lineTo(W / 2, H); front.lineTo(-W / 2, H); front.lineTo(-W / 2, 0);
    const holePath = new THREE.Path(archShape(DOOR.w, DOOR.h).getPoints(24).map((p) => new THREE.Vector2(p.x + DOOR.x, p.y)));
    front.holes.push(holePath);
    const fw = new THREE.Mesh(new THREE.ShapeGeometry(front, 24), o.kind === 'tent' ? tentCloth(1, true, false, o.cloth) : plaster(1 / 2.2, 1 / 2.2));
    fw.position.set(0, 0, FRONT); fw.rotation.y = Math.PI; s.add(fw);
    // the wall's thickness around the doorway, so the opening looks real
    // (an extruded arch: group 0 is its two caps, hidden; group 1 its sides, seen from inside)
    const reveal = new THREE.Mesh(new THREE.ExtrudeGeometry(archShape(DOOR.w, DOOR.h), { depth: 0.45, bevelEnabled: false, curveSegments: 24 }),
      [new THREE.MeshBasicMaterial({ visible: false }), new THREE.MeshStandardMaterial({ color: '#a88560', roughness: 1, side: THREE.BackSide })]);
    reveal.position.set(-DOOR.x, 0, FRONT + 0.45); reveal.rotation.y = Math.PI; s.add(reveal);
    // outside the door: the desert at night (sand, sky with stars), and the carpet tied back
    const outside = new THREE.Group();
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), new THREE.MeshBasicMaterial({ map: starSky(), toneMapped: false }));
    sky.position.set(0, 3, 4.5);  sky.rotation.y = Math.PI;
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), new THREE.MeshStandardMaterial({ color: '#5a4936', roughness: 1, emissive: '#2a2230', emissiveIntensity: 0.6 }));
    sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0.01, 2.6);
    outside.add(sky, sand);
    outside.position.set(-DOOR.x, 0, FRONT);
    s.add(outside);
    // the door carpet, let down behind us: a soft Sadu weave hanging in the arch. Click it to step outside.
    const ct = canvas(256, 512, (x) => {
      x.beginPath(); x.moveTo(0, 512); x.lineTo(0, 128); x.arc(128, 128, 128, Math.PI, 0); x.lineTo(256, 512); x.clip();
      x.drawImage(sadu(256, 512).image as HTMLCanvasElement, 0, 0);
    });
    const cg = new THREE.PlaneGeometry(DOOR.w, DOOR.h, 20, 24);
    cg.translate(0, DOOR.h / 2, 0);
    this.carpetRest = (cg.attributes.position.array as Float32Array).slice();
    this.carpetMat = new THREE.MeshStandardMaterial({ map: ct, alphaTest: 0.5, roughness: 1, side: THREE.DoubleSide, emissive: new THREE.Color('#ffb070'), emissiveMap: ct, emissiveIntensity: 0 });
    this.carpet = new THREE.Mesh(cg, this.carpetMat);
    this.carpet.position.set(-DOOR.x, 0, FRONT - 0.05); this.carpet.rotation.y = Math.PI;
    this.carpet.userData.door = true;
    s.add(this.carpet);
    // a tent has no walls or door of its own here: it is the tent model itself, open to the night
    if (o.kind === 'tent') [...walls, fw, reveal, outside, this.carpet, floor].forEach((m) => (m.visible = false));

    if (o.kind === 'house') {
      // ceiling: palm-rib mats over dark wooden beams (as in old Gulf houses)
      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, L), new THREE.MeshStandardMaterial({ color: '#3a2a1c', roughness: 0.95 }));
      ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, ZC); s.add(ceil);
      const beamMat = new THREE.MeshStandardMaterial({ color: '#2a1c12', roughness: 0.8 });
      const beamGeo = new THREE.CylinderGeometry(0.07, 0.08, W, 10); beamGeo.rotateZ(Math.PI / 2);
      for (let z = -D / 2 + 0.3; z < FRONT; z += 0.55) { const b = new THREE.Mesh(beamGeo, beamMat); b.position.set(0, H - 0.08, z); s.add(b); }

    } else if (o.kind === 'tent') {
      // the same tent that stands outside (the Bedouin tent, or the majlis canvas), around the seating
      const canvasTent = o.cloth === 'canvas';
      const model = fit(canvasTent ? p.majlis : p.tent, canvasTent ? 3.1 : 3.5);
      model.position.set(0, 0, ZC);
      s.add(model);
      clearAround(model, this.table.x, this.table.z, 1.0, 2.3); // no tent pole through the tray
      // and around it the desert at night: sand to the horizon, the sky full of stars
      s.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ map: starSky(), side: THREE.BackSide, toneMapped: false })));
      const ground = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshStandardMaterial({
        map: tex(floorCol, 24, 24, true), color: '#7a6248', roughness: 1, emissive: '#1a1420', emissiveIntensity: 0.5,
      }));
      ground.rotation.x = -Math.PI / 2; ground.position.y = -0.004;
      s.add(ground);
    } else {
      // the courtyard: open to the night sky
      const dome = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ map: starSky(), side: THREE.BackSide, toneMapped: false }));
      s.add(dome);
      // warm light along the walls (no lantern objects: the sofas run along these walls)
      for (const [x, z] of [[-W / 2 + 0.5, 0.5], [W / 2 - 0.5, 0.8]]) { const pl = new THREE.PointLight('#ffae5c', 2.2, 0, 1.8); pl.position.set(x, 0.5, z); s.add(pl); }
    }

    if (o.kind !== 'tent') {
    // two arched niches in the back wall, and an arched window with a lattice on the left wall
    const nicheMat = new THREE.MeshStandardMaterial({ color: '#5b4330', roughness: 1 });
    for (const x of [-1.7, 1.7]) {
      const n = new THREE.Mesh(new THREE.ShapeGeometry(archShape(0.7, 1.15), 24), nicheMat);
      n.position.set(x, 1.15, -D / 2 + 0.005); s.add(n);
    }
    // arched windows with a mashrabiya lattice, one in each side wall; the night beyond
    const latticeTex = lattice(); latticeTex.wrapS = latticeTex.wrapT = THREE.RepeatWrapping;
    const nightTex = starSky();
    const window_ = (x: number, z: number, ry: number) => {
      const win = new THREE.Group();
      const shape = archShape(1.1, 1.6);
      const night = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), new THREE.MeshBasicMaterial({ map: nightTex, toneMapped: false }));
      const nuv = night.geometry.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < nuv.count; i++) nuv.setXY(i, nuv.getX(i) * 0.3 + 0.5, nuv.getY(i) * 0.3 + 0.3);
      const lat = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), new THREE.MeshStandardMaterial({ color: '#3b2618', alphaMap: latticeTex, alphaTest: 0.5, roughness: 0.8 }));
      // ShapeGeometry UVs are in shape units: scale them so the lattice repeats a few times
      const uv = lat.geometry.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3.2, uv.getY(i) * 3.2);
      lat.position.z = 0.01;
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.06, 0.16), new THREE.MeshStandardMaterial({ color: '#a88560', roughness: 1 }));
      sill.position.set(0, -0.03, 0.08);
      win.add(night, lat, sill);
      win.position.set(x, 0.95, z); win.rotation.y = ry;
      s.add(win);
      // moonlight through the lattice, a pale patch on the floor
      const patch = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.6), new THREE.MeshBasicMaterial({ map: latticeTex, transparent: true, opacity: 0.05, color: '#c8d2ff', blending: THREE.AdditiveBlending, depthWrite: false }));
      patch.rotation.x = -Math.PI / 2; patch.position.set(x + Math.sign(-x) * 0.9, 0.008, z); s.add(patch);
    };
    if (o.kind === 'house') {
      window_(-W / 2 + 0.005, -0.2, Math.PI / 2);
      window_(W / 2 - 0.005, 1.9, -Math.PI / 2);
    }
    } else {
      // woven Sadu strips hung on the tent walls
      const band = sadu(1024, 256);
      for (const [x, z, ry, w] of [[0, -D / 2 + 0.02, 0, W - 0.4], [-W / 2 + 0.02, ZC, Math.PI / 2, L - 0.6], [W / 2 - 0.02, ZC, -Math.PI / 2, L - 0.6]] as const) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.5), new THREE.MeshStandardMaterial({ map: band, roughness: 1 }));
        m.position.set(x, 1.55, z); m.rotation.y = ry; s.add(m);
      }
    }

    // the rug under the table
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.5), new THREE.MeshStandardMaterial({ map: sadu(), roughness: 1 }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.006, -0.35); s.add(rug);

    // majlis: floor cushions along the back and side walls
    const cloth = cushionCloth(o.palette.seat); cloth.wrapS = THREE.RepeatWrapping;
    const seatMat = new THREE.MeshStandardMaterial({ map: cloth, roughness: 0.92 });
    const backMat = new THREE.MeshStandardMaterial({ color: o.palette.back, roughness: 0.95 });
    const run = (len: number, x: number, z: number, ry: number) => {
      const g = new THREE.Group();
      const seat = new THREE.Mesh(new RoundedBoxGeometry(len, 0.2, 0.72, 3, 0.06), seatMat);
      seat.position.set(0, 0.1, 0.36);
      const back = new THREE.Mesh(new RoundedBoxGeometry(len, 0.5, 0.2, 3, 0.08), backMat);
      back.position.set(0, 0.42, 0.1); back.rotation.x = -0.12;
      g.add(seat, back);
      g.position.set(x, 0, z); g.rotation.y = ry;
      s.add(g);
      return g;
    };
    run(W - 0.1, 0, -D / 2 + 0.02, 0);
    run(D - 1.6, -W / 2 + 0.02, 0.4, Math.PI / 2);
    run(D - 1.6, W / 2 - 0.02, 0.4, -Math.PI / 2);
    // patterned pillows leaning on the back cushions (not in a tent: its sloping cloth squeezes them)
    if (o.kind !== 'tent') for (const [x, ry] of [[-1.5, 0.1], [-0.2, -0.05], [1.2, 0.08]] as const) {
      const pw = fit(p.pillows, 0.42); pw.position.set(x, 0.2, -D / 2 + 0.42); pw.rotation.y = ry; s.add(pw);
    }

    // what is served here: every dish of the Collection on a long low table, or a few on a tray
    const ids = o.dishes ?? ['food-coffee', 'food-fruit', 'food-sweets', 'food-mango-juice', 'food-hummus', 'food-tabbouleh',
      'food-meat', 'food-fish', 'food-chicken', 'food-soup', 'food-salad', 'food-vegetables'];
    const tray = o.serve === 'tray';
    let top = 0.42;
    let tableObj: THREE.Object3D | null = null;
    if (tray) {
      // a round brass tray on a low wooden stand, on the rug
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, 0.1, 40), new THREE.MeshStandardMaterial({ color: '#3a2616', roughness: 0.8 }));
      stand.position.set(this.table.x, 0.05, this.table.z); s.add(stand);
      const brass = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.8, 0.025, 64), new THREE.MeshStandardMaterial({ color: '#c99a4a', metalness: 1, roughness: 0.32 }));
      brass.position.set(this.table.x, 0.112, this.table.z); s.add(brass);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.81, 0.014, 8, 64), brass.material); rim.rotation.x = Math.PI / 2;
      rim.position.set(this.table.x, 0.125, this.table.z); s.add(rim);
      top = 0.125;
    } else {
      const big = ids.length > 8;
      const table = fit(p.table, 0.42); table.scale.x *= big ? 3.0 : 2.2; table.scale.z *= big ? 2.0 : 1.5;
      table.position.set(this.table.x, 0, this.table.z); s.add(table);
      tableObj = table;
    }
    this.top = top;
    const on = (o: THREE.Object3D, x: number, z: number, ry = 0) => { o.position.set(this.table.x + x, top, this.table.z + z); o.rotation.y = ry; return o; };
    const dish = (id: string, o: THREE.Object3D, x: number, z: number, r: number) => {
      on(o, x, z);
      o.userData.dish = id;
      const halo = new THREE.Mesh(new THREE.CircleGeometry(r * 1.25, 40), new THREE.MeshBasicMaterial({ map: haloTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      halo.rotation.x = -Math.PI / 2; halo.position.y = 0.004;
      halo.userData.halo = true;
      o.add(halo);
      this.dishes.push({ id, obj: o, halo: halo.material as THREE.MeshBasicMaterial, hover: 0, on: 0 });
      s.add(o);
    };
    const make: Record<string, () => [THREE.Object3D, number]> = {
      'food-coffee': () => {
            const coffee = new THREE.Group();
            // the dallah: turned so its spout points at the first cup (+x), on a pivot so it can tilt and pour
            const dallah = fit(p.dallahPot, 0.3);
        dallah.updateMatrixWorld(true);
        // the spout's tip: the point farthest out on the spout side (opposite the handle), high on the pot
        const spout = new THREE.Vector3(), v = new THREE.Vector3();
        let best = Infinity;
        dallah.traverse((m) => {
          const mesh = m as THREE.Mesh;
          if (!mesh.isMesh) return;
          const pa = mesh.geometry.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < pa.count; i++) {
            v.fromBufferAttribute(pa, i).applyMatrix4(mesh.matrixWorld);
            if (v.y > 0.15 && v.x < best) { best = v.x; spout.copy(v); }
          }
        });
        dallah.rotation.y = Math.atan2(spout.z, spout.x);   // turn the spout towards +x
        const pivot = new THREE.Group(); pivot.add(dallah); coffee.add(pivot);
        const spoutLocal = new THREE.Vector3(Math.hypot(spout.x, spout.z), spout.y, 0);
        const cups = [[0.27, 0.05], [0.2, -0.17], [0.02, 0.24]].map(([x, z]) => {
          const c = finjan(); c.position.set(x, 0, z); coffee.add(c);
          return { cup: c as THREE.Object3D, coffee: c.getObjectByName('coffee') as THREE.Mesh, level: 0 };
        });
        const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0025, 1, 8, 1, true),
          new THREE.MeshStandardMaterial({ color: '#8a5c1a', roughness: 0.15, emissive: '#4a2a08', emissiveIntensity: 0.6, transparent: true, opacity: 0.92 }));
        stream.visible = false; coffee.add(stream);
        this.pour = { pivot, spoutLocal, cups, stream, t: 0, j: 0, active: false };
        return [coffee, 0.18];
      },
      'food-fruit': () => {
            const fruit = new THREE.Group();
            const plate = fit(p.plate, 0.04); plate.scale.multiplyScalar(1.3); fruit.add(plate);
            [[-0.06, -0.04, 0.105, 0.4], [0.05, -0.07, 0.1, 2.1]].forEach(([x, z, hh, ry]) => {
              const f = fit(p.pomegranate, hh); f.position.set(x, 0.022, z); f.rotation.y = ry; fruit.add(f);
            });
        // dates: a little heap of them beside the pomegranates
        const dg = dateGeometry(), dm = new THREE.MeshPhysicalMaterial({ color: '#4a1d0e', roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.35, sheen: 0.3, sheenColor: new THREE.Color('#a0552a') });
        for (let n = 0; n < 9; n++) {
          const dd = new THREE.Mesh(dg, dm);
          const a = n * 2.4, r = 0.035 + (n % 3) * 0.018;
          dd.position.set(0.04 + Math.cos(a) * r, 0.03 + (n > 6 ? 0.018 : 0), 0.06 + Math.sin(a) * r);
          dd.rotation.set(Math.PI / 2 + (n % 2) * 0.2, a, 0.3 * (n % 3));
          fruit.add(dd);
        }
        return [fruit, 0.17];
      },
      'food-sweets': () => [food.sweets(0.15), 0.15],
      'food-mango-juice': () => [juice(), 0.09],
      'food-hummus': () => [food.hummus(0.12), 0.12],
      'food-tabbouleh': () => [food.tabbouleh(0.12), 0.12],
      'food-meat': () => [food.meat(0.17), 0.17],
      'food-fish': () => [food.fish(0.15), 0.15],
      'food-chicken': () => [food.chicken(0.15), 0.15],
      'food-soup': () => [food.soup(0.11), 0.11],
      'food-salad': () => [food.salad(0.13), 0.13],
      'food-vegetables': () => [food.vegetables(0.15), 0.15],
    };
    // where each dish goes: the Collection's long table has its own order; otherwise rows (table) or a ring (tray)
    const COLLECTION: Record<string, [number, number]> = {
      'food-coffee': [-0.72, -0.48], 'food-fruit': [-0.25, -0.5], 'food-sweets': [0.2, -0.5], 'food-mango-juice': [0.6, -0.48],
      'food-hummus': [-0.8, -0.05], 'food-tabbouleh': [-0.4, -0.02], 'food-meat': [0.04, -0.04], 'food-fish': [0.46, -0.04], 'food-chicken': [0.85, -0.02],
      'food-soup': [-0.58, 0.4], 'food-salad': [-0.12, 0.4], 'food-vegetables': [0.36, 0.4],
    };
    ids.forEach((id, k) => {
      const [obj, r] = make[id]();
      let x: number, z: number;
      if (!o.dishes) [x, z] = COLLECTION[id];
      else if (tray) {
        if (k === 0 && ids.length > 4) { x = 0; z = 0; }               // the centrepiece in the middle
        else { const n = ids.length > 4 ? ids.length - 1 : ids.length, j = ids.length > 4 ? k - 1 : k, a = (j / n) * Math.PI * 2 + 0.4; x = Math.cos(a) * 0.5; z = Math.sin(a) * 0.45; }
      } else { const row = Math.floor(k / 3), col = k % 3, inRow = Math.min(3, ids.length - row * 3); x = (col - (inRow - 1) / 2) * 0.45; z = -0.25 + row * 0.42; }
      dish(id, obj, x, z, r);
    });
    this.spread(tray, tableObj);

    // the hanging lantern, the room's light
    const lantern = fit(p.lantern, 0.95);
    lantern.position.set(this.table.x, H - 0.95, this.table.z);
    if (o.kind !== 'court') s.add(lantern);
    this.flame = new THREE.MeshBasicMaterial({ color: '#ffcf8a', toneMapped: false });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), this.flame);
    bulb.position.set(this.table.x, H - 0.95 + 0.38, this.table.z);
    if (o.kind !== 'court') s.add(bulb);
    else bulb.position.y = 2.0; // (the lamp light stays above the table: the moon and lanterns of the court)
    this.lamp = new THREE.PointLight('#ffb466', 9, 0, 1.6);
    this.lamp.position.copy(bulb.position); s.add(this.lamp);
    // a low, warm fill (as from candles near the seating) and the night outside
    const fill = new THREE.PointLight('#ff9a52', 2.2, 0, 1.8); fill.position.set(1.6, 0.6, 1.2); s.add(fill);
    s.add(new THREE.HemisphereLight('#3a2a20', '#120c08', 0.8));
    const moon = new THREE.DirectionalLight('#8796b8', o.kind === 'court' ? 0.8 : 0.25); moon.position.set(-5, 3, -0.6); s.add(moon);

    // keep the warm-up honest: everything is close, nothing should be culled away mid-move
    s.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).frustumCulled = false; });
  }

  /** The dish under a screen point (normalised device coords), or null. */
  /** Pour a cup (the button): the dallah turns to the next finjan, tips its spout and fills it. */
  startPour() {
    const P = this.pour;
    if (!P || P.active) return;
    if (P.cups.every((c) => c.level > 0.95)) P.cups.forEach((c) => (c.level = 0)); // all served: fresh cups
    P.active = true; P.t = 0;
  }

  /** Shake the cup (leaving the coffee): the fullest cup is drunk, lifted and shaken: no more, thank you. */
  shakeCup() {
    const P = this.pour;
    if (!P || this.shake) return;
    const free = P.cups.filter((c, k) => !(P.active && k === P.j));
    const c = free.reduce((a, b) => (b.level > a.level ? b : a), free[0]);
    this.shake = { c, t: 0 };
  }

  private shakeStep(dt: number) {
    const S = this.shake;
    if (!S) return;
    S.t += dt;
    const t = S.t, T = 1.9;
    S.c.level = Math.max(0, S.c.level - dt * 3);            // drunk first
    const env = THREE.MathUtils.smootherstep(t, 0, 0.35) * (1 - THREE.MathUtils.smootherstep(t, T - 0.4, T));
    const wob = t > 0.35 && t < T - 0.3 ? Math.sin((t - 0.35) * 24) : 0;
    S.c.cup.position.y = 0.07 * env;
    S.c.cup.rotation.set(0.12 * env, 0, 0.3 * wob * env);   // a quick, small rock of the wrist
    if (t >= T) { S.c.cup.position.y = 0; S.c.cup.rotation.set(0, 0, 0); this.shake = undefined; }
  }

  private pourCoffee(dt: number) {
    const P = this.pour;
    if (!P) return;
    this.shakeStep(dt);
    const ease = (x: number) => THREE.MathUtils.smootherstep(x, 0, 1);
    if (this.selected !== 'food-coffee' && !P.active && !this.shake) P.cups.forEach((c) => (c.level = Math.max(0, c.level - dt))); // away: the cups are cleared
    let k = 0, flow = false;
    const C = P.cups[P.j];
    if (P.active) {
      // 0–1.3 s: lift, turn to the cup, tip · 1.3–3.5: pour · 3.5–4.8: back to its place
      P.t += dt;
      const t = P.t;
      if (t < 1.3) k = ease(t / 1.3);
      else if (t < 3.5) { k = 1; flow = t > 1.45; if (flow) C.level = Math.min(1, C.level + dt / 1.9); }
      else if (t < 4.8) k = 1 - ease((t - 3.5) / 1.3);
      else { P.active = false; P.j = (P.j + 1) % P.cups.length; }
    }
    // where the spout must be: above the cup; the pot's base stands back from it along the same line
    const tiltMax = 0.95;
    const sx = P.spoutLocal.x, sy = P.spoutLocal.y;
    const reach = sx * Math.cos(tiltMax) + sy * Math.sin(tiltMax);   // the tip's distance from the base, tipped
    const cp = C.cup.position, dir = Math.atan2(-cp.z, cp.x), d = Math.hypot(cp.x, cp.z);
    const baseD = Math.max(0, d - reach);
    P.pivot.rotation.set(0, dir * k, -tiltMax * k);
    P.pivot.rotation.order = 'YZX';
    P.pivot.position.set(Math.cos(dir) * baseD * k, 0.09 * k, -Math.sin(dir) * baseD * k);
    // the coffee in each cup
    // (a host pours only about a third of the finjan: a full cup is impolite, it says 'drink and go')
    for (const c of P.cups) {
      c.coffee.position.y = 0.0152 + 0.0075 * c.level;
      c.coffee.scale.setScalar(0.8 + 0.07 * c.level);
      c.coffee.visible = c.level > 0.02;
    }
    P.stream.visible = flow;
    if (flow) {
      P.pivot.updateWorldMatrix(true, false);
      const tip = P.pivot.localToWorld(P.spoutLocal.clone());
      P.stream.parent!.worldToLocal(tip);
      const end = cp.clone().setY(C.coffee.position.y);
      P.stream.position.copy(tip).add(end).multiplyScalar(0.5);
      P.stream.scale.set(1 + Math.sin(performance.now() * 0.03) * 0.15, tip.distanceTo(end), 1);
      P.stream.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(end).normalize());
    }
  }

  /** What is under a screen point: a dish id, 'door' (the carpet), or null. */
  pick(ndc: THREE.Vector2, camera: THREE.Camera, dishes: boolean): string | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects([...(this.carpet.visible ? [this.carpet] : []), ...(dishes ? this.dishes.map((d) => d.obj) : [])], true)[0];
    let o: THREE.Object3D | null = hit?.object ?? null;
    while (o && !o.userData.dish && !o.userData.door) o = o.parent;
    return o?.userData.door ? 'door' : (o?.userData.dish as string) ?? null;
  }
  /** Where a dish stands (world). */
  dishPos(id: string) {
    const d = this.dishes.find((x) => x.id === id);
    return d ? d.obj.getWorldPosition(new THREE.Vector3()) : null;
  }
  hover(id: string | null) { this.hovered = id; }
  select(id: string | null) { this.selected = id; }

  /** No two dishes touch: each one's real footprint on the table is measured (the coffee is the
   *  dallah with its cups around it), and any that would overlap are nudged apart, as little as
   *  possible, staying on the table (or the tray). */
  private spread(tray: boolean, table: THREE.Object3D | null) {
    const box = new THREE.Box3(), c = new THREE.Vector3(), sz = new THREE.Vector3();
    const f = this.dishes.map((d) => {
      d.obj.updateMatrixWorld(true);
      box.makeEmpty();
      d.obj.children.forEach((ch) => { if (!ch.userData.halo) box.expandByObject(ch, true); });
      box.getCenter(c); box.getSize(sz);
      return { d, x: c.x, z: c.z, r: 0.5 * Math.max(sz.x, sz.z), ox: c.x - d.obj.position.x, oz: c.z - d.obj.position.z };
    });
    // the room for them: the table top (less a small margin), or the tray's round
    let lim = { x0: -Infinity, x1: Infinity, z0: -Infinity, z1: Infinity };
    if (table) { box.setFromObject(table, true); lim = { x0: box.min.x + 0.04, x1: box.max.x - 0.04, z0: box.min.z + 0.04, z1: box.max.z - 0.04 }; }
    const GAP = 0.035;
    for (let it = 0; it < 60; it++) {
      let moved = false;
      for (let a = 0; a < f.length; a++) for (let b = a + 1; b < f.length; b++) {
        const A = f[a], B = f[b];
        let dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz);
        const need = A.r + B.r + GAP;
        if (d >= need) continue;
        if (d < 1e-4) { dx = 1; dz = 0; d = 1; }
        const push = (need - d) / 2;
        A.x -= (dx / d) * push; A.z -= (dz / d) * push;
        B.x += (dx / d) * push; B.z += (dz / d) * push;
        moved = true;
      }
      for (const F of f) {
        if (tray) {
          const R = Math.max(0, 0.78 - F.r), dx = F.x - this.table.x, dz = F.z - this.table.z, d = Math.hypot(dx, dz);
          if (d > R) { F.x = this.table.x + (dx / d) * R; F.z = this.table.z + (dz / d) * R; }
        } else {
          F.x = THREE.MathUtils.clamp(F.x, Math.min(lim.x0 + F.r, lim.x1 - F.r), Math.max(lim.x0 + F.r, lim.x1 - F.r));
          F.z = THREE.MathUtils.clamp(F.z, Math.min(lim.z0 + F.r, lim.z1 - F.r), Math.max(lim.z0 + F.r, lim.z1 - F.r));
        }
      }
      if (!moved) break;
    }
    for (const F of f) { F.d.obj.position.x = F.x - F.ox; F.d.obj.position.z = F.z - F.oz; }
  }

  update(t: number, dt = 1 / 60) {
    // the door carpet stirs in the draught from outside; it glows warmer under the pointer
    this.doorGlow += ((this.hovered === 'door' ? 1 : 0) - this.doorGlow) * Math.min(1, dt * 8);
    this.carpetMat.emissiveIntensity = this.doorGlow * 0.35;
    const cp = this.carpet.geometry.attributes.position as THREE.BufferAttribute, r = this.carpetRest;
    for (let i = 0; i < cp.count; i++) {
      const x = r[i * 3], y = r[i * 3 + 1], v = y / DOOR.h;
      const z = Math.sin(x * 9 + 0.6) * 0.018 + (Math.sin(t * 1.1 + x * 2.5) * 0.6 + Math.sin(t * 2.3 + y * 3) * 0.4) * 0.03 * Math.max(0, 1 - v) ** 1.5;
      cp.setZ(i, z);
    }
    cp.needsUpdate = true;
    this.carpet.geometry.computeVertexNormals();
    this.pourCoffee(dt);
    for (const d of this.dishes) {
      if (d.id === this.selected && d.id !== 'food-coffee') d.obj.rotation.y += dt * 0.3; // (the coffee stays put: it is poured) // the chosen dish turns slowly, to be seen all round
      d.hover += ((d.id === this.hovered ? 1 : 0) - d.hover) * Math.min(1, dt * 10);
      d.on += ((d.id === this.selected ? 1 : 0) - d.on) * Math.min(1, dt * 5);
      d.halo.opacity = Math.max(d.hover * 0.45, d.on * (0.28 + Math.sin(t * 2) * 0.06));
      d.obj.position.y = this.top + d.hover * 0.025 + d.on * 0.015;
    }
    // the lantern flickers a little, like an oil flame
    const f = 1 + Math.sin(t * 7.3) * 0.03 + Math.sin(t * 13.1 + 1.7) * 0.025 + Math.sin(t * 2.1) * 0.02;
    this.lamp.intensity = 9 * f;
    this.flame.color.setRGB(1, 0.81 * f, 0.54 * f);
  }
}

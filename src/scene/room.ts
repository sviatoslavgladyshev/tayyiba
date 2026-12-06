// Inside the house: a majlis room lit by a hanging lantern. Floor cushions along the
// walls, a Sadu-woven rug, and a low table set for guests: pomegranates on a
// carved plate, a bowl, the dallah and cups. Play walks the camera in here; the task
// card stands beside the table.
// Props: Poly Haven (CC0). Walls, floor: Poly Haven textures (CC0). Rug, cushion
// weave and window lattice are drawn here.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { foodImage } from '../content/food-images';

import plasterCol from '../assets/textures/room/clay_plaster_diff.jpg?url';
import plasterNor from '../assets/textures/room/clay_plaster_nor_gl.jpg?url';
import plasterRgh from '../assets/textures/room/clay_plaster_rough.jpg?url';
import floorCol from '../assets/textures/room/clay_floor_001_diff.jpg?url';
import floorNor from '../assets/textures/room/clay_floor_001_nor_gl.jpg?url';
import floorRgh from '../assets/textures/room/clay_floor_001_rough.jpg?url';

export interface RoomProps {
  table: THREE.Object3D; lantern: THREE.Object3D; pillows: THREE.Object3D; pot: THREE.Object3D;
  goblets: THREE.Object3D; plate: THREE.Object3D; bowl: THREE.Object3D; pomegranate: THREE.Object3D;
  dallah: THREE.Object3D;
}

const W = 5.6, D = 5.0, H = 3.0; // the room: x ∈ ±W/2, z ∈ ±D/2

/** Scale an object to a height and stand it on y = 0, centred. */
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
function cushionCloth() {
  return canvas(512, 256, (x) => {
    x.fillStyle = '#6e1915'; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#1b1513'; x.fillRect(0, 96, 512, 64);
    x.fillStyle = '#d9c7a4';
    for (let i = 0; i < 16; i++) { x.beginPath(); x.moveTo(i * 32, 156); x.lineTo(i * 32 + 16, 100); x.lineTo(i * 32 + 32, 156); x.fill(); }
    x.fillStyle = '#c9a254'; x.fillRect(0, 88, 512, 4); x.fillRect(0, 164, 512, 4);
    for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.1})`; x.fillRect(Math.random() * 512, Math.random() * 256, 2, 1); }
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

/** A plate or a bowl (turned on a lathe) with the dish's photo as the food in it, slightly domed. */
function photoDish(id: string, kind: 'plate' | 'bowl', r: number) {
  const g = new THREE.Group();
  const pts = kind === 'plate'
    ? [[0, 0], [0.55, 0], [0.6, 0.012], [0.92, 0.05], [1, 0.07], [0.98, 0.078], [0.9, 0.062], [0.58, 0.024], [0, 0.024]]
    : [[0, 0], [0.45, 0], [0.5, 0.03], [0.8, 0.2], [1, 0.5], [0.98, 0.52], [0.9, 0.48], [0.72, 0.22], [0.42, 0.08], [0, 0.08]];
  const lathe = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x * r, y * r)), 48);
  g.add(new THREE.Mesh(lathe, china()));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.99, r * 0.012, 6, 48), gold());
  rim.rotation.x = Math.PI / 2; rim.position.y = (kind === 'plate' ? 0.074 : 0.51) * r;
  g.add(rim);
  // the food: a domed disc carrying the photo (centre-cropped to a square)
  const fr = kind === 'plate' ? r * 0.78 : r * 0.8;
  const disc = new THREE.CircleGeometry(fr, 40);
  const pos = disc.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) { const q = Math.hypot(pos.getX(i), pos.getY(i)) / fr; pos.setZ(i, (1 - q * q) * r * (kind === 'plate' ? 0.16 : 0.12)); }
  disc.computeVertexNormals();
  const src = foodImage(id);
  const tex = src ? new THREE.TextureLoader().load(src) : null;
  if (tex) { tex.colorSpace = THREE.SRGBColorSpace; tex.repeat.set(0.75, 1); tex.offset.set(0.125, 0); tex.anisotropy = 8; }
  const food = new THREE.Mesh(disc, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, color: '#ffffff' }));
  food.rotation.x = -Math.PI / 2;
  food.position.y = (kind === 'plate' ? 0.03 : 0.36) * r;
  g.add(food);
  return g;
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
  coffee.rotation.x = -Math.PI / 2; coffee.position.y = s * 1.0; g.add(coffee);
  return g;
}

/** A tall glass of mango juice. */
function juice() {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.16, 28, 1, true), new THREE.MeshPhysicalMaterial({
    color: '#ffffff', roughness: 0.05, transmission: 0.9, thickness: 0.01, transparent: true, opacity: 0.35, side: THREE.DoubleSide,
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
  private selected: string | null = null;
  readonly table = new THREE.Vector3(0, 0.46, -0.35);
  private lamp: THREE.PointLight;
  private flame: THREE.MeshBasicMaterial;

  constructor(p: RoomProps, renderer: THREE.WebGLRenderer) {
    const s = this.scene;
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
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({
      map: tex(floorCol, 2.4, 2.1, true), normalMap: tex(floorNor, 2.4, 2.1), roughnessMap: tex(floorRgh, 2.4, 2.1), color: '#b39070',
    }));
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    const wall = (w: number, x: number, z: number, ry: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), plaster(w / 2.2, H / 2.2));
      m.position.set(x, H / 2, z); m.rotation.y = ry; s.add(m); return m;
    };
    wall(W, 0, -D / 2, 0); wall(W, 0, D / 2, Math.PI); wall(D, -W / 2, 0, Math.PI / 2); wall(D, W / 2, 0, -Math.PI / 2);

    // ceiling: palm-rib mats over dark wooden beams (as in old Gulf houses)
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: '#3a2a1c', roughness: 0.95 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = H; s.add(ceil);
    const beamMat = new THREE.MeshStandardMaterial({ color: '#2a1c12', roughness: 0.8 });
    const beamGeo = new THREE.CylinderGeometry(0.07, 0.08, W, 10); beamGeo.rotateZ(Math.PI / 2);
    for (let z = -D / 2 + 0.3; z < D / 2; z += 0.55) { const b = new THREE.Mesh(beamGeo, beamMat); b.position.set(0, H - 0.08, z); s.add(b); }

    // two arched niches in the back wall, and an arched window with a lattice on the left wall
    const nicheMat = new THREE.MeshStandardMaterial({ color: '#5b4330', roughness: 1 });
    for (const x of [-1.7, 1.7]) {
      const n = new THREE.Mesh(new THREE.ShapeGeometry(archShape(0.7, 1.15), 24), nicheMat);
      n.position.set(x, 1.15, -D / 2 + 0.005); s.add(n);
    }
    const win = new THREE.Group();
    const night = new THREE.Mesh(new THREE.ShapeGeometry(archShape(0.9, 1.4), 24), new THREE.MeshBasicMaterial({ color: '#0a0f1c' }));
    const lat = new THREE.Mesh(new THREE.ShapeGeometry(archShape(0.9, 1.4), 24), new THREE.MeshStandardMaterial({ color: '#3b2618', alphaMap: lattice(), alphaTest: 0.5, roughness: 0.8 }));
    // ShapeGeometry UVs are in shape units: scale them so the lattice repeats a few times
    const uv = lat.geometry.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3.2, uv.getY(i) * 3.2);
    (lat.material.alphaMap as THREE.Texture).wrapS = (lat.material.alphaMap as THREE.Texture).wrapT = THREE.RepeatWrapping;
    lat.position.z = 0.01;
    win.add(night, lat);
    win.position.set(-W / 2 + 0.005, 1.0, -0.6); win.rotation.y = Math.PI / 2;
    s.add(win);

    // the rug under the table
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.5), new THREE.MeshStandardMaterial({ map: sadu(), roughness: 1 }));
    rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.006, -0.35); s.add(rug);

    // majlis: floor cushions along the back and side walls
    const cloth = cushionCloth(); cloth.wrapS = THREE.RepeatWrapping;
    const seatMat = new THREE.MeshStandardMaterial({ map: cloth, roughness: 0.92 });
    const backMat = new THREE.MeshStandardMaterial({ color: '#5c1512', roughness: 0.95 });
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
    // patterned pillows leaning on the back cushions
    for (const [x, ry] of [[-1.5, 0.1], [-0.2, -0.05], [1.2, 0.08]] as const) {
      const pw = fit(p.pillows, 0.42); pw.position.set(x, 0.2, -D / 2 + 0.42); pw.rotation.y = ry; s.add(pw);
    }

    // the low table (a wide sufra), set with every dish of the Collection
    const table = fit(p.table, 0.42); table.scale.x *= 3.0; table.scale.z *= 2.0;
    table.position.set(this.table.x, 0, this.table.z); s.add(table);
    const top = 0.42;
    const on = (o: THREE.Object3D, x: number, z: number, ry = 0) => { o.position.set(this.table.x + x, top, this.table.z + z); o.rotation.y = ry; return o; };
    const dish = (id: string, o: THREE.Object3D, x: number, z: number, r: number) => {
      on(o, x, z);
      o.userData.dish = id;
      const halo = new THREE.Mesh(new THREE.CircleGeometry(r * 1.45, 40), new THREE.MeshBasicMaterial({ map: haloTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      halo.rotation.x = -Math.PI / 2; halo.position.y = 0.004;
      o.add(halo);
      this.dishes.push({ id, obj: o, halo: halo.material as THREE.MeshBasicMaterial, hover: 0, on: 0 });
      s.add(o);
    };
    // back row: coffee, fruit, sweets, juice
    const coffee = new THREE.Group();
    coffee.add(fit(p.dallah, 0.3));
    [[0.13, 0.08], [0.17, -0.05], [-0.12, 0.11]].forEach(([x, z]) => { const c = finjan(); c.position.set(x, 0, z); coffee.add(c); });
    dish('food-coffee', coffee, -0.72, -0.48, 0.18);
    const fruit = new THREE.Group();
    const plate = fit(p.plate, 0.04); plate.scale.multiplyScalar(1.3); fruit.add(plate);
    [[0, 0, 0.11, 0.4], [0.08, 0.05, 0.1, 2.1], [-0.05, 0.07, 0.1, 4.0], [0.04, -0.08, 0.095, 1.0]].forEach(([x, z, hh, ry]) => {
      const f = fit(p.pomegranate, hh); f.position.set(x, 0.022, z); f.rotation.y = ry; fruit.add(f);
    });
    dish('food-fruit', fruit, -0.25, -0.5, 0.17);
    dish('food-sweets', photoDish('food-sweets', 'plate', 0.15), 0.2, -0.5, 0.15);
    dish('food-mango-juice', juice(), 0.6, -0.48, 0.09);
    // middle row: hummus, tabbouleh, meat, fish, chicken
    dish('food-hummus', photoDish('food-hummus', 'bowl', 0.12), -0.8, -0.05, 0.12);
    dish('food-tabbouleh', photoDish('food-tabbouleh', 'bowl', 0.12), -0.4, -0.02, 0.12);
    dish('food-meat', photoDish('food-meat', 'plate', 0.17), 0.04, -0.04, 0.17);
    dish('food-fish', photoDish('food-fish', 'plate', 0.15), 0.46, -0.04, 0.15);
    dish('food-chicken', photoDish('food-chicken', 'plate', 0.15), 0.85, -0.02, 0.15);
    // front row: soup, salad, vegetables
    dish('food-soup', photoDish('food-soup', 'bowl', 0.11), -0.58, 0.4, 0.11);
    dish('food-salad', photoDish('food-salad', 'bowl', 0.13), -0.12, 0.4, 0.13);
    dish('food-vegetables', photoDish('food-vegetables', 'plate', 0.15), 0.36, 0.4, 0.15);
    const pot = fit(p.pot, 0.34); pot.position.set(1.85, 0, -1.25); s.add(pot);
    const gob = p.goblets.children;
    [[1.65, -1.05], [2.05, -1.0]].forEach(([x, z], k) => { const g = fit(gob[k % gob.length], 0.16); g.position.set(x, 0, z); s.add(g); });

    // the hanging lantern, the room's light
    const lantern = fit(p.lantern, 0.95);
    lantern.position.set(this.table.x, H - 0.95, this.table.z); s.add(lantern);
    this.flame = new THREE.MeshBasicMaterial({ color: '#ffcf8a', toneMapped: false });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), this.flame);
    bulb.position.set(this.table.x, H - 0.95 + 0.38, this.table.z); s.add(bulb);
    this.lamp = new THREE.PointLight('#ffb466', 9, 0, 1.6);
    this.lamp.position.copy(bulb.position); s.add(this.lamp);
    // a low, warm fill (as from candles near the seating) and the night outside
    const fill = new THREE.PointLight('#ff9a52', 2.2, 0, 1.8); fill.position.set(1.6, 0.6, 1.2); s.add(fill);
    s.add(new THREE.HemisphereLight('#3a2a20', '#120c08', 0.8));
    const moon = new THREE.DirectionalLight('#8796b8', 0.25); moon.position.set(-5, 3, -0.6); s.add(moon);

    // keep the warm-up honest: everything is close, nothing should be culled away mid-move
    s.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).frustumCulled = false; });
  }

  /** The dish under a screen point (normalised device coords), or null. */
  pick(ndc: THREE.Vector2, camera: THREE.Camera): string | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(this.dishes.map((d) => d.obj), true)[0];
    let o: THREE.Object3D | null = hit?.object ?? null;
    while (o && !o.userData.dish) o = o.parent;
    return (o?.userData.dish as string) ?? null;
  }
  hover(id: string | null) { this.hovered = id; }
  select(id: string | null) { this.selected = id; }

  update(t: number, dt = 1 / 60) {
    for (const d of this.dishes) {
      d.hover += ((d.id === this.hovered ? 1 : 0) - d.hover) * Math.min(1, dt * 10);
      d.on += ((d.id === this.selected ? 1 : 0) - d.on) * Math.min(1, dt * 5);
      d.halo.opacity = Math.max(d.hover * 0.7, d.on * (0.75 + Math.sin(t * 3) * 0.15));
      d.obj.position.y = 0.42 + d.hover * 0.025 + d.on * 0.015;
    }
    // the lantern flickers a little, like an oil flame
    const f = 1 + Math.sin(t * 7.3) * 0.03 + Math.sin(t * 13.1 + 1.7) * 0.025 + Math.sin(t * 2.1) * 0.02;
    this.lamp.intensity = 9 * f;
    this.flame.color.setRGB(1, 0.81 * f, 0.54 * f);
  }
}

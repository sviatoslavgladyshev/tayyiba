// The dishes of the majlis, modelled in code: each one is a plate or a bowl with the food
// built from simple shapes (mounds of rice, chickpeas, leaves, slices…), small enough to
// sit on the low table and to be looked at closely.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

type V = [number, number];
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
const mat = (color: string, roughness = 0.6, extra: THREE.MeshPhysicalMaterialParameters = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness, ...extra });

const china = mat('#f2ede4', 0.28, { clearcoat: 0.6, clearcoatRoughness: 0.2, side: THREE.DoubleSide });
const goldRim = new THREE.MeshStandardMaterial({ color: '#d4a85a', metalness: 1, roughness: 0.3 });

/** A plate or a bowl, turned on a lathe, with a thin gold rim. Returns the vessel and the height of its food floor. */
function vessel(kind: 'plate' | 'bowl', r: number) {
  const pts: V[] = kind === 'plate'
    ? [[0, 0], [0.55, 0], [0.6, 0.012], [0.92, 0.05], [1, 0.07], [0.98, 0.078], [0.9, 0.062], [0.58, 0.024], [0, 0.024]]
    : [[0, 0], [0.45, 0], [0.5, 0.03], [0.8, 0.2], [1, 0.5], [0.98, 0.52], [0.9, 0.48], [0.72, 0.22], [0.42, 0.08], [0, 0.08]];
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x * r, y * r)), 48), china));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.99, r * 0.012, 6, 48), goldRim);
  rim.rotation.x = Math.PI / 2; rim.position.y = (kind === 'plate' ? 0.074 : 0.51) * r;
  g.add(rim);
  return { g, floor: (kind === 'plate' ? 0.025 : 0.09) * r };
}

/** A lumpy blob: a sphere pushed in and out a little, then squashed to size. */
function blob(sx: number, sy: number, sz: number, bump = 0.12, seg = 14) {
  const geo = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7));
  const p = geo.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  const a = rnd() * 9, b = rnd() * 9;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + bump * (Math.sin(v.x * 4 + a) * Math.sin(v.y * 5 + b) + 0.5 * Math.sin(v.z * 7 + a));
    p.setXYZ(i, v.x * sx * k, v.y * sy * k, v.z * sz * k);
  }
  geo.computeVertexNormals();
  return geo;
}

/** A mound (rice, tabbouleh): a flattened half-dome with a lumpy surface. */
function mound(r: number, h: number, tex?: THREE.Texture) {
  const geo = new THREE.SphereGeometry(1, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = geo.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + 0.06 * Math.sin(v.x * 13) * Math.sin(v.z * 11);
    p.setXYZ(i, v.x * r * k, v.y * h * k, v.z * r * k);
  }
  geo.computeVertexNormals();
  return { geo, tex };
}

/** Grains (rice): a speckled texture of small pale ellipses. */
function grains(base: string, light: string, dark: string) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    x.fillStyle = rnd() < 0.75 ? light : dark;
    x.beginPath(); x.ellipse(rnd() * 256, rnd() * 256, 3.2, 1.2, rnd() * Math.PI, 0, Math.PI * 2); x.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
  return t;
}

/** Many small copies of one shape, scattered over a disc (or on a mound). */
function scatter(geo: THREE.BufferGeometry, m: THREE.Material, n: number, r: number, y: (d: number) => number, scale: [number, number] = [1, 1]) {
  const im = new THREE.InstancedMesh(geo, m, n);
  const o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r;
    o.position.set(Math.cos(a) * d, y(d), Math.sin(a) * d);
    o.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
    o.scale.setScalar(scale[0] + rnd() * (scale[1] - scale[0]));
    o.updateMatrix(); im.setMatrixAt(i, o.matrix);
  }
  return im;
}

const lemonMat = mat('#f3d64e', 0.45);
function lemonWedge(s: number) {
  const g = new THREE.Mesh(new THREE.SphereGeometry(s, 16, 10, 0, Math.PI / 2.2, 0, Math.PI / 2), lemonMat);
  g.scale.set(1, 0.7, 1.6);
  return g;
}

// ───────────────────────────── the dishes ─────────────────────────────

/** Hummus: a swirl of chickpea purée, a pool of olive oil, whole chickpeas, paprika and parsley. */
export function hummus(r = 0.12) {
  const { g, floor } = vessel('bowl', r);
  const rr = r * 0.8;
  const prof: V[] = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24; prof.push([t * rr, floor + r * (0.26 + 0.06 * Math.sin(t * Math.PI * 3) - 0.08 * t * t)]); }
  prof.unshift([0, floor + r * 0.2]);
  const surf = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 48), mat('#e6cc95', 0.55, { side: THREE.DoubleSide }));
  const top = floor + r * 0.27;
  const oil = new THREE.Mesh(new THREE.TorusGeometry(rr * 0.45, rr * 0.13, 8, 40), mat('#c9a227', 0.08, { clearcoat: 1, transparent: true, opacity: 0.85 }));
  oil.rotation.x = Math.PI / 2; oil.scale.z = 0.25; oil.position.y = top + 0.002;
  const peas = scatter(blob(1, 0.9, 1, 0.06, 10), mat('#d8b36c', 0.5), 9, rr * 0.35, () => top + 0.006, [0.008, 0.01]);
  const paprika = scatter(new THREE.SphereGeometry(1, 5, 4), mat('#b3361c', 0.8), 40, rr * 0.75, () => top + 0.002, [0.0015, 0.0025]);
  const parsley = scatter(new THREE.BoxGeometry(1, 0.2, 0.6), mat('#3c7a2a', 0.7), 18, rr * 0.4, () => top + 0.006, [0.004, 0.007]);
  g.add(surf, oil, peas, paprika, parsley);
  return g;
}

/** Tabbouleh: a heap of chopped parsley and mint with tomato, a little bulgur, and a lemon wedge. */
export function tabbouleh(r = 0.12) {
  const { g, floor } = vessel('bowl', r);
  const rr = r * 0.78, h = r * 0.42;
  const y = (d: number) => floor + h * Math.sqrt(Math.max(0, 1 - (d / rr) ** 2)) * 0.9;
  const base = new THREE.Mesh(mound(rr * 0.98, h * 0.85).geo, mat('#4c7f2c', 0.8));
  base.position.y = floor;
  const leaf = new THREE.BoxGeometry(1, 0.15, 0.7);
  g.add(base,
    scatter(leaf, mat('#3f7d27', 0.7), 260, rr * 0.95, y, [0.006, 0.011]),
    scatter(leaf, mat('#5c9a36', 0.7), 140, rr * 0.95, y, [0.005, 0.009]),
    scatter(new THREE.BoxGeometry(1, 1, 1), mat('#c8321f', 0.45, { clearcoat: 0.5 }), 34, rr * 0.9, y, [0.006, 0.009]),
    scatter(new THREE.SphereGeometry(1, 5, 4), mat('#d9b878', 0.8), 70, rr * 0.9, y, [0.0015, 0.0025]));
  const w = lemonWedge(r * 0.22); w.position.set(rr * 0.75, floor + h * 0.5, 0); w.rotation.set(0.3, 0.4, -0.6);
  g.add(w);
  return g;
}

/** Lentil soup: smooth, golden orange, with cumin, a swirl of oil and a lemon wedge on the rim. */
export function soup(r = 0.11) {
  const { g, floor } = vessel('bowl', r);
  const top = floor + r * 0.32;
  const liquid = new THREE.Mesh(new THREE.CircleGeometry(r * 0.84, 40), mat('#d4841f', 0.25, { clearcoat: 0.8, clearcoatRoughness: 0.2 }));
  liquid.rotation.x = -Math.PI / 2; liquid.position.y = top;
  const oil = new THREE.Mesh(new THREE.TorusGeometry(r * 0.3, r * 0.03, 6, 30, Math.PI * 1.4), mat('#e8b23a', 0.1, { clearcoat: 1 }));
  oil.rotation.x = Math.PI / 2; oil.scale.z = 0.2; oil.position.y = top + 0.001;
  const cumin = scatter(new THREE.SphereGeometry(1, 4, 3), mat('#6b3e16', 0.8), 50, r * 0.7, () => top + 0.001, [0.0012, 0.002]);
  const croutons = scatter(new THREE.BoxGeometry(1, 1, 1), mat('#c7913f', 0.7), 6, r * 0.45, () => top + 0.003, [0.007, 0.009]);
  const w = lemonWedge(r * 0.22); w.position.set(r * 0.92, top + 0.01, r * 0.1); w.rotation.set(0.2, 1.2, -0.3);
  g.add(liquid, oil, cumin, croutons, w);
  return g;
}

/** Salad: lettuce leaves, tomato wedges and cucumber slices. */
export function salad(r = 0.13) {
  const { g, floor } = vessel('bowl', r);
  const leafGeo = new THREE.PlaneGeometry(1, 1.4, 6, 6);
  const p = leafGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, x * x * 0.6 + Math.sin(y * 9) * 0.05 + Math.sin(x * 11) * 0.04); }
  leafGeo.computeVertexNormals();
  const greens = ['#6fae3e', '#8cc355', '#4f8f2c'];
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(leafGeo, mat(greens[i % 3], 0.55, { side: THREE.DoubleSide, sheen: 0.4 }));
    const a = (i / 12) * Math.PI * 2;
    m.scale.setScalar(r * (0.42 + rnd() * 0.15));
    m.position.set(Math.cos(a) * r * 0.35, floor + r * (0.25 + rnd() * 0.12), Math.sin(a) * r * 0.35);
    m.rotation.set(-1.0 - rnd() * 0.4, -a + Math.PI / 2, rnd() * 0.4);
    g.add(m);
  }
  const tomato = mat('#d2321e', 0.35, { clearcoat: 0.6 });
  for (let i = 0; i < 5; i++) {
    const t = new THREE.Mesh(new THREE.SphereGeometry(r * 0.13, 12, 8, 0, Math.PI / 2), tomato);
    const a = i * 1.3;
    t.position.set(Math.cos(a) * r * 0.32, floor + r * 0.42, Math.sin(a) * r * 0.32); t.rotation.set(rnd() * 3, rnd() * 3, 0);
    g.add(t);
  }
  const cuc = new THREE.CylinderGeometry(1, 1, 0.25, 16);
  for (let i = 0; i < 6; i++) {
    const c = new THREE.Mesh(cuc, [mat('#2f5d24', 0.5), mat('#cfe3a6', 0.6), mat('#cfe3a6', 0.6)]);
    const a = i * 1.05 + 0.5;
    c.scale.setScalar(r * 0.1);
    c.position.set(Math.cos(a) * r * 0.22, floor + r * 0.46, Math.sin(a) * r * 0.22); c.rotation.set(rnd() * 0.6, 0, rnd() * 0.6);
    g.add(c);
  }
  return g;
}

/** Rice on a platter, white or spiced (machboos), with the meat on top. */
function ricePlate(r: number, spiced: boolean) {
  const { g, floor } = vessel('plate', r);
  const tex = spiced ? grains('#d9a24a', '#ecc77a', '#b9772e') : grains('#efe5cc', '#fbf6e8', '#d9ccb0');
  const m = new THREE.Mesh(mound(r * 0.72, r * 0.28).geo, mat('#ffffff', 0.85, { map: tex }));
  m.position.y = floor;
  g.add(m);
  // toasted almonds and raisins over the rice
  const y = (d: number) => floor + r * 0.28 * Math.sqrt(Math.max(0, 1 - (d / (r * 0.72)) ** 2));
  g.add(scatter(blob(1, 0.45, 0.6, 0.05, 8), mat('#d8b07a', 0.6), 10, r * 0.6, y, [0.007, 0.009]),
    scatter(blob(1, 0.8, 0.8, 0.2, 8), mat('#3a1a12', 0.4), 10, r * 0.6, y, [0.004, 0.005]));
  return { g, top: (d: number) => y(d) };
}

/** Lahm: grilled meat kebab, three skewers of charred lamb pieces on a plate, with grilled
 *  tomatoes, a little onion and parsley (like the photo in the game). */
export function meat(r = 0.17) {
  const { g, floor } = vessel('plate', r);
  // a thin round of flatbread under the skewers
  const bread = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r * 0.72, r * 0.03, 40), mat('#d9b47c', 0.85));
  bread.position.y = floor + r * 0.015;
  g.add(bread);
  const cube = new RoundedBoxGeometry(1, 1, 1, 2, 0.28);
  const chars = [mat('#4a2512', 0.55, { clearcoat: 0.25 }), mat('#5e3018', 0.5, { clearcoat: 0.3 }), mat('#3a1c0e', 0.6, { clearcoat: 0.2 })];
  const steel = new THREE.MeshStandardMaterial({ color: '#b9b4ab', metalness: 1, roughness: 0.35 });
  const skewer = new THREE.CylinderGeometry(r * 0.012, r * 0.012, r * 1.5, 6);
  for (let k = 0; k < 3; k++) {
    const row = new THREE.Group();
    const z = (k - 1) * r * 0.3;
    const stick = new THREE.Mesh(skewer, steel); stick.rotation.z = Math.PI / 2; row.add(stick);
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Mesh(cube, chars[(i + k) % 3]);
      c.scale.set(r * (0.16 + rnd() * 0.03), r * (0.12 + rnd() * 0.03), r * (0.14 + rnd() * 0.03));
      c.position.x = (i - 2.5) * r * 0.19;
      c.rotation.set(rnd() * 0.5, rnd() * 0.6, rnd() * 0.4);
      row.add(c);
    }
    row.position.set(0, floor + r * 0.11, z); row.rotation.y = 0.12 * (k - 1);
    g.add(row);
  }
  // grilled tomatoes and onion slices along the side, parsley over it all
  const tom = mat('#b8321c', 0.35, { clearcoat: 0.5 });
  [[0.5, 0.42], [-0.5, 0.44]].forEach(([x, z]) => {
    const t = new THREE.Mesh(blob(r * 0.12, r * 0.1, r * 0.12, 0.06, 14), tom);
    t.position.set(x * r, floor + r * 0.1, z * r); g.add(t);
  });
  const onion = new THREE.Mesh(new THREE.TorusGeometry(r * 0.08, r * 0.018, 6, 20), mat('#efe3d0', 0.5));
  onion.rotation.x = Math.PI / 2; onion.position.set(0, floor + r * 0.04, r * 0.5); g.add(onion);
  g.add(scatter(new THREE.CircleGeometry(1, 5), mat('#3f7a2a', 0.6, { side: THREE.DoubleSide }), 26, r * 0.55, () => floor + r * 0.2, [r * 0.018, r * 0.03]));
  return g;
}

/** Chicken machboos: spiced golden rice with roasted chicken legs on top. */
export function chicken(r = 0.15) {
  const { g, top } = ricePlate(r, true);
  const skin = mat('#b8692c', 0.38, { clearcoat: 0.6, clearcoatRoughness: 0.3 });
  const bone = mat('#efe4cf', 0.6);
  for (let i = 0; i < 3; i++) {
    const leg = new THREE.Group();
    const flesh = new THREE.Mesh(blob(r * 0.24, r * 0.13, r * 0.13, 0.08, 14), skin);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.025, r * 0.03, r * 0.22, 8), bone);
    knob.rotation.z = Math.PI / 2; knob.position.x = r * 0.3;
    leg.add(flesh, knob);
    const a = i * 2.1 + 0.3, d = r * 0.18;
    leg.position.set(Math.cos(a) * d, top(d) + r * 0.08, Math.sin(a) * d); leg.rotation.set(0, -a, 0.15);
    g.add(leg);
  }
  return g;
}

/** Grilled fish: a whole hammour, scored and charred, with lemon slices. */
export function fish(r = 0.15) {
  const { g, floor } = vessel('plate', r);
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d')!;
  const gr = x.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#5a4330'); gr.addColorStop(0.5, '#a07a4e'); gr.addColorStop(1, '#d9c3a0');
  x.fillStyle = gr; x.fillRect(0, 0, 256, 128);
  x.strokeStyle = 'rgba(30,18,10,0.85)'; x.lineWidth = 6;
  for (let i = 0; i < 7; i++) { x.beginPath(); x.moveTo(40 + i * 28, 10); x.lineTo(20 + i * 28, 118); x.stroke(); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const body = new THREE.SphereGeometry(1, 28, 16);
  const p = body.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const X = p.getX(i), taper = X > 0 ? 1 - X * 0.55 : 1 + X * 0.15;
    p.setXYZ(i, X * r * 0.62, p.getY(i) * r * 0.16 * taper, p.getZ(i) * r * 0.26 * taper);
  }
  body.computeVertexNormals();
  const skin = mat('#ffffff', 0.4, { map: tex, clearcoat: 0.5 });
  const fishG = new THREE.Group();
  const b = new THREE.Mesh(body, skin); b.rotation.x = Math.PI / 2; // lying on its side
  const tailShape = new THREE.Shape(); tailShape.moveTo(0, 0); tailShape.lineTo(r * 0.3, r * 0.17); tailShape.lineTo(r * 0.24, 0); tailShape.lineTo(r * 0.3, -r * 0.17); tailShape.lineTo(0, 0);
  const tail = new THREE.Mesh(new THREE.ShapeGeometry(tailShape), mat('#6b5038', 0.6, { side: THREE.DoubleSide }));
  tail.rotation.x = -Math.PI / 2; tail.position.x = r * 0.56;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(r * 0.028, 8, 6), mat('#111111', 0.2, { clearcoat: 1 }));
  eye.position.set(-r * 0.46, r * 0.06, -r * 0.08);
  fishG.add(b, tail, eye);
  fishG.position.y = floor + r * 0.1; fishG.rotation.y = 0.35;
  g.add(fishG);
  const slice = new THREE.CylinderGeometry(r * 0.12, r * 0.12, r * 0.03, 18);
  [[-0.1, 0.42], [0.18, 0.44], [0.42, 0.3]].forEach(([sx, sz]) => {
    const l = new THREE.Mesh(slice, [mat('#e8c83a', 0.4), mat('#f6eaa0', 0.5), mat('#f6eaa0', 0.5)]);
    l.position.set(sx * r, floor + r * 0.03, sz * r); l.rotation.set(0.15, 0, 0.1);
    g.add(l);
  });
  return g;
}

/** Vegetables: tomatoes, cucumbers, carrots and a pepper, fresh from the market. */
export function vegetables(r = 0.15) {
  const { g, floor } = vessel('plate', r);
  const tomato = mat('#d02f1c', 0.3, { clearcoat: 0.7 });
  [[-0.35, -0.2], [-0.12, -0.38], [-0.4, 0.15]].forEach(([x, z]) => {
    const t = new THREE.Mesh(blob(r * 0.17, r * 0.14, r * 0.17, 0.05, 16), tomato);
    t.position.set(x * r, floor + r * 0.13, z * r);
    const calyx = new THREE.Mesh(new THREE.ConeGeometry(r * 0.06, r * 0.03, 5), mat('#3c6b22', 0.7));
    calyx.position.set(x * r, floor + r * 0.27, z * r);
    g.add(t, calyx);
  });
  const cuc = mat('#2f5a1f', 0.45, { clearcoat: 0.3 });
  [[0.25, -0.15, 0.4], [0.3, 0.12, 0.2]].forEach(([x, z, ry]) => {
    const c = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.08, r * 0.6, 6, 12), cuc);
    c.rotation.set(0, ry, Math.PI / 2); c.position.set(x * r, floor + r * 0.08, z * r);
    g.add(c);
  });
  const carrot = mat('#e2721f', 0.5);
  [[0.0, 0.35, 0.3], [0.12, 0.45, -0.1]].forEach(([x, z, ry]) => {
    const c = new THREE.Mesh(new THREE.ConeGeometry(r * 0.07, r * 0.6, 12), carrot);
    c.rotation.set(0, ry, Math.PI / 2); c.position.set(x * r, floor + r * 0.06, z * r);
    g.add(c);
  });
  const pepper = new THREE.Mesh(blob(r * 0.15, r * 0.17, r * 0.15, 0.14, 16), mat('#e0b21c', 0.3, { clearcoat: 0.8 }));
  pepper.position.set(-0.05 * r, floor + r * 0.16, 0.05 * r);
  g.add(pepper);
  return g;
}

/** Sweets: little brown fried dumplings (luqaimat), golden-brown and glossy, with sesame. */
export function sweets(r = 0.15) {
  const { g, floor } = vessel('plate', r);
  const browns = [mat('#6b3816', 0.38, { clearcoat: 0.6, clearcoatRoughness: 0.3 }), mat('#7d4520', 0.4, { clearcoat: 0.5, clearcoatRoughness: 0.3 })];
  const ball = blob(1, 0.92, 1, 0.09, 14);
  for (let ring = 0; ring < 3; ring++) {
    const count = [1, 6, 10][ring], rad = [0, 0.22, 0.45][ring];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ring;
      const b = new THREE.Mesh(ball, browns[(i + ring) % 2]);
      b.scale.setScalar(r * 0.12);
      b.position.set(Math.cos(a) * rad * r, floor + r * (0.1 + (2 - ring) * 0.07), Math.sin(a) * rad * r);
      g.add(b);
    }
  }
  g.add(scatter(new THREE.SphereGeometry(1, 4, 3), mat('#f3e7c8', 0.6), 60, r * 0.5, () => floor + r * 0.24, [0.0015, 0.002]));
  return g;
}

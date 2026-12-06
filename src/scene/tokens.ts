// The two team tokens in 3D: a pearl (Team Pearl) and a gold coin (Team Gold).
// One small transparent WebGL layer over the page draws a spinning token wherever an
// element with data-token="gold|pearl" is visible (score corner, team buttons, awards),
// and flies a token from one place to another when a team gets a point.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { reducedMotion } from '../state';

export type TokenKind = 'gold' | 'pearl';

/** Pearl: nacre is a thin-film iridescent, glossy, slightly translucent-looking white. */
function pearl() {
  const g = new THREE.SphereGeometry(1, 64, 48);
  // pearls are never perfect: a tiny irregular swell
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + 0.012 * Math.sin(v.x * 3.1 + v.y * 2.3) + 0.008 * Math.sin(v.z * 5.3));
    p.setXYZ(i, v.x, v.y * 0.985, v.z);
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({
    color: '#f3ede4', roughness: 0.16, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.06,
    iridescence: 1, iridescenceIOR: 1.55, iridescenceThicknessRange: [260, 620],
    sheen: 0.5, sheenColor: new THREE.Color('#ffe6f0'), sheenRoughness: 0.4,
  }));
}

/** Gold coin: an eight-pointed star (khatam) and a beaded rim, embossed via a normal map. */
function coin() {
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!;
  x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
  const cx = S / 2;
  x.strokeStyle = '#fff'; x.lineWidth = 10;
  x.beginPath(); x.arc(cx, cx, S * 0.44, 0, Math.PI * 2); x.stroke();
  x.fillStyle = '#fff';
  for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; x.beginPath(); x.arc(cx + Math.cos(a) * S * 0.405, cx + Math.sin(a) * S * 0.405, 5, 0, Math.PI * 2); x.fill(); }
  // khatam: two overlapping squares
  x.lineWidth = 12;
  for (const r of [0, Math.PI / 4]) {
    x.save(); x.translate(cx, cx); x.rotate(r); x.strokeRect(-S * 0.2, -S * 0.2, S * 0.4, S * 0.4); x.restore();
  }
  x.beginPath(); x.arc(cx, cx, S * 0.06, 0, Math.PI * 2); x.fill();
  // blur to make soft relief, then height → normal map
  const blur = document.createElement('canvas'); blur.width = blur.height = S;
  const b = blur.getContext('2d')!; b.filter = 'blur(3px)'; b.drawImage(c, 0, 0);
  const hgt = b.getImageData(0, 0, S, S).data;
  const out = x.createImageData(S, S);
  const H = (i: number, j: number) => hgt[(((j + S) % S) * S + ((i + S) % S)) * 4] / 255;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dx = (H(i + 1, j) - H(i - 1, j)) * 3, dy = (H(i, j + 1) - H(i, j - 1)) * 3;
    const n = new THREE.Vector3(-dx, dy, 1).normalize();
    const k = (j * S + i) * 4;
    out.data[k] = (n.x * 0.5 + 0.5) * 255; out.data[k + 1] = (n.y * 0.5 + 0.5) * 255; out.data[k + 2] = (n.z * 0.5 + 0.5) * 255; out.data[k + 3] = 255;
  }
  x.putImageData(out, 0, 0);
  const normal = new THREE.CanvasTexture(c);
  const gold = { color: '#f2c46b', metalness: 1, roughness: 0.27 };
  const face = new THREE.MeshStandardMaterial({ ...gold, normalMap: normal, normalScale: new THREE.Vector2(1.3, 1.3) });
  const edge = new THREE.MeshStandardMaterial({ ...gold, roughness: 0.35 });
  const geo = new THREE.CylinderGeometry(1, 1, 0.16, 96, 1);
  // cylinder groups: 0 side, 1 top, 2 bottom
  const m = new THREE.Mesh(geo, [edge, face, face]);
  m.rotation.x = Math.PI / 2; // face the camera
  const g = new THREE.Group(); g.add(m);
  // a raised rim
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.97, 0.05, 12, 96), edge);
  rim.position.z = 0.06; const rim2 = rim.clone(); rim2.position.z = -0.06;
  g.add(rim, rim2);
  return g;
}

interface Flight { obj: THREE.Object3D; from: DOMRect; to: HTMLElement; t: number; done: () => void }

class TokenLayer {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(0, 1, 0, -1, -100, 100);
  private proto: Record<TokenKind, THREE.Object3D>;
  private pool: Record<TokenKind, THREE.Object3D[]> = { gold: [], pearl: [] };
  private flights: Flight[] = [];
  private bumps = new Map<HTMLElement, number>();
  private last = performance.now();
  private spin = 0;
  /** The token elements and their (inherited) opacity, re-read a few times a second, not every frame:
   *  reading styles every frame made the browser recompute the whole page's style, 60 times a second. */
  private seen: { el: HTMLElement; op: number }[] = [];
  private scanAt = 0;
  private drew = true;

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.className = 'tokens';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
    document.documentElement.classList.add('has-tokens');
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55; // lit like the desert scene: warm lamplight, no studio shine
    const key = new THREE.DirectionalLight('#ffc98f', 1.9); key.position.set(-0.5, 1, 1.2);
    this.scene.add(key);
    this.proto = { gold: coin(), pearl: pearl() };
    this.resize();
    addEventListener('resize', () => this.resize());
    const loop = () => { this.frame(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  private resize() { this.region = ''; }

  /** The canvas covers only where tokens are (the score corner, a results row), not the whole screen:
   *  a full-screen see-through layer cost the browser a fifth of its frame rate. A flight gets the full screen. */
  private region = '';
  private fitTo(x: number, y: number, w: number, h: number) {
    const q = 48; // snapped, so small movements do not resize the canvas
    x = Math.max(0, Math.floor(x / q) * q); y = Math.max(0, Math.floor(y / q) * q);
    w = Math.min(innerWidth - x, Math.ceil(w / q + 1) * q); h = Math.min(innerHeight - y, Math.ceil(h / q + 1) * q);
    const key = `${x},${y},${w},${h}`;
    if (key === this.region || w <= 0 || h <= 0) return;
    this.region = key;
    const c = this.renderer.domElement;
    Object.assign(c.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, right: 'auto', bottom: 'auto' });
    this.renderer.setSize(w, h, false);
    Object.assign(this.camera, { left: x, right: x + w, top: -y, bottom: -(y + h) });
    this.camera.updateProjectionMatrix();
  }

  private get(kind: TokenKind, i: number) {
    const p = this.pool[kind];
    while (p.length <= i) { const o = this.proto[kind].clone(); this.scene.add(o); p.push(o); }
    return p[i];
  }

  /** Fly a token from one element to another (a point being awarded). */
  fly(kind: TokenKind, from: HTMLElement, to: HTMLElement) {
    return new Promise<void>((done) => {
      if (reducedMotion) { this.bump(to); done(); return; }
      const obj = this.proto[kind].clone();
      this.scene.add(obj);
      this.flights.push({ obj, from: from.getBoundingClientRect(), to, t: 0, done: () => { this.scene.remove(obj); this.bump(to); done(); } });
    });
  }

  bump(el: HTMLElement) { this.bumps.set(el, performance.now()); }

  private frame() {
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.spin += dt * (reducedMotion ? 0 : 0.9);
    const used: Record<TokenKind, number> = { gold: 0, pearl: 0 };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const place = (kind: TokenKind, r: DOMRect, scale: number, extraSpin = 0) => {
      const pad = Math.max(r.width, r.height) * 0.9; // room for the bump
      x0 = Math.min(x0, r.left - pad); y0 = Math.min(y0, r.top - pad); x1 = Math.max(x1, r.right + pad); y1 = Math.max(y1, r.bottom + pad);
      const o = this.get(kind, used[kind]++);
      o.visible = true;
      o.position.set(r.left + r.width / 2, -(r.top + r.height / 2), 0);
      o.scale.setScalar((Math.min(r.width, r.height) / 2) * scale);
      // the coin sways to catch the light (a full turn would show its thin edge); the pearl turns
      o.rotation.set(0.25, (kind === 'gold' ? Math.sin(this.spin * 0.8 + r.left * 0.01) * 0.75 : this.spin + r.left * 0.01) + extraSpin, 0);
    };
    if (now - this.scanAt > 250) {
      this.scanAt = now;
      this.seen = [];
      document.querySelectorAll<HTMLElement>('[data-token]').forEach((el) => {
        const vis = (el as HTMLElement & { checkVisibility?: (o: object) => boolean }).checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true;
        if (!vis) return;
        // fade with the nearest faded ancestor: approximate by skipping very faint ones
        let op = 1;
        for (let e: HTMLElement | null = el; e && e !== document.body; e = e.parentElement) op *= +getComputedStyle(e).opacity;
        if (op >= 0.35) this.seen.push({ el, op });
      });
    }
    for (const { el } of this.seen) {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.bottom < 0 || r.top > innerHeight) continue;
      const b = this.bumps.get(el);
      const k = b ? Math.max(0, 1 - (now - b) / 700) : 0;
      place(el.dataset.token as TokenKind, r, 1 + Math.sin(k * Math.PI) * 0.6, k * 9);
    }
    (['gold', 'pearl'] as TokenKind[]).forEach((k) => this.pool[k].slice(used[k]).forEach((o) => (o.visible = false)));
    // flights: an arc with a spin, easing in and out
    this.flights = this.flights.filter((f) => {
      f.t = Math.min(1, f.t + dt / 0.95);
      const e = f.t < 0.5 ? 2 * f.t * f.t : 1 - (-2 * f.t + 2) ** 2 / 2;
      const a = f.from, b = f.to.getBoundingClientRect();
      const ax = a.left + a.width / 2, ay = a.top + a.height / 2, bx = b.left + b.width / 2, by = b.top + b.height / 2;
      const x = ax + (bx - ax) * e, y = ay + (by - ay) * e - Math.sin(e * Math.PI) * 140;
      const s = THREE.MathUtils.lerp(Math.min(a.width, a.height) / 2, Math.min(b.width, b.height) / 2, e) * (1 + Math.sin(e * Math.PI) * 1.6);
      f.obj.position.set(x, -y, 10);
      f.obj.scale.setScalar(s);
      f.obj.rotation.set(0.25 + e * 2, e * 14, 0);
      if (f.t >= 1) { f.done(); return false; }
      return true;
    });
    // nothing to show (and nothing shown last frame): leave the canvas alone
    const any = used.gold + used.pearl + this.flights.length > 0;
    if (!any && !this.drew) return;
    if (this.flights.length) this.fitTo(0, 0, innerWidth, innerHeight);
    else if (any) this.fitTo(x0, y0, x1 - x0, y1 - y0);
    this.drew = any;
    this.renderer.render(this.scene, this.camera);
  }
}

let layer: TokenLayer | null = null;
export function tokens() {
  if (!layer) { try { layer = new TokenLayer(); } catch { /* no WebGL: the CSS dots stay */ } }
  return layer;
}

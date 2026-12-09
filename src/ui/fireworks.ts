// Fireworks over the desert sky, for the last step. They are drawn on a small offscreen canvas that
// the 3D scene shows as a panel of sky BEHIND the Dubai skyline (so the towers stand in front of
// them): see `skyline()` in scene/compositions.ts, which turns `sky.canvas` into a texture and sets
// `sky.onFrame` to refresh it. A rocket rises with a faint trail, bursts into a round of sparks in
// warm colours, which drift, fall and fade. Nothing is drawn once stopped or while the tab is hidden.
import { reducedMotion } from '../state';

interface Spark {
  x: number; y: number; px: number; py: number; vx: number; vy: number; life: number; age: number;
  rgb: [number, number, number]; width: number; drag: number; grav: number;
  kind: 'rocket' | 'star' | 'willow' | 'glitter' | 'ember'; tx?: number; ty?: number; burst?: Burst;
}
interface Flash { x: number; y: number; age: number; r: number }
type Burst = 'peony' | 'willow' | 'ring' | 'glitter';

// real firework colours: strontium red, sodium gold, barium green, copper-ish blue, white magnesium
const PALETTE: [number, number, number][] = [[255, 70, 60], [255, 190, 90], [120, 255, 140], [110, 160, 255], [255, 250, 235], [255, 120, 200]];
const GOLD: [number, number, number] = [255, 196, 110];
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** The canvas the fireworks are drawn on, shared with the 3D scene. */
export const sky: { canvas: HTMLCanvasElement; onFrame: (() => void) | null } = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 448; // the sky panel's proportions
  return { canvas, onFrame: null };
})();

export function startFireworks(): { stop(): void } {
  const cv = sky.canvas;
  const x = cv.getContext('2d')!;
  const w = cv.width, h = cv.height;
  // drawn on black, shown with additive blending: black adds no light, so there are no edges or halos
  const blank = () => { x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.fillStyle = '#000'; x.fillRect(0, 0, w, h); };
  blank();

  const sparks: Spark[] = [];
  const flashes: Flash[] = [];
  let next = 300, raf = 0, last = performance.now(), on = true;
  const add = (o: Partial<Spark> & Pick<Spark, 'x' | 'y' | 'vx' | 'vy' | 'life' | 'rgb' | 'kind'>) =>
    sparks.push({ px: o.x, py: o.y, age: 0, width: 1.6, drag: 1.4, grav: 38, ...o });

  /** A rocket from just behind the city, towards a point high in the sky. */
  const launch = () => {
    const tx = w * (0.15 + Math.random() * 0.7), ty = h * (0.2 + Math.random() * 0.3);
    const sx = tx + (Math.random() - 0.5) * w * 0.05;
    const T = 1.2 + Math.random() * 0.5;
    add({ x: sx, y: h * 0.95, vx: (tx - sx) / T, vy: (ty - h * 0.95) / T, life: T, rgb: GOLD, kind: 'rocket', width: 1.4, drag: 0, grav: 0, tx, ty,
      burst: pick<Burst>(['peony', 'peony', 'willow', 'ring', 'glitter']) });
  };
  const explode = (bx: number, by: number, type: Burst) => {
    flashes.push({ x: bx, y: by, age: 0, r: 14 + Math.random() * 8 });
    const rgb = type === 'willow' ? GOLD : pick(PALETTE), rgb2 = pick(PALETTE);
    const n = type === 'ring' ? 60 : 90 + Math.floor(Math.random() * 50);
    const speed = (type === 'willow' ? 70 : 95) + Math.random() * 45;
    const tilt = Math.random() * Math.PI, flat = 0.35 + Math.random() * 0.4; // a ring seen at an angle
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      // a sphere seen from the side: most sparks fly partly towards or away from us, so shorter on screen
      const v = type === 'ring' ? speed : speed * Math.sqrt(1 - Math.random() ** 2) * (0.9 + Math.random() * 0.2);
      let vx = Math.cos(a) * v, vy = Math.sin(a) * v;
      if (type === 'ring') { const ox = vx, ry = vy * flat; vx = ox * Math.cos(tilt) - ry * Math.sin(tilt); vy = ox * Math.sin(tilt) + ry * Math.cos(tilt); }
      if (type === 'willow') add({ x: bx, y: by, vx, vy, life: 2.8 + Math.random() * 1.2, rgb, kind: 'willow', drag: 2.2, grav: 30, width: 1.3 });
      else if (type === 'glitter') add({ x: bx, y: by, vx, vy, life: 1.4 + Math.random() * 0.8, rgb: [255, 235, 200], kind: 'glitter', drag: 1.8, grav: 40, width: 1.2 });
      else add({ x: bx, y: by, vx, vy, life: 1.5 + Math.random() * 0.7, rgb: i % 4 ? rgb : rgb2, kind: 'star', drag: 1.5, grav: 40, width: 1.8 });
    }
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (document.hidden) return;
    // the old frame fades slowly: every spark leaves a streak behind it
    x.globalCompositeOperation = 'source-over';
    x.fillStyle = `rgba(0,0,0,${Math.min(1, 7 * dt)})`;
    x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'lighter';
    x.lineCap = 'round';
    next -= dt * 1000;
    if (on && next <= 0) { launch(); if (Math.random() < 0.35) setTimeout(launch, 250 + Math.random() * 400); next = 1100 + Math.random() * 1500; }
    // the bright flash of each burst, lighting the haze for a moment
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i]; f.age += dt;
      if (f.age > 0.25) { flashes.splice(i, 1); continue; }
      const k = 1 - f.age / 0.25;
      const g = x.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
      g.addColorStop(0, `rgba(255,240,215,${0.22 * k})`); g.addColorStop(1, 'rgba(255,220,180,0)');
      x.fillStyle = g; x.fillRect(f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.age += dt; s.px = s.x; s.py = s.y;
      s.vx *= 1 - s.drag * dt; s.vy = s.vy * (1 - s.drag * dt) + s.grav * dt;
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.kind === 'rocket') {
        // a wobbling rise that sheds a few falling sparks
        s.x += Math.sin(now * 0.02 + i) * 0.3;
        if (Math.random() < 0.6) add({ x: s.x, y: s.y, vx: (Math.random() - 0.5) * 12, vy: 10 + Math.random() * 15, life: 0.4 + Math.random() * 0.3, rgb: GOLD, kind: 'ember', width: 1, drag: 2, grav: 40 });
        if (s.age >= s.life) { sparks.splice(i, 1); explode(s.tx!, s.ty!, s.burst!); continue; }
      }
      if (s.age >= s.life) { sparks.splice(i, 1); continue; }
      const t = s.age / s.life;
      // hot and white at first, then the true colour, then a dull orange ember as it burns out
      const hot = Math.max(0, 1 - t * 6), cool = Math.max(0, (t - 0.6) / 0.4);
      let [r, g, b] = s.rgb;
      r = r + (255 - r) * hot; g = g + (255 - g) * hot; b = b + (255 - b) * hot;
      r = r + (255 - r) * cool * 0.5; g = g + (110 - g) * cool * 0.7; b = b + (40 - b) * cool * 0.8;
      let a = s.kind === 'rocket' ? 0.9 : (1 - t) ** 1.2;
      if (s.kind === 'glitter' && t > 0.3) a *= Math.random() < 0.5 ? 1.4 : 0.05; // crackle
      if (s.kind === 'star' && t > 0.75) a *= 0.6 + 0.4 * Math.sin(now * 0.05 + i); // a last twinkle
      x.strokeStyle = `rgba(${r | 0},${g | 0},${b | 0},${Math.min(1, a)})`;
      x.lineWidth = s.width * (s.kind === 'ember' ? 1 : 0.5 + 0.5 * (1 - t));
      x.beginPath(); x.moveTo(s.px, s.py); x.lineTo(s.x, s.y); x.stroke();
    }
    sky.onFrame?.();
    if (!on && !sparks.length && !flashes.length) { cancelAnimationFrame(raf); blank(); sky.onFrame?.(); }
  };
  if (!reducedMotion) raf = requestAnimationFrame(frame);

  return {
    stop() {
      on = false; // the last bursts finish, then the sky is cleared
      setTimeout(() => { cancelAnimationFrame(raf); blank(); sky.onFrame?.(); }, 4500);
    },
  };
}

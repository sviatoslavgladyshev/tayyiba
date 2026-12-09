// Fireworks over the desert sky, for the last step. They are drawn on a small offscreen canvas that
// the 3D scene shows as a panel of sky BEHIND the Dubai skyline (so the towers stand in front of
// them): see `skyline()` in scene/compositions.ts, which turns `sky.canvas` into a texture and sets
// `sky.onFrame` to refresh it. A rocket rises with a faint trail, bursts into a round of sparks in
// warm colours, which drift, fall and fade. Nothing is drawn once stopped or while the tab is hidden.
import { reducedMotion } from '../state';

interface Spark { x: number; y: number; vx: number; vy: number; life: number; age: number; color: string; size: number; rocket?: boolean; tx?: number; ty?: number }

const COLORS = ['#ffd27a', '#ffb35c', '#ff8a7a', '#f6eedd', '#b8f0c8', '#ffe9b0', '#f7a6c8'];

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
  x.clearRect(0, 0, w, h);

  const sparks: Spark[] = [];
  let next = 300, raf = 0, last = performance.now(), on = true;

  /** A rocket from just behind the city, towards a point high in the sky. */
  const launch = () => {
    const tx = w * (0.15 + Math.random() * 0.7), ty = h * (0.22 + Math.random() * 0.34);
    const sx = tx + (Math.random() - 0.5) * w * 0.06;
    const T = 1.1 + Math.random() * 0.4;
    sparks.push({ x: sx, y: h * 0.92, vx: (tx - sx) / T, vy: (ty - h * 0.92) / T, life: T, age: 0, color: '#ffe3b0', size: 2.2, rocket: true, tx, ty });
  };
  const burst = (bx: number, by: number) => {
    const n = 46 + Math.floor(Math.random() * 30);
    const c1 = COLORS[Math.floor(Math.random() * COLORS.length)], c2 = COLORS[Math.floor(Math.random() * COLORS.length)];
    const speed = 80 + Math.random() * 50;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2, v = speed * (0.75 + Math.random() * 0.35);
      sparks.push({ x: bx, y: by, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.6 + Math.random() * 0.9, age: 0, color: i % 3 ? c1 : c2, size: 2 + Math.random() * 1.4 });
    }
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (document.hidden) return;
    // the old frame fades (trails), then the new sparks are added in light
    x.globalCompositeOperation = 'destination-out';
    x.fillStyle = 'rgba(0,0,0,0.22)';
    x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'lighter';
    next -= dt * 1000;
    if (on && next <= 0) { launch(); if (Math.random() < 0.3) launch(); next = 900 + Math.random() * 1300; }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.age += dt;
      if (s.rocket) {
        s.x += s.vx * dt; s.y += s.vy * dt;
        if (s.age >= s.life) { sparks.splice(i, 1); burst(s.tx!, s.ty!); continue; }
      } else {
        s.vx *= 1 - 1.6 * dt; s.vy = s.vy * (1 - 1.6 * dt) + 45 * dt; // air, then gravity
        s.x += s.vx * dt; s.y += s.vy * dt;
        if (s.age >= s.life) { sparks.splice(i, 1); continue; }
      }
      const k = s.rocket ? 0.9 : Math.max(0, 1 - s.age / s.life) ** 1.6; // fades out softly
      const tw = s.rocket ? 1 : 0.75 + 0.25 * Math.sin(now * 0.03 + i);  // a slight twinkle
      x.globalAlpha = k * tw;
      x.fillStyle = s.color;
      x.beginPath(); x.arc(s.x, s.y, s.size * (s.rocket ? 1 : 0.6 + 0.4 * k), 0, Math.PI * 2); x.fill();
    }
    x.globalAlpha = 1;
    sky.onFrame?.();
    if (!on && !sparks.length) { cancelAnimationFrame(raf); x.clearRect(0, 0, w, h); sky.onFrame?.(); }
  };
  if (!reducedMotion) raf = requestAnimationFrame(frame);

  return {
    stop() {
      on = false; // the last bursts finish, then the sky is cleared
      setTimeout(() => { cancelAnimationFrame(raf); x.clearRect(0, 0, w, h); sky.onFrame?.(); }, 3000);
    },
  };
}

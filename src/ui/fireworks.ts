// Fireworks over the desert sky, for the last step: a 2D canvas laid over the 3D scene (and under
// the text). A rocket rises with a faint trail, bursts into a round of sparks in warm colours
// (gold, rose, pale green, white), which drift, fall and fade. Light on the GPU: a small canvas,
// at most 1.5× pixel density, and nothing is drawn once it is stopped or the tab is hidden.
import { reducedMotion } from '../state';

interface Spark { x: number; y: number; vx: number; vy: number; life: number; age: number; color: string; size: number; rocket?: boolean; tx?: number; ty?: number }

const COLORS = ['#ffd27a', '#ffb35c', '#ff8a7a', '#f6eedd', '#b8f0c8', '#ffe9b0', '#f7a6c8'];

export function startFireworks(): { stop(): void } {
  const cv = document.createElement('canvas');
  cv.className = 'fireworks';
  cv.setAttribute('aria-hidden', 'true');
  (document.querySelector('#stage') ?? document.body).before(cv); // above the 3D scene, below the text
  const x = cv.getContext('2d')!;
  let w = 0, h = 0, dpr = 1;
  const size = () => {
    dpr = Math.min(1.5, devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  size();
  addEventListener('resize', size);

  const sparks: Spark[] = [];
  let next = 400, raf = 0, last = performance.now(), on = true;

  /** A rocket from the ground, towards a point high in the sky (kept clear of the text at the bottom left). */
  const launch = () => {
    const tx = w * (0.3 + Math.random() * 0.62), ty = h * (0.1 + Math.random() * 0.28);
    const sx = tx + (Math.random() - 0.5) * w * 0.08;
    const T = 1.1 + Math.random() * 0.4;
    sparks.push({ x: sx, y: h * 0.78, vx: (tx - sx) / T, vy: (ty - h * 0.78) / T, life: T, age: 0, color: '#ffe3b0', size: 1.6, rocket: true, tx, ty });
  };
  const burst = (bx: number, by: number) => {
    const n = 46 + Math.floor(Math.random() * 30);
    const c1 = COLORS[Math.floor(Math.random() * COLORS.length)], c2 = COLORS[Math.floor(Math.random() * COLORS.length)];
    const speed = 110 + Math.random() * 70;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2, v = speed * (0.75 + Math.random() * 0.35);
      sparks.push({ x: bx, y: by, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.6 + Math.random() * 0.9, age: 0, color: i % 3 ? c1 : c2, size: 1.4 + Math.random() * 1.1 });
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
        s.vx *= 1 - 1.6 * dt; s.vy = s.vy * (1 - 1.6 * dt) + 60 * dt; // air, then gravity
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
    if (!on && !sparks.length) { cancelAnimationFrame(raf); cv.remove(); }
  };
  if (!reducedMotion) raf = requestAnimationFrame(frame);
  requestAnimationFrame(() => cv.classList.add('is-on'));

  return {
    stop() {
      on = false; // (the last bursts finish, then the canvas goes)
      removeEventListener('resize', size);
      cv.classList.remove('is-on');
      setTimeout(() => { cancelAnimationFrame(raf); cv.remove(); }, 1600);
    },
  };
}

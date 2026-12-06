// A small pearl dot that eases after the pointer and opens into a gold ring
// over anything clickable ([data-hover], buttons, links).
import { sfx } from './sound';

export function initCursor() {
  if (matchMedia('(hover: none), (pointer: coarse)').matches) return;
  const dot = document.createElement('div');
  dot.className = 'cursor';
  dot.innerHTML = '<span class="cursor__label"></span>';
  document.body.append(dot);
  document.documentElement.classList.add('has-cursor');

  let x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y;
  addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; dot.classList.add('is-visible'); }, { passive: true });
  document.addEventListener('pointerleave', () => dot.classList.remove('is-visible'));

  let current: Element | null = null;
  addEventListener('pointerover', (e) => {
    const t = (e.target as Element).closest('[data-hover], button, a');
    if (t === current) return;
    current = t;
    dot.classList.toggle('is-hover', !!t);
    const label = t?.getAttribute('data-cursor') ?? '';
    (dot.firstElementChild as HTMLElement).textContent = label;
    dot.classList.toggle('has-label', !!label);
    if (t) sfx.hover();
  });
  addEventListener('pointerdown', () => dot.classList.add('is-down'));
  addEventListener('pointerup', () => dot.classList.remove('is-down'));

  const loop = () => {
    cx += (x - cx) * 0.22; cy += (y - cy) * 0.22;
    dot.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    requestAnimationFrame(loop);
  };
  loop();
}

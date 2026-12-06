// ١ The Collection: the food words, one at a time, like a lookbook. Scroll / → moves
// through them; after the last one, → flies on to Round 1.
import gsap from 'gsap';
import type { Chapter } from '../chapters';
import { collection } from '../content';
import { foodImage } from '../content/food-images';
import { ar, en } from '../ui/ar';
import { reducedMotion } from '../state';

const h = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const pad = (n: number) => String(n).padStart(2, '0');
const tag = (g: string | null, n: string | null) => [g === 'f' ? 'feminine' : g === 'm' ? 'masculine' : '', n === 'pl' ? 'plural' : ''].filter(Boolean).join(' · ');

export const collectionChapter: Chapter = (() => {
  let i = 0, last = 0;
  let card: HTMLElement, count: HTMLElement, bar: HTMLElement;
  const list = collection;

  function paint(dir: number) {
    const w = list[i];
    count.textContent = `${pad(i + 1)} / ${pad(list.length)}`;
    bar.style.transform = `scaleX(${(i + 1) / list.length})`;
    const inner = h('div', 'look__word');
    const src = foodImage(w.id);
    if (src) { const f = h('figure', 'look__photo'); const img = h('img') as HTMLImageElement; img.src = src; img.alt = w.english; f.append(img); inner.append(f); }
    inner.append(ar(w.arabic, 'p', 'look__ar'), en(w.english, 'p', 'look__en'), h('p', 'look__tag', tag(w.gender, w.number)));
    const old = card.firstElementChild;
    card.append(inner);
    if (reducedMotion) { old?.remove(); return; }
    if (old) gsap.to(old, { y: -24 * dir, opacity: 0, duration: 0.4, ease: 'power2.in', onComplete: () => old.remove() });
    gsap.from(inner.children, { y: 26 * dir, opacity: 0, duration: 0.8, ease: 'expo.out', stagger: 0.05, delay: old ? 0.15 : 0 });
  }

  function move(d: 1 | -1) {
    const now = performance.now();
    if (now - last < 450) return true;
    if (i + d < 0 || i + d >= list.length) return false;
    last = now;
    i += d;
    paint(d);
    return true;
  }

  return {
    id: 'collection', label: 'The Collection', glyph: String.fromCharCode(0x0661), hero: 'side',
    mount(root) {
      i = 0;
      const s = h('section', 'game look');
      const t = h('h2', 'title game__title', 'The Collection'); t.dataset.reveal = '';
      const m1 = h('div', 'mask'); m1.append(t);
      const meta = h('div', 'game__meta'); meta.dataset.reveal = '';
      count = h('span', 'game__count');
      const track = h('span', 'look__track'); bar = h('i'); track.append(bar);
      meta.append(count, track, h('span', 'game__hint', 'Say it together'));
      const m2 = h('div', 'mask'); m2.append(meta);
      card = h('div', 'look__card');
      s.append(m1, m2, card);
      root.append(s);
      paint(1);
    },
    onKey(e) {
      if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key)) return move(1);
      if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) return move(-1);
      return false;
    },
    canLeave(dir) { return !move(dir); },
  };
})();

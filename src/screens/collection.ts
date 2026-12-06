// ١ The Collection: Play walks into the house; beside the table, the food words one at a
// time, like a lookbook (photo, Arabic, English). → moves through them; after the last
// one you walk out and on to Round 1.
import gsap from 'gsap';
import { collection } from '../content';
import { foodImage } from '../content/food-images';
import { ar, en } from '../ui/ar';
import { reducedMotion } from '../state';
import { housePage } from './house-page';
import { onDish, selectDish } from '../game/house';

/** Read more: a few words about each dish (English only). */
const MORE: Record<string, string> = {
  'food-coffee': 'Gahwa: lightly roasted coffee with cardamom, sometimes saffron, poured from the dallah into a small finjan. The host serves the guests first; gently shake your cup when you have had enough.',
  'food-sweets': 'Sweets such as luqaimat, little fried dough balls with date syrup, come with the coffee, and fill the table on Eid and at weddings.',
  'food-fruit': 'Fruit welcomes a guest and closes a meal: dates above all, and pomegranates, grapes and melons in their season.',
  'food-mango-juice': 'Fresh mango juice is a favourite of the juice shops in the UAE, often thick enough to eat with a spoon.',
  'food-fish': 'The Gulf has fed the coast for centuries: hammour and kingfish are grilled, or cooked with spiced rice.',
  'food-meat': 'Lamb is the heart of a feast: ouzi, whole roast lamb on rice, is served when guests are honoured.',
  'food-chicken': 'Chicken machboos, rice spiced with loomi (dried lime), is one of the best-loved home dishes in the Emirates.',
  'food-vegetables': 'Vegetables go into salads, stews and stuffed dishes; the markets sell them fresh every morning.',
  'food-soup': 'Lentil soup is the classic way to break the fast in Ramadan, served before the main meal.',
  'food-salad': 'A simple salad of tomato, cucumber and lettuce sits on almost every table, next to the bread.',
  'food-hummus': 'Chickpeas blended with tahini, lemon and garlic, finished with olive oil and eaten with Arabic bread.',
  'food-tabbouleh': 'A Levantine salad of parsley, mint, tomato and a little bulgur, dressed with lemon and olive oil.',
  'place-restaurant': 'Eating out is a family event in the UAE, often late in the evening.',
};

const h = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const pad = (n: number) => String(n).padStart(2, '0');
const tag = (g: string | null, n: string | null) => [g === 'f' ? 'feminine' : g === 'm' ? 'masculine' : '', n === 'pl' ? 'plural' : ''].filter(Boolean).join(' · ');
const list = collection;

export const collectionChapter = housePage({
  id: 'collection', label: 'The Collection', glyph: String.fromCharCode(0x0661),
  about: 'Come in and meet the food of the majlis: one dish at a time. Say each word together.',
  meta: `${list.length} words · say them together`,
  inner: () => {
    let i = 0, open = false;
    let card: HTMLElement, count: HTMLElement, bar: HTMLElement;
    function paint(dir: number) {
      const w = list[i];
      count.textContent = `${pad(i + 1)} / ${pad(list.length)}`;
      bar.style.transform = `scaleX(${(i + 1) / list.length})`;
      const inner = h('div', 'look__word');
      const src = foodImage(w.id);
      if (src) { const f = h('figure', 'look__photo'); const img = h('img') as HTMLImageElement; img.src = src; img.alt = w.english; f.append(img); inner.append(f); }
      inner.append(ar(w.arabic, 'p', 'look__ar'), en(w.english, 'p', 'look__en'), h('p', 'look__tag', tag(w.gender, w.number)));
      if (MORE[w.id]) {
        const more = h('details', 'look__more') as HTMLDetailsElement;
        if (open) more.open = true;
        more.append(h('summary', '', 'Read more'), en(MORE[w.id], 'p'));
        more.addEventListener('toggle', () => (open = more.open));
        inner.append(more);
      }
      selectDish(w.id); // light the dish on the table
      const old = card.firstElementChild;
      card.append(inner);
      if (reducedMotion) { old?.remove(); return; }
      if (old) gsap.to(old, { y: -24 * dir, opacity: 0, duration: 0.4, ease: 'power2.in', onComplete: () => old.remove() });
      gsap.from(inner.children, { y: 26 * dir, opacity: 0, duration: 0.8, ease: 'expo.out', stagger: 0.05, delay: old ? 0.15 : 0 });
    }
    return {
      mount(panel) {
        const head = h('header', 'pop__head');
        count = h('span', 'pop__count');
        const track = h('span', 'pop__track'); bar = h('i'); track.append(bar);
        head.append(track, count);
        card = h('div', 'look__card');
        panel.append(head, card, h('p', 'game__hint look__hint', '→ next word · ← back · click a dish on the table'));
        paint(1);
        // click a dish on the table: its card opens, with more to read
        onDish((id) => {
          const k = list.findIndex((w) => w.id === id);
          if (k < 0 || !card.isConnected) return;
          open = true;
          const dir = k >= i ? 1 : -1;
          i = k; paint(dir);
        });
      },
      next() { if (i >= list.length - 1) return false; i++; paint(1); return true; },
      prev() { if (i <= 0) return false; i--; paint(-1); return true; },
    };
  },
});

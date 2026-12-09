// ١ The Collection: Play walks into the house; beside the table, the food words one at a
// time, like a lookbook (photo, Arabic, English). → moves through them; after the last
// one you walk out and on to Round 1.
import gsap from 'gsap';
import { collection } from '../content';
import { ar, en, say } from '../ui/ar';
import { reducedMotion } from '../state';
import { sfx } from '../ui/sound';
import { housePage } from './house-page';
import { onDish, selectDish, focusDish, pourCoffee, shakeCup } from '../game/house';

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
const tag = (g: string | null, n: string | null) => [g === 'f' ? 'feminine' : g === 'm' ? 'masculine' : '', n === 'pl' ? 'plural' : ''].filter(Boolean).join(' · ');
const list = collection;

// the dishes on the table (every collection word that has a dish), in table order
const DISHES = ['food-coffee', 'food-fruit', 'food-sweets', 'food-mango-juice', 'food-hummus', 'food-tabbouleh',
  'food-meat', 'food-fish', 'food-chicken', 'food-soup', 'food-salad', 'food-vegetables'];
const dishes = DISHES.map((id) => list.find((w) => w.id === id)).filter((w) => !!w);
const plain = (s: string) => { const t = s.replace(/^the /, '').replace(/ \/.*$/, ''); return t.charAt(0).toUpperCase() + t.slice(1); };

export const collectionChapter = housePage({
  id: 'collection', label: 'كُلوا، كُلوا!', en: 'Eat, eat! The dishes', glyph: String.fromCharCode(0x0661), bare: true,
  about: 'Come in: the table is set with the food of the majlis. Pick up each dish, look closer, and say its name together.',
  meta: '',
  inner: () => {
    // the buttons act like → (so 'Done' walks out, just as the key does)
    const forward = () => dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    let i = -1;          // -1: the whole table; otherwise the dish looked at
    let panel: HTMLElement;
    const seen = new globalThis.Set<string>();

    function overview() {
      const box = h('div', 'dish');
      const t = say(h('h3', 'dish__title'), 'تفضّلوا', 'Come in, the table is set');
      const a = h('p', 'dish__about', 'Click a dish to look closer, and say its name together.');
      const go = say(h('button', 'dish__btn'), seen.size ? 'التالي' : 'ابدأ', '', 'next'); go.dataset.hover = '';
      go.addEventListener('click', forward);
      box.append(t, a, go);
      return box;
    }

    // after the last dish: the host's invitation. In the Emirates the host keeps offering: eat, eat more!
    let ate = false;
    function feast() {
      const box = h('div', 'dish');
      if (!ate) {
        box.append(say(h('h3', 'dish__title'), 'كُلوا، كُلوا!', 'Eat, eat!'));
        box.append(en('The host will not sit back until every guest has eaten. Take a little of everything, and tell the host it is good.', 'p', 'dish__about'));
        const eat = say(h('button', 'dish__btn'), 'نعم، شكراً', 'Yes, thank you: eat with the host'); eat.dataset.hover = '';
        eat.addEventListener('click', () => { ate = true; sfx.correct(); show2(dishes.length); });
        const prev = say(h('button', 'dish__btn dish__btn--quiet'), 'السابق', '', 'back'); prev.dataset.hover = '';
        prev.addEventListener('click', () => show(dishes.length - 1));
        const nav = h('div', 'dish__nav'); nav.append(prev, eat);
        box.append(nav);
      } else {
        // what a guest says when the meal is over: thank you, and may your table always be laid
        box.append(ar('شكراً، سفرة دايمة', 'p', 'dish__ar dish__ar--line'),
          en('“Thank you, may your table always be full.” What a guest says to the host after a meal: a wish of plenty and peace for the home.', 'p', 'dish__about'));
        const done = say(h('button', 'dish__btn'), 'مع السلامة', 'Step outside', 'next'); done.dataset.hover = '';
        done.addEventListener('click', forward);
        box.append(done);
      }
      return box;
    }

    function info(k: number) {
      const w = dishes[k];
      const box = h('div', 'dish');
      const g = tag(w.gender, w.number);
      box.append(
        ar(w.arabic, 'p', 'dish__ar'),
        en(plain(w.english), 'p', 'dish__en'),
      );
      if (g) box.append(h('p', 'dish__tag', g));
      if (MORE[w.id]) box.append(en(MORE[w.id], 'p', 'dish__more'));
      if (w.id === 'food-coffee') {
        // gahwa is poured for each guest in turn
        const pour = h('button', 'dish__btn dish__pour', 'Pour the coffee'); pour.dataset.hover = '';
        pour.addEventListener('click', () => pourCoffee());
        box.append(pour);
      }
      const nav = h('div', 'dish__nav');
      // back one dish (from the first: back to the whole table), and on
      const back = say(h('button', 'dish__btn dish__btn--quiet'), 'السابق', '', 'back'); back.dataset.hover = '';
      back.addEventListener('click', () => show(k - 1));
      const next = say(h('button', 'dish__btn'), 'التالي', '', 'next'); next.dataset.hover = '';
      next.addEventListener('click', forward);
      nav.append(back, next);
      box.append(nav);
      return box;
    }

    let shaking = false;
    function show(k: number) {
      if (shaking) return;
      // leaving the coffee: first the guest's custom, shaking the empty finjan to say 'enough, thank you'
      if (dishes[i]?.id === 'food-coffee' && k !== i && shakeCup()) {
        shaking = true;
        const note = h('p', 'dish__shake', 'You shake the empty cup: ');
        note.append(ar('شكراً', 'span', 'btn__ar'), en(' (enough, thank you)'));
        panel.querySelector('.dish')?.append(note);
        if (!reducedMotion) gsap.from(note, { y: 12, opacity: 0, duration: 0.6, ease: 'expo.out' });
        setTimeout(() => { shaking = false; if (panel.isConnected) { show2(k); } }, 2000);
        return;
      }
      show2(k);
    }
    function show2(k: number) {
      const dir = k > i ? 1 : -1;
      i = k;
      if (k >= 0 && k < dishes.length) seen.add(dishes[k].id);
      const dish = k >= 0 && k < dishes.length ? dishes[k].id : null;
      selectDish(dish);
      focusDish(dish);
      const box = k >= dishes.length ? feast() : k >= 0 ? info(k) : overview();
      // a soft crossfade: the old text lifts away where it stands (taken out of the flow, so nothing
      // jumps) while the new one settles in, line by line
      const olds = [...panel.children] as HTMLElement[];
      if (reducedMotion) { olds.forEach((o) => o.remove()); panel.append(box); return; }
      const pr = panel.getBoundingClientRect();
      for (const o of olds) {
        const r = o.getBoundingClientRect();
        gsap.killTweensOf(o); gsap.killTweensOf(o.children);
        Object.assign(o.style, { position: 'absolute', left: `${r.left - pr.left}px`, top: `${r.top - pr.top}px`, width: `${r.width}px`, pointerEvents: 'none' });
        gsap.to(o, { y: -12 * dir, opacity: 0, duration: 0.55, ease: 'power2.inOut', onComplete: () => o.remove() });
      }
      panel.append(box);
      gsap.fromTo(box.children, { y: 16 * dir, opacity: 0 }, { y: 0, opacity: 1, duration: 0.9, ease: 'power3.out', stagger: 0.06, delay: olds.length ? 0.22 : 0.1 });
    }

    const api = {
      mount(p: HTMLElement) {
        panel = p; i = -1;
        panel.style.position = 'relative';
        show(-1);
        onDish((id) => { const k = dishes.findIndex((w) => w.id === id); if (k >= 0 && panel.isConnected) show(k); },
          (id) => plain(dishes.find((w) => w.id === id)?.english ?? ''));
      },
      next() {
        if (i >= dishes.length) { if (ate) return false; ate = true; sfx.correct(); show2(dishes.length); return true; } // → eats, then walks out
        show(i + 1); return true;
      },
      prev() { if (i < 0) return false; show(i - 1); return true; },
      at() { return { i, seen: [...seen], ate }; },
      resume(s: unknown) {
        const r = s as { i?: number; seen?: string[]; ate?: boolean } | null;
        if (!r) return;
        r.seen?.forEach((id) => seen.add(id));
        ate = !!r.ate;
        if (typeof r.i === 'number' && r.i !== -1) show2(Math.max(-1, Math.min(dishes.length, r.i)));
      },
      onKey(e: KeyboardEvent) {
        if (e.key === 'Escape' && i >= 0) { show(-1); return true; } // Esc: back to the table first
        return false;
      },
    };
    return api;
  },
});

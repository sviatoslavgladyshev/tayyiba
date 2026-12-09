// ٥ The end of the evening, in the open air: you know the dishes, the coffee and the welcome now.
// No house to go into and no score: fireworks over the desert, and a goodbye.
import type { Chapter } from '../chapters';
import { ar, en, say } from '../ui/ar';
import { sfx } from '../ui/sound';
import { startFireworks } from '../ui/fireworks';

const h = (tag: string, cls = '') => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const line = (child: HTMLElement) => { const m = h('div', 'mask'); child.dataset.reveal = ''; m.append(child); return m; };

let fw: { stop(): void } | null = null;

export const awards: Chapter = {
  id: 'awards', label: 'العالم العربي', en: 'Welcome to the Arab world', glyph: String.fromCharCode(0x0665), mark: 'none', hero: 'side',
  mount(root) {
    const block = h('section', 'round finale');
    const t = say(h('h2', 'title round__title'), 'أهلاً وسهلاً في العالم العربي', 'Welcome to the Arab world');
    const about = h('p', 'round__about');
    about.append(
      document.createTextNode('You know the dishes, the coffee and the welcome now: how a host says '),
      ar('أهلاً وسهلاً', 'span', 'pop__inline-ar'), document.createTextNode(' and '), ar('كُلوا، كُلوا!', 'span', 'pop__inline-ar'),
      document.createTextNode(', and what a guest answers. Enjoy them at every table you are invited to.'),
    );
    const bye = h('p', 'finale__bye');
    bye.append(ar('شكراً، مع السلامة', 'span', 'finale__ar'), en('Thank you, and goodbye.', 'span', 'finale__en'));
    block.append(line(t), line(about), line(bye));
    root.append(block);
    // the sky lights up a moment after we land
    setTimeout(() => { if (block.isConnected && !fw) { fw = startFireworks(); sfx.fanfare(); } }, 1400);
  },
  unmount() { fw?.stop(); fw = null; },
  save() { return { inside: false, done: true }; },
};

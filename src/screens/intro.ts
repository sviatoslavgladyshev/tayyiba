import type { Chapter } from '../chapters';
import { word, introSentence } from '../content';
import { ar, en } from '../ui/ar';

const title = word('adj-tasty-f'); // «طيبة» — "tasty / good": the game's name, set small

/** Wrap an element so it can slide up out of a mask on reveal. */
const line = (child: HTMLElement) => {
  const m = document.createElement('div');
  m.className = 'mask';
  child.dataset.reveal = '';
  m.append(child);
  return m;
};

export const intro: Chapter = {
  id: 'intro',
  label: 'Intro',
  glyph: '', // no giant word on the first page: the 3D still life is the hero
  hero: 'hero',
  mount(root) {
    const block = document.createElement('section');
    block.className = 'intro';

    const h1 = document.createElement('h1');
    h1.className = 'intro__name';
    h1.append(ar(title.arabic, 'span', 'intro__name-ar'), document.createTextNode('Tayyiba'));

    const said = ar(introSentence.arabic, 'p', 'intro__ar');
    const gloss = en(introSentence.english, 'p', 'intro__en');

    block.append(line(h1), line(said), line(gloss));
    root.append(block);
  },
};

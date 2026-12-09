import type { Chapter } from '../chapters';
import { ar, en } from '../ui/ar';

const h = (tag: string, cls: string) => { const e = document.createElement(tag); e.className = cls; return e; };

// the game's name, set small: سفرة (Sufra), the spread of food a host lays out for guests
const TITLE = 'سفرة';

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
  label: 'أهلاً وسهلاً',
  en: 'Welcome',
  glyph: '', // no giant word on the first page: the 3D still life is the hero
  hero: 'hero',
  mount(root) {
    const block = document.createElement('section');
    block.className = 'intro';

    const h1 = document.createElement('h1');
    h1.className = 'intro__name';
    h1.append(ar(TITLE, 'span', 'intro__name-ar'), document.createTextNode('Sufra'));

    // the host's first words, as you arrive at the fire: welcome to my home
    const said = ar('أهلاً وسهلاً في بيتي', 'p', 'intro__ar');
    const gloss = en('Welcome to my home.', 'p', 'intro__en');
    // what the phrase means, and what a guest says back
    const note = h('p', 'intro__note');
    note.append(
      en('Ahlan wa sahlan: “you are among family, and on easy ground.” The first thing a host says to a guest. The guest answers ', 'span'),
      ar('شكراً', 'span', 'intro__note-ar'),
      en(' (thank you).', 'span'),
    );

    block.append(line(h1), line(said), line(gloss), line(note));
    root.append(block);
  },
};

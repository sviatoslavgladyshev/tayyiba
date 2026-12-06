// ٥ Awards: the two teams as an awards list (winner first), then → shows the words
// of the game. Only words from words.json appear; nothing pending from NEW_WORDS.md.
import gsap from 'gsap';
import type { Chapter } from '../chapters';
import { word, collection } from '../content';
import { ar, en } from '../ui/ar';
import { score, TEAM_NAME, type Team } from '../game/teams';
import { sfx } from '../ui/sound';
import { reducedMotion } from '../state';

const h = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

export const awards: Chapter = (() => {
  let page = 0, root: HTMLElement, sec: HTMLElement;

  function results() {
    const teams = (['gold', 'pearl'] as Team[]).sort((a, b) => score[b] - score[a]);
    const tie = score.gold === score.pearl;
    const wrap = h('div', 'awards__page');
    const list = h('ol', 'awards');
    teams.forEach((t, n) => {
      const li = h('li', `awards__row awards__row--${t}${!tie && n === 0 ? ' is-winner' : ''}`);
      const tok = h('i', 'awards__token'); tok.dataset.token = t;
      li.append(h('span', 'awards__rank', tie ? '—' : String(n + 1).padStart(2, '0')), tok, h('span', 'awards__team', TEAM_NAME[t]),
        h('span', 'awards__label', !tie && n === 0 ? 'Winner' : tie ? 'Tie' : 'Runner-up'), h('span', 'awards__pts', String(score[t])));
      list.append(li);
    });
    const thanks = h('div', 'awards__thanks');
    thanks.append(ar(word('adj-tasty-f').arabic, 'p', 'awards__ar'), en('Tayyiba! Thank you for playing.', 'p', 'awards__en'));
    wrap.append(list, thanks);
    return wrap;
  }

  function newWords() {
    const wrap = h('div', 'awards__page');
    wrap.append(h('p', 'game__hint words__head', 'The words of the game'));
    const grid = h('ul', 'words');
    collection.forEach((w) => {
      const li = h('li', 'words__item');
      li.append(ar(w.arabic, 'span', 'words__ar'), en(w.english, 'span', 'words__en'));
      grid.append(li);
    });
    wrap.append(grid);
    return wrap;
  }

  function show(p: number) {
    page = p;
    const body = sec.querySelector('.awards__body')!;
    body.replaceChildren(p === 0 ? results() : newWords());
    if (!reducedMotion) gsap.from(body.querySelectorAll('.awards__row, .awards__thanks > *, .words__item, .words__head'), { y: 22, opacity: 0, duration: 0.9, ease: 'expo.out', stagger: 0.05 });
  }

  return {
    id: 'awards', label: 'Awards', glyph: String.fromCharCode(0x0665), hero: 'side',
    mount(r) {
      root = r;
      sec = h('section', 'game awards-screen');
      const t = h('h2', 'title game__title', 'Awards'); t.dataset.reveal = '';
      const m = h('div', 'mask'); m.append(t);
      sec.append(m, h('div', 'awards__body'));
      root.append(sec);
      show(0);
      setTimeout(() => sfx.fanfare(), 1600);
    },
    onKey(e) {
      if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key) && page === 0) { show(1); return true; }
      if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key) && page === 1) { show(0); return true; }
      return false;
    },
    canLeave(dir) {
      if (dir > 0 && page === 0) { show(1); return false; }
      if (dir < 0 && page === 1) { show(0); return false; }
      return dir < 0;
    },
  };
})();

// ٥ Awards: Play walks into the house; beside the table, the two teams as an awards list
// (winner first), then → shows the words of the game. Only words from words.json
// appear; nothing pending from NEW_WORDS.md.
import gsap from 'gsap';
import { word, collection } from '../content';
import { ar, en } from '../ui/ar';
import { score, TEAM_NAME, type Team } from '../game/teams';
import { sfx } from '../ui/sound';
import { reducedMotion } from '../state';
import { housePage } from './house-page';

const h = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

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

export const awards = housePage({
  id: 'awards', label: 'Awards', glyph: String.fromCharCode(0x0665), last: true,
  about: 'Come in, sit down: the results are on the table. Who takes the gold, who the pearl?',
  meta: 'results · the words of the game',
  onPlay: () => setTimeout(() => sfx.fanfare(), 600),
  inner: () => {
    let page = 0, body: HTMLElement;
    function show(p: number) {
      page = p;
      body.replaceChildren(p === 0 ? results() : newWords());
      if (!reducedMotion) gsap.from(body.querySelectorAll('.awards__row, .awards__thanks > *, .words__item, .words__head'), { y: 22, opacity: 0, duration: 0.9, ease: 'expo.out', stagger: 0.04, delay: 0.2 });
    }
    return {
      mount(panel) { body = h('div', 'awards__body'); panel.append(body); show(0); },
      next() { if (page === 0) { show(1); return true; } return false; },
      prev() { if (page === 1) { show(0); return true; } return false; },
    };
  },
});

// A round of questions. Each question has a prompt and up to four options; the class
// answers out loud, the presenter clicks (or presses 1–4), the answer is revealed, and
// G / P gives the point to the team that got it. → goes to the next question; after the
// last one, → flies on to the next chapter.
import gsap from 'gsap';
import type { Chapter } from '../chapters';
import { sfx } from '../ui/sound';
import { award, type Team } from '../game/teams';
import { reducedMotion } from '../state';

export interface Option { node: () => HTMLElement; correct: boolean }
export interface ChoiceQ { kind: 'choice'; prompt: () => HTMLElement[]; options: Option[]; after?: () => HTMLElement[] }
export interface TilesQ { kind: 'tiles'; prompt: () => HTMLElement[]; tiles: (() => HTMLElement)[]; after?: () => HTMLElement[] }
export type Question = ChoiceQ | TilesQ;

const h = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const pad = (n: number) => String(n).padStart(2, '0');

/** Small seeded shuffle, so a rehearsal and the real class see the same order. */
export function shuffle<T>(a: T[], seed: number): T[] {
  const r = a.slice();
  let s = seed;
  for (let i = r.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor((s / 233280) * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

export function quiz(o: { id: string; label: string; glyph: string; hint: string; questions: () => Question[]; seconds?: number }): Chapter {
  let qs: Question[] = [];
  let i = 0, answered = false, pointGiven = false, lastStep = 0;
  let body: HTMLElement, meta: HTMLElement, ring: SVGCircleElement | null = null;
  let clock: gsap.core.Tween | null = null;
  let picked: number[] = []; // tiles picked so far

  const done = () => i >= qs.length - 1 && answered;

  function stopClock() { clock?.kill(); clock = null; }

  function render(animate: boolean) {
    stopClock();
    answered = false; pointGiven = false; picked = [];
    const q = qs[i];
    meta.querySelector('.game__count')!.textContent = `${pad(i + 1)} / ${pad(qs.length)}`;
    const wrap = h('div', 'game__q');
    const prompt = h('div', 'game__prompt');
    prompt.append(...q.prompt());
    wrap.append(prompt);

    if (q.kind === 'choice') {
      const list = h('ol', 'game__options');
      q.options.forEach((op, k) => {
        const li = h('li');
        const b = h('button', 'opt') as HTMLButtonElement;
        b.dataset.hover = '';
        b.append(h('span', 'opt__key', String(k + 1)), op.node());
        b.addEventListener('click', () => choose(k));
        li.append(b);
        list.append(li);
      });
      wrap.append(list);
    } else {
      const line = h('div', 'tiles__line'); line.setAttribute('dir', 'rtl');
      const bank = h('div', 'tiles__bank'); bank.setAttribute('dir', 'rtl');
      const order = shuffle(q.tiles.map((_, k) => k), 7 + i);
      if (order.every((k, n) => k === n)) order.reverse();
      order.forEach((k) => {
        const b = h('button', 'tile') as HTMLButtonElement;
        b.dataset.hover = '';
        b.append(q.tiles[k]());
        b.addEventListener('click', () => pickTile(k, b, line));
        bank.append(b);
      });
      wrap.append(line, bank);
    }
    const after = h('div', 'game__after');
    wrap.append(after);
    body.replaceChildren(wrap);

    if (animate && !reducedMotion) gsap.from(wrap.querySelectorAll('.game__prompt, .opt, .tile'), { y: 16, opacity: 0, duration: 0.7, ease: 'expo.out', stagger: 0.05 });
    if (o.seconds && ring) {
      const st = { f: 1 };
      ring.style.strokeDashoffset = '0';
      clock = gsap.to(st, {
        f: 0, duration: o.seconds, ease: 'none',
        onUpdate: () => { ring!.style.strokeDashoffset = String(100 - st.f * 100); },
        onComplete: () => { sfx.wrong(); reveal(-1); },
      });
    }
  }

  function choose(k: number) {
    const q = qs[i];
    if (answered || q.kind !== 'choice') return;
    q.options[k].correct ? sfx.correct() : sfx.wrong();
    reveal(k);
  }

  function pickTile(k: number, b: HTMLButtonElement, line: HTMLElement) {
    const q = qs[i];
    if (answered || q.kind !== 'tiles' || b.disabled) return;
    if (k !== picked.length) { sfx.wrong(); b.classList.remove('is-shake'); void b.offsetWidth; b.classList.add('is-shake'); return; }
    sfx.click();
    picked.push(k);
    b.disabled = true;
    line.append(q.tiles[k]());
    if (!reducedMotion) gsap.from(line.lastElementChild, { y: 12, opacity: 0, duration: 0.5, ease: 'expo.out' });
    if (picked.length === q.tiles.length) { sfx.correct(); reveal(0); }
  }

  /** Show the answer. k = the option chosen (-1: time ran out / presenter revealed). */
  function reveal(k: number) {
    if (answered) return;
    answered = true;
    stopClock();
    const q = qs[i];
    if (q.kind === 'choice') {
      body.querySelectorAll<HTMLButtonElement>('.opt').forEach((b, n) => {
        b.disabled = true;
        b.classList.add(q.options[n].correct ? 'is-correct' : n === k ? 'is-wrong' : 'is-dim');
      });
    } else {
      const line = body.querySelector('.tiles__line')!;
      line.replaceChildren(...q.tiles.map((t) => t()));
      line.classList.add('is-done');
      body.querySelectorAll<HTMLButtonElement>('.tile').forEach((b) => { b.disabled = true; b.classList.add('is-dim'); });
    }
    const after = body.querySelector('.game__after')!;
    if (q.after) after.append(...q.after());
    after.append(h('p', 'game__point', 'Point to: G Gold · P Pearl'));
    if (!reducedMotion) gsap.from(after.children, { y: 10, opacity: 0, duration: 0.6, ease: 'expo.out', stagger: 0.06 });
  }

  function point(t: Team) {
    if (!answered || pointGiven) return;
    pointGiven = true;
    award(t);
    sfx.click();
    const p = body.querySelector('.game__point');
    if (p) p.textContent = `+1 ${t === 'gold' ? 'Gold' : 'Pearl'}`;
  }

  /** → : reveal, then next question; returns false when the round is over. */
  function step(): boolean {
    const now = performance.now();
    if (now - lastStep < 500) return true;
    lastStep = now;
    if (!answered) { reveal(-1); return true; }
    if (i < qs.length - 1) { i++; render(true); return true; }
    return false;
  }

  return {
    id: o.id, label: o.label, glyph: o.glyph, hero: 'side',
    mount(root) {
      qs = o.questions();
      i = 0;
      const s = h('section', 'game');
      const head = h('div', 'mask');
      const title = h('h2', 'title game__title', o.label);
      title.dataset.reveal = '';
      head.append(title);
      meta = h('div', 'game__meta');
      meta.dataset.reveal = '';
      meta.append(h('span', 'game__count'), h('span', 'game__hint', o.hint));
      if (o.seconds) {
        meta.insertAdjacentHTML('beforeend', '<svg class="game__clock" viewBox="0 0 36 36" width="22" height="22"><circle cx="18" cy="18" r="13" pathLength="100"/></svg>');
        ring = meta.querySelector('circle');
      }
      const metaMask = h('div', 'mask'); metaMask.append(meta);
      body = h('div', 'game__body');
      s.append(head, metaMask, body);
      root.append(s);
      render(false);
    },
    unmount() { stopClock(); },
    onKey(e) {
      const k = e.key.toLowerCase();
      if (/^[1-4]$/.test(k)) {
        const q = qs[i];
        if (q.kind === 'choice' && +k <= q.options.length) choose(+k - 1);
        return true;
      }
      if (k === ' ') { reveal(-1); return true; }
      if (k === 'g') { point('gold'); return true; }
      if (k === 'p') { point('pearl'); return true; }
      if (['arrowright', 'arrowdown', 'pagedown'].includes(k)) return step();
      return false;
    },
    canLeave(dir) {
      if (dir < 0) return true;
      if (done()) return true;
      step();
      return false;
    },
  };
}

// A round of tasks, shown one at a time in a glass card that rises out of the night.
// Task kinds:
//   pick  – a photo / prompt and 2–4 answer cards (click, or keys 1–4)
//   gap   – an Arabic sentence with a gap; drag (or click) the right word into it
//   tiles – build the Arabic sentence by tapping the words in order
//   pairs – match photos to Arabic words (tap a photo, then its word)
//   swipe – a word card: swipe right = true, left = false (or keys 1 / 2), against the clock
// After each task the class says who got it first: tap the pearl or the gold (or press P / G)
// and the token flies to that team's score. → / scroll goes on.
import gsap from 'gsap';
import type { Chapter } from '../chapters';
import { sfx } from '../ui/sound';
import { ar, en } from '../ui/ar';
import { awardFrom, type Team } from '../game/teams';
import { reducedMotion } from '../state';
import { houseDoor, leaveHouse, onDoorClick } from '../game/house';

export interface PickQ { kind: 'pick'; image?: string; prompt: () => HTMLElement[]; options: { node: () => HTMLElement; correct: boolean }[]; after?: () => HTMLElement[] }
export interface GapQ { kind: 'gap'; before: string; after: string; options: string[]; answer: string; english: string }
export interface TilesQ { kind: 'tiles'; english: string; tiles: string[] }
export interface PairsQ { kind: 'pairs'; items: { id: string; image: string; arabic: string; english: string }[] }
export interface SwipeQ { kind: 'swipe'; image?: string; arabic: string; claim: string; truth: boolean; after?: string }
export type Question = PickQ | GapQ | TilesQ | PairsQ | SwipeQ;

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const pad = (n: number) => String(n).padStart(2, '0');
const anim = (t: gsap.TweenTarget, v: gsap.TweenVars) => (reducedMotion ? gsap.set(t, { ...v, duration: 0 }) : gsap.from(t, v));

/** Small seeded shuffle, so a rehearsal and the real class see the same order. */
export function shuffle<T>(a: T[], seed: number): T[] {
  const r = a.slice();
  let s = seed;
  for (let i = r.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = Math.floor((s / 233280) * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

export function quiz(o: { id: string; label: string; glyph: string; hint: string; about?: string; questions: () => Question[]; seconds?: number }): Chapter {
  let qs: Question[] = [];
  let i = 0, answered = false, pointGiven = false, lastStep = 0;
  let card: HTMLElement, body: HTMLElement, foot: HTMLElement, count: HTMLElement, ring: SVGCircleElement | null = null, bar: HTMLElement;
  let clock: gsap.core.Tween | null = null;
  let keyPick: ((n: number) => void) | null = null;   // what 1–4 does in the current task
  let revealFn: (() => void) | null = null;           // shows the right answer

  const stopClock = () => { clock?.kill(); clock = null; };

  /** Called by a task when it is answered (right or wrong) or revealed. */
  function resolved(ok: boolean | null, extra?: HTMLElement[]) {
    if (answered) return;
    answered = true;
    stopClock();
    keyPick = null;
    if (ok === true) sfx.correct(); else if (ok === false) sfx.wrong();
    card.classList.toggle('is-right', ok === true);
    card.classList.toggle('is-wrong', ok === false);
    const verdict = h('p', 'pop__verdict', ok === true ? 'Correct' : ok === false ? 'Not quite' : 'The answer');
    const who = h('div', 'pop__teams');
    who.append(h('span', 'pop__who', 'Who got it?'));
    (['pearl', 'gold'] as Team[]).forEach((t) => {
      const b = h('button', `pop__team pop__team--${t}`);
      b.dataset.hover = '';
      const tok = h('i'); tok.dataset.token = t;
      b.append(tok, h('span', '', t === 'gold' ? 'Gold' : 'Pearl'), h('kbd', '', t === 'gold' ? 'G' : 'P'));
      b.addEventListener('click', () => point(t));
      who.append(b);
    });
    const next = h('button', 'pop__next', i < qs.length - 1 ? 'Next' : 'Finish round');
    next.dataset.hover = '';
    next.addEventListener('click', () => step(true));
    who.append(next);
    foot.replaceChildren(verdict, ...(extra ?? []), who);
    anim(foot.children, { y: 12, opacity: 0, duration: 0.6, ease: 'expo.out', stagger: 0.05 });
  }

  function point(t: Team) {
    if (!answered || pointGiven) return;
    pointGiven = true;
    sfx.click();
    const from = foot.querySelector<HTMLElement>(`.pop__team--${t} i`)!;
    awardFrom(t, from);
    foot.querySelectorAll('.pop__team').forEach((b) => b.classList.toggle('is-chosen', b.classList.contains(`pop__team--${t}`)));
  }

  // ───────── task renderers ─────────

  function photo(src?: string) {
    if (!src) return null;
    const f = h('figure', 'pop__photo');
    const img = h('img'); img.src = src; img.alt = ''; img.draggable = false;
    f.append(img);
    return f;
  }

  function pick(q: PickQ) {
    const p = photo(q.image);
    if (p) body.append(p);
    const prompt = h('div', 'pop__prompt'); prompt.append(...q.prompt());
    const grid = h('div', `pop__options pop__options--${q.options.length}`);
    const btns = q.options.map((op, k) => {
      const b = h('button', 'ans');
      b.dataset.hover = '';
      b.append(h('span', 'ans__key', String(k + 1)), op.node());
      b.addEventListener('click', () => choose(k));
      tilt(b);
      grid.append(b);
      return b;
    });
    body.append(prompt, grid);
    const choose = (k: number) => {
      if (answered) return;
      btns.forEach((b, n) => { b.disabled = true; b.classList.add(q.options[n].correct ? 'is-correct' : n === k ? 'is-wrong' : 'is-dim'); });
      resolved(k >= 0 ? q.options[k].correct : null, q.after?.());
    };
    keyPick = (n) => n < q.options.length && choose(n);
    revealFn = () => choose(-1);
  }

  function gap(q: GapQ) {
    const line = h('div', 'gap'); line.setAttribute('dir', 'rtl');
    const hole = h('span', 'gap__hole');
    line.append(ar(q.before.trim(), 'span', 'gap__text'), hole, ar(q.after.trim(), 'span', 'gap__text'));
    const gloss = en(q.english, 'p', 'pop__gloss');
    const bank = h('div', 'gap__bank'); bank.setAttribute('dir', 'rtl');
    const chips = q.options.map((w, k) => {
      const c = h('button', 'chip');
      c.dataset.hover = '';
      c.append(ar(w, 'span', 'chip__ar'), h('span', 'chip__key', String(k + 1)));
      draggable(c, hole, () => tryWord(k));
      bank.append(c);
      return c;
    });
    body.append(h('p', 'pop__ask', 'Drag the right word into the gap'), line, gloss, bank);
    const tryWord = (k: number) => {
      if (answered) return;
      const ok = q.options[k] === q.answer;
      const chip = chips[k];
      if (!ok) {
        sfx.wrong();
        chip.classList.add('is-wrong'); chip.disabled = true;
        shake(chip);
        return; // one more try
      }
      flyInto(chip, hole, ar(q.answer, 'span', 'gap__word'));
      chips.forEach((c) => (c.disabled = true));
      resolved(!chips.some((c) => c.classList.contains('is-wrong')) ? true : false);
    };
    keyPick = (n) => n < q.options.length && tryWord(n);
    revealFn = () => { const k = q.options.indexOf(q.answer); flyInto(chips[k], hole, ar(q.answer, 'span', 'gap__word')); chips.forEach((c) => (c.disabled = true)); resolved(null); };
  }

  function tiles(q: TilesQ) {
    const line = h('div', 'tiles__line'); line.setAttribute('dir', 'rtl');
    const bank = h('div', 'tiles__bank'); bank.setAttribute('dir', 'rtl');
    let next = 0, mistakes = 0;
    const order = shuffle(q.tiles.map((_, k) => k), 7 + i);
    if (order.every((k, n) => k === n)) order.reverse();
    order.forEach((k) => {
      const b = h('button', 'tile');
      b.dataset.hover = '';
      b.append(ar(q.tiles[k], 'span', 'tile__ar'));
      b.addEventListener('click', () => {
        if (answered || b.disabled) return;
        if (k !== next) { sfx.wrong(); mistakes++; shake(b); return; }
        sfx.click();
        next++;
        b.disabled = true;
        flyInto(b, line, ar(q.tiles[k], 'span', 'tile__ar tile__placed'), true);
        if (next === q.tiles.length) { line.classList.add('is-done'); resolved(mistakes === 0); }
      });
      bank.append(b);
    });
    body.append(h('p', 'pop__ask', 'Tap the words in order'), en(q.english, 'p', 'pop__prompt-en'), line, bank);
    revealFn = () => {
      line.replaceChildren(...q.tiles.map((t) => ar(t, 'span', 'tile__ar tile__placed')));
      line.classList.add('is-done');
      bank.querySelectorAll<HTMLButtonElement>('.tile').forEach((b) => (b.disabled = true));
      resolved(null);
    };
  }

  function pairs(q: PairsQ) {
    const board = h('div', 'pairs');
    const pics = h('div', 'pairs__pics'), words = h('div', 'pairs__words');
    let sel: string | null = null, found = 0, mistakes = 0;
    const picEls = new Map<string, HTMLButtonElement>();
    q.items.forEach((it) => {
      const b = h('button', 'pairs__pic');
      b.dataset.hover = '';
      const img = h('img'); img.src = it.image; img.alt = it.english; img.draggable = false;
      b.append(img);
      b.addEventListener('click', () => {
        if (answered || b.disabled) return;
        sel = it.id;
        picEls.forEach((p) => p.classList.toggle('is-sel', p === b));
        sfx.hover();
      });
      picEls.set(it.id, b);
      pics.append(b);
    });
    shuffle(q.items, 5 + i).forEach((it) => {
      const w = h('button', 'pairs__word');
      w.dataset.hover = '';
      w.append(ar(it.arabic, 'span', 'pairs__ar'));
      w.addEventListener('click', () => {
        if (answered || w.disabled) return;
        if (!sel) { shake(w); return; }
        const p = picEls.get(sel)!;
        if (sel === it.id) {
          sfx.correct();
          found++;
          w.disabled = true; p.disabled = true;
          w.classList.add('is-matched'); p.classList.add('is-matched');
          p.classList.remove('is-sel');
          const tag = ar(it.arabic, 'span', 'pairs__tag'); p.append(tag);
          anim(tag, { y: 8, opacity: 0, duration: 0.5, ease: 'expo.out' });
          sel = null;
          if (found === q.items.length) resolved(mistakes === 0);
        } else { sfx.wrong(); mistakes++; shake(w); shake(p); }
      });
      words.append(w);
    });
    board.append(pics, words);
    body.append(h('p', 'pop__ask', 'Tap a dish, then its Arabic name'), board);
    revealFn = () => {
      q.items.forEach((it) => { const p = picEls.get(it.id)!; if (!p.classList.contains('is-matched')) { p.classList.add('is-matched'); p.append(ar(it.arabic, 'span', 'pairs__tag')); } });
      board.querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.disabled = true));
      resolved(null);
    };
  }

  function swipe(q: SwipeQ) {
    const deck = h('div', 'swipe');
    const c = h('div', 'swipe__card');
    const p = photo(q.image);
    if (p) c.append(p);
    c.append(ar(q.arabic, 'p', 'swipe__ar'), en(q.claim, 'p', 'swipe__claim'));
    const no = h('button', 'swipe__btn swipe__btn--no'); no.dataset.hover = ''; no.innerHTML = '<span>←</span> False <kbd>2</kbd>';
    const yes = h('button', 'swipe__btn swipe__btn--yes'); yes.dataset.hover = ''; yes.innerHTML = 'True <span>→</span> <kbd>1</kbd>';
    deck.append(c);
    const row = h('div', 'swipe__row'); row.append(no, yes);
    body.append(h('p', 'pop__ask', 'Swipe the card: true → or ← false'), deck, row);
    const decide = (says: boolean | null) => {
      if (answered) return;
      const ok = says === null ? null : says === q.truth;
      const dir = says === null ? 0 : says ? 1 : -1;
      gsap.to(c, { x: dir * 120, rotation: dir * 8, duration: 0.45, ease: 'power3.out' });
      c.classList.add(q.truth ? 'is-true' : 'is-false');
      const stamp = h('span', 'swipe__stamp', q.truth ? 'True' : 'False'); c.append(stamp);
      anim(stamp, { scale: 1.6, opacity: 0, duration: 0.5, ease: 'back.out(2)' });
      no.disabled = yes.disabled = true;
      resolved(ok, q.after ? [en(q.after, 'p', 'pop__gloss')] : undefined);
    };
    yes.addEventListener('click', () => decide(true));
    no.addEventListener('click', () => decide(false));
    // drag to swipe
    let sx = 0, dx = 0, down = false;
    c.addEventListener('pointerdown', (e) => { if (answered) return; down = true; sx = e.clientX; dx = 0; c.setPointerCapture(e.pointerId); c.classList.add('is-drag'); });
    c.addEventListener('pointermove', (e) => {
      if (!down) return;
      dx = e.clientX - sx;
      gsap.set(c, { x: dx, rotation: dx * 0.06 });
      c.style.setProperty('--lean', String(Math.max(-1, Math.min(1, dx / 120))));
    });
    const up = () => {
      if (!down) return;
      down = false; c.classList.remove('is-drag');
      if (Math.abs(dx) > 90) decide(dx > 0);
      else { gsap.to(c, { x: 0, rotation: 0, duration: 0.5, ease: 'elastic.out(1, 0.6)' }); c.style.setProperty('--lean', '0'); }
    };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    keyPick = (n) => n <= 1 && decide(n === 0);
    revealFn = () => decide(null);
  }

  // ───────── helpers: motion ─────────

  function shake(el: HTMLElement) { el.classList.remove('is-shake'); void el.offsetWidth; el.classList.add('is-shake'); }

  /** Pointer tilt toward the cursor on answer cards. */
  function tilt(el: HTMLElement) {
    if (reducedMotion) return;
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      gsap.to(el, { rotationY: x * 10, rotationX: -y * 10, y: -3, duration: 0.4, ease: 'power2.out', transformPerspective: 600 });
    });
    el.addEventListener('pointerleave', () => gsap.to(el, { rotationY: 0, rotationX: 0, y: 0, duration: 0.6, ease: 'elastic.out(1, 0.5)' }));
  }

  /** Move a copy of `from` into `target` (FLIP), leaving `content` there. */
  function flyInto(from: HTMLElement, target: HTMLElement, content: HTMLElement, append = false) {
    const a = from.getBoundingClientRect();
    if (append) target.append(content); else target.replaceChildren(content);
    target.classList.add('is-filled');
    from.classList.add('is-used');
    if (reducedMotion) return;
    const b = content.getBoundingClientRect();
    gsap.from(content, { x: a.left - b.left, y: a.top - b.top, scale: 1.1, duration: 0.7, ease: 'expo.out' });
  }

  /** Drag a chip onto the hole (or just click it). */
  function draggable(el: HTMLElement, hole: HTMLElement, drop: () => void) {
    let sx = 0, sy = 0, moved = false, down = false;
    el.addEventListener('pointerdown', (e) => { if ((el as HTMLButtonElement).disabled) return; down = true; moved = false; sx = e.clientX; sy = e.clientY; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      moved = true;
      el.classList.add('is-drag');
      gsap.set(el, { x: dx, y: dy, rotation: dx * 0.03 });
      const r = hole.getBoundingClientRect();
      hole.classList.toggle('is-over', e.clientX > r.left - 20 && e.clientX < r.right + 20 && e.clientY > r.top - 24 && e.clientY < r.bottom + 24);
    });
    el.addEventListener('pointerup', () => {
      if (!down) return;
      down = false;
      el.classList.remove('is-drag');
      const over = hole.classList.contains('is-over');
      hole.classList.remove('is-over');
      if (!moved || over) { gsap.set(el, { x: 0, y: 0, rotation: 0 }); drop(); }
      else gsap.to(el, { x: 0, y: 0, rotation: 0, duration: 0.6, ease: 'elastic.out(1, 0.6)' });
    });
  }

  // ───────── flow ─────────

  function render(animate: boolean) {
    stopClock();
    answered = false; pointGiven = false; keyPick = null; revealFn = null;
    card.classList.remove('is-right', 'is-wrong');
    const q = qs[i];
    count.textContent = `${pad(i + 1)} / ${pad(qs.length)}`;
    dots.forEach((d, n) => { d.classList.toggle('is-past', n < i); d.classList.toggle('is-now', n === i); });
    bar.style.transform = `scaleX(${(i + 1) / qs.length})`;
    body.replaceChildren(); foot.replaceChildren();
    body.className = `pop__body pop__body--${q.kind}`;
    ({ pick, gap, tiles, pairs, swipe } as Record<string, (q: Question) => void>)[q.kind](q);
    if (animate && !reducedMotion) {
      gsap.fromTo(card, { y: 30, opacity: 0, scale: 0.97, filter: 'blur(8px)' }, { y: 0, opacity: 1, scale: 1, filter: 'blur(0px)', duration: 0.9, ease: 'expo.out' });
      gsap.from(body.children, { y: 18, opacity: 0, duration: 0.8, ease: 'expo.out', stagger: 0.06, delay: 0.1 });
    }
    if (o.seconds && ring) {
      const st = { f: 1 };
      ring.style.strokeDashoffset = '0';
      clock = gsap.to(st, {
        f: 0, duration: o.seconds, ease: 'none',
        onUpdate: () => { ring!.style.strokeDashoffset = String(100 - st.f * 100); if (st.f < 0.3) card.classList.add('is-hurry'); },
        onComplete: () => revealFn?.(),
      });
      card.classList.remove('is-hurry');
    }
  }

  // ───────── landing → game page → round complete ─────────

  let mode: 'landing' | 'arena' | 'complete' = 'landing';
  let arena: HTMLElement | null = null, stage: HTMLElement;
  let dots: HTMLElement[] = [];

  function buildCard() {
    card = h('article', 'pop');
    const head = h('header', 'pop__head');
    count = h('span', 'pop__count');
    const track = h('span', 'pop__track'); bar = h('i'); track.append(bar);
    head.append(track, count);
    if (o.seconds) {
      head.insertAdjacentHTML('beforeend', '<svg class="pop__clock" viewBox="0 0 36 36" width="26" height="26"><circle cx="18" cy="18" r="13" pathLength="100"/></svg>');
      ring = head.querySelector('circle');
    } else ring = null;
    body = h('div', 'pop__body');
    foot = h('footer', 'pop__foot');
    card.append(head, body, foot);
    return card;
  }

  /** Open the game page: walk into the station's house and sit at its table (or, without
   *  the 3D scene, the desert blurs away); then the first task rises. */
  let entering = false;
  async function play() {
    if (arena || entering) return;
    mode = 'arena';
    i = 0;
    sfx.whoosh();
    document.documentElement.classList.add('in-arena');
    const house = houseDoor();
    if (house) {
      entering = true;
      await house.enterHouse();
      entering = false;
      if (mode !== 'arena' || arena) return;
    }
    arena = h('div', house ? `arena arena--room arena--${house.layout}` : 'arena');
    const bar_ = h('header', 'arena__bar');
    const glyph = h('span', 'arena__glyph', o.glyph); glyph.lang = 'ar';
    const title = h('h2', 'arena__title', o.label);
    const dl = h('div', 'arena__dots');
    dots = qs.map(() => { const d = h('i'); dl.append(d); return d; });
    const close = h('button', 'arena__close'); close.dataset.hover = ''; close.setAttribute('aria-label', 'Back to the desert'); close.innerHTML = house ? '<em>Step outside</em><span></span><span></span>' : '<span></span><span></span>';
    close.addEventListener('click', () => closeArena());
    bar_.append(glyph, title, dl, close);
    stage = h('main', 'arena__stage');
    stage.append(buildCard());
    arena.append(h('div', 'arena__bg'), bar_, stage);
    onDoorClick(() => closeArena()); // the door carpet: click it to step outside
    document.body.append(arena);
    document.documentElement.classList.add('in-arena');
    render(false);
    if (!reducedMotion) {
      gsap.fromTo(arena.querySelector('.arena__bg'), { opacity: 0 }, { opacity: 1, duration: 0.8, ease: 'power2.out' });
      gsap.from(bar_.children, { y: -16, opacity: 0, duration: 0.8, ease: 'expo.out', stagger: 0.05, delay: 0.15 });
      gsap.fromTo(card, { y: 60, opacity: 0, scale: 0.94, filter: 'blur(10px)' }, { y: 0, opacity: 1, scale: 1, filter: 'blur(0px)', duration: 1.1, ease: 'expo.out', delay: 0.2 });
    }
  }

  function closeArena(after?: () => void) {
    const a = arena;
    if (!a) { after?.(); return; }
    arena = null;
    stopClock();
    onDoorClick(null);
    // back out of the house; the desert page returns while the screen is dark
    const finish = () => { a.remove(); leaveHouse(() => document.documentElement.classList.remove('in-arena')).then(() => after?.()); };
    if (reducedMotion) finish();
    else gsap.to(a, { opacity: 0, duration: 0.5, ease: 'power2.in', onComplete: finish });
    if (mode !== 'complete') mode = 'landing';
    paintLanding();
  }

  function complete() {
    mode = 'complete';
    stopClock();
    sfx.fanfare();
    const done = h('div', 'arena__done');
    done.append(h('p', 'arena__kicker', 'Round complete'), h('h3', 'arena__done-title', o.label));
    const teams = h('div', 'arena__score');
    (['pearl', 'gold'] as Team[]).forEach((t) => {
      const el = h('div', `arena__team arena__team--${t}`);
      const tok = h('i'); tok.dataset.token = t;
      const n = document.querySelector(`.score__team--${t} b`)?.textContent ?? '0';
      el.append(tok, h('span', '', t === 'gold' ? 'Gold' : 'Pearl'), h('b', '', n));
      teams.append(el);
    });
    const go = h('button', 'pop__next arena__continue', 'Back to the desert');
    go.dataset.hover = '';
    go.addEventListener('click', () => step(true));
    done.append(teams, go);
    if (reducedMotion) stage.replaceChildren(done);
    else gsap.to(card, { y: -30, opacity: 0, duration: 0.4, ease: 'power2.in', onComplete: () => {
      stage.replaceChildren(done);
      gsap.from(done.children, { y: 24, opacity: 0, duration: 0.9, ease: 'expo.out', stagger: 0.08 });
    } });
  }

  /** → : play / reveal / next task / finish; returns false when the chapter may move on. */
  function step(force = false): boolean {
    const now = performance.now();
    if (!force && now - lastStep < 450) return true;
    lastStep = now;
    if (mode === 'landing') { play(); return true; }
    if (mode === 'complete') {
      closeArena(() => { if (force) { lastStep = 0; dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); } });
      return !!force; // keyboard: the chapter moves on right away
    }
    if (!answered) { revealFn?.(); return true; }
    if (i < qs.length - 1) {
      i++;
      if (reducedMotion) render(false);
      else gsap.to(card, { y: -24, opacity: 0, scale: 0.98, duration: 0.35, ease: 'power2.in', onComplete: () => render(true) });
      return true;
    }
    complete();
    return true;
  }

  // the landing in the desert: the round's name, a line about it, and Play
  let landing: HTMLElement;
  function paintLanding() {
    if (!landing) return;
    landing.classList.toggle('is-done', mode === 'complete');
    const lbl = landing.querySelector('.play__label');
    if (lbl) lbl.textContent = mode === 'complete' ? 'Play again' : 'Play';
  }

  return {
    id: o.id, label: o.label, glyph: o.glyph, hero: 'side',
    mount(root) {
      qs = o.questions();
      i = 0; mode = 'landing';
      landing = h('section', 'round');
      const t = h('h2', 'title round__title', o.label); t.dataset.reveal = '';
      const m1 = h('div', 'mask'); m1.append(t);
      const d = h('p', 'round__about', o.about ?? o.hint); d.dataset.reveal = '';
      const m2 = h('div', 'mask'); m2.append(d);
      const meta = h('p', 'round__meta', `${qs.length} tasks${o.seconds ? ` · ${o.seconds} s each` : ''} · teams Pearl & Gold`); meta.dataset.reveal = '';
      const m3 = h('div', 'mask'); m3.append(meta);
      const btn = h('button', 'play'); btn.dataset.hover = ''; btn.dataset.reveal = '';
      btn.innerHTML = '<span class="play__disc"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span><span class="play__label">Play</span>';
      btn.addEventListener('click', () => { mode = 'landing'; play(); });
      const m4 = h('div', 'mask round__btn'); m4.append(btn);
      landing.append(m1, m2, m3, m4);
      root.append(landing);
    },
    unmount() { onDoorClick(null); stopClock(); arena?.remove(); arena = null; entering = false; leaveHouse(); document.documentElement.classList.remove('in-arena'); },
    onKey(e) {
      const k = e.key.toLowerCase();
      if (entering) return true; // walking in: wait
      if (mode !== 'arena') {
        if (k === 'enter' || (k === ' ' && mode === 'landing')) { mode = 'landing'; play(); return true; }
        if (k === 'escape') return false;
        if (['arrowright', 'arrowdown', 'pagedown'].includes(k)) {
          if (mode === 'landing') return false; // scrolling flies on; only Play / Enter goes inside
          if (arena) { step(true); return true; } // walk out of the house first, then fly on
          return false;
        }
        return false;
      }
      if (k === 'escape') { closeArena(); return true; }
      if (/^[1-4]$/.test(k)) { keyPick?.(+k - 1); return true; }
      if (k === ' ') { revealFn?.(); return true; }
      if (k === 'g') { point('gold'); return true; }
      if (k === 'p') { point('pearl'); return true; }
      if (['arrowright', 'arrowdown', 'pagedown', 'enter'].includes(k)) return step();
      if (['arrowleft', 'arrowup', 'pageup'].includes(k)) return true; // stay in the game
      return false;
    },
    canLeave(dir) {
      if (entering) return false;
      if (mode === 'arena') { if (dir > 0) step(); return false; }
      if (dir < 0) return true;
      if (mode === 'landing') return true; // scroll = fly to the next step
      if (arena) { step(true); return false; } // walk out first, then fly on
      return true;
    },
  };
}

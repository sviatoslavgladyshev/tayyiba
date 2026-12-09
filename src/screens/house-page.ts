// A chapter that is played inside its station's house: in the desert you see the
// chapter's name, a line about it and Play; Play walks into the house and the page
// (the Collection's lookbook, the Awards…) opens beside the table.
// Rounds use the same pattern in quiz.ts; this is the lighter version for pages
// that are browsed, not scored.
import gsap from 'gsap';
import type { Chapter } from '../chapters';
import { sfx } from '../ui/sound';
import { reducedMotion } from '../state';
import { say } from '../ui/ar';
import { houseDoor, leaveHouse, onDish, onDoorClick } from '../game/house';

const h = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

export interface HouseInner {
  /** Build the page into the panel. */
  mount(panel: HTMLElement): void;
  /** → : move on inside the page; false when there is nothing further. */
  next(): boolean;
  /** ← : move back inside the page; false at the start. */
  prev(): boolean;
  /** Checkpoints: where the page is, and how to come back there. */
  at?(): unknown;
  resume?(s: unknown): void;
  onKey?(e: KeyboardEvent): boolean;
}

export function housePage(o: {
  id: string; label: string; en?: string; glyph: string; about: string; meta: string;
  inner: () => HouseInner;
  /** After the last page: walk out and go on to the next chapter (or just walk out). */
  last?: boolean;
  /** No card: the page's text stands directly in the room, like the pages outside. */
  bare?: boolean;
  onPlay?(): void;
}): Chapter {
  let mode: 'landing' | 'inside' = 'landing';
  let arena: HTMLElement | null = null, entering = false, lastStep = 0;
  let inner: HouseInner | null = null;
  let landing: HTMLElement;
  let done = false;
  let pending: unknown; // (a checkpoint's place, kept while we walk back in)

  async function play(resume?: unknown) {
    if (arena || entering) return;
    pending = resume;
    mode = 'inside';
    sfx.whoosh();
    document.documentElement.classList.add('in-arena');
    const house = houseDoor();
    if (house) {
      entering = true;
      await house.enterHouse();
      entering = false;
      if (mode !== 'inside' || arena) return;
    }
    arena = h('div', house ? `arena arena--room arena--${house.layout}` : 'arena');
    const bar = h('header', 'arena__bar');
    const glyph = h('span', 'arena__glyph', o.glyph); glyph.lang = 'ar';
    const close = h('button', 'arena__close'); close.dataset.hover = ''; close.setAttribute('aria-label', 'Back to the desert'); close.innerHTML = house ? '<em>Step outside</em><span></span><span></span>' : '<span></span><span></span>';
    close.addEventListener('click', () => closeArena());
    bar.append(glyph, h('h2', 'arena__title', o.label), close);
    const stage = h('main', 'arena__stage');
    const panel = h('article', o.bare ? `house-bare house-bare--${o.id}` : `pop house-pop house-pop--${o.id}`);
    stage.append(panel);
    arena.append(h('div', 'arena__bg'), bar, stage);
    document.body.append(arena);
    inner = o.inner();
    inner.mount(panel);
    if (resume !== undefined) inner.resume?.(resume);
    pending = undefined;
    onDoorClick(() => closeArena()); // the door carpet: click it to step outside
    o.onPlay?.();
    if (!reducedMotion) {
      gsap.fromTo(arena.querySelector('.arena__bg'), { opacity: 0 }, { opacity: 1, duration: 0.8, ease: 'power2.out' });
      gsap.from(bar.children, { y: -16, opacity: 0, duration: 0.8, ease: 'expo.out', stagger: 0.05, delay: 0.15 });
      gsap.fromTo(panel, { y: 60, opacity: 0, scale: 0.94 }, { y: 0, opacity: 1, scale: 1, duration: 1.1, ease: 'expo.out', delay: 0.2 });
    }
  }

  function closeArena(after?: () => void) {
    const a = arena;
    if (!a) { after?.(); return; }
    arena = null; inner = null; mode = 'landing'; onDish(null); onDoorClick(null);
    done = true;
    landing?.classList.add('is-done');
    const lbl = landing?.querySelector<HTMLElement>('.play__label'); if (lbl) say(lbl, 'تفضّلوا', '');
    const finish = () => { a.remove(); leaveHouse(() => document.documentElement.classList.remove('in-arena')).then(() => after?.()); };
    if (reducedMotion) finish();
    else gsap.to(a, { opacity: 0, duration: 0.5, ease: 'power2.in', onComplete: finish });
  }

  /** → inside: the page moves on; at its end, walk out (and on to the next chapter). */
  function forward() {
    const now = performance.now();
    if (now - lastStep < 420) return;
    lastStep = now;
    if (inner?.next()) return;
    closeArena(o.last ? undefined : () => dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })));
  }

  return {
    id: o.id, label: o.label, en: o.en, glyph: o.glyph, hero: 'side',
    save() { return { inside: mode === 'inside', step: inner?.at?.() ?? pending, done }; },
    restore(s) {
      done = !!s.done;
      if (s.inside) { play(s.step ?? undefined); return; }
      if (done) { landing?.classList.add('is-done'); const lbl = landing?.querySelector<HTMLElement>('.play__label'); if (lbl) say(lbl, 'تفضّلوا', ''); }
    },
    mount(root) {
      mode = 'landing'; done = false;
      landing = h('section', 'round');
      const t = say(h('h2', 'title round__title'), o.label, o.en ?? ''); t.dataset.reveal = '';
      const m1 = h('div', 'mask'); m1.append(t);
      const d = h('p', 'round__about', o.about); d.dataset.reveal = '';
      const m2 = h('div', 'mask'); m2.append(d);
      const m3 = h('div', 'mask');
      if (o.meta) { const meta = h('p', 'round__meta', o.meta); meta.dataset.reveal = ''; m3.append(meta); }
      const btn = h('button', 'play'); btn.dataset.hover = ''; btn.dataset.reveal = '';
      btn.innerHTML = '<span class="play__disc"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span><span class="play__label"></span>';
      say(btn.querySelector('.play__label') as HTMLElement, 'تفضّلوا', '');
      btn.addEventListener('click', () => play());
      const m4 = h('div', 'mask round__btn'); m4.append(btn);
      landing.append(m1, m2, m3, m4);
      root.append(landing);
    },
    unmount() { onDish(null); onDoorClick(null); arena?.remove(); arena = null; inner = null; entering = false; leaveHouse(); document.documentElement.classList.remove('in-arena'); },
    onKey(e) {
      if (entering) return true;
      const k = e.key.toLowerCase();
      if (mode === 'landing') {
        if (k === 'enter' || k === ' ') { play(); return true; }
        return false; // the chapter moves on as usual
      }
      if (inner?.onKey?.(e)) return true;
      if (k === 'escape') { closeArena(); return true; }
      if (['arrowright', 'arrowdown', 'pagedown', 'enter', ' '].includes(k)) { forward(); return true; }
      if (['arrowleft', 'arrowup', 'pageup'].includes(k)) { inner?.prev(); return true; }
      return false;
    },
    canLeave(dir) {
      if (entering) return false;
      if (mode === 'inside') { if (dir > 0) forward(); else inner?.prev(); return false; }
      return true;
    },
  };
}

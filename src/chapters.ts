// Chapter navigation with the "fade to black → Loading ٢ → numeral rises" transition.
import gsap from 'gsap';
import type { Hero } from './scene/hero';
import { reducedMotion } from './state';
import { sfx } from './ui/sound';
import type { ChapterState } from './game/progress';

/** How a line of text moves, in and out alike (only the direction is mirrored). */
const LINE = { duration: 0.9, ease: 'sine.inOut' }; // (the whole text together: no row-by-row cascade)
const SHIFT = 14; // px the text drifts while it fades (up as it comes in, on up as it goes)

export interface Chapter {
  id: string;
  /** The step's name on the bar and its landing: Arabic (from the approved words), e.g. «ماذا تأكل؟». */
  label: string;
  /** Its English gloss (small, hidden by E; also the tab title and screen readers). */
  en?: string;
  /** Giant glyph text drawn in the 3D scene (Arabic from content, or an Arabic-Indic numeral). */
  glyph: string;
  /** 'none': no giant glyph in the 3D scene (the last step: the oasis and the city are the view). */
  mark?: 'none';
  hero: 'hero' | 'side' | 'hidden';
  mount(root: HTMLElement): void;
  unmount?(): void;
  /** Return true if the chapter handled the key itself. */
  onKey?(e: KeyboardEvent): boolean;
  /** Return false to keep the wheel inside the chapter (e.g. scrolling the Collection). */
  canLeave?(dir: 1 | -1): boolean;
  /** Checkpoints: what to keep of this chapter (inside its house, how far, finished)… */
  save?(): ChapterState;
  /** …and how to come back to it after a reload (called once the scene is ready). */
  restore?(s: ChapterState): void;
}

export class Chapters {
  index = -1;
  private busy = false;
  /** The first screen is shown only once this settles (the home scene loaded), so it appears whole. */
  gate: Promise<unknown> = Promise.resolve();
  /** On the first screen the text waits for this too (the opening shot comes first). */
  textGate: Promise<unknown> = Promise.resolve();
  private root = document.querySelector('#stage') as HTMLElement;
  private veil = document.querySelector('#veil') as HTMLElement;
  private veilText = document.querySelector('#veil-text') as HTMLElement;

  constructor(private list: Chapter[], private hero: Hero | null, private onEnter: (c: Chapter, i: number) => void) {}

  get current() { return this.list[this.index]; }
  get count() { return this.list.length; }
  setHero(h: Hero | null) { this.hero = h; if (h && this.index >= 0) h.goTo(this.index, false); }

  async go(i: number) {
    if (this.busy || i < 0 || i >= this.list.length || i === this.index) return;
    this.busy = true;
    const first = this.index === -1;
    const next = this.list[i];
    if (!first) sfx.whoosh();

    let flight: Promise<void> | null = null;
    if (!first && !reducedMotion && this.hero) {
      // 3D on: no black veil. Text slides away, the camera flies through the garden
      // to the next station, and the new text rises as we arrive.
      await this.leave();
      flight = this.hero.goTo(i, true);
    } else if (!first && !reducedMotion) {
      this.veilText.textContent = `Loading ${next.glyph.length <= 2 ? next.glyph : ''}`.trim();
      await gsap.timeline()
        .set(this.veil, { pointerEvents: 'auto' })
        .add(this.leave())
        .to(this.veil, { opacity: 1, duration: 0.55, ease: 'power2.inOut' }, '-=0.2')
        .fromTo(this.veilText, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.4 }, '-=0.2')
        .then();
    }

    this.current?.unmount?.();
    this.root.replaceChildren();
    this.index = i;
    next.mount(this.root);
    this.root.dataset.chapter = next.id;
    if (!flight) this.hero?.goTo(i, false);
    this.onEnter(next, i);

    const reveal = [...this.root.children]; // (the whole text block moves as one: no line-by-line cut)
    if (flight) {
      gsap.set(reveal, { y: SHIFT, opacity: 0 });
      await new Promise((r) => setTimeout(r, 1500)); // reveal during the landing
      gsap.to(reveal, { y: 0, opacity: 1, ...LINE });
      flight.then(() => (this.busy = false));
      return;
    }
    if (first) { await this.gate; this.veil.classList.remove('is-booting'); }
    if (reducedMotion) {
      gsap.set(this.veil, { opacity: 0, pointerEvents: 'none' });
    } else {
      const tl = gsap.timeline()
        .to(this.veilText, { opacity: 0, duration: 0.3 })
        .to(this.veil, { opacity: 0, duration: first ? 1.6 : 0.9, ease: 'power2.out' }, '<')
        .set(this.veil, { pointerEvents: 'none' });
      const show = () => gsap.fromTo(reveal, { y: SHIFT, opacity: 0 }, { y: 0, opacity: 1, ...LINE });
      if (first) { gsap.set(reveal, { y: SHIFT, opacity: 0 }); this.textGate.then(show); }
      else tl.add(show(), 0.2);
    }
    setTimeout(() => (this.busy = false), reducedMotion ? 50 : 900);
  }

  /** The text leaves the way it came, mirrored: the whole block fades and drifts up a little
   *  (it came in drifting up from below), with the same time and curve. Nothing is clipped. */
  private leave() {
    const els = [...this.root.children];
    gsap.killTweensOf(els);
    return gsap.timeline().to(els, { y: -SHIFT, opacity: 0, ...LINE });
  }

  next() { this.go(this.index + 1); }
  prev() { this.go(this.index - 1); }
}

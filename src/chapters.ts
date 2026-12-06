// Chapter navigation with the "fade to black → Loading ٢ → numeral rises" transition.
import gsap from 'gsap';
import type { Hero } from './scene/hero';
import { reducedMotion } from './state';
import { sfx } from './ui/sound';
import { startTimer } from './ui/hud';

export interface Chapter {
  id: string;
  /** English label in the HUD, e.g. "The Collection". */
  label: string;
  /** Giant glyph text drawn in the 3D scene (Arabic from content, or an Arabic-Indic numeral). */
  glyph: string;
  hero: 'hero' | 'side' | 'hidden';
  mount(root: HTMLElement): void;
  unmount?(): void;
  /** Return true if the chapter handled the key itself. */
  onKey?(e: KeyboardEvent): boolean;
  /** Return false to keep the wheel inside the chapter (e.g. scrolling the Collection). */
  canLeave?(dir: 1 | -1): boolean;
}

export class Chapters {
  index = -1;
  private busy = false;
  /** The first screen is shown only once this settles (the home scene loaded), so it appears whole. */
  gate: Promise<unknown> = Promise.resolve();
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
    if (!first) { sfx.whoosh(); startTimer(); }

    let flight: Promise<void> | null = null;
    if (!first && !reducedMotion && this.hero) {
      // 3D on: no black veil. Text slides away, the camera flies through the garden
      // to the next station, and the new text rises as we arrive.
      await gsap.to(this.root.children, { y: -30, opacity: 0, duration: 0.45, ease: 'power2.in', stagger: 0.03 }).then();
      flight = this.hero.goTo(i, true);
    } else if (!first && !reducedMotion) {
      this.veilText.textContent = `Loading ${next.glyph.length <= 2 ? next.glyph : ''}`.trim();
      await gsap.timeline()
        .set(this.veil, { pointerEvents: 'auto' })
        .to(this.root.children, { y: -30, opacity: 0, duration: 0.45, ease: 'power2.in', stagger: 0.03 })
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

    const reveal = this.root.querySelectorAll('[data-reveal]');
    if (flight) {
      gsap.set(reveal, { yPercent: 110, opacity: 0 });
      await new Promise((r) => setTimeout(r, 1500)); // reveal during the landing
      gsap.to(reveal, { yPercent: 0, opacity: 1, duration: 1.2, ease: 'expo.out', stagger: 0.08 });
      flight.then(() => (this.busy = false));
      return;
    }
    if (first) { await this.gate; this.veil.classList.remove('is-booting'); }
    if (reducedMotion) {
      gsap.set(this.veil, { opacity: 0, pointerEvents: 'none' });
    } else {
      gsap.timeline()
        .to(this.veilText, { opacity: 0, duration: 0.3 })
        .to(this.veil, { opacity: 0, duration: first ? 1.6 : 0.9, ease: 'power2.out' }, '<')
        .set(this.veil, { pointerEvents: 'none' })
        .fromTo(reveal, { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1.2, ease: 'expo.out', stagger: 0.08 }, first ? 0.6 : 0.2);
    }
    setTimeout(() => (this.busy = false), reducedMotion ? 50 : 900);
  }

  next() { this.go(this.index + 1); }
  prev() { this.go(this.index - 1); }
}

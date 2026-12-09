// The opening cards, before the fire: a welcome, then how to play. Next / Begin (or Enter, →,
// Space; ← and Back return). The first card rises in; between cards the lines turn like a page:
// the old card's lines slide away one after another, the new card's lines follow in from the side.
// Resolves when Begin is pressed. While the cards are up, the camp is loading behind them.

const STEPS = [
  {
    body: `
      <p class="welcome__ar" lang="ar" dir="rtl">أهلاً وسهلاً</p>
      <h1 class="welcome__title">Welcome to Sufra</h1>
      <p class="welcome__lead">A five-minute game about food and Arab hospitality, around a fire in a desert camp at night.</p>`,
    next: ['التالي'],
  },
  {
    body: `
      <h2 class="welcome__title welcome__title--small">How to play</h2>
      <dl class="welcome__keys"></dl>
      <p class="welcome__note">Press <kbd>?</kbd> at any time to see this again.</p>`,
    next: ['يلا'],
  },
];

export function runWelcome(): Promise<void> {
  return new Promise((done) => {
    const root = document.createElement('section');
    root.id = 'welcome';
    root.className = 'welcome';
    root.setAttribute('aria-live', 'polite');
    document.body.append(root);
    let i = -1, busy = false;

    const show = async (k: number) => {
      if (busy || k < 0) return;
      busy = true;
      const old = root.querySelector('.welcome__card');
      const dir = k > i ? 1 : -1; // forward: out to the left, in from the right (and back the other way)
      root.style.setProperty('--dir', String(dir));
      root.classList.toggle('is-turning', !!old && k < STEPS.length);
      if (old) {
        old.classList.remove('is-in');
        old.classList.add('is-out');
        await wait(k >= STEPS.length ? 700 : 520); // (the new lines start while the last old ones leave)
        const gone = old; setTimeout(() => gone.remove(), 600);
      }
      if (k >= STEPS.length) { finish(); return; }
      i = k;
      const card = document.createElement('div');
      card.className = 'welcome__card';
      card.innerHTML = STEPS[k].body + `
        <nav class="welcome__nav">
          ${k > 0 ? `<button class="welcome__btn welcome__btn--quiet" data-hover data-back>← ${word('السابق')}</button>` : ''}
          <button class="welcome__btn" data-hover data-next>${word(STEPS[k].next[0])} →</button>
        </nav>
        <div class="welcome__dots" aria-hidden="true">${STEPS.map((_, j) => `<i class="${j === k ? 'is-on' : ''}"></i>`).join('')}</div>`;
      // how to play: the same keys as the help panel (one list, kept in one place)
      const keys = card.querySelector('.welcome__keys');
      const src = document.querySelector('#help dl');
      if (keys && src) keys.innerHTML = src.innerHTML;
      card.querySelector('[data-next]')!.addEventListener('click', () => show(i + 1));
      card.querySelector('[data-back]')?.addEventListener('click', () => show(i - 1));
      // each line moves on its own, a moment after the one above it
      [...card.children].forEach((el, j) => (el as HTMLElement).style.setProperty('--i', String(j)));
      root.append(card);
      void card.offsetWidth; // (start the fade from its first frame)
      card.classList.add('is-in');
      (card.querySelector('[data-next]') as HTMLElement).focus({ preventScroll: true });
      await wait(400);
      busy = false;
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (k === 'Enter' || k === ' ' || k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown') show(i + 1);
      else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') show(i - 1);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation(); // (the chapters must not move behind the cards)
    };
    addEventListener('keydown', onKey, true);

    const finish = () => {
      removeEventListener('keydown', onKey, true);
      root.classList.add('is-gone');
      setTimeout(() => root.remove(), 900);
      done();
    };

    // after the fonts, so the first card does not change its letters as it appears
    document.fonts.ready.then(() => wait(250)).then(() => show(0));
  });
}

/** A button word: Arabic only. */
const word = (arabic: string) => `<span class="ar btn__ar" lang="ar" dir="rtl">${arabic}</span>`;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

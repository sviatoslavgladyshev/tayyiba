// Every Arabic string goes through here: correct dir/lang, and the H (harakat) toggle.
import { settings, onChange } from '../state';
import { stripHarakat } from '../content';

const registry = new Map<HTMLElement, string>();

function paint(el: HTMLElement, s: string) {
  el.textContent = settings.harakat ? s : stripHarakat(s);
}

/** Create (or fill) an Arabic element. `text` must come from the content files. */
export function ar(text: string, tag = 'span', className = ''): HTMLElement {
  const el = document.createElement(tag);
  el.setAttribute('dir', 'rtl');
  el.setAttribute('lang', 'ar');
  el.className = `ar ${className}`.trim();
  registry.set(el, text);
  paint(el, text);
  return el;
}

/** English companion text — hidden by the E toggle. */
export function en(text: string, tag = 'span', className = ''): HTMLElement {
  const el = document.createElement(tag);
  el.setAttribute('lang', 'en');
  el.className = `en ${className}`.trim();
  el.textContent = text;
  return el;
}

/** A button or title in Arabic first, with a small English gloss (hidden by E), and an arrow. */
export function say(el: HTMLElement, arabic: string, english: string, arrow?: 'next' | 'back'): HTMLElement {
  el.replaceChildren(
    ...(arrow === 'back' ? [document.createTextNode('← ')] : []),
    ar(arabic, 'span', 'btn__ar'),
    ...(english ? [en(english, 'span', 'btn__en')] : []),
    ...(arrow === 'next' ? [document.createTextNode(' →')] : []),
  );
  return el;
}

onChange((_, key) => {
  if (key !== 'harakat') return;
  for (const [el, s] of registry) {
    if (!el.isConnected) { registry.delete(el); continue; }
    paint(el, s);
  }
});

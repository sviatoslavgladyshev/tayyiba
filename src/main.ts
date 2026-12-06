// Fonts are bundled (works offline). Only the Latin + Arabic subsets are included.
import '@fontsource/newsreader/latin-300.css';
import '@fontsource/newsreader/latin-400.css';
import '@fontsource/amiri/arabic-400.css';
import '@fontsource/amiri/arabic-700.css';
import '@fontsource/amiri/latin-400.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/instrument-serif/latin-400.css';
import '@fontsource/instrument-serif/latin-400-italic.css';
import '@fontsource/dm-mono/latin-400.css';
import './styles.css';

import { settings, toggle, set, onChange, reducedMotion } from './state';
import { initCursor } from './ui/cursor';
import { initHud, toggleFullscreen, toggleHelp } from './ui/hud';
import { ar } from './ui/ar';
import { Chapters, type Chapter } from './chapters';
import { intro } from './screens/intro';
import { collectionChapter } from './screens/collection';
import { round1, round2, round3 } from './screens/rounds';
import { awards } from './screens/awards';
import { initScoreHud } from './game/teams';
import type { Hero } from './scene/hero';
import { setHouseDoor } from './game/house';

const list: Chapter[] = [intro, collectionChapter, round1, round2, round3, awards];

// ---------- HUD paint per chapter ----------
const rail = document.querySelector('#rail') as HTMLElement;
const cue = document.querySelector('#scroll-cue') as HTMLElement;
const scoreEl = document.querySelector('#score') as HTMLElement;
initScoreHud(scoreEl);
const marks = list.map((c, i) => {
  const b = document.createElement('button');
  b.className = 'rail__mark';
  b.dataset.hover = '';
  b.setAttribute('aria-label', c.label);
  // the same numeral that glows in the scene (the intro is a dot)
  const num = document.createElement('span');
  num.className = 'rail__num';
  if (c.glyph) { num.lang = 'ar'; num.textContent = c.glyph; }
  else { num.hidden = true; b.classList.add('is-intro'); } // the intro is just its name, no mark
  const label = document.createElement('span');
  label.className = 'rail__label';
  label.innerHTML = `<span>${c.label}</span>`;
  b.append(num, label);
  b.addEventListener('click', () => chapters.go(i));
  rail.append(b);
  return b;
});

const chapters = new Chapters(list, null, (c, i) => {
  document.title = i === 0 ? 'Tayyiba' : `Tayyiba — ${c.label}`;
  marks.forEach((m, k) => { m.classList.toggle('is-current', k === i); m.classList.toggle('is-past', k < i); m.setAttribute('aria-current', String(k === i)); });
  cue.classList.toggle('is-gone', i !== 0);
  rail.classList.toggle('is-intro', i === 0); // the first screen is clean: no chapter list yet
  scoreEl.classList.toggle('is-hidden', i === 0);
  // Low-power still image shows the same giant glyph as the 3D scene.
  document.querySelector('.still__glyph')?.remove();
  if (c.glyph) document.querySelector('#still')!.prepend(ar(c.glyph, 'div', 'still__glyph'));
});


// ---------- 3D hero (off in low-power mode or without WebGL) ----------
const canvas = document.querySelector('#gl') as HTMLCanvasElement;
let hero: Hero | null = null;

function webglOK() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

// the loading screen: black with one thin line, until the home scene is ready (never more than 12 s)
let homeDone!: () => void;
const home = new Promise<void>((r) => (homeDone = r));
chapters.gate = Promise.race([home, new Promise((r) => setTimeout(r, 12000))]);
const bar = document.querySelector('.veil__bar') as HTMLElement;
let booting = true;
home.then(() => { booting = false; bar.style.setProperty('--p', '1'); });

async function applyPower() {
  const gl = webglOK();
  if (!gl) console.warn('Tayyiba: this browser has no WebGL2, so the 3D desert is off. Open the page in Chrome, Safari or Firefox.');
  const off = settings.lowPower || !gl;
  document.documentElement.dataset.gl = off ? 'off' : 'on';
  if (off) { hero?.stop(); chapters.setHero(null); setHouseDoor(null); homeDone(); return; }
  if (!hero) {
    await document.fonts.load('700 100px Amiri');
    const { Hero } = await import('./scene/hero');
    hero = new Hero(canvas, list.map((c) => ({ id: c.id, glyph: c.glyph, side: c.hero === 'side' })));
    const h = hero;
    h.home.then(() => setTimeout(homeDone, 350)); // (a few frames on screen first, so it appears settled)
    const tick = () => { if (!booting) return; bar.style.setProperty('--p', String(0.08 + 0.85 * h.progress)); requestAnimationFrame(tick); };
    tick();
  }
  chapters.setHero(hero);
  setHouseDoor(hero);
  hero.start();
}
onChange((_, k) => k === 'lowPower' && applyPower());
document.addEventListener('visibilitychange', () => {
  if (!hero || settings.lowPower) return;
  document.hidden ? hero.stop() : hero.start();
});

// ---------- keyboard (presenter) ----------
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (chapters.current?.onKey?.(e)) { e.preventDefault(); return; }
  switch (e.key) {
    case 'ArrowRight': case 'ArrowDown': case 'PageDown': chapters.next(); break;
    case 'ArrowLeft': case 'ArrowUp': case 'PageUp': chapters.prev(); break;
    case 't': case 'T': toggle('timerVisible'); break;
    case 'h': case 'H': toggle('harakat'); break;
    case 'e': case 'E': toggle('english'); break;
    case 'm': case 'M': toggle('sound'); break;
    case 'f': case 'F': toggleFullscreen(); break;
    case 'l': case 'L': toggle('lowPower'); break;
    case '?': case '/': toggleHelp(); break;
    case 'Escape': toggleHelp(false); break;
    default: return;
  }
  e.preventDefault();
});

// ---------- wheel / swipe to move between chapters ----------
let wheelLock = 0;
addEventListener('wheel', (e) => {
  const dir = Math.sign(e.deltaY) as 1 | -1;
  if (!dir || Math.abs(e.deltaY) < 12) return;
  if (chapters.current?.canLeave && !chapters.current.canLeave(dir)) return;
  const now = performance.now();
  if (now < wheelLock) return;
  wheelLock = now + 1400;
  dir > 0 ? chapters.next() : chapters.prev();
}, { passive: true });

let touchY = 0;
addEventListener('touchstart', (e) => (touchY = e.touches[0].clientY), { passive: true });
addEventListener('touchend', (e) => {
  if (document.documentElement.classList.contains('is-looking')) return; // dragging to look around the room
  const dy = touchY - e.changedTouches[0].clientY;
  if (Math.abs(dy) < 60) return;
  const dir = Math.sign(dy) as 1 | -1;
  if (chapters.current?.canLeave && !chapters.current.canLeave(dir)) return;
  dir > 0 ? chapters.next() : chapters.prev();
}, { passive: true });

// ---------- the ? button opens the help / presenter panel ----------
document.querySelector('#help-btn')!.addEventListener('click', () => toggleHelp());

// ---------- boot ----------
if (reducedMotion) document.documentElement.classList.add('reduced-motion');
initCursor();
initHud();
set('timerVisible', settings.timerVisible);
chapters.go(0);
applyPower();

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

import { settings, toggle, onChange, reducedMotion } from './state';
import { initCursor } from './ui/cursor';
import { runWelcome } from './ui/welcome';
import { startSparks } from './ui/sparks';
import { initHud, toggleFullscreen, toggleHelp } from './ui/hud';
import { ar } from './ui/ar';
import { Chapters, type Chapter } from './chapters';
import { intro } from './screens/intro';
import { collectionChapter } from './screens/collection';
import { round1, round2, round3 } from './screens/rounds';
import { awards } from './screens/awards';
import { preloadFood } from './content/food-images';
import { loadProgress, saveProgress, clearProgress } from './game/progress';
import type { Hero } from './scene/hero';
import { setHouseDoor } from './game/house';

const list: Chapter[] = [intro, collectionChapter, round1, round2, round3, awards];

// ---------- HUD paint per chapter ----------
const rail = document.querySelector('#rail') as HTMLElement;
const cue = document.querySelector('#scroll-cue') as HTMLElement;
// (no score: the game is for discovering the food and hospitality, not for competing)
const marks = list.map((c, i) => {
  const b = document.createElement('button');
  b.className = 'rail__mark';
  b.dataset.hover = '';
  b.setAttribute('aria-label', c.en ?? c.label);
  if (c.en) b.title = c.en;
  // the same numeral that glows in the scene (the intro is a dot)
  const num = document.createElement('span');
  num.className = 'rail__num';
  if (c.glyph) { num.lang = 'ar'; num.textContent = c.glyph; }
  else { num.hidden = true; b.classList.add('is-intro'); } // the intro is just its name, no mark
  const label = document.createElement('span');
  label.className = 'rail__label';
  label.append(ar(c.label, 'span', 'rail__ar'));
  b.append(num, label);
  b.addEventListener('click', () => chapters.go(i));
  rail.append(b);
  return b;
});

const chapters = new Chapters(list, null, (c, i) => {
  if (finished.has(i)) queueMicrotask(() => c.restore?.({ inside: false, done: true })); // (its landing: "Play again")
  document.title = i === 0 ? 'Sufra · Food & hospitality of the Arab world' : `Sufra — ${c.en ?? c.label}`;
  marks.forEach((m, k) => { m.classList.toggle('is-current', k === i); m.classList.toggle('is-past', k < i); m.setAttribute('aria-current', String(k === i)); });
  cue.classList.toggle('is-gone', i !== 0);
  rail.classList.toggle('is-intro', i === 0); // the first screen is clean: no chapter list yet
  paintDone();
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

// The opening: a welcome and how to play (the camp loads behind them); then, in the dark, the
// man by the fire strikes flint and a few sparks fly into the pit; once the camp is ready the
// fire catches, the dark lifts around it, the camera draws back, and only then the title and
// the controls come in. Nothing moves the chapters until it is over.
let homeDone!: () => void;
const home = new Promise<void>((r) => (homeDone = r));
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
let opening = true;
let heroWaitOver = false;
let heroMade!: () => void;
const made = new Promise<void>((r) => (heroMade = r));
// A checkpoint (the page was reloaded mid-game): no welcome, no opening; once the desert is in,
// straight back to that step: the same chapter, inside its house if we were, the same task or dish.
const cp = loadProgress();
const resuming = !!cp && (cp.chapter > 0 || cp.inside);
const begun = resuming ? Promise.resolve() : runWelcome();
const caught = begun.then(async () => {
  if (!hero && document.documentElement.dataset.gl !== 'off') await Promise.race([made, wait(4000)]);
  if (!hero) heroWaitOver = true; // (a 3D scene that comes later must not start the opening over: it just appears)
  if (resuming) {
    hero?.resume();
    // (the step may be far down the route: the whole desert, and the insides, must be in)
    await Promise.race([home, wait(20000)]);
    if (hero) await Promise.race([hero.ready, wait(20000)]);
    return;
  }
  hero?.begin();
  const sparks = hero && !reducedMotion ? startSparks(() => hero!.sparkPoints()) : null;
  // a few strikes at least; and the camp must be in (and the rest of the desert, if it started)
  await Promise.all([wait(sparks ? 1900 : 0), Promise.race([home, wait(20000)])]);
  if (hero?.restLoading) await Promise.race([hero.ready, wait(15000)]);
  sparks?.end();
  hero?.ignite();
});
chapters.gate = caught;
chapters.textGate = caught.then(() => (hero && !reducedMotion && !resuming ? Promise.race([hero.opening, wait(14000)]) : undefined)).then(() => {
  opening = false;
  document.documentElement.classList.remove('opening');
  preloadFood(); // (the task photos, quietly, so each is ready before its card)
  if (resuming && cp) {
    chapters.current?.restore?.(cp);
  }
});

// ---------- checkpoints: saved every moment of the game, and when the page goes away ----------
const finished = new Set<number>(resuming ? cp!.finished : []);
let saving = true;
function checkpoint() {
  if (opening || !saving || chapters.index < 0) return;
  const st = chapters.current?.save?.() ?? { inside: false };
  if (st.done && !finished.has(chapters.index)) { finished.add(chapters.index); paintDone(); }
  saveProgress({ chapter: chapters.index, inside: st.inside, step: st.step, done: st.done, finished: [...finished] });
}
setInterval(checkpoint, 1000);
addEventListener('pagehide', checkpoint);
document.addEventListener('visibilitychange', () => { if (document.hidden) checkpoint(); });
/** Start over: forget the checkpoint and begin again from the welcome. */
function startOver() { saving = false; clearProgress(); location.reload(); }
document.querySelector('#t-restart')?.addEventListener('click', startOver);

/** The steps already completed turn green on the bar. */
function paintDone() { marks.forEach((m, k) => m.classList.toggle('is-done', finished.has(k))); }

async function applyPower() {
  const gl = webglOK();
  if (!gl) console.warn('Sufra: this browser has no WebGL2, so the 3D desert is off. Open the page in Chrome, Safari or Firefox.');
  const off = settings.lowPower || !gl;
  document.documentElement.dataset.gl = off ? 'off' : 'on';
  if (off) { hero?.stop(); chapters.setHero(null); setHouseDoor(null); homeDone(); return; }
  if (!hero) {
    await document.fonts.load('700 100px Amiri');
    const { Hero } = await import('./scene/hero');
    hero = new Hero(canvas, list.map((c) => ({ id: c.id, glyph: c.glyph, side: c.hero === 'side', mark: c.mark })));
    const h = hero;
    heroMade();
    // made in time: the opening uses it (begin). Made late (slow load, or low power switched off
    // later): the opening is over or went on without it, so the desert is simply there, lit.
    begun.then(() => (heroWaitOver ? h.resume() : h.begin()));
    h.home.then(() => setTimeout(homeDone, 350)); // (a few frames on screen first, so it appears settled)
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
  if (e.metaKey || e.ctrlKey || e.altKey || opening) return;
  if (chapters.current?.onKey?.(e)) { e.preventDefault(); return; }
  switch (e.key) {
    case 'ArrowRight': case 'ArrowDown': case 'PageDown': chapters.next(); break;
    case 'ArrowLeft': case 'ArrowUp': case 'PageUp': chapters.prev(); break;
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
  if (opening) return;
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
  if (opening || document.documentElement.classList.contains('is-looking')) return; // (dragging to look around the room)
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
chapters.go(resuming ? Math.min(cp!.chapter, list.length - 1) : 0);
applyPower();

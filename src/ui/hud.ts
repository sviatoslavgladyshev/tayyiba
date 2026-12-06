// Presenter HUD: timer, toggles, sound switch, help overlay, fullscreen.
import { settings, set, toggle, onChange } from '../state';
import { sfx } from './sound';

const TOTAL = 5 * 60;
let remaining = TOTAL;
let running = false;
let last = 0;

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

export function startTimer() { if (!running) { running = true; last = performance.now(); } }
export function toggleTimerRun() { running ? (running = false) : startTimer(); paintTimer(); }
export function resetTimer() { running = false; remaining = TOTAL; paintTimer(); }

function paintTimer() {
  const el = $('#timer');
  const s = Math.max(0, Math.ceil(remaining));
  $('#timer-text').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  // the ring disappears as time passes
  const f = Math.max(0, remaining) / TOTAL;
  $('#timer-arc').style.strokeDashoffset = String(100 - f * 100);
  el.classList.toggle('is-running', running);
  el.classList.toggle('is-late', remaining <= 60);
  el.classList.toggle('is-over', remaining <= 0);
}

function tick(now: number) {
  if (running) {
    remaining -= (now - last) / 1000;
    last = now;
    paintTimer();
  }
  requestAnimationFrame(tick);
}

export function initHud() {
  paintTimer();
  requestAnimationFrame(tick);
  $('#timer').addEventListener('click', toggleTimerRun);
  $('#timer').addEventListener('dblclick', resetTimer);

  const bindToggle = (id: string, key: 'harakat' | 'english' | 'lowPower') => {
    const b = $(`#${id}`);
    const paint = () => b.setAttribute('aria-pressed', String(settings[key]));
    b.addEventListener('click', () => { toggle(key); sfx.click(); });
    onChange((_, k) => k === key && paint());
    paint();
  };
  bindToggle('t-harakat', 'harakat');
  bindToggle('t-english', 'english');
  bindToggle('t-lowpower', 'lowPower');

  // Sound: one icon button (speaker with waves = on, crossed = off). Starts off.
  const snd = $('#sound');
  const paintSound = () => snd.setAttribute('aria-pressed', String(settings.sound));
  snd.addEventListener('click', () => { set('sound', !settings.sound); if (settings.sound) sfx.click(); });
  onChange((_, k) => k === 'sound' && paintSound());
  paintSound();

  $('#t-fullscreen').addEventListener('click', toggleFullscreen);
  $('#help').addEventListener('click', (e) => { if (e.target === e.currentTarget) toggleHelp(false); });

  const paintTimerVis = () => $('#timer').classList.toggle('is-hidden', !settings.timerVisible);
  onChange((_, k) => k === 'timerVisible' && paintTimerVis());
  paintTimerVis();
}

export function toggleFullscreen() {
  const d = document as Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void };
  const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  if (document.fullscreenElement || d.webkitFullscreenElement) (document.exitFullscreen ?? d.webkitExitFullscreen)?.call(document);
  else (el.requestFullscreen ?? el.webkitRequestFullscreen)?.call(el);
}

export function toggleHelp(force?: boolean) {
  const h = $('#help');
  const open = force ?? !h.classList.contains('is-open');
  h.classList.toggle('is-open', open);
  h.setAttribute('aria-hidden', String(!open));
}

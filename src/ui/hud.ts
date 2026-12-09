// Presenter HUD: toggles, sound switch, help overlay, fullscreen.
import { settings, set, toggle, onChange } from '../state';
import { sfx } from './sound';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

export function initHud() {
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

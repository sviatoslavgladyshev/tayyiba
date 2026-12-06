// Presenter settings, persisted so a page reload during class keeps your choices.
type Settings = {
  harakat: boolean;
  english: boolean;
  sound: boolean;
  lowPower: boolean;
  timerVisible: boolean;
};

const KEY = 'tayyiba:settings';
const defaults: Settings = { harakat: true, english: true, sound: false, lowPower: false, timerVisible: true };

const saved = (() => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; }
})();

export const settings: Settings = { ...defaults, ...saved, sound: false, lowPower: false }; // sound always needs a click first; the 3D always starts on (a stray L must not hide it for good)

type Listener = (s: Settings, key: keyof Settings) => void;
const listeners = new Set<Listener>();

export function set<K extends keyof Settings>(key: K, value: Settings[K]) {
  settings[key] = value;
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ }
  document.documentElement.dataset[key] = String(value);
  listeners.forEach((l) => l(settings, key));
}
export const toggle = (key: keyof Settings) => set(key, !settings[key]);
export const onChange = (l: Listener) => { listeners.add(l); return () => listeners.delete(l); };

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Reflect settings on <html data-*> so CSS can react (e.g. hide English).
for (const k of Object.keys(settings) as (keyof Settings)[]) document.documentElement.dataset[k] = String(settings[k]);

// Food photos (Wikimedia Commons, see CREDITS.md), bundled so the game works offline.
const files = import.meta.glob('../assets/food/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** Photo URL for a word id like "food-hummus", if there is one. */
export function foodImage(id: string): string | undefined {
  return files[`../assets/food/${id}.webp`];
}

// All the photos are fetched and decoded in the background, a few at a time when the page is
// idle, so a task's photo is already there when its card rises (no empty box, no late pop).
const kept: HTMLImageElement[] = []; // (held, so the decoded pictures stay in memory)
let started = false;
export function preloadFood() {
  if (started) return;
  started = true;
  const urls = Object.values(files);
  const idle = (f: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 1500 }) : setTimeout(f, 200));
  const next = () => {
    const url = urls.shift();
    if (!url) return;
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    kept.push(img);
    img.decode().catch(() => {}).finally(() => idle(next));
  };
  idle(next);
}

/** A photo that fades in once it is decoded; if it fails, its frame simply stays empty. */
export function photoImg(src: string, alt = ''): HTMLImageElement {
  const img = document.createElement('img');
  img.alt = alt;
  img.draggable = false;
  img.decoding = 'async';
  img.className = 'photo';
  img.src = src;
  const shown = () => img.classList.add('is-loaded');
  if (img.complete && img.naturalWidth) shown();
  else {
    img.addEventListener('load', shown, { once: true });
    img.addEventListener('error', () => img.classList.add('is-failed'), { once: true });
  }
  return img;
}

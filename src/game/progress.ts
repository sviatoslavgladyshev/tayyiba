// Checkpoints: where the class is in the game (the chapter, inside the house or not, which task
// or dish), kept in this browser. A reload, or the browser closing by
// mistake, comes back to exactly that step. "Start over" (in the ? panel) clears it.

/** What a chapter keeps of itself: inside its house or not, how far along, finished or not. */
export interface ChapterState { inside: boolean; step?: unknown; done?: boolean }

export interface Progress extends ChapterState {
  v: 1;
  chapter: number;
  /** the other chapters that were finished (their landing shows "Play again") */
  finished: number[];
  t: number;
}

const KEY = 'tayyiba:progress';
const MAX_AGE = 12 * 60 * 60 * 1000; // a checkpoint from yesterday's class is not resumed

export function loadProgress(): Progress | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Progress | null;
    if (!p || p.v !== 1 || typeof p.chapter !== 'number' || Date.now() - p.t > MAX_AGE) return null;
    return p;
  } catch { return null; }
}

export function saveProgress(p: Omit<Progress, 'v' | 't'>) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...p, v: 1, t: Date.now() })); } catch { /* private mode */ }
}

export function clearProgress() {
  try { localStorage.removeItem(KEY); } catch { /* private mode */ }
}

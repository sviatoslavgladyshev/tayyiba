import { tokens } from '../scene/tokens';

// Class mode: two teams. After each question the presenter presses G or P (or clicks a
// team in the top-left) to give the point to the team that answered first.
export type Team = 'gold' | 'pearl';
export const TEAM_NAME: Record<Team, string> = { gold: 'Team Gold', pearl: 'Team Pearl' };

export const score: Record<Team, number> = { gold: 0, pearl: 0 };
type Listener = (team: Team | null) => void;
const listeners = new Set<Listener>();
export const onScore = (l: Listener) => { listeners.add(l); return () => listeners.delete(l); };

export function award(team: Team, delta = 1) {
  score[team] = Math.max(0, score[team] + delta);
  listeners.forEach((l) => l(team));
}
/** Give a point with a flourish: the team's token flies from `from` to the score corner. */
export function awardFrom(team: Team, from: HTMLElement) {
  const to = document.querySelector<HTMLElement>(`.score__team--${team} i`);
  const t = tokens();
  if (!t || !to) { award(team); return; }
  t.fly(team, from, to).then(() => award(team));
}

export function resetScore() {
  score.gold = score.pearl = 0;
  listeners.forEach((l) => l(null));
}

/** The small score in the top-left corner. */
export function initScoreHud(el: HTMLElement) {
  el.className = 'score';
  el.innerHTML = (['gold', 'pearl'] as Team[]).map((t) =>
    `<button class="score__team score__team--${t}" data-team="${t}" data-hover title="Give a point (${t === 'gold' ? 'G' : 'P'})">
      <i data-token="${t}"></i><span>${t === 'gold' ? 'Gold' : 'Pearl'}</span><b>0</b></button>`).join('');
  el.querySelectorAll<HTMLButtonElement>('.score__team').forEach((b) => b.addEventListener('click', () => award(b.dataset.team as Team)));
  tokens();
  onScore((team) => {
    (['gold', 'pearl'] as Team[]).forEach((t) => { el.querySelector(`.score__team--${t} b`)!.textContent = String(score[t]); });
    if (!team) return;
    const b = el.querySelector(`.score__team--${team}`)!;
    b.classList.remove('is-bump'); void (b as HTMLElement).offsetWidth; b.classList.add('is-bump');
    tokens()?.bump(b.querySelector('i') as HTMLElement);
  });
}

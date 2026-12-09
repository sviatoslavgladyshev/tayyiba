// The opening's sparks: in the dark, the man by the fire strikes flint over the pit. A few
// sparks at a time leap from his hands (just off the left of the shot), arc into the pit,
// glow a moment on the kindling and go out; some cool and fade in the air before they land.
// They are animated by the browser itself (transform and opacity only), so they keep flying
// smoothly even while the camp is still loading and the page is busy.

export type SparkPoints = { from: { x: number; y: number }; to: { x: number; y: number } };

const CYCLE = 4200;                                   // the strikes repeat every 4.2 s
const STRIKES = [120, 650, 1250, 1750, 2450, 2950, 3600]; // (quick, uneven: a hand striking)

export function startSparks(where: () => SparkPoints) {
  const box = document.createElement('div');
  box.id = 'sparks';
  box.setAttribute('aria-hidden', 'true');
  document.body.append(box);
  const anims: Animation[] = [];

  const build = () => {
    anims.forEach((a) => a.cancel());
    anims.length = 0;
    box.textContent = '';
    const { from, to } = where();
    const u = Math.min(innerWidth, innerHeight) / 800;
    const g = 1700 * u;
    for (const at of STRIKES) {
      // the strike itself: a small warm flash at his hands
      const flash = document.createElement('b');
      box.append(flash);
      const fo = at / CYCLE, pos = `translate(${from.x}px, ${from.y}px)`;
      anims.push(flash.animate([
        { opacity: 0, transform: `${pos} scale(0.4)`, offset: 0 },
        { opacity: 0, transform: `${pos} scale(0.4)`, offset: fo },
        { opacity: 0.55, transform: `${pos} scale(${0.6 * u + 0.2})`, offset: fo + 30 / CYCLE },
        { opacity: 0, transform: `${pos} scale(${0.9 * u + 0.2})`, offset: fo + 240 / CYCLE },
        { opacity: 0, transform: `${pos} scale(0.4)`, offset: 1 },
      ], { duration: CYCLE, iterations: Infinity }));

      const n = 4 + Math.floor(Math.random() * 5);
      for (let k = 0; k < n; k++) {
        const el = document.createElement('i');
        const len = (6 + Math.random() * 8) * u, th = Math.max(1.3, (1.5 + Math.random()) * u);
        el.style.cssText = `width:${len}px;height:${th}px;margin:${-th / 2}px 0 0 ${-len}px`;
        box.append(el);
        // a ballistic arc from his hands toward the kindling, each a little different
        const T = 0.24 + Math.random() * 0.24;                        // seconds of flight (quick)
        const tx = to.x + (Math.random() - 0.5) * 70 * u, ty = to.y + (Math.random() - 0.5) * 16 * u;
        const x0 = from.x + (Math.random() - 0.5) * 6 * u, y0 = from.y + (Math.random() - 0.5) * 6 * u;
        const vx = (tx - x0) / T, vy = (ty - y0 - 0.5 * g * T * T) / T;
        const dies = Math.random() < 0.35 ? 0.5 + Math.random() * 0.4 : 1; // some go out in the air
        const glow = 0.35 + Math.random() * 0.45;                     // then a moment on the kindling
        const delay = at + Math.random() * 50;
        const o0 = delay / CYCLE;
        const key: Keyframe[] = [
          { opacity: 0, transform: `translate(${x0}px, ${y0}px) rotate(0rad) scale(0.3, 1)`, offset: 0 },
          { opacity: 0, transform: `translate(${x0}px, ${y0}px) rotate(0rad) scale(0.3, 1)`, offset: o0 },
        ];
        const STEPS = 10;
        for (let s = 1; s <= STEPS; s++) {
          const f = s / STEPS, t = f * T * dies;
          const x = x0 + vx * t, y = y0 + vy * t + 0.5 * g * t * t;
          const cvx = vx, cvy = vy + g * t;
          // white-hot at first, cooling: dimmer and shorter; those that die in the air fade right out
          const op = dies < 1 ? Math.pow(1 - f, 1.6) : 1 - 0.35 * f;
          const stretch = 0.35 + 0.65 * Math.min(1, Math.hypot(cvx, cvy) / (900 * u));
          key.push({ opacity: op, transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${Math.atan2(cvy, cvx).toFixed(3)}rad) scale(${stretch.toFixed(2)}, 1)`, offset: o0 + (t * 1000) / CYCLE });
        }
        if (dies === 1) {
          // landed: a tiny ember that glows, flickers once and goes out, slowly
          const end = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotate(0rad) scale(0.25, 1.3)`;
          const t0 = o0 + (T * 1000) / CYCLE, d = (glow * 1000) / CYCLE;
          key.push({ opacity: 0.6, transform: end, offset: t0 + d * 0.15 });
          key.push({ opacity: 0.45, transform: end, offset: t0 + d * 0.45 });
          key.push({ opacity: 0.2, transform: end, offset: t0 + d * 0.75 });
          key.push({ opacity: 0, transform: end, offset: t0 + d });
        }
        const last = key[key.length - 1];
        if ((last.offset as number) > 0.999) continue; // (never past the end of the cycle)
        key.push({ opacity: 0, transform: last.transform, offset: 1 });
        anims.push(el.animate(key, { duration: CYCLE, iterations: Infinity }));
      }
    }
  };
  build();
  let rt = 0;
  const onResize = () => { clearTimeout(rt); rt = window.setTimeout(build, 200); };
  addEventListener('resize', onResize);

  return {
    /** The fire has caught: no more strikes; the last sparks fade away. */
    end() {
      removeEventListener('resize', onResize);
      box.style.opacity = '0';
      setTimeout(() => { anims.forEach((a) => a.cancel()); box.remove(); }, 1800);
    },
  };
}

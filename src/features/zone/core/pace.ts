// Ритм самого телефона: як часто Safari кличе нас малювати, коли малювати нічого.
// У режимі економії заряду й від сильного перегріву він кличе вдвічі рідше
// (WebKit, `halfSpeedThrottlingReasons` в AnimationFrameRate.cpp), і тоді 30
// кадрів — стеля телефона, а не слабка графіка: якість знижувати нема за що.

/** Мілісекунди між кадрами. Швидші екрани нам ні до чого: ціль — 60. */
export const FULL_PACE = 1000 / 60;
export const HALF_PACE = 1000 / 30;

const ENOUGH = 12;

/**
 * Зайнята сторінка розтягує проміжки, але вкоротити їх не може: дивимось на
 * швидшу чверть. Замало кадрів — вважаємо телефон справним.
 */
export function paceOf(gaps: readonly number[]): number {
  if (gaps.length < ENOUGH) return FULL_PACE;
  const sorted = [...gaps].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 4)]! > 25 ? HALF_PACE : FULL_PACE;
}

/** Слухати ритм, поки їде локація. `stop` каже, що почули. */
export function watchPace(): { stop(): number } {
  const gaps: number[] = [];
  let last: number | null = null;
  let raf = 0;
  const beat = (now: number) => {
    if (last !== null) gaps.push(now - last);
    last = now;
    raf = requestAnimationFrame(beat);
  };
  raf = requestAnimationFrame(beat);
  return {
    stop() {
      cancelAnimationFrame(raf);
      return paceOf(gaps);
    },
  };
}

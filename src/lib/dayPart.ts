// ============================================================
// Пора доби порталу (ADR-0295, ADR-0302). Власник, 2026-12-26:
//   06–12 ранок, 12–18 день, 18–00 вечір, 00–06 ніч.
// ------------------------------------------------------------
// Час — годинник пристрою: у кожного з двох своє небо за вікном. Це лише
// світло порталу; на ріст героя, хеші й дані він не впливає.
// ============================================================

export type DayPart = 'night' | 'morning' | 'day' | 'evening';

const PARTS = ['night', 'morning', 'day', 'evening'] as const satisfies readonly DayPart[];
const PART_HOURS = 6;

/** Крок, яким рухається сонце. Дрібнішого за п'ять хвилин око не помітить. */
export const DAY_STEP_MIN = 5;

export interface DayTime {
  part: DayPart;
  /** Яка частка пори минула, 0…1 — нею йде сонце. */
  progress: number;
}

export function dayTimeOf(date: Date): DayTime {
  const step = Math.floor(date.getMinutes() / DAY_STEP_MIN) * DAY_STEP_MIN;
  const hours = date.getHours() + step / 60;
  const index = Math.floor(hours / PART_HOURS);
  return { part: PARTS[index]!, progress: hours / PART_HOURS - index };
}

/** Скільки мілісекунд до наступного кроку. */
export function msToNextStep(date: Date): number {
  const into = (date.getMinutes() % DAY_STEP_MIN) * 60_000 + date.getSeconds() * 1000 + date.getMilliseconds();
  return DAY_STEP_MIN * 60_000 - into;
}

/** Чорнило й ґрунт, які читаються на сцені цієї пори. */
export const themeOfPart = (part: DayPart): 'light' | 'dark' => (part === 'night' ? 'dark' : 'light');

/** Тема розділів і входу: темна вже з вечора, щоб не світила в очі (ADR-0302). */
export const pageThemeOfPart = (part: DayPart): 'light' | 'dark' =>
  (part === 'night' || part === 'evening' ? 'dark' : 'light');

/** Пора, що виглядає як ця тема: для екранів без годинника (вхід, лабораторії). */
export const partOfTheme = (theme: 'light' | 'dark'): DayPart => (theme === 'dark' ? 'night' : 'day');

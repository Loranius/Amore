// Якість під FPS. Телефон не питаємо, який він: міряємо кадри й спускаємось
// сходинкою, коли не встигає. Угору не піднімаємось — за вертикальною
// синхронізацією запасу не видно, і гойдання якості помітніше за саму якість.

export interface QualityLevel {
  readonly pixelRatio: number;
  /** Скільки кадрів між оновленнями тіні колеса; 0 — тінь нерухома. */
  readonly shadowEvery: number;
  /** Частка туманних прошарків. */
  readonly mist: number;
}

export const LEVELS: readonly QualityLevel[] = [
  { pixelRatio: 2, shadowEvery: 2, mist: 1 },
  { pixelRatio: 1.75, shadowEvery: 3, mist: 1 },
  { pixelRatio: 1.5, shadowEvery: 4, mist: 0.7 },
  { pixelRatio: 1.25, shadowEvery: 0, mist: 0.5 },
  { pixelRatio: 1, shadowEvery: 0, mist: 0.35 },
];

export interface QualityState {
  readonly level: number;
  /** Рівень, з якого почали спускатись: сюди вертаємось, якщо спуск не помогає. */
  readonly start: number;
  readonly windowTime: number;
  readonly windowFrames: number;
  readonly slowWindows: number;
  /** Середній кадр (мс) перед першим спуском. */
  readonly before: number | null;
  readonly drops: number;
  /** Більше не міняємо. */
  readonly settled: boolean;
  readonly averageMs: number;
}

const WINDOW_SECONDS = 1;
/** 60 Гц — це 16.7 мс; повільним вважаємо стале падіння нижче ~54. */
const SLOW_MS = 18.5;
const SLOW_WINDOWS_TO_DROP = 2;
/** Довший кадр — згорнута вкладка чи збірка сцени, а не слабка графіка. */
const HICCUP_MS = 250;

export function createQuality(level = 0, locked = false): QualityState {
  return {
    level: Math.min(LEVELS.length - 1, Math.max(0, Math.trunc(level))),
    start: level,
    windowTime: 0,
    windowFrames: 0,
    slowWindows: 0,
    before: null,
    drops: 0,
    settled: locked,
    averageMs: 0,
  };
}

export function sampleFrame(state: QualityState, frameMs: number): QualityState {
  if (!(frameMs > 0) || frameMs > HICCUP_MS) return state;
  const windowTime = state.windowTime + frameMs / 1000;
  const windowFrames = state.windowFrames + 1;
  if (windowTime < WINDOW_SECONDS) return { ...state, windowTime, windowFrames };

  const averageMs = (windowTime * 1000) / windowFrames;
  const next: QualityState = { ...state, windowTime: 0, windowFrames: 0, averageMs };
  if (state.settled) return next;
  if (averageMs <= SLOW_MS) return { ...next, slowWindows: 0 };

  const slowWindows = state.slowWindows + 1;
  if (slowWindows < SLOW_WINDOWS_TO_DROP) return { ...next, slowWindows };

  const before = state.before ?? averageMs;
  /*
   * Режим енергоощадження тримає Safari на 30 кадрах, хоч би яка легка була
   * сцена. Два спуски без жодного виграшу — це він: повертаємо чітку картинку
   * й більше не псуємо її дарма.
   */
  if (state.drops >= 2 && averageMs > before * 0.92) {
    return { ...next, level: state.start, slowWindows: 0, settled: true };
  }
  if (state.level >= LEVELS.length - 1) return { ...next, slowWindows: 0, settled: true };
  return { ...next, level: state.level + 1, slowWindows: 0, before, drops: state.drops + 1 };
}

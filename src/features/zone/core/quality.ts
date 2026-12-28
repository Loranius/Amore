// Якість під FPS. Телефон не питаємо, який він: міряємо кадри й спускаємось
// сходинкою, коли не встигає. Угору не піднімаємось — за вертикальною
// синхронізацією запасу не видно, і гойдання якості помітніше за саму якість.

import { FULL_PACE } from './pace';

export interface QualityLevel {
  readonly pixelRatio: number;
  /** Частка туманних прошарків і дрібної трави. */
  readonly mist: number;
}

export const LEVELS: readonly QualityLevel[] = [
  { pixelRatio: 2, mist: 1 },
  { pixelRatio: 1.75, mist: 1 },
  { pixelRatio: 1.5, mist: 0.7 },
  { pixelRatio: 1.25, mist: 0.5 },
  { pixelRatio: 1, mist: 0.35 },
];

export interface QualityState {
  readonly level: number;
  /** Рівень, з якого почався цей спуск: сюди вертаємось, якщо він не допоміг. */
  readonly start: number;
  readonly windowTime: number;
  readonly windowFrames: number;
  readonly slowWindows: number;
  /** Середній кадр (мс) перед цим спуском; null — кадри рівні, спуску нема. */
  readonly before: number | null;
  /** Більше не міняємо. */
  readonly settled: boolean;
  readonly averageMs: number;
  /** Скільки телефон дає на кадр, мс (`core/pace`). */
  readonly pace: number;
}

const WINDOW_SECONDS = 1;
/** Повільним вважаємо стале падіння нижче 90% ритму: 54 кадри з 60, 27 з 30. */
const SLOW = 1.11;
const SLOW_WINDOWS_TO_DROP = 2;
/** Довший кадр — згорнута вкладка чи збірка сцени, а не слабка графіка. */
const HICCUP_MS = 250;

export function createQuality(level = 0, locked = false, pace = FULL_PACE): QualityState {
  return {
    level: Math.min(LEVELS.length - 1, Math.max(0, Math.trunc(level))),
    start: level,
    windowTime: 0,
    windowFrames: 0,
    slowWindows: 0,
    before: null,
    settled: locked,
    averageMs: 0,
    pace,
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
  if (averageMs <= state.pace * SLOW) return { ...next, slowWindows: 0, before: null };

  const slowWindows = state.slowWindows + 1;
  if (slowWindows < SLOW_WINDOWS_TO_DROP) return { ...next, slowWindows };

  // Кожен спуск міряємо від його початку: важче місце далі дорогою — не доказ, що спуск марний.
  const before = state.before ?? averageMs;
  const start = state.before === null ? state.level : state.start;
  if (state.level >= LEVELS.length - 1) {
    /*
     * Донизу дійшли, а виграшу нема: це не графіка, а телефон, що посеред гри
     * ввімкнув економію. Повертаємо чітку картинку й більше її не чіпаємо.
     * Раніше судити не можна: екран на 60 Гц показує 30 і за 25 мс на кадр,
     * і за 18, тож перші сходинки можуть нічого не змінити, а третя — все.
     */
    const inVain = averageMs > before * 0.92;
    return { ...next, level: inVain ? start : state.level, slowWindows: 0, settled: true };
  }
  return { ...next, level: state.level + 1, slowWindows: 0, before, start };
}

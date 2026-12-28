// Лічильник кадрів для власника. Окремо від `quality.ts`: там довгий кадр
// відкидається, щоб не псувати картинку дарма, а тут саме його й треба побачити.

export interface FpsState {
  /** Скільки ще не рахуємо, мс: перші кадри після завантаження — це збірка сцени. */
  readonly warmup: number;
  readonly windowMs: number;
  readonly frames: number;
  /** null — перше вікно ще не добігло. */
  readonly now: number | null;
  readonly lowest: number | null;
}

const WARMUP_MS = 1000;
const WINDOW_MS = 1000;

export const createFps = (): FpsState => ({ warmup: WARMUP_MS, windowMs: 0, frames: 0, now: null, lowest: null });

/** Локацію змінено: найменше лишається, а завантаження в нього не йде. */
export const rewarmFps = (state: FpsState): FpsState => ({ ...state, warmup: WARMUP_MS, windowMs: 0, frames: 0 });

export function sampleFps(state: FpsState, frameMs: number): FpsState {
  if (!(frameMs > 0)) return state;
  if (state.warmup > 0) return { ...state, warmup: state.warmup - frameMs };
  const windowMs = state.windowMs + frameMs;
  const frames = state.frames + 1;
  if (windowMs < WINDOW_MS) return { ...state, windowMs, frames };
  const now = Math.round((frames * 1000) / windowMs);
  return { warmup: 0, windowMs: 0, frames: 0, now, lowest: Math.min(now, state.lowest ?? now) };
}

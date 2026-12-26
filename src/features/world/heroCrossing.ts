// ============================================================
// Перехід між героями: туман над озером (ADR-0299).
// ------------------------------------------------------------
// Новий герой — інше полотно: чанк, дані, геометрія й шейдери займають до
// секунди, і весь цей час на екрані було порожнє небо. Тепер стара сцена
// живе, поки туман сходиться; під ним сцени міняються; туман розходиться лише
// тоді, коли новий герой УЖЕ намальований. Скільки б це не тривало, порожнечі
// не видно.
//
// Тут самий порядок подій: чиста функція, без таймерів і DOM.
// ============================================================
import type { HomeArtifact } from '../home/homeArtifact';

/**
 * `clear` — туману немає; `gathering` — сходиться, під ним ще старий герой;
 * `waiting` — зімкнувся, новий герой монтується; `parting` — розходиться.
 */
export type CrossingPhase = 'clear' | 'gathering' | 'waiting' | 'parting';

export interface HeroCrossing {
  phase: CrossingPhase;
  /** Чия сцена змонтована: вона відстає від вибору, поки сходиться туман. */
  mounted: HomeArtifact;
}

export type CrossingEvent =
  | { type: 'chosen'; artifact: HomeArtifact }
  /** Туман зімкнувся: сцену можна міняти. */
  | { type: 'covered'; artifact: HomeArtifact }
  /** Змонтована сцена намалювала свої перші кадри (або сказала, що не зможе). */
  | { type: 'painted' }
  | { type: 'parted' };

/** Перший вхід — той самий туман: сцени ще немає взагалі. */
export function openingCrossing(mounted: HomeArtifact, scene: boolean): HeroCrossing {
  return { phase: scene ? 'waiting' : 'clear', mounted };
}

export function advanceCrossing(state: HeroCrossing, event: CrossingEvent): HeroCrossing {
  const to = (phase: CrossingPhase, mounted = state.mounted): HeroCrossing => (
    phase === state.phase && mounted === state.mounted ? state : { phase, mounted });
  switch (event.type) {
    case 'chosen':
      // Передумали, поки туман сходився: стара сцена нікуди не ділась.
      if (event.artifact === state.mounted) return state.phase === 'gathering' ? to('parting') : state;
      // Туман уже стоїть — чекати нема чого.
      return state.phase === 'waiting' ? to('waiting', event.artifact) : to('gathering');
    case 'covered': return state.phase === 'gathering' ? to('waiting', event.artifact) : state;
    case 'painted': return state.phase === 'waiting' ? to('parting') : state;
    case 'parted': return state.phase === 'parting' ? to('clear') : state;
  }
}

/** Скільки туман сходиться й розходиться; ті самі числа — у `heroMist.css`. */
export const GATHER_MS = 420;
export const PART_MS = 900;
/** Сцена, що не озвалась за цей час, не тримає пару в тумані. */
export const LONGEST_WAIT_MS = 8000;

// ── Зв'язок із полотном ─────────────────────────────────────
// Полотно — окремий корінь React, тож воно озивається звичайними функціями.

type Capture = (into: HTMLCanvasElement) => void;
let capture: Capture | null = null;
const painted = new Set<() => void>();

/** Полотно вміє віддати свій останній кадр. */
export function registerHeroCapture(next: Capture): () => void {
  capture = next;
  return () => { if (capture === next) capture = null; };
}

export function captureHero(into: HTMLCanvasElement): void {
  capture?.(into);
}

export function heroPainted(): void {
  for (const listener of painted) listener();
}

export function onHeroPainted(listener: () => void): () => void {
  painted.add(listener);
  return () => painted.delete(listener);
}

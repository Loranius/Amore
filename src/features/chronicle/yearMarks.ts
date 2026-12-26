// ============================================================
// Позначки років на самому об'єкті (ADR-0299).
// ------------------------------------------------------------
// Кнопки — звичайний DOM (їх читає екранний диктор і бере клавіатура), а де
// вони стоять, знає лише камера. Сцена щокадру кладе сюди точки екрана, і
// зсув пишеться прямо в елемент: React про рух не знає й не перемальовує.
// ============================================================

const elements = new Map<number, HTMLElement>();

export function holdMark(year: number, element: HTMLElement | null): void {
  if (element) elements.set(year, element);
  else elements.delete(year);
}

export interface MarkPoint { year: number; x: number; y: number; /** За віссю об'єкта від камери. */ behind?: boolean }

/** Кружечок 30px: ближче цього дві позначки читаються однією. */
export const MARK_GAP = 36;

/**
 * Розсунути позначки, що налізли одна на одну. Пара, яка зійшлась, ділить
 * зсув навпіл уздовж лінії між ними; кілька проходів розводять і гурт.
 */
export function spreadMarks(points: readonly MarkPoint[], gap = MARK_GAP): MarkPoint[] {
  const out = points.map((p) => ({ ...p }));
  for (let pass = 0; pass < 12; pass += 1) {
    let moved = false;
    for (let i = 0; i < out.length; i += 1) {
      for (let j = i + 1; j < out.length; j += 1) {
        const [a, b] = [out[i]!, out[j]!];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const apart = Math.hypot(dx, dy);
        if (apart >= gap - 0.01) continue;
        const [ux, uy] = apart > 1e-3 ? [dx / apart, dy / apart] : [1, 0];
        const push = (gap - apart) / 2;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return out;
}

export function placeMarks(points: readonly MarkPoint[], width: number): void {
  for (const { year, x, y, behind } of spreadMarks(points)) {
    const element = elements.get(year);
    if (!element) continue;
    // Кристал при краю кадру не забирає позначку з екрана.
    const inside = Math.min(width - 24, Math.max(24, x));
    element.style.transform = `translate3d(${inside.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    element.dataset.placed = 'true';
    element.dataset.behind = String(behind ?? false);
  }
}

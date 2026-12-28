// Проявка тертям: скільки паперу палець уже розтер. Сітка дрібніша за пляму
// пальця, тож край не має значення; решту, коли більшість проступила, папір
// допроявляє сам — ловити останній куток нікого не змушуємо. Чисті числа.

export const RUB_COLUMNS = 16;
export const RUB_ROWS = 20;
/** Пляма пальця, у частках ширини паперу. */
export const RUB_RADIUS = 0.17;
/** Частка, після якої папір дотягує сам. */
export const RUB_ENOUGH = 0.6;
/** Скільки проявника лишає одна пляма: тонкий шар видно, але одного разу мало. */
export const RUB_LAYER = 0.34;

export interface Rub {
  /** Проявленість кожної клітинки, 0…1, рядками. */
  readonly cells: readonly number[];
}

export interface Dab {
  /** Частки ширини й висоти паперу, 0…1. */
  readonly x: number;
  readonly y: number;
}

export const DRY: Rub = { cells: Array.from({ length: RUB_COLUMNS * RUB_ROWS }, () => 0) };

/** Папір 4:5, тож по висоті відстань довша. */
const ASPECT = RUB_ROWS / RUB_COLUMNS;

/** Плями вздовж руху пальця: швидкий мазок не лишає прогалин. */
export function dabsBetween(from: Dab, to: Dab): readonly Dab[] {
  const length = Math.hypot(to.x - from.x, (to.y - from.y) * ASPECT);
  const count = Math.max(1, Math.ceil(length / (RUB_RADIUS * 0.35)));
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 1) / count;
    return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  });
}

export function rub(before: Rub, dabs: readonly Dab[]): Rub {
  const cells = [...before.cells];
  for (const { x, y } of dabs) {
    for (let row = 0; row < RUB_ROWS; row += 1) {
      for (let column = 0; column < RUB_COLUMNS; column += 1) {
        const distance = Math.hypot((column + 0.5) / RUB_COLUMNS - x, ((row + 0.5) / RUB_ROWS - y) * ASPECT) / RUB_RADIUS;
        if (distance >= 1) continue;
        const i = row * RUB_COLUMNS + column;
        cells[i] = Math.min(1, cells[i]! + RUB_LAYER * (1 - distance * distance));
      }
    }
  }
  return { cells };
}

export function developed({ cells }: Rub): number {
  return cells.reduce((sum, cell) => sum + cell, 0) / cells.length;
}

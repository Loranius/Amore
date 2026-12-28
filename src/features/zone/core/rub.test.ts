import { describe, expect, it } from 'vitest';
import { dabsBetween, developed, DRY, rub, RUB_COLUMNS, RUB_ENOUGH, RUB_ROWS, type Dab } from './rub';

/** Як тре людина: змійкою, рядок за рядком. */
function zigzag(rows: number): readonly Dab[] {
  const turns = Array.from({ length: rows }, (_, i) => {
    const y = (i + 0.5) / rows;
    return i % 2 === 0 ? [{ x: 0.08, y }, { x: 0.92, y }] : [{ x: 0.92, y }, { x: 0.08, y }];
  }).flat();
  return turns.slice(1).flatMap((to, i) => dabsBetween(turns[i]!, to));
}

describe('проявка тертям', () => {
  it('сухий папір порожній; дотик проявляє під пальцем, а не деінде', () => {
    expect(developed(DRY)).toBe(0);
    const { cells } = rub(DRY, [{ x: 0.5, y: 0.5 }]);
    expect(cells[RUB_ROWS / 2 * RUB_COLUMNS + RUB_COLUMNS / 2]).toBeGreaterThan(0.2);
    expect(cells[0]).toBe(0);
  });

  it('звичайна змійка на вісім рядків проявляє досить, а один мазок — ні', () => {
    expect(developed(rub(DRY, zigzag(8)))).toBeGreaterThan(RUB_ENOUGH);
    expect(developed(rub(DRY, dabsBetween({ x: 0.1, y: 0.5 }, { x: 0.9, y: 0.5 })))).toBeLessThan(0.4);
  });

  it('швидкий рух не лишає прогалин, а проявлене не темніє назад і не переливається', () => {
    const { cells } = rub(DRY, dabsBetween({ x: 0.05, y: 0.525 }, { x: 0.95, y: 0.525 }));
    const row = cells.slice(10 * RUB_COLUMNS + 1, 11 * RUB_COLUMNS - 1);
    expect(Math.min(...row)).toBeGreaterThan(0.6);
    const twice = rub(rub(DRY, zigzag(8)), zigzag(8));
    expect(Math.max(...twice.cells)).toBeLessThanOrEqual(1);
    expect(developed(twice)).toBeGreaterThan(developed(rub(DRY, zigzag(8))));
  });

  it('рух поза папір нічого не ламає', () => {
    expect(developed(rub(DRY, dabsBetween({ x: -2, y: -1 }, { x: -1.5, y: 3 })))).toBe(0);
  });
});

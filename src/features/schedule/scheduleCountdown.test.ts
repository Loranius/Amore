import { describe, expect, it } from 'vitest';
import { countdownLabel } from './scheduleViewModel';

describe('відлік до вихідного', () => {
  it('число узгоджене зі словом', () => {
    const at = (date: string) => countdownLabel(date, '2026-12-01');
    expect(at('2026-12-01')).toBe('Сьогодні');
    expect(at('2026-12-02')).toBe('Завтра');
    expect(at('2026-12-03')).toBe('Через 2 дні');
    expect(at('2026-12-06')).toBe('Через 5 днів');
    expect(at('2026-12-22')).toBe('Через 21 день');
  });
});

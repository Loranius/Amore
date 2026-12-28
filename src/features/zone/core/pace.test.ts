import { describe, expect, it } from 'vitest';
import { FULL_PACE, HALF_PACE, paceOf } from './pace';

const times = (count: number, ms: number) => Array.from({ length: count }, () => ms);

describe('ритм телефона', () => {
  it('60 і швидші екрани — повний ритм, 30 — половинний', () => {
    expect(paceOf(times(40, 16.7))).toBe(FULL_PACE);
    expect(paceOf(times(40, 8.3))).toBe(FULL_PACE);
    expect(paceOf(times(40, 33.3))).toBe(HALF_PACE);
  });

  it('зайнята завантаженням сторінка — ще не економія', () => {
    expect(paceOf([...times(20, 90), ...times(12, 16.7)])).toBe(FULL_PACE);
  });

  it('замало кадрів — не вигадуємо', () => {
    expect(paceOf(times(5, 33.3))).toBe(FULL_PACE);
  });
});

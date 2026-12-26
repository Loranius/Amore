import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextAnniversaryLabel } from './homeUtils';

describe('підпис річниці', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it.each([[2022, '4 роки'], [2025, '1 рік'], [2021, '5 років'], [2015, '11 років']])('завтра, від %i — «%s разом»', (year, lived) => {
    vi.setSystemTime(new Date(2026, 11, 25, 12));
    expect(nextAnniversaryLabel(`${year}-12-26T00:00:00`)).toBe(`Завтра ${lived} разом`);
  });
});

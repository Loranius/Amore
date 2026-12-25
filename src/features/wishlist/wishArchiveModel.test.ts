import { describe, expect, it } from 'vitest';
import { formatMoment, groupArchive } from './wishArchiveModel';
import type { GiftMemoryArchiveItem } from './wishlistRpc';

const row = (id: number, completed_at: string | null, fulfilled_at: string | null = null) =>
  ({ id, completed_at, fulfilled_at }) as GiftMemoryArchiveItem;

describe('виконані бажання за роками', () => {
  it('найновіший рік і найновіше бажання першими, без дати — в кінці', () => {
    const groups = groupArchive([
      row(1, '2025-03-10T12:00:00Z'),
      row(2, null),
      row(3, '2026-05-01T12:00:00Z'),
      row(4, null, '2026-08-01T12:00:00Z'),
      row(5, 'не дата'),
    ]);
    expect(groups.map((group) => [group.label, group.items.map((item) => item.id)])).toEqual([
      ['2026', [4, 3]],
      ['2025', [1]],
      ['Без дати', [2, 5]],
    ]);
  });

  it('дата людською мовою, а відсутня названа відсутньою', () => {
    expect(formatMoment('2026-05-01T12:00:00Z')).toBe('1 травня 2026 р.');
    expect(formatMoment(null)).toBe('Дата не вказана');
  });
});

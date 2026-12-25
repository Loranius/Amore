import { describe, expect, it } from 'vitest';
import { effectiveWishMode, wishModes } from './wishlistModes';

// ============================================================
// Один ряд фільтрів замість шторки: кожна вкладка показує лише те, що в неї
// справді є, а вибір ніколи не лишає пару перед фільтром, якого вже нема.
// ============================================================

const none = { secret: 0, mine: 0 };

describe('фільтри вішліста', () => {
  it('на кожній вкладці є активні й виконані', () => {
    for (const tab of ['me', 'partner', 'shared'] as const) {
      expect(wishModes(tab, none).map((mode) => mode.value)).toEqual(['active', 'archive']);
    }
  });

  it('таємні — лише серед своїх і лише коли вони є', () => {
    expect(wishModes('me', { secret: 2, mine: 0 })).toContainEqual({ value: 'secret', label: 'Таємні', count: 2 });
    expect(wishModes('partner', { secret: 2, mine: 0 }).some((mode) => mode.value === 'secret')).toBe(false);
  });

  it('«Дарую я» — лише серед бажань партнера', () => {
    expect(wishModes('partner', { secret: 0, mine: 1 })).toContainEqual({ value: 'mine', label: 'Дарую я', count: 1 });
    expect(wishModes('me', { secret: 0, mine: 1 }).some((mode) => mode.value === 'mine')).toBe(false);
  });

  it('вибір, якого на вкладці немає, повертається до активних', () => {
    expect(effectiveWishMode('secret', 'me', none)).toBe('active');
    expect(effectiveWishMode('secret', 'shared', { secret: 2, mine: 0 })).toBe('active');
    expect(effectiveWishMode('mine', 'partner', { secret: 0, mine: 1 })).toBe('mine');
    expect(effectiveWishMode('archive', 'shared', none)).toBe('archive');
  });
});

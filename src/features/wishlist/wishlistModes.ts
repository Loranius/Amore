// ============================================================
// Фільтри вішліста — один ряд під вкладками (ADR-0279).
// ------------------------------------------------------------
// Раніше стан, видимість і вигляд ховались у шторці з ручкою 36 px. Тепер
// вкладка показує лише те, що в неї є: таємні — серед своїх, «Дарую я» —
// серед бажань партнера.
// ============================================================

export type WishlistTab = 'me' | 'partner' | 'shared';
export type WishMode = 'active' | 'secret' | 'mine' | 'archive';

export interface WishModeCounts {
  /** Скільки таємних бажань у мене. */
  secret: number;
  /** Скільки бажань партнера я взявся подарувати. */
  mine: number;
}

export interface WishModeOption {
  value: WishMode;
  label: string;
  count?: number;
}

export function wishModes(tab: WishlistTab, counts: WishModeCounts): WishModeOption[] {
  return [
    { value: 'active', label: 'Активні' },
    ...(tab === 'me' && counts.secret > 0
      ? [{ value: 'secret' as const, label: 'Таємні', count: counts.secret }] : []),
    ...(tab === 'partner' && counts.mine > 0
      ? [{ value: 'mine' as const, label: 'Дарую я', count: counts.mine }] : []),
    { value: 'archive', label: 'Виконані' },
  ];
}

/** Обраний фільтр, якщо він на цій вкладці існує; інакше — активні. */
export function effectiveWishMode(mode: WishMode, tab: WishlistTab, counts: WishModeCounts): WishMode {
  return wishModes(tab, counts).some((option) => option.value === mode) ? mode : 'active';
}

// ============================================================
// «Улюблене» — каталог категорій і чиста логіка (ADR-0264).
// ------------------------------------------------------------
// Перелік — дані, а не розмітка, з тієї ж причини, що й у замірах:
// категорія існує в одному місці, і сторінка, форма й тест читають
// саме його. Перші шість — слова власника, порядок теж його; решта
// дев'ять — те, про що пара найчастіше питає одне одного перед
// подарунком чи вечором.
// ============================================================
import type { UserFavoriteRow } from '@/types';

export interface FavoriteKind {
  /** Ключ у базі: `^[a-z_]{1,32}$` (перевірка в міграції). */
  key: string;
  label: string;
  /** Підказка в порожньому полі — приклад, а не інструкція. */
  hint: string;
}

export const FAVORITE_KINDS: readonly FavoriteKind[] = [
  { key: 'color', label: 'Колір', hint: 'бузковий' },
  { key: 'song', label: 'Пісня', hint: 'виконавець — назва' },
  { key: 'food', label: 'Їжа', hint: 'вареники з вишнями' },
  { key: 'place', label: 'Місце', hint: 'лавка над річкою' },
  { key: 'city', label: 'Місто', hint: 'Львів' },
  { key: 'dream', label: 'Мрія', hint: 'побачити північне сяйво' },
  { key: 'movie', label: 'Фільм', hint: 'назва' },
  { key: 'series', label: 'Серіал', hint: 'назва' },
  { key: 'book', label: 'Книга', hint: 'автор — назва' },
  { key: 'artist', label: 'Виконавець', hint: 'гурт чи співак' },
  { key: 'drink', label: 'Напій', hint: 'какао з маршмелоу' },
  { key: 'dessert', label: 'Десерт', hint: 'чизкейк' },
  { key: 'flower', label: 'Квіти', hint: 'півонії' },
  { key: 'season', label: 'Пора року', hint: 'осінь' },
  { key: 'animal', label: 'Тварина', hint: 'коргі' },
];

/** Найдовше значення — та сама межа, що й у міграції. */
export const FAVORITE_MAX_LENGTH = 200;

/** Улюблене пари: `user_id` → `kind` → рядок. */
export type FavoritesByPerson = ReadonlyMap<number, ReadonlyMap<string, UserFavoriteRow>>;

/**
 * Рядки таблиці → мапа за людиною й категорією.
 *
 * Категорії, якої в каталозі вже немає, пропускаються: інакше прибрана з
 * переліку категорія лишалась би в базі й ніде не показувалась.
 */
export function groupFavorites(rows: readonly UserFavoriteRow[]): FavoritesByPerson {
  const known = new Set(FAVORITE_KINDS.map((kind) => kind.key));
  const byPerson = new Map<number, Map<string, UserFavoriteRow>>();
  for (const row of rows) {
    if (!known.has(row.kind)) continue;
    const value = row.value.trim();
    if (value === '') continue;
    let person = byPerson.get(row.user_id);
    if (!person) {
      person = new Map();
      byPerson.set(row.user_id, person);
    }
    person.set(row.kind, { ...row, value });
  }
  return byPerson;
}

/** Скільки категорій людина вже заповнила. */
export function favoritesFilled(byPerson: FavoritesByPerson, userId: number): number {
  return byPerson.get(userId)?.size ?? 0;
}

/**
 * Що зробити з введеним текстом.
 *
 * Порожнє — стерти рядок, а не зберегти порожній: «немає» мусить бути
 * одним станом. Те саме значення — нічого не робити, щоб дотик і вихід
 * з поля без змін не переписували «хто вписав».
 */
export type FavoriteChange =
  | { type: 'none' }
  | { type: 'clear' }
  | { type: 'set'; value: string };

export function favoriteChange(previous: string | null, input: string): FavoriteChange {
  const value = input.replace(/\s+/g, ' ').trim().slice(0, FAVORITE_MAX_LENGTH);
  if (value === (previous ?? '')) return { type: 'none' };
  if (value === '') return { type: 'clear' };
  return { type: 'set', value };
}

/**
 * Хто вписав — показується, лише коли це не сама людина.
 *
 * Бо писати можуть обоє: «Улюблена квітка — півонії» від неї й від нього
 * важать по-різному, і пара має це бачити.
 */
export function writtenByOther(row: UserFavoriteRow | undefined): number | null {
  if (!row || row.updated_by === null || row.updated_by === row.user_id) return null;
  return row.updated_by;
}

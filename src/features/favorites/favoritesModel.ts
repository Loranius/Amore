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

/**
 * Чотири групи — чотири тони, щоб знайти плитку не читаючи (ADR-0288).
 * Порядок груп — від того, про що питають найчастіше.
 */
export type FavoriteGroupKey = 'taste' | 'evening' | 'world' | 'mood';

export const FAVORITE_GROUPS: readonly { key: FavoriteGroupKey; label: string; kinds: readonly string[] }[] = [
  { key: 'mood', label: 'Настрій', kinds: ['color', 'flower', 'season', 'animal'] },
  { key: 'taste', label: 'Смак', kinds: ['food', 'drink', 'dessert'] },
  { key: 'evening', label: 'Вечір', kinds: ['song', 'artist', 'movie', 'series', 'book'] },
  { key: 'world', label: 'Світ', kinds: ['city', 'place', 'dream'] },
];

export interface FavoriteBoardGroup {
  key: FavoriteGroupKey;
  label: string;
  /** Знаємо хоча б про одного: плитка з місцем для другого. */
  tiles: FavoriteKind[];
  /** Не знаємо ні про кого — тихий рядок «дописати». */
  unknown: FavoriteKind[];
}

/**
 * Плитка стоїть на тому самому місці для обох: перемикання людини
 * перевертає відповіді, а не перекладає дошку.
 */
export function favoriteBoard(byPerson: FavoritesByPerson, pair: readonly number[]): FavoriteBoardGroup[] {
  const byKey = new Map(FAVORITE_KINDS.map((kind) => [kind.key, kind]));
  return FAVORITE_GROUPS.map((group) => {
    const kinds = group.kinds.map((key) => byKey.get(key)!);
    const known = (kind: FavoriteKind) => pair.some((id) => byPerson.get(id)?.has(kind.key));
    return { key: group.key, label: group.label, tiles: kinds.filter(known), unknown: kinds.filter((kind) => !known(kind)) };
  });
}

const plain = (value: string) => value.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Обоє назвали те саме. */
export function favoriteMatch(byPerson: FavoritesByPerson, pair: readonly number[], kind: string): boolean {
  if (pair.length < 2) return false;
  const values = pair.map((id) => plain(byPerson.get(id)?.get(kind)?.value ?? ''));
  return values[0] !== '' && values.every((value) => value === values[0]);
}

/**
 * Назва кольору словами → сам колір. Корінь, а не слово: «смарагдовий»,
 * «смарагдова» й «темно-смарагдовий» — один колір. Довші корені перші,
 * щоб «блакитн» не програв коротшому. Невідома назва — `null`: плитка
 * лишається тону групи, а не вигадує.
 */
const COLOR_ROOTS: readonly (readonly [string, string])[] = [
  ['смарагд', '#1f8f6a'], ['бірюз', '#2aa7a3'], ['морськ', '#1f7f86'], ['м ятн', '#8fd0b4'], ['мят', '#8fd0b4'],
  ['салат', '#9ccb4f'], ['оливк', '#7d8240'], ['хакі', '#7b7a4b'], ['зелен', '#3f8f4f'],
  ['блакит', '#7db9dc'], ['голуб', '#7db9dc'], ['небес', '#8cc4e4'], ['індиго', '#33418a'], ['синь', '#2a55a5'], ['синій', '#2a55a5'], ['син', '#2a55a5'],
  ['бузк', '#b69bc9'], ['лаванд', '#a99ad0'], ['ліл', '#a88bc4'], ['фіолет', '#6f4aa0'], ['пурпур', '#8a2f6b'],
  ['малинов', '#b7285a'], ['рожев', '#e79ab0'], ['пудр', '#e2bfb8'], ['корал', '#ec7a62'], ['персик', '#f2b48c'],
  ['бордов', '#6d1f2c'], ['вишн', '#7c1d33'], ['винн', '#6b1c30'], ['червон', '#c23a34'], ['теракот', '#b8603f'],
  ['помаранч', '#e8833a'], ['оранж', '#e8833a'], ['бурштин', '#d9922f'], ['гірчи', '#c79a2c'], ['золот', '#cfa443'], ['жовт', '#efc93f'],
  ['шоколад', '#58362a'], ['коричн', '#7a5138'], ['кавов', '#6b4a38'], ['беж', '#d8c4a5'], ['кремов', '#efe3cc'], ['молочн', '#f3ece0'],
  ['графіт', '#3b4045'], ['сріб', '#b9bec3'], ['сір', '#8c9196'], ['чорн', '#17181a'], ['біл', '#f5f3ee'],
];

export function namedColor(value: string): string | null {
  const text = plain(value);
  let best: { at: number; hex: string } | null = null;
  for (const [root, hex] of COLOR_ROOTS) {
    // Корінь лише на початку слова: «білизна» — так, «мобільний» — ні.
    const at = ` ${text}`.lastIndexOf(` ${root}`);
    if (at >= 0 && (best === null || at > best.at)) best = { at, hex };
  }
  return best?.hex ?? null;
}

/** Чорнило, яке читається на цьому кольорі (відносна яскравість WCAG). */
export function inkOn(hex: string): '#101417' | '#ffffff' {
  const channel = (at: number) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const light = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return (light + 0.05) / 0.057 >= 1.05 / (light + 0.05) ? '#101417' : '#ffffff';
}

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';

/** Пора року малюється своєю: сніжинка, паросток, сонце чи листок. */
export function seasonOf(value: string): Season | null {
  const text = plain(value);
  if (/зим/.test(text)) return 'winter';
  if (/весн/.test(text)) return 'spring';
  if (/літ/.test(text)) return 'summer';
  if (/ос[іе]н/.test(text)) return 'autumn';
  return null;
}

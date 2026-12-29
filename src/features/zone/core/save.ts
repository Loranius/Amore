// Прогрес на телефоні. Вкладку Safari може викинути з пам'яті будь-коли, тож
// пишемо після кожного кроку, а читаємо з недовірою: зіпсований запис — це
// початок гри, а не порожній екран.

export const SAVE_KEY = 'zone:progress:v1';

export interface Progress {
  readonly version: 1;
  /** Знайомство з провідником уже було. */
  readonly met: boolean;
  /** Яка локація; null — запис із часів, коли вона була одна. */
  readonly place: string | null;
  /** Де про справу вже розказано. */
  readonly briefed: readonly string[];
  /** Де стоїть гравчиня. */
  readonly point: string | null;
  /** Відкриті спогади, у порядку знімання. */
  readonly memories: readonly string[];
  /** Сліди минулого й візитки агента, зняті на фото. */
  readonly finds: readonly string[];
  /** Зняті секрети: справі вони ні до чого. */
  readonly secrets: readonly string[];
  /** Розгадані загадки й складені версії. */
  readonly solved: readonly string[];
  /** Проявлені в темній кімнаті кадри: плівка і, останнім, її власний. */
  readonly developed: readonly string[];
  /** Свій кадр вона відклала: фінал через це не зачиняється. */
  readonly later: boolean;
  /** Лист уже прочитано: далі він лише під кнопкою. */
  readonly letter: boolean;
  readonly sound: boolean;
}

export const EMPTY_PROGRESS: Progress = { version: 1, met: false, place: null, briefed: [], point: null, memories: [], finds: [], secrets: [], solved: [], developed: [], later: false, letter: false, sound: true };

export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const names = (value: unknown): readonly string[] =>
  Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : [];

export function parseProgress(raw: string | null): Progress {
  if (raw === null) return EMPTY_PROGRESS;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return EMPTY_PROGRESS;
  }
  if (typeof value !== 'object' || value === null) return EMPTY_PROGRESS;
  const record = value as Record<string, unknown>;
  if (record.version !== 1) return EMPTY_PROGRESS;
  return {
    version: 1,
    met: record.met === true,
    place: typeof record.place === 'string' ? record.place : null,
    briefed: names(record.briefed),
    point: typeof record.point === 'string' ? record.point : null,
    memories: names(record.memories),
    finds: names(record.finds),
    secrets: names(record.secrets),
    solved: names(record.solved),
    developed: names(record.developed),
    later: record.later === true,
    letter: record.letter === true,
    sound: record.sound !== false,
  };
}

/** Сховище може бути закрите (приватний режим, заборона даних) — гра йде й без нього. */
export function loadProgress(store: KeyValueStore | null): Progress {
  if (!store) return EMPTY_PROGRESS;
  try {
    return parseProgress(store.getItem(SAVE_KEY));
  } catch {
    return EMPTY_PROGRESS;
  }
}

/** Чи вдалося зберегти: гра показує попередження, а не вдає, що все гаразд. */
export function saveProgress(store: KeyValueStore | null, progress: Progress): boolean {
  if (!store) return false;
  try {
    store.setItem(SAVE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

/** Запис як він лежить: за ним видно, чи не пішла гра далі в іншій вкладці. */
export function savedText(store: KeyValueStore | null): string | null {
  try {
    return store?.getItem(SAVE_KEY) ?? null;
  } catch {
    return null;
  }
}

/** Копія прогресу зі сховища — лише на телефон, де своєї ще нема. */
export function recallProgress(store: KeyValueStore | null, copy: unknown): void {
  if (copy === null || copy === undefined || savedText(store) !== null) return;
  saveProgress(store, parseProgress(JSON.stringify(copy)));
}

export function browserStore(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

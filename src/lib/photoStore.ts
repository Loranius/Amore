// ============================================================
// Фото зі сховища — лише від імені того, хто увійшов (ADR-0277).
// ------------------------------------------------------------
// У базі фото записане публічною адресою (`…/object/public/<кошик>/<файл>`).
// Вона лишається ІМЕНЕМ файлу: за нею звіряють дублікати й прибирають старе.
// Відкривати за нею не можна: таке посилання працювало б у будь-кого. Тож
// портал просить той самий файл дверима `authenticated`, з токеном людини, і
// сховище щоразу питає правила бази, чи це фото її пари.
//
// `<img>` не вміє слати заголовок, тому файл їде через `fetch` і лягає на
// екран як `blob:`. Звідси три обов'язки, які раніше ніс браузер:
//   • те саме фото у двох місцях — один запит;
//   • `blob:` живе, поки фото на екрані, і ще трохи після;
//   • копія на пристрої (офлайн) — у власному кеші, що стирається з виходом.
//
// Усе зовнішнє приходить через `PhotoStoreDeps`; справжнє — `storedPhotos.ts`.
// ============================================================

const PUBLIC_TO_SIGNED_IN: ReadonlyArray<readonly [string, string]> = [
  ['/storage/v1/object/public/', '/storage/v1/object/authenticated/'],
  ['/storage/v1/render/image/public/', '/storage/v1/render/image/authenticated/'],
];

const CACHE_NAME = 'amore-photos-v1';

/** Кеші service worker до ADR-0277: у них лежать фото за публічними адресами. */
const PUBLIC_CACHES = ['supabase-thumbnails', 'supabase-storage'] as const;

/**
 * Що просити. `fetch` сам каже `*\/*`, і сховище тоді віддає JPEG замість
 * удвічі легшого WebP: формат воно вибирає за цим заголовком.
 */
const ACCEPT = 'image/webp,image/*;q=0.9,*/*;q=0.5';

/** Скільки фото тримати на пристрої. */
const CACHE_LIMIT = 500;

/** Скільки щойно відпущених фото лишати готовими: повернення без миготіння. */
const IDLE_LIMIT = 80;

/**
 * Адреса «для своїх», або `null`, якщо це не файл нашого сховища.
 *
 * Звіряється саме походження, а не початок рядка: за цією адресою їде токен
 * людини, і `ref.supabase.co.чужий.сайт` його отримати не має.
 */
export function signedInUrl(url: string, baseUrl: string | undefined): string | null {
  if (!url || !baseUrl) return null;
  try {
    const base = new URL(baseUrl);
    const target = new URL(url);
    if (target.origin !== base.origin || target.username || target.password) return null;
    const root = base.pathname.replace(/\/+$/, '');
    for (const [open, own] of PUBLIC_TO_SIGNED_IN) {
      if (!target.pathname.startsWith(root + open)) continue;
      return `${target.origin}${root}${own}${target.pathname.slice((root + open).length)}${target.search}`;
    }
    return null;
  } catch {
    return null; // не адреса взагалі
  }
}

export interface PhotoStoreDeps {
  baseUrl: () => string | undefined;
  apiKey: () => string | undefined;
  accessToken: () => Promise<string | null>;
  fetch: typeof fetch;
  /** `undefined`, де Cache Storage нема. */
  caches: () => CacheStorage | undefined;
  createUrl: (blob: Blob) => string;
  revokeUrl: (url: string) => void;
  cacheLimit?: number;
  idleLimit?: number;
}

export interface PhotoLease {
  /** `blob:`-адреса для `<img>`. */
  ready: Promise<string>;
  release: () => void;
}

export interface PhotoStore {
  isOwn: (url: string | null | undefined) => boolean;
  /** Адреса вже готового фото — щоб не чекати кадр, коли воно в пам'яті. */
  peek: (url: string) => string | undefined;
  acquire: (url: string) => PhotoLease;
  /** Самі байти: для вирізання фону й рятунку завеликих знімків. */
  blob: (url: string) => Promise<Blob>;
  /** Вихід: стерти все, що лишилось від цієї людини. */
  reset: () => Promise<void>;
  dropPublicCaches: () => Promise<void>;
}

interface Entry {
  ready: Promise<string>;
  src: string | undefined;
  holders: number;
}

export function createPhotoStore(deps: PhotoStoreDeps): PhotoStore {
  const cacheLimit = deps.cacheLimit ?? CACHE_LIMIT;
  const idleLimit = deps.idleLimit ?? IDLE_LIMIT;
  const entries = new Map<string, Entry>();
  // Змінюється з виходом: фото, що доїхало після нього, нікому не належить.
  let session = 0;

  async function openCache(): Promise<Cache | null> {
    try {
      return (await deps.caches()?.open(CACHE_NAME)) ?? null;
    } catch (error) {
      console.warn('[photos] кеш на пристрої недоступний:', error);
      return null;
    }
  }

  async function remember(cache: Cache, key: string, blob: Blob): Promise<void> {
    try {
      await cache.put(key, new Response(blob, { headers: { 'content-type': blob.type } }));
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - cacheLimit)).map((old) => cache.delete(old)));
    } catch (error) {
      // Місце скінчилось — фото все одно на екрані, лише без копії.
      console.warn('[photos] копію на пристрій не збережено:', error);
    }
  }

  async function blob(url: string): Promise<Blob> {
    const target = signedInUrl(url, deps.baseUrl());
    if (target === null) throw new Error('photo_not_ours');
    const mine = session;
    const guard = () => { if (mine !== session) throw new Error('photo_session_ended'); };

    const cache = await openCache();
    const saved = await cache?.match(target).catch(() => undefined);
    guard();
    if (saved) return saved.blob();

    const token = await deps.accessToken();
    if (!token) throw new Error('photo_no_session');
    guard();
    const response = await deps.fetch(target, {
      headers: { accept: ACCEPT, apikey: deps.apiKey() ?? '', authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error(`photo_http_${response.status}`);
    const body = await response.blob();
    guard();
    if (cache) void remember(cache, target, body);
    return body;
  }

  function drop(url: string, entry: Entry): void {
    if (entries.get(url) === entry) entries.delete(url);
    if (entry.src !== undefined) deps.revokeUrl(entry.src);
    entry.src = undefined;
  }

  function trimIdle(): void {
    const idle = [...entries].filter(([, entry]) => entry.holders === 0 && entry.src !== undefined);
    for (const [url, entry] of idle.slice(0, Math.max(0, idle.length - idleLimit))) drop(url, entry);
  }

  function acquire(url: string): PhotoLease {
    let entry = entries.get(url);
    if (!entry) {
      const created: Entry = { ready: Promise.resolve(''), src: undefined, holders: 0 };
      created.ready = blob(url).then(
        (body) => {
          created.src = deps.createUrl(body);
          // Усі пішли, поки їхало, — далі ним керує межа відпущених.
          if (created.holders === 0) queueMicrotask(trimIdle);
          return created.src;
        },
        (error: unknown) => {
          // Невдача не осідає: наступний показ пробує знову.
          if (entries.get(url) === created) entries.delete(url);
          throw error;
        },
      );
      // Хто відпустив раніше, той відмову не слухає; для решти вона лишається.
      created.ready.catch(() => undefined);
      entry = created;
    } else {
      entries.delete(url); // у кінець черги: щойно вжите — найсвіжіше
    }
    entries.set(url, entry);
    entry.holders += 1;

    const held = entry;
    let released = false;
    return {
      ready: held.ready,
      release: () => {
        if (released) return;
        released = true;
        held.holders -= 1;
        if (held.holders > 0) return;
        if (entries.get(url) === held) trimIdle();
        else drop(url, held); // сесія скінчилась, поки фото висіло на екрані
      },
    };
  }

  async function deleteCaches(names: readonly string[]): Promise<void> {
    try {
      const storage = deps.caches();
      if (storage) await Promise.all(names.map((name) => storage.delete(name)));
    } catch (error) {
      console.warn('[photos] кеш на пристрої не стерто:', error);
    }
  }

  return {
    isOwn: (url) => Boolean(url) && signedInUrl(url!, deps.baseUrl()) !== null,
    peek: (url) => entries.get(url)?.src,
    acquire,
    blob,
    dropPublicCaches: () => deleteCaches(PUBLIC_CACHES),
    reset: () => {
      session += 1;
      const old = [...entries];
      entries.clear();
      for (const [url, entry] of old) if (entry.holders === 0) drop(url, entry);
      return deleteCaches([CACHE_NAME, ...PUBLIC_CACHES]);
    },
  };
}

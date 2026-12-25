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
// МІНІАТЮРУ РОБИТЬ ПОРТАЛ, а не сховище (ADR-0278): на безкоштовному тарифі
// `render/image` відповідає 403. Адреса мініатюри (`thumbUrl`) лишається її
// ІМЕНЕМ — файл і ширина, — а в мережу їде лише цілий файл.
//
// Усе зовнішнє приходить через `PhotoStoreDeps`; справжнє — `storedPhotos.ts`.
// ============================================================

import type { PhotoSize } from './photoShrink';

const OPEN_FILE = '/storage/v1/object/public/';
const OPEN_THUMB = '/storage/v1/render/image/public/';
const OWN_FILE = '/storage/v1/object/authenticated/';

const CACHE_NAME = 'amore-photos-v1';

/** Кеші service worker до ADR-0277: у них лежать фото за публічними адресами. */
const PUBLIC_CACHES = ['supabase-thumbnails', 'supabase-storage'] as const;

/** Скільки файлів тримати на пристрої: цілі фото й мініатюри разом. */
const CACHE_LIMIT = 800;

/** Скільки щойно відпущених фото лишати готовими: повернення без миготіння. */
const IDLE_LIMIT = 80;

/** Файл сховища «для своїх» і розмір, у якому його просять (`null` — цілим). */
interface StoredFile {
  address: string;
  size: PhotoSize | null;
}

/**
 * Звіряється саме походження, а не початок рядка: за цією адресою їде токен
 * людини, і `ref.supabase.co.чужий.сайт` його отримати не має.
 */
function storedFile(url: string, baseUrl: string | undefined): StoredFile | null {
  if (!url || !baseUrl) return null;
  try {
    const base = new URL(baseUrl);
    const target = new URL(url);
    if (target.origin !== base.origin || target.username || target.password) return null;
    const root = base.pathname.replace(/\/+$/, '');
    const open = [OPEN_FILE, OPEN_THUMB].find((door) => target.pathname.startsWith(root + door));
    if (open === undefined) return null;

    // Розмір — наша справа; решта (`?t=…` проти кешу) їде далі.
    const query = new URLSearchParams(target.search);
    const width = Number(query.get('width'));
    const quality = Number(query.get('quality'));
    if (open === OPEN_THUMB) for (const name of ['width', 'quality']) query.delete(name);
    const rest = query.toString();
    return {
      address: `${target.origin}${root}${OWN_FILE}${target.pathname.slice((root + open).length)}${rest && `?${rest}`}`,
      size: open === OPEN_THUMB && width > 0 ? { width, quality: quality > 0 ? quality / 100 : 0.8 } : null,
    };
  } catch {
    return null; // не адреса взагалі
  }
}

/** Адреса «для своїх», або `null`, якщо це не файл нашого сховища. */
export function signedInUrl(url: string, baseUrl: string | undefined): string | null {
  return storedFile(url, baseUrl)?.address ?? null;
}

export interface PhotoStoreDeps {
  baseUrl: () => string | undefined;
  apiKey: () => string | undefined;
  accessToken: () => Promise<string | null>;
  fetch: typeof fetch;
  shrink: (source: Blob, size: PhotoSize) => Promise<Blob>;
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
  /** Самі байти: для вирізання фону. */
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
  // Файли в дорозі: дві ширини того самого фото — один запит.
  const travelling = new Map<string, Promise<Blob>>();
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

  /** Кинути, якщо людина, для якої почали, вже вийшла. */
  function still(mine: number): void {
    if (mine !== session) throw new Error('photo_session_ended');
  }

  async function wholeFile(address: string, cache: Cache | null, mine: number): Promise<Blob> {
    const saved = await cache?.match(address).catch(() => undefined);
    still(mine);
    if (saved) return saved.blob();

    const token = await deps.accessToken();
    if (!token) throw new Error('photo_no_session');
    still(mine);
    const response = await deps.fetch(address, {
      headers: { apikey: deps.apiKey() ?? '', authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error(`photo_http_${response.status}`);
    const body = await response.blob();
    still(mine);
    if (cache) void remember(cache, address, body);
    return body;
  }

  function fileOnce(address: string, cache: Cache | null, mine: number): Promise<Blob> {
    const known = travelling.get(address);
    if (known) return known;
    const trip = wholeFile(address, cache, mine).finally(() => {
      if (travelling.get(address) === trip) travelling.delete(address);
    });
    travelling.set(address, trip);
    return trip;
  }

  async function blob(url: string): Promise<Blob> {
    const file = storedFile(url, deps.baseUrl());
    if (file === null) throw new Error('photo_not_ours');
    const mine = session;
    const cache = await openCache();
    still(mine);
    if (file.size === null) return fileOnce(file.address, cache, mine);

    const { width, quality } = file.size;
    const key = `${file.address}${file.address.includes('?') ? '&' : '?'}width=${width}&quality=${quality}`;
    const saved = await cache?.match(key).catch(() => undefined);
    still(mine);
    if (saved) return saved.blob();

    const whole = await fileOnce(file.address, cache, mine);
    let small: Blob;
    try {
      small = await deps.shrink(whole, file.size);
    } catch (error) {
      console.warn('[photos] мініатюра не вийшла, показую ціле фото:', error);
      small = whole;
    }
    still(mine);
    // Ціле фото вже лежить під своєю адресою — другої копії не треба.
    if (cache && small !== whole) void remember(cache, key, small);
    return small;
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
      travelling.clear();
      for (const [url, entry] of old) if (entry.holders === 0) drop(url, entry);
      return deleteCaches([CACHE_NAME, ...PUBLIC_CACHES]);
    },
  };
}

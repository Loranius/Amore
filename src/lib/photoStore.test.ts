import { describe, expect, it, vi } from 'vitest';
import { createPhotoStore, signedInUrl, type PhotoStoreDeps } from './photoStore';

// ============================================================
// Фото зі сховища — лише від імені того, хто увійшов (ADR-0277).
// ============================================================

const BASE = 'https://ref.supabase.co';
const FILE = `${BASE}/storage/v1/object/public/photo-calendar/c1/2026/a.jpg`;
const THUMB = `${BASE}/storage/v1/render/image/public/photo-calendar/c1/2026/a.jpg?width=256&quality=72`;
const OWN_FILE = `${BASE}/storage/v1/object/authenticated/photo-calendar/c1/2026/a.jpg`;

/** Cache Storage у пам'яті: рівно ті методи, якими користується сховище. */
function memoryCaches() {
  const all = new Map<string, Map<string, Response>>();
  const storage = {
    open: async (name: string) => {
      const entries = all.get(name) ?? new Map<string, Response>();
      all.set(name, entries);
      return {
        match: async (key: string) => entries.get(key)?.clone(),
        put: async (key: string, value: Response) => { entries.delete(key); entries.set(key, value); },
        delete: async (key: string | Request) => entries.delete(typeof key === 'string' ? key : key.url),
        keys: async () => [...entries.keys()].map((url) => ({ url })),
      };
    },
    delete: async (name: string) => all.delete(name),
  };
  return { all, storage: storage as unknown as CacheStorage };
}

function setup(over: Partial<PhotoStoreDeps> = {}) {
  const caches = memoryCaches();
  let made = 0;
  const revoked: string[] = [];
  const fetchPhoto = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(
    async () => new Response('jpeg', { headers: { 'content-type': 'image/jpeg' } }),
  );
  const shrink = vi.fn<PhotoStoreDeps['shrink']>(async () => new Blob(['small'], { type: 'image/webp' }));
  const shown: Blob[] = [];
  const deps: PhotoStoreDeps = {
    baseUrl: () => BASE,
    apiKey: () => 'sb_publishable_x',
    accessToken: async () => 'jwt',
    fetch: fetchPhoto as unknown as typeof fetch,
    caches: () => caches.storage,
    createUrl: (blob) => { shown.push(blob); return `blob:${(made += 1)}`; },
    shrink,
    revokeUrl: (url) => { revoked.push(url); },
    ...over,
  };
  return { store: createPhotoStore(deps), fetchPhoto, caches, revoked, shrink, shown };
}

describe('signedInUrl', () => {
  it('переводить публічну адресу свого сховища на адресу «для своїх»', () => {
    expect(signedInUrl(FILE, BASE)).toBe(OWN_FILE);
    expect(signedInUrl(`${FILE}?v=5`, BASE)).toMatch(/a\.jpg\?v=5$/);
  });

  it('мініатюру просить цілим файлом: зменшувати сховище на цьому тарифі не вміє', () => {
    expect(signedInUrl(THUMB, BASE)).toBe(OWN_FILE);
    expect(signedInUrl(THUMB.replace('?', '?t=5&'), BASE)).toBe(`${OWN_FILE}?t=5`);
  });

  it('чужі адреси не чіпає: інакше токен людини поїхав би на чужий сайт', () => {
    for (const url of [
      'https://image.tmdb.org/t/p/w500/x.jpg',
      'https://other.supabase.co/storage/v1/object/public/photo-calendar/a.jpg',
      'https://ref.supabase.co.evil.com/storage/v1/object/public/a/b.jpg',
      'https://ref.supabase.co@evil.com/storage/v1/object/public/a/b.jpg',
      'http://ref.supabase.co/storage/v1/object/public/a/b.jpg',
      'https://shop.example/?u=https://ref.supabase.co/storage/v1/object/public/a/b.jpg',
      `${BASE}/storage/v1/object/sign/wishlist-memories/a.jpg?token=t`,
      'blob:https://ref.supabase.co/1', 'data:image/png;base64,AA', '/icons/a.png', '',
    ]) expect(signedInUrl(url, BASE), url).toBeNull();
  });

  it('без адреси проєкту нічого свого немає', () => {
    expect(signedInUrl(FILE, undefined)).toBeNull();
  });
});

describe('сховище фото', () => {
  it('просить файл із токеном людини й ключем порталу', async () => {
    const { store, fetchPhoto } = setup();
    await expect(store.acquire(THUMB).ready).resolves.toBe('blob:1');
    const [url, init] = fetchPhoto.mock.calls[0]!;
    expect(url).toBe(OWN_FILE);
    const headers = new Headers(init?.headers);
    expect(headers.get('authorization')).toBe('Bearer jwt');
    expect(headers.get('apikey')).toBe('sb_publishable_x');
  });

  it('без входу запиту нема взагалі', async () => {
    const { store, fetchPhoto } = setup({ accessToken: async () => null });
    await expect(store.acquire(FILE).ready).rejects.toThrow('photo_no_session');
    expect(fetchPhoto).not.toHaveBeenCalled();
  });

  it('те саме фото у двох місцях — один запит; відоме видно одразу', async () => {
    const { store, fetchPhoto } = setup();
    const [a, b] = [store.acquire(FILE), store.acquire(FILE)];
    expect(store.peek(FILE)).toBeUndefined();
    expect(await a.ready).toBe(await b.ready);
    expect(store.peek(FILE)).toBe('blob:1');
    expect(fetchPhoto).toHaveBeenCalledTimes(1);
  });

  it('після перезавантаження бере з кешу — без мережі й без токена', async () => {
    const first = setup();
    await first.store.acquire(FILE).ready;
    const second = setup({ caches: () => first.caches.storage, accessToken: async () => null });
    await expect(second.store.acquire(FILE).ready).resolves.toMatch(/^blob:/);
    expect(second.fetchPhoto).not.toHaveBeenCalled();
  });

  it('відмову сервера не кешує, і наступна спроба питає знову', async () => {
    const { store, fetchPhoto, caches } = setup();
    fetchPhoto.mockResolvedValueOnce(new Response('{}', { status: 400 }));
    await expect(store.acquire(FILE).ready).rejects.toThrow('photo_http_400');
    expect([...caches.all.values()].every((entries) => entries.size === 0)).toBe(true);
    await expect(store.acquire(FILE).ready).resolves.toMatch(/^blob:/);
  });

  it('відпущене фото ще якийсь час лишається, найстаріші — геть', async () => {
    const { store, revoked } = setup({ idleLimit: 1 });
    const urls = ['a', 'b'].map((name) => FILE.replace('a.jpg', `${name}.jpg`));
    for (const url of urls) {
      const lease = store.acquire(url);
      await lease.ready;
      lease.release();
      lease.release();
    }
    expect(revoked).toEqual(['blob:1']);
    expect(store.peek(urls[0]!)).toBeUndefined();
    expect(store.peek(urls[1]!)).toBe('blob:2');
  });

  it('фото, яке ще на екрані, не відкликається', async () => {
    const { store, revoked } = setup({ idleLimit: 0 });
    const held = store.acquire(FILE);
    await held.ready;
    const other = store.acquire(FILE);
    await other.ready;
    other.release();
    expect(revoked).toEqual([]);
    held.release();
    expect(revoked).toEqual(['blob:1']);
  });

  it('кеш на пристрої має стелю', async () => {
    const { store, caches } = setup({ cacheLimit: 3 });
    for (let i = 0; i < 6; i += 1) await store.acquire(FILE.replace('a.jpg', `${i}.jpg`)).ready;
    await vi.waitFor(() => expect([...caches.all.values()][0]!.size).toBe(3));
    expect([...[...caches.all.values()][0]!.keys()][0]).toContain('/3.jpg');
  });

  it('недоступний кеш (приватний режим) не заважає показати фото', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const broken = { open: async () => { throw new Error('denied'); }, delete: async () => false };
    const { store } = setup({ caches: () => broken as unknown as CacheStorage });
    await expect(store.acquire(FILE).ready).resolves.toBe('blob:1');
    warn.mockRestore();
  });
});

describe('мініатюра', () => {
  // Власник, 2026-12-25: бульбашки вішліста порожні, а картка фото показує.
  // Сховище відповідало на `render/image` відмовою 403 `FeatureNotEnabled`.
  it('зменшує фото сам, до потрібної ширини', async () => {
    const { store, shrink, shown } = setup();
    await store.acquire(THUMB).ready;
    expect(shrink).toHaveBeenCalledWith(expect.any(Blob), { width: 256, quality: 0.72 });
    expect(await shown[0]!.text()).toBe('small');
  });

  it('цілий файл не зменшує', async () => {
    const { store, shrink } = setup();
    await store.acquire(FILE).ready;
    expect(shrink).not.toHaveBeenCalled();
  });

  it('дві ширини одного фото водночас — один запит', async () => {
    const { store, fetchPhoto, shrink } = setup();
    await Promise.all([256, 768].map((w) => store.acquire(THUMB.replace('256', String(w))).ready));
    expect(fetchPhoto).toHaveBeenCalledTimes(1);
    expect(shrink).toHaveBeenCalledTimes(2);
  });

  it('другий візит бере готову мініатюру: ні мережі, ні зменшення', async () => {
    const first = setup();
    await first.store.acquire(THUMB).ready;
    const second = setup({ caches: () => first.caches.storage });
    await second.store.acquire(THUMB).ready;
    expect(second.fetchPhoto).not.toHaveBeenCalled();
    expect(second.shrink).not.toHaveBeenCalled();
    expect(await second.shown[0]!.text()).toBe('small');
  });

  it('не вдалось зменшити — показує ціле фото, а не порожнє місце', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { store, shown, shrink } = setup();
    shrink.mockRejectedValueOnce(new Error('decode'));
    await expect(store.acquire(THUMB).ready).resolves.toMatch(/^blob:/);
    expect(await shown[0]!.text()).toBe('jpeg');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('фото, яке зменшувалось під час виходу, на екран і в кеш не лягає', async () => {
    let finish: (blob: Blob) => void = () => {};
    const { store, shrink, caches } = setup();
    shrink.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const lease = store.acquire(THUMB);
    await vi.waitFor(() => expect(shrink).toHaveBeenCalled());
    await store.reset();
    finish(new Blob(['small']));
    await expect(lease.ready).rejects.toThrow('photo_session_ended');
    expect([...caches.all.values()].every((entries) => entries.size === 0)).toBe(true);
  });
});

describe('вихід із порталу', () => {
  it('стирає фото з пристрою й з пам\'яті', async () => {
    const { store, caches, revoked } = setup();
    const lease = store.acquire(FILE);
    await lease.ready;
    lease.release();
    await store.reset();
    expect(caches.all.size).toBe(0);
    expect(revoked).toEqual(['blob:1']);
    expect(store.peek(FILE)).toBeUndefined();
  });

  it('фото, що доїхало вже після виходу, у кеш не лягає', async () => {
    let finish: (response: Response) => void = () => {};
    const { store, fetchPhoto, caches } = setup();
    fetchPhoto.mockReturnValueOnce(new Promise((resolve) => { finish = resolve; }));
    const lease = store.acquire(FILE);
    await vi.waitFor(() => expect(fetchPhoto).toHaveBeenCalled());
    await store.reset();
    finish(new Response('jpeg'));
    await expect(lease.ready).rejects.toThrow('photo_session_ended');
    expect([...caches.all.values()].every((entries) => entries.size === 0)).toBe(true);
  });

  it('стирає й старі публічні кеші service worker', async () => {
    const { store, caches } = setup();
    await caches.storage.open('supabase-thumbnails');
    await caches.storage.open('supabase-storage');
    await caches.storage.open('google-fonts-files');
    await store.dropPublicCaches();
    expect([...caches.all.keys()]).toEqual(['google-fonts-files']);
  });
});

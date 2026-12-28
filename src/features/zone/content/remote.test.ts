import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_PROGRESS, recallProgress, loadProgress, SAVE_KEY, type KeyValueStore } from '../core/save';
import { loadPass, withLink, NO_PASS } from './pass';
import { NoPass, remoteSource } from './remote';
import { Refused } from './server';
import { placeholders } from './source';
import type { Opening, Stage } from './vault';

const MORNING = 'm'.repeat(22), SESSION = 's'.repeat(22), OWNER = 'o'.repeat(22);

function memoryStore(): KeyValueStore {
  const values = new Map<string, string>();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => void values.set(key, value), removeItem: (key) => void values.delete(key) };
}

function memoryDisk() {
  const values = new Map<string, unknown>();
  return {
    values,
    keep: async (key: string, value: unknown) => { values.set(key, value); return true; },
    read: async (key: string) => values.get(key),
    forget: async (keys: readonly string[]) => { for (const key of keys) values.delete(key); },
    keysWith: async (prefix: string) => [...values.keys()].filter((key) => key.startsWith(prefix)),
    keepBlob: async (key: string, blob: Blob) => { values.set(key, blob); return true; },
    readBlob: async (key: string) => (values.get(key) as Blob | undefined) ?? null,
  };
}

const opening = (stage: Stage, passes: readonly Stage[], change: Partial<Opening> = {}): Opening => ({
  stage, passes, owner: false, letter: null, progress: null,
  frames: [{ id: 'dyt-kit', caption: 'Перший', path: 'dyt-kit/1.jpg', url: 'https://x/1' }, { id: 'lis-cream', caption: '', path: null, url: null }],
  ...change,
});

function setup(answer: (body: Record<string, unknown>) => unknown, hash = `#k=${MORNING}`, store = memoryStore(), disk = memoryDisk()) {
  const sent: Record<string, unknown>[] = [];
  const send = vi.fn(async (body: Record<string, unknown> | Blob) => {
    sent.push(body as Record<string, unknown>);
    const value = answer(body as Record<string, unknown>);
    if (value instanceof Error) throw value;
    return value;
  });
  const download = vi.fn(async (url: string) => new Blob([url], { type: 'image/jpeg' }));
  const source = remoteSource({ store, hash, disk, send: send as never, download });
  return { source, send, sent, download, store, disk };
}

const offline = () => new TypeError('Failed to fetch');

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 200 }); });
afterEach(() => { vi.useRealTimers(); });

describe('посилання', () => {
  it('нова перепустка стає поруч зі старою, а та сама нічого не міняє', () => {
    const first = withLink(NO_PASS, `#k=${MORNING}`);
    expect(first).toEqual({ owner: false, keys: [MORNING], landed: 0 });
    expect(withLink(first, `#k=${SESSION}`).keys).toEqual([SESSION, MORNING]);
    expect(withLink(first, `#k=${MORNING}`).keys).toEqual([MORNING]);
    expect(withLink(first, '#k=сміття')).toBe(first);
    expect(withLink(first, '')).toBe(first);
  });

  it('огляд власника й гра не змішуються: діє останнє посилання', () => {
    const owner = withLink(withLink(NO_PASS, `#k=${MORNING}`), `#o=${OWNER}`);
    expect(owner).toEqual({ owner: true, keys: [OWNER], landed: 0 });
    expect(withLink(owner, `#k=${MORNING}`)).toEqual({ owner: false, keys: [MORNING], landed: 0 });
  });
});

describe('вхід', () => {
  it('без перепустки сервера навіть не питають', async () => {
    const { source, send } = setup(() => opening(1, [1]), '');
    await expect(source.open()).rejects.toBeInstanceOf(NoPass);
    expect(send).not.toHaveBeenCalled();
  });

  it('відмова — це двері, а збій — ні', async () => {
    await expect(setup(() => new Refused(401, 'no_pass')).source.open()).rejects.toBeInstanceOf(NoPass);
    await expect(setup(offline).source.open()).rejects.toBeInstanceOf(TypeError);
  });

  it('перепустка веде до свого етапу один раз, недійсна випадає', async () => {
    const store = memoryStore(), disk = memoryDisk();
    const first = setup(() => opening(1, [1]), `#k=${MORNING}`, store, disk).source;
    expect((await first.open()).arrived).toBe(1);
    first.landed();
    expect((await setup(() => opening(1, [1]), `#k=${MORNING}`, store, disk).source.open()).arrived).toBe(0);
    const next = setup(() => opening(2, [2, 1]), `#k=${SESSION}`, store, disk).source;
    expect((await next.open()).arrived).toBe(2);
    const broken = setup(() => opening(2, [0, 2, 1]), `#k=${'x'.repeat(22)}`, store, disk).source;
    await broken.open();
    expect(loadPass(store).keys).toEqual([SESSION, MORNING]);
  });
});

describe('фото й слова', () => {
  it('своє — зі сховища, порожнє — заглушка', async () => {
    const { source } = setup(() => opening(1, [1]));
    await source.open();
    const { memories, letter } = await source.content();
    expect(memories.get('dyt-kit')).toMatchObject({ caption: 'Перший', photo: expect.stringMatching(/^blob:/) as string });
    expect(memories.get('lis-cream')).toEqual(placeholders().memories.get('lis-cream'));
    expect(letter).toEqual(placeholders().letter);
  });

  it('удруге фото з диска, а замінене — нове, і старе з диска зникає', async () => {
    const store = memoryStore(), disk = memoryDisk();
    const first = setup(() => opening(1, [1]), `#k=${MORNING}`, store, disk);
    await first.source.open();
    await first.source.content();
    const again = setup(() => opening(1, [1]), '', store, disk);
    await again.source.open();
    await again.source.content();
    expect([first.download.mock.calls.length, again.download.mock.calls.length]).toEqual([1, 0]);
    const swapped = setup(() => opening(1, [1], { frames: [{ id: 'dyt-kit', caption: '', path: 'dyt-kit/2.jpg', url: 'https://x/2' }] }), '', store, disk);
    await swapped.source.open();
    expect((await swapped.source.content()).memories.get('dyt-kit')!.caption).toBe('');
    expect([...disk.values.keys()].filter((key) => key.startsWith('photo:'))).toEqual(['photo:dyt-kit/2.jpg']);
  });

  it('без зв’язку гра бере те, що вже привезла', async () => {
    const store = memoryStore(), disk = memoryDisk();
    const first = setup(() => opening(1, [1]), `#k=${MORNING}`, store, disk);
    await first.source.open();
    await first.source.content();
    const later = setup(offline, '', store, disk);
    expect(await later.source.open()).toEqual({ stage: 1, arrived: 0, progress: null });
    expect((await later.source.content()).memories.get('dyt-kit')!.caption).toBe('Перший');
    expect(later.download).not.toHaveBeenCalled();
  });

  it('фото, що не доїхало, просять ще двічі', async () => {
    const { source, download } = setup(() => opening(1, [1]));
    download.mockRejectedValueOnce(offline()).mockRejectedValueOnce(offline());
    await source.open();
    await source.content();
    expect(download).toHaveBeenCalledTimes(3);
  });
});

describe('копія прогресу', () => {
  const step = (place: string) => ({ ...EMPTY_PROGRESS, place });
  const kept = (sent: readonly Record<string, unknown>[]) => sent.filter(({ action }) => action === 'keep').map(({ progress }) => (progress as { place: string }).place);

  it('їде один раз після кількох кроків, а не доїхала — ще раз', async () => {
    let online = false;
    const { source, sent } = setup(({ action }) => (action === 'keep' && !online ? offline() : opening(1, [1])));
    await source.open();
    source.keep(step('dytiatky'));
    source.keep(step('lis'));
    await vi.advanceTimersByTimeAsync(2000);
    expect(kept(sent)).toEqual(['lis']);
    online = true;
    await vi.advanceTimersByTimeAsync(31000);
    expect(kept(sent)).toEqual(['lis', 'lis']);
    await vi.advanceTimersByTimeAsync(60000);
    expect(kept(sent)).toHaveLength(2);
  });

  it('сторінку закривають — їде зараз; у власника не їде взагалі', async () => {
    const player = setup(() => opening(1, [1]));
    await player.source.open();
    player.source.keep(step('lis'));
    await player.source.flush();
    expect(kept(player.sent)).toEqual(['lis']);
    const owner = setup(() => opening(3, [3], { owner: true }), `#o=${OWNER}`);
    await owner.source.open();
    owner.source.keep(step('lis'));
    await owner.source.flush();
    expect(kept(owner.sent)).toEqual([]);
  });

  it('лягає лише на телефон без власного запису', () => {
    const fresh = memoryStore(), used = memoryStore();
    used.setItem(SAVE_KEY, JSON.stringify(step('kivsh')));
    for (const store of [fresh, used]) recallProgress(store, step('lis'));
    expect([loadProgress(fresh).place, loadProgress(used).place]).toEqual(['lis', 'kivsh']);
    const empty = memoryStore();
    recallProgress(empty, null);
    expect(empty.getItem(SAVE_KEY)).toBeNull();
  });
});

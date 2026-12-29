// Вміст зі сховища. Сервер віддає лише відкриті етапи й адреси фото на кілька
// хвилин; фото одразу лягають на диск телефона, тож далі адреси не потрібні, а
// без зв'язку гра бере те, що вже привезла.
import type { KeyValueStore, Progress } from '../core/save';
import { symbolsOf } from '../story/words';
import * as deviceDisk from './disk';
import { loadPass, savePass, withLink, type Pass } from './pass';
import { Refused, send as sendToServer } from './server';
import { placeholders, type ContentSource, type Memory, type ZoneContent } from './source';
import type { Opening, SentFrame, Stage } from './vault';

const OPENING = 'opening:v1';
const PHOTO = 'photo:';
const PHOTO_TIMEOUT = 25000;
const TRIES = 3;
const PAUSE = 700;
/** Прогрес пишеться після кожного кроку, а їде — коли кроки вщухли. */
const SETTLE = 1500;
const RETRY = 30000;

export interface RemoteOptions {
  readonly store: KeyValueStore | null;
  readonly hash: string;
  readonly disk?: typeof deviceDisk;
  readonly send?: typeof sendToServer;
  readonly download?: (url: string) => Promise<Blob>;
}

/** Перепустки нема або вона вже не діє. */
export class NoPass extends Error {}

const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

async function downloadPhoto(url: string): Promise<Blob> {
  const response = await fetch(url, { signal: AbortSignal.timeout(PHOTO_TIMEOUT) });
  if (!response.ok) throw new Error(`zone: фото ${response.status}`);
  return response.blob();
}

/** Порожні місця до часу тримають заглушки: видно, чого ще бракує. */
export function contentOf(opening: Opening, photos: ReadonlyMap<string, string>): ZoneContent {
  const blank = placeholders();
  const fill = (memory: Memory): Memory => {
    const frame = opening.frames.find(({ id }) => id === memory.id);
    const photo = photos.get(memory.id);
    return { id: memory.id, photo: photo ?? memory.photo, caption: frame?.caption || (photo === undefined ? memory.caption : '') };
  };
  const words = (id: string) => opening.frames.find((frame) => frame.id === id)?.caption ?? '';
  return {
    guideName: blank.guideName,
    memories: new Map([...blank.memories].map(([id, memory]) => [id, fill(memory)])),
    roll: blank.roll.map(fill),
    guidePhoto: fill(blank.guidePhoto),
    ownCaption: words('own-frame') || blank.ownCaption,
    praise: words('word-praise') || blank.praise,
    // Щось інше за чотири цифри замок не відімкне нічим, тож лишається заглушка.
    date: /^\d{4}$/.test(words('word-date')) ? words('word-date') : blank.date,
    atoms: symbolsOf(words('word-pet')).length > 0 ? symbolsOf(words('word-pet')) : blank.atoms,
    // Фото без імені на стенд не повісиш: на нього нема записки.
    kin: blank.kin.map((one) => {
      const name = words(one.id);
      return name ? { ...one, name, photo: photos.get(one.id) ?? null } : one;
    }),
    letter: opening.letter ?? blank.letter,
  };
}

export function remoteSource({ store, hash, disk = deviceDisk, send = sendToServer, download = downloadPhoto }: RemoteOptions): ContentSource {
  let pass: Pass = withLink(loadPass(store), hash);
  let opening: Opening | null = null;
  /** Адреса картинки живе, доки жива сторінка: на неї дивляться картка й сцена. */
  const urls = new Map<string, string>();
  let pending: Progress | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const ownStage = (passes: readonly Stage[]) => passes.reduce<Stage>((most, stage) => (stage > most ? stage : most), 0);

  async function photoOf({ path, url }: SentFrame): Promise<string> {
    const ready = urls.get(path!);
    if (ready) return ready;
    let blob = await disk.readBlob(PHOTO + path);
    for (let attempt = 1; !blob; attempt += 1) {
      try {
        blob = await download(url!);
        await disk.keepBlob(PHOTO + path, blob);
      } catch (error) {
        if (attempt === TRIES) throw error;
        await wait(PAUSE * attempt);
      }
    }
    const made = URL.createObjectURL(blob);
    urls.set(path!, made);
    return made;
  }

  async function push(): Promise<void> {
    clearTimeout(timer);
    const progress = pending;
    if (!progress || pass.owner) return;
    pending = null;
    try {
      await send({ action: 'keep', keys: pass.keys, progress }, { keepalive: true });
    } catch (error) {
      console.info('[zone] копія прогресу ще не доїхала', error);
      // Новіший крок важливіший за той, що не доїхав.
      pending ??= progress;
      if (!(error instanceof Refused)) timer = setTimeout(() => void push(), RETRY);
    }
  }

  return {
    async open() {
      if (pass.keys.length === 0) throw new NoPass();
      const before = opening;
      savePass(store, pass);
      try {
        opening = await send<Opening>({ action: 'open', keys: pass.keys });
      } catch (error) {
        if (error instanceof Refused) {
          if (error.status === 401) throw new NoPass();
          throw error;
        }
        // Без зв'язку: те, що вже привезли раніше.
        const kept = before ?? ((await disk.read(OPENING)) as Opening | undefined);
        if (!kept) throw error;
        console.info('[zone] без зв’язку: беру збережене', error);
        opening = kept;
        return { stage: kept.stage, arrived: 0, progress: null };
      }
      const { passes, stage, progress } = opening;
      pass = { ...pass, keys: pass.keys.filter((_, i) => passes[i] !== 0) };
      savePass(store, pass);
      await disk.keep(OPENING, opening);
      const own = ownStage(passes);
      return { stage, arrived: !pass.owner && own > pass.landed ? own : 0, progress };
    },

    async content() {
      const now = opening;
      if (!now) throw new Error('zone: спершу open()');
      const withPhoto = now.frames.filter(({ path }) => path !== null);
      const photos = new Map(await Promise.all(withPhoto.map(async (frame) => [frame.id, await photoOf(frame)] as const)));
      const current = new Set(withPhoto.map(({ path }) => PHOTO + path));
      await disk.forget((await disk.keysWith(PHOTO)).filter((key) => !current.has(key)));
      return contentOf(now, photos);
    },

    async stage() {
      return (await send<{ readonly stage: Stage }>({ action: 'stage', keys: pass.keys })).stage;
    },

    landed() {
      const own = opening ? ownStage(opening.passes) : 0;
      if (own <= pass.landed) return;
      pass = { ...pass, landed: own };
      savePass(store, pass);
    },

    keep(progress) {
      if (pass.owner) return;
      pending = progress;
      clearTimeout(timer);
      if (typeof document !== 'undefined' && document.hidden) void push();
      else timer = setTimeout(() => void push(), SETTLE);
    },

    flush: push,
  };
}

// Її власний кадр. Живе лише на її телефоні, у IndexedDB: фото завелике для
// localStorage. Байти, а не Blob: приватні вкладки Safari блобів у базі не
// тримали. Не дали писати на диск — кадр лишається в пам'яті до перезавантаження.
import { encode, normalize } from '@/lib/images';

const DATABASE = 'zone';
const STORE = 'frames';
const KEY = 'own';
const MAX_SIDE = 1400;

interface Saved {
  readonly bytes: ArrayBuffer;
  readonly type: string;
}

const settled = <T>(request: IDBRequest<T>): Promise<T> => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error ?? new Error('zone: indexedDB'));
});

async function withStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const open = indexedDB.open(DATABASE, 1);
  open.onupgradeneeded = () => open.result.createObjectStore(STORE);
  const database = await settled(open);
  try {
    const transaction = database.transaction(STORE, mode);
    const finished = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error('zone: indexedDB'));
    });
    const value = await settled(work(transaction.objectStore(STORE)));
    await finished;
    return value;
  } finally {
    database.close();
  }
}

/** Чи ліг кадр на диск: як ні, гра про це каже. */
export async function saveOwnFrame(frame: Blob): Promise<boolean> {
  try {
    const saved: Saved = { bytes: await frame.arrayBuffer(), type: frame.type };
    await withStore('readwrite', (store) => store.put(saved, KEY));
    return true;
  } catch (error) {
    console.info('[zone] кадр лишився в пам’яті', error);
    return false;
  }
}

export async function loadOwnFrame(): Promise<Blob | null> {
  try {
    const saved = await withStore<Saved | undefined>('readonly', (store) => store.get(KEY) as IDBRequest<Saved | undefined>);
    return saved ? new Blob([saved.bytes], { type: saved.type }) : null;
  } catch (error) {
    console.info('[zone] кадру не прочитати', error);
    return null;
  }
}

export async function clearOwnFrame(): Promise<void> {
  try {
    await withStore('readwrite', (store) => store.delete(KEY));
  } catch (error) {
    console.info('[zone] кадру не прибрати', error);
  }
}

/** Адреса живе, доки кадр не перемальовано: раніше її забирати не можна. */
async function redraw(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { naturalWidth: w, naturalHeight: h } = image;
    const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
    return (await encode((context, cw, ch) => context.drawImage(image, 0, 0, cw, ch), Math.round(w * scale), Math.round(h * scale), 0.84)).blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * З камери чи галереї — у картку. Новий Safari показує HEIC сам; де не вміє,
 * кадр перекладає декодер порталу, і важить він кілька мегабайтів, тож лише тоді.
 */
export async function prepareOwnFrame(file: File): Promise<Blob> {
  try {
    return await redraw(file);
  } catch (error) {
    console.info('[zone] браузер сам кадру не відкрив', error);
    return redraw(await normalize(file));
  }
}

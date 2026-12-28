// Диск телефона, IndexedDB: фото завеликі для localStorage. Байти, а не Blob:
// приватні вкладки Safari блобів у базі не тримали. Диск — зручність, а не
// опора: не дали писати чи читати — гра йде далі й каже про це, де це важить.
const DATABASE = 'zone';
const STORE = 'frames';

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

export async function keep(key: string, value: unknown): Promise<boolean> {
  try {
    await withStore('readwrite', (store) => store.put(value, key));
    return true;
  } catch (error) {
    console.info('[zone] на диск не лягло', key, error);
    return false;
  }
}

export async function read(key: string): Promise<unknown> {
  try {
    return await withStore<unknown>('readonly', (store) => store.get(key));
  } catch (error) {
    console.info('[zone] з диска не прочитати', key, error);
    return undefined;
  }
}

export async function forget(keys: readonly string[]): Promise<void> {
  try {
    for (const key of keys) await withStore('readwrite', (store) => store.delete(key));
  } catch (error) {
    console.info('[zone] з диска не прибрати', error);
  }
}

export async function keysWith(prefix: string): Promise<readonly string[]> {
  try {
    const keys = await withStore('readonly', (store) => store.getAllKeys());
    return keys.filter((key): key is string => typeof key === 'string' && key.startsWith(prefix));
  } catch {
    return [];
  }
}

export async function keepBlob(key: string, blob: Blob): Promise<boolean> {
  const saved: Saved = { bytes: await blob.arrayBuffer(), type: blob.type };
  return keep(key, saved);
}

export async function readBlob(key: string): Promise<Blob | null> {
  const saved = (await read(key)) as Saved | undefined;
  return saved ? new Blob([saved.bytes], { type: saved.type }) : null;
}

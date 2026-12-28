// Її власний кадр. Живе лише на її телефоні. Не дали писати на диск — кадр
// лишається в пам'яті до перезавантаження.
import { encode, normalize } from '@/lib/images';
import { forget, keepBlob, readBlob } from './disk';

const KEY = 'own';
const MAX_SIDE = 1400;

/** Чи ліг кадр на диск: як ні, гра про це каже. */
export const saveOwnFrame = (frame: Blob): Promise<boolean> => keepBlob(KEY, frame);
export const loadOwnFrame = (): Promise<Blob | null> => readBlob(KEY);
export const clearOwnFrame = (): Promise<void> => forget([KEY]);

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

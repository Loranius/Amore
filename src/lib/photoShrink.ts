// ============================================================
// Мініатюра на самому пристрої (ADR-0278).
// ------------------------------------------------------------
// Зменшувати фото сховище вміє лише на платному тарифі; на безкоштовному воно
// відповідає 403 на кожну мініатюру. Тож портал бере файл і зменшує його сам:
// екран не тримає в пам'яті 1200×1600 заради кульки на 100 пікселів, а знімок
// на 50 мегапікселів не морозить прокрутку (виміряно 554 мс, ADR-0212).
// ============================================================
import { encode, supportsWebp } from './images';

export interface PhotoSize {
  width: number;
  /** 0…1, у шкалі WebP. */
  quality: number;
}

/** Ширина з заголовка файлу: повного декодування для цього не треба. */
async function naturalWidth(source: Blob): Promise<number> {
  const url = URL.createObjectURL(source);
  try {
    return await new Promise<number>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image.naturalWidth);
      image.onerror = () => reject(new Error('photo_not_an_image'));
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Фото не ширше за `width`; те саме фото, якщо зменшувати нічого чи нічим. */
export async function shrinkPhoto(source: Blob, { width, quality }: PhotoSize): Promise<Blob> {
  if (typeof createImageBitmap !== 'function') return source;
  // Safari пише з полотна лише JPEG, а той залив би прозорий фон чорним.
  if (!supportsWebp() && source.type !== 'image/jpeg') return source;
  if (await naturalWidth(source) <= width) return source;

  const bitmap = await createImageBitmap(source, {
    // Лише одна сторона: дві однакові розплющують неквадратне фото
    // (виміряно: 200×100 → 64×64 замість 64×32).
    resizeWidth: width,
    resizeQuality: 'medium',
    // `<img>` повертає знімок за EXIF сам, а тут типове значення різне в
    // різних версіях браузерів — без цього фото лягало б набік.
    imageOrientation: 'from-image',
  });
  try {
    const { blob } = await encode(
      (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h), bitmap.width, bitmap.height, quality,
    );
    return blob;
  } finally {
    bitmap.close();
  }
}

// ============================================================
// <Photo> — знімок у тому розмірі, в якому він ляже на екран.
// ------------------------------------------------------------
// Місце каже ширину кадру в CSS-пікселях, а мініатюру робить сховище фото
// порталу (`lib/photoStore.ts`): бере файл, зменшує й пам'ятає.
//
// `onError` тут означає одне: фото НЕ БУДЕ. Раніше він спрацьовував уже на
// невдалу мініатюру, поки `<Photo>` ще тягнув повний файл, і бульбашки
// вішліста, повіривши йому, лишались порожніми (ADR-0278).
// ============================================================
import type { ImgHTMLAttributes } from 'react';
import { thumbUrl, type ThumbOptions } from '@/lib/imageCdn';
import { StoredImage } from '@/components/ui/StoredImage';

interface PhotoProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  /** Адреса оригіналу з бази. */
  src: string | null | undefined;
  /** Ширина, з якою кадр ляже на екран, у CSS-пікселях. */
  cssWidth: number;
  /** Якість; занижується там, де кадр іде під затемненням. */
  quality?: ThumbOptions['quality'];
}

export function Photo({ src, cssWidth, quality, ...rest }: PhotoProps) {
  return (
    <StoredImage
      /*
       * `decoding="async"` ТИПОВЕ, а не за проханням кожного місця: синхронне
       * тримає головний потік рівно тоді, коли картка в'їжджає у в'юпорт.
       * `rest` іде після, тож будь-яке місце може його перевизначити.
       */
      decoding="async"
      {...rest}
      src={src ? thumbUrl(src, cssWidth, quality === undefined ? {} : { quality }) : undefined}
    />
  );
}

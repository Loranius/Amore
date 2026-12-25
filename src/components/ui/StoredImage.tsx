// ============================================================
// <StoredImage> — `<img>`, що вміє показати фото із закритого сховища.
// ------------------------------------------------------------
// Поводиться як звичайний `<img>`: той самий `src` із бази, ті самі `onLoad`
// й `onError`. Різниця лише для файлів нашого сховища: їх відкриває вхід
// людини (`lib/photoStore.ts`, ADR-0277), а не саме посилання. Чужа адреса,
// `blob:` і `data:` ідуть у браузер без змін.
//
// `loading="lazy"` браузер робить лише для адреси, яку вантажить сам, тож для
// фото зі сховища його відтворює спостерігач: файл їде, коли кадр наближається
// до екрана.
// ============================================================
import { useEffect, useRef, useState, type ComponentPropsWithRef } from 'react';
import { storedPhotos } from '@/lib/storedPhotos';

/** За скільки до екрана починати. */
const NEAR_SCREEN = '600px';

/** `true`, щойно кадр підійшов до екрана; далі вже не змінюється. */
function useNearScreen(image: React.RefObject<HTMLImageElement | null>, wait: boolean): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const node = image.current;
    if (!wait || near || !node) return undefined;
    if (typeof IntersectionObserver === 'undefined') { setNear(true); return undefined; }
    const observer = new IntersectionObserver(
      (seen) => { if (seen.some((one) => one.isIntersecting)) setNear(true); },
      // `scrollMargin` — той самий запас усередині власної прокрутки аркуша;
      // де його не знають, фото почне їхати, щойно з'явиться.
      { rootMargin: NEAR_SCREEN, scrollMargin: NEAR_SCREEN } as IntersectionObserverInit,
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [image, wait, near]);
  return !wait || near;
}

interface StoredPhotoOptions {
  /** `false` — ще не час: кадр далеко від екрана. */
  enabled?: boolean;
  /**
   * Поки їде наступне фото, лишати попереднє — так робить браузер, коли в
   * `<img>` міняють `src`. Для всього іншого чуже фото під новим гірше за
   * порожнє місце.
   */
  hold?: boolean;
  onFail?: () => void;
}

/** Адреса, яку можна дати браузеру просто зараз; `undefined` — фото ще їде. */
export function useStoredPhoto(
  url: string | null | undefined,
  { enabled = true, hold = false, onFail }: StoredPhotoOptions = {},
): string | undefined {
  const own = storedPhotos.isOwn(url);
  // Фото, яке вже в пам'яті, видно з першого кадру.
  const [shown, setShown] = useState(() => {
    const src = own && url ? storedPhotos.peek(url) : undefined;
    return src === undefined ? null : { url, src };
  });
  const fail = useRef(onFail);
  useEffect(() => { fail.current = onFail; });

  useEffect(() => {
    if (!own || !url) { setShown(null); return undefined; }
    if (!enabled && storedPhotos.peek(url) === undefined) return undefined;
    let alive = true;
    const lease = storedPhotos.acquire(url);
    lease.ready.then(
      (src) => { if (alive) setShown({ url, src }); },
      (error: unknown) => {
        if (!alive) return;
        console.warn('[photos] фото не відкрилось:', error);
        setShown(null);
        fail.current?.();
      },
    );
    return () => { alive = false; lease.release(); };
  }, [url, own, enabled]);

  if (!url) return undefined;
  if (!own) return url;
  if (enabled) {
    const ready = storedPhotos.peek(url);
    if (ready !== undefined) return ready;
  }
  return shown !== null && (hold || shown.url === url) ? shown.src : undefined;
}

type StoredImageProps = Omit<ComponentPropsWithRef<'img'>, 'src' | 'srcSet'> & {
  src: string | null | undefined;
};

export function StoredImage({ src, loading, ref, ...rest }: StoredImageProps) {
  const image = useRef<HTMLImageElement | null>(null);
  const own = storedPhotos.isOwn(src);
  const near = useNearScreen(image, own && loading === 'lazy');
  // Справжня подія `error` на самому `<img>`: місця, що ховають кадр чи
  // пробують іншу адресу, не мають знати, хто саме не зміг завантажити.
  const shown = useStoredPhoto(src, {
    enabled: near,
    hold: true,
    onFail: () => image.current?.dispatchEvent(new Event('error')),
  });

  return (
    <img
      {...rest}
      ref={(node) => {
        image.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      }}
      {...(own || loading === undefined ? {} : { loading })}
      src={shown}
    />
  );
}

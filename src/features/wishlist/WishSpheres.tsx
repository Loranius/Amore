import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Photo } from '@/components/ui/Photo';
import { HeartIcon } from '@/components/icons/NavIcon';
import { readDeviceQuality } from '@/features/world/deviceQuality';
import { buildWishSphereField, type WishSpherePlacement } from './wishSphereField';
import { useWishSphereBilliards, type WishSphereBilliards } from './useWishSphereBilliards';
import { startWishSphereFarewell } from './wishSphereFarewell';
import { wishPriority } from './wishPriority';
import { useSwappedItems } from './useSwappedItems';

// ============================================================
// Бажання кулями: одне поле на активні й виконані (ADR-0279).
// ------------------------------------------------------------
// Куля — кругле фото з назвою під ним, без скла й сяйва. Її можна штовхнути:
// інерція, зіткнення й повернення додому лишились (`useWishSphereBilliards`),
// розмір і далі означає вагу мрії. Це справжня кнопка: до неї доходить Tab.
// ============================================================

export interface WishSphereItem {
  id: number;
  title: string;
  priority: string | null;
  /** Кандидати на фото за чергою: не завантажився перший — беремо наступний. */
  photos: readonly string[];
}

/** Наскільки шар зсувається за курсором, пікселі на половину екрана. */
const PARALLAX_BY_LAYER: Readonly<Record<WishSpherePlacement['layer'], number>> = {
  far: 3,
  mid: 7,
  near: 12,
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function WishSphere({ item, place, billiards, onOpen }: {
  item: WishSphereItem;
  place: WishSpherePlacement;
  billiards: WishSphereBilliards;
  onOpen: (id: number) => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const photo = item.photos[attempt] ?? null;

  return (
    <button
      type="button"
      className="wl-sphere"
      data-layer={place.layer}
      ref={(node) => { billiards.register(item.id, node); }}
      // Положення сюди не пишеться: його щокадру ставить фізика рядком
      // `transform`, і два власники одного стилю затирали б одне одного.
      style={{
        '--sphere-size': `${place.diameter}px`,
        '--sphere-drift-x': `${place.driftX}px`,
        '--sphere-drift-y': `${place.driftY}px`,
        '--sphere-period': `${place.period}s`,
        '--sphere-phase': `-${place.phase}s`,
      } as React.CSSProperties}
      onPointerDown={(event) => { billiards.onPointerDown(item.id, event); }}
      onClick={() => {
        // Кидок — не тап: інакше кожен удар закінчувався б відкритою карткою.
        if (!billiards.wasThrown(item.id)) onOpen(item.id);
      }}
    >
      <span className="wl-sphere__drift">
        <span className="wl-sphere__body" aria-hidden="true">
          {photo === null ? <HeartIcon size={26} /> : (
            <Photo
              className="wl-sphere__image"
              src={photo}
              cssWidth={192}
              alt=""
              loading="lazy"
              // Ключ за адресою: без нього подія про наступного кандидата не прийде.
              key={photo}
              onError={() => setAttempt((current) => current + 1)}
            />
          )}
        </span>
        <span className="wl-sphere__name">{item.title}</span>
      </span>
    </button>
  );
}

export function WishSpheres({ items, label, onOpen, onShowAll }: {
  items: WishSphereItem[];
  label: string;
  onOpen: (id: number) => void;
  /** Решта, що не вмістилась у стелю, має шлях — список. */
  onShowAll: () => void;
}) {
  const field = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [quality] = useState(readDeviceQuality);
  const [still] = useState(prefersReducedMotion);
  const { shown, phase } = useSwappedItems(items, still);

  // Поле міряється, а не вгадується: сузір'я розкладається в пікселях.
  useLayoutEffect(() => {
    const node = field.current;
    if (node === null) return;
    const measure = () => {
      const box = node.getBoundingClientRect();
      setSize((current) => (
        Math.abs(current.width - box.width) < 1 && Math.abs(current.height - box.height) < 1
          ? current
          : { width: box.width, height: box.height }
      ));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => { observer.disconnect(); };
  }, []);

  const places = useMemo(() => {
    if (size.width === 0 || size.height === 0) return [];
    return buildWishSphereField({
      subjects: shown.map((item) => ({ id: item.id, priority: wishPriority(item.priority) })),
      field: size,
      quality,
    });
  }, [shown, size, quality]);
  const placeById = useMemo(() => new Map(places.map((place) => [place.id, place])), [places]);

  const billiards = useWishSphereBilliards({ places, size, still, parallaxByLayer: PARALLAX_BY_LAYER });

  // Вихід із модуля: кулі летять далі ліворуч. Знімок робить layout-ефект, бо
  // пасивний cleanup приходить уже після того, як React зняв вузли. Рішення
  // відкладене на кадр: перемикання на список теж знімає кулі, але модуль
  // при цьому лишається, і знімок викидається.
  useLayoutEffect(() => {
    const node = field.current;
    return () => {
      if (node === null || still) return;
      const cancel = startWishSphereFarewell(node);
      if (cancel === null) return;
      window.requestAnimationFrame(() => {
        if (document.querySelector('.wishlist') !== null) cancel();
      });
    };
  }, [still]);

  const hidden = Math.max(0, shown.length - places.length);

  return (
    <>
      <div className="wl-sphere-field" ref={field} role="group" aria-label={label} data-phase={phase}>
        {shown.map((item) => {
          const place = placeById.get(item.id);
          return place && (
            <WishSphere key={item.id} item={item} place={place} billiards={billiards} onOpen={onOpen} />
          );
        })}
      </div>
      {places.length > 0 && hidden > 0 && (
        <button type="button" className="chip wl-sphere-more" onClick={onShowAll}>
          Ще {hidden} у списку
        </button>
      )}
    </>
  );
}

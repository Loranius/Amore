import { useEffect, useState } from 'react';
import { HeartIcon } from '@/components/icons/NavIcon';
import { WishlistProductVisual } from './WishlistProductVisual';
import type { WishlistImageDisplayMode } from './wishlistImageModes';
import type { WishlistImagePreference } from './wishlistImagePreference';

interface WishlistGridCardItem {
  id: number;
  title: string;
  price: number | null;
  image_url: string | null;
  processed_image_url?: string | null | undefined;
  image_mode?: WishlistImageDisplayMode | null | undefined;
  image_preference?: WishlistImagePreference | undefined;
  image_processing_revision?: number | undefined;
}

/** Одна картка на активні й виконані бажання (ADR-0056). */
export function WishlistGridCard({ item, meta, onOpen }: {
  item: WishlistGridCardItem;
  /** Другий рядок замість ціни: дата подарунка або «Дарую я». */
  meta?: string;
  onOpen: () => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => { setImageFailed(false); }, [item.image_url]);

  const second = meta
    ?? (item.price == null ? null : `${Math.round(item.price).toLocaleString('uk-UA')} ₴`);

  return (
    <button type="button" className="wl-card" aria-haspopup="dialog" onClick={onOpen}>
      <span className="wl-card__photo" aria-hidden="true">
        {item.image_url && !imageFailed ? (
          <WishlistProductVisual
            src={item.image_url}
            alt=""
            wishId={item.id}
            processedSrc={item.processed_image_url}
            modeHint={item.image_mode}
            preference={item.image_preference}
            processingRevision={item.image_processing_revision}
            onError={() => setImageFailed(true)}
          />
        ) : <HeartIcon size={26} />}
      </span>
      <span className="wl-card__title">{item.title}</span>
      {second && <span className="wl-card__meta">{second}</span>}
    </button>
  );
}

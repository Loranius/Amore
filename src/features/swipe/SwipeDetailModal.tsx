// ============================================================
// SwipeDetailModal — деталі картки свайпу + трейлер (порт openDetailModal)
// ============================================================
import { StarIcon } from '@/components/icons/UiIcon';
import { ModalClose } from '@/components/ui/ModalClose';
import { useQuery } from '@tanstack/react-query';
import { tmdbTrailer } from '@/lib/tmdb';
import type { SwipeCard, SwipeType } from '@/types';
import { useModal } from '@/components/ui/useModal';

interface Props {
  card: SwipeCard;
  type: SwipeType;
  onClose: () => void;
}

export function SwipeDetailModal({ card, type, onClose }: Props) {
  const { overlayProps, sheetRef } = useModal({ onClose });
  const { data: trailerKey, isPending } = useQuery({
    queryKey: ['tmdb', 'trailer', type, card.tmdb_id],
    staleTime: 30 * 60_000,
    queryFn: () => tmdbTrailer(type, card.tmdb_id),
  });


  return (
    <div className="modal-overlay" {...overlayProps}>
      <div aria-label={card.title} ref={sheetRef} className="modal-sheet detail-modal" role="dialog" aria-modal="true">
        <ModalClose onClose={onClose} />
        {card.poster_path && <img className="detail-poster" src={card.poster_path} alt="" />}
        <h3 className="detail-title">{card.title}</h3>
        <div className="detail-meta">
          {card.year && <span>{card.year}</span>}
          {card.rating && <span><StarIcon size={12} /> {card.rating}</span>}
        </div>
        {card.overview && <p className="detail-overview">{card.overview}</p>}

        <div className="detail-trailer">
          {isPending ? (
            <p className="detail-no-trailer">⏳ Шукаємо трейлер…</p>
          ) : trailerKey ? (
            <div className="detail-player-wrap">
              <iframe
                className="detail-player"
                src={`https://www.youtube.com/embed/${trailerKey}?rel=0`}
                allowFullScreen
                title="Трейлер"
              />
            </div>
          ) : (
            <p className="detail-no-trailer">Трейлер не знайдено</p>
          )}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Закрити
          </button>
        </div>
      </div>
    </div>
  );
}

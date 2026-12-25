// ============================================================
// MediaDetailModal — деталі з TMDB + трейлер + відгуки (порт openMediaDetailModal)
// ------------------------------------------------------------
// TMDB-деталі тягне useTmdbDetails; трейлер вбудовується у <iframe>
// лише за кліком (не автозавантаження). Відгуки — з рядка item.
// ============================================================
import { StoredImage } from '@/components/ui/StoredImage';
import { useState } from 'react';
import { ModalClose } from '@/components/ui/ModalClose';
import { FilmIcon } from '@/components/icons/NavIcon';
import { PencilIcon, PlayIcon, PlusIcon } from '@/components/icons/UiIcon';
import { useTmdbDetails } from './useTmdb';
import { usePeople } from '@/features/_shared/useUsers';
import type { MediaItem } from '@/types';
import { reviewOf, type ReviewWho } from './useMedia';
import { useModal } from '@/components/ui/useModal';

interface MediaDetailModalProps {
  item: MediaItem;
  onClose: () => void;
  onEdit: (item: MediaItem) => void;
  onDelete: (id: number) => void;
  onReview: (item: MediaItem, who: ReviewWho) => void;
}

export function MediaDetailModal({ item, onClose, onEdit, onDelete, onReview }: MediaDetailModalProps) {
  const { data: details, isPending } = useTmdbDetails(item);
  const people = usePeople();
  const [playTrailer, setPlayTrailer] = useState(false);
  const { overlayProps, sheetRef } = useModal({ onClose });


  const poster = details?.poster ?? item.poster_url;

  return (
    <div
      className="modal-overlay"
      {...overlayProps}
    >
      <div aria-label={item.title} ref={sheetRef} className="modal-sheet media-detail-modal" role="dialog" aria-modal="true">
        <ModalClose onClose={onClose} />
        <div className="media-detail-backdrop">
          {details?.backdrop && <img className="media-detail-backdrop-img" src={details.backdrop} alt="" />}
          <div className="media-detail-hero">
            {poster ? (
              <StoredImage className="media-detail-poster" src={poster} alt="" />
            ) : (
              <div className="media-detail-poster-ph"><FilmIcon size={30} /></div>
            )}
            <div className="media-detail-hero-info">
              <div className="media-detail-title">{details?.title ?? item.title}</div>
              <div className="media-detail-meta">
                {isPending ? 'Завантаження…' : details && [
                  details.year,
                  details.rating && `TMDB ${details.rating}`,
                  details.runtime && `${details.runtime} хв`,
                  ...details.genres,
                ].filter(Boolean).join(', ')}
              </div>
            </div>
          </div>
        </div>

        <div className="media-detail-body">
          {details?.overview && <p className="media-detail-overview">{details.overview}</p>}

          {!isPending &&
            (details?.youtubeKey ? (
              playTrailer ? (
                <div className="media-detail-trailer">
                  <iframe
                    src={`https://www.youtube.com/embed/${details.youtubeKey}?autoplay=1`}
                    allow="autoplay; encrypted-media"
                    allowFullScreen
                    title="Трейлер"
                  />
                </div>
              ) : (
                <button type="button" className="btn btn-ghost" onClick={() => setPlayTrailer(true)}>
                  <PlayIcon size={16} />
                  <span>Дивитись трейлер</span>
                </button>
              )
            ) : (
              details === null && <div className="media-detail-trailer-loading">Не вдалось завантажити дані TMDB</div>
            ))}

          {/* Увесь рядок — кнопка: олівець у кутку мав 17×21 px (ADR-0050). */}
          <div className="media-detail-reviews">
            {people.map((person) => {
              const review = reviewOf(item, person.id);
              const rating = review?.rating ?? null;
              const comment = review?.comment ?? null;
              const name = person.displayName;
              return (
                <button
                  key={person.id}
                  type="button"
                  className="media-detail-review-row"
                  onClick={() => onReview(item, person.id)}
                  aria-label={rating || comment
                    ? `Змінити відгук: ${name}`
                    : `Додати відгук: ${name}`}
                >
                  <span className="media-detail-review-who">
                    {name}
                    <small>{comment || (rating ? 'Без коментаря' : 'Ще без відгуку')}</small>
                  </span>
                  <span className="media-detail-review-rating">{rating ?? ''}</span>
                  {rating || comment ? <PencilIcon size={18} /> : <PlusIcon size={20} />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost media-delete" onClick={() => onDelete(item.id)}>
            Видалити
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => onEdit(item)}>
            Редагувати
          </button>
        </div>
      </div>
    </div>
  );
}

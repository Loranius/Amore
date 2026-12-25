// ============================================================
// MediaCard — постер на полиці: дотик відкриває деталі, де й відгук, і видалення
// ============================================================
import { useState } from 'react';
import { StoredImage } from '@/components/ui/StoredImage';
import { FilmIcon } from '@/components/icons/NavIcon';
import { STATUS_CONFIG } from './mediaConstants';
import { usePeople } from '@/features/_shared/useUsers';
import type { MediaItem } from '@/types';

interface MediaCardProps {
  item: MediaItem;
  onOpen: (item: MediaItem) => void;
}

export function MediaCard({ item, onOpen }: MediaCardProps) {
  const statusLabel = STATUS_CONFIG[item.type][item.status];
  const people = usePeople();
  // Постер, що не завантажився (TMDB прибрав файл, мережа впала), лягає тією
  // ж заглушкою, що й фільм без постера. Без цього картка показувала значок
  // «битої картинки» браузера і назву вдруге — підписом `alt` поверх
  // порожнього кадру (знайдено на живому порталі, ADR-0269).
  const [posterFailed, setPosterFailed] = useState<string | null>(null);
  const showPoster = Boolean(item.poster_url) && posterFailed !== item.poster_url;
  // Оцінки — у порядку людей пари.
  const ratings = people
    .map((person) => ({ person, rating: item.reviews.find((r) => r.user_id === person.id)?.rating ?? null }))
    .filter((one): one is { person: typeof one.person; rating: number } => one.rating !== null);

  return (
    <button type="button" className="media-card" onClick={() => onOpen(item)}>
      {showPoster ? (
        // `alt` порожній: назва стоїть текстом одразу під постером.
        <StoredImage
          className="media-poster"
          src={item.poster_url}
          alt=""
          loading="lazy"
          onError={() => setPosterFailed(item.poster_url)}
        />
      ) : (
        <span className="media-poster-placeholder" aria-hidden="true"><FilmIcon size={26} /></span>
      )}
      <span>
        <span className="media-card-title">{item.title}</span>
        <br />
        <span className="media-card-meta">
          {ratings.length === 0 ? statusLabel : ratings.map(({ person, rating }, index) => (
            <span key={person.id}>{index > 0 && ', '}{person.displayName} <b>{rating}</b></span>
          ))}
        </span>
      </span>
    </button>
  );
}

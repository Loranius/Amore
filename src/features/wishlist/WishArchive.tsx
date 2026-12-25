import { useEffect, useMemo, useRef, useState } from 'react';
import { useUsersMap } from '@/features/_shared/useUsers';
import { EmptyState } from '@/components/ui/EmptyState';
import { ExternalLinkIcon } from '@/components/icons/UiIcon';
import { HeartIcon } from '@/components/icons/NavIcon';
import { ArchiveWishEditModal } from './ArchiveWishEditModal';
import { ProgressivePhoto } from './ProgressivePhoto';
import { WishSheet } from './WishSheet';
import { WishSpheres } from './WishSpheres';
import { WishlistGridCard } from './WishlistGridCard';
import { WishlistGridSkeleton } from './WishlistSkeleton';
import { groupArchive, formatMoment, momentValue } from './wishArchiveModel';
import { partnerGenitive } from './partnerLabel';
import { useWishlistArchive } from './useWishlistArchive';
import type { WishlistViewMode } from './wishlistBoardView';
import type { GiftMemoryArchiveItem, WishlistArchiveScope } from './wishlistRpc';

// Виконані бажання: той самий вигляд, що й в активних (ADR-0056, ADR-0279).

export function WishArchive({ scope, ownerId, view, focusWishId, focusKey, onShowAll, onPhotoClick }: {
  scope: WishlistArchiveScope;
  ownerId: number | null;
  view: WishlistViewMode;
  /** Бажання, заради якого відкрили сповіщення. */
  focusWishId: number | null;
  focusKey: string | null;
  onShowAll: () => void;
  onPhotoClick: (src: string) => void;
}) {
  const isShared = scope === 'shared';
  const usersMap = useUsersMap();
  const { data, isPending, isError, refetch } = useWishlistArchive(scope, ownerId, true);
  const groups = useMemo(() => groupArchive(data ?? []), [data]);
  const items = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const [openedId, setOpenedId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const opened = items.find((item) => item.id === openedId) ?? null;

  // Сповіщення веде просто до спогаду, і лише раз: далі аркушем керує пара.
  const focused = useRef<string | null>(null);
  useEffect(() => {
    const key = `${focusKey ?? ''}:${focusWishId ?? ''}`;
    if (focusWishId === null || focused.current === key) return;
    if (!items.some((item) => item.id === focusWishId)) return;
    focused.current = key;
    setOpenedId(focusWishId);
  }, [focusKey, focusWishId, items]);

  if (isPending) {
    return <div role="status" aria-label="Завантаження виконаних бажань"><WishlistGridSkeleton /></div>;
  }

  if (isError) {
    return (
      <EmptyState
        title="Не вдалося відкрити виконані"
        hint="Вони на місці, просто не завантажились."
        action={<button type="button" className="btn btn-secondary" onClick={() => void refetch()}>Спробувати ще</button>}
      />
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title={isShared ? 'Перша спільна мрія ще попереду' : 'Перший подарунок ще попереду'}
        hint={isShared
          ? 'Після виконання вона залишиться тут із фото, відео та вашими словами.'
          : 'Сюди потрапляють здійснені бажання. Давній подарунок можна додати кнопкою вгорі.'}
      />
    );
  }

  return (
    <>
      {view === 'bubbles' ? (
        <WishSpheres
          label={isShared ? 'Здійснені спільні мрії' : 'Подаровані бажання'}
          items={items.map((item) => ({
            id: item.id,
            title: item.title,
            priority: item.priority,
            photos: [item.reaction_photo_url, item.image_url].filter((src): src is string => Boolean(src)),
          }))}
          onOpen={setOpenedId}
          onShowAll={onShowAll}
        />
      ) : groups.map((group) => (
        <section key={group.key} aria-label={group.label}>
          <h2 className="section-title">{group.label}</h2>
          <div className="wl-grid">
            {group.items.map((item) => (
              <WishlistGridCard
                key={item.id}
                item={item}
                meta={formatMoment(momentValue(item))}
                onOpen={() => setOpenedId(item.id)}
              />
            ))}
          </div>
        </section>
      ))}

      {opened && (
        <ArchiveMemorySheet
          item={opened}
          giverName={isShared || opened.fulfilled_by == null ? null : usersMap[opened.fulfilled_by] ?? null}
          onClose={() => setOpenedId(null)}
          onPhotoClick={onPhotoClick}
          onEdit={() => {
            setOpenedId(null);
            setEditingId(opened.id);
          }}
        />
      )}

      {editingId !== null && (
        <ArchiveWishEditModal
          wishId={editingId}
          ownerId={ownerId}
          shared={isShared}
          onClose={() => setEditingId(null)}
          onPhotoClick={onPhotoClick}
        />
      )}
    </>
  );
}

function ArchiveMemorySheet({ item, giverName, onClose, onPhotoClick, onEdit }: {
  item: GiftMemoryArchiveItem;
  giverName: string | null;
  onClose: () => void;
  onPhotoClick: (src: string) => void;
  onEdit: () => void;
}) {
  const photo = item.reaction_photo_url ?? item.image_url;
  const video = item.reaction_video_url && (
    <video
      className="wish-sheet__video"
      src={item.reaction_video_url}
      controls
      playsInline
      preload="metadata"
      aria-label={`Відео моменту: ${item.title}`}
    />
  );
  const blank = (
    <span className="wish-sheet__photo wish-sheet__photo--empty" aria-hidden="true"><HeartIcon size={34} /></span>
  );

  return (
    <WishSheet
      title={item.title}
      facts={[
        formatMoment(momentValue(item)),
        giverName ? `від ${partnerGenitive(giverName)}` : null,
      ]}
      price={item.price}
      closeLabel="Закрити спогад"
      onClose={onClose}
      media={photo ? (
        <ProgressivePhoto
          src={photo}
          alt={`Спогад про мрію «${item.title}»`}
          ariaLabel={`Відкрити фото моменту: ${item.title}`}
          buttonClassName="wish-sheet__photo"
          onOpen={(src) => {
            onClose();
            onPhotoClick(src);
          }}
          fallback={blank}
        />
      ) : video || blank}
      footer={<button type="button" className="btn btn-secondary" onClick={onEdit}>Редагувати</button>}
    >
      {item.memory_comment && <blockquote className="wish-sheet__quote">{item.memory_comment}</blockquote>}
      {item.description && <p className="wish-sheet__text">{item.description}</p>}
      {photo && video}
      {item.link && (
        <a className="wish-sheet__link" href={item.link} target="_blank" rel="noopener noreferrer">
          Відкрити подарунок <ExternalLinkIcon size={18} />
        </a>
      )}
    </WishSheet>
  );
}

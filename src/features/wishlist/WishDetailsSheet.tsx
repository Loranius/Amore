import { useEffect, useState, type ReactNode } from 'react';
import { useUsersMap } from '@/features/_shared/useUsers';
import { ExternalLinkIcon, PencilIcon, SwapIcon, TrashIcon } from '@/components/icons/UiIcon';
import { HeartIcon } from '@/components/icons/NavIcon';
import { DotsIcon } from '@/components/icons/PlanIcon';
import { wishCardStatusLabel, type WishCardContext } from './wishCardPresentation';
import { canReceive, resolveWishDetailsContext, wishlistProductHost } from './wishDetailsPresentation';
import { partnerGenitive } from './partnerLabel';
import { wishPriorityLabel } from './wishPriority';
import { WishlistProductVisual } from './WishlistProductVisual';
import { WishSheet } from './WishSheet';
import type { WishlistItemV3 } from './wishlistRpc';

export interface WishDetailsSheetProps {
  item: WishlistItemV3;
  context?: WishCardContext | undefined;
  isOwn: boolean;
  canManageReservation: boolean;
  busy: boolean;
  onClose: () => void;
  onPhotoClick: (src: string) => void;
  onEdit: (item: WishlistItemV3) => void;
  onDelete: (id: number) => void;
  onReserve: (id: number, reserved: boolean) => void;
  onPurchased: (item: WishlistItemV3) => void;
  onFulfill: (item: WishlistItemV3) => void;
  onMove: (item: WishlistItemV3) => void;
  /** Нема, коли в пари ще нема партнера. */
  onReceived?: ((item: WishlistItemV3) => void) | undefined;
}

export function WishDetailsSheet({
  item,
  context,
  isOwn,
  canManageReservation,
  busy,
  onClose,
  onPhotoClick,
  onEdit,
  onDelete,
  onReserve,
  onPurchased,
  onFulfill,
  onMove,
  onReceived,
}: WishDetailsSheetProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const usersMap = useUsersMap();
  const isShared = item.completion_mode === 'shared';
  const resolvedContext = resolveWishDetailsContext(item, isOwn, context);
  const creatorName = resolvedContext === 'shared' ? usersMap[item.owner] : null;

  useEffect(() => { setImageFailed(false); }, [item.image_url]);

  const closeAndRun = (action: () => void) => {
    onClose();
    action();
  };

  // Одна головна дія на аркуш (ADR-0255) — за тим, чия мрія: своя —
  // «Редагувати», партнера — «Подарую», спільна — «Здійснили». Решта — в «•••».
  const mineToGive = canManageReservation && item.reserved;
  const editIsPrimary = isOwn && !isShared && item.can_edit && !mineToGive;

  const action = (label: string, run: () => void, kind = 'btn') => (
    <button type="button" className={kind} disabled={busy} onClick={() => closeAndRun(run)}>
      {label}
    </button>
  );

  const primary = (): ReactNode => {
    if (isShared) return item.can_complete ? action('Здійснили', () => onFulfill(item)) : null;
    if (mineToGive && item.status === 'reserved') {
      return (
        <>
          {action('Не дарую', () => onReserve(item.id, false), 'btn btn-ghost')}
          {action('Куплено', () => onPurchased(item))}
        </>
      );
    }
    if (mineToGive && (item.status === 'purchased' || item.status === 'preparing_surprise')) {
      return action('Подарунок вручено', () => onFulfill(item));
    }
    if (editIsPrimary) return action('Редагувати', () => onEdit(item));
    if (isOwn || item.reserved || !item.can_reserve) return null;
    return action('Подарую', () => onReserve(item.id, true));
  };

  const primaryAction = primary();
  const canEditFromMenu = item.can_edit && !editIsPrimary;
  const receivable = canReceive(item, isOwn, Boolean(onReceived));
  const hasMenu = canEditFromMenu || item.can_move || item.can_delete || receivable;
  // Бажання, яке вже хтось готує, — новина, а не дія.
  const beingPrepared = item.reserved && !isShared && !canManageReservation;

  return (
    <WishSheet
      title={item.title}
      facts={[
        wishPriorityLabel(item.priority),
        beingPrepared ? null : wishCardStatusLabel({
          context: resolvedContext,
          completionMode: item.completion_mode,
          status: item.status,
          reserved: item.reserved,
          canManageReservation,
        }),
        creatorName ? `від ${partnerGenitive(creatorName)}` : null,
      ]}
      price={item.price}
      closeLabel="Закрити деталі мрії"
      onClose={onClose}
      media={item.image_url && !imageFailed ? (
        <button
          type="button"
          className="wish-sheet__photo"
          aria-label={`Відкрити фото: ${item.title}`}
          onClick={() => closeAndRun(() => onPhotoClick(item.image_url ?? ''))}
        >
          <WishlistProductVisual
            src={item.image_url}
            alt=""
            loading="eager"
            wishId={item.id}
            processedSrc={item.processed_image_url}
            modeHint={item.image_mode}
            preference={item.image_preference}
            processingRevision={item.image_processing_revision}
            onError={() => setImageFailed(true)}
          />
        </button>
      ) : (
        <div className="wish-sheet__photo wish-sheet__photo--empty" aria-hidden="true"><HeartIcon size={34} /></div>
      )}
      footer={(primaryAction || hasMenu) && (
        <>
          {hasMenu && (
            <button
              type="button"
              className="wish-sheet__more"
              aria-label="Інші дії з мрією"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((value) => !value)}
            >
              <DotsIcon size={20} />
            </button>
          )}
          {primaryAction}
          {menuOpen && (
            <div className="wish-sheet__menu" role="menu" aria-label="Інші дії з мрією">
              {receivable && (
                <button type="button" role="menuitem" disabled={busy} onClick={() => closeAndRun(() => onReceived?.(item))}>
                  <HeartIcon size={18} /> Мені вже подарували
                </button>
              )}
              {canEditFromMenu && (
                <button type="button" role="menuitem" disabled={busy} onClick={() => closeAndRun(() => onEdit(item))}>
                  <PencilIcon size={18} /> Змінити
                </button>
              )}
              {item.can_move && (
                <button type="button" role="menuitem" disabled={busy} onClick={() => closeAndRun(() => onMove(item))}>
                  <SwapIcon size={18} /> Перенести
                </button>
              )}
              {item.can_delete && (
                <button type="button" role="menuitem" className="is-danger" disabled={busy} onClick={() => closeAndRun(() => onDelete(item.id))}>
                  <TrashIcon size={18} /> Видалити
                </button>
              )}
            </div>
          )}
        </>
      )}
    >
      {beingPrepared && <p className="wish-sheet__note">Цю мрію вже готуються здійснити.</p>}
      {item.description && <p className="wish-sheet__text">{item.description}</p>}
      {item.link && (
        <a className="wish-sheet__link" href={item.link} target="_blank" rel="noopener noreferrer">
          {wishlistProductHost(item.link)} <ExternalLinkIcon size={18} />
        </a>
      )}
    </WishSheet>
  );
}

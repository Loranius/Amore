import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ModalClose } from '@/components/ui/ModalClose';
import { useToast } from '@/providers/ToastProvider';
import { WishFormModal } from './WishFormModal';
import type { WishFormPayload } from './useWishlist';
import {
  fetchWishlistV3,
  updateWishlistItem,
  type WishlistItemV3,
} from './wishlistRpc';
import { useModal } from '@/components/ui/useModal';

interface ArchiveWishEditModalProps {
  wishId: number;
  ownerId: number | null;
  shared: boolean;
  onClose: () => void;
  onPhotoClick: (src: string) => void;
}

export function ArchiveWishEditModal({
  wishId,
  ownerId,
  shared,
  onClose,
  onPhotoClick,
}: ArchiveWishEditModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ['wishlist', 'archive-edit', shared ? 'shared' : ownerId, wishId],
    enabled: shared || ownerId !== null,
    queryFn: async (): Promise<WishlistItemV3> => {
      const rows = await fetchWishlistV3({
        ownerId: shared ? null : ownerId,
        shared,
        includeArchived: true,
      });
      const item = rows.find((row) => row.id === wishId && row.fulfilled);
      if (!item) throw new Error('archive_wish_not_found');
      return item;
    },
  });

  // Своя вуаль — лише поки бажання вантажиться чи не відкрилось; далі
  // екран і поведінку модалки бере `WishFormModal`.
  const { overlayProps, sheetRef } = useModal({
    onClose,
    active: query.isPending || query.isError || !query.data,
  });

  if (query.isPending) {
    return (
      <div className="modal-overlay" {...overlayProps}>
        <div ref={sheetRef} className="modal-sheet" role="dialog" aria-modal="true" aria-busy="true" aria-label="Відкриваємо виконане бажання">
          <p className="modal-title">Відкриваємо бажання…</p>
        </div>
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div
        className="modal-overlay"
        {...overlayProps}
      >
        <div ref={sheetRef} className="modal-sheet" role="alertdialog" aria-modal="true" aria-label="Не вдалося відкрити бажання">
          <ModalClose onClose={onClose} />
          <p className="modal-title">Не вдалося відкрити бажання</p>
          <p className="modal-sub">Перевірте з’єднання й спробуйте ще раз.</p>
          <button type="button" className="btn btn-secondary" onClick={() => void query.refetch()}>
            Спробувати ще
          </button>
        </div>
      </div>
    );
  }

  const item = query.data;
  /*
   * Чуже бажання теж відкривається як 'me': перемикач «для кого» при
   * редагуванні схований, а власник тепер береться із запису, а не з
   * цього значення (див. `WishFormModal`). Варіанта 'partner' у списку
   * більше немає — пара створює або свої бажання, або спільні.
   */
  const defaultScope = item.is_shared ? 'shared' : 'me';

  const submit = async (
    id: number | null,
    payload: WishFormPayload,
  ): Promise<void> => {
    if (id !== item.id) throw new Error('archive_wish_id_mismatch');

    try {
      await updateWishlistItem(item.id, item.version, payload);
      await queryClient.invalidateQueries({ queryKey: ['wishlist'] });
      toast.show('Виконане бажання оновлено.', 'success');
    } catch (error) {
      const message = (error as Error).message;
      if (message.includes('wish_version_conflict')) {
        await query.refetch();
        toast.show('Партнер щойно змінив це бажання. Ми завантажили актуальну версію.', 'warn');
      } else if (message.includes('wish_not_editable')) {
        toast.show('Це бажання більше не доступне для редагування.');
      } else {
        toast.show('Не вдалося зберегти виконане бажання. Спробуй ще.');
      }
      throw error;
    }
  };

  return (
    <WishFormModal
      key={`archive-edit-${item.id}-${item.version}`}
      item={item}
      defaultScope={defaultScope}
      defaultSecret={item.is_secret}
      onClose={onClose}
      onSubmit={submit}
      onPhotoClick={onPhotoClick}
    />
  );
}

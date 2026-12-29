import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invokeFn } from '@/lib/supabase';
import { burstConfetti } from '@/lib/confetti';
import { useCurrentUser } from '@/providers/AuthProvider';
import { useToast } from '@/providers/ToastProvider';
import { receiveWishlistGift, type WishlistItemV3 } from './wishlistRpc';
import { isAmbiguousWishlistTransportError } from './wishlistFailurePolicy';

/** «Мені вже подарували»: отримувач закриває своє бажання за партнера. */
export function useReceiveWish(partnerId: number | null) {
  const client = useQueryClient();
  const me = useCurrentUser();
  const toast = useToast();

  return useMutation({
    mutationFn: async (item: WishlistItemV3) => {
      await receiveWishlistGift(item.id);
      // Пункт меню є лише в парі з партнером, тож без нього сюди не дійти.
      if (partnerId === null) return;
      try {
        await invokeFn('db-notify', {
          type: 'wish_fulfilled',
          itemTitle: item.title,
          ownerId: me.id,
          buyerId: partnerId,
          confirmedByOwner: true,
        });
      } catch (error) {
        console.warn('[Wishlist] db-notify error:', error);
      }
    },
    onSuccess: () => {
      burstConfetti();
      toast.show('Бажання перенесено у «Виконані»', 'success');
    },
    onError: (error) => {
      toast.show(
        isAmbiguousWishlistTransportError(error)
          ? 'Не вдалося підтвердити. Спробуй ще раз — дубліката не буде.'
          : (error as Error).message.includes('wish_not_receivable')
            ? 'Це бажання вже виконане або змінилося. Оновлюємо список.'
            : 'Не вдалося відмітити подарунок. Спробуй ще.',
      );
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['wishlist'] });
    },
  });
}

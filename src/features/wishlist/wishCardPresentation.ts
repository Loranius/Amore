import type { WishlistStatus } from './wishlistRpc';

export type WishCardContext = 'me' | 'partner' | 'shared';

/** Стан бажання одним словом, або `null`, коли сказати нічого. */
export function wishCardStatusLabel(input: {
  context: WishCardContext;
  completionMode: 'gift' | 'shared';
  status: WishlistStatus;
  reserved: boolean;
  canManageReservation: boolean;
}): string | null {
  if (input.completionMode === 'shared' || input.context === 'shared') return 'Спільне';
  if (!input.reserved) return input.context === 'partner' ? 'Доступне' : null;
  if (!input.canManageReservation) return 'Здійснюється';
  return input.status === 'purchased' || input.status === 'preparing_surprise' ? 'Куплено' : 'Дарую я';
}

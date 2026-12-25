import type { WishlistItemV3 } from './wishlistRpc';

/** Два вигляди: сузір'я куль і сітка карток (ADR-0056). */
export type WishlistViewMode = 'bubbles' | 'grid';

/** Найновіше — першим. */
export function newestFirst(items: readonly WishlistItemV3[]): WishlistItemV3[] {
  return [...items].sort((a, b) => b.id - a.id);
}

import { describe, expect, it } from 'vitest';
import { newestFirst } from './wishlistBoardView';
import type { WishlistItemV3 } from './wishlistRpc';

describe('порядок бажань', () => {
  it('найновіше першим, а вхідний список лишається недоторканим', () => {
    const items = [{ id: 10 }, { id: 12 }, { id: 11 }] as WishlistItemV3[];
    expect(newestFirst(items).map((item) => item.id)).toEqual([12, 11, 10]);
    expect(items.map((item) => item.id)).toEqual([10, 12, 11]);
  });
});

import type { WishlistEvolutionArchiveItem } from '@/features/wishlist/wishlistEvolutionArchive';
import type {
  MemoryLinkSource,
  WishlistSource,
} from '@/engine/evolution/adapters';
import { byCodePoint } from '@/engine/ordering';
import type { AppUser } from '@/types';

const ALLOWED_MEMORY_SOURCES = new Set(['wish', 'place', 'goal', 'event']);

function archiveToWishlistSource(
  item: WishlistEvolutionArchiveItem,
): WishlistSource {
  return {
    id: item.id,
    fulfilled: true,
    fulfilledAt: item.fulfilled_at ?? item.completed_at,
    giftDate: item.completed_at,
    isShared: item.is_shared,
    priority: item.priority,
    ownerId: item.owner,
    fulfilledById: item.fulfilled_by,
  };
}

/**
 * Which partner holds the red channel of a year's colour, and which the blue
 * (ADR-0004).
 *
 * The engine takes two opaque ids and has no idea what they mean; deciding
 * belongs here. The owner's rule (ADR-0151) is about gender — a wish she grants
 * adds red, a wish he grants adds blue — so it reads the gender given at
 * registration. It used to read two names, which gave every other couple
 * colours by id order: swapped whenever she registered first (ADR-0300).
 *
 * Without one of each it falls back to id order, which is stable and
 * arbitrary. Returns null only when there is no couple.
 */
export function resolveCrystalColorPartners(
  users: readonly Pick<AppUser, 'id' | 'gender'>[],
): { first: number | null; second: number | null } | null {
  if (users.length === 0) return null;

  const byId = [...users].sort((left, right) => left.id - right.id);
  const his = byId.filter((user) => user.gender === 'male');
  const hers = byId.filter((user) => user.gender === 'female');
  if (his.length === 1 && hers.length === 1) return { first: his[0]!.id, second: hers[0]!.id };

  return { first: byId[0]?.id ?? null, second: byId[1]?.id ?? null };
}

export function evolutionWishlistFromPairArchive(
  rows: readonly WishlistEvolutionArchiveItem[],
): WishlistSource[] {
  const byId = new Map<number, WishlistSource>();
  for (const item of rows) byId.set(item.id, archiveToWishlistSource(item));
  return [...byId.values()].sort((left, right) => left.id - right.id);
}

export function buildEvolutionMemoryLinks(
  linkIds: Record<number, Partial<Record<string, number>>>,
): MemoryLinkSource[] {
  const links: MemoryLinkSource[] = [];
  for (const [memoryIdText, sources] of Object.entries(linkIds)) {
    const memoryId = Number(memoryIdText);
    if (!Number.isSafeInteger(memoryId)) continue;
    for (const [sourceType, sourceId] of Object.entries(sources)) {
      if (
        !ALLOWED_MEMORY_SOURCES.has(sourceType)
        || typeof sourceId !== 'number'
        || !Number.isSafeInteger(sourceId)
      ) continue;
      links.push({
        memoryId,
        sourceType: sourceType as MemoryLinkSource['sourceType'],
        sourceId,
      });
    }
  }
  return links.sort((left, right) =>
    left.memoryId - right.memoryId
      || byCodePoint(left.sourceType, right.sourceType)
      || left.sourceId - right.sourceId,
  );
}

/*
 * Тут стояв `buildEvolutionSourceSnapshot` — ДРУГИЙ переклад рядків бази
 * у знімок рушія (ADR-0189). Ним користувались кристал і дерево, поки риф
 * ходив у `portalSources.ts`, і два переклади того самого розійшлись на
 * 107 подій: цей не бачив домішки «сказаних» чисел онбордингу.
 *
 * Помітив розбіжність не тест, а підпис на головній — «У кристалі 328»
 * проти «У рифі 435» того самого дня. Переклад лишився один
 * (`portalSnapshotFromRows`), і гарантія «презентаційні поля не течуть у
 * Blueprint» переїхала разом із ним, а не зникла.
 */

export function stableEvolutionCoupleId(userIds: readonly number[]): string {
  const normalized = [...new Set(userIds)]
    .filter(Number.isSafeInteger)
    .sort((left, right) => left - right);
  if (normalized.length === 0) throw new Error('Evolution preview requires at least one user id.');
  return `amore-couple:${normalized.join('-')}`;
}

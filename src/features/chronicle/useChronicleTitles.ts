// ============================================================
// Назви записів для «Історії росту» (ADR-0238, ADR-0299).
// ------------------------------------------------------------
// Знімок росту несе лише id і дати. Назви — з тих самих запитів, якими
// користуються модулі, тож окремого джерела правди не з'являється, а кеш
// запитів уже теплий. Чого модуль не називає, історія показує датою й видом
// запису — без вигаданого тексту.
// ============================================================
import { useMemo } from 'react';
import type { ActivityKind } from '@/engine/species/crystalV2/model';
import { useEvents } from '@/features/_shared/events';
import { useMapPins } from '@/features/memories/useMapPins';
import { useMoments } from '@/features/memories/useMoments';
import { usePlans } from '@/features/plans/usePlans';
import { useWishlistArchive } from '@/features/wishlist/useWishlistArchive';

export type TitleKey = `${ActivityKind}:${string}`;

export function titleKey(kind: ActivityKind, id: number | string): TitleKey {
  return `${kind}:${id}`;
}

export function useChronicleTitles(partners: readonly (number | null | undefined)[]): Map<TitleKey, string> {
  const plans = usePlans();
  const events = useEvents();
  const moments = useMoments();
  const pins = useMapPins();
  const first = partners[0] ?? null;
  const second = partners[1] ?? null;
  const shared = useWishlistArchive('shared', null, true);
  const firstWishes = useWishlistArchive('personal', first, first !== null);
  const secondWishes = useWishlistArchive('personal', second, second !== null);

  return useMemo(() => {
    const out = new Map<TitleKey, string>();
    for (const row of plans.data ?? []) if (row.title) out.set(titleKey('plans', row.id), row.title);
    for (const row of events.data ?? []) {
      if (!row.title) continue;
      out.set(titleKey('events', row.id), row.title);
      out.set(titleKey('milestones', row.id), row.title);
    }
    // Росте кожне фото, а назву має спогад, у якому воно лежить.
    for (const moment of moments.data?.moments ?? []) {
      for (const photo of moment.photos) {
        const title = moment.title || photo.caption;
        if (title) out.set(titleKey('memories', photo.id), title);
      }
    }
    for (const row of pins.data ?? []) if (row.title) out.set(titleKey('places', row.id), row.title);
    for (const list of [shared.data, firstWishes.data, secondWishes.data]) {
      for (const row of list ?? []) if (row.title) out.set(titleKey('wishes', row.id), row.title);
    }
    return out;
  }, [plans.data, events.data, moments.data, pins.data, shared.data, firstWishes.data, secondWishes.data]);
}

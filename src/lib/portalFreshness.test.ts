import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { qk, realtimeInvalidation } from './queryKeys';
import { feedsPortalSources, followModuleWrites, markPortalSourcesStale } from './portalFreshness';

// ============================================================
// Кристал дізнається про нове (ADR-0281).
// ------------------------------------------------------------
// Сцена артефакта живе всю сесію й читає пару власним запитом. До
// 2026-12-25 цей запит не скидав ніхто: виконане бажання міняло кристал
// лише після перезапуску застосунку.
// ============================================================

const SOURCES = [...qk.portalSources(), 1, 7];

function client(): QueryClient {
  const queries = new QueryClient();
  queries.setQueryData(SOURCES, { marker: true });
  return queries;
}
const stale = (queries: QueryClient) => queries.getQueryState(SOURCES)!.isInvalidated;

describe('свіжість джерел артефакта', () => {
  it('запис у модулі, що годує кристал, позначає джерела застарілими', () => {
    for (const key of [qk.wishlist(3), qk.moments(), qk.plans(), qk.mapPins(), qk.media('movie'), qk.events()]) {
      const queries = client();
      queries.setQueryData(key, []);
      const stop = followModuleWrites(queries);
      expect(stale(queries)).toBe(false);
      void queries.invalidateQueries({ queryKey: [key[0]] });
      expect(stale(queries), key.join('/')).toBe(true);
      stop();
    }
  });

  it('покупки, рецепти й сповіщення кристала не будять', () => {
    for (const key of [qk.shopping(), qk.dishes(), qk.notificationsFeed()]) {
      const queries = client();
      queries.setQueryData(key, []);
      const stop = followModuleWrites(queries);
      void queries.invalidateQueries({ queryKey: key });
      expect(stale(queries), key.join('/')).toBe(false);
      stop();
    }
  });

  it('після відписки мовчить', () => {
    const queries = client();
    queries.setQueryData(qk.plans(), []);
    followModuleWrites(queries)();
    void queries.invalidateQueries({ queryKey: qk.plans() });
    expect(stale(queries)).toBe(false);
  });

  it('позначка не читає базу сама: читає Головна, коли її видно', () => {
    const queries = client();
    markPortalSourcesStale(queries);
    expect(stale(queries)).toBe(true);
    expect(queries.isFetching()).toBe(0);
  });

  it('зміна від партнера в кожній таблиці, з якої росте кристал, теж рахується', () => {
    for (const table of ['wishlist_items', 'memories', 'plans', 'events', 'media_items', 'map_pins', 'work_schedule'] as const) {
      expect(realtimeInvalidation[table].some(feedsPortalSources), table).toBe(true);
    }
    expect(realtimeInvalidation.shopping_items.some(feedsPortalSources)).toBe(false);
  });
});

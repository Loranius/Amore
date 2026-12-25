// ============================================================
// Свіжість джерел артефакта (ADR-0281).
// ------------------------------------------------------------
// Кристал читає пару власним запитом (`usePortalSources`), окремим від
// запитів модулів, а його сцена живе всю сесію (ADR-0020). Тому запис у
// модулі сам до нього не доходить: треба сказати, що джерела застаріли.
//
// Сигналів два. Свій запис: кожен модуль після нього скидає власний ключ —
// інакше застарів би він сам, — і ми слухаємо саме це. Запис партнера:
// realtime, навіть коли модуль у цій сесії ще не відкривали.
//
// Тут лише позначка. Читає базу Головна, коли її видно: тоді й зміну
// кольору видно, а не ховається за сторінкою модуля.
// ============================================================
import type { QueryClient } from '@tanstack/react-query';
import { qk } from './queryKeys';

/** Перші частини ключів, за якими стоять таблиці, з яких росте артефакт. */
const SOURCE_KEYS: ReadonlySet<unknown> = new Set([
  'wishlist', 'memories', 'moments', 'plans', 'events', 'media', 'mapPins', 'schedule', 'sharedDaysOff', 'settings',
]);

export function feedsPortalSources(key: readonly unknown[]): boolean {
  return SOURCE_KEYS.has(key[0]);
}

export function markPortalSourcesStale(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: qk.portalSources(), refetchType: 'none' });
}

/** Слухає записи модулів; повертає відписку. */
export function followModuleWrites(client: QueryClient): () => void {
  return client.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'invalidate') return;
    if (feedsPortalSources(event.query.queryKey)) markPortalSourcesStale(client);
  });
}

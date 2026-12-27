// ============================================================
// QUERY KEYS — типобезпечна фабрика ключів React Query
// ------------------------------------------------------------
// Заміна рядкових ключів DataCache ('shopping:items', 'wishlist:123',
// 'media:movie:want' …). Ієрархічні масиви дають часткову
// інвалідацію: invalidateQueries({ queryKey: qk.media() }) скидає
// усі media-під-ключі. Мапу «старий ключ → новий» див. STRUCTURE.md.
// ============================================================
import type { MediaType } from '@/types';

export const qk = {
  /** Знімок пари, з якого росте артефакт (`usePortalSources`). */
  portalSources: () => ['portal', 'evolution-sources'] as const,

  users: () => ['users'] as const,
  /** Пара того, хто увійшов (`portal_me`) — очищається разом із сесією (ADR-0236). */
  myCouple: () => ['myCouple'] as const,
  /** Чи відкрито парі розділи зі ШІ (ADR-0301). */
  aiAccess: () => ['aiAccess'] as const,
  /** Активний код-запрошення пари, поки в ній одна людина (ADR-0232). */
  coupleInvite: () => ['coupleInvite'] as const,

  events: () => ['events'] as const,
  plans: () => ['plans'] as const,
  planTasks: (planId?: number) =>
    (planId === undefined ? (['planTasks'] as const) : (['planTasks', planId] as const)),
  // Зв'язки читаються однією таблицею на всі плани: рядків одиниці, а
  // окремий запит на кожен план означав би N запитів на списку.
  planLinks: () => ['planLinks'] as const,

  shopping: () => ['shopping'] as const,

  wishlist: (ownerId?: number) =>
    (ownerId === undefined ? (['wishlist'] as const) : (['wishlist', ownerId] as const)),
  wishlistSecret: (ownerId: number) => ['wishlist', 'secret', ownerId] as const,
  wishlistFulfilled: (ownerId: number) => ['wishlist', 'fulfilled', ownerId] as const,
  wishlistShared: () => ['wishlist', 'shared'] as const,
  wishlistSharedFulfilled: () => ['wishlist', 'shared', 'fulfilled'] as const,
  wishlistStats: () => ['wishlist', 'stats'] as const,

  notifications: () => ['notifications'] as const,
  notificationsFeed: () => ['notifications', 'feed'] as const,
  notificationsUnread: () => ['notifications', 'unread'] as const,

  media: (type?: MediaType) =>
    (type === undefined ? (['media'] as const) : (['media', type] as const)),

  dishes: () => ['dishes'] as const,

  schedule: (month: string) => ['schedule', month] as const,
  photoCalendar: (month: string) => ['photoCalendar', month] as const,
  photoCalendarAll: () => ['photoCalendar', 'all'] as const,
  photos: () => ['photos'] as const,

  // «Спогади». Стрічка гортає всю хронологію одним запитом, місяць —
  // окремим: календарю не потрібні тисячі рядків, щоб намалювати сітку.
  //
  // `memories` — старий архів ФОТО (Плани й рушій Еволюції читають саме
  // цей ключ; його не можна віддати новому модулю, навіть якщо назва
  // здається природною для нього). `moments` — новий архів СПОГАДІВ.
  // Різні ключі навмисно: колись під тим самим ключем `['memories']`
  // React Query бере лише один `queryFn` на ключ, тож другий спостерігач
  // мовчки отримував чужу форму даних — рушій Еволюції падав на
  // `archive.data?.photos` там, де приходив `{ moments, photoCount }`.
  memories: () => ['memories'] as const,
  memoriesMonth: (month: string) => ['memories', 'month', month] as const,
  memoriesDay: (date: string) => ['memories', 'day', date] as const,
  moments: () => ['moments'] as const,

  sharedDaysOff: () => ['sharedDaysOff'] as const,

  mapPins: () => ['mapPins'] as const,
  userLocations: () => ['userLocations'] as const,

  swipeVotes: (userId: number) => ['swipeVotes', userId] as const,

  settings: () => ['settings'] as const,
  userSizes: (userId: number) => ['userSizes', userId] as const,
  favorites: () => ['favorites'] as const,

  whereto: () => ['whereto'] as const,
} as const;

/** Ключі, за якими інвалідувати кеш при realtime-зміні кожної таблиці. */
export const realtimeInvalidation: Record<
  import('@/types').RealtimeTable,
  ReadonlyArray<readonly unknown[]>
> = {
  events: [qk.events()],
  media_items: [qk.media()],
  // Відгук партнера — частина того самого рядка вотчліста (ADR-0229).
  media_reviews: [qk.media()],
  dishes: [qk.dishes()],
  wishlist_items: [['wishlist']],
  shopping_items: [qk.shopping()],
  photo_calendar: [['photoCalendar']],
  // Фото належать обом архівам (старому за фотографіями, новому за
  // спогадами), тож зміна `memories` мусить скинути обидва ключі.
  // І третій: фото спогадів живлять грань «Фотографії» кристала (ADR-0248).
  memories: [qk.memories(), qk.moments(), qk.photos()],
  memory_moments: [qk.moments()],
  memory_links: [qk.memories()],
  memory_days: [qk.memories()],
  plans: [qk.plans()],
  plan_tasks: [qk.planTasks()],
  plan_links: [qk.planLinks()],
  work_schedule: [['schedule'], qk.sharedDaysOff()],
  // Підпис місця в спогаді читається з мітки карти напряму — зміна
  // назви чи міста мітки мусить оновити й архів спогадів.
  map_pins: [qk.mapPins(), qk.moments()],
  user_locations: [qk.userLocations()],
  // «Улюблене» партнера — одразу, а не після повернення на вкладку (ADR-0264).
  user_favorites: [qk.favorites()],
} as const;

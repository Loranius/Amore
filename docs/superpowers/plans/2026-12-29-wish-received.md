# «Мені вже подарували» Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Отримувач сам переносить своє бажання у «Виконані» як подарунок партнера.

**Architecture:** Нова RPC `receive_wishlist_gift`; `complete_wishlist_gift` не змінюється. Клієнт показує пункт у «•••», Telegram — окремий текст у `db-notify`.

**Spec:** `docs/superpowers/specs/2026-12-29-wish-received-design.md`

## Global Constraints
- Текст пункту дослівно: «Мені вже подарували»; лише з підтвердженням.
- `fulfilled_by` = `completed_by` = партнер. Без фото, коментаря, скасування.
- Спільні й таємні бажання — ні. Без партнера пункту нема.

## Review Focus
- Втрачена відповідь і повтор — один запис (той самий ключ).
- Партнер щойно натиснув «Куплено» — відмітка однаково проходить, резерв закрито.
- Бажання вже виконане — `wish_not_receivable`, список оновлюється.
- Чужа пара й партнер (не власник) — відмова.
- Власник не бачить із інтерфейсу, чи був резерв.

### Task 1: RPC
**Files:** Create `supabase/migrations/20261229120000_wishlist_received_by_owner.sql`, `supabase/tests/wishlist_received_transaction.sql`
**Produces:** `public.receive_wishlist_gift(p_wish_id bigint, p_idempotency_key uuid) returns bigint` (id завершення). Помилки: `not_authenticated`, `couple_membership_required`, `wish_not_found`, `wish_not_receivable`, `partner_not_found`, `idempotency_key_conflict`.
- [ ] Тест (rollback-only): visible і purchased → archived з партнером; повтор із ключем → той самий id, один запис; партнер, спільне, таємне, виконане → помилки; партнер має одне сповіщення.
- [ ] Функція: `security definer`, `for update`; історія `gift_received`, `wish_archived`; сповіщення партнеру `wishlist_gift_completed`, href `/wishlist?tab=partner&archive=1`; `execute` лише `authenticated`.
- [ ] Прогнати на тимчасовому PostgreSQL із заглушками схеми; commit.

### Task 2: Інтерфейс і Telegram
**Files:** Modify `wishlistRpc.ts`, `WishDetailsSheet.tsx` (+ `.test.ts`), `WishlistPage.tsx`, `supabase/functions/db-notify/index.ts`, `docs/MODULE_STATUS.md`; Create `useReceiveWish.ts` (усе в `src/features/wishlist/`).
**Produces:** `receiveWishlistGift(wishId: number): Promise<void>`; `canReceive(item: WishlistItemV3, isOwn: boolean, hasPartner: boolean): boolean`; prop `onReceived?: (item) => void`; `db-notify` payload `{type:'wish_fulfilled', itemTitle, ownerId, buyerId, confirmedByOwner: true}`.
- [ ] Тести `canReceive`: своє в `visible`/`reserved` → true; чуже, спільне, таємне, `archived`, без партнера → false. Побачити падіння.
- [ ] Реалізація, `npx vitest run src/features/wishlist`, `bash scripts/quality-gate.sh`.
- [ ] Commit, push.

### Поза кодом (лише з дозволу власника)
Міграція в бойовій базі та деплой `db-notify`.

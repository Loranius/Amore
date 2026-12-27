-- ============================================================
-- Аудит порталу (ADR-0300).
-- ------------------------------------------------------------
-- 1. Стать місця — видима своїй парі. Екран бере з неї жіночу групу в
--    «Замірах» і кольори кристала; раніше він упізнавав їх за двома іменами
--    однієї пари. Рядки й далі обмежує RLS: лише власна пара.
-- 2. Клієнт у `users` не пише ніколи — і права на це не має.
-- 3. Тригерні функції спогадів — не RPC: викликає їх тільки тригер.
-- 4. Політики геолокації без `auth.role()`: роль уже названа в `to`.
-- ============================================================

grant select (gender) on public.users to authenticated;

revoke insert, update, delete, truncate, references, trigger
  on public.users from anon, authenticated;

revoke execute on function public.memories_from_gift_completion() from public, anon, authenticated;
revoke execute on function public.memories_from_map_pin() from public, anon, authenticated;
revoke execute on function public.memories_unlink_gift_completion() from public, anon, authenticated;
revoke execute on function public.memories_unlink_map_pin() from public, anon, authenticated;

alter function public.storage_object_couple(text) set search_path = '';

alter policy "write all locations" on public.user_locations
  using ((select public.is_portal_member()))
  with check ((select public.is_portal_member()));
alter policy "write location history" on public.location_history
  with check ((select public.is_portal_member()));
alter policy "delete own location history" on public.location_history
  using ((select public.is_portal_member()));

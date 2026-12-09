-- ============================================================
-- ADR-0264, поправка: зміни партнера в «Улюбленому» — одразу.
-- ------------------------------------------------------------
-- Таблиця йде в публікацію `supabase_realtime`; клієнт слухає її в
-- каналі 'amore-live' і скидає кеш `favorites` (`realtimeInvalidation`).
-- Рядки, як і для решти таблиць пари, доходять лише тим, кого пускає RLS.
-- ============================================================
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'user_favorites'
  ) then
    alter publication supabase_realtime add table public.user_favorites;
  end if;
end $$;

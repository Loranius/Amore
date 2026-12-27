-- ============================================================
-- Розділи зі ШІ — лише парам, яким їх відкрито (ADR-0301).
-- ------------------------------------------------------------
-- Кожен запит до ШІ коштує власникові грошей. Відкритий розділ — позначка в
-- рядку пари; ставить її лише сервер. Питають її всі однаково: портал — щоб
-- намалювати замок, edge-функції — щоб відмовити.
-- ============================================================

alter table public.couples
  add column if not exists ai_access boolean not null default false;

update public.couples set ai_access = true where id = 1;

create or replace function public.couple_ai_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select c.ai_access from public.couples c where c.id = public.current_couple_id()),
    false
  );
$$;

revoke all on function public.couple_ai_access() from public, anon;
grant execute on function public.couple_ai_access() to authenticated, service_role;

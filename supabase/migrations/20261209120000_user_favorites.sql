-- ============================================================
-- ADR-0264: «Улюблене» — улюблені речі кожного з пари.
-- ------------------------------------------------------------
-- Один рядок на (людину, категорію). Перелік категорій живе в коді
-- (`src/features/favorites/favoritesModel.ts`); тут — лише форма ключа,
-- щоб нова категорія не вимагала міграції.
--
-- Писати можуть ОБОЄ й за обох — так просив власник: «редагувати
-- улюблене можуть усі з двох членів пари». Тому, на відміну від
-- `memory_visits`, правила «лише свій рядок» тут немає. Замість нього —
-- інше обмеження: рядок можна завести лише для людини СВОЄЇ пари, і
-- `updated_by` — це завжди той, хто пише, а не те, що прислав клієнт.
-- ============================================================

create table public.user_favorites (
  user_id    integer not null references public.users(id) on delete cascade,
  kind       text    not null check (kind ~ '^[a-z_]{1,32}$'),
  value      text    not null check (char_length(value) between 1 and 200),
  couple_id  bigint  not null default public.current_couple_id() references public.couples(id),
  updated_by integer references public.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind)
);

create index user_favorites_couple_idx on public.user_favorites (couple_id);

alter table public.user_favorites enable row level security;

-- Той самий набір, що й на кожній таблиці пари: член порталу, лише своя пара.
create policy auth_only on public.user_favorites for all to authenticated
  using ((select public.is_portal_member()))
  with check ((select public.is_portal_member()));
create policy couple_scope on public.user_favorites as restrictive for all to authenticated
  using (couple_id = (select public.current_couple_id()))
  with check (couple_id = (select public.current_couple_id()));
-- Людина рядка — з цієї ж пари: інакше `couple_scope` пропустив би запис
-- «улюбленого» для чужого `user_id` під своїм `couple_id`.
create policy couple_person on public.user_favorites as restrictive for all to authenticated
  using (user_id in (select public.current_couple_user_ids()))
  with check (user_id in (select public.current_couple_user_ids()));

-- Хто вписав — ставить база, а не клієнт.
create or replace function public.user_favorites_stamp()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  new.updated_by := (select id from public.portal_me());
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.user_favorites_stamp() from public, anon, authenticated;

create trigger user_favorites_stamp
  before insert or update on public.user_favorites
  for each row execute function public.user_favorites_stamp();

grant select, insert, update, delete on public.user_favorites to authenticated;

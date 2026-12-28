-- ============================================================
-- Приватне сховище сторінки «Зона» (ADR-0303, поправка 15).
-- ------------------------------------------------------------
-- Фото, підписи й лист лежать лише тут: репозиторій публічний. Дверей двоє —
-- edge-функція `zone` і власник бази. Ані гість, ані людина з порталу цих
-- таблиць не читає: політик нема, прав теж.
--
-- Секрети посилань сюди не потрапляють, лише їхні SHA-256. Рядки
-- `zone_passes` додаються руками (`scripts/zone-passes.mjs`), не міграцією.
-- ============================================================

create table public.zone_passes (
  kind text primary key check (kind in ('morning', 'session', 'supper', 'owner')),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$')
);

create table public.zone_frames (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  photo_path text,
  caption text not null default '' check (char_length(caption) <= 300)
);

-- Один рядок на всю гру: який етап відкрито, лист і копія прогресу.
create table public.zone_state (
  id boolean primary key default true check (id),
  stage smallint not null default 0 check (stage between 0 and 3),
  letter jsonb,
  progress jsonb,
  progress_at timestamptz
);
insert into public.zone_state default values;

alter table public.zone_passes enable row level security;
alter table public.zone_frames enable row level security;
alter table public.zone_state enable row level security;

revoke all on public.zone_passes, public.zone_frames, public.zone_state from public, anon, authenticated;
grant select on public.zone_passes to service_role;
grant select, insert, update, delete on public.zone_frames to service_role;
grant select, update on public.zone_state to service_role;

-- Політик на `storage.objects` для цього кошика нема: файли віддають лише
-- тимчасові адреси, які підписує функція.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('zone', 'zone', false, 3145728, array['image/jpeg', 'image/webp']);

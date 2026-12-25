-- ============================================================
-- ADR-0275, крок 2: тригери й cron кличуть функції без service_role.
-- Застосовувати ПІСЛЯ деплою db-notify та event-reminders, які знають
-- про токен.
-- ============================================================

-- Тіло те саме, що слав `supabase_functions.http_request`.
create or replace function app_private.notify_db_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request bigint;
begin
  begin
    v_request := app_private.call_edge_function('db-notify', jsonb_build_object(
      'type', tg_op,
      'table', tg_table_name,
      'schema', tg_table_schema,
      'record', to_jsonb(new),
      'old_record', case when tg_op = 'UPDATE' then to_jsonb(old) end
    ));
    insert into supabase_functions.hooks (hook_table_id, hook_name, request_id)
    values (tg_relid, tg_name, v_request);
  exception when others then
    -- Сповіщення не варте втраченого запису: товар чи побачення зберігається,
    -- а причина лишається в журналі Postgres.
    raise warning 'notify_db_change(%): %', tg_table_name, sqlerrm;
  end;
  return new;
end
$$;

revoke all on function app_private.notify_db_change() from public, anon, authenticated;

drop trigger dates on public.dates;
create trigger dates after insert or update on public.dates
  for each row execute function app_private.notify_db_change();

drop trigger free_limit on public.free_limit;
create trigger free_limit after update on public.free_limit
  for each row execute function app_private.notify_db_change();

drop trigger personal_wishes on public.personal_wishes;
create trigger personal_wishes after insert on public.personal_wishes
  for each row execute function app_private.notify_db_change();

drop trigger notify_photo_calendar on public.photo_calendar;
create trigger notify_photo_calendar after insert on public.photo_calendar
  for each row execute function app_private.notify_db_change();

drop trigger saving_goals on public.savings_goals;
create trigger saving_goals after insert or update on public.savings_goals
  for each row execute function app_private.notify_db_change();

drop trigger shopping_items on public.shopping_items;
create trigger shopping_items after insert or update on public.shopping_items
  for each row execute function app_private.notify_db_change();

drop trigger notify_wishlist_items on public.wishlist_items;
create trigger notify_wishlist_items after insert or update on public.wishlist_items
  for each row execute function app_private.notify_db_change();

select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'amore-event-reminders'),
  command := $cron$select app_private.call_edge_function('event-reminders', '{}'::jsonb)$cron$
);

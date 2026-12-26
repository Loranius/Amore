-- ADR-0285: у графіку лишились тільки вихідні, нагадування просить лише їх.
-- Власник (`portal_rpc`) і права функції не змінюються: `create or replace` їх зберігає.
create or replace function public.send_schedule_fill_reminder(
  p_recipient_id integer,
  p_month text
)
returns text
language plpgsql
security definer
set search_path to 'public', 'app_private', 'pg_catalog'
as $function$
declare
  v_actor integer := app_private.current_app_user_id();
  v_couple bigint := app_private.current_couple_id();
  v_month_start date;
  v_month_end date;
  v_current_month date := date_trunc('month', timezone('Europe/Kyiv', now()))::date;
  v_today date := timezone('Europe/Kyiv', now())::date;
  v_actor_name text;
  v_recipient_name text;
  v_dedupe_key text;
  v_notification_id bigint;
begin
  if v_actor is null or v_couple is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if p_recipient_id is null or p_recipient_id = v_actor then
    raise exception 'invalid_recipient' using errcode = '22023';
  end if;

  if not app_private.user_in_couple(p_recipient_id, v_couple) then
    raise exception 'partner_not_found' using errcode = '42501';
  end if;

  if p_month is null or p_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'invalid_month' using errcode = '22023';
  end if;

  v_month_start := to_date(p_month || '-01', 'YYYY-MM-DD');
  v_month_end := (v_month_start + interval '1 month - 1 day')::date;

  if v_month_start < v_current_month then
    raise exception 'month_in_past' using errcode = '22023';
  end if;

  -- Робочі дні більше не позначають: графік заповнений, щойно в місяці є
  -- хоч один вихідний (ADR-0285).
  if exists (
    select 1
    from public.work_schedule ws
    where ws.user_id = p_recipient_id
      and ws.date between v_month_start and v_month_end
      and ws.mark = 'Х'
  ) then
    return 'already_complete';
  end if;

  select u.name::text
    into v_actor_name
  from public.users u
  where u.id = v_actor;

  select u.name::text
    into v_recipient_name
  from public.users u
  where u.id = p_recipient_id;

  if v_recipient_name is null then
    raise exception 'partner_not_found' using errcode = 'P0002';
  end if;

  v_dedupe_key := format(
    'schedule:fill-reminder:%s:%s:%s:%s',
    v_actor,
    p_recipient_id,
    p_month,
    to_char(v_today, 'YYYY-MM-DD')
  );

  insert into public.app_notifications (
    recipient_id,
    actor_id,
    kind,
    title,
    body,
    href,
    entity_id,
    dedupe_key
  ) values (
    p_recipient_id,
    v_actor,
    'schedule_fill_reminder',
    'Додай вихідні на місяць',
    coalesce(v_actor_name, 'Партнер') || ' просить додати вихідні дні.',
    '/calendar/schedule?month=' || p_month || '&edit=1',
    null,
    v_dedupe_key
  )
  on conflict (recipient_id, dedupe_key) do nothing
  returning id into v_notification_id;

  if v_notification_id is null then
    return 'already_sent';
  end if;

  return 'sent';
end;
$function$;

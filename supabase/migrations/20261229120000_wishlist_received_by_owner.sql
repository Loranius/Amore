-- «Мені вже подарували»: отримувач сам закриває своє бажання, коли партнер
-- подарував, але не відмітив цього в порталі. Дарувальником записується
-- партнер. Окрема функція навмисно: у complete_wishlist_gift інші права
-- (лише власник резерву), і дві дії в одній легко зламати.

begin;

create or replace function public.receive_wishlist_gift(
  p_wish_id bigint,
  p_idempotency_key uuid
)
returns bigint
language plpgsql
security definer
set search_path = public, app_private
as $$
declare
  v_actor integer := app_private.current_app_user_id();
  v_couple_id bigint := app_private.current_couple_id();
  v_partner integer;
  v_completion_id bigint;
  v_existing_wish_id bigint;
  v_wish public.wishlist_items%rowtype;
begin
  if v_actor is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if v_couple_id is null then raise exception 'couple_membership_required' using errcode = '42501'; end if;
  if p_idempotency_key is null then raise exception 'request_id_required' using errcode = '22023'; end if;

  -- Блокування бажання першим: повтор, що прийшов одночасно з першим викликом,
  -- дочекається його й побачить уже записане завершення.
  select * into v_wish
  from public.wishlist_items wi
  where wi.id = p_wish_id
    and wi.couple_id = v_couple_id
    and wi.owner = v_actor
    and wi.deleted_at is null
  for update;

  if not found then raise exception 'wish_not_found' using errcode = 'P0002'; end if;

  select id, wish_id into v_completion_id, v_existing_wish_id
  from public.wishlist_gift_completions
  where idempotency_key = p_idempotency_key;

  if found then
    if v_existing_wish_id <> p_wish_id then
      raise exception 'idempotency_key_conflict' using errcode = '23505';
    end if;
    return v_completion_id;
  end if;

  if v_wish.is_shared or v_wish.is_secret or v_wish.status in ('gifted', 'archived') then
    raise exception 'wish_not_receivable';
  end if;

  select cm.user_id into v_partner
  from public.couple_members cm
  where cm.couple_id = v_couple_id and cm.user_id <> v_actor
  order by cm.joined_at, cm.user_id
  limit 1;

  if v_partner is null then raise exception 'partner_not_found' using errcode = 'P0002'; end if;

  insert into public.wishlist_gift_completions (wish_id, completed_by, idempotency_key)
  values (p_wish_id, v_partner, p_idempotency_key)
  returning id into v_completion_id;

  update public.wishlist_reservations
  set active = false, cancelled_at = now(), updated_at = now()
  where wish_id = p_wish_id and active;

  update public.wishlist_items wi
  set status = 'archived', fulfilled = true, fulfilled_by = v_partner,
      fulfilled_at = now(), archived_at = now(), reserved = false,
      reserved_by = null, version = wi.version + 1, updated_at = now()
  where wi.id = p_wish_id;

  insert into public.wishlist_history (
    wish_id, actor_id, event_type, from_status, to_status, metadata, is_private
  ) values
    (p_wish_id, v_actor, 'gift_received', v_wish.status, 'gifted',
      jsonb_build_object('completion_id', v_completion_id, 'gifted_by', v_partner), false),
    (p_wish_id, v_actor, 'wish_archived', 'gifted', 'archived',
      jsonb_build_object('completion_id', v_completion_id), false);

  perform app_private.enqueue_app_notification(
    v_partner,
    v_actor,
    'wishlist_gift_completed',
    'Подарунок отримано 🎁',
    v_wish.title,
    '/wishlist?tab=partner&archive=1',
    p_wish_id,
    format('wishlist:gift_received:%s', v_completion_id)
  );

  return v_completion_id;
end;
$$;

revoke all on function public.receive_wishlist_gift(bigint, uuid) from public, anon;
grant execute on function public.receive_wishlist_gift(bigint, uuid) to authenticated;

comment on function public.receive_wishlist_gift(bigint, uuid)
is 'The wish owner confirms a gift received from the partner; works from any unfulfilled personal state.';

commit;

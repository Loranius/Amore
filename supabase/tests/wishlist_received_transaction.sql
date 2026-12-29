-- Rollback-only: «Мені вже подарували». Жодних рядків після rollback.
begin;

create temporary table u on commit drop as
select cm.couple_id, cm.user_id as id, p.email,
       row_number() over (order by cm.user_id)::integer as slot
from public.couple_members cm
join public.users p on p.id = cm.user_id
where cm.couple_id = (
  select couple_id from public.couple_members group by couple_id having count(*) = 2 limit 1
);

create or replace function pg_temp.ok(p_name text, p_condition boolean)
returns void language plpgsql as $$
begin
  if not coalesce(p_condition, false) then raise exception 'wish_received_failed:%', p_name; end if;
end; $$;

create or replace function pg_temp.fails(p_name text, p_fragment text, p_sql text)
returns void language plpgsql as $$
declare v_error text;
begin
  begin execute p_sql; exception when others then v_error := sqlerrm; end;
  if v_error is null or position(p_fragment in v_error) = 0 then
    raise exception 'wish_received_wrong_error:% actual:%', p_name, coalesce(v_error, '<none>');
  end if;
end; $$;

create or replace function pg_temp.actor(p_slot integer)
returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object(
    'email', (select email from pg_temp.u where slot = p_slot), 'role', 'authenticated')::text, true);
end; $$;

select pg_temp.ok('two_members', (select count(*) = 2 from pg_temp.u));
select pg_temp.actor(1);

create temporary table w on commit drop as
select name, public.create_wishlist_item_v3(
         'Received ' || name, (select id from pg_temp.u where slot = 1),
         name = 'shared', 'rollback-only', null, null, null, 'medium') as id,
       gen_random_uuid() as key
from unnest(array['visible', 'purchased', 'shared', 'secret']) as name;
update public.wishlist_items set is_secret = true
where id = (select id from pg_temp.w where name = 'secret');

select pg_temp.actor(2);
select public.reserve_wishlist_item(id) from pg_temp.w where name = 'purchased';
select public.mark_wishlist_purchased(id) from pg_temp.w where name = 'purchased';
select pg_temp.fails('partner_cannot_receive', 'wish_not_found',
  format('select public.receive_wishlist_gift(%s, %L)', id, gen_random_uuid()))
from pg_temp.w where name = 'visible';

select pg_temp.actor(1);
select public.receive_wishlist_gift(id, key) from pg_temp.w where name in ('visible', 'purchased');
select public.receive_wishlist_gift(id, key) from pg_temp.w where name = 'visible';

select pg_temp.ok('archived_as_partner_gift', (
  select count(*) = 2 from public.wishlist_items wi join pg_temp.w on w.id = wi.id
  where wi.status = 'archived' and wi.fulfilled and wi.fulfilled_by = (select id from pg_temp.u where slot = 2)));
select pg_temp.ok('one_completion_each', (
  select count(*) = 2 from public.wishlist_gift_completions c join pg_temp.w on w.id = c.wish_id));
select pg_temp.ok('reservation_closed', not exists (
  select 1 from public.wishlist_reservations r join pg_temp.w on w.id = r.wish_id where r.active));
select pg_temp.ok('partner_notified', (
  select count(*) = 2 from public.app_notifications n join pg_temp.w on w.id = n.entity_id
  where n.recipient_id = (select id from pg_temp.u where slot = 2) and n.title = 'Подарунок отримано 🎁'));

select pg_temp.fails('already_done', 'wish_not_receivable',
  format('select public.receive_wishlist_gift(%s, %L)', id, gen_random_uuid()))
from pg_temp.w where name = 'visible';
select pg_temp.fails('shared', 'wish_not_receivable',
  format('select public.receive_wishlist_gift(%s, %L)', id, key))
from pg_temp.w where name = 'shared';
select pg_temp.fails('secret', 'wish_not_receivable',
  format('select public.receive_wishlist_gift(%s, %L)', id, key))
from pg_temp.w where name = 'secret';

select 'wishlist_received: ok' as result;
rollback;

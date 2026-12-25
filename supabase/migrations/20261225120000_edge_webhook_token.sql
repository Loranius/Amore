-- ============================================================
-- ADR-0275, крок 1: токен, яким база доводить функціям, що кличе вона.
-- ------------------------------------------------------------
-- Токен народжується в самій базі й одразу лягає у Vault: його нема ні
-- в цьому файлі, ні в тригерах, ні в чаті. Нічого ще не перемикає.
-- ============================================================

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'edge_webhook_token') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'edge_webhook_token',
      'Токен викликів база → Edge Functions (ADR-0275)'
    );
  end if;
end
$$;

-- Функція питає «чи той це токен», а сам токен назовні не виходить.
create or replace function public.webhook_token_matches(p_token text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from vault.decrypted_secrets
    where name = 'edge_webhook_token'
      and sha256(convert_to(decrypted_secret, 'UTF8')) = sha256(convert_to(p_token, 'UTF8'))
  );
$$;

revoke all on function public.webhook_token_matches(text) from public, anon, authenticated;
grant execute on function public.webhook_token_matches(text) to service_role;

-- Один шлях із бази до функцій — для тригерів і для cron.
create or replace function app_private.call_edge_function(p_name text, p_body jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text;
begin
  select decrypted_secret into v_token
  from vault.decrypted_secrets
  where name = 'edge_webhook_token';

  if v_token is null then
    raise exception 'edge_webhook_token: нема у Vault';
  end if;

  return net.http_post(
    url := 'https://yicalgoqegluzuagxssk.supabase.co/functions/v1/' || p_name,
    body := p_body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-token', v_token),
    timeout_milliseconds := 5000
  );
end
$$;

revoke all on function app_private.call_edge_function(text, jsonb) from public, anon, authenticated;

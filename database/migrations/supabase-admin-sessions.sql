begin;

create table if not exists public.admin_sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  admin_id text references public.admin_users(id) on delete cascade,
  session_data jsonb not null check (jsonb_typeof(session_data) = 'object'),
  created_at timestamptz not null default now(),
  last_active_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists admin_sessions_expiry on public.admin_sessions(expires_at);
alter table public.admin_sessions enable row level security;
revoke all on public.admin_sessions from public, anon, authenticated;
grant select, insert, update, delete on public.admin_sessions to service_role;

create or replace function public.admin_session(payload jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  key_hash text := payload->>'hash';
  action text := payload->>'action';
  contents jsonb := payload->'data';
  owner_id text := contents->>'admin_id';
  deadline timestamptz := now() + case when owner_id is null then interval '15 minutes' else interval '1 hour' end;
begin
  if action = 'read' then
    return coalesce((select session_data from public.admin_sessions
      where token_hash = key_hash and expires_at > now()), 'false'::jsonb);
  elsif action = 'delete' then
    delete from public.admin_sessions where token_hash = key_hash;
  elsif action = 'create' then
    delete from public.admin_sessions where token_hash in (
      select token_hash from public.admin_sessions where expires_at <= now()
      order by expires_at limit 100 for update skip locked
    );
    insert into public.admin_sessions(token_hash,admin_id,session_data,expires_at)
      values(key_hash,owner_id,contents,deadline);
  elsif action = 'update' then
    -- A concurrent request must never recreate a revoked or expired session.
    update public.admin_sessions set session_data = contents, last_active_at = now(), expires_at = deadline
      where token_hash = key_hash and expires_at > now() and admin_id is not distinct from owner_id;
    return to_jsonb(found);
  else
    raise exception 'Invalid session action';
  end if;
  return 'true'::jsonb;
end;
$$;
revoke all on function public.admin_session(jsonb) from public, anon, authenticated;
grant execute on function public.admin_session(jsonb) to service_role;

notify pgrst, 'reload schema';
commit;

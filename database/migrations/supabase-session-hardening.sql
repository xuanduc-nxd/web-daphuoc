begin;

create table if not exists public.admin_session_limits (
  id text primary key check (id = 'global' or id ~ '^[0-9a-f]{64}$'),
  attempts integer not null default 0 check (attempts >= 0),
  window_start timestamptz not null default now()
);
create index if not exists admin_session_limits_window on public.admin_session_limits(window_start);
alter table public.admin_session_limits enable row level security;
revoke all on public.admin_session_limits from public, anon, authenticated;
grant select, insert, update, delete on public.admin_session_limits to service_role;
create index if not exists admin_sessions_owner on public.admin_sessions(admin_id);

create or replace function public.admin_session(payload jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  key_hash text := payload->>'hash';
  action text := payload->>'action';
  contents jsonb := payload->'data';
  owner_id text := contents->>'admin_id';
  client_key text := payload->>'client';
  deadline timestamptz := now() + case when owner_id is null then interval '15 minutes' else interval '1 hour' end;
  current_session record;
  total integer;
begin
  if action = 'read' then
    select s.session_data, s.admin_id, s.last_active_at, a.role, coalesce(nullif(a.display_name,''),a.username) as display_name
      into current_session
      from public.admin_sessions s left join public.admin_users a on a.id = s.admin_id
      where s.token_hash = key_hash and s.expires_at > now()
        and s.created_at + interval '24 hours' > now()
        and s.admin_id is not distinct from (s.session_data->>'admin_id')
        and (s.admin_id is null or (
          not a.disabled and a.role in ('admin','editor')
          and a.version::text = s.session_data->>'admin_version'
        ));
    if not found then return 'false'::jsonb; end if;
    if current_session.admin_id is not null then
      if current_session.last_active_at <= now() - interval '5 minutes' then
        update public.admin_sessions set last_active_at = now(),
          expires_at = least(now() + interval '1 hour', created_at + interval '24 hours')
          where token_hash = key_hash and last_active_at <= now() - interval '5 minutes'
            and expires_at > now();
      end if;
      current_session.session_data := current_session.session_data ||
        jsonb_build_object('admin_role',current_session.role,'admin_username',current_session.display_name);
    end if;
    return jsonb_build_object('verified_data',current_session.session_data);
  elsif action = 'delete' then
    delete from public.admin_sessions where token_hash = key_hash;
  elsif action = 'create' then
    if owner_id is null then
      if client_key is null or client_key !~ '^[0-9a-f]{64}$' then
        raise exception 'Missing session client key';
      end if;
      -- Always lock the global counter first. Both quotas and the insert share one transaction.
      insert into public.admin_session_limits(id) values ('global') on conflict do nothing;
      select attempts into total from public.admin_session_limits where id='global' for update;
      update public.admin_session_limits set attempts=0,window_start=now()
        where id='global' and window_start <= now()-interval '15 minutes';
      if not found and total >= 1000 then return '"limited"'::jsonb; end if;
      insert into public.admin_session_limits as l(id,attempts) values(client_key,1)
        on conflict(id) do update set
          attempts=case when l.window_start <= now()-interval '15 minutes' then 1 else l.attempts+1 end,
          window_start=case when l.window_start <= now()-interval '15 minutes' then now() else l.window_start end
        where l.attempts < 30 or l.window_start <= now()-interval '15 minutes';
      if not found then return '"limited"'::jsonb; end if;
      update public.admin_session_limits set attempts=attempts+1 where id='global';
      delete from public.admin_session_limits where id in (
        select id from public.admin_session_limits where id <> 'global'
          and window_start <= now()-interval '15 minutes' order by window_start limit 100
      );
    end if;
    delete from public.admin_sessions where token_hash in (
      select token_hash from public.admin_sessions where expires_at <= now()
      order by expires_at limit 100 for update skip locked
    );
    insert into public.admin_sessions(token_hash,admin_id,session_data,expires_at)
      values(key_hash,owner_id,contents,deadline);
  elsif action = 'update' then
    update public.admin_sessions set session_data=contents, last_active_at=now(),
      expires_at=least(deadline, created_at + interval '24 hours')
      where token_hash=key_hash and expires_at > now() and created_at + interval '24 hours' > now()
        and admin_id is not distinct from owner_id;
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

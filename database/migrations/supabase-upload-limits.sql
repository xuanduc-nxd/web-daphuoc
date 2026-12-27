begin;

-- Requires the counters from supabase-session-hardening.sql.
create or replace function public.consume_upload_grant(account_key text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if account_key is null or account_key !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid quota key';
  end if;
  insert into public.admin_session_limits as l(id, attempts) values(account_key, 1)
  on conflict(id) do update set
    attempts = case when l.window_start <= now()-interval '15 minutes' then 1 else l.attempts+1 end,
    window_start = case when l.window_start <= now()-interval '15 minutes' then now() else l.window_start end
  where l.attempts < 60 or l.window_start <= now()-interval '15 minutes';
  return found;
end;
$$;
revoke all on function public.consume_upload_grant(text) from public, anon, authenticated;
grant execute on function public.consume_upload_grant(text) to service_role;

notify pgrst, 'reload schema';
commit;

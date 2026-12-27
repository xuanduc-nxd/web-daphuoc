-- Run in the SQL Editor of a dedicated Supabase project.
-- Existing legacy site_data and its contents are retained.
begin;

create table if not exists public.posts (
    id text primary key,
    legacy_id text,
    kind text not null check (kind in ('activity', 'notification', 'blog')),
    title text not null check (length(trim(title)) between 1 and 500),
    excerpt text not null default '',
    content text not null default '',
    content_format text not null default 'plain' check (content_format in ('plain', 'html')),
    image text not null default '',
    gallery jsonb not null default '[]'::jsonb,
    video_uid text not null default '',
    author text not null default '',
    role text not null default '',
    date date,
    status text not null default 'draft' check (status in ('draft', 'published')),
    pinned boolean not null default false,
    expires_on date,
    version integer not null default 1 check (version > 0),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (kind, legacy_id)
);
alter table public.posts add column if not exists gallery jsonb not null default '[]'::jsonb;
alter table public.posts add column if not exists video_uid text not null default '';
alter table public.posts add column if not exists pinned boolean not null default false;
alter table public.posts add column if not exists expires_on date;
create index if not exists posts_public_listing on public.posts (kind, status, date desc, id);

create table if not exists public.members (
    id text primary key,
    type text not null check (type in ('board', 'student')),
    name text not null check (length(trim(name)) between 1 and 200),
    position text not null default '',
    role_title text not null default '',
    board_term text not null default '',
    term_order integer not null default 0,
    school text not null default '',
    major text not null default '',
    detail text not null default '',
    direction text not null default '',
    support_needs text not null default '',
    expertise text not null default '',
    image text not null default '',
    sort_order integer not null default 0,
    version integer not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
alter table public.members add column if not exists direction text not null default '';
alter table public.members add column if not exists support_needs text not null default '';
alter table public.members add column if not exists expertise text not null default '';
alter table public.members add column if not exists board_term text not null default '';
alter table public.members add column if not exists term_order integer not null default 0;
alter table public.members add column if not exists role_title text not null default '';
create index if not exists members_listing on public.members (type, sort_order, id);

create table if not exists public.sponsors (
    id text primary key,
    title text not null check (length(trim(title)) between 1 and 500),
    excerpt text not null default '',
    content text not null default '',
    image text not null default '',
    date date,
    sort_order integer not null default 0,
    version integer not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.about_sections (
    id text primary key,
    section_key text not null check (section_key in ('principle', 'scope', 'target', 'method')),
    category text not null default '',
    content text not null default '',
    sort_order integer not null default 0,
    version integer not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.settings (
    id text primary key check (id = 'main'),
    site_name text not null default 'CLB Golf Đa Phước',
    header_label text not null default 'Quỹ học bổng',
    header_title text not null default 'CLB GOLF ĐA PHƯỚC VÀ NHỮNG NGƯỜI BẠN',
    banner_image text not null default 'assets/images/hero-clb.jpg',
    about_banner_image text not null default 'assets/images/hero-clb.jpg',
    banner_slides jsonb not null default '[]'::jsonb check (jsonb_typeof(banner_slides) = 'array' and jsonb_array_length(banner_slides) <= 4),
    about_banner_slides jsonb not null default '[]'::jsonb check (jsonb_typeof(about_banner_slides) = 'array' and jsonb_array_length(about_banner_slides) <= 4),
    notice text not null default 'Đồng hành cùng thế hệ trẻ Đà Nẵng',
    contact text not null default '',
    phone text not null default '',
    email text not null default '',
    location text not null default 'Đà Nẵng, Việt Nam',
    facebook text not null default '',
    instagram text not null default '',
    tiktok text not null default '',
    threads text not null default '',
    hero_image text not null default '',
    about_hero_image text not null default 'Image/act-1.jpg',
    gallery jsonb not null default '[]'::jsonb check (jsonb_typeof(gallery) = 'array' and jsonb_array_length(gallery) <= 20),
    current_board_label text not null default '',
    version integer not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
alter table public.settings add column if not exists current_board_label text not null default '';
alter table public.settings add column if not exists header_label text not null default 'Quỹ học bổng';
alter table public.settings add column if not exists header_title text not null default 'CLB GOLF ĐA PHƯỚC VÀ NHỮNG NGƯỜI BẠN';
alter table public.settings add column if not exists banner_image text not null default 'assets/images/hero-clb.jpg';
do $$
begin
    if not exists (
        select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'settings' and column_name = 'about_banner_image'
    ) then
        alter table public.settings add column about_banner_image text not null default '';
        update public.settings set about_banner_image = banner_image;
        alter table public.settings alter column about_banner_image set default 'assets/images/hero-clb.jpg';
    end if;
end;
$$;
alter table public.settings add column if not exists about_hero_image text not null default 'Image/act-1.jpg';
alter table public.settings add column if not exists banner_slides jsonb not null default '[]'::jsonb;
alter table public.settings add column if not exists about_banner_slides jsonb not null default '[]'::jsonb;
alter table public.settings add column if not exists gallery jsonb not null default '[]'::jsonb;
do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conrelid = 'public.settings'::regclass
          and conname = 'settings_gallery_valid'
    ) then
        alter table public.settings
            add constraint settings_gallery_valid
            check (jsonb_typeof(gallery) = 'array' and jsonb_array_length(gallery) <= 20);
    end if;
end;
$$;

-- PHP handles password verification and server sessions.
-- This table is private; it does not duplicate Supabase Auth users.
create table if not exists public.admin_users (
    id text primary key,
    username text not null unique check (username = lower(username) and username ~ '^[a-z0-9_.-]{3,64}$'),
    display_name text not null default '',
    password_hash text not null,
    role text not null default 'admin' check (role in ('admin', 'editor')),
    disabled boolean not null default false,
    version integer not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create or replace function public.touch_content_version()
returns trigger language plpgsql set search_path = pg_catalog, public as $$
begin
    new.created_at := old.created_at;
    new.updated_at := now();
    new.version := old.version + 1;
    return new;
end;
$$;
revoke all on function public.touch_content_version() from public, anon, authenticated;

do $$
declare t text;
begin
    foreach t in array array['posts','members','sponsors','about_sections','settings','admin_users'] loop
        execute format('alter table public.%I enable row level security', t);
        execute format('revoke all on public.%I from public, anon, authenticated', t);
        execute format('grant select, insert, update, delete on public.%I to service_role', t);
        if not exists (
            select 1 from pg_trigger
            where tgrelid = format('public.%I', t)::regclass and tgname = 'content_version'
        ) then
            execute format('create trigger content_version before update on public.%I for each row execute function public.touch_content_version()', t);
        end if;
    end loop;
end;
$$;

-- Shared login throttling survives PHP/container restarts.
create table if not exists public.admin_login_attempts (
    id text primary key,
    attempts integer not null default 0,
    window_start timestamptz not null default now()
);
alter table public.admin_login_attempts enable row level security;
revoke all on public.admin_login_attempts from public, anon, authenticated;
grant select, insert, update, delete on public.admin_login_attempts to service_role;

create or replace function public.consume_admin_login_attempt(attempt_key text)
returns boolean language plpgsql security definer set search_path = pg_catalog, public as $$
declare used integer;
begin
    if attempt_key !~ '^[a-f0-9]{64}$' then raise exception 'Invalid attempt key'; end if;
    delete from public.admin_login_attempts where window_start < now() - interval '1 day';
    insert into public.admin_login_attempts (id, attempts, window_start)
    values (attempt_key, 1, now())
    on conflict (id) do update set
        attempts = case when admin_login_attempts.window_start < now() - interval '15 minutes'
            then 1 else admin_login_attempts.attempts + 1 end,
        window_start = case when admin_login_attempts.window_start < now() - interval '15 minutes'
            then now() else admin_login_attempts.window_start end
    returning attempts into used;
    return used <= 10;
end;
$$;
revoke all on function public.consume_admin_login_attempt(text) from public, anon, authenticated;
grant execute on function public.consume_admin_login_attempt(text) to service_role;

-- Anonymous Blog submissions are sent by the server as drafts. Limit each
-- hashed client/address pair to three submissions in an hour, with a wider
-- network ceiling for visitors who share a proxy or public connection.
create table if not exists public.public_blog_submission_attempts (
    id text primary key,
    attempts integer not null default 0,
    window_start timestamptz not null default now()
);
alter table public.public_blog_submission_attempts enable row level security;
revoke all on public.public_blog_submission_attempts from public, anon, authenticated;
grant select, insert, update, delete on public.public_blog_submission_attempts to service_role;

drop function if exists public.consume_public_blog_submission(text);
create or replace function public.consume_public_blog_submission(attempt_key text, network_key text)
returns boolean language plpgsql security definer set search_path = pg_catalog, public as $$
declare used integer;
begin
    if attempt_key !~ '^[a-f0-9]{64}$' or network_key !~ '^[a-f0-9]{64}$' then
        raise exception 'Invalid attempt key';
    end if;
    delete from public.public_blog_submission_attempts where window_start < now() - interval '1 day';
    insert into public.public_blog_submission_attempts (id, attempts, window_start)
    values (attempt_key, 1, now())
    on conflict (id) do update set
        attempts = case when public_blog_submission_attempts.window_start < now() - interval '1 hour'
            then 1 else public_blog_submission_attempts.attempts + 1 end,
        window_start = case when public_blog_submission_attempts.window_start < now() - interval '1 hour'
            then now() else public_blog_submission_attempts.window_start end
    returning attempts into used;
    if used > 3 then return false; end if;
    insert into public.public_blog_submission_attempts (id, attempts, window_start)
    values (network_key, 1, now())
    on conflict (id) do update set
        attempts = case when public_blog_submission_attempts.window_start < now() - interval '1 hour'
            then 1 else public_blog_submission_attempts.attempts + 1 end,
        window_start = case when public_blog_submission_attempts.window_start < now() - interval '1 hour'
            then now() else public_blog_submission_attempts.window_start end
    returning attempts into used;
    return used <= 30;
end;
$$;
revoke all on function public.consume_public_blog_submission(text, text) from public, anon, authenticated;
grant execute on function public.consume_public_blog_submission(text, text) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-media', 'site-media', true, 20971520, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit;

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

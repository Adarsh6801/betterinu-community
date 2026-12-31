-- Phone numbers, Betterinu students, batches, discussions, and scheduling several dates at once.

---------------------------------------------------------------- phone and student flag
alter table public.profiles
  add column phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  add column is_student boolean not null default false;
-- Users may change their phone. Only admins can set is_student, through a function below.
grant update (phone) on public.profiles to authenticated;

create or replace function private.on_auth_user_created() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_phone text := new.raw_user_meta_data ->> 'phone';
begin
  insert into public.profiles (id, email, full_name, phone)
  values (new.id, coalesce(new.email, ''),
          left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), 100),
          case when v_phone ~ '^\+[1-9][0-9]{7,14}$' then v_phone end);
  return new;
end $$;

create function private.require_phone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = new.user_id and phone is not null) then
    raise exception 'profile_incomplete';
  end if;
  return new;
end $$;
create trigger require_phone before insert on public.registrations
  for each row execute function private.require_phone();

---------------------------------------------------------------- batches
create table public.batches (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  created_at timestamptz not null default now()
);
create table public.batch_members (
  batch_id uuid not null references public.batches (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (batch_id, user_id)
);
create index on public.batch_members (user_id);

create function public.admin_set_students(p_users uuid[], p_student boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_total integer := 0;
begin
  perform private.require_admin();
  for v_id in update public.profiles set is_student = p_student
              where id = any (p_users) and is_student <> p_student returning id loop
    perform private.log(case when p_student then 'marked_betterinu_student' else 'removed_betterinu_student' end, 'user', v_id);
    v_total := v_total + 1;
  end loop;
  return v_total;
end $$;

create function public.admin_change_batch(p_batch uuid, p_users uuid[], p_add boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_total integer; v_name text;
begin
  perform private.require_admin();
  select name into v_name from public.batches where id = p_batch;
  if not found then raise exception 'batch_not_found'; end if;
  if p_add then
    insert into public.batch_members (batch_id, user_id)
    select p_batch, id from public.profiles where id = any (p_users) on conflict do nothing;
  else
    delete from public.batch_members where batch_id = p_batch and user_id = any (p_users);
  end if;
  get diagnostics v_total = row_count;
  if v_total > 0 then
    perform private.log(case when p_add then 'added_to_batch' else 'removed_from_batch' end, 'batch', p_batch,
      jsonb_build_object('batch', v_name, 'people', v_total));
  end if;
  return v_total;
end $$;

---------------------------------------------------------------- discussions
create table public.discussions (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  session_id uuid references public.sessions (id) on delete set null,
  title text not null check (char_length(title) between 5 and 150),
  body text not null check (char_length(body) between 1 and 5000),
  resolved boolean not null default false,
  -- True while the person who asked is waiting for the Betterinu team.
  needs_reply boolean not null default true,
  last_activity_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on public.discussions (last_activity_at desc);
create index on public.discussions (author_id, created_at);
create table public.discussion_replies (
  id uuid primary key default gen_random_uuid(),
  discussion_id uuid not null references public.discussions (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  -- The person this reply is addressed to.
  mentions uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index on public.discussion_replies (discussion_id, created_at);
create index on public.discussion_replies (author_id, created_at);

-- Someone who has filled in their name may post, within a limit that stops spam.
create function private.require_poster() returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from public.profiles where id = v_user and trim(full_name) <> '') then
    raise exception 'profile_incomplete';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 2));
  if not public.is_admin() and
     (select count(*) from public.discussions where author_id = v_user and created_at > now() - interval '1 hour')
     + (select count(*) from public.discussion_replies where author_id = v_user and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'too_many_posts';
  end if;
  return v_user;
end $$;

create function public.start_discussion(p_title text, p_body text, p_session uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_poster(); v_id uuid;
begin
  if p_session is not null and not exists (select 1 from public.sessions where id = p_session and status = 'published') then
    raise exception 'session_not_found';
  end if;
  insert into public.discussions (author_id, session_id, title, body, needs_reply)
  values (v_user, p_session, trim(p_title), trim(p_body), not public.is_admin()) returning id into v_id;
  return v_id;
end $$;

create function public.reply_to_discussion(p_discussion uuid, p_body text, p_mentions uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_poster(); v public.discussions; v_id uuid;
begin
  select * into v from public.discussions where id = p_discussion for update;
  if not found then raise exception 'discussion_not_found'; end if;
  -- Only people already in this discussion can be tagged.
  if p_mentions is not null and p_mentions <> v.author_id and not exists (
    select 1 from public.discussion_replies where discussion_id = p_discussion and author_id = p_mentions) then
    raise exception 'discussion_not_found';
  end if;
  insert into public.discussion_replies (discussion_id, author_id, mentions, body)
  values (p_discussion, v_user, p_mentions, trim(p_body)) returning id into v_id;
  -- An answer from the team settles it; a new message from the person who asked opens it again.
  update public.discussions set last_activity_at = now(),
    needs_reply = case when public.is_admin() then false when v_user = author_id then true else needs_reply end,
    resolved = case when v_user = author_id and not public.is_admin() then false else resolved end
  where id = p_discussion;
  return v_id;
end $$;

create function public.resolve_discussion(p_discussion uuid, p_resolved boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.discussions set resolved = p_resolved, needs_reply = case when p_resolved then false else needs_reply end
  where id = p_discussion and (author_id = auth.uid() or public.is_admin());
  if not found then raise exception 'discussion_not_found'; end if;
end $$;

-- Admins can delete anything. People can delete their own replies, and their own question until someone else has replied.
create function public.delete_discussion(p_discussion uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.discussions;
begin
  select * into v from public.discussions where id = p_discussion for update;
  if not found or not (public.is_admin() or v.author_id = auth.uid()) then raise exception 'discussion_not_found'; end if;
  if not public.is_admin() and exists (select 1 from public.discussion_replies
      where discussion_id = p_discussion and author_id <> v.author_id) then
    raise exception 'discussion_has_replies';
  end if;
  delete from public.discussions where id = p_discussion;
  if v.author_id <> auth.uid() then
    perform private.log('deleted_discussion', 'discussion', p_discussion, jsonb_build_object('title', v.title));
  end if;
end $$;

create function public.delete_reply(p_reply uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.discussion_replies;
begin
  delete from public.discussion_replies where id = p_reply and (author_id = auth.uid() or public.is_admin()) returning * into v;
  if not found then raise exception 'discussion_not_found'; end if;
  if v.author_id <> auth.uid() then perform private.log('deleted_reply', 'discussion', v.discussion_id); end if;
end $$;

-- The only details of other people that members can see: name, and whether they are team or students.
create function public.discussion_people(p_users uuid[])
returns table (id uuid, full_name text, is_admin boolean, is_student boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'admin'), p.is_student
  from public.profiles p
  where auth.uid() is not null and p.id = any (p_users)
    and (exists (select 1 from public.discussions d where d.author_id = p.id)
      or exists (select 1 from public.discussion_replies r where r.author_id = p.id));
$$;

---------------------------------------------------------------- one session on several dates
create function public.admin_schedule_dates(p_session uuid, p_seats integer, p_dates jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_total integer := 0;
begin
  perform private.require_admin();
  if not exists (select 1 from public.sessions where id = p_session and status <> 'archived') then raise exception 'session_not_found'; end if;
  for v in select * from jsonb_array_elements(p_dates) loop
    perform public.admin_save_schedule(null, p_session, (v ->> 'starts_at')::timestamptz, (v ->> 'ends_at')::timestamptz, p_seats, v ->> 'url');
    v_total := v_total + 1;
  end loop;
  return v_total;
end $$;

---------------------------------------------------------------- access
alter table public.batches enable row level security;
alter table public.batch_members enable row level security;
alter table public.discussions enable row level security;
alter table public.discussion_replies enable row level security;
revoke all on public.batches, public.batch_members, public.discussions, public.discussion_replies from anon, authenticated;
grant all on public.batches, public.batch_members, public.discussions, public.discussion_replies to service_role;
grant select on public.batches, public.batch_members, public.discussions, public.discussion_replies to authenticated;
grant insert, update, delete on public.batches to authenticated;

create policy "admins manage batches" on public.batches for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "read my batches" on public.batches for select to authenticated
  using (exists (select 1 from public.batch_members m where m.batch_id = id and m.user_id = (select auth.uid())));
create policy "read own membership" on public.batch_members for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "members read discussions" on public.discussions for select to authenticated using (true);
create policy "members read replies" on public.discussion_replies for select to authenticated using (true);

revoke execute on function private.require_phone(), private.require_poster() from public, anon, authenticated;
revoke execute on function public.admin_set_students(uuid[], boolean), public.admin_change_batch(uuid, uuid[], boolean),
  public.start_discussion(text, text, uuid), public.reply_to_discussion(uuid, text, uuid), public.resolve_discussion(uuid, boolean),
  public.delete_discussion(uuid), public.delete_reply(uuid), public.discussion_people(uuid[]),
  public.admin_schedule_dates(uuid, integer, jsonb) from public, anon;
grant execute on function public.admin_set_students(uuid[], boolean), public.admin_change_batch(uuid, uuid[], boolean),
  public.start_discussion(text, text, uuid), public.reply_to_discussion(uuid, text, uuid), public.resolve_discussion(uuid, boolean),
  public.delete_discussion(uuid), public.delete_reply(uuid), public.discussion_people(uuid[]),
  public.admin_schedule_dates(uuid, integer, jsonb) to authenticated, service_role;

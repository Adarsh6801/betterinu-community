-- Discussions become community posts: categories, tags, up and down votes, views, pinned posts, editing, and replies under comments.
alter table public.discussions rename column like_count to score;
alter table public.discussion_replies rename column like_count to score;
alter table public.discussion_likes rename to discussion_votes;
alter table public.discussion_votes add column value smallint not null default 1 check (value in (-1, 1));
alter policy "read own likes" on public.discussion_votes rename to "read own votes";

alter table public.discussions
  add column category text not null default 'general' check (category in ('general', 'doubts', 'career', 'interview', 'projects', 'resources')),
  add column tags text[] not null default '{}',
  add column pinned boolean not null default false,
  add column view_count integer not null default 0,
  add column edited_at timestamptz,
  drop constraint discussions_body_check,
  add constraint discussions_body_check check (char_length(body) between 1 and 20000);
create index on public.discussions using gin (tags);
create index on public.discussions (category, created_at desc);

-- The comment this one is under. Only one level deep.
alter table public.discussion_replies add column parent_id uuid references public.discussion_replies (id) on delete cascade;
create index on public.discussion_replies (parent_id);

create table public.discussion_views (
  discussion_id uuid not null references public.discussions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (discussion_id, user_id)
);
create index on public.discussion_views (user_id);
alter table public.discussion_views enable row level security;
revoke all on public.discussion_views from anon, authenticated;
grant all on public.discussion_views to service_role;

---------------------------------------------------------------- votes
drop trigger count_like on public.discussion_votes;
drop function private.count_like();
drop function public.like_comment(uuid, uuid, boolean);

-- Keeps the totals right, also when an account is deleted.
create function private.count_vote() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v public.discussion_votes; v_change integer;
begin
  v := case when tg_op = 'DELETE' then old else new end;
  v_change := case tg_op when 'INSERT' then new.value when 'DELETE' then -old.value else new.value - old.value end;
  update public.discussions set score = score + v_change where id = v.discussion_id;
  update public.discussion_replies set score = score + v_change where id = v.reply_id;
  return null;
end $$;
create trigger count_vote after insert or update or delete on public.discussion_votes
  for each row execute function private.count_vote();

-- 1 votes up, -1 votes down, 0 takes the vote back.
create function public.vote(p_discussion uuid, p_reply uuid, p_value integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if num_nonnulls(p_discussion, p_reply) <> 1 or p_value is null or p_value not in (-1, 0, 1) then raise exception 'discussion_not_found'; end if;
  if p_value = 0 then
    delete from public.discussion_votes where user_id = auth.uid() and (discussion_id = p_discussion or reply_id = p_reply);
  elsif p_discussion is not null then
    insert into public.discussion_votes (user_id, discussion_id, value) values (auth.uid(), p_discussion, p_value)
    on conflict (user_id, discussion_id) do update set value = excluded.value;
  else
    insert into public.discussion_votes (user_id, reply_id, value) values (auth.uid(), p_reply, p_value)
    on conflict (user_id, reply_id) do update set value = excluded.value;
  end if;
exception when foreign_key_violation then raise exception 'discussion_not_found';
end $$;

-- Each person counts once.
create function public.view_discussion(p_discussion uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  insert into public.discussion_views (discussion_id, user_id) values (p_discussion, auth.uid()) on conflict do nothing;
  if found then update public.discussions set view_count = view_count + 1 where id = p_discussion; end if;
exception when foreign_key_violation then raise exception 'discussion_not_found';
end $$;

---------------------------------------------------------------- posts
create function private.clean_tags(p_tags text[]) returns text[]
language plpgsql immutable set search_path = '' as $$
declare v text[];
begin
  select coalesce(array_agg(distinct t), '{}') into v
  from (select lower(trim(x)) t from unnest(coalesce(p_tags, '{}')) x) s where t <> '';
  if cardinality(v) > 5 or exists (select 1 from unnest(v) t where t !~ '^[a-z0-9][a-z0-9+#.-]{0,23}$') then
    raise exception 'invalid_tags';
  end if;
  return v;
end $$;

drop function public.start_discussion(text, text, uuid);
create function public.start_discussion(p_title text, p_body text, p_session uuid, p_category text default 'general', p_tags text[] default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_poster(); v_id uuid;
begin
  if coalesce(trim(p_title), '') = '' then raise exception 'title_required'; end if;
  if p_session is not null and not exists (select 1 from public.sessions where id = p_session and status = 'published') then
    raise exception 'session_not_found';
  end if;
  -- Doubts wait for the team. Other posts are conversation, and the team can still join in.
  insert into public.discussions (author_id, session_id, title, body, category, tags, needs_reply)
  values (v_user, p_session, trim(p_title), trim(p_body), p_category, private.clean_tags(p_tags), p_category = 'doubts' and not public.is_admin())
  returning id into v_id;
  return v_id;
end $$;

create function public.edit_discussion(p_discussion uuid, p_title text, p_body text, p_session uuid, p_category text, p_tags text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.discussions;
begin
  select * into v from public.discussions where id = p_discussion and author_id = auth.uid() for update;
  if not found then raise exception 'discussion_not_found'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'title_required'; end if;
  -- A session that has been hidden since may stay linked, but cannot be newly chosen.
  if p_session is distinct from v.session_id and p_session is not null
     and not exists (select 1 from public.sessions where id = p_session and status = 'published') then
    raise exception 'session_not_found';
  end if;
  update public.discussions set title = trim(p_title), body = trim(p_body), session_id = p_session, category = p_category,
    tags = private.clean_tags(p_tags), edited_at = now(),
    needs_reply = case when p_category = v.category then needs_reply
      else p_category = 'doubts' and not resolved and not public.is_admin()
        and not exists (select 1 from public.discussion_replies r join public.user_roles u on u.user_id = r.author_id and u.role = 'admin' where r.discussion_id = v.id) end
  where id = p_discussion;
end $$;

create function public.admin_pin_discussion(p_discussion uuid, p_pinned boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.discussions set pinned = p_pinned where id = p_discussion;
  if not found then raise exception 'discussion_not_found'; end if;
  perform private.log(case when p_pinned then 'pinned_discussion' else 'unpinned_discussion' end, 'discussion', p_discussion);
end $$;

drop function public.reply_to_discussion(uuid, text, uuid);
create function public.reply_to_discussion(p_discussion uuid, p_body text, p_mentions uuid, p_parent uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.require_poster(); v public.discussions; v_id uuid;
begin
  select * into v from public.discussions where id = p_discussion for update;
  if not found then raise exception 'discussion_not_found'; end if;
  if p_parent is not null and not exists (
    select 1 from public.discussion_replies where id = p_parent and discussion_id = p_discussion and parent_id is null) then
    raise exception 'discussion_not_found';
  end if;
  -- Only people already in this discussion can be tagged.
  if p_mentions is not null and p_mentions <> v.author_id and not exists (
    select 1 from public.discussion_replies where discussion_id = p_discussion and author_id = p_mentions) then
    raise exception 'discussion_not_found';
  end if;
  insert into public.discussion_replies (discussion_id, author_id, mentions, body, parent_id)
  values (p_discussion, v_user, p_mentions, trim(p_body), p_parent) returning id into v_id;
  -- An answer from the team settles a doubt; a new message from the person who asked opens it again.
  update public.discussions set last_activity_at = now(),
    needs_reply = case when public.is_admin() then false when v_user = author_id and category = 'doubts' then true else needs_reply end,
    resolved = case when v_user = author_id and not public.is_admin() and category = 'doubts' then false else resolved end
  where id = p_discussion;
  return v_id;
end $$;

-- People cannot delete their own comment once someone else has replied under it, because that would remove those replies too.
create or replace function public.delete_reply(p_reply uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.discussion_replies;
begin
  select * into v from public.discussion_replies where id = p_reply and (author_id = auth.uid() or public.is_admin()) for update;
  if not found then raise exception 'discussion_not_found'; end if;
  if not public.is_admin() and exists (select 1 from public.discussion_replies where parent_id = p_reply and author_id <> v.author_id) then
    raise exception 'discussion_has_replies';
  end if;
  delete from public.discussion_replies where id = p_reply;
  if v.author_id <> auth.uid() then perform private.log('deleted_reply', 'discussion', v.discussion_id); end if;
end $$;

-- Runs with the reader's own access.
create function public.popular_tags() returns table (tag text, posts bigint)
language sql stable set search_path = '' as $$
  select t, count(*) from public.discussions d, unnest(d.tags) t group by t order by count(*) desc, t limit 20;
$$;

-- Existing posts were all questions.
update public.discussions set category = 'doubts';

revoke execute on function private.count_vote(), private.clean_tags(text[]) from public, anon, authenticated;
revoke execute on function public.vote(uuid, uuid, integer), public.view_discussion(uuid), public.start_discussion(text, text, uuid, text, text[]),
  public.edit_discussion(uuid, text, text, uuid, text, text[]), public.admin_pin_discussion(uuid, boolean),
  public.reply_to_discussion(uuid, text, uuid, uuid), public.popular_tags() from public, anon;
grant execute on function public.vote(uuid, uuid, integer), public.view_discussion(uuid), public.start_discussion(text, text, uuid, text, text[]),
  public.edit_discussion(uuid, text, text, uuid, text, text[]), public.admin_pin_discussion(uuid, boolean),
  public.reply_to_discussion(uuid, text, uuid, uuid), public.popular_tags() to authenticated, service_role;

-- Discussions become a comment section: no title needed, and people can like comments and replies.
alter table public.discussions alter column title drop not null;
alter table public.discussions add column like_count integer not null default 0;
alter table public.discussion_replies add column like_count integer not null default 0;
create index on public.discussions (created_at desc);
create index on public.discussions (like_count desc, created_at desc);

create table public.discussion_likes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  discussion_id uuid references public.discussions (id) on delete cascade,
  reply_id uuid references public.discussion_replies (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(discussion_id, reply_id) = 1),
  unique (user_id, discussion_id),
  unique (user_id, reply_id)
);
create index on public.discussion_likes (discussion_id);
create index on public.discussion_likes (reply_id);

-- Keeps the totals right, also when an account is deleted.
create function private.count_like() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v public.discussion_likes; v_step integer;
begin
  if tg_op = 'INSERT' then v := new; v_step := 1; else v := old; v_step := -1; end if;
  update public.discussions set like_count = like_count + v_step where id = v.discussion_id;
  update public.discussion_replies set like_count = like_count + v_step where id = v.reply_id;
  return null;
end $$;
create trigger count_like after insert or delete on public.discussion_likes
  for each row execute function private.count_like();

create function public.like_comment(p_discussion uuid, p_reply uuid, p_like boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if num_nonnulls(p_discussion, p_reply) <> 1 then raise exception 'discussion_not_found'; end if;
  if p_like then
    insert into public.discussion_likes (user_id, discussion_id, reply_id) values (auth.uid(), p_discussion, p_reply)
    on conflict do nothing;
  else
    delete from public.discussion_likes where user_id = auth.uid() and (discussion_id = p_discussion or reply_id = p_reply);
  end if;
exception when foreign_key_violation then raise exception 'discussion_not_found';
end $$;

-- The activity log names a deleted comment by its first words when it has no title.
create or replace function public.delete_discussion(p_discussion uuid) returns void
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
    perform private.log('deleted_discussion', 'discussion', p_discussion, jsonb_build_object('title', coalesce(v.title, left(v.body, 80))));
  end if;
end $$;

alter table public.discussion_likes enable row level security;
revoke all on public.discussion_likes from anon, authenticated;
grant all on public.discussion_likes to service_role;
grant select on public.discussion_likes to authenticated;
-- Everyone sees the totals; who liked something stays private.
create policy "read own likes" on public.discussion_likes for select to authenticated using (user_id = (select auth.uid()));
revoke execute on function private.count_like() from public, anon, authenticated;
revoke execute on function public.like_comment(uuid, uuid, boolean) from public, anon;
grant execute on function public.like_comment(uuid, uuid, boolean) to authenticated, service_role;

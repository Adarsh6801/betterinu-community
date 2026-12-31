-- Email is controlled from the admin panel. Nothing is queued or sent while it is off.
create table public.email_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  host text not null default '',
  port integer not null default 465 check (port in (465, 587, 2525)),
  username text not null default '',
  password_encrypted text not null default '',
  from_name text not null default 'Betterinu',
  from_address text not null default '',
  updated_at timestamptz not null default now(),
  check (not enabled or (host <> '' and username <> '' and password_encrypted <> '' and from_address <> ''))
);
insert into public.email_settings default values;

-- Only the website's server can read this table. Not even an admin's browser can.
alter table public.email_settings enable row level security;
revoke all on public.email_settings from anon, authenticated;
grant all on public.email_settings to service_role;

create function private.skip_email_when_off() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.email_settings where enabled) then return new; end if;
  return null;
end $$;
create trigger skip_email_when_off before insert on public.email_outbox
  for each row execute function private.skip_email_when_off();

-- Turning email off drops whatever was waiting, so old messages never go out later.
create function private.on_email_turned_off() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.email_outbox where status in ('pending', 'sending');
  return new;
end $$;
create trigger on_email_turned_off after update on public.email_settings
  for each row when (old.enabled and not new.enabled) execute function private.on_email_turned_off();

-- Limits repeated sign-ups and password resets.
create table private.attempts (key text not null, at timestamptz not null default now());
create index on private.attempts (key, at);
create function public.allow_attempt(p_key text, p_limit integer) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_key, 1));
  delete from private.attempts where at < now() - interval '1 hour';
  if (select count(*) from private.attempts where key = p_key) >= p_limit then return false; end if;
  insert into private.attempts (key) values (p_key);
  return true;
end $$;
revoke execute on function public.allow_attempt(text, integer) from public, anon, authenticated;
grant execute on function public.allow_attempt(text, integer) to service_role;
revoke all on private.attempts from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

-- Emails show times in each person's own time zone. The site saves it from their device.
alter table public.profiles add column time_zone text check (length(time_zone) <= 64);
grant update (time_zone) on public.profiles to authenticated;

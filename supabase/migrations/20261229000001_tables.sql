-- Tables for sessions, schedules, registrations, conditions and certificates.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  full_name text not null default '' check (char_length(full_name) <= 100),
  audience text check (audience in ('fresher', 'professional')),
  linkedin_url text check (linkedin_url ~ '^https://([a-z]+\.)?linkedin\.com/'),
  created_at timestamptz not null default now()
);

-- Kept apart from profiles so users can never edit their own role.
create table public.user_roles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  role text not null check (role = 'admin'),
  created_at timestamptz not null default now()
);

create table public.certificate_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  layout jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('webinar', 'workshop')),
  title text not null check (char_length(title) between 3 and 140),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  summary text not null default '' check (char_length(summary) <= 300),
  description text not null default '',
  speaker text not null default '',
  image_path text,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  certificate_template_id uuid references public.certificate_templates (id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 40),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

create table public.session_tags (
  session_id uuid not null references public.sessions (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  primary key (session_id, tag_id)
);

create table public.schedules (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  seat_limit integer not null check (seat_limit between 1 and 1000),
  status text not null default 'scheduled' check (status in ('scheduled', 'completed', 'cancelled')),
  attendance_finished_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  unique (id, session_id)
);
create index on public.schedules (session_id, starts_at);

-- The Zoom link lives apart from schedules so it can never be read by users.
create table public.zoom_meetings (
  schedule_id uuid primary key references public.schedules (id) on delete cascade,
  join_url text not null check (join_url ~* '^https://([a-z0-9-]+\.)*(zoom\.us|zoom\.com)/')
);

create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  session_id uuid not null,
  schedule_id uuid not null,
  status text not null default 'registered'
    check (status in ('registered', 'attended', 'missed', 'cancelled')),
  join_clicked_at timestamptz,
  attended_at timestamptz,
  marked_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, schedule_id),
  foreign key (schedule_id, session_id) references public.schedules (id, session_id) on delete restrict
);
create unique index one_active_registration_per_session
  on public.registrations (user_id, session_id) where status = 'registered';
create index on public.registrations (schedule_id, status);

create table public.attendance_permits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  session_id uuid not null references public.sessions (id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 500),
  permitted_by uuid references public.profiles (id) on delete set null,
  used_by_registration uuid references public.registrations (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index one_unused_permit_per_session
  on public.attendance_permits (user_id, session_id) where used_by_registration is null;

create table public.requirements (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  type text not null check (type in ('quiz', 'task', 'feedback')),
  instructions text not null default '',
  pass_mark integer not null default 60 check (pass_mark between 1 and 100),
  max_attempts integer not null default 3 check (max_attempts between 1 and 20),
  deadline_days integer check (deadline_days between 1 and 365),
  unique (session_id, type)
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  requirement_id uuid not null references public.requirements (id) on delete cascade,
  kind text not null check (kind in ('choice', 'text', 'rating')),
  prompt text not null check (char_length(prompt) between 1 and 1000),
  options jsonb not null default '[]' check (jsonb_typeof(options) = 'array'),
  position integer not null default 0
);
create index on public.questions (requirement_id, position);

-- Correct answers. Users have no access to this table at all.
create table public.answer_keys (
  question_id uuid primary key references public.questions (id) on delete cascade,
  correct_index integer not null check (correct_index >= 0)
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  registration_id uuid not null references public.registrations (id) on delete cascade,
  requirement_id uuid not null references public.requirements (id) on delete restrict,
  attempt integer not null,
  answers jsonb not null default '{}',
  link text,
  file_path text,
  score integer,
  status text not null check (status in ('passed', 'failed', 'pending', 'changes_requested')),
  reviewer_comment text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, requirement_id, attempt)
);
create index on public.submissions (status, created_at);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  public_id text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16)),
  user_id uuid not null references public.profiles (id) on delete cascade,
  session_id uuid not null references public.sessions (id) on delete restrict,
  registration_id uuid not null references public.registrations (id) on delete cascade,
  recipient_name text not null,
  session_title text not null,
  session_type text not null,
  event_date timestamptz not null,
  layout jsonb not null,
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoke_reason text
);
create unique index one_valid_certificate_per_session
  on public.certificates (user_id, session_id) where revoked_at is null;

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  dedupe_key text not null unique,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  schedule_id uuid references public.schedules (id) on delete cascade,
  session_id uuid references public.sessions (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  attempts integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now()
);
create index on public.email_outbox (status, next_attempt_at);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.audit_log (created_at desc);

insert into public.tags (name, slug) values
  ('Freshers', 'freshers'), ('Professionals', 'professionals');

-- Business rules. Users change registrations, submissions and certificates only
-- through these functions, never by writing to the tables.

create schema if not exists private;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_roles where user_id = (select auth.uid()) and role = 'admin');
$$;

create function private.require_admin() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return auth.uid();
end $$;

create function private.log(p_action text, p_entity text, p_id uuid, p_details jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, action, entity, entity_id, details)
  values (auth.uid(), p_action, p_entity, p_id, p_details);
$$;

create function private.queue_email(p_key text, p_user uuid, p_kind text, p_schedule uuid, p_session uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.email_outbox (dedupe_key, user_id, kind, schedule_id, session_id)
  values (p_key, p_user, p_kind, p_schedule, p_session)
  on conflict (dedupe_key) do nothing;
$$;

-- Every rule about one person and one session runs under this lock.
create function private.lock_user_session(p_user uuid, p_session uuid) returns void
language sql set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(p_user::text || p_session::text, 0));
$$;

---------------------------------------------------------------- profiles

create function private.on_auth_user_created() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''),
          left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '')), 100));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.on_auth_user_created();

create function private.on_auth_email_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end $$;
create trigger on_auth_email_changed after update of email on auth.users
  for each row execute function private.on_auth_email_changed();

create function public.admin_set_admin(p_user uuid, p_admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := private.require_admin();
begin
  if p_user = v_admin then raise exception 'cannot_change_own_role'; end if;
  if p_admin then
    insert into public.user_roles (user_id, role) values (p_user, 'admin') on conflict do nothing;
  else
    delete from public.user_roles where user_id = p_user;
  end if;
  perform private.log(case when p_admin then 'made_admin' else 'removed_admin' end, 'user', p_user);
end $$;

---------------------------------------------------------------- permits

-- A permit is good for one attendance, so it comes back if the user did not attend.
create function private.restore_permit(p_registration uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.attendance_permits;
begin
  select * into v from public.attendance_permits where used_by_registration = p_registration;
  if not found then return; end if;
  if exists (select 1 from public.attendance_permits
             where user_id = v.user_id and session_id = v.session_id and used_by_registration is null) then
    return;
  end if;
  update public.attendance_permits set used_by_registration = null where id = v.id;
end $$;

create function public.admin_permit_again(p_user uuid, p_session uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := private.require_admin();
begin
  perform private.lock_user_session(p_user, p_session);
  if not exists (select 1 from public.registrations
                 where user_id = p_user and session_id = p_session and status = 'attended') then
    raise exception 'permit_not_needed';
  end if;
  if exists (select 1 from public.attendance_permits
             where user_id = p_user and session_id = p_session and used_by_registration is null) then
    raise exception 'permit_exists';
  end if;
  insert into public.attendance_permits (user_id, session_id, reason, permitted_by)
  values (p_user, p_session, trim(p_reason), v_admin);
  perform private.log('permitted_again', 'user', p_user,
    jsonb_build_object('session_id', p_session, 'reason', trim(p_reason)));
end $$;

---------------------------------------------------------------- registration

create function public.schedule_seats_taken(p_schedules uuid[])
returns table (schedule_id uuid, taken bigint)
language sql stable security definer set search_path = '' as $$
  select r.schedule_id, count(*) from public.registrations r
  join public.schedules c on c.id = r.schedule_id
  join public.sessions s on s.id = c.session_id and s.status = 'published'
  where r.schedule_id = any (p_schedules) and r.status in ('registered', 'attended')
  group by r.schedule_id;
$$;

create function public.register_for_schedule(p_schedule uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_schedule public.schedules;
  v_existing public.registrations;
  v_permit uuid;
  v_id uuid;
begin
  if v_user is null then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from public.profiles
                 where id = v_user and trim(full_name) <> '' and audience is not null) then
    raise exception 'profile_incomplete';
  end if;

  -- Locking the schedule makes simultaneous requests for the last seat take turns.
  select * into v_schedule from public.schedules where id = p_schedule for update;
  if not found or not exists (select 1 from public.sessions
                              where id = v_schedule.session_id and status = 'published') then
    raise exception 'schedule_not_found';
  end if;
  perform private.lock_user_session(v_user, v_schedule.session_id);

  if v_schedule.status <> 'scheduled' or v_schedule.ends_at <= now() then
    raise exception 'registration_closed';
  end if;

  select * into v_existing from public.registrations where user_id = v_user and schedule_id = p_schedule;
  if found and v_existing.status <> 'cancelled' then raise exception 'already_registered'; end if;

  if exists (select 1 from public.registrations
             where user_id = v_user and session_id = v_schedule.session_id and status = 'registered') then
    raise exception 'registered_for_other_date';
  end if;

  if exists (select 1 from public.registrations
             where user_id = v_user and session_id = v_schedule.session_id and status = 'attended') then
    select id into v_permit from public.attendance_permits
    where user_id = v_user and session_id = v_schedule.session_id and used_by_registration is null;
    if v_permit is null then raise exception 'already_attended'; end if;
  end if;

  if (select count(*) from public.registrations
      where schedule_id = p_schedule and status in ('registered', 'attended')) >= v_schedule.seat_limit then
    raise exception 'schedule_full';
  end if;

  insert into public.registrations (user_id, session_id, schedule_id)
  values (v_user, v_schedule.session_id, p_schedule)
  on conflict (user_id, schedule_id) do update
    set status = 'registered', join_clicked_at = null, created_at = now()
  returning id into v_id;

  if v_permit is not null then
    update public.attendance_permits set used_by_registration = v_id where id = v_permit;
  end if;
  perform private.queue_email('registered:' || v_id || ':' || extract(epoch from now()),
    v_user, 'registered', p_schedule, v_schedule.session_id);
  return v_id;
end $$;

create function public.cancel_registration(p_registration uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.registrations;
begin
  select * into v from public.registrations
  where id = p_registration and user_id = auth.uid() for update;
  if not found or v.status <> 'registered' then raise exception 'registration_not_found'; end if;
  -- Otherwise someone could join, then cancel, and attend again.
  if v.join_clicked_at is not null
     or exists (select 1 from public.schedules where id = v.schedule_id and starts_at <= now()) then
    raise exception 'too_late_to_cancel';
  end if;
  update public.registrations set status = 'cancelled' where id = v.id;
  perform private.restore_permit(v.id);
end $$;

-- Returns the Zoom link only to a registered user, only around the start time.
create function public.open_join(p_schedule uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_schedule public.schedules;
  v_url text;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if not exists (select 1 from public.registrations
                 where user_id = auth.uid() and schedule_id = p_schedule and status = 'registered') then
    raise exception 'not_registered';
  end if;
  select * into v_schedule from public.schedules where id = p_schedule for share;
  if v_schedule.status <> 'scheduled' then raise exception 'schedule_closed'; end if;
  if now() < v_schedule.starts_at - interval '10 minutes' then raise exception 'too_early'; end if;
  if now() > v_schedule.ends_at + interval '30 minutes' then raise exception 'schedule_closed'; end if;
  select join_url into v_url from public.zoom_meetings where schedule_id = p_schedule;
  if v_url is null then raise exception 'link_not_ready'; end if;
  update public.registrations set join_clicked_at = coalesce(join_clicked_at, now())
  where user_id = auth.uid() and schedule_id = p_schedule;
  return v_url;
end $$;

---------------------------------------------------------------- certificates

create function private.issue_certificate(p_user uuid, p_session uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_registration public.registrations;
  v_name text;
  v_session public.sessions;
  v_layout jsonb;
begin
  perform private.lock_user_session(p_user, p_session);
  -- A revoked certificate is only replaced by an admin choosing to reissue it.
  if exists (select 1 from public.certificates where user_id = p_user and session_id = p_session) then
    return false;
  end if;
  select * into v_registration from public.registrations
  where user_id = p_user and session_id = p_session and status = 'attended'
  order by attended_at limit 1;
  if not found then return false; end if;
  if exists (select 1 from public.requirements q where q.session_id = p_session and not exists (
      select 1 from public.submissions b
      where b.requirement_id = q.id and b.user_id = p_user and b.status = 'passed')) then
    return false;
  end if;
  select * into v_session from public.sessions where id = p_session;
  select layout into v_layout from public.certificate_templates where id = v_session.certificate_template_id;
  if v_layout is null then return false; end if;
  select full_name into v_name from public.profiles where id = p_user;

  insert into public.certificates
    (user_id, session_id, registration_id, recipient_name, session_title, session_type, event_date, layout)
  select p_user, p_session, v_registration.id, v_name, v_session.title, v_session.type, c.starts_at, v_layout
  from public.schedules c where c.id = v_registration.schedule_id;
  perform private.queue_email('certificate:' || p_user || ':' || p_session, p_user, 'certificate',
    v_registration.schedule_id, p_session);
  return true;
end $$;

create function public.admin_issue_missing_certificates(p_session uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_count integer := 0;
begin
  perform private.require_admin();
  for v_user in select distinct user_id from public.registrations
                where session_id = p_session and status = 'attended' order by user_id loop
    if private.issue_certificate(v_user, p_session) then v_count := v_count + 1; end if;
  end loop;
  return v_count;
end $$;

create function public.admin_revoke_certificate(p_certificate uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.certificates set revoked_at = now(), revoke_reason = nullif(trim(p_reason), '')
  where id = p_certificate and revoked_at is null;
  if not found then raise exception 'certificate_not_found'; end if;
  perform private.log('revoked_certificate', 'certificate', p_certificate, jsonb_build_object('reason', p_reason));
end $$;

-- Replaces a certificate using the user's current name and the session's current design.
create function public.admin_reissue_certificate(p_certificate uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_old public.certificates; v_new uuid;
begin
  perform private.require_admin();
  select * into v_old from public.certificates where id = p_certificate;
  if not found then raise exception 'certificate_not_found'; end if;
  perform private.lock_user_session(v_old.user_id, v_old.session_id);
  if not exists (select 1 from public.registrations where id = v_old.registration_id and status = 'attended') then
    raise exception 'not_attended';
  end if;
  update public.certificates set revoked_at = now(), revoke_reason = 'Replaced by a new certificate'
  where user_id = v_old.user_id and session_id = v_old.session_id and revoked_at is null;
  insert into public.certificates
    (user_id, session_id, registration_id, recipient_name, session_title, session_type, event_date, layout)
  select v_old.user_id, v_old.session_id, v_old.registration_id, p.full_name, s.title, s.type, v_old.event_date,
         coalesce(t.layout, v_old.layout)
  from public.profiles p, public.sessions s
  left join public.certificate_templates t on t.id = s.certificate_template_id
  where p.id = v_old.user_id and s.id = v_old.session_id
  returning id into v_new;
  perform private.log('reissued_certificate', 'certificate', v_new, jsonb_build_object('replaces', p_certificate));
  return v_new;
end $$;

create function public.verify_certificate(p_public_id text)
returns table (recipient_name text, session_title text, session_type text, event_date timestamptz,
               issued_at timestamptz, revoked boolean)
language sql stable security definer set search_path = '' as $$
  select c.recipient_name, c.session_title, c.session_type, c.event_date, c.issued_at, c.revoked_at is not null
  from public.certificates c where c.public_id = upper(p_public_id);
$$;

---------------------------------------------------------------- attendance

create function private.mark_missed(p_registration public.registrations) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.restore_permit(p_registration.id);
  perform private.queue_email('missed:' || p_registration.id, p_registration.user_id, 'missed',
    p_registration.schedule_id, p_registration.session_id);
end $$;

create function public.admin_finish_attendance(p_schedule uuid, p_attended uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := private.require_admin();
  v_schedule public.schedules;
  v public.registrations;
begin
  select * into v_schedule from public.schedules where id = p_schedule for update;
  if not found or v_schedule.status <> 'scheduled' then raise exception 'schedule_closed'; end if;
  if v_schedule.starts_at > now() then raise exception 'not_started'; end if;

  update public.schedules set status = 'completed', attendance_finished_at = now() where id = p_schedule;
  update public.registrations
  set status = case when id = any (p_attended) then 'attended' else 'missed' end,
      attended_at = case when id = any (p_attended) then v_schedule.starts_at end,
      marked_by = v_admin
  where schedule_id = p_schedule and status = 'registered';

  for v in select * from public.registrations
           where schedule_id = p_schedule and status in ('attended', 'missed') order by user_id loop
    if v.status = 'missed' then
      perform private.mark_missed(v);
    elsif not private.issue_certificate(v.user_id, v.session_id)
      and exists (select 1 from public.requirements where session_id = v.session_id)
      and not exists (select 1 from public.certificates where user_id = v.user_id and session_id = v.session_id) then
      perform private.queue_email('attended:' || v.id, v.user_id, 'attended', p_schedule, v.session_id);
    end if;
  end loop;
  perform private.log('finished_attendance', 'schedule', p_schedule,
    jsonb_build_object('attended', coalesce(array_length(p_attended, 1), 0)));
end $$;

-- Corrects one person after attendance was finished. Returns true when that person
-- now also holds an active registration for another date, which the admin should review.
create function public.admin_correct_attendance(p_registration uuid, p_attended boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := private.require_admin();
  v public.registrations;
begin
  select * into v from public.registrations where id = p_registration;
  if not found then raise exception 'registration_not_found'; end if;
  perform private.lock_user_session(v.user_id, v.session_id);
  select * into v from public.registrations where id = p_registration for update;
  if v.status not in ('attended', 'missed') then raise exception 'attendance_not_finished'; end if;
  if (v.status = 'attended') = p_attended then return false; end if;

  if p_attended then
    -- A second attendance uses the permit that was returned when they were marked missed.
    if exists (select 1 from public.registrations where user_id = v.user_id and session_id = v.session_id
               and status = 'attended') then
      update public.attendance_permits set used_by_registration = v.id
      where user_id = v.user_id and session_id = v.session_id and used_by_registration is null;
    end if;
    update public.registrations r set status = 'attended', marked_by = v_admin, attended_at = c.starts_at
    from public.schedules c where r.id = v.id and c.id = r.schedule_id;
    perform private.issue_certificate(v.user_id, v.session_id);
  else
    if exists (select 1 from public.certificates where registration_id = v.id and revoked_at is null) then
      raise exception 'revoke_certificate_first';
    end if;
    update public.registrations set status = 'missed', marked_by = v_admin, attended_at = null where id = v.id;
    perform private.mark_missed(v);
  end if;
  perform private.log('corrected_attendance', 'registration', v.id,
    jsonb_build_object('from', v.status, 'to', case when p_attended then 'attended' else 'missed' end));
  return p_attended and exists (select 1 from public.registrations
    where user_id = v.user_id and session_id = v.session_id and status = 'registered');
end $$;

create function public.admin_cancel_schedule(p_schedule uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.registrations; v_schedule public.schedules;
begin
  perform private.require_admin();
  select * into v_schedule from public.schedules where id = p_schedule for update;
  if not found or v_schedule.status <> 'scheduled' then raise exception 'schedule_closed'; end if;
  update public.schedules set status = 'cancelled' where id = p_schedule;
  for v in update public.registrations set status = 'cancelled'
           where schedule_id = p_schedule and status = 'registered' returning * loop
    perform private.restore_permit(v.id);
    perform private.queue_email('schedule_cancelled:' || v.id, v.user_id, 'schedule_cancelled', p_schedule, v.session_id);
  end loop;
  perform private.log('cancelled_schedule', 'schedule', p_schedule);
end $$;

create function public.admin_save_schedule(
  p_id uuid, p_session uuid, p_starts timestamptz, p_ends timestamptz, p_seats integer, p_url text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id; v_old public.schedules;
begin
  perform private.require_admin();
  if p_id is null then
    insert into public.schedules (session_id, starts_at, ends_at, seat_limit)
    values (p_session, p_starts, p_ends, p_seats) returning id into v_id;
  else
    select * into v_old from public.schedules where id = p_id and session_id = p_session for update;
    if not found or v_old.status <> 'scheduled' then raise exception 'schedule_closed'; end if;
    update public.schedules set starts_at = p_starts, ends_at = p_ends, seat_limit = p_seats where id = p_id;
    if v_old.starts_at <> p_starts or v_old.ends_at <> p_ends then
      insert into public.email_outbox (dedupe_key, user_id, kind, schedule_id, session_id)
      select 'schedule_changed:' || r.id || ':' || extract(epoch from p_starts) || ':' || extract(epoch from p_ends),
             r.user_id, 'schedule_changed', p_id, p_session
      from public.registrations r where r.schedule_id = p_id and r.status = 'registered'
      on conflict (dedupe_key) do nothing;
    end if;
  end if;
  if nullif(trim(p_url), '') is null then
    delete from public.zoom_meetings where schedule_id = v_id;
  else
    insert into public.zoom_meetings (schedule_id, join_url) values (v_id, trim(p_url))
    on conflict (schedule_id) do update set join_url = excluded.join_url;
  end if;
  perform private.log(case when p_id is null then 'created_schedule' else 'changed_schedule' end, 'schedule', v_id,
    jsonb_build_object('starts_at', p_starts));
  return v_id;
end $$;

---------------------------------------------------------------- conditions

-- Replaces a condition and its questions. Refused once anyone has submitted.
create function public.admin_save_requirement(
  p_session uuid, p_type text, p_enabled boolean, p_instructions text,
  p_pass_mark integer, p_max_attempts integer, p_deadline_days integer, p_questions jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_question uuid; v jsonb; v_position integer := 0;
begin
  perform private.require_admin();
  select id into v_id from public.requirements where session_id = p_session and type = p_type for update;
  if exists (select 1 from public.submissions where requirement_id = v_id) then
    raise exception 'requirement_locked';
  end if;
  if not p_enabled then
    delete from public.requirements where id = v_id;
    perform private.log('removed_condition', 'session', p_session, jsonb_build_object('type', p_type));
    return;
  end if;
  if p_type in ('quiz', 'feedback') and jsonb_array_length(p_questions) = 0 then
    raise exception 'questions_required';
  end if;
  insert into public.requirements (session_id, type, instructions, pass_mark, max_attempts, deadline_days)
  values (p_session, p_type, p_instructions, p_pass_mark, p_max_attempts, p_deadline_days)
  on conflict (session_id, type) do update set instructions = excluded.instructions,
    pass_mark = excluded.pass_mark, max_attempts = excluded.max_attempts, deadline_days = excluded.deadline_days
  returning id into v_id;
  delete from public.questions where requirement_id = v_id;
  for v in select * from jsonb_array_elements(p_questions) loop
    if p_type = 'quiz' and (v ->> 'kind' <> 'choice' or jsonb_array_length(v -> 'options') < 2
        or (v ->> 'correct_index')::integer is null
        or (v ->> 'correct_index')::integer not between 0 and jsonb_array_length(v -> 'options') - 1) then
      raise exception 'invalid_question';
    end if;
    insert into public.questions (requirement_id, kind, prompt, options, position)
    values (v_id, v ->> 'kind', trim(v ->> 'prompt'), coalesce(v -> 'options', '[]'), v_position)
    returning id into v_question;
    if p_type = 'quiz' then
      insert into public.answer_keys (question_id, correct_index)
      values (v_question, (v ->> 'correct_index')::integer);
    end if;
    v_position := v_position + 1;
  end loop;
  perform private.log('saved_condition', 'session', p_session, jsonb_build_object('type', p_type));
end $$;

-- Shared checks: the condition exists, the user attended, and the deadline has not passed.
create function private.start_submission(p_requirement uuid, p_type text,
  out o_requirement public.requirements, out o_registration uuid, out o_attempt integer)
language plpgsql security definer set search_path = '' as $$
declare v_finished timestamptz; v_last public.submissions;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  -- Blocks an admin edit from slipping in between reading and grading.
  select * into o_requirement from public.requirements where id = p_requirement and type = p_type for share;
  if not found then raise exception 'requirement_not_found'; end if;
  perform private.lock_user_session(auth.uid(), o_requirement.session_id);
  select r.id, c.attendance_finished_at into o_registration, v_finished
  from public.registrations r join public.schedules c on c.id = r.schedule_id
  where r.user_id = auth.uid() and r.session_id = o_requirement.session_id and r.status = 'attended'
  order by c.starts_at desc limit 1;
  if o_registration is null then raise exception 'not_attended'; end if;
  select * into v_last from public.submissions
  where user_id = auth.uid() and requirement_id = p_requirement order by attempt desc limit 1;
  if v_last.status = 'passed' then raise exception 'already_passed'; end if;
  if v_last.status = 'pending' then raise exception 'waiting_for_review'; end if;
  o_attempt := coalesce(v_last.attempt, 0) + 1;
  -- Someone asked to make changes may still resubmit after the deadline.
  if o_requirement.deadline_days is not null and v_last.id is null
     and now() > v_finished + make_interval(days => o_requirement.deadline_days) then
    raise exception 'deadline_passed';
  end if;
end $$;

create function public.submit_quiz(p_requirement uuid, p_answers jsonb)
returns table (score integer, passed boolean, attempts_left integer)
language plpgsql security definer set search_path = '' as $$
declare v record; v_total integer; v_right integer; v_score integer; v_passed boolean;
begin
  select * into v from private.start_submission(p_requirement, 'quiz');
  if v.o_attempt > (v.o_requirement).max_attempts then raise exception 'no_attempts_left'; end if;
  select count(*), count(*) filter (where p_answers ->> q.id::text = k.correct_index::text)
  into v_total, v_right
  from public.questions q join public.answer_keys k on k.question_id = q.id
  where q.requirement_id = p_requirement;
  if v_total = 0 then raise exception 'requirement_not_found'; end if;
  v_score := floor(100.0 * v_right / v_total);
  v_passed := v_score >= (v.o_requirement).pass_mark;
  insert into public.submissions (user_id, registration_id, requirement_id, attempt, answers, score, status)
  values (auth.uid(), v.o_registration, p_requirement, v.o_attempt, p_answers, v_score,
          case when v_passed then 'passed' else 'failed' end);
  if v_passed then perform private.issue_certificate(auth.uid(), (v.o_requirement).session_id); end if;
  return query select v_score, v_passed, (v.o_requirement).max_attempts - v.o_attempt;
end $$;

create function public.submit_feedback(p_requirement uuid, p_answers jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  select * into v from private.start_submission(p_requirement, 'feedback');
  if exists (select 1 from public.questions q where q.requirement_id = p_requirement and (
      coalesce(trim(p_answers ->> q.id::text), '') = ''
      or char_length(p_answers ->> q.id::text) > 5000
      or (q.kind = 'rating' and p_answers ->> q.id::text not in ('1', '2', '3', '4', '5')))) then
    raise exception 'answer_everything';
  end if;
  insert into public.submissions (user_id, registration_id, requirement_id, attempt, answers, status)
  values (auth.uid(), v.o_registration, p_requirement, v.o_attempt, p_answers, 'passed');
  perform private.issue_certificate(auth.uid(), (v.o_requirement).session_id);
end $$;

create function public.submit_task(p_requirement uuid, p_link text, p_file_path text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare v record; v_link text := nullif(trim(p_link), ''); v_file text := nullif(trim(p_file_path), '');
begin
  select * into v from private.start_submission(p_requirement, 'task');
  if v_link is null and v_file is null then raise exception 'link_or_file_required'; end if;
  if v_link is not null and (v_link !~* '^https?://' or char_length(v_link) > 2000) then
    raise exception 'invalid_link';
  end if;
  if v_file is not null and split_part(v_file, '/', 1) <> auth.uid()::text then
    raise exception 'invalid_file';
  end if;
  insert into public.submissions (user_id, registration_id, requirement_id, attempt, answers, link, file_path, status)
  values (auth.uid(), v.o_registration, p_requirement, v.o_attempt,
          jsonb_build_object('note', left(coalesce(p_note, ''), 5000)), v_link, v_file, 'pending');
end $$;

create function public.admin_review_task(p_submission uuid, p_approve boolean, p_comment text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_admin uuid := private.require_admin(); v public.submissions; v_session uuid;
begin
  update public.submissions set status = case when p_approve then 'passed' else 'changes_requested' end,
    reviewer_comment = nullif(trim(p_comment), ''), reviewed_by = v_admin, reviewed_at = now()
  where id = p_submission and status = 'pending' returning * into v;
  if not found then raise exception 'already_reviewed'; end if;
  select session_id into v_session from public.requirements where id = v.requirement_id;
  if not p_approve or not private.issue_certificate(v.user_id, v_session) then
    perform private.queue_email('reviewed:' || v.id, v.user_id, 'task_reviewed',
      (select schedule_id from public.registrations where id = v.registration_id), v_session);
  end if;
  perform private.log(case when p_approve then 'approved_task' else 'requested_changes' end, 'submission', v.id);
end $$;

---------------------------------------------------------------- email jobs (server only)

create function public.queue_reminders() returns void
language sql security definer set search_path = '' as $$
  insert into public.email_outbox (dedupe_key, user_id, kind, schedule_id, session_id)
  select w.kind || ':' || r.id || ':' || extract(epoch from c.starts_at), r.user_id, w.kind, c.id, r.session_id
  from public.registrations r
  join public.schedules c on c.id = r.schedule_id and c.status = 'scheduled'
  cross join (values ('reminder_day', interval '24 hours', interval '2 hours'),
                     ('reminder_hour', interval '1 hour', interval '0')) as w (kind, before, stop)
  where r.status = 'registered' and now() >= c.starts_at - w.before and now() < c.starts_at - w.stop
    -- No reminder straight after registering.
    and r.created_at < c.starts_at - w.before
  on conflict (dedupe_key) do nothing;
$$;

create function public.claim_emails(p_limit integer) returns setof public.email_outbox
language sql security definer set search_path = '' as $$
  update public.email_outbox set status = 'sending', attempts = attempts + 1,
    next_attempt_at = now() + interval '10 minutes'
  where id in (
    select id from public.email_outbox
    where status in ('pending', 'sending') and next_attempt_at <= now() and attempts < 5
    order by created_at limit p_limit for update skip locked)
  returning *;
$$;

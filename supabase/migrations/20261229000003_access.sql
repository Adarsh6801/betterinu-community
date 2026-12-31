-- Who can read and write what. Nothing is allowed unless it is granted here.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke all on schema private from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

grant select on public.sessions, public.tags, public.session_tags, public.schedules to anon, authenticated;
grant select on public.profiles, public.user_roles, public.registrations, public.attendance_permits,
  public.requirements, public.questions, public.submissions, public.certificates,
  public.certificate_templates, public.zoom_meetings, public.answer_keys, public.audit_log to authenticated;
grant update (full_name, audience, linkedin_url) on public.profiles to authenticated;
grant insert, update, delete on public.sessions, public.tags, public.session_tags,
  public.certificate_templates to authenticated;

-- Public content
create policy "read published sessions" on public.sessions for select to anon, authenticated
  using (status = 'published' or (select public.is_admin()));
create policy "read sessions I registered for" on public.sessions for select to authenticated
  using (exists (select 1 from public.registrations r where r.session_id = id and r.user_id = (select auth.uid())));
create policy "read tags" on public.tags for select to anon, authenticated using (true);
create policy "read session tags" on public.session_tags for select to anon, authenticated using (true);
create policy "read schedules of visible sessions" on public.schedules for select to anon, authenticated
  using (exists (select 1 from public.sessions s where s.id = session_id));

-- A user's own data; admins see everyone's
create policy "read own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "read own role" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "read own registrations" on public.registrations for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "read own permits" on public.attendance_permits for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "read own submissions" on public.submissions for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy "read own certificates" on public.certificates for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- Questions open only after attending
create policy "read conditions after attending" on public.requirements for select to authenticated
  using ((select public.is_admin()) or exists (select 1 from public.registrations r
    where r.session_id = requirements.session_id and r.user_id = (select auth.uid()) and r.status = 'attended'));
create policy "read questions after attending" on public.questions for select to authenticated
  using (exists (select 1 from public.requirements q where q.id = requirement_id));

-- Admin only
create policy "admins read links" on public.zoom_meetings for select to authenticated using ((select public.is_admin()));
create policy "admins read answers" on public.answer_keys for select to authenticated using ((select public.is_admin()));
create policy "admins read log" on public.audit_log for select to authenticated using ((select public.is_admin()));
create policy "admins write sessions" on public.sessions for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admins write tags" on public.tags for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admins write session tags" on public.session_tags for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "admins write templates" on public.certificate_templates for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

grant execute on function public.schedule_seats_taken(uuid[]), public.verify_certificate(text), public.is_admin()
  to anon, authenticated;
grant execute on function
  public.register_for_schedule(uuid), public.cancel_registration(uuid), public.open_join(uuid),
  public.submit_quiz(uuid, jsonb), public.submit_feedback(uuid, jsonb), public.submit_task(uuid, text, text, text),
  public.admin_set_admin(uuid, boolean), public.admin_permit_again(uuid, uuid, text),
  public.admin_finish_attendance(uuid, uuid[]), public.admin_correct_attendance(uuid, boolean),
  public.admin_cancel_schedule(uuid),
  public.admin_save_schedule(uuid, uuid, timestamptz, timestamptz, integer, text),
  public.admin_save_requirement(uuid, text, boolean, text, integer, integer, integer, jsonb),
  public.admin_review_task(uuid, boolean, text), public.admin_issue_missing_certificates(uuid),
  public.admin_revoke_certificate(uuid, text), public.admin_reissue_certificate(uuid)
  to authenticated;

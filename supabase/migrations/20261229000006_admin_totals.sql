-- Totals for the admin panel, counted in the database so large lists stay correct.
create function public.admin_schedule_totals(p_schedules uuid[])
returns table (schedule_id uuid, registered bigint, attended bigint, missed bigint, cancelled bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query select r.schedule_id, count(*) filter (where r.status = 'registered'), count(*) filter (where r.status = 'attended'),
      count(*) filter (where r.status = 'missed'), count(*) filter (where r.status = 'cancelled')
    from public.registrations r where r.schedule_id = any (p_schedules) group by r.schedule_id;
end $$;

create function public.admin_daily_registrations(p_days integer, p_zone text)
returns table (day date, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_today date := (now() at time zone p_zone)::date;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query select d::date, count(r.id)
    from generate_series(v_today - (least(p_days, 90) - 1), v_today, interval '1 day') d
    left join public.registrations r on (r.created_at at time zone p_zone)::date = d::date
    group by d order by d;
end $$;

revoke execute on function public.admin_schedule_totals(uuid[]), public.admin_daily_registrations(integer, text) from public, anon;
grant execute on function public.admin_schedule_totals(uuid[]), public.admin_daily_registrations(integer, text) to authenticated, service_role;

import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

/** The parts of Supabase that the migrations rely on. */
const supabaseStub = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, storage to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant all on storage.objects to authenticated, anon;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
`;

export type Person = string;

export async function createWorld() {
  const db = new PGlite();
  await db.exec(supabaseStub);
  for (const file of readdirSync("supabase/migrations").sort()) {
    await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"));
  }
  await db.exec("update public.email_settings set enabled = true, host = 'x', username = 'x', password_encrypted = 'x', from_address = 'x'");
  const one = async <T = any>(sql: string, args: unknown[] = []) => (await db.query<T>(sql, args)).rows[0];

  /** Runs SQL with exactly the rights the website has for this person. */
  async function as<T = any>(person: Person | null, sql: string, args: unknown[] = []): Promise<T[]> {
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [person ?? ""]);
    await db.exec(`set role ${person ? "authenticated" : "anon"}`);
    try {
      return (await db.query<T>(sql, args)).rows;
    } finally {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub', '', false)");
    }
  }
  let count = 0;
  async function person(name = `Person ${++count}`) {
    const { id } = await one("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id",
      [`${crypto.randomUUID()}@example.test`, JSON.stringify({ full_name: name })]);
    await db.query("update public.profiles set audience = 'fresher', phone = '+919876543210' where id = $1", [id]);
    return id as Person;
  }
  async function admin() {
    const id = await person("Admin");
    await db.query("insert into public.user_roles (user_id, role) values ($1, 'admin')", [id]);
    return id;
  }
  async function session(options: { template?: boolean } = {}) {
    const template = options.template === false ? null
      : (await one("insert into public.certificate_templates (name, layout) values ('T', '{\"version\": 1}') returning id")).id;
    const row = await one(`insert into public.sessions (type, title, slug, status, certificate_template_id)
      values ('workshop', 'Session', 's-' || substr(gen_random_uuid()::text, 1, 8), 'published', $1) returning id`, [template]);
    return row.id as string;
  }
  /** Times are minutes from now. */
  async function schedule(sessionId: string, start = 60, seats = 10, length = 35) {
    const row = await one(`insert into public.schedules (session_id, starts_at, ends_at, seat_limit)
      values ($1, now() + make_interval(mins => $2), now() + make_interval(mins => $3), $4) returning id`,
      [sessionId, start, start + length, seats]);
    await db.query("insert into public.zoom_meetings values ($1, 'https://zoom.us/j/123?pwd=x')", [row.id]);
    return row.id as string;
  }
  const move = (scheduleId: string, start: number) => db.query(
    `update public.schedules set starts_at = now() + make_interval(mins => $2), ends_at = now() + make_interval(mins => $2 + 35)
     where id = $1`, [scheduleId, start]);
  const register = async (who: Person, scheduleId: string) =>
    (await as(who, "select public.register_for_schedule($1) id", [scheduleId]))[0].id as string;
  const finish = (who: Person, scheduleId: string, attended: string[]) =>
    as(who, "select public.admin_finish_attendance($1, $2::uuid[])", [scheduleId, attended]);
  const status = async (registrationId: string) =>
    (await one("select status from public.registrations where id = $1", [registrationId])).status as string;
  const certificates = async (who: Person) =>
    (await db.query<any>("select * from public.certificates where user_id = $1 order by issued_at", [who])).rows;

  return { db, one, as, person, admin, session, schedule, move, register, finish, status, certificates };
}

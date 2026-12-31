import "server-only";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Schedule, Session, Tag } from "@/lib/types";

export type SessionListItem = Session & { tags: Tag[]; schedules: Schedule[]; next: string | null; left: number | null };

const withDetails = "*, schedules(*), session_tags(tags(*))";
type Row = Session & { schedules: Schedule[]; session_tags: { tags: Tag }[] };

function shape({ session_tags, ...row }: Row): SessionListItem {
  const schedules = row.schedules
    .filter((s) => s.status === "scheduled" && Date.parse(s.ends_at) > Date.now())
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  return {
    ...row, schedules, next: schedules[0]?.starts_at ?? null, left: null,
    tags: session_tags.map((t) => t.tags).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** Published sessions, soonest first; those without a date come last. */
export async function listSessions(filter: { type?: string; tag?: string; q?: string } = {}) {
  const supabase = await createClient();
  let query = supabase.from("sessions").select(withDetails).eq("status", "published");
  if (filter.type === "webinar" || filter.type === "workshop") query = query.eq("type", filter.type);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  const words = (filter.q ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const sessions = (data as unknown as Row[]).map(shape)
    .filter((s) => !filter.tag || s.tags.some((t) => t.slug === filter.tag))
    .filter((s) => { const text = `${s.title} ${s.summary} ${s.speaker ?? ""}`.toLowerCase(); return words.every((word) => text.includes(word)); })
    .sort((a, b) => (a.next ?? "9").localeCompare(b.next ?? "9") || a.title.localeCompare(b.title));
  const taken = await seatsTaken(sessions.flatMap((s) => s.schedules[0]?.id ?? []));
  return sessions.map((s) => (s.schedules[0] ? { ...s, left: Math.max(0, s.schedules[0].seat_limit - (taken.get(s.schedules[0].id) ?? 0)) } : s));
}

export async function getSession(slug: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("sessions").select(withDetails).eq("slug", slug).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? shape(data as unknown as Row) : null;
}

export type MyRegistration = { status: "registered" | "attended"; schedule_id: string; starts_at: string };

/** What the signed-in person has done with each session. A seat they hold now comes before an earlier attendance. */
export async function myRegistrations() {
  const viewer = await getViewer();
  if (!viewer) return new Map<string, MyRegistration>();
  const supabase = await createClient();
  const { data, error } = await supabase.from("registrations").select("session_id, schedule_id, status, schedules!inner(starts_at)")
    .eq("user_id", viewer.id).in("status", ["registered", "attended"]).order("status");
  if (error) throw new Error(error.message);
  // "attended" sorts first, so "registered" replaces it.
  return new Map((data as unknown as { session_id: string; schedule_id: string; status: MyRegistration["status"]; schedules: { starts_at: string } }[])
    .map((row) => [row.session_id, { status: row.status, schedule_id: row.schedule_id, starts_at: row.schedules.starts_at }]));
}

export async function listTags() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("tags").select("*").order("name");
  if (error) throw new Error(error.message);
  return data as Tag[];
}

export async function seatsTaken(scheduleIds: string[]) {
  if (!scheduleIds.length) return new Map<string, number>();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("schedule_seats_taken", { p_schedules: scheduleIds });
  if (error) throw new Error(error.message);
  return new Map((data as { schedule_id: string; taken: number }[]).map((row) => [row.schedule_id, Number(row.taken)]));
}

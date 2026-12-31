import { calendarFile } from "@/lib/calendar";
import { siteUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export async function GET(_: Request, { params }: { params: Promise<{ scheduleId: string }> }) {
  const { scheduleId } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("schedules").select("id, starts_at, ends_at, sessions!inner(title)").eq("id", scheduleId).maybeSingle();
  if (!data) return new Response("Not found", { status: 404 });
  const file = calendarFile({
    id: data.id, title: (data.sessions as unknown as { title: string }).title,
    startsAt: data.starts_at, endsAt: data.ends_at, url: `${siteUrl}/join/${data.id}`,
  });
  return new Response(file, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="session.ics"' },
  });
}

import { getViewer } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { createClient } from "@/lib/supabase/server";

type Row = { status: string; created_at: string; join_clicked_at: string | null; profiles: { full_name: string; email: string; audience: string | null; linkedin_url: string | null; phone: string | null; is_student: boolean } };

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getViewer())?.isAdmin) return new Response("Not found", { status: 404 });
  const { id } = await params;
  const supabase = await createClient();
  const { data, error } = await supabase.from("registrations")
    .select("status, created_at, join_clicked_at, profiles!registrations_user_id_fkey(full_name, email, audience, linkedin_url, phone, is_student)")
    .eq("schedule_id", id).order("created_at");
  if (error) return new Response("Could not load the list", { status: 500 });
  const rows = (data as unknown as Row[]).map((r) =>
    [r.profiles.full_name, r.profiles.email, r.profiles.phone, r.profiles.is_student ? "Yes" : "No", r.profiles.audience, r.profiles.linkedin_url, r.status, r.created_at, r.join_clicked_at]);
  return new Response(toCsv([["Name", "Email", "Phone", "Betterinu student", "Audience", "LinkedIn", "Status", "Registered at (UTC)", "Clicked Join at (UTC)"], ...rows]), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="registrations.csv"', "Cache-Control": "no-store" },
  });
}

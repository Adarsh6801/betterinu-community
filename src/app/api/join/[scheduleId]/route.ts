import { NextResponse, type NextRequest } from "next/server";
import { siteUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/** The only way to reach a Zoom link. The database checks registration and time. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ scheduleId: string }> }) {
  const { scheduleId } = await params;
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(siteUrl).origin) return new NextResponse("Forbidden", { status: 403 });
  const supabase = await createClient();
  const { data: url, error } = await supabase.rpc("open_join", { p_schedule: scheduleId });
  const target = error
    ? `${siteUrl}/join/${encodeURIComponent(scheduleId)}?error=${encodeURIComponent(error.message.slice(0, 40))}`
    : (url as string);
  return NextResponse.redirect(target, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

import type { Metadata } from "next";
import { AdminShell } from "@/features/admin/shell";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: { default: "Dashboard | Betterinu Admin", template: "%s | Betterinu Admin" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireAdmin();
  const supabase = await createClient();
  const [attendance, reviews, questions] = await Promise.all([
    supabase.from("schedules").select("id", { count: "exact", head: true }).eq("status", "scheduled").lt("ends_at", new Date().toISOString()),
    supabase.from("submissions").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("discussions").select("id", { count: "exact", head: true }).eq("needs_reply", true),
  ]);
  return (
    <AdminShell name={viewer.profile.full_name} email={viewer.profile.email} counts={{ attendance: attendance.count ?? 0, reviews: reviews.count ?? 0, questions: questions.count ?? 0 }}>
      {children}
    </AdminShell>
  );
}

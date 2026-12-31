import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import { SessionForm } from "@/features/admin/session-form";
import { Back } from "@/features/admin/ui";
import { listTags } from "@/features/sessions/queries";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Add session" };

export default async function NewSession() {
  await requireAdmin();
  const supabase = await createClient();
  const [tags, templates] = await Promise.all([listTags(), supabase.from("certificate_templates").select("id, name").order("name")]);
  return (
    <div className="max-w-3xl">
      <Back href="/admin/sessions">Sessions</Back>
      <PageHeader title="Add session">Dates, certificate conditions and questions come next.</PageHeader>
      <div className="panel"><SessionForm tags={tags} templates={templates.data ?? []} /></div>
    </div>
  );
}

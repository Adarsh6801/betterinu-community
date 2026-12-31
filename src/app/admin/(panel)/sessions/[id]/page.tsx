import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { LocalTime } from "@/components/local-time";
import { Badge, Empty, PageHeader, typeLabel } from "@/components/ui";
import { issueMissing } from "@/features/admin/actions";
import { type Certificate, certificateColumns, CertificateTable } from "@/features/admin/certificate-actions";
import { RequirementEditor } from "@/features/admin/requirement-editor";
import { SessionForm } from "@/features/admin/session-form";
import { Back, Tabs, type Query } from "@/features/admin/ui";
import { listTags } from "@/features/sessions/queries";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Question, Requirement, Schedule, Session } from "@/lib/types";

export const metadata: Metadata = { title: "Session" };

export default async function AdminSession({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  await requireAdmin();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const [session, selected, schedules, requirementRows, tags, templates, certificates, links] = await Promise.all([
    supabase.from("sessions").select("*").eq("id", id).maybeSingle(),
    supabase.from("session_tags").select("tag_id").eq("session_id", id),
    supabase.from("schedules").select("*").eq("session_id", id).order("starts_at", { ascending: false }),
    supabase.from("requirements").select("*, questions(*, answer_keys(correct_index)), submissions(count)").eq("session_id", id),
    listTags(),
    supabase.from("certificate_templates").select("id, name").order("name"),
    supabase.from("certificates").select(certificateColumns).eq("session_id", id).order("issued_at", { ascending: false }),
    supabase.from("zoom_meetings").select("schedule_id, schedules!inner(session_id)").eq("schedules.session_id", id),
  ]);
  if (!session.data) notFound();
  if (requirementRows.error) throw new Error(requirementRows.error.message);
  const current = session.data as Session;
  const dates = (schedules.data ?? []) as Schedule[];
  const requirements = requirementRows.data as unknown as (Omit<Requirement, "questions"> & {
    questions: (Question & { answer_keys: { correct_index: number } | null })[]; submissions: { count: number }[];
  })[];

  const zoom = new Set((links.data ?? []).map((link) => link.schedule_id));
  const upcoming = dates.filter((d) => d.status === "scheduled" && Date.parse(d.ends_at) > Date.now());
  const tab = ["conditions", "certificates"].includes(query.tab ?? "") ? query.tab! : "details";
  const missing: [string, string][] = [
    ...(current.status !== "published" ? [["It is not published, so visitors cannot see it.", "?tab=details"] as [string, string]] : []),
    ...(upcoming.length === 0 ? [["It has no upcoming date.", `/admin/schedules/new?session=${id}`] as [string, string]] : []),
    ...(upcoming.some((d) => !zoom.has(d.id)) ? [["An upcoming date has no Zoom link.", `/admin/schedules?session=${id}`] as [string, string]] : []),
    ...(!current.certificate_template_id ? [["No certificate design is chosen.", "?tab=details"] as [string, string]] : []),
  ];

  return (
    <>
      <Back href="/admin/sessions">Sessions</Back>
      <PageHeader title={current.title} actions={<>
        {current.status === "published" && <Link href={`/sessions/${current.slug}`} target="_blank" className="btn btn-quiet">View public page</Link>}
        {current.status !== "archived" && <Link href={`/admin/schedules/new?session=${id}`} className="btn">Schedule this session</Link>}
      </>}>
        {typeLabel(current.type)} <Badge value={current.status} />{" "}
        <Link className="link text-sm" href={`/admin/schedules?session=${id}`}>{upcoming.length === 1 ? "1 upcoming date" : `${upcoming.length} upcoming dates`}</Link>
      </PageHeader>
      {missing.length > 0 && (
        <div className="notice notice-warn mb-6">
          <p className="font-semibold">Before this session is ready</p>
          <ul className="mt-1 list-disc pl-5">{missing.map(([text, to]) => <li key={text}><Link href={to} className="underline underline-offset-2">{text}</Link></li>)}</ul>
        </div>
      )}
      <Tabs name="tab" label="Session settings" value={tab} options={[["details", "Details"], ["conditions", "Questions and conditions", requirements.length], ["certificates", "Certificates", certificates.data?.length ?? 0]]} />
      {tab === "details" && (
        <section className="panel max-w-3xl"><SessionForm session={current} tags={tags} templates={templates.data ?? []} selectedTags={(selected.data ?? []).map((t) => t.tag_id)} /></section>
      )}
      {tab === "conditions" && (
        <section className="panel max-w-3xl">
          <p className="mb-5 text-sm text-muted">Attendance is always required. Select anything else people must finish, or leave all of these off.</p>
          <div className="grid gap-6">
            {(["quiz", "task", "feedback"] as const).map((type) => {
              const saved = requirements.find((r) => r.type === type);
              return (
                <RequirementEditor key={type} sessionId={id} type={type} saved={saved} locked={Boolean(saved?.submissions[0]?.count)}
                  answers={Object.fromEntries((saved?.questions ?? []).flatMap((q) => (q.answer_keys ? [[q.id, q.answer_keys.correct_index]] : [])))} />
              );
            })}
          </div>
        </section>
      )}
      {tab === "certificates" && (
        <div className="grid gap-5">
          <div className="panel">
            <p className="mb-4 text-sm text-muted">These are issued automatically. If you chose a design or changed conditions after people attended, issue the missing ones here.</p>
            <ActionForm action={issueMissing} submit="Issue missing certificates" buttonClass="btn btn-quiet"><input type="hidden" name="session_id" value={id} /></ActionForm>
          </div>
          {certificates.data?.length ? <CertificateTable certificates={certificates.data as unknown as Certificate[]} showSession={false} /> : <Empty>No certificates yet.</Empty>}
        </div>
      )}
    </>
  );
}

import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { LocalTime } from "@/components/local-time";
import { Empty, PageHeader } from "@/components/ui";
import { reviewTask } from "@/features/admin/actions";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Submission } from "@/lib/types";

export const metadata: Metadata = { title: "Task reviews" };

type Row = Submission & { profiles: { full_name: string; email: string }; requirements: { instructions: string; sessions: { title: string } } };

export default async function Submissions() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("submissions")
    .select("*, profiles!submissions_user_id_fkey(full_name, email), requirements!inner(instructions, sessions!inner(title))")
    .eq("status", "pending").order("created_at").limit(50);
  if (error) throw new Error(error.message);
  const rows = data as unknown as Row[];
  const files = await Promise.all(rows.map(async (row) => row.file_path
    ? (await supabase.storage.from("task-submissions").createSignedUrl(row.file_path, 3600, { download: true })).data?.signedUrl : null));
  return (
    <>
      <PageHeader title="Task reviews">Oldest first. People are emailed when you decide.</PageHeader>
      {rows.length ? (
        <ul className="grid gap-5">
          {rows.map((row, index) => (
            <li key={row.id} className="panel grid gap-6 md:grid-cols-2">
              <div>
                <p className="text-sm font-semibold text-muted">{row.requirements.sessions.title}</p>
                <h2 className="mt-1">{row.profiles.full_name}</h2>
                <p className="text-sm text-muted">{row.profiles.email}, <LocalTime iso={row.created_at} />{row.attempt > 1 && `, attempt ${row.attempt}`}</p>
                <div className="mt-4 grid gap-2 text-sm">
                  {row.link && <a className="link break-all" href={row.link} target="_blank" rel="noreferrer nofollow">{row.link}</a>}
                  {files[index] && <a className="link" href={files[index]}>Download file</a>}
                  {row.file_path && !files[index] && <p className="text-danger">The uploaded file could not be found.</p>}
                  {row.answers.note && <p className="whitespace-pre-line">{row.answers.note}</p>}
                </div>
                <details className="mt-4 text-sm"><summary className="text-brand">Show task instructions</summary><p className="mt-2 whitespace-pre-line text-muted">{row.requirements.instructions}</p></details>
              </div>
              <ActionForm action={reviewTask} submit="Send review">
                <input type="hidden" name="id" value={row.id} />
                <fieldset className="flex gap-6 text-sm">
                  <legend className="mb-2 font-medium">Decision</legend>
                  <label className="flex items-center gap-2"><input type="radio" name="decision" value="approve" required className="size-4 accent-brand" />Approve</label>
                  <label className="flex items-center gap-2"><input type="radio" name="decision" value="changes" required className="size-4 accent-brand" />Ask for changes</label>
                </fieldset>
                <label className="field">Comment<textarea className="input" name="comment" rows={3} maxLength={2000} /></label>
              </ActionForm>
            </li>
          ))}
        </ul>
      ) : <Empty>Nothing is waiting for review.</Empty>}
    </>
  );
}

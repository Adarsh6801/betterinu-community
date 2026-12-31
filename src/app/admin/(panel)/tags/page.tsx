import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Empty, PageHeader } from "@/components/ui";
import { addTag, deleteTag } from "@/features/admin/actions";
import { TableCard } from "@/features/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Tags" };

export default async function Tags() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("tags").select("*, session_tags(count)").order("name");
  if (error) throw new Error(error.message);
  const tags = data as unknown as { id: string; name: string; session_tags: { count: number }[] }[];
  return (
    <div className="max-w-2xl">
      <PageHeader title="Tags">Tags show who a session is for. Visitors can filter by them.</PageHeader>
      <section className="panel mb-6">
        <ActionForm action={addTag} submit="Add tag" className="flex flex-wrap items-end gap-3">
          <label className="field">New tag<input className="input" name="name" maxLength={40} required /></label>
        </ActionForm>
      </section>
      {tags.length ? (
        <TableCard>
          <thead><tr><th>Tag</th><th>Sessions</th><th><span className="sr-only">Remove</span></th></tr></thead>
          <tbody>
            {tags.map((tag) => (
              <tr key={tag.id}><td className="font-semibold">{tag.name}</td><td className="tabular-nums">{tag.session_tags[0]?.count ?? 0}</td>
                <td><ActionForm action={deleteTag} submit="Remove" buttonClass="btn btn-danger btn-small" className="grid justify-items-end gap-2" confirm={`Remove the tag "${tag.name}" from every session?`}>
                  <input type="hidden" name="id" value={tag.id} /></ActionForm></td></tr>
            ))}
          </tbody>
        </TableCard>
      ) : <Empty>No tags yet.</Empty>}
    </div>
  );
}

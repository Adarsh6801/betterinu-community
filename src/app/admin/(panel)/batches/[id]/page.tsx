import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { PersonTags } from "@/components/person-tags";
import { Empty, PageHeader } from "@/components/ui";
import { changeUsers, deleteBatch, saveBatch } from "@/features/admin/actions";
import { Back, pageNumber, pageRange, Pager, TableCard, type Query } from "@/features/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export const metadata: Metadata = { title: "Batch" };

export default async function BatchPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Query> }) {
  await requireAdmin();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const page = pageNumber(query.page);
  const supabase = await createClient();
  const [batch, members] = await Promise.all([
    supabase.from("batches").select("*").eq("id", id).maybeSingle(),
    supabase.from("batch_members").select("added_at, profiles(*)", { count: "exact" }).eq("batch_id", id).order("added_at", { ascending: false }).range(...pageRange(page)),
  ]);
  if (!batch.data) notFound();
  if (members.error) throw new Error(members.error.message);
  const people = (members.data as unknown as { profiles: Profile }[]).map((row) => row.profiles);
  return (
    <>
      <Back href="/admin/batches">Batches</Back>
      <PageHeader title={batch.data.name} actions={<Link href="/admin/users" className="btn">Add people</Link>}>
        {batch.data.description || "To add people, tick them on the Users page and choose Add to batch."}
      </PageHeader>
      <div className="grid items-start gap-6 xl:grid-cols-[2fr_1fr]">
        <div className="min-w-0">
          {people.length ? (
            <TableCard>
              <thead><tr><th>Name</th><th>Email and phone</th><th><span className="sr-only">Remove</span></th></tr></thead>
              <tbody>{people.map((user) => (
                <tr key={user.id}><td><Link href={`/admin/users/${user.id}`} className="font-semibold text-brand hover:underline">{user.full_name || "Not given"}</Link>
                  <span className="mt-1 block"><PersonTags student={user.is_student} /></span></td>
                  <td>{user.email}<span className="block text-xs text-muted">{user.phone}</span></td>
                  <td><ActionForm action={changeUsers} submit="Remove" buttonClass="btn btn-quiet btn-small" className="grid justify-items-end gap-2">
                    <input type="hidden" name="users" value={user.id} /><input type="hidden" name="change" value="remove" /><input type="hidden" name="batch_id" value={id} />
                  </ActionForm></td></tr>
              ))}</tbody>
            </TableCard>
          ) : <Empty>Nobody is in this batch yet.</Empty>}
          <Pager page={page} total={members.count ?? 0} query={query} />
        </div>
        <section className="panel"><h2 className="mb-4">Batch details</h2>
          <ActionForm action={saveBatch} submit="Save batch">
            <input type="hidden" name="id" value={id} />
            <label className="field">Name<input className="input" name="name" defaultValue={batch.data.name} maxLength={80} required /></label>
            <label className="field">Description (optional)<input className="input" name="description" defaultValue={batch.data.description} maxLength={500} /></label>
          </ActionForm>
          <div className="mt-6 border-t border-line pt-5">
            <ActionForm action={deleteBatch} submit="Delete batch" buttonClass="btn btn-danger" confirm={`Delete the batch "${batch.data.name}"? The people in it keep their accounts.`}>
              <input type="hidden" name="id" value={id} />
            </ActionForm>
          </div></section>
      </div>
    </>
  );
}

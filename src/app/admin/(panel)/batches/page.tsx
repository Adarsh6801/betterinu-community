import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Empty, PageHeader } from "@/components/ui";
import { saveBatch } from "@/features/admin/actions";
import { TableCard } from "@/features/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Batches" };

export default async function Batches() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("batches").select("*, batch_members(count)").order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const batches = data as unknown as { id: string; name: string; description: string; batch_members: { count: number }[] }[];
  return (
    <>
      <PageHeader title="Batches">Group your users, for example by course or starting month. A person can be in more than one batch.</PageHeader>
      <div className="grid items-start gap-6 xl:grid-cols-[3fr_2fr]">
        {batches.length ? (
          <TableCard>
            <thead><tr><th>Batch</th><th>People</th></tr></thead>
            <tbody>{batches.map((batch) => (
              <tr key={batch.id}><td><Link href={`/admin/batches/${batch.id}`} className="font-semibold text-brand hover:underline">{batch.name}</Link>
                {batch.description && <span className="block text-xs text-muted">{batch.description}</span>}</td>
                <td className="tabular-nums">{batch.batch_members[0]?.count ?? 0}</td></tr>
            ))}</tbody>
          </TableCard>
        ) : <Empty>No batches yet. Create the first one here.</Empty>}
        <section className="panel"><h2 className="mb-4">New batch</h2>
          <ActionForm action={saveBatch} submit="Create batch">
            <label className="field">Name<input className="input" name="name" maxLength={80} placeholder="GenAI January 2027" required /></label>
            <label className="field">Description (optional)<input className="input" name="description" maxLength={500} /></label>
          </ActionForm></section>
      </div>
    </>
  );
}

import type { Metadata } from "next";
import { LocalTime } from "@/components/local-time";
import { Empty, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Activity log" };

type Row = { id: number; action: string; entity: string; details: Record<string, unknown>; created_at: string; profiles: { full_name: string; email: string } | null };

export default async function Activity() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.from("audit_log").select("*, profiles(full_name, email)").order("id", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  const rows = data as unknown as Row[];
  const words = (value: string) => value.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  return (
    <>
      <PageHeader title="Activity">The latest 200 changes made by admins.</PageHeader>
      {rows.length ? (
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="table">
            <thead><tr><th>When</th><th>Admin</th><th>What</th><th>Details</th></tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="whitespace-nowrap"><LocalTime iso={row.created_at} /></td>
                  <td>{row.profiles?.full_name || row.profiles?.email || "Deleted account"}</td>
                  <td className="font-medium">{words(row.action)}</td>
                  <td className="text-muted">{Object.entries(row.details).filter(([k, v]) => v && !k.endsWith("_id") && k !== "replaces").map(([k, v]) => `${words(k)}: ${v}`).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty>Nothing yet.</Empty>}
    </>
  );
}

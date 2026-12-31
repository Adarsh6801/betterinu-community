import type { Metadata } from "next";
import { Empty, PageHeader } from "@/components/ui";
import { type Certificate, certificateColumns, CertificateTable } from "@/features/admin/certificate-actions";
import { containsFilter, Filters, pageNumber, pageRange, Pager, Tabs, type Query } from "@/features/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Certificates" };

export default async function Certificates({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  const query = await searchParams;
  const status = query.status === "valid" || query.status === "revoked" ? query.status : "all";
  const page = pageNumber(query.page);
  const supabase = await createClient();
  let list = supabase.from("certificates").select(certificateColumns, { count: "exact" }).order("issued_at", { ascending: false }).range(...pageRange(page));
  if (status === "valid") list = list.is("revoked_at", null);
  if (status === "revoked") list = list.not("revoked_at", "is", null);
  const search = containsFilter(query.q, ["recipient_name", "session_title", "public_id"]);
  if (search) list = list.or(search);
  const { data, error, count } = await list;
  if (error) throw new Error(error.message);
  return (
    <>
      <PageHeader title="Issued certificates">These are issued automatically once someone attends and meets every condition.</PageHeader>
      <Tabs name="status" label="Status" value={status} query={query} options={[["all", "All"], ["valid", "Valid"], ["revoked", "Revoked"]]} />
      <Filters placeholder="Search name, session or number" query={query} keep={["status"]} />
      {data.length ? <CertificateTable certificates={data as unknown as Certificate[]} /> : <Empty>{query.q || status !== "all" ? "No certificates match." : "No certificates have been issued yet."}</Empty>}
      <Pager page={page} total={count ?? 0} query={query} />
    </>
  );
}

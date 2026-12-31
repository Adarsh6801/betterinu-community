import type { Metadata } from "next";
import Link from "next/link";
import { Band, Empty, Totals, typeLabel } from "@/components/ui";
import { CertificateImage, type IssuedCertificate } from "@/features/certificates/issued";
import { requireUser } from "@/lib/auth";
import { siteTimeZone } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Certificates" };

export default async function Certificates() {
  const viewer = await requireUser("/certificates");
  const supabase = await createClient();
  const { data, error } = await supabase.from("certificates").select("*").eq("user_id", viewer.id).is("revoked_at", null).order("issued_at", { ascending: false });
  if (error) throw new Error(error.message);
  const rows = data as IssuedCertificate[];
  return (
    <>
      <Band title="Certificates" intro="Open a certificate to view it, download it or share its verification link." aside={<Totals items={[["Earned", rows.length]]} />} />
      {rows.length ? (
        <ul className="grid gap-6 sm:grid-cols-2">
          {rows.map((row) => (
            <li key={row.id} className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-white transition-[box-shadow,border-color] hover:border-brand hover:shadow-lg">
              <div className="bg-brand-soft p-5 sm:p-7"><CertificateImage row={row} className="shadow-md" /></div>
              <div className="flex flex-1 flex-col gap-4 p-5">
                <div>
                  <h2 className="text-xl leading-tight"><Link href={`/certificates/${row.id}`} className="after:absolute after:inset-0">{row.session_title}</Link></h2>
                  <p className="mt-1.5 text-sm text-muted">{typeLabel(row.session_type)}, {formatDate(row.event_date, siteTimeZone)}</p>
                </div>
                <div className="mt-auto flex flex-wrap gap-2">
                  <span aria-hidden className="btn">View certificate</span>
                  <a href={`/api/certificates/${row.id}`} className="btn btn-quiet relative z-1">Download PDF</a>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : <Empty>Certificates appear here after you attend a session and finish its steps. <Link href="/sessions" className="link">Browse sessions</Link></Empty>}
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyButton } from "@/components/copy-button";
import { typeLabel } from "@/components/ui";
import { CertificateImage, type IssuedCertificate } from "@/features/certificates/issued";
import { requireUser } from "@/lib/auth";
import { siteTimeZone } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Certificate" };

export default async function CertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser(`/certificates/${id}`);
  // Read as the visitor, so only the owner or an admin finds it.
  const supabase = await createClient();
  const { data } = await supabase.from("certificates").select("*").eq("id", id).is("revoked_at", null).maybeSingle();
  if (!data) notFound();
  const row = data as IssuedCertificate;
  return (
    <>
      <Link href="/certificates" className="mb-3 inline-block text-sm font-semibold text-brand hover:underline"><span aria-hidden>← </span>Certificates</Link>
      <h1 className="mb-6">{row.session_title}</h1>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_18rem]">
        <div className="rounded-2xl bg-deep p-3 sm:p-8"><CertificateImage row={row} className="shadow-2xl" /></div>
        <aside className="rounded-2xl border border-line bg-white p-5">
          <div className="grid gap-2">
            <a href={`/api/certificates/${row.id}`} className="btn">Download PDF</a>
            <CopyButton path={`/verify/${row.public_id}`} label="Copy verification link" className="btn btn-quiet" />
          </div>
          <dl className="mt-5 grid gap-3 border-t border-line pt-5 text-sm [&_dd]:font-semibold [&_dt]:text-muted">
            <div><dt>Awarded to</dt><dd>{row.recipient_name}</dd></div>
            <div><dt>{typeLabel(row.session_type)} held on</dt><dd>{formatDate(row.event_date, siteTimeZone)}</dd></div>
            <div><dt>Issued on</dt><dd>{formatDate(row.issued_at, siteTimeZone)}</dd></div>
            <div><dt>Number</dt><dd className="wrap-anywhere">{row.public_id}</dd></div>
          </dl>
          <p className="mt-5 text-sm text-muted">Anyone can check that it is genuine on its <Link href={`/verify/${row.public_id}`} className="link">Verification page</Link>.</p>
        </aside>
      </div>
    </>
  );
}

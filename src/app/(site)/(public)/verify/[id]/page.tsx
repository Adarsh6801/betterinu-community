import type { Metadata } from "next";
import { typeLabel } from "@/components/ui";
import { siteTimeZone } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/time";

export const metadata: Metadata = { title: "Verify certificate", robots: { index: false } };

type Result = { recipient_name: string; session_title: string; session_type: string; event_date: string; issued_at: string; revoked: boolean };

export default async function Verify({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("verify_certificate", { p_public_id: id });
  if (error) throw new Error(error.message);
  const certificate = (data as Result[])[0];
  return (
    <div className="mx-auto max-w-xl">
      <h1>Certificate check</h1>
      {!certificate ? (
        <p className="notice notice-error mt-6">We have no certificate with the number {id}. Check that the number is complete.</p>
      ) : (
        <div className="panel mt-6">
          <p className={`notice ${certificate.revoked ? "notice-error" : "notice-ok"} font-semibold`}>
            {certificate.revoked ? "This certificate is no longer valid." : "This certificate is genuine."}
          </p>
          <dl className="mt-5 grid grid-cols-[8rem_1fr] gap-y-3 text-sm [&_dt]:text-muted [&_dd]:font-medium">
            <dt>Name</dt><dd>{certificate.recipient_name}</dd>
            <dt>{typeLabel(certificate.session_type)}</dt><dd>{certificate.session_title}</dd>
            <dt>Held on</dt><dd>{formatDate(certificate.event_date, siteTimeZone)}</dd>
            <dt>Issued on</dt><dd>{formatDate(certificate.issued_at, siteTimeZone)}</dd>
            <dt>Number</dt><dd>{id.toUpperCase()}</dd>
          </dl>
        </div>
      )}
    </div>
  );
}

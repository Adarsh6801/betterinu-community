import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { LocalTime } from "@/components/local-time";
import { Badge } from "@/components/ui";
import { reissueCertificate, revokeCertificate } from "./actions";
import { TableCard } from "./ui";

export type Certificate = {
  id: string; public_id: string; user_id: string; recipient_name: string; session_title: string; issued_at: string; revoked_at: string | null; revoke_reason: string | null;
};
export const certificateColumns = "id, public_id, user_id, recipient_name, session_title, issued_at, revoked_at, revoke_reason";

export function CertificateTable({ certificates, showSession = true }: { certificates: Certificate[]; showSession?: boolean }) {
  return (
    <TableCard>
      <thead><tr><th>Name</th>{showSession && <th>Session</th>}<th>Number</th><th>Issued</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>
        {certificates.map((item) => (
          <tr key={item.id}>
            <td className="font-semibold"><Link href={`/admin/users/${item.user_id}`} className="hover:underline">{item.recipient_name}</Link></td>
            {showSession && <td>{item.session_title}</td>}
            <td><Link className="link font-mono text-xs" href={`/verify/${item.public_id}`} target="_blank">{item.public_id}</Link></td>
            <td className="whitespace-nowrap"><LocalTime iso={item.issued_at} /></td>
            <td><Badge value={item.revoked_at ? "revoked" : "valid"} />{item.revoke_reason && <span className="mt-1 block max-w-48 text-xs text-muted">{item.revoke_reason}</span>}</td>
            <td className="min-w-52">
              <div className="flex flex-wrap items-start gap-2">
                {!item.revoked_at && <a className="btn btn-quiet btn-small" href={`/api/certificates/${item.id}`}>Download</a>}
                <ActionForm action={reissueCertificate} submit="Reissue" buttonClass="btn btn-quiet btn-small" className="grid gap-2" confirm="Replace it using the person's current name and the current design?">
                  <input type="hidden" name="id" value={item.id} />
                </ActionForm>
              </div>
              {!item.revoked_at && (
                <details className="mt-2">
                  <summary className="text-sm font-semibold text-danger">Revoke</summary>
                  <ActionForm action={revokeCertificate} submit="Revoke" buttonClass="btn btn-danger btn-small" className="mt-2 grid gap-2" confirm="Revoke this certificate? The verification page will show it as no longer valid.">
                    <input type="hidden" name="id" value={item.id} />
                    <label className="field">Reason<input className="input" name="reason" maxLength={300} required /></label>
                  </ActionForm>
                </details>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </TableCard>
  );
}

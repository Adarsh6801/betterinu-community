import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { LocalTime } from "@/components/local-time";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { PersonTags } from "@/components/person-tags";
import { changeUsers, makeResetLink, setAdmin } from "@/features/admin/actions";
import { type Certificate, certificateColumns, CertificateTable } from "@/features/admin/certificate-actions";
import { Back, TableCard } from "@/features/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Registration } from "@/lib/types";

export const metadata: Metadata = { title: "User" };

type Row = Registration & { schedules: { starts_at: string; sessions: { title: string } } };

export default async function UserPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireAdmin();
  const { id } = await params;
  const supabase = await createClient();
  const [profile, role, registrations, certificates, batches, memberships] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", id).maybeSingle(),
    supabase.from("registrations").select("*, schedules(starts_at, sessions(title))").eq("user_id", id).order("created_at", { ascending: false }),
    supabase.from("certificates").select(certificateColumns).eq("user_id", id).order("issued_at", { ascending: false }),
    supabase.from("batches").select("id, name").order("name"),
    supabase.from("batch_members").select("batch_id").eq("user_id", id),
  ]);
  if (!profile.data) notFound();
  const error = role.error ?? registrations.error ?? certificates.error;
  if (error) throw new Error(error.message);
  const user = profile.data as Profile;
  const joined = new Set((memberships.data ?? []).map((m) => m.batch_id));
  const mine = (batches.data ?? []).filter((b) => joined.has(b.id));
  const others = (batches.data ?? []).filter((b) => !joined.has(b.id));
  const isAdmin = Boolean(role.data);
  const rows = registrations.data as unknown as Row[];
  return (
    <>
      <Back href="/admin/users">Users</Back>
      <PageHeader title={user.full_name || user.email}><PersonTags admin={isAdmin} student={user.is_student} /> {user.email}</PageHeader>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
        <div className="grid items-start gap-6 md:grid-cols-2">
          <section className="panel">
            <h2 className="mb-4">Profile</h2>
            <dl className="grid grid-cols-2 gap-3 text-sm [&_dt]:text-muted">
              <div><dt>Audience</dt><dd className="capitalize">{user.audience ?? "Not given"}</dd></div>
              <div><dt>Phone</dt><dd>{user.phone ? <a className="link" href={`tel:${user.phone}`}>{user.phone}</a> : "Not given"}</dd></div>
              <div><dt>Time zone</dt><dd>{user.time_zone?.replace(/_/g, " ") ?? "Not known"}</dd></div>
              <div><dt>Joined</dt><dd><LocalTime iso={user.created_at} /></dd></div>
              {user.linkedin_url && <div><dt>LinkedIn</dt><dd><a className="link break-all" href={user.linkedin_url} target="_blank" rel="noreferrer nofollow">{user.linkedin_url}</a></dd></div>}
            </dl>
          </section>
          <section className="panel">
            <h2 className="mb-4">Student and batches</h2>
            <ActionForm action={changeUsers} submit={user.is_student ? "Remove Betterinu student" : "Mark as Betterinu student"} buttonClass="btn btn-quiet" className="grid gap-2">
              <input type="hidden" name="users" value={id} /><input type="hidden" name="change" value={user.is_student ? "not_student" : "student"} />
            </ActionForm>
            <ul className="mt-4 divide-y divide-line">{mine.map((batch) => (
              <li key={batch.id} className="flex items-center justify-between gap-3 py-2"><Link className="link text-sm" href={`/admin/batches/${batch.id}`}>{batch.name}</Link>
                <ActionForm action={changeUsers} submit="Remove" buttonClass="btn btn-quiet btn-small" className="grid gap-2">
                  <input type="hidden" name="users" value={id} /><input type="hidden" name="change" value="remove" /><input type="hidden" name="batch_id" value={batch.id} />
                </ActionForm></li>
            ))}</ul>
            {others.length > 0 && (
              <ActionForm key={mine.length} action={changeUsers} submit="Add" buttonClass="btn btn-quiet" className="mt-3 flex flex-wrap items-end gap-2">
                <input type="hidden" name="users" value={id} /><input type="hidden" name="change" value="add" />
                <label className="field">Add to batch<select className="input" name="batch_id" required defaultValue=""><option value="">Choose a batch</option>
                  {others.map((batch) => <option key={batch.id} value={batch.id}>{batch.name}</option>)}</select></label>
              </ActionForm>
            )}
            {!batches.data?.length && <p className="mt-3 text-sm text-muted">No batches yet. <Link className="link" href="/admin/batches">Create one</Link></p>}
          </section>
          <section className="panel">
            <h2 className="mb-4">Access</h2>
            {user.id === viewer.id ? <p className="text-sm text-muted">This is you. Another admin can change your access.</p> : (
              <div className="flex flex-wrap items-start gap-3">
                <ActionForm action={setAdmin} submit={isAdmin ? "Remove admin" : "Make admin"} buttonClass="btn btn-quiet" className="grid gap-2"
                  confirm={isAdmin ? `Remove admin access from ${user.email}?` : `Give ${user.email} full admin access?`}>
                  <input type="hidden" name="user_id" value={user.id} /><input type="hidden" name="admin" value={String(!isAdmin)} />
                </ActionForm>
                {!isAdmin && (
                  <ActionForm action={makeResetLink} submit="Password reset link" buttonClass="btn btn-quiet" className="grid gap-2" confirm={`Make a one-time password reset link for ${user.email}?`}>
                    <input type="hidden" name="user_id" value={user.id} />
                  </ActionForm>
                )}
              </div>
            )}
          </section>
        </div>
          <section>
            <h2 className="mb-3">Registrations</h2>
            {rows.length ? (
              <TableCard>
                <thead><tr><th>Session</th><th>Date</th><th>Status</th><th>Clicked Join</th></tr></thead>
                <tbody>{rows.map((row) => (
                  <tr key={row.id}><td><Link className="font-semibold text-brand hover:underline" href={`/admin/schedules/${row.schedule_id}`}>{row.schedules.sessions.title}</Link></td>
                    <td><LocalTime iso={row.schedules.starts_at} /></td><td><Badge value={row.status} /></td>
                    <td>{row.join_clicked_at ? <LocalTime iso={row.join_clicked_at} /> : <span className="text-muted">No</span>}</td></tr>
                ))}</tbody>
              </TableCard>
            ) : <Empty>This person has not registered for anything yet.</Empty>}
          </section>
          <section>
            <h2 className="mb-3">Certificates</h2>
            {certificates.data!.length ? <CertificateTable certificates={certificates.data as unknown as Certificate[]} /> : <Empty>No certificates yet.</Empty>}
          </section>
      </div>
    </>
  );
}

import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { PersonTags } from "@/components/person-tags";
import { deleteAccount } from "@/features/auth/actions";
import { ProfileForm } from "@/features/auth/profile-form";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const viewer = await requireUser("/profile");
  const supabase = await createClient();
  const { data: batches } = await supabase.from("batch_members").select("batches(name)").eq("user_id", viewer.id);
  const names = ((batches ?? []) as unknown as { batches: { name: string } }[]).map((row) => row.batches.name);
  return (
    <div className="mx-auto grid max-w-xl gap-6">
      <h1>Profile</h1>
      <section className="panel"><p className="text-sm text-muted">Signed in as {viewer.profile.email}</p>
        <p className="mb-5 mt-2 flex flex-wrap items-center gap-2 text-sm"><PersonTags admin={viewer.isAdmin} student={viewer.profile.is_student} />{names.length > 0 && <span>Batch: {names.join(", ")}</span>}</p>
        <ProfileForm profile={viewer.profile} submit="Save profile" /></section>
      <details className="panel">
        <summary className="font-semibold text-danger">Delete my account</summary>
        <p className="my-4 text-sm text-muted">This permanently removes your registrations, answers, files, certificates and discussion posts, including replies to your questions. It cannot be undone.</p>
        <ActionForm action={deleteAccount} submit="Delete permanently" buttonClass="btn btn-danger">
          <label className="field">Type DELETE to confirm<input className="input" name="confirm" autoComplete="off" required /></label>
        </ActionForm>
      </details>
    </div>
  );
}

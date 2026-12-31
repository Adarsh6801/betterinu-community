import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { updatePassword } from "@/features/auth/actions";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "New password" };

export default async function NewPassword() {
  await requireUser("/reset-password");
  return (
    <>
      <h1 className="mb-6 text-2xl sm:text-2xl">Choose a new password</h1>
      <ActionForm action={updatePassword} submit="Save password" buttonClass="btn w-full">
        <label className="field">New password<input className="input" type="password" name="password" autoComplete="new-password" minLength={8} required />
          <span className="hint">At least 8 characters.</span></label>
      </ActionForm>
    </>
  );
}

import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { requestPasswordReset } from "@/features/auth/actions";
import { emailsEnabled } from "@/features/emails/settings";

export const metadata: Metadata = { title: "Reset password" };

export default async function ResetPassword() {
  return (
    <>
      <h1 className="mb-6 text-2xl sm:text-2xl">Reset your password</h1>
      {(await emailsEnabled()) ? (
        <ActionForm action={requestPasswordReset} submit="Send reset link" buttonClass="btn w-full">
          <label className="field">Email<input className="input" type="email" name="email" autoComplete="email" required /></label>
        </ActionForm>
      ) : (
        <p>Call Betterinu on <a className="link" href="tel:+918138802562">+91 81388 02562</a> and ask for a password reset link. We will send you one privately.</p>
      )}
    </>
  );
}

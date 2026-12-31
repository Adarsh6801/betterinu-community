import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { signUp } from "@/features/auth/actions";
import { getViewer, safePath } from "@/lib/auth";

export const metadata: Metadata = { title: "Create account" };

export default async function SignUp({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safePath((await searchParams).next);
  if (await getViewer()) redirect(next);
  return (
    <>
      <h1 className="mb-6 text-2xl sm:text-2xl">Create your account</h1>
      <ActionForm action={signUp} submit="Create account" buttonClass="btn w-full">
        <input type="hidden" name="next" value={next} />
        <label className="field">Full name<input className="input" name="full_name" autoComplete="name" maxLength={100} required />
          <span className="hint">This is printed on your certificates.</span></label>
        <label className="field">Email<input className="input" type="email" name="email" autoComplete="email" required /></label>
        <label className="field">Phone number<input className="input" type="tel" name="phone" autoComplete="tel" placeholder="98765 43210" maxLength={40} required />
        <span className="hint">Only the Betterinu team can see this. Outside India, start with your country code.</span></label>
        <label className="field">Password<input className="input" type="password" name="password" autoComplete="new-password" minLength={8} required />
          <span className="hint">At least 8 characters.</span></label>
        <p className="hint">By creating an account you agree to the <Link className="link" href="/terms">terms</Link> and <Link className="link" href="/privacy">privacy notice</Link>.</p>
      </ActionForm>
      <p className="mt-5 text-sm">Already have an account? <Link className="link" href={`/sign-in?next=${encodeURIComponent(next)}`}>Sign in</Link></p>
    </>
  );
}

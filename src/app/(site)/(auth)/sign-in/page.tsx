import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { signIn } from "@/features/auth/actions";
import { getViewer, safePath } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safePath((await searchParams).next);
  if (await getViewer()) redirect(next);
  return (
    <>
      <h1 className="mb-6 text-2xl sm:text-2xl">Sign in</h1>
      <ActionForm action={signIn} submit="Sign in" buttonClass="btn w-full">
        <input type="hidden" name="next" value={next} />
        <label className="field">Email<input className="input" type="email" name="email" autoComplete="email" required /></label>
        <label className="field">Password<input className="input" type="password" name="password" autoComplete="current-password" required /></label>
      </ActionForm>
      <p className="mt-5 flex justify-between text-sm">
        <Link className="link" href={`/sign-up?next=${encodeURIComponent(next)}`}>Create an account</Link>
        <Link className="link" href="/reset-password">Forgot password?</Link>
      </p>
    </>
  );
}

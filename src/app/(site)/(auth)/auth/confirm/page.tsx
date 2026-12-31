import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { confirmLink } from "@/features/auth/actions";
import { safePath } from "@/lib/auth";

export const metadata: Metadata = { title: "Confirm", robots: { index: false }, referrer: "no-referrer" };

export default async function Confirm({ searchParams }: { searchParams: Promise<{ token_hash?: string; type?: string; next?: string }> }) {
  const { token_hash = "", type, next } = await searchParams;
  const reset = type === "recovery";
  return (
    <>
      <h1 className="mb-3 text-2xl sm:text-2xl">{reset ? "Reset your password" : "Confirm your email"}</h1>
      <p className="mb-6 text-muted">{reset ? "Continue to choose a new password." : "One last step to finish creating your account."}</p>
      <ActionForm action={confirmLink} submit={reset ? "Continue" : "Confirm my email"} buttonClass="btn w-full">
        <input type="hidden" name="token_hash" value={token_hash} />
        <input type="hidden" name="type" value={reset ? "recovery" : "signup"} />
        <input type="hidden" name="next" value={safePath(next)} />
      </ActionForm>
      <p className="mt-5 text-sm"><Link className="link" href={reset ? "/reset-password" : "/sign-in"}>{reset ? "Request a new link" : "Go to sign in"}</Link></p>
    </>
  );
}

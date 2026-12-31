import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { adminSignIn } from "@/features/auth/actions";
import { getViewer } from "@/lib/auth";

export const metadata: Metadata = { title: { absolute: "Sign in | Betterinu Admin" }, robots: { index: false } };

export default async function AdminLogin() {
  if ((await getViewer())?.isAdmin) redirect("/admin");
  return (
    <main className="admin grid min-h-dvh place-items-center bg-deep px-4 py-10">
      <div className="w-full max-w-sm">
        <p className="mb-6 text-center font-display text-3xl text-white"><span className="mark">Betterinu</span> Admin</p>
        <div className="rounded-xl bg-white p-7">
          <h1 className="mb-5">Admin sign in</h1>
          <ActionForm action={adminSignIn} submit="Sign in" buttonClass="btn w-full">
            <label className="field">Email<input className="input" type="email" name="email" autoComplete="email" required /></label>
            <label className="field">Password<input className="input" type="password" name="password" autoComplete="current-password" required /></label>
          </ActionForm>
        </div>
        <p className="mt-5 flex justify-between text-sm text-white/75">
          <Link href="/" className="hover:text-white">Back to website</Link><Link href="/reset-password" className="hover:text-white">Forgot password?</Link>
        </p>
      </div>
    </main>
  );
}

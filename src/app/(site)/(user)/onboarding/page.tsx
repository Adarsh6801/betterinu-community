import type { Metadata } from "next";
import { ProfileForm } from "@/features/auth/profile-form";
import { requireUser, safePath } from "@/lib/auth";

export const metadata: Metadata = { title: "Your details" };

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safePath((await searchParams).next, "/sessions");
  const viewer = await requireUser(`/onboarding?next=${encodeURIComponent(next)}`);
  return (
    <div className="panel mx-auto max-w-md">
      <h1 className="text-2xl">A few details first</h1>
      <p className="mb-6 mt-2 text-muted">You only need to do this once.</p>
      <ProfileForm profile={viewer.profile} next={next} submit="Continue" />
    </div>
  );
}

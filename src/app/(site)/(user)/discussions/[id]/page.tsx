import type { Metadata } from "next";
import Link from "next/link";
import { Thread } from "@/features/discussions/thread";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Post" };

export default async function DiscussionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireUser(`/discussions/${id}`);
  return (
    <div className="mx-auto max-w-4xl">
      <Link href="/discussions" className="mb-3 inline-block text-sm font-semibold text-brand hover:underline"><span aria-hidden>← </span>Discuss</Link>
      <Thread id={id} viewer={{ id: viewer.id, isAdmin: viewer.isAdmin }} base="/discussions" />
    </div>
  );
}

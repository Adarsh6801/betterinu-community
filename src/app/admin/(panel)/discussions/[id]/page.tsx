import type { Metadata } from "next";
import { Back } from "@/features/admin/ui";
import { Thread } from "@/features/discussions/thread";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Discussion" };

export default async function AdminDiscussion({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireAdmin();
  return (
    <div className="max-w-3xl">
      <Back href="/admin/discussions">Discussions</Back>
      <Thread id={(await params).id} viewer={{ id: viewer.id, isAdmin: true }} base="/admin/discussions" />
    </div>
  );
}

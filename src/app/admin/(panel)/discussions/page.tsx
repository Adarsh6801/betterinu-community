import type { Metadata } from "next";
import { PageHeader } from "@/components/ui";
import type { Query } from "@/features/admin/ui";
import { DiscussionList } from "@/features/discussions/list";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Discussions" };

export default async function AdminDiscussions({ searchParams }: { searchParams: Promise<Query> }) {
  await requireAdmin();
  return (
    <>
      <PageHeader title="Discussions">Posts from your community. Doubts wait here until an admin answers. Any admin can answer, and the answer shows the Betterinu team tag.</PageHeader>
      <DiscussionList query={await searchParams} />
    </>
  );
}

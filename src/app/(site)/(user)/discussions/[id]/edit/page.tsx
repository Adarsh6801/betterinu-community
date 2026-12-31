import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PostForm } from "@/features/discussions/post-form";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Edit post" };

export default async function EditPost({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireUser(`/discussions/${id}/edit`);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: post }, sessions] = await Promise.all([
    supabase.from("discussions").select("*, sessions(id, title)").eq("id", id).eq("author_id", viewer.id).maybeSingle(),
    supabase.from("sessions").select("id, title").eq("status", "published").order("title"),
  ]);
  if (!post) notFound();
  // A session hidden since then stays in the list, so saving does not remove it.
  const options = [...(sessions.data ?? [])];
  if (post.sessions && !options.some((item) => item.id === post.session_id)) options.push(post.sessions);
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-7">Edit post</h1>
      <PostForm postId={id} sessions={options} initial={{ title: post.title ?? "", body: post.body, tags: post.tags.join(", "), session: post.session_id ?? "", category: post.category }} />
    </div>
  );
}

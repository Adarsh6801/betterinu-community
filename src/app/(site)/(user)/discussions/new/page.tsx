import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isCategory } from "@/features/discussions/categories";
import { PostForm } from "@/features/discussions/post-form";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New post" };

export default async function NewPost({ searchParams }: { searchParams: Promise<{ category?: string; session?: string }> }) {
  const { category, session } = await searchParams;
  const kept = new URLSearchParams();
  if (isCategory(category)) kept.set("category", category);
  if (session && /^[0-9a-f-]{36}$/.test(session)) kept.set("session", session);
  const here = `/discussions/new${kept.size ? `?${kept}` : ""}`;
  const viewer = await requireUser(here);
  if (!viewer.profile.full_name.trim()) redirect(`/onboarding?next=${encodeURIComponent(here)}`);
  const supabase = await createClient();
  const { data } = await supabase.from("sessions").select("id, title").eq("status", "published").order("title");
  const about = data?.some((item) => item.id === session) ? session! : "";
  return (
    <div className="mx-auto max-w-3xl">
      <h1>New post</h1>
      <p className="mb-7 mt-2 text-muted">Everyone who is signed in can read it. Please leave out private details.</p>
      <PostForm sessions={data ?? []} initial={{ title: "", body: "", tags: "", session: about, category: isCategory(category) ? category : about ? "doubts" : "general" }} />
    </div>
  );
}

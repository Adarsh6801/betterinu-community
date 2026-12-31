import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PostView } from "./post-view";
import { getReplies, myVotes, postColumns, toPosts, type PostRow } from "./queries";

/** One post with its comments, on the website and in the admin panel. */
export async function Thread({ id, viewer, base }: { id: string; viewer: { id: string; isAdmin: boolean }; base: string }) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const [{ data, error }, replies, votes] = await Promise.all([
    supabase.from("discussions").select(postColumns).eq("id", id).maybeSingle(), getReplies(id), myVotes("discussion_id", [id]),
  ]);
  if (error) throw new Error(error.message);
  if (!data) notFound();
  const [post] = await toPosts([data as unknown as PostRow]);
  return <PostView key={id} post={post} myVote={votes.get(id) ?? 0} initialReplies={replies} viewer={viewer} base={base} />;
}

import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Category } from "./categories";

export type Person = { id: string; full_name: string; is_admin: boolean; is_student: boolean };
type Row = {
  id: string; author_id: string; title: string | null; body: string; category: Category; tags: string[]; session_id: string | null;
  resolved: boolean; needs_reply: boolean; pinned: boolean; score: number; view_count: number;
  created_at: string; edited_at: string | null; last_activity_at: string; sessions: { title: string; slug: string; status: string } | null;
};
export type PostRow = Row & { discussion_replies: { count: number }[] };
export type Post = Row & { author: Person | null; replyCount: number };
export type Vote = -1 | 0 | 1;
export type Reply = { id: string; parent_id: string | null; author_id: string; author: Person | null; mention: string | null; body: string; created_at: string; score: number; myVote: Vote };

export const postColumns = "*, sessions(title, slug, status), discussion_replies(count)";

/** Names and tags of the people who wrote these posts. */
export async function getPeople(ids: (string | null)[]) {
  const wanted = [...new Set(ids.filter(Boolean))];
  if (!wanted.length) return {};
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("discussion_people", { p_users: wanted });
  if (error) throw new Error(error.message);
  return Object.fromEntries((data as Person[]).map((person) => [person.id, person])) as Record<string, Person>;
}

/** The signed-in person's own votes. Other people's votes are not readable. */
export async function myVotes(column: "discussion_id" | "reply_id", ids: string[]) {
  if (!ids.length) return new Map<string, Vote>();
  const supabase = await createClient();
  const { data, error } = await supabase.from("discussion_votes").select("discussion_id, reply_id, value").in(column, ids);
  if (error) throw new Error(error.message);
  return new Map(data.map((row) => [row[column] as string, row.value as Vote]));
}

export async function toPosts(rows: PostRow[]): Promise<Post[]> {
  const people = await getPeople(rows.map((row) => row.author_id));
  return rows.map(({ discussion_replies, ...row }) => ({ ...row, author: people[row.author_id] ?? null, replyCount: discussion_replies[0]?.count ?? 0 }));
}

/** The newest posts, for the home page. */
export async function latestPosts(count: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("discussions").select(postColumns).order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(count);
  if (error) throw new Error(error.message);
  return toPosts(data as unknown as PostRow[]);
}

/** Every comment on a post, oldest first. */
export async function getReplies(discussionId: string): Promise<Reply[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("discussion_replies").select("*").eq("discussion_id", discussionId).order("created_at").limit(500);
  if (error) throw new Error(error.message);
  const rows = data as (Omit<Reply, "author" | "myVote" | "mention"> & { mentions: string | null })[];
  // Votes are looked up in small groups, because every id is part of the address of the request.
  const groups = Array.from({ length: Math.ceil(rows.length / 100) }, (_, i) => rows.slice(i * 100, (i + 1) * 100).map((row) => row.id));
  const [people, ...votes] = await Promise.all([getPeople(rows.flatMap((row) => [row.author_id, row.mentions])), ...groups.map((ids) => myVotes("reply_id", ids))]);
  const mine = new Map(votes.flatMap((group) => [...group]));
  return rows.map(({ mentions, ...row }) => ({
    ...row, author: people[row.author_id] ?? null, myVote: mine.get(row.id) ?? 0, mention: mentions && (people[mentions]?.full_name ?? null),
  }));
}

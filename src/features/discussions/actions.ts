"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { friendlyError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import { categoryNames, parseTags, type Category } from "./categories";
import { getReplies, type Reply, type Vote } from "./queries";

type Result = { error?: string; id?: string };

const id = z.uuid();
const postInput = z.object({
  title: z.string().trim().min(5, "Write a title of at least 5 characters.").max(150, "Use a title of 150 characters or fewer."),
  body: z.string().trim().min(1, "Write something first.").max(20_000, "Use 20,000 characters or fewer."),
  category: z.enum(categoryNames as [Category, ...Category[]], "Choose a category."),
  session: id.nullable(),
  tags: z.array(z.string().regex(/^[a-z0-9][a-z0-9+#.-]{0,23}$/, "Tags can use English letters, numbers and + # . - and have up to 24 characters.")).max(5, "Use up to 5 tags."),
});
export type PostInput = { title: string; body: string; category: string; session: string; tags: string };

/** Runs one discussion action as the signed-in person. The database decides whether they may do it. */
async function run(name: string, args: Record<string, unknown>, refresh = true): Promise<Result> {
  await requireUser("/discussions");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(name, args);
  if (error) return { error: friendlyError(error) };
  if (refresh) revalidatePath("/", "layout");
  return typeof data === "string" ? { id: data } : {};
}

/** Creates a post, or saves changes to one when `postId` is given. */
export async function savePost(postId: string | null, form: PostInput): Promise<Result> {
  const input = postInput.safeParse({ ...form, session: form.session || null, tags: parseTags(form.tags) });
  if (!input.success) return { error: input.error.issues[0].message };
  const { title, body, category, session, tags } = input.data;
  const values = { p_title: title, p_body: body, p_session: session, p_category: category, p_tags: tags };
  if (!postId) return run("start_discussion", values);
  const { error } = await run("edit_discussion", { p_discussion: postId, ...values });
  return error ? { error } : { id: postId };
}

export async function postReply(discussion: string, text: string, parent: string | null, mention: string | null): Promise<Result> {
  const input = z.object({
    discussion: id, text: z.string().trim().min(1, "Write something first.").max(5000, "Use 5000 characters or fewer."), parent: id.nullable(), mention: id.nullable(),
  }).safeParse({ discussion, text, parent, mention });
  if (!input.success) return { error: input.error.issues[0].message };
  return run("reply_to_discussion", { p_discussion: input.data.discussion, p_body: input.data.text, p_mentions: input.data.mention, p_parent: input.data.parent });
}

export async function loadReplies(discussion: string): Promise<Reply[]> {
  await requireUser("/discussions");
  return getReplies(id.parse(discussion));
}

export async function castVote(target: { discussion?: string; reply?: string }, value: Vote) {
  return run("vote", { p_discussion: target.discussion ?? null, p_reply: target.reply ?? null, p_value: value }, false);
}

export async function countView(discussion: string) {
  return run("view_discussion", { p_discussion: discussion }, false);
}

export async function setResolved(discussion: string, resolved: boolean) {
  return run("resolve_discussion", { p_discussion: discussion, p_resolved: resolved });
}

export async function setPinned(discussion: string, pinned: boolean) {
  return run("admin_pin_discussion", { p_discussion: discussion, p_pinned: pinned });
}

export async function deleteDiscussion(discussion: string) {
  return run("delete_discussion", { p_discussion: discussion });
}

export async function deleteReply(reply: string) {
  return run("delete_reply", { p_reply: reply });
}

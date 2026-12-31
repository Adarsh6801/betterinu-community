"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { CopyButton } from "@/components/copy-button";
import { TimeAgo } from "@/components/local-time";
import { Markdown } from "@/components/markdown";
import { PersonTags } from "@/components/person-tags";
import { Badge } from "@/components/ui";
import { countView, deleteDiscussion, deleteReply, loadReplies, postReply, setPinned, setResolved } from "./actions";
import { categories, excerpt } from "./categories";
import { Composer } from "./composer";
import { CommentIcon, EyeIcon, PinIcon } from "./icons";
import { TagLink } from "./post-row";
import type { Person, Post, Reply, Vote } from "./queries";
import { VoteButtons } from "./vote";

const textButton = "min-h-9 rounded-full px-3 text-sm font-semibold hover:bg-brand-soft";
const menuItem = "block w-full whitespace-nowrap px-4 py-2 text-left text-sm hover:bg-brand-soft";
const orders = { best: "Best", newest: "Newest", oldest: "Oldest" } as const;
const nameOf = (item: { author: Person | null }) => item.author?.full_name ?? "Someone";

function Menu({ children }: { children: ReactNode }) {
  return (
    <details className="relative shrink-0" onClick={(event) => { if ((event.target as HTMLElement).closest("[data-close]")) event.currentTarget.open = false; }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}
      onKeyDown={(event) => { if (event.key === "Escape") event.currentTarget.open = false; }}>
      <summary aria-label="More options" className="grid size-9 list-none place-items-center rounded-full hover:bg-brand-soft [&::-webkit-details-marker]:hidden">
        <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="currentColor"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>
      </summary>
      <div className="absolute right-0 top-10 z-10 rounded-lg border border-line bg-white py-1.5 shadow-lg">{children}</div>
    </details>
  );
}

/** A post with its comments. `base` keeps links inside the website or the admin panel. */
export function PostView({ post, myVote, initialReplies, viewer, base }: { post: Post; myVote: Vote; initialReplies: Reply[]; viewer: { id: string; isAdmin: boolean }; base: string }) {
  const router = useRouter();
  const [replies, setReplies] = useState(initialReplies);
  const [order, setOrder] = useState<keyof typeof orders>("best");
  // The comment or reply that the open reply box answers.
  const [replyTo, setReplyTo] = useState<Reply | null>(null);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const mine = post.author_id === viewer.id;
  const inAdmin = base.startsWith("/admin");
  useEffect(() => { countView(post.id).catch(() => {}); }, [post.id]);

  const comments = useMemo(() => {
    const top = replies.filter((reply) => !reply.parent_id);
    // Replies arrive oldest first, and stay that way under each comment.
    if (order === "newest") return top.reverse();
    return order === "best" ? top.sort((a, b) => b.score - a.score) : top;
  }, [replies, order]);
  const refresh = async () => setReplies(await loadReplies(post.id));
  /** Runs a menu action and shows its problem, if any. */
  const act = (action: () => Promise<{ error?: string }>, after?: () => void | Promise<void>, question?: string) => {
    if (question && !window.confirm(question)) return;
    start(async () => {
      try {
        const result = await action();
        setError(result.error);
        if (!result.error) await after?.();
      } catch { setError("Something went wrong. Please try again."); }
    });
  };
  const send = async (text: string, parent: string | null, mention: string | null) => {
    const result = await postReply(post.id, text, parent, mention);
    if (!result.error) await refresh();
    return result.error;
  };
  const who = (item: { author_id: string; author: Person | null }) => (
    <>
      {inAdmin ? <Link href={`/admin/users/${item.author_id}`} className="font-semibold hover:underline">{nameOf(item)}</Link> : <span className="font-semibold">{nameOf(item)}</span>}
      <PersonTags admin={item.author?.is_admin} student={item.author?.is_student} />
      {item !== post && item.author_id === post.author_id && <span className="rounded-md border border-control px-1.5 text-xs font-semibold text-muted">Author</span>}
    </>
  );

  function comment(reply: Reply, children: Reply[]) {
    const parent = reply.parent_id ?? reply.id;
    return (
      <div className="flex gap-3" data-comment>
        <Avatar id={reply.author_id} name={nameOf(reply)} small />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-sm">{who(reply)}<span className="text-xs text-muted"><TimeAgo iso={reply.created_at} /></span></p>
          {reply.mention && <p className="mt-1.5 text-sm font-semibold text-brand">@{reply.mention}</p>}
          <div className="mt-1.5"><Markdown text={reply.body} /></div>
          <div className="mt-2 flex items-center gap-1">
            <VoteButtons target={{ reply: reply.id }} score={reply.score} myVote={reply.myVote} />
            <button type="button" className={textButton} aria-label={`Reply to ${nameOf(reply)}`} onClick={() => setReplyTo(reply)}>Reply</button>
            {(viewer.isAdmin || (reply.author_id === viewer.id && children.every((child) => child.author_id === viewer.id))) && (
              <button type="button" className={`${textButton} text-danger`} disabled={pending} onClick={() => act(() => deleteReply(reply.id), refresh, children.length ? "Delete this comment and its replies?" : "Delete this comment?")}>Delete</button>
            )}
          </div>
          {replyTo?.id === reply.id && (
            <div className="mt-3"><Composer key={reply.id} autoFocus submit="Post reply" label={`Reply to ${nameOf(reply)}`} onCancel={() => setReplyTo(null)}
              send={(text) => send(text, parent, reply.parent_id && reply.author_id !== viewer.id ? reply.author_id : null)} /></div>
          )}
          {children.length > 0 && <ol className="mt-5 grid gap-5 border-l-2 border-line pl-4 sm:pl-5">{children.map((child) => <li key={child.id}>{comment(child, [])}</li>)}</ol>}
        </div>
      </div>
    );
  }

  return (
    <div aria-busy={pending}>
      <article className="rounded-2xl border border-line bg-white p-5 sm:p-8">
        <div className="flex items-start gap-3">
          <h1 className="min-w-0 flex-1 text-2xl leading-tight wrap-anywhere sm:text-3xl">{post.title ?? excerpt(post.body, 90)}</h1>
          <Menu>
            <CopyButton path={`/discussions/${post.id}`} label="Copy link" className={menuItem} />
            {mine && <Link href={`/discussions/${post.id}/edit`} className={menuItem}>Edit post</Link>}
            {viewer.isAdmin && <button type="button" data-close className={menuItem} onClick={() => act(() => setPinned(post.id, !post.pinned))}>{post.pinned ? "Unpin post" : "Pin post"}</button>}
            {(mine || viewer.isAdmin) && <button type="button" data-close className={menuItem} onClick={() => act(() => setResolved(post.id, !post.resolved))}>{post.resolved ? "Open again" : "Mark as resolved"}</button>}
            {(viewer.isAdmin || (mine && replies.every((reply) => reply.author_id === viewer.id))) && (
              <button type="button" data-close className={`${menuItem} text-danger`} onClick={() => act(() => deleteDiscussion(post.id), () => router.push(base), "Delete this post and all its comments? This cannot be undone.")}>Delete post</button>
            )}
          </Menu>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <Avatar id={post.author_id} name={nameOf(post)} />
          <div className="text-sm">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">{who(post)}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted"><TimeAgo iso={post.created_at} />{post.edited_at && <span>Edited</span>}
              <span className="inline-flex items-center gap-1.5"><EyeIcon />{post.view_count} {post.view_count === 1 ? "view" : "views"}</span>
              {post.pinned && <span className="inline-flex items-center gap-1 font-semibold text-brand"><PinIcon />Pinned</span>}
              {post.resolved ? <Badge value="resolved" /> : post.needs_reply && <Badge value="waiting" />}</p>
          </div>
        </div>
        <div className="mt-6 text-[1.05rem]"><Markdown text={post.body} /></div>
        {post.sessions && (
          <p className="mt-6 text-sm text-muted">About the session {post.sessions.status === "published" ? <Link className="link" href={`/sessions/${post.sessions.slug}`}>{post.sessions.title}</Link> : post.sessions.title}</p>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line pt-5">
          <VoteButtons target={{ discussion: post.id }} score={post.score} myVote={myVote} />
          <a href="#comments" className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink"><CommentIcon />{replies.length} {replies.length === 1 ? "comment" : "comments"}</a>
          <span className="flex flex-wrap gap-1.5">
            <Link href={`/discussions?category=${post.category}`} className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand-dark hover:underline">{categories[post.category].name}</Link>
            {post.tags.map((tag) => <TagLink key={tag} tag={tag} />)}
          </span>
        </div>
      </article>
      {error && <p role="alert" className="notice notice-error mt-4">{error}</p>}
      <section id="comments" className="mt-5 scroll-mt-20 rounded-2xl border border-line bg-white p-5 sm:p-8" aria-labelledby="comments-title">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 id="comments-title">Comments ({replies.length})</h2>
          <div role="group" aria-label="Sort comments" className="flex gap-1 text-sm font-semibold">
            {(Object.keys(orders) as (keyof typeof orders)[]).map((key) => (
              <button key={key} type="button" aria-pressed={order === key} onClick={() => setOrder(key)} className={`rounded-full px-3 py-1.5 ${order === key ? "bg-brand-soft text-brand-dark" : "text-muted hover:text-ink"}`}>{orders[key]}</button>
            ))}
          </div>
        </div>
        <Composer submit="Comment" label="Write a comment" send={(text) => send(text, null, null)} />
        {comments.length > 0
          ? <ol className="mt-7 divide-y divide-line border-t border-line">{comments.map((item) => <li key={item.id} className="py-6">{comment(item, replies.filter((reply) => reply.parent_id === item.id))}</li>)}</ol>
          : <p className="mt-6 text-center text-muted">No comments yet. Start the conversation.</p>}
      </section>
    </div>
  );
}

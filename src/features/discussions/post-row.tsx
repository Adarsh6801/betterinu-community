import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { TimeAgo } from "@/components/local-time";
import { PersonTags } from "@/components/person-tags";
import { Badge } from "@/components/ui";
import { categories, excerpt } from "./categories";
import { CommentIcon, EyeIcon, PinIcon, UpIcon } from "./icons";
import type { Post } from "./queries";

export const TagLink = ({ tag }: { tag: string }) => (
  <Link href={`/discussions?tag=${encodeURIComponent(tag)}`} className="relative z-1 rounded-full bg-[#e8eeea] px-2.5 py-0.5 text-xs font-medium text-ink hover:bg-brand-soft hover:text-brand">{tag}</Link>
);

/** One line of the feed. */
export function PostRow({ post }: { post: Post }) {
  const name = post.author?.full_name ?? "Someone";
  const number = (icon: React.ReactNode, value: number, label: string) => <span className="inline-flex items-center gap-1.5" title={label}>{icon}<span className="tabular-nums">{value}</span><span className="sr-only">{label}</span></span>;
  return (
    <article className="relative flex gap-4 px-4 py-5 transition-colors hover:bg-canvas sm:px-6">
      <Avatar id={post.author_id} name={name} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
          <span className="font-semibold text-ink">{name}</span><PersonTags admin={post.author?.is_admin} student={post.author?.is_student} />
          <TimeAgo iso={post.created_at} />
          {post.pinned && <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand"><PinIcon />Pinned</span>}
          {post.resolved ? <Badge value="resolved" /> : post.needs_reply && <Badge value="waiting" />}
        </p>
        <h3 className="mt-1.5 text-lg leading-snug wrap-anywhere"><Link href={`/discussions/${post.id}`} className="after:absolute after:inset-0">{post.title ?? excerpt(post.body, 90)}</Link></h3>
        {post.title !== post.body && <p className="mt-1 line-clamp-2 text-muted wrap-anywhere">{excerpt(post.body)}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
          {number(<UpIcon />, post.score, "votes")}{number(<EyeIcon />, post.view_count, "views")}{number(<CommentIcon />, post.replyCount, "comments")}
          <span className="flex flex-wrap gap-1.5">
            <Link href={`/discussions?category=${post.category}`} className="relative z-1 rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand-dark hover:underline">{categories[post.category].name}</Link>
            {post.tags.map((tag) => <TagLink key={tag} tag={tag} />)}
          </span>
        </div>
      </div>
    </article>
  );
}

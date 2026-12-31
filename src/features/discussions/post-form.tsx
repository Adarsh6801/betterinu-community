"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { savePost, type PostInput } from "./actions";
import { categories, categoryNames } from "./categories";
import { MarkdownEditor } from "./editor";

/** Writes a new post, or edits one when `postId` is given. */
export function PostForm({ postId = null, initial, sessions }: { postId?: string | null; initial: PostInput; sessions: { id: string; title: string }[] }) {
  const router = useRouter();
  const [post, setPost] = useState(initial);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const set = (change: Partial<PostInput>) => setPost((old) => ({ ...old, ...change }));
  return (
    <form className="grid gap-5" onSubmit={(event) => {
      event.preventDefault();
      start(async () => {
        const result = await savePost(postId, post).catch(() => ({ error: "Something went wrong. Please try again.", id: undefined }));
        setError(result.error);
        if (result.id) router.push(`/discussions/${result.id}`);
      });
    }}>
      <label className="field">Title<input className="input min-h-12 sm:text-lg" value={post.title} minLength={5} maxLength={150} required placeholder="What is your post about?" onChange={(e) => set({ title: e.target.value })} /></label>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Category</legend>
        <div className="flex flex-wrap gap-2">
          {categoryNames.map((name) => (
            <label key={name} className="cursor-pointer rounded-full border border-control bg-white px-4 py-2 text-sm font-semibold hover:bg-brand-soft has-checked:border-brand has-checked:bg-brand has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-mark">
              <input type="radio" name="category" className="sr-only" checked={post.category === name} onChange={() => set({ category: name })} />{categories[name].name}</label>
          ))}
        </div>
        <p className="hint mt-2">{categories[post.category as keyof typeof categories]?.about}</p>
      </fieldset>
      <MarkdownEditor label="Your post" value={post.body} onChange={(body) => set({ body })} rows={10} maxLength={20_000} />
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="field">Tags (optional)<input className="input" value={post.tags} maxLength={150} placeholder="javascript, react, resume" onChange={(e) => set({ tags: e.target.value })} /><span className="hint">Up to 5, separated by commas.</span></label>
        <label className="field content-start">Related session (optional)
          <select className="input" value={post.session} onChange={(e) => set({ session: e.target.value })}>
            <option value="">None</option>{sessions.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select></label>
      </div>
      {error && <p role="alert" className="notice notice-error">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn" disabled={pending || !post.body.trim()}>{pending ? "Please wait…" : postId ? "Save changes" : "Publish post"}</button>
        <button type="button" className="btn btn-quiet" onClick={() => router.back()}>Cancel</button>
      </div>
    </form>
  );
}

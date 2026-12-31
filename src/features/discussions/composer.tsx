"use client";

import { useState, useTransition } from "react";
import { MarkdownEditor } from "./editor";

type Props = { label: string; submit: string; autoFocus?: boolean; onCancel?: () => void; /** Returns a message when it could not be posted. */ send: (text: string) => Promise<string | undefined> };

export function Composer({ label, submit, autoFocus, onCancel, send }: Props) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <form className="grid gap-3" onSubmit={(event) => {
      event.preventDefault();
      start(async () => {
        const problem = await send(text).catch(() => "Something went wrong. Please try again.");
        setError(problem);
        if (!problem) { setText(""); onCancel?.(); }
      });
    }}>
      <MarkdownEditor label={label} value={text} onChange={setText} rows={3} maxLength={5000} autoFocus={autoFocus} />
      {error && <p role="alert" className="notice notice-error">{error}</p>}
      <div className="flex justify-end gap-2">
        {onCancel && <button type="button" className="min-h-10 rounded-full px-4 text-sm font-semibold hover:bg-brand-soft" onClick={onCancel}>Cancel</button>}
        <button className="min-h-10 rounded-full bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-dark disabled:bg-line disabled:text-muted" disabled={pending || !text.trim()}>{pending ? "Posting…" : submit}</button>
      </div>
    </form>
  );
}

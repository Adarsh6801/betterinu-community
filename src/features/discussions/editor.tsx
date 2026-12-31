"use client";

import { useRef, useState } from "react";
import { Markdown } from "@/components/markdown";

const tools: [label: string, sign: string, before: string, after: string, sample: string][] = [
  ["Bold", "B", "**", "**", "bold text"], ["Italic", "I", "*", "*", "italic text"], ["Code", "<>", "`", "`", "code"],
  ["Code block", "{ }", "```js\n", "\n```", "// your code"], ["Link", "Link", "[", "](https://)", "link text"], ["List", "List", "- ", "", "item"],
];

/** A text box for Markdown with shortcuts and a preview. */
export function MarkdownEditor({ label, value, onChange, rows, maxLength, autoFocus }: { label: string; value: string; onChange: (text: string) => void; rows: number; maxLength: number; autoFocus?: boolean }) {
  const [preview, setPreview] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  function insert([name, , before, after, sample]: (typeof tools)[number]) {
    const area = box.current!;
    const { selectionStart: from, selectionEnd: to } = area;
    const chosen = value.slice(from, to) || sample;
    // Blocks and lists have to start on their own line.
    const start = (name === "Code block" || name === "List") && from > 0 && value[from - 1] !== "\n" ? `\n${before}` : before;
    onChange(value.slice(0, from) + start + chosen + after + value.slice(to));
    requestAnimationFrame(() => { area.focus(); area.setSelectionRange(from + start.length, from + start.length + chosen.length); });
  }
  const tab = (text: string, on: boolean) => (
    <button type="button" aria-pressed={preview === on} onClick={() => setPreview(on)} className={`min-h-10 px-3 text-sm font-semibold ${preview === on ? "text-ink shadow-[inset_0_-2px_var(--color-mark)]" : "text-muted hover:text-ink"}`}>{text}</button>
  );
  return (
    <div className="overflow-hidden rounded-xl border border-control bg-white focus-within:border-brand">
      <div className="flex flex-wrap items-center border-b border-line bg-canvas px-1">
        {tab("Write", false)}{tab("Preview", true)}
        <span className="flex-1" />
        {!preview && tools.map((tool) => (
          <button key={tool[0]} type="button" aria-label={tool[0]} title={tool[0]} onClick={() => insert(tool)}
            className={`min-h-9 min-w-9 rounded-lg px-2 text-xs font-semibold text-muted hover:bg-brand-soft hover:text-ink ${tool[0] === "Italic" ? "italic" : ""}`}>{tool[1]}</button>
        ))}
      </div>
      {preview
        ? <div className="min-h-28 p-4">{value.trim() ? <Markdown text={value} /> : <p className="text-muted">Nothing to preview yet.</p>}</div>
        : <textarea ref={box} aria-label={label} placeholder={label} rows={rows} maxLength={maxLength} value={value} autoFocus={autoFocus} onChange={(event) => onChange(event.target.value)}
          className="block max-h-[70vh] w-full resize-y bg-transparent p-4 text-base leading-relaxed outline-none [field-sizing:content] placeholder:text-muted" style={{ minHeight: `${rows * 1.625 + 2}rem` }} />}
    </div>
  );
}

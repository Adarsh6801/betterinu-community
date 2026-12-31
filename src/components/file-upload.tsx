"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/browser";

type Props = {
  name: string; label: string; bucket: string; accept: string; maxMb: number; folder?: string;
  initial?: string | null; hint?: string; onChange?: (path: string | null, preview: string | null) => void;
};

const types: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", pdf: "application/pdf", txt: "text/plain",
  csv: "text/csv", zip: "application/zip", json: "application/json", ipynb: "application/x-ipynb+json",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** Uploads straight to Supabase and puts the saved path in a hidden field. */
export function FileUpload({ name, label, bucket, accept, maxMb, folder, initial = null, hint, onChange }: Props) {
  const [path, setPath] = useState<string | null>(initial);
  const [fileName, setFileName] = useState<string | null>(initial ? "Current file" : null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!accept.split(",").includes(`.${extension}`)) return setMessage(`Choose one of these file types: ${accept.replaceAll(",", " ")}`);
    if (file.size > maxMb * 1024 * 1024) return setMessage(`Choose a file smaller than ${maxMb} MB.`);
    setBusy(true);
    setMessage(null);
    const target = `${folder ? `${folder}/` : ""}${crypto.randomUUID()}.${extension}`;
    const { error } = await createClient().storage.from(bucket)
      .upload(target, new Blob([file], { type: types[extension] }), { contentType: types[extension] });
    setBusy(false);
    if (error) return setMessage("The file could not be uploaded. Please try again.");
    setPath(target);
    setFileName(file.name);
    onChange?.(target, file.type.startsWith("image/") ? URL.createObjectURL(file) : null);
  }

  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <input type="hidden" name={name} value={path ?? ""} />
      <input id={name} type="file" accept={accept} disabled={busy} className="input"
        onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); }} />
      {hint && <span className="hint">{hint}</span>}
      <span aria-live="polite" className="hint">
        {busy ? "Uploading…" : fileName && (
          <>Saved: {fileName}{" "}
            <button type="button" className="link" onClick={() => { setPath(null); setFileName(null); onChange?.(null, null); }}>Remove</button>
          </>
        )}
      </span>
      {message && <span role="alert" className="notice notice-error">{message}</span>}
    </div>
  );
}

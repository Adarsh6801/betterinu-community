"use client";

import { useState } from "react";

/** Copies a link. A path is turned into a full address. */
export function CopyButton({ path, label, className }: { path: string; label: string; className: string }) {
  const [message, setMessage] = useState<string | null>(null);
  async function copy() {
    const link = new URL(path, location.origin).href;
    // Copying can be refused, so the link is then shown for copying by hand.
    try { await navigator.clipboard.writeText(link); setMessage("Copied"); } catch { window.prompt("Copy this link", link); }
    setTimeout(() => setMessage(null), 2000);
  }
  return <button type="button" className={className} onClick={copy} aria-live="polite">{message ?? label}</button>;
}

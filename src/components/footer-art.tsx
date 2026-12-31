"use client";

import { usePathname } from "next/navigation";

/** The Betterinu artwork, kept to the home page so other pages stay short. */
export function FooterArt() {
  if (usePathname() !== "/") return null;
  return <img src="/betterinu-people.webp" alt="" width={1887} height={772} loading="lazy" className="mx-auto w-full max-w-6xl px-4" />;
}

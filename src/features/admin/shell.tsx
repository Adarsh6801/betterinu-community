"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { adminSignOut } from "@/features/auth/actions";

const icons: Record<string, string> = {
  dashboard: "M3 3h7v7H3zM14 3h7v4h-7zM14 11h7v10h-7zM3 14h7v7H3z",
  sessions: "M3 5h18v12H3zM8 21h8M12 17v4",
  schedule: "M4 5h16v16H4zM4 10h16M8 3v4M16 3v4",
  registrations: "M9 4h6v3H9zM7 5H5v16h14V5h-2M9 12h6M9 16h4",
  reviews: "M4 12l5 5L20 6",
  certificates: "M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.5 14 7 22l5-3 5 3-1.5-8",
  designs: "M4 20l1-5L16 4l4 4L9 19z",
  users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3a4 4 0 0 1 0 8M22 21c0-3-1.5-5-4-5.7",
  batches: "M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5",
  discussions: "M4 4h16v12H10l-5 4v-4H4zM8 8.5h8M8 12h5",
  tags: "M3 3h8l10 10-8 8L3 11zM7.5 7.5h.01",
  email: "M3 5h18v14H3zM3 6l9 7 9-7",
  activity: "M3 12h4l3-8 4 16 3-8h4",
};

type Counts = { attendance: number; reviews: number; questions: number };
const groups: { title?: string; links: [href: string, label: string, icon: string, count?: keyof Counts][] }[] = [
  { links: [["/admin", "Dashboard", "dashboard"]] },
  { title: "Content", links: [["/admin/sessions", "Sessions", "sessions"], ["/admin/templates", "Certificate designs", "designs"], ["/admin/tags", "Tags", "tags"]] },
  { title: "Events", links: [["/admin/schedules", "Schedule", "schedule", "attendance"], ["/admin/registrations", "Registrations", "registrations"],
    ["/admin/submissions", "Task reviews", "reviews", "reviews"], ["/admin/certificates", "Issued certificates", "certificates"]] },
  { title: "People", links: [["/admin/users", "Users", "users"], ["/admin/batches", "Batches", "batches"], ["/admin/discussions", "Discussions", "discussions", "questions"]] },
  { title: "Settings", links: [["/admin/email", "Email", "email"], ["/admin/activity", "Activity log", "activity"]] },
];

export function AdminShell({ name, email, counts, children }: { name: string; email: string; counts: Counts; children: ReactNode }) {
  const path = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  return (
    <div className="admin min-h-dvh w-full lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <a href="#main" className="sr-only focus:not-sr-only focus:p-3">Skip to content</a>
      <header className="sticky top-0 z-30 flex items-center justify-between bg-deep px-4 py-3 text-white lg:hidden">
        <Link href="/admin" className="font-display text-lg"><span className="mark">Betterinu</span> Admin</Link>
        <button type="button" aria-expanded={open} aria-controls="admin-menu" onClick={() => setOpenOn(open ? null : path)}
          className="rounded-lg border border-white/30 px-3 py-1.5 text-sm font-semibold">{open ? "Close" : "Menu"}</button>
      </header>
      <aside id="admin-menu" className={`${open ? "flex" : "hidden"} flex-col bg-deep text-white lg:sticky lg:top-0 lg:flex lg:h-dvh`}>
        <Link href="/admin" className="hidden px-5 pb-5 pt-6 font-display text-xl lg:block"><span className="mark">Betterinu</span> Admin</Link>
        <nav aria-label="Admin" className="flex-1 overflow-y-auto px-3 py-3 lg:pt-0">
          {groups.map(({ title, links }) => (
            <div key={title ?? "top"} className="mb-3">
              {title && <p className="mb-1 px-3 text-xs font-semibold text-white/60">{title}</p>}
              {links.map(([href, label, icon, count]) => {
                const active = href === "/admin" ? path === href : path === href || path.startsWith(`${href}/`);
                const number = count ? counts[count] : 0;
                return (
                  <Link key={href} href={href} aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm font-medium ${active ? "bg-mark text-white" : "text-white/85 hover:bg-white/10"}`}>
                    <svg aria-hidden viewBox="0 0 24 24" className="size-4.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"><path d={icons[icon]} /></svg>
                    <span className="flex-1">{label}</span>
                    {number > 0 && <span className="rounded-md bg-sun px-1.5 text-xs font-bold leading-5 text-ink">{number}<span className="sr-only"> waiting</span></span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="border-t border-white/15 p-4 text-sm">
          <p className="truncate font-semibold">{name || "Admin"}</p>
          <p className="truncate text-xs text-white/65">{email}</p>
          <div className="mt-3 flex justify-between font-medium text-white/85">
            <Link href="/" className="hover:text-white hover:underline">View website</Link>
            <form action={adminSignOut}><button className="hover:text-white hover:underline">Sign out</button></form>
          </div>
        </div>
      </aside>
      <main id="main" className="min-w-0 px-4 py-7 sm:px-8 lg:py-9"><div className="mx-auto max-w-6xl">{children}</div></main>
    </div>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import type { RegistrationStatus, SessionType, SubmissionStatus } from "@/lib/types";

const styles: Record<string, string> = {
  attended: "bg-brand-soft text-brand-dark", passed: "bg-brand-soft text-brand-dark", published: "bg-brand-soft text-brand-dark",
  registered: "bg-sun-soft text-[#5c4a00]", scheduled: "bg-sun-soft text-[#5c4a00]", pending: "bg-sun-soft text-[#5c4a00]",
  resolved: "bg-brand-soft text-brand-dark", waiting: "bg-sun-soft text-[#5c4a00]",
  unfinished: "bg-sun-soft text-[#5c4a00]",
  valid: "bg-brand-soft text-brand-dark", admin: "bg-brand-soft text-brand-dark", missing: "bg-danger-soft text-danger", revoked: "bg-danger-soft text-danger",
  missed: "bg-danger-soft text-danger", failed: "bg-danger-soft text-danger", changes_requested: "bg-danger-soft text-danger",
};
const labels: Record<string, string> = { changes_requested: "Changes needed", pending: "Waiting for review", waiting: "Waiting for an answer", unfinished: "Attendance to finish" };

export function Badge({ value }: { value: RegistrationStatus | SubmissionStatus | string }) {
  return (
    <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${styles[value] ?? "bg-[#e8eeea] text-muted"}`}>
      {labels[value] ?? value.charAt(0).toUpperCase() + value.slice(1)}
    </span>
  );
}

export const typeLabel = (type: SessionType | string) => (type === "webinar" ? "Webinar" : "Workshop");

export function PageHeader({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
      <div className="max-w-2xl"><h1>{title}</h1>{children && <div className="mt-2.5 text-muted">{children}</div>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

/** The dark opening of a page, across the full width. */
export function Band({ title, intro, aside, children }: { title: string; intro?: ReactNode; aside?: ReactNode; children?: ReactNode }) {
  return (
    <header className="bleed -mt-10 mb-8 bg-deep py-10 text-white sm:mb-10 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div className="max-w-2xl"><h1 className="text-4xl leading-tight sm:text-5xl">{title}</h1>{intro && <div className="mt-3 text-white/75">{intro}</div>}</div>
        {aside}
      </div>
      {children && <div className="mt-8">{children}</div>}
    </header>
  );
}

/** Large numbers for the band, such as 3 attended. */
export function Totals({ items }: { items: [label: string, value: number][] }) {
  return (
    <dl className="flex gap-8">
      {items.map(([label, value]) => <div key={label} className="flex flex-col-reverse"><dt className="text-sm text-white/70">{label}</dt><dd className="font-display text-4xl tabular-nums">{value}</dd></div>)}
    </dl>
  );
}

/** Pill links that filter a page. The chosen one is filled. */
export function Pills({ label, options, dark }: { label: string; dark?: boolean; options: { text: string; href: string; active: boolean }[] }) {
  const style = (active: boolean) => dark
    ? active ? "bg-white text-ink" : "border border-white/30 text-white hover:bg-white/10"
    : active ? "bg-ink text-white" : "border border-line bg-white hover:bg-brand-soft";
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {options.map(({ text, href, active }) => (
        <Link key={href + text} href={href} scroll={false} aria-current={active ? "true" : undefined} className={`max-w-full truncate rounded-full px-4 py-2 text-sm font-semibold ${style(active)}`}>{text}</Link>
      ))}
    </nav>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="rounded-xl border border-dashed border-control px-5 py-10 text-center text-muted">{children}</div>
);

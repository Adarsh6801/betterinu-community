import Link from "next/link";
import type { ReactNode } from "react";

export const PAGE_SIZE = 25;
export type Query = Record<string, string | undefined>;

export const pageNumber = (value?: string) => Math.max(1, Math.min(10_000, Math.floor(Number(value)) || 1));
/** First and last row of a page, for `range()`. One extra row is not needed because the total is counted. */
export const pageRange = (page: number): [number, number] => [(page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1];

/** A safe "contains" filter over several columns, or null when nothing was typed. */
export function containsFilter(text: string | undefined, columns: string[]) {
  // These characters have a special meaning in the filter, and are not needed in a search.
  const term = (text ?? "").trim().replace(/[^\p{L}\p{M}\p{N}@.+ _'-]/gu, "").replace(/_/g, "\\\\_");
  return term ? columns.map((column) => `${column}.ilike."%${term}%"`).join(",") : null;
}

const href = (query: Query) => {
  const text = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => Boolean(e[1]))).toString();
  return `?${text}`;
};

export function Tabs({ name, value, query = {}, options, label }: { name: string; value: string; query?: Query; label: string; options: [value: string, label: string, count?: number][] }) {
  return (
    <nav aria-label={label} className="mb-5 flex gap-6 overflow-x-auto border-b border-line text-sm font-semibold">
      {options.map(([option, text, count]) => (
        <Link key={option} href={href({ ...query, page: undefined, [name]: option })} aria-current={option === value ? "true" : undefined}
          className={`-mb-px whitespace-nowrap border-b-2 pb-2.5 ${option === value ? "border-mark text-brand" : "border-transparent text-muted hover:text-ink"}`}>
          {text}{count !== undefined && <span className="ml-1.5 font-normal text-muted">{count}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** Search box plus any drop-downs. Works without JavaScript because it is a plain GET form. */
export function Filters({ placeholder, query, children, keep = [] }: { placeholder: string; query: Query; children?: ReactNode; keep?: string[] }) {
  return (
    <form className="mb-4 flex flex-wrap gap-2" role="search">
      {keep.map((name) => query[name] && <input key={name} type="hidden" name={name} value={query[name]} />)}
      <input className="input max-w-xs" type="search" name="q" defaultValue={query.q} aria-label={placeholder} placeholder={placeholder} />
      {children}
      <button className="btn btn-quiet">Apply</button>
    </form>
  );
}

export function FilterSelect({ name, label, value, options }: { name: string; label: string; value?: string; options: [string, string][] }) {
  return (
    <select className="input w-auto" name={name} defaultValue={value ?? ""} aria-label={label}>
      <option value="">{label}</option>
      {options.map(([option, text]) => <option key={option} value={option}>{text}</option>)}
    </select>
  );
}

export const TableCard = ({ children }: { children: ReactNode }) => (
  <div className="min-w-0 overflow-x-auto rounded-xl border border-line bg-white"><table className="table">{children}</table></div>
);

export function Pager({ page, total, query }: { page: number; total: number; query: Query }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
      <p>{total === 0 ? "No results" : `${(page - 1) * PAGE_SIZE + 1} to ${Math.min(total, page * PAGE_SIZE)} of ${total}`}</p>
      {pages > 1 && (
        <div className="flex gap-2">
          {page > 1 && <Link className="btn btn-quiet btn-small" href={href({ ...query, page: String(page - 1) })}>Previous</Link>}
          {page < pages && <Link className="btn btn-quiet btn-small" href={href({ ...query, page: String(page + 1) })}>Next</Link>}
        </div>
      )}
    </div>
  );
}

export const Back = ({ href: to, children }: { href: string; children: ReactNode }) => (
  <Link href={to} className="mb-3 inline-block text-sm font-semibold text-brand hover:underline"><span aria-hidden>← </span>{children}</Link>
);

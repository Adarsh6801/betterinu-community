import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1>Page not found</h1>
      <p className="mt-2 text-muted">It may have been deleted.</p>
      <Link href="/admin" className="btn mt-6">Back to dashboard</Link>
    </div>
  );
}

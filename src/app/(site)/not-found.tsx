import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1>Page not found</h1>
      <p className="mt-2 text-muted">The page may have moved, or you may not have access to it.</p>
      <Link href="/sessions" className="btn mt-6">See all sessions</Link>
    </div>
  );
}

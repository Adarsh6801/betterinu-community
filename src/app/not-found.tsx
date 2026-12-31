import Link from "next/link";

export default function NotFound() {
  return (
    <main className="m-auto px-4 py-16 text-center">
      <img src="/betterinu-logo.svg" alt="Betterinu" width={148} height={41} className="mx-auto mb-10" />
      <h1>Page not found</h1>
      <p className="mt-2 text-muted">The page may have moved, or you may not have access to it.</p>
      <Link href="/" className="btn mt-6">Go to the website</Link>
    </main>
  );
}

"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="py-16 text-center">
      <h1>Something went wrong</h1>
      <p className="mt-2 text-muted">Your information is safe. Please try again.</p>
      <button className="btn mt-6" onClick={reset}>Try again</button>
    </div>
  );
}

"use client";
export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-4 text-center">
      <p className="text-xl font-semibold">Something went wrong</p>
      <p className="max-w-md text-sm text-muted">{error.message}</p>
      <button className="rounded-lg bg-accent px-4 py-2 text-white" onClick={reset}>Try again</button>
    </div>
  );
}

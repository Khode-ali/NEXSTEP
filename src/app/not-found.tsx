import Link from "next/link";
export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-4 text-center">
      <p className="text-5xl font-bold">404</p>
      <p className="text-muted">This page does not exist.</p>
      <Link href="/" className="text-accent underline">Back to NEXSTEP home</Link>
    </div>
  );
}

"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { Card, Field, btnPrimary, inputCls } from "./ui";
import { applyPrefs } from "./shell";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  useEffect(() => { applyPrefs(); }, []);
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-6 flex items-center justify-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent font-bold text-white">N</span>
          <span className="text-lg font-semibold tracking-wide">NEXSTEP</span>
        </Link>
        <Card className="p-6">
          <h1 className="text-xl font-semibold">{title}</h1>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>
          <div className="mt-5">{children}</div>
        </Card>
      </div>
    </div>
  );
}
export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError("");
      try {
        const r = await api<{ user: { onboarded: boolean } }>("/api/auth/signin", { body: { email, password } });
        router.replace(r.user.onboarded ? "/app" : "/onboarding");
      } catch (err) { setError(err instanceof Error ? err.message : "Sign in failed"); setBusy(false); }
    }}>
      <Field label="Email"><input className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
      <Field label="Password"><input className={inputCls} type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>
      {error && <p className="text-sm text-error" role="alert">{error}</p>}
      <button className={`${btnPrimary} w-full`} disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      <p className="flex justify-between text-sm text-muted">
        <Link href="/forgot" className="text-accent">Forgot password?</Link>
        <Link href="/register" className="text-accent">Create account</Link>
      </p>
    </form>
  );
}
export function RegisterForm() {
  const router = useRouter();
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError("");
      try {
        await api("/api/auth/signup", { body: { name, email, password } });
        router.replace("/onboarding");
      } catch (err) { setError(err instanceof Error ? err.message : "Registration failed"); setBusy(false); }
    }}>
      <Field label="Name"><input className={inputCls} required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></Field>
      <Field label="Email"><input className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
      <Field label="Password (min. 8 characters)"><input className={inputCls} type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
      {error && <p className="text-sm text-error" role="alert">{error}</p>}
      <button className={`${btnPrimary} w-full`} disabled={busy}>{busy ? "Creating account…" : "Create account"}</button>
      <p className="text-sm text-muted">Already have an account? <Link href="/login" className="text-accent">Sign in</Link></p>
      <p className="text-xs text-muted">Email verification requires a mail provider; until one is configured your account is labeled unverified but fully usable locally.</p>
    </form>
  );
}
export function ForgotForm() {
  const [email, setEmail] = useState(""); const [result, setResult] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError("");
      try { setResult(await api("/api/auth/forgot", { body: { email } })); }
      catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
      setBusy(false);
    }}>
      <Field label="Email"><input className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      {error && <p className="text-sm text-error" role="alert">{error}</p>}
      {result && (
        <div className="rounded-lg bg-surface2 p-3 text-sm">
          <p>{result.message}</p>
          {result.devResetLink && <p className="mt-2">{result.devNote} <Link className="text-accent underline" href={result.devResetLink}>Open reset link</Link></p>}
        </div>
      )}
      <button className={`${btnPrimary} w-full`} disabled={busy}>{busy ? "Working…" : "Request reset link"}</button>
      <p className="text-sm text-muted"><Link href="/login" className="text-accent">Back to sign in</Link></p>
    </form>
  );
}
export function ResetForm() {
  const router = useRouter();
  const [password, setPassword] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const token = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("token") || "" : "";
  return (
    <form className="space-y-3" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError("");
      try { await api("/api/auth/reset", { body: { token, password } }); router.replace("/login"); }
      catch (err) { setError(err instanceof Error ? err.message : "Reset failed"); setBusy(false); }
    }}>
      {!token && <p className="text-sm text-warning">No reset token in this link. Request a new one from the forgot-password page.</p>}
      <Field label="New password (min. 8 characters)"><input className={inputCls} type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
      {error && <p className="text-sm text-error" role="alert">{error}</p>}
      <button className={`${btnPrimary} w-full`} disabled={busy || !token}>{busy ? "Resetting…" : "Reset password"}</button>
    </form>
  );
}

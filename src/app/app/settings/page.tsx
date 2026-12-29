"use client";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, titleCase } from "@/lib/client";
import { Badge, Card, ErrorBox, Field, Modal, Skeleton, btnDanger, btnGhost, btnOutline, btnPrimary, inputCls, useAsync } from "@/components/ui";
import { applyPrefs, useApp } from "@/components/shell";

interface SettingsData {
  user: Record<string, unknown> & { prefs: Record<string, unknown> };
  ai: { configured: boolean; provider?: string; model?: string };
  entitlements: Record<string, unknown>;
  plans: Record<string, { name: string; priceLabel: string; features: string[] }>;
  hasDemo: boolean;
  sessions: Record<string, unknown>[];
  billing: { configured: boolean; note: string };
  emailDelivery: { configured: boolean; note: string };
}
export default function SettingsPage() {
  const { t, toast, refreshMe } = useApp();
  const router = useRouter();
  const { data, error, loading, reload } = useAsync(() => api<SettingsData>("/api/settings"));
  const [name, setName] = useState("");
  const [prefs, setPrefs] = useState<Record<string, unknown>>({});
  const [passwords, setPasswords] = useState({ current: "", next: "" });
  const [deleteOpen, setDeleteOpen] = useState(false);
  useEffect(() => {
    if (data) { setName(String(data.user.name)); setPrefs(data.user.prefs); }
  }, [data]);
  if (loading) return <Skeleton rows={5} />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data) return null;
  const savePrefs = async (next: Record<string, unknown>) => {
    setPrefs(next);
    try {
      await api("/api/settings", { method: "PATCH", body: { prefs: next } });
      applyPrefs(next as never);
      await refreshMe();
      toast("Preferences saved");
    } catch (e) { toast(e instanceof Error ? e.message : "Failed", "error"); }
  };
  const setPref = (k: string, v: unknown) => savePrefs({ ...prefs, [k]: v });
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t("settings")}</h1>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold">{t("profile")}</h2>
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api("/api/settings", { method: "PATCH", body: { name } });
              toast("Profile saved"); refreshMe();
            } catch (err) { toast(err instanceof Error ? err.message : "Failed", "error"); }
          }}>
            <Field label="Display name"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="Email"><input className={inputCls} value={String(data.user.email)} disabled /></Field>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {data.user.emailVerified
                ? <Badge tone="success">Email verified</Badge>
                : <><Badge tone="warning">Email unverified</Badge>
                  <button type="button" className={btnOutline} onClick={async () => {
                    const r = await api<{ message: string }>("/api/auth/verify-resend", { method: "POST" });
                    toast(r.message);
                  }}>Resend verification</button></>}
            </div>
            <p className="text-xs text-muted">{data.emailDelivery.note}</p>
            <Field label="Avatar image">
              <input type="file" accept="image/*" className={inputCls} onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const fd = new FormData(); fd.append("file", file);
                try {
                  const res = await fetch("/api/uploads", { method: "POST", body: fd });
                  const att = await res.json();
                  if (!res.ok) throw new Error(att.error || "Upload failed");
                  await api("/api/settings", { method: "PATCH", body: { avatarFileId: att.id } });
                  toast("Avatar updated"); reload();
                } catch (err) { toast(err instanceof Error ? err.message : "Upload failed", "error"); }
              }} />
            </Field>
            {!!data.user.avatarFileId && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/uploads/${data.user.avatarFileId}`} alt="Your avatar" className="h-16 w-16 rounded-full object-cover" />
            )}
            <button className={btnPrimary}>Save profile</button>
          </form>
        </Card>

        <Card>
          <h2 className="mb-3 font-semibold">{t("appearance")} & {t("language")}</h2>
          <div className="space-y-3">
            <Field label="Theme">
              <select className={inputCls} value={String(prefs.theme || "dark")} onChange={(e) => setPref("theme", e.target.value)}>
                <option value="dark">Dark</option><option value="light">Light</option><option value="system">System</option>
              </select>
            </Field>
            <Field label="Language / زبان">
              <select className={inputCls} value={String(prefs.language || "en")} onChange={(e) => setPref("language", e.target.value)}>
                <option value="en">English (LTR)</option>
                <option value="fa">فارسی (RTL)</option>
              </select>
            </Field>
            <p className="text-xs text-muted">
              Persian covers navigation and major headings with full RTL layout; some deep form labels remain English.
              This coverage limit is documented rather than hidden.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Timezone">
                <select className={inputCls} value={String(prefs.timezone || "UTC")} onChange={(e) => setPref("timezone", e.target.value)}>
                  {["UTC", "Asia/Tehran", "Europe/London", "Europe/Berlin", "America/New_York", "America/Chicago", "America/Los_Angeles", "Asia/Dubai", "Asia/Karachi"].map((tz) =>
                    <option key={tz} value={tz}>{tz}</option>)}
                </select>
              </Field>
              <Field label="Week starts on">
                <select className={inputCls} value={String(prefs.weekStart ?? 1)} onChange={(e) => setPref("weekStart", Number(e.target.value))}>
                  <option value="0">Sunday</option><option value="1">Monday</option><option value="6">Saturday</option>
                </select>
              </Field>
              <Field label="Date format">
                <select className={inputCls} value={String(prefs.dateFormat || "iso")} onChange={(e) => setPref("dateFormat", e.target.value)}>
                  <option value="iso">YYYY-MM-DD</option><option value="us">MM/DD/YYYY</option><option value="eu">DD/MM/YYYY</option>
                </select>
              </Field>
              <Field label="Time format">
                <select className={inputCls} value={String(prefs.timeFormat || "24h")} onChange={(e) => setPref("timeFormat", e.target.value)}>
                  <option value="24h">24-hour</option><option value="12h">12-hour</option>
                </select>
              </Field>
            </div>
          </div>
          <h3 className="mb-2 mt-5 font-semibold">{t("notifications")}</h3>
          <div className="space-y-2 text-sm">
            {([
              ["notifyDeadlines", "Deadline & overdue notifications"],
              ["notifyAssignments", "Task assignments"],
              ["notifyReviews", "Deliverable review updates"],
              ["notifyInvites", "Workspace/project invitations"],
              ["emailNotifications", "Email notifications (requires mail provider — not configured)"],
            ] as const).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                <input type="checkbox" checked={!!prefs[key]} onChange={(e) => setPref(key, e.target.checked)} />
                {label}
              </label>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 font-semibold">{t("subscription")}</h2>
          <p className="text-sm">Current plan: <Badge tone="accent">{titleCase(String(data.user.plan))}</Badge></p>
          <p className="mt-2 text-xs text-muted">
            Limits: {String(data.entitlements.maxActiveProjects)} active projects · {String(data.entitlements.maxWorkspaces)} workspaces ·
            {" "}{String(data.entitlements.aiRequestsPerMonth)} AI requests/month · {String(data.entitlements.maxFileMB)} MB files.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {Object.entries(data.plans).map(([key, plan]) => (
              <div key={key} className={`rounded-xl2 border p-3 ${data.user.plan === key ? "border-accent" : "border-border"}`}>
                <p className="font-semibold">{plan.name}</p>
                <p className="text-xs text-muted">{plan.priceLabel}</p>
                <ul className="mt-2 list-inside list-disc text-xs text-muted">
                  {plan.features.map((f) => <li key={f}>{f}</li>)}
                </ul>
                {data.user.plan !== key && (
                  <button className={`${btnOutline} mt-3 w-full`} onClick={async () => {
                    try { await api("/api/settings/action", { body: { action: "upgrade", plan: key } }); }
                    catch (e) { toast(e instanceof Error ? e.message : "Billing not configured", "error"); }
                  }}>Upgrade to {plan.name}</button>
                )}
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-warning">{data.billing.note}</p>
          <h3 className="mb-2 mt-5 font-semibold">AI provider</h3>
          <p className="text-sm text-muted">
            {data.ai.configured
              ? <>Configured: <Badge tone="accent">{data.ai.provider} · {data.ai.model}</Badge></>
              : "Not configured — template planner + deterministic Reality Check are active. Set ANTHROPIC_API_KEY or AI_API_KEY on the server to enable generated plans and conversational intelligence."}
          </p>
        </Card>

        <Card>
          <h2 className="mb-3 font-semibold">{t("demoData")}</h2>
          <p className="text-sm text-muted">
            Demo data is clearly badged DEMO, kept separate from your real work, and removable in one click.
          </p>
          <div className="mt-3 flex gap-2">
            {!data.hasDemo
              ? <button className={btnOutline} onClick={async () => {
                  await api("/api/settings/action", { body: { action: "demo-load" } });
                  toast("Demo data loaded"); reload();
                }}>{t("loadDemo")}</button>
              : <button className={btnOutline} onClick={async () => {
                  const r = await api<{ removed: number }>("/api/settings/action", { body: { action: "demo-remove" } });
                  toast(`Removed ${r.removed} demo project(s)`); reload();
                }}>{t("removeDemo")}</button>}
          </div>
          <h3 className="mb-2 mt-6 font-semibold">Password</h3>
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault();
            try {
              const r = await api<{ note: string }>("/api/settings/action", {
                body: { action: "change-password", currentPassword: passwords.current, newPassword: passwords.next },
              });
              toast(`Password changed. ${r.note}`); setPasswords({ current: "", next: "" }); reload();
            } catch (err) { toast(err instanceof Error ? err.message : "Failed", "error"); }
          }}>
            <Field label="Current password"><input type="password" className={inputCls} required value={passwords.current}
              onChange={(e) => setPasswords((p) => ({ ...p, current: e.target.value }))} autoComplete="current-password" /></Field>
            <Field label="New password (min. 8 characters)"><input type="password" className={inputCls} required minLength={8} value={passwords.next}
              onChange={(e) => setPasswords((p) => ({ ...p, next: e.target.value }))} autoComplete="new-password" /></Field>
            <button className={btnPrimary}>Change password</button>
          </form>
          <h3 className="mb-2 mt-6 font-semibold">Active sessions</h3>
          <ul className="space-y-2 text-sm">
            {data.sessions.map((s) => (
              <li key={String(s.id)} className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-muted">{String(s.userAgent || "Unknown device")}</span>
                <span className="text-xs text-muted">since {String(s.createdAt).slice(0, 10)}</span>
                <button className={btnGhost} onClick={async () => {
                  await api("/api/settings/action", { body: { action: "revoke-session", sessionId: s.id } });
                  toast("Session revoked"); reload();
                }}>Revoke</button>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="border-error/40">
        <h2 className="font-semibold text-error">Danger zone</h2>
        <p className="mt-1 text-sm text-muted">Deleting your account permanently removes your projects, tasks, deliverables, knowledge, and sessions.</p>
        <button className={`${btnDanger} mt-3`} onClick={() => setDeleteOpen(true)}>Delete my account</button>
      </Card>
      {deleteOpen && <DeleteAccount onClose={() => setDeleteOpen(false)} onDone={() => router.replace("/")} />}
    </div>
  );
}
function DeleteAccount({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  return (
    <Modal title="Delete account permanently?" onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api("/api/settings/action", { body: { action: "delete-account", password, confirm } });
          onDone();
        } catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
      }}>
        <p className="text-sm text-muted">This cannot be undone. Enter your password and type DELETE to confirm.</p>
        <Field label="Password"><input type="password" className={inputCls} required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Field label='Type DELETE'><input className={inputCls} required value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
        {error && <p className="text-sm text-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnDanger} disabled={confirm !== "DELETE"}>Delete account</button>
        </div>
      </form>
    </Modal>
  );
}

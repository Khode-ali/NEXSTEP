"use client";
import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { titleCase } from "@/lib/client";

export const btn = "inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition disabled:opacity-50 disabled:pointer-events-none min-h-[40px]";
export const btnPrimary = `${btn} bg-accent text-white hover:opacity-90`;
export const btnGhost = `${btn} bg-surface2 text-text hover:bg-border`;
export const btnOutline = `${btn} border border-border text-text hover:bg-surface2`;
export const btnDanger = `${btn} bg-error text-white hover:opacity-90`;
export const inputCls = "w-full rounded-lg border border-border bg-bg2 px-3 py-2 text-sm text-text placeholder:text-muted min-h-[40px]";
export const labelCls = "block text-xs font-medium text-muted mb-1";

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-xl2 border border-border bg-surface p-4 ${className}`}>{children}</div>;
}
export function Badge({ children, tone = "muted" }: { children: React.ReactNode; tone?: string }) {
  const tones: Record<string, string> = {
    muted: "bg-surface2 text-muted", accent: "bg-accent/15 text-accent", success: "bg-success/15 text-success",
    warning: "bg-warning/15 text-warning", error: "bg-error/15 text-error",
    urgent: "bg-error/15 text-error", high: "bg-warning/15 text-warning", medium: "bg-accent/15 text-accent", low: "bg-surface2 text-muted",
    completed: "bg-success/15 text-success", accepted: "bg-success/15 text-success", blocked: "bg-error/15 text-error",
    in_progress: "bg-accent/15 text-accent", in_review: "bg-warning/15 text-warning", submitted: "bg-warning/15 text-warning",
    under_review: "bg-warning/15 text-warning", revision_required: "bg-error/15 text-error",
  };
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${tones[tone] || tones.muted}`}>{children}</span>;
}
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={status}>{titleCase(status)}</Badge>;
export const PriorityBadge = ({ priority }: { priority: string }) => <Badge tone={priority}>{titleCase(priority)}</Badge>;

export function ProgressBar({ value, label }: { value: number | null; label?: string }) {
  return (
    <div>
      {label && <div className="mb-1 flex justify-between text-xs text-muted"><span>{label}</span><span className="font-mono">{value === null ? "—" : `${value}%`}</span></div>}
      <div className="h-2 overflow-hidden rounded-full bg-surface2" role="progressbar" aria-valuenow={value ?? 0} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${value ?? 0}%` }} />
      </div>
    </div>
  );
}
export function Empty({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="rounded-xl2 border border-dashed border-border p-8 text-center">
      <p className="font-medium">{title}</p>
      {body && <p className="mx-auto mt-1 max-w-md text-sm text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export function Skeleton({ rows = 3 }: { rows?: number }) {
  return <div className="space-y-3" aria-label="Loading">{Array.from({ length: rows }).map((_, i) => <div key={i} className="skeleton h-16" />)}</div>;
}
export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="rounded-xl2 border border-error/40 bg-error/10 p-4 text-sm" role="alert">
      <p className="font-medium text-error">Something went wrong</p>
      <p className="mt-1 text-muted">{message}</p>
      {retry && <button className={`${btnOutline} mt-3`} onClick={retry}>Retry</button>}
    </div>
  );
}
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    ref.current?.querySelector<HTMLElement>("input,textarea,select,button")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title}
        className={`max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-border bg-surface p-5 sm:rounded-2xl ${wide ? "sm:max-w-3xl" : "sm:max-w-lg"}`}
        onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button className="rounded-lg p-2 text-muted hover:bg-surface2" onClick={onClose} aria-label="Close dialog"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
export function Confirm({ title, body, confirmLabel = "Delete", onConfirm, onClose }: {
  title: string; body: string; confirmLabel?: string; onConfirm: () => Promise<void> | void; onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-sm text-muted">{body}</p>
      {error && <p className="mt-2 text-sm text-error">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <button className={btnGhost} onClick={onClose}>Cancel</button>
        <button className={btnDanger} disabled={busy} onClick={async () => {
          setBusy(true);
          try { await onConfirm(); onClose(); } catch (e) { setError(e instanceof Error ? e.message : "Failed"); setBusy(false); }
        }}>{busy ? "Working…" : confirmLabel}</button>
      </div>
    </Modal>
  );
}
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className={labelCls}>{label}</span>{children}</label>;
}
export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <Card>
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold font-mono">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </Card>
  );
}
/** Simple SVG bar chart with data labels (real data only). */
export function BarChart({ data, height = 120 }: { data: { label: string; value: number }[]; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  const w = Math.max(320, data.length * 36);
  return (
    <div className="overflow-x-auto scrollbar-thin">
      <svg width={w} height={height + 28} role="img" aria-label={`Bar chart: ${data.map((d) => `${d.label} ${d.value}`).join(", ")}`}>
        {data.map((d, i) => {
          const h = (d.value / max) * height;
          return (
            <g key={i}>
              <rect x={i * 36 + 6} y={height - h} width={24} height={h} rx={4} fill="var(--accent)" opacity={d.value ? 1 : 0.25} />
              <text x={i * 36 + 18} y={height - h - 4} textAnchor="middle" fontSize={10} fill="var(--muted)">{d.value}</text>
              <text x={i * 36 + 18} y={height + 16} textAnchor="middle" fontSize={9} fill="var(--muted)">{d.label}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setLoading(true);
    fn().then((d) => { if (live) { setData(d); setError(""); } })
      .catch((e) => { if (live) setError(e instanceof Error ? e.message : "Failed to load"); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { data, error, loading, reload: () => setTick((t) => t + 1), setData };
}

"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { api, titleCase } from "@/lib/client";
import { Card, ErrorBox, Field, Skeleton, btnGhost, btnPrimary, inputCls, useAsync } from "@/components/ui";
import { PlanEditor, PlanT } from "@/components/plan-editor";
import { useApp } from "@/components/shell";

export default function Decomposer() {
  const router = useRouter();
  const { t, toast } = useApp();
  const { data: meData } = useAsync(() => api<{ ai: { configured: boolean; provider?: string; model?: string } }>("/api/auth/me"));
  const { data: ws } = useAsync(() => api<{ items: Record<string, unknown>[] }>("/api/workspaces"));
  const [form, setForm] = useState({ goal: "", category: "software", horizon: "3m", targetDate: "", resources: "", hoursPerWeek: "", workspaceId: "", useAi: true });
  const [plan, setPlan] = useState<PlanT | null>(null);
  const [source, setSource] = useState("planner");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (k: string, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));
  const targetDate = () => {
    const days: Record<string, number> = { "1m": 30, "3m": 90, "6m": 180, "1y": 365 };
    if (form.horizon === "custom") return form.targetDate || undefined;
    if (days[form.horizon]) return new Date(Date.now() + days[form.horizon] * 86400_000).toISOString().slice(0, 10);
    return undefined;
  };
  const generate = async () => {
    setBusy(true); setError("");
    try {
      const r = await api<{ plan: PlanT; source: string; label: string }>("/api/decompose", {
        body: { goal: form.goal, category: form.category, horizon: form.horizon, targetDate: targetDate(),
          resources: form.resources, hoursPerWeek: form.hoursPerWeek ? Number(form.hoursPerWeek) : undefined, useAi: form.useAi },
      });
      setPlan(r.plan); setSource(r.source); setLabel(r.label);
    } catch (e) { setError(e instanceof Error ? e.message : "Planning failed"); }
    setBusy(false);
  };
  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold"><Sparkles className="text-accent" /> {t("decomposer")}</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          Convert a vague goal into phases, milestones, tasks with dependencies, and deliverables as proof.
          {meData?.ai.configured
            ? ` AI is configured (${meData.ai.provider} · ${meData.ai.model}); output is validated and editable before saving.`
            : " No AI provider is configured, so the labeled template-based planner builds your plan from your inputs — connect ANTHROPIC_API_KEY or AI_API_KEY for generated plans."}
        </p>
      </div>
      <Card>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); generate(); }}>
          <Field label="Your goal">
            <textarea className={inputCls} rows={2} required value={form.goal} onChange={(e) => set("goal", e.target.value)}
              placeholder="e.g. Build and launch a professional online business within three months" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Category"><select className={inputCls} value={form.category} onChange={(e) => set("category", e.target.value)}>
              {["education", "career", "business", "software", "personal", "research", "creative", "other"]
                .map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}
            </select></Field>
            <Field label="Time horizon"><select className={inputCls} value={form.horizon} onChange={(e) => set("horizon", e.target.value)}>
              <option value="none">No fixed deadline</option><option value="1m">One month</option>
              <option value="3m">Three months</option><option value="6m">Six months</option>
              <option value="1y">One year</option><option value="custom">Custom date</option>
            </select></Field>
            <Field label="Hours per week"><input type="number" min={0} max={100} className={inputCls}
              value={form.hoursPerWeek} onChange={(e) => set("hoursPerWeek", e.target.value)} /></Field>
          </div>
          {form.horizon === "custom" && (
            <Field label="Target date"><input type="date" className={inputCls} value={form.targetDate} onChange={(e) => set("targetDate", e.target.value)} /></Field>
          )}
          <Field label="Resources, existing knowledge, constraints">
            <textarea className={inputCls} rows={2} value={form.resources} onChange={(e) => set("resources", e.target.value)} />
          </Field>
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.useAi} disabled={!meData?.ai.configured}
                onChange={(e) => set("useAi", e.target.checked)} />
              Generate with AI {meData?.ai.configured ? "" : "(not configured)"}
            </label>
            <Field label="Workspace (optional)">
              <select className={inputCls} value={form.workspaceId} onChange={(e) => set("workspaceId", e.target.value)}>
                <option value="">Personal</option>
                {(ws?.items || []).map((w) => <option key={String(w.id)} value={String(w.id)}>{String(w.name)}</option>)}
              </select>
            </Field>
            <button className={`${btnPrimary} ms-auto`} disabled={busy || form.goal.trim().length < 3}>
              {busy ? "Planning…" : plan ? "Regenerate plan" : "Generate plan"}
            </button>
          </div>
        </form>
        {busy && <div className="mt-4"><Skeleton rows={2} /></div>}
        {error && <div className="mt-4"><ErrorBox message={error} /></div>}
      </Card>

      {plan && (
        <div>
          <h2 className="mb-1 text-lg font-semibold">Review & edit before saving</h2>
          <p className="mb-4 text-sm text-muted">Nothing is saved until you approve. Estimates are estimates.</p>
          <PlanEditor plan={plan} setPlan={setPlan} label={label} source={source} busy={busy}
            onRegeneratePhase={async (pi, phaseTitle) => {
              const r = await api<{ phase: PlanT["phases"][0] }>("/api/decompose/regenerate-phase", {
                body: { goal: form.goal, category: form.category, horizon: form.horizon, resources: form.resources, phaseTitle, useAi: form.useAi },
              });
              const copy = structuredClone(plan);
              copy.phases[pi] = r.phase;
              setPlan(copy);
              toast("Phase regenerated");
            }} />
          <div className="mt-6 flex justify-end gap-2">
            <button className={btnGhost} onClick={() => setPlan(null)}>Discard plan</button>
            <button className={btnPrimary} disabled={busy} onClick={async () => {
              setBusy(true); setError("");
              try {
                const r = await api<{ project: { id: string } }>("/api/decompose/approve", {
                  body: { goal: form.goal, category: form.category, horizon: form.horizon, targetDate: targetDate(),
                    resources: form.resources, plan, source, workspaceId: form.workspaceId || undefined },
                });
                toast("Roadmap approved and project created");
                router.push(`/app/projects/${r.project.id}`);
              } catch (e) { setError(e instanceof Error ? e.message : "Could not save"); setBusy(false); }
            }}>{busy ? "Saving…" : "Approve roadmap & create project"}</button>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import { Badge, Card, ErrorBox, Field, Skeleton, btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { PlanEditor, PlanT } from "@/components/plan-editor";
import { applyPrefs } from "@/components/shell";

const CATEGORIES = [
  ["education", "Education"], ["career", "Career"], ["business", "Business"],
  ["software", "Software Development"], ["personal", "Personal Project"],
  ["research", "Research"], ["creative", "Creative Work"], ["other", "Other"],
] as const;
const HORIZONS = [
  ["none", "No fixed deadline"], ["1m", "One month"], ["3m", "Three months"],
  ["6m", "Six months"], ["1y", "One year"], ["custom", "Custom date"],
] as const;
function horizonDate(h: string, custom: string): string | undefined {
  const days: Record<string, number> = { "1m": 30, "3m": 90, "6m": 180, "1y": 365 };
  if (h === "custom") return custom || undefined;
  if (days[h]) return new Date(Date.now() + days[h] * 86400_000).toISOString().slice(0, 10);
  return undefined;
}

export default function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [goal, setGoal] = useState("");
  const [category, setCategory] = useState("software");
  const [horizon, setHorizon] = useState("3m");
  const [customDate, setCustomDate] = useState("");
  const [resources, setResources] = useState("");
  const [hoursPerWeek, setHoursPerWeek] = useState("");
  const [useAi, setUseAi] = useState(true);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [plan, setPlan] = useState<PlanT | null>(null);
  const [source, setSource] = useState("planner");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    applyPrefs();
    api<{ ai: { configured: boolean } }>("/api/auth/me")
      .then((r) => setAiConfigured(r.ai.configured))
      .catch(() => router.replace("/login"));
  }, [router]);

  const generate = async () => {
    setBusy(true); setError("");
    try {
      const r = await api<{ plan: PlanT; source: string; label: string }>("/api/decompose", {
        body: {
          goal, category, horizon, targetDate: horizonDate(horizon, customDate), resources,
          hoursPerWeek: hoursPerWeek ? Number(hoursPerWeek) : undefined, useAi,
        },
      });
      setPlan(r.plan); setSource(r.source); setLabel(r.label); setStep(6);
    } catch (e) { setError(e instanceof Error ? e.message : "Planning failed"); }
    setBusy(false);
  };
  const approve = async () => {
    if (!plan) return;
    setBusy(true); setError("");
    try {
      const r = await api<{ project: { id: string } }>("/api/decompose/approve", {
        body: { goal, category, horizon, targetDate: horizonDate(horizon, customDate), resources, plan, source },
      });
      router.replace(`/app/projects/${r.project.id}`);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save the plan"); setBusy(false); }
  };
  const skip = async () => {
    await api("/api/settings", { method: "PATCH", body: { onboarded: true } }).catch(() => {});
    router.replace("/app");
  };

  return (
    <div className="mx-auto min-h-screen max-w-3xl p-4 py-10">
      <div className="mb-6 flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent font-bold text-white">N</span>
        <div>
          <p className="font-semibold">NEXSTEP onboarding</p>
          <p className="text-xs text-muted">Step {step} of 7</p>
        </div>
        <button className={`${btnGhost} ms-auto`} onClick={skip}>Skip for now</button>
      </div>
      <div className="mb-6 flex gap-1.5" aria-label={`Step ${step} of 7`}>
        {[1, 2, 3, 4, 5, 6, 7].map((s) => (
          <div key={s} className={`h-1.5 flex-1 rounded-full ${s <= step ? "bg-accent" : "bg-surface2"}`} />
        ))}
      </div>
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}

      {step === 1 && (
        <Card className="p-6">
          <h1 className="text-2xl font-bold">Progress must be proven, not just planned.</h1>
          <p className="mt-3 text-muted">
            NEXSTEP turns a vague intention into phases, milestones, and tasks — each important milestone
            carrying a deliverable as evidence. It tracks what you actually produced, compares plan against
            reality, and helps you adapt without silently rewriting your roadmap.
          </p>
          <button className={`${btnPrimary} mt-6`} onClick={() => setStep(2)}>Let&apos;s define your goal</button>
        </Card>
      )}
      {step === 2 && (
        <Card className="p-6">
          <h1 className="text-xl font-semibold">What is the most important thing you want to achieve?</h1>
          <textarea className={`${inputCls} mt-4`} rows={3} value={goal} onChange={(e) => setGoal(e.target.value)}
            placeholder="e.g. Build and launch a full-stack AI-powered application" aria-label="Your main objective" />
          <Nav back={() => setStep(1)} next={() => setStep(3)} nextDisabled={goal.trim().length < 3} />
        </Card>
      )}
      {step === 3 && (
        <Card className="p-6">
          <h1 className="text-xl font-semibold">Which category fits best?</h1>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {CATEGORIES.map(([value, labelText]) => (
              <button key={value} onClick={() => setCategory(value)} aria-pressed={category === value}
                className={`rounded-xl2 border p-3 text-start text-sm ${category === value ? "border-accent bg-accent/10" : "border-border hover:bg-surface2"}`}>
                {labelText}
              </button>
            ))}
          </div>
          <Nav back={() => setStep(2)} next={() => setStep(4)} />
        </Card>
      )}
      {step === 4 && (
        <Card className="p-6">
          <h1 className="text-xl font-semibold">What is your time horizon?</h1>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {HORIZONS.map(([value, labelText]) => (
              <button key={value} onClick={() => setHorizon(value)} aria-pressed={horizon === value}
                className={`rounded-xl2 border p-3 text-start text-sm ${horizon === value ? "border-accent bg-accent/10" : "border-border hover:bg-surface2"}`}>
                {labelText}
              </button>
            ))}
          </div>
          {horizon === "custom" && (
            <div className="mt-3"><Field label="Target date">
              <input type="date" className={inputCls} value={customDate} onChange={(e) => setCustomDate(e.target.value)} />
            </Field></div>
          )}
          <Nav back={() => setStep(3)} next={() => setStep(5)} />
        </Card>
      )}
      {step === 5 && (
        <Card className="p-6">
          <h1 className="text-xl font-semibold">What resources can you commit?</h1>
          <p className="mt-1 text-sm text-muted">All optional — but honest inputs make a realistic plan.</p>
          <div className="mt-4 space-y-3">
            <Field label="Hours per week available">
              <input type="number" min={0} max={100} className={inputCls} value={hoursPerWeek} onChange={(e) => setHoursPerWeek(e.target.value)} />
            </Field>
            <Field label="Existing knowledge, tools, budget, constraints">
              <textarea className={inputCls} rows={3} value={resources} onChange={(e) => setResources(e.target.value)}
                placeholder="e.g. I know Python and basic React; laptop only; no budget" />
            </Field>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={useAi} disabled={aiConfigured === false}
                onChange={(e) => setUseAi(e.target.checked)} />
              <span>
                Generate with AI {aiConfigured === null ? "(checking…)" : aiConfigured ? "(configured)" : "(not configured)"}
                <span className="block text-xs text-muted">
                  {aiConfigured
                    ? "AI output is structured, validated, and editable before saving."
                    : "No AI key configured — the labeled template-based planner will build your plan from your inputs instead. Connect ANTHROPIC_API_KEY or AI_API_KEY later for generated plans."}
                </span>
              </span>
            </label>
          </div>
          <div className="mt-6 flex justify-between">
            <button className={btnGhost} onClick={() => setStep(4)}>Back</button>
            <button className={btnPrimary} disabled={busy} onClick={generate}>
              {busy ? "Analyzing your goal…" : "Analyze my goal"}
            </button>
          </div>
          {busy && <div className="mt-4"><Skeleton rows={2} /></div>}
        </Card>
      )}
      {(step === 6 || step === 7) && plan && (
        <div>
          <h1 className="text-xl font-semibold">{step === 6 ? "Goal analysis — edit anything" : "Review your roadmap before saving"}</h1>
          <p className="mb-4 mt-1 text-sm text-muted">
            {step === 6
              ? "Summary, outcome, assumptions, missing information, and challenges — then the full editable plan."
              : "Nothing is saved until you approve. Reorder, edit, add, or remove tasks; regenerate a phase if it misses the mark."}
          </p>
          <PlanEditor plan={plan} setPlan={setPlan} label={label} source={source} busy={busy}
            onRegeneratePhase={async (pi, phaseTitle) => {
              const r = await api<{ phase: PlanT["phases"][0] }>("/api/decompose/regenerate-phase", {
                body: { goal, category, horizon, resources, phaseTitle, useAi },
              });
              const copy = structuredClone(plan);
              copy.phases[pi] = r.phase;
              setPlan(copy);
            }} />
          <div className="mt-6 flex flex-wrap justify-between gap-2">
            <button className={btnGhost} onClick={() => setStep(5)}>Back to inputs</button>
            {step === 6
              ? <button className={btnPrimary} onClick={() => setStep(7)}>Continue to roadmap review</button>
              : <button className={btnPrimary} disabled={busy} onClick={approve}>{busy ? "Saving…" : "Approve roadmap & create project"}</button>}
          </div>
          <p className="mt-3 text-xs text-muted">
            Prefer to explore first? <Link href="/app" className="text-accent underline">Go to the dashboard</Link> — you can
            load clearly-labeled demo data from Settings, or use the <Badge tone="muted">Goal Decomposer</Badge> any time.
          </p>
        </div>
      )}
    </div>
  );
}
function Nav({ back, next, nextDisabled }: { back: () => void; next: () => void; nextDisabled?: boolean }) {
  return (
    <div className="mt-6 flex justify-between">
      <button className={btnGhost} onClick={back}>Back</button>
      <button className={btnPrimary} onClick={next} disabled={nextDisabled}>Continue</button>
    </div>
  );
}

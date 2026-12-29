"use client";
import React, { useState } from "react";
import { ArrowDown, ArrowUp, Plus, RefreshCw, Trash2 } from "lucide-react";
import { Badge, Card, Field, btnGhost, btnOutline, btnPrimary, inputCls } from "./ui";

export interface PlanTaskT {
  key: string; title: string; description: string; priority: string; estimateHours: number;
  dependsOnKeys: string[]; expectedOutput: string; acceptanceCriteria: string;
  deliverable?: { title: string; type: string };
}
export interface PlanT {
  summary: string; outcome: string; assumptions: string[]; missingInfo: string[]; challenges: string[];
  phases: { title: string; description: string; milestones: { title: string; description: string; tasks: PlanTaskT[] }[] }[];
}
let counter = 1000;
const newTask = (): PlanTaskT => ({
  key: `t${counter++}`, title: "New task", description: "", priority: "medium", estimateHours: 4,
  dependsOnKeys: [], expectedOutput: "", acceptanceCriteria: "",
});

export function PlanEditor({ plan, setPlan, label, source, onRegeneratePhase, busy }: {
  plan: PlanT; setPlan: (p: PlanT) => void; label: string; source: string;
  onRegeneratePhase?: (phaseIndex: number, phaseTitle: string) => Promise<void>; busy?: boolean;
}) {
  const [regenIdx, setRegenIdx] = useState<number | null>(null);
  const update = (fn: (p: PlanT) => void) => {
    const copy = structuredClone(plan);
    fn(copy);
    setPlan(copy);
  };
  const totalHours = plan.phases.flatMap((p) => p.milestones.flatMap((m) => m.tasks)).reduce((s, t) => s + (Number(t.estimateHours) || 0), 0);
  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={source === "ai" ? "accent" : "warning"}>{source === "ai" ? "AI-generated" : "Template-based planner"}</Badge>
          <span className="text-xs text-muted">{label}</span>
        </div>
        <Field label="Goal summary"><textarea className={inputCls} rows={2} value={plan.summary}
          onChange={(e) => update((p) => { p.summary = e.target.value; })} /></Field>
        <div className="mt-3"><Field label="Expected outcome"><textarea className={inputCls} rows={2} value={plan.outcome}
          onChange={(e) => update((p) => { p.outcome = e.target.value; })} /></Field></div>
        <p className="mt-3 text-sm text-muted">Total estimated effort: <span className="font-mono text-text">≈ {totalHours} hours</span> (estimate, not a guarantee)</p>
        {plan.missingInfo.length > 0 && (
          <div className="mt-3 rounded-lg bg-warning/10 p-3 text-sm">
            <p className="font-medium text-warning">Missing information</p>
            <ul className="mt-1 list-inside list-disc text-muted">{plan.missingInfo.map((m, i) => <li key={i}>{m}</li>)}</ul>
          </div>
        )}
        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div><p className="font-medium">Assumptions</p>
            <ul className="mt-1 list-inside list-disc text-muted">{plan.assumptions.map((m, i) => <li key={i}>{m}</li>)}</ul></div>
          <div><p className="font-medium">Potential challenges</p>
            <ul className="mt-1 list-inside list-disc text-muted">{plan.challenges.map((m, i) => <li key={i}>{m}</li>)}</ul></div>
        </div>
      </Card>

      {plan.phases.map((phase, pi) => (
        <Card key={pi}>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">Phase {pi + 1}</Badge>
            <input className={`${inputCls} max-w-xs font-semibold`} value={phase.title} aria-label="Phase title"
              onChange={(e) => update((p) => { p.phases[pi].title = e.target.value; })} />
            {onRegeneratePhase && (
              <button className={btnOutline} disabled={busy || regenIdx !== null} onClick={async () => {
                setRegenIdx(pi);
                try { await onRegeneratePhase(pi, phase.title); } finally { setRegenIdx(null); }
              }}><RefreshCw size={15} /> {regenIdx === pi ? "Regenerating…" : "Regenerate phase"}</button>
            )}
            <button className={`${btnGhost} ms-auto text-error`} aria-label="Remove phase"
              onClick={() => update((p) => { p.phases.splice(pi, 1); })}><Trash2 size={16} /></button>
          </div>
          {phase.milestones.map((ms, mi) => (
            <div key={mi} className="mt-4 rounded-xl2 border border-border p-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium uppercase tracking-wide text-muted">Milestone</span>
                <input className={`${inputCls} max-w-md`} value={ms.title} aria-label="Milestone title"
                  onChange={(e) => update((p) => { p.phases[pi].milestones[mi].title = e.target.value; })} />
              </div>
              <div className="mt-3 space-y-2">
                {ms.tasks.map((task, ti) => (
                  <div key={task.key} className="rounded-lg bg-surface2 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <input className={`${inputCls} min-w-[200px] flex-1`} value={task.title} aria-label="Task title"
                        onChange={(e) => update((p) => { p.phases[pi].milestones[mi].tasks[ti].title = e.target.value; })} />
                      <select className="rounded-lg border border-border bg-bg2 px-2 py-2 text-sm" value={task.priority} aria-label="Priority"
                        onChange={(e) => update((p) => { p.phases[pi].milestones[mi].tasks[ti].priority = e.target.value; })}>
                        {["low", "medium", "high", "urgent"].map((x) => <option key={x} value={x}>{x}</option>)}
                      </select>
                      <label className="flex items-center gap-1 text-xs text-muted">est.
                        <input type="number" min={0.25} step={0.25} className="w-20 rounded-lg border border-border bg-bg2 px-2 py-2 text-sm" value={task.estimateHours}
                          onChange={(e) => update((p) => { p.phases[pi].milestones[mi].tasks[ti].estimateHours = Number(e.target.value); })} /> h
                      </label>
                      <button className={btnGhost} aria-label="Move task up" disabled={ti === 0}
                        onClick={() => update((p) => { const a = p.phases[pi].milestones[mi].tasks; [a[ti - 1], a[ti]] = [a[ti], a[ti - 1]]; })}><ArrowUp size={15} /></button>
                      <button className={btnGhost} aria-label="Move task down" disabled={ti === ms.tasks.length - 1}
                        onClick={() => update((p) => { const a = p.phases[pi].milestones[mi].tasks; [a[ti + 1], a[ti]] = [a[ti], a[ti + 1]]; })}><ArrowDown size={15} /></button>
                      <button className={`${btnGhost} text-error`} aria-label="Remove task"
                        onClick={() => update((p) => { p.phases[pi].milestones[mi].tasks.splice(ti, 1); })}><Trash2 size={15} /></button>
                    </div>
                    <div className="mt-2 grid gap-2 text-sm sm:grid-cols-2">
                      <Field label="Expected output"><input className={inputCls} value={task.expectedOutput}
                        onChange={(e) => update((p) => { p.phases[pi].milestones[mi].tasks[ti].expectedOutput = e.target.value; })} /></Field>
                      <Field label="Acceptance criteria"><input className={inputCls} value={task.acceptanceCriteria}
                        onChange={(e) => update((p) => { p.phases[pi].milestones[mi].tasks[ti].acceptanceCriteria = e.target.value; })} /></Field>
                    </div>
                    <p className="mt-1.5 text-xs text-muted">
                      {task.dependsOnKeys.length ? `Depends on: ${task.dependsOnKeys.join(", ")} · ` : ""}
                      {task.deliverable ? `Deliverable (proof): ${task.deliverable.title}` : "No deliverable"}
                    </p>
                  </div>
                ))}
              </div>
              <button className={`${btnOutline} mt-3`} onClick={() => update((p) => { p.phases[pi].milestones[mi].tasks.push(newTask()); })}>
                <Plus size={15} /> Add task
              </button>
            </div>
          ))}
        </Card>
      ))}
      <button className={btnOutline} onClick={() => update((p) => {
        p.phases.push({ title: "New phase", description: "", milestones: [{ title: "New milestone", description: "", tasks: [newTask()] }] });
      })}><Plus size={15} /> Add phase</button>
    </div>
  );
}
export { btnPrimary };

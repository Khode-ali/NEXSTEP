"use client";
import React, { useMemo, useState } from "react";
import { GitBranch, History, Plus, Trash2 } from "lucide-react";
import { api, fmtDate, titleCase } from "@/lib/client";
import { Badge, Card, Empty, ErrorBox, Field, Modal, Skeleton, StatusBadge, btnGhost, btnOutline, btnPrimary, inputCls, useAsync } from "@/components/ui";
import { useApp } from "@/components/shell";
import type { TaskT } from "./task-modal";

export function RoadmapPanel({ projectId, phases, milestones, tasks, dependencies, readOnly, onChanged }: {
  projectId: string; phases: Record<string, unknown>[]; milestones: Record<string, unknown>[];
  tasks: TaskT[]; dependencies: Record<string, unknown>[]; readOnly: boolean; onChanged: () => void;
}) {
  const { toast } = useApp();
  const [phaseOpen, setPhaseOpen] = useState(false);
  const [msOpen, setMsOpen] = useState(false);
  const [compare, setCompare] = useState<Record<string, unknown> | null>(null);
  const [selA, setSelA] = useState(""); const [selB, setSelB] = useState("");
  const { data: roadmap, error, loading, reload } = useAsync(
    () => api<{ analysis: Record<string, unknown>; versions: Record<string, unknown>[]; changes: Record<string, unknown>[] }>(`/api/projects/${projectId}/roadmap`),
    [projectId, tasks.length, milestones.length]);

  const act = async (action: string, body: Record<string, unknown> = {}) => {
    try {
      const r = await api<Record<string, unknown>>(`/api/projects/${projectId}/roadmap`, { body: { action, ...body } });
      toast(`Roadmap: ${action} applied`);
      reload(); onChanged();
      return r;
    } catch (e) { toast(e instanceof Error ? e.message : "Failed", "error"); }
  };
  const a = roadmap?.analysis;
  return (
    <div className="space-y-5">
      <Card>
        <h3 className="font-semibold">Adaptive roadmap</h3>
        {loading && <Skeleton rows={2} />}
        {error && <ErrorBox message={error} retry={reload} />}
        {a && (
          <>
            <p className="mt-2 text-sm text-muted">{String(a.recommendation)}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              <Badge>Planned by now: {String(a.plannedByNow)}</Badge>
              <Badge tone="success">Completed by now: {String(a.completedByNow)}</Badge>
              <Badge tone={Number(a.overdueCount) ? "error" : "success"}>Overdue: {String(a.overdueCount)}</Badge>
              <Badge>Open: {String(a.openCount)}</Badge>
              <Badge tone={Number(a.milestonesOverdue) ? "warning" : "muted"}>Milestones overdue: {String(a.milestonesOverdue)}</Badge>
            </div>
            {!readOnly && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button className={btnOutline} onClick={() => act("keep")}>Keep original roadmap</button>
                <button className={btnOutline} disabled={!Number(a.suggestedShiftDays)}
                  onClick={() => act("adjust", { days: Number(a.suggestedShiftDays) })}>
                  Adjust affected deadlines (+{String(a.suggestedShiftDays || 0)}d)
                </button>
                <button className={btnOutline} onClick={() => act("reorganize")}>Reorganize remaining tasks</button>
              </div>
            )}
            <p className="mt-2 text-xs text-muted">Nothing changes silently — every action above requires your click and writes a roadmap version + change history entry. Regenerate a phase from the Goal Decomposer plan editor.</p>
          </>
        )}
      </Card>

      <section>
        <div className="mb-3 flex items-center gap-2">
          <h3 className="text-lg font-semibold">Phases & milestones</h3>
          {!readOnly && <>
            <button className={`${btnOutline} ms-auto`} onClick={() => setPhaseOpen(true)}><Plus size={15} /> Phase</button>
            <button className={btnOutline} onClick={() => setMsOpen(true)}><Plus size={15} /> Milestone</button>
          </>}
        </div>
        {phases.length === 0 && milestones.length === 0 && <Empty title="No phases or milestones yet" body="Add structure here, or generate a roadmap from the Goal Decomposer." />}
        <div className="space-y-3">
          {phases.map((ph, i) => (
            <Card key={String(ph.id)}>
              <div className="flex items-center gap-2">
                <Badge tone="accent">Phase {i + 1}</Badge>
                <p className="font-semibold">{String(ph.title)}</p>
                {!readOnly && <button className={`${btnGhost} ms-auto text-error`} aria-label="Delete phase" onClick={async () => {
                  await api(`/api/phases/${ph.id}`, { method: "DELETE" }).catch((e) => toast(e.message, "error")); onChanged();
                }}><Trash2 size={15} /></button>}
              </div>
              {!!ph.description && <p className="mt-1 text-sm text-muted">{String(ph.description)}</p>}
              <MilestoneList milestones={milestones.filter((m) => m.phaseId === ph.id)} tasks={tasks} readOnly={readOnly} onChanged={onChanged} />
            </Card>
          ))}
          {milestones.some((m) => !m.phaseId) && (
            <Card>
              <p className="font-semibold">Milestones without a phase</p>
              <MilestoneList milestones={milestones.filter((m) => !m.phaseId)} tasks={tasks} readOnly={readOnly} onChanged={onChanged} />
            </Card>
          )}
        </div>
      </section>

      <Card>
        <h3 className="flex items-center gap-2 font-semibold"><GitBranch size={17} className="text-accent" /> Dependency graph</h3>
        <p className="mt-1 text-xs text-muted">Arrows point from prerequisite to the task it unblocks. Blocked tasks are highlighted.</p>
        <DependencyGraph tasks={tasks} dependencies={dependencies} />
      </Card>

      <Card>
        <h3 className="flex items-center gap-2 font-semibold"><History size={17} className="text-accent" /> Roadmap versions & change history</h3>
        {(roadmap?.versions || []).length === 0 && <p className="mt-2 text-sm text-muted">No versions recorded yet.</p>}
        <ul className="mt-3 space-y-2 text-sm">
          {(roadmap?.versions || []).map((v) => (
            <li key={String(v.id)} className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{String(v.label)}</span>
              <span className="text-xs text-muted">{String(v.createdAt).slice(0, 16).replace("T", " ")}</span>
              <span className="ms-auto flex items-center gap-2 text-xs">
                <label>from <input type="radio" name="cmpA" checked={selA === v.id} onChange={() => setSelA(String(v.id))} /></label>
                <label>to <input type="radio" name="cmpB" checked={selB === v.id} onChange={() => setSelB(String(v.id))} /></label>
              </span>
            </li>
          ))}
        </ul>
        {(roadmap?.versions || []).length >= 2 && (
          <button className={`${btnOutline} mt-3`} disabled={!selA || !selB || selA === selB} onClick={async () => {
            try { setCompare(await api(`/api/projects/${projectId}/roadmap?compareA=${selA}&compareB=${selB}`)); }
            catch (e) { toast(e instanceof Error ? e.message : "Compare failed", "error"); }
          }}>Compare selected versions</button>
        )}
        {compare && (
          <div className="mt-3 rounded-lg bg-surface2 p-3 text-sm">
            <p className="font-medium">{String((compare.from as Record<string, unknown>).label)} → {String((compare.to as Record<string, unknown>).label)}</p>
            <ul className="mt-2 space-y-1">
              {(compare.tasks as Record<string, unknown>[]).filter((t) => t.changed).map((t, i) => (
                <li key={i}>{String(t.title)}: <span className="text-muted">{String(t.from)}</span> → {String(t.to)}</li>
              ))}
              {(compare.tasks as Record<string, unknown>[]).every((t) => !t.changed) && <li className="text-muted">No task changes between these versions.</li>}
            </ul>
          </div>
        )}
        <ul className="mt-4 space-y-1.5 border-t border-border pt-3 text-sm text-muted">
          {(roadmap?.changes || []).map((c) => (
            <li key={String(c.id)}>{String(c.description)} <span className="text-xs">· {String(c.createdAt).slice(0, 10)}</span></li>
          ))}
        </ul>
      </Card>

      {phaseOpen && <AddPhase projectId={projectId} onClose={() => setPhaseOpen(false)} onDone={() => { setPhaseOpen(false); onChanged(); }} />}
      {msOpen && <AddMilestone projectId={projectId} phases={phases} onClose={() => setMsOpen(false)} onDone={() => { setMsOpen(false); onChanged(); }} />}
    </div>
  );
}
function MilestoneList({ milestones, tasks, readOnly, onChanged }: {
  milestones: Record<string, unknown>[]; tasks: TaskT[]; readOnly: boolean; onChanged: () => void;
}) {
  const { toast } = useApp();
  if (!milestones.length) return <p className="mt-2 text-sm text-muted">No milestones in this phase.</p>;
  return (
    <ul className="mt-3 space-y-2">
      {milestones.map((m) => {
        const mTasks = tasks.filter((t) => t.milestoneId === m.id);
        const done = mTasks.filter((t) => t.status === "completed").length;
        return (
          <li key={String(m.id)} className="flex flex-wrap items-center gap-2 rounded-lg bg-surface2 px-3 py-2.5 text-sm">
            <span className="font-medium">{String(m.title)}</span>
            <StatusBadge status={String(m.status)} />
            <span className="text-xs text-muted">{done}/{mTasks.length} tasks{m.dueDate ? ` · due ${fmtDate(String(m.dueDate))}` : ""}</span>
            {!readOnly && (
              <span className="ms-auto flex items-center gap-1">
                <select className="rounded-lg border border-border bg-bg2 px-2 py-1.5 text-xs" value={String(m.status)}
                  aria-label="Milestone status"
                  onChange={async (e) => {
                    try { await api(`/api/milestones/${m.id}`, { method: "PATCH", body: { status: e.target.value } }); toast("Milestone updated"); onChanged(); }
                    catch (err) { toast(err instanceof Error ? err.message : "Failed", "error"); }
                  }}>
                  {["pending", "in_progress", "completed", "missed"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
                </select>
                <button className={`${btnGhost} !min-h-0 p-1.5 text-error`} aria-label="Delete milestone" onClick={async () => {
                  await api(`/api/milestones/${m.id}`, { method: "DELETE" }).catch((e) => toast(e.message, "error")); onChanged();
                }}><Trash2 size={14} /></button>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
export function DependencyGraph({ tasks, dependencies }: { tasks: TaskT[]; dependencies: Record<string, unknown>[] }) {
  const layout = useMemo(() => {
    const depth = new Map<string, number>();
    const depsOf = (tid: string) => dependencies.filter((d) => d.taskId === tid).map((d) => String(d.dependsOnId));
    const calc = (tid: string, guard = new Set<string>()): number => {
      if (depth.has(tid)) return depth.get(tid)!;
      if (guard.has(tid)) return 0;
      guard.add(tid);
      const ds = depsOf(tid).filter((d) => tasks.some((t) => t.id === d));
      const v = ds.length ? Math.max(...ds.map((d) => calc(d, guard))) + 1 : 0;
      depth.set(tid, v);
      return v;
    };
    tasks.forEach((t) => calc(t.id));
    const columns = new Map<number, TaskT[]>();
    tasks.forEach((t) => { const d = depth.get(t.id) || 0; columns.set(d, [...(columns.get(d) || []), t]); });
    const pos = new Map<string, { x: number; y: number }>();
    [...columns.entries()].forEach(([d, col]) => col.forEach((t, i) => pos.set(t.id, { x: 20 + d * 230, y: 20 + i * 64 })));
    const width = 40 + (Math.max(0, ...columns.keys()) + 1) * 230;
    const height = 40 + Math.max(1, ...[...columns.values()].map((c) => c.length)) * 64;
    return { pos, width, height };
  }, [tasks, dependencies]);
  if (!tasks.length) return <p className="mt-3 text-sm text-muted">No tasks yet.</p>;
  return (
    <div className="mt-3 overflow-x-auto scrollbar-thin">
      <svg width={layout.width} height={layout.height} role="img" aria-label={`Dependency graph with ${tasks.length} tasks and ${dependencies.length} dependencies`}>
        <defs>
          <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
            <path d="M0,0 L7,3 L0,6 z" fill="var(--muted)" />
          </marker>
        </defs>
        {dependencies.map((d) => {
          const from = layout.pos.get(String(d.dependsOnId));
          const to = layout.pos.get(String(d.taskId));
          if (!from || !to) return null;
          return <line key={String(d.id)} x1={from.x + 200} y1={from.y + 24} x2={to.x - 4} y2={to.y + 24}
            stroke="var(--muted)" strokeWidth={1.5} markerEnd="url(#arrow)" />;
        })}
        {tasks.map((t) => {
          const p = layout.pos.get(t.id)!;
          const blocked = (t as Record<string, unknown>).blocked === true;
          return (
            <g key={t.id}>
              <rect x={p.x} y={p.y} width={200} height={48} rx={10}
                fill="var(--surface-2)" stroke={blocked ? "var(--error)" : t.status === "completed" ? "var(--success)" : "var(--border)"} strokeWidth={blocked ? 2 : 1} />
              <text x={p.x + 10} y={p.y + 20} fontSize={12} fill="var(--text)">
                {t.title.length > 26 ? `${t.title.slice(0, 26)}…` : t.title}
              </text>
              <text x={p.x + 10} y={p.y + 37} fontSize={10} fill="var(--muted)">
                {titleCase(t.status)}{blocked ? " · BLOCKED" : ""}{t.dueDate ? ` · due ${String(t.dueDate).slice(0, 10)}` : ""}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
function AddPhase({ projectId, onClose, onDone }: { projectId: string; onClose: () => void; onDone: () => void }) {
  const [title, setTitle] = useState(""); const [description, setDescription] = useState(""); const [error, setError] = useState("");
  return (
    <Modal title="Add phase" onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        try { await api("/api/phases", { body: { projectId, title, description } }); onDone(); }
        catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
      }}>
        <Field label="Title"><input className={inputCls} required value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Description"><textarea className={inputCls} rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        {error && <p className="text-sm text-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary}>Add phase</button>
        </div>
      </form>
    </Modal>
  );
}
function AddMilestone({ projectId, phases, onClose, onDone }: {
  projectId: string; phases: Record<string, unknown>[]; onClose: () => void; onDone: () => void;
}) {
  const [form, setForm] = useState({ title: "", description: "", dueDate: "", phaseId: "", weight: "1" });
  const [error, setError] = useState("");
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <Modal title="Add milestone" onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api("/api/milestones", { body: { projectId, ...form, dueDate: form.dueDate || undefined, phaseId: form.phaseId || undefined, weight: Number(form.weight) || 1 } });
          onDone();
        } catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
      }}>
        <Field label="Title"><input className={inputCls} required value={form.title} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Description"><textarea className={inputCls} rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Due date"><input type="date" className={inputCls} value={form.dueDate} onChange={(e) => set("dueDate", e.target.value)} /></Field>
          <Field label="Phase"><select className={inputCls} value={form.phaseId} onChange={(e) => set("phaseId", e.target.value)}>
            <option value="">None</option>
            {phases.map((p) => <option key={String(p.id)} value={String(p.id)}>{String(p.title)}</option>)}
          </select></Field>
          <Field label="Weight"><input type="number" min={1} max={10} className={inputCls} value={form.weight} onChange={(e) => set("weight", e.target.value)} /></Field>
        </div>
        {error && <p className="text-sm text-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary}>Add milestone</button>
        </div>
      </form>
    </Modal>
  );
}

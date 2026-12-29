"use client";
import React, { useState } from "react";
import { Paperclip, Plus, Trash2 } from "lucide-react";
import { api, fmtDate, titleCase } from "@/lib/client";
import { Badge, Field, Modal, btnGhost, btnOutline, btnPrimary, inputCls } from "@/components/ui";
import { useApp } from "@/components/shell";

export type TaskT = Record<string, unknown> & {
  id: string; title: string; status: string; priority: string; subtasks: { id: string; title: string; done: boolean }[];
  labels: string[]; blockedBy: { id: string; title: string }[]; dependsOn: string[]; actualMinutes: number;
};
const STATUSES = ["backlog", "todo", "in_progress", "blocked", "in_review", "completed"];

export function TaskModal({ task, allTasks, members, milestones, comments, readOnly, onClose, onChanged }: {
  task: TaskT; allTasks: TaskT[]; members: Record<string, unknown>[]; milestones: Record<string, unknown>[];
  comments: Record<string, unknown>[]; readOnly: boolean; onClose: () => void; onChanged: () => void;
}) {
  const { toast } = useApp();
  const [form, setForm] = useState({
    title: task.title, description: String(task.description || ""), status: task.status,
    priority: task.priority, dueDate: String(task.dueDate || "").slice(0, 10),
    estimateHours: task.estimateMinutes ? String(Number(task.estimateMinutes) / 60) : "",
    assigneeId: String(task.assigneeId || ""), milestoneId: String(task.milestoneId || ""),
    labels: task.labels.join(", "), expectedOutput: String(task.expectedOutput || ""),
    acceptanceCriteria: String(task.acceptanceCriteria || ""),
  });
  const [subtask, setSubtask] = useState("");
  const [comment, setComment] = useState("");
  const [minutes, setMinutes] = useState("");
  const [depId, setDepId] = useState("");
  const [error, setError] = useState("");
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  const run = async (fn: () => Promise<unknown>, msg?: string) => {
    setError("");
    try { await fn(); if (msg) toast(msg); onChanged(); }
    catch (e) { setError(e instanceof Error ? e.message : "Failed"); }
  };
  const taskComments = comments.filter((c) => c.taskId === task.id);
  return (
    <Modal title="Task details" onClose={onClose} wide>
      <div className="space-y-4">
        {task.blockedBy.length > 0 && (
          <p className="rounded-lg bg-error/10 p-3 text-sm text-error">
            Blocked by: {task.blockedBy.map((b) => b.title).join(", ")} — finish the prerequisite first.
          </p>
        )}
        <Field label="Title"><input className={inputCls} value={form.title} disabled={readOnly} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Description"><textarea className={inputCls} rows={2} value={form.description} disabled={readOnly} onChange={(e) => set("description", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Status"><select className={inputCls} value={form.status} disabled={readOnly} onChange={(e) => set("status", e.target.value)}>
            {STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select></Field>
          <Field label="Priority"><select className={inputCls} value={form.priority} disabled={readOnly} onChange={(e) => set("priority", e.target.value)}>
            {["low", "medium", "high", "urgent"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select></Field>
          <Field label="Due date"><input type="date" className={inputCls} value={form.dueDate} disabled={readOnly} onChange={(e) => set("dueDate", e.target.value)} /></Field>
          <Field label="Estimate (hours)"><input type="number" min={0} step={0.25} className={inputCls} value={form.estimateHours} disabled={readOnly} onChange={(e) => set("estimateHours", e.target.value)} /></Field>
          <Field label="Assignee"><select className={inputCls} value={form.assigneeId} disabled={readOnly} onChange={(e) => set("assigneeId", e.target.value)}>
            <option value="">Unassigned</option>
            {members.map((m) => <option key={String(m.userId)} value={String(m.userId)}>{String(m.name)}</option>)}
          </select></Field>
          <Field label="Milestone"><select className={inputCls} value={form.milestoneId} disabled={readOnly} onChange={(e) => set("milestoneId", e.target.value)}>
            <option value="">None</option>
            {milestones.map((m) => <option key={String(m.id)} value={String(m.id)}>{String(m.title)}</option>)}
          </select></Field>
        </div>
        <Field label="Labels (comma-separated)"><input className={inputCls} value={form.labels} disabled={readOnly} onChange={(e) => set("labels", e.target.value)} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Expected output"><input className={inputCls} value={form.expectedOutput} disabled={readOnly} onChange={(e) => set("expectedOutput", e.target.value)} /></Field>
          <Field label="Acceptance criteria"><input className={inputCls} value={form.acceptanceCriteria} disabled={readOnly} onChange={(e) => set("acceptanceCriteria", e.target.value)} /></Field>
        </div>
        {!readOnly && (
          <button className={btnPrimary} onClick={() => run(async () => {
            await api(`/api/tasks/${task.id}`, { method: "PATCH", body: {
              title: form.title, description: form.description, status: form.status, priority: form.priority,
              dueDate: form.dueDate || undefined, estimateMinutes: form.estimateHours ? Math.round(Number(form.estimateHours) * 60) : undefined,
              assigneeId: form.assigneeId || undefined, milestoneId: form.milestoneId || undefined,
              labels: form.labels.split(",").map((s) => s.trim()).filter(Boolean),
              expectedOutput: form.expectedOutput, acceptanceCriteria: form.acceptanceCriteria,
            }});
          }, "Task saved")}>Save task</button>
        )}

        <section>
          <h3 className="mb-2 font-semibold">Subtasks</h3>
          <ul className="space-y-1.5">
            {task.subtasks.map((s) => (
              <li key={s.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={s.done} disabled={readOnly}
                  onChange={() => run(() => api(`/api/tasks/${task.id}/action`, { body: { action: "subtask-toggle", subtaskId: s.id } }))} />
                <span className={s.done ? "text-muted line-through" : ""}>{s.title}</span>
                {!readOnly && <button className={`${btnGhost} ms-auto !min-h-0 p-1 text-error`} aria-label="Delete subtask"
                  onClick={() => run(() => api(`/api/tasks/${task.id}/action`, { body: { action: "subtask-delete", subtaskId: s.id } }))}><Trash2 size={14} /></button>}
              </li>
            ))}
            {task.subtasks.length === 0 && <li className="text-sm text-muted">No subtasks.</li>}
          </ul>
          {!readOnly && (
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (subtask.trim()) run(async () => {
              await api(`/api/tasks/${task.id}/action`, { body: { action: "subtask-add", title: subtask } }); setSubtask("");
            }); }}>
              <input className={inputCls} placeholder="Add subtask…" value={subtask} onChange={(e) => setSubtask(e.target.value)} />
              <button className={btnOutline}><Plus size={15} /> Add</button>
            </form>
          )}
        </section>

        <section>
          <h3 className="mb-2 font-semibold">Dependencies (finish-to-start)</h3>
          <ul className="space-y-1.5 text-sm">
            {task.dependsOn.map((dep) => {
              const target = allTasks.find((x) => x.id === dep);
              return (
                <li key={dep} className="flex items-center gap-2">
                  <span>Waits on <strong>{target?.title || dep}</strong></span>
                  {target && <Badge tone={target.status}>{titleCase(target.status)}</Badge>}
                  {!readOnly && <button className={`${btnGhost} ms-auto !min-h-0 p-1 text-error`} aria-label="Remove dependency"
                    onClick={() => run(() => api(`/api/tasks/${task.id}/action`, { body: { action: "dependency-remove", dependsOnId: dep } }), "Dependency removed")}><Trash2 size={14} /></button>}
                </li>
              );
            })}
            {task.dependsOn.length === 0 && <li className="text-muted">No prerequisites.</li>}
          </ul>
          {!readOnly && (
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (depId) run(async () => {
              await api(`/api/tasks/${task.id}/action`, { body: { action: "dependency-add", dependsOnId: depId } }); setDepId("");
            }, "Dependency added"); }}>
              <select className={inputCls} value={depId} onChange={(e) => setDepId(e.target.value)} aria-label="Depends on task">
                <option value="">Select prerequisite task…</option>
                {allTasks.filter((x) => x.id !== task.id && !task.dependsOn.includes(x.id))
                  .map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
              </select>
              <button className={btnOutline}>Add</button>
            </form>
          )}
          <p className="mt-1 text-xs text-muted">Circular dependencies are prevented with a clear error. Downstream impact: {String(task.downstreamCount ?? 0)} task(s).</p>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="mb-2 font-semibold">Time</h3>
            <p className="text-sm text-muted">Estimated {task.estimateMinutes ? `${Number(task.estimateMinutes) / 60}h` : "—"} · Actual {(task.actualMinutes / 60).toFixed(1)}h</p>
            {!readOnly && (
              <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => {
                await api(`/api/tasks/${task.id}/action`, { body: { action: "log-time", minutes: Number(minutes) } }); setMinutes("");
              }, "Time logged"); }}>
                <input type="number" min={1} className={inputCls} placeholder="Minutes" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
                <button className={btnOutline}>Log</button>
              </form>
            )}
          </div>
          <div>
            <h3 className="mb-2 font-semibold">Attachment</h3>
            {!readOnly ? (
              <label className={`${btnOutline} cursor-pointer`}>
                <Paperclip size={15} /> Upload file
                <input type="file" className="hidden" onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const fd = new FormData();
                  fd.append("file", file); fd.append("projectId", String(task.projectId)); fd.append("taskId", task.id);
                  try {
                    const res = await fetch("/api/uploads", { method: "POST", body: fd });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.error || "Upload failed");
                    toast(`Uploaded ${data.filename} — download via /api/uploads/${data.id}`);
                    onChanged();
                  } catch (err) { setError(err instanceof Error ? err.message : "Upload failed"); }
                }} />
              </label>
            ) : <p className="text-sm text-muted">Read-only role.</p>}
          </div>
        </section>

        <section>
          <h3 className="mb-2 font-semibold">Comments</h3>
          <ul className="space-y-2 text-sm">
            {taskComments.map((c) => (
              <li key={String(c.id)} className="rounded-lg bg-surface2 p-2.5">
                <span className="font-medium">{String(c.authorName)}</span>
                <span className="ms-2 text-xs text-muted">{fmtDate(String(c.createdAt))}</span>
                <p className="mt-0.5 whitespace-pre-wrap">{String(c.body)}</p>
              </li>
            ))}
            {taskComments.length === 0 && <li className="text-muted">No comments yet.</li>}
          </ul>
          {!readOnly && (
            <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (comment.trim()) run(async () => {
              await api(`/api/tasks/${task.id}/action`, { body: { action: "comment", body: comment } }); setComment("");
            }); }}>
              <input className={inputCls} placeholder="Write a comment…" value={comment} onChange={(e) => setComment(e.target.value)} />
              <button className={btnOutline}>Post</button>
            </form>
          )}
        </section>
        {error && <p className="text-sm text-error" role="alert">{error}</p>}
        {!readOnly && (
          <button className={`${btnGhost} text-error`} onClick={() => run(async () => {
            await api(`/api/tasks/${task.id}`, { method: "DELETE" }); onClose();
          }, "Task deleted")}><Trash2 size={15} /> Delete task</button>
        )}
      </div>
    </Modal>
  );
}

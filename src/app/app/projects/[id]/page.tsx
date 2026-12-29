"use client";
import React, { use, useState } from "react";
import Link from "next/link";
import { AlertTriangle, LayoutGrid, List, Plus, UserPlus } from "lucide-react";
import { api, fmtDate, titleCase } from "@/lib/client";
import {
  Badge, Card, Empty, ErrorBox, Field, Modal, PriorityBadge, ProgressBar, Skeleton, StatusBadge,
  btnGhost, btnOutline, btnPrimary, inputCls, useAsync,
} from "@/components/ui";
import { useApp } from "@/components/shell";
import { TaskModal, TaskT } from "@/components/project/task-modal";
import { DeliverablesPanel } from "@/components/project/deliverables-panel";
import { RoadmapPanel } from "@/components/project/roadmap-panel";
import { IntelligencePanel } from "@/components/project/intelligence-panel";

const STATUSES = ["backlog", "todo", "in_progress", "blocked", "in_review", "completed"];
type Detail = Record<string, unknown> & {
  project: Record<string, unknown> & { progress: Record<string, number | null> };
  role: string; members: Record<string, unknown>[]; phases: Record<string, unknown>[];
  milestones: Record<string, unknown>[]; tasks: TaskT[]; dependencies: Record<string, unknown>[];
  comments: Record<string, unknown>[]; reality: never; roadmap: Record<string, unknown>;
};
export default function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { t, toast } = useApp();
  const { data, error, loading, reload } = useAsync(() => api<Detail>(`/api/projects/${id}`), [id]);
  const { data: meData } = useAsync(() => api<{ ai: { configured: boolean } }>("/api/auth/me"));
  const [tab, setTab] = useState("overview");
  const [taskView, setTaskView] = useState<"list" | "kanban">("list");
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("all");

  if (loading) return <Skeleton rows={5} />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data) return null;
  const p = data.project;
  const readOnly = data.role === "viewer";
  const tasks = data.tasks.filter((x) => statusFilter === "all" || x.status === statusFilter);
  const openTask = data.tasks.find((x) => x.id === openTaskId) || null;
  const tabs = [
    ["overview", t("overview")], ["roadmap", t("roadmap")], ["deliverables", t("proofOfProgress")],
    ["intelligence", t("intelligence")], ["activity", t("activity")], ["settings", t("settings")],
  ] as const;

  const moveTask = async (taskId: string, status: string) => {
    try {
      await api(`/api/tasks/${taskId}`, { method: "PATCH", body: { status } });
      toast(`Task moved to ${titleCase(status)}`);
      reload();
    } catch (e) { toast(e instanceof Error ? e.message : "Move failed", "error"); }
  };

  return (
    <div className="space-y-5">
      <div>
        <Link href="/app/projects" className="text-sm text-muted hover:text-accent">← {t("projects")}</Link>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className="h-3.5 w-3.5 rounded-full" style={{ background: String(p.color) }} />
          <h1 className="text-2xl font-bold">{String(p.title)}</h1>
          {!!p.demo && <Badge tone="warning">DEMO</Badge>}
          <StatusBadge status={String(p.status)} />
          <PriorityBadge priority={String(p.priority)} />
          <Badge tone="accent">Your role: {data.role}</Badge>
          <span className="ms-auto flex gap-2">
            {!readOnly && <button className={btnOutline} onClick={() => setInviteOpen(true)}><UserPlus size={15} /> Invite</button>}
            {!readOnly && <button className={btnPrimary} onClick={() => setCreateTaskOpen(true)}><Plus size={15} /> Task</button>}
          </span>
        </div>
        {!!p.description && <p className="mt-1 max-w-3xl text-sm text-muted">{String(p.description)}</p>}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card><ProgressBar value={p.progress.overall as number} label="Overall progress (weighted model)" />
            <p className="mt-1 text-[11px] text-muted">50% weighted tasks + 25% milestones + 25% accepted proof</p></Card>
          <Card><ProgressBar value={p.progress.taskPercent as number | null} label="Task completion" /></Card>
          <Card><ProgressBar value={p.progress.milestonePercent as number | null} label="Milestone completion" /></Card>
          <Card><ProgressBar value={p.progress.deliverablePercent as number | null} label="Deliverable acceptance" /></Card>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto border-b border-border scrollbar-thin" role="tablist" aria-label="Project sections">
        {tabs.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm ${tab === key ? "border-accent font-medium text-accent" : "border-transparent text-muted hover:text-text"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{t("tasks")}</h2>
            <Badge>{data.tasks.filter((x) => x.status === "completed").length}/{data.tasks.length} done</Badge>
            <div className="ms-auto flex items-center gap-2">
              <select className="rounded-lg border border-border bg-bg2 px-2 py-2 text-sm" value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter tasks by status">
                <option value="all">All statuses</option>
                {STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
              </select>
              <div className="flex rounded-lg border border-border p-0.5">
                <button className={`rounded-md p-2 ${taskView === "list" ? "bg-accent/15 text-accent" : "text-muted"}`}
                  aria-label="List view" onClick={() => setTaskView("list")}><List size={16} /></button>
                <button className={`rounded-md p-2 ${taskView === "kanban" ? "bg-accent/15 text-accent" : "text-muted"}`}
                  aria-label="Kanban view" onClick={() => setTaskView("kanban")}><LayoutGrid size={16} /></button>
              </div>
            </div>
          </div>
          {data.tasks.length === 0 && (
            <Empty title="No tasks yet" body="Add tasks manually or generate a full roadmap from the Goal Decomposer."
              action={!readOnly ? <button className={btnPrimary} onClick={() => setCreateTaskOpen(true)}>Add first task</button> : undefined} />
          )}
          {taskView === "list" && data.tasks.length > 0 && (
            <Card className="!p-0">
              <ul className="divide-y divide-border">
                {tasks.map((task) => (
                  <li key={task.id}>
                    <TaskRow task={task} readOnly={readOnly} onOpen={() => setOpenTaskId(task.id)}
                      onStatus={(s) => moveTask(task.id, s)} />
                  </li>
                ))}
                {tasks.length === 0 && <li className="p-4 text-sm text-muted">No tasks with this status.</li>}
              </ul>
            </Card>
          )}
          {taskView === "kanban" && (
            <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-thin">
              {STATUSES.map((status) => (
                <div key={status} className="w-64 shrink-0 rounded-xl2 border border-border bg-bg2 p-2.5"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => { if (dragId && !readOnly) moveTask(dragId, status); setDragId(null); }}>
                  <p className="mb-2 flex items-center gap-2 px-1 text-sm font-semibold">
                    {titleCase(status)} <Badge>{data.tasks.filter((x) => x.status === status).length}</Badge>
                  </p>
                  <div className="space-y-2">
                    {data.tasks.filter((x) => x.status === status).map((task) => (
                      <div key={task.id} draggable={!readOnly} onDragStart={() => setDragId(task.id)}
                        className="cursor-pointer rounded-lg border border-border bg-surface p-3 text-sm hover:border-accent/60"
                        onClick={() => setOpenTaskId(task.id)}>
                        <p className="font-medium">{task.title}</p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          <PriorityBadge priority={task.priority} />
                          {(task as Record<string, unknown>).blocked === true && <Badge tone="error">Blocked</Badge>}
                          {(task as Record<string, unknown>).overdue === true && <Badge tone="error">Overdue</Badge>}
                        </div>
                        <p className="mt-1.5 text-xs text-muted">
                          {task.dueDate ? `Due ${fmtDate(String(task.dueDate))}` : "No due date"}
                          {task.assigneeName ? ` · ${String(task.assigneeName)}` : ""}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          <p className="text-xs text-muted">Drag cards between columns, or use the status menu on each task (keyboard friendly).</p>
        </div>
      )}

      {tab === "roadmap" && (
        <RoadmapPanel projectId={id} phases={data.phases} milestones={data.milestones}
          tasks={data.tasks} dependencies={data.dependencies} readOnly={readOnly} onChanged={reload} />
      )}
      {tab === "deliverables" && (
        <DeliverablesPanel projectId={id} milestones={data.milestones} tasks={data.tasks as never}
          readOnly={readOnly} aiConfigured={meData?.ai.configured} />
      )}
      {tab === "intelligence" && <IntelligencePanel projectId={id} reality={data.reality as never} />}
      {tab === "activity" && <ProjectActivity projectId={id} />}
      {tab === "settings" && (
        <ProjectSettings project={p} members={data.members} readOnly={readOnly} role={data.role}
          onChanged={reload} onInvite={() => setInviteOpen(true)} />
      )}

      {openTask && (
        <TaskModal task={openTask} allTasks={data.tasks} members={data.members} milestones={data.milestones}
          comments={data.comments} readOnly={readOnly} onClose={() => setOpenTaskId(null)} onChanged={reload} />
      )}
      {createTaskOpen && (
        <CreateTask projectId={id} milestones={data.milestones} members={data.members}
          onClose={() => setCreateTaskOpen(false)} onDone={() => { setCreateTaskOpen(false); reload(); }} />
      )}
      {inviteOpen && <InviteModal projectId={id} onClose={() => setInviteOpen(false)} onDone={() => { setInviteOpen(false); reload(); }} />}
    </div>
  );
}
function TaskRow({ task, readOnly, onOpen, onStatus }: {
  task: TaskT; readOnly: boolean; onOpen: () => void; onStatus: (s: string) => void;
}) {
  const blocked = (task as Record<string, unknown>).blocked === true;
  const overdue = (task as Record<string, unknown>).overdue === true;
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-3">
      <input type="checkbox" checked={task.status === "completed"} disabled={readOnly}
        aria-label={`Mark "${task.title}" complete`}
        onChange={(e) => onStatus(e.target.checked ? "completed" : "todo")} />
      <button className="min-w-0 text-start" onClick={onOpen}>
        <span className={`font-medium hover:text-accent ${task.status === "completed" ? "text-muted line-through" : ""}`}>{task.title}</span>
        <span className="block text-xs text-muted">
          {task.dueDate ? `Due ${fmtDate(String(task.dueDate))}` : "No due date"}
          {task.assigneeName ? ` · ${String(task.assigneeName)}` : ""}
          {task.estimateMinutes ? ` · est. ${Number(task.estimateMinutes) / 60}h` : ""}
          {task.subtasks.length ? ` · ${task.subtasks.filter((s) => s.done).length}/${task.subtasks.length} subtasks` : ""}
        </span>
      </button>
      <span className="ms-auto flex items-center gap-1.5">
        {blocked && <Badge tone="error"><AlertTriangle size={11} className="me-0.5" /> Blocked</Badge>}
        {overdue && <Badge tone="error">Overdue</Badge>}
        <PriorityBadge priority={task.priority} />
        <select className="rounded-lg border border-border bg-bg2 px-2 py-1.5 text-xs" value={task.status}
          disabled={readOnly} aria-label="Task status" onChange={(e) => onStatus(e.target.value)}>
          {STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
        </select>
      </span>
    </div>
  );
}
function CreateTask({ projectId, milestones, members, onClose, onDone }: {
  projectId: string; milestones: Record<string, unknown>[]; members: Record<string, unknown>[];
  onClose: () => void; onDone: () => void;
}) {
  const { toast } = useApp();
  const [form, setForm] = useState({ title: "", description: "", priority: "medium", status: "todo", dueDate: "", estimateHours: "", milestoneId: "", assigneeId: "", labels: "" });
  const [error, setError] = useState("");
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <Modal title="New task" onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api("/api/tasks", { body: {
            projectId, title: form.title, description: form.description, priority: form.priority, status: form.status,
            dueDate: form.dueDate || undefined, milestoneId: form.milestoneId || undefined,
            assigneeId: form.assigneeId || undefined,
            estimateMinutes: form.estimateHours ? Math.round(Number(form.estimateHours) * 60) : undefined,
            labels: form.labels.split(",").map((s) => s.trim()).filter(Boolean),
          }});
          toast("Task created"); onDone();
        } catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
      }}>
        <Field label="Title"><input className={inputCls} required value={form.title} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Description"><textarea className={inputCls} rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Status"><select className={inputCls} value={form.status} onChange={(e) => set("status", e.target.value)}>
            {STATUSES.map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select></Field>
          <Field label="Priority"><select className={inputCls} value={form.priority} onChange={(e) => set("priority", e.target.value)}>
            {["low", "medium", "high", "urgent"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select></Field>
          <Field label="Due date"><input type="date" className={inputCls} value={form.dueDate} onChange={(e) => set("dueDate", e.target.value)} /></Field>
          <Field label="Estimate (hours)"><input type="number" min={0} step={0.25} className={inputCls} value={form.estimateHours} onChange={(e) => set("estimateHours", e.target.value)} /></Field>
          <Field label="Milestone"><select className={inputCls} value={form.milestoneId} onChange={(e) => set("milestoneId", e.target.value)}>
            <option value="">None</option>
            {milestones.map((m) => <option key={String(m.id)} value={String(m.id)}>{String(m.title)}</option>)}
          </select></Field>
          <Field label="Assignee"><select className={inputCls} value={form.assigneeId} onChange={(e) => set("assigneeId", e.target.value)}>
            <option value="">Unassigned</option>
            {members.map((m) => <option key={String(m.userId)} value={String(m.userId)}>{String(m.name)}</option>)}
          </select></Field>
        </div>
        <Field label="Labels (comma-separated)"><input className={inputCls} value={form.labels} onChange={(e) => set("labels", e.target.value)} /></Field>
        {error && <p className="text-sm text-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary}>Create task</button>
        </div>
      </form>
    </Modal>
  );
}
function InviteModal({ projectId, onClose, onDone }: { projectId: string; onClose: () => void; onDone: () => void }) {
  const { toast } = useApp();
  const [email, setEmail] = useState(""); const [role, setRole] = useState("member"); const [error, setError] = useState("");
  return (
    <Modal title="Invite collaborator" onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api(`/api/projects/${projectId}/action`, { body: { action: "invite", email, role } });
          toast("Collaborator added"); onDone();
        } catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
      }}>
        <p className="text-sm text-muted">The person must already have a NEXSTEP account. For people without an account, invite them to a workspace with a shareable code.</p>
        <Field label="Email"><input type="email" className={inputCls} required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Role"><select className={inputCls} value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="admin">Admin</option><option value="member">Member</option><option value="viewer">Viewer (read-only)</option>
        </select></Field>
        {error && <p className="text-sm text-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary}>Add collaborator</button>
        </div>
      </form>
    </Modal>
  );
}
function ProjectActivity({ projectId }: { projectId: string }) {
  const { data, error, loading, reload } = useAsync(
    () => api<{ items: Record<string, unknown>[] }>(`/api/activity?projectId=${projectId}`), [projectId]);
  if (loading) return <Skeleton rows={3} />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data?.items.length) return <Empty title="No activity yet" />;
  return (
    <Card>
      <ul className="space-y-2.5 text-sm">
        {data.items.map((a) => (
          <li key={String(a.id)} className="flex flex-wrap gap-2">
            <span className="font-medium">{String(a.actorName)}</span>
            <span className="text-muted">{String(a.title)}</span>
            <span className="ms-auto text-xs text-muted">{String(a.createdAt).slice(0, 16).replace("T", " ")}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
function ProjectSettings({ project, members, readOnly, role, onChanged, onInvite }: {
  project: Record<string, unknown>; members: Record<string, unknown>[]; readOnly: boolean; role: string;
  onChanged: () => void; onInvite: () => void;
}) {
  const { toast } = useApp();
  const [form, setForm] = useState({
    title: String(project.title), description: String(project.description || ""),
    status: String(project.status), priority: String(project.priority),
    targetDate: String(project.targetDate || "").slice(0, 10), color: String(project.color || "#7C8CFF"),
    tags: (project.tags as string[]).join(", "),
  });
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <h3 className="mb-3 font-semibold">Project settings</h3>
        <form className="space-y-3" onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api(`/api/projects/${project.id}`, { method: "PATCH", body: {
              ...form, targetDate: form.targetDate || undefined,
              tags: form.tags.split(",").map((s) => s.trim()).filter(Boolean),
            }});
            toast("Project saved"); onChanged();
          } catch (err) { toast(err instanceof Error ? err.message : "Failed", "error"); }
        }}>
          <Field label="Title"><input className={inputCls} value={form.title} disabled={readOnly} onChange={(e) => set("title", e.target.value)} /></Field>
          <Field label="Description"><textarea className={inputCls} rows={2} value={form.description} disabled={readOnly} onChange={(e) => set("description", e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Status"><select className={inputCls} value={form.status} disabled={readOnly} onChange={(e) => set("status", e.target.value)}>
              {["active", "paused", "completed", "archived"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select></Field>
            <Field label="Priority"><select className={inputCls} value={form.priority} disabled={readOnly} onChange={(e) => set("priority", e.target.value)}>
              {["low", "medium", "high", "urgent"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}</select></Field>
            <Field label="Target date"><input type="date" className={inputCls} value={form.targetDate} disabled={readOnly} onChange={(e) => set("targetDate", e.target.value)} /></Field>
            <Field label="Cover color"><input type="color" className="h-10 w-full rounded-lg border border-border bg-bg2" value={form.color} disabled={readOnly} onChange={(e) => set("color", e.target.value)} /></Field>
          </div>
          <Field label="Tags (comma-separated)"><input className={inputCls} value={form.tags} disabled={readOnly} onChange={(e) => set("tags", e.target.value)} /></Field>
          {!readOnly && <button className={btnPrimary}>Save settings</button>}
          {readOnly && <p className="text-sm text-muted">Your viewer role is read-only.</p>}
        </form>
      </Card>
      <Card>
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Members</h3>
          {!readOnly && <button className={btnOutline} onClick={onInvite}><UserPlus size={15} /> Invite</button>}
        </div>
        <ul className="mt-3 space-y-2 text-sm">
          {members.map((m) => (
            <li key={String(m.userId)} className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/20 font-semibold text-accent">
                {String(m.name).slice(0, 1).toUpperCase()}
              </span>
              <span>{String(m.name)}<span className="block text-xs text-muted">{String(m.email)}</span></span>
              <span className="ms-auto"><Badge tone="accent">{String(m.role)}</Badge></span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">Your role: {role}. Roles are enforced server-side; viewers cannot modify anything.</p>
      </Card>
    </div>
  );
}

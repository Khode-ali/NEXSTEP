"use client";
import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Archive, CalendarDays, Copy, LayoutGrid, List, Map, Plus, RotateCcw, Rows3, Trash2 } from "lucide-react";
import { api, fmtDate, titleCase } from "@/lib/client";
import { Badge, Card, Confirm, Empty, ErrorBox, Field, Modal, ProgressBar, Skeleton, StatusBadge, btnGhost, btnOutline, btnPrimary, inputCls, useAsync } from "@/components/ui";
import { useApp } from "@/components/shell";

type P = Record<string, unknown> & { progress: { overall: number; taskPercent: number | null; milestonePercent: number | null; deliverablePercent: number | null } };
const VIEWS = [
  ["list", "List", List], ["kanban", "Kanban", LayoutGrid], ["timeline", "Timeline", Rows3],
  ["calendar", "Calendar", CalendarDays], ["roadmap", "Roadmap", Map],
] as const;

function ProjectsInner() {
  const { t, toast } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const { data, error, loading, reload } = useAsync(() => api<{ projects: P[] }>("/api/projects"));
  const [view, setView] = useState<string>("list");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("updated");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(params.get("new") === "1");
  const [confirmDelete, setConfirmDelete] = useState<P | null>(null);
  useEffect(() => { if (params.get("new") === "1") setCreateOpen(true); }, [params]);

  const projects = useMemo(() => {
    let list = data?.projects || [];
    if (filter !== "all") list = list.filter((p) => p.status === filter || p.category === filter);
    if (search) list = list.filter((p) => `${p.title} ${p.description}`.toLowerCase().includes(search.toLowerCase()));
    return [...list].sort((a, b) =>
      sort === "title" ? String(a.title).localeCompare(String(b.title))
      : sort === "target" ? String(a.targetDate || "9999").localeCompare(String(b.targetDate || "9999"))
      : sort === "progress" ? b.progress.overall - a.progress.overall
      : String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }, [data, filter, sort, search]);

  const act = async (p: P, action: string) => {
    try {
      const r = await api<Record<string, unknown>>(`/api/projects/${p.id}/action`, { body: { action } });
      toast(action === "duplicate" ? "Project duplicated" : `Project ${action}d`);
      if (action === "duplicate" && r.id) router.push(`/app/projects/${r.id}`);
      reload();
    } catch (e) { toast(e instanceof Error ? e.message : "Action failed", "error"); }
  };

  if (loading) return <Skeleton rows={4} />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{t("myProjects")}</h1>
        <button className={`${btnPrimary} ms-auto`} onClick={() => setCreateOpen(true)}><Plus size={16} /> {t("newProject")}</button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-border p-0.5" role="tablist" aria-label="Project view">
          {VIEWS.map(([v, label, Icon]) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm ${view === v ? "bg-accent/15 font-medium text-accent" : "text-muted hover:text-text"}`}>
              <Icon size={15} /> <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
        <input className={`${inputCls} max-w-[200px]`} placeholder="Filter by text…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Filter projects" />
        <select className="rounded-lg border border-border bg-bg2 px-2 py-2 text-sm" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Status or category filter">
          <option value="all">All statuses & categories</option>
          {["active", "paused", "completed", "archived", "education", "career", "business", "software", "personal", "research", "creative", "other"]
            .map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
        </select>
        <select className="rounded-lg border border-border bg-bg2 px-2 py-2 text-sm" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort projects">
          <option value="updated">Recently updated</option><option value="title">Title</option>
          <option value="target">Target date</option><option value="progress">Progress</option>
        </select>
      </div>

      {projects.length === 0 && (
        <Empty title="No projects match" body="Create a project, decompose a goal, or clear the filter."
          action={<button className={btnPrimary} onClick={() => setCreateOpen(true)}>Create project</button>} />
      )}

      {view === "list" && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => <ProjectCard key={String(p.id)} p={p} act={act} onDelete={() => setConfirmDelete(p)} />)}
        </div>
      )}
      {view === "kanban" && (
        <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-thin">
          {["active", "paused", "completed", "archived"].map((status) => (
            <div key={status} className="w-72 shrink-0">
              <p className="mb-2 flex items-center gap-2 text-sm font-semibold">{titleCase(status)}
                <Badge>{projects.filter((p) => p.status === status).length}</Badge></p>
              <div className="space-y-3">
                {projects.filter((p) => p.status === status).map((p) => <ProjectCard key={String(p.id)} p={p} act={act} onDelete={() => setConfirmDelete(p)} />)}
                {projects.filter((p) => p.status === status).length === 0 && <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted">Empty</p>}
              </div>
            </div>
          ))}
        </div>
      )}
      {(view === "timeline" || view === "roadmap") && (
        <Card>
          <div className="space-y-4">
            {projects.map((p) => (
              <div key={String(p.id)}>
                <div className="mb-1 flex flex-wrap items-center gap-2 text-sm">
                  <Link href={`/app/projects/${p.id}`} className="font-medium hover:text-accent">{String(p.title)}</Link>
                  <StatusBadge status={String(p.status)} />
                  <span className="ms-auto font-mono text-xs text-muted">
                    {fmtDate(p.startDate as string)} → {fmtDate(p.targetDate as string)}
                  </span>
                </div>
                <ProgressBar value={p.progress.overall} />
                {view === "roadmap" && (
                  <p className="mt-1 text-xs text-muted">
                    Tasks {p.progress.taskPercent ?? "—"}% · Milestones {p.progress.milestonePercent ?? "—"}% · Accepted proof {p.progress.deliverablePercent ?? "—"}%
                  </p>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
      {view === "calendar" && (
        <Card>
          <p className="mb-3 text-sm text-muted">Project target dates. Open the full calendar for tasks, milestones, and events.</p>
          <ul className="space-y-2 text-sm">
            {[...projects].filter((p) => p.targetDate).sort((a, b) => String(a.targetDate).localeCompare(String(b.targetDate))).map((p) => (
              <li key={String(p.id)} className="flex items-center gap-3">
                <span className="font-mono text-xs text-muted">{fmtDate(String(p.targetDate))}</span>
                <Link href={`/app/projects/${p.id}`} className="hover:text-accent">{String(p.title)}</Link>
                <StatusBadge status={String(p.status)} />
              </li>
            ))}
            {projects.every((p) => !p.targetDate) && <li className="text-muted">No projects have target dates yet.</li>}
          </ul>
          <Link href="/app/calendar" className={`${btnOutline} mt-4`}>Open calendar</Link>
        </Card>
      )}

      {createOpen && <CreateProject onClose={() => setCreateOpen(false)} onCreated={(id) => router.push(`/app/projects/${id}`)} />}
      {confirmDelete && (
        <Confirm title="Delete project?" body={`"${confirmDelete.title}" and its tasks, milestones, and deliverables will be permanently deleted.`}
          onClose={() => setConfirmDelete(null)}
          onConfirm={async () => { await act(confirmDelete, "delete"); }} />
      )}
    </div>
  );
}
function ProjectCard({ p, act, onDelete }: { p: P; act: (p: P, a: string) => void; onDelete: () => void }) {
  return (
    <Card className="flex h-full flex-col">
      <div className="flex items-start gap-2">
        <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ background: String(p.color) }} />
        <Link href={`/app/projects/${p.id}`} className="font-semibold hover:text-accent">{String(p.title)}</Link>
        {!!p.demo && <Badge tone="warning">DEMO</Badge>}
        <span className="ms-auto"><StatusBadge status={String(p.status)} /></span>
      </div>
      <p className="mt-1 line-clamp-2 text-sm text-muted">{String(p.description || "No description")}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Badge>{titleCase(String(p.category))}</Badge>
        <Badge tone={String(p.priority)}>{titleCase(String(p.priority))}</Badge>
        {(p.tags as string[]).map((tag) => <Badge key={tag}>#{tag}</Badge>)}
      </div>
      <div className="mt-3"><ProgressBar value={p.progress.overall} label="Overall (weighted)" /></div>
      <p className="mt-1 text-xs text-muted">
        Tasks {p.progress.taskPercent ?? "—"}% · Milestones {p.progress.milestonePercent ?? "—"}% · Proof {p.progress.deliverablePercent ?? "—"}%
        {p.targetDate ? ` · Target ${fmtDate(String(p.targetDate))}` : ""}
      </p>
      <div className="mt-auto flex gap-1 pt-3">
        <button className={btnGhost} title="Duplicate" aria-label="Duplicate project" onClick={() => act(p, "duplicate")}><Copy size={15} /></button>
        {p.status === "archived"
          ? <button className={btnGhost} title="Restore" aria-label="Restore project" onClick={() => act(p, "restore")}><RotateCcw size={15} /></button>
          : <button className={btnGhost} title="Archive" aria-label="Archive project" onClick={() => act(p, "archive")}><Archive size={15} /></button>}
        <button className={`${btnGhost} text-error`} title="Delete" aria-label="Delete project" onClick={onDelete}><Trash2 size={15} /></button>
        <Link href={`/app/projects/${p.id}`} className={`${btnOutline} ms-auto`}>Open</Link>
      </div>
    </Card>
  );
}
function CreateProject({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { toast } = useApp();
  const [form, setForm] = useState({ title: "", description: "", category: "software", priority: "medium", targetDate: "", tags: "", workspaceId: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { data: ws } = useAsync(() => api<{ items: Record<string, unknown>[] }>("/api/workspaces"));
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <Modal title="Create project" onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setError("");
        try {
          const r = await api<{ id: string }>("/api/projects", {
            body: { ...form, targetDate: form.targetDate || undefined, workspaceId: form.workspaceId || undefined,
              tags: form.tags.split(",").map((s) => s.trim()).filter(Boolean) },
          });
          toast("Project created");
          onCreated(r.id);
        } catch (err) { setError(err instanceof Error ? err.message : "Failed"); setBusy(false); }
      }}>
        <Field label="Title"><input className={inputCls} required value={form.title} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Description"><textarea className={inputCls} rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Category"><select className={inputCls} value={form.category} onChange={(e) => set("category", e.target.value)}>
            {["education", "career", "business", "software", "personal", "research", "creative", "other"].map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}
          </select></Field>
          <Field label="Priority"><select className={inputCls} value={form.priority} onChange={(e) => set("priority", e.target.value)}>
            {["low", "medium", "high", "urgent"].map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}
          </select></Field>
          <Field label="Target date"><input type="date" className={inputCls} value={form.targetDate} onChange={(e) => set("targetDate", e.target.value)} /></Field>
          <Field label="Workspace (optional)"><select className={inputCls} value={form.workspaceId} onChange={(e) => set("workspaceId", e.target.value)}>
            <option value="">Personal</option>
            {(ws?.items || []).map((w) => <option key={String(w.id)} value={String(w.id)}>{String(w.name)}</option>)}
          </select></Field>
        </div>
        <Field label="Tags (comma-separated)"><input className={inputCls} value={form.tags} onChange={(e) => set("tags", e.target.value)} /></Field>
        {error && <p className="text-sm text-error" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary} disabled={busy}>{busy ? "Creating…" : "Create project"}</button>
        </div>
      </form>
    </Modal>
  );
}
export default function ProjectsPage() {
  return <Suspense fallback={<Skeleton rows={4} />}><ProjectsInner /></Suspense>;
}

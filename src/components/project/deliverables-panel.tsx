"use client";
import React, { useState } from "react";
import { Download, ExternalLink, PackageCheck, Plus, Sparkles, Trash2 } from "lucide-react";
import { api, fmtDate, titleCase } from "@/lib/client";
import { Badge, Card, Empty, ErrorBox, Field, Modal, Skeleton, Stat, StatusBadge, btnGhost, btnOutline, btnPrimary, inputCls, useAsync } from "@/components/ui";
import { useApp } from "@/components/shell";

type D = Record<string, unknown> & { reviews: Record<string, unknown>[] };
const TYPES = ["file", "image", "document", "url", "github", "website", "text", "video", "other"];

export function DeliverablesPanel({ projectId, milestones, tasks, readOnly, aiConfigured }: {
  projectId?: string; milestones?: Record<string, unknown>[]; tasks?: Record<string, unknown>[];
  readOnly?: boolean; aiConfigured?: boolean;
}) {
  const { toast } = useApp();
  const { data, error, loading, reload } = useAsync(
    () => api<{ items: D[] }>(`/api/deliverables${projectId ? `?projectId=${projectId}` : ""}`), [projectId]);
  const [createOpen, setCreateOpen] = useState(false);
  const [submitFor, setSubmitFor] = useState<D | null>(null);
  const [reviewFor, setReviewFor] = useState<D | null>(null);
  const [stateFilter, setStateFilter] = useState("all");
  if (loading) return <Skeleton rows={3} />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  const items = (data?.items || []).filter((d) => stateFilter === "all" || d.state === stateFilter);
  const all = data?.items || [];
  const act = async (d: D, action: string, body: Record<string, unknown> = {}, msg?: string) => {
    try { await api(`/api/deliverables/${d.id}/action`, { body: { action, ...body } }); toast(msg || "Done"); reload(); }
    catch (e) { toast(e instanceof Error ? e.message : "Failed", "error"); }
  };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Total deliverables" value={all.length} />
        <Stat label="Submitted" value={all.filter((d) => d.state === "submitted").length} />
        <Stat label="Accepted" value={all.filter((d) => d.state === "accepted").length} />
        <Stat label="Pending review" value={all.filter((d) => d.state === "submitted" || d.state === "under_review").length} />
        <Stat label="Revision required" value={all.filter((d) => d.state === "revision_required").length} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select className="rounded-lg border border-border bg-bg2 px-2 py-2 text-sm" value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)} aria-label="Filter by state">
          <option value="all">All states</option>
          {["not_submitted", "submitted", "under_review", "accepted", "revision_required"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
        </select>
        <p className="text-xs text-muted">Verification means user confirmation or a labeled AI assessment — never an unperformed technical check.</p>
        {projectId && !readOnly && <button className={`${btnPrimary} ms-auto`} onClick={() => setCreateOpen(true)}><Plus size={15} /> New deliverable</button>}
      </div>
      {items.length === 0 && <Empty title="No deliverables" body="Deliverables are the proof that progress happened. Add one per milestone." />}
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((d) => (
          <Card key={String(d.id)}>
            <div className="flex items-start gap-2">
              <PackageCheck size={18} className="mt-0.5 shrink-0 text-accent2" />
              <div className="min-w-0">
                <p className="font-semibold">{String(d.title)} {!!d.demo && <Badge tone="warning">DEMO</Badge>}</p>
                <p className="text-xs text-muted">
                  {titleCase(String(d.type))} · {String(d.projectTitle || "")}
                  {d.milestoneTitle ? ` · ${String(d.milestoneTitle)}` : ""}
                  {d.taskTitle ? ` · ${String(d.taskTitle)}` : ""}
                </p>
              </div>
              <span className="ms-auto shrink-0"><StatusBadge status={String(d.state)} /></span>
            </div>
            {!!d.description && <p className="mt-2 text-sm text-muted">{String(d.description)}</p>}
            {!!d.url && <a className="mt-2 flex items-center gap-1 break-all text-sm text-accent underline" href={String(d.url)} target="_blank" rel="noreferrer">
              {String(d.url)} <ExternalLink size={13} /></a>}
            {!!d.text && <p className="mt-2 max-h-24 overflow-y-auto whitespace-pre-wrap rounded-lg bg-surface2 p-2.5 text-sm">{String(d.text)}</p>}
            {!!d.file && (
              <a className={`${btnOutline} mt-2`} href={`/api/uploads/${(d.file as Record<string, unknown>).id}`}>
                <Download size={15} /> {String((d.file as Record<string, unknown>).filename)}
              </a>
            )}
            {!!d.submittedAt && <p className="mt-2 text-xs text-muted">Submitted {fmtDate(String(d.submittedAt))}</p>}
            {d.reviews.length > 0 && (
              <ul className="mt-3 space-y-2 border-t border-border pt-3 text-sm">
                {d.reviews.map((r) => (
                  <li key={String(r.id)}>
                    <span className="font-medium">{String(r.reviewerName)}</span>{" "}
                    {r.aiAssessment ? <Badge tone="accent">AI assessment — not verification</Badge> : <StatusBadge status={String(r.decision)} />}
                    <span className="ms-2 text-xs text-muted">{fmtDate(String(r.createdAt))}</span>
                    {!!r.note && <p className="mt-0.5 whitespace-pre-wrap text-muted">{String(r.note)}</p>}
                  </li>
                ))}
              </ul>
            )}
            {!readOnly && (
              <div className="mt-3 flex flex-wrap gap-2">
                {d.state !== "accepted" && <button className={btnOutline} onClick={() => setSubmitFor(d)}>Submit proof</button>}
                {(d.state === "submitted" || d.state === "under_review") && <>
                  <button className={btnGhost} onClick={() => act(d, "review", { decision: "under_review" }, "Marked under review")}>Under review</button>
                  <button className={btnPrimary} onClick={() => setReviewFor(d)}>Review</button>
                </>}
                {aiConfigured && d.state !== "not_submitted" && (
                  <button className={btnGhost} onClick={() => act(d, "ai-review", {}, "AI assessment added (labeled)")}>
                    <Sparkles size={15} /> AI assessment
                  </button>
                )}
                <button className={`${btnGhost} ms-auto text-error`} aria-label="Delete deliverable" onClick={async () => {
                  try { await api(`/api/deliverables/${d.id}`, { method: "DELETE" }); toast("Deliverable deleted"); reload(); }
                  catch (e) { toast(e instanceof Error ? e.message : "Failed", "error"); }
                }}><Trash2 size={15} /></button>
              </div>
            )}
          </Card>
        ))}
      </div>
      {createOpen && projectId && (
        <CreateDeliverable projectId={projectId} milestones={milestones || []} tasks={tasks || []}
          onClose={() => setCreateOpen(false)} onDone={() => { setCreateOpen(false); reload(); }} />
      )}
      {submitFor && <SubmitDeliverable d={submitFor} projectId={String(submitFor.projectId)}
        onClose={() => setSubmitFor(null)} onDone={() => { setSubmitFor(null); reload(); }} />}
      {reviewFor && <ReviewDeliverable d={reviewFor} onClose={() => setReviewFor(null)}
        onDone={() => { setReviewFor(null); reload(); }} />}
    </div>
  );
}
function CreateDeliverable({ projectId, milestones, tasks, onClose, onDone }: {
  projectId: string; milestones: Record<string, unknown>[]; tasks: Record<string, unknown>[];
  onClose: () => void; onDone: () => void;
}) {
  const { toast } = useApp();
  const [form, setForm] = useState({ title: "", description: "", type: "document", milestoneId: "", taskId: "" });
  const [error, setError] = useState("");
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <Modal title="New deliverable" onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api("/api/deliverables", { body: { projectId, ...form, milestoneId: form.milestoneId || undefined, taskId: form.taskId || undefined } });
          toast("Deliverable created"); onDone();
        } catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
      }}>
        <Field label="Title"><input className={inputCls} required value={form.title} onChange={(e) => set("title", e.target.value)} /></Field>
        <Field label="Description"><textarea className={inputCls} rows={2} value={form.description} onChange={(e) => set("description", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type"><select className={inputCls} value={form.type} onChange={(e) => set("type", e.target.value)}>
            {TYPES.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}</select></Field>
          <Field label="Milestone"><select className={inputCls} value={form.milestoneId} onChange={(e) => set("milestoneId", e.target.value)}>
            <option value="">None</option>
            {milestones.map((m) => <option key={String(m.id)} value={String(m.id)}>{String(m.title)}</option>)}
          </select></Field>
        </div>
        <Field label="Related task"><select className={inputCls} value={form.taskId} onChange={(e) => set("taskId", e.target.value)}>
          <option value="">None</option>
          {tasks.map((t) => <option key={String(t.id)} value={String(t.id)}>{String(t.title)}</option>)}
        </select></Field>
        {error && <p className="text-sm text-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary}>Create deliverable</button>
        </div>
      </form>
    </Modal>
  );
}
function SubmitDeliverable({ d, projectId, onClose, onDone }: { d: D; projectId: string; onClose: () => void; onDone: () => void }) {
  const { toast } = useApp();
  const [url, setUrl] = useState(String(d.url || ""));
  const [text, setText] = useState(String(d.text || ""));
  const [notes, setNotes] = useState(String(d.notes || ""));
  const [fileId, setFileId] = useState("");
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  return (
    <Modal title={`Submit proof: ${d.title}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault(); setError("");
        try {
          await api(`/api/deliverables/${d.id}/action`, { body: { action: "submit", url: url || undefined, text: text || undefined, notes, fileId: fileId || undefined } });
          toast("Deliverable submitted for review"); onDone();
        } catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
      }}>
        <Field label="URL (website, GitHub, video…)"><input className={inputCls} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" /></Field>
        <Field label="Or text submission"><textarea className={inputCls} rows={4} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        <Field label="Or upload a file">
          <input type="file" className={inputCls} onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const fd = new FormData();
            fd.append("file", file); fd.append("projectId", projectId); fd.append("deliverableId", String(d.id));
            try {
              const res = await fetch("/api/uploads", { method: "POST", body: fd });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || "Upload failed");
              setFileId(data.id); setFileName(data.filename);
            } catch (err) { setError(err instanceof Error ? err.message : "Upload failed"); }
          }} />
        </Field>
        {fileName && <p className="text-sm text-success">Attached: {fileName}</p>}
        <Field label="Notes for reviewer"><textarea className={inputCls} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {error && <p className="text-sm text-error" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary}>Submit for review</button>
        </div>
      </form>
    </Modal>
  );
}
function ReviewDeliverable({ d, onClose, onDone }: { d: D; onClose: () => void; onDone: () => void }) {
  const { toast } = useApp();
  const [decision, setDecision] = useState("accepted");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  return (
    <Modal title={`Review: ${d.title}`} onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        try {
          await api(`/api/deliverables/${d.id}/action`, { body: { action: "review", decision, note } });
          toast("Review saved"); onDone();
        } catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
      }}>
        <p className="text-sm text-muted">Your confirmation is the verification. Check the proof actually exists and meets the acceptance criteria.</p>
        <Field label="Decision"><select className={inputCls} value={decision} onChange={(e) => setDecision(e.target.value)}>
          <option value="accepted">Accept — proof confirmed</option>
          <option value="revision_required">Revision required</option>
          <option value="comment">Comment only</option>
        </select></Field>
        <Field label="Review note"><textarea className={inputCls} rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        {error && <p className="text-sm text-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary}>Save review</button>
        </div>
      </form>
    </Modal>
  );
}

"use client";
import React, { useState } from "react";
import { ExternalLink, Plus, Search, Trash2 } from "lucide-react";
import { api, fmtDate, titleCase } from "@/lib/client";
import { Badge, Card, Empty, ErrorBox, Field, Modal, Skeleton, btnGhost, btnOutline, btnPrimary, inputCls, useAsync } from "@/components/ui";
import { useApp } from "@/components/shell";

const TYPES = ["note", "document", "link", "reference", "research", "decision", "technical"];
export default function KnowledgePage() {
  const { t, toast } = useApp();
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [edit, setEdit] = useState<Record<string, unknown> | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const { data, error, loading, reload } = useAsync(
    () => api<{ items: Record<string, unknown>[]; searchMode: string }>(
      `/api/knowledge?${new URLSearchParams({ ...(q ? { q } : {}), ...(type ? { type } : {}) })}`), [q, type]);
  const { data: projects } = useAsync(() => api<{ projects: Record<string, unknown>[] }>("/api/projects"));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("knowledge")}</h1>
          <p className="mt-1 text-sm text-muted">Notes, decisions, references, and research linked to your projects. Search is {data?.searchMode || "lexical (keyword)"}.</p>
        </div>
        <button className={`${btnPrimary} ms-auto`} onClick={() => setCreateOpen(true)}><Plus size={15} /> New item</button>
      </div>
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
          <Search size={16} className="absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className={`${inputCls} ps-9`} placeholder="Search title, content, tags…" value={q}
            onChange={(e) => setQ(e.target.value)} aria-label="Search knowledge" />
        </div>
        <select className="rounded-lg border border-border bg-bg2 px-2 py-2 text-sm" value={type}
          onChange={(e) => setType(e.target.value)} aria-label="Filter by type">
          <option value="">All types</option>
          {TYPES.map((x) => <option key={x} value={x}>{titleCase(x)}</option>)}
        </select>
      </div>
      {loading && <Skeleton rows={3} />}
      {error && <ErrorBox message={error} retry={reload} />}
      {data && data.items.length === 0 && (
        <Empty title="Nothing here yet" body="Store decisions, research, and references so project context survives."
          action={<button className={btnPrimary} onClick={() => setCreateOpen(true)}>Add knowledge item</button>} />
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(data?.items || []).map((item) => (
          <Card key={String(item.id)} className="flex flex-col">
            <div className="flex items-start gap-2">
              <p className="font-semibold">{String(item.title)}</p>
              {!!item.demo && <Badge tone="warning">DEMO</Badge>}
              <span className="ms-auto"><Badge tone="accent">{titleCase(String(item.type))}</Badge></span>
            </div>
            {!!item.content && <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm text-muted">{String(item.content)}</p>}
            {!!item.url && (
              <a href={String(item.url)} target="_blank" rel="noreferrer" className="mt-2 flex items-center gap-1 break-all text-sm text-accent underline">
                {String(item.url)} <ExternalLink size={13} />
              </a>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(item.tags as string[]).map((tag) => <Badge key={tag}>#{tag}</Badge>)}
            </div>
            <p className="mt-2 text-xs text-muted">Updated {fmtDate(String(item.updatedAt))}</p>
            <div className="mt-auto flex gap-2 pt-3">
              <button className={btnOutline} onClick={() => setEdit(item)}>Edit</button>
              <button className={`${btnGhost} ms-auto text-error`} aria-label="Delete item" onClick={async () => {
                try { await api(`/api/knowledge/${item.id}`, { method: "DELETE" }); toast("Item deleted"); reload(); }
                catch (e) { toast(e instanceof Error ? e.message : "Failed", "error"); }
              }}><Trash2 size={15} /></button>
            </div>
          </Card>
        ))}
      </div>
      {(createOpen || edit) && (
        <KnowledgeModal item={edit} projects={projects?.projects || []}
          onClose={() => { setCreateOpen(false); setEdit(null); }}
          onDone={() => { setCreateOpen(false); setEdit(null); reload(); }} />
      )}
    </div>
  );
}
function KnowledgeModal({ item, projects, onClose, onDone }: {
  item: Record<string, unknown> | null; projects: Record<string, unknown>[];
  onClose: () => void; onDone: () => void;
}) {
  const { toast } = useApp();
  const [form, setForm] = useState({
    title: String(item?.title || ""), content: String(item?.content || ""),
    type: String(item?.type || "note"), url: String(item?.url || ""),
    tags: ((item?.tags as string[]) || []).join(", "), projectId: String(item?.projectId || ""),
  });
  const [error, setError] = useState("");
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <Modal title={item ? "Edit knowledge item" : "New knowledge item"} onClose={onClose} wide>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        const payload = { ...form, url: form.url || undefined, projectId: form.projectId || undefined,
          tags: form.tags.split(",").map((s) => s.trim()).filter(Boolean) };
        try {
          if (item) await api(`/api/knowledge/${item.id}`, { method: "PATCH", body: payload });
          else await api("/api/knowledge", { body: payload });
          toast("Knowledge saved"); onDone();
        } catch (err) { setError(err instanceof Error ? err.message : "Failed"); }
      }}>
        <Field label="Title"><input className={inputCls} required value={form.title} onChange={(e) => set("title", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Type"><select className={inputCls} value={form.type} onChange={(e) => set("type", e.target.value)}>
            {TYPES.map((x) => <option key={x} value={x}>{titleCase(x)}</option>)}</select></Field>
          <Field label="Related project"><select className={inputCls} value={form.projectId} onChange={(e) => set("projectId", e.target.value)}>
            <option value="">None</option>
            {projects.map((p) => <option key={String(p.id)} value={String(p.id)}>{String(p.title)}</option>)}
          </select></Field>
        </div>
        <Field label="Content"><textarea className={inputCls} rows={6} value={form.content} onChange={(e) => set("content", e.target.value)} /></Field>
        <Field label="URL (optional)"><input className={inputCls} value={form.url} onChange={(e) => set("url", e.target.value)} placeholder="https://…" /></Field>
        <Field label="Tags (comma-separated)"><input className={inputCls} value={form.tags} onChange={(e) => set("tags", e.target.value)} /></Field>
        {error && <p className="text-sm text-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary}>Save item</button>
        </div>
      </form>
    </Modal>
  );
}

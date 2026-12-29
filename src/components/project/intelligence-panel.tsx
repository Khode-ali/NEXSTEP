"use client";
import React, { useState } from "react";
import { AlertTriangle, Radar, Send, Sparkles } from "lucide-react";
import { api } from "@/lib/client";
import { Badge, Card, ErrorBox, Skeleton, btnOutline, btnPrimary, inputCls, useAsync } from "@/components/ui";

interface Insight { severity: string; title: string; detail: string; action?: string }
export function IntelligencePanel({ projectId, reality }: {
  projectId: string;
  reality: { insights: Insight[]; nextActions: { taskId: string; title: string; reason: string }[] };
}) {
  const { data, error, loading, reload } = useAsync(
    () => api<{ messages: Record<string, unknown>[]; suggestedQuestions: string[]; ai: { configured: boolean; provider?: string; model?: string } }>(
      `/api/projects/${projectId}/intelligence`), [projectId]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [chatError, setChatError] = useState("");
  const ask = async (q: string) => {
    if (!q.trim()) return;
    setBusy(true); setChatError("");
    try {
      await api(`/api/projects/${projectId}/intelligence`, { body: { question: q } });
      setQuestion("");
      reload();
    } catch (e) { setChatError(e instanceof Error ? e.message : "Failed"); }
    setBusy(false);
  };
  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <div className="space-y-4 lg:col-span-2">
        <Card>
          <h3 className="flex items-center gap-2 font-semibold"><Radar size={17} className="text-warning" /> Reality Check</h3>
          <p className="mt-1 text-xs text-muted">Computed from your real project data — numbers included, no motivational filler.</p>
          <ul className="mt-3 space-y-3 text-sm">
            {reality.insights.map((i, idx) => (
              <li key={idx}>
                <p className="font-medium">
                  {i.severity === "critical" && <AlertTriangle size={14} className="me-1 inline text-error" />}
                  {i.severity === "warning" && <AlertTriangle size={14} className="me-1 inline text-warning" />}
                  {i.title}
                </p>
                <p className="text-muted">{i.detail}</p>
                {i.action && <p className="text-accent">→ {i.action}</p>}
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h3 className="font-semibold">Next actions</h3>
          {reality.nextActions.length === 0 && <p className="mt-2 text-sm text-muted">No unblocked open tasks.</p>}
          <ol className="mt-2 space-y-2 text-sm">
            {reality.nextActions.map((a, i) => (
              <li key={a.taskId} className="rounded-lg bg-surface2 p-2.5">
                <span className="font-medium">{i + 1}. {a.title}</span>
                <span className="block text-xs text-muted">{a.reason}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Card className="flex flex-col lg:col-span-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="flex items-center gap-2 font-semibold"><Sparkles size={17} className="text-accent" /> Project intelligence</h3>
          {data?.ai.configured
            ? <Badge tone="accent">AI: {data.ai.provider} · {data.ai.model}</Badge>
            : <Badge tone="warning">Deterministic analysis — no AI provider configured</Badge>}
        </div>
        <p className="mt-1 text-xs text-muted">
          Answers use only this project&apos;s authorized context. AI-suggested changes are never applied without your confirmation.
        </p>
        {loading && <div className="mt-4"><Skeleton rows={3} /></div>}
        {error && <div className="mt-4"><ErrorBox message={error} retry={reload} /></div>}
        <div className="mt-4 max-h-[420px] flex-1 space-y-3 overflow-y-auto pe-1">
          {(data?.messages || []).length === 0 && (
            <p className="py-6 text-center text-sm text-muted">Ask a question about this project, or pick a suggestion below.</p>
          )}
          {(data?.messages || []).map((m) => (
            <div key={String(m.id)} className={`max-w-[92%] rounded-xl2 p-3 text-sm ${m.role === "user" ? "ms-auto bg-accent/15" : "bg-surface2"}`}>
              <p className="whitespace-pre-wrap">{String(m.content)}</p>
              {m.role === "assistant" && (
                <p className="mt-1.5 text-[11px] text-muted">
                  {m.promptTemplate === "deterministic" ? "Deterministic analysis from project data" : `AI · ${String(m.provider || "")} ${String(m.model || "")}`}
                </p>
              )}
            </div>
          ))}
          {busy && <p className="text-sm text-muted">Thinking…</p>}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {(data?.suggestedQuestions || []).map((q) => (
            <button key={q} className={`${btnOutline} !min-h-0 px-2.5 py-1.5 text-xs`} disabled={busy} onClick={() => ask(q)}>{q}</button>
          ))}
        </div>
        {chatError && <p className="mt-2 text-sm text-error" role="alert">{chatError}</p>}
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(question); }}>
          <input className={inputCls} placeholder="Ask about this project…" value={question}
            onChange={(e) => setQuestion(e.target.value)} aria-label="Ask project intelligence" />
          <button className={btnPrimary} disabled={busy || !question.trim()}><Send size={15} /> Ask</button>
        </form>
      </Card>
    </div>
  );
}

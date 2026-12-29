"use client";
import React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, PackageCheck, Plus, Sparkles } from "lucide-react";
import { api, fmtDate } from "@/lib/client";
import { Badge, Card, Empty, ErrorBox, ProgressBar, Skeleton, Stat, StatusBadge, btnOutline, btnPrimary, useAsync } from "@/components/ui";
import { useApp } from "@/components/shell";

interface Dash {
  metrics: Record<string, number>;
  projects: Record<string, unknown>[];
  focus: { projectId: string; title: string; reality: { insights: { severity: string; title: string; detail: string; action?: string }[]; nextActions: { taskId: string; title: string; reason: string }[] } }[];
  upcoming: Record<string, unknown>[];
  activity: Record<string, unknown>[];
}
export default function Dashboard() {
  const { me, t } = useApp();
  const { data, error, loading, reload } = useAsync(() => api<Dash>("/api/dashboard"));
  if (loading) return <Skeleton rows={4} />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data) return null;
  const m = data.metrics;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("welcomeBack")}{me ? `, ${me.name.split(" ")[0]}` : ""}</h1>
          <p className="text-sm text-muted">{t("tagline")}</p>
        </div>
        <div className="ms-auto flex gap-2">
          <Link href="/app/decomposer" className={btnOutline}><Sparkles size={16} /> {t("decomposer")}</Link>
          <Link href="/app/projects?new=1" className={btnPrimary}><Plus size={16} /> {t("newProject")}</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("activeProjects")} value={m.activeProjects} hint={`${m.completedProjects} completed`} />
        <Stat label={t("pendingTasks")} value={m.pendingTasks} hint={`${m.completedTasks} completed`} />
        <Stat label={t("overdue")} value={<span className={m.overdueTasks ? "text-error" : ""}>{m.overdueTasks}</span>} hint="tasks past due" />
        <Stat label={t("acceptedProof")} value={`${m.deliverablesAccepted}/${m.deliverablesTotal}`} hint={`${m.deliverablesPendingReview} awaiting review`} />
      </div>

      {data.projects.length === 0 ? (
        <Empty title="No projects yet"
          body="State a goal and approve an evidence-based roadmap, create a project manually, or load clearly-labeled demo data from Settings."
          action={<div className="flex flex-wrap justify-center gap-2">
            <Link href="/onboarding" className={btnPrimary}>Start with a goal</Link>
            <Link href="/app/settings" className={btnOutline}>Load demo data</Link>
          </div>} />
      ) : (
        <>
          <section>
            <h2 className="mb-3 text-lg font-semibold">{t("focus")}</h2>
            <div className="grid gap-3 lg:grid-cols-3">
              {data.focus.map((f) => (
                <Card key={f.projectId}>
                  <Link href={`/app/projects/${f.projectId}`} className="font-semibold hover:text-accent">{f.title}</Link>
                  <div className="mt-2 space-y-2 text-sm">
                    {f.reality.insights.slice(0, 2).map((i, idx) => (
                      <p key={idx} className="text-muted">
                        {i.severity !== "info" && <AlertTriangle size={14} className="me-1 inline text-warning" />}
                        <span className="font-medium text-text">{i.title}.</span> {i.detail}
                      </p>
                    ))}
                  </div>
                  {f.reality.nextActions[0] && (
                    <p className="mt-3 rounded-lg bg-surface2 p-2.5 text-sm">
                      <span className="font-medium">Next:</span> {f.reality.nextActions[0].title}
                      <span className="block text-xs text-muted">{f.reality.nextActions[0].reason}</span>
                    </p>
                  )}
                </Card>
              ))}
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold">{t("projects")}</h2>
              <Link href="/app/projects" className="flex items-center gap-1 text-sm text-accent">View all <ArrowRight size={15} /></Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.projects.slice(0, 6).map((p) => {
                const progress = p.progress as { overall: number; taskPercent: number | null; deliverablePercent: number | null };
                return (
                  <Link key={String(p.id)} href={`/app/projects/${p.id}`}>
                    <Card className="h-full transition hover:border-accent/60">
                      <div className="flex items-start gap-2">
                        <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ background: String(p.color) }} />
                        <p className="font-semibold">{String(p.title)}</p>
                        {!!p.demo && <Badge tone="warning">DEMO</Badge>}
                        <span className="ms-auto"><StatusBadge status={String(p.status)} /></span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-sm text-muted">{String(p.description || "")}</p>
                      <div className="mt-3 space-y-2">
                        <ProgressBar value={progress.overall} label="Overall (weighted)" />
                        <div className="flex gap-3 text-xs text-muted">
                          <span>Tasks {progress.taskPercent ?? "—"}%</span>
                          <span className="flex items-center gap-1"><PackageCheck size={13} /> Proof {progress.deliverablePercent ?? "—"}%</span>
                          {p.targetDate ? <span>Target {fmtDate(String(p.targetDate))}</span> : null}
                        </div>
                      </div>
                    </Card>
                  </Link>
                );
              })}
            </div>
          </section>

          <div className="grid gap-3 lg:grid-cols-2">
            <Card>
              <h2 className="mb-3 font-semibold">{t("upcoming")}</h2>
              {data.upcoming.length === 0 && <p className="text-sm text-muted">No dated open tasks.</p>}
              <ul className="space-y-2 text-sm">
                {data.upcoming.map((task) => (
                  <li key={String(task.id)} className="flex items-center gap-2">
                    <span className={`font-mono text-xs ${task.overdue ? "text-error" : "text-muted"}`}>{fmtDate(String(task.dueDate))}</span>
                    <Link href={`/app/projects/${task.projectId}`} className="truncate hover:text-accent">{String(task.title)}</Link>
                    <span className="ms-auto shrink-0 text-xs text-muted">{String(task.projectTitle || "")}</span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <h2 className="mb-3 font-semibold">{t("recentActivity")}</h2>
              {data.activity.length === 0 && <p className="text-sm text-muted">No activity yet.</p>}
              <ul className="space-y-2 text-sm">
                {data.activity.map((a) => (
                  <li key={String(a.id)} className="flex gap-2">
                    <span className="min-w-0 flex-1 truncate">{String(a.title)}</span>
                    <span className="shrink-0 text-xs text-muted">{String(a.createdAt).slice(0, 10)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

"use client";
import React from "react";
import Link from "next/link";
import { api, titleCase } from "@/lib/client";
import { BarChart, Card, Empty, ErrorBox, ProgressBar, Skeleton, Stat, StatusBadge, useAsync } from "@/components/ui";
import { useApp } from "@/components/shell";

interface Analytics {
  metrics: Record<string, number>;
  completionSeries: { date: string; completed: number }[];
  weeklyActivity: { weekStart: string; events: number }[];
  workload: { assigneeId: string; name: string; open: number; overdue: number; estimateHours: number }[];
  projectProgress: { projectId: string; title: string; status: string; progress: Record<string, number | null> }[];
  deliverableStates: { state: string; count: number }[];
  milestonePerformance: Record<string, unknown>[];
}
export default function AnalyticsPage() {
  const { t } = useApp();
  const { data, error, loading, reload } = useAsync(() => api<Analytics>("/api/analytics"));
  if (loading) return <Skeleton rows={5} />;
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data) return null;
  const m = data.metrics;
  const hasData = data.projectProgress.length > 0;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">{t("analytics")}</h1>
        <p className="mt-1 text-sm text-muted">
          Every number below is computed from your actual records. Overall progress uses the transparent weighted model:
          50% weighted task completion + 25% milestones + 25% accepted deliverables.
        </p>
      </div>
      {!hasData && <Empty title="No data yet" body="Create a project and complete tasks to see real analytics. No sample numbers are shown here." />}
      {hasData && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Active projects" value={m.activeProjects} hint={`${m.completedProjects} completed`} />
            <Stat label="Pending tasks" value={m.pendingTasks} hint={`${m.completedTasks} completed`} />
            <Stat label="Overdue tasks" value={<span className={m.overdueTasks ? "text-error" : ""}>{m.overdueTasks}</span>} />
            <Stat label="Milestones" value={`${m.milestonesDone}/${m.milestonesTotal}`} hint="completed" />
            <Stat label="Deliverable acceptance" value={`${m.deliverablesAccepted}/${m.deliverablesTotal}`}
              hint={m.deliverablesTotal ? `${Math.round((m.deliverablesAccepted / m.deliverablesTotal) * 100)}% accepted` : "none yet"} />
            <Stat label="Pending reviews" value={m.deliverablesPendingReview} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <h2 className="mb-3 font-semibold">Task completion — last 14 days</h2>
              {data.completionSeries.every((d) => d.completed === 0)
                ? <p className="text-sm text-muted">No tasks completed in this period.</p>
                : <BarChart data={data.completionSeries.map((d) => ({ label: d.date.slice(5), value: d.completed }))} />}
            </Card>
            <Card>
              <h2 className="mb-3 font-semibold">Weekly activity — last 8 weeks</h2>
              {data.weeklyActivity.every((d) => d.events === 0)
                ? <p className="text-sm text-muted">No recorded activity in this period.</p>
                : <BarChart data={data.weeklyActivity.map((d) => ({ label: d.weekStart.slice(5), value: d.events }))} />}
            </Card>
            <Card>
              <h2 className="mb-3 font-semibold">Deliverable status</h2>
              <BarChart data={data.deliverableStates.map((d) => ({ label: titleCase(d.state).split(" ")[0], value: d.count }))} />
              <ul className="mt-2 space-y-1 text-sm text-muted">
                {data.deliverableStates.map((d) => <li key={d.state}>{titleCase(d.state)}: {d.count}</li>)}
              </ul>
            </Card>
            <Card>
              <h2 className="mb-3 font-semibold">Workload distribution (open tasks)</h2>
              {data.workload.length === 0 && <p className="text-sm text-muted">No open tasks.</p>}
              <ul className="space-y-2 text-sm">
                {data.workload.map((w) => (
                  <li key={w.assigneeId} className="flex items-center gap-2">
                    <span className="font-medium">{w.name}</span>
                    <span className="text-muted">{w.open} open · est. {w.estimateHours}h</span>
                    {w.overdue > 0 && <span className="text-error">{w.overdue} overdue</span>}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
          <Card>
            <h2 className="mb-3 font-semibold">Project progress</h2>
            <div className="space-y-4">
              {data.projectProgress.map((p) => (
                <div key={p.projectId}>
                  <div className="mb-1 flex items-center gap-2 text-sm">
                    <Link href={`/app/projects/${p.projectId}`} className="font-medium hover:text-accent">{p.title}</Link>
                    <StatusBadge status={p.status} />
                  </div>
                  <ProgressBar value={p.progress.overall as number} label="Overall (weighted)" />
                  <p className="mt-1 text-xs text-muted">
                    Tasks {p.progress.taskPercent ?? "—"}% · Milestones {p.progress.milestonePercent ?? "—"}% · Accepted proof {p.progress.deliverablePercent ?? "—"}%
                  </p>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <h2 className="mb-3 font-semibold">Milestone performance</h2>
            {data.milestonePerformance.length === 0 && <p className="text-sm text-muted">No milestones yet.</p>}
            <ul className="space-y-2 text-sm">
              {data.milestonePerformance.map((ms) => (
                <li key={String(ms.id)} className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{String(ms.title)}</span>
                  <StatusBadge status={String(ms.status)} />
                  <span className="text-muted">{String(ms.tasksDone)}/{String(ms.tasksTotal)} tasks{ms.dueDate ? ` · due ${String(ms.dueDate).slice(0, 10)}` : ""}</span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}

import { ActivityEvent, Deliverable, Milestone, Project, Task } from "./types";
import { computeProgress, isOverdue } from "./progress";

export function dashboardMetrics(projects: Project[], tasks: Task[], milestones: Milestone[], deliverables: Deliverable[], today = new Date()) {
  return {
    activeProjects: projects.filter((p) => p.status === "active").length,
    completedProjects: projects.filter((p) => p.status === "completed").length,
    pendingTasks: tasks.filter((t) => t.status !== "completed").length,
    completedTasks: tasks.filter((t) => t.status === "completed").length,
    overdueTasks: tasks.filter((t) => isOverdue(t.dueDate, t.status === "completed", today)).length,
    milestonesTotal: milestones.length,
    milestonesDone: milestones.filter((m) => m.status === "completed").length,
    deliverablesTotal: deliverables.length,
    deliverablesAccepted: deliverables.filter((d) => d.state === "accepted").length,
    deliverablesPendingReview: deliverables.filter((d) => d.state === "submitted" || d.state === "under_review").length,
  };
}
/** Task completions per day for the last N days (real completedAt stamps). */
export function completionSeries(tasks: Task[], days = 14, today = new Date()) {
  const out: { date: string; completed: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400_000).toISOString().slice(0, 10);
    out.push({ date: d, completed: tasks.filter((t) => t.completedAt?.slice(0, 10) === d).length });
  }
  return out;
}
export function weeklyActivity(events: ActivityEvent[], weeks = 8, today = new Date()) {
  const out: { weekStart: string; events: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = new Date(today.getTime() - (i * 7 + 6) * 86400_000);
    const end = new Date(today.getTime() - i * 7 * 86400_000);
    out.push({
      weekStart: start.toISOString().slice(0, 10),
      events: events.filter((e) => { const t = new Date(e.createdAt); return t >= start && t <= end; }).length,
    });
  }
  return out;
}
export function workload(tasks: Task[], today = new Date()) {
  const open = tasks.filter((t) => t.status !== "completed");
  const byAssignee = new Map<string, { open: number; overdue: number; estimateHours: number }>();
  for (const t of open) {
    const key = t.assigneeId || "unassigned";
    const cur = byAssignee.get(key) || { open: 0, overdue: 0, estimateHours: 0 };
    cur.open += 1;
    if (isOverdue(t.dueDate, false, today)) cur.overdue += 1;
    cur.estimateHours += (t.estimateMinutes || 0) / 60;
    byAssignee.set(key, cur);
  }
  return [...byAssignee.entries()].map(([assigneeId, v]) => ({ assigneeId, ...v, estimateHours: Math.round(v.estimateHours * 10) / 10 }));
}
export function projectProgressList(projects: Project[], tasks: Task[], milestones: Milestone[], deliverables: Deliverable[]) {
  return projects.map((p) => ({
    projectId: p.id, title: p.title, status: p.status,
    progress: computeProgress(
      tasks.filter((t) => t.projectId === p.id),
      milestones.filter((m) => m.projectId === p.id),
      deliverables.filter((d) => d.projectId === p.id),
    ),
  }));
}

import { Deliverable, Milestone, Project, Task, TaskDependency } from "./types";
import { blockedBy, downstream, isBlocked } from "./deps";
import { computeProgress, daysBetween, isOverdue } from "./progress";

export interface Insight {
  severity: "info" | "warning" | "critical";
  title: string;
  detail: string;
  action?: string;
}
/** Reality Check: deterministic insights computed from real project data,
 *  with the numbers shown. No motivational filler. */
export function realityCheck(
  project: Project, tasks: Task[], milestones: Milestone[],
  deliverables: Deliverable[], deps: TaskDependency[], today = new Date(),
): { insights: Insight[]; nextActions: { taskId: string; title: string; reason: string }[] } {
  const insights: Insight[] = [];
  const todayStr = today.toISOString().slice(0, 10);
  const progress = computeProgress(tasks, milestones, deliverables);
  const overdue = tasks.filter((t) => isOverdue(t.dueDate, t.status === "completed", today));
  const blocked = tasks.filter((t) => isBlocked(t, tasks, deps) || t.status === "blocked");
  const open = tasks.filter((t) => t.status !== "completed");

  if (overdue.length) insights.push({
    severity: "critical",
    title: `${overdue.length} task${overdue.length > 1 ? "s are" : " is"} overdue`,
    detail: `Oldest: "${overdue.sort((a, b) => (a.dueDate || "").localeCompare(b.dueDate || ""))[0].title}" was due ${overdue[0].dueDate?.slice(0, 10)} (${daysBetween(overdue[0].dueDate!, todayStr)} days ago).`,
    action: "Reschedule or complete overdue tasks, then check downstream impact.",
  });
  if (blocked.length) {
    const first = blocked[0];
    const blockers = blockedBy(first, tasks, deps);
    insights.push({
      severity: "warning",
      title: `${blocked.length} task${blocked.length > 1 ? "s are" : " is"} blocked`,
      detail: blockers.length
        ? `"${first.title}" waits on ${blockers.map((b) => `"${b.title}"`).join(", ")}.`
        : `"${first.title}" is marked blocked.`,
      action: "Finish the prerequisite or explicitly re-plan around it.",
    });
  }
  const nextMilestone = milestones
    .filter((m) => m.status !== "completed" && m.dueDate)
    .sort((a, b) => (a.dueDate || "").localeCompare(b.dueDate || ""))[0];
  if (nextMilestone) {
    const mTasks = tasks.filter((t) => t.milestoneId === nextMilestone.id);
    const mDone = mTasks.filter((t) => t.status === "completed").length;
    const mDeliverables = deliverables.filter((d) => d.milestoneId === nextMilestone.id);
    const accepted = mDeliverables.filter((d) => d.state === "accepted").length;
    const days = daysBetween(todayStr, nextMilestone.dueDate!);
    insights.push({
      severity: days < 0 ? "critical" : days <= 7 && mDone < mTasks.length ? "warning" : "info",
      title: `Next milestone "${nextMilestone.title}" ${days < 0 ? `is ${-days} days overdue` : `is due in ${days} days`}`,
      detail: `${mDone}/${mTasks.length} of its tasks are complete; ${accepted}/${mDeliverables.length} deliverables accepted.`,
      action: accepted === 0 && mDeliverables.length > 0 ? "Submit/accept at least one deliverable as proof for this milestone." : undefined,
    });
  }
  // Milestone vs deliverable gap
  const doneMilestonesNoProof = milestones.filter((m) =>
    m.status === "completed" && !deliverables.some((d) => d.milestoneId === m.id && d.state === "accepted"));
  if (doneMilestonesNoProof.length) insights.push({
    severity: "warning",
    title: `${doneMilestonesNoProof.length} completed milestone(s) have no accepted deliverable`,
    detail: `Evidence-Based Execution: "${doneMilestonesNoProof[0].title}" is marked complete without accepted proof.`,
    action: "Attach a deliverable or reopen the milestone.",
  });
  // Overlapping deadlines
  const byWeek = new Map<string, number>();
  for (const t of open) {
    if (!t.dueDate) continue;
    const d = new Date(t.dueDate);
    const week = `${d.getUTCFullYear()}-W${Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400_000 + 1) / 7)}`;
    byWeek.set(week, (byWeek.get(week) || 0) + 1);
  }
  const crowded = [...byWeek.entries()].filter(([, c]) => c >= 5).sort((a, b) => b[1] - a[1])[0];
  if (crowded) insights.push({
    severity: "warning",
    title: `Overlapping deadlines: ${crowded[1]} open tasks due in ${crowded[0]}`,
    detail: "That week carries an unrealistic load if estimates are honest.",
    action: "Spread deadlines or cut scope for that week.",
  });
  if (project.targetDate && open.length) {
    const days = daysBetween(todayStr, project.targetDate);
    const estRemaining = open.reduce((s, t) => s + (t.estimateMinutes || 240), 0) / 60;
    insights.push({
      severity: days < 0 ? "critical" : estRemaining > days * 4 ? "warning" : "info",
      title: days < 0 ? `Project target date passed ${-days} days ago` : `${days} days to target date`,
      detail: `Overall progress ${progress.overall}% (tasks ${progress.taskPercent ?? "—"}%, milestones ${progress.milestonePercent ?? "—"}%, deliverables ${progress.deliverablePercent ?? "—"}%). Estimated remaining effort ≈ ${Math.round(estRemaining)}h across ${open.length} open tasks (estimates).`,
    });
  }
  if (!insights.length) insights.push({
    severity: "info", title: "No blockers detected",
    detail: `Overall progress ${progress.overall}%. ${open.length} open tasks, none overdue or blocked.`,
  });

  // Next actions: unblocked, highest priority, earliest due, most downstream impact.
  const prio = { urgent: 4, high: 3, medium: 2, low: 1 } as const;
  const nextActions = open
    .filter((t) => !isBlocked(t, tasks, deps) && t.status !== "blocked")
    .map((t) => ({
      task: t,
      score: prio[t.priority] * 10 + downstream(deps, t.id).length * 3 +
        (t.dueDate ? Math.max(0, 14 - daysBetween(todayStr, t.dueDate)) : 0) +
        (t.status === "in_progress" ? 5 : 0),
      impact: downstream(deps, t.id).length,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ task, impact }) => ({
      taskId: task.id, title: task.title,
      reason: [
        `${task.priority} priority`,
        task.dueDate ? `due ${task.dueDate.slice(0, 10)}` : "no due date",
        impact ? `unblocks ${impact} downstream task${impact > 1 ? "s" : ""}` : "no downstream dependents",
        task.status === "in_progress" ? "already in progress" : "",
      ].filter(Boolean).join(" · "),
    }));
  return { insights, nextActions };
}

/** Adaptive roadmap analysis: is the plan slipping, and what are the options? */
export function roadmapAnalysis(
  project: Project, tasks: Task[], milestones: Milestone[], today = new Date(),
) {
  const todayStr = today.toISOString().slice(0, 10);
  const open = tasks.filter((t) => t.status !== "completed");
  const overdue = open.filter((t) => isOverdue(t.dueDate, false, today));
  const dueByNow = tasks.filter((t) => t.dueDate && t.dueDate.slice(0, 10) <= todayStr);
  const doneDueByNow = dueByNow.filter((t) => t.status === "completed");
  const slipDays = overdue.length
    ? Math.max(...overdue.map((t) => daysBetween(t.dueDate!, todayStr)))
    : 0;
  return {
    plannedByNow: dueByNow.length,
    completedByNow: doneDueByNow.length,
    overdueCount: overdue.length,
    slipDays,
    openCount: open.length,
    milestonesOverdue: milestones.filter((m) => m.status !== "completed" && m.dueDate && m.dueDate.slice(0, 10) < todayStr).length,
    realistic: overdue.length === 0,
    recommendation: overdue.length === 0
      ? "Timeline is holding. Keep the original roadmap."
      : `${overdue.length} task(s) are overdue (worst ${slipDays} days). Adjust affected deadlines by ${slipDays} days or reorganize remaining work.`,
    suggestedShiftDays: slipDays,
    targetDate: project.targetDate,
  };
}

import { Deliverable, Milestone, Priority, Task } from "./types";

export const priorityWeight: Record<Priority, number> = { low: 1, medium: 2, high: 3, urgent: 5 };
/** Transparent weighted model (documented in DATABASE_SCHEMA.md and shown in UI):
 *  task weight = priority weight x estimate factor (0.5–2, default 1).
 *  Overall = 50% weighted tasks + 25% milestones + 25% accepted deliverables,
 *  renormalized over components that have items. */
export function taskWeight(t: Task): number {
  const est = t.estimateMinutes ? Math.min(2, Math.max(0.5, t.estimateMinutes / 240)) : 1;
  return priorityWeight[t.priority] * est;
}
export interface Progress {
  taskPercent: number | null;
  milestonePercent: number | null;
  deliverablePercent: number | null;
  overall: number;
  counts: { tasks: number; tasksDone: number; milestones: number; milestonesDone: number; deliverables: number; deliverablesAccepted: number };
}
export function computeProgress(tasks: Task[], milestones: Milestone[], deliverables: Deliverable[]): Progress {
  const totalW = tasks.reduce((s, t) => s + taskWeight(t), 0);
  const doneW = tasks.filter((t) => t.status === "completed").reduce((s, t) => s + taskWeight(t), 0);
  const taskPercent = tasks.length ? Math.round((doneW / totalW) * 100) : null;

  const mTotal = milestones.reduce((s, m) => s + (m.weight || 1), 0);
  const mDone = milestones.filter((m) => m.status === "completed").reduce((s, m) => s + (m.weight || 1), 0);
  const milestonePercent = milestones.length ? Math.round((mDone / mTotal) * 100) : null;

  const accepted = deliverables.filter((d) => d.state === "accepted").length;
  const deliverablePercent = deliverables.length ? Math.round((accepted / deliverables.length) * 100) : null;

  const parts: [number, number][] = [];
  if (taskPercent !== null) parts.push([taskPercent, 0.5]);
  if (milestonePercent !== null) parts.push([milestonePercent, 0.25]);
  if (deliverablePercent !== null) parts.push([deliverablePercent, 0.25]);
  const overall = parts.length
    ? Math.round(parts.reduce((s, [v, w]) => s + v * w, 0) / parts.reduce((s, [, w]) => s + w, 0))
    : 0;
  return {
    taskPercent, milestonePercent, deliverablePercent, overall,
    counts: {
      tasks: tasks.length, tasksDone: tasks.filter((t) => t.status === "completed").length,
      milestones: milestones.length, milestonesDone: milestones.filter((m) => m.status === "completed").length,
      deliverables: deliverables.length, deliverablesAccepted: accepted,
    },
  };
}
export const isOverdue = (dueDate: string | undefined, done: boolean, today = new Date()): boolean =>
  !!dueDate && !done && dueDate.slice(0, 10) < today.toISOString().slice(0, 10);
export function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b.slice(0, 10)).getTime() - new Date(a.slice(0, 10)).getTime()) / 86400_000);
}
